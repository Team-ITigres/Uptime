/* Uptime · Haute disponibilité et répartition de charge — récit, chapitres, quiz et cartes de révision. */
(function (G) {
'use strict';
const say = (t, b) => ({ k: 'say', t, b });
const quiz = (q, o, a, e, intuition) => Object.assign({ k: 'quiz', q, o, a, e }, intuition ? { try: true } : {});
const game = (g, t, b, opts = {}) => ({ k: 'game', g, t, b, opts });
const LABS = G.LABS || [];
const mission = (n, b) => ({ k: 'mission', lab: 'ha-' + n, t: (LABS[n - 1] || {}).title || 'Mission ' + n, b });
const recap = (...pts) => ({ k: 'recap', pts });
const ch = (n, title, mins, pitch, learn, scenes, cards) => ({ id: 'c' + n, name: n === 0 ? 'Prologue' : n === 11 ? 'Finale' : 'Chapitre ' + n, title, mins, pitch, learn, scenes, cards });
const cfg = s => `<pre class="cfgx">${s}</pre>`;

const AWARDS = [
  ['front', 'Plus jamais seul', 'Placer un répartiteur HAProxy devant deux frontaux et prouver la répartition.'],
  ['probe', 'Sonde honnête', 'Remplacer une sonde TCP par une sonde applicative et regarder un serveur malade sortir, puis revenir.'],
  ['sticky', 'Panier gardé', 'Rendre la répartition persistante et rendre leur vraie adresse aux clients.'],
  ['tls', 'Cadenas au bord', 'Terminer TLS au répartiteur, rediriger HTTP et publier une page de statistiques protégée.'],
  ['drain', 'Zéro erreur', 'Vider, patcher et remettre un serveur, puis en ajouter un à chaud, sans une seule erreur client.'],
  ['vip', 'Une adresse, deux nœuds', 'Mettre deux répartiteurs derrière une VIP keepalived et éprouver la bascule.'],
  ['fence', 'Qui éteint qui', 'Rendre un cluster Pacemaker sûr : clôture, contraintes, dépendance cachée, bascule.'],
  ['derby', 'Veille de derby', 'Résoudre un double maître, une dérive de configuration et conduire un exercice de bascule.'],
];
G.COURSE = {
  termBanner: 'Haute disponibilité · répartiteurs lb01/lb02, frontaux web01-03 et cluster de paiement cl-pay (Debian 13, session root)',
  ach: AWARDS.map(([k, t, d]) => ['ha-' + k, t, d]),
  missionAch: Object.fromEntries(AWARDS.map(([k], i) => ['ha-' + (i + 1), 'ha-' + k])),
};

G.CHAPTERS = [
/* ====================================================================== Prologue */
ch(0, 'Le soir où web01 était seul', 9,
  'En mars, l’ouverture des ventes du derby a fait tomber la billetterie en quatre minutes. Un seul serveur portait tout.',
  ['Distinguer haute disponibilité, continuité d’activité et sauvegarde', 'Repérer un point unique de défaillance dans une architecture', 'Situer les briques du cours : répartiteur, VIP, cluster, tests'], [
  say('Jeudi, 10 h 00 pile', `<p>Mars dernier. La Ligue ouvre la vente des places du derby à 10 h. À 10 h 00 min 40 s, <code>web01</code> sert 1 900 requêtes par seconde. À 10 h 02, sa mémoire est pleine. À 10 h 04, le processus de l’application est tué par le noyau. Pendant onze minutes, la billetterie d’Aurora affiche une page blanche, puis une erreur 502.</p>
<p>Ce soir-là, Karim a fait le compte : 3 100 places vendues au lieu de 9 000 dans la première heure, des centaines de supporters furieux sur les réseaux, et une question du président : « Pourquoi un seul serveur ? »</p>
<p>La réponse honnête tenait en une phrase : <b>parce que personne n’avait décidé qu’il en fallait deux</b>. Ce cours, c’est la suite de cette question.</p>`),
  quiz('À ton avis, qu’est-ce qui aurait évité l’essentiel de la panne de mars ?',
    ['Un serveur deux fois plus puissant, avec plus de mémoire, à la place de web01', 'Une sauvegarde horaire de web01 et une procédure de restauration rapide', 'Deux frontaux plus modestes derrière un répartiteur qui écarte celui qui tombe'],
    2, 'Un serveur plus gros repousse la saturation mais reste un point unique : la moindre panne (mémoire, disque, mise à jour) arrête tout. Plusieurs serveurs derrière un répartiteur absorbent la charge <b>et</b> survivent à la perte de l’un d’eux. La sauvegarde, elle, sert à reconstruire après coup : elle ne rend pas le service pendant la panne.', true),
  say('Trois disciplines voisines', `<p>On mélange souvent trois choses. Fixons-les tout de suite, elles ne répondent pas à la même question.</p>
<div class="idgrid"><div><b>Haute disponibilité</b><span>Le service continue <b>malgré</b> la panne d’un composant, sans intervention humaine ou presque : redondance, détection, bascule automatique. Échelle de temps : secondes à minutes.</span></div>
<div><b>Continuité d’activité (PCA/PRA)</b><span>L’entreprise continue ou reprend <b>après un sinistre</b> majeur (perte du siège, rançongiciel) : site de secours, procédures, décision humaine. Échelle : heures à jours. Le cours « Sauvegarde et PRA » en a posé les bases ; tu y reviendras dans « Continuité d’activité ».</span></div>
<div><b>Sauvegarde</b><span>On peut <b>reconstruire</b> des données perdues ou corrompues. Elle ne rend aucun service pendant la panne, mais rien ne la remplace quand la donnée elle-même est fausse.</span></div></div>
<div class="tip">La haute disponibilité réplique fidèlement… y compris l’erreur. Un <code>DROP TABLE</code> sur le primaire est rejoué sur la réplique en quelques millisecondes. La HA ne dispense jamais de la sauvegarde.</div>`),
  game('sort', 'Quelle discipline répond ?', 'Range chaque situation dans la discipline qui la traite d’abord.', {
    cats: ['Haute disponibilité', 'Continuité (PCA/PRA)', 'Sauvegarde'],
    items: [
      ['Un frontal web tombe pendant une vente : les clients ne doivent rien voir', 0, 'Redondance locale et bascule automatique : c’est la HA.'],
      ['Incendie dans la salle serveurs du siège', 1, 'Perte de tout le site : site de secours, décision de crise, PRA.'],
      ['Un administrateur supprime par erreur la table des réservations', 2, 'La réplique a déjà rejoué la suppression : seule une sauvegarde ou une restauration à un instant donné rattrape.'],
      ['Le répartiteur principal redémarre pour une mise à jour du noyau', 0, 'Le second nœud prend l’adresse virtuelle : HA.'],
      ['Rançongiciel sur tout le domaine', 1, 'On reconstruit dans un ordre décidé à l’avance, avec la cellule de crise : PCA et PRA (et les sauvegardes hors ligne).'],
      ['Restaurer la configuration d’un serveur d’il y a trois semaines', 2, 'Retour dans le temps : sauvegarde.'],
    ] }),
  say('Le point unique de défaillance', `<p>Un <b>point unique de défaillance</b> (<i>single point of failure</i>, SPOF) est un composant dont la panne, à elle seule, arrête le service. En mars, la chaîne de la billetterie en comptait plusieurs :</p>
<ol class="must"><li>le lien Internet unique du siège ;</li><li>le pare-feu <code>fw01</code> (heureusement déjà en cluster actif/passif) ;</li><li><b>web01</b>, seul frontal ;</li><li>la base PostgreSQL <code>sql-bil01</code> (répliquée vers le secours, mais sans bascule automatique) ;</li><li>et un SPOF humain : Quentin, le seul à savoir redémarrer l’application.</li></ol>
<p>Supprimer tous les SPOF coûte cher et n’a pas toujours de sens. Le métier d’un responsable d’infrastructure est de les <b>connaître tous</b>, puis de <b>décider</b> lesquels on traite, avec qui, et lesquels on accepte en connaissance de cause.</p>`),
  quiz('Deux frontaux web tournent sur deux machines virtuelles. Les deux VM sont sur le même hôte Proxmox <code>pve01</code>. Combien de points uniques de défaillance as-tu supprimés côté frontaux ?',
    ['Aucun : l’hôte pve01 reste un point unique pour les deux', 'Un : le frontal web01 n’est plus seul à servir la billetterie', 'Deux : chaque VM peut reprendre la charge de l’autre'],
    0, 'La redondance n’existe que si les pannes sont <b>indépendantes</b>. Deux VM sur le même hôte, le même disque, la même alimentation tombent ensemble. Il faut une règle d’anti-affinité (deux hôtes différents), et vérifier qu’elle est respectée après chaque migration. Côté logiciel, tu as quand même gagné quelque chose (une mise à jour ou un plantage d’application n’arrête plus tout), mais pas contre la panne matérielle.', true),
  say('Le plan de bataille', `<p>Karim a obtenu un budget et une échéance : le prochain derby, le <b>samedi 19 décembre 2026</b>. D’ici là, tu vas :</p>
<ol class="must"><li>chiffrer la disponibilité visée, et ce qu’elle coûte ;</li><li>placer un répartiteur <b>HAProxy</b> devant les frontaux, avec des sondes qui disent la vérité ;</li><li>gérer sessions, adresses des clients, TLS et opérations sans coupure ;</li><li>doubler le répartiteur derrière une <b>adresse virtuelle</b> (VRRP, keepalived) et apprendre à éviter le double maître ;</li><li>fiabiliser le <b>cluster Pacemaker</b> de la passerelle de paiement ;</li><li>et surtout <b>tester</b> : une bascule jamais essayée est une hypothèse.</li></ol>
<p>Les machines du laboratoire sont celles d’Aurora : <code>lb01</code> et <code>lb02</code> (10.10.20.91 et .92), <code>web01</code> à <code>web03</code> (10.10.20.80 à .82), et le cluster <code>cl-pay</code> (<code>pay01</code> à <code>pay03</code>). Tu y travailles en <code>root</code>.</p>`),
  recap('La haute disponibilité garde le service pendant la panne d’un composant ; la continuité gère le sinistre ; la sauvegarde reconstruit la donnée.', 'Un point unique de défaillance arrête tout à lui seul ; il faut tous les connaître, puis décider lesquels traiter.', 'La redondance n’a de valeur que si les pannes sont indépendantes (hôtes, alimentations, chemins différents).', 'Une bascule qui n’a jamais été testée n’est qu’une hypothèse.'),
], [
  ['Qu’est-ce qu’un point unique de défaillance (SPOF) ?', 'Un composant dont la panne, à elle seule, arrête le service.'],
  ['Haute disponibilité et sauvegarde : laquelle protège d’une suppression accidentelle de données ?', 'La sauvegarde. La HA réplique aussi l’erreur, presque instantanément.'],
  ['Pourquoi deux VM sur le même hôte ne sont-elles pas redondantes ?', 'Leurs pannes ne sont pas indépendantes : l’hôte, son stockage et son alimentation les arrêtent ensemble. Il faut une anti-affinité.'],
  ['Quelle échelle de temps vise la haute disponibilité ?', 'Les secondes à quelques minutes, sans intervention humaine ou presque.'],
  ['Pourquoi un serveur plus puissant ne remplace-t-il pas deux serveurs ?', 'Il retarde la saturation mais reste un point unique : sa panne arrête tout.'],
]),

/* ====================================================================== 1 */
ch(1, 'Chiffrer la disponibilité', 32,
  '« Très disponible », cela ne veut rien dire. 99,9 %, si : 8 h 46 d’arrêt par an. Il faut savoir le calculer, le budgéter et le contractualiser.',
  ['Traduire un pourcentage de disponibilité en durée d’arrêt', 'Calculer la disponibilité d’une chaîne en série et d’éléments en parallèle', 'Distinguer SLA, SLO et SLI', 'Relier MTBF, MTTR, RTO et RPO aux choix d’architecture'], [
  say('Des neufs et des minutes', `<p>La disponibilité, c’est la part du temps où le service est rendu. On la donne en « neuf » :</p>
${cfg(`Disponibilité    Arrêt par an      Arrêt par mois (30 j)
99 %             3 j 15 h 36       7 h 12
99,5 %           1 j 19 h 48       3 h 36
99,9 %           8 h 45 min 57 s   43 min 12 s
99,95 %          4 h 22 min 59 s   21 min 36 s
99,99 %          52 min 36 s       4 min 19 s
99,999 %         5 min 16 s        26 s`)}
<p>Chaque neuf de plus divise l’arrêt autorisé par dix… et multiplie souvent le coût. Passer de 99,9 % à 99,99 %, c’est passer de « on a le temps de se lever et d’intervenir » à « aucune intervention humaine n’est assez rapide » : il faut des bascules automatiques partout.</p>`),
  say('SLA, SLO, SLI', `<p>Trois sigles, trois rôles :</p>
<div class="idgrid"><div><b>SLI</b> (indicateur)<span>Ce qu’on <b>mesure</b> : part des requêtes réussies, latence au 95ᵉ centile, part du temps où la sonde externe répond 200.</span></div>
<div><b>SLO</b> (objectif)<span>Ce qu’on <b>vise</b> en interne : « 99,95 % des requêtes de la billetterie réussies sur 30 jours glissants ».</span></div>
<div><b>SLA</b> (engagement)<span>Ce qu’on <b>promet</b> par contrat, avec des pénalités. Toujours moins ambitieux que le SLO, pour garder une marge.</span></div></div>
<p>Écart entre les deux : le <b>budget d’erreur</b>. Avec un SLO de 99,95 % sur 30 jours, tu « possèdes » 21 minutes 36 d’indisponibilité par mois. Les dépenser en une mise à jour risquée un samedi de match est une décision, pas un accident.</p>
<div class="tip">Lis toujours la définition de l’indisponibilité dans un SLA fournisseur : fenêtres de maintenance exclues, mesure mensuelle, crédits plafonnés à 10 % de la facture… Un « 99,99 % » mal défini ne protège personne.</div>`),
  quiz('Le contrat de l’hébergeur de la boutique promet 99,9 % par mois. Ce mois-ci, le site a été coupé 55 minutes un mardi soir, en dehors de toute maintenance annoncée. Le SLA est-il tenu ?',
    ['Oui : 55 minutes, c’est moins que les 8 h 46 autorisées par an', 'Non : 99,9 % sur un mois de 30 jours n’autorise que 43 minutes environ', 'Impossible à dire tant qu’on ne connaît pas le SLO interne de l’hébergeur'],
    1, 'Le SLA se mesure sur la période qu’il fixe : ici le mois. 0,1 % de 30 jours = 43 min 12 s ; 55 minutes dépassent. Raisonner sur l’année revient à laisser l’hébergeur cumuler les pannes. Le SLO interne de l’hébergeur ne regarde que lui : c’est le SLA qui t’engage et qui ouvre droit aux crédits.'),
  say('Série et parallèle', `<p>Un service traverse une <b>chaîne</b> de composants : Internet, pare-feu, répartiteur, frontal, base. Si un seul tombe, tout tombe : les disponibilités <b>se multiplient</b>.</p>
${cfg(`Série     A = A1 × A2 × … × An
          0,999 × 0,9995 × 0,999 × 0,995 × 0,999 = 0,9915  <span class="cm">→ 3 j 2 h d'arrêt par an</span>

Parallèle A = 1 − (1 − A1) × (1 − A2)        <span class="cm">(pannes indépendantes)</span>
          deux frontaux à 0,995 : 1 − 0,005² = 0,999975`)}
<p>Deux leçons. Une chaîne est <b>toujours moins disponible que son maillon le plus faible</b>. Et doubler un maillon médiocre rapporte énormément, tant que les pannes des deux exemplaires sont vraiment indépendantes et que la bascule elle-même fonctionne.</p>`),
  game('haNines', 'Le budget des neuf', 'Atteins 99,90 % de bout en bout pour la billetterie, avec 25 k€ par an.', { target: 0.999, budget: 25 }),
  say('MTBF, MTTR et ce qu’on peut vraiment acheter', `<p>Deux durées gouvernent la disponibilité d’un composant :</p>
${cfg(`MTBF  temps moyen entre deux pannes     (Mean Time Between Failures)
MTTR  temps moyen de remise en service  (Mean Time To Repair / Restore)

A = MTBF / (MTBF + MTTR)
web01 : une panne tous les 120 jours, 4 h pour réparer → 2880 / 2884 = 99,86 %
même serveur, bascule automatique en 6 s              → 99,99998 %`)}
<p>On ne pilote presque jamais le MTBF (il dépend du matériel et du logiciel). On pilote le <b>MTTR</b> : détection rapide, bascule automatique, procédure écrite, pièce de rechange. La haute disponibilité, c’est d’abord l’art de réduire le MTTR à quelques secondes.</p>
<p>Tu connais déjà, depuis le cours <i>Sauvegarde et PRA</i>, le <b>RTO</b> (durée d’arrêt admise) et le <b>RPO</b> (perte de données admise) : pour un sinistre, on parle en heures et en minutes de données. Ici, on vise beaucoup plus court pour les pannes ordinaires : quelques secondes, sans perte de commande.</p>`),
  quiz('Deux options pour la base de la billetterie : (A) un serveur plus fiable, MTBF de 2 ans, MTTR de 6 h ; (B) le serveur actuel, MTBF de 6 mois, avec une réplique et une bascule automatique éprouvée en 30 s. Laquelle donne la meilleure disponibilité ?',
    ['A : il tombe quatre fois moins souvent, donc il est plus disponible', 'Les deux se valent : un MTBF plus long compense un MTTR plus long', 'B : quatre pannes de 30 s par an pèsent bien moins qu’une panne de 6 h'],
    2, 'A : 6 h d’arrêt tous les deux ans, soit 3 h par an en moyenne (99,966 %). B : 4 × 30 s = 2 min par an (99,9996 %). Réduire le temps de remise en service rapporte bien plus que raréfier les pannes. À condition que la bascule soit testée : une bascule qui échoue transforme B en panne longue.'),
  say('Actif/passif, actif/actif', `<div class="duo"><div><h4>Actif/passif</h4><p>Un nœud travaille, l’autre attend, prêt à reprendre (la VIP keepalived, le cluster de paiement). Simple à raisonner, pas de problème de cohérence entre nœuds. Mais la moitié du matériel dort, et le nœud passif peut être en panne sans que personne ne le sache : il faut le tester.</p></div>
<div><h4>Actif/actif</h4><p>Tous les nœuds servent en même temps (les frontaux derrière HAProxy). Le matériel travaille, la panne d’un nœud ne fait que réduire la capacité. Mais l’état (sessions, paniers, écritures) doit être partagé ou rattaché à un nœud, et la capacité restante doit suffire.</p></div></div>
<div class="tip">Règle du N+1 en actif/actif : avec trois frontaux qui tournent chacun à 70 %, la perte d’un seul fait monter les deux autres à 105 %. Ce n’est pas de la redondance, c’est une panne en deux temps. Dimensionne pour la perte d’un nœud au pic.</div>`),
  game('match', 'Le bon mot', 'Associe chaque notion à sa définition.', { pairs: [
    ['SLI', 'Ce qu’on mesure réellement'], ['SLO', 'L’objectif interne'], ['SLA', 'L’engagement contractuel'], ['Budget d’erreur', 'L’écart entre 100 % et le SLO'], ['MTTR', 'Le temps de remise en service'], ['N+1', 'Un nœud de plus que le strict nécessaire au pic'] ] }),
  recap('99,9 % = 8 h 46 par an ou 43 min par mois : un SLA se lit sur sa période.', 'En série les disponibilités se multiplient ; en parallèle les indisponibilités se multiplient, si les pannes sont indépendantes.', 'On agit surtout sur le MTTR : détecter et basculer vite.', 'Actif/actif exige un état partagé et un dimensionnement N+1 ; actif/passif exige de tester le passif.'),
], [
  ['Combien d’arrêt autorise 99,9 % par an ?', 'Environ 8 h 46 min (43 min par mois de 30 jours).'],
  ['Comment se calcule la disponibilité de composants en série ?', 'Par le produit des disponibilités : A = A1 × A2 × … × An.'],
  ['Comment se calcule la disponibilité de deux composants en parallèle ?', 'A = 1 − (1 − A1)(1 − A2), si leurs pannes sont indépendantes.'],
  ['Quelle différence entre SLO et SLA ?', 'Le SLO est l’objectif interne ; le SLA est l’engagement contractuel, moins ambitieux, assorti de pénalités.'],
  ['Quelle est la formule de disponibilité avec MTBF et MTTR ?', 'A = MTBF / (MTBF + MTTR).'],
  ['Qu’impose la règle N+1 ?', 'Pouvoir perdre un nœud au pic de charge sans dépasser la capacité des nœuds restants.'],
]),

/* ====================================================================== 2 */
ch(2, 'Le répartiteur, pièce par pièce', 38,
  'HAProxy reçoit, choisit, transmet. Avant de l’installer devant la billetterie, il faut savoir lire sa configuration ligne par ligne.',
  ['Distinguer la répartition de niveau 4 et de niveau 7', 'Lire les sections global, defaults, frontend et backend', 'Valider une configuration et piloter le service avec systemd', 'Placer un premier répartiteur devant deux frontaux'], [
  say('Niveau 4 ou niveau 7', `<p>Un répartiteur se place entre les clients et les serveurs. Celui d’Aurora sera <b>HAProxy</b>, le logiciel libre de répartition le plus répandu sous Linux. Il peut travailler à deux niveaux du modèle OSI :</p>
<div class="duo"><div><h4>Niveau 4 (<code>mode tcp</code>)</h4><p>Il voit des connexions TCP : adresse, port. Il choisit un serveur à l’ouverture de la connexion et recopie les octets dans les deux sens. Rapide, universel (PostgreSQL, SMTP, LDAP, TLS non déchiffré), mais aveugle au contenu : pas de routage par URL, pas de cookie.</p></div>
<div><h4>Niveau 7 (<code>mode http</code>)</h4><p>Il comprend HTTP : méthode, chemin, en-têtes, cookies. Il peut router <code>/api/</code> ailleurs, insérer un cookie, ajouter <code>X-Forwarded-For</code>, terminer TLS, répondre lui-même une erreur propre. Un peu plus de travail par requête, énormément plus de possibilités.</p></div></div>
<p>Pour la billetterie, ce sera le niveau 7. On garde le niveau 4 pour les protocoles que HAProxy ne comprend pas, ou quand on ne veut pas déchiffrer.</p>`),
  game('sort', 'Niveau 4 ou niveau 7 ?', 'Range chaque besoin d’Aurora selon le niveau dont le répartiteur a besoin pour le satisfaire.', {
    cats: ['Niveau 4 (mode tcp)', 'Niveau 7 (mode http)'],
    items: [
      ['Envoyer les adresses qui commencent par /api/ vers d’autres serveurs', 1, 'Le chemin fait partie de la requête HTTP : il faut la lire, donc le niveau 7.'],
      ['Répartir les connexions vers deux serveurs PostgreSQL (port 5432)', 0, 'HAProxy ne comprend pas le protocole de PostgreSQL : il relaie la connexion TCP sans l’ouvrir.'],
      ['Garder un supporter sur le même serveur grâce à un cookie', 1, 'Un cookie est un en-tête HTTP : il n’existe qu’au niveau 7.'],
      ['Relayer du HTTPS sans le déchiffrer, le serveur gardant sa clé privée', 0, 'Sans déchiffrer, HAProxy ne voit que des octets chiffrés : niveau 4.'],
      ['Répartir l’annuaire LDAP interne', 0, 'Protocole non HTTP : relais de connexions TCP.'],
      ['Ajouter à chaque requête un en-tête qui donne l’adresse du client', 1, 'Ajouter un en-tête, c’est modifier la requête HTTP : niveau 7.'],
    ] }),
  say('L’anatomie de haproxy.cfg', `<p>Le fichier a quatre types de sections. Les mots-clés sont toujours en anglais ; l’indentation est libre.</p>
${cfg(`global                         <span class="cm"># le processus : journaux, socket d'admin, utilisateur, TLS par défaut</span>
	log /dev/log local0
	stats socket /run/haproxy/admin.sock mode 660 level admin
	user haproxy
	group haproxy

defaults                       <span class="cm"># valeurs héritées par les sections qui suivent</span>
	mode http
	option httplog
	timeout connect 5s
	timeout client  50s
	timeout server  50s

frontend fe_billetterie        <span class="cm"># ce qui reçoit les clients</span>
	bind 10.10.20.91:80
	default_backend be_web

backend be_web                 <span class="cm"># le groupe de serveurs et la façon de répartir</span>
	balance roundrobin
	server web01 10.10.20.80:80 check
	server web02 10.10.20.81:80 check`)}
<p>Une section <code>listen</code> combine frontal et backend (pratique pour la page de statistiques). Les <code>timeout</code> bornent les attentes : <code>connect</code> pour joindre un serveur, <code>client</code> et <code>server</code> pour le silence toléré de chaque côté. Le mot-clé <code>check</code> active la sonde : sans lui, HAProxy enverra des clients à un serveur éteint.</p>`),
  game('match', 'Qui fait quoi ?', 'Associe chaque mot-clé à son rôle.', { pairs: [
    ['bind', 'Adresse et port sur lesquels le frontal écoute'], ['default_backend', 'Backend utilisé quand aucune règle ne s’applique'], ['balance', 'Algorithme de choix du serveur'], ['server … check', 'Un serveur du backend, avec sonde de santé'], ['timeout client', 'Inactivité tolérée côté client'], ['stats socket', 'Socket d’administration à chaud'] ] }),
  say('Valider, démarrer, lire', `<p>Sur Debian 13, HAProxy 3.0 (branche maintenue jusqu’en 2029) tourne sous systemd en mode <b>maître-ouvrier</b> : un processus maître lit la configuration et lance un ouvrier qui sert le trafic.</p>
${cfg(`<span class="cm"># toujours valider avant d'appliquer</span>
haproxy -c -f /etc/haproxy/haproxy.cfg
<span class="ok">Configuration file is valid</span>

<span class="cm"># une faute de frappe est refusée, avec le numéro de ligne et une suggestion</span>
<span class="ko">[ALERT]    (2440) : config : parsing [/etc/haproxy/haproxy.cfg:43] : 'server web02' unknown keyword 'chek'. Did you mean 'check' maybe ?</span>

systemctl enable haproxy        <span class="cm"># au démarrage de la machine</span>
systemctl reload haproxy        <span class="cm"># nouvelle configuration, sans couper les connexions</span>
systemctl restart haproxy       <span class="cm"># arrêt complet, puis démarrage : à réserver au premier lancement</span>
journalctl -u haproxy -n 20 --no-pager`)}
<p>La configuration par défaut de Debian ne contient aucun frontal : <code>haproxy -c</code> répond alors « Configuration file has no error but will not start (no listener) ». Rien n’est cassé, il n’y a simplement rien à servir.</p>`),
  quiz('Tu modifies <code>haproxy.cfg</code> et lances directement <code>systemctl restart haproxy</code>. La nouvelle configuration contient une faute. Que se passe-t-il ?',
    ['Le service s’arrête, échoue à redémarrer, et la billetterie est coupée', 'HAProxy garde l’ancienne configuration et journalise l’erreur', 'systemd refuse le redémarrage tant que la configuration est invalide'],
    0, 'restart, c’est stop puis start : l’ancien processus est déjà arrêté quand le nouveau refuse de démarrer. Avec reload, l’unité Debian valide d’abord la configuration (<code>haproxy -c</code> dans ExecReload) : en cas d’erreur, l’ancien ouvrier continue de servir. D’où la règle : <code>haproxy -c</code>, puis <code>reload</code>.'),
  say('Observer le résultat', `<p>Trois outils suffisent pour savoir ce que fait le répartiteur :</p>
${cfg(`ss -tlnp                                <span class="cm"># HAProxy écoute-t-il là où on l'attend ?</span>
LISTEN 0  4096   10.10.20.91:80   0.0.0.0:*   users:(("haproxy",pid=2444,fd=7))

curl -sI http://10.10.20.91/            <span class="cm"># qui a répondu ?</span>
HTTP/1.1 200 OK
server: nginx/1.26.3
x-served-by: web01                      <span class="cm"># en-tête ajouté par nginx sur chaque frontal</span>

echo "show stat" | socat stdio /run/haproxy/admin.sock | cut -d, -f1,2,18
# pxname,svname,status
be_web,web01,UP
be_web,web02,UP`)}
<p>La troisième ligne parle au <b>socket d’administration</b> déclaré dans <code>global</code> : un fichier spécial par lequel on dialogue avec HAProxy en marche. <code>echo</code> écrit la commande <code>show stat</code>, <code>socat</code> la porte jusqu’au socket et affiche la réponse (un tableau CSV), <code>cut -d, -f1,2,18</code> n’en garde que trois colonnes : backend, serveur, état.</p>
<p>Remarque aussi les noms d’en-têtes en minuscules : HAProxy les normalise, et HTTP ne distingue pas la casse.</p>`),
  say('Écrire dans haproxy.cfg', `<p>Deux façons de modifier le fichier. La plus courante sur un serveur Debian : l’éditeur plein écran <b>nano</b>. <code>nano /etc/haproxy/haproxy.cfg</code> ouvre le fichier ; flèches pour te déplacer, tu tapes directement ; <kbd>Ctrl</kbd>+<kbd>O</kbd> puis Entrée enregistre, <kbd>Ctrl</kbd>+<kbd>X</kbd> quitte (nano demande d’enregistrer si tu as oublié).</p>
<p>L’autre, vue dans le cours Linux et pratique pour coller un bloc entier : ajouter les sections à la fin du fichier avec un heredoc.</p>
${cfg(`cat >> /etc/haproxy/haproxy.cfg <<'EOF'
frontend fe_billetterie
	bind 10.10.20.91:80
	default_backend be_web
EOF`)}
<div class="tip"><code>&gt;&gt;</code> ajoute à la fin ; <code>&gt;</code> écraserait tout le fichier, sections <code>global</code> et <code>defaults</code> comprises. Relis avec <code>cat</code> avant de valider.</div>`),
  game('order', 'Mettre lb01 en service', 'Remets dans l’ordre les gestes de la première mise en service du répartiteur.', { items: [
    'Lire la configuration existante : cat /etc/haproxy/haproxy.cfg', 'Ajouter les sections frontend et backend (avec nano, ou cat >> … <<\'EOF\')', 'Valider : haproxy -c -f /etc/haproxy/haproxy.cfg', 'Activer au démarrage et lancer : systemctl enable haproxy, puis systemctl restart haproxy', 'Vérifier l’écoute : ss -tlnp', 'Interroger deux fois la billetterie avec curl -sI et comparer x-served-by' ] }),
  mission(1, 'lb01 est installé, vide. Place-le devant web01 et web02, valide, démarre, et prouve que les deux frontaux servent.'),
  quiz('Après la mission, Quentin veut aussi faire passer les connexions SSH d’administration par lb01, vers les frontaux. Quel mode HAProxy faudrait-il pour ce flux ?',
    ['mode http, avec une ACL sur l’en-tête Host pour choisir le frontal', 'Aucun : HAProxy ne relaie que HTTP et HTTPS, pas les autres protocoles', 'mode tcp : HAProxy ne comprend pas SSH, il ne peut que relayer la connexion'],
    2, 'SSH n’est pas du HTTP : en <code>mode http</code>, HAProxy rejetterait la connexion comme une requête invalide. En <code>mode tcp</code>, il relaie n’importe quel protocole TCP sans le comprendre. Cela dit, le bon outil pour SSH reste un bastion : un répartiteur n’authentifie personne.'),
  recap('Niveau 4 relaie des connexions ; niveau 7 comprend HTTP et peut router, réécrire, persister.', 'global, defaults, frontend, backend (et listen) : chacun son rôle ; defaults est hérité.', 'haproxy -c avant toute application ; reload garde le service si la configuration est fausse, restart non.', 'ss -tlnp, curl -sI et show stat suffisent à vérifier un répartiteur.'),
], [
  ['Quelle différence entre mode tcp et mode http dans HAProxy ?', 'tcp relaie des connexions sans comprendre leur contenu ; http comprend les requêtes et permet routage, cookies, en-têtes, TLS.'],
  ['Que contient la section defaults ?', 'Des valeurs (mode, options, timeouts) héritées par les frontend, backend et listen qui la suivent.'],
  ['Comment valider une configuration HAProxy ?', 'haproxy -c -f /etc/haproxy/haproxy.cfg, qui répond « Configuration file is valid ».'],
  ['Pourquoi préférer reload à restart ?', 'reload valide puis remplace l’ouvrier sans fermer les sockets d’écoute ; une configuration fausse laisse l’ancien servir. restart coupe d’abord.'],
  ['Que fait le mot-clé check sur une ligne server ?', 'Il active la sonde de santé : sans lui, HAProxy considère le serveur toujours disponible.'],
]),

/* ====================================================================== 3 */
ch(3, 'Des sondes qui disent la vérité', 36,
  'Un répartiteur ne vaut que ce que valent ses sondes. Une sonde trop optimiste envoie des clients vers un serveur mort ; une sonde trop zélée éteint tout.',
  ['Distinguer sondes TCP et sondes HTTP applicatives', 'Régler inter, fall et rise et calculer le temps de détection', 'Concevoir un point /health utile', 'Lire l’état des serveurs dans les journaux et la page de statistiques'], [
  quiz('La sonde de lb01 vérifie que le port 80 de chaque frontal accepte une connexion. Sur web02, nginx tourne mais l’application derrière lui est arrêtée. Que voit HAProxy ?',
    ['web02 DOWN, puisque l’application ne répond pas', 'web02 UP : le port 80 répond, la sonde est satisfaite', 'web02 en état inconnu jusqu’au prochain redémarrage'],
    1, 'Une sonde TCP ne teste qu’une chose : la poignée de main TCP. nginx l’accepte, puis répond 502 à chaque client parce que son amont est mort. HAProxy continue donc à lui envoyer sa part du trafic. C’est la panne la plus fréquente des répartiteurs mal réglés.', true),
  say('TCP, HTTP, applicatif', `<p>Trois profondeurs de sonde, du plus superficiel au plus fidèle :</p>
${cfg(`server web01 10.10.20.80:80 check                <span class="cm"># L4 : la connexion TCP s'ouvre → L4OK</span>

option httpchk                                   <span class="cm"># L7 : une vraie requête HTTP</span>
http-check send meth GET uri /health ver HTTP/1.1 hdr Host billetterie.aurora-sport.fr
http-check expect status 200                     <span class="cm"># sinon L7STS (mauvais statut)</span>`)}
<p>Avec HTTP/1.1, l’en-tête <code>Host</code> est obligatoire : sans lui, beaucoup de serveurs répondent 400, et ton frontal sain sera déclaré mort. Sans <code>http-check expect</code>, HAProxy accepte tout statut 2xx et 3xx : une redirection vers une page d’erreur passerait pour un succès.</p>
<p>Les états d’une sonde se lisent dans <code>LastChk</code> : <b>L4OK</b>, <b>L4CON</b> (connexion refusée), <b>L4TOUT</b> (pas de réponse : machine éteinte ou filtrée), <b>L7OK/200</b>, <b>L7STS/502</b>, <b>L7TOUT</b> (requête sans réponse dans le délai).</p>`),
  say('inter, fall, rise : le temps de détection', `<p>Trois réglages, souvent posés une fois pour toutes avec <code>default-server</code>, une ligne du backend qui donne des valeurs par défaut à toutes ses lignes <code>server</code> :</p>
${cfg(`default-server inter 2s fall 3 rise 2
<span class="cm">#  inter : une sonde toutes les 2 s
#  fall  : 3 échecs consécutifs pour passer DOWN  → détection en ≈ 6 s
#  rise  : 2 succès consécutifs pour revenir UP   → retour en ≈ 4 s</span>`)}
<p>Plus court, on détecte plus vite mais on risque le <b>battement</b> (un serveur chargé qui rate une sonde sort, revient, ressort). Plus long, les clients subissent la panne plus longtemps. Pour une billetterie, 2 s × 3 est un bon point de départ ; pour une API lente, augmente plutôt <code>timeout check</code> que <code>inter</code>.</p>
<p>Au démarrage ou après un rechargement, un serveur est considéré UP, mais la <b>première</b> sonde ratée le fait tomber directement : un frontal en panne ne reçoit donc qu’une seconde de trafic.</p>`),
  game('diff', 'La sonde qui ment', 'Dans chaque paire, trouve la ligne qui explique l’écart entre les deux répartiteurs.', {
    heads: ['Paramètre', 'lb01', 'lb02'], rounds: [
      { p: 'Sur lb01, web02 est DOWN pendant la panne applicative ; sur lb02, il reste UP.', f: [['balance', 'roundrobin', 'roundrobin'], ['option httpchk', 'oui', 'non'], ['inter', '2s', '2s'], ['fall', '3', '3']], a: 1, w: 'Sans option httpchk, lb02 ne fait qu’une sonde TCP : nginx accepte la connexion, web02 paraît sain.' },
      { p: 'Les deux sondent /health, mais lb02 déclare tous les serveurs DOWN avec « L7STS/400 ».', f: [['uri', '/health', '/health'], ['ver', 'HTTP/1.1', 'HTTP/1.1'], ['hdr Host', 'billetterie.aurora-sport.fr', '(absent)'], ['expect', 'status 200', 'status 200']], a: 2, w: 'HTTP/1.1 sans en-tête Host est une requête invalide : nginx répond 400 Bad Request, et la sonde échoue sur des serveurs parfaitement sains.' },
      { p: 'Une panne de web03 est détectée en 6 s sur lb01, en 90 s sur lb02.', f: [['inter', '2s', '30s'], ['fall', '3', '3'], ['rise', '2', '2'], ['timeout check', '1s', '1s']], a: 0, w: 'Temps de détection ≈ inter × fall : 2 s × 3 = 6 s contre 30 s × 3 = 90 s. Pendant 90 s, un tiers des clients tombe sur un serveur mort.' },
    ] }),
  quiz('Avec <code>inter 2s fall 3 rise 2</code>, web02 répond 502 depuis 7 secondes. Combien de temps faut-il, au pire, pour qu’il sorte de la rotation après le début de la panne ?',
    ['Environ 6 secondes (trois sondes ratées à 2 s d’intervalle)', 'Environ 4 secondes (deux sondes, valeur de rise)', '2 secondes : la première sonde ratée suffit toujours'],
    0, 'fall règle le passage à DOWN : trois échecs consécutifs, espacés de inter, soit environ 6 s (un peu plus selon l’instant où tombe la première sonde). rise ne sert qu’au retour. La sortie à la première sonde ratée n’arrive qu’au démarrage ou après un rechargement, quand le serveur n’a encore jamais été vérifié.'),
  say('Concevoir /health', `<p>Ce que renvoie <code>/health</code> décide de qui reçoit du trafic. Deux écoles :</p>
<div class="duo"><div><h4>Sonde superficielle</h4><p>« Le processus répond. » Rapide, sans effet de bord. Mais un serveur dont la connexion à la base est cassée reste dans la rotation.</p></div>
<div><h4>Sonde profonde</h4><p>« Je peux servir une vraie requête » : connexion à la base, au cache, au service de paiement. Fidèle… et dangereuse : si la <b>base</b> tombe, <b>tous</b> les frontaux échouent leur sonde en même temps, HAProxy les retire tous et répond 503 partout, même pour les pages qui n’avaient pas besoin de la base.</p></div></div>
<div class="tip">Bon compromis : /health vérifie ce qui est <b>propre au serveur</b> (processus, mémoire, disque, connexion locale) et signale les dépendances communes sans échouer pour elles. La panne d’une dépendance partagée se surveille ailleurs (supervision), elle ne doit pas vider le backend.</div>`),
  game('haStats', 'Lire la page de statistiques', 'La page de HAProxy dit tout, à condition de la lire : couleur, colonne Status et colonne LastChk.', { set: 'c3' }),
  say('Retoucher une section', `<p>Pour la mission, il faudra <b>remplacer</b> le backend existant. Dans nano, tu ajoutes simplement les lignes dans la section. En ligne de commande, la méthode la plus sûre : repérer la section, la supprimer jusqu’à la fin du fichier, puis la réécrire complète.</p>
${cfg(`<span class="cm"># où est la section, que contient-elle ?</span>
grep -n -A4 "^backend be_web" /etc/haproxy/haproxy.cfg
<span class="cm"># supprime de cette ligne jusqu'à la fin du fichier ($)</span>
sed -i '/^backend be_web/,$d' /etc/haproxy/haproxy.cfg
<span class="cm"># réécrit le backend complet</span>
cat >> /etc/haproxy/haproxy.cfg <<'EOF'
…
EOF`)}
<p>Ça ne marche que si <code>be_web</code> est la <b>dernière</b> section : vérifie-le avec le <code>grep</code>. Pour compter les erreurs vues par les clients, demande à <code>curl</code> le seul code HTTP : <code>curl -s -o /dev/null -w "%{http_code}\\n" http://10.10.20.91/</code>.</p>`),
  mission(2, 'La moitié des clients reçoit 502, et pourtant tout est vert. Donne au répartiteur une sonde qui dit la vérité.'),
  recap('Une sonde TCP ne prouve que l’ouverture du port ; seule une sonde HTTP sur une URL applicative voit un frontal malade.', 'HTTP/1.1 exige l’en-tête Host dans la sonde ; expect fixe ce qui compte comme succès.', 'Détection ≈ inter × fall ; retour ≈ inter × rise.', '/health vérifie ce qui est propre au serveur : une dépendance commune ne doit pas vider tout le backend.'),
], [
  ['Que signifie L4OK dans la colonne LastChk ?', 'Que la connexion TCP au port sondé a réussi, sans rien vérifier de l’application.'],
  ['Pourquoi l’en-tête Host est-il indispensable dans une sonde HTTP/1.1 ?', 'Il est obligatoire en HTTP/1.1 : sans lui, le serveur répond 400 et la sonde échoue sur un serveur sain.'],
  ['Comment estimer le temps de détection d’une panne ?', 'Environ inter × fall (par exemple 2 s × 3 = 6 s).'],
  ['Quel risque fait courir une sonde /health trop profonde ?', 'Si une dépendance commune (base) tombe, tous les serveurs échouent ensemble et le backend se vide : 503 partout.'],
  ['Que signifie L4CON ?', 'Connexion refusée : rien n’écoute sur le port sondé.'],
  ['Que règle http-check expect ?', 'Ce qui compte comme réponse saine (par exemple status 200) ; sans lui, tout 2xx ou 3xx passe.'],
]),

/* ====================================================================== 4 */
ch(4, 'Algorithmes, persistance et vraies adresses', 40,
  'Répartir, ce n’est pas seulement alterner. Il faut savoir garder un client sur son serveur, et rendre aux serveurs l’adresse du client.',
  ['Choisir entre roundrobin, leastconn, source et hachage cohérent', 'Mettre en place une persistance par cookie et en connaître les limites', 'Transmettre l’adresse du client avec X-Forwarded-For ou le protocole PROXY', 'Router par chemin vers des backends distincts'], [
  say('Les algorithmes', `<div class="idgrid"><div><b>roundrobin</b><span>Chacun son tour, pondéré par <code>weight</code>. Dynamique : poids modifiables à chaud, serveurs ajoutables par le socket. Le choix par défaut.</span></div>
<div><b>leastconn</b><span>Le serveur qui a le moins de connexions en cours. Pour des requêtes de durées très variables, les connexions longues, WebSocket.</span></div>
<div><b>source</b><span>Hachage de l’adresse du client : toujours le même serveur pour la même adresse. Fragile derrière un NAT d’opérateur ou quand l’adresse change.</span></div>
<div><b>uri, hdr(…), url_param</b><span>Hachage d’un élément de la requête, pour qu’une même ressource aille au même serveur (caches). Avec <code>hash-type consistent</code>, l’arrivée ou le départ d’un serveur ne déplace qu’une petite partie des clés.</span></div>
<div><b>random(2)</b><span>Deux serveurs tirés au hasard, on garde le moins chargé. Excellent pour de grands backends et plusieurs répartiteurs indépendants.</span></div>
<div><b>first</b><span>Remplit le premier serveur jusqu’à son <code>maxconn</code> avant de passer au suivant. Pour économiser des instances, pas pour répartir.</span></div></div>`),
  game('haBalance', 'Quel algorithme ?', 'Pour chaque situation, choisis la ligne balance qui convient.', {}),
  say('Pourquoi le panier disparaît', `<p>L’application de billetterie garde le panier <b>en mémoire</b>, sur le frontal qui a créé la session. Si la requête suivante part sur un autre frontal, celui-ci ne connaît pas ce panier : il est vide. Deux familles de solutions :</p>
<div class="duo"><div><h4>Rendre les frontaux sans état</h4><p>Sessions dans un stockage partagé (Redis, base). C’est la bonne réponse à terme : n’importe quel serveur peut servir n’importe qui, la panne d’un frontal ne perd aucun panier. Chez Aurora, c’est la refonte prévue en 2027.</p></div>
<div><h4>Persistance au répartiteur</h4><p>Le répartiteur renvoie toujours un client vers le même serveur. Rapide à mettre en place, mais si ce serveur tombe, ses paniers sont perdus quand même : la persistance cache le problème, elle ne le résout pas.</p></div></div>`),
  say('Le cookie de persistance', `<p>La méthode la plus robuste au niveau 7 : HAProxy pose un cookie qui désigne le serveur.</p>
${cfg(`backend be_web
	cookie SRVID insert indirect nocache httponly
	server web01 10.10.20.80:80 check cookie w1
	server web02 10.10.20.81:80 check cookie w2

<span class="cm"># première réponse au client</span>
set-cookie: SRVID=w1; path=/; HttpOnly
cache-control: private`)}
<ul><li><code>insert</code> : HAProxy crée le cookie lui-même, l’application n’a rien à faire.</li><li><code>indirect</code> : le cookie n’est pas transmis au serveur (et pas réémis s’il est déjà correct).</li><li><code>nocache</code> : ajoute <code>Cache-Control: private</code> pour qu’un cache partagé ne distribue pas le même <code>Set-Cookie</code> à tout le monde.</li><li><code>httponly</code> : invisible du JavaScript de la page.</li></ul>
<p>Si <code>web01</code> tombe, le client qui présente <code>SRVID=w1</code> est envoyé ailleurs (son panier est perdu, mais il est servi). Un serveur en DRAIN continue de recevoir les clients qui ont son cookie : c’est ce qui permet de le vider en douceur.</p>`),
  quiz('Un consultant propose <code>balance source</code> au lieu du cookie, « plus simple ». La moitié des supporters achètent depuis un téléphone en 4G. Quel est le risque principal ?',
    ['Aucun : l’adresse source d’un client reste stable pendant toute sa session d’achat', 'balance source est incompatible avec HTTP/2, que la billetterie utilise côté client', 'Les clients d’un même NAT d’opérateur s’entassent sur un serveur, et changer de réseau change de serveur'],
    2, 'Les opérateurs mobiles partagent quelques adresses publiques entre des milliers d’abonnés (CGNAT) : le hachage de la source les envoie tous au même frontal. Et l’adresse change en passant du Wi-Fi à la 4G : le panier est perdu quand même. balance source fonctionne avec HTTP/2, et l’adresse d’un mobile change bel et bien en cours de session ; ce n’est donc pas « sans risque ».'),
  say('Rendre l’adresse du client', `<p>Derrière un répartiteur, le frontal voit toutes les connexions venir de lb01. Ses journaux, sa limitation de débit, son anti-fraude deviennent aveugles. Deux mécanismes :</p>
${cfg(`<span class="cm"># Niveau 7 : un en-tête HTTP ajouté par HAProxy</span>
option forwardfor                    <span class="cm">→ X-Forwarded-For: 203.0.113.45</span>

<span class="cm"># côté nginx : faire confiance à cet en-tête, mais seulement s'il vient des répartiteurs</span>
set_real_ip_from 10.10.20.91;
set_real_ip_from 10.10.20.92;
real_ip_header X-Forwarded-For;

<span class="cm"># Niveau 4 : le protocole PROXY, une ligne envoyée avant les données</span>
server web01 10.10.20.80:80 send-proxy-v2     <span class="cm"># côté HAProxy</span>
listen 80 proxy_protocol;                     <span class="cm"># côté nginx (le serveur DOIT l'attendre)</span>`)}
<div class="tip"><code>set_real_ip_from 0.0.0.0/0</code> est une faille : n’importe quel client peut alors écrire <code>X-Forwarded-For: 10.10.10.42</code> et se faire passer pour le réseau d’administration. On ne fait confiance qu’aux répartiteurs.</div>`),
  say('Router par chemin', `<p>Le niveau 7 permet d’envoyer une partie du site ailleurs, avec des réglages propres :</p>
${cfg(`frontend fe_billetterie
	acl is_api path_beg /api/
	use_backend be_api if is_api
	default_backend be_web

backend be_api
	balance leastconn            <span class="cm"># certaines requêtes API durent longtemps</span>
	option httpchk
	http-check send meth GET uri /health ver HTTP/1.1 hdr Host billetterie.aurora-sport.fr
	server web01 10.10.20.80:80 check
	server web02 10.10.20.81:80 check`)}
<p>Les règles <code>use_backend</code> sont évaluées dans l’ordre, la première qui correspond gagne. Une ACL se nomme une fois et se réutilise ; une condition peut aussi s’écrire en ligne entre accolades : <code>if { path_beg /api/ }</code>.</p>
<p>Avant ce choix, le frontal peut aussi appliquer des règles <code>http-request</code> à la requête (la refuser, la rediriger, lui ajouter un en-tête) ; après, des règles <code>http-response</code> retouchent la réponse. Tu en écriras au chapitre suivant.</p>`),
  game('order', 'Le trajet d’une requête', 'Remets dans l’ordre ce que fait HAProxy pour une requête HTTP.', { items: [
    'Accepter la connexion sur le bind du frontal', 'Évaluer les règles http-request (redirection, refus, en-têtes)', 'Choisir le backend (use_backend, sinon default_backend)', 'Appliquer la persistance (cookie) ou l’algorithme pour choisir le serveur', 'Ajouter X-Forwarded-For et transmettre la requête au serveur', 'Appliquer les règles http-response et renvoyer la réponse au client' ] }),
  mission(3, 'Les paniers se vident et l’anti-fraude bloque tout le monde. Rends la répartition persistante et rends leur adresse aux clients.'),
  recap('roundrobin par défaut, leastconn pour les durées variables, hachage cohérent pour les caches ; méfiance envers source derrière du NAT.', 'Le cookie insert indirect nocache colle un client à son serveur ; la vraie solution reste des frontaux sans état.', 'X-Forwarded-For (niveau 7) ou PROXY (niveau 4) rendent l’adresse du client ; on ne fait confiance qu’aux répartiteurs.', 'Les ACL et use_backend routent par chemin vers des backends réglés différemment.'),
], [
  ['Quand préférer leastconn à roundrobin ?', 'Quand la durée des requêtes varie beaucoup (exports, API lentes, WebSocket).'],
  ['Que font les options indirect et nocache d’un cookie insert ?', 'indirect : le cookie n’est pas transmis au serveur ; nocache : ajoute Cache-Control: private pour qu’aucun cache partagé ne le distribue.'],
  ['Pourquoi balance source est-il risqué pour des clients mobiles ?', 'Le NAT d’opérateur regroupe des milliers de clients sur peu d’adresses, et l’adresse change avec le réseau.'],
  ['Quel est le danger de set_real_ip_from 0.0.0.0/0 ?', 'N’importe quel client peut usurper son adresse en écrivant lui-même X-Forwarded-For.'],
  ['Quelle différence entre X-Forwarded-For et le protocole PROXY ?', 'XFF est un en-tête HTTP (niveau 7) ; PROXY est une ligne envoyée avant les données (niveau 4), que le serveur doit explicitement attendre.'],
  ['Que garantit hash-type consistent ?', 'Que l’ajout ou le retrait d’un serveur ne déplace qu’une petite fraction des clés (environ 1/n).'],
]),

/* ====================================================================== 5 */
ch(5, 'TLS au bord et page de statistiques', 34,
  'Le certificat se termine au répartiteur : un seul endroit à renouveler, HTTP/2 pour tous, et une page de statistiques qui ne doit pas être publique.',
  ['Choisir entre terminaison, passage direct et rechiffrement TLS', 'Préparer un PEM pour HAProxy et activer ALPN', 'Rediriger HTTP vers HTTPS et poser HSTS et X-Forwarded-Proto', 'Publier une page de statistiques protégée et savoir la lire'], [
  say('Où s’arrête TLS ?', `<div class="idgrid"><div><b>Terminaison</b><span>HAProxy déchiffre, voit la requête, la transmet en clair au frontal. Un seul certificat à gérer, routage de niveau 7 possible. Le trafic interne est en clair : acceptable sur un VLAN dédié, à justifier pour des données sensibles.</span></div>
<div><b>Rechiffrement</b><span>HAProxy déchiffre, puis rechiffre vers le serveur (<code>server … ssl verify required ca-file …</code>). Niveau 7 et chiffrement de bout en bout, au prix de deux poignées de main.</span></div>
<div><b>Passage direct</b><span><code>mode tcp</code> : HAProxy ne déchiffre rien et relaie (il peut lire le SNI pour choisir le backend). Le serveur garde la clé, mais plus de cookie, plus de règles HTTP.</span></div></div>
<p>Pour la billetterie, Aurora choisit la terminaison : les frontaux sont dans le VLAN 20, filtré, et le gain en exploitation est net.</p>`),
  quiz('Avec la terminaison TLS au répartiteur, que voit l’application sur web01 si on ne fait rien de plus ?',
    ['Une requête en HTTP clair, sans savoir que le client était en HTTPS', 'Une requête HTTPS, puisque le client a utilisé HTTPS', 'Rien : nginx refusera la requête faute de certificat'],
    0, 'Le frontal reçoit du HTTP en clair venant de lb01. S’il construit une URL absolue (redirection, lien de paiement), il écrira <code>http://</code> et créera une boucle ou un contenu mixte. D’où l’en-tête <code>X-Forwarded-Proto: https</code>, que l’application doit lire. nginx n’a besoin d’aucun certificat pour du HTTP clair.', true),
  say('Le PEM et la ligne bind', `<p>HAProxy attend <b>un seul fichier</b> par certificat : le certificat du site, puis les intermédiaires, puis la clé privée.</p>
${cfg(`cat /etc/ssl/aurora/billetterie.crt /etc/ssl/private/billetterie.key > /etc/haproxy/certs/billetterie.pem
chmod 600 /etc/haproxy/certs/billetterie.pem

frontend fe_billetterie
	bind 10.10.20.91:80
	bind 10.10.20.91:443 ssl crt /etc/haproxy/certs/billetterie.pem alpn h2,http/1.1
	http-request redirect scheme https code 301 unless { ssl_fc }
	http-request set-header X-Forwarded-Proto https if { ssl_fc }
	http-response set-header Strict-Transport-Security "max-age=31536000"`)}
<p><code>{ ssl_fc }</code> est une condition vraie quand le client est arrivé en TLS : on redirige <code>unless</code> (sauf si) elle est vraie, on pose <code>X-Forwarded-Proto</code> <code>if</code> elle l’est. Si la clé manque dans le PEM, la validation échoue clairement : « unable to load SSL private key from PEM file ». <code>alpn h2,http/1.1</code> propose HTTP/2 aux navigateurs, HTTP/1.1 aux autres. <code>crt</code> accepte aussi un répertoire : HAProxy choisit alors le certificat d’après le SNI.</p>
<div class="tip">HSTS dit au navigateur : « pendant un an, ne me parle plus qu’en HTTPS ». Commence par une durée courte si tu n’es pas sûr de tous tes sous-domaines ; un max-age d’un an ne se rattrape pas en cas d’erreur.</div>`),
  game('pick', 'Diagnostic TLS', 'Pour chaque symptôme, choisis la cause la plus probable.', { rounds: [
    { p: '<code>haproxy -c</code> : « unable to load SSL private key from PEM file \'/etc/haproxy/certs/billetterie.pem\' ».', o: ['Le PEM ne contient que le certificat', 'Le certificat a expiré', 'Le port 443 est déjà utilisé'], a: 0, w: 'Le fichier doit contenir le certificat, les intermédiaires et la clé. Un certificat expiré se charge (le client le refusera) ; un port occupé est une erreur au démarrage, pas à la validation.' },
    { p: 'Le navigateur affiche « boucle de redirection » après l’activation de la redirection HTTPS.', o: ['L’ALPN est mal réglé', 'L’application redirige elle-même vers http:// faute de lire X-Forwarded-Proto', 'Le certificat n’est pas signé par une autorité reconnue'], a: 1, w: 'L’application croit recevoir du HTTP (en clair depuis lb01), redirige vers… http://, que HAProxy renvoie vers https://, et ainsi de suite. X-Forwarded-Proto ou une configuration de l’application règle la boucle.' },
    { p: 'Certains téléphones anciens obtiennent « certificate unknown », les navigateurs récents non.', o: ['Le PEM ne contient pas le certificat intermédiaire', 'HSTS est trop long', 'Il faut ajouter alpn http/1.0'], a: 0, w: 'Sans intermédiaire, seuls les clients qui l’ont déjà en cache (ou qui savent le télécharger) construisent la chaîne. La chaîne complète doit être servie.' },
  ] }),
  say('La page de statistiques', `<p>La page de HAProxy est souvent le premier écran ouvert en incident. On la publie sur un port d’administration, jamais sur le frontal public :</p>
${cfg(`frontend stats
	bind *:8404
	acl adm src 10.10.10.0/24 127.0.0.1
	http-request deny unless adm
	stats enable
	stats uri /stats
	stats refresh 10s
	stats admin if adm              <span class="cm"># boutons d'action (drain, maint) pour le réseau d'admin</span>`)}
<p>Les couleurs ont un sens précis : <b>vert</b> UP, <b>jaune</b> UP mais en train de tomber (des sondes ont échoué, pas encore assez), <b>orange</b> DOWN mais en train de remonter, <b>rouge</b> DOWN, <b>brun</b> MAINT, <b>bleu</b> DRAIN (ces deux états d’exploitation sont l’objet du chapitre suivant). Pendant une transition, la colonne Status affiche un compteur : avec <code>fall 3</code>, « UP 2/3 » après un échec, « UP 1/3 » après deux (encore un et c’est DOWN) ; « DOWN 1/2 » veut dire qu’il manque encore une sonde réussie sur les deux exigées par <code>rise 2</code>. Ajoute <code>;csv</code> à l’URL pour la même chose en texte, exploitable par la supervision.</p>`),
  quiz('La page de statistiques montre web02 en <b>jaune</b>, « UP 1/3 ». Que faut-il en conclure ?',
    ['web02 est en maintenance programmée : il ne reçoit plus que les sessions persistantes', 'web02 a raté deux sondes sur les trois tolérées : il reçoit encore du trafic mais va peut-être tomber', 'web02 vient d’être ajouté par le socket et attend encore sa première sonde de santé'],
    1, '« UP 1/3 » : encore UP, mais il ne reste qu’une sonde ratée avant de passer DOWN (fall 3). C’est le moment de regarder le serveur, avant que le trafic ne bascule. La maintenance est en brun (MAINT) ; un serveur qui attend sa première sonde affiche « * INI » dans LastChk.'),
  game('haStats', 'Lire la page en incident', 'Deux captures de la page de statistiques, deux diagnostics.', { set: 'c5' }),
  mission(4, 'Le certificat est arrivé. Termine TLS sur lb01, redirige HTTP, pose HSTS, et publie une page de statistiques réservée à l’administration.'),
  recap('Terminaison, rechiffrement ou passage direct : un choix entre visibilité de niveau 7 et chiffrement de bout en bout.', 'HAProxy veut un PEM unique : certificat, intermédiaires, clé, en 600.', 'Redirection 301, HSTS et X-Forwarded-Proto vont ensemble quand TLS se termine au répartiteur.', 'La page de statistiques se protège par ACL et se lit par ses couleurs et sa colonne LastChk.'),
], [
  ['Que contient le fichier PEM attendu par HAProxy ?', 'Le certificat du site, les certificats intermédiaires et la clé privée, dans un seul fichier.'],
  ['À quoi sert alpn h2,http/1.1 sur un bind ?', 'À négocier HTTP/2 avec les clients qui le savent, HTTP/1.1 avec les autres.'],
  ['Pourquoi transmettre X-Forwarded-Proto ?', 'Pour que l’application sache que le client était en HTTPS et construise des URL correctes (sans boucle de redirection).'],
  ['Que signifie une ligne jaune « UP 1/3 » sur la page de statistiques ?', 'Le serveur est encore UP mais a raté des sondes : il ne lui reste qu’un échec avant DOWN.'],
  ['Quelle couleur pour DRAIN et pour MAINT ?', 'Bleu pour DRAIN (plus de nouvelles sessions), brun pour MAINT.'],
  ['Comment obtenir la page de statistiques en texte ?', 'En ajoutant ;csv à l’URI de la page (ou par show stat sur le socket).'],
]),

/* ====================================================================== 6 */
ch(6, 'Opérer sans couper', 36,
  'Mettre à jour un serveur en pleine vente, sans qu’un seul supporter le remarque. Le socket d’administration est ton meilleur outil.',
  ['Utiliser l’API d’exécution par le socket d’administration', 'Vider un serveur (DRAIN), le mettre en maintenance et le remettre', 'Ajouter un serveur à chaud et le rendre durable', 'Comprendre ce que garde et ce que perd un rechargement'], [
  say('Le socket d’administration', `<p>La ligne <code>stats socket /run/haproxy/admin.sock mode 660 level admin</code> ouvre une API d’exécution : on interroge et on modifie le processus en marche, sans toucher au fichier ni recharger.</p>
${cfg(`echo "show servers state be_web" | socat stdio /run/haproxy/admin.sock
1
# be_id be_name srv_id srv_name srv_addr srv_op_state srv_admin_state srv_uweight …
3 be_web 1 web01 10.10.20.80 2 0 1 1 1832 6 3 4 6 0 0 0 - 80 - 0 0 - - 0
3 be_web 2 web02 10.10.20.81 2 8 1 1   41 6 3 4 6 0 0 0 - 80 - 0 0 - - 0

<span class="cm"># srv_op_state 2 = en marche ; srv_admin_state 0 = prêt, 1 = MAINT forcée, 8 = DRAIN forcé</span>

echo "set server be_web/web02 weight 50%" | socat stdio /run/haproxy/admin.sock
<span class="cm"># poids changé à chaud : web02 reçoit moitié moins de nouveaux clients</span>`)}
<p>Le niveau <code>admin</code> autorise les changements ; <code>operator</code> en autorise une partie, <code>user</code> seulement la lecture. Ce socket donne la main sur toute la production : droits du fichier stricts, et jamais exposé en TCP sur le réseau.</p>`),
  say('DRAIN, MAINT, READY', `<div class="idgrid"><div><b>set server be_web/web02 state drain</b><span>Plus aucun nouveau client. Ceux qui ont son cookie de persistance continuent d’y aller, les connexions en cours se terminent normalement. Les sondes continuent.</span></div>
<div><b>set server be_web/web02 state maint</b><span>Le serveur sort complètement : plus de trafic du tout, plus de sondes. C’est l’état pour intervenir.</span></div>
<div><b>set server be_web/web02 state ready</b><span>Retour. Depuis MAINT, le serveur doit d’abord réussir ses sondes (rise) avant de recevoir du trafic.</span></div></div>
<p>La procédure sans coupure tient en quatre temps : <b>drain</b>, attendre que les sessions tombent à zéro (<code>show stat</code>, champ <code>scur</code>, ou <code>show servers conn</code>), <b>maint</b>, intervenir, <b>ready</b>.</p>
<div class="tip">Passer directement en MAINT un serveur qui porte encore des sessions persistantes, puis redémarrer son application, coupe ces clients au milieu d’un paiement. La patience du DRAIN coûte quelques secondes ; son absence coûte des commandes.</div>`),
  game('order', 'Patcher web02 en pleine vente', 'Remets la procédure dans l’ordre.', { items: [
    'Vérifier que web01 et web03 sont UP et peuvent absorber la charge', 'set server be_web/web02 state drain', 'Attendre que les sessions de web02 tombent à zéro', 'set server be_web/web02 state maint', 'Appliquer le correctif et redémarrer l’application de web02', 'Tester /health directement sur web02', 'set server be_web/web02 state ready et attendre qu’il soit UP' ] }),
  quiz('Tu as mis web02 en DRAIN il y a une minute. <code>show stat</code> indique encore 7 sessions en cours. Que fais-tu ?',
    ['Je passe en MAINT : ces 7 sessions seront redirigées automatiquement', 'Je redémarre l’application : le DRAIN protège les clients', 'J’attends, ou je regarde qui elles sont : des sessions persistantes encore actives'],
    2, 'Ces 7 sessions sont des clients en cours (souvent un panier persistant). MAINT n’interrompt pas une connexion établie, mais redémarrer l’application la cassera. Et une fois en MAINT, leurs requêtes suivantes partent ailleurs sans leur panier. On attend, ou on décide en connaissance de cause. Le DRAIN ne protège rien si on coupe le serveur sous les clients.'),
  game('haStats', 'DRAIN ou MAINT sur la page', 'Retour à la page de statistiques, pendant une maintenance.', { set: 'c6' }),
  say('Ajouter un serveur à chaud', `<p>Depuis la branche 2.4, HAProxy accepte des serveurs dynamiques, si le backend utilise un algorithme dynamique (roundrobin, leastconn, first, random) :</p>
${cfg(`echo "add server be_web/web03 10.10.20.82:80 check cookie w3" | socat stdio /run/haproxy/admin.sock
New server registered.
echo "enable health be_web/web03" | socat stdio /run/haproxy/admin.sock
echo "set server be_web/web03 state ready" | socat stdio /run/haproxy/admin.sock`)}
<p>Le serveur arrive en <b>maintenance</b>, sondes coupées : c’est à toi de les activer, puis de le rendre prêt. Les réglages de <code>default-server</code> ne lui sont pas appliqués : précise tout sur la ligne.</p>
<p>Un serveur ajouté ainsi <b>n’existe qu’en mémoire</b>. Au prochain rechargement, HAProxy relit le fichier : s’il n’y est pas, il disparaît. On ajoute donc à chaud pour ne pas attendre, puis on inscrit dans <code>haproxy.cfg</code> et on recharge.</p>`),
  say('Ce que garde un rechargement', `<p>Avec <code>systemctl reload haproxy</code>, le maître lance un nouvel ouvrier avec la nouvelle configuration et lui transmet les <b>sockets d’écoute</b> : aucune connexion n’est refusée. L’ancien ouvrier termine ses connexions puis s’arrête (<code>hard-stop-after</code> borne cette attente).</p>
<p>Mais l’état d’exécution repart de la configuration : un serveur mis en MAINT par le socket redevient prêt, un poids modifié à chaud revient à sa valeur, un serveur dynamique disparaît. Pour garder les états, on utilise un fichier d’état :</p>
${cfg(`global
	server-state-file /var/lib/haproxy/server-state
defaults
	load-server-state-from-file global

<span class="cm"># juste avant chaque rechargement :</span>
echo "show servers state" | socat stdio /run/haproxy/admin.sock > /var/lib/haproxy/server-state`)}`),
  quiz('Lundi, web01 a été mis en MAINT par le socket pour une intervention. Mardi, quelqu’un recharge HAProxy pour un autre changement. Sans fichier d’état, que devient web01 ?',
    ['Il redevient prêt et reçoit du trafic dès que ses sondes passent', 'Il reste en MAINT : l’état est mémorisé dans le processus maître', 'HAProxy refuse le rechargement tant qu’un serveur est en MAINT'],
    0, 'Sans server-state-file, le nouvel ouvrier part de la configuration du fichier : web01 y est un serveur normal, il reçoit du trafic dès sa première sonde réussie. Si l’intervention n’était pas finie, ses clients tombent sur un serveur à moitié réparé. C’est pour cela qu’on note ce qu’on met en MAINT, qu’on utilise un fichier d’état, ou les deux.'),
  game('pick', 'Socket ou fichier ?', 'Pour chaque besoin, choisis le bon geste.', { rounds: [
    { p: 'web03 est un peu plus faible : tu veux qu’il reçoive deux fois moins de trafic, tout de suite et durablement.', o: ['set server be_web/web03 weight 50% seulement', 'weight dans le fichier, puis reload ; set server weight en attendant', 'Supprimer web03 et le rajouter'], a: 1, w: 'Le socket agit tout de suite mais s’oublie au rechargement ; le fichier dure. Faire les deux évite l’attente et la surprise.' },
    { p: 'Incident : web02 renvoie des erreurs aléatoires, tu veux le sortir en dix secondes.', o: ['Éditer haproxy.cfg et recharger', 'set server be_web/web02 state maint par le socket', 'Arrêter nginx sur web02 et attendre les sondes'], a: 1, w: 'En incident, le socket est immédiat. Arrêter nginx marche aussi, mais avec 6 s de détection et des erreurs pendant ce temps.' },
    { p: 'Tu veux savoir combien de sessions porte chaque serveur avant une maintenance.', o: ['show stat (champ scur) ou show servers conn', 'journalctl -u haproxy', 'ss -tlnp'], a: 0, w: 'Le socket donne les compteurs en direct. Les journaux racontent le passé ; ss ne montre que les sockets d’écoute.' },
  ] }),
  mission(5, 'En pleine journée de ventes : patcher web02 et faire entrer web03 dans la rotation, sans une seule erreur client.'),
  recap('Le socket d’administration (level admin) agit à chaud ; il se protège comme un accès root.', 'drain, attendre zéro session, maint, intervenir, ready : la procédure sans coupure.', 'add server crée un serveur en maintenance, sondes coupées, et seulement en mémoire : il faut l’inscrire dans le fichier.', 'Un rechargement garde les sockets d’écoute mais repart de la configuration, sauf avec un server-state-file.'),
], [
  ['Quelle différence entre DRAIN et MAINT ?', 'DRAIN refuse les nouveaux clients mais garde les sessions en cours et persistantes ; MAINT sort complètement le serveur, sondes comprises.'],
  ['Dans quel état arrive un serveur créé par add server ?', 'En maintenance, sondes désactivées : il faut enable health puis set server … state ready.'],
  ['Que perd un rechargement sans server-state-file ?', 'Les états posés à chaud : MAINT, DRAIN, poids modifiés et serveurs dynamiques.'],
  ['Pourquoi un rechargement ne refuse-t-il aucune connexion ?', 'Le maître transmet les sockets d’écoute au nouvel ouvrier ; l’ancien termine ses connexions.'],
  ['Que signifie srv_admin_state 8 dans show servers state ?', 'Que le serveur est en DRAIN forcé.'],
  ['Quels algorithmes acceptent des serveurs dynamiques ?', 'Les algorithmes dynamiques : roundrobin, leastconn, first et random.'],
]),

/* ====================================================================== 7 */
ch(7, 'Une adresse pour deux : VRRP et keepalived', 42,
  'Le répartiteur est devenu le nouveau point unique. Deux nœuds, une adresse virtuelle, et un protocole pour décider qui la porte.',
  ['Expliquer l’élection VRRP et le délai de bascule', 'Écrire une configuration keepalived en unicast avec suivi de HAProxy', 'Permettre à HAProxy de lier une adresse qu’il ne porte pas', 'Choisir entre préemption, nopreempt et preempt_delay'], [
  say('Une adresse qui se déplace', `<p>Aujourd’hui, la billetterie répond sur 10.10.20.91, l’adresse de lb01. Si lb01 s’éteint, l’adresse disparaît avec lui, et lb02 aura beau tourner, personne ne lui enverra rien.</p>
<p>L’idée : une troisième adresse, <b>10.10.20.90</b>, la <b>VIP</b> (adresse IP virtuelle). Elle n’appartient à aucune machine en propre : un seul nœud la porte à un instant donné, et si ce nœud tombe, l’autre la prend. fw01 et les clients ne connaissent que la VIP.</p>
<p>Pour décider qui la porte, les nœuds parlent <b>VRRP</b> (<i>Virtual Router Redundancy Protocol</i>). Chacun a une <b>priorité</b> : le plus prioritaire est <b>maître</b>, l’autre <b>secours</b>. Sous Linux, c’est le démon <b>keepalived</b> qui parle VRRP.</p>`),
  game('exchange', 'Une élection VRRP', 'Suis la vie de la paire lb01/lb02, annonce par annonce.', { names: ['lb01', 'lb02'], intro: 'lb01 (priorité 120) porte la VIP 10.10.20.90 ; lb02 (priorité 100) est son secours. Clique sur « Message suivant ».', steps: [
    { from: 0, label: 'Annonce VRRP · vrid 90 · prio 120', detail: 'chaque seconde (advert_int 1)', text: 'Le maître rappelle chaque seconde qu’il est vivant et quelle est sa priorité. Le groupe est identifié par un numéro, le <b>VRID</b> (90 ici), identique sur les deux nœuds.' },
    { from: 0, label: 'Annonce · prio 120', detail: 'et encore une seconde plus tard', text: 'Tant que les annonces arrivent avec une priorité plus haute que la sienne, lb02 reste secours : il écoute, il ne porte pas la VIP.' },
    { from: 0, label: '(plus aucune annonce)', detail: 'lb01 vient de s’éteindre', text: 'Plus aucune annonce. lb02 ne conclut pas tout de suite : il attend environ trois intervalles, pour ne pas basculer sur une seule annonce perdue.' },
    { from: 1, label: 'Annonce · prio 100 + ARP gratuit', detail: 'lb02 se déclare maître', text: 'lb02 devient maître, ajoute la VIP sur son interface et envoie un <b>ARP gratuit</b> : « 10.10.20.90, c’est désormais ma carte réseau ». fw01 et le commutateur mettent à jour leur table ARP, le trafic arrive sur lb02.' },
    { from: 0, label: 'Annonce · prio 120', detail: 'lb01 a redémarré', text: 'lb01 revient et annonce 120, plus que 100. Par défaut, VRRP applique la <b>préemption</b> : le nœud le plus prioritaire reprend la VIP. Seconde bascule.' },
    { from: 1, label: 'Retour en secours', detail: 'lb02 rend la VIP', text: 'lb02 entend plus prioritaire que lui et redevient secours. Avec l’option <code>nopreempt</code> de keepalived, lb01 n’aurait pas repris la VIP : elle serait restée sur lb02 jusqu’à une décision humaine.' },
  ] }),
  say('Le délai de bascule', `<p>Les annonces VRRP (RFC 3768 pour la version 2, RFC 5798 pour la version 3) forment un protocole IP à part entière, le numéro <b>112</b>, envoyé toutes les <code>advert_int</code> secondes, par défaut en multicast vers 224.0.0.18. Le secours se déclare maître après un délai calculé :</p>
${cfg(`Délai avant de se déclarer maître = 3 × advert_int + décalage
décalage = (256 − priorité) / 256 × advert_int
lb02, priorité 100, advert_int 1 → 3 + 0,61 ≈ 3,6 s`)}
<p>Le nouveau maître ajoute la VIP sur son interface et envoie des <b>ARP gratuits</b> : les voisins (pare-feu, commutateur) mettent à jour l’adresse MAC associée à la VIP. keepalived utilise par défaut la MAC réelle de l’interface ; <code>use_vmac</code> donne une MAC virtuelle 00:00:5e:00:01:<i>VRID</i>, comme dans la norme.</p>`),
  quiz('Le maître VRRP s’arrête proprement (<code>systemctl stop keepalived</code>). Le secours a advert_int 1. Combien de temps avant la bascule ?',
    ['Environ 3,6 secondes, le temps de déclarer le maître absent', 'Presque immédiatement : le maître annonce une priorité 0 en partant', 'Jamais : il faut redémarrer keepalived sur le secours'],
    1, 'En s’arrêtant proprement, keepalived envoie une annonce de priorité 0, qui signifie « je pars ». Le secours n’attend pas le délai complet et prend la VIP aussitôt. Le délai de 3 × advert_int ne joue que si le maître disparaît brutalement (machine éteinte, câble coupé, processus tué).', true),
  say('La configuration de lb01', `${cfg(`global_defs {
    router_id lb01
    enable_script_security          <span class="cm"># les scripts ne tournent pas en root</span>
    script_user keepalived_script
}

vrrp_script chk_haproxy {
    script "/usr/bin/systemctl is-active --quiet haproxy"
    interval 2
    fall 2
    rise 2
    weight -30                      <span class="cm"># échec : priorité 120 → 90, sous lb02 (100)</span>
}

vrrp_instance VI_BIL {
    state MASTER
    interface ens18
    virtual_router_id 90
    priority 120
    advert_int 1
    unicast_src_ip 10.10.20.91
    unicast_peer {
        10.10.20.92
    }
    virtual_ipaddress {
        10.10.20.90/24 dev ens18
    }
    track_script {
        chk_haproxy
    }
}`)}
<p>Lis-le de bas en haut : <code>vrrp_instance</code> décrit le groupe (VRID, priorité, VIP) ; <code>vrrp_script</code> définit un test lancé toutes les 2 s, et <code>track_script</code> le rattache à l’instance. <code>unicast_src_ip</code> et <code>unicast_peer</code> remplacent le multicast par des annonces envoyées directement à l’autre nœud : plus simple à filtrer, et indispensable quand le réseau ne transmet pas le multicast. On valide le fichier avec <code>keepalived -t</code>.</p>
<p>Sur lb02 : <code>state BACKUP</code>, priorité 100, <code>unicast_src_ip</code> et <code>unicast_peer</code> inversés. Le même VRID des deux côtés, sinon ce sont deux groupes distincts… et deux maîtres.</p>`),
  say('Poids, FAULT et chemin complet', `<p>Le suivi est ce qui rend la VIP utile : une adresse portée par un nœud dont HAProxy est mort ne sert à rien.</p>
<ul><li><b>weight négatif</b> : l’échec retire des points. Il faut que la priorité de lb01 moins le poids passe <b>sous</b> celle de lb02 : 120 − 30 = 90 &lt; 100. Avec <code>weight -10</code>, lb01 resterait à 110 et garderait la VIP, HAProxy mort.</li>
<li><b>weight 0</b> (ou absent) : l’échec met l’instance en <b>FAULT</b>, elle libère la VIP. Plus brutal, plus lisible.</li>
<li><b>track_interface</b> : la perte du lien met l’instance en FAULT.</li></ul>
<p>Le script lui-même doit exister et être exécutable par <code>keepalived_script</code>. Un chemin faux ne fait pas échouer le suivi : keepalived écrit « Disabling track script … since not found » et le <b>désactive</b>. Valide toujours avec <code>keepalived -t</code>, puis relis le journal au démarrage.</p>`),
  game('haVrrp', 'Qui porte la VIP ?', 'Cinq situations sur la paire lb01/lb02. Prévois le porteur de la VIP après chaque événement.', {}),
  say('HAProxy et une adresse qu’on n’a pas', `<p>Le frontal écoute maintenant sur la VIP : <code>bind 10.10.20.90:443 …</code>. Sur le nœud de secours, la VIP n’est pas présente et le noyau refuse de lier un socket sur une adresse absente :</p>
${cfg(`<span class="ko">[ALERT]    (2611) : Binding [/etc/haproxy/haproxy.cfg:40] for frontend fe_billetterie: cannot bind socket (Cannot assign requested address) for [10.10.20.90:80]</span>

<span class="cm"># autoriser la liaison sur une adresse non locale, et le rendre durable</span>
echo "net.ipv4.ip_nonlocal_bind = 1" > /etc/sysctl.d/99-haproxy.conf
sysctl --system`)}
<p>Autre solution : <code>bind *:443</code>, qui accepte tout ce qui arrive sur la machine, VIP comprise. Plus simple, mais le frontal écoute aussi sur l’adresse propre du nœud : à toi de décider si c’est voulu.</p>
<div class="tip">Les deux nœuds doivent avoir <b>la même</b> configuration HAProxy et les mêmes certificats. Une VIP qui bascule vers un nœud dont la configuration a dérivé, c’est une panne différente au pire moment. On copie (<code>scp</code>, Ansible), on compare (<code>sha256sum</code>), et on le vérifie à chaque exercice.</div>`),
  quiz('Après une panne de lb01, la VIP est sur lb02. lb01 revient. Avec la préemption par défaut, que se passe-t-il, et pourquoi peut-on vouloir l’éviter ?',
    ['Rien : la VIP reste sur lb02 tant qu’il est vivant', 'Les deux portent la VIP jusqu’à ce qu’un administrateur tranche', 'lb01 reprend la VIP : seconde bascule, connexions coupées une seconde fois'],
    2, 'Avec la préemption, un nœud de priorité supérieure reprend la VIP dès qu’il annonce. Chaque bascule coupe les connexions TCP en cours (HAProxy ne partage pas ses sessions entre nœuds). En plein match, on préfère souvent <code>nopreempt</code> (avec <code>state BACKUP</code> sur les deux) : la VIP reste là où elle est, et on choisit le moment du retour. <code>preempt_delay</code> est un compromis : retour automatique, mais après un délai.'),
  mission(6, 'lb01 est le nouveau point unique. Mets lb02 à côté, une VIP devant les deux, et prouve que la billetterie survit à la mort de HAProxy sur lb01.'),
  recap('VRRP : un maître par VRID, des annonces (protocole 112) ; le secours se déclare maître après 3 × advert_int + décalage, ou aussitôt sur une priorité 0.', 'vrrp_script + track_script lient la VIP à la santé de HAProxy ; le poids doit faire passer sous l’autre nœud.', 'ip_nonlocal_bind=1 (persistant) ou bind * permettent à HAProxy de démarrer sans la VIP.', 'nopreempt (avec state BACKUP) ou preempt_delay évitent une seconde bascule automatique.'),
], [
  ['Quel est le délai de bascule VRRP quand le maître disparaît brutalement ?', '3 × advert_int + (256 − priorité)/256 × advert_int, soit environ 3,6 s avec advert_int 1 et priorité 100.'],
  ['Que se passe-t-il quand keepalived s’arrête proprement sur le maître ?', 'Il annonce une priorité 0 ; le secours prend la VIP sans attendre le délai complet.'],
  ['Pourquoi weight -10 ne suffit-il pas avec des priorités 120 et 100 ?', 'Le maître tomberait à 110, toujours au-dessus de 100 : il garderait la VIP avec HAProxy arrêté.'],
  ['À quoi sert net.ipv4.ip_nonlocal_bind = 1 ?', 'À permettre à HAProxy de lier la VIP sur le nœud qui ne la porte pas encore.'],
  ['Quelle condition impose nopreempt ?', 'L’état initial doit être BACKUP sur les nœuds concernés, sinon keepalived ignore nopreempt.'],
  ['Que fait keepalived si le script d’un vrrp_script est introuvable ?', 'Il désactive le suivi (« Disabling track script … since not found ») : la VIP n’est plus liée à la santé du service.'],
]),

/* ====================================================================== 8 */
ch(8, 'Quand deux maîtres se disputent', 30,
  'Le pire mode de défaillance d’une paire n’est pas la panne : c’est le double maître. Il se diagnostique au paquet près.',
  ['Reconnaître un double maître (split-brain) VRRP et ses causes', 'Utiliser tcpdump en sachant ce qu’il voit et ce qu’il ne voit pas', 'Surveiller l’état VRRP et les bascules', 'Comparer keepalived et HAProxy avec nginx comme répartiteur'], [
  say('tcpdump, un témoin sur le câble', `<p>Hier soir, après le durcissement de lb02 par Ondalis, la supervision a vu la VIP sur <b>les deux</b> répartiteurs. Pour comprendre, il faut voir les annonces VRRP elles-mêmes. C’est le rôle de <code>tcpdump</code> : il affiche les paquets tels qu’ils arrivent sur une interface réseau, comme un témoin posé sur le câble.</p>
${cfg(`<span class="cm"># -i interface, -n sans résolution de noms, filtre vrrp, -c 2 paquets</span>
tcpdump -ni ens18 vrrp -c 2
10.10.20.91 > 10.10.20.92: VRRPv2, Advertisement, vrid 90, prio 120, intvl 1s
10.10.20.91 > 10.10.20.92: VRRPv2, Advertisement, vrid 90, prio 120, intvl 1s`)}
<p>Chaque ligne : qui envoie, à qui, le VRID et la priorité annoncée. Ici, lb01 parle bien à lb02.</p>`),
  quiz('La VIP apparaît sur lb01 <b>et</b> sur lb02. Sur lb02, <code>tcpdump -ni ens18 vrrp</code> montre bien les annonces de lb01 qui arrivent. Où chercher ?',
    ['Dans le pare-feu local de lb02 : tcpdump capture avant le filtrage nftables', 'Nulle part : si tcpdump voit les annonces, keepalived les reçoit forcément', 'Dans le commutateur : il bloque le multicast'],
    0, 'tcpdump écoute l’interface, <b>avant</b> que netfilter (nftables) décide de laisser passer le paquet vers les applications. Des annonces visibles dans tcpdump mais ignorées par keepalived pointent vers le pare-feu de l’hôte. Si le commutateur bloquait, tcpdump ne verrait rien.', true),
  say('Les causes d’un double maître', `<p>Deux nœuds se déclarent maîtres dès que le secours <b>n’entend plus</b> le maître. Les causes classiques :</p>
<ol class="must"><li><b>Pare-feu</b> sur l’un des nœuds : protocole 112 non autorisé (le cas d’hier soir chez Aurora, après un durcissement).</li><li><b>VRID différents</b> ou <b>versions</b> différentes (v2/v3) : deux groupes qui s’ignorent.</li><li><b>Unicast incohérent</b> : un nœud en unicast, l’autre en multicast, ou un <code>unicast_peer</code> erroné.</li><li><b>Réseau</b> : VLAN mal propagé, multicast filtré par le commutateur (IGMP snooping sans querier), lien coupé entre les deux.</li><li><b>Collision de VRID</b> avec un autre couple sur le même segment : des annonces étrangères perturbent l’élection.</li></ol>
<p>Conséquence : deux nœuds répondent à l’ARP de la VIP. Le pare-feu et le commutateur suivent le dernier ARP gratuit reçu : le trafic oscille, les sessions TCP se cassent, et si les deux configurations diffèrent, les clients voient deux sites différents.</p>`),
  say('Le diagnostic, au paquet près', `${cfg(`<span class="cm"># 1. qui porte la VIP ?</span>
ip -br a                                         <span class="cm">(sur chaque nœud)</span>

<span class="cm"># 2. que dit keepalived ?</span>
journalctl -u keepalived -n 20 --no-pager
… (VI_BIL) Received advert from 10.10.20.92 with lower priority 100, ours 120, forcing new election

<span class="cm"># 3. les annonces arrivent-elles sur l'interface ?</span>
tcpdump -ni ens18 vrrp -c 4
10.10.20.91 > 10.10.20.92: VRRPv2, Advertisement, vrid 90, prio 120, authtype none, intvl 1s, length 20
10.10.20.92 > 10.10.20.91: VRRPv2, Advertisement, vrid 90, prio 100, authtype none, intvl 1s, length 20

<span class="cm"># 4. sont-elles autorisées à entrer ?</span>
nft list chain inet filter input`)}
<p>Deux maîtres qui s’envoient chacun leurs annonces, c’est la signature d’un filtrage asymétrique : l’un entend l’autre, l’autre non. La règle qui manque s’écrit <code>ip saddr 10.10.20.91 ip protocol vrrp accept</code>, à placer <b>avant</b> la politique <code>drop</code>, et à reporter dans <code>/etc/nftables.conf</code> (vérifié par <code>nft -c -f</code>) pour survivre au redémarrage.</p>`),
  game('pick', 'Double maître : quelle cause ?', 'Pour chaque relevé, désigne la cause.', { rounds: [
    { p: 'tcpdump sur lb02 : aucune annonce de lb01. tcpdump sur lb01 : ses propres annonces partent vers 224.0.0.18. Les deux nœuds sont dans le même VLAN.', o: ['Le pare-feu local de lb02', 'Le multicast est filtré entre les deux (commutateur, IGMP snooping)', 'Un VRID différent'], a: 1, w: 'Si rien n’arrive sur l’interface de lb02, le paquet est perdu avant lui : réseau. Le pare-feu local ne cache rien à tcpdump ; un VRID différent n’empêcherait pas de voir les paquets. Passer en unicast contourne le problème de multicast.' },
    { p: 'tcpdump sur lb02 montre « vrid 90 » venant de lb01 et « vrid 91 » venant de lb02.', o: ['Un VRID différent : deux groupes qui s’ignorent', 'Le pare-feu de lb02', 'Une priorité identique'], a: 0, w: 'Chaque nœud est seul dans son groupe, donc maître. Corrige le VRID pour qu’il soit identique, et choisis-le pour qu’il soit unique sur le segment.' },
    { p: 'Les deux nœuds voient les annonces de l’autre dans tcpdump ; le journal de lb02 ne mentionne jamais lb01.', o: ['Le multicast est filtré', 'Le pare-feu local de lb02 rejette le protocole 112', 'Le câble de lb01 est défectueux'], a: 1, w: 'Vu sur l’interface, jamais traité par keepalived : le filtrage se fait entre les deux, dans nftables.' },
  ] }),
  say('Surveiller VRRP', `<p>Un double maître ne déclenche aucune alarme tout seul : le service répond, de façon erratique. Trois garde-fous :</p>
<ul><li><b>Supervision</b> (Centreon sur <code>mon01</code>) : compter les nœuds qui portent la VIP. La bonne valeur est 1, jamais 0, jamais 2.</li>
<li><b>Scripts de notification</b> : <code>notify_master</code>, <code>notify_backup</code>, <code>notify_fault</code> ou un <code>notify</code> unique qui écrit dans le journal et prévient l’astreinte à chaque changement d’état. Une bascule que personne n’a vue n’a pas été analysée.</li>
<li><b>Revue des changements</b> : toute règle de pare-feu sur un nœud de la paire est un changement à risque, à tester par une bascule.</li></ul>
<div class="tip">L’authentification VRRP (<code>authentication { auth_type PASS }</code>) n’existe plus dans la norme depuis la RFC 3768 et n’est pas supportée en VRRPv3. Elle ne protège rien (mot de passe en clair) : l’isolement du segment et le filtrage par adresse source sont la vraie protection.</div>`),
  say('Et nginx en répartiteur ?', `<p>nginx sait aussi répartir (<code>upstream</code>, <code>proxy_pass</code>), et beaucoup l’utilisent déjà comme frontal. Comparaison honnête, en 2026 :</p>
<div class="duo"><div><h4>nginx (version libre)</h4><p>Répartition roundrobin, least_conn, ip_hash, hash. Contrôles de santé <b>passifs</b> seulement : un serveur est écarté après <code>max_fails</code> erreurs réelles de clients pendant <code>fail_timeout</code>. Pas de sonde active, pas de page d’état détaillée, pas de socket d’administration (les sondes actives et l’API sont dans l’offre commerciale NGINX Plus). Excellent pour servir du contenu et terminer TLS.</p></div>
<div><h4>HAProxy</h4><p>Sondes actives riches, persistance par cookie native, drain et maintenance à chaud, serveurs dynamiques, statistiques détaillées, protocole PROXY, niveau 4 et 7 dans le même outil. Pensé d’abord pour la répartition.</p></div></div>
<p>Chez Aurora, nginx reste sur les frontaux (statique, proxy vers l’application) et HAProxy répartit. Un contrôle passif détecte la panne <b>sur le dos des clients</b> : c’est le premier client qui reçoit l’erreur qui la signale.</p>`),
  quiz('Un collègue propose de remplacer HAProxy par nginx libre « parce qu’on le connaît mieux ». Quelle perte opérationnelle te paraît la plus lourde pour la billetterie ?',
    ['Plus de terminaison TLS : nginx libre doit laisser le HTTPS aux frontaux applicatifs', 'Plus de sondes actives : un frontal malade n’est écarté qu’après des erreurs réelles subies par des clients', 'Plus de roundrobin pondéré : nginx libre ne connaît que la répartition par adresse source'],
    1, 'nginx libre détecte la panne passivement, par les échecs des requêtes réelles (max_fails, fail_timeout). Il termine TLS très bien et répartit en roundrobin par défaut. La perte, ce sont les sondes actives, le drain à chaud et le socket d’administration : précisément les outils des chapitres 3 et 6.'),
  recap('Double maître : le secours n’entend plus le maître ; deux nœuds répondent à l’ARP de la VIP.', 'tcpdump capture avant nftables : visible dans tcpdump mais ignoré par keepalived signe un filtrage local.', 'On surveille le nombre de porteurs de la VIP (toujours 1) et on journalise chaque changement d’état.', 'nginx libre ne fait que des contrôles passifs ; HAProxy apporte sondes actives, drain et API d’exécution.'),
], [
  ['Pourquoi tcpdump peut-il voir des annonces VRRP que keepalived ignore ?', 'tcpdump capture sur l’interface avant le filtrage nftables ; si la chaîne input rejette le protocole 112, keepalived ne reçoit rien.'],
  ['Citez trois causes de double maître VRRP.', 'Pare-feu bloquant le protocole 112, VRID ou version différents, multicast filtré ou unicast incohérent.'],
  ['Quelle règle nftables laisse passer les annonces de lb01 ?', 'ip saddr 10.10.20.91 ip protocol vrrp accept, placée avant la politique drop et reportée dans /etc/nftables.conf.'],
  ['Que doit surveiller la supervision sur une VIP ?', 'Le nombre de nœuds qui la portent : exactement 1.'],
  ['Quelle différence de contrôle de santé entre nginx libre et HAProxy ?', 'nginx libre fait des contrôles passifs (échecs réels des clients) ; HAProxy fait des sondes actives.'],
  ['L’authentification VRRP protège-t-elle la paire ?', 'Non : retirée de la norme (RFC 3768), absente de VRRPv3, mot de passe en clair. On isole le segment et on filtre par adresse source.'],
]),

/* ====================================================================== 9 */
ch(9, 'Clusters : quorum, clôture, contraintes', 44,
  'Quand le service a un état qu’on ne peut pas partager, il faut un arbitre. Pacemaker et Corosync décident qui a le droit d’agir, et éteignent celui qui doute.',
  ['Expliquer le quorum et le problème du cluster à deux nœuds', 'Justifier la clôture (STONITH) et configurer un agent', 'Lire pcs status et placer des ressources avec contraintes et collant', 'Décider entre cluster, répartiteur et VIP simple'], [
  say('Quand un répartiteur ne suffit pas', `<p>Les frontaux web sont interchangeables : HAProxy en met plusieurs en parallèle. La passerelle de paiement d’Aurora, elle, tient une connexion unique et authentifiée avec le prestataire de paiement, et un journal local des transactions : <b>une seule instance</b> doit tourner, toujours, quelque part.</p>
<p>Il faut alors un gestionnaire de cluster qui :</p>
<ol class="must"><li>sait quels nœuds sont vivants et se parlent (<b>Corosync</b>, la messagerie et l’appartenance) ;</li><li>décide qui a le droit d’agir (<b>quorum</b>) ;</li><li>s’assure qu’un nœud perdu ne fait plus rien (<b>clôture</b>, STONITH) ;</li><li>démarre, surveille et déplace les ressources selon des règles (<b>Pacemaker</b>).</li></ol>
<p>Le cluster <code>cl-pay</code> a trois nœuds (<code>pay01</code> à <code>pay03</code>) et deux <b>ressources</b>, c’est-à-dire deux choses que Pacemaker démarre, surveille et déplace : <code>vip-pay</code>, l’adresse 10.10.20.100, et <code>psp-gw</code>, le service systemd de la passerelle. Chaque ressource est pilotée par un <b>agent</b>, un petit programme qui sait la démarrer, l’arrêter et vérifier qu’elle tourne : <code>ocf:heartbeat:IPaddr2</code> pour une adresse, <code>systemd:…</code> pour un service. Tout s’administre avec la commande <code>pcs</code>.</p>`),
  say('Le quorum', `<p>Quand le réseau se coupe, chaque morceau du cluster (une <b>partition</b>) ne voit plus que lui-même. Le <b>quorum</b> est la règle qui désigne la seule partition autorisée à agir : celle qui a la <b>majorité stricte</b> des voix.</p>
${cfg(`3 nœuds : quorum = 2   → une partition de 2 continue, le nœud isolé s'arrête
5 nœuds : quorum = 3
2 nœuds : quorum = 2   → la moindre coupure laisse chacun seul, sans quorum`)}
<p>Le cluster à deux nœuds est le cas piège. Corosync propose <code>two_node: 1</code> (le quorum reste à 1), mais alors chacun se croit légitime et seule la clôture départage : c’est une course où le plus rapide éteint l’autre. La solution propre est un <b>arbitre</b> externe (<code>corosync-qdevice</code> avec un serveur <code>corosync-qnetd</code> sur un troisième site) qui apporte la voix manquante.</p>
<p>Sans quorum, la politique par défaut (<code>no-quorum-policy=stop</code>) arrête les ressources : on préfère un service arrêté à deux services qui écrivent chacun de leur côté.</p>`),
  game('haQuorum', 'Partitions', 'Pour chaque coupure, prévois ce que fait le cluster.', {}),
  say('La clôture, ou STONITH', `<p>Le quorum dit qui a le droit d’agir. Il ne dit pas ce que fait réellement le nœud perdu : il est peut-être mort, ou simplement gelé (disque lent, mémoire saturée) et prêt à se réveiller en pleine écriture. La <b>clôture</b> (<i>fencing</i>, ou STONITH : <i>Shoot The Other Node In The Head</i>) l’éteint de force avant de reprendre ses ressources.</p>
${cfg(`<span class="cm"># un agent par nœud ; ici l'hyperviseur Proxmox éteint la VM</span>
pcs stonith create fence-pay01 fence_pve ip=pve01.aurora.local username=fence@pve \\
    password_script=/usr/local/sbin/pve-fence-pass plug=231 pcmk_host_list=pay01
pcs constraint location fence-pay01 avoids pay01      <span class="cm"># l'agent ne tourne pas sur sa propre cible</span>
pcs property set stonith-enabled=true

<span class="cm"># tester l'agent sans rien éteindre</span>
fence_pve --ip=pve01.aurora.local --username=fence@pve --password-script=… --plug=231 -o status
Status: ON`)}
<p>Agents courants : <code>fence_ipmilan</code> (iDRAC, iLO), <code>fence_redfish</code>, <code>fence_pve</code>, <code>fence_vmware_rest</code>, et <code>sbd</code> (auto-clôture par chien de garde et disque partagé). Le <code>plug</code> est l’identifiant de la VM : une erreur de numéro éteint la mauvaise machine.</p>`),
  quiz('Le prestataire avait mis <code>stonith-enabled=false</code> « parce que la clôture compliquait les tests ». Quel est le vrai risque en production ?',
    ['La partition majoritaire démarre psp-gw sans être sûre que l’ancien nœud l’a vraiment arrêtée', 'Aucun : tant que le quorum est actif, le nœud isolé arrête forcément ses ressources', 'Pacemaker refuse de démarrer les ressources tant qu’aucun agent de clôture n’est déclaré'],
    0, 'Sans clôture, Pacemaker suppose que le nœud perdu a tout arrêté. Si ce nœud était seulement gelé, deux passerelles parlent au prestataire de paiement avec la même identité, et deux journaux de transactions divergent. Pacemaker démarre bien les ressources avec stonith-enabled=false (c’est justement le danger) ; il les bloque quand stonith-enabled=true <b>sans</b> agent défini.'),
  say('Lire pcs status', `${cfg(`Cluster name: cl-pay
Cluster Summary:
  * Stack: corosync (Pacemaker is running)
  * Current DC: pay01 (version 3.0.0-d8d7215) - partition with quorum
  * 3 nodes configured
  * 5 resource instances configured

Node List:
  * Online: [ pay01 pay02 pay03 ]

Full List of Resources:
  * fence-pay01	(stonith:fence_pve):	 Started pay02
  * vip-pay	(ocf:heartbeat:IPaddr2):	 Started pay01
  * psp-gw	(systemd:aurora-psp-gw):	 Started pay01

Failed Resource Actions:
  * psp-gw start on pay02 returned 'error' at Tue Dec  8 22:40:00 2026 after 2.154s`)}
<p>Le <b>DC</b> (<i>Designated Controller</i>) est le nœud qui calcule les placements. « partition with quorum » rassure. Une action en échec fait monter le <b>compteur d’échecs</b> du nœud : un échec au démarrage le passe à INFINITY (<code>start-failure-is-fatal</code>), et la ressource est bannie de ce nœud jusqu’à <code>pcs resource cleanup</code>. On nettoie <b>après</b> avoir compris et corrigé la cause, jamais avant.</p>`),
  say('Contraintes, groupes et collant', `<div class="idgrid"><div><b>Colocation</b><span><code>pcs constraint colocation add psp-gw with vip-pay INFINITY</code> : psp-gw tourne là où tourne vip-pay.</span></div>
<div><b>Ordre</b><span><code>pcs constraint order vip-pay then psp-gw</code> : l’adresse d’abord, le service ensuite (et l’inverse à l’arrêt).</span></div>
<div><b>Groupe</b><span><code>pcs resource group add g-pay vip-pay psp-gw</code> : colocation et ordre implicites, dans l’ordre de la liste.</span></div>
<div><b>Emplacement</b><span><code>prefers</code> / <code>avoids</code> un nœud, avec un score.</span></div>
<div><b>Collant</b><span><code>pcs resource defaults update resource-stickiness=100</code> : une ressource préfère rester où elle est, plutôt que de revenir sur son nœud d’origine après une bascule (chaque déplacement est une coupure).</span></div></div>
<div class="tip">Un service piloté par Pacemaker ne doit <b>jamais</b> être activé dans systemd (<code>systemctl enable</code>). Au redémarrage d’un nœud, systemd le lancerait hors du contrôle du cluster, pendant qu’il tourne déjà ailleurs.</div>`),
  game('sort', 'Cluster, répartiteur ou VIP ?', 'Pour chaque service d’Aurora, choisis le mécanisme le plus adapté.', {
    cats: ['Répartiteur (actif/actif)', 'VIP keepalived (actif/passif simple)', 'Cluster Pacemaker'],
    items: [
      ['Frontaux web de la billetterie, sans état', 0, 'Interchangeables : on les met tous au travail derrière HAProxy.'],
      ['Paire de répartiteurs HAProxy', 1, 'Une adresse, deux nœuds, pas de donnée partagée : VRRP suffit.'],
      ['Passerelle de paiement avec une connexion unique au prestataire et un journal local', 2, 'Une seule instance doit tourner, avec clôture du nœud perdu : cluster.'],
      ['Serveurs DNS récursifs internes', 0, 'Plusieurs serveurs actifs ; les clients en connaissent deux, ou un répartiteur de niveau 4 en UDP.'],
      ['Serveur NFS avec un volume DRBD répliqué', 2, 'Un seul nœud doit monter et écrire le volume : quorum et clôture sont indispensables.'],
    ] }),
  say('Éprouver le cluster', `<p>Pour vérifier qu’un cluster bascule sans éteindre de machine, on met le nœud actif en <b>veille</b> (<i>standby</i>) : il reste membre du cluster, mais ne doit plus porter aucune ressource. Pacemaker les déplace aussitôt, exactement comme après une panne, mais proprement.</p>
${cfg(`pcs node standby pay01              <span class="cm"># vide pay01 : ses ressources partent ailleurs</span>
pcs status                          <span class="cm"># où sont vip-pay et psp-gw maintenant ?</span>
crm_resource --locate -r psp-gw     <span class="cm"># réponse courte : le nœud qui la fait tourner</span>
pcs node unstandby pay01            <span class="cm"># pay01 peut de nouveau recevoir des ressources</span>

<span class="cm"># avant de toucher à quoi que ce soit</span>
crm_mon -1rf                        <span class="cm"># état, avec les compteurs d'échec</span>
pcs constraint                      <span class="cm"># contraintes existantes</span>
pcs property config                 <span class="cm"># propriétés du cluster (stonith-enabled…)</span>
crm_verify -L -V                    <span class="cm"># la configuration en place est-elle cohérente ?</span>`)}
<p>Avec un collant de 100, les ressources restent où elles sont après <code>unstandby</code> : pas de second déplacement.</p>`),
  game('match', 'La boîte à outils du cluster', 'Associe chaque commande à ce qu’elle fait.', { pairs: [
    ['pcs node standby pay01', 'Vider pay01 de ses ressources sans l’éteindre'], ['pcs resource cleanup psp-gw', 'Effacer le compteur d’échecs, une fois la cause corrigée'], ['pcs constraint order vip-pay then psp-gw', 'Démarrer l’adresse avant le service'], ['pcs property set stonith-enabled=true', 'Activer la clôture dans tout le cluster'], ['crm_mon -1rf', 'Voir l’état et les compteurs d’échec'], ['crm_verify -L -V', 'Vérifier la cohérence de la configuration en place'] ] }),
  mission(7, 'Le cluster de paiement n’a jamais basculé. Rends-le sûr : clôture, contraintes, dépendance cachée, puis éprouve-le.'),
  recap('Corosync dit qui se parle, le quorum (majorité stricte) dit qui peut agir, la clôture garantit que l’autre n’agit plus, Pacemaker place les ressources.', 'Deux nœuds sans arbitre, c’est une course à la clôture ; on préfère trois voix (qdevice).', 'Colocation + ordre (ou groupe) lient une adresse et son service ; le collant évite les allers-retours.', 'On nettoie un échec après en avoir corrigé la cause ; un service du cluster n’est jamais activé dans systemd.'),
], [
  ['Qu’est-ce que le quorum ?', 'La majorité stricte des voix du cluster : seule la partition qui l’a peut gérer les ressources.'],
  ['Pourquoi un cluster à deux nœuds pose-t-il problème ?', 'Une coupure laisse chacun avec une voix sur deux : sans arbitre, aucun n’a le quorum, ou avec two_node les deux se croient légitimes.'],
  ['Que garantit la clôture (STONITH) ?', 'Que le nœud perdu est réellement arrêté avant que ses ressources soient démarrées ailleurs.'],
  ['Comment lier une adresse virtuelle et son service dans Pacemaker ?', 'Par une colocation INFINITY et une contrainte d’ordre, ou par un groupe.'],
  ['À quoi sert resource-stickiness ?', 'À faire préférer à une ressource son nœud actuel, pour éviter un retour automatique (et une coupure) après une bascule.'],
  ['Pourquoi ne pas activer dans systemd un service piloté par Pacemaker ?', 'Au démarrage du nœud, systemd le lancerait hors du cluster, alors qu’il tourne peut-être déjà ailleurs.'],
]),

/* ====================================================================== 10 */
ch(10, 'Au-delà du site : matériel, GSLB et tests de bascule', 34,
  'Les répartiteurs matériels parlent un autre vocabulaire, la répartition entre sites passe par le DNS, et rien de tout cela ne vaut sans exercice.',
  ['Traduire le vocabulaire F5 BIG-IP en notions HAProxy', 'Connaître les possibilités et limites d’une répartition globale par DNS', 'Préparer et conduire un exercice de bascule', 'Reconnaître les pièges classiques de la haute disponibilité'], [
  say('Les répartiteurs matériels', `<p>Dans beaucoup d’entreprises, tu croiseras un <b>F5 BIG-IP</b> (module LTM), un Citrix NetScaler ou un Kemp. Le vocabulaire change, les notions restent :</p>
${cfg(`F5 BIG-IP                          HAProxy
virtual server (adresse:port)      frontend + bind
pool                               backend
pool member / node                 server
monitor (http, send/receive)       option httpchk + http-check
profile http / client-ssl          mode http / bind … ssl crt
persistence profile (cookie)       cookie … insert
SNAT automap                       le répartiteur parle avec sa propre adresse
iRule (TCL)                        règles http-request, ACL, Lua
paire HA, config sync,             VRRP + copie de configuration
traffic group, floating self IP    VIP`)}
<p>Le BIG-IP apporte une console graphique, du matériel dédié au chiffrement, une synchronisation de configuration intégrée et un support constructeur. Il coûte en licences et en compétences rares. Le choix se fait sur le coût complet et sur qui saura l’exploiter à 3 h du matin.</p>`),
  game('match', 'Traduire un BIG-IP', 'Associe chaque objet F5 à son équivalent HAProxy.', { pairs: [
    ['Virtual server', 'frontend avec son bind'], ['Pool', 'backend'], ['Pool member', 'ligne server'], ['Monitor HTTP', 'option httpchk et http-check'], ['SNAT automap', 'connexion vers le serveur avec l’adresse du répartiteur'], ['Floating self IP', 'adresse virtuelle portée par le nœud actif'] ] }),
  say('Répartir entre sites : GSLB et DNS', `<p>Un répartiteur, même redondant, vit dans un site. Pour répartir ou basculer <b>entre sites</b>, on passe le plus souvent par le DNS : c’est le <b>GSLB</b> (<i>Global Server Load Balancing</i>), que proposent BIG-IP DNS, les services DNS des clouds (avec sondes) ou des serveurs DNS spécialisés.</p>
<ul><li>Le serveur DNS sonde chaque site et ne répond qu’avec les adresses des sites sains.</li><li>Le <b>TTL</b> fixe combien de temps les résolveurs gardent la réponse : un TTL de 60 s permet une bascule en une à deux minutes pour la plupart des clients, au prix de plus de requêtes DNS.</li><li>Certains clients et résolveurs <b>ignorent</b> les TTL courts, et une connexion déjà ouverte ne relit pas le DNS : il y a toujours une traîne.</li></ul>
<p>Alternative pour les très gros acteurs : l’<b>anycast</b> (la même adresse annoncée par BGP depuis plusieurs sites, le cours BGP en parle). Pour Aurora, la bascule vers le site de secours se fera par le DNS, manuellement, avec des TTL abaissés à l’avance ; tu bâtiras ce plan dans le cours <i>Continuité d’activité</i>.</p>`),
  quiz('Pendant un exercice, le site principal est déclaré en panne à 14 h 00. L’enregistrement DNS de la billetterie a un TTL de 3 600 s. À quoi faut-il s’attendre ?',
    ['Tous les clients basculent en moins d’une minute grâce aux sondes du GSLB', 'Aucun client ne bascule tant que le TTL n’est pas expiré pour tout le monde', 'Une partie des clients continue d’aller vers le site en panne jusqu’à une heure, et parfois plus'],
    2, 'Chaque résolveur garde la réponse jusqu’à une heure selon le moment où il l’a obtenue : la bascule s’étale entre tout de suite et une heure, avec une traîne au-delà pour les clients qui ignorent le TTL. C’est pourquoi on abaisse le TTL bien avant une bascule prévue, et pourquoi le DNS seul ne fait pas de la haute disponibilité à la seconde.'),
  say('L’exercice de bascule', `<p>Une bascule non testée est une hypothèse. Un exercice se prépare comme un changement :</p>
<ol class="must"><li><b>Objectif mesurable</b> : « la VIP passe sur lb02 en moins de 5 s, la billetterie répond 200 pendant toute la bascule, zéro paiement perdu ».</li><li><b>Fenêtre et autorisation</b> : jour, heure, qui décide de l’arrêt, qui prévient le Service Desk.</li><li><b>Scénario</b> : quelle panne on provoque (arrêt de keepalived, de HAProxy, coupure réseau, extinction de la VM) — chacune teste un chemin différent.</li><li><b>Mesure</b> : une sonde externe qui interroge le service chaque seconde, les journaux horodatés.</li><li><b>Critère d’arrêt</b> : ce qui fait tout annuler et revenir en arrière.</li><li><b>Retour d’expérience</b> : ce qui a surpris, ce qui change dans la procédure.</li></ol>
<p>On commence par des pannes propres en heure creuse, puis on monte en réalisme. Les équipes les plus avancées provoquent des pannes régulièrement en production (<i>game days</i>, ingénierie du chaos) : c’est le seul moyen de savoir que la redondance n’a pas pourri en silence.</p>`),
  game('sort', 'Les pièges classiques', 'Range chaque constat dans la famille de piège qu’il illustre.', {
    cats: ['Sondes trop optimistes', 'État non partagé', 'Dépendance cachée'],
    items: [
      ['Le répartiteur vérifie le port 80 alors que l’application derrière nginx est morte', 0, 'La sonde prouve l’ouverture d’un port, pas le service rendu.'],
      ['Les paniers sont en mémoire locale sur chaque frontal', 1, 'La perte du frontal perd les paniers, persistance ou pas.'],
      ['Les deux répartiteurs dépendent du même serveur NTP pour leurs certificats et journaux', 2, 'Un service commun à « tous les nœuds redondants » est un point unique caché.'],
      ['Le fichier de configuration de la passerelle n’existe que sur un nœud du cluster', 2, 'La bascule échoue exactement quand on en a besoin.'],
      ['La page /health renvoie 200 même quand la base est inaccessible et que toutes les pages échouent', 0, 'Le contrôle ne teste rien de ce qui rend le service.'],
      ['Les deux nœuds keepalived ont été configurés à la main, l’un a une règle de plus', 2, 'La dérive de configuration ne se voit qu’à la bascule.'],
      ['Une bascule de VIP coupe toutes les connexions TCP en cours', 1, 'HAProxy ne partage pas ses sessions entre nœuds : on le sait, on le mesure, on choisit quand basculer.'],
    ] }),
  quiz('Le rapport d’exercice dit : « bascule réussie en 4 s ». Que manque-t-il pour que Karim puisse s’y fier ?',
    ['Rien : 4 s est sous l’objectif de 5 s fixé avant l’exercice, le critère est rempli', 'Ce qu’ont vu les clients pendant ces 4 s, le scénario exact provoqué et ce qui doit changer', 'La validation écrite d’Ondalis, qui exploite les répartiteurs avec Aurora'],
    1, 'Un chiffre sans contexte ne dit pas ce qui a été testé (un arrêt propre bascule bien plus vite qu’une VM éteinte), ni l’impact réel (erreurs, connexions coupées, paiements). Le retour d’expérience doit aussi produire des actions : un exercice sans action ou bien était trop facile, ou bien n’a pas été analysé.'),
  recap('BIG-IP et HAProxy partagent les notions : virtual server/frontend, pool/backend, monitor/sonde, paire HA/VRRP.', 'Le GSLB par DNS bascule entre sites, à la vitesse des TTL et avec une traîne.', 'Un exercice a un objectif mesurable, un scénario, une mesure côté client, un critère d’arrêt et un retour d’expérience.', 'Pièges : sondes optimistes, état non partagé, dépendances cachées et dérive de configuration.'),
], [
  ['Quel est l’équivalent HAProxy d’un pool F5 ?', 'Un backend.'],
  ['Que fait le SNAT automap d’un BIG-IP ?', 'Il remplace l’adresse source par celle du répartiteur, pour que les réponses des serveurs reviennent par lui.'],
  ['De quoi dépend la vitesse d’une bascule par DNS ?', 'Du TTL des enregistrements, du respect de ce TTL par les résolveurs, et des connexions déjà ouvertes.'],
  ['Quels sont les éléments d’un exercice de bascule ?', 'Objectif mesurable, fenêtre autorisée, scénario, mesure côté client, critère d’arrêt et retour d’expérience.'],
  ['Qu’est-ce qu’une dépendance cachée en haute disponibilité ?', 'Un élément commun à tous les nœuds redondants (fichier, service, réseau) qui fait échouer la bascule ou tomber les deux nœuds.'],
  ['Pourquoi pratiquer des game days ?', 'Pour vérifier régulièrement, en conditions réelles, que la redondance fonctionne encore.'],
]),

/* ====================================================================== Finale */
ch(11, 'Veille de derby', 50,
  'Vendredi 18 décembre, 17 h 30. Le derby se joue demain. Tout ce que tu as construit est là, et rien ne marche tout à fait comme prévu.',
  ['Diagnostiquer et corriger un double maître sous contrainte de temps', 'Rétablir une configuration identique et une rotation complète', 'Adapter la politique de préemption à un événement', 'Conduire et documenter un exercice de bascule réel'], [
  say('Vendredi, 17 h 30', `<p>Karim passe la tête par la porte. « La Ligue ouvre les ventes demain à 10 h. On attend 2 500 requêtes par seconde au pic. Mon/01 clignote depuis hier soir sur la VIP. Hugo dit que certains clients voient l’ancien site, d’autres le nouveau. Ondalis jure qu’ils n’ont touché qu’au pare-feu de lb02. »</p>
<p>« Trois choses avant 19 h. Un : la VIP sur une seule machine, et que ça tienne au redémarrage. Deux : les deux répartiteurs identiques, les trois frontaux dans la boucle. Trois : demain, si ça bascule, ça ne revient pas tout seul pendant le match. Et je veux avoir vu une bascule ce soir. »</p>`),
  quiz('Par où commences-tu ?',
    ['Par l’exercice de bascule : c’est ce que Karim veut voir, et il révélera les autres défauts', 'Par la copie de la configuration de lb01 vers lb02, qui supprime la dérive tout de suite', 'Par le double maître : tant que deux nœuds répondent à la VIP, toute autre mesure est faussée'],
    2, 'Avec deux maîtres, tu ne sais même pas quel répartiteur sert les clients que tu testes : un exercice ou une comparaison n’a pas de sens. On stabilise d’abord (un seul porteur), puis on aligne les configurations, puis on change la politique, et on éprouve en dernier.'),
  say('La méthode', `<ol class="must"><li><b>Constater</b> : <code>ip -br a</code> sur les deux nœuds, journal keepalived, <code>tcpdump</code>.</li><li><b>Stabiliser</b> : corriger à chaud ce qui empêche lb02 d’entendre lb01, puis rendre le correctif persistant et le valider.</li><li><b>Aligner</b> : comparer les configurations, pousser la référence, recharger ; vérifier la rotation sur les deux nœuds.</li><li><b>Adapter</b> : nopreempt, avec state BACKUP, sans perdre la priorité de lb01 au démarrage.</li><li><b>Éprouver</b> : arrêter keepalived sur le maître, mesurer depuis l’autre nœud, relancer.</li><li><b>Raconter</b> : ce qui s’est passé, pourquoi, ce qui change dans la revue des changements d’Ondalis.</li></ol>`),
  game('order', 'Ce soir, dans l’ordre', 'Remets les grandes étapes de la soirée dans l’ordre.', { items: [
    'Constater le double maître et capturer les annonces VRRP', 'Autoriser VRRP de lb01 dans le pare-feu de lb02, à chaud', 'Reporter la règle dans /etc/nftables.conf et la valider avec nft -c', 'Comparer et aligner les configurations HAProxy, recharger lb02', 'Remettre web01 dans la rotation', 'Passer les deux nœuds en state BACKUP avec nopreempt', 'Arrêter keepalived sur le maître, tester la VIP depuis l’autre nœud', 'Relancer keepalived et vérifier qu’un seul nœud porte la VIP' ] }),
  mission(8, 'Double maître, dérive de configuration, serveur oublié en maintenance, et un exercice de bascule à mener avant 19 h.'),
  say('Samedi, 10 h 00', `<p>À 10 h 00 min 40 s, la billetterie sert 2 380 requêtes par seconde, réparties sur trois frontaux. À 10 h 07, web02 rate trois sondes (une saturation de sa connexion à la base) : HAProxy l’écarte en 6 s, le reprend 40 s plus tard. Personne ne l’a remarqué, sauf la page de statistiques et Léa, qui te l’envoie avec un pouce levé.</p>
<p>9 000 places vendues en 52 minutes. Lundi, au comité, Karim ne parlera pas de HAProxy. Il parlera d’un dispositif <b>mesuré</b> (disponibilité, temps de détection, temps de bascule), <b>testé</b> (deux exercices documentés) et <b>exploité</b> (procédures de drain, supervision du nombre de porteurs de VIP, revue des changements sur la paire).</p>`),
  say('Ce que tu emportes', `<div class="idgrid"><div><b>Chiffrer</b><span>Neuf, série et parallèle, MTTR, budget d’erreur : la disponibilité se calcule et se décide.</span></div>
<div><b>Répartir</b><span>Frontaux sans état si possible, persistance sinon ; algorithme adapté ; vraie adresse des clients.</span></div>
<div><b>Sonder</b><span>Des sondes applicatives, ni trop optimistes ni trop profondes ; détection en inter × fall.</span></div>
<div><b>Opérer</b><span>Drain, maint, ready ; ajout à chaud puis dans le fichier ; reload, jamais restart.</span></div>
<div><b>Doubler</b><span>VRRP suivi par script, configurations identiques, préemption choisie, un seul porteur surveillé.</span></div>
<div><b>Arbitrer</b><span>Quorum, clôture, contraintes et collant quand une seule instance doit vivre.</span></div>
<div><b>Éprouver</b><span>Exercices planifiés, mesurés côté client, et suivis d’actions.</span></div></div>`),
  quiz('Un an plus tard, on te propose un troisième répartiteur « pour être tranquille ». Quelle question poses-tu d’abord ?',
    ['Quelle panne actuelle ou quel objectif chiffré ce troisième nœud traite-t-il, et que coûte-t-il à exploiter ?', 'Quel modèle de serveur et quelle licence commander pour qu’il soit identique aux deux autres', 'Peut-on le mettre en actif/actif avec les deux autres pour répartir encore mieux la charge'],
    0, 'Chaque élément redondant ajoute de la configuration à maintenir, des bascules à tester et des modes de panne nouveaux. On part du besoin chiffré (SLO, pannes observées, points uniques restants) et du coût complet. Le matériel et le mode de fonctionnement viennent après.'),
  recap('On stabilise (un seul porteur), on aligne (configurations identiques), on adapte (préemption), puis on éprouve.', 'Un correctif à chaud n’est fini que lorsqu’il est persistant et vérifié.', 'La haute disponibilité se mesure, se teste et s’exploite : c’est un dispositif, pas un logiciel.', 'Chaque nouvelle redondance se justifie par un besoin chiffré et un coût d’exploitation accepté.'),
], [
  ['Dans quel ordre traiter un double maître, une dérive de configuration et un exercice ?', 'D’abord le double maître (un seul porteur), puis l’alignement des configurations, puis la politique de préemption, et l’exercice en dernier.'],
  ['Quand un correctif nftables est-il terminé ?', 'Quand il est appliqué à chaud, reporté dans /etc/nftables.conf et validé par nft -c -f.'],
  ['Comment vérifier que deux répartiteurs ont la même configuration ?', 'Comparer les empreintes (sha256sum) ou un diff, puis vérifier que chacun a rechargé ce fichier.'],
  ['Que doit prouver un exercice de bascule de VIP ?', 'Que l’autre nœud prend la VIP dans le délai visé et que le service répond aux clients pendant et après la bascule.'],
  ['Que retenir pour justifier une redondance supplémentaire ?', 'Le besoin chiffré qu’elle couvre et le coût complet de son exploitation et de ses tests.'],
]),
];
})(typeof window !== 'undefined' ? window : globalThis);

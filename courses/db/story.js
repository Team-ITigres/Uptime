/* Uptime · Bases de données pour l'admin — le récit : 12 chapitres, de l'inventaire du 7 décembre à la veille de la finale.
   Règle d'or : aucune notion évaluée avant d'avoir été montrée ; try:true = pari sans pénalité. */
(function (G) {
'use strict';
const X = G.DBX, A = X.api;
const awards = [
  ['install', 'Premier cluster', 'Installer et régler PostgreSQL 18 sur le serveur de recette.'],
  ['least', 'Moindre privilège', 'Retirer à la billetterie ses droits de superutilisateur sans la casser.'],
  ['dump', 'Restauration témoin', 'Prouver qu\'une sauvegarde logique se restaure, rôles compris.'],
  ['wal', 'Journal en lieu sûr', 'Archiver les WAL et vérifier une sauvegarde de base.'],
  ['pitr', 'Retour à 14 h 31', 'Récupérer des données effacées par une restauration à un instant donné.'],
  ['stopat', 'STOPAT', 'Rejouer une chaîne SQL Server jusqu\'à la minute près.'],
  ['replica', 'Flux continu', 'Monter une réplique PostgreSQL en flux chez Ondalis.'],
  ['finale', 'Veille de finale', 'Débloquer, nettoyer et resynchroniser les deux bases avant minuit.'],
];
G.COURSE = {
  title: 'Bases de données pour l\'admin',
  termBanner: 'terminal simulé. « help » liste les commandes, Tab complète.',
  ach: awards.map(([k, t, d]) => ['db-' + k, t, d]),
  missionAch: Object.fromEntries(awards.map(([k], i) => ['db-' + (i + 1), 'db-' + k])),
};
const say = (t, b) => ({ k: 'say', t, b });
const quiz = (q, o, a, e, x = {}) => Object.assign({ k: 'quiz', q, o, a, e }, x);
const game = (g, t, b, opts = {}) => ({ k: 'game', g, t, b, opts });
const mission = (n, b) => ({ k: 'mission', lab: 'db-' + n, t: 'Mission ' + n + ' : ' + G.LABS[n - 1].title, b });
const recap = (...pts) => ({ k: 'recap', pts });
const cfg = s => `<pre class="cfgx">${s}</pre>`;
const term = (t, b, setup, host, goal, c, o = {}) => game('dbterm', t, b, Object.assign({ setup, host, goal: { t: goal, c } }, o));
const ran = (L, re) => (L.__typed || []).some(x => re.test(x.trim()));
const ch = (n, title, mins, pitch, learn, scenes, cards) => ({ id: 'c' + n, name: n === 0 ? 'Prologue' : n === 11 ? 'Finale' : 'Chapitre ' + n, title, mins, pitch, learn, scenes, cards });

G.CHAPTERS = [
// ============================================================================================ 0
ch(0, 'Deux bases, pas de DBA', 13,
  'Aurora vit de deux bases de données. Personne n\'en est vraiment responsable : à partir d\'aujourd\'hui, c\'est toi.',
  ['Situer les bases d\'Aurora et ce qui en dépend', 'Distinguer le rôle de l\'administrateur d\'infrastructure de celui du DBA et du développeur', 'Connaître le calendrier de support des versions en 2026'], [
  say('Lundi 7 décembre, 8 h 40', `<p>Karim pose sa tasse sur ton bureau. « Le cabinet de l'assureur arrive mardi prochain. Première question de leur grille : <i>qui est responsable des bases de données, et quand avez-vous restauré pour la dernière fois ?</i> Je n'ai pas de réponse. »</p>
<p>Aurora n'a jamais eu de DBA. La billetterie tourne sur <b>PostgreSQL</b>, installé par l'intégrateur il y a dix-huit mois. L'ERP, qui porte la boutique, les stocks et la comptabilité fournisseurs, tourne sur <b>SQL Server</b>. Les sauvegardes « passent au vert » chaque nuit. Personne n'a jamais rien restauré.</p>
<p>Samedi 19 décembre, le stade accueille la finale de coupe : 35 000 billets, des milliers de maillots vendus en ligne. Tu as douze jours pour reprendre la main.</p>`),
  quiz(`Karim te laisse une seule question à poser à l'intégrateur avant son départ. Laquelle t'apprend le plus sur l'état réel des bases ?`,
    [`Quelle est la date de la dernière restauration complète réussie, et combien de temps a-t-elle pris ?`, `Quel volume les sauvegardes occupent-elles sur le dépôt, et combien de nuits garde-t-on ?`, `Quel outil réalise les sauvegardes, et le tableau de bord est-il bien au vert chaque nuit ?`],
    0, `Une sauvegarde ne prouve rien tant qu'on ne l'a pas restaurée : la date et la durée de la dernière restauration réussie mesurent à la fois la capacité réelle (on sait le faire) et le délai de reprise (RTO). Le volume et la rétention sont utiles pour dimensionner, mais des fichiers peuvent exister et être inutilisables. Un tableau de bord vert dit seulement que le travail s'est terminé sans erreur signalée : des sauvegardes vertes et inexploitables sont l'histoire la plus courante des post-mortems.`, { try: true }),
  say('Une base, ce sont des tables', `<p>Ouvre la billetterie et tu trouves des <b>tables</b>, comme des feuilles de tableur très disciplinées. Trois lignes de la table des billets :</p>
${cfg(` billet_id | match_id | tribune | place | tarif  | prix  | statut
-----------+----------+---------+-------+--------+-------+--------
   8110110 |      102 | Nord    |    23 | PLEIN  | 32.00 | valide
   8110111 |      102 | Sud     |    12 | REDUIT | 22.00 | valide
   8480001 |      112 | Sud     |    34 | REDUIT | 22.00 | valide`)}
<p>Chaque <b>ligne</b> est un billet, chaque <b>colonne</b> une information d'un type fixé (nombre, texte, date). <code>match_id</code> renvoie à une ligne de la table des matchs : les tables se répondent par leurs identifiants, d'où le nom de base <b>relationnelle</b>. PostgreSQL et SQL Server sont deux <b>moteurs</b> qui gardent ces tables et répondent aux questions.</p>`),
  say('SQL : on demande, le moteur cherche', `<p>On ne fouille pas les fichiers d'une base : on lui pose une question en <b>SQL</b>, le langage commun aux deux moteurs. La forme de base, une <b>requête</b> :</p>
${cfg(`SELECT tribune, place, prix  <span class="cm">-- les colonnes voulues (* : toutes)</span>
FROM billet                  <span class="cm">-- la table où chercher</span>
WHERE match_id = 112;        <span class="cm">-- la condition qui filtre les lignes</span>`)}
<p>Sans <code>WHERE</code>, tu reçois toutes les lignes de la table. Le point-virgule termine la requête. Un texte s'écrit entre apostrophes (<code>WHERE statut = 'valide'</code>), un nombre tel quel.</p>`),
  game('pick', 'Ce que répond la requête', 'Lis la table, puis la requête : qu\'est-ce que le moteur renvoie ?', { rounds: [
    { p: `La table <code>tarif</code> :${cfg(` code   | libelle         | prix
--------+-----------------+-------
 PLEIN  | Plein tarif     | 32.00
 REDUIT | Tarif réduit    | 22.00
 ABONNE | Abonné          |  0.00
 JEUNE  | Moins de 18 ans | 12.00`)}<code>SELECT libelle FROM tarif WHERE prix &lt; 20;</code>`, o: ['Abonné et Moins de 18 ans', 'Plein tarif et Tarif réduit', 'Les quatre libellés, triés par prix'], a: 0, w: 'Le WHERE ne garde que les lignes dont le prix est inférieur à 20 : 0.00 et 12.00. Le SELECT n\'affiche ensuite que la colonne libelle. Aucun tri n\'est demandé : il faudrait ORDER BY.' },
    { p: `Même table. <code>SELECT * FROM tarif WHERE code = 'PLEIN';</code>`, o: ['Une ligne, avec ses trois colonnes', 'Une seule valeur : 32.00', 'Une erreur : PLEIN n\'est pas un nombre'], a: 0, w: 'L\'étoile demande toutes les colonnes, le WHERE ne garde que la ligne PLEIN. Comparer un texte est normal, à condition de l\'écrire entre apostrophes.' },
    { p: `Même table. <code>SELECT prix FROM tarif;</code>`, o: ['Les quatre prix, un par ligne', 'Une erreur : il manque la clause WHERE', 'Le prix le plus élevé seulement'], a: 0, w: 'WHERE est facultatif : sans lui, toutes les lignes reviennent. Pour obtenir le plus élevé, il faudrait le demander, avec la fonction max(prix).' },
  ] }),
  say('Ce que tu dois savoir faire, et ce que tu délègues', `<p>Tu n'as pas à devenir DBA à plein temps. Mais une base de données est un service d'infrastructure comme un autre : quelqu'un doit savoir l'installer, la protéger et la remettre debout à 3 h du matin.</p>
<div class="idgrid"><div><b>Toi, responsable d'infrastructure</b><span>Installation et configuration saine, sauvegarde et surtout restauration éprouvée, haute disponibilité, droits et moindre privilège, supervision, maintenance courante, versions et licences.</span></div><div><b>Le développeur</b><span>Le schéma (quelles tables, quelles colonnes), les requêtes, les index d'une fonctionnalité (un index est un sommaire qui évite de relire toute une table), les migrations de l'application (les scripts qui modifient les tables à chaque nouvelle version). Tu dois savoir lui dire « cette requête bloque la production depuis 40 minutes ».</span></div><div><b>Le DBA expert (Ondalis, à la demande)</b><span>L'optimisation fine, les plans d'exécution complexes, les montées de version délicates, l'analyse de corruption. Tu l'appelles avec un diagnostic, pas avec « la base rame ».</span></div></div>
<div class="tip">Le critère de réussite de ce cours tient en une phrase : <b>tu sais rendre une base dans l'état où elle était à l'instant demandé, et tu sais combien de temps ça prend.</b></div>`),
  game('sort', 'Qui s\'en occupe ?', 'Range chaque tâche du côté de celui qui doit la porter chez Aurora.', { cats: ['Responsable d\'infrastructure', 'Développeur de l\'application', 'Expert DBA (prestation)'], items: [
    ['Tester chaque mois la restauration de la billetterie sur la recette', 0, 'C\'est la preuve que les sauvegardes servent : elle relève de l\'exploitation.'],
    ['Retirer le droit superutilisateur (tous les pouvoirs sur le serveur) au compte de l\'application', 0, 'Les droits d\'exploitation et le moindre privilège sont ton périmètre ; le développeur doit seulement savoir de quels droits l\'application a besoin.'],
    ['Ajouter un index pour accélérer la recherche de commandes par client', 1, 'C\'est lié à une requête de l\'application : le développeur l\'écrit, tu valides le moment du déploiement.'],
    ['Écrire la migration qui ajoute la colonne « scanne_le »', 1, 'Le schéma appartient à l\'application. Ton rôle : vérifier comment elle s\'exécute en production (verrous, durée).'],
    ['Analyser une corruption de fichier signalée par l\'outil de contrôle de SQL Server (DBCC CHECKDB)', 2, 'Rare, délicat, à fort enjeu : tu détectes et tu isoles, l\'expert analyse.'],
    ['Planifier la montée de version majeure de PostgreSQL 17 vers 18', 0, 'Tu la pilotes (fenêtre, tests, retour arrière) ; l\'expert peut relire le plan.'],
    ['Comprendre pourquoi le moteur relit toute une table au lieu d\'utiliser son index (son plan d\'exécution)', 2, 'Optimisation fine : c\'est le métier de l\'expert, avec le développeur.'],
  ] }),
  say('Le parc', `<div class="idgrid"><div><b>sql-bil01</b><span>Debian 13, 10.20.10.21, PostgreSQL 17. Base <code>billetterie</code> : 1,8 Go, ventes en ligne et contrôle d'accès au stade. Frontaux <code>web01</code> et <code>web02</code>.</span></div><div><b>sql-bil02</b><span>Debian 13, 10.60.10.21, chez Ondalis à Saint-Denis. Livré vide, il deviendra le secours de la billetterie.</span></div><div><b>sql-rec01</b><span>Debian 13, 10.60.10.31, chez Ondalis. Serveur de recette : restaurations de test, répétitions de montée de version.</span></div><div><b>SRV-ERP01 / SRV-ERP02</b><span>Windows Server 2025, SQL Server 2022 Standard, groupe de disponibilité <code>AG-ERP</code> (écouteur <code>AG-ERP-L</code>). Bases <code>ERP_AURORA</code> et <code>Stocks_Boutique</code>.</span></div><div><b>repo01</b><span>Dépôt de sauvegarde Linux du siège ; il exporte <code>/srv/pgsauve</code> en NFS, monté sur <code>/mnt/pgsauve</code> par les serveurs PostgreSQL.</span></div><div><b>SRV-BACKUP01</b><span>Partage <code>\\\\SRV-BACKUP01\\SQL$</code> qui reçoit les sauvegardes natives de SQL Server.</span></div></div>
<p>Les terminaux s'ouvrent avec le compte nominatif de Quentin (<code>quentin</code> sous Linux, <code>adm-ql01</code> sous Windows) : il pilote le chantier avec toi et t'a ouvert ses accès.</p>`),
  say('Versions et support en 2026', `<p>Une base hors support ne reçoit plus de correctifs de sécurité : c'est un risque que l'assureur note. Retiens les règles, pas seulement les dates.</p>
<div class="duo"><div><h4>PostgreSQL</h4><p>Une version majeure par an (septembre ou octobre), <b>cinq ans</b> de correctifs, des versions mineures trimestrielles (février, mai, août, novembre) à appliquer sans attendre : elles ne changent pas le format des données. PostgreSQL 14 a reçu sa dernière mise à jour en novembre 2026. La 17 de la billetterie est maintenue jusqu'en novembre 2029. La 18, sortie en septembre 2025, est celle que nous déployons pour les nouveaux serveurs ; la 19 vient de paraître et attendra sa première version mineure.</p></div><div><h4>SQL Server</h4><p>Cinq ans de support principal, puis cinq ans de support étendu (correctifs de sécurité seulement). SQL Server 2016 est sorti du support étendu le 14 juillet 2026 ; 2017 le quittera le 12 octobre 2027 ; 2019 est en support étendu jusqu'au 8 janvier 2030. Notre 2022 reste en support principal jusqu'au 11 janvier 2028. SQL Server 2025 est disponible depuis novembre 2025.</p></div></div>
<div class="tip">Vérifie toujours la version <b>exacte</b> : <code>SELECT version();</code> sous PostgreSQL, <code>SELECT @@VERSION;</code> sous SQL Server. Une 17.2 et une 17.9 n'ont pas les mêmes failles corrigées.</div>`),
  game('match', 'Chaque version à sa date', 'Associe chaque produit à l\'échéance qui le concerne.', { pairs: [['PostgreSQL 14', 'Dernière version mineure en novembre 2026'], ['PostgreSQL 17', 'Corrigé jusqu\'en novembre 2029'], ['SQL Server 2016', 'Support étendu terminé le 14 juillet 2026'], ['SQL Server 2022', 'Support principal jusqu\'au 11 janvier 2028'], ['SQL Server 2019', 'Support étendu jusqu\'au 8 janvier 2030']] }),
  term('Premier contact avec sql-bil01', 'Tu es connecté à <b>sql-bil01</b>. Liste les clusters PostgreSQL installés sur ce serveur (un <b>cluster</b>, c\'est un serveur PostgreSQL en marche : un port, un dossier de données, plusieurs bases), puis affiche l\'état du service systemd du cluster.', 'db-2', 'sql-bil01', 'Lance pg_lsclusters puis systemctl status postgresql@17-main', L => ran(L, /^pg_lsclusters\b/) && ran(L, /^systemctl status postgresql@17-main/), { tip: 'Tape <code>pg_lsclusters</code>, puis <code>systemctl status postgresql@17-main</code>.' }),
  recap('Aurora a deux moteurs : PostgreSQL 17 pour la billetterie, SQL Server 2022 en groupe de disponibilité pour l\'ERP.', 'Ton métier : installer proprement, sauvegarder, restaurer en temps connu, assurer la disponibilité, tenir les droits, surveiller.', 'PostgreSQL : cinq ans de support par version majeure ; SQL Server : cinq ans principaux et cinq ans étendus.'),
], [
  ['Quelle est la preuve qu\'une sauvegarde de base de données est utilisable ?', 'Une restauration réussie et mesurée (durée, point atteint), répétée régulièrement.'],
  ['Combien de temps une version majeure de PostgreSQL est-elle maintenue ?', 'Cinq ans, avec des versions mineures trimestrielles.'],
  ['Jusqu\'à quand PostgreSQL 17 reçoit-il des correctifs ?', 'Novembre 2029.'],
  ['Quand le support principal de SQL Server 2022 se termine-t-il ?', 'Le 11 janvier 2028 (support étendu jusqu\'en janvier 2033).'],
  ['Quelle commande donne la version exacte de SQL Server ?', 'SELECT @@VERSION; (ou SERVERPROPERTY(\'ProductVersion\')).'],
  ['Que fait la clause WHERE d\'une requête SELECT ?', 'Elle filtre les lignes : seules celles qui vérifient la condition sont renvoyées. Sans WHERE, toutes les lignes reviennent.'],
  ['Pourquoi parle-t-on de base relationnelle ?', 'Les données sont rangées en tables qui se répondent par leurs identifiants (le match_id d\'un billet désigne une ligne de la table des matchs).'],
]),
// ============================================================================================ 1
ch(1, 'Ce qu\'il y a dans une base', 18,
  'Instance, base, schéma, fichiers, journal : les mots exacts, et pourquoi le journal passe toujours en premier.',
  ['Distinguer instance (cluster), base, schéma et table', 'Expliquer le principe du journal d\'écriture anticipée (WAL)', 'Repérer les fichiers d\'une base sur Debian et sur Windows', 'Se repérer dans psql avec ses méta-commandes'], [
  say('Instance, base, schéma', `<p>Les mots changent d'un moteur à l'autre ; la structure, non.</p>
${cfg(`<span class="cm">PostgreSQL</span>                         <span class="cm">SQL Server</span>
cluster 17/main (un postmaster, un port)    instance MSSQLSERVER (sqlservr.exe, port 1433)
 ├─ base billetterie                         ├─ base ERP_AURORA (fichiers .mdf + .ldf)
 │   ├─ schéma vente → tables billet, …      │   └─ schéma dbo → tables Article, …
 │   └─ schéma ref   → tables tarif, …       ├─ base Stocks_Boutique
 ├─ base postgres                            └─ bases système master, msdb, model, tempdb
 └─ rôles (communs à tout le cluster)        connexions (instance) ≠ utilisateurs (base)`)}
<p>Sous PostgreSQL, un <b>cluster</b> est un serveur qui écoute sur un port et gère plusieurs bases. Les <b>rôles</b> sont communs à tout le cluster. Une connexion vise <b>une</b> base. Dans une base, un <b>schéma</b> est un dossier de tables (<code>vente</code>, <code>ref</code>) : on désigne une table par son schéma, <code>vente.billet</code>. Sous SQL Server, l'<b>instance</b> joue ce rôle ; on y distingue les <b>connexions</b> (logins, au niveau de l'instance) et les <b>utilisateurs</b> (dans chaque base).</p>`),
  say('Rôle et privilège', `<p>Le tableau de bord de Thomas doit lire les billets, jamais les modifier. Il se connecte donc avec son propre compte, <code>bil_report</code>, qui n'a reçu que le droit de lire.</p>
<p>Sous PostgreSQL, un compte s'appelle un <b>rôle</b>. Un <b>privilège</b> est un droit précis accordé à un rôle sur un objet : <code>CONNECT</code> sur une base, <code>USAGE</code> sur un schéma (le droit d'y entrer), <code>SELECT</code> ou <code>INSERT</code> sur une table. On l'accorde avec <code>GRANT</code>, on le retire avec <code>REVOKE</code>. Le chapitre 3 y est consacré.</p>`),
  quiz(`Sur sql-bil01, tu crées le rôle <code>bil_report</code> en étant connecté à la base <code>postgres</code>. Que se passe-t-il pour la base <code>billetterie</code> ?`,
    [`Il faut recréer le rôle depuis billetterie, car chaque base a ses propres rôles.`, `Le rôle existe pour tout le cluster ; il lui manque seulement des droits dans billetterie.`, `Le rôle est copié dans billetterie au prochain redémarrage du cluster.`],
    1, `Les rôles PostgreSQL sont des objets globaux du cluster, visibles depuis toutes ses bases. Créer le rôle depuis <code>postgres</code> suffit ; il faudra ensuite lui accorder <code>CONNECT</code>, <code>USAGE</code> sur les schémas et des droits sur les tables. L'idée de recréer le rôle dans chaque base vient de SQL Server, où chaque base a ses propres utilisateurs. Quant à une copie au redémarrage, elle n'existe pas : un rôle n'appartient à aucune base.`),
  say('La transaction : tout ou rien', `<p>Une vente, ce n'est pas une ligne mais plusieurs : la commande, le billet, le paiement. Si le serveur tombe entre le billet et le paiement, il ne faut garder <b>ni l'un ni l'autre</b>.</p>
${cfg(`BEGIN;                                          <span class="cm">-- début de la transaction</span>
INSERT INTO vente.commande … ;                  <span class="cm">-- INSERT ajoute une ligne</span>
INSERT INTO vente.billet … ;
UPDATE vente.commande SET statut = 'payee' … ;  <span class="cm">-- UPDATE modifie, DELETE supprime</span>
COMMIT;                                         <span class="cm">-- tout est validé d'un coup</span>`)}
<p>Une <b>transaction</b> regroupe des modifications qui réussissent ensemble ou échouent ensemble. Tant que <code>COMMIT</code> n'a pas répondu, rien n'est acquis ; <code>ROLLBACK</code> annule tout ce qui a été fait depuis <code>BEGIN</code>.</p>`),
  game('pick', 'Tout ou rien', 'Trois incidents autour d\'une vente : que contient la base ensuite ?', { rounds: [
    { p: 'Le serveur s\'éteint après les deux <code>INSERT</code>, avant le <code>COMMIT</code>. Au redémarrage, que contient la base ?', o: ['Ni la commande ni le billet : la transaction n\'a jamais été validée', 'La commande et le billet, mais pas le paiement', 'La commande seule, la première écrite'], a: 0, w: 'Sans COMMIT, la transaction est annulée à la reprise : la base revient à l\'état d\'avant BEGIN. Le spectateur n\'a reçu aucune confirmation ; l\'application lui affiche une erreur et il recommence.' },
    { p: 'Le <code>COMMIT</code> a répondu à l\'application. Une seconde plus tard, coupure de courant. La vente existe-t-elle au redémarrage ?', o: ['Oui : une transaction validée survit à la panne', 'Non, si la table n\'avait pas encore été écrite dans son fichier', 'Seulement si un administrateur la rejoue à la main'], a: 0, w: 'C\'est la promesse du COMMIT : une fois confirmé, il est <b>durable</b>. Comment le moteur la tient sans réécrire la table à chaque vente, c\'est l\'écran suivant.' },
    { p: 'Sofiane tape <code>BEGIN;</code> puis un <code>DELETE</code>, lit « DELETE 18437 » et pâlit : il visait 12 lignes. Il n\'a pas tapé <code>COMMIT</code>. Que fait-il ?', o: ['ROLLBACK; : rien n\'a été validé, la suppression est annulée', 'COMMIT; puis il demande la restauration de la sauvegarde de la nuit', 'Rien : les autres sessions voient déjà la table vidée, c\'est trop tard'], a: 0, w: 'Dans une transaction ouverte, ROLLBACK efface tout depuis BEGIN. Les autres sessions ne voient pas une modification non validée : elle n\'existe que pour celui qui l\'a faite. Valider puis restaurer ferait perdre les ventes de la journée. Retiens ce réflexe pour le chapitre 6.' },
  ] }),
  say('Le journal d\'abord', `<p>Une base ne peut pas écrire chaque page modifiée sur disque à chaque transaction : ce serait trop lent. Elle applique une règle simple, le <b>journal d'écriture anticipée</b> (WAL, <i>Write-Ahead Log</i>, chez PostgreSQL ; journal des transactions chez SQL Server) :</p>
<ol class="must"><li>La modification est d'abord décrite dans le journal, séquentiellement.</li><li>Au <code>COMMIT</code>, le journal est forcé sur disque (<code>fsync</code> : on attend que le disque confirme l'écriture) : la transaction est alors durable.</li><li>Les pages de données modifiées (les blocs de 8 Ko des fichiers de tables) restent en mémoire et sont écrites plus tard, en masse, par le <b>checkpoint</b>.</li><li>Après une panne, le moteur rejoue le journal depuis le dernier checkpoint : c'est la récupération après incident.</li></ol>
<p>Tout le reste du cours en découle : l'archivage des WAL, la restauration à un instant donné, la <b>réplication</b> en flux (un second serveur reçoit ce journal en continu et le rejoue pour rester une copie à jour), la chaîne des sauvegardes du journal de SQL Server. <b>Le journal est l'histoire complète de la base.</b></p>`),
  game('order', 'Le trajet d\'une vente', 'Remets dans l\'ordre ce qui se passe quand un spectateur achète un billet.', { items: ['Le processus serveur reçoit l\'INSERT de l\'application', 'La modification est écrite dans les tampons (en mémoire) du WAL', 'Au COMMIT, le WAL est forcé sur disque', 'L\'application reçoit la confirmation : la vente est durable', 'Le checkpoint écrit la page modifiée dans le fichier de la table', 'Le fichier de WAL devenu inutile est recyclé (après copie vers le dépôt, si l\'archivage est actif)'] }),
  say('Où sont les fichiers', `<div class="duo"><div><h4>Debian + PostgreSQL</h4><p><code>/etc/postgresql/17/main/</code> : configuration (<code>postgresql.conf</code>, <code>pg_hba.conf</code>, <code>conf.d/</code>).<br><code>/var/lib/postgresql/17/main/</code> : données (<code>PGDATA</code>) ; <code>base/</code> pour les tables, <code>pg_wal/</code> pour le journal, <code>postgresql.auto.conf</code> pour <code>ALTER SYSTEM</code>.<br><code>/var/log/postgresql/postgresql-17-main.log</code> : journal du serveur.</p></div><div><h4>Windows + SQL Server</h4><p><code>D:\\SQLData\\ERP_AURORA.mdf</code> : fichier de données principal (et <code>.ndf</code> secondaires).<br><code>L:\\SQLLogs\\ERP_AURORA_log.ldf</code> : journal des transactions.<br><code>T:\\TempDB\\</code> : la base temporaire, recréée à chaque démarrage.<br><code>ERRORLOG</code> sous <code>…\\MSSQL\\Log</code> : journal de l'instance.</p></div></div>
<div class="tip">Le journal et les données sur des volumes séparés : l'écriture séquentielle du journal ne se bat pas avec les lectures aléatoires des données, et la perte d'un volume n'emporte pas les deux.</div>`),
  quiz(`Sur SRV-ERP01, le volume <code>L:</code> qui porte les fichiers <code>.ldf</code> est plein. Quelle conséquence attends-tu ?`,
    [`Les lectures échouent, mais les écritures continuent dans le fichier de données .mdf.`, `Rien d'immédiat : SQL Server écrit le journal en mémoire jusqu'au prochain checkpoint.`, `Les transactions qui modifient les données échouent (erreur 9002), les lectures continuent.`],
    2, `Aucune modification ne peut être validée sans être d'abord écrite dans le journal : quand le journal ne peut plus grandir, SQL Server renvoie l'erreur 9002 et refuse les écritures, tandis que les lectures continuent. Imaginer des écritures qui continuent dans le .mdf inverse la règle du journal d'abord. Attendre le checkpoint confond les tampons du journal, vidés à chaque COMMIT, avec un stockage en mémoire durable.`),
  say('psql en cinq gestes', `${cfg(`sudo -iu postgres                 <span class="cm"># devenir l'utilisateur système postgres</span>
psql -d billetterie               <span class="cm"># ouvrir une session sur une base</span>
\\l                                <span class="cm"># lister les bases</span>
\\dt vente.*                       <span class="cm"># tables du schéma vente (\\dt seul ne montre que public)</span>
\\du                               <span class="cm"># rôles et attributs</span>
\\x                                <span class="cm"># affichage étendu, une colonne par ligne</span>
SELECT version();                 <span class="cm"># le point-virgule envoie la requête</span>
SHOW shared_buffers;              <span class="cm"># la valeur d'un paramètre de configuration</span>
\\q                                <span class="cm"># quitter</span>`)}
<p>Sur Debian, la ligne <code>local all postgres peer</code> de <code>pg_hba.conf</code> (le fichier qui décide qui peut se connecter, vu au chapitre 2) fait correspondre l'utilisateur système <code>postgres</code> au rôle <code>postgres</code> sans mot de passe. Un <code>psql</code> lancé sous <code>quentin</code> échoue tant qu'aucun rôle <code>quentin</code> n'existe.</p>`),
  term('Se repérer dans la billetterie', 'Sur <b>sql-bil01</b>, ouvre psql sur la base <code>billetterie</code>, liste les bases, puis les tables du schéma <code>vente</code>.', 'db-2', 'sql-bil01', 'Utilise \\l puis \\dt vente.* dans psql', L => A.ev(L, 'meta', e => e.m === 'l') && A.ev(L, 'meta', e => e.m === 'dt' && /vente/.test(e.arg || '')), { tip: '<code>sudo -iu postgres</code>, <code>psql -d billetterie</code>, puis <code>\\l</code> et <code>\\dt vente.*</code>.' }),
  term('Ta première requête', 'Toujours sur <b>sql-bil01</b>, dans la base <code>billetterie</code> : affiche tous les matchs de la saison, puis seulement les tarifs à moins de 20 €.', 'db-2', 'sql-bil01', 'Un SELECT sur vente.match, puis un SELECT … WHERE sur ref.tarif', L => A.ev(L, 'sql', e => /\bfrom\s+vente\.match\b/i.test(e.q)) && A.ev(L, 'sql', e => /\bfrom\s+ref\.tarif\b/i.test(e.q) && /\bwhere\b/i.test(e.q)), { tip: `<code>SELECT * FROM vente.match;</code> puis <code>SELECT libelle, prix FROM ref.tarif WHERE prix &lt; 20;</code> (si psql est fermé : <code>sudo -iu postgres</code>, puis <code>psql -d billetterie</code>).` }),
  recap('Un cluster PostgreSQL (une instance SQL Server) héberge plusieurs bases ; les rôles PostgreSQL sont globaux au cluster.', 'Le journal est écrit et forcé sur disque avant les données : il permet la reprise, l\'archivage, la restauration fine et la réplication.', 'Sur Debian : /etc/postgresql pour la configuration, /var/lib/postgresql pour les données, /var/log/postgresql pour les journaux.'),
], [
  ['Que contient un cluster PostgreSQL ?', 'Un serveur (un port, un répertoire de données) avec plusieurs bases et des rôles communs à toutes.'],
  ['À quel moment une transaction devient-elle durable ?', 'Quand son enregistrement de COMMIT est forcé sur disque dans le journal (WAL).'],
  ['Que fait un checkpoint ?', 'Il écrit sur disque les pages modifiées en mémoire et fixe le point de départ d\'une future récupération.'],
  ['Où se trouve PGDATA sur Debian pour le cluster 17/main ?', '/var/lib/postgresql/17/main.'],
  ['Que signifie l\'erreur SQL Server 9002 ?', 'Le journal des transactions est plein : les modifications échouent.'],
  ['Pourquoi \\dt n\'affiche-t-il pas les tables de vente ?', 'Il ne montre que les schémas du search_path (public) : il faut \\dt vente.*'],
  ['Que fait ROLLBACK dans une transaction ouverte ?', 'Il annule toutes les modifications faites depuis BEGIN : rien n\'a été validé, rien n\'est gardé.'],
]),
// ============================================================================================ 2
ch(2, 'Installer proprement', 22,
  'Un serveur de base se règle une fois, bien, et se documente : paquets, fichiers, paramètres, accès réseau.',
  ['Installer PostgreSQL depuis le dépôt PGDG et piloter les clusters Debian', 'Lire la priorité des fichiers de configuration et la notion de contexte', 'Dimensionner la mémoire et ouvrir le réseau au strict nécessaire'], [
  say('Paquets et clusters Debian', `<p>Debian livre PostgreSQL 17 dans trixie. Pour la 18, Aurora utilise le dépôt officiel du projet (<b>PGDG</b>, apt.postgresql.org), déjà déclaré dans <code>/etc/apt/sources.list.d/pgdg.sources</code>. Le paquet <code>postgresql-common</code> ajoute une couche propre à Debian :</p>
<div class="idgrid"><div><b>pg_lsclusters</b><span>Liste les clusters : version, nom, port, état, répertoires.</span></div><div><b>pg_ctlcluster 18 main restart</b><span>Pilote un cluster (start, stop, restart, reload, promote). Sous systemd, on passe plutôt par <code>systemctl … postgresql@18-main</code>.</span></div><div><b>pg_wrapper</b><span>Fait pointer <code>psql</code>, <code>pg_dump</code>… vers la bonne version. <code>pg_ctl</code> et <code>pg_controldata</code> ne sont pas dans le PATH : <code>/usr/lib/postgresql/18/bin/</code>.</span></div><div><b>Création automatique</b><span>Installer <code>postgresql-18</code> crée et démarre le cluster <code>18/main</code> sur le premier port libre.</span></div></div>
<div class="tip">PostgreSQL 18 active par défaut les <b>sommes de contrôle des pages</b> à l'<code>initdb</code> (la création du répertoire de données d'un cluster neuf) : une corruption silencieuse du stockage est détectée à la lecture. Sur un cluster plus ancien créé sans, <code>pg_checksums --enable</code> les ajoute à froid.</div>`),
  quiz(`Juste après <code>apt install postgresql-18</code> sur un serveur où tourne déjà un cluster 17 sur le port 5432, sur quel port écoute le nouveau cluster 18/main ?`,
    [`Sur 5432 aussi : le cluster 17 est arrêté automatiquement pendant l'installation.`, `Sur 5433, le premier port libre, à corriger ensuite si besoin dans postgresql.conf.`, `Sur aucun : un second cluster reste désactivé tant qu'on n'a pas lancé initdb à la main.`],
    1, `<code>pg_createcluster</code>, appelé par le paquet, choisit le premier port libre à partir de 5432 : 5433 ici. C'est ce qui permet de faire cohabiter deux versions pendant une montée de version. Debian n'arrête jamais un cluster existant à l'installation d'une autre version, et le cluster créé est bien initialisé et démarré automatiquement.`),
  say('Qui gagne : les fichiers de configuration', `${cfg(`/etc/postgresql/18/main/postgresql.conf      <span class="cm"># fichier principal, lu en premier</span>
/etc/postgresql/18/main/conf.d/*.conf        <span class="cm"># inclus ensuite (ordre alphabétique)</span>
/var/lib/postgresql/18/main/postgresql.auto.conf  <span class="cm"># ALTER SYSTEM, lu en dernier : il gagne</span>`)}
<p>Chaque paramètre a un <b>contexte</b> qui dit quand une modification s'applique :</p>
<div class="idgrid"><div><b>postmaster</b><span>Redémarrage obligatoire (le postmaster est le processus principal, lancé au démarrage) : <code>listen_addresses</code>, <code>shared_buffers</code>, <code>archive_mode</code>, <code>max_connections</code>. Après un rechargement, <code>pg_settings.pending_restart</code> passe à vrai.</span></div><div><b>sighup</b><span>Rechargement suffisant, du nom du signal envoyé au serveur (<code>SELECT pg_reload_conf();</code> ou <code>systemctl reload</code>) : <code>archive_command</code>, <code>log_line_prefix</code>, <code>pg_hba.conf</code>.</span></div><div><b>superuser / user</b><span>Modifiables aussi par session ou par rôle : <code>log_min_duration_statement</code>, <code>work_mem</code>, <code>statement_timeout</code>.</span></div></div>`),
  game('sort', 'Recharger ou redémarrer ?', 'Range chaque modification selon ce qu\'elle exige pour prendre effet.', { cats: ['Rechargement suffisant', 'Redémarrage obligatoire'], items: [
    ['Ajouter une ligne dans pg_hba.conf (les règles d\'accès)', 0, 'pg_hba.conf est relu au rechargement (SIGHUP) ; la configuration n\'est remplacée que si le fichier ne contient pas d\'erreur.'],
    ['Passer listen_addresses (les adresses d\'écoute) à localhost,10.60.10.31', 1, 'Les sockets d\'écoute sont ouverts au démarrage du postmaster.'],
    ['Porter shared_buffers (le cache) à 4GB', 1, 'La mémoire partagée est allouée au démarrage.'],
    ['Changer archive_command (la commande qui copie le journal vers le dépôt)', 0, 'Le processus archiver relit sa commande au rechargement.'],
    ['Activer archive_mode (l\'archivage du journal)', 1, 'Le processus archiver doit être lancé par le postmaster au démarrage.'],
    ['Abaisser log_min_duration_statement (seuil de journalisation des requêtes lentes) à 500ms', 0, 'Paramètre de journalisation rechargeable, et même modifiable par session pour un superutilisateur.'],
  ] }),
  say('Dimensionner sans se raconter d\'histoires', `<p>Sur un serveur dédié de 16 Go comme sql-rec01 :</p>
${cfg(`shared_buffers = 4GB             <span class="cm"># ~25 % de la RAM : le cache de PostgreSQL</span>
effective_cache_size = 12GB      <span class="cm"># pour l'optimiseur (qui choisit comment exécuter une requête) : caches PostgreSQL + noyau</span>
work_mem = 16MB                  <span class="cm"># PAR opération de tri ou de hachage, PAR connexion : prudence</span>
maintenance_work_mem = 512MB     <span class="cm"># maintenance : nettoyage (VACUUM), création d'index</span>
max_connections = 100            <span class="cm"># au-delà, un pool (PgBouncer) plutôt que des connexions</span>
log_min_duration_statement = 500ms   <span class="cm"># chaque requête de plus de 500 ms va dans le journal</span>`)}
<p>Le piège classique est <code>work_mem</code> : 200 connexions × 3 tris × 64 Mo, c'est 38 Go. Le noyau tue alors le serveur pour manque de mémoire. Pour SQL Server, l'équivalent est de fixer <code>max server memory</code> : par défaut l'instance prend toute la mémoire et étouffe Windows.</p>`),
  quiz(`Sur sql-rec01 (16 Go), tu as fait <code>ALTER SYSTEM SET shared_buffers = '4GB';</code> puis <code>SELECT pg_reload_conf();</code>. <code>SHOW shared_buffers;</code> répond toujours 128MB. Pourquoi ?`,
    [`Le paramètre est postmaster : la valeur est écrite dans postgresql.auto.conf mais n'agira qu'au redémarrage.`, `ALTER SYSTEM n'agit que sur la session en cours ; il fallait modifier postgresql.conf.`, `La valeur dépasse la limite autorisée ; PostgreSQL l'a ignorée et a écrit un avertissement dans le journal.`],
    0, `ALTER SYSTEM écrit bien dans <code>postgresql.auto.conf</code>, et le rechargement le lit, mais un paramètre de contexte <i>postmaster</i> ne change qu'au redémarrage : <code>pending_restart</code> le signale dans <code>pg_settings</code>. ALTER SYSTEM n'est pas un réglage de session (c'est <code>SET</code>). 4 Go reste une valeur raisonnable sur 16 Go ; une valeur invalide aurait été refusée immédiatement avec une erreur.`),
  say('Ouvrir le réseau au strict nécessaire', `<p>Deux verrous successifs décident qui peut se connecter :</p>
<ol class="must"><li><code>listen_addresses</code> : sur quelles interfaces le serveur écoute. Par défaut <code>localhost</code> seulement. Préfère une liste précise (<code>'localhost,10.60.10.31'</code>) à <code>'*'</code>.</li><li><code>pg_hba.conf</code> : pour chaque tentative (type, base, rôle, adresse), la <b>première</b> ligne qui correspond décide de la méthode. Aucune ligne : refus.</li></ol>
${cfg(`<span class="cm"># TYPE   DATABASE  USER   ADDRESS          METHOD</span>
local    all       all                     peer
hostssl  all       all    10.20.0.0/24     scram-sha-256   <span class="cm"># VLAN d'administration, en TLS</span>`)}
<p>Debian active TLS avec un certificat auto-signé (<code>ssl-cert-snakeoil</code>) : remplace-le par un certificat de la PKI interne avant d'ouvrir à des clients qui le vérifient. <code>scram-sha-256</code> est la méthode à utiliser : <code>md5</code> est déprécié et PostgreSQL 18 avertit quand on pose encore un tel mot de passe.</p>`),
  say('Ton rôle à toi, pas postgres', `<p>Partager le compte <code>postgres</code>, c'est ne jamais savoir qui a fait quoi. Sur un serveur neuf, crée un rôle à ton nom, avec les seuls pouvoirs d'un administrateur courant :</p>
${cfg(`CREATE ROLE quentin LOGIN CREATEDB CREATEROLE IN ROLE pg_monitor;
\\password quentin      <span class="cm">-- psql demande le mot de passe deux fois, sans l'afficher</span>`)}
<div class="idgrid"><div><b>LOGIN</b><span>Le rôle peut ouvrir une session.</span></div><div><b>CREATEDB, CREATEROLE</b><span>Il crée des bases et d'autres rôles, sans être superutilisateur (le rôle qui contourne tous les contrôles, comme <code>postgres</code>).</span></div><div><b>IN ROLE pg_monitor</b><span>Il devient membre de ce rôle prédéfini, qui donne accès à toutes les vues de supervision.</span></div></div>`),
  term('Ce qui attend un redémarrage', 'Sur <b>sql-bil01</b>, affiche depuis psql les paramètres <code>listen_addresses</code> et <code>shared_buffers</code> avec leur contexte, via <code>pg_settings</code>.', 'db-2', 'sql-bil01', 'Interroge pg_settings (name, setting, context, pending_restart)', L => A.ev(L, 'sql', e => /pg_settings/i.test(e.q)), { tip: '<code>sudo -u postgres psql -c "SELECT name, setting, unit, context, pending_restart FROM pg_settings WHERE name IN (\'listen_addresses\', \'shared_buffers\')"</code>' }),
  mission(1, 'sql-rec01 vient d\'être livré : installe PostgreSQL 18 et règle-le pour durer.'),
  recap('Sur Debian, postgresql-common gère les clusters : pg_lsclusters, pg_ctlcluster, postgresql@<version>-main.', 'postgresql.auto.conf (ALTER SYSTEM) l\'emporte sur conf.d, qui l\'emporte sur postgresql.conf ; les paramètres postmaster exigent un redémarrage.', 'Écoute ciblée (listen_addresses), règles pg_hba.conf précises en hostssl et scram-sha-256, rôle nominatif plutôt que postgres partagé.'),
], [
  ['Quelle commande liste les clusters PostgreSQL d\'un serveur Debian ?', 'pg_lsclusters.'],
  ['Où ALTER SYSTEM écrit-il ?', 'Dans postgresql.auto.conf, dans le répertoire de données ; ce fichier est lu en dernier.'],
  ['Comment savoir si un paramètre attend un redémarrage ?', 'La colonne pending_restart de pg_settings vaut true.'],
  ['Quelle part de la RAM donner à shared_buffers sur un serveur dédié ?', 'Environ 25 %, en commençant raisonnablement et en mesurant.'],
  ['Pourquoi work_mem est-il dangereux ?', 'Il s\'applique par opération et par connexion : la consommation réelle peut être un multiple élevé de la valeur.'],
  ['Quelle méthode d\'authentification par mot de passe utiliser ?', 'scram-sha-256 ; md5 est déprécié.'],
]),
// ============================================================================================ 3
ch(3, 'Rôles, droits et pg_hba.conf', 26,
  'L\'application n\'a pas besoin d\'être superutilisateur. Personne n\'en a besoin au quotidien.',
  ['Construire un modèle propriétaire / écriture / lecture avec des rôles de groupe', 'Accorder des droits sur schémas, tables, séquences et pour les objets futurs', 'Écrire et vérifier des règles pg_hba.conf dans le bon ordre'], [
  say('Un rôle, deux usages', `<p>Sous PostgreSQL, utilisateurs et groupes sont tous des <b>rôles</b>. Un rôle avec <code>LOGIN</code> sert à se connecter ; un rôle sans <code>LOGIN</code> sert de groupe de droits. Les attributs d'administration se donnent avec parcimonie :</p>
<div class="idgrid"><div><b>SUPERUSER</b><span>Contourne tous les contrôles, peut lire des fichiers du serveur et exécuter des programmes. Réservé à <code>postgres</code> et à l'administration.</span></div><div><b>CREATEDB, CREATEROLE</b><span>Créer des bases, des rôles. Depuis la version 16, CREATEROLE ne donne la main que sur les rôles qu'on a créés.</span></div><div><b>REPLICATION</b><span>Ouvrir une connexion de réplication (pg_basebackup, réplique).</span></div><div><b>Rôles prédéfinis</b><span><code>pg_monitor</code> (supervision), <code>pg_read_all_data</code>, <code>pg_signal_backend</code>, <code>pg_maintain</code> (17+) : des pouvoirs précis sans être superutilisateur.</span></div></div>
<p>Le <b>propriétaire</b> d'un objet a tous les droits dessus, y compris le supprimer. Une application qui possède ses tables peut les vider ou les détruire au moindre défaut.</p>`),
  say('Le modèle à trois étages', `${cfg(`bil_owner     NOLOGIN   <span class="cm"># possède schémas et tables ; les migrations passent par lui (SET ROLE)</span>
bil_ecriture  NOLOGIN   <span class="cm"># SELECT, INSERT, UPDATE, DELETE sur vente ; SELECT sur ref</span>
bil_lecture   NOLOGIN   <span class="cm"># SELECT sur vente et ref</span>
bil_app       LOGIN  → membre de bil_ecriture
bil_report    LOGIN  → membre de bil_lecture`)}
${cfg(`REASSIGN OWNED BY bil_app TO bil_owner;           <span class="cm"># tout ce que possédait bil_app, d'un coup</span>
GRANT USAGE ON SCHEMA vente, ref TO bil_ecriture, bil_lecture;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA vente TO bil_ecriture;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA vente TO bil_ecriture;   <span class="cm"># sinon nextval() échoue</span>
GRANT bil_ecriture TO bil_app;`)}
<p>Deux pièges : sans <code>USAGE</code> sur le schéma, les droits sur les tables ne servent à rien (« permission denied for schema vente ») ; <code>ALL TABLES IN SCHEMA</code> ne vaut que pour les tables <b>existantes</b>.</p>`),
  quiz(`Tu as fait <code>GRANT SELECT ON ALL TABLES IN SCHEMA vente TO bil_lecture;</code>. Demain, une migration exécutée sous <code>bil_owner</code> crée <code>vente.remboursement</code>. Que voit <code>bil_report</code> ?`,
    [`La nouvelle table, car les droits accordés sur un schéma s'appliquent à toutes ses tables.`, `La nouvelle table, à condition que bil_report se reconnecte après la migration.`, `Une erreur « permission denied », sauf si des privilèges par défaut ont été posés pour bil_owner.`],
    2, `<code>GRANT … ON ALL TABLES IN SCHEMA</code> agit une fois, sur les tables existantes. Pour les futures, il faut <code>ALTER DEFAULT PRIVILEGES FOR ROLE bil_owner IN SCHEMA vente GRANT SELECT ON TABLES TO bil_lecture;</code>, qui vise les objets créés <b>par bil_owner</b>. Croire que les droits « s'appliquent au schéma » confond les droits sur le schéma (USAGE, CREATE) et les droits sur les tables. La reconnexion ne change rien : les droits sont vérifiés à chaque requête.`),
  say('La séquence, compteur des numéros', `<p>Chaque nouveau billet reçoit un numéro unique : 8480005, puis 8480006… Ce numéro vient d'une <b>séquence</b>, un petit objet compteur, ici <code>vente.billet_billet_id_seq</code>. À chaque vente, l'application appelle <code>nextval()</code> pour obtenir le suivant.</p>
<p>La séquence est un objet à part, avec ses propres droits : sans <code>USAGE</code> dessus, l'<code>INSERT</code> échoue (« permission denied for sequence billet_billet_id_seq »), même avec le droit <code>INSERT</code> sur la table.</p>`),
  game('dbgrant', 'Le juste nécessaire', 'Coche pour chaque rôle les droits strictement nécessaires au besoin décrit, ni plus ni moins. Rappel : <code>TRUNCATE</code> vide une table entière d\'un coup.', { rounds: [
    { p: 'Le rôle <b>bil_ecriture</b> utilisé par l\'application de vente.', objs: ['vente.billet', 'vente.billet_billet_id_seq', 'ref.tarif'], privs: ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'USAGE'], want: { 'vente.billet': ['SELECT', 'INSERT', 'UPDATE', 'DELETE'], 'vente.billet_billet_id_seq': ['USAGE'], 'ref.tarif': ['SELECT'] }, w: 'TRUNCATE vide une table d\'un coup sans passer par les déclencheurs : l\'application n\'en a pas besoin. La séquence demande USAGE pour nextval().' },
    { p: 'Le rôle <b>bil_lecture</b> du tableau de bord de Thomas.', objs: ['vente.billet', 'vente.client', 'ref.tarif'], privs: ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE'], want: { 'vente.billet': ['SELECT'], 'vente.client': ['SELECT'], 'ref.tarif': ['SELECT'] }, w: 'Lecture seule. Pour vente.client, la question suivante est RGPD : Thomas a-t-il besoin des courriels ? Une vue sans colonnes personnelles serait encore mieux.' },
    { p: 'Le rôle <b>sofiane</b> qui exécute les migrations, via <code>SET ROLE bil_owner</code>.', objs: ['vente.billet', 'ref.tarif'], privs: ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE'], want: { 'vente.billet': [], 'ref.tarif': [] }, w: 'Aucun droit direct : sofiane est membre de bil_owner et agit comme propriétaire le temps de la migration. Les droits suivent le rôle, pas la personne.' },
  ] }),
  say('pg_hba.conf : la première ligne gagne', `<p>PostgreSQL lit les règles de haut en bas et applique la <b>première</b> qui correspond au type de connexion, à la base, au rôle et à l'adresse. S'il n'en trouve aucune, il refuse : « no pg_hba.conf entry for host … ».</p>
${cfg(`hostssl billetterie  bil_report  10.20.10.50/32  scram-sha-256   <span class="cm"># la passerelle de Thomas</span>
hostssl billetterie  bil_report  0.0.0.0/0       reject          <span class="cm"># ailleurs : non, explicitement</span>
hostssl billetterie  bil_app     10.20.20.0/24   scram-sha-256   <span class="cm"># frontaux</span>
hostssl all          all         10.20.0.0/24    scram-sha-256   <span class="cm"># administration</span>`)}
<p>Avant de recharger, vérifie : <code>SELECT line_number, type, database, user_name, address, auth_method, error FROM pg_hba_file_rules;</code> montre ce que le fichier contient <b>sur disque</b>, avec les erreurs éventuelles. Un fichier invalide n'est pas chargé : l'ancienne configuration reste en place et le journal dit « pg_hba.conf was not reloaded ».</p>`),
  game('dbhba', 'Mettre les règles dans l\'ordre', 'Réordonne les lignes de pg_hba.conf pour que chaque tentative obtienne le résultat attendu.', { rounds: [
    { lines: ['hostssl all all 10.20.0.0/16 scram-sha-256', 'hostssl billetterie bil_report 10.20.10.50/32 scram-sha-256', 'hostssl billetterie bil_report 0.0.0.0/0 reject'], tests: [['bil_report depuis 10.20.10.50 (SRV-BI01)', { user: 'bil_report', db: 'billetterie', ip: '10.20.10.50' }, 'scram-sha-256'], ['bil_report depuis 10.20.30.12 (poste de Thomas)', { user: 'bil_report', db: 'billetterie', ip: '10.20.30.12' }, 'reject'], ['quentin depuis 10.20.0.15 (bastion)', { user: 'quentin', db: 'billetterie', ip: '10.20.0.15' }, 'scram-sha-256']], w: 'Les règles précises d\'abord, la règle générale en dernier : sinon le 10.20.0.0/16 laisse passer bil_report de partout dans le siège.' },
    { lines: ['host all all 0.0.0.0/0 trust', 'local all postgres peer', 'hostssl replication replicator 10.60.10.21/32 scram-sha-256', 'hostssl all all 10.20.0.0/24 scram-sha-256'], tests: [['replicator (réplication) depuis 10.60.10.21', { user: 'replicator', db: 'replication', ip: '10.60.10.21', repl: true }, 'scram-sha-256'], ['postgres en local', { user: 'postgres', db: 'postgres', local: true }, 'peer'], ['bil_app depuis 10.60.10.99', { user: 'bil_app', db: 'billetterie', ip: '10.60.10.99' }, 'aucune'], ['quentin depuis 10.20.0.15', { user: 'quentin', db: 'postgres', ip: '10.20.0.15' }, 'scram-sha-256']], drop: true, w: 'Une ligne trust ouverte sur 0.0.0.0/0 accepte n\'importe qui sans mot de passe : elle n\'a rien à faire là, retire-la. Sans règle, la connexion est refusée.' },
  ] }),
  quiz(`Tu ajoutes dans pg_hba.conf une ligne pour <code>bil_report</code>, puis tu fais <code>systemctl reload</code>. Thomas obtient toujours « no pg_hba.conf entry ». Le journal contient : <code>invalid IP address "10.20.10.50/33"</code>. Où en est le serveur ?`,
    [`Il applique les lignes valides du fichier et ignore seulement la ligne fautive.`, `Il a refusé de recharger le fichier et applique toujours l'ancienne version complète.`, `Il a désactivé toutes les connexions réseau jusqu'à correction du fichier.`],
    1, `PostgreSQL ne charge pg_hba.conf que s'il est entièrement valide ; sinon il garde la version précédente et écrit « pg_hba.conf was not reloaded ». C'est une protection : un fichier à moitié lu pourrait ouvrir ou fermer des accès par surprise. Il ne fait pas de tri ligne par ligne, et il ne coupe pas les connexions. D'où l'intérêt de <code>pg_hba_file_rules</code> avant chaque rechargement.`),
  say('Les mots de passe ne s\'écrivent pas en clair', `<p><code>CREATE ROLE bil_report LOGIN PASSWORD 'Rapport-Billet-26';</code> fonctionne, mais le mot de passe passe en clair dans l'historique de psql (<code>~/.psql_history</code>) et, si <code>log_statement</code> journalise les DDL, dans le journal du serveur. Préfère :</p>
${cfg(`CREATE ROLE bil_report LOGIN CONNECTION LIMIT 5 IN ROLE bil_lecture;
\\password bil_report     <span class="cm"># psql demande le mot de passe et n'envoie que son empreinte SCRAM</span>`)}
<p>Pour vérifier un droit sans se connecter sous le rôle : <code>SELECT has_table_privilege('bil_report', 'vente.billet', 'INSERT');</code>. Pour voir les droits : <code>\\dp vente.*</code> (lettres <code>r</code> SELECT, <code>a</code> INSERT, <code>w</code> UPDATE, <code>d</code> DELETE, <code>D</code> TRUNCATE, <code>m</code> MAINTAIN) et <code>\\ddp</code> pour les privilèges par défaut.</p>`),
  mission(2, 'L\'application de billetterie est superutilisateur. Corrige le modèle de droits sans interrompre les ventes.'),
  recap('Rôles de groupe sans connexion (propriétaire, écriture, lecture) ; les comptes de connexion en sont membres.', 'USAGE sur le schéma, droits sur les tables existantes, ALTER DEFAULT PRIVILEGES pour les futures, USAGE sur les séquences.', 'pg_hba.conf : première règle qui correspond, fichier rejeté en bloc s\'il est invalide ; vérifier avec pg_hba_file_rules.'),
], [
  ['Quelle différence entre un rôle avec et sans LOGIN ?', 'Avec LOGIN, il peut ouvrir une session ; sans, il sert de groupe de droits.'],
  ['Que fait REASSIGN OWNED BY a TO b ?', 'Transfère à b la propriété de tous les objets de a dans la base courante (et des bases qu\'il possède).'],
  ['Pourquoi GRANT … ON ALL TABLES IN SCHEMA ne suffit-il pas ?', 'Il ne vise que les tables existantes ; les futures demandent ALTER DEFAULT PRIVILEGES.'],
  ['Quel droit faut-il sur une séquence pour appeler nextval() ?', 'USAGE (ou UPDATE).'],
  ['Comment pg_hba.conf choisit-il une règle ?', 'La première ligne qui correspond au type, à la base, au rôle et à l\'adresse ; aucune : refus.'],
  ['Comment changer un mot de passe sans le laisser en clair ?', '\\password dans psql, qui envoie l\'empreinte SCRAM.'],
]),
// ============================================================================================ 4
ch(4, 'Sauvegarde logique', 22,
  'pg_dump photographie une base, pg_restore la recrée ailleurs. Encore faut-il emporter les rôles et essayer.',
  ['Choisir le format de pg_dump selon l\'usage', 'Sauvegarder les objets globaux avec pg_dumpall --globals-only', 'Restaurer sur un autre serveur et une version plus récente, statistiques comprises'], [
  say('Une photo cohérente', `<p><code>pg_dump</code> lit une base dans une seule transaction en lecture : il obtient une image <b>cohérente</b> à l'instant de son démarrage, sans bloquer les écritures de l'application. Le résultat est un ensemble d'instructions (créer les tables, copier les lignes, créer index et contraintes) : on parle de sauvegarde <b>logique</b>.</p>
<div class="idgrid"><div><b>-Fp (texte)</b><span>Un script SQL lisible, rejoué par <code>psql -f</code>. Pas de restauration sélective.</span></div><div><b>-Fc (custom)</b><span>Archive compressée, restauration sélective et parallèle avec <code>pg_restore -j</code>. Le format par défaut à retenir.</span></div><div><b>-Fd (répertoire)</b><span>Un fichier par table : seul format qui permet aussi une sauvegarde parallèle (<code>pg_dump -j 4</code>).</span></div><div><b>-Ft (tar)</b><span>Archive tar, rarement utile aujourd'hui.</span></div></div>
<p>Ce qu'il ne contient pas : les <b>rôles</b> et les tablespaces, globaux au cluster, et la configuration (<code>postgresql.conf</code>, <code>pg_hba.conf</code>). Pour les rôles : <code>pg_dumpall --globals-only</code>.</p>`),
  quiz(`Tu restaures l'archive de la billetterie sur un serveur neuf, sans avoir rechargé les rôles. Que va-t-il se passer selon toi ?`,
    [`pg_restore crée lui-même les rôles manquants à partir des informations de l'archive.`, `La restauration s'arrête net à la première erreur et laisse une base à moitié vide.`, `Les tables sont créées, mais chaque ALTER … OWNER TO et chaque GRANT vers un rôle absent échoue.`],
    2, `Une archive pg_dump référence les rôles (propriétaires, GRANT) sans les créer. pg_restore continue après une erreur par défaut : les tables et les données arrivent, mais les objets restent au rôle qui restaure et les droits sont perdus, avec le décompte « errors ignored on restore ». Il ne crée jamais de rôle, et ne s'arrête au premier échec que si on lui passe <code>--exit-on-error</code>. Les objets globaux se chargent d'abord, avec <code>psql -f globals.sql</code>.`, { try: true }),
  say('La séquence complète', `${cfg(`<span class="cm"># sur sql-bil01, en tant que postgres</span>
pg_dump -Fc -d billetterie -f /mnt/pgsauve/logique/billetterie-20261208.dump
pg_dumpall --globals-only -f /mnt/pgsauve/logique/globals-20261208.sql
chmod 600 /mnt/pgsauve/logique/*-20261208.*      <span class="cm"># données clients : lecture par le seul propriétaire</span>
pg_restore -l /mnt/pgsauve/logique/billetterie-20261208.dump | head   <span class="cm"># sommaire de l'archive</span>

<span class="cm"># sur sql-rec01 (PostgreSQL 18), en tant que postgres</span>
psql -f /mnt/pgsauve/logique/globals-20261208.sql        <span class="cm"># « role "postgres" already exists » : normal</span>
createdb -O bil_owner billetterie_test
pg_restore -d billetterie_test -j 4 /mnt/pgsauve/logique/billetterie-20261208.dump
<span class="cm">#   variante sans les rôles d'origine : pg_restore --no-owner (tout appartient au rôle qui restaure)</span>
vacuumdb --analyze-only -d billetterie_test              <span class="cm"># les statistiques ne voyagent pas dans l'archive</span>`)}
<p>Les <b>statistiques</b>, ce sont les mesures (nombre de lignes, valeurs fréquentes) dont l'optimiseur se sert pour choisir comment exécuter une requête : sans elles, les premières requêtes sont lentes.</p>
<p>Une archive produite par PostgreSQL 17 se restaure dans 18 : c'est même la manière la plus simple de changer de version majeure pour une petite base. L'inverse ne marche pas, et <code>pg_dump</code> refuse de sauvegarder un serveur plus récent que lui (« server version mismatch »).</p>`),
  game('match', 'Quel outil pour quel besoin ?', 'Associe chaque besoin à la bonne commande.', { pairs: [['Lister le contenu d\'une archive sans rien restaurer', 'pg_restore -l'], ['Sauvegarder les rôles et leurs appartenances', 'pg_dumpall --globals-only'], ['Sauvegarder une grosse base avec 4 processus', 'pg_dump -Fd -j 4'], ['Restaurer sans recréer les propriétaires d\'origine', 'pg_restore --no-owner'], ['Recalculer les statistiques après restauration', 'vacuumdb --analyze-only']] }),
  say('Ce que vaut une sauvegarde logique', `<p>Elle est portable (autre serveur, autre version, autre architecture), sélective (une table) et lisible. Mais :</p>
<ul><li>son <b>RPO</b> est l'intervalle entre deux exécutions : une par nuit, c'est jusqu'à 24 heures de ventes perdues ;</li><li>son <b>RTO</b> grandit avec la taille : il faut recharger toutes les lignes, puis reconstruire chaque index et chaque contrainte ;</li><li>elle ne sait pas revenir « à 14 h 31 ».</li></ul>
<p>Pour la billetterie, la sauvegarde logique reste utile comme deuxième filet et pour alimenter la recette. Le cœur de la protection sera physique, avec l'archivage du journal : c'est le chapitre suivant.</p>
<div class="tip">Une archive restaurée sur la recette est aussi un jeu de données personnelles en dehors de la production : même niveau de protection, durée de vie courte, base supprimée après le test. Le registre RGPD doit le mentionner.</div>`),
  quiz(`L'archive de 21 h 04 a été restaurée avec succès sur sql-rec01. Que peux-tu affirmer à Karim ?`,
    [`Que la base pourrait être reconstruite à l'état de 21 h 04, en un temps que tu as mesuré sur la recette.`, `Que la billetterie ne perdra aucune vente en cas de panne, puisque la restauration est prouvée.`, `Que l'archive de demain soir se restaurera aussi, puisque la procédure est validée.`],
    0, `Le test prouve une chose précise : cette archive permet de reconstruire l'état de 21 h 04, dans la durée mesurée. Il ne dit rien des ventes réalisées après 21 h 04 (le RPO d'une sauvegarde nocturne peut atteindre une journée), et chaque nouvelle archive peut échouer pour ses propres raisons : un disque plein, un droit retiré, un changement de schéma. C'est pour cela que le test de restauration se planifie et se répète.`),
  term('Lire le sommaire d\'une archive', 'Sur <b>sql-bil01</b>, produis une archive custom de la billetterie dans <code>/tmp</code>, puis affiche le début de son sommaire sans rien restaurer.', 'db-3', 'sql-bil01', 'Produis une archive avec pg_dump -Fc puis lis-la avec pg_restore -l', L => ran(L, /pg_restore\s+(-l|--list)/), { tip: 'En tant que postgres : <code>pg_dump -Fc -d billetterie -f /tmp/b.dump</code>, puis <code>pg_restore -l /tmp/b.dump | head -20</code>.' }),
  mission(3, 'Prouve à Karim que la sauvegarde de la billetterie se restaure, rôles et propriétaires compris.'),
  recap('pg_dump donne une image cohérente d\'une base ; -Fc est le format courant, -Fd permet la parallélisation.', 'Les rôles se sauvegardent à part avec pg_dumpall --globals-only et se rechargent avant pg_restore.', 'Une sauvegarde logique a un RPO égal à sa fréquence et un RTO qui grandit avec la base : elle complète la sauvegarde physique.'),
], [
  ['Quel format de pg_dump permet une restauration sélective et parallèle ?', 'Le format custom (-Fc), et le format répertoire (-Fd).'],
  ['Quel format permet aussi une sauvegarde parallèle ?', 'Le format répertoire : pg_dump -Fd -j N.'],
  ['Que manque-t-il dans une archive pg_dump ?', 'Les objets globaux (rôles, tablespaces) et la configuration du serveur.'],
  ['Peut-on restaurer une archive PostgreSQL 17 dans PostgreSQL 18 ?', 'Oui ; l\'inverse non.'],
  ['Pourquoi lancer ANALYZE après pg_restore ?', 'Les statistiques de l\'optimiseur ne sont pas restaurées : sans elles, les plans sont mauvais.'],
]),
// ============================================================================================ 5
ch(5, 'WAL, archivage et sauvegarde physique', 26,
  'Copier les fichiers de la base pendant qu\'elle tourne, puis garder chaque segment de journal : c\'est la base de tout le reste.',
  ['Expliquer segments, LSN et archivage continu', 'Configurer archive_mode et une archive_command sûre', 'Prendre et vérifier une sauvegarde de base avec pg_basebackup', 'Situer pgBackRest, Barman et la sauvegarde incrémentale de PostgreSQL 17'], [
  say('Segments et LSN', `<p>Le WAL est découpé en <b>segments</b> de 16 Mo, nommés d'après la <b>timeline</b> et la position : <code>000000010000002A00000031</code>. Chaque octet écrit dans le journal a une adresse, le <b>LSN</b> (<i>Log Sequence Number</i>), affiché <code>2A/31000028</code>.</p>
${cfg(`SELECT pg_current_wal_lsn();                     <span class="cm"># où en est l'écriture</span>
SELECT pg_walfile_name(pg_current_wal_lsn());     <span class="cm"># le segment en cours</span>
SELECT pg_size_pretty(pg_wal_lsn_diff('2A/31000028', '2A/1E000000'));   <span class="cm"># écart en octets</span>`)}
<p>Un segment terminé n'est plus utile à la récupération après le checkpoint suivant : PostgreSQL le recycle. Pour garder l'histoire complète, on demande au serveur de <b>copier chaque segment terminé</b> ailleurs : c'est l'archivage continu.</p>`),
  say('archive_mode et archive_command', `${cfg(`<span class="cm"># /etc/postgresql/17/main/conf.d/archive.conf</span>
archive_mode = on                     <span class="cm"># redémarrage nécessaire</span>
archive_command = 'test ! -f /mnt/pgsauve/wal/%f && cp %p /mnt/pgsauve/wal/%f'
<span class="cm">#   %p : chemin du segment à archiver   %f : son nom seul</span>`)}
<p>La commande doit renvoyer 0 <b>seulement</b> si le segment est en sécurité. Le <code>test ! -f</code> refuse d'écraser un fichier déjà archivé : deux serveurs qui écriraient dans le même dépôt se détruiraient mutuellement l'histoire. Tant que la commande échoue, PostgreSQL <b>garde</b> les segments et réessaie : <code>pg_wal</code> grossit jusqu'à remplir le disque, et un serveur dont le disque du journal est plein s'arrête.</p>
<p>La supervision regarde <code>pg_stat_archiver</code> : <code>failed_count</code> et <code>last_failed_wal</code> doivent rester figés. <code>archive_timeout</code> force un changement de segment au bout d'un délai, pour borner la perte quand l'activité est faible.</p>`),
  quiz(`Depuis hier soir, <code>pg_stat_archiver</code> montre <code>failed_count</code> qui augmente toutes les minutes, avec « Permission denied » dans le journal. Quel est le risque principal si personne ne réagit ?`,
    [`Les segments non archivés sont supprimés après le checkpoint : l'historique a un trou, mais le serveur continue.`, `pg_wal se remplit, faute de pouvoir recycler les segments, jusqu'à saturer le disque et arrêter le serveur.`, `Les nouvelles transactions sont refusées dès le premier échec, pour ne pas créer de trou dans l'archive.`],
    1, `PostgreSQL ne recycle jamais un segment qui n'a pas été archivé avec succès : il le garde et réessaie. Le trou dans l'archive n'existe donc pas, mais <code>pg_wal</code> grossit indéfiniment, et un disque du journal plein provoque un PANIC et l'arrêt du serveur. Les transactions continuent normalement pendant ce temps : c'est ce qui rend la panne sournoise. D'où l'alerte sur <code>failed_count</code> et sur le remplissage de <code>pg_wal</code>.`),
  game('order', 'Mettre l\'archivage en service', 'Remets les étapes dans l\'ordre sûr.', { items: ['Vérifier le propriétaire et les droits du répertoire d\'archive (postgres, 0700)', 'Écrire archive_mode et archive_command dans conf.d/archive.conf', 'Redémarrer le cluster (archive_mode est un paramètre postmaster)', 'Forcer un changement de segment avec pg_switch_wal()', 'Contrôler pg_stat_archiver : archived_count augmente, failed_count ne bouge plus', 'Prendre une sauvegarde de base et la vérifier'] }),
  say('La sauvegarde de base', `<p>pg_dump copiait des <i>instructions</i>. Une sauvegarde <b>physique</b> copie les <i>fichiers</i> du cluster tels quels : toutes ses bases d'un coup, à restaurer sur la même version majeure.</p>
<p>Une copie des fichiers prise pendant que le serveur tourne n'est pas cohérente : des pages changent pendant la copie. Elle le devient avec le WAL produit entre le début et la fin de la copie. <code>pg_basebackup</code> fait tout cela proprement par le protocole de réplication :</p>
${cfg(`pg_basebackup -D /mnt/pgsauve/base/20261209T1615 -Fp -Xs -P -c fast
<span class="cm">#  -Fp      format plain (copie de PGDATA) ; -Ft pour des archives tar (+ -z pour compresser)</span>
<span class="cm">#  -Xs      WAL de la période transmis en flux : la sauvegarde se suffit à elle-même</span>
<span class="cm">#  -c fast  checkpoint immédiat au lieu d'attendre le prochain</span>
pg_verifybackup /mnt/pgsauve/base/20261209T1615     <span class="cm"># contrôle fichiers et WAL d'après backup_manifest</span>`)}
<p>Il faut un rôle avec <code>REPLICATION</code> et une règle <code>replication</code> dans <code>pg_hba.conf</code> (en local, la ligne <code>local replication all peer</code> de Debian suffit pour <code>postgres</code>). Le fichier <code>backup_label</code> indique où la récupération devra commencer.</p>`),
  quiz(`Pourquoi lancer <code>pg_verifybackup</code> alors que pg_basebackup s'est terminé sans erreur ?`,
    [`Parce qu'il recontrôle chaque fichier et le WAL d'après le manifeste, au moment où tu le lances.`, `Parce qu'il démarre une instance temporaire sur la sauvegarde et exécute une requête de test.`, `Parce qu'il compare la sauvegarde au serveur en marche et signale les tables modifiées depuis.`],
    0, `<code>pg_verifybackup</code> relit les fichiers et compare leurs sommes au <code>backup_manifest</code>, puis vérifie que le WAL nécessaire est présent et analysable : il détecte une copie altérée sur le dépôt ou un fichier manquant. Il ne démarre aucune instance (seule une vraie restauration prouve le démarrage) et ne compare rien au serveur vivant, qui a forcément changé depuis.`),
  game('sort', 'Logique ou physique ?', 'Pour chaque besoin, quelle sauvegarde y répond le plus directement ?', { cats: ['Logique (pg_dump)', 'Physique (pg_basebackup et WAL)'], items: [
    ['Récupérer une seule table supprimée hier soir', 0, 'pg_restore sait extraire un objet d\'une archive custom ; une sauvegarde physique se restaure en bloc, cluster entier.'],
    ['Revenir à l\'état de 14 h 31 précises', 1, 'Seuls les fichiers copiés et le WAL rejoué permettent de s\'arrêter à un instant choisi.'],
    ['Passer la billetterie de PostgreSQL 17 à 18 sur un autre serveur', 0, 'Des instructions SQL se rejouent dans une version plus récente ; les fichiers d\'un cluster 17 ne démarrent pas sous 18.'],
    ['Remettre debout un cluster de 500 Go en moins d\'une heure', 1, 'Copier des fichiers va bien plus vite que recharger chaque ligne et reconstruire chaque index.'],
    ['Lire la définition d\'une table dans un fichier texte', 0, 'pg_dump -Fp produit un script SQL lisible ; une sauvegarde physique est une copie binaire.'],
    ['Perdre au plus quelques minutes de ventes en cas de panne', 1, 'Avec l\'archivage continu du WAL, la perte se compte en minutes ; un pg_dump nocturne laisse jusqu\'à une journée.'],
  ] }),
  say('Au-delà de pg_basebackup', `<p>Pour une base qui grandit, les outils dédiés gèrent ce que les commandes de base laissent à ta charge :</p>
<div class="idgrid"><div><b>pgBackRest</b><span>Sauvegardes complètes, différentielles et incrémentales, parallélisme, compression, chiffrement, dépôt local ou objet (S3), rétention, vérification, restauration à un instant donné en une commande.</span></div><div><b>Barman</b><span>Serveur de sauvegarde centralisé pour plusieurs clusters, réception du WAL en flux, catalogue et rétention.</span></div><div><b>Incrémentale native (17+)</b><span><code>summarize_wal = on</code>, puis <code>pg_basebackup --incremental=…/backup_manifest</code> et <code>pg_combinebackup</code> pour reconstituer une sauvegarde complète.</span></div></div>
<p>Quel que soit l'outil, les règles du chapitre restent : un dépôt hors du serveur, un archivage surveillé, une rétention qui couvre le besoin, et des restaurations régulières.</p>`),
  term('Où en est l\'archivage ?', 'Sur <b>sql-bil01</b>, l\'archivage n\'est pas encore configuré. Regarde ce que dit <code>pg_stat_archiver</code> et quel segment est en cours.', 'db-4', 'sql-bil01', 'Interroge pg_stat_archiver et pg_walfile_name(pg_current_wal_lsn())', L => A.ev(L, 'sql', e => /pg_stat_archiver/i.test(e.q)) && A.ev(L, 'sql', e => /pg_walfile_name/i.test(e.q)), { tip: '<code>sudo -u postgres psql -c "SELECT * FROM pg_stat_archiver"</code> puis <code>sudo -u postgres psql -c "SELECT pg_walfile_name(pg_current_wal_lsn())"</code>.' }),
  mission(4, 'Passe la billetterie en sauvegarde physique continue : WAL archivés et sauvegarde de base vérifiée.'),
  recap('Le WAL est découpé en segments de 16 Mo ; le LSN est une position dans le journal.', 'archive_command doit être sûre (ne jamais écraser, code retour fiable) et surveillée : un archivage en échec remplit pg_wal.', 'pg_basebackup -Xs produit une sauvegarde autonome, à vérifier avec pg_verifybackup ; pgBackRest ou Barman industrialisent le tout.'),
], [
  ['Quelle taille fait un segment de WAL par défaut ?', '16 Mo.'],
  ['Que représentent %p et %f dans archive_command ?', '%p : le chemin du segment à archiver ; %f : son nom seul.'],
  ['Que se passe-t-il quand archive_command échoue ?', 'PostgreSQL garde le segment et réessaie ; pg_wal grossit jusqu\'à saturer le disque si rien n\'est fait.'],
  ['Que vérifie pg_stat_archiver ?', 'Le nombre de segments archivés et en échec, avec le dernier de chaque.'],
  ['Que fait l\'option -Xs de pg_basebackup ?', 'Elle transmet en flux le WAL produit pendant la copie, pour une sauvegarde autonome.'],
  ['Quelle version de PostgreSQL apporte la sauvegarde incrémentale native ?', 'PostgreSQL 17 (pg_basebackup --incremental et pg_combinebackup).'],
]),
// ============================================================================================ 6
ch(6, 'Restaurer à un instant donné', 26,
  'Une sauvegarde de base, des segments de journal, une heure cible : on rejoue l\'histoire et on s\'arrête juste avant l\'erreur.',
  ['Déclencher une restauration avec recovery.signal, restore_command et une cible', 'Comprendre les timelines et l\'action en fin de récupération', 'Réparer une erreur logique sans écraser la production'], [
  say('14 h 32 min 07 s', `<p>Jeudi 10 décembre. Sofiane voulait supprimer quelques billets de test du match 112. Il a tapé :</p>
${cfg(`DELETE FROM vente.billet WHERE match_id = 112;     <span class="ko">-- 18 437 lignes, sans « AND statut = 'test' »</span>`)}
<p>Aucune panne matérielle, aucune alerte : la base a fait exactement ce qu'on lui a demandé. Une réplique aurait reçu le <code>DELETE</code> une seconde plus tard. Une sauvegarde de la nuit perdrait toutes les ventes de la journée. Seule la combinaison <b>sauvegarde de base + WAL archivés</b> permet de revenir à 14 h 32 min 06 s, et seulement à côté de la production.</p>`),
  quiz(`Les ventes continuent pour les autres matchs. Quelle approche choisis-tu ?`,
    [`Restaurer la production elle-même à 14 h 32 : on perd quelques ventes récentes, mais tout redevient cohérent d'un coup.`, `Reconstruire une copie à 14 h 32 sur un autre serveur, puis en extraire les billets du match 112 pour les réinjecter.`, `Demander aux frontaux de renvoyer les billets du match 112 depuis leurs journaux applicatifs.`],
    1, `Restaurer la production effacerait toutes les ventes faites depuis 14 h 32 sur les autres matchs : on remplacerait une erreur par une autre. La bonne pratique pour une erreur logique localisée est la restauration <b>à côté</b>, suivie d'une réparation ciblée. Les journaux applicatifs ne contiennent ni tous les champs ni la garantie d'exhaustivité d'une base.`),
  say('Le mécanisme', `${cfg(`<span class="cm"># 1. répertoire de données = copie de la sauvegarde de base</span>
cp -a /mnt/pgsauve/base/20261210T0215/. /var/lib/postgresql/17/main/
<span class="cm"># 2. paramètres de récupération (conf.d/pitr.conf)</span>
restore_command = 'cp /mnt/pgsauve/wal/%f %p'          <span class="cm"># comment récupérer un segment archivé</span>
recovery_target_time = '2026-12-10 14:32:00+01'        <span class="cm"># où s'arrêter</span>
recovery_target_action = 'promote'                     <span class="cm"># que faire une fois la cible atteinte</span>
archive_mode = off                                     <span class="cm"># la copie n'écrit pas dans le dépôt de production</span>
<span class="cm"># 3. signal de récupération</span>
touch /var/lib/postgresql/17/main/recovery.signal`)}
<p>Au démarrage, PostgreSQL lit <code>backup_label</code>, récupère un à un les segments avec <code>restore_command</code>, rejoue les transactions et s'arrête à la <b>première validation postérieure</b> à la cible : « recovery stopping before commit of transaction 9134221, time 2026-12-10 14:32:07.418+01 ». D'autres cibles existent : <code>recovery_target_xid</code>, <code>recovery_target_lsn</code>, <code>recovery_target_name</code> (point nommé avec <code>pg_create_restore_point()</code>).</p>`),
  game('pick', 'Choisir la cible', 'Pour chaque situation, choisis la bonne heure de recovery_target_time.', { rounds: [
    { p: 'DELETE validé à <b>14:32:07.418</b>. Dernière vente légitime du match 112 à 14:31:52.', o: ['2026-12-10 14:31:00+01', '2026-12-10 14:32:00+01', '2026-12-10 14:33:00+01'], a: 1, w: 'Entre la dernière vente (14:31:52) et le DELETE (14:32:07). 14:31 perdrait la vente de 14:31:52 ; 14:33 inclurait le DELETE.' },
    { p: 'Une migration a vidé une table de référence à <b>09:15:40</b> ; une modification légitime a été validée à 09:15:12.', o: ['2026-12-10 09:15:00+01', '2026-12-10 09:15:30+01', '2026-12-10 09:16:00+01'], a: 1, w: 'La cible doit tomber après 09:15:12 et avant 09:15:40 : 09:15:30.' },
    { p: 'Le serveur affiche « recovery ended before configured recovery target was reached ».', o: ['Il manque des segments après la cible dans le dépôt : forcer pg_switch_wal() sur la production, puis relancer', 'La sauvegarde de base est postérieure à la cible : en choisir une plus ancienne', 'La cible est trop précise : l\'arrondir à la minute supérieure'], a: 0, w: 'Le segment qui contient la cible n\'est pas encore archivé : tant qu\'il est en cours d\'écriture, il n\'est pas dans le dépôt. pg_switch_wal() le termine et le fait archiver.' },
  ] }),
  say('Timelines et fin de récupération', `<p>Une fois la cible atteinte, l'action choisie s'applique :</p>
<div class="idgrid"><div><b>pause</b><span>Par défaut. Le serveur reste en lecture seule pour que tu vérifies les données ; <code>SELECT pg_wal_replay_resume();</code> termine la récupération.</span></div><div><b>promote</b><span>Le serveur s'ouvre en écriture immédiatement.</span></div><div><b>shutdown</b><span>Le serveur s'arrête, utile pour enchaîner sur autre chose.</span></div></div>
<p>À la promotion, PostgreSQL ouvre une nouvelle <b>timeline</b> (1 → 2) : son histoire diverge désormais de la production. Ses segments s'appellent <code>00000002…</code> et un fichier <code>00000002.history</code> décrit la bifurcation. Si cette copie archivait dans le même dépôt que la production, les deux histoires s'y mélangeraient : d'où <code>archive_mode = off</code> sur une copie de travail.</p>`),
  say('\\copy : faire sortir et rentrer des lignes', `<p>Pour déplacer quelques milliers de lignes d'un serveur à l'autre, psql a la méta-commande <code>\\copy</code> : elle écrit le résultat d'un <code>SELECT</code> dans un fichier CSV <b>du côté de ton terminal</b>, ou relit un tel fichier pour l'ajouter à une table.</p>
${cfg(`\\copy (SELECT * FROM vente.billet WHERE match_id = 112) TO '/tmp/billets-112.csv' WITH (FORMAT csv, HEADER)
\\copy vente.billet FROM '/tmp/billets-112.csv' WITH (FORMAT csv, HEADER)`)}
<p>HEADER écrit (ou saute) la ligne des noms de colonnes. Le fichier contient des données de clients : on le supprime dès l'import vérifié.</p>`),
  term('Un export ciblé', 'Sur <b>sql-bil01</b>, exporte en CSV les billets déjà vendus pour la finale (match 114) dans <code>/tmp</code>, regarde le début du fichier, puis supprime-le.', 'db-5', 'sql-bil01', 'Exporte avec \\copy, lis le fichier avec head, puis supprime-le', L => A.ev(L, 'copyout', e => e.rel === 'vente.billet' && e.match === 114) && ran(L, /^(sudo\s+)?rm\b.*billets-114\.csv/), { tip: `En tant que postgres (<code>sudo -iu postgres</code>) : <code>psql -d billetterie -c "\\copy (SELECT * FROM vente.billet WHERE match_id = 114) TO '/tmp/billets-114.csv' WITH (FORMAT csv, HEADER)"</code>, puis <code>head -3 /tmp/billets-114.csv</code> et <code>rm /tmp/billets-114.csv</code>.` }),
  quiz(`Ta copie sur sql-bil02 a démarré, promue, et contient bien les 18 437 billets. Comment les remets-tu dans la production ?`,
    [`En arrêtant sql-bil01 pour remplacer son répertoire de données par celui de la copie de sql-bil02.`, `En faisant de sql-bil01 une réplique de sql-bil02 avec pg_basebackup, pendant la nuit suivante.`, `En exportant les lignes du match 112 avec \\copy depuis la copie, puis en les important avec \\copy dans sql-bil01.`],
    2, `On répare ce qui manque, et seulement ça : un export ciblé (<code>\\copy (SELECT * FROM vente.billet WHERE match_id = 112) TO …</code>) puis un import dans la table de production. Remplacer les fichiers ou reconstruire sql-bil01 depuis la copie écraserait toutes les ventes faites depuis 14 h 32 sur les autres matchs. Le fichier exporté contient des données clients : il se supprime dès l'import vérifié.`),
  say('La mesure qui compte', `<p>Note les heures : sauvegarde de base de 2 h 15, segments rejoués jusqu'à 14 h 32, copie prête en douze minutes, réinjection terminée à 15 h 40. C'est ton <b>RTO réel</b> pour une erreur logique, avec cette taille de base. Karim pourra l'écrire dans le plan de reprise sans l'inventer.</p>
<div class="tip">Plus la sauvegarde de base est ancienne, plus il y a de WAL à rejouer et plus la restauration est longue. C'est un argument pour une sauvegarde de base quotidienne, ou incrémentale.</div>`),
  term('Retrouver l\'heure de l\'erreur', 'Sur <b>sql-bil01</b>, le serveur journalise les modifications (<code>log_statement = mod</code>). Trouve l\'heure exacte du <code>DELETE</code>.', 'db-5', 'sql-bil01', 'Cherche DELETE dans /var/log/postgresql/postgresql-17-main.log', L => ran(L, /grep.*DELETE.*postgresql-17-main\.log|postgresql-17-main\.log.*\|\s*grep.*DELETE/i), { tip: '<code>grep DELETE /var/log/postgresql/postgresql-17-main.log</code> : quentin est dans le groupe adm, il peut lire ce journal.' }),
  mission(5, 'Les billets du match 112 ont été supprimés à 14 h 32. Récupère-les sans toucher aux autres ventes.'),
  recap('Restauration à un instant donné : sauvegarde de base + restore_command + recovery_target_time + recovery.signal.', 'La récupération s\'arrête avant la première validation postérieure à la cible ; promote ouvre une nouvelle timeline.', 'Une erreur logique se répare à côté de la production, par extraction ciblée, en mesurant le RTO réel.'),
], [
  ['Quel fichier déclenche une restauration à un instant donné ?', 'recovery.signal dans le répertoire de données (avec restore_command et une cible).'],
  ['Que fait restore_command ?', 'Elle récupère un segment archivé (%f) vers le chemin demandé (%p).'],
  ['Où s\'arrête une récupération avec recovery_target_time ?', 'Juste avant la première transaction validée après l\'heure cible (par défaut).'],
  ['Quelle est l\'action par défaut en fin de récupération ?', 'pause : lecture seule, pg_wal_replay_resume() pour terminer.'],
  ['Pourquoi une timeline change-t-elle à la promotion ?', 'L\'histoire du serveur diverge de celle d\'origine : PostgreSQL ouvre une nouvelle timeline.'],
  ['Pourquoi archive_mode = off sur une copie restaurée ?', 'Pour qu\'elle n\'écrive pas ses propres segments dans le dépôt de la production.'],
]),
// ============================================================================================ 7
ch(7, 'SQL Server pour l\'admin', 24,
  'Même métier, autre vocabulaire : instance, connexions et utilisateurs, comptes de service, réglages et licences.',
  ['Installer et régler une instance SQL Server comme il faut', 'Distinguer connexions, utilisateurs, rôles serveur et rôles de base', 'Résumer le modèle de licences de SQL Server'], [
  say('Une instance bien installée', `<p>SRV-ERP01 a été installé « suivant, suivant, terminer ». Voici ce qu'on aurait dû régler, et qu'on rattrape :</p>
<div class="idgrid"><div><b>Comptes de service</b><span>Un compte de service géré de groupe (gMSA, <code>AURORA\\gmsa-sql$</code> : un compte Active Directory dont Windows change lui-même le mot de passe) par service, sans droit d'administration Windows. Jamais un compte de domaine nominatif.</span></div><div><b>Volumes séparés</b><span>Données (<code>D:</code>), journaux (<code>L:</code>), tempdb (<code>T:</code>), sauvegardes ailleurs. Taille d'unité d'allocation de 64 Ko.</span></div><div><b>Initialisation instantanée</b><span>Le droit « Effectuer les tâches de maintenance de volume » au compte du moteur : les fichiers de données grandissent sans être remplis de zéros.</span></div><div><b>Mémoire</b><span><code>max server memory</code> : laisser au système 10 à 20 %. Par défaut, l'instance prend tout.</span></div><div><b>Parallélisme</b><span><code>cost threshold for parallelism</code> relevé (50 est courant), <code>MAXDOP</code> proposé par l'installation selon les cœurs.</span></div><div><b>Sauvegardes</b><span><code>backup checksum default</code> et <code>backup compression default</code> à 1.</span></div></div>`),
  say('sp_configure et sqlcmd', `${cfg(`sqlcmd -S SRV-ERP01 -E                       <span class="cm"># authentification Windows, session interactive</span>
1> EXEC sp_configure 'show advanced options', 1;
2> RECONFIGURE;
3> EXEC sp_configure 'max server memory (MB)', 26624;   <span class="cm"># 26 Go sur 32</span>
4> EXEC sp_configure 'backup checksum default', 1;
5> RECONFIGURE;
6> GO                                         <span class="cm"># GO envoie le lot ; EXIT quitte</span>`)}
<p><code>sp_configure</code> change la valeur configurée ; <code>RECONFIGURE</code> l'installe. Les options avancées (mémoire, parallélisme) ne sont visibles qu'après <code>show advanced options</code>. Côté PowerShell, deux modules : <b>SqlServer</b> (Microsoft, <code>Invoke-Sqlcmd</code>, <code>Backup-SqlDatabase</code>) et <b>dbatools</b> (communauté, plus de 600 commandes : <code>Get-DbaDatabase</code>, <code>Set-DbaMaxMemory</code>, <code>Restore-DbaDatabase</code>…).</p>`),
  quiz(`Tu exécutes <code>EXEC sp_configure 'max server memory (MB)', 26624;</code> sur SRV-ERP01 et obtiens l'erreur 15123 « does not exist, or it may be an advanced option ». Que fais-tu ?`,
    [`Tu redémarres le service MSSQLSERVER, car l'option ne devient visible qu'après un redémarrage.`, `Tu actives d'abord show advanced options suivi de RECONFIGURE, puis tu relances la commande.`, `Tu utilises ALTER SERVER CONFIGURATION, car sp_configure est obsolète depuis SQL Server 2019.`],
    1, `<code>max server memory</code> est une option avancée : elle n'est visible qu'une fois <code>show advanced options</code> à 1 et installé par <code>RECONFIGURE</code>. Aucun redémarrage n'est nécessaire, ni pour l'affichage ni pour la mémoire, qui s'ajuste dynamiquement. <code>sp_configure</code> reste l'outil standard ; <code>ALTER SERVER CONFIGURATION</code> sert à d'autres réglages (affinité processeur, contexte de cluster…).`),
  say('Connexions, utilisateurs, rôles', `<div class="duo"><div><h4>Au niveau de l'instance</h4><p>Une <b>connexion</b> (login) authentifie : compte Windows (<code>AURORA\\svc-erp</code>), groupe Windows (<code>AURORA\\GG-ERP-Lecture</code>) ou connexion SQL avec mot de passe. Rôles serveur : <code>sysadmin</code> (tout), <code>securityadmin</code>, <code>dbcreator</code>… Désactive <code>sa</code> (<code>ALTER LOGIN sa DISABLE;</code>) : c'est le premier compte attaqué.</p></div><div><h4>Dans chaque base</h4><p>Un <b>utilisateur</b> est relié à une connexion (<code>CREATE USER [AURORA\\svc-erp] FOR LOGIN [AURORA\\svc-erp];</code>) et reçoit des rôles de base : <code>db_datareader</code>, <code>db_datawriter</code>, <code>db_owner</code>… ou des droits précis (<code>GRANT EXECUTE ON SCHEMA::dbo TO …</code>).</p></div></div>
${cfg(`USE [ERP_AURORA];                                           <span class="cm">-- se placer dans la base</span>
CREATE USER [AURORA\\svc-erp] FOR LOGIN [AURORA\\svc-erp];
ALTER ROLE [db_datareader] ADD MEMBER [AURORA\\svc-erp];     <span class="cm">-- rôle de base</span>
ALTER SERVER ROLE [sysadmin] DROP MEMBER [AURORA\\svc-erp];  <span class="cm">-- rôle serveur</span>
SELECT IS_SRVROLEMEMBER('sysadmin', 'AURORA\\svc-erp');      <span class="cm">-- 1 : membre, 0 : non</span>`)}
<p>Un membre de <code>sysadmin</code> est <code>dbo</code> partout : il n'a besoin d'aucun utilisateur. C'est pour cela que retirer <code>sysadmin</code> à une application sans lui créer d'utilisateur dans sa base la casse immédiatement.</p>`),
  game('sort', 'Instance ou base ?', 'Range chaque élément au niveau où il se définit.', { cats: ['Instance (serveur)', 'Base de données'], items: [['La connexion AURORA\\svc-erp', 0, 'CREATE LOGIN : niveau instance.'], ['Le rôle sysadmin', 0, 'Rôle serveur.'], ['L\'utilisateur [AURORA\\svc-erp] de ERP_AURORA', 1, 'CREATE USER : dans la base.'], ['Le rôle db_datawriter', 1, 'Rôle de base.'], ['max server memory (MB)', 0, 'sp_configure règle l\'instance.'], ['Le modèle de récupération FULL', 1, 'Propriété de chaque base (ALTER DATABASE).'], ['Le compte de service du moteur', 0, 'Le service Windows de l\'instance.']] }),
  say('Licences, en résumé', `<p>Le sujet coûte cher quand on se trompe. Les principes en 2026 :</p>
<ul><li><b>Par cœur</b> : packs de 2 cœurs, minimum 4 cœurs par processeur physique ou par machine virtuelle. Enterprise se licencie par cœur ; Standard aussi, ou en <b>serveur + CAL</b> (une licence par serveur et une CAL par utilisateur ou appareil).</li><li><b>Developer</b> : gratuite, fonctionnellement complète, interdite en production. <b>Express</b> : gratuite, limitée (taille de base, mémoire, cœurs).</li><li><b>Standard</b> est plafonnée en cœurs et en mémoire du cache ; SQL Server 2025 a relevé ces plafonds (32 cœurs, 256 Go) et retiré l'édition Web.</li><li><b>Secours passifs</b> : avec la Software Assurance (le contrat de maintenance annuel de Microsoft), une réplique passive pour la haute disponibilité et une pour le PRA n'ont pas à être licenciées. Une réplique qu'on <b>lit</b> (rapports, sauvegardes) doit l'être.</li></ul>
<div class="tip">Sur Standard, les groupes de disponibilité sont « de base » : deux répliques, une base par groupe, pas de lecture sur le secondaire. C'est le cas de <code>AG-ERP</code>.</div>`),
  game('pick', 'Cas de licence', 'Choisis la bonne réponse pour chaque situation d\'Aurora.', { rounds: [
    { p: 'SRV-ERP02 ne sert que de secondaire passif dans AG-ERP. Aurora a la Software Assurance.', o: ['Il doit être licencié comme SRV-ERP01', 'Il est couvert par le droit de secours passif', 'Il faut une licence Developer'], a: 1, w: 'Avec la Software Assurance, un secours passif (ni lecture, ni sauvegarde dessus) est couvert.' },
    { p: 'Thomas voudrait lancer ses rapports sur le secondaire pour soulager la production.', o: ['Possible sur AG-ERP en l\'état, sans coût', 'Impossible sur un groupe de base (Standard) ; il faudrait Enterprise et licencier le secondaire', 'Possible en passant le secondaire en Developer'], a: 1, w: 'Les groupes de base de Standard n\'autorisent pas la lecture sur le secondaire ; et un secondaire lu doit être licencié.' },
    { p: 'La recette sql-rec01 restaure chaque mois une copie de l\'ERP pour tester les sauvegardes.', o: ['Une édition Developer convient : ce n\'est pas de la production', 'Il faut une licence Standard complète', 'Les sauvegardes ne peuvent pas être restaurées hors production'], a: 0, w: 'Les tests, la recette et le développement relèvent de Developer, à condition qu\'aucun utilisateur ne s\'en serve pour travailler.' },
  ] }),
  term('Qui est sysadmin ?', 'Sur <b>SRV-ERP01</b>, ouvre sqlcmd et demande à l\'instance si la connexion <code>AURORA\\svc-erp</code> de l\'ERP est membre du rôle serveur <code>sysadmin</code>.', 'db-6', 'SRV-ERP01', 'Interroge IS_SRVROLEMEMBER dans sqlcmd', L => A.ev(L, 'tsql', e => /IS_SRVROLEMEMBER/i.test(e.q)), { tip: `<code>sqlcmd -S SRV-ERP01 -E</code>, puis <code>SELECT IS_SRVROLEMEMBER('sysadmin', 'AURORA\\svc-erp');</code> et <code>GO</code>. Un 1 confirme le constat de l'audit.` }),
  quiz(`Pour l'audit, Karim veut savoir si le compte <code>AURORA\\svc-erp</code> de l'application est administrateur. Quelle requête lui répond pour SRV-ERP01 ?`,
    [`SELECT IS_SRVROLEMEMBER('sysadmin', 'AURORA\\svc-erp');`, `SELECT IS_MEMBER('db_owner') FROM ERP_AURORA.sys.database_principals;`, `SELECT name, is_disabled FROM sys.sql_logins WHERE name = 'AURORA\\svc-erp';`],
    0, `<code>IS_SRVROLEMEMBER('sysadmin', '<login>')</code> renvoie 1 si la connexion est membre du rôle serveur sysadmin (directement ou par un groupe Windows). <code>IS_MEMBER</code> teste la session courante dans la base courante, pas un tiers. <code>sys.sql_logins</code> ne contient que les connexions SQL (avec mot de passe) : un compte Windows n'y figure jamais.`),
  term('Le réglage mémoire de SRV-ERP01', 'Sur <b>SRV-ERP01</b>, ouvre sqlcmd et affiche la valeur de <code>max server memory (MB)</code> (option avancée).', 'db-6', 'SRV-ERP01', 'Affiche max server memory avec sp_configure', L => ran(L, /sp_configure\s+N?'max server memory|Get-DbaMaxMemory/i), { tip: '<code>sqlcmd -S SRV-ERP01 -E</code>, puis <code>EXEC sp_configure \'show advanced options\', 1;</code>, <code>RECONFIGURE;</code>, <code>EXEC sp_configure \'max server memory (MB)\';</code> et <code>GO</code>. Ou : <code>Get-DbaMaxMemory -SqlInstance SRV-ERP01</code>.' }),
  recap('Comptes de service gMSA, volumes séparés, max server memory, sommes de contrôle et compression des sauvegardes par défaut.', 'Connexion (instance) ≠ utilisateur (base) ; sysadmin est dbo partout, d\'où la nécessité de créer l\'utilisateur avant de retirer le rôle.', 'Licences par cœur (packs de 2, minimum 4) ou serveur + CAL pour Standard ; secours passif couvert avec la Software Assurance, secondaire lu à licencier.'),
], [
  ['Quel type de compte utiliser pour le service SQL Server ?', 'Un compte de service géré de groupe (gMSA), sans droit d\'administration Windows.'],
  ['Pourquoi fixer max server memory ?', 'Par défaut l\'instance prend toute la mémoire et peut étouffer le système.'],
  ['Quelle différence entre une connexion et un utilisateur SQL Server ?', 'La connexion authentifie au niveau de l\'instance ; l\'utilisateur donne l\'accès dans une base.'],
  ['Comment savoir si une connexion est sysadmin ?', 'SELECT IS_SRVROLEMEMBER(\'sysadmin\', \'<connexion>\');'],
  ['Comment SQL Server se licencie-t-il par cœur ?', 'Par packs de 2 cœurs, avec un minimum de 4 cœurs par processeur physique ou par VM.'],
  ['Qu\'est-ce qu\'un groupe de disponibilité de base ?', 'Celui de l\'édition Standard : 2 répliques, une base par groupe, pas de lecture sur le secondaire.'],
]),
// ============================================================================================ 8
ch(8, 'Sauvegarde et restauration SQL Server', 28,
  'Modèle de récupération, chaîne du journal, NORECOVERY et STOPAT : la mécanique qui permet de revenir à la minute près.',
  ['Choisir le modèle de récupération et comprendre la chaîne du journal', 'Combiner sauvegardes complètes, différentielles et du journal', 'Restaurer avec MOVE, NORECOVERY, STOPAT, et vérifier ce qu\'on garde'], [
  say('Trois modèles de récupération', `<div class="idgrid"><div><b>SIMPLE</b><span>Le journal est tronqué à chaque checkpoint. Pas de sauvegarde du journal : on revient seulement à la dernière complète ou différentielle.</span></div><div><b>FULL</b><span>Le journal est gardé jusqu'à sa sauvegarde (<code>BACKUP LOG</code>). Restauration possible à n'importe quel instant couvert par la chaîne.</span></div><div><b>BULK_LOGGED</b><span>Comme FULL, mais les chargements massifs sont peu journalisés : impossible de s'arrêter au milieu d'une sauvegarde du journal qui en contient.</span></div></div>
<p>En FULL, <b>la sauvegarde du journal n'est pas une option</b> : tant qu'elle n'a pas lieu, le journal ne peut pas être réutilisé et grossit (<code>log_reuse_wait_desc = LOG_BACKUP</code>). Et après un passage de SIMPLE à FULL, la chaîne ne commence qu'à la première sauvegarde complète : avant, <code>BACKUP LOG</code> échoue (erreur 4214).</p>`),
  say('La chaîne', `${cfg(`dim. 01:00  FULL   ────────────────────────────────────────────────────────┐
lun. 01:00  DIFF   (tout ce qui a changé depuis la FULL)                     │
mar. 01:00  DIFF   (idem, plus gros)  ◄── base de la restauration de mardi ──┘
mar. 02:00  LOG    (journal depuis le LOG précédent)
  …          LOG    toutes les heures
mar. 11:00  LOG    contient 10:47 ──► STOPAT`)}
<p>Une <b>différentielle</b> contient les extents (blocs de 64 Ko) modifiés depuis la dernière <b>complète</b> (pas depuis la différentielle précédente) : on ne restaure que la plus récente. Une sauvegarde du <b>journal</b> contient le journal depuis la précédente : on les restaure <b>toutes</b>, dans l'ordre, sans trou. Une complète prise avec <code>COPY_ONLY</code> ne devient pas la base des différentielles ; une sauvegarde du journal <code>COPY_ONLY</code> ne le tronque pas.</p>`),
  quiz(`Il est 11 h 05 mardi. Pour revenir à 10 h 46, quelles sauvegardes restaures-tu, au minimum ?`,
    [`La complète de dimanche, puis toutes les sauvegardes du journal depuis dimanche 02:00 jusqu'à 11:00.`, `La complète de dimanche, la différentielle de lundi, celle de mardi, puis les journaux de 02:00 à 11:00.`, `La complète de dimanche, la différentielle de mardi 01:00, puis les journaux de 02:00 à 11:00 (STOPAT sur le dernier).`],
    2, `La différentielle de mardi contient tout ce qui a changé depuis la complète de dimanche : elle remplace celle de lundi et tous les journaux d'avant 01:00. Il reste les journaux de 02:00 à 11:00, le dernier avec STOPAT. Rejouer tous les journaux depuis dimanche fonctionne aussi, mais en plus de 50 étapes. Empiler les deux différentielles est inutile : on ne restaure que la plus récente.`),
  game('dbchain', 'Construire la chaîne', 'Pour chaque demande, sélectionne dans l\'ordre les sauvegardes à restaurer, ni plus ni moins.', { rounds: [
    { target: 'mardi 15 déc. 10:46', items: [['F', 'dim. 13 01:00', 'FULL'], ['D', 'lun. 14 01:00', 'DIFF'], ['D', 'mar. 15 01:00', 'DIFF'], ['L', 'mar. 15 02:00 … 10:00', 'LOG ×9'], ['L', 'mar. 15 11:00', 'LOG + STOPAT'], ['L', 'lun. 14 23:00', 'LOG']], want: [0, 2, 3, 4], w: 'Complète, dernière différentielle avant la cible, puis tous les journaux suivants jusqu\'à celui qui contient la cible.' },
    { target: 'lundi 14 déc. 18:30', items: [['F', 'dim. 13 01:00', 'FULL'], ['D', 'lun. 14 01:00', 'DIFF'], ['D', 'mar. 15 01:00', 'DIFF'], ['L', 'lun. 14 02:00 … 18:00', 'LOG ×17'], ['L', 'lun. 14 19:00', 'LOG + STOPAT']], want: [0, 1, 3, 4], w: 'La différentielle de mardi est postérieure à la cible : elle ne sert pas. On part de celle de lundi.' },
    { target: 'mardi 15 déc. 10:46 (la DIFF de mardi est illisible)', items: [['F', 'dim. 13 01:00', 'FULL'], ['D', 'lun. 14 01:00', 'DIFF'], ['D', 'mar. 15 01:00', 'DIFF (illisible)'], ['L', 'lun. 14 02:00 … mar. 15 10:00', 'LOG ×33'], ['L', 'mar. 15 11:00', 'LOG + STOPAT']], want: [0, 1, 3, 4], w: 'Une différentielle perdue n\'est pas grave tant que la chaîne du journal est intacte : on repart de la précédente et on rejoue plus de journaux. Un journal perdu, lui, coupe la chaîne.' },
  ] }),
  say('BACKUP : les bonnes options', `${cfg(`BACKUP DATABASE [ERP_AURORA] TO DISK = N'\\\\SRV-BACKUP01\\SQL$\\…\\ERP_AURORA_FULL_….bak'
  WITH CHECKSUM, COMPRESSION, STATS = 10;          <span class="cm"># sommes de contrôle vérifiées à la lecture des pages</span>
BACKUP LOG [ERP_AURORA] TO DISK = N'…\\ERP_AURORA_LOG_….trn' WITH CHECKSUM, COMPRESSION;
RESTORE VERIFYONLY FROM DISK = N'…' WITH CHECKSUM;  <span class="cm"># relit la sauvegarde et ses sommes</span>
SELECT database_name, type, backup_finish_date FROM msdb.dbo.backupset ORDER BY backup_finish_date DESC;`)}
<p><code>RESTORE VERIFYONLY</code> prouve que le fichier est lisible et que les pages sauvegardées n'ont pas de somme fausse. Il ne prouve pas que la base démarre ni que ses structures sont saines : seule une restauration suivie de <code>DBCC CHECKDB</code> le fait. Chez Aurora, les tâches de l'Agent SQL viennent de la <b>Maintenance Solution d'Ola Hallengren</b> (<code>DatabaseBackup</code>, <code>DatabaseIntegrityCheck</code>, <code>IndexOptimize</code>), un standard de fait.</p>`),
  say('RESTORE, étape par étape', `${cfg(`RESTORE DATABASE [ERP_AURORA_RESTO] FROM DISK = N'…FULL_20261213_010000.bak'
  WITH NORECOVERY,
  MOVE N'ERP_AURORA'     TO N'D:\\Restore\\ERP_AURORA_RESTO.mdf',       <span class="cm"># sinon : fichiers de la production</span>
  MOVE N'ERP_AURORA_log' TO N'D:\\Restore\\ERP_AURORA_RESTO_log.ldf';
RESTORE DATABASE [ERP_AURORA_RESTO] FROM DISK = N'…DIFF_20261215_010000.bak' WITH NORECOVERY;
RESTORE LOG [ERP_AURORA_RESTO] FROM DISK = N'…LOG_20261215_020000.trn' WITH NORECOVERY;
…
RESTORE LOG [ERP_AURORA_RESTO] FROM DISK = N'…LOG_20261215_110000.trn'
  WITH STOPAT = N'2026-12-15T10:47:00', RECOVERY;      <span class="cm"># s'arrête à 10:47:00, ouvre la base</span>`)}
<p><code>NORECOVERY</code> laisse la base en état <i>RESTORING</i>, prête à recevoir la suite. <code>RECOVERY</code>, <b>valeur par défaut</b>, annule les transactions inachevées et ouvre la base : plus rien ne peut s'enchaîner ensuite. Oublier <code>NORECOVERY</code> au milieu de la chaîne oblige à tout recommencer. <code>RESTORE FILELISTONLY</code> donne les noms logiques pour les <code>MOVE</code>.</p>
<p>Avec dbatools, toute la chaîne se construit seule depuis le dossier des sauvegardes : <code>Restore-DbaDatabase -SqlInstance SRV-ERP01 -Path … -DatabaseName ERP_AURORA_RESTO -RestoreTime '2026-12-15 10:47:00' -DestinationDataDirectory D:\\Restore -ReplaceDbNameInFile</code>.</p>`),
  quiz(`Tu as restauré la complète et la différentielle en NORECOVERY, puis le journal de 02:00 <b>sans option</b>. Le journal de 03:00 renvoie « The log or differential backup cannot be restored because no files are ready to rollforward ». Pourquoi ?`,
    [`Le journal de 02:00 a été restauré avec RECOVERY par défaut : la base est ouverte, la chaîne ne peut plus continuer.`, `Le journal de 03:00 est corrompu : il faut le vérifier avec RESTORE VERIFYONLY avant de continuer.`, `Il manque la sauvegarde du journal de 01:00, prise en même temps que la différentielle.`],
    0, `Sans option, RESTORE applique <code>WITH RECOVERY</code> : la base est récupérée et ouverte, et plus aucune sauvegarde ne peut s'y appliquer (erreur 3117). Il faut recommencer depuis la complète. Une sauvegarde corrompue donnerait une autre erreur, sur la lecture du support ; et à 01:00 c'est la différentielle qui a été prise, pas un journal : la chaîne n'a pas de trou.`),
  say('Sauvegarde de la fin du journal', `<p>Si la base de production est endommagée mais que le volume du journal est intact, la première commande, avant toute restauration, est la sauvegarde de la <b>fin du journal</b> :</p>
${cfg(`BACKUP LOG [ERP_AURORA] TO DISK = N'…\\ERP_AURORA_TAIL.trn' WITH NORECOVERY;      <span class="cm"># base intacte</span>
BACKUP LOG [ERP_AURORA] TO DISK = N'…\\ERP_AURORA_TAIL.trn' WITH NO_TRUNCATE;     <span class="cm"># fichiers de données perdus</span>`)}
<p>Elle capture les transactions écrites depuis la dernière sauvegarde du journal : sans elle, on perd jusqu'à une heure de travail. C'est aussi pour cela que <code>RESTORE … WITH REPLACE</code> sur une base existante mérite une pause : il saute ce contrôle (erreur 3159 sinon).</p>`),
  term('L\'inventaire des sauvegardes', 'Sur <b>SRV-ERP01</b>, affiche l\'historique des sauvegardes d\'ERP_AURORA qui permettrait une restauration à l\'instant présent.', 'db-6', 'SRV-ERP01', 'Utilise Get-DbaDbBackupHistory -Last ou interroge msdb.dbo.backupset', L => A.ev(L, 'bkhist') || A.ev(L, 'tsql', e => /backupset/i.test(e.q)), { tip: '<code>Get-DbaDbBackupHistory -SqlInstance SRV-ERP01 -Database ERP_AURORA -Last</code>' }),
  mission(6, 'Les maillots sont vendus à 0 € depuis 10 h 47. Rejoue la chaîne jusqu\'à la minute près et répare les prix.'),
  recap('FULL impose des sauvegardes du journal régulières ; la chaîne commence à la première complète après le passage en FULL.', 'Restauration : complète et dernière différentielle en NORECOVERY, journaux dans l\'ordre, STOPAT et RECOVERY sur le dernier ; MOVE pour ne pas écraser la production.', 'VERIFYONLY prouve la lisibilité ; restauration et DBCC CHECKDB prouvent l\'utilisabilité.'),
], [
  ['Que permet le modèle de récupération FULL ?', 'La restauration à n\'importe quel instant couvert par la chaîne des sauvegardes du journal.'],
  ['Que contient une sauvegarde différentielle ?', 'Les extents modifiés depuis la dernière sauvegarde complète (non COPY_ONLY).'],
  ['Quelle est l\'option par défaut de RESTORE ?', 'WITH RECOVERY : la base est ouverte et la chaîne ne peut plus continuer.'],
  ['À quoi sert MOVE dans RESTORE DATABASE ?', 'À placer les fichiers restaurés ailleurs que les chemins d\'origine (sinon conflit avec la base existante).'],
  ['Quelle sauvegarde faire en premier quand la base de production est endommagée ?', 'La sauvegarde de la fin du journal (BACKUP LOG … WITH NORECOVERY ou NO_TRUNCATE).'],
  ['Que ne prouve pas RESTORE VERIFYONLY ?', 'Que la base démarre et que ses structures sont saines : il faut restaurer et lancer DBCC CHECKDB.'],
]),
// ============================================================================================ 9
ch(9, 'Haute disponibilité', 28,
  'Une réplique à jour en continu, une bascule maîtrisée, et la règle d\'or : la haute disponibilité ne remplace pas la sauvegarde.',
  ['Mettre en place une réplication en flux PostgreSQL avec un slot', 'Surveiller le retard et basculer sans double primaire', 'Situer Patroni et les groupes de disponibilité Always On'], [
  say('La réplication en flux', `<p>Une réplique PostgreSQL est un serveur en récupération permanente : au lieu de lire des segments archivés, son processus <b>walreceiver</b> reçoit le WAL en continu d'un <b>walsender</b> du primaire et le rejoue. Elle accepte les lectures (<code>hot_standby = on</code>) et refuse les écritures.</p>
${cfg(`<span class="cm"># primaire</span>
CREATE ROLE replicator WITH LOGIN REPLICATION;  \\password replicator
SELECT pg_create_physical_replication_slot('sql_bil02');
hostssl replication replicator 10.60.10.21/32 scram-sha-256      <span class="cm"># pg_hba.conf</span>
<span class="cm"># réplique (répertoire de données vide)</span>
pg_basebackup -h 10.20.10.21 -U replicator -D /var/lib/postgresql/17/main -X stream -S sql_bil02 -R -P
<span class="cm">#  -R : écrit standby.signal et primary_conninfo dans postgresql.auto.conf</span>`)}
<p>Le mot de passe ne va pas dans <code>primary_conninfo</code> mais dans <code>~postgres/.pgpass</code> (<code>hôte:port:replication:replicator:secret</code>), en <b>0600</b> : avec d'autres droits, libpq ignore le fichier.</p>`),
  say('Le slot : utile et dangereux', `<p>Sans slot, le primaire recycle les segments à son rythme : une réplique arrêtée trop longtemps revient et ne trouve plus le WAL dont elle a besoin (« requested WAL segment … has already been removed »). Avec un slot, le primaire <b>garde</b> tout ce que la réplique n'a pas reçu.</p>
<p>Le revers : un slot dont la réplique a disparu retient le WAL <b>indéfiniment</b>, jusqu'à remplir le disque du primaire. Deux garde-fous :</p>
${cfg(`max_slot_wal_keep_size = '20GB'      <span class="cm"># au-delà, le slot est invalidé (wal_status = lost)</span>
idle_replication_slot_timeout = '2d'   <span class="cm"># PostgreSQL 18 : invalide un slot inactif trop longtemps</span>
SELECT slot_name, active, wal_status, pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)) FROM pg_replication_slots;`)}`),
  quiz(`La réplique sql-bil02 est arrêtée depuis trois jours pour une maintenance chez Ondalis. Son slot existe toujours, sans <code>max_slot_wal_keep_size</code>. Que surveilles-tu en priorité sur sql-bil01 ?`,
    [`Le retard de réplication dans pg_stat_replication, pour savoir quand la réplique aura rattrapé.`, `L'espace occupé par pg_wal, que le slot empêche de recycler depuis trois jours.`, `Le nombre de connexions, car le walsender inactif en consomme une en permanence.`],
    1, `Le slot inactif retient tout le WAL produit depuis l'arrêt de la réplique : <code>pg_wal</code> grossit sans limite, et un disque plein arrête le primaire. pg_stat_replication n'affiche rien pour une réplique déconnectée : il n'y a plus de walsender, donc plus de connexion consommée. La réponse : surveiller <code>pg_replication_slots</code> et poser <code>max_slot_wal_keep_size</code>.`),
  say('Surveiller et basculer', `${cfg(`<span class="cm"># sur le primaire</span>
SELECT client_addr, application_name, state, sync_state, replay_lag FROM pg_stat_replication;
<span class="cm"># sur la réplique</span>
SELECT pg_is_in_recovery(), now() - pg_last_xact_replay_timestamp() AS retard;
<span class="cm"># bascule (la réplique devient primaire)</span>
SELECT pg_promote();            <span class="cm"># ou pg_ctlcluster 17 main promote</span>`)}
<p>Avant de promouvoir, il faut être certain que l'ancien primaire <b>n'écrit plus</b> : arrêté, isolé du réseau ou coupé par le prestataire. Deux primaires qui acceptent des ventes en même temps, c'est le <b>split-brain</b> : des données divergentes qu'aucun outil ne fusionne. Après la crise, l'ancien primaire se réintègre comme réplique avec <code>pg_rewind</code> (qui exige les sommes de contrôle ou <code>wal_log_hints</code>), ou se reconstruit avec <code>pg_basebackup</code>.</p>
<p>La réplication est <b>asynchrone</b> par défaut : une bascule brutale peut perdre les dernières transactions. <code>synchronous_standby_names</code> la rend synchrone, au prix de la latence de chaque COMMIT (ici, celle du lien vers Saint-Denis).</p>`),
  game('exchange', 'Une bascule planifiée', 'Suis les étapes d\'une bascule propre de sql-bil01 vers sql-bil02.', { names: ['sql-bil01 (primaire)', 'sql-bil02 (réplique)'], steps: [
    { from: 0, label: 'Gel des écritures', detail: 'Les frontaux sont mis en maintenance', text: 'Plus aucune nouvelle vente : on fige la cible.' },
    { from: 0, label: 'Arrêt propre', detail: 'systemctl stop postgresql@17-main', text: 'À l\'arrêt, le primaire envoie tout son WAL aux répliques connectées avant de s\'éteindre.' },
    { from: 1, label: 'Contrôle', detail: 'pg_last_wal_replay_lsn() = dernier LSN du primaire', text: 'La réplique a tout rejoué : aucune transaction perdue.' },
    { from: 1, label: 'Promotion', detail: 'SELECT pg_promote();', text: 'Nouvelle timeline, ouverture en écriture.' },
    { from: 1, label: 'Réouverture', detail: 'DNS ou adresse virtuelle vers sql-bil02', text: 'L\'application se reconnecte au nouveau primaire.' },
    { from: 0, label: 'Réintégration', detail: 'pg_rewind puis standby.signal', text: 'L\'ancien primaire devient la nouvelle réplique.' },
  ] }),
  say('Patroni et Always On', `<div class="duo"><div><h4>Patroni (PostgreSQL)</h4><p>Un agent sur chaque nœud, un magasin de consensus (etcd, Consul ou Kubernetes) qui détient le <b>verrou de leader</b> avec une durée de vie. Si le primaire ne renouvelle plus son verrou, Patroni promeut la réplique la plus à jour et rétrograde l'ancien primaire s'il revient. Une API REST indique qui est primaire ; HAProxy ou vip-manager y routent les connexions. C'est la cible pour une bascule automatique ; Aurora commence par une bascule manuelle maîtrisée.</p></div><div><h4>Groupes de disponibilité (SQL Server)</h4><p>Sur un cluster de basculement Windows (WSFC), des <b>répliques</b> reçoivent le journal du primaire, en validation synchrone (bascule automatique possible) ou asynchrone. L'<b>écouteur</b> (<code>AG-ERP-L</code>) est un nom réseau qui suit le primaire. <code>sys.dm_hadr_database_replica_states</code> montre l'état de chaque base sur chaque réplique.</p></div></div>
<div class="tip">Ni l'un ni l'autre ne protège d'un <code>DELETE</code> malheureux : il est répliqué en une seconde. La haute disponibilité réduit le RTO d'une panne matérielle ; la sauvegarde protège contre tout le reste.</div>`),
  game('sort', 'Haute disponibilité ou sauvegarde ?', 'Pour chaque incident, qu\'est-ce qui te sauve ?', { cats: ['La réplique ou le groupe de disponibilité', 'La sauvegarde (restauration à un instant donné)'], items: [
    ['Le serveur sql-bil01 ne redémarre plus après une coupure électrique', 0, 'La réplique à jour est promue en quelques minutes.'],
    ['Un DELETE sans WHERE sur vente.billet', 1, 'La réplique a reçu le DELETE ; seule une restauration à 14 h 32 rend les lignes.'],
    ['Un rançongiciel chiffre les volumes de la production et de la réplique', 1, 'Les deux sont touchées ; il faut des sauvegardes hors d\'atteinte.'],
    ['Le disque de données de SRV-ERP01 lâche', 0, 'SRV-ERP02 prend la main par l\'écouteur.'],
    ['Une migration erronée modifie tous les prix', 1, 'Erreur logique, aussitôt répliquée.'],
    ['Un redémarrage pour un correctif Windows de SRV-ERP01', 0, 'On bascule le groupe sur SRV-ERP02 le temps du patch.'],
  ] }),
  quiz(`Le siège ne répond plus. Ondalis voit sql-bil02 en bonne santé mais ne sait pas si sql-bil01 est réellement éteint. Que fais-tu avant <code>pg_promote()</code> ?`,
    [`Tu promeus aussitôt : chaque minute sans billetterie coûte des ventes, et sql-bil01 se rendra compte de la situation.`, `Tu attends que la supervision confirme que sql-bil01 ne répond plus au ping depuis cinq minutes.`, `Tu obtiens la certitude que sql-bil01 ne peut plus écrire : arrêt confirmé, ou coupure réseau par Ondalis.`],
    2, `Promouvoir pendant que l'ancien primaire accepte encore des écritures crée deux histoires divergentes : c'est le split-brain. Il faut une certitude d'isolement (le <i>fencing</i>). L'absence de réponse au ping ne prouve rien : la coupure peut ne concerner que le lien vers la supervision. Et PostgreSQL ne détecte rien tout seul : sql-bil01 continuerait d'accepter les ventes du siège.`),
  term('La réplication vue du primaire', 'Dans la situation de la finale, sur <b>sql-bil01</b>, affiche ce que voit le primaire de sa réplique et de ses slots.', 'db-8', 'sql-bil01', 'Interroge pg_stat_replication puis pg_replication_slots', L => A.ev(L, 'sql', e => /pg_stat_replication/i.test(e.q)) && A.ev(L, 'sql', e => /pg_replication_slots/i.test(e.q)), { tip: '<code>sudo -u postgres psql -x -c "SELECT * FROM pg_stat_replication"</code>, puis la même chose avec <code>pg_replication_slots</code>. Note le slot inactif : tu le retrouveras en finale.' }),
  mission(7, 'Monte la réplique de secours de la billetterie chez Ondalis, prête pour la finale.'),
  recap('Réplique = récupération permanente alimentée en flux ; pg_basebackup -R la prépare, .pgpass en 0600 porte le secret.', 'Un slot garantit le WAL à la réplique mais peut remplir le disque : max_slot_wal_keep_size, idle_replication_slot_timeout, supervision de pg_replication_slots.', 'Bascule : isoler l\'ancien primaire, promouvoir, rediriger ; la haute disponibilité ne remplace jamais la sauvegarde.'),
], [
  ['Quel processus reçoit le WAL sur une réplique PostgreSQL ?', 'Le walreceiver (le walsender l\'envoie depuis le primaire).'],
  ['Que fait l\'option -R de pg_basebackup ?', 'Elle crée standby.signal et écrit primary_conninfo dans postgresql.auto.conf.'],
  ['Quel est le risque d\'un slot de réplication inactif ?', 'Il retient le WAL indéfiniment et peut remplir le disque du primaire.'],
  ['Quel paramètre limite le WAL retenu par un slot ?', 'max_slot_wal_keep_size.'],
  ['Qu\'est-ce que le split-brain ?', 'Deux primaires qui acceptent des écritures en même temps : des données divergentes.'],
  ['À quoi sert l\'écouteur d\'un groupe de disponibilité ?', 'C\'est un nom réseau qui suit le primaire : les applications s\'y connectent sans connaître la réplique active.'],
]),
// ============================================================================================ 10
ch(10, 'Superviser et entretenir', 26,
  'Les bases ne tombent pas d\'un coup : elles se bloquent, gonflent, saturent. Ce qu\'il faut regarder, et ce qu\'il faut planifier.',
  ['Lire l\'activité et retrouver la cause d\'un blocage', 'Comprendre VACUUM, autovacuum et le gel des transactions', 'Planifier la maintenance SQL Server (CHECKDB, index, statistiques) et les sondes de supervision'], [
  say('Le verrou, chacun son tour', `<p>Deux guichets ne doivent pas vendre la même place au même instant. Quand une transaction modifie une ligne, le moteur pose un <b>verrou</b> dessus : une autre transaction qui veut la modifier <b>attend</b> que la première se termine, par <code>COMMIT</code> ou <code>ROLLBACK</code>.</p>
<p>Les verrous ont des forces différentes. Lire une table pose un verrou léger, compatible avec les ventes ; changer sa structure (<code>ALTER TABLE</code>) exige un verrou exclusif : plus personne, même en lecture. Et un verrou dure jusqu'à la fin de la <b>transaction</b>, pas de la requête.</p>`),
  say('Qui fait quoi, maintenant', `${cfg(`SELECT pid, usename, application_name, client_addr, state,
       now() - xact_start AS transaction_depuis, wait_event_type, wait_event,
       pg_blocking_pids(pid) AS bloque_par, left(query, 60) AS requete
FROM pg_stat_activity WHERE datname = 'billetterie' ORDER BY xact_start;`)}
<div class="idgrid"><div><b>active</b><span>Exécute une requête. <code>wait_event_type = Lock</code> : attend un verrou.</span></div><div><b>idle</b><span>Connectée, ne fait rien. Normal pour un pool.</span></div><div><b>idle in transaction</b><span>A ouvert une transaction et ne fait plus rien : elle garde ses verrous et empêche VACUUM de nettoyer. Le pire état durable.</span></div></div>
<p>Sans le rôle <code>pg_monitor</code>, un utilisateur ne voit pas le texte des requêtes des autres (« &lt;insufficient privilege&gt; ») : c'est le rôle à donner à la supervision.</p>`),
  say('La file d\'attente des verrous', `<p>Le scénario classique : un rapport ouvre une transaction et lit <code>vente.billet</code> (verrou <i>AccessShare</i>). Une migration veut <code>ALTER TABLE vente.billet</code> (verrou <i>AccessExclusive</i>) : elle attend. Toutes les ventes suivantes, qui ne demandent qu'un verrou léger, se mettent en file <b>derrière la migration</b>. La billetterie est bloquée, alors que la cause est une session qui « ne fait rien ».</p>
${cfg(`SELECT pg_cancel_backend(pid);      <span class="cm"># annule la requête en cours, garde la session</span>
SELECT pg_terminate_backend(pid);   <span class="cm"># ferme la session (et sa transaction)</span>
ALTER ROLE bil_report SET idle_in_transaction_session_timeout = '10min';
SET lock_timeout = '5s';            <span class="cm"># pour toute migration : abandonner plutôt que bloquer la file</span>`)}
<p>PostgreSQL 17 ajoute <code>transaction_timeout</code>, qui borne la durée totale d'une transaction. Côté SQL Server, la même enquête passe par <code>sys.dm_exec_requests</code> (colonne <code>blocking_session_id</code>) et se termine, si besoin, par <code>KILL</code>.</p>`),
  game('dblock', 'Remonter à la cause', 'Pour chaque instantané de pg_stat_activity, choisis la session à terminer pour débloquer la billetterie.', { rounds: [
    { rows: [[61234, 'bil_report', 'idle in transaction', '01:29:12', '{}', 'SELECT b.match_id, t.libelle, count(*) …'], [63390, 'sofiane', 'active', '00:10:05', '{61234}', 'ALTER TABLE vente.billet ADD COLUMN …'], [7311, 'bil_app', 'active', '00:09:58', '{63390}', 'INSERT INTO vente.billet …'], [7324, 'bil_app', 'active', '00:09:51', '{63390}', 'UPDATE vente.billet SET statut …']], a: 61234, w: 'La migration bloque les ventes, mais elle-même attend la transaction ouverte depuis 1 h 29 par le tableau de bord. Terminer 63390 débloquerait les ventes, sans traiter la cause.' },
    { rows: [[7350, 'bil_app', 'active', '00:00:41', '{7363}', 'UPDATE vente.commande SET statut …'], [7363, 'bil_app', 'idle in transaction', '00:00:44', '{}', 'UPDATE vente.commande SET statut …'], [52001, 'quentin', 'active', '00:00:00', '{}', 'SELECT pid, usename … FROM pg_stat_activity']], a: 7363, w: 'Une session de l\'application a modifié une commande et n\'a jamais validé : un défaut de gestion des transactions côté code, à remonter au développeur. 52001, c\'est toi.' },
  ] }),
  say('VACUUM, autovacuum, gel', `<p>PostgreSQL ne modifie pas une ligne sur place : un <code>UPDATE</code> écrit une nouvelle version, un <code>DELETE</code> marque l'ancienne. Les versions mortes restent jusqu'à ce que <b>VACUUM</b> les retire, à condition qu'aucune transaction plus ancienne ne puisse encore les voir. Une session « idle in transaction » depuis des heures empêche donc tout nettoyage : « 2481922 are dead but not yet removable ».</p>
<ul><li><b>autovacuum</b> le fait en continu, d'après <code>autovacuum_vacuum_scale_factor</code> (20 % de la table par défaut, trop pour une grosse table active).</li><li><b>ANALYZE</b> met à jour les statistiques de l'optimiseur.</li><li>Le <b>gel</b> : les numéros de transaction tournent sur 32 bits ; VACUUM « gèle » les vieilles lignes pour éviter le rebouclage. Surveille <code>SELECT datname, age(datfrozenxid) FROM pg_database;</code> : au-delà de quelques centaines de millions, l'autovacuum force des passes lourdes, et près de deux milliards le serveur refuse les écritures.</li></ul>
<p><code>VACUUM FULL</code> récupère l'espace disque mais réécrit la table sous verrou exclusif : à réserver aux fenêtres de maintenance.</p>`),
  quiz(`Sur une table de 1,2 million de lignes, <code>n_dead_tup</code> vaut 2,4 millions. Tu lances <code>VACUUM (VERBOSE) vente.billet;</code> et la sortie dit « 0 removed, … 2481922 are dead but not yet removable ». Que fais-tu ?`,
    [`Tu lances VACUUM FULL, qui force la suppression des versions mortes quel que soit leur état.`, `Tu cherches et termines la transaction la plus ancienne encore ouverte, puis tu relances VACUUM.`, `Tu augmentes maintenance_work_mem : VACUUM manque de mémoire pour traiter autant de lignes.`],
    1, `Les versions mortes restent visibles pour une transaction plus ancienne : tant qu'elle est ouverte, ni VACUUM ni VACUUM FULL ne peuvent les supprimer (et VACUUM FULL attendrait en plus un verrou exclusif). On cherche la session la plus ancienne dans <code>pg_stat_activity</code> (<code>backend_xmin</code>, <code>xact_start</code>), on la termine, puis VACUUM fait son travail. Le manque de mémoire ralentirait le passage, mais ne produirait pas ce message.`),
  say('L\'entretien de SQL Server', `<div class="idgrid"><div><b>DBCC CHECKDB</b><span>Vérifie la cohérence physique et logique de chaque base. Hebdomadaire au minimum, avec <code>NO_INFOMSGS, ALL_ERRORMSGS</code> ; sur une très grosse base, <code>PHYSICAL_ONLY</code> en semaine et complet sur une copie restaurée. <code>Get-DbaLastGoodCheckDb</code> donne la date du dernier passage sans erreur.</span></div><div><b>Index et statistiques</b><span><code>IndexOptimize</code> (Ola Hallengren) réorganise ou reconstruit selon la fragmentation et met à jour les statistiques.</span></div><div><b>Journal</b><span><code>DBCC SQLPERF(LOGSPACE)</code> et <code>log_reuse_wait_desc</code> dans <code>sys.databases</code> disent pourquoi un journal ne se vide pas : <code>LOG_BACKUP</code>, <code>ACTIVE_TRANSACTION</code>, <code>AVAILABILITY_REPLICA</code>…</span></div><div><b>Journal d'erreurs</b><span><code>Get-DbaErrorLog</code> : connexions refusées, erreurs 823/824 (entrées-sorties), suspension d'un groupe de disponibilité.</span></div></div>`),
  game('sort', 'Ce que la supervision doit alerter', 'Range chaque indicateur selon l\'urgence de l\'alerte qu\'il mérite.', { cats: ['Alerte immédiate (astreinte)', 'Tendance à suivre (revue hebdomadaire)'], items: [
    ['failed_count de pg_stat_archiver qui augmente', 0, 'L\'archivage échoue : pg_wal va grossir et la restauration fine est compromise.'],
    ['Slot de réplication inactif qui retient plus de 10 Go', 0, 'Le disque du primaire est menacé.'],
    ['Session idle in transaction depuis plus de 15 minutes', 0, 'Elle bloque le nettoyage et peut bloquer des écritures.'],
    ['Croissance de la base de 2 % par mois', 1, 'À intégrer à la planification de capacité.'],
    ['ERP_AURORA en NOT SYNCHRONIZING sur une réplique', 0, 'Plus de secours, et le journal du primaire ne se vide plus.'],
    ['age(datfrozenxid) à 180 millions', 1, 'Normal ; l\'autovacuum s\'en charge. Alerte au-delà d\'un seuil élevé.'],
    ['Dernier DBCC CHECKDB sans erreur il y a plus de 8 jours', 1, 'La tâche hebdomadaire a sauté : à corriger, sans réveiller personne.'],
  ] }),
  quiz(`Sur SRV-ERP01, <code>log_reuse_wait_desc</code> vaut <code>AVAILABILITY_REPLICA</code> pour ERP_AURORA et le journal est plein à 96 %. Que fais-tu en premier ?`,
    [`Tu passes ERP_AURORA en récupération SIMPLE le temps de vider le journal, puis tu reviens en FULL.`, `Tu ajoutes un second fichier journal sur un autre volume pour laisser de la marge.`, `Tu regardes l'état des répliques : une réplique suspendue empêche de réutiliser le journal.`],
    2, `<code>AVAILABILITY_REPLICA</code> signifie qu'une réplique n'a pas encore reçu ou rejoué cette partie du journal : souvent un mouvement de données suspendu (disque plein sur le secondaire, erreur). On la reprend (<code>ALTER DATABASE … SET HADR RESUME</code>), puis la sauvegarde du journal le libère. Une base d'un groupe de disponibilité ne peut pas passer en SIMPLE, et un second fichier journal ne fait que repousser la saturation.`),
  term('L\'activité de la billetterie', 'Le soir de la finale, sur <b>sql-bil01</b>, affiche l\'activité de la base <code>billetterie</code> avec, pour chaque session, celles qui la bloquent.', 'db-8', 'sql-bil01', 'Interroge pg_stat_activity avec pg_blocking_pids(pid)', L => A.ev(L, 'sql', e => /pg_stat_activity/i.test(e.q) && /pg_blocking_pids/i.test(e.q)), { tip: '<code>sudo -u postgres psql -d billetterie -c "SELECT pid, usename, state, pg_blocking_pids(pid) FROM pg_stat_activity WHERE datname = \'billetterie\'"</code>' }),
  recap('pg_stat_activity + pg_blocking_pids : remonter la file jusqu\'à la session qui bloque, souvent « idle in transaction ».', 'VACUUM ne retire que ce qu\'aucune transaction ne voit plus ; surveiller l\'âge des transactions et age(datfrozenxid).', 'SQL Server : DBCC CHECKDB hebdomadaire, index et statistiques, log_reuse_wait_desc pour comprendre un journal plein.'),
], [
  ['Que signifie l\'état « idle in transaction » ?', 'La session a ouvert une transaction et n\'agit plus : elle garde verrous et instantané.'],
  ['Quelle fonction donne les sessions qui en bloquent une autre ?', 'pg_blocking_pids(pid).'],
  ['Différence entre pg_cancel_backend et pg_terminate_backend ?', 'Le premier annule la requête en cours ; le second ferme la session.'],
  ['Pourquoi une vieille transaction empêche-t-elle VACUUM ?', 'Les versions mortes peuvent encore lui être visibles : elles ne sont pas retirables.'],
  ['Quel paramètre limite les sessions inactives en transaction ?', 'idle_in_transaction_session_timeout (par rôle, base ou globalement).'],
  ['À quelle fréquence lancer DBCC CHECKDB ?', 'Au moins chaque semaine, et sur chaque copie restaurée lors des tests.'],
]),
// ============================================================================================ 11
ch(11, 'La veille de la finale', 30,
  'Vendredi 18 décembre, 22 h 41. Tout ce que tu as appris, dans l\'ordre, avant minuit.',
  ['Diagnostiquer plusieurs incidents liés et les traiter dans le bon ordre', 'Agir sur deux moteurs sans interrompre le service', 'Laisser derrière soi un état plus sûr qu\'avant'], [
  say('22 h 41', `<p>Hugo, d'astreinte, t'appelle. Des supporters écrivent sur les réseaux : les achats tournent dans le vide. La supervision empile les alertes :</p>
${cfg(`<span class="ko">CRITICAL</span> sql-bil01  /var/lib/postgresql  92 %
<span class="ko">CRITICAL</span> sql-bil01  billetterie : 6 sessions en attente de verrou depuis 10 min
<span class="ko">CRITICAL</span> SRV-ERP01  ERP_AURORA : journal utilisé à 96 %
<span class="ch">WARNING </span> SRV-ERP02  AG-ERP : ERP_AURORA NOT SYNCHRONIZING depuis 14:12`)}
<p>Et dans ta boîte, le rapport d'audit de mardi : « le compte applicatif de l'ERP est membre de sysadmin ». Karim veut que ce soit corrigé avant le match. La tentation est de tout faire en même temps. Le métier, c'est de faire les choses <b>dans l'ordre où elles se débloquent</b>.</p>`),
  quiz(`Par quoi commences-tu sur sql-bil01 ?`,
    [`Par VACUUM FULL sur vente.billet, pour récupérer de l'espace disque au plus vite.`, `Par identifier la session qui bloque les ventes : c'est l'impact client, et elle empêche aussi le nettoyage.`, `Par redémarrer PostgreSQL, ce qui libère d'un coup les verrous et les fichiers de pg_wal.`],
    1, `L'impact client vient du blocage, et la même session (une transaction ouverte depuis 21 h 02) empêche VACUUM de nettoyer. VACUUM FULL attendrait un verrou exclusif derrière elle et aggraverait la file. Redémarrer couperait toutes les ventes en cours, ne libérerait pas le WAL retenu par le slot, et ferait perdre la trace de la cause.`),
  say('Le plan', `<ol class="must"><li><b>Billetterie, blocage</b> : <code>pg_stat_activity</code> et <code>pg_blocking_pids</code>, terminer la session à l'origine, borner les transactions inactives du rôle concerné.</li><li><b>Billetterie, disque</b> : <code>pg_replication_slots</code>, supprimer le slot orphelin, poser <code>max_slot_wal_keep_size</code>, <code>CHECKPOINT</code>.</li><li><b>Billetterie, nettoyage</b> : <code>VACUUM (VERBOSE, ANALYZE)</code> sur la table, maintenant que plus rien ne retient les versions mortes.</li><li><b>ERP, disponibilité</b> : sur SRV-ERP02, reprendre le mouvement de données du groupe.</li><li><b>ERP, journal</b> : sur SRV-ERP01, sauvegarder le journal, vérifier <code>log_reuse_wait_desc</code>.</li><li><b>ERP, droits</b> : créer l'utilisateur de svc-erp dans ERP_AURORA avec lecture et écriture, puis le retirer de <code>sysadmin</code> sur les <b>deux</b> répliques. Une connexion se définit par instance : en cas de bascule, SRV-ERP02 doit avoir les mêmes réglages.</li></ol>`),
  game('order', 'L\'ordre qui débloque', 'Remets les actions de la nuit dans l\'ordre où chacune rend la suivante efficace.', { items: ['Terminer la session idle in transaction qui bloque la migration et les ventes', 'Supprimer le slot orphelin et borner max_slot_wal_keep_size', 'CHECKPOINT pour recycler les segments libérés', 'VACUUM (VERBOSE, ANALYZE) vente.billet', 'Reprendre le mouvement de données d\'ERP_AURORA sur SRV-ERP02', 'BACKUP LOG d\'ERP_AURORA sur SRV-ERP01'] }),
  mission(8, 'Débloque la billetterie, libère les disques et le journal, resynchronise l\'ERP et retire les droits excessifs, avant minuit.'),
  say('Samedi 19 décembre, 18 h', `<p>Coup d'envoi. 34 812 billets scannés aux portes, 2 140 maillots vendus depuis le matin, la réplique de Saint-Denis à moins d'une seconde du primaire, le groupe de disponibilité synchronisé.</p>
<p>Mardi, l'assureur pourra lire dans le dossier : dernière restauration complète testée le 8 décembre (21 minutes), restauration à un instant donné le 10 (1 h 35 de bout en bout), restauration SQL Server à la minute le 15, réplique en flux depuis le 16, moindre privilège appliqué sur les deux bases. Et un tableau des sondes de supervision, avec un nom en face de chaque alerte.</p>
<div class="tip">Ce qui reste à faire, et c'est normal : planifier la montée de PostgreSQL 17 vers 18 sur la recette, automatiser les tests de restauration chaque mois, étudier Patroni pour une bascule automatique. Un système d'information n'est jamais « fini » ; il est tenu.</div>`),
  quiz(`En débriefing, Karim demande quelle mesure aurait évité la nuit de vendredi. Laquelle traite le plus de causes à la fois ?`,
    [`Une supervision qui alerte sur les transactions inactives, les slots et les répliques, avec un responsable.`, `Un serveur plus puissant, aux disques plus grands, pour que verrous et journaux aient de la marge.`, `L'interdiction des tableaux de bord connectés directement à la base de production de la billetterie.`],
    0, `Les trois incidents (session bloquante, slot orphelin, réplique suspendue) ont tous été visibles des heures avant de devenir critiques : une supervision qui alerte tôt, avec quelqu'un pour réagir, les aurait traités dans l'après-midi. Un serveur plus gros repousse le moment où le disque sature sans rien résoudre. Interdire le tableau de bord ne traite qu'une cause sur trois ; et un timeout de transaction suffit à le rendre inoffensif.`),
  recap('Commencer par l\'impact client, puis traiter les causes dans l\'ordre où elles se débloquent mutuellement.', 'Les connexions SQL Server se gèrent sur chaque réplique d\'un groupe de disponibilité.', 'Les incidents graves s\'annoncent : la supervision et la restauration régulière sont le vrai métier.'),
], [
  ['Pourquoi traiter la session bloquante avant le VACUUM ?', 'Tant qu\'une vieille transaction est ouverte, VACUUM ne peut pas retirer les versions mortes.'],
  ['Pourquoi un CHECKPOINT après la suppression d\'un slot ?', 'Les segments libérés sont supprimés ou recyclés au checkpoint suivant.'],
  ['Pourquoi reprendre la réplique avant de sauvegarder le journal d\'ERP_AURORA ?', 'Tant qu\'elle est suspendue (AVAILABILITY_REPLICA), la sauvegarde du journal ne peut pas le libérer.'],
  ['Où retirer un compte du rôle sysadmin dans un groupe de disponibilité ?', 'Sur chaque instance : les connexions et rôles serveur ne sont pas répliqués.'],
]),
];
})(typeof window !== 'undefined' ? window : globalThis);

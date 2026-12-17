/* Uptime · Bases de données pour l'admin — les 8 missions : objectifs vérifiés sur l'état simulé, indices progressifs,
   solutions rejouables dans les terminaux (bash + psql sur Debian, PowerShell + sqlcmd sur Windows Server). */
(function (G) {
'use strict';
const X = G.DBX, A = X.api, PG = X.pg, MS = X.ms, T = X.T;
const BK = '\\\\SRV-BACKUP01\\SQL$\\SRV-ERP01\\';
const ERPF = BK + 'ERP_AURORA\\FULL\\SRV-ERP01_ERP_AURORA_FULL_20261213_010000.bak';
const ERPD = BK + 'ERP_AURORA\\DIFF\\SRV-ERP01_ERP_AURORA_DIFF_20261215_010000.bak';
const ERPL = h => BK + `ERP_AURORA\\LOG\\SRV-ERP01_ERP_AURORA_LOG_20261215_${String(h).padStart(2, '0')}0000.trn`;
const ms = (L, t) => t;
const on = (L, n, v) => { const c = A.cl(L, n, v); return !!(c && c.running); };
const eff = (L, n, k, v) => { const c = A.cl(L, n, v); return c && c.running && !(k in c.pend) ? PG.setting(c, k) : null; };
const memMB = v => { const r = X.pval('shared_buffers', v || '0', 17); return r.kb ? r.kb / 1024 : 0; };
const msOf = (k, v) => { const r = X.pval(k, v || '-1', 17); return r.ms; };
const rel = (L, n, k, db = 'billetterie', v) => A.rel(L, n, db, k, v);
const st = (L, n, v) => A.st(L, n, v);
const bil = L => st(L, 'sql-bil01');
const hostsHave = (L, re) => Object.values(L.H).some(H => H.kind === 'linux' && Object.keys(H.fs).some(k => re.test(k) && H.fs[k].meta && H.fs[k].meta.csv));
const art = (L, n, db) => { const d = A.msdb(L, n, db); return d && d.tables['dbo.Article'] && d.tables['dbo.Article'].rows || []; };
const ORIG = Object.fromEntries(MS.ARTICLES.map(a => [a.ArticleId, a.PrixHT]));
const INCIDENT = T(2026, 12, 15, 10, 47, 12, 380);

const LABS = [
// ================================================================================================ 1
{
  id: 'db-1', n: 1, title: 'Installer PostgreSQL 18 sur sql-rec01', level: 'Fondation', mins: 25,
  routers: { 'sql-rec01': {} }, firstWindow: 't:sql-rec01',
  brief: `<p>Lundi 7 décembre, 9 h 10. Ondalis vient de livrer <code>sql-rec01</code> (Debian 13, 4 vCPU, 16 Go) : ce sera le serveur de <b>recette</b> des bases, celui où l'on teste les restaurations sans jamais toucher la production. Le dépôt PGDG est déjà déclaré dans <code>/etc/apt/sources.list.d/pgdg.sources</code>.</p>
<p>Installe <b>PostgreSQL 18</b> proprement, comme tu voudrais le trouver dans trois ans :</p>
<ul><li>le cluster <code>18/main</code> en ligne, sommes de contrôle activées (vérifie-les) ;</li><li>écoute sur <code>localhost</code> et sur son adresse <code>10.60.10.31</code>, pas sur toutes les interfaces ;</li><li>mémoire partagée dimensionnée pour 16 Go de RAM (<code>shared_buffers = 4GB</code>) ;</li><li>requêtes de plus de 500 ms journalisées ;</li><li>accès réseau limité au VLAN d'administration <code>10.20.0.0/24</code>, en TLS et SCRAM ;</li><li>un rôle nominatif <code>quentin</code> (connexion, mot de passe <code>Qu3ntin-Rec!26</code>, création de bases et de rôles, membre de <code>pg_monitor</code>), mais <b>pas</b> superutilisateur.</li></ul>`,
  objectives: [
    { t: 'Paquet postgresql-18 installé et cluster 18/main en ligne', c: L => !!L.H['sql-rec01'].pkgs['postgresql-18'] && on(L, 'sql-rec01', 18) },
    { t: 'listen_addresses actif : localhost et 10.60.10.31 (redémarrage effectué)', c: L => { const v = eff(L, 'sql-rec01', 'listen_addresses', 18); return !!v && v.split(',').map(s => s.trim()).includes('10.60.10.31') && !v.includes('*'); } },
    { t: 'shared_buffers à 4 Go en vigueur (pas seulement écrit)', c: L => memMB(eff(L, 'sql-rec01', 'shared_buffers', 18)) === 4096 },
    { t: 'Requêtes lentes journalisées : log_min_duration_statement entre 200 ms et 1 s', c: L => { const v = msOf('log_min_duration_statement', eff(L, 'sql-rec01', 'log_min_duration_statement', 18)); return v >= 200 && v <= 1000; } },
    { t: 'pg_hba.conf rechargé : hostssl depuis 10.20.0.0/24 en scram-sha-256, aucune règle trust réseau', c: L => { const r = A.hba(L, 'sql-rec01', { ip: '10.20.0.15', ssl: true, db: 'postgres', user: 'quentin' }, 18); const c = A.cl(L, 'sql-rec01', 18); return !!r && r.type === 'hostssl' && r.method === 'scram-sha-256' && r.addr === '10.20.0.0/24' && !c.hba.some(x => x.type !== 'local' && x.method === 'trust'); } },
    { t: 'Rôle quentin : LOGIN avec mot de passe, CREATEDB, CREATEROLE, membre de pg_monitor, non superutilisateur', c: L => { const R = A.role(L, 'sql-rec01', 'quentin', 18); return !!R && R.login && !!R.pw && R.createdb && R.createrole && !R.super && (R.in || []).includes('pg_monitor'); } },
  ],
  hints: [
    'Installer demande les droits root : <code>sudo apt update</code> puis <code>sudo apt install -y postgresql-18</code>. Debian crée et démarre le cluster tout seul ; <code>pg_lsclusters</code> le confirme.',
    'Pour parler au serveur, deviens <code>postgres</code> (<code>sudo -iu postgres</code>) puis lance <code>psql</code>. <code>SHOW data_checksums;</code> confirme les sommes de contrôle. <code>ALTER SYSTEM SET …</code> écrit dans <code>postgresql.auto.conf</code>.',
    '<code>listen_addresses</code> et <code>shared_buffers</code> ne prennent effet qu\'au <b>redémarrage</b> : <code>pending_restart</code> dans <code>pg_settings</code> te le rappelle. Le rôle : <code>CREATE ROLE quentin LOGIN CREATEDB CREATEROLE IN ROLE pg_monitor;</code> puis <code>\\password quentin</code>.',
    'Ajoute la ligne <code>hostssl all all 10.20.0.0/24 scram-sha-256</code> à <code>/etc/postgresql/18/main/pg_hba.conf</code> (avec <code>nano</code> ou <code>cat &gt;&gt; … &lt;&lt;\'EOF\'</code>, en tant que postgres), puis <code>exit</code> et <code>sudo systemctl restart postgresql@18-main</code>.',
  ],
  solution: { 'sql-rec01': `sudo apt update
sudo apt install -y postgresql-18
pg_lsclusters
nproc
free -h
sudo -iu postgres
psql
SHOW data_checksums;
ALTER SYSTEM SET listen_addresses = 'localhost,10.60.10.31';
ALTER SYSTEM SET shared_buffers = '4GB';
ALTER SYSTEM SET log_min_duration_statement = '500ms';
SELECT pg_reload_conf();
CREATE ROLE quentin LOGIN CREATEDB CREATEROLE IN ROLE pg_monitor;
\\password quentin
Qu3ntin-Rec!26
Qu3ntin-Rec!26
\\q
cat >> /etc/postgresql/18/main/pg_hba.conf <<'EOF'
# Aurora : VLAN d'administration (bastion et postes adm)
hostssl all             all             10.20.0.0/24            scram-sha-256
EOF
exit
sudo systemctl restart postgresql@18-main
pg_lsclusters
psql -d postgres -c "SELECT name, setting, unit, pending_restart FROM pg_settings WHERE name IN ('listen_addresses', 'shared_buffers', 'log_min_duration_statement')"
sudo ss -ltnp` },
},
// ================================================================================================ 2
{
  id: 'db-2', n: 2, title: 'Moindre privilège sur la billetterie', level: 'Fondation', mins: 30,
  routers: { 'sql-bil01': {} }, firstWindow: 't:sql-bil01',
  brief: `<p>Mardi 8 décembre. L'audit mandaté par l'assureur relève une ligne rouge : l'application de billetterie se connecte avec <code>bil_app</code>, qui est <b>superutilisateur</b> et propriétaire de toutes les tables. Une injection SQL dans le site deviendrait une prise de contrôle du serveur.</p>
<p>Thomas veut en plus brancher son tableau de bord sur la base, depuis la passerelle <code>SRV-BI01</code> (<code>10.20.10.50</code>). Mets en place un modèle de droits propre :</p>
<ul><li><code>bil_owner</code> (sans connexion) possède les schémas et les tables ;</li><li><code>bil_ecriture</code> (sans connexion) lit et écrit dans <code>vente</code>, lit <code>ref</code>, utilise les séquences ; <code>bil_app</code> en est membre et perd ses attributs d'administration ;</li><li><code>bil_lecture</code> (sans connexion) lit <code>vente</code> et <code>ref</code> ; <code>bil_report</code> (connexion, mot de passe <code>Rapport-Billet-26</code>) en est membre ;</li><li>les tables créées demain par <code>bil_owner</code> héritent automatiquement de ces droits ;</li><li><code>bil_report</code> ne peut se connecter que depuis <code>10.20.10.50</code>.</li></ul>`,
  objectives: [
    { t: 'bil_app garde LOGIN mais n\'est plus SUPERUSER, CREATEDB ni CREATEROLE', c: L => { const R = A.role(L, 'sql-bil01', 'bil_app'); return !!R && R.login && !R.super && !R.createdb && !R.createrole; } },
    { t: 'Schémas vente et ref et toutes leurs tables appartiennent à bil_owner (NOLOGIN)', c: L => { const s = bil(L), O = s.roles.bil_owner, d = s.dbs.billetterie; return !!O && !O.login && d.schemas.vente.owner === 'bil_owner' && d.schemas.ref.owner === 'bil_owner' && Object.values(d.rels).every(r => r.owner === 'bil_owner'); } },
    { t: 'bil_ecriture : lecture-écriture sur vente, lecture sur ref, séquences ; bil_app en hérite', c: L => { const s = bil(L); if (!s.roles.bil_ecriture || s.roles.bil_ecriture.login) return false; const w = k => ['r', 'a', 'w', 'd'].every(l => A.priv(L, 'sql-bil01', 'billetterie', 'bil_app', k, l)); return A.usage(L, 'sql-bil01', 'billetterie', 'bil_app', 'vente') && A.usage(L, 'sql-bil01', 'billetterie', 'bil_app', 'ref') && ['vente.billet', 'vente.commande', 'vente.paiement'].every(w) && A.priv(L, 'sql-bil01', 'billetterie', 'bil_app', 'ref.tarif', 'r') && !A.priv(L, 'sql-bil01', 'billetterie', 'bil_app', 'ref.tarif', 'w') && A.priv(L, 'sql-bil01', 'billetterie', 'bil_app', 'vente.billet_billet_id_seq', 'U') && (s.roles.bil_app.in || []).includes('bil_ecriture'); } },
    { t: 'bil_report : connexion avec mot de passe, membre de bil_lecture, lecture seule effective', c: L => { const s = bil(L), R = s.roles.bil_report; if (!R || !R.login || !R.pw || R.super || !(R.in || []).includes('bil_lecture') || !s.roles.bil_lecture || s.roles.bil_lecture.login) return false; const d = s.dbs.billetterie; return A.priv(L, 'sql-bil01', 'billetterie', 'bil_report', 'vente.billet', 'r') && A.priv(L, 'sql-bil01', 'billetterie', 'bil_report', 'ref.tarif', 'r') && Object.keys(d.rels).every(k => !['a', 'w', 'd', 'D'].some(l => A.priv(L, 'sql-bil01', 'billetterie', 'bil_report', k, l))); } },
    { t: 'Privilèges par défaut : les futures tables de bil_owner dans vente sont ouvertes à bil_ecriture et bil_lecture', c: L => { const d = bil(L).dbs.billetterie.dacl; const has = (g, p) => d.some(x => x.owner === 'bil_owner' && x.schema === 'vente' && x.type === 'r' && x.grantee === g && [...p].every(c => x.privs.includes(c))); return has('bil_ecriture', 'arwd') && has('bil_lecture', 'r'); } },
    { t: 'pg_hba.conf rechargé : bil_report accepté depuis 10.20.10.50 seulement (hostssl, scram-sha-256)', c: L => { const ok = A.hba(L, 'sql-bil01', { ip: '10.20.10.50', ssl: true, db: 'billetterie', user: 'bil_report' }); const other = A.hba(L, 'sql-bil01', { ip: '10.20.10.51', ssl: true, db: 'billetterie', user: 'bil_report' }); return !!ok && ok.method === 'scram-sha-256' && ok.type === 'hostssl' && ok.user.includes('bil_report') && (!other || other.method === 'reject'); } },
  ],
  hints: [
    'Commence par l\'état des lieux, connecté à la bonne base : <code>sudo -iu postgres</code>, <code>psql -d billetterie</code>, puis <code>\\du</code>, <code>\\dn</code>, <code>\\dt vente.*</code> et <code>\\dp vente.*</code>.',
    'Crée les trois rôles sans connexion (<code>CREATE ROLE bil_owner NOLOGIN;</code>…), puis transfère tout ce que possède <code>bil_app</code> d\'un coup : <code>REASSIGN OWNED BY bil_app TO bil_owner;</code>. Seulement ensuite : <code>ALTER ROLE bil_app NOSUPERUSER NOCREATEDB NOCREATEROLE;</code>.',
    'Les droits : <code>GRANT USAGE ON SCHEMA vente, ref TO …</code>, <code>GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA vente TO bil_ecriture;</code>, <code>GRANT USAGE ON ALL SEQUENCES IN SCHEMA vente …</code>, <code>GRANT bil_ecriture TO bil_app;</code>. Pour l\'avenir : <code>ALTER DEFAULT PRIVILEGES FOR ROLE bil_owner IN SCHEMA vente GRANT … ON TABLES TO …;</code>',
    'Le compte de Thomas : <code>CREATE ROLE bil_report LOGIN CONNECTION LIMIT 5 IN ROLE bil_lecture;</code> puis <code>\\password bil_report</code>. Dans <code>pg_hba.conf</code>, place une ligne <code>hostssl billetterie bil_report 10.20.10.50/32 scram-sha-256</code>, recharge avec <code>SELECT pg_reload_conf();</code> et vérifie <code>pg_hba_file_rules</code>.',
  ],
  solution: { 'sql-bil01': `sudo -iu postgres
psql -d billetterie
\\du
\\dn
\\dt vente.*
\\dp vente.*
SELECT usename, application_name, client_addr, state FROM pg_stat_activity WHERE datname = 'billetterie';
CREATE ROLE bil_owner NOLOGIN;
CREATE ROLE bil_ecriture NOLOGIN;
CREATE ROLE bil_lecture NOLOGIN;
REASSIGN OWNED BY bil_app TO bil_owner;
ALTER ROLE bil_app NOSUPERUSER NOCREATEDB NOCREATEROLE;
GRANT USAGE ON SCHEMA vente, ref TO bil_ecriture, bil_lecture;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA vente TO bil_ecriture;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA vente TO bil_ecriture;
GRANT SELECT ON ALL TABLES IN SCHEMA ref TO bil_ecriture;
GRANT SELECT ON ALL TABLES IN SCHEMA vente, ref TO bil_lecture;
GRANT bil_ecriture TO bil_app;
ALTER DEFAULT PRIVILEGES FOR ROLE bil_owner IN SCHEMA vente GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO bil_ecriture;
ALTER DEFAULT PRIVILEGES FOR ROLE bil_owner IN SCHEMA vente GRANT USAGE ON SEQUENCES TO bil_ecriture;
ALTER DEFAULT PRIVILEGES FOR ROLE bil_owner IN SCHEMA vente, ref GRANT SELECT ON TABLES TO bil_lecture;
CREATE ROLE bil_report LOGIN CONNECTION LIMIT 5 IN ROLE bil_lecture;
\\password bil_report
Rapport-Billet-26
Rapport-Billet-26
SELECT has_table_privilege('bil_report', 'vente.billet', 'INSERT') AS report_ecrit, has_table_privilege('bil_app', 'vente.billet', 'INSERT') AS app_ecrit;
\\ddp
\\q
cat >> /etc/postgresql/17/main/pg_hba.conf <<'EOF'
# Aurora : passerelle de reporting SRV-BI01, lecture seule
hostssl billetterie     bil_report      10.20.10.50/32          scram-sha-256
EOF
psql -c "SELECT pg_reload_conf()"
psql -c "SELECT line_number, type, database, user_name, address, auth_method, error FROM pg_hba_file_rules"
exit` },
},
// ================================================================================================ 3
{
  id: 'db-3', n: 3, title: 'Sauvegarde logique et restauration témoin', level: 'Intermédiaire', mins: 30,
  routers: { 'sql-bil01': {}, 'sql-rec01': {} }, solOrder: ['sql-bil01', 'sql-rec01'], firstWindow: 't:sql-bil01',
  brief: `<p>Mardi 8 décembre, 21 h. Karim pose la question qui fâche : « Notre sauvegarde de la billetterie, elle se restaure ? » Personne ne l'a jamais essayé.</p>
<p>Sur <code>sql-bil01</code>, produis dans le dépôt <code>/mnt/pgsauve/logique</code> (repo01, monté en NFS sur tous les serveurs) :</p>
<ul><li>une archive <b>au format custom</b> de la base <code>billetterie</code> ;</li><li>l'export des <b>objets globaux</b> (rôles et appartenances), que <code>pg_dump</code> ne contient pas ;</li><li>des fichiers lisibles du seul propriétaire : ce sont des données personnelles de clients.</li></ul>
<p>Puis, sur <code>sql-rec01</code> (PostgreSQL 18), restaure la base sous le nom <code>billetterie_test</code> en conservant les propriétaires d'origine, et recalcule les statistiques de l'optimiseur.</p>`,
  objectives: [
    { t: 'Archive custom de billetterie dans /mnt/pgsauve/logique', c: L => Object.keys(L.nfs).some(k => k.startsWith('/mnt/pgsauve/logique/') && L.nfs[k].meta && L.nfs[k].meta.pgdump && L.nfs[k].meta.pgdump.fmt === 'c' && L.nfs[k].meta.pgdump.db === 'billetterie') },
    { t: 'Rôles exportés avec pg_dumpall --globals-only dans le même dépôt', c: L => Object.keys(L.nfs).some(k => k.startsWith('/mnt/pgsauve/logique/') && L.nfs[k].meta && L.nfs[k].meta.globals) },
    { t: 'Archive et export des rôles en 0600 ou 0640 (aucun accès pour « les autres »)', c: L => { const f = Object.values(L.nfs).filter(n => n.meta && (n.meta.pgdump || n.meta.globals)); return f.length >= 2 && f.every(n => !(n.m & 0o007)); } },
    { t: 'billetterie_test restaurée sur sql-rec01 avec les mêmes volumes de billets', c: L => { const d = (st(L, 'sql-rec01', 18) || { dbs: {} }).dbs.billetterie_test, s = bil(L).dbs.billetterie; if (!d || !d.rels['vente.billet']) return false; return Object.keys(s.rels).every(k => d.rels[k]) && JSON.stringify(d.rels['vente.billet'].groups) === JSON.stringify(s.rels['vente.billet'].groups); } },
    { t: 'Propriétaires conservés (bil_owner) : rôles rechargés avant la restauration', c: L => { const s = st(L, 'sql-rec01', 18), d = s && s.dbs.billetterie_test; return !!d && !!s.roles.bil_owner && Object.values(d.rels).every(r => r.owner === 'bil_owner') && d.schemas.vente && d.schemas.vente.owner === 'bil_owner'; } },
    { t: 'Statistiques recalculées sur billetterie_test (ANALYZE ou vacuumdb)', c: L => { const d = (st(L, 'sql-rec01', 18) || { dbs: {} }).dbs.billetterie_test; return !!d && Object.keys(d.rels).length > 0 && Object.values(d.rels).every(r => r.ana); } },
  ],
  hints: [
    'Toutes les commandes se lancent en tant que <code>postgres</code> (<code>sudo -iu postgres</code>), qui peut écrire dans <code>/mnt/pgsauve/logique</code>. Le format custom : <code>pg_dump -Fc -d billetterie -f /mnt/pgsauve/logique/billetterie-20261208.dump</code>.',
    '<code>pg_dump</code> ne sauvegarde qu\'une base : les rôles vivent au niveau du cluster. <code>pg_dumpall --globals-only -f …globals-20261208.sql</code>, puis <code>chmod 600</code> sur les deux fichiers. <code>pg_restore -l</code> liste le contenu d\'une archive sans rien restaurer.',
    'Sur <code>sql-rec01</code>, l\'ordre compte : d\'abord <code>psql -f …globals-20261208.sql</code> (l\'erreur « role "postgres" already exists » est normale), ensuite <code>createdb -O bil_owner billetterie_test</code>.',
    '<code>pg_restore -d billetterie_test -j 4 /mnt/pgsauve/logique/billetterie-20261208.dump</code>. Une archive de PostgreSQL 17 se restaure sans souci dans PostgreSQL 18, mais pas les statistiques : <code>vacuumdb --analyze-only -d billetterie_test</code>.',
  ],
  solution: {
    'sql-bil01': `sudo -iu postgres
psql -d billetterie -c "SELECT pg_size_pretty(pg_database_size('billetterie'))"
pg_dump -Fc -d billetterie -f /mnt/pgsauve/logique/billetterie-20261208.dump
pg_dumpall --globals-only -f /mnt/pgsauve/logique/globals-20261208.sql
chmod 600 /mnt/pgsauve/logique/billetterie-20261208.dump /mnt/pgsauve/logique/globals-20261208.sql
ls -l /mnt/pgsauve/logique
pg_restore -l /mnt/pgsauve/logique/billetterie-20261208.dump | head -20
grep -c "CREATE ROLE" /mnt/pgsauve/logique/globals-20261208.sql
exit`,
    'sql-rec01': `sudo -iu postgres
psql -f /mnt/pgsauve/logique/globals-20261208.sql
createdb -O bil_owner billetterie_test
pg_restore -d billetterie_test -j 4 /mnt/pgsauve/logique/billetterie-20261208.dump
vacuumdb --analyze-only -d billetterie_test
psql -d billetterie_test -c "SELECT match_id, count(*) FROM vente.billet GROUP BY match_id ORDER BY 1"
psql -d billetterie_test -c "\\dt vente.*"
exit` },
},
// ================================================================================================ 4
{
  id: 'db-4', n: 4, title: 'Archivage des WAL et sauvegarde de base', level: 'Intermédiaire', mins: 30,
  routers: { 'sql-bil01': {} }, firstWindow: 't:sql-bil01',
  brief: `<p>Mercredi 9 décembre. Le <code>pg_dump</code> d'hier donne une photo par nuit : si la base tombe à 18 h, on perd la journée de ventes. Karim veut un objectif de perte de données (RPO) de quelques minutes.</p>
<p>Sur <code>sql-bil01</code>, mets en place la sauvegarde <b>physique continue</b> :</p>
<ul><li>activer l'archivage des journaux (<code>archive_mode</code>) vers <code>/mnt/pgsauve/wal</code>, sans jamais écraser un segment déjà archivé ;</li><li>prouver que l'archivage fonctionne (un segment archivé, plus d'échec depuis) ;</li><li>prendre une sauvegarde de base au format plain, WAL inclus, dans <code>/mnt/pgsauve/base/</code> ;</li><li>la vérifier avec l'outil prévu pour.</li></ul>
<p>Attention : le répertoire <code>wal</code> a été créé hier par Ondalis, regarde ses droits avant de te lancer.</p>`,
  objectives: [
    { t: 'archive_mode = on en vigueur (redémarrage fait)', c: L => eff(L, 'sql-bil01', 'archive_mode') === 'on' },
    { t: 'archive_command copie vers /mnt/pgsauve/wal sans écraser (test ! -f)', c: L => { const v = eff(L, 'sql-bil01', 'archive_command') || ''; return /test ! -f \/mnt\/pgsauve\/wal\/%f/.test(v) && /\/mnt\/pgsauve\/wal\/%f\s*$/.test(v); } },
    { t: 'Archivage opérationnel : au moins un segment archivé, aucun échec depuis', c: L => { const c = A.cl(L, 'sql-bil01'); return c.arch.n > 0 && (!c.arch.lastFT || c.arch.lastT > c.arch.lastFT) && Object.values(L.nfs).some(n => n.meta && n.meta.wal); } },
    { t: 'Sauvegarde de base plain avec WAL et backup_manifest dans /mnt/pgsauve/base/', c: L => Object.keys(L.nfs).some(k => /^\/mnt\/pgsauve\/base\/[^/]+\/backup_manifest$/.test(k) && L.nfs[k].meta && L.nfs[k].meta.manifest && L.nfs[k].meta.manifest.wal && L.nfs[k].meta.manifest.sysid === bil(L).sysid && L.nfs[k.replace('backup_manifest', 'PG_VERSION')]) },
    { t: 'Sauvegarde vérifiée avec pg_verifybackup', c: L => A.ev(L, 'verifybackup', e => /^\/mnt\/pgsauve\/base\//.test(e.D) && e.ok) },
  ],
  hints: [
    '<code>ls -ld /mnt/pgsauve/wal</code> : si le répertoire appartient à root en 755, le serveur (qui tourne sous <code>postgres</code>) ne pourra rien y écrire. <code>sudo chown postgres:postgres</code> puis <code>sudo chmod 700</code>.',
    'Sur Debian, la configuration vit dans <code>/etc/postgresql/17/main/</code> ; le dossier <code>conf.d/</code> est inclus. Écris-y un <code>archive.conf</code> (en tant que postgres) avec <code>archive_mode = on</code> et <code>archive_command = \'test ! -f /mnt/pgsauve/wal/%f &amp;&amp; cp %p /mnt/pgsauve/wal/%f\'</code>.',
    '<code>archive_mode</code> exige un redémarrage : <code>sudo systemctl restart postgresql@17-main</code>. Puis force un changement de segment (<code>SELECT pg_switch_wal();</code>) et regarde <code>pg_stat_archiver</code>.',
    'Sauvegarde de base en tant que postgres : <code>pg_basebackup -D /mnt/pgsauve/base/20261209T1615 -Fp -Xs -P -c fast</code>, puis <code>pg_verifybackup /mnt/pgsauve/base/20261209T1615</code>.',
  ],
  solution: { 'sql-bil01': `sudo -iu postgres
psql -c "SHOW archive_mode"
psql -c "SHOW wal_level"
ls -ld /mnt/pgsauve/wal
exit
sudo chown postgres:postgres /mnt/pgsauve/wal
sudo chmod 700 /mnt/pgsauve/wal
sudo -iu postgres
cat > /etc/postgresql/17/main/conf.d/archive.conf <<'EOF'
# Archivage continu des journaux vers repo01
archive_mode = on
archive_command = 'test ! -f /mnt/pgsauve/wal/%f && cp %p /mnt/pgsauve/wal/%f'
EOF
exit
sudo systemctl restart postgresql@17-main
sudo -iu postgres
psql -c "SELECT pg_switch_wal()"
psql -c "SELECT archived_count, last_archived_wal, failed_count, last_failed_wal FROM pg_stat_archiver"
ls -l /mnt/pgsauve/wal
pg_basebackup -D /mnt/pgsauve/base/20261209T1615 -Fp -Xs -P -c fast -l "base du 9 decembre"
pg_verifybackup /mnt/pgsauve/base/20261209T1615
cat /mnt/pgsauve/base/20261209T1615/backup_label
exit` },
},
// ================================================================================================ 5
{
  id: 'db-5', n: 5, title: 'Restauration à 14 h 31 : le DELETE du match 112', level: 'Intermédiaire', mins: 40,
  routers: { 'sql-bil01': {}, 'sql-bil02': {} }, solOrder: ['sql-bil01', 'sql-bil02'], firstWindow: 't:sql-bil01',
  brief: `<p>Jeudi 10 décembre, 15 h 05. Sofiane, en voulant purger des billets de test, a lancé un <code>DELETE</code> sans la bonne condition : <b>tous les billets du match 112</b> (samedi, FC Nantais) ont disparu de la production. Les ventes continuent pour les autres matchs : <b>pas question de restaurer toute la base</b> par-dessus.</p>
<p>Méthode : retrouve l'heure exacte de l'erreur, reconstruis sur <code>sql-bil02</code> (serveur PostgreSQL 17 vide livré par Ondalis) une copie de la base <b>juste avant</b> le <code>DELETE</code> à partir de la sauvegarde de base de 2 h 15 et des WAL archivés, extrais-en les billets du match 112 et réinjecte-les dans <code>sql-bil01</code>.</p>
<ul><li>La copie ne doit pas archiver ses propres journaux dans le dépôt de production.</li><li>L'export contient des données clients : aucun fichier ne doit traîner une fois le travail fini.</li></ul>`,
  objectives: [
    { t: 'sql-bil02 démarre sur une copie de la billetterie (même identifiant système que sql-bil01)', c: L => { const s = st(L, 'sql-bil02'); return on(L, 'sql-bil02') && !!s && s.sysid === bil(L).sysid; } },
    { t: 'Copie arrêtée avant le DELETE de 14:32:07 et après la dernière vente (18 437 billets du match 112)', c: L => { const s = st(L, 'sql-bil02'); return !!s && s.sysid === bil(L).sysid && s.dbs.billetterie && s.dbs.billetterie.rels['vente.billet'].groups[112] === 18437; } },
    { t: 'Copie promue : ouverte en écriture sur une nouvelle timeline', c: L => { const c = A.cl(L, 'sql-bil02'); return !!c && c.running && c.mode === 'primary' && c.live.tli >= 2 && c.live.sysid === bil(L).sysid; } },
    { t: 'La copie n\'archive pas dans /mnt/pgsauve/wal (archive_mode = off sur sql-bil02)', c: L => { const c = A.cl(L, 'sql-bil02'); return !!c && c.running && c.live.sysid === bil(L).sysid && PG.setting(c, 'archive_mode') === 'off' && !Object.values(L.nfs).some(n => n.meta && n.meta.wal && n.meta.wal.tli >= 2); } },
    { t: 'Les 18 437 billets du match 112 sont de retour sur sql-bil01, ventes du jour conservées', c: L => { const g = rel(L, 'sql-bil01', 'vente.billet').groups; return g[112] === 18437 && g[114] === 8420; } },
    { t: 'Export CSV supprimé de sql-bil01 et de sql-bil02 une fois réinjecté', c: L => A.ev(L, 'copyin') && !hostsHave(L, /\.csv$/) && !Object.values(L.nfs).some(n => n.meta && n.meta.csv) },
  ],
  hints: [
    'Sur <code>sql-bil01</code>, le journal du serveur trace les modifications (<code>log_statement = mod</code>) : <code>grep DELETE /var/log/postgresql/postgresql-17-main.log</code> donne l\'heure à la milliseconde. Regarde aussi <code>pg_stat_archiver</code> : le segment en cours n\'est pas encore archivé, <code>SELECT pg_switch_wal();</code> le pousse dans le dépôt.',
    'Sur <code>sql-bil02</code> : arrête le cluster (<code>sudo systemctl stop postgresql@17-main</code>), puis en tant que postgres mets l\'ancien répertoire de côté (<code>mv … main.vide</code>), recrée <code>main</code> en 700 et copie la sauvegarde : <code>cp -a /mnt/pgsauve/base/20261210T0215/. /var/lib/postgresql/17/main/</code>.',
    'Crée <code>/etc/postgresql/17/main/conf.d/pitr.conf</code> avec <code>restore_command = \'cp /mnt/pgsauve/wal/%f %p\'</code>, <code>recovery_target_time = \'2026-12-10 14:32:00+01\'</code>, <code>recovery_target_action = \'promote\'</code> et <code>archive_mode = off</code>, puis <code>touch …/main/recovery.signal</code> et démarre le service. Lis la fin du journal.',
    'Export puis transfert : <code>psql -d billetterie -c "\\copy (SELECT * FROM vente.billet WHERE match_id = 112) TO \'/tmp/billets-112.csv\' WITH (FORMAT csv, HEADER)"</code>, <code>scp /tmp/billets-112.csv sql-bil01:/tmp/</code>. Sur sql-bil01 : <code>\\copy vente.billet FROM \'/tmp/billets-112.csv\' WITH (FORMAT csv, HEADER)</code>, puis supprime les deux fichiers.',
  ],
  solution: {
    'sql-bil01': `grep DELETE /var/log/postgresql/postgresql-17-main.log
sudo -iu postgres
psql -d billetterie -c "SELECT match_id, count(*) FROM vente.billet GROUP BY match_id ORDER BY 1"
psql -c "SELECT last_archived_wal, last_archived_time FROM pg_stat_archiver"
psql -c "SELECT pg_switch_wal()"
psql -c "SELECT last_archived_wal, last_archived_time FROM pg_stat_archiver"
ls /mnt/pgsauve/base
exit`,
    'sql-bil02': `pg_lsclusters
sudo systemctl stop postgresql@17-main
sudo -iu postgres
mv /var/lib/postgresql/17/main /var/lib/postgresql/17/main.vide
mkdir -m 700 /var/lib/postgresql/17/main
cp -a /mnt/pgsauve/base/20261210T0215/. /var/lib/postgresql/17/main/
cat > /etc/postgresql/17/main/conf.d/pitr.conf <<'EOF'
# Restauration à un instant donné : juste avant le DELETE de 14:32:07
restore_command = 'cp /mnt/pgsauve/wal/%f %p'
recovery_target_time = '2026-12-10 14:32:00+01'
recovery_target_action = 'promote'
archive_mode = off
EOF
touch /var/lib/postgresql/17/main/recovery.signal
exit
sudo systemctl start postgresql@17-main
tail -n 25 /var/log/postgresql/postgresql-17-main.log
sudo -iu postgres
psql -d billetterie -c "SELECT count(*), max(vendu_le) FROM vente.billet WHERE match_id = 112"
psql -d billetterie -c "\\copy (SELECT * FROM vente.billet WHERE match_id = 112) TO '/tmp/billets-112.csv' WITH (FORMAT csv, HEADER)"
exit
wc -l /tmp/billets-112.csv
scp /tmp/billets-112.csv sql-bil01:/tmp/
sudo rm /tmp/billets-112.csv
ssh sql-bil01 "sudo -u postgres psql -d billetterie -c \\"\\\\copy vente.billet FROM '/tmp/billets-112.csv' WITH (FORMAT csv, HEADER)\\""
ssh sql-bil01 "sudo -u postgres psql -d billetterie -c 'SELECT match_id, count(*) FROM vente.billet GROUP BY match_id ORDER BY 1'"
ssh sql-bil01 rm /tmp/billets-112.csv
ssh sql-bil01 ls /tmp`,
  },
},
// ================================================================================================ 6
{
  id: 'db-6', n: 6, title: 'SQL Server : la chaîne jusqu\'à 10 h 47', level: 'Avancé', mins: 40,
  routers: { 'SRV-ERP01': {} }, firstWindow: 't:SRV-ERP01',
  brief: `<p>Mardi 15 décembre, 11 h 05. Le script de mise à jour des tarifs, lancé à 10 h 47 sous <code>AURORA\\svc-erp</code>, a mis à <b>0 €</b> le prix hors taxe de tous les maillots dans l'ERP (<code>ERP_AURORA</code>, SQL Server 2022 sur <code>SRV-ERP01</code>). La boutique en ligne vend des maillots gratuits. Entre-temps, à 10 h 52, Nora, responsable de la boutique, a corrigé à la main le prix du ballon officiel : cette modification doit survivre.</p>
<p>L'ERP est en modèle de récupération complet, avec une complète le dimanche, une différentielle chaque nuit et une sauvegarde du journal toutes les heures sur <code>\\\\SRV-BACKUP01\\SQL$</code>.</p>
<ul><li>Restaure une copie <code>ERP_AURORA_RESTO</code> arrêtée entre 10 h 40 et 10 h 47, avec la chaîne la plus courte, sans toucher aux fichiers de la production (<code>D:\\Restore</code> est prévu pour ça) ;</li><li>rétablis en production les prix des maillots depuis cette copie ;</li><li>au passage, la base <code>Stocks_Boutique</code> est en récupération simple : passe-la en complet et amorce sa chaîne de sauvegardes, avec une complète vérifiée.</li></ul>`,
  objectives: [
    { t: 'ERP_AURORA_RESTO en ligne, arrêtée entre 10:40 et 10:47:12 (prix des maillots non nuls)', c: L => { const d = A.msdb(L, 'SRV-ERP01', 'ERP_AURORA_RESTO'); return !!d && d.state === 'ONLINE' && d.restoredAt >= T(2026, 12, 15, 10, 40) && d.restoredAt < INCIDENT && art(L, 'SRV-ERP01', 'ERP_AURORA_RESTO').filter(a => a.Categorie === 'Maillots').every(a => a.PrixHT > 0); } },
    { t: 'Chaîne courte : complète du dimanche, différentielle de la nuit, puis journaux du matin', c: L => { const r = L.erp.restores.filter(x => x.dest === 'ERP_AURORA_RESTO'); return r.some(x => x.type === 'I') && r.filter(x => x.type === 'L').length <= 12 && r.some(x => x.type === 'D'); } },
    { t: 'Fichiers de la copie distincts de ceux de la production, ERP_AURORA intacte et en ligne', c: L => { const p = A.msdb(L, 'SRV-ERP01', 'ERP_AURORA'), d = A.msdb(L, 'SRV-ERP01', 'ERP_AURORA_RESTO'); return !!d && p.state === 'ONLINE' && d.files.every(f => !p.files.some(g => g.phys.toLowerCase() === f.phys.toLowerCase())); } },
    { t: 'Prix des maillots rétablis en production, correction de 10 h 52 sur le ballon conservée', c: L => { const a = art(L, 'SRV-ERP01', 'ERP_AURORA'); return a.filter(x => x.Categorie === 'Maillots').every(x => x.PrixHT === ORIG[x.ArticleId]) && (a.find(x => x.ArticleId === 1007) || {}).PrixHT === 23.25; } },
    { t: 'Stocks_Boutique en récupération complète, sauvegarde complète avec CHECKSUM prise après la bascule', c: L => { const d = A.msdb(L, 'SRV-ERP01', 'Stocks_Boutique'); return !!d && d.recov === 'FULL' && L.erp.backups.some(b => b.db === 'Stocks_Boutique' && b.type === 'D' && b.checksum && b.start >= (d.recovSince || Infinity)); } },
    { t: 'Chaîne amorcée : une sauvegarde du journal de Stocks_Boutique après cette complète', c: L => { const d = A.msdb(L, 'SRV-ERP01', 'Stocks_Boutique'); const f = L.erp.backups.filter(b => b.db === 'Stocks_Boutique' && b.type === 'D' && b.start >= (d.recovSince || Infinity)); return f.length > 0 && L.erp.backups.some(b => b.db === 'Stocks_Boutique' && b.type === 'L' && b.start > f[0].start); } },
    { t: 'Sauvegarde complète de Stocks_Boutique vérifiée (RESTORE VERIFYONLY … WITH CHECKSUM)', c: L => A.ev(L, 'verifyonly', e => { const b = L.erp.backups.find(x => x.id === e.id); return !!b && b.db === 'Stocks_Boutique' && b.type === 'D' && e.checksum; }) },
  ],
  hints: [
    'Commence par l\'inventaire : <code>Get-DbaDbBackupHistory -SqlInstance SRV-ERP01 -Database ERP_AURORA -Last</code> donne la chaîne la plus courte (complète, différentielle, journaux). <code>sqlcmd -S SRV-ERP01 -E</code> ouvre une session ; chaque lot se termine par <code>GO</code>.',
    '<code>RESTORE FILELISTONLY</code> donne les noms logiques (<code>ERP_AURORA</code>, <code>ERP_AURORA_log</code>). Sans <code>MOVE</code>, SQL Server voudrait écraser les fichiers de la production : il refuse (erreur 1834). Restaure la complète <code>WITH NORECOVERY, MOVE … TO N\'D:\\Restore\\…\'</code>.',
    'Enchaîne la différentielle du 15 à 1 h, puis les journaux de 2 h à 10 h, tous en <code>NORECOVERY</code>. Le journal de 11 h contient 10 h 47 : <code>WITH STOPAT = N\'2026-12-15T10:47:00\', RECOVERY</code>. Oublier <code>NORECOVERY</code> en route ouvre la base trop tôt et casse la suite.',
    'Réparation ciblée : <code>UPDATE a SET a.PrixHT = r.PrixHT FROM ERP_AURORA.dbo.Article AS a INNER JOIN ERP_AURORA_RESTO.dbo.Article AS r ON r.ArticleId = a.ArticleId WHERE a.Categorie = N\'Maillots\' AND a.PrixHT = 0;</code> Pour Stocks_Boutique : <code>ALTER DATABASE … SET RECOVERY FULL</code>, <code>BACKUP DATABASE … WITH CHECKSUM, COMPRESSION</code>, <code>RESTORE VERIFYONLY … WITH CHECKSUM</code>, puis <code>BACKUP LOG</code>.',
  ],
  solution: { 'SRV-ERP01': [
    'Get-DbaDbBackupHistory -SqlInstance SRV-ERP01 -Database ERP_AURORA -Last',
    'sqlcmd -S SRV-ERP01 -E',
    'SELECT name, recovery_model_desc, state_desc FROM sys.databases;',
    'GO',
    'SELECT ArticleId, Libelle, PrixHT FROM ERP_AURORA.dbo.Article WHERE Categorie = N\'Maillots\';',
    'GO',
    `RESTORE FILELISTONLY FROM DISK = N'${ERPF}';`,
    'GO',
    `RESTORE DATABASE [ERP_AURORA_RESTO] FROM DISK = N'${ERPF}'`,
    "WITH NORECOVERY, MOVE N'ERP_AURORA' TO N'D:\\Restore\\ERP_AURORA_RESTO.mdf', MOVE N'ERP_AURORA_log' TO N'D:\\Restore\\ERP_AURORA_RESTO_log.ldf', STATS = 25;",
    `RESTORE DATABASE [ERP_AURORA_RESTO] FROM DISK = N'${ERPD}' WITH NORECOVERY;`,
    ...[2, 3, 4, 5, 6, 7, 8, 9, 10].map(h => `RESTORE LOG [ERP_AURORA_RESTO] FROM DISK = N'${ERPL(h)}' WITH NORECOVERY;`),
    `RESTORE LOG [ERP_AURORA_RESTO] FROM DISK = N'${ERPL(11)}' WITH STOPAT = N'2026-12-15T10:47:00', RECOVERY;`,
    'GO',
    'SELECT ArticleId, Libelle, PrixHT FROM ERP_AURORA_RESTO.dbo.Article WHERE Categorie = N\'Maillots\';',
    'GO',
    'UPDATE a SET a.PrixHT = r.PrixHT',
    'FROM ERP_AURORA.dbo.Article AS a INNER JOIN ERP_AURORA_RESTO.dbo.Article AS r ON r.ArticleId = a.ArticleId',
    'WHERE a.Categorie = N\'Maillots\' AND a.PrixHT = 0;',
    'GO',
    'SELECT ArticleId, Libelle, PrixHT FROM ERP_AURORA.dbo.Article WHERE ArticleId IN (1001, 1005, 1007);',
    'GO',
    'ALTER DATABASE [Stocks_Boutique] SET RECOVERY FULL WITH NO_WAIT;',
    `BACKUP DATABASE [Stocks_Boutique] TO DISK = N'${BK}Stocks_Boutique\\FULL\\SRV-ERP01_Stocks_Boutique_FULL_20261215_111500.bak' WITH CHECKSUM, COMPRESSION, STATS = 25;`,
    'GO',
    `RESTORE VERIFYONLY FROM DISK = N'${BK}Stocks_Boutique\\FULL\\SRV-ERP01_Stocks_Boutique_FULL_20261215_111500.bak' WITH CHECKSUM;`,
    'GO',
    `BACKUP LOG [Stocks_Boutique] TO DISK = N'${BK}Stocks_Boutique\\LOG\\SRV-ERP01_Stocks_Boutique_LOG_20261215_112000.trn' WITH CHECKSUM, COMPRESSION;`,
    'GO',
    'SELECT name, recovery_model_desc, log_reuse_wait_desc FROM sys.databases WHERE database_id > 4;',
    'GO',
    'EXIT',
  ].join('\n') },
},
// ================================================================================================ 7
{
  id: 'db-7', n: 7, title: 'Une réplique en flux chez Ondalis', level: 'Avancé', mins: 35,
  routers: { 'sql-bil01': {}, 'sql-bil02': {} }, solOrder: ['sql-bil01', 'sql-bil02'], firstWindow: 't:sql-bil01',
  brief: `<p>Mercredi 16 décembre. La restauration du 10 a prouvé une chose : reconstruire une copie prend une heure. Pour la finale de samedi, Karim veut une <b>réplique tenue à jour en continu</b> sur <code>sql-bil02</code>, chez Ondalis, prête à être promue si le siège tombe.</p>
<ul><li>sur <code>sql-bil01</code> : un rôle <code>replicator</code> dédié (mot de passe <code>Repl1c-Ondalis-26</code>), autorisé en réplication depuis <code>10.60.10.21</code> seulement, et un slot physique <code>sql_bil02</code> ;</li><li>sur <code>sql-bil02</code> : la copie du 10 décembre ne sert plus. Reconstruis le serveur en réplique, avec un fichier de mots de passe propre plutôt qu'un secret en clair dans la configuration ;</li><li>vérifie côté primaire que la réplique reçoit le flux.</li></ul>
<p>Un piège t'attend dans la configuration laissée par la restauration du 10 décembre.</p>`,
  objectives: [
    { t: 'Rôle replicator : LOGIN, REPLICATION, mot de passe, non superutilisateur', c: L => { const R = A.role(L, 'sql-bil01', 'replicator'); return !!R && R.login && R.repl && !!R.pw && !R.super; } },
    { t: 'pg_hba.conf de sql-bil01 rechargé : réplication de replicator depuis 10.60.10.21/32 uniquement', c: L => { const r = A.hba(L, 'sql-bil01', { ip: '10.60.10.21', ssl: true, repl: true, user: 'replicator' }); const o = A.hba(L, 'sql-bil01', { ip: '10.60.10.31', ssl: true, repl: true, user: 'replicator' }); return !!r && r.method === 'scram-sha-256' && r.addr === '10.60.10.21/32' && (!o || o.method === 'reject'); } },
    { t: 'Slot physique sql_bil02 créé sur sql-bil01 et actif', c: L => { const s = bil(L).slots.sql_bil02; return !!s && s.active; } },
    { t: 'Fichier ~postgres/.pgpass de sql-bil02 : entrée replicator, droits 0600', c: L => { const f = A.file(L, 'sql-bil02', '/var/lib/postgresql/.pgpass'); return !!f && (f.m & 0o777) === 0o600 && /:replication:replicator:/.test(f.b || '') && f.o === 'postgres'; } },
    { t: 'sql-bil02 en réplique (standby.signal) qui reçoit le flux de sql-bil01', c: L => { const c = A.cl(L, 'sql-bil02'); return !!c && c.running && c.mode === 'standby' && c.recv && c.recv.status === 'streaming' && c.live.sysid === bil(L).sysid && !!A.file(L, 'sql-bil02', c.data + '/standby.signal'); } },
    { t: 'Réplication constatée depuis le primaire (pg_stat_replication : streaming)', c: L => A.ev(L, 'sql', e => e.host === 'sql-bil01' && /pg_stat_replication/i.test(e.q) && e.n > 0 && JSON.stringify(e.rows).includes('streaming')) },
  ],
  hints: [
    'Sur sql-bil01, en tant que postgres dans <code>psql</code> : <code>CREATE ROLE replicator WITH LOGIN REPLICATION;</code>, <code>\\password replicator</code>, puis <code>SELECT pg_create_physical_replication_slot(\'sql_bil02\');</code>. Le mot-clé <code>replication</code> de <code>pg_hba.conf</code> ne correspond à aucune base : il désigne les connexions de réplication.',
    'Sur sql-bil02, regarde <code>/etc/postgresql/17/main/conf.d/</code> : <code>pitr.conf</code> contient encore <code>recovery_target_time</code>. Laissé en place, il ferait refuser le démarrage de la réplique (« requested recovery stop point is before consistent recovery point »). Supprime-le.',
    'Arrête le service, puis en tant que postgres vide le répertoire de données (<code>rm -rf /var/lib/postgresql/17/main</code>) : <code>pg_basebackup</code> refuse un répertoire non vide. Écris <code>~/.pgpass</code> (<code>10.20.10.21:5432:replication:replicator:…</code>) et <code>chmod 600</code> : avec d\'autres droits, libpq l\'ignore.',
    '<code>pg_basebackup -h 10.20.10.21 -U replicator -D /var/lib/postgresql/17/main -X stream -S sql_bil02 -R -P -c fast</code> : <code>-R</code> écrit <code>standby.signal</code> et <code>primary_conninfo</code>. Démarre le service, puis sur sql-bil01 : <code>SELECT client_addr, state, sync_state, replay_lag FROM pg_stat_replication;</code>.',
  ],
  solution: {
    'sql-bil01': `sudo -iu postgres
psql
CREATE ROLE replicator WITH LOGIN REPLICATION;
\\password replicator
Repl1c-Ondalis-26
Repl1c-Ondalis-26
SELECT pg_create_physical_replication_slot('sql_bil02');
SHOW max_wal_senders;
\\q
cat >> /etc/postgresql/17/main/pg_hba.conf <<'EOF'
# Réplique de secours chez Ondalis (sql-bil02)
hostssl replication     replicator      10.60.10.21/32          scram-sha-256
EOF
psql -c "SELECT pg_reload_conf()"
exit`,
    'sql-bil02': `pg_lsclusters
sudo ls /etc/postgresql/17/main/conf.d
sudo cat /etc/postgresql/17/main/conf.d/pitr.conf
sudo systemctl stop postgresql@17-main
sudo -iu postgres
rm /etc/postgresql/17/main/conf.d/pitr.conf
rm -rf /var/lib/postgresql/17/main
echo "10.20.10.21:5432:replication:replicator:Repl1c-Ondalis-26" > ~/.pgpass
chmod 600 ~/.pgpass
pg_basebackup -h 10.20.10.21 -U replicator -D /var/lib/postgresql/17/main -X stream -S sql_bil02 -R -P -c fast
ls /var/lib/postgresql/17/main
exit
sudo systemctl start postgresql@17-main
pg_lsclusters
sudo tail -n 6 /var/log/postgresql/postgresql-17-main.log
ssh sql-bil01 "sudo -u postgres psql -x -c 'SELECT client_addr, application_name, state, sync_state, replay_lag FROM pg_stat_replication'"
ssh sql-bil01 "sudo -u postgres psql -c 'SELECT slot_name, active, wal_status FROM pg_replication_slots'"`,
  },
},
// ================================================================================================ 8
{
  id: 'db-8', n: 8, title: 'La veille de la finale', level: 'Avancé', mins: 45,
  routers: { 'sql-bil01': {}, 'SRV-ERP01': {}, 'SRV-ERP02': {} }, solOrder: ['sql-bil01', 'SRV-ERP02', 'SRV-ERP01'], firstWindow: 't:sql-bil01',
  brief: `<p>Vendredi 18 décembre, 22 h 41. Demain, 35 000 spectateurs pour la finale de coupe. Hugo t'appelle : la billetterie « tourne dans le vide », les achats restent bloqués. Côté ERP, la supervision signale le journal d'<code>ERP_AURORA</code> plein à 96 %. Et l'audit de mardi attend toujours que <code>AURORA\\svc-erp</code> perde ses droits d'administrateur.</p>
<p>Remets tout d'aplomb avant minuit, dans le bon ordre :</p>
<ul><li><b>billetterie</b> : débloque les ventes sans couper l'application, empêche que ça recommence, libère le disque de <code>pg_wal</code> et nettoie <code>vente.billet</code> ;</li><li><b>ERP</b> : resynchronise le groupe de disponibilité <code>AG-ERP</code>, puis libère le journal ;</li><li><b>droits</b> : <code>AURORA\\svc-erp</code> n'est plus <code>sysadmin</code> nulle part, mais l'ERP garde ses accès en lecture et écriture.</li></ul>`,
  objectives: [
    { t: 'Billetterie débloquée : plus d\'attente de verrou ni de transaction ouverte depuis plus de 15 min', c: L => { const c = A.cl(L, 'sql-bil01'); return c.act.every(a => !a.waitsFor) && !c.act.some(a => /idle in transaction/.test(a.state || '') && a.xact && L.now - a.xact > 15 * 60000); } },
    { t: 'bil_report : idle_in_transaction_session_timeout posé sur le rôle (entre 1 et 30 min)', c: L => { const R = A.role(L, 'sql-bil01', 'bil_report'); const v = R && R.cfg && R.cfg.idle_in_transaction_session_timeout; const m = v ? X.pval('idle_in_transaction_session_timeout', v, 17).ms : 0; return m >= 60000 && m <= 1800000; } },
    { t: 'Slot orphelin sql_bil03 supprimé, max_slot_wal_keep_size posé, pg_wal redescendu sous 8 Go', c: L => { const c = A.cl(L, 'sql-bil01'); const v = X.pval('max_slot_wal_keep_size', PG.setting(c, 'max_slot_wal_keep_size'), 17); return !bil(L).slots.sql_bil03 && v.kb > 0 && A.walGB(L, 'sql-bil01') < 8; } },
    { t: 'vente.billet nettoyée : moins de 5 % de lignes mortes', c: L => { const r = rel(L, 'sql-bil01', 'vente.billet'); return (r.dead || 0) < PG.rows(r) * 0.05; } },
    { t: 'AG-ERP : ERP_AURORA de nouveau synchronisée sur SRV-ERP02', c: L => !!L.ag && !L.ag.dbs.ERP_AURORA['SRV-ERP02'].suspended },
    { t: 'Journal d\'ERP_AURORA libéré (log_reuse_wait NOTHING, moins de 20 % utilisé)', c: L => { const d = A.msdb(L, 'SRV-ERP01', 'ERP_AURORA'); return A.logWait(L, 'SRV-ERP01', 'ERP_AURORA') === 'NOTHING' && d.logPct < 20; } },
    { t: 'AURORA\\svc-erp hors de sysadmin sur les deux répliques, db_datareader et db_datawriter dans ERP_AURORA', c: L => { const a = A.ms(L, 'SRV-ERP01').logins['AURORA\\svc-erp'], b = A.ms(L, 'SRV-ERP02').logins['AURORA\\svc-erp']; const u = Object.values(A.msdb(L, 'SRV-ERP01', 'ERP_AURORA').users).find(x => x.login === 'AURORA\\svc-erp'); return !!a && !!b && !a.roles.includes('sysadmin') && !b.roles.includes('sysadmin') && !!u && u.roles.includes('db_datareader') && u.roles.includes('db_datawriter'); } },
  ],
  hints: [
    'Billetterie : dans <code>psql -d billetterie</code>, croise <code>pg_stat_activity</code> et <code>pg_blocking_pids(pid)</code>. L\'<code>ALTER TABLE</code> de Sofiane attend, et les ventes attendent derrière lui : la cause est la session qui le bloque, ouverte depuis 21 h 02.',
    'Termine la session fautive avec <code>pg_terminate_backend(pid)</code>, puis <code>ALTER ROLE bil_report SET idle_in_transaction_session_timeout = \'10min\';</code>. Lance le <code>VACUUM (VERBOSE, ANALYZE) vente.billet</code> <b>après</b> : tant qu\'une vieille transaction est ouverte, les lignes mortes ne peuvent pas être retirées.',
    'Disque : <code>pg_replication_slots</code> montre <code>sql_bil03</code>, inactif depuis le 26 novembre, qui retient des dizaines de Go de WAL. <code>SELECT pg_drop_replication_slot(\'sql_bil03\');</code>, borne la rétention (<code>ALTER SYSTEM SET max_slot_wal_keep_size = \'20GB\';</code> + <code>pg_reload_conf()</code>) puis <code>CHECKPOINT;</code>.',
    'ERP : sur <code>SRV-ERP02</code>, <code>ALTER DATABASE [ERP_AURORA] SET HADR RESUME;</code> (tant que le mouvement est suspendu, <code>log_reuse_wait_desc</code> reste <code>AVAILABILITY_REPLICA</code>). Ensuite, sur SRV-ERP01, <code>BACKUP LOG</code>. Pour svc-erp : <code>CREATE USER … FOR LOGIN</code>, <code>ALTER ROLE db_datareader/db_datawriter ADD MEMBER</code>, puis <code>ALTER SERVER ROLE [sysadmin] DROP MEMBER</code> sur les deux serveurs.',
  ],
  solution: {
    'sql-bil01': `sudo -iu postgres
psql -d billetterie
SELECT pid, usename, application_name, state, now() - xact_start AS duree, wait_event_type, pg_blocking_pids(pid) AS bloque_par, left(query, 40) AS requete FROM pg_stat_activity WHERE datname = 'billetterie' ORDER BY xact_start;
SELECT pg_terminate_backend(61234);
ALTER ROLE bil_report SET idle_in_transaction_session_timeout = '10min';
SELECT count(*) FROM pg_stat_activity WHERE wait_event_type = 'Lock';
SELECT slot_name, active, wal_status, pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)) AS retenu FROM pg_replication_slots;
SELECT pg_drop_replication_slot('sql_bil03');
ALTER SYSTEM SET max_slot_wal_keep_size = '20GB';
SELECT pg_reload_conf();
CHECKPOINT;
VACUUM (VERBOSE, ANALYZE) vente.billet;
SELECT n_live_tup, n_dead_tup, last_vacuum FROM pg_stat_user_tables WHERE relname = 'billet';
\\q
df -h /var/lib/postgresql
exit`,
    'SRV-ERP02': [
      'sqlcmd -S SRV-ERP02 -E',
      'SELECT DB_NAME(database_id) AS base, synchronization_state_desc, is_suspended, suspend_reason_desc FROM sys.dm_hadr_database_replica_states;',
      'GO',
      'ALTER DATABASE [ERP_AURORA] SET HADR RESUME;',
      'GO',
      'ALTER SERVER ROLE [sysadmin] DROP MEMBER [AURORA\\svc-erp];',
      'GO',
      'EXIT',
    ].join('\n'),
    'SRV-ERP01': [
      'Get-DbaAgDatabase -SqlInstance SRV-ERP01',
      'sqlcmd -S SRV-ERP01 -E',
      'SELECT name, log_reuse_wait_desc FROM sys.databases WHERE name = N\'ERP_AURORA\';',
      'GO',
      `BACKUP LOG [ERP_AURORA] TO DISK = N'${BK}ERP_AURORA\\LOG\\SRV-ERP01_ERP_AURORA_LOG_20261218_225000.trn' WITH CHECKSUM, COMPRESSION;`,
      'GO',
      'USE [ERP_AURORA];',
      'CREATE USER [AURORA\\svc-erp] FOR LOGIN [AURORA\\svc-erp];',
      'ALTER ROLE [db_datareader] ADD MEMBER [AURORA\\svc-erp];',
      'ALTER ROLE [db_datawriter] ADD MEMBER [AURORA\\svc-erp];',
      'ALTER SERVER ROLE [sysadmin] DROP MEMBER [AURORA\\svc-erp];',
      'GO',
      'DBCC SQLPERF(LOGSPACE);',
      'GO',
      'EXIT',
    ].join('\n'),
  },
},
];
void ms;
G.LABS = LABS;
})(typeof window !== 'undefined' ? window : globalThis);

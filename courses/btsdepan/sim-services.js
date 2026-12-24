/* Uptime · Dépanner : incidents et problèmes (BTS SIO SISR) — simulateur, partie 6 : la chaîne de la billetterie.
   MariaDB sur srv-bdd01, l'application sur srv-web01, la sauvegarde de nuit, nc, puis l'état normal de chaque machine et les sondes.
   Une page de billetterie traverse vraiment nginx, l'application, le réseau et la base : si un maillon casse, le code d'erreur le dit. */
(function (G) {
'use strict';
const X = G.BDP;
const { BIN, C, KINDS, MB, SBIN, can, fmt, hash, installBins, isRoot, kids, mkProc, node, opts, pkg, pw, real, startUnit, svcOf } = X._;
const { DOC, UNIT, conf, enLink, ev, ip4, resolve, svcOn, target, unitTxt } = X;
const jlog = X.jlog, T = X.T, APP = '/etc/billetterie/billetterie.conf', CNF = '/etc/mysql/mariadb.conf.d/50-server.cnf', SAUV = '/var/backups/billetterie', SCR = '/usr/local/sbin/sauvegarde-billetterie.sh';

// ===================================================================== MariaDB
pkg('mariadb-server', '1:11.8.3-0+deb13u1', 'MariaDB database server binaries', [BIN + 'mariadb', BIN + 'mariadb-dump', BIN + 'mariadb-admin', SBIN + 'mariadbd'], { units: ['mariadb.service'], size: 61000 });
pkg('netcat-openbsd', '1.229-1', 'TCP/IP swiss army knife', [BIN + 'nc'], { size: 110 });
UNIT['mariadb.service'] = ['MariaDB 11.8.3 database server', 'man:mariadbd(8)', '/usr/sbin/mariadbd $MYSQLD_OPTS', 'multi-user.target'];
const plein = (L, H) => X.disk.diskFull(L, H, '/var/lib/mysql', 'mysql');
const mlog = (L, H, m, p = 6, pid) => { const d = X._.loc(L.now), h = `${fmt.iso(L.now)} ${String(d.getUTCHours()).padStart(2)}:${fmt.hms(L.now).slice(3)}`; jlog(L, H, 'mariadbd', `${h} 0 [${p <= 3 ? 'ERROR' : p === 4 ? 'Warning' : 'Note'}] ${m}`, p, { unit: 'mariadb.service', pid }); };
const bindAddr = H => (/^\s*bind-address\s*=\s*(\S+)/m.exec((node(H, CNF) || {}).c || '') || [0, '127.0.0.1'])[1];
KINDS['mariadb.service'] = { ident: 'mariadbd', start(L, H, name) {
  const pid = H.nextPid++; mlog(L, H, 'Starting MariaDB 11.8.3-MariaDB-0+deb13u1 from Debian source revision as process ' + pid, 6, pid);
  if (plein(L, H)) { mlog(L, H, 'InnoDB: Write to file ./ibtmp1 failed at offset 0, 1048576 bytes should have been written, only 0 were written. Operating system error number 28. Check that your OS and file system support files of this size. Check also that the disk is not full or a disk quota exceeded.', 3, pid); mlog(L, H, 'InnoDB: Error number 28 means \'No space left on device\'', 3, pid); mlog(L, H, 'Plugin \'InnoDB\' registration as a STORAGE ENGINE failed.', 3, pid); mlog(L, H, 'Unknown/unsupported storage engine: InnoDB', 3, pid); mlog(L, H, 'Aborting', 3, pid); return { ok: false, code: '1/FAILURE', exec: { pid, exe: '/usr/sbin/mariadbd', code: 1 } }; }
  const a = bindAddr(H); mlog(L, H, 'InnoDB: Completed initialization of buffer pool', 6, pid); mlog(L, H, `Server socket created on IP: '${a}', port: '3306'.`, 6, pid); mlog(L, H, '/usr/sbin/mariadbd: ready for connections.', 6, pid);
  const p = mkProc(H, { pid, user: 'mysql', cmd: '/usr/sbin/mariadbd', comm: 'mariadbd', svc: name, rss: 412000, mem: 5.1, ports: [{ proto: 'tcp', addr: a === '*' ? '0.0.0.0' : a, port: 3306 }] }); return { ok: true, pid: p.pid }; }, stop(L, H) { mlog(L, H, '/usr/sbin/mariadbd: Shutdown complete'); } };
const NOSOCK = 'ERROR 2002 (HY000): Can\'t connect to local server through socket \'/run/mysqld/mysqld.sock\' (2)\n';
C.mariadb = (c, a) => {
  const k = a.findIndex(x => /^-e/.test(x)), q = k < 0 ? null : a[k] === '-e' ? a[k + 1] || '' : a[k].slice(2); if (!svcOn(c.H, 'mariadb')) { c.err(NOSOCK); return 1; } if (!isRoot(c)) { c.err(`ERROR 1698 (28000): Access denied for user '${c.user}'@'localhost'\n`); return 1; }
  if (q == null) { c.err('(simulation) écris la question sur la même ligne : sudo mariadb -e "SHOW DATABASES;"\n'); return 1; } const s = q.trim().replace(/;$/, ''); ev(c.L, 'sql', { h: c.H.name, q: s });
  if (/^show\s+databases$/i.test(s)) c.out('+--------------------+\n| Database           |\n+--------------------+\n| billetterie        |\n| information_schema |\n| mysql              |\n| performance_schema |\n| sys                |\n+--------------------+\n'); else if (/^select\s+count\(\*\)\s+from\s+billetterie\.billets$/i.test(s)) c.out('+----------+\n| COUNT(*) |\n+----------+\n|   184233 |\n+----------+\n'); else if (/^select\s+max\(\w+\)\s+from\s+billetterie\.billets$/i.test(s)) c.out('+---------------------+\n| MAX(vendu_le)       |\n+---------------------+\n| 2028-04-06 21:58:41 |\n+---------------------+\n'); else { c.err('(simulation) ici, la base répond à SHOW DATABASES;, SELECT COUNT(*) FROM billetterie.billets; et SELECT MAX(vendu_le) FROM billetterie.billets;\n'); return 1; } return 0;
};
C['mariadb-admin'] = (c, a) => { if (!svcOn(c.H, 'mariadb')) { c.err('mariadb-admin: connect to server at \'localhost\' failed\nerror: \'Can\'t connect to local server through socket \'/run/mysqld/mysqld.sock\' (2)\'\nCheck that mariadbd is running and that the socket: \'/run/mysqld/mysqld.sock\' exists!\n'); return 1; } if (a.includes('ping')) { c.out('mysqld is alive\n'); return 0; } c.out('Uptime: 5120  Threads: 6  Questions: 48211  Slow queries: 0  Opens: 74  Open tables: 61  Queries per second avg: 9.416\n'); return 0; };
const dumpTxt = (t, ok = true) => `-- MariaDB dump 10.20-11.8.3-MariaDB, for debian-linux-gnu (x86_64)\n--\n-- Host: localhost    Database: billetterie\n-- ------------------------------------------------------\n-- Server version\t11.8.3-MariaDB-0+deb13u1\n\nCREATE TABLE \`billets\` (\n  \`id\` int(11) NOT NULL AUTO_INCREMENT,\n  \`match_id\` int(11) NOT NULL,\n  \`vendu_le\` datetime NOT NULL,\n  PRIMARY KEY (\`id\`)\n) ENGINE=InnoDB;\nINSERT INTO \`billets\` VALUES (1,12,'2024-08-03 10:12:44'),(2,12,'2024-08-03 10:13:02')${ok ? `; -- (simulation) contenu abrégé\n-- Dump completed on ${fmt.iso(t)} ${fmt.hms(t)}\n` : ',(3,12,\'2024-08-'}`;
C['mariadb-dump'] = (c, a) => { const db = a.filter(x => x[0] !== '-')[0]; if (!db) { c.err('Usage: mariadb-dump [OPTIONS] database [tables]\n'); return 1; } if (!svcOn(c.H, 'mariadb')) { c.err('mariadb-dump: Got error: 2002: "Can\'t connect to local server through socket \'/run/mysqld/mysqld.sock\' (2)" when trying to connect\n'); return 2; } if (!isRoot(c)) { c.err(`mariadb-dump: Got error: 1698: "Access denied for user '${c.user}'@'localhost'" when trying to connect\n`); return 2; } if (db !== 'billetterie') { c.err(`mariadb-dump: Got error: 1049: "Unknown database '${db}'" when selecting the database\n`); return 2; }
  const m = c.H.mounts[0], libre = X.disk.dfRow(c.H, m).avail; if (libre < 2.1e9) { c.out(dumpTxt(c.L.now, false)); c.err('mariadb-dump: Got errno 28 on write\n'); return 5; } c.out(dumpTxt(c.L.now)); return 0; };

// ===================================================================== l'application de billetterie (srv-web01)
UNIT['billetterie.service'] = ['Application de billetterie', 'https://intranet.aurora-sport.fr/billetterie', '/opt/billetterie/bin/billetterie', 'multi-user.target', 'User=billetterie\nEnvironmentFile=/etc/billetterie/billetterie.conf\nRestart=on-failure\n'];
const appConf = H => { const t = (node(H, APP) || {}).c || '', g = k => (new RegExp(`^${k}=(\\S+)`, 'm').exec(t) || [])[1]; return { host: g('DB_HOST'), port: +g('DB_PORT') || 3306, ecoute: +g('PORT') || 8080 }; };
function etatBase(L, H) {
  const a = appConf(H), er = (n, m) => ({ ok: false, n, msg: `(2003, "Can't connect to MySQL server on '${a.host}' (${m})")` }); if (!a.host) return er(-2, '[Errno -2] Name or service not known'); const r = resolve(L, H, a.host); if (!r) return er(-2, '[Errno -2] Name or service not known'); const f = X.net.flow(L, H, r.ip, { pr: 'tcp', dp: a.port }); if (!/^(ok|moi)$/.test(f.st)) return er(110, 'timed out');
  const B = target(L, H, r.ip), p = B && B.procs && B.procs.some(x => (x.ports || []).some(y => y.port === a.port && (y.addr === '0.0.0.0' || y.addr === r.ip))); return p ? { ok: true } : er(111, '[Errno 111] Connection refused');
}
const alog = (L, H, m, p = 6) => jlog(L, H, 'billetterie', m, p, { unit: 'billetterie.service', pid: (H.procs.find(x => x.comm === 'billetterie') || {}).pid });
KINDS['billetterie.service'] = { ident: 'billetterie', start(L, H, name) { const pid = H.nextPid++; if (!node(H, APP)) { jlog(L, H, 'systemd', `${name}: Failed to load environment files: No such file or directory`, 3, { unit: name, pid: 1 }); return { ok: false, result: 'resources' }; } const a = appConf(H); mkProc(H, { pid, user: 'billetterie', cmd: '/opt/billetterie/bin/billetterie', comm: 'billetterie', svc: name, rss: 88400, mem: 2.2, ports: [{ proto: 'tcp', addr: '127.0.0.1', port: a.ecoute }] }); jlog(L, H, 'billetterie', `INFO démarrage, écoute sur 127.0.0.1:${a.ecoute}, base ${a.host}:${a.port}`, 6, { unit: name, pid }); const b = etatBase(L, H); if (!b.ok) jlog(L, H, 'billetterie', `ERREUR base injoignable : ${b.msg}`, 3, { unit: name, pid }); return { ok: true, pid }; } };
// une demande transmise par nginx (ou curl en local) à un programme qui écoute sur la machine ; null : personne
X.appel = (L, H, host, port, path) => {
  const p = H.procs.find(x => (x.ports || []).some(y => y.port === port && y.proto === 'tcp') && x.comm === 'billetterie'); if (!p || !/^(127\.0\.0\.1|localhost)$/.test(host)) return null; const b = etatBase(L, H);
  if (!b.ok && !L.mute) alog(L, H, `ERREUR GET ${path} : ${b.msg}`, 3); if (/^\/sante\/?$/.test(path)) return { code: b.ok ? 200 : 503, type: 'application/json', body: b.ok ? '{"application":"ok","base":"ok"}\n' : `{"application":"ok","base":"injoignable","erreur":${b.n}}\n` };
  if (path !== '/') return { code: 404, type: 'text/html; charset=utf-8', body: '<h1>Page introuvable</h1>\n' }; return b.ok ? { code: 200, type: 'text/html; charset=utf-8', body: '<!DOCTYPE html>\n<html lang="fr">\n<head><title>Billetterie Aurora</title></head>\n<body>\n<h1>Billetterie Aurora</h1>\n<p>Prochain match : samedi 15 avril, 17 h. 4 212 places restantes.</p>\n</body>\n</html>\n' } : { code: 503, type: 'text/html; charset=utf-8', body: '<!DOCTYPE html>\n<html lang="fr">\n<head><title>Service indisponible</title></head>\n<body>\n<h1>La vente est momentanément indisponible</h1>\n<p>L\'application ne parvient pas à joindre ses données.</p>\n</body>\n</html>\n' };
};
// curl http://127.0.0.1:8080/… : l'application sans passer par nginx
const http0 = X.httpReq; X.httpReq = (L, D, url, res, ua) => { const m = /^(?:http:\/\/)?(127\.0\.0\.1|localhost):(\d+)(\/.*)?$/.exec(url); if (m && D.os === 'debian') { const u = X.appel(L, D, m[1], +m[2], m[3] || '/'); if (u) return Object.assign({ head: { Server: 'billetterie/3.4', 'Content-Type': u.type }, to: D.name, ip: '127.0.0.1', host: m[1], path: m[3] || '/' }, u); } return http0(L, D, url, res, ua); };
C.curl = (c, a) => { const o = opts(a, 'oHmw', { head: 'I', silent: 's', location: 'L', insecure: 'k', 'max-time': 'm' }), url = o.args[0]; if (!url) { c.err('curl: try \'curl --help\' for more information\n'); return 2; } let r = X.httpReq(c.L, c.H, url, n => resolve(c.L, c.H, n), 'curl/8.14.1'); if (o.f.has('L') && r.code === 301) r = X.httpReq(c.L, c.H, r.head.Location, n => resolve(c.L, c.H, n), 'curl/8.14.1'); if (r.err) { if (!o.f.has('s')) c.err(`curl: (${r.err}) ${r.msg}\n`); return r.err; } if (c.S) ev(c.L, 'http', { from: c.H.name, to: r.to, host: r.host, path: r.path, code: r.code }); c.out(o.f.has('I') ? `HTTP/1.1 ${r.code} ${X.REASON[r.code]}\n${Object.entries(r.head).map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n` : r.body); return 0; };
// nc -zv : un port précis répond-il ?
const PN = { 22: 'ssh', 53: 'domain', 80: 'http', 443: 'https', 3306: 'mysql' };
C.nc = (c, a) => { const o = opts(a, 'w'), [h, p] = o.args; if (!h || !p) { c.err('usage: nc [-46CDdFhklNnrStUuvZz] [-w timeout] [destination] [port]\n'); return 1; } if (!o.f.has('z')) { c.err('(simulation) ici, nc sert seulement à tester un port : nc -zv -w 3 machine port\n'); return 1; } const r = resolve(c.L, c.H, h); if (!r) { c.err(`nc: getaddrinfo for host "${h}" port ${p}: Name or service not known\n`); return 1; } const t = X.porte(c.L, c.H, r.ip, +p); if (c.S) ev(c.L, 'port', { h: c.H.name, ip: r.ip, port: +p, ok: t === 'ouvert' }); if (t === 'ouvert') { c.err(`Connection to ${h} (${r.ip}) ${p} port [tcp/${PN[p] || '*'}] succeeded!\n`); return 0; } c.err(`nc: connect to ${h} (${r.ip}) port ${p} (tcp) ${t === 'ferme' ? 'failed: Connection refused' : 'timed out: Operation now in progress'}\n`); return 1; };
// un port TCP vu d'une machine : 'ouvert', 'ferme' (la machine refuse) ou 'filtre' (aucune réponse)
X.porte = (L, D, ip, port) => { const f = X.net.flow(L, D, ip, { pr: 'tcp', dp: port }); if (!/^(ok|moi)$/.test(f.st)) return 'filtre'; if (X.LOIN[ip]) return port === 80 || port === 443 ? 'ouvert' : 'filtre'; const t = f.st === 'moi' ? D : f.to.h; if (!t) return port === 22 ? 'ouvert' : 'ferme'; if (t.procs) return t.procs.some(p => (p.ports || []).some(x => x.proto === 'tcp' && x.port === port && (f.st === 'moi' || x.addr !== '127.0.0.1'))) ? 'ouvert' : 'ferme'; return t.name === 'IMP-GUICHET' && port === 9100 ? 'ouvert' : 'filtre'; };

const doc = (n, short, use, fr, o = [], sec = 1) => { DOC[n] = { sec, short, use: [use], desc: short[0].toUpperCase() + short.slice(1) + '.', opts: o, fr }; };
doc('nc', 'arbitrary TCP and UDP connections and listens', 'nc -zv -w 3 destination port', 'nc -zv frappe à un port sans rien envoyer. succeeded : ouvert ; refused : la machine répond, mais aucun programme n\'écoute ; timed out : rien ne revient, un filtre ou un chemin coupé.', [['-z', 'scan for listening daemons, without sending any data'], ['-v', 'verbose output'], ['-w timeout', 'timeout for connects']]);
doc('curl', 'transfer a URL', 'curl [options] <url>', 'curl demande une page web. -I : seulement les en-têtes, donc le code de réponse.', [['-I, --head', 'show document info only'], ['-s, --silent', 'silent mode'], ['-L, --location', 'follow redirects']]);
doc('mariadb', 'the MariaDB command-line tool', 'mariadb [OPTIONS] [database]', 'mariadb -e "question" interroge la base et rend la main.', [['-e, --execute=name', 'execute command and quit']]);
doc('mariadb-dump', 'a database backup program', 'mariadb-dump [OPTIONS] database', 'mariadb-dump écrit toute la base en texte. On l\'envoie dans un fichier avec >. Une sauvegarde complète finit par « Dump completed ».', [['--single-transaction', 'dump all tables in one consistent snapshot']]);

// ===================================================================== les trois serveurs en état de marche
const F = (H, p, c, m = 0o644, u = 0, g = 0, mt) => { H.fs[p] = { t: 'f', m, u, g, c, mt: mt || H.boot - 20 * 864e5 }; }, D = (H, p, m = 0o755, u = 0, g = 0) => { H.fs[p] = { t: 'd', m, u, g, mt: H.boot - 20 * 864e5 }; }, Ln = (H, p, to) => { H.fs[p] = { t: 'l', m: 0o777, u: 0, g: 0, to, mt: H.boot - 20 * 864e5 }; };
const compte = (H, n, id) => { H.fs['/etc/passwd'].c += `${n}:x:${id}:${id}::/nonexistent:/usr/sbin/nologin\n`; H.fs['/etc/group'].c += `${n}:x:${id}:\n`; H.fs['/etc/shadow'].c += `${n}:!:20465::::::\n`; };
const unite = (H, u, on = true) => { H.fs['/usr/lib/systemd/system/' + u] = { t: 'f', m: 0o644, u: 0, g: 0, c: unitTxt(UNIT[u]), mt: H.boot - 40 * 864e5 }; if (on) enLink(H, u, H.boot - 40 * 864e5); };
const SCRIPT = `#!/bin/bash
# Sauvegarde de nuit de la base billetterie, lancée par cron à 2 h 30.
# Écrit par Ondalis, novembre 2027.
DEST=/var/backups/billetterie
JOUR=$(date +%F)
mariadb-dump --single-transaction billetterie > "$DEST/billetterie-$JOUR.sql"
echo "$JOUR sauvegarde terminée" >> /var/log/sauvegarde-billetterie.log
`;
const dump = (H, jour, ok = true) => { const [y, m, d] = jour.split('-').map(Number), t = Date.UTC(y, m - 1, d, 0, 34, 18); F(H, `${SAUV}/billetterie-${jour}.sql`, dumpTxt(t, ok), 0o640, 0, 0, t); };
X.S = { SCRIPT, SAUV, SCR, APP, CNF, F, D, Ln, dump, dumpTxt, unite,
  pose(L, H) {
    const old = L.boot - 40 * 864e5; installBins(H, 'netcat-openbsd', old); H.lect = { alternant: 1 };
    if (H.name === 'srv-dns01') { X.pose(L, H, 'kea-dhcp4-server'); X.pose(L, H, 'bind9'); F(H, '/etc/kea/kea-dhcp4.conf', T.kea()); F(H, '/etc/bind/named.conf.options', T.options()); F(H, '/etc/bind/named.conf.local', T.local()); F(H, '/etc/bind/db.aurora-sport.fr', T.zone()); F(H, '/etc/bind/db.10.10', T.rev()); F(H, '/etc/resolv.conf', 'search aurora-sport.fr\nnameserver 127.0.0.1\n'); H.mounts[0].target = 0.21; return; }
    F(H, '/etc/resolv.conf', 'search aurora-sport.fr\nnameserver 10.10.20.53\n');
    if (H.name === 'srv-web01') {
      X.pose(L, H, 'nginx'); delete H.fs['/etc/nginx/sites-enabled/default']; F(H, '/etc/nginx/sites-available/billetterie', T.site()); Ln(H, '/etc/nginx/sites-enabled/billetterie', '/etc/nginx/sites-available/billetterie'); F(H, '/etc/nginx/sites-available/intranet', T.intranet()); Ln(H, '/etc/nginx/sites-enabled/intranet', '/etc/nginx/sites-available/intranet');
      D(H, '/srv/intranet'); F(H, '/srv/intranet/index.html', '<!DOCTYPE html>\n<html lang="fr">\n<head><title>Intranet Aurora</title></head>\n<body><h1>Intranet Aurora</h1></body>\n</html>\n'); D(H, '/etc/ssl'); D(H, '/etc/ssl/certs'); D(H, '/etc/ssl/private', 0o710); for (const n of ['billetterie', 'intranet']) { F(H, `/etc/ssl/certs/${n}.crt`, '-----BEGIN CERTIFICATE-----\n(simulation)\n-----END CERTIFICATE-----\n'); F(H, `/etc/ssl/private/${n}.key`, '(simulation : clé privée masquée)\n', 0o640); }
      compte(H, 'billetterie', 990); D(H, '/etc/billetterie', 0o750, 0, 990); F(H, APP, '# Réglages de l\'application de billetterie\nPORT=8080\nDB_HOST=srv-bdd01.aurora-sport.fr\nDB_PORT=3306\nDB_USER=app_billets\n', 0o640, 0, 990); D(H, '/opt/billetterie'); D(H, '/opt/billetterie/bin'); H.fs['/opt/billetterie/bin/billetterie'] = { t: 'f', m: 0o755, u: 0, g: 0, c: '', bin: true, sz: 14680064, mt: old }; unite(H, 'billetterie.service'); H.mounts[0].target = 0.34; return;
    }
    installBins(H, 'mariadb-server', old); compte(H, 'mysql', 110); D(H, '/var/lib/mysql', 0o755, 110, 110); H.fs['/var/lib/mysql/ibdata1'] = { t: 'f', m: 0o660, u: 110, g: 110, c: '', bin: true, sz: 2.6 * 1024 * MB, mt: L.boot }; H.fs['/var/lib/mysql/ib_logfile0'] = { t: 'f', m: 0o660, u: 110, g: 110, c: '', bin: true, sz: 96 * MB, mt: L.boot }; D(H, '/var/lib/mysql/billetterie', 0o700, 110, 110); D(H, '/etc/mysql'); D(H, '/etc/mysql/mariadb.conf.d'); F(H, CNF, '[mariadbd]\nuser                    = mysql\ndatadir                 = /var/lib/mysql\nbind-address            = 10.10.20.90\nexpire_logs_days        = 10\n');
    unite(H, 'mariadb.service'); D(H, '/var/backups'); D(H, SAUV, 0o755); F(H, SCR, SCRIPT, 0o750); D(H, '/etc/cron.d'); F(H, '/etc/cron.d/sauvegarde-billetterie', '# Sauvegarde de la base billetterie, chaque nuit\n30 2 * * * root /usr/local/sbin/sauvegarde-billetterie.sh\n'); F(H, '/var/log/sauvegarde-billetterie.log', ''); H.mounts[0].target = 0.44;
  } };

// ===================================================================== sondes : l'état réel de chaque service, calculé à la demande
const quiet = (L, f) => { const m = L.mute, s = L.st; L.mute = true; try { return f(); } finally { L.mute = m; L.st = s; } };
const nomDe = (L, D, n) => { if (D.kind !== 'win') return resolve(L, D, n); const c = D.cdns; D.cdns = {}; const r = X.wres(L, D, n); D.cdns = c; return r.ip ? r : null; };
const page = (L, from, url) => quiet(L, () => { const D = X.devOf(L, from); return X.httpReq(L, D, url, n => nomDe(L, D, n), 'sonde'); });
const SONDES = [
  ['rt-siege', 'Liaison Internet', 'Critique', L => { const r = X.net.pingFrom(L, 'rt-siege', X.net.FAI); return r.ok ? ['ok', 'l\'opérateur répond, 4 ms'] : ['ko', 'la passerelle de l\'opérateur ne répond plus']; }],
  ['srv-dns01', 'Noms (DNS)', 'Critique', L => svcOn(L.H['srv-dns01'], 'named') ? ['ok', 'réponse en 2 ms'] : ['ko', 'aucune réponse sur le port 53']],
  ['srv-dns01', 'Adresses (DHCP)', 'Haute', L => svcOn(L.H['srv-dns01'], 'kea-dhcp4-server') ? ['ok', 'service actif'] : ['ko', 'service arrêté']],
  ['srv-web01', 'Page de billetterie', 'Critique', L => { const r = page(L, 'srv-web01', 'https://billetterie.aurora-sport.fr/'); return r.code === 200 ? ['ok', 'code 200'] : ['ko', r.code ? 'code ' + r.code : 'aucune réponse']; }],
  ['srv-web01', 'Intranet', 'Moyenne', L => { const r = page(L, 'srv-web01', 'https://intranet.aurora-sport.fr/'); return r.code === 200 ? ['ok', 'code 200'] : ['ko', r.code ? 'code ' + r.code : 'aucune réponse']; }],
  ['srv-bdd01', 'Base de données', 'Critique', L => svcOn(L.H['srv-bdd01'], 'mariadb') ? ['ok', 'port 3306 ouvert'] : ['ko', 'port 3306 fermé']],
  ['srv-bdd01', 'Espace disque', 'Haute', L => { const p = X.disk.dfRow(L.H['srv-bdd01'], L.H['srv-bdd01'].mounts[0]).pct, s = L.seuil || 100; return [p >= 97 ? 'ko' : p >= s ? 'warn' : 'ok', p + ' % utilisés']; }],
  ['sw-etage1', 'Bureaux (VLAN 10)', 'Haute', L => ['PC-COMPTA01', 'PC-COMM02'].every(n => quiet(L, () => X.joint(L, L.W[n], '10.10.20.53'))) ? ['ok', 'les postes joignent les serveurs'] : ['ko', 'au moins un poste est isolé']],
  ['sw-billet', 'Guichets (VLAN 30)', 'Critique', L => { const b = ['GUICHET-02', 'GUICHET-03'].filter(n => page(L, n, 'https://billetterie.aurora-sport.fr/').code !== 200).length; return b ? ['ko', b === 2 ? 'aucun guichet ne vend' : 'un guichet ne vend plus'] : ['ok', 'les deux guichets vendent']; }],
];
X.sondes = L => SONDES.map(([h, n, crit, f]) => { const [st, txt] = quiet(L, () => f(L)); return { h, n, crit, st, txt }; });
Object.assign(X, { quiet, page, nomDe, etatBase, appConf });
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime · Superviser (BTS SIO SISR) — adaptateur window.ENGINE : création d'une mission, sauvegarde, sessions (bash et IOS XE),
   aide en français, lecture de l'état par les objectifs, schéma. */
(function (G) {
'use strict';
const X = G.BSU;
const { B, BUILTIN, BreakSig, C, CMD, ExitSig, GB, MB, PATHDIRS, PK, ShErr, can, clone, fmt, gids, gname, gr, hash, installBins, isEnabled, isSudoer, kids, lev, mkc, mountUsed, node, norm, openWriter,
  parse, pw, real, runNode, uname, unitFiles, unitName, unitText } = X._;
const { conf, ip4, inNet, lc, seen } = X;

// ===================================================================== création d'une mission
const COM = X.COM = 'Aurora-lect-28', MON = '10.20.0.45';
const Hp = X.helpers = {
  write(H, p, c, m = 0o644, u = 0, g = 0, o = {}) { H.fs[p] = Object.assign({ t: 'f', m, u, g, c, mt: H.boot }, o); }, dir(H, p, m = 0o755, u = 0, g = 0) { H.fs[p] = { t: 'd', m, u, g, mt: H.boot }; }, link(H, p, to) { H.fs[p] = { t: 'l', m: 0o777, u: 0, g: 0, to, mt: H.boot }; },
  edit(H, p, f) { H.fs[p].c = f(H.fs[p].c); }, disable(H, u) { delete H.fs[`/etc/systemd/system/multi-user.target.wants/${u}.service`]; },
  // agent SNMP déjà réglé : lecture réservée à mon01
  snmp(L, n, o = {}) { const H = L.H[n]; X.pose(L, H, 'snmpd'); Hp.write(H, '/etc/snmp/snmpd.conf', X.T.snmpd(n === 'mon01' ? { listen: '127.0.0.1', src: '127.0.0.1' } : o), 0o600); },
  // hôte Linux déjà présent dans Centreon, avec ses services de base et ses disques
  hote(cfg, id, alias, o = {}, disks = ['/'], sv = {}) { X.cenAjoute(cfg, id, alias, o.ip || X.HOSTS[id].ip, 'OS-Linux-SNMP-custom', Object.assign({ com: COM }, o), sv); for (const mac of disks) X.cenSvc(cfg, id, 'OS-Linux-Disk-Generic-Name-SNMP-custom', { mac }); },
  site(cfg, id, host, o = {}) { return X.cenSvc(cfg, id, 'App-Protocol-HTTP-Response-custom', Object.assign({ mac: host }, o)); },
};
X.T.snmpd = (o = {}) => `# Agent SNMP d'Aurora\nsysLocation    ${o.loc || 'Siège, salle serveurs'}\nsysContact     ${o.contact || 'support@aurora-sport.fr'}\nsysServices    72\nmaster  agentx\n\nagentaddress  ${o.listen || 'udp:161'}\n\n# Lecture seule, réservée à mon01\nrocommunity  ${o.com || COM}  ${o.src || MON}\n`;
const PAGE = (t, h) => `<!DOCTYPE html>\n<html lang="fr">\n<head><meta charset="utf-8"><title>${t}</title></head>\n<body>\n<h1>${t}</h1>\n<p>${h}</p>\n</body>\n</html>\n`;
function garnir(L, H) {
  const n = H.name; for (const p of ['logrotate', 'rsyslog']) X.pose(L, H, p);
  if (n === 'mon01') { X.pose(L, H, 'monitoring-plugins-basic'); X.pose(L, H, 'snmp'); X.pose(L, H, 'snmp-mibs-downloader'); Hp.edit(H, '/etc/snmp/snmp.conf', c => c.replace('\nmibs :', '\n#mibs :')); Hp.snmp(L, 'mon01'); Hp.dir(H, '/etc/centreon-engine'); Hp.write(H, '/etc/centreon-engine/centengine.cfg', '# Écrit par Centreon à chaque export : ne pas modifier à la main\nlog_file=/var/log/centreon-engine/centengine.log\ncfg_dir=/etc/centreon-engine/conf.d\n'); Hp.write(H, '/usr/lib/systemd/system/centengine.service', '[Unit]\nDescription=Centreon Engine\nAfter=network.target\n\n[Service]\nUser=centreon-engine\nExecStart=/usr/sbin/centengine /etc/centreon-engine/centengine.cfg\nRestart=on-failure\n\n[Install]\nWantedBy=multi-user.target\n'); Hp.link(H, '/etc/systemd/system/multi-user.target.wants/centengine.service', '/usr/lib/systemd/system/centengine.service'); H.prof = { cpu: 14, amp: 10, mem: 55 }; }
  if (n === 'srv-app01') { X.pose(L, H, 'nginx'); Hp.dir(H, '/srv/materiel'); Hp.write(H, '/srv/materiel/index.html', PAGE('Prêt de matériel', 'Réserve un ballon, un chrono ou un jeu de dossards.')); delete H.fs['/etc/nginx/sites-enabled/default']; Hp.write(H, '/etc/nginx/sites-available/materiel', X.T.site('materiel.aurora-sport.fr', '/srv/materiel')); Hp.link(H, '/etc/nginx/sites-enabled/materiel', '/etc/nginx/sites-available/materiel');
    Hp.dir(H, '/etc/materiel'); Hp.write(H, '/etc/materiel/materiel.conf', '# Réglages du site de prêt (Ondalis)\nport=8081\nbase=materiel\ndebug=0\n'); Hp.dir(H, '/opt/materiel'); Hp.dir(H, '/opt/materiel/bin'); Hp.write(H, '/opt/materiel/bin/materiel', '', 0o755, 0, 0, { bin: true, sz: 4100000 }); Hp.dir(H, '/var/log/materiel', 0o755, 33, 4); Hp.dir(H, '/var/lib/materiel', 0o755, 33, 33); Hp.write(H, '/var/lib/materiel/photos.tar', '', 0o644, 33, 33, { bin: true, sz: 6.8 * GB }); Hp.write(H, '/usr/lib/systemd/system/materiel.service', '[Unit]\nDescription=Site de prêt de matériel (Ondalis)\nAfter=network.target\n\n[Service]\nUser=www-data\nExecStart=/opt/materiel/bin/materiel --conf /etc/materiel/materiel.conf\nRestart=on-failure\n\n[Install]\nWantedBy=multi-user.target\n'); Hp.link(H, '/etc/systemd/system/multi-user.target.wants/materiel.service', '/usr/lib/systemd/system/materiel.service');
    H.mounts.splice(1, 0, { dev: '/dev/sdb1', mp: '/var', fs: 'ext4', size: 20 * GB, target: 0.41 }); H.prof = { cpu: 8, amp: 22, mem: 47, coeurs: 2, pente: { '/var': 0.35, '/': 0.03 } }; }
  if (n === 'web01') { X.pose(L, H, 'nginx'); Hp.dir(H, '/srv/billetterie'); Hp.write(H, '/srv/billetterie/index.html', PAGE('Billetterie du stade', 'Prochain match : samedi, 20 h.')); delete H.fs['/etc/nginx/sites-enabled/default']; Hp.write(H, '/etc/nginx/sites-available/billetterie', X.T.site('billetterie.aurora-sport.fr', '/srv/billetterie')); Hp.link(H, '/etc/nginx/sites-enabled/billetterie', '/etc/nginx/sites-available/billetterie'); H.prof = { cpu: 11, amp: 20, mem: 51, rta: 0.4, web: 0.02 }; }
  if (n === 'srv-log01') { H.mounts[0].size = 58.8 * GB; H.prof = { cpu: 4, amp: 3, mem: 24, coeurs: 1 }; }
}
function appareils(L) { const lect = [{ c: COM, net: { n: ip4(MON), l: 32 } }], A = (n, o) => { const d = X.APPAREILS[n]; L.P[n] = Object.assign({ name: n, ip: d.ip, kind: d.kind, os: d.kind }, o); }, ag = () => ({ com: clone(lect), views: {}, users: {}, ro: [], location: '', contact: '' });
  A('fw01', { prof: { cpu: 18, amp: 12 } }); A('srv-ad01', { snmp: ag(), mem: 8192, prof: { cpu: 7, amp: 9, mem: 58, coeurs: 4 }, disques: [{ mp: 'C:', size: 80 * GB, pct: 44 }], tcp: [53, 88, 389, 445] }); A('srv-fichiers01', { snmp: ag(), mem: 8192, prof: { cpu: 6, amp: 8, mem: 49, coeurs: 4, pente: { 'D:': 0.24 } }, disques: [{ mp: 'C:', size: 80 * GB, pct: 39 }, { mp: 'D:', size: 2048 * GB, pct: 71 }], tcp: [445] });
  A('sw-stade01', { snmp: ag(), prof: { cpu: 12, amp: 5, rta: 1.1 }, ports: [{ i: 1, n: 'GigabitEthernet1/0/1', sp: 1000, up: true }] }); A('imp-compta', { snmp: { com: [{ c: 'public', net: { n: 0, l: 0 } }], views: {}, users: {}, ro: [], location: '', contact: '' }, prof: { cpu: 3, amp: 2, rta: 2 } }); A('sw-core01', { prof: { cpu: 13, amp: 6, in: 4, out: 6 } }); X.swNew(L.P['sw-core01']); }
function createLab(spec) {
  spec = spec || {}; const t0 = spec.t0 || X.T0, names = Object.keys(spec.routers || {}), L = { spec, t0, now: t0, boot: spec.boot || t0 - (4 * 864e5 + 2 * 36e5 + 13 * 6e4), H: {}, P: {}, st: { cmds: {} }, R: {}, sessions: [], job: 1480, ui: {}, ver: 0 };
  appareils(L); for (const n of new Set(['mon01', 'srv-app01', ...(spec.hosts || []), ...names.map(r => (spec.routers[r] || {}).host || r).filter(r => X.HOSTS[r])])) { L.now = L.boot; L.H[n] = X.makeHost(L, n); garnir(L, L.H[n]); }
  for (const n of spec.snmp || []) Hp.snmp(L, n); if (spec.prep) spec.prep(L, Hp); for (const n in L.H) { L.now = L.boot; X.bootHost(L, L.H[n]); L.H[n].boot0 = L.boot - 40 * 864e5; }
  for (const n in L.H) { const H = L.H[n]; for (const m of H.mounts) if (m.target != null) { m.base = 0; m.base = Math.max(0, Math.round(m.size * m.target - mountUsed(H, m))); delete m.target; } } L.now = t0;
  X.cenNew(L); if (spec.cen) spec.cen(L.C.cfg, Hp, X, L); if (spec.pas) L.C.pas = spec.pas(t0); X.cenDemarre(L, spec); if (spec.after) spec.after(L, Hp); L.st = { cmds: {} }; for (const n in L.H) L.H[n].journal.sort((a, b) => a.t - b.t); for (const r of names) L.R[r] = { out: [] }; L.ui = { route: spec.route || 'ressources' }; return L;
}
X.createLab = createLab;
function snapshot(L) { const HS = {}; for (const n in L.H) { const H = L.H[n], fs = {}; for (const k in H.fs) if (!H.fs[k].pb) fs[k] = H.fs[k]; HS[n] = Object.assign({}, H, { fs, journal: H.journal.slice(-600) }); } const P = {}; for (const n in L.P) P[n] = L.P[n]; const keep = Object.assign({}, L.st, { ev: (L.st.ev || []).slice(-200) }); return JSON.stringify({ v: 1, now: L.now, t0: L.t0, boot: L.boot, H: HS, P, C: L.C, st: keep, job: L.job, ui: L.ui, sess: L.sessions.map(S => S.kind === 'ios' ? { name: S.name, kind: 'ios', mode: S.mode, ctx: S.ctx, priv: S.priv, hist: S.hist.slice(-60) } : { name: S.name, cur: S.cur, stack: S.stack, sudo: S.sudo, hist: S.hist.slice(-100) }) }); }
function restore(spec, json) { const o = typeof json === 'string' ? JSON.parse(json) : json, L = { spec, t0: o.t0, now: o.now, boot: o.boot, H: o.H, P: o.P, C: o.C, st: o.st, job: o.job, ui: o.ui || {}, R: {}, sessions: [], saved: {}, ver: 0 }; for (const s of o.sess || []) L.saved[s.name] = s; for (const n in L.H) { for (const p of Object.keys(L.H[n].pkgs)) if (PK[p]) installBins(L.H[n], p, L.boot - 6 * 864e5, true); } for (const r of Object.keys((spec && spec.routers) || {})) L.R[r] = { out: [] }; return L; }
X.snapshot = snapshot; X.restore = restore;
// exécution d'une ligne sans terminal (jeux, essais)
function runAs(L, host, user, line, cwd) { const H = L.H[host]; let out = ''; const u = pw(H, user) || { home: '/' }, io = { out: t => { out += t; }, err: t => { out += t; }, inp: null }, pr = parse(line); if (pr.err || pr.incomplete) return { out: 'bash: syntax error', code: 2 }; const ctx = { L, H, S: null, user, cwd: cwd || u.home, vars: {}, args: ['bash'], funcs: {}, last: 0, umask: 0o022 }; let code; try { code = runNode(pr.ast, ctx, io); } catch (e) { if (e instanceof ExitSig) code = e.code; else throw e; } return { out, code }; }
X.runAs = runAs;

// ===================================================================== lecture de l'état par les objectifs (sans laisser de trace)
const quiet = (L, f) => { const m = L.mute, a = L.st, n = L.now; L.mute = true; try { return f(); } finally { L.mute = m; L.st = a; L.now = n; } };
const api = X.api = {
  host: (L, n) => L.H[n], file: (L, n, p) => { const x = node(L.H[n], p); return x && x.t === 'f' ? x.c || '' : null; }, exists: (L, n, p) => !!node(L.H[n], p, false), can: (L, n, u, p, w) => { const r = real(L.H[n], p); return !!r && !!L.H[n].fs[r] && X.perm.traverse(L.H[n], u, r) && can(L.H[n], u, r, w); }, mode: (L, n, p) => { const x = node(L.H[n], p); return x ? x.m : null; },
  active: (L, n, u) => (L.H[n].svc[unitName(u)] || {}).active === 'active', enabled: (L, n, u) => isEnabled(L.H[n], unitName(u)) === 'enabled', seen, quiet, pkg: (L, n, p) => !!L.H[n].pkgs[p],
  snmp: (L, from, to, cred) => quiet(L, () => { const D = X.dev(L, from), T = X.dev(L, to), r = X.snmpAsk(L, D, T.ip, cred); return r.err ? { err: r.err } : { n: r.rows.length, has: k => { const o = X.toOid(k); return r.rows.some(x => x.oid === o || x.oid.startsWith(o + '.')); }, get: k => (r.rows.find(x => x.oid === X.toOid(k) || x.oid === X.toOid(k) + '.0') || {}).v }; }),
  web: (L, from, url) => quiet(L, () => X.httpReq(L, X.dev(L, from), url, n => X.resolve(L, L.H[from], n), 'objectif').code || 0),
  // un message d'essai arriverait-il au serveur de journaux ? renvoie le chemin des fichiers où il s'écrirait
  syslog: (L, from, to, fac = 'user', sev = 5) => quiet(L, () => { const D = X.dev(L, from), T = L.H[to]; if (!T) return []; const tag = 'essai' + hash(from + fac + sev) % 9999, fs0 = T.fs; T.fs = Object.assign({}, fs0); for (const k in T.fs) if (/^\/var\/log\//.test(k) && T.fs[k].t === 'f') T.fs[k] = Object.assign({}, T.fs[k]); const own = D.os === 'debian' && D !== T ? D.fs : null; if (own) { D.fs = Object.assign({}, own); for (const k in D.fs) if (/^\/var\/log\//.test(k) && D.fs[k].t === 'f') D.fs[k] = Object.assign({}, D.fs[k]); } try { if (D.os === 'debian') { if (X.onLog) X.onLog(L, D, { t: L.now, ident: tag, pid: 1, msg: tag, prio: sev }, { fac }); } else X.swlogTest(L, D, tag, sev); return Object.keys(T.fs).filter(k => T.fs[k].t === 'f' && /^\/var\/log\//.test(k) && (T.fs[k].c || '').includes(tag)); } finally { T.fs = fs0; if (own) D.fs = own; } }),
  ran: (L, re, h) => (L.st.lines || []).some(x => (!h || x.h === h) && re.test(x.l)), okran: (L, re, h) => (L.st.lines || []).some(x => (!h || x.h === h) && re.test(x.l) && x.c === 0),
  cfg: L => L.C.cfg, run: L => L.C.run, rt: (L, k) => L.C.rt[k] || {}, ok: (L, k) => { const r = L.C.rt[k]; return !!r && r.st === 0; }, sw: (L, n = 'sw-core01') => L.P[n].cfg, swSaved: (L, n = 'sw-core01') => JSON.stringify(L.P[n].cfg) === JSON.stringify(L.P[n].start),
};

// ===================================================================== aide en français, à côté du message d'origine (jamais à sa place)
const AIDES = [
  [/^Timeout: No Response from (\S+?)\.?$/m, m => `${m[1]} n'a rien répondu. Avec SNMP, une mauvaise communauté donne le même silence qu'une machine éteinte. Vérifie : la machine, le service snmpd, l'adresse où il écoute, puis la communauté.`],
  [/Unknown Object Identifier/, () => 'ce nom d\'objet n\'existe pas dans la MIB. Vérifie les majuscules : sysName, hrStorageDescr.'],
  [/No Such (Object|Instance)/, () => 'l\'agent répond, mais il ne montre pas cet objet. Soit il ne l\'a pas, soit sa configuration le cache.'],
  [/Unknown user name/, () => 'l\'équipement ne connaît pas cet utilisateur SNMPv3.'], [/Authentication failure/, () => 'l\'utilisateur existe, mais le mot de passe d\'authentification ou son algorithme (-a) est faux.'], [/passphrase chosen is below/, () => 'il manque -A ou -X, ou le mot de passe fait moins de huit caractères.'], [/No community name specified/, () => 'avec -v 2c, il faut donner la communauté : -c suivi de son nom.'], [/No securityName specified/, () => 'sans -v 2c, l\'outil passe en version 3 et attend un utilisateur (-u).'],
  [/^PING CRITICAL|^CRITICAL - Host Unreachable/m, () => 'code 2, critique : la machine ne répond pas.'], [/^HTTP CRITICAL/m, () => 'code 2, critique : personne n\'écoute au port web de cette machine.'], [/^HTTP WARNING/m, () => 'code 1, avertissement : le site répond, mais pas comme il faut.'],
  [/^rsyslogd: error during parsing file (\S+), on or before line (\d+): (.*?) \[/m, m => `faute dans ${m[1]}, à la ligne ${m[2]} ou juste avant.`], [/config validation run[^]*End of config/, () => 'aucune faute trouvée. Rien n\'est appliqué tant que le service n\'est pas redémarré.'],
  [/unknown (facility|priority) name/, m => m[1] === 'facility' ? 'une facilité est une catégorie : user, auth, cron, daemon, local0 à local7…' : 'les gravités : emerg, alert, crit, err, warning, notice, info, debug.'],
  [/^error: (\S+):(\d+) (.*)/m, m => `faute dans ${m[1]}, ligne ${m[2]}.`], [/logrotate in debug mode/, () => 'essai à blanc : rien n\'a été touché.'],
  [/status: NXDOMAIN|not found: 3\(NXDOMAIN\)|server can't find \S+: NXDOMAIN/, () => 'le serveur a répondu : ce nom n\'existe pas.'],
  [/no servers could be reached/, () => 'aucun serveur DNS n\'a répondu à cette adresse.'],
  [/nginx: \[emerg\] (.*) in (\S+):(\d+)/, m => `faute dans ${m[2]}, vers la ligne ${m[3]}. ${/invalid number of arguments|not terminated|expecting/.test(m[1]) ? 'Souvent, un point-virgule manque sur cette ligne ou sur celle d\'avant.' : 'Relis le mot cité entre guillemets.'}`],
  [/sshd_config:? line (\d+)/, m => `faute dans la configuration de SSH, ligne ${m[1]}. Corrige-la avant de relancer le service.`],
  [/ifup: failed to bring up/, () => 'la carte n\'a pas pu être réglée. Relis /etc/network/interfaces : adresse avec son masque, puis passerelle du même réseau.'],
  [/RTNETLINK|Network is unreachable/, () => 'ce serveur n\'a pas encore d\'adresse, ou pas de passerelle.'],
  [/Temporary failure (in name resolution|resolving)/, () => 'le nom n\'est pas traduit : la machine n\'a pas de réseau, ou /etc/resolv.conf ne désigne aucun serveur DNS qui répond.'],
  [/Destination Host Unreachable/, () => 'personne ne répond à cette adresse sur le réseau local.'],
  [/^sudo: cd: command not found/m, () => 'cd fait partie du shell, sudo ne peut pas la lancer. Regarde le dossier avec sudo ls et son chemin.'],
  [/enter a username matching/, () => 'un nom de compte s\'écrit en minuscules, sans accent ni espace.'],
  [/^sudo: (\S+): command not found/m, m => `sudo a bien marché, mais la commande ${m[1]} n'existe pas ici.`],
  [/is not in the sudoers file/, () => 'ce compte n\'a pas le droit d\'utiliser sudo. C\'est voulu : tout le monde n\'est pas administrateur.'],
  [/^Sorry, try again/m, () => 'mauvais mot de passe. Rien ne s\'affiche pendant la frappe, c\'est normal.'],
  [/invalid option -- '(.+?)'|unrecognized option '(.+?)'/, m => `l'option ${m[1] ? '-' + m[1] : m[2]} n'existe pas pour cette commande. Ajoute --help pour voir la liste.`],
  [/cannot (?:create regular file|create directory|touch|move|remove|open|access|open directory).*Permission denied|^bash: \S+: Permission denied/m, () => 'ton compte n\'a pas le droit de faire ça ici. Regarde les droits avec ls -l. Si l\'action est légitime, sudo peut aider.'],
  [/^cat: .*Permission denied|^cd: |^bash: cd: .*Permission denied|^(?:head|tail|grep|less): .*Permission denied/m, () => 'le fichier existe, mais ton compte n\'a pas le droit de l\'ouvrir.'],
  [/^bash: cd: (.+): Not a directory/m, m => `${m[1]} est un fichier. On entre dans un dossier avec cd, on lit un fichier avec cat.`],
  [/^cat: (.+): Is a directory/m, m => `${m[1]} est un dossier. Utilise ls pour voir ce qu'il contient.`],
  [/^bash: cd: (.+): No such file or directory/m, m => m[1][0] === '/' ? `le chemin ${m[1]} n'existe pas. Vérifie chaque nom avec ls.` : `il n'y a pas de dossier ${m[1]} ici. Regarde avec ls ; s'il est ailleurs, commence le chemin par /.`],
  [/^bash: cd: too many arguments/m, () => 'cd attend un seul chemin. Un nom qui contient une espace s\'écrit entre guillemets.'],
  [/No such file or directory/, () => 'ce nom n\'existe pas à cet endroit. Vérifie où tu es (pwd), ce qu\'il y a (ls), puis l\'orthographe.'],
  [/omitting directory/, () => 'pour copier un dossier entier, ajoute -r.'],
  [/^rm: cannot remove .*Is a directory/m, () => 'rm seul supprime des fichiers. Pour un dossier vide : rmdir. Pour un dossier et tout son contenu : rm -r, après vérification.'],
  [/Directory not empty/, () => 'rmdir refuse un dossier qui contient encore quelque chose. C\'est une protection.'],
  [/File exists/, () => 'ce dossier existe déjà : rien à créer.'],
  [/missing (?:file |destination file )?operand/, () => 'il manque quelque chose après la commande : le nom d\'un fichier, d\'un dossier, ou la destination.'],
  [/chmod: invalid mode/, () => 'les droits s\'écrivent comme u+x, g-w, ou avec trois chiffres de 0 à 7, comme 640.'],
  [/changing permissions of|changing ownership of/, () => 'seul le propriétaire change les droits de son fichier, et seul root change un propriétaire. Il faut sudo.'],
  [/invalid (user|group)/, m => `ce ${m[1] === 'user' ? 'compte' : 'groupe'} n'existe pas sur cette machine.`],
  [/Interactive authentication required/, () => 'commander un service demande les droits d\'administrateur : ajoute sudo.'],
  [/Unit (\S+) (?:not found|could not be found)/, m => `aucun service ne s'appelle ${m[1]}. Vérifie l'orthographe, ou si le paquet est installé.`],
  [/^Job for (\S+) failed/m, m => `le service a refusé de démarrer. La cause est dans son journal : sudo journalctl -u ${m[1].replace('.service', '')} -n 10.`],
  [/Unable to locate package (\S+)/, m => `apt ne connaît pas ${m[1]}. Rafraîchis d'abord la liste avec sudo apt update, puis vérifie le nom avec apt search.`],
  [/Could not open lock file/, () => 'installer un logiciel modifie toute la machine : il faut sudo.'],
  [/^curl: \(7\)/m, () => 'aucun serveur web ne répond à cette adresse. Le service tourne-t-il ?'],
  [/^curl: \(6\)|Could not resolve hostname|Name or service not known/m, () => 'ce nom de machine est inconnu du DNS. Vérifie l\'orthographe.'],
  [/Permission denied, please try again/, () => 'compte ou mot de passe incorrect. Le compte demandé est écrit avant le @.'],
  [/^su: Authentication failure/m, () => 'mauvais mot de passe, ou compte verrouillé.'],
  [/already exists/, () => 'ce nom est déjà pris : inutile de le créer.'],
  [/does not exist/, () => 'ce nom n\'existe pas sur cette machine. Vérifie l\'orthographe.'],
  [/^bash: syntax error/m, () => 'la ligne est mal construite. Cherche un symbole en trop ou oublié : | & ; ( ) >'],
];
const near = n => { const so = x => [...x].sort().join(''); let b = null, bd = 3; for (const k of ['ls', 'cd', 'pwd', 'cat', 'less', 'head', 'tail', 'mkdir', 'touch', 'cp', 'mv', 'rm', 'grep', 'whoami', 'hostname', 'date', 'clear', 'man', 'chmod', 'chown', 'sudo', 'systemctl', 'journalctl', 'nano', 'exit', 'history', 'groups', 'passwd', 'curl', 'echo', 'sort', 'find', 'apt', 'nginx', 'host', 'ping', 'ss', 'snmpwalk', 'snmpget', 'logger', 'logrotate', 'sleep', 'diff']) { if (so(n) === so(k)) return k; const d = lev(n, k); if (d < bd && d < Math.max(2, k.length - 1) && d <= Math.ceil(k.length / 3)) { b = k; bd = d; } } return b; };
function aide(out, line) { if (/(systemctl\s+(status|--)|journalctl|\/var\/log\/)/.test(line || '')) { if (/^\s+Active: active/m.test(out)) return null; const l = out.trimEnd().split('\n'); if (/: (Started|Reloaded) /.test(l[l.length - 1])) return null; out = l.slice(-6).join('\n'); } for (const [re, f, only] of AIDES) { if (only && !only.test(line || '')) continue; const m = re.exec(out); if (m) return '(aide) ' + f(m); } return null; }

// ===================================================================== sessions interactives
function session(L, name) {
  const spec = (L.spec && L.spec.routers && L.spec.routers[name]) || {}; const home = spec.host || name, user = spec.user || 'alternant';
  const S = { L, name, home, cur: { host: home, user, cwd: spec.cwd || (pw(L.H[home], user) || {}).home || '/', umask: 0o022 }, stack: [], hist: [], sudo: {}, vars: {}, funcs: {}, last: 0, more: null, pend: null, mode: 'exec', noHelpKey: true };
  const sv = L.saved && L.saved[name]; if (sv) { S.cur = sv.cur; S.stack = sv.stack || []; S.hist = sv.hist || []; S.sudo = sv.sudo || {}; }
  L.sessions = L.sessions.filter(x => x.name !== name); L.sessions.push(S); L.R[name] = L.R[name] || { out: [] }; return S;
}
// la ligne contient-elle un sudo qui demandera le mot de passe ?
function usesSudo(n) { if (!n || typeof n !== 'object') return false; if (n.k === 'simple') return n.words[0] === 'sudo' && n.words.length > 1 && !/^-[kKVh]/.test(n.words[1]); return Object.values(n).some(v => Array.isArray(v) ? v.some(usesSudo) : usesSudo(v)); }
const LECTURE = '\nWe trust you have received the usual lecture from the local System\nAdministrator. It usually boils down to these three things:\n\n    #1) Respect the privacy of others.\n    #2) Think before you type.\n    #3) With great power comes great responsibility.\n\nFor security reasons, the password you type will not be visible.\n\n';
function exec(S, line) {
  const L = S.L; const outs = []; const io = { out: t => outs.push(t), err: t => outs.push(t), tty: true, inp: null }; const R = L.R[S.name] = L.R[S.name] || { out: [] }; R.out = [];
  const fin = (extra = {}) => { let out = outs.join(''); if (out.endsWith('\n')) out = out.slice(0, -1); L.st.here = `${S.cur.host}:${S.cur.cwd}`; const h = aide(out, S.ln) || S.doc; S.doc = null; if (h) R.out.push(h); return Object.assign({ out }, extra); };
  const post = ctx => {
    if (ctx.pushShell) { const ps = ctx.pushShell; ctx.pushShell = null; S.stack.push(Object.assign({}, S.cur)); S.cur = { host: ps.host || S.cur.host, user: ps.user, cwd: ps.cwd, umask: 0o022, kind: ps.kind }; }
    if (ctx.exitReq != null) { const k = S.cur.kind; if (S.stack.length) { const from = S.cur.host; S.cur = S.stack.pop(); outs.push(k === 'ssh' ? `logout\nConnection to ${from} closed.\n` : k === 'sudo' || k === 'su' ? 'logout\n' : ''); } else outs.push(`logout\n(simulation) Ce terminal reste ouvert : c'est ta session sur ${S.cur.host}.\n`); }
  };
  const handle = (r, ctx) => { if (r && typeof r === 'object' && r.ask) { S.pend = r; S.pctx = ctx; return fin(r.secret ? { ask: r.ask, secret: true } : { ask: r.ask }); } if (typeof r === 'number') { S.last = r; if (S.rec) { S.rec.c = r; S.rec = null; } } if (ctx) post(ctx); return fin(); };
  const run = (ast, text) => {
    const H = L.H[S.cur.host]; const ctx = { L, H, S, user: S.cur.user, cwd: S.cur.cwd, vars: S.vars, args: ['-bash'], funcs: S.funcs, last: S.last, umask: S.cur.umask, top: true, exp: S.exp || (S.exp = {}), oldpwd: S.oldpwd };
    const it = ast.items; const one = it.length === 1 && it[0].k === 'pipe' && it[0].cmds.length === 1 && it[0].cmds[0].k === 'simple' ? it[0].cmds[0] : null; ctx.interactive = !!one && !it[0].neg;
    if (one && !one.redir.length && (one.words[0] === 'clear' || one.words[0] === 'reset')) return fin({ clear: true });
    if (one) { const w = one.words, n = w[0] === 'man' ? w[w.length - 1] : w.includes('--help') ? w[0] === 'sudo' ? w[1] : w[0] : null; if (n && X.DOC[n]) S.doc = '(aide) ' + X.DOC[n].fr; }
    const rec = { h: S.cur.host, u: S.cur.user, l: text, c: null }; L.st.lines = (L.st.lines || []).concat(rec).slice(-300); let code = 0;
    try { code = runNode(ast, ctx, io); } catch (e) { if (e instanceof ExitSig) ctx.exitReq = e.code; else if (e instanceof ShErr) { outs.push(e.msg + '\n'); code = e.code; } else if (e instanceof BreakSig) code = 0; else { console.error(e); outs.push('(simulation) erreur interne : ' + e.message + '\n'); code = 1; } }
    S.cur.cwd = ctx.cwd; S.oldpwd = ctx.oldpwd; S.cur.umask = ctx.umask; S.last = ctx.last = code; rec.c = code;
    if (ctx.pending) { const p = ctx.pending; ctx.pending = null; rec.c = null; S.rec = rec; return handle(p, ctx); } post(ctx); return fin();
  };
  L.now += 2000;
  if (S.pend) { const p = S.pend; S.pend = null; let r; try { r = p.cont(line, p.direct ? { outs, fin, run } : io); } catch (e) { console.error(e); outs.push('(simulation) erreur interne : ' + e.message + '\n'); r = 1; } return p.direct ? r : handle(r, S.pctx); }
  const text = S.more != null ? S.more + '\n' + line : line; if (!text.trim()) { S.more = null; return fin(); }
  const pr = parse(text); if (pr.incomplete) { S.more = text; S.doc = /<<-?\s*\S/.test(text) ? null : '(aide) la ligne n\'est pas finie, sans doute un guillemet oublié. Complète-la, ou abandonne avec Ctrl C.'; return fin({ ask: '> ' }); }
  S.more = null; S.ln = text; S.hist.push(text); if (pr.err) { outs.push(`bash: ${pr.err}\n`); S.last = 2; return fin(); }
  const key = `${S.cur.host}:${S.cur.user}`, H0 = L.H[S.cur.host];
  if (S.cur.user !== 'root' && usesSudo(pr.ast) && !(S.sudo[key] > L.now - 15 * 6e4)) {
    let tries = 0; H0.lect = H0.lect || {}; if (!H0.lect[S.cur.user]) { outs.push(LECTURE); H0.lect[S.cur.user] = 1; }
    // K : sorties de l'appel en cours (chaque saisie est un nouvel appel d'exec)
    const ask = K => { S.pend = { direct: true, cont: (l, K2) => { if (l && l === (H0.pw || {})[S.cur.user]) { if (isSudoer(H0, S.cur.user)) S.sudo[key] = L.now; return K2.run(pr.ast, text); } if (++tries >= 3) { K2.outs.push('sudo: 3 incorrect password attempts\n'); S.last = 1; return K2.fin(); } K2.outs.push('Sorry, try again.\n'); return ask(K2); } }; return K.fin({ ask: `[sudo] password for ${S.cur.user}: `, secret: true }); };
    return ask({ outs, fin, run });
  }
  return run(pr.ast, text);
}
// écriture par l'éditeur nano de l'application (app/term.js)
function writeText(S, file, value) { const L = S.L, H = L.H[S.cur.host]; const ctx = { L, H, S, user: S.cur.user, cwd: S.cur.cwd, vars: S.vars, umask: S.cur.umask }; const p = file.replace(/^~(?=\/|$)/, (pw(H, S.cur.user) || {}).home); const c = mkc(ctx, { out() {}, err() {} }, ['nano'], {}); L.R[S.name].out = []; const w = openWriter(c, p, false); if (w.err) throw Error(`Error writing ${file}: ${w.err}`); w.write(value && !value.endsWith('\n') ? value + '\n' : value); w.close(); L.now += 2000; L.st.nano = (L.st.nano || 0) + 1; }
function prompt(S) { const H = S.L.H[S.cur.host], u = S.cur.user, home = (pw(H, u) || {}).home; let d = S.cur.cwd; if (home && home !== '/' && (d === home || d.startsWith(home + '/'))) d = '~' + d.slice(home.length); return `${u}@${S.cur.host}:${d}${u === 'root' ? '#' : '$'} `; }
function complete(S, line) {
  if (S.pend) return null; const H = S.L.H[S.cur.host]; const last = /([^\s|;&]*)$/.exec(line)[1], before = line.slice(0, line.length - last.length); const su = /(^|\s)sudo\s+$/.test(before); const first = !before.trim() || /[|;&]\s*$/.test(before) || su || /(^|\s)(which|man|type)\s+$/.test(before); let cands;
  if (first && !last.includes('/')) { const bins = new Set(Object.keys(BUILTIN).filter(x => /^[a-z]{2,}$/.test(x))); for (const d of PATHDIRS) if (S.cur.user === 'root' || su || !d.endsWith('sbin')) { const r = real(H, d); for (const k of kids(H, r)) bins.add(k); } cands = [...bins].filter(c => c.startsWith(last)).sort(); }
  else if (/systemctl\s+(status|start|stop|restart|reload|enable|disable|is-active|is-enabled)(\s+--now)?\s+$|journalctl(\s+\S+)*\s+-u\s+$/.test(before)) cands = unitFiles(H).filter(u => u.startsWith(last));
  else { const exp = last.replace(/^~(?=\/|$)/, (pw(H, S.cur.user) || {}).home || '~'); const dp = exp.includes('/') ? exp.slice(0, exp.lastIndexOf('/') + 1) : '', base = exp.slice(dp.length); const r = real(H, norm(dp || '.', S.cur.cwd)); if (!r || !H.fs[r] || H.fs[r].t !== 'd' || !can(H, S.cur.user, r, 'r')) return null; cands = kids(H, r).filter(k => k.startsWith(base) && (base.startsWith('.') || !k.startsWith('.'))).map(k => { const n = node(H, (r === '/' ? '' : r) + '/' + k); return last.slice(0, last.length - base.length) + k + (n && n.t === 'd' ? '/' : ''); }); }
  if (!cands.length) return null; if (cands.length === 1) return before + cands[0] + (cands[0].endsWith('/') ? '' : ' ');
  let pfx = cands[0]; for (const c of cands) while (!c.startsWith(pfx)) pfx = pfx.slice(0, -1); return pfx.length > last.length ? before + pfx : null;
}
function classify(t) {
  if (/^\(aide\)/.test(t)) return 'bsu-aide'; if (/^\(simulation/.test(t)) return 'sys';
  if (/^●|^\s+Active: active/.test(t)) return 'bsu-ok'; if (/^×|^\s+Active: failed/.test(t)) return 'bsu-ko'; if (/^○|^\s+Active: inactive/.test(t)) return 'bsu-dim';
  if (/^[A-Z][a-z]{2} \d\d \d\d:\d\d:\d\d \S+ \S+: /.test(t)) return /(error|emerg|fail|Fail|denied|status=[1-9]|NOT in sudoers)/.test(t) ? 'bsu-ko' : /(Started|Accepted)/.test(t) ? 'bsu-ok' : 'bsu-log';
  if (/^\d{4}-\d\d-\d\d \d\d:\d\d ERREUR/.test(t)) return 'bsu-ko'; if (/^\d{4}-\d\d-\d\d \d\d:\d\d ALERTE|^(Warning|WARNING|Hint: )/.test(t)) return 'bsu-warn';
  if (/^(bash: |Error: |Failed to |Job for |sudo: |ssh: |curl: \(|nginx: (\[emerg\]|configuration file .* failed)|fatal: |Syntax check failed|dns_|zone \S+: (loading|not loaded|has |NS )|rndc: |ifup: |Cannot find device|\/etc\/\S+:\d+: |\/etc\/ssh\S+:? line|;; (communications error|no servers)|50[16] |Sorry, |su: |Host key verification|Permission denied|[a-z]+: (cannot|invalid|unrecognized|missing|failed|changing|target|.*: (No such|Is a dir|Permission|Not a dir))|(useradd|usermod|userdel|groupadd|groupdel|passwd|id): (?!password (updated|changed))|Unit \S+ could not|No manual entry|\S+ is not in the sudoers|.*Permission denied( \(.*\))?\.?$)/.test(t)) return 'err';
  if (/^(info: |Setting up |Created symlink|passwd: password (updated|changed)|nginx: .*(ok|successful)$|64 bytes from|All packages are up to date|HTTP\/1\.1 200|OK$|zone \S+: loaded serial|server reload successful|\^\*)/.test(t)) return 'bsu-ok'; if (/^HTTP\/1\.1 4/.test(t)) return 'err'; if (/^(Installing|Summary:|Upgrading:|REMOVING:|Get:\d|Hit:\d|Fetched )/.test(t)) return 'bsu-dim'; return 'bsu-n';
}

// ===================================================================== deux sortes de sessions : bash et IOS XE
const isSw = (L, n) => !!(L.P && L.P[n] && L.P[n].cfg);
function session2(L, n) { if (!isSw(L, n)) return session(L, n); const S = X.swSession(L, n), sv = L.saved && L.saved[n]; if (sv) Object.assign(S, { mode: sv.mode || 'exec', ctx: sv.ctx || null, priv: sv.priv !== false, hist: sv.hist || [] }); L.sessions = L.sessions.filter(x => x.name !== n); L.sessions.push(S); L.R[n] = L.R[n] || { out: [] }; return S; }
const exec2 = (S, l) => { const r = S.kind === 'ios' ? X.swExec(S, l) : exec(S, l); S.L.ver = (S.L.ver || 0) + 1; return r; }, prompt2 = S => S.kind === 'ios' ? X.swPrompt(S) : prompt(S), complete2 = (S, l) => S.kind === 'ios' ? X.swComplete(S, l) : complete(S, l);
function classify2(t) {
  if (/^(PING|HTTP|TCP|DISK|LOAD|PROCS) OK|^OK: /.test(t)) return 'bsu-ok'; if (/^(PING|HTTP|DISK|LOAD|PROCS|TCP) WARNING|^WARNING: |^Timeout: /.test(t)) return 'bsu-warn'; if (/^(PING|HTTP|DISK|LOAD|PROCS|TCP) CRITICAL|^CRITICAL|^UNKNOWN: |^% |^%Error|^\s*\^$|^connect to address/.test(t)) return 'bsu-ko'; if (/^(rsyslogd: error|error: )/.test(t)) return 'bsu-ko';
  if (/^\d{4}-\d\d-\d\dT/.test(t)) return /(error|crit|fail|Fail|denied|refused|erreur|échec)/.test(t) ? 'bsu-ko' : 'bsu-log'; return classify(t);
}

// ===================================================================== onglets et schéma
const etat = (L, n) => { const D = X.dev(L, n); if (!D || D.off) return 'down'; const R = L.C.rt; let w = 0; for (const k in R) if (k.split('/')[0] === n && R[k].st) w = Math.max(w, R[k].st === 1 && k.includes('/') ? 1 : 2); return R[n] ? (w === 2 ? 'down' : w ? 'warn' : 'up') : 'none'; };
function tabInfo(L, n) { if (isSw(L, n)) return { ok: true, label: `IOS XE · ${L.P[n].ip}` }; const h = ((L.spec.routers || {})[n] || {}).host || n, H = L.H[h]; if (!H) return { ok: true, label: '' }; return { ok: !Object.values(H.svc).some(s => s.active === 'failed'), label: `Debian 13 · ${H.ip || 'sans adresse'}` }; }
const legend = '<span class="full">surveillé, tout va bien</span><span class="bsu-lg-warn">avertissement</span><span class="bsu-lg-down">critique ou en panne</span><span class="idle">pas encore surveillé</span>';
function drawTopo(svg, lab, L, sel, RT, esc) {
  const tabs = Object.keys(lab.routers || {}).map(r => ((lab.routers || {})[r] || {}).host || r), S = [], pos = { mon01: [270, 14, 220], 'sw-core01': [270, 122, 220], 'srv-app01': [10, 222, 176], web01: [198, 222, 176], 'srv-log01': [386, 222, 176], fw01: [574, 122, 176], 'imp-compta': [10, 122, 176], 'sw-stade01': [574, 222, 176] };
  const all = Object.keys(pos).filter(n => X.dev(L, n)); S.push('<path d="M380 74V122M186 148H270M490 148H574M98 222V196H660V222M380 174V196M286 222V196M474 222V196" class="bsu-tl"/>');
  for (const n of all) { const [x, y, w] = pos[n], t = tabs.includes(n), e = etat(L, n), D = X.dev(L, n), rn = Object.keys(lab.routers || {}).find(r => ((lab.routers[r] || {}).host || r) === n); S.push(`<g class="bsu-tn ${e} ${t && sel === rn ? 'here' : ''}" ${t ? `data-r="${esc(rn)}" tabindex="0" role="button" aria-label="Ouvrir le terminal de ${esc(n)}"` : ''}><rect x="${x}" y="${y}" width="${w}" height="${n === 'mon01' ? 60 : 52}" rx="13" class="bsu-tbox"/><circle cx="${x + 18}" cy="${y + 21}" r="6" class="bsu-tled"/><text x="${x + 32}" y="${y + 26}" class="bsu-tnm">${esc(n)}</text><text x="${x + 32}" y="${y + 43}" class="bsu-tip">${n === 'mon01' ? 'Centreon · ' : ''}${esc(D.ip || 'sans adresse')}</text>${t ? `<text x="${x + w - 12}" y="${y + 25}" text-anchor="end" class="bsu-tsub">&gt;_</text>` : ''}</g>`); }
  svg.innerHTML = S.join('');
}
// ===================================================================== contrat ENGINE
X.engine = { session: session2, exec: exec2, prompt: prompt2, complete: complete2, classify: classify2, writeText, tabInfo, help: (S, l) => S && S.kind === 'ios' ? X.swHelp(S, l) : X.HELP };
G.ENGINE = Object.assign({}, X.engine, { createLab, snapshot, restore, legend, drawTopo, api, consoles: L => X.consoles ? X.consoles(L) : [] });
})(typeof window !== 'undefined' ? window : globalThis);

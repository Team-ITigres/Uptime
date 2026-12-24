/* Uptime · Dépanner : incidents et problèmes (BTS SIO SISR) — adaptateur window.ENGINE : création d'une mission, sauvegarde,
   sessions (bash sur les serveurs, PowerShell sur les postes, IOS sur les équipements), aide en français, lecture de l'état, schéma. */
(function (G) {
'use strict';
const X = G.BDP;
const { B, BUILTIN, BreakSig, C, CMD, ExitSig, GB, PATHDIRS, PK, ShErr, can, fmt, gids, gname, gr, hash, installBins, isEnabled, isSudoer, kids, lev, mkc, mountUsed, node, norm, openWriter,
  parse, pw, real, runNode, traverse, uname, unitFiles, unitName, unitText } = X._;
const { conf, lc, query, seen } = X;

// ===================================================================== création d'une mission : toute l'infrastructure, puis la panne
/* spec : { t0, ios: { équipement: lignes }, nonSauve, brancher: { machine: [switch, port] }, imp: { ip }, tk: données d'assistance,
   prep(L, H) : avant le démarrage des machines, after(L, H) : juste avant l'arrivée de l'apprenant } */
const Hp = X.helpers = Object.assign({}, X.S, {
  edit(H, p, f) { H.fs[p].c = f(H.fs[p].c); }, log: (L, H, id, msg, prio, o) => X.jlog(L, H, id, msg, prio, o), T: X.T,
  // rejoue une action à une heure passée : les journaux portent la bonne date
  at(L, t, f) { const n = L.now; L.now = t; try { f(); } finally { L.now = n; } },
  relance(L, H, u) { X.stopUnit(L, H, u + '.service'); H.svc[u + '.service'] = undefined; delete H.svc[u + '.service']; const r = X.startUnit(L, H, u + '.service', {}); H.procs.filter(p => !p.start).forEach(p => { p.start = L.now; }); return r; },
  arret(L, H, u) { X.stopUnit(L, H, u + '.service'); }, desactive(H, u) { delete H.fs[`/etc/systemd/system/multi-user.target.wants/${u}.service`]; },
  sudo(L, H, qui, cmd) { X.jlog(L, H, 'sudo', `${qui} : TTY=pts/0 ; PWD=/home/${qui} ; USER=root ; COMMAND=${cmd}`, 5, { nopid: true }); },
  ios: (L, n, txt) => X.iosLoad(L, n, txt), msg: (L, n, t, m) => X.net.emit(L, n, m, t), sauve: (L, n) => { L.N.D[n].start = X.runCfg(L.N.D[n]); },
});
const jeu = l => { let base = l.mounts[0]; for (const m of l.mounts) if (m.target != null) { m.base = 0; m.base = Math.max(0, Math.round(m.size * m.target - mountUsed(l, m))); delete m.target; } return base; };
function createLab(spec) {
  spec = spec || {}; const t0 = spec.t0 || X.T0, L = { spec, t0, now: t0, boot: t0 - (4 * 864e5 + 2 * 36e5 + 13 * 6e4), H: {}, W: {}, P: {}, st: { cmds: {} }, R: {}, sessions: [], job: 1480, seen: {}, ui: {}, seuil: null };
  L.P['IMP-GUICHET'] = Object.assign({ name: 'IMP-GUICHET', kind: 'imp', mac: '00:1b:a9:6a:0c:08', ip: '10.10.30.9', len: 24, gw: '10.10.30.1' }, spec.imp || {}); for (const n in X.HOSTS) { L.H[n] = X.makeHost(L, n); X.S.pose(L, L.H[n]); } for (const n in X.WDEFS) L.W[n] = X.makeWin(L, n);
  X.net.initNet(L, spec); for (const [n, [sw, p]] of Object.entries(spec.brancher || {})) for (const l of L.N.links) if (l.a[0] === n) l.b = [sw, p];
  if (spec.prep) spec.prep(L, Hp); for (const n in L.H) X.bootHost(L, L.H[n]); L.now = t0 - 52 * 6e4; for (const W of Object.values(L.W)) X.dhcp(L, W); L.now = t0; if (spec.after) spec.after(L, Hp); L.now = t0;
  for (const H of Object.values(L.H)) { H.journal.sort((a, b) => a.t - b.t); jeu(H); } for (const D of Object.values(L.N.D)) for (const a of Object.values(D.acl)) a.ent.forEach(e => { delete e.hits; }); if (spec.fin) spec.fin(L, Hp);
  L.st = { cmds: {} }; for (const r of Object.keys(spec.routers || {})) L.R[r] = { out: [] }; for (const D of Object.values(L.N.D)) delete D.lastAcl; L.T = X.G0.creer(L, spec.tk || {}); L.N.quiet = false; return L;
}
X.createLab = createLab;
function snapshot(L) { const HS = {}; for (const n in L.H) { const H = L.H[n], fs = {}; for (const k in H.fs) if (!H.fs[k].pb) fs[k] = H.fs[k]; HS[n] = Object.assign({}, H, { fs }); } return JSON.stringify({ v: 1, now: L.now, t0: L.t0, boot: L.boot, H: HS, W: L.W, P: L.P, N: L.N, T: L.T, seen: L.seen, ui: L.ui, seuil: L.seuil, st: L.st, job: L.job, sess: L.sessions.map(S => S.kind === 'ps' || S.kind === 'ios' ? { name: S.name, kind: S.kind, hist: S.hist.slice(-60) } : { name: S.name, cur: S.cur, stack: S.stack, sudo: S.sudo, hist: S.hist.slice(-100) }) }); }
function restore(spec, json) { const o = typeof json === 'string' ? JSON.parse(json) : json, L = { spec, t0: o.t0, now: o.now, boot: o.boot, H: o.H, W: o.W, P: o.P, N: o.N, T: o.T, seen: o.seen || {}, ui: o.ui || {}, seuil: o.seuil, st: o.st, job: o.job, R: {}, sessions: [], saved: {} }; for (const s of o.sess || []) L.saved[s.name] = s; for (const n in L.H) for (const p of Object.keys(L.H[n].pkgs)) if (PK[p]) installBins(L.H[n], p, L.boot - 6 * 864e5, true); for (const r of Object.keys((spec && spec.routers) || {})) L.R[r] = { out: [] }; return L; }
X.snapshot = snapshot; X.restore = restore;
// exécution d'une ligne sans terminal (jeux, essais)
function runAs(L, host, user, line, cwd) { const H = L.H[host]; let out = ''; const u = pw(H, user) || { home: '/' }, io = { out: t => { out += t; }, err: t => { out += t; }, inp: null }, pr = parse(line); if (pr.err || pr.incomplete) return { out: 'bash: syntax error', code: 2 }; const ctx = { L, H, S: null, user, cwd: cwd || u.home, vars: {}, args: ['bash'], funcs: {}, last: 0, umask: 0o022 }; let code; try { code = runNode(pr.ast, ctx, io); } catch (e) { if (e instanceof ExitSig) code = e.code; else throw e; } return { out, code }; }
X.runAs = runAs;
// ===================================================================== lecture de l'état par les objectifs (sans laisser de trace dans les journaux)
const quiet = X.quiet, dev = (L, n) => X.devOf(L, n), site = (L, from, url) => X.page(L, from, url);
const api = X.api = {
  dev, host: (L, n) => L.H[n], file: (L, n, p) => { const x = node(L.H[n], p); return x && x.t === 'f' ? x.c || '' : null; }, exists: (L, n, p) => !!node(L.H[n], p, false), files: (L, n, p) => kids(L.H[n], p),
  active: (L, n, u) => (L.H[n].svc[unitName(u)] || {}).active === 'active', enabled: (L, n, u) => isEnabled(L.H[n], unitName(u)) === 'enabled', ip: (L, n) => conf(L, dev(L, n)), seen, quiet, site, code: (L, from, url) => site(L, from, url).code || 0,
  joint: (L, n, ip, o) => quiet(L, () => X.joint(L, dev(L, n), ip, o)), porte: (L, n, ip, p) => quiet(L, () => X.porte(L, dev(L, n), ip, p)), dns: (L, from, q) => quiet(L, () => { const D = dev(L, from), s = conf(L, D).dns ? conf(L, D).dns[0] : '127.0.0.1'; const r = s ? query(L, D, s, q, 'A') : { err: 'sans-dns' }; return r.an && r.an.length ? lc(r.an[r.an.length - 1].data) : null; }),
  pct: (L, n) => X.disk.dfRow(L.H[n], L.H[n].mounts[0]).pct, ios: (L, n) => L.N.D[n], port: (L, n, p) => L.N.D[n].ifs[p], saved: (L, n) => L.N.D[n].start === X.runCfg(L.N.D[n]), pingRt: (L, ip) => X.net.pingFrom(L, 'rt-siege', ip).ok,
  show: (L, d, w, f) => seen(L, 'show', e => e.d === d && [].concat(w).includes(e.w) && (!f || f(e))), read: (L, n, p) => (L.st.reads || []).includes(n + ':' + p), journal: (L, n, u) => (L.st.journal || []).some(x => x.host === n && (x.units || []).includes(unitName(u))) || (L.st.sysctl || []).some(x => x.verb === 'status' && x.units.includes(unitName(u))),
  ran: (L, re, n) => (L.st.lines || []).some(x => (!n || x.h === n) && re.test(x.l)) || (L.st.wl || []).some(x => (!n || x.h === n) && re.test(x.l)), run: runAs, sondes: L => X.sondes(L), clone: L => restore(L.spec, snapshot(L)), T: L => L.T, saw: (L, k) => !!L.seen[k], act: (L, op, a) => X.G0.act(L, op, a),
};

// ===================================================================== aide en français, à côté du message d'origine (jamais à sa place)
const AIDES = [
  [/Syntax check failed with: .*unexpected ([^,]+), expecting "," or/, m => 'il manque sans doute une virgule juste avant l\'endroit indiqué. Les deux nombres après le nom du fichier sont la ligne et la colonne.'],
  [/Syntax check failed with: .*unexpected end of file/, () => 'le fichier se termine trop tôt : il manque une accolade } ou un crochet ] à la fin.'],
  [/Syntax check failed with: .*does not match the prefix/, () => 'la plage d\'adresses (pool) sort du réseau déclaré dans subnet. Refais le calcul du masque.'],
  [/Syntax check failed with: .*interface '(.+?)' doesn't exist/, m => `cette machine n'a pas de carte ${m[1]}. Son vrai nom s'affiche avec ip -br a.`],
  [/Syntax check failed with: .*unexpected keyword "(.+?)"/, m => `Kea ne connaît pas le mot ${m[1]} à cet endroit : faute de frappe, ou bloc mal placé.`],
  [/Syntax check failed with: .*Unable to open/, () => 'fichier introuvable. Vérifie le chemin, et le sudo.'],
  [/Syntax check failed/, () => 'la configuration contient une erreur. Lis la fin de la ligne : elle donne le fichier, la ligne et la cause.'],
  [/DHCPSRV_CFGMGR_NEW_SUBNET4 .*added to configuration: (\S+) [^]*$/, m => `aucune erreur : Kea a bien lu le réseau ${m[1]}. Rien n'est appliqué tant que le service n'est pas redémarré.`, /^kea-dhcp4|sudo kea-dhcp4/],
  [/named\.conf\.\S+:(\d+): (.*)/, m => `faute dans la configuration de BIND, vers la ligne ${m[1]}. ${/missing ';'/.test(m[2]) ? 'Il manque un point-virgule juste avant.' : 'Compare avec le modèle.'}`],
  [/^zone (\S+)\/IN: loaded serial (\d+)\nOK/m, m => `la zone est juste. ${m[2]} est son numéro de série.`],
  [/has no address records/, () => 'le serveur de noms annoncé par NS n\'a pas d\'adresse dans la zone. Un point final oublié fait souvent cela : sans point, BIND ajoute le nom de la zone à la fin.'],
  [/not loaded due to errors/, () => 'la zone est refusée. La première ligne donne le fichier, le numéro de ligne et la cause.'],
  [/not all zones|rndc: 'reload' failed/, () => 'la configuration contient une faute : named-checkconf te dira où.'],
  [/rndc: neither/, () => 'rndc a besoin des droits d\'administrateur : ajoute sudo.'],
  [/status: NXDOMAIN|not found: 3\(NXDOMAIN\)|server can't find \S+: NXDOMAIN/, () => 'le serveur a répondu : ce nom n\'existe pas.'],
  [/status: SERVFAIL|2\(SERVFAIL\)/, () => 'le serveur connaît la zone mais n\'a pas pu la charger, ou il ne joint pas son voisin. Regarde son journal.'],
  [/no servers could be reached/, () => 'aucun serveur DNS n\'a répondu à cette adresse.'],
  [/nginx: \[emerg\] (.*) in (\S+):(\d+)/, m => `faute dans ${m[2]}, vers la ligne ${m[3]}. ${/invalid number of arguments|not terminated|expecting/.test(m[1]) ? 'Souvent, un point-virgule manque sur cette ligne ou sur celle d\'avant.' : 'Relis le mot cité entre guillemets.'}`],
  [/nginx: \[emerg\] open\(\) "(\S+)" failed \(2/, m => `le raccourci ${m[1]} pointe vers un fichier qui n'existe pas.`],
  [/sshd_config:? line (\d+)/, m => `faute dans la configuration de SSH, ligne ${m[1]}. Corrige-la avant de relancer le service.`],
  [/ifup: failed to bring up/, () => 'la carte n\'a pas pu être réglée. Relis /etc/network/interfaces : adresse avec son masque, puis passerelle du même réseau.'],
  [/RTNETLINK|Network is unreachable/, () => 'ce serveur n\'a pas encore d\'adresse, ou pas de passerelle.'],
  [/Temporary failure (in name resolution|resolving)/, () => 'le nom n\'est pas traduit : la machine n\'a pas de réseau, ou /etc/resolv.conf ne désigne aucun serveur DNS qui répond.'],
  [/Destination Host Unreachable/, () => 'personne ne répond à cette adresse sur le réseau local.'],
  [/^506 Cannot talk to daemon/m, () => 'le service chrony ne tourne pas.'],
  [/^501 Not authorised/m, () => 'cette question est réservée à l\'administrateur : ajoute sudo.'],
  [/^sudo: cd: command not found/m, () => 'cd fait partie du shell, sudo ne peut pas la lancer. Regarde le dossier avec sudo ls et son chemin.'],
  [/enter a username matching/, () => 'un nom de compte s\'écrit en minuscules, sans accent ni espace.'],
  [/^bash: (\S+): command not found/m, m => { const n = m[1]; if (/[A-Z]/.test(n) && CMD[n.toLowerCase()]) return `Linux distingue majuscules et minuscules : essaie ${n.toLowerCase()}.`; if (['adduser', 'useradd', 'usermod', 'userdel', 'deluser', 'groupadd', 'groupdel', 'addgroup', 'nginx', 'kea-dhcp4', 'rndc', 'sshd', 'ifup', 'ifdown'].includes(n)) return `${n} est réservée à l'administrateur : mets sudo devant.`; if (/^(sed|awk|vi|vim|tee|wget|tcpdump|tree|htop|top|traceroute)$/.test(n)) return `${n} existe sur un vrai Linux, mais ce simulateur ne la connaît pas. Pour modifier un fichier ici, utilise nano.`; const h = near(n); return h ? `la commande ${n} n'existe pas. Voulais-tu taper ${h} ?` : /^[a-z]+-/.test(n) ? `il manque sans doute une espace entre la commande et ses options.` : `${/^(ipconfig|nslookup.exe|dir|cls)$/.test(n) ? 'c\'est une commande de Windows : regarde sur quelle machine tu es. Sinon, ' : ''}aucune commande ne s'appelle ${n} ici. Vérifie l'orthographe, ou si le logiciel est installé.`; }],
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
  [/Can't connect to MySQL server on '\S+' \(\[Errno 111\]/, () => 'la machine de la base répond, mais aucun programme n\'écoute sur le port 3306 : va voir le service mariadb là-bas.'],
  [/Can't connect to MySQL server on '\S+' \(timed out/, () => 'la machine de la base ne répond pas du tout : cherche du côté du chemin.'],
  [/No space left on device|Got errno 28/, () => 'plus de place sur le disque. df -h dit lequel, du dit qui prend la place.'],
  [/^ERROR 2002 \(HY000\)/m, () => 'le service mariadb ne tourne pas sur cette machine.'], [/^ERROR 1698/m, () => 'la base n\'accepte ce compte qu\'avec les droits d\'administrateur : ajoute sudo.'],
  [/^nc: .*Connection refused/m, () => 'la machine refuse : le chemin est bon, mais aucun programme n\'écoute sur ce port.'], [/^nc: .*timed out/m, () => 'aucune réponse : un filtre bloque, ou le chemin est coupé.'],
  [/^HTTP\/1\.1 502/m, () => '502 : nginx répond, mais le programme derrière lui ne répond pas.'], [/^HTTP\/1\.1 503/m, () => '503 : l\'application répond, et dit qu\'il lui manque quelque chose.'],
  [/^curl: \(7\)/m, () => 'aucun serveur web ne répond à cette adresse. Le service tourne-t-il ?'],
  [/^curl: \(6\)|Could not resolve hostname|Name or service not known/m, () => 'ce nom de machine est inconnu du DNS. Vérifie l\'orthographe.'],
  [/Permission denied, please try again/, () => 'compte ou mot de passe incorrect. Le compte demandé est écrit avant le @.'],
  [/^su: Authentication failure/m, () => 'mauvais mot de passe, ou compte verrouillé.'],
  [/already exists/, () => 'ce nom est déjà pris : inutile de le créer.'],
  [/does not exist/, () => 'ce nom n\'existe pas sur cette machine. Vérifie l\'orthographe.'],
  [/^bash: syntax error/m, () => 'la ligne est mal construite. Cherche un symbole en trop ou oublié : | & ; ( ) >'],
];
const near = n => { const so = x => [...x].sort().join(''); let b = null, bd = 3; for (const k of ['ls', 'cd', 'pwd', 'cat', 'less', 'head', 'tail', 'mkdir', 'touch', 'cp', 'mv', 'rm', 'grep', 'whoami', 'hostname', 'date', 'clear', 'man', 'chmod', 'chown', 'sudo', 'systemctl', 'journalctl', 'nano', 'exit', 'history', 'groups', 'passwd', 'curl', 'echo', 'sort', 'find', 'apt', 'nginx', 'dig', 'host', 'ping', 'ss', 'rndc', 'chronyc', 'named-checkzone', 'named-checkconf', 'kea-dhcp4', 'diff', 'nc', 'mariadb', 'du', 'df']) { if (so(n) === so(k)) return k; const d = lev(n, k); if (d < bd && d < Math.max(2, k.length - 1) && d <= Math.ceil(k.length / 3)) { b = k; bd = d; } } return b; };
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
  if (/^\(aide\)/.test(t)) return 'bdp-aide'; if (/^\(simulation/.test(t)) return 'sys';
  if (/^●|^\s+Active: active/.test(t)) return 'bdp-ok'; if (/^×|^\s+Active: failed/.test(t)) return 'bdp-ko'; if (/^○|^\s+Active: inactive/.test(t)) return 'bdp-dim';
  if (/^[A-Z][a-z]{2} \d\d \d\d:\d\d:\d\d \S+ \S+: /.test(t)) return /(error|emerg|fail|Fail|denied|status=[1-9]|NOT in sudoers)/.test(t) ? 'bdp-ko' : /(Started|Accepted)/.test(t) ? 'bdp-ok' : 'bdp-log';
  if (/^\d{4}-\d\d-\d\d \d\d:\d\d ERREUR/.test(t)) return 'bdp-ko'; if (/^\d{4}-\d\d-\d\d \d\d:\d\d ALERTE|^(Warning|WARNING|Hint: )/.test(t)) return 'bdp-warn';
  if (/^(bash: |Error: |Failed to |Job for |sudo: |ssh: |curl: \(|nginx: (\[emerg\]|configuration file .* failed)|fatal: |Syntax check failed|dns_|zone \S+: (loading|not loaded|has |NS )|rndc: |ifup: |Cannot find device|\/etc\/\S+:\d+: |\/etc\/ssh\S+:? line|;; (communications error|no servers)|50[16] |Sorry, |su: |Host key verification|Permission denied|[a-z]+: (cannot|invalid|unrecognized|missing|failed|changing|target|.*: (No such|Is a dir|Permission|Not a dir))|(useradd|usermod|userdel|groupadd|groupdel|passwd|id): (?!password (updated|changed))|Unit \S+ could not|No manual entry|\S+ is not in the sudoers|.*Permission denied( \(.*\))?\.?$)/.test(t)) return 'err';
  if (/^(info: |Setting up |Created symlink|passwd: password (updated|changed)|nginx: .*(ok|successful)$|64 bytes from|All packages are up to date|HTTP\/1\.1 200|OK$|zone \S+: loaded serial|server reload successful|\^\*)/.test(t)) return 'bdp-ok'; if (/^HTTP\/1\.1 4/.test(t)) return 'err'; if (/^(Installing|Summary:|Upgrading:|REMOVING:|Get:\d|Hit:\d|Fetched )/.test(t)) return 'bdp-dim'; return 'bdp-n';
}

// ===================================================================== deux sortes de sessions : bash et PowerShell
const bash = { session, exec, prompt, complete };
const isW = (L, n) => !!L.W[n], isN = (L, n) => !!L.N.D[n];
const session2 = (L, n) => { if (L.H[n]) return bash.session(L, n); const S = isN(L, n) ? X.iosSession(L, n) : X.winSession(L, n), sv = L.saved && L.saved[n]; if (sv) S.hist = sv.hist || []; L.sessions = L.sessions.filter(x => x.name !== n); L.sessions.push(S); return S; };
const exec2 = (S, l) => S.kind === 'ios' ? X.iosExec(S, l) : S.kind === 'ps' ? X.winExec(S, l) : bash.exec(S, l), prompt2 = S => S.kind === 'ios' ? X.iosPrompt(S) : S.kind === 'ps' ? X.winPrompt(S) : bash.prompt(S), complete2 = (S, l) => S.kind === 'ios' ? X.iosComplete(S, l) : S.kind === 'ps' ? X.winComplete(S, l) : bash.complete(S, l);
function classify2(t) {
  if (/^\[Aide\]/.test(t)) return 'bdp-aide'; if (/^[A-Z][a-z]{2} [ \d]\d [\d:.]+ CEST: %/.test(t)) return /denied|changed state to (down|administratively)|ERR_DISABLE/.test(t) ? 'bdp-ko' : 'bdp-log'; if (/^!+$|^Success rate is 100|succeeded!$/.test(t)) return 'bdp-ok'; if (/^\.+$|^Success rate is 0|^%|^\s*\^$|^nc: |^ERROR \d|\(aucun|^mariadb/.test(t)) return 'err'; if (/^Gi\S+ .* (notconnect|disabled|err-disabled|inactive) /.test(t)) return 'bdp-warn'; if (/^HTTP\/1\.1 5/.test(t)) return 'err';
  if (/^(sftp> |Connected to |Uploading |Fetching )|100% /.test(t)) return 'bdp-ok'; if (/^AVERTISSEMENT|^DNS request timed out|^\*\*\* /.test(t)) return 'bdp-warn'; if (/ : (Le terme «|Impossible|Échec|La zone|Argument|ArgumentNotValid|Le nom|Le serveur distant)|^Au caractère Ligne|^\+ |^ {4}\+ |^(remote open|remote mkdir|dest open|Une erreur s'est produite|L'erreur suivante)|TcpTestSucceeded : False|PingSucceeded .*: False/.test(t)) return 'err'; if (/^Réponse de .*TTL=|TcpTestSucceeded : True|^La commande s'est terminée/.test(t)) return 'bdp-ok'; return classify(t);
}
// ===================================================================== onglets et schéma : la vraie topologie, colorée par l'état des liens
const bad = (L, n) => Object.keys(L.H[n].svc).filter(u => L.H[n].svc[u].active === 'failed');
function tabInfo(L, n) { if (L.N.D[n]) { const D = L.N.D[n]; return { ok: true, label: `${D.kind === 'sw' ? 'Switch' : 'Routeur'} · ${D.model}` }; } if (L.H[n]) return { ok: !!L.H[n].ip && !bad(L, n).length, label: `Debian 13 · ${L.H[n].ip || 'sans adresse'}` }; const W = L.W[n]; if (!W) return { ok: true, label: '' }; const c = conf(L, W); return { ok: !!c.ip && c.src !== 'apipa', label: `Windows 11 · ${c.src === 'media' ? 'câble muet' : c.ip}` }; }
const legend = '<span class="full">lien actif</span><span class="bdp-lg-down">lien éteint, ou appareil en défaut</span><span class="idle">sans terminal dans cette mission</span>';
const POS = { Internet: [70, 40], 'rt-siege': [225, 40], 'sw-coeur': [400, 40], 'srv-dns01': [675, 26], 'srv-web01': [675, 82], 'srv-bdd01': [675, 138], 'sw-etage1': [180, 150], 'sw-billet': [440, 150], 'PC-COMPTA01': [80, 255], 'PC-COMM02': [225, 255], 'GUICHET-02': [370, 255], 'GUICHET-03': [515, 255], 'IMP-GUICHET': [660, 255] };
const court = p => p.replace('Gi1/0/', 'port ').replace('Gi0/0/', 'Gi0/0/').replace('eth0', '').replace('fibre', '');
function drawTopo(svg, lab, L, sel, RT, esc) {
  const tabs = Object.keys(lab.routers || {}), o = [], W = n => /^Internet$/.test(n) ? 92 : 128;
  for (const l of L.N.links) { const [a, pa] = l.a, [b, pb] = l.b, A = POS[a], B = POS[b]; if (!A || !B) continue; const up = b === 'Internet' ? L.N.wan === 'ok' && !L.N.D['rt-siege'].ifs['Gi0/0/1'].shut : X.net.portUp(L, a, pa), srv = /^srv/.test(a), d = srv ? `M${B[0] + 64} ${B[1]}H560V${A[1]}H${A[0] - 60}` : a === 'rt-siege' || b === 'Internet' ? `M${A[0]} ${A[1]}H${B[0]}` : `M${A[0]} ${A[1]}V${(A[1] + B[1]) / 2 + (/^sw/.test(a) ? 0 : 6)}H${B[0]}V${B[1]}`; o.push(`<path d="${d}" class="bdp-tl ${up ? 'up' : 'down'}"/>`);
    const t = /^(PC|GUI|IMP)/.test(a) ? [A[0] + 6, A[1] - 27, court(pb)] : srv ? [566, A[1] - 6, court(pb)] : null; if (t) o.push(`<text x="${t[0]}" y="${t[1]}" class="bdp-tsub">${esc(t[2])}</text>`); }
  for (const [n, [x, y]] of Object.entries(POS)) {
    const D = L.N.D[n], t = tabs.includes(n), w = W(n), info = n === 'Internet' ? 'opérateur' : D ? (D.kind === 'sw' ? 'switch' : 'routeur') : conf(L, dev(L, n)).src === 'media' ? 'câble muet' : conf(L, dev(L, n)).ip || 'sans adresse', ok = n === 'Internet' ? L.N.wan === 'ok' : D ? true : n in L.H ? !bad(L, n).length && X.net.portUp(L, n, 'eth0') : !!conf(L, dev(L, n)).ip && conf(L, dev(L, n)).src !== 'apipa' && X.net.portUp(L, n, 'eth0');
    o.push(`<g class="bdp-tn ${ok ? 'up' : 'down'} ${t ? 'tab' : 'idle'} ${D ? 'net' : ''} ${sel === n ? 'here' : ''}" ${t ? `data-r="${esc(n)}" tabindex="0" role="button" aria-label="Terminal de ${esc(n)}"` : ''}><rect x="${x - w / 2}" y="${y - 21}" width="${w}" height="42" rx="${D ? 8 : 12}" class="bdp-tbox"/><circle cx="${x + w / 2 - 12}" cy="${y - 9}" r="4" class="bdp-tled"/><text x="${x - w / 2 + 10}" y="${y - 3}" class="bdp-tnm">${esc(n)}</text><text x="${x - w / 2 + 10}" y="${y + 13}" class="bdp-tip">${esc(info)}</text></g>`);
  }
  svg.innerHTML = o.join('');
}
// ===================================================================== contrat ENGINE
const consoles = L => [{ id: 'glpi', label: 'Assistance', url: 'https://assistance.aurora-sport.fr', mount: (el, ctx) => X.con.mount(el, ctx) }, { id: 'terrain', label: 'Sur place', url: 'http://sur-place/', mount: (el, ctx) => X.terrain.mount(el, ctx) }];
const help = (S, l) => S && S.kind === 'ios' ? X.iosHelp(S, l || '') : S && S.kind === 'ps' ? '' : X.HELP;
X.engine = { session: session2, exec: exec2, prompt: prompt2, complete: complete2, classify: classify2, writeText, tabInfo, help };
G.ENGINE = Object.assign({}, X.engine, { createLab, snapshot, restore, legend, drawTopo, api, consoles });
})(typeof window !== 'undefined' ? window : globalThis);

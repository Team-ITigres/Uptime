/* Uptime · Répondre à un incident (BTS SIO SISR) — adaptateur window.ENGINE : création d'une mission, sauvegarde, sessions bash,
   aide en français, lecture de l'état par les objectifs, schéma. Copie du moteur de « Détecter une attaque ». */
(function (G) {
'use strict';
const X = G.BRE;
const { BUILTIN, BreakSig, ExitSig, MB, PATHDIRS, PK, ShErr, can, fmt, hash, installBins, isEnabled, isSudoer, kids, lev, mkc, mountUsed, node, norm, openWriter, parse, pw, real, runNode, unitFiles, unitName } = X._;
const { seen } = X;
void MB; void fmt; void hash;

// ===================================================================== création d'une mission
const Hp = X.helpers = {
  write(H, p, c, m = 0o644, u = 0, g = 0, o = {}) { H.fs[p] = Object.assign({ t: 'f', m, u, g, c, mt: H.boot }, o); }, dir(H, p, m = 0o755, u = 0, g = 0) { H.fs[p] = { t: 'd', m, u, g, mt: H.boot }; }, edit(H, p, f) { H.fs[p].c = f(H.fs[p].c); },
  captures(H, L2) { Hp.dir(H, '/srv/captures'); for (const n of L2) H.fs[`/srv/captures/${n}.pcap`] = Object.assign(X.pcapNode(n), { mt: X.capInfo(n).d + 6e5 }); },
  // sonde déjà réglée : règles publiques, règles maison, service en marche
  sonde(L, H, maison) { X.pose(L, H, 'suricata'); X.pose(L, H, 'jq'); Hp.write(H, '/etc/suricata/suricata.yaml', X.yamlAurora()); Hp.write(H, '/var/lib/suricata/rules/suricata.rules', X.ET); Hp.write(H, X.LOCAL, maison == null ? X.MAISON : maison); },
  // rejouer des lignes sans laisser de trace ni faire courir l'horloge (dossier de preuves déjà rempli, par exemple)
  rejouer(L, h, user, cwd, lignes, t) { const m = L.mute, n = L.now; L.mute = true; if (t) L.now = t; for (const l of lignes) { const r = runAs(L, h, user, l, cwd); L.now += 20000; if (r.code) console.warn('rejouer', l, r.out); } L.now = n; L.mute = m; },
};
// les machines sans terminal dans cette mission existent quand même sur le réseau
const voisins = L => { for (const n in X.APPAREILS) L.P[n] = Object.assign({ name: n, os: X.APPAREILS[n].kind }, X.APPAREILS[n]); for (const n in X.HOSTS) if (!/^vm1/.test(n) && !L.H[n] && !(L.spec.hosts || []).includes(n) && !(L.spec.routers || {})[n]) L.P[n] = { name: n, os: 'linux', kind: 'linux', ip: X.HOSTS[n].ip }; };
function createLab(spec) {
  spec = spec || {}; const t0 = spec.t0 || X.T0, names = Object.keys(spec.routers || {}), L = { spec, t0, now: t0, boot: t0 - (4 * 864e5 + 2 * 36e5 + 13 * 6e4), H: {}, P: {}, st: { cmds: {} }, R: {}, sessions: [], job: 1480, ui: {}, carnet: {}, iris: null, pve: null, ver: 0 };
  voisins(L); if ((spec.hosts || []).concat(names).includes('pve01')) L.pve = X.pveNeuf(); if (spec.journaux || (spec.hosts || []).concat(names).includes('srv-siem01')) X.siemDemarre(L, spec);
  L.mute = true; for (const n of new Set([...names, ...(spec.hosts || [])])) if (X.HOSTS[n]) { L.now = L.boot; L.H[n] = X.makeHost(L, n); X.garnir(L, L.H[n], spec); } if (spec.prep) spec.prep(L, Hp); L.mute = false; for (const n in L.H) { L.now = L.boot; if (!L.H[n].off) X.bootHost(L, L.H[n]); X.animer(L, L.H[n]); L.H[n].boot0 = L.boot - 40 * 864e5; }
  for (const n in L.H) { const H = L.H[n]; if (H.suri) H.suri.due = !!spec.fluxDepart; for (const m of H.mounts) if (m.target != null) { m.base = 0; m.base = Math.max(0, Math.round(m.size * m.target - mountUsed(H, m))); delete m.target; } } L.now = t0; if (L.siem) { L.siem.due = false; X.siemFichiers(L); } if (L.pve) { if (spec.pve) spec.pve(L.pve, L); X.pveRelier(L); } if (spec.iris) L.iris = X.irisNeuf(spec.iris); if (spec.after) { L.mute = true; spec.after(L, Hp); L.mute = false; }
  L.st = { cmds: {} }; for (const n in L.H) L.H[n].journal.sort((a, b) => a.t - b.t); for (const r of names) L.R[r] = { out: [] }; L.ui = { route: spec.route || null }; return L;
}
X.createLab = createLab;
// une sauvegarde ne garde que les fichiers changés depuis le début de la mission : le reste se refabrique à l'identique
const bases = new WeakMap();
const base = spec => { let b = bases.get(spec); if (!b) { b = {}; const N = createLab(spec); for (const n in N.H) { b[n] = {}; for (const k in N.H[n].fs) if (!N.H[n].fs[k].pb) b[n][k] = JSON.stringify(N.H[n].fs[k]); } bases.set(spec, b); } return b; };
function snapshot(L) { const HS = {}; for (const n in L.H) { const H = L.H[n], fs = {}; const B = (base(L.spec)[n]) || {}, ote = []; for (const k in H.fs) if (!H.fs[k].pb && JSON.stringify(H.fs[k]) !== B[k]) fs[k] = H.fs[k]; for (const k in B) if (!H.fs[k]) ote.push(k); HS[n] = Object.assign({}, H, { fs, ote, journal: H.journal.slice(-120) }); } const keep = Object.assign({}, L.st, { ev: (L.st.ev || []).slice(-200) }); return JSON.stringify({ v: 1, now: L.now, t0: L.t0, boot: L.boot, H: HS, siem: L.siem, carnet: L.carnet, iris: L.iris, pve: L.pve, st: keep, job: L.job, ui: L.ui, sess: L.sessions.map(S => ({ name: S.name, cur: S.cur, stack: S.stack, sudo: S.sudo, hist: S.hist.slice(-100) })) }); }
function restore(spec, json) { const o = typeof json === 'string' ? JSON.parse(json) : json, L = { spec, t0: o.t0, now: o.now, boot: o.boot, H: o.H, P: {}, siem: o.siem, carnet: o.carnet || {}, iris: o.iris || null, pve: o.pve || null, st: o.st, job: o.job, ui: o.ui || {}, R: {}, sessions: [], saved: {}, ver: 0 }; voisins(L); for (const n in L.H) { const H = L.H[n], B = base(spec)[n] || {}, fs = {}, ote = new Set(H.ote || []); for (const k in B) if (!ote.has(k) && !H.fs[k]) fs[k] = JSON.parse(B[k]); H.fs = Object.assign(fs, H.fs); delete H.ote; } for (const s of o.sess || []) L.saved[s.name] = s; for (const n in L.H) for (const p of Object.keys(L.H[n].pkgs)) if (PK[p]) installBins(L.H[n], p, L.boot - 6 * 864e5, true); if (L.siem) X.siemFichiers(L); for (const r of Object.keys((spec && spec.routers) || {})) L.R[r] = { out: [] }; return L; }
X.snapshot = snapshot; X.restore = restore;
// exécution d'une ligne sans terminal (jeux, solutions des consoles)
function runAs(L, host, user, line, cwd) { const H = L.H[host]; let out = ''; const u = pw(H, user) || { home: '/' }, io = { out: t => { out += t; }, err: t => { out += t; }, inp: null }, pr = parse(line); if (pr.err || pr.incomplete) return { out: 'bash: syntax error', code: 2 }; const ctx = { L, H, S: null, user, cwd: cwd || u.home, vars: {}, args: ['bash'], funcs: {}, last: 0, umask: 0o022 }; let code; try { code = runNode(pr.ast, ctx, io); } catch (e) { if (e instanceof ExitSig) code = e.code; else throw e; } return { out, code }; }
X.runAs = runAs;

// ===================================================================== lecture de l'état par les objectifs (sans laisser de trace)
const quiet = (L, f) => { const m = L.mute, a = L.st, n = L.now, s = L.siem; L.mute = true; L.siem = null; const sv = {}; for (const h in L.H) { sv[h] = L.H[h].fs; L.H[h].fs = Object.assign({}, L.H[h].fs); for (const k of ['fast.log', 'eve.json']) { const p = '/var/log/suricata/' + k; if (L.H[h].fs[p]) L.H[h].fs[p] = Object.assign({}, L.H[h].fs[p]); } } try { return f(); } finally { L.mute = m; L.st = a; L.now = n; L.siem = s; for (const h in L.H) L.H[h].fs = sv[h]; } };
const SO = 'srv-sonde01';
const api = X.api = {
  host: (L, n) => L.H[n], file: (L, n, p) => { const x = node(L.H[n], p); return x && x.t === 'f' ? x.c || '' : null; }, exists: (L, n, p) => !!node(L.H[n], p, false), active: (L, n, u) => (L.H[n].svc[unitName(u)] || {}).active === 'active', enabled: (L, n, u) => isEnabled(L.H[n], unitName(u)) === 'enabled', seen, quiet, pkg: (L, n, p) => !!L.H[n].pkgs[p],
  ran: (L, re, h) => (L.st.lines || []).some(x => (!h || x.h === h) && re.test(x.l)), okran: (L, re, h) => (L.st.lines || []).some(x => (!h || x.h === h) && re.test(x.l) && x.c === 0),
  // la configuration écrite sur le disque : { cfg, regles, fautes, exc } ou { err }
  suri: (L, n = SO) => X.suriCharger(L.H[n]), vif: (L, n = SO) => (X.suriOn(L.H[n]) ? { ifc: L.H[n].suri.ifc, vars: L.H[n].suri.vars, exc: L.H[n].suri.exc, regles: X.suriRegles(L.H[n]) } : null),
  vm: (L, id) => (L.pve ? L.pve.V[id] || null : null), tag: (L, id) => X.tagVm(L, id), iris: L => L.iris, expire: (L, n, u) => X.expire(L.H[n], u), verrou: (L, n, u) => X.locked(L.H[n], u),
  web: (L, de, url) => quiet(L, () => X.essaiWeb(L, L.H[de], url)), run: (L, n, l, u = 'root') => quiet(L, () => runAs(L, n, u, l)),
};

// ===================================================================== aide en français, à côté du message d'origine (jamais à sa place)
const AIDES = [
  [/net0\.model: property is missing/, () => 'net0 commence par le modèle de carte et l\'adresse MAC. Recopie la ligne de qm config, et ne change que tag.'], [/Configuration file 'nodes\/pve01\/qemu-server\/(\d+)/, m => `aucune VM ne porte le numéro ${m[1]}. qm list les affiche.`], [/snapname: invalid format/, () => 'un nom d\'instantané commence par une lettre. Ensuite : lettres sans accent, chiffres, tirets.'], [/VM (\d+) already exists/, m => `le numéro ${m[1]} est pris. N'écrase jamais la machine compromise : choisis un autre numéro.`], [/volume '(.+?)' does not exist/, () => 'recopie le nom entier de l\'archive, tel que pvesm list l\'affiche, « Z » compris.'], [/protection mode enabled/, () => 'cette VM est protégée contre la suppression. C\'est voulu.'],
  [/computed checksums? did NOT match/, () => 'au moins un fichier a changé depuis le calcul de son empreinte. Lequel ? Il est marqué FAILED.'], [/no properly formatted checksum/, () => 'ce fichier ne contient pas de liste d\'empreintes.'], [/Refusing to write archive contents to terminal/, () => 'dis à tar où écrire : -f archive.tar.gz, ou -f - pour envoyer l\'archive dans un tube ou à ssh.'], [/not in gzip format/, () => 'ce fichier n\'est pas une archive tar.gz. file te dit ce que c\'est.'], [/I cannot figure out how to interpret/, () => 'la date s\'écrit entre guillemets : "2028-03-17" ou "2028-03-17 02:00".'], [/\[emerg\] (?:directive|unknown|unexpected)/, () => 'nginx cite la ligne à relire. Souvent : un point-virgule oublié, ou une accolade.'], [/Permission denied \(publickey\)/, () => 'ce compte n\'a pas de clé reconnue là-bas. Tu te connectes avec ton compte : alternant.'], [/must be privileged to use -u/, () => 'lire les tâches d\'un autre compte demande sudo.'], [/ERROR 1064/, () => 'la forme attendue : ALTER USER \'materiel\'@\'localhost\' IDENTIFIED BY \'nouveau\';'],
  [/failed to find interface|No such device exists/, () => 'cette carte réseau n\'existe pas sur cette machine. ip -br a donne les vrais noms.'],
  [/conf-yaml-loader: Failed to parse .* line (\d+)/, m => `suricata.yaml est mal écrit vers la ligne ${m[1]}. Regarde les espaces du début de ligne, les guillemets et les deux-points.`], [/failed to parse address/, () => 'adresse ou réseau mal écrit dans la configuration.'], [/threshold-config: pcre_match parse error, line (\d+)/, m => `threshold.config, ligne ${m[1]} : forme attendue « suppress gen_id 1, sig_id NUMÉRO, track by_src, ip ADRESSE ».`], [/No rule files match the pattern (\S+)/, m => `le fichier ${m[1]} n'existe pas encore. Pour les règles publiques : suricata-update.`], [/successfully loaded\. Exiting/, () => 'la configuration est bonne. Rien n\'est appliqué tant que le service n\'est pas démarré ou rechargé.'], [/logging directory .* doesn't exist/, () => 'crée d\'abord le dossier des résultats avec mkdir.'], [/suricata-command\.socket: No such file/, () => 'la sonde ne tourne pas : personne ne répond.'],
  [/can't parse filter expression/, () => 'tcpdump ne comprend pas ce filtre. Exemples : host 10.20.30.77, tcp port 22, dst port 53. Une expression avec des crochets se met entre guillemets simples.'],
  [/^jq: (parse )?error/m, () => 'jq n\'a pas compris. Le filtre se met entre guillemets simples, et le fichier doit contenir du JSON.'],
  [/not found: 3\(NXDOMAIN\)/, () => 'le serveur a répondu : ce nom n\'existe pas.'], [/Network is unreachable/, () => 'cette machine n\'a pas de chemin vers cette adresse.'], [/Destination Host Unreachable/, () => 'personne ne répond à cette adresse sur le réseau local.'],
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
const near = n => { const so = x => [...x].sort().join(''); let b = null, bd = 3; for (const k of ['ls', 'cd', 'pwd', 'cat', 'less', 'head', 'tail', 'mkdir', 'touch', 'cp', 'mv', 'rm', 'grep', 'whoami', 'hostname', 'date', 'clear', 'man', 'chmod', 'chown', 'sudo', 'systemctl', 'journalctl', 'nano', 'exit', 'history', 'groups', 'passwd', 'curl', 'echo', 'sort', 'find', 'apt', 'host', 'ping', 'ss', 'qm', 'pvesm', 'qmrestore', 'sha256sum', 'tar', 'scp', 'strings', 'crontab', 'chage', 'usermod', 'nginx', 'jq', 'suricata', 'suricatasc', 'suricata-update', 'tcpdump', 'sed', 'sleep', 'diff']) { if (so(n) === so(k)) return k; const d = lev(n, k); if (d < bd && d < Math.max(2, k.length - 1) && d <= Math.ceil(k.length / 3)) { b = k; bd = d; } } return b; };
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
  const fin = (extra = {}) => { let out = outs.join(''); if (/\x1f\x8bTAR|\x7fELF/.test(out)) out = '(simulation) ces données sont faites pour la machine : à l\'écran, elles seraient illisibles. Envoie-les dans un fichier, avec > nom.'; if (out.endsWith('\n')) out = out.slice(0, -1); L.st.here = `${S.cur.host}:${S.cur.cwd}`; const h = aide(out, S.ln) || S.doc; S.doc = null; if (h) R.out.push(h); return Object.assign({ out }, extra); };
  const post = ctx => {
    if (ctx.pushShell) { const ps = ctx.pushShell; ctx.pushShell = null; S.stack.push(Object.assign({}, S.cur)); S.cur = { host: ps.host || S.cur.host, user: ps.user, cwd: ps.cwd, umask: 0o022, kind: ps.kind }; }
    if (ctx.exitReq != null) { const k = S.cur.kind; if (S.stack.length) { const from = S.cur.host; S.cur = S.stack.pop(); outs.push(k === 'ssh' ? `logout\nConnection to ${L.H[from].name} closed.\n` : k === 'sudo' || k === 'su' ? 'logout\n' : ''); } else outs.push(`logout\n(simulation) Ce terminal reste ouvert : c'est ta session sur ${L.H[S.cur.host].name}.\n`); }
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
function writeText(S, file, value) { if (value && !value.endsWith('\n')) value += '\n'; /* comme le vrai nano : sans cette fin de ligne, un echo >> se collerait à la dernière */ const L = S.L, H = L.H[S.cur.host]; const ctx = { L, H, S, user: S.cur.user, cwd: S.cur.cwd, vars: S.vars, umask: S.cur.umask }; const p = file.replace(/^~(?=\/|$)/, (pw(H, S.cur.user) || {}).home); const c = mkc(ctx, { out() {}, err() {} }, ['nano'], {}); L.R[S.name].out = []; const w = openWriter(c, p, false); if (w.err) throw Error(`Error writing ${file}: ${w.err}`); w.write(value && !value.endsWith('\n') ? value + '\n' : value); w.close(); L.now += 2000; L.st.nano = (L.st.nano || 0) + 1; }
function prompt(S) { const H = S.L.H[S.cur.host], u = S.cur.user, home = (pw(H, u) || {}).home; let d = S.cur.cwd; if (home && home !== '/' && (d === home || d.startsWith(home + '/'))) d = '~' + d.slice(home.length); return `${u}@${H.name}:${d}${u === 'root' ? '#' : '$'} `; }
function complete(S, line) {
  if (S.pend) return null; const H = S.L.H[S.cur.host]; const last = /([^\s|;&]*)$/.exec(line)[1], before = line.slice(0, line.length - last.length); const su = /(^|\s)sudo\s+$/.test(before); const first = !before.trim() || /[|;&]\s*$/.test(before) || su || /(^|\s)(which|man|type)\s+$/.test(before); let cands;
  if (first && !last.includes('/')) { const bins = new Set(Object.keys(BUILTIN).filter(x => /^[a-z]{2,}$/.test(x))); for (const d of PATHDIRS) if (S.cur.user === 'root' || su || !d.endsWith('sbin')) { const r = real(H, d); for (const k of kids(H, r)) bins.add(k); } cands = [...bins].filter(c => c.startsWith(last)).sort(); }
  else if (/systemctl\s+(status|start|stop|restart|reload|enable|disable|is-active|is-enabled)(\s+--now)?\s+$|journalctl(\s+\S+)*\s+-u\s+$/.test(before)) cands = unitFiles(H).filter(u => u.startsWith(last));
  else { const exp = last.replace(/^~(?=\/|$)/, (pw(H, S.cur.user) || {}).home || '~'); const dp = exp.includes('/') ? exp.slice(0, exp.lastIndexOf('/') + 1) : '', base = exp.slice(dp.length); const r = real(H, norm(dp || '.', S.cur.cwd)); if (!r || !H.fs[r] || H.fs[r].t !== 'd' || !can(H, S.cur.user, r, 'r')) return null; cands = kids(H, r).filter(k => k.startsWith(base) && (base.startsWith('.') || !k.startsWith('.'))).map(k => { const n = node(H, (r === '/' ? '' : r) + '/' + k); return last.slice(0, last.length - base.length) + k + (n && n.t === 'd' ? '/' : ''); }); }
  if (!cands.length) return null; if (cands.length === 1) return before + cands[0] + (cands[0].endsWith('/') ? '' : ' ');
  let pfx = cands[0]; for (const c of cands) while (!c.startsWith(pfx)) pfx = pfx.slice(0, -1); return pfx.length > last.length ? before + pfx : null;
}
function classify(t) {
  if (/^\(aide\)/.test(t)) return 'bre-aide'; if (/^\(simulation/.test(t)) return 'sys';
  if (/^●|^\s+Active: active/.test(t)) return 'bre-ok'; if (/^×|^\s+Active: failed/.test(t)) return 'bre-ko'; if (/^○|^\s+Active: inactive/.test(t)) return 'bre-dim';
  if (/^[A-Z][a-z]{2} \d\d \d\d:\d\d:\d\d \S+ \S+: /.test(t)) return /(error|emerg|fail|Fail|denied|status=[1-9]|NOT in sudoers)/.test(t) ? 'bre-ko' : /(Started|Accepted)/.test(t) ? 'bre-ok' : 'bre-log';
  if (/^\d{4}-\d\d-\d\d \d\d:\d\d ERREUR/.test(t)) return 'bre-ko'; if (/^\d{4}-\d\d-\d\d \d\d:\d\d ALERTE|^(Warning|WARNING|Hint: )/.test(t)) return 'bre-warn';
  if (/^(bash: |Error: |Failed to |Job for |sudo: |ssh: |curl: \(|nginx: (\[emerg\]|configuration file .* failed)|fatal: |Syntax check failed|ifup: |can't remove VM|unable to restore|Configuration file 'nodes|400 |snapshot name |volume '|sha256sum: |tar: (?!Removing)|scp: |Cannot find device|\/etc\/\S+:\d+: |\/etc\/ssh\S+:? line|;; (communications error|no servers)|50[16] |Sorry, |su: |Host key verification|Permission denied|[a-z]+: (cannot|invalid|unrecognized|missing|failed|changing|target|.*: (No such|Is a dir|Permission|Not a dir))|(useradd|usermod|userdel|groupadd|groupdel|passwd|id): (?!password (updated|changed))|Unit \S+ could not|No manual entry|\S+ is not in the sudoers|.*Permission denied( \(.*\))?\.?$)/.test(t)) return 'err';
  if (/^(info: |update VM |\S+: OK$|completed saving|restore image complete|Setting up |Created symlink|passwd: password (updated|changed)|nginx: .*(ok|successful)$|64 bytes from|All packages are up to date|HTTP\/1\.1 200|OK$|zone \S+: loaded serial|server reload successful|\^\*)/.test(t)) return 'bre-ok'; if (/^HTTP\/1\.1 4/.test(t)) return 'err'; if (/^(Installing|Summary:|Upgrading:|REMOVING:|Get:\d|Hit:\d|Fetched )/.test(t)) return 'bre-dim'; return 'bre-n';
}

// ===================================================================== le temps passe avant chaque commande : sonde, pot de miel et SIEM travaillent
const ETEINTE = { vm141: 'La VM 141 n\'existe pas encore, ou elle est éteinte. Fabrique-la, puis démarre-la, depuis pve01.', vm121: 'La VM 121 n\'existe pas encore, ou elle est éteinte. Fabrique-la, puis démarre-la, depuis pve01.' };
const exec2 = (S, l) => {
  const L = S.L, H = L.H[S.cur.host]; if (!S.pend && H && H.off) { if (S.cur.host !== S.home && !L.H[S.home].off) S.cur = S.stack.shift() || S.cur; else { L.R[S.name] = { out: [] }; S.stack = []; S.cur = { host: S.home, user: S.cur.user, cwd: S.cur.cwd, umask: 0o022 }; S.more = null; return { out: `(simulation) ${ETEINTE[S.home] || 'Cette machine est éteinte. Rallume-la depuis pve01.'}` }; } }
  if (!S.pend && S.more == null && String(l).trim()) X.vivre(L); const r = exec(S, l); X.menage(L); L.ver = (L.ver || 0) + 1; return r; };
const tick = L => { const d = Object.values(L.H).some(h => h.suri && h.suri.due && h.name === SO) || (L.siem && L.siem.due); if (!d || L.sessions.some(S => S.pend)) return false; X.vivre(L); L.ver = (L.ver || 0) + 1; return true; };
function classify2(t) {
  if (/^(Error: |\d{4}\/\S+ \S+ wazuh-\S+ (ERROR|CRITICAL)|ERROR: |jq: |tcpdump: (?!verbose|listening)|\*\* Wazuh-logtest error|.*: Error: syntax error)/.test(t)) return 'err'; if (/: FAILED( open or read)?$/.test(t)) return 'err'; if (/198\.51\.100\.23|maj-pilotes|203\.0\.113\.200/.test(t) && !/^(#|update)/.test(t)) return 'bre-warn'; if (/^Warning: |WARNING: /.test(t)) return 'bre-warn'; if (/^Notice: .*(successfully loaded|reload complete)/.test(t)) return 'bre-ok'; if (/^(Notice|Info): |<Info>/.test(t)) return 'bre-dim';
  if (/^\d\d\/\d\d\/\d{4}-.*\[\*\*\]/.test(t)) return /\[Drop\]/.test(t) ? 'bre-ok' : /Priority: 1/.test(t) ? 'bre-ko' : 'bre-warn'; if (/^\*\*Phase \d/.test(t)) return 'bre-cle'; if (/^\*\*Alert to be generated/.test(t)) return 'bre-ko'; if (/^\tlevel: '1\d'/.test(t) || /^Rule: \d+ \(level 1\d\)/.test(t)) return 'bre-ko'; if (/^\d\d:\d\d:\d\d\.\d{6} /.test(t)) return /Flags \[R/.test(t) ? 'bre-ko' : /Flags \[S\]/.test(t) ? 'bre-warn' : 'bre-log'; return classify(t);
}

// ===================================================================== onglets et schéma
const isole = H => !!H && H.vlan === 666;
function tabInfo(L, n) { const h = ((L.spec.routers || {})[n] || {}).host || n, H = L.H[h]; if (!H) return { ok: true, label: '' }; if (H.off) return { ok: false, label: 'éteinte' }; return { ok: !Object.values(H.svc).some(s => s.active === 'failed'), label: isole(H) ? 'en quarantaine' : `${n === 'pve01' ? 'Proxmox VE 9' : 'Debian 13'} · ${H.ip || 'sans adresse'}` }; }
const legend = '<span class="full">machine ouverte dans cette mission</span><span class="bre-lg-qua">en quarantaine (VLAN 666)</span><span class="idle">reste du réseau</span>';
const POS = { web01: [10, 12, 160, 'site public, DMZ'], fw01: [196, 12, 150, 'pare-feu'], postes: [10, 124, 160, 'bureaux'], 'sw-core01': [196, 124, 150, 'cœur de réseau'], 'srv-siem01': [372, 12, 180, 'journaux et alertes'], 'srv-sonde01': [570, 12, 180, 'sonde'], 'srv-log01': [372, 124, 180, 'copie des journaux'], 'srv-sauve': [570, 124, 180, 'sauvegardes'], pve01: [10, 236, 160, 'hyperviseur'], 'srv-app01': [196, 236, 170, 'prêt de matériel'], 'srv-preuves01': [570, 236, 180, 'poste d\'enquête'] };
function drawTopo(svg, lab, L, sel, RT, esc) {
  void RT; const tabs = Object.keys(lab.routers || {}), app = L.H.vm141 && !L.H.vm141.off ? 'vm141' : 'srv-app01', qA = isole(L.H[app]) || (L.pve && L.pve.V[140] && X.tagVm(L, 140) === 666 && app === 'srv-app01') || (!L.H[app] && lab.quarantaine), qW = isole(L.H.web01) && !(L.H.vm121 && !L.H.vm121.off && !isole(L.H.vm121));
  const T = ['<path d="M170 38H196M271 64V124M170 150H196M346 150H372M346 138H358V38H372M552 38H570M552 150H570M660 176V236" class="bre-tl"/>', qA ? '<path d="M366 262H570" class="bre-tl qua"/>' : '<path d="M271 176V236" class="bre-tl"/><path d="M366 262H570" class="bre-tl"/>'];
  if (qA) T.push('<rect x="188" y="222" width="190" height="76" rx="14" class="bre-tqua"/><text x="466" y="254" text-anchor="middle" class="bre-tip">SSH, et rien d\'autre</text>'); if (qW) T.push('<rect x="3" y="4" width="174" height="68" rx="14" class="bre-tqua"/>');
  for (const n in POS) { const [x, y, w, d] = POS[n], k = n === 'srv-app01' && tabs.includes('vm141') ? 'vm141' : n === 'web01' && tabs.includes('vm121') && (!tabs.includes('web01') || (L.H.vm121 && !L.H.vm121.off)) ? 'vm121' : n, t = tabs.includes(k), H = L.H[k], ko = H && (H.off || Object.values(H.svc).some(s => s.active === 'failed')); T.push(`<g class="bre-tn ${t ? '' : 'idle'} ${ko ? 'down' : ''} ${t && sel === k ? 'here' : ''}" ${t ? `data-r="${esc(k)}" tabindex="0" role="button" aria-label="Ouvrir le terminal de ${esc(k)}"` : ''}><rect x="${x}" y="${y}" width="${w}" height="52" rx="12" class="bre-tbox"/><circle cx="${x + 16}" cy="${y + 20}" r="5" class="bre-tled"/><text x="${x + 28}" y="${y + 25}" class="bre-tnm">${esc(n)}</text><text x="${x + 28}" y="${y + 42}" class="bre-tip">${esc(k !== n ? `VM ${k.slice(2)}, restaurée` : d)}</text>${t ? `<text x="${x + w - 11}" y="${y + 24}" text-anchor="end" class="bre-tip">&gt;_</text>` : ''}</g>`); }
  svg.innerHTML = T.join('');
}
// ===================================================================== contrat ENGINE
X.engine = { session, exec: exec2, prompt, complete, classify: classify2, writeText, tabInfo, noHelpKey: true, help: () => X.HELP };
G.ENGINE = Object.assign({}, X.engine, { createLab, snapshot, restore, legend, drawTopo, api, tick, consoles: L => (X.consoles ? X.consoles(L) : []) });
})(typeof window !== 'undefined' ? window : globalThis);

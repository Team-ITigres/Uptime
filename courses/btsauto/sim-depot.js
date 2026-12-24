/* Uptime · Automatiser avec Ansible et Git (BTS SIO SISR) — deuxième partie du modèle, sans DOM : git (dossier, index, commits,
   branches, fusion ligne à ligne avec marqueurs de conflit), forge GitLab interne (projet infra/accueil : branches protégées,
   demandes de fusion, relecture, tickets), relecteur simulé (Quentin), monde de départ, API des objectifs et cycle de vie.
   Le terminal (engine.js) et la console GitLab (console.js) partagent l'état L. */
(function (G) {
'use strict';
const CD = G.BTA;
const { FS, P, HOME, REPO, clone, hash, yamlParse, isVault, mkCtx, runPlaybook, HOSTS, http, loadInventory, hostVars, vaultDecrypt, newHost, aptInstall, nginxLoad } = CD._;

// ===================================================================== personnes et temps
const T0 = CD.T0 = Date.UTC(2028, 2, 27, 7, 0) / 1000; // lundi 27 mars, 9 h à Paris
const PEOPLE = CD.PEOPLE = {
  alternant: { name: 'Toi', full: 'Alternant Aurora', email: 'alternant@aurora-sport.fr', role: 'Developer', hue: 24 },
  quentin: { name: 'Quentin', full: 'Quentin L.', email: 'quentin.lemaire@aurora-sport.fr', role: 'Maintainer', hue: 262 },
  karim: { name: 'Karim', full: 'Karim H.', email: 'karim.haddad@aurora-sport.fr', role: 'Owner', hue: 18 },
  hugo: { name: 'Hugo', full: 'Hugo B.', email: 'hugo.bernard@aurora-sport.fr', role: 'Developer', hue: 205 },
  lea: { name: 'Léa', full: 'Léa M.', email: 'lea.martin@aurora-sport.fr', role: 'Reporter', hue: 330 },
  remi: { name: 'Rémi', full: 'Rémi T.', email: 'remi.tessier@aurora-sport.fr', role: 'Developer', hue: 90 },
};
const now = L => T0 + (L.clock || 0);
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p2 = n => String(n).padStart(2, '0');
const ETE = Date.UTC(2028, 2, 26, 1) / 1000, off = ts => ts >= ETE ? 7200 : 3600; // Paris : heure d'été à partir du 26 mars 2028
const local = ts => new Date((ts + off(ts)) * 1000);
const gitDate = ts => { const d = local(ts); return `${DAYS[d.getUTCDay()]} ${MONS[d.getUTCMonth()]} ${d.getUTCDate()} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())} ${d.getUTCFullYear()} +0${off(ts) / 3600}00`; };
const frDate = ts => { const d = local(ts); return `${d.getUTCDate()} ${['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'][d.getUTCMonth()]} ${d.getUTCFullYear()}, ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };
const ago = (L, ts) => { const s = Math.max(0, now(L) - ts); return s < 60 ? 'à l\'instant' : s < 3600 ? `il y a ${Math.round(s / 60)} min` : s < 86400 ? `il y a ${Math.round(s / 3600)} h` : `il y a ${Math.round(s / 86400)} j`; };
CD.time = { now, gitDate, frDate, ago, T0, local, off };

// ===================================================================== git : objets et état
function ignored(L, rel) {
  const pats = (FS.read(L.fs, REPO + '/.gitignore') || '').split('\n').map(x => x.trim()).filter(x => x && !x.startsWith('#'));
  return pats.some(p => { const dir = p.endsWith('/'); const q = p.replace(/\/$/, '').replace(/^\//, ''); return new RegExp('(^|/)' + q.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '.') + (dir ? '(/|$)' : '($|/)')).test(rel); });
}
function worktree(L) { const t = {}; for (const k of FS.walk(L.fs, REPO)) { if (L.fs[k].t !== 'f') continue; const rel = k.slice(REPO.length + 1); if (!rel.startsWith('.git/')) t[rel] = L.fs[k].c; } return t; }
const tracked = L => { const W = worktree(L), o = {}; for (const f of Object.keys(W)) if (!ignored(L, f)) o[f] = W[f]; return o; };
const G0 = {
  head: L => (L.git ? L.git.detached || L.git.refs[L.git.branch] || null : null),
  tree: (L, sha) => (sha && L.objs[sha] ? L.objs[sha].tree : {}),
  commit(L, msg, who, tree, parents, ts) { ts = ts || now(L); const sha = hash(JSON.stringify(tree) + parents.join() + msg + ts + who, 40); L.objs[sha] = { tree, parents, msg, author: who, ts }; return sha; },
  status(L) {
    const g = L.git, H = G0.tree(L, G0.head(L)), I = g.index, W = worktree(L), staged = [], unstaged = [], untracked = [], conf = g.merge ? g.merge.conf : [];
    for (const f of [...new Set([...Object.keys(H), ...Object.keys(I)])].sort()) { if (conf.includes(f)) continue; if (!(f in H)) staged.push(['new file', f]); else if (!(f in I)) staged.push(['deleted', f]); else if (H[f] !== I[f]) staged.push(['modified', f]); }
    for (const f of Object.keys(I).sort()) { if (conf.includes(f)) continue; if (!(f in W)) unstaged.push(['deleted', f]); else if (W[f] !== I[f]) unstaged.push(['modified', f]); }
    for (const f of Object.keys(W).sort()) if (!(f in I) && !conf.includes(f) && !ignored(L, f)) untracked.push(f);
    return { staged, unstaged, untracked, conf };
  },
  log(L, sha) { const out = [], seen = new Set(), q = [sha]; while (q.length) { q.sort((a, b) => (L.objs[b] ? L.objs[b].ts : 0) - (L.objs[a] ? L.objs[a].ts : 0)); const s = q.shift(); if (!s || seen.has(s) || !L.objs[s]) continue; seen.add(s); out.push(s); q.push(...L.objs[s].parents); } return out; },
  isAnc: (L, a, b) => !!a && G0.log(L, b).includes(a),
  base(L, a, b) { const A = new Set(G0.log(L, a)); return G0.log(L, b).find(s => A.has(s)) || null; },
  changed(L, a, b) { const A = G0.tree(L, a), B = G0.tree(L, b); return [...new Set([...Object.keys(A), ...Object.keys(B)])].filter(f => A[f] !== B[f]).sort(); },
  short: s => String(s || '').slice(0, 8),
};
// fusion à trois versions, ligne à ligne : renvoie { text, conf }
function mergeText(base, ours, theirs, lo, lt) {
  const sp = s => { const l = String(s == null ? '' : s).split('\n'); if (l[l.length - 1] === '') l.pop(); return l; };
  const B = sp(base), O = sp(ours), T = sp(theirs); const map = X => { const m = new Array(B.length).fill(-1); for (const o of CD.lcsDiff(B, X)) if (o[0] === ' ') m[o[2]] = o[3]; return m; };
  const mo = map(O), mt = map(T), out = []; let b = 0, o = 0, t = 0, conf = 0;
  while (b <= B.length) {
    let n = b; while (n < B.length && !(mo[n] >= o && mt[n] >= t)) n++;
    const no = n < B.length ? mo[n] : O.length, nt = n < B.length ? mt[n] : T.length;
    const cb = B.slice(b, n), co = O.slice(o, no), ct = T.slice(t, nt), eq = (x, y) => x.join('\n') === y.join('\n') && x.length === y.length;
    if (eq(co, ct) || eq(ct, cb)) out.push(...co); else if (eq(co, cb)) out.push(...ct); else { conf++; out.push(`<<<<<<< ${lo}`, ...co, '=======', ...ct, `>>>>>>> ${lt}`); }
    if (n >= B.length) break;
    out.push(B[n]); b = n + 1; o = no + 1; t = nt + 1;
  }
  return { text: out.join('\n') + '\n', conf };
}
G0.merge3 = (L, base, ours, theirs, lo = 'HEAD', lt = 'autre') => {
  const B = G0.tree(L, base), O = G0.tree(L, ours), T = G0.tree(L, theirs), out = {}, conf = [];
  for (const f of new Set([...Object.keys(B), ...Object.keys(O), ...Object.keys(T)])) {
    const b = B[f], o = O[f], t = T[f];
    if (o === t) { if (o !== undefined) out[f] = o; } else if (o === b) { if (t !== undefined) out[f] = t; } else if (t === b) { if (o !== undefined) out[f] = o; }
    else { const m = mergeText(b, o, t, lo, lt); out[f] = m.text; if (m.conf) conf.push(f); }
  }
  return { tree: out, conf };
};
CD.git = G0; CD.worktree = worktree; CD.ignored = ignored; CD.mergeText = mergeText;
const gitNew = () => ({ refs: {}, branch: 'main', detached: null, index: {}, up: {}, rt: {}, remote: null, merge: null });
CD.gitNew = gitNew;
function gitFiles(L) { FS.write(L.fs, REPO + '/.git/HEAD', 'ref: refs/heads/main\n'); FS.write(L.fs, REPO + '/.git/config', '[core]\n\trepositoryformatversion = 0\n\tfilemode = true\n\tbare = false\n'); }
CD.gitFiles = gitFiles;

// ===================================================================== forge GitLab interne : projet infra/accueil
const GL_URL = CD.GL_URL = 'https://gitlab.aurora.local'; CD.GL_PROJ = GL_URL + '/infra/accueil'; CD.GL_SSH = 'git@gitlab.aurora.local:infra/accueil.git'; CD.GL_HOST = 'gitlab.aurora.local:infra/accueil.git'; CD.GL_VER = '18.9.1';
const glNew = () => ({ refs: {}, prot: [{ name: 'main', push: 'none', merge: 'maintainers' }], members: Object.keys(PEOPLE).filter(u => u !== 'remi').map(u => ({ user: u, role: PEOPLE[u].role })), mrs: [], issues: [], seq: { mr: 11, issue: 20 } });
const protRule = (L, ref) => L.gl.prot.find(p => p.name === ref) || null;
const roleOf = (L, u) => (L.gl.members.find(m => m.user === u) || {}).role || 'Guest';
CD.protRule = protRule; CD.roleOf = roleOf;
CD.canPush = (L, ref, user) => { const r = protRule(L, ref); return !r ? /Developer|Maintainer|Owner/.test(roleOf(L, user)) : r.push === 'maintainers' && /Maintainer|Owner/.test(roleOf(L, user)); };
const note = (L, x, who, body, o = {}) => { const n = Object.assign({ id: hash(who + body + now(L) + x.notes.length, 6), who, at: now(L), body }, o); x.notes.push(n); return n; };
const ring = (L, txt) => { L.bell = (L.bell || []).concat(txt); if (L.R) for (const k of Object.keys(L.R)) if (L.R[k] && L.R[k].out) L.R[k].out.push('(forge) ' + txt); };
CD.note = note; CD.ring = ring;
function mrCreate(L, src, title, desc, who) {
  const mr = { iid: ++L.gl.seq.mr, title, desc: desc || '', src, tgt: 'main', state: 'opened', author: who || 'alternant', at: now(L), updated: now(L), approvals: [], sha: L.gl.refs[src], notes: [] };
  L.gl.mrs.push(mr); L.ev.push({ n: 'mr-create', iid: mr.iid }); review(L, mr); return mr;
}
const mrConf = (L, mr) => { const a = L.gl.refs[mr.tgt], b = L.gl.refs[mr.src]; return a && b ? G0.merge3(L, G0.base(L, a, b), a, b).conf : []; };
function mrBlockers(L, mr, who) {
  const out = []; if (mr.state !== 'opened') out.push('La requête de fusion n\'est pas ouverte.');
  const c = mrConf(L, mr); if (c.length) out.push(`Conflits de fusion : ${c.join(', ')}.`);
  const r = protRule(L, mr.tgt); if (r && r.merge === 'maintainers' && !/Maintainer|Owner/.test(roleOf(L, who))) out.push('Seuls les mainteneurs peuvent fusionner dans la branche protégée main.');
  return out;
}
function mrMerge(L, iid, who) {
  const mr = L.gl.mrs.find(m => m.iid === Number(iid)); if (!mr) return { err: '404 Not Found' }; const bl = mrBlockers(L, mr, who); if (bl.length) return { err: bl.join(' ') };
  const a = L.gl.refs[mr.tgt], b = L.gl.refs[mr.src], mg = G0.merge3(L, G0.base(L, a, b), a, b); L.clock += 60;
  const sha = G0.commit(L, `Merge branch '${mr.src}' into 'main'\n\n${mr.title}\n\nSee merge request infra/accueil!${mr.iid}`, who, mg.tree, [a, b]);
  L.gl.refs.main = sha; mr.state = 'merged'; mr.mergedBy = who; mr.mergedAt = now(L); mr.baseSha = G0.base(L, a, b); delete L.gl.refs[mr.src];
  for (const m of (mr.title + '\n' + mr.desc).matchAll(/(?:closes?|fixes|resolves|ferme)\s+#(\d+)/gi)) { const i = L.gl.issues.find(x => x.iid === Number(m[1])); if (i && i.state === 'opened') { i.state = 'closed'; note(L, i, who, `a fermé ce ticket par la requête de fusion !${mr.iid}`, { sys: true }); } }
  L.ev.push({ n: 'mr-merge', iid: mr.iid, sha }); return { mr, sha };
}
CD.mrEdit = (L, mr, title, desc) => { if (title) mr.title = title; if (desc != null) mr.desc = desc; mr.updated = now(L); note(L, mr, 'alternant', 'a modifié la description', { sys: true }); review(L, mr); };
CD.mrCreate = mrCreate; CD.mrMerge = mrMerge; CD.mrBlockers = mrBlockers; CD.mrConf = mrConf;
// envoi d'une branche sur la forge (git push, éditeur web) : une demande ouverte est relue à nouveau
function glPush(L, branch, sha) { L.gl.refs[branch] = sha; const mr = L.gl.mrs.find(m => m.src === branch && m.state === 'opened'); if (mr) { mr.sha = sha; mr.updated = now(L); review(L, mr); } return mr || null; }
CD.glPush = glPush;
// le relecteur : Quentin lit, demande une correction, ou accepte et fusionne. La mission peut ajouter ses exigences (spec.review).
const SPECS = CD.SPECS = {};
const LINES = s => String(s || '').split('\n');
function review(L, mr) {
  if (mr.state !== 'opened' || mr.author !== 'alternant') return;
  const spec = SPECS[L.lab] || {}, asks = []; const tree = G0.tree(L, mr.sha), files = G0.changed(L, G0.base(L, L.gl.refs.main, mr.sha), mr.sha);
  const line = (f, re) => { const i = LINES(tree[f]).findIndex(l => re.test(l)); return i < 0 ? null : i + 1; };
  if (!files.length) asks.push({ body: 'Cette branche n\'apporte aucun changement. As-tu bien fait un commit avant le push ?' });
  const c = mrConf(L, mr); if (c.length) asks.push({ body: `Il y a un conflit avec main dans ${c.join(', ')}. Récupère main, règle le conflit sur ta branche, puis renvoie-la.` });
  if (mr.desc.replace(/\s+/g, ' ').trim().length < 25) asks.push({ body: 'La description est trop courte. Dis en une ou deux phrases pourquoi ce changement est fait, et comment tu l\'as vérifié.' });
  for (const f of files) { const s = tree[f]; if (s == null) continue; const k = line(f, /^(<{7}|>{7}|={7})/); if (k) asks.push({ body: 'Il reste un marqueur de conflit ici.', path: f, line: k }); if (/\.ya?ml$/.test(f) && !isVault(s)) { try { yamlParse(s); } catch (e) { asks.push({ body: `Ce fichier n'est pas du YAML valide : ${e.py || e.message}.`, path: f, line: e.line || 1 }); } } }
  if (spec.review && files.length) asks.push(...(spec.review(L, mr, { tree, files, line }) || []));
  L.clock += 240;
  if (asks.length) { for (const a of asks) if (!mr.notes.some(n => n.body === a.body && !n.done)) note(L, mr, 'quentin', a.body, a.path ? { path: a.path, line: a.line, thread: true } : { thread: true }); for (const n of mr.notes) if (n.thread && !asks.some(a => a.body === n.body)) n.done = true; ring(L, `Quentin a relu !${mr.iid} et demande une correction : « ${asks[0].body} »`); L.ev.push({ n: 'review', iid: mr.iid, ok: false }); return; }
  for (const n of mr.notes) if (n.thread) n.done = true;
  mr.approvals.push('quentin'); note(L, mr, 'quentin', 'a approuvé cette requête de fusion', { sys: true }); const r = mrMerge(L, mr.iid, 'quentin');
  if (!r.err) { note(L, mr, 'quentin', 'a fusionné cette requête dans main', { sys: true }); ring(L, `Quentin a relu, approuvé et fusionné !${mr.iid} dans main.`); L.ev.push({ n: 'review', iid: mr.iid, ok: true }); }
}
CD.review = review;
const issue = (L, title, desc, who, o = {}) => { const i = Object.assign({ iid: ++L.gl.seq.issue, title, desc, author: who, at: now(L) - 3600, state: 'opened', labels: [], notes: [], to: 'alternant' }, o); L.gl.issues.push(i); return i; };
CD.issue = issue;

// ===================================================================== monde de départ
CD.MOTD0 = '\nThe programs included with the Debian GNU/Linux system are free software;\nthe exact distribution terms for each program are described in the\nindividual files in /usr/share/doc/*/copyright.\n';
function world() {
  const L = { v: 1, fs: {}, H: {}, objs: {}, git: null, gl: glNew(), ev: [], clock: 0, vault: {}, vseq: 0, runs: 0 }; const w = (p, c, m) => FS.write(L.fs, p, c, m);
  w(HOME + '/.bashrc', '# ~/.bashrc\nexport EDITOR=nano\nalias ll=\'ls -alF\'\n');
  w(HOME + '/.gitconfig', '[user]\n\tname = Alternant Aurora\n\temail = alternant@aurora-sport.fr\n[init]\n\tdefaultBranch = main\n[pull]\n\tff = only\n');
  w(HOME + '/.ssh/config', 'Host info-*\n  User ansible\n  IdentityFile ~/.ssh/id_ed25519\n', '0600'); w(HOME + '/.ssh/id_ed25519.pub', 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIK3q0b7mWZ1sVq8yJ4bJ1x7T2r9d0aQn3mE5uX8pL2cF alternant@poste-adm\n');
  FS.mkdirp(L.fs, REPO); FS.mkdirp(L.fs, '/tmp');
  for (const h of Object.keys(HOSTS)) { L.H[h] = newHost(h); FS.write(L.H[h].fs, '/etc/motd', CD.MOTD0); }
  L.H['info-gymnase'].up = false; // le gymnase n'ouvre qu'à la fin du cours
  return L;
}
CD.world = world;
const writeRepo = CD.writeRepo = (L, files) => { for (const [rel, c] of Object.entries(files)) { if (c == null) FS.rm(L.fs, REPO + '/' + rel, true); else FS.write(L.fs, REPO + '/' + rel, c); } };
// historique : écrit les fichiers, commit, et publie sur la forge si le dépôt y est relié
CD.hist = (L, files, msg, who, o = {}) => {
  if (!L.git) { L.git = gitNew(); gitFiles(L); } writeRepo(L, files); L.clock = (L.clock || 0) + (o.dt || 5400);
  L.git.index = tracked(L); const h = G0.head(L), sha = G0.commit(L, msg, who || 'alternant', Object.assign({}, L.git.index), h ? [h] : []); L.git.refs[L.git.branch] = sha;
  if (o.pub !== false) { L.git.remote = CD.GL_SSH; L.git.up.main = 'origin/main'; L.gl.refs.main = sha; L.git.rt['origin/main'] = sha; } return sha;
};
// une branche poussée par un collègue, sans passer par le dossier de l'apprenant
CD.peer = (L, branch, files, msg, who, o = {}) => { const base = o.base || L.gl.refs.main, t = Object.assign({}, G0.tree(L, base)); for (const [f, c] of Object.entries(files)) { if (c == null) delete t[f]; else t[f] = c; } L.clock += o.dt || 1800; const sha = G0.commit(L, msg, who, t, [base]); L.gl.refs[branch] = sha; return sha; };
CD.converge = (L, pb, o = {}) => { const ctx = mkCtx(Object.assign({ L, fs: L.fs, cwd: REPO, env: {} }, o)); const code = runPlaybook(ctx, P.join(REPO, pb)); return { code, out: ctx.out.join('\n') }; };
CD.site = (L, h, f) => { const H = L.H[h]; if (!H.pkgs.nginx) aptInstall(H, 'nginx'); FS.write(H.fs, '/var/www/html/index.html', f); };
// après chaque playbook : retenir si un site a reçu une configuration nginx cassée
CD.afterRun = L => { for (const h of Object.keys(L.H)) if (h !== 'info-labo' && L.H[h].pkgs.nginx && nginxLoad(L.H[h]).err) L.siteBroken = true; };

// ===================================================================== API des objectifs : prédicats sur l'état, jamais sur la frappe
const abs = rel => (rel[0] === '/' ? rel : REPO + '/' + rel);
const api = {
  SITES: ['info-siege', 'info-boutique', 'info-stade', 'info-atelier'], ALL: ['info-labo', 'info-siege', 'info-boutique', 'info-stade', 'info-atelier'],
  file: (L, rel) => FS.read(L.fs, abs(rel)), exists: (L, rel) => FS.exists(L.fs, abs(rel)),
  yaml: (L, rel) => { const s = api.file(L, rel); if (s == null || isVault(s)) return null; try { return yamlParse(s).doc; } catch (e) { return null; } },
  yamlOf: s => { try { return s == null || isVault(s) ? null : yamlParse(s).doc; } catch (e) { return null; } },
  H: (L, h) => L.H[h], hfile: (L, h, p) => FS.read(L.H[h].fs, p), mode: (L, h, p) => (L.H[h].fs[p] || {}).m,
  page: (L, h) => { const r = http(L, h, '/', h); return r.err || r.code !== 200 ? '' : r.body; },
  head: (L, h) => { const r = http(L, h, '/', h); return r.err ? {} : Object.fromEntries(r.headers); },
  up: (L, h, s) => !!(L.H[h].svc[s] && L.H[h].svc[s].active === 'active'), en: (L, h, s) => !!(L.H[h].svc[s] && L.H[h].svc[s].enabled),
  nginxOk: (L, h) => !!L.H[h].pkgs.nginx && !nginxLoad(L.H[h]).err,
  ev: (L, n, f) => L.ev.some(e => e.n === n && (!f || f(e))), evs: (L, n, f) => L.ev.filter(e => e.n === n && (!f || f(e))),
  runs: (L, f) => L.ev.filter(e => e.n === 'playbook' && (!f || f(e))),
  // la dernière exécution réelle de ce playbook n'a rien changé, sur tous ces serveurs
  quiet: (L, file, hosts) => { const r = L.ev.filter(e => e.n === 'playbook' && e.file === file && !e.check).pop(); return !!r && r.code === 0 && hosts.every(h => r.stats[h] && r.stats[h].changed === 0 && r.stats[h].ok > 0); },
  headTree: L => G0.tree(L, G0.head(L)), main: L => G0.tree(L, L.gl.refs.main), mainLog: L => G0.log(L, L.gl.refs.main).map(s => Object.assign({ sha: s }, L.objs[s])),
  clean: L => { if (!L.git) return false; const s = G0.status(L); return !s.staged.length && !s.unstaged.length && !s.untracked.length && !s.conf.length; },
  synced: L => !!L.git && L.git.branch === 'main' && L.git.refs.main === L.gl.refs.main,
  mr: (L, f) => L.gl.mrs.filter(m => !f || f(m)).pop() || null, issue: (L, n) => L.gl.issues.find(i => i.iid === n) || null,
  inv: L => { const ctx = mkCtx({ L, fs: L.fs, cwd: REPO }); try { const inv = loadInventory(ctx, ctx.cfg.inventory); return { inv, vars: h => { try { return hostVars(ctx, inv, h, REPO).vars; } catch (e) { return null; } } }; } catch (e) { return null; } },
  group: (L, g) => { const x = api.inv(L); return x && x.inv.groups[g] ? x.inv.groups[g].hosts : []; },
  isVault, plain: (L, s) => { const c = CD.loadCfg(L.fs, REPO, {}); const pw = c.vaultFile && FS.read(L.fs, c.vaultFile); try { return s && isVault(s) && pw ? vaultDecrypt(L, s, [pw.replace(/\n$/, '')]) : null; } catch (e) { return null; } },
};
CD.api = api;

// ===================================================================== cycle de vie (contrat G.ENGINE)
// l'historique préparé s'étale sur les jours ouvrés qui précèdent la mission, entre 9 h et 17 h
function spread(L, day) {
  const T = new Set(); const all = [...Object.values(L.objs).map(o => [o, ['ts']]), ...L.gl.mrs.map(m => [m, ['at', 'updated', 'mergedAt']]), ...L.gl.mrs.concat(L.gl.issues).flatMap(m => m.notes).map(n => [n, ['at']])];
  for (const [o, ks] of all) for (const k of ks) if (o[k]) T.add(o[k]);
  const S = [...T].sort((a, b) => a - b), n = S.length; if (!n) return; const M = new Map(); let last = 0;
  S.forEach((t, i) => { let d = Math.floor(day * i / n); if (d % 7 > 4) d -= d % 7 - 4; last = Math.max(last + 420, d * 86400 + 1500 + (i * 2917) % 27000); M.set(t, T0 + last); });
  for (const [o, ks] of all) for (const k of ks) if (o[k]) o[k] = M.get(o[k]);
  L.clock = Math.max(last + 600, 0); const lim = T0 + Math.max(day * 86400, L.clock) - 5400; for (const i of L.gl.issues) i.at = lim;
}
function createLab(spec) {
  SPECS[spec.id] = spec; const L = world(); L.lab = spec.id; L.R = {}; if (spec.setup) spec.setup(L, CD);
  spread(L, spec.day || 0); L.ev = []; L.R = {}; L.bell = []; L.siteBroken = false; L.ui = { route: spec.route || 'projet' }; L.term = {}; L.runs = 0; L.clock = Math.max(L.clock || 0, (spec.day || 0) * 86400 + 600); return L;
}
// les commits répètent les mêmes contenus : on les range une seule fois dans la sauvegarde
function snapshot(L) {
  const pool = [], idx = new Map(), ref = c => { if (typeof c !== 'string' || c.length < 40) return c; let i = idx.get(c); if (i == null) { i = pool.length; pool.push(c); idx.set(c, i); } return { $b: i }; }, mapT = t => Object.fromEntries(Object.entries(t || {}).map(([k, v]) => [k, ref(v)]));
  const objs = {}; for (const [k, v] of Object.entries(L.objs)) objs[k] = Object.assign({}, v, { tree: mapT(v.tree) });
  return JSON.stringify(Object.assign({}, L, { R: {}, objs, git: L.git && Object.assign({}, L.git, { index: mapT(L.git.index) }), $pool: pool }));
}
function restore(spec, snap) {
  let L; try { L = typeof snap === 'string' ? JSON.parse(snap) : clone(snap); } catch (e) { return createLab(spec); } if (!L || L.lab !== spec.id || !L.fs || !L.gl || !L.objs) return createLab(spec);
  SPECS[spec.id] = spec; const pool = L.$pool || [], de = t => Object.fromEntries(Object.entries(t || {}).map(([k, v]) => [k, v && v.$b != null ? pool[v.$b] : v])); for (const v of Object.values(L.objs)) v.tree = de(v.tree); if (L.git) L.git.index = de(L.git.index); delete L.$pool;
  L.R = {}; L.ev = L.ev || []; L.bell = []; L.ui = L.ui || {}; L.term = L.term || {}; return L;
}
CD.createLab = createLab; CD.snapshot = snapshot; CD.restore = restore;
})(typeof window !== 'undefined' ? window : globalThis);

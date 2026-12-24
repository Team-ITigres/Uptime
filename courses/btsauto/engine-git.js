/* Uptime · Automatiser avec Ansible et Git (BTS SIO SISR) — commandes git et glab du terminal : dépôt ~/accueil, index, commits,
   branches, fusion avec conflits, échanges avec la forge. Messages au format de git 2.47 et glab 1.79. Modèle dans sim-depot.js. */
(function (G) {
'use strict';
const CD = G.BTA; const { FS, P, REPO } = CD; const { pad, lpad, hash } = CD.util;
const G0 = CD.git; const T = CD.time; const { CMDS, opts, abs } = CD.E;
function inRepo(c) { return c.cwd === REPO || c.cwd.startsWith(REPO + '/'); }
const relRepo = (c, p) => { const ap = abs(c, p); return ap === REPO ? '' : ap.startsWith(REPO + '/') ? ap.slice(REPO.length + 1) : null; };
const fromRepo = (c, rel) => { const ap = REPO + '/' + rel; const base = c.cwd; if (base === REPO) return rel; return P.rel(base, ap).startsWith('/') ? '../'.repeat(base.slice(REPO.length + 1).split('/').length) + rel : P.rel(base, ap); };
function lineStat(a, b) { const sp = s => s == null || s === '' ? [] : s.replace(/\n$/, '').split('\n'); const ops = CD.lcsDiff(sp(a), sp(b)); return { ins: ops.filter(o => o[0] === '+').length, del: ops.filter(o => o[0] === '-').length }; }
function diffFiles(A, B, files, o = {}) {
  const out = [];
  for (const f of files) {
    const a = A[f], b = B[f]; if (a === b) continue;
    out.push(`diff --git a/${f} b/${f}`);
    if (a == null) out.push('new file mode 100644', `index 0000000..${hash(b, 7)}`, '--- /dev/null', `+++ b/${f}`);
    else if (b == null) out.push('deleted file mode 100644', `index ${hash(a, 7)}..0000000`, `--- a/${f}`, '+++ /dev/null');
    else out.push(`index ${hash(a, 7)}..${hash(b, 7)} 100644`, `--- a/${f}`, `+++ b/${f}`);
    if (o.stat) continue;
    out.push(CD.udiff(a || '', b || ''));
  }
  return out.join('\n');
}
function statSummary(A, B) {
  const files = [...new Set([...Object.keys(A), ...Object.keys(B)])].filter(f => A[f] !== B[f]).sort(); let ins = 0, del = 0; const modes = [];
  for (const f of files) { const s = lineStat(A[f], B[f]); ins += s.ins; del += s.del; if (A[f] == null) modes.push(` create mode 100644 ${f}`); if (B[f] == null) modes.push(` delete mode 100644 ${f}`); }
  return { files, line: ` ${files.length} file${files.length > 1 ? 's' : ''} changed${ins ? `, ${ins} insertion${ins > 1 ? 's' : ''}(+)` : ''}${del ? `, ${del} deletion${del > 1 ? 's' : ''}(-)` : ''}`, modes };
}
function untrackedShown(L, list) {
  const I = L.git.index; const shown = new Set();
  for (const f of list) { const segs = f.split('/'); let pick = f; for (let k = 1; k < segs.length; k++) { const d = segs.slice(0, k).join('/'); if (!Object.keys(I).some(x => x.startsWith(d + '/'))) { pick = d + '/'; break; } } shown.add(pick); }
  return [...shown].sort();
}
function aheadBehind(L, br) { const g = L.git; const up = g.up[br]; if (!up) return null; const loc = g.refs[br], rem = g.rt[up]; if (!rem) return { gone: true, up }; const A = new Set(G0.log(L, loc)), B = new Set(G0.log(L, rem)); return { up, ahead: [...A].filter(x => !B.has(x)).length, behind: [...B].filter(x => !A.has(x)).length }; }
function resolveRef(L, r) {
  const g = L.git; if (!r || r === 'HEAD') return G0.head(L);
  const m = /^(.*?)(~(\d*)|\^+)$/.exec(r); if (m) { let s = resolveRef(L, m[1]); const n = m[2][0] === '~' ? Number(m[3] || 1) : m[2].length; for (let k = 0; k < n && s; k++) s = (L.objs[s] || { parents: [] }).parents[0]; return s || null; }
  if (g.refs[r]) return g.refs[r]; if (g.rt[r]) return g.rt[r]; if (g.rt['origin/' + r] && r.startsWith('origin/')) return g.rt[r];
  if (/^[0-9a-f]{4,40}$/.test(r)) { const hits = Object.keys(L.objs).filter(s => s.startsWith(r)); if (hits.length === 1) return hits[0]; }
  return null;
}
// Git ne garde pas les dossiers vides
function sweep(L) { for (const k of FS.walk(L.fs, REPO).sort((x, y) => y.length - x.length)) if (L.fs[k].t === 'd' && !/\/\.git(\/|$)/.test(k) && !FS.walk(L.fs, k).length) delete L.fs[k]; }
function checkoutTree(c, fromSha, toSha) {
  const L = c.L; const A = G0.tree(L, fromSha), B = G0.tree(L, toSha); const W = CD.worktree(L); const I = L.git.index;
  const clash = Object.keys(B).concat(Object.keys(A)).filter((f, i, arr) => arr.indexOf(f) === i && A[f] !== B[f] && ((W[f] !== undefined && W[f] !== A[f]) || I[f] !== A[f]));
  if (clash.length) return clash;
  for (const f of Object.keys(A)) if (!(f in B)) FS.rm(L.fs, REPO + '/' + f);
  for (const f of Object.keys(B)) if (A[f] !== B[f]) FS.write(L.fs, REPO + '/' + f, B[f]);
  const nI = Object.assign({}, I); for (const f of Object.keys(A)) if (!(f in B)) delete nI[f]; for (const f of Object.keys(B)) if (A[f] !== B[f]) nI[f] = B[f]; L.git.index = nI;
  sweep(L);
  return null;
}
const GIT = {};
const FILTRE = 'fatal: not a git repository (or any of the parent directories): .git\n';
CMDS.git = (c, a) => {
  if (!a.length || a[0] === '--help' || a[0] === 'help') { c.out('usage: git [-v | --version] [-h | --help] [-C <path>] [-c <name>=<value>]\n           <command> [<args>]\n\nThese are common Git commands used in various situations:\n\nstart a working area\n   clone     Clone a repository into a new directory\n   init      Create an empty Git repository or reinitialize an existing one\n\nwork on the current change\n   add       Add file contents to the index\n   mv        Move or rename a file, a directory, or a symlink\n   restore   Restore working tree files\n   rm        Remove files from the working tree and from the index\n\nexamine the history and state\n   diff      Show changes between commits, commit and working tree, etc\n   log       Show commit logs\n   show      Show various types of objects\n   status    Show the working tree status\n\ngrow, mark and tweak your common history\n   branch    List, create, or delete branches\n   commit    Record changes to the repository\n   merge     Join two or more development histories together\n   switch    Switch branches\n\ncollaborate (see also: git help workflows)\n   fetch     Download objects and refs from another repository\n   pull      Fetch from and integrate with another repository or a local branch\n   push      Update remote refs along with associated objects\n'); return a.length ? 0 : 1; }
  if (a[0] === '--version' || a[0] === '-v') { c.out('git version 2.47.3\n'); return 0; }
  const sub = a[0], L = c.L;
  if (sub === 'config') return GIT.config(c, a.slice(1));
  if (sub === 'clone') { c.err('fatal: destination path \'accueil\' already exists and is not an empty directory.\n'); return 128; }
  if (sub === 'init') { if (!inRepo(c)) { c.err('(simulation) dans ce cours, le dépôt se crée dans ~/accueil : fais d\'abord cd ~/accueil.\n'); return 1; } if (L.git) { c.out(`Reinitialized existing Git repository in ${REPO}/.git/\n`); return 0; } L.git = CD.gitNew(); CD.gitFiles(L); L.ev.push({ n: 'init' }); c.out(`Initialized empty Git repository in ${REPO}/.git/\n`); return 0; }
  if (!L.git || !inRepo(c)) { c.err(FILTRE); return 128; }
  const fn = GIT[sub]; if (!fn) { c.err(`git: '${sub}' is not a git command. See 'git --help'.\n`); return 1; }
  return fn(c, a.slice(1));
};
GIT.config = (c, a) => {
  const V = { 'user.name': 'Alternant Aurora', 'user.email': 'alternant@aurora-sport.fr', 'init.defaultbranch': 'main', 'pull.ff': 'only' }; if (c.L.git && c.L.git.remote) V['remote.origin.url'] = CD.GL_SSH; const w = a.filter(x => x[0] !== '-');
  if (a.includes('--list') || a.includes('-l') || a[0] === 'list') { c.out(Object.entries(V).map(([k, v]) => k + '=' + v).join('\n') + '\n'); return 0; } if (w.length > 1) return 0; const v = V[String(w[0]).toLowerCase()]; if (v == null) return 1; c.out(v + '\n'); return 0;
};
GIT.status = (c, a) => {
  const L = c.L, g = L.git, st = G0.status(L), o = opts(a), sh = f => fromRepo(c, f);
  if (o.s || o.short || o.porcelain) { const m = {}; for (const [k, f] of st.staged) m[f] = [k === 'new file' ? 'A' : k === 'deleted' ? 'D' : 'M', ' ']; for (const [k, f] of st.unstaged) m[f] = [(m[f] || [' '])[0], k === 'deleted' ? 'D' : 'M']; for (const f of st.conf) m[f] = ['U', 'U']; const lines = Object.keys(m).sort().map(f => `${m[f][0]}${m[f][1]} ${f}`).concat(untrackedShown(L, st.untracked).map(f => `?? ${f}`)); if (lines.length) c.out(lines.join('\n') + '\n'); return 0; }
  const out = [g.detached ? `HEAD detached at ${g.detached.slice(0, 7)}` : `On branch ${g.branch}`], ab = !g.detached && aheadBehind(L, g.branch), s = n => (n > 1 ? 's' : '');
  if (ab) { if (ab.gone) out.push(`Your branch is based on '${ab.up}', but the upstream is gone.`, '  (use "git branch --unset-upstream" to fixup)'); else if (ab.ahead && ab.behind) out.push(`Your branch and '${ab.up}' have diverged,`, `and have ${ab.ahead} and ${ab.behind} different commits each, respectively.`, '  (use "git pull" if you want to integrate the remote branch with yours)'); else if (ab.ahead) out.push(`Your branch is ahead of '${ab.up}' by ${ab.ahead} commit${s(ab.ahead)}.`, '  (use "git push" to publish your local commits)'); else if (ab.behind) out.push(`Your branch is behind '${ab.up}' by ${ab.behind} commit${s(ab.behind)}, and can be fast-forwarded.`, '  (use "git pull" to update your local branch)'); else out.push(`Your branch is up to date with '${ab.up}'.`); }
  if (!G0.head(L)) out.push('', 'No commits yet');
  if (g.merge) out.push('', st.conf.length ? 'You have unmerged paths.\n  (fix conflicts and run "git commit")\n  (use "git merge --abort" to abort the merge)' : 'All conflicts fixed but you are still merging.\n  (use "git commit" to conclude merge)');
  if (st.staged.length) { out.push('', 'Changes to be committed:'); if (!g.merge) out.push(G0.head(L) ? '  (use "git restore --staged <file>..." to unstage)' : '  (use "git rm --cached <file>..." to unstage)'); for (const [k, f] of st.staged) out.push(`\t${pad(k + ':', 12)}${sh(f)}`); }
  if (st.conf.length) { out.push('', 'Unmerged paths:', '  (use "git add <file>..." to mark resolution)'); for (const f of st.conf) out.push(`\tboth modified:   ${sh(f)}`); }
  if (st.unstaged.length) { out.push('', 'Changes not staged for commit:', '  (use "git add' + (st.unstaged.some(x => x[0] === 'deleted') ? '/rm' : '') + ' <file>..." to update what will be committed)', '  (use "git restore <file>..." to discard changes in working directory)'); for (const [k, f] of st.unstaged) out.push(`\t${pad(k + ':', 12)}${sh(f)}`); }
  const ut = untrackedShown(L, st.untracked); if (ut.length) { out.push('', 'Untracked files:', '  (use "git add <file>..." to include in what will be committed)'); for (const f of ut) out.push(`\t${sh(f)}`); }
  if (!st.staged.length) { out.push(''); if (st.unstaged.length || st.conf.length) out.push('no changes added to commit (use "git add" and/or "git commit -a")'); else if (ut.length) out.push('nothing added to commit but untracked files present (use "git add" to track)'); else out.push(G0.head(L) ? 'nothing to commit, working tree clean' : 'nothing to commit (create/copy files and use "git add" to track)'); }
  if (!ab && G0.head(L) && out[1] === '') out.splice(1, 1); // sans branche distante, git ne laisse pas de ligne vide
  L.ev.push({ n: 'status' }); c.out(out.join('\n') + '\n'); return 0;
};
GIT.add = (c, a) => {
  const L = c.L; const o = opts(a); const W = CD.worktree(L); const I = L.git.index; let paths = o._;
  if (!paths.length && !o.A && !o.all && !o.u) { c.err('Nothing specified, nothing added.\nhint: Maybe you wanted to say \'git add .\'?\nhint: Disable this message with "git config set advice.addEmptyPathspec false"\n'); return 0; }
  if (o.A || o.all) paths = ['.'];
  const ign = [];
  for (const p of (o.u ? ['.'] : paths)) {
    const rel = relRepo(c, p); if (rel == null) { c.err(`fatal: ${p}: '${p}' is outside repository at '${REPO}'\n`); return 128; }
    const match = f => rel === '' || f === rel || f.startsWith(rel + '/');
    const cand = [...new Set([...Object.keys(W), ...Object.keys(I)])].filter(match);
    if (!cand.length) { c.err(`fatal: pathspec '${p}' did not match any files\n`); return 128; }
    for (const f of cand) { if (f in W) { if (CD.ignored(L, f) && !(f in I)) { if (f === rel && !o.f) ign.push(fromRepo(c, f)); else if (o.f) I[f] = W[f]; continue; } if (o.u && !(f in I)) continue; I[f] = W[f]; if (L.git.merge) L.git.merge.conf = L.git.merge.conf.filter(x => x !== f); } else delete I[f]; }
  }
  if (ign.length) { c.err(`The following paths are ignored by one of your .gitignore files:\n${ign.join('\n')}\nhint: Use -f if you really want to add them.\nhint: Disable this message with "git config set advice.addIgnoredFile false"\n`); return 1; }
  return 0;
};
GIT.rm = (c, a) => { const o = opts(a); const I = c.L.git.index; for (const p of o._) { const rel = relRepo(c, p); const hits = Object.keys(I).filter(f => f === rel || (o.r && f.startsWith(rel + '/'))); if (!hits.length) { c.err(`fatal: pathspec '${p}' did not match any files\n`); return 128; } for (const f of hits) { delete I[f]; if (!o.cached) FS.rm(c.L.fs, REPO + '/' + f); if (!o.q) c.out(`rm '${f}'\n`); } } if (!o.cached) sweep(c.L); return 0; };
GIT.mv = (c, a) => { const [x, y] = opts(a)._; const rx = relRepo(c, x), ry = relRepo(c, y); const I = c.L.git.index; if (!(rx in I)) { c.err(`fatal: not under version control, source=${x}, destination=${y}\n`); return 128; } FS.mv(c.L.fs, REPO + '/' + rx, REPO + '/' + ry); I[ry] = I[rx]; delete I[rx]; return 0; };
GIT.restore = (c, a) => {
  const L = c.L; const o = opts(a, '--source -s'); const I = L.git.index; const H = G0.tree(L, G0.head(L));
  if (!o._.length) { c.err('fatal: you must specify path(s) to restore\n'); return 128; }
  for (const p of o._) { const rel = relRepo(c, p); const m = f => rel === '' || f === rel || f.startsWith(rel + '/');
    if (o.staged || o.S) { for (const f of [...new Set([...Object.keys(H), ...Object.keys(I)])].filter(m)) { if (f in H) I[f] = H[f]; else delete I[f]; } }
    else { const src = o.source || o.s ? G0.tree(L, resolveRef(L, o.source || o.s)) : I; const hits = Object.keys(src).filter(m); if (!hits.length) { c.err(`error: pathspec '${p}' did not match any file(s) known to git\n`); return 1; } for (const f of hits) FS.write(L.fs, REPO + '/' + f, src[f]); } }
  return 0;
};
GIT.commit = (c, a) => {
  const L = c.L, g = L.git, msgs = []; let all = false, amend = false;
  for (let k = 0; k < a.length; k++) { const x = a[k]; if (x === '-m' || x === '--message') msgs.push(a[++k]); else if (/^-m./.test(x)) msgs.push(x.slice(2)); else if (x === '-a' || x === '--all') all = true; else if (x === '-am') { all = true; msgs.push(a[++k]); } else if (x === '--amend') amend = true; }
  if (g.merge && g.merge.conf.length) { c.err(`U\t${g.merge.conf.join('\nU\t')}\nerror: Committing is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use 'git add/rm <file>'\nhint: as appropriate to mark resolution and make a commit.\nfatal: Exiting because of an unresolved conflict.\n`); return 128; }
  if (all) { const W = CD.worktree(L); for (const f of Object.keys(g.index)) { if (f in W) g.index[f] = W[f]; else delete g.index[f]; } }
  const head = G0.head(L), H = G0.tree(L, head), key = t => JSON.stringify(Object.keys(t).sort().map(k => [k, t[k]]));
  if (key(H) === key(g.index) && !amend && !g.merge) { GIT.status(c, []); return 1; }
  if (msgs[0] === undefined && !amend && !g.merge) { c.err('(simulation) pas d\'éditeur de message ici : écris git commit -m "ton message".\nAborting commit due to empty commit message.\n'); return 1; }
  if (msgs.length && !msgs[0].trim()) { c.err('Aborting commit due to empty commit message.\n'); return 1; }
  const msg = msgs.length ? msgs.join('\n\n') : g.merge ? g.merge.msg : L.objs[head].msg, parents = amend ? L.objs[head].parents : head ? [head] : [], base = amend ? G0.tree(L, parents[0]) : H; if (g.merge) { parents.push(g.merge.sha); g.merge = null; }
  L.clock += 20; const sha = G0.commit(L, msg, 'alternant', Object.assign({}, g.index), parents); if (g.detached) g.detached = sha; else g.refs[g.branch] = sha;
  const s = statSummary(base, g.index); c.out(`[${g.detached ? 'detached HEAD' : g.branch}${head ? '' : ' (root-commit)'} ${sha.slice(0, 7)}] ${msg.split('\n')[0]}\n${parents.length > 1 ? '' : s.line + '\n'}${s.modes.length ? s.modes.join('\n') + '\n' : ''}`);
  L.ev.push({ n: 'commit', sha, branch: g.branch, files: s.files }); return 0;
};
GIT.log = (c, a) => {
  const L = c.L; const o = opts(a, '-n'); let n = o.n ? Number(o.n) : null; const nm = a.find(x => /^-\d+$/.test(x)); if (nm) n = Number(nm.slice(1));
  const ref0 = o._[0], ref = ref0 && !resolveRef(L, ref0.split('..')[0]) && FS.exists(L.fs, abs(c, ref0)) ? null : ref0; let shas;
  if (ref && ref.includes('..')) { const [x, y] = ref.split('..'); const X = new Set(G0.log(L, resolveRef(L, x))); shas = G0.log(L, resolveRef(L, y || 'HEAD')).filter(s => !X.has(s)); }
  else { const start = ref ? resolveRef(L, ref) : G0.head(L); if (!start) { c.err(ref ? `fatal: ambiguous argument '${ref}': unknown revision or path not in the working tree.\nUse '--' to separate paths from revisions, like this:\n'git <command> [<revision>...] -- [<file>...]'\n` : `fatal: your current branch '${L.git.branch}' does not have any commits yet\n`); return 128; } shas = G0.log(L, start); if (o.all) { const more = Object.values(L.git.refs).concat(Object.values(L.git.rt)); for (const r of more) for (const s of G0.log(L, r)) if (!shas.includes(s)) shas.push(s); shas.sort((x, y) => L.objs[y].ts - L.objs[x].ts); } }
  const only = (o._.length > 1 || (o._[0] && !resolveRef(L, o._[0].split('..')[0]))) ? relRepo(c, o._[o._.length - 1]) : null; if (only) shas = shas.filter(s => G0.tree(L, s)[only] !== G0.tree(L, L.objs[s].parents[0])[only] && L.objs[s].parents.length < 2);
  if (n) shas = shas.slice(0, n); L.ev.push({ n: 'log' });
  const deco = s => { const g = L.git; const ds = []; if (G0.head(L) === s) ds.push(g.detached ? 'HEAD' : `HEAD -> ${g.branch}`); for (const [b, v] of Object.entries(g.refs)) if (v === s && !(b === g.branch && !g.detached)) ds.push(b); for (const [b, v] of Object.entries(g.rt)) if (v === s) ds.push(b); return ds.length ? ` (${ds.join(', ')})` : ''; };
  const out = [];
  for (const s of shas) { const ob = L.objs[s]; const who = CD.PEOPLE[ob.author] || CD.PEOPLE.alternant;
    if (o.oneline) { out.push(`${o.graph ? (ob.parents.length > 1 ? '*   ' : '* ') : ''}${G0.short(s).slice(0, 7)}${deco(s)} ${ob.msg.split('\n')[0]}`); continue; }
    out.push(`${o.graph ? '* ' : ''}commit ${s}${deco(s)}`); if (ob.parents.length > 1) out.push(`Merge: ${ob.parents.map(p => p.slice(0, 7)).join(' ')}`); out.push(`Author: ${who.full} <${who.email}>`, `Date:   ${T.gitDate(ob.ts)}`, '', ...ob.msg.split('\n').map(l => '    ' + l), ''); }
  c.out(out.join('\n').replace(/\n$/, '') + '\n'); return 0;
};
GIT.diff = (c, a) => {
  const L = c.L; const o = opts(a); const I = L.git.index; const W = CD.worktree(L); const H = G0.tree(L, G0.head(L)); L.ev.push({ n: 'diff', staged: !!(o.staged || o.cached) });
  let A, B; const revs = o._.filter(x => x !== '--' && resolveRef(L, x.split('..')[0] || 'HEAD') && !FS.exists(L.fs, abs(c, x)));
  const paths = o._.filter(x => !revs.includes(x) && x !== '--').map(p => relRepo(c, p));
  if (revs.length && revs[0].includes('..')) { const [x, y] = revs[0].split(/\.\.\.?/); A = G0.tree(L, resolveRef(L, x)); B = G0.tree(L, resolveRef(L, y || 'HEAD')); }
  else if (revs.length === 2) { A = G0.tree(L, resolveRef(L, revs[0])); B = G0.tree(L, resolveRef(L, revs[1])); }
  else if (revs.length === 1) { A = G0.tree(L, resolveRef(L, revs[0])); B = o.staged || o.cached ? I : Object.assign({}, I, Object.fromEntries(Object.keys(I).map(f => [f, W[f]]))); }
  else if (o.staged || o.cached) { A = H; B = I; }
  else { A = I; B = {}; for (const f of Object.keys(I)) B[f] = W[f]; }
  let files = [...new Set([...Object.keys(A), ...Object.keys(B)])].sort(); if (paths.length) files = files.filter(f => paths.some(p => p === '' || f === p || f.startsWith(p + '/')));
  if (o.stat) { const s = statSummary(Object.fromEntries(files.map(f => [f, A[f]]).filter(x => x[1] != null)), Object.fromEntries(files.map(f => [f, B[f]]).filter(x => x[1] != null))); if (s.files.length) c.out(s.files.map(f => { const x = lineStat(A[f], B[f]); return ` ${pad(f, 40)} | ${lpad(x.ins + x.del, 3)} ${'+'.repeat(Math.min(x.ins, 30))}${'-'.repeat(Math.min(x.del, 30))}`; }).join('\n') + '\n' + s.line + '\n'); return 0; }
  if (o['name-only']) { const ch = files.filter(f => A[f] !== B[f]); if (ch.length) c.out(ch.join('\n') + '\n'); return 0; }
  const mg = L.git.merge, cf = mg && !revs.length && !o.staged && !o.cached ? mg.conf.filter(f => files.includes(f)) : [];
  // fichier en conflit : diff combiné, une colonne par branche
  const cc = f => { const X = String(W[f] || '').replace(/\n$/, '').split('\n'); let z = 0; const T2 = X.map(l => { if (/^<{7} /.test(l)) { z = 1; return '++' + l; } if (/^={7}$/.test(l) && z) { z = 2; return '++' + l; } if (/^>{7} /.test(l)) { z = 0; return '++' + l; } return (z === 1 ? ' +' : z === 2 ? '+ ' : '  ') + l; }); const i = T2.findIndex(l => l.startsWith('++')), j = T2.length - 1 - T2.slice().reverse().findIndex(l => l.startsWith('++')); if (i < 0) return `diff --cc ${f}`; const s = Math.max(0, i - 3), e = Math.min(T2.length, j + 4); return `diff --cc ${f}\nindex ${hash(H[f] || '', 7)},${hash(G0.tree(L, mg.sha)[f] || '', 7)}..0000000\n--- a/${f}\n+++ b/${f}\n@@@ -${s + 1},${e - s - 4} -${s + 1},${e - s - 4} +${s + 1},${e - s} @@@\n` + T2.slice(s, e).join('\n'); };
  const d = cf.map(cc).concat(diffFiles(A, B, files.filter(f => !cf.includes(f)))).filter(Boolean).join('\n'); if (d) c.out(d + '\n'); return 0;
};
GIT.show = (c, a) => {
  const L = c.L; const o = opts(a); const ref = o._[0] || 'HEAD'; L.ev.push({ n: 'show', sha: resolveRef(L, ref.split(':')[0]) });
  if (ref.includes(':')) { const [r, f] = ref.split(':'); const t = G0.tree(L, resolveRef(L, r || 'HEAD')); if (!(f in t)) { c.err(`fatal: path '${f}' does not exist in '${r}'\n`); return 128; } c.out(t[f]); return 0; }
  const s = resolveRef(L, ref); if (!s) { c.err(`fatal: ambiguous argument '${ref}': unknown revision or path not in the working tree.\n`); return 128; }
  const ob = L.objs[s]; const who = CD.PEOPLE[ob.author] || CD.PEOPLE.alternant;
  const head = [`commit ${s}`]; if (ob.parents.length > 1) head.push(`Merge: ${ob.parents.map(p => p.slice(0, 7)).join(' ')}`); head.push(`Author: ${who.full} <${who.email}>`, `Date:   ${T.gitDate(ob.ts)}`, '', ...ob.msg.split('\n').map(l => '    ' + l), '');
  const A = G0.tree(L, ob.parents[0]), B = ob.tree; const files = [...new Set([...Object.keys(A), ...Object.keys(B)])].sort();
  if (o.stat) { const st = statSummary(A, B); head.push(...st.files.map(f => ` ${f}`), st.line); c.out(head.join('\n') + '\n'); return 0; }
  c.out(head.join('\n') + (ob.parents.length > 1 ? '' : '\n' + diffFiles(A, B, files)) + '\n'); return 0;
};
GIT.branch = (c, a) => {
  const L = c.L; const g = L.git; const o = opts(a);
  if (o.d || o.D) { const b = o._[0]; if (!g.refs[b]) { c.err(`error: branch '${b}' not found\n`); return 1; } if (b === g.branch) { c.err(`error: cannot delete branch '${b}' used by worktree at '${REPO}'\n`); return 1; } const merged = G0.isAnc(L, g.refs[b], g.refs[g.branch]) || (g.up[b] && g.rt[g.up[b]] && G0.isAnc(L, g.refs[b], g.rt[g.up[b]])); const inMain = Object.values(L.gl.refs).some(r => G0.isAnc(L, g.refs[b], r)); if (!merged && !inMain && !o.D) { c.err(`error: the branch '${b}' is not fully merged\nhint: If you are sure you want to delete it, run 'git branch -D ${b}'\n`); return 1; } c.out(`Deleted branch ${b} (was ${g.refs[b].slice(0, 7)}).\n`); delete g.refs[b]; delete g.up[b]; return 0; }
  if (o._.length && !o.a && !o.r) { const b = o._[0]; if (g.refs[b]) { c.err(`fatal: a branch named '${b}' already exists\n`); return 128; } if (!/^[\w./-]+$/.test(b) || b.endsWith('/') || b.includes('..')) { c.err(`fatal: '${b}' is not a valid branch name\n`); return 128; } g.refs[b] = resolveRef(L, o._[1] || 'HEAD'); return 0; }
  const out = []; if (!o.r) for (const b of Object.keys(g.refs).sort()) out.push(`${b === g.branch && !g.detached ? '* ' : '  '}${b}${o.vv && g.up[b] ? ` ${g.refs[b].slice(0, 7)} [${g.up[b]}] ${(L.objs[g.refs[b]] || {}).msg.split('\n')[0]}` : ''}`);
  if (o.a || o.r) { out.push(`  ${o.r ? '' : 'remotes/'}origin/HEAD -> origin/main`); for (const b of Object.keys(g.rt).sort()) out.push(`  ${o.r ? '' : 'remotes/'}${b}`); }
  if (g.detached) out.unshift(`* (HEAD detached at ${g.detached.slice(0, 7)})`);
  c.out(out.join('\n') + '\n'); return 0;
};
function switchTo(c, b, create, startRef) {
  const L = c.L; const g = L.git; const from = G0.head(L);
  if (create) { if (g.refs[b]) { c.err(`fatal: a branch named '${b}' already exists\n`); return 128; } if (!/^[\w./-]+$/.test(b)) { c.err(`fatal: '${b}' is not a valid branch name\n`); return 128; } const st = startRef ? resolveRef(L, startRef) : from; if (startRef && !st) { c.err(`fatal: invalid reference: ${startRef}\n`); return 128; } if (st !== from) { const cl = checkoutTree(c, from, st); if (cl) { c.err(`error: Your local changes to the following files would be overwritten by checkout:\n${cl.map(f => '\t' + f).join('\n')}\nPlease commit your changes or stash them before you switch branches.\nAborting\n`); return 1; } } g.refs[b] = st; if (startRef && /^origin\//.test(startRef)) g.up[b] = startRef; g.branch = b; g.detached = null; c.err(`Switched to a new branch '${b}'\n`); if (startRef && /^origin\//.test(startRef)) c.err(`branch '${b}' set up to track '${startRef}'.\n`); return 0; }
  if (!g.refs[b]) { if (g.rt['origin/' + b]) return switchTo(c, b, true, 'origin/' + b); c.err(`fatal: invalid reference: ${b}\n`); return 128; }
  if (b === g.branch && !g.detached) { c.err(`Already on '${b}'\n`); return 0; }
  const cl = checkoutTree(c, from, g.refs[b]); if (cl) { c.err(`error: Your local changes to the following files would be overwritten by checkout:\n${cl.map(f => '\t' + f).join('\n')}\nPlease commit your changes or stash them before you switch branches.\nAborting\n`); return 1; }
  g.branch = b; g.detached = null; c.err(`Switched to branch '${b}'\n`);
  const ab = aheadBehind(L, b); if (ab && !ab.gone) c.out(ab.behind ? `Your branch is behind '${ab.up}' by ${ab.behind} commit${ab.behind > 1 ? 's' : ''}, and can be fast-forwarded.\n  (use "git pull" to update your local branch)\n` : ab.ahead ? `Your branch is ahead of '${ab.up}' by ${ab.ahead} commit${ab.ahead > 1 ? 's' : ''}.\n  (use "git push" to publish your local commits)\n` : `Your branch is up to date with '${ab.up}'.\n`);
  else if (ab && ab.gone) c.out(`Your branch is based on '${ab.up}', but the upstream is gone.\n  (use "git branch --unset-upstream" to fixup)\n`);
  return 0;
}
GIT.switch = (c, a) => { const o = opts(a, '-c --create'); if (o.c || o.create) return switchTo(c, o.c || o.create, true, o._[0]); if (!o._[0]) { c.err('fatal: missing branch or commit argument\n'); return 128; } if (o._[0] === '-') return switchTo(c, c.S.T.prevBranch || 'main'); c.S.T.prevBranch = c.L.git.branch; return switchTo(c, o._[0]); };
GIT.checkout = (c, a) => { const o = opts(a, '-b -B'); if (o.b) return switchTo(c, o.b, true, o._[0]); const di = a.indexOf('--'); if (di >= 0) return GIT.restore(c, a.slice(di + 1)); const t = o._[0]; if (!t) { c.err('(simulation) précise une branche : git checkout <branche>\n'); return 1; } if (c.L.git.refs[t] || c.L.git.rt['origin/' + t]) { c.S.T.prevBranch = c.L.git.branch; return switchTo(c, t); } if (FS.exists(c.L.fs, abs(c, t))) return GIT.restore(c, [t]); c.err(`error: pathspec '${t}' did not match any file(s) known to git\n`); return 1; };
function remoteName(a) { return a[0] === 'origin' ? a.slice(1) : a; }
GIT.remote = (c, a) => {
  const g = c.L.git, U = CD.GL_SSH; if (a[0] === 'add') { if (g.remote) { c.err('error: remote origin already exists.\n'); return 3; } if (a[1] !== 'origin' || !a[2]) { c.err('usage: git remote add [<options>] <name> <url>\n'); return 129; } g.remote = a[2]; return 0; }
  if (!g.remote) return 0; if (!a.length) c.out('origin\n'); else if (a[0] === '-v') c.out(`origin\t${U} (fetch)\norigin\t${U} (push)\n`); else if (a[0] === 'show') c.out(`* remote origin\n  Fetch URL: ${U}\n  Push  URL: ${U}\n  HEAD branch: main\n`); else { c.err(`error: unknown subcommand: \`${a[0]}'\n`); return 129; } return 0;
};
const noRemote = c => { if (c.L.git.remote) return false; c.err("fatal: 'origin' does not appear to be a git repository\nfatal: Could not read from remote repository.\n\nPlease make sure you have the correct access rights\nand the repository exists.\n"); return true; };
GIT.fetch = (c, a) => {
  if (noRemote(c)) return 128;
  const L = c.L; const g = L.git; const out = []; const prune = a.includes('--prune') || a.includes('-p');
  for (const [b, s] of Object.entries(L.gl.refs)) { const k = 'origin/' + b; const old = g.rt[k]; if (old === s) continue; out.push(old ? `   ${old.slice(0, 7)}..${s.slice(0, 7)}  ${pad(b, 10)} -> ${k}` : ` * [new branch]      ${pad(b, 10)} -> ${k}`); g.rt[k] = s; }
  for (const k of Object.keys(g.rt)) { const b = k.slice(7); if (!L.gl.refs[b] && prune) { out.push(` - [deleted]         (none)     -> ${k}`); delete g.rt[k]; } }
  if (out.length) c.err(`From gitlab.aurora.local:infra/accueil\n${out.join('\n')}\n`); L.ev.push({ n: 'fetch' }); return 0;
};
GIT.pull = (c, a) => {
  const L = c.L; const g = L.git; if (noRemote(c)) return 128; GIT.fetch(c, ['--prune']); const up = g.up[g.branch]; if (!up) { c.err(`There is no tracking information for the current branch.\nPlease specify which branch you want to merge with.\n\n    git pull <remote> <branch>\n\nIf you wish to set tracking information for this branch you can do so with:\n\n    git branch --set-upstream-to=origin/<branch> ${g.branch}\n\n`); return 1; }
  const rem = g.rt[up]; if (!rem) { c.err(`Your configuration specifies to merge with the ref 'refs/heads/${up.slice(7)}'\nfrom the remote, but no such ref was fetched.\n`); return 1; }
  const loc = g.refs[g.branch]; if (loc === rem || G0.isAnc(L, rem, loc)) { c.out('Already up to date.\n'); return 0; }
  if (!G0.isAnc(L, loc, rem)) { c.err('hint: Diverging branches can\'t be fast-forwarded, you need to either:\nhint:\nhint: \tgit merge --no-ff\nhint:\nhint: or:\nhint:\nhint: \tgit rebase\nhint:\nfatal: Not possible to fast-forward, aborting.\n'); return 128; }
  const cl = checkoutTree(c, loc, rem); if (cl) { c.err(`error: Your local changes to the following files would be overwritten by merge:\n${cl.map(f => '\t' + f).join('\n')}\nPlease commit your changes or stash them before you merge.\nAborting\n`); return 1; }
  const st = statSummary(G0.tree(L, loc), G0.tree(L, rem)); g.refs[g.branch] = rem;
  c.out(`Updating ${loc.slice(0, 7)}..${rem.slice(0, 7)}\nFast-forward\n${st.files.map(f => { const x = lineStat(G0.tree(L, loc)[f], G0.tree(L, rem)[f]); return ` ${pad(f, 40)} | ${lpad(x.ins + x.del, 3)} ${'+'.repeat(Math.min(x.ins, 30))}${'-'.repeat(Math.min(x.del, 30))}`; }).join('\n')}\n${st.line}\n${st.modes.join('\n')}${st.modes.length ? '\n' : ''}`);
  L.ev.push({ n: 'pull', sha: rem }); return 0;
};
GIT.merge = (c, a) => {
  const L = c.L, g = L.git, o = opts(a, '-m'); if (o.abort) { if (!g.merge) { c.err('fatal: There is no merge to abort (MERGE_HEAD missing).\n'); return 128; } const H = G0.tree(L, G0.head(L)); for (const f of Object.keys(Object.assign({}, g.index, H))) { if (f in H) FS.write(L.fs, REPO + '/' + f, H[f]); else FS.rm(L.fs, REPO + '/' + f); } g.index = Object.assign({}, H); g.merge = null; return 0; }
  if (g.merge) { c.err('error: Merging is not possible because you have unmerged files.\nfatal: Exiting because of an unresolved conflict.\n'); return 128; }
  const r = o._[0], s = r && resolveRef(L, r); if (!s) { c.err(r ? `merge: ${r} - not something we can merge\n` : 'fatal: No remote for the current branch.\n'); return 1; }
  const loc = G0.head(L), st = G0.status(L); if (G0.isAnc(L, s, loc)) { c.out('Already up to date.\n'); return 0; }
  if (G0.isAnc(L, loc, s) && !o['no-ff']) { const cl = checkoutTree(c, loc, s); if (cl) { c.err(`error: Your local changes to the following files would be overwritten by merge:\n${cl.map(f => '\t' + f).join('\n')}\nPlease commit your changes or stash them before you merge.\nAborting\n`); return 1; } g.refs[g.branch] = s; c.out(`Updating ${loc.slice(0, 7)}..${s.slice(0, 7)}\nFast-forward\n${statSummary(G0.tree(L, loc), G0.tree(L, s)).line}\n`); return 0; }
  if (st.staged.length || st.unstaged.length) { c.err('error: Your local changes to the following files would be overwritten by merge:\n' + st.staged.concat(st.unstaged).map(x => '\t' + x[1]).join('\n') + '\nPlease commit your changes or stash them before you merge.\nAborting\n'); return 1; }
  const mg = G0.merge3(L, G0.base(L, loc, s), loc, s, 'HEAD', r), H = G0.tree(L, loc), msg = `Merge ${/^origin\//.test(r) ? 'remote-tracking ' : ''}branch '${r}'${g.branch !== 'main' ? ` into ${g.branch}` : ''}`;
  for (const f of Object.keys(H)) if (!(f in mg.tree)) FS.rm(L.fs, REPO + '/' + f); for (const [f, v] of Object.entries(mg.tree)) if (H[f] !== v) FS.write(L.fs, REPO + '/' + f, v);
  g.index = Object.assign({}, mg.tree); const T1 = G0.tree(L, s), auto = Object.keys(mg.tree).filter(f => H[f] !== undefined && T1[f] !== undefined && H[f] !== mg.tree[f] && T1[f] !== mg.tree[f]);
  if (mg.conf.length) { for (const f of mg.conf) g.index[f] = H[f] == null ? '' : H[f]; g.merge = { sha: s, conf: mg.conf.slice(), msg }; c.out(auto.map(f => `Auto-merging ${f}\n`).join('') + mg.conf.map(f => `CONFLICT (content): Merge conflict in ${f}\n`).join('') + 'Automatic merge failed; fix conflicts and then commit the result.\n'); return 1; }
  L.clock += 20; const sha = G0.commit(L, o.m || msg, 'alternant', Object.assign({}, mg.tree), [loc, s]); g.refs[g.branch] = sha; c.out(auto.map(f => `Auto-merging ${f}\n`).join('') + `Merge made by the 'ort' strategy.\n${statSummary(H, mg.tree).line}\n`); return 0;
};
GIT.revert = (c, a) => {
  const L = c.L; const g = L.git; const o = opts(a); const r = o._[0]; const s = resolveRef(L, r); if (!s) { c.err(`fatal: bad revision '${r}'\n`); return 128; }
  const ob = L.objs[s]; if (ob.parents.length > 1 && !o.m) { c.err(`error: commit ${s} is a merge but no -m option was given.\nfatal: revert failed\n`); return 128; }
  const st = G0.status(L); if (st.staged.length || st.unstaged.length) { c.err('error: your local changes would be overwritten by revert.\nhint: commit your changes or stash them to proceed.\nfatal: revert failed\n'); return 128; }
  const parent = ob.parents[(Number(o.m) || 1) - 1]; const head = G0.head(L); const mg = G0.merge3(L, s, head, parent, 'HEAD', `parent of ${s.slice(0, 7)}`);
  if (mg.conf.length) { c.err(`error: could not revert ${s.slice(0, 7)}... ${ob.msg.split('\n')[0]}\nhint: After resolving the conflicts, mark them with\nhint: "git add/rm <pathspec>", then run\nhint: "git revert --continue".\n`); return 1; }
  const msg = `Revert "${ob.msg.split('\n')[0]}"\n\nThis reverts commit ${s}.`;
  for (const [f, v] of Object.entries(mg.tree)) if (G0.tree(L, head)[f] !== v) FS.write(L.fs, REPO + '/' + f, v); for (const f of Object.keys(G0.tree(L, head))) if (!(f in mg.tree)) FS.rm(L.fs, REPO + '/' + f); g.index = Object.assign({}, mg.tree);
  L.clock += 20; const sha = G0.commit(L, msg, 'alternant', Object.assign({}, mg.tree), [head]); g.refs[g.branch] = sha;
  const sm = statSummary(G0.tree(L, head), mg.tree); c.out(`[${g.branch} ${sha.slice(0, 7)}] ${msg.split('\n')[0]}\n${sm.line}\n`); L.ev.push({ n: 'revert', sha, of: s }); return 0;
};
GIT['rev-parse'] = (c, a) => { const o = opts(a); if (o['show-toplevel']) { c.out(REPO + '\n'); return 0; } if (o['abbrev-ref']) { c.out(c.L.git.branch + '\n'); return 0; } const s = resolveRef(c.L, o._[0] || 'HEAD'); if (!s) { c.err(`fatal: ambiguous argument '${o._[0]}': unknown revision or path not in the working tree.\n`); return 128; } c.out((o.short ? s.slice(0, 7) : s) + '\n'); return 0; };
GIT.stash = c => { c.err('(simulation) git stash n\'est pas disponible ici : committe sur une branche de travail.\n'); return 1; };
GIT.reset = (c, a) => {
  const L = c.L, g = L.git, o = opts(a), s = resolveRef(L, o._[0] && !FS.exists(L.fs, abs(c, o._[0])) ? o._[0] : 'HEAD'); if (!s) { c.err(`fatal: ambiguous argument '${o._[0]}': unknown revision or path not in the working tree.\n`); return 128; }
  const T1 = G0.tree(L, s); if (!o.soft) { if (o.hard) { for (const f of Object.keys(g.index)) if (!(f in T1)) FS.rm(L.fs, REPO + '/' + f); for (const [f, v] of Object.entries(T1)) FS.write(L.fs, REPO + '/' + f, v); sweep(L); } g.index = Object.assign({}, T1); g.merge = null; }
  if (g.detached) g.detached = s; else g.refs[g.branch] = s; if (o.hard) c.out(`HEAD is now at ${s.slice(0, 7)} ${L.objs[s].msg.split('\n')[0]}\n`); return 0;
};
GIT.push = (c, a) => {
  const L = c.L, g = L.git, o = opts(a, '-o'), up = !!(o.u || o['set-upstream']), force = !!(o.f || o.force || o['force-with-lease']), HST = CD.GL_HOST, rej = (s, d, why) => `To ${HST}\n ! [${why === 'fetch first' ? 'rejected' : 'remote rejected'}] ${s} -> ${d} (${why})\nerror: failed to push some refs to '${HST}'\n`;
  if (noRemote(c)) return 128; let w = o._.slice(); if (w.length && w[0] !== 'origin') { c.err(`fatal: '${w[0]}' does not appear to be a git repository\nfatal: Could not read from remote repository.\n\nPlease make sure you have the correct access rights\nand the repository exists.\n`); return 128; }
  let src = w[1] || g.branch; if (src === 'HEAD') src = g.branch; if (!w[1] && !g.up[src] && !up) { c.err(`fatal: The current branch ${src} has no upstream branch.\nTo push the current branch and set the remote as upstream, use\n\n    git push --set-upstream origin ${src}\n\nTo have this happen automatically for branches without a tracking\nupstream, see 'push.autoSetupRemote' in 'git help config'.\n\n`); return 128; }
  if (o.d || o.delete) { if (!L.gl.refs[src]) { c.err(`error: unable to delete '${src}': remote ref does not exist\nerror: failed to push some refs to '${HST}'\n`); return 1; } delete L.gl.refs[src]; delete g.rt['origin/' + src]; c.err(`To ${HST}\n - [deleted]         ${src}\n`); return 0; }
  const sha = g.refs[src], old = L.gl.refs[src]; if (!sha) { c.err(`error: src refspec ${src} does not match any\nerror: failed to push some refs to '${HST}'\n`); return 1; }
  if (old === sha) { if (up) g.up[src] = 'origin/' + src; c.err('Everything up-to-date\n'); return 0; }
  if (!CD.canPush(L, src, 'alternant')) { c.err('remote: GitLab: You are not allowed to push code to protected branches on this project.\n' + rej(src, src, 'pre-receive hook declined')); L.ev.push({ n: 'push-denied', ref: src }); return 1; }
  if (old && !G0.isAnc(L, old, sha) && !force) { c.err(rej(src, src, 'fetch first') + "hint: Updates were rejected because the remote contains work that you do not\nhint: have locally. This is usually caused by another repository pushing to\nhint: the same ref. If you want to integrate the remote changes, use\nhint: 'git pull' before pushing again.\nhint: See the 'Note about fast-forwards' in 'git push --help' for details.\n"); return 1; }
  const n = 3 + Object.keys(G0.tree(L, sha)).length % 5; g.rt['origin/' + src] = sha; if (up) g.up[src] = 'origin/' + src;
  c.err([`Enumerating objects: ${n + 4}, done.`, `Counting objects: 100% (${n + 4}/${n + 4}), done.`, 'Delta compression using up to 4 threads', `Compressing objects: 100% (${n}/${n}), done.`, `Writing objects: 100% (${n}/${n}), ${412 + n * 57} bytes | ${412 + n * 57}.00 KiB/s, done.`, `Total ${n} (delta ${Math.max(0, n - 3)}), reused 0 (delta 0), pack-reused 0 (from 0)`, 'remote: '].concat(L.gl.mrs.some(m => m.src === src && m.state === 'opened') ? [`remote: View merge request for ${src}:`, `remote:   ${CD.GL_PROJ}/-/merge_requests/${L.gl.mrs.find(m => m.src === src && m.state === 'opened').iid}`] : [`remote: To create a merge request for ${src}, visit:`, `remote:   ${CD.GL_PROJ}/-/merge_requests/new?merge_request%5Bsource_branch%5D=${encodeURIComponent(src)}`], ['remote: ', `To ${HST}`, old ? `   ${old.slice(0, 7)}..${sha.slice(0, 7)}  ${src} -> ${src}` : ` * [new branch]      ${src} -> ${src}`], up ? [`branch '${src}' set up to track 'origin/${src}'.`] : []).join('\n') + '\n');
  L.ev.push({ n: 'push', ref: src, sha }); CD.glPush(L, src, sha); return 0;
};

// ===================================================================== glab : la forge depuis le terminal (requêtes de fusion et tickets)
const GLAB = {}, MR = id => `${CD.GL_PROJ}/-/merge_requests/${id}`;
CMDS.glab = (c, a) => {
  if (!a.length || a[0] === '--help' || a[0] === 'help') { c.out('GLab is an open source GitLab CLI tool that brings GitLab to your command line.\n\nUSAGE\n  glab <command> <subcommand> [flags]\n\nCORE COMMANDS\n  issue:        Work with GitLab issues.\n  mr:           Create, view, and manage merge requests.\n'); return 0; }
  if (a[0] === '--version' || a[0] === 'version') { c.out('glab 1.79.0 (b4e1c9a2)\n'); return 0; }
  const fn = GLAB[a[0]]; if (!fn) { c.err(`unknown command "${a[0]}" for "glab"\n\nRun 'glab --help' for usage.\n`); return 1; }
  if (!c.L.git || !inRepo(c)) { c.err('ERROR: fatal: not a git repository (or any of the parent directories): .git\n'); return 1; } if (!c.L.gl.refs.main) { c.err('ERROR: 404 Project Not Found\n'); return 1; } return fn(c, a.slice(1));
};
GLAB.mr = (c, a) => {
  const L = c.L, sub = a[0], o = opts(a.slice(1), '-s --source-branch -b --target-branch -t --title -d --description -m --message'), br = L.git.branch;
  const pick = () => { const id = o._[0]; return id ? L.gl.mrs.find(m => m.iid === Number(String(id).replace('!', ''))) || null : L.gl.mrs.filter(m => m.src === br).pop() || null; }, none = () => { c.err(`no open merge request available for "${br}"\n`); return 1; };
  if (sub === 'create') { const src = o.s || o['source-branch'] || br, title = o.t || o.title || (o.f || o.fill ? L.objs[G0.head(L)].msg.split('\n')[0] : null); if (src === 'main') { c.err('ERROR: You must be on a different branch other than "main".\n'); return 1; } if (!L.gl.refs[src]) { c.err(`ERROR: Source branch '${src}' does not exist on the remote. Push it first: git push -u origin ${src}\n`); return 1; } const ex = L.gl.mrs.find(m => m.src === src && m.state === 'opened'); if (ex) { c.err(`ERROR: failed to create merge request. Another open merge request already exists for this source branch: !${ex.iid}\n`); return 1; } if (!title) { c.err('(simulation) donne un titre et une description : glab mr create --title "..." --description "..."\n'); return 1; }
    c.out(`\nCreating merge request for ${src} into main in infra/accueil\n\n!${L.gl.seq.mr + 1} ${title} (${src})\n ${MR(L.gl.seq.mr + 1)}\n\n`); CD.mrCreate(L, src, title, o.d || o.description || '', 'alternant'); return 0; }
  if (sub === 'list') { const ms = L.gl.mrs.filter(m => (o.merged ? m.state === 'merged' : o.all || o.A ? true : m.state === 'opened')); c.out(ms.length ? `Showing ${ms.length} ${o.merged ? 'merged' : 'open'} merge request${ms.length > 1 ? 's' : ''} on infra/accueil. (Page 1)\n\n${ms.map(m => `!${m.iid}\tinfra/accueil!${m.iid}\t${m.title}\t(${m.tgt}) ← (${m.src})`).join('\n')}\n\n` : 'No open merge requests match your search in infra/accueil.\n'); return 0; }
  if (sub === 'view') { const m = pick(); if (!m) return none(); L.ev.push({ n: 'mr-view', iid: m.iid }); c.out(`title:\t${m.title}\nstate:\t${m.state === 'opened' ? 'open' : m.state}\nauthor:\t${m.author}\ncomments:\t${m.notes.filter(n => !n.sys).length}\nnumber:\t${m.iid}\nurl:\t${MR(m.iid)}\n--\n${m.desc}\n${m.notes.map(n => `\n${n.who} ${T.frDate(n.at)}${n.path ? ` sur ${n.path}, ligne ${n.line}` : ''}${n.thread ? (n.done ? ' [résolu]' : ' [à traiter]') : ''}\n  ${n.body}`).join('\n')}\n`); return 0; }
  if (sub === 'diff') { const m = pick(); if (!m) return none(); L.ev.push({ n: 'mr-diff', iid: m.iid }); const b = m.baseSha || G0.base(L, L.gl.refs.main, m.sha), f = G0.changed(L, b, m.sha); c.out(diffFiles(G0.tree(L, b), G0.tree(L, m.sha), f) + '\n'); return 0; }
  if (sub === 'update') { const m = pick(); if (!m || m.state !== 'opened') return none(); if (m.author !== 'alternant') { c.err('ERROR: 403 Forbidden\n'); return 1; } c.out(`- Updating merge request !${m.iid}\n✓ updated description\n${MR(m.iid)}\n`); CD.mrEdit(L, m, o.t || o.title, o.d != null ? o.d : o.description); return 0; }
  if (sub === 'note') { const m = pick(), t = o.m || o.message; if (!m) return none(); if (!t) { c.err('(simulation) écris ton commentaire : glab mr note 11 -m "commentaire"\n'); return 1; } const n = CD.note(L, m, 'alternant', t); L.ev.push({ n: 'mr-note', iid: m.iid }); c.out(`${MR(m.iid)}#note_${n.id}\n`); return 0; }
  if (sub === 'approve') { const m = pick(); if (!m) return none(); if (m.author === 'alternant') { c.err(`ERROR: POST ${CD.GL_URL}/api/v4/projects/42/merge_requests/${m.iid}/approve: 401 {message: 401 Unauthorized}\n`); return 1; } if (!m.approvals.includes('alternant')) m.approvals.push('alternant'); c.out(`- Approving merge request !${m.iid}\n✓ Approved\n`); return 0; }
  if (sub === 'merge') { const m = pick(); if (!m) return none(); const r = CD.mrMerge(L, m.iid, 'alternant'); if (r.err) { c.err(`ERROR: PUT ${CD.GL_URL}/api/v4/projects/42/merge_requests/${m.iid}/merge: 405 {message: 405 Method Not Allowed}\n(simulation) ${r.err}\n`); return 1; } c.out('✓ Merged!\n'); return 0; }
  c.err('Create, view, and manage merge requests.\n\nUSAGE\n  glab mr <command> [command] [--flags]\n\nCOMMANDS\n  approve, create, diff, list, merge, note, update, view\n'); return sub ? 1 : 0;
};
GLAB.issue = (c, a) => {
  const L = c.L, sub = a[0], o = opts(a.slice(1), '-m --message'), i = L.gl.issues.find(x => x.iid === Number(String(o._[0] || '').replace('#', '')));
  if (sub === 'list') { const X = L.gl.issues.filter(x => x.state === 'opened' || o.A || o.all); c.out(X.length ? `Showing ${X.length} open issue${X.length > 1 ? 's' : ''} in infra/accueil that match your search. (Page 1)\n\n${X.map(x => `#${x.iid}\t${x.title}\t(${x.labels.join(', ')})\t${T.ago(L, x.at)}`).join('\n')}\n\n` : 'No open issues match your search in infra/accueil.\n'); return 0; }
  if (sub === 'view' || sub === 'note') { if (!i) { c.err('ERROR: 404 Not found\n'); return 1; } if (sub === 'note') { const t = o.m || o.message; if (!t) { c.err('(simulation) glab issue note 21 -m "commentaire"\n'); return 1; } CD.note(L, i, 'alternant', t); c.out(`${CD.GL_PROJ}/-/issues/${i.iid}\n`); return 0; } c.out(`${i.state === 'opened' ? 'open' : 'closed'} • opened by ${i.author}\n${i.title} #${i.iid}\n\n${i.desc}\n${i.notes.map(n => `\n${n.who} : ${n.body}`).join('\n')}\n`); return 0; }
  c.err('Work with GitLab issues.\n\nUSAGE\n  glab issue [command] [--flags]\n\nCOMMANDS\n  list, note, view\n'); return sub ? 1 : 0;
};
CD.gitx = { resolveRef, checkoutTree, lineStat, statSummary, diffFiles };

})(typeof window !== 'undefined' ? window : globalThis);

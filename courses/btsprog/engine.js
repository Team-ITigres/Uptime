/* Uptime — cours BTSPROG : terminal du poste d'atelier (bash sur Debian 13) et window.ENGINE.
   Le terminal et l'éditeur partagent les mêmes fichiers (L.fs). python3 exécute les programmes avec l'interpréteur de sim.js ;
   sans argument, il ouvre l'interpréteur interactif. Une aide en français suit chaque erreur Python, sans modifier le message d'origine. */
(function (G) {
'use strict';
const X = G.BPG;
if (!X) throw new Error('BTSPROG : sim.js doit être chargé avant engine.js');
const { HOME, USER, HOST, norm, nice, isDir, parent, ev, writeF, Interp, runFile, explain, overlay, lex, T0 } = X;
const VER = '3.13.5', BAN = `Python ${VER} (main, Jun 25 2025, 18:55:22) [GCC 14.2.0] on linux\nType "help", "copyright", "credits" or "license" for more information.`;
const nl = s => s === '' || s == null ? '' : s.endsWith('\n') ? s : s + '\n';
const trimNl = s => s.replace(/\n$/, '');
const res = (out = '', err = '', code = 0) => ({ out, err, code });
const fail = (m, c = 1) => res('', m + '\n', c);
const wrap = (t, w) => t.split(' ').reduce((l, m) => { const k = l.length - 1; if ((l[k] + ' ' + m).length > w) l.push(m); else l[k] += (l[k] ? ' ' : '') + m; return l; }, ['']);
const aide = x => x ? wrap(`${x.t}.${x.ln ? ` Regarde la ligne ${x.ln}.` : ''} ${x.m}`, 84).map(l => `[Aide] ${l}\n`).join('') + x.p.map(p => wrap(p, 80).map((l, i) => `[Aide]   ${i ? ' ' : '→'} ${l}\n`).join('')).join('') : '';
// ================================================================ 1. analyse d'une ligne
const OPR = ['&&', '||', '2>&1', '2>>', '2>', '>>', '<<', '|', ';', '>', '<'];
function split(S, s) { // → liste de mots { w, q } et d'opérateurs { op }
  const o = []; let w = null, q = false, i = 0; const end = () => { if (w !== null) o.push({ w, q }); w = null; q = false; };
  const vars = () => { const m = /^\$(\{(\w+)\}|\w+|\?)/.exec(s.slice(i)); if (!m) return null; i += m[0].length; const k = m[2] || m[1]; return k === '?' ? String(S.code || 0) : S.env[k] ?? ''; };
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { end(); i++; continue; } if (c === '#' && w === null) break;
    if (c === '\'') { const j = s.indexOf('\'', i + 1); if (j < 0) return { open: '\'' }; w = (w || '') + s.slice(i + 1, j); q = true; i = j + 1; continue; }
    if (c === '"') { w = w || ''; q = true; i++; for (;;) { if (i >= s.length) return { open: '"' }; if (s[i] === '"') { i++; break; } if (s[i] === '\\' && /["\\$`]/.test(s[i + 1] || '')) { w += s[i + 1]; i += 2; continue; } if (s[i] === '$') { const v = vars(); if (v !== null) { w += v; continue; } } w += s[i++]; } continue; }
    if (c === '\\') { if (i === s.length - 1) return { open: '\\' }; w = (w || '') + s[i + 1]; q = true; i += 2; continue; }
    if (c === '$') { const v = vars(); if (v !== null) { w = (w || '') + v; continue; } }
    const op = OPR.find(x => s.startsWith(x, i)); if (op && !(op[0] === '2' && w !== null)) { end(); o.push({ op }); i += op.length; continue; }
    if (c === '(' || c === ')') return { bad: c }; if (c === '&') { end(); i++; continue; }
    w = (w || '') + c; i++;
  }
  end(); return { t: o };
}
const reOf = g => new RegExp('^' + g.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]') + '$');
const entries = (L, d) => { const p = d === '/' ? '/' : d + '/', o = new Set(); Object.keys(L.fs).concat(L.dirs).forEach(f => { if (f.startsWith(p) && f !== d) o.add(f.slice(p.length).split('/')[0]); }); return [...o].filter(Boolean).sort((a, b) => a.localeCompare(b, 'fr')); };
function glob(S, w) { if (w.q || !/[*?]/.test(w.w)) return [w.w === '~' || w.w.startsWith('~/') ? HOME + w.w.slice(1) : w.w]; const i = w.w.lastIndexOf('/'), d = i < 0 ? '' : w.w.slice(0, i + 1), re = reOf(w.w.slice(i + 1)), m = entries(S.L, norm(S.cwd, d || '.')).filter(f => f[0] !== '.' && re.test(f)); return m.length ? m.map(f => d + f) : [w.w]; }

// ================================================================ 2. commandes
const NOENT = 'No such file or directory';
const rd = (S, f) => { const p = norm(S.cwd, f); if (isDir(S.L, p)) return { e: 'Is a directory' }; const t = S.L.fs[p]; return t === undefined ? { e: NOENT } : { t, p }; };
const flags = (A, known) => { const f = {}, r = []; let raw = false; for (const a of A) { if (!raw && a === '--') { raw = true; continue; } if (!raw && /^-[A-Za-z]+$/.test(a)) { for (const c of a.slice(1)) { if (!known.includes(c)) f.bad = c; f[c] = 1; } } else r.push(a); } return [f, r]; };
const badOpt = (c, f) => fail(`${c}: invalid option -- '${f.bad}'\nTry '${c} --help' for more information.`, 2);
// lit les fichiers donnés, ou l'entrée du tube
function each(S, c, A, inp, g) { if (!A.length) return res(g(inp || '', '-')); let o = '', e = ''; for (const a of A) { const r = a === '-' ? { t: inp || '' } : rd(S, a); if (r.e) e += `${c}: ${a}: ${r.e}\n`; else o += g(r.t, a); } return res(o, e, e ? 1 : 0); }
const day = t => { const d = new Date(t); return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
const bytes = s => unescape(encodeURIComponent(s)).length;
const mode = (L, p) => isDir(L, p) ? 'drwxr-xr-x' : L.x[p] ? '-rwxr-xr-x' : '-rw-r--r--';
const lineCount = s => (s.match(/\n/g) || []).length;
const rows = s => { const l = s.split('\n'); if (l[l.length - 1] === '') l.pop(); return l; };
function diff(a, b) { // plus longue sous-suite commune, format « diff » normal ou unifié simplifié
  const n = a.length, m = b.length, T = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1)); for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) T[i][j] = a[i] === b[j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
  const o = []; let i = 0, j = 0; while (i < n || j < m) { if (i < n && j < m && a[i] === b[j]) { o.push([' ', a[i++], i, ++j]); continue; } if (i < n && (j === m || T[i + 1][j] >= T[i][j + 1])) o.push(['-', a[i++], i, j]); else o.push(['+', b[j++], i, j]); } return o;
}
const rng = (a, b) => a === b ? `${a}` : `${a},${b}`;
const MAN = { ls: 'affiche le contenu d\'un dossier (-l : détails, -a : fichiers cachés)', cat: 'affiche un fichier (-n : numéros de ligne)', cp: 'copie un fichier : cp source copie', mv: 'renomme ou déplace : mv ancien nouveau', rm: 'supprime un fichier, sans corbeille', mkdir: 'crée un dossier', cd: 'change de dossier (cd seul : retour au dossier personnel)', pwd: 'affiche le dossier courant', head: 'affiche le début (-n 5 : cinq lignes)', tail: 'affiche la fin (-n 5 : cinq lignes)', grep: 'cherche un texte dans des fichiers (-n : numéros de ligne, -i : sans tenir compte des majuscules)', wc: 'compte les lignes, les mots et les octets (-l : lignes seulement)', diff: 'montre les différences entre deux fichiers (-u : avec le contexte)', nano: 'ouvre un petit éditeur de texte (Ctrl+O enregistre, Ctrl+X quitte)', echo: 'affiche un texte ; avec > ou >>, l\'écrit dans un fichier', printf: 'affiche un texte ; \\n passe à la ligne', python3: 'exécute un programme : python3 fichier.py ; sans fichier, ouvre l\'interpréteur (exit pour sortir)', sed: 'modifie un texte : sed -i \'s/ancien/nouveau/\' fichier', sort: 'trie des lignes', uniq: 'retire les lignes répétées à la suite', touch: 'crée un fichier vide', chmod: 'change les droits (chmod +x : rend exécutable)', history: 'affiche les commandes déjà tapées', clear: 'efface l\'écran', aide: 'réexplique en français la dernière erreur Python', date: 'affiche la date et l\'heure du poste', file: 'devine le type d\'un fichier', which: 'indique où se trouve une commande', whoami: 'affiche ton nom d\'utilisateur', hostname: 'affiche le nom du poste' };
const HELP = () => `Commandes de ce terminal :\n${Object.entries(MAN).map(([k, v]) => `  ${k.padEnd(9)} ${v}`).join('\n')}\n\nTab complète un nom, la flèche du haut rappelle une commande, « man commande » en décrit une.\n« cat > fichier <<'FIN' » écrit plusieurs lignes d'un coup, jusqu'à la ligne FIN.\n`;
const CMD = {
  help: () => res(HELP()), aide: S => res(S.L.lastErr ? aide(S.L.lastErr) : 'Aucune erreur Python à expliquer pour l\'instant.\n'),
  man: (S, A) => !A[0] ? fail('What manual page do you want?\nFor example, try \'man man\'.', 1) : MAN[A[0]] ? res(`${A[0]} : ${MAN[A[0]]}\n[Simulation] Page de manuel résumée en français.\n`) : fail(`No manual entry for ${A[0]}`, 16),
  pwd: S => res(S.cwd + '\n'), whoami: () => res(USER + '\n'), hostname: () => res(HOST + '\n'), id: () => res(`uid=1000(${USER}) gid=1000(${USER}) groups=1000(${USER}),100(users)\n`), true: () => res(), false: () => res('', '', 1),
  date: S => { const d = new Date(S.L.t); return res(`${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()]} ${day(S.L.t).slice(0, 6)} ${d.toISOString().slice(11, 19)} CET ${d.getUTCFullYear()}\n`); },
  uname: (S, A) => res(A.includes('-a') ? `Linux ${HOST} 6.12.57+deb13-amd64 #1 SMP PREEMPT_DYNAMIC Debian x86_64 GNU/Linux\n` : 'Linux\n'),
  history: S => res(S.L.hist.map((l, i) => `${String(i + 1).padStart(5)}  ${l}\n`).join('')),
  cd: (S, A) => { const p = norm(S.cwd, A[0] || '~'); if (A[0] === '-') { const o = S.old || S.cwd; S.old = S.cwd; S.cwd = o; return res(o + '\n'); } if (!isDir(S.L, p)) return fail(`bash: cd: ${A[0]}: ${p in S.L.fs ? 'Not a directory' : NOENT}`); S.old = S.cwd; S.cwd = p; return res(); },
  ls(S, A) {
    const [f, r] = flags(A, 'lah1trR'); if (f.bad) return badOpt('ls', f); let o = '', e = ''; const T = r.length ? r : ['.'], L = S.L, files = [], dirs = []; T.forEach(a => { const p = norm(S.cwd, a); if (isDir(L, p)) dirs.push([a, p]); else if (p in L.fs) files.push([a, p]); else e += `ls: cannot access '${a}': ${NOENT}\n`; });
    const show = l => { if (!f.l) return l.length ? l.map(x => x[0]).join(f['1'] ? '\n' : '  ') + '\n' : ''; const w = Math.max(...l.map(x => String(isDir(L, x[1]) ? 4096 : bytes(L.fs[x[1]])).length), 1); return l.map(([n, p]) => { const own = X.mine(p) ? USER : 'root'; return `${mode(L, p)} ${isDir(L, p) ? 2 : 1} ${own} ${own} ${String(isDir(L, p) ? 4096 : bytes(L.fs[p])).padStart(w)} ${day(L.t0)} ${n}\n`; }).join(''); };
    o += show(files); dirs.forEach(([a, p], i) => { const l = entries(L, p).filter(n => f.a || n[0] !== '.').map(n => [n, (p === '/' ? '' : p) + '/' + n]); if (T.length > 1) o += `${o ? '\n' : ''}${a}:\n`; if (f.l) o += `total ${l.length * 4}\n`; o += show(l); }); return res(o, e, e ? 2 : 0);
  },
  cat: (S, A, inp) => { const [f, r] = flags(A, 'nb'); if (f.bad) return badOpt('cat', f); r.forEach(a => ev(S.L, 'cat', { f: norm(S.cwd, a) })); let n = 0; return each(S, 'cat', r, inp, t => f.n ? rows(t).map(x => `${String(++n).padStart(6)}\t${x}\n`).join('') : t); },
  head: (S, A, inp) => headTail(S, 'head', A, inp, (l, n) => l.slice(0, n)), tail: (S, A, inp) => headTail(S, 'tail', A, inp, (l, n) => l.slice(-n)),
  wc: (S, A, inp) => { const [f, r] = flags(A, 'lwc'); if (f.bad) return badOpt('wc', f); const all = !f.l && !f.w && !f.c; const g = (t, a) => [(all || f.l) && lineCount(t), (all || f.w) && t.split(/\s+/).filter(Boolean).length, (all || f.c) && bytes(t)].filter(x => x !== false && x !== undefined).map(x => String(x).padStart(all && r.length ? 3 : 0)).join(' ') + (a === '-' ? '' : ' ' + a) + '\n'; const x = each(S, 'wc', r, inp, g); if (r.length > 1 && f.l && !f.w && !f.c) { const N = r.map(a => rd(S, a)).filter(a => !a.e).map(a => lineCount(a.t)), t = N.reduce((a, b) => a + b, 0), w = String(t).length; x.out = x.out.replace(/^\d+/gm, d => d.padStart(w)) + `${t} total\n`; } return x; },
  grep(S, A, inp) {
    const [f, r] = flags(A, 'nivclrEw'); if (f.bad) return fail(`grep: invalid option -- '${f.bad}'`, 2); if (!r.length) return fail('Usage: grep [OPTION]... PATTERNS [FILE]...\nTry \'grep --help\' for more information.', 2); let re; try { re = new RegExp(f.w ? `\\b(?:${r[0]})\\b` : f.E ? r[0] : r[0].replace(/[+?(){}|]/g, '\\$&'), f.i ? 'i' : ''); } catch (e) { return fail('grep: Invalid regular expression', 2); }
    let T = r.slice(1), e = '', hit = false; if (f.r) T = Object.keys(S.L.fs).filter(p => (T.length ? T : ['.']).some(d => p.startsWith(norm(S.cwd, d) + '/'))).map(p => p.startsWith(S.cwd + '/') ? p.slice(S.cwd.length + 1) : p); const many = T.length > 1; let o = '';
    const one = (t, a) => { const m = rows(t).map((x, i) => [x, i + 1]).filter(([x]) => re.test(x) !== !!f.v); if (m.length) hit = true; if (f.c) { o += `${many ? a + ':' : ''}${m.length}\n`; return; } if (f.l) { if (m.length) o += a + '\n'; return; } m.forEach(([x, i]) => { o += `${many ? a + ':' : ''}${f.n ? i + ':' : ''}${x}\n`; }); };
    if (!T.length) one(inp || '', '-'); T.forEach(a => { const x = rd(S, a); if (x.e) e += `grep: ${a}: ${x.e}\n`; else one(x.t, a); }); return res(o, e, e ? 2 : hit ? 0 : 1);
  },
  sort: (S, A, inp) => { const [f, r] = flags(A, 'rnu'); if (f.bad) return badOpt('sort', f); let e = '', t = r.length ? '' : inp || ''; r.forEach(a => { const x = rd(S, a); if (x.e) e += `sort: cannot read: ${a}: ${x.e}\n`; else t += nl(x.t); }); let l = rows(t).sort((a, b) => f.n ? parseFloat(a) - parseFloat(b) || a.localeCompare(b, 'fr') : a.localeCompare(b, 'fr')); if (f.u) l = [...new Set(l)]; if (f.r) l.reverse(); return res(l.map(x => x + '\n').join(''), e, e ? 2 : 0); },
  uniq: (S, A, inp) => { const [f, r] = flags(A, 'c'); return each(S, 'uniq', r, inp, t => { const o = []; rows(t).forEach(x => { const y = o[o.length - 1]; if (y && y[0] === x) y[1]++; else o.push([x, 1]); }); return o.map(([x, n]) => (f.c ? String(n).padStart(7) + ' ' : '') + x + '\n').join(''); }); },
  echo: (S, A) => { let n = true; if (A[0] === '-n') { n = false; A = A.slice(1); } if (A[0] === '-e') A = [A.slice(1).join(' ').replace(/\\n/g, '\n').replace(/\\t/g, '\t')]; return res(A.join(' ') + (n ? '\n' : '')); },
  printf: (S, A) => { if (!A.length) return fail('bash: printf: usage: printf [-v var] format [arguments]', 2); const e = s => s.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\\\/g, '\\'), r = A.slice(1); let o = '', i = 0; do { o += e(A[0]).replace(/%[sd%]/g, m => m === '%%' ? '%' : r[i++] ?? ''); } while (i < r.length && /%[sd]/.test(A[0])); return res(o); },
  touch: (S, A) => { let e = ''; A.forEach(a => { const p = norm(S.cwd, a); if (p in S.L.fs || isDir(S.L, p)) return; const x = writeF(S.L, p, ''); if (x) e += `touch: cannot touch '${a}': ${x}\n`; }); return res('', e, e ? 1 : 0); },
  mkdir: (S, A) => { const [f, r] = flags(A, 'pv'); if (!r.length) return fail('mkdir: missing operand\nTry \'mkdir --help\' for more information.'); let e = ''; r.forEach(a => { const p = norm(S.cwd, a); if (isDir(S.L, p) || p in S.L.fs) { if (!f.p) e += `mkdir: cannot create directory '${a}': File exists\n`; return; } if (!X.mine(p)) { e += `mkdir: cannot create directory '${a}': Permission denied\n`; return; } if (!isDir(S.L, parent(p)) && !f.p) { e += `mkdir: cannot create directory '${a}': ${NOENT}\n`; return; } let q = p; const N = []; while (!isDir(S.L, q)) { N.unshift(q); q = parent(q); } S.L.dirs.push(...N); ev(S.L, 'mkdir', { f: p }); }); return res('', e, e ? 1 : 0); },
  rm: (S, A) => { const [f, r] = flags(A, 'rfiv'); if (f.bad) return badOpt('rm', f); if (!r.length) return fail('rm: missing operand\nTry \'rm --help\' for more information.'); let e = ''; r.forEach(a => { const p = norm(S.cwd, a); if (isDir(S.L, p)) { if (!f.r) { e += `rm: cannot remove '${a}': Is a directory\n`; return; } if (!X.mine(p) || p === HOME) { e += `rm: cannot remove '${a}': Permission denied\n`; return; } Object.keys(S.L.fs).forEach(x => { if (x.startsWith(p + '/')) delete S.L.fs[x]; }); S.L.dirs = S.L.dirs.filter(d => d !== p && !d.startsWith(p + '/')); return; } if (!(p in S.L.fs)) { if (!f.f) e += `rm: cannot remove '${a}': ${NOENT}\n`; return; } if (!X.mine(p)) { e += `rm: cannot remove '${a}': Permission denied\n`; return; } delete S.L.fs[p]; ev(S.L, 'rm', { f: p }); }); return res('', e, e ? 1 : 0); },
  cp: (S, A) => move(S, 'cp', A), mv: (S, A) => move(S, 'mv', A),
  chmod: (S, A) => { if (A.length < 2) return fail('chmod: missing operand\nTry \'chmod --help\' for more information.'); let e = ''; const on = /^(u|a|ug|ugo)?\+x$|^[1357][0-7]{2}$/.test(A[0]), ok = on || /^[ugoa]*[+-=][rwx]+$|^[0-7]{3}$/.test(A[0]); if (!ok) return fail(`chmod: invalid mode: '${A[0]}'\nTry 'chmod --help' for more information.`); A.slice(1).forEach(a => { const p = norm(S.cwd, a); if (!(p in S.L.fs)) e += `chmod: cannot access '${a}': ${NOENT}\n`; else if (!X.mine(p)) e += `chmod: changing permissions of '${a}': Operation not permitted\n`; else S.L.x[p] = on; }); return res('', e, e ? 1 : 0); },
  diff(S, A) {
    const u = A.includes('-u'), r = A.filter(a => a !== '-u'); if (r.length !== 2) return fail(`diff: missing operand after '${r[r.length - 1] || 'diff'}'\ndiff: Try 'diff --help' for more information.`, 2); const a = rd(S, r[0]), b = rd(S, r[1]); if (a.e || b.e) return fail([a, b].map((x, i) => x.e ? `diff: ${r[i]}: ${x.e}` : '').filter(Boolean).join('\n'), 2); if (a.t === b.t) return res(); ev(S.L, 'diff', { f: a.p, g: b.p });
    const D = diff(rows(a.t), rows(b.t)); let o = '';
    if (u) { const keep = new Set(); D.forEach((d, i) => { if (d[0] !== ' ') for (let k = i - 3; k <= i + 3; k++) if (D[k]) keep.add(k); }); o = `--- ${r[0]}\n+++ ${r[1]}\n`; let k = 0; while (k < D.length) { if (!keep.has(k)) { k++; continue; } let j = k; while (keep.has(j)) j++; const H = D.slice(k, j), before = D.slice(0, k), la = before.filter(d => d[0] !== '+').length, lb = before.filter(d => d[0] !== '-').length, na = H.filter(d => d[0] !== '+').length, nb = H.filter(d => d[0] !== '-').length, h = (s, n) => n === 1 ? `${s + 1}` : `${n ? s + 1 : s},${n}`; o += `@@ -${h(la, na)} +${h(lb, nb)} @@\n` + H.map(d => d[0] + d[1] + '\n').join(''); k = j; } return res(o, '', 1); }
    for (let k = 0; k < D.length;) { if (D[k][0] === ' ') { k++; continue; } let j = k; while (D[j] && D[j][0] !== ' ') j++; const H = D.slice(k, j), m = H.filter(d => d[0] === '-'), p = H.filter(d => d[0] === '+'), la = D.slice(0, k).filter(d => d[0] !== '+').length, lb = D.slice(0, k).filter(d => d[0] !== '-').length; o += m.length && p.length ? `${rng(la + 1, la + m.length)}c${rng(lb + 1, lb + p.length)}\n` : m.length ? `${rng(la + 1, la + m.length)}d${lb}\n` : `${la}a${rng(lb + 1, lb + p.length)}\n`; o += m.map(d => `< ${d[1]}\n`).join('') + (m.length && p.length ? '---\n' : '') + p.map(d => `> ${d[1]}\n`).join(''); k = j; } return res(o, '', 1);
  },
  sed(S, A, inp) {
    const i = A.includes('-i'), n = A.includes('-n'), r = A.filter(a => a !== '-i' && a !== '-n'), sc = r.shift(); if (!sc) return fail('Usage: sed [OPTION]... {script-only-if-no-other-script} [input-file]...', 1); let f; let m;
    if ((m = /^(\d+)?s(.)((?:\\.|(?!\2).)*)\2((?:\\.|(?!\2).)*)\2([gi]*)$/.exec(sc))) { let re; try { re = new RegExp(m[3].replace(/\\([+?(){}|])/g, '\u0001$1').replace(/[+?(){}|]/g, '\\$&').replace(/\u0001/g, ''), m[5]); } catch (e) { return fail(`sed: -e expression #1, char ${sc.length}: Invalid regular expression`); } f = t => rows(t).map((x, k) => !m[1] || +m[1] === k + 1 ? x.replace(re, (...a) => m[4].replace(/\\(\d)|&|\\(.)/g, (z, d, c) => d ? a[+d] ?? '' : c || a[0])) : x); }
    else if ((m = /^(\d+)(?:,(\d+|\$))?([dp])$/.exec(sc))) { const a = +m[1], b = m[2] === '$' ? 1e9 : +(m[2] || m[1]); f = t => rows(t).flatMap((x, k) => { const hit = k + 1 >= a && k + 1 <= b; return m[3] === 'd' ? hit ? [] : [x] : n ? hit ? [x] : [] : hit ? [x, x] : [x]; }); }
    else return fail(`sed: -e expression #1, char ${sc.length}: unknown command: \`${sc[0]}'`);
    const g = t => f(t).map(x => x + '\n').join(''); if (!i) return each(S, 'sed', r, inp, g); if (!r.length) return fail('sed: no input files', 4); let e = ''; r.forEach(a => { const x = rd(S, a); if (x.e) { e += `sed: can't read ${a}: ${x.e}\n`; return; } const w = writeF(S.L, x.p, g(x.t)); if (w) e += `sed: couldn't open temporary file: ${w}\n`; }); return res('', e, e ? 2 : 0);
  },
  file: (S, A) => res(A.map(a => { const r = rd(S, a), p = norm(S.cwd, a); return `${a}: ${isDir(S.L, p) ? 'directory' : r.e ? `cannot open \`${a}' (${r.e})` : /\.py$/.test(a) ? 'Python script, Unicode text, UTF-8 text executable' : /\.csv$/.test(a) ? 'CSV Unicode text, UTF-8 text' : 'Unicode text, UTF-8 text'}\n`; }).join('')),
  which: (S, A) => { const o = A.filter(a => CMD[a] && !/^(cd|help|aide|history)$/.test(a)).map(a => `/usr/bin/${a}\n`).join(''); return res(o, '', o ? 0 : 1); },
  nano: (S, A) => A.length ? fail('[Simulation] nano s\'ouvre quand tu le tapes toi-même, sur une ligne à lui seul.') : fail('Usage : nano chemin/du/fichier'),
  sudo: () => fail(`${USER} is not in the sudoers file.`), exit: () => res('[Simulation] Ferme l\'onglet pour quitter. Pour sortir de Python, « exit » se tape après >>>.\n'),
};
function headTail(S, c, A, inp, g) { let n = 10; const r = []; for (let i = 0; i < A.length; i++) { const m = /^-n?(\d+)$/.exec(A[i]); if (m) n = +m[1]; else if (A[i] === '-n') n = +A[++i]; else r.push(A[i]); } if (!Number.isInteger(n)) return fail(`${c}: invalid number of lines`); return each(S, c, r, inp, (t, a) => (r.length > 1 ? `==> ${a} <==\n` : '') + g(rows(t), n).map(x => x + '\n').join('')); }
function move(S, c, A) {
  const [f, r] = flags(A, 'rfivn'), L = S.L; if (f.bad) return badOpt(c, f); if (r.length < 2) return fail(r.length ? `${c}: missing destination file operand after '${r[0]}'\nTry '${c} --help' for more information.` : `${c}: missing file operand\nTry '${c} --help' for more information.`);
  const d = r.pop(), dp = norm(S.cwd, d), dd = isDir(L, dp); if (r.length > 1 && !dd) return fail(`${c}: target '${d}' is not a directory`); let e = '';
  r.forEach(a => { const p = norm(S.cwd, a); if (isDir(L, p)) { e += c === 'cp' ? `cp: -r not specified; omitting directory '${a}'\n` : `mv: [Simulation] déplace les fichiers un par un\n`; return; } if (!(p in L.fs)) { e += `${c}: cannot stat '${a}': ${NOENT}\n`; return; } const t = dd ? (dp === '/' ? '' : dp) + '/' + p.split('/').pop() : dp; if (t === p) { e += `${c}: '${a}' and '${d}' are the same file\n`; return; } if (c === 'mv' && !X.mine(p)) { e += `mv: cannot move '${a}' to '${d}': Permission denied\n`; return; } const w = writeF(L, t, L.fs[p]); if (w) { e += `${c}: cannot create regular file '${d}': ${w}\n`; return; } if (L.x[p]) L.x[t] = 1; if (c === 'mv') delete L.fs[p]; ev(L, c, { f: p, g: t }); }); return res('', e, e ? 1 : 0);
}

// ================================================================ 3. python3
function python(S, A, inp, tty) {
  if (!A.length) { if (inp != null) return pyText(S, inp, '<stdin>', ['']); S.repl = { I: null, n: 0, buf: [], chunks: [], ins: [], wait: null }; replReset(S); ev(S.L, 'repl', {}); return res(BAN + '\n'); }
  if (/^(-V|--version)$/.test(A[0])) return res(`Python ${VER}\n`);
  if (A[0] === '-c') return A[1] == null ? fail('Argument expected for the -c option', 2) : pyText(S, A[1] + '\n', '<string>', ['-c', ...A.slice(2)], inp);
  if (A[0] === '-m') { if (A[1] === 'py_compile') { let e = ''; A.slice(2).forEach(a => { const r = rd(S, a); if (r.e) { e += `[Errno 2] ${r.e}: '${a}'\n`; return; } const I = new Interp(); I.src[a] = r.t.split('\n'); try { X.parse(r.t); ev(S.L, 'compile', { f: r.p, ok: 1 }); } catch (x) { if (!x.syn) throw x; e += I.synText(x, a); S.L.lastErr = explain(x); if (tty) e += aide(S.L.lastErr); } }); return res('', e, e ? 1 : 0); } return fail(`/usr/bin/python3: No module named ${A[1] || ''}`); }
  if (A[0] === '-i') A = A.slice(1); if (/^-/.test(A[0])) return fail(`unknown option ${A[0]}\nusage: python3 [option] ... [-c cmd | -m mod | file | -] [arg] ...\nTry \`python3 -h' for more information.`, 2);
  const p = norm(S.cwd, A[0]); if (isDir(S.L, p)) return fail(`/usr/bin/python3: can't find '__main__' module in '${p}'`); if (!(p in S.L.fs)) return fail(`python3: can't open file '${p}': [Errno 2] No such file or directory`, 2);
  const o = { cwd: S.cwd, argv: A.slice(1), in: inp != null ? rows(inp) : [], tty: inp == null, seed: X.hsh(p + S.L.t) }; return step(S, { p, o, shown: 0 }, tty);
}
function pyText(S, src, name, argv, inp) { const fs = overlay(S.L), I = new Interp({ fs, cwd: S.cwd, argv, stdin: inp != null ? rows(inp) : [], tty: false, now: S.L.t0 }), r = I.run(src, name); fs.commit(); S.L.lastErr = r.err ? explain(r.err) : null; return res(I.stream('o'), I.stream('e') + (r.err ? aide(S.L.lastErr) : r.halt ? '^C\nKeyboardInterrupt\n' : ''), r.code); }
// lance ou poursuit un programme ; s'il attend une saisie, l'invite affichée est celle d'input()
function step(S, P, tty) {
  const r = runFile(S.L, P.p, P.o); if (r.halt === 'input') { const t = r.text, out = t.slice(P.shown, t.length - r.prompt.length); P.shown = t.length; S.pending = P; return { out, err: '', code: 0, ask: r.prompt || ' ' }; }
  S.pending = null; const h = r.err || r.halt ? aide(S.L.lastErr) : ''; if (P.o.tty) { let t = r.text.slice(P.shown); if (r.halt) { const l = t.split('\n'); if (l.length > 60) t = l.slice(0, 25).join('\n') + `\n[Simulation] … ${l.length - 40} lignes de plus …\n` + l.slice(-15).join('\n'); } return { out: t + (tty ? h : ''), err: '', code: r.code }; }
  return res(r.I.stream('o'), r.I.stream('e') + (tty ? h : ''), r.code);
}
// ---------------------------------------------------------- interpréteur interactif
function replReset(S) { const R = S.repl; if (R.base) { const b = R.base(); R.I = b.I; R.G = b.G; R.I.stdin = R.ins.slice(); R.I.echo = true; R.I.o.tty = true; R.I.max = 60000; return; } R.I = new Interp({ fs: overlay(S.L), cwd: S.cwd, tty: true, now: S.L.t0, max: 60000, stdin: R.ins.slice() }); R.I.echo = true; R.G = new Map([['__name__', '__main__']]); }
const COMPOUND = /^\s*(if|for|while|def|class|try|with|@)\b/;
function needMore(buf) { const s = buf.join('\n'), T = lex(s), last = buf[buf.length - 1]; const e = T[T.length - 1]; if (T.open || (e.t === 'err' && /triple-quoted/.test(e.err.msg))) return true; return COMPOUND.test(buf[0]) && last.trim() !== ''; }
function replRun(S, src, quiet) { const R = S.repl, I = R.I, b = I.seg.length; I.seg = []; I.outN = 0; I.steps = 0; const r = I.run(src, R.file || `<python-input-${R.n}>`, R.G); return r; }
function repl(S, line) {
  const R = S.repl;
  if (R.wait) { R.ins.push(line); replReset(S); const n = R.n; R.n = 0; R.chunks.forEach(c => { replRun(S, c); R.n++; }); R.n = n; return replGo(S, R.wait.src, R.wait.shown + line.length + 1); }
  if (!R.buf.length) { const t = line.trim(); if (!t) return res(); if (/^(exit|quit)(\(\))?$/.test(t)) { S.repl = null; return res(); } if (/^(ls|cat|cd|python3|nano|pwd)\b(?!\s*[=(.])/.test(t)) S.oops = 1; }
  R.buf.push(line); if (needMore(R.buf)) return res(); const src = R.buf.join('\n') + '\n'; R.buf = []; return replGo(S, src, 0);
}
function replGo(S, src, shown) {
  const R = S.repl, r = replRun(S, src), t = R.I.text; if (r.halt === 'input') { R.wait = { src, shown: t.length }; S.pending = { repl: 1 }; return { out: t.slice(shown, t.length - r.prompt.length), err: '', code: 0, ask: r.prompt || ' ' }; }
  R.wait = null; S.pending = null; if (/^(ls|cat|cd|python3|nano|pwd)\b/.test(src) && r.err) { R.n++; return res(t.slice(shown) + '[Aide] Les trois chevrons >>> indiquent que tu es dans Python. Tape exit pour revenir au terminal.\n'); }
  if (!r.err && !r.halt) R.chunks.push(src); R.n++; ev(S.L, 'py', { src: src.trim(), err: r.err ? r.err.type : '', out: t.slice(-300) }); if (r.err && r.err.py && r.err.type === 'SystemExit') { S.repl = null; return res(); } S.L.lastErr = r.err ? explain(r.err) : null; R.I.fs.commit(); return res(t.slice(shown) + (r.err ? S.quiet ? '' : aide(S.L.lastErr) : r.halt ? 'KeyboardInterrupt\n' : ''));
}

// ================================================================ 4. exécution d'une ligne
function pipeline(S, T, last) { // T : jetons sans && || ;
  const P = [[]]; T.forEach(x => { if (x.op === '|') P.push([]); else P[P.length - 1].push(x); }); let inp = null, r = res(), err = '';
  for (let k = 0; k < P.length; k++) {
    const W = [], R = []; for (let i = 0; i < P[k].length; i++) { const x = P[k][i]; if (!x.op) { W.push(...glob(S, x)); continue; } if (x.op === '2>&1') { R.push(['m']); continue; } const n = P[k][++i]; if (!n || n.op) return fail(`bash: syntax error near unexpected token \`${n ? n.op : 'newline'}'`, 2); R.push([x.op, n.w]); }
    if (!W.length && !R.length) return fail(`bash: syntax error near unexpected token \`${P.length > 1 ? '|' : 'newline'}'`, 2);
    for (const [o, f] of R) { if (o === '<') { const x = rd(S, f); if (x.e) return fail(`bash: ${f}: ${x.e}`); inp = x.t; } if (o === '<<') inp = S.doc || ''; }
    const outR = R.filter(x => /^(>|>>)$/.test(x[0])).pop(), errR = R.filter(x => /^2>/.test(x[0])).pop(), merge = R.some(x => x[0] === 'm'), tty = k === P.length - 1 && !outR && !errR && !merge;
    for (const x of R) if (x[0] === '>') { const w = writeF(S.L, norm(S.cwd, x[1]), ''); if (w) return fail(`bash: ${x[1]}: ${w}`); } // le fichier est vidé avant même que la commande démarre
    r = W.length ? one(S, W, inp, tty) : res(); if (r.ask || r.clear) return r; if (merge) { r = res(r.out + r.err, '', r.code); }
    if (outR) { const p = norm(S.cwd, outR[1]), w = writeF(S.L, p, (outR[0] === '>>' ? S.L.fs[p] || '' : '') + r.out); if (w) return fail(`bash: ${outR[1]}: ${w}`); r.out = ''; }
    if (errR) { if (errR[1] !== '/dev/null') { const p = norm(S.cwd, errR[1]); const w = writeF(S.L, p, (errR[0] === '2>>' ? S.L.fs[p] || '' : '') + r.err); if (w) return fail(`bash: ${errR[1]}: ${w}`); } r.err = ''; }
    if (k < P.length - 1) { err += r.err; inp = r.out; }
  } r.err = err + r.err; return r;
}
function one(S, W, inp, tty) {
  const c = W[0], A = W.slice(1); if (/^\w+=/.test(c) && !A.length) { const i = c.indexOf('='); S.env[c.slice(0, i)] = c.slice(i + 1); return res(); }
  if (c === 'clear' || c === 'reset') return { out: '', err: '', code: 0, clear: true };
  if (c === 'python3' || c === 'python3.13' || c === '/usr/bin/python3') return python(S, A, inp, tty);
  if (c.includes('/')) { const p = norm(S.cwd, c); if (isDir(S.L, p)) return fail(`bash: ${c}: Is a directory`, 126); if (!(p in S.L.fs)) return fail(`bash: ${c}: ${NOENT}`, 127); if (!S.L.x[p]) return fail(`bash: ${c}: Permission denied`, 126); if (/^#!.*python3/.test(S.L.fs[p])) return python(S, [c, ...A], inp, tty); return fail(`bash: ${c}: cannot execute: required file not found`, 126); }
  if (Object.prototype.hasOwnProperty.call(CMD, c)) return CMD[c](S, A, inp, tty);
  if (/\.py$/.test(c)) return res('', `bash: ${c}: command not found\n[Aide] Pour exécuter un programme Python, écris python3 devant son nom.\n`, 127);
  if (c === 'python') return res('', 'bash: python: command not found\n[Aide] Sur Debian, la commande s\'appelle python3.\n', 127); if (/^print\(?/.test(c)) return res('', `bash: ${c}: command not found\n[Aide] print est une instruction Python. Écris-la dans un fichier .py, ou lance python3 d'abord.\n`, 127);
  const n = X.near(c, Object.keys(CMD).concat('python3', 'clear').filter(k => k.length > 2)); return res('', `bash: ${c}: command not found\n${n ? `[Aide] Tu voulais peut-être dire « ${n} ».\n` : ''}`, 127);
}
function exec(S, line) {
  const L = S.L; L.t += 4000 + X.hsh(line + L.t) % 9000; line = String(line);
  if (S.repl && S.repl.wait && !S.pending) { S.repl.wait = null; S.repl.buf = []; } // Ctrl+C pendant une saisie
  if (S.pending && !S.pending.repl) { S.pending.o.in.push(line); S.pending.shown += line.length + 1; return done(S, step(S, S.pending, true)); }
  if (S.repl) return done(S, repl(S, line));
  if (S.here) { if (line === S.here.end) { const h = S.here; S.here = null; S.doc = h.b.map(x => x + '\n').join(''); return done(S, seq(S, h.cmd)); } S.here.b.push(line); return {}; }
  if (S.cont) { line = S.cont + (S.cont.endsWith('\\') ? '' : '\n') + line; line = line.replace(/\\$/m, ''); S.cont = null; }
  if (!line.trim()) return {}; const m = /<<\s*(['"]?)(\w+)\1/.exec(line), q = split(S, line); if (q.open) { S.cont = q.open === '\\' ? line.slice(0, -1) + ' \\' : line; if (q.open === '\\') S.cont = line; return {}; }
  L.hist.push(line); if (L.hist.length > 200) L.hist.shift(); if (m) { S.here = { end: m[2], b: [], cmd: line }; return {}; } return done(S, seq(S, line));
}
function seq(S, line) {
  const q = split(S, line); if (q.bad) return fail(`bash: syntax error near unexpected token \`${q.bad}'`, 2); let cur = [], out = '', op = null, r = res(); const T = q.t.concat([{ op: ';' }]);
  for (const x of T) { if (!/^(&&|\|\||;)$/.test(x.op || '')) { cur.push(x); continue; } if (cur.length && !(op === '&&' && S.code) && !(op === '||' && !S.code)) { r = pipeline(S, cur); S.code = r.code; out += r.out + r.err; if (r.ask || r.clear) return Object.assign(r, { out: r.clear ? '' : out, err: '' }); } else if (!cur.length && x.op !== ';') return fail(`bash: syntax error near unexpected token \`${x.op}'`, 2); op = x.op; cur = []; } return { out, err: '', code: S.code };
}
function done(S, r) { const o = { out: trimNl((r.out || '') + (r.err || '')), code: r.code }; if (r.code !== undefined) S.code = r.code; if (r.ask) o.ask = r.ask; if (r.clear) o.clear = true; if (/^bash: |^cat: /.test(o.out) && r.code) o.err = true; return o; }

// ================================================================ 5. adaptateur
const session = (L, n) => { L.R[n] = L.R[n] || { out: [] }; return { L, rn: n, kind: 'sh', cwd: HOME, env: { HOME, USER, PATH: '/usr/local/bin:/usr/bin:/bin', LANG: 'fr_FR.UTF-8', SHELL: '/bin/bash' }, code: 0, repl: null, pending: null, here: null, cont: null, noHelpKey: true }; };
const prompt = S => S.repl ? (S.repl.buf.length ? '... ' : '>>> ') : S.here || S.cont ? '> ' : `${USER}@${HOST}:${nice(S.cwd)}$ `;
function complete(S, line) {
  if (S.repl) { const m = /[A-Za-z_]\w*$/.exec(line); if (!line.trim()) return line + '    '; if (!m) return null; const N = [...S.repl.G.keys(), ...Object.keys(S.repl.I.B), ...X.KW].filter(k => k.startsWith(m[0]) && !k.startsWith('__')); const c = common(N); return c && c.length > m[0].length ? line.slice(0, m.index) + c : null; }
  const m = /(\S*)$/.exec(line), w = m[1], pre = line.slice(0, line.length - w.length); let N;
  if (!pre.trim() || /[|;&]\s*$/.test(pre)) N = Object.keys(CMD).concat('python3', 'clear').filter(k => k.startsWith(w)).map(k => k + ' ');
  else { const i = w.lastIndexOf('/'), d = w.slice(0, i + 1), b = w.slice(i + 1), dir = norm(S.cwd, d || '.'); if (!isDir(S.L, dir)) return null; const only = /^\s*(cd|mkdir)\s/.test(line); N = entries(S.L, dir).filter(f => f.startsWith(b) && (b || f[0] !== '.')).map(f => d + f + (isDir(S.L, (dir === '/' ? '' : dir) + '/' + f) ? '/' : ' ')).filter(f => !only || f.endsWith('/')); }
  if (!N.length) return null; const c = common(N); return c.length > w.length ? pre + c : null;
}
const common = l => l.length ? l.reduce((a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(0, i); }) : '';
function classify(t) {
  if (/^\[Aide\]/.test(t)) return 'bpg-aide'; if (/^\[Simulation\]/.test(t)) return 'sys'; if (/^(\w+\.)*\w*(Error|Interrupt|Exit)(:|$)|^\^CTraceback|^Traceback|^During handling|^The above exception/.test(t)) return 'err'; if (/^\s+[~^]+$/.test(t)) return 'bpg-car'; if (/^ {2}File "/.test(t)) return 'bpg-file';
  if (/^(bash|cat|ls|cp|mv|rm|grep|python3|diff|mkdir|sed|touch|chmod|\/usr\/bin\/python3): /.test(t)) return 'err'; if (/^\+(?!\+\+ )/.test(t)) return 'dadd'; if (/^-(?!-- )[^-\s]/.test(t) && !/^-\d/.test(t)) return 'ddel'; return 'bpg-out';
}
const tabInfo = L => { const r = L.ev.filter(e => e.k === 'run').pop(); return { ok: !r || r.code === 0, label: r ? `${r.f.split('/').pop()} : ${r.code === 0 ? 'terminé' : r.err || 'erreur'}` : 'bash' }; };
const writeText = (S, f, v) => { const e = writeF(S.L, norm(S.cwd, f), v === '' || v.endsWith('\n') ? v : v + '\n'); if (e) throw Error(`${f}: ${e}`); };
const createLab = lab => X.newWorld(lab);
// api : ce que les objectifs et les solutions utilisent
const api = {
  HOME, probe: (L, f, o) => X.probe(L, norm(HOME, f), o), has: (L, f, g) => X.has(L, norm(HOME, f), g), src: (L, f) => L.fs[norm(HOME, f)], ran: (L, f, g) => L.ev.some(e => e.k === 'run' && e.f === norm(HOME, f) && (!g || g(e))),
  now: (L, f) => { const p = norm(HOME, f); return L.fs[p] == null ? -1 : X.hsh(L.fs[p]); }, trace: (L, n) => X.traceOk(L, n), write: (L, f, t) => { const e = writeF(L, norm(HOME, f), t); if (e) throw Error(e); }, run: (L, f, i) => runFile(L, norm(HOME, f), { in: i || [], cwd: HOME, tty: true }), tk: X.tk, TK: X.TK, jargon: X.jargon,
  // rejoue des commandes dans un terminal neuf (utilisé par solve des missions mixtes)
  sh: (L, txt) => { const S = session(L, HOST); String(txt).split('\n').forEach(l => exec(S, l)); },
};
const consoles = L => { const N = L.spec.consoles || ['ide']; return N.map(k => X.CONSOLES && X.CONSOLES[k]).filter(Boolean).map(f => f(L)); };
G.ENGINE = X.E = { createLab, snapshot: X.snapshot, restore: X.restore, api, session, prompt, exec, complete, help: () => '', noHelpKey: true, classify, tabInfo, writeText, consoles };
X.aide = aide;
// interpréteur de la « Console » de l'éditeur : base() rend l'état laissé par le programme qui vient de tourner
X.shell = (L, base) => { const S = session(L, 'ide'); delete L.R.ide; S.quiet = 1; S.repl = { I: null, n: 0, buf: [], chunks: [], ins: [], wait: null, base, file: '<pyshell>' }; replReset(S); return { S, get more() { return S.repl && S.repl.buf.length > 0; }, get vars() { return S.repl ? S.repl.G : new Map(); }, run: l => { if (S.repl && S.repl.wait && !S.pending) S.repl.wait = null; const r = repl(S, l); if (!S.repl) { S.repl = { I: null, n: 0, buf: [], chunks: [], ins: [], wait: null, base, file: '<pyshell>' }; replReset(S); } return r; } }; };
})(typeof window !== 'undefined' ? window : globalThis);

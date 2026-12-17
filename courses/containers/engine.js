/* Uptime · Conteneurs et Kubernetes — interpréteur de terminal (bash minimal + docker, podman, docker compose,
   trivy, curl, kubectl, helm) et adaptateur officiel G.ENGINE. Toutes les commandes lisent et modifient l'état L
   de sim.js (G.CTR) : ce qui est tapé ici est exactement ce que vérifient les objectifs des missions. */
(function (G) {
'use strict';
const CT = G.CTR;
if (!CT) throw new Error('containers : sim.js doit être chargé avant engine.js');
const U = CT.util, FS = CT.fs, K = CT.k;
const { table, kAge, dAgo, dSize, hex, clone, dget, isObj, b64e, b64d, memMi, cpuM } = U;
const HOME = '/home/quentin';

// =====================================================================================  session et invite
function session(L, host) {
  L.R = L.R || {}; L.R[host] = { out: [] };
  const S = { L, host, cwd: HOME, env: { HOME, USER: 'quentin', HOSTNAME: host, SHELL: '/bin/bash', PATH: '/usr/local/bin:/usr/bin:/bin', LANG: 'fr_FR.UTF-8', TERM: 'xterm-256color' }, code: 0, here: null, cont: '', hist: [] };
  return S;
}
function cwdShow(S) { return S.cwd === HOME ? '~' : S.cwd.startsWith(HOME + '/') ? '~' + S.cwd.slice(HOME.length) : S.cwd; }
function prompt(S) { return S.here || S.cont ? '> ' : `quentin@${S.host}:${cwdShow(S)}$ `; }

// =====================================================================================  analyse lexicale (bash minimal)
function lex(line, S, noExpand) {
  const toks = []; let cur = null, i = 0, quoted = false;
  const push = () => { if (cur !== null) toks.push({ w: cur, q: quoted }); cur = null; quoted = false; };
  const add = s => { cur = (cur || '') + s; };
  const varAt = (j) => {
    if (line[j + 1] === '{') { const e = line.indexOf('}', j); const k = line.slice(j + 2, e); return [S.env[k] != null ? S.env[k] : '', e + 1]; }
    if (line[j + 1] === '?') return [String(S.code), j + 2];
    if (line[j + 1] === '(') { let d = 0, e = j + 1; for (; e < line.length; e++) { if (line[e] === '(') d++; if (line[e] === ')' && --d === 0) break; } const sub = line.slice(j + 2, e); const r = run(S, sub, '', true); return [String(r.out || '').replace(/\n+$/, ''), e + 1]; }
    const m = line.slice(j + 1).match(/^[A-Za-z_][A-Za-z0-9_]*/); if (!m) return ['$', j + 1];
    return [S.env[m[0]] != null ? S.env[m[0]] : '', j + 1 + m[0].length];
  };
  while (i < line.length) {
    const c = line[i];
    if (c === "'") { const e = line.indexOf("'", i + 1); if (e < 0) return { err: 'bash: unexpected EOF while looking for matching `\'\'' }; add(line.slice(i + 1, e)); quoted = true; i = e + 1; continue; }
    if (c === '"') {
      let j = i + 1, s = '';
      while (j < line.length && line[j] !== '"') { if (line[j] === '\\' && /["\\$`]/.test(line[j + 1])) { s += line[j + 1]; j += 2; continue; } if (line[j] === '$' && !noExpand) { const [v, nj] = varAt(j); s += v; j = nj; continue; } s += line[j++]; }
      if (j >= line.length) return { err: 'bash: unexpected EOF while looking for matching `"\'' };
      add(s); quoted = true; i = j + 1; continue;
    }
    if (c === '\\') { add(line[i + 1] || ''); i += 2; continue; }
    if (c === '$' && !noExpand) { const [v, nj] = varAt(i); add(v); i = nj; continue; }
    if (c === ' ' || c === '\t') { push(); i++; continue; }
    if (c === '#' && cur === null) break;
    const two = line.slice(i, i + 2), three = line.slice(i, i + 3), four = line.slice(i, i + 4);
    if (four === '2>&1') { push(); toks.push({ op: '2>&1' }); i += 4; continue; }
    if (three === '<<-' || two === '<<') { push(); toks.push({ op: '<<' }); i += three === '<<-' ? 3 : 2; continue; }
    if (two === '&&' || two === '||' || two === '>>' || two === '2>') { push(); toks.push({ op: two }); i += 2; continue; }
    if (c === '|' || c === ';' || c === '>' || c === '<' || c === '&') { push(); toks.push({ op: c }); i++; continue; }
    if (c === '~' && cur === null && (line[i + 1] === undefined || line[i + 1] === '/' || line[i + 1] === ' ')) { add(HOME); i++; continue; }
    add(c); i++;
  }
  push();
  return { toks };
}
// découpe en listes (&&, ||, ;) puis en pipelines (|) avec redirections
function parse(toks) {
  const lists = []; let pipe = [], cmd = { argv: [], redir: [] };
  const endCmd = () => { if (cmd.argv.length || cmd.redir.length || cmd.here) pipe.push(cmd); cmd = { argv: [], redir: [] }; };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (!t.op) { cmd.argv.push(t.w); continue; }
    if (t.op === '|') { endCmd(); if (!pipe.length) return { err: "bash: syntax error near unexpected token `|'" }; continue; }
    if (t.op === '&&' || t.op === '||' || t.op === ';' || t.op === '&') { endCmd(); if (pipe.length) lists.push({ pipe, op: t.op }); else if (t.op !== ';') return { err: `bash: syntax error near unexpected token \`${t.op}'` }; pipe = []; continue; }
    if (t.op === '<<') { const d = toks[++i]; if (!d || d.op) return { err: "bash: syntax error near unexpected token `newline'" }; cmd.here = { delim: d.w, quoted: d.q }; continue; }
    if (['>', '>>', '2>', '<'].includes(t.op)) { const f = toks[++i]; if (!f || f.op) return { err: "bash: syntax error near unexpected token `newline'" }; cmd.redir.push({ op: t.op, f: f.w }); continue; }
    if (t.op === '2>&1') { cmd.redir.push({ op: '2>&1' }); continue; }
  }
  endCmd(); if (pipe.length) lists.push({ pipe, op: null });
  return { lists };
}

// =====================================================================================  exécution
function exec(S, line) {
  const L = S.L; line = String(line == null ? '' : line);
  if (S.here) {
    const h = S.here;
    if ((h.strip ? line.replace(/^\t+/, '') : line) === h.delim) { S.here = null; const r = run(S, h.line, h.body.join('\n') + (h.body.length ? '\n' : ''), false, h.quoted); return finish(S, r); }
    h.body.push(h.quoted ? line : expandHere(S, line)); return { out: '' };
  }
  if (/\\$/.test(line) && !/\\\\$/.test(line)) { S.cont += line.slice(0, -1) + ' '; return { out: '' }; }
  if (S.cont) { line = S.cont + line; S.cont = ''; }
  if (!line.trim()) return { out: '' };
  S.hist.push(line);
  const lx = lex(line, S, true);
  if (lx.err) return finish(S, { out: lx.err, code: 2 });
  const here = lx.toks.findIndex(t => t.op === '<<');
  if (here >= 0) { const d = lx.toks[here + 1]; if (!d || d.op) return finish(S, { out: "bash: syntax error near unexpected token `newline'", code: 2 }); S.here = { delim: d.w, quoted: d.q, body: [], line }; return { out: '' }; }
  return finish(S, run(S, line, null));
}
function expandHere(S, l) { return l.replace(/\$\{([A-Za-z_]\w*)\}|\$([A-Za-z_]\w*)/g, (m, a, b) => S.env[a || b] != null ? S.env[a || b] : ''); }
function finish(S, r) {
  S.code = r.code || 0;
  S.L.clock += r.dt || 4;
  if (r.clear) return { clear: true, out: '' };
  return { out: String(r.out || '').replace(/\n+$/, '') };
}
// exécute une ligne complète (avec contenu de heredoc éventuel) ; capture = sous-commande $( )
function run(S, line, hereBody, capture, hereQuoted) {
  const lx = lex(line, S); if (lx.err) return { out: lx.err, code: 2 };
  const P = parse(lx.toks); if (P.err) return { out: P.err, code: 2 };
  let out = [], code = 0, dt = 0, last = null, clear = false;
  for (const { pipe, op } of P.lists) {
    if (last === '&&' && code !== 0) { last = op; continue; }
    if (last === '||' && code === 0) { last = op; continue; }
    let stdin = '';
    for (let k = 0; k < pipe.length; k++) {
      const c = pipe[k];
      if (c.here) stdin = hereBody != null ? hereBody : '';
      const inR = c.redir.find(r => r.op === '<');
      if (inR) { const t = FS.read(S.L, S.host, FS.norm(inR.f, S.cwd)); if (t == null) { out.push(`bash: ${inR.f}: No such file or directory`); code = 1; break; } stdin = t; }
      if (!c.argv.length) { const w = c.redir.find(r => r.op === '>' || r.op === '>>'); if (w) { const e = FS.write(S.L, S.host, FS.norm(w.f, S.cwd), stdin, w.op === '>>'); if (e) out.push(`bash: ${w.f}: No such file or directory`); } continue; }
      const r = cmd(S, c.argv, stdin, k < pipe.length - 1 || c.redir.some(x => x.op === '>' || x.op === '>>'));
      if (r.clear) clear = true;
      dt += r.dt || 0;
      let so = r.out == null ? '' : String(r.out), se = r.err == null ? '' : String(r.err);
      if (c.redir.some(x => x.op === '2>&1')) { so = [so, se].filter(Boolean).join('\n'); se = ''; }
      const e2 = c.redir.find(x => x.op === '2>'); if (e2) { if (e2.f !== '/dev/null') FS.write(S.L, S.host, FS.norm(e2.f, S.cwd), se + (se ? '\n' : '')); se = ''; }
      const w = c.redir.find(x => x.op === '>' || x.op === '>>');
      if (w) {
        if (w.f !== '/dev/null') { const p = FS.norm(w.f, S.cwd); const e = FS.write(S.L, S.host, p, so + (so && !so.endsWith('\n') ? '\n' : ''), w.op === '>>'); if (e) se = `bash: ${w.f}: ${e === 'isdir' ? 'Is a directory' : 'No such file or directory'}`; }
        so = '';
      }
      code = r.code || 0;
      if (k < pipe.length - 1) stdin = so; else if (so) out.push(so.replace(/\n$/, ''));
      if (se) out.push(se);
    }
    last = op;
  }
  return { out: out.join('\n'), code, dt, clear };
}
// options façon getopt : vals = drapeaux qui attendent une valeur ; stop = arrêt au premier argument positionnel
function opts(args, vals, stop) {
  const o = { _: [], bad: null }, V = new Set(vals || []);
  const put = (k, v) => { if (o[k] === undefined) o[k] = v; else o[k] = [].concat(o[k], v); };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (stop && o._.length) { o._.push(a); continue; }
    if (a === '--') { o._.push(...args.slice(i + 1)); o.dd = args.slice(i + 1); break; }
    if (a.startsWith('--') && a.length > 2) { const eq = a.indexOf('='); const k = eq > 0 ? a.slice(2, eq) : a.slice(2); let v = eq > 0 ? a.slice(eq + 1) : undefined; if (v === undefined && V.has('--' + k)) v = args[++i]; put(k, v === undefined ? true : v); continue; }
    if (a.startsWith('-') && a.length > 1 && !/^-\d/.test(a)) {
      for (let j = 1; j < a.length; j++) { const ch = a[j]; if (V.has('-' + ch)) { const v = j < a.length - 1 ? a.slice(j + 1).replace(/^=/, '') : args[++i]; put(ch, v); break; } put(ch, true); }
      continue;
    }
    o._.push(a);
  }
  return o;
}
const arr = v => v === undefined ? [] : [].concat(v);
const R = (out, code, extra) => Object.assign({ out, code: code || 0 }, extra || {});
const E = (err, code, extra) => Object.assign({ err, code: code == null ? 1 : code }, extra || {});
function ev(S, o) { S.L.ev.push(Object.assign({ host: S.host, at: S.L.clock }, o)); }

// =====================================================================================  commandes shell
const SH = {};
SH.cd = (S, a) => { const p = FS.norm(a[0] || HOME, S.cwd); const e = FS.get(S.L, S.host, p); if (!e) return E(`bash: cd: ${a[0]}: No such file or directory`); if (!e.dir) return E(`bash: cd: ${a[0]}: Not a directory`); S.cwd = p; return R(''); };
SH.pwd = S => R(S.cwd);
SH.ls = (S, a) => {
  const o = opts(a); const long = o.l || o.a && o.l, all = !!(o.a || o.A);
  const targets = o._.length ? o._ : ['.']; const out = [];
  for (const t of targets) {
    const p = FS.norm(t, S.cwd), e = FS.get(S.L, S.host, p);
    if (!e) { out.push(`ls: cannot access '${t}': No such file or directory`); continue; }
    if (!e.dir) { out.push(long ? lsLine(S, p, FS.base(p)) : t); continue; }
    let names = FS.list(S.L, S.host, p).filter(n => all || !n.startsWith('.'));
    if (targets.length > 1) out.push(t + ':');
    if (long) { out.push('total ' + (names.length * 4)); names.forEach(n => out.push(lsLine(S, p + (p === '/' ? '' : '/') + n, n))); }
    else if (names.length) out.push(names.map(n => FS.get(S.L, S.host, p + (p === '/' ? '' : '/') + n).dir ? n + '/' : n).join('  '));
  }
  return R(out.join('\n'));
};
function lsLine(S, p, n) {
  const e = FS.get(S.L, S.host, p), m = e.dir ? 0o755 : e.mode || 0o644;
  const perm = (e.dir ? 'd' : '-') + [6, 3, 0].map(s => ((m >> s) & 4 ? 'r' : '-') + ((m >> s) & 2 ? 'w' : '-') + ((m >> s) & 1 ? 'x' : '-')).join('');
  const size = e.dir ? 4096 : Math.round(FS.size(S.L, S.host, p) * 1e6);
  return `${perm} 1 quentin quentin ${String(size).padStart(6)} déc. 16 08:10 ${n}`;
}
SH.cat = (S, a, stdin) => {
  const o = opts(a); if (!o._.length) return R(stdin);
  const out = []; let code = 0;
  for (const f of o._) { const p = FS.norm(f, S.cwd), e = FS.get(S.L, S.host, p); if (!e) { out.push(`cat: ${f}: No such file or directory`); code = 1; } else if (e.dir) { out.push(`cat: ${f}: Is a directory`); code = 1; } else out.push(e.c.replace(/\n$/, '')); }
  return code ? E(out.join('\n'), code) : R(out.join('\n'));
};
SH.echo = (S, a) => { const n = a[0] === '-n'; const e = a[0] === '-e'; const t = (n || e ? a.slice(1) : a).join(' '); return R(e ? t.replace(/\\n/g, '\n').replace(/\\t/g, '\t') : t); };
SH.printf = (S, a) => R((a[0] || '').replace(/%s/g, () => a.splice(1, 1)[0] || '').replace(/\\n/g, '\n'));
SH.mkdir = (S, a) => { const o = opts(a); for (const d of o._) { const p = FS.norm(d, S.cwd); const fs = S.L.hosts[S.host].fs; if (fs[p]) { if (!o.p) return E(`mkdir: cannot create directory '${d}': File exists`); continue; } if (!fs[FS.parent(p)]) { if (!o.p) return E(`mkdir: cannot create directory '${d}': No such file or directory`); let acc = ''; p.split('/').filter(Boolean).forEach(x => { acc += '/' + x; if (!fs[acc]) fs[acc] = { dir: true }; }); } fs[p] = { dir: true }; } return R(''); };
SH.touch = (S, a) => { for (const f of opts(a)._) { const p = FS.norm(f, S.cwd); if (!FS.get(S.L, S.host, p)) { const e = FS.write(S.L, S.host, p, ''); if (e) return E(`touch: cannot touch '${f}': No such file or directory`); } } return R(''); };
SH.rm = (S, a) => {
  const o = opts(a), fs = S.L.hosts[S.host].fs;
  for (const f of o._) {
    const p = FS.norm(f, S.cwd); if (!fs[p]) { if (!o.f) return E(`rm: cannot remove '${f}': No such file or directory`); continue; }
    if (fs[p].dir && !(o.r || o.R)) return E(`rm: cannot remove '${f}': Is a directory`);
    if (p === '/' || p === HOME) return E(`rm: refusing to remove '${f}' (simulateur)`);
    Object.keys(fs).filter(k => k === p || k.startsWith(p + '/')).forEach(k => delete fs[k]);
  }
  return R('');
};
SH.cp = (S, a) => { const o = opts(a); if (o._.length < 2) return E("cp: missing destination file operand after '" + (o._[0] || '') + "'"); const src = FS.norm(o._[0], S.cwd), t = FS.read(S.L, S.host, src); if (t == null) return E(`cp: cannot stat '${o._[0]}': No such file or directory`); let dst = FS.norm(o._[1], S.cwd); if (FS.get(S.L, S.host, dst) && FS.get(S.L, S.host, dst).dir) dst += '/' + FS.base(src); const e = FS.write(S.L, S.host, dst, t); return e ? E(`cp: cannot create regular file '${o._[1]}': No such file or directory`) : R(''); };
SH.mv = (S, a) => { const r = SH.cp(S, a); if (r.err) return r.err.replace(/^cp/, 'mv') && E(r.err.replace(/^cp/, 'mv')); delete S.L.hosts[S.host].fs[FS.norm(a.filter(x => !x.startsWith('-'))[0], S.cwd)]; return R(''); };
SH.chmod = (S, a) => { const o = opts(a); const m = o._[0]; for (const f of o._.slice(1)) { const e = FS.get(S.L, S.host, FS.norm(f, S.cwd)); if (!e) return E(`chmod: cannot access '${f}': No such file or directory`); if (/^[0-7]{3}$/.test(m)) e.mode = parseInt(m, 8); } return R(''); };
const lines = s => String(s || '').replace(/\n$/, '').split('\n');
function inputOf(S, files, stdin, name) { if (!files.length) return { t: stdin }; const p = FS.norm(files[0], S.cwd), t = FS.read(S.L, S.host, p); return t == null ? { err: `${name}: ${files[0]}: No such file or directory` } : { t }; }
SH.head = (S, a, stdin) => { const o = opts(a, ['-n']); const n = +(o.n || (a.find(x => /^-\d+$/.test(x)) || '-10').slice(1)); const i = inputOf(S, o._.filter(x => !/^-\d+$/.test(x)), stdin, 'head'); if (i.err) return E(i.err); return R(lines(i.t).slice(0, n).join('\n')); };
SH.tail = (S, a, stdin) => { const o = opts(a, ['-n']); const n = +(o.n || (a.find(x => /^-\d+$/.test(x)) || '-10').slice(1)); const i = inputOf(S, o._.filter(x => !/^-\d+$/.test(x)), stdin, 'tail'); if (i.err) return E(i.err); return R(lines(i.t).slice(-n).join('\n')); };
SH.wc = (S, a, stdin) => { const o = opts(a); const i = inputOf(S, o._, stdin, 'wc'); if (i.err) return E(i.err); const t = i.t || ''; const n = t ? lines(t).length : 0; return R(o.l ? String(n) : `${String(n).padStart(7)} ${String(t.split(/\s+/).filter(Boolean).length).padStart(7)} ${String(t.length).padStart(7)}`); };
SH.grep = (S, a, stdin) => {
  const o = opts(a, ['-e', '-A', '-B']); const pat = o.e || o._.shift(); if (pat == null) return E('Usage: grep [OPTION]... PATTERNS [FILE]...', 2);
  const i = inputOf(S, o._, stdin, 'grep'); if (i.err) return E(i.err, 2);
  let re; try { re = new RegExp(o.E || o.P ? pat : pat.replace(/[.+?^${}()|[\]]/g, m => m === '.' ? '.' : '\\' + m), o.i ? 'i' : ''); } catch (e) { return E('grep: Invalid regular expression', 2); }
  const res = lines(i.t).filter(l => re.test(l) !== !!o.v);
  return res.length ? R(o.c ? String(res.length) : res.join('\n')) : R(o.c ? '0' : '', 1);
};
SH.sort = (S, a, stdin) => { const o = opts(a); const i = inputOf(S, o._, stdin, 'sort'); let l = lines(i.t).sort((x, y) => o.n ? parseFloat(x) - parseFloat(y) : x.localeCompare(y)); if (o.r) l.reverse(); if (o.u) l = [...new Set(l)]; return R(l.join('\n')); };
SH.uniq = (S, a, stdin) => R(lines(stdin).filter((l, i, x) => i === 0 || l !== x[i - 1]).join('\n'));
SH.base64 = (S, a, stdin) => { const o = opts(a); const i = inputOf(S, o._, stdin, 'base64'); if (i.err) return E(i.err); if (o.d || o.decode) { const r = b64d(String(i.t).trim()); return r == null ? E('base64: invalid input') : R(r); } return R(b64e(i.t)); };
SH.export = (S, a) => { for (const x of a) { const k = x.indexOf('='); if (k > 0) S.env[x.slice(0, k)] = x.slice(k + 1); } return R(''); };
SH.unset = (S, a) => { a.forEach(k => delete S.env[k]); return R(''); };
SH.env = S => R(Object.entries(S.env).map(([k, v]) => k + '=' + v).join('\n'));
SH.clear = () => R('', 0, { clear: true });
SH.history = S => R(S.hist.map((h, i) => String(i + 1).padStart(5) + '  ' + h).join('\n'));
SH.whoami = () => R('quentin');
SH.id = () => R('uid=1000(quentin) gid=1000(quentin) groups=1000(quentin),27(sudo),' + '989(docker)');
SH.hostname = S => R(S.host);
SH.date = S => R(new Date(S.L.clock * 1000).toUTCString().replace('GMT', 'UTC'));
SH.true = () => R(''); SH.false = () => R('', 1);
SH.sleep = (S, a) => R('', 0, { dt: Math.min(600, parseFloat(a[0]) || 1) });
SH.which = (S, a) => { const known = Object.keys(SH).concat(['docker', 'podman', 'kubectl', 'helm', 'trivy', 'curl']); const r = a.filter(x => known.includes(x)).map(x => ['docker', 'podman', 'kubectl', 'helm', 'trivy', 'curl'].includes(x) ? '/usr/bin/' + x : '/usr/bin/' + x); return r.length ? R(r.join('\n')) : R('', 1); };
SH.sudo = (S, a, stdin) => cmd(S, a, stdin);
SH.uname = (S, a) => R(a.includes('-a') ? `Linux ${S.host} 6.12.57+deb13-amd64 #1 SMP PREEMPT_DYNAMIC Debian 6.12.57-1 (2025-11-05) x86_64 GNU/Linux` : a.includes('-r') ? '6.12.57+deb13-amd64' : 'Linux');
['vi', 'vim', 'nano', 'nvim', 'emacs'].forEach(n => { SH[n] = (S, a) => E(`${n} : pas d'éditeur plein écran dans ce terminal simulé. Écris le fichier avec un heredoc :\n  cat > ${a[0] || 'fichier'} <<'EOF'\n  …contenu…\n  EOF`, 1); });
SH.tree = (S, a) => { const root = FS.norm(a[0] || '.', S.cwd); const out = [a[0] || '.']; const walk = (p, pre) => { const n = FS.list(S.L, S.host, p).filter(x => !x.startsWith('.') || a.includes('-a')); n.forEach((x, i) => { const last = i === n.length - 1; out.push(pre + (last ? '└── ' : '├── ') + x); const q = p + '/' + x; if (FS.get(S.L, S.host, q).dir && !/node_modules|\.git/.test(x)) walk(q, pre + (last ? '    ' : '│   ')); }); }; if (!FS.get(S.L, S.host, root)) return E(`${a[0]} [error opening dir]`); walk(root, ''); return R(out.join('\n')); };
SH.nslookup = SH.host = SH.dig = (S, a) => { const h = a.filter(x => !x.startsWith('-') && !x.startsWith('+'))[0]; if (!h) return E('usage: host name'); const ip = CT.PUBLIC_DNS[h] || (h === 'pg-recette.aurora.local' ? '10.20.0.71' : null); return ip ? R(`${h} has address ${ip}`) : E(`Host ${h} not found: 3(NXDOMAIN)`, 1); };
SH.systemctl = (S, a) => { if (a[0] === 'status' && /docker/.test(a[1] || '') && S.host === 'build01') return R('● docker.service - Docker Application Container Engine\n     Loaded: loaded (/usr/lib/systemd/system/docker.service; enabled; preset: enabled)\n     Active: active (running) since Mon 2026-12-14 06:02:11 UTC; 2 days ago\n TriggeredBy: ● docker.socket\n       Docs: https://docs.docker.com\n   Main PID: 812 (dockerd)\n      Tasks: 27\n     Memory: 88.4M (peak: 412.0M)\n        CPU: 2min 14.881s\n     CGroup: /system.slice/docker.service\n             └─812 /usr/bin/dockerd -H fd:// --containerd=/run/containerd/containerd.sock'); return E(`Unit ${a[1] || ''} could not be found.`, 4); };
SH.help = S => R(HELP[S.host] || HELP.build01);
SH.man = (S, a) => R(`${(a[0] || '').toUpperCase()}(1)\n\nPage de manuel non embarquée dans le simulateur : utilise « ${a[0] || 'commande'} --help ».`);
const HELP = {
  build01: `build01 — hôte de build conteneurs (Debian 13, Docker Engine 29, Podman 5).
Commandes disponibles (vraies syntaxes) :
  docker run/ps/logs/exec/inspect/stop/start/restart/rm/rmi/pull/tag/push/login
  docker build -t <image:tag> [-f Dockerfile] <contexte>   docker image ls|history|prune
  docker network ls|create|inspect|connect|rm   docker volume ls|create|inspect|rm
  docker compose up -d|ps|logs|config|down [-v]|exec   docker system df|prune   docker stats --no-stream
  podman (mêmes verbes, mode rootless)   trivy image [--severity HIGH,CRITICAL] <image>
  curl [-sSfIk] [-o fichier] [-w '%{http_code}'] <url>
  Fichiers : ls cat cd pwd mkdir rm cp mv touch head tail grep wc sort base64 tree
  Écrire un fichier : cat > Dockerfile <<'EOF' … EOF   (pas d'éditeur plein écran)
Tab complète, ↑ ↓ parcourent l'historique.`,
  bastion: `bastion — poste d'administration Kubernetes (kubectl v1.35, Helm 4).
  kubectl get|describe|logs|exec|run|apply -f|create|delete|scale|set image|set resources|set env
  kubectl rollout status|history|undo|restart   kubectl label|annotate|patch|expose|autoscale
  kubectl cordon|uncordon|drain|taint|top   kubectl auth can-i … [--as=…]   kubectl config …
  helm repo add|update|list   helm search repo   helm list -A   helm status|history|get values
  helm upgrade [--install] … [-f valeurs.yaml] [--set k=v] [--reuse-values]   helm rollback
  curl [-sSfIk] https://billetterie.aurora-sport.fr/…   host <nom>
  Écrire un manifeste : cat > deploy.yaml <<'EOF' … EOF  ou  kubectl apply -f - <<'EOF' … EOF
Tab complète, ↑ ↓ parcourent l'historique.`,
};
// =====================================================================================  aiguillage
function cmd(S, argv, stdin, piped) {
  const [c, ...a] = argv;
  if (/^[A-Za-z_]\w*=/.test(c) && !a.length) return SH.export(S, [c]);
  if (c === 'docker' || c === 'podman') { if (S.host !== 'build01') return E(`bash: ${c}: command not found`, 127); return dockerCmd(S, c, a, stdin, piped); }
  if (c === 'trivy') { if (S.host !== 'build01') return E('bash: trivy: command not found', 127); return trivy(S, a); }
  if (c === 'kubectl' || c === 'k') { if (S.host !== 'bastion') return E(`bash: ${c}: command not found`, 127); return kubectl(S, a, stdin); }
  if (c === 'helm') { if (S.host !== 'bastion') return E('bash: helm: command not found', 127); return helm(S, a, stdin); }
  if (c === 'curl') return curl(S, a);
  if (c === 'wget') return curl(S, ['-s'].concat(a.filter(x => !/^-(q|O-|qO-)$/.test(x))));
  if (SH[c]) return SH[c](S, a, stdin, piped);
  if (c === 'ssh') return E(`ssh : ouvre plutôt l'onglet ${a[0] || 'de l\'hôte'} dans le gestionnaire de fenêtres (chaque hôte a son terminal).`, 255);
  return E(`bash: ${c}: command not found`, 127);
}

// =====================================================================================  docker / podman
const DOCK_VERSION = 'Docker version 29.1.3, build f52814d';
function shortId(id) { return id.slice(0, 12); }
function cmdLine(D, c) { const img = D.images.find(i => i.id === c.imageId); const v = (img && img.config.Entrypoint || []).concat(c.cmd.length ? c.cmd : (img && img.config.Cmd || [])); const s = v.join(' '); return '"' + (s.length > 20 ? s.slice(0, 19) + '…' : s) + '"'; }
function portsStr(c) { return (c.ports || []).map(p => `${p.ip === '0.0.0.0' ? '0.0.0.0' : p.ip}:${p.host}->${p.cont}/${p.proto}` + (p.ip === '0.0.0.0' ? `, [::]:${p.host}->${p.cont}/${p.proto}` : '')).join(', '); }
function statusStr(S, D, c) {
  if (c.state === 'running') { const h = CT.health(S.L, S.host, D, c); return 'Up ' + dAgo(S.L.clock - c.started) + (h ? ` (${h.status === 'starting' ? 'health: starting' : h.status})` : ''); }
  if (c.state === 'created') return 'Created';
  if (c.exitCode && ['always', 'unless-stopped'].includes(c.restart) && !c.stoppedByUser || /^on-failure/.test(c.restart) && c.exitCode && !c.stoppedByUser) return `Restarting (${c.exitCode}) ${dAgo(5)} ago`;
  return `Exited (${c.exitCode}) ${dAgo(S.L.clock - (c.finished || c.created))} ago`;
}
function findCtr(D, ref) { if (!ref) return null; return D.containers.find(c => c.name === ref || c.name === ref.replace(/^\//, '')) || (/^[0-9a-f]{3,64}$/.test(ref) ? D.containers.find(c => c.id.startsWith(ref)) : null) || null; }
function noCtr(D, ref) { return D.kind === 'podman' ? `Error: no container with name or ID "${ref}" found: no such container` : `Error response from daemon: No such container: ${ref}`; }
const RUN_VALS = ['--name', '-p', '--publish', '-e', '--env', '--env-file', '-v', '--volume', '--mount', '--network', '--net', '--restart', '-u', '--user', '-m', '--memory', '--cpus', '--health-cmd', '--health-interval', '--health-retries', '--health-timeout', '--health-start-period', '--entrypoint', '-w', '--workdir', '-l', '--label', '--cap-drop', '--cap-add', '--security-opt', '--tmpfs', '--pull', '--platform', '-h', '--hostname', '--network-alias', '--add-host', '--log-driver', '--log-opt', '--memory-reservation', '--pids-limit', '--ulimit', '--stop-timeout'];
const RUN_BOOL = ['d', 'detach', 'i', 'interactive', 't', 'tty', 'rm', 'P', 'publish-all', 'read-only', 'no-healthcheck', 'init', 'privileged', 'q', 'quiet', 'replace'];
function usage(D, sub, args) { const t = D.kind; return `${t}: '${t} ${sub}' requires at least 1 argument\n\nUsage:  ${t} ${sub} ${args}\n\nSee '${t} ${sub} --help' for more information`; }
function unknownFlag(D, sub, o, known) { const bad = Object.keys(o).filter(k => !['_', 'bad', 'dd'].includes(k) && !known.includes(k)); if (!bad.length) return null; return `unknown ${bad[0].length === 1 ? 'shorthand flag: \'' + bad[0] + '\' in -' + bad[0] : 'flag: --' + bad[0]}\n\nUsage:  ${D.kind} ${sub} [OPTIONS]\n\nRun '${D.kind} ${sub} --help' for more information`; }
function dockerCmd(S, bin, a, stdin, piped) {
  const L = S.L, D = bin === 'podman' ? L.podman : L.docker.build01;
  if (!a.length || a[0] === '--help' || a[0] === 'help') return R(`Usage:  ${bin} [OPTIONS] COMMAND\n\nA self-sufficient runtime for containers\n\nCommon Commands:\n  run         Create and run a new container from an image\n  exec        Execute a command in a running container\n  ps          List containers\n  build       Build an image from a Dockerfile\n  pull        Download an image from a registry\n  push        Upload an image to a registry\n  images      List images\n  login       Authenticate to a registry\n  version     Show the Docker version information\n  info        Display system-wide information\n\nManagement Commands:\n  compose*    Docker Compose\n  container   Manage containers\n  image       Manage images\n  network     Manage networks\n  system      Manage Docker\n  volume      Manage volumes`);
  if (a[0] === '--version' || a[0] === '-v') return R(bin === 'podman' ? 'podman version 5.4.2' : DOCK_VERSION);
  let [sub, ...r] = a;
  const MAP = { container: { ls: 'ps', list: 'ps', rm: 'rm', inspect: 'inspect', logs: 'logs', stop: 'stop', start: 'start', restart: 'restart', run: 'run', exec: 'exec', prune: 'cprune', stats: 'stats' }, image: { ls: 'images', list: 'images', rm: 'rmi', inspect: 'inspect', history: 'history', tag: 'tag', pull: 'pull', push: 'push', build: 'build', prune: 'iprune' }, buildx: { build: 'build' } };
  if (MAP[sub]) { const m = MAP[sub][r[0]]; if (!m) return E(`${bin}: unknown command: ${bin} ${sub} ${r[0] || ''}\n\nRun '${bin} ${sub} --help' for more information`); sub = m; r = r.slice(1); }
  if (sub === 'rmi' && r[0] === undefined) return E(usage(D, 'rmi', 'IMAGE [IMAGE...]'));
  const H = DOCKER[sub];
  if (!H) return E(bin === 'podman' ? `Error: unrecognized command \`podman ${sub}\`\nTry 'podman --help' for more information` : `docker: unknown command: docker ${sub}\n\nRun 'docker --help' for more information`);
  return H(S, D, r, stdin, bin);
}
const DOCKER = {};
DOCKER.version = (S, D) => D.kind === 'podman' ? R('Client:       Podman Engine\nVersion:      5.4.2\nAPI Version:  5.4.2\nGo Version:   go1.24.4\nBuilt:        Thu Jul 24 00:00:00 2025\nOS/Arch:      linux/amd64') : R(`Client: Docker Engine - Community
 Version:           29.1.3
 API version:       1.52
 Go version:        go1.25.5
 Git commit:        f52814d
 Built:             Fri Dec 12 14:49:06 2025
 OS/Arch:           linux/amd64
 Context:           default

Server: Docker Engine - Community
 Engine:
  Version:          29.1.3
  API version:      1.52 (minimum version 1.44)
  Go version:       go1.25.5
  OS/Arch:          linux/amd64
 containerd:
  Version:          v2.2.0
 runc:
  Version:          1.3.4
 docker-init:
  Version:          0.19.0`);
DOCKER.info = (S, D) => { const run = D.containers.filter(c => c.state === 'running').length; return R(D.kind === 'podman' ? `host:\n  arch: amd64\n  cgroupVersion: v2\n  distribution:\n    distribution: debian\n    version: "13"\n  security:\n    rootless: true\n    seccompEnabled: true\nstore:\n  containerStore:\n    number: ${D.containers.length}\n    running: ${run}\n  graphDriverName: overlay\n  imageStore:\n    number: ${D.images.length}\n  runRoot: /run/user/1000/containers` : `Client: Docker Engine - Community\n Version:    29.1.3\n Context:    default\n Debug Mode: false\n Plugins:\n  buildx: Docker Buildx (Docker Inc.)\n    Version:  v0.30.1\n  compose: Docker Compose (Docker Inc.)\n    Version:  v2.40.3\n\nServer:\n Containers: ${D.containers.length}\n  Running: ${run}\n  Paused: 0\n  Stopped: ${D.containers.length - run}\n Images: ${D.images.length}\n Server Version: 29.1.3\n Storage Driver: overlayfs\n  driver-type: io.containerd.snapshotter.v1\n Logging Driver: json-file\n Cgroup Driver: systemd\n Cgroup Version: 2\n Security Options:\n  apparmor\n  seccomp\n   Profile: builtin\n  cgroupns\n Kernel Version: 6.12.57+deb13-amd64\n Operating System: Debian GNU/Linux 13 (trixie)\n CPUs: 8\n Total Memory: 15.6GiB\n Name: build01\n Docker Root Dir: /var/lib/docker\n Live Restore Enabled: true`); };
DOCKER.ps = (S, D, a) => {
  const o = opts(a, ['--format', '-f', '--filter', '-n']);
  let list = D.containers.filter(c => o.a || o.all || c.state === 'running');
  for (const f of arr(o.f || o.filter)) { const [k, v] = String(f).split('='); list = list.filter(c => k === 'name' ? c.name.includes(v) : k === 'status' ? (v === 'running' ? c.state === 'running' : c.state === v) : k === 'label' ? c.labels && (v.includes('=') ? c.labels[v.split('=')[0]] === v.split('=')[1] : v in c.labels) : true); }
  list = list.slice().sort((x, y) => y.created - x.created);
  if (o.q || o.quiet) return R(list.map(c => shortId(c.id)).join('\n'));
  if (o.format) return R(gofmtAll(o.format, list.map(c => ctrView(S, D, c))));
  if (D.kind === 'podman') { // podman ps : colonnes séparées de deux espaces, COMMAND sans guillemets (CMD seul), ports IPv4 seuls
    const pcmd = c => { const img = D.images.find(i => i.id === c.imageId), t = (c.cmd.length ? c.cmd : (img && img.config.Cmd) || []).join(' '); return t.length > 20 ? t.slice(0, 17) + '...' : t; };
    return R(table([['CONTAINER ID', 'IMAGE', 'COMMAND', 'CREATED', 'STATUS', 'PORTS', 'NAMES']].concat(list.map(c => [shortId(c.id), podRepo(c.image), pcmd(c), dAgo(S.L.clock - c.created) + ' ago', statusStr(S, D, c), (c.ports || []).map(p => `${p.ip || '0.0.0.0'}:${p.host}->${p.cont}/${p.proto}`).join(', '), c.name])), 2));
  }
  const rows = [['CONTAINER ID', 'IMAGE', 'COMMAND', 'CREATED', 'STATUS', 'PORTS', 'NAMES']].concat(list.map(c => [shortId(c.id), c.image, cmdLine(D, c), dAgo(S.L.clock - c.created) + ' ago', statusStr(S, D, c), portsStr(c), c.name]));
  return R(table(rows, 3));
};
// Podman affiche les noms d'image complètement qualifiés (docker.io/library/…, localhost/… pour une image construite)
function podRepo(ref, built) { const first = ref.split('/')[0]; if (ref.includes('/') && (/[.:]/.test(first) || first === 'localhost')) return ref; return built ? 'localhost/' + ref : 'docker.io/' + (ref.includes('/') ? '' : 'library/') + ref; }
function ctrView(S, D, c) {
  const img = D.images.find(i => i.id === c.imageId), h = CT.health(S.L, S.host, D, c);
  return { ID: shortId(c.id), Id: c.id, Names: c.name, Name: '/' + c.name, Image: c.image, Status: statusStr(S, D, c), State: { Status: c.state, Running: c.state === 'running', ExitCode: c.exitCode, Health: h ? { Status: h.status, FailingStreak: h.streak || 0, Log: [{ ExitCode: h.code, Output: h.log }] } : undefined, StartedAt: new Date((c.started || c.created) * 1000).toISOString() },
    Ports: portsStr(c), Created: new Date(c.created * 1000).toISOString(), Command: cmdLine(D, c),
    Config: { User: c.user || (img && img.config.User) || '', Env: Object.entries(CT.envOf(img, c)).map(([k, v]) => k + '=' + v), Image: c.image, Cmd: c.cmd.length ? c.cmd : img && img.config.Cmd, Entrypoint: img && img.config.Entrypoint, WorkingDir: img && img.config.WorkingDir, Healthcheck: c.hc === null ? { Test: ['NONE'] } : (c.hc || (img && img.config.Healthcheck)) ? { Test: (c.hc || img.config.Healthcheck).test, Interval: (c.hc || img.config.Healthcheck).interval * 1e9 } : undefined, Labels: c.labels },
    HostConfig: { RestartPolicy: { Name: c.restart.split(':')[0], MaximumRetryCount: +(c.restart.split(':')[1] || 0) }, ReadonlyRootfs: c.readOnly, Memory: c.memory, NanoCpus: c.cpus * 1e9, PortBindings: Object.fromEntries((c.ports || []).map(p => [p.cont + '/' + p.proto, [{ HostIp: p.ip, HostPort: String(p.host) }]])), CapDrop: c.capDrop, SecurityOpt: c.secOpt },
    Mounts: (c.mounts || []).map(m => ({ Type: m.type === 'secret' ? 'bind' : m.type, Name: m.type === 'volume' ? m.src : undefined, Source: m.type === 'volume' ? '/var/lib/docker/volumes/' + m.src + '/_data' : m.type === 'secret' ? m.src : m.src, Destination: m.dst, RW: !m.ro })),
    NetworkSettings: { Networks: Object.fromEntries(Object.entries(c.nets || {}).map(([k, v]) => [k, { IPAddress: v.ip, Aliases: v.aliases || null }])) }, Networks: Object.keys(c.nets || {}).join(','), Size: '0B' };
}
// --format "table …" : en-têtes en capitales et colonnes alignées, comme la CLI Docker
const FMT_HEAD = { ID: 'CONTAINER ID', Names: 'NAMES', Image: 'IMAGE', Command: 'COMMAND', RunningFor: 'CREATED', CreatedSince: 'CREATED', CreatedAt: 'CREATED AT', Status: 'STATUS', State: 'STATE', Ports: 'PORTS', Repository: 'REPOSITORY', Tag: 'TAG', Size: 'SIZE', Networks: 'NETWORKS', Mounts: 'MOUNTS', Labels: 'LABELS' };
function gofmtAll(f, items, idHead) {
  if (!/^table\s/.test(String(f))) return items.map(v => gofmt(f, v)).join('\n');
  const body = String(f).replace(/^table\s+/, '');
  const head = body.replace(/\{\{\s*(?:json\s+)?\.(\w+)[^}]*\}\}/g, (m, k) => k === 'ID' && idHead ? idHead : FMT_HEAD[k] || k.toUpperCase());
  return table([head].concat(items.map(v => gofmt(body, v))).map(l => l.replace(/\\t/g, '\t').split('\t')), 3);
}
function gofmt(f, v) { // gabarits Go simples : {{.A.B}}, {{json .X}}, {{.X}}\t{{.Y}}, {{range .Mounts}}…{{end}}
  f = String(f).replace(/^table\s+/, '');
  const get = p => p === '.' ? v : p.replace(/^\./, '').split('.').reduce((o, k) => o == null ? undefined : o[k], v);
  return f.replace(/\{\{\s*range\s+(\.[\w.]+)\s*\}\}(.*?)\{\{\s*end\s*\}\}/g, (m, p, body) => (get(p) || []).map(x => gofmt(body, x)).join(''))
    .replace(/\{\{\s*json\s+([\w.]+)\s*\}\}/g, (m, p) => JSON.stringify(get(p) === undefined ? null : get(p)))
    .replace(/\{\{\s*(\.[\w.]*)\s*\}\}/g, (m, p) => { const x = get(p); return x === undefined ? '<no value>' : isObj(x) || Array.isArray(x) ? (Array.isArray(x) ? '[' + x.join(' ') + ']' : 'map[' + Object.entries(x).map(([k, y]) => k + ':' + (isObj(y) ? '{…}' : y)).join(' ') + ']') : String(x); })
    .replace(/\\t/g, '\t').replace(/\\n/g, '\n');
}
DOCKER.images = (S, D, a) => {
  const o = opts(a, ['--format', '-f', '--filter']);
  let list = D.images.slice().sort((x, y) => y.created - x.created);
  if (o._[0]) { const n = CT.normRef(o._[0]); list = list.filter(i => i.tags.some(t => t === n.key || (!o._[0].includes(':') && t.split(':').slice(0, -1).join(':') === n.repo))); }
  const rows = [];
  for (const i of list) { if (!i.tags.length) { if (o.a || !o._.length) rows.push(['<none>', '<none>', i]); continue; } i.tags.forEach(t => { const k = t.lastIndexOf(':'); rows.push([t.slice(0, k), t.slice(k + 1), i]); }); }
  if (o.q || o.quiet) return R([...new Set(rows.map(r => shortId(r[2].id)))].join('\n'));
  if (o.format) return R(gofmtAll(o.format, rows.map(([repo, tag, i]) => ({ Repository: repo, Tag: tag, ID: shortId(i.id), Size: dSize(i.size), CreatedSince: dAgo(S.L.clock - i.created) + ' ago' })), 'IMAGE ID'));
  if (D.kind === 'podman') return R(table([['REPOSITORY', 'TAG', 'IMAGE ID', 'CREATED', 'SIZE']].concat(rows.map(([repo, tag, i]) => [repo === '<none>' ? repo : podRepo(repo, i.built), tag, shortId(i.id), dAgo(S.L.clock - i.created) + ' ago', dSize(i.size).replace(/([\d.])([kMG]?B)$/, '$1 $2')])), 2));
  return R(table([['REPOSITORY', 'TAG', 'IMAGE ID', 'CREATED', 'SIZE']].concat(rows.map(([repo, tag, i]) => [repo, tag, shortId(i.id), dAgo(S.L.clock - i.created) + ' ago', dSize(i.size)])), 3));
};
DOCKER.history = (S, D, a) => {
  const o = opts(a, ['--format']); const img = CT.findImage(D, o._[0]);
  if (!img) return E(`Error response from daemon: No such image: ${o._[0]}`);
  const rows = [['IMAGE', 'CREATED', 'CREATED BY', 'SIZE', 'COMMENT']];
  img.layers.slice().reverse().forEach((l, i) => { const by = l.by.length > 45 ? l.by.slice(0, 44) + '…' : l.by; rows.push([i === 0 ? shortId(img.id) : '<missing>', dAgo(S.L.clock - (l.at || img.created)) + ' ago', by, dSize(l.size || 0), l.base ? '' : 'buildkit.dockerfile.v0']); });
  return R(table(rows, 3));
};
DOCKER.pull = (S, D, a) => {
  const o = opts(a, ['--platform']); const ref = o._[0]; if (!ref) return E(usage(D, 'pull', '[OPTIONS] NAME[:TAG|@DIGEST]'));
  if (D.kind === 'podman' && !CT.normRef(ref).remote && !/^docker\.io\//.test(ref)) return E(`Error: short-name "${ref}" did not resolve to an alias and no unqualified-search registries are defined in "/etc/containers/registries.conf"`, 125);
  const have = CT.findImage(D, ref);
  if (have && D.kind !== 'podman') { const n = CT.normRef(ref); return R(`${n.tag}: Pulling from ${n.remote ? n.repo : 'library/' + n.repo}\nDigest: sha256:${hex('digest' + (CT.baseInfo(ref) || { key: ref }).key, 64)}\nStatus: Image is up to date for ${n.remote ? n.repo + ':' + n.tag : n.key}\n${n.full}`); }
  const r = CT.pullInto(S.L, D, ref); if (r.err) return E(r.err, D.kind === 'podman' ? 125 : 1);
  ev(S, { t: 'pull', ref }); return R(r.out, 0, { dt: 8 });
};
function parsePort(p) { const pr = p.split('/'), parts = pr[0].split(':'); const proto = pr[1] || 'tcp'; if (parts.length === 1) return { cont: +parts[0], proto }; if (parts.length === 2) return { host: +parts[0], cont: +parts[1], proto }; return { ip: parts[0], host: +parts[1], cont: +parts[2], proto }; }
function parseMount(S, v, isMount) {
  if (isMount) { const kv = Object.fromEntries(v.split(',').map(x => { const k = x.indexOf('='); return k < 0 ? [x, 'true'] : [x.slice(0, k), x.slice(k + 1)]; })); const src = kv.source || kv.src, dst = kv.target || kv.destination || kv.dst; const type = kv.type || 'volume'; return { type, src: type === 'bind' ? FS.norm(src, S.cwd) : src, dst, ro: 'readonly' in kv || 'ro' in kv, strict: true }; }
  const p = v.split(':'); if (p.length === 1) return { type: 'volume', src: hex('anon' + v + S.L.clock, 64), dst: p[0], anon: true };
  const src = p[0], dst = p[1], ro = (p[2] || '').split(',').includes('ro');
  if (/^[./~]/.test(src)) return { type: 'bind', src: FS.norm(src, S.cwd), dst, ro };
  return { type: 'volume', src, dst, ro };
}
DOCKER.run = (S, D, a, stdin, bin) => {
  const o = opts(a, RUN_VALS, true);
  const bad = unknownFlag(D, 'run', o, RUN_BOOL.concat(RUN_VALS.map(x => x.replace(/^-+/, ''))));
  if (bad) return E(bad, 125);
  const ref = o._[0]; if (!ref) return E(usage(D, 'run', '[OPTIONS] IMAGE [COMMAND] [ARG...]'), 125);
  let pre = '';
  if (!CT.findImage(D, ref)) {
    if (D.kind === 'podman' && !CT.normRef(ref).remote && !/^docker\.io\//.test(ref)) return E(`Error: short-name "${ref}" did not resolve to an alias and no unqualified-search registries are defined in "/etc/containers/registries.conf"`, 125);
    if (o.pull === 'never') return E(`docker: Error response from daemon: No such image: ${ref}\n\nRun 'docker run --help' for more information`, 125);
    const r = CT.pullInto(S.L, D, ref);
    if (r.err) return E(D.kind === 'podman' ? r.err : `Unable to find image '${CT.normRef(ref).key}' locally\ndocker: ${r.err}\n\nRun 'docker run --help' for more information`, 125);
    pre = D.kind === 'podman' ? r.out.replace(/\n[0-9a-f]{64}$/, '') + '\n' : `Unable to find image '${CT.normRef(ref).key}' locally\n${r.out.replace(/\n[^\n]*$/, '')}\n`;
  }
  const env = [];
  for (const f of arr(o['env-file'])) { const t = FS.read(S.L, S.host, FS.norm(f, S.cwd)); if (t == null) return E(`docker: open ${f}: no such file or directory\n\nRun 'docker run --help' for more information`, 125); Object.entries(CT.parseEnvFile(t)).forEach(([k, v]) => env.push(k + '=' + v)); }
  for (const e of arr(o.e).concat(arr(o.env))) { if (String(e).includes('=')) env.push(e); else if (S.env[e] != null) env.push(e + '=' + S.env[e]); }
  const ports = arr(o.p).concat(arr(o.publish)).map(parsePort);
  if (ports.some(p => !p.cont)) return E(`docker: invalid containerPort: ${arr(o.p)[0]}\n\nRun 'docker run --help' for more information`, 125);
  const img = CT.findImage(D, ref);
  if (o.P || o['publish-all']) Object.keys(img.config.ExposedPorts || {}).forEach(k => ports.push({ cont: +k.split('/')[0], proto: k.split('/')[1] }));
  const mounts = arr(o.v).concat(arr(o.volume)).map(v => parseMount(S, v)).concat(arr(o.mount).map(v => parseMount(S, v, true)));
  const restart = o.restart || 'no';
  if (!/^(no|always|unless-stopped|on-failure(:\d+)?)$/.test(restart)) return E(`docker: invalid restart policy '${restart}'\n\nRun 'docker run --help' for more information`, 125);
  if ((o.rm) && restart !== 'no') return E('docker: Conflicting options: --restart and --rm\n\nRun \'docker run --help\' for more information', 125);
  let hc;
  if (o['no-healthcheck']) hc = null;
  else if (o['health-cmd']) hc = { test: ['CMD-SHELL', o['health-cmd']], interval: CT.parseDur(o['health-interval']) || 30, timeout: CT.parseDur(o['health-timeout']) || 30, retries: +(o['health-retries'] || 3), start: CT.parseDur(o['health-start-period']) || 0 };
  const memS = o.m || o.memory; const mem = memS ? (parseFloat(memS) * ({ k: 1 / 1024, m: 1, g: 1024 }[String(memS).slice(-1).toLowerCase()] || 1 / 1048576)) : 0;
  if (D.kind === 'podman' && o.replace) { const old = findCtr(D, o.name); if (old) D.containers = D.containers.filter(x => x !== old); }
  const spec = { name: o.name, image: ref, env, ports, mounts, restart, network: o.network || o.net, user: o.u || o.user, readOnly: o['read-only'], memory: mem, cpus: +(o.cpus || 0), tty: o.t || o.tty, rm: o.rm, cmd: o._.slice(1), hc, labels: Object.fromEntries(arr(o.l).concat(arr(o.label)).map(x => [String(x).split('=')[0], String(x).split('=').slice(1).join('=')])), capDrop: arr(o['cap-drop']), secOpt: arr(o['security-opt']) };
  const r = CT.runContainer(S.L, S.host, D, spec);
  if (r.err) { if (r.created) { r.created.state = 'created'; S.L.docker.build01 === D && D.containers.push(Object.assign(r.created, { nets: {} })); } return E(pre + r.err, 125); }
  const c = r.c;
  if (o.d || o.detach) return R(pre + c.id, 0, { dt: 3 });
  const logs = (c.logs || []).join('\n');
  if (c.state === 'exited') return R(pre + logs, c.exitCode);
  return R(pre + logs + (logs ? '\n' : '') + `[simulateur] conteneur « ${c.name} » lancé au premier plan : le terminal resterait attaché à ses journaux (Ctrl+C l'arrêterait). Ici il continue en arrière-plan ; préfère -d pour un service.`, 0, { dt: 3 });
};
function stopCtr(S, D, c) { c.state = 'exited'; c.exitCode = 0; c.finished = S.L.clock; c.stoppedByUser = true; }
DOCKER.stop = (S, D, a) => { const o = opts(a, ['-t', '--time', '-s', '--signal']); if (!o._.length) return E(usage(D, 'stop', '[OPTIONS] CONTAINER [CONTAINER...]')); const out = []; for (const n of o._) { const c = findCtr(D, n); if (!c) return E(out.concat([noCtr(D, n)]).join('\n')); if (c.state === 'running') stopCtr(S, D, c); out.push(n); } return R(out.join('\n'), 0, { dt: 10 }); };
DOCKER.kill = DOCKER.stop;
DOCKER.start = (S, D, a) => { const o = opts(a); const out = []; for (const n of o._) { const c = findCtr(D, n); if (!c) return E(noCtr(D, n)); if (c.state !== 'running') { c.stoppedByUser = false; CT.evalContainer(S.L, S.host, D, c); } out.push(n); } return R(out.join('\n')); };
DOCKER.restart = (S, D, a) => { const o = opts(a, ['-t']); const out = []; for (const n of o._) { const c = findCtr(D, n); if (!c) return E(noCtr(D, n)); c.stoppedByUser = false; CT.evalContainer(S.L, S.host, D, c); out.push(n); } return R(out.join('\n'), 0, { dt: 10 }); };
DOCKER.rm = (S, D, a) => {
  const o = opts(a); if (!o._.length) return E(usage(D, 'rm', '[OPTIONS] CONTAINER [CONTAINER...]'));
  const out = [], errs = [];
  for (const n of o._) {
    const c = findCtr(D, n); if (!c) { errs.push(noCtr(D, n)); continue; }
    if (c.state === 'running' && !(o.f || o.force)) { errs.push(D.kind === 'podman' ? `Error: cannot remove container ${c.id} as it is running - running or paused containers cannot be removed without force: container state improper` : `Error response from daemon: cannot remove container "/${c.name}": container is running: stop the container before removing or force remove`); continue; }
    D.containers = D.containers.filter(x => x !== c);
    if (o.v) (c.mounts || []).filter(m => m.anon).forEach(m => { D.volumes = D.volumes.filter(v => v.name !== m.src); });
    out.push(n); ev(S, { t: 'rm', name: c.name });
  }
  return errs.length ? E(out.concat(errs).join('\n')) : R(out.join('\n'));
};
DOCKER.cprune = (S, D, a) => { const dead = D.containers.filter(c => c.state !== 'running'); D.containers = D.containers.filter(c => c.state === 'running'); dead.forEach(c => ev(S, { t: 'rm', name: c.name })); return R(opts(a).f || opts(a).force ? 'Deleted Containers:\n' + dead.map(c => c.id).join('\n') + `\n\nTotal reclaimed space: ${dead.length ? '12.4kB' : '0B'}` : 'WARNING! This will remove all stopped containers.\nAre you sure you want to continue? [y/N] (relance avec -f : le terminal simulé ne lit pas de confirmation)'); };
DOCKER.rmi = (S, D, a) => {
  const o = opts(a); const out = [];
  for (const ref of o._) {
    const img = CT.findImage(D, ref); if (!img) return E(out.concat([`Error response from daemon: No such image: ${ref}`]).join('\n'));
    const users = D.containers.filter(c => c.imageId === img.id);
    if (users.length && !(o.f || o.force)) return E(out.concat([`Error response from daemon: conflict: unable to delete ${ref} (must be forced) - container ${shortId(users[0].id)} is using its referenced image ${shortId(img.id)}`]).join('\n'));
    const tag = img.tags.find(t => t === CT.normRef(ref).key);
    if (tag && img.tags.length > 1) { img.tags = img.tags.filter(t => t !== tag); out.push('Untagged: ' + tag); continue; }
    img.tags.forEach(t => out.push('Untagged: ' + t)); out.push('Deleted: sha256:' + img.id);
    D.images = D.images.filter(i => i !== img);
  }
  return R(out.join('\n'));
};
DOCKER.iprune = (S, D, a) => {
  const o = opts(a, ['--filter']); const all = o.a || o.all;
  if (!(o.f || o.force)) return R(`WARNING! This will remove all ${all ? 'images without at least one container associated to them' : 'dangling images'}.\nAre you sure you want to continue? [y/N] (relance avec -f : le terminal simulé ne lit pas de confirmation)`);
  const used = new Set(D.containers.map(c => c.imageId));
  const gone = D.images.filter(i => !used.has(i.id) && (all || !i.tags.length));
  D.images = D.images.filter(i => !gone.includes(i));
  const space = gone.reduce((x, i) => x + i.size, 0);
  return R((gone.length ? 'Deleted Images:\n' + gone.map(i => (i.tags.length ? i.tags.map(t => 'untagged: ' + t).join('\n') + '\n' : '') + 'deleted: sha256:' + i.id).join('\n') + '\n\n' : '') + 'Total reclaimed space: ' + dSize(space));
};
DOCKER.logs = (S, D, a) => {
  const o = opts(a, ['--tail', '-n', '--since']); const c = findCtr(D, o._[0]); if (!o._[0]) return E(usage(D, 'logs', '[OPTIONS] CONTAINER'));
  if (!c) return E(noCtr(D, o._[0]));
  let l = (c.logs || []).slice(); const n = o.tail || o.n; if (n && n !== 'all') l = l.slice(-(+n));
  ev(S, { t: 'logs', name: c.name });
  return R(l.join('\n') + (o.f || o.follow ? '\n[simulateur] -f suivrait le flux en continu ; Ctrl+C rendrait la main.' : ''));
};
DOCKER.inspect = (S, D, a) => {
  const o = opts(a, ['--format', '-f', '--type']); const out = [];
  for (const n of o._) {
    const c = o.type !== 'image' ? findCtr(D, n) : null; const img = !c ? CT.findImage(D, n) : null;
    const net = !c && !img ? D.networks.find(x => x.name === n) : null; const vol = !c && !img && !net ? D.volumes.find(v => v.name === n) : null;
    if (!c && !img && !net && !vol) return E(`[]\nError: No such object: ${n}`);
    let v;
    if (c) { v = ctrView(S, D, c); ev(S, { t: 'inspect', name: c.name }); }
    else if (img) { v = { Id: 'sha256:' + img.id, RepoTags: img.tags, Created: new Date(img.created * 1000).toISOString(), Size: Math.round(img.size * 1e6), Os: 'linux', Architecture: 'amd64', Config: { User: img.config.User, Env: img.config.Env, Cmd: img.config.Cmd, Entrypoint: img.config.Entrypoint, WorkingDir: img.config.WorkingDir, ExposedPorts: img.config.ExposedPorts, Healthcheck: img.config.Healthcheck ? { Test: img.config.Healthcheck.test, Interval: img.config.Healthcheck.interval * 1e9, Timeout: img.config.Healthcheck.timeout * 1e9, StartPeriod: (img.config.Healthcheck.start || 0) * 1e9, Retries: img.config.Healthcheck.retries } : null, Labels: img.config.Labels }, RootFS: { Type: 'layers', Layers: img.layers.filter(l => !l.empty).map(l => 'sha256:' + hex(l.by + img.id, 64)) } }; ev(S, { t: 'inspect-image', id: img.id }); }
    else if (net) v = { Name: net.name, Id: net.id, Driver: net.driver, Internal: !!net.internal, IPAM: { Config: net.subnet ? [{ Subnet: net.subnet, Gateway: net.gw }] : [] }, Containers: Object.fromEntries(D.containers.filter(c2 => c2.nets && c2.nets[net.name]).map(c2 => [c2.id, { Name: c2.name, IPv4Address: c2.nets[net.name].ip + '/16' }])), Labels: net.labels || {} };
    else v = { Name: vol.name, Driver: 'local', Mountpoint: '/var/lib/docker/volumes/' + vol.name + '/_data', Labels: vol.labels || {}, Scope: 'local', CreatedAt: new Date(vol.created * 1000).toISOString() };
    out.push(o.format || o.f ? gofmt(o.format || o.f, v) : v);
  }
  return R(o.format || o.f ? out.join('\n') : JSON.stringify(out, null, 4));
};
DOCKER.exec = (S, D, a) => {
  const o = opts(a, ['-e', '--env', '-u', '--user', '-w', '--workdir'], true);
  const c = findCtr(D, o._[0]); if (!o._[0] || o._.length < 2) return E(usage(D, 'exec', '[OPTIONS] CONTAINER COMMAND [ARG...]'));
  if (!c) return E(noCtr(D, o._[0]));
  if (c.state !== 'running') return E(D.kind === 'podman' ? `Error: can only create exec sessions on running containers: container state improper` : `Error response from daemon: container ${c.id} is not running`, 1);
  ev(S, { t: 'exec', name: c.name, cmd: o._.slice(1).join(' ') });
  return inCtr(S, D, c, o._.slice(1), !!(o.i && o.t || o.it));
};
function inCtr(S, D, c, argv, tty) {
  const img = D.images.find(i => i.id === c.imageId), env = CT.envOf(img, c);
  let w = argv.join(' ');
  if (/^(sh|bash|\/bin\/sh|\/bin\/bash|ash)$/.test(w)) return img.sh || w === 'bash' && /debian/.test(img.os) ? R(`[simulateur] shell interactif non pris en charge : passe la commande directement, par ex. docker exec ${c.name} cat /etc/os-release`) : E(`OCI runtime exec failed: exec failed: unable to start container process: exec: "${argv[0]}": executable file not found in $PATH: unknown`, 127);
  const m = w.match(/^(?:sh|bash|\/bin\/sh) -c ["']?(.*?)["']?$/); if (m) { if (!img.sh) return E('OCI runtime exec failed: exec failed: unable to start container process: exec: "sh": executable file not found in $PATH: unknown', 127); w = m[1]; argv = w.split(/\s+/); }
  const cmd0 = argv[0];
  if (cmd0 === 'env' || cmd0 === 'printenv') return R(argv[1] ? (env[argv[1]] || '') : Object.entries(Object.assign({ HOSTNAME: c.id.slice(0, 12), HOME: '/root' }, env)).map(([k, v]) => k + '=' + v).join('\n'));
  if (cmd0 === 'id') { const u = CT.uidOf(c.user || img.config.User); return R(`uid=${u}(${u === 0 ? 'root' : (c.user || img.config.User).replace(/^\d+$/, 'u' + u)}) gid=${u}(${u === 0 ? 'root' : 'node'}) groups=${u}`); }
  if (cmd0 === 'whoami') return R(CT.uidOf(c.user || img.config.User) === 0 ? 'root' : (c.user || img.config.User));
  if (cmd0 === 'hostname') return R(c.id.slice(0, 12));
  if (cmd0 === 'cat') { const t = CT.containerFile(S.L, S.host, c, argv[1]); return t == null ? E(`cat: can't open '${argv[1]}': No such file or directory`, 1) : R(t.replace(/\n$/, '')); }
  if (cmd0 === 'ls') { const p = argv.filter(x => !x.startsWith('-'))[1] || img.config.WorkingDir || '/'; const mnt = (c.mounts || []).find(x => p === x.dst || p.startsWith(x.dst + '/')); if (mnt && mnt.type === 'bind') return R(FS.list(S.L, S.host, mnt.src + p.slice(mnt.dst.length)).join('  ')); if (p === '/app' || p === img.config.WorkingDir) return R(img.content.files.join('  ')); return R('bin  dev  etc  home  lib  media  mnt  opt  proc  root  run  sbin  srv  sys  tmp  usr  var'); }
  if (cmd0 === 'getent' || cmd0 === 'nslookup') { const h = argv[argv.length - 1]; const peer = D.containers.find(x => x.state === 'running' && (x.name === h || (x.aliases || []).includes(h)) && Object.keys(x.nets || {}).some(n => c.nets && c.nets[n] && n !== 'bridge')); if (peer) { const n = Object.keys(peer.nets).find(k => c.nets[k]); return R(cmd0 === 'getent' ? `${peer.nets[n].ip}       ${h}` : `Server:\t\t127.0.0.11\nAddress:\t127.0.0.11:53\n\nNon-authoritative answer:\nName:\t${h}\nAddress: ${peer.nets[n].ip}`); } if (h === 'pg-recette.aurora.local') return R(cmd0 === 'getent' ? `10.20.0.71      ${h}` : `Name:\t${h}\nAddress: 10.20.0.71`); return cmd0 === 'getent' ? R('', 2) : E(`** server can't find ${h}: NXDOMAIN`, 1); }
  if (cmd0 === 'wget' || cmd0 === 'curl') {
    const url = argv.find(x => /^https?:\/\//.test(x)); if (!url) return E(cmd0 + ': missing URL', 1);
    if (!img.content.tools.includes(cmd0) && !(cmd0 === 'wget' && img.sh && /alpine|busybox/.test(img.os))) return E(`OCI runtime exec failed: exec failed: unable to start container process: exec: "${cmd0}": executable file not found in $PATH: unknown`, 127);
    const u = url.match(/^https?:\/\/([^/:]+)(?::(\d+))?(\/\S*)?/); const h = u[1], port = +(u[2] || 80), path = u[3] || '/';
    let r;
    if (['localhost', '127.0.0.1'].includes(h)) r = CT.httpIn(S.L, S.host, D, c, img, port, path);
    else { const peer = D.containers.find(x => x.state === 'running' && (x.name === h || (x.aliases || []).includes(h)) && Object.keys(x.nets || {}).some(n => c.nets && c.nets[n] && n !== 'bridge')); r = peer ? CT.httpIn(S.L, S.host, D, peer, null, port, path) : { code: -1 }; }
    if (r.code === -1) return E(cmd0 === 'wget' ? `wget: bad address '${h}'` : `curl: (6) Could not resolve host: ${h}`, cmd0 === 'wget' ? 1 : 6);
    if (!r.code) return E(cmd0 === 'wget' ? `wget: can't connect to remote host: Connection refused` : `curl: (7) Failed to connect to ${h} port ${port} after 0 ms: Couldn't connect to server`, cmd0 === 'wget' ? 4 : 7);
    if (r.code >= 400 && cmd0 === 'wget') return E(`wget: server returned error: HTTP/1.1 ${r.code} ${r.code === 404 ? 'Not Found' : 'Service Unavailable'}`, 8);
    return R(r.body);
  }
  if (cmd0 === 'pg_isready') return img.app === 'postgres' ? R('/var/run/postgresql:5432 - accepting connections') : E(`OCI runtime exec failed: exec failed: unable to start container process: exec: "pg_isready": executable file not found in $PATH: unknown`, 127);
  if (cmd0 === 'psql') { if (img.app !== 'postgres') return E('OCI runtime exec failed: exec failed: unable to start container process: exec: "psql": executable file not found in $PATH: unknown', 127); const q = (w.match(/-c\s+["'](.*)["']/) || [])[1] || ''; return R(/select\s+1/i.test(q) ? ' ?column? \n----------\n        1\n(1 row)' : /\\l|datname/.test(q) ? '   Name     |  Owner  \n------------+---------\n billetterie | billetterie\n postgres    | postgres\n(2 rows)' : 'psql (17.7)\nType "help" for help.\n\n[simulateur] session psql interactive non prise en charge : utilise psql -U billetterie -c "select 1"'); }
  if (cmd0 === 'ps') return R('PID   USER     TIME  COMMAND\n    1 ' + (CT.uidOf(c.user || img.config.User) === 0 ? 'root    ' : (c.user || img.config.User || 'node').padEnd(8)) + ' 0:01 ' + (img.app === 'nginx' ? 'nginx: master process nginx -g daemon off;' : img.app === 'postgres' ? 'postgres' : img.app === 'billetterie' ? 'node dist/server.js' : argv.join(' ')));
  if (cmd0 === 'touch' || cmd0 === 'mkdir') { const p = argv[argv.length - 1]; if (c.readOnly && !(c.mounts || []).some(x => p.startsWith(x.dst + '/') && !x.ro)) return E(`${cmd0}: ${p}: Read-only file system`, 1); return R(''); }
  if (cmd0 === 'node' && argv[1] === '--version') return R('v24.12.0');
  return E(`OCI runtime exec failed: exec failed: unable to start container process: exec: "${cmd0}": executable file not found in $PATH: unknown`, 127);
}
DOCKER.build = (S, D, a) => {
  const o = opts(a, ['-t', '--tag', '-f', '--file', '--build-arg', '--target', '--platform', '--progress', '--secret', '--cache-from']);
  if (D.kind === 'podman') return E('[simulateur] les builds de ce cours se font avec docker build sur build01', 125);
  const ctxArg = o._[0]; if (!ctxArg) return E(`ERROR: docker: 'docker buildx build' requires 1 argument\n\nUsage:  docker buildx build [OPTIONS] PATH | URL | -\n\nRun 'docker buildx build --help' for more information`);
  const tags = arr(o.t).concat(arr(o.tag));
  for (const t of tags) if (!/^[a-z0-9]([a-z0-9._\/:-]*)$/.test(t) || /:.*:.*:/.test(t)) return E(`ERROR: failed to build: invalid tag "${t}": invalid reference format${/[A-Z]/.test(t) ? ': repository name must be lowercase' : ''}`);
  const ctx = FS.norm(ctxArg, S.cwd), file = o.f || o.file ? FS.norm(o.f || o.file, S.cwd) : null;
  const r = CT.dockerBuild(S.L, S.host, { ctx, ctxArg, tags, file });
  if (r.err) return E(r.err, 1, { dt: 20 });
  return R(r.out, 0, { dt: 40 });
};
DOCKER.tag = (S, D, a) => {
  const [src, dst] = a; if (!dst) return E(`docker: 'docker tag' requires 2 arguments\n\nUsage:  docker tag SOURCE_IMAGE[:TAG] TARGET_IMAGE[:TAG]\n\nSee 'docker tag --help' for more information`);
  const img = CT.findImage(D, src); if (!img) return E(`Error response from daemon: No such image: ${src}`);
  if (/[A-Z]/.test(dst)) return E(`Error parsing reference: "${dst}" is not a valid repository/tag: invalid reference format: repository name must be lowercase`);
  const k = CT.normRef(dst).key; D.images.forEach(i => { i.tags = i.tags.filter(t => t !== k); }); img.tags.push(k);
  return R('');
};
DOCKER.login = (S, D, a, stdin) => {
  const o = opts(a, ['-u', '--username', '-p', '--password']); const reg = o._[0] || 'docker.io';
  const user = o.u || o.username; let pwd = o.p || o.password; let warn = '';
  if (pwd && !o['password-stdin']) warn = 'WARNING! Using --password via the CLI is insecure. Use --password-stdin.\n';
  if (o['password-stdin']) { pwd = String(stdin || '').replace(/\n$/, ''); if (!user) return E('Error: Must provide --username with --password-stdin'); }
  if (!user || pwd == null) return E('Error: Cannot perform an interactive login from a non TTY device');
  if (reg !== 'registry.aurora.local') return E(warn + `Error response from daemon: Get "https://${reg === 'docker.io' ? 'registry-1.docker.io' : reg}/v2/": unauthorized: incorrect username or password`);
  if (user !== 'robot$aurora+ci' || pwd !== 'hQ7v2LpZ9sWc4mXe1RtYb8NuKf3Ga6Jd') { ev(S, { t: 'login-fail', user }); return E(warn + `Error response from daemon: Get "https://registry.aurora.local/v2/": unauthorized: authentication required`); }
  D.auth[reg] = { user, stdin: !!o['password-stdin'] };
  FS.write(S.L, S.host, HOME + '/.docker/config.json', JSON.stringify({ auths: { [reg]: { auth: b64e(user + ':' + pwd) } } }, null, '\t') + '\n');
  ev(S, { t: 'login', reg, stdin: !!o['password-stdin'] });
  return R(warn + `\nWARNING! Your credentials are stored unencrypted in '${HOME}/.docker/config.json'.\nConfigure a credential helper to remove this warning. See\nhttps://docs.docker.com/go/credential-store/\n\nLogin Succeeded`);
};
DOCKER.logout = (S, D, a) => { const reg = a[0] || 'docker.io'; delete D.auth[reg]; return R(`Removing login credentials for ${reg}`); };
DOCKER.push = (S, D, a) => {
  const ref = opts(a)._[0]; if (!ref) return E(usage(D, 'push', '[OPTIONS] NAME[:TAG]'));
  const n = CT.normRef(ref), img = CT.findImage(D, ref);
  if (!img) return E(`An image does not exist locally with the tag: ${n.remote ? n.repo : n.key.split(':')[0]}`);
  if (!n.remote) return E(`The push refers to repository [${n.full.replace(/:[^:]+$/, '')}]\n${shortId(hex(img.id + 'l', 64))}: Preparing\ndenied: requested access to the resource is denied`);
  const reg = n.repo.split('/')[0];
  const ids = img.layers.filter(l => !l.empty).map(l => shortId(hex(l.by + img.id, 64))).reverse();
  if (!D.auth[reg]) return E(`The push refers to repository [${n.repo}]\n${ids.map(x => x + ': Preparing').join('\n')}\nunauthorized: unauthorized to access repository: ${n.repo.split('/').slice(1).join('/')}, action: push: unauthorized to access repository: ${n.repo.split('/').slice(1).join('/')}, action: push`);
  const repo = S.L.registry[n.repo] = S.L.registry[n.repo] || {};
  const digest = hex('digest' + img.id, 64);
  repo[n.tag] = { digest, size: img.size, created: S.L.clock, app: img.appVersion, img: clone(img) };
  ev(S, { t: 'push', ref: n.key, id: img.id, digest });
  return R(`The push refers to repository [${n.repo}]\n${ids.map(x => x + ': Pushed').join('\n')}\n${n.tag}: digest: sha256:${digest} size: ${1500 + ids.length * 210}`, 0, { dt: 12 });
};
DOCKER.network = (S, D, a) => {
  const [sub, ...r] = a; const o = opts(r, ['-d', '--driver', '--subnet', '--label']);
  if (sub === 'ls' || sub === 'list') return R(table([['NETWORK ID', 'NAME', 'DRIVER', 'SCOPE']].concat(D.networks.map(n => [shortId(n.id), n.name, n.driver, 'local'])), 3));
  if (sub === 'create') { const name = o._[0]; if (!name) return E(usage(D, 'network create', '[OPTIONS] NETWORK')); if (D.networks.some(n => n.name === name)) return E(`Error response from daemon: network with name ${name} already exists`); const net = CT.newNetwork(D, name, { driver: o.d || o.driver, internal: o.internal, subnet: o.subnet, at: S.L.clock }); return R(net.id); }
  if (sub === 'rm') { const out = []; for (const n of o._) { const net = D.networks.find(x => x.name === n); if (!net) return E(`Error response from daemon: network ${n} not found`); if (net.builtin) return E(`Error response from daemon: ${n} is a pre-defined network and cannot be removed`); if (D.containers.some(c => c.nets && c.nets[n] && c.state === 'running')) return E(`Error response from daemon: error while removing network: network ${n} id ${net.id} has active endpoints`); D.networks = D.networks.filter(x => x !== net); out.push(n); } return R(out.join('\n')); }
  if (sub === 'inspect') return DOCKER.inspect(S, D, r);
  if (sub === 'connect' || sub === 'disconnect') { const [nn, cn] = o._; const c = findCtr(D, cn); if (!c) return E(noCtr(D, cn)); if (!D.networks.some(x => x.name === nn)) return E(`Error response from daemon: network ${nn} not found`); if (sub === 'connect') CT.connect(D, c, nn, [c.name]); else delete c.nets[nn]; return R(''); }
  if (sub === 'prune') { const used = new Set(D.containers.flatMap(c => Object.keys(c.nets || {}))); const gone = D.networks.filter(n => !n.builtin && !used.has(n.name)); D.networks = D.networks.filter(n => !gone.includes(n)); return R(gone.length ? 'Deleted Networks:\n' + gone.map(n => n.name).join('\n') : ''); }
  return E(`Usage:  ${D.kind} network COMMAND\n\nManage networks\n\nCommands:\n  connect     Connect a container to a network\n  create      Create a network\n  disconnect  Disconnect a container from a network\n  inspect     Display detailed information on one or more networks\n  ls          List networks\n  prune       Remove all unused networks\n  rm          Remove one or more networks`);
};
DOCKER.volume = (S, D, a) => {
  const [sub, ...r] = a; const o = opts(r, ['--label', '-d', '--driver']);
  if (sub === 'ls' || sub === 'list') return R(table([['DRIVER', 'VOLUME NAME']].concat(D.volumes.map(v => ['local', v.name])), 4));
  if (sub === 'create') { const name = o._[0] || hex('vol' + S.L.clock, 64); if (!D.volumes.some(v => v.name === name)) D.volumes.push({ name, driver: 'local', created: S.L.clock, labels: {} }); return R(name); }
  if (sub === 'rm') { const out = []; for (const n of o._) { const v = D.volumes.find(x => x.name === n); if (!v) return E(`Error response from daemon: get ${n}: no such volume`); const u = D.containers.find(c => (c.mounts || []).some(m => m.type === 'volume' && m.src === n)); if (u && !(o.f || o.force)) return E(`Error response from daemon: remove ${n}: volume is in use - [${u.id}]`); D.volumes = D.volumes.filter(x => x !== v); out.push(n); } return R(out.join('\n')); }
  if (sub === 'inspect') return DOCKER.inspect(S, D, r);
  if (sub === 'prune') { if (!(o.f || o.force)) return R('WARNING! This will remove anonymous local volumes not used by at least one container.\nAre you sure you want to continue? [y/N] (relance avec -f)'); const used = new Set(D.containers.flatMap(c => (c.mounts || []).filter(m => m.type === 'volume').map(m => m.src))); const gone = D.volumes.filter(v => !used.has(v.name) && (o.a || o.all || v.anon)); D.volumes = D.volumes.filter(v => !gone.includes(v)); return R((gone.length ? 'Deleted Volumes:\n' + gone.map(v => v.name).join('\n') + '\n\n' : '') + 'Total reclaimed space: ' + (gone.length ? '47.2MB' : '0B')); }
  return E(`Usage:  ${D.kind} volume COMMAND\n\nManage volumes\n\nCommands:\n  create      Create a volume\n  inspect     Display detailed information on one or more volumes\n  ls          List volumes\n  prune       Remove unused local volumes\n  rm          Remove one or more volumes`);
};
DOCKER.system = (S, D, a) => {
  const [sub, ...r] = a; const o = opts(r);
  if (sub === 'df') {
    const used = new Set(D.containers.map(c => c.imageId)); const tot = D.images.reduce((x, i) => x + i.size, 0), rec = D.images.filter(i => !used.has(i.id)).reduce((x, i) => x + i.size, 0);
    const vol = D.volumes.length, cache = D.cache.length * 31;
    return R(table([['TYPE', 'TOTAL', 'ACTIVE', 'SIZE', 'RECLAIMABLE'], ['Images', D.images.length, used.size, dSize(tot), dSize(rec) + ` (${tot ? Math.round(rec / tot * 100) : 0}%)`], ['Containers', D.containers.length, D.containers.filter(c => c.state === 'running').length, '24.6kB', '8.2kB (33%)'], ['Local Volumes', vol, vol, vol ? '47.2MB' : '0B', '0B (0%)'], ['Build Cache', D.cache.length, 0, dSize(cache), dSize(cache)]], 4));
  }
  if (sub === 'prune') { if (!(o.f || o.force)) return R(`WARNING! This will remove:\n  - all stopped containers\n  - all networks not used by at least one container\n  - all ${o.a || o.all ? 'images without at least one container associated to them' : 'dangling images'}\n  - unused build cache\n\nAre you sure you want to continue? [y/N] (relance avec -f)`); DOCKER.cprune(S, D, ['-f']); DOCKER.network(S, D, ['prune']); const r2 = DOCKER.iprune(S, D, ['-f'].concat(o.a || o.all ? ['-a'] : [])); const c = D.cache.length * 31; D.cache = []; return R(`Deleted build cache objects: ${Math.round(c / 31)}\n\n` + r2.out.replace(/Total reclaimed space: (.*)$/, 'Total reclaimed space: $1 (+ ' + dSize(c) + ' de cache)')); }
  if (sub === 'info') return DOCKER.info(S, D);
  return E(`Usage:  docker system COMMAND\n\nCommands:\n  df          Show docker disk usage\n  info        Display system-wide information\n  prune       Remove unused data`);
};
DOCKER.stats = (S, D, a) => {
  const run = D.containers.filter(c => c.state === 'running');
  const rows = [['CONTAINER ID', 'NAME', 'CPU %', 'MEM USAGE / LIMIT', 'MEM %', 'NET I/O', 'BLOCK I/O', 'PIDS']];
  run.forEach(c => { const img = D.images.find(i => i.id === c.imageId); const mem = img.app === 'postgres' ? 38.2 : img.app === 'billetterie' ? 71.4 : 4.6; const lim = c.memory ? c.memory : 15974; rows.push([shortId(c.id), c.name, (img.app === 'billetterie' ? 1.84 : 0.02).toFixed(2) + '%', `${mem}MiB / ${c.memory ? c.memory + 'MiB' : '15.6GiB'}`, (mem / lim * 100).toFixed(2) + '%', '12.3kB / 4.1kB', '0B / 8.19kB', img.app === 'postgres' ? '6' : img.app === 'billetterie' ? '11' : '9']); });
  return R(table(rows, 3) + (a.includes('--no-stream') ? '' : '\n[simulateur] sans --no-stream, l\'affichage se rafraîchirait en continu.'));
};
// ---------------------------------------------------------------------------------- docker compose
DOCKER.compose = (S, D, a) => {
  if (D.kind === 'podman') return E('Error: looking up compose provider failed\n7 errors occurred:\n\t* exec: "docker-compose": executable file not found in $PATH\n\t* exec: "podman-compose": executable file not found in $PATH', 125);
  const g = opts(a, ['-f', '--file', '-p', '--project-name'], true);
  const [sub, ...r] = g._;
  if (!sub || sub === 'version') return sub ? R('Docker Compose version v2.40.3') : E('Usage:  docker compose [OPTIONS] COMMAND');
  const M = CT.composeLoad(S.L, S.host, S.cwd, g.f || g.file);
  const warn = M.warn && M.warn.length ? M.warn.join('\n') + '\n' : '';
  if (M.err && sub !== 'ls') return E(warn + M.err, 1);
  const P = g.p || g['project-name'] || M.proj;
  if (g.p || g['project-name']) M.proj = P;
  const mine = () => D.containers.filter(c => c.compose && c.compose.project === P);
  const o = opts(r, ['--tail', '-t', '--timeout', '--format']);
  if (sub === 'config') { ev(S, { t: 'compose-config', proj: P }); if (o.services) return R(warn + Object.keys(M.svcs).join('\n')); const raw = clone(M.raw); delete raw.version; raw.name = P; return R(warn + CT.yaml.dump(raw).replace(/\n$/, '')); }
  if (sub === 'up') {
    const res = CT.composeUp(S.L, S.host, M, o._);
    const lines = res.lines.map(([ic, obj, st, t]) => ` ${ic} ${obj.padEnd(34)} ${st.padEnd(9)} ${t}`.trimEnd());
    const head = `[+] Running ${res.lines.filter(l => l[0] === '✔').length}/${res.lines.length}`;
    if (res.err) return E(warn + head + '\n' + lines.join('\n') + '\n' + res.err, 1, { dt: 30 });
    let tail = '';
    if (!(o.d || o.detach)) tail = '\nAttaching to ' + mine().map(c => c.name).join(', ') + '\n' + mine().flatMap(c => (c.logs || []).slice(-2).map(l => c.compose.service.padEnd(5) + ' | ' + l)).join('\n') + '\n[simulateur] sans -d, compose resterait attaché aux journaux ; ici la pile continue en arrière-plan.';
    return R(warn + head + '\n' + lines.join('\n') + tail, 0, { dt: 25 });
  }
  if (sub === 'down') { const lines = CT.composeDown(S.L, S.host, P, o.v || o.volumes); ev(S, { t: 'compose-down', proj: P, v: !!(o.v || o.volumes) }); return R(warn + `[+] Running ${lines.length}/${lines.length}\n` + lines.map(([ic, obj, st, t]) => ` ${ic} ${obj.padEnd(34)} ${st.padEnd(9)} ${t}`).join('\n'), 0, { dt: 8 }); }
  if (sub === 'ps') {
    const list = mine().filter(c => o.a || o.all || c.state === 'running');
    return R(warn + table([['NAME', 'IMAGE', 'COMMAND', 'SERVICE', 'CREATED', 'STATUS', 'PORTS']].concat(list.map(c => [c.name, c.image, cmdLine(D, c), c.compose.service, dAgo(S.L.clock - c.created) + ' ago', statusStr(S, D, c), portsStr(c)])), 3));
  }
  if (sub === 'logs') { const list = mine().filter(c => !o._.length || o._.includes(c.compose.service)); const n = o.tail; return R(list.flatMap(c => { let l = c.logs || []; if (n && n !== 'all') l = l.slice(-(+n)); return l.map(x => c.name.padEnd(20) + ' | ' + x); }).join('\n')); }
  if (sub === 'exec') { const svc = o._[0]; const c = mine().find(x => x.compose.service === svc); if (!c) return E(`service "${svc}" is not running`); return inCtr(S, D, c, o._.slice(1)); }
  if (sub === 'stop' || sub === 'restart' || sub === 'start') { const list = mine().filter(c => !o._.length || o._.includes(c.compose.service)); list.forEach(c => { if (sub === 'stop') stopCtr(S, D, c); else { c.stoppedByUser = false; CT.evalContainer(S.L, S.host, D, c); } }); return R(`[+] ${sub === 'stop' ? 'Stopping' : sub === 'start' ? 'Starting' : 'Restarting'} ${list.length}/${list.length}\n` + list.map(c => ` ✔ Container ${c.name}  ${sub === 'stop' ? 'Stopped' : 'Started'}`).join('\n')); }
  if (sub === 'pull') { const out = []; for (const s of Object.values(M.svcs)) if (s.image) { const r2 = CT.pullInto(S.L, D, s.image); out.push(` ✔ ${s.name} ${r2.err ? 'Error' : 'Pulled'}`); } return R('[+] Pulling ' + out.length + '/' + out.length + '\n' + out.join('\n')); }
  if (sub === 'ls') { const ps = [...new Set(D.containers.filter(c => c.compose).map(c => c.compose.project))]; return R(table([['NAME', 'STATUS', 'CONFIG FILES']].concat(ps.map(p => { const cs = D.containers.filter(c => c.compose && c.compose.project === p); return [p, `running(${cs.filter(c => c.state === 'running').length})`, cs[0].compose.file]; })), 3)); }
  return E(`unknown docker command: "compose ${sub}"`);
};

// =====================================================================================  trivy
function boxTable(head, rows) {
  const w = head.map((h, i) => Math.max(h.length, ...rows.map(r => String(r[i]).length)));
  const line = (l, m, r) => l + w.map(x => '─'.repeat(x + 2)).join(m) + r;
  const row = r => '│' + r.map((c, i) => ' ' + String(c).padEnd(w[i]) + ' ').join('│') + '│';
  return [line('┌', '┬', '┐'), row(head), line('├', '┼', '┤')].concat(rows.map(row)).concat([line('└', '┴', '┘')]).join('\n');
}
function trivy(S, a) {
  const [sub, ...r] = a;
  if (!sub || sub === '--version' || sub === 'version') return R('Version: 0.68.1\nVulnerability DB:\n  Version: 2\n  UpdatedAt: 2026-12-16 00:41:07 UTC');
  if (sub !== 'image' && sub !== 'i') return E(`Error: unknown command "${sub}" for "trivy"\nRun 'trivy --help' for usage.`);
  const o = opts(r, ['--severity', '-s', '--exit-code', '--format', '-f', '--scanners', '--output', '-o', '--timeout']);
  const ref = o._[0]; if (!ref) return E('FATAL\tFatal error\trun error: image scan error: scan error: unable to initialize a scan service: unable to initialize an image scan service: unable to find the specified image ""', 1);
  const D = S.L.docker.build01;
  let img = CT.findImage(D, ref);
  if (!img) { const rl = CT.remoteLookup(S.L, ref); if (rl.err) return E(`2026-12-16T08:31:02Z\tFATAL\tFatal error\trun error: image scan error: scan error: unable to initialize a scan service: unable to initialize an image scan service: unable to find the specified image "${ref}" in ["docker" "containerd" "podman" "remote"]: 4 errors occurred:\n\t* docker error: unable to inspect the image (${ref}): Error response from daemon: No such image: ${ref}\n\t* remote error: GET https://${CT.normRef(ref).remote ? CT.normRef(ref).repo.split('/')[0] : 'index.docker.io'}/v2/: UNAUTHORIZED`, 1); img = rl.img; }
  const sev = String(o.severity || o.s || 'UNKNOWN,LOW,MEDIUM,HIGH,CRITICAL').toUpperCase().split(',');
  const sc = CT.scan(img); const unfixed = !!o['ignore-unfixed'];
  const keep = v => sev.includes(v[2]) && !(unfixed && v[3] !== 'fixed');
  const osRows = sc.os.filter(keep), npmRows = sc.npm.filter(keep);
  const low = sev.includes('LOW') && !unfixed ? sc.low : 0, med = sev.includes('MEDIUM') && !unfixed ? sc.med : 0;
  const cnt = (rows, s) => rows.filter(v => v[2] === s).length;
  const osTotal = osRows.length + low + med;
  const crit = cnt(osRows, 'CRITICAL') + cnt(npmRows, 'CRITICAL'), high = cnt(osRows, 'HIGH') + cnt(npmRows, 'HIGH');
  ev(S, { t: 'trivy', id: img.id, ref: CT.normRef(ref).key, crit, high, sev: sev.join(','), filtered: !sev.includes('LOW') });
  const fam = img.os.split(' ')[0], ver = img.os.split(' ')[1];
  const out = [`2026-12-16T08:31:02Z\tINFO\t[vuln] Vulnerability scanning is enabled`, `2026-12-16T08:31:02Z\tINFO\t[secret] Secret scanning is enabled`, `2026-12-16T08:31:05Z\tINFO\tDetected OS\tfamily="${fam}" version="${ver}"`, `2026-12-16T08:31:05Z\tINFO\t[${fam}] Detecting vulnerabilities...\tos_version="${ver.split('.').slice(0, fam === 'alpine' ? 2 : 1).join('.')}" pkg_num=${fam === 'alpine' ? 19 : 431}`];
  if (img.content.nm !== 'none') out.push(`2026-12-16T08:31:05Z\tINFO\tNumber of language-specific files\tnum=1`, `2026-12-16T08:31:05Z\tINFO\t[node-pkg] Detecting vulnerabilities...`);
  const tgt = `${CT.normRef(ref).key} (${img.os})`;
  out.push('', 'Report Summary', '', boxTable(['Target', 'Type', 'Vulnerabilities', 'Secrets'], [[tgt, fam, osTotal, '-']].concat(img.content.nm !== 'none' ? [['Node.js', 'node-pkg', npmRows.length, '-']] : [])), "Legend:\n- '-': Not scanned\n- '0': Clean (no security findings detected)", '');
  const head = ['Library', 'Vulnerability', 'Severity', 'Status', 'Installed Version', 'Fixed Version', 'Title'];
  out.push(tgt, '='.repeat(tgt.length), `Total: ${osTotal} (${sev.filter(s => s !== 'UNKNOWN').map(s => s + ': ' + (s === 'LOW' ? low : s === 'MEDIUM' ? med : cnt(osRows, s))).join(', ')})`);
  if (osRows.length) out.push('', boxTable(head, osRows.map(v => v.slice(0, 7))));
  if (low + med) out.push(`(${low + med} lignes LOW/MEDIUM non détaillées par le simulateur : relance avec --severity HIGH,CRITICAL pour te concentrer sur l'essentiel)`);
  if (img.content.nm !== 'none') { out.push('', 'Node.js (node-pkg)', '==================', `Total: ${npmRows.length} (${sev.filter(s => ['HIGH', 'CRITICAL'].includes(s)).map(s => s + ': ' + cnt(npmRows, s)).join(', ')})`); if (npmRows.length) out.push('', boxTable(head, npmRows.map(v => [v[0] + ' (package.json)'].concat(v.slice(1, 7))))); }
  const code = o['exit-code'] && (crit + high + (sev.includes('MEDIUM') ? med : 0) + (sev.includes('LOW') ? low : 0)) > 0 ? +o['exit-code'] : 0;
  return R(out.join('\n'), code, { dt: 15 });
}

// =====================================================================================  curl
function curl(S, a) {
  const o = opts(a, ['-o', '--output', '-w', '--write-out', '-m', '--max-time', '--connect-timeout', '-H', '--header', '-X', '--request', '-u', '--resolve', '--cacert']);
  const url0 = o._.find(x => /^https?:\/\//.test(x)) || o._[0];
  if (!url0) return E("curl: try 'curl --help' or 'curl --manual' for more information", 2);
  const url = /^https?:\/\//.test(url0) ? url0 : 'http://' + url0;
  const insecure = !!(o.k || o.insecure), silent = !!(o.s || o.silent), showErr = !!(o.S || o['show-error']);
  const fail = !!(o.f || o.fail), head = !!(o.I || o.head), inc = !!(o.i || o.include);
  let res;
  const m = url.match(/^(https?):\/\/([^/:]+)(?::(\d+))?(\/[^\s]*)?$/);
  if (!m) return E('curl: (3) URL rejected: Malformed input to a URL function', 3);
  const scheme = m[1], h = m[2], port = +(m[3] || (scheme === 'https' ? 443 : 80)), path = m[4] || '/';
  if (S.host === 'bastion') {
    const pf = (S.L.k8s.pf || []).find(x => x.port === port && ['localhost', '127.0.0.1'].includes(h));
    if (pf) { const pod = K.get(S.L, 'Pod', pf.ns, pf.pod); res = pod ? CT.appHttp(S.L, pod, pf.target, path) : { code: 0 }; if (!res.code) res = { curlErr: 7, msg: `curl: (7) Failed to connect to ${h} port ${port} after 0 ms: Couldn't connect to server` }; }
    else res = CT.k8sHttp(S.L, h, port, path, scheme, insecure);
  } else {
    if (scheme === 'https' && ['localhost', '127.0.0.1', 'build01'].includes(h)) res = { curlErr: 35, msg: `curl: (35) TLS connect error: error:0A0000C6:SSL routines::packet length too long` };
    else res = CT.hostHttp(S.L, S.host, url);
    if (res && !res.curlErr && res.code == null) res = { curlErr: 7, msg: 'curl: (7) Couldn\'t connect to server' };
  }
  ev(S, { t: 'curl', url, code: res.code || 0, body: res.body || '' });
  if (res.curlErr) return { out: o.w || o['write-out'] ? String(o.w || o['write-out']).replace(/%\{http_code\}/g, '000').replace(/\\n/g, '\n') : '', err: silent && !showErr ? '' : res.msg, code: res.curlErr };
  const reason = { 200: 'OK', 301: 'Moved Permanently', 404: 'Not Found', 502: 'Bad Gateway', 503: 'Service Unavailable', 504: 'Gateway Timeout' }[res.code] || '';
  const hdr = `HTTP/${scheme === 'https' ? '2' : '1.1'} ${res.code}${scheme === 'https' ? '' : ' ' + reason}\n` + (res.location ? `location: ${res.location}\n` : '') + `content-type: ${res.type || (String(res.body || '').startsWith('{') ? 'application/json; charset=utf-8' : 'text/html')}\n` + (res.server ? `server: ${res.server}\n` : '') + `date: ${new Date(S.L.clock * 1000).toUTCString()}\ncontent-length: ${String(res.body || '').length}\n`;
  if (fail && res.code >= 400) return { out: '', err: silent && !showErr ? '' : `curl: (22) The requested URL returned error: ${res.code}`, code: 22 };
  let body = head ? hdr : (inc ? hdr + '\n' : '') + (res.body || '');
  const outF = o.o || o.output;
  if (outF) { if (outF !== '/dev/null') FS.write(S.L, S.host, FS.norm(outF, S.cwd), res.body || ''); body = ''; }
  if (o.w || o['write-out']) body += String(o.w || o['write-out']).replace(/%\{http_code\}/g, res.code).replace(/%\{time_total\}/g, '0.012').replace(/\\n/g, '\n');
  return R(body);
}
// =====================================================================================  kubectl
const KV = ['-n', '--namespace', '-o', '--output', '-l', '--selector', '-f', '--filename', '--context', '--as', '--as-group', '--image', '--replicas', '--port', '--target-port', '--type', '--from-literal', '--from-file', '--from-env-file', '--cert', '--key', '--verb', '--resource', '--resource-name', '--role', '--clusterrole', '--serviceaccount', '--user', '--group', '--min', '--max', '--cpu-percent', '--cpu', '--to-revision', '--revision', '-c', '--container', '--tail', '--since', '--timeout', '--for', '-p', '--patch', '--min-available', '--max-unavailable', '--field-selector', '--sort-by', '--limits', '--requests', '--overrides', '--labels', '--restart', '--name', '--grace-period', '--protocol', '--class', '--rule', '--tcp', '--env', '-e', '--subresource', '--docker-server', '--docker-username', '--docker-password'];
const kref = (kind) => { const k = CT.KINDS[kind]; return k.grp ? kind.toLowerCase() + '.' + k.grp : kind.toLowerCase(); };
const plRef = (kind) => { const k = CT.KINDS[kind]; return k.grp ? k.pl + '.' + k.grp : k.pl; };
function who(S, o) {
  const as = o.as; if (!as) return { user: S.L.k8s.user, groups: S.L.k8s.groups };
  const m = String(as).match(/^system:serviceaccount:([^:]+):(.+)$/); if (m) return { sa: { ns: m[1], name: m[2] }, name: as };
  return { user: as, groups: arr(o['as-group']), name: as };
}
function forbid(S, o, verb, kind, ns, name) {
  if (!o.as) return null;
  const w = who(S, o), K = CT.KINDS[kind];
  if (CT.canI(S.L, w, verb, K.pl, K.ns ? ns : null, name)) return null;
  return `Error from server (Forbidden): ${name && verb !== 'list' && verb !== 'create' ? plRef(kind) + ' "' + name + '"' : plRef(kind)} is forbidden: User "${w.name}" cannot ${verb} resource "${K.pl}" in API group "${K.grp}"${K.ns ? ` in the namespace "${ns}"` : ' at the cluster scope'}`;
}
function selParse(s) { // « app=api,tier!=web »
  const out = []; String(s || '').split(',').filter(Boolean).forEach(p => { let m; if ((m = p.match(/^([\w./-]+)\s*(!=|==|=)\s*(.*)$/))) out.push([m[1], m[2], m[3]]); else if ((m = p.match(/^!([\w./-]+)$/))) out.push([m[1], '!', '']); else out.push([p.trim(), 'exists', '']); });
  return labels => out.every(([k, op, v]) => op === '!=' ? (labels || {})[k] !== v : op === '!' ? !((labels || {}) [k] !== undefined) : op === 'exists' ? (labels || {})[k] !== undefined : (labels || {})[k] === v);
}
function nodeObj(S, nd) {
  return { apiVersion: 'v1', kind: 'Node', metadata: { name: nd.name, labels: nd.labels, creationTimestamp: nd.created }, spec: Object.assign({ podCIDR: '10.244.' + nd.idx + '.0/24' }, nd.unschedulable ? { unschedulable: true } : {}, nd.taints.length ? { taints: nd.taints } : {}), status: { addresses: [{ type: 'InternalIP', address: nd.ip }, { type: 'Hostname', address: nd.name }], allocatable: { cpu: nd.cpu + 'm', memory: nd.mem + 'Mi', pods: '110' }, capacity: { cpu: String(Math.ceil(nd.cpu / 1000)), memory: (nd.mem + 600) + 'Mi', pods: '110' }, conditions: nodeConds(S, nd).map(([t, s, r, m]) => ({ type: t, status: s, reason: r, message: m })), nodeInfo: { kubeletVersion: 'v1.35.0', containerRuntimeVersion: 'containerd://2.2.0', osImage: 'Debian GNU/Linux 13 (trixie)', kernelVersion: '6.12.57+deb13-amd64', architecture: 'amd64' } } };
}
function nodeConds(S, nd) {
  const dp = !!nd.cond.DiskPressure;
  return [['MemoryPressure', 'False', 'KubeletHasSufficientMemory', 'kubelet has sufficient memory available'], ['DiskPressure', dp ? 'True' : 'False', dp ? 'KubeletHasDiskPressure' : 'KubeletHasNoDiskPressure', dp ? 'kubelet has disk pressure' : 'kubelet has no disk pressure'], ['PIDPressure', 'False', 'KubeletHasSufficientPID', 'kubelet has sufficient PID available'], ['Ready', 'True', 'KubeletReady', 'kubelet is posting ready status']];
}
function objsOf(S, kind, ns, all) {
  const L = S.L;
  if (kind === 'Node') return L.k8s.nodes.map(n => nodeObj(S, n));
  if (kind === 'DaemonSet') { const ds = K.list(L, 'Pod', all ? null : ns).filter(p => p.owner === 'DaemonSet'); return ds.length ? [{ apiVersion: 'apps/v1', kind: 'DaemonSet', metadata: { name: 'cilium', namespace: 'kube-system', creationTimestamp: CT.T0 - 86400 * 212, labels: { 'k8s-app': 'cilium' } }, spec: {}, pods: ds }] : []; }
  if (kind === 'Endpoints') return K.list(L, 'Service', all ? null : ns).map(s => ({ apiVersion: 'v1', kind: 'Endpoints', metadata: { name: s.metadata.name, namespace: s.metadata.namespace, creationTimestamp: s.metadata.creationTimestamp }, svc: s }));
  return K.list(L, kind, all ? null : ns);
}
function restartsStr(S, v) { return v.restarts ? `${v.restarts} (${kAge(S.L.clock % 50 + 8)} ago)` : '0'; }
function svcPorts(s) { return (s.spec.ports || []).map(p => p.port + (p.nodePort ? ':' + p.nodePort : '') + '/' + (p.protocol || 'TCP')).join(','); }
function hpaTarget(S, h) { const m = (h.spec.metrics || []).find(x => dget(x, 'resource.name') === 'cpu'); const t = m ? dget(m, 'resource.target.averageUtilization') : null; return `cpu: ${h.status && h.status.current != null ? h.status.current + '%' : '<unknown>'}/${t}%`; }
function rowsFor(S, kind, list, wide, withNs) {
  const L = S.L, now = L.clock, age = o => kAge(now - (o.metadata.creationTimestamp || now));
  const H = {
    Pod: [['NAME', 'READY', 'STATUS', 'RESTARTS', 'AGE'].concat(wide ? ['IP', 'NODE', 'NOMINATED NODE', 'READINESS GATES'] : []), p => { const v = CT.podView(L, p); return [p.metadata.name, `${v.ready ? 1 : 0}/1`, v.status, restartsStr(S, v), age(p)].concat(wide ? [v.ip, v.node, '<none>', '<none>'] : []); }],
    Deployment: [['NAME', 'READY', 'UP-TO-DATE', 'AVAILABLE', 'AGE'].concat(wide ? ['CONTAINERS', 'IMAGES', 'SELECTOR'] : []), d => { const st = CT.deployStatus(L, d); return [d.metadata.name, `${st.ready}/${d.spec.replicas}`, st.updated, st.available, age(d)].concat(wide ? [d.spec.template.spec.containers.map(c => c.name).join(','), d.spec.template.spec.containers.map(c => c.image).join(','), Object.entries(d.spec.selector.matchLabels || {}).map(([k, v]) => k + '=' + v).join(',')] : []); }],
    ReplicaSet: [['NAME', 'DESIRED', 'CURRENT', 'READY', 'AGE'].concat(wide ? ['CONTAINERS', 'IMAGES', 'SELECTOR'] : []), r => { const ps = K.list(L, 'Pod', r.metadata.namespace).filter(p => p.ownerRS === r.metadata.name); return [r.metadata.name, r.replicas, ps.length, ps.filter(p => CT.podView(L, p).ready).length, age(r)].concat(wide ? [r.template.spec.containers[0].name, r.template.spec.containers[0].image, 'app=' + r.template.metadata.labels.app + ',pod-template-hash=' + r.hash] : []); }],
    Service: [['NAME', 'TYPE', 'CLUSTER-IP', 'EXTERNAL-IP', 'PORT(S)', 'AGE'].concat(wide ? ['SELECTOR'] : []), s => [s.metadata.name, s.spec.type, s.spec.clusterIP, s.spec.type === 'LoadBalancer' ? (s.lbIp || '<pending>') : '<none>', svcPorts(s), age(s)].concat(wide ? [Object.entries(s.spec.selector || {}).map(([k, v]) => k + '=' + v).join(',') || '<none>'] : [])],
    Ingress: [['NAME', 'CLASS', 'HOSTS', 'ADDRESS', 'PORTS', 'AGE'], i => [i.metadata.name, i.spec.ingressClassName || '<none>', (i.spec.rules || []).map(r => r.host || '*').join(','), CT.k.get(L, 'Service', 'traefik', 'traefik').lbIp || '', (i.spec.tls || []).length ? '80, 443' : '80', age(i)]],
    ConfigMap: [['NAME', 'DATA', 'AGE'], c => [c.metadata.name, Object.keys(c.data || {}).length, age(c)]],
    Secret: [['NAME', 'TYPE', 'DATA', 'AGE'], s => [s.metadata.name, s.type, Object.keys(s.data || {}).length, age(s)]],
    ServiceAccount: [['NAME', 'SECRETS', 'AGE'], s => [s.metadata.name, 0, age(s)]],
    Namespace: [['NAME', 'STATUS', 'AGE'], n => [n.metadata.name, n.status ? n.status.phase : 'Active', age(n)]],
    Node: [['NAME', 'STATUS', 'ROLES', 'AGE', 'VERSION'].concat(wide ? ['INTERNAL-IP', 'EXTERNAL-IP', 'OS-IMAGE', 'KERNEL-VERSION', 'CONTAINER-RUNTIME'] : []), n => { const nd = L.k8s.nodes.find(x => x.name === n.metadata.name); return [nd.name, 'Ready' + (nd.unschedulable ? ',SchedulingDisabled' : ''), nd.role === 'cp' ? 'control-plane' : 'worker', kAge(now - nd.created), 'v1.35.0'].concat(wide ? [nd.ip, '<none>', 'Debian GNU/Linux 13 (trixie)', '6.12.57+deb13-amd64', 'containerd://2.2.0'] : []); }],
    NetworkPolicy: [['NAME', 'POD-SELECTOR', 'AGE'], n => [n.metadata.name, Object.entries(dget(n, 'spec.podSelector.matchLabels') || {}).map(([k, v]) => k + '=' + v).join(',') || '<none>', age(n)]],
    Role: [['NAME', 'CREATED AT'], r => [r.metadata.name, new Date(r.metadata.creationTimestamp * 1000).toISOString().replace('.000', '')]],
    ClusterRole: [['NAME', 'CREATED AT'], r => [r.metadata.name, new Date(r.metadata.creationTimestamp * 1000).toISOString().replace('.000', '')]],
    RoleBinding: [['NAME', 'ROLE', 'AGE'], b => [b.metadata.name, b.roleRef.kind + '/' + b.roleRef.name, age(b)]],
    ClusterRoleBinding: [['NAME', 'ROLE', 'AGE'], b => [b.metadata.name, b.roleRef.kind + '/' + b.roleRef.name, age(b)]],
    HorizontalPodAutoscaler: [['NAME', 'REFERENCE', 'TARGETS', 'MINPODS', 'MAXPODS', 'REPLICAS', 'AGE'], h => [h.metadata.name, 'Deployment/' + h.spec.scaleTargetRef.name, hpaTarget(S, h), h.spec.minReplicas || 1, h.spec.maxReplicas, h.status ? h.status.currentReplicas : 0, age(h)]],
    PodDisruptionBudget: [['NAME', 'MIN AVAILABLE', 'MAX UNAVAILABLE', 'ALLOWED DISRUPTIONS', 'AGE'], p => [p.metadata.name, p.spec.minAvailable != null ? p.spec.minAvailable : 'N/A', p.spec.maxUnavailable != null ? p.spec.maxUnavailable : 'N/A', CT.pdbStatus(L, p).allowed, age(p)]],
    Endpoints: [['NAME', 'ENDPOINTS', 'AGE'], e => { const eps = CT.endpointsOf(L, e.svc); return [e.metadata.name, eps.length ? eps.slice(0, 3).map(x => x.ip + ':' + x.port).join(',') + (eps.length > 3 ? ` + ${eps.length - 3} more...` : '') : '<none>', age(e)]; }],
    IngressClass: [['NAME', 'CONTROLLER', 'PARAMETERS', 'AGE'], i => [i.metadata.name, i.spec.controller, '<none>', age(i)]],
    DaemonSet: [['NAME', 'DESIRED', 'CURRENT', 'READY', 'UP-TO-DATE', 'AVAILABLE', 'NODE SELECTOR', 'AGE'], d => [d.metadata.name, d.pods.length, d.pods.length, d.pods.length, d.pods.length, d.pods.length, 'kubernetes.io/os=linux', age(d)]],
  }[kind];
  const head = H[0].slice(), rows = list.map(o => { const r = H[1](o); return withNs ? [o.metadata.namespace].concat(r) : r; });
  if (withNs) head.unshift('NAMESPACE');
  return [head].concat(rows);
}
const srtKeys = v => Array.isArray(v) ? v.map(srtKeys) : isObj(v) ? Object.fromEntries(Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => [k, srtKeys(v[k])])) : v;
function cleanObj(S, o) {
  const L = S.L;
  if (o.kind === 'Node') return o;
  const x = clone(o);
  ['_la', 'owner', 'hash', 'revision', 'revHist', 'cause', 'ownerRS', 'static', 'schedMsg', 'terminating', 'rolloutAt', 'lbIp', 'failed', 'svc', 'pods'].forEach(k => delete x[k]);
  if (o._la) x.metadata.annotations = Object.assign({}, x.metadata.annotations, { 'kubectl.kubernetes.io/last-applied-configuration': JSON.stringify(srtKeys(JSON.parse(o._la))) + '\n' });
  if (x.metadata.annotations && !Object.keys(x.metadata.annotations).length) delete x.metadata.annotations;
  x.metadata.creationTimestamp = new Date(o.metadata.creationTimestamp * 1000).toISOString().replace('.000', '');
  if (o.kind === 'ReplicaSet') { x.metadata.annotations = Object.assign({ 'deployment.kubernetes.io/revision': String(o.revision) }, o.revHist.length ? { 'deployment.kubernetes.io/revision-history': o.revHist.join(',') } : {}, o.cause ? { 'kubernetes.io/change-cause': o.cause } : {}); x.metadata.ownerReferences = [{ apiVersion: 'apps/v1', kind: 'Deployment', name: o.owner, controller: true }]; x.spec = { replicas: o.replicas, selector: { matchLabels: o.template.metadata.labels }, template: o.template }; delete x.template; delete x.replicas; }
  if (o.kind === 'Deployment') { const st = CT.deployStatus(L, o); x.metadata.annotations = Object.assign({ 'deployment.kubernetes.io/revision': String(st.cur ? st.cur.revision : 1) }, x.metadata.annotations || {}); x.status = { replicas: st.replicas, updatedReplicas: st.updated, readyReplicas: st.ready, availableReplicas: st.available, observedGeneration: o.metadata.generation, conditions: [{ type: 'Available', status: st.ready >= o.spec.replicas - CT.intOrPct(dget(o, 'spec.strategy.rollingUpdate.maxUnavailable'), o.spec.replicas, false) ? 'True' : 'False', reason: 'MinimumReplicasAvailable' }, { type: 'Progressing', status: st.deadline ? 'False' : 'True', reason: st.deadline ? 'ProgressDeadlineExceeded' : st.complete ? 'NewReplicaSetAvailable' : 'ReplicaSetUpdated' }] }; }
  if (o.kind === 'Pod') { const v = CT.podView(L, o); x.status = { phase: v.phase, podIP: v.ip, hostIP: o.status && o.status.hostIP, qosClass: qos(o), containerStatuses: [{ name: o.spec.containers[0].name, image: o.spec.containers[0].image, ready: v.ready, restartCount: v.restarts, started: v.cstate === 'Running', state: v.cstate === 'Running' ? { running: { startedAt: x.metadata.creationTimestamp } } : { waiting: { reason: v.status, message: v.msg || undefined } }, lastState: v.last ? { terminated: { reason: v.last.reason, exitCode: v.last.code } } : {} }] }; }
  if (o.kind === 'Service' && o.lbIp) x.status = { loadBalancer: { ingress: [{ ip: o.lbIp, ipMode: 'VIP' }] } };
  return x;
}
function qos(p) { const c = p.spec.containers[0], r = c.resources || {}; if (!r.requests && !r.limits) return 'BestEffort'; const rq = r.requests || r.limits, lm = r.limits || {}; return lm.cpu && lm.memory && String(lm.cpu) === String(rq.cpu) && String(lm.memory) === String(rq.memory) ? 'Guaranteed' : 'Burstable'; }
// JSONPath (sous-ensemble de kubectl -o jsonpath)
function jsonpath(tpl, data) {
  tpl = String(tpl).replace(/^'|'$/g, '');
  const evalPath = (p, ctx) => {
    let cur = [p.startsWith('$') || p.startsWith('.') ? (p.startsWith('$') ? data : ctx) : ctx]; p = p.replace(/^\$/, '');
    const toks = []; let i = 0;
    while (i < p.length) {
      if (p[i] === '.') { i++; let k = ''; while (i < p.length && p[i] !== '.' && p[i] !== '[') { if (p[i] === '\\' && p[i + 1] === '.') { k += '.'; i += 2; continue; } k += p[i++]; } if (k) toks.push(k); continue; }
      if (p[i] === '[') { const e = p.indexOf(']', i); toks.push({ idx: p.slice(i + 1, e).replace(/^['"]|['"]$/g, '') }); i = e + 1; continue; }
      let k = ''; while (i < p.length && p[i] !== '.' && p[i] !== '[') k += p[i++]; if (k) toks.push(k);
    }
    for (const t of toks) {
      const nx = [];
      for (const c of cur) { if (c == null) continue; if (typeof t === 'string') nx.push(c[t]); else if (t.idx === '*') { if (Array.isArray(c)) nx.push(...c); else if (isObj(c)) nx.push(...Object.values(c)); } else if (/^-?\d+$/.test(t.idx)) { if (Array.isArray(c)) nx.push(c[+t.idx < 0 ? c.length + +t.idx : +t.idx]); } else nx.push(c[t.idx]); }
      cur = nx;
    }
    return cur.filter(v => v !== undefined);
  };
  const fmt = v => isObj(v) || Array.isArray(v) ? JSON.stringify(v) : String(v);
  let out = '', i = 0;
  const render = (s, ctx) => {
    let o2 = '', j = 0;
    while (j < s.length) {
      const b = s.indexOf('{', j); if (b < 0) { o2 += s.slice(j); break; }
      o2 += s.slice(j, b); const e = s.indexOf('}', b); const expr = s.slice(b + 1, e).trim();
      if (expr.startsWith('range ')) { let depth = 1, k = e + 1, endAt = -1; while (k < s.length) { const nb = s.indexOf('{', k); if (nb < 0) break; const ne = s.indexOf('}', nb); const ex = s.slice(nb + 1, ne).trim(); if (ex.startsWith('range ')) depth++; if (ex === 'end' && --depth === 0) { endAt = nb; j = ne + 1; break; } k = ne + 1; } const body = s.slice(e + 1, endAt); evalPath(expr.slice(6).trim(), ctx).forEach(it => { o2 += render(body, it); }); continue; }
      if (/^".*"$/.test(expr)) o2 += JSON.parse(expr); else o2 += evalPath(expr, ctx).map(fmt).join(' ');
      j = e + 1;
    }
    return o2;
  };
  out = render(tpl, data); i++;
  return out;
}
function outFmt(S, o, kind, objs, single) {
  const fmt = o.o || o.output;
  const clean = objs.map(x => cleanObj(S, x));
  const wrap = single && clean.length === 1 ? clean[0] : { apiVersion: 'v1', kind: 'List', items: clean, metadata: { resourceVersion: '' } };
  // kubectl sérialise des objets non typés : clés triées par ordre alphabétique à tous les niveaux
  const srt = srtKeys;
  if (fmt === 'yaml') return CT.yaml.dump(srt(wrap)).replace(/\n$/, '');
  if (fmt === 'json') return JSON.stringify(srt(wrap), null, 4);
  if (fmt === 'name') return objs.map(x => kref(kind) + '/' + x.metadata.name).join('\n');
  if (/^jsonpath=/.test(fmt)) return jsonpath(fmt.slice(9), wrap);
  if (/^custom-columns=/.test(fmt)) { const cols = fmt.slice(15).split(',').map(c => c.split(':')); return table([cols.map(c => c[0])].concat(clean.map(x => cols.map(c => { const v = jsonpath('{' + c[1] + '}', x); return v === '' ? '<none>' : v; }))), 3); }
  return null;
}
function resArgs(o) { // « deploy api », « deploy/api », « pods,svc »
  const a = o._.slice(1); if (!a.length) return { err: true };
  if (a[0].includes('/')) return { items: a.map(x => { const [t, n] = x.split('/'); return { kind: CT.kindOf(t), t, name: n }; }) };
  const types = a[0].split(','), names = a.slice(1);
  return { items: types.flatMap(t => names.length ? names.map(n => ({ kind: CT.kindOf(t), t, name: n })) : [{ kind: CT.kindOf(t), t, name: null }]) };
}
function nf(kind, name) { return `Error from server (NotFound): ${plRef(kind)} "${name}" not found`; }
function readManifests(S, files, stdin) {
  const docs = [];
  for (const f of files) {
    let txt, src = f;
    if (f === '-') txt = stdin || '';
    else { const p = FS.norm(f, S.cwd), e = FS.get(S.L, S.host, p); if (!e) return { err: `error: the path "${f}" does not exist` }; if (e.dir) { const fl = FS.list(S.L, S.host, p).filter(x => /\.(ya?ml|json)$/.test(x)); for (const x of fl) { const r = readManifests(S, [p + '/' + x], stdin); if (r.err) return r; docs.push(...r.docs); } continue; } txt = e.c; }
    let parsed;
    try { parsed = /^\s*\{/.test(txt) ? [JSON.parse(txt)] : CT.yaml.parseAll(txt); } catch (e) { return { err: `error: error parsing ${f}: error converting YAML to JSON: ${e.message}` }; }
    for (const d of parsed) { if (d == null) continue; if (d.kind === 'List' && Array.isArray(d.items)) d.items.forEach(x => docs.push({ o: x, src })); else docs.push({ o: d, src }); }
  }
  return { docs };
}
function kubectl(S, a, stdin) {
  const L = S.L;
  const sub = a[0];
  const vals = sub === 'logs' ? KV.filter(x => x !== '-p') : KV;
  const o = opts(a, vals, sub === 'exec' || sub === 'run' ? false : false);
  if (!sub || sub === '--help' || sub === 'help') return R('kubectl controls the Kubernetes cluster manager.\n\n Find more information at: https://kubernetes.io/docs/reference/kubectl/\n\nBasic Commands (Beginner):\n  create          Create a resource from a file or from stdin\n  expose          Take a replication controller, service, deployment or pod and expose it as a new Kubernetes service\n  run             Run a particular image on the cluster\n  set             Set specific features on objects\n\nBasic Commands (Intermediate):\n  explain         Get documentation for a resource\n  get             Display one or many resources\n  edit            Edit a resource on the server\n  delete          Delete resources by file names, stdin, resources and names, or by resources and label selector\n\nDeploy Commands:\n  rollout         Manage the rollout of a resource\n  scale           Set a new size for a deployment, replica set, or replication controller\n  autoscale       Auto-scale a deployment, replica set, stateful set, or replication controller\n\nCluster Management Commands:\n  top             Display resource (CPU/memory) usage\n  cordon          Mark node as unschedulable\n  uncordon        Mark node as schedulable\n  drain           Drain node in preparation for maintenance\n  taint           Update the taints on one or more nodes\n\nTroubleshooting and Debugging Commands:\n  describe        Show details of a specific resource or group of resources\n  logs            Print the logs for a container in a pod\n  exec            Execute a command in a container\n  port-forward    Forward one or more local ports to a pod\n  auth            Inspect authorization\n\nAdvanced Commands:\n  apply           Apply a configuration to a resource by file name or stdin\n  patch           Update fields of a resource\n  wait            Experimental: Wait for a specific condition on one or many resources\n\nSettings Commands:\n  label           Update the labels on a resource\n  annotate        Update the annotations on a resource');
  const H = KUBE[sub];
  if (!H) return E(`error: unknown command "${sub}" for "kubectl"${sub === 'rollback' ? '\n\nDid you mean this?\n\trollout' : ''}`);
  const ns = o.n || o.namespace || L.k8s.ns;
  if (o.n && !K.get(L, 'Namespace', null, ns) && ['get', 'describe', 'logs', 'exec'].includes(sub) && false) return E('');
  const r = H(S, o, ns, stdin);
  if (r && r.err && /^Error from server|^error:/.test(r.err) === false && r.code == null) r.code = 1;
  return r;
}
const KUBE = {};
KUBE.version = () => R('Client Version: v1.35.0\nKustomize Version: v5.7.1\nServer Version: v1.35.0');
KUBE['cluster-info'] = () => R('Kubernetes control plane is running at https://k8s-api.aurora.local:6443\nCoreDNS is running at https://k8s-api.aurora.local:6443/api/v1/namespaces/kube-system/services/kube-dns:dns/proxy\n\nTo further debug and diagnose cluster problems, use \'kubectl cluster-info dump\'.');
KUBE['api-resources'] = () => R(table([['NAME', 'SHORTNAMES', 'APIVERSION', 'NAMESPACED', 'KIND']].concat(Object.entries(CT.KINDS).map(([k, v]) => [v.pl, v.sh.filter(x => x.length < 7 && x !== k.toLowerCase() && x !== v.pl).join(','), v.av, v.ns, k])), 3));
KUBE.config = (S, o) => {
  const L = S.L, s2 = o._[1];
  if (s2 === 'get-contexts') return R(table([['CURRENT', 'NAME', 'CLUSTER', 'AUTHINFO', 'NAMESPACE'], ['*', 'aurora-prod', 'aurora-prod', 'quentin', L.k8s.ns === 'default' ? '' : L.k8s.ns]], 3));
  if (s2 === 'current-context') return R('aurora-prod');
  if (s2 === 'use-context') return o._[2] === 'aurora-prod' ? R('Switched to context "aurora-prod".') : E(`error: no context exists with the name: "${o._[2]}"`);
  if (s2 === 'set-context') { if (o.namespace || o.n) L.k8s.ns = o.namespace || o.n; ev(S, { t: 'set-ns', ns: L.k8s.ns }); return R('Context "aurora-prod" modified.'); }
  if (s2 === 'view') return R(FS.read(L, 'bastion', HOME + '/.kube/config').replace(/\n$/, '') + (L.k8s.ns !== 'default' ? `\n# namespace du contexte : ${L.k8s.ns}` : ''));
  return E('error: unknown command "' + (s2 || '') + '"\nSee \'kubectl config -h\' for help and examples');
};
KUBE.get = (S, o, ns) => {
  const L = S.L, all = o.A || o['all-namespaces'];
  const ra = resArgs(o);
  if (ra.err) return E('You must specify the type of resource to get. Use "kubectl api-resources" for a complete list of supported resources.\n\nerror: Required resource not specified.\nUse "kubectl explain <resource>" for a detailed description of that resource (e.g. kubectl explain pods).\nSee \'kubectl get -h\' for help and examples');
  let items = ra.items;
  if (items.length === 1 && items[0].t === 'all') items = ['Pod', 'Service', 'DaemonSet', 'Deployment', 'ReplicaSet', 'HorizontalPodAutoscaler'].map(k => ({ kind: k, t: k, name: null, all: true }));
  const bad = items.find(x => !x.kind); if (bad) return E(`error: the server doesn't have a resource type "${bad.t}"`);
  const sel = o.l || o.selector ? selParse(o.l || o.selector) : null;
  const out = [], errs = []; let found = 0, warn = '';
  const byKind = {};
  for (const it of items) {
    const f = forbid(S, o, it.name ? 'get' : 'list', it.kind, ns, it.name); if (f) return E(f);
    const KK = CT.KINDS[it.kind];
    let list = objsOf(S, it.kind, ns, all && KK.ns);
    if (it.name) { list = list.filter(x => x.metadata.name === it.name); if (!list.length) { errs.push(nf(it.kind, it.name)); continue; } }
    if (sel) list = list.filter(x => sel(x.metadata.labels));
    if (it.kind === 'Pod' && o['field-selector']) { const m = String(o['field-selector']).match(/spec\.nodeName=(.+)/); if (m) list = list.filter(p => p.spec.nodeName === m[1]); }
    if (it.kind === 'Endpoints') warn = 'Warning: v1 Endpoints is deprecated in v1.33+; use discovery.k8s.io/v1 EndpointSlice\n';
    if (it.kind === 'Event') { const evs = eventsOf(S, all ? null : ns); found += evs.length; if (evs.length) out.push(table([(all ? ['NAMESPACE'] : []).concat(['LAST SEEN', 'TYPE', 'REASON', 'OBJECT', 'MESSAGE'])].concat(evs.map(e => (all ? [e.ns] : []).concat([kAge(L.clock - e.at), e.type, e.reason, e.obj, e.msg]))), 3)); continue; }
    (byKind[it.kind] = byKind[it.kind] || []).push(...list); found += list.length;
    if (!list.length) continue;
    if ((o.o || o.output) && (o.o || o.output) !== 'wide') continue;
    const rows = rowsFor(S, it.kind, list, (o.o || o.output) === 'wide', all && KK.ns);
    if (items.length > 1 || it.all) rows.slice(1).forEach(r => { r[all && KK.ns ? 1 : 0] = kref(it.kind) + '/' + r[all && KK.ns ? 1 : 0]; });
    if (o['show-labels']) { rows[0].push('LABELS'); list.forEach((x, i) => rows[i + 1].push(Object.entries(x.metadata.labels || {}).map(([k, v]) => k + '=' + v).join(',') || '<none>')); }
    if (o['no-headers']) rows.shift();
    out.push(table(rows, 3));
  }
  ev(S, { t: 'get', kinds: items.map(x => x.kind), ns });
  const fmt = o.o || o.output;
  if (fmt && fmt !== 'wide') {
    const kinds = Object.keys(byKind); const objs = kinds.flatMap(k => byKind[k]);
    if (!objs.length) return errs.length ? E(errs.join('\n')) : R(fmt === 'yaml' ? 'apiVersion: v1\nitems: []\nkind: List\nmetadata:\n  resourceVersion: ""' : '');
    const res = outFmt(S, o, kinds[0], objs, items.length === 1 && !!items[0].name);
    if (res == null) return E(`error: unable to match a printer suitable for the output format "${fmt}", allowed formats are: custom-columns,go-template,json,jsonpath,name,wide,yaml`);
    if (/DB_PASSWORD|tls\.key/.test(fmt) || (kinds[0] === 'Secret' && fmt !== 'name')) ev(S, { t: 'secret-read', ns });
    return errs.length ? E(res + '\n' + errs.join('\n')) : R(res);
  }
  if (!found && !errs.length) return R(warn + (all ? 'No resources found' : `No resources found in ${ns} namespace.`));
  if (o.w || o.watch) out.push('[simulateur] -w resterait à l\'écoute des changements ; relance la commande pour un nouvel état.');
  return errs.length ? { out: warn + out.join('\n\n'), err: errs.join('\n'), code: 1 } : R(warn + out.join('\n\n'));
};
function eventsOf(S, ns) {
  const L = S.L, evs = L.k8s.events.filter(e => (!ns || e.ns === ns) && e.msg).map(e => Object.assign({}, e));
  K.list(L, 'Pod', ns).forEach(p => { const v = CT.podView(L, p); v.events.filter(e => e[0] === 'Warning' || e[1] === 'BackOff').forEach(e => evs.push({ ns: p.metadata.namespace, type: e[0], reason: e[1], obj: 'pod/' + p.metadata.name, msg: e[3], at: L.clock - 20 })); });
  K.list(L, 'ReplicaSet', ns).filter(r => r.failed).forEach(r => evs.push({ ns: r.metadata.namespace, type: 'Warning', reason: 'FailedCreate', obj: 'replicaset/' + r.metadata.name, msg: 'Error creating: ' + r.failed, at: L.clock - 5 }));
  return evs.sort((x, y) => x.at - y.at).slice(-40);
}
// ---------------------------------------------------------------------------------- describe
function kvBlock(obj, ind) { const e = Object.entries(obj || {}); return e.length ? e.map(([k, v], i) => (i ? ' '.repeat(ind) : '') + k + '=' + v).join('\n') : '<none>'; }
function probeStr(p) { if (!p) return null; const g = p.httpGet; const base = g ? `http-get http://:${g.port}${g.path || '/'}` : p.tcpSocket ? `tcp-socket :${p.tcpSocket.port}` : 'exec [' + ((p.exec || {}).command || []).join(' ') + ']'; return `${base} delay=${p.initialDelaySeconds || 0}s timeout=${p.timeoutSeconds || 1}s period=${p.periodSeconds || 10}s #success=${p.successThreshold || 1} #failure=${p.failureThreshold || 3}`; }
const fdate = s => new Date(s * 1000).toUTCString().replace(/GMT$/, '+0000');
function contBlock(c, ind) {
  const sp = ' '.repeat(ind), r = c.resources || {}, out = [], f = (k, v) => `${sp}  ${(k + ':').padEnd(16)}${v}`;
  out.push(`${sp}${c.name}:`, f('Image', c.image), f('Port', (c.ports || []).map(p => p.containerPort + '/' + (p.protocol || 'TCP') + (p.name ? ` (${p.name})` : '')).join(', ') || '<none>'), f('Host Port', (c.ports || []).map(p => '0/' + (p.protocol || 'TCP') + (p.name ? ` (${p.name})` : '')).join(', ') || '<none>'));
  if (r.limits) out.push(`${sp}  Limits:`, ...Object.entries(r.limits).map(([k, v]) => `${sp}    ${(k + ':').padEnd(8)} ${v}`));
  if (r.requests) out.push(`${sp}  Requests:`, ...Object.entries(r.requests).map(([k, v]) => `${sp}    ${(k + ':').padEnd(8)} ${v}`));
  if (c.livenessProbe) out.push(`${sp}  Liveness:     ${probeStr(c.livenessProbe)}`);
  if (c.readinessProbe) out.push(`${sp}  Readiness:    ${probeStr(c.readinessProbe)}`);
  if (c.envFrom) { out.push(`${sp}  Environment Variables from:`); c.envFrom.forEach(e => out.push(`${sp}    ${(e.configMapRef || e.secretRef).name}  ${e.configMapRef ? 'ConfigMap' : 'Secret'}  Optional: false`)); }
  out.push(`${sp}  Environment:`); if (!(c.env || []).length) out.push(`${sp}    <none>`); else c.env.forEach(e => out.push(`${sp}    ${e.name}:  ${e.value !== undefined ? e.value : e.valueFrom.secretKeyRef ? `<set to the key '${e.valueFrom.secretKeyRef.key}' in secret '${e.valueFrom.secretKeyRef.name}'>  Optional: false` : e.valueFrom.configMapKeyRef ? `<set to the key '${e.valueFrom.configMapKeyRef.key}' of config map '${e.valueFrom.configMapKeyRef.name}'>  Optional: false` : '<set>'}`));
  return out;
}
function evTable(S, evs) {
  if (!evs.length) return 'Events:  <none>';
  return 'Events:\n' + table([['  Type', 'Reason', 'Age', 'From', 'Message'], ['  ----', '------', '----', '----', '-------']].concat(evs.map(e => ['  ' + e[0], e[1], e[4] || kAge(Math.max(5, S.L.clock % 300)), e[2], e[3]])), 2);
}
KUBE.describe = (S, o, ns) => {
  const L = S.L, ra = resArgs(o);
  if (ra.err) return E('You must specify the type of resource to describe. Use "kubectl api-resources" for a complete list of supported resources.');
  const outs = [];
  for (const it of ra.items) {
    if (!it.kind) return E(`error: the server doesn't have a resource type "${it.t}"`);
    let list = objsOf(S, it.kind, ns, false);
    if (it.name) { list = list.filter(x => x.metadata.name === it.name || (it.kind === 'Pod' && x.metadata.name.startsWith(it.name))); if (!list.length) return E(nf(it.kind, it.name)); }
    if (o.l || o.selector) { const s = selParse(o.l || o.selector); list = list.filter(x => s(x.metadata.labels)); }
    for (const x of list) outs.push(describeOne(S, it.kind, x));
  }
  if (!outs.length) return R(`No resources found in ${ns} namespace.`);
  return R(outs.join('\n\n\n'));
};
function describeOne(S, kind, x) {
  const L = S.L, md = x.metadata, out = [];
  let W = 18; const hdr = (k, v) => out.push((k + ':').padEnd(Math.max(W, k.length + 3)) + v);
  if (kind === 'Pod') {
    const v = CT.podView(L, x), c = x.spec.containers[0];
    ev(S, { t: 'describe', kind, ns: md.namespace, name: md.name, reason: v.last ? v.last.reason : v.status });
    hdr('Name', md.name); hdr('Namespace', md.namespace); hdr('Priority', '0'); hdr('Service Account', x.spec.serviceAccountName || 'default');
    hdr('Node', x.spec.nodeName ? `${x.spec.nodeName}/${(L.k8s.nodes.find(n => n.name === x.spec.nodeName) || {}).ip}` : '<none>'); hdr('Start Time', fdate(md.creationTimestamp));
    hdr('Labels', kvBlock(md.labels, 18)); hdr('Annotations', '<none>'); hdr('Status', v.status === 'Running' || v.status === 'CrashLoopBackOff' || v.status === 'OOMKilled' || v.status === 'Error' ? 'Running' : 'Pending'); hdr('IP', v.ip);
    if (x.ownerRS) hdr('Controlled By', 'ReplicaSet/' + x.ownerRS);
    out.push('Containers:');
    const cb = contBlock(c, 2);
    const st = v.cstate === 'Running' ? ['    State:          Running', '      Started:      ' + fdate(md.creationTimestamp + 4)] : ['    State:          Waiting', '      Reason:       ' + (v.status === 'OOMKilled' || v.status === 'Error' ? 'CrashLoopBackOff' : v.status)];
    const last = v.last ? ['    Last State:     Terminated', '      Reason:       ' + v.last.reason, '      Exit Code:    ' + v.last.code, '      Started:      ' + fdate(v.last.started), '      Finished:     ' + fdate(v.last.finished)] : [];
    out.push(cb[0], `    Container ID:   ${v.cstate === 'Running' || v.last ? 'containerd://' + hex(md.name + 'c', 64) : ''}`, cb[1], ...cb.slice(2, 4), ...st, ...last, `    Ready:          ${v.ready ? 'True' : 'False'}`, `    Restart Count:  ${v.restarts}`, ...cb.slice(4), '    Mounts:', `      /var/run/secrets/kubernetes.io/serviceaccount from kube-api-access-${CT.util.kid(md.name, 5)} (ro)`);
    out.push('Conditions:', '  Type                        Status', `  PodReadyToStartContainers   ${x.spec.nodeName ? 'True' : 'False'}`, `  Initialized                 True`, `  Ready                       ${v.ready ? 'True' : 'False'}`, `  ContainersReady             ${v.ready ? 'True' : 'False'}`, `  PodScheduled                ${x.spec.nodeName ? 'True' : 'False'}`);
    hdr('QoS Class', qos(x)); hdr('Node-Selectors', x.spec.nodeSelector ? kvBlock(x.spec.nodeSelector, 18) : '<none>');
    out.push('Tolerations:      node.kubernetes.io/not-ready:NoExecute op=Exists for 300s', '                  node.kubernetes.io/unreachable:NoExecute op=Exists for 300s');
    if (v.msg && v.status !== 'Running') out.push('Message:          ' + v.msg);
    out.push(evTable(S, v.events));
    return out.join('\n');
  }
  if (kind === 'Deployment') {
    const st = CT.deployStatus(L, x), rs = st.rs;
    ev(S, { t: 'describe', kind, ns: md.namespace, name: md.name });
    W = 24; hdr('Name', md.name); hdr('Namespace', md.namespace); hdr('CreationTimestamp', fdate(md.creationTimestamp)); hdr('Labels', kvBlock(md.labels, 24));
    hdr('Annotations', 'deployment.kubernetes.io/revision: ' + (st.cur ? st.cur.revision : 1) + ((md.annotations || {})['kubernetes.io/change-cause'] ? '\n' + ' '.repeat(24) + 'kubernetes.io/change-cause: ' + md.annotations['kubernetes.io/change-cause'] : ''));
    hdr('Selector', Object.entries(x.spec.selector.matchLabels || {}).map(([k, v]) => k + '=' + v).join(','));
    hdr('Replicas', `${x.spec.replicas} desired | ${st.updated} updated | ${st.replicas} total | ${st.available} available | ${Math.max(0, st.replicas - st.available)} unavailable`);
    hdr('StrategyType', x.spec.strategy.type); hdr('MinReadySeconds', x.spec.minReadySeconds || 0);
    if (x.spec.strategy.rollingUpdate) hdr('RollingUpdateStrategy', `${x.spec.strategy.rollingUpdate.maxUnavailable} max unavailable, ${x.spec.strategy.rollingUpdate.maxSurge} max surge`);
    out.push('Pod Template:', '  Labels:  ' + kvBlock(x.spec.template.metadata.labels, 11), '  Containers:', ...contBlock(x.spec.template.spec.containers[0], 2).map((l, i) => i ? l : ' ' + l), '    Mounts:         <none>', '  Volumes:          <none>', '  Node-Selectors:   ' + (x.spec.template.spec.nodeSelector ? kvBlock(x.spec.template.spec.nodeSelector, 20) : '<none>'), '  Tolerations:      <none>');
    out.push('Conditions:', '  Type           Status  Reason', '  ----           ------  ------', `  Available      ${st.ready >= x.spec.replicas - CT.intOrPct(dget(x, 'spec.strategy.rollingUpdate.maxUnavailable'), x.spec.replicas, false) ? 'True ' : 'False'}   ${st.ready >= x.spec.replicas ? 'MinimumReplicasAvailable' : 'MinimumReplicasUnavailable'}`, `  Progressing    ${st.deadline ? 'False' : 'True '}   ${st.deadline ? 'ProgressDeadlineExceeded' : st.complete ? 'NewReplicaSetAvailable' : 'ReplicaSetUpdated'}`);
    const old = rs.filter(r => r !== st.cur && r.replicas > 0);
    out.push('OldReplicaSets:  ' + (old.length ? old.map(r => `${r.metadata.name} (${r.replicas}/${r.replicas} replicas created)`).join(', ') : '<none>'));
    out.push('NewReplicaSet:   ' + (st.cur ? `${st.cur.metadata.name} (${st.cur.replicas}/${st.cur.replicas} replicas created)` : '<none>'));
    const evs = L.k8s.events.filter(e => e.obj === 'deployment/' + md.name && e.ns === md.namespace && e.msg).slice(-8).map(e => [e.type, e.reason, e.from, e.msg, kAge(L.clock - e.at)]);
    out.push(evTable(S, evs));
    return out.join('\n');
  }
  if (kind === 'Node') {
    const nd = L.k8s.nodes.find(n => n.name === md.name), req = CT.nodeReq(L, nd.name);
    ev(S, { t: 'describe', kind, name: md.name });
    hdr('Name', nd.name); hdr('Roles', nd.role === 'cp' ? 'control-plane' : 'worker'); hdr('Labels', kvBlock(nd.labels, 18)); hdr('CreationTimestamp', fdate(nd.created));
    hdr('Taints', nd.taints.length ? nd.taints.map((t, i) => (i ? ' '.repeat(18) : '') + t.key + (t.value ? '=' + t.value : '') + ':' + t.effect).join('\n') : '<none>'); hdr('Unschedulable', String(!!nd.unschedulable));
    out.push('Conditions:', table([['  Type', 'Status', 'Reason', 'Message']].concat(nodeConds(S, nd).map(c => ['  ' + c[0], c[1], c[2], c[3]])), 2));
    out.push('Addresses:', `  InternalIP:  ${nd.ip}`, `  Hostname:    ${nd.name}`, 'Capacity:', `  cpu:     ${Math.ceil(nd.cpu / 1000)}`, `  memory:  ${nd.mem + 600}Mi`, 'Allocatable:', `  cpu:     ${nd.cpu}m`, `  memory:  ${nd.mem}Mi`, 'System Info:', '  Kernel Version:             6.12.57+deb13-amd64', '  OS Image:                   Debian GNU/Linux 13 (trixie)', '  Container Runtime Version:  containerd://2.2.0', '  Kubelet Version:            v1.35.0');
    const pods = K.list(L, 'Pod').filter(p => p.spec.nodeName === nd.name);
    out.push(`Non-terminated Pods:          (${pods.length} in total)`, table([['  Namespace', 'Name', 'CPU Requests', 'Memory Requests', 'Age']].concat(pods.map(p => ['  ' + p.metadata.namespace, p.metadata.name, dget(p.spec.containers[0], 'resources.requests.cpu') || '0', dget(p.spec.containers[0], 'resources.requests.memory') || '0', kAge(L.clock - p.metadata.creationTimestamp)])), 2));
    out.push('Allocated resources:', `  cpu     ${req.cpu}m (${Math.round(req.cpu / nd.cpu * 100)}%)`, `  memory  ${Math.round(req.mem)}Mi (${Math.round(req.mem / nd.mem * 100)}%)`);
    out.push(evTable(S, nd.cond.DiskPressure ? [['Warning', 'EvictionThresholdMet', 'kubelet', 'Attempting to reclaim ephemeral-storage', '12m'], ['Normal', 'NodeHasDiskPressure', 'kubelet', `Node ${nd.name} status is now: NodeHasDiskPressure`, '14m']] : nd.unschedulable ? [['Normal', 'NodeNotSchedulable', 'kubelet', `Node ${nd.name} status is now: NodeNotSchedulable`, '20s']] : []));
    return out.join('\n');
  }
  if (kind === 'Service') {
    const eps = CT.endpointsOf(L, x);
    hdr('Name', md.name); hdr('Namespace', md.namespace); hdr('Labels', kvBlock(md.labels, 18)); hdr('Selector', Object.entries(x.spec.selector || {}).map(([k, v]) => k + '=' + v).join(',') || '<none>'); hdr('Type', x.spec.type); hdr('IP', x.spec.clusterIP);
    if (x.lbIp) hdr('LoadBalancer Ingress', x.lbIp + ' (VIP)');
    (x.spec.ports || []).forEach(p => { hdr('Port', `${p.name || '<unset>'}  ${p.port}/${p.protocol || 'TCP'}`); hdr('TargetPort', `${p.targetPort}/${p.protocol || 'TCP'}`); hdr('Endpoints', eps.filter(e => e.svcPort === p.port).map(e => e.ip + ':' + e.port).join(',') || ''); });
    hdr('Session Affinity', 'None'); out.push('Events:            <none>');
    return out.join('\n');
  }
  if (kind === 'Ingress') {
    hdr('Name', md.name); hdr('Labels', kvBlock(md.labels, 18)); hdr('Namespace', md.namespace); hdr('Address', CT.k.get(L, 'Service', 'traefik', 'traefik').lbIp); hdr('Ingress Class', x.spec.ingressClassName || '<none>'); hdr('Default backend', '<default>');
    if (x.spec.tls) out.push('TLS:', ...x.spec.tls.map(t => `  ${t.secretName} terminates ${(t.hosts || []).join(',')}`));
    out.push('Rules:', '  Host                         Path  Backends', '  ----                         ----  --------');
    (x.spec.rules || []).forEach(r => (dget(r, 'http.paths') || []).forEach(p => { const svc = K.get(L, 'Service', md.namespace, p.backend.service.name); const eps = svc ? CT.endpointsOf(L, svc) : []; out.push(`  ${(r.host || '*').padEnd(28)} ${(p.path || '/').padEnd(5)} ${p.backend.service.name}:${p.backend.service.port.number || p.backend.service.port.name} (${eps.map(e => e.ip + ':' + e.port).join(',') || '<error: endpoints "' + p.backend.service.name + '" not found>'})`); }));
    out.push('Annotations:  <none>', 'Events:       <none>');
    return out.join('\n');
  }
  if (kind === 'HorizontalPodAutoscaler') {
    hdr('Name', md.name); hdr('Namespace', md.namespace); hdr('Reference', 'Deployment/' + x.spec.scaleTargetRef.name);
    out.push('Metrics:                                               ( current / target )', `  resource cpu on pods  (as a percentage of request):  ${x.status && x.status.current != null ? x.status.current + '%' : '<unknown>'} / ${hpaTarget(S, x).split('/')[1]}`);
    hdr('Min replicas', x.spec.minReplicas || 1); hdr('Max replicas', x.spec.maxReplicas); out.push(`Deployment pods:  ${x.status ? x.status.currentReplicas : 0} current / ${x.status ? x.status.desiredReplicas : 0} desired`);
    if (x.status && x.status.current == null) out.push('Conditions:', '  Type           Status  Reason                   Message', '  ScalingActive  False   FailedGetResourceMetric  the HPA was unable to compute the replica count: failed to get cpu utilization: missing request for cpu in container api');
    return out.join('\n');
  }
  // forme générique
  const c = cleanObj(S, x);
  hdr('Name', md.name); if (md.namespace) hdr('Namespace', md.namespace); hdr('Labels', kvBlock(md.labels, 18)); hdr('Annotations', '<none>');
  if (kind === 'Secret') { hdr('Type', x.type); out.push('', 'Data', '====', ...Object.entries(x.data || {}).map(([k, v]) => `${k}:  ${(b64d(v) || '').length} bytes`)); return out.join('\n'); }
  if (kind === 'ConfigMap') { out.push('', 'Data', '===='); Object.entries(x.data || {}).forEach(([k, v]) => out.push(k + ':', '----', String(v), '')); out.push('BinaryData', '====', '', 'Events:  <none>'); return out.join('\n'); }
  if (kind === 'NetworkPolicy') { out.push('Spec:', CT.yaml.dump(c.spec).replace(/\n$/, '').split('\n').map(l => '  ' + l).join('\n')); return out.join('\n'); }
  out.push(CT.yaml.dump(c).replace(/\n$/, ''));
  return out.join('\n');
}
// ---------------------------------------------------------------------------------- apply / create / delete
function dryMode(o) { const d = o['dry-run']; if (!d) return null; return d === true || d === 'client' ? 'client' : d === 'server' ? 'server' : d === 'none' ? null : 'bad'; }
KUBE.apply = (S, o, ns, stdin) => {
  const files = arr(o.f).concat(arr(o.filename));
  if (o.k) return E('error: kustomize n\'est pas modélisé dans ce simulateur : applique les manifestes avec -f');
  if (!files.length) return E('error: must specify one of -f and -k\n\nSee \'kubectl apply -h\' for help and examples');
  const rd = readManifests(S, files, stdin); if (rd.err) return E(rd.err);
  if (!rd.docs.length) return E('error: no objects passed to apply');
  const dry = dryMode(o), out = [], errs = [];
  for (const { o: obj, src } of rd.docs) {
    const kind = obj && obj.kind;
    if (kind && CT.KINDS[kind]) { const f = forbid(S, o, K.get(S.L, kind, (obj.metadata || {}).namespace || ns, (obj.metadata || {}).name) ? 'patch' : 'create', kind, (obj.metadata || {}).namespace || ns, (obj.metadata || {}).name); if (f) { errs.push(f); continue; } }
    const r = CT.kApply(S.L, obj, { ns, mode: 'apply', src, dry: !!dry, forceNs: o.n || o.namespace });
    if (r.err) { errs.push(r.err); continue; }
    if (r.warn) out.push(r.warn);
    out.push(`${r.ref} ${r.verb}${dry === 'server' ? ' (server dry run)' : dry ? '' : ''}`.replace('(dry run) (server dry run)', '(server dry run)'));
    if (!dry) ev(S, { t: 'apply', kind, ns: (obj.metadata || {}).namespace || ns, name: (obj.metadata || {}).name });
  }
  return errs.length ? { out: out.join('\n'), err: errs.join('\n'), code: 1, dt: 6 } : R(out.join('\n'), 0, { dt: 6 });
};
KUBE.replace = KUBE.apply;
function kvList(v) { return arr(v).map(x => { const k = String(x).indexOf('='); return [String(x).slice(0, k), String(x).slice(k + 1)]; }); }
function created(S, o, ns, obj, ref) {
  const dry = dryMode(o);
  if (dry === 'bad') return E(`error: Invalid dry-run value (${o['dry-run']}). Must be "none", "server", or "client".`);
  if (dry === 'client' && (o.o || o.output)) { const x = clone(obj); if (CT.KINDS[x.kind].ns) x.metadata.namespace = x.metadata.namespace || (o.n || o.namespace) || undefined; if (!x.metadata.namespace) delete x.metadata.namespace; return R((o.o || o.output) === 'json' ? JSON.stringify(x, null, 4) : CT.yaml.dump(x).replace(/\n$/, '')); }
  const f = forbid(S, o, 'create', obj.kind, ns, obj.metadata.name); if (f) return E(f);
  const r = CT.kApply(S.L, obj, { ns, mode: 'create', src: '-', dry: !!dry, save: o['save-config'] });
  if (r.err) return E(r.err);
  ev(S, { t: 'create', kind: obj.kind, ns, name: obj.metadata.name });
  return R(`${ref || r.ref} created${dry ? ' (' + (dry === 'server' ? 'server ' : '') + 'dry run)' : ''}`);
}
KUBE.create = (S, o, ns, stdin) => {
  const L = S.L, what = o._[1], name = o._[2];
  if (o.f || o.filename) { const rd = readManifests(S, arr(o.f).concat(arr(o.filename)), stdin); if (rd.err) return E(rd.err); const out = [], errs = []; for (const { o: obj, src } of rd.docs) { const r = CT.kApply(L, obj, { ns, mode: 'create', src }); if (r.err) errs.push(r.err); else out.push(r.ref + ' created'); } return errs.length ? { out: out.join('\n'), err: errs.join('\n'), code: 1 } : R(out.join('\n')); }
  const need = n => !name ? E(`error: exactly one NAME is required, got 0\nSee 'kubectl create ${n} -h' for help and examples`) : null;
  if (what === 'namespace' || what === 'ns') return need('namespace') || created(S, o, ns, { apiVersion: 'v1', kind: 'Namespace', metadata: { name } });
  if (what === 'serviceaccount' || what === 'sa') return need('serviceaccount') || created(S, o, ns, { apiVersion: 'v1', kind: 'ServiceAccount', metadata: { name, namespace: ns } });
  if (what === 'deployment' || what === 'deploy') {
    if (need('deployment')) return need('deployment'); if (!o.image) return E('error: required flag(s) "image" not set');
    const c = { name: CT.normRef(o.image).repo.split('/').pop(), image: o.image, resources: {} };
    if (o.port) c.ports = [{ containerPort: +o.port }];
    if (o.dd && o.dd.length) c.command = o.dd;
    return created(S, o, ns, { apiVersion: 'apps/v1', kind: 'Deployment', metadata: { name, namespace: ns, labels: { app: name } }, spec: { replicas: +(o.replicas || 1), selector: { matchLabels: { app: name } }, strategy: {}, template: { metadata: { labels: { app: name } }, spec: { containers: [c] } } } });
  }
  if (what === 'configmap' || what === 'cm' || (what === 'secret' && o._[2] === 'generic')) {
    const isSec = what === 'secret', nm = isSec ? o._[3] : name;
    if (!nm) return E(`error: exactly one NAME is required, got 0\nSee 'kubectl create ${isSec ? 'secret generic' : 'configmap'} -h' for help and examples`);
    const data = {};
    for (const [k, v] of kvList(o['from-literal'])) { if (!k) return E(`error: invalid literal source ${v}, expected key=value`); data[k] = v; }
    for (const f of arr(o['from-file'])) { const [k, p] = String(f).includes('=') ? String(f).split('=') : [FS.base(String(f)), f]; const t = FS.read(L, S.host, FS.norm(p, S.cwd)); if (t == null) return E(`error: error reading ${p}: no such file or directory`); data[k] = t; }
    for (const f of arr(o['from-env-file'])) { const t = FS.read(L, S.host, FS.norm(f, S.cwd)); if (t == null) return E(`error: open ${f}: no such file or directory`); Object.assign(data, CT.parseEnvFile(t)); }
    if (isSec) return created(S, o, ns, { apiVersion: 'v1', kind: 'Secret', metadata: { name: nm, namespace: ns }, type: o.type || 'Opaque', data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, b64e(v)])) });
    return created(S, o, ns, { apiVersion: 'v1', kind: 'ConfigMap', metadata: { name: nm, namespace: ns }, data });
  }
  if (what === 'secret' && o._[2] === 'tls') {
    const nm = o._[3]; if (!nm) return E('error: exactly one NAME is required, got 0');
    if (!o.cert || !o.key) return E('error: required flag(s) "cert", "key" not set');
    const c = FS.read(L, S.host, FS.norm(o.cert, S.cwd)), k = FS.read(L, S.host, FS.norm(o.key, S.cwd));
    if (c == null) return E(`error: open ${o.cert}: no such file or directory`); if (k == null) return E(`error: open ${o.key}: no such file or directory`);
    if (!/BEGIN CERTIFICATE/.test(c) || !/PRIVATE KEY/.test(k)) return E('error: tls: failed to find any PEM data in certificate input');
    return created(S, o, ns, { apiVersion: 'v1', kind: 'Secret', metadata: { name: nm, namespace: ns }, type: 'kubernetes.io/tls', data: { 'tls.crt': b64e(c), 'tls.key': b64e(k) } });
  }
  if (what === 'secret') return E('error: Please specify one of generic, tls or docker-registry\nSee \'kubectl create secret -h\' for help and examples');
  if (what === 'role' || what === 'clusterrole') {
    if (need(what)) return need(what);
    const verbs = arr(o.verb).flatMap(x => String(x).split(',')), res = arr(o.resource).flatMap(x => String(x).split(','));
    if (!verbs.length) return E('error: at least one verb must be specified');
    if (!res.length) return E('error: at least one resource must be specified');
    const rules = {};
    for (const r0 of res) { const [base, subr] = r0.split('/'); const kd = CT.kindOf(base); if (!kd && base !== '*') return E(`error: the server doesn't have a resource type "${base}"`); const pl = kd ? CT.KINDS[kd].pl : '*'; const g = kd ? CT.KINDS[kd].grp : '*'; (rules[g] = rules[g] || []).push(pl + (subr ? '/' + subr : '')); }
    const okV = ['get', 'list', 'watch', 'create', 'update', 'patch', 'delete', 'deletecollection', '*', 'use', 'bind', 'escalate', 'impersonate'];
    const bv = verbs.find(v => !okV.includes(v)); if (bv) return E(`error: invalid verb: '${bv}'`);
    const obj = { apiVersion: 'rbac.authorization.k8s.io/v1', kind: what === 'role' ? 'Role' : 'ClusterRole', metadata: { name, namespace: what === 'role' ? ns : undefined }, rules: Object.entries(rules).map(([g, rs]) => Object.assign({ apiGroups: [g], resources: rs, verbs }, o['resource-name'] ? { resourceNames: arr(o['resource-name']) } : {})) };
    if (!obj.metadata.namespace) delete obj.metadata.namespace;
    return created(S, o, ns, obj);
  }
  if (what === 'rolebinding' || what === 'clusterrolebinding') {
    if (need(what)) return need(what);
    if (!o.role && !o.clusterrole) return E('error: exactly one of clusterrole or role must be specified');
    if (what === 'clusterrolebinding' && o.role) return E('error: unknown flag: --role');
    const subjects = arr(o.serviceaccount).map(s => { const [n0, n1] = String(s).split(':'); return { kind: 'ServiceAccount', name: n1, namespace: n0 }; }).concat(arr(o.user).map(u => ({ apiGroup: 'rbac.authorization.k8s.io', kind: 'User', name: u }))).concat(arr(o.group).map(g => ({ apiGroup: 'rbac.authorization.k8s.io', kind: 'Group', name: g })));
    if (arr(o.serviceaccount).some(s => !String(s).includes(':'))) return E(`error: serviceaccount must be <namespace>:<name>`);
    const obj = { apiVersion: 'rbac.authorization.k8s.io/v1', kind: what === 'rolebinding' ? 'RoleBinding' : 'ClusterRoleBinding', metadata: { name, namespace: what === 'rolebinding' ? ns : undefined }, roleRef: { apiGroup: 'rbac.authorization.k8s.io', kind: o.role ? 'Role' : 'ClusterRole', name: o.role || o.clusterrole }, subjects };
    if (!obj.metadata.namespace) delete obj.metadata.namespace;
    return created(S, o, ns, obj);
  }
  if (what === 'poddisruptionbudget' || what === 'pdb') {
    if (need('poddisruptionbudget')) return need('poddisruptionbudget');
    if (!o.selector && !o.l) return E('error: a selector must be specified');
    const ml = Object.fromEntries(String(o.selector || o.l).split(',').map(x => x.split('=')));
    const spec = { selector: { matchLabels: ml } };
    if (o['min-available'] != null) spec.minAvailable = /%$/.test(o['min-available']) ? o['min-available'] : +o['min-available'];
    else if (o['max-unavailable'] != null) spec.maxUnavailable = /%$/.test(o['max-unavailable']) ? o['max-unavailable'] : +o['max-unavailable'];
    else spec.minAvailable = 1;
    return created(S, o, ns, { apiVersion: 'policy/v1', kind: 'PodDisruptionBudget', metadata: { name, namespace: ns }, spec });
  }
  if (what === 'ingress' || what === 'ing') {
    if (need('ingress')) return need('ingress');
    const rules = [], tls = [];
    for (const rr of arr(o.rule)) { const m = String(rr).match(/^([^/]*)(\/[^=]*)=([^:]+):([^,]+)(?:,tls(?:=(.+))?)?$/); if (!m) return E(`error: rule ${rr} is invalid and should be in format host/path=svcname:svcport[,tls[=secret]]`); const path = m[2].replace(/\*$/, ''), pt = m[2].endsWith('*') ? 'Prefix' : 'Exact'; rules.push({ host: m[1] || undefined, http: { paths: [{ path: path || '/', pathType: pt, backend: { service: { name: m[3], port: /^\d+$/.test(m[4]) ? { number: +m[4] } : { name: m[4] } } } }] } }); if (rr.includes(',tls')) tls.push({ hosts: [m[1]], secretName: m[5] }); }
    const spec = { ingressClassName: o.class, rules }; if (tls.length) spec.tls = tls; if (!o.class) delete spec.ingressClassName;
    return created(S, o, ns, { apiVersion: 'networking.k8s.io/v1', kind: 'Ingress', metadata: { name, namespace: ns }, spec });
  }
  if (what === 'service' || what === 'svc') { const ty = o._[2], nm = o._[3]; if (!nm) return E('error: exactly one NAME is required, got 0'); const ports = arr(o.tcp).map(t => { const [p, tp] = String(t).split(':'); return { name: p + '-' + (tp || p), port: +p, targetPort: +(tp || p) }; }); return created(S, o, ns, { apiVersion: 'v1', kind: 'Service', metadata: { name: nm, namespace: ns, labels: { app: nm } }, spec: { type: { clusterip: 'ClusterIP', nodeport: 'NodePort', loadbalancer: 'LoadBalancer' }[ty] || 'ClusterIP', selector: { app: nm }, ports } }); }
  return E(`error: unknown command "${what || ''}"\nSee 'kubectl create -h' for help and examples`);
};
KUBE.delete = (S, o, ns, stdin) => {
  const L = S.L, out = [], errs = [];
  let targets = [];
  if (o.f || o.filename) { const rd = readManifests(S, arr(o.f).concat(arr(o.filename)), stdin); if (rd.err) return E(rd.err); targets = rd.docs.map(d => ({ kind: d.o.kind, name: d.o.metadata.name, ns: d.o.metadata.namespace || ns })); }
  else {
    const ra = resArgs(o); if (ra.err) return E('error: You must provide one or more resources by argument or filename.');
    for (const it of ra.items) {
      if (!it.kind) return E(`error: the server doesn't have a resource type "${it.t}"`);
      if (it.name) targets.push({ kind: it.kind, name: it.name, ns });
      else if (o.all || o.l || o.selector) { const sel = o.l || o.selector ? selParse(o.l || o.selector) : () => true; objsOf(S, it.kind, ns, false).filter(x => sel(x.metadata.labels)).forEach(x => targets.push({ kind: it.kind, name: x.metadata.name, ns })); }
      else return E('error: resource(s) were provided, but no name was specified');
    }
  }
  for (const t of targets) {
    const KK = CT.KINDS[t.kind]; if (!KK) { errs.push(`error: the server doesn't have a resource type "${t.kind}"`); continue; }
    const f = forbid(S, o, 'delete', t.kind, t.ns, t.name); if (f) { errs.push(f); continue; }
    const x = K.get(L, t.kind, KK.ns ? t.ns : null, t.name); if (!x) { errs.push(nf(t.kind, t.name)); continue; }
    const dm = dryMode(o); if (dm === 'bad') return E(`error: Invalid dry-run value (${o['dry-run']}). Must be "none", "server", or "client".`);
    if (dm) { out.push(`${kref(t.kind)} "${t.name}" deleted (${dm === 'server' ? 'server ' : ''}dry run)`); continue; }
    if (t.kind === 'Namespace') { if (['default', 'kube-system', 'kube-public', 'kube-node-lease'].includes(t.name)) { errs.push(`Error from server (Forbidden): namespaces "${t.name}" is forbidden: this namespace may not be deleted`); continue; } Object.keys(L.k8s.o).forEach(kd => { if (CT.KINDS[kd] && CT.KINDS[kd].ns) K.list(L, kd, t.name).forEach(y => K.del(L, kd, t.name, y.metadata.name)); }); }
    K.del(L, t.kind, KK.ns ? t.ns : null, t.name);
    if (t.kind === 'Deployment') { CT.rsOf(L, x).forEach(r => { K.list(L, 'Pod', t.ns).filter(p => p.ownerRS === r.metadata.name).forEach(p => K.del(L, 'Pod', t.ns, p.metadata.name)); K.del(L, 'ReplicaSet', t.ns, r.metadata.name); }); K.list(L, 'HorizontalPodAutoscaler', t.ns).filter(h => h.spec.scaleTargetRef.name === t.name); }
    out.push(`${kref(t.kind)} "${t.name}" deleted${KK.ns ? ` from ${t.ns} namespace` : ''}`);
    ev(S, { t: 'delete', kind: t.kind, ns: t.ns, name: t.name });
  }
  CT.reconcile(L);
  return errs.length ? { out: out.join('\n'), err: errs.join('\n'), code: 1 } : R(out.join('\n'), 0, { dt: 5 });
};
KUBE.edit = (S, o) => E(`[simulateur] kubectl edit ouvrirait $EDITOR (${'vim'}) : pas d'éditeur plein écran ici.\nUtilise kubectl patch, kubectl set image|resources|env ou kubectl apply -f <manifeste>.`);
// ---------------------------------------------------------------------------------- pods : logs, exec, run, port-forward
function podFor(S, ns, ref, o) {
  const L = S.L;
  if (!ref) return { err: 'error: expected \'logs [-f] [-p] (POD | TYPE/NAME) [-c CONTAINER]\'.\nPOD or TYPE/NAME is a required argument for the logs command' };
  if (ref.includes('/')) {
    const [t, n] = ref.split('/'), kd = CT.kindOf(t);
    if (kd === 'Pod') { const p = K.get(L, 'Pod', ns, n); return p ? { p } : { err: nf('Pod', n) }; }
    if (kd === 'Deployment' || kd === 'ReplicaSet' || kd === 'Service') {
      const x = K.get(L, kd, ns, n); if (!x) return { err: nf(kd, n) };
      const sel = kd === 'Service' ? l => CT.selMatch({ matchLabels: x.spec.selector }, l) : kd === 'Deployment' ? l => CT.selMatch(x.spec.selector, l) : l => CT.selMatch({ matchLabels: x.template.metadata.labels }, l);
      const ps = K.list(L, 'Pod', ns).filter(p => sel(p.metadata.labels)).sort((a, b) => b.metadata.creationTimestamp - a.metadata.creationTimestamp);
      if (!ps.length) return { err: `error: timed out waiting for the condition` };
      return { p: ps[0], note: ps.length > 1 ? `Found ${ps.length} pods, using pod/${ps[0].metadata.name}` : '' };
    }
    return { err: `error: cannot attach to *v1.${kd || t}: selector for *v1.${kd || t} not implemented` };
  }
  const p = K.get(L, 'Pod', ns, ref); return p ? { p } : { err: `Error from server (NotFound): pods "${ref}" not found` };
}
KUBE.logs = (S, o, ns) => {
  const L = S.L;
  const f = forbid(S, o, 'get', 'Pod', ns); if (f) return E(f.replace('cannot get resource "pods"', 'cannot get resource "pods/log"'));
  let pods;
  if (o.l || o.selector) { const sel = selParse(o.l || o.selector); pods = K.list(L, 'Pod', ns).filter(p => sel(p.metadata.labels)); if (!pods.length) return R(`No resources found in ${ns} namespace.`); }
  else { const r = podFor(S, ns, o._[1], o); if (r.err) return E(r.err); pods = [r.p]; if (r.note) o.note = r.note; }
  const prev = o.p || o.previous, out = [];
  for (const p of pods) {
    const v = CT.podView(L, p);
    if (prev && !v.last) { out.push(`Error from server (BadRequest): previous terminated container "${p.spec.containers[0].name}" in pod "${p.metadata.name}" not found`); continue; }
    if (!prev && v.cstate !== 'Running' && !v.last) { return E(`Error from server (BadRequest): container "${p.spec.containers[0].name}" in pod "${p.metadata.name}" is waiting to start: ${v.status === 'ImagePullBackOff' || v.status === 'ErrImagePull' ? 'trying and failing to pull image' : v.status === 'CreateContainerConfigError' ? 'CreateContainerConfigError' : 'ContainerCreating'}`); }
    let l = (prev ? v.prev : v.logs).slice(); if (o.tail && o.tail !== '-1') l = l.slice(-(+o.tail));
    out.push(...(pods.length > 1 && o.prefix ? l.map(x => `[pod/${p.metadata.name}/${p.spec.containers[0].name}] ${x}`) : l));
    ev(S, { t: 'klogs', ns, pod: p.metadata.name, prev: !!prev, reason: v.last && v.last.reason });
  }
  return R((o.note ? o.note + '\n' : '') + out.join('\n') + (o.f || o.follow ? '\n[simulateur] -f suivrait le flux ; Ctrl+C rendrait la main.' : ''));
};
KUBE.exec = (S, o, ns) => {
  const L = S.L;
  if (!o.dd) return E('error: exec [POD] [COMMAND] is not supported anymore. Use exec [POD] -- [COMMAND] instead\nSee \'kubectl exec -h\' for help and examples');
  const ref = o._[1]; const r = podFor(S, ns, ref, o); if (r.err) return E(r.err);
  const p = r.p, v = CT.podView(L, p);
  if (v.cstate !== 'Running') return E(`error: unable to upgrade connection: container not found ("${p.spec.containers[0].name}")`);
  ev(S, { t: 'kexec', ns, pod: p.metadata.name, cmd: o.dd.join(' ') });
  return R((r.note ? r.note + '\n' : '') + podCmd(S, p, o.dd).out, 0);
};
function podCmd(S, p, argv) { // commande dans un pod (env, id, wget/curl, nslookup, cat…)
  const L = S.L, ns = p.metadata.namespace, c = p.spec.containers[0], env = CT.resolveEnv(L, ns, c).vars || {};
  const im = CT.k8sImage(L, c.image); const sc = Object.assign({}, p.spec.securityContext || {}, c.securityContext || {});
  const src = { ns, labels: p.metadata.labels };
  let w = argv.join(' '); const m = w.match(/^(?:sh|\/bin\/sh) -c ["']?(.*?)["']?$/); if (m) { w = m[1]; argv = w.split(/\s+/); }
  const c0 = argv[0];
  if (c0 === 'env' || c0 === 'printenv') { const all = Object.assign({ PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', HOSTNAME: p.metadata.name, NODE_VERSION: '24.12.0' }, env, { KUBERNETES_SERVICE_HOST: '10.96.0.1', KUBERNETES_SERVICE_PORT: '443' }); return { out: argv[1] ? (all[argv[1]] || '') : Object.entries(all).map(([k, x]) => k + '=' + x).join('\n') }; }
  if (c0 === 'id') { const u = sc.runAsUser != null ? sc.runAsUser : CT.uidOf(im.user); return { out: `uid=${u}${u === 0 ? '(root)' : u === 1000 ? '(node)' : ''} gid=${sc.runAsGroup != null ? sc.runAsGroup : u}${u === 1000 ? '(node)' : u === 0 ? '(root)' : ''} groups=${u}` }; }
  if (c0 === 'cat' && argv[1] === '/etc/os-release') return { out: 'NAME="Alpine Linux"\nID=alpine\nVERSION_ID=3.23.2\nPRETTY_NAME="Alpine Linux v3.23"' };
  if (c0 === 'cat' && /serviceaccount\/token$/.test(argv[1] || '')) return { out: 'eyJhbGciOiJSUzI1NiIsImtpZCI6Ik…(jeton projeté, expire après 1 h)' };
  if (c0 === 'touch') return { out: sc.readOnlyRootFilesystem && !/^\/tmp/.test(argv[1] || '') ? `touch: ${argv[1]}: Read-only file system` : '' };
  if (c0 === 'nslookup' || c0 === 'getent') {
    const h = argv[argv.length - 1];
    if (!CT.dnsOk(L, src)) return { out: `;; connection timed out; no servers could be reached` };
    const short = h.replace(/\.svc\.cluster\.local$/, ''); const [sn, sns] = short.split('.');
    const svc = K.get(L, 'Service', sns || ns, sn);
    if (svc) return { out: `Server:\t\t10.96.0.10\nAddress:\t10.96.0.10:53\n\nName:\t${sn}.${sns || ns}.svc.cluster.local\nAddress: ${svc.spec.clusterIP}` };
    if (CT.PUBLIC_DNS[h]) return { out: `Server:\t\t10.96.0.10\nAddress:\t10.96.0.10:53\n\nName:\t${h}\nAddress: ${CT.PUBLIC_DNS[h]}` };
    return { out: `** server can't find ${h}: NXDOMAIN` };
  }
  if (c0 === 'wget' || c0 === 'curl') {
    const url = argv.find(x => /^https?:\/\//.test(x)) || argv.find(x => /^[\w.-]+(:\d+)?\//.test(x)); if (!url) return { out: c0 + ': missing URL' };
    const u = url.replace(/^https?:\/\//, '').match(/^([^/:]+)(?::(\d+))?(\/\S*)?/); const h = u[1], port = +(u[2] || 80), path = u[3] || '/';
    let r;
    if (['localhost', '127.0.0.1'].includes(h)) { r = CT.appHttp(L, p, port, path); if (!r.code) r = { curlErr: 7, msg: `curl: (7) Failed to connect to localhost port ${port}` }; }
    else if (CT.PUBLIC_DNS[h] || /^\d+\.\d+\.\d+\.\d+$/.test(h)) { const ip = CT.PUBLIC_DNS[h] || h; if (CT.PUBLIC_DNS[h] && !CT.dnsOk(L, src)) r = { curlErr: 6, msg: `curl: (6) Could not resolve host: ${h}` }; else if (!CT.npAllowed(L, src, { ip }, port, 'TCP').ok) r = { curlErr: 28, msg: `curl: (28) Connection timed out after 3002 milliseconds` }; else r = CT.k8sHttp(L, h, port, path, 'http', true); }
    else r = CT.svcHttp(L, src, h, port, path);
    if (r.curlErr) return { out: c0 === 'wget' ? (r.curlErr === 6 ? `wget: bad address '${h}'` : r.curlErr === 28 ? 'wget: download timed out' : `wget: can't connect to remote host: Connection refused`) : r.msg, code: r.curlErr };
    if (r.code >= 400 && c0 === 'wget') return { out: `wget: server returned error: HTTP/1.1 ${r.code}`, code: 8 };
    return { out: r.body };
  }
  if (c0 === 'node' && argv[1] === '--version') return { out: 'v24.12.0' };
  if (c0 === 'ls') return { out: im.app === 'billetterie' ? 'dist  node_modules  package-lock.json  package.json' : 'bin  dev  etc  home  lib  proc  root  run  sys  tmp  usr  var' };
  if (c0 === 'sh' || c0 === 'bash' || c0 === '/bin/sh') return { out: '[simulateur] shell interactif non pris en charge : passe la commande après --, par ex. -- env | grep DB_' };
  return { out: `error: Internal error occurred: Internal error occurred: error executing command in container: failed to exec in container: failed to start exec "${hex(w, 64)}": OCI runtime exec failed: exec failed: unable to start container process: exec: "${c0}": executable file not found in $PATH: unknown`, code: 126 };
}
KUBE.run = (S, o, ns) => {
  const L = S.L, name = o._[1];
  if (!name) return E('error: NAME is required for run\nSee \'kubectl run -h\' for help and examples');
  if (!o.image) return E('error: required flag(s) "image" not set');
  const labels = o.labels ? Object.fromEntries(String(o.labels).split(',').map(x => x.split('='))) : { run: name };
  const spec = { containers: [{ name, image: o.image }], restartPolicy: o.restart || 'Always' };
  if (o.overrides) { try { const ov = JSON.parse(o.overrides); if (ov.spec) Object.assign(spec, CT.util.merge(spec, ov.spec)); if (ov.spec && ov.spec.containers) spec.containers = ov.spec.containers.map((c, i) => Object.assign({ name, image: o.image }, c)); } catch (e) { return E(`error: Invalid JSON Patch`); } }
  if (!K.get(L, 'Namespace', null, ns)) return E(`Error from server (NotFound): namespaces "${ns}" not found`);
  const lvl = CT.nsLabels(L, ns)['pod-security.kubernetes.io/enforce'];
  if (lvl && lvl !== 'privileged') { const v = CT.psaViolations(spec, lvl); if (v.length) return E(`Error from server (Forbidden): pods "${name}" is forbidden: violates PodSecurity "${lvl}:latest": ${v.join(', ')}`); }
  if (K.get(L, 'Pod', ns, name)) return E(`Error from server (AlreadyExists): pods "${name}" already exists`);
  const im = CT.k8sImage(L, o.image);
  const p = { apiVersion: 'v1', kind: 'Pod', metadata: { name, namespace: ns, labels, uid: hex(name + L.clock, 8) + '-' + hex(name, 4) + '-' + hex('r' + name, 4) + '-' + hex('s' + name, 4) + '-' + hex('t' + name, 12), creationTimestamp: L.clock }, spec, status: {} };
  if (o.rm && (o.i || o.stdin || o.it)) {
    ev(S, { t: 'krun', ns, name, image: o.image, cmd: (o.dd || []).join(' ') });
    if (im.err) return E(`pod ${ns}/${name} terminated (ImagePullBackOff)\nerror: timed out waiting for the condition`);
    const r = o.dd && o.dd.length ? podCmd(S, p, o.dd) : { out: '' };
    const tail = `\npod "${name}" deleted from ${ns} namespace`;
    if (r.code) return { out: (r.out || '') + tail + `\npod ${ns}/${name} terminated (Error)`, code: 1, dt: 8 };
    return R((r.out || '') + (o.t || o.tty ? '' : '') + tail, 0, { dt: 8 });
  }
  CT.schedule(L, p); K.put(L, p); CT.reconcile(L);
  ev(S, { t: 'krun', ns, name, image: o.image });
  return R(`pod/${name} created`);
};
KUBE['port-forward'] = (S, o, ns) => {
  const L = S.L, ref = o._[1], spec = o._[2]; if (!ref || !spec) return E('error: TYPE/NAME and list of ports are required for port-forward');
  const [lp, rp] = String(spec).split(':').map(Number);
  let pod, target = rp || lp;
  if (/^(svc|service)\//.test(ref)) { const svc = K.get(L, 'Service', ns, ref.split('/')[1]); if (!svc) return E(nf('Service', ref.split('/')[1])); const sp = svc.spec.ports.find(x => x.port === target); if (!sp) return E(`error: Service ${svc.metadata.name} does not have a service port ${target}`); const eps = CT.endpointsOf(L, svc); if (!eps.length) return E(`error: unable to forward port because pod is not running. Current status=Pending`); pod = eps[0].pod; target = eps[0].port; }
  else { const r = podFor(S, ns, ref.includes('/') ? ref : 'pod/' + ref, o); if (r.err) return E(r.err); pod = r.p; }
  L.k8s.pf = (L.k8s.pf || []).filter(x => x.port !== lp); L.k8s.pf.push({ port: lp, ns, pod: pod.metadata.name, target });
  return R(`Forwarding from 127.0.0.1:${lp} -> ${target}\nForwarding from [::1]:${lp} -> ${target}\n[simulateur] la redirection reste active en arrière-plan : teste-la avec curl http://localhost:${lp}/…`);
};
// ---------------------------------------------------------------------------------- mises à jour d'objets
function getDeploy(S, o, ns, idx) {
  const t = o._[idx]; if (!t) return { err: 'error: you must specify the type of resource to update' };
  let kind, name;
  if (t.includes('/')) { [kind, name] = t.split('/'); } else { kind = t; name = o._[idx + 1]; }
  const kd = CT.kindOf(kind); if (!kd) return { err: `error: the server doesn't have a resource type "${kind}"` };
  if (!name) return { err: 'error: resource(s) were provided, but no name was specified' };
  const x = K.get(S.L, kd, CT.KINDS[kd].ns ? ns : null, name); if (!x) return { err: nf(kd, name) };
  return { x, kd, name, rest: o._.slice(t.includes('/') ? idx + 1 : idx + 2) };
}
KUBE.scale = (S, o, ns) => {
  const g = getDeploy(S, o, ns, 1); if (g.err) return E(g.err);
  if (o.replicas == null) return E('error: required flag(s) "replicas" not set');
  const f = forbid(S, o, 'patch', g.kd, ns, g.name); if (f) return E(f);
  g.x.spec.replicas = +o.replicas; CT.reconcile(S.L); ev(S, { t: 'scale', name: g.name, n: +o.replicas });
  return R(`${kref(g.kd)}/${g.name} scaled`);
};
KUBE.set = (S, o, ns) => {
  const L = S.L, what = o._[1];
  const g = getDeploy(S, o, ns, 2); if (g.err) return E(g.err);
  if (g.kd !== 'Deployment') return E(`error: ${what} n'est modélisé ici que pour les Deployments`);
  const f = forbid(S, o, 'patch', 'Deployment', ns, g.name); if (f) return E(f);
  const cs = g.x.spec.template.spec.containers;
  if (what === 'image') {
    let changed = false;
    for (const kv of g.rest) { const [cn, img] = kv.split('='); const c = cn === '*' ? cs : cs.filter(x => x.name === cn); if (!c.length) return E(`error: unable to find container named "${cn}"`); c.forEach(x => { if (x.image !== img) { x.image = img; changed = true; } }); }
    if (!g.rest.length) return E('error: at least one image update is required');
    CT.reconcile(L); ev(S, { t: 'set-image', name: g.name, image: cs[0].image });
    return R(changed ? `deployment.apps/${g.name} image updated` : `deployment.apps/${g.name} image updated (no change)`);
  }
  if (what === 'resources') {
    const tgt = o.c || o.container ? cs.filter(x => x.name === (o.c || o.container)) : cs;
    if (!tgt.length) return E(`error: unable to find container named "${o.c || o.container}"`);
    const parse = v => Object.fromEntries(String(v).split(',').map(x => x.split('=')));
    tgt.forEach(c => { c.resources = c.resources || {}; if (o.limits) c.resources.limits = Object.assign({}, c.resources.limits, parse(o.limits)); if (o.requests) c.resources.requests = Object.assign({}, c.resources.requests, parse(o.requests)); });
    const bad = tgt.find(c => c.resources.limits && c.resources.requests && memMi(c.resources.requests.memory) > memMi(c.resources.limits.memory));
    if (bad) return E(`error: failed to patch limit update to pod template Deployment.apps "${g.name}" is invalid: spec.template.spec.containers[0].resources.requests: Invalid value: "${bad.resources.requests.memory}": must be less than or equal to memory limit of ${bad.resources.limits.memory}`);
    CT.reconcile(L); ev(S, { t: 'set-resources', name: g.name });
    return R(`deployment.apps/${g.name} resource requirements updated`);
  }
  if (what === 'env') {
    const c = cs[0]; c.env = c.env || [];
    for (const kv of g.rest.concat(arr(o.e).concat(arr(o.env)))) { if (kv.endsWith('-')) c.env = c.env.filter(e => e.name !== kv.slice(0, -1)); else { const [k, ...v] = kv.split('='); const e = c.env.find(x => x.name === k); if (e) { e.value = v.join('='); delete e.valueFrom; } else c.env.push({ name: k, value: v.join('=') }); } }
    if (!c.env.length) delete c.env;
    CT.reconcile(L); ev(S, { t: 'set-env', name: g.name });
    return R(`deployment.apps/${g.name} env updated`);
  }
  return E(`error: unknown command "${what || ''}"\nSee 'kubectl set -h' for help and examples`);
};
function smp(live, patch) { // strategic merge patch : listes de conteneurs/env/ports fusionnées par « name »
  if (!isObj(live) || !isObj(patch)) return clone(patch);
  const out = clone(live);
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) { delete out[k]; continue; }
    if (Array.isArray(v) && Array.isArray(out[k]) && v.every(x => isObj(x) && x.name) && ['containers', 'env', 'ports', 'initContainers', 'volumes', 'volumeMounts'].includes(k)) { const res = out[k].slice(); v.forEach(x => { const i = res.findIndex(y => y.name === x.name); if (i >= 0) res[i] = smp(res[i], x); else res.push(clone(x)); }); out[k] = res; }
    else out[k] = isObj(v) && isObj(out[k]) ? smp(out[k], v) : clone(v);
  }
  return out;
}
KUBE.patch = (S, o, ns) => {
  const L = S.L, g = getDeploy(S, o, ns, 1); if (g.err) return E(g.err);
  const f = forbid(S, o, 'patch', g.kd, ns, g.name); if (f) return E(f);
  const raw = o.p || o.patch; if (!raw) return E('error: must specify --patch or --patch-file containing the contents of the patch');
  let p; try { p = /^\s*[[{]/.test(raw) ? JSON.parse(raw) : CT.yaml.parseAll(raw)[0]; } catch (e) { return E(`error: unable to parse "${raw}": yaml: line 1: did not find expected node content`); }
  const type = o.type || 'strategic';
  const before = JSON.stringify(g.x);
  let next = clone(g.x);
  if (type === 'json') {
    if (!Array.isArray(p)) return E('error: unable to parse "' + raw + '": json: cannot unmarshal object into Go value of type jsonpatch.Patch');
    for (const op of p) { const path = op.path.split('/').slice(1).map(x => x.replace(/~1/g, '/').replace(/~0/g, '~')); let cur = next; for (let i = 0; i < path.length - 1; i++) { cur = cur[/^\d+$/.test(path[i]) ? +path[i] : path[i]]; if (cur == null) return E(`The request is invalid: the server rejected our request due to an error in our request`); } const last = path[path.length - 1]; if (op.op === 'remove') { if (Array.isArray(cur)) cur.splice(+last, 1); else delete cur[last]; } else if (Array.isArray(cur) && last === '-') cur.push(op.value); else cur[/^\d+$/.test(last) && Array.isArray(cur) ? +last : last] = op.value; }
  } else next = type === 'merge' ? CT.util.merge(next, p) : smp(next, p);
  const unk = CT.admit(L, Object.assign({}, cleanObj(S, next), { status: undefined }), ns, '-', 'patch');
  if (unk && /strict decoding|invalid/.test(unk)) return E(unk.replace(/error when patching "-": /, ''));
  if (JSON.stringify(next) === before) return R(`${kref(g.kd)}/${g.name} patched (no change)`);
  K.put(L, next); CT.reconcile(L); ev(S, { t: 'patch', kind: g.kd, ns, name: g.name });
  return R(`${kref(g.kd)}/${g.name} patched`);
};
function labelLike(S, o, ns, field) {
  const L = S.L, g = getDeploy(S, o, ns, 1);
  if (g.err && !/Node|node/.test(o._[1] || '')) return E(g.err);
  let x = g.x, kd = g.kd, rest = g.rest;
  if ((o._[1] === 'node' || o._[1] === 'nodes' || o._[1] === 'no') && !x) { const nd = L.k8s.nodes.find(n => n.name === o._[2]); if (!nd) return E(nf('Node', o._[2])); x = { metadata: { labels: nd.labels, annotations: {} } }; kd = 'Node'; rest = o._.slice(3); }
  const f = forbid(S, o, 'patch', kd, ns, x.metadata.name); if (f) return E(f);
  const md = x.metadata; md[field] = md[field] || {};
  const warns = [];
  for (const kv of rest) {
    if (kv.endsWith('-')) { delete md[field][kv.slice(0, -1)]; continue; }
    const i = kv.indexOf('='); if (i < 0) return E(`error: at least one ${field === 'labels' ? 'label' : 'annotation'} update is required`);
    const k = kv.slice(0, i), v = kv.slice(i + 1);
    if (md[field][k] !== undefined && md[field][k] !== v && !o.overwrite) return E(`error: '${k}' already has a value (${md[field][k]}), and --overwrite is false`);
    if (field === 'labels' && !/^[A-Za-z0-9]([-A-Za-z0-9_.]*[A-Za-z0-9])?$/.test(v) && v !== '') return E(`The ${kd} "${md.name}" is invalid: metadata.labels: Invalid value: "${v}": a valid label must be an empty string or consist of alphanumeric characters, '-', '_' or '.', and must start and end with an alphanumeric character`);
    if (kd === 'Namespace' && /^pod-security\.kubernetes\.io\/enforce$/.test(k)) {
      if (!['privileged', 'baseline', 'restricted'].includes(v)) return E(`Error from server (Forbidden): namespaces "${md.name}" is forbidden: Invalid value: "${v}": must be one of privileged, baseline, restricted`);
      const viol = K.list(L, 'Pod', md.name).map(p => [p, CT.psaViolations(p.spec, v)]).filter(([, vv]) => vv.length);
      if (viol.length) { warns.push(`Warning: existing pods in namespace "${md.name}" violate the new PodSecurity enforce level "${v}:latest"`); const grp = {}; viol.forEach(([p, vv]) => { const k2 = vv.join(', '); (grp[k2] = grp[k2] || []).push(p.metadata.name); }); Object.entries(grp).forEach(([k2, ps]) => warns.push(`Warning: ${ps.slice(0, 3).join(', ')}${ps.length > 3 ? ' (and ' + (ps.length - 3) + ' other pods)' : ''}: ${k2}`)); }
    }
    md[field][k] = v;
  }
  if (kd === 'Deployment' && field === 'annotations') { /* change-cause lu par le contrôleur */ }
  CT.reconcile(L); ev(S, { t: field === 'labels' ? 'label' : 'annotate', kind: kd, name: md.name });
  return R(warns.concat([`${kd === 'Node' ? 'node' : kref(kd)}/${md.name} ${field === 'labels' ? 'labeled' : 'annotated'}`]).join('\n'));
}
KUBE.label = (S, o, ns) => labelLike(S, o, ns, 'labels');
KUBE.annotate = (S, o, ns) => labelLike(S, o, ns, 'annotations');
KUBE.expose = (S, o, ns) => {
  const g = getDeploy(S, o, ns, 1); if (g.err) return E(g.err);
  if (!o.port) { const p = dget(g.x, 'spec.template.spec.containers.0.ports.0.containerPort'); if (!p) return E(`error: couldn't find port via --port flag or introspection\nSee 'kubectl expose -h' for help and examples`); o.port = p; }
  const sel = g.kd === 'Deployment' ? g.x.spec.selector.matchLabels : g.x.metadata.labels;
  return created(S, o, ns, { apiVersion: 'v1', kind: 'Service', metadata: { name: o.name || g.name, namespace: ns, labels: g.x.metadata.labels }, spec: { type: o.type || 'ClusterIP', selector: sel, ports: [{ port: +o.port, targetPort: o['target-port'] ? (/^\d+$/.test(o['target-port']) ? +o['target-port'] : o['target-port']) : +o.port, protocol: o.protocol || 'TCP' }] } }, `service/${o.name || g.name}`).out.replace(/created$/, 'exposed') ? R(`service/${o.name || g.name} exposed`) : E('error');
};
KUBE.autoscale = (S, o, ns) => {
  const g = getDeploy(S, o, ns, 1); if (g.err) return E(g.err);
  if (!o.max) return E('error: --max=MAXPODS is required and must be at least 1, max: -1');
  const cpu = o['cpu-percent'] != null ? +o['cpu-percent'] : o.cpu ? parseInt(o.cpu, 10) : 80;
  const r = created(S, o, ns, { apiVersion: 'autoscaling/v2', kind: 'HorizontalPodAutoscaler', metadata: { name: o.name || g.name, namespace: ns }, spec: { scaleTargetRef: { apiVersion: 'apps/v1', kind: 'Deployment', name: g.name }, minReplicas: +(o.min || 1), maxReplicas: +o.max, metrics: [{ type: 'Resource', resource: { name: 'cpu', target: { type: 'Utilization', averageUtilization: cpu } } }] } });
  if (r.err) return r;
  CT.reconcile(S.L);
  return R(`horizontalpodautoscaler.autoscaling/${o.name || g.name} autoscaled`);
};
// ---------------------------------------------------------------------------------- déploiements progressifs
KUBE.rollout = (S, o, ns) => {
  const L = S.L, what = o._[1];
  const g = getDeploy(S, o, ns, 2); if (g.err) return E(g.err);
  if (g.kd !== 'Deployment') return E(`error: no rollout ${what} for ${g.kd}`);
  const d = g.x, name = g.name;
  if (what === 'status') {
    let st = CT.deployStatus(L, d);
    ev(S, { t: 'rollout-status', name, ok: st.complete });
    if (st.complete) return R(`deployment "${name}" successfully rolled out`, 0, { dt: 10 });
    const msgs = [];
    const w = s => `Waiting for deployment "${name}" rollout to finish: ${s}...`;
    if (st.updated < d.spec.replicas) msgs.push(w(`${st.updated} out of ${d.spec.replicas} new replicas have been updated`));
    else if (st.replicas > st.updated) msgs.push(w(`${st.replicas - st.updated} old replicas are pending termination`));
    const curReady = st.pods.filter(x => x.v.ready && st.cur && x.p.ownerRS === st.cur.metadata.name).length;
    msgs.push(w(`${curReady} of ${d.spec.replicas} updated replicas are available`));
    const timeout = o.timeout ? CT.parseDur(o.timeout) : null;
    const wait = timeout != null ? timeout : Math.max(0, (d.spec.progressDeadlineSeconds || 600) - (L.clock - (d.rolloutAt || L.clock)) + 1);
    L.clock += Math.min(wait, 900);
    st = CT.deployStatus(L, d);
    if (st.complete) return R(msgs.join('\n') + `\ndeployment "${name}" successfully rolled out`, 0, { dt: 5 });
    return { out: msgs.join('\n'), err: timeout != null ? `error: timed out waiting for the condition` : `error: deployment "${name}" exceeded its progress deadline`, code: 1, dt: 2 };
  }
  if (what === 'history') {
    const rs = CT.rsOf(L, d);
    if (o.revision) { const r = rs.find(x => x.revision === +o.revision); if (!r) return E(`error: unable to find the specified revision`); return R(`deployment.apps/${name} with revision #${r.revision}\nPod Template:\n  Labels:\tapp=${r.template.metadata.labels.app}\n\tpod-template-hash=${r.hash}\n` + (r.cause ? `  Annotations:\tkubernetes.io/change-cause: ${r.cause}\n` : '') + '  Containers:\n' + contBlock(r.template.spec.containers[0], 3).join('\n')); }
    ev(S, { t: 'rollout-history', name });
    return R(`deployment.apps/${name} \n` + table([['REVISION', 'CHANGE-CAUSE']].concat(rs.map(r => [r.revision, r.cause || '<none>'])), 2));
  }
  if (what === 'undo') {
    const f = forbid(S, o, 'patch', 'Deployment', ns, name); if (f) return E(f);
    const rs = CT.rsOf(L, d), st = CT.deployStatus(L, d), cur = st.cur;
    let tgt;
    if (o['to-revision'] != null && +o['to-revision'] !== 0) { tgt = rs.find(r => r.revision === +o['to-revision']); if (!tgt) return E(`error: unable to find specified revision ${o['to-revision']} in history`); }
    else tgt = rs.filter(r => r !== cur && r.revision < (cur ? cur.revision : 1e9)).sort((a, b) => b.revision - a.revision)[0];
    if (!tgt) return E(`error: no rollout history found for deployment "${name}"`);
    if (tgt === cur) return R(`deployment.apps/${name} skipped rollback (current template already matches revision ${tgt.revision})`);
    const t = clone(tgt.template); delete t.metadata.labels['pod-template-hash'];
    d.spec.template = t; CT.reconcile(L);
    ev(S, { t: 'rollout-undo', name, to: tgt.hash });
    return R(`deployment.apps/${name} rolled back`);
  }
  if (what === 'restart') {
    const t = d.spec.template; t.metadata = t.metadata || {}; t.metadata.annotations = Object.assign({}, t.metadata.annotations, { 'kubectl.kubernetes.io/restartedAt': new Date(L.clock * 1000).toISOString().replace('.000', '') });
    CT.reconcile(L); ev(S, { t: 'rollout-restart', name });
    return R(`deployment.apps/${name} restarted`);
  }
  if (what === 'pause' || what === 'resume') { d.spec.paused = what === 'pause'; return R(`deployment.apps/${name} ${what === 'pause' ? 'paused' : 'resumed'}`); }
  return E(`error: unknown command "${what || ''}"\nSee 'kubectl rollout -h' for help and examples`);
};
// ---------------------------------------------------------------------------------- nœuds
function nodeArg(S, o) { const n = o._[1]; const nd = S.L.k8s.nodes.find(x => x.name === n); return nd ? { nd } : { err: n ? nf('Node', n) : 'error: USAGE: cordon NODE [flags]' }; }
KUBE.cordon = (S, o) => { const r = nodeArg(S, o); if (r.err) return E(r.err); if (r.nd.unschedulable) return R(`node/${r.nd.name} already cordoned`); r.nd.unschedulable = true; ev(S, { t: 'cordon', node: r.nd.name }); return R(`node/${r.nd.name} cordoned`); };
KUBE.uncordon = (S, o) => { const r = nodeArg(S, o); if (r.err) return E(r.err); if (!r.nd.unschedulable) return R(`node/${r.nd.name} already uncordoned`); r.nd.unschedulable = false; CT.reconcile(S.L); return R(`node/${r.nd.name} uncordoned`); };
KUBE.drain = (S, o) => {
  const L = S.L, r = nodeArg(S, o); if (r.err) return E(r.err);
  const nd = r.nd, out = [];
  if (!nd.unschedulable) { nd.unschedulable = true; out.push(`node/${nd.name} cordoned`); } else out.push(`node/${nd.name} already cordoned`);
  const pods = K.list(L, 'Pod').filter(p => p.spec.nodeName === nd.name);
  const ds = pods.filter(p => p.owner === 'DaemonSet'), bare = pods.filter(p => !p.static && !p.ownerRS);
  if (ds.length && !o['ignore-daemonsets']) return { out: out.join('\n'), err: `error: unable to drain node "${nd.name}" due to error: cannot delete DaemonSet-managed Pods (use --ignore-daemonsets to ignore): ${ds.map(p => p.metadata.namespace + '/' + p.metadata.name).join(', ')}, continuing command...\nThere are pending nodes to be drained:\n ${nd.name}\ncannot delete DaemonSet-managed Pods (use --ignore-daemonsets to ignore): ${ds.map(p => p.metadata.namespace + '/' + p.metadata.name).join(', ')}`, code: 1 };
  if (bare.length && !o.force) return { out: out.join('\n'), err: `error: unable to drain node "${nd.name}" due to error: cannot delete Pods that declare no controller (use --force to override): ${bare.map(p => p.metadata.namespace + '/' + p.metadata.name).join(', ')}, continuing command...\nThere are pending nodes to be drained:\n ${nd.name}`, code: 1 };
  if (ds.length) out.push(`Warning: ignoring DaemonSet-managed Pods: ${ds.map(p => p.metadata.namespace + '/' + p.metadata.name).join(', ')}`);
  const todo = pods.filter(p => !p.static && p.owner !== 'DaemonSet');
  todo.forEach(p => out.push(`evicting pod ${p.metadata.namespace}/${p.metadata.name}`));
  const refused = [];
  for (const p of todo) { const e = CT.evict(L, p); if (e) refused.push([p, e]); else out.push(`pod/${p.metadata.name} evicted`); }
  ev(S, { t: 'drain', node: nd.name, ok: !refused.length });
  if (refused.length) {
    const errs = []; for (let i = 0; i < 3; i++) refused.forEach(([p, e]) => errs.push(`error when evicting pods/"${p.metadata.name}" -n "${p.metadata.namespace}" (will retry after 5s): ${e}`));
    return { out: out.concat(errs).join('\n'), err: `error: unable to drain node "${nd.name}" due to error: [${refused.map(([p]) => `error when evicting pods/"${p.metadata.name}" -n "${p.metadata.namespace}": global timeout reached: ${o.timeout || '1m0s'}`).join(', ')}], continuing command...\nThere are pending nodes to be drained:\n ${nd.name}`, code: 1, dt: 60 };
  }
  out.push(`node/${nd.name} drained`);
  return R(out.join('\n'), 0, { dt: 20 });
};
KUBE.taint = (S, o) => {
  const L = S.L, nd = L.k8s.nodes.find(x => x.name === o._[2]); if (!nd) return E(nf('Node', o._[2]));
  const out = [];
  for (const t of o._.slice(3)) {
    const rm = t.endsWith('-'), m = t.replace(/-$/, '').match(/^([^=:]+)(?:=([^:]*))?(?::(NoSchedule|PreferNoSchedule|NoExecute))?$/);
    if (!m) return E(`error: invalid taint spec: ${t}, unknown taint effect`);
    if (rm) { const before = nd.taints.length; nd.taints = nd.taints.filter(x => !(x.key === m[1] && (!m[3] || x.effect === m[3]))); if (before === nd.taints.length) return E(`error: taint "${t.replace(/-$/, '')}" not found`); out.push(`node/${nd.name} untainted`); }
    else { if (!m[3]) return E(`error: invalid taint spec: ${t}, unknown taint effect`); nd.taints.push({ key: m[1], value: m[2], effect: m[3] }); out.push(`node/${nd.name} tainted`); }
  }
  CT.reconcile(L);
  return R(out.join('\n'));
};
KUBE.top = (S, o, ns) => {
  const L = S.L, what = o._[1];
  if (what === 'nodes' || what === 'node' || what === 'no') return R(table([['NAME', 'CPU(cores)', 'CPU(%)', 'MEMORY(bytes)', 'MEMORY(%)']].concat(L.k8s.nodes.map(nd => { const ps = K.list(L, 'Pod').filter(p => p.spec.nodeName === nd.name).map(p => CT.podView(L, p)); const c = ps.reduce((a, v) => a + v.cpu, 0) + 180, m = ps.reduce((a, v) => a + v.mem, 0) + 900; return [nd.name, c + 'm', Math.round(c / nd.cpu * 100) + '%', Math.round(m) + 'Mi', Math.round(m / nd.mem * 100) + '%']; })), 3));
  if (what === 'pods' || what === 'pod' || what === 'po') {
    let ps = K.list(L, 'Pod', o.A ? null : ns); if (o.l) { const s = selParse(o.l); ps = ps.filter(p => s(p.metadata.labels)); }
    const rows = ps.map(p => [p, CT.podView(L, p)]).filter(([, v]) => v.cstate === 'Running' || v.last);
    ev(S, { t: 'top', ns });
    if (!rows.length) return E(`error: Metrics not available for pod ${ns}, age: 0s`);
    return R(table([(o.A ? ['NAMESPACE'] : []).concat(['NAME', 'CPU(cores)', 'MEMORY(bytes)'])].concat(rows.map(([p, v]) => (o.A ? [p.metadata.namespace] : []).concat([p.metadata.name, Math.max(1, v.cpu + (v.cpu > 20 ? CT.util.h32(p.metadata.name) % 21 - 10 : 0)) + 'm', Math.round(v.mem + (v.mem > 40 ? CT.util.h32(p.metadata.name + 'm') % 17 - 8 : 0)) + 'Mi']))), 3));
  }
  return E('error: unknown command "' + (what || '') + '"\nAvailable Commands:\n  node        Display resource (CPU/memory) usage of nodes\n  pod         Display resource (CPU/memory) usage of pods');
};
// ---------------------------------------------------------------------------------- autorisations, aide, attente
KUBE.auth = (S, o, ns) => {
  const L = S.L;
  if (o._[1] === 'whoami') return R(table([['ATTRIBUTE', 'VALUE'], ['Username', o.as || L.k8s.user], ['Groups', '[' + (o.as ? [] : L.k8s.groups).concat(['system:authenticated']).join(' ') + ']']], 3));
  if (o._[1] !== 'can-i') return E(`error: unknown command "${o._[1] || ''}"`);
  const w = who(S, o);
  if (o.list) { const rows = [['Resources', 'Non-Resource URLs', 'Resource Names', 'Verbs']]; const pls = ['pods', 'deployments.apps', 'replicasets.apps', 'services', 'configmaps', 'secrets', 'ingresses.networking.k8s.io', 'networkpolicies.networking.k8s.io', 'serviceaccounts']; pls.forEach(pl => { const verbs = ['get', 'list', 'watch', 'create', 'update', 'patch', 'delete'].filter(v => CT.canI(L, w, v, pl.split('.')[0], ns)); if (verbs.length) rows.push([pl, '[]', '[]', '[' + verbs.join(' ') + ']']); }); rows.push(['selfsubjectreviews.authentication.k8s.io', '[]', '[]', '[create]'], ['selfsubjectaccessreviews.authorization.k8s.io', '[]', '[]', '[create]']); return R(table(rows, 3)); }
  const [verb, res0] = o._.slice(2); if (!verb || !res0) return E('error: you must specify two arguments: verb resource or verb resource/resourceName.\nSee \'kubectl auth can-i -h\' for help and examples');
  let [res, rname] = res0.split('/'); if (!CT.kindOf(res) && res0.includes('/') && !['log', 'exec', 'scale'].includes(rname)) return E(`Warning: the server doesn't have a resource type '${res}'`);
  if (['log', 'exec', 'scale', 'status'].includes(rname)) { res = res0; rname = null; }
  const ok = CT.canI(L, w, verb, res, o.A ? null : ns, rname);
  ev(S, { t: 'can-i', who: w.name || 'quentin', verb, res: res0, ns, ok });
  return ok ? R('yes') : { out: 'no', code: 1 };
};
const EXPLAIN = {
  'deployment.spec.strategy': 'GROUP:      apps\nKIND:       Deployment\nVERSION:    v1\n\nFIELD: strategy <DeploymentStrategy>\n\nDESCRIPTION:\n    The deployment strategy to use to replace existing pods with new ones.\n\nFIELDS:\n  rollingUpdate\t<RollingUpdateDeployment>\n    Rolling update config params. Present only if DeploymentStrategyType =\n    RollingUpdate.\n\n  type\t<string>\n  enum: Recreate, RollingUpdate\n    Type of deployment. Can be "Recreate" or "RollingUpdate". Default is\n    RollingUpdate.',
  'pod.spec.containers.readinessprobe': 'KIND:       Pod\nVERSION:    v1\n\nFIELD: readinessProbe <Probe>\n\nDESCRIPTION:\n    Periodic probe of container service readiness. Container will be removed\n    from service endpoints if the probe fails. Cannot be updated.',
  'pod.spec.securitycontext': 'KIND:       Pod\nVERSION:    v1\n\nFIELD: securityContext <PodSecurityContext>\n\nDESCRIPTION:\n    SecurityContext holds pod-level security attributes and common container\n    settings. Optional: Defaults to empty.  See type description for default\n    values of each field.\n\nFIELDS:\n  fsGroup\t<integer>\n  runAsGroup\t<integer>\n  runAsNonRoot\t<boolean>\n  runAsUser\t<integer>\n  seccompProfile\t<SeccompProfile>\n  supplementalGroups\t<[]integer>',
  'networkpolicy.spec': 'GROUP:      networking.k8s.io\nKIND:       NetworkPolicy\nVERSION:    v1\n\nFIELD: spec <NetworkPolicySpec>\n\nFIELDS:\n  egress\t<[]NetworkPolicyEgressRule>\n  ingress\t<[]NetworkPolicyIngressRule>\n  podSelector\t<LabelSelector> -required-\n  policyTypes\t<[]string>',
};
KUBE.explain = (S, o) => { const k = String(o._[1] || '').toLowerCase().replace(/^deployments?/, 'deployment').replace(/^pods?/, 'pod').replace(/^(netpol|networkpolicies)/, 'networkpolicy'); const hit = EXPLAIN[k] || EXPLAIN[k.replace('.template.spec', '.spec')]; return hit ? R(hit) : R(`[simulateur] documentation de « ${o._[1] || ''} » non embarquée. Champs documentés ici : ${Object.keys(EXPLAIN).join(', ')}`); };
KUBE.wait = (S, o, ns) => {
  const L = S.L, cond = String(o.for || ''), g = getDeploy(S, o, ns, 1); if (g.err) return E(g.err);
  if (g.kd === 'Deployment' && /condition=available/i.test(cond)) { const st = CT.deployStatus(L, g.x); if (st.ready >= g.x.spec.replicas) return R(`deployment.apps/${g.name} condition met`); return { err: `error: timed out waiting for the condition on deployments/${g.name}`, code: 1, dt: CT.parseDur(o.timeout || '30s') || 30 }; }
  return E(`error: condition ${cond} non modélisée (utilise --for=condition=Available sur un Deployment)`);
};
KUBE.expose = (S, o, ns) => {
  const g = getDeploy(S, o, ns, 1); if (g.err) return E(g.err);
  let port = o.port; if (!port) { port = dget(g.x, 'spec.template.spec.containers.0.ports.0.containerPort'); if (!port) return E(`error: couldn't find port via --port flag or introspection\nSee 'kubectl expose -h' for help and examples`); }
  const sel = g.kd === 'Deployment' ? g.x.spec.selector.matchLabels : g.x.metadata.labels;
  const tp = o['target-port'] ? (/^\d+$/.test(o['target-port']) ? +o['target-port'] : o['target-port']) : +port;
  const r = created(S, o, ns, { apiVersion: 'v1', kind: 'Service', metadata: { name: o.name || g.name, namespace: ns, labels: g.x.metadata.labels }, spec: { type: o.type || 'ClusterIP', selector: sel, ports: [{ port: +port, targetPort: tp, protocol: o.protocol || 'TCP' }] } });
  return r.err ? r : R(r.out.replace(/ created/, ' exposed'));
};

// =====================================================================================  helm
const HELM_VALS = ['-n', '--namespace', '-f', '--values', '--set', '--set-string', '--version', '--timeout', '-o', '--output', '--max', '--revision'];
function ansic(t) { const d = new Date(t * 1000), D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], p = n => String(n).padStart(2, '0'); return `${D[d.getUTCDay()]} ${M[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, ' ')} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} ${d.getUTCFullYear()}`; }
function helmDate(t) { return new Date(t * 1000).toISOString().replace('T', ' ').replace(/\.\d+Z$/, '.' + String(t % 1000).padStart(3, '0') + '412 +0000 UTC'); }
function setPath(obj, path, raw, str) { let v = raw; if (!str) { if (/^(true|false)$/.test(raw)) v = raw === 'true'; else if (/^-?\d+$/.test(raw)) v = +raw; else if (raw === 'null') v = null; } const ks = path.split(/(?<!\\)\./).map(k => k.replace(/\\\./g, '.')); let c = obj; ks.slice(0, -1).forEach(k => { if (!isObj(c[k])) c[k] = {}; c = c[k]; }); c[ks[ks.length - 1]] = v; }
function helm(S, a, stdin) {
  const L = S.L, o = opts(a, HELM_VALS), sub = o._[0], ns = o.n || o.namespace || L.k8s.ns, H = L.helm;
  if (!sub || sub === 'help') return R('The Kubernetes package manager\n\nUsage:\n  helm [command]\n\nAvailable Commands:\n  get         download extended information of a named release\n  history     fetch release history\n  install     install a chart\n  list        list releases\n  repo        add, list, remove, update, and index chart repositories\n  rollback    roll back a release to a previous revision\n  search      search for a keyword in charts\n  show        show information of a chart\n  status      display the status of the named release\n  uninstall   uninstall a release\n  upgrade     upgrade a release\n  version     print the helm version information');
  if (sub === 'version') return R('version.BuildInfo{Version:"v4.0.4", GitCommit:"8650e1dad9e6ae38b41f60b712af9218a0d8cc11", GitTreeState:"clean", GoVersion:"go1.25.5", KubeClientVersion:"v1.34"}');
  const rel = name => H.rel[ns + '/' + name];
  const chartOf = ref => { const [repo, ch] = String(ref).split('/'); if (!ch) return { err: `Error: INSTALLATION FAILED: non-absolute URLs should be in form of repo_name/path_to_chart, got: ${ref}` }; if (!H.repos.some(r => r.name === repo)) return { err: `Error: repo ${repo} not found` }; const c = CT.CHARTS[ref]; if (!c) return { err: `Error: chart "${ch}" matching  not found in ${repo} index. (try 'helm repo update'): no chart name found` }; if (!H.repos.find(r => r.name === repo).updated) return { err: `Error: no cached repo found. (try 'helm repo update'): open /home/quentin/.cache/helm/repository/${repo}-index.yaml: no such file or directory` }; return { c, repo, ch }; };
  if (sub === 'repo') {
    const s2 = o._[1];
    if (s2 === 'add') { const [, , name, url] = o._; if (!name || !url) return E('Error: "helm repo add" requires 2 arguments\n\nUsage:  helm repo add [NAME] [URL] [flags]'); const known = Object.entries(CT.CHARTS).find(([k, v]) => v.url.replace(/\/$/, '') === url.replace(/\/$/, '')); if (!known) return E(`Error: looks like "${url}" is not a valid chart repository or cannot be reached: failed to fetch ${url.replace(/\/$/, '')}/index.yaml : 404 Not Found`); if (H.repos.some(r => r.name === name)) return R(`"${name}" already exists with the same configuration, skipping`); H.repos.push({ name, url, updated: true }); ev(S, { t: 'helm-repo-add', name }); return R(`"${name}" has been added to your repositories`); }
    if (s2 === 'update' || s2 === 'up') { if (!H.repos.length) return E('Error: no repositories found. You must add one before updating'); H.repos.forEach(r => { r.updated = true; }); ev(S, { t: 'helm-repo-update' }); return R('Hang tight while we grab the latest from your chart repositories...\n' + H.repos.map(r => `...Successfully got an update from the "${r.name}" chart repository`).join('\n') + '\nUpdate Complete. ⎈Happy Helming!⎈', 0, { dt: 4 }); }
    if (s2 === 'list' || s2 === 'ls') return H.repos.length ? R(table([['NAME', 'URL']].concat(H.repos.map(r => [r.name, r.url])), 2)) : E('Error: no repositories to show');
    if (s2 === 'remove' || s2 === 'rm') { H.repos = H.repos.filter(r => r.name !== o._[2]); return R(`"${o._[2]}" has been removed from your repositories`); }
    return E(`Error: unknown command "${s2}" for "helm repo"`);
  }
  if (sub === 'search') {
    const kw = o._[2] || ''; if (o._[1] !== 'repo') return E('Error: unknown command "' + (o._[1] || '') + '" for "helm search"');
    if (!H.repos.length) return E('Error: no repositories configured');
    const rows = [['NAME', 'CHART VERSION', 'APP VERSION', 'DESCRIPTION']];
    Object.entries(CT.CHARTS).filter(([k]) => H.repos.some(r => r.name === k.split('/')[0] && CT.CHARTS[k].url === r.url || r.name === k.split('/')[0]) && k.includes(kw)).forEach(([k, c]) => (o.versions ? c.versions : c.versions.slice(0, 1)).forEach(v => rows.push([k, v[0], v[1], c.desc])));
    return rows.length > 1 ? R(table(rows, 2)) : R('No results found');
  }
  if (sub === 'list' || sub === 'ls') {
    const list = Object.values(H.rel).filter(r => o.A || o['all-namespaces'] || r.ns === ns);
    return R(table([['NAME', 'NAMESPACE', 'REVISION', 'UPDATED', 'STATUS', 'CHART', 'APP VERSION']].concat(list.map(r => [r.name, r.ns, r.rev, helmDate(r.updated), r.status, r.chart + '-' + r.version, r.app]))));
  }
  if (sub === 'status') { const r = rel(o._[1]); if (!r) return E('Error: release: not found'); ev(S, { t: 'helm-status', name: r.name }); return R(`NAME: ${r.name}\nLAST DEPLOYED: ${ansic(r.updated)}\nNAMESPACE: ${r.ns}\nSTATUS: ${r.status}\nREVISION: ${r.rev}\nTEST SUITE: None\nNOTES:\n${r.name} with docker.io/traefik:${r.app} has been deployed successfully on ${r.ns} namespace !`); }
  if (sub === 'history' || sub === 'hist') { const r = rel(o._[1]); if (!r) return E('Error: release: not found'); ev(S, { t: 'helm-history', name: r.name }); return R(table([['REVISION', 'UPDATED', 'STATUS', 'CHART', 'APP VERSION', 'DESCRIPTION']].concat(r.hist.map(h => [h.rev, ansic(h.updated), h.status, h.chart, h.app, h.desc])), 1)); }
  if (sub === 'get') { const r = rel(o._[2]); if (!r) return E('Error: release: not found'); if (o._[1] !== 'values') return E(`[simulateur] seul « helm get values » est modélisé`); ev(S, { t: 'helm-get-values', name: r.name }); const v = o.all || o.a ? CT.util.merge(CT.CHARTS['traefik/traefik'].defaults, r.values) : r.values; return R((o.all || o.a ? 'COMPUTED VALUES:\n' : 'USER-SUPPLIED VALUES:\n') + CT.yaml.dump(v).replace(/\n$/, '')); }
  if (sub === 'show' || sub === 'inspect') { const c = chartOf(o._[2]); if (c.err) return E(c.err.replace('INSTALLATION FAILED: ', '')); return R(CT.yaml.dump(c.c.defaults).replace(/\n$/, '')); }
  if (sub === 'upgrade' || sub === 'install') {
    const name = o._[1], ref = o._[2];
    if (!name || !ref) return E(`Error: "helm ${sub}" requires 2 arguments\n\nUsage:  helm ${sub} [RELEASE] [CHART] [flags]`);
    const r = rel(name);
    if (sub === 'upgrade' && !r && !o.install) return E(`Error: UPGRADE FAILED: "${name}" has no deployed releases`);
    if (sub === 'install' && r) return E('Error: INSTALLATION FAILED: cannot re-use a name that is still in use');
    const c = chartOf(ref); if (c.err) return E(c.err.replace('INSTALLATION FAILED', sub === 'upgrade' ? 'UPGRADE FAILED' : 'INSTALLATION FAILED'));
    const ver = o.version ? c.c.versions.find(v => v[0] === String(o.version)) : c.c.versions[0];
    if (!ver) return E(`Error: chart "${c.ch}" matching ${o.version} not found in ${c.repo} index. (try 'helm repo update'): no chart version found for ${c.ch}-${o.version}`);
    if (c.ch !== 'traefik') return E('[simulateur] seule la release traefik est modélisée sur ce cluster');
    let values = o['reuse-values'] && r ? clone(r.values) : o['reset-then-reuse-values'] && r ? clone(r.values) : {};
    for (const f of arr(o.f).concat(arr(o.values))) { const t = FS.read(L, S.host, FS.norm(f, S.cwd)); if (t == null) return E(`Error: open ${f}: no such file or directory`); let y; try { y = CT.yaml.parseAll(t)[0] || {}; } catch (e) { return E(`Error: failed to parse ${f}: error converting YAML to JSON: ${e.message}`); } values = CT.util.merge(values, y); }
    for (const s of arr(o.set)) String(s).split(',').forEach(kv => { const i = kv.indexOf('='); setPath(values, kv.slice(0, i), kv.slice(i + 1)); });
    for (const s of arr(o['set-string'])) String(s).split(',').forEach(kv => { const i = kv.indexOf('='); setPath(values, kv.slice(0, i), kv.slice(i + 1), true); });
    if (o['dry-run']) return R(`Release "${name}" has been upgraded. Happy Helming!\nNAME: ${name}\nNAMESPACE: ${ns}\nSTATUS: pending-upgrade\nREVISION: ${(r ? r.rev : 0) + 1}\nTEST SUITE: None\nHOOKS:\nMANIFEST:\n---\n# Source: traefik/templates/deployment.yaml\n(… manifestes rendus …)`);
    const R2 = r || (H.rel[ns + '/' + name] = { name, ns, chart: c.ch, hist: [], rev: 0 });
    R2.hist.forEach(h => { if (h.status === 'deployed') h.status = 'superseded'; });
    R2.rev += 1; R2.version = ver[0]; R2.app = ver[1]; R2.values = values; R2.status = 'deployed'; R2.updated = L.clock;
    R2.hist.push({ rev: R2.rev, updated: L.clock, status: 'deployed', chart: c.ch + '-' + ver[0], app: ver[1], desc: r ? 'Upgrade complete' : 'Install complete' });
    CT.helmApply(L, R2);
    ev(S, { t: 'helm-upgrade', name, rev: R2.rev, reuse: !!o['reuse-values'], files: arr(o.f).concat(arr(o.values)).length });
    const lost = r && !o['reuse-values'] && !o['reset-then-reuse-values'] && !arr(o.f).concat(arr(o.values)).length && Object.keys(r.values || {}).some(k => !(k in values));
    return R(`Release "${name}" has been upgraded. Happy Helming!\nNAME: ${name}\nLAST DEPLOYED: ${ansic(L.clock)}\nNAMESPACE: ${ns}\nSTATUS: deployed\nREVISION: ${R2.rev}\nTEST SUITE: None\nNOTES:\n${name} with docker.io/traefik:${ver[1]} has been deployed successfully on ${ns} namespace !`, 0, { dt: 15, lost });
  }
  if (sub === 'rollback') {
    const r = rel(o._[1]); if (!r) return E('Error: release: not found');
    const to = o._[2] ? +o._[2] : r.rev - 1; const h = r.hist.find(x => x.rev === to);
    if (!h || !h.values && to !== 1) { if (!h) return E(`Error: release has no ${to} version`); }
    const prevVals = h.values || (to === 1 ? CT.yaml.parseAll(FS.read(L, 'bastion', HOME + '/helm/traefik-values.yaml'))[0] : r.values);
    r.hist.forEach(x => { if (x.status === 'deployed') x.status = 'superseded'; });
    r.rev += 1; r.values = clone(prevVals); r.version = h.chart.replace(/^traefik-/, ''); r.app = h.app; r.updated = L.clock;
    r.hist.push({ rev: r.rev, updated: L.clock, status: 'deployed', chart: h.chart, app: h.app, desc: 'Rollback to ' + to, values: clone(prevVals) });
    CT.helmApply(L, r); ev(S, { t: 'helm-rollback', name: r.name, to });
    return R('Rollback was a success! Happy Helming!');
  }
  if (sub === 'uninstall' || sub === 'delete') return E('[simulateur] désinstaller l\'ingress de production n\'est pas autorisé dans ce scénario.');
  return E(`Error: unknown command "${sub}" for "helm"\nRun 'helm --help' for usage.`);
}

// =====================================================================================  complétion, coloration, onglets
const TOP = { build01: ['docker', 'podman', 'trivy', 'curl', 'cat', 'ls', 'cd', 'pwd', 'mkdir', 'rm', 'cp', 'mv', 'touch', 'head', 'tail', 'grep', 'wc', 'echo', 'base64', 'tree', 'clear', 'history', 'help', 'export', 'env', 'host'], bastion: ['kubectl', 'helm', 'curl', 'cat', 'ls', 'cd', 'pwd', 'mkdir', 'rm', 'cp', 'touch', 'head', 'tail', 'grep', 'wc', 'echo', 'base64', 'clear', 'history', 'help', 'export', 'host'] };
const SUBS = {
  docker: ['run', 'ps', 'images', 'image', 'container', 'logs', 'exec', 'inspect', 'stop', 'start', 'restart', 'rm', 'rmi', 'pull', 'push', 'tag', 'build', 'login', 'logout', 'network', 'volume', 'compose', 'system', 'stats', 'history', 'version', 'info'],
  kubectl: ['get', 'describe', 'apply', 'create', 'delete', 'logs', 'exec', 'run', 'scale', 'set', 'rollout', 'label', 'annotate', 'patch', 'expose', 'autoscale', 'cordon', 'uncordon', 'drain', 'taint', 'top', 'auth', 'config', 'version', 'cluster-info', 'explain', 'wait', 'port-forward', 'api-resources', 'edit'],
  helm: ['repo', 'search', 'list', 'status', 'history', 'get', 'show', 'upgrade', 'install', 'rollback', 'version'],
  trivy: ['image'], 'docker compose': ['up', 'down', 'ps', 'logs', 'config', 'exec', 'restart', 'stop', 'pull', 'ls'], 'docker network': ['ls', 'create', 'inspect', 'connect', 'disconnect', 'rm', 'prune'], 'docker volume': ['ls', 'create', 'inspect', 'rm', 'prune'], 'docker system': ['df', 'prune', 'info'], 'docker image': ['ls', 'rm', 'inspect', 'history', 'tag', 'pull', 'push', 'build', 'prune'], 'docker container': ['ls', 'rm', 'inspect', 'logs', 'stop', 'start', 'restart', 'run', 'exec', 'prune'],
  'kubectl rollout': ['status', 'history', 'undo', 'restart', 'pause', 'resume'], 'kubectl create': ['namespace', 'deployment', 'configmap', 'secret', 'serviceaccount', 'role', 'rolebinding', 'clusterrole', 'clusterrolebinding', 'poddisruptionbudget', 'ingress', 'service'], 'kubectl set': ['image', 'resources', 'env'], 'kubectl auth': ['can-i', 'whoami'], 'kubectl config': ['get-contexts', 'current-context', 'use-context', 'set-context', 'view'], 'kubectl top': ['pods', 'nodes'], 'helm repo': ['add', 'update', 'list', 'remove'], 'helm get': ['values'], 'helm search': ['repo'],
};
const RTYPES = ['pods', 'deployments', 'replicasets', 'services', 'ingresses', 'configmaps', 'secrets', 'serviceaccounts', 'namespaces', 'nodes', 'networkpolicies', 'roles', 'rolebindings', 'clusterroles', 'clusterrolebindings', 'hpa', 'pdb', 'endpoints', 'events', 'all', 'deploy', 'svc', 'ing', 'cm', 'ns', 'sa', 'netpol', 'po', 'rs'];
function complete(S, line) {
  const L = S.L, m = line.match(/^(.*?)(\S*)$/), before = m[1], word = m[2], words = before.trim().split(/\s+/).filter(Boolean);
  let cands = [];
  if (!words.length) cands = TOP[S.host] || [];
  else if (/\//.test(word) || /^(-f|--filename|-f=|--env-file|--cert|--key|cat|cd|ls|rm|head|tail|cp|mv|grep|tree|base64|touch)$/.test(words[words.length - 1]) || word.startsWith('.') || word.startsWith('~')) {
    const raw = word.replace(/^~/, HOME), dir = raw.includes('/') ? raw.slice(0, raw.lastIndexOf('/') + 1) : '', p = FS.norm(dir || '.', S.cwd);
    cands = FS.list(L, S.host, p).filter(n => !n.startsWith('.') || raw.slice(dir.length).startsWith('.')).map(n => (word.startsWith('~') ? word.slice(0, word.lastIndexOf('/') + 1) : dir) + n + (FS.get(L, S.host, p + (p === '/' ? '' : '/') + n).dir ? '/' : ''));
  } else {
    const key2 = words.slice(0, 2).join(' '), key1 = words[0];
    if (words.length === 1 && SUBS[key1]) cands = SUBS[key1];
    else if (words.length === 2 && SUBS[key2]) cands = SUBS[key2];
    else if (key1 === 'kubectl' && ['get', 'describe', 'delete', 'edit', 'label', 'annotate', 'patch', 'scale', 'expose'].includes(words[1])) {
      if (words.length === 2) cands = RTYPES;
      else { const kd = CT.kindOf(words[2]); const ns = (line.match(/(?:-n|--namespace)[ =](\S+)/) || [])[1] || L.k8s.ns; if (kd) cands = (kd === 'Node' ? L.k8s.nodes.map(n => ({ metadata: { name: n.name } })) : K.list(L, kd, ns)).map(x => x.metadata.name); }
    }
    else if (key1 === 'kubectl' && ['logs', 'exec'].includes(words[1])) { const ns = (line.match(/(?:-n|--namespace)[ =](\S+)/) || [])[1] || L.k8s.ns; cands = K.list(L, 'Pod', ns).map(p => p.metadata.name).concat(K.list(L, 'Deployment', ns).map(d => 'deploy/' + d.metadata.name)); }
    else if (key1 === 'kubectl' && ['cordon', 'uncordon', 'drain', 'taint'].includes(words[1])) cands = L.k8s.nodes.map(n => n.name).concat(words[1] === 'taint' ? ['nodes'] : []);
    else if (key1 === 'kubectl' && words[1] === 'rollout' && words.length >= 3) { const ns = (line.match(/(?:-n|--namespace)[ =](\S+)/) || [])[1] || L.k8s.ns; cands = K.list(L, 'Deployment', ns).map(d => 'deployment/' + d.metadata.name); }
    else if (/^(-n|--namespace)$/.test(words[words.length - 1])) cands = K.list(L, 'Namespace').map(n => n.metadata.name);
    else if ((key1 === 'docker' || key1 === 'podman') && ['logs', 'exec', 'stop', 'start', 'restart', 'rm', 'inspect'].includes(words[1])) cands = (key1 === 'podman' ? L.podman : L.docker.build01).containers.map(c => c.name);
    else if ((key1 === 'docker' || key1 === 'trivy') && ['rmi', 'push', 'tag', 'history', 'image', 'run'].includes(words[words.length - 1])) cands = L.docker.build01.images.flatMap(i => i.tags);
  }
  if (word.startsWith('-')) cands = ['--namespace', '--output', '--selector', '--all-namespaces', '--dry-run=client', '--replicas', '--image', '--from-literal', '--detach', '--publish', '--name', '--restart', '--env-file', '--volume', '--network', '--tag', '--severity', '--ignore-unfixed', '--ignore-daemonsets', '--delete-emptydir-data', '--reuse-values', '--values', '--set', '--version', '--password-stdin', '--username', '--to-revision', '--overwrite', '--show-labels', '--previous', '--min-available', '--cpu-percent'];
  const hits = [...new Set(cands)].filter(c => c.startsWith(word));
  if (!hits.length) return null;
  if (hits.length === 1) return before + hits[0] + (hits[0].endsWith('/') ? '' : ' ');
  let p = hits[0]; for (const h of hits) while (!h.startsWith(p)) p = p.slice(0, -1);
  return p.length > word.length ? before + p : null;
}
function classify(line) {
  if (/^(Error|error:|ERROR|docker: |FATAL|bash: |curl: \(|wget: |npm error|Error from server|.*\bis forbidden\b)/.test(line) || /^\s*✘/.test(line)) return 'err';
  if (/^(Warning|WARNING|WARN\[|\s+\d+ warnings? found| - (SecretsUsed|JSONArgs|FromAs))/.test(line) || /CrashLoopBackOff|OOMKilled|ImagePullBackOff|ErrImagePull|CreateContainerConfigError|unhealthy|\bPending\b|SchedulingDisabled|Exited \(/.test(line)) return 'pb';
  if (/(created|configured|deleted|labeled|annotated|patched|scaled|rolled back|restarted|cordoned|drained|evicted|exposed|autoscaled|image updated|env updated|resource requirements updated|successfully rolled out|Login Succeeded|has been upgraded|has been added|Rollback was a success|Successfully|condition met)\b/.test(line) || /^\s*✔/.test(line) || /\(healthy\)/.test(line) || /^\s*=> naming to/.test(line)) return 'okk';
  if (/^(NAME|CONTAINER ID|REPOSITORY|NAMESPACE|REVISION|TYPE|IMAGE|DRIVER|NETWORK ID)\s/.test(line)) return 'sys';
  if (/^\s*=> (CACHED|\[)/.test(line) || /unchanged$/.test(line)) return 'chg';
  return null;
}
function tabInfo(L, host) {
  if (host === 'build01') { const run = L.docker.build01.containers.filter(c => c.state === 'running').length; return { ok: true, label: `Docker 29 · ${run} conteneur${run > 1 ? 's' : ''} actif${run > 1 ? 's' : ''}` }; }
  const bad = K.list(L, 'Pod').filter(p => { const v = CT.podView(L, p); return !v.ready && v.status !== 'Terminating'; }).length;
  return { ok: !bad, label: `aurora-prod/${L.k8s.ns}${bad ? ' · ' + bad + ' pod' + (bad > 1 ? 's' : '') + ' en échec' : ''}` };
}

G.ENGINE = CT.engine = {
  createLab: CT.createLab,
  api: CT.api,
  snapshot: L => CT.snapshot(L),
  restore: (spec, snap) => CT.restore(spec, snap),
  session, prompt, exec, complete, classify, tabInfo,
  help: () => 'Tape « help » pour la liste des commandes disponibles sur cet hôte.',
  noHelpKey: true,
  termBanner: 'bash 5.2 · Debian 13. « help » liste les commandes, Tab complète, ↑ ↓ parcourent l\'historique.',
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

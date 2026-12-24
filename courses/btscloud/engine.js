/* Uptime · Cloud et conteneurs (BTS SIO SISR) — terminal et adaptateur G.ENGINE. Le poste de l'apprenant pilote le cloud (az) et ouvre des
   connexions SSH vers srv-docker et les machines louées ; docker exec ouvre un shell dans un conteneur. Les commandes propres à Docker et à
   Azure sont dans engine-docker.js et engine-az.js, chargés après ce fichier. */
(function (G) {
'use strict';

const X = G.BCL; if (!X || !X.newEngine) throw new Error('btscloud : sim.js et sim-docker.js doivent être chargés avant engine.js');
const FS = X.fs, { hex, table, dSize } = X.util, { same } = X;
const R = (out, code, extra) => Object.assign({ out: out == null ? '' : out, code: code || 0 }, extra || {}), E = (err, aide, code, extra) => typeof aide === 'number' ? Object.assign({ err, code: aide }, code || {}) : Object.assign({ err, aide, code: code == null ? 1 : code }, extra || {});
const X2 = X.sh = { R, E, SH: {} };
const ev = (S, t, o) => typeof t === 'object' ? X.ev(S.L, t.t, Object.assign({ host: S.host }, t)) : X.ev(S.L, t, Object.assign({ host: S.host }, o || {}));

// =====================================================================================  session : une pile de cadres (poste, puis machine jointe par SSH, puis conteneur)
function frame(L, host, user) { const h = L.hosts[host], home = '/home/' + user; if (!h.fs[home]) h.fs[home] = { dir: true }; return { kind: 'host', host, user, home, cwd: home, boots: h.boots, groups: h.groups.slice(), env: { HOME: home, USER: user, HOSTNAME: h.name, SHELL: '/bin/bash', LANG: 'fr_FR.UTF-8', PATH: '/usr/local/bin:/usr/bin:/bin' } }; }
function session(L, name) {
  L.R = L.R || {}; L.R[name] = { out: [] }; const key = L.hosts[name] ? name : 'poste', S = { L, name, st: [frame(L, key, L.hosts[key].user)], ask: null, here: null, cont: '', hist: [], code: 0, root: false, noHelpKey: true };
  const top = () => S.st[S.st.length - 1]; ['host', 'cwd', 'home', 'user', 'env'].forEach(k => Object.defineProperty(S, k, { get: () => top()[k], set: v => { top()[k] = v; } })); Object.defineProperty(S, 'top', { get: top }); return S;
}
const alive = (L, f) => { const h = L.hosts[f.host]; if (!h || h.boots !== f.boots) return false; if (f.host.startsWith('vm:')) { const v = X.res(L, 'vm', f.host.slice(3)); return !!v && v.p.power === 'running'; } return true; };
// une machine éteinte ou supprimée coupe les connexions ouvertes dessus ; un conteneur arrêté ferme son shell
function sweep(S) { for (let i = 1; i < S.st.length; i++) { const f = S.st[i]; if (!alive(S.L, f)) { const via = f.via || f.host; S.st.length = i; S.ask = null; S.here = null; return `Connection to ${via} closed by remote host.\nConnection to ${via} closed.`; } if (f.kind === 'ctr') { const c = ctrOf(S.L, f); if (!c || c.state !== 'running') { S.st.length = i; return ''; } } } return ''; }
const ctrOf = (L, f) => { const D = L.docker[f.host]; return D && D.containers.find(c => c.id === f.id); };
const cwdShow = f => f.cwd === f.home ? '~' : f.cwd.startsWith(f.home + '/') ? '~' + f.cwd.slice(f.home.length) : f.cwd;
function prompt(S) { sweep(S); if (S.ask) return S.ask.p; if (S.here || S.cont) return '> '; const f = S.top; if (f.kind === 'ctr') return f.sh === 'sh' ? `${f.cwd} # ` : `root@${f.id.slice(0, 12)}:${f.cwd}# `; return `${f.user}@${S.L.hosts[f.host].name}:${cwdShow(f)}$ `; }
// droits d'écriture : son dossier personnel et /tmp ; ailleurs, sudo
const mayWrite = (S, p) => S.root || p.startsWith('/tmp/') || p === S.home || p.startsWith(S.home + '/');
const wr = (S, p, t, append) => mayWrite(S, p) ? FS.write(S.L, S.host, p, t, append) : 'perm';
const WERR = { perm: 'Permission denied', isdir: 'Is a directory', nodir: 'No such file or directory' };
const AID = a => a ? '(aide) ' + a : '';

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
    if (c === '~' && cur === null && (line[i + 1] === undefined || line[i + 1] === '/' || line[i + 1] === ' ')) { add(S.home); i++; continue; }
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

function expandHere(S, l) { return l.replace(/\$\{([A-Za-z_]\w*)\}|\$([A-Za-z_]\w*)/g, (m, a, b) => S.env[a || b] != null ? S.env[a || b] : ''); }
function run(S, line, hereBody, capture, hereQuoted) {
  const lx = lex(line, S); if (lx.err) return { out: lx.err, code: 2 };
  const P = parse(lx.toks); if (P.err) return { out: P.err, code: 2 };
  let aide = '', out = [], code = 0, dt = 0, last = null, clear = false;
  for (const { pipe, op } of P.lists) {
    if (last === '&&' && code !== 0) { last = op; continue; }
    if (last === '||' && code === 0) { last = op; continue; }
    let stdin = '';
    for (let k = 0; k < pipe.length; k++) {
      const c = pipe[k];
      if (c.here) stdin = hereBody != null ? hereBody : '';
      const inR = c.redir.find(r => r.op === '<');
      if (inR) { const t = FS.read(S.L, S.host, FS.norm(inR.f, S.cwd)); if (t == null) { out.push(`bash: ${inR.f}: No such file or directory`); code = 1; break; } stdin = t; }
      if (!c.argv.length) { const w = c.redir.find(r => r.op === '>' || r.op === '>>'); if (w) { const e = wr(S, FS.norm(w.f, S.cwd), stdin, w.op === '>>'); if (e) { out.push(`bash: ${w.f}: ${WERR[e]}`); code = 1; } } continue; }
      const r = cmd(S, c.argv, stdin, k < pipe.length - 1 || c.redir.some(x => x.op === '>' || x.op === '>>'));
      if (r.ask) return Object.assign(r, { out: out.concat(r.out || []).join('\n') }); if (r.aide) aide = r.aide; if (r.clear) clear = true;
      dt += r.dt || 0;
      let so = r.out == null ? '' : String(r.out), se = r.err == null ? '' : String(r.err);
      if (c.redir.some(x => x.op === '2>&1')) { so = [so, se].filter(Boolean).join('\n'); se = ''; }
      const e2 = c.redir.find(x => x.op === '2>'); if (e2) { if (e2.f !== '/dev/null') wr(S, FS.norm(e2.f, S.cwd), se + (se ? '\n' : '')); se = ''; }
      const w = c.redir.find(x => x.op === '>' || x.op === '>>');
      if (w) {
        if (w.f !== '/dev/null') { const p = FS.norm(w.f, S.cwd); const e = wr(S, p, so + (so && !so.endsWith('\n') ? '\n' : ''), w.op === '>>'); if (e) se = `bash: ${w.f}: ${WERR[e]}`; if (e === 'perm') aide = 'la redirection > est faite par ton compte, pas par sudo : … | sudo tee fichier.'; }
        so = '';
      }
      code = r.code || 0;
      if (k < pipe.length - 1) stdin = so; else if (so) out.push(so.replace(/\n$/, ''));
      if (se) out.push(se);
    }
    last = op;
  }
  return { out: out.join('\n'), code, dt, clear, aide };
}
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
// =====================================================================================  exécution d'une ligne
function exec(S, line) {
  line = String(line == null ? '' : line); const L = S.L, cut = sweep(S), pre = cut ? cut + '\n' : '';
  if (S.ask) { const a = S.ask; S.ask = null; return finish(S, a.next(line), pre); }
  if (S.here) { const h = S.here; if (line === h.delim) { S.here = null; return finish(S, run(S, h.line, h.body.join('\n') + (h.body.length ? '\n' : ''), false, h.quoted), pre); } h.body.push(h.quoted ? line : expandHere(S, line)); return { out: '' }; }
  if (/\\$/.test(line) && !/\\\\$/.test(line)) { S.cont += line.slice(0, -1) + ' '; return { out: '' }; } if (S.cont) { line = S.cont + line; S.cont = ''; }
  if (!line.trim()) return { out: pre }; S.hist.push(line); L.ev.push({ t: 'cmd', c: line.trim().replace(/\s+/g, ' '), host: S.host }); if (L.ev.length > 600) L.ev.splice(0, 100);
  if (S.top.kind === 'ctr') return finish(S, ctrLine(S, line), pre);
  const lx = lex(line, S, true); if (lx.err) return finish(S, E(lx.err, 'un guillemet ouvert n\'est pas refermé.', 2), pre); const i = lx.toks.findIndex(t => t.op === '<<');
  if (i >= 0) { const d = lx.toks[i + 1]; if (!d || d.op) return finish(S, E("bash: syntax error near unexpected token `newline'", '', 2), pre); S.here = { delim: d.w, quoted: d.q, body: [], line }; return { out: '' }; }
  return finish(S, run(S, line, null), pre);
}
function finish(S, r, pre) {
  if (r.ask) { S.ask = { p: r.ask, next: r.next, secret: !!r.secret }; return { out: (pre || '') + (r.out || ''), ask: r.ask, secret: !!r.secret }; } S.code = r.code || 0; S.L.clock += r.dt || 3; if (r.clear) return { clear: true, out: '' };
  const end = sweep(S); return { out: [(pre || '').trim(), String(r.out || '').replace(/\n+$/, ''), String(r.err || '').replace(/\n+$/, ''), end, AID(r.aide)].filter(Boolean).join('\n'), code: S.code };
}
// une ligne tapée dans un conteneur : commandes simples, > et >>, &&
function ctrLine(S, line) {
  const f = S.top, c = ctrOf(S.L, f); if (/^\s*(exit|logout)\s*$/.test(line)) { S.st.pop(); if (f.main) { c.state = 'exited'; c.exitCode = 0; c.finished = S.L.clock; if (c.rm) { const D = S.L.docker[f.host]; D.containers = D.containers.filter(x => x !== c); } } return R(f.sh === 'sh' ? '' : 'exit'); } const lx = lex(line, { env: {}, code: S.code, home: '/root' }); if (lx.err) return E(lx.err); let out = [], code = 0, cmd = [], red = null;
  const go = () => { if (!cmd.length) return; if (cmd[0] === 'cd') { const p = FS.norm(cmd[1] || '/root', f.cwd); if (p !== '/' && !X.ctrList(S.L, f.host, c, p).length && X.ctrRead(S.L, f.host, c, p) == null) { out.push(`${f.sh}: cd: ${cmd[1]}: No such file or directory`); code = 1; } else f.cwd = p; cmd = []; return; } if (cmd[0] === 'clear') { cmd = []; return; } const r = X.inCtr(S.L, f.host, c, cmd, f.cwd); code = r.code || 0; if (red) { const e = X.ctrWrite(S.L, f.host, c, FS.norm(red.f, f.cwd), (r.code ? '' : r.out || '') + (r.out ? '\n' : ''), red.op === '>>'); if (e) out.push(`${f.sh}: ${red.f}: ${e}`); else X.ev(S.L, 'ctr-write', { host: f.host, name: c.name, p: FS.norm(red.f, f.cwd) }); } else if (r.out) out.push(r.out); cmd = []; red = null; };
  for (let i = 0; i < lx.toks.length; i++) { const t = lx.toks[i]; if (!t.op) { cmd.push(t.w); continue; } if (t.op === '&&' || t.op === ';') { go(); if (t.op === '&&' && code) break; } else if (t.op === '>' || t.op === '>>') red = { op: t.op, f: (lx.toks[++i] || {}).w || '' }; else { out.push('(aide) dans un conteneur, ce terminal simulé accepte les commandes simples, > et &&.'); cmd = []; break; } } go(); return R(out.join('\n'), code);
}

// =====================================================================================  machines : connexion, réseau, paquets, services
const { SH } = X2, H = S => S.L.hosts[S.host];
Object.assign(X2, { opts, arr, wr, WERR, H, ev });
SH.cd = (S, a) => { const p = FS.norm(a[0] || S.home, S.cwd); const e = FS.get(S.L, S.host, p); if (!e) return E(`bash: cd: ${a[0]}: No such file or directory`); if (!e.dir) return E(`bash: cd: ${a[0]}: Not a directory`); S.cwd = p; return R(''); };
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
  return `${perm} 1 ${S.user} ${S.user} ${String(size).padStart(6)} Apr  3 08:10 ${n}`;
}
SH.cat = (S, a, stdin) => {
  const o = opts(a); if (!o._.length) return R(stdin);
  const out = []; let code = 0;
  for (const f of o._) { const p = FS.norm(f, S.cwd), e = FS.get(S.L, S.host, p); if (!e) { out.push(`cat: ${f}: No such file or directory`); code = 1; } else if (e.dir) { out.push(`cat: ${f}: Is a directory`); code = 1; } else out.push(e.c.replace(/\n$/, '')); }
  return code ? E(out.join('\n'), code) : R(out.join('\n'));
};
SH.echo = (S, a) => { const n = a[0] === '-n'; const e = a[0] === '-e'; const t = (n || e ? a.slice(1) : a).join(' '); return R(e ? t.replace(/\\n/g, '\n').replace(/\\t/g, '\t') : t); };
SH.printf = (S, a) => R((a[0] || '').replace(/%s/g, () => a.splice(1, 1)[0] || '').replace(/\\n/g, '\n'));
SH.mkdir = (S, a) => { const o = opts(a); for (const d of o._) { const p = FS.norm(d, S.cwd); if (!mayWrite(S, p)) return E(`mkdir: cannot create directory '${d}': Permission denied`); const fs = S.L.hosts[S.host].fs; if (fs[p]) { if (!o.p) return E(`mkdir: cannot create directory '${d}': File exists`); continue; } if (!fs[FS.parent(p)]) { if (!o.p) return E(`mkdir: cannot create directory '${d}': No such file or directory`); let acc = ''; p.split('/').filter(Boolean).forEach(x => { acc += '/' + x; if (!fs[acc]) fs[acc] = { dir: true }; }); } fs[p] = { dir: true }; } return R(''); };
SH.touch = (S, a) => { for (const f of opts(a)._) { const p = FS.norm(f, S.cwd); if (!FS.get(S.L, S.host, p)) { const e = wr(S, p, ''); if (e) return E(`touch: cannot touch '${f}': ${WERR[e]}`); } } return R(''); };
SH.rm = (S, a) => {
  const o = opts(a), fs = S.L.hosts[S.host].fs;
  for (const f of o._) {
    const p = FS.norm(f, S.cwd); if (fs[p] && !mayWrite(S, p)) return E(`rm: cannot remove '${f}': Permission denied`); if (!fs[p]) { if (!o.f) return E(`rm: cannot remove '${f}': No such file or directory`); continue; }
    if (fs[p].dir && !(o.r || o.R)) return E(`rm: cannot remove '${f}': Is a directory`);
    if (p === '/' || p === S.home) return E(`rm: refusing to remove '${f}' (simulateur)`);
    Object.keys(fs).filter(k => k === p || k.startsWith(p + '/')).forEach(k => delete fs[k]);
  }
  return R('');
};
SH.cp = (S, a) => { const o = opts(a); if (o._.length < 2) return E("cp: missing destination file operand after '" + (o._[0] || '') + "'"); const src = FS.norm(o._[0], S.cwd), e0 = FS.get(S.L, S.host, src), fs = S.L.hosts[S.host].fs; if (!e0) return E(`cp: cannot stat '${o._[0]}': No such file or directory`); if (e0.dir && !(o.r || o.R || o.a)) return E(`cp: -r not specified; omitting directory '${o._[0]}'`); let dst = FS.norm(o._[1], S.cwd); if (fs[dst] && fs[dst].dir) dst += '/' + FS.base(src); if (!mayWrite(S, dst)) return E(`cp: cannot create regular file '${o._[1]}': Permission denied`); if (e0.dir) { Object.keys(fs).filter(k => k === src || k.startsWith(src + '/')).forEach(k => { fs[dst + k.slice(src.length)] = X.util.clone(fs[k]); }); return R(''); } const e = wr(S, dst, e0.c); return e ? E(`cp: cannot create regular file '${o._[1]}': ${WERR[e]}`) : R(''); };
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
SH.export = (S, a) => { for (const x of a) { const k = x.indexOf('='); if (k > 0) S.env[x.slice(0, k)] = x.slice(k + 1); } return R(''); };
SH.unset = (S, a) => { a.forEach(k => delete S.env[k]); return R(''); };
SH.env = S => R(Object.entries(S.env).map(([k, v]) => k + '=' + v).join('\n'));
SH.clear = () => R('', 0, { clear: true });
SH.history = S => R(S.hist.map((h, i) => String(i + 1).padStart(5) + '  ' + h).join('\n'));
SH.date = S => R(new Date(S.L.clock * 1000).toUTCString().replace('GMT', 'UTC'));
SH.true = () => R(''); SH.false = () => R('', 1);
SH.sleep = (S, a) => R('', 0, { dt: Math.min(600, parseFloat(a[0]) || 1) });
SH.tree = (S, a) => { const root = FS.norm(a[0] || '.', S.cwd); const out = [a[0] || '.']; const walk = (p, pre) => { const n = FS.list(S.L, S.host, p).filter(x => !x.startsWith('.') || a.includes('-a')); n.forEach((x, i) => { const last = i === n.length - 1; out.push(pre + (last ? '└── ' : '├── ') + x); const q = p + '/' + x; if (FS.get(S.L, S.host, q).dir && !/node_modules|\.git/.test(x)) walk(q, pre + (last ? '    ' : '│   ')); }); }; if (!FS.get(S.L, S.host, root)) return E(`${a[0]} [error opening dir]`); walk(root, ''); return R(out.join('\n')); };
SH.whoami = S => R(S.root ? 'root' : S.user); SH.groups = S => R(S.top.groups.join(' ')); SH.id = S => S.root ? R('uid=0(root) gid=0(root) groups=0(root)') : R(`uid=1000(${S.user}) gid=1000(${S.user}) groups=1000(${S.user})${S.top.groups.includes('sudo') ? ',27(sudo)' : ''}${S.top.groups.includes('docker') ? ',989(docker)' : ''}`);
SH.hostname = S => R(H(S).name); SH.exit = SH.logout = S => { if (S.st.length < 2) return R('', 0, { out: '(aide) tu es déjà sur ta machine de départ : rien à fermer ici.' }); const f = S.st.pop(); return R(`logout\nConnection to ${f.via || f.host} closed.`); };
SH.sudo = (S, a, stdin, piped) => { const b = a.filter((x, i) => !(i === 0 && /^-(E|H|n)$/.test(x))); if (!b.length) return E('usage: sudo -h | -K | -k | -V\nusage: sudo [-ABbEHnPS] [command [arg ...]]'); if (b[0] === '-i' || b[0] === 'su') return E('', 'reste avec ton compte, et écris sudo devant les seules commandes qui en ont besoin.'); S.root = true; try { return cmd(S, b, stdin, piped); } finally { S.root = false; } };
SH.tee = (S, a, stdin) => { const ap = a[0] === '-a', fsn = ap ? a.slice(1) : a; for (const f of fsn) { const e = wr(S, FS.norm(f, S.cwd), stdin || '', ap); if (e) return E(`tee: ${f}: ${WERR[e]}`, e === 'perm' ? 'ce fichier appartient au système : sudo tee.' : ''); } return R(stdin); };
SH.sed = (S, a, stdin) => { const o = opts(a, ['-e', '-i\0']); const q = o.e || o._.shift(), m = String(q).match(/^(\d+)?s(.)((?:\\.|(?!\2).)*)\2((?:\\.|(?!\2).)*)\2([gi]*)$/), del = String(q).match(/^\/(.*)\/d$/); if (!m && !del) return E(`sed: -e expression #1, char 1: unknown command`, 'forme attendue : sed -i "s/ancien/nouveau/" fichier'); let re; try { re = new RegExp((del ? del[1] : m[3]).replace(/\\([+?|(){}])/g, '\0$1').replace(/[+?|(){}]/g, '\\$&').replace(/\0\\?/g, ''), del ? '' : m[5].replace(/[^gi]/g, '')); } catch (e) { return E('sed: -e expression #1: Invalid preceding regular expression'); } const f = t => t.split('\n').filter(l => !del || !re.test(l)).map(l => del ? l : l.replace(re, m[4].replace(/\\\//g, '/').replace(/&/g, '$$&'))).join('\n'); if (!o._.length) return R(f(stdin || '')); const out = []; for (const x of o._) { const p = FS.norm(x, S.cwd), t = FS.read(S.L, S.host, p); if (t == null) return E(`sed: can't read ${x}: No such file or directory`); if (o.i) { const e = wr(S, p, f(t)); if (e) return E(`sed: couldn't open temporary file ${FS.parent(p)}/sedXy12: Permission denied`, 'ce fichier appartient au système : ajoute sudo.'); } else out.push(f(t).replace(/\n$/, '')); } return R(out.join('\n')); };
SH.nproc = S => R(String(H(S).cpu)); SH.uptime = S => R(` ${new Date(S.L.clock * 1000).toISOString().slice(11, 19)} up ${H(S).boots > 1 ? '2 min' : '3 days, 4:12'},  1 user,  load average: 0.08, 0.05, 0.01`);
SH.free = S => { const m = H(S).mem, u = 0.6 + (X.api.D(S.L, S.host) ? X.api.D(S.L, S.host).containers.filter(c => c.state === 'running').length * 0.12 : 0); return R(`               total        used        free      shared  buff/cache   available\nMem:           ${(m * 0.96).toFixed(1)}Gi       ${u.toFixed(1)}Gi       ${(m * 0.7).toFixed(1)}Gi        12Mi       ${(m * 0.2).toFixed(1)}Gi       ${(m * 0.96 - u).toFixed(1)}Gi\nSwap:             0B          0B          0B`); };
SH.df = S => { const D = X.api.D(S.L, S.host), im = D ? D.images.reduce((a, i) => a + i.size, 0) / 1000 : 0, u = 2.1 + im; return R(`Filesystem      Size  Used Avail Use% Mounted on\n/dev/root        29G  ${u.toFixed(1)}G   ${(29 - u).toFixed(0)}G  ${Math.round(u / 29 * 100)}% /`); };
SH.ip = (S, a) => /^a/.test(a[0] || '') ? R(`1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN\n    inet 127.0.0.1/8 scope host lo\n2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc mq state UP\n    inet ${H(S).ip}/24 metric 100 brd ${H(S).ip.replace(/\d+$/, '255')} scope global eth0${S.L.docker[S.host] ? '\n3: docker0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc noqueue state UP\n    inet 172.17.0.1/16 brd 172.17.255.255 scope global docker0' : ''}`) : E('Usage: ip [ OPTIONS ] OBJECT { COMMAND | help }', 'ici : ip a.');
SH.ping = (S, a) => { const h = a.filter(x => !/^-/.test(x) && !/^\d+$/.test(x))[0] || a.find(x => /\d+\.\d+/.test(x)); if (!h) return E('ping: usage error: Destination address required'); if (h === 'srv-docker' || h === '10.10.20.90') return R(`PING ${h} (10.10.20.90) 56(84) bytes of data.\n64 bytes from 10.10.20.90: icmp_seq=1 ttl=64 time=0.41 ms\n64 bytes from 10.10.20.90: icmp_seq=2 ttl=64 time=0.38 ms\n\n--- ${h} ping statistics ---\n2 packets transmitted, 2 received, 0% packet loss, time 1002ms`); if (X.ip.ip2n(h) != null) return E(`PING ${h} (${h}) 56(84) bytes of data.\n\n--- ${h} ping statistics ---\n4 packets transmitted, 0 received, 100% packet loss, time 3071ms`, 'le filtrage du cloud ne laisse pas passer le ping (ICMP). Teste plutôt le service : curl.'); return E(`ping: ${h}: Name or service not known`); };
SH.ss = S => { const h = H(S), D = S.L.docker[S.host], rows = [['Netid', 'State', 'Recv-Q', 'Send-Q', 'Local Address:Port', 'Peer Address:Port', 'Process'], ['tcp', 'LISTEN', '0', '128', '0.0.0.0:22', '0.0.0.0:*', S.root ? 'users:(("sshd",pid=812,fd=3))' : '']]; if (h.svc.nginx && h.svc.nginx.on) rows.push(['tcp', 'LISTEN', '0', '511', '0.0.0.0:80', '0.0.0.0:*', S.root ? 'users:(("nginx",pid=1904,fd=5))' : '']); if (D) D.containers.filter(c => c.state === 'running').forEach(c => c.ports.forEach(p => rows.push(['tcp', 'LISTEN', '0', '4096', `${p.ip}:${p.host}`, '0.0.0.0:*', S.root ? 'users:(("docker-proxy",pid=2210,fd=7))' : '']))); return R(table(rows, 2)); };
SH.usermod = (S, a) => { if (!S.root) return E('usermod: Permission denied.\nusermod: cannot lock /etc/passwd; try again later.', 'il faut les droits d\'administration : sudo usermod …'); const i = a.findIndex(x => /^-\w*G$/.test(x)), g = a[i + 1], u = a.filter(x => x[0] !== '-' && x !== g)[0]; if (i < 0 || !g || !u) return E('Usage: usermod [options] LOGIN'); if (g === 'docker' && !S.L.docker[S.host]) return E(`usermod: group 'docker' does not exist`, 'le groupe docker apparaît quand Docker est installé.', 6); const h = H(S); if (!/a/.test(a[i])) h.groups = [u]; g.split(',').forEach(x => { if (!h.groups.includes(x)) h.groups.push(x); }); return R('', 0, { aide: 'le nouveau groupe compte à la prochaine connexion : exit, puis ssh de nouveau.' }); };
SH.reboot = S => { if (!S.root) return E('Failed to set wall message, ignoring: Interactive authentication required.', 'ajoute sudo.'); if (!S.host.startsWith('vm:')) return E('', 'cette machine sert à toute l\'équipe : on ne la redémarre pas ici.'); H(S).boots++; X.hostBoot(S.L, S.host); ev(S, 'reboot'); return R(''); };
const PK = { nginx: ['nginx-common', 1.6], 'docker.io': ['bridge-utils containerd dns-root-data dnsmasq-base pigz runc ubuntu-fan', 78.4], 'docker-compose-v2': ['', 15.3], 'docker-compose': ['', 15.3], tree: ['', 0.05], htop: ['', 0.2], curl: ['', 0.2], git: ['git-man', 4.8], unzip: ['', 0.2] }, SVCN = { nginx: 'nginx', 'docker.io': 'docker' };
SH.apt = SH['apt-get'] = (S, a) => {
  const h = H(S), o = opts(a), sub = o._[0], ub = h.os === 'ubuntu', mir = ub ? 'http://azure.archive.ubuntu.com/ubuntu noble' : 'http://deb.debian.org/debian trixie'; if (!sub) return R('apt 2.8.3 (amd64)\nUsage: apt [options] command'); if (sub === 'list' || sub === 'search' || sub === 'show') return R(sub === 'list' ? Object.keys(h.pk).filter(x => PK[x]).map(x => `${x}/${ub ? 'noble-updates' : 'trixie'},now amd64 [installed]`).join('\n') : 'Rien de plus dans ce simulateur.');
  if (!S.root) return E(`E: Could not open lock file /var/lib/${sub === 'update' ? 'apt/lists/lock' : 'dpkg/lock-frontend'} - open (13: Permission denied)\nE: Unable to ${sub === 'update' ? 'lock directory /var/lib/apt/lists/' : 'acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?'}`, 'installer un logiciel demande les droits d\'administration : ajoute sudo devant.', 100); if (!S.host.startsWith('vm:')) return E('', 'cette machine est entretenue par Quentin. Installe seulement sur tes machines louées.');
  if (sub === 'update') { h.upd = true; return R(`Hit:1 ${mir} InRelease\nGet:2 ${mir}-updates InRelease [126 kB]\nGet:3 ${mir}-security InRelease [126 kB]\nFetched 9 412 kB in 2s (4 511 kB/s)\nReading package lists... Done\nBuilding dependency tree... Done\n12 packages can be upgraded. Run 'apt list --upgradable' to see them.`, 0, { dt: 8 }); } if (sub === 'upgrade') { h.up = true; return R('Reading package lists... Done\nBuilding dependency tree... Done\nCalculating upgrade... Done\n12 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.', 0, { dt: 60 }); }
  if (sub === 'remove' || sub === 'purge') { o._.slice(1).forEach(p => { delete h.pk[p]; if (SVCN[p]) delete h.svc[SVCN[p]]; if (p === 'docker.io') delete S.L.docker[S.host]; }); return R(`Removing ${o._.slice(1).join(', ')} ...`); } if (sub !== 'install') return E(`E: Invalid operation ${sub}`); const want = o._.slice(1); if (!want.length) return R('0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.');
  if (!h.upd) return E(want.map(p => `E: Unable to locate package ${p}`).join('\n'), 'une machine neuve ne connaît pas encore la liste des logiciels : sudo apt update d\'abord.', 100); const bad = want.find(p => !PK[p]); if (bad) return E(`E: Unable to locate package ${bad}`, bad === 'docker' || /^docker-(ce|compose-plugin)/.test(bad) ? 'sur Ubuntu, les paquets s\'appellent docker.io et docker-compose-v2.' : 'vérifie le nom du paquet.', 100);
  const neu = want.filter(p => !h.pk[p]); if (!neu.length) return R(want.map(p => `${p} is already the newest version.`).join('\n') + '\n0 upgraded, 0 newly installed, 0 to remove and 12 not upgraded.'); const dep = neu.flatMap(p => PK[p][0].split(' ').filter(Boolean)), mb = neu.reduce((x, p) => x + PK[p][1], 0);
  const head = `Reading package lists... Done\nBuilding dependency tree... Done\nThe following NEW packages will be installed:\n  ${dep.concat(neu).sort().join(' ')}\n0 upgraded, ${dep.length + neu.length} newly installed, 0 to remove and 12 not upgraded.\nNeed to get ${mb.toFixed(1)} MB of archives.`;
  const go = () => { neu.forEach(p => { h.pk[p] = 1; const s = SVCN[p]; if (s && !h.svc[s]) h.svc[s] = { on: true, en: true }; if (p === 'nginx') X.put(h, '/var/www/html/index.nginx-debian.html', X.BASES['nginx:latest'].files[X.NGX + '/index.html']); if (p === 'docker.io' && !S.L.docker[S.host]) { S.L.docker[S.host] = X.newEngine('docker'); h.pk.docker = 1; } if (/^docker-compose/.test(p)) h.pk.compose = 1; }); if (neu.includes('nginx') && X.api.D(S.L, S.host) && X.api.D(S.L, S.host).containers.some(c => c.state === 'running' && c.ports.some(q => q.host === 80))) h.svc.nginx.on = false; ev(S, 'apt', { p: neu }); return R(neu.concat(dep).map(p => `Setting up ${p} ...`).concat('Processing triggers for man-db ...').join('\n'), 0, { dt: 30 }); };
  if (o.y || o.yes) { const r = go(); r.out = head + '\n' + r.out; return r; } return { out: head, ask: 'Do you want to continue? [Y/n] ', next: x => /^(y|yes|o|oui)?$/i.test(x.trim()) ? go() : R('Abort.', 1) };
};
SH.systemctl = (S, a) => {
  const o = opts(a), sub = o._[0], n = String(o._[1] || '').replace(/\.service$/, ''), h = H(S), s = n === 'ssh' || n === 'sshd' ? { on: true, en: true } : h.svc[n]; if (!sub) return E('Too few arguments.'); if (sub === 'daemon-reload') return R(''); if (!s) return E(sub === 'status' || sub === 'is-active' ? `Unit ${n}.service could not be found.` : `Failed to ${sub} ${n}.service: Unit ${n}.service not found.`, 'ce service n\'est pas installé sur cette machine.', 4);
  if (sub === 'status') { ev(S, 'svcstatus', { n }); const D = { nginx: 'A high performance web server and a reverse proxy server', docker: 'Docker Application Container Engine', ssh: 'OpenBSD Secure Shell server' }[n] || n; return R(`${s.on ? '●' : '○'} ${n}.service - ${D}\n     Loaded: loaded (/usr/lib/systemd/system/${n}.service; ${s.en ? 'enabled' : 'disabled'}; preset: enabled)\n     Active: ${s.on ? 'active (running)' : 'inactive (dead)'} since ${new Date((S.L.clock - 90) * 1000).toUTCString().slice(0, 25)} UTC; 1min 30s ago`, s.on ? 0 : 3); } if (sub === 'is-active') return R(s.on ? 'active' : 'inactive', s.on ? 0 : 3); if (sub === 'is-enabled') return R(s.en ? 'enabled' : 'disabled');
  if (!S.root) return E(`Failed to ${sub} ${n}.service: Interactive authentication required.`, 'agir sur un service demande sudo.'); if (['start', 'restart', 'reload'].includes(sub) || (sub === 'enable' && o.now)) { if (n === 'nginx' && X.api.D(S.L, S.host) && X.api.D(S.L, S.host).containers.some(c => c.state === 'running' && c.ports.some(p => p.host === 80))) return E('Job for nginx.service failed because the control process exited with error code.', 'un conteneur occupe déjà le port 80 de cette machine.'); s.on = true; if (n === 'docker') X.hostBoot(S.L, S.host); } if (sub === 'stop' || (sub === 'disable' && o.now)) s.on = false; if (sub === 'enable') s.en = true; if (sub === 'disable') s.en = false; return R('');
};
// ---------------------------------------------------------------- SSH et SCP
function target(S, t) { // machine visée depuis le cadre courant : { key, name } ou une erreur
  const name = t.replace(/^.*@/, ''), user = t.includes('@') ? t.split('@')[0] : S.user; if (S.host !== 'poste') return { err: `ssh: connect to host ${name} port 22: Connection timed out`, aide: 'reviens d\'abord sur ton poste avec exit : c\'est lui qui porte ta clé.' }; if (/^(srv-docker(\.aurora\.local)?|10\.10\.20\.90)$/.test(name)) return user === 'alternant' ? { key: 'srv-docker', user, name } : { err: `${user}@${name}: Permission denied (publickey).`, aide: 'ton compte s\'appelle alternant.' };
  if (X.ip.ip2n(name) == null) return { err: `ssh: Could not resolve hostname ${name}: Name or service not known`, aide: 'pour une machine louée, utilise son adresse IP publique : az vm list -d -o table.' }; const r = X.reach(S.L, X.AURORA, name, 22); if (r.st !== 'ok') return { err: `ssh: connect to host ${name} port 22: Connection timed out`, aide: { ip: 'aucune machine ne porte cette adresse.', power: 'la machine est arrêtée : az vm start.', nonsg: 'une adresse publique Standard refuse tout tant qu\'aucun groupe de sécurité n\'autorise l\'entrée.', nsg: `le groupe de sécurité ${r.nsg} bloque le port 22 (règle ${r.rule}).` }[r.why], dt: 40 };
  if (!S.L.hosts[r.key]) return { err: `ssh: connect to host ${name} port 22: Connection refused`, aide: 'Windows ne propose pas SSH par défaut.' }; if (r.vm.p.admin !== user || !String(r.vm.p.key || '').includes(X.PUB.split(' ')[1])) return { err: `${user}@${name}: Permission denied (publickey).`, aide: r.vm.p.admin !== user ? `le compte choisi à la création s'appelle ${r.vm.p.admin}.` : 'la clé publique donnée à la création n\'est pas la tienne.' }; return { key: r.key, user, name };
}
const FP = n => 'SHA256:' + X.util.b64e(hex('fp' + n, 33)).slice(0, 43);
function trust(S, T, then) { const h = S.L.hosts.poste; h.known = h.known || []; if (h.known.includes(T.name)) return then(); return { out: `The authenticity of host '${T.name} (${X.ip.ip2n(T.name) == null ? S.L.hosts[T.key].ip : T.name})' can't be established.\nED25519 key fingerprint is ${FP(T.key)}.\nThis key is not known by any other names.`, ask: 'Are you sure you want to continue connecting (yes/no/[fingerprint])? ', next: x => { if (!/^yes$/i.test(x.trim())) return E('Host key verification failed.', 'réponds yes en toutes lettres pour accepter une machine que tu viens de créer.', 255); h.known.push(T.name); const r = then(); r.out = `Warning: Permanently added '${T.name}' (ED25519) to the list of known hosts.\n${r.out || ''}`; return r; } }; }
SH.ssh = (S, a) => {
  const i = a.indexOf('-i'), b = a.filter((x, k) => !(x === '-i' || (i >= 0 && k === i + 1)) && !/^-[A-Za-z]$/.test(x)); if (!b.length) return E('usage: ssh [-i identity_file] destination [command [argument ...]]'); const T = target(S, b[0]); if (T.err) return E(T.err, T.aide, 255, { dt: T.dt });
  return trust(S, T, () => { const f = frame(S.L, T.key, T.user); f.via = T.name; X.ev(S.L, 'ssh', { to: T.key }); S.st.push(f); if (b.length > 1) { const r = run(S, b.slice(1).join(' '), null); S.st.pop(); return r; } const h = S.L.hosts[T.key]; return R(h.os === 'ubuntu' ? `Welcome to Ubuntu 24.04.4 LTS (GNU/Linux 6.14.0-1021-azure x86_64)\n\n  System load:  0.08              Processes:             118\n  Usage of /:   7.2% of 28.02GB   Users logged in:       0\n  Memory usage: 9%                IPv4 address for eth0: ${h.ip}` : `Linux ${h.name} 6.12.94+deb13-amd64 #1 SMP PREEMPT_DYNAMIC Debian x86_64`); });
};
SH.scp = (S, a) => {
  const o = opts(a, ['-i']); if (o._.length < 2) return E('usage: scp [-r] [-i identity_file] source ... target'); const dst = o._[o._.length - 1], src = o._.slice(0, -1), up = /:/.test(dst), rem = up ? dst : src[0]; if (!/:/.test(rem)) return E('', 'l\'un des deux chemins doit viser une machine : alternant@adresse:chemin.'); const T = target(S, rem.split(':')[0]); if (T.err) return E(T.err.replace(/^ssh: /, 'ssh: ') + '\nscp: Connection closed', T.aide, 255);
  return trust(S, T, () => { const A = up ? S.host : T.key, B = up ? T.key : S.host, homeA = up ? S.cwd : '/home/' + T.user, homeB = up ? '/home/' + T.user : S.cwd, fa = S.L.hosts[A].fs, fb = S.L.hosts[B].fs, out = []; const rp = rem.split(':').slice(1).join(':'); for (const s0 of up ? src : [rp]) { const s = FS.norm(s0 || '.', homeA), e = fa[s]; if (!e) return E(`scp: ${s0}: No such file or directory`); if (e.dir && !o.r) return E(`scp: ${s0}: not a regular file`, 'pour un dossier entier, ajoute -r.'); let d = FS.norm((up ? rp : dst) || '.', homeB); if (fb[d] && fb[d].dir) d += '/' + FS.base(s); if (!d.startsWith('/home/' + T.user) && up && !d.startsWith('/tmp')) return E(`scp: dest open "${d}": Permission denied`, 'copie dans ton dossier personnel.'); Object.keys(fa).filter(p => p === s || p.startsWith(s + '/')).sort().forEach(p => { const to = d + p.slice(s.length); if (fa[p].dir) fb[to] = { dir: true }; else { X.put({ fs: fb }, to, fa[p].c, fa[p].mode); out.push(`${FS.base(p).padEnd(44)} 100% ${String(fa[p].c.length).padStart(5)}    38.4KB/s   00:00`); } }); } X.ev(S.L, 'scp', { to: B }); return R(out.join('\n')); });
};
SH['ssh-keygen'] = S => E('', 'tu as déjà une paire de clés : ~/.ssh/id_ed25519 et ~/.ssh/id_ed25519.pub.');
// ---------------------------------------------------------------- curl
SH.curl = (S, a) => {
  const o = opts(a, ['-d', '--data', '-X', '-o', '-w', '-m', '--max-time', '--connect-timeout', '-H']), url = o._[0]; if (!url) return E("curl: try 'curl --help' or 'curl --manual' for more information", '', 2); const data = o.d || o.data, d = data ? [].concat(data).join('&') : null, r = X.http(S.L, S.host, url, { data: d });
  if (r.err) return E(o.s && !o.S ? '' : r.msg, r.why ? { ip: 'personne ne porte cette adresse.', power: 'la machine est arrêtée.', nonsg: 'aucun groupe de sécurité : une adresse publique Standard refuse tout par défaut.', nsg: `le groupe de sécurité ${r.why.nsg} refuse ce port (règle ${r.why.rule}).` }[r.why.why] : r.err === 7 ? 'la machine répond, mais aucun programme n\'écoute sur ce port.' : r.err === 56 ? 'le port est ouvert sur la machine, mais rien n\'écoute derrière, dans le conteneur : vérifie le second nombre de -p.' : '', r.err, { dt: r.err === 28 ? 20 : 2 });
  const w = o.w ? String(o.w).replace(/%\{(http_code|response_code)\}/g, r.code).replace(/\\n/g, '\n') : '', st = { 200: 'OK', 201: 'Created', 403: 'Forbidden', 404: 'Not Found', 422: 'Unprocessable Entity', 500: 'Internal Server Error' }[r.code] || '', head = `HTTP/1.1 ${r.code} ${st}\nServer: ${r.server || 'nginx'}\nDate: ${new Date(S.L.clock * 1000).toUTCString()}\nContent-Type: ${r.type || 'text/html'}\nContent-Length: ${String(r.body).length}\n`; if (o.o && o.o !== '/dev/null') wr(S, FS.norm(o.o, S.cwd), r.body + '\n'); if (o.f && r.code >= 400) return E(`curl: (22) The requested URL returned error: ${r.code}`, '', 22); const ae = r.code === 500 ? 'l\'application répond, mais elle est en erreur : lis ses journaux avec docker logs ou docker compose logs.' : '';
  return R((o.I || o.head ? head : o.o ? '' : (o.i ? head + '\n' : '') + r.body) + (w ? (o.o || o.I ? '' : '\n') + w : ''), 0, { aide: ae });
};

function cmd(S, argv, stdin, piped) {
  const [c, ...a] = argv; if (/^[A-Za-z_]\w*=/.test(c) && !a.length) return SH.export(S, [c]); const h = H(S);
  if (c === 'docker') { const D = S.L.docker[S.host]; if (!D) return E(`Command 'docker' not found, but can be installed with:\nsudo apt install docker.io`, S.host === 'poste' ? 'Docker n\'est pas sur ton poste : ssh alternant@srv-docker.' : '', 127); if (!S.root && !S.top.groups.includes('docker')) return E('permission denied while trying to connect to the Docker daemon socket at unix:///var/run/docker.sock: dial unix /var/run/docker.sock: connect: permission denied', 'ton compte n\'est pas dans le groupe docker. Deux façons : sudo docker …, ou sudo usermod -aG docker alternant puis une nouvelle connexion.'); if (h.svc.docker && !h.svc.docker.on) return E('Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?', 'sudo systemctl start docker'); return X2.docker(S, D, a, stdin, piped); }
  if (c === 'docker-compose' && S.L.docker[S.host]) return E(`bash: docker-compose: command not found`, 'la version actuelle s\'écrit en deux mots : docker compose.', 127); if (c === 'az') { if (!h.pk.az) return E('bash: az: command not found', 'az est installé sur ton poste : exit, puis recommence.', 127); return X2.az(S, a, stdin); }
  if (c === 'nano') return E(`Usage : nano chemin/du/fichier`); if (c === 'nginx') { if (!h.pk.nginx) return E('bash: nginx: command not found', '', 127); return a.includes('-t') ? R('nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful') : R('nginx version: nginx/1.24.0 (Ubuntu)'); }
  if (SH[c]) return SH[c](S, a, stdin, piped); return E(`bash: ${c}: command not found`, X.api.vm(S.L, c) ? '' : 'commande inconnue ici. « help » donne la liste.', 127);
}
const HELPT = { poste: 'Ton poste de travail.\n  az …              piloter le cloud (az login, az group, az network, az vm, az resource, az disk)\n  ssh alternant@…   entrer sur une machine ; scp copie des fichiers\n  curl http://…     demander une page web\n  cat, ls, cd, cp, mkdir, nano, grep, sed   fichiers\n« Tab » complète. « Réinitialiser » remet tout à neuf.', x: 'Une machine Linux.\n  docker run, ps, logs, exec, stop, rm, images, build, tag, push, volume, network\n  docker compose up, ps, logs, down, config\n  curl http://localhost   tester depuis la machine\n  sudo apt, sudo systemctl   logiciels et services\n  cat, ls, cd, cp, mkdir, nano, grep, sed   fichiers\n  exit   revenir à ton poste' };
SH.help = S => R(HELPT[S.host] || HELPT.x);

// =====================================================================================  complétion, couleurs, schéma, adaptateur
const TOP = ['apt', 'az', 'cat', 'cd', 'clear', 'cp', 'curl', 'df', 'docker', 'echo', 'exit', 'free', 'grep', 'help', 'history', 'hostname', 'id', 'ls', 'mkdir', 'mv', 'nano', 'ping', 'pwd', 'reboot', 'rm', 'scp', 'sed', 'ss', 'ssh', 'sudo', 'systemctl', 'tee', 'touch', 'tree', 'uptime', 'usermod', 'whoami'];
const common = l => { if (!l.length) return ''; let p = l[0]; l.forEach(x => { while (!x.startsWith(p)) p = p.slice(0, -1); }); return p; };
function complete(S, line) {
  if (S.ask || S.here || S.top.kind === 'ctr') return null; const m = line.match(/^(.*?)(\S*)$/), pre = m[1], w = m[2], ws = pre.trim().split(/\s+/).filter(Boolean); if (ws[0] === 'sudo') ws.shift(); let L = []; if (!ws.length) L = TOP.filter(x => x !== 'az' || S.host === 'poste'); else if (ws[0] === 'docker' || ws[0] === 'az') L = (ws[0] === 'az' ? X2.azWords : X2.dockWords)(S, ws.slice(1), w); else if (ws[0] === 'apt') L = ws.length === 1 ? ['update', 'install', 'upgrade', 'remove', 'list'] : Object.keys(PK); else if (ws[0] === 'systemctl') L = ws.length === 1 ? ['status', 'start', 'stop', 'restart', 'enable', 'disable'] : Object.keys(H(S).svc); else if (/^(ssh|scp)$/.test(ws[0]) && /^a/.test(w)) L = ['alternant@srv-docker'].concat(X.all(S.L, 'vm').map(v => 'alternant@' + X.api.ip(S.L, v.name)));
  let hit = (L || []).filter(x => x.startsWith(w)); if (!hit.length && !/^-/.test(w)) { const i = w.lastIndexOf('/'), dir = i >= 0 ? w.slice(0, i + 1) : '', b = w.slice(i + 1), p = FS.norm(dir || '.', S.cwd); if (FS.get(S.L, S.host, p) && FS.get(S.L, S.host, p).dir) hit = FS.list(S.L, S.host, p).filter(x => x.startsWith(b) && (b[0] === '.' || x[0] !== '.')).map(x => dir + x + (FS.get(S.L, S.host, (p === '/' ? '' : p) + '/' + x).dir ? '/' : '')); }
  if (!hit.length) return null; const c = common(hit); return c.length > w.length || hit.length === 1 ? pre + c + (hit.length === 1 && !c.endsWith('/') ? ' ' : '') : null;
}
function classify(l) { if (/^\(aide\)/.test(l)) return 'bcl-aide'; if (/^(bash:|ERROR|Error|\(\w+\) |curl: \(|ssh: |E: |docker: |.*Permission denied|.*permission denied|unknown |error)/.test(l) || / ERROR |^\[php:error\]/.test(l)) return 'err'; if (/^ ✔|Login Succeeded|^Status: Downloaded|naming to|\(healthy\)/.test(l)) return 'okk'; if (/^ => CACHED|^ => /.test(l)) return 'sys'; return null; }
function tabInfo(L, n) { if (n === 'poste') { const v = X.all(L, 'vm').filter(x => x.p.power === 'running').length; return { ok: true, label: `${v} machine${v > 1 ? 's' : ''} louée${v > 1 ? 's' : ''} en marche` }; } const D = L.docker[n], r = D ? D.containers.filter(c => c.state === 'running').length : 0; return { ok: true, label: `${r} conteneur${r > 1 ? 's' : ''} en marche` }; }
function drawTopo(svg, lab, L, sel, RT, esc) {
  const t = (x, y, s, c, a) => `<text x="${x}" y="${y}" class="bcl-t${c || 's'}"${a ? ` text-anchor="${a}"` : ''}>${s}</text>`, node = (n, x, y, l, s) => `<g data-r="${n}" class="bcl-t-n${sel === n ? ' on' : ''}" role="button" tabindex="0" aria-label="Ouvrir le terminal de ${n}"><rect x="${x}" y="${y}" width="150" height="52" rx="8"/>${t(x + 75, y + 22, l, 'b', 'middle')}${t(x + 75, y + 40, s, 's', 'middle')}</g>`, chips = (key, x, y, w) => { const D = L.docker[key], cs = D ? D.containers.slice(0, 5) : []; return cs.map((c, i) => `<g class="bcl-t-c${c.state === 'running' ? ' on' : ''}"><rect x="${x}" y="${y + i * 21}" width="${w}" height="18" rx="4"/>${t(x + 8, y + 13 + i * 21, esc(c.name.slice(0, 20)) + (c.ports[0] ? ' :' + c.ports[0].host : ''), 's')}</g>`).join(''); };
  let s = `<rect class="bcl-t-z" x="8" y="14" width="228" height="272" rx="12"/>${t(22, 36, 'Aurora', 'h')}${t(222, 36, X.AURORA, 's', 'end')}${lab.routers.poste ? node('poste', 24, 50, 'poste', 'ton terminal') : ''}`; if (lab.routers['srv-docker']) s += node('srv-docker', 24, 124, 'srv-docker', '10.10.20.90') + chips('srv-docker', 24, 182, 196);
  s += `<path class="bcl-t-l" d="M236 76H300"/><rect class="bcl-t-net" x="300" y="52" width="86" height="48" rx="24"/>${t(343, 80, 'internet', 's', 'middle')}<path class="bcl-t-l" d="M386 76H424"/><rect class="bcl-t-z cl" x="424" y="14" width="328" height="272" rx="12"/>${t(438, 36, 'Cloud · France Central', 'h')}`;
  const nets = X.all(L, 'vnet').filter(v => v.rg !== 'rg-essais').concat(X.all(L, 'vnet').filter(v => v.rg === 'rg-essais')).slice(0, 2); let y = 46; nets.forEach(v => { const sn = v.p.subnets, hh = nets.length > 1 ? 112 : 226; s += `<rect class="bcl-t-v" x="436" y="${y}" width="304" height="${hh}" rx="8"/>${t(446, y + 16, esc(v.name) + ' · ' + v.p.space[0], 's')}`; sn.slice(0, 2).forEach((q, i) => { const w = sn.length > 1 ? 144 : 292, x = 442 + i * 150, vm = X.all(L, 'nic').filter(n => X.same(n.p.vnet, v.name) && X.same(n.p.subnet, q.name) && n.p.vm).map(n => X.res(L, 'vm', n.p.vm)); s += `<rect class="bcl-t-s${q.nsg ? ' f' : ''}" x="${x}" y="${y + 24}" width="${w}" height="${hh - 30}" rx="6"/>${t(x + 7, y + 39, esc(q.name), 's')}`; vm.slice(0, 1).forEach(m => { s += `<g class="bcl-t-m${m.p.power === 'running' ? ' on' : ''}"><rect x="${x + 6}" y="${y + 46}" width="${w - 12}" height="34" rx="5"/>${t(x + 13, y + 61, esc(m.name.slice(0, 18)), 'b')}${t(x + 13, y + 74, X.api.ip(L, m.name) || 'sans adresse publique', 's')}</g>`; if (hh > 200) s += chips('vm:' + m.name, x + 6, y + 88, w - 12); }); }); y += hh + 8; });
  svg.innerHTML = s;
}
const engine = X.engine = {
  createLab: X.createLab, api: X.api, snapshot: X.snapshot, restore: X.restore, session, prompt, exec, complete, classify, tabInfo, drawTopo, consoles: L => X.consoles ? X.consoles(L) : [], noHelpKey: true, help: () => 'Tape « help » pour la liste des commandes.',
  writeText(S, file, value) { if (S.top.kind === 'ctr') throw Error('nano n\'est pas installé dans ce conteneur'); const e = wr(S, FS.norm(file, S.cwd), value && !value.endsWith('\n') ? value + '\n' : value); if (e) throw Error(WERR[e]); X.ev(S.L, 'nano', { host: S.host, p: FS.norm(file, S.cwd) }); },
  legend: '<span class="bcl-lg on">en marche</span> <span class="bcl-lg">arrêté</span> <span class="bcl-lg f">sous-réseau filtré</span>',
};
G.ENGINE = engine; X.replay = (L, name, txt) => { const S = session(L, name); String(txt).split('\n').forEach(l => exec(S, l)); return S; };
})(typeof window !== 'undefined' ? window : globalThis);

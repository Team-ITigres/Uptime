/* Uptime · Terraform — interpréteur du terminal adm-ql01 : bash (quotes, variables, pipes, redirections, heredocs, && ; ||),
   utilitaires fichiers (ls, cat, grep, sed -i, tree, diff…), git, AWS CLI (sts, s3, s3api, ec2), et la CLI terraform réelle
   (init, fmt, validate, plan, apply, destroy, show, output, state, import, workspace, providers, graph, console, force-unlock, taint).
   Adaptateur G.ENGINE (contrat STANDARD §1.5 B). */
(function (G) {
'use strict';
const TF = G.TF; const { FS, P } = TF; const { clone, isUnk, hasUnk, eq, pad, hex, uuid } = TF.util;
const HOME = TF.HOME;
const CMDS = {};

// ===================================================================== lexer shell
class ShErr extends Error {}
function shLex(src) {
  const toks = []; let i = 0; const n = src.length; let cur = null; const word = () => { if (!cur) cur = { t: 'w', v: '', q: false, parts: [] }; return cur; };
  const end = () => { if (cur) { toks.push(cur); cur = null; } };
  while (i < n) {
    const c = src[i];
    if (c === ' ' || c === '\t') { end(); i++; continue; }
    if (c === '#' && !cur) break;
    if (c === "'") { const j = src.indexOf("'", i + 1); if (j < 0) throw new ShErr("unexpected EOF while looking for matching `''"); const w = word(); w.parts.push({ s: src.slice(i + 1, j), lit: true }); w.q = true; i = j + 1; continue; }
    if (c === '"') { let j = i + 1, s = ''; while (j < n && src[j] !== '"') { if (src[j] === '\\' && '"\\$`'.includes(src[j + 1])) { s += src[j + 1]; j += 2; continue; } s += src[j]; j++; } if (j >= n) throw new ShErr('unexpected EOF while looking for matching `"\''); const w = word(); w.parts.push({ s, dq: true }); w.q = true; i = j + 1; continue; }
    if (c === '\\' && i + 1 < n) { word().parts.push({ s: src[i + 1], lit: true }); i += 2; continue; }
    const two = src.slice(i, i + 2), three = src.slice(i, i + 3);
    if (three === '2>&' && /[12]/.test(src[i + 3] || '')) { end(); toks.push({ t: 'op', v: '2>&1' }); i += 4; continue; }
    if (two === '&&' || two === '||' || two === '>>' || two === '2>' || two === '&>') { end(); if (two === '2>' && src[i + 2] === '>') { toks.push({ t: 'op', v: '2>>' }); i += 3; continue; } toks.push({ t: 'op', v: two }); i += 2; continue; }
    if (two === '<<') { end(); let j = i + 2; let strip = false; if (src[j] === '-') { strip = true; j++; } while (src[j] === ' ') j++; const m = /^(['"]?)([A-Za-z_][\w]*)\1/.exec(src.slice(j)); if (!m) throw new ShErr('syntax error near unexpected token `newline\''); toks.push({ t: 'op', v: '<<', tag: m[2], quoted: !!m[1], strip }); i = j + m[0].length; continue; }
    if ('|;><'.includes(c)) { end(); toks.push({ t: 'op', v: c }); i++; continue; }
    if (c === '$' && src[i + 1] === '(') { let d = 0, j = i + 1; for (; j < n; j++) { if (src[j] === '(') d++; else if (src[j] === ')') { d--; if (!d) break; } } if (j >= n) throw new ShErr("unexpected EOF while looking for matching `)'"); word().parts.push({ s: src.slice(i + 2, j), sub: true }); i = j + 1; continue; }
    if (c === '&') { end(); toks.push({ t: 'op', v: '&' }); i++; continue; }
    word().parts.push({ s: c, raw: true }); i++;
  }
  end();
  // fusion des fragments « bruts » contigus
  for (const t of toks) if (t.t === 'w') { const ps = []; for (const p of t.parts) { const last = ps[ps.length - 1]; if (last && p.raw && last.raw) last.s += p.s; else ps.push(Object.assign({}, p)); } t.parts = ps; }
  return toks;
}
function expandWord(S, t) {
  let out = ''; let glob = false;
  for (const p of t.parts) {
    if (p.lit) { out += p.s; continue; }
    if (p.sub) { out += cmdSub(S, p.s); continue; }
    let s = p.s; if (p.raw && s[0] === '~' && (s.length === 1 || s[1] === '/') && out === '') s = HOME + s.slice(1);
    if (p.dq) s = s.replace(/\$\(([^()]*)\)/g, (m, x) => cmdSub(S, x));
    s = s.replace(/\$\{?([A-Za-z_][\w]*|\?)\}?/g, (m, v) => v === '?' ? String(S.last || 0) : (S.vars[v] != null ? S.vars[v] : (S.L.env[v] != null ? S.L.env[v] : '')));
    if (p.raw && /[*?]/.test(s)) glob = true;
    out += s;
  }
  return { v: out, glob: glob && !t.q };
}
function cmdSub(S, src) { let toks; try { toks = shLex(src); } catch (e) { return ''; } const outs = []; let lists; try { lists = parseLine(toks); } catch (e) { return ''; } let code = 0; for (const it of lists) { const r = runPipe(S, it.pipe, outs, true); code = r.code; } S.last = code; return outs.join('\n').replace(/\n+$/, ''); }
function globExpand(S, pat) {
  const abs = pat.startsWith('/'); const base = abs ? '/' : S.cwd; const segs = pat.split('/').filter(Boolean); let cur = [abs ? '/' : ''];
  for (const seg of segs) { const nxt = []; for (const c of cur) { const dir = P.join(base, c || '.'); if (!/[*?]/.test(seg)) { nxt.push(c ? c + '/' + seg : (abs ? '/' + seg : seg)); continue; } const re = new RegExp('^' + seg.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$'); for (const n of FS.ls(S.L, dir)) if (re.test(n) && (seg[0] === '.' || n[0] !== '.')) nxt.push(c === '/' ? '/' + n : c ? c + '/' + n : n); } cur = nxt; }
  const ok = cur.filter(x => FS.get(S.L, P.join(base, x))); return ok.length ? ok.sort() : [pat];
}
// découpe en listes && || ; puis pipelines puis commandes avec redirections
function parseLine(toks) {
  const lists = []; let pipe = [], cmd = { words: [], redir: [] }; let op = null;
  const flushCmd = () => { if (cmd.words.length || cmd.redir.length) pipe.push(cmd); else if (pipe.length) throw new ShErr('syntax error near unexpected token `|\''); cmd = { words: [], redir: [] }; };
  const flushPipe = nop => { flushCmd(); if (pipe.length) lists.push({ pipe, op }); else if (nop) throw new ShErr(`syntax error near unexpected token \`${nop}'`); pipe = []; op = nop; };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.t === 'w') { cmd.words.push(t); continue; }
    if (t.v === '|') { if (!cmd.words.length) throw new ShErr('syntax error near unexpected token `|\''); flushCmd(); continue; }
    if (t.v === '&&' || t.v === '||' || t.v === ';' || t.v === '&') { flushPipe(t.v === '&' ? ';' : t.v); continue; }
    if (t.v === '2>&1') { cmd.redir.push({ op: '2>&1' }); continue; }
    if (t.v === '<<') { cmd.redir.push({ op: '<<', tag: t.tag, quoted: t.quoted, strip: t.strip, body: t.body }); continue; }
    const nx = toks[i + 1]; if (!nx || nx.t !== 'w') throw new ShErr('syntax error near unexpected token `newline\''); cmd.redir.push({ op: t.v, target: nx }); i++;
  }
  flushCmd(); if (pipe.length) lists.push({ pipe, op });
  return lists;
}

// ===================================================================== session et exécution
function session(L, name) {
  L.term = L.term || {}; const T = L.term[name] || (L.term[name] = { cwd: L.cwd0 || HOME + '/infra', hist: [] });
  L.R = L.R || {}; L.R[name] = L.R[name] || { out: [] };
  return { L, name, T, get cwd() { return T.cwd; }, set cwd(v) { T.cwd = v; }, vars: {}, last: 0, pend: null, mode: 'exec', noHelpKey: true };
}
const tilde = p => p === HOME ? '~' : p.startsWith(HOME + '/') ? '~' + p.slice(HOME.length) : p;
function prompt(S) { if (S.pend) return S.pend.prompt || '> '; return `quentin@adm-ql01:${tilde(S.cwd)}$ `; }
function exec(S, line) {
  line = String(line == null ? '' : line); const L = S.L; TF.tick(L, 1);
  if (S.pend) { const p = S.pend; return p.feed(line); }
  if (!line.trim()) return { out: '' };
  S.T.hist.push(line); if (S.T.hist.length > 300) S.T.hist.shift();
  let toks; try { toks = shLex(line); } catch (e) { S.last = 2; return { out: `bash: ${e.message}` }; }
  const hd = toks.filter(t => t.t === 'op' && t.v === '<<');
  if (hd.length) {
    const body = []; const tag = hd[0].tag;
    S.pend = { prompt: '> ', feed: l => { const t = hd[0].strip ? l.replace(/^\t+/, '') : l; if (t === tag) { S.pend = null; hd[0].body = body.join('\n') + (body.length ? '\n' : ''); return runToks(S, toks, line); } body.push(t); return { ask: '> ' }; } };
    return { ask: '> ' };
  }
  return runToks(S, toks, line);
}
function runToks(S, toks, line) {
  let lists; try { lists = parseLine(toks); } catch (e) { S.last = 2; return { out: `bash: ${e.message}` }; }
  const outs = []; let clear = false; let code = S.last;
  const go = (op, c0) => !op || op === ';' || (op === '&&' && c0 === 0) || (op === '||' && c0 !== 0);
  const setPend = (r, k) => { S.pend = { prompt: r.ask, feed: ans => { S.pend = null; let r2; try { r2 = r.cont(ans); } catch (e) { console.error(e); r2 = { out: '(simulation) erreur interne : ' + e.message, code: 1 }; } S.last = r2.code || 0; if (r2.ask) { setPend(r2, k); return { out: r2.out || '', ask: r2.ask, secret: r2.secret }; } let out = r2.out || ''; const rest = lists.slice(k + 1); if (rest.length && go(rest[0].op, S.last)) { const more = runToks(S, toksFromLists(rest), ''); return { out: [out, more.out].filter(Boolean).join('\n'), ask: more.ask, clear: more.clear }; } return { out }; } }; };
  for (let k = 0; k < lists.length; k++) {
    if (k > 0 && !go(lists[k].op, code)) continue;
    const r = runPipe(S, lists[k].pipe, outs);
    if (r.ask) { setPend(r, k); return { out: outs.concat(r.out ? [r.out] : []).join('\n'), ask: r.ask, secret: r.secret }; }
    code = r.code; S.last = code; if (r.clear) { clear = true; outs.length = 0; }
  }
  return { out: outs.join('\n').replace(/\n+$/, ''), clear: clear || undefined };
}
function sub(c) { let buf = ''; const s = Object.assign({}, c, { out: x => { buf += x; }, err: x => { buf += x; } }); s.flush = () => buf; return s; }
function resume(c, fn) { return ans => { const s = sub(c); const r = fn(s, ans); const out = s.flush().replace(/\n$/, ''); if (r && typeof r === 'object' && r.ask) return { out: [out, r.out].filter(Boolean).join('\n'), ask: r.ask, cont: r.cont, secret: r.secret, code: 0 }; return { out, code: typeof r === 'number' ? r : 0 }; }; }
function toksFromLists(lists) { const t = []; lists.forEach((l, i) => { if (i) t.push({ t: 'op', v: l.op || ';' }); l.pipe.forEach((c, j) => { if (j) t.push({ t: 'op', v: '|' }); t.push(...c.words); for (const r of c.redir) { t.push({ t: 'op', v: r.op, tag: r.tag, quoted: r.quoted, body: r.body }); if (r.target) t.push(r.target); } }); }); return t; }
function runPipe(S, pipe, outs, capture) {
  let stdin = null, last = { code: 0 };
  for (let j = 0; j < pipe.length; j++) {
    const c = pipe[j]; let args = [];
    for (const w of c.words) { const e = expandWord(S, w); if (e.glob) args.push(...globExpand(S, e.v)); else args.push(e.v); }
    // affectations VAR=val en tête
    while (args.length && /^[A-Za-z_]\w*=/.test(args[0]) && !c.words[0].q) { const m = /^([A-Za-z_]\w*)=(.*)$/.exec(args.shift()); S.vars[m[1]] = m[2]; if (!args.length) return { code: 0 }; }
    let input = stdin; let outFile = null, append = false, errFile = null, errToOut = false, errNull = false;
    for (const r of c.redir) {
      if (r.op === '<<') { const hd = c.words; const body = r.body != null ? r.body : (toksBody(c, r)); input = r.quoted ? body : body.replace(/\$\{?([A-Za-z_]\w*)\}?/g, (m, v) => S.vars[v] != null ? S.vars[v] : (S.L.env[v] != null ? S.L.env[v] : '')); continue; }
      if (r.op === '2>&1') { errToOut = true; continue; }
      const tgt = expandWord(S, r.target).v;
      if (r.op === '<') { const p = P.join(S.cwd, tgt); const s = FS.read(S.L, p); if (s == null) { outs.push(`bash: ${tgt}: No such file or directory`); return { code: 1 }; } input = s; continue; }
      if (r.op === '>' || r.op === '>>') { outFile = tgt; append = r.op === '>>'; continue; }
      if (r.op === '2>' || r.op === '2>>') { if (tgt === '/dev/null') errNull = true; else errFile = tgt; continue; }
      if (r.op === '&>') { outFile = tgt; errToOut = true; }
    }
    if (!args.length) { if (outFile) { const p = P.join(S.cwd, outFile); if (!FS.isDir(S.L, P.dir(p))) { outs.push(`bash: ${outFile}: No such file or directory`); return { code: 1 }; } FS.write(S.L, p, append ? (FS.read(S.L, p) || '') : ''); } return { code: 0 }; }
    let o = '', e = ''; const seq = [];
    const ctx = { S, L: S.L, cwd: S.cwd, stdin: input, out: s => { o += s; seq.push(s); }, err: s => { e += s; seq.push(s); }, piped: j < pipe.length - 1, tty: !outFile && j === pipe.length - 1 };
    const name = args[0]; const fn = CMDS[name];
    let res;
    if (!fn) { ctx.err(/^\.?\//.test(name) ? `bash: ${name}: No such file or directory\n` : `bash: ${name}: command not found\n`); res = 127; }
    else { try { res = fn(ctx, args.slice(1)); } catch (er) { if (er instanceof ShErr) { e += er.message + '\n'; res = 1; } else { console.error(er); e += `(simulation) erreur interne : ${er.message}\n`; res = 1; } } }
    if (res && typeof res === 'object' && res.ask) { if (o) outs.push(o.replace(/\n$/, '')); return Object.assign({ code: 0 }, res, { out: (res.out || '') }); }
    if (res && typeof res === 'object' && res.clear) return { code: 0, clear: true };
    const code = typeof res === 'number' ? res : 0;
    if (!outFile && j === pipe.length - 1 && !errNull && !errFile && !capture) { const all = seq.join(''); if (all) outs.push(all.replace(/\n$/, '')); last = { code }; continue; }
    if (errToOut) { o += e; e = ''; }
    if (e && !errNull && !capture) { if (errFile) { const p = P.join(S.cwd, errFile); FS.write(S.L, p, (FS.read(S.L, p) || '') + e); } else outs.push(e.replace(/\n$/, '')); }
    if (outFile) { const p = P.join(S.cwd, outFile); if (!FS.isDir(S.L, P.dir(p))) { outs.push(`bash: ${outFile}: No such file or directory`); return { code: 1 }; } if (FS.isDir(S.L, p)) { outs.push(`bash: ${outFile}: Is a directory`); return { code: 1 }; } FS.write(S.L, p, (append ? (FS.read(S.L, p) || '') : '') + o); stdin = ''; }
    else if (j < pipe.length - 1) stdin = o; else if (o) outs.push(o.replace(/\n$/, ''));
    last = { code };
  }
  return last;
}
function toksBody(c, r) { return r.body || ''; }
// ===================================================================== aides communes
const abs = (c, p) => P.join(c.cwd, p == null ? '.' : p);
function opts(args, spec) { const f = new Set(), v = {}, rest = []; for (let i = 0; i < args.length; i++) { const a = args[i]; if (a === '--') { rest.push(...args.slice(i + 1)); break; } if (/^--[\w-]+=/.test(a)) { const [k, x] = a.slice(2).split(/=(.*)/); v[k] = x; continue; } if (/^--[\w-]+$/.test(a)) { const k = a.slice(2); if ((spec || '').includes(k + ':')) { v[k] = args[++i]; } else f.add(k); continue; } if (/^-\w+$/.test(a) && !/^-\d+$/.test(a)) { const ks = a.slice(1).split(''); for (let j = 0; j < ks.length; j++) { const k = ks[j]; if ((spec || '').includes('-' + k + ':')) { v[k] = ks.slice(j + 1).join('') || args[++i]; break; } f.add(k); } continue; } rest.push(a); } return { f, v, args: rest }; }
const fsize = c => (c || '').length;

// ===================================================================== commandes de base (bash / coreutils)
CMDS.pwd = c => { c.out(c.cwd + '\n'); return 0; };
CMDS.cd = (c, a) => { let t = a[0]; if (!t || t === '~') t = HOME; if (t === '-') t = c.S.prev || c.cwd; const p = abs(c, t); if (!FS.get(c.L, p)) { c.err(`bash: cd: ${a[0]}: No such file or directory\n`); return 1; } if (!FS.isDir(c.L, p)) { c.err(`bash: cd: ${a[0]}: Not a directory\n`); return 1; } c.S.prev = c.cwd; c.S.cwd = p; return 0; };
const mtime = (L, n) => { const d = new Date(Date.UTC(2026, 11, 16, 8, 30, 0) + (n.m || 0) * 1000); return d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }) + ' ' + String(d.getUTCDate()).padStart(2) + ' ' + String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); };
CMDS.ls = (c, a) => {
  const o = opts(a); const all = o.f.has('a') || o.f.has('A'), long = o.f.has('l'), rec = o.f.has('R'), one = o.f.has('1'); const targets = o.args.length ? o.args : ['.']; let code = 0; const outs = [];
  const fmtList = (dir, names) => { if (long) { const rows = names.map(n => { const p = P.join(dir, n); const nd = FS.get(c.L, p); const isD = nd.t === 'd'; const sz = isD ? 4096 : fsize(nd.c); return `${isD ? 'drwxr-xr-x' : '-rw-r--r--'} ${isD ? 2 : 1} quentin quentin ${String(sz).padStart(6)} ${mtime(c.L, nd)} ${n}`; }); return [`total ${Math.max(0, names.length * 4)}`].concat(rows).join('\n'); } return one || c.piped || !c.tty ? names.join('\n') : names.join('  '); };
  const doDir = (p, label) => { let names = FS.ls(c.L, p).filter(n => all || n[0] !== '.'); if (o.f.has('a')) names = ['.', '..'].concat(names); const real = names.filter(n => n !== '.' && n !== '..'); if (long && (o.f.has('a'))) { /* . et .. */ } outs.push((label ? label + ':\n' : '') + (long ? fmtList(p, real.length === names.length ? names : real) : fmtList(p, names))); if (rec) for (const n of real) { const q = P.join(p, n); if (FS.isDir(c.L, q)) doDir(q, P.rel(c.cwd, q).replace(/^(?!\.)/, './')); } };
  for (const t of targets) { const p = abs(c, t); const nd = FS.get(c.L, p); if (!nd) { c.err(`ls: cannot access '${t}': No such file or directory\n`); code = 2; continue; } if (nd.t === 'f') { outs.push(long ? fmtList(P.dir(p), [P.base(p)]).split('\n').slice(1).join('\n').replace(P.base(p), t) : t); continue; } doDir(p, targets.length > 1 || rec ? (rec && targets.length === 1 ? '.' : t) : null); }
  const s = outs.filter(x => x !== '').join('\n\n'); if (s) c.out(s + '\n'); return code;
};
CMDS.ll = (c, a) => CMDS.ls(c, ['-alF'.replace('F', '')].concat(a));
CMDS.cat = (c, a) => { const o = opts(a); if (!o.args.length) { c.out(c.stdin || ''); return 0; } let code = 0; for (const f of o.args) { if (f === '-') { c.out(c.stdin || ''); continue; } const p = abs(c, f); const nd = FS.get(c.L, p); if (!nd) { c.err(`cat: ${f}: No such file or directory\n`); code = 1; continue; } if (nd.t === 'd') { c.err(`cat: ${f}: Is a directory\n`); code = 1; continue; } let s = nd.c; if (c.L.plans[p]) s = 'PK\u0003\u0004\u0014\u0000\u0008\u0000\u0008\u0000tfplan\u0000\u0000\u0000…'; if (o.f.has('n')) s = s.split('\n').map((l, i, arr) => i === arr.length - 1 && l === '' ? '' : String(i + 1).padStart(6) + '\t' + l).join('\n'); c.out(s); } return code; };
CMDS.less = CMDS.cat; CMDS.more = CMDS.cat;
CMDS.echo = (c, a) => { let nl = true, e = false; while (a[0] === '-n' || a[0] === '-e') { if (a[0] === '-n') nl = false; else e = true; a = a.slice(1); } let s = a.join(' '); if (e) s = s.replace(/\\n/g, '\n').replace(/\\t/g, '\t'); c.out(s + (nl ? '\n' : '')); return 0; };
CMDS.printf = (c, a) => { let i = 1; const s = (a[0] || '').replace(/%s/g, () => a[i++] || '').replace(/\\n/g, '\n').replace(/\\t/g, '\t'); c.out(s); return 0; };
CMDS.mkdir = (c, a) => { const o = opts(a); let code = 0; for (const d of o.args) { const p = abs(c, d); if (FS.get(c.L, p)) { if (!o.f.has('p')) { c.err(`mkdir: cannot create directory '${d}': File exists\n`); code = 1; } continue; } if (!o.f.has('p') && !FS.isDir(c.L, P.dir(p))) { c.err(`mkdir: cannot create directory '${d}': No such file or directory\n`); code = 1; continue; } FS.mkdirp(c.L, p); } if (!o.args.length) { c.err('mkdir: missing operand\nTry \'mkdir --help\' for more information.\n'); return 1; } return code; };
CMDS.touch = (c, a) => { for (const f of opts(a).args) { const p = abs(c, f); if (!FS.isDir(c.L, P.dir(p))) { c.err(`touch: cannot touch '${f}': No such file or directory\n`); return 1; } if (!FS.get(c.L, p)) FS.write(c.L, p, ''); else c.L.fs[p].m = c.L.clock; } return 0; };
CMDS.rm = (c, a) => { const o = opts(a); const r = o.f.has('r') || o.f.has('R'), f = o.f.has('f'); let code = 0; if (!o.args.length) { if (!f) { c.err('rm: missing operand\nTry \'rm --help\' for more information.\n'); return 1; } return 0; } for (const x of o.args) { const p = abs(c, x); const nd = FS.get(c.L, p); if (!nd) { if (!f) { c.err(`rm: cannot remove '${x}': No such file or directory\n`); code = 1; } continue; } if (nd.t === 'd' && !r) { c.err(`rm: cannot remove '${x}': Is a directory\n`); code = 1; continue; } if (p === HOME || p === '/' || p === HOME + '/infra') { c.err(`rm: refusing to remove '${x}' (simulation : garde-fou)\n`); code = 1; continue; } FS.rm(c.L, p); if (c.L.plans[p]) delete c.L.plans[p]; c.L.ev.push({ n: 'rm', path: p }); } return code; };
CMDS.rmdir = (c, a) => { for (const d of a) { const p = abs(c, d); if (!FS.isDir(c.L, p)) { c.err(`rmdir: failed to remove '${d}': No such file or directory\n`); return 1; } if (FS.ls(c.L, p).length) { c.err(`rmdir: failed to remove '${d}': Directory not empty\n`); return 1; } FS.rm(c.L, p); } return 0; };
function copy(c, src, dst, move, rec) { const sp = abs(c, src); let dp = abs(c, dst); const nd = FS.get(c.L, sp); const nm = move ? 'mv' : 'cp'; if (!nd) { c.err(`${nm}: cannot stat '${src}': No such file or directory\n`); return 1; } if (FS.isDir(c.L, dp)) dp = P.join(dp, P.base(sp)); if (nd.t === 'd') { if (!rec && !move) { c.err(`cp: -r not specified; omitting directory '${src}'\n`); return 1; } for (const k of [sp].concat(FS.walk(c.L, sp))) { const t = dp + k.slice(sp.length); if (c.L.fs[k].t === 'd') FS.mkdirp(c.L, t); else FS.write(c.L, t, c.L.fs[k].c); } } else { if (!FS.isDir(c.L, P.dir(dp))) { c.err(`${nm}: cannot create regular file '${dst}': No such file or directory\n`); return 1; } FS.write(c.L, dp, nd.c); if (c.L.plans[sp]) c.L.plans[dp] = c.L.plans[sp]; } if (move) FS.rm(c.L, sp); return 0; }
CMDS.cp = (c, a) => { const o = opts(a); if (o.args.length < 2) { c.err(`cp: missing destination file operand after '${o.args[0] || ''}'\n`); return 1; } const dst = o.args.pop(); let code = 0; for (const s of o.args) code |= copy(c, s, dst, false, o.f.has('r') || o.f.has('R') || o.f.has('a')); return code; };
CMDS.mv = (c, a) => { const o = opts(a); if (o.args.length < 2) { c.err(`mv: missing destination file operand after '${o.args[0] || ''}'\n`); return 1; } const dst = o.args.pop(); let code = 0; for (const s of o.args) code |= copy(c, s, dst, true, true); return code; };
const readIn = (c, files, nm) => { if (!files.length) return [['-', c.stdin || '']]; const r = []; for (const f of files) { const p = abs(c, f); const nd = FS.get(c.L, p); if (!nd) { c.err(`${nm}: ${f}: No such file or directory\n`); continue; } if (nd.t === 'd') { c.err(`${nm}: ${f}: Is a directory\n`); continue; } r.push([f, nd.c]); } return r; };
CMDS.head = (c, a) => { const o = opts(a, '-n:'); let n = Number(o.v.n || 10); const m = a.find(x => /^-\d+$/.test(x)); if (m) n = Number(m.slice(1)); for (const [, s] of readIn(c, o.args.filter(x => !/^-\d+$/.test(x)), 'head')) c.out(s.split('\n').slice(0, n).join('\n') + '\n'); return 0; };
CMDS.tail = (c, a) => { const o = opts(a, '-n:'); let n = Number(o.v.n || 10); const m = a.find(x => /^-\d+$/.test(x)); if (m) n = Number(m.slice(1)); for (const [, s] of readIn(c, o.args.filter(x => !/^-\d+$/.test(x)), 'tail')) { const ls = s.replace(/\n$/, '').split('\n'); c.out(ls.slice(-n).join('\n') + '\n'); } return 0; };
CMDS.wc = (c, a) => { const o = opts(a); const ins = readIn(c, o.args, 'wc'); for (const [f, s] of ins) { const l = (s.match(/\n/g) || []).length, w = s.split(/\s+/).filter(Boolean).length; c.out((o.f.has('l') ? String(l) : o.f.has('w') ? String(w) : o.f.has('c') ? String(s.length) : `${String(l).padStart(3)} ${String(w).padStart(4)} ${String(s.length).padStart(5)}`) + (f !== '-' ? ' ' + f : '') + '\n'); } return 0; };
CMDS.grep = (c, a) => {
  const o = opts(a, '-e:'); const pat = o.v.e != null ? o.v.e : o.args.shift(); if (pat == null) { c.err('Usage: grep [OPTION]... PATTERNS [FILE]...\nTry \'grep --help\' for more information.\n'); return 2; }
  let re; try { re = new RegExp(o.f.has('F') ? pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : (o.f.has('E') ? pat : pat.replace(/\\\|/g, '|').replace(/\\\(/g, '(').replace(/\\\)/g, ')')), o.f.has('i') ? 'i' : ''); } catch (e) { c.err(`grep: Invalid regular expression\n`); return 2; }
  let files = []; if (o.f.has('r') || o.f.has('R')) { for (const t of o.args.length ? o.args : ['.']) { const p = abs(c, t); if (FS.isDir(c.L, p)) for (const k of FS.walk(c.L, p)) { if (c.L.fs[k].t === 'f' && !k.includes('/.terraform/') && !k.includes('/.git/')) files.push([t === '.' ? P.rel(c.cwd, k) : P.join(t, k.slice(p.length + 1)).replace(/^\//, ''), c.L.fs[k].c]); } else if (FS.isFile(c.L, p)) files.push([t, FS.read(c.L, p)]); } } else files = readIn(c, o.args, 'grep');
  const multi = files.length > 1 || o.f.has('r') || o.f.has('R'); let hit = 0;
  for (const [f, s] of files) { let cnt = 0; const ls = s.split('\n'); if (ls[ls.length - 1] === '') ls.pop(); ls.forEach((l, i) => { const m = re.test(l) !== o.f.has('v'); if (!m) return; cnt++; hit++; if (o.f.has('c') || o.f.has('l') || o.f.has('q')) return; c.out((multi ? f + ':' : '') + (o.f.has('n') ? (i + 1) + ':' : '') + l + '\n'); }); if (o.f.has('c')) c.out((multi ? f + ':' : '') + cnt + '\n'); if (o.f.has('l') && cnt) c.out(f + '\n'); }
  return hit ? 0 : 1;
};
CMDS.sed = (c, a) => {
  const o = opts(a, '-e:'); const inplace = o.f.has('i'); const script = o.v.e != null ? o.v.e : o.args.shift(); if (!script) { c.err('Usage: sed [OPTION]... {script-only-if-no-other-script} [input-file]...\n'); return 1; }
  const apply = s => { let lines = s.split('\n'); const trail = lines[lines.length - 1] === ''; if (trail) lines.pop(); let printOnly = o.f.has('n'); const outL = [];
    for (const cmd of script.split(/;\s*(?=[sdp/0-9$])/)) {
      let m;
      if ((m = /^s(.)(.*?)\1(.*?)\1([gI]*)$/.exec(cmd))) { const re = new RegExp(m[2].replace(/\\\(/g, '(').replace(/\\\)/g, ')').replace(/\\\+/g, '+').replace(/\\\|/g, '|'), (m[4].includes('g') ? 'g' : '') + (m[4].includes('I') ? 'i' : '')); const rp = m[3].replace(/\\(\d)/g, '$$$1').replace(/&/g, '$$&').replace(/\\n/g, '\n').replace(/\\t/g, '\t'); lines = lines.map(l => l.replace(re, rp)); continue; }
      if ((m = /^\/(.*)\/d$/.exec(cmd))) { const re = new RegExp(m[1]); lines = lines.filter(l => !re.test(l)); continue; }
      if ((m = /^(\d+)(?:,(\d+|\$))?d$/.exec(cmd))) { const s0 = Number(m[1]), e0 = m[2] ? (m[2] === '$' ? lines.length : Number(m[2])) : s0; lines = lines.filter((l, i) => i + 1 < s0 || i + 1 > e0); continue; }
      if ((m = /^(\d+)(?:,(\d+|\$))?p$/.exec(cmd))) { const s0 = Number(m[1]), e0 = m[2] ? (m[2] === '$' ? lines.length : Number(m[2])) : s0; outL.push(...lines.filter((l, i) => i + 1 >= s0 && i + 1 <= e0)); continue; }
      if ((m = /^\/(.*)\/p$/.exec(cmd))) { const re = new RegExp(m[1]); outL.push(...lines.filter(l => re.test(l))); continue; }
      throw new ShErr(`sed: -e expression #1, char ${cmd.length}: unknown command: \`${cmd.slice(-1)}'`);
    }
    return printOnly ? outL.join('\n') + (outL.length ? '\n' : '') : lines.join('\n') + (trail ? '\n' : ''); };
  if (inplace) { if (!o.args.length) { c.err('sed: no input files\n'); return 1; } for (const f of o.args) { const p = abs(c, f); const s = FS.read(c.L, p); if (s == null) { c.err(`sed: can't read ${f}: No such file or directory\n`); return 2; } FS.write(c.L, p, apply(s)); c.L.ev.push({ n: 'sed', path: p }); } return 0; }
  for (const [, s] of readIn(c, o.args, 'sed')) c.out(apply(s)); return 0;
};
CMDS.sort = (c, a) => { const o = opts(a); let ls = readIn(c, o.args, 'sort').map(x => x[1]).join('').split('\n').filter((l, i, arr) => !(i === arr.length - 1 && l === '')); ls.sort(); if (o.f.has('r')) ls.reverse(); if (o.f.has('u')) ls = ls.filter((l, i) => ls.indexOf(l) === i); c.out(ls.join('\n') + (ls.length ? '\n' : '')); return 0; };
CMDS.uniq = (c, a) => { const ls = readIn(c, opts(a).args, 'uniq').map(x => x[1]).join('').split('\n'); const o = ls.filter((l, i) => i === 0 || l !== ls[i - 1]); c.out(o.join('\n')); return 0; };
CMDS.diff = (c, a) => { const o = opts(a); const [x, y] = o.args; if (!x || !y) { c.err('diff: missing operand\n'); return 2; } const sa = FS.read(c.L, abs(c, x)), sb = FS.read(c.L, abs(c, y)); if (sa == null || sb == null) { c.err(`diff: ${sa == null ? x : y}: No such file or directory\n`); return 2; } if (sa === sb) return 0; const h = TF.unified(sa, sb, 3); c.out(`--- ${x}\n+++ ${y}\n` + h.join('\n') + '\n'); return 1; };
CMDS.tree = (c, a) => { const o = opts(a, '-L:'); const all = o.f.has('a'); const max = o.v.L ? Number(o.v.L) : 99; const root = abs(c, o.args[0] || '.'); if (!FS.isDir(c.L, root)) { c.err(`${o.args[0]} [error opening dir]\n`); return 2; } let nd = 0, nf = 0; const lines = [o.args[0] || '.']; const rec = (p, pre, depth) => { const ns = FS.ls(c.L, p).filter(n => all || n[0] !== '.'); ns.forEach((n, i) => { const last = i === ns.length - 1; const q = P.join(p, n); const isD = FS.isDir(c.L, q); lines.push(pre + (last ? '└── ' : '├── ') + n); if (isD) { nd++; if (depth < max) rec(q, pre + (last ? '    ' : '│   '), depth + 1); } else nf++; }); }; rec(root, '', 1); lines.push('', `${nd} director${nd > 1 ? 'ies' : 'y'}, ${nf} file${nf > 1 ? 's' : ''}`); c.out(lines.join('\n') + '\n'); return 0; };
CMDS.clear = () => ({ clear: true });
CMDS.export = (c, a) => { if (!a.length) { c.out(Object.keys(c.L.env).sort().map(k => `declare -x ${k}="${c.L.env[k]}"`).join('\n') + '\n'); return 0; } for (const x of a) { const m = /^([A-Za-z_]\w*)(?:=(.*))?$/.exec(x); if (!m) { c.err(`bash: export: \`${x}': not a valid identifier\n`); return 1; } c.L.env[m[1]] = m[2] != null ? m[2] : (c.S.vars[m[1]] || ''); } return 0; };
CMDS.unset = (c, a) => { for (const k of a) { delete c.L.env[k]; delete c.S.vars[k]; } return 0; };
CMDS.env = c => { c.out(Object.keys(c.L.env).sort().map(k => `${k}=${c.L.env[k]}`).join('\n') + '\n'); return 0; };
CMDS.printenv = (c, a) => { if (a[0]) { if (c.L.env[a[0]] == null) return 1; c.out(c.L.env[a[0]] + '\n'); return 0; } return CMDS.env(c); };
CMDS.history = c => { c.out(c.S.T.hist.map((h, i) => String(i + 1).padStart(5) + '  ' + h).join('\n') + '\n'); return 0; };
CMDS.whoami = c => { c.out('quentin\n'); return 0; };
CMDS.hostname = c => { c.out('adm-ql01\n'); return 0; };
CMDS.date = c => { c.out(TF.now(c.L).toUTCString().replace('GMT', 'UTC') + '\n'); return 0; };
CMDS.true = () => 0; CMDS.false = () => 1;
CMDS.which = (c, a) => { let code = 0; for (const x of a) { if (CMDS[x] && !['cd', 'export', 'unset', 'history', 'echo', 'pwd'].includes(x)) c.out(`/usr/${['terraform', 'aws'].includes(x) ? 'local/' : ''}bin/${x}\n`); else code = 1; } return code; };
CMDS.type = CMDS.which;
const EDITOR = n => (c, a) => { const f = a.filter(x => !x.startsWith('-'))[0] || 'fichier'; c.err(`${n} : pas d'éditeur plein écran dans ce terminal. Pour modifier ${f} :\n  • ouvre la console « Atelier » (onglet du navigateur) : éditeur .tf avec coloration et diagnostics ;\n  • ou, en ligne de commande :\n      cat > ${f} <<'EOF'      (réécrire le fichier ; termine par une ligne EOF seule)\n      sed -i 's/ancien/nouveau/' ${f}\n      echo 'ligne' >> ${f}\n`); return 1; };
CMDS.nano = EDITOR('nano'); CMDS.vim = EDITOR('vim'); CMDS.vi = EDITOR('vi'); CMDS.code = EDITOR('code');
CMDS.jq = (c, a) => {
  const o = opts(a); const filter = o.args[0] || '.'; let data; try { data = JSON.parse(o.args[1] ? FS.read(c.L, abs(c, o.args[1])) : c.stdin); } catch (e) { c.err('jq: error (at <stdin>:0): Cannot parse input as JSON\n'); return 2; }
  const run = (v, f) => { f = f.trim(); if (f === '.' || f === '') return [v]; const pipe = f.split(/\s*\|\s*/); if (pipe.length > 1) { let cur = [v]; for (const p of pipe) cur = [].concat(...cur.map(x => run(x, p))); return cur; } if (f === 'keys') return [Object.keys(v || {}).sort()]; if (f === 'length') return [Array.isArray(v) ? v.length : typeof v === 'string' ? v.length : Object.keys(v || {}).length]; let m; let cur = [v]; const re = /\.([A-Za-z_][\w-]*)|\.?\["([^"]+)"\]|\.?\[(\d+)\]|\.?\[\]/g; let rest = f; if (!/^\./.test(rest)) throw new ShErr(`jq: error: ${f} is not defined`); while ((m = re.exec(rest))) { cur = [].concat(...cur.map(x => { if (m[1] || m[2]) return [x == null ? null : x[m[1] || m[2]]]; if (m[3]) return [Array.isArray(x) ? x[Number(m[3])] : null]; return Array.isArray(x) ? x : Object.values(x || {}); })); } return cur; };
  let res; try { res = run(data, filter); } catch (e) { c.err((e.message || 'jq: error') + '\n'); return 3; }
  for (const r of res) c.out((o.f.has('r') && typeof r === 'string' ? r : JSON.stringify(r, null, 2)) + '\n'); return 0;
};
CMDS.help = c => { c.out(`Commandes disponibles dans ce terminal (simulation fidèle, état partagé avec la console Atelier) :
  Fichiers   ls, cd, pwd, cat, head, tail, grep, sed, wc, diff, tree, mkdir, touch, cp, mv, rm, sort, jq
  Shell      echo, export, env, history, clear, ;, &&, ||, |, >, >>, 2>&1, heredoc (cat > f <<'EOF')
  Terraform  terraform init | fmt | validate | plan | apply | destroy | show | output | state | import
             terraform workspace | providers | graph | console | force-unlock | taint | version
  Git        git init | status | add | commit | log | diff | restore | switch | branch | show
  AWS CLI    aws sts get-caller-identity | aws s3 ls | aws s3api … | aws ec2 describe-…
Éditer un fichier : console « Atelier », ou cat > fichier <<'EOF' … EOF, ou sed -i.
« terraform -help » et « terraform <commande> -help » affichent l'aide officielle. Tab complète.\n`); return 0; };

// ===================================================================== git
const short = id => id.slice(0, 7);
function gitNeed(c) { const r = TF.git.root(c.L, c.cwd); if (!r) { c.err('fatal: not a git repository (or any of the parent directories): .git\n'); return null; } return r; }
function relTo(c, root, f) { return P.rel(root, abs(c, f)); }
CMDS.git = (c, a) => {
  const sub = a[0]; const rest = a.slice(1); const L = c.L;
  if (!sub || sub === '--help' || sub === 'help') { c.out('usage: git [-v | --version] [-h | --help] [-C <path>] <command> [<args>]\n\nThese are common Git commands used in various situations:\n   init       Create an empty Git repository or reinitialize an existing one\n   add        Add file contents to the index\n   restore    Restore working tree files\n   status     Show the working tree status\n   diff       Show changes between commits, commit and working tree, etc\n   commit     Record changes to the repository\n   log        Show commit logs\n   switch     Switch branches\n   branch     List, create, or delete branches\n   show       Show various types of objects\n'); return sub ? 0 : 1; }
  if (sub === '--version' || sub === 'version') { c.out('git version 2.47.3\n'); return 0; }
  if (sub === 'init') { const p = abs(c, rest[0] || '.'); if (L.git[p]) { c.out(`Reinitialized existing Git repository in ${p}/.git/\n`); return 0; } FS.mkdirp(L, p); TF.gitInit(L, p); c.out(`Initialized empty Git repository in ${p}/.git/\n`); return 0; }
  const root = gitNeed(c); if (!root) return 128; const g = L.git[root];
  const st = () => TF.git.status(L, root);
  switch (sub) {
    case 'status': { const s = st(); const o = [`On branch ${g.branch}`]; if (!g.commits.length) o.push('', 'No commits yet');
      const rp = f => P.rel(c.cwd, P.join(root, f));
      if (s.staged.length) o.push('', 'Changes to be committed:', `  (use "git ${g.commits.length ? 'restore --staged' : 'rm --cached'} <file>..." to unstage)`, ...s.staged.map(([k, f]) => `\t${pad(k + ':', 12)}${rp(f)}`));
      if (s.unstaged.length) o.push('', 'Changes not staged for commit:', '  (use "git add <file>..." to update what will be committed)', '  (use "git restore <file>..." to discard changes in working directory)', ...s.unstaged.map(([k, f]) => `\t${pad(k + ':', 12)}${rp(f)}`));
      if (s.untracked.length) { const dirs = new Set(); const items = []; for (const f of s.untracked) { const top = f.split('/'); if (top.length > 1 && !Object.keys(g.index).some(x => x.startsWith(top[0] + '/'))) { if (!dirs.has(top[0])) { dirs.add(top[0]); items.push(top[0] + '/'); } } else items.push(f); } o.push('', 'Untracked files:', '  (use "git add <file>..." to include in what will be committed)', ...items.map(f => `\t${rp(f)}${f.endsWith('/') ? '/' : ''}`.replace(/\/\/$/, '/'))); }
      if (!s.staged.length && !s.unstaged.length && !s.untracked.length) o.push(g.commits.length ? 'nothing to commit, working tree clean' : '\nnothing to commit (create/copy files and use "git add" to track)');
      else if (!s.staged.length) o.push('', s.untracked.length && !s.unstaged.length ? 'nothing added to commit but untracked files present (use "git add" to track)' : 'no changes added to commit (use "git add" and/or "git commit -a")');
      c.out(o.join('\n') + '\n'); return 0; }
    case 'add': { const o = opts(rest); const force = o.f.has('f'); if (!o.args.length) { c.out('Nothing specified, nothing added.\nhint: Maybe you wanted to say \'git add .\'?\n'); return 0; } const all = o.f.has('A') || o.f.has('all');
      for (const t of all && !o.args.length ? ['.'] : o.args) { const p = abs(c, t); const rel = P.rel(root, p); const W = TF.git.workTree(L, root);
        if (FS.isFile(L, p)) { if (TF.git.ignored(L, root, rel) && !force) { c.err(`The following paths are ignored by one of your .gitignore files:\n${t}\nhint: Use -f if you really want to add them.\nhint: Disable this message with "git config set advice.addIgnoredFile false"\n`); return 1; } g.index[rel] = FS.read(L, p); continue; }
        if (FS.isDir(L, p)) { const pre = rel === '.' ? '' : rel + '/'; for (const f of Object.keys(W)) if (f.startsWith(pre)) g.index[f] = W[f]; for (const f of Object.keys(g.index)) if (f.startsWith(pre) && !FS.isFile(L, P.join(root, f))) delete g.index[f]; continue; }
        if (rel in g.index) { delete g.index[rel]; continue; }
        c.err(`fatal: pathspec '${t}' did not match any files\n`); return 128; }
      L.ev.push({ n: 'git-add', root }); return 0; }
    case 'rm': { const o = opts(rest); for (const t of o.args) { const rel = relTo(c, root, t); const keys = Object.keys(g.index).filter(f => f === rel || (o.f.has('r') && f.startsWith(rel + '/'))); if (!keys.length) { c.err(`fatal: pathspec '${t}' did not match any files\n`); return 128; } for (const k of keys) { delete g.index[k]; c.out(`rm '${k}'\n`); if (!o.f.has('cached')) FS.rm(L, P.join(root, k)); } } return 0; }
    case 'commit': { const o = opts(rest, '-m:'); if (o.f.has('a')) { for (const f of Object.keys(g.index)) { const s2 = FS.read(L, P.join(root, f)); if (s2 == null) delete g.index[f]; else g.index[f] = s2; } }
      if (o.v.m == null) { c.err('Aborting commit due to empty commit message.\n'); return 1; }
      const H = TF.git.headTree(g); if (eq(H, g.index)) { const s = st(); c.out(`On branch ${g.branch}\n` + (s.unstaged.length || s.untracked.length ? 'Changes not staged for commit:\n' + s.unstaged.map(([k, f]) => `\t${pad(k + ':', 12)}${f}`).join('\n') + (s.untracked.length ? '\nUntracked files:\n' + s.untracked.map(f => '\t' + f).join('\n') : '') + '\n\nno changes added to commit (use "git add" and/or "git commit -a")\n' : 'nothing to commit, working tree clean\n')); return 1; }
      let ins = 0, del = 0; const created = [], removed = []; for (const f of Array.from(new Set(Object.keys(H).concat(Object.keys(g.index))))) { if (eq(H[f], g.index[f])) continue; const ops = TF.lineDiff(H[f] || '', g.index[f] || ''); ins += ops.filter(x => x[0] === '+').length; del += ops.filter(x => x[0] === '-').length; if (!(f in H)) created.push(f); if (!(f in g.index)) removed.push(f); }
      const files = Array.from(new Set(Object.keys(H).concat(Object.keys(g.index)))).filter(f => !eq(H[f], g.index[f])).length;
      const first = !g.commits.length; const id = hex(root + o.v.m + g.commits.length + L.clock, 40);
      g.commits.push({ id, msg: o.v.m, author: 'Quentin Lefèvre <quentin.lefevre@aurora-sport.fr>', t: TF.iso(TF.now(L)), tree: Object.assign({}, g.index) }); g.branches = g.branches || {}; g.branches[g.branch] = id;
      c.out(`[${g.branch}${first ? ' (root-commit)' : ''} ${short(id)}] ${o.v.m}\n ${files} file${files > 1 ? 's' : ''} changed${ins ? `, ${ins} insertion${ins > 1 ? 's' : ''}(+)` : ''}${del ? `, ${del} deletion${del > 1 ? 's' : ''}(-)` : ''}\n` + created.map(f => ` create mode 100644 ${f}\n`).join('') + removed.map(f => ` delete mode 100644 ${f}\n`).join(''));
      L.ev.push({ n: 'git-commit', root, id, msg: o.v.m }); return 0; }
    case 'log': { const o = opts(rest, '-n:'); let cs = g.commits.slice().reverse(); const nm = rest.find(x => /^-\d+$/.test(x)); if (o.v.n || nm) cs = cs.slice(0, Number(o.v.n || nm.slice(1))); if (!cs.length) { c.err(`fatal: your current branch '${g.branch}' does not have any commits yet\n`); return 128; }
      if (o.f.has('oneline')) c.out(cs.map((x, i) => `${short(x.id)} ${i === 0 ? `(HEAD -> ${g.branch}) ` : ''}${x.msg}`).join('\n') + '\n');
      else c.out(cs.map((x, i) => `commit ${x.id}${i === 0 ? ` (HEAD -> ${g.branch})` : ''}\nAuthor: ${x.author}\nDate:   ${new Date(x.t).toUTCString().replace('GMT', '+0000')}\n\n    ${x.msg}\n`).join('\n')); return 0; }
    case 'diff': { const o = opts(rest); const staged = o.f.has('staged') || o.f.has('cached'); const H = TF.git.headTree(g); const A = staged ? H : g.index; const B = staged ? g.index : TF.git.workTree(L, root);
      const only = o.args.map(f => relTo(c, root, f)); const keys = Array.from(new Set(Object.keys(A).concat(staged ? Object.keys(B) : Object.keys(A)))).filter(f => !only.length || only.includes(f)).sort();
      const out = []; for (const f of keys) { const x = A[f], y = staged ? B[f] : (f in B ? B[f] : (FS.read(L, P.join(root, f)))); if (x === y) continue; if (o.f.has('stat') || o.f.has('name-only')) { const ops = TF.lineDiff(x || '', y || ''); const a = ops.filter(z => z[0] === '+').length, d = ops.filter(z => z[0] === '-').length; out.push(o.f.has('name-only') ? f : { f, a, d }); continue; }
        out.push(`diff --git a/${f} b/${f}`); if (x == null) out.push('new file mode 100644'); if (y == null) out.push('deleted file mode 100644'); out.push(`index ${hex(x || '', 7)}..${hex(y || '', 7)}${x != null && y != null ? ' 100644' : ''}`, `--- ${x == null ? '/dev/null' : 'a/' + f}`, `+++ ${y == null ? '/dev/null' : 'b/' + f}`, ...TF.unified(x || '', y || '', 3)); }
      if (o.f.has('stat') && out.length) { const w = Math.max(...out.map(x => x.f.length)), ws = Math.max(...out.map(x => String(x.a + x.d).length)); const A = out.reduce((t, x) => t + x.a, 0), Dl = out.reduce((t, x) => t + x.d, 0); c.out(out.map(x => ` ${pad(x.f, w)} | ${String(x.a + x.d).padStart(ws)} ${'+'.repeat(Math.min(x.a, 40))}${'-'.repeat(Math.min(x.d, 40))}`).join('\n') + `\n ${out.length} file${out.length > 1 ? 's' : ''} changed${A ? `, ${A} insertion${A > 1 ? 's' : ''}(+)` : ''}${Dl ? `, ${Dl} deletion${Dl > 1 ? 's' : ''}(-)` : ''}\n`); L.ev.push({ n: 'git-diff', root, staged }); return 0; }
      if (out.length) c.out(out.join('\n') + '\n'); L.ev.push({ n: 'git-diff', root, staged }); return 0; }
    case 'restore': { const o = opts(rest); const staged = o.f.has('staged'); for (const t of o.args) { const rel = relTo(c, root, t); const pre = rel === '.' ? '' : rel; const keys = Object.keys(staged ? Object.assign({}, g.index, TF.git.headTree(g)) : g.index).filter(f => f === pre || !pre || f.startsWith(pre + '/')); if (!keys.length) { c.err(`error: pathspec '${t}' did not match any file(s) known to git\n`); return 1; } for (const k of keys) { if (staged) { const H = TF.git.headTree(g); if (k in H) g.index[k] = H[k]; else delete g.index[k]; } else FS.write(L, P.join(root, k), g.index[k]); } } L.ev.push({ n: 'git-restore', root, staged }); return 0; }
    case 'checkout': { if (rest[0] === '--') return CMDS.git(c, ['restore'].concat(rest.slice(1))); if (rest[0] === '-b') { g.branches[rest[1]] = g.branches[g.branch]; g.branch = rest[1]; c.out(`Switched to a new branch '${rest[1]}'\n`); return 0; } if (g.branches[rest[0]] !== undefined) { g.branch = rest[0]; c.out(`Switched to branch '${rest[0]}'\n`); return 0; } c.err(`error: pathspec '${rest[0]}' did not match any file(s) known to git\n`); return 1; }
    case 'switch': { if (rest[0] === '-c' || rest[0] === '--create') { if (g.branches[rest[1]] !== undefined) { c.err(`fatal: a branch named '${rest[1]}' already exists\n`); return 128; } g.branches[rest[1]] = g.branches[g.branch]; g.branch = rest[1]; c.out(`Switched to a new branch '${rest[1]}'\n`); return 0; } if (g.branches[rest[0]] === undefined) { c.err(`fatal: invalid reference: ${rest[0]}\n`); return 128; } g.branch = rest[0]; c.out(`Switched to branch '${rest[0]}'\n`); return 0; }
    case 'branch': { c.out(Object.keys(g.branches || { main: 1 }).sort().map(b => (b === g.branch ? '* ' : '  ') + b).join('\n') + '\n'); return 0; }
    case 'show': { const x = g.commits[g.commits.length - 1]; if (!x) { c.err('fatal: your current branch does not have any commits yet\n'); return 128; } const prev = g.commits.length > 1 ? g.commits[g.commits.length - 2].tree : {}; const files = Array.from(new Set(Object.keys(prev).concat(Object.keys(x.tree)))).filter(f => prev[f] !== x.tree[f]); c.out(`commit ${x.id} (HEAD -> ${g.branch})\nAuthor: ${x.author}\nDate:   ${new Date(x.t).toUTCString().replace('GMT', '+0000')}\n\n    ${x.msg}\n\n` + (rest.includes('--stat') ? files.map(f => ` ${f}`).join('\n') : files.map(f => [`diff --git a/${f} b/${f}`, `--- ${prev[f] == null ? '/dev/null' : 'a/' + f}`, `+++ ${x.tree[f] == null ? '/dev/null' : 'b/' + f}`, ...TF.unified(prev[f] || '', x.tree[f] || '', 3)].join('\n')).join('\n')) + '\n'); return 0; }
    case 'config': return 0;
  }
  c.err(`git: '${sub}' is not a git command. See 'git --help'.\n`); return 1;
};

// ===================================================================== AWS CLI (lecture et quelques actions)
const J = o => JSON.stringify(o, null, 4) + '\n';
const tagsArr = t => Object.keys(t || {}).sort().map(k => ({ Key: k, Value: t[k] }));
CMDS.aws = (c, a) => {
  const L = c.L; const o = opts(a, '--bucket:--prefix:--key:--group-ids:--instance-ids:--filters:--query:--output:--region:--profile:--security-group-rule-ids:--group-id:--instance-id:--instance-type:');
  const [svc, op, ...rest] = o.args;
  const bad = m => { c.err(`\nusage: aws [options] <command> <subcommand> [<subcommand> ...] [parameters]\nTo see help text, you can run:\n\n  aws help\n  aws <command> help\n  aws <command> <subcommand> help\n\naws: error: ${m}\n`); return 252; };
  if (!svc || svc === 'help') return bad('the following arguments are required: command');
  if (svc === '--version') { c.out('aws-cli/2.27.42 Python/3.13.4 Linux/6.12.48-1-amd64 exe/x86_64.debian.13\n'); return 0; }
  const T = t => Object.values((L.cloud.r[t]) || {});
  if (svc === 'sts' && op === 'get-caller-identity') { c.out(J({ UserId: 'AROAWE4ZK7Q3TB5XN2LM7:quentin', Account: TF.ACCOUNT, Arn: `arn:aws:sts::${TF.ACCOUNT}:assumed-role/AuroraInfraAdmin/quentin` })); return 0; }
  if (svc === 's3' && op === 'ls') {
    const tgt = rest[0]; if (!tgt) { c.out(T('aws_s3_bucket').map(b => `2026-${b.id === 'aurora-tfstate' ? '03-02 09:14:27' : '12-16 08:4' + (b.id.length % 10) + ':12'} ${b.id}`).sort().join('\n') + '\n'); return 0; }
    const m = /^s3:\/\/([^/]+)\/?(.*)$/.exec(tgt); if (!m) return bad(`argument path: Invalid argument type`); const b = L.s3[m[1]]; if (!L.cloud.r.aws_s3_bucket || !L.cloud.r.aws_s3_bucket[m[1]]) { c.err(`\nAn error occurred (NoSuchBucket) when calling the ListObjectsV2 operation: The specified bucket does not exist\n`); return 1; }
    const keys = Object.keys((b && b.obj) || {}).filter(k => TF.s3.get(L, m[1], k) && k.startsWith(m[2])).sort(); const recursive = o.f.has('recursive');
    if (recursive) { c.out(keys.map(k => { const v = TF.s3.get(L, m[1], k); return `${v.t.replace('T', ' ').replace('Z', '')} ${String(v.size).padStart(10)} ${k}`; }).join('\n') + (keys.length ? '\n' : '')); L.ev.push({ n: 's3ls', bucket: m[1], prefix: m[2] }); return keys.length ? 0 : 1; }
    const seen = new Set(); const lines = []; for (const k of keys) { const r = k.slice(m[2].length); const i = r.indexOf('/'); if (i >= 0) { const d = r.slice(0, i + 1); if (!seen.has(d)) { seen.add(d); lines.push(`                           PRE ${d}`); } } else { const v = TF.s3.get(L, m[1], k); lines.push(`${v.t.replace('T', ' ').replace('Z', '')} ${String(v.size).padStart(10)} ${r}`); } }
    c.out(lines.join('\n') + (lines.length ? '\n' : '')); L.ev.push({ n: 's3ls', bucket: m[1], prefix: m[2] }); return lines.length ? 0 : 1;
  }
  if (svc === 's3' && op === 'cp') { const m = /^s3:\/\/([^/]+)\/(.+)$/.exec(rest[0] || ''); if (!m || rest[1] !== '-') return bad('this simulation supports « aws s3 cp s3://bucket/key - » (lecture vers la sortie standard)'); const v = TF.s3.get(L, m[1], m[2]); if (!v) { c.err(`fatal error: An error occurred (404) when calling the HeadObject operation: Key "${m[2]}" does not exist\n`); return 1; } c.out(v.body + (v.body.endsWith('\n') ? '' : '\n')); L.ev.push({ n: 's3cp', bucket: m[1], key: m[2] }); return 0; }
  if (svc === 's3' && op === 'rm') { const m = /^s3:\/\/([^/]+)\/(.+)$/.exec(rest[0] || ''); if (!m) return bad('argument paths: Invalid argument type'); if (!TF.s3.get(L, m[1], m[2])) { c.out(`delete: s3://${m[1]}/${m[2]}\n`); return 0; } TF.s3.del(L, m[1], m[2]); c.out(`delete: s3://${m[1]}/${m[2]}\n`); L.ev.push({ n: 's3rm', bucket: m[1], key: m[2] }); return 0; }
  if (svc === 's3api' && op === 'get-bucket-versioning') { const b = o.v.bucket; if (!b || !L.cloud.r.aws_s3_bucket[b]) { c.err(`\nAn error occurred (NoSuchBucket) when calling the GetBucketVersioning operation: The specified bucket does not exist\n`); return 254; } const st = (L.s3[b] && L.s3[b].versioning) || 'Disabled'; c.out(st === 'Disabled' ? '' : J({ Status: st })); return 0; }
  if (svc === 's3api' && op === 'list-object-versions') { const b = o.v.bucket; const bm = L.s3[b]; if (!bm) { c.err(`\nAn error occurred (NoSuchBucket) when calling the ListObjectVersions operation: The specified bucket does not exist\n`); return 254; } const vs = []; const dm = []; for (const [k, arr] of Object.entries(bm.obj)) { if (o.v.prefix && !k.startsWith(o.v.prefix)) continue; arr.forEach((v, i) => { const e = { Key: k, VersionId: v.vid, IsLatest: i === arr.length - 1, LastModified: v.t.replace('Z', '+00:00') }; if (v.del) dm.push(e); else vs.push(Object.assign({ ETag: `"${hex(v.body || '', 32)}"`, Size: v.size, StorageClass: 'STANDARD' }, e)); }); } c.out(J(Object.assign({ Versions: vs.reverse() }, dm.length ? { DeleteMarkers: dm } : {}, { RequestCharged: null }))); return 0; }
  if (svc === 'ec2' && op === 'describe-instances') { const ids = o.v['instance-ids'] ? o.v['instance-ids'].split(/[ ,]/) : null; const xs = T('aws_instance').filter(i => !ids || ids.includes(i.id)); if (ids && !xs.length) { c.err(`\nAn error occurred (InvalidInstanceID.NotFound) when calling the DescribeInstances operation: The instance ID '${ids[0]}' does not exist\n`); return 254; } c.out(J({ Reservations: xs.map(i => ({ ReservationId: 'r-0' + hex(i.id, 16), OwnerId: TF.ACCOUNT, Instances: [{ InstanceId: i.id, ImageId: i.ami, InstanceType: i.instance_type, State: { Code: 16, Name: 'running' }, PrivateIpAddress: i.private_ip, SubnetId: i.subnet_id, SecurityGroups: (i.vpc_security_group_ids || []).map(g => ({ GroupId: g, GroupName: ((L.cloud.r.aws_security_group || {})[g] || {}).name || 'default' })), MetadataOptions: { HttpTokens: i.metadata_options[0].http_tokens, HttpEndpoint: 'enabled' }, Tags: tagsArr(i.tags_all) }] })) })); return 0; }
  if (svc === 'ec2' && op === 'describe-security-groups') { const ids = o.v['group-ids'] ? o.v['group-ids'].split(/[ ,]/) : null; const xs = T('aws_security_group').filter(g => !ids || ids.includes(g.id)); c.out(J({ SecurityGroups: xs.map(g => ({ GroupId: g.id, GroupName: g.name, Description: g.description, VpcId: g.vpc_id, OwnerId: TF.ACCOUNT, IpPermissions: T('aws_vpc_security_group_ingress_rule').filter(r => r.security_group_id === g.id).map(r => ({ IpProtocol: r.ip_protocol, FromPort: r.from_port, ToPort: r.to_port, IpRanges: r.cidr_ipv4 ? [{ CidrIp: r.cidr_ipv4, Description: r.description || undefined }] : [] })), Tags: tagsArr(g.tags_all) })) })); L.ev.push({ n: 'aws-sg' }); return 0; }
  if (svc === 'ec2' && op === 'describe-security-group-rules') { const f = /Name=group-id,Values=([\w-]+)/.exec(o.v.filters || ''); const xs = T('aws_vpc_security_group_ingress_rule').map(r => Object.assign({ eg: false }, r)).concat(T('aws_vpc_security_group_egress_rule').map(r => Object.assign({ eg: true }, r))).filter(r => !f || r.security_group_id === f[1]); c.out(J({ SecurityGroupRules: xs.map(r => ({ SecurityGroupRuleId: r.id, GroupId: r.security_group_id, GroupOwnerId: TF.ACCOUNT, IsEgress: r.eg, IpProtocol: r.ip_protocol, FromPort: r.from_port == null ? -1 : r.from_port, ToPort: r.to_port == null ? -1 : r.to_port, CidrIpv4: r.cidr_ipv4, Description: r.description || undefined, Tags: tagsArr(r.tags_all) })) })); L.ev.push({ n: 'aws-sgr' }); return 0; }
  if (svc === 'ec2' && op === 'describe-vpcs') { c.out(J({ Vpcs: T('aws_vpc').map(v => ({ VpcId: v.id, CidrBlock: v.cidr_block, State: 'available', IsDefault: false, OwnerId: TF.ACCOUNT, Tags: tagsArr(v.tags_all) })) })); return 0; }
  if (svc === 'rds' && op === 'describe-db-instances') { c.out(J({ DBInstances: T('aws_db_instance').map(d => ({ DBInstanceIdentifier: d.identifier, DBInstanceClass: d.instance_class, Engine: d.engine, EngineVersion: d.engine_version, DBInstanceStatus: 'available', Endpoint: { Address: d.address, Port: 5432 }, StorageEncrypted: !!d.storage_encrypted, DeletionProtection: !!d.deletion_protection, DbiResourceId: d.resource_id })) })); return 0; }
  if (svc === 'ec2' && op === 'revoke-security-group-ingress') { const ids = (o.v['security-group-rule-ids'] || '').split(/[ ,]/).filter(Boolean); const tb = L.cloud.r.aws_vpc_security_group_ingress_rule || {}; for (const id of ids) { if (!tb[id]) { c.err(`\nAn error occurred (InvalidSecurityGroupRuleId.NotFound) when calling the RevokeSecurityGroupIngress operation: The security group rule ID '${id}' does not exist\n`); return 254; } delete tb[id]; } c.out(J({ Return: true })); L.ev.push({ n: 'aws-revoke', ids }); return 0; }
  return bad(`argument operation: Invalid choice, valid choices are (simulation) : sts get-caller-identity, s3 ls|cp|rm, s3api get-bucket-versioning|list-object-versions, ec2 describe-instances|describe-security-groups|describe-security-group-rules|describe-vpcs|revoke-security-group-ingress, rds describe-db-instances`);
};

// ===================================================================== terraform : options, aide, diagnostics
const TF_HELP = `Usage: terraform [global options] <subcommand> [args]

The available commands for execution are listed below.
The primary workflow commands are given first, followed by
less common or more advanced commands.

Main commands:
  init          Prepare your working directory for other commands
  validate      Check whether the configuration is valid
  plan          Show changes required by the current configuration
  apply         Create or update infrastructure
  destroy       Destroy previously-created infrastructure

All other commands:
  console       Try Terraform expressions at an interactive command prompt
  fmt           Reformat your configuration in the standard style
  force-unlock  Release a stuck lock on the current workspace
  get           Install or upgrade remote Terraform modules
  graph         Generate a Graphviz graph of the steps in an operation
  import        Associate existing infrastructure with a Terraform resource
  login         Obtain and save credentials for a remote host
  logout        Remove locally-stored credentials for a remote host
  metadata      Metadata related commands
  modules       Show all declared modules in a working directory
  output        Show output values from your root module
  providers     Show the providers required for this configuration
  refresh       Update the state to match remote systems
  show          Show the current state or a saved plan
  state         Advanced state management
  taint         Mark a resource instance as not fully functional
  test          Execute integration tests for Terraform modules
  untaint       Remove the 'tainted' state from a resource instance
  version       Show the current Terraform version
  workspace     Workspace management

Global options (use these before the subcommand, if any):
  -chdir=DIR    Switch to a different working directory before executing the
                given subcommand.
  -help         Show this help output, or the help for a specified subcommand.
  -version      An alias for the "version" subcommand.
`;
const SUBHELP = {
  init: 'Usage: terraform [global options] init [options]\n\n  Initialize a new or existing Terraform working directory by creating\n  initial files, loading any remote state, downloading modules, etc.\n\nOptions:\n\n  -backend-config=path    Configuration to be merged with what is in the\n                          configuration file\'s \'backend\' block. This can be\n                          either a path to an HCL file with key/value\n                          assignments (same format as terraform.tfvars) or a\n                          \'key=value\' format, and can be specified multiple\n                          times.\n  -force-copy             Suppress prompts about copying state data when\n                          initializing a new state backend.\n  -migrate-state          Reconfigure a backend, and attempt to migrate any\n                          existing state.\n  -reconfigure            Reconfigure a backend, ignoring any saved\n                          configuration.\n  -upgrade                Install the latest module and provider versions\n                          allowed within configured constraints.\n  -input=false            Disable interactive prompts.\n',
  plan: 'Usage: terraform [global options] plan [options]\n\n  Generates a speculative execution plan, showing what actions Terraform\n  would take to apply the current configuration.\n\nPlan Customization Options:\n\n  -destroy            Select the "destroy" planning mode.\n  -refresh-only       Select the "refresh only" planning mode.\n  -refresh=false      Skip checking for external changes to remote objects.\n  -replace=resource   Force replacement of a particular resource instance.\n  -target=resource    Limit the planning operation to only the given module,\n                      resource, or resource instance and all of its\n                      dependencies.\n  -var \'foo=bar\'      Set a value for one of the input variables.\n  -var-file=filename  Load variable values from the given file.\n\nOther Options:\n\n  -detailed-exitcode  Return detailed exit codes when the command exits:\n                        0 - Succeeded, diff is empty (no changes)\n                        1 - Errored\n                        2 - Succeeded, there is a diff\n  -generate-config-out=path  (Experimental) If import blocks are present in\n                      configuration, instructs Terraform to generate HCL for\n                      any imported resources not already present.\n  -input=true         Ask for input for variables if not directly set.\n  -lock=false         Don\'t hold a state lock during the operation.\n  -lock-timeout=0s    Duration to retry a state lock.\n  -out=path           Write a plan file to the given path.\n',
  apply: 'Usage: terraform [global options] apply [options] [PLAN]\n\n  Creates or updates infrastructure according to Terraform configuration\n  files in the current directory.\n\nOptions:\n\n  -auto-approve          Skip interactive approval of plan before applying.\n  -lock=false            Don\'t hold a state lock during the operation.\n  -input=true            Ask for input for variables if not directly set.\n\n  If you don\'t provide a saved plan file then this command will also accept\n  all of the plan-customization options accepted by the terraform plan command.\n',
  state: 'Usage: terraform [global options] state <subcommand> [options] [args]\n\n  This command has subcommands for advanced state management.\n\nSubcommands:\n    identities          List the identities of resources in the state\n    list                List resources in the state\n    mv                  Move an item in the state\n    pull                Pull current state and output to stdout\n    push                Update remote state from a local state file\n    replace-provider    Replace provider in the state\n    rm                  Remove instances from the state\n    show                Show a resource in the state\n',
  workspace: 'Usage: terraform [global options] workspace\n\n  new, list, show, select and delete Terraform workspaces.\n\nSubcommands:\n    delete    Delete a workspace\n    list      List Workspaces\n    new       Create a new workspace\n    select    Select a workspace\n    show      Show the name of the current workspace\n',
  import: 'Usage: terraform [global options] import [options] ADDR ID\n\n  Import existing infrastructure into your Terraform state.\n\n  This will find and import the specified resource into your Terraform\n  state, allowing existing infrastructure to come under Terraform\n  management without having to be initially created by Terraform.\n\n  The current implementation of Terraform import can only import resources\n  into the state. It does not generate configuration. Because of this, prior\n  to running terraform import it is necessary to write manually a resource\n  configuration block for the resource, to which the imported object will be\n  mapped.\n\n  Consider using an import block with terraform plan -generate-config-out\n  instead.\n',
  fmt: 'Usage: terraform [global options] fmt [options] [target...]\n\n  Rewrites all Terraform configuration files to a canonical format.\n\nOptions:\n\n  -list=false    Don\'t list files whose formatting differs\n  -write=false   Don\'t write to source files\n  -diff          Display diffs of formatting changes\n  -check         Check if the input is formatted. Exit status will be 0 if all\n                 input is properly formatted and non-zero otherwise.\n  -recursive     Also process files in subdirectories.\n',
};
const SUBS = ['init', 'validate', 'plan', 'apply', 'destroy', 'console', 'fmt', 'force-unlock', 'get', 'graph', 'import', 'login', 'logout', 'metadata', 'modules', 'output', 'providers', 'refresh', 'show', 'state', 'taint', 'test', 'untaint', 'version', 'workspace'];
const STRF = ['out', 'var', 'var-file', 'target', 'replace', 'backend-config', 'generate-config-out', 'lock-timeout', 'state', 'chdir', 'parallelism', 'id'];
function tfOpts(args) {
  const f = {}; const multi = { var: [], 'var-file': [], target: [], replace: [], 'backend-config': [] }; const pos = []; const order = [];
  for (let i = 0; i < args.length; i++) { const a = args[i]; const m = /^--?([\w-]+)(?:=([\s\S]*))?$/.exec(a); if (!m || a === '-') { pos.push(a); continue; } let [, k, v] = m; if (v === undefined && STRF.includes(k) && args[i + 1] != null && !/^-/.test(args[i + 1])) v = args[++i]; if (v === undefined) v = true; if (k in multi) { multi[k].push(v); if (k === 'var' || k === 'var-file') order.push([k === 'var' ? 'var' : 'file', v]); } else f[k] = v; }
  return { f, multi, pos, order };
}
const bool = v => v === true || v === 'true';
function diagOut(c, ds, cwd) { return ds.map(d => TF.renderDiag(c.L, d, cwd)).join('\n'); }
function tfDir(c) { return c.tfdir || c.cwd; }
const outVal = (v, sens) => sens ? '<sensitive>' : TF.hcl(v);
function outputsBlock(st) { const o = (st && st.outputs) || {}; const ks = Object.keys(o).sort(); if (!ks.length) return ''; return '\nOutputs:\n\n' + ks.map(k => `${k} = ${outVal(o[k].value, o[k].sensitive)}`).join('\n'); }
function planOpts(c, t, extra) { const f = t.f; return Object.assign({ cwd: c.cwd, varArgs: t.order, targets: t.multi.target, replace: t.multi.replace, refresh: f.refresh === undefined ? true : bool(f.refresh), refreshOnly: bool(f['refresh-only']), destroy: bool(f.destroy), input: f.input === undefined ? true : bool(f.input), genConfig: f['generate-config-out'] && f['generate-config-out'] !== true ? f['generate-config-out'] : null }, extra || {}); }
function lockWrap(c, dir, t, op, fn) {
  const L = c.L; if (t.f.lock !== undefined && !bool(t.f.lock)) return fn();
  const ws = TF.wsCur(L, dir); const r = TF.lock.acquire(L, dir, ws, op);
  const pre = t.f['lock-timeout'] ? 'Acquiring state lock. This may take a few moments...\n' : '';
  if (!r.ok) { c.err(pre + TF.lockErr(r.info) + '\n'); L.ev.push({ n: 'lock-blocked', dir, id: r.info.ID }); return 1; }
  if (pre) c.out(pre);
  try { return fn(); } finally { if (r.id) TF.lock.release(L, dir, ws, r.id); if (pre) c.out('Releasing state lock. This may take a few moments...\n'); }
}
function needVar(c, PS, again) {
  const v = PS.askVarDef; const q = `var.${PS.askVar}\n${v.desc ? '  ' + v.desc + '\n' : ''}\n  Enter a value: `;
  return { ask: q.split('\n').pop(), out: q.split('\n').slice(0, -1).join('\n'), secret: !!v.sensitive, cont: resume(c, (s, ans) => again(s, ['var', `${PS.askVar}=${ans}`])) };
}
// ---- plan / apply / destroy
function runPlanLike(c, t, kind, extraVars) {
  const L = c.L; const dir = tfDir(c); const f = t.f;
  if (kind === 'apply' && t.pos[0]) return applySaved(c, t, t.pos[0]);
  const o = planOpts(c, t, { destroy: kind === 'destroy' || bool(f.destroy) }); o.varArgs = o.varArgs.concat(extraVars || []);
  if (o.refreshOnly && o.destroy) { c.err(diagOut(c, [TF.D('error', 'Incompatible plan mode options', 'The -destroy and -refresh-only options are mutually-exclusive.')], dir) + '\n'); return 1; }
  let PS; const code0 = lockWrap(c, dir, t, kind === 'plan' ? 'OperationTypePlan' : 'OperationTypeApply', () => { PS = TF.plan(L, dir, o); return 0; });
  if (code0) return code0;
  if (PS.askVar) return needVar(c, PS, (s, extra) => runPlanLike(s, t, kind, (extraVars || []).concat([extra])));
  const head = PS.dataReads.map(d => `${d.addr}: Reading...\n${d.addr}: Read complete after 0s [id=${d.id}]`).concat(PS.refreshed.map(r => `${r.addr}: Refreshing state... [id=${r.id}]`)).join('\n');
  if (PS.generated) c.out(`\n${PS.errors.length ? '' : ''}`);
  if (PS.errors.length) { if (head) c.out(head + '\n'); const w = PS.warnings.length ? diagOut(c, PS.warnings, dir) + '\n' : ''; c.err(w + diagOut(c, PS.errors, dir) + '\n'); L.ev.push({ n: kind, dir, ok: false, errs: PS.errors.map(e => e.sum) }); return 1; }
  const txt = TF.renderPlan(PS, o.refreshOnly ? 'refresh' : kind === 'destroy' ? 'destroy' : 'plan').join('\n');
  const warns = PS.warnings.length ? '\n' + diagOut(c, PS.warnings, dir) : '';
  const changes = TF.hasChanges(PS) || (o.refreshOnly && PS.drift.length);
  const ws = PS.ws;
  if (kind === 'plan') {
    let tail = '';
    if (PS.generated) tail += `\n${TF.RULE}\n\nTerraform has generated configuration and written it to ${P.rel(c.cwd, PS.generated.path)}. Please review the configuration and edit it as necessary before adding it to version control.\n`;
    if (f.out && f.out !== true) { const p = abs(c, f.out); FS.write(L, p, 'PK\u0003\u0004 terraform plan'); L.plans[p] = { dir, ws, opts: JSON.parse(JSON.stringify(Object.assign({}, o, { genConfig: null }))), serial: PS.stateBefore ? PS.stateBefore.serial : -1, lineage: PS.stateBefore ? PS.stateBefore.lineage : null, text: txt, changes, t: L.clock }; tail += `\n\n${TF.RULE}\n\nSaved the plan to: ${f.out}\n\nTo perform exactly these actions, run the following command to apply:\n    terraform apply "${f.out}"`; }
    else if (changes) tail += `\n\n${TF.RULE}\n\nNote: You didn't use the -out option to save this plan, so Terraform can't\nguarantee to take exactly these actions if you run "terraform apply" now.`;
    c.out(txt.replace(/^\n+/, '') + warns + tail + '\n');
    L.ev.push({ n: 'plan', dir, ws, ok: true, changes, refreshOnly: o.refreshOnly, destroy: o.destroy, drift: PS.drift.length, out: f.out && f.out !== true ? abs(c, f.out) : null, acts: (PS.actions || []).map(p => [p.addr, p.action]), gen: !!PS.generated, targets: o.targets.slice() });
    L.last.plan = { dir, text: txt, t: L.clock };
    return bool(f['detailed-exitcode']) && changes ? 2 : 0;
  }
  // apply / destroy
  c.out(txt.replace(/^\n+/, '') + warns + '\n');
  if (!changes) { L.ev.push({ n: kind, dir, ws, ok: true, noop: true, refreshOnly: o.refreshOnly }); c.out(`\n${kind === 'destroy' ? 'Destroy' : 'Apply'} complete! Resources: 0 ${kind === 'destroy' ? 'destroyed' : 'added, 0 changed, 0 destroyed'}.\n` + (kind === 'destroy' ? '' : outputsBlock(TF.readState(L, dir, ws).st) + '\n')); return 0; }
  const doIt = () => doApply(c, t, PS, kind, o);
  if (bool(f['auto-approve'])) return doIt();
  const q = o.refreshOnly ? `\nWould you like to update the Terraform state to reflect these detected changes?\n  Terraform will write these changes to the state without modifying any real\n  infrastructure.\n  There is no undo. Only 'yes' will be accepted to confirm.\n\n  Enter a value: ` : kind === 'destroy' ? `\nDo you really want to destroy all resources${ws !== 'default' ? ` in workspace "${ws}"` : ''}?\n  Terraform will destroy all your managed infrastructure, as shown above.\n  There is no undo. Only 'yes' will be accepted to confirm.\n\n  Enter a value: ` : `\nDo you want to perform these actions${ws !== 'default' ? ` in workspace "${ws}"` : ''}?\n  Terraform will perform the actions described above.\n  Only 'yes' will be accepted to approve.\n\n  Enter a value: `;
  return { ask: q.split('\n').pop(), out: q.split('\n').slice(0, -1).join('\n'), cont: resume(c, (s, ans) => { if (String(ans).trim() !== 'yes') { L.ev.push({ n: kind, dir, ok: false, cancelled: true }); s.out(`\n${kind === 'destroy' ? 'Destroy' : 'Apply'} cancelled.\n`); return 1; } return doApply(s, t, PS, kind, o); }) };
}
function doApply(c, t, PS, kind, o) {
  const L = c.L; const dir = PS.dir;
  return lockWrap(c, dir, t, 'OperationTypeApply', () => {
    if (o.refreshOnly) { TF.applyRefreshOnly(L, PS); c.out('\nApply complete! Resources: 0 added, 0 changed, 0 destroyed.\n' + outputsBlock(PS.stateAfter) + '\n'); L.ev.push({ n: 'apply', dir, ws: PS.ws, ok: true, refreshOnly: true }); return 0; }
    const r = TF.apply(L, PS); const cn = TF.counts(PS);
    if (r.log.length) c.out(r.log.join('\n') + '\n');
    if (r.errs.length) { c.err(diagOut(c, r.errs, dir) + '\n'); L.ev.push({ n: kind, dir, ws: PS.ws, ok: false, errs: r.errs.map(e => e.sum) }); return 1; }
    if (kind === 'destroy') c.out(`\nDestroy complete! Resources: ${cn.del} destroyed.\n`);
    else c.out(`\nApply complete! Resources: ${cn.imp ? cn.imp + ' imported, ' : ''}${cn.add} added, ${cn.chg} changed, ${cn.del} destroyed.\n` + outputsBlock(PS.stateAfter) + '\n');
    L.ev.push({ n: kind, dir, ws: PS.ws, ok: true, counts: cn, acts: (PS.actions || []).map(p => [p.addr, p.action]), moves: PS.moves.length, imports: PS.imports.length, targets: (o.targets || []).slice() });
    return 0;
  });
}
function applySaved(c, t, file) {
  const L = c.L; const p = abs(c, file); const sp = L.plans[p];
  if (!FS.isFile(L, p) || !sp) { c.err(diagOut(c, [TF.D('error', `Failed to load "${file}" as a plan file`, FS.isFile(L, p) ? 'The given file is not a valid plan file: zip: not a valid zip file' : `stat ${file}: no such file or directory`)], c.cwd) + '\n'); return 1; }
  if (t.order.length) { c.err(diagOut(c, [TF.D('error', "Can't set variables when applying a saved plan", 'The -var and -var-file options cannot be used when applying a saved plan file, because a saved plan includes the variable values that were set when it was created.')], c.cwd) + '\n'); return 1; }
  const cur = TF.readState(L, sp.dir, sp.ws).st;
  if ((cur ? cur.serial : -1) !== sp.serial || (cur && sp.lineage && cur.lineage !== sp.lineage)) { c.err(diagOut(c, [TF.D('error', 'Saved plan is stale', 'The given plan file can no longer be applied because the state was changed by another operation after the plan was created.')], c.cwd) + '\n'); L.ev.push({ n: 'apply', dir: sp.dir, ok: false, stale: true }); return 1; }
  if (TF.wsCur(L, sp.dir) !== sp.ws) { c.err(diagOut(c, [TF.D('error', 'Saved plan is for a different workspace', `The given plan file was created for workspace "${sp.ws}", but the current workspace is "${TF.wsCur(L, sp.dir)}".`)], c.cwd) + '\n'); return 1; }
  let PS; const code0 = lockWrap(c, sp.dir, t, 'OperationTypeApply', () => { PS = TF.plan(L, sp.dir, Object.assign({}, sp.opts, { input: false })); return 0; }); if (code0) return code0;
  if (PS.errors.length) { c.err(diagOut(c, PS.errors, sp.dir) + '\n'); return 1; }
  if (!sp.changes) { c.out('\nApply complete! Resources: 0 added, 0 changed, 0 destroyed.\n'); return 0; }
  const k = sp.opts.destroy ? 'destroy' : 'apply';
  const code = doApply(c, t, PS, k, sp.opts); if (!code) { L.ev.push({ n: 'apply-planfile', dir: sp.dir, file: p }); delete L.plans[p]; L.plans[p] = Object.assign({}, sp, { used: true }); }
  return code;
}
// ---- autres sous-commandes
function stateOrErr(c, dir) { const r = TF.readState(c.L, dir, TF.wsCur(c.L, dir)); if (r.err) { c.err(diagOut(c, [TF.D('error', 'Failed to load state', r.err)], dir) + '\n'); return null; } if (!r.st) { c.err('No state file was found!\n\nState management commands require a state file. Run this command\nin a directory where Terraform has been run or use the -state flag\nto point the command to a specific state location.\n'); return null; } return r.st; }
function needInit(c, dir, cmd) { const root = TF.loadModule(c.L, dir); const pe = root.diags.filter(d => d.sev === 'error'); if (pe.length) { c.err(diagOut(c, pe, dir) + '\n'); return null; } const ic = TF.initCheck(c.L, dir, root, cmd); if (ic.length) { c.err(diagOut(c, ic, dir) + '\n'); return null; } return root; }
const T = {};
T.version = (c, t) => { const lk = TF.lockFile(c.L, tfDir(c)) || {}; c.out(`Terraform v${TF.TFV}\non linux_amd64\n` + Object.keys(lk).sort().map(k => `+ provider ${TF.PROV_ADDR(k)} v${lk[k].version}`).join('\n') + (Object.keys(lk).length ? '\n' : '')); return 0; };
T.init = (c, t) => {
  const dir = tfDir(c); const f = t.f; if (f.backend === 'false') { c.out('Initializing provider plugins...\n'); }
  const r = TF.init(c.L, dir, { cwd: c.cwd, upgrade: bool(f.upgrade), reconfigure: bool(f.reconfigure), migrate: bool(f['migrate-state']), forceCopy: bool(f['force-copy']), backendConfig: t.multi['backend-config'] });
  if (r.ask) { if (f.input === 'false') { c.err(r.out + '\n' + diagOut(c, [TF.D('error', 'Failed to save state', 'Migration requires interactive confirmation; use -force-copy to copy state without prompting.')], dir) + '\n'); return 1; } c.out(r.out + '\n'); const q = r.ask.split('\n'); return { ask: q.pop(), out: q.join('\n'), cont: resume(c, (s, ans) => { const r2 = r.cont(ans); (r2.code ? s.err : s.out)(r2.out + '\n'); return r2.code; }) }; }
  (r.code ? c.err : c.out)(r.out + '\n'); return r.code;
};
T.get = (c, t) => { const r = TF.init(c.L, tfDir(c), { cwd: c.cwd }); const m = r.out.split('\n').filter(l => /^- \S+ in /.test(l)); c.out(m.join('\n') + (m.length ? '\n' : '')); return r.code; };
T.validate = (c, t) => {
  const dir = tfDir(c); const L = c.L; const root = TF.loadModule(L, dir);
  let ds = TF.validateModule(L, root); for (const cc of TF.collectModuleCalls(L, root)) if (cc.local && FS.isDir(L, cc.dir)) ds = ds.concat(TF.validateModule(L, TF.loadModule(L, cc.dir)));
  if (!ds.some(d => d.sev === 'error')) { const ic = TF.initCheck(L, dir, root, 'validate'); ds = ds.concat(ic); }
  const errs = ds.filter(d => d.sev === 'error'), warns = ds.filter(d => d.sev === 'warning');
  if (bool(t.f.json)) { c.out(JSON.stringify({ format_version: '1.0', valid: !errs.length, error_count: errs.length, warning_count: warns.length, diagnostics: ds.map(d => ({ severity: d.sev, summary: d.sum, detail: d.det, range: d.file ? { filename: d.file, start: { line: d.line } } : undefined })) }, null, 2) + '\n'); return errs.length ? 1 : 0; }
  if (errs.length) { c.err(diagOut(c, warns.concat(errs), dir) + '\n'); L.ev.push({ n: 'validate', dir, ok: false }); return 1; }
  c.out((warns.length ? diagOut(c, warns, dir) + '\n' : '') + (warns.length ? 'Success! The configuration is valid, but there were some\nvalidation warnings as shown above.\n' : 'Success! The configuration is valid.\n') + '\n'); L.ev.push({ n: 'validate', dir, ok: true }); return 0;
};
T.fmt = (c, t) => {
  const L = c.L; const f = t.f; const targets = t.pos.length ? t.pos : ['.']; const check = bool(f.check), diff = bool(f.diff), write = f.write === undefined ? !check : bool(f.write), list = f.list === undefined ? true : bool(f.list);
  const files = []; for (const x of targets) { const p = abs(c, x); if (FS.isFile(L, p)) files.push(p); else if (FS.isDir(L, p)) { for (const k of (bool(f.recursive) ? FS.walk(L, p) : FS.ls(L, p).map(n => P.join(p, n)))) if (/\.(tf|tfvars)$/.test(k) && FS.isFile(L, k) && !k.includes('/.terraform/')) files.push(k); } else { c.err(diagOut(c, [TF.D('error', 'No file or directory at ' + x, `There is no file or directory at ${x}.`)], c.cwd) + '\n'); return 2; } }
  let changed = 0, code = 0;
  for (const p of files.sort()) { const src = FS.read(L, p); let out; try { out = TF.fmt(src, P.base(p)); } catch (e) { if (e instanceof TF.HclErr) { c.err(diagOut(c, [TF.D('error', e.sum, e.det, P.rel(c.cwd, p), e.line)], c.cwd).replace(/│   on (\S+) line (\d+):\n│ +\d+: [^\n]*\n/, (m) => m) + '\n'); code = 2; continue; } throw e; } if (out === src) continue; changed++; const rel = P.rel(c.cwd, p); if (list) c.out(rel + '\n'); if (diff) c.out(`--- old/${rel}\n+++ new/${rel}\n` + TF.unified(src, out, 3).join('\n') + '\n'); if (write) FS.write(L, p, out); }
  L.ev.push({ n: 'fmt', dir: tfDir(c), check, changed });
  if (code) return code; return check && changed ? 3 : 0;
};
T.plan = (c, t) => runPlanLike(c, t, 'plan');
T.apply = (c, t) => runPlanLike(c, t, 'apply');
T.destroy = (c, t) => runPlanLike(c, t, 'destroy');
T.refresh = (c, t) => { c.out(diagOut(c, [TF.D('warning', 'The terraform refresh command is deprecated', 'The "terraform refresh" command is deprecated. Use "terraform apply -refresh-only" instead, which lets you review the detected changes before they are written to the state.')], c.cwd) + '\n'); t.f['refresh-only'] = true; t.f['auto-approve'] = true; return runPlanLike(c, t, 'apply'); };
T.show = (c, t) => {
  const L = c.L; const dir = tfDir(c);
  if (t.pos[0]) { const p = abs(c, t.pos[0]); const sp = L.plans[p]; if (!sp) { c.err(diagOut(c, [TF.D('error', 'Failed to read the given file as a state or plan file', `State read error: Error loading statefile: open ${t.pos[0]}: no such file or directory\n\nPlan read error: couldn't load the provided path`)], dir) + '\n'); return 1; } if (bool(t.f.json)) { c.out(JSON.stringify({ format_version: '1.2', terraform_version: TF.TFV, resource_changes: (L.plans[p].acts || []) }) + '\n'); return 0; } c.out(sp.text.split('\n').filter(l => !/: (Refreshing state|Reading|Read complete)/.test(l)).join('\n').replace(/^\n+/, '') + '\n'); L.ev.push({ n: 'show-plan', file: p }); return 0; }
  const r = TF.readState(L, dir, TF.wsCur(L, dir)); if (r.err) { c.err(r.err + '\n'); return 1; }
  if (!r.st || !TF.instances(r.st).length) { c.out(bool(t.f.json) ? '{"format_version":"1.0"}\n' : 'No state.\n'); return 0; }
  if (bool(t.f.json)) { const vals = { root_module: { resources: TF.instances(r.st).filter(i => !i.module).map(i => ({ address: i.addr, mode: i.mode, type: i.type, name: i.name, index: i.key, provider_name: 'registry.terraform.io/hashicorp/' + TF.provOf(i.type), schema_version: 0, values: i.attrs, sensitive_values: {} })) } }; c.out(JSON.stringify({ format_version: '1.0', terraform_version: TF.TFV, values: Object.assign({ outputs: r.st.outputs }, vals) }) + '\n'); L.ev.push({ n: 'show', dir, json: true }); return 0; }
  c.out(TF.instances(r.st).map(i => TF.renderStateShow(i)).join('\n\n') + '\n' + outputsBlock(r.st) + '\n'); L.ev.push({ n: 'show', dir }); return 0;
};
T.output = (c, t) => {
  const L = c.L; const dir = tfDir(c); const r = TF.readState(L, dir, TF.wsCur(L, dir)); const outs = (r.st && r.st.outputs) || {}; const name = t.pos[0];
  if (name) { const o = outs[name]; if (!o) { c.err(diagOut(c, [TF.D('error', 'Output "' + name + '" not found', 'The output variable requested could not be found in the state file. If you recently added this to your configuration, be sure to run `terraform apply`, since the state won\'t be updated with new output variables until that command is run.')], dir) + '\n'); return 1; }
    if (bool(t.f.raw)) { if (typeof o.value === 'object') { c.err(diagOut(c, [TF.D('error', 'Unsupported value for raw output', `The -raw option only supports strings, numbers, and boolean values, but output value "${name}" is ${Array.isArray(o.value) ? 'tuple' : 'object'}.\n\nUse the -json option for machine-readable representations of output values that have complex types.`)], dir) + '\n'); return 1; } c.out(String(o.value)); L.ev.push({ n: 'output', dir, name, raw: true, sensitive: !!o.sensitive }); return 0; }
    c.out((bool(t.f.json) ? JSON.stringify(o.value) : TF.hcl(o.value)) + '\n'); L.ev.push({ n: 'output', dir, name, sensitive: !!o.sensitive }); return 0; }
  if (bool(t.f.json)) { c.out(JSON.stringify(Object.fromEntries(Object.entries(outs).map(([k, o]) => [k, { sensitive: !!o.sensitive, type: o.type, value: o.value }])), null, 2) + '\n'); return 0; }
  if (!Object.keys(outs).length) { c.err(diagOut(c, [TF.D('warning', 'No outputs found', 'The state file either has no outputs defined, or all the defined outputs are\nempty. Please define an output in your configuration with the `output`\nkeyword and run `terraform refresh` for it to become available. If you are\nusing interpolation, please verify the interpolated value is not empty. You\ncan use the `terraform console` command to assist.')], dir) + '\n'); return 0; }
  c.out(Object.keys(outs).sort().map(k => `${k} = ${outVal(outs[k].value, outs[k].sensitive)}`).join('\n') + '\n'); L.ev.push({ n: 'output', dir }); return 0;
};
T.state = (c, t) => {
  const L = c.L; const dir = tfDir(c); const sub = t.pos[0]; const args = t.pos.slice(1);
  if (!sub || bool(t.f.help)) { c.out(SUBHELP.state); return sub ? 0 : 1; }
  if (sub === 'list') { if (!needInit(c, dir, 'state')) return 1; const st = stateOrErr(c, dir); if (!st) return 1; let xs = TF.instances(st); if (args.length) xs = xs.filter(i => args.some(a => i.addr === a || i.addr.startsWith(a + '.') || i.addr.startsWith(a + '['))); if (t.f.id) xs = xs.filter(i => i.attrs.id === t.f.id); c.out(xs.map(i => i.addr).sort().join('\n') + (xs.length ? '\n' : '')); L.ev.push({ n: 'state-list', dir }); return 0; }
  if (sub === 'show') { if (!needInit(c, dir, 'state')) return 1; const st = stateOrErr(c, dir); if (!st) return 1; const i = TF.findInst(st, args[0] || ''); if (!i) { c.err(`No instance found for the given address!\n\nThis command requires that the address references one specific instance.\nTo view the available instances, use "terraform state list". Please modify \nthe address to reference a specific instance.\n`); return 1; } c.out(TF.renderStateShow(i) + '\n'); L.ev.push({ n: 'state-show', dir, addr: i.addr }); return 0; }
  if (sub === 'pull') { if (!needInit(c, dir, 'state')) return 1; const r = TF.readState(L, dir, TF.wsCur(L, dir)); c.out(r.st ? JSON.stringify(r.st, null, 2) + '\n' : ''); L.ev.push({ n: 'state-pull', dir }); return 0; }
  if (sub === 'mv' || sub === 'rm') {
    if (!needInit(c, dir, 'state')) return 1;
    return lockWrap(c, dir, t, 'OperationTypeInvalid', () => {
      const st = stateOrErr(c, dir); if (!st) return 1; const dry = bool(t.f['dry-run']);
      if (sub === 'rm') { if (!args.length) { c.err('Usage: terraform [global options] state rm [options] ADDRESS...\n'); return 1; } let n = 0; const o = []; for (const a of args) { const xs = TF.instances(st).filter(i => i.addr === a || i.addr.startsWith(a + '[') || i.addr.startsWith(a + '.')); if (!xs.length) { c.err(diagOut(c, [TF.D('error', 'Invalid target address', `No matching objects found. To view the available instances, use "terraform state list". Please modify the address to reference a specific instance.`)], dir) + '\n'); return 1; } for (const i of xs) { o.push(`${dry ? 'Would remove' : 'Removed'} ${i.addr}`); if (!dry) TF.delInst(st, i.addr); n++; } } if (!dry) { st.serial++; TF.writeState(L, dir, TF.wsCur(L, dir), st); L.ev.push({ n: 'state-rm', dir, addrs: args }); } c.out(o.join('\n') + `\n${dry ? 'Would have removed' : 'Successfully removed'} ${n} resource instance(s).\n`); return 0; }
      const [src, dst] = args; if (!src || !dst) { c.err('Usage: terraform [global options] state mv [options] SOURCE DESTINATION\n'); return 1; }
      const xs = TF.instances(st).filter(i => i.addr === src || i.addr.startsWith(src + '[') || i.addr.startsWith(src + '.'));
      if (!xs.length) { c.err(diagOut(c, [TF.D('error', 'Invalid source address', `Cannot move ${src}: does not match anything in the current state.`)], dir) + '\n'); return 1; }
      const pd = TF.parseAddr(dst); if (!pd) { c.err(diagOut(c, [TF.D('error', 'Invalid target address', `Cannot move to ${dst}: not a valid resource address.`)], dir) + '\n'); return 1; }
      const moves = xs.map(i => [i.addr, dst + i.addr.slice(src.length)]);
      for (const [, to] of moves) if (TF.findInst(st, to)) { c.err(diagOut(c, [TF.D('error', 'Invalid target address', `Cannot move to ${to}: there is already a resource instance at that address in the current state.`)], dir) + '\n'); return 1; }
      for (const [fr, to] of moves) { const i = TF.findInst(st, fr); const pa = TF.parseAddr(to); if (pa.type !== i.type) { c.err(diagOut(c, [TF.D('error', 'Invalid state move request', `Cannot move ${fr} to ${to}: resource types don't match.`)], dir) + '\n'); return 1; } if (!dry) { TF.delInst(st, fr); TF.setInst(st, pa, i.attrs, i.deps, i.sens); } }
      if (!dry) { st.serial++; TF.writeState(L, dir, TF.wsCur(L, dir), st); L.ev.push({ n: 'state-mv', dir, from: src, to: dst }); }
      c.out(moves.map(([a, b]) => `${dry ? 'Would move' : 'Move'} "${a}" to "${b}"`).join('\n') + `\n${dry ? '' : `Successfully moved ${moves.length} object(s).\n`}`); return 0;
    });
  }
  c.err(`Usage: terraform [global options] state <subcommand> [options] [args]\n\nUnknown subcommand "${sub}".\n`); return 1;
};
T.import = (c, t) => {
  const L = c.L; const dir = tfDir(c); const [addr, id] = t.pos; if (!addr || !id) { c.err('The import command expects two arguments.\n' + SUBHELP.import); return 1; }
  const root = needInit(c, dir, 'import'); if (!root) return 1;
  const pa = TF.parseAddr(addr); if (!pa || !pa.type) { c.err(diagOut(c, [TF.D('error', 'Invalid address', `The given address "${addr}" is not a valid resource instance address.`)], dir) + '\n'); return 1; }
  if (!pa.module.length && !root.resources[pa.type + '.' + pa.name]) { c.err(diagOut(c, [TF.D('error', 'resource address "' + addr + '" does not exist in the configuration.', `Before importing this resource, please create its configuration in the root module. For example:\n\nresource "${pa.type}" "${pa.name}" {\n  # (resource arguments)\n}`)], dir) + '\n'); return 1; }
  return lockWrap(c, dir, t, 'OperationTypeImport', () => {
    const r = TF.readState(L, dir, TF.wsCur(L, dir)); const st = r.st || { version: 4, terraform_version: TF.TFV, serial: 0, lineage: uuid(L.seed + dir + 'imp'), outputs: {}, resources: [], check_results: null };
    if (TF.findInst(st, addr)) { c.err(diagOut(c, [TF.D('error', 'Resource already managed by Terraform', `Terraform is already managing a remote object for ${addr}. To import to this address you must first remove the existing object from the state.`)], dir) + '\n'); return 1; }
    const obj = TF.cloudImport(L, pa.type, id);
    c.out(`${addr}: Importing from ID "${id}"...\n`);
    if (!obj) { c.err(diagOut(c, [TF.D('error', 'Cannot import non-existent remote object', `While attempting to import an existing object to "${addr}", the provider detected that no object exists with the given id. Only pre-existing objects can be imported; check that the id is correct and that it is associated with the provider's configured region or endpoint, or use "terraform apply" to create a new remote object for this resource.`)], dir) + '\n'); return 1; }
    const PS = TF.plan(L, dir, { input: false, refresh: false }); const attrs = JSON.parse(JSON.stringify(obj)); if (!TF.RT[pa.type].notags) { const d = (PS.prov && PS.prov.aws.default_tags) || {}; const tg = {}; for (const [k, v] of Object.entries(obj.tags_all || {})) if (!(k in d) || d[k] !== v) tg[k] = v; attrs.tags = Object.keys(tg).length ? tg : null; }
    TF.setInst(st, pa, attrs, [], []); st.serial++; TF.writeState(L, dir, TF.wsCur(L, dir), st);
    c.out(`${addr}: Import prepared!\n  Prepared ${pa.type} for import\n${addr}: Refreshing state... [id=${attrs.id}]\n\nImport successful!\n\nThe resources that were imported are shown above. These resources are now in\nyour Terraform state and will henceforth be managed by Terraform.\n\n`);
    L.ev.push({ n: 'import-cli', dir, addr, id }); return 0;
  });
};
T.workspace = (c, t) => {
  const L = c.L; const dir = tfDir(c); const [sub, name] = t.pos; const cur = TF.wsCur(L, dir);
  if (!sub) { c.out(SUBHELP.workspace); return 1; }
  if (['list', 'new', 'select', 'delete'].includes(sub) && !needInit(c, dir, 'workspace')) return 1;
  if (sub === 'show') { c.out(cur + '\n'); return 0; }
  if (sub === 'list') { c.out(TF.workspaces(L, dir).map(w => (w === cur ? '* ' : '  ') + w).join('\n') + '\n\n'); return 0; }
  if (!name) { c.err(`Expected a single argument: NAME.\n\n${SUBHELP.workspace}`); return 1; }
  if (!/^[A-Za-z0-9_-]+$/.test(name)) { c.err(`The workspace name "${name}" is not allowed. The name must contain only URL safe\ncharacters, contain no path separators, and not be an empty string.\n`); return 1; }
  const setCur = w => { if (w === 'default') FS.rm(L, dir + '/.terraform/environment'); else FS.write(L, dir + '/.terraform/environment', w); if (L.env.TF_WORKSPACE) delete L.env.TF_WORKSPACE; };
  if (sub === 'new') { if (TF.workspaces(L, dir).includes(name)) { c.err(`Workspace "${name}" already exists\n`); return 1; } const loc = TF.stateLoc(L, dir, name); if (loc.type === 's3') TF.writeState(L, dir, name, { version: 4, terraform_version: TF.TFV, serial: 0, lineage: uuid(L.seed + name + L.clock), outputs: {}, resources: [], check_results: null }); else FS.mkdirp(L, `${dir}/terraform.tfstate.d/${name}`); setCur(name); c.out(`Created and switched to workspace "${name}"!\n\nYou're now on a new, empty workspace. Workspaces isolate their state,\nso if you run "terraform plan" Terraform will not see any existing state\nfor this configuration.\n`); L.ev.push({ n: 'ws-new', dir, ws: name }); return 0; }
  if (sub === 'select') { if (!TF.workspaces(L, dir).includes(name)) { if (bool(t.f['or-create'])) return T.workspace(c, { pos: ['new', name], f: {} }); c.err(`\nWorkspace "${name}" doesn't exist.\n\nYou can create this workspace with the "new" subcommand \nor include the "-or-create" flag with the "select" subcommand.\n`); return 1; } setCur(name); c.out(`Switched to workspace "${name}".\n`); L.ev.push({ n: 'ws-select', dir, ws: name }); return 0; }
  if (sub === 'delete') { if (name === 'default') { c.err('Workspace "default" cannot be deleted.\n'); return 1; } if (!TF.workspaces(L, dir).includes(name)) { c.err(`Workspace "${name}" doesn't exist.\n`); return 1; } if (name === cur) { c.err(`Workspace "${name}" is your active workspace.\n\nYou cannot delete the currently active workspace. Please switch\nto another workspace and try again.\n`); return 1; } const st = TF.readState(L, dir, name).st; if (st && TF.instances(st).length && !bool(t.f.force)) { c.err(diagOut(c, [TF.D('error', `Workspace is not empty`, `Workspace "${name}" is currently tracking the following resource instances:\n${TF.instances(st).map(i => '  - ' + i.addr).join('\n')}\n\nDeleting this workspace would cause Terraform to lose track of any associated remote objects, which would then require you to delete them manually outside of Terraform. You should destroy these objects with Terraform before deleting the workspace.\n\nIf you want to delete this workspace anyway, and have Terraform forget about these managed objects, use the -force option to disable this safety check.`)], dir) + '\n'); return 1; } const loc = TF.stateLoc(L, dir, name); if (loc.type === 's3') TF.s3.del(L, loc.bucket, loc.key); else FS.rm(L, `${dir}/terraform.tfstate.d/${name}`); c.out(`Deleted workspace "${name}"!\n`); L.ev.push({ n: 'ws-delete', dir, ws: name }); return 0; }
  c.err(`Unknown workspace subcommand "${sub}".\n`); return 1;
};
T['force-unlock'] = (c, t) => {
  const L = c.L; const dir = tfDir(c); const id = t.pos[0]; if (!id) { c.err('Expected a single argument: LOCK_ID\n'); return 1; }
  if (!needInit(c, dir, 'force-unlock')) return 1;
  const li = TF.lock.info(L, dir, TF.wsCur(L, dir));
  const fin = s => { const cur = TF.lock.info(L, dir, TF.wsCur(L, dir)); if (!cur) { s.err(diagOut(c, [TF.D('error', 'Failed to unlock state', 'failed to retrieve lock info for lock ID "' + id + '": unexpected end of JSON input')], dir) + '\n'); return 1; } if (cur.ID !== id) { s.err(diagOut(c, [TF.D('error', 'Failed to unlock state', `lock ID "${id}" does not match existing lock ID "${cur.ID}"`)], dir) + '\n'); return 1; } TF.lock.release(L, dir, TF.wsCur(L, dir)); L.ev.push({ n: 'force-unlock', dir, id, who: cur.Who }); s.out('Terraform state has been successfully unlocked!\n\nThe state has been unlocked, and Terraform commands should now be able to\nobtain a new lock on the remote state.\n'); return 0; };
  if (!li && TF.stateLoc(L, dir, TF.wsCur(L, dir)).type !== 's3') { c.err(diagOut(c, [TF.D('error', 'Local state cannot be unlocked by another process', '')], dir) + '\n'); return 1; }
  if (bool(t.f.force)) return fin(c);
  return { ask: '  Enter a value: ', out: 'Do you really want to force-unlock?\n  Terraform will remove the lock on the remote state.\n  This will allow local Terraform commands to modify this state, even though it\n  may still be in use. Only \'yes\' will be accepted to confirm.\n', cont: resume(c, (s, ans) => { if (String(ans).trim() !== 'yes') { s.out('force-unlock cancelled.\n'); return 1; } return fin(s); }) };
};
T.taint = (c, t) => { const dir = tfDir(c); if (!needInit(c, dir, 'taint')) return 1; return lockWrap(c, dir, t, 'OperationTypeInvalid', () => { const st = stateOrErr(c, dir); if (!st) return 1; const i = TF.findInst(st, t.pos[0] || ''); if (!i) { c.err(diagOut(c, [TF.D('error', 'No such resource instance', `There is no resource instance in the state with the address ${t.pos[0]}. If the resource configuration has just been added, you must run "terraform apply" once to create the corresponding instance(s) before they can be tainted.`)], dir) + '\n'); return 1; } i.i.status = 'tainted'; st.serial++; TF.writeState(c.L, dir, TF.wsCur(c.L, dir), st); c.out(`Resource instance ${i.addr} has been marked as tainted.\n`); return 0; }); };
T.untaint = (c, t) => { const dir = tfDir(c); const st = stateOrErr(c, dir); if (!st) return 1; const i = TF.findInst(st, t.pos[0] || ''); if (!i || i.i.status !== 'tainted') { c.err(diagOut(c, [TF.D('error', 'Resource instance not tainted', `Resource instance ${t.pos[0]} is not currently tainted, and so it cannot be untainted.`)], dir) + '\n'); return 1; } delete i.i.status; st.serial++; TF.writeState(c.L, dir, TF.wsCur(c.L, dir), st); c.out(`Resource instance ${i.addr} has been successfully untainted.\n`); return 0; };
T.providers = (c, t) => {
  const L = c.L; const dir = tfDir(c); const root = TF.loadModule(L, dir); if (root.diags.some(d => d.sev === 'error')) { c.err(diagOut(c, root.diags, dir) + '\n'); return 1; }
  const line = (m, pre) => { const req = m.terraform.required_providers; const srcs = {}; for (const [n, p] of Object.entries(req)) srcs[p.source] = p.version; for (const r of Object.values(m.resources).concat(Object.values(m.data))) { const s = (req[TF.provOf(r.type)] || {}).source || 'hashicorp/' + TF.provOf(r.type); if (!(s in srcs)) srcs[s] = null; } return Object.keys(srcs).sort().map(s => `provider[${TF.PROV_ADDR(s)}]${srcs[s] ? ' ' + srcs[s] : ''}`); };
  const o = ['', 'Providers required by configuration:', '.']; const calls = TF.collectModuleCalls(L, root).filter(x => x.local && FS.isDir(L, x.dir)); const rootLines = line(root); const items = rootLines.map(l => ['p', l]).concat(calls.filter(x => !x.key.includes('.')).map(x => ['m', x]));
  items.forEach(([k, v], i) => { const last = i === items.length - 1; if (k === 'p') o.push(`${last ? '└── ' : '├── '}${v}`); else { o.push(`${last ? '└── ' : '├── '}module.${v.key}`); const sub = line(TF.loadModule(L, v.dir)); sub.forEach((s, j) => o.push(`${last ? '    ' : '│   '}${j === sub.length - 1 ? '└── ' : '├── '}${s}`)); } });
  const st = TF.readState(L, dir, TF.wsCur(L, dir)).st; if (st && st.resources.length) { o.push('', 'Providers required by state:', ''); for (const p of Array.from(new Set(st.resources.map(r => r.provider))).sort()) o.push('    ' + p.replace(/"/g, '').replace('provider[', 'provider[')); }
  c.out(o.join('\n') + '\n\n'); return 0;
};
T.graph = (c, t) => {
  const L = c.L; const dir = tfDir(c); const root = needInit(c, dir, 'graph'); if (!root) return 1; const nodes = new Set(), edges = new Set();
  for (const r of Object.values(root.resources).concat(Object.values(root.data))) { const id = (r.mode === 'data' ? 'data.' : '') + r.type + '.' + r.name; nodes.add(id); for (const [e] of TF.bodyExprs(r.block.body, [])) TF.walkExprs(e, x => { const f = TF.flatRef(x); if (!f) return; const s = f.steps; if (f.root === 'data' && s[1]) edges.add(`"${id}" -> "data.${s[0].a}.${s[1].a}"`); else if (/^[a-z0-9]+_[a-z0-9_]+$/.test(f.root) && s[0] && s[0].k === 'get' && root.resources[f.root + '.' + s[0].a]) edges.add(`"${id}" -> "${f.root}.${s[0].a}"`); else if (f.root === 'module' && s[0]) edges.add(`"${id}" -> "module.${s[0].a}"`); return false; }); }
  for (const m of Object.values(root.modules)) nodes.add('module.' + m.name);
  c.out('digraph G {\n  rankdir = "RL";\n  node [shape = rect, fontname = "sans-serif"];\n' + Array.from(nodes).sort().map(n => `  "${n}" [label="${n}"];`).join('\n') + '\n' + Array.from(edges).sort().map(e => '  ' + e + ';').join('\n') + '\n}\n'); L.ev.push({ n: 'graph', dir }); return 0;
};
T.console = (c, t) => {
  const L = c.L; const dir = tfDir(c); const root = needInit(c, dir, 'console'); if (!root) return 1;
  const PS = TF.plan(L, dir, { input: false, refresh: false }); if (!PS.root) { c.err(diagOut(c, PS.errors, dir) + '\n'); return 1; }
  const loop = ans => { const line = String(ans).trim(); if (line === 'exit' || line === 'quit') return { out: '', code: 0 }; if (!line) return { ask: '> ', out: '', cont: loop };
    let out; try { const e = TF.parseExprSrc(line, '<console-input>', 1); const ctx = TF.mkCtx(PS, PS.root); const v = TF.evalE(ctx, e); out = ctx.sens ? '(sensitive value)' : TF.hcl(v); } catch (er) { out = er.sum ? diagOut(c, [TF.D('error', er.sum, er.det)], dir) : String(er.message); }
    L.ev.push({ n: 'console', dir, expr: line }); return { ask: '> ', out, cont: loop }; };
  return { ask: '> ', out: '', cont: loop };
};
T.modules = (c, t) => { const root = TF.loadModule(c.L, tfDir(c)); const calls = TF.collectModuleCalls(c.L, root); c.out('\nModules declared by configuration:\n.\n' + calls.map((x, i) => `${i === calls.length - 1 ? '└── ' : '├── '}"${x.key}"[${x.source}]`).join('\n') + '\n\n'); return 0; };
T.test = c => { c.out('Success! 0 passed, 0 failed.\n'); return 0; };
T.login = c => { c.err('Terraform must now open a web browser to the login page for app.terraform.io.\n\nError: this simulation has no access to HCP Terraform.\n'); return 1; };
T.logout = T.login; T.metadata = c => { c.out('Usage: terraform [global options] metadata <subcommand> [options] [args]\n'); return 1; };
CMDS.terraform = (c, a) => {
  let i = 0; const sub = Object.assign({}, c);
  while (a[i] && /^-/.test(a[i])) { const x = a[i]; if (/^-chdir=/.test(x)) { const d = abs(c, x.slice(7)); if (!FS.isDir(c.L, d)) { c.err(diagOut(c, [TF.D('error', 'Error handling -chdir option', `chdir ${x.slice(7)}: no such file or directory`)], c.cwd) + '\n'); return 1; } sub.tfdir = d; sub.cwd = d; } else if (/^-(v|version|-version)$/.test(x)) return T.version(sub, {}); else if (/^-(h|help|-help)$/.test(x)) { c.out(TF_HELP); return 0; } else { c.err(`Usage: terraform [global options] <subcommand> [args]\n\nError: unknown global option ${x}\n`); return 1; } i++; }
  const cmd = a[i]; if (!cmd) { c.out(TF_HELP); return 127; }
  const rest = a.slice(i + 1);
  if (!T[cmd]) { const near = SUBS.find(s => TF.lev(s, cmd) <= 2); c.err(`Terraform has no command named "${cmd}".${near ? ` Did you mean "${near}"?` : ''}\n\nTo see all of Terraform's top-level commands, run:\n  terraform -help\n\n`); return 1; }
  if (rest.some(x => /^-(h|help|-help)$/.test(x))) { c.out(SUBHELP[cmd] || `Usage: terraform [global options] ${cmd} [options]\n`); return 0; }
  const t = tfOpts(rest); c.L.ev.push({ n: 'tf', cmd, dir: sub.tfdir || c.cwd });
  return T[cmd](sub, t);
};
CMDS.tf = CMDS.terraform;

// ===================================================================== complétion, coloration, adaptateur G.ENGINE
const TFSUB = { state: ['list', 'mv', 'pull', 'rm', 'show'], workspace: ['delete', 'list', 'new', 'select', 'show'] };
const TFFLAGS = { plan: ['-out=', '-var=', '-var-file=', '-target=', '-replace=', '-refresh-only', '-refresh=false', '-destroy', '-detailed-exitcode', '-generate-config-out=', '-input=false', '-lock=false', '-lock-timeout='], apply: ['-auto-approve', '-var=', '-var-file=', '-target=', '-replace=', '-refresh-only', '-input=false', '-lock=false'], destroy: ['-auto-approve', '-target=', '-var-file='], init: ['-upgrade', '-reconfigure', '-migrate-state', '-force-copy', '-backend-config=', '-input=false'], fmt: ['-check', '-diff', '-recursive', '-list=false', '-write=false'], output: ['-json', '-raw'], show: ['-json'], validate: ['-json'], 'force-unlock': ['-force'], workspace: [] };
function complete(S, line) {
  const L = S.L; const m = /^(.*?)(\S*)$/.exec(line); const head = m[1], w = m[2]; const words = head.trim() ? head.trim().split(/\s+/) : [];
  const fin = (cands, suffix) => { const c = Array.from(new Set(cands.filter(x => x.startsWith(w)))).sort(); if (!c.length) return null; if (c.length === 1) return head + c[0] + (suffix && !/[/=]$/.test(c[0]) ? ' ' : ''); let p = c[0]; for (const x of c) while (!x.startsWith(p)) p = p.slice(0, -1); return p.length > w.length ? head + p : null; };
  const files = (dirsOnly) => { const i = w.lastIndexOf('/'); const base = i >= 0 ? w.slice(0, i + 1) : ''; const dir = P.join(S.cwd, (base.replace(/^~/, HOME)) || '.'); return FS.ls(L, dir).filter(n => (w.slice(i + 1).startsWith('.') || n[0] !== '.') && (!dirsOnly || FS.isDir(L, P.join(dir, n)))).map(n => base + n + (FS.isDir(L, P.join(dir, n)) ? '/' : '')); };
  if (!words.length) return fin(Object.keys(CMDS), true);
  const cmd = words[0];
  if (cmd === 'terraform' || cmd === 'tf') {
    if (words.length === 1) return fin(SUBS.concat(['-chdir=', '-help', '-version']), true);
    const sub = words[1];
    if (TFSUB[sub] && words.length === 2) return fin(TFSUB[sub], true);
    const addrs = () => { const st = TF.readState(L, S.cwd, TF.wsCur(L, S.cwd)).st; return st ? TF.instances(st).map(i => i.addr) : []; };
    if (sub === 'state' && ['show', 'mv', 'rm', 'list'].includes(words[2])) return fin(addrs(), true);
    if (sub === 'workspace' && ['select', 'delete'].includes(words[2])) return fin(TF.workspaces(L, S.cwd), true);
    if (['taint', 'untaint'].includes(sub)) return fin(addrs(), true);
    if (/^-(target|replace)=/.test(w)) { const k = w.split('=')[0] + '='; const r = fin(addrs().map(a => k + a), true); return r; }
    if (w.startsWith('-')) return fin(TFFLAGS[sub] || [], true);
    if (sub === 'apply' || sub === 'show') return fin(files(false).concat(Object.keys(L.plans).map(p => P.rel(S.cwd, p)).filter(p => !p.startsWith('..'))), true);
    return fin(files(false), true);
  }
  if (cmd === 'git' && words.length === 1) return fin(['add', 'branch', 'checkout', 'commit', 'diff', 'init', 'log', 'restore', 'rm', 'show', 'status', 'switch'], true);
  if (cmd === 'aws' && words.length === 1) return fin(['ec2', 'rds', 's3', 's3api', 'sts'], true);
  if (cmd === 'aws' && words.length === 2) return fin({ s3: ['cp', 'ls', 'rm'], s3api: ['get-bucket-versioning', 'list-object-versions'], sts: ['get-caller-identity'], ec2: ['describe-instances', 'describe-security-group-rules', 'describe-security-groups', 'describe-vpcs', 'revoke-security-group-ingress'], rds: ['describe-db-instances'] }[words[1]] || [], true);
  if (cmd === 'cd') return fin(files(true), false);
  return fin(files(false), true);
}
const classify = t => {
  if (/^│ Error:|^Error:/.test(t)) return 'err';
  if (/^│ Warning:/.test(t)) return 'tf-warn';
  if (/^[╷│╵]/.test(t)) return 'tf-box';
  if (/^(bash: |\S+: command not found|cat: |ls: |rm: |cp: |mv: |mkdir: |sed: |grep: |fatal: |error: |aws: error|An error occurred|\nAn error|Apply cancelled|Destroy cancelled|nano |vim |vi )/.test(t)) return 'err';
  if (/^(Apply complete!|Destroy complete!|Success!|Terraform has been successfully initialized!|Import successful!|Terraform state has been successfully unlocked!|No changes\.|Successfully (moved|removed|configured)|Created and switched|Switched to)/.test(t)) return 'okk';
  if (/^\s*# .*(will be|must be|has moved|has changed|has been deleted|is tainted|no longer be managed)/.test(t) || /^\s*# \(/.test(t)) return 'tf-hd';
  if (/^(Plan:|Changes to Outputs:|Note: Objects have changed|Outputs:)/.test(t)) return 'tf-sum';
  if (/^\s*(\+\/-|-\/\+) /.test(t)) return 'tf-rep';
  if (/^\s*\+ /.test(t)) return 'tf-add';
  if (/^\s*~ /.test(t)) return 'tf-chg';
  if (/^\s*- /.test(t) && !/^- (Finding|Installing|Installed|Reusing|Using|\S+ in )/.test(t)) return 'tf-del';
  if (/^(Initializing|Acquiring|Releasing|Terraform used|Terraform will perform|Terraform detected|Terraform has (created|made))/.test(t)) return 'sys';
  if (/: (Creating|Modifying|Destroying|Importing|Reading)\.\.\./.test(t)) return 'tf-op';
  if (/: (Creation|Modifications|Destruction|Import|Read) complete/.test(t)) return 'tf-done';
  if (/: Refreshing state\.\.\./.test(t)) return 'tf-ref';
  if (/^\t(new file|modified|deleted):/.test(t)) return 'chg';
  if (/^\+[^+]/.test(t)) return 'dadd';
  if (/^-[^-]/.test(t)) return 'ddel';
  if (/^@@ /.test(t)) return 'tf-hunk';
  if (/^─{20,}/.test(t)) return 'tf-rule';
  return null;
};
function tabInfo(L, name) { const T0 = (L.term && L.term[name]) || { cwd: L.cwd0 }; const d = T0.cwd || L.cwd0; const ws = FS.isDir(L, d + '/.terraform') ? TF.wsCur(L, d) : null; const li = ws ? TF.lock.info(L, d, ws) : null; return { ok: !li, label: `${tilde(d)}${ws ? ' · ' + ws : ''}${li ? ' · verrouillé' : ''}` }; }
G.ENGINE = {
  createLab: spec => TF.createLab(spec),
  api: TF.api,
  session, prompt, exec, complete, classify, tabInfo,
  help: () => '',
  noHelpKey: true,
  consoles: L => (TF.consoles ? TF.consoles(L) : []),
  snapshot: L => TF.snapshot(L),
  restore: (spec, snap) => TF.restore(spec, snap),
};
TF.CMDS = CMDS;
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

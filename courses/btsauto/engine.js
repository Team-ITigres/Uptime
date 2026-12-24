/* Uptime · Automatiser avec Ansible et Git (BTS SIO SISR) — interpréteur du terminal de poste-adm (Debian 13, compte alternant).
   bash (guillemets, variables, pipes, redirections, heredocs), utilitaires de fichiers, ssh et curl vers les serveurs d'accueil,
   ansible, ansible-playbook, ansible-inventory, ansible-doc, ansible-config, ansible-vault ; explications en français « (aide) »,
   schéma des serveurs et adaptateur G.ENGINE (STANDARD §1.5 B). git et glab sont dans engine-git.js. */
(function (G) {
'use strict';
const CD = G.BTA; const { FS, P, HOME, REPO } = CD; const { pad, lpad, hash } = CD.util;
const G0 = CD.git; const T = CD.time;
const CMDS = {};

// ===================================================================== lexer shell
class ShErr extends Error {}
function shLex(src) {
  const toks = []; let i = 0; const n = src.length; let cur = null;
  const word = () => { if (!cur) cur = { t: 'w', parts: [], q: false }; return cur; };
  const end = () => { if (cur) { toks.push(cur); cur = null; } };
  while (i < n) {
    const c = src[i];
    if (c === ' ' || c === '\t') { end(); i++; continue; }
    if (c === '#' && !cur) break;
    if (c === "'") { const j = src.indexOf("'", i + 1); if (j < 0) throw new ShErr("unexpected EOF while looking for matching `''"); const w = word(); w.parts.push({ s: src.slice(i + 1, j), lit: true }); w.q = true; i = j + 1; continue; }
    if (c === '"') { let j = i + 1, s = ''; while (j < n && src[j] !== '"') { if (src[j] === '\\' && '"\\$`'.includes(src[j + 1])) { s += src[j + 1]; j += 2; continue; } s += src[j]; j++; } if (j >= n) throw new ShErr('unexpected EOF while looking for matching `"\''); const w = word(); w.parts.push({ s, dq: true }); w.q = true; i = j + 1; continue; }
    if (c === '\\' && i + 1 < n) { word().parts.push({ s: src[i + 1], lit: true }); i += 2; continue; }
    const two = src.slice(i, i + 2);
    if (src.slice(i, i + 4) === '2>&1') { end(); toks.push({ t: 'op', v: '2>&1' }); i += 4; continue; }
    if (two === '<<') {
      end(); let j = i + 2; let strip = false; if (src[j] === '-') { strip = true; j++; } while (src[j] === ' ') j++;
      const m = /^(['"]?)([A-Za-z_][\w]*)\1/.exec(src.slice(j)); if (!m) throw new ShErr("syntax error near unexpected token `newline'");
      toks.push({ t: 'op', v: '<<', tag: m[2], quoted: !!m[1], strip }); i = j + m[0].length; continue;
    }
    if (two === '&&' || two === '||' || two === '>>' || two === '2>' || two === '&>') { end(); toks.push({ t: 'op', v: two }); i += 2; continue; }
    if ('|;><&'.includes(c)) { end(); toks.push({ t: 'op', v: c === '&' ? ';' : c }); i++; continue; }
    if (c === '$' && src[i + 1] === '(') { let d = 0, j = i + 1; for (; j < n; j++) { if (src[j] === '(') d++; else if (src[j] === ')') { d--; if (!d) break; } } if (j >= n) throw new ShErr("unexpected EOF while looking for matching `)'"); word().parts.push({ s: src.slice(i + 2, j), sub: true }); i = j + 1; continue; }
    const w = word(); const last = w.parts[w.parts.length - 1]; if (last && last.raw) last.s += c; else w.parts.push({ s: c, raw: true }); i++;
  }
  end(); return toks;
}
function varVal(S, v) { if (v === '?') return String(S.last || 0); if (v === 'HOME') return HOME; if (v === 'USER') return 'alternant'; if (v === 'PWD') return S.cwd; if (S.vars[v] != null) return S.vars[v]; return ''; }
function expandWord(S, t) {
  let out = ''; let glob = false;
  for (const p of t.parts) {
    if (p.lit) { out += p.s; continue; }
    if (p.sub) { out += cmdSub(S, p.s); continue; }
    let s = p.s; if (p.raw && s[0] === '~' && (s.length === 1 || s[1] === '/') && out === '') s = HOME + s.slice(1);
    if (p.dq) s = s.replace(/\$\(([^()]*)\)/g, (m, x) => cmdSub(S, x));
    s = s.replace(/\$\{?([A-Za-z_][\w]*|\?)\}?/g, (m, v) => varVal(S, v));
    if (p.raw && /[*?]/.test(s)) glob = true;
    out += s;
  }
  return { v: out, glob: glob && !t.q };
}
function cmdSub(S, src) { let lists; try { lists = parseLine(shLex(src)); } catch (e) { return ''; } const outs = []; for (const it of lists) runPipe(S, it.pipe, outs, true); return outs.join('\n').replace(/\n+$/, ''); }
function globExpand(S, pat) {
  const abs = pat.startsWith('/'); const segs = pat.split('/').filter(Boolean); let cur = [abs ? '' : null];
  for (const seg of segs) {
    const nxt = [];
    for (const c of cur) {
      const dirAbs = c == null ? S.cwd : (abs ? (c || '/') : P.join(S.cwd, c));
      if (!/[*?]/.test(seg)) { nxt.push(c == null ? seg : c + '/' + seg); continue; }
      const re = new RegExp('^' + seg.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
      for (const nm of FS.ls(S.L.fs, dirAbs)) if (re.test(nm) && (nm[0] !== '.' || seg[0] === '.')) nxt.push(c == null ? nm : c + '/' + nm);
    }
    cur = nxt;
  }
  const ok = cur.filter(x => x != null && FS.exists(S.L.fs, abs ? (x || '/') : P.join(S.cwd, x)));
  return ok.length ? ok.sort() : [pat];
}
function parseLine(toks) {
  const lists = []; let pipe = [], cmd = { words: [], redir: [] }; let op = null;
  const flushCmd = () => { if (cmd.words.length || cmd.redir.length) pipe.push(cmd); cmd = { words: [], redir: [] }; };
  const flushPipe = nop => { flushCmd(); if (pipe.length) lists.push({ pipe, op }); else if (nop && nop !== ';') throw new ShErr(`syntax error near unexpected token \`${nop}'`); pipe = []; op = nop; };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.t === 'w') { cmd.words.push(t); continue; }
    if (t.v === '|') { if (!cmd.words.length) throw new ShErr("syntax error near unexpected token `|'"); flushCmd(); continue; }
    if (t.v === '&&' || t.v === '||' || t.v === ';') { flushPipe(t.v); continue; }
    if (t.v === '2>&1') { cmd.redir.push({ op: '2>&1' }); continue; }
    if (t.v === '<<') { cmd.redir.push(Object.assign({ op: '<<' }, t)); continue; }
    const nx = toks[i + 1]; if (!nx || nx.t !== 'w') throw new ShErr("syntax error near unexpected token `newline'");
    cmd.redir.push({ op: t.v, target: nx }); i++;
  }
  flushCmd(); if (pipe.length) lists.push({ pipe, op });
  return lists;
}

// ===================================================================== session et exécution
function session(L, name) {
  L.term = L.term || {}; const Tm = L.term[name] || (L.term[name] = { cwd: L.cwd0 || REPO, hist: [] });
  L.R = L.R || {}; L.R[name] = L.R[name] || { out: [] };
  return { L, name, T: Tm, get cwd() { return Tm.cwd; }, set cwd(v) { Tm.cwd = v; }, vars: Tm.vars || (Tm.vars = {}), last: 0, pend: null, noHelpKey: true };
}
const tilde = p => p === HOME ? '~' : p.startsWith(HOME + '/') ? '~' + p.slice(HOME.length) : p;
function prompt(S) { if (S.pend) return S.pend.prompt; return `alternant@poste-adm:${tilde(S.cwd)}$ `; }
function exec0(S, line) {
  line = String(line == null ? '' : line); const L = S.L;
  if (S.pend) { const p = S.pend; return p.feed(line); }
  if (!line.trim()) return { out: '' };
  S.T.hist.push(line); if (S.T.hist.length > 300) S.T.hist.shift();
  L.clock = (L.clock || 0) + 15;
  let toks; try { toks = shLex(line); } catch (e) { S.last = 2; return { out: `bash: ${e.message}` }; }
  const hd = toks.filter(t => t.t === 'op' && t.v === '<<');
  if (hd.length) {
    const body = []; const h = hd[0];
    S.pend = { prompt: '> ', feed: l => { const t = h.strip ? l.replace(/^\t+/, '') : l; if (t === h.tag) { S.pend = null; h.body = body.join('\n') + (body.length ? '\n' : ''); return runToks(S, toks); } body.push(t); return { ask: '> ' }; } };
    return { ask: '> ' };
  }
  return runToks(S, toks);
}
function runToks(S, toks) {
  let lists; try { lists = parseLine(toks); } catch (e) { S.last = 2; return { out: `bash: ${e.message}` }; }
  const outs = []; let clear = false; let code = S.last;
  const go = (op, c0) => !op || op === ';' || (op === '&&' && c0 === 0) || (op === '||' && c0 !== 0);
  for (let k = 0; k < lists.length; k++) {
    if (k > 0 && !go(lists[k].op, code)) continue;
    const r = runPipe(S, lists[k].pipe, outs);
    if (r.ask) { const rest = lists.slice(k + 1); chainAsk(S, r, rest, outs); return { out: outs.join('\n').replace(/\n+$/, ''), ask: r.ask, secret: r.secret }; }
    code = r.code; S.last = code; if (r.clear) { clear = true; outs.length = 0; }
  }
  return { out: outs.join('\n').replace(/\n+$/, ''), clear: clear || undefined };
}
// invite interactive (mot de passe vault, confirmation) : la suite de la ligne reprend après la réponse
function chainAsk(S, r, rest, outs0) {
  S.pend = { prompt: r.ask, secret: r.secret, feed: ans => {
    S.pend = null; let r2; try { r2 = r.cont(ans); } catch (e) { r2 = { out: `(simulation) erreur interne : ${e.message}`, code: 1 }; }
    if (r2.ask) { chainAsk(S, r2, rest, []); return { out: r2.out || '', ask: r2.ask, secret: r2.secret }; }
    S.last = r2.code || 0; const outs = r2.out ? [r2.out] : [];
    let code = S.last;
    for (const it of rest) { if (it.op === '&&' && code !== 0) continue; if (it.op === '||' && code === 0) continue; const x = runPipe(S, it.pipe, outs); code = x.code; S.last = code; }
    return { out: outs.join('\n').replace(/\n+$/, '') };
  } };
}
function runPipe(S, pipe, outs, capture) {
  let stdin = null, last = { code: 0 };
  for (let j = 0; j < pipe.length; j++) {
    const c = pipe[j]; let args = [];
    for (const w of c.words) { const e = expandWord(S, w); if (e.glob) args.push(...globExpand(S, e.v)); else args.push(e.v); }
    while (args.length && /^[A-Za-z_]\w*=/.test(args[0]) && !c.words[0].q) { const m = /^([A-Za-z_]\w*)=(.*)$/.exec(args.shift()); S.vars[m[1]] = m[2]; c.words.shift(); if (!args.length) return { code: 0 }; }
    let input = stdin; let outFile = null, append = false, errNull = false, errToOut = false, errFile = null;
    for (const r of c.redir) {
      if (r.op === '<<') { const body = r.body || ''; input = r.quoted ? body : body.replace(/\$\{?([A-Za-z_]\w*)\}?/g, (m, v) => varVal(S, v)); continue; }
      if (r.op === '2>&1') { errToOut = true; continue; }
      const tgt = expandWord(S, r.target).v;
      if (r.op === '<') { const s = FS.read(S.L.fs, P.join(S.cwd, tgt)); if (s == null) { outs.push(`bash: ${tgt}: No such file or directory`); return { code: 1 }; } input = s; continue; }
      if (r.op === '>' || r.op === '>>') { outFile = tgt; append = r.op === '>>'; continue; }
      if (r.op === '2>' ) { if (tgt === '/dev/null') errNull = true; else errFile = tgt; continue; }
      if (r.op === '&>') { outFile = tgt; errToOut = true; }
    }
    const writeOut = (txt) => { if (outFile === '/dev/null') return 0; const p = P.join(S.cwd, outFile); if (!FS.isDir(S.L.fs, P.dir(p))) { outs.push(`bash: ${outFile}: No such file or directory`); return 1; } if (FS.isDir(S.L.fs, p)) { outs.push(`bash: ${outFile}: Is a directory`); return 1; } if (!writable(p)) { outs.push(`bash: ${outFile}: Permission denied`); return 1; } FS.write(S.L.fs, p, (append ? (FS.read(S.L.fs, p) || '') : '') + txt); touched(S, p); return 0; };
    if (!args.length) { if (outFile) { const e = writeOut(''); if (e) return { code: 1 }; } return { code: 0 }; }
    let o = '', e = ''; const seq = [];
    const ctx = { S, L: S.L, cwd: S.cwd, stdin: input, out: s => { o += s; seq.push([1, s]); }, err: s => { e += s; seq.push([2, s]); }, piped: j < pipe.length - 1, tty: !outFile && j === pipe.length - 1 && !capture };
    const name = args[0]; const fn = CMDS[name];
    let res;
    if (!fn) { ctx.err(/\//.test(name) ? `bash: ${name}: No such file or directory\n` : `bash: ${name}: command not found\n`); res = 127; }
    else { try { res = fn(ctx, args.slice(1)); } catch (er) { if (er instanceof ShErr) { ctx.err(er.message + '\n'); res = 1; } else { console.error(er); ctx.err(`(simulation) erreur interne : ${er.message}\n`); res = 1; } } }
    if (res && typeof res === 'object' && res.ask) { const pre = seq.map(x => x[1]).join(''); if (pre) outs.push(pre.replace(/\n$/, '')); return Object.assign({ code: 0 }, res); }
    if (res && typeof res === 'object' && res.clear) return { code: 0, clear: true };
    const code = typeof res === 'number' ? res : 0;
    const errTxt = errNull ? '' : e;
    if (errFile) { const p = P.join(S.cwd, errFile); FS.write(S.L.fs, p, e); }
    if (j === pipe.length - 1) {
      if (outFile) { const w = writeOut(errToOut ? seq.map(x => x[1]).join('') : o); if (w) return { code: 1 }; if (!errToOut && errTxt) outs.push(errTxt.replace(/\n$/, '')); }
      else { const all = seq.filter(x => x[0] === 1 || (!errNull && !errFile)).map(x => x[1]).join(''); if (all) outs.push(all.replace(/\n$/, '')); }
      last = { code };
    } else { if (errTxt && !errToOut) outs.push(errTxt.replace(/\n$/, '')); stdin = errToOut ? o + e : o; }
  }
  return last;
}
const writable = p => p.startsWith(HOME + '/') || p === HOME || p.startsWith('/tmp/');
function touched(S, p) { S.L.ev.push({ n: 'write', path: p }); }

// ===================================================================== aides
const opts = (a, withVal = '') => { const o = { _: [] }; for (let k = 0; k < a.length; k++) { const x = a[k]; if (x === '--') { o._.push(...a.slice(k + 1)); break; } if (/^--[\w-]+=/.test(x)) { const m = /^--([\w-]+)=(.*)$/.exec(x); o[m[1]] = m[2]; continue; } if (/^--/.test(x)) { const nm = x.slice(2); if (withVal.split(' ').includes(x)) o[nm] = a[++k]; else o[nm] = true; continue; } if (/^-\w/.test(x) && x.length > 1) { if (withVal.split(' ').includes(x)) { o[x.slice(1)] = a[++k]; continue; } for (const ch of x.slice(1)) o[ch] = true; continue; } o._.push(x); } return o; };
const abs = (c, p) => P.join(c.cwd, p);
const rd = (c, p) => FS.read(c.L.fs, abs(c, p));
const fileOrStdin = (c, files, cmd) => { if (!files.length) return [{ name: '-', s: c.stdin || '' }]; return files.map(f => { const p = abs(c, f); if (FS.isDir(c.L.fs, p)) { c.err(`${cmd}: ${f}: Is a directory\n`); return null; } const s = FS.read(c.L.fs, p); if (s == null) { c.err(`${cmd}: ${f}: No such file or directory\n`); return null; } return { name: f, s }; }).filter(Boolean); };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const lsDate = L => { const d = new Date((T.now(L) + 3600) * 1000); return `${MON[d.getUTCMonth()]} ${lpad(d.getUTCDate(), 2)} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
const modeStr = (n) => { const d = n.t === 'd'; const m = parseInt(n.m || (d ? '0755' : '0644'), 8); const r = (b, ch) => (m & b ? ch : '-'); return (d ? 'd' : n.t === 'l' ? 'l' : '-') + r(256, 'r') + r(128, 'w') + r(64, 'x') + r(32, 'r') + r(16, 'w') + r(8, 'x') + r(4, 'r') + r(2, 'w') + r(1, 'x'); };

// ===================================================================== commandes de base
CMDS.pwd = c => { c.out(c.cwd + '\n'); return 0; };
CMDS.cd = (c, a) => { const t = a[0] == null || a[0] === '~' ? HOME : a[0] === '-' ? (c.S.T.old || c.cwd) : abs(c, a[0]); if (!FS.exists(c.L.fs, t)) { c.err(`bash: cd: ${a[0]}: No such file or directory\n`); return 1; } if (!FS.isDir(c.L.fs, t)) { c.err(`bash: cd: ${a[0]}: Not a directory\n`); return 1; } c.S.T.old = c.cwd; c.S.cwd = t; return 0; };
CMDS.clear = () => ({ clear: true });
CMDS.whoami = c => { c.out('alternant\n'); return 0; };
CMDS.hostname = (c, a) => { c.out((a[0] === '-f' ? 'poste-adm.aurora.local' : 'poste-adm') + '\n'); return 0; };
CMDS.id = c => { c.out('uid=1000(alternant) gid=1000(alternant) groups=1000(alternant),100(users)\n'); return 0; };
CMDS.date = c => { const d = new Date((T.now(c.L) + 3600) * 1000); c.out(`${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${lpad(d.getUTCDate(), 2)} ${d.toISOString().slice(11, 19)} CET ${d.getUTCFullYear()}\n`); return 0; };
CMDS.exit = CMDS.logout = c => { c.out('(simulation) la session reste ouverte. Pour quitter, change d\'écran.\n'); return 0; };
CMDS.for = CMDS.while = CMDS.if = c => { c.err('(simulation) pas de boucle ni de condition dans ce terminal : ansible vise déjà tout un groupe.\n'); return 2; }; CMDS.do = CMDS.done = CMDS.then = CMDS.fi = () => 2;
CMDS.true = () => 0; CMDS.false = () => 1;
CMDS.echo = (c, a) => { let nl = true; if (a[0] === '-n') { nl = false; a = a.slice(1); } if (a[0] === '-e') a = a.slice(1); c.out(a.join(' ').replace(/\\n/g, '\n') + (nl ? '\n' : '')); return 0; };
CMDS.printf = (c, a) => { let f = a[0] || ''; let k = 1; f = f.replace(/%s/g, () => a[k++] || '').replace(/\\n/g, '\n').replace(/\\t/g, '\t'); c.out(f); return 0; };
CMDS.export = (c, a) => { for (const x of a) { const m = /^([A-Za-z_]\w*)=(.*)$/.exec(x); if (m) c.S.vars[m[1]] = m[2]; } return 0; };
CMDS.unset = (c, a) => { a.forEach(x => delete c.S.vars[x]); return 0; };
CMDS.env = c => { const v = Object.assign({ HOME, USER: 'alternant', SHELL: '/bin/bash', EDITOR: 'nano', PATH: HOME + '/.local/bin:/usr/local/bin:/usr/bin:/bin', LANG: 'fr_FR.UTF-8' }, c.S.vars); c.out(Object.keys(v).sort().map(k => `${k}=${v[k]}`).join('\n') + '\n'); return 0; };
CMDS.history = c => { c.out(c.S.T.hist.map((h, i) => `${lpad(i + 1, 5)}  ${h}`).join('\n') + '\n'); return 0; };
const WHICH = Object.fromEntries(['ansible', 'ansible-playbook', 'ansible-vault', 'ansible-inventory', 'ansible-doc', 'ansible-config'].map(x => [x, '/home/alternant/.local/bin/' + x]));
CMDS.which = (c, a) => { let code = 0; for (const x of a) { if (WHICH[x] || CMDS[x]) c.out((WHICH[x] || '/usr/bin/' + x) + '\n'); else code = 1; } return code; };
CMDS.type = CMDS.which;
CMDS.python3 = (c, a) => { if (a[0] === '--version' || a[0] === '-V') { c.out('Python 3.13.5\n'); return 0; } c.err('(simulation) python3 interactif indisponible ici.\n'); return 1; };
CMDS.ls = (c, a) => {
  const o = opts(a); const long = o.l, all = o.a || o.A; const targets = o._.length ? o._ : ['.']; let code = 0; const blocks = [];
  for (const t of targets) {
    const p = abs(c, t); const n = FS.get(c.L.fs, p);
    if (!n && p !== '/') { c.err(`ls: cannot access '${t}': No such file or directory\n`); code = 2; continue; }
    if (n && n.t === 'f') { blocks.push({ head: null, items: [[t, n]] }); continue; }
    let names = FS.ls(c.L.fs, p).filter(x => all || x[0] !== '.');
    if (o.a) names = ['.', '..'].concat(names);
    blocks.push({ head: targets.length > 1 ? t : null, items: names.map(x => [x, x === '.' || x === '..' ? { t: 'd', m: '0755' } : FS.get(c.L.fs, p + '/' + x)]) });
  }
  const out = [];
  for (const b of blocks) {
    if (b.head) out.push((out.length ? '\n' : '') + b.head + ':');
    if (long) { if (b.head !== undefined && blocks.length && b.items.length && b.items[0][1].t !== 'f' || b.head) out.push(`total ${b.items.length * 4}`); for (const [nm, n] of b.items) { const sz = n.t === 'd' ? 4096 : (n.c || '').length; out.push(`${modeStr(n)} ${n.t === 'd' ? 2 : 1} alternant alternant ${lpad(sz, 5)} ${lsDate(c.L)} ${nm}`); } }
    else if (b.items.length) out.push(b.items.map(([nm]) => nm).join('  '));
  }
  if (out.length) c.out(out.join('\n') + '\n');
  return code;
};
CMDS.ll = (c, a) => CMDS.ls(c, ['-al'].concat(a));
CMDS.cat = (c, a) => { const o = opts(a); let code = 0; for (const f of (o._.length ? o._ : ['-'])) { if (f === '-') { c.out(c.stdin || ''); continue; } const p = abs(c, f); if (FS.isDir(c.L.fs, p)) { c.err(`cat: ${f}: Is a directory\n`); code = 1; continue; } const s = FS.read(c.L.fs, p); if (s == null) { c.err(`cat: ${f}: No such file or directory\n`); code = 1; continue; } c.out(o.n ? s.replace(/\n$/, '').split('\n').map((l, i) => `${lpad(i + 1, 6)}\t${l}`).join('\n') + '\n' : s); } return code; };
CMDS.less = CMDS.more = CMDS.cat;
CMDS.head = (c, a) => { const o = opts(a, '-n'); const n = Number(o.n || 10); for (const f of fileOrStdin(c, o._, 'head')) c.out(f.s.split('\n').slice(0, n).join('\n') + '\n'); return 0; };
CMDS.tail = (c, a) => { const o = opts(a, '-n'); const n = Number(o.n || 10); for (const f of fileOrStdin(c, o._, 'tail')) { const l = f.s.replace(/\n$/, '').split('\n'); c.out(l.slice(-n).join('\n') + '\n'); } return 0; };
CMDS.wc = (c, a) => { const o = opts(a); for (const f of fileOrStdin(c, o._, 'wc')) { const lines = (f.s.match(/\n/g) || []).length; c.out(o.l ? `${lines}${f.name !== '-' ? ' ' + f.name : ''}\n` : `${lpad(lines, 3)} ${lpad(f.s.split(/\s+/).filter(Boolean).length, 4)} ${lpad(f.s.length, 5)}${f.name !== '-' ? ' ' + f.name : ''}\n`); } return 0; };
CMDS.mkdir = (c, a) => { const o = opts(a); let code = 0; for (const d of o._) { const p = abs(c, d); if (FS.exists(c.L.fs, p)) { if (!o.p) { c.err(`mkdir: cannot create directory '${d}': File exists\n`); code = 1; } continue; } if (!o.p && !FS.isDir(c.L.fs, P.dir(p))) { c.err(`mkdir: cannot create directory '${d}': No such file or directory\n`); code = 1; continue; } if (!writable(p)) { c.err(`mkdir: cannot create directory '${d}': Permission denied\n`); code = 1; continue; } FS.mkdirp(c.L.fs, p); } return code; };
CMDS.touch = (c, a) => { for (const f of a.filter(x => !x.startsWith('-'))) { const p = abs(c, f); if (!FS.isDir(c.L.fs, P.dir(p))) { c.err(`touch: cannot touch '${f}': No such file or directory\n`); return 1; } if (!FS.exists(c.L.fs, p)) FS.write(c.L.fs, p, ''); } return 0; };
CMDS.rm = (c, a) => { const o = opts(a); let code = 0; for (const f of o._) { const p = abs(c, f); if (!FS.exists(c.L.fs, p)) { if (!o.f) { c.err(`rm: cannot remove '${f}': No such file or directory\n`); code = 1; } continue; } if (FS.isDir(c.L.fs, p) && !o.r && !o.R) { c.err(`rm: cannot remove '${f}': Is a directory\n`); code = 1; continue; } if (p === REPO || p === HOME) { c.err(`rm: refusing to remove '${f}'\n`); code = 1; continue; } FS.rm(c.L.fs, p, true); } return code; };
CMDS.rmdir = (c, a) => { for (const f of a) { const p = abs(c, f); if (FS.ls(c.L.fs, p).length) { c.err(`rmdir: failed to remove '${f}': Directory not empty\n`); return 1; } FS.rm(c.L.fs, p); } return 0; };
CMDS.cp = (c, a) => { const o = opts(a); const [src, dst] = o._; if (!dst) { c.err(`cp: missing destination file operand after '${src || ''}'\n`); return 1; } const ps = abs(c, src); let pd = abs(c, dst); if (FS.isDir(c.L.fs, ps)) { if (!o.r && !o.R && !o.a) { c.err(`cp: -r not specified; omitting directory '${src}'\n`); return 1; } if (FS.isDir(c.L.fs, pd)) pd = pd + '/' + P.base(ps); for (const k of FS.walk(c.L.fs, ps)) { const n = c.L.fs[k]; const t = pd + k.slice(ps.length); if (n.t === 'd') FS.mkdirp(c.L.fs, t); else FS.write(c.L.fs, t, n.c, n.m); } FS.mkdirp(c.L.fs, pd); return 0; } const s = FS.read(c.L.fs, ps); if (s == null) { c.err(`cp: cannot stat '${src}': No such file or directory\n`); return 1; } if (FS.isDir(c.L.fs, pd)) pd = pd + '/' + P.base(ps); FS.write(c.L.fs, pd, s); return 0; };
CMDS.mv = (c, a) => { const o = opts(a); const [src, dst] = o._; const ps = abs(c, src); let pd = abs(c, dst || ''); if (!FS.exists(c.L.fs, ps)) { c.err(`mv: cannot stat '${src}': No such file or directory\n`); return 1; } if (FS.isDir(c.L.fs, pd)) pd = pd + '/' + P.base(ps); FS.mv(c.L.fs, ps, pd); return 0; };
CMDS.chmod = (c, a) => { const o = opts(a); const [m, ...files] = o._; for (const f of files) { const p = abs(c, f); const n = FS.get(c.L.fs, p); if (!n) { c.err(`chmod: cannot access '${f}': No such file or directory\n`); return 1; } if (/^[0-7]{3,4}$/.test(m)) n.m = m.padStart(4, '0'); else if (/^(u|g|o|a|ug|go)?[+-][rwx]+$/.test(m)) { let v = parseInt(n.m || '0644', 8); const mm = /^([ugoa]*)([+-])([rwx]+)$/.exec(m); const who = mm[1] || 'a'; let bits = 0; for (const ch of mm[3]) { const b = { r: 4, w: 2, x: 1 }[ch]; if (/[ua]/.test(who)) bits |= b << 6; if (/[ga]/.test(who)) bits |= b << 3; if (/[oa]/.test(who)) bits |= b; } v = mm[2] === '+' ? v | bits : v & ~bits; n.m = '0' + v.toString(8).padStart(3, '0'); } else { c.err(`chmod: invalid mode: '${m}'\n`); return 1; } } return 0; };
CMDS.stat = (c, a) => { const f = a.filter(x => !x.startsWith('-'))[0]; const n = FS.get(c.L.fs, abs(c, f || '')); if (!n) { c.err(`stat: cannot statx '${f}': No such file or directory\n`); return 1; } if (a.includes('-c')) { c.out(n.m.replace(/^0/, '') + '\n'); return 0; } c.out(`  File: ${f}\n  Size: ${(n.c || '').length}\tBlocks: 8\tIO Block: 4096   ${n.t === 'd' ? 'directory' : 'regular file'}\nAccess: (${n.m}/${modeStr(n)})  Uid: ( 1000/ quentin)   Gid: ( 1000/ quentin)\n`); return 0; };
CMDS.tree = (c, a) => {
  const o = opts(a, '-L'); const root = abs(c, o._[0] || '.'); if (!FS.isDir(c.L.fs, root)) { c.err(`${o._[0]} [error opening dir]\n`); return 2; }
  const out = [o._[0] || '.']; let nd = 0, nf = 0; const max = Number(o.L || 99);
  const walk = (d, pre, depth) => { const items = FS.ls(c.L.fs, d).filter(x => (o.a || x[0] !== '.') && x !== '.git'); items.forEach((x, i) => { const lastI = i === items.length - 1; const p = d + '/' + x; out.push(pre + (lastI ? '└── ' : '├── ') + x); if (FS.isDir(c.L.fs, p)) { nd++; if (depth < max) walk(p, pre + (lastI ? '    ' : '│   '), depth + 1); } else nf++; }); };
  walk(root, '', 1); out.push('', `${nd} director${nd > 1 ? 'ies' : 'y'}, ${nf} file${nf > 1 ? 's' : ''}`); c.out(out.join('\n') + '\n'); return 0;
};
// expression « de base » (grep, sed sans -E) : | + ? ( ) { } sont des caractères ordinaires, sauf après une barre oblique inverse
const bre = s => s.replace(/\\([|+?(){}])|([|+?(){}])/g, (m, a, b) => (a ? a : '\\' + b));
CMDS.grep = (c, a) => {
  const o = opts(a, '-e'); let pat = o.e != null ? o.e : o._.shift(); if (pat == null) { c.err('Usage: grep [OPTION]... PATTERNS [FILE]...\nTry \'grep --help\' for more information.\n'); return 2; }
  let re; try { re = new RegExp(o.F ? pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : (o.E ? pat : bre(pat)), o.i ? 'i' : ''); } catch (e) { c.err(`grep: Unmatched ( or \\(\n`); return 2; }
  let files = []; const rec = o.r || o.R;
  if (!o._.length) files = [{ name: null, s: c.stdin || '' }];
  else for (const f of o._) { const p = abs(c, f); if (FS.isDir(c.L.fs, p)) { if (!rec) { c.err(`grep: ${f}: Is a directory\n`); continue; } for (const k of FS.walk(c.L.fs, p)) if (c.L.fs[k].t === 'f' && !/\/\.git\//.test(k)) files.push({ name: (f === '.' ? '' : f.replace(/\/$/, '') + '/') + k.slice(p.length + 1).replace(/^\//, ''), s: c.L.fs[k].c }); } else { const s = FS.read(c.L.fs, p); if (s == null) { c.err(`grep: ${f}: No such file or directory\n`); continue; } files.push({ name: f, s }); } }
  const multi = files.length > 1 || rec; let hit = false;
  for (const f of files) { const ls = f.s.replace(/\n$/, '').split('\n'); let fh = false; ls.forEach((l, i) => { const m = re.test(l) !== !!o.v; if (!m) return; hit = true; fh = true; if (o.l || o.c) return; c.out(`${multi && f.name ? f.name + ':' : ''}${o.n ? (i + 1) + ':' : ''}${l}\n`); }); if (o.l && fh) c.out(f.name + '\n'); if (o.c) c.out(`${multi ? f.name + ':' : ''}${ls.filter(l => re.test(l) !== !!o.v).length}\n`); }
  return hit ? 0 : 1;
};
CMDS.sed = (c, a) => {
  const o = opts(a, '-e'); const inplace = o.i; const script = o.e || o._.shift(); const files = o._;
  const m = /^s(.)(.*?)\1(.*?)\1([gI]*)$/.exec(script || ''); const pm = /^(\d+)(?:,(\d+|\$))?p$/.exec(script || ''); const dm = /^\/(.*)\/d$/.exec(script || '');
  if (!m && !pm && !dm) { c.err(`sed: -e expression #1, char ${String(script || '').length}: unknown command: \`${String(script || '').slice(-1)}'\n`); return 1; }
  const apply = s => { if (m) { let re; try { re = new RegExp(o.E || o.r ? m[2] : bre(m[2]), (m[4].includes('g') ? 'g' : '') + (m[4].includes('I') ? 'i' : '')); } catch (e) { throw new ShErr('sed: -e expression #1: invalid regex'); } const rep = m[3].replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\(\d)/g, '$$$1').replace(/&/g, '$$&'); return s.split('\n').map(l => l.replace(re, rep)).join('\n'); } if (dm) { const re = new RegExp(o.E || o.r ? dm[1] : bre(dm[1])); return s.split('\n').filter(l => !re.test(l)).join('\n'); } const ls = s.replace(/\n$/, '').split('\n'); const from = Number(pm[1]), to = pm[2] === '$' ? ls.length : Number(pm[2] || pm[1]); return ls.slice(from - 1, to).join('\n') + '\n'; };
  if (!files.length) { c.out(apply(c.stdin || '')); return 0; }
  for (const f of files) { const p = abs(c, f); const s = FS.read(c.L.fs, p); if (s == null) { c.err(`sed: can't read ${f}: No such file or directory\n`); return 2; } const r = apply(s); if (inplace) { FS.write(c.L.fs, p, r); touched(c.S, p); } else c.out(pm ? r : r); }
  return 0;
};
CMDS.sort = (c, a) => { const s = (c.stdin || '').replace(/\n$/, '').split('\n').sort(); c.out((a.includes('-r') ? s.reverse() : s).join('\n') + '\n'); return 0; };
CMDS.uniq = c => { const s = (c.stdin || '').replace(/\n$/, '').split('\n').filter((x, i, arr) => x !== arr[i - 1]); c.out(s.join('\n') + '\n'); return 0; };
CMDS.diff = (c, a) => { const o = opts(a); const [x, y] = o._; const A = rd(c, x), B = rd(c, y); if (A == null || B == null) { c.err(`diff: ${A == null ? x : y}: No such file or directory\n`); return 2; } if (A === B) return 0; c.out(`--- ${x}\n+++ ${y}\n${CD.udiff(A, B)}\n`); return 1; };
CMDS.sha256sum = (c, a) => { for (const f of fileOrStdin(c, a, 'sha256sum')) c.out(`${hash(f.s, 64)}  ${f.name}\n`); return 0; };
CMDS.man = (c, a) => { c.out(`(simulation) pas de pages de manuel ici. Essaie « help », « ${a[0] || 'commande'} --help », ou « ansible-doc nom-du-module ».\n`); return 0; };
CMDS.sudo = (c, a) => { if (!a.length) { c.err('usage: sudo -h | -K | -k | -V\n'); return 1; } c.err('Sorry, user alternant may not run sudo on poste-adm.\n'); return 1; };
CMDS.vi = CMDS.vim = CMDS.emacs = (c, a) => { c.err(`bash: ${'vim'}: command not found\n(simulation) l'éditeur disponible est nano : « nano ${a[0] || 'fichier'} ».\n`); return 127; };
CMDS.nano = (c, a) => { c.err(`(simulation) lance nano directement à l'invite : « nano ${a[0] || 'fichier'} ».\n`); return 1; };

// ===================================================================== ssh et curl depuis le poste d'administration
CMDS.ssh = (c, a) => {
  const o = opts(a, '-l -i -p -o'); const dest = o._[0]; if (!dest) { c.err('usage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] [-B bind_interface] [-b bind_address]\n           [-c cipher_spec] [-D [bind_address:]port] [-E log_file] destination [command [argument ...]]\n'); return 255; }
  let user = o.l || null, host = dest; if (dest.includes('@')) [user, host] = dest.split('@');
  const hk = CD.hostByAddr(host); if (!hk) { c.err(`ssh: Could not resolve hostname ${host}: Name or service not known\n`); return 255; }
  user = user || 'ansible';
  if (!c.L.H[hk].up) { c.err(`ssh: connect to host ${host} port 22: Connection timed out\n`); return 255; }
  if (user !== 'ansible') { c.err(`${user}@${host}: Permission denied (publickey).\n`); return 255; }
  const cmd = o._.slice(1).join(' '); if (!cmd) { c.err(`(simulation) ici, on n'ouvre pas de session sur les serveurs : donne la commande à la suite, par exemple ssh ${host} 'cat /etc/motd'.\n`); return 1; }
  const r = CD.hostCmd(c.L, hk, cmd, false); if (r.stdout) c.out(r.stdout + '\n'); if (r.stderr) c.err(r.stderr + '\n'); c.L.ev.push({ n: 'ssh', host: hk, cmd }); return r.rc;
};
CMDS.curl = (c, a) => {
  const o = opts(a, '-H -o -w -X --header --output --write-out'); const url = o._.find(x => /^https?:\/\//.test(x)) || o._[0];
  if (!url) { c.err("curl: try 'curl --help' or 'curl --manual' for more information\n"); return 2; }
  const m = /^(https?):\/\/([^/:]+)(?::(\d+))?(\/[^?#]*)?/.exec(url); if (!m) { c.err('curl: (3) URL rejected: Malformed input to a URL function\n'); return 3; }
  const hdrs = [].concat(o.H || [], o.header || []); const hh = hdrs.find(h => /^host:/i.test(h)); const hostHeader = hh ? hh.split(':')[1].trim() : m[2];
  if (/gitlab\.aurora\.local/.test(m[2])) { c.out('<html><body>You are being <a href="https://gitlab.aurora.local/users/sign_in">redirected</a>.</body></html>\n'); return 0; }
  const hk = CD.hostByAddr(m[2]); if (!hk) { c.err(`curl: (6) Could not resolve host: ${m[2]}\n`); return 6; }
  if (m[1] === 'https') { c.err(`curl: (7) Failed to connect to ${m[2]} port 443 after 2 ms: Couldn't connect to server\n`); return 7; }
  const r = CD.http(c.L, hk, m[4] || '/', hostHeader); c.L.ev.push({ n: 'curl', host: hk, path: m[4] || '/', code: r.code || 0, hostHeader });
  if (r.err) { if (!o.s || o.S) c.err(`curl: (${r.err}) ${r.msg}\n`); return r.err; }
  const fail = (o.f || o.fail) && r.code >= 400;
  const head = () => [`HTTP/1.1 ${r.code} ${{ 200: 'OK', 403: 'Forbidden', 404: 'Not Found', 502: 'Bad Gateway', 301: 'Moved Permanently' }[r.code] || ''}`].concat(r.headers.map(([k, v]) => `${k}: ${v}`)).join('\n') + '\n\n';
  if (fail) { if (!o.s || o.S) c.err(`curl: (22) The requested URL returned error: ${r.code}\n`); return 22; }
  if (o.I || o.head) { c.out(head()); return 0; }
  const w = o.w || o['write-out']; const outf = o.o || o.output;
  if (!outf) c.out((o.i ? head() : '') + r.body);
  if (w) c.out(w.replace(/%\{http_code\}/g, r.code).replace(/\\n/g, '\n'));
  return 0;
};

// ===================================================================== Ansible : contexte commun
// options communes des commandes ansible / ansible-playbook
function parseAnsOpts(a) {
  const o = { args: [], extra: {}, inv: null, tags: null, skip: null };
  for (let k = 0; k < a.length; k++) {
    const x = a[k]; const nx = () => a[++k];
    const eq = /^(--[\w-]+)=(.*)$/.exec(x); const key = eq ? eq[1] : x; const val = () => eq ? eq[2] : nx();
    switch (key) {
      case '-i': case '--inventory': case '--inventory-file': (o.inv = o.inv || []).push(val()); break;
      case '-l': case '--limit': o.limit = val(); break;
      case '-t': case '--tags': o.tags = String(val()).split(','); break;
      case '--skip-tags': o.skip = String(val()).split(','); break;
      case '-C': case '--check': o.check = true; break;
      case '-D': case '--diff': o.diff = true; break;
      case '-b': case '--become': o.become = true; break;
      case '--become-user': o.becomeUser = val(); o.become = true; break;
      case '-K': case '--ask-become-pass': o.askBecome = true; break;
      case '-m': case '--module-name': o.module = val(); break;
      case '-a': case '--args': o.margs = val(); break;
      case '-e': case '--extra-vars': { const v = val(); if (v == null) break; if (v.startsWith('@')) o.extraFile = (o.extraFile || []).concat(v.slice(1)); else if (/^\s*\{/.test(v)) { try { Object.assign(o.extra, JSON.parse(v)); } catch (e) { o.err = `[ERROR]: Invalid extra vars data supplied. '${v}' could not be made into a dictionary`; } } else Object.assign(o.extra, Object.fromEntries(Object.entries(CD._.kvParse(v)).filter(([k2]) => k2 !== '_raw_params').map(([k2, v2]) => [k2, CD._.scalar(v2)]))); break; }
      case '--vault-password-file': case '--vault-pass-file': o.vaultFile = val(); break;
      case '--vault-id': { const v = val(); o.vaultFile = v.includes('@') ? v.split('@')[1] : v; break; }
      case '-J': case '--ask-vault-pass': case '--ask-vault-password': o.askVault = true; break;
      case '--syntax-check': o.syntax = true; break;
      case '--list-hosts': o.listHosts = true; break;
      case '--list-tasks': o.listTasks = true; break;
      case '--list-tags': o.listTasks = true; break;
      case '-v': case '-vv': case '-vvv': case '-vvvv': o.verbose = x.length - 1; break;
      case '-f': case '--forks': val(); break;
      case '-u': case '--user': o.user = val(); break;
      case '--graph': case '--list': case '--vars': case '--yaml': case '-y': case '--host': if (key === '--host') o.host = val(); break;
      case '--version': o.version = true; break;
      case '-h': case '--help': o.help = true; break;
      default: if (x.startsWith('-') && x.length > 1) { o.err = `usage: ansible-playbook [-h] [--version] [-v] [--private-key PRIVATE_KEY_FILE]\n                        [-u REMOTE_USER] [-c CONNECTION] [-T TIMEOUT] ...\nansible-playbook: error: unrecognized arguments: ${x}`; } else o.args.push(x);
    }
  }
  if (o.user) o.extra.ansible_user = o.user;
  return o;
}
function ansCtx(c, o, extra) { const env = Object.assign({}, c.S.vars); return CD.mkCtx(Object.assign({ L: c.L, fs: c.L.fs, cwd: c.cwd, env, user: 'alternant', base: REPO }, extra || {}, { check: o.check, diff: o.diff, limit: o.limit, tags: o.tags, skip: o.skip, extra: o.extra, inv: o.inv, vaultFile: o.vaultFile ? abs(c, o.vaultFile) : null, become: o.become, becomeUser: o.becomeUser, syntax: o.syntax, listHosts: o.listHosts, listTasks: o.listTasks })); }
function extraFiles(c, o) { for (const f of (o.extraFile || [])) { const s = rd(c, f); if (s == null) return `[ERROR]: Unable to retrieve file contents\nCould not find or access '${abs(c, f)}' on the Ansible Controller.`; try { Object.assign(o.extra, CD.yaml.parse(s).doc || {}); } catch (e) { return `[ERROR]: Unable to parse ${f}`; } } return null; }
const ANS_VERSION = name => `${name} [core ${CD.ANS_VER}]\n  config file = %CFG%\n  configured module search path = ['/home/alternant/.ansible/plugins/modules', '/usr/share/ansible/plugins/modules']\n  ansible python module location = /home/alternant/.local/lib/python3.13/site-packages/ansible\n  ansible collection location = /home/alternant/.ansible/collections:/usr/share/ansible/collections\n  executable location = /home/alternant/.local/bin/${name}\n  python version = 3.13.5 (main, Jun 25 2025, 18:55:22) [GCC 14.2.0] (/usr/bin/python3)\n  jinja version = 3.1.6\n  pyyaml version = 6.0.2 (with libyaml v0.2.5)\n`;
CMDS.ansible = (c, a) => {
  const o = parseAnsOpts(a);
  if (o.version) { const cfg = CD.loadCfg(c.L.fs, c.cwd, c.S.vars); c.out(ANS_VERSION('ansible').replace('%CFG%', cfg.file || 'None')); return 0; }
  if (o.help || !o.args.length) { c.err('usage: ansible [-h] [--version] [-v] [-b] [--become-method BECOME_METHOD]\n               [--become-user BECOME_USER] [-K | --become-password-file BECOME_PASSWORD_FILE]\n               [-i INVENTORY] [--list-hosts] [-l SUBSET] [-m MODULE_NAME] [-a MODULE_ARGS] ...\n               pattern\nansible: error: the following arguments are required: pattern\n'); return 2; }
  if (o.err) { c.err(o.err.replace(/ansible-playbook/g, 'ansible') + '\n'); return 5; }
  const ef = extraFiles(c, o); if (ef) { c.out(ef + '\n'); return 1; }
  if (o.askBecome) return { ask: 'BECOME password: ', secret: true, cont: () => ({ out: '(simulation) sudo sans mot de passe est configuré pour le compte ansible : -K est inutile ici.', code: 0 }) };
  const run = pws => { const ctx = ansCtx(c, o, { vaultPws: pws }); if (o.listHosts) { const inv = CD.inv.load(ctx, ctx.inv || ctx.cfg.inventory); const hs = CD.inv.match(ctx, inv, o.args[0]); return { out: ctx.out.concat([`  hosts (${hs.length}):`], hs.map(h => '    ' + h)).join('\n'), code: 0 }; } const code = CD.runAdhoc(ctx, o.args[0], o.module || 'ansible.builtin.command', o.margs || ''); CD.afterRun(c.L); return { out: ctx.out.join('\n'), code }; };
  if (o.askVault) return { ask: 'Vault password: ', secret: true, cont: pw => run([pw]) };
  const r = run([]); if (r.out) c.out(r.out.replace(/\n?$/, '\n')); return r.code;
};
CMDS['ansible-playbook'] = (c, a) => {
  const o = parseAnsOpts(a);
  if (o.version) { const cfg = CD.loadCfg(c.L.fs, c.cwd, c.S.vars); c.out(ANS_VERSION('ansible-playbook').replace('%CFG%', cfg.file || 'None')); return 0; }
  if (o.err) { c.err(o.err + '\n'); return 5; }
  if (!o.args.length) { c.err('usage: ansible-playbook [-h] [--version] [-v] [--private-key PRIVATE_KEY_FILE]\n                        [-u REMOTE_USER] [-c CONNECTION] [-T TIMEOUT] ...\n                        playbook [playbook ...]\nansible-playbook: error: the following arguments are required: playbook\n'); return 2; }
  const ef = extraFiles(c, o); if (ef) { c.out(ef + '\n'); return 1; }
  const run = pws => { const outs = []; let code = 0; for (const pb of o.args) { const ctx = ansCtx(c, o, { vaultPws: pws }); const k = CD.runPlaybook(ctx, abs(c, pb)); if (o.syntax) c.L.ev.push({ n: 'syntax', file: pb, ok: !k }); outs.push(ctx.out.join('\n')); code = Math.max(code, k); CD.afterRun(c.L); if (k && !ctx.stats) break; } return { out: outs.join('\n'), code }; };
  if (o.askVault) return { ask: 'Vault password: ', secret: true, cont: pw => { const r = run([pw]); return { out: r.out, code: r.code }; } };
  const r = run([]); if (r.out) c.out(r.out.replace(/\n?$/, '\n')); return r.code;
};
CMDS['ansible-inventory'] = (c, a) => {
  const o = parseAnsOpts(a.filter(x => !['--graph', '--list', '--vars', '-y', '--yaml'].includes(x)));
  if (o.version) { c.out(ANS_VERSION('ansible-inventory').replace('%CFG%', CD.loadCfg(c.L.fs, c.cwd, c.S.vars).file || 'None')); return 0; }
  const run = pws => { const ctx = ansCtx(c, o, { vaultPws: pws }); const code = CD.inventoryCli(ctx, { graph: a.includes('--graph'), list: a.includes('--list'), vars: a.includes('--vars'), yaml: a.includes('-y') || a.includes('--yaml'), host: o.host, pattern: o.args[0] }); c.L.ev.push({ n: 'inventory', graph: a.includes('--graph'), list: a.includes('--list'), host: o.host || null, code, inv: (o.inv || ctx.cfg.inventory).map(x => P.rel(REPO, P.join(c.cwd, x))) }); return { out: ctx.out.join('\n'), code }; };
  if (o.askVault) return { ask: 'Vault password: ', secret: true, cont: pw => run([pw]) };
  const r = run([]); if (r.out) c.out(r.out + '\n'); return r.code;
};
// ansible-config
CMDS['ansible-config'] = (c, a) => {
  const cfg = CD.loadCfg(c.L.fs, c.cwd, c.S.vars); const sub = a[0];
  if (sub === 'view') { if (!cfg.file) { c.err('[ERROR]: No config file found to view\n'); return 1; } c.out(FS.read(c.L.fs, cfg.file)); return 0; }
  if (sub === 'dump' || sub === 'list') {
    const map = { inventory: ['DEFAULT_HOST_LIST', v => `[${v.split(':').map(x => `'${P.join(cfg.base, x)}'`).join(', ')}]`], roles_path: ['DEFAULT_ROLES_PATH', v => `[${v.split(':').map(x => `'${P.join(cfg.base, x)}'`).join(', ')}]`], collections_path: ['COLLECTIONS_PATHS', v => `['${v.replace('~', HOME)}']`], forks: ['DEFAULT_FORKS', v => v], remote_user: ['DEFAULT_REMOTE_USER', v => v], vault_password_file: ['DEFAULT_VAULT_PASSWORD_FILE', v => P.join(cfg.base, v)], interpreter_python: ['INTERPRETER_PYTHON', v => v], retry_files_enabled: ['RETRY_FILES_ENABLED', v => /true/i.test(v) ? 'True' : 'False'], stdout_callback: ['DEFAULT_STDOUT_CALLBACK', v => v], pipelining: ['ANSIBLE_PIPELINING', v => /true/i.test(v) ? 'True' : 'False'], become: ['DEFAULT_BECOME', v => /true/i.test(v) ? 'True' : 'False'] };
    const rows = [`CONFIG_FILE() = ${cfg.file || 'None'}`];
    for (const sec of Object.values(cfg.ini)) for (const [k, v] of Object.entries(sec)) if (map[k]) rows.push(`${map[k][0]}(${cfg.file}) = ${map[k][1](v)}`);
    rows.sort((x, y) => x.localeCompare(y)); c.out(rows.join('\n') + '\n'); return 0;
  }
  if (sub === 'init') { c.out('[defaults]\n# (boolean) By default, Ansible will issue a warning when received from a task action (module or action plugin).\n;action_warnings=True\n\n# (pathspec) Comma-separated list of Ansible inventory sources\n;inventory=/etc/ansible/hosts\n\n# (pathspec) Colon-separated paths in which Ansible will search for Roles.\n;roles_path=/home/alternant/.ansible/roles:/usr/share/ansible/roles:/etc/ansible/roles\n'); return 0; }
  c.err('usage: ansible-config [-h] [--version] [-v] {list,dump,view,init,validate} ...\nansible-config: error: the following arguments are required: action\n'); return 2;
};
// ansible-vault
CMDS['ansible-vault'] = (c, a) => {
  const L = c.L; const sub = a[0]; const rest = a.slice(1); const o = { files: [], pwFile: null, id: null, name: null, out: null, newPwFile: null, ask: false };
  for (let k = 0; k < rest.length; k++) { const x = rest[k]; if (x === '--vault-password-file' || x === '--vault-pass-file') o.pwFile = rest[++k]; else if (/^--vault-pass(word)?-file=/.test(x)) o.pwFile = x.split('=')[1]; else if (x === '--vault-id') { const v = rest[++k]; if (v.includes('@')) { o.id = v.split('@')[0]; const s = v.split('@')[1]; if (s === 'prompt') o.ask = true; else o.pwFile = s; } else o.pwFile = v; } else if (x === '--encrypt-vault-id') { k++; } else if (x === '--new-vault-password-file') o.newPwFile = rest[++k]; else if (x === '-n' || x === '--name') o.name = rest[++k]; else if (x === '--output') o.out = rest[++k]; else if (x === '-J' || x === '--ask-vault-pass' || x === '--ask-vault-password') o.ask = true; else if (x === '--stdin-name') o.name = rest[++k]; else o.files.push(x); }
  const usage = 'usage: ansible-vault [-h] [--version] [-v]\n                     {create,decrypt,edit,view,encrypt,encrypt_string,rekey}\n                     ...\n';
  if (!sub || sub === '-h' || sub === '--help') { c.err(usage + '\nencryption/decryption utility for Ansible data files\n'); return sub ? 0 : 2; }
  if (sub === '--version') { c.out(ANS_VERSION('ansible-vault').replace('%CFG%', CD.loadCfg(L.fs, c.cwd, c.S.vars).file || 'None')); return 0; }
  const cfg = CD.loadCfg(L.fs, c.cwd, c.S.vars);
  const pwFromFile = f => { const p = abs(c, f); const n = FS.get(L.fs, p); if (!n) return { err: `[ERROR]: The vault password file ${p} was not found` }; return { pw: n.c.replace(/\n$/, '') }; };
  const getPw = (needNew, then) => {
    if (o.pwFile) { const r = pwFromFile(o.pwFile); if (r.err) return { out: r.err, code: 1 }; return then(r.pw); }
    if (!o.ask && cfg.vaultFile) { const n = FS.get(L.fs, cfg.vaultFile); if (n) return then(n.c.replace(/\n$/, '')); return { out: `[ERROR]: The vault password file ${cfg.vaultFile} was not found`, code: 1 }; }
    if (needNew) return { ask: 'New Vault password: ', secret: true, cont: p1 => ({ ask: 'Confirm New Vault password: ', secret: true, cont: p2 => (p1 !== p2 ? { out: '[ERROR]: Passwords do not match', code: 1 } : then(p1)) }) };
    return { ask: 'Vault password: ', secret: true, cont: then };
  };
  const done = r => { if (r.ask) return r; if (r.out) (r.code ? c.err : c.out)(r.out.replace(/\n?$/, '\n')); return r.code || 0; };
  const fileErr = f => `[ERROR]: input is not vault encrypted data. ${f} is not a vault encrypted file for ${abs(c, f)}`;
  if (sub === 'encrypt') {
    if (!o.files.length) return done({ out: '(simulation) précise le fichier à chiffrer : ansible-vault encrypt chemin/vault.yml', code: 1 });
    for (const f of o.files) { const s = rd(c, f); if (s == null) return done({ out: `[ERROR]: Unable to retrieve file contents\nCould not find or access '${abs(c, f)}'`, code: 1 }); if (CD.vault.is(s)) return done({ out: `[ERROR]: input is already encrypted`, code: 1 }); }
    return done(getPw(true, pw => { for (const f of o.files) { FS.write(L.fs, abs(c, f), CD.vault.encrypt(L, rd(c, f), pw, o.id), '0600'); L.ev.push({ n: 'vault-encrypt', path: abs(c, f) }); } return { out: 'Encryption successful', code: 0 }; }));
  }
  if (sub === 'decrypt') {
    for (const f of o.files) { const s = rd(c, f); if (s == null) return done({ out: `[ERROR]: Unable to retrieve file contents\nCould not find or access '${abs(c, f)}'`, code: 1 }); if (!CD.vault.is(s)) return done({ out: fileErr(f), code: 1 }); }
    return done(getPw(false, pw => { for (const f of o.files) { let plain; try { plain = CD.vault.decrypt(L, rd(c, f), [pw]); } catch (e) { return { out: `[ERROR]: Decryption failed (no vault secrets were found that could decrypt) on ${f} for ${abs(c, f)}`, code: 1 }; } if (o.out === '-') return { out: plain, code: 0 }; FS.write(L.fs, abs(c, o.out || f), plain); L.ev.push({ n: 'vault-decrypt', path: abs(c, f) }); } return { out: 'Decryption successful', code: 0 }; }));
  }
  if (sub === 'view') {
    const f = o.files[0]; const s = f && rd(c, f); if (s == null) return done({ out: `[ERROR]: Unable to retrieve file contents\nCould not find or access '${f ? abs(c, f) : ''}'`, code: 1 }); if (!CD.vault.is(s)) return done({ out: fileErr(f), code: 1 });
    return done(getPw(false, pw => { try { const p = CD.vault.decrypt(L, s, [pw]); L.ev.push({ n: 'vault-view', path: abs(c, f) }); return { out: p.replace(/\n$/, ''), code: 0 }; } catch (e) { return { out: `[ERROR]: Decryption failed (no vault secrets were found that could decrypt) on ${f} for ${abs(c, f)}`, code: 1 }; } }));
  }
  if (sub === 'encrypt_string') {
    const val = o.files[0]; if (val == null) return done({ out: '(simulation) la lecture sur l\'entrée standard n\'est pas disponible : passe la valeur en argument.', code: 1 });
    return done(getPw(true, pw => { const enc = CD.vault.encrypt(L, val, pw, o.id); const body = enc.replace(/\n$/, '').split('\n').map(l => '          ' + l).join('\n'); L.ev.push({ n: 'vault-string', name: o.name }); c.err('Encryption successful\n'); return { out: `${o.name ? o.name + ': ' : ''}!vault |\n${body}`, code: 0 }; }));
  }
  if (sub === 'rekey') {
    const f = o.files[0]; const s = f && rd(c, f); if (s == null || !CD.vault.is(s)) return done({ out: s == null ? `[ERROR]: Unable to retrieve file contents` : fileErr(f), code: 1 });
    return done(getPw(false, pw => { let plain; try { plain = CD.vault.decrypt(L, s, [pw]); } catch (e) { return { out: `[ERROR]: Decryption failed (no vault secrets were found that could decrypt) on ${f} for ${abs(c, f)}`, code: 1 }; } const setNew = np => { FS.write(L.fs, abs(c, f), CD.vault.encrypt(L, plain, np, o.id), '0600'); L.ev.push({ n: 'vault-rekey', path: abs(c, f) }); return { out: 'Rekey successful', code: 0 }; }; if (o.newPwFile) { const r = pwFromFile(o.newPwFile); return r.err ? { out: r.err, code: 1 } : setNew(r.pw); } return { ask: 'New Vault password: ', secret: true, cont: p1 => ({ ask: 'Confirm New Vault password: ', secret: true, cont: p2 => p1 !== p2 ? { out: '[ERROR]: Passwords do not match', code: 1 } : setNew(p1) }) }; }));
  }
  if (sub === 'create' || sub === 'edit') return done({ out: `(simulation) ansible-vault ${sub} ouvre un éditeur : écris le fichier en clair avec nano, puis chiffre-le avec « ansible-vault encrypt ${o.files[0] || 'fichier'} ».`, code: 1 });
  c.err(usage + `ansible-vault: error: argument action: invalid choice: '${sub}' (choose from create, decrypt, edit, view, encrypt, encrypt_string, rekey)\n`); return 2;
};
// ===================================================================== ansible-doc : fiches courtes des modules du cours (mise en page de l'outil)
const DOC = {
  apt: ['Manages `apt\' packages (such as for Debian/Ubuntu).', [['name', 'A list of package names, like `foo\', or package specifier with version, like `foo=1.0\'.', 'type: list'], ['state', 'Indicates the desired package state.', 'choices: [absent, build-dep, latest, present, fixed]\n        default: present'], ['update_cache', 'Run the equivalent of `apt-get update\' before the operation.', 'type: bool']], '- name: Install apache httpd  (state=present is optional)\n  ansible.builtin.apt:\n    name: apache2\n    state: present\n\n- name: Install a list of packages\n  ansible.builtin.apt:\n    pkg:\n    - foo\n    - foo-tools'],
  service: ['Controls services on remote hosts.', [['name =', 'Name of the service.', 'type: str'], ['state', '`started\'/`stopped\' are idempotent actions that will not run commands unless necessary. `restarted\' will always bounce the service. `reloaded\' will always reload.', 'choices: [reloaded, restarted, started, stopped]'], ['enabled', 'Whether the service should start on boot.', 'type: bool']], '- name: Start service httpd, if not started\n  ansible.builtin.service:\n    name: httpd\n    state: started\n\n- name: Enable service httpd, and not touch the state\n  ansible.builtin.service:\n    name: httpd\n    enabled: yes'],
  copy: ['Copy files to remote locations.', [['dest =', 'Remote absolute path where the file should be copied to.', 'type: path'], ['content', 'When used instead of `src\', sets the contents of a file directly to the specified value.', 'type: str'], ['src', 'Local path to a file to copy to the remote server.', 'type: path'], ['mode', 'The permissions of the destination file or directory. You must either add a leading zero or quote it.', 'type: raw'], ['owner', 'Name of the user that should own the filesystem object.', 'type: str']], '- name: Copy file with owner and permissions\n  ansible.builtin.copy:\n    src: /srv/myfiles/foo.conf\n    dest: /etc/foo.conf\n    owner: foo\n    group: foo\n    mode: \'0644\''],
  template: ['Template a file out to a target host.', [['src =', 'Path of a Jinja2 formatted template on the Ansible controller.', 'type: path'], ['dest =', 'Location to render the template to on the remote machine.', 'type: path'], ['mode', 'The permissions of the destination file or directory.', 'type: raw'], ['validate', 'The validation command to run before copying the updated file into the final destination.', 'type: str']], '- name: Template a file to /etc/file.conf\n  ansible.builtin.template:\n    src: /mytemplates/foo.j2\n    dest: /etc/file.conf\n    owner: bin\n    group: wheel\n    mode: \'0644\''],
  file: ['Manage files and file properties.', [['path =', 'Path to the file being managed.', 'type: path'], ['state', 'If `directory\', all intermediate subdirectories will be created if they do not exist. If `absent\', directories will be recursively deleted.', 'choices: [absent, directory, file, hard, link, touch]'], ['mode', 'The permissions the resulting filesystem object should have.', 'type: raw']], '- name: Create a directory if it does not exist\n  ansible.builtin.file:\n    path: /etc/some_directory\n    state: directory\n    mode: \'0755\''],
  lineinfile: ['Manage lines in text files.', [['path =', 'The file to modify.', 'type: path'], ['line', 'The line to insert/replace into the file.', 'type: str'], ['regexp', 'The regular expression to look for in every line of the file.', 'type: str'], ['state', 'Whether the line should be there or not.', 'choices: [absent, present]\n        default: present']], '- name: Ensure SELinux is set to enforcing mode\n  ansible.builtin.lineinfile:\n    path: /etc/selinux/config\n    regexp: \'^SELINUX=\'\n    line: SELINUX=enforcing'],
  command: ['Execute commands on targets.', [['cmd', 'The command to run.', 'type: str'], ['creates', 'A filename. If it already exists, this step will not be run.', 'type: path']], '- name: Return motd to registered var\n  ansible.builtin.command: cat /etc/motd\n  register: mymotd'],
  shell: ['Execute shell commands on targets.', [['cmd', 'The command to run followed by optional arguments.', 'type: str'], ['creates', 'A filename. When it already exists, this step will not be run.', 'type: path']], '- name: Execute the command in remote shell; stdout goes to the specified file on the remote\n  ansible.builtin.shell: somescript.sh >> somelog.txt'],
  uri: ['Interacts with webservices.', [['url =', 'HTTP or HTTPS URL in the form (http|https)://host.domain[:port]/path.', 'type: str'], ['status_code', 'A list of valid, numeric, HTTP status codes that signifies success of the request.', 'default: [200]\n        type: list'], ['return_content', 'Whether or not to return the body of the response as a "content" key.', 'default: false']], '- name: Check that you can connect (GET) to a page and it returns a status 200\n  ansible.builtin.uri:\n    url: http://www.example.com'],
  ping: ['Try to connect to host, verify a usable python and return `pong\' on success.', [['data', 'Data to return for the RV(ping) return value.', 'default: pong']], '# Test we can logon to \'webservers\' and execute python with json lib.\n# ansible webservers -m ansible.builtin.ping'],
  debug: ['Print statements during execution.', [['msg', 'The customized message that is printed.', 'default: Hello world!'], ['var', 'A variable name to debug.', 'type: str']], '- name: Print the gateway for each host when defined\n  ansible.builtin.debug:\n    msg: System {{ inventory_hostname }} has gateway {{ ansible_default_ipv4.gateway }}'],
  user: ['Manage user accounts.', [['name =', 'Name of the user to create, remove or modify.', 'type: str'], ['groups', 'A list of supplementary groups which the user is also a member of.', 'type: list'], ['state', 'Whether the account should exist or not.', 'choices: [absent, present]\n        default: present']], '- name: Add the user \'johnd\'\n  ansible.builtin.user:\n    name: johnd'],
};
CMDS['ansible-doc'] = (c, a) => {
  if (a.includes('-l') || a.includes('--list')) { c.out(Object.keys(DOC).sort().map(x => `${pad('ansible.builtin.' + x, 34)} ${DOC[x][0]}`).join('\n') + '\n'); return 0; }
  const m = a.find(x => x[0] !== '-'); if (!m) { c.err('usage: ansible-doc [-h] [--version] [-v] [-M MODULE_PATH] [-t TYPE] [-j] [-l] [-s] [plugin ...]\nansible-doc: error: Incorrect options passed\n'); return 2; }
  const k = m.replace(/^ansible\.builtin\./, ''), d = DOC[k]; if (!d) { c.err(`[WARNING]: module ${m} not found in:\n${HOME}/.ansible/plugins/modules:/usr/share/ansible/plugins/modules\n`); return 1; }
  c.out(`> MODULE ansible.builtin.${k} (${HOME}/.local/lib/python3.13/site-packages/ansible/modules/${k}.py)\n\n  ${d[0]}\n\nOPTIONS (= indicates it is required):\n\n${d[1].map(([n, t, x]) => `${n.endsWith(' =') ? '=' : '-'} ${n.replace(' =', '')}\n        ${t}\n        ${x}`).join('\n\n')}\n\nEXAMPLES:\n\n${d[2]}\n`); c.L.ev.push({ n: 'doc', mod: k }); return 0;
};
CMDS.help = c => { c.out(`Les commandes de ce terminal, par famille :

  Se repérer     pwd  ls  cd  tree  cat  less  head  tail  grep  diff  history
  Écrire         nano  echo  mkdir  touch  cp  mv  rm  chmod
  Aller voir     ssh serveur 'commande'   curl http://serveur
  Ansible        ansible  ansible-playbook  ansible-inventory  ansible-doc  ansible-vault
  Git            git status  add  commit  diff  log  show  restore  switch  merge  push  pull  revert
  Forge GitLab   glab mr create  list  view  diff  note   glab issue list  view

La touche Tab termine un nom. Une ligne « (aide) » explique en français un message anglais.
Tu ne peux rien casser : « Réinitialiser » remet tout à neuf.\n`); return 0; };

// ===================================================================== écriture par nano (app/term.js)
function writeText(S, file, value) {
  const p = P.join(S.cwd, file); if (!writable(p)) throw new Error(`[ Erreur d'écriture de ${file} : Permission non accordée ]`);
  if (FS.isDir(S.L.fs, p)) throw new Error(`[ « ${file} » est un répertoire ]`);
  if (!FS.isDir(S.L.fs, P.dir(p))) throw new Error(`[ Le répertoire « ${P.rel(S.cwd, P.dir(p))} » n'existe pas ]`);
  if (value && !value.endsWith('\n')) value += '\n'; // nano finit toujours un fichier par un retour à la ligne
  FS.write(S.L.fs, p, value); S.L.ev.push({ n: 'nano', path: p }); touched(S, p);
}

// ===================================================================== « (aide) » : une explication en français à côté du message de l'outil
const AIDES = [
  [/couldn't resolve module\/action '([^']*)'/, m => `Ansible ne connaît pas « ${m[1]} ». Vérifie l'orthographe du module, ou l'alignement : un mot mal placé est pris pour un module.`],
  [/found character '\\t'/i, () => 'il y a une tabulation dans le fichier. YAML n\'accepte que des espaces.'],
  [/mapping values are not allowed/i, () => 'deux-points inattendus. Souvent, la ligne du dessus est trop à gauche ou trop à droite, ou un texte qui contient « : » n\'a pas de guillemets.'],
  [/YAML parsing failed/, () => 'le fichier n\'est pas du YAML valide. Regarde la ligne montrée, et celle juste au-dessus : l\'erreur est souvent un décalage.'],
  [/conflicting action statements/, () => 'une même tâche contient deux modules. Il manque sans doute un tiret devant la seconde tâche.'],
  [/no module\/action detected/, () => 'cette tâche a un nom, mais aucun module. Le module doit être aligné sous « name ».'],
  [/A playbook must be a list of plays/, () => 'un playbook est une liste : sa première ligne utile commence par un tiret.'],
  [/is not a valid attribute for a Play/, () => 'ce mot n\'existe pas au niveau du play. S\'il s\'agit d\'une tâche, elle n\'est pas assez décalée vers la droite.'],
  [/could not be found$/m, () => 'le playbook n\'est pas à cet endroit. Vérifie le nom avec ls, et ton dossier avec pwd.'],
  [/No inventory was parsed/, () => 'Ansible n\'a pas trouvé d\'inventaire. Es-tu dans ~/accueil, là où se trouve ansible.cfg ?'],
  [/Could not match supplied host pattern, ignoring: (\S+)/, m => `aucun serveur ni groupe ne s'appelle « ${m[1]} » dans l'inventaire.`],
  [/Could not resolve hostname ([^\s:]+)/, m => `le nom ${m[1]} est inconnu du réseau. Regarde l'orthographe dans l'inventaire.`],
  [/Could not resolve host: (\S+)/, m => `le nom ${m[1]} est inconnu du réseau.`],
  [/Permission denied \(publickey\)/, () => 'le serveur ne connaît pas ce compte ou cette clé. Le compte à utiliser est ansible (remote_user dans ansible.cfg).'],
  [/Connection timed out/, () => 'le serveur ne répond pas : éteint, débranché, ou pas encore installé.'],
  [/lock-frontend|Access denied|not writable|Permission denied: |cannot create .*Permission denied/, () => 'cette action demande les droits d\'administrateur. Ajoute « become: true » dans le play, ou l\'option -b en ligne de commande.'],
  [/No package matching '([^']*)'/, m => `aucun paquet Debian ne s'appelle « ${m[1]} ».`],
  [/Could not find the requested service (\S+):/, m => `le service ${m[1]} n'existe pas sur ce serveur. Le paquet est-il installé avant, dans le playbook ?`],
  [/'(\w+)' is undefined/, m => `la variable « ${m[1]} » n'a pas de valeur pour ce serveur. Cherche-la dans host_vars et group_vars.`],
  [/Unable to reload service nginx/, () => 'nginx a refusé de relire ses réglages. Il tourne encore avec les anciens. Demande-lui pourquoi : ansible serveur -b -a "nginx -t"'],
  [/unknown directive "([^"]*)"/, m => `nginx ne connaît pas le mot « ${m[1]} » : une faute de frappe dans son fichier de réglage.`],
  [/The requested handler '([^']*)' was not found/, m => `aucun handler ne s'appelle exactement « ${m[1]} ». Le nom doit être identique, majuscules comprises.`],
  [/Could not find or access '([^']*)'/, m => `le fichier « ${m[1]} » est introuvable. Un modèle se range dans templates/, un fichier simple dans files/.`],
  [/Destination directory (\S+) does not exist/, m => `le dossier ${m[1]} n'existe pas sur le serveur. Crée-le d'abord avec le module file.`],
  [/Decryption failed|no vault secrets/, () => 'Ansible ne peut pas ouvrir le coffre : phrase de passe absente ou différente. Regarde vault_password_file dans ansible.cfg.'],
  [/input is not vault encrypted data/, () => 'ce fichier n\'est pas chiffré.'], [/already encrypted/, () => 'ce fichier est déjà chiffré.'],
  [/CONFLICT \(content\)/, () => 'les deux branches ont changé les mêmes lignes. Ouvre le fichier, garde la bonne version, retire les marqueurs, puis git add et git commit.'],
  [/not a git repository/, () => 'ce dossier n\'est pas suivi par Git. « git init » commence le suivi ; vérifie d\'abord où tu es avec pwd.'],
  [/You are not allowed to push code to protected branches/, () => 'main est protégée : personne n\'y envoie directement. Passe par une branche et une requête de fusion. Ton commit est déjà sur main ? Garde-le avec git switch -c ma-branche. Plus tard, sur main, git reset --hard origin/main remettra ta copie comme sur la forge.'],
  [/has no upstream branch/, () => 'Git ne sait pas où envoyer cette branche. La première fois : git push -u origin nom-de-la-branche.'],
  [/would be overwritten by (checkout|merge|revert)|cannot revert|local changes would be overwritten/, () => 'tu as des modifications non enregistrées. Fais d\'abord un commit, ou annule-les avec git restore.'],
  [/fetch first|non-fast-forward/, () => 'la forge contient des commits que tu n\'as pas. Récupère-les avant d\'envoyer les tiens.'],
  [/Not possible to fast-forward/, () => 'ta branche et celle de la forge ont avancé chacune de leur côté. Si tu as fait un commit sur main par erreur : git switch -c ma-branche le garde, puis, de retour sur main, git reset --hard origin/main.'],
  [/no changes added to commit/, () => 'tes modifications ne sont pas choisies. Il manque git add.'],
  [/pathspec '([^']*)' did not match/, m => `Git ne voit aucun fichier nommé « ${m[1]} » ici.`],
  [/ambiguous argument|bad revision|invalid reference/, () => 'ce nom de commit ou de branche n\'existe pas. git log --oneline donne les bons numéros.'],
  [/: command not found/, () => 'ce mot n\'est pas une commande. Vérifie la frappe, ou tape help.'],
  [/No such file or directory/, () => 'ce chemin n\'existe pas. Vérifie avec ls.'],
];
const aide = (line, out, S) => { if (!out || (S.last === 0 && /^\s*git\b/.test(line)) || /^\s*(cat|less|grep|help|git (show|diff|log)|ansible-doc)\b/.test(line)) return null; for (const [re, f] of AIDES) { const m = re.exec(out); if (m) return '(aide) ' + f(m); } return null; };
function exec(S, line) { const asked = !!S.pend, r = exec0(S, line) || {}; if (r.ask || !r.out) return r; const a = aide(asked ? '' : String(line), r.out, S); return a ? Object.assign({}, r, { out: r.out + '\n' + a }) : r; }

// ===================================================================== complétion, coloration, adaptateur
const SUBS = { git: ['add', 'branch', 'commit', 'config', 'diff', 'fetch', 'init', 'log', 'merge', 'pull', 'push', 'remote', 'restore', 'revert', 'rm', 'show', 'status', 'switch'], glab: ['issue', 'mr'], 'ansible-vault': ['decrypt', 'encrypt', 'rekey', 'view'], 'ansible-config': ['dump', 'view'] };
const SUB2 = { 'glab mr': ['approve', 'create', 'diff', 'list', 'merge', 'note', 'update', 'view'], 'glab issue': ['list', 'note', 'view'] };
const FLAGS = { 'ansible-playbook': ['--check', '--diff', '--limit', '--syntax-check', '--list-hosts', '--list-tasks', '--ask-vault-pass', '--extra-vars'], ansible: ['--module-name', '--args', '--become', '--limit', '--list-hosts', '--check', '--diff'], 'ansible-inventory': ['--graph', '--list', '--host', '--vars'], git: ['--staged', '--oneline', '--graph', '--stat'] };
function complete(S, line) {
  const m = /^(.*?)(\S*)$/.exec(line), head = m[1], last = m[2], words = head.trim() ? head.trim().split(/\s+/) : [], L = S.L;
  const fin = (cands, space) => { const hits = [...new Set(cands)].filter(x => x.startsWith(last)); if (!hits.length) return null; if (hits.length === 1) return head + hits[0] + (space && !hits[0].endsWith('/') ? ' ' : ''); let pre = hits[0]; for (const h of hits) while (!h.startsWith(pre)) pre = pre.slice(0, -1); return pre.length > last.length ? head + pre : null; };
  const files = dirs => { const d = last.includes('/') ? last.slice(0, last.lastIndexOf('/') + 1) : '', base = P.join(S.cwd, d.replace(/^~/, HOME) || '.'); return FS.ls(L.fs, base).filter(x => x[0] !== '.' || last.slice(d.length).startsWith('.')).filter(x => !dirs || FS.isDir(L.fs, base + '/' + x)).map(x => d + x + (FS.isDir(L.fs, base + '/' + x) ? '/' : '')); };
  if (!words.length) return fin(Object.keys(CMDS).concat(['nano']), true);
  if (words.length === 1 && SUBS[words[0]] && last[0] !== '-') return fin(SUBS[words[0]], true);
  if (words.length === 2 && SUB2[words.join(' ')]) return fin(SUB2[words.join(' ')], true);
  if (last[0] === '-' && FLAGS[words[0]]) return fin(FLAGS[words[0]], true);
  if (words[0] === 'git' && L.git && /^(switch|merge|branch|log|push|checkout)$/.test(words[1] || '')) return fin(Object.keys(L.git.refs).concat(Object.keys(L.git.rt), ['origin']), true);
  if ((words[0] === 'ansible' && words.length === 1) || /^(-l|--limit)$/.test(words[words.length - 1])) { const x = CD.api.inv(L); if (x) return fin(Object.keys(x.inv.groups).concat(Object.keys(x.inv.hosts)), true); }
  return fin(files(words[0] === 'cd'), false);
}
const classify = t => {
  if (/^\(aide\)/.test(t)) return 'bta-aide';
  if (/^\(forge\)/.test(t)) return 'bta-forge';
  if (/^(fatal: |error: |\[ERROR\]|bash: |cat: |ls: |cp: |mv: |rm: |mkdir: |grep: |sed: |curl: \(|ssh: |hint: |remote: GitLab: | ! \[(rejected|remote rejected)\]|ERROR: |CONFLICT |Automatic merge failed|Sorry, )/.test(t)) return 'err';
  if (/^failed: \[|^\S+ \| (FAILED!?|UNREACHABLE!)|^\S+\s+: ok=.*(unreachable|failed)=[1-9]|^NO MORE HOSTS/.test(t)) return 'err';
  if (/^\[WARNING\]|^WARNING /.test(t)) return 'bta-warn';
  if (/^(changed: \[|\S+ \| CHANGED)/.test(t)) return 'chg';
  if (/^(ok: \[|\S+ \| SUCCESS|✓|Encryption successful|Decryption successful)/.test(t)) return 'okk';
  if (/^(skipping: |included: )/.test(t)) return 'bta-skip';
  if (/^(PLAY|TASK|RUNNING HANDLER) \[|^PLAY RECAP/.test(t)) return 'pb';
  if (/^\S+\s+: ok=\d+/.test(t)) return 'bta-recap';
  if (/^(diff --git|index [0-9a-f]+\.\.|--- |\+\+\+ )/.test(t)) return 'bta-dh';
  if (/^@@ /.test(t)) return 'bta-hunk';
  if (/^(<{7}|={7}$|>{7})/.test(t)) return 'bta-conf';
  if (/^\+/.test(t)) return 'dadd';
  if (/^-(?!-|\s)/.test(t)) return 'ddel';
  if (/^\t(new file|modified|deleted|both modified):/.test(t)) return 'chg';
  if (/^commit [0-9a-f]{40}/.test(t)) return 'bta-commit';
  return null;
};
function tabInfo(L, name) { const Tm = (L.term && L.term[name]) || { cwd: L.cwd0 || REPO }; const g = L.git; if (!g) return { ok: true, label: tilde(Tm.cwd) }; const st = G0.status(L), n = st.staged.length + st.unstaged.length + st.untracked.length + st.conf.length; return { ok: !st.conf.length, label: `${tilde(Tm.cwd)} · ${g.detached ? 'HEAD détachée' : g.branch}${n ? ' *' : ''}` }; }

// ---- schéma : le poste, la forge, les serveurs et ce qu'on sait d'eux
const SOCLE = (L, h) => CD.api.up(L, h, 'chrony') && CD.api.up(L, h, 'fail2ban');
function drawTopo(svg, lab, L, sel, RT, esc) {
  const hs = Object.keys(CD.HOSTS).filter(h => h !== 'info-gymnase' || L.H[h].up), n = hs.length, hh = Math.min(50, 284 / n - 6), y0 = (300 - n * (hh + 6) + 6) / 2, inv = CD.api.inv(L), known = h => !!(inv && inv.inv.hosts[h]);
  const pip = (x, y, on, txt) => `<g class="bta-pip${on ? ' on' : ''}"><circle cx="${x}" cy="${y}" r="5"/><text x="${x + 10}" y="${y + 4}">${txt}</text></g>`;
  const last = L.ev.filter(e => e.n === 'playbook' && !e.check).pop();
  svg.innerHTML = `<g class="bta-tn${sel === 'poste-adm' ? ' here' : ''}" data-r="poste-adm" tabindex="0" role="button" aria-label="Ouvrir le terminal de poste-adm"><rect class="bta-tbox" x="24" y="150" width="190" height="92" rx="14"/><rect class="bta-scr" x="42" y="168" width="34" height="24" rx="4"/><path class="bta-pr" d="m49 175 5 5-5 5M57 186h9"/><text class="bta-tnm" x="88" y="186">poste-adm</text><text class="bta-tsub" x="42" y="218">Ansible et Git</text></g>
    <g class="bta-tn${L.git ? '' : ' idle'}"><rect class="bta-tbox" x="24" y="24" width="190" height="70" rx="14"/><text class="bta-tnm" x="42" y="54">GitLab</text><text class="bta-tsub" x="42" y="76">${L.gl.refs.main ? 'dépôt infra/accueil' : 'pas encore de dépôt'}</text></g>
    <path class="bta-tl${L.git && L.git.remote ? ' on' : ''}" d="M119 94v56"/>` + hs.map((h, i) => { const y = y0 + i * (hh + 6), k = known(h), bad = last && last.stats[h] && (last.stats[h].failed || last.stats[h].unreachable), pg = CD.api.page(L, h); return `<path class="bta-tl${k ? ' on' : ''}" d="M214 196C300 196 300 ${y + hh / 2} 372 ${y + hh / 2}"/><g class="bta-tn${k ? '' : ' idle'}${bad ? ' down' : ''}"><rect class="bta-tbox" x="372" y="${y}" width="364" height="${hh}" rx="11"/><text class="bta-tnm sm" x="388" y="${y + hh / 2 - 2}">${esc(h)}</text><text class="bta-tsub" x="388" y="${y + hh / 2 + 15}">${esc(CD.HOSTS[h].ip)}</text>${pip(560, y + hh / 2, SOCLE(L, h), 'socle')}${pip(642, y + hh / 2, !!pg, 'page')}</g>`; }).join('');
}
const legend = '<span class="bta-lg on">fait</span><span class="bta-lg">pas fait</span><span class="bta-lg ko">échec au dernier passage</span><span class="bta-lg idle">absent de l\'inventaire</span>';
G.ENGINE = CD.engine = {
  createLab: spec => { const L = CD.createLab(spec); L.cwd0 = spec.cwd || REPO; return L; }, api: CD.api,
  session, prompt, exec, complete, help: () => '', classify, tabInfo, writeText, noHelpKey: true, drawTopo, legend,
  consoles: L => (CD.consoles ? CD.consoles(L) : []), snapshot: L => CD.snapshot(L),
  restore: (spec, snap) => { const L = CD.restore(spec, snap); L.cwd0 = L.cwd0 || spec.cwd || REPO; return L; },
};
CD.E = { CMDS, opts, abs, rd, tilde, writable, SUBS };
})(typeof window !== 'undefined' ? window : globalThis);


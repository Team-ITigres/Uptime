/* Uptime · Ansible et CI/CD — interpréteur du terminal adm-ql01 (poste d'administration Debian 13, utilisateur quentin).
   bash (guillemets, variables, pipes, redirections, heredocs, && || ;), utilitaires de fichiers, ssh et curl vers les
   serveurs, git (dépôt ~/infra-serveurs, remote GitLab), ansible, ansible-playbook, ansible-inventory, ansible-vault,
   ansible-lint, ansible-galaxy, ansible-config, yamllint, gitleaks, actionlint et glab (GitLab CLI).
   Tout passe par le modèle G.CICD (sim.js, sim-ci.js) : la console GitLab lit le même état L.
   Adaptateur G.ENGINE (contrat STANDARD §1.5 B). */
(function (G) {
'use strict';
const CD = G.CICD; const { FS, P, HOME, REPO } = CD; const { clone, pad, lpad, isObj, hash } = CD.util;
const G0 = CD.git; const T = CD.time;
const CMDS = {};
const SH = '/usr/bin/bash';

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
function varVal(S, v) { if (v === '?') return String(S.last || 0); if (v === 'HOME') return HOME; if (v === 'USER') return 'quentin'; if (v === 'PWD') return S.cwd; if (S.vars[v] != null) return S.vars[v]; return ''; }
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
function prompt(S) { if (S.pend) return S.pend.prompt; return `quentin@adm-ql01:${tilde(S.cwd)}$ `; }
function exec(S, line) {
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
CMDS.whoami = c => { c.out('quentin\n'); return 0; };
CMDS.hostname = (c, a) => { c.out((a[0] === '-f' ? 'adm-ql01.aurora.local' : 'adm-ql01') + '\n'); return 0; };
CMDS.id = c => { c.out('uid=1000(quentin) gid=1000(quentin) groups=1000(quentin),27(sudo),100(users)\n'); return 0; };
CMDS.date = c => { const d = new Date((T.now(c.L) + 3600) * 1000); c.out(`${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${lpad(d.getUTCDate(), 2)} ${d.toISOString().slice(11, 19)} CET ${d.getUTCFullYear()}\n`); return 0; };
CMDS.true = () => 0; CMDS.false = () => 1;
CMDS.echo = (c, a) => { let nl = true; if (a[0] === '-n') { nl = false; a = a.slice(1); } if (a[0] === '-e') a = a.slice(1); c.out(a.join(' ').replace(/\\n/g, '\n') + (nl ? '\n' : '')); return 0; };
CMDS.printf = (c, a) => { let f = a[0] || ''; let k = 1; f = f.replace(/%s/g, () => a[k++] || '').replace(/\\n/g, '\n').replace(/\\t/g, '\t'); c.out(f); return 0; };
CMDS.export = (c, a) => { for (const x of a) { const m = /^([A-Za-z_]\w*)=(.*)$/.exec(x); if (m) c.S.vars[m[1]] = m[2]; } return 0; };
CMDS.unset = (c, a) => { a.forEach(x => delete c.S.vars[x]); return 0; };
CMDS.env = c => { const v = Object.assign({ HOME, USER: 'quentin', SHELL: '/bin/bash', EDITOR: 'nano', PATH: HOME + '/.local/bin:/usr/local/bin:/usr/bin:/bin', LANG: 'fr_FR.UTF-8' }, c.S.vars); c.out(Object.keys(v).sort().map(k => `${k}=${v[k]}`).join('\n') + '\n'); return 0; };
CMDS.history = c => { c.out(c.S.T.hist.map((h, i) => `${lpad(i + 1, 5)}  ${h}`).join('\n') + '\n'); return 0; };
const WHICH = { ansible: '/home/quentin/.local/bin/ansible', 'ansible-playbook': '/home/quentin/.local/bin/ansible-playbook', 'ansible-lint': '/home/quentin/.local/bin/ansible-lint', 'ansible-vault': '/home/quentin/.local/bin/ansible-vault', 'ansible-galaxy': '/home/quentin/.local/bin/ansible-galaxy', 'ansible-inventory': '/home/quentin/.local/bin/ansible-inventory', 'ansible-config': '/home/quentin/.local/bin/ansible-config', yamllint: '/home/quentin/.local/bin/yamllint', git: '/usr/bin/git', glab: '/usr/bin/glab', gitleaks: '/usr/local/bin/gitleaks', actionlint: '/usr/local/bin/actionlint', nano: '/usr/bin/nano', ssh: '/usr/bin/ssh', curl: '/usr/bin/curl', python3: '/usr/bin/python3' };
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
    if (long) { if (b.head !== undefined && blocks.length && b.items.length && b.items[0][1].t !== 'f' || b.head) out.push(`total ${b.items.length * 4}`); for (const [nm, n] of b.items) { const sz = n.t === 'd' ? 4096 : (n.c || '').length; out.push(`${modeStr(n)} ${n.t === 'd' ? 2 : 1} quentin quentin ${lpad(sz, 5)} ${lsDate(c.L)} ${nm}`); } }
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
CMDS.grep = (c, a) => {
  const o = opts(a, '-e'); let pat = o.e != null ? o.e : o._.shift(); if (pat == null) { c.err('Usage: grep [OPTION]... PATTERNS [FILE]...\nTry \'grep --help\' for more information.\n'); return 2; }
  let re; try { re = new RegExp(o.F ? pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : (o.E ? pat : pat.replace(/\\\|/g, '|').replace(/\\\(/g, '(').replace(/\\\)/g, ')')), o.i ? 'i' : ''); } catch (e) { c.err(`grep: Unmatched ( or \\(\n`); return 2; }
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
  const apply = s => { if (m) { let re; try { re = new RegExp(m[2].replace(/\\\(/g, '(').replace(/\\\)/g, ')'), (m[4].includes('g') ? 'g' : '') + (m[4].includes('I') ? 'i' : '')); } catch (e) { throw new ShErr('sed: -e expression #1: invalid regex'); } const rep = m[3].replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\(\d)/g, '$$$1').replace(/&/g, '$$&'); return s.split('\n').map(l => l.replace(re, rep)).join('\n'); } if (dm) { const re = new RegExp(dm[1]); return s.split('\n').filter(l => !re.test(l)).join('\n'); } const ls = s.replace(/\n$/, '').split('\n'); const from = Number(pm[1]), to = pm[2] === '$' ? ls.length : Number(pm[2] || pm[1]); return ls.slice(from - 1, to).join('\n') + '\n'; };
  if (!files.length) { c.out(apply(c.stdin || '')); return 0; }
  for (const f of files) { const p = abs(c, f); const s = FS.read(c.L.fs, p); if (s == null) { c.err(`sed: can't read ${f}: No such file or directory\n`); return 2; } const r = apply(s); if (inplace) { FS.write(c.L.fs, p, r); touched(c.S, p); } else c.out(pm ? r : r); }
  return 0;
};
CMDS.sort = (c, a) => { const s = (c.stdin || '').replace(/\n$/, '').split('\n').sort(); c.out((a.includes('-r') ? s.reverse() : s).join('\n') + '\n'); return 0; };
CMDS.uniq = c => { const s = (c.stdin || '').replace(/\n$/, '').split('\n').filter((x, i, arr) => x !== arr[i - 1]); c.out(s.join('\n') + '\n'); return 0; };
CMDS.diff = (c, a) => { const o = opts(a); const [x, y] = o._; const A = rd(c, x), B = rd(c, y); if (A == null || B == null) { c.err(`diff: ${A == null ? x : y}: No such file or directory\n`); return 2; } if (A === B) return 0; c.out(`--- ${x}\n+++ ${y}\n${CD.udiff(A, B)}\n`); return 1; };
CMDS.sha256sum = (c, a) => { for (const f of fileOrStdin(c, a, 'sha256sum')) c.out(`${hash(f.s, 64)}  ${f.name}\n`); return 0; };
CMDS.man = (c, a) => { c.out(`(simulation) pas de pages de manuel ici : essaie « ${a[0] || 'commande'} --help ».\n`); return 0; };
CMDS.sudo = (c, a) => { if (!a.length) { c.err('usage: sudo -h | -K | -k | -V\n'); return 1; } c.err(`(simulation) adm-ql01 est un poste d'administration : on n'y installe rien à la main. Les serveurs se configurent avec Ansible (become: true).\n`); return 1; };
CMDS.vi = CMDS.vim = CMDS.emacs = (c, a) => { c.err(`bash: ${'vim'}: command not found\n(simulation) l'éditeur disponible est nano : « nano ${a[0] || 'fichier'} ».\n`); return 127; };
CMDS.nano = (c, a) => { c.err(`(simulation) lance nano directement à l'invite : « nano ${a[0] || 'fichier'} ».\n`); return 1; };

// ===================================================================== ssh et curl depuis le poste d'administration
CMDS.ssh = (c, a) => {
  const o = opts(a, '-l -i -p -o'); const dest = o._[0]; if (!dest) { c.err('usage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] [-B bind_interface] [-b bind_address]\n           [-c cipher_spec] [-D [bind_address:]port] [-E log_file] destination [command [argument ...]]\n'); return 255; }
  let user = o.l || null, host = dest; if (dest.includes('@')) [user, host] = dest.split('@');
  const hk = CD.hostByAddr(host); if (!hk) { c.err(`ssh: Could not resolve hostname ${host}: Name or service not known\n`); return 255; }
  const d = CD.HOSTS[hk]; const cfgUser = /\.aurora\.local$/i.test(host) || /^10\.(10|20)\./.test(host) ? 'ansible' : 'quentin';
  user = user || cfgUser;
  if (d.os === 'windows') { c.err(`ssh: connect to host ${host} port 22: Connection refused\n`); return 255; }
  if (!c.L.H[hk].up) { c.err(`ssh: connect to host ${host} port 22: Connection timed out\n`); return 255; }
  if (user !== 'ansible') { c.err(`${user}@${host}: Permission denied (publickey).\n`); return 255; }
  const cmd = o._.slice(1).join(' '); if (!cmd) { c.err(`(simulation) pas de session interactive : passe la commande en argument, par exemple ssh ${host} 'systemctl is-active nginx'.\n`); return 1; }
  const r = CD.hostCmd(c.L, hk, cmd, false); if (r.stdout) c.out(r.stdout + '\n'); if (r.stderr) c.err(r.stderr + '\n'); c.L.ev.push({ n: 'ssh', host: hk, cmd }); return r.rc;
};
CMDS.curl = (c, a) => {
  const o = opts(a, '-H -o -w -X --header --output --write-out'); const url = o._.find(x => /^https?:\/\//.test(x)) || o._[0];
  if (!url) { c.err("curl: try 'curl --help' or 'curl --manual' for more information\n"); return 2; }
  const m = /^(https?):\/\/([^/:]+)(?::(\d+))?(\/[^?#]*)?/.exec(url); if (!m) { c.err('curl: (3) URL rejected: Malformed input to a URL function\n'); return 3; }
  const hdrs = [].concat(o.H || [], o.header || []); const hh = hdrs.find(h => /^host:/i.test(h)); const hostHeader = hh ? hh.split(':')[1].trim() : m[2];
  if (/gitlab\.aurora\.local/.test(m[2])) { c.out('{"version":"' + CD.GL_VER + '","revision":"3e1f0a2b9c4","kas":{"enabled":true},"enterprise":false}\n'); return 0; }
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

// ===================================================================== git
const GITDIR = L => L.git;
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
  const m = /^(.*?)(~(\d*)|\^+)$/.exec(r); if (m) { let s = resolveRef(L, m[1]); const n = m[2][0] === '~' ? Number(m[3] || 1) : m[2].length; for (let k = 0; k < n && s; k++) s = (g.objs[s] || { parents: [] }).parents[0]; return s || null; }
  if (g.refs[r]) return g.refs[r]; if (g.rt[r]) return g.rt[r]; if (g.rt['origin/' + r] && r.startsWith('origin/')) return g.rt[r];
  if (/^[0-9a-f]{4,40}$/.test(r)) { const hits = Object.keys(g.objs).filter(s => s.startsWith(r)); if (hits.length === 1) return hits[0]; }
  return null;
}
function checkoutTree(c, fromSha, toSha) {
  const L = c.L; const A = G0.tree(L, fromSha), B = G0.tree(L, toSha); const W = CD.worktree(L); const I = L.git.index;
  const clash = Object.keys(B).concat(Object.keys(A)).filter((f, i, arr) => arr.indexOf(f) === i && A[f] !== B[f] && ((W[f] !== undefined && W[f] !== A[f]) || I[f] !== A[f]));
  if (clash.length) return clash;
  for (const f of Object.keys(A)) if (!(f in B)) FS.rm(L.fs, REPO + '/' + f);
  for (const f of Object.keys(B)) if (A[f] !== B[f]) FS.write(L.fs, REPO + '/' + f, B[f]);
  const nI = Object.assign({}, I); for (const f of Object.keys(A)) if (!(f in B)) delete nI[f]; for (const f of Object.keys(B)) if (A[f] !== B[f]) nI[f] = B[f]; L.git.index = nI;
  // nettoyage des répertoires vides
  for (const k of FS.walk(L.fs, REPO).sort((x, y) => y.length - x.length)) if (L.fs[k].t === 'd' && !/\/\.git(\/|$)/.test(k) && !FS.ls(L.fs, k).length && !FS.walk(L.fs, k).length) delete L.fs[k];
  return null;
}
const GIT = {};
CMDS.git = (c, a) => {
  if (!a.length || a[0] === '--help') { c.out('usage: git [-v | --version] [-h | --help] [-C <path>] [-c <name>=<value>]\n           <command> [<args>]\n\nThese are common Git commands used in various situations:\n\nstart a working area\n   clone     Clone a repository into a new directory\n   init      Create an empty Git repository or reinitialize an existing one\n\nwork on the current change\n   add       Add file contents to the index\n   mv        Move or rename a file, a directory, or a symlink\n   restore   Restore working tree files\n   rm        Remove files from the working tree and from the index\n\nexamine the history and state\n   diff      Show changes between commits, commit and working tree, etc\n   log       Show commit logs\n   show      Show various types of objects\n   status    Show the working tree status\n\ngrow, mark and tweak your common history\n   branch    List, create, or delete branches\n   commit    Record changes to the repository\n   merge     Join two or more development histories together\n   revert    Revert some existing commits\n   switch    Switch branches\n\ncollaborate\n   fetch     Download objects and refs from another repository\n   pull      Fetch from and integrate with another repository or a local branch\n   push      Update remote refs along with associated objects\n'); return a.length ? 0 : 1; }
  if (a[0] === '--version' || a[0] === '-v') { c.out('git version 2.47.3\n'); return 0; }
  if (a[0] === '-C') { const d = abs(c, a[1]); const c2 = Object.assign({}, c, { cwd: d }); return CMDS.git(c2, a.slice(2)); }
  const sub = a[0];
  if (sub === 'config') return GIT.config(c, a.slice(1));
  if (sub === 'clone') { c.err(`fatal: destination path 'infra-serveurs' already exists and is not an empty directory.\n`); return 128; }
  if (!inRepo(c)) { c.err('fatal: not a git repository (or any of the parent directories): .git\n'); return 128; }
  if (sub === 'init') { c.out(`Reinitialized existing Git repository in ${REPO}/.git/\n`); return 0; }
  const fn = GIT[sub === 'checkout' ? 'checkout' : sub]; if (!fn) { c.err(`git: '${sub}' is not a git command. See 'git --help'.\n`); return 1; }
  return fn(c, a.slice(1));
};
GIT.config = (c, a) => { const gc = FS.read(c.L.fs, HOME + '/.gitconfig') || ''; if (a.includes('--list') || a.includes('-l')) { c.out('user.name=Quentin L.\nuser.email=quentin@aurora-sport.fr\ninit.defaultbranch=main\npull.ff=only\n' + (inRepo(c) ? 'core.repositoryformatversion=0\ncore.bare=false\nremote.origin.url=' + CD.GL_SSH + '\nremote.origin.fetch=+refs/heads/*:refs/remotes/origin/*\nbranch.main.remote=origin\nbranch.main.merge=refs/heads/main\n' : '')); return 0; } const k = a.filter(x => !x.startsWith('-'))[0]; const v = { 'user.name': 'Quentin L.', 'user.email': 'quentin@aurora-sport.fr', 'remote.origin.url': CD.GL_SSH, 'init.defaultbranch': 'main', 'pull.ff': 'only' }[String(k).toLowerCase()]; if (a.filter(x => !x.startsWith('-')).length > 1) return 0; if (v == null) return 1; c.out(v + '\n'); return gc ? 0 : 0; };
GIT.status = (c, a) => {
  const L = c.L; const g = L.git; const st = G0.status(L); const o = opts(a);
  if (o.s || o.short || o.porcelain) { const lines = []; const m = {}; for (const [k, f] of st.staged) m[f] = [k === 'new file' ? 'A' : k === 'deleted' ? 'D' : 'M', ' ']; for (const [k, f] of st.unstaged) m[f] = [(m[f] || [' '])[0], k === 'deleted' ? 'D' : 'M']; for (const f of Object.keys(m).sort()) lines.push(`${m[f][0]}${m[f][1]} ${f}`); for (const f of untrackedShown(L, st.untracked)) lines.push(`?? ${f}`); if (lines.length) c.out(lines.join('\n') + '\n'); return 0; }
  const out = [g.detached ? `HEAD detached at ${G0.short(g.detached).slice(0, 7)}` : `On branch ${g.branch}`];
  const ab = !g.detached && aheadBehind(L, g.branch);
  if (ab) { if (ab.gone) out.push(`Your branch is based on '${ab.up}', but the upstream is gone.`, '  (use "git branch --unset-upstream" to fixup)'); else if (ab.ahead && ab.behind) out.push(`Your branch and '${ab.up}' have diverged,`, `and have ${ab.ahead} and ${ab.behind} different commits each, respectively.`, '  (use "git pull" if you want to integrate the remote branch with yours)'); else if (ab.ahead) out.push(`Your branch is ahead of '${ab.up}' by ${ab.ahead} commit${ab.ahead > 1 ? 's' : ''}.`, '  (use "git push" to publish your local commits)'); else if (ab.behind) out.push(`Your branch is behind '${ab.up}' by ${ab.behind} commit${ab.behind > 1 ? 's' : ''}, and can be fast-forwarded.`, '  (use "git pull" to update your local branch)'); else out.push(`Your branch is up to date with '${ab.up}'.`); }
  const sh = f => fromRepo(c, f);
  if (st.staged.length) { out.push('', 'Changes to be committed:', '  (use "git restore --staged <file>..." to unstage)'); for (const [k, f] of st.staged) out.push(`\t${(k + ':').padEnd(12)}${sh(f)}`); }
  if (st.unstaged.length) { out.push('', 'Changes not staged for commit:', '  (use "git add' + (st.unstaged.some(x => x[0] === 'deleted') ? '/rm' : '') + ' <file>..." to update what will be committed)', '  (use "git restore <file>..." to discard changes in working directory)'); for (const [k, f] of st.unstaged) out.push(`\t${(k + ':').padEnd(12)}${sh(f)}`); }
  const ut = untrackedShown(L, st.untracked);
  if (ut.length) { out.push('', 'Untracked files:', '  (use "git add <file>..." to include in what will be committed)'); for (const f of ut) out.push(`\t${sh(f)}`); }
  out.push('');
  if (!st.staged.length) { if (st.unstaged.length) out.push('no changes added to commit (use "git add" and/or "git commit -a")'); else if (ut.length) out.push('nothing added to commit but untracked files present (use "git add" to track)'); else out.push('nothing to commit, working tree clean'); }
  else out.pop();
  c.out(out.join('\n') + '\n'); return 0;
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
    for (const f of cand) { if (f in W) { if (CD.ignored(L, f) && !(f in I)) { if (f === rel && !o.f) ign.push(fromRepo(c, f)); else if (o.f) I[f] = W[f]; continue; } if (o.u && !(f in I)) continue; I[f] = W[f]; } else delete I[f]; }
  }
  if (ign.length) { c.err(`The following paths are ignored by one of your .gitignore files:\n${ign.join('\n')}\nhint: Use -f if you really want to add them.\nhint: Disable this message with "git config set advice.addIgnoredFile false"\n`); return 1; }
  return 0;
};
GIT.rm = (c, a) => { const o = opts(a); const I = c.L.git.index; for (const p of o._) { const rel = relRepo(c, p); const hits = Object.keys(I).filter(f => f === rel || (o.r && f.startsWith(rel + '/'))); if (!hits.length) { c.err(`fatal: pathspec '${p}' did not match any files\n`); return 128; } for (const f of hits) { delete I[f]; if (!o.cached) FS.rm(c.L.fs, REPO + '/' + f); if (!o.q) c.out(`rm '${f}'\n`); } } return 0; };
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
  const L = c.L; const g = L.git; const msgs = []; let all = false, amend = false;
  for (let k = 0; k < a.length; k++) { const x = a[k]; if (x === '-m' || x === '--message') msgs.push(a[++k]); else if (/^-m./.test(x)) msgs.push(x.slice(2)); else if (x === '-a' || x === '--all') all = true; else if (x === '-am') { all = true; msgs.push(a[++k]); } else if (x === '--amend') amend = true; else if (x === '--no-edit') { /* rien */ } }
  if (all) { const W = CD.worktree(L); for (const f of Object.keys(g.index)) { if (f in W) g.index[f] = W[f]; else delete g.index[f]; } }
  if (!msgs.length && !amend) { c.err('(simulation) pas d\'éditeur de message ici : utilise git commit -m "message".\nAborting commit due to empty commit message.\n'); return 1; }
  const head = G0.head(L); const H = G0.tree(L, head);
  const same = JSON.stringify(Object.keys(H).sort().map(k => [k, H[k]])) === JSON.stringify(Object.keys(g.index).sort().map(k => [k, g.index[k]]));
  if (same && !amend) { const st = G0.status(L); const out = [`On branch ${g.branch}`]; const ab = aheadBehind(L, g.branch); if (ab && !ab.gone) out.push(ab.ahead ? `Your branch is ahead of '${ab.up}' by ${ab.ahead} commit${ab.ahead > 1 ? 's' : ''}.\n  (use "git push" to publish your local commits)` : `Your branch is up to date with '${ab.up}'.`); if (st.unstaged.length) { out.push('', 'Changes not staged for commit:'); st.unstaged.forEach(([k, f]) => out.push(`\t${(k + ':').padEnd(12)}${f}`)); out.push('', 'no changes added to commit (use "git add" and/or "git commit -a")'); } else if (st.untracked.length) { out.push('', 'Untracked files:', '  (use "git add <file>..." to include in what will be committed)'); untrackedShown(L, st.untracked).forEach(f => out.push(`\t${f}`)); out.push('', 'nothing added to commit but untracked files present (use "git add" to track)'); } else out.push('nothing to commit, working tree clean'); c.out(out.join('\n') + '\n'); return 1; }
  const msg = msgs.length ? msgs.join('\n\n') : (g.objs[head] || {}).msg;
  const parents = amend ? (g.objs[head] || { parents: [] }).parents : (head ? [head] : []);
  const base = amend ? G0.tree(L, parents[0]) : H;
  L.clock += 20; const sha = G0.commit(L, msg, 'quentin', Object.assign({}, g.index), parents);
  if (g.detached) g.detached = sha; else g.refs[g.branch] = sha;
  const s = statSummary(base, g.index);
  c.out(`[${g.detached ? 'detached HEAD' : g.branch}${head ? '' : ' (root-commit)'} ${G0.short(sha).slice(0, 7)}] ${msg.split('\n')[0]}\n${s.line}\n${s.modes.length ? s.modes.join('\n') + '\n' : ''}`);
  L.ev.push({ n: 'commit', sha, branch: g.branch, files: s.files }); return 0;
};
GIT.log = (c, a) => {
  const L = c.L; const o = opts(a, '-n'); let n = o.n ? Number(o.n) : null; const nm = a.find(x => /^-\d+$/.test(x)); if (nm) n = Number(nm.slice(1));
  const ref = o._.find(x => !x.startsWith('-')); let shas;
  if (ref && ref.includes('..')) { const [x, y] = ref.split('..'); const X = new Set(G0.log(L, resolveRef(L, x))); shas = G0.log(L, resolveRef(L, y || 'HEAD')).filter(s => !X.has(s)); }
  else { const start = ref ? resolveRef(L, ref) : G0.head(L); if (!start) { c.err(ref ? `fatal: ambiguous argument '${ref}': unknown revision or path not in the working tree.\nUse '--' to separate paths from revisions, like this:\n'git <command> [<revision>...] -- [<file>...]'\n` : `fatal: your current branch '${L.git.branch}' does not have any commits yet\n`); return 128; } shas = G0.log(L, start); if (o.all) { const more = Object.values(L.git.refs).concat(Object.values(L.git.rt)); for (const r of more) for (const s of G0.log(L, r)) if (!shas.includes(s)) shas.push(s); shas.sort((x, y) => L.git.objs[y].ts - L.git.objs[x].ts); } }
  if (n) shas = shas.slice(0, n);
  const deco = s => { const g = L.git; const ds = []; if (G0.head(L) === s) ds.push(g.detached ? 'HEAD' : `HEAD -> ${g.branch}`); for (const [b, v] of Object.entries(g.refs)) if (v === s && !(b === g.branch && !g.detached)) ds.push(b); for (const [b, v] of Object.entries(g.rt)) if (v === s) ds.push(b); return ds.length ? ` (${ds.join(', ')})` : ''; };
  const out = [];
  for (const s of shas) { const ob = L.git.objs[s]; const who = CD.PEOPLE[ob.author] || CD.PEOPLE.quentin;
    if (o.oneline) { out.push(`${o.graph ? (ob.parents.length > 1 ? '*   ' : '* ') : ''}${G0.short(s).slice(0, 7)}${deco(s)} ${ob.msg.split('\n')[0]}`); continue; }
    out.push(`${o.graph ? '* ' : ''}commit ${s}${deco(s)}`); if (ob.parents.length > 1) out.push(`Merge: ${ob.parents.map(p => p.slice(0, 7)).join(' ')}`); out.push(`Author: ${who.full} <${who.email}>`, `Date:   ${T.gitDate(ob.ts)}`, '', ...ob.msg.split('\n').map(l => '    ' + l), ''); }
  c.out(out.join('\n').replace(/\n$/, '') + '\n'); return 0;
};
GIT.diff = (c, a) => {
  const L = c.L; const o = opts(a); const I = L.git.index; const W = CD.worktree(L); const H = G0.tree(L, G0.head(L));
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
  const d = diffFiles(A, B, files); if (d) c.out(d + '\n'); return 0;
};
GIT.show = (c, a) => {
  const L = c.L; const o = opts(a); const ref = o._[0] || 'HEAD';
  if (ref.includes(':')) { const [r, f] = ref.split(':'); const t = G0.tree(L, resolveRef(L, r || 'HEAD')); if (!(f in t)) { c.err(`fatal: path '${f}' does not exist in '${r}'\n`); return 128; } c.out(t[f]); return 0; }
  const s = resolveRef(L, ref); if (!s) { c.err(`fatal: ambiguous argument '${ref}': unknown revision or path not in the working tree.\n`); return 128; }
  const ob = L.git.objs[s]; const who = CD.PEOPLE[ob.author] || CD.PEOPLE.quentin;
  const head = [`commit ${s}`]; if (ob.parents.length > 1) head.push(`Merge: ${ob.parents.map(p => p.slice(0, 7)).join(' ')}`); head.push(`Author: ${who.full} <${who.email}>`, `Date:   ${T.gitDate(ob.ts)}`, '', ...ob.msg.split('\n').map(l => '    ' + l), '');
  const A = G0.tree(L, ob.parents[0]), B = ob.tree; const files = [...new Set([...Object.keys(A), ...Object.keys(B)])].sort();
  if (o.stat) { const st = statSummary(A, B); head.push(...st.files.map(f => ` ${f}`), st.line); c.out(head.join('\n') + '\n'); return 0; }
  c.out(head.join('\n') + (ob.parents.length > 1 ? '' : '\n' + diffFiles(A, B, files)) + '\n'); return 0;
};
GIT.branch = (c, a) => {
  const L = c.L; const g = L.git; const o = opts(a);
  if (o.d || o.D) { const b = o._[0]; if (!g.refs[b]) { c.err(`error: branch '${b}' not found\n`); return 1; } if (b === g.branch) { c.err(`error: cannot delete branch '${b}' used by worktree at '${REPO}'\n`); return 1; } const merged = G0.isAnc(L, g.refs[b], g.refs[g.branch]) || (g.up[b] && g.rt[g.up[b]] && G0.isAnc(L, g.refs[b], g.rt[g.up[b]])); const inMain = Object.values(L.gl.refs).some(r => G0.isAnc(L, g.refs[b], r)); if (!merged && !inMain && !o.D) { c.err(`error: the branch '${b}' is not fully merged\nhint: If you are sure you want to delete it, run 'git branch -D ${b}'\n`); return 1; } c.out(`Deleted branch ${b} (was ${g.refs[b].slice(0, 7)}).\n`); delete g.refs[b]; delete g.up[b]; return 0; }
  if (o._.length && !o.a && !o.r) { const b = o._[0]; if (g.refs[b]) { c.err(`fatal: a branch named '${b}' already exists\n`); return 128; } if (!/^[\w./-]+$/.test(b) || b.endsWith('/') || b.includes('..')) { c.err(`fatal: '${b}' is not a valid branch name\n`); return 128; } g.refs[b] = resolveRef(L, o._[1] || 'HEAD'); return 0; }
  const out = []; if (!o.r) for (const b of Object.keys(g.refs).sort()) out.push(`${b === g.branch && !g.detached ? '* ' : '  '}${b}${o.vv && g.up[b] ? ` ${g.refs[b].slice(0, 7)} [${g.up[b]}] ${(g.objs[g.refs[b]] || {}).msg.split('\n')[0]}` : ''}`);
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
GIT.remote = (c, a) => { if (a[0] === '-v' || !a.length) { c.out(a.length ? `origin\t${CD.GL_SSH} (fetch)\norigin\t${CD.GL_SSH} (push)\n` : 'origin\n'); return 0; } if (a[0] === 'show') { c.out(`* remote origin\n  Fetch URL: ${CD.GL_SSH}\n  Push  URL: ${CD.GL_SSH}\n  HEAD branch: main\n`); return 0; } c.err('(simulation) le remote origin est déjà configuré.\n'); return 1; };
GIT.fetch = (c, a) => {
  const L = c.L; const g = L.git; const out = []; const prune = a.includes('--prune') || a.includes('-p');
  for (const [b, s] of Object.entries(L.gl.refs)) { const k = 'origin/' + b; const old = g.rt[k]; if (old === s) continue; out.push(old ? `   ${old.slice(0, 7)}..${s.slice(0, 7)}  ${pad(b, 10)} -> ${k}` : ` * [new branch]      ${pad(b, 10)} -> ${k}`); g.rt[k] = s; }
  for (const k of Object.keys(g.rt)) { const b = k.slice(7); if (!L.gl.refs[b] && prune) { out.push(` - [deleted]         (none)     -> ${k}`); delete g.rt[k]; } }
  if (out.length) c.err(`From gitlab.aurora.local:infra/serveurs\n${out.join('\n')}\n`); L.ev.push({ n: 'fetch' }); return 0;
};
GIT.pull = (c, a) => {
  const L = c.L; const g = L.git; GIT.fetch(c, ['--prune']); const up = g.up[g.branch]; if (!up) { c.err(`There is no tracking information for the current branch.\nPlease specify which branch you want to merge with.\n\n    git pull <remote> <branch>\n\nIf you wish to set tracking information for this branch you can do so with:\n\n    git branch --set-upstream-to=origin/<branch> ${g.branch}\n\n`); return 1; }
  const rem = g.rt[up]; if (!rem) { c.err(`Your configuration specifies to merge with the ref 'refs/heads/${up.slice(7)}'\nfrom the remote, but no such ref was fetched.\n`); return 1; }
  const loc = g.refs[g.branch]; if (loc === rem || G0.isAnc(L, rem, loc)) { c.out('Already up to date.\n'); return 0; }
  if (!G0.isAnc(L, loc, rem)) { c.err('hint: Diverging branches can\'t be fast-forwarded, you need to either:\nhint:\nhint: \tgit merge --no-ff\nhint:\nhint: or:\nhint:\nhint: \tgit rebase\nhint:\nfatal: Not possible to fast-forward, aborting.\n'); return 128; }
  const cl = checkoutTree(c, loc, rem); if (cl) { c.err(`error: Your local changes to the following files would be overwritten by merge:\n${cl.map(f => '\t' + f).join('\n')}\nPlease commit your changes or stash them before you merge.\nAborting\n`); return 1; }
  const st = statSummary(G0.tree(L, loc), G0.tree(L, rem)); g.refs[g.branch] = rem;
  c.out(`Updating ${loc.slice(0, 7)}..${rem.slice(0, 7)}\nFast-forward\n${st.files.map(f => { const x = lineStat(G0.tree(L, loc)[f], G0.tree(L, rem)[f]); return ` ${pad(f, 40)} | ${lpad(x.ins + x.del, 3)} ${'+'.repeat(Math.min(x.ins, 30))}${'-'.repeat(Math.min(x.del, 30))}`; }).join('\n')}\n${st.line}\n${st.modes.join('\n')}${st.modes.length ? '\n' : ''}`);
  L.ev.push({ n: 'pull', sha: rem }); return 0;
};
GIT.merge = (c, a) => {
  const L = c.L; const g = L.git; const o = opts(a, '-m'); const r = o._[0]; const s = resolveRef(L, r); if (!s) { c.err(`merge: ${r} - not something we can merge\n`); return 1; }
  const loc = G0.head(L); if (G0.isAnc(L, s, loc)) { c.out('Already up to date.\n'); return 0; }
  if (G0.isAnc(L, loc, s) && !o['no-ff']) { const cl = checkoutTree(c, loc, s); if (cl) { c.err(`error: Your local changes to the following files would be overwritten by merge:\n${cl.map(f => '\t' + f).join('\n')}\nAborting\n`); return 1; } g.refs[g.branch] = s; const st = statSummary(G0.tree(L, loc), G0.tree(L, s)); c.out(`Updating ${loc.slice(0, 7)}..${s.slice(0, 7)}\nFast-forward\n${st.line}\n`); return 0; }
  const base = G0.base(L, loc, s); const mg = G0.merge3(L, base, loc, s); if (mg.conf.length) { c.out(mg.conf.map(f => `Auto-merging ${f}\nCONFLICT (content): Merge conflict in ${f}`).join('\n') + '\nAutomatic merge failed; fix conflicts and then commit the result.\n'); return 1; }
  const cl = checkoutTree(c, loc, null); if (cl) return 1; for (const [f, v] of Object.entries(mg.tree)) FS.write(L.fs, REPO + '/' + f, v); g.index = Object.assign({}, mg.tree);
  const sha = G0.commit(L, o.m || `Merge branch '${r}'${g.branch !== 'main' ? ` into ${g.branch}` : ''}`, 'quentin', Object.assign({}, mg.tree), [loc, s]); g.refs[g.branch] = sha;
  c.out(`Merge made by the 'ort' strategy.\n${statSummary(G0.tree(L, loc), mg.tree).line}\n`); return 0;
};
GIT.revert = (c, a) => {
  const L = c.L; const g = L.git; const o = opts(a); const r = o._[0]; const s = resolveRef(L, r); if (!s) { c.err(`fatal: bad revision '${r}'\n`); return 128; }
  const ob = g.objs[s]; if (ob.parents.length > 1 && !o.m) { c.err(`error: commit ${s} is a merge but no -m option was given.\nfatal: revert failed\n`); return 128; }
  const st = G0.status(L); if (st.staged.length || st.unstaged.length) { c.err('error: your local changes would be overwritten by revert.\nhint: commit your changes or stash them to proceed.\nfatal: revert failed\n'); return 128; }
  const parent = ob.parents[(Number(o.m) || 1) - 1]; const head = G0.head(L); const mg = G0.merge3(L, s, head, parent);
  if (mg.conf.length) { c.err(`error: could not revert ${s.slice(0, 7)}... ${ob.msg.split('\n')[0]}\nhint: After resolving the conflicts, mark them with\nhint: "git add/rm <pathspec>", then run\nhint: "git revert --continue".\n`); return 1; }
  const msg = `Revert "${ob.msg.split('\n')[0]}"\n\nThis reverts commit ${s}.`;
  checkoutTree(c, head, null); for (const [f, v] of Object.entries(mg.tree)) FS.write(L.fs, REPO + '/' + f, v); for (const f of Object.keys(G0.tree(L, head))) if (!(f in mg.tree)) FS.rm(L.fs, REPO + '/' + f); g.index = Object.assign({}, mg.tree);
  L.clock += 20; const sha = G0.commit(L, msg, 'quentin', Object.assign({}, mg.tree), [head]); g.refs[g.branch] = sha;
  const sm = statSummary(G0.tree(L, head), mg.tree); c.out(`[${g.branch} ${sha.slice(0, 7)}] ${msg.split('\n')[0]}\n${sm.line}\n`); L.ev.push({ n: 'revert', sha, of: s }); return 0;
};
GIT['rev-parse'] = (c, a) => { const o = opts(a); if (o['show-toplevel']) { c.out(REPO + '\n'); return 0; } if (o['abbrev-ref']) { c.out(c.L.git.branch + '\n'); return 0; } const s = resolveRef(c.L, o._[0] || 'HEAD'); if (!s) { c.err(`fatal: ambiguous argument '${o._[0]}': unknown revision or path not in the working tree.\n`); return 128; } c.out((o.short ? s.slice(0, 7) : s) + '\n'); return 0; };
GIT.stash = c => { c.err('(simulation) git stash n\'est pas disponible ici : committe sur une branche de travail.\n'); return 1; };
GIT.push = (c, a) => {
  const L = c.L; const g = L.git; const o = { po: [], setUp: false, force: false, args: [] };
  for (let k = 0; k < a.length; k++) { const x = a[k]; if (x === '-u' || x === '--set-upstream') o.setUp = true; else if (x === '-o' || x === '--push-option') o.po.push(a[++k]); else if (/^--push-option=/.test(x)) o.po.push(x.split('=').slice(1).join('=')); else if (x === '-f' || x === '--force' || x === '--force-with-lease') o.force = true; else if (x === '--delete' || x === '-d') o.del = true; else o.args.push(x); }
  const rest = remoteName(o.args); if (o.args.length && o.args[0] !== 'origin') { c.err(`fatal: '${o.args[0]}' does not appear to be a git repository\nfatal: Could not read from remote repository.\n\nPlease make sure you have the correct access rights\nand the repository exists.\n`); return 128; }
  let src = rest[0], dst; if (src && src.includes(':')) [src, dst] = src.split(':');
  if (o.del) { const b = src; if (!L.gl.refs[b]) { c.err(`error: unable to delete '${b}': remote ref does not exist\nerror: failed to push some refs to '${CD.GL_SSH.replace('git@', '')}'\n`); return 1; } if (CD.isProt(L, b)) { c.err(`remote: GitLab: You can only delete protected branches using the web interface.\nTo ${CD.GL_SSH.replace('git@', '')}\n ! [remote rejected] ${b} (pre-receive hook declined)\nerror: failed to push some refs to '${CD.GL_SSH.replace('git@', '')}'\n`); return 1; } delete L.gl.refs[b]; delete g.rt['origin/' + b]; c.err(`To ${CD.GL_SSH.replace('git@', '')}\n - [deleted]         ${b}\n`); return 0; }
  if (!src) { if (g.detached) { c.err('fatal: You are not currently on a branch.\n'); return 128; } src = g.branch; if (!g.up[src] && !o.setUp) { c.err(`fatal: The current branch ${src} has no upstream branch.\nTo push the current branch and set the remote as upstream, use\n\n    git push --set-upstream origin ${src}\n\nTo have this happen automatically for branches without a tracking\nupstream, see 'push.autoSetupRemote' in 'git help config'.\n\n`); return 128; } }
  dst = dst || (g.up[src] ? g.up[src].slice(7) : src);
  const sha = resolveRef(L, src); if (!sha) { c.err(`error: src refspec ${src} does not match any\nerror: failed to push some refs to '${CD.GL_SSH.replace('git@', '')}'\n`); return 1; }
  const old = L.gl.refs[dst];
  if (old === sha) { c.err('Everything up-to-date\n'); if (o.setUp) g.up[src] = 'origin/' + dst; return 0; }
  if (old && !G0.isAnc(L, old, sha)) {
    if (!o.force) { c.err(`To ${CD.GL_SSH.replace('git@', '')}\n ! [rejected]        ${src} -> ${dst} (fetch first)\nerror: failed to push some refs to '${CD.GL_SSH.replace('git@', '')}'\nhint: Updates were rejected because the remote contains work that you do not\nhint: have locally. This is usually caused by another repository pushing to\nhint: the same ref. If you want to integrate the remote changes, use\nhint: 'git pull' before pushing again.\nhint: See the 'Note about fast-forwards' in 'git push --help' for details.\n`); return 1; }
    const r = CD.protRule(L, dst); if (r && !r.force) { c.err(`remote: GitLab: You are not allowed to force push code to a protected branch on this project.\nTo ${CD.GL_SSH.replace('git@', '')}\n ! [remote rejected] ${src} -> ${dst} (pre-receive hook declined)\nerror: failed to push some refs to '${CD.GL_SSH.replace('git@', '')}'\n`); return 1; }
  }
  if (!CD.canPush(L, dst, 'quentin')) { c.err(`remote: GitLab: You are not allowed to push code to protected branches on this project.\nTo ${CD.GL_SSH.replace('git@', '')}\n ! [remote rejected] ${src} -> ${dst} (pre-receive hook declined)\nerror: failed to push some refs to '${CD.GL_SSH.replace('git@', '')}'\n`); L.ev.push({ n: 'push-denied', ref: dst }); return 1; }
  const po = {}; for (const x of o.po) { const m = /^([\w.]+?)(?:=(.*))?$/.exec(x); if (m) po[m[1]] = m[2] == null ? true : m[2]; }
  const objs = 3 + Object.keys(G0.tree(L, sha)).length % 7;
  const lines = [`Enumerating objects: ${objs + 4}, done.`, `Counting objects: 100% (${objs + 4}/${objs + 4}), done.`, 'Delta compression using up to 8 threads', `Compressing objects: 100% (${objs}/${objs}), done.`, `Writing objects: 100% (${objs + 1}/${objs + 1}), ${(0.6 + objs * 0.21).toFixed(2)} KiB | ${(0.6 + objs * 0.21).toFixed(2)} MiB/s, done.`, `Total ${objs + 1} (delta ${Math.max(0, objs - 3)}), reused 0 (delta 0), pack-reused 0 (from 0)`];
  const res = CD.glPush(L, dst, sha, 'quentin', { create: !!po['merge_request.create'], target: po['merge_request.target'] || 'main', title: po['merge_request.title'], desc: po['merge_request.description'], noPipe: !!po['ci.skip'] });
  if (po['merge_request.merge_when_pipeline_succeeds'] || po['merge_request.auto_merge']) { if (res.mr) res.mr.autoMerge = true; }
  if (res.mr && po['merge_request.remove_source_branch']) res.mr.removeSource = true;
  lines.push('remote: ');
  if (res.mr) lines.push(`remote: View merge request for ${dst}:`, `remote:   ${CD.GL_URL}/infra/serveurs/-/merge_requests/${res.mr.iid}`);
  else if (dst !== 'main') lines.push(`remote: To create a merge request for ${dst}, visit:`, `remote:   ${CD.GL_URL}/infra/serveurs/-/merge_requests/new?merge_request%5Bsource_branch%5D=${encodeURIComponent(dst)}`);
  if (res.mr || dst !== 'main') lines.push('remote: ');
  lines.push(`To ${CD.GL_SSH.replace('git@', '')}`, old ? `   ${old.slice(0, 7)}..${sha.slice(0, 7)}  ${src} -> ${dst}` : ` * [new branch]      ${src} -> ${dst}`);
  g.rt['origin/' + dst] = sha; if (o.setUp) { g.up[src] = 'origin/' + dst; lines.push(`branch '${src}' set up to track 'origin/${dst}'.`); }
  if (res.mr && res.mr.autoMerge) autoMerge(L, res.mr);
  c.err(lines.join('\n') + '\n'); L.ev.push({ n: 'push', ref: dst, sha, mr: res.mr ? res.mr.iid : null, pipe: res.pipe ? res.pipe.id : null }); return 0;
};
function autoMerge(L, mr) { const p = CD.mrPipe(L, mr); if (p && p.status === 'success' && !CD.mrBlockers(L, mr, 'quentin').length) CD.mrMerge(L, mr.iid, 'quentin'); }

// ===================================================================== Ansible : contexte commun
function ansCtx(c, o, extra) { const env = Object.assign({}, c.S.vars); return CD.mkCtx(Object.assign({ L: c.L, fs: c.L.fs, cwd: c.cwd, env, user: 'quentin', base: REPO }, extra || {}, { check: o.check, diff: o.diff, limit: o.limit, tags: o.tags, skip: o.skip, extra: o.extra, inv: o.inv, vaultFile: o.vaultFile ? abs(c, o.vaultFile) : null, become: o.become, becomeUser: o.becomeUser, syntax: o.syntax, listHosts: o.listHosts, listTasks: o.listTasks })); }
function extraFiles(c, o) { for (const f of (o.extraFile || [])) { const s = rd(c, f); if (s == null) return `[ERROR]: Unable to retrieve file contents\nCould not find or access '${abs(c, f)}' on the Ansible Controller.`; try { Object.assign(o.extra, CD.yaml.parse(s).doc || {}); } catch (e) { return `[ERROR]: Unable to parse ${f}`; } } return null; }
const ANS_VERSION = name => `${name} [core ${CD.ANS_VER}]\n  config file = %CFG%\n  configured module search path = ['/home/quentin/.ansible/plugins/modules', '/usr/share/ansible/plugins/modules']\n  ansible python module location = /home/quentin/.local/lib/python3.13/site-packages/ansible\n  ansible collection location = /home/quentin/.ansible/collections:/usr/share/ansible/collections\n  executable location = /home/quentin/.local/bin/${name}\n  python version = 3.13.5 (main, Jun 25 2025, 18:55:22) [GCC 14.2.0] (/usr/bin/python3)\n  jinja version = 3.1.6\n  pyyaml version = 6.0.2 (with libyaml v0.2.5)\n`;
CMDS.ansible = (c, a) => {
  const o = CD.parseAnsOpts(a);
  if (o.version) { const cfg = CD.loadCfg(c.L.fs, c.cwd, c.S.vars); c.out(ANS_VERSION('ansible').replace('%CFG%', cfg.file || 'None')); return 0; }
  if (o.help || !o.args.length) { c.err('usage: ansible [-h] [--version] [-v] [-b] [--become-method BECOME_METHOD]\n               [--become-user BECOME_USER] [-K | --become-password-file BECOME_PASSWORD_FILE]\n               [-i INVENTORY] [--list-hosts] [-l SUBSET] [-m MODULE_NAME] [-a MODULE_ARGS] ...\n               pattern\nansible: error: the following arguments are required: pattern\n'); return 2; }
  if (o.err) { c.err(o.err.replace(/ansible-playbook/g, 'ansible') + '\n'); return 5; }
  const ef = extraFiles(c, o); if (ef) { c.out(ef + '\n'); return 1; }
  if (o.askBecome) return { ask: 'BECOME password: ', secret: true, cont: () => ({ out: '(simulation) sudo sans mot de passe est configuré pour le compte ansible : -K est inutile ici.', code: 0 }) };
  const run = pws => { const ctx = ansCtx(c, o, { vaultPws: pws }); if (o.listHosts) { const inv = CD.inv.load(ctx, ctx.inv || ctx.cfg.inventory); const hs = CD.inv.match(ctx, inv, o.args[0]); return { out: ctx.out.concat([`  hosts (${hs.length}):`], hs.map(h => '    ' + h)).join('\n'), code: 0 }; } const code = CD.runAdhoc(ctx, o.args[0], o.module || 'ansible.builtin.command', o.margs || ''); return { out: ctx.out.join('\n'), code }; };
  if (o.askVault) return { ask: 'Vault password: ', secret: true, cont: pw => run([pw]) };
  const r = run([]); if (r.out) c.out(r.out.replace(/\n?$/, '\n')); return r.code;
};
CMDS['ansible-playbook'] = (c, a) => {
  const o = CD.parseAnsOpts(a);
  if (o.version) { const cfg = CD.loadCfg(c.L.fs, c.cwd, c.S.vars); c.out(ANS_VERSION('ansible-playbook').replace('%CFG%', cfg.file || 'None')); return 0; }
  if (o.err) { c.err(o.err + '\n'); return 5; }
  if (!o.args.length) { c.err('usage: ansible-playbook [-h] [--version] [-v] [--private-key PRIVATE_KEY_FILE]\n                        [-u REMOTE_USER] [-c CONNECTION] [-T TIMEOUT] ...\n                        playbook [playbook ...]\nansible-playbook: error: the following arguments are required: playbook\n'); return 2; }
  const ef = extraFiles(c, o); if (ef) { c.out(ef + '\n'); return 1; }
  const run = pws => { const outs = []; let code = 0; for (const pb of o.args) { const ctx = ansCtx(c, o, { vaultPws: pws }); const k = CD.runPlaybook(ctx, abs(c, pb)); outs.push(ctx.out.join('\n')); code = Math.max(code, k); if (k && !ctx.stats) break; } return { out: outs.join('\n'), code }; };
  if (o.askVault) return { ask: 'Vault password: ', secret: true, cont: pw => { const r = run([pw]); return { out: r.out, code: r.code }; } };
  const r = run([]); if (r.out) c.out(r.out.replace(/\n?$/, '\n')); return r.code;
};
CMDS['ansible-inventory'] = (c, a) => {
  const o = CD.parseAnsOpts(a.filter(x => !['--graph', '--list', '--vars', '-y', '--yaml'].includes(x)));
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
  if (sub === 'init') { c.out('[defaults]\n# (boolean) By default, Ansible will issue a warning when received from a task action (module or action plugin).\n;action_warnings=True\n\n# (pathspec) Comma-separated list of Ansible inventory sources\n;inventory=/etc/ansible/hosts\n\n# (pathspec) Colon-separated paths in which Ansible will search for Roles.\n;roles_path=/home/quentin/.ansible/roles:/usr/share/ansible/roles:/etc/ansible/roles\n'); return 0; }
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
// ansible-lint
CMDS['ansible-lint'] = (c, a) => {
  if (a.includes('--version')) { c.out(`ansible-lint 26.11.0 using ansible-core:${CD.ANS_VER} ansible-compat:26.11.0 ruamel-yaml:0.18.16 ruamel-yaml-clib:0.2.15\n`); return 0; }
  if (!inRepo(c)) { c.err('WARNING  No ansible-lint configuration file found. Run from the project root.\n'); }
  const o = opts(a, '-p --profile -x --skip-list -c'); const ctx = CD.mkCtx({ L: c.L, fs: c.L.fs, cwd: c.cwd, env: c.S.vars });
  const res = CD.lint.run(ctx, inRepo(c) ? REPO : c.cwd, o._);
  const skip = String(o.x || o['skip-list'] || '').split(',').filter(Boolean); if (skip.length) res.matches = res.matches.filter(m => !skip.some(s => m.rule === s || m.rule.startsWith(s + '[')));
  const rep = CD.lint.report(res); c.out(rep.text.replace(/^\n/, '') + '\n');
  c.L.ev.push({ n: 'lint', count: res.matches.length, rules: res.matches.map(m => m.rule), targets: o._.slice() }); return rep.code;
};
CMDS.yamllint = (c, a) => {
  if (a.includes('--version') || a.includes('-v')) { c.out('yamllint 1.37.1\n'); return 0; }
  const o = opts(a, '-c -f'); const r = CD.yamllint(c.L.fs, inRepo(c) ? REPO : c.cwd, o._.length ? o._ : ['.'], c.cwd);
  if (r.text) c.out(r.text + '\n'); c.L.ev.push({ n: 'yamllint', code: r.code }); return o.s && r.text ? 2 : r.code;
};
CMDS.gitleaks = (c, a) => {
  const sub = a[0]; if (!sub || sub === 'version' || a.includes('--version')) { c.out(sub === 'version' || a.includes('--version') ? '8.28.0\n' : 'Usage:\n  gitleaks [command]\n\nAvailable Commands:\n  dir         scan directories or files for secrets\n  git         scan git repositories for secrets\n  stdin       detect secrets from stdin\n  version     display gitleaks version\n'); return 0; }
  const redact = a.includes('--redact'); const verbose = a.includes('-v') || a.includes('--verbose'); const banner = a.includes('--no-banner') ? '' : '\n    ○\n    │╲\n    │ ○\n    ○ ░\n    ░    gitleaks\n\n';
  let found = []; let bytes = 0;
  if (sub === 'git' || sub === 'detect') {
    const seen = new Set(); let commits = 0;
    for (const s of G0.log(c.L, G0.head(c.L))) { commits++; const fs = {}; for (const [rel, v] of Object.entries(G0.tree(c.L, s))) { FS.write(fs, '/w/' + rel, v); bytes += v.length; } for (const f of CD.gitleaks.scan(fs, '/w')) { const key = f.file + f.secret; if (seen.has(key)) continue; seen.add(key); found.push(Object.assign({ commit: s }, f)); } }
    const rep = CD.gitleaks.report(found, bytes, redact); let text = rep.text;
    if (verbose || true) text = found.map(x => [`Finding:     ${redact ? x.match.replace(x.secret, 'REDACTED') : x.match}`, `Secret:      ${redact ? 'REDACTED' : x.secret}`, `RuleID:      ${x.rule}`, `Entropy:     ${x.ent.toFixed(6)}`, `File:        ${x.file}`, `Line:        ${x.line}`, `Commit:      ${x.commit}`, `Author:      ${(CD.PEOPLE[c.L.git.objs[x.commit].author] || {}).full}`, `Email:       ${(CD.PEOPLE[c.L.git.objs[x.commit].author] || {}).email}`, `Date:        ${new Date((c.L.git.objs[x.commit].ts) * 1000).toISOString().replace(/\.\d+Z$/, 'Z')}`, `Fingerprint: ${x.commit}:${x.file}:${x.rule}:${x.line}`, ''].join('\n')).join('\n') + `\n4:12PM INF ${commits} commits scanned.\n4:12PM INF scanned ~${bytes} bytes (${(bytes / 1000).toFixed(2)} KB) in 112ms\n` + (found.length ? `4:12PM WRN leaks found: ${found.length}` : '4:12PM INF no leaks found');
    c.out(banner + text.replace(/^\n/, '') + '\n'); c.L.ev.push({ n: 'gitleaks', mode: 'git', count: found.length }); return found.length ? 1 : 0;
  }
  if (sub === 'dir') {
    const d = abs(c, a.slice(1).find(x => !x.startsWith('-')) || '.'); found = CD.gitleaks.scan(c.L.fs, d).filter(f => !(d === REPO && CD.ignored(c.L, f.file))); for (const k of FS.walk(c.L.fs, d)) if (c.L.fs[k].t === 'f' && !/\/\.git\//.test(k)) bytes += c.L.fs[k].c.length;
    const rep = CD.gitleaks.report(found, bytes, redact); c.out(banner + rep.text + '\n'); c.L.ev.push({ n: 'gitleaks', mode: 'dir', count: found.length }); return rep.code;
  }
  c.err(`Error: unknown command "${sub}" for "gitleaks"\nRun 'gitleaks --help' for usage.\n`); return 1;
};
// ansible-galaxy
CMDS['ansible-galaxy'] = (c, a) => {
  const L = c.L; const [kind, act, ...rest] = a; const o = opts(rest, '-r -p --role-file --collections-path --init-path');
  const ctx = CD.mkCtx({ L, fs: L.fs, cwd: c.cwd, env: c.S.vars });
  if (!kind || kind === '--help') { c.err('usage: ansible-galaxy [-h] [--version] [-v] TYPE ...\n\nPerform various Role and Collection related operations.\n\npositional arguments:\n  TYPE\n    collection   Manage an Ansible Galaxy collection.\n    role         Manage an Ansible Galaxy role.\n'); return kind ? 0 : 2; }
  if (kind === '--version') { c.out(ANS_VERSION('ansible-galaxy').replace('%CFG%', ctx.cfg.file || 'None')); return 0; }
  if (kind === 'role' && act === 'init') { const path = o._[0]; if (!path) { c.err('usage: ansible-galaxy role init [-h] [-s API_SERVER] [--token API_KEY] [-c] [-v] [-f] [--offline]\n                               [--init-path INIT_PATH] [--role-skeleton ROLE_SKELETON] [--type {container,apb,network,default}]\n                               role_name\nansible-galaxy role init: error: the following arguments are required: role_name\n'); return 2; } const base = o['init-path'] ? abs(c, o['init-path']) : c.cwd; const r = CD.galaxy.roleInit(L.fs, base, path, L); (r.code ? c.err : c.out)(r.text + '\n'); if (!r.code) L.ev.push({ n: 'role-init', path: P.join(base, path) }); return r.code; }
  if (kind === 'role' && act === 'list') { const out = []; for (const d of ctx.cfg.roles) { const rs = FS.isDir(L.fs, d) ? FS.ls(L.fs, d).filter(x => FS.isDir(L.fs, d + '/' + x)) : []; out.push(`# ${d}`); rs.forEach(r => out.push(`- ${r}, (unknown version)`)); } c.out(out.join('\n') + '\n'); return 0; }
  if (kind === 'collection' && act === 'install') {
    let names = []; const rf = o.r || o['role-file'];
    if (rf) { const s = rd(c, rf); if (s == null) { c.err(`[ERROR]: The requirements file '${abs(c, rf)}' does not exist.\n`); return 1; } let d; try { d = CD.yaml.parse(s).doc; } catch (e) { c.err(`[ERROR]: Failed to parse the requirements yml at '${abs(c, rf)}' with the following error:\n${e.message}\n`); return 1; } if (!d || !Array.isArray(d.collections)) { c.err(`[ERROR]: Expecting requirements file to be a dict with the key 'collections' that contains a list of collections to install\n`); return 1; } names = d.collections.map(x => typeof x === 'string' ? [x, null] : [x.name, x.version]); }
    else names = o._.map(x => x.split(':'));
    if (!names.length) { c.err('[ERROR]: You must specify a collection name or a requirements file.\n'); return 1; }
    const r = CD.galaxy.collInstall(L.fs, ctx.cfg, names, { cwd: c.cwd, p: o.p || o['collections-path'], force: o.force || o.f }, L); (r.code ? c.err : c.out)(r.text + '\n'); return r.code;
  }
  if (kind === 'collection' && act === 'list') { c.out(CD.galaxy.collList(L.fs, ctx.cfg) + '\n'); return 0; }
  if (kind === 'collection' && act === 'init') { c.err('(simulation) la création de collection n\'est pas couverte ici : on travaille avec des rôles dans le dépôt.\n'); return 1; }
  c.err(`usage: ansible-galaxy ${kind} [-h] ACTION ...\nansible-galaxy ${kind}: error: argument ACTION: invalid choice: '${act || ''}'\n`); return 2;
};
CMDS['ansible-doc'] = (c, a) => {
  const m = a.filter(x => !x.startsWith('-'))[0]; const mods = Object.keys(CD.mods);
  if (a.includes('-l') || a.includes('--list')) { c.out(mods.sort().map(x => `${pad(x, 40)} ${DOC[x.split('.').pop()] || 'Ansible module'}`).join('\n') + '\n'); return 0; }
  const fq = mods.find(x => x === m) || mods.find(x => x.endsWith('.' + m)); if (!fq) { c.err(`[WARNING]: ${m} was not found\n`); return 1; }
  c.out(`> MODULE ${fq} (${HOME}/.local/lib/python3.13/site-packages/ansible/modules/${fq.split('.').pop()}.py)\n\n  ${DOC[fq.split('.').pop()] || 'Module Ansible.'}\n\n(simulation) documentation complète : https://docs.ansible.com/projects/ansible/latest/collections/${fq.split('.').slice(0, 2).join('/')}/${fq.split('.').pop()}_module.html\n`); return 0;
};
const DOC = { apt: 'Manages apt-packages', template: 'Template a file out to a target host', copy: 'Copy files to remote locations', file: 'Manage files and file properties', service: 'Manage services', systemd_service: 'Manage systemd units', command: 'Execute commands on targets', shell: 'Execute shell commands on targets', uri: 'Interacts with webservices', assert: 'Asserts given expressions are true', lineinfile: 'Manage lines in text files', user: 'Manage user accounts', debug: 'Print statements during execution', ping: 'Try to connect to host, verify a usable python and return pong on success', win_feature: 'Installs and uninstalls Windows Features on Windows Server', win_service: 'Manage and query Windows services', win_file: 'Creates, touches or removes files or directories', postgresql_user: 'Create, alter, or remove a user (role) from a PostgreSQL server instance' };

// ===================================================================== actionlint (workflows GitHub Actions)
const GH_EVENTS = new Set('push pull_request pull_request_target workflow_dispatch schedule release workflow_call merge_group'.split(' '));
const GH_JOB = new Set('name needs runs-on permissions environment concurrency outputs env defaults if steps timeout-minutes strategy continue-on-error container services uses with secrets'.split(' '));
const GH_PERM = new Set('actions attestations checks contents deployments id-token issues discussions packages pages pull-requests repository-projects security-events statuses models'.split(' '));
function actionlint(fs, files) {
  const errs = [];
  for (const f of files) {
    const src = FS.read(fs, f); const rel = P.rel(REPO, f);
    let doc; try { doc = CD.yaml.parse(src).doc; } catch (e) { errs.push(`${rel}:${e.line}:${e.col}: could not parse as YAML: ${e.py || e.message} [syntax-check]`); continue; }
    const kp = (o, k) => CD.kpos(o, k) || (CD.pos(o) || { line: 1 }).line;
    if (!isObj(doc)) { errs.push(`${rel}:1:1: workflow is empty [syntax-check]`); continue; }
    const on = doc.on != null ? doc.on : doc.true;
    if (on == null) errs.push(`${rel}:1:1: "on" section is missing in workflow [syntax-check]`);
    else { const evs = typeof on === 'string' ? [on] : Array.isArray(on) ? on : Object.keys(on); for (const e of evs) if (!GH_EVENTS.has(e)) errs.push(`${rel}:${kp(doc, 'on')}:1: unknown Webhook event "${e}". see https://docs.github.com/en/actions/writing-workflows/choosing-when-your-workflow-runs/events-that-trigger-workflows#webhook-events for list of all Webhook event names [events]`); }
    const checkPerm = (p, where) => { if (p == null) return; if (typeof p === 'string') { if (!/^(read-all|write-all)$/.test(p)) errs.push(`${rel}:${where}: "${p}" is invalid for permission for all the scopes. available values are "read-all" and "write-all" [permissions]`); return; } for (const [k, v] of Object.entries(p)) { if (!GH_PERM.has(k)) errs.push(`${rel}:${kp(p, k)}:7: unknown permission scope "${k}". all available permission scopes are ${[...GH_PERM].map(x => `"${x}"`).join(', ')} [permissions]`); else if (!/^(read|write|none)$/.test(String(v))) errs.push(`${rel}:${kp(p, k)}:7: The value "${v}" is not a valid permission for the scope "${k}". Valid values are "read", "write", and "none" [permissions]`); } };
    checkPerm(doc.permissions, kp(doc, 'permissions') + ':1');
    if (!isObj(doc.jobs)) { errs.push(`${rel}:1:1: "jobs" section is missing in workflow [syntax-check]`); continue; }
    for (const [jn, j] of Object.entries(doc.jobs)) {
      const jl = kp(doc.jobs, jn); if (!isObj(j)) { errs.push(`${rel}:${jl}:3: "jobs" section should be mapping [syntax-check]`); continue; }
      for (const k of Object.keys(j)) if (!GH_JOB.has(k)) errs.push(`${rel}:${kp(j, k)}:5: unexpected key "${k}" for "job" section. expected one of ${[...GH_JOB].sort().map(x => `"${x}"`).join(', ')} [syntax-check]`);
      if (j['runs-on'] == null && j.uses == null) errs.push(`${rel}:${jl}:3: "runs-on" section is missing in job "${jn}" [syntax-check]`);
      for (const n of [].concat(j.needs || [])) if (!doc.jobs[n]) errs.push(`${rel}:${kp(j, 'needs')}:12: job "${n}" needed by job "${jn}" does not exist [job-needs]`);
      checkPerm(j.permissions, kp(j, 'permissions') + ':5');
      if (j.uses == null) { if (!Array.isArray(j.steps)) errs.push(`${rel}:${jl}:3: "steps" section is missing in job "${jn}" [syntax-check]`); else j.steps.forEach(s => { if (!isObj(s)) return; const sl = (CD.pos(s) || { line: jl }).line; if (s.uses == null && s.run == null) errs.push(`${rel}:${sl}:9: step must run script with "run" section or run action with "uses" section [syntax-check]`); if (s.uses != null && s.run != null) errs.push(`${rel}:${sl}:9: this step is for running action since it contains at least one of "uses", "with" keys, but also contains "run" key which is used for running shell command [syntax-check]`); if (s.uses != null && !/^(\.\/|docker:\/\/|[\w.-]+\/[\w./-]+@[\w./-]+$)/.test(String(s.uses))) errs.push(`${rel}:${kp(s, 'uses')}:15: specifying action "${s.uses}" in invalid format because ref is missing. available formats are "{owner}/{repo}@{ref}" or "{owner}/{repo}/{path}@{ref}" [action]`); if (typeof s.run === 'string') for (const m of s.run.matchAll(/\$\{\{\s*([^}]*?)\s*\}\}/g)) if (/^github\.event\.(pull_request\.(title|body|head\.ref)|issue\.(title|body)|comment\.body)/.test(m[1])) errs.push(`${rel}:${kp(s, 'run')}:14: "${m[1]}" is potentially untrusted. avoid using it directly in inline scripts. instead, pass it through an environment variable. see https://docs.github.com/en/actions/security-for-github-actions/security-guides/security-hardening-for-github-actions for more details [expression]`); }); }
    }
  }
  return errs;
}
CD.actionlint = actionlint;
CMDS.actionlint = (c, a) => {
  if (a.includes('-version') || a.includes('--version')) { c.out('1.7.9\ninstalled by downloading from release page\nbuilt with go1.25.4 compiler for linux/amd64\n'); return 0; }
  let files = a.filter(x => !x.startsWith('-')).map(x => abs(c, x));
  if (!files.length) { const d = REPO + '/.github/workflows'; if (!FS.isDir(c.L.fs, d)) { c.err(`no project was found in any parent directories of "${c.cwd}". check workflows directory is put correctly in your Git repository\n`); return 1; } files = FS.ls(c.L.fs, d).filter(x => /\.ya?ml$/.test(x)).map(x => d + '/' + x); }
  for (const f of files) if (!FS.isFile(c.L.fs, f)) { c.err(`could not read "${P.rel(c.cwd, f)}": open ${f}: no such file or directory\n`); return 1; }
  const errs = actionlint(c.L.fs, files); if (errs.length) c.out(errs.join('\n') + '\n'); c.L.ev.push({ n: 'actionlint', count: errs.length, files: files.map(f => P.rel(REPO, f)) }); return errs.length ? 1 : 0;
};

// ===================================================================== glab (GitLab CLI)
const ICON = { success: '✓', failed: '✗', running: '•', pending: '•', manual: '⏵', skipped: '⊘', canceled: '⊘', created: '•', blocked: '⏸', waiting_for_resource: '•' };
const dur = s => `${String(Math.floor(s / 60)).padStart(2, '0')}m ${String(s % 60).padStart(2, '0')}s`;
function glArgs(a, withVal) { return opts(a, withVal); }
const GLAB = {};
CMDS.glab = (c, a) => {
  if (!a.length || a[0] === '--help' || a[0] === 'help') { c.out('GLab is an open source GitLab CLI tool that brings GitLab to your command line.\n\nUSAGE\n  glab <command> <subcommand> [flags]\n\nCORE COMMANDS\n  api:          Make an authenticated request to the GitLab API.\n  auth:         Manage glab\'s authentication state.\n  ci:           Work with GitLab CI/CD pipelines and jobs.\n  mr:           Create, view, and manage merge requests.\n  repo:         Work with GitLab repositories and projects.\n  variable:     Manage variables for a GitLab project or group.\n'); return 0; }
  if (a[0] === '--version' || a[0] === 'version') { c.out('glab 1.79.0 (b4e1c9a2)\n'); return 0; }
  const fn = GLAB[a[0]]; if (!fn) { c.err(`unknown command "${a[0]}" for "glab"\n\nDid you mean this?\n\tci\n\tmr\n\nRun 'glab --help' for usage.\n`); return 1; }
  return fn(c, a.slice(1));
};
GLAB.auth = (c, a) => { if (a[0] === 'status') { c.err(`gitlab.aurora.local\n  ✓ Logged in to gitlab.aurora.local as quentin (${HOME}/.config/glab-cli/config.yml)\n  ✓ Git operations for gitlab.aurora.local configured to use ssh protocol.\n  ✓ API calls for gitlab.aurora.local are made over https protocol.\n  ✓ REST API Endpoint: https://gitlab.aurora.local/api/v4/\n  ✓ GraphQL Endpoint: https://gitlab.aurora.local/api/graphql/\n  ✓ Token: **************************\n`); return 0; } c.err('(simulation) le jeton est déjà configuré : glab auth status.\n'); return 1; };
GLAB.repo = (c, a) => { if (a[0] === 'view') { const L = c.L; c.out(`name:\tinfra/serveurs\ndescription:\tAutomatisation des serveurs d'Aurora (Ansible) et livraison par pipeline\n---\n${CD.BASE_FILES['README.md'] && (G0.tree(L, L.gl.refs.main)['README.md'] || '')}`); return 0; } c.err('(simulation) sous-commande glab repo non couverte ici : glab repo view.\n'); return 1; };
function curBranch(c) { return c.L.git.detached ? null : c.L.git.branch; }
function findPipe(c, o) { const L = c.L; if (o.pipeline || o.p) return L.gl.pipes.find(p => p.id === Number(o.pipeline || o.p)); const br = o.branch || o.b || curBranch(c); const ps = L.gl.pipes.filter(p => p.ref === br); return ps[ps.length - 1] || null; }
function stLabel(s) { return { success: 'success', failed: 'failed', running: 'running', pending: 'pending', manual: 'manual', skipped: 'skipped', canceled: 'canceled', created: 'created', blocked: 'manual' }[s] || s; }
GLAB.ci = (c, a) => {
  const L = c.L; const sub = a[0]; const o = glArgs(a.slice(1), '-b --branch -p --pipeline-id -R --repo');
  if (sub === 'status') { const p = findPipe(c, o); if (!p) { c.err(`No pipelines running or available on branch: ${o.b || o.branch || curBranch(c)}\n`); return 1; } const out = []; if (p.yamlInvalid) out.push(...p.errors.map(e => `(failed) • yaml invalid: ${e}`)); for (const j of p.jobs.filter(x => !x.retried)) out.push(`(${stLabel(j.status)}) • ${dur(j.dur || 0)}\t${pad(j.stage, 8)}\t${j.name}`); out.push('', `${CD.GL_URL}/infra/serveurs/-/pipelines/${p.id}`, `SHA: ${p.sha}`, `Pipeline state: ${p.status === 'blocked' ? 'manual' : p.status}`); c.out(out.join('\n') + '\n'); L.ev.push({ n: 'ci-status', id: p.id }); return 0; }
  if (sub === 'list') { const ps = L.gl.pipes.slice().reverse().filter(p => !(o.status) || p.status === o.status).slice(0, 20); c.out(`Showing ${ps.length} pipelines on infra/serveurs (Page 1)\n\nState\tIID\tRef\tCreated\n${ps.map(p => `(${p.status === 'blocked' ? 'manual' : p.status})\t(#${p.id})\t${p.mr ? 'refs/merge-requests/' + p.mr + '/head' : p.ref}\t(${CD.time.ago(L, p.at).replace('il y a', 'about').replace(' min', ' minutes ago').replace(' h', ' hours ago').replace(' j', ' days ago')})`).join('\n')}\n`); return 0; }
  if (sub === 'view') { c.err('(simulation) glab ci view ouvre une interface plein écran : utilise glab ci status, glab ci trace <tâche> ou la console GitLab.\n'); return 1; }
  if (sub === 'trace') { const p = findPipe(c, o); const id = o._[0]; let jb = null; if (id && /^\d+$/.test(id)) { const x = CD.jobById(L, id); jb = x && x.job; } else if (p) jb = p.jobs.filter(j => !j.retried && (!id || j.name === id)).filter(j => id || j.status === 'failed').slice(-1)[0] || (!id && p.jobs[p.jobs.length - 1]); if (!jb) { c.err(id ? `ERROR: no job found with name or ID "${id}"\n` : 'ERROR: no job found\n'); return 1; } if (!jb.log) { c.out(`Getting job trace...\n(simulation) la tâche ${jb.name} est à l'état « ${jb.status} » : aucun journal.\n`); return 0; } c.out(`Getting job trace...\n${jb.log}\n`); L.ev.push({ n: 'ci-trace', job: jb.id, name: jb.name, status: jb.status }); return jb.status === 'failed' ? 1 : 0; }
  if (sub === 'retry') { const id = o._[0]; let jid = id; if (id && !/^\d+$/.test(id)) { const p = findPipe(c, o); const j = p && p.jobs.filter(x => x.name === id && !x.retried).slice(-1)[0]; jid = j && j.id; } const r = CD.jobRetry(L, jid, 'quentin'); if (r.err) { c.err(`ERROR: ${r.err}\n`); return 1; } c.out(`Retried job (ID: ${r.job.id}), status: ${r.job.status}, ref: ${r.pipe.ref}, weburl: ${CD.GL_URL}/infra/serveurs/-/jobs/${r.job.id}\n`); L.ev.push({ n: 'job-retry', id: r.job.id, name: r.job.name }); return 0; }
  if (sub === 'trigger') { const id = o._[0]; let jid = id; if (id && !/^\d+$/.test(id)) { const p = findPipe(c, o); const j = p && p.jobs.filter(x => x.name === id && !x.retried).slice(-1)[0]; jid = j && j.id; } const r = CD.jobPlay(L, jid, 'quentin'); if (r.err) { c.err(`ERROR: ${r.err}\n`); return 1; } c.out(`Triggered job (ID: ${r.job.id}), status: ${r.job.status}, ref: ${r.pipe.ref}, weburl: ${CD.GL_URL}/infra/serveurs/-/jobs/${r.job.id}\n`); L.ev.push({ n: 'job-play', id: r.job.id, name: r.job.name }); return 0; }
  if (sub === 'run') { const br = o.b || o.branch || curBranch(c); const sha = L.gl.refs[br]; if (!sha) { c.err(`ERROR: POST https://gitlab.aurora.local/api/v4/projects/42/pipeline: 400 {message: {base: [Reference not found]}}\n`); return 1; } const p = CD.createPipeline(L, br, sha, 'web', null, 'quentin'); if (!p) { c.err('ERROR: POST https://gitlab.aurora.local/api/v4/projects/42/pipeline: 400 {message: {base: [Pipeline will not run for the selected trigger. The rules configuration prevented any jobs from being added to the pipeline.]}}\n'); return 1; } c.out(`Created pipeline (id: ${p.id}), status: ${p.status}, ref: ${br}, weburl: ${CD.GL_URL}/infra/serveurs/-/pipelines/${p.id}\n`); return 0; }
  if (sub === 'lint') { const f = o._[0] || '.gitlab-ci.yml'; const s = rd(c, f); if (s == null) { c.err(`ERROR: open ${f}: no such file or directory\n`); return 1; } const r = CD.ci.load(s); c.out(`Validating...\n${r.errors.length ? `.gitlab-ci.yml is invalid\n${r.errors.map((e, i) => `${i + 1} ${e}`).join('\n')}` : '✓ CI/CD YAML is valid!'}\n`); L.ev.push({ n: 'ci-lint', ok: !r.errors.length }); return r.errors.length ? 1 : 0; }
  c.err(`Work with GitLab CI/CD pipelines and jobs.\n\nUSAGE\n  glab ci <command> [command] [--flags]\n\nCOMMANDS\n  lint [--flags]      Checks if your .gitlab-ci.yml file is valid.\n  list [--flags]      Get the list of CI/CD pipelines.\n  retry <job-id> [--flags]  Retry a CI/CD job.\n  run [--flags]       Create or run a new CI/CD pipeline.\n  status [--flags]    View a running CI/CD pipeline on current or other branch supplied.\n  trace [<job-id>] [--flags]  Trace a CI/CD job log in real time.\n  trigger <job-id> [--flags]  Trigger a manual CI/CD job.\n`); return sub ? 1 : 0;
};
function mrLine(L, m) { return `!${m.iid}\tinfra/serveurs!${m.iid}\t${m.title}\t(${m.tgt}) ← (${m.src})`; }
GLAB.mr = (c, a) => {
  const L = c.L; const sub = a[0]; const o = glArgs(a.slice(1), '-s --source-branch -b --target-branch -t --title -d --description -a --assignee --reviewer -l --label');
  const pick = () => { const id = o._[0]; if (id) return L.gl.mrs.find(m => m.iid === Number(String(id).replace('!', ''))) || null; return L.gl.mrs.filter(m => m.src === curBranch(c) && m.state === 'opened').slice(-1)[0] || null; };
  if (sub === 'create') {
    const src = o.s || o['source-branch'] || curBranch(c); const tgt = o.b || o['target-branch'] || 'main';
    if (!L.gl.refs[src]) { c.err(`\nERROR: Source branch '${src}' does not exist on the remote. Push it first: git push -u origin ${src}\n`); return 1; }
    if (L.gl.mrs.some(m => m.src === src && m.tgt === tgt && m.state === 'opened')) { const m = L.gl.mrs.find(x => x.src === src && x.state === 'opened'); c.err(`\nfailed to create merge request. Created recently?\n${CD.GL_URL}/infra/serveurs/-/merge_requests/${m.iid}\n`); return 1; }
    const title = o.t || o.title || (o.f || o.fill ? (L.git.objs[L.gl.refs[src]] || { msg: src }).msg.split('\n')[0] : null); if (!title) { c.err('(simulation) précise un titre : glab mr create --title "..." ou --fill.\n'); return 1; }
    const mr = CD.mrCreate(L, src, tgt, title, o.d || o.description || '', 'quentin');
    if (o['remove-source-branch']) mr.removeSource = true;
    c.out(`\nCreating merge request for ${src} into ${tgt} in infra/serveurs\n\n!${mr.iid} ${title} (${src})\n ${CD.GL_URL}/infra/serveurs/-/merge_requests/${mr.iid}\n\n`); return 0;
  }
  if (sub === 'list') { const ms = L.gl.mrs.filter(m => o.merged ? m.state === 'merged' : o.all || o.A ? true : m.state === 'opened'); if (!ms.length) { c.out('No open merge requests match your search in infra/serveurs.\n'); return 0; } c.out(`Showing ${ms.length} ${o.merged ? 'merged' : 'open'} merge request${ms.length > 1 ? 's' : ''} on infra/serveurs. (Page 1)\n\n${ms.map(m => mrLine(L, m)).join('\n')}\n\n`); return 0; }
  if (sub === 'view') { const m = pick(); if (!m) { c.err('no open merge request available for "' + curBranch(c) + '"\n'); return 1; } const p = CD.mrPipe(L, m); const bl = CD.mrBlockers(L, m, 'quentin'); const who = CD.PEOPLE[m.author] || {}; c.out(`title:\t${m.title}\nstate:\t${m.state === 'opened' ? 'open' : m.state}\nauthor:\t${m.author}\nlabels:\t\nassignees:\t\nreviewers:\t\ncomments:\t${m.notes.filter(n => !n.sys).length}\nnumber:\t${m.iid}\nurl:\t${CD.GL_URL}/infra/serveurs/-/merge_requests/${m.iid}\n--\n${m.desc || ''}\n\nSource : ${m.src} → cible : ${m.tgt} (${who.full || ''})\nPipeline : ${p ? `#${p.id} ${p.status}` : 'aucun'}\nApprobations : ${m.approvals.length}/${L.gl.settings.approvals}${m.approvals.length ? ' (' + m.approvals.join(', ') + ')' : ''}\n${m.state === 'opened' ? (bl.length ? 'Fusion bloquée : ' + bl.join(' ') : 'Prête à fusionner.') : ''}\n`); return 0; }
  if (sub === 'diff') { const m = pick(); if (!m) { c.err('no open merge request available\n'); return 1; } const base = G0.base(L, L.gl.refs[m.tgt], m.sha); const A = G0.tree(L, base), B = G0.tree(L, m.sha); c.out(diffFiles(A, B, [...new Set([...Object.keys(A), ...Object.keys(B)])].sort()) + '\n'); return 0; }
  if (sub === 'approve') { const m = pick(); if (!m) { c.err('no merge request available\n'); return 1; } const r = CD.mrApprove(L, m.iid, 'quentin'); if (r.err) { c.err(`- Approving merge request !${m.iid}\nERROR: POST ${CD.GL_URL}/api/v4/projects/42/merge_requests/${m.iid}/approve: ${r.err}\n`); return 1; } c.out(`- Approving merge request !${m.iid}\n✓ Approved\n`); return 0; }
  if (sub === 'note') { const m = pick(); const msg = o.m || o.message; if (!m || !msg) { c.err('(simulation) glab mr note <id> -m "commentaire"\n'); return 1; } m.notes.push({ who: 'quentin', at: CD.time.now(L), body: msg }); c.out(`${CD.GL_URL}/infra/serveurs/-/merge_requests/${m.iid}#note_${hash(msg, 6)}\n`); return 0; }
  if (sub === 'merge' || sub === 'accept') {
    const m = pick(); if (!m) { c.err('no open merge request available for "' + curBranch(c) + '"\n'); return 1; }
    if (o['remove-source-branch'] || o.d) m.removeSource = true;
    if (o['auto-merge'] || o['when-pipeline-succeeds']) { const p = CD.mrPipe(L, m); if (p && p.status === 'running') { m.autoMerge = true; c.out(`✓ Will auto-merge\n`); return 0; } }
    if (!o.yes && !o.y) { c.err('(simulation) ajoute --yes pour confirmer sans invite interactive.\n'); return 1; }
    const r = CD.mrMerge(L, m.iid, 'quentin'); if (r.err) { c.err(`ERROR: PUT ${CD.GL_URL}/api/v4/projects/42/merge_requests/${m.iid}/merge: 405 {message: 405 Method Not Allowed}\n(motif affiché par GitLab : ${r.err})\n`); L.ev.push({ n: 'mr-merge-denied', iid: m.iid }); return 1; }
    c.out(`✓ Merged!\n${CD.GL_URL}/infra/serveurs/-/merge_requests/${m.iid}\n`); return 0;
  }
  if (sub === 'checkout') { const m = pick(); if (!m) { c.err('no merge request found\n'); return 1; } GIT.fetch(c, []); return switchTo(c, m.src); }
  c.err('Create, view, and manage merge requests.\n\nUSAGE\n  glab mr <command> [command] [--flags]\n\nCOMMANDS\n  approve, checkout, create, diff, list, merge, note, view\n'); return sub ? 1 : 0;
};
GLAB.variable = (c, a) => {
  const L = c.L; const sub = a[0]; const o = glArgs(a.slice(1), '-v --value -s --scope -t --type -d --description');
  if (sub === 'list' || sub === 'ls') { const rows = L.gl.vars.map(v => `${pad(v.key, 28)}\t${v.protected ? 'true ' : 'false'}\t${v.masked ? 'true ' : 'false'}\t${v.scope}\t${v.type === 'file' ? 'file' : 'env_var'}`); c.out(`KEY\tPROTECTED\tMASKED\tEXPANDED\tSCOPE\tTYPE\n${rows.join('\n')}\n`); return 0; }
  if (sub === 'get') { const v = L.gl.vars.find(x => x.key === o._[0]); if (!v) { c.err(`ERROR: GET ${CD.GL_URL}/api/v4/projects/42/variables/${o._[0]}: 404 {message: 404 Variable Not Found}\n`); return 1; } c.out((v.masked ? '[MASKED]' : v.value) + '\n'); return 0; }
  if (sub === 'delete') { const k = L.gl.vars.findIndex(x => x.key === o._[0] && (!(o.s || o.scope) || x.scope === (o.s || o.scope))); if (k < 0) { c.err(`ERROR: 404 Variable Not Found\n`); return 1; } L.gl.vars.splice(k, 1); c.out(`✓ Deleted variable ${o._[0]} with scope ${o.s || o.scope || '*'} for infra/serveurs.\n`); return 0; }
  if (sub === 'set' || sub === 'update') {
    const key = o._[0]; const val = o.v != null ? o.v : o.value != null ? o.value : o._[1]; const scope = o.s || o.scope || '*';
    if (!key || !/^[A-Za-z0-9_]+$/.test(key)) { c.err(`ERROR: invalid key provided.\nA valid key must contain only letters, digits and '_'.\n`); return 1; }
    if (val == null) { c.err('(simulation) précise la valeur : --value "..." (ou glab variable set CLE "valeur").\n'); return 1; }
    const masked = !!(o.m || o.masked); const prot = !!(o.p || o.protected);
    if (masked && (val.length < 8 || /[\s]/.test(val))) { c.err(`ERROR: POST ${CD.GL_URL}/api/v4/projects/42/variables: 400 {value: [is invalid]}\n(GitLab refuse de masquer une valeur de moins de 8 caractères ou contenant des espaces.)\n`); return 1; }
    const ex = L.gl.vars.find(x => x.key === key && x.scope === scope);
    if (sub === 'set' && ex) { c.err(`ERROR: POST ${CD.GL_URL}/api/v4/projects/42/variables: 400 {key: [(${key}) has already been taken]}\n`); return 1; }
    if (sub === 'update' && !ex) { c.err(`ERROR: PUT ${CD.GL_URL}/api/v4/projects/42/variables/${key}: 404 {message: 404 Variable Not Found}\n`); return 1; }
    const v = ex || { key, scope }; Object.assign(v, { value: val, masked, protected: prot, type: (o.t || o.type) === 'file' ? 'file' : 'variable', desc: o.d || o.description || v.desc || '', hidden: false, expand: !o.raw });
    if (!ex) L.gl.vars.push(v);
    c.out(`✓ ${ex ? 'Updated' : 'Created'} variable ${key} for infra/serveurs with scope ${scope}.\n`); L.ev.push({ n: 'var-set', key, protected: prot, masked, scope, type: v.type }); return 0;
  }
  c.err('Manage variables for a GitLab project or group.\n\nUSAGE\n  glab variable <command> [command] [--flags]\n\nCOMMANDS\n  delete, export, get, list, set, update\n'); return sub ? 1 : 0;
};
// glab api : quelques points d'API REST réels utiles à l'administration du projet
GLAB.api = (c, a) => {
  const L = c.L; let method = 'GET'; const f = {}; let path = null;
  for (let k = 0; k < a.length; k++) { const x = a[k]; if (x === '-X' || x === '--method') method = String(a[++k]).toUpperCase(); else if (x === '-f' || x === '-F' || x === '--field' || x === '--raw-field') { const kv = a[++k]; const i = kv.indexOf('='); f[kv.slice(0, i)] = kv.slice(i + 1); if (method === 'GET') method = 'POST'; } else if (!x.startsWith('-')) path = x; }
  if (!path) { c.err('(simulation) glab api <point d\'accès> [-X METHODE] [-f cle=valeur]\n'); return 1; }
  path = path.replace(/^\/?(api\/v4\/)?/, '').replace(':id', '42').replace(':fullpath', 'infra%2Fserveurs').replace('infra%2Fserveurs', '42');
  const ok = o => { c.out(JSON.stringify(o, null, 2) + '\n'); return 0; }; const nf = () => { c.err(`glab: 404 Not Found (HTTP 404)\n{\n  "message": "404 Not Found"\n}\n`); return 1; };
  const tf = v => v === 'true' || v === true;
  let m;
  if (path === 'projects/42' && method === 'GET') return ok({ id: 42, path_with_namespace: 'infra/serveurs', default_branch: 'main', only_allow_merge_if_pipeline_succeeds: L.gl.settings.mustSucceed, only_allow_merge_if_all_discussions_are_resolved: L.gl.settings.resolveThreads, remove_source_branch_after_merge: L.gl.settings.removeSource, merge_method: 'merge' });
  if (path === 'projects/42' && method === 'PUT') { if (f.only_allow_merge_if_pipeline_succeeds != null) L.gl.settings.mustSucceed = tf(f.only_allow_merge_if_pipeline_succeeds); if (f.only_allow_merge_if_all_discussions_are_resolved != null) L.gl.settings.resolveThreads = tf(f.only_allow_merge_if_all_discussions_are_resolved); if (f.remove_source_branch_after_merge != null) L.gl.settings.removeSource = tf(f.remove_source_branch_after_merge); L.ev.push({ n: 'settings', f: clone(f) }); return ok({ id: 42, only_allow_merge_if_pipeline_succeeds: L.gl.settings.mustSucceed, only_allow_merge_if_all_discussions_are_resolved: L.gl.settings.resolveThreads, remove_source_branch_after_merge: L.gl.settings.removeSource }); }
  if (path === 'projects/42/approvals' && method === 'POST') { if (f.approvals_before_merge != null) L.gl.settings.approvals = Number(f.approvals_before_merge); if (f.merge_requests_author_approval != null) L.gl.settings.preventAuthor = !tf(f.merge_requests_author_approval); return ok({ approvals_before_merge: L.gl.settings.approvals, merge_requests_author_approval: !L.gl.settings.preventAuthor }); }
  if (path === 'projects/42/protected_branches' && method === 'GET') return ok(L.gl.protected.map(p => ({ name: p.name, push_access_levels: [{ access_level: p.push === 'none' ? 0 : p.push === 'maintainers' ? 40 : 30, access_level_description: p.push === 'none' ? 'No one' : p.push === 'maintainers' ? 'Maintainers' : 'Developers + Maintainers' }], merge_access_levels: [{ access_level: p.merge === 'maintainers' ? 40 : 30 }], allow_force_push: p.force })));
  if ((m = /^projects\/42\/protected_branches\/([^/]+)$/.exec(path)) && method === 'PATCH') { const p = CD.protRule(L, decodeURIComponent(m[1])); if (!p) return nf(); if (f.allow_force_push != null) p.force = tf(f.allow_force_push); return ok({ name: p.name, allow_force_push: p.force }); }
  if (path === 'projects/42/protected_branches' && method === 'POST') { const name = f.name; const lv = x => x === '0' ? 'none' : x === '40' ? 'maintainers' : 'developers'; const ex = L.gl.protected.find(p => p.name === name); if (ex) { c.err(`glab: 409 Conflict\n{\n  "message": "Protected branch '${name}' already exists"\n}\n`); return 1; } L.gl.protected.push({ name, push: lv(f.push_access_level || '40'), merge: lv(f.merge_access_level || '40'), force: tf(f.allow_force_push) }); return ok({ name }); }
  if ((m = /^projects\/42\/protected_branches\/([^/]+)$/.exec(path)) && method === 'DELETE') { const k = L.gl.protected.findIndex(p => p.name === decodeURIComponent(m[1])); if (k < 0) return nf(); L.gl.protected.splice(k, 1); return 0; }
  if (path === 'projects/42/protected_environments' && method === 'POST') { const name = f.name; if (!L.gl.envs[name]) { c.err(`glab: 404 Environment Not Found\n`); return 1; } const ex = L.gl.protEnvs.find(p => p.name === name); const pe = ex || { name }; pe.deploy = 'maintainers'; pe.approvers = 'maintainers'; pe.required = Number(f.required_approval_count || 0); if (!ex) L.gl.protEnvs.push(pe); L.ev.push({ n: 'prot-env', name, required: pe.required }); return ok({ name, deploy_access_levels: [{ access_level: 40, access_level_description: 'Maintainers' }], required_approval_count: pe.required }); }
  if ((m = /^projects\/42\/deployments\/(\d+)\/approval$/.exec(path)) && method === 'POST') { const r = CD.depApprove(L, Number(m[1]), 'quentin', f.status || 'approved'); if (r.err) { c.err(`glab: ${r.err}\n`); return 1; } return ok({ user: { username: 'quentin' }, status: f.status || 'approved', comment: f.comment || null }); }
  if (path === 'projects/42/deployments' && method === 'GET') return ok(Object.values(L.gl.envs).flatMap(e => e.deps.map(d => ({ id: d.id, iid: d.iid, ref: d.ref, sha: d.sha, status: d.status, environment: { name: e.name }, user: { username: d.user } }))));
  if ((m = /^projects\/42\/runners$/.exec(path))) return ok(L.gl.runners.map(r => ({ id: r.id, description: r.desc, paused: r.paused, is_shared: false, runner_type: 'project_type', tag_list: r.tags, access_level: r.protected ? 'ref_protected' : 'not_protected' })));
  if ((m = /^runners\/(\d+)$/.exec(path)) && method === 'PUT') { const r = L.gl.runners.find(x => x.id === Number(m[1])); if (!r) return nf(); if (f.access_level) r.protected = f.access_level === 'ref_protected'; if (f.paused != null) r.paused = tf(f.paused); if (f.run_untagged != null) r.untagged = tf(f.run_untagged); if (f.tag_list != null) r.tags = String(f.tag_list).split(',').map(x => x.trim()).filter(Boolean); L.ev.push({ n: 'runner-edit', id: r.id }); return ok({ id: r.id, description: r.desc, access_level: r.protected ? 'ref_protected' : 'not_protected', paused: r.paused, tag_list: r.tags }); }
  return nf();
};

// ===================================================================== écriture par nano (app/term.js)
function writeText(S, file, value) {
  const p = P.join(S.cwd, file); if (!writable(p)) throw new Error(`[ Erreur d'écriture de ${file} : Permission non accordée ]`);
  if (FS.isDir(S.L.fs, p)) throw new Error(`[ « ${file} » est un répertoire ]`);
  if (!FS.isDir(S.L.fs, P.dir(p))) throw new Error(`[ Le répertoire « ${P.rel(S.cwd, P.dir(p))} » n'existe pas ]`);
  FS.write(S.L.fs, p, value); S.L.ev.push({ n: 'nano', path: p }); touched(S, p);
}

// ===================================================================== complétion, aide, coloration, adaptateur
const SUBS = {
  git: ['add', 'branch', 'checkout', 'commit', 'config', 'diff', 'fetch', 'log', 'merge', 'mv', 'pull', 'push', 'remote', 'restore', 'rev-parse', 'revert', 'rm', 'show', 'status', 'switch'],
  glab: ['api', 'auth', 'ci', 'mr', 'repo', 'variable'],
  'ansible-vault': ['create', 'decrypt', 'edit', 'encrypt', 'encrypt_string', 'rekey', 'view'],
  'ansible-galaxy': ['collection', 'role'], 'ansible-config': ['dump', 'init', 'list', 'view'], gitleaks: ['dir', 'git', 'version'],
};
const SUB2 = { 'glab ci': ['lint', 'list', 'retry', 'run', 'status', 'trace', 'trigger'], 'glab mr': ['approve', 'checkout', 'create', 'diff', 'list', 'merge', 'note', 'view'], 'glab variable': ['delete', 'get', 'list', 'set', 'update'], 'ansible-galaxy role': ['init', 'list'], 'ansible-galaxy collection': ['install', 'list'] };
const FLAGS = { 'ansible-playbook': ['--check', '--diff', '--limit', '--tags', '--skip-tags', '--syntax-check', '--list-hosts', '--list-tasks', '--vault-password-file', '--ask-vault-pass', '--extra-vars', '--inventory'], ansible: ['--module-name', '--args', '--become', '--inventory', '--limit', '--list-hosts', '--check', '--diff'], 'ansible-inventory': ['--graph', '--list', '--host', '--vars', '--inventory'] };
function complete(S, line) {
  const m = /^(.*?)(\S*)$/.exec(line); const head = m[1], last = m[2]; const words = head.trim() ? head.trim().split(/\s+/) : [];
  const fin = (cands, space) => { const hits = [...new Set(cands)].filter(x => x.startsWith(last)); if (!hits.length) return null; if (hits.length === 1) return head + hits[0] + (space && !hits[0].endsWith('/') ? ' ' : ''); let pre = hits[0]; for (const h of hits) while (!h.startsWith(pre)) pre = pre.slice(0, -1); return pre.length > last.length ? head + pre : null; };
  const files = dirsOnly => { const d = last.includes('/') ? last.slice(0, last.lastIndexOf('/') + 1) : ''; const base = P.join(S.cwd, d.replace(/^~/, HOME) || '.'); return FS.ls(S.L.fs, base).filter(x => (x[0] !== '.' || last.slice(d.length).startsWith('.'))).filter(x => !dirsOnly || FS.isDir(S.L.fs, base + '/' + x)).map(x => d + x + (FS.isDir(S.L.fs, base + '/' + x) ? '/' : '')); };
  if (!words.length) return fin(Object.keys(CMDS).concat(['nano']), true);
  const k2 = words.slice(0, 2).join(' ');
  if (words.length === 1 && SUBS[words[0]] && !last.startsWith('-')) return fin(SUBS[words[0]], true);
  if (words.length === 2 && SUB2[k2]) return fin(SUB2[k2], true);
  if (last.startsWith('-') && FLAGS[words[0]]) return fin(FLAGS[words[0]], true);
  if ((words[0] === 'git' && /^(switch|checkout|merge|branch|log|diff|push|rebase)$/.test(words[1] || '')) && !last.includes('/')) { const cands = Object.keys(S.L.git.refs).concat(Object.keys(S.L.git.rt), ['origin']); const f2 = files(false); return fin(cands.concat(words[1] === 'diff' || words[1] === 'log' ? f2 : []), true); }
  if (words[0] === 'cd') return fin(files(true), false);
  return fin(files(false), false) || null;
}
function help() { return ''; }
const classify = t => {
  if (/^(fatal: |error: |\[ERROR\]|ERROR[!:]|bash: |cat: |ls: |cp: |mv: |rm: |mkdir: |grep: |sed: |curl: \(|ssh: |hint: |remote: GitLab: | ! \[(rejected|remote rejected)\]|ERROR: |✗|\(failed\)|Failed: |.*: Permission denied)/.test(t)) return 'err';
  if (/^fatal: \[|^failed: \[|^\S+ \| (FAILED!?|UNREACHABLE!)/.test(t) || /^\S+\s+: ok=\d+\s+changed=\d+\s+unreachable=[1-9]|failed=[1-9]/.test(t)) return 'err';
  if (/^\[WARNING\]|^WARNING |^\[DEPRECATION WARNING\]|^4:12PM WRN/.test(t)) return 'cd-warn';
  if (/^(changed: \[|\S+ \| CHANGED)/.test(t)) return 'chg';
  if (/^(ok: \[|\S+ \| SUCCESS|✓|\(success\)|Passed: |Encryption successful|Decryption successful|Rekey successful|Job succeeded|4:12PM INF no leaks)/.test(t)) return 'okk';
  if (/^(skipping: \[|included: |\(skipped\)|\(manual\))/.test(t)) return 'cd-skip';
  if (/^(PLAY|TASK|RUNNING HANDLER) \[|^PLAY RECAP/.test(t)) return 'pb';
  if (/^\S+\s+: ok=\d+/.test(t)) return 'cd-recap';
  if (/^(diff --git|index [0-9a-f]+\.\.|--- |\+\+\+ )/.test(t)) return 'cd-dh';
  if (/^@@ /.test(t)) return 'cd-hunk';
  if (/^\+/.test(t)) return 'dadd';
  if (/^-/.test(t) && !/^--/.test(t)) return 'ddel';
  if (/^\t(new file|modified|deleted):/.test(t)) return 'chg';
  if (/^commit [0-9a-f]{40}/.test(t)) return 'cd-commit';
  if (/^\$ /.test(t)) return 'cd-cmd';
  if (/^(section_|Running with gitlab-runner|Preparing|Getting source|Executing|Cleaning up|Uploading)/.test(t)) return 'sys';
  if (/^[\w./-]+:\d+(:\d+)?:? /.test(t) && /\[[a-z-]+\]$|\(\w[\w-]*\)$/.test(t)) return 'cd-warn';
  if (/^\s+\d+:\d+\s+(error|warning)\s/.test(t)) return /error/.test(t) ? 'err' : 'cd-warn';
  if (/^[a-z-]+(\[[a-z-]+\])?: /.test(t) && /\b(should|Use|Avoid|Commands|All|Truthy|Jinja2|Package|Shells|Line|Trailing|Failed)\b/.test(t)) return 'cd-warn';
  return null;
};
function tabInfo(L, name) { const Tm = (L.term && L.term[name]) || { cwd: L.cwd0 || REPO }; const g = L.git; const st = G0.status(L); const dirty = st.staged.length + st.unstaged.length + st.untracked.length; return { ok: true, label: `${tilde(Tm.cwd || REPO)} · ${g.detached ? 'HEAD détachée' : g.branch}${dirty ? ' *' : ''}` }; }
const createLab = spec => { const L = CD.createLab(spec); L.cwd0 = spec.cwd || REPO; return L; };
G.ENGINE = {
  createLab, api: CD.api,
  session, prompt, exec, complete, help, classify, tabInfo, writeText,
  noHelpKey: true,
  consoles: L => (CD.consoles ? CD.consoles(L) : []),
  snapshot: L => CD.snapshot(L),
  restore: (spec, snap) => { const L = CD.restore(spec, snap); L.cwd0 = L.cwd0 || spec.cwd || REPO; return L; },
};
CD.CMDS = CMDS; CD.sh = { exec, session };
})(typeof window !== 'undefined' ? window : globalThis);

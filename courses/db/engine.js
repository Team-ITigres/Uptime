/* Uptime · Bases de données pour l'admin — interpréteurs des terminaux : bash (Debian 13) avec les outils PostgreSQL
   (psql, pg_dump, pg_restore, pg_basebackup, pg_ctlcluster…), PowerShell (Windows Server 2025) avec sqlcmd, le module
   SqlServer et dbatools ; adaptateur G.ENGINE (sessions, complétion, coloration, topologie). */
(function (G) {
'use strict';
const X = G.DBX, PG = X.pg, MS = X.ms, FS = X.fs, F = X.F;
const E = X.eng = {};
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// =====================================================================================================  sessions
const session = (L, name) => {
  L.R[name] = L.R[name] || { out: [] };
  const H = X.host(L, name.replace(/#.*$/, '')) || Object.values(L.H)[0];
  return { L, name: name.replace(/#.*$/, ''), home: H.name, kind: H.kind, stack: [], user: H.kind === 'win' ? 'adm-ql01' : 'quentin', cwd: H.kind === 'win' ? 'C:\\Users\\adm-ql01' : '/home/quentin', noHelpKey: true, hist: [], vars: {} };
};
const HOST = S => S.L.H[S.home];
const prompt = S => {
  if (S.pend && S.pendPrompt) return S.pendPrompt;
  if (S.here) return '> ';
  if (S.psql) return E.psqlPrompt(S);
  if (S.sqlcmd) return `${S.sqlcmd.n}> `;
  if (S.kind === 'win') return `PS ${S.cwd}> `;
  const H = HOST(S), home = (H.users[S.user] || {}).home || '/';
  let d = S.cwd; if (home !== '/' && (d === home || d.startsWith(home + '/'))) d = '~' + d.slice(home.length);
  return `${S.user}@${H.name}:${d}${S.user === 'root' ? '#' : '$'} `;
};
const exec = (S, line) => {
  const L = S.L; X.tick(L, 1.4);
  let r;
  try {
    if (S.pend) { const p = S.pend; S.pend = null; S.pendPrompt = null; r = p(line); }
    else if (S.here) r = E.hereLine(S, line);
    else if (S.psql) r = E.psqlLine(S, line);
    else if (S.sqlcmd) r = E.sqlcmdLine(S, line);
    else if (S.kind === 'win') r = E.psRun(S, line);
    else r = E.bash(S, line);
  } catch (e) { console.error(e); r = { out: '(simulation) erreur interne : ' + e.message }; }
  X.sync(L); MS.sync(L);
  r = r || {};
  if (r.out != null) r.out = String(r.out).replace(/\n+$/, m => S.psql && /\(\d+ rows?\)\n*$/.test(r.out) ? '\n' : '');
  if (r.out === '') delete r.out;
  return r;
};
E.ask = (S, text, fn, secret) => { S.pend = fn; S.pendPrompt = text; return { ask: text, secret: !!secret }; };

// =====================================================================================================  bash : lexer, développement, redirections
const shErr = (S, m) => ({ err: m, code: 1 });
const envOf = (S, k) => { const H = HOST(S); const u = H.users[S.user] || {}; return { HOME: u.home || '/', USER: S.user, LOGNAME: S.user, PWD: S.cwd, HOSTNAME: H.name, SHELL: '/bin/bash', PATH: '/usr/local/bin:/usr/bin:/bin', PGDATA: S.user === 'postgres' ? '' : '', '?': String(S.last || 0) }[k] ?? (S.vars[k] || ''); };
E.lexSh = (S, line) => {
  const toks = []; let i = 0, cur = null; const n = line.length;
  const W = () => cur || (cur = { v: '', q: false, glob: false });
  const push = () => { if (cur !== null) { toks.push({ t: 'w', v: cur.v, q: cur.q, glob: cur.glob }); cur = null; } };
  while (i < n) {
    const c = line[i];
    if (c === ' ' || c === '\t') { push(); i++; continue; }
    if (c === '#' && cur === null) break;
    if (c === "'") { const j = line.indexOf("'", i + 1); if (j < 0) return { open: "'" }; W().v += line.slice(i + 1, j); cur.q = true; i = j + 1; continue; }
    if (c === '"') { let j = i + 1, s = ''; while (j < n && line[j] !== '"') { if (line[j] === '\\' && /["\\$`]/.test(line[j + 1] || '')) { s += line[j + 1]; j += 2; continue; } if (line[j] === '$') { const sub = E.dollar(S, line, j); if (sub) { s += sub.v; j = sub.end; continue; } } s += line[j++]; } if (j >= n) return { open: '"' }; W().v += s; cur.q = true; i = j + 1; continue; }
    if (c === '\\') { W().v += line[i + 1] || ''; i += 2; continue; }
    if (c === '$') { const sub = E.dollar(S, line, i); if (sub) { W().v += sub.v; i = sub.end; continue; } }
    if (c === '~' && cur === null && (i + 1 >= n || line[i + 1] === '/' || line[i + 1] === ' ')) { W().v += envOf(S, 'HOME'); i++; continue; }
    const three = line.slice(i, i + 4);
    if (three === '2>&1') { push(); toks.push({ t: 'op', v: '2>&1' }); i += 4; continue; }
    const two = line.slice(i, i + 2);
    if (['&&', '||', '>>', '<<', '2>', '&>'].includes(two)) { push(); if (two === '2>' && line[i + 2] === '>') { toks.push({ t: 'op', v: '2>>' }); i += 3; continue; } toks.push({ t: 'op', v: two }); i += 2; continue; }
    if ('|;><&'.includes(c)) { push(); toks.push({ t: 'op', v: c }); i++; continue; }
    W().v += c; if ((c === '*' || c === '?') ) cur.glob = true; i++;
  }
  push(); return { toks };
};
E.dollar = (S, line, i) => {
  if (line[i + 1] === '(') { let d = 1, j = i + 2; while (j < line.length && d) { if (line[j] === '(') d++; if (line[j] === ')') d--; j++; } const inner = line.slice(i + 2, j - 1); const r = E.capture(S, inner); return { v: r.replace(/\n+$/, ''), end: j }; }
  const m = /^\$(?:\{(\w+)\}|(\w+|\?))/.exec(line.slice(i)); if (!m) return null; return { v: envOf(S, m[1] || m[2]), end: i + m[0].length };
};
E.capture = (S, cmd) => { const r = E.runList(S, cmd, { capture: true }); return r.out || ''; };
const globMatch = (pat, s) => new RegExp('^' + pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$').test(s);
E.glob = (S, w) => {
  if (!w.glob) return [w.v];
  const H = HOST(S), abs = FS.norm(w.v, S.cwd, envOf(S, 'HOME'));
  const dir = abs.replace(/\/[^/]*$/, '') || '/', pat = abs.slice(dir.length + (dir === '/' ? 0 : 1)).replace(/^\//, '');
  const dn = FS.get(S.L, H, dir); if (!dn || !X.can(H, S.eff || S.user, dn, 4)) return [w.v];
  const hits = FS.kids(S.L, H, dir).filter(k => globMatch(pat, k) && (pat.startsWith('.') || !k.startsWith('.')));
  if (!hits.length) return [w.v];
  const pre = w.v.slice(0, w.v.length - pat.length);
  return hits.map(h => pre + h);
};
// Analyse : liste de pipelines séparés par ; && ||
E.parse = (S, toks) => {
  const list = []; let pipe = [], cmd = { argv: [], redir: [] }, op = ';';
  const endCmd = () => { if (cmd.argv.length || cmd.redir.length) pipe.push(cmd); cmd = { argv: [], redir: [] }; };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.t === 'w') { cmd.argv.push(t); continue; }
    if (t.v === '|') { if (!cmd.argv.length) return { err: "-bash: syntax error near unexpected token `|'" }; endCmd(); continue; }
    if (t.v === ';' || t.v === '&&' || t.v === '||' || t.v === '&') { endCmd(); if (pipe.length) list.push({ op, pipe }); else if (t.v !== ';') return { err: `-bash: syntax error near unexpected token \`${t.v}'` }; pipe = []; op = t.v === '&' ? ';' : t.v; continue; }
    if (['>', '>>', '2>', '2>>', '&>', '<', '<<'].includes(t.v)) { const nx = toks[i + 1]; if (!nx || nx.t !== 'w') return { err: "-bash: syntax error near unexpected token `newline'" }; cmd.redir.push({ op: t.v, to: nx.v, q: nx.q }); i++; continue; }
    if (t.v === '2>&1') { cmd.redir.push({ op: '2>&1' }); continue; }
  }
  endCmd(); if (pipe.length) list.push({ op, pipe });
  return { list };
};
E.bash = (S, line) => {
  if (!line.trim()) return {};
  S.hist.push(line);
  const lx = E.lexSh(S, line);
  if (lx.open) return { out: `-bash: unexpected EOF while looking for matching \`${lx.open}'` };
  const here = lx.toks.findIndex(t => t.t === 'op' && t.v === '<<');
  if (here >= 0 && lx.toks[here + 1]) { const end = lx.toks[here + 1].v; S.here = { line, end, lines: [], toks: lx.toks }; return {}; }
  return E.runToks(S, lx.toks, {});
};
E.hereLine = (S, line) => {
  const h = S.here; if (line !== h.end) { h.lines.push(line); return {}; }
  S.here = null; return E.runToks(S, h.toks, { here: h.lines.join('\n') + '\n' });
};
E.runList = (S, text, o) => { const lx = E.lexSh(S, text); if (lx.open) return { out: '' }; return E.runToks(S, lx.toks, o); };
E.runToks = (S, toks, o) => {
  const p = E.parse(S, toks); if (p.err) return { out: p.err };
  const outs = []; let code = 0, last = null;
  for (const { op, pipe } of p.list) {
    if (op === '&&' && code !== 0) continue; if (op === '||' && code === 0) continue;
    let stdin = null, res = null;
    for (let k = 0; k < pipe.length; k++) {
      res = E.runCmd(S, pipe[k], stdin, Object.assign({}, o, { piped: k < pipe.length - 1 }));
      if (res.ask || res.inter) return res;
      if (k < pipe.length - 1) { if (res.err) outs.push(res.err); stdin = res.out || ''; }
    }
    code = res.code || 0; S.last = code; last = res;
    if (res.out) outs.push(res.out); if (res.err) outs.push(res.err);
    if (res.clear) return { clear: true };
  }
  return { out: outs.filter(x => x != null && x !== '').join('\n').replace(/\n+$/, ''), code };
};
// Exécution d'une commande : développement, sudo, redirections
E.runCmd = (S, c, stdin, o) => {
  const H = HOST(S);
  let argv = []; for (const w of c.argv) argv.push(...E.glob(S, w));
  if (!argv.length && c.redir.length) { for (const r of c.redir) if (r.op === '>') E.writeFile(S, S.user, r.to, '', false); return {}; }
  for (const r of c.redir) if (r.op === '<<') stdin = o.here || '';
  for (const r of c.redir) if (r.op === '<') { const f = E.readFile(S, S.user, r.to, '-bash'); if (f.err) return { err: f.err.replace(/^-bash: /, '-bash: '), code: 1 }; stdin = f.body; }
  let res = E.runArgv(S, argv, stdin, S.user, o);
  if (res.ask || res.inter) return res;
  for (const r of c.redir) {
    if (r.op === '2>&1') { if (res.err) { res.out = [res.out, res.err].filter(Boolean).join('\n'); res.err = null; } continue; }
    if (r.op === '2>' || r.op === '2>>') { if (r.to === '/dev/null') res.err = null; else { const w = E.writeFile(S, S.user, r.to, (res.err || '') + (res.err ? '\n' : ''), r.op === '2>>'); if (w) return w; res.err = null; } continue; }
    if (r.op === '>' || r.op === '>>' || r.op === '&>') {
      if (r.to === '/dev/null') { res.out = null; if (r.op === '&>') res.err = null; continue; }
      const body = (res.out || '') + (res.out ? '\n' : '') + (r.op === '&>' && res.err ? res.err + '\n' : '');
      const w = E.writeFile(S, S.user, r.to, body, r.op === '>>', res.meta); if (w) return Object.assign({}, w, { err: (res.err ? res.err + '\n' : '') + w.err });
      res.out = null; if (r.op === '&>') res.err = null;
    }
  }
  return res;
};
E.path = (S, p) => FS.norm(p, S.cwd, envOf(S, 'HOME'));
E.walk = (S, u, abs) => { // vérifie la traversée des répertoires parents
  const H = HOST(S), parts = abs.split('/').filter(Boolean); let cur = '';
  for (let i = 0; i < parts.length - 1; i++) { cur += '/' + parts[i]; const n = FS.get(S.L, H, cur); if (!n) return 'No such file or directory'; if (n.t !== 'd') return 'Not a directory'; if (!X.can(H, u, n, 1)) return 'Permission denied'; }
  return null;
};
E.readFile = (S, u, p, cmd) => {
  const H = HOST(S), abs = E.path(S, p), w = E.walk(S, u, abs);
  if (w) return { err: `${cmd}: ${p}: ${w}` };
  const n = E.vnode(S, abs) || FS.get(S.L, H, abs);
  if (!n) return { err: `${cmd}: ${p}: No such file or directory` };
  if (n.t === 'd') return { err: `${cmd}: ${p}: Is a directory` };
  if (!X.can(H, u, n, 4)) return { err: `${cmd}: ${p}: Permission denied` };
  return { body: n.meta && n.meta.csv ? E.csvBody(n) : n.b || '', node: n, abs };
};
E.csvBody = n => { const c = n.meta.csv, lines = []; if (c.header) lines.push('billet_id,commande_id,match_id,tribune,rang,place,tarif,prix,statut,vendu_le'); for (let i = 0; i < Math.min(c.n, 1500); i++) lines.push(X.csvLine(c.match == null ? 112 : c.match, i, c.n)); if (c.n > 1500) lines.push(`(simulation) … ${c.n - 1500} lignes supplémentaires non affichées`); return lines.join('\n') + '\n'; };
E.writeFile = (S, u, p, body, append, meta) => {
  const H = HOST(S), abs = E.path(S, p), w = E.walk(S, u, abs);
  if (w) return { err: `-bash: ${p}: ${w}`, code: 1 };
  const n = FS.get(S.L, H, abs);
  if (n && n.t === 'd') return { err: `-bash: ${p}: Is a directory`, code: 1 };
  if (n && !X.can(H, u, n, 2)) return { err: `-bash: ${p}: Permission denied`, code: 1 };
  const dir = abs.replace(/\/[^/]+$/, '') || '/';
  if (!n && !X.can(H, u, FS.get(S.L, H, dir), 2)) return { err: `-bash: ${p}: Permission denied`, code: 1 };
  if (n) { n.b = append ? (n.b || '') + body : body; n.mt = S.L.now; if (!append) { delete n.sz; n.meta = meta || undefined; } }
  else { const g = (H.users[u] || {}).groups ? H.users[u].groups[0] : u; FS.file(S.L, H, abs, body, u, g || u, 0o644, meta ? { meta } : null); }
  E.onWrite(S, abs);
  return null;
};
E.onWrite = (S, abs) => { X.ev(S.L, 'write', { host: S.home, path: abs, user: S.eff || S.user }); };
// Nœuds virtuels : pg_wal d'un cluster en marche
E.vnode = (S, abs) => null;
E.walList = (S, abs) => { const H = HOST(S); for (const cl of Object.values(H.pg)) if (cl.running && abs === cl.data + '/pg_wal') { const n = Math.max(1, Math.round(PG.walBytes(cl) / X.SEG)), cur = X.segOf(PG.lsnNow(cl, S.L.now)), out = []; for (let i = Math.max(0, n - 2900); i < n; i++) out.push(X.walName(cl.live.tli, (cur - n + 1 + i) * X.SEG)); return out.concat(['archive_status', 'summaries']).sort(); } return null; };

// =====================================================================================================  bash : commandes
const C = E.cmds = {};
const flags = (args, spec) => { const f = {}, rest = []; for (let i = 0; i < args.length; i++) { const a = args[i]; if (a === '--') { rest.push(...args.slice(i + 1)); break; } if (/^--?[\w-]/.test(a) && a !== '-') { const m = /^(--?[\w-]+)(?:=(.*))?$/.exec(a); const k = m[1]; if (spec[k] === 1) { f[k] = m[2] != null ? m[2] : args[++i]; continue; } if (k.startsWith('--')) { f[k] = m[2] != null ? m[2] : true; continue; } for (const ch of k.slice(1)) { const kk = '-' + ch; if (spec[kk] === 1) { const restCh = k.slice(k.indexOf(ch) + 1); f[kk] = restCh || args[++i]; break; } f[kk] = true; } continue; } rest.push(a); } return { f, rest }; };
E.flags = flags;
E.runArgv = (S, argv, stdin, u, o) => {
  if (!argv.length) return {};
  let [cmd, ...args] = argv;
  const m = /^\/usr\/lib\/postgresql\/(\d+)\/bin\/(\w+)$/.exec(cmd);
  if (m) { const H = HOST(S); if (!H.pkgs['postgresql-' + m[1]] && !H.pkgs['postgresql-client-' + m[1]]) return { err: `-bash: ${cmd}: No such file or directory`, code: 127 }; if (C['pgbin_' + m[2]]) return C['pgbin_' + m[2]]({ S, u, args, stdin, ver: +m[1], o }); if (C[m[2]]) return C[m[2]]({ S, u, args, stdin, ver: +m[1], o }); return { err: `-bash: ${cmd}: (simulation) binaire non simulé`, code: 127 }; }
  if (cmd === 'pg_ctl' || cmd === 'pg_controldata' || cmd === 'initdb' || cmd === 'postgres' || cmd === 'pg_resetwal' || cmd === 'pg_rewind') return { err: `-bash: ${cmd}: command not found`, code: 127 };
  const f = C[cmd];
  if (!f) { if (/^(vi|vim|emacs)$/.test(cmd)) return { err: `(simulation) ${cmd} n'est pas disponible ici : utilise nano, sed ou une redirection.`, code: 127 }; return { err: `-bash: ${cmd}: command not found`, code: 127 }; }
  S.eff = u;
  const r = f({ S, u, args, stdin, o, cmd }) || {};
  S.eff = null;
  return r;
};
const ctxH = c => HOST(c.S);
C.help = () => ({ out: `GNU bash, version 5.2.37(1)-release (x86_64-pc-linux-gnu)
Commandes simulées sur ce serveur :
  fichiers   : ls cd pwd cat head tail less grep wc sort uniq cut sed tee echo printf touch mkdir rm mv cp chmod chown stat find du df
  système    : sudo su exit whoami id hostname date uptime free nproc ss systemctl journalctl apt apt-get dpkg scp clear history
  PostgreSQL : psql pg_lsclusters pg_ctlcluster pg_isready pg_dump pg_dumpall pg_restore pg_basebackup pg_verifybackup
               createdb dropdb vacuumdb  (et /usr/lib/postgresql/<version>/bin/pg_ctl, pg_controldata)
  éditeur    : nano fichier   (Ctrl+O enregistre, Ctrl+X quitte)
Les sorties et messages d'erreur sont ceux de Debian 13 et de PostgreSQL ; Tab complète, ↑ rappelle.` });
C.clear = () => ({ clear: true });
C.history = c => ({ out: c.S.hist.map((h, i) => `${String(i + 1).padStart(5)}  ${h}`).join('\n') });
C.whoami = c => ({ out: c.u });
C.hostname = c => ({ out: c.args[0] === '-I' ? ctxH(c).ip : c.args[0] === '-f' ? ctxH(c).name + '.aurora-sport.fr' : ctxH(c).name });
C.id = c => { const H = ctxH(c), u = H.users[c.args[0] || c.u]; if (!u) return { err: `id: '${c.args[0]}': no such user`, code: 1 }; const n = c.args[0] || c.u; const g = { quentin: 'uid=1000(quentin) gid=1000(quentin) groups=1000(quentin),4(adm),27(sudo)', postgres: 'uid=105(postgres) gid=112(postgres) groups=112(postgres),110(ssl-cert)', root: 'uid=0(root) gid=0(root) groups=0(root)' }; return { out: g[n] || `uid=${u.uid}(${n})` }; };
C.uname = c => ({ out: c.args.includes('-a') ? `Linux ${ctxH(c).name} 6.12.57+deb13-amd64 #1 SMP PREEMPT_DYNAMIC Debian 6.12.57-1 (2026-11-02) x86_64 GNU/Linux` : 'Linux' });
C.date = c => { const fm = c.args.find(a => a.startsWith('+')); const t = c.S.L.now; if (!fm) return { out: F.cmd(t) }; const p = F.date(t).split('-'), h = F.time(t).split(':'); return { out: fm.slice(1).replace(/%Y/g, p[0]).replace(/%m/g, p[1]).replace(/%d/g, p[2]).replace(/%H/g, h[0]).replace(/%M/g, h[1]).replace(/%S/g, h[2]).replace(/%F/g, F.date(t)).replace(/%T/g, F.time(t)).replace(/%s/g, String(Math.floor(t / 1000))) }; };
C.uptime = c => ({ out: ` ${F.time(c.S.L.now)} up 11 days,  4:12,  1 user,  load average: 0.41, 0.38, 0.35` });
C.nproc = c => ({ out: String(ctxH(c).cpu) });
C.free = c => { const H = ctxH(c), tot = H.mem * 1024; const sb = Object.values(H.pg).reduce((a, cl) => a + (cl.running ? (X.pval('shared_buffers', PG.setting(cl, 'shared_buffers'), cl.ver).kb || 131072) / 1024 : 0), 0); const used = Math.round(900 + sb * 0.4), shared = Math.round(sb * 0.9 + 40), cache = Math.round(Math.min(tot - used - 300, tot * 0.55 + sb * 0.5)); const fmt = v => c.args.includes('-h') ? (v >= 1024 ? (v / 1024).toFixed(1) + 'Gi' : Math.round(v) + 'Mi') : String(Math.round(v * 1024)); return { out: `               total        used        free      shared  buff/cache   available\nMem:     ${fmt(tot).padStart(11)} ${fmt(used).padStart(11)} ${fmt(tot - used - cache).padStart(11)} ${fmt(shared).padStart(11)} ${fmt(cache).padStart(11)} ${fmt(tot - used).padStart(11)}\nSwap:    ${fmt(976).padStart(11)} ${fmt(0).padStart(11)} ${fmt(976).padStart(11)}` }; };
C.echo = c => { let a = c.args, nl = true, e = false; while (a[0] === '-n' || a[0] === '-e') { if (a[0] === '-n') nl = false; else e = true; a = a.slice(1); } let s = a.join(' '); if (e) s = s.replace(/\\n/g, '\n').replace(/\\t/g, '\t'); return { out: s }; };
C.printf = c => { const [fm, ...rest] = c.args; let i = 0; return { out: String(fm || '').replace(/%[sd]/g, () => rest[i++] || '').replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\n$/, '') }; };
C.pwd = c => ({ out: c.S.cwd });
C.cd = c => { const S = c.S, H = ctxH(c); const t = c.args[0] == null || c.args[0] === '~' ? envOf(S, 'HOME') : c.args[0] === '-' ? (S.oldpwd || S.cwd) : c.args[0]; const abs = E.path(S, t), w = E.walk(S, c.u, abs + '/x'); const n = FS.get(S.L, H, abs); if (!n) return { err: `-bash: cd: ${c.args[0]}: No such file or directory`, code: 1 }; if (n.t !== 'd') return { err: `-bash: cd: ${c.args[0]}: Not a directory`, code: 1 }; if (w || !X.can(H, c.u, n, 1)) return { err: `-bash: cd: ${c.args[0]}: Permission denied`, code: 1 }; S.oldpwd = S.cwd; S.cwd = abs; return {}; };
const lsLine = (c, abs, name, n, h) => { const H = ctxH(c); const sz = n.t === 'd' ? 4096 : n.sz != null ? n.sz : (n.meta && n.meta.csv ? n.meta.csv.n * 96 : (n.b || '').length); return `${X.modeStr(n)}${n.m & 0o1000 && n.t === 'd' ? '' : ''} ${n.t === 'd' ? 2 + FS.kids(c.S.L, H, abs).filter(k => (FS.get(c.S.L, H, abs + '/' + k) || {}).t === 'd').length : 1} ${n.o.padEnd(8)} ${n.g.padEnd(8)} ${(h ? X.human(sz) : String(sz)).padStart(h ? 4 : 10)} ${F.ls(n.mt || c.S.L.now)} ${name}`; };
C.ls = c => {
  const S = c.S, H = ctxH(c), { f, rest } = flags(c.args, {}); const long = f['-l'], all = f['-a'] || f['-A'], hum = f['-h'], dirOnly = f['-d'], rev = f['-r'], byT = f['-t'];
  const targets = rest.length ? rest : ['.'], outs = [], errs = [];
  for (const t of targets) {
    const abs = E.path(S, t), w = E.walk(S, c.u, abs); const n = FS.get(S.L, H, abs);
    if (w || !n) { errs.push(`ls: cannot access '${t}': ${w || 'No such file or directory'}`); continue; }
    if (n.t !== 'd' || dirOnly) { outs.push(long ? lsLine(c, abs, t, n, hum) : t); continue; }
    if (!X.can(H, c.u, n, 4)) { errs.push(`ls: cannot open directory '${t}': Permission denied`); continue; }
    let kids = E.walList(S, abs) || FS.kids(S.L, H, abs); if (!all) kids = kids.filter(k => !k.startsWith('.')); else if (f['-a']) kids = ['.', '..', ...kids];
    if (byT) kids.sort((a, b) => ((FS.get(S.L, H, abs + '/' + b) || {}).mt || 0) - ((FS.get(S.L, H, abs + '/' + a) || {}).mt || 0)); if (rev) kids.reverse();
    if (targets.length > 1) outs.push(`${t}:`);
    if (long) { const nodes = kids.map(k => [k, k === '.' ? n : k === '..' ? FS.get(S.L, H, abs.replace(/\/[^/]+$/, '') || '/') || n : FS.get(S.L, H, (abs === '/' ? '' : abs) + '/' + k) || { t: 'f', m: 0o600, o: 'postgres', g: 'postgres', sz: X.SEG, mt: S.L.now }]); const tot = nodes.reduce((a, [, x]) => a + Math.ceil((x.t === 'd' ? 4096 : x.sz || (x.b || '').length) / 1024 / 4) * 4, 0); outs.push(`total ${hum ? X.human(tot * 1024) : tot}`); for (const [k, x] of nodes) outs.push(lsLine(c, abs + '/' + k, k, x, hum)); }
    else outs.push(c.o.piped ? kids.join('\n') : kids.join('  '));
    if (targets.length > 1) outs.push('');
  }
  return { out: outs.join('\n').replace(/\n$/, ''), err: errs.join('\n') || null, code: errs.length ? 2 : 0 };
};
C.ll = c => C.ls(Object.assign({}, c, { args: ['-l', ...c.args] }));
const readMany = (c, name, files, fn) => { const outs = [], errs = []; if (!files.length) return fn(c.stdin || '', null); for (const p of files) { const r = E.readFile(c.S, c.u, p, name); if (r.err) { errs.push(r.err); continue; } outs.push(fn(r.body, p, r)); } return { out: outs.map(x => x.out != null ? x.out : x).join('\n'), err: errs.join('\n') || null, code: errs.length ? 1 : 0 }; };
C.cat = c => { const { rest } = flags(c.args, {}); return readMany(c, 'cat', rest, b => ({ out: b.replace(/\n$/, '') })); };
C.less = C.more = C.cat;
C.head = c => { const { f, rest } = flags(c.args.map(a => /^-\d+$/.test(a) ? '-n' + a.slice(1) : a), { '-n': 1 }); const n = +(f['-n'] || 10); return readMany(c, 'head', rest, b => ({ out: b.replace(/\n$/, '').split('\n').slice(0, n).join('\n') })); };
C.tail = c => { const { f, rest } = flags(c.args.map(a => /^-\d+$/.test(a) ? '-n' + a.slice(1) : a), { '-n': 1 }); const n = +(String(f['-n'] || 10).replace('+', '')); return readMany(c, 'tail', rest, (b, p, r) => ({ out: (r && r.node.meta && r.node.meta.csv ? [X.csvLine(r.node.meta.csv.match, r.node.meta.csv.n - 1, r.node.meta.csv.n)] : b.replace(/\n$/, '').split('\n').slice(-n)).join('\n') + (f['-f'] ? '\n(simulation) tail -f : suivi non interactif, relance la commande pour voir les nouvelles lignes.' : '') })); };
C.wc = c => { const { f, rest } = flags(c.args, {}); const cnt = (b, r) => { const lines = r && r.node.meta && r.node.meta.csv ? r.node.meta.csv.n + (r.node.meta.csv.header ? 1 : 0) : (b.match(/\n/g) || []).length; return { l: lines, w: b.split(/\s+/).filter(Boolean).length, c: r && r.node.sz || b.length }; }; return readMany(c, 'wc', rest, (b, p, r) => { const k = cnt(b, r); const parts = f['-l'] ? [k.l] : f['-c'] ? [k.c] : f['-w'] ? [k.w] : [k.l, k.w, k.c]; return { out: (p ? parts.map(x => String(x).padStart(parts.length > 1 ? 7 : 1)).join(' ') + ' ' + p : parts.join(' ')).trim() }; }); };
const bre = (p, ext, ci) => { let s = ext ? p : p.replace(/\\([(){}|+?])/g, '\u0001$1').replace(/([(){}|+?])/g, '\\$1').replace(/\u0001([(){}|+?])/g, '$1'); try { return new RegExp(s, ci ? 'i' : ''); } catch (e) { return new RegExp(p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), ci ? 'i' : ''); } };
C.grep = c => {
  const { f, rest } = flags(c.args, { '-e': 1, '-A': 1, '-B': 1, '-m': 1 }); const pat = f['-e'] || rest.shift(); if (pat == null) return { err: "Usage: grep [OPTION]... PATTERNS [FILE]...\nTry 'grep --help' for more information.", code: 2 };
  const re = f['-F'] ? new RegExp(pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), f['-i'] ? 'i' : '') : bre(pat, f['-E'], f['-i']); const many = rest.length > 1; let hits = 0;
  const one = (b, p) => { const ls = b.replace(/\n$/, '').split('\n'); const out = []; ls.forEach((l, i) => { const ok = re.test(l) !== !!f['-v'] && (!f['-w'] || new RegExp('\\b' + pat + '\\b', f['-i'] ? 'i' : '').test(l)); if (ok) { hits++; out.push((many && !f['-h'] ? p + ':' : '') + (f['-n'] ? (i + 1) + ':' : '') + l); } }); return { out: f['-c'] ? (many ? p + ':' : '') + out.length : f['-l'] ? (out.length ? p : '') : out.slice(0, f['-m'] ? +f['-m'] : 1e9).join('\n') }; };
  if (f['-r'] || f['-R']) { const S = c.S, H = ctxH(c), outs = []; for (const d of rest.length ? rest : ['.']) { const abs = E.path(S, d); for (const k of FS.tree(S.L, H, abs)) { const n = FS.get(S.L, H, k); if (n.t !== 'f' || !X.can(H, c.u, n, 4)) continue; const r = one(n.b || '', k); if (r.out) outs.push(r.out.split('\n').map(l => l.startsWith(k) ? l : k + ':' + l).join('\n')); } } return { out: outs.join('\n'), code: outs.length ? 0 : 1 }; }
  const r = readMany(c, 'grep', rest, (b, p) => one(b, p)); r.out = r.out.split('\n').filter(Boolean).join('\n'); if (!hits && !r.err) r.code = 1; return r;
};
C.sort = c => { const { f, rest } = flags(c.args, { '-k': 1, '-t': 1 }); return readMany(c, 'sort', rest, b => { let ls = b.replace(/\n$/, '').split('\n'); const key = l => f['-k'] ? (l.split(f['-t'] || /\s+/)[+f['-k'].split(',')[0] - 1] || '') : l; ls.sort((a, z) => f['-n'] ? parseFloat(key(a)) - parseFloat(key(z)) : key(a).localeCompare(key(z))); if (f['-r']) ls.reverse(); if (f['-u']) ls = [...new Set(ls)]; return { out: ls.join('\n') }; }); };
C.uniq = c => { const { f, rest } = flags(c.args, {}); return readMany(c, 'uniq', rest, b => { const ls = b.replace(/\n$/, '').split('\n'), out = []; for (const l of ls) { if (out.length && out[out.length - 1][0] === l) out[out.length - 1][1]++; else out.push([l, 1]); } return { out: out.map(([l, n]) => f['-c'] ? `${String(n).padStart(7)} ${l}` : l).join('\n') }; }); };
C.cut = c => { const { f, rest } = flags(c.args, { '-d': 1, '-f': 1, '-c': 1 }); return readMany(c, 'cut', rest, b => ({ out: b.replace(/\n$/, '').split('\n').map(l => { if (f['-c']) { const [a, z] = f['-c'].split('-').map(Number); return l.slice((a || 1) - 1, z || undefined); } const parts = l.split(f['-d'] || '\t'); return String(f['-f']).split(',').map(k => { if (k.includes('-')) { const [a, z] = k.split('-').map(Number); return parts.slice(a - 1, z || undefined).join(f['-d'] || '\t'); } return parts[+k - 1] || ''; }).join(f['-d'] || '\t'); }).join('\n') })); };
C.tee = c => { const { f, rest } = flags(c.args, {}); for (const p of rest) { const w = E.writeFile(c.S, c.u, p, c.stdin || '', !!f['-a']); if (w) return { out: (c.stdin || '').replace(/\n$/, ''), err: w.err.replace('-bash: ', 'tee: '), code: 1 }; } return { out: (c.stdin || '').replace(/\n$/, '') }; };
C.touch = c => { const S = c.S, H = ctxH(c), errs = []; for (const p of c.args.filter(a => !a.startsWith('-'))) { const abs = E.path(S, p), n = FS.get(S.L, H, abs); if (n) { if (!X.can(H, c.u, n, 2) && n.o !== c.u && c.u !== 'root') errs.push(`touch: cannot touch '${p}': Permission denied`); else n.mt = S.L.now; continue; } const w = E.writeFile(S, c.u, p, '', false); if (w) errs.push(w.err.replace('-bash: ', 'touch: cannot touch \'').replace(/: (Permission denied|No such file or directory)$/, "': $1").replace(/^touch: cannot touch '([^:]+)/, "touch: cannot touch '$1")); } return { err: errs.join('\n') || null, code: errs.length ? 1 : 0 }; };
C.mkdir = c => { const S = c.S, H = ctxH(c), { f, rest } = flags(c.args, { '-m': 1 }), errs = []; for (const p of rest) { const abs = E.path(S, p); if (FS.get(S.L, H, abs)) { if (!f['-p']) errs.push(`mkdir: cannot create directory '${p}': File exists`); continue; } const parent = abs.replace(/\/[^/]+$/, '') || '/'; const pn = FS.get(S.L, H, parent); if (!pn && !f['-p']) { errs.push(`mkdir: cannot create directory '${p}': No such file or directory`); continue; } if (pn && !X.can(H, c.u, pn, 2)) { errs.push(`mkdir: cannot create directory '${p}': Permission denied`); continue; } const g = (H.users[c.u] || {}).groups ? H.users[c.u].groups[0] : c.u; FS.mkdirp(S.L, H, abs, c.u, g, f['-m'] ? parseInt(f['-m'], 8) : 0o755); if (f['-m']) FS.get(S.L, H, abs).m = parseInt(f['-m'], 8); } return { err: errs.join('\n') || null, code: errs.length ? 1 : 0 }; };
C.rmdir = c => { const S = c.S, H = ctxH(c); for (const p of c.args) { const abs = E.path(S, p), n = FS.get(S.L, H, abs); if (!n) return { err: `rmdir: failed to remove '${p}': No such file or directory`, code: 1 }; if (FS.kids(S.L, H, abs).length) return { err: `rmdir: failed to remove '${p}': Directory not empty`, code: 1 }; FS.del(S.L, H, abs); } return {}; };
C.rm = c => {
  const S = c.S, H = ctxH(c), { f, rest } = flags(c.args, {}), rec = f['-r'] || f['-R'] || f['--recursive'], force = f['-f'], errs = [];
  for (const p of rest) {
    const abs = E.path(S, p), n = FS.get(S.L, H, abs);
    if (!n) { if (!force) errs.push(`rm: cannot remove '${p}': No such file or directory`); continue; }
    if (abs === '/' ) { errs.push("rm: it is dangerous to operate recursively on '/'\nrm: use --no-preserve-root to override this failsafe"); continue; }
    if (n.t === 'd' && !rec) { errs.push(`rm: cannot remove '${p}': Is a directory`); continue; }
    const parent = FS.get(S.L, H, abs.replace(/\/[^/]+$/, '') || '/');
    if (!X.can(H, c.u, parent, 2) || (parent.m & 0o1000 && n.o !== c.u && c.u !== 'root')) { errs.push(`rm: cannot remove '${p}': Permission denied`); continue; }
    if (n.t === 'd' && c.u !== 'root' && FS.tree(S.L, H, abs).some(k => { const x = FS.get(S.L, H, k); return x.t === 'd' && !X.can(H, c.u, x, 2) && FS.kids(S.L, H, k).length; })) { errs.push(`rm: cannot remove '${p}': Permission denied`); continue; }
    for (const cl of Object.values(H.pg)) if (cl.running && (abs === cl.data || cl.data.startsWith(abs + '/') || abs.startsWith(cl.data + '/'))) cl.dataGone = true;
    FS.del(S.L, H, abs); X.ev(S.L, 'rm', { host: H.name, path: abs });
  }
  return { err: errs.join('\n') || null, code: errs.length ? 1 : 0 };
};
C.mv = c => { const S = c.S, H = ctxH(c), { rest } = flags(c.args, {}); if (rest.length < 2) return { err: `mv: missing destination file operand after '${rest[0] || ''}'`, code: 1 }; const dst = rest.pop(), dabs = E.path(S, dst), dn = FS.get(S.L, H, dabs); for (const p of rest) { const abs = E.path(S, p), n = FS.get(S.L, H, abs); if (!n) return { err: `mv: cannot stat '${p}': No such file or directory`, code: 1 }; const target = dn && dn.t === 'd' ? dabs + '/' + abs.split('/').pop() : dabs; const sp = FS.get(S.L, H, abs.replace(/\/[^/]+$/, '') || '/'), tp = FS.get(S.L, H, target.replace(/\/[^/]+$/, '') || '/'); if (!tp) return { err: `mv: cannot move '${p}' to '${dst}': No such file or directory`, code: 1 }; if (!X.can(H, c.u, sp, 2) || !X.can(H, c.u, tp, 2)) return { err: `mv: cannot move '${p}' to '${dst}': Permission denied`, code: 1 }; FS.move(S.L, H, abs, target); X.ev(S.L, 'mv', { host: H.name, from: abs, to: target }); } return {}; };
C.cp = c => {
  const S = c.S, H = ctxH(c), { f, rest } = flags(c.args, {}); const keep = f['-a'] || f['-p'] || f['--preserve'], rec = f['-a'] || f['-r'] || f['-R'];
  if (rest.length < 2) return { err: `cp: missing destination file operand after '${rest[0] || ''}'`, code: 1 };
  const dst = rest.pop(), dabs = E.path(S, dst), dn = FS.get(S.L, H, dabs); const errs = [];
  for (const p of rest) {
    const dot = /\/\.$/.test(p), abs = E.path(S, p.replace(/\/\.$/, '')), n = FS.get(S.L, H, abs);
    if (!n) { errs.push(`cp: cannot stat '${p}': No such file or directory`); continue; }
    if (n.t === 'd' && !rec) { errs.push(`cp: -r not specified; omitting directory '${p}'`); continue; }
    if (!X.can(H, c.u, n, 4) || (n.t === 'd' && FS.tree(S.L, H, abs).some(k => !X.can(H, c.u, FS.get(S.L, H, k), 4)))) { errs.push(`cp: cannot ${n.t === 'd' ? 'access' : 'open'} '${p}'${n.t === 'd' ? '' : ' for reading'}: Permission denied`); continue; }
    const target = dot && dn && dn.t === 'd' ? dabs : dn && dn.t === 'd' ? dabs + '/' + abs.split('/').pop() : dabs;
    const tp = FS.get(S.L, H, target.replace(/\/[^/]+$/, '') || '/');
    if (!tp || !X.can(H, c.u, dot ? dn : tp, 2)) { errs.push(`cp: cannot create ${n.t === 'd' ? 'directory' : 'regular file'} '${dst}': ${tp ? 'Permission denied' : 'No such file or directory'}`); continue; }
    if (dot) { for (const k of FS.kids(S.L, H, abs)) FS.copy(S.L, H, abs + '/' + k, target + '/' + k, keep && (c.u === 'root' || true), keep ? null : c.u); }
    else FS.copy(S.L, H, abs, target, keep, keep ? null : c.u);
    if (keep && c.u !== 'root') for (const k of FS.tree(S.L, H, target)) { const x = FS.get(S.L, H, k); x.o = c.u; }
    X.ev(S.L, 'cp', { host: H.name, from: abs, to: target });
  }
  return { err: errs.join('\n') || null, code: errs.length ? 1 : 0 };
};
C.rsync = c => { const { f, rest } = flags(c.args, {}); if (!f['-a'] && !f['-r']) return { err: 'skipping directory ' + (rest[0] || ''), code: 0 }; const src = rest[0] || '', a = src.endsWith('/') ? src + '.' : src; return C.cp(Object.assign({}, c, { args: ['-a', a, rest[1]] })); };
C.chmod = c => { const S = c.S, H = ctxH(c), { f, rest } = flags(c.args.filter(a => !/^[ugoa]*[+-=][rwxXst]+$/.test(a) || a.startsWith('-R')), {}); const modeArg = c.args.find(a => /^[0-7]{3,4}$/.test(a) || /^[ugoa]*[+-=][rwxXst]+$/.test(a)); const files = rest.filter(a => a !== modeArg); if (!modeArg) return { err: "chmod: missing operand\nTry 'chmod --help' for more information.", code: 1 }; for (const p of files) { const abs = E.path(S, p), n = FS.get(S.L, H, abs); if (!n) return { err: `chmod: cannot access '${p}': No such file or directory`, code: 1 }; if (n.o !== c.u && c.u !== 'root') return { err: `chmod: changing permissions of '${p}': Operation not permitted`, code: 1 }; for (const k of f['-R'] ? FS.tree(S.L, H, abs) : [abs]) { const x = FS.get(S.L, H, k); if (/^[0-7]+$/.test(modeArg)) x.m = (x.m & 0o1000 && modeArg.length === 3 && x.t === 'd' ? 0 : 0) | parseInt(modeArg, 8); else { const m2 = /^([ugoa]*)([+-=])([rwxXst]+)$/.exec(modeArg); const who = m2[1] || 'a'; let bits = 0; for (const w of who) for (const p2 of m2[3]) { const sh = { u: 6, g: 3, o: 0, a: -1 }[w]; const v = { r: 4, w: 2, x: 1, X: x.t === 'd' ? 1 : 0 }[p2] || 0; if (sh < 0) bits |= v << 6 | v << 3 | v; else bits |= v << sh; } x.m = m2[2] === '+' ? x.m | bits : m2[2] === '-' ? x.m & ~bits : (x.m & ~0o777) | bits; } } X.ev(S.L, 'chmod', { host: H.name, path: abs }); } return {}; };
C.chown = c => { const S = c.S, H = ctxH(c), { f, rest } = flags(c.args, {}); const spec = rest.shift(); if (!spec) return { err: "chown: missing operand", code: 1 }; const [ow, gr] = spec.split(':'); if (ow && !H.users[ow]) return { err: `chown: invalid user: '${spec}'`, code: 1 }; for (const p of rest) { const abs = E.path(S, p), n = FS.get(S.L, H, abs); if (!n) return { err: `chown: cannot access '${p}': No such file or directory`, code: 1 }; if (c.u !== 'root') return { err: `chown: changing ownership of '${p}': Operation not permitted`, code: 1 }; for (const k of f['-R'] ? FS.tree(S.L, H, abs) : [abs]) { const x = FS.get(S.L, H, k); if (ow) x.o = ow; if (gr) x.g = gr; else if (spec.endsWith(':') && ow) x.g = (H.users[ow].groups || [ow])[0]; } X.ev(S.L, 'chown', { host: H.name, path: abs }); } return {}; };
C.stat = c => { const S = c.S, H = ctxH(c), outs = []; for (const p of c.args.filter(a => !a.startsWith('-'))) { const abs = E.path(S, p), n = FS.get(S.L, H, abs); if (!n) return { err: `stat: cannot statx '${p}': No such file or directory`, code: 1 }; outs.push(`  File: ${p}\n  Size: ${n.t === 'd' ? 4096 : n.sz || (n.b || '').length}\tBlocks: 8          IO Block: 4096   ${n.t === 'd' ? 'directory' : 'regular file'}\nAccess: (${(n.m & 0o7777).toString(8).padStart(4, '0')}/${X.modeStr(n)})  Uid: (${String((H.users[n.o] || {}).uid ?? 0).padStart(5)}/${n.o.padStart(8)})   Gid: (${String((H.users[n.g] || {}).gid ?? 0).padStart(5)}/${n.g.padStart(8)})\nModify: ${F.date(n.mt || S.L.now)} ${F.time(n.mt || S.L.now)}.000000000 +0100`); } return { out: outs.join('\n') }; };
C.find = c => { const S = c.S, H = ctxH(c); const a = c.args; const start = a[0] && !a[0].startsWith('-') ? a[0] : '.'; const ni = a.indexOf('-name'), ti = a.indexOf('-type'); const pat = ni >= 0 ? a[ni + 1] : null, ty = ti >= 0 ? a[ti + 1] : null; const abs = E.path(S, start); const out = [], errs = []; for (const k of FS.tree(S.L, H, abs).sort()) { const n = FS.get(S.L, H, k); const par = FS.get(S.L, H, k.replace(/\/[^/]+$/, '') || '/'); if (k !== abs && par && !X.can(H, c.u, par, 4)) { const pk = k.replace(/\/[^/]+$/, ''); if (!errs.includes(`find: '${pk}': Permission denied`)) errs.push(`find: '${pk}': Permission denied`); continue; } if (pat && !globMatch(pat, k.split('/').pop())) continue; if (ty && (ty === 'd') !== (n.t === 'd')) continue; out.push(start === '.' ? '.' + k.slice(S.cwd.length) : start.replace(/\/$/, '') + k.slice(abs.length)); } return { out: out.join('\n'), err: errs.join('\n') || null }; };
C.du = c => { const S = c.S, H = ctxH(c), { f, rest } = flags(c.args, {}); const outs = []; for (const p of rest.length ? rest : ['.']) { const abs = E.path(S, p); const n = FS.get(S.L, H, abs); if (!n) return { err: `du: cannot access '${p}': No such file or directory`, code: 1 }; if (!X.can(H, c.u, n, 4) || !X.can(H, c.u, n, 1)) { outs.push(`du: cannot read directory '${p}': Permission denied`); continue; } let sz = FS.size(S.L, H, abs); for (const cl of Object.values(H.pg)) { if (cl.live && abs === cl.data + '/pg_wal') sz = PG.walBytes(cl); else if (cl.live && (abs === cl.data || cl.data.startsWith(abs + '/'))) sz += Object.values(cl.live.dbs).reduce((a, d) => a + d.mb * 1048576, 0) + PG.walBytes(cl); } outs.push(`${f['-h'] ? X.human(sz) : Math.ceil(sz / 1024)}\t${p}`); } return { out: outs.join('\n') }; };
E.disk = (S) => { const H = HOST(S); let data = 0; for (const cl of Object.values(H.pg)) { const st = cl.live || PG.dataLive(S.L, H, cl.data); if (st) data += Object.values(st.dbs).reduce((a, d) => a + d.mb, 0) / 1024 + (cl.live ? PG.walBytes(cl) / 1073741824 : 0.2); } return { root: H.disk.base, data: data + 0.05, dataSize: H.disk.data }; };
C.df = c => { const H = ctxH(c), d = E.disk(c.S), h = c.args.some(a => /h/.test(a)); const row = (fs, size, used, mnt) => { const av = size - used; const f2 = v => h ? (v >= 1000 ? (v / 1024).toFixed(1) + 'T' : v < 10 ? v.toFixed(1) + 'G' : Math.round(v) + 'G') : String(Math.round(v * 1048576)); return `${fs.padEnd(37)} ${f2(size).padStart(5)} ${f2(used).padStart(5)} ${f2(av).padStart(5)} ${String(Math.ceil(used / size * 100)).padStart(3)}% ${mnt}`; }; return { out: [`Filesystem                             ${h ? ' Size  Used Avail' : '1K-blocks Used Available'} Use% Mounted on`, row('udev', 15.6, 0, '/dev'), row('/dev/sda1', H.disk.root, d.root, '/'), row('tmpfs', 3.2, 0.01, '/run'), row('/dev/sdb1', d.dataSize, d.data, '/var/lib/postgresql'), row('repo01.aurora-sport.fr:/srv/pgsauve', 4096, 1288, '/mnt/pgsauve')].join('\n') }; };
C.ss = c => { const H = ctxH(c); const rows = ['State  Recv-Q Send-Q Local Address:Port  Peer Address:Port Process', 'LISTEN 0      128          0.0.0.0:22         0.0.0.0:*']; for (const cl of Object.values(H.pg)) if (cl.running) for (const a of PG.listen(cl)) { const ad = a === '*' ? '0.0.0.0' : a === 'localhost' ? '127.0.0.1' : a; rows.push(`LISTEN 0      ${String(PG.setting(cl, 'max_connections')).padEnd(6)} ${(ad + ':' + cl.port).padStart(16)}         0.0.0.0:*    ${c.u === 'root' ? `users:(("postgres",pid=${cl.pid},fd=6))` : ''}`); if (a === '*' || a === 'localhost') rows.push(`LISTEN 0      ${String(PG.setting(cl, 'max_connections')).padEnd(6)} ${((a === '*' ? '[::]' : '[::1]') + ':' + cl.port).padStart(16)}            [::]:*    ${c.u === 'root' ? `users:(("postgres",pid=${cl.pid},fd=7))` : ''}`); } return { out: rows.join('\n') }; };
C.ping = c => { const t = c.args.filter(a => !a.startsWith('-')).pop(); const H = X.byAddr(c.S.L, t); if (!H) return { err: `ping: ${t}: Name or service not known`, code: 2 }; return { out: `PING ${t} (${H.ip}) 56(84) bytes of data.\n64 bytes from ${H.name}.aurora-sport.fr (${H.ip}): icmp_seq=1 ttl=63 time=${H.ip.startsWith('10.60') ? '6.41' : '0.412'} ms\n\n--- ${t} ping statistics ---\n1 packets transmitted, 1 received, 0% packet loss, time 0ms` }; };
C.ssh = c => {
  const S = c.S, L = S.L, a = c.args.filter(x => !/^-[46AqTtv]$/.test(x)); const dest = a[0]; if (!dest) return { err: 'usage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] [-B bind_interface] [-b bind_address]\n           [-c cipher_spec] [-D [bind_address:]port] [-E log_file]\n           destination [command [argument ...]]', code: 255 };
  const m = /^(?:(\w+)@)?([\w.-]+)$/.exec(dest), T0 = m && X.byAddr(L, m[2]); if (!T0) return { err: `ssh: Could not resolve hostname ${dest}: Name or service not known`, code: 255 };
  const user = m[1] || c.u; if (c.u !== 'quentin' || user !== 'quentin' || T0.kind !== 'linux') return { err: `${user}@${T0.name}: Permission denied (publickey).`, code: 255 };
  if (a.length < 2) return { err: `(simulation) Chaque serveur de la mission a son onglet de terminal : ouvre celui de ${T0.name}. « ssh ${T0.name} commande » exécute une commande à distance.`, code: 255 };
  const R = { L, name: T0.name, home: T0.name, kind: 'linux', stack: [], user: 'quentin', cwd: '/home/quentin', noHelpKey: true, hist: [], vars: {} };
  const r = E.runList(R, a.slice(1).join(' '), {}); if (R.psql) E.psqlQuit(R);
  if (r.ask || R.pend) return { err: '(simulation) commande interactive impossible par ssh ici : utilise l\'onglet du serveur.', code: 1 };
  X.ev(L, 'ssh', { from: S.home, to: T0.name });
  return { out: r.out, code: r.code };
};
C.scp = c => {
  const S = c.S, L = S.L, H = ctxH(c), args = c.args.filter(a => !a.startsWith('-')); if (args.length < 2) return { err: 'usage: scp [-346ABCOpqRrsTv] [-c cipher] [-D sftp_server_path] [-F ssh_config]\n           [-i identity_file] [-J destination] [-l limit] [-o ssh_option]\n           [-P port] [-S program] [-X sftp_option] source ... target', code: 1 };
  const [src, dst] = args, rm = /^(?:(\w+)@)?([\w.-]+):(.*)$/;
  const loc = s => { const m = rm.exec(s); if (!m) return { H, p: E.path(S, s) }; const T0 = X.byAddr(L, m[2]); return T0 ? { H: T0, p: FS.norm(m[3] || '~', (T0.users[m[1] || c.u] || {}).home || '/', (T0.users[m[1] || c.u] || {}).home || '/'), user: m[1] } : { err: `ssh: Could not resolve hostname ${m[2]}: Name or service not known` }; };
  const a = loc(src), b = loc(dst); if (a.err || b.err) return { err: (a.err || b.err) + '\nscp: Connection closed', code: 255 };
  if (c.u !== 'quentin' && (a.H !== H || b.H !== H)) return { err: `${c.u}@${(a.H !== H ? a.H : b.H).name}: Permission denied (publickey).\nscp: Connection closed`, code: 255 };
  const n = FS.get(L, a.H, a.p); if (!n || n.t !== 'f') return { err: `scp: ${src}: No such file or directory`, code: 1 }; if (!X.can(a.H, c.u, n, 4)) return { err: `scp: ${src}: Permission denied`, code: 1 };
  const dn = FS.get(L, b.H, b.p), target = dn && dn.t === 'd' ? b.p + '/' + a.p.split('/').pop() : b.p; const tp = FS.get(L, b.H, target.replace(/\/[^/]+$/, '') || '/');
  if (!tp || !X.can(b.H, c.u, tp, 2)) return { err: `scp: dest open "${target}": Permission denied\nscp: failed to upload file ${src} to ${dst}`, code: 1 };
  const copy = X.clone(n); copy.o = c.u; copy.g = c.u; copy.mt = L.now; FS.put(L, b.H, target, copy);
  const sz = n.sz || (n.b || '').length; X.ev(L, 'scp', { from: a.H.name, to: b.H.name, path: target });
  return { out: `${a.p.split('/').pop().padEnd(40)} 100% ${sz > 1048576 ? (sz / 1048576).toFixed(1) + 'MB' : Math.ceil(sz / 1024) + 'KB'}  ${(38 + sz % 50).toFixed(1)}MB/s   00:00` };
};
C.sed = c => {
  const { f, rest } = flags(c.args, { '-e': 1 }); const inplace = f['-i'] || f['--in-place'] || Object.keys(f).some(k => k.startsWith('-i'));
  const script = f['-e'] || rest.shift(); if (!script) return { err: 'Usage: sed [OPTION]... {script-only-if-no-other-script} [input-file]...', code: 1 };
  const apply = b => { let ls = b.replace(/\n$/, '').split('\n'); for (const cmd of script.split(/;\s*(?=[s\/\d$])/)) { let m; if ((m = /^s(.)(.*?)\1(.*?)\1([gI]*)$/.exec(cmd))) { const re = bre(m[2], f['-E'] || f['-r'], /I/.test(m[4])); const g = new RegExp(re.source, re.flags + (m[4].includes('g') ? 'g' : '')); const rep = m[3].replace(/\\(\d)/g, '$$$1').replace(/&/g, '$$&'); ls = ls.map(l => l.replace(g, rep)); } else if ((m = /^\/(.*)\/d$/.exec(cmd))) { const re = bre(m[1], f['-E']); ls = ls.filter(l => !re.test(l)); } else if ((m = /^(\d+)d$/.exec(cmd))) { ls.splice(+m[1] - 1, 1); } else if ((m = /^\$a\s?\\?(.*)$/.exec(cmd))) { ls.push(m[1]); } else if ((m = /^(\d+)(?:,(\d+))?p$/.exec(cmd))) { ls = ls.slice(+m[1] - 1, +(m[2] || m[1])); } else if ((m = /^\/(.*)\/p$/.exec(cmd))) { const re = bre(m[1], f['-E']); ls = ls.filter(l => re.test(l)); } else return null; } return ls.join('\n') + '\n'; };
  if (!rest.length) { const r = apply(c.stdin || ''); return r == null ? { err: `sed: -e expression #1, char ${script.length}: unknown command: \`${script.slice(-1)}'`, code: 1 } : { out: r.replace(/\n$/, '') }; }
  const outs = []; for (const p of rest) { const r = E.readFile(c.S, c.u, p, 'sed'); if (r.err) return { err: r.err.replace(/^sed: (.*): /, 'sed: can\'t read $1: '), code: 2 }; const nb = apply(r.body); if (nb == null) return { err: `sed: -e expression #1, char ${script.length}: unknown command: \`${script.slice(-1)}'`, code: 1 }; if (inplace) { const dir = FS.get(c.S.L, ctxH(c), r.abs.replace(/\/[^/]+$/, '')); if (!X.can(ctxH(c), c.u, dir, 2)) return { err: `sed: couldn't open temporary file ${r.abs.replace(/\/[^/]+$/, '')}/sedXYZ123: Permission denied`, code: 4 }; r.node.b = nb; r.node.mt = c.S.L.now; E.onWrite(c.S, r.abs); } else outs.push(nb.replace(/\n$/, '')); }
  return { out: outs.join('\n') };
};
C.exit = c => E.leave(c.S);
C.logout = C.exit;
E.leave = S => { if (S.stack.length) { const p = S.stack.pop(); S.user = p.user; S.cwd = p.cwd; return { out: 'logout' }; } return { out: 'logout\n(simulation) Session fermée puis rouverte : tu es de nouveau connecté.' }; };
C.sudo = c => {
  const S = c.S, H = ctxH(c);
  if (c.u !== 'root' && !((H.users[c.u] || {}).groups || []).includes('sudo')) return { err: `${c.u} is not in the sudoers file.`, code: 1 };
  let a = c.args.slice(), user = 'root', login = false;
  while (a.length && a[0].startsWith('-')) { const o = a.shift(); if (o === '-u') user = a.shift(); else if (o === '-i') login = true; else if (o === '-iu' || o === '-ui') { login = true; user = a.shift(); } else if (/^-u\w+/.test(o)) user = o.slice(2); else if (o === '-s' || o === '-E' || o === '-H') { if (o === '-s') login = true; } else return { err: `sudo: invalid option -- '${o.replace(/^-+/, '')}'\nusage: sudo -h | -K | -k | -V`, code: 1 }; }
  if (!H.users[user]) return { err: `sudo: unknown user ${user}\nsudo: error initializing audit plugin sudoers_audit`, code: 1 };
  if (!a.length) { if (!login) return { err: 'usage: sudo -h | -K | -k | -V\nusage: sudo -v [-ABkNnS] [-g group] [-h host] [-p prompt] [-u user]\nusage: sudo -l [-ABkNnS] [-g group] [-h host] [-p prompt] [-U user]\n            [-u user] [command [arg ...]]', code: 1 }; S.stack.push({ user: S.user, cwd: S.cwd }); S.user = user; S.cwd = (H.users[user] || {}).home || '/'; return {}; }
  if (a[0] === 'su') { const rest = a.slice(1).filter(x => x !== '-' && x !== '-l'); const tu = rest[0] || 'root'; if (!H.users[tu]) return { err: `su: user ${tu} does not exist or the user entry does not contain all the required fields`, code: 1 }; S.stack.push({ user: S.user, cwd: S.cwd }); S.user = tu; S.cwd = (H.users[tu] || {}).home || '/'; return {}; }
  if (a[0] === 'nano') return { err: 'sudo: nano: (simulation) ouvre l\'éditeur avec « nano fichier » après « sudo -iu postgres » ou « sudo -i ».', code: 1 };
  if (login) { const r = E.runArgv(S, ['bash', '-c', a.join(' ')], c.stdin, user, c.o); return r; }
  return E.runArgv(S, a, c.stdin, user, c.o);
};
C.bash = c => { if (c.args[0] === '-c') { const S = c.S; const save = S.user; S.user = c.u; const r = E.runList(S, c.args.slice(1).join(' '), {}); S.user = save; return r; } return {}; };
C.su = c => { const tu = c.args.filter(x => x !== '-' && x !== '-l')[0] || 'root'; if (c.u === 'root') { c.S.stack.push({ user: c.S.user, cwd: c.S.cwd }); c.S.user = tu; c.S.cwd = (ctxH(c).users[tu] || {}).home || '/'; return {}; } return E.ask(c.S, 'Password: ', () => ({ out: 'su: Authentication failure' }), true); };

// =====================================================================================================  services, paquets, clusters Debian
const clOf = (H, ver, name = 'main') => H.pg[ver + '/' + name];
const unitCl = (H, u) => { const m = /^postgresql@(\d+)-(\w+)(\.service)?$/.exec(u || ''); return m ? clOf(H, +m[1], m[2]) : null; };
const ago = (L, t) => { const s = Math.max(1, Math.round((L.now - t) / 1000)); if (s < 60) return `${s}s ago`; if (s < 3600) return `${Math.floor(s / 60)}min ago`; if (s < 86400) return `${Math.floor(s / 3600)}h ${Math.floor(s % 3600 / 60)}min ago`; return `${Math.floor(s / 86400)} days ago`; };
const journal = (S, unit, line) => { const H = HOST(S); (H.journal = H.journal || {})[unit] = ((H.journal || {})[unit] || []).concat(`${F.jd(S.L.now)} ${H.name} ${line}`).slice(-80); };
const clStart = (S, cl, via) => {
  const H = HOST(S), u = PG.unit(cl);
  journal(S, u, `systemd[1]: Starting ${u}.service - PostgreSQL Cluster ${cl.ver}-${cl.name}...`);
  const r = PG.start(S.L, H, cl);
  if (r.ok) { journal(S, u, `systemd[1]: Started ${u}.service - PostgreSQL Cluster ${cl.ver}-${cl.name}.`); X.ev(S.L, 'start', { host: H.name, ver: cl.ver }); return { ok: true }; }
  const em = `Error: /usr/lib/postgresql/${cl.ver}/bin/pg_ctl /usr/lib/postgresql/${cl.ver}/bin/pg_ctl start -D ${cl.data} -l ${cl.log} -s -o  -c config_file="${cl.conf}/postgresql.conf"  exited with status 1: \n${r.err}\npg_ctl: could not start server\nExamine the log output.`;
  journal(S, u, `postgresql@${cl.ver}-${cl.name}[${X.pid(S.L)}]: ${em.split('\n')[0]}`); r.err.split('\n').forEach(l => journal(S, u, `postgresql@${cl.ver}-${cl.name}[${X.pid(S.L)}]: ${l}`));
  journal(S, u, `systemd[1]: ${u}.service: Can't open PID file /run/postgresql/${cl.ver}-${cl.name}.pid (yet?) after start: No such file or directory`); journal(S, u, `systemd[1]: ${u}.service: Failed with result 'protocol'.`); journal(S, u, `systemd[1]: Failed to start ${u}.service - PostgreSQL Cluster ${cl.ver}-${cl.name}.`);
  H.svc[u] = Object.assign(H.svc[u] || {}, { active: 'failed', since: S.L.now });
  X.ev(S.L, 'startfail', { host: H.name, ver: cl.ver });
  return { ok: false, out: via === 'pg' ? em : `Job for ${u}.service failed because the service did not take the steps required by its unit configuration.\nSee "systemctl status ${u}.service" and "journalctl -xeu ${u}.service" for details.` };
};
const clStop = (S, cl) => { const H = HOST(S), u = PG.unit(cl); journal(S, u, `systemd[1]: Stopping ${u}.service - PostgreSQL Cluster ${cl.ver}-${cl.name}...`); PG.stop(S.L, H, cl); journal(S, u, `systemd[1]: ${u}.service: Deactivated successfully.`); journal(S, u, `systemd[1]: Stopped ${u}.service - PostgreSQL Cluster ${cl.ver}-${cl.name}.`); X.ev(S.L, 'stop', { host: H.name, ver: cl.ver }); };
C.systemctl = c => {
  const S = c.S, H = ctxH(c), { rest } = flags(c.args, {}); const [verb, ...units] = rest;
  if (!verb) return { out: '(simulation) précise une action : status, start, stop, restart, reload, enable, disable, is-active' };
  const norm = u => (u || '').replace(/\.service$/, '');
  if (verb === 'list-units' || verb === 'list-unit-files') return { out: Object.entries(H.svc).filter(([k]) => !units[0] || globMatch(norm(units[0]), k)).map(([k, s]) => `${(k + '.service').padEnd(40)} loaded ${s.active.padEnd(8)} ${s.active === 'active' ? 'running' : s.active === 'failed' ? 'failed' : 'dead'}`).join('\n') };
  if (verb === 'daemon-reload') return c.u === 'root' ? {} : { err: 'Failed to reload daemon: Interactive authentication required.', code: 1 };
  if (!units.length) return { err: `Too few arguments.`, code: 1 };
  const outs = [];
  for (const u0 of units) {
    const u = norm(u0), s = H.svc[u], cl = unitCl(H, u);
    if (verb === 'status') {
      if (!s && !cl) { outs.push(`Unit ${u}.service could not be found.`); continue; }
      if (u === 'postgresql') { outs.push(`● postgresql.service - PostgreSQL RDBMS\n     Loaded: loaded (/usr/lib/systemd/system/postgresql.service; enabled; preset: enabled)\n     Active: active (exited) since ${F.cmd(s.since).replace(/ CET (\d+)$/, ' CET')}; ${ago(S.L, s.since)}\n   Main PID: 1120 (code=exited, status=0/SUCCESS)\n        CPU: 2ms`); continue; }
      if (cl) {
        const st = s.active === 'active' ? `active (running) since ${F.cmd(s.since)}; ${ago(S.L, s.since)}` : s.active === 'failed' ? `failed (Result: protocol) since ${F.cmd(s.since)}; ${ago(S.L, s.since)}` : `inactive (dead) since ${F.cmd(s.since)}; ${ago(S.L, s.since)}`;
        const procs = cl.running ? `   Main PID: ${cl.pid} (postgres)\n      Tasks: ${7 + cl.act.length} (limit: 38331)\n     Memory: ${cl.ver >= 17 ? '191.4M' : '180M'} (peak: 214.0M)\n        CPU: 2min 41.322s\n     CGroup: /system.slice/system-postgresql.slice/${u}.service\n             ├─${cl.pid} /usr/lib/postgresql/${cl.ver}/bin/postgres -D ${cl.data} -c config_file=${cl.conf}/postgresql.conf\n             ├─${cl.pid + 3} "postgres: ${cl.ver}/main: checkpointer "\n             ├─${cl.pid + 4} "postgres: ${cl.ver}/main: background writer "\n` + (cl.mode === 'primary' ? `             ├─${cl.pid + 5} "postgres: ${cl.ver}/main: walwriter "\n             ├─${cl.pid + 6} "postgres: ${cl.ver}/main: autovacuum launcher "\n` + (PG.setting(cl, 'archive_mode') !== 'off' ? `             ├─${cl.pid + 8} "postgres: ${cl.ver}/main: archiver last was ${cl.arch.last || ''}"\n` : '') : `             ├─${cl.pid + 2} "postgres: ${cl.ver}/main: startup recovering ${X.walName(cl.live.tli, cl.live.lsn)}"\n` + (cl.recv && cl.recv.status === 'streaming' ? `             ├─${cl.recv.pid} "postgres: ${cl.ver}/main: walreceiver streaming ${X.lsn(cl.live.lsn)}"\n` : '')) + `             └─${cl.pid + 7} "postgres: ${cl.ver}/main: logical replication launcher "\n` : '';
        outs.push(`${s.active === 'active' ? '●' : s.active === 'failed' ? '×' : '○'} ${u}.service - PostgreSQL Cluster ${cl.ver}-${cl.name}\n     Loaded: loaded (/usr/lib/systemd/system/postgresql@.service; enabled-runtime; preset: enabled)\n     Active: ${st}\n   Duration: ${cl.running ? ago(S.L, s.since).replace(' ago', '') : '0s'}\n    Process: ${cl.pid - 4} ExecStart=/usr/bin/pg_ctlcluster --skip-systemctl-redirect ${cl.ver}-${cl.name} start (code=exited, status=${s.active === 'failed' ? '1/FAILURE' : '0/SUCCESS'})\n` + procs + '\n' + ((H.journal || {})[u] || []).slice(-8).join('\n'));
        continue;
      }
      outs.push(`${s.active === 'active' ? '●' : '○'} ${u}.service\n     Loaded: loaded (/usr/lib/systemd/system/${u}.service; ${s.enabled ? 'enabled' : 'disabled'}; preset: enabled)\n     Active: ${s.active === 'active' ? 'active (running)' : 'inactive (dead)'} since ${F.cmd(s.since)}; ${ago(S.L, s.since)}`);
      continue;
    }
    if (verb === 'is-active') { outs.push(s ? s.active : 'inactive'); continue; }
    if (verb === 'is-enabled') { outs.push(s ? (s.enabled ? (cl ? 'enabled-runtime' : 'enabled') : 'disabled') : 'not-found'); continue; }
    if (!s && !cl) return { err: `Failed to ${verb} ${u}.service: Unit ${u}.service not found.`, code: 5 };
    if (c.u !== 'root') return { err: `Failed to ${verb} ${u}.service: Interactive authentication required.\nSee system logs and 'systemctl status ${u}.service' for details.`, code: 1 };
    const clusters = u === 'postgresql' ? Object.values(H.pg) : cl ? [cl] : [];
    if (!clusters.length) { if (verb === 'enable') s.enabled = true; if (verb === 'disable') s.enabled = false; if (verb === 'restart' || verb === 'start') { s.active = 'active'; s.since = S.L.now; } if (verb === 'stop') { s.active = 'inactive'; s.since = S.L.now; } continue; }
    for (const k of clusters) {
      if (verb === 'start') { if (!k.running) { const r = clStart(S, k); if (!r.ok) outs.push(r.out); } }
      else if (verb === 'stop') clStop(S, k);
      else if (verb === 'restart') { if (k.running) clStop(S, k); const r = clStart(S, k); if (!r.ok) outs.push(r.out); }
      else if (verb === 'reload') { if (!k.running) return { err: `${PG.unit(k)}.service is not active, cannot reload.`, code: 1 }; PG.reload(S.L, H, k); journal(S, PG.unit(k), `systemd[1]: Reloading ${PG.unit(k)}.service - PostgreSQL Cluster ${k.ver}-${k.name}...`); journal(S, PG.unit(k), `systemd[1]: Reloaded ${PG.unit(k)}.service - PostgreSQL Cluster ${k.ver}-${k.name}.`); X.ev(S.L, 'reload', { host: H.name, ver: k.ver }); }
      else if (verb === 'enable' || verb === 'disable') { s.enabled = verb === 'enable'; if (verb === 'enable') outs.push(`Created symlink '/etc/systemd/system/multi-user.target.wants/${u}.service' → '/usr/lib/systemd/system/postgresql@.service'.`); }
      else return { err: `Unknown command verb '${verb}'.`, code: 1 };
    }
  }
  return { out: outs.join('\n\n') };
};
C.journalctl = c => { const H = ctxH(c), { f } = flags(c.args, { '-u': 1, '-n': 1, '--since': 1, '-p': 1 }); const u = (f['-u'] || '').replace(/\.service$/, ''); if (c.u !== 'root' && !((H.users[c.u] || {}).groups || []).includes('adm')) return { out: 'Hint: You are currently not seeing messages from other users and the system.\n      Users in groups \'adm\', \'systemd-journal\' can see all messages.\n      Pass -q to turn off this notice.\n-- No entries --' }; const lines = u ? ((H.journal || {})[u] || []) : Object.values(H.journal || {}).flat().sort(); const n = f['-n'] ? +f['-n'] : (f['-e'] || f['-xe'] || f['-xeu'] ? 40 : 200); if (!lines.length) return { out: '-- No entries --' }; return { out: lines.slice(-n).join('\n') + (u && /postgresql@/.test(u) ? '\n(simulation) Les messages du serveur PostgreSQL lui-même sont dans /var/log/postgresql/postgresql-' + u.replace('postgresql@', '') + '.log' : '') }; };
C.pg_lsclusters = c => { const H = ctxH(c), rows = Object.values(H.pg).sort((a, b) => a.ver - b.ver); if (!rows.length) return { out: 'Ver Cluster Port Status Owner Data directory Log file' }; const st = cl => cl.running ? (cl.mode === 'primary' ? 'online' : 'online,recovery') : 'down'; const W = [3, 7, 4, Math.max(6, ...rows.map(r => st(r).length)), 8, Math.max(14, ...rows.map(r => r.data.length))]; const line = a => a.map((x, i) => i < 6 ? String(x).padEnd(W[i]) : x).join(' '); return { out: [line(['Ver', 'Cluster', 'Port', 'Status', 'Owner', 'Data directory', 'Log file']), ...rows.map(r => line([r.ver, r.name, r.port, st(r), 'postgres', r.data, r.log]))].join('\n') }; };
C.pg_ctlcluster = c => {
  const S = c.S, H = ctxH(c), a = c.args.filter(x => !x.startsWith('-')); let ver, name, act; if (/^\d+-\w+$/.test(a[0] || '')) { [ver, name] = a[0].split('-'); act = a[1]; } else [ver, name, act] = a;
  const cl = clOf(H, +ver, name); if (!cl) return { err: `Error: specified cluster '${ver} ${name}' does not exist`, code: 1 };
  if (c.u !== 'root' && c.u !== 'postgres') return { err: `Error: You must run this program as the cluster owner (postgres) or root`, code: 1 };
  if (act === 'start') { if (cl.running) return { err: 'Cluster is already running.', code: 2 }; const r = clStart(S, cl, 'pg'); return r.ok ? {} : { err: r.out, code: 1 }; }
  if (act === 'stop') { if (!cl.running) return { err: 'Cluster is not running.', code: 2 }; clStop(S, cl); return {}; }
  if (act === 'restart') { if (cl.running) clStop(S, cl); const r = clStart(S, cl, 'pg'); return r.ok ? {} : { err: r.out, code: 1 }; }
  if (act === 'reload') { if (!cl.running) return { err: 'pg_ctl: PID file "' + cl.data + '/postmaster.pid" does not exist\nIs server running?', code: 1 }; PG.reload(S.L, H, cl); X.ev(S.L, 'reload', { host: H.name, ver: cl.ver }); return { out: 'server signaled' }; }
  if (act === 'promote') { if (!cl.running || cl.mode === 'primary') return { err: 'pg_ctl: cannot promote server; server is not in standby mode', code: 1 }; PG.promoteNow(S.L, H, cl); X.sync(S.L); X.ev(S.L, 'promote', { host: H.name }); return { out: 'waiting for server to promote.... done\nserver promoted' }; }
  if (act === 'status') return cl.running ? { out: `pg_ctl: server is running (PID: ${cl.pid})\n/usr/lib/postgresql/${cl.ver}/bin/postgres "-D" "${cl.data}" "-c" "config_file=${cl.conf}/postgresql.conf"` } : { out: 'pg_ctl: no server running', code: 3 };
  return { err: 'Usage: /usr/bin/pg_ctlcluster <version> <cluster> <action> [-- <pg_ctl options>]', code: 1 };
};
C.pgbin_pg_ctl = c => {
  const S = c.S, H = ctxH(c), { f, rest } = flags(c.args, { '-D': 1, '-m': 1, '-l': 1, '-o': 1 }); const act = rest[0];
  if (c.u === 'root') return { err: 'pg_ctl: cannot be run as root\nPlease log in (using, e.g., "su") as the (unprivileged) user that will\nown the server process.', code: 1 };
  const D = f['-D'] ? E.path(S, f['-D']) : null; if (!D) return { err: 'pg_ctl: no database directory specified and environment variable PGDATA unset\nTry "pg_ctl --help" for more information.', code: 1 };
  const cl = Object.values(H.pg).find(x => x.data === D);
  if (act === 'start') { if (!FS.get(S.L, H, D + '/postgresql.conf')) return { err: `postgres: could not access the server configuration file "${D}/postgresql.conf": No such file or directory\npg_ctl: could not start server\nExamine the log output.`, code: 1 }; }
  if (!cl || !cl.running || !FS.get(S.L, H, D + '/postmaster.pid')) return act === 'status' ? { out: 'pg_ctl: no server running', code: 3 } : { err: `pg_ctl: PID file "${D}/postmaster.pid" does not exist\nIs server running?`, code: 1 };
  if (act === 'status') return { out: `pg_ctl: server is running (PID: ${cl.pid})\n/usr/lib/postgresql/${cl.ver}/bin/postgres "-D" "${cl.data}" "-c" "config_file=${cl.conf}/postgresql.conf"` };
  if (act === 'promote') { if (cl.mode === 'primary') return { err: 'pg_ctl: cannot promote server; server is not in standby mode', code: 1 }; PG.promoteNow(S.L, H, cl); X.sync(S.L); X.ev(S.L, 'promote', { host: H.name }); return { out: 'waiting for server to promote.... done\nserver promoted' }; }
  if (act === 'stop') { clStop(S, cl); return { out: 'waiting for server to shut down.... done\nserver stopped' }; }
  if (act === 'reload') { PG.reload(S.L, H, cl); return { out: 'server signaled' }; }
  return { err: `pg_ctl: unrecognized operation mode "${act || ''}"\nTry "pg_ctl --help" for more information.`, code: 1 };
};
C.pgbin_pg_controldata = c => {
  const S = c.S, H = ctxH(c), D = E.path(S, c.args.filter(a => !a.startsWith('-'))[0] || ''); const n = FS.get(S.L, H, D);
  if (!n) return { err: `pg_controldata: error: could not open file "${D}/global/pg_control" for reading: No such file or directory`, code: 1 };
  if (!X.can(H, c.u, n, 1)) return { err: `pg_controldata: error: could not open file "${D}/global/pg_control" for reading: Permission denied`, code: 1 };
  const cl = Object.values(H.pg).find(x => x.data === D), st = cl && cl.live || PG.dataLive(S.L, H, D); if (!st) return { err: `pg_controldata: error: could not open file "${D}/global/pg_control" for reading: No such file or directory`, code: 1 };
  const state = cl && cl.running ? (cl.mode === 'primary' ? 'in production' : 'in archive recovery') : FS.get(S.L, H, D + '/backup_label') ? 'in production' : 'shut down';
  const lsn = cl && cl.running ? PG.lsnNow(cl, S.L.now) : st.lsn;
  return { out: `pg_control version number:            ${st.ver >= 18 ? 1800 : 1700}\nCatalog version number:               ${st.ver >= 18 ? 202506291 : 202406281}\nDatabase system identifier:           ${st.sysid}\nDatabase cluster state:               ${state}\npg_control last modified:             ${F.cmd(st.lsnT)}\nLatest checkpoint location:           ${X.lsn(lsn - (lsn % 0x1000) )}\nLatest checkpoint's REDO location:    ${X.lsn(lsn - (lsn % 0x1000) - 0x28)}\nLatest checkpoint's REDO WAL file:    ${X.walName(st.tli, lsn)}\nLatest checkpoint's TimeLineID:       ${st.tli}\nLatest checkpoint's PrevTimeLineID:   ${Math.max(1, st.tli - 1)}\nLatest checkpoint's NextXID:          0:${st.xid}\nTime of latest checkpoint:            ${F.cmd(st.ckpt || st.lsnT)}\nwal_level setting:                    replica\nmax_connections setting:              ${cl ? PG.setting(cl, 'max_connections') : 100}\nData page checksum version:           ${st.checksums ? 1 : 0}` };
};
C.pg_isready = c => { const S = c.S, H = ctxH(c), { f } = flags(c.args, { '-h': 1, '-p': 1, '-U': 1, '-d': 1 }); const host = f['-h'], port = +(f['-p'] || 5432); const T0 = host ? X.byAddr(S.L, host) || (host === 'localhost' ? H : null) : H; const cl = T0 && Object.values(T0.pg).find(x => x.port === port); const where = host ? `${host}:${port}` : `/var/run/postgresql:${port}`; if (!cl || !cl.running || (host && host !== 'localhost' && !PG.listening(T0, cl, T0.ip))) return { out: `${where} - no response`, code: 2 }; return { out: `${where} - accepting connections` }; };
// apt : seul postgresql-<v> et quelques outils sont « installables »
C.apt = C['apt-get'] = c => {
  const S = c.S, H = ctxH(c), a = c.args.filter(x => !x.startsWith('-')), verb = a[0];
  if (verb === 'list' && c.args.includes('--installed')) return { out: 'Listing... Done\n' + Object.entries(H.pkgs).sort().map(([k, v]) => `${k}/trixie${/pgdg/.test(v) ? '-pgdg' : ''},now ${v} ${/common/.test(k) ? 'all' : 'amd64'} [installed]`).join('\n') };
  if (verb === 'policy' || (c.cmd === 'apt-cache' && verb === 'policy')) return { out: a.slice(1).map(p => `${p}:\n  Installed: ${H.pkgs[p] || '(none)'}\n  Candidate: ${/postgresql-18/.test(p) ? X.PGV[18] + '-1.pgdg13+1' : /postgresql-17/.test(p) ? X.PGV[17] + '-1.pgdg13+1' : '1.0'}\n  Version table:\n     ${/postgresql-1[78]/.test(p) ? (/18/.test(p) ? X.PGV[18] : X.PGV[17]) + '-1.pgdg13+1 500\n        500 https://apt.postgresql.org/pub/repos/apt trixie-pgdg/main amd64 Packages' : ''}`).join('\n') };
  if (c.u !== 'root') return { err: `E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)\nE: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?`, code: 100 };
  if (verb === 'update') { S.L.aptUpd = S.L.aptUpd || {}; S.L.aptUpd[H.name] = true; return { out: `Hit:1 http://deb.debian.org/debian trixie InRelease\nHit:2 http://deb.debian.org/debian trixie-updates InRelease\nHit:3 http://security.debian.org/debian-security trixie-security InRelease\n${H.pgdg ? 'Get:4 https://apt.postgresql.org/pub/repos/apt trixie-pgdg InRelease [107 kB]\nGet:5 https://apt.postgresql.org/pub/repos/apt trixie-pgdg/main amd64 Packages [361 kB]\nFetched 468 kB in 1s (512 kB/s)\n' : ''}Reading package lists... Done\nBuilding dependency tree... Done\nReading state information... Done\nAll packages are up to date.` }; }
  if (verb === 'install') {
    const pk = a.slice(1); const out = ['Reading package lists... Done', 'Building dependency tree... Done', 'Reading state information... Done'];
    for (const p of pk) {
      const m = /^postgresql(?:-(\d+))?$/.exec(p);
      if (H.pkgs[p]) { out.push(`${p} is already the newest version (${H.pkgs[p]}).`); continue; }
      if (!m && !/^(postgresql-client-\d+|postgresql-contrib|pgbackrest|htop)$/.test(p)) { out.push(`E: Unable to locate package ${p}`); return { out: out.join('\n'), code: 100 }; }
      const v = m ? +(m[1] || (H.pgdg ? 18 : 17)) : null;
      if (v && !X.PGV[v]) { out.push(`E: Unable to locate package ${p}`); return { out: out.join('\n'), code: 100 }; }
      if (v === 18 && !H.pgdg) { out.push(`E: Unable to locate package ${p}`); return { out: out.join('\n'), code: 100 }; }
      if (!v) { H.pkgs[p] = '1.0'; out.push(`Installing:\n  ${p}\n\nSummary:\n  Upgrading: 0, Installing: 1, Removing: 0, Not Upgrading: 0`); continue; }
      const full = X.PGV[v] + '-1.pgdg13+1';
      out.push(`Installing:\n  postgresql-${v}\n\nInstalling dependencies:\n  libjson-perl  libllvm19  libpq5  libxslt1.1  postgresql-client-${v}  ssl-cert\n\nSuggested packages:\n  postgresql-doc-${v}\n\nSummary:\n  Upgrading: 0, Installing: 7, Removing: 0, Not Upgrading: 0\n  Download size: 48.6 MB\n  Space needed: 214 MB / 31.8 GB available\n`);
      out.push(`Get:1 https://apt.postgresql.org/pub/repos/apt trixie-pgdg/main amd64 libpq5 amd64 ${full} [243 kB]`, `Get:2 https://apt.postgresql.org/pub/repos/apt trixie-pgdg/main amd64 postgresql-client-${v} amd64 ${full} [2,061 kB]`, `Get:3 https://apt.postgresql.org/pub/repos/apt trixie-pgdg/main amd64 postgresql-${v} amd64 ${full} [19.4 MB]`, `Fetched 48.6 MB in 3s (16.2 MB/s)`, `Selecting previously unselected package libpq5:amd64.`, `Setting up libpq5:amd64 (${full}) ...`, `Setting up postgresql-client-${v} (${full}) ...`, `update-alternatives: using /usr/share/postgresql/${v}/man/man1/psql.1.gz to provide /usr/share/man/man1/psql.1.gz (psql.1.gz) in auto mode`, `Setting up postgresql-${v} (${full}) ...`, `Creating new PostgreSQL cluster ${v}/main ...`, `/usr/lib/postgresql/${v}/bin/initdb -D /var/lib/postgresql/${v}/main --auth-local peer --auth-host scram-sha-256 --no-instructions`, 'The files belonging to this database system will be owned by user "postgres".', 'This user must also own the server process.', '', 'The database cluster will be initialized with locale "fr_FR.UTF-8".', 'The default database encoding has accordingly been set to "UTF8".', 'The default text search configuration will be set to "french".', '', v >= 18 ? 'Data page checksums are enabled.' : 'Data page checksums are disabled.', '', `fixing permissions on existing directory /var/lib/postgresql/${v}/main ... ok`, 'creating subdirectories ... ok', 'selecting dynamic shared memory implementation ... posix', 'selecting default "max_connections" ... 100', 'selecting default "shared_buffers" ... 128MB', 'selecting default time zone ... Europe/Paris', 'creating configuration files ... ok', 'running bootstrap script ... ok', 'performing post-bootstrap initialization ... ok', 'syncing data to disk ... ok', 'Processing triggers for man-db (2.13.1-1) ...', 'Processing triggers for libc-bin (2.41-12) ...');
      const cl = PG.install(S.L, H, v, {}); X.tick(S.L, 25); clStart(S, cl); journal(S, 'postgresql', 'systemd[1]: Finished postgresql.service - PostgreSQL RDBMS.');
      X.ev(S.L, 'install', { host: H.name, v });
    }
    return { out: out.join('\n') };
  }
  return { err: `E: Invalid operation ${verb || ''}`, code: 100 };
};
C['apt-cache'] = c => C.apt(Object.assign({}, c, { cmd: 'apt-cache' }));
C.dpkg = c => { const H = ctxH(c); if (c.args[0] !== '-l') return { err: 'dpkg: (simulation) seule l\'option -l est disponible ici.', code: 2 }; const pat = c.args[1]; return { out: 'Desired=Unknown/Install/Remove/Purge/Hold\n| Status=Not/Inst/Conf-files/Unpacked/halF-conf/Half-inst/trig-aWait/Trig-pend\n|/ Err?=(none)/Reinst-required (Status,Err: uppercase=bad)\n||/ Name                      Version              Architecture Description\n+++-=========================-====================-============-=================================\n' + Object.entries(H.pkgs).filter(([k]) => !pat || globMatch(pat, k)).sort().map(([k, v]) => `ii  ${k.padEnd(25)} ${v.padEnd(20)} ${(/common/.test(k) ? 'all' : 'amd64').padEnd(12)} ${/^postgresql-\d+$/.test(k) ? 'The World\'s Most Advanced Open Source Relational Database' : /client/.test(k) ? 'front-end programs for PostgreSQL ' + k.split('-').pop() : '…'}`).join('\n') }; };

// =====================================================================================================  outils clients PostgreSQL
const pgConnOpts = (c, spec = {}) => { const r = flags(c.args, Object.assign({ '-U': 1, '-d': 1, '-h': 1, '-p': 1, '-f': 1, '-c': 1, '-F': 1, '-j': 1, '-n': 1, '-t': 1, '-D': 1, '-X': 1, '-S': 1, '-l': 1, '-v': 1, '-Z': 1, '-O': 1, '--format': 1, '--file': 1, '--dbname': 1, '--host': 1, '--username': 1, '--port': 1, '--jobs': 1, '--slot': 1, '--label': 1, '--checkpoint': 1, '--wal-method': 1, '--set': 1 }, spec)); const f = r.f; return Object.assign(r, { host: f['-h'] || f['--host'], port: f['-p'] || f['--port'] || 5432, user: f['-U'] || f['--username'] || c.u, db: f['-d'] || f['--dbname'] }); };
const pgPass = (c, o, db) => { const H = ctxH(c); if (!o.host) return null; const pf = X.pgpass(c.S.L, H, (H.users[c.u] || {}).home + '/.pgpass', o.host, o.port, db, o.user); return pf ? pf.pw : null; };
const withConn = (c, o, prog, run, extra = {}) => {
  const S = c.S, H = ctxH(c);
  const tryConn = pw => { const r = X.connect(S.L, H, Object.assign({ host: o.host, port: o.port, user: o.user, db: o.db, osUser: c.u, pw }, extra)); if (r.need) return E.ask(S, 'Password: ', p => tryConn(p), true); if (r.err) return { out: `${prog}: error: ${r.err}`, code: 1 }; return run(r); };
  return tryConn(pgPass(c, o, o.db || o.user));
};
C.createdb = c => { const o = pgConnOpts(c, { '-O': 1, '-T': 1, '-E': 1 }); const name = o.rest[0]; if (!name) return { err: 'createdb: error: missing database name', code: 1 }; o.db = 'postgres'; return withConn(c, o, 'createdb', r => { const Sx = { L: c.S.L, H: r.P, cl: r.cl, user: o.user, db: 'postgres' }; const res = X.pgExec(Sx, `CREATE DATABASE ${name}${o.f['-O'] ? ' OWNER ' + o.f['-O'] : ''}`); return res.err ? { err: 'createdb: error: database creation failed: ' + res.out.replace(/^ERROR:  /, 'ERROR:  ').split('\n')[0], code: 1 } : {}; }); };
C.dropdb = c => { const o = pgConnOpts(c); const name = o.rest[0]; if (!name) return { err: 'dropdb: error: missing required argument database name', code: 1 }; o.db = 'postgres'; return withConn(c, o, 'dropdb', r => { const res = X.pgExec({ L: c.S.L, H: r.P, cl: r.cl, user: o.user, db: 'postgres' }, `DROP DATABASE ${o.f['--if-exists'] ? 'IF EXISTS ' : ''}${name}`); return res.err ? { err: 'dropdb: error: database removal failed: ' + res.out.split('\n')[0], code: 1 } : {}; }); };
C.vacuumdb = c => {
  const o = pgConnOpts(c); const dbs = o.f['-a'] || o.f['--all'] ? null : [o.db || o.rest[0] || o.user];
  const ao = o.f['-Z'] || o.f['--analyze-only'], stages = o.f['--analyze-in-stages'], an = o.f['-z'] || o.f['--analyze'];
  return withConn(c, Object.assign({}, o, { db: dbs ? dbs[0] : 'postgres' }), 'vacuumdb', r => {
    const list = dbs || Object.values(r.cl.live.dbs).filter(d => d.conn).map(d => d.name); const out = [];
    for (const d of list) { const Sx = { L: c.S.L, H: r.P, cl: r.cl, user: o.user, db: d };
      if (!r.cl.live.dbs[d]) return { err: `vacuumdb: error: connection to server failed: FATAL:  database "${d}" does not exist`, code: 1 };
      if (stages) { for (const [k, t] of [['minimal', 1], ['medium', 10], ['default', '']]) out.push(`vacuumdb: processing database "${d}": Generating ${k} optimizer statistics (${t ? t + ' target' + (t > 1 ? 's' : '') : 'default'})`.replace('(default)', '')); X.pgExec(Sx, 'ANALYZE'); }
      else { out.push(`vacuumdb: ${ao ? 'analyzing' : 'vacuuming'} database "${d}"`); X.pgExec(Sx, ao ? 'ANALYZE' + (o.f['-t'] ? ' ' + o.f['-t'] : '') : `VACUUM${an ? ' (ANALYZE)' : ''}${o.f['-t'] ? ' ' + o.f['-t'] : ''}`); }
    }
    return { out: out.join('\n') };
  });
};
// pg_dump / pg_dumpall / pg_restore
const dumpMeta = (st, db, ver, fmt, o) => ({ pgdump: { fmt, db: db.name, srcVer: ver, full: X.PGFULL(ver), t: o.t, content: X.clone(db), roles: Object.keys(st.roles), schema: o.n || null, table: o.t2 || null } });
C.pg_dump = c => {
  const S = c.S, o = pgConnOpts(c), f = o.f; const fmt = String(f['-F'] || f['--format'] || 'p').charAt(0).toLowerCase(); const file = f['-f'] || f['--file'];
  o.db = o.db || o.rest[0] || o.user;
  if (fmt === 'd' && !file) return { err: 'pg_dump: error: option -F/--format=d requires option -f/--file', code: 1 };
  if (f['-j'] && fmt !== 'd') return { err: 'pg_dump: error: parallel backup only supported by the directory format', code: 1 };
  if (!/^[pcdt]$/.test(fmt)) return { err: `pg_dump: error: invalid output format "${f['-F']}" specified`, code: 1 };
  return withConn(c, o, 'pg_dump', r => {
    const st = r.cl.live, db = st.dbs[o.db], ver = r.cl.ver, H = ctxH(c);
    const cver = Math.max(...Object.keys(H.pkgs).map(k => (/^postgresql-client-(\d+)$/.exec(k) || [])[1] || 0).map(Number)) || ver;
    if (cver < ver) return { err: `pg_dump: error: aborting because of server version mismatch\npg_dump: detail: server version: ${X.PGFULL(ver)}; pg_dump version: ${X.PGFULL(cver)}`, code: 1 };
    const Sx = { L: S.L, H: r.P, cl: r.cl, user: o.user, db: o.db };
    for (const [k, rel] of Object.entries(db.rels)) { if (!X.hasPriv(st, o.user, db.schemas[k.split('.')[0]], 'n', 'U', ver)) return { err: `pg_dump: error: query failed: ERROR:  permission denied for schema ${k.split('.')[0]}\npg_dump: detail: Query was: LOCK TABLE ${k} IN ACCESS SHARE MODE`, code: 1 }; if (!X.hasPriv(st, o.user, rel, 'r', 'r', ver)) return { err: `pg_dump: error: query failed: ERROR:  permission denied for table ${k.split('.')[1]}\npg_dump: detail: Query was: LOCK TABLE ${k} IN ACCESS SHARE MODE`, code: 1 }; }
    void Sx;
    X.tick(S.L, db.mb / 90);
    const meta = dumpMeta(st, db, cver, fmt, { t: S.L.now, n: f['-n'], t2: f['-t'] });
    const verbose = f['-v'] || f['--verbose'] ? ['pg_dump: last built-in OID is 16383', 'pg_dump: reading extensions', 'pg_dump: identifying extension members', 'pg_dump: reading schemas', 'pg_dump: reading user-defined tables', 'pg_dump: reading user-defined functions', 'pg_dump: reading user-defined types', 'pg_dump: reading default privileges', 'pg_dump: reading table inheritance information', 'pg_dump: finding the columns and types of table "vente.billet"', 'pg_dump: flagging indexes in partitioned tables', 'pg_dump: reading indexes', 'pg_dump: reading constraints', 'pg_dump: reading triggers', 'pg_dump: reading policies', 'pg_dump: saving encoding = UTF8', 'pg_dump: saving "standard_conforming_strings = on"', 'pg_dump: saving "search_path = "', ...Object.keys(db.rels).map(k => `pg_dump: dumping contents of table "${k}"`)] : [];
    X.ev(S.L, 'pgdump', { host: H.name, from: r.P.name, db: o.db, fmt, file: file || null });
    if (!file) { if (fmt !== 'p') return { out: '', err: (verbose.join('\n') ? verbose.join('\n') + '\n' : '') + '(simulation) archive binaire envoyée sur la sortie standard : utilise -f fichier ou une redirection.', meta }; return { out: `--\n-- PostgreSQL database dump\n--\n\n\\restrict ${X.scram(o.db, 'r').slice(20, 52)}\n\n-- Dumped from database version ${X.PGFULL(ver)}\n-- Dumped by pg_dump version ${X.PGFULL(cver)}\n\nSET statement_timeout = 0;\nSET client_encoding = 'UTF8';\n…\n(simulation) ${Object.keys(db.rels).length} tables, ${Math.round(db.mb)} Mo de données en COPY`, err: verbose.join('\n') || null, meta }; }
    const fp = E.path(S, file), dir = fp.replace(/\/[^/]+$/, '') || '/', dn = FS.get(S.L, H, dir);
    if (!dn) return { err: `pg_dump: error: could not open output file "${file}": No such file or directory`, code: 1 };
    if (!X.can(H, c.u, dn, 2) || (FS.get(S.L, H, fp) && !X.can(H, c.u, FS.get(S.L, H, fp), 2))) return { err: (verbose.length ? verbose.join('\n') + '\n' : '') + `pg_dump: error: could not open output file "${file}": Permission denied`, code: 1 };
    const g = c.u === 'root' ? 'root' : c.u;
    if (fmt === 'd') { if (FS.get(S.L, H, fp) && FS.kids(S.L, H, fp).length) return { err: `pg_dump: error: could not create directory "${file}": File exists`, code: 1 }; FS.dir(S.L, H, fp, c.u, g, 0o700); FS.file(S.L, H, fp + '/toc.dat', '', c.u, g, 0o600, { sz: 41231, meta }); Object.keys(db.rels).forEach((k, i) => FS.file(S.L, H, fp + `/${3400 + i * 3}.dat.gz`, '', c.u, g, 0o600, { sz: Math.round(db.rels[k].mb * 1048576 * 0.21) })); }
    else FS.file(S.L, H, fp, '', c.u, g, 0o644, { sz: Math.round(db.mb * 1048576 * (fmt === 'p' ? 1.1 : 0.21)), meta });
    E.onWrite(S, fp);
    return { out: verbose.join('\n') };
  });
};
const dumpallText = (st, ver, rolesOnly) => {
  const lines = ['--', '-- PostgreSQL database cluster dump', '--', '', `\\restrict ${X.scram('all', 'r').slice(20, 52)}`, '', 'SET default_transaction_read_only = off;', '', "SET client_encoding = 'UTF8';", 'SET standard_conforming_strings = on;', '', '--', '-- Roles', '--', ''];
  const roles = Object.values(st.roles).sort((a, b) => a.name.localeCompare(b.name));
  for (const r of roles) { lines.push(`CREATE ROLE ${r.name};`); lines.push(`ALTER ROLE ${r.name} WITH ${r.super ? 'SUPERUSER' : 'NOSUPERUSER'} ${r.inherit ? 'INHERIT' : 'NOINHERIT'} ${r.createrole ? 'CREATEROLE' : 'NOCREATEROLE'} ${r.createdb ? 'CREATEDB' : 'NOCREATEDB'} ${r.login ? 'LOGIN' : 'NOLOGIN'} ${r.repl ? 'REPLICATION' : 'NOREPLICATION'} ${r.bypass ? 'BYPASSRLS' : 'NOBYPASSRLS'}${r.conn >= 0 ? ' CONNECTION LIMIT ' + r.conn : ''}${r.pw ? ` PASSWORD '${r.pw.hash}'` : ''};`); }
  for (const r of roles) for (const [k, v] of Object.entries(r.cfg || {})) lines.push(`ALTER ROLE ${r.name} SET ${k} TO '${v}';`);
  lines.push('', '--', '-- Role memberships', '--', '');
  for (const r of roles) for (const g of r.in || []) lines.push(`GRANT ${g} TO ${r.name} WITH INHERIT TRUE GRANTED BY postgres;`);
  lines.push('', '', '', '', `\\unrestrict ${X.scram('all', 'r').slice(20, 52)}`, '', '--', '-- PostgreSQL database cluster dump complete', '--', '');
  void ver; void rolesOnly;
  return lines.join('\n');
};
C.pg_dumpall = c => {
  const S = c.S, o = pgConnOpts(c); const g = o.f['-g'] || o.f['--globals-only'] || o.f['-r'] || o.f['--roles-only'];
  if (!g) return { err: '(simulation) pg_dumpall complet non simulé ici : utilise --globals-only (-g) pour les rôles, et pg_dump -Fc pour chaque base.', code: 1 };
  o.db = o.db || 'postgres';
  return withConn(c, o, 'pg_dumpall', r => {
    const st = r.cl.live; if (!(st.roles[o.user] || {}).super) return { err: `pg_dumpall: error: query failed: ERROR:  permission denied for table pg_authid\npg_dumpall: detail: Query was: SELECT oid, rolname, rolsuper, rolinherit, rolcreaterole, rolcreatedb, rolcanlogin, rolconnlimit, rolpassword, rolvaliduntil, rolreplication, rolbypassrls, pg_catalog.shobj_description(oid, 'pg_authid') as rolcomment, rolname = current_user AS is_current_user FROM pg_authid WHERE rolname !~ '^pg_' ORDER BY 2`, code: 1 };
    const text = dumpallText(st, r.cl.ver); const meta = { globals: { roles: X.clone(st.roles) } };
    X.ev(S.L, 'dumpall', { host: ctxH(c).name, file: o.f['-f'] || o.f['--file'] || null });
    const file = o.f['-f'] || o.f['--file'];
    if (!file) return { out: text, meta };
    const w = E.writeFile(S, c.u, file, text, false, meta); if (w) return { err: w.err.replace('-bash: ', 'pg_dumpall: error: could not open output file "').replace(/: (Permission denied|No such file or directory)$/, '": $1'), code: 1 };
    return {};
  });
};
const tocList = (m) => { const d = m.content, out = [';', `; Archive created at ${F.pglog(m.t).replace(/\.\d+ /, ' ')}`, `;     dbname: ${m.db}`, `;     TOC Entries: ${40 + Object.keys(d.rels).length * 4}`, ';     Compression: gzip', `;     Dump Version: ${m.srcVer >= 18 ? '1.16-0' : '1.16-0'}`, `;     Format: ${{ c: 'CUSTOM', d: 'DIRECTORY', t: 'TAR' }[m.fmt]}`, ';     Integer: 4 bytes', ';     Offset: 8 bytes', `;     Dumped from database version: ${m.full}`, `;     Dumped by pg_dump version: ${m.full}`, ';', ';', '; Selected TOC Entries:', ';']; let id = 5; for (const [n, s] of Object.entries(d.schemas)) if (n !== 'public') out.push(`${id++}; 2615 ${16390 + id} SCHEMA - ${n} ${s.owner}`); for (const [k, r] of Object.entries(d.rels)) out.push(`${id++}; 1259 ${16400 + id} TABLE ${k.split('.')[0]} ${k.split('.')[1]} ${r.owner}`); for (const [k, r] of Object.entries(d.seqs || {})) out.push(`${id++}; 1259 ${16400 + id} SEQUENCE ${k.split('.')[0]} ${k.split('.')[1]} ${r.owner}`); for (const k of Object.keys(d.rels)) out.push(`${id + 3000}; 0 ${16400 + id++} TABLE DATA ${k.split('.')[0]} ${k.split('.')[1]} ${d.rels[k].owner}`); for (const k of Object.keys(d.rels)) out.push(`${id + 3100}; 2606 ${16500 + id++} CONSTRAINT ${k.split('.')[0]} ${k.split('.')[1]} ${k.split('.')[1]}_pkey ${d.rels[k].owner}`); for (const [k, r] of Object.entries(d.rels)) if (r.acl) out.push(`${id + 3200}; 0 0 ACL ${k.split('.')[0]} TABLE ${k.split('.')[1]} ${r.owner}`); for (const x of d.dacl) out.push(`${id++ + 3300}; 826 ${16600 + id} DEFAULT ACL ${x.schema || '-'} DEFAULT PRIVILEGES FOR ${x.type === 'S' ? 'SEQUENCES' : 'TABLES'} ${x.owner}`); return out.join('\n'); };
C.pg_restore = c => {
  const S = c.S, H = ctxH(c), o = pgConnOpts(c, { '-I': 1, '-L': 1 }); const f = o.f; const file = o.rest[0];
  if (!file) return { err: 'pg_restore: error: (simulation) indique l\'archive à restaurer (pg_restore lit sinon l\'entrée standard)', code: 1 };
  const rf = E.readFile(S, c.u, file, 'pg_restore'); const n = rf.node || (FS.get(S.L, H, E.path(S, file)) && FS.get(S.L, H, E.path(S, file) + '/toc.dat'));
  if (!n) return { err: rf.err && /Is a directory/.test(rf.err) ? `pg_restore: error: could not open input file "${file}/toc.dat": No such file or directory` : `pg_restore: error: could not open input file "${file}": No such file or directory`, code: 1 };
  if (rf.err && !/Is a directory/.test(rf.err)) return { err: `pg_restore: error: could not open input file "${file}": Permission denied`, code: 1 };
  const m = n.meta && n.meta.pgdump;
  if (!m) return { err: n.meta && n.meta.globals || /^--/.test(n.b || '') ? 'pg_restore: error: input file appears to be a text format dump. Please use psql.' : `pg_restore: error: input file does not appear to be a valid archive`, code: 1 };
  if (m.fmt === 'p') return { err: 'pg_restore: error: input file appears to be a text format dump. Please use psql.', code: 1 };
  if (f['-l'] || f['--list']) return { out: tocList(m) };
  const target = o.db; if (!target) return { err: '(simulation) sans -d, pg_restore écrit le script SQL sur la sortie standard ; indique la base cible avec -d.', code: 1 };
  const create = f['-C'] || f['--create'], noOwner = f['-O'] || f['--no-owner'], noPriv = f['-x'] || f['--no-privileges'] || f['--no-acl'];
  return withConn(c, o, 'pg_restore', r => {
    const st = r.cl.live; let tdb = create ? m.db : target;
    const out = [], errs = [];
    const v = f['-v'] || f['--verbose'];
    if (create) { if (st.dbs[tdb]) { errs.push(`pg_restore: error: could not execute query: ERROR:  database "${tdb}" already exists\nCommand was: CREATE DATABASE ${tdb} WITH TEMPLATE = template0 ENCODING = 'UTF8' LOCALE_PROVIDER = libc LOCALE = 'fr_FR.UTF-8';`); } else st.dbs[tdb] = PG.newDb(tdb, st.roles[m.content.owner] ? m.content.owner : o.user, 7.6); if (v) out.push('pg_restore: creating DATABASE "' + tdb + '"', 'pg_restore: connecting to new database "' + tdb + '"'); }
    const D = st.dbs[tdb]; if (!D) return { err: `pg_restore: error: connection to server failed: FATAL:  database "${tdb}" does not exist`, code: 1 };
    if (v) out.unshift('pg_restore: connecting to database for restore');
    const src = X.clone(m.content);
    const own = (x) => { if (noOwner) return o.user; if (!st.roles[x]) { errs.push(`pg_restore: error: could not execute query: ERROR:  role "${x}" does not exist`); return o.user; } return x; };
    for (const [nm, sc] of Object.entries(src.schemas)) { if (nm === 'public') continue; if (D.schemas[nm]) { errs.push(`pg_restore: error: could not execute query: ERROR:  schema "${nm}" already exists\nCommand was: CREATE SCHEMA ${nm};`); continue; } if (v) out.push(`pg_restore: creating SCHEMA "${nm}"`); const ow = own(sc.owner); if (!st.roles[sc.owner] && !noOwner) errs[errs.length - 1] += `\nCommand was: ALTER SCHEMA ${nm} OWNER TO ${sc.owner};`; D.schemas[nm] = { owner: ow, acl: noPriv ? null : sc.acl }; }
    for (const [k, rel] of Object.entries(src.rels)) { if (D.rels[k]) { errs.push(`pg_restore: error: could not execute query: ERROR:  relation "${k.split('.')[1]}" already exists\nCommand was: CREATE TABLE ${k} (…);`); continue; } if (v) out.push(`pg_restore: creating TABLE "${k}"`); const ow = own(rel.owner); if (!st.roles[rel.owner] && !noOwner) errs[errs.length - 1] += `\nCommand was: ALTER TABLE ${k} OWNER TO ${rel.owner};`; D.rels[k] = Object.assign(rel, { owner: ow, ana: null, aana: null, avac: null, vac: null, dead: 0 }); if (noPriv) D.rels[k].acl = null; else if (rel.acl) for (const g of Object.keys(rel.acl)) if (g !== 'PUBLIC' && !st.roles[g]) { errs.push(`pg_restore: error: could not execute query: ERROR:  role "${g}" does not exist\nCommand was: GRANT ${g === rel.owner ? 'ALL' : 'SELECT'} ON TABLE ${k} TO ${g};`); delete D.rels[k].acl[g]; } }
    D.seqs = Object.assign(D.seqs || {}, X.clone(src.seqs || {})); for (const s of Object.values(D.seqs)) { if (!st.roles[s.owner] || noOwner) s.owner = o.user; if (noPriv) s.acl = null; else if (s.acl) for (const g of Object.keys(s.acl)) if (!st.roles[g]) delete s.acl[g]; }
    if (!noPriv) D.dacl = src.dacl.filter(x => st.roles[x.owner] && st.roles[x.grantee]);
    D.mb = src.mb; D.owner = create ? D.owner : D.owner;
    if (v) { for (const k of Object.keys(src.rels)) out.push(`pg_restore: processing data for table "${k}"`); out.push('pg_restore: creating CONSTRAINT "vente.billet billet_pkey"', 'pg_restore: creating INDEX "vente.billet_match_id_idx"', 'pg_restore: creating FK CONSTRAINT "vente.acces acces_billet_id_fkey"'); }
    X.tick(S.L, src.mb / (f['-j'] ? 60 * Math.min(4, +f['-j']) : 60));
    X.ev(S.L, 'pgrestore', { host: H.name, to: r.P.name, db: tdb, fromDb: m.db, errors: errs.length, jobs: +(f['-j'] || 1) });
    const msg = out.concat(errs); if (errs.length) msg.push(`pg_restore: warning: errors ignored on restore: ${errs.length}`);
    return { out: msg.join('\n'), code: errs.length ? 1 : 0 };
  });
};
C.pg_basebackup = c => {
  const S = c.S, H = ctxH(c), o = pgConnOpts(c); const f = o.f;
  const fmt = String(f['-F'] || f['--format'] || 'p').charAt(0); const wal = String(f['-X'] || f['--wal-method'] || 'stream').charAt(0);
  const opts = { D: f['-D'] ? E.path(S, f['-D']) : null, Ft: fmt === 't', z: !!(f['-z'] || f['--gzip']), X: { s: 'stream', f: 'fetch', n: 'none' }[wal], P: !!(f['-P'] || f['--progress']), v: !!(f['-v'] || f['--verbose']), fast: /fast/.test(f['-c'] || f['--checkpoint'] || ''), R: !!(f['-R'] || f['--write-recovery-conf']), S: f['-S'] || f['--slot'], C: !!(f['-C'] || f['--create-slot']), host: o.host, port: o.port, user: f['-U'] || f['--username'], l: f['-l'] || f['--label'] };
  if (c.u === 'root' && opts.D && /^\/var\/lib\/postgresql/.test(opts.D)) void 0;
  const go = pw => { const r = PG.basebackup(S.L, H, c.u, Object.assign({}, opts, { pw })); if (r.ask) return E.ask(S, 'Password: ', p => go(p), true); return r.code ? { err: r.out, code: 1 } : { out: r.out }; };
  return go(null);
};
C.pg_verifybackup = c => { const S = c.S, H = ctxH(c), d = c.args.filter(a => !a.startsWith('-'))[0]; if (!d) return { err: 'pg_verifybackup: error: no backup directory specified\npg_verifybackup: hint: Try "pg_verifybackup --help" for more information.', code: 1 }; const r = PG.verify(S.L, H, c.u, E.path(S, d)); return r.code ? { err: r.out, code: 1 } : { out: r.out }; };

// =====================================================================================================  psql
const clientVer = H => Math.max(...Object.keys(H.pkgs).map(k => +((/^postgresql-client-(\d+)$/.exec(k) || [])[1] || 0)), 0);
const psqlArgs = args => {
  const o = { c: [], v: {}, rest: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i], nx = () => args[++i];
    const m = /^(--?[\w-]+)(?:=(.*))?$/.exec(a);
    if (!m || a === '-') { o.rest.push(a); continue; }
    const k = m[1], val = () => m[2] != null ? m[2] : nx();
    if (k === '-c' || k === '--command') o.c.push(val()); else if (k === '-U' || k === '--username') o.user = val(); else if (k === '-d' || k === '--dbname') o.db = val(); else if (k === '-h' || k === '--host') o.host = val(); else if (k === '-p' || k === '--port') o.port = val(); else if (k === '-f' || k === '--file') o.file = val(); else if (k === '-v' || k === '--set' || k === '--variable') { const [kk, vv] = String(val()).split('='); o.v[kk] = vv; }
    else if (/^-[AtxXqlwWa]+$/.test(k) && !k.startsWith('--')) { for (const ch of k.slice(1)) o[ch] = true; } else if (k === '--csv') o.csv = true; else if (k === '--no-psqlrc') o.X = true; else if (k === '--tuples-only') o.t = true; else if (k === '--expanded') o.x = true; else if (k === '--list') o.l = true; else if (k === '--quiet') o.q = true; else o.bad = a;
  }
  if (o.db && /=/.test(o.db)) { const ci = X.conninfo(o.db); o.db = ci.dbname; o.host = o.host || ci.host; o.user = o.user || ci.user; o.port = o.port || ci.port; }
  if (o.rest[0] && !o.db) o.db = o.rest[0]; if (o.rest[1] && !o.user) o.user = o.rest[1];
  return o;
};
C.psql = c => {
  const S = c.S, H = ctxH(c), o = psqlArgs(c.args);
  if (o.bad) return { err: `psql: error: unrecognized option '${o.bad}'\npsql: hint: Try "psql --help" for more information.`, code: 1 };
  const cver = clientVer(H); if (!cver) return { err: '-bash: psql: command not found', code: 127 };
  const user = o.user || c.u, db = o.l ? (o.db || 'postgres') : o.db || user;
  const connect = pw => {
    if (pw == null && o.host) { const pp = X.pgpass(S.L, H, (H.users[c.u] || {}).home + '/.pgpass', o.host, o.port || 5432, db, user); if (pp) pw = pp.pw; }
    const r = X.connect(S.L, H, { host: o.host, port: o.port, user, db, osUser: c.u, pw });
    if (r.need) return E.ask(S, `Password for user ${user}: `, p => connect(p), true);
    if (r.err) return { err: 'psql: error: ' + r.err, code: 2 };
    const self = { pid: X.pid(S.L), type: 'client backend', user, db: r.db, app: 'psql', ip: o.host ? (o.host === 'localhost' ? '127.0.0.1' : H.ip) : null, start: S.L.now, state: 'idle', sc: S.L.now, query: '', wtype: 'Client', wev: 'ClientRead', mine: true };
    r.cl.act.push(self);
    const P = { osUser: c.u, host: o.host, port: o.port || 5432, ip: self.ip, Hs: r.P, cl: r.cl, user, db: r.db, pw, self, buf: '', fmt: { expanded: !!o.x, tuples: !!o.t, unaligned: !!o.A || !!o.csv, sep: o.csv ? ',' : '|' }, timing: false, cver, stop: o.v.ON_ERROR_STOP === '1' || o.v.ON_ERROR_STOP === 'on', quiet: !!o.q };
    X.ev(S.L, 'psql', { host: H.name, server: r.P.name, user, db: r.db, os: c.u });
    if (o.l) { S.psql = P; const out = E.psqlMeta(S, 'l', ''); E.psqlQuit(S); return { out: out.out }; }
    if (o.c.length || o.file) {
      S.psql = P; const outs = [];
      for (const q of o.c) { const r2 = q.trim().startsWith('\\') ? E.psqlMeta(S, q.trim().slice(1).split(/\s+/)[0], q.trim().replace(/^\\\S+\s*/, '')) : E.psqlRun(S, q); if (r2.out) outs.push(r2.out); if (r2.err && P.stop) break; }
      if (o.file) { const r3 = E.psqlFile(S, o.file); if (r3.out) outs.push(r3.out); }
      E.psqlQuit(S); return { out: outs.join('\n').replace(/\n+$/, '') };
    }
    S.psql = P;
    const sv = X.PGFULL(r.cl.ver), cv = X.PGFULL(cver);
    const ssl = o.host && o.host !== 'localhost' ? `SSL connection (protocol: TLSv1.3, cipher: TLS_AES_256_GCM_SHA384, compression: off${cver >= 17 ? ', ALPN: postgresql' : ''})\n` : '';
    return { out: `psql (${cv}${r.cl.ver !== cver || sv !== cv ? `, server ${sv}` : ''})\n${ssl}Type "help" for help.\n` };
  };
  return connect(null);
};
const isSu = S => { const P = S.psql; const R = P.cl.live && P.cl.live.roles[P.user]; return !!(R && R.super); };
E.psqlPrompt = S => { const P = S.psql; const q = X.pgSplit(P.buf); const st = P.tx ? (P.txFail ? '!' : '*') : ''; const ch = q.q === "'" ? "'" : q.q === '"' ? '"' : q.depth > 0 ? '(' : P.buf.trim() ? '-' : '='; return `${P.db}${ch === '=' ? '=' + st : ch}${isSu(S) ? '#' : '>'} `; };
E.psqlSx = S => { const P = S.psql; P.sx = P.sx || {}; return Object.assign(P.sx, { L: S.L, H: P.Hs, cl: P.cl, user: P.setRole || P.user, db: P.db, self: P.self, fmt: P.fmt, ip: P.ip, client: true, cwd: S.cwd, inTx: P.tx, txFailed: P.txFail }); };
E.psqlQuit = S => { const P = S.psql; if (!P) return; P.cl.act = P.cl.act.filter(a => a !== P.self && a.pid !== P.self.pid); S.psql = null; };
E.psqlAlive = S => { const P = S.psql; if (P.cl.running && P.cl.act.some(a => a.pid === P.self.pid)) return null; const lost = 'FATAL:  terminating connection due to administrator command\nserver closed the connection unexpectedly\n\tThis probably means the server terminated abnormally\n\tbefore or while processing the request.\nThe connection to the server was lost. Attempting reset: '; if (P.cl.running) { P.self.pid = X.pid(S.L); P.self.start = S.L.now; P.cl.act.push(P.self); return lost + 'Succeeded.'; } E.psqlQuit(S); return lost + 'Failed.\n(simulation) psql s\'est arrêté : le serveur ne répond plus.'; };
E.psqlRun = (S, sql) => {
  const P = S.psql, lost = E.psqlAlive(S); if (lost) return { out: lost, err: true };
  const Sx = E.psqlSx(S); const r = X.pgExec(Sx, sql); P.tx = Sx.inTx; P.txFail = Sx.txFailed; if (Sx.setRole !== undefined) P.setRole = Sx.setRole;
  if (r.lost) { const l2 = E.psqlAlive(S) || ''; return { out: l2, err: true }; }
  return { out: (r.out || '') + (P.timing ? `\nTime: ${(0.21 + (sql.length % 17) / 10).toFixed(3)} ms` : ''), err: r.err };
};
E.psqlLine = (S, line) => {
  const P = S.psql;
  if (!P.buf.trim() && /^\s*\\/.test(line)) { const t = line.trim().slice(1); const cmd = t.split(/\s+/)[0]; return E.psqlMeta(S, cmd, t.slice(cmd.length).trim()); }
  if (!P.buf.trim() && /^\s*(help|quit|exit)\s*;?\s*$/i.test(line)) { const w = line.trim().replace(/;$/, '').toLowerCase(); if (w === 'help') return { out: 'You are using psql, the command-line interface to PostgreSQL.\nType:  \\copyright for distribution terms\n       \\h for help with SQL commands\n       \\? for help with psql commands\n       \\g or terminate with semicolon to execute query\n       \\q to quit' }; E.psqlQuit(S); return {}; }
  P.buf += (P.buf ? '\n' : '') + line;
  const sp = X.pgSplit(P.buf); P.buf = sp.rest.trim() ? sp.rest : '';
  const outs = []; for (const st of sp.stmts) { const r = E.psqlRun(S, st); if (r.out) outs.push(r.out); if (!S.psql) break; }
  return { out: outs.join('\n') };
};
E.psqlFile = (S, file) => {
  const P = S.psql, H = HOST(S); const r = E.readFile(S, P.osUser, file, 'psql'); if (r.err) return { out: r.err.replace(/^psql: /, 'psql: error: ').replace(/: (No such file|Permission)/, ': $1'), err: true };
  const outs = []; let buf = '', ln = 0, startLn = 1;
  for (const l of r.body.split('\n')) { ln++; if (!buf.trim()) startLn = ln; if (!buf.trim() && /^\\(restrict|unrestrict)\b/.test(l)) continue; if (!buf.trim() && /^\\/.test(l)) { const t = l.trim().slice(1); const res = E.psqlMeta(S, t.split(/\s+/)[0], t.replace(/^\S+\s*/, '')); if (res.out) outs.push(res.out); continue; } buf += (buf ? '\n' : '') + l; const sp = X.pgSplit(buf); buf = sp.rest.trim() ? sp.rest : ''; for (const st of sp.stmts) { const rr = E.psqlRun(S, st); if (rr.out) outs.push(rr.err ? rr.out.split('\n').map((x, i) => i === 0 ? `psql:${file}:${ln}: ${x}` : x).join('\n') : rr.out); if (rr.err && P.stop) return { out: outs.join('\n'), err: true }; } }
  void H; void startLn; X.ev(S.L, 'psqlfile', { host: S.home, file });
  return { out: outs.join('\n') };
};
const PSQL_HELP = `General
  \\copyright             show PostgreSQL usage and distribution terms
  \\q                     quit psql

Informational
  (options: S = show system objects, + = additional detail)
  \\d[S+]                 list tables, views, and sequences
  \\dt[S+] [PATTERN]      list tables
  \\dn[S+] [PATTERN]      list schemas
  \\dp[S]  [PATTERN]      list table, view, and sequence access privileges
  \\ddp    [PATTERN]      list default privileges
  \\drg[S] [PATTERN]      list role grants
  \\du[S+] [PATTERN]      list roles
  \\dx[+]  [PATTERN]      list extensions
  \\l[+]   [PATTERN]      list databases

Formatting
  \\x [on|off|auto]       toggle expanded output (currently ${'%X'})

Connection
  \\c[onnect] {[DBNAME|- USER|- HOST|- PORT|-] | conninfo}
                         connect to new database (currently "%D")
  \\conninfo              display information about current connection
  \\password [USERNAME]   securely change the password for a user

Input/Output
  \\copy ...              perform SQL COPY with data stream to the client host
  \\i FILE                execute commands from file
  \\timing [on|off]       toggle timing of commands (currently off)`;
E.psqlMeta = (S, cmd, arg) => {
  const P = S.psql, L = S.L; const Sx = E.psqlSx(S);
  const lost = cmd !== 'q' && E.psqlAlive(S); if (lost) return { out: lost };
  const show = (m, empty) => { if (!m) return { out: `invalid command \\${cmd}\nTry \\? for help.` }; if (m.none) return { out: m.none }; m.res = X.asTab(m.res); m.res.cols.forEach(c => { c.n = c.n.replace(/_/g, ' '); }); if (!m.res.rows.length && empty) return { out: empty }; return { out: X.psqlTable(m.res, Object.assign({}, P.fmt, { title: m.title })) }; };
  switch (cmd) {
    case 'q': case 'quit': E.psqlQuit(S); return {};
    case '?': return { out: PSQL_HELP.replace('%X', P.fmt.expanded ? 'on' : 'off').replace('%D', P.db) };
    case 'l': case 'l+': case 'list': X.ev(L, 'meta', { host: S.home, m: 'l' }); return show(X.pgMeta(Sx, cmd === 'list' ? 'l' : cmd, arg));
    case 'du': case 'du+': case 'dg': case 'dg+': X.ev(L, 'meta', { host: S.home, m: 'du' }); return show(X.pgMeta(Sx, 'du', arg));
    case 'drg': return show(X.pgMeta(Sx, 'drg', arg));
    case 'dn': case 'dn+': return show(X.pgMeta(Sx, cmd, arg));
    case 'dt': case 'dt+': case 'd': case 'd+': X.ev(L, 'meta', { host: S.home, m: 'dt', arg }); return show(X.pgMeta(Sx, cmd.replace(/^d\+?$/, 'dt'), arg));
    case 'dp': case 'z': X.ev(L, 'meta', { host: S.home, m: 'dp', arg }); return show(X.pgMeta(Sx, 'dp', arg));
    case 'ddp': X.ev(L, 'meta', { host: S.home, m: 'ddp' }); return show(X.pgMeta(Sx, 'ddp', arg));
    case 'dx': return { out: X.psqlTable({ cols: [{ n: 'Name' }, { n: 'Version' }, { n: 'Default version' }, { n: 'Schema' }, { n: 'Description' }], rows: [['plpgsql', '1.0', '1.0', 'pg_catalog', 'PL/pgSQL procedural language']] }, { title: 'List of installed extensions' }) };
    case 'x': { const v = arg.toLowerCase(); P.fmt.expanded = v === 'on' ? true : v === 'off' ? false : v === 'auto' ? false : !P.fmt.expanded; return { out: `Expanded display is ${v === 'auto' ? 'used automatically' : P.fmt.expanded ? 'on' : 'off'}.` }; }
    case 'timing': P.timing = arg ? arg === 'on' : !P.timing; return { out: `Timing is ${P.timing ? 'on' : 'off'}.` };
    case 'conninfo': X.ev(L, 'meta', { host: S.home, m: 'conninfo' }); return { out: P.host ? `You are connected to database "${P.db}" as user "${P.user}" on host "${P.host}" (address "${P.Hs.ip}") at port "${P.port}".\nSSL connection (protocol: TLSv1.3, cipher: TLS_AES_256_GCM_SHA384, compression: off, ALPN: postgresql)` : `You are connected to database "${P.db}" as user "${P.user}" via socket in "/var/run/postgresql" at port "${P.port}".` };
    case 'echo': return { out: arg.replace(/^'(.*)'$/, '$1') };
    case 'c': case 'connect': {
      const [d0, u0] = arg.split(/\s+/).filter(Boolean); const db = d0 && d0 !== '-' ? d0 : P.db, user = u0 && u0 !== '-' ? u0 : P.user;
      const go = pw => { const r = X.connect(L, HOST(S), { host: P.host, port: P.port, user, db, osUser: P.osUser, pw }); if (r.need) return E.ask(S, `Password for user ${user}: `, p => go(p), true); if (r.err) return { out: r.err + '\nPrevious connection kept' }; P.cl.act = P.cl.act.filter(a => a !== P.self); P.db = r.db; P.user = user; P.pw = pw; P.setRole = undefined; P.self = Object.assign({}, P.self, { pid: X.pid(L), db: r.db, user, start: L.now }); P.cl.act.push(P.self); P.sx = null; X.ev(L, 'connect', { host: S.home, db: r.db, user }); return { out: `You are now connected to database "${r.db}" as user "${user}".` }; };
      return go(P.pw);
    }
    case 'password': {
      const who = (arg || P.user).replace(/"/g, '');
      return E.ask(S, `Enter new password for user "${who}": `, p1 => E.ask(S, 'Enter it again: ', p2 => { if (p1 !== p2) return { out: "Passwords didn't match." }; const r = E.psqlRun(S, `ALTER ROLE "${who}" PASSWORD '${p1.replace(/'/g, "''")}'`); return r.err ? { out: r.out } : {}; }, true), true);
    }
    case 'copy': {
      const m = /^(\(.+\)|[\w."]+(?:\s*\([^)]*\))?)\s+(to|from)\s+'?([^'\s]+)'?\s*(.*)$/is.exec(arg);
      if (!m) return { out: '\\copy: parse error at end of line' };
      const Sc = Object.assign({}, Sx, { client: true });
      const r = X.pgCopy(Sc, m[1], m[2].toUpperCase(), m[3], m[4] || '', P.osUser, HOST(S));
      if (r.err && /^could not open/.test(r.out)) return { out: `${m[3]}: ${r.out.replace(/^could not open file "[^"]+" for (writing|reading): /, '')}` };
      return { out: r.out };
    }
    case 'i': case 'include': return E.psqlFile(S, arg);
    case 'h': case 'help': return { out: arg ? `Command:     ${arg.toUpperCase()}\nDescription: (simulation) consulte https://www.postgresql.org/docs/current/sql-${arg.toLowerCase().replace(/\s+/g, '')}.html` : 'Available help:\n  ALTER DEFAULT PRIVILEGES  ALTER ROLE  ALTER SYSTEM  ANALYZE  CHECKPOINT  COPY  CREATE DATABASE\n  CREATE ROLE  DROP ROLE  GRANT  REASSIGN OWNED  REVOKE  SHOW  VACUUM' };
    case 'pset': return { out: `(simulation) \\pset n'est pas simulé ; utilise \\x ou les options -A -t de psql.` };
    case 'restrict': case 'unrestrict': return {};
    case 'g': { const sp = X.pgSplit(P.buf + ';'); P.buf = ''; return { out: sp.stmts.map(s => E.psqlRun(S, s).out).join('\n') }; }
  }
  return { out: `invalid command \\${cmd}\nTry \\? for help.` };
};

// =====================================================================================================  PowerShell 5.1, sqlcmd, SqlServer, dbatools
const psErr = (cmd, msg, line, cat, fq) => `${cmd} : ${msg}\nAt line:1 char:1\n+ ${line}\n+ ${'~'.repeat(Math.min(80, Math.max(3, line.length)))}\n    + CategoryInfo          : ${cat || `NotSpecified: (:) [${cmd}], Exception`}\n    + FullyQualifiedErrorId : ${fq || 'System.Exception,' + cmd}`;
E.psTok = line => {
  const out = []; let i = 0; const n = line.length;
  while (i < n) {
    const c = line[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '#') break;
    if (c === "'" || c === '"') { let j = i + 1, s = ''; while (j < n) { if (line[j] === c) { if (line[j + 1] === c) { s += c; j += 2; continue; } break; } if (c === '"' && line[j] === '`' ) { s += line[j + 1] || ''; j += 2; continue; } s += line[j++]; } out.push({ t: 's', v: s, dq: c === '"' }); i = j + 1; continue; }
    if (c === '{') { let d = 1, j = i + 1; while (j < n && d) { if (line[j] === '{') d++; if (line[j] === '}') d--; j++; } out.push({ t: 'b', v: line.slice(i + 1, j - 1) }); i = j; continue; }
    if (c === '|' || c === ';' || c === ',') { out.push({ t: 'op', v: c }); i++; continue; }
    if (c === '=' && out.length === 1 && out[0].t === 'w' && out[0].v.startsWith('$')) { out.push({ t: 'op', v: '=' }); i++; continue; }
    let s = ''; while (i < n && !/[\s|;,]/.test(line[i])) { if (line[i] === "'" || line[i] === '"') { const q = line[i]; let j = i + 1; while (j < n && line[j] !== q) s += line[j++]; i = j + 1; continue; } s += line[i++]; }
    out.push({ t: 'w', v: s });
  }
  return out;
};
const PSF = E.psFmt = {
  val: v => v == null ? '' : typeof v === 'boolean' ? (v ? 'True' : 'False') : typeof v === 'object' && v.$ ? X.show(v, 'ms').replace(/^(\d{4})-(\d\d)-(\d\d) (\d\d:\d\d:\d\d)\.\d+$/, '$3/$2/$1 $4') : Array.isArray(v) ? '{' + v.join(', ') + '}' : String(v),
  props: o => o._view || Object.keys(o).filter(k => !k.startsWith('_')),
  table: (objs, props) => { const P2 = props || PSF.props(objs[0]); const vals = objs.map(o => P2.map(k => PSF.val(o[k]))); const w = P2.map((k, i) => Math.min(48, Math.max(k.length, ...vals.map(r => r[i].length)))); const num = P2.map((k, i) => objs.every(o => typeof o[k] === 'number' || o[k] == null)); const cell = (s, i) => { s = s.length > w[i] ? s.slice(0, w[i] - 3) + '...' : s; return num[i] ? s.padStart(w[i]) : s.padEnd(w[i]); }; return '\n' + [P2.map((k, i) => num[i] ? k.padStart(w[i]) : k.padEnd(w[i])).join(' '), w.map(x => '-'.repeat(x)).join(' '), ...vals.map(r => r.map(cell).join(' '))].map(l => l.replace(/\s+$/, '')).join('\n') + '\n'; },
  list: (objs, props) => '\n' + objs.map(o => { const P2 = props || PSF.props(o); const w = Math.max(...P2.map(k => k.length)); return P2.map(k => `${k.padEnd(w)} : ${PSF.val(o[k]).split('\n').join('\n' + ' '.repeat(w + 3))}`).join('\n'); }).join('\n\n') + '\n',
  auto: objs => { if (!objs.length) return ''; if (typeof objs[0] !== 'object') return objs.map(String).join('\n'); const P2 = PSF.props(objs[0]); return (objs[0]._fmt === 'table' || (P2.length <= 4 && objs[0]._fmt !== 'list')) ? PSF.table(objs, P2) : PSF.list(objs, P2); },
};
const PSC = E.ps = {};
const psParams = (toks, spec) => { const p = {}, pos = []; for (let i = 0; i < toks.length; i++) { const t = toks[i]; if (t.t === 'w' && /^-[A-Za-z]/.test(t.v)) { const m = /^-([\w]+)(?::(.*))?$/.exec(t.v); const k = Object.keys(spec).find(x => x.toLowerCase() === m[1].toLowerCase()) || Object.keys(spec).find(x => x.toLowerCase().startsWith(m[1].toLowerCase())); if (!k) return { bad: m[1] }; if (spec[k] === 'switch') { p[k] = m[2] == null ? true : !/^\$?false$/i.test(m[2]); continue; } const vals = [toks[++i]]; while (toks[i + 1] && toks[i + 1].t === 'op' && toks[i + 1].v === ',') { i += 2; vals.push(toks[i]); } p[k] = vals.length > 1 ? vals.map(v => v && v.v) : vals[0] && (vals[0].t === 'b' ? { block: vals[0].v } : vals[0].v); continue; } if (t.t === 'op' && t.v === ',') continue; pos.push(t.t === 'b' ? { block: t.v } : t.v); } return { p, pos }; };
E.psRun = (S, line) => {
  if (!line.trim()) return {};
  S.hist.push(line);
  const toks = E.psTok(line); const segs = [[]]; for (const t of toks) { if (t.t === 'op' && t.v === ';') segs.push([]); else segs[segs.length - 1].push(t); }
  const outs = [];
  for (const seg of segs.filter(s => s.length)) {
    let assign = null; if (seg[0].t === 'w' && seg[0].v.startsWith('$') && seg[1] && seg[1].t === 'op' && seg[1].v === '=') { assign = seg[0].v.slice(1); seg.splice(0, 2); }
    const pipe = [[]]; for (const t of seg) { if (t.t === 'op' && t.v === '|') pipe.push([]); else pipe[pipe.length - 1].push(t); }
    let data = null, text = null;
    for (const p of pipe) {
      if (!p.length) return { out: `At line:1 char:${line.indexOf('|') + 2}\n+ ${line}\nAn empty pipe element is not allowed.\n    + CategoryInfo          : ParserError: (:) [], ParentContainsErrorRecordException\n    + FullyQualifiedErrorId : EmptyPipeElement` };
      if (p[0].t === 's' || (p[0].t === 'w' && /^\$/.test(p[0].v) && p.length === 1)) { const v = p[0].t === 's' ? p[0].v : S.vars[p[0].v.slice(1).toLowerCase()]; data = Array.isArray(v) ? v : v == null ? [] : [v]; continue; }
      const name = p[0].v, key = name.toLowerCase(), fn = PSC[E.PSALIAS[key] || key];
      if (!fn) { if (/\.exe$/i.test(name) && PSC[key.replace(/\.exe$/, '')]) { const r = PSC[key.replace(/\.exe$/, '')](S, p.slice(1), data, line); if (r.err) { outs.push(r.err); data = null; break; } data = r.data || null; text = r.text; continue; } outs.push(`${name} : The term '${name}' is not recognized as the name of a cmdlet, function, script file, or operable program. Check the spelling of the name, or if a path was included, verify that the path is correct and try again.\nAt line:1 char:1\n+ ${line}\n+ ${'~'.repeat(name.length)}\n    + CategoryInfo          : ObjectNotFound: (${name}:String) [], CommandNotFoundException\n    + FullyQualifiedErrorId : CommandNotFoundException`); data = null; text = null; break; }
      const r = fn(S, p.slice(1), data, line, name);
      if (r.ask || r.inter) return r;
      if (r.clear) return { clear: true };
      if (r.err) { outs.push(r.err); data = null; text = null; break; }
      data = r.data !== undefined ? r.data : null; text = r.text != null ? r.text : null;
    }
    if (assign) { S.vars[assign.toLowerCase()] = data && data.length === 1 ? data[0] : data; continue; }
    if (text != null) outs.push(text);
    else if (data && data.length) outs.push(PSF.auto(data));
  }
  return { out: outs.join('\n').replace(/^\n+/, '\n') };
};
E.PSALIAS = { dir: 'get-childitem', ls: 'get-childitem', gci: 'get-childitem', cd: 'set-location', sl: 'set-location', pwd: 'get-location', gl: 'get-location', cat: 'get-content', type: 'get-content', gc: 'get-content', cls: 'clear-host', clear: 'clear-host', select: 'select-object', where: 'where-object', '?': 'where-object', ft: 'format-table', fl: 'format-list', sort: 'sort-object', echo: 'write-output', gsv: 'get-service', measure: 'measure-object' };
const badParam = (cmd, k, line) => ({ err: psErr(cmd, `A parameter cannot be found that matches parameter name '${k}'.`, line, `InvalidArgument: (:) [${cmd}], ParameterBindingException`, `NamedParameterNotFound,${cmd}`) });
PSC['clear-host'] = () => ({ clear: true });
PSC.hostname = S => ({ text: HOST(S).name });
PSC.whoami = () => ({ text: 'aurora\\adm-ql01' });
PSC['get-date'] = S => ({ text: '\n' + (() => { const t = S.L.now, d = new Date(t); return `${['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'][d.getUTCDay()]} ${d.getUTCDate()} ${['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'][d.getUTCMonth()]} ${d.getUTCFullYear()} ${F.time(t)}`; })() + '\n' });
PSC['write-output'] = (S, a) => ({ text: a.map(t => t.v).join(' ') });
PSC['write-host'] = PSC['write-output'];
PSC['get-location'] = S => ({ data: [{ _t: 'PathInfo', Path: S.cwd }] });
PSC['set-location'] = (S, a, d, line) => { const p = a[0] && a[0].v; if (!p) return {}; const abs = /^[A-Za-z]:|^\\\\/.test(p) ? p : p === '..' ? S.cwd.replace(/\\[^\\]+$/, '') || S.cwd : S.cwd.replace(/\\$/, '') + '\\' + p; const n = MS.wget(S.L, HOST(S), abs); if (!n || n.t !== 'd') return { err: psErr('Set-Location', `Cannot find path '${abs}' because it does not exist.`, line, `ObjectNotFound: (${abs}:String) [Set-Location], ItemNotFoundException`, 'PathNotFound,Microsoft.PowerShell.Commands.SetLocationCommand') }; S.cwd = n.path || abs; return {}; };
PSC['test-path'] = (S, a) => { const p = a.find(t => !/^-/.test(t.v)); return { data: [!!(p && MS.wget(S.L, HOST(S), /^[A-Za-z]:|^\\\\/.test(p.v) ? p.v : S.cwd + '\\' + p.v))] }; };
PSC['get-childitem'] = (S, a, d, line) => {
  const q = psParams(a, { Path: 1, Filter: 1, Recurse: 'switch', File: 'switch', Directory: 'switch', Name: 'switch' }); if (q.bad) return badParam('Get-ChildItem', q.bad, line);
  const p0 = q.p.Path || q.pos[0] || S.cwd; const base = /^[A-Za-z]:|^\\\\/.test(p0) ? p0.replace(/\\\*$/, '') : S.cwd.replace(/\\$/, '') + '\\' + p0;
  const pat = q.p.Filter || (/\*/.test(base.split('\\').pop()) ? base.split('\\').pop() : null); const dir = pat && !q.p.Filter ? base.replace(/\\[^\\]+$/, '') : base;
  if (!MS.wget(S.L, HOST(S), dir)) return { err: psErr('Get-ChildItem', `Cannot find path '${dir}' because it does not exist.`, line, `ObjectNotFound: (${dir}:String) [Get-ChildItem], ItemNotFoundException`, 'PathNotFound,Microsoft.PowerShell.Commands.GetChildItemCommand') };
  const walk = (dp, acc) => { for (const n of MS.wkids(S.L, HOST(S), dp)) { acc.push([dp, n]); if (q.p.Recurse && n.t === 'd') walk(dp + '\\' + n.name, acc); } return acc; };
  let items = walk(dir, []); if (pat) items = items.filter(([, n]) => globMatch(pat.toLowerCase(), n.name.toLowerCase())); if (q.p.File) items = items.filter(([, n]) => n.t === 'f'); if (q.p.Directory) items = items.filter(([, n]) => n.t === 'd');
  if (q.p.Name) return { text: items.map(([, n]) => n.name).join('\n') };
  const groups = {}; for (const [dp, n] of items) (groups[dp] = groups[dp] || []).push(n);
  const txt = Object.entries(groups).map(([dp, ns]) => `\n    Directory: ${dp}\n\n\nMode                 LastWriteTime         Length Name\n----                 -------------         ------ ----\n` + ns.map(n => `${n.t === 'd' ? 'd-----' : '-a----'}        ${F.win(n.mt || S.L.now)} ${n.t === 'd' ? ''.padStart(14) : String(n.sz || 0).padStart(14)} ${n.name}`).join('\n')).join('\n') + '\n';
  return { text: txt, data: items.map(([dp, n]) => ({ _t: 'FileInfo', _view: ['Mode', 'LastWriteTime', 'Length', 'Name'], Mode: n.t === 'd' ? 'd-----' : '-a----', LastWriteTime: { $: 'ts', v: n.mt || S.L.now }, Length: n.sz || 0, Name: n.name, FullName: dp + '\\' + n.name, DirectoryName: dp })) };
};
PSC['get-content'] = (S, a, d, line) => { const p = a[0] && a[0].v; return { err: psErr('Get-Content', `Cannot find path '${p}' because it does not exist.`, line, `ObjectNotFound: (${p}:String) [Get-Content], ItemNotFoundException`, 'PathNotFound,Microsoft.PowerShell.Commands.GetContentCommand') }; };
PSC['get-service'] = (S, a, d, line) => { const H = HOST(S), q = psParams(a, { Name: 1, ComputerName: 1 }); if (q.bad) return badParam('Get-Service', q.bad, line); const names = [].concat(q.p.Name || q.pos[0] || []).map(x => String(x).toLowerCase()); const T0 = q.p.ComputerName ? X.host(S.L, q.p.ComputerName) || H : H; const rows = Object.entries(T0.svc).filter(([k, s]) => !names.length || names.some(nm => globMatch(nm, k.toLowerCase()) || globMatch(nm, s.disp.toLowerCase()))); if (names.length && !rows.length) return { err: psErr('Get-Service', `Cannot find any service with service name '${names[0]}'.`, line, `ObjectNotFound: (${names[0]}:String) [Get-Service], ServiceCommandException`, 'NoServiceFoundForGivenName,Microsoft.PowerShell.Commands.GetServiceCommand') }; return { data: rows.map(([k, s]) => ({ _t: 'Service', _fmt: 'table', Status: s.status, Name: k, DisplayName: s.disp })) }; };
PSC['get-volume'] = S => ({ data: [['C', 'Système', 127, 41.2], ['D', 'SQLData', 512, 188.4], ['L', 'SQLLogs', 128, 36.9], ['T', 'TempDB', 64, 12.1]].map(([l, n, sz, used]) => ({ _t: 'Volume', _fmt: 'table', _view: ['DriveLetter', 'FriendlyName', 'FileSystemType', 'HealthStatus', 'SizeRemaining', 'Size'], DriveLetter: l, FriendlyName: n, FileSystemType: l === 'C' ? 'NTFS' : 'ReFS', HealthStatus: 'Healthy', SizeRemaining: (sz - used).toFixed(2) + ' GB', Size: sz + '.00 GB' })) });
PSC['get-module'] = (S, a) => { const n = (a.find(t => !/^-/.test(t.v)) || {}).v || ''; const mods = [['Script', '2.7.21', 'dbatools', '{Add-DbaAgDatabase, Add-DbaAgListener, Add-DbaAgReplica, Add-DbaComputerCertificate...}'], ['Script', '22.4.5.1', 'SqlServer', '{Add-RoleMember, Add-SqlAvailabilityDatabase, Add-SqlAvailabilityGroupListenerStaticIp, Add-SqlAzureAuthenticationContext...}']].filter(m => !n || m[2].toLowerCase() === n.toLowerCase()); return { text: `\n\n    Directory: C:\\Program Files\\WindowsPowerShell\\Modules\n\n\nModuleType Version    Name                                ExportedCommands\n---------- -------    ----                                ----------------\n` + mods.map(m => `${m[0].padEnd(10)} ${m[1].padEnd(10)} ${m[2].padEnd(35)} ${m[3]}`).join('\n') + '\n' }; };
PSC['import-module'] = () => ({});
PSC['set-dbatoolsinsecureconnection'] = S => { S.vars.__insecure = true; return {}; };
PSC['select-object'] = (S, a, data, line) => { const q = psParams(a, { Property: 1, First: 1, Last: 1, ExpandProperty: 1 }); if (q.bad) return badParam('Select-Object', q.bad, line); let d = data || []; if (q.p.First) d = d.slice(0, +q.p.First); if (q.p.Last) d = d.slice(-q.p.Last); if (q.p.ExpandProperty) return { data: d.map(o => o[Object.keys(o).find(k => k.toLowerCase() === q.p.ExpandProperty.toLowerCase())]) }; const props = [].concat(q.p.Property || q.pos).filter(Boolean); if (!props.length) return { data: d }; return { data: d.map(o => { const r = { _t: o._t }; for (const pp of props) { if (pp === '*') { Object.assign(r, o); delete r._view; continue; } const k = Object.keys(o).find(x => x.toLowerCase() === String(pp).toLowerCase()) || pp; r[k] = o[k]; } return r; }) }; };
PSC['where-object'] = (S, a, data) => { const b = a[0] && (a[0].t === 'b' ? a[0].v : null); let fn; if (b) { const m = /^\s*\$_\.(\w+)\s+-(eq|ne|gt|lt|ge|le|like|notlike|match)\s+['"]?([^'"]*?)['"]?\s*$/i.exec(b); if (!m) return { data }; fn = o => { const k = Object.keys(o).find(x => x.toLowerCase() === m[1].toLowerCase()); const v = PSF.val(o[k]), w = m[3]; const nv = parseFloat(v), nw = parseFloat(w); switch (m[2].toLowerCase()) { case 'eq': return v.toLowerCase() === w.toLowerCase(); case 'ne': return v.toLowerCase() !== w.toLowerCase(); case 'gt': return nv > nw; case 'lt': return nv < nw; case 'ge': return nv >= nw; case 'le': return nv <= nw; case 'like': return globMatch(w.toLowerCase(), v.toLowerCase()); case 'notlike': return !globMatch(w.toLowerCase(), v.toLowerCase()); case 'match': return new RegExp(w, 'i').test(v); } }; } else { const [p, op, v] = a.map(t => t.v); fn = o => { const k = Object.keys(o).find(x => x.toLowerCase() === String(p).toLowerCase()); const s = PSF.val(o[k]); return /eq/i.test(op) ? s.toLowerCase() === String(v).toLowerCase() : /ne/i.test(op) ? s.toLowerCase() !== String(v).toLowerCase() : /like/i.test(op) ? globMatch(String(v).toLowerCase(), s.toLowerCase()) : true; }; } return { data: (data || []).filter(fn) }; };
PSC['sort-object'] = (S, a, data) => { const q = psParams(a, { Property: 1, Descending: 'switch' }); const p = q.p.Property || q.pos[0]; const d = (data || []).slice().sort((x, y) => { const k = Object.keys(x).find(z => z.toLowerCase() === String(p).toLowerCase()); const c = X.cmpv(x[k], y[k]); return c; }); if (q.p.Descending) d.reverse(); return { data: d }; };
PSC['format-table'] = (S, a, data) => { const q = psParams(a, { Property: 1, AutoSize: 'switch', Wrap: 'switch' }); const props = [].concat(q.p.Property || q.pos).filter(Boolean); if (!data || !data.length) return { text: '' }; return { text: PSF.table(data, props.length && props[0] !== '*' ? props.map(pp => Object.keys(data[0]).find(k => k.toLowerCase() === String(pp).toLowerCase()) || pp) : PSF.props(data[0])) }; };
PSC['format-list'] = (S, a, data) => { const q = psParams(a, { Property: 1 }); const props = [].concat(q.p.Property || q.pos).filter(Boolean); if (!data || !data.length) return { text: '' }; return { text: PSF.list(data, props.length && props[0] !== '*' ? props.map(pp => Object.keys(data[0]).find(k => k.toLowerCase() === String(pp).toLowerCase()) || pp) : props[0] === '*' ? Object.keys(data[0]).filter(k => !k.startsWith('_')) : null) }; };
PSC['measure-object'] = (S, a, data) => ({ data: [{ _t: 'GenericMeasureInfo', Count: (data || []).length, Average: null, Sum: null, Maximum: null, Minimum: null, Property: null }] });
// --- connexion SQL Server
const msTarget = (S, name) => { const L = S.L; let n = String(name || '.').replace(/^tcp:/i, '').replace(/,\d+$/, '').replace(/\\MSSQLSERVER$/i, ''); if (/^(\.|localhost|\(local\)|127\.0\.0\.1)$/i.test(n)) return HOST(S); if (L.ag && n.toLowerCase() === L.ag.listener.toLowerCase() || n === L.ag && L.ag.lip) return L.H[Object.keys(L.ag.reps).find(k => L.ag.reps[k].role === 'PRIMARY')]; const T0 = X.byAddr(L, n) || X.host(L, n); return T0 && T0.sql ? T0 : null; };
const msSess = (S, T0, db, login) => ({ L: S.L, H: T0, db: db || 'master', login: login || 'AURORA\\adm-ql01', groups: ['AURORA\\GG-SQL-Admins'], opts: {}, me: { spid: 52 + (S.L.now / 1000 | 0) % 40, login: login || 'AURORA\\adm-ql01', host: HOST(S).name, prog: 'SQLCMD', db: db || 'master', t0: S.L.now } });
PSC.sqlcmd = (S, a, data, line) => {
  const args = a.map(t => t.v); const o = {}; const rest = [];
  for (let i = 0; i < args.length; i++) { const k = args[i]; if (/^-[SUPdQqisht]$/.test(k)) o[k] = args[++i]; else if (/^-[ECWbXy]$/.test(k)) o[k] = true; else if (k === '-?') return { text: 'Microsoft (R) SQL Server Command Line Tool\nVersion 16.0.1000.6 NT\nCopyright (C) 2022 Microsoft Corporation. All rights reserved.\n\nusage: Sqlcmd            [-U login id]          [-P password]\n  [-S server]            [-H hostname]          [-E trusted connection]\n  [-d use database name] [-l login timeout]     [-t query timeout]\n  [-h headers]           [-s colseparator]      [-w screen width]\n  [-W remove trailing spaces]                   [-C Trust Server Certificate]\n  [-i inputfile]         [-o outputfile]        [-b On error batch abort]\n  [-q "cmdline query"]   [-Q "cmdline query" and exit]' }; else rest.push(k); }
  const T0 = msTarget(S, o['-S']);
  if (!T0) return { text: `Sqlcmd: Error: Microsoft ODBC Driver 17 for SQL Server : Named Pipes Provider: Could not open a connection to SQL Server [53]. .\nSqlcmd: Error: Microsoft ODBC Driver 17 for SQL Server : Login timeout expired.\nSqlcmd: Error: Microsoft ODBC Driver 17 for SQL Server : A network-related or instance-specific error has occurred while establishing a connection to SQL Server. Server is not found or not accessible. Check if instance name is correct and if SQL Server is configured to allow remote connections. For more information see SQL Server Books Online..` };
  let login = 'AURORA\\adm-ql01';
  if (o['-U']) { const l = T0.sql.logins[o['-U']]; if (!l || l.type !== 'S' || l.disabled || (o['-P'] !== (l.pw || 'Aurora-SQL-2025!'))) return { text: `Sqlcmd: Error: Microsoft ODBC Driver 17 for SQL Server : Login failed for user '${o['-U']}'.${l && l.disabled ? ' Reason: The account is disabled.' : ''}.` }; login = o['-U']; }
  const M = msSess(S, T0, o['-d'], login); M.opts = { W: !!o['-W'], sep: o['-s'], h: o['-h'] != null ? +o['-h'] : undefined };
  if (o['-d'] && !Object.values(T0.sql.dbs).some(d => d.name.toLowerCase() === o['-d'].toLowerCase())) return { text: `Sqlcmd: Error: Microsoft ODBC Driver 17 for SQL Server : Cannot open database "${o['-d']}" requested by the login. The login failed..\nSqlcmd: Error: Microsoft ODBC Driver 17 for SQL Server : Login failed for user '${login}'..` };
  X.ev(S.L, 'sqlcmd', { host: HOST(S).name, server: T0.name });
  if (o['-Q']) return { text: X.msBatch(M, o['-Q']) };
  if (o['-i']) return { text: `Sqlcmd: '${o['-i']}': Invalid filename.` };
  S.sqlcmd = { n: 1, buf: [], M, T: T0 };
  if (o['-q']) { const out = X.msBatch(M, o['-q']); return { text: out }; }
  return { text: '' };
};
E.sqlcmdLine = (S, line) => {
  const Q = S.sqlcmd, t = line.trim();
  if (/^(EXIT|QUIT)(\(\))?$/i.test(t) || /^:(EXIT|QUIT)$/i.test(t)) { S.sqlcmd = null; return {}; }
  const g = /^GO(?:\s+(\d+))?$/i.exec(t);
  if (g) { const batch = Q.buf.join('\n'); Q.buf = []; Q.n = 1; if (!batch.trim()) return {}; const outs = []; for (let i = 0; i < +(g[1] || 1); i++) outs.push(X.msBatch(Q.M, batch)); return { out: outs.filter(Boolean).join('\n') }; }
  if (/^RESET$/i.test(t)) { Q.buf = []; Q.n = 1; return {}; }
  if (/^:setvar\b/i.test(t) || /^:on error\b/i.test(t)) return {};
  if (/^:r\b/i.test(t)) return { out: `Sqlcmd: '${t.slice(2).trim()}': Invalid filename.` };
  if (/^!!/.test(t)) return { out: '(simulation) !! n\'est pas disponible : quitte sqlcmd (EXIT) pour revenir à PowerShell.' };
  Q.buf.push(line); Q.n++;
  return {};
};
PSC['invoke-sqlcmd'] = (S, a, data, line) => {
  const q = psParams(a, { ServerInstance: 1, Database: 1, Query: 1, InputFile: 1, TrustServerCertificate: 'switch', QueryTimeout: 1, Username: 1, Password: 1, OutputSqlErrors: 1, Encrypt: 1, Verbose: 'switch' }); if (q.bad) return badParam('Invoke-Sqlcmd', q.bad, line);
  const T0 = msTarget(S, q.p.ServerInstance || '.'); if (!T0) return { err: psErr('Invoke-Sqlcmd', 'A network-related or instance-specific error occurred while establishing a connection to SQL Server. The server was not found or was not accessible. Verify that the instance name is correct and that SQL Server is configured to allow remote connections. (provider: Named Pipes Provider, error: 40 - Could not open a connection to SQL Server)', line, 'InvalidOperation: (:) [Invoke-Sqlcmd], SqlException', 'SqlExectionError,Microsoft.SqlServer.Management.PowerShell.GetScriptCommand') };
  const M = msSess(S, T0, q.p.Database); const sql = q.p.Query || q.pos[0]; if (!sql) return { err: psErr('Invoke-Sqlcmd', "Cannot bind argument to parameter 'Query' because it is an empty string.", line, 'InvalidData: (:) [Invoke-Sqlcmd], ParameterBindingValidationException', 'ParameterArgumentValidationErrorEmptyStringNotAllowed,Microsoft.SqlServer.Management.PowerShell.GetScriptCommand') };
  M.lastRes = null; const txt = X.msBatch(M, sql);
  const em = /Msg (\d+), Level (\d+), State \d+, Server [^,]+, (?:Procedure \w+, )?Line (\d+)\n(.+)/.exec(txt);
  if (em && +em[2] >= 11) return { err: psErr('Invoke-Sqlcmd', em[4] + `\n Msg ${em[1]}, Level ${em[2]}, State 1, Procedure , Line ${em[3]}.`, line, 'InvalidOperation: (:) [Invoke-Sqlcmd], SqlPowerShellSqlExecutionException', 'SqlError,Microsoft.SqlServer.Management.PowerShell.GetScriptCommand') };
  X.ev(S.L, 'invokesqlcmd', { host: HOST(S).name, server: T0.name });
  const r = M.lastRes; if (!r) return { text: q.p.Verbose ? txt.split('\n').map(l => 'VERBOSE: ' + l).join('\n') : '' };
  return { data: r.rows.map(row => { const o = { _t: 'DataRow' }; r.cols.forEach((c, i) => { o[c.n || 'Column' + (i + 1)] = row[i]; }); return o; }) };
};
PSC['invoke-dbaquery'] = (S, a, data, line) => { const q = psParams(a, { SqlInstance: 1, Database: 1, Query: 1, EnableException: 'switch' }); if (q.bad) return badParam('Invoke-DbaQuery', q.bad, line); return PSC['invoke-sqlcmd'](S, [{ t: 'w', v: '-ServerInstance' }, { t: 's', v: q.p.SqlInstance || '.' }, { t: 'w', v: '-Database' }, { t: 's', v: q.p.Database || 'master' }, { t: 'w', v: '-Query' }, { t: 's', v: q.p.Query || '' }], data, line); };
// dbatools : objets avec leur vue par défaut
const dbaT = (S, a, line, cmd, spec) => { const q = psParams(a, Object.assign({ SqlInstance: 1, EnableException: 'switch', Confirm: 'switch', WhatIf: 'switch' }, spec)); if (q.bad) return { e: badParam(cmd, q.bad, line) }; const names = [].concat(q.p.SqlInstance || q.pos[0] || []); if (!names.length) return { e: { err: psErr(cmd, "Cannot process command because of one or more missing mandatory parameters: SqlInstance.", line, `InvalidArgument: (:) [${cmd}], ParameterBindingException`, `MissingMandatoryParameter,${cmd}`) } }; const T = []; for (const n of names) { const T0 = msTarget(S, n); if (!T0) return { e: { text: `WARNING: [${F.time(S.L.now)}][${cmd}] Failure | Error connecting to [${n}]: The server was not found or was not accessible.` } }; T.push(T0); } return { q, T }; };
const base = (T0) => ({ ComputerName: T0.name, InstanceName: 'MSSQLSERVER', SqlInstance: T0.name });
const dbObj = (S, T0, d) => { const bk = S.L.erp.backups.filter(b => b.srv === T0.name && b.db === d.name); const last = ty => { const x = bk.filter(b => b.type === ty).pop(); return x ? { $: 'ts', v: x.end } : '01/01/0001 00:00:00'; }; return Object.assign({ _t: 'Database', _view: ['ComputerName', 'InstanceName', 'SqlInstance', 'Name', 'Status', 'IsAccessible', 'RecoveryModel', 'LogReuseWaitStatus', 'SizeMB', 'Compatibility', 'Collation', 'Owner', 'Encrypted', 'LastFullBackup', 'LastDiffBackup', 'LastLogBackup'] }, base(T0), { Name: d.name, Status: d.state === 'ONLINE' ? (d.hadr && L_ag_role(S, T0) === 'SECONDARY' ? 'Normal' : 'Normal') : 'Restoring', IsAccessible: d.state === 'ONLINE' && !MS.agReadOnly(S.L, T0, d), RecoveryModel: d.recov.charAt(0) + d.recov.slice(1).toLowerCase().replace('_logged', 'Logged'), LogReuseWaitStatus: ({ NOTHING: 'Nothing', LOG_BACKUP: 'LogBackup', AVAILABILITY_REPLICA: 'AvailabilityReplica', ACTIVE_TRANSACTION: 'ActiveTransaction' })[MS.logWait(S.L, T0, d)], SizeMB: d.files.reduce((x, f) => x + f.mb, 0), Compatibility: 'Version160', Collation: 'French_CI_AS', Owner: d.owner, Encrypted: false, LastFullBackup: last('D'), LastDiffBackup: last('I'), LastLogBackup: last('L') }); };
const L_ag_role = (S, T0) => S.L.ag && S.L.ag.reps[T0.name] ? S.L.ag.reps[T0.name].role : null;
PSC['get-dbadatabase'] = (S, a, d, line) => { const r = dbaT(S, a, line, 'Get-DbaDatabase', { Database: 1, ExcludeSystem: 'switch', ExcludeDatabase: 1 }); if (r.e) return r.e; const want = [].concat(r.q.p.Database || []).map(x => String(x).toLowerCase()); return { data: r.T.flatMap(T0 => Object.values(T0.sql.dbs).filter(x => (!r.q.p.ExcludeSystem || x.id > 4) && (!want.length || want.includes(x.name.toLowerCase()))).map(x => dbObj(S, T0, x))) }; };
PSC['get-dbadbrecoverymodel'] = (S, a, d, line) => { const r = dbaT(S, a, line, 'Get-DbaDbRecoveryModel', { Database: 1 }); if (r.e) return r.e; return { data: r.T.flatMap(T0 => Object.values(T0.sql.dbs).filter(x => !r.q.p.Database || x.name.toLowerCase() === String(r.q.p.Database).toLowerCase()).map(x => Object.assign({ _t: 'Db', _fmt: 'table', _view: ['ComputerName', 'InstanceName', 'SqlInstance', 'Name', 'RecoveryModel'] }, base(T0), { Name: x.name, RecoveryModel: x.recov.charAt(0) + x.recov.slice(1).toLowerCase() }))) }; };
PSC['set-dbadbrecoverymodel'] = (S, a, d, line) => { const r = dbaT(S, a, line, 'Set-DbaDbRecoveryModel', { Database: 1, RecoveryModel: 1, AllDatabases: 'switch' }); if (r.e) return r.e; const M = msSess(S, r.T[0]); const out = X.msBatch(M, `ALTER DATABASE [${r.q.p.Database}] SET RECOVERY ${String(r.q.p.RecoveryModel || '').toUpperCase()} WITH NO_WAIT`); if (/^Msg/.test(out)) return { text: `WARNING: [${F.time(S.L.now)}][Set-DbaDbRecoveryModel] ${out.split('\n')[1]}` }; return PSC['get-dbadbrecoverymodel'](S, [{ t: 'w', v: '-SqlInstance' }, { t: 's', v: r.T[0].name }, { t: 'w', v: '-Database' }, { t: 's', v: r.q.p.Database }], d, line); };
const bkObj = (S, T0, b) => Object.assign({ _t: 'BackupHistory', _view: ['SqlInstance', 'Database', 'Type', 'TotalSize', 'DeviceType', 'Start', 'Duration', 'End'], _fmt: 'table' }, base(T0), { Database: b.db, Type: { D: 'Full', I: 'Differential', L: 'Log' }[b.type], TotalSize: b.mb >= 1024 ? (b.mb / 1024).toFixed(2) + ' GB' : b.mb.toFixed(2) + ' MB', DeviceType: 'Disk', Start: { $: 'ts', v: b.start }, Duration: '00:00:' + String(Math.max(1, Math.round((b.end - b.start) / 1000))).padStart(2, '0'), End: { $: 'ts', v: b.end }, Path: b.path, FirstLsn: X.mlsn(b.first), LastLsn: X.mlsn(b.last) });
PSC['get-dbadbbackuphistory'] = (S, a, d, line) => { const r = dbaT(S, a, line, 'Get-DbaDbBackupHistory', { Database: 1, Last: 'switch', LastFull: 'switch', LastDiff: 'switch', LastLog: 'switch', Since: 1, Type: 1 }); if (r.e) return r.e; const T0 = r.T[0]; let bk = S.L.erp.backups.filter(b => b.srv === T0.name && (!r.q.p.Database || b.db.toLowerCase() === String(r.q.p.Database).toLowerCase())); if (r.q.p.Type) bk = bk.filter(b => ({ full: 'D', differential: 'I', log: 'L' })[String(r.q.p.Type).toLowerCase()] === b.type); if (r.q.p.LastFull) bk = [bk.filter(b => b.type === 'D').pop()].filter(Boolean); else if (r.q.p.Last) { const f = bk.filter(b => b.type === 'D').pop(); const di = bk.filter(b => b.type === 'I' && f && b.base === f.id).pop(); const from = di || f; bk = f ? [f].concat(di ? [di] : [], bk.filter(b => b.type === 'L' && b.start > from.start)) : []; } X.ev(S.L, 'bkhist', { host: T0.name }); return { data: bk.map(b => bkObj(S, T0, b)) }; };
PSC['backup-dbadatabase'] = (S, a, d, line) => { const r = dbaT(S, a, line, 'Backup-DbaDatabase', { Database: 1, Type: 1, Path: 1, FilePath: 1, CompressBackup: 'switch', Checksum: 'switch', Verify: 'switch', CopyOnly: 'switch' }); if (r.e) return r.e; const T0 = r.T[0], M = msSess(S, T0); const ty = String(r.q.p.Type || 'Full').toLowerCase(); const dbn = r.q.p.Database; const ext = ty === 'log' ? 'trn' : 'bak'; const dir = r.q.p.Path || `\\\\SRV-BACKUP01\\SQL$\\${T0.name}\\${dbn}\\${ty === 'log' ? 'LOG' : ty === 'differential' ? 'DIFF' : 'FULL'}`; const file = r.q.p.FilePath || `${dbn}_${F.stamp(S.L.now)}${F.time(S.L.now).replace(/:/g, '').slice(0, 4)}.${ext}`; const path = /\\/.test(file) ? file : dir + '\\' + file; const out = X.msBatch(M, `BACKUP ${ty === 'log' ? 'LOG' : 'DATABASE'} [${dbn}] TO DISK = N'${path}' WITH ${ty === 'differential' ? 'DIFFERENTIAL, ' : ''}${r.q.p.CompressBackup ? 'COMPRESSION, ' : ''}${r.q.p.Checksum ? 'CHECKSUM, ' : ''}${r.q.p.CopyOnly ? 'COPY_ONLY, ' : ''}NOINIT`); if (/^Msg/m.test(out)) return { text: `WARNING: [${F.time(S.L.now)}][Backup-DbaDatabase] Backup of [${dbn}] failed | ${(out.split('\n')[1] || '')}` }; if (r.q.p.Verify) X.msBatch(M, `RESTORE VERIFYONLY FROM DISK = N'${path}'${r.q.p.Checksum ? ' WITH CHECKSUM' : ''}`); const b = S.L.erp.backups[S.L.erp.backups.length - 1]; return { data: [Object.assign(bkObj(S, T0, b), { _view: ['SqlInstance', 'Database', 'Type', 'TotalSize', 'DeviceType', 'Start', 'Duration', 'End'] }, r.q.p.Verify ? { Verified: true } : {})] }; };
PSC['restore-dbadatabase'] = (S, a, d, line) => {
  const r = dbaT(S, a, line, 'Restore-DbaDatabase', { Path: 1, DatabaseName: 1, RestoreTime: 1, DestinationDataDirectory: 1, DestinationLogDirectory: 1, ReplaceDbNameInFile: 'switch', WithReplace: 'switch', NoRecovery: 'switch', OutputScriptOnly: 'switch', MaintenanceSolutionBackup: 'switch', DestinationFilePrefix: 1, UseDestinationDefaultDirectories: 'switch' }); if (r.e) return r.e;
  const T0 = r.T[0], M = msSess(S, T0), p = r.q.p, root = String(p.Path || '').replace(/\\$/, '');
  const sets = S.L.erp.backups.filter(b => b.path.toLowerCase().startsWith(root.toLowerCase() + '\\'));
  if (!sets.length) return { text: `WARNING: [${F.time(S.L.now)}][Restore-DbaDatabase] No backups passed through.\n This could mean the SQL instance cannot see the referenced files, the file's headers could not be read or some other issue` };
  const at = p.RestoreTime ? X.parseTime(String(p.RestoreTime).replace(/^(\d\d)\/(\d\d)\/(\d{4})/, '$3-$2-$1')) : S.L.now;
  if (at == null) return { err: psErr('Restore-DbaDatabase', `Cannot process argument transformation on parameter 'RestoreTime'. Cannot convert value "${p.RestoreTime}" to type "System.DateTime".`, line, 'InvalidData: (:) [Restore-DbaDatabase], ParameterBindingArgumentTransformationException', 'ParameterArgumentTransformationError,Restore-DbaDatabase') };
  const full = sets.filter(b => b.type === 'D' && b.end <= at).pop(); if (!full) return { text: `WARNING: [${F.time(S.L.now)}][Restore-DbaDatabase] No Full backups found before ${p.RestoreTime}` };
  const diff = sets.filter(b => b.type === 'I' && b.base === full.id && b.end <= at).pop(), from = diff || full;
  const logs = sets.filter(b => b.type === 'L' && b.t1 > from.end); const chain = []; for (const l of logs) { chain.push(l); if (l.t1 >= at) break; }
  const dest = p.DatabaseName || full.db, srcDb = T0.sql.dbs[full.db];
  const mv = srcDb.files.map(f => { const fn = f.phys.split('\\').pop(); const nf = p.ReplaceDbNameInFile ? fn.replace(new RegExp(full.db, 'i'), dest) : (p.DestinationFilePrefix || '') + fn; const dir = f.type === 'LOG' ? (p.DestinationLogDirectory || p.DestinationDataDirectory || f.phys.replace(/\\[^\\]+$/, '')) : (p.DestinationDataDirectory || f.phys.replace(/\\[^\\]+$/, '')); return `MOVE N'${f.name}' TO N'${dir}\\${nf}'`; }).join(', ');
  const steps = [`RESTORE DATABASE [${dest}] FROM DISK = N'${full.path}' WITH NORECOVERY, ${mv}${p.WithReplace ? ', REPLACE' : ''}`];
  if (diff) steps.push(`RESTORE DATABASE [${dest}] FROM DISK = N'${diff.path}' WITH NORECOVERY`);
  chain.forEach((l, i) => steps.push(`RESTORE LOG [${dest}] FROM DISK = N'${l.path}' WITH NORECOVERY${i === chain.length - 1 && p.RestoreTime ? `, STOPAT = N'${F.date(at)}T${F.time(at)}'` : ''}`));
  if (!p.NoRecovery) steps.push(`RESTORE DATABASE [${dest}] WITH RECOVERY`);
  if (p.OutputScriptOnly) return { text: steps.join('\n') };
  const objs = [];
  for (const st of steps) { const out = X.msBatch(M, st); if (/^Msg \d+, Level 1[6-9]/m.test(out)) return { text: `WARNING: [${F.time(S.L.now)}][Restore-DbaDatabase] Failure | ${out.split('\n')[1]}` }; const bkp = /FROM DISK = N'([^']+)'/.exec(st); if (bkp) { const b = S.L.erp.backups.find(x => x.path === bkp[1]); objs.push(Object.assign({ _t: 'RestoreResult', _view: ['ComputerName', 'InstanceName', 'SqlInstance', 'BackupFile', 'BackupFilesCount', 'BackupSize', 'CompressedBackupSize', 'Database', 'Owner', 'DatabaseRestoreTime', 'FileRestoreTime', 'NoRecovery', 'RestoreComplete', 'RestoredFile', 'RestoredFilesCount', 'Script', 'RestoreDirectory', 'WithReplace'] }, base(T0), { BackupFile: bkp[1], BackupFilesCount: 1, BackupSize: b.mb.toFixed(2) + ' MB', CompressedBackupSize: b.cmb.toFixed(2) + ' MB', Database: dest, Owner: 'AURORA\\adm-ql01', DatabaseRestoreTime: '00:00:0' + (2 + b.id % 7), FileRestoreTime: '00:00:0' + (1 + b.id % 5), NoRecovery: !(st === steps[steps.length - 2] && !p.NoRecovery), RestoreComplete: true, RestoredFile: srcDb.files.map(f => f.phys.split('\\').pop().replace(new RegExp(full.db, 'i'), p.ReplaceDbNameInFile ? dest : full.db)).join(','), RestoredFilesCount: 2, Script: st, RestoreDirectory: p.DestinationDataDirectory || 'D:\\SQLData', WithReplace: !!p.WithReplace })); } }
  X.ev(S.L, 'dbarestore', { host: T0.name, dest, at });
  return { data: objs };
};
PSC['get-dbaagreplica'] = (S, a, d, line) => { const r = dbaT(S, a, line, 'Get-DbaAgReplica', { AvailabilityGroup: 1 }); if (r.e) return r.e; const ag = S.L.ag; if (!ag) return { data: [] }; return { data: Object.entries(ag.reps).map(([n, rp]) => Object.assign({ _t: 'AvailabilityReplica', _view: ['ComputerName', 'InstanceName', 'SqlInstance', 'AvailabilityGroup', 'Name', 'Role', 'ConnectionState', 'RollupSynchronizationState', 'AvailabilityMode', 'BackupPriority', 'EndpointUrl', 'SessionTimeout', 'FailoverMode', 'ReadonlyRoutingList'] }, base(r.T[0]), { AvailabilityGroup: ag.name, Name: n, Role: rp.role === 'PRIMARY' ? 'Primary' : 'Secondary', ConnectionState: 'Connected', RollupSynchronizationState: Object.values(ag.dbs).some(x => x[n] && x[n].suspended) ? 'NotSynchronizing' : 'Synchronized', AvailabilityMode: 'SynchronousCommit', BackupPriority: 50, EndpointUrl: `TCP://${n.toLowerCase()}.aurora.local:5022`, SessionTimeout: 10, FailoverMode: 'Automatic', ReadonlyRoutingList: '{}' })) }; };
PSC['get-dbaagdatabase'] = (S, a, d, line) => { const r = dbaT(S, a, line, 'Get-DbaAgDatabase', { AvailabilityGroup: 1, Database: 1 }); if (r.e) return r.e; const ag = S.L.ag; if (!ag) return { data: [] }; const T0 = r.T[0]; return { data: Object.entries(ag.dbs).map(([db, reps]) => { const me = reps[T0.name] || {}; return Object.assign({ _t: 'AvailabilityDatabase', _view: ['ComputerName', 'InstanceName', 'SqlInstance', 'AvailabilityGroup', 'LocalReplicaRole', 'Name', 'SynchronizationState', 'IsFailoverReady', 'IsJoined', 'IsSuspended'] }, base(T0), { AvailabilityGroup: ag.name, LocalReplicaRole: ag.reps[T0.name].role === 'PRIMARY' ? 'Primary' : 'Secondary', Name: db, SynchronizationState: me.suspended ? 'NotSynchronizing' : 'Synchronized', IsFailoverReady: !Object.values(reps).some(x => x.suspended), IsJoined: true, IsSuspended: !!me.suspended }); }) }; };
PSC['resume-dbaagdbdatamovement'] = (S, a, d, line) => { const r = dbaT(S, a, line, 'Resume-DbaAgDbDataMovement', { AvailabilityGroup: 1, Database: 1 }); if (r.e) return r.e; const M = msSess(S, r.T[0]); const out = X.msBatch(M, `ALTER DATABASE [${r.q.p.Database || 'ERP_AURORA'}] SET HADR RESUME`); if (/^Msg/.test(out)) return { text: `WARNING: [${F.time(S.L.now)}][Resume-DbaAgDbDataMovement] ${out.split('\n')[1]}` }; return PSC['get-dbaagdatabase'](S, [{ t: 'w', v: '-SqlInstance' }, { t: 's', v: r.T[0].name }], d, line); };
PSC['get-dbalogin'] = (S, a, d, line) => { const r = dbaT(S, a, line, 'Get-DbaLogin', { Login: 1, Type: 1 }); if (r.e) return r.e; const want = [].concat(r.q.p.Login || []).map(x => String(x).toLowerCase()); return { data: r.T.flatMap(T0 => Object.values(T0.sql.logins).filter(l => !/^##/.test(l.name) && (!want.length || want.includes(l.name.toLowerCase()))).map(l => Object.assign({ _t: 'Login', _view: ['ComputerName', 'InstanceName', 'SqlInstance', 'Name', 'LoginType', 'CreateDate', 'LastLogin', 'HasAccess', 'IsLocked', 'IsDisabled', 'MustChangePassword'] }, base(T0), { Name: l.name, LoginType: { S: 'SqlLogin', U: 'WindowsUser', G: 'WindowsGroup' }[l.type], CreateDate: { $: 'ts', v: l.create }, LastLogin: l.name === 'AURORA\\svc-erp' ? { $: 'ts', v: S.L.now - 4000 } : null, HasAccess: true, IsLocked: false, IsDisabled: l.disabled, MustChangePassword: false, ServerRole: l.roles.join(', ') }))) }; };
PSC['get-dbadbrolemember'] = (S, a, d, line) => { const r = dbaT(S, a, line, 'Get-DbaDbRoleMember', { Database: 1, Role: 1 }); if (r.e) return r.e; const T0 = r.T[0]; const rows = []; for (const db of Object.values(T0.sql.dbs).filter(x => !r.q.p.Database || x.name.toLowerCase() === String(r.q.p.Database).toLowerCase())) for (const [n, u] of Object.entries(db.users)) for (const role of u.roles) if (n !== 'dbo') rows.push(Object.assign({ _t: 'RoleMember', _fmt: 'table', _view: ['SqlInstance', 'Database', 'Role', 'UserName', 'Login'] }, base(T0), { Database: db.name, Role: role, UserName: n, Login: u.login })); return { data: rows }; };
PSC['get-dbadblogspace'] = (S, a, d, line) => { const r = dbaT(S, a, line, 'Get-DbaDbLogSpace', { Database: 1 }); if (r.e) return r.e; const T0 = r.T[0]; return { data: Object.values(T0.sql.dbs).filter(x => x.state === 'ONLINE' && (!r.q.p.Database || x.name.toLowerCase() === String(r.q.p.Database).toLowerCase())).map(x => Object.assign({ _t: 'LogSpace', _view: ['ComputerName', 'InstanceName', 'SqlInstance', 'Database', 'LogSize', 'LogSpaceUsedPercent', 'LogSpaceUsed'] }, base(T0), { Database: x.name, LogSize: x.files[1].mb >= 1024 ? (x.files[1].mb / 1024).toFixed(2) + ' GB' : x.files[1].mb.toFixed(2) + ' MB', LogSpaceUsedPercent: Math.round(x.logPct * 100) / 100, LogSpaceUsed: (x.files[1].mb * x.logPct / 100).toFixed(2) + ' MB' })) }; };
PSC['get-dbalastgoodcheckdb'] = (S, a, d, line) => { const r = dbaT(S, a, line, 'Get-DbaLastGoodCheckDb', { Database: 1 }); if (r.e) return r.e; const T0 = r.T[0]; return { data: Object.values(T0.sql.dbs).filter(x => x.name !== 'tempdb' && (!r.q.p.Database || x.name.toLowerCase() === String(r.q.p.Database).toLowerCase())).map(x => { const days = Math.floor((S.L.now - x.lastGood) / 864e5); return Object.assign({ _t: 'CheckDb', _view: ['ComputerName', 'InstanceName', 'SqlInstance', 'Database', 'DatabaseCreated', 'LastGoodCheckDb', 'DaysSinceDbCreated', 'DaysSinceLastGoodCheckDb', 'Status', 'DataPurityEnabled', 'CreateVersion', 'DbccFlags'] }, base(T0), { Database: x.name, DatabaseCreated: { $: 'ts', v: x.create }, LastGoodCheckDb: { $: 'ts', v: x.lastGood }, DaysSinceDbCreated: Math.floor((S.L.now - x.create) / 864e5), DaysSinceLastGoodCheckDb: days, Status: days > 7 ? 'CheckDB should be performed' : 'Ok', DataPurityEnabled: true, CreateVersion: 957, DbccFlags: 0 }); }) }; };
PSC['get-dbamaxmemory'] = (S, a, d, line) => { const r = dbaT(S, a, line, 'Get-DbaMaxMemory', {}); if (r.e) return r.e; return { data: r.T.map(T0 => Object.assign({ _t: 'MaxMemory', _fmt: 'table', _view: ['ComputerName', 'InstanceName', 'SqlInstance', 'Total', 'MaxValue'] }, base(T0), { Total: 32768, MaxValue: T0.sql.cfg['max server memory (MB)'].use })) }; };
PSC['set-dbamaxmemory'] = (S, a, d, line) => { const r = dbaT(S, a, line, 'Set-DbaMaxMemory', { Max: 1 }); if (r.e) return r.e; return { data: r.T.map(T0 => { const c = T0.sql.cfg['max server memory (MB)']; const prev = c.use; const v = r.q.p.Max ? +r.q.p.Max : 32768 - Math.max(4096, Math.round(32768 * 0.15)); c.v = c.use = v; X.ev(S.L, 'spconfigure', { host: T0.name, n: 'max server memory (MB)', v }); X.ev(S.L, 'reconfigure', { host: T0.name }); return Object.assign({ _t: 'MaxMemory', _view: ['ComputerName', 'InstanceName', 'SqlInstance', 'Total', 'MaxValue', 'PreviousMaxValue'] }, base(T0), { Total: 32768, MaxValue: v, PreviousMaxValue: prev }); }) }; };
PSC['get-dbaerrorlog'] = (S, a, d, line) => { const r = dbaT(S, a, line, 'Get-DbaErrorLog', { Text: 1, After: 1, LogNumber: 1 }); if (r.e) return r.e; const T0 = r.T[0]; let rows = T0.sql.errlog.slice(-40); if (r.q.p.Text) rows = rows.filter(e => e.msg.toLowerCase().includes(String(r.q.p.Text).toLowerCase())); return { data: rows.map(e => Object.assign({ _t: 'ErrorLog', _view: ['ComputerName', 'InstanceName', 'SqlInstance', 'LogDate', 'Source', 'Text'] }, base(T0), { LogDate: { $: 'ts', v: e.t }, Source: e.src, Text: e.msg })) }; };
PSC['get-dbaservice'] = (S, a, d, line) => { const q = psParams(a, { ComputerName: 1, Type: 1 }); if (q.bad) return badParam('Get-DbaService', q.bad, line); const T0 = X.host(S.L, q.p.ComputerName || HOST(S).name) || HOST(S); return { data: Object.entries(T0.svc).filter(([k]) => /^(MSSQLSERVER|SQLSERVERAGENT|SQLBrowser)$/.test(k)).map(([k, s]) => ({ _t: 'Service', _view: ['ComputerName', 'ServiceName', 'ServiceType', 'InstanceName', 'DisplayName', 'StartName', 'State', 'StartMode'], ComputerName: T0.name, ServiceName: k, ServiceType: { MSSQLSERVER: 'Engine', SQLSERVERAGENT: 'Agent', SQLBrowser: 'Browser' }[k], InstanceName: k === 'SQLBrowser' ? '' : 'MSSQLSERVER', DisplayName: s.disp, StartName: s.acct, State: s.status, StartMode: s.start })) }; };
PSC['get-help'] = () => ({ text: '(simulation) Get-Help n\'est pas installé hors ligne. Cmdlets disponibles : Get-Service, Get-ChildItem, Get-Volume, Invoke-Sqlcmd, Get-DbaDatabase, Get-DbaDbBackupHistory, Backup-DbaDatabase, Restore-DbaDatabase, Get-DbaAgReplica, Get-DbaAgDatabase, Resume-DbaAgDbDataMovement, Get-DbaLogin, Get-DbaDbRoleMember, Get-DbaDbLogSpace, Get-DbaLastGoodCheckDb, Get-DbaMaxMemory, Set-DbaMaxMemory, Get-DbaErrorLog, Get-DbaService, Invoke-DbaQuery ; et sqlcmd.' });

// =====================================================================================================  complétion, coloration, onglets, topologie
const SQLKW = ['SELECT', 'FROM', 'WHERE', 'GROUP BY', 'ORDER BY', 'LIMIT', 'ALTER', 'ROLE', 'SYSTEM', 'GRANT', 'REVOKE', 'CREATE', 'DATABASE', 'VACUUM', 'ANALYZE', 'CHECKPOINT', 'SHOW', 'REASSIGN', 'OWNED', 'DEFAULT', 'PRIVILEGES', 'SCHEMA', 'TABLES', 'SEQUENCES', 'USAGE', 'LOGIN', 'NOLOGIN', 'PASSWORD', 'REPLICATION', 'NOSUPERUSER', 'pg_stat_activity', 'pg_stat_replication', 'pg_replication_slots', 'pg_stat_archiver', 'pg_stat_user_tables', 'pg_settings', 'pg_hba_file_rules', 'pg_roles', 'pg_database', 'pg_terminate_backend', 'pg_switch_wal', 'pg_reload_conf', 'pg_create_physical_replication_slot', 'pg_drop_replication_slot', 'pg_is_in_recovery', 'pg_current_wal_lsn', 'pg_size_pretty', 'pg_database_size', 'pg_blocking_pids', 'idle_in_transaction_session_timeout', 'max_slot_wal_keep_size', 'listen_addresses', 'shared_buffers', 'log_min_duration_statement', 'archive_mode', 'archive_command'];
const TSQLKW = ['SELECT', 'FROM', 'WHERE', 'BACKUP', 'RESTORE', 'DATABASE', 'LOG', 'WITH', 'NORECOVERY', 'RECOVERY', 'STOPAT', 'MOVE', 'CHECKSUM', 'COMPRESSION', 'VERIFYONLY', 'HEADERONLY', 'FILELISTONLY', 'ALTER', 'SET', 'HADR', 'RESUME', 'RECOVERY FULL', 'SERVER ROLE', 'MEMBER', 'LOGIN', 'USER', 'DBCC', 'CHECKDB', 'SQLPERF', 'sp_configure', 'RECONFIGURE', 'sys.databases', 'sys.server_principals', 'sys.database_principals', 'sys.dm_hadr_database_replica_states', 'sys.availability_replicas', 'sys.master_files', 'msdb.dbo.backupset', 'msdb.dbo.backupmediafamily', 'msdb.dbo.restorehistory', 'sys.dm_exec_sessions', 'sys.dm_exec_requests', 'ERP_AURORA', 'ERP_AURORA_RESTO', 'Stocks_Boutique', 'GO', 'EXIT'];
const PSCMDS = () => ['sqlcmd', 'Invoke-Sqlcmd', 'Get-Service', 'Get-ChildItem', 'Get-Volume', 'Get-Module', 'Set-Location', 'Test-Path', 'Get-Date', 'Clear-Host', 'Select-Object', 'Where-Object', 'Sort-Object', 'Format-Table', 'Format-List', 'Get-DbaDatabase', 'Get-DbaDbBackupHistory', 'Backup-DbaDatabase', 'Restore-DbaDatabase', 'Get-DbaAgReplica', 'Get-DbaAgDatabase', 'Resume-DbaAgDbDataMovement', 'Get-DbaLogin', 'Get-DbaDbRoleMember', 'Get-DbaDbLogSpace', 'Get-DbaLastGoodCheckDb', 'Get-DbaMaxMemory', 'Set-DbaMaxMemory', 'Get-DbaErrorLog', 'Get-DbaService', 'Get-DbaDbRecoveryModel', 'Set-DbaDbRecoveryModel', 'Invoke-DbaQuery', 'Set-DbatoolsInsecureConnection', 'hostname', 'whoami'];
const finish = (line, last, cands) => { cands = [...new Set(cands)].filter(x => x.toLowerCase().startsWith(last.toLowerCase())); if (!cands.length) return null; const before = line.slice(0, line.length - last.length); if (cands.length === 1) return before + cands[0] + (cands[0].endsWith('/') ? '' : ' '); let p = cands[0]; for (const c of cands) while (!c.toLowerCase().startsWith(p.toLowerCase())) p = p.slice(0, -1); return p.length > last.length ? before + p : null; };
const complete = (S, line) => {
  if (S.pend) return null; const m = /([^\s'"(,=]*)$/.exec(line), last = m ? m[1] : '';
  if (S.psql) { const P = S.psql, st = P.cl.live || { dbs: {}, roles: {} }; if (/^\s*\\\w*$/.test(line)) return finish(line, line.trim(), ['\\l', '\\du', '\\dt', '\\dn', '\\dp', '\\ddp', '\\drg', '\\x', '\\c', '\\conninfo', '\\password', '\\copy', '\\timing', '\\q', '\\?']); const db = st.dbs[P.db] || { rels: {} }; return finish(line, last, SQLKW.concat(Object.keys(db.rels), Object.keys(st.roles), Object.keys(st.dbs))); }
  if (S.sqlcmd) { const I = S.sqlcmd.T.sql; return finish(line, last, TSQLKW.concat(Object.values(I.dbs).map(d => d.name), Object.keys(I.logins).map(k => '[' + k + ']'))); }
  if (S.kind === 'win') { const pm = /(-\w*)$/.exec(line); if (pm && /\s-\w*$/.test(line)) { const params = ['-SqlInstance', '-ServerInstance', '-Database', '-Query', '-Path', '-Type', '-RestoreTime', '-DatabaseName', '-DestinationDataDirectory', '-DestinationLogDirectory', '-ReplaceDbNameInFile', '-AvailabilityGroup', '-CompressBackup', '-Checksum', '-Verify', '-Last', '-Name', '-Recurse', '-Filter', '-Property', '-First', '-Max', '-Login', '-Text']; return finish(line, pm[1], params); } if (!/\s/.test(line.trim())) return finish(line, last, PSCMDS()); return null; }
  const before = line.slice(0, line.length - last.length), H = HOST(S);
  if (!before.trim() || /(^|[|;&]|sudo)\s*$/.test(before) || /sudo -[iu]+\s+\w+\s+$/.test(before)) return finish(line, last, Object.keys(C).filter(k => !k.startsWith('pgbin_')).concat(['nano', '/usr/lib/postgresql/']));
  if (/systemctl\s+\w+(\s+--now)?\s+$/.test(before)) return finish(line, last, Object.keys(H.svc));
  if (/journalctl.*-u\s+$/.test(before)) return finish(line, last, Object.keys(H.svc));
  if (/pg_ctlcluster\s+$/.test(before)) return finish(line, last, Object.values(H.pg).map(c => String(c.ver)));
  const exp = last.startsWith('~') ? envOf(S, 'HOME') + last.slice(1) : last; const dir = exp.includes('/') ? exp.slice(0, exp.lastIndexOf('/') + 1) : ''; const abs = E.path(S, dir || '.'); const n = FS.get(S.L, H, abs);
  if (!n || n.t !== 'd' || !X.can(H, S.user, n, 4)) return null;
  const kids = (E.walList(S, abs) || FS.kids(S.L, H, abs)).filter(k => k.startsWith(exp.slice(dir.length)) && (exp.slice(dir.length).startsWith('.') || !k.startsWith('.')));
  return finish(line, last, kids.map(k => last.slice(0, last.length - exp.slice(dir.length).length) + k + (((FS.get(S.L, H, (abs === '/' ? '' : abs) + '/' + k) || {}).t === 'd') ? '/' : '')));
};
const classify = t => {
  if (/^\(simulation/.test(t)) return 'sys';
  if (/^(ERROR|FATAL|PANIC):|\[\d+\] \S* ?(ERROR|FATAL|PANIC): |^psql(:\S+:\d+)?: (error|ERROR)|^pg_\w+: error|^psql:.*ERROR|^(createdb|dropdb|vacuumdb): error|^-bash: |^Msg \d+, Level 1[6-9]|^E: |^Job for |^× |^Failed to |^Error: |^(ls|cat|rm|cp|mv|mkdir|chmod|chown|touch|sed|tee|cd|du|scp|grep|head|tail|stat|find): .*(denied|No such|not permitted|cannot|invalid|Is a directory)|^Sqlcmd: Error|^\S+ : |^At line:\d|^\+ |^    \+ (CategoryInfo|FullyQualifiedErrorId)|^ssh: |^su: |^sudo: |could not|^pg_waldump: error|is not in the sudoers/.test(t)) return 'err';
  if (/^(WARNING|NOTICE|HINT|DETAIL|CONTEXT|INFO):|\[\d+\] \S* ?(WARNING|HINT|DETAIL|CONTEXT|LOG): |^WARNING: \[|^Msg \d+, Level 1[0-4]|^VERBOSE: |^This backup set contains|^Hint: /.test(t)) return /\] \S* ?LOG: /.test(t) ? 'db-log' : 'db-warn';
  if (/^(CREATE ROLE|ALTER ROLE|DROP ROLE|GRANT( ROLE)?|REVOKE( ROLE)?|ALTER SYSTEM|ALTER DEFAULT PRIVILEGES|REASSIGN OWNED|CREATE DATABASE|DROP DATABASE|ALTER (TABLE|SCHEMA|DATABASE)|VACUUM|ANALYZE|CHECKPOINT|COPY \d+|SET|BEGIN|COMMIT|ROLLBACK|CREATE SCHEMA)$|^backup successfully verified|^server promoted|^● |accepting connections$|successfully processed|^The backup set on file \d+ is valid|^Configuration option .* changed|^Changed database context|^\d+\/\d+ kB \(100%\)|^pg_basebackup: base backup completed|^Setting up postgresql|^You are now connected|^Created symlink|^Expanded display/.test(t)) return 'db-ok';
  if (/^-+(\+-+)*$|^-\[ RECORD/.test(t)) return 'db-dim';
  if (/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\.\d+ CET \[\d+\]/.test(t)) return 'db-log';
  if (/^(psql \(|Type "help"|SSL connection|Password|Enter )/.test(t)) return 'db-dim';
  return null;
};
const tabInfo = (L, name) => {
  const H = X.host(L, name); if (!H) return { ok: true, label: '' };
  if (H.kind === 'win') { const ok = H.svc.MSSQLSERVER.status === 'Running' && !(L.ag && Object.values(L.ag.dbs).some(d => d[H.name] && d[H.name].suspended)) && !Object.values(H.sql.dbs).some(d => d.logPct > 90); return { ok, label: `Windows Server 2025 · SQL Server 2022 · ${H.ip}` }; }
  const cls = Object.values(H.pg); const ok = cls.every(c => c.running) && cls.every(c => !c.live || PG.walBytes(c) < 20 * 1073741824) && !cls.some(c => c.act.some(a => a.waitsFor));
  return { ok: cls.length ? ok : true, label: `Debian 13 · ${cls.length ? cls.map(c => 'PostgreSQL ' + c.ver + (c.running ? (c.mode === 'primary' ? '' : ' (réplique)') : ' (arrêté)')).join(', ') : 'sans PostgreSQL'} · ${H.ip}` };
};
const legend = '<span class="full">service en ligne</span><span class="db-lg-down">service arrêté, en défaut ou bloqué</span><span class="idle">hors de la mission</span>';
const drawTopo = (svg, lab, L, sel, RT, esc0) => {
  const e = esc0 || esc, tabs = Object.keys(lab.routers || {});
  const P = { 'sql-bil01': [150, 92], 'SRV-ERP01': [150, 212], 'SRV-ERP02': [372, 212], repo01: [372, 70], 'sql-bil02': [612, 92], 'sql-rec01': [612, 212] };
  const sub = { 'sql-bil01': 'billetterie · primaire', 'SRV-ERP01': 'ERP · AG-ERP', 'SRV-ERP02': 'ERP · AG-ERP', repo01: 'NFS /mnt/pgsauve', 'sql-bil02': 'billetterie · secours', 'sql-rec01': 'recette' };
  const state = n => { const H = L.H[n]; if (n === 'repo01') return 'up'; if (!H) return 'off'; const t = tabInfo(L, n); return t.ok ? 'up' : 'down'; };
  const box = n => { const [x, y] = P[n], H = L.H[n], on = tabs.includes(n), st = state(n), cls = st === 'off' ? 'idle off' : !on ? 'idle ' + st : st; const pg = H && H.kind === 'linux' ? Object.values(H.pg).map(c => c.ver).join('+') : ''; return `<g class="db-tn ${cls} ${sel === n ? 'sel' : ''}" ${on ? `data-r="${e(n)}" tabindex="0" role="button" aria-label="Terminal de ${e(n)}"` : ''}><rect x="${x - 86}" y="${y - 38}" width="172" height="76" rx="14" class="db-tbox"/><g transform="translate(${x - 70},${y - 22})">${n === 'repo01' ? '<rect width="22" height="30" rx="4" class="db-tico"/><line x1="4" y1="10" x2="18" y2="10" class="db-tico-l"/><line x1="4" y1="18" x2="18" y2="18" class="db-tico-l"/>' : '<ellipse cx="11" cy="5" rx="11" ry="5" class="db-tico"/><path d="M0 5v20c0 2.8 4.9 5 11 5s11-2.2 11-5V5" class="db-tico"/><path d="M0 15c0 2.8 4.9 5 11 5s11-2.2 11-5" class="db-tico-l"/>'}</g><circle cx="${x + 70}" cy="${y - 22}" r="4.5" class="db-tled"/><text x="${x - 40}" y="${y - 8}" class="db-tnm">${e(n)}</text><text x="${x - 40}" y="${y + 10}" class="db-tsub">${e(sub[n])}</text><text x="${x - 40}" y="${y + 26}" class="db-tip">${H ? e(H.ip) + (pg ? ' · PG ' + pg : H.kind === 'win' ? ' · MSSQL' : '') : n === 'repo01' ? 'repo01' : 'non déployé'}</text></g>`; };
  const bil01 = L.H['sql-bil01'], bil02 = L.H['sql-bil02']; const stream = bil02 && Object.values(bil02.pg).some(c => c.recv && c.recv.status === 'streaming');
  const agOk = L.ag && !Object.values(L.ag.dbs).some(d => Object.values(d).some(r => r.suspended));
  let s = `<rect x="20" y="20" width="470" height="262" rx="22" class="db-zone a"/><text x="36" y="40" class="db-zl">Siège · VLAN serveurs 10.20.10.0/24</text><rect x="500" y="20" width="240" height="262" rx="22" class="db-zone b"/><text x="516" y="40" class="db-zl">Ondalis (secours) · 10.60.10.0/24</text>`;
  if (bil01) s += `<path d="M236 82 C 280 72, 300 70, 286 70" class="db-link arch"/>`;
  if (bil01 && bil02) s += `<path d="M236 104 C 420 130, 430 110, 526 104" class="db-link ${stream ? 'on' : 'off'}"/><text x="380" y="132" class="db-ll">${stream ? 'réplication en flux' : 'pas de flux WAL'}</text>`;
  if (L.H['SRV-ERP01'] && L.H['SRV-ERP02']) s += `<path d="M236 212 L 286 212" class="db-link ${agOk ? 'on' : 'off'}"/><text x="261" y="274" class="db-ll" style="text-anchor:middle">AG-ERP ${agOk ? 'synchronisé' : 'suspendu'}</text>`;
  for (const n of Object.keys(P)) if (L.H[n] || n === 'repo01' || tabs.includes(n)) s += box(n);
  svg.innerHTML = s;
};
const writeText = (S, file, value) => {
  if (S.kind === 'win' || S.psql || S.sqlcmd) throw Error('nano n\'est disponible que dans un shell Linux.');
  const body = value === '' || value.endsWith('\n') ? value : value + '\n';
  const w = E.writeFile(S, S.user, file, body, false); if (w) throw Error(w.err.replace('-bash: ', ''));
};
E.session = session; E.exec = exec; E.prompt = prompt; E.complete = complete; E.classify = classify; E.tabInfo = tabInfo; E.drawTopo = drawTopo; E.legend = legend; E.writeText = writeText;

G.ENGINE = {
  createLab: spec => X.createLab(spec),
  session, exec, prompt, complete, classify, tabInfo, legend, drawTopo, writeText,
  help: () => '', noHelpKey: true,
  snapshot: L => X.snapshot(L), restore: (spec, snap) => X.restore(spec, snap),
  api: X.api, consoles: () => [],
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

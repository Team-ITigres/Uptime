/* Uptime · Conformité — interpréteurs : bash (srv-web01, Debian 12) et Windows PowerShell 5.1 (SRV-AD01),
   API de dépôt des preuves de la GRC, adaptateur G.ENGINE. Tout lit et écrit l'état partagé L (sim.js). */
(function (G) {
'use strict';
const CPL = G.CPL, U = CPL.util;
const { sha256, pad, iso, unixDate, epoch } = U;
const W = 'srv-web01', AD = 'SRV-AD01';
const GRC = 'grc.aurora.local';
const ok = (out = '', code = 0) => ({ out: String(out), err: '', code });
const ko = (err, code = 1, out = '') => ({ out: String(out), err: String(err), code });
const lines = s => String(s || '').split('\n');

// ===================================================================== GRC : API REST de dépôt des preuves (commune aux deux hôtes)
const ctlList = s => String(s || '').split(/[,; ]+/).map(x => x.trim()).filter(Boolean);
function grcApi(L, o) {
  const u = String(o.url || '').replace(/^https?:\/\//, '');
  if (!u.startsWith(GRC)) return { net: `Could not resolve host: ${u.split('/')[0]}`, code: 6 };
  const path = u.slice(GRC.length) || '/';
  const J = x => JSON.stringify(x);
  if (o.token !== L.env.GRC_TOKEN) return { status: 401, body: J({ error: 'unauthorized', message: 'Missing or invalid bearer token' }) };
  if (/^\/api\/v1\/evidences\/?$/.test(path) && o.method === 'POST') {
    const f = o.form || {};
    if (!f.file) return { status: 400, body: J({ error: 'bad_request', message: 'multipart field "file" is required' }) };
    const ctl = ctlList(f.controls);
    if (!ctl.length) return { status: 422, body: J({ error: 'missing_controls', message: 'Une preuve doit être reliée à au moins une mesure de l\'Annexe A (champ controls)' }) };
    const bad = ctl.find(c => !CPL.ctl(c));
    if (bad) return { status: 422, body: J({ error: 'unknown_control', message: `${bad} n'est pas une mesure de l'Annexe A (ISO/IEC 27001:2022)` }) };
    let nc = null;
    if (f.nc) { nc = L.ncs.find(n => n.id === f.nc); if (!nc) return { status: 404, body: J({ error: 'not_found', message: `Non-conformité ${f.nc} introuvable` }) }; }
    const e = CPL.evidenceAdd(L, { name: f.file.name, host: f.file.host, path: f.file.path, sha256: sha256(f.file.content), controls: ctl, size: U.sizeOf(f.file.content) });
    if (nc) CPL.act(L, 'nc.link', { id: nc.id, ev: e.id });
    CPL.ev(L, 'upload', { id: e.id, host: f.file.host, path: f.file.path });
    return { status: 201, body: J({ id: e.id, name: e.name, sha256: e.sha256, size: e.size, controls: e.controls, nonconformity: nc ? nc.id : null, uploaded_at: U.isoT(L.now), uploaded_by: L.me }) };
  }
  if (/^\/api\/v1\/evidences\/?$/.test(path)) return { status: 200, body: J(L.evidence.map(e => ({ id: e.id, name: e.name, sha256: e.sha256, controls: e.controls }))) };
  let m = path.match(/^\/api\/v1\/controls\/([\d.]+)$/);
  if (m) { const c = CPL.ctl(m[1]); if (!c) return { status: 404, body: J({ error: 'not_found' }) }; const s = L.soa[m[1]]; return { status: 200, body: J({ id: c[0], title: c[1], applicable: s.app, status: s.status, justification: s.just, evidences: s.ev }) }; }
  m = path.match(/^\/api\/v1\/nonconformities\/?([\w-]*)$/);
  if (m) { if (!m[1]) return { status: 200, body: J(L.ncs.map(n => ({ id: n.id, grade: n.grade, clause: n.clause, status: n.status, evidences: n.ev || [] }))) }; const n = L.ncs.find(x => x.id === m[1]); return n ? { status: 200, body: J({ id: n.id, grade: n.grade, clause: n.clause, finding: n.finding, status: n.status, evidences: n.ev || [] }) } : { status: 404, body: J({ error: 'not_found', message: `Non-conformité ${m[1]} introuvable` }) }; }
  if (path === '/' || path === '/login') return { status: 200, body: '<!DOCTYPE html><html lang="fr"><head><title>Aurora GRC</title></head><body>Connexion requise</body></html>' };
  return { status: 404, body: J({ error: 'not_found', message: 'No route matches ' + path }) };
}
// interprétation commune des options de curl (bash et curl.exe)
function curlRun(L, argv, readFile) {
  const o = { method: 'GET', headers: [], form: {}, flags: '' }; let url = '', outFile = null; const fields = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-H' || a === '--header') o.headers.push(argv[++i] || '');
    else if (a === '-F' || a === '--form') fields.push(argv[++i] || '');
    else if (a === '-X' || a === '--request') o.method = (argv[++i] || 'GET').toUpperCase();
    else if (a === '-o' || a === '--output') outFile = argv[++i];
    else if (a === '-d' || a === '--data') { o.method = 'POST'; i++; }
    else if (/^-[sSfkLiv]+$/.test(a)) o.flags += a.slice(1);
    else if (/^--(silent|show-error|fail|insecure|location)$/.test(a)) o.flags += { silent: 's', 'show-error': 'S', fail: 'f', insecure: 'k', location: 'L' }[a.slice(2)];
    else if (a.startsWith('-')) return { err: `curl: option ${a}: is unknown\ncurl: try 'curl --help' or 'curl --manual' for more information`, code: 2 };
    else url = a;
  }
  if (!url) return { err: 'curl: no URL specified!\ncurl: try \'curl --help\' or \'curl --manual\' for more information', code: 2 };
  for (const f of fields) {
    const m = f.match(/^([\w-]+)=(.*)$/); if (!m) return { err: 'curl: (26) Failed to open/read local data from file/application', code: 26 };
    if (m[2].startsWith('@')) { const r = readFile(m[2].slice(1).replace(/;type=.*$/, '')); if (r.err) return { err: 'curl: (26) Failed to open/read local data from file/application', code: 26 }; o.form[m[1]] = r; }
    else o.form[m[1]] = m[2];
  }
  if (fields.length && o.method === 'GET') o.method = 'POST';
  const auth = o.headers.map(h => h.match(/^Authorization:\s*Bearer\s*(.*)$/i)).find(Boolean);
  o.token = auth ? auth[1].trim() : '';
  const r = grcApi(L, Object.assign(o, { url }));
  if (r.net) return { err: `curl: (${r.code}) ${r.net}`, code: r.code };
  if (o.flags.includes('f') && r.status >= 400) return { err: `curl: (22) The requested URL returned error: ${r.status}`, code: 22 };
  const head = o.flags.includes('i') ? `HTTP/2 ${r.status}\ncontent-type: application/json; charset=utf-8\nserver: nginx\n\n` : '';
  return { out: head + r.body, outFile, code: 0 };
}
CPL.grcApi = grcApi;

// ===================================================================== bash : analyse lexicale
const HOME = '/home/quentin';
function lex(S, line) {
  const toks = []; let w = '', has = false, q = '', glob = false;
  const push = () => { if (has) toks.push({ t: 'w', v: w, glob }); w = ''; has = false; glob = false; };
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q === '\'') { if (c === '\'') q = ''; else w += c; continue; }
    if (c === '\\' && i + 1 < line.length && q !== '"') { w += line[++i]; has = true; continue; }
    if (c === '\\' && q === '"' && /["\\$`]/.test(line[i + 1] || '')) { w += line[++i]; continue; }
    if (q === '"' && c === '"') { q = ''; continue; }
    if (!q && (c === '\'' || c === '"')) { q = c; has = true; continue; }
    if (c === '$') {
      if (line[i + 1] === '(') { let d = 1, j = i + 2; for (; j < line.length && d; j++) { if (line[j] === '(') d++; else if (line[j] === ')') d--; } const inner = line.slice(i + 2, j - 1); const r = runList(S, inner); w += r.out.replace(/\n+$/, ''); has = true; i = j - 1; continue; }
      const m = line.slice(i + 1).match(/^(\?|\{[A-Za-z_]\w*\}|[A-Za-z_]\w*)/);
      if (m) { const k = m[1].replace(/[{}]/g, ''); w += k === '?' ? String(S.code) : (S.env[k] != null ? S.env[k] : ''); has = true; i += m[1].length; continue; }
    }
    if (q) { w += c; continue; }
    if (c === '#' && !has) break;
    if (/\s/.test(c)) { push(); continue; }
    const op = line.slice(i).match(/^(2>&1|2>>|2>|&&|\|\||>>|<<-?|[|;<>&])/);
    if (op) { push(); toks.push({ t: 'op', v: op[1] }); i += op[1].length - 1; continue; }
    if (c === '*' || c === '?') glob = true;
    if (c === '~' && !has && (line[i + 1] === '/' || line[i + 1] === undefined || /\s/.test(line[i + 1]))) { w += S.env.HOME; has = true; continue; }
    w += c; has = true;
  }
  if (q) return { err: `-bash: unexpected EOF while looking for matching \`${q}'` };
  push(); return { toks };
}
// découpage en listes (; && ||) puis en tubes
function parse(S, line) {
  const lx = lex(S, line); if (lx.err) return lx;
  const list = []; let pipe = [], sep = null;
  const newCmd = () => ({ argv: [], globs: [], out: null, append: false, err: null, merge: false, inFile: null, heredoc: null });
  let cmd = newCmd();
  const t = lx.toks;
  for (let i = 0; i < t.length; i++) {
    const k = t[i];
    if (k.t === 'w') { cmd.argv.push(k.v); cmd.globs.push(k.glob); continue; }
    const v = k.v;
    if (v === '2>&1') { cmd.merge = true; continue; }
    if (['>', '>>', '2>', '2>>', '<', '<<', '<<-'].includes(v)) {
      const n = t[++i]; if (!n || n.t !== 'w') return { err: '-bash: syntax error near unexpected token `newline\'' };
      if (v === '>' || v === '>>') { cmd.out = n.v; cmd.append = v === '>>'; } else if (v === '2>' || v === '2>>') cmd.err = n.v; else if (v === '<') cmd.inFile = n.v; else cmd.heredoc = n.v;
      continue;
    }
    if (v === '|') { if (!cmd.argv.length) return { err: '-bash: syntax error near unexpected token `|\'' }; pipe.push(cmd); cmd = newCmd(); continue; }
    if (v === '&') return { err: '-bash: tâches en arrière-plan (&) non prises en charge par ce terminal simulé' };
    if (!cmd.argv.length && !pipe.length) return { err: `-bash: syntax error near unexpected token \`${v}'` };
    if (cmd.argv.length) pipe.push(cmd);
    list.push({ pipe, sep }); sep = v; pipe = []; cmd = newCmd();
  }
  if (cmd.argv.length) pipe.push(cmd);
  if (pipe.length) list.push({ pipe, sep });
  else if (sep && sep !== ';') return { err: '-bash: syntax error: unexpected end of file' };
  return { list };
}

// ===================================================================== bash : système de fichiers
const H = S => S.L.h[S.host];
function rp(S, p) {
  p = String(p || '');
  const st = []; for (const x of (p.startsWith('/') ? p : S.cwd + '/' + p).split('/')) { if (x === '..') st.pop(); else if (x && x !== '.') st.push(x); }
  return '/' + st.join('/');
}
const isDir = (S, p) => H(S).dirs.includes(p);
const parentOf = p => p.slice(0, p.lastIndexOf('/')) || '/';
const userGroups = (S, u) => { const g = H(S).fs['/etc/group'].c; return lines(g).filter(l => { const f = l.split(':'); return f[3] && f[3].split(',').includes(u); }).map(l => l.split(':')[0]).concat([u]); };
const WRITABLE = ['/home/quentin', '/tmp', '/srv/preuves'];
const userDir = p => WRITABLE.some(d => p === d || p.startsWith(d + '/'));
function canRead(S, f, root) {
  if (root || f.o === S.user) return true; const m = parseInt(f.m, 8);
  if (m & 0o004) return true; if ((m & 0o040) && userGroups(S, S.user).includes(f.g)) return true; return false;
}
function canWrite(S, p, root) {
  if (root) return true; const f = H(S).fs[p];
  if (f) return f.o === S.user && (parseInt(f.m, 8) & 0o200) !== 0;
  return userDir(parentOf(p));
}
function readF(S, p, root, cmd) {
  const a = rp(S, p); const f = H(S).fs[a];
  if (!f) return { err: isDir(S, a) ? `${cmd}: ${p}: Is a directory` : `${cmd}: ${p}: No such file or directory` };
  if (!canRead(S, f, root)) return { err: `${cmd}: ${p}: Permission denied` };
  return { c: f.c, path: a };
}
function writeF(S, p, content, root, append, cmd) {
  const a = rp(S, p); const h = H(S);
  if (isDir(S, a)) return `${cmd}: ${p}: Is a directory`;
  if (!isDir(S, parentOf(a))) return `${cmd}: ${p}: No such file or directory`;
  if (!canWrite(S, a, root)) return `${cmd}: ${p}: Permission denied`;
  const f = h.fs[a];
  if (f) f.c = (append ? f.c : '') + content;
  else h.fs[a] = { c: content, m: root ? '644' : '664', o: root ? 'root' : S.user, g: root ? 'root' : S.user };
  touchedFile(S, a, root, cmd);
  return null;
}
// effets de bord d'une écriture : événement d'audit si une règle surveille le chemin
function touchedFile(S, a, root, cmd) {
  const comm = (cmd || 'bash').split('/').pop();
  CPL.auditEmit(S.L, S.host, { path: a, mode: 'w', comm, exe: comm === 'bash' ? '/usr/bin/bash' : '/usr/bin/' + comm, auid: 1000, euid: root ? 0 : 1000, cwd: S.cwd });
}
const modeStr = (m, dir) => (dir ? 'd' : '-') + [6, 3, 0].map(s => { const b = (parseInt(m, 8) >> s) & 7; return (b & 4 ? 'r' : '-') + (b & 2 ? 'w' : '-') + (b & 1 ? 'x' : '-'); }).join('');
const lsDate = min => { const d = new Date(Date.UTC(2026, 11, 1) + min * 60e3); return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
function globExpand(S, word) {
  const a = rp(S, word); const dir = parentOf(a); const pat = a.slice(dir.length + (dir === '/' ? 0 : 1));
  const re = new RegExp('^' + pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]') + '$');
  const h = H(S); const names = new Set();
  Object.keys(h.fs).concat(h.dirs).forEach(p => { if (parentOf(p) === dir && p !== dir) { const n = p.slice(dir.length + (dir === '/' ? 0 : 1)); if (re.test(n)) names.add(n); } });
  if (!names.size) return [word];
  const base = word.slice(0, word.lastIndexOf('/') + 1);
  return [...names].sort().map(n => base + n);
}

// ===================================================================== bash : exécution
function runList(S, line) {
  const p = parse(S, line); if (p.err) return { out: p.err + '\n', code: 2 };
  let out = '', last = { code: 0 };
  for (const { pipe, sep } of p.list) {
    if (sep === '&&' && last.code !== 0) continue;
    if (sep === '||' && last.code === 0) continue;
    last = runPipe(S, pipe);
    if (last.ask) return last;
    out += last.text || '';
    S.code = last.code;
    if (last.clear) return { out, code: 0, clear: true };
  }
  return { out, code: last.code };
}
function runPipe(S, pipe) {
  let stdin = '', text = '', code = 0;
  for (let i = 0; i < pipe.length; i++) {
    const c = pipe[i];
    if (c.heredoc && !c.hereBody) { if (i > 0) return { text: '-bash: heredoc après un tube non pris en charge\n', code: 2 }; S.pend = { tag: c.heredoc, body: [], pipe }; return { ask: '> ' }; }
    if (c.hereBody != null) stdin = c.hereBody;
    if (c.inFile) { const r = readF(S, c.inFile, false, '-bash'); if (r.err) return { text: r.err + '\n', code: 1 }; stdin = r.c; }
    const r = runCmd(S, c, stdin);
    if (r.ask) return r;
    if (r.clear) return { text: '', code: 0, clear: true };
    let o = r.out || '', e = r.err || '';
    if (o && !o.endsWith('\n')) o += '\n'; if (e && !e.endsWith('\n')) e += '\n';
    if (c.merge) { o = o + e; e = ''; }
    if (c.err === '/dev/null') e = ''; else if (c.err) { const w = writeF(S, c.err, e, false, false, 'bash'); e = w ? `-bash: ${w.replace(/^bash: /, '')}\n` : ''; }
    if (c.out) {
      if (c.out === '/dev/null') o = '';
      else { const w = writeF(S, c.out, o, S.root, c.append, 'bash'); if (w) return { text: text + e + `-bash: ${w.replace(/^bash: /, '')}\n`, code: 1 }; afterWrite(S, rp(S, c.out)); o = ''; }
    }
    text += e; stdin = o; code = r.code || 0;
    if (i === pipe.length - 1) text += o;
  }
  return { text, code };
}
function expandArgs(S, c) {
  const out = [];
  c.argv.forEach((a, i) => { if (c.globs[i] && /[*?]/.test(a) && i > 0) out.push(...globExpand(S, a)); else out.push(a); });
  return out;
}
function runCmd(S, c, stdin) {
  let argv = expandArgs(S, c); let root = !!S.root;
  const m = (argv[0] || '').match(/^([A-Za-z_]\w*)=(.*)$/);
  if (m && argv.length === 1) { S.env[m[1]] = m[2]; return ok(''); }
  if (argv[0] === 'sudo') {
    argv = argv.slice(1);
    if (argv[0] === '-i' || argv[0] === '-s' || (argv[0] === 'su' && (!argv[1] || argv[1] === '-'))) { if (S.root) return ok(''); S.root = true; S.prevCwd = S.cwd; S.cwd = '/root'; S.envSave = S.env; S.env = { HOME: '/root', USER: 'root', PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', SHELL: '/bin/bash' }; return ok(''); }
    if (argv[0] === '-l') return ok(`Matching Defaults entries for quentin on srv-web01:\n    env_reset, mail_badpass, secure_path=/usr/local/sbin\\:/usr/local/bin\\:/usr/sbin\\:/usr/bin\\:/sbin\\:/bin, use_pty\n\nUser quentin may run the following commands on srv-web01:\n    (ALL : ALL) NOPASSWD: ALL`);
    if (argv[0] === '-E') argv = argv.slice(1);
    if (!argv.length) return ko('usage: sudo -h | -K | -k | -V\nusage: sudo -v [-ABkNnS] [-g group] [-h host] [-p prompt] [-u user]\nusage: sudo [-ABbEHkNnPS] [-C num] [-D directory] [-g group] [-h host] [-p prompt] [-R directory] [-T timeout] [-u user] [VAR=value] [-i | -s] [<command>]');
    if (!BASH[argv[0]]) return ko(`sudo: ${argv[0]}: command not found`);
    root = true;
    CPL.auditEmit(S.L, S.host, { exec: true, euid: 0, auid: 1000, comm: argv[0], exe: '/usr/bin/' + argv[0], argv: argv.join(' '), cwd: S.cwd });
  } else if (S.root && BASH[argv[0]]) CPL.auditEmit(S.L, S.host, { exec: true, euid: 0, auid: 1000, comm: argv[0], exe: '/usr/bin/' + argv[0], argv: argv.join(' '), cwd: S.cwd });
  const name = argv[0]; if (!name) return ok('');
  const fn = BASH[name];
  if (!fn) {
    if (['vi', 'vim', 'nano', 'sudoedit', 'visudo', 'emacs', 'mcedit', 'less', 'more', 'top', 'htop'].includes(name)) return ko(`${name} : programme plein écran indisponible dans ce terminal simulé. Lis avec cat/grep, écris avec tee, sed -i ou un heredoc (sudo tee fichier <<'EOF').`, 1);
    return ko(`-bash: ${name}: command not found`, 127);
  }
  try { return fn(S, argv.slice(1), stdin, root, argv) || ok(''); } catch (e) { return ko(`${name}: erreur interne du simulateur (${e.message})`, 1); }
}
CPL.bashRun = (S, line) => runList(S, line);

// ===================================================================== bash : utilitaires de texte
function flags(args, spec) {
  const f = {}, rest = []; let end = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (end || a === '-' || !a.startsWith('-')) { rest.push(a); continue; }
    if (/^-\d+$/.test(a)) { if (spec['#'] != null) { f['#'] = a.slice(1); continue; } rest.push(a); continue; }
    if (a === '--') { end = true; continue; }
    if (a.startsWith('--')) { const [k, v] = a.slice(2).split('='); if (!(k in spec)) return { bad: a }; f[k] = spec[k] ? (v != null ? v : args[++i]) : true; continue; }
    for (let j = 1; j < a.length; j++) { const k = a[j]; if (!(k in spec)) return { bad: '-' + k }; if (spec[k]) { f[k] = a.slice(j + 1) || args[++i]; break; } f[k] = true; }
  }
  return { f, rest };
}
const inputs = (S, files, stdin, root, cmd) => { if (!files.length) return { text: stdin, errs: [] }; let text = '', errs = []; files.forEach(p => { if (p === '-') { text += stdin; return; } const r = readF(S, p, root, cmd); if (r.err) errs.push(r.err); else text += r.c; }); return { text, errs }; };
const toRe = (p, o) => { let s = p; if (o.F) s = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); else if (!o.E) s = p.replace(/\\\|/g, '§OR§').replace(/\|/g, '\\|').replace(/§OR§/g, '|').replace(/\\([(){}+?])/g, '$1'); if (o.w) s = '\\b(?:' + s + ')\\b'; try { return new RegExp(s, o.i ? 'gi' : 'g'); } catch (e) { return null; } };
const noTrail = s => s.endsWith('\n') ? s.slice(0, -1) : s;
const textLines = s => s === '' ? [] : noTrail(s).split('\n');
const badOpt = (cmd, fl) => ko(`${cmd}: invalid option -- '${fl.bad.replace(/^-+/, '')}'\nTry '${cmd} --help' for more information.`, cmd === 'grep' || cmd === 'ls' ? 2 : 1);

const BASH = {};
BASH.help = () => ok(`GNU bash, version 5.2.15(1)-release (x86_64-pc-linux-gnu) — commandes disponibles dans ce terminal :
  fichiers    ls cat head tail grep wc sort uniq cut awk sed tee cp mv rm mkdir touch chmod chown stat find sha256sum
  système     sudo id whoami groups getent systemctl journalctl sysctl uname hostname date timedatectl ss ip
  comptes     usermod chage passwd gpasswd lastlog
  paquets     apt apt-get dpkg
  sécurité    sshd -t | -T · oscap info | xccdf eval · lynis audit system · auditctl · augenrules · ausearch · aureport
  temps       chronyc sources | tracking | reload sources
  réseau      curl (API de la GRC : https://${GRC}/api/v1/evidences)
Tab complète commandes et chemins. Les éditeurs plein écran (vim, nano) ne sont pas disponibles : utilise tee, sed -i ou un heredoc.`);
BASH.clear = () => ({ out: '', err: '', code: 0, clear: true });
BASH.pwd = S => ok(S.cwd);
BASH.whoami = (S, a, i, root) => ok(root ? 'root' : S.user);
BASH.hostname = (S, a) => ok(a[0] === '-f' ? 'srv-web01.aurora.local' : a[0] === '-I' ? '10.20.0.21' : 'srv-web01');
BASH.uname = (S, a) => ok(a.includes('-a') ? 'Linux srv-web01 6.1.0-41-amd64 #1 SMP PREEMPT_DYNAMIC Debian 6.1.158-1 (2026-11-03) x86_64 GNU/Linux' : a.includes('-r') ? '6.1.0-41-amd64' : 'Linux');
BASH.date = (S, a) => { const f = a.find(x => x.startsWith('+')); if (f === '+%F' || f === '+%Y-%m-%d') return ok(iso(S.L.now)); if (f === '+%Y-%m') return ok(iso(S.L.now).slice(0, 7)); if (f === '+%s') return ok(String(epoch(S.L.now))); return ok(unixDate(S.L.now)); };
BASH.echo = (S, a) => { let n = false; if (a[0] === '-n') { n = true; a = a.slice(1); } if (a[0] === '-e') a = a.slice(1); return { out: a.join(' ') + (n ? '' : '\n'), err: '', code: 0 }; };
BASH.printf = (S, a) => { const args = a.slice(1); return ok((a[0] || '').replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/%s/g, () => args.shift() || '')); };
BASH.true = () => ok(''); BASH.false = () => ko('', 1);
BASH.env = S => ok(Object.entries(S.env).map(([k, v]) => `${k}=${v}`).join('\n'));
BASH.export = (S, a) => { a.forEach(x => { const m = x.match(/^(\w+)=(.*)$/); if (m) S.env[m[1]] = m[2]; }); return ok(''); };
BASH.which = (S, a) => { const sb = ['oscap', 'lynis', 'auditctl', 'augenrules', 'ausearch', 'aureport', 'sshd', 'sysctl', 'usermod', 'chage', 'lastlog']; const r = a.map(x => BASH[x] ? (sb.includes(x) ? '/usr/sbin/' : '/usr/bin/') + x : null); return r.every(Boolean) ? ok(r.join('\n')) : { out: r.filter(Boolean).join('\n'), err: '', code: 1 }; };
BASH.history = S => ok((S.hist || []).map((h, i) => `${String(i + 1).padStart(5)}  ${h}`).join('\n'));
BASH.exit = BASH.logout = S => { if (S.root) { S.root = false; S.cwd = S.prevCwd || HOME; S.env = S.envSave || S.env; return ok('logout'); } return ok('logout\n(le simulateur garde la session ouverte : tu es toujours sur srv-web01)'); };
BASH.cd = (S, a) => { const t = a[0] == null || a[0] === '~' ? S.env.HOME : a[0] === '-' ? (S.oldCwd || S.cwd) : a[0]; const p = rp(S, t); if (!isDir(S, p)) return ko(H(S).fs[p] ? `-bash: cd: ${a[0]}: Not a directory` : `-bash: cd: ${a[0]}: No such file or directory`); if (p === '/root' && !S.root) return ko(`-bash: cd: ${a[0]}: Permission denied`); S.oldCwd = S.cwd; S.cwd = p; return ok(''); };
BASH.id = (S, a, i, root) => {
  const u = a.find(x => !x.startsWith('-')) || (root ? 'root' : S.user);
  if (u === 'root') return ok('uid=0(root) gid=0(root) groups=0(root)');
  const pw = lines(H(S).fs['/etc/passwd'].c).find(l => l.split(':')[0] === u); if (!pw) return ko(`id: '${u}': no such user`);
  const f = pw.split(':'); const gl = lines(H(S).fs['/etc/group'].c).filter(Boolean).map(l => l.split(':'));
  const gs = gl.filter(g => g[2] === f[3] || (g[3] || '').split(',').includes(u)).map(g => `${g[2]}(${g[0]})`);
  return ok(`uid=${f[2]}(${u}) gid=${f[3]}(${u}) groups=${gs.join(',')}`);
};
BASH.groups = (S, a) => { const u = a[0] || S.user; return ok(`${a[0] ? u + ' : ' : ''}${userGroups(S, u).reverse().join(' ')}`); };
BASH.getent = (S, a, i, root) => {
  const db = { passwd: '/etc/passwd', group: '/etc/group', hosts: '/etc/hosts', shadow: '/etc/shadow' }[a[0]];
  if (!db) return ko(`Unknown database: ${a[0] || ''}\nTry \`getent --help' or \`getent --usage' for more information.`, 1);
  if (a[0] === 'shadow' && !root && !canRead(S, H(S).fs[db], false)) return ko('', 2);
  const c = lines(H(S).fs[db].c).filter(Boolean);
  if (!a[1]) return ok(c.join('\n'));
  const hit = c.filter(l => a[0] === 'hosts' ? l.split(/\s+/).slice(1).includes(a[1]) : l.split(':')[0] === a[1]);
  return hit.length ? ok(hit.join('\n')) : ko('', 2);
};
BASH.cat = (S, a, stdin, root) => { const fl = flags(a, { n: 0, A: 0 }); if (fl.bad) return badOpt('cat', fl); const r = inputs(S, fl.rest, stdin, root, 'cat'); let t = r.text; if (fl.f.n) t = textLines(t).map((l, i) => `${String(i + 1).padStart(6)}\t${l}`).join('\n') + '\n'; return { out: t, err: r.errs.join('\n'), code: r.errs.length ? 1 : 0 }; };
BASH.head = (S, a, stdin, root) => { const fl = flags(a, { n: 1, '#': 1 }); if (fl.bad) return badOpt('head', fl); const n = +(fl.f.n || fl.f['#'] || 10); const r = inputs(S, fl.rest, stdin, root, 'head'); return { out: textLines(r.text).slice(0, n).join('\n'), err: r.errs.join('\n'), code: r.errs.length ? 1 : 0 }; };
BASH.tail = (S, a, stdin, root) => { const fl = flags(a, { n: 1, f: 0, F: 0, '#': 1 }); if (fl.bad) return badOpt('tail', fl); if (fl.f.f || fl.f.F) return ko('tail : le suivi continu (-f) n\'est pas disponible dans le simulateur, utilise tail -n N', 1); const v = String(fl.f.n || fl.f['#'] || 10); const r = inputs(S, fl.rest, stdin, root, 'tail'); const L2 = textLines(r.text); return { out: (v.startsWith('+') ? L2.slice(+v.slice(1) - 1) : L2.slice(-(+v))).join('\n'), err: r.errs.join('\n'), code: r.errs.length ? 1 : 0 }; };
BASH.wc = (S, a, stdin, root) => {
  const fl = flags(a, { l: 0, c: 0, w: 0, m: 0 }); if (fl.bad) return badOpt('wc', fl);
  const one = t => { const l = (t.match(/\n/g) || []).length, w = (t.match(/\S+/g) || []).length, c = U.sizeOf(t); if (fl.f.l && !fl.f.c && !fl.f.w) return [l]; if (fl.f.c && !fl.f.l && !fl.f.w) return [c]; if (fl.f.w && !fl.f.l && !fl.f.c) return [w]; return [l, w, c]; };
  if (!fl.rest.length) return ok(one(stdin).join(' '));
  const out = [], errs = []; fl.rest.forEach(p => { const r = readF(S, p, root, 'wc'); if (r.err) errs.push(r.err); else out.push(one(r.c).join(' ') + ' ' + p); });
  return { out: out.join('\n'), err: errs.join('\n'), code: errs.length ? 1 : 0 };
};
BASH.grep = BASH.egrep = (S, a, stdin, root, full) => {
  const fl = flags(a, { i: 0, v: 0, c: 0, n: 0, E: 0, o: 0, h: 0, l: 0, r: 0, R: 0, w: 0, F: 0, q: 0, s: 0, e: 1, H: 0 });
  if (fl.bad) return ko(`grep: invalid option -- '${fl.bad.replace(/^-+/, '')}'\nUsage: grep [OPTION]... PATTERNS [FILE]...\nTry 'grep --help' for more information.`, 2);
  if (full[0] === 'egrep') fl.f.E = true;
  const rest = fl.rest.slice(); const pat = fl.f.e != null ? fl.f.e : rest.shift();
  if (pat == null) return ko('Usage: grep [OPTION]... PATTERNS [FILE]...\nTry \'grep --help\' for more information.', 2);
  const re = toRe(pat, fl.f); if (!re) return ko('grep: Unmatched ( or \\(', 2);
  let files = rest; const errs = [];
  if (fl.f.r || fl.f.R) { const h = H(S); files = []; (rest.length ? rest : ['.']).forEach(d => { const p = rp(S, d); if (h.fs[p]) files.push(d); else Object.keys(h.fs).filter(k => k.startsWith(p.replace(/\/?$/, '/'))).sort().forEach(k => files.push(k)); }); }
  const multi = files.length > 1 || fl.f.r || fl.f.R || fl.f.H; const out = []; let any = false;
  const scan = (text, name) => {
    let n = 0;
    textLines(text).forEach((l, i) => { re.lastIndex = 0; const hit = re.test(l); if (hit === !fl.f.v) { n++; any = true; if (fl.f.c || fl.f.l || fl.f.q) return; const pre = (multi && !fl.f.h ? name + ':' : '') + (fl.f.n ? (i + 1) + ':' : ''); if (fl.f.o && !fl.f.v) { re.lastIndex = 0; (l.match(re) || []).forEach(x => out.push(pre + x)); } else out.push(pre + l); } });
    if (fl.f.c) out.push((multi && !fl.f.h ? name + ':' : '') + n); if (fl.f.l && n) out.push(name);
  };
  if (!files.length) scan(stdin, '(standard input)');
  else files.forEach(p => { const r = readF(S, p, root, 'grep'); if (r.err) { if (!fl.f.s) errs.push(r.err); } else scan(r.c, p); });
  if (fl.f.q) return { out: '', err: '', code: any ? 0 : 1 };
  return { out: out.join('\n'), err: errs.join('\n'), code: errs.length && !any ? 2 : any ? 0 : 1 };
};
BASH.sort = (S, a, stdin, root) => {
  const fl = flags(a, { n: 0, r: 0, u: 0, k: 1, t: 1, h: 0 }); if (fl.bad) return badOpt('sort', fl);
  const r = inputs(S, fl.rest, stdin, root, 'sort'); let Ls = textLines(r.text);
  const key = l => { if (!fl.f.k) return l; const k = parseInt(fl.f.k, 10); const parts = fl.f.t ? l.split(fl.f.t) : l.trim().split(/\s+/); return parts.slice(k - 1).join(' '); };
  Ls.sort((x, y) => { const a1 = key(x), b1 = key(y); if (fl.f.n) return (parseFloat(a1) || 0) - (parseFloat(b1) || 0) || (a1 < b1 ? -1 : a1 > b1 ? 1 : 0); return a1 < b1 ? -1 : a1 > b1 ? 1 : 0; });
  if (fl.f.r) Ls.reverse(); if (fl.f.u) Ls = Ls.filter((l, i) => i === 0 || l !== Ls[i - 1]);
  return { out: Ls.join('\n'), err: r.errs.join('\n'), code: r.errs.length ? 2 : 0 };
};
BASH.uniq = (S, a, stdin, root) => { const fl = flags(a, { c: 0, d: 0, u: 0 }); if (fl.bad) return badOpt('uniq', fl); const r = inputs(S, fl.rest, stdin, root, 'uniq'); const out = []; textLines(r.text).forEach(l => { const last = out[out.length - 1]; if (last && last.l === l) last.n++; else out.push({ l, n: 1 }); }); return ok(out.filter(x => (!fl.f.d || x.n > 1) && (!fl.f.u || x.n === 1)).map(x => fl.f.c ? `${String(x.n).padStart(7)} ${x.l}` : x.l).join('\n')); };
BASH.cut = (S, a, stdin, root) => {
  const fl = flags(a, { d: 1, f: 1, c: 1 }); if (fl.bad) return badOpt('cut', fl);
  if (!fl.f.f && !fl.f.c) return ko('cut: you must specify a list of bytes, characters, or fields\nTry \'cut --help\' for more information.');
  const sel = spec => { const s = new Set(); String(spec).split(',').forEach(p => { const m = p.match(/^(\d*)-(\d*)$/); if (m) { for (let i = +(m[1] || 1); i <= +(m[2] || 200); i++) s.add(i); } else s.add(+p); }); return [...s].sort((x, y) => x - y); };
  const r = inputs(S, fl.rest, stdin, root, 'cut'); const d = fl.f.d != null ? fl.f.d : '\t';
  return ok(textLines(r.text).map(l => fl.f.c ? sel(fl.f.c).map(i => l[i - 1] || '').join('') : (l.includes(d) ? sel(fl.f.f).map(i => l.split(d)[i - 1]).filter(x => x !== undefined).join(d) : l)).join('\n'));
};
// awk (mawk 1.3.4 de Debian) : sous-ensemble — [-F sep] '[/re/ | $N op v] { print … }' et END { print NR }
BASH.awk = BASH.mawk = (S, a, stdin, root) => {
  let sep = null; const args = a.slice(); if (args[0] && args[0].startsWith('-F')) { sep = args[0].length > 2 ? args[0].slice(2) : args.splice(1, 1)[0]; args.shift(); }
  const prog = args.shift(); if (!prog) return ko('usage: mawk [-F value] [-v var=value] [--] \'program text\' [file ...]', 2);
  const r = inputs(S, args, stdin, root, 'mawk'); if (r.errs.length) return ko(r.errs.map(e => e.replace(/^mawk: (.*): .*$/, 'mawk: cannot open $1 (No such file or directory)')).join('\n'), 2);
  const sum = prog.trim().match(/^\{\s*(\w+)\s*\+=\s*\$(\d+)\s*;?\s*\}\s*END\s*\{\s*print\s+(\w+)\s*\}$/);
  if (sum) { if (sum[1] !== sum[3]) return ok(''); let s = 0; textLines(r.text).forEach(l => { s += parseFloat((sep == null ? l.trim().split(/\s+/) : l.split(sep))[+sum[2] - 1]) || 0; }); return ok(String(s)); }
  if (false) return ko(r.errs.map(e => e.replace(/^mawk: (.*): .*$/, 'mawk: cannot open $1 (No such file or directory)')).join('\n'), 2);
  const m = prog.trim().match(/^(?:(\/(?:[^/\\]|\\.)*\/|\$\d+\s*(?:==|!=|>=|<=|~|>|<)\s*(?:"[^"]*"|\/[^/]*\/|[\w.-]+))\s*)?(?:\{\s*(print[^}]*|n\+\+)\s*;?\s*\})?\s*(?:END\s*\{\s*print\s+(NR|n)\s*\})?$/);
  if (!m || (!m[1] && !m[2] && !m[3])) return ko(`mawk: line 1: syntax error at or near ${prog.trim()[0] || 'end of file'}`, 2);
  const split = l => sep == null ? l.trim().split(/\s+/) : l.split(sep.length > 1 ? new RegExp(sep) : sep);
  const cond = l => { if (!m[1]) return true; if (m[1].startsWith('/')) return new RegExp(m[1].slice(1, -1)).test(l); const c = m[1].match(/^\$(\d+)\s*(==|!=|>=|<=|~|>|<)\s*(.+)$/); const f = c[1] === '0' ? l : split(l)[+c[1] - 1] || ''; const v = c[3].replace(/^"|"$/g, ''); if (c[2] === '~') return new RegExp(v.replace(/^\/|\/$/g, '')).test(f); const nf = parseFloat(f), nv = parseFloat(v); const num = !isNaN(nf) && !isNaN(nv) && !/^"/.test(c[3]); const A = num ? nf : f, B = num ? nv : v; return { '==': A === B, '!=': A !== B, '>=': A >= B, '<=': A <= B, '>': A > B, '<': A < B }[c[2]]; };
  const out = []; let n = 0;
  textLines(r.text).forEach(l => { if (!cond(l)) return; n++; if (m[2] && m[2].startsWith('print')) { const ex = m[2].slice(5).trim(); if (!ex) { out.push(l); return; } const F = split(l); out.push(ex.split(',').map(x => { x = x.trim(); if (x === '$0') return l; if (x === '$NF') return F[F.length - 1]; const q = x.match(/^\$(\d+)$/); if (q) return F[+q[1] - 1] || ''; return x.replace(/^"|"$/g, ''); }).join(' ')); } else if (!m[2] && !m[3]) out.push(l); });
  if (m[3]) out.push(String(n));
  return ok(out.join('\n'));
};
// sed (GNU sed 4.9) : s///, /re/d, Nd, p avec -n, -i, -E
BASH.sed = (S, a, stdin, root) => {
  const fl = flags(a, { i: 0, n: 0, E: 0, r: 0, e: 1 }); if (fl.bad) return ko(`sed: invalid option -- '${fl.bad.replace(/^-+/, '')}'\nUsage: sed [OPTION]... {script-only-if-no-other-script} [input-file]...`, 1);
  const rest = fl.rest.slice(); const script = fl.f.e != null ? fl.f.e : rest.shift(); if (script == null) return ko('Usage: sed [OPTION]... {script-only-if-no-other-script} [input-file]...', 1);
  const ere = fl.f.E || fl.f.r;
  const re = (s, f) => { if (!ere) s = s.replace(/\\([(){}+?|])/g, '§$1').replace(/(^|[^§\\])([(){}+?|])/g, '$1\\$2').replace(/§/g, ''); return new RegExp(s, f); };
  const cmds = []; let err = null;
  script.split(/;\s*(?=[/\ds$])/).forEach(sc => {
    sc = sc.trim(); let addr = null; let m;
    if ((m = sc.match(/^\/((?:[^/\\]|\\.)*)\/(.*)$/))) { addr = { re: m[1] }; sc = m[2].trim(); }
    else if ((m = sc.match(/^(\d+)(?:,(\d+|\$))?(.*)$/))) { addr = { a: +m[1], b: m[2] === '$' ? 1e9 : m[2] ? +m[2] : +m[1] }; sc = m[3].trim(); }
    if (sc === 'd' || sc === 'p') { cmds.push({ addr, op: sc }); return; }
    if (sc[0] === 's' && sc.length > 1) { const d = sc[1]; const parts = []; let cur = ''; for (let i = 2; i < sc.length; i++) { if (sc[i] === '\\' && sc[i + 1] === d) { cur += d; i++; continue; } if (sc[i] === d) { parts.push(cur); cur = ''; continue; } cur += sc[i]; } parts.push(cur); if (parts.length < 3) { err = `sed: -e expression #1, char ${sc.length}: unterminated \`s' command`; return; } cmds.push({ addr, op: 's', from: parts[0], to: parts[1].replace(/\\n/g, '\n').replace(/\$/g, '$$$$').replace(/&/g, '$$&').replace(/\\(\d)/g, '$$$1'), fl: parts[2] }); return; }
    err = `sed: -e expression #1, char 1: unknown command: \`${sc[0] || ''}'`;
  });
  if (err) return ko(err, 1);
  const apply = text => { const out = []; textLines(text).forEach((l, i) => { let del = false; for (const c of cmds) { let hit; try { hit = !c.addr || (c.addr.re != null ? re(c.addr.re).test(l) : i + 1 >= c.addr.a && i + 1 <= c.addr.b); } catch (e) { err = 'sed: -e expression #1, char 0: Invalid preceding regular expression'; return; } if (!hit) continue; if (c.op === 'd') { del = true; break; } if (c.op === 'p') out.push(l); if (c.op === 's') { try { l = l.replace(re(c.from, (c.fl.includes('g') ? 'g' : '') + (c.fl.includes('I') ? 'i' : '')), c.to); } catch (e) { err = 'sed: -e expression #1, char 0: Invalid preceding regular expression'; } } } if (!del && !fl.f.n) out.push(l); }); return out.length ? out.join('\n') + '\n' : ''; };
  if (!fl.f.i) { const r = inputs(S, rest, stdin, root, 'sed'); const o = apply(r.text); return err ? ko(err) : { out: o, err: r.errs.map(e => e.replace(/^sed: (.*): (.*)$/, 'sed: can\'t read $1: $2')).join('\n'), code: r.errs.length ? 2 : 0 }; }
  if (!rest.length) return ko('sed: no input files', 1);
  for (const p of rest) {
    const r = readF(S, p, root, 'sed'); if (r.err) return ko(`sed: can't read ${p}: ${/Permission/.test(r.err) ? 'Permission denied' : 'No such file or directory'}`, 2);
    if (!root && !(canWrite(S, r.path, false) && userDir(parentOf(r.path)))) return ko(`sed: couldn't open temporary file ${parentOf(r.path)}/sedXq3Lk1: Permission denied`, 4);
    const o = apply(r.c); if (err) return ko(err); H(S).fs[r.path].c = o; touchedFile(S, r.path, root, 'sed'); afterWrite(S, r.path);
  }
  return ok('');
};
BASH.tee = (S, a, stdin, root) => {
  const fl = flags(a, { a: 0 }); if (fl.bad) return badOpt('tee', fl);
  const errs = []; fl.rest.forEach(p => { const e = writeF(S, p, stdin, root, fl.f.a, 'tee'); if (e) errs.push(e); else afterWrite(S, rp(S, p)); });
  return { out: stdin, err: errs.join('\n'), code: errs.length ? 1 : 0 };
};
BASH.touch = (S, a, i, root) => { const errs = []; a.filter(x => !x.startsWith('-')).forEach(p => { const ap = rp(S, p); if (H(S).fs[ap]) { if (!canWrite(S, ap, root)) errs.push(`touch: cannot touch '${p}': Permission denied`); else touchedFile(S, ap, root, 'touch'); return; } const e = writeF(S, p, '', root, false, 'touch'); if (e) errs.push(`touch: cannot touch '${p}': ${e.split(': ').pop()}`); }); return { out: '', err: errs.join('\n'), code: errs.length ? 1 : 0 }; };
BASH.mkdir = (S, a, i, root) => {
  const fl = flags(a, { p: 0, m: 1, v: 0 }); if (fl.bad) return badOpt('mkdir', fl); const h = H(S); const errs = [];
  fl.rest.forEach(p => { const ap = rp(S, p); if (isDir(S, ap)) { if (!fl.f.p) errs.push(`mkdir: cannot create directory '${p}': File exists`); return; }
    const chain = []; let cur = ap; while (!isDir(S, cur)) { chain.unshift(cur); cur = parentOf(cur); }
    if (chain.length > 1 && !fl.f.p) { errs.push(`mkdir: cannot create directory '${p}': No such file or directory`); return; }
    if (!root && !userDir(parentOf(chain[0]))) { errs.push(`mkdir: cannot create directory '${p}': Permission denied`); return; }
    chain.forEach(d => h.dirs.push(d)); });
  return { out: '', err: errs.join('\n'), code: errs.length ? 1 : 0 };
};
BASH.cp = (S, a, i, root) => {
  const fl = flags(a, { p: 0, a: 0, r: 0, v: 0 }); const [src, dst] = fl.rest;
  if (!dst) return ko(`cp: missing destination file operand after '${src || ''}'\nTry 'cp --help' for more information.`);
  const r = readF(S, src, root, 'cp'); if (r.err) return ko(/Permission/.test(r.err) ? `cp: cannot open '${src}' for reading: Permission denied` : `cp: cannot stat '${src}': No such file or directory`);
  let d = rp(S, dst); if (isDir(S, d)) d = d.replace(/\/$/, '') + '/' + r.path.split('/').pop();
  const e = writeF(S, d, r.c, root, false, 'cp'); if (e) return ko(`cp: cannot create regular file '${dst}': ${e.split(': ').pop()}`);
  const sf = H(S).fs[r.path]; if (fl.f.p || fl.f.a) Object.assign(H(S).fs[d], { m: sf.m, o: sf.o, g: sf.g }); afterWrite(S, d); return ok('');
};
BASH.mv = (S, a, i, root) => {
  const [src, dst] = a.filter(x => !x.startsWith('-')); if (!dst) return ko(`mv: missing destination file operand after '${src || ''}'`);
  const s = rp(S, src); const h = H(S); if (!h.fs[s]) return ko(`mv: cannot stat '${src}': No such file or directory`);
  if (!root && !userDir(parentOf(s))) return ko(`mv: cannot move '${src}' to '${dst}': Permission denied`);
  let d = rp(S, dst); if (isDir(S, d)) d = d.replace(/\/$/, '') + '/' + s.split('/').pop();
  if (!isDir(S, parentOf(d))) return ko(`mv: cannot move '${src}' to '${dst}': No such file or directory`);
  if (!root && !userDir(parentOf(d))) return ko(`mv: cannot move '${src}' to '${dst}': Permission denied`);
  h.fs[d] = h.fs[s]; delete h.fs[s]; touchedFile(S, s, root, 'mv'); afterWrite(S, d); afterWrite(S, s); return ok('');
};
BASH.rm = (S, a, i, root) => { const fl = flags(a, { f: 0, r: 0, v: 0, i: 0 }); const h = H(S); const errs = []; fl.rest.forEach(p => { const ap = rp(S, p); if (!h.fs[ap]) { if (isDir(S, ap)) errs.push(`rm: cannot remove '${p}': Is a directory`); else if (!fl.f.f) errs.push(`rm: cannot remove '${p}': No such file or directory`); return; } if (!root && !userDir(parentOf(ap))) { errs.push(`rm: cannot remove '${p}': Permission denied`); return; } delete h.fs[ap]; touchedFile(S, ap, root, 'rm'); afterWrite(S, ap); }); return { out: '', err: errs.join('\n'), code: errs.length ? 1 : 0 }; };
BASH.chmod = (S, a, i, root) => {
  const [mode, ...files] = a.filter(x => x !== '-v'); if (!files.length) return ko(`chmod: missing operand after '${mode || ''}'\nTry 'chmod --help' for more information.`); const h = H(S); const errs = [];
  files.forEach(p => { const ap = rp(S, p); const f = h.fs[ap]; if (!f) { errs.push(`chmod: cannot access '${p}': No such file or directory`); return; } if (!root && f.o !== S.user) { errs.push(`chmod: changing permissions of '${p}': Operation not permitted`); return; }
    if (/^[0-7]{3,4}$/.test(mode)) f.m = mode.slice(-3);
    else { const m = mode.match(/^([ugoa]*)([+\-=])([rwx]*)$/); if (!m) { errs.push(`chmod: invalid mode: '${mode}'\nTry 'chmod --help' for more information.`); return; } let v = parseInt(f.m, 8); const who = m[1] || 'a'; const bits = (m[3].includes('r') ? 4 : 0) | (m[3].includes('w') ? 2 : 0) | (m[3].includes('x') ? 1 : 0); let mask = 0; if (/[ua]/.test(who)) mask |= bits << 6; if (/[ga]/.test(who)) mask |= bits << 3; if (/[oa]/.test(who)) mask |= bits; if (m[2] === '+') v |= mask; else if (m[2] === '-') v &= ~mask; else { let clr = 0; if (/[ua]/.test(who)) clr |= 0o700; if (/[ga]/.test(who)) clr |= 0o070; if (/[oa]/.test(who)) clr |= 0o007; v = (v & ~clr) | mask; } f.m = v.toString(8).padStart(3, '0'); }
    CPL.auditEmit(S.L, S.host, { path: ap, mode: 'a', comm: 'chmod', exe: '/usr/bin/chmod', auid: 1000, euid: root ? 0 : 1000, cwd: S.cwd }); });
  return { out: '', err: errs.join('\n'), code: errs.length ? 1 : 0 };
};
BASH.chown = (S, a, i, root) => { const [spec, ...files] = a.filter(x => !x.startsWith('-')); if (!root) return ko(`chown: changing ownership of '${files[0] || ''}': Operation not permitted`); const [o, g] = String(spec).split(':'); const errs = []; files.forEach(p => { const f = H(S).fs[rp(S, p)]; if (!f) { errs.push(`chown: cannot access '${p}': No such file or directory`); return; } if (o) f.o = o; if (g) f.g = g; }); return { out: '', err: errs.join('\n'), code: errs.length ? 1 : 0 }; };
BASH.chgrp = (S, a, i, root) => { const x = a.filter(y => !y.startsWith('-')); return BASH.chown(S, [':' + x[0], ...x.slice(1)], i, root); };
BASH.stat = (S, a) => {
  const fl = flags(a, { c: 1, L: 0 }); if (fl.bad) return badOpt('stat', fl); const h = H(S); const out = [], errs = [];
  fl.rest.forEach(p => { const ap = rp(S, p); const f = h.fs[ap]; const d = isDir(S, ap); if (!f && !d) { errs.push(`stat: cannot statx '${p}': No such file or directory`); return; }
    const m = d ? '755' : f.m, o = d ? (userDir(ap) ? 'quentin' : 'root') : f.o, g = d ? (userDir(ap) ? 'quentin' : 'root') : f.g, sz = d ? 4096 : U.sizeOf(f.c);
    const gid = { root: 0, shadow: 42, adm: 4, 'www-data': 33 }[g]; const uid = { root: 0, 'www-data': 33 }[o];
    if (fl.f.c) out.push(fl.f.c.replace(/%a/g, String(parseInt(m, 8).toString(8))).replace(/%A/g, modeStr(m, d)).replace(/%U/g, o).replace(/%G/g, g).replace(/%n/g, p).replace(/%s/g, sz).replace(/%y/g, iso(S.L.now) + ' ' + U.fmtHM(S.L.now) + ':00.000000000 +0100'));
    else out.push(`  File: ${p}\n  Size: ${sz}      \tBlocks: 8          IO Block: 4096   ${d ? 'directory' : 'regular file'}\nDevice: 254,1\tInode: ${1300 + ap.length * 7}      Links: 1\nAccess: (0${m}/${modeStr(m, d)})  Uid: (${String(uid != null ? uid : 1000).padStart(5)}/${o.padStart(8)})   Gid: (${String(gid != null ? gid : 1000).padStart(5)}/${g.padStart(8)})\nModify: ${iso(S.L.now)} ${U.fmtHM(S.L.now)}:00.000000000 +0100`); });
  return { out: out.join('\n'), err: errs.join('\n'), code: errs.length ? 1 : 0 };
};
BASH.ls = (S, a, i, root) => {
  const fl = flags(a, { l: 0, a: 0, A: 0, h: 0, d: 0, t: 0, r: 0, '1': 0 }); if (fl.bad) return badOpt('ls', fl);
  const h = H(S); const targets = fl.rest.length ? fl.rest : ['.']; const out = [], errs = [];
  // colonnes de « ls -l » : largeurs calculées sur le lot affiché, comme coreutils
  const meta = (name, p, d) => { const f = h.fs[p]; const m = d ? '755' : f.m, o = d ? (userDir(p) ? 'quentin' : 'root') : f.o, g = d ? (userDir(p) ? 'quentin' : 'root') : f.g; const sz = d ? 4096 : U.sizeOf(f.c); return { name, mode: modeStr(m, d), n: String(d ? 2 : 1), o, g, sz: String(fl.f.h && sz >= 1024 ? (sz / 1024).toFixed(1).replace(/\.0$/, '') + 'K' : sz) }; };
  const long = rows => { const w = k => Math.max(...rows.map(r => r[k].length)); const wn = w('n'), wo = w('o'), wg = w('g'), ws = w('sz'); return rows.map(r => `${r.mode} ${r.n.padStart(wn)} ${r.o.padEnd(wo)} ${r.g.padEnd(wg)} ${r.sz.padStart(ws)} ${lsDate(S.L.now)} ${r.name}`); };
  const files = [];
  targets.forEach(t => { const p = rp(S, t);
    if (h.fs[p]) { files.push(meta(t, p, false)); return; }
    if (!isDir(S, p)) { errs.push(`ls: cannot access '${t}': No such file or directory`); return; }
    if (fl.f.d) { files.push(meta(t, p, true)); return; }
  });
  if (files.length) out.push(...(fl.f.l ? long(files) : files.map(r => r.name)));
  targets.forEach(t => { const p = rp(S, t);
    if (h.fs[p] || !isDir(S, p) || fl.f.d) return;
    if ((p === '/root' || p === '/var/log/audit') && !root) { errs.push(`ls: cannot open directory '${t}': Permission denied`); return; }
    const kids = new Set(); Object.keys(h.fs).concat(h.dirs).forEach(x => { if (x !== p && parentOf(x) === p) kids.add(x); });
    const items = [...kids].sort().map(x => meta(x.slice(p === '/' ? 1 : p.length + 1), x, isDir(S, x))).filter(r => fl.f.a || fl.f.A || !r.name.startsWith('.'));
    if (fl.f.a) items.unshift(meta('.', p, true), meta('..', parentOf(p) || '/', true));
    if (targets.length > 1) { if (out.length) out.push(''); out.push(t + ':'); }
    if (fl.f.l) { out.push(`total ${items.filter(r => r.name !== '.' && r.name !== '..').length * 4 + (fl.f.a ? 8 : 0)}`); out.push(...long(items)); }
    else out.push(fl.f['1'] ? items.map(r => r.name).join('\n') : items.map(r => r.name).join('  '));
  });
  return { out: out.join('\n'), err: errs.join('\n'), code: errs.length ? 2 : 0 };
};
BASH.find = (S, a, i, root) => {
  const dir = a[0] && !a[0].startsWith('-') ? a[0] : '.'; const rest = a[0] && !a[0].startsWith('-') ? a.slice(1) : a; const o = {};
  for (let k = 0; k < rest.length; k++) { if (rest[k] === '-name') o.name = rest[++k]; else if (rest[k] === '-perm') o.perm = rest[++k]; else if (rest[k] === '-type') o.type = rest[++k]; else if (['-mtime', '-user', '-maxdepth', '-newer'].includes(rest[k])) k++; else if (rest[k] === '-print') continue; else return ko(`find: unknown predicate \`${rest[k]}'`); }
  if (o.perm === '-4000' || o.perm === '/4000' || o.perm === '-u=s') { const list = ['/usr/bin/chfn', '/usr/bin/chsh', '/usr/bin/gpasswd', '/usr/bin/mount', '/usr/bin/newgrp', '/usr/bin/passwd', '/usr/bin/su', '/usr/bin/sudo', '/usr/bin/umount', '/usr/lib/dbus-1.0/dbus-daemon-launch-helper', '/usr/lib/openssh/ssh-keysign']; return root ? ok(list.join('\n')) : { out: list.join('\n'), err: 'find: \'/root\': Permission denied\nfind: \'/var/log/audit\': Permission denied', code: 1 }; }
  const p = rp(S, dir); const h = H(S); const re = o.name ? new RegExp('^' + o.name.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$') : null;
  const all = (o.type === 'd' ? h.dirs : o.type === 'f' ? Object.keys(h.fs) : Object.keys(h.fs).concat(h.dirs)).filter(x => x === p || x.startsWith(p === '/' ? '/' : p + '/')).filter(x => !re || re.test(x.split('/').pop())).sort();
  return ok(all.map(x => dir === '.' ? '.' + x.slice(p.length) : dir.replace(/\/$/, '') + x.slice(p.length)).join('\n'));
};
BASH.sha256sum = (S, a, stdin, root) => { const files = a.filter(x => !x.startsWith('-')); if (!files.length) return ok(sha256(stdin) + '  -'); const out = [], errs = []; files.forEach(p => { const r = readF(S, p, root, 'sha256sum'); if (r.err) errs.push(r.err); else out.push(`${sha256(r.c)}  ${p}`); }); return { out: out.join('\n'), err: errs.join('\n'), code: errs.length ? 1 : 0 }; };
BASH.md5sum = () => ko('md5sum : MD5 n\'est plus admis comme empreinte de preuve chez Aurora (collisions connues), utilise sha256sum.', 1);
BASH.ss = (S, a, i, root) => ok('State  Recv-Q Send-Q Local Address:Port  Peer Address:Port Process\nLISTEN 0      511          0.0.0.0:443        0.0.0.0:*' + (root ? '     users:(("nginx",pid=812,fd=6))' : '') + '\nLISTEN 0      511          0.0.0.0:80         0.0.0.0:*' + (root ? '     users:(("nginx",pid=812,fd=5))' : '') + '\nLISTEN 0      128          0.0.0.0:22         0.0.0.0:*' + (root ? '     users:(("sshd",pid=734,fd=3))' : '') + '\nUNCONN 0      0          127.0.0.1:323        0.0.0.0:*' + (root ? '     users:(("chronyd",pid=655,fd=5))' : ''));
BASH.ip = (S, a) => /^(-br|-brief)$/.test(a[0] || '') || a[0] === 'a' || a[0] === 'addr' ? ok('lo               UNKNOWN        127.0.0.1/8 ::1/128\nens18            UP             10.20.0.21/24 fe80::be24:11ff:fe4a:2c01/64') : a[0] === 'r' || a[0] === 'route' ? ok('default via 10.20.0.1 dev ens18 onlink\n10.20.0.0/24 dev ens18 proto kernel scope link src 10.20.0.21') : ko('Object "' + (a[0] || '') + '" is unknown, try "ip help".', 255);
BASH.man = (S, a) => ko(`Pas de page de manuel dans le simulateur pour ${a[0] || '?'} : essaie « ${a[0] || 'commande'} --help » ou la commande help.`, 16);
BASH.logger = () => ok('');

// ===================================================================== bash : effets de bord et journal système
function afterWrite(S, path) { CPL.ev(S.L, 'write', { host: S.host, path }); }
const jlog = (L, unit, msg, pid) => { const h = L.h[W]; h.jlog = h.jlog || []; h.jlog.push({ t: L.now, unit, msg, pid }); };
CPL.jlog = jlog;
const dayEn = min => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(Date.UTC(2026, 11, 1) + min * 60e3).getUTCDay()];
const sysDate = min => `${dayEn(min)} ${iso(min)} ${U.fmtHM(min)}:00 CET`;
const ago = (L, t) => { const m = L.now - t; const d = Math.floor(m / 1440); return d >= 7 ? `${Math.floor(d / 7)} week${d >= 14 ? 's' : ''} ${d % 7} days ago` : d ? `${d} day${d > 1 ? 's' : ''} ${Math.floor(m % 1440 / 60)}h ago` : m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}min ago` : `${Math.max(m, 0)}min ago`; };
const shadowDays = isoDate => Math.floor(Date.UTC(+isoDate.slice(0, 4), +isoDate.slice(5, 7) - 1, +isoDate.slice(8, 10)) / 864e5);
const today = L => shadowDays(iso(L.now));
CPL.shadowToday = today;
function shadowEdit(S, user, fn) {
  const h = H(S); const f = h.fs['/etc/shadow'];
  const Ls = lines(f.c); const i = Ls.findIndex(l => l.split(':')[0] === user); if (i < 0) return false;
  const p = Ls[i].split(':'); while (p.length < 9) p.push(''); fn(p); Ls[i] = p.join(':'); f.c = Ls.join('\n');
  h.lock[user] = p[1].startsWith('!'); h.expire[user] = p[7] === '' ? null : +p[7];
  return true;
}
CPL.shadowField = (L, host, user) => { const l = lines(L.h[host].fs['/etc/shadow'].c).find(x => x.split(':')[0] === user); return l ? l.split(':') : null; };

// ===================================================================== bash : services (systemd 252)
const UNIT = { sshd: 'ssh', ssh: 'ssh', chronyd: 'chrony', chrony: 'chrony', auditd: 'auditd', rsyslog: 'rsyslog', syslog: 'rsyslog', nginx: 'nginx', 'systemd-journald': 'systemd-journald', journald: 'systemd-journald', cron: 'cron' };
const unitOf = s => UNIT[String(s || '').replace(/\.service$/, '')];
function journaldEffective(L) {
  const h = L.h[W]; const files = ['/etc/systemd/journald.conf'].concat(Object.keys(h.fs).filter(p => /^\/etc\/systemd\/journald\.conf\.d\/[^/]+\.conf$/.test(p)).sort());
  const o = {}; files.forEach(p => Object.assign(o, CPL.ini(h.fs[p].c, 'Journal')));
  const st = (o.Storage || 'auto').toLowerCase();
  const storage = st === 'persistent' || (st === 'auto' && h.dirs.includes('/var/log/journal')) ? 'persistent' : st === 'none' ? 'none' : 'volatile';
  return { storage, maxRet: o.MaxRetentionSec || '', maxUse: o.SystemMaxUse || '' };
}
CPL.journaldEffective = journaldEffective;
function chronySources(L) {
  const h = L.h[W]; const out = [];
  const add = c => String(c || '').split('\n').map(l => l.replace(/#.*$/, '').trim()).forEach(l => { const m = l.match(/^(server|pool)\s+(\S+)/); if (m) out.push({ kind: m[1], host: m[2] }); });
  add(h.fs['/etc/chrony/chrony.conf'] && h.fs['/etc/chrony/chrony.conf'].c);
  return out;
}
function chronySourceDir(L) { const h = L.h[W]; const out = []; Object.keys(h.fs).filter(p => /^\/etc\/chrony\/sources\.d\/[^/]+\.sources$/.test(p)).sort().forEach(p => String(h.fs[p].c).split('\n').map(l => l.replace(/#.*$/, '').trim()).forEach(l => { const m = l.match(/^(server|pool)\s+(\S+)/); if (m) out.push({ kind: m[1], host: m[2] }); })); return out; }
function chronyApply(L, which) {
  const h = L.h[W]; h.chronyRun.conf = which === 'all' || !h.chronyRun.conf ? chronySources(L) : h.chronyRun.conf; h.chronyRun.dir = chronySourceDir(L);
  const all = h.chronyRun.conf.concat(h.chronyRun.dir);
  const good = all.find(s => /^(ntp\.aurora\.local|10\.10\.0\.10)$/.test(s.host));
  h.chronyRun.synced = !!good; h.chronyRun.src = good ? 'ntp.aurora.local' : 'pool';
}
CPL.chronyApply = chronyApply;
const denied = (verb, u) => ko(`Failed to ${verb} ${u}.service: Interactive authentication required.\nSee system logs and 'systemctl status ${u}.service' for details.`, 1);
BASH.systemctl = (S, a, i, root) => {
  const L = S.L, h = H(S); const args = a.filter(x => !x.startsWith('-')); const verb = args[0]; const names = args.slice(1);
  if (!verb || verb === 'list-units') return ok('  UNIT                     LOAD   ACTIVE SUB     DESCRIPTION\n' + Object.entries(h.services).map(([k, s]) => `  ${(k + '.service').padEnd(24)} loaded ${s.active ? 'active ' : 'failed '} ${s.active ? 'running' : 'failed '} ${s.desc}`).join('\n') + `\n\nLOAD   = Reflects whether the unit definition was properly loaded.\nACTIVE = The high-level unit activation state, i.e. generalization of SUB.\nSUB    = The low-level unit activation state, values depend on unit type.\n${Object.keys(h.services).length} loaded units listed.`);
  if (verb === 'daemon-reload') return root ? ok('') : ko('Failed to reload daemon: Interactive authentication required.');
  if (!names.length) return ko(`Too few arguments.`, 1);
  const out = [], errs = []; let code = 0;
  for (const n of names) {
    const u = unitOf(n); const s = u && h.services[u];
    if (!s) { errs.push(verb === 'status' ? `Unit ${n.replace(/\.service$/, '')}.service could not be found.` : `Failed to ${verb} ${n.replace(/\.service$/, '')}.service: Unit ${n.replace(/\.service$/, '')}.service not found.`); code = verb === 'status' ? 4 : 5; continue; }
    if (verb === 'is-active') { out.push(s.active ? 'active' : 'failed'); if (!s.active) code = 3; continue; }
    if (verb === 'is-enabled') { out.push(s.static ? 'static' : s.enabled ? 'enabled' : 'disabled'); if (!s.enabled) code = 1; continue; }
    if (verb === 'status') {
      const pidLine = { ssh: `"sshd: /usr/sbin/sshd -D [listener] 0 of 10-100 startups"`, nginx: '"nginx: master process /usr/sbin/nginx -g daemon on; master_process on;"', auditd: '/sbin/auditd', rsyslog: '/usr/sbin/rsyslogd -n -iNONE', 'systemd-journald': '/lib/systemd/systemd-journald', chrony: '/usr/sbin/chronyd -F 1', cron: '/usr/sbin/cron -f' }[u];
      const tail = (h.jlog || []).filter(x => x.unit === u).slice(-4).map(x => `${unixDate(x.t).slice(4, 19)} srv-web01 ${x.msg}`);
      out.push(`${s.active ? '●' : '×'} ${u}.service - ${s.desc}\n     Loaded: loaded (/lib/systemd/system/${u}.service; ${s.static ? 'static' : s.enabled ? 'enabled' : 'disabled'}; preset: enabled)\n     Active: ${s.active ? `active (running) since ${sysDate(s.since)}; ${ago(L, s.since)}` : 'failed (Result: exit-code)'}\n   Main PID: ${s.pid} (${u === 'ssh' ? 'sshd' : u === 'chrony' ? 'chronyd' : u === 'rsyslog' ? 'rsyslogd' : u})\n      Tasks: ${u === 'nginx' ? 5 : 1} (limit: 4645)\n     Memory: ${u === 'systemd-journald' ? '18.4M' : '4.1M'}\n     CGroup: /system.slice/${u}.service\n             └─${s.pid} ${pidLine}` + (tail.length ? '\n\n' + tail.join('\n') : ''));
      if (!s.active) code = 3; continue;
    }
    if (!['start', 'stop', 'restart', 'reload', 'try-restart', 'reload-or-restart', 'enable', 'disable'].includes(verb)) { errs.push(`Unknown command verb ${verb}.`); code = 1; break; }
    if (!root) return denied(verb, u);
    if (u === 'auditd' && ['stop', 'restart', 'try-restart', 'reload-or-restart'].includes(verb)) { errs.push(`Failed to ${verb} auditd.service: Operation refused, unit auditd.service may be requested by dependency only (it is configured to refuse manual start/stop).\nSee system logs and 'systemctl status auditd.service' for details.`); code = 1; continue; }
    if (verb === 'enable' || verb === 'disable') { s.enabled = verb === 'enable'; out.push(verb === 'enable' ? `Synchronizing state of ${u}.service with SysV service script with /lib/systemd/systemd-sysv-install.\nExecuting: /lib/systemd/systemd-sysv-install enable ${u}` : `Removed "/etc/systemd/system/multi-user.target.wants/${u}.service".`); continue; }
    if (verb === 'stop') { s.active = false; continue; }
    if (u === 'ssh') { const r = CPL.sshdReload(L, W); if (r.errors.length) { errs.push(`Job for ssh.service failed because the control process exited with error code.\nSee "systemctl status ssh.service" and "journalctl -xeu ssh.service" for details.`); jlog(L, 'ssh', `sshd[${s.pid}]: ${r.errors[0]}`); code = 1; continue; } jlog(L, 'ssh', verb === 'reload' ? `sshd[${s.pid}]: Received SIGHUP; restarting.` : `sshd[${s.pid}]: Server listening on 0.0.0.0 port 22.`); if (verb !== 'reload') { s.pid += 3; s.since = L.now; } }
    if (u === 'systemd-journald') { if (verb === 'reload') { errs.push('Failed to reload systemd-journald.service: Job type reload is not applicable for unit systemd-journald.service.'); code = 1; continue; } const j = journaldEffective(L); h.journald = j; if (j.storage === 'persistent' && !h.dirs.includes('/var/log/journal')) h.dirs.push('/var/log/journal', '/var/log/journal/4f1c2a9be3d84b6c8e0a51d27c63f9a0'); s.pid += 7; s.since = L.now; jlog(L, 'systemd-journald', `systemd-journald[${s.pid}]: ${j.storage === 'persistent' ? 'System Journal (/var/log/journal/4f1c2a9be3d84b6c8e0a51d27c63f9a0) is 8.0M, max 4.0G, 3.9G free.' : 'Runtime Journal (/run/log/journal/4f1c2a9be3d84b6c8e0a51d27c63f9a0) is 8.0M, max 78.4M, 70.4M free.'}`); }
    if (u === 'chrony') { if (verb === 'reload') { errs.push('Failed to reload chrony.service: Job type reload is not applicable for unit chrony.service.'); code = 1; continue; } chronyApply(L, 'all'); s.pid += 5; s.since = L.now; jlog(L, 'chrony', `chronyd[${s.pid}]: chronyd version 4.3 starting (+CMDMON +NTP +REFCLOCK +RTC +PRIVDROP +SCFILTER +SIGND +ASYNCDNS +NTS +SECHASH +IPV6 -DEBUG)`); if (h.chronyRun.synced) jlog(L, 'chrony', `chronyd[${s.pid}]: Selected source 10.10.0.10 (ntp.aurora.local)`); }
    if (u === 'auditd' && verb === 'reload') { const pc = CPL.kv(h.fs['/etc/audit/plugins.d/syslog.conf'].c); h.audit.plugin = pc.active === 'yes'; jlog(L, 'auditd', `auditd[${h.audit.pid}]: Audit daemon is reconfiguring`); continue; }
    if (['nginx', 'rsyslog', 'cron'].includes(u) && verb !== 'reload') { s.pid += 2; s.since = L.now; }
    s.active = true;
  }
  return { out: out.join('\n'), err: errs.join('\n'), code };
};
BASH.service = (S, a, i, root) => a[0] === 'auditd' && /^(restart|reload|rotate)$/.test(a[1] || '') ? (root ? (() => { const h = H(S); const pc = CPL.kv(h.fs['/etc/audit/plugins.d/syslog.conf'].c); h.audit.plugin = pc.active === 'yes'; return ok(a[1] === 'restart' ? 'Stopping auditd: OK\nStarting auditd: OK' : 'Reconfiguring: OK'); })() : ko('Stopping auditd: /etc/init.d/auditd: you must be root to change audit settings', 4)) : BASH.systemctl(S, [a[1] || 'status', a[0] || ''], i, root);
BASH.pkill = BASH.killall = (S, a, i, root) => { if (!root) return ko('pkill: killing pid 612 failed: Operation not permitted', 1); if (a.includes('auditd') && (a.includes('-HUP') || a.includes('-SIGHUP') || a.includes('-1'))) { const h = H(S); const pc = CPL.kv(h.fs['/etc/audit/plugins.d/syslog.conf'].c); h.audit.plugin = pc.active === 'yes'; jlog(S.L, 'auditd', `auditd[${h.audit.pid}]: Audit daemon is reconfiguring`); return ok(''); } return ko('pkill : seul le rechargement de configuration d\'auditd (pkill -HUP auditd) est simulé ici', 1); };
BASH.journalctl = (S, a, i, root) => {
  const L = S.L, h = H(S); const fl = flags(a, { u: 1, n: 1, p: 1, g: 1, b: 0, x: 0, e: 0, f: 0, 'disk-usage': 0, since: 1, 'no-pager': 0, unit: 1, grep: 1, 'vacuum-time': 1, header: 0, k: 0 });
  if (fl.bad) return ko(`journalctl: unrecognized option '${fl.bad}'`, 1);
  if (fl.f['disk-usage']) return ok(h.journald.storage === 'persistent' ? 'Archived and active journals take 56.0M in the file system.' : 'Archived and active journals take 8.0M in the file system.');
  if (fl.f['vacuum-time']) return root ? ok(`Vacuuming done, freed 0B of archived journals from ${h.journald.storage === 'persistent' ? '/var/log/journal' : '/run/log/journal'}.`) : ko('Failed to open journal directory: Permission denied');
  if (fl.f.header) return ok(`File path: ${h.journald.storage === 'persistent' ? '/var/log/journal/4f1c2a9be3d84b6c8e0a51d27c63f9a0/system.journal' : '/run/log/journal/4f1c2a9be3d84b6c8e0a51d27c63f9a0/system.journal'}\nFile ID: 6be8e2d93a3c4a6f9d5e1f27b4c08a11\nMachine ID: 4f1c2a9be3d84b6c8e0a51d27c63f9a0\nState: ONLINE\nCompatible flags: TAIL_ENTRY_BOOT_ID\nIncompatible flags: COMPRESSED-ZSTD KEYED-HASH COMPACT\nHead realtime timestamp: ${sysDate(U.at(9, 3, 11))}\nTail realtime timestamp: ${sysDate(L.now)}`);
  const unit = unitOf(fl.f.u || fl.f.unit) || (fl.f.u || fl.f.unit || null);
  let rows = (h.jlog || []).filter(x => !unit || x.unit === unit);
  if (fl.f.g || fl.f.grep) { const re = new RegExp(fl.f.g || fl.f.grep, 'i'); rows = rows.filter(x => re.test(x.msg)); }
  if (fl.f.n) rows = rows.slice(-(+fl.f.n));
  if (!rows.length) return ok('-- No entries --');
  return ok(rows.map(x => `${unixDate(x.t).slice(4, 19)} srv-web01 ${x.msg}`).join('\n'));
};
BASH.sshd = (S, a, i, root) => {
  if (!a.length) return ko('sshd re-exec requires execution with an absolute path', 1);
  if (!root) return ko('sshd: no hostkeys available -- exiting.', 1);
  const r = CPL.sshdEffective(S.L, W);
  if (a[0] === '-t') return r.errors.length ? ko(r.errors.join('\n'), 255) : ok('');
  if (a[0] === '-T') { if (r.errors.length) return ko(r.errors.join('\n'), 255); const e = r.eff; const order = ['port', 'addressfamily', 'listenaddress', 'usepam', 'logingracetime', 'x11forwarding', 'x11displayoffset', 'maxauthtries', 'maxsessions', 'clientaliveinterval', 'clientalivecountmax', 'permitrootlogin', 'pubkeyauthentication', 'passwordauthentication', 'kbdinteractiveauthentication', 'permitemptypasswords', 'printmotd', 'banner', 'loglevel', 'allowtcpforwarding', 'allowagentforwarding', 'subsystem', 'acceptenv']; const fix = { addressfamily: 'any', listenaddress: '[::]:22\nlistenaddress 0.0.0.0:22', x11displayoffset: '10' }; return ok(order.map(k => `${k} ${k in e ? (k === 'logingracetime' ? e[k].replace(/^2m$/, '120') : e[k]) : fix[k]}`).filter(l => !/ undefined$/.test(l)).join('\n')); }
  return ko(`sshd: illegal option -- ${a[0].replace(/^-/, '')}\nusage: sshd [-46DdeGiqTtV] [-C connection_spec] [-c host_cert_file]\n            [-E log_file] [-f config_file] [-g login_grace_time]\n            [-h host_key_file] [-o option] [-p port] [-u len]`, 1);
};
BASH.sysctl = (S, a, i, root) => {
  const h = H(S); const out = [];
  if (!a.length) return ko('Usage:\n sysctl [options] [variable[=value] ...]\n\nOptions:\n  -a, --all            display all variables\n  -p, --load[=<file>]  read values from file\n  -w, --write          enable writing a value to variable\n      --system         read values from all system directories', 255);
  if (a[0] === '-a' || a[0] === '--all') return ok(Object.keys(h.sysctl).sort().map(k => `${k} = ${h.sysctl[k]}`).join('\n'));
  const setKey = (k, v) => { if (!(k in h.sysctl)) return `sysctl: cannot stat /proc/sys/${k.replace(/\./g, '/')}: No such file or directory`; if (!root) return `sysctl: permission denied on key "${k}"`; h.sysctl[k] = /^\d+$/.test(v) ? +v : v; out.push(`${k} = ${v}`); return null; };
  if (a[0] === '--system' || a[0] === '-p') {
    if (!root) return ko(`sysctl: permission denied on key "${Object.keys(CPL.sysctlPersist(S.L, W))[0] || 'kernel.printk'}"`, 255);
    const files = a[0] === '--system' ? CPL.sysctlFiles(S.L, W) : [a[1] || '/etc/sysctl.conf']; const errs = [];
    if (a[0] === '--system') out.push('* Applying /usr/lib/sysctl.d/50-pid-max.conf ...', 'kernel.pid_max = 4194304');
    files.forEach(p => { const f = h.fs[p]; if (!f) { errs.push(`sysctl: cannot open "${p}": No such file or directory`); return; } if (a[0] === '--system') out.push(`* Applying ${p} ...`); String(f.c).split('\n').map(l => l.replace(/#.*$/, '').trim()).filter(Boolean).forEach(l => { const m = l.match(/^([\w.\-/]+)\s*=\s*(\S+)/); if (!m) { errs.push(`sysctl: ${p}(${l}): invalid syntax, continuing...`); return; } const e = setKey(m[1].replace(/\//g, '.'), m[2]); if (e) errs.push(e); }); });
    return { out: out.join('\n'), err: errs.join('\n'), code: errs.length ? 255 : 0 };
  }
  const w = a[0] === '-w'; const errs = [];
  (w ? a.slice(1) : a).forEach(x => { const m = x.match(/^([\w.\-/]+)=(\S+)$/); if (m) { const e = setKey(m[1], m[2]); if (e) errs.push(e); return; } if (x.startsWith('-')) return; if (!(x in h.sysctl)) errs.push(`sysctl: cannot stat /proc/sys/${x.replace(/\./g, '/')}: No such file or directory`); else out.push(`${x} = ${h.sysctl[x]}`); });
  return { out: out.join('\n'), err: errs.join('\n'), code: errs.length ? 255 : 0 };
};

// ===================================================================== bash : paquets (apt 2.6.1)
const PKG_DESC = { 'openssh-server': 'secure shell (SSH) server, for secure access from remote machines', 'openssh-client': 'secure shell (SSH) client, for secure access to remote machines', libssl3: 'Secure Sockets Layer toolkit - shared libraries', openssl: 'Secure Sockets Layer toolkit - cryptographic utility', nginx: 'small, powerful, scalable web/proxy server', auditd: 'User space tools for security auditing', 'audispd-plugins': 'Plugins for the audit event dispatcher', 'openscap-scanner': 'OpenSCAP Scanner', 'ssg-debian': 'SCAP Guides and benchmarks targeting Debian 12', lynis: 'security auditing tool for Unix based systems', chrony: 'Versatile implementation of the Network Time Protocol', telnet: 'transitional dummy package for inetutils-telnet default switch', 'inetutils-telnet': 'telnet client', rsyslog: 'reliable system and kernel logging daemon', sudo: 'Provide limited super user privileges to specific users', curl: 'command line tool for transferring data with URL syntax' };
const aptLock = () => ko('E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)\nE: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?', 100);
const aptHead = 'Reading package lists... Done\nBuilding dependency tree... Done\nReading state information... Done';
function aptDo(S, act, pkgs) {
  const h = H(S), L = S.L; const out = [];
  if (act === 'upgrade') {
    out.push(`Calculating upgrade... Done\nThe following packages will be upgraded:\n  ${pkgs.join(' ')}\n${pkgs.length} upgraded, 0 newly installed, 0 to remove and 0 not upgraded.\nNeed to get 4,812 kB of archives.\nAfter this operation, 12.3 kB of additional disk space will be used.`);
    pkgs.forEach((p, k) => out.push(`Get:${k + 1} http://security.debian.org/debian-security bookworm-security/main amd64 ${p} amd64 ${h.upg[p]} [${[2190, 984, 1514, 124][k % 4]} kB]`));
    pkgs.forEach(p => out.push(`Preparing to unpack .../${p}_${h.upg[p].replace(/^\d+:/, '')}_amd64.deb ...\nUnpacking ${p} (${h.upg[p]}) over (${h.pkgs[p]}) ...`));
    pkgs.forEach(p => { out.push(`Setting up ${p} (${h.upg[p]}) ...`); h.pkgs[p] = h.upg[p]; delete h.upg[p]; });
    if (pkgs.includes('openssh-server')) { out.push('rescue-ssh.target is a disabled or a static unit not running, not starting it.\nssh.socket is a disabled or a static unit not running, not starting it.'); CPL.sshdReload(L, W); jlog(L, 'ssh', `sshd[${h.services.ssh.pid}]: Server listening on 0.0.0.0 port 22.`); }
    out.push('Processing triggers for man-db (2.11.2-2) ...\nProcessing triggers for libc-bin (2.36-9+deb12u13) ...');
    CPL.ev(L, 'apt', { act, pkgs });
    return out.join('\n');
  }
  const rm = act === 'purge' ? ' (purge)' : '';
  out.push(`The following packages will be REMOVED:\n  ${pkgs.map(p => p + (act === 'purge' ? '*' : '')).join(' ')}\n0 upgraded, 0 newly installed, ${pkgs.length} to remove and ${Object.keys(h.upg).length} not upgraded.\nAfter this operation, ${pkgs.length * 187} kB disk space will be freed.\n(Reading database ... 41873 files and directories currently installed.)`);
  pkgs.forEach(p => { out.push(`Removing ${p} (${h.pkgs[p]})${rm} ...`); delete h.pkgs[p]; });
  out.push('Processing triggers for man-db (2.11.2-2) ...');
  CPL.ev(L, 'apt', { act, pkgs });
  return out.join('\n');
}
BASH.apt = BASH['apt-get'] = (S, a, i, root, full) => {
  const h = H(S); const yes = a.some(x => /^(-y|--yes|--assume-yes|-qy|-yq)$/.test(x)); const args = a.filter(x => !x.startsWith('-')); const verb = args[0]; const pk = args.slice(1);
  if (!verb) return ko(full[0] === 'apt' ? 'apt 2.6.1 (amd64)\nUsage: apt [options] command\n\nMost used commands:\n  list - list packages based on package names\n  update - update list of available packages\n  install - install packages\n  remove - remove packages\n  purge - remove packages and configuration files\n  upgrade - upgrade the system by installing/upgrading packages' : 'E: Invalid operation', 1);
  if (verb === 'list') {
    if (a.includes('--upgradable')) return ok('Listing... Done\n' + Object.keys(h.upg).sort().map(p => `${p}/stable-security ${h.upg[p]} amd64 [upgradable from: ${h.pkgs[p]}]`).join('\n'));
    const hits = Object.keys(h.pkgs).sort().filter(p => !pk.length || pk.some(x => new RegExp('^' + x.replace(/\*/g, '.*') + '$').test(p)));
    return ok('Listing... Done\n' + hits.map(p => `${p}/stable,now ${h.pkgs[p]} amd64 [installed${h.upg[p] ? ',upgradable to: ' + h.upg[p] : ''}]`).join('\n'));
  }
  if (verb === 'show' || verb === 'policy') { const p = pk[0]; if (!h.pkgs[p]) return ko(`N: Unable to locate package ${p}`, 100); return ok(`${p}:\n  Installed: ${h.pkgs[p]}\n  Candidate: ${h.upg[p] || h.pkgs[p]}\n  Version table:\n${h.upg[p] ? `     ${h.upg[p]} 500\n        500 http://security.debian.org/debian-security bookworm-security/main amd64 Packages\n` : ''} *** ${h.pkgs[p]} 100\n        100 /var/lib/dpkg/status`); }
  if (!root) return aptLock();
  if (verb === 'update') return ok(`Hit:1 http://deb.debian.org/debian bookworm InRelease\nHit:2 http://deb.debian.org/debian bookworm-updates InRelease\nGet:3 http://security.debian.org/debian-security bookworm-security InRelease [48.0 kB]\nGet:4 http://security.debian.org/debian-security bookworm-security/main amd64 Packages [281 kB]\nFetched 329 kB in 1s (412 kB/s)\n${aptHead}\n${Object.keys(h.upg).length ? Object.keys(h.upg).length + ' packages can be upgraded. Run \'apt list --upgradable\' to see them.' : 'All packages are up to date.'}`);
  let act, pkgs;
  if (verb === 'upgrade' || verb === 'full-upgrade' || verb === 'dist-upgrade') { act = 'upgrade'; pkgs = Object.keys(h.upg); if (!pkgs.length) return ok(`${aptHead}\nCalculating upgrade... Done\n0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.`); }
  else if (verb === 'install') {
    if (!pk.length) return ok(`${aptHead}\n0 upgraded, 0 newly installed, 0 to remove and ${Object.keys(h.upg).length} not upgraded.`);
    const unknown = pk.find(p => !h.pkgs[p] && !PKG_DESC[p]); if (unknown) return ko(`${aptHead}\nE: Unable to locate package ${unknown}`, 100);
    const up = pk.filter(p => h.upg[p]); const already = pk.filter(p => h.pkgs[p] && !h.upg[p]);
    if (!up.length) return ok(`${aptHead}\n${already.map(p => `${p} is already the newest version (${h.pkgs[p]}).`).join('\n')}\n0 upgraded, 0 newly installed, 0 to remove and ${Object.keys(h.upg).length} not upgraded.`);
    act = 'upgrade'; pkgs = up;
  } else if (verb === 'remove' || verb === 'purge' || verb === 'autoremove') {
    act = verb === 'purge' || a.includes('--purge') ? 'purge' : 'remove'; pkgs = pk.filter(p => h.pkgs[p]);
    const miss = pk.filter(p => !h.pkgs[p]); if (!pkgs.length) return ok(`${aptHead}\n${miss.map(p => `Package '${p}' is not installed, so not removed`).join('\n')}\n0 upgraded, 0 newly installed, 0 to remove and ${Object.keys(h.upg).length} not upgraded.`);
    if (pkgs.some(p => ['sudo', 'openssh-server', 'auditd', 'nginx'].includes(p))) return ko(`${aptHead}\nE: Suppression refusée par le simulateur : ${pkgs.join(' ')} est indispensable au service de srv-web01.`, 100);
  } else return ko(`E: Invalid operation ${verb}`, 100);
  if (!yes) { S.pendAsk = { kind: 'apt', act, pkgs }; return { out: aptHead + (act === 'upgrade' ? '' : '') + `\n${act === 'upgrade' ? 'The following packages will be upgraded:\n  ' + pkgs.join(' ') : 'The following packages will be REMOVED:\n  ' + pkgs.join(' ')}`, ask: 'Do you want to continue? [Y/n] ' }; }
  return ok(aptHead + '\n' + aptDo(S, act, pkgs));
};
BASH.dpkg = (S, a) => {
  const h = H(S);
  if (a[0] === '-l' || a[0] === '--list') {
    const pat = a.slice(1); const hits = Object.keys(h.pkgs).sort().filter(p => !pat.length || pat.some(x => new RegExp('^' + x.replace(/\*/g, '.*') + '$').test(p)));
    if (pat.length && !hits.length) return ko(`dpkg-query: no packages found matching ${pat.join(' ')}`, 1);
    return ok('Desired=Unknown/Install/Remove/Purge/Hold\n| Status=Not/Inst/Conf-files/Unpacked/halF-conf/Half-inst/trig-aWait/Trig-pend\n|/ Err?=(none)/Reinst-required (Status,Err: uppercase=bad)\n||/ Name                Version                   Architecture Description\n+++-===================-=========================-============-=================================\n' + hits.map(p => `ii  ${p.padEnd(19)} ${h.pkgs[p].padEnd(25)} amd64        ${(PKG_DESC[p] || '').slice(0, 40)}`).join('\n'));
  }
  if (a[0] === '-s' || a[0] === '--status') { const p = a[1]; if (!h.pkgs[p]) return ko(`dpkg-query: package '${p}' is not installed and no information is available\nUse dpkg --info (= dpkg-deb --info) to examine archive files.`, 1); return ok(`Package: ${p}\nStatus: install ok installed\nPriority: optional\nArchitecture: amd64\nVersion: ${h.pkgs[p]}\nDescription: ${PKG_DESC[p] || ''}`); }
  return ko('dpkg: need an action option\n\nType dpkg --help for help about installing and deinstalling packages [*];\nUse \'apt\' or \'aptitude\' for user-friendly package management;', 2);
};

// ===================================================================== bash : OpenSCAP 1.3.7 (contenu scap-security-guide)
BASH.oscap = (S, a, i, root) => {
  const L = S.L, h = H(S);
  if (!a.length || a[0] === '-h' || a[0] === '--help') return ok('oscap -> OpenSCAP command line tool\n\nUsage: oscap [options] module operation [operation-options-and-arguments]\n\nModule specification:\n   ds          - DataStream utilities\n   oval        - Open Vulnerability and Assessment Language\n   xccdf       - eXtensible Configuration Checklist Description Format\n   info        - info module');
  if (a[0] === '-V' || a[0] === '--version') return ok('OpenSCAP command line tool (oscap) 1.3.7\nCopyright 2009--2021 Red Hat Inc., Durham, North Carolina.\n\n==== Supported specifications ====\nSCAP Version: 1.3\nXCCDF Version: 1.2\nOVAL Version: 5.11.1\nCPE Version: 2.3\nARF Version: 1.1');
  if (a[0] === 'info') { const ds = rp(S, a[a.length - 1] || ''); if (!h.fs[ds]) return ko(`OpenSCAP Error: Unable to open file: '${a[a.length - 1] || ''}' [oscap-tool.c:288]`, 1); if (ds !== CPL.DS_PATH) return ok(`Document type: ${/arf/i.test(ds) ? 'ARF Result Data Stream' : 'Unknown'}`); return ok(`Document type: Source Data Stream\nImported: 2026-09-18T10:12:44\n\nStream: scap_org.open-scap_datastream_from_xccdf_ssg-debian12-xccdf.xml\nGenerated: (null)\nVersion: 1.3\nChecklists:\n\tRef-Id: scap_org.open-scap_cref_ssg-debian12-xccdf.xml\n\t\tStatus: draft\n\t\tGenerated: 2026-09-18\n\t\tResolved: true\n\t\tProfiles:\n${CPL.PROFILES.map(([id, t]) => `\t\t\tTitle: ${t}\n\t\t\t\tId: ${id}`).join('\n')}\n\t\tReferenced check files:\n\t\t\tssg-debian12-oval.xml\n\t\t\t\tsystem: http://oval.mitre.org/XMLSchema/oval-definitions-5\nChecks:\n\tRef-Id: scap_org.open-scap_cref_ssg-debian12-oval.xml\nDictionaries:\n\tRef-Id: scap_org.open-scap_cref_ssg-debian12-cpe-dictionary.xml`); }
  if (a[0] !== 'xccdf' || a[1] !== 'eval') return ko(`oscap: unknown module or operation '${a.slice(0, 2).join(' ')}'. Try 'oscap -h'.`, 1);
  const o = {}; let ds = null;
  for (let k = 2; k < a.length; k++) { const x = a[k]; if (['--profile', '--results-arf', '--results', '--report', '--rule', '--tailoring-file'].includes(x)) o[x.slice(2)] = a[++k]; else if (x === '--fetch-remote-resources' || x === '--oval-results') continue; else if (x.startsWith('-')) return ko(`oscap: unrecognized option '${x}'`, 1); else ds = x; }
  if (!ds) return ko('oscap: Missing XCCDF or SCAP source data stream file.', 1);
  if (!h.fs[rp(S, ds)]) return ko(`OpenSCAP Error: Unable to open file: '${ds}' [oscap-tool.c:288]`, 1);
  if (!o.profile) return ko('No profile was selected: OpenSCAP will evaluate rules without a profile (default values). Use --profile to select one of the profiles listed by « oscap info ».', 1);
  const want = o.profile.replace(/^xccdf_org\.ssgproject\.content_profile_/, '');
  const prof = CPL.PROFILES.find(([id]) => id.endsWith('_' + want) || id === o.profile);
  if (!prof) return ko(`No profile matching suffix "${o.profile}" was found. Get available profiles using:\n$ oscap info "${ds}"`, 1);
  const scan = CPL.evalProfile(L, prof[0]); scan.at = L.now;
  let res = scan.res; if (o.rule) { res = res.filter(r => r.id.endsWith(o.rule.replace(/^xccdf_org\.ssgproject\.content_rule_/, ''))); if (!res.length) return ko(`Rule '${o.rule}' not found in profile '${prof[0]}'.`, 1); }
  const outF = []; const errs = [];
  const put = (p, c) => { const e = writeF(S, p, c, root, false, 'oscap'); if (e) errs.push(`OpenSCAP Error: Unable to open file: '${p}' [oscap-tool.c:288]`); else { outF.push(rp(S, p)); afterWrite(S, rp(S, p)); } };
  if (!o.rule) {
    if (o['results-arf']) put(o['results-arf'], CPL.arfXml(L, scan));
    if (o.results) put(o.results, CPL.arfXml(L, scan).replace(/<arf:[^>]+>\n?|<\/arf:[^>]+>\n?/g, ''));
    if (o.report) put(o.report, CPL.htmlReport(L, scan));
    if (errs.length) return ko(errs.join('\n'), 1);
    scan.arf = o['results-arf'] ? rp(S, o['results-arf']) : null; scan.report = o.report ? rp(S, o.report) : null; scan.root = !!root;
    h.scans.push(scan); CPL.ev(L, 'oscap', { profile: scan.profile, score: scan.score, arf: scan.arf });
  }
  const body = res.map(r => `Title\t${r.title}\nRule\t${r.id}\nResult\t${r.result}`).join('\n\n');
  const fail = res.some(r => r.result === 'fail');
  return { out: `--- Starting Evaluation ---\n\n${body}\n`, err: root ? '' : 'WARNING: oscap lancé sans privilèges : certaines règles (fichiers réservés à root) peuvent être évaluées à tort. Relance avec sudo pour une preuve opposable.', code: fail ? 2 : 0 };
};

// ===================================================================== bash : Lynis 3.0.8
BASH.lynis = (S, a, i, root) => {
  const L = S.L, h = H(S);
  if (a[0] === 'show' && a[1] === 'version') return ok('3.0.8');
  if (a[0] === 'show' && a[1] === 'details') { const t = CPL.LYNIS.find(x => x.id === a[2]); if (!t) return ko(`Test ${a[2] || ''} not found in log file`, 1); return ok(`${iso(L.now)} ${U.fmtHM(L.now)}:00 Performing test ID ${t.id} (${t.d})\n${iso(L.now)} ${U.fmtHM(L.now)}:00 Result: ${t.ok(L) ? 'OK' : 'found issue'}\n${t.ok(L) ? '' : `${iso(L.now)} ${U.fmtHM(L.now)}:00 Suggestion: ${t.sug} [test:${t.id}]`}`); }
  if (a[0] !== 'audit' || a[1] !== 'system') return ko('\n  Lynis 3.0.8\n\n  Usage: lynis command [options]\n\n  Command:\n\n    audit\n        audit system                  : Perform local security scan\n    show\n        show version                  : Show Lynis version\n        show details <test>           : Show details of a test', 64);
  const run = CPL.lynisRun(L);
  const bar = '#'.repeat(Math.round(run.idx / 5)).padEnd(20);
  const sect = {}; run.r.forEach(x => { (sect[x.t.cat] = sect[x.t.cat] || []).push(x); });
  const warns = run.r.filter(x => !x.ok && x.t.warn), sugs = run.r.filter(x => !x.ok && !x.t.warn);
  const txt = [`\n[ Lynis 3.0.8 ]\n\n################################################################################\n  Lynis comes with ABSOLUTELY NO WARRANTY. This is free software, and you are\n  welcome to redistribute it under the terms of the GNU General Public License.\n  See the LICENSE file for details about using this software.\n\n  2007-2021, CISOfy - https://cisofy.com/lynis/\n  Enterprise support available (compliance, plugins, interface and tools)\n################################################################################\n`,
    root ? '' : '  ###################################################################\n  #                                                                 #\n  #   NON-PRIVILEGED SCAN MODE                                      #\n  #                                                                 #\n  ###################################################################\n\n  NOTES:\n  --------------\n  * Some tests will be skipped (as they require root permissions)\n  * Some tests might fail silently or give different results\n',
    '[+] Initializing program\n------------------------------------\n  - Detecting OS...                                           [ DONE ]\n  - Checking profiles...                                      [ DONE ]\n\n  ---------------------------------------------------\n  Program version:           3.0.8\n  Operating system:          Linux\n  Operating system name:     Debian\n  Operating system version:  12\n  Kernel version:            6.1.0\n  Hardware platform:         x86_64\n  Hostname:                  srv-web01\n  ---------------------------------------------------\n'];
  Object.entries(sect).forEach(([cat, xs]) => { txt.push(`[+] ${cat}\n------------------------------------`); xs.forEach(x => txt.push(`  - ${x.t.d.padEnd(56).slice(0, 56)} [ ${x.ok ? 'OK' : x.t.warn ? 'WARNING' : 'SUGGESTION'} ]`)); txt.push(''); });
  txt.push(`================================================================================\n\n  -[ Lynis 3.0.8 Results ]-\n\n  ${warns.length ? `Warnings (${warns.length}):\n  ----------------------------\n${warns.map(x => `  ! ${x.t.sug} [${x.t.id}]\n      https://cisofy.com/lynis/controls/${x.t.id}/`).join('\n')}` : 'Great, no warnings'}\n\n  Suggestions (${sugs.length + 23}):\n  ----------------------------\n${sugs.map(x => `  * ${x.t.sug} [${x.t.id}]\n      https://cisofy.com/lynis/controls/${x.t.id}/`).join('\n')}\n  (+ 23 suggestions hors périmètre de la mission, voir /var/log/lynis.log)\n\n================================================================================\n\n  Lynis security scan details:\n\n  Hardening index : ${run.idx} [${bar}]\n  Tests performed : ${run.tests}\n  Plugins enabled : 0\n\n  Components:\n  - Firewall               [V]\n  - Malware scanner        [X]\n\n  Lynis modules:\n  - Compliance status      [?]\n  - Security audit         [V]\n  - Vulnerability scan     [V]\n\n  Files:\n  - Test and debug information      : ${root ? '/var/log/lynis.log' : HOME + '/lynis.log'}\n  - Report data                     : ${root ? '/var/log/lynis-report.dat' : HOME + '/lynis-report.dat'}\n\n================================================================================\n\n  Lynis 3.0.8\n\n  Auditing, system hardening, and compliance for UNIX-based systems\n  (Linux, macOS, BSD, and others)\n\n  2007-2021, CISOfy - https://cisofy.com/lynis/\n  Enterprise support available (compliance, plugins, interface and tools)\n\n================================================================================`);
  const rep = `# Lynis Report\nreport_version_major=1\nreport_version_minor=0\nreport_datetime_start=${iso(L.now)} ${U.fmtHM(L.now)}:00\nauditor=[Not Specified]\nlynis_version=3.0.8\nos=Linux\nos_name=Debian\nos_version=12\nhostname=srv-web01\n${run.r.map(x => `${x.ok ? 'tests_executed[]=' + x.t.id : (x.t.warn ? 'warning[]=' : 'suggestion[]=') + `${x.t.id}|${x.t.sug}|-|-|`}`).join('\n')}\nvulnerable_packages_found=${run.r.find(x => x.t.id === 'PKGS-7392').ok ? 0 : 1}\nhardening_index=${run.idx}\nlynis_tests_done=${run.tests}\nreport_datetime_end=${iso(L.now)} ${U.fmtHM(L.now + 2)}:00\n`;
  const rp1 = root ? '/var/log/lynis-report.dat' : HOME + '/lynis-report.dat';
  h.fs[rp1] = { c: rep, m: root ? '640' : '644', o: root ? 'root' : 'quentin', g: root ? 'root' : 'quentin' };
  h.fs[root ? '/var/log/lynis.log' : HOME + '/lynis.log'] = { c: `${iso(L.now)} Starting Lynis 3.0.8 with PID 4127, build date 2021-07-29\n`, m: '640', o: root ? 'root' : 'quentin', g: root ? 'root' : 'quentin' };
  h.lynis.push({ at: L.now, idx: run.idx, root: !!root, ok: run.r.map(x => [x.t.id, x.ok]) });
  CPL.ev(L, 'lynis', { idx: run.idx, root: !!root });
  return ok(txt.filter(Boolean).join('\n'));
};

// ===================================================================== bash : audit Linux (audit 3.0.9)
const notRoot = () => ko('You must be root to run this program.', 4);
const auditStatus = h => `enabled ${h.audit.immutable ? 2 : h.audit.enabled}\nfailure 1\npid ${h.audit.pid}\nrate_limit 0\nbacklog_limit 8192\nlost 0\nbacklog 0\nbacklog_wait_time 60000\nbacklog_wait_time_actual 0`;
function auditLoad(S, ruleLines, from) {
  const h = H(S); const errs = [];
  if (h.audit.immutable) return { err: 'The audit system is in immutable mode, no rule changes allowed' };
  ruleLines.forEach((l, k) => {
    if (!l.trim() || l.trim().startsWith('#')) return; const r = CPL.parseAuditRule(l); if (!r) return;
    if (r.err) { errs.push(`${r.err}\nThere was an error in line ${k + 1} of ${from}`); return; }
    if (r.type === 'ctl') { if (r.opt === '-D') h.audit.rules = []; if (r.opt === '-e' && r.val === '2') h.audit.immutableNext = true; if (r.opt === '-e' && /^[01]$/.test(r.val)) h.audit.enabled = +r.val; return; }
    if (h.audit.rules.some(x => CPL.ruleText(x) === CPL.ruleText(r))) { errs.push(`Error sending add rule data request (Rule exists)\nThere was an error in line ${k + 1} of ${from}`); return; }
    h.audit.rules.push(r);
  });
  if (h.audit.immutableNext) { h.audit.immutable = true; h.audit.immutableNext = false; }
  CPL.ev(S.L, 'auditload', { n: h.audit.rules.length });
  return { err: errs.join('\n') };
}
BASH.auditctl = (S, a, i, root) => {
  const h = H(S); if (!root) return notRoot();
  if (!a.length) return ko('usage: auditctl [options]\n    -a <l,a>            Append rule to end of <l>ist with <a>ction\n    -D                  Delete all rules and watches\n    -l                  List rules\n    -R <file>           read rules from file\n    -s                  Report status\n    -w <path>           Insert watch at <path>', 1);
  if (a[0] === '-l') { CPL.ev(S.L, 'auditctl-l', {}); return ok(h.audit.rules.length ? h.audit.rules.map(CPL.ruleText).join('\n') : 'No rules'); }
  if (a[0] === '-s') return ok(auditStatus(h));
  if (a[0] === '-R') { const r = readF(S, a[1], true, 'auditctl'); if (r.err) return ko(`Error opening ${a[1]} (No such file or directory)`, 1); const res = auditLoad(S, lines(r.c), a[1]); return res.err ? ko(res.err, 1) : ok(auditStatus(h)); }
  if (a[0] === '-D') { if (h.audit.immutable) return ko('The audit system is in immutable mode, no rule changes allowed', 1); h.audit.rules = []; return ok('No rules'); }
  if (a[0] === '-e') { if (h.audit.immutable) return ko('The audit system is in immutable mode, no rule changes allowed', 1); if (a[1] === '2') h.audit.immutable = true; else h.audit.enabled = +a[1]; return ok(auditStatus(h)); }
  const res = auditLoad(S, [a.join(' ')], 'command line'); return res.err ? ko(res.err.replace(/\nThere was an error in line 1 of command line/, ''), 1) : ok('');
};
BASH.augenrules = (S, a, i, root) => {
  const h = H(S);
  // comme le vrai augenrules : concaténation en ordre naturel, puis le dernier -D en tête, -b en 2e, -f en 3e, -e en dernier
  const raw = Object.keys(h.fs).filter(p => /^\/etc\/audit\/rules\.d\/[^/]+\.rules$/.test(p)).sort().flatMap(p => lines(h.fs[p].c).map(l => l.trim())).filter(l => l && !l.startsWith('#'));
  const pick = re => { const x = raw.filter(l => re.test(l)); return x.length ? x[x.length - 1] : null; };
  const D = pick(/^-D$/), B = pick(/^-b\s/), F = pick(/^-f\s/), E = pick(/^-e\s/);
  const body = raw.filter(l => !/^-D$|^-b\s|^-f\s|^-e\s/.test(l));
  const compiled = '## This file is automatically generated from /etc/audit/rules.d\n' + [D, B, F].filter(Boolean).concat(body, E ? [E] : []).join('\n') + '\n';
  const same = h.fs['/etc/audit/audit.rules'] && h.fs['/etc/audit/audit.rules'].c === compiled;
  if (a[0] === '--check') return ok(same ? '/usr/sbin/augenrules: No change' : '/usr/sbin/augenrules: Rules have changed and should be updated');
  if (!root) return ko('/usr/sbin/augenrules: Only root should run this script', 1);
  h.fs['/etc/audit/audit.rules'] = { c: compiled, m: '640', o: 'root', g: 'root' };
  if (a[0] !== '--load') return ok('');
  const before = auditStatus(h);
  const res = auditLoad(S, lines(compiled), '/etc/audit/audit.rules');
  return { out: before + '\n' + auditStatus(h), err: res.err || '', code: res.err ? 1 : 0 };
};
const SYSCALLS = { execve: 59, openat: 257, rename: 82, unlink: 87, chmod: 90, fchmodat: 268 };
function auditRecord(h, e, interp) {
  const ts = `${epoch(e.min, e.sec)}.${pad(e.ser % 1000, 3)}:${e.ser}`;
  const its = interp ? `${U.auditStamp(e.min, e.sec, e.ser % 1000, e.ser)}` : ts;
  const sc = e.exec ? 'execve' : e.mode === 'a' ? 'fchmodat' : 'openat';
  const uid = e.euid === 0 ? (interp ? 'root' : '0') : (interp ? 'quentin' : '1000');
  const au = interp ? 'quentin' : '1000';
  const out = [`----`, `time->${unixDate(e.min, e.sec).replace(' CET', '')}`];
  if (interp) out[1] = `type=PROCTITLE msg=audit(${its}) : proctitle=${e.argv || e.comm}`;
  else out.push(`type=PROCTITLE msg=audit(${ts}): proctitle=${Array.from(e.argv || e.comm).map(c => c === ' ' ? '00' : c.charCodeAt(0).toString(16).padStart(2, '0')).join('').toUpperCase()}`);
  if (e.path) out.push(`type=PATH msg=audit(${its})${interp ? ' :' : ':'} item=0 name=${interp ? e.path : `"${e.path}"`} inode=${1300 + e.path.length * 7} dev=fe:01 mode=${interp ? 'file,640' : '0100640'} ouid=${interp ? 'root' : '0'} ogid=${interp ? 'shadow' : '42'} rdev=00:00 nametype=NORMAL cap_fp=none cap_fi=none cap_fe=0 cap_fver=0 cap_frootid=0`);
  out.push(`type=CWD msg=audit(${its})${interp ? ' :' : ':'} cwd=${interp ? e.cwd || '/home/quentin' : `"${e.cwd || '/home/quentin'}"`}`);
  out.push(`type=SYSCALL msg=audit(${its})${interp ? ' :' : ':'} arch=${interp ? 'x86_64' : 'c000003e'} syscall=${interp ? sc : SYSCALLS[sc]} success=yes exit=${e.exec ? 0 : 3} items=${e.path ? 2 : 1} ppid=1422 pid=${1500 + (e.ser % 400)} auid=${au} uid=${uid} gid=${uid === '0' || uid === 'root' ? (interp ? 'root' : '0') : (interp ? 'quentin' : '1000')} euid=${uid} tty=pts0 ses=4 comm=${interp ? e.comm : `"${e.comm}"`} exe=${interp ? e.exe : `"${e.exe}"`} subj=unconfined key=${interp ? e.key : `"${e.key}"`}`);
  if (!interp) { const s = out.splice(1, 1)[0]; out.splice(1, 0, s); }
  return out.join('\n');
}
BASH.ausearch = (S, a, i, root) => {
  const h = H(S); if (!root) return ko('Error opening config file (Permission denied)\nNOTE - using built-in logs: /var/log/audit/audit.log\nError opening /var/log/audit/audit.log (Permission denied)', 1);
  const o = {}; for (let k = 0; k < a.length; k++) { const x = a[k]; if (x === '-k' || x === '--key') o.k = a[++k]; else if (x === '-f' || x === '--file') o.f = a[++k]; else if (x === '-m' || x === '--message') o.m = a[++k]; else if (x === '-i' || x === '--interpret') o.i = true; else if (x === '-ts' || x === '--start' || x === '-te' || x === '--end') { k++; if (/^\d/.test(a[k + 1] || '')) k++; } else if (x === '-ua' || x === '-ui' || x === '-x' || x === '-c' || x === '--comm') o[x] = a[++k]; else if (x === '--format' || x === '--raw' || x === '-sv') { if (x === '--format' || x === '-sv') k++; } else return ko(`${x} is an unsupported option`, 1); }
  let ev = h.auditEvents.slice();
  if (o.k) ev = ev.filter(e => e.key === o.k);
  if (o.f) ev = ev.filter(e => e.path && e.path.includes(o.f));
  if (o.m && !/SYSCALL|PATH|EXECVE|ALL/i.test(o.m)) ev = [];
  if (o['-x'] || o['-c']) ev = ev.filter(e => (e.exe || '').endsWith(o['-x'] || o['-c']) || e.comm === (o['-x'] || o['-c']));
  CPL.ev(S.L, 'ausearch', { key: o.k || null, file: o.f || null, n: ev.length });
  if (!ev.length) return ko('<no matches>', 1);
  return ok(ev.map(e => auditRecord(h, e, !!o.i)).join('\n'));
};
BASH.aureport = (S, a, i, root) => {
  const h = H(S); if (!root) return ko('Error opening /var/log/audit/audit.log (Permission denied)', 1);
  if (a.includes('-k') || a.includes('--key')) { const c = {}; h.auditEvents.forEach(e => { c[e.key] = (c[e.key] || 0) + 1; }); if (a.includes('--summary')) return ok(`\nKey Summary Report\n===========================\ntotal  key\n===========================\n${Object.entries(c).sort((x, y) => y[1] - x[1]).map(([k, n]) => `${n}  ${k}`).join('\n') || '<no events of interest were found>'}`); return ok(`\nKey Report\n===============================================\n# date time key success exe auid event\n===============================================\n${h.auditEvents.map((e, k) => `${k + 1}. ${U.fmt(e.min).slice(0, 10)} ${U.fmtHM(e.min)}:${pad(e.sec)} ${e.key} yes ${e.exe} quentin ${e.ser}`).join('\n')}`); }
  return ok(`\nSummary Report\n======================\nRange of time in logs: ${U.fmt(U.at(9, 3, 11))} - ${U.fmt(S.L.now)}\nSelected time for report: ${U.fmt(U.at(9, 3, 11))} - ${U.fmt(S.L.now)}\nNumber of changes in configuration: ${h.audit.rules.length}\nNumber of changes to accounts, groups, or roles: ${h.auditEvents.filter(e => /passwd|shadow|group/.test(e.path || '')).length}\nNumber of logins: 31\nNumber of failed logins: 1287\nNumber of authentications: 44\nNumber of failed authentications: 1290\nNumber of users: 3\nNumber of terminals: 6\nNumber of host names: 41\nNumber of executables: ${new Set(h.auditEvents.map(e => e.exe)).size}\nNumber of commands: ${new Set(h.auditEvents.map(e => e.comm)).size}\nNumber of files: ${new Set(h.auditEvents.filter(e => e.path).map(e => e.path)).size}\nNumber of AVC's: 0\nNumber of MAC events: 0\nNumber of failed syscalls: 0\nNumber of anomaly events: 0\nNumber of responses to anomaly events: 0\nNumber of crypto events: 0\nNumber of integrity events: 0\nNumber of virt events: 0\nNumber of keys: ${new Set(h.auditEvents.map(e => e.key)).size}\nNumber of process IDs: ${h.auditEvents.length}\nNumber of events: ${h.auditEvents.length + 2318}`);
};

// ===================================================================== bash : temps (chrony 4.3)
BASH.chronyc = (S, a, i, root) => {
  const h = H(S), r = h.chronyRun; const v = a.filter(x => x !== '-n' && x !== '-a');
  if (v[0] === 'sources' || v[0] === 'sources -v') {
    const rows = [];
    (r.conf || chronySources(S.L)).concat(r.dir || []).forEach(s => {
      if (/^(ntp\.aurora\.local|10\.10\.0\.10)$/.test(s.host)) rows.push(`^* ${'ntp.aurora.local'.padEnd(27)}  2   6   377    34   -142us[ -201us] +/- 2104us`);
      else if (s.kind === 'pool') ['51.15.182.163', '162.159.200.123', '193.200.43.147'].forEach(ip => rows.push(`^? ${ip.padEnd(27)}  0   7     0     -     +0ns[   +0ns] +/-    0ns`));
      else rows.push(`^? ${s.host.padEnd(27)}  0   7     0     -     +0ns[   +0ns] +/-    0ns`);
    });
    return ok(`MS Name/IP address         Stratum Poll Reach LastRx Last sample               \n===============================================================================\n${rows.join('\n')}`);
  }
  if (v[0] === 'tracking') return ok(r.synced ? `Reference ID    : 0A0A000A (ntp.aurora.local)\nStratum         : 3\nRef time (UTC)  : ${unixDate(S.L.now - 61).replace(' CET', '').replace(/\d\d:(\d\d):/, (m, mm) => pad(+m.slice(0, 2) - 1) + ':' + mm + ':')}\nSystem time     : 0.000041826 seconds fast of NTP time\nLast offset     : -0.000058341 seconds\nRMS offset      : 0.000112906 seconds\nFrequency       : 11.403 ppm slow\nResidual freq   : -0.002 ppm\nSkew            : 0.041 ppm\nRoot delay      : 0.004215384 seconds\nRoot dispersion : 0.000870302 seconds\nUpdate interval : 64.2 seconds\nLeap status     : Normal` : 'Reference ID    : 00000000 ()\nStratum         : 0\nRef time (UTC)  : Thu Jan 01 00:00:00 1970\nSystem time     : 2.814207554 seconds slow of NTP time\nLast offset     : +0.000000000 seconds\nRMS offset      : 0.000000000 seconds\nFrequency       : 11.401 ppm slow\nResidual freq   : +0.000 ppm\nSkew            : 0.000 ppm\nRoot delay      : 1.000000000 seconds\nRoot dispersion : 1.000000000 seconds\nUpdate interval : 0.0 seconds\nLeap status     : Not synchronised');
  if (v[0] === 'reload' && v[1] === 'sources') { if (!root) return ko('501 Not authorised', 1); chronyApply(S.L, 'dir'); if (r.synced) jlog(S.L, 'chrony', `chronyd[${h.services.chrony.pid}]: Selected source 10.10.0.10 (ntp.aurora.local)`); return ok('200 OK'); }
  if (v[0] === 'makestep') return root ? ok('200 OK') : ko('501 Not authorised', 1);
  if (v[0] === 'sourcestats') return ok('Name/IP Address            NP  NR  Span  Frequency  Freq Skew  Offset  Std Dev\n==============================================================================' + (r.synced ? '\nntp.aurora.local           12   7   705     -0.002      0.041   -142us    88us' : ''));
  return ko(`Unrecognized command`, 1);
};
BASH.timedatectl = (S, a) => { const r = H(S).chronyRun; if (a[0] === 'timesync-status' || a[0] === 'show-timesync') return ko('Failed to query server: The name org.freedesktop.timesync1 was not provided by any .service files (chrony gère le temps sur ce serveur : utilise chronyc tracking).', 1); return ok(`               Local time: ${sysDate(S.L.now).replace(' CET', '')} CET\n           Universal time: ${sysDate(S.L.now - 60).replace(' CET', '')} UTC\n                 RTC time: ${sysDate(S.L.now - 60).replace(' CET', '').slice(4)}\n                Time zone: Europe/Paris (CET, +0100)\nSystem clock synchronized: ${r.synced ? 'yes' : 'no'}\n              NTP service: active\n          RTC in local TZ: no`); };

// ===================================================================== bash : comptes (shadow-utils 4.13)
const userExists = (S, u) => lines(H(S).fs['/etc/passwd'].c).some(l => l.split(':')[0] === u);
const toDays = v => v === '-1' || v === '' ? '' : /^\d{4}-\d{2}-\d{2}$/.test(v) ? String(shadowDays(v)) : /^\d+$/.test(v) ? v : null;
BASH.usermod = (S, a, i, root) => {
  if (!root) return ko('usermod: Permission denied.\nusermod: cannot lock /etc/passwd; try again later.', 1);
  const u = a[a.length - 1]; if (!u || u.startsWith('-')) return ko('Usage: usermod [options] LOGIN', 2); if (!userExists(S, u)) return ko(`usermod: user '${u}' does not exist`, 6);
  for (let k = 0; k < a.length - 1; k++) {
    const x = a[k];
    if (x === '-L' || x === '--lock') shadowEdit(S, u, p => { if (!p[1].startsWith('!')) p[1] = '!' + p[1]; });
    else if (x === '-U' || x === '--unlock') shadowEdit(S, u, p => { p[1] = p[1].replace(/^!/, ''); });
    else if (x === '-e' || x === '--expiredate') { const d = toDays(a[++k]); if (d == null) return ko(`usermod: invalid date '${a[k]}'`, 3); shadowEdit(S, u, p => { p[7] = d; }); }
    else if (x === '-c' || x === '--comment') { const c = a[++k]; const f = H(S).fs['/etc/passwd']; f.c = lines(f.c).map(l => { const q = l.split(':'); if (q[0] === u) q[4] = c + ',,,'; return q.join(':'); }).join('\n'); touchedFile(S, '/etc/passwd', true, 'usermod'); }
    else if (x === '-s' || x === '--shell') { const sh = a[++k]; const f = H(S).fs['/etc/passwd']; f.c = lines(f.c).map(l => { const q = l.split(':'); if (q[0] === u) q[6] = sh; return q.join(':'); }).join('\n'); touchedFile(S, '/etc/passwd', true, 'usermod'); }
    else if (x === '-G' || x === '-aG' || x === '-a') { if (x === '-a') continue; k++; }
    else return ko(`usermod: invalid option -- '${x.replace(/^-+/, '')}'`, 2);
  }
  touchedFile(S, '/etc/shadow', true, 'usermod');
  return ok('');
};
BASH.chage = (S, a, i, root) => {
  const u = a[a.length - 1]; if (!u || u.startsWith('-')) return ko('Usage: chage [options] LOGIN', 2);
  if (!userExists(S, u)) return ko(`chage: user '${u}' does not exist in /etc/passwd`, 1);
  if (a[0] === '-l' || a[0] === '--list') {
    if (!root && u !== S.user) return ko('chage: Permission denied.', 1);
    const p = CPL.shadowField(S.L, W, u); const d = n => { if (n === '' || n == null) return 'never'; const dt = new Date(+n * 864e5); return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][dt.getUTCMonth()]} ${pad(dt.getUTCDate())}, ${dt.getUTCFullYear()}`; };
    return ok(`Last password change\t\t\t\t\t: ${d(p[2])}\nPassword expires\t\t\t\t\t: ${p[4] === '99999' || p[4] === '' ? 'never' : d(+p[2] + +p[4])}\nPassword inactive\t\t\t\t\t: never\nAccount expires\t\t\t\t\t\t: ${d(p[7])}\nMinimum number of days between password change\t\t: ${p[3]}\nMaximum number of days between password change\t\t: ${p[4]}\nNumber of days of warning before password expires\t: ${p[5]}`);
  }
  if (!root) return ko('chage: Permission denied.\nchage: cannot lock /etc/shadow; try again later.', 1);
  for (let k = 0; k < a.length - 1; k++) {
    const x = a[k]; const v = a[++k];
    if (x === '-E' || x === '--expiredate') { const d = toDays(v); if (d == null) return ko(`chage: invalid date '${v}'`, 2); shadowEdit(S, u, p => { p[7] = d; }); }
    else if (x === '-M' || x === '--maxdays') { if (!/^-?\d+$/.test(v || '')) return ko(`chage: invalid maximum number of days '${v}'`, 2); shadowEdit(S, u, p => { p[4] = v === '-1' ? '' : v; }); }
    else if (x === '-m' || x === '--mindays') shadowEdit(S, u, p => { p[3] = v; });
    else if (x === '-W' || x === '--warndays') shadowEdit(S, u, p => { p[5] = v; });
    else if (x === '-d' || x === '--lastday') shadowEdit(S, u, p => { p[2] = toDays(v) || v; });
    else return ko(`chage: invalid option -- '${x.replace(/^-+/, '')}'`, 2);
  }
  touchedFile(S, '/etc/shadow', true, 'chage');
  return ok('');
};
BASH.passwd = (S, a, i, root) => {
  const u = a.filter(x => !x.startsWith('-'))[0] || S.user;
  if ((a.includes('-l') || a.includes('-u') || a.includes('-S') || u !== S.user) && !root) return ko(`passwd: You may not view or modify password information for ${u}.`, 1);
  if (!userExists(S, u)) return ko(`passwd: user '${u}' does not exist`, 1);
  if (a.includes('-S')) { const p = CPL.shadowField(S.L, W, u); const dt = new Date(+p[2] * 864e5); return ok(`${u} ${p[1].startsWith('!') ? 'L' : p[1] === '*' ? 'L' : 'P'} ${pad(dt.getUTCMonth() + 1)}/${pad(dt.getUTCDate())}/${dt.getUTCFullYear()} ${p[3]} ${p[4] || -1} ${p[5]} -1`); }
  if (a.includes('-l')) { shadowEdit(S, u, p => { if (!p[1].startsWith('!')) p[1] = '!' + p[1]; }); touchedFile(S, '/etc/shadow', true, 'passwd'); return ok('passwd: password changed.'); }
  if (a.includes('-u')) { shadowEdit(S, u, p => { p[1] = p[1].replace(/^!/, ''); }); touchedFile(S, '/etc/shadow', true, 'passwd'); return ok('passwd: password changed.'); }
  return ko('passwd : la saisie interactive d\'un nouveau mot de passe n\'est pas simulée ici.', 1);
};
BASH.gpasswd = (S, a, i, root) => {
  if (a[0] !== '-d' && a[0] !== '-a') return ko('Usage: gpasswd [option] GROUP\n\nOptions:\n  -a, --add USER                add USER to GROUP\n  -d, --delete USER             remove USER from GROUP', 2);
  const [op, u, g] = a; if (!root) return ko('gpasswd: Permission denied.', 3);
  const f = H(S).fs['/etc/group']; const Ls = lines(f.c); const k = Ls.findIndex(l => l.split(':')[0] === g); if (k < 0) return ko(`gpasswd: group '${g}' does not exist in /etc/group`, 3);
  const p = Ls[k].split(':'); const mem = (p[3] || '').split(',').filter(Boolean);
  if (op === '-d') { if (!mem.includes(u)) return ko(`gpasswd: user '${u}' is not a member of '${g}'`, 3); p[3] = mem.filter(x => x !== u).join(','); Ls[k] = p.join(':'); f.c = Ls.join('\n'); const gs = H(S).fs['/etc/gshadow']; gs.c = lines(gs.c).map(l => { const q = l.split(':'); if (q[0] === g) q[3] = (q[3] || '').split(',').filter(x => x && x !== u).join(','); return q.join(':'); }).join('\n'); touchedFile(S, '/etc/group', true, 'gpasswd'); return ok(`Removing user ${u} from group ${g}`); }
  if (!mem.includes(u)) mem.push(u); p[3] = mem.join(','); Ls[k] = p.join(':'); f.c = Ls.join('\n'); touchedFile(S, '/etc/group', true, 'gpasswd'); return ok(`Adding user ${u} to group ${g}`);
};
BASH.deluser = (S, a, i, root) => a.length === 2 && root ? BASH.gpasswd(S, ['-d', a[0], a[1]], i, root) : ko(root ? 'deluser : seule la forme « deluser UTILISATEUR GROUPE » est simulée (pas de suppression de compte : la traçabilité doit rester)' : 'deluser: Only root may remove a user or group from the system.', 1);
BASH.lastlog = (S, a) => {
  const data = { root: ['pts/2', '10.99.4.12', 'Wed Dec 16 06:14:51 +0100 2026'], quentin: ['pts/0', '10.10.30.42', `${unixDate(S.L.now - 4).replace(' CET', ' +0100')}`.replace(/(\d\d:\d\d:\d\d) \+0100 (\d{4})/, '$1 +0100 $2')], 'ondalis-maint': ['pts/1', '10.99.4.12', 'Mon Dec 14 11:02:37 +0100 2026'], 's.martin': ['pts/1', '10.99.4.17', 'Mon Aug 31 17:42:10 +0200 2026'] };
  const u = a[0] === '-u' ? a[1] : null; const users = u ? [u] : ['root', 'daemon', 'www-data', 'sshd', 'quentin', 'ondalis-maint', 's.martin'];
  if (u && !userExists(S, u)) return ko(`lastlog: Unknown user or range: ${u}`, 1);
  return ok('Username         Port     From                                       Latest\n' + users.map(x => data[x] ? `${x.padEnd(16)} ${data[x][0].padEnd(8)} ${data[x][1].padEnd(42)} ${data[x][2]}` : `${x.padEnd(16)}                                                     **Never logged in**`).join('\n'));
};
BASH.last = (S, a) => ok('quentin  pts/0        10.10.30.42      Wed Dec 16 09:36   still logged in\nroot     pts/2        10.99.4.12       Wed Dec 16 06:14 - 06:31  (00:17)\nondalis- pts/1        10.99.4.12       Mon Dec 14 11:02 - 11:40  (00:37)\nreboot   system boot  6.1.0-41-amd64   Wed Dec  9 03:11   still running\n\nwtmp begins Wed Dec  9 03:11:02 2026');

// ===================================================================== bash : curl (API de la GRC)
BASH.curl = (S, a, i, root) => {
  const r = curlRun(S.L, a, p => { const x = readF(S, p, root, 'curl'); if (x.err) return x; return { name: x.path.split('/').pop(), host: W, path: x.path, content: x.c }; });
  if (r.err) return ko(r.err, r.code);
  if (r.outFile) { const e = writeF(S, r.outFile, r.out, root, false, 'curl'); if (e) return ko(`curl: (23) Failure writing output to destination`, 23); return ok(''); }
  return ok(r.out);
};
BASH.wget = () => ko('wget : non installé sur srv-web01 (paquet retiré par la politique de durcissement), utilise curl.', 127);

// ===================================================================== Windows PowerShell 5.1 sur SRV-AD01
const PSV = '5.1.20348.2849';
const WP = S => S.L.h[AD];
const lc = s => String(s || '').toLowerCase();
function psErr(cmd, line, msg, cat, fq, col) {
  const c = Math.max(1, (col || line.indexOf(cmd) + 1) || 1);
  return `${cmd} : ${msg}\nAt line:1 char:${c}\n+ ${line}\n+ ${' '.repeat(c - 1)}${'~'.repeat(Math.max(1, Math.min(cmd.length, line.length - c + 1)))}\n    + CategoryInfo          : ${cat}\n    + FullyQualifiedErrorId : ${fq}`;
}
const notFound = (name, line) => psErr(name, line, `The term '${name}' is not recognized as the name of a cmdlet, function, script file, or operable program. Check the spelling of the name, or if a path was included, verify that the path is correct and try again.`, `ObjectNotFound: (${name}:String) [], CommandNotFoundException`, 'CommandNotFoundException');
function psLex(S, line) {
  const t = []; let w = '', has = false, q = '', quoted = false;
  const env = n => n.toLowerCase() === 'grc_token' ? S.L.env.GRC_TOKEN : n.toLowerCase() === 'computername' ? (S.target || AD) : n.toLowerCase() === 'username' ? 'adm-ql01' : '';
  const push = () => { if (has) t.push({ t: 'w', v: w, q: quoted }); w = ''; has = false; quoted = false; };
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q === '\'') { if (c === '\'') { if (line[i + 1] === '\'') { w += '\''; i++; } else q = ''; } else w += c; continue; }
    if (q === '"') { if (c === '"') { q = ''; continue; } if (c === '`' && i + 1 < line.length) { w += line[++i]; continue; } if (c === '$') { const m = line.slice(i).match(/^\$env:(\w+)/i); if (m) { w += env(m[1]); i += m[0].length - 1; continue; } const v = line.slice(i).match(/^\$([A-Za-z_]\w*)/); if (v && S.vars[lc(v[1])] != null) { w += String(S.vars[lc(v[1])]); i += v[0].length - 1; continue; } } w += c; continue; }
    if (c === '\'' || c === '"') { q = c; has = true; quoted = true; continue; }
    if (c === '{' && !has) { let d = 1, j = i + 1; for (; j < line.length && d; j++) { if (line[j] === '{') d++; else if (line[j] === '}') d--; } t.push({ t: 'sb', v: line.slice(i + 1, j - 1).trim() }); i = j - 1; continue; }
    if (c === '(' && !has) { let d = 1, j = i + 1; for (; j < line.length && d; j++) { if (line[j] === '(') d++; else if (line[j] === ')') d--; } t.push({ t: 'par', v: line.slice(i + 1, j - 1).trim() }); i = j - 1; continue; }
    if (c === '#' && !has) break;
    if (/\s/.test(c)) { push(); continue; }
    if (c === '|' || c === ';') { push(); t.push({ t: 'op', v: c }); continue; }
    if (c === '>') { push(); if (line[i + 1] === '>') { t.push({ t: 'op', v: '>>' }); i++; } else t.push({ t: 'op', v: '>' }); continue; }
    if (c === '$' && !has) { const m = line.slice(i).match(/^\$env:(\w+)/i); if (m) { w += env(m[1]); has = true; i += m[0].length - 1; continue; } }
    w += c; has = true;
  }
  if (q) return { err: `The string is missing the terminator: ${q}.` };
  push(); return { t };
}
const SWITCHES = ['usedspaceonly', 'tpmprotector', 'recoverypasswordprotector', 'skiphardwaretest', 'usersonly', 'computersonly', 'accountinactive', 'accountdisabled', 'notypeinformation', 'recursive', 'force', 'wait', 'append', 'expandproperty_', 'all', 'confirm', 'whatif', 'list', 'noprofile', 'passthru', 'autosize'];
function psArgs(tokens) {
  const pos = [], named = {};
  for (let i = 0; i < tokens.length; i++) {
    const k = tokens[i];
    if (k.t === 'w' && !k.q && /^-[A-Za-z][\w-]*(:.*)?$/.test(k.v)) {
      const m = k.v.match(/^-([A-Za-z][\w-]*)(?::(.*))?$/); const n = lc(m[1]);
      if (m[2] != null) { named[n] = /^\$false$/i.test(m[2]) ? false : /^\$true$/i.test(m[2]) ? true : m[2]; continue; }
      const nx = tokens[i + 1];
      if (SWITCHES.includes(n) || !nx || (nx.t === 'w' && !nx.q && /^-[A-Za-z]/.test(nx.v))) { named[n] = true; continue; }
      i++; named[n] = nx.t === 'w' ? (nx.q ? nx.v : /^\$true$/i.test(nx.v) ? true : /^\$false$/i.test(nx.v) ? false : nx.v) : nx; continue;
    }
    pos.push(k.t === 'w' ? k.v : k);
  }
  return { pos, named };
}
function wPath(S, p) {
  p = String(p || '').replace(/\//g, '\\');
  let abs = /^[A-Za-z]:\\?/.test(p) ? p : S.cwd.replace(/\\$/, '') + '\\' + p;
  const drive = abs.slice(0, 2).toUpperCase(); const parts = [];
  abs.slice(2).split('\\').forEach(x => { if (x === '..') parts.pop(); else if (x && x !== '.') parts.push(x); });
  return drive + '\\' + parts.join('\\');
}
const wFind = (S, p) => { const k = lc(wPath(S, p)); return Object.keys(WP(S).fs).find(x => lc(x) === k); };
const wDirFind = (S, p) => { const k = lc(wPath(S, p)).replace(/\\$/, ''); return WP(S).dirs.find(x => lc(x).replace(/\\$/, '') === k); };
function wWrite(S, p, c, append) {
  const a = wPath(S, p); const par = a.slice(0, a.lastIndexOf('\\')) || a.slice(0, 3);
  if (!wDirFind(S, par)) return `Could not find a part of the path '${a}'.`;
  const k = wFind(S, a); const fs = WP(S).fs;
  if (k) fs[k].c = (append ? fs[k].c : '') + c; else fs[a] = { c };
  CPL.ev(S.L, 'write', { host: AD, path: k || a });
  return null;
}
// mise en forme des objets (Format-List / Format-Table implicites)
const vstr = v => v === true ? 'True' : v === false ? 'False' : v == null ? '' : Array.isArray(v) ? '{' + v.join(', ') + '}' : String(v);
function fmtList(objs) { return objs.map(o => { const ks = Object.keys(o).filter(k => !k.startsWith('_')); const w = Math.max(...ks.map(k => k.length)); return ks.map(k => `${k.padEnd(w)} : ${vstr(o[k])}`).join('\n'); }).join('\n\n'); }
function fmtTable(objs, cols) {
  cols = cols || Object.keys(objs[0]).filter(k => !k.startsWith('_'));
  const w = cols.map(c => Math.max(c.length, ...objs.map(o => vstr(o[c]).length)));
  return [cols.map((c, i) => c.padEnd(w[i])).join(' ').trimEnd(), cols.map((c, i) => '-'.repeat(c.length).padEnd(w[i])).join(' ').trimEnd(), ...objs.map(o => cols.map((c, i) => typeof o[c] === 'number' ? vstr(o[c]).padStart(w[i]) : vstr(o[c]).padEnd(w[i])).join(' ').trimEnd())].join('\n');
}
function psFormat(res) {
  if (res.text != null) return res.text;
  const objs = res.objs || []; if (!objs.length) return '';
  if (objs.every(o => typeof o !== 'object')) return objs.map(vstr).join('\n');
  const view = objs[0]._view || (Object.keys(objs[0]).filter(k => !k.startsWith('_')).length > 4 ? 'list' : 'table');
  if (view === 'bl') return blTable(objs);
  return '\n' + (view === 'list' ? fmtList(objs) : fmtTable(objs, objs[0]._cols)) + '\n';
}
const csvOf = (objs, noType) => { if (!objs.length) return ''; const ks = Object.keys(objs[0]).filter(k => !k.startsWith('_')); return (noType ? '' : `#TYPE ${objs[0]._t || 'System.Management.Automation.PSCustomObject'}\r\n`) + ks.map(k => `"${k}"`).join(',') + '\r\n' + objs.map(o => ks.map(k => `"${vstr(o[k]).replace(/"/g, '""')}"`).join(',')).join('\r\n') + '\r\n'; };
const usDate = min => { const d = new Date(Date.UTC(2026, 11, 1) + min * 60e3); const h = d.getUTCHours(); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}/${d.getUTCFullYear()} ${h % 12 || 12}:${pad(d.getUTCMinutes())}:00 ${h < 12 ? 'AM' : 'PM'}`; };
const guid = s => { const x = sha256(s); return `${x.slice(0, 8)}-${x.slice(8, 12)}-4${x.slice(13, 16)}-a${x.slice(17, 20)}-${x.slice(20, 32)}`.toUpperCase(); };
const DN = 'DC=aurora,DC=local';
const userDn = u => u.sam.startsWith('adm-') || u.sam === 'Administrateur' ? `CN=${u.name},OU=Admins,OU=Aurora,${DN}` : u.sam.startsWith('svc-') ? `CN=${u.name},OU=Services,OU=Aurora,${DN}` : `CN=${u.name},OU=Utilisateurs,OU=Aurora,${DN}`;
const adUser = (L, u, props) => { const o = { DistinguishedName: userDn(u), Enabled: u.enabled, GivenName: u.name.split(' ')[0], Name: u.name, ObjectClass: 'user', ObjectGUID: guid(u.sam).toLowerCase(), SamAccountName: u.sam, SID: u.sid, Surname: u.name.split(' ').slice(1).join(' '), UserPrincipalName: u.sam + '@aurora-sport.fr', _t: 'Microsoft.ActiveDirectory.Management.ADUser', _view: 'list' }; if (props) { o.LastLogonDate = usDate(u.lastLogon); o.PasswordNeverExpires = u.pne; o.MemberOf = Object.entries(L.h[AD].groups).filter(([g, m]) => m.includes(u.sam) && g !== 'Utilisateurs du domaine').map(([g]) => `CN=${g},CN=Users,${DN}`); } return o; };
const findUser = (S, id) => WP(S).users.find(u => lc(u.sam) === lc(id) || lc(u.name) === lc(id) || lc(userDn(u)) === lc(id));
const groupKey = (S, g) => Object.keys(WP(S).groups).find(k => lc(k) === lc(g) || lc(`CN=${k},CN=Users,${DN}`) === lc(g));
const idNotFound = (cmd, line, id, cls) => psErr(cmd, line, `Cannot find an object with identity: '${id}' under: '${DN}'.`, `ObjectNotFound: (${id}:${cls}) [${cmd}], ADIdentityNotFoundException`, `ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADIdentityNotFoundException,Microsoft.ActiveDirectory.Management.Commands.${cmd.replace(/-/g, '')}`);
const TS = v => { const m = String(v).match(/^(?:(\d+)\.)?(\d{1,2}):(\d{2}):(\d{2})$/); if (m) return (+(m[1] || 0)) * 1440 + (+m[2]) * 60 + (+m[3]); if (/^\d+$/.test(String(v))) return +v * 1440; return null; };
const size = v => { const m = String(v).match(/^(\d+(?:\.\d+)?)\s*(KB|MB|GB)?$/i); if (!m) return null; return Math.round(+m[1] * { KB: 1024, MB: 1048576, GB: 1073741824 }[(m[2] || '').toUpperCase()] || +m[1]); };

const PS = {};
const reg = (names, fn) => names.split(',').forEach(n => { PS[lc(n.trim())] = fn; });
const AD_CMDS = ['get-addefaultdomainpasswordpolicy', 'set-addefaultdomainpasswordpolicy', 'get-adfinegrainedpasswordpolicy', 'new-adfinegrainedpasswordpolicy', 'add-adfinegrainedpasswordpolicysubject', 'get-aduser', 'search-adaccount', 'disable-adaccount', 'enable-adaccount', 'get-adgroupmember', 'remove-adgroupmember', 'add-adgroupmember', 'get-adcomputer', 'get-adobject', 'auditpol', 'wevtutil', 'limit-eventlog', 'gpupdate'];

reg('Get-ADDefaultDomainPasswordPolicy', (S, a) => { const d = WP(S).domain; return { objs: [{ ComplexityEnabled: d.ComplexityEnabled, DistinguishedName: DN, LockoutDuration: d.LockoutDuration, LockoutObservationWindow: d.LockoutObservationWindow, LockoutThreshold: d.LockoutThreshold, MaxPasswordAge: d.MaxPasswordAge, MinPasswordAge: d.MinPasswordAge, MinPasswordLength: d.MinPasswordLength, objectClass: ['domainDNS'], objectGuid: guid('aurora.local').toLowerCase(), PasswordHistoryCount: d.PasswordHistoryCount, ReversibleEncryptionEnabled: d.ReversibleEncryptionEnabled, _t: 'Microsoft.ActiveDirectory.Management.ADDefaultDomainPasswordPolicy', _view: 'list' }] }; });
reg('Set-ADDefaultDomainPasswordPolicy', (S, a, inp, line) => {
  const id = a.named.identity || a.pos[0];
  if (!id) { S.pendPs = { line: line + ' -Identity ', kind: 'param' }; return { text: 'cmdlet Set-ADDefaultDomainPasswordPolicy at command pipeline position 1\nSupply values for the following parameters:', ask: 'Identity: ' }; }
  if (!/^(aurora\.local|aurora|DC=aurora,DC=local)$/i.test(id)) return { err: psErr('Set-ADDefaultDomainPasswordPolicy', line, `Cannot find an object with identity: '${id}' under: '${DN}'.`, `ObjectNotFound: (${id}:ADDefaultDomainPasswordPolicy) [Set-ADDefaultDomainPasswordPolicy], ADIdentityNotFoundException`, 'ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADIdentityNotFoundException,Microsoft.ActiveDirectory.Management.Commands.SetADDefaultDomainPasswordPolicy') };
  const d = WP(S).domain; const nd = Object.assign({}, d);
  const num = (k, n, lo, hi) => { if (a.named[k] == null) return null; const v = +a.named[k]; if (!/^\d+$/.test(String(a.named[k])) || v < lo || v > hi) return psErr('Set-ADDefaultDomainPasswordPolicy', line, `Cannot validate argument on parameter '${n}'. The ${v} argument is greater than the maximum allowed range of ${hi}. Supply an argument that is less than or equal to ${hi} and then try the command again.`, `InvalidData: (:) [Set-ADDefaultDomainPasswordPolicy], ParameterBindingValidationException`, `ParameterArgumentValidationError,Microsoft.ActiveDirectory.Management.Commands.SetADDefaultDomainPasswordPolicy`); nd[n] = v; return null; };
  const e = num('minpasswordlength', 'MinPasswordLength', 0, 255) || num('lockoutthreshold', 'LockoutThreshold', 0, 65535) || num('passwordhistorycount', 'PasswordHistoryCount', 0, 1024); if (e) return { err: e };
  for (const [k, n] of [['lockoutduration', 'LockoutDuration'], ['lockoutobservationwindow', 'LockoutObservationWindow'], ['maxpasswordage', 'MaxPasswordAge'], ['minpasswordage', 'MinPasswordAge']]) if (a.named[k] != null) { const m = TS(a.named[k]); if (m == null) return { err: psErr('Set-ADDefaultDomainPasswordPolicy', line, `Cannot bind parameter '${n}'. Cannot convert value "${a.named[k]}" to type "System.TimeSpan". Error: "String was not recognized as a valid TimeSpan."`, `InvalidArgument: (:) [Set-ADDefaultDomainPasswordPolicy], ParameterBindingException`, 'CannotConvertArgumentNoMessage,Microsoft.ActiveDirectory.Management.Commands.SetADDefaultDomainPasswordPolicy') }; nd[n] = `${Math.floor(m / 1440) ? Math.floor(m / 1440) + '.' : ''}${pad(Math.floor(m % 1440 / 60))}:${pad(m % 60)}:00`; }
  if (a.named.complexityenabled != null) nd.ComplexityEnabled = a.named.complexityenabled !== false && !/false/i.test(String(a.named.complexityenabled));
  if (TS(nd.LockoutObservationWindow) > TS(nd.LockoutDuration) && nd.LockoutThreshold > 0) return { err: psErr('Set-ADDefaultDomainPasswordPolicy', line, 'The lockout observation window must be less than or equal to the lockout duration.', 'NotSpecified: (aurora.local:ADDefaultDomainPasswordPolicy) [Set-ADDefaultDomainPasswordPolicy], ADException', 'ActiveDirectoryServer:8253,Microsoft.ActiveDirectory.Management.Commands.SetADDefaultDomainPasswordPolicy') };
  Object.assign(d, nd); CPL.ev(S.L, 'pwdpol', { min: d.MinPasswordLength, lock: d.LockoutThreshold }); return { objs: [] };
});
reg('Get-ADFineGrainedPasswordPolicy', S => ({ objs: WP(S).psos.map(p => Object.assign({ AppliesTo: p.subjects.map(g => `CN=${g},CN=Users,${DN}`), ComplexityEnabled: true, DistinguishedName: `CN=${p.name},CN=Password Settings Container,CN=System,${DN}`, LockoutThreshold: p.lock, MinPasswordLength: p.min, Name: p.name, Precedence: p.prec, _view: 'list' })) }));
reg('New-ADFineGrainedPasswordPolicy', (S, a, i, line) => { const n = a.named.name || a.pos[0]; if (!n) return { err: psErr('New-ADFineGrainedPasswordPolicy', line, 'Cannot validate argument on parameter \'Name\'. The argument is null or empty.', 'InvalidData: (:) [New-ADFineGrainedPasswordPolicy], ParameterBindingValidationException', 'ParameterArgumentValidationError,Microsoft.ActiveDirectory.Management.Commands.NewADFineGrainedPasswordPolicy') }; if (a.named.precedence == null) { S.pendPs = { line: line + ' -Precedence ', kind: 'param' }; return { text: 'cmdlet New-ADFineGrainedPasswordPolicy at command pipeline position 1\nSupply values for the following parameters:', ask: 'Precedence: ' }; } WP(S).psos.push({ name: n, prec: +a.named.precedence, min: +(a.named.minpasswordlength || 0), lock: +(a.named.lockoutthreshold || 0), subjects: [] }); return { objs: [] }; });
reg('Add-ADFineGrainedPasswordPolicySubject', (S, a, i, line) => { const p = WP(S).psos.find(x => lc(x.name) === lc(a.named.identity || a.pos[0])); if (!p) return { err: idNotFound('Add-ADFineGrainedPasswordPolicySubject', line, a.named.identity || a.pos[0], 'ADFineGrainedPasswordPolicy') }; const g = groupKey(S, a.named.subjects || a.pos[1]); if (!g) return { err: idNotFound('Add-ADFineGrainedPasswordPolicySubject', line, a.named.subjects || a.pos[1], 'ADPrincipal') }; if (!p.subjects.includes(g)) p.subjects.push(g); return { objs: [] }; });
reg('Get-ADUser', (S, a, i, line) => {
  const props = a.named.properties; const id = a.named.identity || (a.pos[0] && typeof a.pos[0] === 'string' ? a.pos[0] : null);
  if (id) { const u = findUser(S, id); if (!u) return { err: idNotFound('Get-ADUser', line, id, 'ADUser') }; return { objs: [adUser(S.L, u, props)] }; }
  const f = a.named.filter; if (f == null) { S.pendPs = { line: line + ' -Filter ', kind: 'param' }; return { text: 'cmdlet Get-ADUser at command pipeline position 1\nSupply values for the following parameters:\n(Type !? for Help.)', ask: 'Filter: ' }; }
  const fs = typeof f === 'string' ? f : f.v; let us = WP(S).users;
  if (!/^\*$|Enabled\s+-eq|(SamAccountName|Name)\s+-like/i.test(String(fs).trim())) return { err: psErr('Get-ADUser', line, `Error parsing query: '${fs}' Error Message: 'syntax error' at position: '1'.`, 'ParserError: (:) [Get-ADUser], ADFilterParsingException', 'ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADFilterParsingException,Microsoft.ActiveDirectory.Management.Commands.GetADUser') };
  const m = String(fs).match(/Enabled\s+-eq\s+\$?(true|false)/i); if (m) us = us.filter(u => u.enabled === (lc(m[1]) === 'true'));
  const n = String(fs).match(/(?:SamAccountName|Name)\s+-like\s+["']?([^"'}\s]+)/i); if (n) { const re = new RegExp('^' + n[1].replace(/\*/g, '.*') + '$', 'i'); us = us.filter(u => re.test(u.sam) || re.test(u.name)); }
  return { objs: us.map(u => adUser(S.L, u, props)) };
});
reg('Search-ADAccount', (S, a, i, line) => {
  let us = WP(S).users;
  if (a.named.accountinactive) { const span = a.named.timespan != null ? TS(a.named.timespan) : a.named.datetime ? null : 15 * 1440; if (span == null) return { err: psErr('Search-ADAccount', line, 'Cannot convert value to type "System.TimeSpan".', 'InvalidArgument: (:) [Search-ADAccount], ParameterBindingException', 'CannotConvertArgumentNoMessage,Microsoft.ActiveDirectory.Management.Commands.SearchADAccount') }; us = us.filter(u => u.lastLogon < S.L.now - span); CPL.ev(S.L, 'inactive', { days: span / 1440, n: us.length }); }
  else if (a.named.accountdisabled) us = us.filter(u => !u.enabled);
  else return { err: psErr('Search-ADAccount', line, 'Parameter set cannot be resolved using the specified named parameters.', 'InvalidArgument: (:) [Search-ADAccount], ParameterBindingException', 'AmbiguousParameterSet,Microsoft.ActiveDirectory.Management.Commands.SearchADAccount') };
  if (a.named.computersonly) us = [];
  return { objs: us.map(u => ({ AccountExpirationDate: '', DistinguishedName: userDn(u), Enabled: u.enabled, LastLogonDate: usDate(u.lastLogon), LockedOut: false, Name: u.name, ObjectClass: 'user', ObjectGUID: guid(u.sam).toLowerCase(), PasswordExpired: false, PasswordNeverExpires: u.pne, SamAccountName: u.sam, SID: u.sid, UserPrincipalName: u.sam + '@aurora-sport.fr', _view: 'list' })) };
});
const setEnabled = v => (S, a, i, line) => { const id = a.named.identity || a.pos[0]; const u = findUser(S, id); if (!u) return { err: idNotFound(v ? 'Enable-ADAccount' : 'Disable-ADAccount', line, id, 'ADAccount') }; u.enabled = v; CPL.ev(S.L, 'adacct', { sam: u.sam, enabled: v }); return { objs: [] }; };
reg('Disable-ADAccount', setEnabled(false)); reg('Enable-ADAccount', setEnabled(true));
reg('Get-ADGroupMember', (S, a, i, line) => { const id = a.named.identity || a.pos[0]; const g = groupKey(S, id); if (!g) return { err: idNotFound('Get-ADGroupMember', line, id, 'ADGroup') }; CPL.ev(S.L, 'groupmembers', { g }); return { objs: WP(S).groups[g].map(s => { const u = findUser(S, s); return { distinguishedName: userDn(u), name: u.name, objectClass: 'user', objectGUID: guid(u.sam).toLowerCase(), SamAccountName: u.sam, SID: u.sid, _t: 'Microsoft.ActiveDirectory.Management.ADPrincipal', _view: 'list' }; }) }; });
const memberOp = add => (S, a, i, line) => {
  const cmd = add ? 'Add-ADGroupMember' : 'Remove-ADGroupMember'; const id = a.named.identity || a.pos[0]; const g = groupKey(S, id); if (!g) return { err: idNotFound(cmd, line, id, 'ADGroup') };
  const ms = String(a.named.members || a.pos[1] || '').split(',').map(x => x.trim()).filter(Boolean); if (!ms.length) return { err: psErr(cmd, line, 'Cannot validate argument on parameter \'Members\'. The argument is null or empty.', `InvalidData: (:) [${cmd}], ParameterBindingValidationException`, `ParameterArgumentValidationError,Microsoft.ActiveDirectory.Management.Commands.${cmd.replace(/-/g, '')}`) };
  for (const m of ms) if (!findUser(S, m)) return { err: idNotFound(cmd, line, m, 'ADPrincipal') };
  const doIt = () => { const list = WP(S).groups[g]; ms.forEach(m => { const u = findUser(S, m); if (add) { if (!list.includes(u.sam)) list.push(u.sam); } else WP(S).groups[g] = WP(S).groups[g].filter(x => x !== u.sam); }); CPL.ev(S.L, 'groupchg', { g, add, ms }); };
  if (!add && a.named.confirm !== false) { S.pendPs = { kind: 'confirm', fn: 'groupremove', g, ms }; return { text: `\nConfirm\nAre you sure you want to perform this action?\nPerforming the operation "Set" on target "CN=${g},CN=Users,${DN}".`, ask: '[Y] Yes  [A] Yes to All  [N] No  [L] No to All  [S] Suspend  [?] Help (default is "Y"): ' }; }
  doIt(); return { objs: [] };
};
reg('Add-ADGroupMember', memberOp(true)); reg('Remove-ADGroupMember', memberOp(false));
reg('Get-ADComputer', (S, a, i, line) => { const cs = WP(S).computers; const id = a.named.identity || a.pos[0]; const mk = n => ({ DistinguishedName: `CN=${n},OU=Postes,OU=Aurora,${DN}`, DNSHostName: lc(n) + '.aurora.local', Enabled: true, Name: n, ObjectClass: 'computer', ObjectGUID: guid(n).toLowerCase(), SamAccountName: n + '$', SID: 'S-1-5-21-3623811015-3361044348-30300820-' + (2100 + n.length), UserPrincipalName: '', _view: 'list' }); if (id) { const n = Object.keys(cs).find(k => lc(k) === lc(id)); if (!n) return { err: idNotFound('Get-ADComputer', line, id, 'ADComputer') }; const o = mk(n); if (a.named.properties) o.OperatingSystem = cs[n].os; return { objs: [o] }; } return { objs: Object.keys(cs).map(mk) }; });
reg('Get-ADObject', (S, a, i, line) => {
  const all = line; if (!/msFVE-RecoveryInformation/i.test(all)) return { err: psErr('Get-ADObject', line, 'Seule la recherche des informations de récupération BitLocker (msFVE-RecoveryInformation) est simulée sur ce contrôleur.', 'NotImplemented: (:) [Get-ADObject], NotSupportedException', 'SimulatorScope') };
  const n = Object.keys(WP(S).computers).find(k => new RegExp(k, 'i').test(all)); if (!n) return { objs: [] };
  const c = WP(S).computers[n]; CPL.ev(S.L, 'escrowcheck', { pc: n, found: !!WP(S).escrow[n] });
  if (!WP(S).escrow[n]) return { objs: [] };
  const id = (c.bl.ids && c.bl.ids.RecoveryPassword) || '{' + guid(n + 'legacy') + '}';
  return { objs: [{ DistinguishedName: `CN=${iso(c.bl.escAt || U.at(2, 9))}T09:12:44-01:00${id},CN=${n},OU=Postes,OU=Aurora,${DN}`, Name: `${iso(c.bl.escAt || U.at(2, 9))}T09:12:44-01:00${id}`, ObjectClass: 'msFVE-RecoveryInformation', ObjectGUID: guid(n + 'rec').toLowerCase(), 'msFVE-RecoveryPassword': c.bl.rp || '418649-061204-227568-375760-151349-546271-372119-600556', _view: 'list' }] };
});
// ---------- BitLocker (local ou distant)
const blHost = S => S.target ? WP(S).computers[S.target] : { bl: { status: 'FullyEncrypted', prot: 'On', method: 'XtsAes256', pct: 100, kp: ['Tpm', 'RecoveryPassword'] }, cap: 126.45, srv: true };
const blTick = (S, c) => { if (c.bl.encAt != null && S.L.now - c.bl.encAt >= 1) { c.bl.status = 'FullyEncrypted'; c.bl.pct = 100; c.bl.prot = c.bl.kp.length ? 'On' : 'Off'; c.bl.encAt = null; } };
const blObj = (S, c) => { blTick(S, c); return { ComputerName: S.target || AD, MountPoint: 'C:', EncryptionMethod: c.bl.method, AutoUnlockEnabled: '', AutoUnlockKeyStored: false, MetadataVersion: 2, VolumeStatus: c.bl.status, ProtectionStatus: c.bl.prot, LockStatus: 'Unlocked', EncryptionPercentage: c.bl.pct, WipePercentage: 0, VolumeType: 'OperatingSystem', CapacityGB: c.cap, KeyProtector: c.bl.kp.map(k => k === 'RecoveryPassword' ? 'RecoveryPassword' : k), _view: 'bl', _bl: true }; };
const blTable = objs => `\n   ComputerName: ${objs[0].ComputerName}\n\nVolumeType      Mount CapacityGB VolumeStatus           Encryption KeyProtector              AutoUnlock Protection\n                Point                                   Percentage                           Enabled    Status\n----------      ----- ---------- ------------           ---------- ------------              ---------- ----------\n${objs.map(o => `${o.VolumeType.padEnd(15)} ${o.MountPoint.padEnd(5)} ${String(o.CapacityGB.toFixed(2)).padStart(10)} ${o.VolumeStatus.padEnd(22)} ${String(o.EncryptionPercentage).padEnd(10)} ${('{' + o.KeyProtector.join(', ') + '}').padEnd(25)} ${''.padEnd(10)} ${o.ProtectionStatus}`).join('\n')}\n`;
const mpOk = a => !a.named.mountpoint || /^"?C:\\?"?$/i.test(String(a.named.mountpoint)) || /^C:$/i.test(a.pos[0] || '');
reg('Get-BitLockerVolume', (S, a, i, line) => { if (!mpOk(a)) return { err: psErr('Get-BitLockerVolume', line, `Cannot find the volume ${a.named.mountpoint}.`, 'ObjectNotFound: (:) [Get-BitLockerVolume], FileNotFoundException', 'FileNotFound,Get-BitLockerVolume') }; const c = blHost(S); const o = blObj(S, c); CPL.ev(S.L, 'blcheck', { pc: S.target || AD, status: o.VolumeStatus }); return { objs: [o], bl: true }; });
reg('Enable-BitLocker', (S, a, i, line) => {
  if (!S.target) return { err: psErr('Enable-BitLocker', line, 'The drive is already encrypted (SRV-AD01 : volume C: protégé depuis la mise en service).', 'InvalidOperation: (:) [Enable-BitLocker], COMException', 'System.Runtime.InteropServices.COMException,Enable-BitLocker') };
  const c = blHost(S); if (c.bl.status !== 'FullyDecrypted') return { err: psErr('Enable-BitLocker', line, 'This drive is already encrypted. (Exception from HRESULT: 0x80310008)', 'NotSpecified: (:) [Enable-BitLocker], COMException', 'System.Runtime.InteropServices.COMException,Enable-BitLocker') };
  const method = a.named.encryptionmethod || 'XtsAes128'; if (!/^(Aes128|Aes256|XtsAes128|XtsAes256)$/i.test(method)) return { err: psErr('Enable-BitLocker', line, `Cannot bind parameter 'EncryptionMethod'. Cannot convert value "${method}" to type "Microsoft.BitLocker.Structures.BitLockerVolumeEncryptionMethodOnEnable". Error: "Unable to match the identifier name ${method} to a valid enumerator name. Specify one of the following enumerator names and try again:\nDefault, Aes128, Aes256, Hardware, XtsAes128, XtsAes256"`, 'InvalidArgument: (:) [Enable-BitLocker], ParameterBindingException', 'CannotConvertArgumentNoMessage,Enable-BitLocker') };
  const prot = a.named.tpmprotector ? 'Tpm' : a.named.recoverypasswordprotector ? 'RecoveryPassword' : null;
  if (!prot) return { err: psErr('Enable-BitLocker', line, 'Parameter set cannot be resolved using the specified named parameters.', 'InvalidArgument: (:) [Enable-BitLocker], ParameterBindingException', 'AmbiguousParameterSet,Enable-BitLocker') };
  c.bl.method = method.replace(/^x/i, 'X').replace(/aes/i, 'Aes'); c.bl.kp.push(prot); c.bl.ids = c.bl.ids || {};
  if (prot === 'Tpm') c.bl.ids.Tpm = '{' + guid(S.target + 'tpm') + '}'; else { c.bl.ids.RecoveryPassword = '{' + guid(S.target + 'rp') + '}'; c.bl.rp = rpw(S.target); }
  if (prot === 'Tpm' && !a.named.skiphardwaretest) { c.bl.status = 'FullyDecrypted'; c.bl.pendingTest = true; CPL.ev(S.L, 'blenable', { pc: S.target, test: true }); return { text: psFormat({ objs: [blObj(S, c)] }) + `WARNING: ACTIONS REQUIRED:\n\n1. Restart the computer to run a hardware test.\n(Type "shutdown /?" for command line instructions.)\n` }; }
  c.bl.status = 'EncryptionInProgress'; c.bl.pct = 0; c.bl.prot = 'Off'; c.bl.encAt = S.L.now; c.bl.used = !!a.named.usedspaceonly;
  CPL.ev(S.L, 'blenable', { pc: S.target });
  const o = blObj(S, c); o.VolumeStatus = 'EncryptionInProgress'; o.EncryptionPercentage = 0; o.ProtectionStatus = 'Off';
  return { text: blTable([o]) + (prot === 'RecoveryPassword' ? `WARNING: ACTIONS REQUIRED:\n\n1. Save this numerical recovery password in a secure location away from your computer:\n\n${c.bl.rp}\n\nTo prevent data loss, save this password immediately. This password helps ensure that you can unlock the encrypted volume.\n` : '') };
});
const rpw = s => { const x = sha256(s + 'recovery'); const out = []; for (let k = 0; k < 8; k++) out.push(String((parseInt(x.slice(k * 6, k * 6 + 6), 16) % 65536) * 11).padStart(6, '0')); return out.join('-'); };
reg('Add-BitLockerKeyProtector', (S, a, i, line) => {
  if (!S.target) return { err: psErr('Add-BitLockerKeyProtector', line, 'Opération réservée aux postes : utilise Invoke-Command -ComputerName <poste> -ScriptBlock { … } ou Enter-PSSession.', 'InvalidOperation: (:) [Add-BitLockerKeyProtector], InvalidOperationException', 'SimulatorScope') };
  const c = blHost(S); const prot = a.named.recoverypasswordprotector ? 'RecoveryPassword' : a.named.tpmprotector ? 'Tpm' : null;
  if (!prot) return { err: psErr('Add-BitLockerKeyProtector', line, 'Parameter set cannot be resolved using the specified named parameters.', 'InvalidArgument: (:) [Add-BitLockerKeyProtector], ParameterBindingException', 'AmbiguousParameterSet,Add-BitLockerKeyProtector') };
  if (c.bl.status === 'FullyDecrypted' && !c.bl.pendingTest) return { err: psErr('Add-BitLockerKeyProtector', line, 'BitLocker n\'est pas activé sur ce volume : commence par Enable-BitLocker.', 'InvalidOperation: (:) [Add-BitLockerKeyProtector], COMException', 'System.Runtime.InteropServices.COMException,Add-BitLockerKeyProtector') };
  if (c.bl.kp.includes(prot)) return { err: psErr('Add-BitLockerKeyProtector', line, prot === 'Tpm' ? 'A key protector of this type already exists. (Exception from HRESULT: 0x80310031)' : 'The key protector already exists.', 'NotSpecified: (:) [Add-BitLockerKeyProtector], COMException', 'System.Runtime.InteropServices.COMException,Add-BitLockerKeyProtector') };
  c.bl.kp.push(prot); c.bl.ids = c.bl.ids || {}; if (prot === 'RecoveryPassword') { c.bl.ids.RecoveryPassword = '{' + guid(S.target + 'rp') + '}'; c.bl.rp = rpw(S.target); } else c.bl.ids.Tpm = '{' + guid(S.target + 'tpm') + '}';
  CPL.ev(S.L, 'blprot', { pc: S.target, prot });
  return { text: blTable([blObj(S, c)]) + (prot === 'RecoveryPassword' ? `WARNING: ACTIONS REQUIRED:\n\n1. Save this numerical recovery password in a secure location away from your computer:\n\n${c.bl.rp}\n\nTo prevent data loss, save this password immediately. This password helps ensure that you can unlock the encrypted volume.\n` : '') };
});
reg('Backup-BitLockerKeyProtector', (S, a, i, line) => {
  if (!S.target) return { err: psErr('Backup-BitLockerKeyProtector', line, 'Opération réservée aux postes : utilise Invoke-Command -ComputerName <poste>.', 'InvalidOperation: (:) [Backup-BitLockerKeyProtector], InvalidOperationException', 'SimulatorScope') };
  const c = blHost(S); let id = a.named.keyprotectorid; if (id && typeof id === 'object') id = /RecoveryPassword/i.test(id.v) ? (c.bl.ids || {}).RecoveryPassword : null;
  if (!id) return { err: psErr('Backup-BitLockerKeyProtector', line, 'Cannot validate argument on parameter \'KeyProtectorId\'. The argument is null or empty.', 'InvalidData: (:) [Backup-BitLockerKeyProtector], ParameterBindingValidationException', 'ParameterArgumentValidationError,Backup-BitLockerKeyProtector') };
  const ids = c.bl.ids || {}; const want = String(id).replace(/^\{?/, '{').replace(/\}?$/, '}').toUpperCase();
  if (ids.Tpm === want) return { err: psErr('Backup-BitLockerKeyProtector', line, 'The key protector specified cannot be used for this operation. (Exception from HRESULT: 0x80310041)', 'NotSpecified: (:) [Backup-BitLockerKeyProtector], COMException', 'System.Runtime.InteropServices.COMException,Backup-BitLockerKeyProtector') };
  if (ids.RecoveryPassword !== want) return { err: psErr('Backup-BitLockerKeyProtector', line, 'The system cannot find the file specified. (Exception from HRESULT: 0x80070002)', 'NotSpecified: (:) [Backup-BitLockerKeyProtector], FileNotFoundException', 'System.IO.FileNotFoundException,Backup-BitLockerKeyProtector') };
  WP(S).escrow[S.target] = true; c.bl.escAt = S.L.now; CPL.ev(S.L, 'blescrow', { pc: S.target });
  return { text: blTable([blObj(S, c)]) };
});
reg('manage-bde', (S, a) => { const c = blHost(S); blTick(S, c); return { text: `BitLocker Drive Encryption: Configuration Tool version 10.0.${S.target ? '26100' : '20348'}\nCopyright (C) 2013 Microsoft Corporation. All rights reserved.\n\nDisk volumes that can be protected with\nBitLocker Drive Encryption:\nVolume C: [Windows]\n[OS Volume]\n\n    Size:                 ${c.cap.toFixed(2)} GB\n    BitLocker Version:    ${c.bl.status === 'FullyDecrypted' ? 'None' : '2.0'}\n    Conversion Status:    ${c.bl.status === 'FullyEncrypted' ? 'Used Space Only Encrypted' : c.bl.status === 'FullyDecrypted' ? 'Fully Decrypted' : 'Encryption in Progress'}\n    Percentage Encrypted: ${c.bl.pct.toFixed(1)}%\n    Encryption Method:    ${c.bl.method === 'None' ? 'None' : 'XTS-AES ' + (/256/.test(c.bl.method) ? '256' : '128')}\n    Protection Status:    Protection ${c.bl.prot}\n    Lock Status:          Unlocked\n    Identification Field: Unknown\n    Key Protectors:\n${c.bl.kp.length ? c.bl.kp.map(k => '        ' + (k === 'Tpm' ? 'TPM' : 'Numerical Password')).join('\n') : '        None Found'}\n` }; });
reg('Restart-Computer', (S, a, i, line) => { const n = a.named.computername || a.pos[0]; if (!n) return { err: psErr('Restart-Computer', line, 'Redémarrer le contrôleur de domaine pendant les heures ouvrées : refusé par le simulateur.', 'InvalidOperation: (:) [Restart-Computer], InvalidOperationException', 'SimulatorScope') }; const k = Object.keys(WP(S).computers).find(x => lc(x) === lc(n)); if (!k) return { err: psErr('Restart-Computer', line, `Failed to restart the computer ${n} with the following error message: The RPC server is unavailable.`, `OperationStopped: (${n}:String) [Restart-Computer], InvalidOperationException`, 'RestartcomputerFailed,Microsoft.PowerShell.Commands.RestartComputerCommand') }; if (!a.named.force) return { err: psErr('Restart-Computer', line, `Failed to restart the computer ${k} with the following error message: The system shutdown cannot be initiated because there are other users logged on to the computer.`, `OperationStopped: (${k}:String) [Restart-Computer], InvalidOperationException`, 'RestartcomputerFailed,Microsoft.PowerShell.Commands.RestartComputerCommand') }; const c = WP(S).computers[k]; if (c.bl.pendingTest) { c.bl.pendingTest = false; c.bl.status = 'EncryptionInProgress'; c.bl.pct = 0; c.bl.encAt = S.L.now; } CPL.ev(S.L, 'restart', { pc: k }); return { objs: [] }; });
// ---------- exécution distante
reg('Invoke-Command', (S, a, i, line) => {
  const n = a.named.computername || (typeof a.pos[0] === 'string' ? a.pos[0] : null); const sb = a.named.scriptblock || a.pos.find(x => x && x.t === 'sb');
  if (!sb || !sb.v) return { err: psErr('Invoke-Command', line, 'Cannot validate argument on parameter \'ScriptBlock\'. The argument is null.', 'InvalidData: (:) [Invoke-Command], ParameterBindingValidationException', 'ParameterArgumentValidationError,Microsoft.PowerShell.Commands.InvokeCommandCommand') };
  if (!n) return psRunInner(S, sb.v);
  const k = Object.keys(WP(S).computers).find(x => lc(x) === lc(n)) || (lc(n) === lc(AD) ? AD : null);
  if (!k) return { err: `[${n}] Connecting to remote server ${n} failed with the following error message : WinRM cannot complete the operation. Verify that the specified computer name is valid, that the computer is accessible over the network, and that a firewall exception for the WinRM service is enabled and allows access from this computer. For more information, see the about_Remote_Troubleshooting Help topic.\n    + CategoryInfo          : OpenError: (${n}:String) [], PSRemotingTransportException\n    + FullyQualifiedErrorId : WinRMOperationTimeout,PSSessionStateBroken` };
  const prev = S.target; S.target = k === AD ? null : k; const r = psRunInner(S, sb.v); S.target = prev; return r;
});
function psRunInner(S, code) { const outs = []; let err = ''; code.split(';').map(x => x.trim()).filter(Boolean).forEach(st => { const r = psPipeline(S, st); if (r.err) err += (err ? '\n' : '') + r.err; else { const t = psFormat(r); if (t) outs.push(t); } }); return { text: outs.join('\n'), err }; }
reg('Enter-PSSession', (S, a, i, line) => { const n = a.named.computername || a.pos[0]; const k = Object.keys(WP(S).computers).find(x => lc(x) === lc(n)); if (!k) return { err: psErr('Enter-PSSession', line, `Connecting to remote server ${n} failed with the following error message : WinRM cannot complete the operation. Verify that the specified computer name is valid, that the computer is accessible over the network, and that a firewall exception for the WinRM service is enabled and allows access from this computer. For more information, see the about_Remote_Troubleshooting Help topic.`, `InvalidArgument: (${n}:String) [Enter-PSSession], PSRemotingTransportException`, 'CreateRemoteRunspaceFailed') }; S.target = k; return { objs: [] }; });
reg('Exit-PSSession', S => { S.target = null; return { objs: [] }; });
// ---------- stratégie d'audit et journaux
const apName = (S, raw) => { const n = String(raw || '').replace(/^"|"$/g, ''); return Object.keys(WP(S).auditpol).find(k => lc(k) === lc(n)); };
reg('auditpol', (S, a, i, line) => {
  const ap = WP(S).auditpol; const args = a.pos.concat(Object.entries(a.named).map(([k, v]) => '-' + k + (v === true ? '' : ':' + v))); const j = args.join(' ');
  const get = /\/get\b/i.test(j), set = /\/set\b/i.test(j);
  const sub = (j.match(/\/subcategory:("?)([^"/]+)\1/i) || [])[2]; const cat = (j.match(/\/category:("?)([^"/]+)\1/i) || [])[2];
  if (get) {
    if (!sub && !cat) return { text: 'Usage: AuditPol /get\n[/user[:<username>|<{sid}>]]\n[/category:*|<name>|<{guid}>[,:<name|{guid}> ]]\n[/subcategory:*|<name>|<{guid}>[,:<name|{guid}> ]]\n[/option:<option name>]\n[/sd]\n[/r]' };
    let groups = CPL.AUDITPOL;
    if (sub) { const n = apName(S, sub.trim()); if (!n) return { err: 'Error 0x00000057 occurred:\nThe parameter is incorrect.' }; groups = CPL.AUDITPOL.map(([g, s]) => [g, s.filter(x => x[0] === n)]).filter(([, s]) => s.length); }
    else if (cat.trim() !== '*') { const g = CPL.AUDITPOL.find(([x]) => lc(x) === lc(cat.trim())); if (!g) return { err: 'Error 0x00000057 occurred:\nThe parameter is incorrect.' }; groups = [g]; }
    CPL.ev(S.L, 'auditpolget', {});
    if (/\/r\b/i.test(j)) return { text: 'Machine Name,Policy Target,Subcategory,Subcategory GUID,Inclusion Setting,Exclusion Setting\n' + groups.flatMap(([, s]) => s.map(([n, , g]) => `${AD},System,${n},{${g}-69AE-11D9-BED3-505054503030},${CPL.AUDIT_SETTING[ap[n]]},`)).join('\n') + '\n' };
    return { text: 'System audit policy\nCategory/Subcategory                      Setting\n' + groups.map(([g, s]) => g + '\n' + s.map(([n]) => `  ${n.padEnd(40)}${CPL.AUDIT_SETTING[ap[n]]}`).join('\n')).join('\n') };
  }
  if (set) {
    if (!sub) return { err: 'Error 0x00000057 occurred:\nThe parameter is incorrect.' };
    const n = apName(S, sub.trim()); if (!n) return { err: 'Error 0x00000057 occurred:\nThe parameter is incorrect.' };
    const sm = j.match(/\/success:(enable|disable)/i), fm = j.match(/\/failure:(enable|disable)/i);
    if (!sm && !fm) return { err: 'Error 0x00000057 occurred:\nThe parameter is incorrect.' };
    let v = ap[n]; if (sm) v = lc(sm[1]) === 'enable' ? v | 1 : v & ~1; if (fm) v = lc(fm[1]) === 'enable' ? v | 2 : v & ~2; ap[n] = v;
    CPL.ev(S.L, 'auditpolset', { n, v }); return { text: 'The command was successfully executed.' };
  }
  if (/\/backup/i.test(j)) return { text: 'The command was successfully executed.' };
  return { text: 'Usage: AuditPol command [<sub-command><options>]\n\nCommands (only one command permitted per execution)\n  /?               Help (context-sensitive)\n  /get             Displays the current audit policy.\n  /set             Sets the audit policy.\n  /list            Displays selectable policy elements.\n  /backup          Saves the audit policy to a file.\n  /restore         Restores the audit policy from a file.\n  /clear           Clears the audit policy.\n  /remove          Removes the per-user audit policy for a user account.\n  /resourceSACL    Configure global resource SACLs' };
});
const logName = (S, n) => Object.keys(WP(S).evtlog).find(k => lc(k) === lc(String(n || '').replace(/^"|"$/g, '')));
reg('wevtutil', (S, a) => {
  const args = a.pos.concat(Object.entries(a.named).map(([k, v]) => '-' + k + (v === true ? '' : ':' + v))); const verb = lc(args[0]); const n = logName(S, args[1]);
  if (!verb) return { text: 'Windows Events Command Line Utility.\n\nEnables you to retrieve information about event logs and publishers, install\nand uninstall event manifests, run queries, and export, archive and clear logs.\n\nUsage:\n\nYou can use either the short (for example, ep /uni) or long (for example,\nenum-publishers /unicode) version of the command and option names.' };
  if (['gl', 'get-log', 'sl', 'set-log'].includes(verb) && !n) return { err: 'Failed to read configuration for log ' + (args[1] || '') + '. The specified channel could not be found.' };
  const e = n && WP(S).evtlog[n];
  if (verb === 'gl' || verb === 'get-log') { CPL.ev(S.L, 'wevtgl', { n }); return { text: `name: ${n}\nenabled: true\ntype: ${n === 'Security' ? 'Admin' : 'Admin'}\nowningPublisher: \nisolation: ${n === 'Security' ? 'Custom' : 'Application'}\nchannelAccess: ${n === 'Security' ? 'O:BAG:SYD:(A;;0xf0005;;;SY)(A;;0x5;;;BA)(A;;0x1;;;S-1-5-32-573)' : 'O:BAG:SYD:(A;;0x2;;;S-1-15-2-1)(A;;0x2;;;S-1-15-3-1024-3153509613-960666767-3724611135-2725662640-12138253-543910227-1950414635-4190290187)(A;;0xf0007;;;SY)(A;;0x7;;;BA)(A;;0x7;;;SO)(A;;0x3;;;IU)(A;;0x3;;;SU)(A;;0x3;;;S-1-5-3)(A;;0x3;;;S-1-5-33)(A;;0x1;;;S-1-5-32-573)'}\nlogging:\n  logFileName: %SystemRoot%\\System32\\Winevt\\Logs\\${n}.evtx\n  retention: ${e.retention}\n  autoBackup: ${e.autoBackup}\n  maxSize: ${e.maxSize}\npublishing:\n  fileMax: 1` }; }
  if (verb === 'sl' || verb === 'set-log') {
    args.slice(2).forEach(x => { let m = x.match(/^[/-]ms:(\d+)$/i); if (m) e.maxSize = Math.ceil(+m[1] / 65536) * 65536; m = x.match(/^[/-]rt:(true|false)$/i); if (m) e.retention = lc(m[1]) === 'true'; m = x.match(/^[/-]ab:(true|false)$/i); if (m) e.autoBackup = lc(m[1]) === 'true'; });
    CPL.ev(S.L, 'wevtsl', { n, max: e.maxSize }); return { text: '' };
  }
  if (verb === 'el' || verb === 'enum-logs') return { text: Object.keys(WP(S).evtlog).join('\n') };
  return { err: `Failed to execute command. The command ${args[0]} is not recognized.` };
});
reg('Limit-EventLog', (S, a, i, line) => { const n = logName(S, a.named.logname || a.pos[0]); if (!n) return { err: psErr('Limit-EventLog', line, `The Log name "${a.named.logname || a.pos[0]}" does not exist in the computer "localhost".`, 'InvalidOperation: (:) [Limit-EventLog], InvalidOperationException', 'LogNotFound,Microsoft.PowerShell.Commands.LimitEventLogCommand') }; if (a.named.maximumsize != null) { const s = size(a.named.maximumsize); if (s == null || s < 65536 || s > 4294901760) return { err: psErr('Limit-EventLog', line, 'Cannot validate argument on parameter \'MaximumSize\'. The argument "' + a.named.maximumsize + '" does not belong to the set or is out of range (64 KB to 4 GB).', 'InvalidData: (:) [Limit-EventLog], ParameterBindingValidationException', 'ParameterArgumentValidationError,Microsoft.PowerShell.Commands.LimitEventLogCommand') }; WP(S).evtlog[n].maxSize = s; } if (a.named.overflowaction) WP(S).evtlog[n].retention = lc(a.named.overflowaction) === 'donotoverwrite'; CPL.ev(S.L, 'wevtsl', { n, max: WP(S).evtlog[n].maxSize }); return { objs: [] }; });
reg('Get-WinEvent', (S, a) => { const n = logName(S, a.named.listlog || a.pos[0]); if (!n) return { err: 'Get-WinEvent : There is not an event log on the localhost computer that matches "' + (a.named.listlog || '') + '".' }; const e = WP(S).evtlog[n]; CPL.ev(S.L, 'wevtgl', { n }); return { objs: [{ LogMode: e.retention ? 'Retain' : 'Circular', MaximumSizeInBytes: e.maxSize, RecordCount: n === 'Security' ? 48213 : 9177, LogName: n }] }; });
reg('Get-EventLog', (S, a) => a.named.list ? { text: '\n  Max(K) Retain OverflowAction        Entries Log\n  ------ ------ --------------        ------- ---\n' + Object.entries(WP(S).evtlog).map(([n, e]) => `${String(e.maxSize / 1024).padStart(8)}      0 ${e.retention ? 'DoNotOverwrite' : 'OverwriteAsNeeded'.padEnd(21)} ${String(n === 'Security' ? 48213 : 9177).padStart(7)} ${n}`).join('\n') + '\n' } : { err: 'Get-EventLog : utilise -List dans ce simulateur (ou Get-WinEvent -ListLog Security).' });
reg('gpupdate', () => ({ text: 'Updating policy...\n\nComputer Policy update has completed successfully.\nUser Policy update has completed successfully.\n' }));
// ---------- fichiers et mise en forme
reg('Get-ChildItem,dir,ls,gci', (S, a, i, line) => { const p = wPath(S, a.named.path || a.pos[0] || S.cwd); const d = wDirFind(S, p); if (!d) return { err: psErr('Get-ChildItem', line, `Cannot find path '${p}' because it does not exist.`, `ObjectNotFound: (${p}:String) [Get-ChildItem], ItemNotFoundException`, 'PathNotFound,Microsoft.PowerShell.Commands.GetChildItemCommand') }; const fs = WP(S).fs; const kids = Object.keys(fs).filter(k => lc(k.slice(0, k.lastIndexOf('\\'))) === lc(d.replace(/\\$/, ''))); const dirs = WP(S).dirs.filter(k => k !== d && lc(k.slice(0, k.lastIndexOf('\\'))) === lc(d.replace(/\\$/, ''))); return { text: `\n\n    Directory: ${d}\n\n\nMode                 LastWriteTime         Length Name\n----                 -------------         ------ ----\n${dirs.map(x => `d-----        ${usDate(S.L.now - 60).padStart(22)}                ${x.split('\\').pop()}`).concat(kids.map(k => `-a----        ${usDate(S.L.now - 2).padStart(22)} ${String(U.sizeOf(fs[k].c)).padStart(14)} ${k.split('\\').pop()}`)).join('\n')}\n` }; });
reg('Set-Location,cd,sl,chdir', (S, a, i, line) => { const p = wPath(S, a.named.path || a.pos[0] || 'C:\\Users\\adm-ql01'); const d = wDirFind(S, p); if (!d) return { err: psErr('Set-Location', line, `Cannot find path '${p}' because it does not exist.`, `ObjectNotFound: (${p}:String) [Set-Location], ItemNotFoundException`, 'PathNotFound,Microsoft.PowerShell.Commands.SetLocationCommand') }; S.cwd = d; return { objs: [] }; });
reg('Get-Location,pwd', S => ({ text: `\nPath\n----\n${S.cwd}\n` }));
reg('Get-Content,cat,type,gc', (S, a, i, line) => { const k = wFind(S, a.named.path || a.pos[0]); if (!k) return { err: psErr('Get-Content', line, `Cannot find path '${wPath(S, a.named.path || a.pos[0])}' because it does not exist.`, `ObjectNotFound: (${wPath(S, a.named.path || a.pos[0])}:String) [Get-Content], ItemNotFoundException`, 'PathNotFound,Microsoft.PowerShell.Commands.GetContentCommand') }; return { text: WP(S).fs[k].c.replace(/\r/g, '').replace(/\n$/, '') }; });
reg('New-Item,mkdir,md,ni', (S, a, i, line, name) => { const p = wPath(S, a.named.path || a.pos[0]); const dirMode = lc(a.named.itemtype) === 'directory' || /^(mkdir|md)$/i.test(name); if (wDirFind(S, p) || wFind(S, p)) return { err: psErr('New-Item', line, `An item with the specified name ${p} already exists.`, `ResourceExists: (${p}:String) [New-Item], IOException`, 'DirectoryExist,Microsoft.PowerShell.Commands.NewItemCommand') }; if (dirMode) { WP(S).dirs.push(p); return { text: `\n\n    Directory: ${p.slice(0, p.lastIndexOf('\\'))}\n\n\nMode                 LastWriteTime         Length Name\n----                 -------------         ------ ----\nd-----        ${usDate(S.L.now).padStart(22)}                ${p.split('\\').pop()}\n` }; } const e = wWrite(S, p, a.named.value || ''); return e ? { err: psErr('New-Item', line, e, 'WriteError', 'NewItemIOError') } : { objs: [] }; });
reg('Get-FileHash', (S, a, i, line) => { const k = wFind(S, a.named.path || a.named.literalpath || a.pos[0]); if (!k) return { err: psErr('Get-FileHash', line, `Cannot find path '${wPath(S, a.named.path || a.pos[0])}' because it does not exist.`, `ObjectNotFound: (${wPath(S, a.named.path || a.pos[0])}:String) [Get-FileHash], ItemNotFoundException`, 'FileNotFound,Get-FileHash') }; const alg = (a.named.algorithm || 'SHA256').toUpperCase(); if (alg === 'MD5' || alg === 'SHA1') return { objs: [{ Algorithm: alg, Hash: sha256(alg + WP(S).fs[k].c).slice(0, alg === 'MD5' ? 32 : 40).toUpperCase(), Path: k, _view: 'table' }] }; CPL.ev(S.L, 'hash', { host: AD, path: k }); return { objs: [{ Algorithm: 'SHA256', Hash: sha256(WP(S).fs[k].c).toUpperCase(), Path: k, _view: 'table' }] }; });
reg('Out-File', (S, a, inp, line) => { const p = a.named.filepath || a.named.path || a.pos[0]; if (!p) return { err: psErr('Out-File', line, 'Cannot bind argument to parameter \'FilePath\' because it is null.', 'InvalidData: (:) [Out-File], ParameterBindingValidationException', 'ParameterArgumentValidationErrorNullNotAllowed,Microsoft.PowerShell.Commands.OutFileCommand') }; const e = wWrite(S, p, psFormat(inp) + '\r\n', !!a.named.append); return e ? { err: psErr('Out-File', line, e, `OpenError: (:) [Out-File], DirectoryNotFoundException`, 'FileOpenFailure,Microsoft.PowerShell.Commands.OutFileCommand') } : { objs: [] }; });
reg('Export-Csv,epcsv', (S, a, inp, line) => { const p = a.named.path || a.pos[0]; const objs = (inp.objs || []).filter(o => typeof o === 'object'); const e = wWrite(S, p, csvOf(objs, !!a.named.notypeinformation)); return e ? { err: psErr('Export-Csv', line, e, 'OpenError: (:) [Export-Csv], DirectoryNotFoundException', 'FileOpenFailure,Microsoft.PowerShell.Commands.ExportCsvCommand') } : { objs: [] }; });
reg('Set-Content,Add-Content', (S, a, inp, line, name) => { const e = wWrite(S, a.named.path || a.pos[0], String(a.named.value || a.pos[1] || psFormat(inp)) + '\r\n', /^add/i.test(name)); return e ? { err: e } : { objs: [] }; });
reg('Select-Object,select', (S, a, inp) => { const objs = inp.objs || []; if (a.named.expandproperty) { const k = a.named.expandproperty; return { objs: objs.flatMap(o => { const key = Object.keys(o).find(x => lc(x) === lc(k)); const v = key ? o[key] : null; if (key === 'KeyProtector' && o._bl) { const c = blHost(S); return c.bl.kp.map(t => ({ KeyProtectorId: (c.bl.ids || {})[t] || '{' + guid((S.target || AD) + t) + '}', AutoUnlockProtector: '', KeyProtectorType: t === 'Tpm' ? 'Tpm' : 'RecoveryPassword', KeyFileName: '', RecoveryPassword: t === 'RecoveryPassword' ? (c.bl.rp || '') : '', KeyCertificateType: '', Thumbprint: '', _view: 'list' })); } return Array.isArray(v) ? v : [v]; }) }; } let props = a.named.property || a.pos.filter(x => typeof x === 'string').join(','); if (props === true) props = ''; const ks = String(props).split(',').map(x => x.trim()).filter(Boolean); const first = a.named.first ? +a.named.first : null; let out = ks.length ? objs.map(o => { const n = { _t: o._t }; ks.forEach(k => { const key = Object.keys(o).find(x => lc(x) === lc(k)); n[key || k] = key ? o[key] : ''; }); return n; }) : objs; if (first != null) out = out.slice(0, first); return { objs: out }; });
const cmpEval = (o, prop, op, val) => { const key = Object.keys(o).find(x => lc(x) === lc(prop)); const v = key ? o[key] : undefined; const sv = /^\$true$/i.test(val) ? true : /^\$false$/i.test(val) ? false : String(val).replace(/^['"]|['"]$/g, ''); switch (lc(op)) { case '-eq': return typeof v === 'boolean' ? v === sv : lc(vstr(v)) === lc(vstr(sv)); case '-ne': return typeof v === 'boolean' ? v !== sv : lc(vstr(v)) !== lc(vstr(sv)); case '-like': return new RegExp('^' + String(sv).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i').test(vstr(v)); case '-notlike': return !new RegExp('^' + String(sv).replace(/\*/g, '.*') + '$', 'i').test(vstr(v)); case '-gt': return +v > +sv; case '-lt': return +v < +sv; case '-match': return new RegExp(sv, 'i').test(vstr(v)); default: return false; } };
reg('Where-Object,where,?', (S, a, inp, line) => { const objs = inp.objs || []; const sb = a.pos.find(x => x && x.t === 'sb'); let prop, op, val; if (sb) { const m = sb.v.match(/^\$_\.(\w+)\s+(-\w+)\s+(.+)$/); if (!m) return { err: psErr('Where-Object', line, 'Seules les conditions simples { $_.Propriété -eq valeur } sont simulées.', 'NotImplemented', 'SimulatorScope') }; [, prop, op, val] = m; } else { prop = a.pos[0]; const k = Object.keys(a.named).find(x => /^(eq|ne|like|notlike|gt|lt|match)$/.test(x)); if (!k) return { err: psErr('Where-Object', line, 'Seules les conditions simples sont simulées.', 'NotImplemented', 'SimulatorScope') }; op = '-' + k; val = a.named[k] === true ? '$true' : a.named[k] === false ? '$false' : a.named[k]; } return { objs: objs.filter(o => cmpEval(o, prop, op, String(val))) }; });
reg('Sort-Object,sort', (S, a, inp) => { const k = a.named.property || a.pos[0]; const objs = (inp.objs || []).slice(); if (k) objs.sort((x, y) => { const kx = Object.keys(x).find(z => lc(z) === lc(k)); const v1 = vstr(x[kx]), v2 = vstr(y[kx]); return v1 < v2 ? -1 : v1 > v2 ? 1 : 0; }); if (a.named.descending) objs.reverse(); return { objs }; });
reg('Measure-Object,measure', (S, a, inp) => ({ text: `\n\nCount    : ${(inp.objs || []).length}\nAverage  : \nSum      : \nMaximum  : \nMinimum  : \nProperty : \n\n` }));
reg('Format-List,fl', (S, a, inp) => { const objs = inp.objs || []; if (inp.text != null) return { text: inp.text }; return { text: objs.length ? '\n' + fmtList(objs) + '\n' : '' }; });
reg('Format-Table,ft', (S, a, inp) => { const objs = inp.objs || []; if (!objs.length) return { text: inp.text || '' }; if (objs[0]._bl) return { text: blTable(objs) }; const ks = a.pos.filter(x => typeof x === 'string').join(',') || (typeof a.named.property === 'string' ? a.named.property : ''); const cols = ks ? ks.split(',').map(k => Object.keys(objs[0]).find(x => lc(x) === lc(k.trim())) || k.trim()) : null; return { text: '\n' + fmtTable(objs, cols) + '\n' }; });
reg('Write-Output,echo,Write-Host', (S, a) => ({ text: a.pos.filter(x => typeof x === 'string').join(' ') }));
reg('Get-Date', S => ({ text: `\n${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(Date.UTC(2026, 11, 1) + S.L.now * 60e3).getUTCDay()]}, December ${new Date(Date.UTC(2026, 11, 1) + S.L.now * 60e3).getUTCDate()}, 2026 ${usDate(S.L.now).split(' ').slice(1).join(' ')}\n` }));
reg('hostname', S => ({ text: S.target || AD }));
reg('whoami', (S, a) => ({ text: a.pos.includes('/groups') ? 'GROUP INFORMATION\n-----------------\n\nGroup Name                                 Type             SID          Attributes\n========================================== ================ ============ ==================================================\nAURORA\\Admins du domaine                   Group            S-1-5-21-3623811015-3361044348-30300820-512 Mandatory group, Enabled by default, Enabled group\nMandatory Label\\High Mandatory Level       Label            S-1-16-12288' : 'aurora\\adm-ql01' }));
reg('Clear-Host,cls,clear', () => ({ text: '', clear: true }));
reg('exit', S => { if (S.target) { S.target = null; return { objs: [] }; } return { text: '(le simulateur garde la session PowerShell ouverte sur SRV-AD01)' }; });
reg('curl.exe', (S, a, inp, line) => {
  const args = lineArgs(S, line);
  const r = curlRun(S.L, args, p => { const k = wFind(S, p); if (!k) return { err: true }; return { name: k.split('\\').pop(), host: AD, path: k, content: WP(S).fs[k].c }; });
  return r.err ? { text: '', err: r.err } : { text: r.out };
});
reg('curl,iwr,Invoke-WebRequest,wget', (S, a, inp, line, name) => { const bad = Object.keys(a.named).find(k => !['uri', 'method', 'headers', 'infile', 'outfile', 'usebasicparsing', 'body', 'contenttype', 'form'].includes(k)); if (bad) { const raw = (line.match(new RegExp('-' + bad + '\\b', 'i')) || ['-' + bad])[0]; return { err: psErr('Invoke-WebRequest', line, `A parameter cannot be found that matches parameter name '${raw.slice(1)}'.`, 'InvalidArgument: (:) [Invoke-WebRequest], ParameterBindingException', 'NamedParameterNotFound,Microsoft.PowerShell.Commands.InvokeWebRequestCommand', line.indexOf(raw) + 1) }; } return { err: psErr('Invoke-WebRequest', line, 'Le dépôt multipart d\'une preuve passe par curl.exe dans ce simulateur (Windows PowerShell 5.1 n\'a pas de paramètre -Form).', 'NotImplemented', 'SimulatorScope') }; });
reg('help,Get-Help', () => ({ text: `Windows PowerShell ${PSV} — commandes disponibles sur SRV-AD01 :
  Annuaire    Get-ADDefaultDomainPasswordPolicy, Set-ADDefaultDomainPasswordPolicy, Get-/New-ADFineGrainedPasswordPolicy,
              Get-ADUser, Search-ADAccount, Disable-/Enable-ADAccount, Get-/Add-/Remove-ADGroupMember, Get-ADComputer, Get-ADObject
  BitLocker   Get-BitLockerVolume, Enable-BitLocker, Add-BitLockerKeyProtector, Backup-BitLockerKeyProtector, manage-bde -status
  Distance    Invoke-Command -ComputerName <poste> -ScriptBlock { … }, Enter-PSSession, Exit-PSSession, Restart-Computer
  Audit       auditpol /get | /set, wevtutil gl | sl, Limit-EventLog, Get-WinEvent -ListLog, gpupdate
  Fichiers    Get-ChildItem, Set-Location, Get-Content, New-Item, Out-File, Export-Csv, Get-FileHash, > et >>
  Objets      Select-Object, Where-Object, Sort-Object, Measure-Object, Format-List, Format-Table
  Réseau      curl.exe (dépôt des preuves dans la GRC) — attention : « curl » seul est un alias d'Invoke-WebRequest
Tab complète cmdlets, paramètres et chemins.` }));
reg('$psversiontable', () => ({ text: `\nName                           Value\n----                           -----\nPSVersion                      ${PSV}\nPSEdition                      Desktop\nPSCompatibleVersions           {1.0, 2.0, 3.0, 4.0...}\nBuildVersion                   10.0.20348.2849\nCLRVersion                     4.0.30319.42000\nWSManStackVersion              3.0\nPSRemotingProtocolVersion      2.3\nSerializationVersion           1.1.0.1\n` }));
// arguments bruts pour un exécutable natif (curl.exe)
function lineArgs(S, line) { const lx = psLex(S, line); return (lx.t || []).filter(k => k.t === 'w').map(k => k.v).slice(1); }
function psPipeline(S, line) {
  const lx = psLex(S, line); if (lx.err) return { err: `At line:1 char:${line.length}\n+ ${line}\n+ ${' '.repeat(line.length - 1)}~\n${lx.err}\n    + CategoryInfo          : ParserError: (:) [], ParentContainsErrorRecordException\n    + FullyQualifiedErrorId : TerminatorExpectedAtEndOfString` };
  const segs = [[]]; let redir = null;
  for (let k = 0; k < lx.t.length; k++) { const t = lx.t[k]; if (t.t === 'op' && t.v === '|') segs.push([]); else if (t.t === 'op' && (t.v === '>' || t.v === '>>')) { const n = lx.t[k + 1]; redir = { p: n && n.v, append: t.v === '>>' }; k++; } else segs[segs.length - 1].push(t); }
  if (segs.some(s => !s.length)) return { err: `At line:1 char:${line.length}\n+ ${line}\n+ ${' '.repeat(Math.max(0, line.length - 1))}~\nAn empty pipe element is not allowed.\n    + CategoryInfo          : ParserError: (:) [], ParentContainsErrorRecordException\n    + FullyQualifiedErrorId : EmptyPipeElement` };
  let res = { objs: [] };
  if (S.target && segs.some(s => s[0].t === 'w' && AD_CMDS.includes(lc(s[0].v)))) { const n = segs.find(s => AD_CMDS.includes(lc(s[0].v)))[0].v; return { err: notFound(n, line) }; }
  for (const seg of segs) {
    const head = seg[0];
    if (head.t === 'par') { res = psPipeline(S, head.v); if (res.err) return res; const pr = seg[1] && seg[1].t === 'w' && /^\.\w+$/.test(seg[1].v) ? seg[1].v.slice(1) : null; if (pr) res = PS['select-object'](S, { pos: [], named: { expandproperty: pr } }, res); continue; }
    if (head.t === 'w' && /^\$\w+$/.test(head.v) && !PS[lc(head.v)]) { const v = S.vars[lc(head.v.slice(1))]; res = { text: v == null ? '' : String(v) }; continue; }
    const name = head.v; const fn = PS[lc(name)];
    if (!fn) return { err: notFound(name, line) };
    const r = fn(S, psArgs(seg.slice(1)), res, line, name);
    if (r.ask || r.err) return r;
    res = r;
  }
  if (redir) { if (!redir.p) return { err: 'Missing file specification after redirection operator.' }; const e = wWrite(S, redir.p, (res.text != null ? res.text : psFormat(res)) + '\r\n', redir.append); if (e) return { err: `out-file : ${e}\nAt line:1 char:1\n+ ${line}\n+ ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~\n    + CategoryInfo          : OpenError: (:) [Out-File], DirectoryNotFoundException\n    + FullyQualifiedErrorId : FileOpenFailure,Microsoft.PowerShell.Commands.OutFileCommand` }; return { objs: [] }; }
  return res;
}
function psExec(S, line) {
  if (S.pendPs) {
    const p = S.pendPs; S.pendPs = null;
    if (p.kind === 'param') { if (!line.trim()) return { out: psErr(p.line.split(' ')[0], p.line, 'Cannot bind argument to parameter because it is an empty string.', 'InvalidData', 'ParameterArgumentValidationErrorEmptyStringNotAllowed') }; return psExec(S, p.line + (/\s/.test(line.trim()) ? `"${line.trim()}"` : line.trim())); }
    if (p.kind === 'confirm') { if (/^(y|a|)$/i.test(line.trim())) { if (p.fn === 'groupremove') { WP(S).groups[p.g] = WP(S).groups[p.g].filter(x => !p.ms.some(m => { const u = findUser(S, m); return u && u.sam === x; })); CPL.ev(S.L, 'groupchg', { g: p.g, add: false, ms: p.ms }); } } return { out: '' }; }
  }
  const segs = splitStatements(line); const outs = [];
  for (const st of segs) {
    const a = st.match(/^\$([A-Za-z_]\w*)\s*=\s*(.+)$/);
    if (a) { const r = psPipeline(S, a[2]); if (r.err) { outs.push(r.err); break; } S.vars[lc(a[1])] = r.text != null ? r.text.trim() : (r.objs || []).map(vstr).join(' '); continue; }
    const r = psPipeline(S, st);
    if (r.ask) return { out: [...outs, r.text || ''].filter(Boolean).join('\n'), ask: r.ask };
    if (r.clear) return { clear: true, out: '' };
    if (r.err) { if (r.text) outs.push(r.text); outs.push(r.err); break; }
    const t = psFormat(r); if (t) outs.push(t.replace(/^\n+/, '\n').replace(/\n+$/, ''));
  }
  return { out: outs.join('\n') };
}
function splitStatements(line) { const out = []; let cur = '', d = 0, q = ''; for (const c of line) { if (q) { if (c === q) q = ''; cur += c; continue; } if (c === '"' || c === '\'') { q = c; cur += c; continue; } if (c === '{' || c === '(') d++; if (c === '}' || c === ')') d--; if (c === ';' && d === 0) { if (cur.trim()) out.push(cur.trim()); cur = ''; continue; } cur += c; } if (cur.trim()) out.push(cur.trim()); return out; }
CPL.psRun = (S, line) => psExec(S, line);

// ===================================================================== adaptateur G.ENGINE
function session(L, name) {
  L.R = L.R || {}; L.R[name] = L.R[name] || { out: [] };
  if (L.h[name].kind === 'win') return { L, host: name, kind: 'win', cwd: 'C:\\Users\\adm-ql01', target: null, vars: {}, hist: [] };
  return { L, host: name, kind: 'linux', user: 'quentin', cwd: HOME, root: false, code: 0, hist: [], env: { HOME, USER: 'quentin', LOGNAME: 'quentin', SHELL: '/bin/bash', PATH: '/usr/local/bin:/usr/bin:/bin:/usr/games', LANG: 'C.UTF-8', GRC_TOKEN: L.env.GRC_TOKEN } };
}
const trimOut = s => String(s || '').replace(/\n+$/, '');
function exec(S, line) {
  line = String(line == null ? '' : line);
  if (S.kind === 'win') {
    if (!line.trim() && !S.pendPs) return { out: '' };
    if (!S.pendPs) { S.hist.push(line); S.L.now += 1; }
    const r = psExec(S, line); return { out: trimOut(r.out), clear: r.clear, ask: r.ask };
  }
  if (S.pend) {
    const p = S.pend;
    if (line.replace(/^\t+/, '') === p.tag) { S.pend = null; p.pipe[0].hereBody = p.body.length ? p.body.join('\n') + '\n' : ''; const r = runPipe(S, p.pipe); S.code = r.code; return { out: trimOut(r.text) }; }
    p.body.push(line); return { out: '', ask: '> ' };
  }
  if (S.pendAsk) {
    const p = S.pendAsk; S.pendAsk = null;
    if (/^(y|yes|o|oui|)$/i.test(line.trim())) return { out: trimOut(aptDo(S, p.act, p.pkgs)) };
    return { out: 'Abort.' };
  }
  if (!line.trim()) return { out: '' };
  S.hist.push(line); S.L.now += 1;
  const r = runList(S, line);
  if (r.ask) return { out: trimOut(r.out || ''), ask: r.ask };
  return { out: trimOut(r.out), clear: r.clear };
}
function prompt(S) {
  if (S.kind === 'win') return S.target ? `[${S.target}]: PS C:\\Users\\adm-ql01\\Documents> ` : `PS ${S.cwd}> `;
  const d = S.cwd === S.env.HOME ? '~' : S.cwd.startsWith(S.env.HOME + '/') ? '~' + S.cwd.slice(S.env.HOME.length) : S.cwd;
  return S.root ? `root@srv-web01:${d}# ` : `quentin@srv-web01:${d}$ `;
}
const SUBS = {
  systemctl: ['status', 'restart', 'reload', 'enable', 'disable', 'is-active', 'is-enabled', 'daemon-reload', 'list-units'],
  apt: ['list', 'update', 'upgrade', 'install', 'purge', 'remove', 'show', 'policy'], 'apt-get': ['update', 'upgrade', 'install', 'purge', 'remove'],
  oscap: ['info', 'xccdf', '--version'], lynis: ['audit', 'show'], chronyc: ['sources', 'tracking', 'sourcestats', 'reload', 'makestep'],
  augenrules: ['--load', '--check'], auditctl: ['-l', '-s', '-w', '-a', '-R', '-D'], journalctl: ['-u', '-n', '--disk-usage', '--header', '--grep'],
};
const UNITS = ['ssh', 'auditd', 'chrony', 'rsyslog', 'nginx', 'systemd-journald', 'cron'];
const PS_PARAMS = {
  'set-addefaultdomainpasswordpolicy': ['-Identity', '-MinPasswordLength', '-LockoutThreshold', '-LockoutDuration', '-LockoutObservationWindow', '-MaxPasswordAge', '-MinPasswordAge', '-PasswordHistoryCount', '-ComplexityEnabled'],
  'invoke-command': ['-ComputerName', '-ScriptBlock'], 'enter-pssession': ['-ComputerName'], 'enable-bitlocker': ['-MountPoint', '-EncryptionMethod', '-UsedSpaceOnly', '-TpmProtector', '-RecoveryPasswordProtector', '-SkipHardwareTest'],
  'add-bitlockerkeyprotector': ['-MountPoint', '-RecoveryPasswordProtector', '-TpmProtector'], 'backup-bitlockerkeyprotector': ['-MountPoint', '-KeyProtectorId'], 'get-bitlockervolume': ['-MountPoint'],
  'search-adaccount': ['-AccountInactive', '-AccountDisabled', '-TimeSpan', '-UsersOnly'], 'get-aduser': ['-Identity', '-Filter', '-Properties'], 'disable-adaccount': ['-Identity'], 'get-adgroupmember': ['-Identity', '-Recursive'],
  'remove-adgroupmember': ['-Identity', '-Members', '-Confirm:$false'], 'export-csv': ['-Path', '-NoTypeInformation', '-Encoding'], 'out-file': ['-FilePath', '-Encoding', '-Append'], 'get-filehash': ['-Path', '-Algorithm'],
  'select-object': ['-Property', '-ExpandProperty', '-First'], 'limit-eventlog': ['-LogName', '-MaximumSize', '-OverflowAction'], 'get-winevent': ['-ListLog'], 'restart-computer': ['-ComputerName', '-Force', '-Wait'],
  'new-item': ['-ItemType', '-Path', '-Value'], 'get-adcomputer': ['-Identity', '-Filter', '-Properties'], 'new-adfinegrainedpasswordpolicy': ['-Name', '-Precedence', '-MinPasswordLength', '-LockoutThreshold', '-ComplexityEnabled'],
};
const PS_NAMES = ['Get-ADDefaultDomainPasswordPolicy', 'Set-ADDefaultDomainPasswordPolicy', 'Get-ADFineGrainedPasswordPolicy', 'New-ADFineGrainedPasswordPolicy', 'Add-ADFineGrainedPasswordPolicySubject', 'Get-ADUser', 'Search-ADAccount', 'Disable-ADAccount', 'Enable-ADAccount', 'Get-ADGroupMember', 'Remove-ADGroupMember', 'Add-ADGroupMember', 'Get-ADComputer', 'Get-ADObject', 'Get-BitLockerVolume', 'Enable-BitLocker', 'Add-BitLockerKeyProtector', 'Backup-BitLockerKeyProtector', 'Invoke-Command', 'Enter-PSSession', 'Exit-PSSession', 'Restart-Computer', 'Limit-EventLog', 'Get-WinEvent', 'Get-EventLog', 'Get-ChildItem', 'Set-Location', 'Get-Content', 'New-Item', 'Get-FileHash', 'Out-File', 'Export-Csv', 'Select-Object', 'Where-Object', 'Sort-Object', 'Measure-Object', 'Format-List', 'Format-Table', 'Get-Date', 'Clear-Host', 'auditpol', 'wevtutil', 'gpupdate', 'curl.exe', 'manage-bde', 'help', 'hostname', 'whoami'];
function candidates(S, line) {
  const words = line.split(/\s+/); const cur = words[words.length - 1]; const first = words[0] === 'sudo' ? words[1] : words[0]; const idx = words.length - 1 - (words[0] === 'sudo' ? 1 : 0);
  if (S.kind === 'win') {
    if (words.length === 1 || /[|;]\s*\S*$/.test(line)) return { cur: cur.replace(/^.*[|;]/, ''), list: PS_NAMES };
    const seg = line.split('|').pop().trim().split(/\s+/); const cmd = lc(seg[0]);
    if (cur.startsWith('-')) return { cur, list: PS_PARAMS[cmd] || ['-Path'] };
    if (cmd === 'auditpol') return { cur, list: ['/get', '/set', '/category:*', '/subcategory:', '/success:enable', '/failure:enable', '/r'] };
    if (/computername$/i.test(seg[seg.length - 2] || '')) return { cur, list: Object.keys(WP(S).computers) };
    const fsl = Object.keys(WP(S).fs).concat(WP(S).dirs); return { cur, list: fsl };
  }
  if (idx === 0) return { cur, list: Object.keys(BASH).concat(['sudo']) };
  if (SUBS[first] && idx === 1) return { cur, list: SUBS[first] };
  if (first === 'systemctl' && idx >= 2) return { cur, list: UNITS };
  if (first === 'oscap') { if (words[idx + (words[0] === 'sudo' ? 1 : 0) - 1] === '--profile' || /--profile$/.test(words[words.length - 2] || '')) return { cur, list: CPL.PROFILES.map(p => p[0].replace('xccdf_org.ssgproject.content_profile_', '')) }; if (cur.startsWith('-')) return { cur, list: ['--profile', '--results-arf', '--results', '--report', '--rule'] }; if (idx === 2 && words[words.length - 2] === 'xccdf') return { cur, list: ['eval'] }; }
  if (first === 'chronyc' && words[words.length - 2] === 'reload') return { cur, list: ['sources'] };
  const h = H(S); const base = cur.startsWith('/') ? '' : S.cwd.replace(/\/$/, '') + '/';
  const all = Object.keys(h.fs).concat(h.dirs.map(d => d + '/'));
  if (cur.startsWith('/')) return { cur, list: all };
  return { cur, list: all.filter(p => p.startsWith(base)).map(p => p.slice(base.length)) };
}
function complete(S, line) {
  const { cur, list } = candidates(S, line); const ci = S.kind === 'win';
  let hits = [...new Set(list)].filter(x => ci ? lc(x).startsWith(lc(cur)) : x.startsWith(cur));
  if (!ci && cur.includes('/')) hits = [...new Set(hits.map(x => { const rest = x.slice(cur.length); const k = rest.indexOf('/'); return k >= 0 ? x.slice(0, cur.length + k + 1) : x; }))];
  else if (!ci) hits = [...new Set(hits.map(x => { const rest = x.slice(cur.length); const k = rest.indexOf('/'); return k >= 0 ? x.slice(0, cur.length + k + 1) : x; }))];
  if (!hits.length) return null;
  let common = hits[0]; for (const h of hits) { let i = 0; while (i < common.length && (ci ? lc(common[i]) === lc(h[i]) : common[i] === h[i])) i++; common = common.slice(0, i); }
  if (common.length <= cur.length && hits.length > 1) return null;
  const done = hits.length === 1 && !hits[0].endsWith('/') && !hits[0].endsWith(':');
  return line.slice(0, line.length - cur.length) + (hits.length === 1 ? hits[0] : common) + (done ? ' ' : '');
}
function help(S, line) { const { cur, list } = candidates(S, line); const hits = [...new Set(list)].filter(x => lc(x).startsWith(lc(cur))).slice(0, 40); return hits.length ? hits.join('  ') : (S.kind === 'win' ? 'help : cmdlets disponibles' : 'help : commandes disponibles'); }
function classify(l) {
  if (/^(-bash:|bash:|sudo: |E: |Failed to|Job for |Error|OpenSCAP Error|No profile matching|sshd: |chage: |usermod: |gpasswd: |passwd: You|curl: \(|<no matches>|501 Not authorised|You must be root|Abort\.|\S+ : (The term|Cannot|A parameter|Parameter|The |Failed|Opération|Seule|Le dépôt|BitLocker|Redémarrer)|At line:|\+ |    \+ |\[[\w-]+\] Connecting|mawk: |sed: |sysctl: (permission|cannot)|dpkg-query: no)/.test(l) || /: (Permission denied|No such file or directory|command not found|Operation not permitted|invalid option)/.test(l) || /^Result\tfail$/.test(l) || /"error":"/.test(l)) return 'err';
  if (/^(Result\tpass|200 OK|\^\* |Leap status     : Normal|Setting up |Removing user|The command was successfully executed|System clock synchronized: yes)/.test(l) || /"id":"EV-\d+"/.test(l) || /\[ OK \]$/.test(l)) return 'okk';
  if (/^(WARNING|  ! |  \* |\[!\]|Leap status     : Not synchronised|\^\? )/.test(l) || /\[ (WARNING|SUGGESTION) \]$/.test(l)) return 'chg';
  if (/^(----|\[\+\]|time->|type=|  Hardening index|Title\t|Rule\t|--- Starting|=====)/.test(l)) return 'sys';
  return null;
}
function tabInfo(L, name) {
  const h = L.h[name];
  if (h.kind === 'win') { const base = Object.entries(CPL.AUDIT_BASELINE).every(([n, v]) => (h.auditpol[n] & v) === v); return { ok: base && h.domain.MinPasswordLength >= 12, label: 'Windows Server 2022 · PowerShell 5.1' }; }
  const s = h.sshdRun || {}; return { ok: s.permitrootlogin === 'no' && h.journald.storage === 'persistent', label: `Debian 12 · ${h.scans.length ? 'dernier score ' + h.scans[h.scans.length - 1].score.toFixed(1) + ' %' : 'non mesuré'}` };
}
function drawTopo(svg, lab, L, sel, ROUTER, esc) {
  const box = (x, y, w, t, s, r, on) => `<g class="cp-topo-node${r && r === sel ? ' cp-topo-sel' : ''}"${r ? ` data-r="${esc(r)}" role="button" tabindex="0" aria-label="Ouvrir le terminal ${esc(r)}"` : ''}><rect x="${x}" y="${y}" width="${w}" height="64" rx="10"/><text x="${x + 14}" y="${y + 26}" class="cp-topo-t">${esc(t)}</text><text x="${x + 14}" y="${y + 47}" class="cp-topo-s">${esc(s)}</text>${on != null ? `<circle cx="${x + w - 16}" cy="${y + 18}" r="5" class="${on ? 'cp-topo-ok' : 'cp-topo-ko'}"/>` : ''}</g>`;
  const w = L.h[W], d = L.h[AD]; const routers = Object.keys(lab.routers || {});
  svg.innerHTML = `<g class="cp-topo">
    <path class="cp-topo-link" d="M200 92 H300 M460 92 H560 M380 124 V188 M200 220 H300"/>
    <text x="232" y="84" class="cp-topo-l">API preuves</text><text x="486" y="84" class="cp-topo-l">API preuves</text><text x="388" y="164" class="cp-topo-l">SSO / audit</text>
    ${routers.includes(W) ? box(40, 60, 160, 'srv-web01', `DMZ 10.20.0.21 · Debian 12`, W, (w.sshdRun || {}).permitrootlogin === 'no') : box(40, 60, 160, 'srv-web01', 'DMZ · Debian 12', null, null)}
    ${box(300, 60, 160, 'grc.aurora.local', `${L.evidence.length} preuves · ${Object.values(L.soa).filter(c => c.app).length} mesures`, null, null)}
    ${routers.includes(AD) ? box(560, 60, 170, 'SRV-AD01', 'aurora.local · WS 2022', AD, d.domain.MinPasswordLength >= 12) : box(560, 60, 170, 'SRV-AD01', 'aurora.local · WS 2022', null, null)}
    ${box(300, 188, 160, 'log01', 'Collecteur · 12 mois', null, null)}
    ${box(40, 188, 160, 'Auditeur ISO 27001', `${L.ncs.filter(n => n.status !== 'Clôturée').length} NC ouvertes`, null, null)}
  </g>`;
}
function createLab(spec) {
  const L = CPL.build();
  jlog(L, 'ssh', 'sshd[734]: Accepted password for root from 10.99.4.12 port 51022 ssh2', 734); L.h[W].jlog[0].t = U.at(16, 6, 14);
  jlog(L, 'ssh', 'sshd[734]: pam_unix(sshd:session): session opened for user root(uid=0) by (uid=0)', 734); L.h[W].jlog[1].t = U.at(16, 6, 14);
  jlog(L, 'ssh', 'sshd[734]: Accepted publickey for quentin from 10.10.30.42 port 50412 ssh2: ED25519 SHA256:q1N4c8Xh0mJk3QeYw2vT9zR7bL5pF6sA0dG8hK2jM4E', 734); L.h[W].jlog[2].t = U.at(16, 9, 36);
  jlog(L, 'chrony', 'chronyd[655]: No suitable source for synchronisation', 655); L.h[W].jlog[3].t = U.at(16, 9, 31);
  jlog(L, 'auditd', 'auditd[612]: audit dispatcher initialized with q_depth=2000 and 1 active plugins', 612); L.h[W].jlog[4].t = U.at(9, 3, 11);
  jlog(L, 'systemd-journald', 'systemd-journald[288]: Runtime Journal (/run/log/journal/4f1c2a9be3d84b6c8e0a51d27c63f9a0) is 8.0M, max 78.4M, 70.4M free.', 288); L.h[W].jlog[5].t = U.at(9, 3, 11);
  L.h[W].jlog.sort((x, y) => x.t - y.t);
  L.h[W].chronyRun.conf = chronySources(L); L.h[W].chronyRun.dir = [];
  L.suppliers = CPL.defaultSuppliers ? CPL.defaultSuppliers() : [];
  if (spec && typeof spec.setup === 'function') spec.setup(L, CPL.engine || G.ENGINE);
  L.ev = []; L.ui = { route: (spec && spec.route) || 'home' }; L.R = {};
  return L;
}
// rejoue un script de commandes (utilisé par les missions qui s'enchaînent et par solve des missions mixtes)
CPL.replay = (L, host, script) => { const S = session(L, host); String(script).split('\n').forEach(l => exec(S, l)); return S; };

CPL.engine = G.ENGINE = {
  createLab, snapshot: CPL.snapshot, restore: CPL.restore, api: CPL.api,
  session, prompt, exec, complete, help, classify, tabInfo, drawTopo, noHelpKey: true,
  legend: '<span class="cp-topo-legend">Clique sur srv-web01 ou SRV-AD01 pour ouvrir son terminal · pastille verte : contrôle clé conforme</span>',
  consoles: L => [{ id: 'grc', label: 'Aurora GRC', icon: 'shield', url: GRC + '/' + ((L.ui && L.ui.route) || 'home'), mount: (el, ctx) => CPL.mountConsole(el, ctx) }],
};
})(typeof window !== 'undefined' ? window : globalThis);

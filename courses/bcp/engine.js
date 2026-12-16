/* Uptime · Continuité d'activité — interpréteur des terminaux (bash restreint, psql, outils PostgreSQL 17,
   keepalived, dig, nsupdate, curl, ssh) et adaptateur G.ENGINE. Tout lit et modifie l'état partagé L via G.BCP. */
(function (G) {
'use strict';
const B = G.BCP;
const HOME = '/home/quentin';
const PGV = '17.7 (Debian 17.7-0+deb13u1)';

class Fail extends Error { constructor(msg, code = 1) { super(msg); this.code = code; } }
const fail = (m, c = 1) => { throw new Fail(m, c); };

/* ====================================================================== Système de fichiers par hôte */
function genFiles(L, hn, user) {
  const x = L.h[hn], H = B.HOSTS[hn], fs = {};
  const dir = (p, owner = 'root', mode = '755', group = owner) => { fs[p] = { dir: true, owner, group, mode }; };
  const file = (p, body, owner = 'root', mode = '644', group = owner, size) => { fs[p] = { body, owner, group, mode, size: size == null ? body.length : size }; };
  for (const p of ['/', '/etc', '/home', '/var', '/var/log', '/usr', '/usr/bin', '/srv', '/run', '/var/lib']) dir(p);
  dir('/tmp', 'root', '1777'); dir(HOME, 'quentin', '750');
  file('/etc/hostname', hn + '\n');
  file('/etc/os-release', 'PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nVERSION_ID="13"\nVERSION="13 (trixie)"\nVERSION_CODENAME=trixie\nID=debian\n');
  file('/etc/hosts', '127.0.0.1\tlocalhost\n' + Object.entries(B.HOSTS).map(([n, h]) => `${h.ip}\t${n}.aurora.local ${n}`).join('\n') + '\n');
  file('/etc/resolv.conf', H.site === 'secours' ? 'search aurora.local\nnameserver 10.60.0.2\n' : 'search aurora.local\nnameserver 10.20.0.2\n');
  file(HOME + '/.bash_history', '', 'quentin', '600');
  if (x.pg) {
    dir('/etc/postgresql'); dir('/etc/postgresql/17', 'postgres'); dir('/etc/postgresql/17/main', 'postgres');
    dir('/var/lib/postgresql', 'postgres'); dir('/var/lib/postgresql/17', 'postgres');
    dir('/var/log/postgresql', 'root', '1775', 'postgres'); dir('/var/run/postgresql', 'postgres', '2775');
    const pg = x.pg;
    if (pg.exists) {
      dir(B.PGDATA, pg.owner, '700');
      for (const d of ['base', 'global', 'pg_wal', 'pg_xact', 'pg_tblspc']) dir(B.PGDATA + '/' + d, pg.owner, '700');
      file(B.PGDATA + '/PG_VERSION', '17\n', pg.owner, '600');
      file(B.PGDATA + '/postgresql.auto.conf', autoConf(pg), pg.owner, '600');
      if (pg.signal) file(B.PGDATA + '/standby.signal', '', pg.owner, '600');
      if (pg.base) file(B.PGDATA + '/backup_manifest', `{ "PostgreSQL-Backup-Manifest-Version": 2,\n"System-Identifier": ${pg.sysid},\n"Files": [ … 3 214 entrées … ] }\n`, pg.owner, '600', 196418);
      if (pg.running) file(B.PGDATA + '/postmaster.pid', `${pidOf(hn)}\n${B.PGDATA}\n1765699923\n5432\n/var/run/postgresql\n*\n  5432001  3\nready   \n`, pg.owner, '600');
      if (pg.tl > 1) for (let t = 2; t <= pg.tl; t++) file(B.PGDATA + `/pg_wal/${String(t).padStart(8, '0')}.history`, pg.hist.filter(h => h.tl < t).map(h => `${h.tl}\t${B.lsn(h.end)}\tno recovery target specified`).join('\n') + '\n', pg.owner, '600');
      file(B.PGDATA + '/pg_wal/' + B.walName(pg.tl, pg.lsn), '', pg.owner, '600', 16777216);
    }
    file('/var/log/postgresql/postgresql-17-main.log', pg.log.join('\n') + (pg.log.length ? '\n' : ''), 'postgres', '640', 'adm');
    if (hn !== 'sql-rec01') file('/var/lib/postgresql/.pgpass', '10.20.10.21:5432:*:replicator:simulé-sans-secret-réel\n10.60.10.21:5432:*:replicator:simulé-sans-secret-réel\n', 'postgres', '600');
  }
  if (x.ka) {
    dir('/etc/keepalived'); dir('/etc/nginx'); dir('/etc/nginx/sites-enabled'); dir('/etc/billetterie', 'root', '750', 'billetterie');
    file('/etc/nginx/sites-enabled/billetterie', 'server {\n    listen 80;\n    listen 443 ssl;\n    server_name billetterie.aurora-sport.fr api.aurora-sport.fr;\n    ssl_certificate /etc/ssl/aurora/billetterie.pem;\n    ssl_certificate_key /etc/ssl/aurora/billetterie.key;\n    location / {\n        proxy_pass http://127.0.0.1:8000;\n        proxy_set_header Host $host;\n    }\n}\n');
    file('/etc/billetterie/app.env', 'DATABASE_URL=postgresql://bil_app@10.60.10.21:5432/billetterie?sslmode=require\nSITE=secours\nPSP_CALLBACK=https://api.aurora-sport.fr/psp/notify\n', 'root', '640', 'billetterie');
    file('/etc/systemd/system/billetterie.service', '[Unit]\nDescription=Billetterie Aurora (gunicorn)\nAfter=network-online.target\n\n[Service]\nUser=billetterie\nEnvironmentFile=/etc/billetterie/app.env\nExecStart=/opt/billetterie/venv/bin/gunicorn -w 8 -b 127.0.0.1:8000 billetterie.wsgi\n\n[Install]\nWantedBy=multi-user.target\n');
  }
  if (hn === 'adm-sec01') {
    dir('/etc/nsupdate', 'root', '750', 'ddns'); dir('/srv/restore', 'quentin');
    file('/etc/nsupdate/ddns-aurora.key', 'key "ddns-aurora" {\n\talgorithm hmac-sha256;\n\tsecret "U2ltdWxhdGlvbi1zYW5zLXNlY3JldC1yZWVsLUF1cm9yYQ==";\n};\n', 'root', '640', 'ddns');
    file(B.MANIFEST.file, 'PGDMP\u0001\u0010\u0000\u0004\b\u0008\u0001\u0001\u0001…(archive binaire au format custom de pg_dump)…\n', 'quentin', '640', 'quentin', B.MANIFEST.size);
    file('/srv/restore/billetterie-20261214.manifest', `base=billetterie\nserveur=sql-bil01\nsauvegarde=2026-12-14 02:37:12 CET\nformat=custom (pg_dump 17.7)\ntable.ventes=${B.MANIFEST.rows}\nderniere_vente=2026-12-14 02:36:58 CET\nsha256=${B.MANIFEST.sha}\n`, 'quentin', '644');
    file(HOME + '/.pgpass', '10.60.10.31:5432:*:postgres:simulé-sans-secret-réel\n10.60.10.21:5432:*:postgres:simulé-sans-secret-réel\n10.20.10.21:5432:*:postgres:simulé-sans-secret-réel\n', 'quentin', '600');
    file(HOME + '/pra-billetterie.md', PRA_MD, 'quentin', '644');
  }
  file(HOME + '/LISEZMOI', README[x.pg ? 'pg' : x.ka ? 'web' : 'adm'] || '', 'quentin', '644');
  for (const [p, f] of Object.entries(x.files)) { if (f === null) delete fs[p]; else fs[p] = Object.assign({ group: f.owner, size: (f.body || '').length }, f); }
  return fs;
}
const PRA_MD = `# PRA billetterie — extrait opérationnel (v1.0)
Primaire : sql-bil01 (siège, 10.20.10.21) — Secours : sql-bil02 (Ondalis, 10.60.10.21)
VIP de secours : 10.60.20.10 (keepalived VI_BIL, web-sec01 maître, web-sec02 de secours)
Adresses publiques : siège 203.0.113.10 — secours 198.51.100.10
DNS : primaire caché 10.60.0.53 (clé /etc/nsupdate/ddns-aurora.key), publics ns1 et ns2

1. Décision d'activation (cellule de crise)
2. Gel des ventes sur le primaire (ALTER DATABASE … ALLOW_CONNECTIONS false, fin des sessions bil_app)
3. Mesure du retard : pg_current_wal_lsn() sur le primaire, pg_last_wal_replay_lsn() sur le secours
4. Isolement de l'ancien primaire (arrêt propre, ou coupure confirmée par Ondalis)
5. Promotion : sudo -u postgres /usr/lib/postgresql/17/bin/pg_ctl promote -D /var/lib/postgresql/17/main
6. Réouverture : ALTER DATABASE billetterie ALLOW_CONNECTIONS true (la propriété est répliquée !)
7. Démarrage de billetterie.service sur le maître VRRP, contrôle /api/health via la VIP
8. Bascule DNS (billetterie, api) vers 198.51.100.10, TTL 300
9. Achat témoin, notification du PSP reçue
10. Réouverture au public, message clients (porte-parole)
`;
const README = {
  pg: 'Serveur PostgreSQL 17 (Debian 13).\nBinaires serveur : /usr/lib/postgresql/17/bin (hors du PATH).\nAdministration : sudo -u postgres psql — journal : /var/log/postgresql/postgresql-17-main.log\n',
  web: 'Frontal billetterie de secours : nginx + billetterie.service (gunicorn) + keepalived (VIP 10.60.20.10).\nConfiguration VRRP : /etc/keepalived/keepalived.conf — test : sudo keepalived -t\n',
  adm: 'Poste d\'administration du site de secours.\nOutils : dig, nsupdate, curl, psql, pg_restore, ssh vers les serveurs.\nPRA : ~/pra-billetterie.md — restaurations : /srv/restore\n',
};
function autoConf(pg) {
  let s = '# Do not edit this file manually!\n# It will be overwritten by the ALTER SYSTEM command.\n';
  for (const [k, v] of Object.entries(pg.auto)) s += `${k} = '${v}'\n`;
  if (pg.conninfo && (pg.signal || pg.role === 'standby')) s += `primary_conninfo = '${pg.conninfo.replace(/'/g, "''")}'\n`;
  if (pg.slotName) s += `primary_slot_name = '${pg.slotName}'\n`;
  return s;
}
const pidOf = hn => 1100 + (hn.charCodeAt(hn.length - 1) * 7) % 600;

function cur(S) { return S.stack[S.stack.length - 1]; }
function resolvePath(S, p) {
  const c = cur(S); const home = c.user === 'postgres' ? '/var/lib/postgresql' : c.user === 'root' ? '/root' : HOME;
  if (p === '~' || p.startsWith('~/')) p = home + p.slice(1);
  const parts = [];
  for (const seg of (p.startsWith('/') ? p : c.cwd + '/' + p).split('/')) { if (seg === '..') parts.pop(); else if (seg && seg !== '.') parts.push(seg); }
  return '/' + parts.join('/');
}
const dirOf = p => p.slice(0, p.lastIndexOf('/')) || '/';
function canRead(n, u) {
  if (u === 'root') return true;
  const m = n.mode.slice(-3); const groups = GROUPS[u] || [];
  if (n.owner === u) return +m[0] & 4; if (groups.includes(n.group)) return +m[1] & 4; return +m[2] & 4;
}
const GROUPS = { quentin: ['quentin', 'adm', 'ddns', 'sudo'], postgres: ['postgres', 'ssl-cert'] };
function canExec(d, u) { if (u === 'root') return true; const m = d.mode.slice(-3); if (d.owner === u) return +m[0] & 1; if ((GROUPS[u] || []).includes(d.group)) return +m[1] & 1; return +m[2] & 1; }
function canWrite(n, u) { if (u === 'root') return true; if (n.owner === u) return +n.mode.slice(-3)[0] & 2; return false; }
function readFile(S, p, u, cmd) {
  const fs = genFiles(S.L, host(S), u); const path = resolvePath(S, p);
  // parcours des répertoires parents (droit x)
  const segs = path.split('/').filter(Boolean); let acc = '';
  for (let i = 0; i < segs.length - 1; i++) { acc += '/' + segs[i]; const d = fs[acc]; if (d && d.dir && !canExec(d, u)) fail(`${cmd}: ${p}: Permission denied`); }
  const n = fs[path];
  if (!n) fail(`${cmd}: ${p}: No such file or directory`);
  if (n.dir) fail(`${cmd}: ${p}: Is a directory`);
  if (!canRead(n, u)) fail(`${cmd}: ${p}: Permission denied`);
  return n.body;
}
function writeFile(S, p, body, u, append, cmd = 'bash') {
  const L = S.L, hn = host(S), x = L.h[hn];
  const path = resolvePath(S, p);
  if (path === '/dev/null') return;
  const fs = genFiles(L, hn, u); const n = fs[path], parent = fs[dirOf(path)];
  if (!parent || !parent.dir) fail(`${cmd}: ${p}: No such file or directory`);
  if (n && n.dir) fail(`${cmd}: ${p}: Is a directory`);
  if (n ? !canWrite(n, u) : !(u === 'root' || parent.owner === u || parent.mode === '1777')) fail(`${cmd}: ${p}: Permission denied`);
  if (path.startsWith(B.PGDATA + '/') && x.pg) {
    if (path === B.PGDATA + '/standby.signal') { x.pg.signal = true; return; }
    if (path === B.PGDATA + '/postgresql.auto.conf') { applyAuto(x.pg, (append && n ? n.body : '') + body); return; }
  }
  const nb = (append && n ? n.body : '') + body;
  if (nb.length > 65536) fail(`${cmd}: ${p}: File too large`);
  x.files[path] = { body: nb, owner: n ? n.owner : u, mode: n ? n.mode : '644', group: n ? n.group : u };
}
function applyAuto(pg, text) {
  const auto = {};
  for (const line of String(text).split('\n')) {
    const m = /^\s*([a-z_]+)\s*=\s*'((?:[^']|'')*)'/.exec(line); if (!m) continue;
    const v = m[2].replace(/''/g, "'");
    if (m[1] === 'primary_conninfo') pg.conninfo = v; else if (m[1] === 'primary_slot_name') pg.slotName = v; else auto[m[1]] = v;
  }
  pg.auto = auto;
}
const host = S => cur(S).host;

/* ====================================================================== Lexer et pipeline */
function lex(line, vars) {
  const out = []; let w = '', active = false, q = '';
  const push = () => { if (active) out.push({ w }); w = ''; active = false; };
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q === "'") { if (c === "'") q = ''; else w += c; continue; }
    if (q === '"') {
      if (c === '"') { q = ''; continue; }
      if (c === '\\' && '$"\\`'.includes(line[i + 1])) { w += line[++i]; continue; }
      if (c === '$') { const r = expandVar(line, i, vars); w += r.v; i = r.i; continue; }
      w += c; continue;
    }
    if (c === '\\') { if (i + 1 < line.length) { w += line[++i]; active = true; } continue; }
    if (c === "'" || c === '"') { q = c; active = true; continue; }
    if (c === '#' && !active) break;
    if (c === ' ' || c === '\t') { push(); continue; }
    if (c === '$') { const r = expandVar(line, i, vars); w += r.v; i = r.i; active = true; continue; }
    if (c === '|' || c === '&' || c === ';' || c === '>' || c === '<') {
      push();
      const two = line.slice(i, i + 2), four = line.slice(i, i + 4);
      if (two === '||' || two === '&&' || two === '>>' || two === '<<') { out.push({ op: two }); i++; continue; }
      if (c === '&' && line[i + 1] === '>') { out.push({ op: '&>' }); i++; continue; }
      if (c === '&') fail('bash: background jobs are not supported in this lab', 2);
      out.push({ op: c }); continue;
    }
    if (c === '2' && !active && line[i + 1] === '>') {
      if (line.slice(i, i + 4) === '2>&1') { push(); out.push({ op: '2>&1' }); i += 3; continue; }
      push(); out.push({ op: '2>' }); i++; continue;
    }
    w += c; active = true;
  }
  if (q) fail('bash: unexpected EOF while looking for matching `' + q + "'", 2);
  push();
  return out;
}
function expandVar(line, i, vars) {
  if (line[i + 1] === '{') { const j = line.indexOf('}', i); const k = line.slice(i + 2, j); return { v: vars[k] ?? '', i: j }; }
  if (line[i + 1] === '?') return { v: String(vars['?'] ?? 0), i: i + 1 };
  const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(line.slice(i + 1));
  if (!m) return { v: '$', i };
  return { v: vars[m[0]] ?? '', i: i + m[0].length };
}

function execute(S, line) {
  try {
    line = String(line);
    if (S.pending) return heredocLine(S, line);
    if (S.psql) return psqlLine(S, line);
    if (S.nsup) return nsupLine(S, line);
    if (!line.trim()) return { out: '' };
    S.history.push(line);
    const toks = lex(line, Object.assign({}, S.vars, { '?': S.status }));
    const hi = toks.findIndex(t => t.op === '<<');
    if (hi >= 0) {
      const endTok = toks[hi + 1]; if (!endTok || endTok.op) fail('bash: syntax error near unexpected token `newline\'', 2);
      toks.splice(hi, 2);
      S.pending = { end: endTok.w, toks, body: '' };
      return { ask: '> ' };
    }
    return finish(S, run(S, toks, ''));
  } catch (e) {
    if (!(e instanceof Fail)) { S.status = 2; return { out: 'bash: erreur interne du simulateur : ' + e.message }; }
    S.status = e.code; return { out: e.message };
  }
}
function finish(S, out) {
  const r = { out };
  if (S.clear) { r.clear = true; S.clear = false; }
  if (S.psql) r.ask = undefined;
  return r;
}
function heredocLine(S, line) {
  const p = S.pending;
  if (line.trim() !== p.end) { p.body += line + '\n'; if (p.body.length > 65536) { S.pending = null; fail('bash: here-document too large'); } return { ask: '> ' }; }
  S.pending = null;
  return finish(S, run(S, p.toks, p.body));
}

function run(S, toks, stdin) {
  const outs = []; let gate = ';', pipe = [], part = [];
  const flush = () => {
    if (!part.length) fail('bash: syntax error near unexpected token', 2);
    pipe.push(part); part = [];
    if ((gate === '&&' && S.status !== 0) || (gate === '||' && S.status === 0)) { pipe = []; return; }
    let input = stdin;
    for (const chunk of pipe) {
      const args = []; let dest = null, append = false, merge = false, errDest = null;
      for (let i = 0; i < chunk.length; i++) {
        const t = chunk[i];
        if (!t.op) { args.push(t.w); continue; }
        if (t.op === '2>&1') { merge = true; continue; }
        const target = chunk[++i]; if (!target || target.op) fail('bash: syntax error near unexpected token `newline\'', 2);
        if (t.op === '<') input = readFile(S, target.w, cur(S).user, 'bash');
        else if (t.op === '2>') errDest = target.w;
        else if (t.op === '&>') { dest = target.w; merge = true; }
        else { dest = target.w; append = t.op === '>>'; }
      }
      S.status = 0;
      let out = '';
      try { out = command(S, args, input) || ''; }
      catch (e) {
        if (!(e instanceof Fail)) throw e;
        S.status = e.code;
        if (merge) out = e.message; else if (errDest) { if (errDest !== '/dev/null') writeFile(S, errDest, e.message + '\n', cur(S).user, false); } else outs.push(e.message);
      }
      input = out && !out.endsWith('\n') ? out + '\n' : out;
      if (dest) { writeFile(S, dest, input, cur(S).user, append); input = ''; }
    }
    if (input) outs.push(input.replace(/\n$/, ''));
    pipe = [];
  };
  for (const t of toks) {
    if (t.op === '|') { if (!part.length) fail('bash: syntax error near unexpected token `|\'', 2); pipe.push(part); part = []; }
    else if (t.op === ';' || t.op === '&&' || t.op === '||') { if (part.length || pipe.length) flush(); gate = t.op; }
    else part.push(t);
  }
  if (part.length || pipe.length) flush();
  return outs.filter(o => o !== '').join('\n');
}

/* ====================================================================== Dispatch */
const SERVER_BIN = { pg_ctl: 1, pg_controldata: 1, pg_rewind: 1, postgres: 1, initdb: 1, pg_resetwal: 1 };
const NO_EDITOR = ['vi', 'vim', 'nano', 'emacs', 'less', 'more', 'view', 'mcedit'];
function command(S, args, stdin, asUser) {
  if (!args.length) return '';
  const L = S.L, c = cur(S), u = asUser || c.user;
  // affectation VAR=valeur
  if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(args[0]) && args.length === 1) { const i = args[0].indexOf('='); S.vars[args[0].slice(0, i)] = args[0].slice(i + 1); return ''; }
  let name = args[0];
  const full = name.startsWith(B.PGBIN + '/') ? name.slice(B.PGBIN.length + 1) : null;
  if (full) { if (!SERVER_BIN[full]) fail(`bash: ${name}: No such file or directory`, 127); name = full; }
  else if (SERVER_BIN[name]) fail(`${asUser ? 'sudo' : '-bash'}: ${name}: command not found`, 127);
  if (NO_EDITOR.includes(name)) fail(`${name} : éditeur interactif non disponible dans ce laboratoire. Utilise sed -i, tee ou une redirection (> / >>).`, 127);
  const fn = CMDS[name];
  if (!fn) fail(`${asUser ? 'sudo' : '-bash'}: ${name}: command not found`, 127);
  S.cost = 1;
  const before = L.t;
  const out = fn(S, args.slice(1), stdin, u, name);
  if (L.t === before) B.advance(L, S.cost);
  return out;
}

/* ---------------------------------------------------------------------- utilitaires d'options */
function opts(args, spec) {
  // spec : { flags: 'abc', withArg: 'deh', long: {name: true/false} }
  const o = { _: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--') { o._.push(...args.slice(i + 1)); break; }
    if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split(/=(.*)/s);
      if (spec.long && k in spec.long) { if (spec.long[k]) o[k] = v !== undefined ? v : args[++i]; else o[k] = true; }
      else o['?'] = a;
      continue;
    }
    if (a.startsWith('-') && a.length > 1 && !/^-\d/.test(a)) {
      for (let j = 1; j < a.length; j++) {
        const f = a[j];
        if ((spec.withArg || '').includes(f)) { o[f] = a.slice(j + 1) || args[++i]; break; }
        if ((spec.flags || '').includes(f)) o[f] = true; else o['?'] = '-' + f;
      }
      continue;
    }
    o._.push(a);
  }
  return o;
}
const reachable = (L, from, to) => {
  const a = L.h[from], b = L.h[to]; if (!a || !b || !b.up) return false;
  return true;
};
const sudoers = u => u === 'quentin' || u === 'root';

/* ====================================================================== Commandes */
const CMDS = {};
const MAN = {};
function def(names, man, fn) { for (const n of names.split(' ')) { CMDS[n] = fn; MAN[n] = man; } }

def('help', 'help — liste des commandes du laboratoire', () => 'Commandes disponibles :\n' + Object.keys(CMDS).sort().join('  ') + '\nBinaires serveur PostgreSQL : ' + Object.keys(SERVER_BIN).filter(k => ['pg_ctl', 'pg_controldata', 'pg_rewind'].includes(k)).map(k => B.PGBIN + '/' + k).join('  ') + '\nDétail : man COMMANDE');
def('man', 'man COMMANDE — synopsis', (S, a) => { if (!a[0]) fail('What manual page do you want?'); const k = a[0].replace(B.PGBIN + '/', ''); const m = MAN[k] || SYNOPSIS[k]; if (!m) fail(`No manual entry for ${a[0]}`, 16); return m; });
def('clear', 'clear', S => { S.clear = true; return ''; });
def('history', 'history [N]', (S, a) => S.history.slice(-(+a[0] || 50)).map((l, i, arr) => String(S.history.length - arr.length + i + 1).padStart(5) + '  ' + l).join('\n'));
def('pwd', 'pwd', S => cur(S).cwd);
def('cd', 'cd [DIR]', (S, a, i, u) => {
  const p = resolvePath(S, a[0] || '~'); const fs = genFiles(S.L, host(S), u); const n = fs[p];
  if (!n) fail(`-bash: cd: ${a[0]}: No such file or directory`);
  if (!n.dir) fail(`-bash: cd: ${a[0]}: Not a directory`);
  if (!canExec(n, u)) fail(`-bash: cd: ${a[0]}: Permission denied`);
  cur(S).cwd = p; return '';
});
def('echo', 'echo [-n] [-e] TEXTE…', (S, a) => { let n = false, e = false; while (a[0] === '-n' || a[0] === '-e') { if (a[0] === '-n') n = true; else e = true; a = a.slice(1); } let s = a.join(' '); if (e) s = s.replace(/\\n/g, '\n').replace(/\\t/g, '\t'); return s + (n ? '' : ''); });
def('printf', 'printf FORMAT [ARG…]', (S, a) => { let i = 1; return (a[0] || '').replace(/%s/g, () => a[i++] ?? '').replace(/\\n/g, '\n').replace(/\\t/g, '\t'); });
def('true', 'true', () => '');
def('false', 'false', () => fail('', 1));
def('whoami', 'whoami', (S, a, i, u) => u);
def('id', 'id [USER]', (S, a, i, u) => { const w = a[0] || u; const t = { quentin: 'uid=1000(quentin) gid=1000(quentin) groups=1000(quentin),4(adm),27(sudo),997(ddns)', root: 'uid=0(root) gid=0(root) groups=0(root)', postgres: 'uid=104(postgres) gid=110(postgres) groups=110(postgres),108(ssl-cert)' }[w]; if (!t) fail(`id: '${w}': no such user`); return t; });
def('hostname', 'hostname [-I|-f]', (S, a) => a[0] === '-I' ? S.L.h[host(S)].addrs.map(x => x.split('/')[0]).join(' ') + ' ' : a[0] === '-f' ? host(S) + '.aurora.local' : host(S));
def('date', 'date [+FORMAT]', (S, a) => {
  const L = S.L; if (!a[0]) return B.dateC(L);
  if (a[0] === '-u') { const d = new Date(L.epoch + L.t * 1000); return B.dateC(L).replace(/\d\d:\d\d:\d\d CET/, `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}:${String(d.getUTCSeconds()).padStart(2, '0')} UTC`); }
  if (a[0].startsWith('+')) { const d = B.local(L); const p = n => String(n).padStart(2, '0'); return a[0].slice(1).replace(/%T/g, `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`).replace(/%H/g, p(d.getUTCHours())).replace(/%M/g, p(d.getUTCMinutes())).replace(/%S/g, p(d.getUTCSeconds())).replace(/%F/g, B.stamp(L).slice(0, 10)).replace(/%s/g, String(Math.floor((L.epoch + L.t * 1000) / 1000))); }
  if (a[0] === '--iso-8601=seconds' || a[0] === '-Iseconds') return B.stamp(L).replace(' ', 'T') + '+01:00';
  fail(`date: invalid date '${a[0]}'`);
});
def('uptime', 'uptime', S => ` ${B.hhmmss(S.L)} up 41 days,  3:12,  1 user,  load average: 0.21, 0.18, 0.12`);
def('sleep', 'sleep SECONDES — l’horloge du laboratoire avance réellement', (S, a) => {
  const m = /^(\d+)(s|m)?$/.exec(a[0] || ''); if (!m) fail(`sleep: invalid time interval '${a[0] || ''}'\nTry 'sleep --help' for more information.`);
  const sec = +m[1] * (m[2] === 'm' ? 60 : 1); if (sec > 3600) fail('sleep : le laboratoire limite une attente à 3600 s.');
  B.advance(S.L, sec); return '';
});
def('export', 'export NOM=VALEUR', (S, a) => { for (const x of a) { const i = x.indexOf('='); if (i > 0) S.vars[x.slice(0, i)] = x.slice(i + 1); } return ''; });
def('env', 'env', S => Object.entries(S.vars).map(([k, v]) => k + '=' + v).join('\n'));
def('which', 'which COMMANDE', (S, a) => { const n = a[0]; if (CMDS[n]) return (['sudo', 'ssh', 'dig', 'curl', 'psql', 'pg_basebackup', 'pg_restore', 'pg_isready', 'pg_lsclusters', 'pg_ctlcluster', 'createdb', 'nsupdate', 'keepalived'].includes(n) ? (n === 'keepalived' ? '/usr/sbin/' : '/usr/bin/') : '/usr/bin/') + n; fail('', 1); });
def('exit logout', 'exit — quitte le shell courant (retour de ssh ou de sudo -i)', S => {
  if (S.stack.length > 1) { const c = S.stack.pop(); return c.ssh ? `logout\nConnection to ${c.host} closed.` : 'logout'; }
  return 'logout (le terminal du laboratoire reste ouvert)';
});
def('sudo', 'sudo [-u USER] [-i] COMMANDE…', (S, a, stdin, u) => {
  if (!sudoers(u)) fail(`${u} is not in the sudoers file.`);
  let target = 'root', login = false, i = 0;
  for (; i < a.length; i++) {
    if (a[i] === '-u') { target = a[++i]; continue; }
    if (a[i] === '-i') { login = true; continue; }
    if (a[i] === '-iu' || a[i] === '-ui') { login = true; target = a[++i]; continue; }
    if (a[i] === '-E' || a[i] === '-H' || a[i] === '-n') continue;
    if (/^-u\w+/.test(a[i])) { target = a[i].slice(2); continue; }
    break;
  }
  if (!['root', 'postgres', 'quentin'].includes(target)) fail(`sudo: unknown user ${target}\nsudo: error initializing audit plugin sudoers_audit`);
  if (target === 'postgres' && !S.L.h[host(S)].pg) fail('sudo: unknown user postgres\nsudo: error initializing audit plugin sudoers_audit');
  const rest = a.slice(i);
  if (!rest.length) {
    if (!login) fail('usage: sudo -h | -K | -k | -V\nusage: sudo -v [-ABkNnS] [-g group] [-h host] [-p prompt] [-u user]\nusage: sudo [-ABbEHkNnPS] [-C num] [-D directory] [-g group] [-h host] [-p prompt] [-R directory] [-T timeout] [-u user] [VAR=value] [-i | -s] [<command>]');
    S.stack.push({ host: host(S), user: target, cwd: target === 'postgres' ? '/var/lib/postgresql' : '/root', sudo: true }); return '';
  }
  return command(S, rest, stdin, target);
});
def('su', 'su - USER', (S, a, stdin, u) => {
  const t = a.filter(x => x !== '-' && x !== '-l')[0] || 'root';
  if (u !== 'root') fail('su: Authentication failure');
  if (!['postgres', 'quentin', 'root'].includes(t)) fail(`su: user ${t} does not exist or the user entry does not contain all the required fields`);
  S.stack.push({ host: host(S), user: t, cwd: t === 'postgres' ? '/var/lib/postgresql' : '/root', sudo: true }); return '';
});
def('ssh', 'ssh [USER@]HÔTE [COMMANDE] — rebond vers un autre serveur du laboratoire', (S, a, stdin, u) => {
  const o = opts(a, { flags: 'tTqv', withArg: 'lpio' }); const tgt = o._[0]; if (!tgt) fail('usage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] [-B bind_interface] [-b bind_address] destination [command [argument ...]]', 255);
  const [usr, hostn0] = tgt.includes('@') ? tgt.split('@') : [u === 'root' ? 'root' : 'quentin', tgt];
  const hostn = hostn0.replace(/\.aurora\.local$/, '');
  const hn = B.HOSTS[hostn] ? hostn : B.byIp(hostn);
  if (!hn || hn === 'web01') fail(`ssh: Could not resolve hostname ${hostn0}: Name or service not known`, 255);
  if (!S.L.h[hn].up) { S.cost = 3; fail(`ssh: connect to host ${hostn0} port 22: No route to host`, 255); }
  if (usr !== 'quentin') fail(`${usr}@${hostn0}: Permission denied (publickey).`, 255);
  if (hn === host(S)) fail('ssh : tu es déjà sur ' + hn + '.');
  const rest = o._.slice(1);
  if (rest.length) {
    S.stack.push({ host: hn, user: 'quentin', cwd: HOME, ssh: true });
    try { const toks = lex(rest.join(' '), S.vars); return run(S, toks, stdin); } finally { S.stack.pop(); }
  }
  S.stack.push({ host: hn, user: 'quentin', cwd: HOME, ssh: true });
  const H = B.HOSTS[hn];
  return `Linux ${hn} 6.12.57+deb13-amd64 #1 SMP PREEMPT_DYNAMIC Debian 6.12.57-1 (2025-11-05) x86_64\n\n${H.label} — ${B.SITES[H.site]}\nLast login: ${B.dateC(S.L, -86400 * 2)} from ${B.HOSTS[S.stack[S.stack.length - 2].host].ip}`;
});

/* ---------------------------------------------------------------------- fichiers */
def('ls', 'ls [-lah] [CHEMIN…]', (S, a, i, u) => {
  const o = opts(a, { flags: 'lahdtr1' }); const paths = o._.length ? o._ : ['.'];
  const fs = genFiles(S.L, host(S), u); const outs = [];
  for (const p0 of paths) {
    const p = resolvePath(S, p0); const n = fs[p];
    if (!n) { outs.push(`ls: cannot access '${p0}': No such file or directory`); S.status = 2; continue; }
    let entries;
    if (n.dir && !o.d) {
      if (!canRead(n, u)) { outs.push(`ls: cannot open directory '${p0}': Permission denied`); S.status = 2; continue; }
      entries = Object.keys(fs).filter(k => k !== p && dirOf(k) === p).map(k => [k.split('/').pop(), fs[k]]);
      if (!o.a) entries = entries.filter(([k]) => !k.startsWith('.'));
      entries.sort((x, y) => x[0].localeCompare(y[0]));
      if (paths.length > 1) outs.push(p0 + ':');
    } else entries = [[p0, n]];
    if (o.l) {
      const sizeOf = f => f.dir ? 4096 : f.size;
      if (n.dir && !o.d) outs.push('total ' + entries.reduce((s, [, f]) => s + Math.ceil(sizeOf(f) / 4096) * 4, 0));
      for (const [k, f] of entries) outs.push(`${perm(f)} 1 ${f.owner.padEnd(8)} ${f.group.padEnd(8)} ${(o.h ? human(sizeOf(f)) : String(sizeOf(f))).padStart(o.h ? 5 : 10)} Dec 14 06:12 ${k}`);
    } else outs.push(entries.map(([k]) => k).join('  '));
  }
  return outs.filter(x => x !== '').join('\n');
});
const perm = f => (f.dir ? 'd' : '-') + f.mode.slice(-3).split('').map(v => ((+v) & 4 ? 'r' : '-') + ((+v) & 2 ? 'w' : '-') + ((+v) & 1 ? 'x' : '-')).join('') + (f.mode === '1777' ? '' : '');
const human = n => n >= 1073741824 ? (n / 1073741824).toFixed(1) + 'G' : n >= 1048576 ? Math.round(n / 1048576) + 'M' : n >= 1024 ? Math.round(n / 1024) + 'K' : String(n);
def('cat', 'cat [-n] FICHIER…', (S, a, stdin, u) => {
  const o = opts(a, { flags: 'nA' }); let body = o._.length ? o._.map(p => readFile(S, p, u, 'cat')).join('') : stdin;
  if (o.n) body = body.replace(/\n$/, '').split('\n').map((l, i) => String(i + 1).padStart(6) + '\t' + l).join('\n');
  const L = S.L;
  for (const p of o._) {
    const rp = resolvePath(S, p);
    if (rp === '/etc/keepalived/keepalived.conf') B.log(L, 'catka', { host: host(S) });
    if (rp.endsWith('.manifest')) B.log(L, 'manifest', { host: host(S) });
    if (rp.endsWith('postgresql.auto.conf')) B.log(L, 'autoconf', { host: host(S) });
  }
  return body.replace(/\n$/, '');
});
function headTail(S, a, stdin, u, which) {
  let n = 10; const files = [];
  for (let i = 0; i < a.length; i++) { if (a[i] === '-n') n = +a[++i]; else if (/^-n\d+$/.test(a[i])) n = +a[i].slice(2); else if (/^-\d+$/.test(a[i])) n = +a[i].slice(1); else if (a[i] === '-f' || a[i] === '-F') continue; else files.push(a[i]); }
  if (!Number.isInteger(n) || n < 0) fail(`${which}: invalid number of lines`);
  const body = files.length ? readFile(S, files[0], u, which) : stdin;
  const lines = body.replace(/\n$/, '').split('\n');
  return (which === 'head' ? lines.slice(0, n) : lines.slice(Math.max(0, lines.length - n))).join('\n');
}
def('head', 'head [-n N] [FICHIER]', (S, a, i, u) => headTail(S, a, i, u, 'head'));
def('tail', 'tail [-n N] [FICHIER]', (S, a, i, u) => headTail(S, a, i, u, 'tail'));
def('grep', 'grep [-ivncEFw] MOTIF [FICHIER…]', (S, a, stdin, u) => {
  const o = opts(a, { flags: 'ivncEFwqrhH', withArg: 'e' }); const pat = o.e || o._.shift(); if (pat == null) fail('Usage: grep [OPTION]... PATTERNS [FILE]...\nTry \'grep --help\' for more information.', 2);
  let re; try { re = new RegExp(o.F ? pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : (o.E ? pat : pat.replace(/\\\|/g, '|').replace(/\\\(/g, '(').replace(/\\\)/g, ')')), o.i ? 'i' : ''); } catch (e) { fail(`grep: Unmatched ( or \\(`, 2); }
  if (o.w) re = new RegExp('\\b(?:' + re.source + ')\\b', re.flags);
  const srcs = o._.length ? o._.map(p => [p, readFile(S, p, u, 'grep')]) : [['', stdin]];
  const out = []; let count = 0;
  for (const [p, body] of srcs) {
    let c = 0;
    body.replace(/\n$/, '').split('\n').forEach((l, i) => { if (re.test(l) !== !!o.v) { c++; if (!o.c) out.push((srcs.length > 1 ? p + ':' : '') + (o.n ? (i + 1) + ':' : '') + l); } });
    if (o.c) out.push((srcs.length > 1 ? p + ':' : '') + c); count += c;
  }
  if (!count && !o.c) fail('', 1);
  return o.q ? '' : out.join('\n');
});
def('wc', 'wc [-l] [FICHIER]', (S, a, stdin, u) => { const o = opts(a, { flags: 'lwc' }); const body = o._.length ? readFile(S, o._[0], u, 'wc') : stdin; const l = (body.match(/\n/g) || []).length; if (o.l) return l + (o._[0] ? ' ' + o._[0] : ''); return `${l} ${body.split(/\s+/).filter(Boolean).length} ${body.length}` + (o._[0] ? ' ' + o._[0] : ''); });
def('sort', 'sort [-r]', (S, a, stdin) => { const l = stdin.replace(/\n$/, '').split('\n').sort(); return (a.includes('-r') ? l.reverse() : l).join('\n'); });
def('tee', 'tee [-a] FICHIER', (S, a, stdin, u) => { const o = opts(a, { flags: 'a' }); for (const f of o._) writeFile(S, f, stdin, u, !!o.a, 'tee'); afterWrite(S, o._); return stdin.replace(/\n$/, ''); });
def('touch', 'touch FICHIER', (S, a, i, u) => { for (const f of a) { const fs = genFiles(S.L, host(S), u); if (!fs[resolvePath(S, f)]) writeFile(S, f, '', u, false, 'touch'); } afterWrite(S, a); return ''; });
def('mkdir', 'mkdir [-p] DOSSIER', (S, a, i, u) => { const o = opts(a, { flags: 'pv' }); for (const d of o._) { const p = resolvePath(S, d); const fs = genFiles(S.L, host(S), u); if (fs[p]) { if (!o.p) fail(`mkdir: cannot create directory '${d}': File exists`); continue; } const par = fs[dirOf(p)]; if (!par) fail(`mkdir: cannot create directory '${d}': No such file or directory`); if (u !== 'root' && par.owner !== u && par.mode !== '1777') fail(`mkdir: cannot create directory '${d}': Permission denied`); S.L.h[host(S)].files[p] = { dir: true, owner: u, mode: '755' }; } return ''; });
def('rm', 'rm [-rf] CHEMIN…', (S, a, i, u) => {
  const o = opts(a, { flags: 'rfRvi' }); const L = S.L, x = L.h[host(S)];
  for (const f of o._) {
    const p = resolvePath(S, f); const fs = genFiles(L, host(S), u); const n = fs[p];
    if (!n) { if (o.f) continue; fail(`rm: cannot remove '${f}': No such file or directory`); }
    if (n.dir && !o.r && !o.R) fail(`rm: cannot remove '${f}': Is a directory`);
    const parent = fs[dirOf(p)];
    if (u !== 'root' && parent.owner !== u && n.owner !== u) fail(`rm: cannot remove '${f}': Permission denied`);
    if (x.pg && (p === B.PGDATA || p === '/var/lib/postgresql/17')) {
      if (x.pg.running) { B.pgLog(L, host(S), 'PANIC:  could not open file "global/pg_control": No such file or directory'); x.pg.running = false; x.svc[B.UNIT].active = false; }
      Object.assign(x.pg, { exists: false, signal: false, slotName: '', conninfo: '', base: '', auto: {}, streaming: false });
      B.log(L, 'rmdata', { host: host(S) }); continue;
    }
    if (x.pg && p === B.PGDATA + '/standby.signal') { x.pg.signal = false; continue; }
    if (x.pg && p.startsWith(B.PGDATA)) fail(`rm : le laboratoire ne supprime pas de fichier isolé dans ${B.PGDATA} (risque de corruption) : supprime le répertoire entier ou utilise les outils PostgreSQL.`);
    for (const k of Object.keys(fs)) if (k === p || k.startsWith(p + '/')) x.files[k] = null;
  }
  return '';
});
def('cp', 'cp SOURCE DEST', (S, a, i, u) => { const o = opts(a, { flags: 'pav' }); if (o._.length !== 2) fail('cp: missing destination file operand'); writeFile(S, o._[1], readFile(S, o._[0], u, 'cp'), u, false, 'cp'); afterWrite(S, [o._[1]]); return ''; });
def('chown', 'chown [-R] USER[:GROUPE] CHEMIN', (S, a, i, u) => {
  const o = opts(a, { flags: 'Rv' }); const [who, ...paths] = o._; if (!who || !paths.length) fail('chown: missing operand');
  if (u !== 'root') fail(`chown: changing ownership of '${paths[0]}': Operation not permitted`);
  const [ow, gr] = who.split(':'); if (!['root', 'postgres', 'quentin'].includes(ow)) fail(`chown: invalid user: '${who}'`);
  const x = S.L.h[host(S)];
  for (const p0 of paths) { const p = resolvePath(S, p0); if (x.pg && (p === B.PGDATA || p.startsWith(B.PGDATA + '/'))) { if (o.R || p !== B.PGDATA) x.pg.owner = ow; else x.pg.owner = x.pg.owner; continue; } const fs = genFiles(S.L, host(S), u); if (!fs[p]) fail(`chown: cannot access '${p0}': No such file or directory`); x.files[p] = Object.assign({}, fs[p], { owner: ow, group: gr || fs[p].group }); }
  return '';
});
def('chmod', 'chmod MODE CHEMIN', (S, a, i, u) => { const [m, p0] = a; const p = resolvePath(S, p0 || ''); const fs = genFiles(S.L, host(S), u); if (!fs[p]) fail(`chmod: cannot access '${p0}': No such file or directory`); if (u !== 'root' && fs[p].owner !== u) fail(`chmod: changing permissions of '${p0}': Operation not permitted`); if (!/^[0-7]{3,4}$/.test(m)) fail(`chmod: invalid mode: '${m}'`); S.L.h[host(S)].files[p] = Object.assign({}, fs[p], { mode: m }); return ''; });
def('sed', 'sed [-n] [-i] SCRIPT [FICHIER…] — s/A/B/[g], /MOTIF/d, $a TEXTE, /MOTIF/a TEXTE', (S, a, stdin, u) => {
  const o = opts(a, { flags: 'niE', withArg: 'e' }); const script = o.e || o._.shift(); if (!script) fail('Usage: sed [OPTION]... {script-only-if-no-other-script} [input-file]...', 1);
  const apply = body => {
    const lines = body.replace(/\n$/, '').split('\n'); const out = [];
    let m;
    const cmds = script.split(/;\s*(?=[s/$\d])/);
    let cur = lines;
    for (const cmd of cmds) {
      const next = [];
      if ((m = /^(?:\/((?:\\\/|[^/])*)\/)?s(.)((?:\\.|(?!\2).)*)\2((?:\\.|(?!\2).)*)\2([gI]*)$/.exec(cmd))) {
        const addr = m[1] ? new RegExp(m[1]) : null; let re;
        try { re = new RegExp(m[3].replace(/\\([(){}+?|])/g, '$1'), m[5].includes('g') ? 'g' : ''); } catch (e) { fail(`sed: -e expression #1, char ${cmd.length}: Invalid regular expression`); }
        const rep = m[4].replace(/\\(\d)/g, '$$$1').replace(/&/g, '$&');
        for (const l of cur) next.push(!addr || addr.test(l) ? l.replace(re, rep) : l);
      } else if ((m = /^\/((?:\\\/|[^/])*)\/d$/.exec(cmd))) { const re = new RegExp(m[1]); for (const l of cur) if (!re.test(l)) next.push(l); }
      else if ((m = /^(\d+)d$/.exec(cmd))) { cur.forEach((l, i) => { if (i + 1 !== +m[1]) next.push(l); }); }
      else if ((m = /^\$a\s?\\?(.*)$/.exec(cmd))) { next.push(...cur, m[1]); }
      else if ((m = /^\/((?:\\\/|[^/])*)\/([ai])\s?\\?(.*)$/.exec(cmd))) { const re = new RegExp(m[1]); for (const l of cur) { if (m[2] === 'i' && re.test(l)) next.push(m[3]); next.push(l); if (m[2] === 'a' && re.test(l)) next.push(m[3]); } }
      else if ((m = /^\/((?:\\\/|[^/])*)\/p$/.exec(cmd)) && o.n) { const re = new RegExp(m[1]); for (const l of cur) if (re.test(l)) next.push(l); }
      else if ((m = /^(\d+),(\d+)p$/.exec(cmd)) && o.n) { cur.forEach((l, i) => { if (i + 1 >= +m[1] && i + 1 <= +m[2]) next.push(l); }); }
      else fail(`sed: -e expression #1, char ${cmd.length}: unknown command: \`${cmd.replace(/^\/[^/]*\//, '')[0] || ''}'`);
      cur = next;
    }
    out.push(...cur);
    return out.join('\n') + '\n';
  };
  if (o.i) {
    for (const f of o._) {
      const body = readFile(S, f, u, 'sed'); const p = resolvePath(S, f);
      const fs = genFiles(S.L, host(S), u);
      if (u !== 'root' && fs[p].owner !== u) fail(`sed: couldn't open temporary file ${dirOf(p)}/sed${'Xq3Lp9'}: Permission denied`, 4);
      writeFile(S, f, apply(body), u, false, 'sed');
    }
    afterWrite(S, o._); return '';
  }
  return apply(o._.length ? o._.map(f => readFile(S, f, u, 'sed')).join('') : stdin).replace(/\n$/, '');
});
function afterWrite(S, paths) {
  const L = S.L, hn = host(S);
  for (const p0 of paths) { const p = resolvePath(S, p0); if (p === '/etc/keepalived/keepalived.conf') B.log(L, 'kaedit', { host: hn }); if (p === '/etc/postgresql/17/main/pg_hba.conf') B.log(L, 'hbaedit', { host: hn }); }
}
def('df', 'df [-h] [CHEMIN]', (S, a) => {
  const x = S.L.h[host(S)]; const rows = [['Filesystem', 'Size', 'Used', 'Avail', 'Use%', 'Mounted on'], ['/dev/sda1', '30G', '6.1G', '22G', '22%', '/']];
  if (x.pg) { const used = x.pg.exists ? 41 + Math.round(Object.values(x.pg.slots).reduce((s, sl) => s + Math.max(0, x.pg.lsn - sl.restart), 0) / 1073741824) : 0; rows.push(['/dev/sdb1', '200G', used + 'G', (196 - used) + 'G', Math.round(used / 2) + '%', '/var/lib/postgresql']); }
  if (host(S) === 'adm-sec01') rows.push(['/dev/sdb1', '100G', '3.0G', '92G', '4%', '/srv']);
  const sel = a.filter(x => !x.startsWith('-'))[0];
  const list = sel ? [rows[0], rows.slice(1).filter(r => resolvePath(S, sel).startsWith(r[5])).pop()] : rows;
  return list.filter(Boolean).map(r => r[0].padEnd(15) + r[1].padStart(5) + r[2].padStart(6) + r[3].padStart(6) + r[4].padStart(5) + ' ' + r[5]).join('\n');
});
def('du', 'du -sh CHEMIN', (S, a, i, u) => { const p = a.filter(x => !x.startsWith('-'))[0] || '.'; const rp = resolvePath(S, p); const x = S.L.h[host(S)]; if (x.pg && rp.startsWith('/var/lib/postgresql')) { if (u !== 'root' && u !== 'postgres') fail(`du: cannot read directory '${p}': Permission denied`); return (x.pg.exists ? '40G' : '4.0K') + '\t' + p; } return '12K\t' + p; });
def('ps', 'ps aux', (S) => {
  const x = S.L.h[host(S)]; const rows = ['USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND', 'root           1  0.0  0.1  22412 13044 ?        Ss   Nov03   0:21 /sbin/init'];
  if (x.pg?.running) { const p = pidOf(host(S)); rows.push(`postgres    ${p}  0.4 26.1 4417236 1069120 ?     Ss   06:12   2:11 /usr/lib/postgresql/17/bin/postgres -D ${B.PGDATA} -c config_file=/etc/postgresql/17/main/postgresql.conf`); rows.push(`postgres    ${p + 4}  0.0  0.3 4417372 13110 ?      Ss   06:12   0:00 postgres: 17/main: checkpointer`); if (x.pg.role === 'standby') rows.push(`postgres    ${p + 7}  0.0  0.2 4417372  9812 ?      Ss   06:12   0:01 postgres: 17/main: startup recovering ${B.walName(x.pg.tl, x.pg.lsn)}`); if (x.pg.streaming) rows.push(`postgres    ${p + 9}  0.1  0.2 4418100 10240 ?      Ss   09:31   0:00 postgres: 17/main: walreceiver streaming ${B.lsn(x.pg.lsn)}`); }
  if (x.svc?.nginx?.active) rows.push('root         702  0.0  0.1  11340  2048 ?        Ss   Nov03   0:00 nginx: master process /usr/sbin/nginx -g daemon on; master_process on;');
  if (x.svc?.keepalived?.active) rows.push('root         812  0.0  0.0   7900  4100 ?        Ss   Nov03   0:03 /usr/sbin/keepalived --dont-fork');
  if (x.svc?.billetterie?.active) rows.push('billett+    1402  1.2  2.4 212000 98000 ?        Ss   ' + B.hhmm(S.L) + '   0:01 /opt/billetterie/venv/bin/gunicorn -w 8 -b 127.0.0.1:8000 billetterie.wsgi');
  return rows.join('\n');
});
def('pgrep', 'pgrep -x NOM', (S, a) => { const n = a.filter(x => !x.startsWith('-'))[0]; const x = S.L.h[host(S)]; const map = { nginx: x.svc?.nginx?.active ? '702' : '', keepalived: x.svc?.keepalived?.active ? '812' : '', postgres: x.pg?.running ? String(pidOf(host(S))) : '', gunicorn: x.svc?.billetterie?.active ? '1402' : '' }; if (!map[n]) fail('', 1); return map[n]; });

/* ---------------------------------------------------------------------- systemd */
const UNIT_DESC = { [B.UNIT]: 'PostgreSQL Cluster 17-main', postgresql: 'PostgreSQL RDBMS', nginx: 'A high performance web server and a reverse proxy server', keepalived: 'Keepalive Daemon (LVS and VRRP)', billetterie: 'Billetterie Aurora (gunicorn)', ssh: 'OpenBSD Secure Shell server' };
const unitName = n => String(n || '').replace(/\.service$/, '');
def('systemctl', 'systemctl status|start|stop|restart|reload|enable|disable|is-active|is-enabled UNITÉ', (S, a, stdin, u) => {
  const L = S.L, hn = host(S), x = L.h[hn];
  const o = opts(a, { flags: 'lqa', long: { 'no-pager': false, now: false, full: false } }); const [verb, ...units] = o._;
  if (!verb) return 'UNIT                     LOAD   ACTIVE SUB     DESCRIPTION\n' + Object.entries(x.svc).map(([k, v]) => `${(k + '.service').padEnd(24)} loaded ${v.active ? 'active  running' : 'inactive dead  '} ${UNIT_DESC[k] || k}`).join('\n');
  const unit = unitName(units[0]);
  if (!unit && verb !== 'daemon-reload') fail(`Too few arguments.`);
  if (unit && !x.svc[unit]) fail(verb === 'status' ? `Unit ${unit}.service could not be found.` : `Failed to ${verb} ${unit}.service: Unit ${unit}.service not found.`, verb === 'status' ? 4 : 5);
  const svc = x.svc[unit];
  const priv = ['start', 'stop', 'restart', 'reload', 'enable', 'disable', 'daemon-reload'].includes(verb);
  if (priv && u !== 'root') fail(`Failed to ${verb} ${unit}.service: Interactive authentication required.\nSee system logs and 'systemctl status ${unit}.service' for details.`);
  const jobFail = () => fail(`Job for ${unit}.service failed because the control process exited with error code.\nSee "systemctl status ${unit}.service" and "journalctl -xeu ${unit}.service" for details.`);
  const sl = msg => B.sysLog(L, hn, unit, msg);
  switch (verb) {
    case 'daemon-reload': return '';
    case 'is-active': if (!svc.active) fail('inactive', 3); return 'active';
    case 'is-enabled': if (!svc.enabled) fail('disabled', 1); return 'enabled';
    case 'enable': svc.enabled = true; if (o.now) CMDS.systemctl(S, ['start', unit], '', u); return `Synchronizing state of ${unit}.service with SysV service script with /usr/lib/systemd/systemd-sysv-install.\nExecuting: /usr/lib/systemd/systemd-sysv-install enable ${unit}`;
    case 'disable': svc.enabled = false; if (o.now) CMDS.systemctl(S, ['stop', unit], '', u); return `Synchronizing state of ${unit}.service with SysV service script with /usr/lib/systemd/systemd-sysv-install.\nExecuting: /usr/lib/systemd/systemd-sysv-install disable ${unit}`;
    case 'status': return status(S, unit);
    case 'start': case 'stop': case 'restart': case 'reload': break;
    default: fail(`Unknown command verb '${verb}'.`);
  }
  if (unit === B.UNIT || unit === 'postgresql') {
    const pg = x.pg;
    if (verb === 'stop' || verb === 'restart') { if (pg.running) { sl(`systemd[1]: Stopping ${B.UNIT}.service - PostgreSQL Cluster 17-main...`); B.pgStop(L, hn, 'fast'); sl(`systemd[1]: ${B.UNIT}.service: Deactivated successfully.`); sl(`systemd[1]: Stopped ${B.UNIT}.service - PostgreSQL Cluster 17-main.`); } S.cost = 2; }
    if (verb === 'start' || verb === 'restart') {
      sl(`systemd[1]: Starting ${B.UNIT}.service - PostgreSQL Cluster 17-main...`); S.cost = 3;
      const r = B.pgStart(L, hn);
      if (!r.ok) { sl(`postgresql@17-main[${pidOf(hn)}]: Error: /usr/lib/postgresql/17/bin/pg_ctl /usr/lib/postgresql/17/bin/pg_ctl start -D ${B.PGDATA} -l /var/log/postgresql/postgresql-17-main.log -s -o  -c config_file="/etc/postgresql/17/main/postgresql.conf"  exited with status 1:`); sl(`systemd[1]: ${B.UNIT}.service: Failed with result 'protocol'.`); fail(`Job for ${B.UNIT}.service failed because the service did not take the steps required by its unit configuration.\nSee "systemctl status ${B.UNIT}.service" and "journalctl -xeu ${B.UNIT}.service" for details.`); }
      sl(`systemd[1]: Started ${B.UNIT}.service - PostgreSQL Cluster 17-main.`);
      B.log(L, 'pgstart', { host: hn, role: pg.role });
    }
    if (verb === 'reload') { if (!pg.running) fail(`${B.UNIT}.service is not active, cannot reload.`); reloadPg(L, hn); sl(`systemd[1]: Reloaded ${B.UNIT}.service - PostgreSQL Cluster 17-main.`); }
    return '';
  }
  if (unit === 'keepalived') {
    if (verb === 'stop' || verb === 'restart') { B.stopKeepalived(L, hn); }
    if (verb === 'start' || verb === 'restart' || verb === 'reload') {
      if (verb === 'reload' && !svc.active) fail('keepalived.service is not active, cannot reload.');
      if (!B.startKeepalived(L, hn)) { B.sysLog(L, hn, 'keepalived', `systemd[1]: keepalived.service: Main process exited, code=exited, status=1/FAILURE`); jobFail(); }
      B.elect(L); B.advance(L, 4);
    }
    return '';
  }
  if (verb === 'stop' || verb === 'restart') { if (svc.active) sl(`systemd[1]: Stopped ${unit}.service - ${UNIT_DESC[unit]}.`); svc.active = false; }
  if (verb === 'start' || verb === 'restart' || verb === 'reload') { svc.active = true; sl(`systemd[1]: Started ${unit}.service - ${UNIT_DESC[unit]}.`); if (unit === 'billetterie') { const db = L.h['sql-bil02'].pg; sl(`gunicorn[1402]: [INFO] Booting worker with pid: 1410`); if (!(db.running && db.role === 'primary')) sl('gunicorn[1402]: [WARNING] database 10.60.10.21 is read-only (recovery in progress): health check will fail'); } }
  B.elect(L); if (unit === 'nginx') B.advance(L, 5);
  return '';
});
function status(S, unit) {
  const L = S.L, hn = host(S), x = L.h[hn], v = x.svc[unit];
  const since = B.dateC(L, -3 * 3600).replace(/^(\w+) (\w+) (\d+) ([\d:]+) CET (\d+)$/, (m, d, mo, dd, t, y) => `${d} ${y}-12-${dd} ${t} CET`);
  const head = `${v.active ? '●' : '○'} ${unit}.service - ${UNIT_DESC[unit] || unit}\n     Loaded: loaded (/usr/lib/systemd/system/${unit === B.UNIT ? 'postgresql@' : unit}.service; ${v.enabled ? 'enabled' : 'disabled'}; preset: enabled)\n     Active: ${v.active ? `active (running) since ${since}; 3h 0min ago` : 'inactive (dead)'}`;
  let body = '';
  if (v.active && unit === B.UNIT) body = `\n    Process: 1118 ExecStart=/usr/bin/pg_ctlcluster --skip-systemctl-redirect 17-main start (code=exited, status=0/SUCCESS)\n   Main PID: ${pidOf(hn)} (postgres)\n      Tasks: ${x.pg.streaming ? 8 : 7} (limit: 9472)\n     Memory: 4.3G (peak: 4.4G)\n        CPU: 2min 11.402s\n     CGroup: /system.slice/system-postgresql.slice/postgresql@17-main.service\n             ├─${pidOf(hn)} /usr/lib/postgresql/17/bin/postgres -D ${B.PGDATA} -c config_file=/etc/postgresql/17/main/postgresql.conf\n             ├─${pidOf(hn) + 4} "postgres: 17/main: checkpointer "` + (x.pg.role === 'standby' ? `\n             ├─${pidOf(hn) + 7} "postgres: 17/main: startup recovering ${B.walName(x.pg.tl, x.pg.lsn)}"` : `\n             ├─${pidOf(hn) + 6} "postgres: 17/main: walwriter "`) + (x.pg.streaming ? `\n             └─${pidOf(hn) + 9} "postgres: 17/main: walreceiver streaming ${B.lsn(x.pg.lsn)}"` : '');
  if (v.active && unit === 'keepalived') body = `\n   Main PID: 812 (keepalived)\n      Tasks: 2 (limit: 4596)\n     Memory: 2.1M (peak: 2.6M)\n     CGroup: /system.slice/keepalived.service\n             ├─812 /usr/sbin/keepalived --dont-fork\n             └─${812 + hn.length} /usr/sbin/keepalived --dont-fork`;
  const logs = (x.log[unit] || []).slice(-6);
  if (!v.active) S.status = 3;
  return head + body + (logs.length ? '\n\n' + logs.join('\n') : '');
}
def('journalctl', 'journalctl -u UNITÉ [-n N] [--no-pager]', (S, a, stdin, u) => {
  const L = S.L, x = L.h[host(S)];
  const o = opts(a, { flags: 'xefqr', withArg: 'un', long: { 'no-pager': false, unit: true, lines: true, since: true } });
  const unit = unitName(o.u || o.unit); const n = +(o.n || o.lines || 0) || 0;
  if (u !== 'root' && u !== 'quentin') return 'Hint: You are currently not seeing messages from other users and the system.';
  let lines = unit ? (x.log[unit] || null) : Object.values(x.log).flat();
  if (unit && !x.svc[unit]) return '-- No entries --';
  lines = lines || [];
  if (n) lines = lines.slice(-n);
  if (unit && L.h[host(S)].ka && unit === 'keepalived') B.log(L, 'kalog', { host: host(S) });
  return lines.length ? lines.join('\n') : '-- No entries --';
});

/* ---------------------------------------------------------------------- réseau */
def('ip', 'ip [-br] addr|route [show DEV]', (S, a) => {
  const L = S.L, hn = host(S), x = L.h[hn];
  const br = a.includes('-br') || a.includes('-brief'); const rest = a.filter(v => !v.startsWith('-'));
  const obj = rest[0] || 'addr';
  if (/^r(o(u(te?)?)?)?$/.test(obj)) return `default via ${B.HOSTS[hn].ip.replace(/\.\d+$/, '.1')} dev ens18 proto static\n${B.HOSTS[hn].ip.replace(/\.\d+$/, '.0')}/24 dev ens18 proto kernel scope link src ${B.HOSTS[hn].ip}`;
  if (!/^(a|ad|add|addr|addre|addres|address|l|li|link)$/.test(obj)) fail(`Object "${obj}" is unknown, try "ip help".`, 255);
  const ens = x.addrs;
  if (x.ka) B.log(L, 'vip', { host: hn, has: ens.includes(B.VIP + '/24'), nginx1: L.h['web-sec01'].svc.nginx.active, nginx2: L.h['web-sec02'].svc.nginx.active, holders: B.vipHolders(L) });
  if (br) return `lo               UNKNOWN        127.0.0.1/8 ::1/128 \nens18            UP             ${ens.join(' ')} `;
  const mac = 'bc:24:11:' + ['5e', '20', '0b'].map((v, i) => (parseInt(v, 16) + hn.length * (i + 1)).toString(16).padStart(2, '0').slice(-2)).join(':');
  return `1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n    inet 127.0.0.1/8 scope host lo\n       valid_lft forever preferred_lft forever\n2: ens18: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP group default qlen 1000\n    link/ether ${mac} brd ff:ff:ff:ff:ff:ff\n    altname enp0s18\n` + ens.map((ad, i) => `    inet ${ad} ${i === 0 ? 'brd ' + ad.split('/')[0].replace(/\.\d+$/, '.255') + ' scope global ens18' : 'scope global secondary ens18'}\n       valid_lft forever preferred_lft forever`).join('\n');
});
def('ping', 'ping -c N HÔTE', (S, a) => {
  const o = opts(a, { flags: 'qn', withArg: 'cWiw' }); const t = o._[0]; if (!t) fail('ping: usage error: Destination address required', 1);
  const n = Math.min(+(o.c || 4), 10); const name = t.replace(/\.aurora\.local$/, ''); const hn = B.HOSTS[name] ? name : B.byIp(t);
  const ip = hn ? B.HOSTS[hn].ip : /^\d+\.\d+\.\d+\.\d+$/.test(t) ? t : null; if (!ip) fail(`ping: ${t}: Name or service not known`, 2);
  const ok = hn ? S.L.h[hn].up : ip === B.VIP ? B.vipHolders(S.L).length > 0 : true;
  S.cost = n;
  if (!ok) { const gw = B.HOSTS[host(S)].ip.replace(/\.\d+$/, '.1'); return `PING ${t} (${ip}) 56(84) bytes of data.\n` + Array.from({ length: n }, (_, i) => `From ${gw} icmp_seq=${i + 1} Destination Host Unreachable`).join('\n') + `\n\n--- ${t} ping statistics ---\n${n} packets transmitted, 0 received, +${n} errors, 100% packet loss, time ${n * 1000 - 3}ms`; }
  const far = hn && B.HOSTS[hn].site !== B.HOSTS[host(S)].site;
  return `PING ${t} (${ip}) 56(84) bytes of data.\n` + Array.from({ length: n }, (_, i) => `64 bytes from ${ip}: icmp_seq=${i + 1} ttl=${far ? 62 : 64} time=${(far ? 1.8 : 0.3) + (i % 3) * 0.07}`.replace(/(\.\d{2})\d+/, '$1') + ' ms').join('\n') + `\n\n--- ${t} ping statistics ---\n${n} packets transmitted, ${n} received, 0% packet loss, time ${n * 1000 - 2}ms`;
});
def('ss', 'ss -ltnp', (S) => {
  const x = S.L.h[host(S)]; const rows = ['State  Recv-Q Send-Q Local Address:Port  Peer Address:PortProcess', 'LISTEN 0      128          0.0.0.0:22         0.0.0.0:*'];
  if (x.pg?.running) rows.push('LISTEN 0      200          0.0.0.0:5432       0.0.0.0:*');
  if (x.svc?.nginx?.active) { rows.push('LISTEN 0      511          0.0.0.0:80         0.0.0.0:*'); rows.push('LISTEN 0      511          0.0.0.0:443        0.0.0.0:*'); }
  if (x.svc?.billetterie?.active) rows.push('LISTEN 0      2048       127.0.0.1:8000       0.0.0.0:*');
  return rows.join('\n');
});

/* ---------------------------------------------------------------------- keepalived */
def('keepalived', 'keepalived -t [-f FICHIER] | --version', (S, a, stdin, u) => {
  const o = opts(a, { flags: 'tvlnD', withArg: 'f', long: { 'config-test': false, 'use-file': true, version: false } });
  if (o.v || o.version) return 'Keepalived v2.3.3\n\nCopyright(C) 2001-2026 Alexandre Cassen, <acassen@gmail.com>';
  if (!(o.t || o['config-test'])) fail('keepalived : le démon est géré par systemd ici (systemctl start|restart keepalived). Pour vérifier une configuration : keepalived -t.');
  if (u !== 'root') fail('Unable to open file /run/keepalived.pid - Permission denied', 1);
  const f = o.f || o['use-file'] || '/etc/keepalived/keepalived.conf';
  const p = B.parseKa(readFile(S, f, u, 'keepalived'));
  B.log(S.L, 'katest', { host: host(S), ok: !p.errors.length });
  if (p.errors.length) fail(p.errors.join('\n'), 1);
  return '';
});

/* ---------------------------------------------------------------------- DNS */
function digServer(S, spec) {
  if (!spec) return 'resolver';
  const k = B.serverOf(spec); if (!k) fail(`dig: couldn't get address for '${spec.replace(/^@/, '')}': not found`, 10);
  return k;
}
def('dig', 'dig [@SERVEUR] NOM [A|SOA|NS] [+short] [+noall +answer]', (S, a) => {
  const L = S.L; let server = null, name = null, type = 'A'; const flags = {};
  for (let i = 0; i < a.length; i++) {
    const v = a[i];
    if (v.startsWith('@')) server = v; else if (v.startsWith('+')) flags[v.slice(1).replace(/^no/, m => m)] = true;
    else if (v === '-t') type = (a[++i] || 'A').toUpperCase(); else if (/^(A|AAAA|SOA|NS|MX|TXT|CNAME|ANY)$/i.test(v)) type = v.toUpperCase();
    else name = v;
  }
  if (!name) name = '.';
  const sk = digServer(S, server); const sv = B.NS[sk];
  const fq = B.fqdn(name).toLowerCase(); const label = B.label(fq);
  const short = flags.short; const answerOnly = flags.noall && flags.answer;
  const auth = sv.kind !== 'res';
  let ans = [], status = 'NOERROR', extra = {};
  if (label == null) { if (auth) status = 'REFUSED'; else { status = 'NXDOMAIN'; } }
  else if (type === 'SOA' || (label === '@' && type === 'SOA')) {
    const z = sk === 'ns-master.aurora-sport.fr' ? L.dns.master : sk.startsWith('ns1') ? L.dns.ns1 : sk.startsWith('ns2') ? L.dns.ns2 : L.dns.ns1;
    if (label !== '@') ans = []; else ans = [`${B.ZONE}.\t\t3600\tIN\tSOA\tns-master.${B.ZONE}. hostmaster.${B.ZONE}. ${z.serial} 3600 900 1209600 300`];
    extra.serial = z.serial;
    if (short && ans.length) ans = [`ns-master.${B.ZONE}. hostmaster.${B.ZONE}. ${z.serial} 3600 900 1209600 300`];
  } else if (type === 'NS') {
    ans = label === '@' ? [`${B.ZONE}.\t\t3600\tIN\tNS\tns1.${B.ZONE}.`, `${B.ZONE}.\t\t3600\tIN\tNS\tns2.${B.ZONE}.`] : [];
    if (short) ans = ans.map(l => l.split('\t').pop());
  } else if (type === 'A' || type === 'ANY') {
    const r = B.resolve(L, sk, label);
    if (r.nx) status = 'NXDOMAIN';
    else { ans = r.ips.map(ip => short ? ip : `${fq}.\t${r.ttl}\tIN\tA\t${ip}`); extra = { ttl: r.ttl, ips: r.ips, serial: r.serial }; }
  }
  B.log(L, 'dig', Object.assign({ server: sk, label, type, status, from: host(S) }, extra));
  S.cost = 1;
  if (short) return ans.join('\n');
  if (answerOnly) return ans.join('\n');
  const id = 10000 + ((L.t * 7919) % 50000);
  const sname = sk === 'resolver' ? '10.60.0.2#53(10.60.0.2)' : sk === 'dns9' ? '9.9.9.9#53(9.9.9.9)' : `${sv.ip}#53(${server.replace(/^@/, '')})`;
  return `\n; <<>> DiG 9.20.15-1~deb13u1-Debian <<>> ${a.join(' ')}\n;; global options: +cmd\n;; Got answer:\n;; ->>HEADER<<- opcode: QUERY, status: ${status}, id: ${id}\n;; flags: qr ${auth ? 'aa ' : ''}rd${auth ? '' : ' ra'}; QUERY: 1, ANSWER: ${ans.length}, AUTHORITY: ${ans.length ? 0 : 1}, ADDITIONAL: 1\n${auth ? ';; WARNING: recursion requested but not available\n' : ''}\n;; OPT PSEUDOSECTION:\n; EDNS: version: 0, flags:; udp: 1232\n;; QUESTION SECTION:\n;${fq}.\t\t\tIN\t${type}\n` +
    (ans.length ? `\n;; ANSWER SECTION:\n${ans.join('\n')}\n` : `\n;; AUTHORITY SECTION:\n${B.ZONE}.\t\t300\tIN\tSOA\tns-master.${B.ZONE}. hostmaster.${B.ZONE}. ${L.dns.ns1.serial} 3600 900 1209600 300\n`) +
    `\n;; Query time: ${auth ? 4 : 1} msec\n;; SERVER: ${sname} (UDP)\n;; WHEN: ${B.dateC(L)}\n;; MSG SIZE  rcvd: ${60 + ans.length * 16}\n`;
});
def('host', 'host NOM [SERVEUR]', (S, a) => {
  const L = S.L; const name = a[0]; if (!name) fail('Usage: host [-aCdilrTvVw] [-c class] [-N ndots] [-t type] [-W time]\n            [-R number] [-m flag] [-p port] hostname [server]', 1);
  const sk = a[1] ? digServer(S, a[1]) : 'resolver'; const label = B.label(name);
  if (label == null) fail(`Host ${name} not found: 3(NXDOMAIN)`, 1);
  const r = B.resolve(L, sk, label); if (r.nx) fail(`Host ${name} not found: 3(NXDOMAIN)`, 1);
  B.log(L, 'dig', { server: sk, label, type: 'A', ttl: r.ttl, ips: r.ips, from: host(S) });
  return (a[1] ? `Using domain server:\nName: ${a[1]}\nAddress: ${B.NS[sk].ip}#53\nAliases: \n\n` : '') + r.ips.map(ip => `${B.fqdn(name)} has address ${ip}`).join('\n');
});
function nsupInit(S, keyfile, u) {
  let key = false;
  if (keyfile) { readFile(S, keyfile, u, 'nsupdate'); key = true; }
  return { key, server: null, zone: null, ttl: null, ops: [], answer: '' };
}
def('nsupdate', 'nsupdate -k FICHIER_CLÉ [-v] (commandes sur l’entrée standard ou en interactif)', (S, a, stdin, u) => {
  if (host(S) !== 'adm-sec01') fail('nsupdate : les mises à jour DNS se font depuis adm-sec01 (seul hôte autorisé par la clé TSIG).');
  const o = opts(a, { flags: 'vdDlL', withArg: 'kyt' });
  if (o.l) fail('nsupdate: cannot open the session key file /run/named/session.key: file not found', 1);
  let st; try { st = nsupInit(S, o.k, u); } catch (e) { fail(`could not read key from ${o.k}.{private,key}: file not found`, 1); }
  if (stdin) { const outs = []; for (const l of stdin.split('\n')) { const r = nsupCmd(S, st, l); if (r) outs.push(r); if (r && /^update failed|syntax error|incorrect section|is not a valid|could not/.test(r)) { S.status = 2; } } return outs.join('\n'); }
  S.nsup = st; return '';
});
function nsupLine(S, line) {
  const st = S.nsup;
  if (/^\s*(quit|exit)\s*$/.test(line)) { S.nsup = null; return { out: '' }; }
  try { const r = nsupCmd(S, st, line); return { out: r || '', ask: '> ' }; }
  catch (e) { return { out: e.message, ask: '> ' }; }
}
function nsupCmd(S, st, line) {
  const L = S.L; const t = line.trim().split(/\s+/); if (!t[0] || t[0].startsWith(';')) return '';
  const k = t[0].toLowerCase();
  if (k === 'server') { const s = B.serverOf(t[1]); if (!s) return `could not get address for '${t[1]}': not found`; st.server = s; return ''; }
  if (k === 'zone') { st.zone = B.fqdn(t[1] || '').toLowerCase(); return ''; }
  if (k === 'ttl') { st.ttl = +t[1]; return ''; }
  if (k === 'key') { st.key = true; return ''; }
  if (k === 'show') return ';; ->>HEADER<<- opcode: UPDATE, status: NOERROR, id:      0\n;; flags:; ZONE: 0, PREREQ: 0, UPDATE: 0, ADDITIONAL: 0\n;; UPDATE SECTION:\n' + st.ops.map(op => op.op === 'add' ? `${op.label}.${B.ZONE}.\t${op.ttl}\tIN\tA\t${op.ip}` : `${op.label}.${B.ZONE}.\t0\tANY\tA${op.ip ? '\t' + op.ip : ''}`).join('\n') + '\n';
  if (k === 'answer') return st.answer;
  if (k === 'prereq') return '';
  if (k === 'update' || k === 'add' || k === 'del' || k === 'delete') {
    const w = k === 'update' ? t.slice(1) : t; const verb = w[0]; const rest = w.slice(1);
    if (!['add', 'delete', 'del'].includes(verb)) return 'incorrect section name: ' + verb;
    const name = rest.shift(); if (!name) return 'failed to read owner name';
    let ttl = null; if (/^\d+$/.test(rest[0] || '')) ttl = +rest.shift();
    if ((rest[0] || '').toUpperCase() === 'IN') rest.shift();
    const type = (rest.shift() || '').toUpperCase(); const data = rest.join(' ');
    const label = B.label(name);
    if (verb === 'add') {
      if (ttl == null) ttl = st.ttl;
      if (ttl == null) return 'ttl must be specified';
      if (type !== 'A') return type ? `this lab only manages A records (${type} refused)` : 'failed to read the rdata';
      if (!/^\d+\.\d+\.\d+\.\d+$/.test(data)) return `'${data}' is not a valid IPv4 address`;
      st.ops.push({ op: 'add', name, label, ttl, ip: data });
    } else st.ops.push({ op: 'delete', name, label, ip: data && /^\d/.test(data) ? data : null, type: type || 'ANY' });
    return '';
  }
  if (k === 'send') {
    const ops = st.ops; st.ops = [];
    if (!ops.length) return '';
    const srv = st.server || 'ns-master.aurora-sport.fr';
    if (B.NS[srv].kind !== 'master') { st.answer = ''; return 'update failed: NOTAUTH'; }
    if (!st.key) { st.answer = ';; ->>HEADER<<- opcode: UPDATE, status: REFUSED'; return 'update failed: REFUSED'; }
    if (st.zone && st.zone !== B.ZONE) return 'update failed: NOTAUTH';
    if (ops.some(op => op.label == null || op.label === '@')) return 'update failed: NOTZONE';
    B.dnsUpdate(L, ops);
    st.answer = `;; ->>HEADER<<- opcode: UPDATE, status: NOERROR, id: ${10000 + L.t % 50000}\n;; flags: qr; ZONE: 1, PREREQ: 0, UPDATE: 0, ADDITIONAL: 1\n;; ZONE SECTION:\n;${B.ZONE}.\t\t\tIN\tSOA\n\n;; TSIG PSEUDOSECTION:\nddns-aurora.\t\t0\tANY\tTSIG\thmac-sha256. ${Math.floor((L.epoch + L.t * 1000) / 1000)} 300 32 … NOERROR 0`;
    B.log(L, 'nsupdate', { ops, serial: L.dns.master.serial });
    return '';
  }
  return 'incorrect section name: ' + t[0];
}

/* ---------------------------------------------------------------------- HTTP */
def('curl', 'curl [-sSIk] [-o FICHIER] [-w FORMAT] [--resolve HÔTE:PORT:IP] [-m S] URL', (S, a, stdin, u) => {
  const L = S.L;
  const o = opts(a, { flags: 'sSIkLvfi', withArg: 'owmXH', long: { resolve: true, 'max-time': true, 'connect-timeout': true, head: false, silent: false, insecure: false, 'show-error': false, output: true, 'write-out': true } });
  const url = o._[0]; if (!url) fail('curl: try \'curl --help\' or \'curl --manual\' for more information', 2);
  const m = /^(https?):\/\/([^/:]+)(?::(\d+))?(\/.*)?$/.exec(url); if (!m) fail(`curl: (3) URL rejected: Bad hostname`, 3);
  const [, scheme, hname, port0, path = '/'] = m; const port = port0 || (scheme === 'https' ? '443' : '80');
  const silent = o.s || o.silent, showErr = o.S || o['show-error'], head = o.I || o.head; const out = o.o || o.output; const wfmt = o.w || o['write-out'];
  const maxT = +(o.m || o['max-time'] || 10);
  let ip = null, via = 'dns';
  const rs = o.resolve; if (rs) { const [rh, rp, rip] = rs.split(':'); if (rh === hname && rp === port) { ip = rip; via = 'resolve'; } }
  if (!ip) {
    if (/^\d+\.\d+\.\d+\.\d+$/.test(hname)) { ip = hname; via = 'ip'; }
    else if (hname === 'localhost') { ip = '127.0.0.1'; via = 'ip'; }
    else { const label = B.label(hname); if (label == null) fail(`curl: (6) Could not resolve host: ${hname}`, 6); const r = B.resolve(L, B.HOSTS[host(S)].site === 'secours' ? 'resolver' : 'resolver', label); if (r.nx) fail(`curl: (6) Could not resolve host: ${hname}`, 6); ip = r.ips[0]; }
  }
  let res;
  if (ip === '127.0.0.1') {
    const x = L.h[host(S)];
    if (port === '8000') { if (!x.svc?.billetterie?.active) res = { code: 0, err: 7 }; else { const db = L.h['sql-bil02'].pg; const okk = db.running && db.role === 'primary' && db.dbs.billetterie?.allow; res = { code: okk ? 200 : 503, site: 'secours', holder: host(S) }; } }
    else if (x.svc?.nginx?.active) res = x.svc.billetterie?.active ? B.http(L, B.VIP) : { code: 502 }; else res = { code: 0, err: 7 };
  } else res = B.http(L, ip, path);
  const elapsed = res.err === 28 ? maxT : 1;
  S.cost = elapsed;
  B.log(L, 'curl', { ip, via, code: res.code, host: hname, path, from: host(S), site: res.site || null });
  if (/aurora-sport\.fr$/.test(hname) && via === 'dns') B.log(L, 'public', { ip, code: res.code, host: hname, site: res.site || null });
  if (res.err) {
    const msg = res.err === 28 ? `curl: (28) Failed to connect to ${hname} port ${port} after ${maxT * 1000 + 2} ms: Timeout was reached` : `curl: (7) Failed to connect to ${hname} port ${port} after 2 ms: Couldn't connect to server`;
    if (silent && !showErr) fail('', res.err); fail(msg, res.err);
  }
  const reason = { 200: 'OK', 502: 'Bad Gateway', 503: 'Service Unavailable' }[res.code];
  const proto = scheme === 'https' ? 'HTTP/2 ' + res.code : `HTTP/1.1 ${res.code} ${reason}`;
  const gmt = new Date(L.epoch + L.t * 1000).toUTCString();
  const headers = `${proto} \nserver: nginx\ndate: ${gmt}\ncontent-type: ${res.code === 200 ? 'application/json' : 'text/html'}\n` + (res.site ? `x-aurora-site: ${res.site}\n` : '');
  const body = res.code === 200 ? JSON.stringify({ status: 'ok', site: res.site, db: res.site === 'secours' ? 'sql-bil02' : 'sql-bil01', read_only: false })
    : res.code === 503 ? (res.site === 'secours' ? '{"status":"degraded","db":"sql-bil02","error":"cannot execute INSERT in a read-only transaction"}' : '{"status":"degraded","error":"database unavailable"}')
      : '<html>\r\n<head><title>502 Bad Gateway</title></head>\r\n<body>\r\n<center><h1>502 Bad Gateway</h1></center>\r\n<hr><center>nginx</center>\r\n</body>\r\n</html>';
  let text = head ? headers : (o.i ? headers + '\n' : '') + body;
  if (out) { if (out !== '/dev/null') writeFile(S, out, body, u, false, 'curl'); text = ''; }
  if (wfmt) text += wfmt.replace(/%\{http_code\}/g, String(res.code)).replace(/%\{remote_ip\}/g, ip).replace(/%\{time_total\}/g, (elapsed / 10).toFixed(6)).replace(/\\n/g, '\n');
  if (o.f && res.code >= 400) fail(`curl: (22) The requested URL returned error: ${res.code}`, 22);
  return text;
});

/* ---------------------------------------------------------------------- time */
def('time', 'time COMMANDE — mesure la durée d’une commande', (S, a, stdin, u) => {
  const L = S.L; const t0 = L.t; let out = '', err = null;
  try { out = command(S, a, stdin, u === cur(S).user ? null : u); } catch (e) { if (!(e instanceof Fail)) throw e; err = e; }
  const d = L.t - t0 || 1; const mm = Math.floor(d / 60), ss = d % 60;
  B.log(L, 'time', { cmd: a[0], sec: d, ok: !err, host: host(S), args: a.join(' ') });
  const tail = `\nreal\t${mm}m${ss}.${String((d * 317) % 1000).padStart(3, '0')}s\nuser\t0m${Math.min(59, Math.round(d / 17))}.${String((d * 911) % 1000).padStart(3, '0')}s\nsys\t0m${Math.round(d / 115)}.${String((d * 113) % 1000).padStart(3, '0')}s`;
  if (err) { err.message += '\n' + tail; throw err; }
  return (out ? out + '\n' : '') + tail;
});

/* ====================================================================== PostgreSQL : outils clients et serveur */
const ROLES_DB = { postgres: 'super', replicator: 'repl', bil_app: 'app' };
function pgConnect(S, p, u, tool) {
  // p : { host, port, user, db } → { hn, pg } ou exception au format libpq
  const L = S.L; const local = !p.host;
  const where = local ? `on socket "/var/run/postgresql/.s.PGSQL.5432"` : `at "${p.host}", port ${p.port || 5432}`;
  const err = m => fail(`${tool}: error: connection to server ${where} failed: ${m}`, 2);
  let hn;
  if (local) { hn = host(S); if (!L.h[hn].pg) err('No such file or directory\n\tIs the server running locally and accepting connections on that socket?'); }
  else {
    const name = p.host.replace(/\.aurora\.local$/, ''); hn = B.HOSTS[name] ? name : B.byIp(p.host);
    if (!hn && !/^\d/.test(p.host)) fail(`${tool}: error: could not translate host name "${p.host}" to address: Name or service not known`, 2);
    if (!hn || !L.h[hn].pg || !L.h[hn].up) { S.cost = 10; err('No route to host\n\tIs the server running on that host and accepting TCP/IP connections?'); }
  }
  const pg = L.h[hn].pg;
  if (!pg.running) err(local ? 'No such file or directory\n\tIs the server running locally and accepting connections on that socket?' : 'Connection refused\n\tIs the server running on that host and accepting TCP/IP connections?');
  const user = p.user || u;
  if (!ROLES_DB[user]) err(`FATAL:  role "${user}" does not exist`);
  if (local && user !== u) err(`FATAL:  Peer authentication failed for user "${user}"`);
  const db = p.db || user;
  if (!local) {
    const src = B.HOSTS[host(S)].ip;
    if (!B.hbaAllows(L, hn, p.repl ? 'replication' : db, user, src)) err(`FATAL:  no pg_hba.conf entry for ${p.repl ? 'replication connection' : `host "${src}", user "${user}", database "${db}"`}${p.repl ? ` from host "${src}", user "${user}"` : ''}, SSL encryption`);
    const pass = genFiles(L, host(S), u)[u === 'postgres' ? '/var/lib/postgresql/.pgpass' : HOME + '/.pgpass'];
    if (!pass || !pass.body.includes(B.HOSTS[hn].ip) || !pass.body.includes(':' + user + ':')) err('fe_sendauth: no password supplied');
  }
  if (!p.repl) {
    if (!pg.dbs[db]) err(`FATAL:  database "${db}" does not exist`);
    if (!pg.dbs[db].allow) err(`FATAL:  database "${db}" is not currently accepting connections`);
  }
  return { hn, pg, db, user };
}
function pgArgs(a, extraFlags = '', extraArg = '') {
  const o = opts(a, { flags: 'AtxXqeEwWRCPvnL' + extraFlags, withArg: 'hpUdcfvSDXjF' + extraArg, long: { host: true, port: true, username: true, dbname: true, command: true, 'no-psqlrc': false, 'no-align': false, 'tuples-only': false, expanded: false, quiet: false } });
  const multi = []; for (let i = 0; i < a.length; i++) if (a[i] === '-c' || a[i] === '--command') multi.push(a[i + 1]); else if (a[i].startsWith('--command=')) multi.push(a[i].slice(10));
  o.cmds = multi;
  return o;
}
function connStr(s) { const r = {}; for (const m of String(s || '').matchAll(/(\w+)=('([^']*)'|\S+)/g)) r[m[1]] = m[3] !== undefined ? m[3] : m[2]; return r; }

def('psql', 'psql [-h HÔTE] [-U RÔLE] [-d BASE] [-c REQUÊTE]… [-At] [-x]', (S, a, stdin, u) => {
  const o = pgArgs(a);
  const cs = (o.d || o.dbname || '').includes('=') ? connStr(o.d || o.dbname) : {};
  const p = { host: o.h || o.host || cs.host, port: o.p || cs.port, user: o.U || o.username || cs.user, db: cs.dbname || (!(o.d || '').includes('=') && (o.d || o.dbname)) || o._[0] };
  const conn = pgConnect(S, p, u, 'psql');
  const fmt = { tuples: !!(o.t || o['tuples-only']), unaligned: !!(o.A || o['no-align']), expanded: !!(o.x || o.expanded) };
  if (o.cmds.length || stdin) {
    const outs = []; let failed = false;
    for (const sql of (o.cmds.length ? o.cmds : [stdin])) for (const st of splitSql(sql)) {
      try { outs.push(runSql(S, conn, st, fmt)); } catch (e) { if (!(e instanceof Fail)) throw e; outs.push(e.message); failed = true; break; }
    }
    if (failed) { S.status = 1; const err = new Fail(outs.filter(Boolean).join('\n'), 1); throw err; }
    return outs.filter(x => x !== '').join('\n');
  }
  S.psql = Object.assign({}, conn, { fmt, buf: '', osUser: u });
  return `psql (${PGV})\nSSL connection (protocol: TLSv1.3, cipher: TLS_AES_256_GCM_SHA384, compression: off, ALPN: postgresql)`.replace(/\nSSL[^]*/, p.host ? '\nSSL connection (protocol: TLSv1.3, cipher: TLS_AES_256_GCM_SHA384, compression: off, ALPN: postgresql)' : '') + '\nType "help" for help.\n';
});
function psqlLine(S, line) {
  const P = S.psql, L = S.L;
  const t = line.trim();
  try {
    if (!P.buf && t.startsWith('\\')) {
      const [cmd, ...rest] = t.split(/\s+/);
      if (cmd === '\\q') { S.psql = null; return { out: '' }; }
      if (cmd === '\\x') { P.fmt.expanded = rest[0] ? rest[0] === 'on' : !P.fmt.expanded; return { out: `Expanded display is ${P.fmt.expanded ? 'on' : 'off'}.` }; }
      if (cmd === '\\conninfo') return { out: P.hn === host(S) ? `You are connected to database "${P.db}" as user "${P.user}" via socket in "/var/run/postgresql" at port "5432".` : `You are connected to database "${P.db}" as user "${P.user}" on host "${B.HOSTS[P.hn].ip}" at port "5432".\nSSL connection (protocol: TLSv1.3, cipher: TLS_AES_256_GCM_SHA384, compression: off, ALPN: postgresql)` };
      if (cmd === '\\l') return { out: runSql(S, P, 'SELECT datname AS "Name", \'postgres\' AS "Owner", \'UTF8\' AS "Encoding", datallowconn AS "Allow connections" FROM pg_database', P.fmt).replace(/^/, '                List of databases\n') };
      if (cmd === '\\dt') return { out: P.db === 'billetterie' || P.db === 'billetterie_rec' ? '          List of relations\n Schema |  Name   | Type  |  Owner\n--------+---------+-------+---------\n public | matchs  | table | bil_app\n public | sieges  | table | bil_app\n public | ventes  | table | bil_app\n(3 rows)\n' : 'Did not find any relations.' };
      if (cmd === '\\?' || cmd === '\\h') return { out: 'Commandes reconnues dans ce laboratoire : \\q \\x \\conninfo \\l \\dt, et des requêtes SQL terminées par « ; ».' };
      return { out: `invalid command ${cmd}\nTry \\? for help.` };
    }
    if (t === 'help') return { out: 'You are using psql, the command-line interface to PostgreSQL.\nType:  \\copyright for distribution terms\n       \\h for help with SQL commands\n       \\? for help with psql commands\n       \\g or terminate with semicolon to execute query\n       \\q to quit' };
    P.buf += (P.buf ? '\n' : '') + line;
    if (!/;\s*$/.test(P.buf)) return { out: '' };
    const sql = P.buf; P.buf = '';
    const outs = [];
    for (const st of splitSql(sql)) { const before = L.t; outs.push(runSql(S, P, st, P.fmt)); if (L.t === before) B.advance(L, 1); }
    return { out: outs.join('\n') };
  } catch (e) { if (!(e instanceof Fail)) { P.buf = ''; return { out: 'ERREUR interne du simulateur : ' + e.message }; } P.buf = ''; return { out: e.message }; }
}
function psqlPrompt(S) { const P = S.psql; return `${P.db}${P.buf ? '-' : '='}${P.user === 'postgres' ? '#' : '>'} `; }
function splitSql(s) { const out = []; let cur = '', q = false; for (const ch of String(s)) { if (ch === "'") q = !q; if (ch === ';' && !q) { if (cur.trim()) out.push(cur.trim()); cur = ''; } else cur += ch; } if (cur.trim()) out.push(cur.trim()); return out; }

/* ----- moteur SQL restreint : SELECT sur vues système, SHOW, ALTER SYSTEM, ALTER DATABASE, CHECKPOINT */
const sqlErr = m => fail(m, 1);
function tokSql(s) {
  const out = []; const re = /\s*(?:('(?:[^']|'')*')|("(?:[^"])*")|(\d+(?:\.\d+)?)|([A-Za-z_][A-Za-z0-9_.]*)|(::|<>|!=|<=|>=|[-+*/=<>(),]))/y;
  let m; re.lastIndex = 0;
  while (re.lastIndex < s.length) {
    const at = re.lastIndex; m = re.exec(s);
    if (!m) { if (/^\s*$/.test(s.slice(at))) break; sqlErr(`ERROR:  syntax error at or near "${s.slice(at).trim().split(/\s/)[0]}"\nLINE 1: ${s}`); }
    if (m[1]) out.push({ s: m[1].slice(1, -1).replace(/''/g, "'") }); else if (m[2]) out.push({ id: m[2].slice(1, -1), q: true }); else if (m[3]) out.push({ n: +m[3] }); else if (m[4]) out.push({ id: m[4] }); else if (m[5]) out.push({ op: m[5] });
  }
  return out;
}
const KW = ['select', 'from', 'where', 'and', 'or', 'not', 'as', 'order', 'by', 'limit', 'asc', 'desc', 'is', 'null', 'true', 'false'];
const kw = (t, w) => t && t.id && !t.q && t.id.toLowerCase() === w;
function runSql(S, conn, sql, fmt) {
  const L = S.L, pg = L.h[conn.hn].pg, low = sql.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!pg.running) fail('FATAL:  terminating connection due to administrator command\nserver closed the connection unexpectedly\n\tThis probably means the server terminated abnormally\n\tbefore or while processing the request.\nThe connection to the server was lost. Attempting reset: Failed.', 2);
  B.log(L, 'sql', { host: conn.hn, db: conn.db, sql: low, role: pg.role, streaming: pg.streaming });
  let m;
  if ((m = /^show ([a-z_]+)$/.exec(low))) { const v = settingValue(L, conn.hn, m[1]); if (v == null) sqlErr(`ERROR:  unrecognized configuration parameter "${m[1]}"`); return table([m[1]], [[v]], fmt); }
  if ((m = /^alter system (set|reset) ([a-z_]+)(?: (?:=|to) (.+))?$/.exec(low))) {
    if (conn.user !== 'postgres') sqlErr('ERROR:  permission denied to set parameter "' + m[2] + '"');
    const raw = sql.replace(/^.*?(?:=|\bto\b)\s*/i, '').trim();
    const val = m[1] === 'reset' ? null : raw.replace(/^'(.*)'$/s, '$1');
    if (settingValue(L, conn.hn, m[2]) == null && !['primary_conninfo', 'primary_slot_name'].includes(m[2])) sqlErr(`ERROR:  unrecognized configuration parameter "${m[2]}"`);
    if (m[2] === 'max_slot_wal_keep_size' || m[2] === 'wal_keep_size') { if (val != null && B.unitSize(val) == null) sqlErr(`ERROR:  invalid value for parameter "${m[2]}": "${val}"\nHINT:  Valid units for this parameter are "B", "kB", "MB", "GB", and "TB".`); }
    if (m[2] === 'primary_conninfo') { if (val == null) pg.conninfo = ''; else pg.conninfo = val; }
    else if (m[2] === 'primary_slot_name') pg.slotName = val || '';
    else if (val == null) delete pg.auto[m[2]]; else pg.auto[m[2]] = val;
    return 'ALTER SYSTEM';
  }
  if ((m = /^alter database "?([a-z_]+)"? (?:with )?allow_connections (true|false|on|off)$/.exec(low))) {
    if (pg.role !== 'primary') sqlErr('ERROR:  cannot execute ALTER DATABASE in a read-only transaction');
    if (!pg.dbs[m[1]]) sqlErr(`ERROR:  database "${m[1]}" does not exist`);
    if (m[1] === conn.db && /false|off/.test(m[2])) sqlErr('ERROR:  cannot disallow connections for current database');
    pg.dbs[m[1]].allow = /true|on/.test(m[2]);
    B.log(L, 'allowconn', { host: conn.hn, db: m[1], allow: pg.dbs[m[1]].allow, role: pg.role });
    return 'ALTER DATABASE';
  }
  if (low === 'checkpoint') { if (conn.user !== 'postgres') sqlErr('ERROR:  permission denied to execute CHECKPOINT command'); pg.lsn += 0x60; B.syncReplication(L); return 'CHECKPOINT'; }
  if ((m = /^create database "?([a-z_]+)"?/.exec(low))) { if (pg.role !== 'primary') sqlErr('ERROR:  cannot execute CREATE DATABASE in a read-only transaction'); if (pg.dbs[m[1]]) sqlErr(`ERROR:  database "${m[1]}" already exists`); pg.dbs[m[1]] = { allow: true, rows: 0 }; return 'CREATE DATABASE'; }
  if (/^(begin|commit|rollback)$/.test(low)) return low.toUpperCase();
  if (/^select\b/.test(low)) return select(S, conn, sql, fmt);
  if (/^(insert|update|delete|create|drop|truncate)\b/.test(low)) { if (pg.role !== 'primary') sqlErr(`ERROR:  cannot execute ${low.split(' ')[0].toUpperCase()} in a read-only transaction`); sqlErr('ERROR:  le laboratoire n’autorise pas la modification des données de production.'); }
  sqlErr(`ERROR:  syntax error at or near "${sql.trim().split(/\s+/)[0]}"\nLINE 1: ${sql.trim()}\n        ^`);
}
function settingValue(L, hn, k) {
  const pg = L.h[hn].pg;
  const fixed = { server_version: '17.7 (Debian 17.7-0+deb13u1)', wal_level: 'replica', max_wal_senders: '10', max_replication_slots: '10', hot_standby: 'on', data_checksums: pg.checksums ? 'on' : 'off', wal_log_hints: 'off', synchronous_commit: 'on', cluster_name: '17/main', port: '5432', max_wal_size: '4GB', listen_addresses: '*', transaction_read_only: pg.role === 'standby' ? 'on' : 'off', in_hot_standby: pg.role === 'standby' ? 'on' : 'off', recovery_min_apply_delay: '0', archive_mode: 'off', full_page_writes: 'on' };
  if (k === 'primary_conninfo') return pg.conninfo;
  if (k === 'primary_slot_name') return pg.slotName;
  if (k in pg.applied) return pg.applied[k] === '-1' ? '-1' : pg.applied[k];
  if (k === 'synchronous_standby_names') return '';
  return fixed[k] ?? null;
}
function reloadPg(L, hn) {
  const x = L.h[hn], pg = x.pg;
  for (const k of ['max_slot_wal_keep_size', 'wal_keep_size', 'synchronous_standby_names']) { if (k in pg.auto) pg.applied[k] = pg.auto[k]; }
  pg.hba = x.files['/etc/postgresql/17/main/pg_hba.conf'].body;
  B.pgLog(L, hn, 'LOG:  received SIGHUP, reloading configuration files');
  for (const k of Object.keys(pg.auto)) B.pgLog(L, hn, `LOG:  parameter "${k}" changed to "${pg.auto[k]}"`);
  B.log(L, 'reload', { host: hn });
  B.syncReplication(L);
}

/* ----- évaluation d'expressions */
const V = (t, v) => ({ t, v });
const NULLV = V('null', null);
function vstr(x) {
  switch (x.t) {
    case 'null': return '';
    case 'bool': return x.v ? 't' : 'f';
    case 'lsn': return B.lsn(x.v);
    case 'ts': return x.str || '';
    case 'interval': return B.interval(x.v);
    case 'num': return Number.isInteger(x.v) ? String(x.v) : String(+x.v.toFixed(6));
    default: return String(x.v);
  }
}
function rowsOf(S, conn, tname) {
  const L = S.L, hn = conn.hn, pg = L.h[hn].pg; const n = tname.toLowerCase().replace(/^pg_catalog\./, '');
  const tsv = t => V('ts', t); tsv.toString = () => '';
  const TS = t => Object.assign(V('ts', t), { str: B.ts(L, t, Math.abs(t * 37) % 1000) });
  if (n === 'pg_stat_replication') {
    const rows = [];
    for (const sbn of ['sql-bil01', 'sql-bil02']) {
      if (sbn === hn) continue; const sb = L.h[sbn].pg;
      if (!sb?.streaming || B.primaryOf(L, sbn) !== hn) continue;
      const lag = (L.t * 13 % 700 + 210) / 1e6;
      rows.push({ pid: V('int', pidOf(hn) + 30), usesysid: V('int', 16388), usename: V('text', 'replicator'), application_name: V('text', B.appName(L, sbn)), client_addr: V('text', B.HOSTS[sbn].ip), client_port: V('int', 51402), backend_start: TS(L.t - 600), state: V('text', 'streaming'), sent_lsn: V('lsn', pg.lsn), write_lsn: V('lsn', sb.lsn), flush_lsn: V('lsn', sb.lsn), replay_lsn: V('lsn', sb.lsn), write_lag: V('interval', lag / 3), flush_lag: V('interval', lag / 2), replay_lag: V('interval', lag), sync_priority: V('int', 0), sync_state: V('text', 'async'), reply_time: TS(L.t) });
    }
    return rows;
  }
  if (n === 'pg_replication_slots') return Object.values(pg.slots).map(s => ({ slot_name: V('text', s.name), plugin: NULLV, slot_type: V('text', 'physical'), datoid: NULLV, database: NULLV, temporary: V('bool', false), active: V('bool', !!s.active), active_pid: s.active ? V('int', pidOf(hn) + 30) : NULLV, restart_lsn: s.lost ? NULLV : V('lsn', s.restart), wal_status: V('text', B.walStatus(pg, s)), safe_wal_size: (() => { const lim = B.unitSize(pg.applied.max_slot_wal_keep_size); return lim > 0 && !s.lost ? V('int', Math.max(0, lim - (pg.lsn - s.restart))) : NULLV; })(), invalidation_reason: s.lost ? V('text', 'wal_removed') : NULLV, conflicting: NULLV }));
  if (n === 'pg_stat_wal_receiver') {
    if (!pg.streaming) return [];
    const pn = B.primaryOf(L, hn);
    return [{ pid: V('int', pidOf(hn) + 9), status: V('text', 'streaming'), receive_start_lsn: V('lsn', Math.floor(pg.lsn / 16777216) * 16777216), receive_start_tli: V('int', pg.tl), written_lsn: V('lsn', pg.lsn), flushed_lsn: V('lsn', pg.lsn), received_tli: V('int', pg.tl), last_msg_send_time: TS(L.t), last_msg_receipt_time: TS(L.t), latest_end_lsn: V('lsn', pg.lsn), latest_end_time: TS(L.t), slot_name: pg.slotName ? V('text', pg.slotName) : NULLV, sender_host: V('text', B.HOSTS[pn].ip), sender_port: V('int', 5432), conninfo: V('text', pg.conninfo.replace(/passfile=\S+ /, 'password=******** ')) }];
  }
  if (n === 'pg_stat_activity') {
    const rows = [{ pid: V('int', pidOf(hn) + 51), datname: V('text', conn.db), usename: V('text', conn.user), application_name: V('text', 'psql'), client_addr: NULLV, state: V('text', 'active'), backend_type: V('text', 'client backend') }];
    for (let i = 0; i < (pg.sessions || 0); i++) rows.push({ pid: V('int', pidOf(hn) + 60 + i), datname: V('text', 'billetterie'), usename: V('text', 'bil_app'), application_name: V('text', 'gunicorn'), client_addr: V('text', '10.20.20.11'), state: V('text', i % 3 ? 'idle' : 'active'), backend_type: V('text', 'client backend') });
    for (const sbn of ['sql-bil01', 'sql-bil02']) if (sbn !== hn && L.h[sbn].pg?.streaming && B.primaryOf(L, sbn) === hn) rows.push({ pid: V('int', pidOf(hn) + 30), datname: NULLV, usename: V('text', 'replicator'), application_name: V('text', B.appName(L, sbn)), client_addr: V('text', B.HOSTS[sbn].ip), state: V('text', 'active'), backend_type: V('text', 'walsender') });
    return rows;
  }
  if (n === 'pg_database') return Object.entries(pg.dbs).map(([k, d]) => ({ datname: V('text', k), datallowconn: V('bool', d.allow), datconnlimit: V('int', -1), oid: V('int', k === 'postgres' ? 5 : 16390) }));
  if (n === 'pg_settings') return ['max_slot_wal_keep_size', 'wal_keep_size', 'synchronous_standby_names', 'primary_conninfo', 'primary_slot_name', 'wal_level', 'hot_standby', 'data_checksums', 'wal_log_hints', 'cluster_name'].map(k => ({ name: V('text', k), setting: V('text', settingValue(L, hn, k) ?? ''), context: V('text', ['wal_level', 'cluster_name', 'data_checksums'].includes(k) ? 'postmaster' : 'sighup'), pending_restart: V('bool', false) }));
  if (n === 'pg_control_checkpoint()' || n === 'pg_control_checkpoint') return [{ checkpoint_lsn: V('lsn', pg.lsn - 0x80), redo_lsn: V('lsn', pg.lsn - 0xB8), timeline_id: V('int', pg.tl), prev_timeline_id: V('int', pg.hist.length ? pg.hist[pg.hist.length - 1].tl : pg.tl), full_page_writes: V('bool', true), checkpoint_time: TS(L.t - 120) }];
  if (n === 'ventes' || n === 'public.ventes') {
    if (!['billetterie', 'billetterie_rec'].includes(conn.db)) sqlErr(`ERROR:  relation "${tname}" does not exist`);
    const d = pg.dbs[conn.db];
    const rows = conn.db === 'billetterie' ? pg.rows : d.rows;
    const last = conn.db === 'billetterie' ? pg.lastTx : d.lastTx;
    return { virtual: true, count: rows, last, lastStr: conn.db === 'billetterie' ? B.ts(L, last, 412) : '2026-12-14 02:36:58.412+01' };
  }
  sqlErr(`ERROR:  relation "${tname}" does not exist`);
}
function select(S, conn, sql, fmt) {
  const L = S.L, hn = conn.hn, pg = L.h[hn].pg;
  const toks = tokSql(sql); let i = 1;
  const items = [];
  const peek = () => toks[i];
  function parseExpr() { return parseOr(); }
  function parseOr() { let l = parseAnd(); while (kw(peek(), 'or')) { i++; const r = parseAnd(); l = { op: 'or', l, r }; } return l; }
  function parseAnd() { let l = parseCmp(); while (kw(peek(), 'and')) { i++; const r = parseCmp(); l = { op: 'and', l, r }; } return l; }
  function parseCmp() {
    if (kw(peek(), 'not')) { i++; return { op: 'not', e: parseCmp() }; }
    let l = parseAdd();
    const t = peek();
    if (t && t.op && ['=', '<>', '!=', '<', '>', '<=', '>='].includes(t.op)) { i++; const r = parseAdd(); return { op: t.op, l, r }; }
    if (kw(t, 'is')) { i++; let neg = false; if (kw(peek(), 'not')) { neg = true; i++; } if (!kw(peek(), 'null')) sqlErr('ERROR:  syntax error at or near "IS"'); i++; return { op: neg ? 'notnull' : 'isnull', e: l }; }
    return l;
  }
  function parseAdd() { let l = parseMul(); while (peek() && (peek().op === '-' || peek().op === '+')) { const op = toks[i++].op; const r = parseMul(); l = { op, l, r }; } return l; }
  function parseMul() { let l = parseUnary(); while (peek() && (peek().op === '*' && toks[i + 1] && !kw(toks[i + 1], 'from') && i > 1 || peek().op === '/')) { const op = toks[i++].op; const r = parseUnary(); l = { op, l, r }; } return l; }
  function parseUnary() { let e = parsePrim(); while (peek() && peek().op === '::') { i++; const ty = toks[i++]; if (!ty || !ty.id) sqlErr('ERROR:  syntax error at or near "::"'); e = { op: 'cast', e, ty: ty.id.toLowerCase() }; } return e; }
  function parsePrim() {
    const t = toks[i++]; if (!t) sqlErr('ERROR:  syntax error at end of input');
    if (t.s !== undefined) return { lit: V('text', t.s) };
    if (t.n !== undefined) return { lit: V(Number.isInteger(t.n) ? 'int' : 'num', t.n) };
    if (t.op === '(') { const e = parseExpr(); if (!peek() || peek().op !== ')') sqlErr('ERROR:  syntax error at end of input'); i++; return e; }
    if (t.op === '*') return { star: true };
    if (t.op === '-') { const e = parsePrim(); return { op: 'neg', e }; }
    if (t.id) {
      const low = t.id.toLowerCase();
      if (!t.q && (low === 'true' || low === 'false')) return { lit: V('bool', low === 'true') };
      if (!t.q && low === 'null') return { lit: NULLV };
      if (!t.q && (low === 'current_timestamp' || low === 'localtimestamp')) return { fn: 'now', args: [] };
      if (peek() && peek().op === '(') {
        i++; const args = [];
        if (peek() && peek().op === ')') i++;
        else { while (true) { if (peek() && peek().op === '*') { i++; args.push({ star: true }); } else args.push(parseExpr()); if (peek() && peek().op === ',') { i++; continue; } if (peek() && peek().op === ')') { i++; break; } sqlErr('ERROR:  syntax error at end of input'); } }
        return { fn: low, args };
      }
      return { col: t.q ? t.id : low };
    }
    sqlErr(`ERROR:  syntax error at or near "${t.op || ''}"`);
  }
  // liste de sélection
  while (true) {
    const e = parseExpr(); let alias = null;
    if (kw(peek(), 'as')) { i++; alias = toks[i++].id; } else if (peek() && peek().id && !KW.includes(peek().id.toLowerCase())) alias = toks[i++].id;
    items.push({ e, alias });
    if (peek() && peek().op === ',') { i++; continue; }
    break;
  }
  let from = null, where = null, limit = null, order = null;
  if (kw(peek(), 'from')) {
    i++; const t = toks[i++]; if (!t || !t.id) sqlErr('ERROR:  syntax error at or near "FROM"');
    from = t.id; if (peek() && peek().op === '(') { i++; if (peek() && peek().op === ')') i++; from += '()'; }
    if (peek() && peek().id && !KW.includes(peek().id.toLowerCase())) i++; // alias de table
  }
  if (kw(peek(), 'where')) { i++; where = parseExpr(); }
  if (kw(peek(), 'order')) { i++; if (!kw(peek(), 'by')) sqlErr('ERROR:  syntax error at or near "ORDER"'); i++; order = { e: parseExpr(), desc: false }; if (kw(peek(), 'desc')) { order.desc = true; i++; } else if (kw(peek(), 'asc')) i++; }
  if (kw(peek(), 'limit')) { i++; limit = toks[i++].n; }
  if (i < toks.length) sqlErr(`ERROR:  syntax error at or near "${toks[i].id || toks[i].op || toks[i].s}"\nLINE 1: ${sql}`);
  const env = { L, hn, pg, conn, S };
  let rows = from ? rowsOf(S, conn, from) : [{}];
  const colName = it => it.alias || (it.e.col ? it.e.col : it.e.fn ? it.e.fn : it.e.op === 'cast' && it.e.e.col ? it.e.e.col : it.e.op === 'cast' && it.e.e.fn ? it.e.e.fn : '?column?');
  let cols, data;
  if (rows.virtual) {
    // table ventes : agrégats et quelques lignes déterministes
    const agg = items.every(it => it.e.fn && ['count', 'max', 'min'].includes(it.e.fn) || it.e.lit);
    cols = items.map(colName);
    if (agg) {
      data = [items.map(it => {
        if (it.e.lit) return it.e.lit;
        const arg = it.e.args[0] || {}; const c = arg.col;
        if (it.e.fn === 'count') return V('int', rows.count);
        if (c === 'vendu_le') return it.e.fn === 'max' ? Object.assign(V('ts', 0), { str: rows.lastStr }) : Object.assign(V('ts', 0), { str: '2019-07-01 10:02:11.000+02' });
        if (c === 'id') return V('int', it.e.fn === 'max' ? rows.count + 204 : 1);
        sqlErr(`ERROR:  column "${c}" does not exist`);
      })];
    } else {
      const n = Math.min(limit || 5, 20); const star = items.length === 1 && items[0].e.star;
      cols = star ? ['id', 'vendu_le', 'match', 'siege', 'montant'] : cols;
      data = Array.from({ length: n }, (_, k) => { const id = rows.count + 204 - k; const r = { id: V('int', id), vendu_le: Object.assign(V('ts', 0), { str: k === 0 ? rows.lastStr : rows.lastStr.replace(/:(\d\d)\./, (m, s) => ':' + String(Math.max(0, +s - k * 3)).padStart(2, '0') + '.') }), match: V('text', 'J17 Aurora – Lyon'), siege: V('text', `T${(id % 4) + 1}-${String(id % 37).padStart(2, '0')}-${id % 28}`), montant: V('num', 18 + (id % 5) * 6) }; return star ? cols.map(c => r[c]) : items.map(it => it.e.col && r[it.e.col] ? r[it.e.col] : sqlErr(`ERROR:  column "${it.e.col}" does not exist`)); });
    }
    logObservation(env, sql, cols, data);
    return table(cols, data.map(r => r.map(vstr)), fmt, data.map(r => r.map(v => v.t === 'int' || v.t === 'num')));
  }
  if (where) rows = rows.filter(r => truthy(evalE(where, r, env)));
  if (order) rows.sort((a, b) => { const x = vstr(evalE(order.e, a, env)), y = vstr(evalE(order.e, b, env)); return (x < y ? -1 : x > y ? 1 : 0) * (order.desc ? -1 : 1); });
  if (limit != null) rows = rows.slice(0, limit);
  if (items.length === 1 && items[0].e.star) {
    if (!from) sqlErr('ERROR:  SELECT * with no tables specified is not valid');
    const keys = rows.length ? Object.keys(rows[0]) : Object.keys((rowsOf(S, conn, from)[0]) || {}) ;
    cols = keys.length ? keys : ['(aucune colonne)'];
    if (!rows.length && from.toLowerCase().includes('pg_stat_replication')) cols = ['pid', 'usesysid', 'usename', 'application_name', 'client_addr', 'client_port', 'backend_start', 'state', 'sent_lsn', 'write_lsn', 'flush_lsn', 'replay_lsn', 'write_lag', 'flush_lag', 'replay_lag', 'sync_priority', 'sync_state', 'reply_time'];
    if (!rows.length && from.toLowerCase().includes('pg_replication_slots')) cols = ['slot_name', 'plugin', 'slot_type', 'datoid', 'database', 'temporary', 'active', 'active_pid', 'restart_lsn', 'wal_status', 'safe_wal_size', 'invalidation_reason', 'conflicting'];
    if (!rows.length && from.toLowerCase().includes('pg_stat_wal_receiver')) cols = ['pid', 'status', 'receive_start_lsn', 'receive_start_tli', 'written_lsn', 'flushed_lsn', 'received_tli', 'last_msg_send_time', 'last_msg_receipt_time', 'latest_end_lsn', 'latest_end_time', 'slot_name', 'sender_host', 'sender_port', 'conninfo'];
    data = rows.map(r => cols.map(c => r[c] || NULLV));
  } else {
    cols = items.map(colName);
    const aggItem = items.some(it => it.e.fn === 'count');
    if (aggItem && from) data = [items.map(it => it.e.fn === 'count' ? V('int', rows.length) : evalE(it.e, rows[0] || {}, env))];
    else data = rows.map(r => items.map(it => evalE(it.e, r, env)));
  }
  logObservation(env, sql, cols, data);
  const out = table(cols, data.map(r => r.map(vstr)), fmt, data.map(r => r.map(v => v.t === 'int' || v.t === 'num')));
  return out;
}
function logObservation(env, sql, cols, data) {
  const { L, hn, pg } = env; const low = sql.toLowerCase();
  if (/pg_stat_replication/.test(low)) B.log(L, 'statrepl', { host: hn, rows: data.length, lagCols: /lag|replay_lsn|pg_wal_lsn_diff/.test(low) });
  if (/pg_replication_slots/.test(low)) B.log(L, 'slots', { host: hn, rows: data.length });
  if (/pg_last_xact_replay_timestamp|pg_last_wal_replay_lsn|pg_wal_lsn_diff|replay_lag|replay_lsn/.test(low)) B.log(L, 'lag', { host: hn, role: pg.role, streaming: !!pg.streaming || data.length > 0 && /pg_stat_replication/.test(low), lsn: pg.lsn });
  if (/pg_is_in_recovery/.test(low)) B.log(L, 'recovery', { host: hn, role: pg.role });
  if (/count\(\*\)/.test(low) && /ventes/.test(low)) B.log(L, 'count', { host: hn, db: env.conn.db, value: data[0] && +vstr(data[0][0]) });
  if (/max\(vendu_le\)/.test(low)) B.log(L, 'lastsale', { host: hn, db: env.conn.db });
  if (/pg_current_wal_lsn/.test(low)) B.log(L, 'curlsn', { host: hn, lsn: pg.lsn });
  if (/timeline_id|pg_control_checkpoint/.test(low)) B.log(L, 'timeline', { host: hn, tl: pg.tl });
}
const truthy = v => v.t === 'bool' ? v.v : v.t !== 'null' && !!v.v;
function cmpVals(a, b) { const x = a.t === 'lsn' || a.t === 'int' || a.t === 'num' || a.t === 'interval' ? a.v : vstr(a); const y = b.t === 'lsn' || b.t === 'int' || b.t === 'num' || b.t === 'interval' ? b.v : b.t === 'text' && a.t === 'lsn' ? B.parseLsn(b.v) : vstr(b); return x < y ? -1 : x > y ? 1 : 0; }
function evalE(e, row, env) {
  const { L, hn, pg, S, conn } = env;
  if (e.lit) return e.lit;
  if (e.star) return V('text', '*');
  if (e.col) { if (!(e.col in row)) sqlErr(`ERROR:  column "${e.col}" does not exist\nLINE 1: SELECT ${e.col}`); return row[e.col]; }
  if (e.op === 'neg') { const v = evalE(e.e, row, env); return V(v.t, -v.v); }
  if (e.op === 'cast') {
    const v = evalE(e.e, row, env);
    if (e.ty === 'pg_lsn') { if (v.t === 'lsn') return v; const n = B.parseLsn(v.v); if (n == null) sqlErr(`ERROR:  invalid input syntax for type pg_lsn: "${v.v}"`); return V('lsn', n); }
    if (e.ty === 'text' || e.ty === 'varchar') return V('text', vstr(v));
    if (['int', 'integer', 'bigint', 'numeric'].includes(e.ty)) return V('num', v.t === 'interval' ? v.v : Number(v.v));
    if (e.ty === 'interval') return v;
    return v;
  }
  if (['and', 'or'].includes(e.op)) { const a = truthy(evalE(e.l, row, env)); return V('bool', e.op === 'and' ? a && truthy(evalE(e.r, row, env)) : a || truthy(evalE(e.r, row, env))); }
  if (e.op === 'not') return V('bool', !truthy(evalE(e.e, row, env)));
  if (e.op === 'isnull' || e.op === 'notnull') { const v = evalE(e.e, row, env); return V('bool', (v.t === 'null') === (e.op === 'isnull')); }
  if (['=', '<>', '!=', '<', '>', '<=', '>='].includes(e.op)) {
    const a = evalE(e.l, row, env), b = evalE(e.r, row, env); if (a.t === 'null' || b.t === 'null') return NULLV;
    const c = cmpVals(a, b); return V('bool', { '=': c === 0, '<>': c !== 0, '!=': c !== 0, '<': c < 0, '>': c > 0, '<=': c <= 0, '>=': c >= 0 }[e.op]);
  }
  if (e.op === '-' || e.op === '+' || e.op === '*' || e.op === '/') {
    const a = evalE(e.l, row, env), b = evalE(e.r, row, env);
    if (a.t === 'null' || b.t === 'null') return NULLV;
    if (a.t === 'lsn' && b.t === 'lsn' && e.op === '-') return V('num', a.v - b.v);
    if (a.t === 'ts' && b.t === 'ts' && e.op === '-') return V('interval', a.v - b.v + (((a.frac || 0) - (b.frac || 0)) / 1000));
    const n = { '-': a.v - b.v, '+': a.v + b.v, '*': a.v * b.v, '/': b.v ? a.v / b.v : sqlErr('ERROR:  division by zero') }[e.op];
    return V(a.t === 'interval' ? 'interval' : 'num', n);
  }
  if (e.fn) return callFn(e, row, env);
  sqlErr('ERROR:  syntax error');
}
function callFn(e, row, env) {
  const { L, hn, pg, S, conn } = env; const f = e.fn; const args = () => e.args.map(x => evalE(x, row, env));
  const recov = () => sqlErr('ERROR:  recovery is in progress\nHINT:  WAL control functions cannot be executed during recovery.');
  const TS = t => Object.assign(V('ts', t), { str: B.ts(L, t, Math.abs(Math.round(t) * 37) % 1000), frac: Math.abs(Math.round(t) * 37) % 1000 });
  switch (f) {
    case 'version': return V('text', `PostgreSQL ${PGV} on x86_64-pc-linux-gnu, compiled by gcc (Debian 14.2.0-19) 14.2.0, 64-bit`);
    case 'now': return TS(L.t);
    case 'pg_is_in_recovery': return V('bool', pg.role === 'standby');
    case 'pg_current_wal_lsn': case 'pg_current_wal_insert_lsn': case 'pg_current_wal_flush_lsn': if (pg.role === 'standby') recov(); return V('lsn', pg.lsn);
    case 'pg_last_wal_receive_lsn': return pg.role === 'standby' ? V('lsn', pg.lsn) : NULLV;
    case 'pg_last_wal_replay_lsn': return pg.role === 'standby' ? V('lsn', pg.lsn) : NULLV;
    case 'pg_last_xact_replay_timestamp': return pg.role === 'standby' ? TS(pg.lastTx) : NULLV;
    case 'pg_wal_lsn_diff': { const [a, b] = args(); const n = x => x.t === 'lsn' ? x.v : B.parseLsn(x.v); if (a.t === 'null' || b.t === 'null') return NULLV; return V('num', n(a) - n(b)); }
    case 'pg_size_pretty': { const [a] = args(); return a.t === 'null' ? NULLV : V('text', B.size(Math.round(a.v))); }
    case 'pg_walfile_name': { if (pg.role === 'standby') sqlErr('ERROR:  recovery is in progress\nHINT:  pg_walfile_name() cannot be executed during recovery.'); const [a] = args(); return V('text', B.walName(pg.tl, a.v)); }
    case 'pg_promote': {
      if (conn.user !== 'postgres') sqlErr('ERROR:  permission denied for function pg_promote');
      if (pg.role !== 'standby') sqlErr('ERROR:  recovery is not in progress\nHINT:  Recovery control functions can only be executed during recovery.');
      B.pgPromote(L, hn); B.log(L, 'promote', { host: hn, via: 'sql' }); return V('bool', true);
    }
    case 'pg_reload_conf': if (conn.user !== 'postgres') sqlErr('ERROR:  permission denied for function pg_reload_conf'); reloadPg(L, hn); return V('bool', true);
    case 'pg_create_physical_replication_slot': {
      const [n] = args(); const name = String(n.v);
      if (!/^[a-z0-9_]{1,63}$/.test(name)) sqlErr(`ERROR:  replication slot name "${name}" contains invalid character\nHINT:  Replication slot names may only contain lower case letters, numbers, and the underscore character.`);
      if (pg.slots[name]) sqlErr(`ERROR:  replication slot "${name}" already exists`);
      const reserve = e.args[1] ? truthy(evalE(e.args[1], row, env)) : false;
      pg.slots[name] = { name, active: false, restart: reserve ? pg.lsn : pg.lsn, lost: false }; B.syncReplication(L);
      return V('text', `(${name},${reserve ? B.lsn(pg.lsn) : ''})`);
    }
    case 'pg_drop_replication_slot': { const [n] = args(); const s = pg.slots[n.v]; if (!s) sqlErr(`ERROR:  replication slot "${n.v}" does not exist`); if (s.active) sqlErr(`ERROR:  replication slot "${n.v}" is active for PID ${pidOf(hn) + 30}`); delete pg.slots[n.v]; return V('text', ''); }
    case 'pg_terminate_backend': {
      const [p] = args(); if (conn.user !== 'postgres') sqlErr('ERROR:  permission denied to terminate process');
      const isApp = row.usename && row.usename.v === 'bil_app';
      if (isApp) { pg.terminated = (pg.terminated || 0) + 1; if (pg.terminated >= pg.sessions) { pg.sessions = 0; pg.terminated = 0; B.log(L, 'terminated', { host: hn, allow: pg.dbs.billetterie.allow }); } }
      return V('bool', !!p && p.t !== 'null');
    }
    case 'pg_backend_pid': return V('int', pidOf(hn) + 51);
    case 'current_setting': { const [k] = args(); const v = settingValue(L, hn, String(k.v)); if (v == null) sqlErr(`ERROR:  unrecognized configuration parameter "${k.v}"`); return V('text', v); }
    case 'inet_server_addr': return V('text', B.HOSTS[hn].ip);
    case 'current_database': return V('text', conn.db);
    case 'pg_postmaster_start_time': return TS(L.t - 3 * 3600);
    case 'count': return V('int', 1);
    case 'coalesce': { for (const v of args()) if (v.t !== 'null') return v; return NULLV; }
    case 'round': { const [a] = args(); return V('num', Math.round(a.v)); }
    case 'extract': case 'date_trunc': return V('text', '');
    default: sqlErr(`ERROR:  function ${f}(${e.args.map(() => 'unknown').join(', ')}) does not exist\nHINT:  No function matches the given name and argument types. You might need to add explicit type casts.`);
  }
}
function table(cols, rows, fmt = {}, numeric = []) {
  if (fmt.unaligned && fmt.tuples) return rows.map(r => r.join('|')).join('\n');
  if (fmt.unaligned) return [cols.join('|'), ...rows.map(r => r.join('|')), `(${rows.length} row${rows.length === 1 ? '' : 's'})`].join('\n');
  if (fmt.expanded) {
    if (!rows.length) return '(0 rows)\n';
    const kw2 = Math.max(...cols.map(c => c.length)); const vw = Math.max(1, ...rows.flat().map(v => v.length));
    return rows.map((r, k) => { const head = `-[ RECORD ${k + 1} ]`; return head + '-'.repeat(Math.max(0, kw2 + 1 - head.length)) + '+' + '-'.repeat(vw + 1) + '\n' + cols.map((c, j) => c.padEnd(kw2) + ' | ' + r[j]).join('\n'); }).join('\n') + '\n';
  }
  const w = cols.map((c, j) => Math.max(c.length, ...rows.map(r => r[j].length)));
  const center = (s, n) => { const l = Math.floor((n - s.length) / 2); return ' '.repeat(l) + s + ' '.repeat(n - s.length - l); };
  const head = cols.map((c, j) => ' ' + center(c, w[j]) + ' ').join('|');
  const sep = w.map(n => '-'.repeat(n + 2)).join('+');
  const body = rows.map((r, k) => r.map((v, j) => ' ' + (numeric[k] && numeric[k][j] ? v.padStart(w[j]) : v.padEnd(w[j])) + ' ').join('|').replace(/\s+$/, ''));
  if (fmt.tuples) return body.join('\n');
  return [head.replace(/\s+$/, ' '), sep, ...body, `(${rows.length} row${rows.length === 1 ? '' : 's'})`, ''].join('\n');
}

def('pg_lsclusters', 'pg_lsclusters — état des clusters PostgreSQL (Debian)', (S) => {
  const x = S.L.h[host(S)]; if (!x.pg) fail('-bash: pg_lsclusters: command not found', 127);
  const pg = x.pg; const st = !pg.exists ? 'down' : !pg.running ? 'down' : pg.role === 'standby' ? 'online,recovery' : 'online';
  return `Ver Cluster Port Status          Owner    Data directory              Log file\n17  main    5432 ${st.padEnd(15)} ${(pg.exists ? pg.owner : '<unknown>').padEnd(8)} ${B.PGDATA} /var/log/postgresql/postgresql-17-main.log`;
});
def('pg_ctlcluster', 'pg_ctlcluster 17 main start|stop|restart|reload|promote|status', (S, a, stdin, u) => {
  const x = S.L.h[host(S)]; if (!x.pg) fail('-bash: pg_ctlcluster: command not found', 127);
  const [ver, name, act] = a.filter(v => !v.startsWith('-'));
  if (ver !== '17' || name !== 'main') fail(`Error: specified cluster '${ver} ${name}' does not exist`);
  if (u !== 'root' && u !== 'postgres') fail('Error: You must run this program as the cluster owner (postgres) or root');
  if (act === 'promote') return pgCtl(S, ['promote', '-D', B.PGDATA], 'postgres');
  if (act === 'status') return pgCtl(S, ['status', '-D', B.PGDATA], 'postgres');
  if (['start', 'stop', 'restart', 'reload'].includes(act)) {
    if (u !== 'root' && act !== 'reload') fail(`Warning: the cluster will not be running as a systemd service. Consider using systemctl:\n  sudo systemctl ${act} postgresql@17-main\nlaboratoire : utilise systemctl pour piloter le service.`);
    return CMDS.systemctl(S, [act, B.UNIT], '', 'root');
  }
  fail('Usage: /usr/bin/pg_ctlcluster <version> <cluster> <action> [-- <pg_ctl options>]', 1);
});
function pgCtl(S, a, u) {
  const L = S.L, hn = host(S), x = L.h[hn];
  if (!x.pg) fail(`bash: ${B.PGBIN}/pg_ctl: No such file or directory`, 127);
  if (u === 'root') fail('pg_ctl: cannot be run as root\nPlease log in (using, e.g., "su") as the (unprivileged) user that will\nown the server process.');
  const o = opts(a, { flags: 'wWs', withArg: 'Dmtlo' }); const act = o._[0]; const D = o.D || S.vars.PGDATA;
  if (!act) fail('pg_ctl: no operation specified\nTry "pg_ctl --help" for more information.');
  if (!D) fail('pg_ctl: no database directory specified and environment variable PGDATA unset\nTry "pg_ctl --help" for more information.');
  if (resolvePath(S, D) !== B.PGDATA) fail(`pg_ctl: directory "${D}" does not exist`);
  if (u !== 'postgres') fail(`pg_ctl: could not open PID file "${B.PGDATA}/postmaster.pid": Permission denied`);
  if (!x.pg.exists) fail(`pg_ctl: directory "${D}" does not exist`);
  const pg = x.pg;
  if (act === 'status') { if (!pg.running) fail('pg_ctl: no server running', 3); return `pg_ctl: server is running (PID: ${pidOf(hn)})\n${B.PGBIN}/postgres "-D" "${B.PGDATA}" "-c" "config_file=/etc/postgresql/17/main/postgresql.conf"`; }
  if (act === 'promote') {
    if (!pg.running) fail(`pg_ctl: PID file "${B.PGDATA}/postmaster.pid" does not exist\nIs server running?`);
    if (pg.role !== 'standby') fail('pg_ctl: cannot promote server; server is not in standby mode');
    B.pgPromote(L, hn); B.log(L, 'promote', { host: hn, via: 'pg_ctl' }); S.cost = 2;
    return 'waiting for server to promote.... done\nserver promoted';
  }
  if (act === 'reload') { if (!pg.running) fail(`pg_ctl: PID file "${B.PGDATA}/postmaster.pid" does not exist\nIs server running?`); reloadPg(L, hn); return 'server signaled'; }
  if (act === 'stop') { if (!pg.running) fail(`pg_ctl: PID file "${B.PGDATA}/postmaster.pid" does not exist\nIs server running?`); B.pgStop(L, hn, o.m === 'immediate' ? 'immediate' : 'fast'); x.svc[B.UNIT].active = false; return 'waiting for server to shut down.... done\nserver stopped'; }
  if (act === 'start' || act === 'restart') fail(`postgres: could not access the server configuration file "${B.PGDATA}/postgresql.conf": No such file or directory\npg_ctl: could not start server\nExamine the log output.\n(Debian : la configuration est dans /etc/postgresql/17/main — démarre le cluster avec systemctl start postgresql@17-main.)`);
  fail(`pg_ctl: unrecognized operation mode "${act}"\nTry "pg_ctl --help" for more information.`);
}
def('pg_ctl', 'pg_ctl promote|status|reload|stop -D RÉPERTOIRE (binaire serveur : ' + B.PGBIN + '/pg_ctl)', (S, a, stdin, u) => pgCtl(S, a, u));
def('pg_controldata', 'pg_controldata [-D] RÉPERTOIRE (binaire serveur : ' + B.PGBIN + '/pg_controldata)', (S, a, stdin, u) => {
  const L = S.L, hn = host(S), x = L.h[hn]; const o = opts(a, { withArg: 'D' }); const D = o.D || o._[0] || S.vars.PGDATA;
  if (!x.pg) fail(`bash: ${B.PGBIN}/pg_controldata: No such file or directory`, 127);
  if (!D) fail('pg_controldata: error: no data directory specified\npg_controldata: hint: Try "pg_controldata --help" for more information.');
  if (resolvePath(S, D) !== B.PGDATA || !x.pg.exists) fail(`pg_controldata: error: could not open file "${D}/global/pg_control" for reading: No such file or directory`);
  if (u !== 'postgres' && u !== 'root') fail(`pg_controldata: error: could not open file "${D}/global/pg_control" for reading: Permission denied`);
  const pg = x.pg;
  const state = pg.running ? (pg.role === 'standby' ? 'in archive recovery' : 'in production') : pg.clean ? (pg.role === 'standby' ? 'shut down in recovery' : 'shut down') : 'in production';
  B.log(L, 'timeline', { host: hn, tl: pg.tl });
  return `pg_control version number:            1700\nCatalog version number:               202406281\nDatabase system identifier:           ${pg.sysid}\nDatabase cluster state:               ${state}\npg_control last modified:             ${B.dateC(L, -42)}\nLatest checkpoint location:           ${B.lsn(pg.lsn - 0x80)}\nLatest checkpoint's REDO location:    ${B.lsn(pg.lsn - 0xB8)}\nLatest checkpoint's REDO WAL file:    ${B.walName(pg.tl, pg.lsn)}\nLatest checkpoint's TimeLineID:       ${pg.tl}\nLatest checkpoint's PrevTimeLineID:   ${pg.hist.length ? pg.hist[pg.hist.length - 1].tl : pg.tl}\nLatest checkpoint's full_page_writes: on\nMinimum recovery ending location:     ${pg.role === 'standby' ? B.lsn(pg.lsn) : '0/0'}\nMin recovery ending loc's timeline:   ${pg.role === 'standby' ? pg.tl : 0}\nwal_level setting:                    replica\nwal_log_hints setting:                off\nmax_connections setting:              200\nmax_wal_senders setting:              10\nData page checksum version:           ${pg.checksums ? 1 : 0}`;
});
def('pg_isready', 'pg_isready [-h HÔTE] [-p PORT]', (S, a, stdin, u) => {
  const o = opts(a, { flags: 'q', withArg: 'hpUdt' }); const L = S.L;
  let hn = host(S), label = '/var/run/postgresql:5432';
  if (o.h) { const n = o.h.replace(/\.aurora\.local$/, ''); hn = B.HOSTS[n] ? n : B.byIp(o.h); label = `${o.h}:${o.p || 5432}`; }
  const x = hn && L.h[hn];
  if (!x || !x.pg || !x.up) { S.cost = 3; fail(`${label} - no response`, 2); }
  if (!x.pg.running) fail(`${label} - no response`, 2);
  return `${label} - accepting connections`;
});
def('pg_basebackup', 'pg_basebackup -h HÔTE -U replicator -D RÉP -X stream -C -S SLOT -R [-c fast] [-P] [-v] [-d "CHAÎNE"]', (S, a, stdin, u) => {
  const L = S.L, hn = host(S), x = L.h[hn];
  const o = opts(a, { flags: 'RCPvnNw', withArg: 'hpUDdXSFcZzl', long: { pgdata: true, 'wal-method': true, slot: true, 'create-slot': false, 'write-recovery-conf': false, progress: false, verbose: false, checkpoint: true, host: true, username: true, dbname: true, format: true } });
  if (o['?']) fail(`pg_basebackup: error: unrecognized option '${o['?']}'\npg_basebackup: hint: Try "pg_basebackup --help" for more information.`);
  const D = o.D || o.pgdata; if (!D) fail('pg_basebackup: error: no target directory specified\npg_basebackup: hint: Try "pg_basebackup --help" for more information.');
  const slot = o.S || o.slot; const create = o.C || o['create-slot']; const rconf = o.R || o['write-recovery-conf'];
  if (create && !slot) fail('pg_basebackup: error: --create-slot needs a slot to be specified with --slot\npg_basebackup: hint: Try "pg_basebackup --help" for more information.');
  const wm = o.X || o['wal-method'] || 'stream'; if (!['stream', 'fetch', 'none', 'f', 's', 'n'].includes(wm)) fail(`pg_basebackup: error: invalid wal-method option "${wm}", must be "fetch", "stream", or "none"`);
  const cs = connStr(o.d || o.dbname);
  const p = { host: o.h || o.host || cs.host, port: o.p || cs.port, user: o.U || o.username || cs.user || u, repl: true };
  const target = resolvePath(S, D);
  if (!x.pg || target !== B.PGDATA) fail(`pg_basebackup : dans ce laboratoire, la cible attendue est ${B.PGDATA}.`);
  if (x.pg.exists) fail(`pg_basebackup: error: directory "${D}" exists but is not empty`);
  if (u !== 'postgres' && u !== 'root') fail(`pg_basebackup: error: could not create directory "${D}": Permission denied`);
  if (!p.host) fail('pg_basebackup : indique le serveur source avec -h (ou host= dans -d).');
  if (u === 'root') fail(`pg_basebackup: error: connection to server at "${p.host}", port 5432 failed: fe_sendauth: no password supplied`);
  if (p.user !== 'replicator') fail(`pg_basebackup: error: connection to server at "${p.host}", port 5432 failed: FATAL:  no pg_hba.conf entry for replication connection from host "${B.HOSTS[hn].ip}", user "${p.user}", SSL encryption`);
  const src = pgConnect(S, p, u, 'pg_basebackup');
  const sp = src.pg;
  if (sp.role !== 'primary' && sp.role !== 'standby') fail('pg_basebackup: error: could not initiate base backup: ERROR:  the source is not available');
  if (create && sp.slots[slot]) fail(`pg_basebackup: error: could not send replication command "CREATE_REPLICATION_SLOT "${slot}" PHYSICAL ( RESERVE_WAL )": ERROR:  replication slot "${slot}" already exists`);
  if (slot && !create && !sp.slots[slot]) fail(`pg_basebackup: error: could not send replication command "START_REPLICATION": ERROR:  replication slot "${slot}" does not exist\npg_basebackup: error: child process exited with exit code 1`);
  const fast = (o.c || o.checkpoint) === 'fast';
  B.advance(L, fast ? 20 : 280);
  const start = sp.lsn;
  if (create) sp.slots[slot] = { name: slot, active: false, restart: start, lost: false };
  B.advance(L, 360);
  const pg = x.pg;
  Object.assign(pg, { exists: true, owner: u, sysid: sp.sysid, tl: sp.tl, hist: B.clone(sp.hist), lsn: sp.lsn, rows: sp.rows, lastTx: sp.lastTx, signal: !!rconf, role: 'standby', running: false, clean: true, base: 'B' + L.t, auto: B.clone(sp.auto), dbs: B.clone(sp.dbs), streaming: false, checksums: sp.checksums, promotedAt: null, slots: {} });
  pg.conninfo = rconf ? `user=replicator passfile=/var/lib/postgresql/.pgpass channel_binding=prefer host=${B.HOSTS[src.hn].ip} port=5432${cs.application_name ? ' application_name=' + cs.application_name : ''} sslmode=prefer sslnegotiation=postgres sslcompression=0 sslcertmode=allow sslsni=1 ssl_min_protocol_version=TLSv1.2 gssencmode=prefer krbsrvname=postgres gssdelegation=0 target_session_attrs=any load_balance_hosts=disable` : '';
  pg.slotName = rconf && slot ? slot : '';
  pg.log = [];
  B.log(L, 'basebackup', { host: hn, src: src.hn, slot: slot || '', created: !!create, rconf: !!rconf, app: cs.application_name || '', owner: u });
  const v = o.v || o.verbose, pr = o.P || o.progress;
  const lines = [];
  if (v) lines.push('pg_basebackup: initiating base backup, waiting for checkpoint to complete', 'pg_basebackup: checkpoint completed', `pg_basebackup: write-ahead log start point: ${B.lsn(start)} on timeline ${sp.tl}`, 'pg_basebackup: starting background WAL receiver');
  if (v && create) lines.push(`pg_basebackup: created replication slot "${slot}"`);
  if (pr) lines.push('41228755/41228755 kB (100%), 1/1 tablespace');
  if (v) lines.push(`pg_basebackup: write-ahead log end point: ${B.lsn(sp.lsn)}`, 'pg_basebackup: waiting for background process to finish streaming ...', 'pg_basebackup: syncing data to disk ...', 'pg_basebackup: renaming backup_manifest.tmp to backup_manifest', 'pg_basebackup: base backup completed');
  return lines.join('\n');
});
def('pg_rewind', 'pg_rewind -D RÉP --source-server="CHAÎNE" [-R] [-P] [-n] (binaire serveur : ' + B.PGBIN + '/pg_rewind)', (S, a, stdin, u) => {
  const L = S.L, hn = host(S), x = L.h[hn];
  if (!x.pg) fail(`bash: ${B.PGBIN}/pg_rewind: No such file or directory`, 127);
  const o = opts(a, { flags: 'RPnc', withArg: 'D', long: { 'target-pgdata': true, 'source-server': true, 'source-pgdata': true, 'write-recovery-conf': false, progress: false, 'dry-run': false } });
  if (u === 'root') fail('pg_rewind: error: cannot be executed by "root"\npg_rewind: hint: You must run pg_rewind as the PostgreSQL superuser.');
  if (u !== 'postgres') fail(`pg_rewind: error: could not open file "${B.PGDATA}/global/pg_control" for reading: Permission denied`);
  const D = o.D || o['target-pgdata']; if (!D) fail('pg_rewind: error: no target data directory specified (--target-pgdata)\npg_rewind: hint: Try "pg_rewind --help" for more information.');
  const srcStr = o['source-server']; if (!srcStr) fail('pg_rewind: error: no source specified (--source-pgdata or --source-server)\npg_rewind: hint: Try "pg_rewind --help" for more information.');
  const pg = x.pg; if (!pg.exists) fail(`pg_rewind: error: could not open file "${D}/global/pg_control" for reading: No such file or directory`);
  if (pg.running) fail('pg_rewind: error: target server must be shut down cleanly');
  const cs = connStr(srcStr);
  const src = pgConnect(S, { host: cs.host, user: cs.user, db: cs.dbname || 'postgres' }, u, 'pg_rewind');
  const sp = src.pg;
  if (sp.sysid !== pg.sysid) fail('pg_rewind: connected to server\npg_rewind: error: source and target clusters are from different systems');
  if (sp.role === 'standby' && sp.tl === pg.tl) fail('pg_rewind: connected to server\npg_rewind: error: source and target cluster are on the same timeline\npg_rewind: no rewind required');
  const fork = sp.hist.find(h => h.tl === pg.tl);
  if (!fork) fail('pg_rewind: connected to server\npg_rewind: error: could not find common ancestor of the source and target cluster\'s timelines');
  const lines = ['pg_rewind: connected to server', `pg_rewind: servers diverged at WAL location ${B.lsn(fork.end)} on timeline ${pg.tl}`];
  const needed = pg.lsn > fork.end;
  const dry = o.n || o['dry-run'];
  if (needed) {
    if (!pg.checksums) fail(lines.join('\n') + '\npg_rewind: error: target server needs to use either data checksums or "wal_log_hints = on"');
    lines.push(`pg_rewind: rewinding from last common checkpoint at ${B.lsn(fork.end - 0x1000060)} on timeline ${pg.tl}`, 'pg_rewind: reading source file list', 'pg_rewind: reading target file list', 'pg_rewind: reading WAL in target', `pg_rewind: need to copy ${Math.max(16, Math.round((pg.lsn - fork.end) / 1048576) + 196)} MB (total source directory size is 41 GB)`);
    if (o.P || o.progress) lines.push('217088/217088 kB (100%) copied');
    lines.push('pg_rewind: creating backup label and updating control file', 'pg_rewind: syncing target data directory', 'pg_rewind: Done!');
    S.cost = 45;
  } else { lines.push('pg_rewind: no rewind required'); S.cost = 3; }
  if (!dry) {
    if (needed) { pg.lsn = fork.end - 0x1000060; pg.rows = Math.min(pg.rows, sp.rows); }
    if (o.R || o['write-recovery-conf']) { pg.signal = true; pg.conninfo = `user=${cs.user || 'postgres'} passfile=/var/lib/postgresql/.pgpass channel_binding=prefer host=${cs.host} port=5432${cs.application_name ? ' application_name=' + cs.application_name : ''} sslmode=prefer`; pg.slotName = ''; }
    B.log(L, 'rewind', { host: hn, src: src.hn, needed, rconf: !!(o.R || o['write-recovery-conf']) });
  }
  return lines.join('\n');
});
def('createdb', 'createdb [-h HÔTE] [-U RÔLE] NOM', (S, a, stdin, u) => {
  const o = opts(a, { flags: 'e', withArg: 'hpUOTE' }); const name = o._[0]; if (!name) fail('createdb : précise le nom de la base.');
  const conn = pgConnect(S, { host: o.h, port: o.p, user: o.U, db: 'postgres' }, u, 'createdb');
  if (conn.pg.role !== 'primary') fail('createdb: error: database creation failed: ERROR:  cannot execute CREATE DATABASE in a read-only transaction');
  if (conn.pg.dbs[name]) fail(`createdb: error: database creation failed: ERROR:  database "${name}" already exists`);
  conn.pg.dbs[name] = { allow: true, rows: 0, restored: false };
  B.log(S.L, 'createdb', { host: conn.hn, db: name });
  return '';
});
def('dropdb', 'dropdb [-h HÔTE] [-U RÔLE] NOM', (S, a, stdin, u) => {
  const o = opts(a, { flags: 'ei', withArg: 'hpU' }); const name = o._[0]; if (!name) fail('dropdb: error: missing required argument database name');
  const conn = pgConnect(S, { host: o.h, port: o.p, user: o.U, db: 'postgres' }, u, 'dropdb');
  if (['billetterie', 'postgres'].includes(name)) fail('dropdb : refusé par le laboratoire, cette base est en production.');
  if (!conn.pg.dbs[name]) fail(`dropdb: error: database removal failed: ERROR:  database "${name}" does not exist`);
  delete conn.pg.dbs[name]; return '';
});
def('pg_restore', 'pg_restore -l FICHIER | pg_restore -h HÔTE -U RÔLE -d BASE [-j N] [--no-owner] FICHIER', (S, a, stdin, u) => {
  const L = S.L;
  const o = opts(a, { flags: 'lvOcCexs1', withArg: 'hpUdjfFLnt', long: { 'no-owner': false, list: false, jobs: true, dbname: true, host: true, username: true, verbose: false, clean: false, 'if-exists': false, 'exit-on-error': false } });
  const file = o._[0]; if (!file) fail('pg_restore: error: one of -d/--dbname and -f/--file must be specified');
  readFile(S, file, u, 'pg_restore');
  if (resolvePath(S, file) !== B.MANIFEST.file) fail(`pg_restore: error: input file does not appear to be a valid archive`);
  if (o.l || o.list) {
    B.log(L, 'toc', { host: host(S) });
    return `;\n; Archive created at 2026-12-14 02:37:12 CET\n;     dbname: billetterie\n;     TOC Entries: 214\n;     Compression: gzip\n;     Dump Version: 1.16-0\n;     Format: CUSTOM\n;     Integer: 4 bytes\n;     Offset: 8 bytes\n;     Dumped from database version: 17.7 (Debian 17.7-0+deb13u1)\n;     Dumped by pg_dump version: 17.7 (Debian 17.7-0+deb13u1)\n;\n;\n; Selected TOC Entries:\n;\n218; 1259 16412 TABLE public matchs bil_app\n219; 1259 16420 TABLE public sieges bil_app\n220; 1259 16433 TABLE public ventes bil_app\n3561; 0 16412 TABLE DATA public matchs bil_app\n3562; 0 16420 TABLE DATA public sieges bil_app\n3563; 0 16433 TABLE DATA public ventes bil_app\n3409; 2606 16440 CONSTRAINT public ventes ventes_pkey bil_app\n3411; 1259 16452 INDEX public ventes_vendu_le_idx bil_app`;
  }
  const db = o.d || o.dbname; if (!db) fail('pg_restore: error: one of -d/--dbname and -f/--file must be specified');
  const conn = pgConnect(S, { host: o.h || o.host, port: o.p, user: o.U || o.username, db }, u, 'pg_restore');
  if (conn.hn !== 'sql-rec01') fail('pg_restore : refusé par le laboratoire — une restauration de test se fait sur sql-rec01, jamais sur un serveur de production.');
  const d = conn.pg.dbs[db];
  if (d.restored) { S.cost = 30; fail(`pg_restore: error: could not execute query: ERROR:  relation "matchs" already exists\nCommand was: CREATE TABLE public.matchs (…);\npg_restore: warning: errors ignored on restore: 214`, 1); }
  const jobs = +(o.j || o.jobs || 1);
  const sec = jobs >= 4 ? 702 : jobs >= 2 ? 1080 : 1620;
  B.advance(L, sec);
  Object.assign(d, { restored: true, rows: B.MANIFEST.rows, lastTx: 0, at: L.t, jobs, owner: !!(o.O || o['no-owner']) });
  B.log(L, 'restored', { host: conn.hn, db, sec, jobs });
  const v = o.v || o.verbose;
  const warn = !(o.O || o['no-owner']) ? '' : '';
  return v ? `pg_restore: connecting to database for restore\npg_restore: processing data for table "public.matchs"\npg_restore: processing data for table "public.sieges"\npg_restore: processing data for table "public.ventes"\npg_restore: creating CONSTRAINT "public.ventes ventes_pkey"\npg_restore: creating INDEX "public.ventes_vendu_le_idx"${warn}` : '';
});
def('sha256sum', 'sha256sum FICHIER', (S, a, stdin, u) => { const f = a.filter(x => !x.startsWith('-'))[0]; if (!f) fail('sha256sum : précise un fichier.'); readFile(S, f, u, 'sha256sum'); S.cost = resolvePath(S, f) === B.MANIFEST.file ? 9 : 1; const h = resolvePath(S, f) === B.MANIFEST.file ? B.MANIFEST.sha : '3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'; B.log(S.L, 'sha', { file: resolvePath(S, f) }); return `${h}  ${f}`; });

const SYNOPSIS = {
  pg_ctl: `pg_ctl — contrôle d'un serveur PostgreSQL (binaire serveur, hors PATH sur Debian)\n  ${B.PGBIN}/pg_ctl promote -D ${B.PGDATA}\n  ${B.PGBIN}/pg_ctl status -D ${B.PGDATA}\nÀ lancer en tant que postgres (sudo -u postgres …), jamais en root.`,
  pg_controldata: `pg_controldata — lit le fichier de contrôle du cluster\n  ${B.PGBIN}/pg_controldata ${B.PGDATA}`,
  pg_rewind: `pg_rewind — resynchronise un ancien primaire sur la nouvelle timeline\n  ${B.PGBIN}/pg_rewind -D ${B.PGDATA} --source-server="host=… user=… dbname=postgres" -R -P\nCible arrêtée proprement ; data checksums ou wal_log_hints requis s'il faut réellement rembobiner.`,
};

/* ====================================================================== Complétion */
function complete(S, line) {
  if (S.psql || S.nsup) {
    const words = ['SELECT', 'FROM', 'WHERE', 'pg_stat_replication', 'pg_replication_slots', 'pg_stat_wal_receiver', 'pg_stat_activity', 'pg_database', 'pg_is_in_recovery()', 'pg_current_wal_lsn()', 'pg_last_wal_replay_lsn()', 'pg_last_wal_receive_lsn()', 'pg_last_xact_replay_timestamp()', 'pg_wal_lsn_diff(', 'pg_promote()', 'pg_reload_conf()', 'ALTER SYSTEM SET', 'ALTER DATABASE', 'ALLOW_CONNECTIONS', 'max_slot_wal_keep_size', 'update add', 'update delete', 'server', 'zone', 'send', 'show', 'answer', 'billetterie.aurora-sport.fr', 'api.aurora-sport.fr'];
    const m = /(\S*)$/.exec(line); const w = m[1]; if (!w) return null;
    const c = words.filter(x => x.toLowerCase().startsWith(w.toLowerCase())); return c.length === 1 ? line.slice(0, line.length - w.length) + c[0] + ' ' : null;
  }
  let parts = line.split(/\s+/); const last = parts[parts.length - 1];
  if (parts[0] === 'sudo') { let i = 1; while (i < parts.length - 1 && parts[i].startsWith('-')) i += parts[i] === '-u' || parts[i] === '-iu' ? 2 : 1; if (i <= parts.length - 1) parts = parts.slice(i); }
  if (parts.length === 1 && parts[0] !== last) parts = [last];
  const prev = parts[parts.length - 2];
  let cands;
  if (parts.length === 1) cands = Object.keys(CMDS).concat([B.PGBIN + '/pg_ctl', B.PGBIN + '/pg_controldata', B.PGBIN + '/pg_rewind']);
  else if (prev === 'systemctl' || (parts[0] === 'systemctl' && parts.length === 2)) cands = ['status', 'start', 'stop', 'restart', 'reload', 'enable', 'disable', 'is-active', 'is-enabled'];
  else if (parts.includes('systemctl') || parts.includes('journalctl') || prev === '-u') cands = Object.keys(S.L.h[host(S)].svc || {});
  else if (parts[0] === 'ssh' || prev === '-h') cands = Object.keys(B.HOSTS).filter(h => h !== 'web01').concat(Object.values(B.HOSTS).map(h => h.ip));
  else if (parts[0] === 'dig' && last.startsWith('@')) cands = ['@ns1.aurora-sport.fr', '@ns2.aurora-sport.fr', '@10.60.0.53', '@9.9.9.9'];
  else if (parts[0] === 'dig' || parts[0] === 'curl' || parts[0] === 'host') cands = ['billetterie.aurora-sport.fr', 'api.aurora-sport.fr', 'https://billetterie.aurora-sport.fr/api/health', 'https://api.aurora-sport.fr/psp/ping', '+short', '+noall', '+answer', 'SOA'];
  else {
    const fs = genFiles(S.L, host(S), cur(S).user); const base = last.includes('/') ? last.slice(0, last.lastIndexOf('/') + 1) : '';
    const dir = resolvePath(S, base || '.');
    cands = Object.keys(fs).filter(k => dirOf(k) === dir && k !== dir).map(k => base + k.split('/').pop() + (fs[k].dir ? '/' : ''));
  }
  const hits = cands.filter(c => c.startsWith(last));
  if (!hits.length) return null;
  let common = hits[0]; for (const h of hits) { let i = 0; while (i < common.length && common[i] === h[i]) i++; common = common.slice(0, i); }
  if (common.length <= last.length && hits.length > 1) return null;
  return line.slice(0, line.length - last.length) + common + (hits.length === 1 && !common.endsWith('/') ? ' ' : '');
}

/* ====================================================================== Topologie */
function drawTopo(svg, lab, L, sel, ROUTER, esc) {
  const e = esc || (s => String(s));
  const routers = Object.keys(lab.routers || {});
  const pos = { 'sql-bil01': [150, 150], web01: [150, 240], 'sql-bil02': [470, 90], 'sql-rec01': [470, 190], 'web-sec01': [620, 90], 'web-sec02': [620, 190], 'adm-sec01': [545, 260] };
  const node = n => {
    const [x, y] = pos[n]; const h = L.h[n]; const up = h && h.up;
    const role = h.pg ? (h.pg.running ? (h.pg.role === 'standby' ? 'standby' : 'primaire') : 'arrêté') : h.ka ? (h.ka.state === 'MASTER' ? 'VRRP maître' : h.ka.state === 'FAULT' ? 'VRRP en faute' : h.ka.state === 'BACKUP' ? 'VRRP secours' : 'keepalived arrêté') : 'admin';
    const clickable = routers.includes(n);
    return `<g class="bc-tn${clickable ? ' bc-tn-click' : ''}${sel === n ? ' bc-tn-sel' : ''}${up ? '' : ' bc-tn-down'}"${clickable ? ` data-r="${n}" tabindex="0" role="button" aria-label="Ouvrir le terminal de ${n}"` : ''}><rect x="${x - 58}" y="${y - 22}" width="116" height="44" rx="8"/><text x="${x}" y="${y - 3}" text-anchor="middle" class="bc-tn-name">${e(n)}</text><text x="${x}" y="${y + 13}" text-anchor="middle" class="bc-tn-role">${e(up ? role : 'injoignable')}</text></g>`;
  };
  const st = B.infraSummary(L);
  const link = (a, b, cls) => { const [x1, y1] = pos[a], [x2, y2] = pos[b]; return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${cls}"/>`; };
  svg.innerHTML = `<rect x="40" y="40" width="230" height="240" rx="14" class="bc-site${L.h['sql-bil01'].up ? '' : ' bc-site-down'}"/><text x="56" y="62" class="bc-site-l">Siège · Paris</text>` +
    `<rect x="380" y="40" width="340" height="250" rx="14" class="bc-site"/><text x="396" y="62" class="bc-site-l">Secours · Ondalis Saint-Denis</text>` +
    link('sql-bil01', 'sql-bil02', st.streaming ? 'bc-l bc-l-ok' : 'bc-l bc-l-ko') +
    `<text x="310" y="112" text-anchor="middle" class="bc-l-t">${st.streaming ? 'réplication en continu' : 'réplication interrompue'}</text>` +
    `<circle cx="620" cy="140" r="9" class="bc-vip${st.vip.length === 1 ? '' : ' bc-vip-ko'}"/><text x="636" y="144" class="bc-l-t">VIP ${B.VIP}${st.vip.length > 1 ? ' (double maître)' : ''}</text>` +
    Object.keys(pos).map(node).join('') +
    `<text x="40" y="22" class="bc-l-t">DNS public billetterie → ${e(st.billetterie ? st.billetterie.ips.join(', ') : '—')} (TTL ${st.billetterie ? st.billetterie.ttl : '—'} s)</text>`;
}

/* ====================================================================== Adaptateur G.ENGINE */
G.ENGINE = {
  api: B,
  createLab(spec) {
    const L = B.base(spec.n);
    if (spec.setup) spec.setup(L, B);
    L.ev = []; L.seen = {}; L.R = {}; L.ui = { route: spec.route || 'home' };
    L.spec = spec.id;
    return L;
  },
  snapshot: L => JSON.stringify(L),
  restore(spec, snap) { const L = typeof snap === 'string' ? JSON.parse(snap) : B.clone(snap); return L; },
  session(L, name) {
    L.R[name] ||= { out: [] };
    return { L, name, stack: [{ host: name, user: 'quentin', cwd: HOME }], vars: { HOME, USER: 'quentin', PATH: '/usr/local/bin:/usr/bin:/bin' }, history: [], status: 0, pending: null, psql: null, nsup: null, cost: 1 };
  },
  prompt(S) {
    if (S.pending) return '> ';
    if (S.psql) return psqlPrompt(S);
    if (S.nsup) return '> ';
    const c = cur(S); const home = c.user === 'postgres' ? '/var/lib/postgresql' : c.user === 'root' ? '/root' : HOME;
    const p = c.cwd === home ? '~' : c.cwd.startsWith(home + '/') ? '~' + c.cwd.slice(home.length) : c.cwd;
    return `${c.user}@${c.host}:${p}${c.user === 'root' ? '#' : '$'} `;
  },
  exec(S, line) {
    const r = execute(S, line);
    if (S.psql && r.ask === undefined) { /* psql garde la main : l'invite est donnée par prompt() */ }
    return r;
  },
  complete,
  help: () => 'Tape help, ou man COMMANDE.',
  noHelpKey: true,
  classify(line) {
    if (/^(FATAL|ERROR|PANIC)|error|failed|denied|refused|not found|timed out|Timeout was reached|Unreachable|No route|REFUSED|NOTAUTH|cannot|does not exist|Unknown keyword|Missing '}'|inactive \(dead\)|Bad Gateway|Service Unavailable/i.test(line)) return 'err';
    if (/accepting connections|server promoted|base backup completed|Done!|no rewind required|streaming|Entering MASTER STATE|HTTP\/2 200|"status":"ok"|active \(running\)|ALTER SYSTEM|ALTER DATABASE|^CHECKPOINT$/.test(line)) return 'okk';
    if (/^;|^\s*\(\d+ rows?\)$|^-\[ RECORD|^-+\+|^real\t|^user\t|^sys\t/.test(line)) return 'sys';
    if (/Entering (BACKUP|FAULT) STATE|WARNING|HINT|DETAIL/.test(line)) return 'chg';
    return null;
  },
  tabInfo(L, r) {
    const x = L.h[r]; if (!x) return { ok: false, label: r };
    if (!x.up) return { ok: false, label: `${r} · injoignable` };
    if (x.pg) return { ok: x.pg.running, label: `${r} · ${x.pg.running ? (x.pg.role === 'standby' ? 'PostgreSQL standby' : 'PostgreSQL primaire') : 'PostgreSQL arrêté'}` };
    if (x.ka) return { ok: x.ka.state === 'MASTER' || x.ka.state === 'BACKUP', label: `${r} · VRRP ${x.ka.state === 'STOP' ? 'arrêté' : x.ka.state}` };
    return { ok: true, label: `${r} · ${B.HOSTS[r].label}` };
  },
  drawTopo,
  legend: '<span class="bc-leg"><b>Siège</b> : primaire sql-bil01. <b>Secours Ondalis</b> : réplique sql-bil02, recette sql-rec01, frontaux web-sec01/02 (VIP keepalived), poste adm-sec01. Clique un serveur pour ouvrir son terminal.</span>',
  consoles(L) {
    if (!B.mount) return [];
    return [{ id: 'bcm', label: 'Continuité Aurora', url: 'continuite.aurora.local/' + (L.ui.route || 'home'), icon: 'shield', mount: (el, ctx) => B.mount(el, ctx) }];
  },
};
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime · Mener un projet d'infra — interpréteur bash du bastion d'Aurora et adaptateur window.ENGINE.
   Un seul onglet de terminal (bastion) ; ssh ouvre une session sur les autres hôtes (pile de sessions), ssh hôte 'commande'
   exécute à distance. Commandes réelles : dig, nsupdate, curl, ssh, rsync, scp, systemctl, journalctl, ss, psql, pg_dump,
   pg_restore, createuser, createdb, dropdb, vacuumdb, pg_isready, pg_lsclusters, qm, sha256sum, tee, sleep, time…
   Chaque commande fait avancer l'horloge simulée (PJ.advance) : une restauration de 9 minutes dure 9 minutes. */
(function (G) {
'use strict';
const PJ = G.PJ; if (!PJ) throw new Error('project : sim.js doit être chargé avant engine.js');
const TM = PJ.TM, U = PJ.util;
const HOME = '/home/quentin';
const fail = (m, code = 1) => { const e = new Error(m); e.sh = true; e.code = code; throw e; };
const num = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
// format coreutils -h : une décimale sous 10, entier au-delà, toujours arrondi au-dessus (59G, 2.2G, 412K)
const hu = (v, u) => { const d = Math.ceil(v * 10) / 10; return d < 10 ? d.toFixed(1) + u : Math.ceil(v) + u; };
const human = b => b >= 1e12 ? hu(b / 1099511627776, 'T') : b >= 1e9 ? hu(b / 1073741824, 'G') : b >= 1e6 ? hu(b / 1048576, 'M') : b >= 1e3 ? hu(b / 1024, 'K') : b + '';
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);

// ===================================================================== système de fichiers (statique dérivé de l'état + fichiers créés)
const DIRS = {
  all: ['/', '/etc', '/home', HOME, '/tmp', '/var', '/var/log', '/srv', '/srv/migration', '/usr', '/usr/bin', '/var/tmp'],
  bastion: ['/etc/nsupdate'],
  app: ['/etc/billetterie', '/etc/nginx', '/etc/nginx/sites-enabled', '/srv/billetterie', '/srv/billetterie/media', '/opt/billetterie'],
  db: ['/etc/postgresql', '/etc/postgresql/16', '/etc/postgresql/16/main', '/var/lib/postgresql', '/var/lib/postgresql/16', '/var/lib/postgresql/16/main', '/var/run/postgresql'],
  pve: ['/etc/pve', '/etc/pve/qemu-server'],
};
const roleOf = h => (PJ.HOSTS[h] || {}).role;
function dirsOf(L, h) { const r = roleOf(h); return DIRS.all.concat(DIRS[r === 'admin' ? 'bastion' : r] || []).concat(r === 'app' && L.w.h[h].media.nested ? ['/srv/billetterie/media/media'] : []); }
function nginxConf() {
  return `geo $recette {\n    default        0;\n    10.0.0.0/24    1;   # réseau d'administration (bastion, poste de recette)\n}\nmap $recette $maint_state { 0 "on"; 1 "bypass"; }\n\nserver {\n    listen 443 ssl http2;\n    server_name billetterie.aurora-sport.fr;\n    ssl_certificate     /etc/ssl/aurora/billetterie.fullchain.pem;\n    ssl_certificate_key /etc/ssl/aurora/billetterie.key;\n\n    set $maint 0;\n    if (-f /srv/billetterie/maintenance.on) { set $maint 1; }\n    if ($recette) { set $maint 0; }\n    if ($maint) { return 503; }\n    error_page 503 /maintenance.html;\n    add_header X-Served-By $hostname always;\n\n    location / {\n        proxy_pass http://unix:/run/billetterie/gunicorn.sock;\n        proxy_set_header Host $host;\n        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\n    }\n}\n`;
}
function staticFiles(L, h) {
  const f = {}; const H = PJ.HOSTS[h]; const r = H.role;
  const F = (p, body, mode = '644', owner = 'root', group = owner, extra = {}) => { f[p] = Object.assign({ body, mode, owner, group }, extra); };
  F('/etc/hostname', h + '\n');
  F('/etc/os-release', `PRETTY_NAME="Debian GNU/Linux 12 (bookworm)"\nNAME="Debian GNU/Linux"\nVERSION_ID="12"\nVERSION="12 (bookworm)"\nVERSION_CODENAME=bookworm\nID=debian\n`);
  F('/etc/resolv.conf', `search aurora.local\nnameserver ${PJ.IP.res}\n`);
  if (r === 'admin') {
    F('/etc/nsupdate/maj-aurora.key', 'key "maj-aurora" {\n\talgorithm hmac-sha256;\n\tsecret "q3V0b2tlbi1kZS1tYWotYXVyb3JhLTIwMjctMDE=";\n};\n', '640', 'root', 'dnsadmin');
    F(HOME + '/LISEZMOI-bascule.txt', [
      'Projet BIL-DC : transfert de la billetterie (stade) vers le datacenter Ondalis',
      '',
      'Ancien site  : bil-app01 (10.10.20.11, public 203.0.113.20)  bil-db01 (10.10.20.12)   VM 121/122 sur pve-stade',
      'Nouveau site : bil-app11 (10.30.20.11, public 198.51.100.20, sortie 198.51.100.21)  bil-db11 (10.30.20.12)   VM 221/222 sur pve-dc1',
      'Zone DNS     : aurora-sport.fr, primaire ns1.aurora-sport.fr, secondaire ns2.aurora-sport.fr, clé TSIG ' + PJ.KEYFILE,
      'Résolveur    : 10.0.0.53 (unbound)',
      'Dossier d\'échange des exports : /srv/migration (quentin:postgres, 2775) sur les deux serveurs de base',
      'Mot de passe du rôle PostgreSQL billetterie : coffre KeePass, entrée « BIL-DC / role billetterie »',
      '',
      'Rappels : sudo est délégué sans mot de passe ; les services applicatifs sont billetterie, billetterie-worker',
      'et billetterie-export.timer ; nginx sert une page de maintenance si /srv/billetterie/maintenance.on existe,',
      'sauf pour le réseau d\'administration 10.0.0.0/24 (en-tête x-maintenance: bypass).',
    ].join('\n') + '\n', '644', 'quentin');
  }
  if (r === 'app') {
    const env = PJ.appEnv(L, h);
    F('/etc/billetterie/app.env', Object.entries(env).map(([k, v]) => `${k}=${v}`).join('\n') + '\nDB_PASSWORD=********\nPSP_TOKEN_FILE=/etc/billetterie/psp.token\n', '640', 'root', 'billetterie');
    F('/etc/billetterie/psp.token', PJ.TOKEN + '\n', '640', 'root', 'billetterie');
    F('/etc/nginx/sites-enabled/billetterie', nginxConf());
    if (L.w.h[h].maint) F('/srv/billetterie/maintenance.on', '', '644', 'root');
    F('/srv/billetterie/maintenance.html', '<!doctype html><title>Billetterie Aurora</title><h1>Maintenance en cours</h1><p>Retour prévu à 3 h.</p>\n', '644', 'billetterie');
  }
  if (r === 'db') {
    const pg = L.w.h[h].pg;
    F('/etc/postgresql/16/main/pg_hba.conf', '# PostgreSQL Client Authentication Configuration File\n# TYPE  DATABASE        USER            ADDRESS                 METHOD\n' + pg.hba.join('\n') + '\n', '640', 'postgres');
    F('/etc/postgresql/16/main/postgresql.conf', `data_directory = '/var/lib/postgresql/16/main'\nlisten_addresses = '*'\nport = 5432\nmax_connections = 200\nshared_buffers = 4GB\nssl = on\nlog_line_prefix = '%m [%p] %q%u@%d '\n`, '644', 'postgres');
  }
  if (r === 'pve') for (const [id, v] of Object.entries(L.w.vms[h])) F(`/etc/pve/qemu-server/${id}.conf`, `name: ${v.name}\nmemory: ${v.mem}\ncores: 4\nscsi0: local-lvm:vm-${id}-disk-0,size=${v.disk}G\nnet0: virtio,bridge=vmbr0\n` + v.snaps.map(s => `\n[${s.name}]\ndescription: ${s.desc || ''}\nsnaptime: ${s.t}\n`).join(''), '640', 'root', 'www-data');
  return Object.assign(f, L.w.fs[h] || {});
}
function resolvePath(C, p) {
  p = String(p == null ? '.' : p); if (p === '~' || p.startsWith('~/')) p = HOME + p.slice(1);
  const parts = []; for (const x of (p.startsWith('/') ? p : C.cwd + '/' + p).split('/')) { if (x === '..') parts.pop(); else if (x && x !== '.') parts.push(x); }
  return '/' + parts.join('/');
}
const isRoot = C => C.user === 'root';
function canRead(C, n) { if (isRoot(C) || !n) return true; if (n.owner === C.user) return true; if (n.group === 'postgres' && C.user === 'postgres') return true; if (n.group === 'dnsadmin' && C.user === 'quentin') return true; return +String(n.mode).slice(-1) & 4; }
function canWriteDir(C, dir) { if (isRoot(C)) return true; if (dir === '/tmp' || dir === '/var/tmp' || dir === HOME || dir.startsWith(HOME + '/')) return C.user === 'quentin' || dir.startsWith('/tmp') || dir.startsWith('/var/tmp'); if (dir === '/srv/migration') return C.user === 'quentin' || C.user === 'postgres'; return false; }
function readFile(C, path, cmd) {
  const p = resolvePath(C, path); const fs = staticFiles(C.L, C.host);
  if (dirsOf(C.L, C.host).includes(p)) fail(`${cmd}: ${path}: Is a directory`);
  const n = fs[p]; if (!n) fail(`${cmd}: ${path}: No such file or directory`);
  if (!canRead(C, n)) fail(`${cmd}: ${path}: Permission denied`);
  return n;
}
function writeFile(C, path, body, append, meta) {
  const p = resolvePath(C, path); const dir = p.slice(0, p.lastIndexOf('/')) || '/'; const L = C.L;
  if (p === '/dev/null') return;
  if (C.host === 'bil-db11' || C.host === 'bil-db01') if (p === '/etc/postgresql/16/main/pg_hba.conf') {
    if (!isRoot(C) && C.user !== 'postgres') fail(`${path}: Permission denied`);
    const lines = body.replace(/\n$/, '').split('\n'); const pg = L.w.h[C.host].pg; pg.hba = append ? pg.hba.concat(lines) : lines.filter(x => !/^#/.test(x)); return;
  }
  if (p === '/srv/billetterie/maintenance.on') { if (!isRoot(C)) fail(`${path}: Permission denied`); L.w.h[C.host].maint = true; return; }
  if (!dirsOf(L, C.host).includes(dir)) fail(`${path}: No such file or directory`);
  const fs = L.w.fs[C.host]; const old = fs[p];
  if (old ? (!isRoot(C) && old.owner !== C.user && !(old.group === 'postgres' && C.user !== 'root')) : !canWriteDir(C, dir)) fail(`${path}: Permission denied`);
  const m = /^PGDMP:(D\d+)/.exec(body);
  fs[p] = Object.assign({ body: (append && old ? old.body : '') + body, mode: '644', owner: C.user, group: dir === '/srv/migration' ? 'postgres' : C.user, t: L.w.t }, m ? { dump: m[1], size: L.w.dumps[m[1]].size } : {}, meta || {});
}

// ===================================================================== analyse de la ligne (guillemets, $VAR, $(...), opérateurs)
function lex(S, line, frame) {
  const toks = []; let w = '', has = false, q = null, i = 0;
  const push = () => { if (has) toks.push({ w }); w = ''; has = false; };
  while (i < line.length) {
    const c = line[i];
    if (q === "'") { if (c === "'") q = null; else w += c; i++; continue; }
    if (c === '\\' && q === '"') { const n = line[i + 1]; if ('"\\$`'.includes(n)) { w += n; i += 2; } else { w += c; i++; } continue; }
    if (c === '\\' && !q) { if (i + 1 < line.length) w += line[i + 1]; has = true; i += 2; continue; }
    if (c === '$' && line[i + 1] === '(') {
      let d = 1, j = i + 2, qq = null; for (; j < line.length; j++) { const x = line[j]; if (qq) { if (x === qq) qq = null; continue; } if (x === '"' || x === "'") qq = x; else if (x === '(') d++; else if (x === ')' && --d === 0) break; }
      if (d) fail('bash: syntax error: unexpected end of file', 2);
      const r = run(S, line.slice(i + 2, j), frame, true); w += r.out.replace(/\n+$/, ''); has = true; i = j + 1; continue;
    }
    if (c === '$' && /[A-Za-z_{?]/.test(line[i + 1] || '')) {
      let m = /^\$\{([A-Za-z_][A-Za-z0-9_]*)\}/.exec(line.slice(i)) || /^\$([A-Za-z_][A-Za-z0-9_]*|\?)/.exec(line.slice(i));
      if (m) { const k = m[1]; w += k === '?' ? String(S.status) : (S.vars[k] != null ? S.vars[k] : k === 'HOME' ? HOME : k === 'USER' ? frame.user : k === 'PWD' ? frame.cwd : k === 'HOSTNAME' ? frame.host : ''); has = true; i += m[0].length; continue; }
    }
    if (q === '"') { if (c === '"') q = null; else w += c; i++; continue; }
    if (c === '"' || c === "'") { q = c; has = true; i++; continue; }
    if (c === '#' && !has) break;
    if (/\s/.test(c)) { push(); i++; continue; }
    const op = ['2>&1', '2>>', '2>', '&&', '||', '>>', '>', '<', '|', ';', '&'].find(o => line.startsWith(o, i));
    if (op) { push(); toks.push({ op }); i += op.length; continue; }
    w += c; has = true; i++;
  }
  if (q) fail(`bash: unexpected EOF while looking for matching \`${q}'`, 2);
  push(); return toks;
}
function parse(toks) {
  const seq = []; let pipe = [], cmd = { argv: [], red: [] };
  const endCmd = () => { if (cmd.argv.length || cmd.red.length) pipe.push(cmd); else if (pipe.length) fail("bash: syntax error near unexpected token `|'", 2); cmd = { argv: [], red: [] }; };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.w != null) { cmd.argv.push(t.w); continue; }
    if (['>', '>>', '<', '2>', '2>>'].includes(t.op)) { const n = toks[++i]; if (!n || n.w == null) fail("bash: syntax error near unexpected token `newline'", 2); cmd.red.push({ op: t.op, f: n.w }); continue; }
    if (t.op === '2>&1') { cmd.red.push({ op: '2>&1' }); continue; }
    if (t.op === '|') { endCmd(); continue; }
    endCmd(); if (pipe.length) seq.push({ pipe, op: t.op }); else if (t.op !== ';') fail(`bash: syntax error near unexpected token \`${t.op}'`, 2); pipe = [];
  }
  endCmd(); if (pipe.length) seq.push({ pipe, op: null });
  return seq;
}
// exécute une ligne complète dans le contexte frame ; renvoie { out, code }
function run(S, line, frame, sub) {
  frame = frame || S.stack[S.stack.length - 1];
  const seq = parse(lex(S, line, frame)); let out = '', code = 0, skip = false;
  for (const it of seq) {
    if (!skip) {
      let stdin = null, errs = '';
      for (let k = 0; k < it.pipe.length; k++) {
        const cmd = it.pipe[k]; const C = { S, L: S.L, host: frame.host, user: frame.user, cwd: frame.cwd, frame, piped: k < it.pipe.length - 1, red: cmd.red };
        let r; try { r = cmdRun(C, cmd.argv.slice(), stdin); } catch (e) { if (!e.sh) { console.error(e); r = { err: 'bash: erreur interne du simulateur', code: 1 }; } else r = { err: e.message, code: e.code }; }
        r = r || {}; let o = r.out || '', er = r.err || '';
        for (const rd of cmd.red) {
          try {
            if (rd.op === '2>&1') { o += er ? (o && !o.endsWith('\n') ? '\n' : '') + er : ''; er = ''; }
            else if (rd.op === '>' || rd.op === '>>') { writeFile(C, rd.f, o && !o.endsWith('\n') ? o + '\n' : o, rd.op === '>>'); o = ''; }
            else if (rd.op === '2>' || rd.op === '2>>') { if (rd.f !== '/dev/null') writeFile(C, rd.f, er + '\n', rd.op === '2>>'); er = ''; }
          } catch (e) { if (!e.sh) throw e; er = 'bash: ' + e.message; r.code = 1; }
        }
        if (er) errs += er.replace(/\n?$/, '\n');
        stdin = o; code = r.code || 0;
      }
      out += errs + (stdin ? stdin.replace(/\n?$/, '\n') : ''); S.status = code;
    }
    skip = (it.op === '&&' && S.status !== 0) || (it.op === '||' && S.status === 0) ? true : (it.op === '&&' || it.op === '||') ? false : false;
    if (it.op === ';' || it.op === null) skip = false;
  }
  return { out, code };
}

// ===================================================================== commandes
const CMDS = {};
const MAN = {};
function def(name, man, fn) { CMDS[name] = fn; MAN[name] = man; }
const flags = (args, spec) => { // spec : { 'n': 1 (prend une valeur) | 0 } ; renvoie { f, pos }
  const f = {}, pos = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--') { pos.push(...args.slice(i + 1)); break; }
    if (/^--[^=]+=/.test(a)) { const [k, v] = a.slice(2).split(/=(.*)/s); f[k] = v; continue; }
    if (a.startsWith('--')) { const k = a.slice(2); if (spec[k] === 1) f[k] = args[++i]; else f[k] = true; continue; }
    if (/^-[A-Za-z0-9]/.test(a) && !/^-\d+$/.test(a)) { for (let j = 1; j < a.length; j++) { const k = a[j]; if (spec[k] === 1) { f[k] = a.slice(j + 1) || args[++i]; break; } f[k] = true; } continue; }
    pos.push(a);
  }
  return { f, pos };
};
function cmdRun(C, argv, stdin) {
  if (!argv.length) return {};
  // affectations NAME=valeur
  if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(argv[0]) && argv.length === 1) { const [k, v] = argv[0].split(/=(.*)/s); C.S.vars[k] = v; return {}; }
  const name = argv[0]; const fn = CMDS[name];
  if (!fn) {
    if (['vi', 'vim', 'nano', 'emacs', 'less', 'more', 'top', 'htop', 'watch'].includes(name)) fail(`${name} : programme plein écran non disponible dans ce terminal simulé (utilise cat, tee, head ou tail).`, 1);
    fail(`bash: ${name}: command not found`, 127);
  }
  return fn(C, argv.slice(1), stdin);
}
const out = s => ({ out: s });

// ---------------------------------------------------------------- shell et confort
def('help', 'help — liste des commandes du laboratoire', () => out('Commandes disponibles (man COMMANDE pour la syntaxe) :\n' + Object.keys(MAN).sort().join('  ') + '\n\nPipes |, redirections > >> 2> 2>&1, &&, ||, ; et $(…) disponibles. Saisie interactive : nsupdate, psql, mots de passe.'));
def('man', 'man COMMANDE — synopsis', (C, a) => { if (!a[0]) fail('What manual page do you want?\nFor example, try \'man man\'.'); if (!MAN[a[0]]) fail(`No manual entry for ${a[0]}`, 16); return out(MAN[a[0]]); });
def('clear', 'clear', (C) => { C.S.clear = true; return {}; });
def('history', 'history [N]', (C, a) => { const h = C.S.hist; const n = +a[0] || h.length; return out(h.slice(-n).map((l, i) => lpad(h.length - Math.min(n, h.length) + i + 1, 5) + '  ' + l).join('\n')); });
def('echo', 'echo [-n] [-e] TEXTE', (C, a) => { let n = false, e = false; while (a[0] === '-n' || a[0] === '-e') { if (a.shift() === '-n') n = true; else e = true; } let s = a.join(' '); if (e) s = s.replace(/\\n/g, '\n').replace(/\\t/g, '\t'); return out(s + (n ? '' : '\n')); });
def('true', 'true', () => ({})); def('false', 'false', () => ({ code: 1 }));
def('export', 'export NOM=VALEUR', (C, a) => { for (const x of a) { const [k, v] = x.split(/=(.*)/s); if (v != null) C.S.vars[k] = v; } return {}; });
def('pwd', 'pwd', C => out(C.cwd + '\n'));
def('cd', 'cd [DOSSIER]', (C, a) => { const p = resolvePath(C, a[0] || '~'); if (!dirsOf(C.L, C.host).includes(p)) fail(`bash: cd: ${a[0]}: No such file or directory`); if ((p.startsWith('/srv/billetterie') || p.startsWith('/var/lib/postgresql')) && !isRoot(C) && C.user !== 'postgres') fail(`bash: cd: ${a[0]}: Permission denied`); C.frame.cwd = p; return {}; });
def('whoami', 'whoami', C => out(C.user + '\n'));
def('id', 'id [UTILISATEUR]', (C, a) => { const u = a[0] || C.user; const m = { root: 'uid=0(root) gid=0(root) groups=0(root)', quentin: 'uid=1000(quentin) gid=1000(quentin) groups=1000(quentin),27(sudo),' + (C.host === 'bastion' ? '1201(dnsadmin)' : '1300(postgres-ops)'), postgres: 'uid=106(postgres) gid=114(postgres) groups=114(postgres),110(ssl-cert)', billetterie: 'uid=998(billetterie) gid=998(billetterie) groups=998(billetterie)' }; if (!m[u]) fail(`id: '${u}': no such user`); return out(m[u] + '\n'); });
def('hostname', 'hostname [-I|-f]', (C, a) => out((a[0] === '-I' ? PJ.HOSTS[C.host].ip + ' ' : a[0] === '-f' ? C.host + '.aurora.local' : C.host) + '\n'));
def('uname', 'uname [-a|-r]', (C, a) => out(a[0] === '-r' ? PJ.HOSTS[C.host].kernel + '\n' : a[0] === '-a' ? `Linux ${C.host} ${PJ.HOSTS[C.host].kernel} #1 SMP PREEMPT_DYNAMIC Debian x86_64 GNU/Linux\n` : 'Linux\n'));
def('date', 'date [+FORMAT] [-I] [-u]', (C, a) => {
  const t = C.L.w.t; const f = a.find(x => x.startsWith('+'));
  if (a.includes('-I') || a.includes('--iso-8601')) return out(TM.iso(t) + '\n');
  if (f) { const [Y, M, Dd] = TM.iso(t).split('-'); const [h, m, s] = TM.hms(t).split(':'); return out(f.slice(1).replace(/%F/g, TM.iso(t)).replace(/%T/g, TM.hms(t)).replace(/%Y/g, Y).replace(/%m/g, M).replace(/%d/g, Dd).replace(/%H/g, h).replace(/%M/g, m).replace(/%S/g, s).replace(/%s/g, String(Math.floor(1798761600 + t))) + '\n'); }
  return out(TM.unix(t) + '\n');
});
def('sleep', 'sleep SECONDES (fait avancer l\'horloge simulée, 3600 s au plus)', (C, a) => { const m = /^(\d+(?:\.\d+)?)([smh]?)$/.exec(a[0] || ''); if (!m) fail(a[0] ? `sleep: invalid time interval '${a[0]}'` : 'sleep: missing operand\nTry \'sleep --help\' for more information.'); const s = +m[1] * ({ '': 1, s: 1, m: 60, h: 3600 })[m[2]]; if (s > 3600) fail('sleep : 3600 secondes au plus dans le laboratoire (découpe l\'attente).'); spend(C, s); return {}; });
def('uptime', 'uptime', C => out(` ${TM.hms(C.L.w.t)} up 22 days,  3:41,  1 user,  load average: 0.21, 0.18, 0.12\n`));
def('time', 'time COMMANDE — mesure la durée réelle', (C, a) => {
  const t0 = C.L.w.t; const r = cmdRun(Object.assign({}, C, { piped: false }), a, null) || {}; const d = Math.max(0.05, C.L.w.t - t0 + 0.3);
  const fm = s => `${Math.floor(s / 60)}m${(s % 60).toFixed(3)}s`;
  return { out: r.out, err: (r.err ? r.err.replace(/\n?$/, '\n') : '') + `\nreal\t${fm(d)}\nuser\t${fm(d * 0.06)}\nsys\t${fm(d * 0.015)}`, code: r.code };
});
function spend(C, sec) { PJ.advance(C.L, sec); }

// ---------------------------------------------------------------- fichiers et filtres
def('ls', 'ls [-l] [-a] [-h] [-d] [CHEMIN]', (C, a) => {
  const { f, pos } = flags(a, {}); const p = resolvePath(C, pos[0] || '.'); const fs = staticFiles(C.L, C.host); const dirs = dirsOf(C.L, C.host);
  const long = f.l; const mk = (name, n, dir) => long ? `${dir ? 'd' : '-'}${mode(n.mode || (dir ? '755' : '644'))} 1 ${pad(n.owner || 'root', 8)} ${pad(n.group || n.owner || 'root', 8)} ${lpad(f.h ? human(n.size || (n.body || '').length) : (n.size || (n.body || '').length), f.h ? 5 : 10)} ${monthDay(C.L, n.t)} ${name}` : name;
  if (!dirs.includes(p)) { const n = fs[p]; if (!n) fail(`ls: cannot access '${pos[0]}': No such file or directory`, 2); return out(mk(pos[0], n, false) + '\n'); }
  if (p === '/var/lib/postgresql/16/main' && !isRoot(C)) fail(`ls: cannot open directory '${pos[0] || p}': Permission denied`, 2); // 700 postgres:postgres
  if (p === '/var/lib/postgresql/16/main') { const n = { mode: '700', owner: 'postgres', size: 4096 }; const ds = ['base', 'global', 'pg_commit_ts', 'pg_dynshmem', 'pg_logical', 'pg_multixact', 'pg_notify', 'pg_replslot', 'pg_serial', 'pg_snapshots', 'pg_stat', 'pg_stat_tmp', 'pg_subtrans', 'pg_tblspc', 'pg_twophase', 'pg_wal', 'pg_xact']; return out((long ? 'total 84\n' : '') + ds.map(x => mk(x, n, true)).concat([mk('PG_VERSION', { mode: '600', owner: 'postgres', size: 3 }, false), mk('postgresql.auto.conf', { mode: '600', owner: 'postgres', size: 88 }, false), mk('postmaster.opts', { mode: '600', owner: 'postgres', size: 130 }, false), mk('postmaster.pid', { mode: '600', owner: 'postgres', size: 108 }, false)]).join(long ? '\n' : '  ') + '\n'); }
  if (/^\/srv\/billetterie/.test(p) && !isRoot(C)) fail(`ls: cannot open directory '${pos[0] || p}': Permission denied`, 2);
  if (p === '/srv/billetterie/media') { const m = C.L.w.h[C.host].media; const names = PJ.mediaN(m) ? ['2024', '2025', '2026', '2027'] : []; if (m.nested) names.push('media'); const n = { owner: 'billetterie', group: 'billetterie', mode: '750', size: 4096 }; return out(names.length ? (long ? `total ${Math.round(PJ.mediaFiles(C.L, C.host) * 341000 / 1024)}\n` : '') + names.map(x => mk(x, n, true)).join(long ? '\n' : '  ') + '\n' : ''); }
  if (f.d) return out(mk(pos[0] || '.', { mode: '755', owner: 'root' }, true) + '\n');
  const kids = new Set(); const items = [];
  for (const d of dirs) if (d !== p && d.startsWith(p === '/' ? '/' : p + '/') && !d.slice(p.length + 1).includes('/')) { const nm = d.split('/').pop(); if (!kids.has(nm)) { kids.add(nm); items.push([nm, { mode: d === '/srv/migration' ? '2775' : d === '/srv/billetterie' ? '750' : d === '/tmp' ? '1777' : '755', owner: d === '/srv/migration' || d === HOME ? 'quentin' : d.startsWith('/srv/billetterie') ? 'billetterie' : 'root', group: d === '/srv/migration' ? 'postgres' : d === HOME ? 'quentin' : d.startsWith('/srv/billetterie') ? 'billetterie' : 'root', size: 4096 }, true]); } }
  for (const [k, n] of Object.entries(fs)) if (k.slice(0, k.lastIndexOf('/') || 1) === p && k !== p) { const nm = k.split('/').pop(); if (!f.a && nm.startsWith('.')) continue; items.push([nm, n, false]); }
  items.sort((x, y) => x[0].localeCompare(y[0]));
  if (!items.length) return {};
  return out((long ? `total ${items.length * 4}\n` : '') + items.map(([nm, n, d]) => mk(nm, n, d)).join(long ? '\n' : '  ') + '\n');
});
const mode = m => { m = String(m).slice(-3); return m.split('').map(v => (v & 4 ? 'r' : '-') + (v & 2 ? 'w' : '-') + (v & 1 ? 'x' : '-')).join(''); };
function monthDay(L, t) { const d = TM.jrn(t != null ? t : L.w.t - 86400 * 3).split(' '); return `${d[0]} ${lpad(+d[1], 2)} ${d[2].slice(0, 5)}`; }
def('cat', 'cat FICHIER…', (C, a, stdin) => { if (!a.length) return out(stdin || ''); let s = ''; for (const p of a) { const n = readFile(C, p, 'cat'); s += n.dump ? 'PGDMP\u0001\u000f\u0000\u0004\b\u0001\u0001\u0001\u0000\u0000\u0000\u0000\u0004\u0000\u0000\u0000billetterie…\n' : n.body; } return out(s); });
const lines = s => String(s || '').replace(/\n$/, '').split('\n');
function inputOf(C, a, stdin, cmd) { if (a.length) return a.map(p => readFile(C, p, cmd).body).join(''); return stdin || ''; }
def('head', 'head [-n N] [FICHIER]', (C, a, stdin) => { const { f, pos } = flags(a, { n: 1 }); const n = +(f.n || (a.find(x => /^-\d+$/.test(x)) || '-10').slice(1)) || 10; const s = inputOf(C, pos.filter(x => !/^-\d+$/.test(x)), stdin, 'head'); return out(s ? lines(s).slice(0, n).join('\n') + '\n' : ''); });
def('tail', 'tail [-n N] [FICHIER]', (C, a, stdin) => { const { f, pos } = flags(a, { n: 1 }); const n = +(f.n || (a.find(x => /^-\d+$/.test(x)) || '-10').slice(1)) || 10; const s = inputOf(C, pos.filter(x => !/^-\d+$/.test(x)), stdin, 'tail'); return out(s ? lines(s).slice(-n).join('\n') + '\n' : ''); });
def('grep', 'grep [-i] [-v] [-c] [-E] [-n] MOTIF [FICHIER]', (C, a, stdin) => {
  const { f, pos } = flags(a, { e: 1 }); const pat = f.e || pos.shift(); if (pat == null) fail('Usage: grep [OPTION]... PATTERNS [FILE]...', 2);
  let re; try { re = new RegExp(f.E || f.P ? pat : pat.replace(/[.+^${}()[\]\\]/g, m => m === '.' ? '.' : '\\' + m).replace(/\\\\\|/g, '|'), f.i ? 'i' : ''); } catch (e) { fail(`grep: Invalid regular expression`, 2); }
  const s = inputOf(C, pos, stdin, 'grep'); const ls = s ? lines(s) : []; const hit = ls.map((l, i) => [l, i + 1]).filter(([l]) => re.test(l) !== !!f.v);
  if (f.c) return { out: hit.length + '\n', code: hit.length ? 0 : 1 };
  return { out: hit.length ? hit.map(([l, n]) => (f.n ? n + ':' : '') + l).join('\n') + '\n' : '', code: hit.length ? 0 : 1 };
});
def('wc', 'wc [-l] [-c] [-w] [FICHIER]', (C, a, stdin) => { const { f, pos } = flags(a, {}); const s = stdin && stdin.count != null ? stdin : inputOf(C, pos, stdin, 'wc'); const nl = typeof s === 'object' ? s.count : (s.match(/\n/g) || []).length; if (f.l) return out(nl + '\n'); if (f.c) return out(String(s).length + '\n'); if (f.w) return out(String(s).split(/\s+/).filter(Boolean).length + '\n'); return out(`${lpad(nl, 7)} ${lpad(String(s).split(/\s+/).filter(Boolean).length, 7)} ${lpad(String(s).length, 7)}\n`); });
def('sort', 'sort [-n] [-r] [-u]', (C, a, stdin) => { const { f, pos } = flags(a, {}); let ls = lines(inputOf(C, pos, stdin, 'sort')).filter(x => x !== ''); ls.sort(f.n ? (x, y) => parseFloat(x) - parseFloat(y) : (x, y) => x.localeCompare(y)); if (f.r) ls.reverse(); if (f.u) ls = [...new Set(ls)]; return out(ls.length ? ls.join('\n') + '\n' : ''); });
def('tee', 'tee [-a] FICHIER', (C, a, stdin) => { const { f, pos } = flags(a, {}); if (!pos[0]) return out(stdin || ''); try { writeFile(C, pos[0], stdin || '', !!f.a); } catch (e) { if (!e.sh) throw e; return { out: stdin, err: 'tee: ' + e.message, code: 1 }; } return out(stdin || ''); });
def('touch', 'touch FICHIER', (C, a) => { for (const p of a) { const r = resolvePath(C, p); const fs = staticFiles(C.L, C.host); if (fs[r]) { if (r === '/srv/billetterie/maintenance.on' && !isRoot(C)) fail(`touch: cannot touch '${p}': Permission denied`); continue; } try { writeFile(C, p, ''); } catch (e) { if (!e.sh) throw e; fail(`touch: cannot touch '${p}': ${/No such/.test(e.message) ? 'No such file or directory' : 'Permission denied'}`); } } return {}; });
def('rm', 'rm [-f] [-r] FICHIER', (C, a) => {
  const { f, pos } = flags(a, {}); if (!pos.length) fail('rm: missing operand');
  for (const p of pos) {
    const r = resolvePath(C, p); const L = C.L;
    if (r === '/srv/billetterie/maintenance.on') { if (!isRoot(C)) fail(`rm: cannot remove '${p}': Permission denied`); if (!L.w.h[C.host].maint) { if (!f.f) fail(`rm: cannot remove '${p}': No such file or directory`); continue; } L.w.h[C.host].maint = false; continue; }
    if (r === '/srv/billetterie/media/media' && roleOf(C.host) === 'app' && L.w.h[C.host].media.nested) { if (!isRoot(C)) fail(`rm: cannot remove '${p}': Permission denied`); if (!f.r) fail(`rm: cannot remove '${p}': Is a directory`); L.w.h[C.host].media.nested = false; continue; }
    if (dirsOf(L, C.host).includes(r)) fail(`rm: cannot remove '${p}': Is a directory`);
    const n = L.w.fs[C.host][r]; if (!n) { if (staticFiles(L, C.host)[r]) fail(`rm: cannot remove '${p}': Permission denied`); if (!f.f) fail(`rm: cannot remove '${p}': No such file or directory`); continue; }
    if (!isRoot(C) && n.owner !== C.user && !(r.startsWith('/srv/migration/') && C.user === 'quentin')) fail(`rm: cannot remove '${p}': Operation not permitted`);
    delete L.w.fs[C.host][r];
  }
  return {};
});
def('sha256sum', 'sha256sum FICHIER…', (C, a) => {
  if (!a.length) fail('sha256sum : lecture sur l\'entrée standard non prise en charge dans le laboratoire');
  let s = ''; for (const p of a) { const n = readFile(C, p, 'sha256sum'); const h = n.dump ? U.hash('dump:' + n.dump) : U.hash(n.body); s += `${h}  ${p}\n`; if (n.dump) { PJ.ev(C.L, 'sha', { host: C.host, dump: n.dump, h }); spend(C, 8); } }
  return out(s);
});
def('df', 'df [-h] [CHEMIN]', (C, a) => {
  const r = roleOf(C.host); const L = C.L; const used = r === 'app' ? PJ.mediaFiles(L, C.host) * 341000 + 6e9 : r === 'db' ? (L.w.h[C.host].pg.dbs.billetterie && L.w.h[C.host].pg.dbs.billetterie.n ? 11.8e9 : 0.1e9) + Object.values(L.w.fs[C.host]).reduce((x, f) => x + (f.size || 0), 0) + 4e9 : 5e9;
  const size = r === 'db' ? 200e9 : r === 'app' ? 120e9 : 40e9; const h = a.includes('-h') ? human : x => Math.round(x / 1024);
  const mnt = r === 'app' ? '/srv' : r === 'db' ? '/var/lib/postgresql' : '/';
  return out(`Filesystem                Size  Used Avail Use% Mounted on\n/dev/sda1                  ${lpad(h(30e9), 4)}  ${lpad(h(3.1e9), 4)}  ${lpad(h(25e9), 4)}  11% /\n/dev/mapper/data-${r || 'sys'}  ${lpad(h(size), 4)}  ${lpad(h(used), 4)}  ${lpad(h(size - used), 4)}  ${lpad(Math.round(100 * used / size), 3)}% ${mnt}\n`);
});
def('du', 'du [-s] [-h] CHEMIN', (C, a) => {
  const { f, pos } = flags(a, {}); const p = resolvePath(C, pos[0] || '.');
  if (p.startsWith('/srv/billetterie')) { if (!isRoot(C)) fail(`du: cannot read directory '${pos[0]}': Permission denied`); const b = PJ.mediaFiles(C.L, C.host) * 341000 * (C.L.w.h[C.host].media.nested ? 2 : 1) + 4096; return out(`${f.h ? human(b) : Math.round(b / 1024)}\t${pos[0]}\n`); }
  const fs = C.L.w.fs[C.host]; const b = Object.entries(fs).filter(([k]) => k.startsWith(p)).reduce((x, [, n]) => x + (n.size || n.body.length), 4096);
  return out(`${f.h ? human(b) : Math.round(b / 1024)}\t${pos[0] || '.'}\n`);
});
def('find', 'find CHEMIN [-type f|d] [-name MOTIF]', (C, a) => {
  const p = resolvePath(C, a[0] || '.');
  if (p.startsWith('/srv/billetterie/media')) { if (!isRoot(C)) fail(`find: '${a[0]}': Permission denied`); const m = C.L.w.h[C.host].media; const n = PJ.mediaFiles(C.L, C.host) + (m.nested ? PJ.mediaN(C.L.w.h['bil-app01'].media) : 0); const sample = n ? ['2027/01/AUR-OLY-2027-C-0613402-1.pdf', '2027/01/AUR-OLY-2027-C-0613402-2.pdf', '2026/12/AUR-NIM-2027-C-0598114-1.pdf'].map(x => p + '/' + x).join('\n') + '\n' : ''; return { out: Object.assign(new String(sample), { count: n }) }; }
  const fs = staticFiles(C.L, C.host); const hits = Object.keys(fs).filter(k => k.startsWith(p === '/' ? '/' : p + '/')).sort(); return out(hits.length ? hits.join('\n') + '\n' : '');
});
def('cp', 'cp SOURCE DESTINATION', (C, a) => { const { pos } = flags(a, {}); if (pos.length !== 2) fail('cp: missing destination file operand'); const n = readFile(C, pos[0], 'cp'); let d = resolvePath(C, pos[1]); if (dirsOf(C.L, C.host).includes(d)) d = d + '/' + pos[0].split('/').pop(); try { writeFile(C, d, n.body, false, n.dump ? { dump: n.dump, size: n.size } : null); } catch (e) { if (!e.sh) throw e; fail('cp: cannot create regular file \'' + pos[1] + '\': Permission denied'); } return {}; });
def('mkdir', 'mkdir [-p] DOSSIER', (C, a) => { const { pos } = flags(a, {}); fail(`mkdir: cannot create directory '${pos[0]}': Permission denied`); });
CMDS.mkdir = (C, a) => { const { f, pos } = flags(a, {}); if (!pos.length) fail('mkdir: missing operand'); for (const p of pos) { const r = resolvePath(C, p); if (dirsOf(C.L, C.host).includes(r)) { if (!f.p) fail(`mkdir: cannot create directory '${p}': File exists`); continue; } fail(`mkdir : création de dossiers non prise en charge dans le laboratoire (utilise /srv/migration, /tmp ou ~).`); } return {}; };

// ---------------------------------------------------------------- élévation et sessions distantes
def('sudo', 'sudo [-u UTILISATEUR] [-i] COMMANDE — délégation sans mot de passe dans le laboratoire', (C, a, stdin) => {
  let user = 'root', login = false; while (a[0] && a[0].startsWith('-')) { const x = a.shift(); if (x === '-u') user = a.shift(); else if (/^-iu/.test(x)) { login = true; user = x.slice(3) || a.shift(); } else if (x === '-i' || x === '-s') login = true; else if (x.startsWith('-u')) user = x.slice(2); else fail(`sudo: invalid option -- '${x.replace(/^-+/, '')}'`); }
  if (!['root', 'postgres', 'billetterie', 'quentin'].includes(user)) fail(`sudo: unknown user ${user}\nsudo: error initializing audit plugin sudoers_audit`);
  if (user === 'postgres' && roleOf(C.host) !== 'db') fail('sudo: unknown user postgres\nsudo: error initializing audit plugin sudoers_audit');
  if (!a.length) { if (!login) fail('usage: sudo -h | -K | -k | -V\nusage: sudo [-u user] [-i | -s] [command [arg ...]]'); C.S.stack.push({ host: C.host, user, cwd: user === 'root' ? '/root' : user === 'postgres' ? '/var/lib/postgresql' : HOME }); return {}; }
  return cmdRun(Object.assign({}, C, { user }), a, stdin);
});
const MOTD = (L, h) => `Linux ${h} ${PJ.HOSTS[h].kernel} #1 SMP PREEMPT_DYNAMIC Debian x86_64\n\nThe programs included with the Debian GNU/Linux system are free software.\nLast login: ${TM.unix(L.w.t - 86400 * 2 - 3123)} from 10.0.0.5`;
def('ssh', 'ssh [UTILISATEUR@]HÔTE [COMMANDE]', (C, a) => {
  const { f, pos } = flags(a, { p: 1, i: 1, l: 1, o: 1 }); if (!pos.length) fail('usage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] [-B bind_interface] [-b bind_address]\n           destination [command [argument ...]]', 255);
  const dest = pos.shift(); const user = dest.includes('@') ? dest.split('@')[0] : (f.l || 'quentin'); const h = PJ.hostOf(dest);
  if (!h) fail(`ssh: Could not resolve hostname ${dest.replace(/^.*@/, '')}: Name or service not known`, 255);
  if (user !== 'quentin') fail(`${user}@${dest.replace(/^.*@/, '')}: Permission denied (publickey).`, 255);
  if (!C.L.w.h[h].up) fail(`ssh: connect to host ${dest} port 22: No route to host`, 255);
  if (h === C.host) { /* ssh sur soi-même : accepté */ }
  if (pos.length) { const r = run(C.S, pos.join(' '), { host: h, user: 'quentin', cwd: HOME }, true); return { out: r.out, code: r.code }; }
  if (C.S.stack.length > 6) fail('ssh : trop de sessions imbriquées, fais « exit » avant d\'ouvrir une nouvelle connexion.');
  C.S.stack.push({ host: h, user: 'quentin', cwd: HOME, ssh: true }); return out(MOTD(C.L, h) + '\n');
});
function exitCmd(C) { const S = C.S; if (S.stack.length <= 1) return out('Terminal principal du bastion : il reste ouvert (ferme l\'onglet pour quitter).\n'); const fr = S.stack.pop(); return out(fr.ssh ? `logout\nConnection to ${fr.host} closed.\n` : 'logout\n'); }
def('exit', 'exit — ferme la session courante (ssh ou sudo -i)', exitCmd); def('logout', 'logout', exitCmd);
def('scp', 'scp SOURCE [HÔTE:]DESTINATION', (C, a) => { const { pos } = flags(a, { P: 1, i: 1 }); if (pos.length !== 2) fail('usage: scp [-346ABCOpqRrsTv] [-c cipher] [-D sftp_server_path] [-F ssh_config]\n           source ... target'); return copyFile(C, pos[0], pos[1], { scp: true }); });
function endpoint(C, s) { const m = /^(?:([^@:\s]+)@)?([A-Za-z0-9.-]+):(.*)$/.exec(s); if (m && PJ.hostOf(m[2]) !== null) return { host: PJ.hostOf(m[2]), path: m[3] || HOME, remote: true, user: m[1] || 'quentin' }; if (m && !s.startsWith('/')) fail(`ssh: Could not resolve hostname ${m[2]}: Name or service not known\nrsync: connection unexpectedly closed (0 bytes received so far) [sender]`, 255); return { host: C.host, path: s, remote: false, user: C.user }; }
function copyFile(C, src, dst, o) {
  const A = endpoint(C, src), B = endpoint(C, dst); const L = C.L;
  const CA = { L, S: C.S, host: A.host, user: A.remote ? (o.rpath ? 'root' : 'quentin') : C.user, cwd: A.remote ? HOME : C.cwd };
  const CB = { L, S: C.S, host: B.host, user: B.remote ? (o.rpath ? 'root' : 'quentin') : C.user, cwd: B.remote ? HOME : C.cwd };
  let n; try { n = readFile(CA, A.path, o.scp ? 'scp' : 'rsync'); } catch (e) { if (!e.sh) throw e; fail(o.scp ? e.message.replace(/^scp: /, 'scp: ') : `rsync: [sender] link_stat "${A.path}" failed: No such file or directory (2)\nrsync error: some files/attrs were not transferred (see previous errors) (code 23) at main.c(1338) [sender=3.2.7]`, o.scp ? 1 : 23); }
  let dp = resolvePath(CB, B.path); if (dirsOf(L, B.host).includes(dp) || B.path.endsWith('/')) dp = dp.replace(/\/$/, '') + '/' + A.path.split('/').pop();
  try { writeFile(CB, dp, n.body, false, n.dump ? { dump: n.dump, size: n.size } : null); } catch (e) { if (!e.sh) throw e; fail(o.scp ? `scp: ${dp}: Permission denied` : `rsync: [receiver] mkstemp "${dp}" failed: Permission denied (13)\nrsync error: some files/attrs were not transferred (see previous errors) (code 23) at main.c(1338) [sender=3.2.7]`, o.scp ? 1 : 23); }
  const size = n.size || n.body.length; const sec = A.host === B.host ? size / 900e6 : size / 108e6; spend(C, sec);
  if (n.dump) PJ.ev(L, 'copy', { from: A.host, to: B.host, dump: n.dump });
  const name = A.path.split('/').pop();
  if (o.scp) return out(`${pad(name, 38)}100% ${lpad(human(size) + 'B', 7)} ${(size / 1048576 / Math.max(1, sec)).toFixed(1)}MB/s   ${TM.hms(sec).slice(3)}\n`);
  if (o.dry) return out(o.v ? `sending incremental file list\n${name}\n\nsent 74 bytes  received 19 bytes  186.00 bytes/sec\ntotal size is ${num(size)}  speedup is ${num(size / 93)} (DRY RUN)\n` : '');
  return out((o.v ? `sending incremental file list\n${name}\n\n` : '') + (o.stats || o.v ? `sent ${num(size + 412)} bytes  received 35 bytes  ${num(size / sec)} bytes/sec\ntotal size is ${num(size)}  speedup is 1.00\n` : ''));
}
def('rsync', 'rsync [-aHAXvzn] [--delete] [--stats] [--info=progress2|stats2] [--rsync-path="sudo rsync"] SOURCE DESTINATION', (C, a) => {
  const { f, pos } = flags(a, { e: 1, 'rsync-path': 1, info: 1, exclude: 1 }); if (pos.length < 2) fail('rsync  version 3.2.7  protocol version 31\nUsage: rsync [OPTION]... SRC [SRC]... DEST', 1);
  const [src, dst] = pos; const A = endpoint(C, src), B = endpoint(C, dst); const L = C.L;
  const dry = !!(f.n || f['dry-run']); const v = !!f.v; const stats = !!(f.stats || /stats/.test(f.info || '')); const rpath = /sudo\s+rsync/.test(f['rsync-path'] || '');
  const arch = !!f.a; const del = !!(f.delete || f['delete-after'] || f['delete-before'] || f['delete-delay']);
  if (A.remote && B.remote) fail('The source and destination cannot both be remote.\nrsync error: syntax or usage error (code 1) at main.c(1428) [Receiver=3.2.7]');
  const ap = A.remote ? A.path : resolvePath(C, A.path); const bp = B.remote ? B.path : resolvePath(C, B.path);
  const isMedia = /^\/srv\/billetterie\/media\/?$/.test(A.path) || /^\/srv\/billetterie\/media\/?$/.test(ap);
  if (!isMedia) { if (!f.r && !arch && /\/$/.test(A.path)) return out(`skipping directory ${A.path}\n`); return copyFile(C, A.path.startsWith('/') || !A.remote ? (A.remote ? `${A.host}:${A.path}` : A.path) : src, B.remote ? `${B.host}:${B.path}` : B.path, { rpath, v, stats, dry }); }
  if (roleOf(A.host) !== 'app' || roleOf(B.host) !== 'app') fail(`rsync: [Receiver] change_dir#3 "${B.path}" failed: No such file or directory (2)\nrsync error: errors selecting input/output files, dirs (code 3) at main.c(828) [Receiver=3.2.7]`, 3);
  if (A.host === B.host) fail('rsync : source et destination sont sur le même hôte : rien à synchroniser.', 1);
  const sendRoot = A.remote ? rpath : isRoot(C); const recvRoot = B.remote ? rpath : isRoot(C);
  if (!sendRoot) fail(`rsync: [sender] opendir "/srv/billetterie/media/." failed: Permission denied (13)\nrsync error: some files/attrs were not transferred (see previous errors) (code 23) at main.c(1338) [sender=3.2.7]`, 23);
  if (!recvRoot) fail(`rsync: [Receiver] ERROR: cannot stat destination "${B.path}": Permission denied (13)\nrsync error: errors selecting input/output files, dirs (code 3) at main.c(788) [Receiver=3.2.7]`, 3);
  const slash = /\/$/.test(A.path); const dstDir = B.path.replace(/\/$/, '');
  const nested = !slash && dstDir === '/srv/billetterie/media'; const okDst = slash ? dstDir === '/srv/billetterie/media' : (dstDir === '/srv/billetterie/media' || dstDir === '/srv/billetterie');
  if (!okDst) fail(`rsync : destination inattendue « ${B.path} » : les médias vivent dans /srv/billetterie/media/ sur les deux serveurs.`, 1);
  const st = PJ.mediaRsync(L, A.host, B.host, { del, owner: arch || (f.o && f.g), dry, nested });
  const sec = 45 + st.created * 0.008 + st.bytes / 108e6; if (!dry) spend(C, sec); else spend(C, 45);
  if (!dry) PJ.ev(L, 'rsync', { from: A.host, to: B.host, del, created: st.created, deleted: st.deleted, full: st.full });
  let s = '';
  if (v) { s += 'sending incremental file list\n'; if (st.deleted) s += Array.from({ length: Math.min(3, st.deleted) }, (_, i) => `deleting 2026/11/visuel-match-obsolete-${String(i + 1).padStart(2, '0')}.webp\n`).join(''); if (nested) s += 'media/\n'; if (st.created) s += (st.full ? '2024/\n2025/\n2026/\n2027/\n' : '') + `2027/01/AUR-OLY-2027-C-0${613000 + (st.created % 900)}-1.pdf\n` + (st.created > 2 ? `[… ${num(st.created - 1)} autres fichiers, liste abrégée par le simulateur]\n` : ''); s += '\n'; }
  if (/progress2/.test(f.info || '')) s += `${lpad(num(st.bytes), 16)} 100%  ${(st.bytes / 1048576 / Math.max(1, sec)).toFixed(2)}MB/s    ${TM.hms(sec).slice(1)} (xfr#${st.created}, to-chk=0/${num(st.total + 108)})\n`;
  if (stats) s += `\nNumber of files: ${num(st.total + 108)} (reg: ${num(st.total)}, dir: 108)\nNumber of created files: ${num(st.created)}${st.created ? ` (reg: ${num(st.created)})` : ''}\nNumber of deleted files: ${num(st.deleted)}${st.deleted ? ` (reg: ${num(st.deleted)})` : ''}\nNumber of regular files transferred: ${num(st.created)}\nTotal file size: ${num(st.total * 341000)} bytes\nTotal transferred file size: ${num(st.bytes)} bytes\nLiteral data: ${num(dry ? 0 : st.bytes)} bytes\nMatched data: 0 bytes\nFile list size: ${num(st.total * 23)}\nFile list generation time: 0.412 seconds\nFile list transfer time: 0.000 seconds\nTotal bytes sent: ${num(dry ? st.total * 23 : st.bytes + st.total * 23)}\nTotal bytes received: ${num(st.created * 36 + 2048)}\n\n`;
  if (v || stats) s += `sent ${num(dry ? st.total * 23 : st.bytes + st.total * 23)} bytes  received ${num(st.created * 36 + 2048)} bytes  ${num((st.bytes + 1) / sec)} bytes/sec\ntotal size is ${num(st.total * 341000)}  speedup is ${(st.total * 341000 / Math.max(1, st.bytes + st.total * 23)).toFixed(2)}${dry ? ' (DRY RUN)' : ''}\n`;
  if (!st.kept || !v) return out(s);
  return out(s);
});

// ---------------------------------------------------------------- réseau, DNS et HTTP
def('ip', 'ip -br a | ip a | ip r', (C, a) => { const H = PJ.HOSTS[C.host]; if (a.join(' ').match(/\br(oute)?\b/)) return out(`default via ${H.ip.replace(/\.\d+$/, '.1')} dev ens18 onlink\n${H.ip.replace(/\.\d+$/, '.0')}/24 dev ens18 proto kernel scope link src ${H.ip}\n`); if (a.includes('-br')) return out(`lo               UNKNOWN        127.0.0.1/8 ::1/128\nens18            UP             ${H.ip}/24\n`); return out(`1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN\n    inet 127.0.0.1/8 scope host lo\n2: ens18: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP\n    inet ${H.ip}/24 brd ${H.ip.replace(/\.\d+$/, '.255')} scope global ens18\n`); });
function targetIp(C, name) { const h = PJ.hostOf(name); if (h) return { ip: PJ.HOSTS[h].ip, host: h }; if (/^\d+\.\d+\.\d+\.\d+$/.test(name)) return { ip: name }; const r = PJ.resolve(C.L, name); return r.rr && r.rr[0] ? { ip: r.rr[0].a } : null; }
def('ping', 'ping [-c N] HÔTE', (C, a) => { const { f, pos } = flags(a, { c: 1, W: 1, i: 1 }); const n = +(f.c || 4); const t = targetIp(C, pos[0] || ''); if (!pos[0]) fail('ping: usage error: Destination address required', 1); if (!t) fail(`ping: ${pos[0]}: Name or service not known`, 2); const rt = (C.host.endsWith('11') || C.host === 'pve-dc1') === ((t.host || '').endsWith('11') || t.host === 'pve-dc1') ? 0.41 : 6.8; spend(C, n); let s = `PING ${pos[0]} (${t.ip}) 56(84) bytes of data.\n`; for (let i = 1; i <= n; i++) s += `64 bytes from ${t.ip}: icmp_seq=${i} ttl=${t.host ? 63 : 54} time=${(rt + (i % 3) * 0.07).toFixed(2)} ms\n`; return out(s + `\n--- ${pos[0]} ping statistics ---\n${n} packets transmitted, ${n} received, 0% packet loss, time ${n * 1001 - 1000}ms\nrtt min/avg/max/mdev = ${rt.toFixed(3)}/${(rt + 0.07).toFixed(3)}/${(rt + 0.14).toFixed(3)}/0.057 ms\n`); });
def('nc', 'nc -zv HÔTE PORT', (C, a) => {
  const { f, pos } = flags(a, { w: 1 }); const [hn, port] = pos; if (!hn || !port) fail('usage: nc [-46CDdFhklNnrStUuvZz] [-I length] [-i interval] [-M ttl]\n\t  [-m minttl] [-O length] [-P proxy_username] [-p source_port]', 1);
  const t = targetIp(C, hn); if (!t) fail(`nc: getaddrinfo for host "${hn}" port ${port}: Name or service not known`);
  const L = C.L; let open = false; const svc = { 22: 'ssh', 443: 'https', 80: 'http', 5432: 'postgresql', 53: 'domain' }[port] || '*';
  if (t.host) { const r = roleOf(t.host); open = +port === 22 || (r === 'db' && +port === 5432 && L.w.h[t.host].pg.on && (t.host === C.host || L.w.h[t.host].pg.hbaOn !== null)) || (r === 'app' && [80, 443].includes(+port) && PJ.svcA(L, t.host, 'nginx')); }
  else open = (t.ip === PJ.IP.psp && +port === 443) || (PJ.siteOfIp(t.ip) && [80, 443].includes(+port) && PJ.svcA(L, PJ.siteOfIp(t.ip), 'nginx')) || ([PJ.IP.ns1, PJ.IP.ns2, PJ.IP.res].includes(t.ip) && +port === 53);
  if (open) return { err: `Connection to ${hn} (${t.ip}) ${port} port [tcp/${svc}] succeeded!` };
  return { err: `nc: connect to ${hn} (${t.ip}) port ${port} (tcp) failed: Connection refused`, code: 1 };
});
const NSNAME = { 'ns1.aurora-sport.fr': PJ.IP.ns1, 'ns2.aurora-sport.fr': PJ.IP.ns2 };
def('dig', 'dig [@SERVEUR] NOM [A|SOA|NS] [+short] [+noall +answer]', (C, a) => {
  const L = C.L; let server = null, name = null, type = 'A'; const o = {};
  for (const x of a) { if (x.startsWith('@')) server = x.slice(1); else if (x.startsWith('+')) o[x.slice(1).replace(/^no/, '!')] = true; else if (/^(A|AAAA|SOA|NS|MX|TXT|CNAME|ANY)$/i.test(x)) type = x.toUpperCase(); else if (x === '-t') { /* type suivant */ } else name = x; }
  const sip = server ? (NSNAME[server.replace(/\.$/, '')] || (/^\d+\.\d+\.\d+\.\d+$/.test(server) ? server : null)) : PJ.IP.res;
  if (server && !sip) fail(`dig: couldn't get address for '${server}': not found`, 10);
  if (!name) name = '.';
  const fq = name.replace(/\.$/, '').toLowerCase() + '.'; const auth = sip === PJ.IP.ns1 || sip === PJ.IP.ns2; let ans = [], status = 'NOERROR', authSec = [];
  const rel = PJ.rel(fq);
  if (type === 'SOA' && rel === '@') ans = [`${fq}\t\t3600\tIN\tSOA\tns1.aurora-sport.fr. hostmaster.aurora-sport.fr. ${L.w.dns.serial} 3600 900 1209600 300`];
  else if (type === 'NS' && rel === '@') ans = [`${fq}\t\t3600\tIN\tNS\tns1.aurora-sport.fr.`, `${fq}\t\t3600\tIN\tNS\tns2.aurora-sport.fr.`];
  else if (type === 'A' || type === 'ANY') {
    if (auth && rel == null) status = 'REFUSED';
    else { const r = PJ.resolve(L, fq, auth ? sip : (sip === PJ.IP.res ? PJ.IP.res : sip)); if (r.nx) { status = 'NXDOMAIN'; authSec = [`aurora-sport.fr.\t300\tIN\tSOA\tns1.aurora-sport.fr. hostmaster.aurora-sport.fr. ${L.w.dns.serial} 3600 900 1209600 300`]; } else { ans = r.rr.map(x => `${fq}\t${auth ? x.ttl : r.ttlLeft}\tIN\tA\t${x.a}`); PJ.ev(L, 'dig', { server: sip, name: fq, a: r.rr.map(x => x.a), ttl: auth ? (r.rr[0] || {}).ttl : r.ttlLeft, auth }); } }
  }
  if (o.short) return out(ans.map(x => x.split('\t').pop()).join('\n') + (ans.length ? '\n' : ''));
  const hdr = `\n; <<>> DiG 9.18.33-1~deb12u2-Debian <<>> ${a.join(' ')}\n${o['!all'] ? '' : ';; global options: +cmd\n'}`;
  if (o['!all'] && o.answer) return out(ans.length ? ans.join('\n') + '\n' : '');
  const id = 10000 + (L.w.seq++ * 7919) % 55000; const flagsS = auth ? 'qr aa rd' : 'qr rd ra';
  return out(`${hdr};; Got answer:\n;; ->>HEADER<<- opcode: QUERY, status: ${status}, id: ${id}\n;; flags: ${flagsS}; QUERY: 1, ANSWER: ${ans.length}, AUTHORITY: ${authSec.length}, ADDITIONAL: 1\n${auth ? ';; WARNING: recursion requested but not available\n' : ''}\n;; OPT PSEUDOSECTION:\n; EDNS: version: 0, flags:; udp: 1232\n;; QUESTION SECTION:\n;${fq}\t\tIN\t${type}\n${ans.length ? '\n;; ANSWER SECTION:\n' + ans.join('\n') + '\n' : ''}${authSec.length ? '\n;; AUTHORITY SECTION:\n' + authSec.join('\n') + '\n' : ''}\n;; Query time: ${auth ? 4 : 1} msec\n;; SERVER: ${sip}#53(${server || sip}) (UDP)\n;; WHEN: ${TM.dig(L.w.t)}\n;; MSG SIZE  rcvd: ${56 + ans.length * 16}\n`);
});
def('nsupdate', 'nsupdate -k FICHIER_CLÉ — puis : server, zone, update delete|add, show, send, quit', (C, a) => {
  const { f } = flags(a, { k: 1, y: 1 }); let key = false;
  if (f.k) { const p = resolvePath(C, f.k); const n = staticFiles(C.L, C.host)[p]; if (!n) fail(`could not read key from ${f.k}.{private,key}: file not found`); if (!canRead(C, n)) fail(`could not read key from ${f.k}.{private,key}: permission denied`); key = true; }
  C.S.sub = { k: 'nsupdate', key, server: null, zone: null, ops: [], ttl: null }; return {};
});
function nsLine(S, line) {
  const N = S.sub; const L = S.L; const t = line.trim().split(/\s+/).filter(Boolean); if (!t.length) return nsSend(S);
  let c = t[0].toLowerCase();
  if (c === 'quit') { S.sub = null; return ''; }
  if (c === 'server') { const ip = NSNAME[(t[1] || '').replace(/\.$/, '')] || (/^\d+\.\d+\.\d+\.\d+$/.test(t[1] || '') ? t[1] : null); if (!ip) return `couldn't get address for '${t[1] || ''}': not found`; N.server = ip; return ''; }
  if (c === 'zone') { if (!t[1]) return 'could not read zone name'; N.zone = t[1].replace(/\.$/, '').toLowerCase(); return ''; }
  if (c === 'ttl') { N.ttl = +t[1]; return ''; }
  if (c === 'key' || c === 'local' || c === 'class' || c === 'realm') return '';
  if (c === 'show') { return 'Outgoing update query:\n;; ->>HEADER<<- opcode: UPDATE, status: NOERROR, id:      0\n;; flags:; ZONE: 0, PREREQ: 0, UPDATE: 0, ADDITIONAL: 0\n;; ZONE SECTION:\n;' + (N.zone || '') + '.\t\t\tIN\tSOA\n\n;; UPDATE SECTION:\n' + N.ops.map(o => o.op === 'del' ? `${o.name}.\t\t0\t${o.a ? 'NONE' : 'ANY'}\tA\t${o.a || ''}` : `${o.name}.\t\t${o.ttl}\tIN\tA\t${o.a}`).join('\n') + '\n'; }
  if (c === 'send') return nsSend(S);
  if (c === 'answer') return N.last || 'Answer: (none)';
  if (c === 'prereq') return 'prereq : non utilisé dans ce laboratoire (update delete/add suffisent)';
  if (c === 'update') { t.shift(); c = (t[0] || '').toLowerCase(); }
  if (c === 'add' || c === 'delete' || c === 'del') {
    const name = (t[1] || '').replace(/\.$/, '').toLowerCase(); if (!name) return 'failed to read owner name';
    if (c === 'add') {
      let i = 2; let ttl = /^\d+$/.test(t[i] || '') ? +t[i++] : N.ttl; if (ttl == null) return 'ttl must be specified'; if ((t[i] || '').toUpperCase() === 'IN') i++;
      const type = (t[i++] || '').toUpperCase(); const val = t[i]; if (type !== 'A') return type ? `record type ${type} : seul A est utilisé dans ce laboratoire` : 'failed to read record type';
      if (!/^\d+\.\d+\.\d+\.\d+$/.test(val || '')) return `could not read address from '${val || ''}'\nsyntax error`;
      if (ttl > 2147483647) return 'ttl out of range'; N.ops.push({ op: 'add', name, ttl, a: val }); return '';
    }
    let i = 2; if (/^\d+$/.test(t[i] || '')) i++; if ((t[i] || '').toUpperCase() === 'IN') i++; const type = (t[i++] || '').toUpperCase(); const val = t[i];
    if (type && type !== 'A') return `record type ${type} : seul A est utilisé dans ce laboratoire`; N.ops.push({ op: 'del', name, a: val || null }); return '';
  }
  return `incorrect section name: ${t[0]}`;
}
function nsSend(S) {
  const N = S.sub; const L = S.L; if (!N.ops.length) return '';
  const zone = N.zone || (N.ops[0].name.endsWith('.' + PJ.ZONE) ? PJ.ZONE : null);
  const done = r => { N.last = `Answer:\n;; ->>HEADER<<- opcode: UPDATE, status: ${r}, id:  ${10000 + L.w.seq % 50000}\n;; flags: qr; ZONE: 1, PREREQ: 0, UPDATE: 0, ADDITIONAL: 1`; N.ops = []; return r === 'NOERROR' ? '' : `update failed: ${r}`; };
  if (!zone) { return done('NOTZONE'); }
  if (zone !== PJ.ZONE) return done('NOTAUTH');
  if (N.ops.some(o => PJ.rel(o.name) == null)) return done('NOTZONE');
  if (N.server && N.server !== PJ.IP.ns1) return done('REFUSED');
  if (!N.key) return done('REFUSED');
  const before = U.clone(L.w.dns.rr['bascule-test'] || []);
  PJ.dnsApply(L, N.ops); PJ.ev(L, 'nsupdate', { ops: N.ops.slice(), serial: L.w.dns.serial });
  const bt = L.w.dns.rr['bascule-test'] || []; if (!U.eq(before, bt)) { L.w.meas.btHist = (L.w.meas.btHist || []).concat([{ t: L.w.t, a: bt.map(x => x.a).join(',') }]); const h = L.w.meas.btHist.map(x => x.a); const k = h.indexOf(PJ.IP.neu); if (k >= 0 && h.slice(k + 1).includes(PJ.IP.old)) L.w.meas.dnsRound = L.w.t; }
  return done('NOERROR');
}
def('host', 'host NOM [SERVEUR]', (C, a) => { const r = PJ.resolve(C.L, a[0] || '', a[1] ? (NSNAME[a[1]] || a[1]) : PJ.IP.res); if (!a[0]) fail('Usage: host [-aCdilrTvVw] [-c class] [-N ndots] [-t type] [-W time]\n            [-R number] [-m flag] [-p port] hostname [server]'); if (r.nx || !r.rr || !r.rr.length) fail(`Host ${a[0]} not found: 3(NXDOMAIN)`); return out(r.rr.map(x => `${a[0]} has address ${x.a}`).join('\n') + '\n'); });
def('curl', 'curl [-sSIikfL] [-o FICHIER] [-w FORMAT] [--resolve HÔTE:443:IP] [-X MÉTHODE] [-H EN-TÊTE] [-d DONNÉES] URL', (C, a) => {
  const { f, pos } = flags(a, { o: 1, w: 1, X: 1, H: 1, d: 1, resolve: 1, 'max-time': 1, m: 1, u: 1, 'data-raw': 1, data: 1, A: 1, 'connect-timeout': 1, header: 1, request: 1, output: 1 });
  const hdrs = []; for (let i = 0; i < a.length; i++) if (a[i] === '-H' || a[i] === '--header') hdrs.push(a[i + 1] || ''); const L = C.L;
  const url = pos[0]; if (!url) fail('curl: try \'curl --help\' or \'curl --manual\' for more information', 2);
  const m = /^(https?):\/\/([^/:]+)(?::(\d+))?(\/[^\s]*)?$/.exec(url); if (!m) fail(`curl: (3) URL rejected: Malformed input to a URL function`, 3);
  const [, proto, host, port, path = '/'] = m; const silent = f.s && !f.S; const showErr = !f.s || f.S;
  const data = f.d || f.data || f['data-raw']; const method = (f.X || f.request || (data != null ? 'POST' : f.I ? 'HEAD' : 'GET')).toUpperCase();
  const e = (code, msg) => ({ err: showErr ? `curl: (${code}) ${msg}` : '', code });
  let ip = null; if (f.resolve) { const r = String(f.resolve).split(':'); if (r[0] === host) ip = r[2]; }
  if (!ip) { if (host === 'localhost') ip = '127.0.0.1'; else if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) ip = host; else { const r = PJ.resolve(L, host); if (!r.rr || !r.rr.length) return e(6, `Could not resolve host: ${host}`); ip = r.rr[0].a; } }
  spend(C, 1);
  if (proto === 'https' && /^\d/.test(host) && !f.k && !f.insecure) return e(60, `SSL: no alternative certificate subject name matches target host name '${host}'\nMore details here: https://curl.se/docs/sslcerts.html\n\ncurl failed to verify the legitimacy of the server and therefore could not\nestablish a secure connection to it.`);
  if (proto === 'http' && host !== 'api.monetis.eu' && host !== 'localhost') { const loc = `https://${host}${path}`; return { out: f.I || f.i ? `HTTP/1.1 301 Moved Permanently\r\nserver: nginx\r\nlocation: ${loc}\r\n` : '', code: 0 }; }
  const auth = hdrs.find(h => /^authorization:\s*bearer\s+/i.test(h)); const token = auth ? auth.replace(/^authorization:\s*bearer\s+/i, '').trim() : null;
  const r = PJ.http(L, { from: C.host, method: method === 'HEAD' ? 'GET' : method, ip: host === 'localhost' ? null : ip, host, path, token });
  if (r.err) return e(7, `Failed to connect to ${host} port ${port || (proto === 'https' ? 443 : 80)} after ${3 + (L.w.seq % 9)} ms: Couldn't connect to server`);
  if (f.f && r.code >= 400) return e(22, `The requested URL returned error: ${r.code}`);
  const head = `HTTP/2 ${r.code} \r\n` + r.h.map(([k, v]) => `${k}: ${v}`).join('\r\n') + '\r\n';
  let body = method === 'HEAD' || f.I ? '' : r.body + (r.body.endsWith('\n') ? '' : '\n');
  let o = (f.I || f.i ? head + (f.i && body ? '\r\n' : '') : '') + body;
  const dest = f.o || f.output; if (dest) { if (dest !== '/dev/null') try { writeFile(C, dest, body); } catch (x) { if (!x.sh) throw x; return e(23, `Failure writing output to destination`); } o = f.I ? head : ''; }
  if (f.w) o += String(f.w).replace(/%\{http_code\}/g, r.code).replace(/%\{remote_ip\}/g, ip).replace(/%\{time_total\}/g, (0.18 + (L.w.seq % 7) / 100).toFixed(6)).replace(/%\{size_download\}/g, r.body.length).replace(/\\n/g, '\n');
  if (f.v) o = `*   Trying ${ip}:${port || 443}...\n* Connected to ${host} (${ip}) port ${port || 443}\n* SSL connection using TLSv1.3 / TLS_AES_256_GCM_SHA384 / X25519 / RSASSA-PSS\n* Server certificate:\n*  subject: CN=${host}\n*  issuer: C=US; O=Let's Encrypt; CN=R11\n*  SSL certificate verify ok.\n> ${method === 'HEAD' ? 'HEAD' : method} ${path} HTTP/2\n> Host: ${host}\n>\n< ` + head.replace(/\r\n(?=.)/g, '\r\n< ') + '<\n' + o;
  return { out: o, code: 0 };
});

// ---------------------------------------------------------------- systemd
const ago = s => { s = Math.max(0, Math.floor(s)); if (s < 60) return `${s}s ago`; if (s < 3600) return `${Math.floor(s / 60)}min ${s % 60}s ago`; if (s < 86400) return `${Math.floor(s / 3600)}h ${Math.floor(s % 3600 / 60)}min ago`; const d = Math.floor(s / 86400); return d >= 7 ? `${Math.floor(d / 7)} week${d >= 14 ? 's' : ''} ${d % 7} day${d % 7 > 1 ? 's' : ''} ago` : `${d} day${d > 1 ? 's' : ''} ${Math.floor(s % 86400 / 3600)}h ago`; };
const full = d => `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(Date.UTC(2027, 0, 1) + d * 1000).getUTCDay()]} ${TM.iso(d)} ${TM.hms(d)} CET`;
const PROC = { billetterie: 'gunicorn', 'billetterie-worker': 'python3', 'billetterie-export': 'python3', nginx: 'nginx', postgresql: 'postgres', systemd: 'systemd', named: 'named', 'billetterie-purge': 'python3' };
function jline(h, e) { const p = PROC[e.u] || e.u; const pid = e.u === 'systemd' ? 1 : 1200 + (p.length * 97 + h.length * 13) % 900; return `${TM.jrn(e.t)} ${h} ${p}[${pid}]: ${e.m}`; }
function unitsOn(C, a) { const L = C.L; return a.filter(x => !x.startsWith('-')).map(x => ({ raw: x, k: PJ.unitKey(x), name: /\.(service|timer)$/.test(x) ? x : x + '.service' })).map(u => Object.assign(u, { ok: PJ.hasUnit(L, C.host, u.k) })); }
def('systemctl', 'systemctl status|start|stop|restart|reload|enable|disable|is-active|is-enabled [--now] UNITÉ…  |  systemctl list-timers', (C, a) => {
  const L = C.L; const now = a.includes('--now'); const args = a.filter(x => !['--now', '--no-pager', '-l', '--full', '-q', '--quiet'].includes(x)); const verb = args.shift();
  if (!verb) return out(`  UNIT                        LOAD   ACTIVE SUB     DESCRIPTION\n  ssh.service                 loaded active running OpenBSD Secure Shell server\n`);
  const us = unitsOn(C, args);
  if (['start', 'stop', 'restart', 'reload', 'enable', 'disable', 'daemon-reload', 'mask', 'unmask'].includes(verb) && !isRoot(C)) fail(`Failed to ${verb} ${us.map(u => u.name).join(' ')}: Interactive authentication required.\nSee system logs and 'systemctl status ${(us[0] || {}).name || ''}' for details.`, 1);
  if (verb === 'daemon-reload') return {};
  if (verb === 'list-timers') { const on = PJ.svcA(L, C.host, 'billetterie-export.timer'); const t = L.w.t; const nx = Math.ceil((t + 1) / 300) * 300; return out(`NEXT                        LEFT          LAST                        PASSED       UNIT                         ACTIVATES\n${on ? `${full(nx)} ${pad(Math.round(nx - t) + 's left', 13)} ${full(nx - 300)} ${pad(ago(t - nx + 300).replace(' ago', ''), 12)} billetterie-export.timer     billetterie-export.service` : ''}\n${full(Math.ceil(t / 86400) * 86400 + 3600 * 6)} 7h left       ${full(Math.floor(t / 86400) * 86400 + 3600 * 6)} -            apt-daily-upgrade.timer      apt-daily-upgrade.service\n\n${on ? 2 : 1} timers listed.\nPass --all to see loaded but inactive timers, too.\n`); }
  if (!us.length) fail(`Too few arguments.`, 1);
  for (const u of us) if (!u.ok) { if (verb === 'status') fail(`Unit ${u.name} could not be found.`, 4); if (verb === 'is-active') return { out: 'inactive\n', code: 3 }; if (verb === 'is-enabled') fail(`Failed to get unit file state for ${u.name}: No such file or directory`, 1); fail(`Failed to ${verb} ${u.name}: Unit ${u.name} not ${verb === 'enable' || verb === 'disable' ? 'found' : 'loaded'}.`, 5); }
  if (verb === 'is-active') { const r = us.map(u => PJ.svcA(L, C.host, u.k) ? 'active' : 'inactive'); return { out: r.join('\n') + '\n', code: r.every(x => x === 'active') ? 0 : 3 }; }
  if (verb === 'is-enabled') { const r = us.map(u => PJ.svcE(L, C.host, u.k) ? 'enabled' : 'disabled'); return { out: r.join('\n') + '\n', code: r.every(x => x === 'enabled') ? 0 : 1 }; }
  if (verb === 'status') return { out: us.map(u => statusOf(C, u)).join('\n'), code: us.every(u => PJ.svcA(L, C.host, u.k)) ? 0 : 3 };
  let s = '';
  for (const u of us) {
    const tgt = u.name.endsWith('.timer') ? 'timers.target' : 'multi-user.target';
    if (verb === 'enable') { if (!PJ.svcE(L, C.host, u.k)) s += `Created symlink /etc/systemd/system/${tgt}.wants/${u.name} → /etc/systemd/system/${u.name}.\n`; PJ.svc(L, C.host, u.k, 'enable'); if (now) PJ.svc(L, C.host, u.k, 'start'); }
    else if (verb === 'disable') { if (PJ.svcE(L, C.host, u.k) && u.k !== 'postgresql') s += `Removed "/etc/systemd/system/${tgt}.wants/${u.name}".\n`; PJ.svc(L, C.host, u.k, 'disable'); if (now) PJ.svc(L, C.host, u.k, 'stop'); }
    else if (verb === 'reload' && u.k === 'postgresql') { PJ.svc(L, C.host, 'postgresql', 'reload'); }
    else PJ.svc(L, C.host, u.k, verb);
    spend(C, u.k === 'billetterie' && verb !== 'stop' ? 4 : 1);
  }
  return out(s);
});
function statusOf(C, u) {
  const L = C.L; const on = PJ.svcA(L, C.host, u.k); const en = PJ.svcE(L, C.host, u.k); const H = L.w.h[C.host];
  const since = u.k === 'postgresql' ? L.w.t0 - 86400 * 19 : (H.svc && H.svc[u.k] ? H.svc[u.k].since : L.w.t0); const timer = u.name.endsWith('.timer');
  const pid = 1200 + (u.k.length * 131) % 700;
  const logs = (L.w.log[C.host] || []).filter(e => e.u === u.k || e.u === u.k.replace('.timer', '') || (e.u === 'systemd' && e.m.includes(u.name))).slice(-5).map(e => jline(C.host, e));
  // postgresql.service (Debian) n'est qu'une unité parapluie ; le vrai serveur tourne dans postgresql@16-main.service
  const inst = u.k === 'postgresql' && u.name.startsWith('postgresql@');
  let s = `${on ? '●' : '○'} ${u.name} - ${u.k === 'postgresql' && !inst ? 'PostgreSQL RDBMS' : PJ.UNITS[u.k] ? PJ.UNITS[u.k].d : u.k}\n     Loaded: loaded (/${u.k === 'postgresql' || u.k === 'nginx' ? 'lib' : 'etc'}/systemd/system/${inst ? 'postgresql@.service' : u.name}; ${en ? (inst ? 'enabled-runtime' : 'enabled') : 'disabled'}; preset: enabled)\n`;
  if (inst) s += `     Active: ${on ? 'active (running)' : 'inactive (dead)'} since ${full(since)}; ${ago(L.w.t - since)}\n${on ? `    Process: ${pid - 21} ExecStart=/usr/bin/pg_ctlcluster --skip-systemctl-redirect 16-main start (code=exited, status=0/SUCCESS)\n   Main PID: ${pid} (postgres)\n      Tasks: 7 (limit: 9415)\n     Memory: ${PJ.UNITS.postgresql.mem}\n        CPU: 1h 2min 7.284s\n     CGroup: /system.slice/system-postgresql.slice/postgresql@16-main.service\n             ├─${pid} /usr/lib/postgresql/16/bin/postgres -D /var/lib/postgresql/16/main -c config_file=/etc/postgresql/16/main/postgresql.conf\n             ├─${pid + 1} "postgres: 16/main: checkpointer "\n             ├─${pid + 2} "postgres: 16/main: background writer "\n             ├─${pid + 4} "postgres: 16/main: walwriter "\n             ├─${pid + 5} "postgres: 16/main: autovacuum launcher "\n             └─${pid + 6} "postgres: 16/main: logical replication launcher "\n` : ''}`;
  else if (timer) s += `     Active: ${on ? 'active (waiting)' : 'inactive (dead)'} since ${full(since)}; ${ago(L.w.t - since)}\n${on ? `    Trigger: ${full(Math.ceil((L.w.t + 1) / 300) * 300)}; ${Math.round(Math.ceil((L.w.t + 1) / 300) * 300 - L.w.t)}s left\n` : '    Trigger: n/a\n'}   Triggers: ● billetterie-export.service\n`;
  else if (u.k === 'postgresql') s += `     Active: ${on ? 'active (exited)' : 'inactive (dead)'} since ${full(since)}; ${ago(L.w.t - since)}\n    Process: ${pid} ExecStart=/bin/true (code=exited, status=0/SUCCESS)\n   Main PID: ${pid} (code=exited, status=0/SUCCESS)\n        CPU: 1ms\n`;
  else s += `     Active: ${on ? 'active (running)' : 'inactive (dead)'} since ${full(since)}; ${ago(L.w.t - since)}\n${on ? `   Main PID: ${pid} (${PROC[u.k] || u.k})\n      Tasks: ${u.k === 'billetterie' ? 9 : 3} (limit: 9415)\n     Memory: ${PJ.UNITS[u.k].mem}\n        CPU: 2h 13min 41.112s\n     CGroup: /system.slice/${u.name}\n             └─${pid} ${PJ.UNITS[u.k].bin}\n` : ''}`;
  return s + (logs.length ? '\n' + logs.join('\n') + '\n' : '');
}
def('journalctl', 'journalctl [-u UNITÉ] [-n N] [--since "AAAA-MM-JJ HH:MM"] [-p err] [--no-pager]', (C, a) => {
  const L = C.L; const { f } = flags(a, { u: 1, n: 1, since: 1, S: 1, until: 1, U: 1, p: 1, priority: 1, unit: 1, lines: 1 });
  if (!isRoot(C)) return out('Hint: You are currently not seeing messages from other users and the system.\n      Users in groups \'adm\', \'systemd-journal\' can see all messages.\n      Pass -q to turn off this notice.\n-- No entries --\n');
  const units = []; for (let i = 0; i < a.length; i++) if (a[i] === '-u' || a[i] === '--unit') units.push(PJ.unitKey(a[i + 1] || '').replace('.timer', '')); else if (a[i].startsWith('--unit=')) units.push(PJ.unitKey(a[i].slice(7)));
  let es = (L.w.log[C.host] || []).slice();
  if (units.length) es = es.filter(e => units.some(u => e.u === u || (u === 'billetterie-export' && e.u === 'billetterie-export') || (e.u === 'systemd' && e.m.includes(u + '.'))));
  const sinceS = f.since || f.S; if (sinceS) { let t = TM.parse(sinceS); if (sinceS === 'today') t = Math.floor(L.w.t / 86400) * 86400; else if (sinceS === 'yesterday') t = Math.floor(L.w.t / 86400) * 86400 - 86400; else { const m = /^-?(\d+)\s*(h|hour|hours|min|minutes?|m)\b(?:\s*ago)?$/.exec(sinceS); if (m) t = L.w.t - +m[1] * (/^h/.test(m[2]) ? 3600 : 60); } if (t == null) fail(`Failed to parse timestamp: ${sinceS}`); es = es.filter(e => e.t >= t); }
  const pr = f.p || f.priority; if (pr) { const lv = { emerg: 0, alert: 1, crit: 2, err: 3, warning: 4, notice: 5, info: 6, debug: 7 }; const mx = /^\d$/.test(pr) ? +pr : lv[pr]; es = es.filter(e => e.p <= mx); }
  const n = f.n || f.lines; if (n) es = es.slice(-(+n || 10));
  if (!es.length) return out('-- No entries --\n');
  return out(es.map(e => jline(C.host, e)).join('\n') + '\n');
});
def('ss', 'ss [-tlnp] [-tn] [state established]', (C, a) => {
  const L = C.L; const fl = a.filter(x => x.startsWith('-')).join(''); const listen = /l/.test(fl); const procs = /p/.test(fl) && isRoot(C); const r = roleOf(C.host);
  const rows = [];
  const P = (name, pid, fd) => procs ? ` users:(("${name}",pid=${pid},fd=${fd}))` : '';
  if (listen) {
    rows.push(['LISTEN', '0', '128', '0.0.0.0:22', '0.0.0.0:*', P('sshd', 684, 3)]);
    if (r === 'app' && PJ.svcA(L, C.host, 'nginx')) { rows.push(['LISTEN', '0', '511', '0.0.0.0:443', '0.0.0.0:*', P('nginx', 911, 7)]); rows.push(['LISTEN', '0', '511', '0.0.0.0:80', '0.0.0.0:*', P('nginx', 911, 6)]); }
    if (r === 'db' && L.w.h[C.host].pg.on) rows.push(['LISTEN', '0', '200', '0.0.0.0:5432', '0.0.0.0:*', P('postgres', 1021, 6)]);
  } else {
    if (r === 'db') for (const s of L.w.sess[C.host] || []) rows.push(['ESTAB', '0', '0', `${PJ.HOSTS[C.host].ip}:5432`, `${s.from}:${40000 + s.pid % 20000}`, P('postgres', s.pid, 9)]);
    if (r === 'app') for (const [dbh, ss] of Object.entries(L.w.sess)) for (const s of ss.filter(x => x.host === C.host)) rows.push(['ESTAB', '0', '0', `${PJ.HOSTS[C.host].ip}:${40000 + s.pid % 20000}`, `${PJ.HOSTS[dbh].ip}:5432`, P(s.kind === 'web' ? 'gunicorn' : 'python3', 1300 + s.pid % 600, 11)]);
    rows.push(['ESTAB', '0', '0', `${PJ.HOSTS[C.host].ip}:22`, '10.0.0.5:52814', P('sshd', 3121, 4)]);
  }
  return out(`State  Recv-Q Send-Q    Local Address:Port      Peer Address:Port Process\n` + rows.map(x => `${pad(x[0], 6)} ${lpad(x[1], 6)} ${lpad(x[2], 6)} ${lpad(x[3], 20)} ${lpad(x[4], 20)}${x[5]}`).join('\n') + '\n');
});
def('nginx', 'nginx -t', (C, a) => { if (!a.includes('-t')) fail('nginx : utilise systemctl reload nginx pour appliquer une configuration.'); if (!isRoot(C)) fail('nginx: [alert] could not open error log file: open() "/var/log/nginx/error.log" failed (13: Permission denied)\nnginx: [emerg] open() "/run/nginx.pid" failed (13: Permission denied)\nnginx: configuration file /etc/nginx/nginx.conf test failed', 1); return { err: 'nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful' }; });

// ---------------------------------------------------------------- PostgreSQL
const VERSION = 'PostgreSQL 16.6 (Debian 16.6-1.pgdg120+1) on x86_64-pc-linux-gnu, compiled by gcc (Debian 12.2.0-14) 12.2.0, 64-bit';
const SOCK = 'connection to server on socket "/var/run/postgresql/.s.PGSQL.5432" failed';
function pgConn(C, o) { // o : { h, U, d } ; renvoie { dbh, db, user, remote } ou lève l'erreur libpq exacte
  const L = C.L; const remote = o.h && !['localhost', '127.0.0.1', '/var/run/postgresql'].includes(o.h); const dbh = remote ? PJ.hostOf(o.h) : C.host;
  const user = o.U || (C.user === 'root' ? 'root' : C.user); const db = o.d || user;
  if (remote && !dbh) fail(`psql: error: could not translate host name "${o.h}" to address: Name or service not known`, 2);
  if (roleOf(dbh) !== 'db') fail(remote ? `psql: error: connection to server at "${o.h}" (${PJ.HOSTS[dbh].ip}), port 5432 failed: Connection refused\n\tIs the server running on that host and accepting TCP/IP connections?` : `psql: error: ${SOCK}: No such file or directory\n\tIs the server running locally and accepting connections on that socket?`, 2);
  const H = L.w.h[dbh]; const tgt = remote ? `connection to server at "${o.h}" (${PJ.HOSTS[dbh].ip}), port 5432 failed` : SOCK;
  if (!H.pg.on) fail(`psql: error: ${tgt}: ${remote ? 'Connection refused\n\tIs the server running on that host and accepting TCP/IP connections?' : 'No such file or directory\n\tIs the server running locally and accepting connections on that socket?'}`, 2);
  if (!remote) { if (user !== 'postgres' && !H.pg.roles[user]) fail(`psql: error: ${tgt}: FATAL:  role "${user}" does not exist`, 2); if (user !== C.user && user !== 'postgres') fail(`psql: error: ${tgt}: FATAL:  Peer authentication failed for user "${user}"`, 2); if (user === 'postgres' && C.user !== 'postgres') fail(`psql: error: ${tgt}: FATAL:  Peer authentication failed for user "postgres"`, 2); }
  else { const src = PJ.HOSTS[C.host].ip; if (!PJ.hbaAllows(L, dbh, src, user, db)) fail(`psql: error: ${tgt}: FATAL:  no pg_hba.conf entry for host "${src}", user "${user}", database "${db}", SSL encryption`, 2); }
  return { dbh, db, user, remote, tgt };
}
function pgCheckDb(c, L) { if (c.db !== 'postgres' && c.db !== 'template1' && !L.w.h[c.dbh].pg.dbs[c.db]) fail(`psql: error: ${c.tgt}: FATAL:  database "${c.db}" does not exist`, 2); }
function table(cols, rows, o) {
  if (o.t && o.A) return rows.map(r => r.join('|')).join('\n') + (rows.length ? '\n' : '');
  if (o.A) return (o.t ? '' : cols.join('|') + '\n') + rows.map(r => r.join('|')).join('\n') + (rows.length ? '\n' : '') + (o.t ? '' : `(${rows.length} row${rows.length > 1 ? 's' : ''})\n`);
  const w = cols.map((c, i) => Math.max(c.length, ...rows.map(r => String(r[i]).length)));
  const fmt = r => ' ' + r.map((v, i) => typeof v === 'number' ? lpad(v, w[i]) : pad(v, w[i])).join(' | ') + ' ';
  const body = rows.map(fmt).join('\n');
  if (o.t) return body + (rows.length ? '\n' : '');
  return ' ' + cols.map((c, i) => { const p = w[i] - c.length; return ' '.repeat(Math.floor(p / 2)) + c + ' '.repeat(p - Math.floor(p / 2)); }).join(' | ') + ' \n' + w.map(x => '-'.repeat(x + 2)).join('+') + '\n' + body + (rows.length ? '\n' : '') + `(${rows.length} row${rows.length === 1 ? '' : 's'})\n`;
}
function sqlRun(C, c, q, o) { // renvoie un texte (sortie psql) ; lève pour les erreurs SQL
  const L = C.L; const H = L.w.h[c.dbh]; const d = H.pg.dbs[c.db]; const su = c.user === 'postgres'; let m;
  const S = q.trim().replace(/;\s*$/, '').replace(/\s+/g, ' ');
  const E = (msg, extra = '') => { const e = new Error(`ERROR:  ${msg}${extra}`); e.sql = true; throw e; };
  if (!S) return '';
  if ((m = /^select count\(\*\) from (?:public\.)?(\w+)$/i.exec(S))) { if (!d || !d.n || !(m[1] in d.n)) E(`relation "${m[1]}" does not exist`, `\nLINE 1: SELECT count(*) FROM ${m[1]};\n                             ^`); if (!d.ownOk && !su) E(`permission denied for table ${m[1]}`); PJ.ev(L, 'count', { host: c.dbh, table: m[1], v: d.n[m[1]] }); return table(['count'], [[d.n[m[1]]]], o); }
  if ((m = /^select max\(id\) from (?:public\.)?(\w+)$/i.exec(S))) { if (!d || !d.n || !(m[1] in d.n)) E(`relation "${m[1]}" does not exist`); return table(['max'], [[d.n[m[1]] + 412]], o); }
  if (/^select version\(\)$/i.test(S)) return table(['version'], [[VERSION]], o);
  if (/^select now\(\)$/i.test(S)) return table(['now'], [[TM.isoT(L.w.t) + '.418204+01']], o);
  if (/^select current_user(, ?inet_server_addr\(\))?$/i.test(S)) return /inet/.test(S) ? table(['current_user', 'inet_server_addr'], [[c.user, c.remote ? PJ.HOSTS[c.dbh].ip : '']], o) : table(['current_user'], [[c.user]], o);
  if ((m = /^show (\w+)$/i.exec(S))) { const k = m[1].toLowerCase(); const v = k === 'default_transaction_read_only' || k === 'transaction_read_only' ? (d && d.ro ? 'on' : 'off') : k === 'server_version' ? '16.6 (Debian 16.6-1.pgdg120+1)' : k === 'listen_addresses' ? '*' : k === 'max_connections' ? '200' : null; if (v == null) E(`unrecognized configuration parameter "${m[1]}"`); return table([k], [[v]], o); }
  if ((m = /^alter database (\w+) (?:set default_transaction_read_only ?(?:=|to) ?(on|off|true|false|'on'|'off')|reset default_transaction_read_only)$/i.exec(S))) {
    const t = H.pg.dbs[m[1]]; if (!t) E(`database "${m[1]}" does not exist`); if (!su && t.owner !== c.user) E(`must be owner of database ${m[1]}`);
    t.ro = m[2] ? /on|true/i.test(m[2]) : false; PJ.ev(L, 'ro', { host: c.dbh, on: t.ro }); if (t.ro) L.w.mark['ro_' + c.dbh] = L.w.t; return 'ALTER DATABASE\n';
  }
  if (/^select (?:pg_terminate_backend\(pid\)|pid, pg_terminate_backend\(pid\)) from pg_stat_activity where datname ?= ?'(\w+)'(?: and pid ?<> ?pg_backend_pid\(\))?$/i.test(S)) {
    if (!su) E('permission denied to terminate process'); const n = (L.w.sess[c.dbh] || []).length; PJ.terminate(L, c.dbh); PJ.ev(L, 'terminate', { host: c.dbh, n });
    return table(['pg_terminate_backend'], Array.from({ length: n }, () => ['t']), o);
  }
  if ((m = /^select (.+?) from pg_stat_activity(?: where (.+))?$/i.exec(S))) {
    const all = ['pid', 'datname', 'usename', 'application_name', 'client_addr', 'backend_start', 'state', 'query'];
    let cols = m[1].trim() === '*' ? all : m[1].split(',').map(x => x.trim().toLowerCase()); if (/^count\(\*\)$/i.test(m[1].trim())) cols = ['count'];
    const bad = cols.find(x => x !== 'count' && !all.includes(x)); if (bad) E(`column "${bad}" does not exist`);
    let ss = (L.w.sess[c.dbh] || []).map(s => ({ pid: s.pid, datname: 'billetterie', usename: s.user, application_name: s.app, client_addr: s.from, backend_start: TM.isoT(s.at) + '+01', state: s.kind === 'worker' ? 'idle in transaction' : 'idle', query: s.kind === 'worker' ? 'UPDATE relance SET statut = \'envoyee\' WHERE id = $1' : s.kind === 'bi' ? 'SELECT date_trunc(\'day\', cree_le), count(*) FROM commande GROUP BY 1' : 'COMMIT' }));
    ss.push({ pid: 9000 + L.w.seq % 900, datname: c.db, usename: c.user, application_name: 'psql', client_addr: '', backend_start: TM.isoT(L.w.t) + '+01', state: 'active', query: S });
    const w = (m[2] || '').toLowerCase(); const dm = /datname ?= ?'(\w+)'/.exec(w); if (dm) ss = ss.filter(x => x.datname === dm[1]); if (/pid ?<> ?pg_backend_pid\(\)/.test(w)) ss = ss.filter(x => x.application_name !== 'psql'); if (/state ?= ?'active'/.test(w)) ss = ss.filter(x => x.state === 'active');
    PJ.ev(L, 'activity', { host: c.dbh, n: ss.length });
    if (cols[0] === 'count') return table(['count'], [[ss.length]], o);
    return table(cols, ss.map(x => cols.map(k => x[k])), o);
  }
  if (/^select datname from pg_database$/i.test(S)) return table(['datname'], ['postgres'].concat(Object.keys(H.pg.dbs)).concat(['template1', 'template0']).map(x => [x]), o);
  if ((m = /^select pg_size_pretty\(pg_database_size\('(\w+)'\)\)$/i.exec(S))) { const t = H.pg.dbs[m[1]]; if (!t) E(`database "${m[1]}" does not exist`); return table(['pg_size_pretty'], [[t.n ? '11 GB' : '7532 kB']], o); }
  if (/^select pg_reload_conf\(\)$/i.test(S)) { if (!su) E('permission denied for function pg_reload_conf'); const ok = PJ.reloadHba(L, c.dbh); return table(['pg_reload_conf'], [[ok ? 't' : 't']], o); }
  if ((m = /^select (?:line_number, ?)?(?:type, ?database, ?user_name, ?address(?:, ?auth_method)?|\*) from pg_hba_file_rules$/i.exec(S))) { if (!su) E('permission denied for view pg_hba_file_rules'); const rows = H.pg.hba.map((l, i) => [i + 1, l.trim().split(/\s+/)]).filter(([, f]) => f[0] && !f[0].startsWith('#')).map(([n, f]) => [n, f[0], `{${f[1]}}`, `{${f[2]}}`, f[0] === 'local' ? '' : f[3], f[0] === 'local' ? f[3] : f[4], PJ.hbaBad([f.join(' ')]).length ? 'invalid connection type' : '']); return table(['line_number', 'type', 'database', 'user_name', 'address', 'auth_method', 'error'], rows, o); }
  if ((m = /^select last_value from (\w+)_id_seq$/i.exec(S))) { if (!d || !d.n || !(m[1] in d.n)) E(`relation "${m[1]}_id_seq" does not exist`); return table(['last_value'], [[d.n[m[1]] + 412]], o); }
  if (/^analyze( verbose)?$/i.test(S)) { if (!d || !d.n) return 'ANALYZE\n'; spend(C, 140); d.an = true; return 'ANALYZE\n'; }
  if ((m = /^(insert into|update|delete from) (\w+)/i.exec(S))) { if (!d || !d.n || !(m[2] in d.n)) E(`relation "${m[2]}" does not exist`); if (d.ro) E(`cannot execute ${m[1].split(' ')[0].toUpperCase()} in a read-only transaction`); if (/^insert/i.test(m[1])) E(`null value in column "client_id" of relation "${m[2]}" violates not-null constraint`, `\nDETAIL:  Failing row contains (1, null, null, null).`); return /^update/i.test(m[1]) ? 'UPDATE 0\n' : 'DELETE 0\n'; }
  if (/^(begin|commit|rollback)$/i.test(S)) return S.toUpperCase() + '\n';
  const w0 = S.split(' ')[0]; E(`syntax error at or near "${w0}"`, `\nLINE 1: ${S}\n        ^`);
}
function psqlMeta(C, c, line, o) {
  const L = C.L; const H = L.w.h[c.dbh]; const t = line.trim().split(/\s+/); const cmd = t[0];
  if (cmd === '\\q') return { quit: true };
  if (cmd === '\\conninfo') return { out: c.remote ? `You are connected to database "${c.db}" as user "${c.user}" on host "${c.host || c.dbh}" (address "${PJ.HOSTS[c.dbh].ip}") at port "5432".\nSSL connection (protocol: TLSv1.3, cipher: TLS_AES_256_GCM_SHA384, compression: off)\n` : `You are connected to database "${c.db}" as user "${c.user}" via socket in "/var/run/postgresql" at port "5432".\n` };
  if (cmd === '\\l') { // format psql 16 : colonnes ICU et droits d'accès ; une ligne de continuation se signale par « + »
    const row = (n, o, acl) => [n, o, 'UTF8', 'libc', 'fr_FR.UTF-8', 'fr_FR.UTF-8', '', '', acl];
    const cont = ['', '', '', '', '', '', '', '', 'postgres=CTc/postgres'];
    const rows = [row('postgres', 'postgres', '')].concat(Object.keys(H.pg.dbs).sort().map(k => row(k, H.pg.dbs[k].owner, ''))).concat([row('template0', 'postgres', '=c/postgres'), cont, row('template1', 'postgres', '=c/postgres'), cont]);
    const n = rows.filter(r => r[0]).length;
    const ls = table(['Name', 'Owner', 'Encoding', 'Locale Provider', 'Collate', 'Ctype', 'ICU Locale', 'ICU Rules', 'Access privileges'], rows, {}).split('\n');
    for (let i = 3; i < ls.length; i++) if (/^ {2,}\|/.test(ls[i])) ls[i - 1] = ls[i - 1].replace(/ $/, '+');
    const txt = ls.join('\n').replace(/\(\d+ rows?\)/, `(${n} rows)`);
    return { out: ' '.repeat(Math.floor((ls[0].length - 17) / 2)) + 'List of databases\n' + txt };
  }
  if (cmd === '\\dt') { const d = H.pg.dbs[c.db]; if (!d || !d.n) return { out: 'Did not find any relations.\n' }; return { out: '              List of relations\n' + table(['Schema', 'Name', 'Type', 'Owner'], PJ.TABLES.map(x => ['public', x, 'table', d.ownOk ? 'billetterie' : 'postgres']), {}) }; }
  if (cmd === '\\du') return { out: '                             List of roles\n' + table(['Role name', 'Attributes'], [['postgres', 'Superuser, Create role, Create DB, Replication, Bypass RLS']].concat(Object.keys(H.pg.roles).map(r => [r, ''])), {}) };
  if (cmd === '\\c' || cmd === '\\connect') { const db = t[1]; if (!db) return { out: `You are now connected to database "${c.db}" as user "${c.user}".\n` }; if (!H.pg.dbs[db] && db !== 'postgres') return { out: `connection to server on socket "/var/run/postgresql/.s.PGSQL.5432" failed: FATAL:  database "${db}" does not exist\nPrevious connection kept\n` }; c.db = db; return { out: `You are now connected to database "${db}" as user "${c.user}".\n` }; }
  if (cmd === '\\x') { o.x = !o.x; return { out: `Expanded display is ${o.x ? 'on' : 'off'}.\n` }; }
  if (cmd === '\\password') { if (c.user !== 'postgres') return { out: 'ERROR:  must be superuser to alter passwords\n' }; return { pw: t[1] || c.user }; }
  if (cmd === '\\?' || cmd === '\\h') return { out: 'General\n  \\q                     quit psql\n  \\conninfo              display information about current connection\n  \\l                     list databases\n  \\dt                    list tables\n  \\du                    list roles\n  \\c DBNAME              connect to new database\n  \\x                     toggle expanded output\n  \\password [USERNAME]   securely change the password for a user\n' };
  return { out: `invalid command ${cmd}\nTry \\? for help.\n` };
}
def('psql', 'psql [-h HÔTE] [-U RÔLE] [-d BASE] [-At] [-c "REQUÊTE"]', (C, a) => {
  const { f, pos } = flags(a, { h: 1, U: 1, d: 1, c: 1, p: 1, f: 1, host: 1, username: 1, dbname: 1, command: 1 });
  const cmds = []; for (let i = 0; i < a.length; i++) { if (a[i] === '-c' || a[i] === '--command') cmds.push(a[i + 1]); else if (/^-[A-Za-z]*c$/.test(a[i]) && a[i].length > 2 && !a[i].startsWith('--')) cmds.push(a[i + 1]); else if (a[i].startsWith('--command=')) cmds.push(a[i].slice(10)); }
  const o = { A: !!(f.A || f['no-align']), t: !!(f.t || f['tuples-only']) };
  const c = pgConn(C, { h: f.h || f.host, U: f.U || f.username || pos[1], d: f.d || f.dbname || pos[0] });
  const go = () => { pgCheckDb(c, C.L); if (c.remote && C.host !== c.dbh) PJ.ev(C.L, 'psqlRemote', { from: C.host, to: c.dbh, user: c.user }); if (!cmds.length) { C.S.sub = { k: 'psql', c, o, buf: '' }; return `psql (16.6 (Debian 16.6-1.pgdg120+1))\n${c.remote ? 'SSL connection (protocol: TLSv1.3, cipher: TLS_AES_256_GCM_SHA384, compression: off)\n' : ''}Type "help" for help.\n`; } let s = ''; for (const q of cmds) { if (/^\\/.test(q)) { const r = psqlMeta(C, c, q, o); s += r.out || ''; continue; } try { s += sqlRun(C, c, q, o); } catch (e) { if (!e.sql) throw e; return { out: s, err: e.message, code: 1 }; } } return s; };
  if (c.remote) { const role = C.L.w.h[c.dbh].pg.roles[c.user]; C.S.pending = { prompt: `Password for user ${c.user}: `, fn: (S, pw) => { if (!role || role.pw !== pw) return { err: `psql: error: ${c.tgt}: FATAL:  password authentication failed for user "${c.user}"`, code: 2 }; const r = go(); return typeof r === 'string' ? { out: r } : r; } }; return {}; }
  const r = go(); return typeof r === 'string' ? out(r) : r;
});
function psqlLine(S, line) {
  const P = S.sub; const C = { S, L: S.L, host: S.stack[S.stack.length - 1].host, user: S.stack[S.stack.length - 1].user, cwd: S.stack[S.stack.length - 1].cwd };
  if (!P.buf && line.trim().startsWith('\\')) { const r = psqlMeta(C, P.c, line, P.o); if (r.quit) { S.sub = null; return ''; } if (r.pw) { const role = r.pw; let first = null; S.pending = { prompt: 'Enter new password for user "' + role + '": ', fn: (S2, v) => { if (first == null) { first = v; S2.pending = Object.assign({}, S2.pending, { prompt: 'Enter it again: ' }); return { keep: true }; } if (v !== first) return { out: 'Passwords didn\'t match.' }; const H = S.L.w.h[P.c.dbh]; if (!H.pg.roles[role]) return { out: `ERROR:  role "${role}" does not exist` }; H.pg.roles[role].pw = v; return { out: '' }; } }; return ''; } return r.out || ''; }
  P.buf += (P.buf ? ' ' : '') + line; if (!/;\s*$/.test(P.buf)) return '';
  const q = P.buf; P.buf = '';
  try { return sqlRun(C, P.c, q, P.o); } catch (e) { if (!e.sql) throw e; return e.message; }
}
function pgAs(C, tool) { if (roleOf(C.host) !== 'db') fail(`bash: ${tool}: command not found`, 127); }
function needPg(C, tool, o = {}) { pgAs(C, tool); const c = pgConn(C, { U: o.U, d: 'postgres' }); return c; }
def('pg_isready', 'pg_isready [-h HÔTE]', (C, a) => { const { f } = flags(a, { h: 1, p: 1, d: 1, U: 1 }); const h = f.h ? PJ.hostOf(f.h) : (roleOf(C.host) === 'db' ? C.host : null); const lbl = f.h ? `${f.h}:5432` : '/var/run/postgresql:5432'; if (!h || roleOf(h) !== 'db') return { out: `${lbl} - no response\n`, code: 2 }; return C.L.w.h[h].pg.on ? out(`${lbl} - accepting connections\n`) : { out: `${lbl} - no response\n`, code: 2 }; });
def('pg_lsclusters', 'pg_lsclusters', (C) => { pgAs(C, 'pg_lsclusters'); const on = C.L.w.h[C.host].pg.on; return out(`Ver Cluster Port Status ${on ? 'Owner   ' : 'Owner   '} Data directory              Log file\n${on ? '16  main    5432 online postgres' : '16  main    5432 down   postgres'} /var/lib/postgresql/16/main /var/log/postgresql/postgresql-16-main.log\n`); });
def('createuser', 'createuser [--pwprompt|-P] RÔLE', (C, a) => {
  const { f, pos } = flags(a, { U: 1 }); needPg(C, 'createuser', { U: f.U }); const role = pos[0]; if (!role) fail('createuser: error: missing required argument role name\nTry "createuser --help" for more information.');
  const H = C.L.w.h[C.host]; const mk = pw => { if (H.pg.roles[role]) return { err: `createuser: error: creation of new role failed: ERROR:  role "${role}" already exists`, code: 1 }; H.pg.roles[role] = { pw: pw || null }; PJ.ev(C.L, 'createuser', { host: C.host, role, pw: !!pw }); return {}; };
  if (f.P || f.pwprompt) { let first = null; C.S.pending = { prompt: 'Enter password for new role: ', fn: (S, v) => { if (first == null) { first = v; S.pending = Object.assign({}, S.pending, { prompt: 'Enter it again: ' }); return { keep: true }; } if (v !== first) return { err: 'Passwords didn\'t match.', code: 1 }; return mk(v); } }; return {}; }
  return mk(null);
});
def('createdb', 'createdb [-O PROPRIÉTAIRE] BASE', (C, a) => {
  const { f, pos } = flags(a, { O: 1, owner: 1, E: 1, T: 1, U: 1, l: 1 }); needPg(C, 'createdb', { U: f.U }); const name = pos[0]; const owner = f.O || f.owner || 'postgres'; const H = C.L.w.h[C.host];
  if (!name) fail('createdb: error: database creation failed: ERROR:  syntax error at or near ";"');
  if (owner !== 'postgres' && !H.pg.roles[owner]) fail(`createdb: error: database creation failed: ERROR:  role "${owner}" does not exist`);
  if (H.pg.dbs[name]) fail(`createdb: error: database creation failed: ERROR:  database "${name}" already exists`);
  H.pg.dbs[name] = { owner, ro: false, n: null, an: false, from: null, ownOk: true, err: 0 }; PJ.ev(C.L, 'createdb', { host: C.host, name, owner }); return {};
});
def('dropdb', 'dropdb [--if-exists] [--force] BASE', (C, a) => {
  const { f, pos } = flags(a, { U: 1 }); needPg(C, 'dropdb', { U: f.U }); const name = pos[0]; const H = C.L.w.h[C.host];
  if (!H.pg.dbs[name]) { if (f['if-exists']) return { err: `NOTICE:  database "${name}" does not exist, skipping` }; fail(`dropdb: error: database removal failed: ERROR:  database "${name}" does not exist`); }
  const others = (C.L.w.sess[C.host] || []).length; if (others && !(f.force || f.f)) fail(`dropdb: error: database removal failed: ERROR:  database "${name}" is being accessed by other users\nDETAIL:  There ${others > 1 ? 'are' : 'is'} ${others} other session${others > 1 ? 's' : ''} using the database.`);
  if (others) C.L.w.sess[C.host] = []; delete H.pg.dbs[name]; PJ.ev(C.L, 'dropdb', { host: C.host, name }); return {};
});
def('vacuumdb', 'vacuumdb --analyze-in-stages -d BASE | vacuumdb -Z -d BASE', (C, a) => {
  const { f, pos } = flags(a, { d: 1, dbname: 1, j: 1, U: 1, t: 1 }); needPg(C, 'vacuumdb', { U: f.U }); const H = C.L.w.h[C.host];
  const name = f.d || f.dbname || pos[0] || (f.a || f.all ? 'billetterie' : 'postgres'); const d = H.pg.dbs[name]; if (!d && name !== 'postgres') fail(`vacuumdb: error: connection to server on socket "/var/run/postgresql/.s.PGSQL.5432" failed: FATAL:  database "${name}" does not exist`);
  if (f['analyze-in-stages']) { spend(C, 150); if (d) d.an = true; return out(`vacuumdb: processing database "${name}": Generating minimal optimizer statistics (1 target)\nvacuumdb: processing database "${name}": Generating medium optimizer statistics (10 targets)\nvacuumdb: processing database "${name}": Generating default (full) optimizer statistics\n`); }
  if (f.Z || f['analyze-only'] || f.z || f.analyze) { spend(C, f.Z || f['analyze-only'] ? 140 : 900); if (d) d.an = true; return out(`vacuumdb: ${f.Z || f['analyze-only'] ? 'analyzing' : 'vacuuming'} database "${name}"\n`); }
  spend(C, 900); return out(`vacuumdb: vacuuming database "${name}"\n`);
});
def('pg_dump', 'pg_dump -Fc -f FICHIER BASE', (C, a) => {
  const { f, pos } = flags(a, { F: 1, f: 1, j: 1, d: 1, U: 1, h: 1, file: 1, format: 1, dbname: 1, Z: 1 }); pgAs(C, 'pg_dump');
  const fmt = String(f.F || f.format || 'p').charAt(0).toLowerCase(); const db = f.d || f.dbname || pos[0]; const file = f.f || f.file;
  if (!['p', 'c', 'd', 't'].includes(fmt)) fail(`pg_dump: error: invalid output format "${f.F || f.format}" specified`);
  if (f.j && fmt !== 'd') fail('pg_dump: error: parallel backup only supported by the directory format');
  if (fmt === 'd' && !file) fail('pg_dump: error: option -f/--file must be specified for directory format');
  if (!db) fail('pg_dump: error: no database name specified');
  const c = pgConn(C, { U: f.U, d: db }); const H = C.L.w.h[C.host]; const d = H.pg.dbs[db];
  if (!d) fail(`pg_dump: error: connection to server on socket "/var/run/postgresql/.s.PGSQL.5432" failed: FATAL:  database "${db}" does not exist`);
  if (!d.n) fail(`pg_dump: error : base vide (aucune table) : rien d'utile à exporter`);
  if (fmt === 'd') fail('pg_dump : format répertoire non utilisé dans le runbook BIL-DC (utilise -Fc)');
  const L = C.L; const id = 'D' + (++L.w.seq); const sec = PJ.dumpSec(L.w.t);
  const o = { id, host: C.host, db, fmt, start: L.w.t, at: L.w.t + sec, n: U.clone(d.n), ro: !!d.ro, writers: PJ.writers(L, C.host).length, size: fmt === 'p' ? 9.84e9 : 2.31e9, by: c.user };
  L.w.dumps[id] = o; const body = `PGDMP:${id}\n`;
  if (file) { const Cw = Object.assign({}, C); try { writeFile(Cw, file, body); } catch (e) { if (!e.sh) throw e; delete L.w.dumps[id]; fail(`pg_dump: error: could not open output file "${file}": Permission denied`); } }
  spend(C, sec); L.w.meas.dump = sec; PJ.ev(L, 'dump', { host: C.host, id, ro: o.ro, writers: o.writers });
  const verbose = f.v ? `pg_dump: last built-in OID is 16383\npg_dump: reading extensions\npg_dump: reading schemas\npg_dump: reading user-defined tables\npg_dump: reading dependency data\npg_dump: saving encoding = UTF8\npg_dump: saving standard_conforming_strings = on\n${PJ.TABLES.map(t => `pg_dump: dumping contents of table "public.${t}"`).join('\n')}\n` : '';
  if (!file) { if (C.red && C.red.some(r => r.op === '>' || r.op === '>>')) return { out: body, err: verbose }; return { out: fmt === 'p' ? `--\n-- PostgreSQL database dump\n--\n\n-- Dumped from database version 16.6 (Debian 16.6-1.pgdg120+1)\n-- (sortie tronquée par le simulateur : redirige vers un fichier ou utilise -f)\n` : 'PGDMP\u0001\u000f\u0000\u0004\b\u0001\u0001\u0001 (sortie binaire tronquée : utilise -f FICHIER)\n', err: verbose }; }
  return { err: verbose };
});
def('pg_restore', 'pg_restore -d BASE [-j N] [--clean --if-exists] [-l] FICHIER', (C, a) => {
  const { f, pos } = flags(a, { d: 1, j: 1, U: 1, h: 1, dbname: 1, jobs: 1, F: 1, f: 1, format: 1 }); pgAs(C, 'pg_restore');
  const file = pos[0]; if (!file) fail('pg_restore: error: one of -d/--dbname and -f/--file must be specified');
  let n; try { n = readFile(C, file, 'pg_restore'); } catch (e) { if (!e.sh) throw e; fail(`pg_restore: error: could not open input file "${file}": ${/Permission/.test(e.message) ? 'Permission denied' : 'No such file or directory'}`); } const L = C.L; const dmp = n.dump ? L.w.dumps[n.dump] : null;
  if (!dmp) fail(`pg_restore: error: input file does not appear to be a valid archive`);
  if (dmp.fmt === 'p') fail('pg_restore: error: input file appears to be a text format dump. Please use psql.');
  if (f.l || f.list) return out(`;\n; Archive created at ${TM.isoT(dmp.at)} CET\n;     dbname: ${dmp.db}\n;     TOC Entries: 61\n;     Compression: gzip\n;     Dump Version: 1.15-0\n;     Format: CUSTOM\n;     Integer: 4 bytes\n;     Offset: 8 bytes\n;     Dumped from database version: 16.6 (Debian 16.6-1.pgdg120+1)\n;     Dumped by pg_dump version: 16.6 (Debian 16.6-1.pgdg120+1)\n;\n;\n; Selected TOC Entries:\n;\n` + PJ.TABLES.map((t, i) => `${218 + i}; 1259 ${16390 + i * 7} TABLE public ${t} billetterie`).join('\n') + '\n' + PJ.TABLES.map((t, i) => `${3521 + i}; 0 ${16390 + i * 7} TABLE DATA public ${t} billetterie`).join('\n') + '\n' + PJ.TABLES.map((t, i) => `${3300 + i}; 2606 ${16420 + i * 7} CONSTRAINT public ${t} ${t}_pkey billetterie`).join('\n') + '\n');
  const j = +(f.j || f.jobs || 1); const db = f.d || f.dbname; if (!db) fail('pg_restore: error: one of -d/--dbname and -f/--file must be specified');
  if (j > 1 && (f['1'] || f['single-transaction'])) fail('pg_restore: error: cannot specify both --single-transaction and multiple jobs');
  if (f['if-exists'] && !(f.c || f.clean)) fail('pg_restore: error: option --if-exists requires option -c/--clean');
  const c = pgConn(C, { U: f.U, d: 'postgres' }); const H = L.w.h[C.host]; let target = db;
  const errs = [];
  if (f.C || f.create) { target = dmp.db; if (H.pg.dbs[target]) { errs.push(`pg_restore: error: could not execute query: ERROR:  database "${target}" already exists\nCommand was: CREATE DATABASE ${target} WITH TEMPLATE = template0 ENCODING = 'UTF8' LOCALE_PROVIDER = libc LOCALE = 'fr_FR.UTF-8';`); } else H.pg.dbs[target] = { owner: H.pg.roles.billetterie ? 'billetterie' : 'postgres', ro: false, n: null, an: false, from: null, ownOk: true, err: 0 }; }
  const d = H.pg.dbs[target]; if (!d) fail(`pg_restore: error: connection to server on socket "/var/run/postgresql/.s.PGSQL.5432" failed: FATAL:  database "${target}" does not exist`);
  const clean = !!(f.c || f.clean); const noOwner = !!(f.O || f['no-owner']); const roleOk = !!H.pg.roles.billetterie;
  let loaded = true, nerr = 0;
  if (d.n && !clean) { loaded = false; nerr = 31; for (const t of PJ.TABLES.slice(2, 4)) errs.push(`pg_restore: error: could not execute query: ERROR:  relation "${t}" already exists\nCommand was: CREATE TABLE public.${t} (`); errs.push('pg_restore: error: COPY failed for table "commande": ERROR:  duplicate key value violates unique constraint "commande_pkey"\nDETAIL:  Key (id)=(413) already exists.'); }
  if (clean && !d.n && !f['if-exists']) { nerr += 14; errs.push('pg_restore: error: could not execute query: ERROR:  table "billet" does not exist\nCommand was: DROP TABLE public.billet;'); }
  if (loaded && !roleOk && !noOwner) { nerr += 9; errs.push('pg_restore: error: could not execute query: ERROR:  role "billetterie" does not exist\nCommand was: ALTER TABLE public.billet OWNER TO billetterie;'); }
  if (errs.length && !nerr) nerr = errs.length;
  const sec = PJ.restoreSec(j);
  if (loaded) { d.n = U.clone(dmp.n); d.from = dmp.id; d.an = false; d.ownOk = roleOk && !noOwner; d.err = nerr; d.j = j; d.restAt = L.w.t + sec; }
  else d.err = nerr;
  spend(C, loaded ? sec : 40); if (loaded) L.w.meas.restore = sec; PJ.ev(L, 'restore', { host: C.host, dump: dmp.id, j, ok: loaded && !nerr, nerr });
  if (loaded) PJ.reconnectApps(L);
  const v = f.v ? `pg_restore: connecting to database for restore\npg_restore: processing item 3456 ENCODING ENCODING\npg_restore: entering main parallel loop\n${PJ.TABLES.map(t => `pg_restore: launching item ${3521 + PJ.TABLES.indexOf(t)} TABLE DATA ${t}`).join('\n')}\npg_restore: finished main parallel loop\n` : '';
  if (nerr) return { err: v + errs.join('\n') + `\npg_restore: warning: errors ignored on restore: ${nerr}`, code: 1 };
  return v ? { err: v } : {};
});

// ---------------------------------------------------------------- Proxmox VE (qm)
def('qm', 'qm list | status VMID | snapshot VMID NOM [--description TEXTE] | listsnapshot VMID | delsnapshot VMID NOM | rollback VMID NOM | start|shutdown VMID', (C, a) => {
  const L = C.L; if (roleOf(C.host) !== 'pve') fail('bash: qm: command not found', 127);
  if (!isRoot(C)) fail('ipcc_send_rec[1] failed: Unknown error -1\nipcc_send_rec[2] failed: Unknown error -1\nipcc_send_rec[3] failed: Unknown error -1\nUnable to load access control list: Unknown error -1', 255);
  const { f, pos } = flags(a, { description: 1, vmstate: 1, timeout: 1 }); const [verb, id, name] = pos; const V = L.w.vms[C.host];
  if (verb === 'list') return out(`      VMID NAME                 STATUS     MEM(MB)    BOOTDISK(GB) PID       \n` + Object.entries(V).map(([k, v]) => `${lpad(k, 10)} ${pad(v.name, 20)} ${pad(v.st, 10)} ${lpad(v.mem, 7)} ${lpad(v.disk.toFixed(2), 16)} ${v.st === 'running' ? 1500 + +k : 0}`).join('\n') + '\n');
  if (!verb) fail('ERROR: no command specified\nUSAGE: qm <COMMAND> [ARGS] [OPTIONS]', 255);
  const vm = V[id]; if (!vm) fail(`Configuration file 'nodes/${C.host}/qemu-server/${id}.conf' does not exist`, 2);
  const hn = vm.name;
  if (verb === 'status') return out(`status: ${vm.st}\n`);
  if (verb === 'listsnapshot') return out(vm.snaps.map((s, i) => `${'    '.repeat(i)}\`-> ${pad(s.name, 26)} ${TM.isoT(s.t)}     ${s.desc || 'no-description'}`).join('\n') + (vm.snaps.length ? '\n' : '') + `${'    '.repeat(vm.snaps.length)}\`-> current${' '.repeat(40)}You are here!\n`);
  if (verb === 'snapshot') {
    if (!name) fail('400 not enough arguments\nqm snapshot <vmid> <snapname> [OPTIONS]', 255);
    if (!/^[a-zA-Z][a-zA-Z0-9_]+$/.test(name)) fail(`400 Parameter verification failed.\nsnapname: invalid format - invalid configuration ID '${name}'\n\nqm snapshot <vmid> <snapname> [OPTIONS]`, 255);
    if (vm.snaps.some(s => s.name === name)) fail(`snapshot name '${name}' already used`, 255);
    const st = L.w.h[hn] ? U.clone(L.w.h[hn]) : null; vm.snaps.push({ name, t: L.w.t, desc: f.description || '', st, sess: L.w.sess[hn] ? U.clone(L.w.sess[hn]) : null }); spend(C, 3);
    PJ.ev(L, 'snapshot', { pve: C.host, vm: +id, name });
    return out(`${f.vmstate && f.vmstate !== '0' ? 'saving VM state and RAM using storage \'local-lvm\'\n' : ''}snapshotting 'drive-scsi0' (local-lvm:vm-${id}-disk-0)\n  Logical volume "snap_vm-${id}-disk-0_${name}" created.\n`);
  }
  if (verb === 'delsnapshot') { const i = vm.snaps.findIndex(s => s.name === name); if (i < 0) fail(`snapshot '${name}' does not exist`, 255); vm.snaps.splice(i, 1); PJ.ev(L, 'delsnapshot', { vm: +id, name }); return out(`  Logical volume "snap_vm-${id}-disk-0_${name}" successfully removed.\n`); }
  if (verb === 'rollback') {
    const s = vm.snaps.find(x => x.name === name); if (!s) fail(`snapshot '${name}' does not exist`, 255);
    if (s.st) { L.w.h[hn] = U.clone(s.st); L.w.h[hn].up = false; if (L.w.sess[hn]) L.w.sess[hn] = []; for (const app of ['bil-app01', 'bil-app11']) if (PJ.dbHostOf(L, app) === hn) for (const k of Object.keys(L.w.sess)) L.w.sess[k] = L.w.sess[k].filter(x => x.host !== app || PJ.dbHostOf(L, app) !== hn); }
    vm.st = 'stopped'; spend(C, 20); PJ.ev(L, 'rollback', { vm: +id, name });
    return out(`  Logical volume "vm-${id}-disk-0" successfully removed.\n  Logical volume "vm-${id}-disk-0" created.\n`);
  }
  if (verb === 'start') { if (vm.st === 'running') fail(`VM ${id} already running`, 255); vm.st = 'running'; spend(C, 35); if (L.w.h[hn]) { L.w.h[hn].up = true; const H = L.w.h[hn]; if (H.svc) for (const [u, s] of Object.entries(H.svc)) { s.a = false; if (s.e) PJ.svc(L, hn, u, 'start'); } if (H.pg) { H.pg.on = true; PJ.reconnectApps(L); } } return {}; }
  if (verb === 'shutdown' || verb === 'stop') { if (vm.st !== 'running') return {}; vm.st = 'stopped'; spend(C, 25); if (L.w.h[hn]) { L.w.h[hn].up = false; if (L.w.sess[hn]) L.w.sess[hn] = []; for (const k of Object.keys(L.w.sess)) L.w.sess[k] = L.w.sess[k].filter(x => x.host !== hn); } return {}; }
  fail(`400 unknown command 'qm ${verb}'`, 255);
});

// ===================================================================== session, exécution, complétion
function session(L, name) { L.R = L.R || {}; L.R[name] = L.R[name] || { out: [] }; return { L, name, stack: [{ host: 'bastion', user: 'quentin', cwd: HOME }], vars: {}, hist: [], status: 0, sub: null, pending: null, noHelpKey: true }; }
function prompt(S) {
  if (S.sub && S.sub.k === 'nsupdate') return '> ';
  if (S.sub && S.sub.k === 'psql') { const c = S.sub.c; return `${c.db}${S.sub.buf ? '-' : '='}${c.user === 'postgres' ? '#' : '>'} `; }
  const f = S.stack[S.stack.length - 1]; const home = f.user === 'root' ? '/root' : f.user === 'postgres' ? '/var/lib/postgresql' : HOME;
  const cwd = f.cwd === home ? '~' : f.cwd.startsWith(home + '/') ? '~' + f.cwd.slice(home.length) : f.cwd;
  return `${f.user}@${f.host}:${cwd}${f.user === 'root' ? '#' : '$'} `;
}
function exec(S, line) {
  const L = S.L; line = String(line == null ? '' : line); S.clear = false;
  try {
    if (S.pending) { const p = S.pending; const r = p.fn(S, line) || {}; if (r.keep) return { ask: S.pending.prompt, secret: true }; if (S.pending === p) S.pending = null; PJ.advance(L, 4); const o = [r.out, r.err].filter(Boolean).join('\n'); return S.pending ? { out: o, ask: S.pending.prompt, secret: true } : { out: o.replace(/\n$/, '') }; }
    if (S.sub && S.sub.k === 'nsupdate') { const r = nsLine(S, line); PJ.advance(L, 3); return { out: r.replace(/\n$/, '') }; }
    if (S.sub && S.sub.k === 'psql') { const r = psqlLine(S, line); PJ.advance(L, 4); if (S.pending) return { out: r, ask: S.pending.prompt, secret: true }; return { out: r.replace(/\n$/, '') }; }
    if (!line.trim()) return {};
    S.hist.push(line); if (S.hist.length > 300) S.hist.shift();
    const r = run(S, line); PJ.advance(L, 6);
    const res = { out: r.out.replace(/\n$/, '') };
    if (S.clear) res.clear = true;
    if (S.pending) { res.ask = S.pending.prompt; res.secret = true; }
    return res;
  } catch (e) {
    if (!e.sh) { console.error(e); return { out: 'bash: erreur interne du simulateur' }; }
    S.status = e.code; return { out: e.message };
  }
}
const HOSTN = Object.keys(PJ.HOSTS).concat(['ns1.aurora-sport.fr', 'ns2.aurora-sport.fr', 'billetterie.aurora-sport.fr', 'api.monetis.eu']);
function complete(S, line) {
  if (S.sub) { const words = S.sub.k === 'nsupdate' ? ['server ns1.aurora-sport.fr', 'zone aurora-sport.fr', 'update delete ', 'update add ', 'show', 'send', 'quit'] : ['SELECT count(*) FROM ', 'ALTER DATABASE billetterie SET default_transaction_read_only = ', '\\q', '\\conninfo', '\\dt', '\\l']; const m = words.filter(w => w.toLowerCase().startsWith(line.toLowerCase()) && w !== line); return m.length === 1 ? m[0] : null; }
  const parts = line.split(/\s+/); const cur = parts[parts.length - 1]; const head = line.slice(0, line.length - cur.length);
  let cands;
  if (parts.length === 1) cands = Object.keys(CMDS);
  else {
    const cmd = parts[0] === 'sudo' ? (parts[1] === '-u' ? parts[3] : parts[1]) : parts[0];
    if (cmd === 'systemctl' && parts.length >= 2) cands = parts.length === 2 || (parts[0] === 'sudo' && parts.length === 3) ? ['status', 'start', 'stop', 'restart', 'reload', 'enable', 'disable', 'is-active', 'is-enabled', 'list-timers'] : ['billetterie', 'billetterie-worker', 'billetterie-export.timer', 'nginx', 'postgresql', '--now'];
    else if (['ssh', 'ping', 'nc', 'host', 'scp'].includes(cmd)) cands = HOSTN;
    else if (cmd === 'dig') cands = ['@ns1.aurora-sport.fr', '@ns2.aurora-sport.fr', 'billetterie.aurora-sport.fr', 'bascule-test.aurora-sport.fr', '+short', '+noall', '+answer'];
    else if (cmd === 'qm') cands = ['list', 'status', 'snapshot', 'listsnapshot', 'delsnapshot', 'rollback', 'start', 'shutdown', '121', '122', '221', '222', '--description'];
    else { const f = S.stack[S.stack.length - 1]; const C = { L: S.L, host: f.host, user: 'root', cwd: f.cwd }; const base = cur.includes('/') ? cur.slice(0, cur.lastIndexOf('/') + 1) : ''; const dir = resolvePath(C, base || '.'); const fs = staticFiles(S.L, f.host); const names = new Set(); for (const p of Object.keys(fs).concat(dirsOf(S.L, f.host))) if (p.startsWith(dir === '/' ? '/' : dir + '/') && p !== dir) { const rest = p.slice(dir === '/' ? 1 : dir.length + 1).split('/')[0]; names.add(base + rest + (dirsOf(S.L, f.host).includes((dir === '/' ? '' : dir) + '/' + rest) ? '/' : '')); } cands = [...names]; }
  }
  const m = cands.filter(c => c.startsWith(cur)); if (!m.length) return null;
  if (m.length === 1) return head + m[0] + (m[0].endsWith('/') ? '' : ' ');
  let p = m[0]; for (const x of m) while (!x.startsWith(p)) p = p.slice(0, -1); return p.length > cur.length ? head + p : null;
}

// ===================================================================== adaptateur window.ENGINE
PJ.sh = function (L, script, host) { const S = session(L, '__solve'); if (host && host !== 'bastion') S.stack.push({ host, user: 'quentin', cwd: HOME }); for (const l of String(script).split('\n')) exec(S, l); delete L.R.__solve; return S; };
PJ.api.sh = PJ.sh;
function createLab(spec) {
  const L = PJ.createBase(); const labs = (PJ.LABS || G.LABS || []).slice().sort((x, y) => x.n - y.n); // PJ.LABS : le chargeur de l'application efface G.LABS au chargement d'un autre cours
  for (const lb of labs) {
    if (lb.n >= spec.n) break;
    if (PJ.STAGE[lb.n]) PJ.STAGE[lb.n](L);
    if (lb.solve) lb.solve(L, PJ.api); else if (lb.solution) for (const r of (lb.solOrder || Object.keys(lb.solution))) { const S = session(L, r); for (const l of String(lb.solution[r]).split('\n')) exec(S, l); }
  }
  if (PJ.STAGE[spec.n]) PJ.STAGE[spec.n](L);
  L.w.t0 = L.w.t; L.ev = []; L.R = {}; L.ui = { route: spec.route || 'home' }; L.w.mark = L.w.mark || {};
  return L;
}
const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M3 12h12M3 18h7"/><circle cx="18" cy="16" r="3"/></svg>';
G.ENGINE = {
  writeText(S, file, value) {
    writeFile({ L: S.L, ...S.stack.at(-1) }, file, value, false);
  },
  createLab, api: PJ.api, session, prompt, exec, complete, noHelpKey: true,
  help: () => 'Tape help pour la liste des commandes, man COMMANDE pour la syntaxe.',
  classify: line => /^(\S+: )?(error|ERROR|FATAL|failed|Failed)|Permission denied|command not found|No such file|could not|Could not|cannot |refused|REFUSED|NXDOMAIN|NOTZONE|NOTAUTH|update failed|curl: \(\d+\)|Unit .* (could not be found|not loaded)|psp_rejected|source_ip_not_allowed|read-only transaction|"status":"degraded"/.test(line) ? 'err'
    : /active \(running\)|active \(waiting\)|accepting connections|succeeded!|status: NOERROR|^HTTP\/2 2\d\d|"status":"ok"|"allowlisted":true|"statut":"payee"|Logical volume .* created|syntax is ok|test is successful/.test(line) ? 'okk'
    : /^(Created symlink|Removed )|ALTER DATABASE|^real\t/.test(line) ? 'chg' : /^(Linux |Last login|The programs included)/.test(line) ? 'sys' : null,
  tabInfo: (L) => ({ ok: true, label: `bastion · ${TM.hm(L.w.t)}` }),
  consoles: (L) => PJ.mount ? [{ id: 'pj', label: 'Projets IT Aurora', icon: ICON, url: 'projets.aurora-sport.fr/#' + ((L.ui && L.ui.route) || 'home'), mount: (el, ctx) => PJ.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L })) }] : [],
  snapshot: L => JSON.stringify(L),
  restore: (spec, snap) => { const L = typeof snap === 'string' ? JSON.parse(snap) : U.clone(snap); L.R = L.R || {}; L.ui = L.ui || { route: 'home' }; return L; },
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

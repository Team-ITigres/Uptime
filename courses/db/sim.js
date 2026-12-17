/* Uptime · Bases de données pour l'admin — modèle (sans DOM) : serveurs Linux PostgreSQL et Windows SQL Server d'Aurora,
   paramètres, pg_hba.conf, rôles et droits, journaux de transactions, sauvegardes, moteur SQL d'administration
   (PostgreSQL et T-SQL), formats de sortie psql et sqlcmd, état initial des missions, persistance. */
(function (G) {
'use strict';
const X = G.DBX = {};

// =====================================================================================================  utilitaires
const p2 = n => String(n).padStart(2, '0');
const clone = o => o == null ? o : JSON.parse(JSON.stringify(o));
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const T = (y, mo, d, h = 0, mi = 0, s = 0, ms = 0) => Date.UTC(y, mo - 1, d, h, mi, s, ms);
const P = ms => { const d = new Date(ms); return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds(), ms: d.getUTCMilliseconds(), wd: d.getUTCDay() }; };
const F = {
  date: ms => { const t = P(ms); return `${t.y}-${p2(t.mo)}-${p2(t.d)}`; },
  time: ms => { const t = P(ms); return `${p2(t.h)}:${p2(t.mi)}:${p2(t.s)}`; },
  micro: ms => (String(P(ms).ms).padStart(3, '0') + String((Math.floor(ms / 1000) * 7919 + ms) % 1000).padStart(3, '0')).replace(/0+$/, ''),
  pg: ms => `${F.date(ms)} ${F.time(ms)}${ms % 1000 ? '.' + F.micro(ms) : ''}${X.dst(ms) ? '+02' : '+01'}`,
  pglog: ms => `${F.date(ms)} ${F.time(ms)}.${String(P(ms).ms).padStart(3, '0')} CET`,
  sql: ms => `${F.date(ms)} ${F.time(ms)}.${String(P(ms).ms).padStart(3, '0')}`,
  jd: ms => { const t = P(ms); return `${MON[t.mo - 1]} ${p2(t.d)} ${F.time(ms)}`; },
  ls: ms => { const t = P(ms); return `${MON[t.mo - 1]} ${String(t.d).padStart(2)} ${p2(t.h)}:${p2(t.mi)}`; },
  win: ms => { const t = P(ms); return `${p2(t.d)}/${p2(t.mo)}/${t.y}     ${p2(t.h)}:${p2(t.mi)}`; },
  cmd: ms => { const t = P(ms); return `${DAY[t.wd]} ${MON[t.mo - 1]} ${String(t.d).padStart(2)} ${F.time(ms)} CET ${t.y}`; },
  stamp: ms => { const t = P(ms); return `${t.y}${p2(t.mo)}${p2(t.d)}`; },
};
X.dst = ms => { const t = P(ms); const lastSun = mo => { const d = new Date(Date.UTC(t.y, mo, 0)); return d.getUTCDate() - d.getUTCDay(); }; const a = T(t.y, 3, lastSun(3), 2), b = T(t.y, 10, lastSun(10), 3); return ms >= a && ms < b; };
X.F = F; X.T = T; X.clone = clone; X.p2 = p2;
// Lecture d'une date saisie (« 2026-12-10 14:32:00+01 », « 2026-12-15T10:46:30 »…) en heure de Paris (CET, +01 en décembre)
X.parseTime = s => {
  const m = /^\s*'?(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)(?::(\d\d)(?:\.(\d{1,6}))?)?\s*(?:(CET|Europe\/Paris)|([+-]\d\d)(?::?(\d\d))?|Z)?'?\s*$/i.exec(String(s || ''));
  if (!m) return null;
  let ms = T(+m[1], +m[2], +m[3], +m[4], +m[5], +(m[6] || 0), m[7] ? Math.floor(+(m[7] + '000').slice(0, 6) / 1000) : 0);
  if (m[9]) ms -= (+m[9] - 1) * 3600000 + (m[9].startsWith('-') ? -1 : 1) * (+(m[10] || 0) - 0) * 60000;
  else if (/Z\s*'?\s*$/.test(s)) ms += 3600000;
  return ms;
};
const G32 = 4294967296, SEG = 16777216;
const hex8 = n => Math.floor(n).toString(16).toUpperCase().padStart(8, '0');
X.lsn = n => Math.floor(n / G32).toString(16).toUpperCase() + '/' + Math.floor(n % G32).toString(16).toUpperCase();
X.parseLsn = s => { const m = /^([0-9A-F]{1,8})\/([0-9A-F]{1,8})$/i.exec(String(s).trim()); return m ? parseInt(m[1], 16) * G32 + parseInt(m[2], 16) : null; };
X.walName = (tli, n) => hex8(tli) + hex8(Math.floor(n / G32)) + hex8(Math.floor((n % G32) / SEG));
X.segOf = n => Math.floor(n / SEG);
X.SEG = SEG;
// LSN SQL Server : numeric(25,0) affiché « <VLF><bloc sur 10 chiffres><slot sur 5 chiffres> »
X.mlsn = n => String(1200 + Math.floor(n / 1e7)) + String(Math.floor(n % 1e7) * 37).padStart(10, '0') + '00001';
X.sizeP = b => { let v = Math.round(b); if (Math.abs(v) < 10240) return v + ' bytes'; for (const u of ['kB', 'MB', 'GB', 'TB', 'PB']) { v = v / 1024; if (Math.abs(Math.round(v)) < 10240 || u === 'PB') return Math.round(v) + ' ' + u; } };
X.human = b => { if (b < 1024) return b + ''; const u = ['K', 'M', 'G', 'T']; let v = b, i = -1; while (v >= 1024 && i < 3) { v /= 1024; i++; } return (v < 10 ? (Math.ceil(v * 10) / 10).toFixed(1) : Math.ceil(v)) + u[i]; };
let RNG = 1;
X.rnd = seed => { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
X.pid = L => (L.pidc = (L.pidc || 48000) + 1 + Math.floor(((L.pidc || 48000) * 7) % 13));

// =====================================================================================================  monde
X.world = (lab, now) => ({ v: 1, lab, now, H: {}, nfs: {}, wfs: {}, ev: [], seen: {}, ui: {}, R: {}, hist: {}, erp: null, ag: null, pidc: 48100 + (RNG++ % 7) * 11 });
X.tick = (L, s) => { L.now += Math.round(s * 1000) + 137; };
X.ev = (L, k, o) => { L.ev.push(Object.assign({ k, t: L.now }, o)); if (L.ev.length > 400) L.ev.splice(0, L.ev.length - 400); };
X.host = (L, n) => L.H[n] || L.H[Object.keys(L.H).find(k => k.toLowerCase() === String(n || '').toLowerCase())] || null;
X.byAddr = (L, a) => { a = String(a || '').toLowerCase().replace(/\.aurora-sport\.fr$|\.aurora\.local$/, ''); if (a === 'localhost' || a === '127.0.0.1') return null; return Object.values(L.H).find(h => h.ip === a || h.name.toLowerCase() === a) || null; };

// =====================================================================================================  système de fichiers Linux (dépôt NFS partagé sous /mnt/pgsauve)
const NFS = '/mnt/pgsauve';
const fsOf = (L, H, p) => (H.nfs && (p === NFS || p.startsWith(NFS + '/'))) ? L.nfs : H.fs;
const FS = X.fs = {
  norm(p, cwd, home) {
    if (p == null || p === '') return cwd;
    if (p === '~' || p.startsWith('~/')) p = home + p.slice(1);
    const abs = p.startsWith('/') ? p : (cwd === '/' ? '' : cwd) + '/' + p;
    const out = [];
    for (const s of abs.split('/')) { if (!s || s === '.') continue; if (s === '..') out.pop(); else out.push(s); }
    return '/' + out.join('/');
  },
  get: (L, H, p) => fsOf(L, H, p)[p] || null,
  put(L, H, p, n) { fsOf(L, H, p)[p] = n; return n; },
  file(L, H, p, body, o = 'root', g = 'root', m = 0o644, extra) { return FS.put(L, H, p, Object.assign({ t: 'f', o, g, m, b: body, mt: L.now }, extra || {})); },
  dir(L, H, p, o = 'root', g = 'root', m = 0o755) { const n = FS.get(L, H, p); if (n) return n; return FS.put(L, H, p, { t: 'd', o, g, m, mt: L.now }); },
  mkdirp(L, H, p, o = 'root', g = 'root', m = 0o755) { const parts = p.split('/').filter(Boolean); let cur = ''; for (const s of parts) { cur += '/' + s; if (!FS.get(L, H, cur)) FS.dir(L, H, cur, o, g, m); } return FS.get(L, H, p); },
  kids(L, H, p) {
    const map = fsOf(L, H, p === '/' ? '/x' : p + '/x'), pre = p === '/' ? '/' : p + '/', out = new Set();
    for (const k of Object.keys(map)) if (k.startsWith(pre) && k.length > pre.length && !k.slice(pre.length).includes('/')) out.add(k.slice(pre.length));
    if (p === '/mnt' && H.nfs) out.add('pgsauve');
    return [...out].sort((a, b) => a.replace(/^\./, '').localeCompare(b.replace(/^\./, ''), 'en'));
  },
  tree(L, H, p) { const map = fsOf(L, H, p), pre = p + '/'; return Object.keys(map).filter(k => k === p || k.startsWith(pre)); },
  del(L, H, p) { const map = fsOf(L, H, p); for (const k of FS.tree(L, H, p)) delete map[k]; },
  move(L, H, a, b) { const ma = fsOf(L, H, a), mb = fsOf(L, H, b); for (const k of FS.tree(L, H, a)) { const n = ma[k]; delete ma[k]; mb[b + k.slice(a.length)] = n; } },
  copy(L, H, a, b, keep, owner) {
    const ma = fsOf(L, H, a), mb = fsOf(L, H, b);
    for (const k of FS.tree(L, H, a)) { const n = clone(ma[k]); if (!keep) { n.mt = L.now; if (owner) { n.o = owner; n.g = owner; } } mb[b + k.slice(a.length)] = n; }
  },
  size(L, H, p) { let s = 0; for (const k of FS.tree(L, H, p)) { const n = FS.get(L, H, k); if (n.t === 'f') s += n.sz != null ? n.sz : (n.b || '').length; } return s; },
};
X.NFS = NFS;
// Droits Unix
X.uid = (H, u) => (H.users[u] || {}).uid;
X.inGroup = (H, u, g) => u === g || ((H.users[u] || {}).groups || []).includes(g);
X.can = (H, u, n, bit) => { // bit : 4 lire, 2 écrire, 1 traverser/exécuter
  if (!n) return false; if (u === 'root') return bit !== 1 || n.t === 'd' || (n.m & 0o111) !== 0;
  if (n.o === u) return !!(n.m & (bit << 6)); if (X.inGroup(H, u, n.g)) return !!(n.m & (bit << 3)); return !!(n.m & bit);
};
X.modeStr = n => (n.t === 'd' ? 'd' : n.t === 'l' ? 'l' : '-') + [6, 3, 0].map(s => ((n.m >> s) & 4 ? 'r' : '-') + ((n.m >> s) & 2 ? 'w' : '-') + ((n.m >> s) & 1 ? 'x' : '-')).join('');

// =====================================================================================================  paramètres PostgreSQL
// ctx : postmaster (redémarrage), sighup (rechargement), superuser, user ; type : mem (unité de base kB/8kB/MB), time (ms/s/min), bool, enum, int, real, string
const KB = { B: 1 / 1024, kB: 1, MB: 1024, GB: 1048576, TB: 1073741824 }, TU = { us: 0.001, ms: 1, s: 1000, min: 60000, h: 3600000, d: 86400000 };
X.TU = TU;
const PSET = X.PSET = {
  listen_addresses: { ctx: 'postmaster', def: 'localhost', type: 'string', d: 'Sets the host name or IP address(es) to listen to.' },
  port: { ctx: 'postmaster', def: '5432', type: 'int' },
  max_connections: { ctx: 'postmaster', def: '100', type: 'int' },
  shared_buffers: { ctx: 'postmaster', def: '128MB', type: 'mem', base: 8 },
  work_mem: { ctx: 'user', def: '4MB', type: 'mem', base: 1 },
  maintenance_work_mem: { ctx: 'user', def: '64MB', type: 'mem', base: 1 },
  effective_cache_size: { ctx: 'user', def: '4GB', type: 'mem', base: 8 },
  wal_level: { ctx: 'postmaster', def: 'replica', type: 'enum', vals: ['minimal', 'replica', 'logical'] },
  archive_mode: { ctx: 'postmaster', def: 'off', type: 'enum', vals: ['always', 'on', 'off'] },
  archive_command: { ctx: 'sighup', def: '', type: 'string' },
  archive_timeout: { ctx: 'sighup', def: '0', type: 'time', base: 's' },
  restore_command: { ctx: 'sighup', def: '', type: 'string' },
  recovery_target_time: { ctx: 'postmaster', def: '', type: 'string' },
  recovery_target_action: { ctx: 'postmaster', def: 'pause', type: 'enum', vals: ['pause', 'promote', 'shutdown'] },
  primary_conninfo: { ctx: 'sighup', def: '', type: 'string' },
  primary_slot_name: { ctx: 'sighup', def: '', type: 'string' },
  hot_standby: { ctx: 'postmaster', def: 'on', type: 'bool' },
  max_wal_senders: { ctx: 'postmaster', def: '10', type: 'int' },
  max_replication_slots: { ctx: 'postmaster', def: '10', type: 'int' },
  max_slot_wal_keep_size: { ctx: 'sighup', def: '-1', type: 'mem', base: 1024 },
  wal_keep_size: { ctx: 'sighup', def: '0', type: 'mem', base: 1024 },
  max_wal_size: { ctx: 'sighup', def: '1GB', type: 'mem', base: 1024 },
  checkpoint_timeout: { ctx: 'sighup', def: '5min', type: 'time', base: 's' },
  log_min_duration_statement: { ctx: 'superuser', def: '-1', type: 'time', base: 'ms' },
  log_line_prefix: { ctx: 'sighup', def: '%m [%p] %q%u@%d ', type: 'string' },
  log_statement: { ctx: 'superuser', def: 'none', type: 'enum', vals: ['none', 'ddl', 'mod', 'all'] },
  log_lock_waits: { ctx: 'superuser', def: 'off', type: 'bool' },
  idle_in_transaction_session_timeout: { ctx: 'user', def: '0', type: 'time', base: 'ms' },
  statement_timeout: { ctx: 'user', def: '0', type: 'time', base: 'ms' },
  lock_timeout: { ctx: 'user', def: '0', type: 'time', base: 'ms' },
  password_encryption: { ctx: 'user', def: 'scram-sha-256', type: 'enum', vals: ['md5', 'scram-sha-256'] },
  ssl: { ctx: 'sighup', def: 'off', type: 'bool' },
  autovacuum: { ctx: 'sighup', def: 'on', type: 'bool' },
  autovacuum_vacuum_scale_factor: { ctx: 'sighup', def: '0.2', type: 'real' },
  random_page_cost: { ctx: 'user', def: '4', type: 'real' },
  timezone: { ctx: 'user', def: 'GMT', type: 'string', name: 'TimeZone' },
  shared_preload_libraries: { ctx: 'postmaster', def: '', type: 'string' },
  cluster_name: { ctx: 'postmaster', def: '', type: 'string' },
  io_method: { ctx: 'postmaster', def: 'worker', type: 'enum', vals: ['sync', 'worker', 'io_uring'], from: 18 },
  data_directory: { ctx: 'postmaster', def: '', type: 'string', fixed: true },
  hba_file: { ctx: 'postmaster', def: '', type: 'string', fixed: true },
  config_file: { ctx: 'postmaster', def: '', type: 'string', fixed: true },
};
const pName = n => { const k = String(n).toLowerCase(); return PSET[k] && !(PSET[k].fixed && false) ? k : null; };
// Valeur → forme canonique affichée par SHOW (« 4GB », « 500ms », « on »…) ; renvoie { v } ou { err, hint }
X.pval = (name, raw, ver) => {
  const d = PSET[name]; let s = String(raw).trim().replace(/^'(.*)'$/s, '$1');
  if (!d || (d.from && ver < d.from)) return { err: `unrecognized configuration parameter "${name}"` };
  const bad = (hint) => ({ err: `invalid value for parameter "${name}": "${s}"`, hint });
  if (d.type === 'mem') {
    const m = /^(-?\d+)\s*(B|kB|MB|GB|TB)?$/.exec(s); if (!m) return bad('Valid units for this parameter are "B", "kB", "MB", "GB", and "TB".');
    if (+m[1] === -1 && name === 'max_slot_wal_keep_size') return { v: '-1' };
    let kb = +m[1] * (m[2] ? KB[m[2]] : (d.base || 1)); if (kb < 0) return bad();
    const u = [['TB', 1073741824], ['GB', 1048576], ['MB', 1024], ['kB', 1]].find(([, f]) => kb % f === 0 && kb >= f) || ['kB', 1];
    return { v: kb === 0 ? '0' : (kb / u[1]) + u[0], kb };
  }
  if (d.type === 'time') {
    const m = /^(-?\d+)\s*(us|ms|s|min|h|d)?$/.exec(s); if (!m) return bad('Valid units for this parameter are "us", "ms", "s", "min", "h", and "d".');
    if (+m[1] <= 0) return { v: String(+m[1]), ms: +m[1] };
    const ms = +m[1] * (m[2] ? TU[m[2]] : TU[d.base]);
    const u = [['d', 86400000], ['h', 3600000], ['min', 60000], ['s', 1000], ['ms', 1]].find(([, f]) => ms % f === 0) || ['ms', 1];
    return { v: (ms / u[1]) + u[0], ms };
  }
  if (d.type === 'bool') { const b = /^(on|true|yes|1)$/i.test(s) ? 'on' : /^(off|false|no|0)$/i.test(s) ? 'off' : null; return b ? { v: b } : { err: `parameter "${name}" requires a Boolean value` }; }
  if (d.type === 'enum') { const v = d.vals.find(x => x === s.toLowerCase()); return v ? { v } : { err: `invalid value for parameter "${name}": "${s}"`, hint: `Available values: ${d.vals.join(', ')}.` }; }
  if (d.type === 'int') return /^\d+$/.test(s) ? { v: s } : { err: `invalid value for parameter "${name}": "${s}"` };
  if (d.type === 'real') return /^\d+(\.\d+)?$/.test(s) ? { v: String(+s) } : { err: `invalid value for parameter "${name}": "${s}"` };
  return { v: s };
};
// Fichiers de configuration (postgresql.conf, conf.d/*.conf, postgresql.auto.conf) → { vals, errs }
X.parseConf = (body, file) => {
  const vals = {}, errs = [], inc = [];
  String(body || '').split('\n').forEach((ln, i) => {
    const t = ln.replace(/(^|\s)#.*$/, '').trim(); if (!t) return;
    const m = /^([A-Za-z_][\w.]*)\s*=?\s*('(?:[^']|'')*'|\S+)\s*$/.exec(t);
    if (!m) { errs.push(`syntax error in file "${file}" line ${i + 1}, near token "${t.split(/\s+/)[1] || t}"`); return; }
    const k = m[1].toLowerCase(), v = m[2].startsWith("'") ? m[2].slice(1, -1).replace(/''/g, "'") : m[2];
    if (k === 'include_dir' || k === 'include' || k === 'include_if_exists') { inc.push([k, v]); return; }
    vals[k] = { v, line: i + 1, file };
  });
  return { vals, errs, inc };
};

// =====================================================================================================  pg_hba.conf
X.parseHba = body => {
  const rules = [];
  String(body || '').split('\n').forEach((ln, i) => {
    const t = ln.replace(/#.*$/, '').trim(); if (!t) return;
    const w = t.split(/\s+/); const r = { line: i + 1, type: w[0], db: (w[1] || '').split(','), user: (w[2] || '').split(','), raw: t };
    if (!/^(local|host|hostssl|hostnossl|hostgssenc|hostnogssenc)$/.test(r.type)) { r.err = `invalid connection type "${r.type}"`; rules.push(r); return; }
    let k = 3;
    if (r.type !== 'local') {
      r.addr = w[3]; k = 4;
      if (r.addr && !/\//.test(r.addr) && /^\d+\.\d+\.\d+\.\d+$/.test(r.addr) && w[4] && /^\d+\.\d+\.\d+\.\d+$/.test(w[4])) { const mask = w[4].split('.').reduce((a, o) => a + (+o).toString(2).replace(/0/g, '').length, 0); r.addr += '/' + mask; k = 5; }
      if (!r.addr) { r.err = 'end-of-line before IP address specification'; rules.push(r); return; }
      if (!/^(all|samehost|samenet|[\w.-]+|\d+\.\d+\.\d+\.\d+\/\d+|[0-9a-f:]+\/\d+)$/i.test(r.addr)) { r.err = `invalid IP address "${r.addr}"`; rules.push(r); return; }
    }
    r.method = w[k]; r.opts = w.slice(k + 1).join(' ');
    if (!r.method) r.err = 'end-of-line before authentication method';
    else if (!/^(trust|reject|scram-sha-256|md5|password|peer|ident|cert|ldap|radius|pam|gss|sspi|oauth)$/.test(r.method)) r.err = `invalid authentication method "${r.method}"`;
    rules.push(r);
  });
  return rules;
};
const ip2n = ip => ip.split('.').reduce((a, o) => a * 256 + (+o), 0);
X.inNet = (ip, cidr) => { if (!cidr || !ip) return false; if (cidr === 'all') return true; const [n, b] = cidr.split('/'); if (!/^\d+\.\d+\.\d+\.\d+$/.test(n)) return false; const bits = +b; const m = bits === 0 ? 0 : (0xFFFFFFFF << (32 - bits)) >>> 0; return ((ip2n(ip) & m) >>> 0) === ((ip2n(n) & m) >>> 0); };
// Connexion : { local, ip, ssl, db, user, repl } → règle retenue (première qui correspond) ou null
X.hbaMatch = (st, rules, c) => {
  for (const r of rules) {
    if (r.err) continue;
    if (c.local ? r.type !== 'local' : r.type === 'local') continue;
    if (!c.local) { if (r.type === 'hostssl' && !c.ssl) continue; if (r.type === 'hostnossl' && c.ssl) continue; if (/gssenc/.test(r.type)) continue; if (!X.inNet(c.ip, r.addr)) continue; }
    const dbOk = r.db.some(d => c.repl ? d === 'replication' : (d === 'all' || d === c.db || (d === 'sameuser' && c.db === c.user) || (d.startsWith('+') && X.memberOf(st, c.user, d.slice(1)))));
    if (!dbOk) continue;
    if (!r.user.some(u => u === 'all' || u === c.user || (u.startsWith('+') && X.memberOf(st, c.user, u.slice(1))))) continue;
    return r;
  }
  return null;
};

// =====================================================================================================  rôles et droits PostgreSQL
X.memberOf = (st, r, g, seen = new Set()) => {
  if (r === g) return true; const R = st.roles[r]; if (!R || seen.has(r)) return false; seen.add(r);
  return (R.in || []).some(x => X.memberOf(st, x, g, seen));
};
// rôles dont r hérite (lui compris)
X.effRoles = (st, r) => { const out = new Set([r]), q = [r]; while (q.length) { const R = st.roles[q.shift()]; if (!R || R.inherit === false && out.size > 1) continue; for (const x of R.in || []) if (!out.has(x)) { out.add(x); q.push(x); } } return out; };
const PRIV = { SELECT: 'r', INSERT: 'a', UPDATE: 'w', DELETE: 'd', TRUNCATE: 'D', REFERENCES: 'x', TRIGGER: 't', MAINTAIN: 'm', USAGE: 'U', CREATE: 'C', CONNECT: 'c', TEMPORARY: 'T', TEMP: 'T', EXECUTE: 'X' };
X.PRIV = PRIV;
X.allPriv = (kind, ver) => kind === 'r' ? (ver >= 17 ? 'arwdDxtm' : 'arwdDxt') : kind === 'S' ? 'rwU' : kind === 'n' ? 'UC' : kind === 'db' ? 'CTc' : '';
const ORDER = 'arwdDxtmXUCTc';
X.sortPriv = s => [...new Set(s)].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).join('');
// ACL : null = droits par défaut (propriétaire seulement) ; sinon { grantee: 'privs' }, '' = PUBLIC
X.aclOf = (obj, kind, ver) => obj.acl || { [obj.owner]: X.allPriv(kind, ver) };
X.aclStr = (obj, kind, ver, grantor) => obj.acl ? Object.entries(obj.acl).filter(([, p]) => p).map(([g, p]) => `${g === 'PUBLIC' ? '' : g}=${p}/${grantor || obj.owner}`).join('\n') : '';
X.hasPriv = (st, role, obj, kind, letter, ver) => {
  const R = st.roles[role]; if (R && R.super) return true;
  const eff = X.effRoles(st, role); if (eff.has(obj.owner)) return true;
  const acl = X.aclOf(obj, kind, ver);
  return Object.entries(acl).some(([g, p]) => (g === 'PUBLIC' || eff.has(g)) && p.includes(letter));
};
X.grant = (obj, kind, ver, who, letters, revoke) => {
  obj.acl = obj.acl || { [obj.owner]: X.allPriv(kind, ver) };
  const cur = obj.acl[who] || '';
  obj.acl[who] = revoke ? [...cur].filter(c => !letters.includes(c)).join('') : X.sortPriv(cur + letters);
  if (!obj.acl[who]) delete obj.acl[who];
};
X.scram = (pw, salt) => 'SCRAM-SHA-256$4096:' + btoa16(salt + pw).slice(0, 22) + '==$' + btoa16(pw + salt).slice(0, 43) + '=:' + btoa16(pw).slice(0, 43) + '=';
function btoa16(s) { let h = 2166136261; let out = ''; const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; for (let i = 0; i < 64; i++) { h ^= s.charCodeAt(i % Math.max(1, s.length)) + i; h = Math.imul(h, 16777619) >>> 0; out += A[h % 64]; } return out; }
X.pwOk = (R, pw) => !!(R && R.pw && R.pw.plain === pw && (!R.valid || true));
X.mkRole = (name, o = {}) => Object.assign({ name, super: false, inherit: true, createrole: false, createdb: false, login: false, repl: false, bypass: false, conn: -1, pw: null, valid: null, in: [], cfg: {}, oid: 16384 + (name.length * 97 + name.charCodeAt(0) * 13) % 900 }, o);
X.HASH = {};
X.setPw = (R, pw, salt) => { if (pw != null && /^SCRAM-SHA-256\$/.test(pw)) { R.pw = X.HASH[pw] ? { plain: X.HASH[pw], hash: pw } : { plain: null, hash: pw }; return; } R.pw = pw == null ? null : { plain: pw, hash: X.scram(pw, salt || R.name) }; if (R.pw) X.HASH[R.pw.hash] = pw; };

// =====================================================================================================  PostgreSQL : installation, fichiers, démarrage, journaux
const PGV = { 17: '17.9', 18: '18.5' };
const PGFULL = v => `${PGV[v]} (Debian ${PGV[v]}-1.pgdg13+1)`;
X.PGV = PGV; X.PGFULL = PGFULL;
X.pgVersion = v => `PostgreSQL ${PGFULL(v)} on x86_64-pc-linux-gnu, compiled by gcc (Debian 14.2.0-19) 14.2.0, 64-bit`;
const PG = X.pg = {};
PG.key = (v, n = 'main') => v + '/' + n;
PG.unit = cl => `postgresql@${cl.ver}-${cl.name}`;
PG.confBody = (v, o = {}) => `# -----------------------------
# PostgreSQL configuration file
# -----------------------------
#
# This file consists of lines of the form:
#
#   name = value
#
# (The "=" is optional.)  Whitespace may be used.  Comments are introduced with
# "#" anywhere on a line.  The complete list of parameter names and allowed
# values can be found in the PostgreSQL documentation.
#
# Paramètres absents de ce fichier : valeur par défaut (SHOW, pg_settings).
# Fichier simplifié par la simulation : seules les sections utiles au cours sont reprises.

#------------------------------------------------------------------------------
# FILE LOCATIONS
#------------------------------------------------------------------------------

data_directory = '/var/lib/postgresql/${v}/main'		# use data in another directory
hba_file = '/etc/postgresql/${v}/main/pg_hba.conf'	# host-based authentication file
ident_file = '/etc/postgresql/${v}/main/pg_ident.conf'	# ident configuration file
external_pid_file = '/var/run/postgresql/${v}-main.pid'			# write an extra PID file

#------------------------------------------------------------------------------
# CONNECTIONS AND AUTHENTICATION
#------------------------------------------------------------------------------

${o.listen ? `listen_addresses = '${o.listen}'` : "#listen_addresses = 'localhost'"}		# what IP address(es) to listen on;
					# comma-separated list of addresses;
					# defaults to 'localhost'; use '*' for all
port = 5432				# (change requires restart)
max_connections = ${o.maxconn || 100}			# (change requires restart)
unix_socket_directories = '/var/run/postgresql'	# comma-separated list of directories
#password_encryption = scram-sha-256	# scram-sha-256 or md5
ssl = on
ssl_cert_file = '/etc/ssl/certs/ssl-cert-snakeoil.pem'
ssl_key_file = '/etc/ssl/private/ssl-cert-snakeoil.key'

#------------------------------------------------------------------------------
# RESOURCE USAGE (except WAL)
#------------------------------------------------------------------------------

shared_buffers = ${o.sb || '128MB'}			# min 128kB
					# (change requires restart)
#work_mem = 4MB				# min 64kB
#maintenance_work_mem = 64MB		# min 64kB
${v >= 18 ? "#io_method = worker			# worker, io_uring, sync\n					# (change requires restart)\n" : ''}dynamic_shared_memory_type = posix	# the default is usually the first option

#------------------------------------------------------------------------------
# WRITE-AHEAD LOG
#------------------------------------------------------------------------------

#wal_level = replica			# minimal, replica, or logical
					# (change requires restart)
max_wal_size = ${o.maxwal || '1GB'}
min_wal_size = 80MB
#archive_mode = off		# enables archiving; off, on, or always
				# (change requires restart)
#archive_command = ''		# command to use to archive a WAL file
				# placeholders: %p = path of file to archive
				#               %f = file name only
				# e.g. 'test ! -f /mnt/server/archivedir/%f && cp %p /mnt/server/archivedir/%f'
#restore_command = ''		# command to use to restore an archived WAL file
#recovery_target_time = ''	# the time stamp up to which recovery will proceed
#recovery_target_action = 'pause'	# 'pause', 'promote', 'shutdown'

#------------------------------------------------------------------------------
# REPLICATION
#------------------------------------------------------------------------------

#max_wal_senders = 10		# max number of walsender processes
#max_replication_slots = 10	# max number of replication slots
#max_slot_wal_keep_size = -1	# in megabytes; -1 disables
#primary_conninfo = ''			# connection string to sending server
#primary_slot_name = ''			# replication slot on sending server
#hot_standby = on			# "off" disallows queries during recovery

#------------------------------------------------------------------------------
# REPORTING AND LOGGING
#------------------------------------------------------------------------------

#log_min_duration_statement = -1	# -1 is disabled, 0 logs all statements
					# and their durations, > 0 logs only
					# statements running at least this number
					# of milliseconds
log_line_prefix = '%m [%p] %q%u@%d '		# special values:
					#   %m = timestamp with milliseconds
					#   %p = process ID
					#   %u = user name, %d = database name
${o.logStatement ? `log_statement = '${o.logStatement}'` : "#log_statement = 'none'"}			# none, ddl, mod, all
log_timezone = 'Europe/Paris'
cluster_name = '${v}/main'			# added to process titles if nonempty

#------------------------------------------------------------------------------
# CLIENT CONNECTION DEFAULTS
#------------------------------------------------------------------------------

datestyle = 'iso, dmy'
timezone = 'Europe/Paris'
lc_messages = 'C.UTF-8'
default_text_search_config = 'pg_catalog.french'

#------------------------------------------------------------------------------
# CONFIG FILE INCLUDES
#------------------------------------------------------------------------------

include_dir = 'conf.d'			# include files ending in '.conf' from
					# a directory, e.g., 'conf.d'
`;
PG.hbaBody = (extra = '') => `# PostgreSQL Client Authentication Configuration File
# ===================================================
#
# Refer to the "Client Authentication" section in the PostgreSQL
# documentation for a complete description of this file.
#
# TYPE  DATABASE        USER            ADDRESS                 METHOD

# Database administrative login by Unix domain socket
local   all             postgres                                peer

# "local" is for Unix domain socket connections only
local   all             all                                     peer
# IPv4 local connections:
host    all             all             127.0.0.1/32            scram-sha-256
# IPv6 local connections:
host    all             all             ::1/128                 scram-sha-256
# Allow replication connections from localhost, by a user with the
# replication privilege.
local   replication     all                                     peer
host    replication     all             127.0.0.1/32            scram-sha-256
host    replication     all             ::1/128                 scram-sha-256
${extra}`;
PG.AUTO = '# Do not edit this file manually!\n# It will be overwritten by the ALTER SYSTEM command.\n';
PG.newLive = (L, ver, sysid, o = {}) => ({
  sysid, ver, tli: 1, lsn: o.lsn || 0x1000000 + 0x28, lsnT: L.now, rate: o.rate || 300, xid: o.xid || 750, init: L.now, checksums: ver >= 18 || !!o.checksums,
  roles: { postgres: X.mkRole('postgres', { super: true, createrole: true, createdb: true, login: true, repl: true, bypass: true, oid: 10 }) },
  dbs: { postgres: PG.newDb('postgres', 'postgres', 7.4), template1: PG.newDb('template1', 'postgres', 7.4), template0: Object.assign(PG.newDb('template0', 'postgres', 7.3), { acl: { PUBLIC: 'c', postgres: 'CTc' }, conn: false }) },
  slots: {}, hist: o.hist || null, last: L.now, ckpt: L.now,
});
PG.newDb = (name, owner, mb) => ({ name, owner, enc: 'UTF8', coll: 'fr_FR.UTF-8', acl: null, conn: true, mb, frozen: 7120, schemas: { public: { owner: 'pg_database_owner', acl: { pg_database_owner: 'UC', PUBLIC: 'U' } } }, rels: {}, dacl: [], ana: null });
// Installation Debian (paquet postgresql-<v>) : fichiers, cluster <v>/main créé et démarré
PG.install = (L, H, ver, o = {}) => {
  const k = PG.key(ver), conf = `/etc/postgresql/${ver}/main`, data = `/var/lib/postgresql/${ver}/main`;
  H.pkgs['postgresql-' + ver] = PGV[ver] + '-1.pgdg13+1'; H.pkgs['postgresql-client-' + ver] = PGV[ver] + '-1.pgdg13+1'; H.pkgs['postgresql-common'] = '287.pgdg13+1'; H.pkgs['postgresql-client-common'] = '287.pgdg13+1';
  if (!H.users.postgres) H.users.postgres = { uid: 105, gid: 112, home: '/var/lib/postgresql', shell: '/bin/bash', groups: ['postgres', 'ssl-cert'] };
  for (const d of ['/etc/postgresql', '/etc/postgresql/' + ver, conf, conf + '/conf.d', '/var/lib/postgresql', '/var/lib/postgresql/' + ver, '/var/log/postgresql', '/var/run/postgresql']) FS.dir(L, H, d, 'postgres', 'postgres', d === '/var/log/postgresql' ? 0o1775 : 0o755);
  FS.get(L, H, '/var/log/postgresql').g = 'postgres'; { const vl = FS.get(L, H, '/var/lib/postgresql'); vl.o = 'postgres'; vl.g = 'postgres'; }
  FS.dir(L, H, data, 'postgres', 'postgres', 0o700);
  FS.file(L, H, conf + '/postgresql.conf', PG.confBody(ver, o), 'postgres', 'postgres', 0o644);
  FS.file(L, H, conf + '/pg_hba.conf', PG.hbaBody(o.hba || ''), 'postgres', 'postgres', 0o640);
  FS.file(L, H, conf + '/pg_ident.conf', '# PostgreSQL User Name Maps\n# ==========================\n#\n# MAPNAME       SYSTEM-USERNAME         PG-USERNAME\n', 'postgres', 'postgres', 0o640);
  FS.file(L, H, conf + '/start.conf', '# Automatic startup configuration\n#   auto: automatically start the cluster\n#   manual: manual startup with pg_ctlcluster/postgresql@.service only\n#   disabled: refuse to start cluster\nauto\n', 'postgres', 'postgres', 0o644);
  FS.file(L, H, conf + '/pg_ctl.conf', "# Automatic pg_ctl configuration\npg_ctl_options = ''\n", 'postgres', 'postgres', 0o644);
  FS.file(L, H, conf + '/environment', '# environment variables for postgres processes\n', 'postgres', 'postgres', 0o644);
  const live = PG.newLive(L, ver, o.sysid || String(7440000000000000000 + Math.floor(X.rnd(ver * 7 + H.name.length)() * 1e15)), o);
  PG.writeData(L, H, data, live);
  FS.file(L, H, `/var/log/postgresql/postgresql-${ver}-main.log`, '', 'postgres', 'adm', 0o640);
  const cl = { ver, name: 'main', key: k, port: o.port || 5432, conf, data, log: `/var/log/postgresql/postgresql-${ver}-main.log`, running: false, pid: 0, applied: {}, pend: {}, hba: [], start: 0, mode: 'primary', recv: null, arch: { n: 0, last: null, lastT: null, f: 0, lastF: null, lastFT: null, seg: null }, act: [], live: null };
  H.pg[k] = cl; H.svc['postgresql@' + ver + '-main'] = { active: 'inactive', enabled: true, since: L.now }; H.svc.postgresql = { active: 'active', enabled: true, since: L.now, oneshot: true };
  return cl;
};
// Écrit un répertoire de données : l'état logique du cluster vit dans PG_VERSION (meta.pg) quand le serveur est arrêté
PG.writeData = (L, H, data, live, extra = {}) => {
  FS.dir(L, H, data, 'postgres', 'postgres', 0o700);
  FS.file(L, H, data + '/PG_VERSION', live.ver + '\n', 'postgres', 'postgres', 0o600, { meta: { pg: live } });
  for (const d of ['base', 'global', 'pg_commit_ts', 'pg_dynshmem', 'pg_logical', 'pg_multixact', 'pg_notify', 'pg_replslot', 'pg_serial', 'pg_snapshots', 'pg_stat', 'pg_stat_tmp', 'pg_subtrans', 'pg_tblspc', 'pg_twophase', 'pg_wal', 'pg_xact']) FS.dir(L, H, data + '/' + d, 'postgres', 'postgres', 0o700);
  FS.dir(L, H, data + '/pg_wal/archive_status', 'postgres', 'postgres', 0o700);
  if (!FS.get(L, H, data + '/postgresql.auto.conf')) FS.file(L, H, data + '/postgresql.auto.conf', extra.auto || PG.AUTO, 'postgres', 'postgres', 0o600);
  return live;
};
PG.dataLive = (L, H, data) => { const n = FS.get(L, H, data + '/PG_VERSION'); return n && n.meta && n.meta.pg || null; };
PG.lsnNow = (cl, now) => { const s = cl.live; return s ? Math.floor(s.lsn + Math.max(0, now - s.lsnT) * s.rate / 1000) : 0; };
PG.advance = (L, cl) => { const s = cl.live; if (!s || cl.mode !== 'primary') return; s.lsn = PG.lsnNow(cl, L.now); s.lsnT = L.now; };
PG.log = (L, H, cl, lvl, msg, who, pid) => {
  const f = FS.get(L, H, cl.log); if (!f) return;
  const line = `${F.pglog(L.now)} [${pid || cl.pid}] ${who ? who + ' ' : ''}${lvl}:  ${msg}`;
  f.b = (f.b + line + '\n').split('\n').slice(-600).join('\n'); f.mt = L.now;
};
// Lit la configuration effective sur disque : postgresql.conf, conf.d/*.conf puis postgresql.auto.conf
PG.readConf = (L, H, cl) => {
  const vals = {}, errs = [];
  const read = (path) => { const n = FS.get(L, H, path); if (!n) return; const r = X.parseConf(n.b, path); errs.push(...r.errs); Object.assign(vals, r.vals);
    for (const [k, v] of r.inc) if (k === 'include_dir') { const d = v.startsWith('/') ? v : path.replace(/\/[^/]+$/, '') + '/' + v; for (const f of FS.kids(L, H, d).filter(x => x.endsWith('.conf'))) read(d + '/' + f); } };
  read(cl.conf + '/postgresql.conf'); read(cl.data + '/postgresql.auto.conf');
  const out = {}; const bad = [];
  for (const [k, o] of Object.entries(vals)) {
    if (!PSET[k] || (PSET[k].from && cl.ver < PSET[k].from)) { if (!/^(unix_socket_directories|ssl_cert_file|ssl_key_file|dynamic_shared_memory_type|min_wal_size|external_pid_file|ident_file|datestyle|lc_\w+|default_text_search_config|log_timezone)$/.test(k)) bad.push(`unrecognized configuration parameter "${k}" in file "${o.file}" line ${o.line}`); continue; }
    if (PSET[k].fixed) continue;
    const r = X.pval(k, o.v, cl.ver); if (r.err) bad.push(`${r.err}` + ''); else out[k] = { v: r.v, file: o.file, line: o.line };
  }
  return { vals: out, errs: errs.concat(bad) };
};
PG.setting = (cl, name) => { const a = cl.applied[name]; return a != null ? a.v : PSET[name] ? PSET[name].def : null; };
PG.applyAll = (cl, vals) => { cl.applied = {}; for (const [k, o] of Object.entries(vals)) cl.applied[k] = { v: o.v, src: 'configuration file', file: o.file, line: o.line }; cl.pend = {}; };
PG.listen = cl => String(PG.setting(cl, 'listen_addresses') || '').split(',').map(s => s.trim()).filter(Boolean);
PG.listening = (H, cl, ip) => cl.running && PG.listen(cl).some(a => a === '*' || a === ip || a === '0.0.0.0' || (a === H.name && true));

PG.start = (L, H, cl) => {
  const msgs = [];
  if (cl.running) return { ok: true, already: true };
  const conf = PG.readConf(L, H, cl);
  const fail = (m, det) => { cl.pid = X.pid(L); PG.log(L, H, cl, 'FATAL', m); if (det) PG.log(L, H, cl, 'DETAIL', det); PG.log(L, H, cl, 'LOG', 'database system is shut down'); return { ok: false, err: `${F.pglog(L.now)} [${cl.pid}] FATAL:  ${m}` + (det ? `\n${F.pglog(L.now)} [${cl.pid}] DETAIL:  ${det}` : '') }; };
  if (conf.errs.length) { cl.pid = X.pid(L); conf.errs.forEach(e => PG.log(L, H, cl, 'LOG', e)); return fail(`configuration file "${cl.conf}/postgresql.conf" contains errors`); }
  const dn = FS.get(L, H, cl.data);
  if (!dn) return fail(`could not access directory "${cl.data}": No such file or directory`);
  const live = PG.dataLive(L, H, cl.data);
  if (!live) return fail(`"${cl.data}" is not a valid data directory`, `File "${cl.data}/PG_VERSION" is missing.`);
  if (dn.o !== 'postgres') return fail(`data directory "${cl.data}" has wrong ownership`, 'The server must be started by the user that owns the data directory.');
  if (dn.m & 0o027) return fail(`data directory "${cl.data}" has invalid permissions`, 'Permissions should be u=rwx (0700) or u=rwx,g=rx (0750).');
  if (live.ver !== cl.ver) return fail('database files are incompatible with server', `The data directory was initialized by PostgreSQL version ${live.ver}, which is not compatible with this version ${PGFULL(cl.ver).split(' ')[0]}.`);
  PG.applyAll(cl, conf.vals);
  cl.pid = X.pid(L);
  const lsnFmt = X.lsn;
  PG.log(L, H, cl, 'LOG', `starting ${X.pgVersion(cl.ver)}`);
  for (const a of PG.listen(cl)) { if (a === '*') { PG.log(L, H, cl, 'LOG', `listening on IPv4 address "0.0.0.0", port ${cl.port}`); PG.log(L, H, cl, 'LOG', `listening on IPv6 address "::", port ${cl.port}`); } else if (a === 'localhost') { PG.log(L, H, cl, 'LOG', `listening on IPv4 address "127.0.0.1", port ${cl.port}`); PG.log(L, H, cl, 'LOG', `listening on IPv6 address "::1", port ${cl.port}`); } else PG.log(L, H, cl, 'LOG', `listening on IPv4 address "${a}", port ${cl.port}`); }
  PG.log(L, H, cl, 'LOG', `listening on Unix socket "/var/run/postgresql/.s.PGSQL.${cl.port}"`);
  const standby = !!FS.get(L, H, cl.data + '/standby.signal'), recov = !standby && !!FS.get(L, H, cl.data + '/recovery.signal');
  const label = FS.get(L, H, cl.data + '/backup_label');
  const target = PG.setting(cl, 'recovery_target_time');
  cl.live = live; cl.act = []; cl.recv = null; cl.paused = false; cl.mode = 'primary';
  if (standby || recov) {
    const bk = label && label.meta && label.meta.bk;
    const consistT = bk ? bk.endT : live.lsnT;
    if (target) {
      const tt = X.parseTime(target);
      if (tt == null) { cl.live = null; return fail(`invalid value for parameter "recovery_target_time": "${target}"`); }
      if (tt < consistT) { cl.live = null; PG.log(L, H, cl, 'LOG', `starting point-in-time recovery to ${F.pg(tt).replace(/\.\d+/, '')}`); return fail('requested recovery stop point is before consistent recovery point'); }
    }
    if (recov) {
      const rc = PG.setting(cl, 'restore_command');
      if (!rc) { cl.live = null; return fail('must specify restore_command when standby mode is not enabled'); }
      const r = PG.recover(L, H, cl, live, bk, target ? X.parseTime(target) : null, rc);
      if (!r.ok) { cl.live = null; r.log.forEach(([lv, m]) => PG.log(L, H, cl, lv, m)); return fail(r.fatal); }
      r.log.forEach(([lv, m]) => PG.log(L, H, cl, lv, m));
      const act = PG.setting(cl, 'recovery_target_action');
      if (target && act === 'promote' || !target) { PG.promoteNow(L, H, cl, true); }
      else if (target && act === 'shutdown') { PG.log(L, H, cl, 'LOG', 'shutdown at recovery target'); PG.stopData(L, H, cl); return { ok: true, shutdown: true }; }
      else { cl.mode = 'paused'; cl.paused = true; PG.log(L, H, cl, 'LOG', 'pausing at the end of recovery'); PG.log(L, H, cl, 'HINT', 'Execute pg_wal_replay_resume() to promote.'); }
    } else {
      cl.mode = 'standby';
      if (label) { PG.log(L, H, cl, 'LOG', `database system was interrupted; last known up at ${F.pglog(bk ? bk.startT : live.lsnT).replace(/\.\d+ /, ' ')}`); PG.log(L, H, cl, 'LOG', 'entering standby mode'); PG.log(L, H, cl, 'LOG', `starting backup recovery with redo LSN ${lsnFmt(bk ? bk.start : live.lsn)}, checkpoint LSN ${lsnFmt((bk ? bk.start : live.lsn) + 0x58)}, on timeline ID ${live.tli}`); PG.log(L, H, cl, 'LOG', `redo starts at ${lsnFmt(bk ? bk.start : live.lsn)}`); PG.log(L, H, cl, 'LOG', `consistent recovery state reached at ${lsnFmt(bk ? bk.end : live.lsn)}`); }
      else PG.log(L, H, cl, 'LOG', 'entering standby mode');
      PG.log(L, H, cl, 'LOG', 'database system is ready to accept read-only connections');
      FS.del(L, H, cl.data + '/backup_label'); if (label) FS.file(L, H, cl.data + '/backup_label.old', label.b, 'postgres', 'postgres', 0o600);
    }
  } else {
    if (label) { FS.del(L, H, cl.data + '/backup_label'); FS.file(L, H, cl.data + '/backup_label.old', label.b, 'postgres', 'postgres', 0o600); }
    PG.log(L, H, cl, 'LOG', `database system was shut down at ${F.pglog(live.lsnT).replace(/\.\d+ /, ' ')}`);
    PG.log(L, H, cl, 'LOG', 'database system is ready to accept connections');
  }
  cl.running = true; cl.start = L.now; live.lsnT = L.now;
  FS.file(L, H, cl.data + '/postmaster.pid', `${cl.pid}\n${cl.data}\n${Math.floor(L.now / 1000)}\n${cl.port}\n/var/run/postgresql\n*\n`, 'postgres', 'postgres', 0o600);
  FS.file(L, H, cl.data + '/postmaster.opts', `/usr/lib/postgresql/${cl.ver}/bin/postgres "-D" "${cl.data}" "-c" "config_file=${cl.conf}/postgresql.conf"\n`, 'postgres', 'postgres', 0o600);
  cl.hba = X.parseHba((FS.get(L, H, cl.conf + '/pg_hba.conf') || {}).b);
  if (PG.setting(cl, 'archive_mode') !== 'off' && !PG.setting(cl, 'archive_command')) PG.log(L, H, cl, 'WARNING', 'archive_mode enabled, yet archiving is not configured');
  H.svc[PG.unit(cl)] = Object.assign(H.svc[PG.unit(cl)] || {}, { active: 'active', since: L.now });
  X.sync(L);
  return { ok: true };
};
PG.stopData = (L, H, cl) => {
  const live = cl.live; if (live) { PG.advance(L, cl); const n = FS.get(L, H, cl.data + '/PG_VERSION'); if (n) { n.meta = { pg: live }; } }
  cl.running = false; cl.live = null; cl.act = []; cl.recv = null; FS.del(L, H, cl.data + '/postmaster.pid');
  H.svc[PG.unit(cl)] = Object.assign(H.svc[PG.unit(cl)] || {}, { active: 'inactive', since: L.now });
};
PG.stop = (L, H, cl) => {
  if (!cl.running) return { ok: true, already: true };
  PG.log(L, H, cl, 'LOG', 'received fast shutdown request'); PG.log(L, H, cl, 'LOG', 'aborting any active transactions');
  for (const a of cl.act) if (a.type === 'client backend') PG.log(L, H, cl, 'FATAL', 'terminating connection due to administrator command', `${a.user}@${a.db}`, a.pid);
  PG.log(L, H, cl, 'LOG', `background worker "logical replication launcher" (PID ${cl.pid + 7}) exited with exit code 1`);
  PG.log(L, H, cl, 'LOG', 'shutting down'); PG.log(L, H, cl, 'LOG', 'database system is shut down');
  PG.stopData(L, H, cl); X.sync(L); return { ok: true };
};
PG.reload = (L, H, cl) => {
  if (!cl.running) return { ok: false };
  PG.log(L, H, cl, 'LOG', 'received SIGHUP, reloading configuration files');
  const conf = PG.readConf(L, H, cl);
  if (conf.errs.length) { conf.errs.forEach(e => PG.log(L, H, cl, 'LOG', e)); PG.log(L, H, cl, 'LOG', `configuration file "${cl.conf}/postgresql.conf" contains errors; unaffected changes were applied`); }
  const names = new Set([...Object.keys(conf.vals), ...Object.keys(cl.applied)]);
  for (const k of names) {
    const nv = conf.vals[k] ? conf.vals[k].v : PSET[k].def, cur = PG.setting(cl, k);
    if (nv === cur) { if (conf.vals[k] && cl.applied[k]) Object.assign(cl.applied[k], { file: conf.vals[k].file, line: conf.vals[k].line }); delete cl.pend[k]; continue; }
    if (PSET[k].ctx === 'postmaster') { cl.pend[k] = nv; PG.log(L, H, cl, 'LOG', `parameter "${k}" cannot be changed without restarting the server`); continue; }
    if (conf.vals[k]) cl.applied[k] = { v: nv, src: 'configuration file', file: conf.vals[k].file, line: conf.vals[k].line }; else delete cl.applied[k];
    PG.log(L, H, cl, 'LOG', `parameter "${k}" changed to "${nv}"`);
  }
  const rules = X.parseHba((FS.get(L, H, cl.conf + '/pg_hba.conf') || {}).b);
  const bad = rules.filter(r => r.err);
  if (bad.length) { bad.forEach(r => { PG.log(L, H, cl, 'LOG', r.err); PG.log(L, H, cl, 'CONTEXT', `line ${r.line} of configuration file "${cl.conf}/pg_hba.conf"`); }); PG.log(L, H, cl, 'LOG', `${cl.conf}/pg_hba.conf was not reloaded`); }
  else cl.hba = rules;
  X.sync(L); return { ok: true };
};
PG.promoteNow = (L, H, cl, fromRecovery) => {
  const s = cl.live; const prev = s.tli; s.tli = prev + 1; s.lsnT = L.now; cl.mode = 'primary'; cl.paused = false; cl.recv = null;
  if (!fromRecovery) PG.log(L, H, cl, 'LOG', 'received promote request');
  PG.log(L, H, cl, 'LOG', `selected new timeline ID: ${s.tli}`); PG.log(L, H, cl, 'LOG', 'archive recovery complete');
  PG.log(L, H, cl, 'LOG', 'checkpoint starting: force'); PG.log(L, H, cl, 'LOG', 'database system is ready to accept connections');
  FS.del(L, H, cl.data + '/standby.signal'); FS.del(L, H, cl.data + '/recovery.signal');
  const lb = FS.get(L, H, cl.data + '/backup_label'); if (lb) { FS.del(L, H, cl.data + '/backup_label'); FS.file(L, H, cl.data + '/backup_label.old', lb.b, 'postgres', 'postgres', 0o600); }
};
// Restauration à un instant donné : rejoue les segments archivés depuis la sauvegarde de base jusqu'à la cible
PG.archDir = rc => { const m = /(\/[\w./-]+)\/(?:%f|"%f"|'%f')/.exec(rc || ''); return m ? m[1] : null; };
PG.recover = (L, H, cl, live, bk, tt, rc) => {
  const log = [], dir = PG.archDir(rc), hist = live.hist && L.hist[live.hist];
  log.push(['LOG', `database system was interrupted; last known up at ${F.pglog(bk ? bk.startT : live.lsnT).replace(/\.\d+ /, ' ')}`]);
  log.push(['LOG', tt != null ? `starting point-in-time recovery to ${F.pg(tt).replace(/\.\d+/, '')}` : 'starting archive recovery']);
  const start = bk ? bk.start : live.lsn;
  log.push(['LOG', `starting backup recovery with redo LSN ${X.lsn(start)}, checkpoint LSN ${X.lsn(start + 0x58)}, on timeline ID ${live.tli}`]);
  const segs = dir ? FS.kids(L, H, dir).filter(f => /^[0-9A-F]{24}$/.test(f)).map(f => ({ f, n: FS.get(L, H, dir + '/' + f) })).filter(x => x.n && x.n.meta && x.n.meta.wal && x.n.meta.wal.sysid === live.sysid) : [];
  const bySeg = {}; segs.forEach(x => { bySeg[x.n.meta.wal.seg] = x; });
  let seg = X.segOf(start), last = null, readable = dir && X.can(H, 'postgres', FS.get(L, H, dir), 4);
  while (readable && bySeg[seg]) { last = bySeg[seg].n.meta.wal; log.push(['LOG', `restored log file "${bySeg[seg].f}" from archive`]); if (last.t1 >= (tt || Infinity)) break; seg++; if (log.length > 120) break; }
  if (!last) { log.push(['LOG', `invalid checkpoint record`]); return { ok: false, log: log.concat(dir ? [] : [['LOG', `could not parse restore_command: ${rc}`]]), fatal: `could not locate required checkpoint record at ${X.lsn(start + 0x58)}` }; }
  log.splice(4, 0, ['LOG', `redo starts at ${X.lsn(start)}`]);
  log.push(['LOG', `completed backup recovery with redo LSN ${X.lsn(start)} and end LSN ${X.lsn(bk ? bk.end : start + 0x100)}`]);
  log.push(['LOG', `consistent recovery state reached at ${X.lsn(bk ? bk.end : start + 0x100)}`]);
  const reach = last.t1;
  if (tt != null && reach < tt) { log.push(['LOG', `cp: cannot stat '${dir}/${X.walName(live.tli, (seg + 1) * SEG)}': No such file or directory`]); log.push(['LOG', `redo done at ${X.lsn(last.seg * SEG + SEG - 0x60)}`]); log.push(['LOG', `last completed transaction was at log time ${F.pg(reach - 4000)}`]); return { ok: false, log, fatal: 'recovery ended before configured recovery target was reached' }; }
  // contenu à l'instant atteint
  const stopT = tt != null ? tt : reach;
  const evs = hist ? hist.filter(e => e.t > (bk ? bk.endT : live.lsnT) && e.t <= stopT) : [];
  for (const e of evs) PG.applyEv(live, e);
  const nextC = hist && tt != null ? hist.find(e => e.t > tt) : null;
  const lastC = hist ? [...hist].reverse().find(e => e.t <= stopT) : null;
  if (tt != null && nextC) log.push(['LOG', `recovery stopping before commit of transaction ${nextC.xid}, time ${F.pg(nextC.t)}`]);
  else if (tt != null) log.push(['LOG', `recovery stopping before commit of transaction ${live.xid + 41}, time ${F.pg(tt + 900)}`]);
  log.push(['LOG', `redo done at ${X.lsn(Math.floor(start + (stopT - (bk ? bk.startT : live.lsnT)) * live.rate / 1000))} system usage: CPU: user: 0.38 s, system: 0.21 s, elapsed: 3.74 s`]);
  if (lastC) log.push(['LOG', `last completed transaction was at log time ${F.pg(lastC.t)}`]);
  live.lsn = Math.floor(start + Math.max(0, stopT - (bk ? bk.startT : live.lsnT)) * live.rate / 1000); live.lsnT = L.now; live.reachedT = stopT;
  return { ok: true, log };
};
PG.applyEv = (live, e) => {
  const db = live.dbs[e.db || 'billetterie']; if (!db) return; const r = db.rels[e.rel || 'vente.billet']; if (!r) return;
  if (e.op === 'sale') { r.groups[e.match] = (r.groups[e.match] || 0) + e.n; r.ins = (r.ins || 0) + e.n; }
  if (e.op === 'del') { const n = r.groups[e.match] || 0; r.groups[e.match] = 0; r.dead = (r.dead || 0) + n; }
  live.xid = Math.max(live.xid, e.xid || live.xid);
};
PG.rows = r => r.groups ? Object.values(r.groups).reduce((a, b) => a + b, 0) : r.rows ? r.rows.length : (r.n || 0);
// Archivage des segments terminés (archive_mode = on) d'après archive_command
PG.archive = (L, H, cl) => {
  if (!cl.running || cl.mode !== 'primary' || PG.setting(cl, 'archive_mode') === 'off') return;
  const cmd = PG.setting(cl, 'archive_command'); if (!cmd) return;
  const s = cl.live, cur = X.segOf(PG.lsnNow(cl, L.now));
  if (cl.arch.seg == null) cl.arch.seg = cur - 1;
  let guard = 0;
  while (cl.arch.seg < cur - 1 && guard++ < 200) {
    const seg = cl.arch.seg + 1, f = X.walName(s.tli, seg * SEG);
    const m = /^(?:test ! -f (\S+)\/%f && )?(?:cp|cp -n|rsync -a|install -m 0?600) (?:"?%p"?) (\S+)\/(?:%f|"%f")$/.exec(cmd.trim());
    let err = null;
    if (!m) err = { code: 127, msg: `sh: 1: ${cmd.split(/\s+/)[0]}: not found` };
    else {
      const dir = m[2], dn = FS.get(L, H, dir);
      if (!dn) err = { code: 1, msg: `cp: cannot create regular file '${dir}/${f}': No such file or directory` };
      else if (!X.can(H, 'postgres', dn, 2) || !X.can(H, 'postgres', dn, 1)) err = { code: 1, msg: `cp: cannot create regular file '${dir}/${f}': Permission denied` };
      else if (m[1] && FS.get(L, H, dir + '/' + f)) err = { code: 1, msg: '' };
      else {
        const t0 = s.lsnT - (s.lsn - seg * SEG) * 1000 / s.rate, t1 = t0 + SEG * 1000 / s.rate;
        FS.file(L, H, dir + '/' + f, '', 'postgres', 'postgres', 0o600, { sz: SEG, meta: { wal: { sysid: s.sysid, tli: s.tli, seg, t0: Math.round(t0), t1: Math.round(Math.min(t1, L.now)) } }, mt: Math.round(Math.min(t1, L.now)) });
      }
    }
    if (err) {
      cl.arch.f++; cl.arch.lastF = f; cl.arch.lastFT = L.now;
      if (cl.arch.errAt !== f) { if (err.msg) PG.log(L, H, cl, 'LOG', err.msg); PG.log(L, H, cl, 'LOG', `archive command failed with exit code ${err.code}`); PG.log(L, H, cl, 'DETAIL', `The failed archive command was: ${cmd.replace(/%p/g, 'pg_wal/' + f).replace(/%f/g, f)}`); cl.arch.errAt = f; }
      break;
    }
    cl.arch.n++; cl.arch.last = f; cl.arch.lastT = L.now; cl.arch.seg = seg; cl.arch.errAt = null;
  }
};
// Taille de pg_wal : max_wal_size par défaut, plus ce que retiennent les slots
PG.walBytes = (cl) => {
  const s = cl.live; if (!s) return 0; const cur = PG.lsnNow(cl, cl.lastNow || s.lsnT);
  let keep = Math.min(cur - (s.lsnBase || 0), 1073741824 * 0.93);
  for (const sl of Object.values(s.slots)) if (sl.restart != null && sl.status !== 'lost') keep = Math.max(keep, cur - sl.restart);
  if (s.ckptKeep != null) keep = Math.max(keep, s.ckptKeep);
  return Math.max(SEG * 4, Math.floor(keep / SEG) * SEG + SEG);
};

// =====================================================================================================  réplication en flux, synchronisation du monde
X.conninfo = s => { const o = {}; String(s || '').replace(/(\w+)\s*=\s*('(?:[^'\\]|\\.|'')*'|\S+)/g, (m, k, v) => { o[k] = v.startsWith("'") ? v.slice(1, -1).replace(/''/g, "'") : v; return ''; }); return o; };
X.pgpass = (L, H, file, host, port, db, user) => {
  const n = file && FS.get(L, H, file); if (!n || (n.m & 0o077)) return null;
  for (const ln of String(n.b).split('\n')) { const f = ln.split(':'); if (f.length < 5) continue; const ok = (a, b) => a === '*' || a === String(b);
    if (ok(f[0], host) && ok(f[1], port) && ok(f[2], db) && ok(f[3], user)) return { pw: f.slice(4).join(':'), mode: n.m }; }
  return null;
};
// Tentative de connexion d'un client (host H, OS user u) vers un serveur ; renvoie { cl, P, role } ou { err }
X.connect = (L, H, o) => {
  const port = +(o.port || 5432);
  let P = H, ip = null, local = !o.host || o.host.startsWith('/');
  if (!local) { P = X.byAddr(L, o.host); if (o.host === 'localhost' || o.host === '127.0.0.1') { P = H; ip = '127.0.0.1'; } else ip = H.ip; }
  const where = local ? `connection to server on socket "/var/run/postgresql/.s.PGSQL.${port}" failed` : `connection to server at "${o.host}"${/^\d/.test(o.host) ? '' : ` (${P ? P.ip : '?'})`}, port ${port} failed`;
  if (!local && !P) return { err: `could not translate host name "${o.host}" to address: Name or service not known` };
  const cl = P && Object.values(P.pg || {}).find(c => c.port === port && c.running);
  if (!cl) return { err: local ? `${where}: No such file or directory\n\tIs the server running locally and accepting connections on that socket?` : `${where}: Connection refused\n\tIs the server running on that host and accepting TCP/IP connections?` };
  if (!local && ip !== '127.0.0.1' && !PG.listening(P, cl, P.ip)) return { err: `${where}: Connection refused\n\tIs the server running on that host and accepting TCP/IP connections?` };
  const st = cl.live, user = o.user || o.osUser, db = o.repl ? null : (o.db || user);
  const ssl = !local && o.sslmode !== 'disable';
  const r = X.hbaMatch(st, cl.hba, { local, ip: ip === '127.0.0.1' ? '127.0.0.1' : H.ip, ssl, db, user, repl: !!o.repl });
  if (!r) return { err: `${where}: FATAL:  no pg_hba.conf entry for ${o.repl ? 'replication connection' : `host "${local ? '[local]' : H.ip}", user "${user}", database "${db}"`}${o.repl ? ` from host "${H.ip}", user "${user}"` : ''}, ${ssl ? 'SSL encryption' : 'no encryption'}`, cl, P };
  const R = st.roles[user];
  if (r.method === 'reject') return { err: `${where}: FATAL:  pg_hba.conf rejects ${o.repl ? 'replication connection' : 'connection'} for host "${local ? '[local]' : H.ip}", user "${user}", ${o.repl ? '' : `database "${db}", `}${ssl ? 'SSL encryption' : 'no encryption'}` };
  if (r.method === 'peer') { if (o.osUser !== user) return { err: `${where}: FATAL:  Peer authentication failed for user "${user}"` }; if (!R) return { err: `${where}: FATAL:  role "${user}" does not exist` }; }
  else if (r.method !== 'trust') {
    if (o.pw == null) return { need: true, cl, P };
    if (!R || !X.pwOk(R, o.pw)) return { err: `${where}: FATAL:  password authentication failed for user "${user}"` };
  } else if (!R) return { err: `${where}: FATAL:  role "${user}" does not exist` };
  if (!R.login) return { err: `${where}: FATAL:  role "${user}" is not permitted to log in` };
  if (o.repl && !R.repl && !R.super) return { err: `${where}: FATAL:  permission denied to start WAL sender\nDETAIL:  Only roles with the REPLICATION attribute may start a WAL sender process.` };
  if (!o.repl) {
    const D = st.dbs[db]; if (!D) return { err: `${where}: FATAL:  database "${db}" does not exist` };
    if (!D.conn) return { err: `${where}: FATAL:  database "${db}" is not currently accepting connections` };
    if (!X.hasPriv(st, user, D, 'db', 'c', cl.ver) && !(D.acl == null)) return { err: `${where}: FATAL:  permission denied for database "${db}"\nDETAIL:  User does not have CONNECT privilege.` };
  }
  return { cl, P, role: R, db, method: r.method, rule: r };
};
X.sync = L => {
  for (const H of Object.values(L.H)) for (const cl of Object.values(H.pg || {})) { cl.lastNow = L.now; if (cl.running && cl.mode === 'primary') PG.archive(L, H, cl); }
  const used = {};
  for (const H of Object.values(L.H)) for (const cl of Object.values(H.pg || {})) {
    if (!cl.running || cl.mode !== 'standby') continue;
    const ci = X.conninfo(PG.setting(cl, 'primary_conninfo')), slot = PG.setting(cl, 'primary_slot_name');
    let err = null, P = null, pcl = null;
    if (!ci.host) err = 'could not connect to the primary server: no primary_conninfo';
    else {
      let pw = ci.password; if (pw == null && ci.passfile) { const pp = X.pgpass(L, H, ci.passfile, ci.host, ci.port || 5432, 'replication', ci.user); pw = pp && pp.pw; }
      const c = X.connect(L, H, { host: ci.host, port: ci.port, user: ci.user, pw, repl: true, sslmode: ci.sslmode, osUser: 'postgres' });
      if (c.need) err = `could not connect to the primary server: connection to server at "${ci.host}", port ${ci.port || 5432} failed: fe_sendauth: no password supplied`;
      else if (c.err) err = 'could not connect to the primary server: ' + c.err;
      else { P = c.P; pcl = c.cl;
        if (pcl.live.sysid !== cl.live.sysid) err = `database system identifier differs between the primary and standby\nDETAIL:  The primary's identifier is ${pcl.live.sysid}, the standby's identifier is ${cl.live.sysid}.`;
        else if (slot && !pcl.live.slots[slot]) err = `could not start WAL streaming: ERROR:  replication slot "${slot}" does not exist`;
        else if (slot && pcl.live.slots[slot].status === 'lost') err = `could not start WAL streaming: ERROR:  can no longer get changes from replication slot "${slot}"`;
      }
    }
    if (err) { if (cl.recvErr !== err) { PG.log(L, H, cl, 'FATAL', err); cl.recvErr = err; } cl.recv = { status: 'error', err }; continue; }
    if (!cl.recv || cl.recv.status !== 'streaming') { PG.log(L, H, cl, 'LOG', `started streaming WAL from primary at ${X.lsn(Math.floor(PG.lsnNow(pcl, L.now) / SEG) * SEG)} on timeline ${pcl.live.tli}`); }
    cl.recvErr = null;
    cl.recv = { status: 'streaming', host: ci.host, P: P.name, user: ci.user, slot: slot || null, app: ci.application_name || PG.setting(cl, 'cluster_name') || 'walreceiver', pid: cl.recv && cl.recv.pid || X.pid(L), spid: cl.recv && cl.recv.spid || X.pid(L), since: cl.recv && cl.recv.since || L.now };
    cl.live.dbs = pcl.live.dbs; cl.live.roles = pcl.live.roles; cl.live.lsn = PG.lsnNow(pcl, L.now); cl.live.lsnT = L.now; cl.live.tli = pcl.live.tli; cl.live.xid = pcl.live.xid;
    if (slot) used[P.name + '|' + slot] = true;
  }
  for (const H of Object.values(L.H)) for (const cl of Object.values(H.pg || {})) {
    if (!cl.running || cl.mode !== 'primary') continue;
    const cur = PG.lsnNow(cl, L.now), max = X.pval('max_slot_wal_keep_size', PG.setting(cl, 'max_slot_wal_keep_size'), cl.ver);
    for (const [n, sl] of Object.entries(cl.live.slots)) {
      sl.active = !!used[H.name + '|' + n]; if (sl.active) sl.restart = cur;
      const behind = cur - sl.restart, lim = max.kb > 0 ? max.kb * 1024 : Infinity;
      sl.status = sl.status === 'lost' ? 'lost' : behind > lim ? 'lost' : behind > 1073741824 ? 'extended' : 'reserved';
      if (sl.status === 'lost' && !sl.lostLogged) { PG.log(L, H, cl, 'LOG', `invalidating obsolete replication slot "${n}"`); PG.log(L, H, cl, 'DETAIL', `The slot's restart_lsn ${X.lsn(sl.restart)} exceeds the limit by ${behind - lim} bytes.`); sl.lostLogged = true; }
    }
  }
};
X.standbys = (L, H) => { const out = []; for (const S of Object.values(L.H)) for (const cl of Object.values(S.pg || {})) if (cl.running && cl.recv && cl.recv.status === 'streaming' && cl.recv.P === H.name) out.push({ H: S, cl }); return out; };

// =====================================================================================================  pg_basebackup et pg_verifybackup
PG.basebackup = (L, H, u, o) => {
  const out = [], E = m => ({ out: out.concat(m).join('\n'), code: 1 });
  const D = o.D; if (!D) return E(['pg_basebackup: error: no target directory specified', 'pg_basebackup: hint: Try "pg_basebackup --help" for more information.']);
  const dn = FS.get(L, H, D);
  if (dn && FS.kids(L, H, D).length) return E([`pg_basebackup: error: directory "${D}" exists but is not empty`]);
  const parent = D.replace(/\/[^/]+$/, '') || '/', pn = FS.get(L, H, parent);
  if (!dn && (!pn || !X.can(H, u, pn, 2))) return E([`pg_basebackup: error: could not create directory "${D}": ${pn ? 'Permission denied' : 'No such file or directory'}`]);
  if (dn && !X.can(H, u, dn, 2)) return E([`pg_basebackup: error: could not access directory "${D}": Permission denied`]);
  let pw = o.pw;
  if (pw == null && o.host) { const pp = X.pgpass(L, H, (H.users[u] || {}).home + '/.pgpass', o.host, o.port || 5432, 'replication', o.user || u); pw = pp && pp.pw; }
  const c = X.connect(L, H, { host: o.host, port: o.port, user: o.user || u, osUser: u, pw, repl: true });
  if (c.need) return { ask: 'Password: ', secret: true, cont: 'pw' };
  if (c.err) return E(['pg_basebackup: error: ' + c.err]);
  const P = c.P, cl = c.cl, st = cl.live;
  if (o.S && !o.C && !st.slots[o.S]) return E([`pg_basebackup: error: could not send replication command "START_REPLICATION": ERROR:  replication slot "${o.S}" does not exist`, `pg_basebackup: error: child process exited with exit code 1`, `pg_basebackup: removing data directory "${D}"`]);
  if (o.C && st.slots[o.S]) return E([`pg_basebackup: error: could not send replication command "CREATE_REPLICATION_SLOT "${o.S}" PHYSICAL ( RESERVE_WAL)": ERROR:  replication slot "${o.S}" already exists`]);
  if (o.C) st.slots[o.S] = { type: 'physical', restart: PG.lsnNow(cl, L.now), active: false, status: 'reserved', created: L.now };
  const mb = Object.values(st.dbs).reduce((a, d) => a + d.mb, 0) + 41, kb = Math.round(mb * 1024 * 1.0007);
  const start = PG.lsnNow(cl, L.now), startT = L.now;
  if (o.v) { out.push(`pg_basebackup: initiating base backup, waiting for checkpoint to complete`); }
  else if (o.P && !o.fast) out.push(`waiting for checkpoint`);
  X.tick(L, o.fast ? 2 : 75); X.tick(L, mb / 160);
  const endT = L.now, end = PG.lsnNow(cl, L.now) + 0x100;
  if (o.v) { out.push('pg_basebackup: checkpoint completed', `pg_basebackup: write-ahead log start point: ${X.lsn(start)} on timeline ${st.tli}`); if (o.X === 'stream') out.push('pg_basebackup: starting background WAL receiver', o.S ? `pg_basebackup: using replication slot "${o.S}"` : `pg_basebackup: created temporary replication slot "pg_basebackup_${X.pid(L)}"`); }
  if (o.P) out.push(`${kb}/${kb} kB (100%), 1/1 tablespace`);
  if (o.v) { out.push(`pg_basebackup: write-ahead log end point: ${X.lsn(end)}`); if (o.X === 'stream') out.push('pg_basebackup: waiting for background process to finish streaming ...'); out.push('pg_basebackup: syncing data to disk ...', 'pg_basebackup: renaming backup_manifest.tmp to backup_manifest', 'pg_basebackup: base backup completed'); }
  const copy = clone(st); copy.slots = {}; copy.lsn = end; copy.lsnT = endT;
  const bk = { start, startT, end, endT, sysid: st.sysid, tli: st.tli, label: o.l || 'pg_basebackup base backup', from: P.name, wal: o.X !== 'none' };
  const lbl = `START WAL LOCATION: ${X.lsn(start)} (file ${X.walName(st.tli, start)})\nCHECKPOINT LOCATION: ${X.lsn(start + 0x58)}\nBACKUP METHOD: streamed\nBACKUP FROM: primary\nSTART TIME: ${F.pglog(startT).replace(/\.\d+ /, ' ')}\nLABEL: ${bk.label}\nSTART TIMELINE: ${st.tli}\n`;
  const autoN = FS.get(L, P, cl.data + '/postgresql.auto.conf');
  let auto = autoN ? autoN.b : PG.AUTO;
  if (o.R) { const ci = `user=${o.user || u} passfile=''${(H.users[u] || {}).home}/.pgpass'' channel_binding=prefer host=${o.host || '/var/run/postgresql'} port=${o.port || 5432} sslmode=prefer sslnegotiation=postgres sslcompression=0 sslcertmode=allow sslsni=1 ssl_min_protocol_version=TLSv1.2 gssencmode=prefer krbsrvname=postgres gssdelegation=0 target_session_attrs=any load_balance_hosts=disable`; auto += `primary_conninfo = '${ci}'\n` + (o.S ? `primary_slot_name = '${o.S}'\n` : ''); }
  if (o.Ft) {
    FS.mkdirp(L, H, D, u, u, 0o700); FS.get(L, H, D).o = u; FS.get(L, H, D).g = u;
    const z = o.z ? '.gz' : '';
    FS.file(L, H, D + '/base.tar' + z, '', u, u, 0o600, { sz: Math.round(kb * 1024 * (o.z ? 0.31 : 1)), meta: { tar: { live: copy, bk, lbl, auto, R: !!o.R } } });
    if (o.X === 'stream') FS.file(L, H, D + '/pg_wal.tar' + z, '', u, u, 0o600, { sz: o.z ? 1102393 : SEG });
  } else {
    PG.writeData(L, H, D, copy, { auto });
    for (const k of FS.tree(L, H, D)) { const n = FS.get(L, H, k); n.o = u; n.g = u; }
    FS.file(L, H, D + '/backup_label', lbl, u, u, 0o600, { meta: { bk } });
    if (o.R) FS.file(L, H, D + '/standby.signal', '', u, u, 0o600);
    if (o.X !== 'none') FS.file(L, H, D + '/pg_wal/' + X.walName(st.tli, start), '', u, u, 0o600, { sz: SEG });
  }
  FS.file(L, H, D + '/backup_manifest', `{ "PostgreSQL-Backup-Manifest-Version": 2,\n"System-Identifier": ${st.sysid},\n"Files": [ ... ${1200 + Object.keys(st.dbs).length * 310} entrées ... ],\n"WAL-Ranges": [\n{ "Timeline": ${st.tli}, "Start-LSN": "${X.lsn(start)}", "End-LSN": "${X.lsn(end)}" }\n],\n"Manifest-Checksum": "${X.scram(st.sysid, String(start)).slice(30, 94).toLowerCase().replace(/[^0-9a-f]/g, 'a')}"}\n`, u, u, 0o600, { meta: { manifest: bk } });
  X.ev(L, 'basebackup', { host: H.name, from: P.name, D, fmt: o.Ft ? 't' : 'p', R: !!o.R, S: o.S || null });
  X.sync(L);
  return { out: out.join('\n'), code: 0 };
};
PG.verify = (L, H, u, D) => {
  const dn = FS.get(L, H, D);
  if (!dn) return { out: `pg_verifybackup: error: could not open directory "${D}": No such file or directory`, code: 1 };
  const m = FS.get(L, H, D + '/backup_manifest');
  if (!m) return { out: `pg_verifybackup: error: could not open file "${D}/backup_manifest": No such file or directory`, code: 1 };
  if (!X.can(H, u, m, 4)) return { out: `pg_verifybackup: error: could not open file "${D}/backup_manifest": Permission denied`, code: 1 };
  if (FS.get(L, H, D + '/base.tar') || FS.get(L, H, D + '/base.tar.gz')) { if (!H.pkgs['postgresql-client-18']) { const z = FS.get(L, H, D + '/base.tar.gz') ? '.gz' : ''; return { out: `pg_verifybackup: error: "base.tar${z}" is present on disk but not in the manifest\npg_verifybackup: error: "pg_wal.tar${z}" is present on disk but not in the manifest\npg_verifybackup: error: "PG_VERSION" is present in the manifest but not on disk\npg_verifybackup: error: "global/pg_control" is present in the manifest but not on disk`, code: 1 }; } X.ev(L, 'verifybackup', { host: H.name, D, ok: true }); return { out: 'backup successfully verified', code: 0 }; }
  const bk = m.meta && m.meta.manifest;
  if (bk && !bk.wal && !FS.kids(L, H, D + '/pg_wal').some(f => /^[0-9A-F]{24}$/.test(f))) return { out: `pg_waldump: error: could not find file "${X.walName(bk.tli, bk.start)}": No such file or directory\npg_verifybackup: error: WAL parsing failed for timeline ${bk.tli}`, code: 1 };
  if (!PG.dataLive(L, H, D) && !FS.get(L, H, D + '/base.tar.gz') && !FS.get(L, H, D + '/base.tar')) return { out: `pg_verifybackup: error: "PG_VERSION" is present in the manifest but not on disk`, code: 1 };
  X.ev(L, 'verifybackup', { host: H.name, D, ok: true });
  return { out: 'backup successfully verified', code: 0 };
};

// =====================================================================================================  SQL Server : instances, bases, journaux, sauvegardes, groupe de disponibilité
const MS = X.ms = {};
MS.VER = '16.0.4185.3';
MS.version = H => `Microsoft SQL Server 2022 (RTM-CU18) (KB5050771) - ${MS.VER} (X64) \n\tJan 28 2025 13:54:34 \n\tCopyright (C) 2022 Microsoft Corporation\n\tStandard Edition (64-bit) on Windows Server 2025 Standard 10.0 <X64> (Build 26100: ) (Hypervisor)\n`;
MS.CFG = () => ({
  'show advanced options': { id: 518, v: 0, min: 0, max: 1, adv: 0, dyn: 1, d: 'show advanced options' },
  'max server memory (MB)': { id: 1544, v: 2147483647, min: 128, max: 2147483647, adv: 1, dyn: 1, d: 'Maximum size of server memory (MB)' },
  'min server memory (MB)': { id: 1543, v: 0, min: 0, max: 2147483647, adv: 1, dyn: 1, d: 'Minimum size of server memory (MB)' },
  'max degree of parallelism': { id: 1539, v: 0, min: 0, max: 32767, adv: 1, dyn: 1, d: 'maximum degree of parallelism' },
  'cost threshold for parallelism': { id: 1538, v: 5, min: 0, max: 32767, adv: 1, dyn: 1, d: 'cost threshold for parallelism' },
  'backup compression default': { id: 1579, v: 0, min: 0, max: 1, adv: 0, dyn: 1, d: 'Enable compression of backups by default' },
  'backup checksum default': { id: 1548, v: 0, min: 0, max: 1, adv: 0, dyn: 1, d: 'Enable checksum of backups by default' },
  'remote admin connections': { id: 1576, v: 0, min: 0, max: 1, adv: 0, dyn: 1, d: 'Dedicated Admin Connections are allowed from remote clients' },
  'optimize for ad hoc workloads': { id: 1581, v: 0, min: 0, max: 1, adv: 1, dyn: 1, d: 'When this option is set, plan cache size is further reduced for single-use adhoc OLTP workload.' },
  'xp_cmdshell': { id: 16390, v: 0, min: 0, max: 1, adv: 1, dyn: 1, d: 'Enable or disable command shell' },
});
MS.SRVROLES = ['sysadmin', 'securityadmin', 'serveradmin', 'setupadmin', 'processadmin', 'diskadmin', 'dbcreator', 'bulkadmin'];
MS.DBROLES = ['db_owner', 'db_accessadmin', 'db_securityadmin', 'db_ddladmin', 'db_backupoperator', 'db_datareader', 'db_datawriter', 'db_denydatareader', 'db_denydatawriter'];
MS.inst = (L, H, o = {}) => {
  const I = H.sql = { name: H.name, cfg: MS.CFG(), logins: {}, dbs: {}, nid: 260, sessions: [], errlog: [], agentOk: true };
  const lg = (n, t, roles = [], x = {}) => { I.logins[n] = Object.assign({ name: n, id: I.nid++, type: t, disabled: false, roles, defdb: 'master', create: T(2025, 3, 11, 14, 2) }, x); };
  lg('sa', 'S', ['sysadmin'], { id: 1, create: T(2003, 4, 8, 9, 10) });
  lg('##MS_PolicyEventProcessingLogin##', 'S', [], { disabled: true }); lg('##MS_PolicyTsqlExecutionLogin##', 'S', [], { disabled: true });
  lg('NT SERVICE\\MSSQLSERVER', 'U', ['sysadmin']); lg('NT SERVICE\\SQLSERVERAGENT', 'U', ['sysadmin']); lg('NT AUTHORITY\\SYSTEM', 'U', []);
  lg('AURORA\\GG-SQL-Admins', 'G', ['sysadmin']); lg('AURORA\\adm-ql01', 'U', ['sysadmin']);
  for (const [n, id] of [['master', 1], ['tempdb', 2], ['model', 3], ['msdb', 4]]) I.dbs[n] = MS.newDb(L, n, id, n === 'model' || n === 'msdb' ? (n === 'model' ? 'FULL' : 'SIMPLE') : 'SIMPLE', n === 'tempdb' ? 'T:\\TempDB' : 'D:\\SQLData', 8, 'sa');
  I.dbs.tempdb.files[0].phys = 'T:\\TempDB\\tempdb.mdf'; I.dbs.tempdb.files[1].phys = 'T:\\TempDB\\templog.ldf';
  H.svc = { MSSQLSERVER: { status: 'Running', start: 'Automatic', disp: 'SQL Server (MSSQLSERVER)', acct: 'AURORA\\gmsa-sql$' }, SQLSERVERAGENT: { status: 'Running', start: 'Automatic', disp: 'SQL Server Agent (MSSQLSERVER)', acct: 'AURORA\\gmsa-sqlagt$' }, SQLBrowser: { status: 'Stopped', start: 'Disabled', disp: 'SQL Server Browser', acct: 'NT AUTHORITY\\LOCALSERVICE' }, 'SQLTELEMETRY': { status: 'Running', start: 'Automatic', disp: 'SQL Server CEIP service (MSSQLSERVER)', acct: 'NT Service\\SQLTELEMETRY' } };
  return I;
};
MS.newDb = (L, name, id, recov, dir, mb, owner) => ({
  name, id, state: 'ONLINE', recov, compat: 160, owner: owner || 'sa', create: T(2025, 3, 11, 15, id), ro: false,
  files: [{ id: 1, name: name === 'tempdb' ? 'tempdev' : name === 'master' ? 'master' : name === 'model' ? 'modeldev' : name === 'msdb' ? 'MSDBData' : name, phys: `${dir}\\${name === 'msdb' ? 'MSDBData' : name}.mdf`, type: 'ROWS', mb }, { id: 2, name: name === 'tempdb' ? 'templog' : name === 'master' ? 'mastlog' : name === 'model' ? 'modellog' : name === 'msdb' ? 'MSDBLog' : name + '_log', phys: `${name === 'tempdb' ? dir : 'L:\\SQLLogs'}\\${name === 'msdb' ? 'MSDBLog' : name + '_log'}.ldf`, type: 'LOG', mb: Math.max(8, Math.round(mb / 4)) }],
  users: { dbo: { id: 1, type: 'S', login: 'sa', roles: ['db_owner'] }, guest: { id: 2, type: 'S', login: null, roles: [] }, INFORMATION_SCHEMA: { id: 3, type: 'S', login: null, roles: [] }, sys: { id: 4, type: 'S', login: null, roles: [] } },
  t0: L.now, rate: 40, logPct: 3.1, sinceLog: 0, chain: recov !== 'SIMPLE', lastGood: T(2026, 12, 13, 3, 12), tables: {}, hadr: null, perms: [],
});
MS.lsnAt = (db, t) => Math.floor((t - T(2026, 11, 1)) / 1000 * db.rate) + db.id * 1e9;
MS.pages = db => Math.round(db.files[0].mb * 128 * 0.82);
// Catalogue de sauvegardes (msdb.dbo.backupset + fichiers sur le partage)
MS.addBackup = (L, H, db, type, t, path, o = {}) => {
  const E = L.erp, prev = E.backups.filter(b => b.db === db.name && b.srv === H.name);
  const lastFull = [...prev].reverse().find(b => b.type === 'D' && !b.copy);
  const lastLog = [...prev].reverse().find(b => b.type === 'L');
  const dur = type === 'L' ? 2000 + (o.mb || 40) * 20 : MS.pages(db) / 9;
  const b = { id: (E.nbk = (E.nbk || 9000) + 1), srv: H.name, db: db.name, type, start: t, end: t + dur, path, copy: !!o.copy, checksum: !!o.checksum, compressed: !!o.compressed, recov: db.recov, user: o.user || 'AURORA\\gmsa-sqlagt$', file: 1 };
  b.ckpt = MS.lsnAt(db, t); b.first = type === 'L' ? (lastLog ? lastLog.last : b.ckpt) : b.ckpt - 400; b.last = MS.lsnAt(db, b.end) + 7;
  b.t0 = type === 'L' ? (lastLog ? lastLog.t1 : (lastFull ? lastFull.start : t)) : t; b.t1 = b.end;
  b.dbbk = type === 'D' ? (lastFull ? lastFull.ckpt : 0) : lastFull ? lastFull.ckpt : 0; b.base = type === 'D' ? b.id : lastFull ? lastFull.id : null;
  b.mb = type === 'L' ? (o.mb || 38) : type === 'I' ? Math.round(db.files[0].mb * 0.07) : db.files[0].mb * 0.82; b.cmb = b.compressed ? Math.round(b.mb * 0.27) : b.mb;
  const same = E.backups.filter(x => x.path.toLowerCase() === path.toLowerCase());
  if (same.length && !o.init) b.file = same.length + 1; else if (o.init) E.backups = E.backups.filter(x => x.path.toLowerCase() !== path.toLowerCase());
  E.backups.push(b);
  MS.wput(L, H, path, { t: 'f', sz: Math.round(E.backups.filter(x => x.path.toLowerCase() === path.toLowerCase()).reduce((a, x) => a + x.cmb, 0) * 1048576), mt: b.end });
  if (type === 'L') { db.sinceLog = 0; db.logPct = 2.6 + (db.name.length % 5) / 10; }
  return b;
};
// Système de fichiers Windows (lecteurs locaux par serveur + partage \\SRV-BACKUP01\SQL$ commun)
MS.wkey = (H, p) => { p = String(p).replace(/\//g, '\\').replace(/\\+$/, ''); return p.startsWith('\\\\') ? p.toUpperCase() : (H.name + '|' + p).toUpperCase(); };
MS.wput = (L, H, p, n) => { const k = MS.wkey(H, p); L.wfs[k] = Object.assign({ name: String(p).replace(/\\+$/, '').split('\\').pop(), path: String(p).replace(/\\+$/, '') }, n); const par = String(p).replace(/\\[^\\]+\\?$/, ''); if (par && par !== p && !L.wfs[MS.wkey(H, par)] && /\\/.test(par.replace(/^\\\\/, ''))) MS.wput(L, H, par, { t: 'd', mt: n.mt || L.now }); return L.wfs[k]; };
MS.wget = (L, H, p) => L.wfs[MS.wkey(H, p)] || (/^[A-Za-z]:\\?$/.test(String(p)) ? { t: 'd', name: p, path: p } : null);
MS.wkids = (L, H, p) => { const k = MS.wkey(H, p) + '\\'; return Object.entries(L.wfs).filter(([kk]) => kk.startsWith(k) && !kk.slice(k.length).includes('\\')).map(([, n]) => n).sort((a, b) => (a.t === b.t ? a.name.localeCompare(b.name) : a.t === 'd' ? -1 : 1)); };
// Données d'articles de l'ERP à l'instant t (événements rejoués depuis l'état de référence)
MS.ARTICLES = [
  [1001, 'MAI-DOM-26', 'Maillot domicile 2026-27 adulte', 'Maillots', 74.92, 412], [1002, 'MAI-EXT-26', 'Maillot extérieur 2026-27 adulte', 'Maillots', 74.92, 268],
  [1003, 'MAI-DOM-26E', 'Maillot domicile 2026-27 enfant', 'Maillots', 58.25, 305], [1004, 'MAI-GAR-26', 'Maillot gardien 2026-27', 'Maillots', 74.92, 64],
  [1005, 'MAI-FIN-26', 'Maillot édition finale de coupe', 'Maillots', 83.25, 950], [1006, 'ACC-ECH-01', 'Écharpe tricolore', 'Accessoires', 16.58, 820],
  [1007, 'ACC-BAL-05', 'Ballon officiel taille 5', 'Accessoires', 24.92, 190], [1008, 'ACC-CAS-01', 'Casquette brodée', 'Accessoires', 20.75, 233],
  [1009, 'TEX-SWE-01', 'Sweat à capuche', 'Textile', 49.92, 141], [1010, 'TEX-SHO-26', 'Short domicile 2026-27', 'Textile', 33.25, 176],
  [1011, 'ACC-GOU-01', 'Gourde inox', 'Accessoires', 12.42, 388], [1012, 'ACC-POS-26', 'Poster de l\'équipe 2026-27', 'Accessoires', 8.25, 640],
  [1013, 'TEX-CHA-26', 'Chaussettes domicile', 'Textile', 12.42, 455], [1014, 'BIL-PRO-FI', 'Programme de la finale', 'Accessoires', 4.17, 2000],
].map(([ArticleId, Reference, Libelle, Categorie, PrixHT, Stock]) => ({ ArticleId, Reference, Libelle, Categorie, PrixHT, Stock }));
MS.articlesAt = (L, t) => { const rows = clone(MS.ARTICLES); for (const e of (L.erp.hist || [])) { if (e.t > t) break; if (e.op === 'zero') rows.forEach(r => { if (r.Categorie === e.cat) r.PrixHT = 0; }); if (e.op === 'set') rows.forEach(r => { if (r.ArticleId === e.id) r.PrixHT = e.v; }); } return rows; };
MS.logWait = (L, H, db) => {
  if (db.recov === 'SIMPLE') return db.logPct > 70 ? 'ACTIVE_TRANSACTION' : 'NOTHING';
  if (db.hadr && L.ag && Object.values(L.ag.dbs[db.name] || {}).some(r => r.suspended)) return 'AVAILABILITY_REPLICA';
  if (!db.chain) return 'NOTHING';
  return db.logPct > 25 ? 'LOG_BACKUP' : 'NOTHING';
};

MS.AD = { 'aurora\\svc-erp': { n: 'AURORA\\svc-erp', t: 'U' }, 'aurora\\gg-erp-lecture': { n: 'AURORA\\GG-ERP-Lecture', t: 'G' }, 'aurora\\gg-sql-admins': { n: 'AURORA\\GG-SQL-Admins', t: 'G' }, 'aurora\\adm-ql01': { n: 'AURORA\\adm-ql01', t: 'U' }, 'aurora\\gmsa-sql$': { n: 'AURORA\\gmsa-sql$', t: 'U' }, 'aurora\\gg-compta': { n: 'AURORA\\GG-Compta', t: 'G' } };
MS.agReadOnly = (L, H, d) => !!(d.hadr && L.ag && L.ag.reps[H.name] && L.ag.reps[H.name].role !== 'PRIMARY');
MS.errlog = (L, H, msg) => { const I = H.sql; I.errlog.push({ t: L.now, src: 'spid' + (I.me || 57), msg }); if (I.errlog.length > 200) I.errlog.shift(); };
MS.sync = L => { for (const H of Object.values(L.H)) { const I = H.sql; if (!I) continue; for (const d of Object.values(I.dbs)) { if (d.hadr && L.ag && !Object.values(L.ag.dbs[d.name] || {}).some(r => r.suspended) && L.ag.reps[H.name].role !== 'PRIMARY') d.logPct = Math.min(d.logPct, 12); } } };

// Tables métier de la billetterie (colonnes : nom[:type] ; types : n nombre, ts horodatage, t texte)
X.BIZ = {
  'vente.billet': { cols: 'billet_id:n commande_id:n match_id:n tribune rang:n place:n tarif prix:n statut vendu_le:ts', idx: ['billet_pkey', 'billet_match_id_idx', 'billet_commande_id_idx'] },
  'vente.commande': { cols: 'commande_id:n client_id:n montant:n canal statut cree_le:ts', idx: ['commande_pkey', 'commande_client_id_idx'] },
  'vente.client': { cols: 'client_id:n nom prenom email telephone cree_le:ts', idx: ['client_pkey', 'client_email_key'] },
  'vente.paiement': { cols: 'paiement_id:n commande_id:n montant:n moyen reference_psp statut paye_le:ts', idx: ['paiement_pkey'] },
  'vente.match': { cols: 'match_id:n adversaire competition coup_envoi:ts statut', idx: ['match_pkey'] },
  'vente.acces': { cols: 'acces_id:n billet_id:n porte lecteur passe_le:ts', idx: ['acces_pkey', 'acces_billet_id_idx'] },
  'ref.tarif': { cols: 'code libelle prix:n', idx: ['tarif_pkey'] },
  'ref.tribune': { cols: 'code libelle capacite:n', idx: ['tribune_pkey'] },
};
X.MATCHES = [[102, 'FC Lyon-Est', 'Championnat', T(2026, 10, 17, 20, 45), 'termine'], [104, 'Stade Brestois Amateur', 'Championnat', T(2026, 10, 31, 18, 0), 'termine'], [106, 'AS Vendée', 'Coupe', T(2026, 11, 14, 20, 45), 'termine'], [108, 'Olympique Rhodanien', 'Championnat', T(2026, 11, 28, 20, 45), 'termine'], [110, 'Racing Atlantique', 'Championnat', T(2026, 12, 5, 18, 0), 'termine'], [112, 'FC Nantais', 'Championnat', T(2026, 12, 12, 20, 45), 'ouvert'], [114, 'Union Sportive Lilloise', 'Finale de coupe', T(2026, 12, 19, 18, 0), 'ouvert'], [116, 'Girondins Cadets', 'Championnat', T(2027, 1, 9, 20, 45), 'ouvert']];
const TRIB = ['Nord', 'Sud', 'Est', 'Ouest'], TAR = [['PLEIN', 'Plein tarif', 32], ['REDUIT', 'Tarif réduit', 22], ['ABONNE', 'Abonné', 0], ['JEUNE', 'Moins de 18 ans', 12]];
X.billetGen = (r, i) => { const m = r.match_id, t = TAR[(i * 3 + m) % 4]; return { billet_id: 4000000 + m * 40000 + (r.__w - i), commande_id: 1800000 + m * 15000 + Math.floor((r.__w - i) / 2.3), tribune: TRIB[(i * 7 + m) % 4], rang: 1 + (i * 5) % 38, place: 1 + (i * 11) % 60, tarif: t[0], prix: { $: 'num', v: t[2], sc: 2 }, statut: 'valide', vendu_le: { $: 'ts', v: (r.vendu_le ? r.vendu_le.v : T(2026, 12, 1)) - i * 97000 } }; };
X.csvLine = (m, i, n) => { const g = X.billetGen({ match_id: m, __w: n, vendu_le: { $: 'ts', v: T(2026, 12, 10, 14, 31, 52) } }, i); return [g.billet_id, g.commande_id, m, g.tribune, g.rang, g.place, g.tarif, g.prix.v.toFixed(2), g.statut, F.pg(g.vendu_le.v)].join(','); };

// =====================================================================================================  le parc d'Aurora : serveurs, bases et état initial de chaque mission
X.linux = (L, name, ip, o = {}) => {
  const H = L.H[name] = { kind: 'linux', name, ip, os: 'Debian GNU/Linux 13 (trixie)', mem: o.mem || 16, cpu: o.cpu || 4, users: { root: { uid: 0, gid: 0, home: '/root', groups: ['root'] }, quentin: { uid: 1000, gid: 1000, home: '/home/quentin', groups: ['quentin', 'sudo', 'adm'] } }, fs: {}, pkgs: { 'postgresql-common': '287.pgdg13+1', rsync: '3.4.1+ds1-5', 'nfs-common': '1:2.8.3-1' }, svc: { ssh: { active: 'active', enabled: true, since: L.now - 864e5 * 9 }, cron: { active: 'active', enabled: true, since: L.now - 864e5 * 9 } }, pg: {}, nfs: true, disk: o.disk || { root: 40, data: 200, base: 6.2 }, pgdg: o.pgdg !== false };
  for (const d of ['/', '/bin', '/boot', '/etc', '/etc/apt', '/etc/apt/sources.list.d', '/home', '/mnt', '/opt', '/root', '/srv', '/usr', '/usr/bin', '/usr/lib', '/usr/share', '/var', '/var/backups', '/var/lib', '/var/log', '/var/run', '/run']) FS.dir(L, H, d);
  FS.get(L, H, '/root').m = 0o700; FS.dir(L, H, '/tmp', 'root', 'root', 0o1777); FS.get(L, H, '/tmp').m = 0o1777;
  FS.dir(L, H, '/home/quentin', 'quentin', 'quentin', 0o750);
  FS.file(L, H, '/home/quentin/.bashrc', '# ~/.bashrc\nalias ll=\'ls -l\'\n', 'quentin', 'quentin');
  FS.file(L, H, '/etc/hostname', name + '\n'); FS.file(L, H, '/etc/os-release', 'PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nVERSION_ID="13"\nVERSION="13 (trixie)"\nVERSION_CODENAME=trixie\nID=debian\n');
  FS.file(L, H, '/etc/fstab', `# /etc/fstab: static file system information.\nUUID=3e1c9a20-6b1d-4f0e-9c55-0b7d2f6c1a01 /                   ext4  errors=remount-ro 0 1\nUUID=8b42f7d1-1f61-4c3a-b2a9-2c1e40f2e9c7 /var/lib/postgresql xfs   defaults,noatime  0 2\nrepo01.aurora-sport.fr:/srv/pgsauve      /mnt/pgsauve        nfs4  _netdev,hard,timeo=600 0 0\n`);
  if (H.pgdg) FS.file(L, H, '/etc/apt/sources.list.d/pgdg.sources', 'Types: deb\nURIs: https://apt.postgresql.org/pub/repos/apt\nSuites: trixie-pgdg\nComponents: main\nSigned-By: /usr/share/postgresql-common/pgdg/apt.postgresql.org.gpg\n');
  FS.dir(L, H, '/var/lib/postgresql', 'root', 'root', 0o755);
  return H;
};
X.windows = (L, name, ip) => { const H = L.H[name] = { kind: 'win', name, ip, os: 'Windows Server 2025 Standard', users: {}, svc: {}, pg: {} }; MS.inst(L, H); for (const p of ['C:\\Users\\adm-ql01', 'C:\\Users\\adm-ql01\\Documents', 'D:\\SQLData', 'D:\\Restore', 'L:\\SQLLogs', 'T:\\TempDB', 'C:\\Program Files\\Microsoft SQL Server']) MS.wput(L, H, p, { t: 'd', mt: T(2025, 3, 11, 14, 0) }); return H; };
const NFSD = L => { const H0 = { name: 'nfs', nfs: true }; return H0; };
X.repo = (L, o = {}) => {
  const H0 = NFSD(L), put = (p, ow, m) => { L.nfs[p] = { t: 'd', o: ow, g: ow, m, mt: L.now - 864e5 * 30 }; };
  put('/mnt/pgsauve', 'root', 0o755); put('/mnt/pgsauve/logique', 'postgres', 0o750); put('/mnt/pgsauve/base', 'postgres', 0o750);
  put('/mnt/pgsauve/wal', o.walOwner || 'root', o.walMode || 0o755);
  FS.file(L, H0, '/mnt/pgsauve/LISEZMOI.txt', 'Dépôt de sauvegardes PostgreSQL (repo01, volume XFS immuable côté coffre).\nlogique/ : pg_dump et pg_dumpall\nbase/    : sauvegardes de base (pg_basebackup)\nwal/     : archives des journaux (archive_command)\nRétention gérée par repo01 : 35 jours.\n', 'root', 'root', 0o644);
};
// Base billetterie : schémas, tables, droits selon l'étape du récit
X.bilDb = (L, stage) => {
  const own = stage >= 2 ? 'bil_owner' : 'bil_app';
  const db = PG.newDb('billetterie', own, 1843); db.frozen = 182000000;
  db.schemas.vente = { owner: own, acl: null }; db.schemas.ref = { owner: own, acl: null };
  const R = (k, o) => { db.rels[k] = Object.assign({ kind: 'r', owner: own, acl: null, dead: 0, ana: T(2026, 12, 6, 3, 2), aana: L.now - 3600e3 * 5, avac: L.now - 3600e3 * 7 }, o); };
  R('vente.billet', { groups: { 102: 30112, 104: 28877, 106: 31950, 108: 31420, 110: 29874, 112: 18366, 114: 8420, 116: 2210 }, mb: 41, dead: 31200, lastSale: { 112: T(2026, 12, 10, 14, 31, 52), 114: T(2026, 12, 10, 15, 1, 12) } });
  R('vente.commande', { n: 84116, mb: 12.5 }); R('vente.client', { n: 61207, mb: 9.8 }); R('vente.paiement', { n: 86931, mb: 14.1 }); R('vente.acces', { n: 1512833, mb: 1690, dead: 4200 });
  R('vente.match', { rows: X.MATCHES.map(([match_id, adversaire, competition, t, statut]) => ({ match_id, adversaire, competition, coup_envoi: { $: 'ts', v: t }, statut })), mb: 0.01 });
  R('ref.tarif', { rows: TAR.map(([code, libelle, prix]) => ({ code, libelle, prix: { $: 'num', v: prix, sc: 2 } })), mb: 0.01 }); R('ref.tribune', { rows: TRIB.map((t, i) => ({ code: t[0], libelle: 'Tribune ' + t, capacite: [9800, 9800, 7650, 7650][i] })), mb: 0.01 });
  db.seqs = {}; for (const t of ['billet', 'commande', 'client', 'paiement', 'acces']) db.seqs[`vente.${t}_${t}_id_seq`] = { kind: 'S', owner: own, acl: null };
  if (stage >= 2) {
    db.schemas.vente.acl = { bil_owner: 'UC', bil_ecriture: 'U', bil_lecture: 'U' }; db.schemas.ref.acl = { bil_owner: 'UC', bil_ecriture: 'U', bil_lecture: 'U' };
    for (const [k, r] of Object.entries(db.rels)) r.acl = { bil_owner: X.allPriv('r', 17), bil_ecriture: k.startsWith('vente.') ? 'arwd' : 'r', bil_lecture: 'r' };
    for (const s of Object.values(db.seqs)) s.acl = { bil_owner: 'rwU', bil_ecriture: 'U' };
    db.dacl = [{ owner: 'bil_owner', schema: 'vente', type: 'r', grantee: 'bil_ecriture', privs: 'arwd' }, { owner: 'bil_owner', schema: 'vente', type: 'r', grantee: 'bil_lecture', privs: 'r' }, { owner: 'bil_owner', schema: 'vente', type: 'S', grantee: 'bil_ecriture', privs: 'U' }, { owner: 'bil_owner', schema: 'ref', type: 'r', grantee: 'bil_lecture', privs: 'r' }, { owner: 'bil_owner', schema: 'ref', type: 'r', grantee: 'bil_ecriture', privs: 'r' }];
  }
  return db;
};
X.bilRoles = (st, stage) => {
  const r = (n, o, pw) => { st.roles[n] = X.mkRole(n, o); if (pw) X.setPw(st.roles[n], pw); };
  r('bil_app', stage >= 2 ? { login: true, conn: 60 } : { login: true, super: true, createdb: true, createrole: true }, 'Bil-App-2026!');
  r('sofiane', { login: true, createdb: true }, 'Sofiane#Aurora26');
  if (stage >= 2) { r('bil_owner', {}); r('bil_ecriture', {}); r('bil_lecture', {}); r('bil_report', { login: true, conn: 5 }, 'Rapport-Billet-26'); st.roles.bil_app.in = ['bil_ecriture']; st.roles.bil_report.in = ['bil_lecture']; st.roles.sofiane.in = ['bil_owner']; }
  if (stage >= 7) { r('replicator', { login: true, repl: true }, 'Repl1c-Ondalis-26'); }
};
const HBA_BIL = '\n# Aurora : frontaux de la billetterie (web01, web02)\nhostssl billetterie     bil_app         10.20.20.0/24           scram-sha-256\n# Aurora : VLAN d\'administration\nhostssl all             all             10.20.0.0/24            scram-sha-256\n';
X.bil01 = (L, stage, o = {}) => {
  const H = X.linux(L, 'sql-bil01', '10.20.10.21', { mem: 32, cpu: 8, disk: { root: 40, data: o.dataDisk || 200, base: 6.8 } });
  const cl = PG.install(L, H, 17, { listen: '*', sb: '8GB', maxwal: '4GB', maxconn: 200, sysid: '7441930214387119876', checksums: true, rate: 7000, xid: 9131000, logStatement: 'mod', hba: HBA_BIL + (o.hba || '') });
  const st = PG.dataLive(L, H, cl.data); st.init = T(2025, 6, 14, 10, 12); st.lsn = o.lsn || 0x2A31000000 + 37 * 60 * 7000; st.lsnT = L.now; st.lsnBase = 0;
  X.bilRoles(st, stage); st.dbs.billetterie = X.bilDb(L, stage);
  if (o.conf) FS.file(L, H, cl.conf + '/conf.d/' + o.conf[0], o.conf[1], 'postgres', 'postgres', 0o644);
  if (o.auto) FS.file(L, H, cl.data + '/postgresql.auto.conf', PG.AUTO + o.auto, 'postgres', 'postgres', 0o600);
  if (o.pre) o.pre(st, H, cl);
  PG.start(L, H, cl); cl.start = L.now - 864e5 * 11; cl.pid = 1184; const f = FS.get(L, H, cl.log); f.b = PG.logSeed(L, cl, stage);
  for (let i = 0; i < 8; i++) cl.act.push({ pid: 7311 + i * 13, type: 'client backend', user: 'bil_app', db: 'billetterie', app: 'billetterie-api', ip: i < 4 ? '10.20.20.11' : '10.20.20.12', start: L.now - 3600e3 * 6 - i * 61e3, state: 'idle', qstart: L.now - 4000 - i * 1300, sc: L.now - 3900 - i * 1300, wtype: 'Client', wev: 'ClientRead', query: i % 3 ? 'SELECT b.billet_id, b.statut FROM vente.billet b WHERE b.commande_id = $1' : 'COMMIT' });
  return { H, cl, st: cl.live };
};
PG.logSeed = (L, cl, stage) => [
  `${F.pglog(L.now - 864e5 * 11)} [1184] LOG:  starting ${X.pgVersion(17)}`, `${F.pglog(L.now - 864e5 * 11)} [1184] LOG:  listening on IPv4 address "0.0.0.0", port 5432`, `${F.pglog(L.now - 864e5 * 11)} [1184] LOG:  listening on IPv6 address "::", port 5432`, `${F.pglog(L.now - 864e5 * 11)} [1184] LOG:  listening on Unix socket "/var/run/postgresql/.s.PGSQL.5432"`, `${F.pglog(L.now - 864e5 * 11)} [1190] LOG:  database system was shut down at ${F.pglog(L.now - 864e5 * 11 - 9e3).replace(/\.\d+ /, ' ')}`, `${F.pglog(L.now - 864e5 * 11)} [1184] LOG:  database system is ready to accept connections`,
  `${F.pglog(L.now - 3600e3 * 7)} [1187] LOG:  checkpoint starting: time`, `${F.pglog(L.now - 3600e3 * 7 + 269e3)} [1187] LOG:  checkpoint complete: wrote 9113 buffers (0.9%); 0 WAL file(s) added, 0 removed, 3 recycled; write=269.811 s, sync=0.018 s, total=269.902 s; sync files=61, longest=0.004 s, average=0.001 s; distance=48211 kB, estimate=51120 kB; lsn=${X.lsn(cl.live.lsn - 9e7)}, redo lsn=${X.lsn(cl.live.lsn - 9.5e7)}`,
  `${F.pglog(L.now - 3600e3 * 2)} [${7400}] bil_app@billetterie ERROR:  duplicate key value violates unique constraint "billet_pkey"`, `${F.pglog(L.now - 3600e3 * 2)} [${7400}] bil_app@billetterie DETAIL:  Key (billet_id)=(8488123) already exists.`,
].join('\n') + '\n';
X.rec01 = (L, installed) => {
  const H = X.linux(L, 'sql-rec01', '10.60.10.31', { mem: 16, cpu: 4, disk: { root: 40, data: 120, base: 5.1 } });
  if (installed) {
    const cl = PG.install(L, H, 18, { listen: 'localhost,10.60.10.31', sb: '4GB', hba: '\n# Aurora : VLAN d\'administration\nhostssl all             all             10.20.0.0/24            scram-sha-256\n' });
    FS.file(L, H, cl.conf + '/conf.d/aurora.conf', "# Réglages Aurora (recette)\nlog_min_duration_statement = 500ms\n", 'postgres', 'postgres', 0o644);
    const st = PG.dataLive(L, H, cl.data); st.roles.quentin = X.mkRole('quentin', { login: true, createdb: true, createrole: true, in: ['pg_monitor'] }); X.setPw(st.roles.quentin, 'Qu3ntin-Rec!26');
    PG.start(L, H, cl); cl.start = L.now - 864e5;
  }
  return H;
};
// Historique des transactions de la billetterie (rejoué par la restauration à un instant donné)
X.HIST_BIL = () => [
  { t: T(2026, 12, 10, 8, 31, 4), op: 'sale', match: 112, n: 57, xid: 9130211 }, { t: T(2026, 12, 10, 9, 12, 40), op: 'sale', match: 114, n: 212, xid: 9130812 },
  { t: T(2026, 12, 10, 11, 47, 3), op: 'sale', match: 114, n: 340, xid: 9131904 }, { t: T(2026, 12, 10, 13, 10, 22), op: 'sale', match: 112, n: 11, xid: 9132955 },
  { t: T(2026, 12, 10, 14, 3, 51), op: 'sale', match: 114, n: 95, xid: 9133780 }, { t: T(2026, 12, 10, 14, 29, 13, 288), op: 'sale', match: 112, n: 1, xid: 9134090 },
  { t: T(2026, 12, 10, 14, 30, 48, 702), op: 'sale', match: 112, n: 1, xid: 9134148 }, { t: T(2026, 12, 10, 14, 31, 52, 104), op: 'sale', match: 112, n: 1, xid: 9134197 },
  { t: T(2026, 12, 10, 14, 32, 7, 418), op: 'del', match: 112, xid: 9134221, by: 'sofiane' }, { t: T(2026, 12, 10, 14, 44, 30), op: 'sale', match: 114, n: 41, xid: 9134702 },
  { t: T(2026, 12, 10, 15, 1, 12), op: 'sale', match: 114, n: 12, xid: 9135160 },
];
const archiveSegs = (L, sysid, tli, from, to, rate, refLsn, refT) => { for (let seg = from; seg <= to; seg++) { const t0 = refT - (refLsn - seg * SEG) * 1000 / rate, t1 = t0 + SEG * 1000 / rate; L.nfs['/mnt/pgsauve/wal/' + X.walName(tli, seg * SEG)] = { t: 'f', o: 'postgres', g: 'postgres', m: 0o600, sz: SEG, mt: Math.round(t1), meta: { wal: { sysid, tli, seg, t0: Math.round(t0), t1: Math.round(t1) } } }; } };
const ARCH_CONF = "# Archivage continu des journaux vers repo01 (mis en place le 9 décembre)\narchive_mode = on\narchive_command = 'test ! -f /mnt/pgsauve/wal/%f && cp %p /mnt/pgsauve/wal/%f'\n";
X.SETUP = {
  'db-1': L => { L.now = T(2026, 12, 7, 9, 10); X.repo(L); X.rec01(L, false); },
  'db-2': L => { L.now = T(2026, 12, 8, 10, 2); X.repo(L); X.bil01(L, 1); },
  'db-3': L => { L.now = T(2026, 12, 8, 21, 4); X.repo(L); X.bil01(L, 2); X.rec01(L, true); },
  'db-4': L => { L.now = T(2026, 12, 9, 16, 5); X.repo(L); X.bil01(L, 2, { lsn: 0x2A00000000 + 0x2E4C1D0 }); },
  'db-5': L => {
    L.now = T(2026, 12, 10, 15, 5); X.repo(L, { walOwner: 'postgres', walMode: 0o700 });
    const hist = X.HIST_BIL(); L.hist.bil = hist;
    const b = X.bil01(L, 2, { conf: ['archive.conf', ARCH_CONF], pre: st => { st.hist = 'bil'; } });
    const cl = b.cl, st = b.st, rate = st.rate, cur = st.lsn, kSeg = 0x2A31;
    // sauvegarde de base de la nuit (cron 02:15) : contenu à 02:15, avant les événements du jour
    const bkT = T(2026, 12, 10, 2, 15, 4), bkL = Math.floor(cur - (L.now - bkT) * rate / 1000);
    const copy = clone(st); copy.slots = {}; copy.lsn = bkL + 0x138; copy.lsnT = bkT + 41e3; for (const e of hist) if (e.t > bkT) { if (e.op === 'sale') copy.dbs.billetterie.rels['vente.billet'].groups[e.match] -= e.n; }
    copy.dbs.billetterie.rels['vente.billet'].groups[112] = 18366; copy.dbs.billetterie.rels['vente.billet'].groups[114] = 8420 - 212 - 340 - 95 - 41 - 12 + 0;
    const D = '/mnt/pgsauve/base/20261210T0215', HN = { name: 'nfs', nfs: true };
    L.nfs[D] = { t: 'd', o: 'postgres', g: 'postgres', m: 0o700, mt: bkT + 41e3 };
    PG.writeData(L, HN, D, copy, { auto: PG.AUTO });
    for (const k of Object.keys(L.nfs)) if (k.startsWith(D)) L.nfs[k].mt = bkT + 41e3;
    const bk = { start: bkL, startT: bkT, end: bkL + 0x138, endT: bkT + 41e3, sysid: st.sysid, tli: 1, label: 'cron-20261210T0215', from: 'sql-bil01', wal: true };
    FS.file(L, HN, D + '/backup_label', `START WAL LOCATION: ${X.lsn(bkL)} (file ${X.walName(1, bkL)})\nCHECKPOINT LOCATION: ${X.lsn(bkL + 0x58)}\nBACKUP METHOD: streamed\nBACKUP FROM: primary\nSTART TIME: 2026-12-10 02:15:04 CET\nLABEL: cron-20261210T0215\nSTART TIMELINE: 1\n`, 'postgres', 'postgres', 0o600, { meta: { bk }, mt: bkT + 41e3 });
    FS.file(L, HN, D + '/backup_manifest', '{ "PostgreSQL-Backup-Manifest-Version": 2, ... }\n', 'postgres', 'postgres', 0o600, { meta: { manifest: bk }, mt: bkT + 41e3 });
    FS.file(L, HN, D + '/pg_wal/' + X.walName(1, bkL), '', 'postgres', 'postgres', 0o600, { sz: SEG, mt: bkT + 41e3 });
    const first = X.segOf(T(2026, 12, 9, 16, 40) && (cur - (L.now - T(2026, 12, 9, 16, 40)) * rate / 1000));
    archiveSegs(L, st.sysid, 1, first, kSeg - 1, rate, cur, L.now);
    Object.assign(cl.arch, { n: kSeg - first, last: X.walName(1, (kSeg - 1) * SEG), lastT: T(2026, 12, 10, 14, 28, 0), seg: kSeg - 1, f: 3, lastF: X.walName(1, first * SEG), lastFT: T(2026, 12, 9, 16, 31, 5) });
    for (const e of hist) if (e.t <= L.now && e.t > bkT) { /* déjà dans l'état courant via les compteurs ci-dessous */ }
    st.dbs.billetterie.rels['vente.billet'].groups[112] = 0; st.dbs.billetterie.rels['vente.billet'].dead = 18437 + 31200; st.dbs.billetterie.rels['vente.billet'].groups[114] = 8420;
    PG.log(L, b.H, cl, 'LOG', 'statement: DELETE FROM vente.billet WHERE match_id = 112;', 'sofiane@billetterie', 51904);
    const lf = FS.get(L, b.H, cl.log); lf.b = lf.b.replace(/.*statement: DELETE FROM vente\.billet WHERE match_id = 112;\n$/, '') + `${F.pglog(T(2026, 12, 10, 14, 32, 7, 418))} [51904] sofiane@billetterie LOG:  statement: DELETE FROM vente.billet WHERE match_id = 112;\n${F.pglog(T(2026, 12, 10, 14, 44, 2))} [7324] bil_app@billetterie ERROR:  insert or update on table "acces" violates foreign key constraint "acces_billet_id_fkey"\n${F.pglog(T(2026, 12, 10, 14, 44, 2))} [7324] bil_app@billetterie DETAIL:  Key (billet_id)=(8480211) is not present in table "billet".\n`;
    // sql-bil02 : PostgreSQL 17 installé par Ondalis, configuration clonée de la production
    const H2 = X.linux(L, 'sql-bil02', '10.60.10.21', { mem: 32, cpu: 8 });
    const c2 = PG.install(L, H2, 17, { listen: '*', sb: '8GB', maxwal: '4GB', maxconn: 200, checksums: true, logStatement: 'mod', hba: HBA_BIL });
    FS.file(L, H2, c2.conf + '/conf.d/archive.conf', ARCH_CONF, 'postgres', 'postgres', 0o644);
    PG.start(L, H2, c2); c2.start = L.now - 864e5 * 2;
  },
  'db-6': L => { L.now = T(2026, 12, 15, 11, 5); X.erp(L, 6); },
  'db-7': L => {
    L.now = T(2026, 12, 16, 9, 32); X.repo(L, { walOwner: 'postgres', walMode: 0o700 });
    const b = X.bil01(L, 2, { conf: ['archive.conf', ARCH_CONF] }); b.st.dbs.billetterie.rels['vente.billet'].groups[112] = 18437; b.st.dbs.billetterie.rels['vente.billet'].groups[114] = 11930;
    const H2 = X.linux(L, 'sql-bil02', '10.60.10.21', { mem: 32, cpu: 8 });
    const c2 = PG.install(L, H2, 17, { listen: '*', sb: '8GB', maxwal: '4GB', maxconn: 200, checksums: true, logStatement: 'mod', hba: HBA_BIL });
    FS.file(L, H2, c2.conf + '/conf.d/archive.conf', ARCH_CONF, 'postgres', 'postgres', 0o644);
    FS.file(L, H2, c2.conf + '/conf.d/pitr.conf', "# Restauration du 10 décembre (DELETE de 14:32:07)\nrestore_command = 'cp /mnt/pgsauve/wal/%f %p'\nrecovery_target_time = '2026-12-10 14:32:00+01'\nrecovery_target_action = 'promote'\narchive_mode = off\n", 'postgres', 'postgres', 0o644);
    const copy = clone(b.st); copy.tli = 2; copy.lsn = 0x2A31000000 + 0x2A1B8; copy.lsnT = L.now; copy.slots = {}; copy.dbs.billetterie.rels['vente.billet'].groups[114] = 9068; copy.rate = 40; delete copy.roles.replicator;
    PG.writeData(L, H2, c2.data, copy);
    FS.file(L, H2, c2.data + '/backup_label.old', 'START WAL LOCATION: 2A/1E2C1A28 (file 000000010000002A0000001E)\nLABEL: cron-20261210T0215\n', 'postgres', 'postgres', 0o600);
    PG.start(L, H2, c2); c2.start = T(2026, 12, 10, 15, 41, 12);
    FS.file(L, H2, '/var/lib/postgresql/.psql_history', "SELECT count(*) FROM vente.billet WHERE match_id = 112;\n\\copy (SELECT * FROM vente.billet WHERE match_id = 112) TO '/tmp/billets-112.csv' WITH (FORMAT csv, HEADER)\n", 'postgres', 'postgres', 0o600);
  },
  'db-8': L => {
    L.now = T(2026, 12, 18, 22, 41); X.repo(L, { walOwner: 'postgres', walMode: 0o700 });
    const b = X.bil01(L, 7, { conf: ['archive.conf', ARCH_CONF], dataDisk: 60, lsn: 0x2F80000000 + 0x1D0 });
    const st = b.st, cl = b.cl, bil = st.dbs.billetterie.rels['vente.billet'];
    bil.groups[112] = 18437; bil.groups[114] = 31877; bil.dead = 2481922; bil.avac = T(2026, 12, 18, 21, 0); bil.aana = T(2026, 12, 18, 21, 0);
    st.slots.sql_bil02 = { type: 'physical', restart: st.lsn, active: true, status: 'reserved', created: T(2026, 12, 16, 9, 58) };
    st.slots.sql_bil03 = { type: 'physical', restart: st.lsn - 41 * 1073741824, active: false, status: 'extended', created: T(2026, 11, 20, 15, 12), since: T(2026, 11, 26, 18, 4) };
    st.roles.bil_report.cfg = {};
    const H2 = X.linux(L, 'sql-bil02', '10.60.10.21', { mem: 32, cpu: 8 });
    const c2 = PG.install(L, H2, 17, { listen: '*', sb: '8GB', maxwal: '4GB', maxconn: 200, checksums: true, hba: HBA_BIL });
    const copy = clone(st); copy.slots = {}; PG.writeData(L, H2, c2.data, copy, { auto: PG.AUTO + "primary_conninfo = 'user=replicator passfile=''/var/lib/postgresql/.pgpass'' host=10.20.10.21 port=5432 sslmode=prefer'\nprimary_slot_name = 'sql_bil02'\n" });
    FS.file(L, H2, c2.data + '/standby.signal', '', 'postgres', 'postgres', 0o600);
    FS.file(L, H2, '/var/lib/postgresql/.pgpass', '10.20.10.21:5432:replication:replicator:Repl1c-Ondalis-26\n', 'postgres', 'postgres', 0o600);
    b.H.hba = null; FS.get(L, b.H, cl.conf + '/pg_hba.conf').b += '# Réplique de secours chez Ondalis\nhostssl replication     replicator      10.60.10.21/32          scram-sha-256\n'; cl.hba = X.parseHba(FS.get(L, b.H, cl.conf + '/pg_hba.conf').b);
    PG.start(L, H2, c2); c2.start = T(2026, 12, 16, 10, 2);
    const P = { pid: 61234, type: 'client backend', user: 'bil_report', db: 'billetterie', app: 'Microsoft Power BI', ip: '10.20.10.50', start: T(2026, 12, 18, 21, 2, 9), xact: T(2026, 12, 18, 21, 2, 14), qstart: T(2026, 12, 18, 21, 2, 14), sc: T(2026, 12, 18, 21, 2, 15), state: 'idle in transaction', wtype: 'Client', wev: 'ClientRead', query: 'SELECT b.match_id, t.libelle, count(*) FROM vente.billet b JOIN ref.tarif t ON t.code = b.tarif GROUP BY 1, 2', holds: ['vente.billet', 'ref.tarif'], mode: 'AccessShareLock', xmin: st.xid - 2481922 };
    const Q = { pid: 63390, type: 'client backend', user: 'sofiane', db: 'billetterie', app: 'psql', ip: '10.20.0.15', start: T(2026, 12, 18, 22, 30, 41), xact: T(2026, 12, 18, 22, 31, 2), qstart: T(2026, 12, 18, 22, 31, 2), sc: T(2026, 12, 18, 22, 31, 2), state: 'active', wtype: 'Lock', wev: 'relation', query: 'ALTER TABLE vente.billet ADD COLUMN scanne_le timestamptz;', waits: 'vente.billet', waitsFor: 61234, wmode: 'AccessExclusiveLock' };
    cl.act.push(P, Q);
    cl.act.filter(a => a.user === 'bil_app').slice(0, 6).forEach((a, i) => Object.assign(a, { state: 'active', wtype: 'Lock', wev: 'relation', query: i % 2 ? 'INSERT INTO vente.billet (commande_id, match_id, tribune, rang, place, tarif, prix) VALUES ($1, $2, $3, $4, $5, $6, $7)' : 'UPDATE vente.billet SET statut = $1 WHERE billet_id = $2', qstart: T(2026, 12, 18, 22, 31, 9 + i * 7), sc: T(2026, 12, 18, 22, 31, 9 + i * 7), waits: 'vente.billet', waitsFor: 63390, wmode: 'RowExclusiveLock' }));
    PG.log(L, b.H, cl, 'LOG', 'process 63390 still waiting for AccessExclusiveLock on relation 16412 of database 16388 after 1000.093 ms', 'sofiane@billetterie', 63390);
    PG.log(L, b.H, cl, 'DETAIL', 'Process holding the lock: 61234. Wait queue: 63390, 7311, 7324, 7337, 7350, 7363, 7376.', 'sofiane@billetterie', 63390);
    X.erp(L, 8);
  },
};
X.SETUP['db-1g'] = X.SETUP['db-1'];
// ERP : SQL Server sur SRV-ERP01 / SRV-ERP02, groupe de disponibilité AG-ERP
X.erp = (L, stage) => {
  L.erp = { backups: [], restores: [], hist: [], jobs: [{ name: 'DatabaseBackup - USER_DATABASES - FULL' }, { name: 'DatabaseBackup - USER_DATABASES - DIFF' }, { name: 'DatabaseBackup - USER_DATABASES - LOG' }, { name: 'DatabaseIntegrityCheck - USER_DATABASES' }, { name: 'IndexOptimize - USER_DATABASES' }], jobhist: [] };
  const A = X.windows(L, 'SRV-ERP01', '10.20.10.41'), B = X.windows(L, 'SRV-ERP02', '10.20.10.42');
  for (const H of [A, B]) {
    const I = H.sql; I.logins['AURORA\\svc-erp'] = { name: 'AURORA\\svc-erp', id: I.nid++, type: 'U', disabled: false, roles: ['sysadmin'], defdb: 'ERP_AURORA', create: T(2025, 3, 12, 9, 40) };
    I.logins.erp_report = { name: 'erp_report', id: I.nid++, type: 'S', disabled: false, roles: [], defdb: 'ERP_AURORA', create: T(2025, 9, 2, 16, 11) };
    I.cfg['max server memory (MB)'].v = I.cfg['max server memory (MB)'].use = stage >= 8 ? 26624 : 2147483647;
    const e = MS.newDb(L, 'ERP_AURORA', 5, 'FULL', 'D:\\SQLData', 3220, 'sa'); e.create = T(2025, 3, 11, 15, 5, 12); e.rate = 52; e.hadr = 'AG-ERP';
    e.files[1].mb = 8192; e.users.erp_report = { id: 5, type: 'S', login: 'erp_report', roles: ['db_datareader'] };
    e.tables['dbo.Article'] = { cols: [['ArticleId', 11], ['Reference', 20], ['Libelle', 80], ['Categorie', 30], ['PrixHT', 11], ['Stock', 11]], rows: [] };
    e.tables['dbo.Commande'] = { cols: [['CommandeId', 11], ['Client', 80], ['Montant', 11], ['Statut', 20]], n: 312877 };
    I.dbs.ERP_AURORA = e;
    if (H === A) { const s = MS.newDb(L, 'Stocks_Boutique', 6, 'SIMPLE', 'D:\\SQLData', 420, 'sa'); s.create = T(2025, 9, 4, 11, 30); s.logPct = 31.7; s.tables['dbo.Mouvement'] = { cols: [['MouvementId', 11], ['ArticleId', 11], ['Quantite', 11], ['Magasin', 30]], n: 418220 }; s.chain = true; I.dbs.Stocks_Boutique = s; }
    for (const p of ['\\\\SRV-BACKUP01\\SQL$', '\\\\SRV-BACKUP01\\SQL$\\SRV-ERP01', '\\\\SRV-BACKUP01\\SQL$\\SRV-ERP01\\ERP_AURORA', '\\\\SRV-BACKUP01\\SQL$\\SRV-ERP01\\ERP_AURORA\\FULL', '\\\\SRV-BACKUP01\\SQL$\\SRV-ERP01\\ERP_AURORA\\DIFF', '\\\\SRV-BACKUP01\\SQL$\\SRV-ERP01\\ERP_AURORA\\LOG', '\\\\SRV-BACKUP01\\SQL$\\SRV-ERP01\\Stocks_Boutique', '\\\\SRV-BACKUP01\\SQL$\\SRV-ERP01\\Stocks_Boutique\\FULL', '\\\\SRV-BACKUP01\\SQL$\\SRV-ERP01\\Stocks_Boutique\\LOG']) MS.wput(L, H, p, { t: 'd', mt: T(2025, 3, 12) });
  }
  L.ag = { id: '8f3c2a71-5d0e-4b6a-9e41-27c0d5a8b913', name: 'AG-ERP', listener: 'AG-ERP-L', lip: '10.20.10.45', reps: { 'SRV-ERP01': { id: '5a1d9c03-77e2-4f10-a8b4-6c2e91f0d7aa', role: 'PRIMARY' }, 'SRV-ERP02': { id: 'c04b7e58-2a19-4d63-b0f5-93e8d1a46c02', role: 'SECONDARY' } }, dbs: { ERP_AURORA: { 'SRV-ERP01': { suspended: false }, 'SRV-ERP02': { suspended: false } } } };
  const db = A.sql.dbs.ERP_AURORA, sb = A.sql.dbs.Stocks_Boutique, base = '\\\\SRV-BACKUP01\\SQL$\\SRV-ERP01\\';
  const nm = (d, k, t) => `${base}${d}\\${k}\\SRV-ERP01_${d}_${k}_${F.stamp(t)}_${F.time(t).replace(/:/g, '')}.${k === 'LOG' ? 'trn' : 'bak'}`;
  const start = stage >= 8 ? T(2026, 12, 13, 1, 0) : T(2026, 12, 13, 1, 0), end = L.now;
  const o = { checksum: true, compressed: true };
  MS.addBackup(L, A, db, 'D', T(2026, 12, 6, 1, 0), nm('ERP_AURORA', 'FULL', T(2026, 12, 6, 1, 0)), o);
  for (let t = start; t <= end; t += 3600e3) {
    const h = new Date(t).getUTCHours();
    if (t === start || new Date(t).getUTCDay() === 0 && h === 1) MS.addBackup(L, A, db, 'D', t, nm('ERP_AURORA', 'FULL', t), o);
    else if (h === 1) MS.addBackup(L, A, db, 'I', t, nm('ERP_AURORA', 'DIFF', t), o);
    else if (stage < 8 || t < T(2026, 12, 18, 23, 0)) MS.addBackup(L, A, db, 'L', t, nm('ERP_AURORA', 'LOG', t), Object.assign({ mb: 22 + (t / 3600e3) % 29 }, o));
    if (h === 0 && sb) { const t2 = t + 1800e3; if (t2 <= end) MS.addBackup(L, A, sb, 'D', t2, nm('Stocks_Boutique', 'FULL', t2), { compressed: true }); }
  }
  L.erp.backups.forEach(b => { if (!MS.wget(L, A, b.path)) MS.wput(L, A, b.path, { t: 'f', sz: Math.round(b.cmb * 1048576), mt: b.end }); });
  L.erp.jobhist = L.erp.backups.slice(-6).map(b => ({ job: b.type === 'L' ? 'DatabaseBackup - USER_DATABASES - LOG' : b.type === 'I' ? 'DatabaseBackup - USER_DATABASES - DIFF' : 'DatabaseBackup - USER_DATABASES - FULL', t: b.end, ok: true, msg: 'The job succeeded.  The Job was invoked by Schedule 3 (Toutes les heures).  The last step to run was step 1 (DatabaseBackup).' }));
  if (stage === 6) {
    L.erp.hist = [{ t: T(2026, 12, 15, 10, 47, 12, 380), op: 'zero', cat: 'Maillots', by: 'AURORA\\svc-erp' }, { t: T(2026, 12, 15, 10, 52, 30), op: 'set', id: 1007, v: 23.25, by: 'AURORA\\nora.b' }];
    db.tables['dbo.Article'].rows = MS.articlesAt(L, L.now);
    A.sql.sessions = [{ spid: 61, login: 'AURORA\\svc-erp', host: 'SRV-APP01', prog: 'ERP Aurora 7.4', db: 'ERP_AURORA', status: 'sleeping', t0: L.now - 3600e3 * 9 }, { spid: 64, login: 'AURORA\\nora.b', host: 'PC-COMPTA-07', prog: 'Microsoft Office', db: 'ERP_AURORA', status: 'sleeping', t0: L.now - 3600e3 }];
  } else {
    L.erp.hist = [{ t: T(2026, 12, 15, 10, 47, 12, 380), op: 'zero', cat: 'Maillots' }, { t: T(2026, 12, 15, 11, 31, 2), op: 'set', id: 1001, v: 74.92 }, { t: T(2026, 12, 15, 11, 31, 2), op: 'set', id: 1002, v: 74.92 }, { t: T(2026, 12, 15, 11, 31, 2), op: 'set', id: 1003, v: 58.25 }, { t: T(2026, 12, 15, 11, 31, 2), op: 'set', id: 1004, v: 74.92 }, { t: T(2026, 12, 15, 11, 31, 2), op: 'set', id: 1005, v: 83.25 }, { t: T(2026, 12, 15, 10, 52, 30), op: 'set', id: 1007, v: 23.25 }].sort((a, b) => a.t - b.t);
    db.tables['dbo.Article'].rows = MS.articlesAt(L, L.now);
  }
  B.sql.dbs.ERP_AURORA.tables = clone(db.tables);
  if (stage >= 8) {
    db.logPct = 96.4; db.sinceLog = 1; L.ag.dbs.ERP_AURORA['SRV-ERP02'] = { suspended: true, reason: 'SUSPEND_FROM_REDO', since: T(2026, 12, 18, 14, 12, 40), sendQ: 7182336, redoQ: 0 };
    MS.errlog(L, B, "AlwaysOn: The availability replica manager is going offline because the local Windows Server Failover Clustering (WSFC) node has lost quorum. This is an informational message only. No user action is required.");
    MS.errlog(L, B, "Could not allocate space for object 'dbo.Commande'.'PK_Commande' in database 'ERP_AURORA' because the 'PRIMARY' filegroup is full. Create disk space by deleting unneeded files, dropping objects in the filegroup, adding additional files to the filegroup, or setting autogrowth on for existing files in the filegroup.");
    MS.errlog(L, B, "AlwaysOn Availability Groups data movement for database 'ERP_AURORA' has been suspended for the following reason: \"system\" (Source ID 2; Source string: 'SUSPEND_FROM_REDO'). To resume data movement on the database, you will need to resume the database manually. For information about how to resume an availability database, see SQL Server Books Online.");
    MS.errlog(L, A, "The transaction log for database 'ERP_AURORA' is full due to 'AVAILABILITY_REPLICA'.");
    B.sql.dbs.ERP_AURORA.logPct = 12;
    A.sql.sessions = [{ spid: 61, login: 'AURORA\\svc-erp', host: 'SRV-APP01', prog: 'ERP Aurora 7.4', db: 'ERP_AURORA', status: 'sleeping', t0: L.now - 3600e3 * 9 }, { spid: 72, login: 'AURORA\\svc-erp', host: 'SRV-APP01', prog: 'ERP Aurora 7.4', db: 'ERP_AURORA', status: 'suspended', t0: L.now - 3600e3, req: { status: 'suspended', cmd: 'INSERT', blk: 0, wait: 'LOG_RATE_GOVERNOR', wt: 820 } }];
  }
};
// =====================================================================================================  cycle de vie, persistance, assistants des objectifs
X.createLab = spec => {
  const L = X.world(spec.id || 'game', 0);
  (X.SETUP[spec.setup || spec.id] || X.SETUP['db-1'])(L);
  X.sync(L); MS.sync(L);
  L.ev = []; L.seen = {}; L.ui = {}; L.R = {};
  return L;
};
X.snapshot = L => JSON.stringify(Object.assign({}, L, { R: undefined }));
X.restore = (spec, snap) => {
  let L; try { L = typeof snap === 'string' ? JSON.parse(snap) : clone(snap); } catch (e) { L = null; }
  if (!L || !L.H || L.v !== 1) return X.createLab(spec);
  L.R = {};
  for (const H of Object.values(L.H)) for (const cl of Object.values(H.pg || {})) cl.act = (cl.act || []).filter(a => !a.mine);
  X.sync(L); MS.sync(L); return L;
};
const A = X.api = {
  H: (L, n) => L.H[n], cl: (L, n, v) => { const H = L.H[n]; return H && H.pg[PG.key(v || (n === 'sql-rec01' ? 18 : 17))]; },
  st: (L, n, v) => { const c = A.cl(L, n, v); if (!c) return null; return c.live || PG.dataLive(L, L.H[n], c.data); },
  set: (L, n, k, v) => { const c = A.cl(L, n, v); return c && c.running ? PG.setting(c, k) : null; },
  pending: (L, n, k, v) => { const c = A.cl(L, n, v); return !!(c && k in c.pend); },
  role: (L, n, r, v) => { const s = A.st(L, n, v); return s && s.roles[r] || null; },
  rel: (L, n, db, k, v) => { const s = A.st(L, n, v); return s && s.dbs[db] && s.dbs[db].rels[k] || null; },
  priv: (L, n, db, role, k, letter, v) => { const s = A.st(L, n, v), c = A.cl(L, n, v); const d = s && s.dbs[db]; if (!d) return false; const o = d.rels[k] || (d.seqs || {})[k]; return !!o && X.hasPriv(s, role, o, d.rels[k] ? 'r' : 'S', letter, c.ver); },
  usage: (L, n, db, role, sc, v) => { const s = A.st(L, n, v), c = A.cl(L, n, v); const d = s && s.dbs[db]; return !!(d && d.schemas[sc] && X.hasPriv(s, role, d.schemas[sc], 'n', 'U', c.ver)); },
  hba: (L, n, conn, v) => { const c = A.cl(L, n, v); return c && c.running ? X.hbaMatch(c.live, c.hba, conn) : null; },
  file: (L, n, p) => FS.get(L, L.H[n] || { nfs: true }, p),
  nfs: p => p, ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))),
  ms: (L, n) => (L.H[n] || {}).sql || null, msdb: (L, n, d) => { const I = (L.H[n] || {}).sql; return I && Object.values(I.dbs).find(x => x.name.toLowerCase() === d.toLowerCase()) || null; },
  logWait: (L, n, d) => { const H = L.H[n], db = A.msdb(L, n, d); return db ? MS.logWait(L, H, db) : null; },
  walGB: (L, n) => { const c = A.cl(L, n); return c && c.live ? PG.walBytes(c) / 1073741824 : 0; },
  pgFiles: (L, dir) => Object.keys(L.nfs).filter(k => k.startsWith(dir + '/')),
};
if (typeof module !== 'undefined') module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);

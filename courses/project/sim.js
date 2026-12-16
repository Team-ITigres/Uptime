/* Uptime · Mener un projet d'infra — modèle métier (sans DOM).
   Deux mondes partagent l'état L :
   - L.w : l'infrastructure réelle de la billetterie d'Aurora (salle technique du stade → datacenter Ondalis) :
     hôtes, services systemd, PostgreSQL 16, médias, zone DNS faisant autorité, cache du résolveur, flux de paiement,
     instantanés Proxmox, horloge simulée et trafic public. Le terminal (engine.js) le lit et le modifie.
   - L.pj : l'outil de gestion de projet « Projets IT » (cadrage, RACI, planning, risques, budget, comités, runbook,
     retour arrière, communication, recette, bilan). La console (console.js) le lit et le modifie via PJ.act.
   L est du JSON pur : snapshot = JSON.stringify(L). */
(function (G) {
'use strict';
const PJ = G.PJ = {};

// ===================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const p2 = n => String(n).padStart(2, '0');
const grp = (n, sep = ' ') => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
const eur = n => (n < 0 ? '−' : '') + grp(Math.abs(n)) + ' €';
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
class PjError extends Error { constructor(m) { super(m); this.pj = true; } }
const err = m => { throw new PjError(m); };
function hash(s) { // empreinte déterministe (FNV-1a étendu) : 64 caractères hexadécimaux
  let out = ''; let h = 0x811c9dc5;
  for (let r = 0; r < 8; r++) { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i) + r * 31; h = Math.imul(h, 0x01000193) >>> 0; } out += h.toString(16).padStart(8, '0'); }
  return out;
}
PJ.util = { clone, esc, norm, p2, grp, eur, eq, hash, err };
PJ.Err = PjError;

// ===================================================================== temps (secondes depuis le 1er janvier 2027 00:00, heure de Paris, CET = UTC+1)
const T0 = Date.UTC(2027, 0, 1);
const AT = (y, m, d, h = 0, mi = 0, s = 0) => (Date.UTC(y, m - 1, d, h, mi, s) - T0) / 1000;
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const D = t => new Date(T0 + Math.floor(t) * 1000);
const TM = {
  AT,
  hm: t => { const d = D(t); return p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()); },
  hms: t => { const d = D(t); return p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()) + ':' + p2(d.getUTCSeconds()); },
  hfr: t => { const d = D(t); return d.getUTCHours() + ' h ' + p2(d.getUTCMinutes()); },
  iso: t => { const d = D(t); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; },
  isoT: t => TM.iso(t) + ' ' + TM.hms(t),
  unix: t => { const d = D(t); return `${DOW[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, ' ')} ${TM.hms(t)} CET ${d.getUTCFullYear()}`; },
  dig: t => { const d = D(t); return `${DOW[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${p2(d.getUTCDate())} ${TM.hms(t)} CET ${d.getUTCFullYear()}`; },
  jrn: t => { const d = D(t); return `${MON[d.getUTCMonth()]} ${p2(d.getUTCDate())} ${TM.hms(t)}`; },
  http: t => { const d = new Date(T0 + Math.floor(t) * 1000 - 3600e3); return d.toUTCString(); },
  long: t => { const d = D(t); return `${JOURS[d.getUTCDay()]} ${d.getUTCDate() === 1 ? '1er' : d.getUTCDate()} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; },
  hour: t => D(t).getUTCHours() + D(t).getUTCMinutes() / 60,
  parse: s => { // « 2027-01-10 01:00[:00] »
    s = String(s || '').trim();
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(s);
    return m ? AT(+m[1], +m[2], +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) : null;
  },
};
PJ.TM = TM;
PJ.PNR1 = AT(2027, 1, 10, 3, 0);
PJ.PNR2 = AT(2027, 1, 17, 3, 0);

// ===================================================================== référentiel de l'infrastructure
PJ.ZONE = 'aurora-sport.fr';
PJ.FQDN = 'billetterie.aurora-sport.fr';
PJ.IP = { old: '203.0.113.20', neu: '198.51.100.20', neuOut: '198.51.100.21', siegeOut: '203.0.113.5', ns1: '203.0.113.53', ns2: '192.0.2.53', res: '10.0.0.53', psp: '192.0.2.80' };
PJ.KEYFILE = '/etc/nsupdate/maj-aurora.key';
PJ.PGPASS = 'Kx7-tribune-Nord';
PJ.TOKEN = 'mts_live_AUR001_8Hq2Xc5vN1';
PJ.TABLES = ['evenement', 'client', 'commande', 'billet', 'paiement', 'relance', 'export_log'];
PJ.HOSTS = {
  bastion: { ip: '10.0.0.5', site: 'siège', os: 'Debian GNU/Linux 12 (bookworm)', kernel: '6.1.0-28-amd64', role: 'admin', out: '203.0.113.5' },
  'bil-app01': { ip: '10.10.20.11', site: 'stade', os: 'Debian GNU/Linux 12 (bookworm)', kernel: '6.1.0-28-amd64', role: 'app', pub: '203.0.113.20', out: '203.0.113.20', vm: 121, pve: 'pve-stade', db: 'bil-db01' },
  'bil-db01': { ip: '10.10.20.12', site: 'stade', os: 'Debian GNU/Linux 12 (bookworm)', kernel: '6.1.0-28-amd64', role: 'db', vm: 122, pve: 'pve-stade' },
  'bil-app11': { ip: '10.30.20.11', site: 'Ondalis', os: 'Debian GNU/Linux 12 (bookworm)', kernel: '6.1.0-31-amd64', role: 'app', pub: '198.51.100.20', out: '198.51.100.21', vm: 221, pve: 'pve-dc1', db: 'bil-db11' },
  'bil-db11': { ip: '10.30.20.12', site: 'Ondalis', os: 'Debian GNU/Linux 12 (bookworm)', kernel: '6.1.0-31-amd64', role: 'db', vm: 222, pve: 'pve-dc1' },
  'pve-stade': { ip: '10.10.0.10', site: 'stade', os: 'Debian GNU/Linux 12 (bookworm)', kernel: '6.8.12-4-pve', role: 'pve' },
  'pve-dc1': { ip: '10.30.0.10', site: 'Ondalis', os: 'Debian GNU/Linux 12 (bookworm)', kernel: '6.8.12-4-pve', role: 'pve' },
};
PJ.ALIAS = { 'bil-app01.aurora.local': 'bil-app01', 'bil-db01.aurora.local': 'bil-db01', 'bil-app11.aurora.local': 'bil-app11', 'bil-db11.aurora.local': 'bil-db11', 'pve-stade.aurora.local': 'pve-stade', 'pve-dc1.aurora.local': 'pve-dc1', 'bastion.aurora.local': 'bastion' };
PJ.hostOf = n => { n = String(n || '').replace(/^.*@/, '').replace(/\.$/, ''); if (PJ.HOSTS[n]) return n; if (PJ.ALIAS[n]) return PJ.ALIAS[n]; return Object.keys(PJ.HOSTS).find(h => PJ.HOSTS[h].ip === n) || null; };
PJ.APP_UNITS = ['billetterie', 'billetterie-worker', 'billetterie-export.timer'];
PJ.UNITS = {
  nginx: { d: 'A high performance web server and a reverse proxy server', bin: '/usr/sbin/nginx', mem: '9.8M' },
  billetterie: { d: 'Billetterie Aurora (gunicorn, 8 workers)', bin: '/opt/billetterie/venv/bin/gunicorn', mem: '612.4M' },
  'billetterie-worker': { d: 'Billetterie Aurora - file de traitement (e-mails, relances)', bin: '/opt/billetterie/venv/bin/python', mem: '148.0M' },
  'billetterie-export.timer': { d: 'Export des billets vers le controle d\'acces (toutes les 5 min)', timer: true },
  postgresql: { d: 'PostgreSQL Cluster 16-main', bin: '/usr/lib/postgresql/16/bin/postgres', mem: '2.1G' },
  ssh: { d: 'OpenBSD Secure Shell server', bin: '/usr/sbin/sshd', mem: '5.2M' },
};

// ===================================================================== monde initial (mardi 5 janvier 2027, 10 h 00)
const BASE_COUNTS = { evenement: 46, client: 18734, commande: 61208, billet: 143977, paiement: 61530, relance: 9412, export_log: 20311 };
const HBA_DEFAULT = [
  'local   all             postgres                                peer',
  'local   all             all                                     peer',
  'host    all             all             127.0.0.1/32            scram-sha-256',
  'host    all             all             ::1/128                 scram-sha-256',
];
function svcSet(on) { const o = {}; for (const u of ['nginx'].concat(PJ.APP_UNITS)) o[u] = { a: on || u === 'nginx', e: on || u === 'nginx', since: AT(2026, 12, 18, 4, 12) }; return o; }
PJ.world = function () {
  const t = AT(2027, 1, 5, 10, 0);
  const w = {
    t, t0: t, seq: 4100, phase: '', mark: {}, lastWrite: {},
    acc: { orders: 0, worker: 0, client: 0 },
    stats: { refused: 0, served: { 'bil-app01': 0, 'bil-app11': 0 } },
    dns: { serial: 2027010401, rr: { billetterie: [{ ttl: 3600, a: PJ.IP.old }], 'bascule-test': [{ ttl: 300, a: PJ.IP.old }], www: [{ ttl: 3600, a: '203.0.113.10' }] }, hist: [], pub: { prev: PJ.IP.old, cur: PJ.IP.old, tc: t - 86400 * 30, ttl: 3600 } },
    cache: { [PJ.IP.res]: { [PJ.FQDN]: { rr: [{ ttl: 3600, a: PJ.IP.old }], at: t - 1210 } } },
    psp: { allow: [PJ.IP.old, PJ.IP.siegeOut] },
    h: {
      'bil-app01': { svc: svcSet(true), maint: false, media: { base: 184312, add: 0, del: 0, extra: 0, ownOk: true, nested: false, s: null }, up: true },
      'bil-app11': { svc: svcSet(false), maint: true, media: { base: 0, add: 0, del: 0, extra: 0, ownOk: true, nested: false, s: null }, up: true },
      'bil-db01': { pg: { on: true, dbs: { billetterie: { owner: 'billetterie', ro: false, n: clone(BASE_COUNTS), an: true, from: null, ownOk: true } }, roles: { billetterie: { pw: 'h0ldUp-2019' }, metabase_ro: { pw: 'x' } }, hba: HBA_DEFAULT.concat(['hostssl billetterie     billetterie     10.10.20.11/32          scram-sha-256', 'hostssl billetterie     metabase_ro     10.0.30.15/32           scram-sha-256']), hbaOn: null }, up: true },
      'bil-db11': { pg: { on: true, dbs: {}, roles: {}, hba: HBA_DEFAULT.slice(), hbaOn: null }, up: true },
      bastion: { up: true }, 'pve-stade': { up: true }, 'pve-dc1': { up: true },
    },
    vms: {
      'pve-stade': { 118: { name: 'srv-turnstile01', st: 'running', mem: 4096, disk: 40, snaps: [] }, 121: { name: 'bil-app01', st: 'running', mem: 8192, disk: 120, snaps: [] }, 122: { name: 'bil-db01', st: 'running', mem: 16384, disk: 200, snaps: [] } },
      'pve-dc1': { 221: { name: 'bil-app11', st: 'running', mem: 8192, disk: 120, snaps: [] }, 222: { name: 'bil-db11', st: 'running', mem: 16384, disk: 200, snaps: [] } },
    },
    sess: { 'bil-db01': [], 'bil-db11': [] },
    fs: { bastion: {}, 'bil-app01': {}, 'bil-db01': {}, 'bil-app11': {}, 'bil-db11': {}, 'pve-stade': {}, 'pve-dc1': {} },
    log: { 'bil-app01': [], 'bil-db01': [], 'bil-app11': [], 'bil-db11': [], bastion: [], 'pve-stade': [], 'pve-dc1': [] },
    dumps: {}, meas: {}, orders: 0,
  };
  for (const db of ['bil-db01', 'bil-db11']) w.h[db].pg.hbaOn = w.h[db].pg.hba.slice();
  w.dns.init = clone(w.dns.rr);
  const L = { w };
  connect(L, 'bil-app01', 'web'); connect(L, 'bil-app01', 'worker');
  w.sess['bil-db01'].push({ pid: 1187, app: 'Metabase', kind: 'bi', from: '10.0.30.15', user: 'metabase_ro', ro: false, reader: true, at: t - 86400 * 4 });
  // journaux de la matinée (déterministes) : l'application vit avant que l'apprenant n'arrive
  const seed = (h, dt, u, m, p) => { const t0 = w.t; w.t = t + dt; log(L, h, u, m, p); w.t = t0; };
  for (let k = 0; k < 6; k++) { const dt = -3300 + k * 540; seed('bil-app01', dt, 'billetterie', `[INFO] POST /api/v1/commandes 201 - commande C-0${61614 + k * 9} AUR-OLY-2027 x${1 + (k % 3)}, paiement Monetis autorise`); seed('bil-app01', dt + 120, 'billetterie-worker', `[INFO] relance envoyee : panier abandonne #${88412 + k * 7}`); }
  seed('bil-app01', -3000, 'billetterie-export', '[INFO] export SFTP vers srv-turnstile01 : codes-barres a jour');
  seed('bil-app01', -2100, 'billetterie', '[WARNING] lenteur PSP : 2.8 s pour /v2/payments (seuil 2 s)', 4);
  seed('bil-db01', -1800, 'postgresql', 'LOG:  checkpoint starting: time');
  seed('bil-db01', -1770, 'postgresql', 'LOG:  checkpoint complete: wrote 4127 buffers (3.1%); 0 WAL file(s) added, 0 removed, 2 recycled; write=29.874 s, sync=0.012 s, total=29.912 s');
  for (const h of Object.keys(w.log)) w.log[h].sort((a, b) => a.t - b.t);
  return w;
};

// ===================================================================== journaux, événements
function log(L, host, unit, msg, pri = 6) {
  const a = L.w.log[host] || (L.w.log[host] = []); a.push({ t: L.w.t, u: unit, m: msg, p: pri }); if (a.length > 500) a.splice(0, a.length - 500);
}
PJ.log = log;
function ev(L, k, o = {}) { L.ev = L.ev || []; L.ev.push(Object.assign({ k, t: L.w.t }, o)); if (L.ev.length > 400) L.ev.splice(0, L.ev.length - 400); }
PJ.ev = ev;
PJ.evs = (L, k, f) => (L.ev || []).filter(e => e.k === k && e.t >= L.w.t0 && (!f || f(e)));

// ===================================================================== PostgreSQL : sessions, droits, accès
PJ.appEnv = (L, app) => Object.assign({ DB_HOST: PJ.HOSTS[app].db + '.aurora.local', DB_NAME: 'billetterie', DB_USER: 'billetterie', PSP_MERCHANT: 'AUR001', PSP_URL: 'https://api.monetis.eu/v2' }, (L.w.h[app] || {}).env || {});
const dbHostOf = (L, app) => PJ.hostOf(PJ.appEnv(L, app).DB_HOST);
PJ.dbHostOf = dbHostOf;
function ipIn(ip, net, bits) {
  const n = s => s.split('.').reduce((a, x) => a * 256 + (+x), 0); if (!/^\d+\.\d+\.\d+\.\d+$/.test(ip) || !/^\d+\.\d+\.\d+\.\d+$/.test(net)) return false;
  const m = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0; return ((n(ip) & m) >>> 0) === ((n(net) & m) >>> 0);
}
PJ.ipIn = ipIn;
function hbaAllows(L, dbh, fromIp, user, db) {
  for (const ln of L.w.h[dbh].pg.hbaOn) {
    const f = ln.trim().split(/\s+/); if (!/^host/.test(f[0]) || f[0] === 'hostnossl') continue;
    const okDb = f[1] === 'all' || f[1].split(',').includes(db); const okU = f[2] === 'all' || f[2].split(',').includes(user);
    const [net, bits] = String(f[3]).split('/'); if (!okDb || !okU || !net || net.includes(':')) continue;
    if (ipIn(fromIp, net, +bits)) return f[4] === 'reject' ? null : f[4];
  }
  return null;
}
PJ.hbaAllows = hbaAllows;
// l'application peut-elle ouvrir une session ? null si oui, sinon le message d'erreur exact de libpq
PJ.appDbError = function (L, app) {
  const dbh = dbHostOf(L, app); if (!dbh) return `could not translate host name "${PJ.appEnv(L, app).DB_HOST}" to address: Name or service not known`;
  const H = L.w.h[dbh]; const tgt = `connection to server at "${dbh}.aurora.local" (${PJ.HOSTS[dbh].ip}), port 5432 failed`;
  if (!H.up) return `${tgt}: No route to host`;
  if (!H.pg.on) return `${tgt}: Connection refused`;
  const ip = PJ.HOSTS[app].ip;
  if (!hbaAllows(L, dbh, ip, 'billetterie', 'billetterie')) return `${tgt}: FATAL:  no pg_hba.conf entry for host "${ip}", user "billetterie", database "billetterie", SSL encryption`;
  if (!H.pg.roles.billetterie) return `${tgt}: FATAL:  password authentication failed for user "billetterie"`;
  const db = H.pg.dbs.billetterie; if (!db) return `${tgt}: FATAL:  database "billetterie" does not exist`;
  if (!db.n) return 'relation "evenement" does not exist';
  if (!db.ownOk) return 'permission denied for table evenement';
  return null;
};
function connect(L, app, kind) {
  const dbh = dbHostOf(L, app); if (!dbh || PJ.appDbError(L, app)) return false;
  const s = L.w.sess[dbh] || (L.w.sess[dbh] = []); if (s.some(x => x.host === app && x.kind === kind)) return true;
  s.push({ pid: L.w.seq++ % 30000 + 2000, app: kind === 'web' ? 'gunicorn' : 'worker', kind, host: app, from: PJ.HOSTS[app].ip, user: 'billetterie', ro: !!L.w.h[dbh].pg.dbs.billetterie.ro, at: L.w.t });
  return true;
}
PJ.connect = connect;
function disconnect(L, app, kind) { for (const k of Object.keys(L.w.sess)) L.w.sess[k] = L.w.sess[k].filter(x => !(x.host === app && (!kind || x.kind === kind))); }
PJ.writers = (L, dbh) => (L.w.sess[dbh] || []).filter(s => !s.reader && !s.ro);
PJ.terminate = function (L, dbh) {
  const killed = (L.w.sess[dbh] || []).slice(); L.w.sess[dbh] = [];
  for (const x of killed) if (x.host) log(L, x.host, x.kind === 'web' ? 'billetterie' : 'billetterie-worker', '[WARNING] psycopg.OperationalError: terminating connection due to administrator command - reconnexion', 4);
  const ro = !!(L.w.h[dbh].pg.dbs.billetterie || {}).ro;
  for (const x of killed) { if (x.reader) L.w.sess[dbh].push(Object.assign({}, x, { pid: L.w.seq++ % 30000 + 2000, ro, at: L.w.t })); else if (x.host && svcA(L, x.host, x.kind === 'web' ? 'billetterie' : 'billetterie-worker')) connect(L, x.host, x.kind); }
  return killed.length;
};
PJ.counts = (L, dbh, db = 'billetterie') => { const d = L.w.h[dbh].pg.dbs[db]; return d && d.n ? clone(d.n) : null; };

// ===================================================================== services systemd
const unitKey = u => { u = String(u || '').replace(/\.service$/, ''); return u === 'postgresql@16-main' ? 'postgresql' : u === 'sshd' ? 'ssh' : u; };
PJ.unitKey = unitKey;
function svcA(L, host, u) { const H = L.w.h[host]; if (!H || !H.up) return false; if (u === 'postgresql') return !!(H.pg && H.pg.on); if (u === 'ssh') return true; return !!(H.svc && H.svc[u] && H.svc[u].a); }
PJ.svcA = svcA;
PJ.svcE = (L, host, u) => { const H = L.w.h[host]; if (u === 'postgresql' || u === 'ssh') return true; return !!(H.svc && H.svc[u] && H.svc[u].e); };
PJ.hasUnit = (L, host, u) => { const H = L.w.h[host]; if (!H) return false; if (u === 'postgresql') return !!H.pg; if (u === 'ssh') return true; return !!(H.svc && H.svc[u]); };
function reconnectApps(L) { for (const app of ['bil-app01', 'bil-app11']) { if (svcA(L, app, 'billetterie')) connect(L, app, 'web'); if (svcA(L, app, 'billetterie-worker')) connect(L, app, 'worker'); } }
PJ.reconnectApps = reconnectApps;
PJ.svc = function (L, host, u, op) {
  const H = L.w.h[host]; u = unitKey(u);
  if (u === 'postgresql') {
    if (op === 'stop' && H.pg.on) { H.pg.on = false; L.w.sess[host] = []; log(L, host, 'systemd', 'Stopped postgresql@16-main.service - PostgreSQL Cluster 16-main.'); }
    if (op === 'start' || op === 'restart') { H.pg.on = true; H.pg.hbaOn = activeHba(H.pg.hba); if (op === 'restart') L.w.sess[host] = []; log(L, host, 'systemd', 'Started postgresql@16-main.service - PostgreSQL Cluster 16-main.'); reconnectApps(L); }
    if (op === 'reload') reloadHba(L, host);
    return;
  }
  if (u === 'ssh') return;
  const s = H.svc[u]; if (!s) return;
  const name = u.endsWith('.timer') ? u : u + '.service';
  if (op === 'enable') { s.e = true; return; } if (op === 'disable') { s.e = false; return; }
  if (op === 'stop') { if (!s.a) return; s.a = false; s.since = L.w.t; log(L, host, 'systemd', `Stopped ${name} - ${PJ.UNITS[u].d}.`); if (u === 'billetterie') disconnect(L, host, 'web'); if (u === 'billetterie-worker') disconnect(L, host, 'worker'); return; }
  if (op === 'reload' && u === 'nginx') { log(L, host, 'systemd', 'Reloaded nginx.service - A high performance web server and a reverse proxy server.'); return; }
  if (op === 'start' || op === 'restart' || op === 'reload') {
    if (op === 'restart' && s.a) { if (u === 'billetterie') disconnect(L, host, 'web'); if (u === 'billetterie-worker') disconnect(L, host, 'worker'); }
    if (op !== 'start' || !s.a) { s.a = true; s.since = L.w.t; log(L, host, 'systemd', `Started ${name} - ${PJ.UNITS[u].d}.`); }
    if (u === 'billetterie' || u === 'billetterie-worker') {
      const kind = u === 'billetterie' ? 'web' : 'worker'; const e = PJ.appDbError(L, host);
      if (e) log(L, host, u, `[ERROR] base de donnees : ${e}`, 3); else if (connect(L, host, kind)) log(L, host, u, kind === 'web' ? '[INFO] Listening at: unix:/run/billetterie/gunicorn.sock (8 workers)' : '[INFO] worker pret : files « relances » et « courriels »');
    }
  }
};
const HBA_RE = /^(local|host|hostssl|hostnossl)\s+(\S+)\s+(\S+)\s+(?:(\d+\.\d+\.\d+\.\d+\/\d{1,2}|::1\/128|samehost|samenet|all)\s+)?(trust|reject|scram-sha-256|md5|password|peer|ident|cert)\s*$/;
function activeHba(lines) { return lines.filter(l => l.trim() && !l.trim().startsWith('#')).filter(l => HBA_RE.test(l.trim())); }
PJ.hbaBad = lines => lines.map((l, i) => [l, i + 1]).filter(([l]) => l.trim() && !l.trim().startsWith('#') && !HBA_RE.test(l.trim()));
function reloadHba(L, host) {
  const pg = L.w.h[host].pg; const bad = PJ.hbaBad(pg.hba);
  log(L, host, 'postgresql', 'LOG:  received SIGHUP, reloading configuration files');
  if (bad.length) { for (const [l, n] of bad) log(L, host, 'postgresql', `LOG:  invalid connection type "${l.trim().split(/\s+/)[0]}" (line ${n} of configuration file "/etc/postgresql/16/main/pg_hba.conf")`, 3); log(L, host, 'postgresql', 'LOG:  pg_hba.conf was not reloaded', 3); return false; }
  pg.hbaOn = activeHba(pg.hba); reconnectApps(L); return true;
}
PJ.reloadHba = reloadHba;

// ===================================================================== DNS : zone faisant autorité (ns1 primaire, ns2 secondaire par NOTIFY/IXFR) et résolveur
PJ.rel = name => { name = String(name || '').toLowerCase().replace(/\.$/, ''); if (name === PJ.ZONE) return '@'; return name.endsWith('.' + PJ.ZONE) ? name.slice(0, -PJ.ZONE.length - 1) : null; };
PJ.auth = (L, name) => { const r = PJ.rel(name); if (r == null) return null; if (r === '@') return []; return clone(L.w.dns.rr[r] || []); };
PJ.pubShare = L => { const p = L.w.dns.pub; if (p.prev === p.cur) return 1; return Math.min(1, Math.max(0, (L.w.t - p.tc) / Math.max(1, p.ttl))); }; // part du public déjà sur pub.cur
PJ.dnsApply = function (L, ops) { // ops : [{op:'add'|'del', name, ttl, a}] — appliqué atomiquement, série incrémentée (serial-update-method increment)
  const rr = L.w.dns.rr; const before = clone(rr.billetterie || []);
  for (const o of ops) {
    const r = PJ.rel(o.name); if (r == null || r === '@') continue;
    if (o.op === 'del') { if (!o.a) delete rr[r]; else { rr[r] = (rr[r] || []).filter(x => x.a !== o.a); if (!rr[r].length) delete rr[r]; } }
    if (o.op === 'add') { const cur = rr[r] || []; if (!cur.some(x => x.a === o.a)) cur.push({ ttl: o.ttl, a: o.a }); cur.forEach(x => { x.ttl = o.ttl; }); rr[r] = cur; }
  }
  L.w.dns.serial++; L.w.dns.hist.push({ t: L.w.t, serial: L.w.dns.serial, rr: clone(rr) });
  if (L.w.dns.hist.length > 40) L.w.dns.hist.splice(0, L.w.dns.hist.length - 40);
  const after = rr.billetterie || [];
  if (!eq(before.map(x => x.a), after.map(x => x.a))) { // le public suit au rythme de l'expiration des caches (TTL en vigueur avant la modification)
    const pub = L.w.dns.pub; pub.prev = PJ.pubShare(L) >= 0.5 ? pub.cur : pub.prev; pub.cur = after.length ? after[0].a : null; pub.tc = L.w.t; pub.ttl = before.length ? before[0].ttl : 300;
  }
};
PJ.resolve = function (L, name, server = PJ.IP.res) {
  name = String(name).toLowerCase().replace(/\.$/, '');
  if (server === PJ.IP.ns1 || server === PJ.IP.ns2) { const a = PJ.auth(L, name); return a == null ? { refused: true } : { rr: a, ttlLeft: a.length ? a[0].ttl : 0, aa: true, nx: !a.length && PJ.rel(name) !== '@' }; }
  if (PJ.rel(name) == null) { const ext = { 'api.monetis.eu': [{ ttl: 60, a: PJ.IP.psp }], 'deb.debian.org': [{ ttl: 300, a: '151.101.130.132' }] }; return ext[name] ? { rr: ext[name], ttlLeft: ext[name][0].ttl } : { nx: true, rr: [] }; }
  const C = L.w.cache[server] || (L.w.cache[server] = {}); let e = C[name];
  // cache « chaud » : la supervision interroge le résolveur en continu, l'entrée est rafraîchie à chaque expiration avec la zone de ce moment-là
  for (let k = 0; e && e.rr[0] && L.w.t >= e.at + e.rr[0].ttl && k < 400; k++) { const tr = e.at + e.rr[0].ttl; const rr = PJ.authAt(L, name, tr); if (!rr || !rr.length) { e = null; break; } e = C[name] = { rr, at: tr }; }
  if (e && e.rr[0] && L.w.t < e.at + e.rr[0].ttl) return { rr: clone(e.rr), ttlLeft: Math.max(0, Math.floor(e.at + e.rr[0].ttl - L.w.t)), cached: true };
  const a = PJ.auth(L, name); if (!a || !a.length) return { nx: true, rr: [] };
  C[name] = { rr: a, at: L.w.t }; return { rr: clone(a), ttlLeft: a[0].ttl };
};
PJ.authAt = (L, name, t) => { const r = PJ.rel(name); if (r == null || r === '@') return null; const h = L.w.dns.hist.filter(x => x.t <= t).pop(); const rr = h ? h.rr : L.w.dns.hist.length ? L.w.dns.init : L.w.dns.rr; return clone(rr[r] || []); };
PJ.siteOfIp = ip => ip === PJ.IP.old ? 'bil-app01' : ip === PJ.IP.neu ? 'bil-app11' : null;

// ===================================================================== HTTP (nginx + application + prestataire de paiement Monetis)
PJ.pspPing = function (L, from, token) {
  const src = PJ.HOSTS[from].out || PJ.HOSTS[from].ip;
  if (token !== PJ.TOKEN) return { code: 401, body: '{"error":"invalid_token","message":"Bearer token missing or invalid"}' };
  if (!L.w.psp.allow.includes(src)) return { code: 403, body: `{"error":"source_ip_not_allowed","source_ip":"${src}","merchant":"AUR001"}` };
  return { code: 200, body: `{"merchant":"AUR001","source_ip":"${src}","allowlisted":true,"mode":"live"}` };
};
const page = t => `<!doctype html>\n<html lang="fr">\n<head><meta charset="utf-8"><title>${t}</title></head>\n<body>…</body>\n</html>`;
PJ.http = function (L, q) { // q : { from, method, ip (résolue), host, path, token }
  const r = { code: 0, h: [], body: '', served: null };
  if (q.host === 'api.monetis.eu') {
    const j = [['content-type', 'application/json']];
    if (q.path === '/v2/health') { ev(L, 'pspHealth', { from: q.from }); L.w.meas.pspHealth = L.w.t; return Object.assign(r, { code: 200, h: j, body: '{"status":"up","region":"eu-west-3"}' }); }
    if (/^\/v2\/merchants\/AUR001\/ping/.test(q.path)) { const p = PJ.pspPing(L, q.from, q.token); if (p.code !== 401) { ev(L, 'pspping', { from: q.from, code: p.code }); if (p.code === 200 && PJ.HOSTS[q.from].role === 'app') L.w.meas.pspAuth = { t: L.w.t, from: q.from }; } return Object.assign(r, { code: p.code, h: j, body: p.body }); }
    return Object.assign(r, { code: 404, h: j, body: '{"error":"not_found"}' });
  }
  const site = PJ.siteOfIp(q.ip) || (q.host === 'localhost' && PJ.HOSTS[q.from].role === 'app' ? q.from : null);
  if (!site) return Object.assign(r, { err: 7 });
  const S = L.w.h[site]; r.served = site;
  if (!S.up || !svcA(L, site, 'nginx')) return Object.assign(r, { err: 7 });
  const admin = /^10\.0\.0\./.test(PJ.HOSTS[q.from].ip) || q.from === site; // geo $recette : réseau d'administration exempté de la page de maintenance
  const base = [['server', 'nginx'], ['date', TM.http(L.w.t)], ['x-served-by', site]];
  if (S.maint && !admin) return Object.assign(r, { code: 503, h: base.concat([['content-type', 'text/html; charset=utf-8'], ['retry-after', '3600'], ['x-maintenance', 'on']]), body: page('Billetterie Aurora — maintenance en cours') });
  if (S.maint) base.push(['x-maintenance', 'bypass']);
  if (!svcA(L, site, 'billetterie')) { log(L, site, 'nginx', `[error] connect() to unix:/run/billetterie/gunicorn.sock failed (111: Connection refused) while connecting to upstream, request: "${q.method} ${q.path} HTTP/2.0"`, 3); ev(L, 'http', { from: q.from, site, path: q.path, code: 502 }); return Object.assign(r, { code: 502, h: base.concat([['content-type', 'text/html']]), body: '<html>\n<head><title>502 Bad Gateway</title></head>\n<body>\n<center><h1>502 Bad Gateway</h1></center>\n<hr><center>nginx</center>\n</body>\n</html>' }); }
  const json = base.concat([['content-type', 'application/json']]);
  const dberr = PJ.appDbError(L, site);
  if (q.method === 'GET' && (q.path === '/' || q.path === '/index.html')) { ev(L, 'http', { from: q.from, site, path: '/', code: 200 }); return Object.assign(r, { code: 200, h: base.concat([['content-type', 'text/html; charset=utf-8']]), body: page('Billetterie Aurora — saison 2026-2027') }); }
  if (q.method === 'GET' && /^\/healthz/.test(q.path)) {
    const full = /full=1/.test(q.path); const o = { status: dberr ? 'degraded' : 'ok', db: dberr ? 'error: ' + dberr.split('failed: ').slice(-1)[0].replace(/^FATAL:\s+/, '') : 'ok', version: '4.12.3', host: site };
    if (full) { const p = PJ.pspPing(L, site, PJ.TOKEN); o.psp = p.code === 200 ? 'ok' : `refused (${p.code} source_ip_not_allowed)`; o.media = PJ.mediaN(S.media) > 0 ? 'ok' : 'empty'; if (p.code !== 200) o.status = 'degraded'; ev(L, 'pspping', { from: site, code: p.code, via: 'healthz' }); if (p.code === 200) L.w.meas.pspAuth = { t: L.w.t, from: site }; }
    const code = o.status === 'ok' ? 200 : 503; ev(L, 'http', { from: q.from, site, path: '/healthz', code, full, ip: q.ip });
    return Object.assign(r, { code, h: json, body: JSON.stringify(o) });
  }
  if (q.method === 'GET' && q.path === '/api/v1/evenements') { if (dberr) return Object.assign(r, { code: 500, h: json, body: '{"error":"db_unavailable"}' }); ev(L, 'http', { from: q.from, site, path: q.path, code: 200 }); return Object.assign(r, { code: 200, h: json, body: '[{"code":"AUR-OLY-2027","date":"2027-01-23T20:45:00+01:00","dispo":2184},{"code":"AUR-NIM-2027","date":"2027-01-30T18:00:00+01:00","dispo":5320},{"code":"AUR-TEST","date":"2027-12-31T23:00:00+01:00","dispo":99}]' }); }
  if (q.method === 'POST' && q.path === '/api/v1/commandes') { const res = PJ.order(L, site, true); ev(L, 'achat', { from: q.from, site, code: res.code }); return Object.assign(r, { code: res.code, h: json, body: res.body }); }
  if (q.method === 'POST') return Object.assign(r, { code: 405, h: json, body: '{"error":"method_not_allowed"}' });
  return Object.assign(r, { code: 404, h: base.concat([['content-type', 'text/html']]), body: '<html>\n<head><title>404 Not Found</title></head>\n<body>\n<center><h1>404 Not Found</h1></center>\n<hr><center>nginx</center>\n</body>\n</html>' });
};
// une commande sur un site : base joignable, session en écriture, paiement autorisé ; écrit la commande et les billets PDF
PJ.order = function (L, site, test) {
  const e = PJ.appDbError(L, site); const dbh = dbHostOf(L, site); const u = 'billetterie';
  if (e) { log(L, site, u, `[ERROR] POST /api/v1/commandes - ${e}`, 3); return { code: 500, body: '{"error":"db_unavailable"}' }; }
  connect(L, site, 'web'); const s = (L.w.sess[dbh] || []).find(x => x.host === site && x.kind === 'web');
  if (!s || s.ro) { log(L, site, u, '[ERROR] POST /api/v1/commandes - psycopg.errors.ReadOnlySqlTransaction: cannot execute INSERT in a read-only transaction', 3); return { code: 500, body: '{"error":"db_read_only","detail":"cannot execute INSERT in a read-only transaction"}' }; }
  const p = PJ.pspPing(L, site, PJ.TOKEN);
  if (p.code !== 200) { log(L, site, u, `[ERROR] POST /api/v1/commandes - paiement refuse par Monetis : HTTP 403 Forbidden {"error":"source_ip_not_allowed","source_ip":"${PJ.HOSTS[site].out}"}`, 3); return { code: 502, body: `{"error":"psp_rejected","detail":"HTTP 403 Forbidden from api.monetis.eu (source_ip_not_allowed: ${PJ.HOSTS[site].out})"}` }; }
  const n = L.w.h[dbh].pg.dbs.billetterie.n; n.commande++; n.billet += 2; n.paiement++; L.w.acc.client += 0.17; if (L.w.acc.client >= 1) { n.client++; L.w.acc.client -= 1; }
  L.w.h[site].media.add += 2; L.w.stats.served[site] = (L.w.stats.served[site] || 0) + 1; L.w.lastWrite[dbh] = L.w.t;
  const id = 'C-' + (n.commande + 412);
  if (test) log(L, site, u, `[INFO] POST /api/v1/commandes 201 - commande ${id} AUR-TEST x1, paiement Monetis autorise (achat de recette)`);
  return { code: 201, body: `{"commande":"${id}","evenement":"AUR-TEST","quantite":1,"montant":"1.00","statut":"payee"}` };
};

// ===================================================================== médias (/srv/billetterie/media)
PJ.mediaN = m => m.base + m.add - m.del;
PJ.mediaSame = (L, src, dst) => { const S = L.w.h[src].media, T = L.w.h[dst].media; return !!T.s && T.s.add === S.add && T.s.del === S.del && T.s.base === S.base && !T.extra && !T.nested && T.ownOk && PJ.mediaN(T) === PJ.mediaN(S); };
PJ.mediaRsync = function (L, src, dst, o) { // o : { del, owner, dry, nested }
  const S = L.w.h[src].media, T = L.w.h[dst].media; const AVG = 341000;
  if (o.nested) { const st = { created: PJ.mediaN(S) + 1, deleted: 0, total: PJ.mediaN(S), bytes: PJ.mediaN(S) * AVG, full: true }; if (!o.dry) T.nested = true; return st; }
  const fresh = !T.s || T.s.base !== S.base;
  const created = fresh ? PJ.mediaN(S) : Math.max(0, S.add - T.s.add);
  const pending = fresh ? 0 : Math.max(0, S.del - T.s.del) + (T.extra || 0);
  const st = { created, deleted: o.del ? pending : 0, total: PJ.mediaN(S), bytes: created * AVG, full: fresh, kept: o.del ? 0 : pending };
  if (o.dry) return st;
  if (fresh) { T.base = S.base; T.add = S.add; T.del = S.del; T.extra = 0; }
  else { T.extra = o.del ? 0 : pending; T.add = S.add; T.del = S.del; }
  T.s = { base: S.base, add: S.add, del: S.del }; T.ownOk = !!o.owner; return st;
};
PJ.mediaFiles = (L, h) => { const m = L.w.h[h].media; return m ? PJ.mediaN(m) + (m.extra || 0) : 0; };

// ===================================================================== pg_dump / pg_restore : durées réalistes (base de 11 Go)
PJ.isNight = t => { const h = TM.hour(t); return h >= 22 || h < 7; };
PJ.dumpSec = t => 60 * (PJ.isNight(t) ? 11 : 13) + 23;
PJ.restoreSec = j => Math.round(60 * (({ 1: 24, 2: 14, 3: 11, 4: 9 })[j] || 8.5)) + 17;

// ===================================================================== horloge et trafic public
PJ.rate = t => { const h = TM.hour(t); return h >= 23 || h < 7 ? 0.3 : h < 9 ? 0.6 : h < 19 ? 1.1 : 0.8; }; // commandes par minute
PJ.advance = function (L, sec) {
  const w = L.w; let left = Math.max(0, sec);
  while (left > 0) {
    const dt = Math.min(60, left); left -= dt; const t1 = w.t + dt; const min = dt / 60;
    w.acc.orders += PJ.rate(w.t) * min;
    while (w.acc.orders >= 1) {
      w.acc.orders -= 1; const sh = PJ.pubShare(L); const ip = (w.orders++ % 100) / 100 < sh ? w.dns.pub.cur : w.dns.pub.prev; const site = PJ.siteOfIp(ip);
      if (!site || !w.h[site].up || !svcA(L, site, 'nginx') || w.h[site].maint || !svcA(L, site, 'billetterie')) { w.stats.refused++; continue; }
      if (PJ.order(L, site, false).code !== 201) w.stats.refused++;
    }
    for (const app of ['bil-app01', 'bil-app11']) {
      if (!svcA(L, app, 'billetterie-worker')) continue; const dbh = dbHostOf(L, app); const s = (w.sess[dbh] || []).find(x => x.host === app && x.kind === 'worker');
      if (s && !s.ro) { w.acc.worker += 0.25 * min; while (w.acc.worker >= 1) { w.acc.worker -= 1; w.h[dbh].pg.dbs.billetterie.n.relance++; w.lastWrite[dbh] = w.t; } }
      else if (s && s.ro && Math.floor(t1 / 600) !== Math.floor(w.t / 600)) log(L, app, 'billetterie-worker', '[ERROR] psycopg.errors.ReadOnlySqlTransaction: cannot execute UPDATE in a read-only transaction', 3);
    }
    if (Math.floor(t1 / 300) !== Math.floor(w.t / 300)) for (const app of ['bil-app01', 'bil-app11']) {
      if (!svcA(L, app, 'billetterie-export.timer')) continue; const dbh = dbHostOf(L, app); const e = PJ.appDbError(L, app);
      const prev = w.t; w.t = t1;
      if (e) log(L, app, 'billetterie-export', `[ERROR] export interrompu : ${e}`, 3);
      else if (w.h[dbh].pg.dbs.billetterie.ro) log(L, app, 'billetterie-export', '[ERROR] psycopg.errors.ReadOnlySqlTransaction: cannot execute INSERT in a read-only transaction', 3);
      else { w.h[dbh].pg.dbs.billetterie.n.export_log++; w.lastWrite[dbh] = t1; if (Math.floor(t1 / 3600) !== Math.floor((t1 - 300) / 3600)) log(L, app, 'billetterie-export', '[INFO] export SFTP vers srv-turnstile01 : codes-barres a jour'); }
      w.t = prev;
    }
    w.t = t1;
  }
  PJ.after(L);
};
// repères d'état horodatés (retour arrière achevé, réouverture), recalculés après chaque action
PJ.rollbackDone = L => {
  const w = L.w; const rr = w.dns.rr.billetterie || []; const db = w.h['bil-db01'].pg.dbs.billetterie;
  return rr.length === 1 && rr[0].a === PJ.IP.old && !db.ro && !w.h['bil-app01'].maint && PJ.APP_UNITS.every(u => svcA(L, 'bil-app01', u)) && !PJ.APP_UNITS.some(u => svcA(L, 'bil-app11', u)) && PJ.writers(L, 'bil-db01').length >= 1;
};
PJ.after = function (L) {
  const w = L.w; w.mark = w.mark || {};
  if (w.phase === 'rollback' && !w.mark.rb && PJ.rollbackDone(L)) w.mark.rb = w.t;
  if (w.phase === 'night2' && !w.mark.open && !w.h['bil-app11'].maint) w.mark.open = w.t;
};

// ===================================================================== outil « Projets IT » : référentiels du projet BIL-DC
PJ.PEOPLE = [
  ['karim', 'Karim', 'DSI, sponsor du projet'], ['moi', 'Toi', 'Responsable infrastructure, chef de projet'], ['quentin', 'Quentin', 'Administrateur systèmes'],
  ['sofiane', 'Sofiane', 'Administrateur bases de données et réseau'], ['lea', 'Léa', 'Service Desk, pilote de la recette'], ['thomas', 'Thomas', 'Responsable commercial, propriétaire métier de la billetterie'],
  ['ondalis', 'Ondalis', 'Hébergeur, prestataire'],
];
PJ.who = id => (PJ.PEOPLE.find(p => p[0] === id) || [id, id])[1];
PJ.OBJ = [
  ['O1', 'Transférer la billetterie (application, base, médias) au datacenter Ondalis avant le 31 janvier 2027', true],
  ['O2', 'Limiter l\'interruption de la vente en ligne à 4 heures au plus, de nuit, hors veille de match', true],
  ['O3', 'Ne perdre aucune commande : comptages identiques entre source et cible avant toute réouverture', true],
  ['O4', 'Moderniser l\'infrastructure de la billetterie', false, 'Aucun résultat observable ni échéance : impossible de dire un jour « c\'est atteint ».'],
  ['O5', 'Améliorer nettement les performances du site', false, 'Ni mesure de départ, ni cible chiffrée : c\'est une intention, pas un objectif.'],
  ['O6', 'Profiter du déménagement pour passer à PostgreSQL 17 et refondre le site', false, 'Deux changements de plus dans la même nuit : chaque incident devient impossible à attribuer.'],
];
PJ.SCOPE = [
  ['P1', 'Serveurs applicatifs et base PostgreSQL de la billetterie', 'in'],
  ['P2', 'Médias de la billetterie (billets PDF, visuels des matchs)', 'in'],
  ['P3', 'Flux d\'export des billets vers le contrôle d\'accès du stade', 'in'],
  ['P4', 'Déclaration de la nouvelle adresse sortante au prestataire de paiement', 'in'],
  ['P5', 'Repointage de l\'outil de statistiques (Metabase) vers la nouvelle base', 'in'],
  ['P6', 'Refonte graphique du site de billetterie', 'out'],
  ['P7', 'Montée de version majeure de PostgreSQL', 'out'],
  ['P8', 'Messagerie de l\'entreprise', 'out'],
  ['P9', 'Démontage physique de la salle technique du stade (projet travaux)', 'out'],
];
PJ.ACTS = [
  ['A1', 'Valider la note de cadrage'], ['A2', 'Piloter planning, risques et budget'], ['A3', 'Installer l\'infrastructure cible'], ['A4', 'Migrer la base de données'],
  ['A5', 'Prononcer la recette fonctionnelle'], ['A6', 'Décider du GO/NO-GO'], ['A7', 'Informer les clients'],
];
PJ.SH_POOL = [
  ['monetis', 'Monetis', 'Prestataire de paiement en ligne', true, 'forte', 'faible'],
  ['acces', 'Accès Stade', 'Prestataire du contrôle d\'accès (tourniquets)', true, 'forte', 'fort'],
  ['clients', 'Clients et abonnés', 'Acheteurs de billets en ligne', true, 'faible', 'fort'],
  ['claire', 'Claire', 'Directrice administrative et financière', true, 'forte', 'faible'],
  ['mail', 'Prestataire de messagerie', 'Hébergeur des boîtes aux lettres d\'Aurora', false, '', '', 'La messagerie n\'est pas touchée par ce projet : l\'ajouter brouille le registre.'],
  ['agence', 'Agence événementielle', 'Organisation des animations d\'avant-match', false, '', '', 'Aucun lien avec la billetterie en ligne ni avec la nuit de bascule.'],
];
PJ.STRATS = ['Gérer étroitement', 'Satisfaire', 'Informer', 'Surveiller'];
PJ.mendelow = (inf, int) => inf === 'forte' ? (int === 'fort' ? 'Gérer étroitement' : 'Satisfaire') : (int === 'fort' ? 'Informer' : 'Surveiller');

// ---------------------------------------------------------------- planning (jours ouvrés depuis le lundi 7 décembre 2026)
PJ.PLAN_START = '2026-12-07';
PJ.HOLIDAYS = ['2026-12-25', '2027-01-01'];
PJ.TASKS = [
  ['T1', 'Note de cadrage validée', 'Pilotage', 0, []],
  ['T2', 'Inventaire des dépendances', 'Pilotage', 3, ['T1']],
  ['T3', 'Commande et livraison des VM chez Ondalis', 'Infrastructure', 15, ['T1'], 'Délai contractuel de l\'hébergeur : non compressible.'],
  ['T4', 'Installation du socle (Debian, PostgreSQL 16, nginx)', 'Infrastructure', 3, ['T3']],
  ['T5', 'Ouverture des flux réseau et déclaration au prestataire de paiement', 'Infrastructure', 4, ['T4']],
  ['T6', 'Pré-synchronisation des médias', 'Migration', 1, ['T4', 'T5', 'T7']],
  ['T7', 'Répétition générale chronométrée', 'Migration', 1, ['T6']],
  ['T8', 'Runbook et plan de retour arrière', 'Migration', 2, ['T2']],
  ['T9', 'Plan de communication', 'Pilotage', 1, ['T1']],
  ['T10', 'Comité GO/NO-GO', 'Bascule', 0, ['T8', 'T9']],
  ['T11', 'Nuit de bascule', 'Bascule', 0, ['T10']],
  ['T12', 'Hypercare (surveillance renforcée)', 'Bascule', 10, ['T11']],
  ['T13', 'Bilan et clôture', 'Pilotage', 1, ['T12']],
];
PJ.MATCHES = ['2027-01-23', '2027-01-30'];
PJ.SATURDAYS = ['2027-01-16', '2027-01-23', '2027-01-30'];
function isoAdd(s, k) { const d = new Date(Date.parse(s + 'T00:00:00Z') + k * 864e5); return d.toISOString().slice(0, 10); }
PJ.isoAdd = isoAdd;
PJ.workday = k => { let d = PJ.PLAN_START, n = 0; for (;;) { const dow = new Date(d + 'T00:00:00Z').getUTCDay(); if (dow !== 0 && dow !== 6 && !PJ.HOLIDAYS.includes(d)) { if (n === k) return d; n++; } d = isoAdd(d, 1); } };
PJ.cpm = function (tasks) { // méthode du chemin critique : dates au plus tôt / au plus tard, marges totales
  const by = {}; tasks.forEach(t => { by[t.id] = t; });
  const indeg = {}, succ = {}; tasks.forEach(t => { indeg[t.id] = 0; succ[t.id] = []; });
  tasks.forEach(t => t.deps.forEach(d => { if (by[d]) { indeg[t.id]++; succ[d].push(t.id); } }));
  const order = [], q = tasks.filter(t => !indeg[t.id]).map(t => t.id);
  while (q.length) { const id = q.shift(); order.push(id); for (const s of succ[id]) if (--indeg[s] === 0) q.push(s); }
  if (order.length < tasks.length) { // cycle : on le décrit
    const left = tasks.filter(t => !order.includes(t.id)).map(t => t.id); const cyc = [];
    let cur = left[0]; const seen = new Set();
    while (cur && !seen.has(cur)) { seen.add(cur); cyc.push(cur); cur = by[cur].deps.find(d => left.includes(d)); }
    if (cur) cyc.push(cur);
    return { cycle: cyc.slice(cyc.indexOf(cur)) };
  }
  const es = {}, ef = {}; for (const id of order) { const t = by[id]; es[id] = Math.max(0, ...t.deps.filter(d => by[d]).map(d => ef[d])); ef[id] = es[id] + t.d; }
  const end = Math.max(...order.map(id => ef[id])); const lf = {}, ls = {};
  for (const id of order.slice().reverse()) { lf[id] = Math.min(end, ...succ[id].map(s => ls[s])); ls[id] = lf[id] - by[id].d; }
  const out = {}; for (const id of order) { const t = by[id]; const fl = ls[id] - es[id];
    out[id] = { es: es[id], ef: ef[id], ls: ls[id], lf: lf[id], fl, crit: fl === 0, start: PJ.workday(es[id]), end: t.d ? PJ.workday(ef[id] - 1) : (es[id] ? PJ.workday(es[id] - 1) : PJ.PLAN_START) }; }
  return { r: out, end, order };
};
PJ.plan = L => PJ.cpm(L.pj.plan.tasks);

// ---------------------------------------------------------------- registre des risques
PJ.RISKS = [
  ['R1', 'Retard de livraison des VM par l\'hébergeur', 3, 4, 'Réduire', 'Commande dès la validation du cadrage, pénalités de retard au contrat', 'moi',
    [['Commande dès la validation du cadrage, pénalités de retard au contrat', true], ['Attendre la livraison et décaler la bascule si besoin', false]]],
  ['R2', 'Restauration de la base plus longue que la fenêtre de bascule', 3, 5, 'Accepter', '', '',
    [['Répétition générale chronométrée, restauration parallèle, heure limite de décision', true], ['Prévoir de finir la restauration le lendemain matin', false], ['Demander à l\'équipe de travailler plus vite cette nuit-là', false]]],
  ['R3', 'Perte de commandes pendant la synchronisation finale', 2, 5, 'Réduire', 'Gel des écritures et comptages croisés avant réouverture', 'sofiane',
    [['Gel des écritures et comptages croisés avant réouverture', true], ['Synchroniser deux fois pour être sûr', false]]],
  ['R4', 'Flux tiers non testés (paiement, contrôle d\'accès)', 2, 4, 'Réduire', 'Tester les flux sortants depuis la cible avant la bascule', 'quentin',
    [['Tester les flux sortants depuis la cible avant la bascule', true], ['Faire confiance à la matrice de flux du prestataire', false]]],
  ['R5', 'Absence d\'un intervenant clé la nuit de bascule', 2, 3, 'Accepter', 'Suppléant désigné et runbook détaillé', 'moi',
    [['Suppléant désigné et runbook détaillé', true], ['Aucune parade', false]]],
  ['R6', 'Bascule programmée la veille d\'un match (pic de ventes)', 3, 5, 'Éviter', '', 'moi',
    [['Créneaux de bascule verrouillés hors veille de match', true], ['Basculer quand même et renforcer le Service Desk', false]]],
  ['R7', 'Caches DNS : clients encore dirigés vers l\'ancien site après la bascule', 4, 3, 'Réduire', '', '',
    [['TTL abaissé à 300 s au moins une journée avant la bascule', true], ['Demander aux clients de vider leur cache', false], ['Passer le TTL à 0 la nuit même', false]]],
];
PJ.score = r => r.p * r.i;
PJ.level = s => s >= 15 ? 'critique' : s >= 12 ? 'élevé' : s >= 6 ? 'modéré' : 'faible';

// ---------------------------------------------------------------- budget et charge (euros HT)
PJ.LOTS = [
  ['L1', 'Pilotage du projet', 4500, 3150, 1350, 'Reste 3 jours de pilotage interne (450 €/j).', 1350],
  ['L2', 'Infrastructure cible (VM Ondalis)', 14000, 9800, 4200, 'Reste la mise en service forfaitaire d\'Ondalis : 4 200 €.', 4200],
  ['L3', 'Migration et répétitions', 11500, 8900, 2600, 'Ondalis déclare 6 jours d\'ingénieur restants (780 €/j), répétition comprise.', 4680],
  ['L4', 'Bascule et hypercare', 8000, 0, 8000, '10 jours internes (450 €/j), 2 nuits d\'astreinte Ondalis (780 € chacune), supervision renforcée forfaitaire 2 840 €.', 8900],
];
PJ.BUDGET = 38000; PJ.PROV = 3800;
PJ.ARBS = [
  ['prov', 'Mobiliser la provision pour risques à hauteur du dépassement', true],
  ['cut', 'Supprimer la seconde répétition pour rester dans le budget initial', false],
  ['hyper', 'Réduire l\'hypercare de 10 à 3 jours', false],
  ['daf', 'Demander un budget complémentaire à la DAF', false],
];

// ---------------------------------------------------------------- runbook de la nuit de bascule (départ 22 h 30)
PJ.RB = [
  ['S1', 'Comité GO/NO-GO n°1 : critères de départ', 15, 'karim', 'Décision GO consignée dans l\'outil', 'gonogo'],
  ['S2', 'Page de maintenance sur la source et message aux clients', 10, 'quentin', 'Le public reçoit 503 et la page de maintenance', 'step'],
  ['S3', 'Arrêt de billetterie, du worker et du timer d\'export sur la source', 10, '', 'systemctl is-active renvoie inactive pour les 3 unités', 'step'],
  ['S4', 'Base source en lecture seule, contrôle des sessions', 10, 'sofiane', 'Aucune session applicative en écriture dans pg_stat_activity', 'step'],
  ['S5', 'Instantanés des VM 121 et 122', 10, '', 'qm listsnapshot montre avant_bascule', 'step'],
  ['S6', 'Synchronisation finale des médias (rsync --delete)', 15, 'quentin', 'Nombre de fichiers identique des deux côtés', 'step'],
  ['S7', 'Export de la base (pg_dump -Fc)', 5, 'sofiane', 'Fichier d\'export complet, empreinte relevée', 'step'],
  ['S8', 'Transfert de l\'export et contrôle d\'empreinte', 10, 'sofiane', 'sha256sum identique sur bil-db01 et bil-db11', 'step'],
  ['S9', 'Restauration sur la cible (pg_restore -j 4)', 5, 'sofiane', 'pg_restore terminé sans erreur', 'step'],
  ['S10', 'Statistiques et comptages croisés', 20, 'sofiane', '', 'step'],
  ['S11', 'Démarrage de la cible et tests techniques (curl --resolve)', 30, 'quentin', '/healthz renvoie 200 depuis bil-app11', 'step'],
  ['S12', 'Bascule DNS et attente de l\'expiration du TTL', 20, 'quentin', 'dig sur ns1 et ns2 renvoie 198.51.100.20', 'step'],
  ['S13', 'Recette fonctionnelle (parcours critiques)', 75, 'lea', '', 'step'],
  ['S14', 'Comité GO/NO-GO n°2 : ouverture', 15, 'karim', 'Décision d\'ouverture consignée', 'gonogo'],
  ['S15', 'Réouverture des ventes (levée de la maintenance sur la cible)', 10, 'quentin', 'Le public reçoit 200, servi par bil-app11', 'step'],
  ['S16', 'Surveillance renforcée et communication de fin', 60, 'lea', 'Aucune alerte, message de fin publié', 'step'],
];
PJ.RB_START = 22 * 60 + 30;
PJ.BACK = [
  ['B1', 'Arrêter billetterie, worker et export sur la cible', 5],
  ['B2', 'Remettre l\'enregistrement DNS sur 203.0.113.20 (TTL 300)', 10],
  ['B3', 'Repasser la base source en lecture-écriture', 5],
  ['B4', 'Redémarrer les services de la source', 5],
  ['B5', 'Lever la page de maintenance de la source', 5],
  ['B6', 'Vérifier (dig, curl, achat test) et informer le comité', 10],
];
PJ.TRIGS = [
  ['T1', 'Écart de comptage entre source et cible', true], ['T2', 'Recette KO sur un parcours critique (achat, paiement, contrôle d\'accès)', true],
  ['T3', 'Heure limite de décision atteinte sans GO d\'ouverture', true], ['T4', 'Avertissement isolé dans un journal, sans impact constaté', false],
  ['T5', 'Un intervenant préfère attendre le lendemain', false],
];
PJ.COMM_OPTS = {
  aud: ['Clients et abonnés', 'Service Desk', 'Comité de pilotage', 'Partenaires (Monetis, Accès Stade)', 'Tous les salariés'],
  canal: ['Bandeau du site et e-mail aux clients', 'Réunion de briefing et fiche réflexe', 'Pont téléphonique et messagerie d\'équipe', 'E-mail et ticket chez le partenaire', 'Réseaux sociaux du club'],
  when: ['J-7', 'J-5', 'J-1', 'Pendant la nuit, toutes les heures', 'À la réouverture'],
};
PJ.COMM = [
  ['m1', 'La billetterie en ligne sera fermée la nuit du {n} de 23 h à 3 h', ['Clients et abonnés'], ['Bandeau du site et e-mail aux clients'], ['J-7']],
  ['m2', 'Fiche réflexe : réponse type aux clients, escalade, numéro d\'astreinte', ['Service Desk'], ['Réunion de briefing et fiche réflexe'], ['J-1']],
  ['m3', 'Point d\'étape : étape en cours, écart au runbook, décision attendue', ['Comité de pilotage'], ['Pont téléphonique et messagerie d\'équipe'], ['Pendant la nuit, toutes les heures']],
  ['m4', 'Nouvelle adresse IP sortante 198.51.100.21 et fenêtre de bascule', ['Partenaires (Monetis, Accès Stade)'], ['E-mail et ticket chez le partenaire'], ['J-5']],
  ['m5', 'La billetterie en ligne est de nouveau ouverte', ['Clients et abonnés'], ['Réseaux sociaux du club', 'Bandeau du site et e-mail aux clients'], ['À la réouverture']],
];
PJ.GOCRIT = [
  ['C1', 'Répétition générale réussie, durées mesurées reportées au runbook'], ['C2', 'Plan de retour arrière écrit et testé'],
  ['C3', 'Flux sortants testés depuis la cible (paiement, contrôle d\'accès)'], ['C4', 'Équipe de nuit confirmée (Quentin, Sofiane, Léa, astreinte Ondalis)'],
  ['C5', 'Communication clients, Service Desk et partenaires planifiée'], ['C6', 'Aucun match à domicile dans les 48 heures'],
  ['C7', 'Appel authentifié au prestataire de paiement depuis bil-app11 : adresse autorisée'],
];
PJ.CASES = [
  ['RC1', 'Accueil et liste des matchs', 'critique'], ['RC2', 'Achat d\'un billet avec paiement par carte', 'critique'], ['RC3', 'Courriel de confirmation et billet PDF', 'majeur'],
  ['RC4', 'Billet reconnu par le contrôle d\'accès (export)', 'critique'], ['RC5', 'Espace abonné : historique des commandes', 'majeur'], ['RC6', 'Back-office : remboursement', 'mineur'],
  ['RC7', 'Statistiques de ventes (Metabase)', 'mineur'],
];
PJ.LESSONS = [
  ['E1', 'Tester les flux tiers par un appel authentifié de bout en bout, pas par un simple point de santé', true, 'flux'],
  ['E2', 'La répétition chronométrée a donné des durées réalistes au runbook', true, 'méthode'],
  ['E3', 'L\'heure limite de décision a permis un retour arrière serein, bien avant le point de non-retour', true, 'décision'],
  ['E4', 'Le risque « flux tiers » était identifié mais sous-coté : réévaluer les risques à chaque jalon', true, 'risques'],
  ['E5', 'Abaisser le TTL plusieurs jours avant : le retour DNS a pris cinq minutes, pas une heure', true, 'technique'],
  ['E6', 'Sofiane aurait dû penser à la liste blanche du prestataire', false, 'blâme'],
  ['E7', 'La prochaine fois, corriger en direct plutôt que revenir en arrière', false, 'décision'],
];

// ---------------------------------------------------------------- inventaire des flux et sortie de l'ancien site
PJ.FLOWS = [
  ['F1', 'bil-app11 → api.monetis.eu', 'TCP 443 (HTTPS, jeton Bearer)', 'Paiement par carte', 'sortant'],
  ['F2', 'bil-app11 → srv-turnstile01 (stade)', 'TCP 22 (SFTP)', 'Export des codes-barres vers les tourniquets', 'sortant'],
  ['F3', 'bil-app11 → smtp-relay.aurora.local', 'TCP 587 (STARTTLS)', 'Courriels de confirmation et billets PDF', 'sortant'],
  ['F4', 'bil-app11 → bil-db11', 'TCP 5432 (TLS, scram-sha-256)', 'Base de la billetterie', 'interne'],
  ['F5', 'Internet → bil-app11', 'TCP 443', 'Clients, et notifications de paiement de Monetis', 'entrant'],
  ['F6', 'bi01 (Metabase) → bil-db11', 'TCP 5432', 'Statistiques de ventes (lecture seule)', 'entrant'],
];
PJ.flowState = function (L, id) { // ce que l'infrastructure prouve réellement pour chaque flux
  const w = L.w; const auth = w.meas.pspAuth && w.meas.pspAuth.from === 'bil-app11';
  switch (id) {
    case 'F1': return auth ? ['ok', 'Appel authentifié accepté (adresse autorisée)'] : w.meas.pspHealth ? ['warn', 'Seul /v2/health a été appelé : non authentifié, il ne contrôle pas la liste blanche'] : ['off', 'Jamais testé depuis la cible'];
    case 'F2': return PJ.svcA(L, 'bil-app11', 'billetterie-export.timer') ? ['ok', 'Export exécuté depuis la cible'] : ['off', 'Timer d\'export inactif sur la cible'];
    case 'F3': return PJ.svcA(L, 'bil-app11', 'billetterie-worker') ? ['ok', 'Worker actif sur la cible'] : ['off', 'Worker inactif sur la cible'];
    case 'F4': return PJ.hbaAllows(L, 'bil-db11', '10.30.20.11', 'billetterie', 'billetterie') ? ['ok', 'Autorisé dans pg_hba.conf de bil-db11'] : ['ko', 'Aucune règle pg_hba.conf pour 10.30.20.11'];
    case 'F5': { const r = w.dns.rr.billetterie || []; return r.length === 1 && r[0].a === PJ.IP.neu ? ['ok', 'DNS public sur 198.51.100.20'] : ['off', 'DNS public encore sur la source']; }
    case 'F6': return ['warn', 'Metabase pointe toujours sur bil-db01 (repointage prévu après bascule)'];
  }
  return ['off', ''];
};
PJ.DECOM = [
  ['D1', 'Remonter le TTL de billetterie à 3600 s après 48 h de stabilité', 'quentin', L => L.w.phase === 'night2' && !!L.w.mark.open, 'Pas avant la bascule réussie : un TTL court est l\'assurance d\'un retour arrière rapide.'],
  ['D2', 'Repointer Metabase sur bil-db11 et lever la réserve RC7', 'sofiane', L => !!L.pj.rec.pv, 'La réserve n\'existe qu\'une fois le PV signé.'],
  ['D3', 'Garder les VM source éteintes mais intactes 14 jours (filet de sécurité)', 'quentin', L => L.w.phase === 'night2' && !!L.w.mark.open, 'Rien à garder tant que la bascule n\'a pas eu lieu.'],
  ['D4', 'Supprimer les instantanés avant_bascule après la fin de l\'hypercare', 'quentin', L => false, 'Pas pendant l\'hypercare : l\'instantané est le dernier recours si un défaut de données apparaît.'],
  ['D5', 'Archiver l\'export final chiffré (conservation selon la politique de sauvegarde)', 'sofiane', L => Object.values(L.w.fs['bil-db11']).some(f => f.dump), 'Aucun export final présent sur bil-db11.'],
  ['D6', 'Restituer la salle technique au projet travaux (procès-verbal de restitution)', 'karim', L => false, 'Après extinction définitive des VM source, au comité de clôture.'],
];

// ---------------------------------------------------------------- état initial de l'outil
PJ.pjInit = function () {
  const raci = {
    A1: { karim: 'A', moi: 'R', thomas: 'C', quentin: 'I', sofiane: 'I', lea: 'I' },
    A2: { moi: 'A/R', karim: 'I' },
    A3: { ondalis: 'A', quentin: 'R', moi: 'C' },
    A4: { moi: 'A', quentin: 'C' },
    A5: { lea: 'R', thomas: 'C' },
    A6: { karim: 'A/R', moi: 'A', thomas: 'C', lea: 'I' },
    A7: { thomas: 'A', lea: 'R', moi: 'I' },
  };
  return {
    clock: '2026-12-07T09:00', ui: {},
    cad: { obj: { O4: true, O1: true }, scope: { P1: 'in', P6: 'in' }, cons: { deadline: '', maxDown: '', budget: '' }, state: 'Brouillon', at: null },
    sh: [
      { id: 'karim', n: 'Karim', r: 'DSI, sponsor', inf: 'forte', int: 'fort', strat: 'Gérer étroitement' },
      { id: 'thomas', n: 'Thomas', r: 'Responsable commercial, métier billetterie', inf: 'forte', int: 'fort', strat: 'Gérer étroitement' },
      { id: 'sd', n: 'Service Desk', r: 'Léa, Hugo : premier niveau', inf: 'faible', int: 'fort', strat: 'Informer' },
      { id: 'ondalis', n: 'Ondalis', r: 'Hébergeur de la cible', inf: 'forte', int: 'fort', strat: 'Gérer étroitement' },
    ],
    raci,
    plan: { tasks: PJ.TASKS.map(([id, n, lot, d, deps, lock]) => ({ id, n, lot, d, deps: deps.slice(), lock: lock || '' })), base: null, fallback: '' },
    risks: PJ.RISKS.map(([id, t, p, i, strat, parade, owner]) => ({ id, t, p, i, strat, parade, owner })),
    bud: { raf: Object.fromEntries(PJ.LOTS.map(l => [l[0], l[4]])), arb: null, weather: { delai: 'vert', cout: 'vert', perimetre: 'vert', risques: 'orange' } },
    go: { n1: { crit: {}, team: false, dec: '', by: '', note: '', at: null, extra: [] }, n2: null },
    decisions: [
      { at: '2026-12-09', by: 'karim', t: 'Lancement du projet BIL-DC, budget de 38 000 € HT et provision pour risques de 3 800 €.' },
      { at: '2026-12-21', by: 'karim', t: 'Commande des VM Ondalis confirmée, livraison annoncée au 4 janvier.' },
    ],
    rb: PJ.RB.map(([id, t, dur, owner, crit, kind]) => ({ id, t, dur, owner, crit, kind, pnr: false })),
    back: { order: ['B2', 'B4', 'B1', 'B3', 'B5', 'B6'], trig: { T4: true }, tested: false },
    comm: PJ.COMM.map(([id, t]) => ({ id, t: t.replace('{n}', '9 au 10 janvier'), aud: '', canal: '', when: '', st: 'Brouillon', sentAt: null })),
    rec: { res: {}, own: {}, due: {}, pv: null },
    bilan: { les: {}, act: {}, status: '' },
    hyper: {},
    journal: [],
  };
};
PJ.createBase = function () { return { w: PJ.world(), pj: PJ.pjInit(), ev: [], ui: { route: 'home' }, R: {} }; };

// ---------------------------------------------------------------- calculs dérivés de l'outil
PJ.raciIssues = function (L) {
  const out = []; const R = L.pj.raci;
  for (const [aid, at] of PJ.ACTS) {
    const row = R[aid] || {}; const vals = Object.entries(row);
    const A = vals.filter(([, v]) => v === 'A' || v === 'A/R').map(([k]) => k); const Rr = vals.filter(([, v]) => v === 'R' || v === 'A/R');
    if (A.length !== 1) out.push({ a: aid, t: `${at} : ${A.length ? A.length + ' personnes « A »' : 'aucune « A »'} (une seule personne rend des comptes)` });
    if (!Rr.length) out.push({ a: aid, t: `${at} : personne ne réalise (aucun « R »)` });
    if (A.includes('ondalis')) out.push({ a: aid, t: `${at} : l'autorité ne se délègue pas à un prestataire, la « A » doit rester chez Aurora` });
    if (aid === 'A6' && A.length === 1 && A[0] !== 'karim') out.push({ a: aid, t: 'Le GO/NO-GO engage l\'entreprise : il revient au sponsor' });
    if (aid === 'A5' && A.length === 1 && A[0] !== 'thomas') out.push({ a: aid, t: 'La recette est prononcée par le métier, propriétaire de la billetterie' });
  }
  return out;
};
PJ.raciA = (L, aid) => { const row = L.pj.raci[aid] || {}; const a = Object.entries(row).filter(([, v]) => v === 'A' || v === 'A/R').map(([k]) => k); return a.length === 1 ? a[0] : null; };
PJ.shIssues = function (L) {
  const out = []; const ids = L.pj.sh.map(s => s.id);
  for (const p of PJ.SH_POOL) { if (p[3] && !ids.includes(p[0])) out.push({ t: `Partie prenante manquante : ${p[1]}` }); if (!p[3] && ids.includes(p[0])) out.push({ t: `${p[1]} n'est pas concerné par le projet` }); }
  for (const s of L.pj.sh) {
    const p = PJ.SH_POOL.find(x => x[0] === s.id); if (p && p[3] && (s.inf !== p[4] || s.int !== p[5])) out.push({ t: `${s.n} : influence ou intérêt mal évalués` });
    if (s.strat !== PJ.mendelow(s.inf, s.int)) out.push({ t: `${s.n} : la stratégie ne correspond pas au quadrant influence/intérêt` });
  }
  return out;
};
PJ.cadIssues = function (L) {
  const c = L.pj.cad; const out = [];
  for (const [id, t, ok] of PJ.OBJ) { if (ok && !c.obj[id]) out.push({ s: 'obj', t: `Objectif attendu non retenu : « ${t} »` }); if (!ok && c.obj[id]) out.push({ s: 'obj', t: `Objectif non mesurable ou hors sujet retenu : « ${t} »` }); }
  for (const [id, t, v] of PJ.SCOPE) if (c.scope[id] !== v) out.push({ s: 'scope', t: c.scope[id] ? `Périmètre mal classé : « ${t} »` : `Périmètre non classé : « ${t} »` });
  if (c.cons.deadline !== '2027-01-31') out.push({ s: 'cons', t: 'Date butoir : la salle technique est mise hors tension le 1er février 2027' });
  if (+c.cons.maxDown !== 4) out.push({ s: 'cons', t: 'Interruption maximale : la direction commerciale accepte 4 heures, pas davantage' });
  if (+c.cons.budget !== PJ.BUDGET) out.push({ s: 'cons', t: 'Budget : le comité de lancement a voté 38 000 € HT' });
  for (const x of PJ.shIssues(L)) out.push({ s: 'sh', t: x.t });
  for (const x of PJ.raciIssues(L)) out.push({ s: 'raci', t: x.t });
  return out;
};
PJ.riskIssues = L => L.pj.risks.filter(r => PJ.score(r) >= 12).flatMap(r => {
  const o = []; const def = PJ.RISKS.find(x => x[0] === r.id); const ok = (def[7].find(x => x[0] === r.parade) || [])[1];
  if (r.strat === 'Accepter') o.push({ id: r.id, t: `${r.id} : un risque ${PJ.level(PJ.score(r))} ne s'accepte pas sans parade` });
  if (!ok) o.push({ id: r.id, t: `${r.id} : parade absente ou inefficace` });
  if (!r.owner) o.push({ id: r.id, t: `${r.id} : aucun propriétaire` });
  return o;
});
PJ.EXPECTED_RAF = Object.fromEntries(PJ.LOTS.map(l => [l[0], l[6]]));
PJ.budget = function (L) {
  const lots = PJ.LOTS.map(([id, n, b, c]) => { const raf = +L.pj.bud.raf[id] || 0; return { id, n, b, c, raf, eac: c + raf, gap: c + raf - b }; });
  const b = lots.reduce((a, x) => a + x.b, 0), c = lots.reduce((a, x) => a + x.c, 0), eac = lots.reduce((a, x) => a + x.eac, 0);
  const extra = L.w && L.w.mark && L.w.phase === 'night2' ? 1560 : 0;
  return { lots, b, c, eac, gap: eac - b, prov: PJ.PROV, extra, final: eac + extra };
};
PJ.rbTimes = function (L) {
  let m = PJ.RB_START; const out = {};
  for (const s of L.pj.rb) { out[s.id] = { start: m, end: m + (+s.dur || 0) }; m += +s.dur || 0; }
  return { by: out, end: m, pnr: (L.pj.rb.find(s => s.pnr) || {}).id || null };
};
PJ.mm = m => { m = ((m % 1440) + 1440) % 1440; return p2(Math.floor(m / 60)) + ':' + p2(m % 60); };
PJ.backDur = () => PJ.BACK.reduce((a, b) => a + b[2], 0);
PJ.backOrderOk = o => { const i = id => o.indexOf(id); return o.length === 6 && i('B1') === 0 && i('B3') < i('B4') && i('B4') < i('B5') && i('B6') === 5; };
PJ.rbIssues = function (L) {
  const out = []; const T = PJ.rbTimes(L); const meas = L.w.meas || {};
  const ix = id => L.pj.rb.findIndex(s => s.id === id);
  for (const s of L.pj.rb) { if (!s.owner) out.push({ id: s.id, k: 'own', t: `${s.id} : pas de responsable` }); if (String(s.crit || '').trim().length < 8) out.push({ id: s.id, k: 'crit', t: `${s.id} : pas de critère de succès vérifiable` }); }
  if (meas.dump && +L.pj.rb[ix('S7')].dur < Math.ceil(meas.dump / 60)) out.push({ id: 'S7', k: 'dur', t: `S7 : la répétition a mesuré ${Math.ceil(meas.dump / 60)} min pour pg_dump` });
  if (meas.restore && +L.pj.rb[ix('S9')].dur < Math.ceil(meas.restore / 60)) out.push({ id: 'S9', k: 'dur', t: `S9 : la répétition a mesuré ${Math.ceil(meas.restore / 60)} min pour pg_restore` });
  for (const [a, b] of [['S3', 'S4'], ['S4', 'S7'], ['S7', 'S9'], ['S9', 'S11'], ['S11', 'S12'], ['S12', 'S13'], ['S13', 'S14'], ['S14', 'S15']]) if (ix(a) > ix(b)) out.push({ id: b, k: 'order', t: `${a} doit précéder ${b}` });
  const pn = L.pj.rb.filter(s => s.pnr);
  if (pn.length !== 1) out.push({ id: 'pnr', k: 'pnr', t: pn.length ? 'Un seul point de non-retour' : 'Aucun point de non-retour placé' });
  else if (pn[0].id !== 'S15') out.push({ id: 'pnr', k: 'pnr', t: 'Le point de non-retour est le moment où la cible accepte des écritures du public, que l\'on ne pourrait plus rapatrier simplement' });
  if (T.by.S15 && T.by.S15.start > 27 * 60) out.push({ id: 'S15', k: 'time', t: `Réouverture prévue à ${PJ.mm(T.by.S15.start)} : au-delà de 03:00` });
  if (T.end > 30 * 60) out.push({ id: 'end', k: 'time', t: `Fin du runbook à ${PJ.mm(T.end)} : au-delà de la fenêtre (06:00)` });
  return out;
};
PJ.pnrClock = L => { const T = PJ.rbTimes(L); return T.pnr ? T.by[T.pnr].start : null; };
PJ.decisionLimit = L => { const p = PJ.pnrClock(L); return p == null ? null : p - PJ.backDur(); };
PJ.commIssues = L => L.pj.comm.flatMap(m => { const d = PJ.COMM.find(x => x[0] === m.id); const o = []; if (!d[2].includes(m.aud)) o.push(`${m.id} : public`); if (!d[3].includes(m.canal)) o.push(`${m.id} : canal`); if (!d[4].includes(m.when)) o.push(`${m.id} : moment`); return o; });
PJ.goEvidence = function (L, n, id) {
  const w = L.w, pj = L.pj;
  switch (id) {
    case 'C1': return !!(w.meas.dump && w.meas.restore) && !PJ.rbIssues(L).some(x => x.k === 'dur');
    case 'C2': return !!pj.back.tested && PJ.backOrderOk(pj.back.order);
    case 'C3': return !!(w.meas.pspHealth || w.meas.pspAuth);
    case 'C4': return !!(pj.go[n] && pj.go[n].team);
    case 'C5': return !PJ.commIssues(L).length && pj.comm.every(m => m.st !== 'Brouillon');
    case 'C6': return true;
    case 'C7': return !!(w.meas.pspAuth && w.meas.pspAuth.from === 'bil-app11' && w.meas.pspAuth.t >= w.t0);
  }
  return false;
};
PJ.goCrits = (L, n) => ['C1', 'C2', 'C3', 'C4', 'C5', 'C6'].concat((L.pj.go[n] && L.pj.go[n].extra) || []);
PJ.caseTruth = function (L, id) { // constat attendu pour la recette de la nuit 2, déduit de l'état réel
  const w = L.w; const ok = (L.ev || []).some(e => e.k === 'achat' && e.site === 'bil-app11' && e.code === 201 && e.t >= w.t0);
  const live = PJ.svcA(L, 'bil-app11', 'billetterie') && (w.dns.rr.billetterie || [])[0] && w.dns.rr.billetterie[0].a === PJ.IP.neu;
  switch (id) {
    case 'RC1': return live ? 'OK' : 'KO';
    case 'RC2': return ok ? 'OK' : 'KO';
    case 'RC3': return PJ.svcA(L, 'bil-app11', 'billetterie-worker') ? 'OK' : 'KO';
    case 'RC4': return PJ.svcA(L, 'bil-app11', 'billetterie-export.timer') ? 'OK' : 'KO';
    case 'RC5': return live ? 'OK' : 'KO';
    case 'RC6': return live ? 'OK' : 'KO';
    case 'RC7': return 'Réserve';
  }
  return '';
};
PJ.recIssues = L => PJ.CASES.flatMap(([id, t, sev]) => {
  const r = L.pj.rec; const v = r.res[id]; const truth = PJ.caseTruth(L, id); const o = [];
  if (!v) o.push(`${id} : non joué`); else if (v !== truth) o.push(`${id} : le résultat saisi (${v}) ne correspond pas au constat (${truth})`);
  if (v === 'Réserve' && (!r.own[id] || !r.due[id])) o.push(`${id} : une réserve exige un responsable et une échéance`);
  if (v === 'KO' && sev === 'critique') o.push(`${id} : KO sur un cas critique, PV impossible`);
  return o;
});
PJ.bilanIssues = L => { const b = L.pj.bilan; const o = []; const sel = PJ.LESSONS.filter(l => b.les[l[0]]);
  if (sel.filter(l => l[2]).length < 3) o.push('Au moins trois enseignements utiles'); if (!b.les.E1) o.push('L\'enseignement principal de la nuit 1 manque');
  if (sel.some(l => !l[2])) o.push('Un retour d\'expérience cherche des causes, pas des coupables'); for (const l of sel.filter(x => x[2])) if (!b.act[l[0]]) o.push(`${l[0]} : action sans responsable`); return o; };

// ---------------------------------------------------------------- mutations de l'outil (toutes passent par ici)
const J = (L, t) => { L.pj.journal.unshift({ at: L.w.phase ? TM.isoT(L.w.t).slice(0, 16) : L.pj.clock.replace('T', ' '), t }); if (L.pj.journal.length > 120) L.pj.journal.length = 120; };
const OPS = {
  'cad.obj': (L, a) => { if (L.pj.cad.state === 'Validée') err('Note validée : rouvre-la avant de la modifier.'); L.pj.cad.obj[a.id] = !!a.on; },
  'cad.scope': (L, a) => { if (L.pj.cad.state === 'Validée') err('Note validée : rouvre-la avant de la modifier.'); L.pj.cad.scope[a.id] = a.v || ''; },
  'cad.cons': (L, a) => { if (L.pj.cad.state === 'Validée') err('Note validée : rouvre-la avant de la modifier.'); L.pj.cad.cons[a.k] = String(a.v == null ? '' : a.v).trim(); },
  'cad.submit': (L) => { const is = PJ.cadIssues(L); if (is.length) err(`Soumission refusée : ${is.length} point${is.length > 1 ? 's' : ''} bloquant${is.length > 1 ? 's' : ''}. ${is[0].t}`); L.pj.cad.state = 'Validée'; L.pj.cad.at = L.pj.clock; J(L, 'Note de cadrage validée par Karim (sponsor)'); },
  'cad.reopen': (L) => { L.pj.cad.state = 'Brouillon'; J(L, 'Note de cadrage rouverte'); },
  'sh.add': (L, a) => { const p = PJ.SH_POOL.find(x => x[0] === a.id); if (!p) err('Contact inconnu.'); if (L.pj.sh.some(s => s.id === a.id)) err(`${p[1]} figure déjà au registre.`); L.pj.sh.push({ id: p[0], n: p[1], r: p[2], inf: '', int: '', strat: '' }); J(L, `Partie prenante ajoutée : ${p[1]}`); },
  'sh.set': (L, a) => { const s = L.pj.sh.find(x => x.id === a.id); if (!s) err('Partie prenante introuvable.'); Object.assign(s, a.patch); },
  'sh.remove': (L, a) => { const s = L.pj.sh.find(x => x.id === a.id); if (!s) err('Partie prenante introuvable.'); L.pj.sh = L.pj.sh.filter(x => x.id !== a.id); J(L, `Partie prenante retirée : ${s.n}`); },
  'raci.set': (L, a) => { if (!['', 'R', 'A', 'A/R', 'C', 'I'].includes(a.v)) err('Valeur RACI inconnue.'); const row = L.pj.raci[a.act] || (L.pj.raci[a.act] = {}); if (a.v) row[a.who] = a.v; else delete row[a.who]; },
  'plan.addDep': (L, a) => { const t = L.pj.plan.tasks.find(x => x.id === a.id); if (!t) err('Tâche introuvable.'); if (a.dep === a.id) err('Une tâche ne peut pas dépendre d\'elle-même.'); if (!L.pj.plan.tasks.some(x => x.id === a.dep)) err('Prédécesseur inconnu.'); if (t.deps.includes(a.dep)) err(`${a.id} dépend déjà de ${a.dep}.`); t.deps.push(a.dep); J(L, `Dépendance ajoutée : ${a.dep} → ${a.id}`); },
  'plan.delDep': (L, a) => { const t = L.pj.plan.tasks.find(x => x.id === a.id); if (!t) err('Tâche introuvable.'); t.deps = t.deps.filter(d => d !== a.dep); J(L, `Dépendance retirée : ${a.dep} → ${a.id}`); },
  'plan.base': (L) => { const p = PJ.plan(L); if (p.cycle) err('Impossible d\'enregistrer une référence : le planning contient une dépendance circulaire.'); L.pj.plan.base = Object.fromEntries(Object.entries(p.r).map(([k, v]) => [k, v.end])); J(L, 'Planning de référence enregistré'); },
  'plan.fallback': (L, a) => { if (a.date && PJ.MATCHES.includes(a.date)) err(`Le ${a.date.split('-').reverse().join('/')} est un soir de match à domicile.`); L.pj.plan.fallback = a.date || ''; if (a.date) J(L, `Créneau de repli réservé : nuit du ${a.date.split('-').reverse().join('/')}`); },
  'ui.crit': (L, a) => { L.pj.ui.crit = !!a.on; },
  'risk.set': (L, a) => { const r = L.pj.risks.find(x => x.id === a.id); if (!r) err('Risque introuvable.'); const p = Object.assign({}, a.patch); if (p.p != null) p.p = Math.max(1, Math.min(5, +p.p)); if (p.i != null) p.i = Math.max(1, Math.min(5, +p.i)); Object.assign(r, p); },
  'bud.raf': (L, a) => { const v = Number(String(a.v).replace(/[\s €]/g, '').replace(',', '.')); if (!isFinite(v) || v < 0) err('Montant invalide.'); L.pj.bud.raf[a.lot] = Math.round(v); },
  'bud.arb': (L, a) => { const o = PJ.ARBS.find(x => x[0] === a.opt); if (!o) err('Option inconnue.'); const B = PJ.budget(L); if (B.gap <= 0) err('Aucun dépassement à arbitrer.'); L.pj.bud.arb = { opt: a.opt, amount: B.gap }; L.pj.decisions.push({ at: L.pj.clock.slice(0, 10), by: 'karim', t: `Arbitrage budgétaire : ${o[1]} (${eur(B.gap)}).` }); J(L, `Arbitrage budgétaire enregistré : ${o[1]}`); },
  'bud.weather': (L, a) => { if (!['vert', 'orange', 'rouge'].includes(a.v)) err('Météo inconnue.'); L.pj.bud.weather[a.axis] = a.v; },
  'go.team': (L, a) => { L.pj.go[a.n].team = !!a.on; },
  'go.crit': (L, a) => { const g = L.pj.go[a.n]; if (g.dec) err('Décision déjà consignée.'); if (a.v === 'ok' && !PJ.goEvidence(L, a.n, a.id)) err(`${a.id} : aucune preuve dans l'outil ou sur l'infrastructure. Un critère « satisfait » se démontre.`); g.crit[a.id] = a.v || ''; },
  'go.addCrit': (L, a) => { const g = L.pj.go[a.n]; if (g.extra.includes(a.id)) err('Critère déjà présent.'); g.extra.push(a.id); J(L, `Critère ajouté au GO/NO-GO : ${(PJ.GOCRIT.find(c => c[0] === a.id) || [])[1]}`); },
  'go.decide': (L, a) => { const g = L.pj.go[a.n]; if (g.dec) err('Décision déjà consignée.'); if (!['GO', 'NO-GO'].includes(a.dec)) err('Décision inconnue.'); if (!a.by) err('Le décideur doit être nommé.'); const cs = PJ.goCrits(L, a.n);
    if (a.dec === 'GO' && cs.some(c => g.crit[c] !== 'ok')) err('Un GO exige que tous les critères soient satisfaits et démontrés. Sinon : NO-GO, ou critère retravaillé.');
    if (a.by !== PJ.raciA(L, 'A6')) err(`${PJ.who(a.by)} n'est pas la personne « A » du GO/NO-GO dans le RACI.`);
    g.dec = a.dec; g.by = a.by; g.note = a.note || ''; g.at = L.w.phase ? L.w.t : L.pj.clock; L.pj.decisions.push({ at: L.w.phase ? TM.iso(L.w.t) : L.pj.clock.slice(0, 10), by: a.by, t: `${a.n === 'n1' ? 'Nuit du 9 au 10 janvier' : 'Nuit du 16 au 17 janvier'} : ${a.dec}${a.note ? ' — ' + a.note : ''}` }); J(L, `GO/NO-GO consigné : ${a.dec} (${PJ.who(a.by)})`); },
  'rb.set': (L, a) => { const s = L.pj.rb.find(x => x.id === a.id); if (!s) err('Étape introuvable.'); const p = Object.assign({}, a.patch); if (p.dur != null) { p.dur = Math.round(+p.dur); if (!(p.dur >= 1 && p.dur <= 240)) err('Durée entre 1 et 240 minutes.'); } Object.assign(s, p); },
  'rb.move': (L, a) => { const i = L.pj.rb.findIndex(x => x.id === a.id); const j = i + (a.dir < 0 ? -1 : 1); if (i < 0 || j < 0 || j >= L.pj.rb.length) return; const t = L.pj.rb[i]; L.pj.rb[i] = L.pj.rb[j]; L.pj.rb[j] = t; },
  'rb.pnr': (L, a) => { L.pj.rb.forEach(s => { s.pnr = s.id === a.id ? !s.pnr : false; }); },
  'back.trig': (L, a) => { L.pj.back.trig[a.id] = !!a.on; },
  'back.move': (L, a) => { const o = L.pj.back.order; const i = o.indexOf(a.id); const j = i + (a.dir < 0 ? -1 : 1); if (i < 0 || j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; },
  'back.test': (L) => { if (!PJ.backOrderOk(L.pj.back.order)) err('Ordre des étapes incohérent : arrêter d\'abord la cible, rouvrir la base avant les services, les services avant la levée de maintenance, vérifier en dernier.'); if (!L.w.meas.dnsRound) err('Aucune preuve de test : la répétition aller-retour de l\'enregistrement DNS témoin n\'a pas été faite.'); L.pj.back.tested = true; J(L, 'Plan de retour arrière marqué testé (aller-retour DNS de la répétition générale)'); },
  'comm.set': (L, a) => { const m = L.pj.comm.find(x => x.id === a.id); if (!m) err('Message introuvable.'); if (m.st === 'Envoyé') err('Message déjà envoyé.'); Object.assign(m, a.patch); m.st = 'Brouillon'; },
  'comm.plan': (L, a) => { const m = L.pj.comm.find(x => x.id === a.id); if (!m.aud || !m.canal || !m.when) err('Public, canal et moment sont obligatoires.'); m.st = 'Planifié'; J(L, `Communication planifiée : ${m.id}`); },
  'comm.send': (L, a) => { const m = L.pj.comm.find(x => x.id === a.id); if (m.st !== 'Planifié') err('Planifie le message avant de l\'envoyer.'); if (m.id === 'm5' && !(L.w.phase === 'night2' && !L.w.h['bil-app11'].maint && L.w.mark.open)) err('La billetterie n\'est pas rouverte : annoncer une réouverture qui n\'a pas eu lieu ferait affluer des clients sur une page de maintenance.'); m.st = 'Envoyé'; m.sentAt = L.w.t; J(L, `Communication envoyée : ${m.id}`); },
  'rec.set': (L, a) => { if (L.pj.rec.pv) err('PV signé : recette close.'); L.pj.rec.res[a.id] = a.v || ''; if (a.own != null) L.pj.rec.own[a.id] = a.own; if (a.due != null) L.pj.rec.due[a.id] = a.due; },
  'rec.sign': (L, a) => { const is = PJ.recIssues(L); if (is.length) err(`PV non signable : ${is[0]}`); if (a.by !== PJ.raciA(L, 'A5')) err(`${PJ.who(a.by)} ne peut pas prononcer la recette : c'est le rôle « A » de l'activité A5.`); L.pj.rec.pv = { by: a.by, at: L.w.t, reserves: PJ.CASES.filter(c => L.pj.rec.res[c[0]] === 'Réserve').map(c => c[0]) }; J(L, `PV de recette signé par ${PJ.who(a.by)}${L.pj.rec.pv.reserves.length ? ' avec réserve(s)' : ''}`); },
  'hyper.set': (L, a) => { const it = PJ.DECOM.find(x => x[0] === a.id); if (!it) err('Élément inconnu.'); if (a.on && it[3] && !it[3](L)) err(it[4]); L.pj.hyper[a.id] = !!a.on; if (a.on) J(L, `Hypercare : ${it[1]}`); },
  'bilan.les': (L, a) => { L.pj.bilan.les[a.id] = !!a.on; },
  'bilan.act': (L, a) => { L.pj.bilan.act[a.id] = a.owner || ''; },
  'bilan.publish': (L) => { const is = PJ.bilanIssues(L); if (is.length) err(`Bilan incomplet : ${is[0]}`); if (!L.pj.rec.pv) err('Le bilan à chaud suit la signature du PV de recette.'); L.pj.bilan.status = 'Hypercare'; J(L, 'Bilan à chaud publié, projet en hypercare jusqu\'au 31 janvier'); },
};
PJ.act = function (L, op, a = {}) { const f = OPS[op]; if (!f) err('Opération inconnue : ' + op); return f(L, a); };

// ---------------------------------------------------------------- état réel des étapes du runbook (lu sur l'infrastructure)
PJ.LIVE = {
  S2: L => L.w.h['bil-app01'].maint,
  S3: L => !PJ.APP_UNITS.some(u => PJ.svcA(L, 'bil-app01', u)),
  S4: L => L.w.h['bil-db01'].pg.dbs.billetterie.ro && !PJ.writers(L, 'bil-db01').length,
  S5: L => [121, 122].every(v => L.w.vms['pve-stade'][v].snaps.some(s => s.t >= L.w.t0)),
  S6: L => PJ.mediaSame(L, 'bil-app01', 'bil-app11'),
  S7: L => Object.values(L.w.dumps).some(d => d.host === 'bil-db01' && d.start >= L.w.t0 && d.ro),
  S8: L => Object.values(L.w.fs['bil-db11']).some(f => f.dump && L.w.dumps[f.dump] && L.w.dumps[f.dump].start >= L.w.t0),
  S9: L => { const d = L.w.h['bil-db11'].pg.dbs.billetterie; return !!(d && d.from && L.w.dumps[d.from] && L.w.dumps[d.from].start >= L.w.t0 && !d.err); },
  S10: L => { const d = L.w.h['bil-db11'].pg.dbs.billetterie; return !!(d && d.an && d.from && L.w.dumps[d.from].start >= L.w.t0); },
  S11: L => PJ.evs(L, 'http', e => e.site === 'bil-app11' && e.code === 200).length > 0,
  S12: L => { const r = L.w.dns.rr.billetterie || []; return r.length === 1 && r[0].a === PJ.IP.neu; },
  S13: L => PJ.evs(L, 'achat', e => e.site === 'bil-app11').length > 0,
  S15: L => !L.w.h['bil-app11'].maint && L.w.phase === 'night2',
};

// ---------------------------------------------------------------- passages de témoin entre missions (le temps passe, le monde bouge)
PJ.jump = (L, t) => { if (t > L.w.t) PJ.advance(L, t - L.w.t); };
PJ.STAGE = {
  1: L => { L.pj.clock = '2026-12-07T09:00'; },
  2: L => { L.pj.clock = '2026-12-09T14:00'; },
  3: L => { L.pj.clock = '2027-01-05T10:00'; },
  4: L => { PJ.jump(L, AT(2027, 1, 6, 20, 0)); L.pj.clock = '2027-01-06T20:00'; },
  5: L => { PJ.jump(L, AT(2027, 1, 7, 10, 0)); L.pj.clock = '2027-01-07T10:00'; },
  6: L => { PJ.jump(L, AT(2027, 1, 9, 22, 55)); L.w.h['bil-app01'].media.del += 37; L.pj.clock = '2027-01-09T22:55'; L.w.phase = 'night1';
    PJ.log(L, 'bil-app01', 'billetterie-purge', '[INFO] purge des visuels obsoletes : 37 fichiers supprimes'); },
  7: L => { PJ.jump(L, AT(2027, 1, 10, 1, 35)); L.pj.clock = '2027-01-10T01:35'; L.w.phase = 'rollback'; L.w.mark.rb = null; },
  8: L => { PJ.jump(L, AT(2027, 1, 16, 22, 40)); L.pj.clock = '2027-01-16T22:40'; L.w.phase = 'night2'; L.w.mark = {};
    L.w.psp.allow.push(PJ.IP.neuOut); L.w.h['bil-app01'].media.del += 12;
    L.pj.go.n2 = { crit: {}, team: true, dec: '', by: '', note: '', at: null, extra: [] };
    L.pj.comm.forEach(m => { m.t = m.t.replace('9 au 10 janvier', '16 au 17 janvier'); if (m.id === 'm5') { m.st = 'Planifié'; m.sentAt = null; } });
    L.pj.decisions.push({ at: '2027-01-10', by: 'karim', t: 'Nuit du 9 au 10 janvier : NO-GO d\'ouverture, retour arrière exécuté à 01 h 50. Monetis saisi pour autoriser 198.51.100.21 (ticket MON-48213).' });
    L.pj.decisions.push({ at: '2027-01-14', by: 'karim', t: 'Monetis confirme l\'ajout de 198.51.100.21 à la liste blanche. Second créneau maintenu : nuit du 16 au 17 janvier.' }); },
};

// ---------------------------------------------------------------- assistants pour les objectifs (passés en 2ᵉ argument des prédicats)
PJ.api = {
  PJ, rr: L => L.w.dns.rr.billetterie || [],
  dnsIs: (L, ip, ttl) => { const r = L.w.dns.rr.billetterie || []; return r.length === 1 && r[0].a === ip && (ttl == null || r[0].ttl === ttl); },
  units: (L, host, on) => PJ.APP_UNITS.every(u => PJ.svcA(L, host, u) === on),
  ev: (L, k, f) => PJ.evs(L, k, f).length > 0,
};
})(typeof window !== 'undefined' ? window : globalThis);

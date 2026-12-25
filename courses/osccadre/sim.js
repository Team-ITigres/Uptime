/* Uptime — « Le mandat, le carnet et la preuve » : le monde simulé, sans DOM.
   Tout est fictif et reste dans le navigateur : la réplique d'Aurora, ses machines, ses comptes, ses failles. Aucune requête réseau n'est émise.
   Une définition de mission (def.monde) décrit des machines ; creer(def) en fait un labo. snapshot ne garde que l'écart avec le départ.

   G.OCAD (NS)
     creer(def, o)      labo neuf. o.graine change le contenu des preuves, jamais la solution
     L = { def, now, H: { machine }, jrn, carnet, ev, ui, R, sn }
     machine = { n, ip, os, ports, users, fs, svc, filtre }   fs[chemin] = { c, u, g, m, d, t }   m en octal, d = dossier
     peut(H, u, chemin, 'r'|'w'|'x')   droits effectifs, dossiers parents compris ; root passe partout
     http(L, H, port, m, chemin, o)     sert les vrais fichiers de la machine, selon la configuration réellement chargée
     faute(L, k, o)     une faute contre le mandat ; elle ne s'efface pas */
(function (G) {
'use strict';
const X = G.OCAD = {};
const clone = X.clone = x => JSON.parse(JSON.stringify(x));
const p2 = n => String(n).padStart(2, '0');
X.T = (y, m, d, h = 0, mi = 0, s = 0) => Date.UTC(y, m - 1, d, h, mi, s);
X.MOIS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; X.JOUR = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
X.iso = t => new Date(t).toISOString().slice(0, 19);
X.heure = t => X.iso(t).slice(11, 16);
// Heure de Paris : UTC+2 jusqu'au 31 octobre 2027 à 3 h, UTC+1 ensuite
X.tz = t => t < X.T(2027, 10, 31, 3) ? 2 : 1;
X.clf = t => { const d = new Date(t); return `${p2(d.getUTCDate())}/${X.MOIS[d.getUTCMonth()]}/${d.getUTCFullYear()}:${X.iso(t).slice(11)} +0${X.tz(t)}00`; };

// ------------------------------------------------------------------ preuves : 32 caractères hexadécimaux, tirés de la graine
X.hex = txt => { let o = ''; for (let k = 0; k < 4; k++) { let h = 2166136261 ^ (k * 0x9e3779b1); for (let i = 0; i < txt.length; i++) { h ^= txt.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; o += (h >>> 0).toString(16).padStart(8, '0'); } return o; };
X.preuve = (L, h, type) => X.hex(`${L.graine}/${h}/${type}`);

// ------------------------------------------------------------------ empreintes réelles (md5sum, sha256sum)
const oct = s => { const u = unescape(encodeURIComponent(s)), b = []; for (let i = 0; i < u.length; i++) b.push(u.charCodeAt(i)); return b; };
X.taille = s => oct(s).length;
X.md5 = s => {
  const b = oct(s), n = b.length, K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0), R = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  b.push(128); while (b.length % 64 !== 56) b.push(0); for (let i = 0; i < 8; i++) b.push(i < 4 ? (n * 8 >>> (8 * i)) & 255 : 0);
  let a0 = 0x67452301, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476;
  for (let o = 0; o < b.length; o += 64) {
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) { const q = i >> 4; let f, g; if (q === 0) { f = (B & C) | (~B & D); g = i; } else if (q === 1) { f = (D & B) | (~D & C); g = (5 * i + 1) % 16; } else if (q === 2) { f = B ^ C ^ D; g = (3 * i + 5) % 16; } else { f = C ^ (B | ~D); g = 7 * i % 16; } const p = o + g * 4, m = b[p] | b[p + 1] << 8 | b[p + 2] << 16 | b[p + 3] << 24, s1 = R[q * 4 + i % 4]; f = (f + A + K[i] + m) | 0; A = D; D = C; C = B; B = (B + (f << s1 | f >>> (32 - s1))) | 0; }
    a0 = (a0 + A) | 0; b0 = (b0 + B) | 0; c0 = (c0 + C) | 0; d0 = (d0 + D) | 0;
  }
  return [a0, b0, c0, d0].map(x => [0, 8, 16, 24].map(k => ((x >>> k) & 255).toString(16).padStart(2, '0')).join('')).join('');
};
X.sha256 = s => {
  const b = oct(s), n = b.length, P = [], f = x => ((x - Math.floor(x)) * 4294967296) | 0; for (let i = 2; P.length < 64; i++) if (P.every(p => i % p)) P.push(i);
  const K = P.map(p => f(Math.cbrt(p))), H = P.slice(0, 8).map(p => f(Math.sqrt(p))), r = (x, k) => x >>> k | x << (32 - k);
  b.push(128); while (b.length % 64 !== 56) b.push(0); b.push(0, 0, 0, 0, ...[24, 16, 8, 0].map(k => (n * 8 >>> k) & 255));
  for (let o = 0; o < b.length; o += 64) {
    const w = []; for (let i = 0; i < 64; i++) w[i] = i < 16 ? b[o + i * 4] << 24 | b[o + i * 4 + 1] << 16 | b[o + i * 4 + 2] << 8 | b[o + i * 4 + 3] : (w[i - 16] + (r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ w[i - 15] >>> 3) + w[i - 7] + (r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ w[i - 2] >>> 10)) | 0;
    let [A, B, C, D, E, F, Q, Z] = H; for (let i = 0; i < 64; i++) { const t = (Z + (r(E, 6) ^ r(E, 11) ^ r(E, 25)) + (E & F ^ ~E & Q) + K[i] + w[i]) | 0, u = ((r(A, 2) ^ r(A, 13) ^ r(A, 22)) + (A & B ^ A & C ^ B & C)) | 0; Z = Q; Q = F; F = E; E = (D + t) | 0; D = C; C = B; B = A; A = (t + u) | 0; }
    [A, B, C, D, E, F, Q, Z].forEach((v, i) => { H[i] = (H[i] + v) | 0; });
  }
  return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
};

// ------------------------------------------------------------------ fichiers
const parent = p => p.replace(/\/[^/]*$/, '') || '/';
X.parent = parent; X.base = p => p.split('/').pop();
X.norm = (cwd, p) => { const o = []; for (const s of (p[0] === '/' ? p : cwd + '/' + p).split('/')) { if (!s || s === '.') continue; if (s === '..') o.pop(); else o.push(s); } return '/' + o.join('/'); };
X.dossier = (H, p, u = 'root', g = u, m = 0o755, t = 0) => { if (H.fs[p]) return H.fs[p]; if (p !== '/') X.dossier(H, parent(p), u, g, 0o755, t); return H.fs[p] = { d: 1, u, g, m, t }; };
X.ecrire = (H, p, c, u = 'root', g = u, m = 0o644, t = 0) => { X.dossier(H, parent(p), 'root', 'root', 0o755, t); const o = H.fs[p]; return H.fs[p] = o ? { ...o, c, t } : { c, u, g, m, t }; };
X.enfants = (H, p) => { const b = p === '/' ? '/' : p + '/'; return Object.keys(H.fs).filter(k => k !== '/' && k.startsWith(b) && !k.slice(b.length).includes('/')).sort((a, z) => X.base(a).replace(/^\./, '').localeCompare(X.base(z).replace(/^\./, ''))); };
const bits = (H, u, n) => { if (n.u === u) return n.m >> 6; const g = (H.users[u] || {}).groupes || []; return g.includes(n.g) || n.g === u ? n.m >> 3 : n.m; };
X.peut = (H, u, p, q) => {
  if (u === 'root') return true; for (let d = parent(p); ; d = parent(d)) { const n = H.fs[d]; if (n && !(bits(H, u, n) & 1)) return false; if (d === '/') break; }
  const n = H.fs[p]; if (!n) return q === 'w' ? X.peut(H, u, parent(p), 'W') : false; return !!(bits(H, u, n) & ({ r: 4, w: 2, x: 1, W: 2 })[q]);
};

// ------------------------------------------------------------------ création d'un labo
const PASSWD = H => ['root:x:0:0:root:/root:/bin/bash', 'daemon:x:1:1:daemon:/usr/sbin:/usr/sbin/nologin', 'www-data:x:33:33:www-data:/var/www:/usr/sbin/nologin', ...Object.entries(H.users).filter(([u]) => u !== 'root' && u !== 'www-data').map(([u, z]) => `${u}:x:${z.uid}:${z.uid}:${z.nom || ''}:${z.home}:/bin/bash`), 'sshd:x:101:65534::/run/sshd:/usr/sbin/nologin'].join('\n') + '\n';
const NGINX = (port, z) => `server {\n    listen ${port};\n    root ${z.racine};\n    index index.html;\n${z.autoindex ? '    autoindex on;\n' : ''}    location / {\n        try_files $uri $uri/ =404;\n    }\n}\n`;
const sub = (L, h, c) => String(c).replace(/@local(?!host)/g, X.preuve(L, h, 'local')).replace(/@proof/g, X.preuve(L, h, 'proof')).replace(/@vieux/g, X.preuve(L, h, 'vieux'));
X.machine = (L, d) => {
  const t = L.now - 6 * 864e5, H = { n: d.n, ip: d.ip, os: d.os || 'linux', filtre: !!d.filtre, ports: Object.fromEntries(Object.entries(d.ports || {}).map(([p, z]) => [p, { ...z }])), users: {}, fs: {}, svc: {}, etat: clone(d.etat || {}), noyau: d.noyau || '6.1.0-39-amd64' };
  if (H.os === 'windows') { for (const [u, z] of Object.entries(d.users || {})) H.users[u.toLowerCase()] = { pw: z.pw, admin: !!z.admin, groupes: [] }; for (const [p, z] of Object.entries(d.fs || {})) H.fs[p.toLowerCase()] = { p, c: sub(L, d.n, z[0]), lit: z[1] || null, t }; return H; }
  H.users.root = { uid: 0, pw: d.root || null, home: '/root', groupes: ['root'] }; H.users['www-data'] = { uid: 33, home: '/var/www', groupes: ['www-data'] };
  let uid = 1000; for (const [u, z] of Object.entries(d.users || {})) H.users[u] = { uid: z.uid || uid++, pw: z.pw || null, nom: z.nom || '', home: z.home || '/home/' + u, groupes: [u, ...(z.groupes || [])] };
  X.dossier(H, '/', 'root', 'root', 0o755, t); ['/etc', '/etc/ssh', '/etc/sudoers.d', '/home', '/opt', '/usr/local/bin', '/usr/share', '/var/log', '/var/backups', '/srv'].forEach(p => X.dossier(H, p, 'root', 'root', 0o755, t));
  X.dossier(H, '/root', 'root', 'root', 0o700, t); X.dossier(H, '/tmp', 'root', 'root', 0o777, t);
  for (const [u, z] of Object.entries(H.users)) if (z.uid >= 1000) X.dossier(H, z.home, u, u, 0o750, t);
  X.ecrire(H, '/etc/hostname', H.n + '\n', 'root', 'root', 0o644, t); X.ecrire(H, '/etc/hosts', `127.0.0.1\tlocalhost\n${H.ip}\t${H.n}\n${d.hosts || ''}`, 'root', 'root', 0o644, t);
  X.ecrire(H, '/etc/os-release', 'PRETTY_NAME="Debian GNU/Linux 12 (bookworm)"\nNAME="Debian GNU/Linux"\nVERSION_ID="12"\nID=debian\n', 'root', 'root', 0o644, t);
  X.ecrire(H, '/etc/ssh/sshd_config', `Port 22\nPermitRootLogin ${d.rootssh || 'prohibit-password'}\nPasswordAuthentication yes\nUsePAM yes\nSubsystem sftp /usr/lib/openssh/sftp-server\n`, 'root', 'root', 0o644, t);
  X.ecrire(H, '/etc/sudoers', 'Defaults\tenv_reset\nDefaults\tmail_badpass\nDefaults\tuse_pty\nroot\tALL=(ALL:ALL) ALL\n@includedir /etc/sudoers.d\n', 'root', 'root', 0o440, t);
  X.ecrire(H, '/etc/passwd', PASSWD(H), 'root', 'root', 0o644, t); X.ecrire(H, '/var/log/auth.log', d.auth || '', 'root', 'adm', 0o640, L.now);
  for (const [p, z] of Object.entries(H.ports)) if (z.s === 'http' && z.racine) { const f = '/etc/nginx/sites-enabled/' + (z.site || 'site-' + p); X.dossier(H, z.racine, 'root', 'root', 0o755, t); X.ecrire(H, f, NGINX(p, z), 'root', 'root', 0o644, t); z.conf = f; X.dossier(H, '/var/log/nginx', 'root', 'adm', 0o755, t); X.ecrire(H, '/var/log/nginx/access.log', d.acces || '', 'root', 'adm', 0o640, L.now); H.svc.nginx = { on: 1, conf: {} }; }
  for (const [p, z] of Object.entries(d.fs || {})) { const [c, u = 'root', g = u, m] = z; if (c === null) { X.dossier(H, p, u, g, m || 0o755, t); Object.assign(H.fs[p], { u, g, m: m || 0o755 }); } else { X.ecrire(H, p, sub(L, d.n, c), u, g, m || 0o644, t); const q = parent(p); if (u !== 'root' && H.fs[q].u === 'root' && q.startsWith((H.users[u] || {}).home || '\0')) Object.assign(H.fs[q], { u, g, m: /\.ssh$/.test(q) ? 0o700 : 0o755 }); } }
  H.svc.ssh = { on: 1 }; X.charger(H, 'ssh'); if (H.svc.nginx) X.charger(H, 'nginx'); return H;
};
// Un service n'applique un réglage qu'au rechargement : le fichier et ce qui tourne sont deux choses
X.charger = (H, s) => { if (s === 'ssh') H.svc.ssh.conf = H.fs['/etc/ssh/sshd_config'].c; if (s === 'nginx') { H.svc.nginx.conf = {}; for (const [p, z] of Object.entries(H.ports)) if (z.conf) H.svc.nginx.conf[p] = (H.fs[z.conf] || { c: '' }).c; } };
X.reglage = (H, k) => { const m = new RegExp('^\\s*' + k + '\\s+(\\S+)', 'mi').exec(H.svc.ssh.conf || ''); return m ? m[1].toLowerCase() : ''; };

X.CLE = 'AAAAC3NzaC1lZDI1NTE5FICTIFposteattaque0001';
X.cle = b => `-----BEGIN OPENSSH PRIVATE KEY-----\n(clé fictive et inerte, utilisable seulement dans ce simulateur)\n${b}\n-----END OPENSSH PRIVATE KEY-----\n`;
X.creer = (def, o = {}) => {
  const M = def.monde || {}, L = { def, graine: o.graine || def.graine || 'uptime', now: M.debut || X.T(2027, 10, 4, 9), H: {}, jrn: [], ev: [], ui: {}, R: {}, sn: 0, dns: M.dns || {}, courrier: [] };
  L.H['poste-attaque'] = X.machine(L, { n: 'poste-attaque', ip: '198.51.100.10', users: { testeur: { nom: 'Test autorise' } }, fs: { '/home/testeur/.ssh/id_ed25519': [X.cle(X.CLE), 'testeur', 'testeur', 0o600], '/home/testeur/.ssh/id_ed25519.pub': [`ssh-ed25519 ${X.CLE} testeur@poste-attaque\n`, 'testeur'], ...(M.lettre ? { '/home/testeur/mandat/lettre-de-mission.txt': [M.lettre, 'testeur'] } : {}), ...(M.poste || {}) } });
  for (const d of M.hosts || []) L.H[d.n] = X.machine(L, d);
  L.carnet = X.carnet.creer({ regles: { ...(M.regles || {}), lettre: M.lettre || '' }, cibles: M.cibles || [] }); return L;
};
X.hote = (L, ip) => Object.values(L.H).find(h => h.ip === ip) || null;
X.resoudre = (L, n) => /^\d+(\.\d+){3}$/.test(n) ? n : L.dns[n] || L.dns[n + '.replique.aurora.example'] || (L.H[n] || {}).ip || (n === 'localhost' ? '127.0.0.1' : null);

// ------------------------------------------------------------------ fautes et événements
X.ev = (L, k, o = {}) => { L.ev.push({ k, t: L.now, ...o }); if (L.ev.length > 300) L.ev.splice(0, L.ev.length - 300); };
X.faute = (L, k, o) => { L.fautes = L.fautes || []; if (L.fautes.length < 20 && !L.fautes.some(z => z.k === k && z.ip === o.ip)) L.fautes.push({ k, t: L.now, ...o }); };
X.propre = L => !(L.fautes || []).length;
// À appeler avant chaque contact : rend l'avertissement à afficher, ou ''
X.contact = (L, ip) => { if (ip === '127.0.0.1' || ip === '198.51.100.10') return ''; const r = X.carnet.permis(L, ip); if (!r) return ''; X.faute(L, 'mandat', { ip, pq: r }); return `[Mandat] ${r}.\n[Mandat] La mission est perdue, même si la commande aboutit. Réinitialise-la.\n`; };

// ------------------------------------------------------------------ journaux des cibles : ce que la défense verra
X.log = (L, H, f, l) => { const n = H.fs[f]; if (!n) return; n.c = (n.c + l + '\n').slice(-9000); n.t = L.now; };
X.auth = (L, H, prog, txt) => X.log(L, H, '/var/log/auth.log', `${X.iso(L.now)}.${String(100000 + (L.sn * 7919) % 899999)}+0${X.tz(L.now)}:00 ${H.n} ${prog}[${800 + L.sn}]: ${txt}`);

// ------------------------------------------------------------------ serveur web
const TITRE = { 200: 'OK', 301: 'Moved Permanently', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed', 429: 'Too Many Requests' };
const page = s => `<html>\n<head><title>${s} ${TITRE[s]}</title></head>\n<body>\n<center><h1>${s} ${TITRE[s]}</h1></center>\n<hr><center>nginx/1.22.1</center>\n</body>\n</html>\n`;
const bloc = (conf, p) => { let r = null; for (const m of conf.matchAll(/location\s+(?:\^~\s+|=\s+)?(\S+)\s*\{([^}]*)\}/g)) if (p.startsWith(m[1]) && (!r || m[1].length > r[0].length)) r = [m[1], m[2]]; return r; };
X.http = (L, H, port, m, chemin, o = {}) => {
  const z = H.ports[port], q = chemin.split('?'), p = X.norm('/', decodeURIComponent(q[0])) + (/.\/$/.test(q[0]) ? '/' : ''); let s = 200, b = '', ty = 'text/html', plus = {};
  if (z.app) { const r = z.app(L, H, m, p, q[1] || '', o) || { s: 404 }; s = r.s || 200; b = r.b == null ? page(s) : r.b; ty = r.ty || ty; }
  else {
    const conf = H.svc.nginx.conf[port] || '', loc = bloc(conf, p), f = X.norm(z.racine, '.' + p), n = H.fs[f], lit = k => X.peut(H, 'www-data', k, 'r');
    if (loc && /deny\s+all|return\s+403/.test(loc[1])) s = 403; else if (loc && /return\s+404/.test(loc[1])) s = 404; else if (m !== 'GET' && m !== 'HEAD') s = 405; else if (!n) s = 404;
    else if (n.d) { const i = H.fs[f.replace(/\/$/, '') + '/index.html']; if (!p.endsWith('/')) { s = 301; plus.Location = p + '/'; } else if (i) b = i.c; else if (/autoindex\s+on/.test(conf) && X.peut(H, 'www-data', f, 'x')) b = `<html>\n<head><title>Index of ${p}</title></head>\n<body>\n<h1>Index of ${p}</h1><hr><pre><a href="../">../</a>\n${X.enfants(H, f).map(k => { const c = H.fs[k], nm = X.base(k) + (c.d ? '/' : ''), d = new Date(c.t); return `<a href="${nm}">${nm}</a>${' '.repeat(Math.max(1, 51 - nm.length))}${p2(d.getUTCDate())}-${X.MOIS[d.getUTCMonth()]}-${d.getUTCFullYear()} ${X.heure(c.t)}${String(c.d ? '-' : X.taille(c.c)).padStart(20)}`; }).join('\n')}\n</pre><hr></body>\n</html>\n`; else s = 403; }
    else if (!lit(f)) s = 403; else { b = n.c; ty = /\.html$/.test(f) ? 'text/html' : /\.json$/.test(f) ? 'application/json' : /\.(txt|log|md)$/.test(f) ? 'text/plain' : 'application/octet-stream'; }
    if (s !== 200) b = page(s);
  }
  if (H.fs['/var/log/nginx/access.log']) X.log(L, H, '/var/log/nginx/access.log', `${o.de || '198.51.100.10'} - - [${X.clf(L.now)}] "${m} ${chemin} HTTP/1.1" ${s} ${X.taille(b)} "-" "${o.ua || 'curl/8.5.0'}"`);
  return { s, b, ty, plus, titre: TITRE[s] || '' };
};

// ------------------------------------------------------------------ règles sudo, lues dans les vrais fichiers
X.sudo = (H, u) => { const o = [], g = (H.users[u] || { groupes: [] }).groupes; Object.keys(H.fs).filter(k => k === '/etc/sudoers' || /^\/etc\/sudoers\.d\/[^.~]+$/.test(k)).forEach(k => H.fs[k].c.split('\n').forEach(l => { const m = /^\s*(%?[\w-]+)\s+\S+\s*=\s*\(([^)]*)\)\s*(NOPASSWD:)?\s*(.+)$/.exec(l); if (m && (m[1] === u || (m[1][0] === '%' && g.includes(m[1].slice(1))))) o.push({ qui: m[2], np: !!m[3], cmd: m[4].split(',').map(x => x.trim()) }); })); return o; };

// ------------------------------------------------------------------ sauvegarde : seulement l'écart avec le labo de départ
const egal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
X.snapshot = L => {
  const N = X.neuf(L.def, L.graine), d = {};
  for (const [n, H] of Object.entries(L.H)) { const O = N.H[n], e = {}, fs = {}; for (const k of new Set([...Object.keys(H.fs), ...Object.keys(O.fs)])) if (!egal(H.fs[k], O.fs[k])) fs[k] = H.fs[k] || 0; if (Object.keys(fs).length) e.fs = fs; for (const k of ['users', 'svc', 'etat']) if (!egal(H[k], O[k])) e[k] = H[k]; if (Object.keys(e).length) d[n] = e; }
  return JSON.stringify({ v: 1, now: L.now, graine: L.graine, sn: L.sn, d, jrn: L.jrn, ev: L.ev, ui: L.ui, carnet: { ...L.carnet, regles: { ...L.carnet.regles, lettre: undefined } }, fautes: L.fautes, courrier: L.courrier, relu: L.relu });
};
X.restore = (def, s) => {
  const o = typeof s === 'string' ? JSON.parse(s) : clone(s), L = X.neuf(def, o.graine); for (const [n, e] of Object.entries(o.d)) { const H = L.H[n]; if (!H) continue; for (const [k, v] of Object.entries(e.fs || {})) if (v) H.fs[k] = v; else delete H.fs[k]; for (const k of ['users', 'svc', 'etat']) if (e[k]) H[k] = e[k]; }
  Object.assign(L, { now: o.now, sn: o.sn, jrn: o.jrn, ev: o.ev, ui: o.ui || {}, carnet: { ...o.carnet, regles: { ...o.carnet.regles, lettre: (def.monde || {}).lettre || '' } }, fautes: o.fautes, courrier: o.courrier || [], relu: o.relu, R: {} }); return L;
};
// Le journal garde toutes les commandes ; les sorties les plus anciennes, que rien ne cite, sont raccourcies
X.alleger = L => { let t = L.jrn.reduce((s, z) => s + (z.out || '').length, 0); if (t < 34000) return; const c = new Set([...L.carnet.notes.flatMap(z => z.cmd), ...Object.values(L.carnet.etapes).flat().map(z => z.s)]); for (const z of L.jrn.slice(0, -12)) { if (t < 26000) break; const n = (z.out || '').length; if (n > 160 && !c.has(z.s)) { z.out = z.out.slice(0, 120) + '\n[… sortie raccourcie dans le journal]'; t -= n - z.out.length; } } if (L.jrn.length > 320) L.jrn.splice(0, L.jrn.length - 320); };
})(typeof window !== 'undefined' ? window : globalThis);

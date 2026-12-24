/* Uptime · Identité numérique et preuve électronique (BTS SIO SISR) — modèle, sans DOM. Exposé sous window.IDN.
   Une vraie fonction SHA-256 calcule les empreintes sur le contenu réel des fichiers ; les signatures, certificats et jetons
   d'horodatage sont des objets qui gardent l'empreinte signée : modifier un fichier casse donc vraiment la vérification.
   Le terminal (engine.js) et les consoles (console.js) lisent et modifient le même état L. */
(function (G) {
'use strict';
const X = G.IDN = {};

// ===================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const p2 = n => String(n).padStart(2, '0');
const MIN = 6e4, H = 36e5, D = 864e5;
const T0 = Date.UTC(2026, 11, 15, 8, 12, 0); // mardi 15 décembre 2026, 9 h 12 à Paris (UTC+1)
const loc = t => new Date(t + H);
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const fmt = {
  jour: t => { const d = loc(t); return `${d.getUTCDate() === 1 ? '1er' : d.getUTCDate()} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; },
  long: t => { const d = loc(t); return `${JOURS[d.getUTCDay()]} ${fmt.jour(t)}, ${d.getUTCHours()} h ${p2(d.getUTCMinutes())}`; },
  court: t => { const d = loc(t); return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; },
  hm: t => { const d = loc(t); return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; },
  iso: t => new Date(t).toISOString().slice(0, 10),
  isoz: t => new Date(t).toISOString().replace(/\.\d+Z$/, 'Z'),
  gmt: t => { const d = new Date(t); return `${MON[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())} ${d.getUTCFullYear()} GMT`; },
  mail: t => { const d = loc(t); return `${DAY[d.getUTCDay()]}, ${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())} +0100`; },
  date: t => { const d = loc(t); return `${DAY[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())} CET ${d.getUTCFullYear()}`; },
  ls: t => { const d = loc(t); return `${MON[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; },
};
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// --- octets, SHA-256 (FIPS 180-4) et base64, écrits à la main : aucune API du navigateur, le même calcul sous Node
const utf8 = s => { const o = []; for (const ch of String(s)) { const c = ch.codePointAt(0); if (c < 0x80) o.push(c); else if (c < 0x800) o.push(0xc0 | c >> 6, 0x80 | c & 63); else if (c < 0x10000) o.push(0xe0 | c >> 12, 0x80 | c >> 6 & 63, 0x80 | c & 63); else o.push(0xf0 | c >> 18, 0x80 | c >> 12 & 63, 0x80 | c >> 6 & 63, 0x80 | c & 63); } return o; };
const K256 = (() => { const k = []; let n = 2; while (k.length < 64) { let p = true; for (let i = 2; i * i <= n; i++) if (n % i === 0) { p = false; break; } if (p) k.push(Math.floor((Math.cbrt(n) % 1) * 4294967296) >>> 0); n++; } return k; })();
function sha256(input) {
  const b = Array.isArray(input) ? input.slice() : utf8(input); const n = b.length;
  b.push(0x80); while (b.length % 64 !== 56) b.push(0);
  const hi = Math.floor(n / 536870912), lo = (n << 3) >>> 0;
  for (const w of [hi, lo]) b.push(w >>> 24 & 255, w >>> 16 & 255, w >>> 8 & 255, w & 255);
  const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const r = (x, k) => x >>> k | x << 32 - k; const w = new Array(64);
  for (let i = 0; i < b.length; i += 64) {
    for (let t = 0; t < 16; t++) w[t] = (b[i + 4 * t] << 24 | b[i + 4 * t + 1] << 16 | b[i + 4 * t + 2] << 8 | b[i + 4 * t + 3]) >>> 0;
    for (let t = 16; t < 64; t++) { const a = w[t - 15], c = w[t - 2]; w[t] = (w[t - 16] + (r(a, 7) ^ r(a, 18) ^ a >>> 3) + w[t - 7] + (r(c, 17) ^ r(c, 19) ^ c >>> 10)) >>> 0; }
    let [A, B, C, E0, F, Q, P, S] = h;
    for (let t = 0; t < 64; t++) {
      const t1 = (S + (r(F, 6) ^ r(F, 11) ^ r(F, 25)) + (F & Q ^ ~F & P) + K256[t] + w[t]) >>> 0;
      const t2 = ((r(A, 2) ^ r(A, 13) ^ r(A, 22)) + (A & B ^ A & C ^ B & C)) >>> 0;
      S = P; P = Q; Q = F; F = (E0 + t1) >>> 0; E0 = C; C = B; B = A; A = (t1 + t2) >>> 0;
    }
    [A, B, C, E0, F, Q, P, S].forEach((v, k) => { h[k] = (h[k] + v) >>> 0; });
  }
  return h.map(v => v.toString(16).padStart(8, '0')).join('');
}
const unhex = h => (h.match(/../g) || []).map(x => parseInt(x, 16));
// octets pseudo-aléatoires mais reproductibles, tirés de SHA-256 : clés, numéros de série, contenus binaires
const bytes = (seed, n) => { let o = [], i = 0; while (o.length < n) o = o.concat(unhex(sha256(seed + '#' + i++))); return o.slice(0, n); };
const hexOf = (seed, n) => bytes(seed, n).map(x => x.toString(16).padStart(2, '0')).join('');
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const b64 = a => { let o = ''; for (let i = 0; i < a.length; i += 3) { const x = a[i] << 16 | (a[i + 1] || 0) << 8 | (a[i + 2] || 0); o += B64[x >> 18] + B64[x >> 12 & 63] + (i + 1 < a.length ? B64[x >> 6 & 63] : '=') + (i + 2 < a.length ? B64[x & 63] : '='); } return o; };
const unb64 = s => { const o = []; const c = String(s).replace(/[^A-Za-z0-9+/]/g, ''); for (let i = 0; i < c.length; i += 4) { const v = [0, 1, 2, 3].map(k => c[i + k] ? B64.indexOf(c[i + k]) : 0); const x = v[0] << 18 | v[1] << 12 | v[2] << 6 | v[3]; o.push(x >> 16 & 255); if (c[i + 2]) o.push(x >> 8 & 255); if (c[i + 3]) o.push(x & 255); } return o; };
const fromUtf8 = a => { try { return decodeURIComponent(a.map(x => '%' + x.toString(16).padStart(2, '0')).join('')); } catch (e) { return a.map(x => x < 128 && x > 8 ? String.fromCharCode(x) : '�').join(''); } };
const colon = h => (h.match(/../g) || []).join(':').toUpperCase();
const wrap64 = s => (s.match(/.{1,64}/g) || []).join('\n');
const pem = (tag, b) => `-----BEGIN ${tag}-----\n${wrap64(b)}\n-----END ${tag}-----\n`;
X.util = { clone, fmt, esc, sha256, utf8, bytes, hexOf, b64, unb64, fromUtf8, colon, pem, MIN, H, D, p2, loc };
X.T0 = T0;

// ===================================================================== journal d'événements (observations)
const ev = (L, k, o = {}) => { L.ev.push(Object.assign({ k, t: L.now }, o)); if (L.ev.length > 400) L.ev.splice(0, L.ev.length - 400); };
const has = (L, k, f = () => true) => L.ev.some(e => e.k === k && f(e));
X.ev = ev; X.has = has;

// ===================================================================== fichiers : texte (string) ou objet binaire { bin, … }
const HOME = '/home/alternant';
const norm = p => { const o = []; for (const s of String(p).split('/')) { if (!s || s === '.') continue; if (s === '..') o.pop(); else o.push(s); } return '/' + o.join('/'); };
const dirOf = p => p.slice(0, p.lastIndexOf('/')) || '/';
const baseOf = p => p.slice(p.lastIndexOf('/') + 1);
const isDir = (L, p) => p === '/' || L.dirs.includes(p);
const read = (L, p) => { const f = L.fs[p]; return f ? f.c : null; };
const mkdirp = (L, p) => { const parts = p.split('/').filter(Boolean); let c = ''; for (const s of parts) { c += '/' + s; if (!L.dirs.includes(c)) L.dirs.push(c); } };
const write = (L, p, c, o = {}) => { mkdirp(L, dirOf(p)); const old = L.fs[p]; L.fs[p] = { c, m: o.m != null ? o.m : old ? old.m : 0o644, t: o.t != null ? o.t : L.now }; return p; };
const del = (L, p) => { delete L.fs[p]; };
const list = (L, d) => { const pre = d === '/' ? '/' : d + '/'; const o = []; for (const x of L.dirs) if (x.startsWith(pre) && x.length > pre.length && !x.slice(pre.length).includes('/')) o.push([x.slice(pre.length), 'd']); for (const x in L.fs) if (x.startsWith(pre) && !x.slice(pre.length).includes('/')) o.push([x.slice(pre.length), 'f']); return o.sort((a, b) => a[0].toLowerCase() < b[0].toLowerCase() ? -1 : 1); };
// octets réels d'un contenu : le texte en UTF-8, un objet binaire à partir de tous ses champs (toute différence change l'empreinte)
const SIZES = { sig: 384, tsq: 91, tsr: 2874, der: 1180 };
const raw = c => typeof c === 'string' ? utf8(c) : c.bin === 'enc' ? utf8('Salted__').concat(bytes('enc|' + c.salt + '|' + c.pass + '|' + c.pt, Math.ceil((utf8(c.pt).length + 1) / 16) * 16 + 8)) : bytes(c.bin + '|' + JSON.stringify(c), SIZES[c.bin] || 256);
const size = c => typeof c === 'string' ? utf8(c).length : c.bin === 'enc' ? 16 + Math.ceil((utf8(c.pt).length + 1) / 16) * 16 : SIZES[c.bin] || 256;
const shaOf = c => sha256(raw(c));
const text = c => typeof c === 'string' ? c : fromLatin(raw(c).slice(0, 160));
const fromLatin = a => a.map(x => x >= 32 && x < 127 ? String.fromCharCode(x) : '�').join('');
X.HOME = HOME; X.fs = { norm, dirOf, baseOf, isDir, read, mkdirp, write, del, list, size, shaOf, text, raw };

// ===================================================================== clés RSA (objets) et leurs fichiers PEM
const privB64 = k => b64([0x30, 0x82, 0x04, 0xbd, 2, 1, 0].concat(bytes('priv|' + k.id, k.bits === 2048 ? 1210 : 1786)));
const pubB64 = k => b64([0x30, 0x82, 0x01, k.bits === 2048 ? 0x22 : 0xa2, 0x30, 0x0d, 6, 9, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 1, 1, 1, 5, 0, 3, 0x82, 1].concat(bytes('pub|' + k.id, k.bits === 2048 ? 272 : 400)));
const privPem = k => pem('PRIVATE KEY', privB64(k));
const pubPem = k => pem('PUBLIC KEY', pubB64(k));
const newKey = (L, bits = 2048) => { const k = { id: 'k' + (++L.seq) + '-' + sha256('k' + L.seq + '|' + L.now).slice(0, 6), bits }; L.keys.push(k); return k; };
const strip = s => String(s).replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
const findKey = (L, c) => { if (typeof c !== 'string') return null; const s = strip(c); const priv = /BEGIN PRIVATE KEY/.test(c), pub = /BEGIN PUBLIC KEY/.test(c); for (const k of L.keys.concat(WKEYS)) { if (priv && s === privB64(k)) return { k, priv: true }; if (pub && s === pubB64(k)) return { k, priv: false }; } return null; };
const WKEYS = [{ id: 'dkim-aur2026', bits: 2048 }, { id: 'ondalis-cachet', bits: 3072 }, { id: 'certalis-tsa', bits: 3072 }];
const DKIM_PUB = pubB64(WKEYS[0]);
const sign = (key, content) => ({ bin: 'sig', key: key.id, sha: shaOf(content) });
const verifySig = (key, sig, content) => !!sig && sig.bin === 'sig' && sig.key === key.id && sig.sha === shaOf(content);
X.keys = { newKey, findKey, privPem, pubPem, sign, verifySig, WKEYS, DKIM_PUB };

// ===================================================================== certificats et sites web
// Autorité de certification fictive « Certalis » : aucune autorité réelle n'est mise en scène.
const DN = { root: 'C=FR, O=Certalis (fictif), CN=Certalis Root R1', inter: 'C=FR, O=Certalis (fictif), CN=Certalis Web CA 3', ev: 'C=FR, O=Certalis (fictif), CN=Certalis Entreprise CA 1' };
const utc = (y, m, d, h = 0, mi = 0) => Date.UTC(y, m - 1, d, h, mi);
const CERTS = {
  www: { subj: 'C=FR, L=Paris, O=Aurora Sport, CN=www.aurora-sport.fr', iss: DN.ev, nb: utc(2026, 9, 14), na: utc(2027, 3, 31, 23, 59), san: ['www.aurora-sport.fr', 'aurora-sport.fr'], type: 'OV' },
  boutique: { subj: 'CN=boutique.aurora-sport.fr', iss: DN.inter, nb: utc(2026, 5, 27), na: utc(2026, 12, 12, 23, 59), san: ['boutique.aurora-sport.fr'], type: 'DV' },
  boutique2: { subj: 'CN=boutique.aurora-sport.fr', iss: DN.inter, nb: utc(2026, 12, 15), na: utc(2027, 3, 14, 23, 59), san: ['boutique.aurora-sport.fr'], type: 'DV' },
  billets: { subj: 'CN=billets.aurora-sport.fr', iss: DN.inter, nb: utc(2026, 11, 2), na: utc(2027, 1, 30, 23, 59), san: ['billets.aurora-sport.fr'], type: 'DV' },
  wiki: { subj: 'O=Aurora Sport, CN=wiki.aurora.local', iss: 'O=Aurora Sport, CN=wiki.aurora.local', nb: utc(2025, 1, 6), na: utc(2035, 1, 4), san: ['wiki.aurora.local'], type: 'auto', self: true },
  promo: { subj: 'CN=aurora-sport-promo.fr', iss: DN.inter, nb: utc(2026, 12, 11, 21), na: utc(2027, 3, 11, 21), san: ['aurora-sport-promo.fr', 'www.aurora-sport-promo.fr'], type: 'DV' },
  ondalis: { subj: 'C=FR, O=Ondalis (fictif), CN=www.ondalis.example', iss: DN.ev, nb: utc(2026, 10, 5), na: utc(2027, 4, 22, 23, 59), san: ['www.ondalis.example', 'depot.ondalis.example'], type: 'OV' },
  domaria: { subj: 'CN=www.domaria.example', iss: DN.inter, nb: utc(2026, 11, 20), na: utc(2027, 2, 17, 23, 59), san: ['www.domaria.example', 'espace-client.domaria.example'], type: 'DV' },
  certalis: { subj: 'C=FR, O=Certalis (fictif), CN=www.certalis.example', iss: DN.ev, nb: utc(2026, 8, 1), na: utc(2027, 2, 16, 23, 59), san: ['www.certalis.example', 'tsa.certalis.example'], type: 'OV' },
};
for (const k in CERTS) { const c = CERTS[k]; c.id = k; c.serial = '04' + hexOf('serial|' + k, 15); c.fp = colon(sha256('cert|' + k)); c.pem = pem('CERTIFICATE', b64([0x30, 0x82, 0x04, 0x98].concat(bytes('cert|' + k, 1176)))); c.mod = 'pub|' + k; }
const cnOf = dn => (/CN=([^,]+)/.exec(dn) || [])[1] || '';
const oOf = dn => (/(?:^|, )O=([^,]+)/.exec(dn) || [])[1] || '';
const findCert = c => typeof c !== 'string' ? null : Object.values(CERTS).find(x => c.replace(/\s/g, '').includes(strip(x.pem))) || null;
const SITES = {
  'www.aurora-sport.fr': { ip: '203.0.113.80', cert: 'www', title: 'Aurora Sport', page: 'aurora' },
  'aurora-sport.fr': { ip: '203.0.113.80', cert: 'www', title: 'Aurora Sport', page: 'aurora' },
  'boutique.aurora-sport.fr': { ip: '203.0.113.81', cert: 'boutique', title: 'Boutique Aurora', page: 'boutique' },
  'billetterie.aurora-sport.fr': { ip: '203.0.113.82', cert: 'billets', title: 'Billetterie Aurora', page: 'billetterie' },
  'wiki.aurora.local': { ip: '10.20.30.60', cert: 'wiki', title: 'Wiki du service informatique', page: 'wiki' },
  'aurora-sport-promo.fr': { ip: '192.0.2.66', cert: 'promo', title: 'Aurora Sport · Déstockage officiel', page: 'promo', fraud: true },
  'www.ondalis.example': { ip: '198.51.100.20', cert: 'ondalis', title: 'Ondalis, services informatiques', page: 'ondalis' },
  'depot.ondalis.example': { ip: '198.51.100.21', cert: 'ondalis', title: 'Dépôt de fichiers Ondalis', page: 'depot' },
  'www.certalis.example': { ip: '198.51.100.60', cert: 'certalis', title: 'Certalis, autorité de certification', page: 'certalis' },
  'tsa.certalis.example': { ip: '198.51.100.61', cert: 'certalis', title: 'Service d’horodatage', page: 'tsa' },
};
const siteCert = (L, host) => { const s = SITES[host]; if (!s) return null; return CERTS[(L.certFix && L.certFix[host]) || s.cert]; };
const nameOK = (c, host) => c.san.some(s => s === host || (s.startsWith('*.') && host.split('.').slice(1).join('.') === s.slice(2)));
// contrôle fait par un navigateur : autorité connue, dates, nom
function checkCert(L, c, host) {
  if (c.self) return { ok: false, code: 18, chrome: 'NET::ERR_CERT_AUTHORITY_INVALID', ssl: 'self-signed certificate', why: 'autorite' };
  if (L.now > c.na) return { ok: false, code: 10, chrome: 'NET::ERR_CERT_DATE_INVALID', ssl: 'certificate has expired', why: 'date' };
  if (L.now < c.nb) return { ok: false, code: 9, chrome: 'NET::ERR_CERT_DATE_INVALID', ssl: 'certificate is not yet valid', why: 'date' };
  if (host && !nameOK(c, host)) return { ok: false, code: 62, chrome: 'NET::ERR_CERT_COMMON_NAME_INVALID', ssl: 'hostname mismatch', why: 'nom' };
  return { ok: true, code: 0, ssl: 'ok' };
}
X.certs = { CERTS, SITES, siteCert, checkCert, nameOK, findCert, cnOf, oOf, DN };

// contenu HTML des sites (curl, « enregistrer la page »)
const html = (title, body) => `<!doctype html>\n<html lang="fr">\n<head>\n  <meta charset="utf-8">\n  <title>${title}</title>\n</head>\n<body>\n${body}\n</body>\n</html>\n`;
const DEPOT = {
  '/aurora/guide-bornes.pdf': '%PDF-1.7\nOndalis - Guide d’installation des bornes de billetterie\nVersion 2.3 - décembre 2026\n\n1. Brancher la borne sur le switch du guichet, port 12.\n2. Attendre l’adresse donnée par le DHCP.\n3. Ouvrir la page de réglage : https://billetterie.aurora-sport.fr/bornes\n4. Saisir le code remis en main propre par Ondalis.\n5. En cas de doute, appeler Ondalis au numéro du contrat.\n%%EOF\n',
  '/aurora/ondalis-cachet.pub': null,
};
DEPOT['/aurora/ondalis-cachet.pub'] = pubPem(WKEYS[1]);
function fetch(L, host, path = '/') {
  const s = SITES[host]; if (!s) return null;
  if (s.page === 'depot') { if (path === '/' || path === '/aurora/') return { type: 'text/html', c: html(s.title, '  <h1>Dépôt Ondalis</h1>\n  <ul>\n' + Object.keys(DEPOT).map(k => `    <li><a href="${k}">${k}</a></li>`).join('\n') + '\n  </ul>') }; return DEPOT[path] ? { type: 'application/octet-stream', c: DEPOT[path] } : { status: 404, type: 'text/html', c: html('404 Not Found', '  <h1>Not Found</h1>') }; }
  if (s.page === 'tsa') return path === '/tsa-chaine.pem' ? { type: 'application/x-pem-file', c: TSA_PEM } : { type: 'text/html', c: html(s.title, '  <p>Envoyer une requête RFC 3161 sur /tsr (POST, application/timestamp-query).</p>') };
  // les mentions légales d'un vrai site : qui édite, qui héberge, comment joindre (ce que le faux site n'affiche pas)
  if (path === '/mentions-legales' && host.endsWith(DOM)) return { type: 'text/html', c: html('Mentions légales', '  <h1>Mentions légales</h1>\n  <p>Éditeur : Aurora Sport, association fictive de l’atelier, Paris.</p>\n  <p>Directrice de la publication : Claire Dumas.</p>\n  <p>Hébergement : Aurora Sport, sur ses propres serveurs.</p>\n  <p>Contact : contact@aurora-sport.fr</p>\n  <p>Seules adresses officielles : aurora-sport.fr et ses sous-domaines.</p>\n  <p>Signaler un faux site : domaines@aurora-sport.fr</p>') };
  if (path !== '/' && !(s.page === 'promo' && path === '/paiement')) return { status: 404, type: 'text/html', c: html('404 Not Found', '  <h1>Not Found</h1>') };
  const B = {
    aurora: '  <h1>Aurora Sport</h1>\n  <p>Billetterie, boutique et vie du club.</p>\n  <p>Nos seules adresses : www.aurora-sport.fr et ses sous-domaines.</p>\n  <a href="/mentions-legales">Mentions légales</a>',
    boutique: '  <h1>Boutique Aurora</h1>\n  <p>Maillot 2026-2027 : 79,00 €</p>', billetterie: '  <h1>Billetterie Aurora</h1>\n  <p>Prochain match : samedi 19 décembre 2026.</p>',
    wiki: '  <h1>Wiki du service informatique</h1>\n  <p>Procédures internes.</p>', ondalis: '  <h1>Ondalis</h1>\n  <p>Prestataire informatique d’Aurora.</p>', certalis: '  <h1>Certalis</h1>\n  <p>Autorité de certification et horodatage (fictif).</p>',
    promo: '  <h1>AURORA SPORT - DESTOCKAGE OFFICIEL -70%</h1>\n  <p>Maillot 2026-2027 : 23,70 EUR. Plus que 12 exemplaires !</p>\n  <form action="/paiement" method="post">\n    <input name="carte" placeholder="Numero de carte">\n    <input name="crypto" placeholder="Cryptogramme">\n    <button>Payer maintenant</button>\n  </form>\n  <!-- aucune mention legale, aucun contact -->',
  };
  return { type: 'text/html', c: html(s.title, B[s.page] || '') };
}
X.fetch = fetch;

// ===================================================================== horodatage (RFC 3161)
const TSA_DN = 'C=FR, O=Certalis (fictif), CN=Certalis Horodatage qualifie 2026';
const TSA_PEM = pem('CERTIFICATE', b64([0x30, 0x82, 0x05, 0x10].concat(bytes('cert|tsa', 1296))));
const tsQuery = (L, content, cert) => ({ bin: 'tsq', sha: shaOf(content), nonce: '0x' + hexOf('nonce|' + (++L.seq), 8).toUpperCase(), cert: !!cert });
const tsReply = (L, q) => ({ bin: 'tsr', sha: q.sha, nonce: q.nonce, t: L.now, serial: '0x' + hexOf('ts|' + (++L.seq), 4).toUpperCase(), tsa: TSA_DN });
const tsCheck = (tsr, content) => !!tsr && tsr.bin === 'tsr' && tsr.sha === shaOf(content);
X.ts = { query: tsQuery, reply: tsReply, check: tsCheck, PEM: TSA_PEM, DN: TSA_DN };

// ===================================================================== DNS : zone d'Aurora (modifiable) et zones extérieures (fixes)
const DOM = 'aurora-sport.fr', PROMO = 'aurora-sport-promo.fr';
const IPS = { relais: '203.0.113.10', relais2: '203.0.113.11', web: '203.0.113.80', boutique: '203.0.113.81', ondalis: '198.51.100.40', fraude: '192.0.2.66', transfert: '198.51.100.200' };
const baseZone = () => [
  ['@', 'NS', 'ns1.domaria.example'], ['@', 'NS', 'ns2.domaria.example'], ['@', 'A', IPS.web], ['@', 'MX', '10 mx01.' + DOM], ['@', 'MX', '20 mx02.' + DOM],
  ['www', 'A', IPS.web], ['boutique', 'A', IPS.boutique], ['billetterie', 'A', '203.0.113.82'], ['mx01', 'A', IPS.relais], ['mx02', 'A', IPS.relais2],
  ['@', 'TXT', 'domaria-verification=8f41c7'],
].map(([name, type, value], i) => ({ id: 'r' + i, name, type, value, ttl: 3600 }));
const EXT = [
  [PROMO, 'A', IPS.fraude], [PROMO, 'NS', 'ns1.hebergo.example'], [PROMO, 'NS', 'ns2.hebergo.example'], [PROMO, 'MX', '10 mail.' + PROMO], ['mail.' + PROMO, 'A', IPS.fraude],
  [PROMO, 'TXT', 'v=spf1 ip4:' + IPS.fraude + ' -all'], ['promo2026._domainkey.' + PROMO, 'TXT', 'v=DKIM1; k=rsa; p=' + pubB64({ id: 'promo', bits: 2048 })], ['_dmarc.' + PROMO, 'TXT', 'v=DMARC1; p=reject'],
  ['_spf.ondalis.example', 'TXT', 'v=spf1 ip4:198.51.100.40 ip4:198.51.100.41 -all'], ['ondalis.example', 'TXT', 'v=spf1 include:_spf.ondalis.example -all'], ['ondalis.example', 'MX', '10 mx.ondalis.example'],
  ['rebond.envoi-masse.example', 'TXT', 'v=spf1 ip4:' + IPS.fraude + ' -all'],
];
for (const h in SITES) if (!h.endsWith(DOM) && !EXT.some(r => r[0] === h && r[1] === 'A')) EXT.push([h, 'A', SITES[h].ip]);
const fqdn = n => n === '@' ? DOM : n + '.' + DOM;
function resolve(L, name, type = 'A') {
  name = String(name).toLowerCase().replace(/\.$/, '');
  const own = name === DOM || name.endsWith('.' + DOM);
  const all = own ? L.zone.map(r => ({ name: fqdn(r.name), type: r.type, data: r.value, ttl: r.ttl })) : EXT.filter(r => r[0] === name || r[0].endsWith('.' + name)).map(r => ({ name: r[0], type: r[1], data: r[2], ttl: 3600 }));
  const here = all.filter(r => r.name === name);
  const bought = L.domains.find(d => d.name === name && d.name !== DOM);
  if (bought && type === 'A') return { status: 'NOERROR', ans: [{ name, type: 'A', data: IPS.web, ttl: 3600 }] };
  const exists = here.length || all.some(r => r.name.endsWith('.' + name)) || bought;
  return { status: exists ? 'NOERROR' : 'NXDOMAIN', ans: here.filter(r => r.type === type) };
}
const txt = (L, n) => resolve(L, n, 'TXT').ans.map(r => r.data);
X.dns = { DOM, PROMO, IPS, resolve, txt, fqdn, baseZone };

// ===================================================================== SPF, DKIM, DMARC : évaluation réelle à partir de la zone publiée
const tags = s => { const o = {}; for (const part of String(s).split(';')) { const i = part.indexOf('='); if (i > 0) o[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim(); } return o; };
const inNet = (ip, net) => { const [a, l] = net.split('/'); const n = x => x.split('.').reduce((s, v) => s * 256 + +v, 0) >>> 0; const k = l == null ? 32 : +l; if (!/^\d+\.\d+\.\d+\.\d+$/.test(a) || !(k >= 0 && k <= 32)) return null; const m = k === 0 ? 0 : (0xffffffff << 32 - k) >>> 0; return ((n(ip) & m) >>> 0) === ((n(a) & m) >>> 0); };
const Q = { '+': 'pass', '-': 'fail', '~': 'softfail', '?': 'neutral' };
function spf(L, domain, ip, ctx = { n: 0, trace: [] }) {
  const rec = txt(L, domain).filter(t => /^v=spf1(\s|$)/i.test(t));
  if (!rec.length) return { r: 'none', why: `aucun enregistrement SPF pour ${domain}`, trace: ctx.trace };
  if (rec.length > 1) return { r: 'permerror', why: `${rec.length} enregistrements SPF pour ${domain} : un seul est permis`, trace: ctx.trace };
  for (const term of rec[0].trim().split(/\s+/).slice(1)) {
    const m = /^([+\-~?]?)([a-z0-9]+)(?:[:=](.+))?$/i.exec(term); if (!m) return { r: 'permerror', why: `terme illisible « ${term} »`, trace: ctx.trace };
    const q = Q[m[1] || '+'], k = m[2].toLowerCase(), v = m[3]; let hit = false;
    if (k === 'all') hit = true;
    else if (k === 'ip4') { const r = inNet(ip, v || ''); if (r === null) return { r: 'permerror', why: `adresse invalide dans « ${term} »`, trace: ctx.trace }; hit = r; }
    else if (k === 'ip6') hit = false;
    else if (['a', 'mx', 'include', 'exists', 'redirect'].includes(k)) {
      if (++ctx.n > 10) return { r: 'permerror', why: 'plus de dix recherches DNS', trace: ctx.trace };
      if (k === 'a') hit = resolve(L, v || domain, 'A').ans.some(x => x.data === ip);
      else if (k === 'mx') hit = resolve(L, v || domain, 'MX').ans.some(x => resolve(L, x.data.split(' ')[1], 'A').ans.some(y => y.data === ip));
      else if (k === 'include') { const s = spf(L, v, ip, ctx); if (s.r === 'permerror' || s.r === 'none') return { r: 'permerror', why: `include:${v} inutilisable (${s.why})`, trace: ctx.trace }; hit = s.r === 'pass'; }
    } else return { r: 'permerror', why: `mot inconnu « ${term} »`, trace: ctx.trace };
    ctx.trace.push([term, hit]);
    if (hit) return { r: q, why: `« ${term} » correspond à ${ip}`, trace: ctx.trace };
  }
  return { r: 'neutral', why: 'aucun terme ne correspond', trace: ctx.trace };
}
function dkim(L, d, s, keyB64) {
  const rec = txt(L, `${s}._domainkey.${d}`);
  if (!rec.length) return { r: 'permerror', why: `pas de clé publique dans ${s}._domainkey.${d}` };
  const t = tags(rec[0]); if (!/^v=DKIM1/.test(rec[0].trim()) && t.v !== 'DKIM1') return { r: 'permerror', why: 'enregistrement DKIM illisible' };
  return String(t.p || '').replace(/[\s"]/g, '') === keyB64 ? { r: 'pass', why: 'la clé publiée correspond à la signature' } : { r: 'fail', why: 'la clé publiée ne correspond pas à la signature' };
}
const orgDom = d => String(d).split('.').slice(-2).join('.');
function dmarcRec(L, domain) {
  const rec = txt(L, '_dmarc.' + domain).filter(t => /^v=DMARC1\s*(;|$)/.test(t.trim()));
  if (rec.length !== 1) return { ok: false, err: rec.length ? 'plusieurs enregistrements DMARC : ils sont tous ignorés' : txt(L, '_dmarc.' + domain).length ? 'l’enregistrement doit commencer par « v=DMARC1 » (majuscules comprises)' : 'aucun enregistrement DMARC' };
  const t = tags(rec[0]); const p = ['none', 'quarantine', 'reject'].includes(t.p) ? t.p : 'none';
  return { ok: true, p, rua: t.rua || null, t: t.t === 'y', raw: rec[0], tags: t, bad: t.p && t.p !== p ? t.p : null };
}
// m : { ip, from (domaine affiché), mf (domaine d'enveloppe), dkim: [{ d, s, key }] }
function auth(L, m) {
  const s = spf(L, m.mf, m.ip); const sAl = orgDom(m.mf) === orgDom(m.from);
  const dk = (m.dkim || []).map(k => Object.assign({ d: k.d, s: k.s, al: orgDom(k.d) === orgDom(m.from) }, k.d === DOM ? dkim(L, k.d, k.s, k.key || DKIM_PUB) : k.bad ? { r: 'fail', why: 'corps modifié en route' } : { r: 'pass', why: 'clé du domaine signataire' }));
  const rec = dmarcRec(L, orgDom(m.from)); const pass = (s.r === 'pass' && sAl) || dk.some(k => k.r === 'pass' && k.al);
  let disp = 'none'; if (rec.ok && !pass) disp = rec.t ? { none: 'none', quarantine: 'none', reject: 'quarantine' }[rec.p] : rec.p;
  return { spf: { r: s.r, d: m.mf, al: sAl, why: s.why }, dkim: dk, dmarc: { r: rec.ok ? pass ? 'pass' : 'fail' : 'none', p: rec.ok ? rec.p : null, err: rec.err, disp } };
}
const FLOWS = [
  { id: 'relais', who: 'Relais de messagerie d’Aurora (mx01)', legit: true, n: 418, ip: IPS.relais, from: DOM, mf: DOM, dkim: [{ d: DOM, s: 'aur2026' }] },
  { id: 'infolettre', who: 'Plateforme d’infolettre d’Ondalis', legit: true, n: 1860, ip: IPS.ondalis, from: DOM, mf: DOM, dkim: [{ d: 'ondalis.example', s: 'env1' }] },
  { id: 'boutique', who: 'Serveur de la boutique (confirmations de commande)', legit: true, n: 63, ip: IPS.boutique, from: DOM, mf: DOM, dkim: [] },
  { id: 'transfert', who: 'Redirection automatique d’un partenaire', legit: true, n: 6, ip: IPS.transfert, from: DOM, mf: DOM, dkim: [{ d: DOM, s: 'aur2026' }] },
  { id: 'fraude', who: 'Inconnu, hébergé chez Hebergo', legit: false, n: 97, ip: IPS.fraude, from: DOM, mf: 'rebond.envoi-masse.example', dkim: [] },
];
// attend le lendemain : si un enregistrement DMARC demande des rapports (rua), les destinataires en envoient un
function nextDay(L) {
  L.now += D; const rec = dmarcRec(L, DOM); ev(L, 'jour');
  if (!rec.ok || !rec.rua || !/^mailto:[^@\s]+@/.test(rec.rua)) return null;
  const n = L.reports.length; const rows = FLOWS.map(f => { const a = auth(L, f); return { id: f.id, ip: f.ip, who: f.who, legit: f.legit, n: Math.round(f.n * (1 + ((n * 7) % 5) / 40)), spf: a.spf.r, spfAl: a.spf.al, dkim: a.dkim.length ? a.dkim[0].r : 'none', dkimAl: a.dkim.some(k => k.al), dkimD: a.dkim.length ? a.dkim[0].d : null, dmarc: a.dmarc.r, disp: a.dmarc.disp }; });
  const rep = { id: 'rap' + (n + 1), t: L.now, p: rec.p, raw: rec.raw, rows }; L.reports.push(rep); return rep;
}
const legitOK = L => FLOWS.filter(f => f.legit).every(f => auth(L, f).dmarc.r === 'pass');
const fraudPass = L => auth(L, FLOWS[4]).dmarc.r === 'pass' || spf(L, DOM, IPS.fraude).r === 'pass';
X.mail = { spf, dkim, dmarcRec, auth, tags, FLOWS, nextDay, legitOK, fraudPass, orgDom };

// ===================================================================== messages reçus
const MSGS = [
  { id: 'm1', from: 'Léa Martin <lea@aurora-sport.fr>', dom: DOM, to: 'alternant@aurora-sport.fr', subj: 'Ton programme du jour', dt: -40, ip: IPS.relais, mf: DOM, dkim: [{ d: DOM, s: 'aur2026' }], fraud: false,
    body: 'Bonjour,\n\nTrois clients ont appelé hier : ils ont payé un maillot « à −70 % » sur un site qui porte notre nom. Aurora n’a aucune promotion en cours.\n\nPrends ce dossier avec moi : on commence par savoir quels noms nous appartiennent vraiment.\n\nLéa' },
  { id: 'm2', from: 'Aurora Sport <contact@aurora-sport.fr>', dom: DOM, to: 'client@messagerie.example', subj: 'Déstockage : votre maillot à −70 %', dt: -2700, ip: IPS.fraude, mf: 'rebond.envoi-masse.example', dkim: [], fraud: true, why: 'expediteur',
    body: 'Cher client,\n\nProfitez de notre destockage officiel, plus que 12 exemplaires !\nCommandez ici : https://aurora-sport-promo.fr/\n\nLe service client Aurora' },
  { id: 'm3', from: 'Service client Aurora <service@aurora-sport-promo.fr>', dom: PROMO, to: 'client@messagerie.example', subj: 'Votre commande est bloquée', dt: -2300, ip: IPS.fraude, mf: PROMO, dkim: [{ d: PROMO, s: 'promo2026' }], fraud: true, why: 'domaine',
    body: 'Bonjour,\n\nVotre paiement a echoue. Merci de ressaisir votre carte sous 2 heures :\nhttps://aurora-sport-promo.fr/paiement\n\nAurora Sport' },
  { id: 'm4', from: 'Infolettre Aurora <infolettre@aurora-sport.fr>', dom: DOM, to: 'alternant@aurora-sport.fr', subj: 'Samedi : portes ouvertes au stade', dt: -1500, ip: IPS.ondalis, mf: DOM, dkim: [{ d: 'ondalis.example', s: 'env1' }], fraud: false,
    body: 'Rendez-vous samedi 19 décembre au stade.\nProgramme : https://www.aurora-sport.fr/\n\nCette infolettre est envoyée par notre prestataire Ondalis.' },
  { id: 'm5', from: 'Quentin <quentin@aurora-sport.fr>', dom: DOM, to: 'alternant@aurora-sport.fr', subj: 'Clé publique DKIM à publier', dt: -25, ip: IPS.relais, mf: DOM, dkim: [{ d: DOM, s: 'aur2026' }], fraud: false, dkimKey: true,
    body: 'Salut,\n\nLe relais mx01, notre serveur d’envoi, signe désormais tout notre courrier sortant avec le sélecteur « aur2026 ».\nPublie la clé publique ci-dessous dans la zone, sinon personne ne pourra vérifier la signature.\nLa clé privée, elle, ne quitte pas mx01.\n\nServeurs qui envoient pour aurora-sport.fr, d’après la documentation :\n- mx01 (203.0.113.10) et mx02 (203.0.113.11)\n- la plateforme d’infolettre d’Ondalis (include:_spf.ondalis.example)\n\nJ’ai peut-être oublié quelqu’un : les rapports DMARC nous le diront.\n\nQuentin' },
];
const msgAuth = (L, m) => auth(L, { ip: m.ip, from: m.dom, mf: m.mf, dkim: m.dkim });
function original(L, m) {
  const a = msgAuth(L, m); const t = L.t0 + m.dt * MIN; const ID = sha256(m.id).slice(0, 14);
  const dk = m.dkim.length ? a.dkim.map((k, i) => `dkim=${k.r} header.d=${k.d} header.s=${m.dkim[i].s}`).join(';\n       ') : 'dkim=none';
  return `Return-Path: <${m.mf === m.dom ? m.from.replace(/.*<|>.*/g, '') : 'retour@' + m.mf}>
Received: from ${m.ip === IPS.fraude ? 'vps-66.hebergo.example' : m.ip === IPS.ondalis ? 'envoi40.ondalis.example' : 'mx01.aurora-sport.fr'} (${m.ip})
        by mx.messagerie.example with ESMTPS id ${ID};
        ${fmt.mail(t)}
Authentication-Results: mx.messagerie.example;
       spf=${a.spf.r} (${m.ip}) smtp.mailfrom=${m.mf};
       ${dk};
       dmarc=${a.dmarc.r}${a.dmarc.p ? ` (p=${a.dmarc.p.toUpperCase()} dis=${a.dmarc.disp.toUpperCase()})` : ''} header.from=${m.dom}
${m.dkim.map(k => `DKIM-Signature: v=1; a=rsa-sha256; c=relaxed/relaxed; d=${k.d}; s=${k.s};
        h=from:to:subject:date; bh=${b64(unhex(sha256(m.body)))};
        b=${b64(bytes('b|' + m.id, 48))}…\n`).join('')}From: ${m.from}
To: ${m.to}
Subject: ${m.subj}
Date: ${fmt.mail(t)}
Message-ID: <${ID}@${m.mf}>
Content-Type: text/plain; charset=UTF-8

${m.body}
`;
}
X.msgs = { MSGS, msgAuth, original };

// ===================================================================== noms de domaine : portefeuille chez le bureau d'enregistrement
const baseDomains = () => [{ name: DOM, created: utc(2011, 1, 9, 10, 4), exp: utc(2027, 1, 9, 10, 4), auto: false, lock: false, holder: { type: 'personne', name: 'Bruno Vasseur', mail: 'bruno.vasseur@aurora-sport.fr' }, admin: 'bruno.vasseur@aurora-sport.fr', target: null }];
const OFFERS = [
  { name: 'aurorasport.fr', price: 7.9, use: 'Sans le tiret : l’oubli le plus courant.', good: true },
  { name: 'aurora-sport.com', price: 11.9, use: 'La même marque, avec l’extension que tout le monde essaie.', good: true },
  { name: 'aurora-sp0rt.fr', price: 7.9, use: 'Un zéro à la place du « o » : utile à un fraudeur, donc utile à lui retirer.', good: true },
  { name: 'aurora-sport.shop', price: 34.9, use: 'Une extension de vente en ligne.', good: true },
  { name: 'meilleur-club-de-sport.fr', price: 7.9, use: 'Une expression générale, sans lien avec la marque.', good: false },
];
const TAKEN = { [PROMO]: 'déjà enregistré le 11/12/2026', [DOM]: 'déjà dans ton compte' };
const BUDGET = 40;
const whoisFr = (o) => `%%
%% This is the AFNIC Whois server.
%%
%% complete date format: YYYY-MM-DDThh:mm:ssZ
%%
%% Rights restricted by copyright.
%%

domain:                        ${o.name}
status:                        ACTIVE
${o.lock ? 'eppstatus:                     clientTransferProhibited\n' : 'eppstatus:                     active\n'}hold:                          NO
holder-c:                      ${o.holder.type === 'personne' ? 'ANO00-FRNIC' : o.hid}
admin-c:                       ${o.aid}
tech-c:                        ${o.tid}
registrar:                     ${o.reg.name}
Expiry Date:                   ${fmt.isoz(o.exp)}
created:                       ${fmt.isoz(o.created)}
last-update:                   ${fmt.isoz(o.upd || o.created)}
source:                        FRNIC

${o.ns.map(n => `nserver:                       ${n}`).join('\n')}
source:                        FRNIC

registrar:                     ${o.reg.name}
country:                       ${o.reg.cc}
e-mail:                        ${o.reg.mail}
website:                       ${o.reg.web}
anonymous:                     No
source:                        FRNIC

nic-hdl:                       ${o.holder.type === 'personne' ? 'ANO00-FRNIC' : o.hid}
type:                          ${o.holder.type === 'personne' ? 'PERSON' : 'ORGANIZATION'}
contact:                       ${o.holder.type === 'personne' ? 'Ano Nymous' : o.holder.name}
${o.holder.type === 'personne' ? `registrar:                     ${o.reg.name}\nanonymous:                     YES\nremarks:                       -------------- WARNING --------------\nremarks:                       While the registrar knows him/her,\nremarks:                       this person chose to restrict access\nremarks:                       to his/her personal data. So PLEASE,\nremarks:                       don't send emails to Ano Nymous. This\nremarks:                       address is bogus and there is no hope\nremarks:                       of a reply.\nremarks:                       -------------- WARNING --------------` : `country:                       FR\ne-mail:                        ${o.holder.mail}\nregistrar:                     ${o.reg.name}\nanonymous:                     NO`}
source:                        FRNIC
`;
const REG = { domaria: { name: 'DOMARIA (fictif)', cc: 'FR', mail: 'support@domaria.example', web: 'https://www.domaria.example' }, registrix: { name: 'REGISTRIX (fictif)', cc: 'NL', mail: 'abuse@registrix.example', web: 'https://www.registrix.example' } };
function whois(L, q) {
  q = String(q).toLowerCase(); const upd = `>>> Last update of WHOIS database: ${fmt.isoz(L.now)} <<<`;
  if (q === IPS.fraude) return { ok: true, out: `% This is the RIPE Database query service.\n% The objects are in RPSL format.\n\ninetnum:        192.0.2.0 - 192.0.2.255\nnetname:        HEBERGO-VPS\ndescr:          Hebergo (fictif), location de serveurs\ncountry:        NL\nadmin-c:        HB4207-RIPE\nabuse-mailbox:  abuse@hebergo.example\nstatus:         ASSIGNED PA\nsource:         RIPE # Filtered` };
  if (/^203\.0\.113\./.test(q)) return { ok: true, out: `% This is the RIPE Database query service.\n% The objects are in RPSL format.\n\ninetnum:        203.0.113.0 - 203.0.113.255\nnetname:        AURORA-SPORT\ndescr:          Aurora Sport\ncountry:        FR\nabuse-mailbox:  abuse@aurora-sport.fr\nstatus:         ASSIGNED PA\nsource:         RIPE # Filtered` };
  const d = L.domains.find(x => x.name === q);
  if (q === PROMO && !L.promoDown) return { ok: true, out: whoisFr({ name: PROMO, exp: utc(2027, 12, 11, 20, 47), created: utc(2026, 12, 11, 20, 47), holder: { type: 'personne' }, aid: 'ANO00-FRNIC', tid: 'RX118-FRNIC', reg: REG.registrix, ns: ['ns1.hebergo.example', 'ns2.hebergo.example'] }) + '\n' + upd };
  if (q.endsWith('.fr')) return d ? { ok: true, out: whoisFr({ name: d.name, lock: d.lock, exp: d.exp, created: d.created, upd: d.upd, holder: d.holder, hid: 'AS4471-FRNIC', aid: d.holder.type === 'personne' ? 'ANO00-FRNIC' : 'AS4471-FRNIC', tid: 'DM22-FRNIC', reg: REG.domaria, ns: ['ns1.domaria.example', 'ns2.domaria.example'] }) + '\n' + upd } : { ok: true, none: true, out: `%%\n%% This is the AFNIC Whois server.\n%%\n\n%% NOT FOUND\n\n${upd}` };
  if (d) return { ok: true, out: `   Domain Name: ${q.toUpperCase()}\n   Registrar: DOMARIA (fictif)\n   Creation Date: ${fmt.isoz(d.created)}\n   Registry Expiry Date: ${fmt.isoz(d.exp)}\n   Name Server: NS1.DOMARIA.EXAMPLE\n${upd}` };
  if (q.endsWith('.example')) return { ok: true, out: `% IANA WHOIS server\n\ndomain:       EXAMPLE\nremarks:      Reserved by RFC 2606 for documentation\nsource:       IANA` };
  return { ok: true, none: true, out: `No match for domain "${q.toUpperCase()}".\n${upd}` };
}
const buy = (L, name) => { const o = OFFERS.find(x => x.name === name); if (!o || L.domains.some(d => d.name === name)) return 'Ce nom n’est pas disponible.'; if (spent(L) + o.price > BUDGET) return `Budget dépassé : ${BUDGET} € accordés par Karim, ${(spent(L)).toFixed(2).replace('.', ',')} € déjà engagés.`; L.domains.push({ name, created: L.now, exp: L.now + 365 * D, auto: true, lock: true, holder: { type: 'organisation', name: 'Aurora Sport', mail: 'domaines@aurora-sport.fr' }, admin: 'domaines@aurora-sport.fr', target: null, price: o.price }); ev(L, 'achat', { name }); return null; };
const spent = L => L.domains.reduce((a, d) => a + (d.price || 0), 0);
X.names = { OFFERS, TAKEN, BUDGET, buy, spent, whois, REG };

// ===================================================================== outil de signature électronique « Paraphe » (fictif)
const LEVELS = {
  simple: { name: 'Simple', id: 'Lien reçu par courriel, puis code à usage unique', art: 'eIDAS, article 3, point 10' },
  avancee: { name: 'Avancée', id: 'Pièce d’identité contrôlée, clé de signature sous le contrôle du signataire', art: 'eIDAS, article 26' },
  qualifiee: { name: 'Qualifiée', id: 'Identité vérifiée en face à face ou à distance par un prestataire qualifié, certificat qualifié et dispositif de création qualifié', art: 'eIDAS, articles 3 et 25' },
};
const PEOPLE = {
  karim: { name: 'Karim Haddad', role: 'DSI, délégation de signature jusqu’à 50 000 €', mail: 'karim@aurora-sport.fr', org: 'Aurora Sport' },
  claire: { name: 'Claire Dumas', role: 'Directrice générale, représentante légale', mail: 'claire.dumas@aurora-sport.fr', org: 'Aurora Sport' },
  nadia: { name: 'Nadia Roche', role: 'Nouvelle salariée de la boutique', mail: 'nadia.roche@messagerie.example', org: 'Signataire extérieure' },
  paul: { name: 'Paul Lenoir', role: 'Gérant d’Ondalis', mail: 'p.lenoir@ondalis.example', org: 'Ondalis' },
  thomas: { name: 'Thomas', role: 'Commercial, aucune délégation de signature', mail: 'thomas@aurora-sport.fr', org: 'Aurora Sport' },
  lea: { name: 'Léa Martin', role: 'Technicienne, reçoit le matériel prêté', mail: 'lea@aurora-sport.fr', org: 'Aurora Sport' },
};
const DOCS = [
  { id: 'pret', file: 'pret-materiel.pdf', title: 'Reçu de prêt d’un ordinateur portable', amount: 0, level: 'simple', signers: ['lea'], text: 'Reçu de prêt : un ordinateur portable, confié à Léa Martin du 15 au 22 décembre 2026.\nAucun engagement financier.' },
  { id: 'embauche', file: 'contrat-nadia.pdf', title: 'Contrat de travail de Nadia Roche', amount: null, level: 'avancee', signers: ['claire', 'nadia'], text: 'Contrat de travail à durée indéterminée entre Aurora Sport, représentée par Claire Dumas, et Nadia Roche.\nPoste : responsable de la boutique. Début : 4 janvier 2027.' },
  { id: 'infogerance', file: 'contrat-ondalis-2027.pdf', title: 'Contrat d’infogérance 2027 avec Ondalis', amount: 86400, level: 'qualifiee', signers: ['claire', 'paul'], text: 'Contrat d’infogérance entre Aurora Sport, représentée par Claire Dumas, et Ondalis, représentée par Paul Lenoir.\nMontant : 86 400 € par an. Durée : trois ans.' },
];
const POLICY = `POLITIQUE DE SIGNATURE D’AURORA (règle interne, version 4)
Ces seuils sont choisis par Aurora selon le risque. Ils ne viennent pas de la loi.

1. Signature simple    : document sans engagement financier (reçu, compte rendu, prêt de matériel).
2. Signature avancée   : contrat de travail, contrat commercial de 50 000 € au plus.
3. Signature qualifiée : engagement de plus de 50 000 €, ou niveau exigé par un texte ou un partenaire.

Qui signe pour Aurora ? Karim Haddad (DSI) jusqu’à 50 000 €, hors contrats de travail.
Claire Dumas (directrice générale) au-delà, et pour tous les contrats de travail.
Une image de signature collée dans un fichier n’est jamais acceptée.`;
// documents reçus « signés », à contrôler
const RECUS = [
  { id: 'avenant', file: 'avenant-ondalis-signe.pdf', title: 'Avenant au contrat Ondalis 2026', from: 'Ondalis', kind: 'ok', level: 'avancee', by: 'Paul Lenoir', t: utc(2026, 12, 9, 14, 3), text: 'Avenant n° 2 : ajout de deux bornes de billetterie. Montant : 1 180 €.' },
  { id: 'bon', file: 'bon-commande-textile.pdf', title: 'Bon de commande de maillots', from: 'Fournisseur textile', kind: 'image', text: 'Bon de commande : 400 maillots, 9 600 €.\n[image : signature manuscrite numérisée]' },
  { id: 'convention', file: 'convention-club-signee.pdf', title: 'Convention de prêt du stade', from: 'Mairie voisine', kind: 'modifie', level: 'avancee', by: 'Sophie Arnaud', t: utc(2026, 12, 2, 9, 41), text: 'Convention : prêt du stade le 23 janvier 2027. Participation demandée : 1 900 €.', orig: 'Convention : prêt du stade le 23 janvier 2027. Participation demandée : 900 €.' },
];
const REASONS = { ok: 'Signature valide et document intact', image: 'Une image de signature : aucun certificat, rien ne relie le signataire au contenu', modifie: 'Le document a été modifié après la signature', expire: 'Le certificat a expiré depuis la signature' };
const verifyDoc = r => r.kind === 'image' ? { signed: false } : { signed: true, by: r.by, level: r.level, t: r.t, integ: r.kind === 'ok', doc: sha256(r.text), signedSha: sha256(r.orig || r.text) };
const envOf = (L, doc) => L.env.find(e => e.doc === doc);
function envCreate(L, doc, level, signers) {
  if (!level) return 'Choisis un niveau de signature.'; if (!signers.length) return 'Ajoute au moins un signataire.';
  const d = DOCS.find(x => x.id === doc); const old = envOf(L, doc); if (old && old.done) return 'Ce document est déjà signé par tous : crée plutôt un avenant.';
  L.env = L.env.filter(e => e.doc !== doc); L.env.push({ doc, level, signers: signers.map(p => ({ p, t: null })), sent: L.now, sha: sha256(d.text), done: false }); ev(L, 'envoi', { doc, level }); return null;
}
function envSign(L, doc) {
  const e = envOf(L, doc); if (!e || e.done) return; const s = e.signers.find(x => !x.t); L.now += 9 * MIN; s.t = L.now;
  if (e.signers.every(x => x.t)) { e.done = true; const d = DOCS.find(x => x.id === doc); const base = HOME + '/signatures/' + d.file.replace('.pdf', ''); write(L, base + '-signe.pdf', '%PDF-1.7\n' + d.text + '\n[signature électronique ' + LEVELS[e.level].name.toLowerCase() + ' : ' + e.signers.map(x => PEOPLE[x.p].name).join(', ') + ']\n%%EOF\n'); write(L, base + '-preuve.txt', proofText(L, e)); }
}
const proofText = (L, e) => { const d = DOCS.find(x => x.id === e.doc); return `DOSSIER DE PREUVE PARAPHE (fictif)\nDocument      : ${d.title}\nEmpreinte     : SHA-256 ${e.sha}\nNiveau        : ${LEVELS[e.level].name} (${LEVELS[e.level].art})\nEnvoyé le     : ${fmt.long(e.sent)}\n${e.signers.map((s, i) => `Signataire ${i + 1}  : ${PEOPLE[s.p].name}, ${PEOPLE[s.p].mail}\n  Identité    : ${LEVELS[e.level].id}\n  Signé le    : ${fmt.long(s.t)}`).join('\n')}\nHorodatage    : ${TSA_DN}\n`; };
const envRight = (L, id) => { const d = DOCS.find(x => x.id === id), e = envOf(L, id); return !!e && e.done && e.level === d.level && e.signers.length === d.signers.length && d.signers.every(s => e.signers.some(x => x.p === s)); };
X.sign = { LEVELS, PEOPLE, DOCS, POLICY, RECUS, REASONS, verifyDoc, envOf, envCreate, envSign, envRight, proofText };

// ===================================================================== dossier : coffre de preuves, signalements, communication, procédure
const jour = (L, t) => { L.dos.log.push({ t: L.now, x: t }); };
function addPiece(L, path, src) {
  const c = read(L, path); if (c == null) return 'Fichier introuvable.'; if (L.dos.pieces.some(p => p.path === path)) return 'Cette pièce est déjà dans le coffre.';
  if (!String(src || '').trim()) return 'Indique d’où vient la pièce : sans origine, elle vaut peu.';
  L.dos.pieces.push({ n: L.dos.pieces.length + 1, path, sha: shaOf(c), t: L.now, src: src.trim(), copy: clone(c) }); jour(L, `Pièce ${L.dos.pieces.length} ajoutée : ${baseOf(path)}`); ev(L, 'piece', { path }); return null;
}
const pieceState = (L, p) => { const c = read(L, p.path); return c == null ? 'absent' : shaOf(c) === p.sha ? 'ok' : 'change'; };
const TO = [
  { id: 'registrix', name: 'Bureau d’enregistrement du nom frauduleux', mail: 'abuse@registrix.example', good: true, why: 'Il peut suspendre le nom.' },
  { id: 'hebergo', name: 'Hébergeur du site frauduleux', mail: 'abuse@hebergo.example', good: true, why: 'Il peut couper le serveur.' },
  { id: 'phishing', name: 'Phishing Initiative', mail: 'formulaire en ligne', good: true, why: 'L’adresse vérifiée est transmise pour être bloquée dans les navigateurs.' },
  { id: 'domaria', name: 'Domaria, notre bureau d’enregistrement', mail: 'support@domaria.example', good: false, why: 'Il ne gère pas le nom du fraudeur : il ne peut rien couper.' },
  { id: 'fraudeur', name: 'L’adresse affichée par le faux site', mail: 'service@' + PROMO, good: false, why: 'Prévenir le fraudeur lui laisse le temps d’effacer les traces.' },
];
function sendReport(L, to, facts, pieces) {
  const e = []; if (!to.length) e.push('Choisis au moins un destinataire.'); if (!new RegExp(PROMO.replace(/[.-]/g, '\\$&') + '|promo\\[\\.\\]fr').test(facts)) e.push('Cite l’adresse exacte du site signalé.');
  if (facts.trim().length < 60) e.push('Décris les faits : ce que fait le site, depuis quand, qui il imite.'); if (!pieces.length) e.push('Joins au moins une pièce du coffre.');
  if (e.length) return e; L.dos.sent.push({ t: L.now, to, facts, pieces }); jour(L, 'Signalement envoyé à : ' + to.map(i => TO.find(x => x.id === i).name).join(', ')); ev(L, 'signalement', { to }); return null;
}
// contrôle du message aux clients : ce qu'un bon message contient, et ce qu'il évite
const COMM = [
  ['Il donne la seule adresse officielle (aurora-sport.fr)', s => /(^|[^\w-])((www|boutique)\.)?aurora-sport\.fr/i.test(s)],
  ['Il nomme le faux site sans lien cliquable : aurora-sport-promo[.]fr', s => /aurora-sport-promo\s?\[\.\]\s?fr/i.test(s) && !/aurora-sport-promo\.fr/i.test(s)],
  ['Il dit quoi faire à une personne qui a déjà payé (prévenir sa banque)', s => /banque|opposition/i.test(s)],
  ['Il donne un moyen de nous joindre', s => /(contact@aurora-sport\.fr|service client|t[ée]l[ée]phone|\b0[1-9]([ .]?\d\d){4}\b)/i.test(s)],
  ['Il reste exact : Aurora est imitée, pas piratée', s => !/(avons|a) [ée]t[ée] pirat|notre piratage|victimes? d.un piratage/i.test(s)],
  ['Il est court : entre 120 et 700 caractères', s => s.trim().length >= 120 && s.trim().length <= 700],
];
const commCheck = s => COMM.map(([t, f]) => [t, f(String(s || ''))]);
const publish = (L, s) => { L.dos.comm = { t: L.now, s }; jour(L, 'Message aux clients publié'); ev(L, 'comm'); };
const commOK = L => !!L.dos.comm && commCheck(L.dos.comm.s).every(x => x[1]);
const MODEL_COMM = 'Un faux site, aurora-sport-promo[.]fr, imite Aurora et propose des maillots à prix cassé. Il ne nous appartient pas. Notre seule adresse est www.aurora-sport.fr. Vous avez payé sur le faux site ? Prévenez votre banque sans attendre et gardez vos messages. Une question : contact@aurora-sport.fr.';
const PROCS = [
  { id: 'syreli', name: 'Syreli, devant l’Afnic', good: true, why: 'Le nom litigieux finit par .fr : l’Afnic gère ce registre et statue sur ces litiges.' },
  { id: 'udrp', name: 'UDRP, devant un centre agréé par l’ICANN', good: false, why: 'L’UDRP vise les extensions génériques comme .com. Le nom litigieux finit par .fr.' },
  { id: 'whois', name: 'Demande de correction du WHOIS', good: false, why: 'Corriger une fiche ne transfère pas un nom de domaine.' },
];
const ARGS = [
  { id: 'droits', t: 'Le nom reprend notre nom et notre nom de domaine antérieur (2011)', good: true }, { id: 'interet', t: 'Le titulaire n’a pas d’intérêt légitime : il ne vend rien et n’est pas connu sous ce nom', good: true },
  { id: 'foi', t: 'Le titulaire est de mauvaise foi : il profite de la confusion pour encaisser des paiements', good: true }, { id: 'prix', t: 'Ses prix sont plus bas que les nôtres', good: false }, { id: 'age', t: 'Son nom est plus long que le nôtre', good: false },
];
X.dossier = { addPiece, pieceState, TO, sendReport, commCheck, publish, commOK, MODEL_COMM, PROCS, ARGS, jour };

// ===================================================================== textes : bibliothèque juridique du dossier (source officielle citée pour chacun)
X.TEXTES = [
  { id: 'c1366', ref: 'Code civil, article 1366', dom: 'Preuve', q: 'Un fichier vaut-il un papier ?', t: 'L’écrit électronique a la même force probante que l’écrit sur support papier, sous réserve que puisse être dûment identifiée la personne dont il émane et qu’il soit établi et conservé dans des conditions de nature à en garantir l’intégrité.', a: 'Deux conditions à prouver : <b>qui</b> a écrit, et que <b>rien n’a changé</b> depuis. Tout ce cours sert à remplir ces deux conditions.', url: 'https://www.legifrance.gouv.fr/codes/texte_lc/LEGITEXT000006070721/' },
  { id: 'c1367', ref: 'Code civil, article 1367', dom: 'Signature', q: 'Que doit faire une signature électronique ?', t: 'Lorsqu’elle est électronique, elle consiste en l’usage d’un procédé fiable d’identification garantissant son lien avec l’acte auquel elle s’attache. La fiabilité de ce procédé est présumée, jusqu’à preuve contraire, […] dans des conditions fixées par décret en Conseil d’État.', a: 'Le décret n° 2017-1416 du 28 septembre 2017 réserve cette présomption à la signature électronique <b>qualifiée</b>. Les autres restent recevables : c’est à celui qui s’en sert de montrer qu’elles sont fiables.', url: 'https://www.legifrance.gouv.fr/codes/texte_lc/LEGITEXT000006070721/' },
  { id: 'eidas25', ref: 'Règlement (UE) n° 910/2014 (eIDAS), article 25', dom: 'Signature', q: 'Un juge peut-il écarter une signature simple ?', t: 'L’effet juridique et la recevabilité d’une signature électronique comme preuve en justice ne peuvent être refusés au seul motif que cette signature se présente sous une forme électronique ou qu’elle ne satisfait pas aux exigences de la signature électronique qualifiée. L’effet juridique d’une signature électronique qualifiée est équivalent à celui d’une signature manuscrite.', a: 'Une signature simple est <b>recevable</b> : le juge l’examine. Seule la qualifiée équivaut <b>d’office</b> à la signature manuscrite.', url: 'https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:02014R0910-20241018' },
  { id: 'eidas26', ref: 'Règlement eIDAS, article 26', dom: 'Signature', q: 'Qu’exige une signature avancée ?', t: 'Être liée au signataire de manière univoque ; permettre d’identifier le signataire ; avoir été créée à l’aide de données que le signataire peut, avec un niveau de confiance élevé, utiliser sous son contrôle exclusif ; être liée aux données associées de telle sorte que toute modification ultérieure soit détectable.', a: 'Quatre exigences : un lien, une identité, un contrôle exclusif, une modification détectable.', url: 'https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:02014R0910-20241018' },
  { id: 'eidas35', ref: 'Règlement eIDAS, articles 3 et 35', dom: 'Signature', q: 'Une organisation peut-elle signer ?', t: 'Un cachet électronique qualifié bénéficie d’une présomption d’intégrité des données et d’exactitude de l’origine des données auxquelles le cachet électronique qualifié est lié.', a: 'Une personne <b>signe</b>, une organisation appose un <b>cachet</b>. Le cachet prouve l’origine et l’intégrité, pas l’accord d’une personne.', url: 'https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:02014R0910-20241018' },
  { id: 'eidas41', ref: 'Règlement eIDAS, article 41', dom: 'Horodatage', q: 'Que vaut un horodatage ?', t: 'Un horodatage électronique qualifié bénéficie d’une présomption d’exactitude de la date et de l’heure qu’il indique et d’intégrité des données auxquelles se rapportent cette date et cette heure.', a: 'La date d’un fichier se change en une commande. Un jeton d’horodatage vient d’un <b>tiers</b>.', url: 'https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:02014R0910-20241018' },
  { id: 'scan', ref: 'Cour de cassation, chambre commerciale, 13 mars 2024, n° 22-16.487', dom: 'Signature', q: 'Et une signature scannée ?', t: 'Résumé de Service Public Entreprendre : la signature scannée n’est pas une preuve suffisante du consentement à une obligation.', a: 'L’image d’une signature n’est pas interdite, mais elle ne profite pas de la présomption de fiabilité d’une signature électronique. N’importe qui peut la copier-coller.', url: 'https://entreprendre.service-public.gouv.fr/actualites/A17339' },
  { id: 'c1359', ref: 'Code civil, articles 1358 et 1359 ; décret n° 80-533 du 15 juillet 1980', dom: 'Preuve', q: 'Quand faut-il un écrit ?', t: 'Principe : la preuve peut être apportée par tout moyen. Exception : un acte juridique portant sur une somme supérieure à 1 500 € se prouve par écrit.', a: 'Pour prouver un <b>fait</b> (un faux site existe), tout moyen convient. Pour prouver un <b>contrat</b> de plus de 1 500 €, prévois un écrit signé. Entre commerçants, la preuve est plus libre (code de commerce, article L. 110-3). En cas d’enjeu réel, un juriste tranche.', url: 'https://www.legifrance.gouv.fr/codes/texte_lc/LEGITEXT000006070721/' },
  { id: 'l45', ref: 'Code des postes et des communications électroniques, articles L. 45-2 et L. 45-6', dom: 'Noms de domaine', q: 'Peut-on récupérer un .fr abusif ?', t: 'Un nom de domaine peut être refusé ou supprimé lorsqu’il est susceptible de porter atteinte à des droits de propriété intellectuelle ou de la personnalité, sauf si le demandeur justifie d’un intérêt légitime et agit de bonne foi. (article L. 45-2, 2°)', a: 'La procédure <b>Syreli</b> de l’Afnic applique ces articles : 250 € HT, à la charge du demandeur, et une décision dans les deux mois qui suivent l’ouverture. Un médiateur gratuit peut être saisi avant.', url: 'https://www.syreli.fr/' },
  { id: 'udrp', ref: 'Principes directeurs UDRP de l’ICANN', dom: 'Noms de domaine', q: 'Et pour un .com ?', t: 'Procédure de règlement des litiges appliquée par les bureaux d’enregistrement aux extensions génériques (.com, .net, .org…), devant un centre agréé.', a: 'Même idée que Syreli, autre extension, autre guichet. Regarde toujours la <b>fin</b> du nom avant de choisir.', url: 'https://www.icann.org/resources/pages/help/dndr/udrp-en' },
  { id: 'usurp', ref: 'Code pénal, article 226-4-1', dom: 'Infractions', q: 'Usurper une identité, que risque-t-on ?', t: 'Le fait d’usurper l’identité d’un tiers ou de faire usage de données permettant de l’identifier en vue de troubler sa tranquillité ou celle d’autrui, ou de porter atteinte à son honneur ou à sa considération : un an d’emprisonnement et 15 000 € d’amende. Mêmes peines en ligne.', a: 'Cybermalveillance.gouv.fr cite ce texte dans sa fiche sur l’usurpation de site professionnel. Son application à une société plutôt qu’à une personne se discute au cas par cas : laisse la qualification au juriste et à l’enquêteur.', url: 'https://www.cybermalveillance.gouv.fr/medias/2026/05/260505_FicheReflexe_Usurpation-de-site-internet-professionnel.pdf' },
  { id: 'escro', ref: 'Code pénal, article 313-1', dom: 'Infractions', q: 'Encaisser de l’argent sous un faux nom ?', t: 'L’escroquerie est le fait, soit par l’usage d’un faux nom ou d’une fausse qualité, […] soit par l’emploi de manœuvres frauduleuses, de tromper une personne physique ou morale et de la déterminer ainsi à remettre des fonds : cinq ans d’emprisonnement et 375 000 € d’amende.', a: 'Le client trompé peut déposer plainte en ligne sur <b>THESEE</b>, la plateforme du ministère de l’Intérieur.', url: 'https://www.cybermalveillance.gouv.fr/medias/2026/05/260505_FicheReflexe_Usurpation-de-site-internet-professionnel.pdf' },
  { id: 'marque', ref: 'Code de la propriété intellectuelle, articles L. 713-2 et L. 713-3', dom: 'Infractions', q: 'Et le logo recopié ?', t: 'L’usage sans autorisation d’une marque enregistrée peut constituer une contrefaçon : trois ans d’emprisonnement et 300 000 € d’amende selon la fiche de Cybermalveillance.gouv.fr.', a: 'Il faut une marque <b>déposée</b>. Acheter un nom de domaine ne dépose pas la marque : le dépôt se fait à l’INPI, l’Institut national de la propriété industrielle.', url: 'https://www.cybermalveillance.gouv.fr/medias/2026/05/260505_FicheReflexe_Usurpation-de-site-internet-professionnel.pdf' },
  { id: 'fiche', ref: 'Cybermalveillance.gouv.fr, fiche réflexe « L’usurpation de site Internet professionnel » (mai 2026)', dom: 'Conduite à tenir', q: 'Par quoi commencer ?', t: 'Conserver les preuves ; demander la fermeture du site à l’hébergeur et au bureau d’enregistrement ; signaler l’adresse à Phishing Initiative ; demander le déréférencement (le retrait des résultats de recherche) ; informer les victimes ; déposer plainte.', a: 'L’ordre compte : si le site ferme avant ta copie, la preuve disparaît avec lui.', url: 'https://www.cybermalveillance.gouv.fr/medias/2026/05/260505_FicheReflexe_Usurpation-de-site-internet-professionnel.pdf' },
];

// ===================================================================== image d'Aurora : comptes, avis, note de synthèse
X.image = {
  ACCOUNTS: [
    { id: 'club', name: '@AuroraSport', net: 'Réseau de photos', seen: 'Compte créé en 2014, 12 400 abonnés, lien vers www.aurora-sport.fr.', a: 'officiel', why: 'Il renvoie vers notre domaine, et notre site renvoie vers lui.', tip: 'regarde vers quel domaine il renvoie, et depuis quand il existe.' },
    { id: 'deal', name: '@AuroraSport_Destock', net: 'Réseau de photos', seen: 'Compte créé il y a cinq jours, notre logo, lien vers aurora-sport-promo[.]fr.', a: 'signaler', why: 'Il se présente comme Aurora et mène au faux site : usurpation à signaler à la plateforme.', tip: 'il se présente comme Aurora et mène au faux site.' },
    { id: 'fan', name: '@LesFansDAurora', net: 'Réseau de messages', seen: '« Compte de supporters, non officiel. » Photos de matchs, parfois des critiques.', a: 'laisser', why: 'Il annonce qu’il n’est pas officiel : personne n’est trompé. Critiquer un club n’est pas l’usurper.', tip: 'il annonce lui-même qu’il n’est pas officiel.' },
  ],
  REVIEWS: [
    { id: 'r1', who: 'Mme Petit', stars: 1, t: '« J’ai payé un maillot à −70 % il y a trois jours. Rien reçu. Aurora = voleurs ! »', a: 1, o: [
      ['« Vous avez commandé sur un faux site, nous ne sommes pas responsables. »', 'C’est exact, mais sec : la cliente lit un reproche, et ne sait toujours pas quoi faire.'],
      ['« Bonjour, un faux site imite Aurora. Prévenez vite votre banque et gardez vos messages. Écrivez-nous : contact@aurora-sport.fr, nous vous aiderons dans vos démarches. »', 'La réponse explique, donne un geste utile et ouvre un contact privé, sans promettre un remboursement.'],
      ['« Bonjour, nous vous remboursons votre commande dès aujourd’hui. »', 'Aurora n’a rien encaissé. Promettre un remboursement engage le club, et ce n’est pas à toi de le décider.']] },
    { id: 'r2', who: 'M. Diallo', stars: 2, t: '« Billetterie en panne samedi, 40 minutes d’attente au guichet. »', a: 2, o: [
      ['Signaler l’avis comme faux pour le faire retirer', 'L’avis raconte un fait vécu. Demander le retrait d’une critique exacte se retourne contre le club.'],
      ['Ne rien répondre : un avis négatif finit par descendre dans la liste', 'Les autres lecteurs voient surtout le silence.'],
      ['« Bonjour, désolés pour l’attente de samedi. Une borne était en panne ; elle a été remplacée depuis. Merci de nous l’avoir signalé. »', 'Reconnaître le fait, dire ce qui a changé, remercier : la critique devient un point d’appui.']] },
  ],
  noteCheck: s => { s = String(s || ''); return [['La situation, avec le nom du faux site', /promo\s?(\[\.\]|\.)\s?fr/i.test(s)], ['Ce qui est déjà fait (preuves, signalement)', /(preuve|coffre|horodat)/i.test(s) && /(signal|h[ée]bergeur|bureau d.enregistrement)/i.test(s)], ['Une décision à prendre (plainte, Syreli, budget)', /(plainte|syreli|d[ée]cider|d[ée]cision|valider)/i.test(s)], ['Une longueur raisonnable : 200 à 900 caractères', s.trim().length >= 200 && s.trim().length <= 900]]; },
  MODEL: 'Situation : depuis le 11 décembre, aurora-sport-promo[.]fr imite notre boutique et encaisse des paiements. Trois clients ont appelé.\nCe qui est fait : la page, la fiche WHOIS et les courriels sont dans le coffre, avec une date certaine. L’hébergeur et le bureau d’enregistrement ont reçu un signalement. Nos clients sont prévenus.\nÀ décider : le dépôt de plainte, et une demande Syreli (250 € HT) pour récupérer le nom.',
};
const imageOK = L => X.image.ACCOUNTS.every(a => L.img.acc[a.id] === a.a) && X.image.REVIEWS.every(r => L.img.rev[r.id] === r.a);
X.image.ok = imageOK;

// ===================================================================== lexique du cours (mot, définition simple, exemple, chapitre)
X.LEXIQUE = [
  ['Identité numérique', 'Tout ce qui permet de reconnaître une organisation en ligne : son nom, ses adresses, ses comptes, son logo, ses certificats.', 'www.aurora-sport.fr et le compte officiel du club.', 0],
  ['Usurpation', 'Se faire passer pour quelqu’un d’autre.', 'Un faux site qui reprend le nom d’Aurora.', 0],
  ['Preuve électronique', 'Un élément numérique qui aide à établir un fait ou un accord.', 'La copie datée d’un faux site.', 0],
  ['Nom de domaine', 'Le nom loué pour être retrouvé en ligne, à la place d’une suite de chiffres.', 'aurora-sport.fr', 1],
  ['Extension (TLD)', 'La fin du nom, après le dernier point. En anglais : top-level domain.', '.fr, .com', 1],
  ['Registre', 'L’organisme qui tient la liste officielle d’une extension.', 'L’Afnic pour le .fr.', 1],
  ['Bureau d’enregistrement', 'L’entreprise qui loue les noms de domaine au public. En anglais : registrar.', 'Domaria, dans notre atelier.', 1],
  ['Titulaire', 'La personne ou l’organisation au nom de laquelle le domaine est enregistré.', 'Aurora Sport.', 1],
  ['WHOIS', 'La fiche publique d’un nom de domaine, et la commande qui la lit.', 'whois aurora-sport.fr', 1],
  ['RDAP', 'Le successeur du WHOIS : les mêmes renseignements, dans un format structuré.', 'Utilisé pour les .com depuis 2025.', 1],
  ['Zone DNS', 'La liste des enregistrements d’un domaine : où est le site, où va le courrier.', 'La table affichée chez Domaria.', 1],
  ['Enregistrement', 'Une ligne de la zone DNS : un nom, un type, une valeur.', 'www, A, 203.0.113.80', 1],
  ['TTL', 'La durée pendant laquelle une réponse DNS peut être gardée en mémoire, en secondes.', '3600 : une heure.', 1],
  ['Typosquattage', 'Enregistrer un nom presque identique pour profiter d’une faute de frappe.', 'aurora-sp0rt.fr', 2],
  ['Verrou de transfert', 'Le réglage qui empêche de déplacer un nom vers un autre bureau d’enregistrement.', 'clientTransferProhibited dans le WHOIS.', 2],
  ['E-réputation', 'L’image d’une organisation telle qu’elle ressort en ligne.', 'Les avis des clients trompés par le faux site.', 2],
  ['Syreli', 'La procédure de l’Afnic pour récupérer ou supprimer un .fr abusif.', 'Demande déposée par Aurora.', 2],
  ['UDRP', 'La procédure comparable pour les extensions génériques.', 'Un litige sur un .com.', 2],
  ['Adresse d’abus', 'La boîte où l’on signale un usage frauduleux à un prestataire.', 'abuse@hebergo.example', 2],
  ['En-tête', 'Les lignes techniques placées avant le texte d’un courriel.', 'From, To, Authentication-Results.', 3],
  ['Expéditeur d’enveloppe', 'L’adresse utilisée pendant le transport, qui reçoit les retours. Le lecteur ne la voit pas.', 'Return-Path', 3],
  ['SPF', 'La liste des serveurs autorisés à envoyer du courrier pour un domaine. En anglais : Sender Policy Framework.', 'v=spf1 ip4:203.0.113.10 -all', 3],
  ['DKIM', 'Une signature ajoutée au courriel par le serveur d’envoi. En anglais : DomainKeys Identified Mail.', 'd=aurora-sport.fr; s=aur2026', 4],
  ['Sélecteur', 'Le nom qui indique où trouver la bonne clé DKIM dans la zone.', 'aur2026._domainkey', 4],
  ['Alignement', 'Le domaine contrôlé par SPF ou DKIM est le même que celui que lit le destinataire.', 'd=aurora-sport.fr et From: …@aurora-sport.fr', 4],
  ['DMARC', 'La consigne publiée par un domaine : que faire d’un message qui échoue aux contrôles.', 'v=DMARC1; p=reject', 4],
  ['Rapport DMARC', 'Le résumé quotidien des messages reçus au nom du domaine.', 'Envoyé à l’adresse rua.', 4],
  ['Empreinte (hash)', 'Un code de longueur fixe calculé à partir d’un contenu. Le moindre changement donne un autre code.', 'sha256sum contrat.pdf', 5],
  ['SHA-256', 'La fonction d’empreinte utilisée dans ce cours : 256 bits, soit 64 caractères hexadécimaux.', '2cf24d…', 5],
  ['Intégrité', 'La certitude que rien n’a été modifié.', 'sha256sum -c affiche OK.', 5],
  ['Chiffrer', 'Rendre un contenu illisible pour qui n’a pas la clé.', 'openssl enc -aes-256-cbc', 6],
  ['Chiffrement symétrique', 'La même clé ferme et ouvre.', 'AES', 6],
  ['Chiffrement asymétrique', 'Deux clés liées : ce que l’une ferme, seule l’autre l’ouvre.', 'RSA', 6],
  ['Clé publique', 'La clé que l’on distribue à tout le monde.', 'aurora.pub', 6],
  ['Clé privée', 'La clé que l’on garde pour soi, toujours.', 'aurora.key, droits 600', 6],
  ['Certificat', 'Une carte d’identité numérique : elle relie un nom à une clé publique, et une autorité s’en porte garante.', 'Celui de www.aurora-sport.fr.', 7],
  ['Autorité de certification', 'L’organisme qui vérifie une demande puis signe le certificat.', 'Certalis, dans notre atelier.', 7],
  ['HTTPS', 'Le web protégé : la page voyage chiffrée et le site prouve son nom.', 'https://www.aurora-sport.fr', 7],
  ['TLS', 'Le protocole qui chiffre la connexion de HTTPS. En anglais : Transport Layer Security.', 'TLS 1.3', 7],
  ['SAN', 'La liste des noms couverts par un certificat. En anglais : Subject Alternative Name.', 'DNS:boutique.aurora-sport.fr', 7],
  ['Certificat autosigné', 'Un certificat signé par le site lui-même : aucun tiers ne s’en porte garant.', 'wiki.aurora.local', 7],
  ['Signature numérique', 'L’opération technique : une empreinte protégée par une clé privée.', 'openssl dgst -sign', 8],
  ['Cachet électronique', 'L’équivalent d’une signature, posé par une organisation.', 'Le cachet d’Ondalis sur ses attestations.', 8],
  ['Non-répudiation', 'Le signataire ne peut pas nier de façon crédible avoir signé.', 'Clé privée sous son seul contrôle.', 8],
  ['eIDAS', 'Le règlement européen n° 910/2014 sur l’identification et les services de confiance.', 'Il définit les niveaux de signature.', 9],
  ['Signature qualifiée', 'Le niveau le plus élevé : il équivaut à une signature manuscrite dans toute l’Union européenne.', 'Contrat d’infogérance.', 9],
  ['Prestataire de confiance qualifié', 'Un prestataire contrôlé et inscrit sur la liste nationale de confiance.', 'En France, la liste est tenue par l’ANSSI.', 9],
  ['Dossier de preuve', 'Le fichier qui résume qui a signé, quand et comment.', 'contrat-nadia-preuve.txt', 9],
  ['Horodatage', 'La date certaine donnée par un tiers à une empreinte.', 'Un fichier .tsr', 10],
  ['RFC 3161', 'Le document qui décrit le format des demandes et des jetons d’horodatage.', 'openssl ts', 10],
  ['Constat', 'L’acte par lequel un commissaire de justice décrit ce qu’il observe, à une date donnée.', 'Un constat de la page du faux site.', 10],
  ['Coffre de preuves', 'Le lieu où les pièces sont gardées avec leur origine et leur empreinte.', 'L’onglet Dossier.', 10],
  ['Chaîne de conservation', 'Le suivi écrit de chaque pièce : qui l’a recueillie, quand, où elle est passée.', 'Le journal du coffre.', 10],
];

// ===================================================================== carnet : la trace pour le portfolio, un fichier par mission
const traceFile = n => `${HOME}/portfolio/mission${n}.txt`;
const traceOK = (L, n) => { const c = read(L, traceFile(n)); return typeof c === 'string' && c.split('\n').filter(l => l.replace(/^[^:]*:\s*/, '').trim().length >= 12).length >= 3; };
X.trace = { file: traceFile, ok: traceOK };

// ===================================================================== état initial
const FILES = L => {
  const w = (p, c, o) => write(L, HOME + '/' + p, c, Object.assign({ t: T0 - 14 * H }, o));
  w('LISEZMOI.txt', 'Bienvenue sur labo.\nCette machine sert à s’entraîner : tu ne peux rien casser.\nLe bouton « Recommencer » de la mission remet tout à zéro.\nTape help pour la liste des commandes.\n');
  w('documents/politique-signature.txt', POLICY + '\n');
  w('documents/noms-utiles.txt', 'Domaine officiel     : aurora-sport.fr\nDomaine à surveiller : aurora-sport-promo.fr\nBureau d’enregistrement d’Aurora : Domaria\nPrestataire : Ondalis\n');
  w('ca/certalis-tsa.pem', TSA_PEM); mkdirp(L, HOME + '/preuves'); mkdirp(L, HOME + '/portfolio');
};
function base() {
  const L = { v: 1, t0: T0, now: T0, seq: 0, ev: [], fs: {}, dirs: [], keys: [], zone: baseZone(), hist: [], domains: baseDomains(), twofa: false, reports: [], cls: {}, clip: '', certFix: {}, env: [], recus: {}, dos: { pieces: [], log: [], sent: [], comm: null, proc: null, note: '' }, img: { acc: {}, rev: {} }, ui: {}, R: {}, promoDown: false };
  mkdirp(L, HOME); FILES(L); return L;
}
// états de départ des missions avancées
const goodSPF = 'v=spf1 ip4:203.0.113.10 ip4:203.0.113.11 ip4:203.0.113.81 include:_spf.ondalis.example -all';
const setTxt = (L, name, re, value) => { L.zone = L.zone.filter(r => !(r.name === name && r.type === 'TXT' && re.test(r.value))); L.zone.push({ id: 'r' + (100 + ++L.seq), name, type: 'TXT', value, ttl: 3600 }); };
const pre = {
  mail(L, p = 'quarantine') { setTxt(L, '@', /^v=spf1/, goodSPF); setTxt(L, 'aur2026._domainkey', /^v=DKIM1/, 'v=DKIM1; k=rsa; p=' + DKIM_PUB); setTxt(L, '_dmarc', /^v=DMARC1/, `v=DMARC1; p=${p}; rua=mailto:dmarc@${DOM}`); },
  names(L) { const d = L.domains[0]; Object.assign(d, { auto: true, lock: true, exp: utc(2028, 1, 9, 10, 4), upd: T0, holder: { type: 'organisation', name: 'Aurora Sport', mail: 'domaines@aurora-sport.fr' }, admin: 'domaines@aurora-sport.fr' }); L.twofa = true; buy(L, 'aurorasport.fr'); buy(L, 'aurora-sport.com'); },
  livraison(L) {
    const d = 'livraison/'; const w = (p, c) => write(L, HOME + '/' + d + p, c, { t: T0 - 2 * H });
    const good = { 'guide-bornes.pdf': DEPOT['/aurora/guide-bornes.pdf'], 'plan-guichets.txt': 'Plan des guichets\nGuichet 1 : borne B1, switch SW-STADE, port 12\nGuichet 2 : borne B2, switch SW-STADE, port 13\n', 'contacts.txt': 'Ondalis, astreinte : numéro inscrit au contrat\nAurora, centre de services : poste 4000\n' };
    for (const k in good) w(k, k === 'guide-bornes.pdf' ? good[k].replace('https://billetterie.aurora-sport.fr/bornes', 'https://aurora-sport-promo.fr/bornes') : good[k]);
    w('SHA256SUMS', Object.keys(good).sort().map(k => `${sha256(good[k])}  ${k}`).join('\n') + '\n');
    w('LISEZMOI.txt', 'Livraison Ondalis du 15 décembre 2026\nTrois fichiers et leur liste d’empreintes SHA256SUMS.\nPremière empreinte lue au téléphone par Ondalis : ' + sha256(good['contacts.txt']).slice(0, 12) + '…\nCopie de référence : https://depot.ondalis.example/aurora/guide-bornes.pdf\n');
  },
  preuves(L) { const w = (p, c) => write(L, HOME + '/preuves/' + p, c, { t: T0 - 3 * H }); w('courriel-m2.eml', original(L, MSGS[1])); w('courriel-m3.eml', original(L, MSGS[2])); w('appel-client.txt', 'Appel du 14 décembre 2026, 17 h 40.\nLa cliente a payé 23,70 euros sur aurora-sport-promo.fr.\nElle n’a rien reçu. Note prise par Hugo.\n'); },
  signature(L) {
    const w = (p, c) => write(L, HOME + '/attestations/' + p, c, { t: T0 - 26 * H }); const k = WKEYS[1];
    const a = 'Attestation d’intervention\nOndalis a remplacé le pare-feu du stade le 10 décembre 2026.\nDurée : 2 heures. Coût : inclus au contrat.\n', b = 'Attestation d’intervention\nOndalis a mis à jour les bornes le 11 décembre 2026.\nDurée : 1 heure. Coût : inclus au contrat.\n';
    w('pare-feu.txt', a); w('pare-feu.sig', sign(k, a)); w('bornes.txt', b.replace('1 heure. Coût : inclus au contrat', '9 heures. Coût : 1 350 euros')); w('bornes.sig', sign(k, b)); w('ondalis-cachet.pub', pubPem(k));
    write(L, HOME + '/attestation-aurora.txt', 'Attestation\nAurora Sport confirme que le site aurora-sport-promo.fr ne lui appartient pas.\nFait à Paris, le 15 décembre 2026.\n', { t: T0 - H });
  },
};
X.pre = pre; X.goodSPF = goodSPF; X.setTxt = setTxt; X.base = base;

// ===================================================================== sauvegarde de l'état
X.snapshot = L => { const o = {}; for (const k in L) if (k !== 'R' && k !== 'ui' && k !== 'spec') o[k] = L[k]; return JSON.stringify(o); };
X.restoreInto = (L, snap) => { const o = typeof snap === 'string' ? JSON.parse(snap) : clone(snap); if (o && o.v === 1) Object.assign(L, o); L.R = {}; L.ui = {}; return L; };
if (typeof module !== 'undefined') module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);

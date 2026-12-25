/* Uptime · Cryptographie (CISSP 3.6 et 3.7) — modèle, sans DOM. Exposé sous window.CRY.
   SHA-256, HMAC et AES (ECB, CBC, CTR) sont de vrais calculs : les répétitions du mode ECB, un octet altéré ou un vecteur réutilisé
   se voient pour de bon. Les opérations à clé publique et la dérivation depuis un mot de passe sont imitées (mêmes entrées, mêmes
   sorties, tailles réelles), car leur calcul n'apprendrait rien de plus ici. Le terminal et les consoles partagent l'état L. */
(function (G) {
'use strict';
const X = G.CRY = {};

// ===================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const p2 = n => String(n).padStart(2, '0');
const MIN = 6e4, H = 36e5, D = 864e5;
const T0 = Date.UTC(2027, 4, 10, 7, 12, 0); // lundi 10 mai 2027, 9 h 12 à Paris (UTC+2, heure d'été)
const loc = t => new Date(t + 2 * H);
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
  mail: t => { const d = loc(t); return `${DAY[d.getUTCDay()]}, ${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())} +0200`; },
  date: t => { const d = loc(t); return `${DAY[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())} CEST ${d.getUTCFullYear()}`; },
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
X.T0 = T0; const utc = (y, m, d) => Date.UTC(y, m - 1, d);

// ===================================================================== journal d'événements (observations)
const ev = (L, k, o = {}) => { L.ev.push(Object.assign({ k, t: L.now }, o)); if (L.ev.length > 400) L.ev.splice(0, L.ev.length - 400); };
const has = (L, k, f = () => true) => L.ev.some(e => e.k === k && f(e));
X.ev = ev; X.has = has;

// ===================================================================== AES (FIPS 197), écrit à la main : les blocs affichés par xxd sont les vrais
const SB = [], ISB = [];
(() => { let p = 1, q = 1; do { p = p ^ (p << 1 & 255) ^ (p & 128 ? 0x1b : 0); q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 255; if (q & 128) q ^= 9; const x = q ^ (q << 1 | q >> 7) ^ (q << 2 | q >> 6) ^ (q << 3 | q >> 5) ^ (q << 4 | q >> 4); SB[p] = (x ^ 0x63) & 255; } while (p !== 1); SB[0] = 0x63; SB.forEach((v, i) => { ISB[v] = i; }); })();
const xt = a => (a << 1 ^ (a & 128 ? 0x1b : 0)) & 255;
const gm = (a, b) => { let r = 0; while (b) { if (b & 1) r ^= a; a = xt(a); b >>= 1; } return r; };
function expandKey(key) {
  const nk = key.length / 4, nr = nk + 6, w = []; for (let i = 0; i < nk; i++) w.push(key.slice(4 * i, 4 * i + 4));
  let rc = 1; for (let i = nk; i < 4 * (nr + 1); i++) { let t = w[i - 1].slice(); if (i % nk === 0) { t = [SB[t[1]] ^ rc, SB[t[2]], SB[t[3]], SB[t[0]]]; rc = xt(rc); } else if (nk > 6 && i % nk === 4) t = t.map(b => SB[b]); w.push(w[i - nk].map((b, k) => b ^ t[k])); }
  return { nr, k: Array.from({ length: nr + 1 }, (_, r) => [].concat(w[4 * r], w[4 * r + 1], w[4 * r + 2], w[4 * r + 3])) };
}
const xor = (a, b) => a.map((v, i) => v ^ b[i]);
function encBlock(E, blk) {
  let s = xor(blk, E.k[0]);
  for (let r = 1; r <= E.nr; r++) {
    const t = new Array(16); for (let c = 0; c < 4; c++) for (let i = 0; i < 4; i++) t[4 * c + i] = SB[s[4 * ((c + i) % 4) + i]];
    if (r < E.nr) for (let c = 0; c < 4; c++) { const a = t.slice(4 * c, 4 * c + 4), x = a[0] ^ a[1] ^ a[2] ^ a[3]; for (let i = 0; i < 4; i++) t[4 * c + i] = a[i] ^ x ^ xt(a[i] ^ a[(i + 1) % 4]); }
    s = xor(t, E.k[r]);
  }
  return s;
}
function decBlock(E, blk) {
  let s = xor(blk, E.k[E.nr]);
  for (let r = E.nr - 1; r >= 0; r--) {
    const t = new Array(16); for (let c = 0; c < 4; c++) for (let i = 0; i < 4; i++) t[4 * ((c + i) % 4) + i] = ISB[s[4 * c + i]];
    s = xor(t, E.k[r]);
    if (r) for (let c = 0; c < 4; c++) { const a = s.slice(4 * c, 4 * c + 4); for (let i = 0; i < 4; i++) s[4 * c + i] = gm(a[i], 14) ^ gm(a[(i + 1) % 4], 11) ^ gm(a[(i + 2) % 4], 13) ^ gm(a[(i + 3) % 4], 9); }
  }
  return s;
}
const blocks = b => { const o = []; for (let i = 0; i < b.length; i += 16) o.push(b.slice(i, i + 16)); return o; };
const pad = b => { const n = 16 - b.length % 16; return b.concat(new Array(n).fill(n)); };
const unpad = b => { const n = b[b.length - 1]; if (!n || n > 16 || b.slice(-n).some(x => x !== n)) return null; return b.slice(0, -n); };
const inc = c => { const o = c.slice(); for (let i = 15; i >= 0; i--) { o[i] = o[i] + 1 & 255; if (o[i]) break; } return o; };
// mode : 'ecb' | 'cbc' | 'ctr'. Le déchiffrement rend null si le remplissage est incohérent (« bad decrypt »).
function aes(mode, key, iv, data, dec) {
  const E = expandKey(key); let out = [], v = iv ? iv.slice() : null;
  if (mode === 'ctr') { for (const b of blocks(data)) { const k = encBlock(E, v); out = out.concat(b.map((x, i) => x ^ k[i])); v = inc(v); } return out; }
  if (!dec) { for (const b of blocks(pad(data))) { const c = encBlock(E, mode === 'cbc' ? xor(b, v) : b); v = c; out = out.concat(c); } return out; }
  if (!data.length || data.length % 16) return null;
  for (const b of blocks(data)) { const p = decBlock(E, b); out = out.concat(mode === 'cbc' ? xor(p, v) : p); v = b; }
  return unpad(out);
}
const hmac = (key, msg) => { let k = key.length > 64 ? unhex(sha256(key)) : key.slice(); while (k.length < 64) k.push(0); return sha256(k.map(x => x ^ 0x5c).concat(unhex(sha256(k.map(x => x ^ 0x36).concat(msg))))); };
const hex = b => b.map(x => x.toString(16).padStart(2, '0')).join('');
const entropy = b => { if (!b.length) return 0; const n = new Array(256).fill(0); b.forEach(x => n[x]++); return -n.filter(Boolean).reduce((s, c) => s + c / b.length * Math.log2(c / b.length), 0); };
const repeats = b => { const m = {}; blocks(b).filter(x => x.length === 16).forEach(x => { const h = hex(x); m[h] = (m[h] || 0) + 1; }); return m; };
X.aes = { run: aes, hmac, hex, unhex, blocks, entropy, repeats, xor };

// ===================================================================== fichiers : du texte (chaîne) ou des octets { b: base64 }
const HOME = '/home/admin';
const norm = p => { const o = []; for (const s of String(p).split('/')) { if (!s || s === '.') continue; if (s === '..') o.pop(); else o.push(s); } return '/' + o.join('/'); };
const dirOf = p => p.slice(0, p.lastIndexOf('/')) || '/';
const baseOf = p => p.slice(p.lastIndexOf('/') + 1);
const isDir = (L, p) => p === '/' || L.dirs.includes(p);
const read = (L, p) => { const f = L.fs[p]; return f ? f.c : null; };
const mkdirp = (L, p) => { let c = ''; for (const s of p.split('/').filter(Boolean)) { c += '/' + s; if (!L.dirs.includes(c)) L.dirs.push(c); } };
const write = (L, p, c, o = {}) => { mkdirp(L, dirOf(p)); const old = L.fs[p]; L.fs[p] = { c, m: o.m != null ? o.m : old ? old.m : 0o644, t: o.t != null ? o.t : L.now }; return p; };
const del = (L, p) => { delete L.fs[p]; };
const list = (L, d) => { const pre = d === '/' ? '/' : d + '/'; const o = []; for (const x of L.dirs) if (x.startsWith(pre) && x.length > pre.length && !x.slice(pre.length).includes('/')) o.push([x.slice(pre.length), 'd']); for (const x in L.fs) if (x.startsWith(pre) && !x.slice(pre.length).includes('/')) o.push([x.slice(pre.length), 'f']); return o.sort((a, b) => a[0].toLowerCase() < b[0].toLowerCase() ? -1 : 1); };
const raw = c => c == null ? [] : typeof c === 'string' ? utf8(c) : unb64(c.b);
// des octets redeviennent du texte quand ils en sont vraiment : ASCII imprimable ou UTF-8 valide, sans caractère de contrôle
const content = b => { if (b.some(x => x < 9 || (x > 13 && x < 32) || x === 127)) return { b: b64(b) }; if (b.every(x => x < 128)) return b.map(x => String.fromCharCode(x)).join(''); try { return decodeURIComponent(b.map(x => '%' + x.toString(16).padStart(2, '0')).join('')); } catch (e) { return { b: b64(b) }; } };
const size = c => raw(c).length;
const shaOf = c => sha256(raw(c));
const fromLatin = a => a.map(x => x >= 32 && x < 127 || x === 10 ? String.fromCharCode(x) : '�').join('');
const text = c => c == null ? '' : typeof c === 'string' ? c : fromLatin(raw(c));
X.HOME = HOME; X.fs = { norm, dirOf, baseOf, isDir, read, mkdirp, write, del, list, size, shaOf, text, raw, content };

// ===================================================================== clés asymétriques : chaque clé est un objet, son fichier PEM en découle
const ALG = {
  'RSA': { sig: 1, enc: 1, name: 'RSA' }, 'ED25519': { sig: 1, len: 64, name: 'ED25519' }, 'X25519': { dh: 1, name: 'X25519' }, 'EC': { sig: 1, dh: 1, len: 71, name: 'EC P-256' },
  'ML-KEM-768': { kem: 1, ct: 1088, pub: 1184, name: 'ML-KEM-768' }, 'ML-DSA-65': { sig: 1, len: 3309, pub: 1952, name: 'ML-DSA-65' },
};
const HDR = { 'RSA': [0x30, 0x82, 0x04, 0xbd, 2, 1, 0], 'ED25519': [0x30, 0x2e, 2, 1, 0, 0x30, 5, 6, 3, 0x2b, 0x65, 0x70, 4, 0x22, 4, 0x20], 'X25519': [0x30, 0x2e, 2, 1, 0, 0x30, 5, 6, 3, 0x2b, 0x65, 0x6e, 4, 0x22, 4, 0x20], 'EC': [0x30, 0x81, 0x87, 2, 1, 0], 'ML-KEM-768': [0x30, 0x82, 9, 0xbe, 2, 1, 0, 0x30, 11, 6, 9, 0x60, 0x86, 0x48, 1, 0x65, 3, 4, 4, 2], 'ML-DSA-65': [0x30, 0x82, 0x0f, 0xfe, 2, 1, 0, 0x30, 11, 6, 9, 0x60, 0x86, 0x48, 1, 0x65, 3, 4, 3, 0x12] };
const PUBH = { 'ED25519': [0x30, 0x2a, 0x30, 5, 6, 3, 0x2b, 0x65, 0x70, 3, 0x21, 0], 'X25519': [0x30, 0x2a, 0x30, 5, 6, 3, 0x2b, 0x65, 0x6e, 3, 0x21, 0], 'EC': [0x30, 0x59, 0x30, 0x13, 6, 7], 'RSA': [0x30, 0x82, 1, 0x22, 0x30, 0x0d, 6, 9, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 1, 1, 1, 5, 0], 'ML-KEM-768': [0x30, 0x82, 4, 0xb2, 0x30, 11, 6, 9, 0x60, 0x86, 0x48, 1, 0x65, 3, 4, 4, 2, 3, 0x82, 4, 0xa1, 0], 'ML-DSA-65': [0x30, 0x82, 7, 0xb2, 0x30, 11, 6, 9, 0x60, 0x86, 0x48, 1, 0x65, 3, 4, 3, 0x12, 3, 0x82, 7, 0xa1, 0] };
const nPriv = k => k.alg === 'RSA' ? (k.bits === 2048 ? 1210 : k.bits === 3072 ? 1786 : 2368) : k.alg === 'EC' ? 132 : k.alg === 'ML-KEM-768' ? 2478 : k.alg === 'ML-DSA-65' ? 4078 : 32;
const nPub = k => k.alg === 'RSA' ? k.bits / 8 + 19 : k.alg === 'EC' ? 85 : ALG[k.alg].pub || 32;
// longueur DER des clés RSA : elle dépend de la taille (une clé publique de 3 072 bits commence par MIIBojAN…)
const der = (b, k) => { if (k.alg !== 'RSA') return b; const n = b.length - 4; return b.slice(0, 2).concat(n >> 8, n & 255, b.slice(4)); };
const privB64 = k => b64(der(HDR[k.alg].concat(bytes('priv|' + k.id, nPriv(k))), k));
const pubB64 = k => b64(der(PUBH[k.alg].concat(bytes('pub|' + k.id, nPub(k))), k));
const privPem = k => pem('PRIVATE KEY', privB64(k)), pubPem = k => pem('PUBLIC KEY', pubB64(k));
const newKey = (L, alg, bits) => { const k = { id: 'k' + (++L.seq) + '-' + sha256('k' + L.seq + '|' + L.now).slice(0, 8), alg, bits: bits || 0 }; L.keys.push(k); return k; };
// clés du monde : elles existent avant le cours (partenaires, serveurs)
const W = { ondalis: { id: 'w-ondalis', alg: 'RSA', bits: 3072 }, academie: { id: 'w-academie', alg: 'RSA', bits: 3072 }, medistade: { id: 'w-medistade', alg: 'RSA', bits: 3072 }, kek1: { id: 'w-kek1', alg: 'RSA', bits: 3072 } };
const strip = s => String(s).replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
const findKey = (L, c) => { if (typeof c !== 'string') return null; const s = strip(c), priv = /BEGIN PRIVATE KEY/.test(c), pub = /BEGIN PUBLIC KEY/.test(c); if (!priv && !pub) return null; for (const k of L.keys.concat(Object.values(W))) { if (priv && s === privB64(k)) return { k, priv: true }; if (pub && s === pubB64(k)) return { k, priv: false }; } return null; };
const sigBytes = (k, sha) => bytes('sig|' + k.id + '|' + sha, k.alg === 'RSA' ? k.bits / 8 : ALG[k.alg].len);
const sign = (k, c) => ({ b: b64(sigBytes(k, shaOf(c))) });
const verify = (k, sig, c) => hex(raw(sig)) === hex(sigBytes(k, shaOf(c)));
// chiffrement RSA-OAEP : résultat aléatoire à chaque fois, lisible seulement avec la bonne clé privée
const rsaEnc = (L, k, b) => { const n = k.bits / 8, r = bytes('oaep|' + (++L.seq) + '|' + L.now, 32); const body = [b.length].concat(b); while (body.length < n - 48) body.push(0); const tag = unhex(sha256('tag|' + k.id + hex(r) + hex(body))).slice(0, 16); return { b: b64(r.concat(tag, xor(body, bytes('rsa|' + k.id + '|' + hex(r), body.length)))) }; };
const rsaDec = (k, c) => { const x = raw(c); if (x.length !== k.bits / 8) return null; const r = x.slice(0, 32), y = x.slice(48), body = xor(y, bytes('rsa|' + k.id + '|' + hex(r), y.length)); return hex(unhex(sha256('tag|' + k.id + hex(r) + hex(body))).slice(0, 16)) === hex(x.slice(32, 48)) ? body.slice(1, 1 + body[0]) : null; };
const encap = (L, k) => { const ct = bytes('kem|' + k.id + '|' + (++L.seq) + '|' + L.now, 1088); return { ct: { b: b64(ct) }, ss: { b: b64(unhex(sha256('ss|' + k.id + '|' + hex(ct)))) } }; };
const decap = (k, ct) => ({ b: b64(unhex(sha256('ss|' + k.id + '|' + hex(raw(ct))))) });
const derive = (a, b) => ({ b: b64(unhex(sha256('dh|' + [a.id, b.id].sort().join('|')))) });
X.keys = { ALG, W, newKey, findKey, privPem, pubPem, sign, verify, rsaEnc, rsaDec, encap, decap, derive };

// ===================================================================== chiffres anciens
const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const shift = (s, k) => s.replace(/[A-Z]/g, c => AZ[(AZ.indexOf(c) + k + 26) % 26]);
const alphaKey = w => [...new Set(w + AZ)].join('');
const subst = (s, from, to) => s.replace(/[A-Z]/g, c => { const i = from.indexOf(c); return i < 0 ? c : to[i]; });
// fréquence approximative des lettres en français, en pour cent, accents ramenés à la lettre nue
const FR = { E: 17, A: 8, S: 8, I: 7.5, T: 7, N: 7, R: 6.6, U: 6.3, L: 5.5, O: 5.4, D: 3.7, C: 3.3, P: 3, M: 3, V: 1.6, Q: 1.4, F: 1.1, B: .9, G: .9, H: .8, J: .5, X: .4, Y: .3, Z: .1, K: .05, W: .05 };
const freq = s => { const n = {}; for (const c of AZ) n[c] = 0; for (const c of s) if (n[c] != null) n[c]++; const tot = Object.values(n).reduce((a, b) => a + b, 0) || 1; return { n, tot, pc: c => n[c] / tot * 100, top: [...AZ].sort((a, b) => n[b] - n[a] || (a < b ? -1 : 1)) }; };
const LETTRE = `CHER TRESORIER,
LE COFFRE DU CLUB EST CACHE SOUS LA TRIBUNE NORD, DERRIERE LA TROISIEME POUTRE.
LA CLE EST CHEZ LE GARDIEN. PERSONNE NE DOIT LE SAVOIR AVANT LA FINALE.
BRULE CETTE LETTRE APRES LECTURE.
LE PRESIDENT, 4 MARS 1931
`;
const CARNET = `LE TRESORIER ECRIT CE CARNET POUR LUI SEUL. CHAQUE LETTRE EST REMPLACEE PAR UNE AUTRE, TOUJOURS LA MEME.
IL PENSE QUE PERSONNE NE LIRA JAMAIS CES LIGNES, PARCE QUE LE NOMBRE DE CLES POSSIBLES EST IMMENSE.
IL OUBLIE QUE LA LANGUE LAISSE DES TRACES. LA LETTRE LA PLUS COURANTE RESTE LA PLUS COURANTE, MEME DEGUISEE.
LES RECETTES DU DERNIER MATCH ONT ETE COMPTEES DEUX FOIS. IL MANQUE QUATRE CENTS FRANCS DANS LA CAISSE DE LA BUVETTE.
LE GARDIEN DIT QUE LE VENT A EMPORTE LES BILLETS. LE TRESORIER NOTE SEULEMENT QUE LE GARDIEN A UNE BICYCLETTE NEUVE.
LA PROCHAINE FOIS, IL DEMANDERA UN RECU.
`;
const CLE_CARNET = alphaKey('TROPHEES');
const CODES = `vestiaire-domicile;CAPITAINE
vestiaire-visiteurs;REMPLACANT
vestiaire-arbitres;SIFFLET
infirmerie;BRANCARD
armoire-medicale;GUERISON
`;
X.anc = { AZ, shift, alphaKey, subst, FR, freq, LETTRE, CARNET, CLE_CARNET, CODES, crypt: { lettre: shift(LETTRE, 7), carnet: subst(CARNET, AZ, CLE_CARNET), codes: shift(CODES, 3) } };

// ===================================================================== exports de MédiStade : enregistrements de 32 octets, donc deux blocs AES
const ETATS = { a: 'APTE', g: 'BLESSE GENOU', c: 'BLESSE CHEVILLE', r: 'REPOS', m: 'COMMOTION' };
const JOUEURS = ['A01 GARDIEN', 'A02 DEFENSEUR', 'A03 DEFENSEUR', 'A04 DEFENSEUR', 'A05 MILIEU', 'A06 MILIEU', 'A07 MILIEU', 'A08 ATTAQUANT', 'A09 ATTAQUANT', 'A10 GARDIEN', 'A11 DEFENSEUR', 'A12 MILIEU', 'A13 ATTAQUANT', 'A14 MILIEU'];
const csvOf = etats => JOUEURS.map((j, i) => j.padEnd(16) + ETATS[etats[i]].padEnd(15) + '\n').join('');
const JOURS_ETAT = { lundi: 'aagaaraacaagaa', mardi: 'aagaaramcaagaa' };
const CLE_EXPORT = '8f2b6d1c94e07a35b1c8d6e2f7094a5b63d2e8f10c7b9a4d5e6f102938475a6b';
X.med = { csv: j => csvOf(JOURS_ETAT[j]), ecb: j => ({ b: b64(aes('ecb', unhex(CLE_EXPORT), null, utf8(csvOf(JOURS_ETAT[j])))) }), CLE: CLE_EXPORT, JOUEURS, ETATS, JOURS_ETAT };

// ===================================================================== inventaire cryptographique (mission 5)
// Chaque usage : deux ou trois pièces qui ne disent pas toutes la même chose. Le dossier retient un verdict, un motif et la ligne qui le prouve.
const VERDICTS = { garder: 'Garder tel quel', cle: 'Garder l’algorithme, renouveler la clé', planifier: 'Planifier la migration', retirer: 'Retirer maintenant' };
const MOTIFS = {
  mode: 'Le mode laisse voir les répétitions', interdit: 'Algorithme retiré des normes', maison: 'La sécurité repose sur un procédé secret', hash: 'La fonction de hachage n’empêche plus les collisions', rapide: 'Fonction trop rapide pour des mots de passe',
  periode: 'La clé sert depuis trop longtemps', longue: 'La donnée doit rester protégée après la menace quantique', courte: 'La donnée perd sa valeur bien avant la menace', symetrique: 'Chiffrement symétrique, peu touché par le quantique', hybride: 'Échange de clés déjà hybride',
};
const INV = [
  { id: 'billet', n: 'Site de la billetterie', who: 'Antoine Renaud', d: 'Commandes et paiements, 13 mois', L: ['Fiche d’Ondalis, 2024 : « TLS configuré selon l’état de l’art. »', 'Relevé du 3 mai 2027 : TLS 1.3, groupe X25519MLKEM768, AES-256-GCM.', 'Certificat ECDSA P-256, renouvelé tous les 60 jours par ACME.'], v: ['garder'], m: ['hybride'], p: [1] },
  { id: 'export', n: 'Export nocturne de MédiStade', who: 'Émilie Garnier', d: 'État de santé des joueurs du centre de formation, 20 ans', L: ['Plaquette commerciale : « chiffrement militaire AES 256 bits ».', 'Documentation technique, page 41 : « cipher = AES/ECB/PKCS5Padding ».', 'La clé fait bien 256 bits et sort d’un générateur approuvé.'], v: ['retirer'], m: ['mode'], p: [1] },
  { id: 'vpn', n: 'VPN entre le siège et le stade', who: 'Sofiane Benali', d: 'Transporte entre autres les dossiers médicaux, confidentiels 20 ans', L: ['IKEv2, AES-256-GCM, clés de session renouvelées toutes les heures.', 'Échange de clés : groupe Diffie-Hellman 19 (courbe P-256), rien d’hybride.', 'Note de Sofiane : « le tunnel est à jour, aucun correctif en retard ».'], v: ['planifier'], m: ['longue'], p: [1] },
  { id: 'caisse', n: 'Caisses de la buvette', who: 'Sonia Pereira', d: 'Tickets de caisse et code du terminal', L: ['Logiciel Comptoir, version de 2019, toujours sous contrat.', 'Liaison caisse-serveur : TDEA à trois clés, mode CBC.', 'Le vendeur : « 168 bits de clé, donc plus fort que l’AES-128 ».'], v: ['retirer'], m: ['interdit'], p: [1] },
  { id: 'abonnes', n: 'Mots de passe de l’espace abonnés', who: 'Elsa Nguyen', d: '6 200 comptes', L: ['Charte du site : « vos mots de passe sont chiffrés ».', 'Schéma de la base : colonne mdp = SHA-256(mot de passe), sans autre champ.', 'SHA-256 figure parmi les fonctions approuvées par le NIST.'], v: ['retirer'], m: ['rapide'], p: [1] },
  { id: 'badge', n: 'Badges des portes techniques', who: 'Mehdi Bouzid', d: 'Accès aux locaux techniques du stade', L: ['Fabricant : « algorithme ClubCrypt, propriétaire et confidentiel, 48 bits ».', 'Aucun incident signalé depuis la pose, en 2016.', 'Marquage CE du lecteur, mesures d’émission radio.'], v: ['retirer'], m: ['maison'], p: [0] },
  { id: 'sauve', n: 'Sauvegardes hors site', who: 'Quentin Lemaire', d: 'Copie quotidienne de tous les serveurs', L: ['Chiffrement AES-256-GCM avant l’envoi chez Ondalis.', 'Clé créée le 14 mars 2022, jamais remplacée, utilisée chaque nuit.', 'Test de restauration réussi le 2 avril 2027.'], v: ['cle'], m: ['periode'], p: [1] },
  { id: 'contrat', n: 'Archives des contrats signés', who: 'Claire Dubois', d: 'Preuve à conserver 15 ans, jusqu’en 2042', L: ['Signatures RSA-3072 avec SHA-256, toutes valides aujourd’hui.', 'Règle de conservation : la signature doit rester vérifiable jusqu’en 2042.', 'Le coffre est sauvegardé deux fois par jour.'], v: ['planifier'], m: ['longue'], p: [1] },
  { id: 'borne', n: 'Mises à jour des bornes d’accueil', who: 'Sylvie Marchal', d: 'Micrologiciel de 14 bornes', L: ['Le paquet est signé par le fabricant : « intégrité garantie ».', 'Signature RSA-2048 calculée sur une empreinte SHA-1.', 'Les bornes n’acceptent une mise à jour que par câble.'], v: ['retirer'], m: ['hash'], p: [1] },
  { id: 'intranet', n: 'Intranet documentaire', who: 'Emma Fontaine', d: 'Modes d’emploi, menus, plannings, périmés en un an', L: ['TLS 1.3, groupe X25519 seul, AES-128-GCM.', 'Classement de Nora : documents internes, sans donnée personnelle, utiles moins d’un an.', 'Certificat de la PKI interne, renouvelé automatiquement.'], v: ['garder'], m: ['courte'], p: [1] },
  { id: 'disque', n: 'Disques des portables', who: 'Hugo Bernard', d: 'Poste entier, protégé en cas de vol', L: ['Chiffrement intégral XTS-AES-128, clé scellée dans la puce TPM.', 'Un article : « le quantique rend l’AES inutile ».', 'Clés de récupération déposées dans Entra ID, accès journalisé.'], v: ['garder'], m: ['symetrique'], p: [0] },
];
const invState = (L, u) => { const a = L.inv[u.id] || {}; if (!a.v || !a.m || a.p == null) return 'vide'; return u.v.includes(a.v) && u.m.includes(a.m) && u.p.includes(+a.p) ? 'ok' : 'conteste'; };
// contre-lecture d'Irène : elle ne donne pas la réponse, elle dit ce qui arriverait si le dossier partait ainsi
const OBJ = {
  billet: 'La billetterie négocie déjà un échange qui résiste. Un chantier ici prendrait la place d’un autre. Où est la mesure, et pas la promesse ?',
  export: 'Si ce fichier fuit, je n’ai pas besoin de la clé : je compare deux nuits et je vois quel joueur a changé d’état. Quelle ligne le dit ?',
  vpn: 'J’enregistre ce tunnel aujourd’hui et j’attends. Dans combien de temps le contenu perd-il sa valeur ? Quel réglage rend l’attente rentable ?',
  caisse: 'Le nombre de bits annoncé n’est pas la force réelle, et une norme a tranché. Que dit la configuration ?',
  abonnes: 'On me vole la base ce soir. Combien d’essais par seconde puis-je faire contre une seule empreinte, et contre 6 200 à la fois ?',
  badge: 'Personne de l’extérieur n’a pu examiner ce procédé. L’absence d’incident prouve-t-elle quelque chose ?',
  sauve: 'L’algorithme me convient. Mais combien de nuits de données tombent d’un coup si cette clé-là s’échappe ?',
  contrat: 'Aujourd’hui la signature est bonne. Je vous la contesterai en 2041 : que vaudra-t-elle ?',
  borne: 'Vous signez une empreinte. Que se passe-t-il si deux fichiers peuvent partager la même ?',
  intranet: 'Que vaut le menu de la cantine en 2035 ? Tout migrer en même temps, c’est ne rien protéger en premier.',
  disque: 'Un article de presse n’est pas une norme. Quelle famille d’algorithmes le quantique menace-t-il vraiment ?',
};
const PRIO = ['export', 'abonnes', 'caisse', 'badge', 'borne', 'sauve'];
// trois premières actions : l'export et les mots de passe d'abord (données de personnes, exploitables dès qu'une copie fuit), puis un autre retrait ou la clé
const prioOK = L => { const p = L.prio || []; return p.length === 3 && new Set(p).size === 3 && p.slice(0, 2).every(x => ['export', 'abonnes'].includes(x)) && PRIO.includes(p[2]); };
X.inv = { INV, VERDICTS, MOTIFS, OBJ, state: invState, prioOK, set: (L, id, a) => { L.inv[id] = Object.assign({}, L.inv[id], a); L.relu = null; }, review: L => { const r = INV.map(u => [u.id, invState(L, u)]); L.relu = { t: L.now, bad: r.filter(x => x[1] === 'conteste').map(x => x[0]), vide: r.filter(x => x[1] === 'vide').map(x => x[0]) }; ev(L, 'relecture', { bad: L.relu.bad.length, vide: L.relu.vide.length }); return L.relu; } };

// ===================================================================== politique de clés, rejouée sur trois ans (mission 4)
const DETENTEURS = [['karim', 'Karim Haddad', 'DSI', 'info'], ['quentin', 'Quentin Lemaire', 'Administre le stockage et la base', 'info'], ['sofiane', 'Sofiane Benali', 'Administre le stockage et les sauvegardes', 'info'], ['nora', 'Nora Belkacem', 'Déléguée à la protection des données', 'dpo'], ['claire', 'Claire Dubois', 'Directrice financière', 'daf'], ['mehdi', 'Mehdi Bouzid', 'Responsable de la sûreté', 'surete']];
const POL = {
  lieu: ['Où vit la clé maîtresse (KEK) ?', [['fichier', 'Un fichier sur srv-app01', 'Gratuit. L’application la lit au démarrage.'], ['coffre', 'Un coffre logiciel dédié', 'La clé ne sort pas ; chaque demande est journalisée.'], ['hsm', 'Un module matériel (HSM)', 'La clé ne sort jamais du boîtier. 18 000 € par an.']]],
  oup: ['Combien de temps protège-t-elle de nouvelles données ?', [['6', '6 mois', 'Quatre changements en deux ans.'], ['12', '12 mois', 'Un changement par an.'], ['24', '24 mois', 'Un changement tous les deux ans.'], ['60', '5 ans', 'Un seul changement, à la fin du contrat.']]],
  copie: ['Comment la récupère-t-on en cas de perte ?', [['aucune', 'Aucune copie', 'Rien à voler ailleurs.'], ['seul', 'Une copie sous enveloppe, chez une personne', 'Simple et rapide.'], ['q23', 'Trois parts, deux suffisent', 'Partage de secret, double contrôle.'], ['q33', 'Trois parts, toutes nécessaires', 'Partage de secret, triple contrôle.']]],
  portee: ['Que protège une clé de données (DEK) ?', [['tout', 'Toute la base', 'Une seule clé à suivre.'], ['annee', 'Une année de dossiers', 'Une clé par exercice.'], ['dossier', 'Un seul dossier', 'Une clé par joueur, environ 900 clés.']]],
  rot: ['Que fait-on quand la clé maîtresse change ?', [['rien', 'Rien : l’ancienne reste en service', 'Aucun travail.'], ['envelopper', 'On réenveloppe les clés de données', 'Le contenu chiffré ne bouge pas.'], ['rechiffrer', 'On rechiffre tous les fichiers', '4 To à relire et à réécrire.']]],
  cons: ['Quand détruit-on la clé d’un dossier ?', [['2', 'Deux ans après son dernier usage', 'On réduit ce qui traîne.'], ['20', 'À la fin de la conservation décidée par Nora', '20 ans après le départ du joueur.'], ['jamais', 'Jamais', 'On garde tout, au cas où.']]],
  sig: ['La clé qui signe les certificats médicaux du médecin', [['partage', 'Un fichier partagé par le cabinet médical', 'Chacun peut dépanner.'], ['carte', 'Une carte à puce personnelle, sans copie', 'Perdue ? On révoque et on en refait une.'], ['sequestre', 'Une carte, et une copie chez Karim', 'On peut signer même en son absence.']]],
};
// chaque réponse se rattache à l'exigence qui l'impose ; l'ordre d'affichage ne suit pas celui des questions
const EXIG = [
  ['portee', 'Nora', 'Un ancien joueur peut faire effacer son dossier sous trente jours, sauvegardes comprises, sans toucher à celui des autres.'],
  ['oup', 'Irène, d’après le NIST', 'Une clé qui en enveloppe d’autres ne protège plus rien de neuf après deux ans de service.'],
  ['sig', 'Claire', 'Un certificat médical contesté doit désigner son auteur, sans autre suspect possible.'],
  ['lieu', 'Sofiane', 'Un intrus peut copier tous les fichiers de srv-app01 : à eux seuls, ils ne doivent rien livrer.'],
  ['cons', 'Nora', 'Un dossier reste lisible vingt ans après le départ du joueur, et pas au-delà.'],
  ['copie', 'Karim', 'Une panne ou une absence ne doit pas rendre les dossiers illisibles, et personne ne doit pouvoir les ouvrir seul.'],
  ['rot', 'Quentin', 'La fenêtre de nuit dure six heures. Relire et réécrire 4 To en prend trente et une.'],
];
const justN = P => Object.keys(POL).filter(k => { const n = (P.why || {})[k]; return n != null && EXIG[+n] && EXIG[+n][0] === k; }).length;
const nom = id => (DETENTEURS.find(d => d[0] === id) || ['', id])[1];
function rejouer(P) {
  const g = P.gard || [], srv = new Set(g.map(x => (DETENTEURS.find(d => d[0] === x) || [])[3])), admins = g.filter(x => x === 'quentin' || x === 'sofiane').length, quorum = P.copie === 'q23' || P.copie === 'q33';
  const E = []; const add = (t, n, ok, x) => E.push({ t, n, ok: !!ok, x });
  add('Septembre 2027', 'Un détenteur est absent trois mois', P.copie === 'q23' || (P.copie === 'aucune' && P.lieu !== 'fichier'), P.copie === 'q23' ? 'Deux parts suffisent : la récupération reste possible, et aucune personne seule ne détient la clé.' : P.copie === 'q33' ? 'Il manque une part sur trois. La clé est irrécupérable jusqu’à son retour : trois contrôles valent mieux que deux, sauf le jour où il en manque un.' : P.copie === 'seul' ? 'La personne absente était la seule à détenir l’enveloppe. Et depuis des mois, elle pouvait aussi tout lire sans témoin.' : P.lieu === 'fichier' ? 'Il n’y a pas de copie, donc personne à attendre. Mais regarde la suite.' : 'Personne à attendre : tout repose sur l’équipement.');
  add('Janvier 2028', 'Le disque de srv-app01 et le coffre tombent en panne la même nuit', P.copie === 'q23' || P.copie === 'q33' || P.copie === 'seul', P.copie === 'aucune' ? 'Aucune copie. 900 dossiers médicaux sont intacts, chiffrés, et perdus pour toujours. Une clé perdue équivaut à une donnée détruite : la disponibilité a cédé.' : 'La clé maîtresse est reconstituée sur un matériel neuf, avec un procès-verbal.');
  add('Mars 2028', 'Un intrus copie tous les fichiers de srv-app01', P.lieu !== 'fichier', P.lieu === 'fichier' ? 'La clé maîtresse était à côté des données : il a emporté le coffre et son ouverture. 900 dossiers lisibles.' : 'Il repart avec du contenu chiffré et des clés enveloppées, inutilisables sans la clé maîtresse. Le journal montre ses demandes : on sait quels dossiers prévenir.');
  add('Juin 2028', 'Un ancien joueur obtient l’effacement de son dossier', P.portee === 'dossier', P.portee === 'dossier' ? 'On détruit sa clé, toutes ses copies comprises. Les sauvegardes gardent des octets que plus personne ne lira : c’est le crypto-shredding.' : `Sa clé protège aussi ${P.portee === 'annee' ? 'toute une promotion' : 'toute la base'}. Impossible de la détruire : il faudrait rouvrir et réécrire chaque sauvegarde.`);
  const n = Math.max(0, Math.ceil(36 / +(P.oup || 99)) - 1);
  add('Septembre 2028', 'Irène Castel contrôle la durée de service de la clé maîtresse', +P.oup <= 24, +P.oup <= 24 ? `${n} changement${n > 1 ? 's' : ''} sur la période : la quantité de données exposée à une seule clé reste bornée.` : 'Même clé depuis le premier jour, et pour deux ans encore. Le NIST suggère deux ans au plus pour ce type de clé : l’écart n’est pas justifié.');
  add('Octobre 2028', 'La nuit du changement de clé', P.rot === 'envelopper', P.rot === 'envelopper' ? '900 petites clés déchiffrées puis réenveloppées en deux minutes, dans la fenêtre de six heures. L’ancienne clé maîtresse peut être détruite.' : P.rot === 'rechiffrer' ? '4 To à relire et à réécrire : 31 heures pour une fenêtre de six. À 6 h, la base est à moitié convertie et l’infirmerie n’ouvre plus.' : 'La nouvelle clé protège les nouveaux dossiers, mais les anciens dépendent toujours de l’ancienne, qu’on ne peut ni détruire ni oublier.');
  add('Février 2029', 'Le médecin conteste avoir signé un certificat', P.sig === 'carte', P.sig === 'carte' ? 'Il est le seul à avoir pu utiliser sa clé. Sa contestation ne tient pas : c’est la non-répudiation.' : P.sig === 'partage' ? 'Quatre personnes pouvaient signer à sa place. La signature prouve que le cabinet a signé, pas lui.' : 'Karim détenait une copie. Même honnête, il offre au médecin l’argument parfait : « quelqu’un d’autre avait ma clé ».');
  add('Mai 2029', 'Un joueur blessé demande son dossier de 2027', P.cons === '20', P.cons === '20' ? 'Le dossier s’ouvre. Sa clé vit aussi longtemps que la donnée qu’elle protège, et pas davantage.' : P.cons === '2' ? 'La clé a été détruite en 2029, à la fin des deux ans. Le dossier devait vivre 20 ans.' : 'Le dossier s’ouvre. Mais Nora relève des clés, donc des données lisibles, au-delà de la durée qu’elle a fixée.');
  add('Juillet 2029', 'Deux détenteurs s’entendent pour lire les dossiers', quorum && g.length === 3 && srv.size >= 2 && admins <= 1, !quorum ? 'Il n’y a pas de double contrôle : une seule personne suffit, ou personne ne peut.' : g.length !== 3 ? 'Il faut désigner trois détenteurs.' : srv.size < 2 ? 'Tous viennent du même service : une seule pression hiérarchique, et le double contrôle disparaît.' : admins > 1 ? `${nom('quentin')} et ${nom('sofiane')} réunissent deux parts, et ils ont déjà la main sur le stockage. À eux deux, ils lisent tout.` : 'Toute paire réunit deux fonctions différentes, et l’une des deux au moins n’a pas accès au stockage.');
  return E;
}
const polFull = P => Object.keys(POL).every(k => P[k]) && (P.gard || []).length > 0;
X.pol = { POL, EXIG, justN, DETENTEURS, rejouer, full: polFull, cost: P => (P.lieu === 'hsm' ? 18000 : P.lieu === 'coffre' ? 4000 : 0) + (P.sig === 'carte' || P.sig === 'sequestre' ? 600 : 0), play: L => { const E = rejouer(L.pol); L.replay = { sig: JSON.stringify(L.pol), t: L.now, bad: E.filter(e => !e.ok).length }; ev(L, 'rejeu', { bad: L.replay.bad }); return E; }, okAt: (L, n) => { const e = L.replay && L.replay.sig === JSON.stringify(L.pol) ? rejouer(L.pol)[n] : null; return !!(e && e.ok); }, fresh: L => !!L.replay && L.replay.sig === JSON.stringify(L.pol) };

// ===================================================================== plan de migration (mission 6)
const SEM = ['2e sem. 2027', '1er sem. 2028', '2e sem. 2028', '1er sem. 2029', '2e sem. 2029'], CAP = 30;
const CH = [
  { id: 'agile', n: 'Inventaire tenu à jour et choix de l’algorithme sorti du code', j: 20, pret: 0, d: 'Un algorithme se change ensuite par configuration.', need: 1 },
  { id: 'vpn', n: 'VPN siège-stade : échange de clés hybride', j: 15, pret: 1, fin: 2, vie: 20, d: 'Le tunnel transporte les dossiers médicaux. Micrologiciel compatible au 1er semestre 2028.', need: 1 },
  { id: 'hors', n: 'Sauvegardes chez Ondalis : clés enveloppées avec ML-KEM', j: 15, pret: 0, fin: 2, vie: 20, d: 'Les clés des sauvegardes sont enveloppées avec RSA. Une copie chez Ondalis suffit à attendre.', need: 1 },
  { id: 'medi', n: 'Transferts MédiStade : nouvelle bibliothèque', j: 20, pret: 0, fin: 2, vie: 20, apres: 'agile', d: 'L’algorithme est écrit en dur dans le connecteur : il faut d’abord l’en sortir.', need: 1 },
  { id: 'borne', n: 'Bornes d’accueil : vérification de micrologiciel en ML-DSA', j: 20, pret: 1, fin: 3, vie: 11, d: 'Les nouvelles bornes, commandées au 1er semestre 2029, serviront jusqu’en 2038. La clé publique est gravée à l’usine.', need: 1 },
  { id: 'pki', n: 'PKI interne : autorité et certificats ML-DSA', j: 25, pret: 3, vie: 2, d: 'Version stable annoncée pour le 1er semestre 2029.', need: 1 },
  { id: 'aes', n: 'Rechiffrer les archives d’AES-128 vers AES-256', j: 30, pret: 0, d: '« Le quantique casse tout », dit l’argumentaire du fournisseur.', drop: 'symetrique' },
  { id: 'qkd', n: 'Liaison quantique (QKD) entre le siège et le stade', j: 60, pret: 1, d: '« Inviolable par les lois de la physique. » Fibre dédiée et boîtiers : 180 000 €.', drop: 'niche' },
  { id: 'intra', n: 'Intranet documentaire : échange hybride', j: 10, pret: 0, d: 'Documents sans donnée personnelle, utiles moins d’un an. Le serveur sera arrêté fin 2028.', drop: 'courte' },
];
const DROP = { symetrique: 'Menace faible : Grover ne fait que réduire la marge du symétrique', niche: 'Usage de niche : matériel dédié, et toujours besoin d’un canal authentifié', courte: 'La donnée et le système auront disparu avant la menace', cher: 'Trop cher cette année', plustard: 'On verra quand l’ordinateur existera' };
const CLAUSES = { agile: 'Le prestataire sait changer d’algorithme par configuration, tient à jour la liste de ses usages cryptographiques et livre l’échange de clés hybride avant la fin de 2028.', etat: 'Le prestataire applique une cryptographie conforme à l’état de l’art pendant toute la durée du contrat.', fips: 'Le prestataire n’emploie que des algorithmes « quantum safe », certifiés, avec une pénalité de 5 % en cas de manquement.', aes: 'Le prestataire chiffre toutes les données d’Aurora en AES-256, au repos et en transit, sans exception.' };
// pourquoi une clause ne va pas : un défaut par clause écartée, et un motif qui ne convient à aucune
const DEFAUTS = { cible: 'Elle renforce ce que le quantique menace peu, et oublie l’échange de clés', prix: 'Elle coûterait trop cher à Ondalis', flou: 'Aucun critère ni date : personne ne saura dire quand elle n’est plus tenue', label: 'Un label sans norme citée, et une sanction qui arrive après coup' };
const CL_TORT = { etat: 'flou', fips: 'label', aes: 'cible' };
const CL_SUITE = { etat: 'Ondalis soutient en 2030 que son échange RSA est encore « l’état de l’art ». Rien dans la phrase ne permet de répondre.', fips: 'Ondalis montre un autocollant « quantum safe », sans norme. La pénalité se plaide, et rien n’a migré.', aes: 'Les données sont en AES-256, comme promis. L’échange de clés, lui, n’a pas changé : il n’était pas cité.' };
const refusOK = L => Object.keys(CL_TORT).filter(k => (L.mig.ecart || {})[k] === CL_TORT[k]).length;
const charge = (L, s) => CH.filter(c => (L.mig.it[c.id] || {}).s === s).reduce((a, c) => a + c.j, 0);
function migre(L) {
  const M = L.mig.it, R = []; for (let s = 0; s < SEM.length; s++) if (charge(L, s) > CAP) R.push(['bad', `${SEM[s]} : ${charge(L, s)} jours demandés pour ${CAP} disponibles. Le dernier chantier glisse, et les suivants avec lui.`]);
  for (const c of CH) {
    const a = M[c.id] || {}; if (a.s == null && !a.drop) { R.push(['warn', `${c.n} : ni planifié, ni écarté. Personne ne pourra dire que c’était un choix.`]); continue; }
    if (a.s != null) {
      if (c.drop) { R.push(['bad', c.id === 'qkd' ? 'Liaison quantique : elle change la distribution des clés d’un seul lien, demande toujours d’authentifier les deux bouts, et rien d’autre n’a été migré avec ces 60 jours.' : c.id === 'aes' ? 'Archives rechiffrées en AES-256 : 30 jours pour une menace que l’AES-128 supporte encore. Le VPN attendait.' : 'Intranet migré, puis arrêté.']); continue; }
      if (a.s < c.pret) R.push(['bad', `${c.n} : le fournisseur n’est pas prêt en ${SEM[a.s]}. Chantier commencé pour rien.`]);
      else if (c.apres && !((M[c.apres] || {}).s < a.s)) R.push(['bad', `${c.n} : l’algorithme est encore écrit en dur. Il fallait d’abord finir le premier chantier.`]);
      else if (c.fin != null && a.s > c.fin) R.push(['bad', c.vie === 20 ? `${c.n} : trop tard pour l’échéance de Nora (fin 2028). Chaque mois de plus, un tiers patient enregistre des dossiers valables 20 ans.` : 'Bornes commandées avec l’ancienne clé publique gravée : elles vérifieront du RSA jusqu’en 2038.']);
      else R.push(['ok', c.vie === 20 ? `${c.n} : terminé en ${SEM[a.s]}. Ce qui a été enregistré avant reste exposé, le reste ne l’est plus.` : `${c.n} : terminé en ${SEM[a.s]}.`]);
    } else if (!c.drop) R.push(['bad', `${c.n} : écarté. ${c.vie === 20 ? 'Les dossiers de 2027 à 2030 seront lisibles bien avant la fin de leurs 20 ans.' : 'Le reste du plan s’appuyait dessus.'}`]);
    else R.push([a.drop === c.drop ? 'ok' : 'bad', a.drop === c.drop ? `${c.n} : écarté, et le motif tient.` : `${c.n} : écarté, mais le motif « ${DROP[a.drop].split(' :')[0].toLowerCase()} » ne tiendra pas : ${a.drop === 'cher' ? 'si le prix baisse demain, faudra-t-il le faire ?' : a.drop === 'plustard' ? 'la récolte, elle, a déjà commencé.' : 'il décrit un autre chantier.'}`]);
  }
  const cl = L.mig.clause; if (!cl) R.push(['warn', 'Clause d’Ondalis : aucune. Le contrat est reconduit tel quel.']); else if (cl !== 'agile') R.push(['bad', `Clause d’Ondalis : ${CL_SUITE[cl]}`]); else { const n = refusOK(L); R.push([n === 3 ? 'ok' : 'warn', n === 3 ? 'Clause d’Ondalis : une capacité, une liste, une date. Les trois autres phrases sont écartées avec le bon motif.' : `Clause d’Ondalis : la phrase se défend, mais ${n} de tes 3 refus seulement ${n > 1 ? 'visent' : 'vise'} le vrai défaut. Le juriste d’Ondalis reviendra avec les autres.`]); }
  return R;
}
const sigM = L => JSON.stringify([L.mig.it, L.mig.clause, L.mig.ecart || {}]);
X.mig = { SEM, CAP, CH, DROP, CLAUSES, DEFAUTS, refusOK, charge, run: migre, play: L => { const R = migre(L); L.mig.play = { sig: sigM(L), bad: R.filter(r => r[0] !== 'ok').length }; ev(L, 'projection', { bad: L.mig.play.bad }); return R; }, fresh: L => !!L.mig.play && L.mig.play.sig === sigM(L), okItem: (L, id) => { const c = CH.find(x => x.id === id), a = L.mig.it[id] || {}; if (c.drop) return a.drop === c.drop; return a.s != null && a.s >= c.pret && (c.fin == null || a.s <= c.fin) && (!c.apres || (L.mig.it[c.apres] || {}).s < a.s); }, budget: L => SEM.every((_, s) => charge(L, s) <= CAP) };

// ===================================================================== service de paiement « webhook » : canal auxiliaire et aléa (mission 7)
const VERIF = `import hashlib
import hmac


def attendu(cle, corps):
    return hmac.new(cle, corps, hashlib.sha256).hexdigest()


def verifier(cle, corps, recu):
    bon = attendu(cle, corps)
    if len(recu) != len(bon):
        return False
    for a, b in zip(recu, bon):
        if a != b:
            return False
    return True
`;
const JETON = `import random
import time


def nouveau_jeton():
    random.seed(int(time.time()))
    return '%064x' % random.getrandbits(256)


if __name__ == '__main__':
    print(nouveau_jeton())
`;
const TESTS = `import unittest

from verif import attendu, verifier

CLE = b'cle-de-test'
CORPS = b'{"commande": 4182, "montant": 59.00}'


class Webhook(unittest.TestCase):
    def test_signature_valide(self):
        self.assertTrue(verifier(CLE, CORPS, attendu(CLE, CORPS)))

    def test_corps_modifie(self):
        self.assertFalse(verifier(CLE, CORPS + b' ', attendu(CLE, CORPS)))

    def test_signature_tronquee(self):
        self.assertFalse(verifier(CLE, CORPS, attendu(CLE, CORPS)[:32]))

    def test_signature_vide(self):
        self.assertFalse(verifier(CLE, CORPS, ''))


if __name__ == '__main__':
    unittest.main(verbosity=2)
`;
const MESURE = `# Mesure sur le serveur de recette, avec notre propre clé de test.
# Envoie des signatures dont les 0, 8, 16, 32 ou 64 premiers caractères sont justes (64 : la bonne, en entier).
from banc import chronometre

for juste in (0, 8, 16, 32, 64):
    print(juste, chronometre('http://recette.aurora.local:8080/webhook', juste, essais=20000))
`;
const BANC = `# Banc de mesure de Quentin : médiane de nombreux essais, pour effacer le bruit du réseau.
import statistics
import time
import urllib.error
import urllib.request

from cles_recette import signature_partielle


def chronometre(url, juste, essais):
    entete = {'X-Signature': signature_partielle(juste)}
    durees = []
    for _ in range(essais):
        requete = urllib.request.Request(url, data=b'{}', headers=entete)
        debut = time.perf_counter_ns()
        try:
            urllib.request.urlopen(requete).read()
        except urllib.error.HTTPError:
            pass
        durees.append(time.perf_counter_ns() - debut)
    return round(statistics.median(durees) / 1000, 2)
`;
// lecture du code : ce que fait réellement la fonction verifier, telle qu'écrite dans le fichier
function lireVerif(src) {
  const body = (/def verifier\([^)]*\):\n([\s\S]*?)(?=\n\S|$(?![\s\S]))/.exec(src) || [])[1]; if (!/^import hmac/m.test(src) || !/def attendu\(/.test(src)) return { err: 'NameError: name \'hmac\' is not defined' }; if (body == null) return { err: 'ImportError: cannot import name \'verifier\' from \'verif\'' };
  const lines = body.split('\n').map(l => l.replace(/#.*$/, '').trimEnd()).filter(l => l.trim()); if (!lines.length || lines.some(l => !/^ {4}/.test(l))) return { err: 'IndentationError: expected an indented block after function definition' };
  const top = lines.filter(l => /^ {4}\S/.test(l)); const loop = lines.some(l => /^\s+for .* in .*:/.test(l)), ret = top.filter(l => /^ {4}return /.test(l)).pop() || '';
  if (/^ {4}bon = attendu\(cle, corps\)/m.test(body) === false && /\bbon\b/.test(ret)) return { err: 'NameError: name \'bon\' is not defined' };
  if (loop) return { mode: 'boucle', good: /return True/.test(ret) };
  const cd = /return (?:hmac|secrets)\.compare_digest\(\s*(\w+|attendu\(cle, corps\))\s*,\s*(\w+|attendu\(cle, corps\))\s*\)$/.exec(ret.trim()); if (cd) { if (/secrets\./.test(ret) && !/^import secrets/m.test(src)) return { err: 'NameError: name \'secrets\' is not defined' }; const s = [cd[1], cd[2]].sort().join(); return { mode: 'constant', good: s === 'bon,recu' || s === 'attendu(cle, corps),recu' }; }
  if (/return (bon == recu|recu == bon)$/.test(ret.trim())) return { mode: 'egal', good: true };
  return { mode: 'autre', good: false };
}
const lireJeton = src => /secrets\.token_(hex|bytes|urlsafe)\(\s*(\d*)\s*\)/.test(src) && /^import secrets/m.test(src) && !/random\.(seed|getrandbits|random)/.test(src) ? (() => { const n = +(/secrets\.token_\w+\(\s*(\d*)/.exec(src) || [])[1] || 32; return n >= 16 ? 'bon' : 'court'; })() : /secrets\./.test(src) && !/^import secrets/m.test(src) ? 'err' : /random\.(seed|getrandbits|random)/.test(src) ? 'horloge' : 'err';
// journal d'accès : le trafic normal du prestataire de paiement, et une source qui cherche
// une ligne regroupe les requêtes identiques reçues en cinq minutes (champ n=)
const journal = () => { const o = [], bon = 'a71c40e9d25b', p = n => String(n).padStart(2, '0'); let k = 0; const t = i => `2027-06-10T${p(1 + Math.floor(i / 12))}:${p(i * 5 % 60)}:00`; for (let i = 0; i < 96; i++) { if (i % 6 === 0 || i === 41 || i === 77) { const ok = i % 6 === 0; o.push(`${t(i)} 203.0.113.140 POST /webhook ${ok ? 200 : 403} sig=${sha256('w' + i).slice(0, 12)} corps=c${4100 + i} n=1`); continue; } const n = Math.min(9, Math.floor(k / 8)); o.push(`${t(i)} 198.51.100.77 POST /webhook 403 sig=${(bon.slice(0, n) + sha256('z' + i)).slice(0, 12)} corps=c9999 n=4000`); k++; } return o.join('\n') + '\n'; };
X.web = { BANC, VERIF, JETON, TESTS, MESURE, lireVerif, lireJeton, journal };
// temps médian simulé, en microsecondes, selon le nombre de caractères justes
X.web.temps = (mode, n, graine) => { const b = (parseInt(sha256('t' + graine + n).slice(0, 4), 16) % 9 - 4) / 100; return (mode === 'boucle' ? 182.4 + n * .055 : mode === 'egal' ? 181.1 + n * .004 : 181.6) + b; };

// ===================================================================== la nuit du 24 juin : pièces, attaques, premières actions (mission 8)
const ATT = {
  force: 'Brute force', ctonly: 'Ciphertext only', connu: 'Known plaintext', freq: 'Frequency analysis', choisi: 'Chosen ciphertext', impl: 'Implementation attack', canal: 'Side-channel', faute: 'Fault injection', temps: 'Timing', mitm: 'Man-in-the-Middle', pth: 'Pass the hash', kerb: 'Kerberos exploitation', rancon: 'Ransomware',
};
const PIECES = [
  { id: 'hotel', n: 'Le portail de l’hôtel', src: 'Ordinateur d’Émilie Garnier, en déplacement', L: ['22:04:10 Connexion au Wi-Fi « Hotel-Invites », sans mot de passe', '22:06:31 dossiers.aurora-sport.fr : certificat émis par « Portail-Invites CA », inconnue du poste', '22:06:40 Avertissement contourné par l’utilisatrice', '22:07:02 Ouverture de session réussie, code à usage unique accepté', '22:07:44 Même session, seconde adresse source : 192.0.2.18'], a: 'mitm', p: [1], act: 'sessions',
    acts: [['sessions', 'Révoquer ses sessions, changer son mot de passe depuis un réseau sûr, interdire le contournement'], ['certif', 'Renouveler en urgence le certificat de dossiers.aurora-sport.fr'], ['mfa', 'Lui faire enregistrer un deuxième téléphone pour les codes']], why: { certif: 'Notre certificat et sa clé n’ont pas bougé : c’est un autre qui a été présenté.', mfa: 'Le code a été relayé en direct avec le reste. Un second code se relaie aussi bien.' }, min: 8 },
  { id: 'tickets', n: 'Rafale de tickets', src: 'SRV-AD01, journal Sécurité', L: ['23:12:03 4768 adm-ql01, ticket initial, chiffrement 0x12 (AES-256)', '23:12:09 à 23:12:47 4769 × 31 : 31 comptes de service différents, demandés par le même poste', '23:12:09 Type de chiffrement demandé : 0x17 (RC4)', '23:12:50 4634 fermeture de session, PC-INFIRM02', '23:13:20 Aucun échec 4625 sur ces 31 comptes'], a: 'kerb', p: [1, 2], act: 'services',
    acts: [['services', 'Donner à ces comptes de longs secrets aléatoires gérés par le domaine, et n’accepter que l’AES'], ['krbtgt', 'Réinitialiser deux fois krbtgt cette nuit'], ['verrou', 'Verrouiller les 31 comptes après trois échecs']], why: { krbtgt: 'Rien n’indique que la clé de krbtgt ait été prise. L’opération coupe des services pour un risque non constaté.', verrou: 'Les essais se font hors ligne, sur les tickets emportés : aucun échec n’arrivera jamais au contrôleur.' }, min: 25 },
  { id: 'adm', n: 'Une session sans mot de passe', src: 'SRV-FICHIERS01, journal Sécurité', L: ['23:08:12 4624 type 3, compte adm-ql01, source PC-INFIRM02', '23:08:12 Package d’authentification : NTLM', '23:08:12 Quentin : « je suis chez moi, et je n’ai jamais ouvert de session sur ce poste ce soir »', '23:08:40 Lecture de \\\\SRV-FICHIERS01\\Outils\\kek-v1.pem', '23:09:15 Mot de passe d’adm-ql01 changé il y a 9 jours, 24 caractères'], a: 'pth', p: [0, 1], act: 'isoler',
    acts: [['isoler', 'Isoler PC-INFIRM02, changer le secret d’adm-ql01 et interdire NTLM à ce compte'], ['long', 'Imposer 32 caractères au mot de passe d’adm-ql01'], ['rdp', 'Fermer le Bureau à distance sur SRV-FICHIERS01']], why: { long: 'La longueur ne protège pas : l’empreinte volée suffit, quel que soit le mot de passe.', rdp: 'Une session de type 3 n’est pas une session de Bureau à distance.' }, min: 10 },
  { id: 'oracle', n: 'Deux façons de dire non', src: 'API des dossiers médicaux, journal d’accès', L: ['21:30 à 21:52 : 14 212 requêtes d’une seule adresse, 198.51.100.77', 'Même message chiffré, un seul octet différent d’une requête à l’autre', 'Réponses : 14 156 fois « 500 padding invalide », 56 fois « 403 signature invalide »', 'Chiffrement du paramètre : AES-128-CBC, contrôle d’intégrité vérifié après', 'Aucune donnée renvoyée en clair'], a: 'choisi', p: [1, 2], act: 'erreur',
    acts: [['erreur', 'Bloquer la source, rendre une seule réponse pour toute erreur, puis passer à un chiffrement authentifié'], ['aes', 'Passer d’AES-128 à AES-256'], ['tls', 'Exiger TLS 1.3 sur l’API']], why: { aes: 'La clé n’est pas attaquée : le serveur déchiffre à la place de l’attaquant, une réponse à la fois.', tls: 'L’attaquant est le client. Le tunnel protège le trajet, pas le serveur contre celui qui lui parle.' }, min: 20 },
  { id: 'ecran', n: 'L’écran rouge de l’atelier', src: 'Poste PC-ATELIER03, au stade', L: ['23:41 Denis : « mes fichiers s’appellent tous .cle9 »', '23:41 Partage \\\\SRV-FICHIERS01\\Atelier : 212 fichiers renommés en 90 secondes, entropie 7,99 bits par octet', '23:42 Note déposée : « clé publique RSA-2048, vos clés AES sont enveloppées »', '23:43 Dernière sauvegarde immuable : 24 juin, 20 h 00, restauration testée', '23:43 Le partage Boutique commence à changer'], a: 'rancon', p: [1, 2], act: 'couper',
    acts: [['couper', 'Couper le réseau du poste sans l’éteindre, puis restaurer la sauvegarde de 20 h'], ['casser', 'Chercher la clé par force brute sur les fichiers chiffrés'], ['eteindre', 'Éteindre le poste et le réinstaller tout de suite']], why: { casser: 'Chaque fichier a sa clé AES, enveloppée par une clé publique dont seul l’attaquant a la partie privée. Il n’y a rien à chercher.', eteindre: 'La mémoire vive contient peut-être des clés et des traces. Les éteindre, c’est les détruire.' }, min: 6 },
  { id: 'lecteur', n: 'Le rapport du fabricant', src: 'Courriel reçu à 18 h, lecteurs de cartes du parking', L: ['Un laboratoire a baissé la tension du lecteur pendant 40 nanosecondes', 'Le lecteur a produit une signature RSA fausse', 'Une signature fausse et une juste suffisent à retrouver la clé privée', 'L’essai demande d’ouvrir le boîtier et d’y souder deux fils', 'Correctif : vérifier la signature avant de l’envoyer. Disponible.'], a: 'faute', p: [0, 1], act: 'planifier',
    acts: [['planifier', 'Planifier le correctif cette semaine et faire vérifier les scellés des boîtiers par Mehdi'], ['arret', 'Arrêter tous les lecteurs du parking cette nuit'], ['ignorer', 'Classer sans suite : personne ne soudera deux fils au stade']], why: { arret: 'Aucun boîtier n’est ouvert. Couper le parking cette nuit coûte plus que le risque.', ignorer: 'Un lecteur volé, étudié tranquillement, livre une clé valable sur les autres.' }, min: 5 },
];
const cel = (L, id) => L.cel.q[id] || {};
const celOK = (L, id) => { const p = PIECES.find(x => x.id === id), a = cel(L, id); return a.a === p.a && a.p != null && p.p.includes(+a.p); };
const actOK = (L, id) => cel(L, id).x === PIECES.find(x => x.id === id).act;
// la suite de la nuit : on traite les pièces dans l'ordre choisi, l'horloge avance, ce qui n'est pas traité continue
function nuit(L) {
  const O = L.cel.ordre, R = []; let t = 0; const hm = m => { const x = 23 * 60 + 45 + m; return `${String(Math.floor(x / 60) % 24).padStart(2, '0')} h ${String(x % 60).padStart(2, '0')}`; };
  let part = null, adm = null, lect = null;
  for (const id of O) { const p = PIECES.find(x => x.id === id); t += p.min; const good = actOK(L, id); R.push([good ? 'ok' : 'bad', hm(t), good ? `${p.n} : ${p.acts.find(a => a[0] === p.act)[1]}.` : `${p.n} : ${p.why[cel(L, id).x] || 'aucune action décidée.'}`]); if (id === 'ecran' && good) part = t; if (id === 'adm' && good) adm = t; if (id === 'lecteur') lect = t; }
  const perdus = part == null ? 9 : Math.min(9, 1 + Math.floor(part / 8)); R.push([perdus <= 2 ? 'ok' : 'bad', hm(part == null ? 74 : part), perdus <= 2 ? `Chiffrement arrêté : ${perdus} partage${perdus > 1 ? 's' : ''} touché${perdus > 1 ? 's' : ''}, restaurables avant l’ouverture.` : `Le chiffrement a continué : ${perdus} partages touchés. La billetterie n’ouvrira pas à 9 h.`]);
  R.push([adm != null && adm <= 20 ? 'ok' : 'bad', hm(adm == null ? 60 : adm), adm != null && adm <= 20 ? 'Le compte adm-ql01 est repris avant d’avoir servi ailleurs.' : 'Pendant ce temps, l’empreinte d’adm-ql01 a ouvert SRV-AD01 : tous les secrets du domaine sont à considérer comme perdus.']);
  if (lect != null && O.indexOf('lecteur') < 2) R.push(['bad', hm(lect), 'Le lecteur du parking a été traité avant ce qui brûlait.']);
  return { R, perdus, bad: R.filter(r => r[0] === 'bad').length };
}
const DESTIN = { karim: ['Karim Haddad, DSI', 'Il décide des coupures et du calendrier.'], nora: ['Nora Belkacem, DPO', 'Des données de santé ont peut-être été lues : c’est à elle d’évaluer la notification.'], emilie: ['Émilie Garnier', 'Son compte est coupé, et ce sont ses joueurs.'], tous: ['Tous les salariés, par courriel', 'Trop tôt : les faits ne sont pas établis, et la messagerie est peut-être lue.'], presse: ['Emma Fontaine, pour un communiqué', 'Rien n’est public. Elle se prépare quand Karim le demande.'], assureur: ['Irène Castel, qui attend le dossier demain', 'Oui, mais par Karim, une fois les faits établis : le contrat fixe la forme.'] };
// la pièce qui justifie l'appel : Karim décide de tout, Nora répond des données de santé, Émilie de son compte
const MOTIF_APPEL = { karim: PIECES.map(p => p.id), nora: ['adm', 'oracle'], emilie: ['hotel'] };
const appelOK = (L, k) => L.cel.qui.includes(k) && (MOTIF_APPEL[k] || []).includes((L.cel.mot || {})[k]);
const sigC = L => JSON.stringify([L.cel.q, L.cel.ordre, L.cel.qui, L.cel.mot || {}]);
// le rapport reprend les décisions de la console dans un vrai fichier, à signer au terminal
const rapport = L => { const l = PIECES.map(p => { const a = cel(L, p.id); return `- ${p.n} : ${ATT[a.a] || 'non qualifié'}${a.p != null ? `\n  preuve : ${p.L[+a.p]}` : ''}${a.x ? `\n  première action : ${p.acts.find(z => z[0] === a.x)[1]}` : ''}`; }); write(L, HOME + '/coffre/rapport.txt', `RAPPORT DE LA NUIT DU 24 JUIN 2027\nÉtabli par l'administrateur d'Aurora\n\n${l.join('\n')}\n\nOrdre de traitement : ${L.cel.ordre.map(id => PIECES.find(p => p.id === id).n).join(', ') || 'non fixé'}\nPersonnes prévenues : ${L.cel.qui.map(k => DESTIN[k][0]).join(' ; ') || 'aucune'}\n`); ev(L, 'rapport', {}); };
X.cel = { rapport, ATT, PIECES, DESTIN, ok: celOK, actOK, nuit, play: L => { const r = nuit(L); L.cel.play = { sig: sigC(L), bad: r.bad, perdus: r.perdus }; ev(L, 'nuit', { bad: r.bad }); return r; }, fresh: L => !!L.cel.play && L.cel.play.sig === sigC(L), appelOK };

// ===================================================================== registre des clés : états du cycle de vie (NIST SP 800-57 partie 1, révision 5)
const ETATS_CLE = {
  attente: { n: 'Préactivation', en: 'pre-activation', pro: 0, lit: 0, d: 'Créée, pas encore autorisée à servir.' },
  active: { n: 'Active', en: 'active', pro: 1, lit: 1, d: 'Protège de nouvelles données et lit les anciennes.' },
  suspendue: { n: 'Suspendue', en: 'suspended', pro: 0, lit: 0, d: 'Mise de côté le temps d’un doute ou d’une absence. Ici, on ne lit pas non plus tant que le doute dure.' },
  desactivee: { n: 'Désactivée', en: 'deactivated', pro: 0, lit: 1, d: 'Ne protège plus rien de neuf, lit encore l’ancien.' },
  compromise: { n: 'Compromise', en: 'compromised', pro: 0, lit: 1, d: 'Connue ou soupçonnée d’être connue. Lecture seulement, sous contrôle.' },
  detruite: { n: 'Détruite', en: 'destroyed', pro: 0, lit: 0, d: 'La clé n’existe plus. Sa fiche reste, pour l’audit.' },
};
const PASSAGES = { attente: ['active', 'compromise', 'detruite'], active: ['suspendue', 'desactivee', 'compromise'], suspendue: ['active', 'desactivee', 'compromise'], desactivee: ['compromise', 'detruite'], compromise: ['detruite'], detruite: [] };
const REG0 = () => [
  { id: 'KEK-SAUV-01', u: 'Enveloppe les clés des sauvegardes', e: 'active', t: utc(2022, 3, 14), docs: 1874, algo: 'AES-256' },
  { id: 'SIG-MED-01', u: 'Signe les certificats du médecin', e: 'active', t: utc(2026, 11, 2), docs: 63, algo: 'Ed25519' },
  { id: 'MAC-PAIE-01', u: 'Authentifie les messages de paiement', e: 'active', t: utc(2025, 9, 1), docs: 41200, algo: 'HMAC-SHA-256' },
  { id: 'KEK-TEST-00', u: 'Clé d’essai du projet, plus aucun document', e: 'desactivee', t: utc(2024, 1, 8), docs: 0, algo: 'AES-256' },
];
const regNew = (L, id) => { const o = L.reg.find(k => k.id === id); const m = /^(.*-)(\d+)$/.exec(id); const n = L.reg.filter(k => k.id.startsWith(m[1])).length; const nid = m[1] + p2(+m[2] + n); if (L.reg.some(k => k.id === nid)) return null; const k = { id: nid, u: o.u, e: 'attente', t: L.now, docs: 0, algo: o.algo, de: id }; L.reg.splice(L.reg.indexOf(o) + 1, 0, k); ev(L, 'cle-neuve', { id: nid }); return k; };
const regGo = (L, id, e) => {
  const k = L.reg.find(z => z.id === id); if (!k || !PASSAGES[k.e].includes(e)) return `De « ${ETATS_CLE[k.e].n} » à « ${ETATS_CLE[e].n} » : ce passage n’existe pas.`;
  if (e === 'active' && L.reg.some(z => z !== k && z.e === 'active' && z.id.replace(/\d+$/, '') === id.replace(/\d+$/, ''))) return 'Une autre clé protège déjà ce même usage. Désactive-la d’abord : une seule clé active à la fois.';
  if (e === 'detruite' && k.docs > 0) return `${k.docs.toLocaleString('fr-FR')} documents dépendent encore de cette clé. La détruire maintenant, c’est les détruire. Transfère-les d’abord.`;
  k.e = e; ev(L, 'etat', { id, e }); return null;
};
const regMove = (L, id) => { const k = L.reg.find(z => z.id === id), n = L.reg.find(z => z !== k && z.e === 'active' && z.id.replace(/\d+$/, '') === id.replace(/\d+$/, '')); if (!n) return 'Aucune clé active ne peut les reprendre.'; if (!ETATS_CLE[k.e].lit) return `Une clé « ${ETATS_CLE[k.e].n} » ne lit plus rien.`; n.docs += k.docs; k.docs = 0; ev(L, 'reenveloppe', { id, vers: n.id }); return null; };
X.reg = { ETATS: ETATS_CLE, PASSAGES, neuve: regNew, passe: regGo, transfere: regMove };

// ===================================================================== banc d'essai : consommation d'une carte pendant une signature
// Exponentiation naïve : un carré pour chaque bit, plus une multiplication quand le bit vaut 1. Le bruit baisse comme la racine du nombre de mesures.
const SECRET = '1011001110';
const trace = (n, constant) => { const o = []; let i = 0; const bruit = () => { const h = parseInt(sha256(`tr|${i++}|${n}|${constant}`).slice(0, 6), 16) / 0xffffff - .5; return h * 1.9 / Math.sqrt(n); }; for (const b of SECRET) { const ops = constant ? ['c', 'm'] : b === '1' ? ['c', 'm'] : ['c']; for (const p of ops) for (let k = 0; k < (p === 'c' ? 6 : 9); k++) o.push((p === 'c' ? .42 : .78) + bruit()); for (let k = 0; k < 3; k++) o.push(.12 + bruit()); } return o; };
// flux : deux messages chiffrés en CTR avec la même clé et le même compteur de départ
const FLUX = ['VIREMENT 4800 EUR A TRICOTS FOREZ', 'CODE COFFRE INFIRMERIE 7419 MERCI'];
const flux = memeIV => { const k = bytes('flux-cle', 16), i1 = bytes('flux-iv1', 16), i2 = memeIV ? i1 : bytes('flux-iv2', 16); const c = FLUX.map((m, i) => aes('ctr', k, i ? i2 : i1, utf8(m))); return { c, x: xor(c[0], c[1]) }; };
X.banc = { SECRET, trace, FLUX, flux };

// ===================================================================== contrats et signatures (mission 3), coffre des dossiers (mission 8)
const AVENANT = `AVENANT N° 3 AU CONTRAT D'HÉBERGEMENT
Entre Ondalis SAS et Aurora SAS. Fait le 6 avril 2027.
Article unique. Le délai de rétablissement passe de huit à quatre heures.
Signé pour Ondalis : Mélanie Faure, directrice de compte.
`;
const COMMANDE = `BON DE COMMANDE 2104
Date : 21 avril 2027
Articles : 4 000 écharpes, 6,20 euros pièce. Total : 24 800 euros.
Donneur d'ordre : Aurora. Fournisseur : Tricots du Forez.
`;
const CONV = t => `CONVENTION AVEC LE LABORATOIRE BIOVAL
Analyses de sang des joueurs du centre de formation.
Durée de conservation des résultats par le laboratoire : ${t}.
Fait le 19 avril 2027.
`;
const ATTEST = `ATTESTATION DE L'ÉDITEUR MÉDISTADE
Les exports du logiciel sont chiffrés selon l'état de l'art.
Fait le 12 avril 2027.
`;
const CLE_PART = '4be17c0d92a5f3866e10b7c4d9283f5a7061e8b2c35d4f9708a6b1c2d3e4f506';
const VOCAB = `CONTRE-LECTURE DES QUATRE DOCUMENTS
Écris constat.csv, une ligne par document : document;verdict;preuve
Verdicts possibles :
  opposable    la signature tient, et seul le signataire a pu la produire
  repudiable   le contrôle réussit, mais l'autre partie a pu le produire aussi
  altere       le contenu n'est plus celui qui a été signé
  compromis    la signature a été produite après la compromission de la clé
La preuve est le nom du fichier qui emporte la décision (clé, registre, copie d'origine).
Exemple : facture-0312.txt;opposable;tricots.pub
`;
const pubSha = k => sha256(utf8(pubPem(k)));
const REG = () => `empreinte de la clé publique;titulaire;état;depuis\n${pubSha(W.ondalis)};Ondalis SAS;active;2026-02-01\n${pubSha(W.academie)};Laboratoire Bioval;active;2026-11-15\n${pubSha(W.medistade)};MédiStade;compromise;2027-04-03\n`;
const CONSTAT = [['avenant-ondalis.txt', 'opposable', ['ondalis.pub', 'registre-cles.csv']], ['commande-2104.txt', 'repudiable', ['cle-partagee.hex']], ['convention-bioval.txt', 'altere', ['recu/convention-bioval.txt', 'convention-bioval.txt', 'bioval.pub', 'convention-bioval.sig']], ['attestation-medistade.txt', 'compromis', ['registre-cles.csv']]];
const constatOK = (L, n) => { const c = read(L, HOME + '/contrats/constat.csv'); if (typeof c !== 'string') return false; const rows = c.split('\n').map(l => l.trim().split(';').map(x => x.trim())); const [d, v, p] = CONSTAT[n]; const r = rows.filter(x => x[0] === d); return r.length === 1 && r[0][1] === v && p.includes((r[0][2] || '').replace(/^\.\//, '')); };
X.ctr = { AVENANT, COMMANDE, CONV, ATTEST, CONSTAT, constatOK };
const DOSSIERS = JOUEURS.map((j, i) => `${j.slice(0, 3)};suivi ${2027 - i % 2};IRM ${i % 3 ? 'normale' : 'à revoir'};médecin du centre`).join('\n') + '\n';
const DEK1 = 'c41d7e90ab35f2680f1e2d3c4b5a69788796a5b4c3d2e1f00123456789abcdef', IV1 = '0f1e2d3c4b5a69788796a5b4c3d2e1f0';
X.cof = { DOSSIERS, DEK1, IV1 };

// ===================================================================== les treize attaques du programme : ce que l'attaquant a, ce qui le révèle, ce qui l'arrête
const FICHES = {
  force: { fr: 'Force brute', a: 'Un chiffré ou une empreinte, et du calcul', c: 'Il essaie toutes les clés, ou tous les mots de passe, jusqu’à la bonne.', t: 'En ligne : une rafale d’échecs. Hors ligne : rien du tout.', p: 'Une clé d’au moins 128 bits de force ; pour un mot de passe, une fonction lente et un sel.', q: 'Un chiffre de 40 bits, une empreinte SHA-256 de mot de passe.' },
  ctonly: { fr: 'À chiffré seul', a: 'Des messages chiffrés, rien d’autre', c: 'Il cherche une régularité : longueur, répétition, statistique.', t: 'Rien chez toi : il écoute. Ce sont tes propres chiffrés qui montrent des répétitions.', p: 'Un algorithme public et moderne, dans un mode qui rend le chiffré indiscernable du hasard.', q: 'L’export de MédiStade : deux nuits comparées, sans la clé.' },
  connu: { fr: 'À clair connu', a: 'Des paires : un clair et son chiffré', c: 'Il déduit la clé, ou une partie du flux, de ce qu’il connaît déjà.', t: 'Un en-tête fixe, un modèle de lettre, un fichier public présent aussi en version chiffrée.', p: 'Un algorithme qui y résiste par conception, comme l’AES, et jamais deux fois le même nonce.', q: 'Un virement dont on connaît la première ligne.' },
  freq: { fr: 'Analyse de fréquences', a: 'Un long chiffré, et la langue du message', c: 'Il compare les lettres ou les blocs les plus fréquents à ceux de la langue.', t: 'Une répartition déséquilibrée là où tout devrait être uniforme.', p: 'Pas de substitution lettre à lettre, pas de mode ECB.', q: 'Le carnet du trésorier.' },
  choisi: { fr: 'À chiffré choisi', a: 'Un système qui déchiffre ce qu’il lui envoie, et réagit', c: 'Il envoie des chiffrés fabriqués et lit la réaction : une erreur, un délai, un clair.', t: 'Des milliers de requêtes presque identiques, et deux sortes d’erreurs.', p: 'Un chiffrement authentifié : on vérifie avant de déchiffrer. Une seule réponse pour toute erreur.', q: 'Un service qui distingue « mauvais remplissage » et « mauvaise signature ».' },
  impl: { fr: 'Attaque de l’implémentation', a: 'Le programme, pas l’algorithme', c: 'Il exploite une erreur de codage ou de réglage : aléa prévisible, nonce répété, clé laissée en mémoire.', t: 'Des jetons identiques, des nonces répétés, une bibliothèque en retard de correctifs.', p: 'Une bibliothèque reconnue et à jour, un module validé, un aléa cryptographique, une revue du code.', q: 'Un jeton tiré de l’horloge.' },
  canal: { fr: 'Canal auxiliaire', a: 'Une mesure physique : courant, rayonnement, son, cache', c: 'Il ne casse pas le calcul, il l’écoute.', t: 'Presque rien dans les journaux. Un accès physique ou un voisin sur la même machine.', p: 'Un matériel évalué, des calculs qui ne dépendent pas du secret, un accès physique contrôlé.', q: 'La courbe de consommation d’une carte à puce.' },
  faute: { fr: 'Injection de faute', a: 'L’appareil en main, et de quoi le perturber', c: 'Il provoque une erreur de calcul (tension, horloge, laser) et compare le résultat faux au juste.', t: 'Des signatures fausses, des redémarrages, un scellé ouvert.', p: 'Vérifier le résultat avant de le rendre, des capteurs, un boîtier qui réagit à l’ouverture.', q: 'Un lecteur de parking privé de tension pendant 40 nanosecondes.' },
  temps: { fr: 'Attaque temporelle', a: 'Un chronomètre', c: 'Il déduit le secret de la durée des réponses. C’est un canal auxiliaire, praticable à distance.', t: 'Des essais très nombreux, réguliers, dont le début finit par ne plus changer.', p: 'Une comparaison et des calculs à temps constant.', q: 'Un HMAC comparé caractère par caractère.' },
  mitm: { fr: 'Homme du milieu', a: 'Une place sur le chemin', c: 'Il établit deux conversations, une avec chaque côté, et relaie.', t: 'Un certificat inconnu, une empreinte différente, une session vue de deux adresses.', p: 'Authentifier l’échange de clés : certificat vérifié, avertissement impossible à contourner.', q: 'Le portail Wi-Fi d’un hôtel.' },
  pth: { fr: 'Passe l’empreinte', a: 'L’empreinte NT d’un compte, prise en mémoire', c: 'Il la présente telle quelle à NTLM. Aucun mot de passe à retrouver.', t: 'Une ouverture de session réseau NTLM (4624, type 3) depuis un poste inattendu.', p: 'Couper NTLM, protéger la mémoire, séparer les comptes d’administration.', q: 'adm-ql01 ouvert depuis l’infirmerie.' },
  kerb: { fr: 'Exploitation de Kerberos', a: 'Un compte ordinaire du domaine, ou une clé du domaine', c: 'Il demande des tickets de service et les casse hors ligne, ou fabrique ses propres tickets.', t: 'Une rafale de 4769, souvent en RC4 ; un ticket sans demande initiale.', p: 'Des secrets de service longs et aléatoires, AES seul, krbtgt surveillé.', q: '31 tickets en 38 secondes.' },
  rancon: { fr: 'Rançongiciel', a: 'Des droits d’écriture chez toi, et une clé publique à lui', c: 'Il retourne la cryptographie : une clé AES par fichier, enveloppée par sa clé publique.', t: 'Des renommages en masse, une entropie qui grimpe, une note.', p: 'Des droits serrés, une détection rapide, une sauvegarde immuable et testée.', q: 'Les fichiers .cle9 de l’atelier.' },
};
const FICHES27 = [
  ['Adversary-in-the-Middle', 'Le nouveau nom de Man-in-the-Middle, celui qu’emploie aussi MITRE ATT&CK.'],
  ['Zero-day', 'Une faille exploitée avant que l’éditeur ait un correctif. On ne la corrige pas, on la contourne : inventaire à jour, algorithme remplaçable par configuration, surveillance.'],
  ['Adversarial AI', 'Une entrée fabriquée pour tromper un modèle : la caméra ne reconnaît plus une plaque à cause d’un autocollant. On teste le modèle avec de telles entrées, et une personne tranche les cas à enjeu.'],
  ['Model poisoning', 'Des données ou des paramètres trafiqués pendant l’apprentissage. La cryptographie aide ici : jeux de données et modèles signés, provenance vérifiée.'],
  ['Deepfake', 'Une voix ou un visage synthétiques. On ne se fie pas à l’oreille : on rappelle un numéro connu, et aucune part de clé ne se remet au téléphone.'],
];
X.FICHES = FICHES; X.FICHES27 = FICHES27;

// ===================================================================== états de départ : chaque mission pose ses fichiers
const at = (d, h, m = 0) => Date.UTC(2027, d > 100 ? 5 : 4, d % 100, h - 2, m);   // jour de mai, ou 100 + jour de juin ; heure de Paris
const put = (L, p, c, o) => write(L, HOME + '/' + p, c, o);
const pre = {
  archives(L) { L.now = L.t0 = at(11, 9, 20); const t = at(11, 8, 40); put(L, 'archives/lettre-1931.txt', X.anc.crypt.lettre, { t }); put(L, 'archives/carnet-1931.txt', X.anc.crypt.carnet, { t }); put(L, 'archives/codes-vestiaires.csv', X.anc.crypt.codes, { t }); put(L, 'archives/LISEZMOI.txt', 'lettre-1931.txt    lettre trouvée derrière la vitrine des trophées\ncarnet-1931.txt    première page du carnet du trésorier\ncodes-vestiaires.csv    export de VestiaPro, logiciel des serrures du stade, AUJOURD\'HUI en service\n', { t }); },
  exports(L) { L.now = L.t0 = at(18, 9, 5); const t = at(18, 2, 0); put(L, 'exports/lundi.ecb', X.med.ecb('lundi'), { t: t - D }); put(L, 'exports/mardi.ecb', X.med.ecb('mardi'), { t }); put(L, 'exports/cle-export.hex', CLE_EXPORT + '\n', { t: t - 30 * D }); put(L, 'exports/LISEZMOI.txt', 'Exports nocturnes de MédiStade. AES-256, clé dans cle-export.hex.\nUn enregistrement = 32 octets : 16 pour le joueur, 16 pour son état.\nDestinataire : infirmerie du centre de formation.\n', { t }); },
  contrats(L) {
    L.now = L.t0 = at(27, 10, 15); const t = at(24, 9), c = (n, x) => put(L, 'contrats/' + n, x, { t });
    c('avenant-ondalis.txt', AVENANT); c('avenant-ondalis.sig', sign(W.ondalis, AVENANT)); c('ondalis.pub', pubPem(W.ondalis));
    c('commande-2104.txt', COMMANDE); c('commande-2104.hmac', hmac(unhex(CLE_PART), utf8(COMMANDE)).toUpperCase() + '\n'); put(L, 'contrats/cle-partagee.hex', CLE_PART + '\n', { t, m: 0o600 });
    c('convention-bioval.txt', CONV('vingt ans')); c('convention-bioval.sig', sign(W.academie, CONV('deux ans'))); c('bioval.pub', pubPem(W.academie)); c('recu/convention-bioval.txt', CONV('deux ans'));
    c('attestation-medistade.txt', ATTEST); c('attestation-medistade.sig', sign(W.medistade, ATTEST)); c('medistade.pub', pubPem(W.medistade)); c('registre-cles.csv', REG()); c('LISEZMOI.txt', VOCAB);
  },
  webhook(L) { L.now = L.t0 = at(111, 9, 30); const t = at(26, 16); const w = (n, x, o) => put(L, 'webhook/' + n, x, Object.assign({ t }, o)); w('verif.py', VERIF); w('jeton.py', JETON); w('test_verif.py', TESTS); w('mesure.py', MESURE); w('banc.py', BANC); w('cle.hex', '5d0c7a91e4f6b82330a1c9d7e5f48b6627190f3e8d5c4b7a69f0e1d2c3b4a596\n', { m: 0o600 }); put(L, 'webhook/acces.log', journal(), { t: at(111, 9), m: 0o444 }); },
  nuit(L) { L.now = L.t0 = at(124, 23, 45); const t = at(124, 20); const w = (n, x, o) => put(L, 'coffre/' + n, x, Object.assign({ t }, o)); w('dossiers.v1', { b: b64(aes('cbc', unhex(DEK1), unhex(IV1), utf8(DOSSIERS))) }); w('iv.v1', IV1 + '\n'); L.seq = 40; w('dek.v1', rsaEnc(L, W.kek1, utf8(DEK1))); L.seq = 0; w('kek-v1.pem', privPem(W.kek1), { m: 0o600 }); w('LISEZMOI.txt', 'dossiers.v1  dossiers médicaux, AES-256-CBC, vecteur dans iv.v1\ndek.v1       clé des dossiers (64 caractères hexadécimaux), enveloppée par RSA-OAEP avec la clé maîtresse\nkek-v1.pem   clé maîtresse, version 1. Une copie traînait sur \\\\SRV-FICHIERS01\\Outils, à côté d\'une copie de ce dossier.\n'); },
};
X.pre = pre;
function base() {
  const L = { v: 1, t0: T0, now: T0, seq: 0, fs: {}, dirs: [], keys: [], ev: [], reg: REG0(), inv: {}, prio: [], relu: null, pol: { gard: [] }, replay: null, mig: { it: {}, clause: '', ecart: {}, play: null }, cel: { q: {}, ordre: [], qui: [], mot: {}, play: null }, banc: {}, R: {}, ui: {} };
  mkdirp(L, HOME); mkdirp(L, '/tmp'); return L;
}
X.base = base;
X.snapshot = L => { const o = {}; for (const k in L) if (k !== 'R' && k !== 'ui' && k !== 'spec') o[k] = L[k]; return JSON.stringify(o); };
X.restoreInto = (L, snap) => { const o = typeof snap === 'string' ? JSON.parse(snap) : clone(snap); if (o && o.v === 1) Object.assign(L, o); L.R = {}; L.ui = {}; return L; };
if (typeof module !== 'undefined') module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);

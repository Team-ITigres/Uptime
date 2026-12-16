/* Uptime · PKI et certificats — modèle (sans DOM).
   Objets cryptographiques (clés, certificats X.509 v3, CSR, CRL) identifiés par un id ; les fichiers sont du texte PEM
   (retrouvé par son contenu) ou des objets binaires (DER, PKCS#12). Vérification de chaîne à la manière d'OpenSSL / CryptoAPI
   (émetteur, AKI/SKI, signature, dates, contraintes de base, usages, longueur de chemin, contraintes de nom, révocation, nom d'hôte).
   Le monde d'Aurora : poste d'admin Linux, serveurs web, pare-feu fw01 (autorité racine actuelle), NPS, postes Windows, Intune / Cloud PKI. */
(function (G) {
'use strict';
const PK = G.PK = G.PK || {};

// ===================================================================== utilitaires
const hash = s => { let h = 2166136261 >>> 0; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; };
const hexOf = (seed, n) => { let h = hash(seed) || 1, o = ''; for (let i = 0; i < n; i++) { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; o += (h & 255).toString(16).padStart(2, '0'); } return o; };
const colon = (hex, up) => (hex.match(/../g) || []).join(':')[up ? 'toUpperCase' : 'toString']();
const clone = o => JSON.parse(JSON.stringify(o));
const pad = n => String(n).padStart(2, '0');
const MIN = 60000, H = 60 * MIN, D = 24 * H;
const T0 = Date.UTC(2026, 11, 8, 8, 0, 0);          // lundi 8 décembre 2026, 9 h à Paris
const BOSS_T = Date.UTC(2027, 5, 1, 16, 0, 0);      // mardi 1er juin 2027, 18 h : la veille du match
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const gmt = t => { const d = new Date(t); return `${MON[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, ' ')} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} ${d.getUTCFullYear()} GMT`; };
const utcT = t => { const d = new Date(t); return `${String(d.getUTCFullYear()).slice(2)}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`; };
// heure de Paris (heure d'été entre le dernier dimanche de mars et le dernier dimanche d'octobre, à 1 h UTC)
const lastSun = (y, m) => { const d = new Date(Date.UTC(y, m + 1, 0, 1)); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return d.getTime(); };
const paris = t => { const y = new Date(t).getUTCFullYear(); return t + ((t >= lastSun(y, 2) && t < lastSun(y, 9)) ? 2 : 1) * H; };
const fr = (t, withTime = true) => { const d = new Date(paris(t)); return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}${withTime ? ` ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}` : ''}`; };
const frDay = t => fr(t, false);
const days = n => n * D;
PK.util = { hash, hexOf, colon, clone, pad, MIN, H, D, T0, BOSS_T, gmt, utcT, fr, frDay, paris, days };

// ===================================================================== noms distinctifs (DN)
// DN = [[attr, valeur], …] dans l'ordre (C, O, OU, CN…)
const SHORT = { countryName: 'C', stateOrProvinceName: 'ST', localityName: 'L', organizationName: 'O', organizationalUnitName: 'OU', commonName: 'CN', emailAddress: 'emailAddress' };
PK.parseSubj = s => {
  const out = []; String(s || '').replace(/^\s*\//, '').split(/(?<!\\)\//).forEach(p => { if (!p.trim()) return; const i = p.indexOf('='); if (i < 1) throw new Error('subject name is expected to be in the format /type0=value0/type1=value1/type2=...'); const k = p.slice(0, i).trim(); out.push([SHORT[k] || k, p.slice(i + 1).replace(/\\\//g, '/').trim()]); });
  if (!out.length) throw new Error('empty subject'); return out;
};
PK.dn = dn => (dn || []).map(([k, v]) => `${k} = ${v}`).join(', ');             // forme OpenSSL 3 (oneline)
PK.dnSlash = dn => (dn || []).map(([k, v]) => `/${k}=${v}`).join('');
PK.dnWin = dn => (dn || []).slice().reverse().map(([k, v]) => `${k}=${v}`).join(', '); // forme Windows / Intune
PK.dnKey = dn => (dn || []).map(([k, v]) => k.toUpperCase() + '=' + String(v).trim().toLowerCase()).join('/');
PK.cn = dn => ((dn || []).find(x => x[0] === 'CN') || [])[1] || '';

// ===================================================================== usages et extensions
const KU = [['digitalSignature', 'Digital Signature'], ['nonRepudiation', 'Non Repudiation'], ['keyEncipherment', 'Key Encipherment'], ['dataEncipherment', 'Data Encipherment'], ['keyAgreement', 'Key Agreement'], ['keyCertSign', 'Certificate Sign'], ['cRLSign', 'CRL Sign'], ['encipherOnly', 'Encipher Only'], ['decipherOnly', 'Decipher Only']];
const KUN = Object.fromEntries(KU); const KUL = Object.fromEntries(KU.map(([a]) => [a.toLowerCase(), a]));
const EKU = { serverAuth: ['TLS Web Server Authentication', '1.3.6.1.5.5.7.3.1', 'Authentification du serveur'], clientAuth: ['TLS Web Client Authentication', '1.3.6.1.5.5.7.3.2', 'Authentification du client'], codeSigning: ['Code Signing', '1.3.6.1.5.5.7.3.3', 'Signature du code'], emailProtection: ['E-mail Protection', '1.3.6.1.5.5.7.3.4', 'Messagerie sécurisée'], timeStamping: ['Time Stamping', '1.3.6.1.5.5.7.3.8', 'Horodatage'], OCSPSigning: ['OCSP Signing', '1.3.6.1.5.5.7.3.9', 'Signature OCSP'], msSmartcardLogin: ['Microsoft Smartcard Login', '1.3.6.1.4.1.311.20.2.2', 'Ouverture de session par carte à puce'], anyExtendedKeyUsage: ['Any Extended Key Usage', '2.5.29.37.0', 'Tout usage'] };
const EKUBYOID = Object.fromEntries(Object.entries(EKU).map(([k, v]) => [v[1], k]));
PK.EKU = EKU; PK.KUN = KUN;
const ekuName = e => (EKU[e] || [e])[0];
PK.ekuFr = e => (EKU[e] || [e, e, e])[2];

// valeur d'extension « à la OpenSSL » (fichier de configuration, -addext) → objet ext ; sec(name) renvoie une section du .cnf
PK.applyExt = (ext, name, val, sec) => {
  let v = String(val).trim(); let crit = false;
  if (/^critical\s*,/i.test(v)) { crit = true; v = v.replace(/^critical\s*,\s*/i, ''); }
  const items = v.split(/\s*,\s*/).filter(Boolean);
  switch (name) {
    case 'basicConstraints': { const o = { ca: false, crit }; for (const it of items) { const m = /^CA\s*:\s*(true|false)$/i.exec(it); if (m) o.ca = /true/i.test(m[1]); const p = /^pathlen\s*:\s*(\d+)$/i.exec(it); if (p) o.pl = +p[1]; else if (!m) throw new Error(`invalid basicConstraints value « ${it} »`); } ext.bc = o; return; }
    case 'keyUsage': { const vals = items.map(x => { const k = KUL[x.toLowerCase()]; if (!k) throw new Error(`unknown key usage « ${x} »`); return k; }); ext.ku = { v: vals, crit }; return; }
    case 'extendedKeyUsage': { ext.eku = items.map(x => { if (EKU[x]) return x; if (EKUBYOID[x]) return EKUBYOID[x]; const k = Object.keys(EKU).find(k => k.toLowerCase() === x.toLowerCase()); if (k) return k; if (/^[\d.]+$/.test(x)) return x; throw new Error(`unknown extended key usage « ${x} »`); }); ext.ekuCrit = crit; return; }
    case 'subjectAltName': {
      const out = [];
      const one = (t, x) => { t = t.trim(); x = String(x).trim(); if (/^DNS$/i.test(t)) out.push('DNS:' + x.toLowerCase()); else if (/^IP$/i.test(t)) out.push('IP:' + x); else if (/^email$/i.test(t)) out.push('email:' + x); else if (/^URI$/i.test(t)) out.push('URI:' + x); else if (/^otherName$/i.test(t)) { const m = /^(msUPN|1\.3\.6\.1\.4\.1\.311\.20\.2\.3)\s*;\s*UTF8\s*:\s*(.+)$/i.exec(x); if (!m) throw new Error('otherName : seul msUPN;UTF8:… est pris en charge'); out.push('UPN:' + m[2]); } else throw new Error(`unsupported subjectAltName type « ${t} »`); };
      for (const it of items) {
        if (it.startsWith('@')) { const s = sec && sec(it.slice(1)); if (!s) throw new Error(`section « ${it.slice(1)} » introuvable`); for (const [k, x] of s) one(k.replace(/\.\d+$/, ''), x); continue; }
        const i = it.indexOf(':'); if (i < 1) throw new Error(`invalid subjectAltName « ${it} »`); one(it.slice(0, i), it.slice(i + 1));
      }
      ext.san = out; return;
    }
    case 'subjectKeyIdentifier': ext.skiMode = v || 'hash'; return;
    case 'authorityKeyIdentifier': ext.akiMode = v || 'keyid'; return;
    case 'crlDistributionPoints': ext.cdp = items.map(x => x.replace(/^URI\s*:\s*/i, '')); return;
    case 'authorityInfoAccess': { const a = { ca: [], ocsp: [] }; for (const it of items) { const m = /^(caIssuers|OCSP)\s*;\s*URI\s*:\s*(.+)$/i.exec(it); if (!m) throw new Error(`invalid authorityInfoAccess « ${it} »`); (/ocsp/i.test(m[1]) ? a.ocsp : a.ca).push(m[2].trim()); } ext.aia = a; return; }
    case 'nameConstraints': { const o = { permit: [], exclude: [], crit }; for (const it of items) { const m = /^(permitted|excluded)\s*;\s*DNS\s*:\s*(.+)$/i.exec(it); if (!m) throw new Error(`nameConstraints : seul permitted;DNS:… / excluded;DNS:… est pris en charge`); (/^p/i.test(m[1]) ? o.permit : o.exclude).push(m[2].trim().toLowerCase()); } ext.nc = o; return; }
    case 'certificatePolicies': ext.pol = items.filter(x => /^[\d.]+$/.test(x)); return;
    case 'nsComment': return;
    default: throw new Error(`unknown extension « ${name} »`);
  }
};
PK.extFromSection = (lines, sec) => { const ext = {}; for (const [k, v] of lines) PK.applyExt(ext, k, v, sec); return ext; };

// ===================================================================== clés et objets
const keyLabel = k => k.alg === 'RSA' ? `RSA ${k.bits}` : k.alg === 'EC' ? `EC ${k.curve}` : k.alg;
PK.keyLabel = keyLabel;
const sigAlg = (k, md) => k.alg === 'RSA' ? `${md || 'sha256'}WithRSAEncryption` : k.alg === 'EC' ? `ecdsa-with-${(md || 'sha256').toUpperCase()}` : k.alg;
PK.sigAlg = sigAlg;
const nextId = (L, p) => `${p}${++L.seq}`;
PK.newKey = (L, alg, o = {}) => {
  const k = { id: nextId(L, 'k'), alg, bits: o.bits || (alg === 'RSA' ? 2048 : alg === 'EC' ? ({ 'P-256': 256, 'P-384': 384, 'P-521': 521 })[o.curve || 'P-256'] : alg === 'ED25519' ? 256 : /ML-DSA-44/.test(alg) ? 1312 * 8 : /ML-DSA-65/.test(alg) ? 1952 * 8 : /ML-DSA-87/.test(alg) ? 2592 * 8 : 1184 * 8), curve: o.curve || null, encs: [], where: o.where || '', hsm: !!o.hsm };
  if (alg === 'EC' && !k.curve) k.curve = 'P-256';
  L.keys[k.id] = k; L.ver++; return k.id;
};
PK.ski = (L, keyId) => hexOf('ski|' + keyId, 20);
// crée un certificat. o : { subj, key, signer: certId|null (null = autosigné), signKey?, nb, na, ext, md, serial, origin }
PK.mkCert = (L, o) => {
  const id = nextId(L, 'c');
  const signerCert = o.signer ? L.certs[o.signer] : null;
  const signKey = o.signKey || (signerCert ? signerCert.key : o.key);
  const ext = clone(o.ext || {});
  if (ext.skiMode !== 'none') ext.ski = PK.ski(L, o.key);
  if (ext.akiMode !== 'none') ext.aki = signerCert ? (signerCert.ext.ski || PK.ski(L, signerCert.key)) : PK.ski(L, o.key);
  delete ext.skiMode; delete ext.akiMode;
  const k = L.keys[signKey];
  const c = { id, serial: o.serial || hexOf('serial|' + id + '|' + L.seq, 16).replace(/^[89a-f]/, '4'), subj: o.subj, iss: signerCert ? signerCert.subj : o.subj, key: o.key, sig: { by: signKey, alg: sigAlg(k || { alg: 'RSA' }, o.md) }, nb: o.nb, na: o.na, ext, origin: o.origin || 'openssl', label: o.label || '' };
  L.certs[id] = c; L.ver++; return id;
};
PK.mkCsr = (L, subj, key, ext, md) => { const id = nextId(L, 'r'); L.csrs[id] = { id, subj, key, ext: ext || {}, md: md || 'sha256' }; L.ver++; return id; };
// CRL : { id, iss, by (clé), aki, tu, nu, num, rev:[{serial, t, reason}] }
PK.mkCrl = (L, caCert, o) => { const c = L.certs[caCert]; const id = nextId(L, 'l'); L.crls[id] = { id, iss: c.subj, by: c.key, aki: c.ext.ski || PK.ski(L, c.key), tu: o.tu, nu: o.nu, num: o.num || 1, rev: clone(o.rev || []), md: o.md || 'sha256', ca: caCert }; L.ver++; return id; };
PK.isSelf = c => PK.dnKey(c.subj) === PK.dnKey(c.iss) && c.sig.by === c.key;
PK.isCA = c => !!(c.ext.bc && c.ext.bc.ca);
PK.sanDNS = c => (c.ext.san || []).filter(s => s.startsWith('DNS:')).map(s => s.slice(4));
PK.hasEku = (c, e) => !c.ext.eku || c.ext.eku.includes(e) || c.ext.eku.includes('anyExtendedKeyUsage');

// ===================================================================== PEM (texte) ↔ objets
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const body = (seed, len, prefix) => { let s = prefix || ''; for (let n = 0; s.length < len; n++) { const hx = hexOf(seed + '#' + n, 48); for (let i = 0; i < hx.length && s.length < len; i += 2) s += B64[parseInt(hx.substr(i, 2), 16) % 64]; } s = s.slice(0, len); const r = len % 4; if (r) s += '='.repeat(4 - r); return s.match(/.{1,64}/g).join('\n'); };
const certLen = (L, c) => { const k = L.keys[c.key] || { bits: 2048 }; return Math.round(((k.alg === 'RSA' ? k.bits / 8 : k.alg === 'EC' ? 90 : k.bits / 8) + (L.keys[c.sig.by] && L.keys[c.sig.by].alg === 'RSA' ? L.keys[c.sig.by].bits / 8 : 96) + 420 + (c.ext.san || []).join('').length + (c.ext.cdp ? 90 : 0) + (c.ext.aia ? 110 : 0)) * 4 / 3); };
PK.pemOf = (L, t, id, enc) => {
  if (t === 'cert') { const c = L.certs[id]; return `-----BEGIN CERTIFICATE-----\n${body('cert|' + id, certLen(L, c), 'MII')}\n-----END CERTIFICATE-----\n`; }
  if (t === 'csr') { const r = L.csrs[id]; const k = L.keys[r.key] || { bits: 2048 }; return `-----BEGIN CERTIFICATE REQUEST-----\n${body('csr|' + id, Math.round((k.alg === 'RSA' ? k.bits / 4 : 120) * 4 / 3 + 280), 'MII')}\n-----END CERTIFICATE REQUEST-----\n`; }
  if (t === 'crl') { const r = L.crls[id]; return `-----BEGIN X509 CRL-----\n${body('crl|' + id, 520 + r.rev.length * 52, 'MII')}\n-----END X509 CRL-----\n`; }
  if (t === 'key') { const k = L.keys[id]; const n = k.alg === 'RSA' ? Math.round(k.bits * 0.585 * 4 / 3 / 8 * 8) / 1 : k.alg === 'EC' ? 184 : k.alg === 'ED25519' ? 64 : Math.round(k.bits / 6); return enc == null ? `-----BEGIN PRIVATE KEY-----\n${body('key|' + id, n, k.alg === 'RSA' ? 'MII' : 'MIG')}\n-----END PRIVATE KEY-----\n` : `-----BEGIN ENCRYPTED PRIVATE KEY-----\n${body('enc|' + id + '|' + enc, n + 140, 'MII')}\n-----END ENCRYPTED PRIVATE KEY-----\n`; }
  return '';
};
// index des blocs PEM (recalculé quand des objets apparaissent)
const pemIndex = L => {
  if (L._pi && L._pi.v === L.ver) return L._pi.m;
  const m = {}; const norm = s => s.replace(/\s+/g, '');
  for (const id in L.certs) m[norm(PK.pemOf(L, 'cert', id))] = { t: 'cert', id };
  for (const id in L.csrs) m[norm(PK.pemOf(L, 'csr', id))] = { t: 'csr', id };
  for (const id in L.crls) m[norm(PK.pemOf(L, 'crl', id))] = { t: 'crl', id };
  for (const id in L.keys) { m[norm(PK.pemOf(L, 'key', id))] = { t: 'key', id }; L.keys[id].encs.forEach((p, i) => { m[norm(PK.pemOf(L, 'key', id, i))] = { t: 'key', id, enc: i, pass: p }; }); }
  Object.defineProperty(L, '_pi', { value: { v: L.ver, m }, writable: true, configurable: true, enumerable: false });
  return m;
};
// contenu d'un fichier (texte ou objet binaire) → liste d'objets { t, id, enc?, pass?, der? }
PK.parse = (L, content) => {
  if (content == null) return [];
  if (typeof content === 'object') { if (content.der) return [{ t: content.der, id: content.id, der: true }]; if (content.p12) return [{ t: 'p12', p12: content }]; return []; }
  const out = []; const re = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/g; let m; const idx = pemIndex(L);
  while ((m = re.exec(content))) { const k = (`-----BEGIN ${m[1]}-----` + m[2] + `-----END ${m[1]}-----`).replace(/\s+/g, ''); const o = idx[k]; out.push(o ? Object.assign({}, o) : { t: 'bad', label: m[1] }); }
  return out;
};
PK.derOf = (t, id) => ({ der: t, id });

// ===================================================================== vérification de chaîne
const VERR = { 2: 'unable to get issuer certificate', 3: 'unable to get certificate CRL', 7: 'certificate signature failure', 8: 'CRL signature failure', 9: 'certificate is not yet valid', 10: 'certificate has expired', 11: 'CRL is not yet valid', 12: 'CRL has expired', 18: 'self-signed certificate', 19: 'self-signed certificate in certificate chain', 20: 'unable to get local issuer certificate', 21: 'unable to verify the first certificate', 23: 'certificate revoked', 24: 'invalid CA certificate', 25: 'path length constraint exceeded', 26: 'unsupported certificate purpose', 47: 'permitted subtree violation', 48: 'excluded subtree violation', 62: 'hostname mismatch' };
PK.VERR = VERR;
const PURP = { sslserver: 'serverAuth', sslclient: 'clientAuth' };
const dnsMatch = (pat, h) => { pat = pat.toLowerCase(); h = String(h).toLowerCase(); if (pat === h) return true; if (pat.startsWith('*.')) { const rest = pat.slice(2); const i = h.indexOf('.'); return i > 0 && h.slice(i + 1) === rest; } return false; };
PK.dnsMatch = dnsMatch;
const inSub = (name, base) => { name = name.toLowerCase(); base = base.toLowerCase().replace(/^\./, ''); return name === base || name.endsWith('.' + base); };
// o : { anchors:[ids], untrusted:[ids], t, purpose, host, cnFallback, crl:'none'|'leaf'|'all', crls:[ids], fetchCrl(url)→crlId|null, fetchCert(url)→certId|null }
PK.verify = (L, leafId, o = {}) => {
  const t = o.t != null ? o.t : L.now; const errs = []; const add = (code, depth) => errs.push({ code, depth, cert: chain[depth], msg: VERR[code] });
  const anchors = (o.anchors || []).filter(id => L.certs[id]); const untrusted = (o.untrusted || []).filter(id => L.certs[id]);
  const chain = [leafId]; let trusted = false; const seen = new Set([leafId]); const fromAnchor = new Set();
  const issuerOf = cur => {
    const ok = id => { const c = L.certs[id]; return c && PK.dnKey(c.subj) === PK.dnKey(cur.iss) && (!cur.ext.aki || !c.ext.ski || c.ext.ski === cur.ext.aki); };
    let f = anchors.find(id => ok(id) && !seen.has(id)); if (f) return { id: f, anchor: true };
    f = untrusted.find(id => ok(id) && !seen.has(id)); if (f) return { id: f };
    if (o.fetchCert && cur.ext.aia) for (const u of cur.ext.aia.ca) { const x = o.fetchCert(u); if (x && ok(x) && !seen.has(x)) return { id: x, fetched: true }; }
    return null;
  };
  for (let guard = 0; guard < 8; guard++) {
    const cur = L.certs[chain[chain.length - 1]];
    if (PK.isSelf(cur)) { if (anchors.includes(cur.id)) trusted = true; else if (anchors.some(a => L.certs[a] && PK.dnKey(L.certs[a].subj) === PK.dnKey(cur.subj) && L.certs[a].key === cur.key)) trusted = true; else add(chain.length === 1 ? 18 : 19, chain.length - 1); break; }
    if (anchors.includes(cur.id) && o.partial) { trusted = true; break; }
    const nx = issuerOf(cur);
    if (!nx) { add(fromAnchor.has(cur.id) ? 2 : 20, chain.length - 1); if (chain.length === 1) add(21, 0); break; }
    chain.push(nx.id); seen.add(nx.id); if (nx.anchor) fromAnchor.add(nx.id);
    if (nx.anchor && !PK.isSelf(L.certs[nx.id]) && o.partial) { trusted = true; break; }
  }
  // extensions : CA, usages, longueur de chemin, objet du certificat
  const want = PURP[o.purpose];
  for (let i = 0; i < chain.length; i++) {
    const c = L.certs[chain[i]];
    if (i > 0) {
      if (!PK.isCA(c) || (c.ext.ku && !c.ext.ku.v.includes('keyCertSign'))) add(24, i);
      if (c.ext.bc && c.ext.bc.pl != null && i - 1 > c.ext.bc.pl) add(25, i);
    }
    if (want && c.ext.eku && !c.ext.eku.includes(want) && !c.ext.eku.includes('anyExtendedKeyUsage')) add(26, i);
    if (want === 'serverAuth' && i === 0 && c.ext.ku && !c.ext.ku.v.some(x => x === 'digitalSignature' || x === 'keyEncipherment' || x === 'keyAgreement')) add(26, 0);
  }
  // contraintes de nom
  const leaf = L.certs[leafId]; const names = PK.sanDNS(leaf);
  for (let i = 1; i < chain.length; i++) { const nc = L.certs[chain[i]].ext.nc; if (!nc) continue; for (const n of names) { if (nc.permit.length && !nc.permit.some(b => inSub(n, b))) { add(47, 0); break; } if (nc.exclude.some(b => inSub(n, b))) { add(48, 0); break; } } }
  // nom d'hôte
  if (o.host) { const dn = PK.sanDNS(leaf); const okH = dn.length ? dn.some(p => dnsMatch(p, o.host)) : (o.cnFallback && dnsMatch(PK.cn(leaf.subj), o.host)); if (!okH) add(62, 0); }
  // révocation
  if (o.crl && o.crl !== 'none' && trusted) {
    const lim = o.crl === 'leaf' ? 1 : chain.length - 1;
    for (let i = 0; i < Math.min(lim, chain.length - 1); i++) {
      const c = L.certs[chain[i]], is = L.certs[chain[i + 1]];
      let crl = (o.crls || []).map(id => L.crls[id]).find(r => r && PK.dnKey(r.iss) === PK.dnKey(is.subj));
      if (!crl && o.fetchCrl) for (const u of (c.ext.cdp || [])) { const x = o.fetchCrl(u, is.id); if (x && L.crls[x]) { crl = L.crls[x]; break; } }
      if (!crl) { add(3, i); continue; }
      if (crl.by !== is.key) { add(8, i); continue; }
      if (crl.tu > t) add(11, i); else if (crl.nu < t) add(12, i);
      if (crl.rev.some(r => r.serial === c.serial && r.t <= t)) add(23, i);
    }
  }
  // signatures et dates, du haut vers le bas
  for (let i = chain.length - 1; i >= 0; i--) {
    const c = L.certs[chain[i]]; const up = i === chain.length - 1 ? (PK.isSelf(c) ? c : null) : L.certs[chain[i + 1]];
    if (up && c.sig.by !== up.key) add(7, i);
    if (c.nb > t) add(9, i); else if (c.na < t) add(10, i);
  }
  return { ok: errs.length === 0 && trusted, trusted, chain, errs, err: errs[0] || null };
};
PK.vmsg = code => VERR[code] || 'unknown error';

// ===================================================================== monde : référentiels d'Aurora
PK.DOMAIN = 'aurora-sport.fr'; PK.AD = 'aurora.local'; PK.ME = 'quentin';
PK.USERS = { 'quentin.lemaire': 'Quentin Lemaire (admin réseau)', 'thomas.girard': 'Thomas Girard (commercial)', 'karim.haddad': 'Karim Haddad (DSI)', 'nadia.ziani': 'Nadia Ziani (service client)', 'marion.lefevre': 'Marion Lefèvre (admin systèmes)' };
PK.HOSTS = {
  'adm-ql01': { ip: '10.10.2.15', os: 'Ubuntu 26.04 LTS', desc: 'Poste d\'administration Linux de Quentin' },
  'srv-web01': { ip: '10.20.0.60', os: 'Ubuntu 26.04 LTS', desc: 'Serveur web interne (intranet, pki.aurora-sport.fr)' },
  'web-billetterie': { ip: '172.16.10.10', os: 'Debian 13', desc: 'Site de billetterie publié en DMZ' },
};
PK.SITES = {
  'billetterie.aurora-sport.fr': { host: 'web-billetterie', ip: '203.0.113.3', tls: true }, 'www.billetterie.aurora-sport.fr': { host: 'web-billetterie', ip: '203.0.113.3', tls: true },
  'intranet.aurora-sport.fr': { host: 'srv-web01', ip: '10.20.0.60', tls: true }, 'pki.aurora-sport.fr': { host: 'srv-web01', ip: '10.20.0.60', http: '/var/www/pki' },
  'vpn.aurora-sport.fr': { fw: true, ip: '203.0.113.2', tls: true }, 'crt.sectigo.com': { pub: 'crt' }, 'crl.sectigo.com': { pub: 'crl' }, 'ocsp.sectigo.com': { pub: 'ocsp' },
  'primary-cdn.pki.azure.net': { pub: 'cloudpki' },
};
PK.R36_AIA = 'http://crt.sectigo.com/SectigoPublicServerAuthenticationCAOVR36.crt';
PK.R36_CRL = 'http://crl.sectigo.com/SectigoPublicServerAuthenticationCAOVR36.crl';
PK.PKI_BASE = 'http://pki.aurora-sport.fr';

const DN = (...p) => p.map(x => x.split('=')).map(([k, ...v]) => [k, v.join('=')]);
PK.DN = DN;
const U = Date.UTC;
// ---------------------------------------------------------------- nginx : sites décrits par leur fichier de configuration
const NGX = (name, cert, key, extra = '') => `server {\n    listen 443 ssl;\n    http2 on;\n    server_name ${name};\n\n    ssl_certificate     ${cert};\n    ssl_certificate_key ${key};\n    ssl_protocols       TLSv1.2 TLSv1.3;\n${extra}    root /var/www/${name.split('.')[0]};\n}\n`;
PK.NGX = NGX;

PK.base = () => {
  const L = { seq: 0, ver: 1, now: T0, t0: T0, keys: {}, certs: {}, csrs: {}, crls: {}, cadb: {}, ev: [], ui: {}, seen: {}, clip: '' };
  const tx = (k, txt) => k;
  // --- public : Sectigo (racine dans tous les magasins, intermédiaire OV R36)
  const kR46 = PK.newKey(L, 'RSA', { bits: 4096, where: 'Sectigo' }), kR36 = PK.newKey(L, 'RSA', { bits: 3072, where: 'Sectigo' });
  const cR46 = PK.mkCert(L, { subj: DN('C=GB', 'O=Sectigo Limited', 'CN=Sectigo Public Server Authentication Root R46'), key: kR46, nb: U(2021, 2, 22), na: U(2046, 2, 21, 23, 59, 59), md: 'sha384', ext: { bc: { ca: true, crit: true }, ku: { v: ['digitalSignature', 'keyCertSign', 'cRLSign'], crit: true } }, origin: 'public', akiMode: 'none' });
  delete L.certs[cR46].ext.aki;
  const cR36 = PK.mkCert(L, { subj: DN('C=GB', 'O=Sectigo Limited', 'CN=Sectigo Public Server Authentication CA OV R36'), key: kR36, signer: cR46, nb: U(2021, 2, 22), na: U(2036, 2, 21, 23, 59, 59), md: 'sha384', ext: { bc: { ca: true, pl: 0, crit: true }, ku: { v: ['digitalSignature', 'keyCertSign', 'cRLSign'], crit: true }, eku: ['serverAuth', 'clientAuth'], pol: ['2.5.29.32.0', '2.23.140.1.2.2'], cdp: ['http://crl.sectigo.com/SectigoPublicServerAuthenticationRootR46.crl'], aia: { ca: ['http://crt.sectigo.com/SectigoPublicServerAuthenticationRootR46.p7c'], ocsp: ['http://ocsp.sectigo.com'] } }, origin: 'public' });
  const kBil = PK.newKey(L, 'RSA', { bits: 2048, where: 'web-billetterie' });
  const cBil = PK.mkCert(L, { subj: DN('C=FR', 'ST=Île-de-France', 'O=Aurora', 'CN=billetterie.aurora-sport.fr'), key: kBil, signer: cR36, nb: U(2026, 8, 14), na: U(2027, 3, 1, 23, 59, 59), ext: { bc: { ca: false, crit: true }, ku: { v: ['digitalSignature', 'keyEncipherment'], crit: true }, eku: ['serverAuth'], pol: ['2.23.140.1.2.2'], cdp: [PK.R36_CRL], aia: { ca: [PK.R36_AIA], ocsp: ['http://ocsp.sectigo.com'] }, san: ['DNS:billetterie.aurora-sport.fr', 'DNS:www.billetterie.aurora-sport.fr'], sct: true }, origin: 'public' });
  L.pub = { r46: cR46, r36: cR36, crlR36: PK.mkCrl(L, cR36, { tu: T0 - 2 * D, nu: T0 + 5 * D, num: 3112 }) };
  // --- fw01 : autorité racine actuelle générée sur le pare-feu (PAN-OS)
  const kFw = PK.newKey(L, 'RSA', { bits: 4096, where: 'fw01' });
  const cFw = PK.mkCert(L, { subj: DN('C=FR', 'O=Aurora', 'CN=Aurora Root CA'), key: kFw, nb: U(2025, 2, 14, 8, 12), na: U(2035, 2, 14, 8, 12), ext: { bc: { ca: true, crit: true }, ku: { v: ['keyCertSign', 'cRLSign'], crit: true } }, origin: 'fw' });
  const kGp = PK.newKey(L, 'RSA', { bits: 2048, where: 'fw01' });
  const cGp = PK.mkCert(L, { subj: DN('C=FR', 'O=Aurora', 'CN=vpn.aurora-sport.fr'), key: kGp, signer: cFw, nb: U(2025, 5, 2, 4, 0), na: U(2027, 5, 2, 4, 0), ext: { ku: { v: ['digitalSignature', 'keyEncipherment'] }, eku: ['serverAuth', 'clientAuth'], san: ['DNS:vpn.aurora-sport.fr'] }, origin: 'fw' });
  const kNps = PK.newKey(L, 'RSA', { bits: 2048, where: 'srv-nps01' });
  const cNps = PK.mkCert(L, { subj: DN('C=FR', 'O=Aurora', 'CN=nps.aurora.local'), key: kNps, signer: cFw, nb: U(2025, 0, 20, 10, 5), na: U(2027, 0, 20, 10, 5), ext: { ku: { v: ['digitalSignature', 'keyEncipherment'] }, eku: ['serverAuth'], san: ['DNS:nps.aurora.local', 'DNS:srv-nps01.aurora.local'] }, origin: 'fw' });
  const kIn = PK.newKey(L, 'RSA', { bits: 2048, where: 'srv-web01' });
  const cIn = PK.mkCert(L, { subj: DN('C=FR', 'O=Aurora', 'CN=intranet.aurora-sport.fr'), key: kIn, signer: cFw, nb: U(2025, 8, 1, 13, 0), na: U(2027, 8, 1, 13, 0), ext: { ku: { v: ['digitalSignature', 'keyEncipherment'] }, eku: ['serverAuth'] }, origin: 'fw' });
  L.ids = { fwRoot: cFw, gp: cGp, nps: cNps, intra: cIn, bil: cBil, kBil, kIn, kNps, kGp, kFw };
  // --- hôtes Linux (système de fichiers : texte = PEM, objet = binaire)
  const pem = (t, id) => PK.pemOf(L, t, id);
  L.hosts = {
    'adm-ql01': { fs: {}, dirs: {}, trust: [] },
    'srv-web01': { fs: {}, dirs: {}, nginx: null },
    'web-billetterie': { fs: {}, dirs: {}, nginx: null },
  };
  const W = (h, p, c) => PK.fsWrite(L, h, p, c);
  W('adm-ql01', '/home/quentin/inventaire/LISEZMOI.txt', 'Inventaire des certificats d\'Aurora (préparé pour la réunion PKI avec Karim).\n\n  gp-portal.pem    certificat du portail GlobalProtect (exporté de fw01)\n  radius-wifi.pem  certificat du serveur NPS (Wi-Fi Aurora-Corp, PEAP)\n  intranet.pem     certificat du site intranet\n\nÀ faire : exporter la racine « Aurora-Root-CA » depuis fw01 (Device > Certificate Management),\npuis vérifier les dates, les chaînes et les empreintes.\n');
  W('adm-ql01', '/home/quentin/inventaire/gp-portal.pem', pem('cert', cGp));
  W('adm-ql01', '/home/quentin/inventaire/radius-wifi.pem', pem('cert', cNps));
  W('adm-ql01', '/home/quentin/inventaire/intranet.pem', pem('cert', cIn));
  PK.mkdir(L, 'adm-ql01', '/home/quentin/Téléchargements'); PK.mkdir(L, 'adm-ql01', '/home/quentin/csr'); PK.mkdir(L, 'adm-ql01', '/mnt/it'); PK.mkdir(L, 'adm-ql01', '/media/quentin/PKI-ROOT');
  PK.mkdir(L, 'adm-ql01', '/usr/local/share/ca-certificates');
  PK.pkiSkeleton(L);
  // srv-web01 : intranet (CN seul, pas de SAN) + pki.aurora-sport.fr en HTTP
  W('srv-web01', '/etc/nginx/ssl/intranet.crt', pem('cert', cIn)); W('srv-web01', '/etc/nginx/ssl/intranet.key', pem('key', kIn));
  W('srv-web01', '/etc/nginx/sites-enabled/intranet', NGX('intranet.aurora-sport.fr', '/etc/nginx/ssl/intranet.crt', '/etc/nginx/ssl/intranet.key'));
  W('srv-web01', '/etc/nginx/sites-enabled/pki', 'server {\n    listen 80;\n    server_name pki.aurora-sport.fr;\n    root /var/www/pki;\n    # CRL et certificats d\'autorité : publiés en HTTP (jamais en HTTPS)\n    location ~ \\.(crl|crt|cer)$ { add_header Cache-Control "max-age=3600"; }\n}\n');
  PK.mkdir(L, 'srv-web01', '/var/www/pki/crl'); PK.mkdir(L, 'srv-web01', '/var/www/pki/aia'); PK.mkdir(L, 'srv-web01', '/home/quentin');
  // web-billetterie : seulement le certificat feuille (piège de la chaîne incomplète)
  W('web-billetterie', '/etc/nginx/ssl/billetterie.crt', pem('cert', cBil)); W('web-billetterie', '/etc/nginx/ssl/billetterie.key', pem('key', kBil));
  W('web-billetterie', '/etc/nginx/sites-enabled/billetterie', NGX('billetterie.aurora-sport.fr www.billetterie.aurora-sport.fr', '/etc/nginx/ssl/billetterie.crt', '/etc/nginx/ssl/billetterie.key'));
  PK.mkdir(L, 'web-billetterie', '/home/quentin');
  PK.nginxReload(L, 'srv-web01'); PK.nginxReload(L, 'web-billetterie');
  // --- pare-feu fw01 (configuration candidate / active)
  const fwc = { certs: [
    { name: 'Aurora-Root-CA', cert: cFw, key: kFw, ca: true, trustedRoot: true, blockExport: false, usage: '' },
    { name: 'GP-Portal-Cert', cert: cGp, key: kGp, ca: false, trustedRoot: false, blockExport: false, usage: '' },
    { name: 'Radius-WiFi', cert: cNps, key: null, ca: false, trustedRoot: false, blockExport: false, usage: '' },
  ], ssl: [{ name: 'GP-Portal-Profile', cert: 'GP-Portal-Cert', min: 'tls1-2', max: 'max' }, { name: 'Mgmt-Web-Profile', cert: 'GP-Portal-Cert', min: 'tls1-2', max: 'max' }],
  certProfiles: [{ name: 'GP-Cert-Profile', userField: 'subject-alt-upn', domain: 'aurora', cas: ['Aurora-Root-CA'], useCrl: false, useOcsp: false, blockUnknown: false, blockTimeout: false, blockExpired: true }],
  gp: { portalSsl: 'GP-Portal-Profile', gwSsl: 'GP-Portal-Profile', clientCertProfile: '' }, revoked: [] };
  L.fw = { cand: fwc, run: clone(fwc), dirty: false, jobs: 1214 };
  // --- annuaire AD, NPS, postes
  L.ad = { users: Object.keys(PK.USERS), computers: ['PC-QL-0042', 'PC-TG-0219', 'PC-KH-0007', 'PC-NZ-0107', 'SRV-NPS01'] };
  L.nps = { my: [{ c: cNps, k: kNps }], root: [cFw, cR46], ca: [], policy: { name: 'Wi-Fi Aurora-Corp (802.1X)', eap: 'peap', cert: cNps }, cache: {}, log: [], recv: [] };
  const dev = (name, user, join, o = {}) => Object.assign({ name, user, join, ad: join !== 'entra', intune: true, os: 'Windows 11 Entreprise 25H2', root: [cFw, cR46], ca: [], my: [], umy: [], wifi: { ssid: 'Aurora-Corp', eap: 'peap', serverNames: 'nps.aurora.local', roots: [cFw], auth: 'user', source: 'GPO « Wi-Fi Aurora-Corp »' }, stolen: false, profiles: {} }, o);
  L.devices = {
    'PC-QL-0042': dev('PC-QL-0042', 'quentin.lemaire', 'hybrid', { model: 'Latitude 7450' }),
    'PC-TG-0219': dev('PC-TG-0219', 'thomas.girard', 'hybrid', { model: 'Latitude 5450' }),
    'PC-KH-0007': dev('PC-KH-0007', 'karim.haddad', 'hybrid', { model: 'Latitude 9450' }),
    'PC-PILOTE-07': dev('PC-PILOTE-07', 'nadia.ziani', 'entra', { model: 'Surface Laptop 7', root: [cR46], wifi: null }),
  };
  // --- Intune / Cloud PKI
  L.intune = { cas: [], profiles: [], groups: [{ id: 'g1', name: 'GRP-PC-Pilote-CloudPKI', members: ['PC-QL-0042', 'PC-PILOTE-07'] }, { id: 'g2', name: 'GRP-PC-Commerciaux', members: ['PC-TG-0219'] }, { id: 'g3', name: 'GRP-PC-Direction', members: ['PC-KH-0007'] }], tenant: 'aurorasport.onmicrosoft.com', tid: 'a7d3c2e1-5b4f-4e8a-9c21-3f6d0b8e7a51' };
  L.note = null;
  return L;
};

// ===================================================================== système de fichiers des hôtes Linux
const norm = p => { const out = []; for (const s of String(p).split('/')) { if (!s || s === '.') continue; if (s === '..') out.pop(); else out.push(s); } return '/' + out.join('/'); };
PK.norm = norm;
PK.dirOf = p => norm(p).replace(/\/[^/]*$/, '') || '/';
PK.mkdir = (L, h, p) => { const H2 = L.hosts[h]; let cur = ''; for (const s of norm(p).split('/').filter(Boolean)) { cur += '/' + s; H2.dirs[cur] = 1; } };
PK.fsWrite = (L, h, p, content) => { p = norm(p); PK.mkdir(L, h, PK.dirOf(p)); L.hosts[h].fs[p] = content; };
PK.fsRead = (L, h, p) => { const f = L.hosts[h].fs[norm(p)]; return f === undefined ? null : f; };
PK.isDir = (L, h, p) => { p = norm(p); if (p === '/') return true; return !!L.hosts[h].dirs[p]; };
PK.ls = (L, h, p) => { p = norm(p); const pre = p === '/' ? '/' : p + '/'; const H2 = L.hosts[h]; const names = new Map(); for (const f of Object.keys(H2.fs)) if (f.startsWith(pre)) { const r = f.slice(pre.length); const n = r.split('/')[0]; names.set(n, r.includes('/') ? 'd' : 'f'); } for (const d of Object.keys(H2.dirs)) if (d.startsWith(pre)) { const n = d.slice(pre.length).split('/')[0]; if (n && !names.has(n)) names.set(n, 'd'); } return [...names.entries()].sort((a, b) => a[0].localeCompare(b[0])); };
PK.fsDel = (L, h, p) => { delete L.hosts[h].fs[norm(p)]; };
// tous les objets d'un fichier
PK.objs = (L, h, p) => PK.parse(L, PK.fsRead(L, h, p));
// fichiers d'un hôte qui contiennent un objet (pour les sélecteurs des consoles)
PK.filesWith = (L, h, pred, under = '/home/quentin') => Object.keys(L.hosts[h].fs).filter(p => p.startsWith(under + '/') || p === under).filter(p => PK.objs(L, h, p).some(pred)).sort();

// ===================================================================== arborescence de la future PKI (préparée par Quentin)
const ROOTCNF = `# Aurora Root CA G2 — autorité racine HORS LIGNE
# Usage : openssl req / openssl ca -config ~/pki/root-ca.cnf …

[ ca ]
default_ca        = CA_default

[ CA_default ]
dir               = /home/quentin/pki/root
certs             = $dir/certs
crl_dir           = $dir/crl
new_certs_dir     = $dir/newcerts
database          = $dir/index.txt
serial            = $dir/serial
crlnumber         = $dir/crlnumber
private_key       = $dir/private/root.key
certificate       = $dir/certs/root.pem
default_md        = sha384
default_days      = 3650
default_crl_days  = 180
preserve          = no
policy            = policy_strict
copy_extensions   = none

[ policy_strict ]
countryName             = match
organizationName        = match
commonName              = supplied

[ req ]
default_bits        = 4096
default_md          = sha384
prompt              = no
distinguished_name  = req_dn

[ req_dn ]
C  = FR
O  = Aurora
CN = Aurora Root CA G2

[ v3_root_ca ]
subjectKeyIdentifier   = hash
basicConstraints       = critical, CA:true
keyUsage               = critical, keyCertSign, cRLSign

[ v3_issuing_ca ]
subjectKeyIdentifier   = hash
authorityKeyIdentifier = keyid:always
basicConstraints       = critical, CA:true   # TODO : limiter la longueur de chemin (pathlen)
keyUsage               = critical, keyCertSign, cRLSign
crlDistributionPoints  = URI:http://pki.aurora-sport.fr/crl/aurora-root-ca-g2.crl
authorityInfoAccess    = caIssuers;URI:http://pki.aurora-sport.fr/aia/aurora-root-ca-g2.crt

[ crl_ext ]
authorityKeyIdentifier = keyid:always
`;
const ISSCNF = `# Aurora Issuing CA 01 — autorité émettrice (en ligne)
# Usage : openssl ca -config ~/pki/issuing-ca.cnf -extensions server_cert|client_cert …

[ ca ]
default_ca        = CA_default

[ CA_default ]
dir               = /home/quentin/pki/issuing
certs             = $dir/certs
crl_dir           = $dir/crl
new_certs_dir     = $dir/newcerts
database          = $dir/index.txt
serial            = $dir/serial
crlnumber         = $dir/crlnumber
private_key       = $dir/private/issuing.key
certificate       = $dir/certs/issuing.pem
default_md        = sha256
default_days      = 365
default_crl_days  = 7
preserve          = no
policy            = policy_loose
copy_extensions   = copy

[ policy_loose ]
countryName             = optional
organizationName        = optional
commonName              = supplied

[ req ]
default_bits        = 3072
default_md          = sha256
prompt              = no
distinguished_name  = req_dn

[ req_dn ]
C  = FR
O  = Aurora
CN = Aurora Issuing CA 01

[ server_cert ]
basicConstraints       = critical, CA:false
keyUsage               = critical, digitalSignature, keyEncipherment
extendedKeyUsage       = serverAuth
subjectKeyIdentifier   = hash
authorityKeyIdentifier = keyid:always
crlDistributionPoints  = URI:http://pki.aurora-sport.fr/crl/aurora-issuing-ca-01.crl
authorityInfoAccess    = caIssuers;URI:http://pki.aurora-sport.fr/aia/aurora-issuing-ca-01.crt

[ client_cert ]
basicConstraints       = critical, CA:false
keyUsage               = critical, digitalSignature
extendedKeyUsage       = clientAuth
subjectKeyIdentifier   = hash
authorityKeyIdentifier = keyid:always
crlDistributionPoints  = URI:http://pki.aurora-sport.fr/crl/aurora-issuing-ca-01.crl
authorityInfoAccess    = caIssuers;URI:http://pki.aurora-sport.fr/aia/aurora-issuing-ca-01.crt

[ crl_ext ]
authorityKeyIdentifier = keyid:always
`;
PK.ROOTCNF = ROOTCNF; PK.ISSCNF = ISSCNF;
PK.pkiSkeleton = L => {
  const W = (p, c) => PK.fsWrite(L, 'adm-ql01', p, c);
  W('/home/quentin/pki/root-ca.cnf', ROOTCNF); W('/home/quentin/pki/issuing-ca.cnf', ISSCNF);
  W('/home/quentin/pki/LISEZMOI.txt', 'Future PKI d\'Aurora à deux niveaux (validée avec Karim) :\n\n  root/      Aurora Root CA G2      racine HORS LIGNE (clé chiffrée, puis rangée sur la clé USB PKI-ROOT)\n  issuing/   Aurora Issuing CA 01   autorité émettrice (signe les certificats serveurs et clients)\n\nPublication : http://pki.aurora-sport.fr/crl/  (CRL)   et   http://pki.aurora-sport.fr/aia/  (certificats des autorités)\nsur srv-web01, dossier /var/www/pki/ .\n\nLes bases des autorités (index.txt, serial, crlnumber) sont prêtes.\n');
  for (const ca of ['root', 'issuing']) { for (const d of ['certs', 'crl', 'newcerts', 'private', 'csr']) PK.mkdir(L, 'adm-ql01', `/home/quentin/pki/${ca}/${d}`); L.cadb[`/home/quentin/pki/${ca}`] = { rows: [], serial: ca === 'root' ? 0x1000 : 0x2000, crlnum: ca === 'root' ? 0x1000 : 0x2000 }; W(`/home/quentin/pki/${ca}/index.txt`, { db: 'index', dir: `/home/quentin/pki/${ca}` }); W(`/home/quentin/pki/${ca}/serial`, { db: 'serial', dir: `/home/quentin/pki/${ca}` }); W(`/home/quentin/pki/${ca}/crlnumber`, { db: 'crlnumber', dir: `/home/quentin/pki/${ca}` }); }
};
PK.dbText = (L, f) => { const db = L.cadb[f.dir]; if (!db) return ''; if (f.db === 'serial') return db.serial.toString(16).toUpperCase() + '\n'; if (f.db === 'crlnumber') return db.crlnum.toString(16).toUpperCase() + '\n'; return db.rows.map(r => `${r.st}\t${utcT(r.exp)}\t${r.rev ? utcT(r.rev) + (r.reason ? ',' + r.reason : '') : ''}\t${r.serial}\tunknown\t${r.subj}`).join('\n') + (db.rows.length ? '\n' : ''); };

// ===================================================================== nginx (chargement de la configuration)
PK.nginxParse = (L, h) => {
  const H2 = L.hosts[h]; const sites = [];
  for (const p of Object.keys(H2.fs).filter(p => p.startsWith('/etc/nginx/sites-enabled/'))) {
    const txt = H2.fs[p]; if (typeof txt !== 'string') continue;
    const name = (/server_name\s+([^;]+);/.exec(txt) || [])[1]; const cert = (/ssl_certificate\s+([^;]+);/.exec(txt) || [])[1]; const key = (/ssl_certificate_key\s+([^;]+);/.exec(txt) || [])[1];
    if (!name) continue; sites.push({ file: p, names: name.trim().split(/\s+/), cert: cert && cert.trim(), key: key && key.trim(), tls: /listen\s+443/.test(txt) });
  }
  return sites;
};
// vérifie la configuration : { ok, errs:[…], sites:[{names, chain:[certIds], key}] }
PK.nginxTest = (L, h) => {
  const sites = PK.nginxParse(L, h); const errs = []; const out = [];
  for (const s of sites) {
    if (!s.tls) { out.push({ names: s.names, http: true }); continue; }
    const cf = PK.fsRead(L, h, s.cert || '');
    if (cf == null) { errs.push(`nginx: [emerg] cannot load certificate "${s.cert}": BIO_new_file() failed (SSL: error:80000002:system library::No such file or directory:calling fopen(${s.cert}, r) error:10000080:BIO routines::no such file)`); continue; }
    const objs = PK.parse(L, cf); const certs = objs.filter(o => o.t === 'cert' && !o.der);
    if (!certs.length || objs.some(o => o.t === 'bad') || objs[0].t !== 'cert' || objs[0].der) { errs.push(`nginx: [emerg] cannot load certificate "${s.cert}": PEM_read_bio_X509_AUX() failed (SSL: error:0480006C:PEM routines::no start line:Expecting: TRUSTED CERTIFICATE)`); continue; }
    const kf = PK.fsRead(L, h, s.key || ''); const ko = PK.parse(L, kf).find(o => o.t === 'key');
    if (!ko) { errs.push(`nginx: [emerg] cannot load certificate key "${s.key}": PEM_read_bio_PrivateKey() failed (SSL: error:1E08010C:DECODER routines::unsupported)`); continue; }
    if (ko.enc != null) { errs.push(`nginx: [emerg] cannot load certificate key "${s.key}": PEM_read_bio_PrivateKey() failed (SSL: error:1C800064:Provider routines::bad decrypt) — la clé est chiffrée par une phrase de passe`); continue; }
    if (L.certs[certs[0].id].key !== ko.id) { errs.push(`nginx: [emerg] SSL_CTX_use_PrivateKey("${s.key}") failed (SSL: error:05800074:x509 certificate routines::key values mismatch)`); continue; }
    out.push({ names: s.names, chain: certs.map(o => o.id), key: ko.id });
  }
  return { ok: !errs.length, errs, sites: out };
};
PK.nginxReload = (L, h) => { const r = PK.nginxTest(L, h); if (r.ok) L.hosts[h].nginx = { sites: r.sites, t: L.now }; return r; };

// ===================================================================== Web : URL → objet publié (CRL, certificats d'autorité)
PK.fetch = (L, url) => {
  const m = /^(https?):\/\/([^/:]+)(?::\d+)?(\/[^?#]*)?/.exec(String(url)); if (!m) return { err: 'bad' };
  const host = m[2].toLowerCase(), path = m[3] || '/'; const s = PK.SITES[host];
  if (!s) return { err: 'dns' };
  if (s.pub === 'crt') { if (url === PK.R36_AIA || /OVR36\.crt$/.test(path)) return { obj: { der: 'cert', id: L.pub.r36 }, type: 'application/pkix-cert', size: 1550 }; return { err: 404 }; }
  if (s.pub === 'crl') { if (/OVR36\.crl$/.test(path)) return { obj: { der: 'crl', id: L.pub.crlR36 }, type: 'application/pkix-crl', size: 32184 }; return { err: 404 }; }
  if (s.pub === 'cloudpki') { for (const ca of L.intune.cas) { if (ca.crlUrl && ca.crlUrl.endsWith(path)) return { obj: { der: 'crl', id: ca.crl }, type: 'application/pkix-crl', size: 700 }; if (ca.aiaUrl && ca.aiaUrl.endsWith(path) && ca.cert) return { obj: { der: 'cert', id: ca.cert }, type: 'application/pkix-cert', size: 1400 }; } return { err: 404 }; }
  if (s.http && m[1] === 'http') { const f = PK.fsRead(L, s.host, s.http + path); if (f == null) return { err: 404 }; return { obj: f, type: /\.crl$/.test(path) ? 'application/pkix-crl' : 'application/x-x509-ca-cert', size: typeof f === 'string' ? f.length : 1200 }; }
  return { err: 'conn' };
};
// URL → id de CRL / de certificat (pour les vérificateurs qui suivent CDP et AIA)
PK.fetchCrl = (L, url) => { const r = PK.fetch(L, url); if (!r.obj) return null; const o = PK.parse(L, r.obj).find(x => x.t === 'crl'); return o ? o.id : null; };
PK.fetchCert = (L, url) => { const r = PK.fetch(L, url); if (!r.obj) return null; const o = PK.parse(L, r.obj).find(x => x.t === 'cert'); return o ? o.id : null; };

// ===================================================================== TLS : ce que présente un serveur
PK.served = (L, host) => {
  const s = PK.SITES[host]; if (!s || !s.tls) return null;
  if (s.fw) { const fw = L.fw.run; const prof = fw.ssl.find(p => p.name === fw.gp.portalSsl); const e = prof && fw.certs.find(c => c.name === prof.cert); if (!e || !e.key) return { err: 'handshake' }; const chain = [e.cert]; let cur = L.certs[e.cert]; for (let i = 0; i < 4 && !PK.isSelf(cur); i++) { const up = fw.certs.find(x => x.ca && L.certs[x.cert] && PK.dnKey(L.certs[x.cert].subj) === PK.dnKey(cur.iss) && !PK.isSelf(L.certs[x.cert])); if (!up) break; chain.push(up.cert); cur = L.certs[up.cert]; } return { chain, group: 'X25519', server: 'fw01 (PAN-OS)' }; }
  const ng = L.hosts[s.host].nginx; if (!ng) return { err: 'refused' };
  const site = ng.sites.find(x => x.names.includes(host)) || ng.sites.find(x => !x.http); if (!site || !site.chain) return { err: 'refused' };
  return { chain: site.chain, group: 'X25519MLKEM768', server: 'nginx/1.28' };
};

// ===================================================================== autorités (base OpenSSL « ca »)
PK.dbFor = (L, dir) => L.cadb[norm(dir)] || null;
PK.dbAdd = (L, dir, certId) => { const db = L.cadb[norm(dir)]; const c = L.certs[certId]; db.rows.push({ st: 'V', exp: c.na, rev: null, reason: '', serial: c.serial.toUpperCase(), subj: PK.dnSlash(c.subj), cert: certId }); };
PK.dbRevoke = (L, dir, serial, reason) => { const db = L.cadb[norm(dir)]; const r = db && db.rows.find(x => x.serial === serial.toUpperCase()); if (!r) return 'unknown'; if (r.st === 'R') return 'already'; r.st = 'R'; r.rev = L.now; r.reason = reason || ''; L.ver++; return 'ok'; };

// ===================================================================== journal d'événements (objectifs)
PK.ev = (L, k, o = {}) => { L.ev.push(Object.assign({ k, t: L.now }, o)); if (L.ev.length > 400) L.ev.splice(0, L.ev.length - 400); };
PK.hasEv = (L, k, pred) => L.ev.some(e => e.k === k && (!pred || pred(e)));

// ===================================================================== magasins Windows : qui fait confiance à quoi
PK.devAnchors = (L, d) => d.root.slice();
// NPS : certificat serveur présenté, chaîne envoyée
PK.npsChain = (L) => { const n = L.nps; const ids = [n.policy.cert]; let cur = L.certs[n.policy.cert]; for (let i = 0; cur && i < 4 && !PK.isSelf(cur); i++) { const up = n.ca.concat(n.root).find(id => L.certs[id] && PK.dnKey(L.certs[id].subj) === PK.dnKey(cur.iss) && !PK.isSelf(L.certs[id])); if (!up) break; ids.push(up); cur = L.certs[up]; } return ids; };
// CRL vue par NPS (cache CryptoAPI : une CRL téléchargée sert jusqu'à sa date de prochaine mise à jour)
PK.npsFetchCrl = (L, url) => { const c = L.nps.cache[url]; if (c && L.crls[c] && L.crls[c].nu > L.now) return c; const id = PK.fetchCrl(L, url); if (id) L.nps.cache[url] = id; else delete L.nps.cache[url]; return id; };

// ===================================================================== tests de connexion (Wi-Fi 802.1X, GlobalProtect)
const REASON = { 8: 'Le compte d\'utilisateur spécifié n\'existe pas.', 16: 'L\'authentification a échoué en raison d\'une incompatibilité des informations d\'identification de l\'utilisateur.', 22: 'Le client n\'a pas pu être authentifié car le type EAP (Extensible Authentication Protocol) ne peut pas être traité par le serveur.', 48: 'La demande de connexion ne correspond à aucune stratégie réseau configurée.', 265: 'La chaîne de certificats a été émise par une autorité qui n\'est pas approuvée.', 267: 'Le certificat fourni par l\'utilisateur ou l\'ordinateur n\'est pas configuré avec l\'objectif Authentification du client.', 268: 'Le certificat fourni par l\'utilisateur ou l\'ordinateur a expiré.', 289: 'Le certificat fourni par l\'utilisateur ou l\'ordinateur est révoqué et n\'est pas valide.', 291: 'Impossible de localiser et d\'accéder à la liste de révocation de certificats pour vérifier si le certificat a été révoqué.', 0: 'Accès accordé.' };
PK.REASON = REASON;
PK.npsLog = (L, o) => { const n = L.nps; const e = Object.assign({ id: n.log.length + 1, t: L.now, nas: 'WLC-01', nasIp: '10.99.0.5', crp: 'Connexions sans fil sécurisées', np: n.policy.name }, o); e.evid = o.code === 0 ? 6272 : 6273; e.reason = REASON[o.code] || ''; n.log.push(e); if (n.log.length > 60) n.log.shift(); return e; };
const errFr = { 18: 'certificat autosigné non approuvé', 19: 'racine non approuvée', 20: 'émetteur introuvable (chaîne incomplète)', 21: 'émetteur introuvable (chaîne incomplète)', 7: 'signature invalide', 9: 'pas encore valide', 10: 'expiré', 23: 'révoqué', 3: 'CRL introuvable', 12: 'CRL expirée', 24: 'autorité invalide (pas CA:TRUE)', 25: 'longueur de chemin dépassée', 26: 'usage étendu (EKU) inadapté', 62: 'nom du serveur absent du certificat', 47: 'nom hors des contraintes de nom' };
PK.errFr = errFr;
// Wi-Fi Aurora-Corp depuis un poste. Renvoie { ok, steps:[{k, ok, t}], client, nps, reason }
PK.testWifi = (L, devName, opt = {}) => {
  const d = L.devices[devName]; const t = opt.t || L.now; const steps = []; const S = (k, ok, txt) => steps.push({ k, ok, t: txt });
  const done = (ok, extra) => { const r = Object.assign({ ok, steps, dev: devName, at: t }, extra); PK.ev(L, 'wifi', { dev: devName, ok, eap: d.wifi && d.wifi.eap, code: r.code, client: r.client || '', cert: r.cert || '' }); return r; };
  if (!d.wifi) { S('profile', false, 'Aucun profil Wi-Fi « Aurora-Corp » sur ce poste.'); return done(false, { client: 'Aucun profil Wi-Fi d\'entreprise : le réseau Aurora-Corp n\'apparaît que comme « sécurisé », sans moyen de s\'y connecter.' }); }
  S('assoc', true, `Association au SSID ${d.wifi.ssid} (WPA3-Entreprise), EAPOL-Start`);
  S('id', true, `EAP-Response/Identity → WLC-01 → RADIUS Access-Request → SRV-NPS01`);
  const pol = L.nps.policy;
  if (pol.eap !== d.wifi.eap) { S('eap', false, `NPS propose ${pol.eap === 'tls' ? 'EAP-TLS' : 'PEAP'}, le poste exige ${d.wifi.eap === 'tls' ? 'EAP-TLS' : 'PEAP'} : NAK`); const e = PK.npsLog(L, { user: d.wifi.auth === 'machine' ? `host/${devName.toLowerCase()}.aurora.local` : `AURORA\\${d.user}`, code: 22, eapType: '-' }); return done(false, { code: 22, nps: e, client: 'Impossible de se connecter à ce réseau.' }); }
  const tl = pol.eap === 'tls' ? 'EAP-TLS' : 'PEAP (TLS puis MS-CHAP v2)';
  // 1) le poste valide le certificat de NPS
  const srv = L.certs[pol.cert]; const sent = PK.npsChain(L);
  S('srvcert', true, `${tl} : ServerHello + Certificate (${PK.cn(srv.subj)}, chaîne de ${sent.length})`);
  const roots = (d.wifi.roots || []).filter(r => d.root.includes(r));
  const v = PK.verify(L, pol.cert, { anchors: roots, untrusted: sent.concat(d.ca), t, purpose: 'sslserver', fetchCert: u => PK.fetchCert(L, u) });
  const names = String(d.wifi.serverNames || '').split(/[;,]/).map(s => s.trim()).filter(Boolean);
  const nameOk = !names.length || PK.sanDNS(srv).concat([PK.cn(srv.subj)]).some(n => names.some(p => n.toLowerCase() === p.toLowerCase() || (p.startsWith('*') && n.toLowerCase().endsWith(p.slice(1).toLowerCase()))));
  if (!v.ok || !nameOk) {
    const why = !v.ok ? (v.errs.find(e => e.code === 26) ? 'le certificat du serveur n\'a pas l\'usage « Authentification du serveur » (EKU serverAuth)' : v.errs.find(e => e.code === 10) ? 'le certificat du serveur a expiré' : !roots.length ? 'aucune autorité racine n\'est cochée dans le profil Wi-Fi (ou elle manque du magasin Racines du poste)' : `la chaîne du serveur ne remonte pas à une racine autorisée par le profil (${errFr[v.err.code] || v.err.msg})`) : `le nom « ${PK.sanDNS(srv)[0] || PK.cn(srv.subj)} » ne figure pas dans « Se connecter à ces serveurs » (${names.join('; ')})`;
    S('srvok', false, `Le poste rejette le serveur : ${why}.`);
    return done(false, { code: -1, client: `Impossible de se connecter à ce réseau. (Journal WLAN-AutoConfig, événement 12013 : ${why}.)`, srvFail: true });
  }
  S('srvok', true, `Certificat du serveur validé : chaîne jusqu'à « ${PK.cn(L.certs[v.chain[v.chain.length - 1]].subj)} », nom ${PK.sanDNS(srv)[0] || PK.cn(srv.subj)} accepté.`);
  if (pol.eap === 'peap') { S('inner', true, 'Tunnel TLS établi, MS-CHAP v2 : nom d\'utilisateur et mot de passe du domaine.'); const e = PK.npsLog(L, { user: `AURORA\\${d.user}`, code: 0, eapType: 'Microsoft: Secured password (EAP-MSCHAP v2)', vlan: 10 }); S('accept', true, 'RADIUS Access-Accept, VLAN 10. Échange de clés à quatre voies : connecté.'); return done(true, { code: 0, nps: e, client: 'Connecté, sécurisé (mot de passe)' }); }
  // 2) EAP-TLS : certificat client
  const store = d.wifi.auth === 'machine' ? d.my : d.umy;
  const cands = store.filter(x => L.certs[x.c] && PK.hasEku(L.certs[x.c], 'clientAuth') && x.k);
  if (!cands.length) { S('clicert', false, `Aucun certificat ${d.wifi.auth === 'machine' ? 'd\'ordinateur' : 'utilisateur'} avec l'usage « Authentification du client » dans le magasin Personnel.`); return done(false, { code: -2, client: 'Impossible de se connecter à ce réseau. Aucun certificat valide n\'a été trouvé pour vous connecter (EAP-TLS).' }); }
  const pick = cands.slice().sort((a, b) => L.certs[b.c].na - L.certs[a.c].na)[0]; const cc = L.certs[pick.c];
  S('clicert', true, `Certificate + CertificateVerify : « ${PK.cn(cc.subj)} » émis par « ${PK.cn(cc.iss)} »`);
  const ident = d.wifi.auth === 'machine' ? `host/${(PK.sanDNS(cc)[0] || PK.cn(cc.subj)).toLowerCase()}` : ((cc.ext.san || []).find(s => s.startsWith('UPN:')) || '').slice(4) || PK.cn(cc.subj);
  const cv = PK.verify(L, pick.c, { anchors: L.nps.root, untrusted: L.nps.ca.concat(d.ca), t, purpose: 'sslclient', crl: 'all', fetchCrl: u => PK.npsFetchCrl(L, u), fetchCert: u => PK.fetchCert(L, u) });
  let code = 0;
  if (!cv.trusted) code = 265;
  else if (cv.errs.some(e => e.code === 26)) code = 267;
  else if (cv.errs.some(e => e.code === 10)) code = 268;
  else if (cv.errs.some(e => e.code === 23)) code = 289;
  else if (cv.errs.some(e => e.code === 3 || e.code === 12)) code = 291;
  else if (!cv.ok) code = 265;
  if (!code) {
    // mappage du certificat vers un compte AD
    if (d.wifi.auth === 'machine') { const host = (PK.sanDNS(cc)[0] || '').split('.')[0].toUpperCase(); if (!host || !L.ad.computers.includes(host)) code = 8; }
    else { const upn = ((cc.ext.san || []).find(s => s.startsWith('UPN:')) || '').slice(4) || ((cc.ext.san || []).find(s => s.startsWith('email:')) || '').slice(6); const u = upn.split('@')[0]; if (!u || !L.ad.users.includes(u)) code = 8; }
  }
  const crlTxt = cv.chain.length > 1 ? `CRL consultée : ${(cc.ext.cdp || ['(aucun point de distribution)'])[0]}` : '';
  if (code) { S('npsok', false, `NPS refuse le certificat : ${REASON[code]}`); const e = PK.npsLog(L, { user: ident, code, eapType: 'Microsoft: Smart Card or other certificate', cert: pick.c, crl: crlTxt }); S('reject', false, 'RADIUS Access-Reject'); return done(false, { code, nps: e, cert: pick.c, client: 'Impossible de se connecter à ce réseau.' }); }
  S('npsok', true, `NPS valide la chaîne, l'usage clientAuth, la révocation (${crlTxt || 'CRL'}) et trouve le compte ${d.wifi.auth === 'machine' ? 'ordinateur' : 'utilisateur'} dans l'AD.`);
  const e = PK.npsLog(L, { user: ident, code: 0, eapType: 'Microsoft: Smart Card or other certificate', cert: pick.c, vlan: 10 });
  S('accept', true, 'RADIUS Access-Accept, VLAN 10. Échange de clés à quatre voies : connecté.');
  return done(true, { code: 0, nps: e, cert: pick.c, client: 'Connecté, sécurisé (certificat)' });
};
// GlobalProtect : validation du certificat du portail (et du certificat client si un profil est exigé)
PK.testGp = (L, devName, opt = {}) => {
  const d = L.devices[devName]; const t = opt.t || L.now; const steps = []; const S = (k, ok, txt) => steps.push({ k, ok, t: txt });
  const done = (ok, extra) => { const r = Object.assign({ ok, steps, dev: devName, at: t }, extra); PK.ev(L, 'gp', { dev: devName, ok, at: t }); return r; };
  const sv = PK.served(L, 'vpn.aurora-sport.fr');
  S('conn', true, 'Connexion TLS au portail vpn.aurora-sport.fr:443 (203.0.113.2)');
  if (!sv || sv.err) { S('srv', false, 'Le portail ne répond pas (aucun certificat valide sur le profil SSL/TLS).'); return done(false, { client: 'Impossible de se connecter au portail GlobalProtect.' }); }
  const v = PK.verify(L, sv.chain[0], { anchors: PK.devAnchors(L, d), untrusted: sv.chain.slice(1).concat(d.ca), t, purpose: 'sslserver', host: 'vpn.aurora-sport.fr', fetchCert: u => PK.fetchCert(L, u) });
  const c = L.certs[sv.chain[0]];
  if (!v.ok) { const why = errFr[v.err.code] || v.err.msg; S('srvok', false, `Certificat du portail refusé : ${why} (${PK.cn(c.subj)}, expire le ${frDay(c.na)}).`); return done(false, { client: `Le certificat du serveur n'est pas valide : ${why}. Contactez votre administrateur.`, code: v.err.code }); }
  S('srvok', true, `Certificat du portail valide jusqu'au ${frDay(c.na)}, chaîne ${v.chain.length > 1 ? 'jusqu\'à ' + PK.cn(L.certs[v.chain[v.chain.length - 1]].subj) : ''}.`);
  const prof = L.fw.run.certProfiles.find(p => p.name === L.fw.run.gp.clientCertProfile);
  if (prof) {
    const cas = prof.cas.map(n => (L.fw.run.certs.find(x => x.name === n) || {}).cert).filter(Boolean);
    const pick = d.my.concat(d.umy).find(x => L.certs[x.c] && PK.hasEku(L.certs[x.c], 'clientAuth') && PK.verify(L, x.c, { anchors: cas, untrusted: d.ca, t, purpose: 'sslclient', partial: true }).ok);
    if (!pick) { S('cli', false, 'Le portail exige un certificat client (profil ' + prof.name + ') : aucun certificat du poste ne remonte aux autorités du profil.'); return done(false, { client: 'Valid client certificate is required' }); }
    S('cli', true, `Certificat client présenté : ${PK.cn(L.certs[pick.c].subj)}`);
  }
  S('auth', true, 'Authentification SAML (Entra ID, SSO + MFA) : jeton accepté.');
  S('tun', true, 'Configuration de la passerelle reçue, tunnel IPsec établi : connecté.');
  return done(true, { client: 'Connecté (GlobalProtect)' });
};

// ===================================================================== pare-feu : opérations
PK.fwCand = L => L.fw.cand;
PK.fwTouch = L => { L.fw.dirty = JSON.stringify(L.fw.cand) !== JSON.stringify(L.fw.run); };
PK.fwCommit = L => { const errs = []; const c = L.fw.cand; for (const p of c.ssl) if (!c.certs.some(x => x.name === p.cert && x.key)) errs.push(`ssl-tls-service-profile ${p.name} : le certificat « ${p.cert} » n'existe pas ou n'a pas de clé privée`); L.fw.jobs++; const job = { id: L.fw.jobs, ok: !errs.length, errs, t: L.now }; if (job.ok) { L.fw.run = clone(c); L.fw.dirty = false; PK.ev(L, 'fw-commit'); } return job; };
PK.fwGenerate = (L, o) => {
  const c = L.fw.cand; if (c.certs.some(x => x.name === o.name)) return { err: `Le nom « ${o.name} » est déjà utilisé.` };
  const k = PK.newKey(L, o.alg === 'EC' ? 'EC' : 'RSA', { bits: +o.bits || 2048, curve: o.alg === 'EC' ? (+o.bits === 384 ? 'P-384' : 'P-256') : null, where: 'fw01' });
  const san = []; const subj = [];
  for (const [ty, v] of o.attrs || []) { if (!v) continue; if (ty === 'Host Name') san.push('DNS:' + v.toLowerCase()); else if (ty === 'IP') san.push('IP:' + v); else if (ty === 'Alt Email') san.push('email:' + v); else if (ty === 'Country') subj.push(['C', v]); else if (ty === 'Organization') subj.push(['O', v]); else if (ty === 'Department') subj.push(['OU', v]); else if (ty === 'Locality') subj.push(['L', v]); else if (ty === 'State') subj.push(['ST', v]); else if (ty === 'Email') subj.push(['emailAddress', v]); }
  subj.push(['CN', o.cn]);
  const signer = o.signedBy ? c.certs.find(x => x.name === o.signedBy) : null; if (o.signedBy && (!signer || !signer.key || !signer.ca)) return { err: 'L\'autorité de signature doit être un certificat d\'autorité avec sa clé privée sur le pare-feu.' };
  const ext = o.ca ? { bc: { ca: true, crit: true }, ku: { v: ['keyCertSign', 'cRLSign'], crit: true } } : { ku: { v: ['digitalSignature', 'keyEncipherment'] }, eku: ['serverAuth', 'clientAuth'] };
  if (san.length) ext.san = san;
  const id = PK.mkCert(L, { subj, key: k, signer: signer ? signer.cert : null, nb: L.now - 5 * MIN, na: L.now + (+o.days || 365) * D, md: o.digest || 'sha256', ext, origin: 'fw' });
  c.certs.push({ name: o.name, cert: id, key: k, ca: !!o.ca, trustedRoot: false, blockExport: !!o.blockExport, usage: '' }); PK.fwTouch(L); PK.ev(L, 'fw-generate', { name: o.name, cert: id });
  return { ok: true, id };
};
PK.fwImport = (L, o) => {
  // o : { name, file (contenu), format: 'pem'|'pkcs12', keyFile?, pass }
  const c = L.fw.cand; const ex = c.certs.find(x => x.name === o.name);
  if (o.format === 'pkcs12') {
    const p = PK.parse(L, o.file).find(x => x.t === 'p12'); if (!p) return { err: 'Import of ' + o.name + ' failed. Failed to parse PKCS12 file : not a PKCS12 file' };
    if (p.p12.pass !== (o.pass || '')) return { err: `Import of ${o.name} failed. Mac verify error: invalid password?` };
    const e = { name: o.name, cert: p.p12.cert, key: p.p12.key, ca: PK.isCA(L.certs[p.p12.cert]), trustedRoot: false, blockExport: !!o.blockExport, usage: '' };
    if (ex) Object.assign(ex, e); else c.certs.push(e); PK.fwTouch(L); PK.ev(L, 'fw-import', { name: o.name, cert: e.cert, key: true }); return { ok: true };
  }
  const objs = PK.parse(L, o.file); const ce = objs.find(x => x.t === 'cert'); if (!ce) return { err: `Import of ${o.name} failed. Failed to load certificate : unable to load certificate` };
  let key = null;
  if (o.withKey) { const kk = PK.parse(L, o.keyFile).find(x => x.t === 'key'); if (!kk) return { err: `Import of ${o.name} failed. Failed to load private key` }; if (kk.enc != null && kk.pass !== (o.pass || '')) return { err: `Import of ${o.name} failed. Failed to decrypt private key : bad passphrase` }; if (L.certs[ce.id].key !== kk.id) return { err: `Import of ${o.name} failed. The private key does not match the certificate` }; key = kk.id; }
  const e = { name: o.name, cert: ce.id, key, ca: PK.isCA(L.certs[ce.id]), trustedRoot: false, blockExport: false, usage: '' };
  if (ex) Object.assign(ex, e); else c.certs.push(e); PK.fwTouch(L); PK.ev(L, 'fw-import', { name: o.name, cert: ce.id, key: !!key }); return { ok: true };
};
// dest (facultatif) : chemin complet sur adm-ql01 (export par « scp export certificate » de la CLI PAN-OS)
PK.fwExport = (L, name, fmt, withKey, pass, dest) => {
  const e = L.fw.cand.certs.find(x => x.name === name); if (!e) return { err: 'Certificat introuvable' };
  const H2 = 'adm-ql01';
  if (fmt === 'pkcs12') { if (!e.key) return { err: 'Le certificat n\'a pas de clé privée sur le pare-feu.' }; if (e.blockExport) return { err: 'Export failed: private key export is blocked for this certificate.' }; if (!pass) return { err: 'Une phrase de passe est obligatoire pour exporter la clé privée.' }; const p = dest || `/home/quentin/Téléchargements/cert_${name}.p12`; PK.fsWrite(L, H2, p, { p12: true, cert: e.cert, key: e.key, chain: [], pass }); PK.ev(L, 'fw-export', { name, fmt, key: true, cert: e.cert }); return { ok: true, path: p }; }
  const p = dest || `/home/quentin/Téléchargements/cert_${name}.${fmt === 'der' ? 'der' : 'crt'}`;
  let content = fmt === 'der' ? { der: 'cert', id: e.cert } : PK.pemOf(L, 'cert', e.cert);
  if (fmt === 'pem' && withKey && e.key) { if (!pass) return { err: 'Une phrase de passe est obligatoire pour exporter la clé privée.' }; const k = L.keys[e.key]; let i = k.encs.indexOf(pass); if (i < 0) { k.encs.push(pass); i = k.encs.length - 1; L.ver++; } content += PK.pemOf(L, 'key', e.key, i); }
  PK.fsWrite(L, H2, p, content); PK.ev(L, 'fw-export', { name, fmt, key: !!(withKey && e.key), cert: e.cert }); return { ok: true, path: p };
};

// ===================================================================== Windows : imports dans les magasins (poste ou NPS)
// cible : 'nps' ou nom de poste ; store : 'my'|'umy'|'root'|'ca'
PK.winStore = (L, target) => target === 'nps' ? { my: L.nps.my, umy: [], root: L.nps.root, ca: L.nps.ca } : L.devices[target];
PK.winImport = (L, target, content, store, pass) => {
  const S2 = PK.winStore(L, target); const objs = PK.parse(L, content);
  const p12 = objs.find(x => x.t === 'p12');
  if (p12) {
    if (store !== 'my' && store !== 'umy') return { err: 'Un fichier .pfx (avec clé privée) s\'importe dans le magasin Personnel.' };
    if ((p12.p12.pass || '') !== (pass || '')) return { err: 'Le mot de passe que vous avez entré est incorrect.' };
    const arr = store === 'umy' ? S2.umy : S2.my; if (!arr.some(x => x.c === p12.p12.cert)) arr.push({ c: p12.p12.cert, k: p12.p12.key });
    // la chaîne du PFX est rangée automatiquement : racines → Racines de confiance, intermédiaires → Autorités intermédiaires
    for (const id of p12.p12.chain || []) { const c = L.certs[id]; if (!c) continue; const dst = PK.isSelf(c) ? S2.root : S2.ca; if (!dst.includes(id)) dst.push(id); }
    PK.ev(L, 'win-import', { target, store, cert: p12.p12.cert, key: true }); return { ok: true, n: 1 + (p12.p12.chain || []).length };
  }
  const certs = objs.filter(x => x.t === 'cert'); if (!certs.length) return { err: 'Ce fichier n\'est pas valide pour être utilisé comme le type suivant : Certificat.' };
  if (store === 'my' || store === 'umy') return { err: 'Ce certificat n\'a pas de clé privée : importe le fichier .pfx (PKCS #12) dans le magasin Personnel.' };
  const arr = store === 'root' ? S2.root : S2.ca; for (const o of certs) if (!arr.includes(o.id)) arr.push(o.id);
  PK.ev(L, 'win-import', { target, store, cert: certs[0].id }); return { ok: true, n: certs.length };
};

// ===================================================================== Cloud PKI (Intune)
const CPKI_REGION = 'westeurope';
PK.CPKI = { kinds: [['RSA-2048 et SHA-256', 2048, 'sha256'], ['RSA-3072 et SHA-384', 3072, 'sha384'], ['RSA-4096 et SHA-512', 4096, 'sha512']], rootYears: [5, 10, 15, 20, 25], issYears: [2, 4, 6, 8, 10] };
PK.cpkiCreate = (L, o) => {
  const I = L.intune; if (I.cas.length >= 3) return { err: 'Vous avez atteint le nombre maximal d\'autorités de certification (3) pour ce locataire.' };
  if (!o.name || !o.cn) return { err: 'Les champs obligatoires ne sont pas renseignés.' };
  if (!(o.eku || []).length) return { err: 'Ajoutez au moins une utilisation améliorée de la clé.' };
  const id = 'ca' + hexOf('cpki|' + o.name + '|' + L.seq, 4);
  const kd = PK.CPKI.kinds.find(k => k[0] === o.alg) || PK.CPKI.kinds[0];
  const subj = []; if (o.c) subj.push(['C', o.c]); if (o.st) subj.push(['ST', o.st]); if (o.l) subj.push(['L', o.l]); if (o.o) subj.push(['O', o.o]); if (o.ou && o.type !== 'root') subj.push(['OU', o.ou]); subj.push(['CN', o.cn]);
  const guid = `${hexOf(id + 'g', 4)}-${hexOf(id + 'h', 2)}-${hexOf(id + 'i', 2)}-${hexOf(id + 'j', 2)}-${hexOf(id + 'k', 6)}`;
  const base = `http://primary-cdn.pki.azure.net/${CPKI_REGION}`;
  const ca = { id, guid, name: o.name, desc: o.desc || '', type: o.type, rootSource: o.rootSource || 'intune', parent: o.parent || null, years: +o.years || (o.type === 'root' ? 10 : 4), eku: o.eku.slice(), subj, alg: kd[0], md: kd[2], status: 'Actif', created: L.now, issued: [], crlUrl: `${base}/crls/${L.intune.tid.slice(0, 8)}/${guid}_v1.crl`, aiaUrl: `${base}/certificates/${L.intune.tid.slice(0, 8)}/${guid}_v1.crt`, scep: o.type === 'root' ? '' : `https://{{CloudPKIFQDN}}/TrafficGateway/PassThroughRoutingService/CloudPki/CloudPkiService/Scep/${L.intune.tid}/${guid}`, cert: null, key: null, crl: null };
  const parent = ca.parent && I.cas.find(x => x.id === ca.parent);
  if (o.type === 'issuing' && o.rootSource !== 'byoca') { if (!parent || parent.type !== 'root') return { err: 'Sélectionnez une autorité racine.' }; if (ca.years > parent.years) return { err: 'La période de validité ne peut pas dépasser celle de l\'autorité racine.' }; const bad = ca.eku.filter(e => !parent.eku.includes(e)); if (bad.length) return { err: 'Les utilisations améliorées de la clé doivent exister sur l\'autorité racine.' }; }
  ca.key = PK.newKey(L, 'RSA', { bits: kd[1], where: 'Azure Managed HSM', hsm: true });
  const ext = { bc: { ca: true, crit: true }, ku: { v: ['digitalSignature', 'keyCertSign', 'cRLSign'], crit: true }, eku: ca.eku.slice() };
  if (o.type === 'root') { ca.cert = PK.mkCert(L, { subj, key: ca.key, nb: L.now, na: L.now + ca.years * 365.25 * D, md: kd[2], ext, origin: 'cloudpki' }); }
  else if (o.rootSource === 'byoca') { ca.status = 'Signature requise'; ca.csr = PK.mkCsr(L, subj, ca.key, {}, 'sha256'); ca.scep = ''; }
  else { ext.bc.pl = 0; ext.cdp = [parent.crlUrl]; ext.aia = { ca: [parent.aiaUrl], ocsp: [] }; ca.cert = PK.mkCert(L, { subj, key: ca.key, signer: parent.cert, nb: L.now, na: L.now + ca.years * 365.25 * D, md: kd[2], ext, origin: 'cloudpki' }); }
  if (ca.cert) ca.crl = PK.mkCrl(L, ca.cert, { tu: L.now, nu: L.now + 7 * D });
  I.cas.push(ca); PK.ev(L, 'cpki-create', { id, type: ca.type }); return { ok: true, ca };
};
// BYOCA : CSR à faire signer par une autorité privée, puis chargement du certificat signé et de sa chaîne
PK.cpkiCsr = (L, caId) => { const ca = L.intune.cas.find(x => x.id === caId); if (!ca || !ca.csr) return { err: 'Aucune demande' }; const p = `/home/quentin/Téléchargements/${ca.name}.req`; PK.fsWrite(L, 'adm-ql01', p, PK.pemOf(L, 'csr', ca.csr)); PK.ev(L, 'cpki-csr', { id: caId }); return { ok: true, path: p }; };
PK.cpkiUpload = (L, caId, certContent, chainContent) => {
  const ca = L.intune.cas.find(x => x.id === caId); if (!ca || ca.status !== 'Signature requise') return { err: 'Cette autorité n\'attend pas de certificat signé.' };
  const c = PK.parse(L, certContent).find(x => x.t === 'cert'); if (!c) return { err: 'Le fichier sélectionné n\'est pas un certificat valide (.cer, .crt, .pem).' };
  const cert = L.certs[c.id]; if (cert.key !== ca.key) return { err: 'Le certificat chargé ne correspond pas à la demande de signature de certificat (CSR) de cette autorité.' };
  if (!PK.isCA(cert)) return { err: 'Le certificat chargé n\'est pas un certificat d\'autorité (CA:TRUE manquant). Utilise un modèle d\'autorité subordonnée.' };
  const chain = PK.parse(L, chainContent || '').filter(x => x.t === 'cert').map(x => x.id);
  const v = PK.verify(L, c.id, { anchors: chain.filter(id => PK.isSelf(L.certs[id])), untrusted: chain });
  if (!v.trusted) return { err: 'La chaîne de confiance chargée ne permet pas de remonter à une racine.' };
  ca.cert = c.id; ca.chain = chain; ca.status = 'Actif'; ca.ext = true; ca.extRoot = PK.cn(L.certs[v.chain[v.chain.length - 1]].subj); ca.years = Math.round((cert.na - cert.nb) / (365.25 * D));
  ca.scep = `https://{{CloudPKIFQDN}}/TrafficGateway/PassThroughRoutingService/CloudPki/CloudPkiService/Scep/${L.intune.tid}/${ca.guid}`;
  ca.eku = cert.ext.eku ? cert.ext.eku.filter(e => ca.eku.includes(e)).concat(ca.eku.filter(e => !cert.ext.eku.includes(e) && false)) : ca.eku;
  ca.crl = PK.mkCrl(L, ca.cert, { tu: L.now, nu: L.now + 7 * D }); PK.ev(L, 'cpki-upload', { id: caId }); return { ok: true };
};
PK.cpkiDownload = (L, caId) => { const ca = L.intune.cas.find(x => x.id === caId); if (!ca || !ca.cert) return { err: 'Certificat indisponible' }; const p = `/home/quentin/Téléchargements/${ca.name}.cer`; PK.fsWrite(L, 'adm-ql01', p, { der: 'cert', id: ca.cert }); PK.ev(L, 'cpki-download', { id: caId }); return { ok: true, path: p }; };
PK.cpkiRevoke = (L, caId, certId, reason) => { const ca = L.intune.cas.find(x => x.id === caId); const it = ca && ca.issued.find(x => x.cert === certId); if (!it || it.status !== 'Actif') return { err: 'Certificat introuvable ou déjà révoqué' }; it.status = 'Révoqué'; it.rev = L.now; it.reason = reason || 'unspecified'; const old = L.crls[ca.crl]; ca.crl = PK.mkCrl(L, ca.cert, { tu: L.now, nu: L.now + 7 * D, num: old.num + 1, rev: old.rev.concat([{ serial: L.certs[certId].serial, t: L.now, reason: it.reason }]) }); PK.ev(L, 'cpki-revoke', { cert: certId }); return { ok: true }; };
// Cloud PKI republie ses CRL toutes les 3,5 jours (validité 7 jours)
PK.cpkiRefresh = L => { for (const ca of L.intune.cas) { if (!ca.cert || !ca.crl) continue; const old = L.crls[ca.crl]; if (old.nu - L.now > 3.5 * D) continue; ca.crl = PK.mkCrl(L, ca.cert, { tu: L.now - D, nu: L.now + 6 * D, num: old.num + 1, rev: old.rev }); } };
const subst = (s, d) => String(s || '').replace(/\{\{(\w+)\}\}/g, (m, k) => ({ DeviceName: d.name, AAD_Device_ID: hexOf('aad|' + d.name, 4) + '-' + hexOf('aad2|' + d.name, 2) + '-' + hexOf('aad3|' + d.name, 2) + '-' + hexOf('aad4|' + d.name, 2) + '-' + hexOf('aad5|' + d.name, 6), UserPrincipalName: d.user + '@' + PK.DOMAIN, UserName: d.user, EmailAddress: d.user + '@' + PK.DOMAIN, DeviceId: hexOf('dev|' + d.name, 4), OnPremisesSecurityIdentifier: 'S-1-5-21-3623811015-3361044348-30300820-' + (1100 + hash(d.user) % 800) })[k] || m);
PK.subst = subst;
// Synchronisation Intune d'un poste : applique les profils affectés
PK.inGroups = (L, devName) => L.intune.groups.filter(g => g.members.includes(devName)).map(g => g.id).concat(['all']);
PK.intuneSync = (L, devName) => {
  const d = L.devices[devName]; const gs = PK.inGroups(L, devName); const res = [];
  const mine = L.intune.profiles.filter(p => p.assign.some(a => gs.includes(a)));
  const st = (p, ok, msg) => { d.profiles[p.id] = { ok, msg, t: L.now }; res.push({ p: p.name, ok, msg }); };
  for (const p of mine.filter(p => p.type === 'trusted')) { const ob = PK.parse(L, p.s.file).find(x => x.t === 'cert'); if (!ob) { st(p, false, 'Fichier de certificat invalide'); continue; } const arr = p.s.store === 'ca' ? d.ca : d.root; if (!arr.includes(ob.id)) arr.push(ob.id); st(p, true, 'Réussi'); }
  for (const p of mine.filter(p => p.type === 'scep')) {
    const s = p.s; const rootP = L.intune.profiles.find(x => x.id === s.root);
    const rootCert = rootP && (PK.parse(L, rootP.s.file).find(x => x.t === 'cert') || {}).id;
    const url = String(s.url || '').trim(); const ca = L.intune.cas.find(c => c.scep && c.scep === url);
    if (!rootP || !rootP.assign.some(a => gs.includes(a))) { st(p, false, 'Le profil de certificat racine lié n\'est pas affecté à ce poste'); continue; }
    if (!ca) { st(p, false, 'Échec de l\'inscription SCEP : URL du serveur SCEP inaccessible ou incorrecte (0x80072ee7)'); continue; }
    if (ca.status !== 'Actif') { st(p, false, 'Échec de l\'inscription SCEP : l\'autorité émettrice n\'est pas active'); continue; }
    const caRoot = ca.parent ? (L.intune.cas.find(x => x.id === ca.parent) || {}).cert : null;
    if (rootCert !== caRoot && rootCert !== ca.cert) { st(p, false, 'Échec de l\'inscription SCEP : le certificat racine du profil ne correspond pas à l\'autorité émettrice'); continue; }
    const eku = s.eku || []; if (!eku.length || eku.some(e => !ca.eku.includes(e))) { st(p, false, 'Échec de l\'inscription SCEP : utilisation améliorée de la clé non autorisée par l\'autorité émettrice'); continue; }
    if (s.type === 'user' && !d.user) { st(p, false, 'Aucun utilisateur principal'); continue; }
    const subjStr = subst(s.subject || 'CN={{DeviceName}}', d); let subj; try { subj = subjStr.split(/\s*,\s*/).map(x => { const i = x.indexOf('='); if (i < 1) throw new Error(); return [x.slice(0, i).trim(), x.slice(i + 1).trim()]; }); } catch (e) { st(p, false, 'Format du nom de l\'objet invalide'); continue; }
    const san = (s.san || []).map(([ty, v]) => { const val = subst(v, d); return ty === 'dns' ? 'DNS:' + val.toLowerCase() : ty === 'upn' ? 'UPN:' + val : ty === 'email' ? 'email:' + val : 'URI:' + val; });
    const k = PK.newKey(L, 'RSA', { bits: +s.bits || 2048, where: devName + (s.ksp === 'tpm' ? ' (TPM)' : '') });
    const id = PK.mkCert(L, { subj, key: k, signer: ca.cert, nb: L.now - 10 * MIN, na: L.now + (+s.validity || 1) * 365 * D, md: s.hash || 'sha256', ext: { bc: { ca: false, crit: true }, ku: { v: s.ku && s.ku.length ? s.ku : ['digitalSignature', 'keyEncipherment'], crit: true }, eku, san: san.length ? san : undefined, cdp: [ca.crlUrl], aia: { ca: [ca.aiaUrl], ocsp: [] } }, origin: 'cloudpki' });
    if (!san.length) delete L.certs[id].ext.san;
    const arr = s.type === 'user' ? d.umy : d.my; for (let i = arr.length - 1; i >= 0; i--) { const c = L.certs[arr[i].c]; if (c && c.origin === 'cloudpki' && c.prof === p.id) arr.splice(i, 1); }
    L.certs[id].prof = p.id; arr.push({ c: id, k }); ca.issued.push({ cert: id, device: devName, user: d.user, status: 'Actif', t: L.now }); st(p, true, 'Réussi');
  }
  for (const p of mine.filter(p => p.type === 'wifi')) {
    const s = p.s; const roots = (s.roots || []).map(pid => L.intune.profiles.find(x => x.id === pid)).filter(Boolean).map(rp => (PK.parse(L, rp.s.file).find(x => x.t === 'cert') || {}).id).filter(Boolean);
    const sc = L.intune.profiles.find(x => x.id === s.client);
    if (!sc) { st(p, false, 'Le certificat client de l\'authentification n\'est pas défini'); continue; }
    d.wifi = { ssid: s.ssid, eap: s.eap === 'EAP-TLS' ? 'tls' : 'peap', serverNames: s.servers, roots, auth: sc.s.type === 'user' ? 'user' : 'machine', source: 'Intune « ' + p.name + ' »' }; st(p, true, 'Réussi');
  }
  PK.ev(L, 'sync', { dev: devName }); return res;
};

// ===================================================================== tableau de décision (mission 7)
PK.NOTE = {
  cols: ['CA sur fw01 (actuel)', 'AD CS à deux niveaux', 'Cloud PKI (Intune)'],
  rows: [
    ['Coût de licence annuel (400 utilisateurs)', ['Aucun (déjà payé)', 'Inclus dans Windows Server (+ CAL)', '≈ 9 600 $ (2 $/utilisateur/mois)', 'Inclus dans E3']],
    ['Infrastructure à maintenir', ['Rien de plus, mais sur le pare-feu', 'Serveurs CA, publication CRL, sauvegardes, correctifs', 'Aucune (service géré)']],
    ['Protection des clés de l\'autorité', ['Sur un équipement exposé à Internet', 'Logicielle, HSM en option (coûteux)', 'HSM géré par Microsoft (Azure Managed HSM)']],
    ['Délivrance aux PC joints à Entra et aux mobiles', ['Manuelle : génération et export de la clé', 'Via le connecteur Intune (PKCS) ou NDES (SCEP)', 'Native : profils SCEP Intune']],
    ['Révocation', ['Répondeur OCSP du pare-feu, pas de CRL publiée', 'CRL, delta CRL, répondeur OCSP (rôle en ligne)', 'CRL hébergée (7 jours, rafraîchie toutes les 3,5 j)']],
    ['Risque principal', ['Racine sur le pare-feu, aucune séparation des rôles', 'Modèles mal configurés (ESC1…), cible de choix', 'Dépendance au cloud et aux licences']],
  ],
  // réponse attendue : index de l'option par [ligne][colonne]
  key: [[0, 1, 2], [0, 1, 2], [0, 1, 2], [0, 1, 2], [0, 1, 2], [0, 1, 2]],
  recos: [
    'Garder la CA sur fw01 et l\'étendre aux postes',
    'Monter une AD CS complète pour tout (postes, serveurs, Wi-Fi)',
    'Cloud PKI pour les postes gérés (Wi-Fi EAP-TLS, VPN), racine G2 hors ligne pour les serveurs internes, fin de la CA sur fw01',
    'Passer tout le monde en Microsoft 365 E5 pour obtenir Cloud PKI',
  ],
  args: [
    ['Les PC joints à Entra obtiennent leurs certificats sans AD ni serveur à maintenir', true],
    ['NPS exige un compte AD pour chaque certificat : prévoir un RADIUS compatible Entra (ou des objets AD) pour les PC joints à Entra', true],
    ['La clé de l\'autorité quitte le pare-feu exposé à Internet', true],
    ['Cloud PKI délivre aussi des certificats TLS publics pour la billetterie', false],
    ['Cloud PKI est inclus dans Microsoft 365 E3 depuis juillet 2026', false],
    ['Passer en E5 coûterait environ dix fois plus cher que l\'option Cloud PKI seule', true],
  ],
};
PK.noteInit = L => { if (!L.note) L.note = { cells: PK.NOTE.rows.map(() => [null, null, null]), users: '', price: '', total: '', e5: '', reco: null, args: [], ready: false, copied: false }; return L.note; };
PK.noteScore = L => { const n = L.note; if (!n) return { ok: 0, of: 18 }; let ok = 0; PK.NOTE.key.forEach((r, i) => r.forEach((v, j) => { if (n.cells[i][j] === v) ok++; })); return { ok, of: 18 }; };
const num = s => +String(s || '').replace(/[\s  ]/g, '').replace(',', '.').replace(/[^\d.]/g, '');
PK.noteNum = num;

// ===================================================================== instantané
// les blocs PEM des fichiers sont remplacés par une référence (ils se régénèrent à l'identique)
const PEMRE = /-----BEGIN ([A-Z0-9 ]+)-----[\s\S]*?-----END \1-----\n?/g;
PK.snapshot = L => {
  const o = Object.assign({}, L, { spec: undefined, R: undefined }); o.hosts = JSON.parse(JSON.stringify(L.hosts));
  for (const h of Object.values(o.hosts)) for (const [p, f] of Object.entries(h.fs)) if (typeof f === 'string' && f.includes('-----BEGIN')) h.fs[p] = f.replace(PEMRE, m => { const x = PK.parse(L, m)[0]; return x && x.t !== 'bad' ? `\u0001${x.t}|${x.id}|${x.enc == null ? '' : x.enc}|${m.endsWith('\n') ? 1 : 0}\u0001` : m; });
  return JSON.stringify(o);
};
PK.restoreInto = (L, json) => {
  const o = JSON.parse(json); for (const k of Object.keys(L)) if (k !== 'spec') delete L[k]; Object.assign(L, o); L.ver = (L.ver || 1) + 1; L.R = {};
  for (const h of Object.values(L.hosts)) for (const [p, f] of Object.entries(h.fs)) if (typeof f === 'string' && f.includes('\u0001')) h.fs[p] = f.replace(/\u0001(\w+)\|(\w+)\|(\d*)\|(\d)\u0001/g, (m, t, id, e, nl) => { const pem = PK.pemOf(L, t, id, e === '' ? undefined : +e); return nl === '1' ? pem : pem.replace(/\n$/, ''); });
  return L;
};

if (typeof module !== 'undefined') module.exports = PK;
})(typeof window !== 'undefined' ? window : globalThis);

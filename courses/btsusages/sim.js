/* Uptime · Menaces et bons usages — modèle d'un PC Windows 11 (sans DOM), copié du cours « Windows : fichiers, comptes et réglages ».
   Ce qui est propre à ce cours (messagerie, coffre, antivirus, compte en ligne, campagne) est dans sim-usages.js.
   Tout l'état d'une mission est l'objet JSON `L` renvoyé par WP.world(). Les actions passent par WP.* avec un jeton
   `tok` = { u: compte, el: élevé (administrateur) } : la même règle de droits s'applique au bureau et à l'invite de commandes.
   Convention de retour des actions : { ok: true, … } ou { err: 'code', … } ; les messages affichés sont dans engine.js et console.js. */
(function (G) {
'use strict';
const WP = G.USG = {};
const low = s => String(s == null ? '' : s).toLowerCase();
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
WP.low = low; WP.has = has;
WP.VERSION = '10.0.26200.6584'; WP.EDITION = 'Windows 11 Professionnel'; WP.RELEASE = '25H2';

// ===================================================================== dates et nombres
const p2 = n => String(n).padStart(2, '0');
WP.date = t => { const d = new Date(t); return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; };
WP.time = t => { const d = new Date(t); return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };
WP.secs = t => p2(new Date(t).getUTCSeconds());
WP.at = (y, mo, d, h = 9, mi = 0) => Date.UTC(y, mo - 1, d, h, mi);
// Séparateur de milliers : espace simple, comme dans l'invite de commandes d'un Windows français
WP.num = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
WP.size = n => n < 1024 ? `${n} octets` : n < 1048576 ? `${Math.ceil(n / 1024)} Ko` : n < 1073741824 ? `${(n / 1048576).toFixed(1).replace('.', ',')} Mo` : `${(n / 1073741824).toFixed(1).replace('.', ',')} Go`;
// Chaque action fait avancer l'horloge simulée de quelques secondes
const step = L => { L.now += 17000; return L.now; };

// ===================================================================== journal interne (objectifs) et journaux Windows
WP.ev = (L, t, o = {}) => { L.ev.push({ t, at: L.now, ...o }); if (L.ev.length > 400) L.ev.shift(); };
WP.did = (L, t, f) => L.ev.some(e => e.t === t && (!f || f(e)));
WP.logEv = (L, log, lv, src, id, msg, at) => { L.log[log].push({ lv, src, id, msg, at: at || L.now }); };

// ===================================================================== types de fichiers
// c = contenu réel (ce que dit le début du fichier), indépendant du nom ; l'extension n'est qu'une étiquette
WP.TYPES = {
  txt: ['Document texte', 'text'], log: ['Document texte', 'text'], csv: ['Fichier CSV', 'text'], ini: ['Paramètres de configuration', 'text'], bat: ['Fichier de commandes Windows', 'text'],
  pdf: ['Document PDF', 'pdf'], docx: ['Document Microsoft Word', 'office'], xlsx: ['Feuille de calcul Microsoft Excel', 'office'], odt: ['Texte OpenDocument', 'office'],
  jpg: ['Fichier JPG', 'image'], png: ['Fichier PNG', 'image'], mp4: ['Fichier MP4', 'video'], zip: ['Dossier compressé', 'zip'],
  exe: ['Application', 'exe'], msi: ['Package Windows Installer', 'exe'], lnk: ['Raccourci', 'lnk'], tmp: ['Fichier TMP', ''], spl: ['Fichier SPL', ''], shd: ['Fichier SHD', ''], dll: ['Extension de l\'application', ''],
};
const HEAD = { pdf: '%PDF-1.7', docx: 'PK··[Content_Types].xml', xlsx: 'PK··[Content_Types].xml', odt: 'PK··mimetype', zip: 'PK··', jpg: 'ÿØÿà··JFIF', png: '‰PNG', exe: 'MZ··This program cannot be run in DOS mode.', msi: 'ÐÏ·à¡±·á', mp4: '····ftypisom', lnk: 'L·······À······F' };
WP.ext = n => { const i = String(n).lastIndexOf('.'); return i > 0 ? low(n.slice(i + 1)) : ''; };
WP.stem = n => { const i = String(n).lastIndexOf('.'); return i > 0 ? n.slice(0, i) : n; };
WP.typeOf = nd => nd.d ? 'Dossier de fichiers' : nd.app ? 'Application' : (WP.TYPES[WP.ext(nd.n)] || [WP.ext(nd.n) ? 'Fichier ' + WP.ext(nd.n).toUpperCase() : 'Fichier'])[0];
WP.real = nd => nd.c || (has(nd, 'x') ? 'txt' : WP.ext(nd.n));                         // contenu réel
WP.asText = nd => has(nd, 'x') ? nd.x : (HEAD[WP.real(nd)] || '····') + '\n·×÷¤·þ·ø·¶··§··µ·ð··ß·æ··½·¾\n··¤·þ·×·÷··ø·¬·¶·§·µ··ð·ß';
WP.sizeOf = nd => nd.d ? Object.values(nd.k).reduce((a, x) => a + WP.sizeOf(x), 0) : has(nd, 'x') ? nd.x.replace(/\n/g, '\r\n').length : nd.s || 0;

// ===================================================================== arborescence
const dir = (n, at) => ({ n, d: 1, k: {}, m: at });
const file = (n, v, at) => typeof v === 'string' ? { n, x: v, m: at } : typeof v === 'number' ? { n, s: v, m: at } : { n, m: at, ...v };
// Construit des nœuds à partir d'un objet { 'dossier/': {…}, 'fichier.txt': 'texte', 'photo.jpg': 24000, 'x.exe': { s, … } }
WP.fill = (L, node, spec, at) => {
  for (const [n, v] of Object.entries(spec)) {
    if (n.endsWith('/')) { const nm = n.slice(0, -1), k = low(nm); if (!node.k[k]) node.k[k] = dir(nm, at); WP.fill(L, node.k[k], v, at); }
    else node.k[low(n)] = file(n, v, at);
  }
  return node;
};
WP.BAD = /[\\/:*?"<>|]/;
WP.split = p => { const m = /^([a-z]:)\\?(.*)$/i.exec(p); return m ? { dr: low(m[1]), parts: m[2] ? m[2].split('\\').filter(Boolean) : [] } : null; };
WP.join = (d, n) => d.replace(/\\$/, '') + '\\' + n;
WP.parent = p => { const i = p.lastIndexOf('\\'); return i <= 2 ? p.slice(0, 3) : p.slice(0, i); };
WP.base = p => p.replace(/\\$/, '').split('\\').pop();
WP.same = (a, b) => low(a).replace(/\\$/, '') === low(b).replace(/\\$/, '');
// Chemin absolu et normalisé, à partir du dossier courant (« . », « .. », « \\ » en tête)
WP.abs = (cwd, p) => {
  let s = String(p).replace(/\//g, '\\');
  if (/^[a-z]:$/i.test(s)) return low(s) === low(cwd.slice(0, 2)) ? cwd : s.toUpperCase() + '\\';
  if (!/^[a-z]:/i.test(s)) s = s.startsWith('\\') ? cwd.slice(0, 2) + s : WP.join(cwd, s);
  const out = [];
  for (const x of s.slice(2).split('\\')) { if (!x || x === '.') continue; if (x === '..') out.pop(); else out.push(x); }
  return s.slice(0, 2).toUpperCase() + '\\' + out.join('\\');
};
WP.node = (L, p) => { const s = WP.split(p); if (!s || !L.fs[s.dr]) return null; let n = L.fs[s.dr].root; for (const x of s.parts) { if (!n.d || !has(n.k, low(x))) return null; n = n.k[low(x)]; } return n; };
// Le même chemin avec la casse exacte enregistrée sur le disque
WP.real_path = (L, p) => { const s = WP.split(p); if (!s || !L.fs[s.dr]) return p; let n = L.fs[s.dr].root, out = s.dr.toUpperCase() + '\\'; const got = []; for (const x of s.parts) { n = n && n.d && has(n.k, low(x)) ? n.k[low(x)] : null; got.push(n ? n.n : x); } return out + got.join('\\'); };
WP.kids = nd => Object.values(nd.k).sort((a, b) => (b.d ? 1 : 0) - (a.d ? 1 : 0) || low(a.n).localeCompare(low(b.n), 'fr'));
WP.home = u => 'C:\\Users\\' + u;

// ===================================================================== droits (ACL)
// acl = { i: hérite du parent (vrai par défaut), a: [[qui, droit, 'A' autoriser | 'D' refuser, 1 = ce dossier seulement], …] } ; droits : F contrôle total, M modification, RX lecture et exécution, R lecture, W écriture
WP.BITS = { R: 1, RX: 5, W: 2, M: 15, F: 31 };
WP.PERMS = { F: 'Contrôle total', M: 'Modification', RX: 'Lecture et exécution', R: 'Lecture', W: 'Écriture' };
const NEED = { r: 1, w: 2, x: 4, d: 8, p: 16 };
WP.groupsOf = (L, u) => Object.values(L.groups).filter(g => g.m.some(x => low(x) === low(u))).map(g => g.n);
WP.isAdmin = (L, u) => WP.groupsOf(L, u).includes('Administrateurs');
WP.sids = (L, tok) => new Set([low(tok.u), 'tout le monde', 'utilisateurs authentifiés', ...WP.groupsOf(L, tok.u).filter(g => tok.el || g !== 'Administrateurs').map(low)]);
WP.principal = (L, n) => { // nom exact d'un compte ou d'un groupe connu, ou null
  const k = low(String(n).replace(/^.*\\/, ''));
  const all = [...Object.values(L.users).map(u => u.n), ...Object.values(L.groups).map(g => g.n), 'Tout le monde', 'Utilisateurs authentifiés', 'Système'];
  return all.find(x => low(x) === k) || null;
};
// Droits effectifs : on remonte du fichier vers la racine ; à chaque niveau, un refus l'emporte sur une autorisation
WP.rights = (L, tok, path) => {
  const s = WP.split(path); if (!s || !L.fs[s.dr]) return 0;
  if (!L.fs[s.dr].ntfs || tok.sys) return 31;
  const chain = [L.fs[s.dr].root]; for (const x of s.parts) { const n = chain[chain.length - 1]; if (!n.d || !has(n.k, low(x))) break; chain.push(n.k[low(x)]); }
  const me = WP.sids(L, tok); let got = 0, no = 0;
  for (let i = chain.length - 1; i >= 0; i--) {
    const acl = chain[i].acl; if (!acl) continue;
    const list = acl.a.filter(([w, , , solo]) => me.has(low(w)) && (i === chain.length - 1 || !solo));
    for (const [, p, t] of list) if (t === 'D') no |= WP.BITS[p] & ~got;
    for (const [, p, t] of list) if (t !== 'D') got |= WP.BITS[p] & ~no;
    if (acl.i === false) break;
  }
  return got;
};
// Un administrateur élevé peut toujours reprendre la main sur les autorisations (droit « p »), même s'il s'en est privé
WP.can = (L, tok, path, r) => (r === 'p' && tok.el && WP.isAdmin(L, tok.u)) || (WP.rights(L, tok, path) & NEED[r]) === NEED[r];
const canDel = (L, tok, p) => WP.can(L, tok, p, 'd') || WP.rights(L, tok, WP.parent(p)) === 31;
const canMake = (L, tok, d, isDir) => WP.can(L, tok, d, 'w') && (isDir || d.length > 3 || !L.fs[low(d.slice(0, 2))].ntfs || tok.el);
// Entrées affichées dans l'onglet Sécurité et par icacls : les entrées propres, puis celles héritées
WP.aclOf = (L, path) => {
  const s = WP.split(path), out = []; let p = path, own = true;
  for (;;) {
    const n = WP.node(L, p); const acl = n && n.acl;
    if (acl) { acl.a.forEach(([w, q, t, solo]) => { if (own || !solo) out.push({ w, p: q, t: t || 'A', inh: !own, solo: !!solo }); }); if (acl.i === false) break; }
    if (p.length <= 3) break; p = WP.parent(p); own = false;
  }
  return s && L.fs[s.dr].ntfs ? out : null;
};
WP.inherits = (L, path) => { const n = WP.node(L, path); return path.length > 3 && !(n && n.acl && n.acl.i === false); };
const own = n => (n.acl = n.acl || { i: true, a: [] });
WP.grant = (L, tok, path, who, perm, { type = 'A', replace = false, solo = false } = {}) => {
  const n = WP.node(L, path); if (!n) return { err: 'notfound' }; const w = WP.principal(L, who); if (!w) return { err: 'nomap' }; if (!has(WP.BITS, perm)) return { err: 'param' };
  if (!WP.can(L, tok, path, 'p')) return { err: 'denied' };
  const a = own(n); step(L);
  // icacls /grant sans :r cumule ; ici, on garde le droit le plus large déjà présent
  const old = a.a.filter(e => low(e[0]) === low(w) && (e[2] || 'A') === type);
  a.a = a.a.filter(e => !(low(e[0]) === low(w) && (e[2] || 'A') === type));
  const best = !replace && old.length && (WP.BITS[old[0][1]] | WP.BITS[perm]) === WP.BITS[old[0][1]] ? old[0][1] : perm;
  a.a.push(solo ? [w, best, type, 1] : [w, best, type]); WP.ev(L, 'acl', { path, w, p: best, type, u: tok.u }); return { ok: true, w };
};
WP.revoke = (L, tok, path, who) => {
  const n = WP.node(L, path); if (!n) return { err: 'notfound' }; const w = WP.principal(L, who); if (!w) return { err: 'nomap' };
  if (!WP.can(L, tok, path, 'p')) return { err: 'denied' };
  const a = own(n); a.a = a.a.filter(e => low(e[0]) !== low(w)); step(L); WP.ev(L, 'acl', { path, w, p: '-', u: tok.u }); return { ok: true, w };
};
// mode : 'e' rétablir l'héritage, 'd' le couper en copiant les droits hérités, 'r' le couper en les retirant
WP.inherit = (L, tok, path, mode) => {
  const n = WP.node(L, path); if (!n) return { err: 'notfound' }; if (!WP.can(L, tok, path, 'p')) return { err: 'denied' };
  const list = WP.aclOf(L, path) || [], a = own(n);
  if (mode === 'e') a.i = true;
  else if (a.i !== false) { if (mode === 'd') a.a = list.map(e => [e.w, e.p, e.t]); a.i = false; }
  step(L); WP.ev(L, 'inherit', { path, mode, u: tok.u }); return { ok: true };
};

// ===================================================================== actions sur les fichiers
WP.mkdir = (L, tok, p) => {
  const n = WP.base(p); if (WP.BAD.test(n)) return { err: 'badname' }; if (WP.node(L, p)) return { err: 'exists' };
  const par = WP.node(L, WP.parent(p)); if (!par || !par.d) return { err: 'nopath' }; if (!canMake(L, tok, WP.parent(p), true)) return { err: 'denied' };
  par.k[low(n)] = dir(n, step(L)); WP.ev(L, 'mkdir', { path: p, u: tok.u }); return { ok: true };
};
WP.write = (L, tok, p, text, { append = false } = {}) => {
  const n = WP.base(p); if (WP.BAD.test(n)) return { err: 'badname' };
  const par = WP.node(L, WP.parent(p)); if (!par || !par.d) return { err: 'nopath' };
  const nd = par.k[low(n)]; if (nd && nd.d) return { err: 'denied' };
  if (nd ? (!WP.can(L, tok, p, 'w') || nd.ro) : !canMake(L, tok, WP.parent(p), false)) { WP.ev(L, 'denied', { op: 'write', path: p, u: tok.u }); return { err: 'denied' }; }
  if (nd) { nd.x = append ? (nd.x || '') + text : text; delete nd.s; delete nd.c; nd.m = step(L); } else par.k[low(n)] = { n, x: text, m: step(L) };
  WP.ev(L, 'write', { path: p, u: tok.u }); return { ok: true };
};
WP.read = (L, tok, p) => { const n = WP.node(L, p); if (!n) return { err: 'notfound' }; if (!WP.can(L, tok, p, 'r')) { WP.ev(L, 'denied', { op: 'read', path: p, u: tok.u }); return { err: 'denied' }; } if (n.d) return { err: 'denied' }; WP.ev(L, 'read', { path: p, u: tok.u }); return { ok: true, text: WP.asText(n), node: n }; };
WP.rename = (L, tok, p, nn) => {
  const n = WP.node(L, p); if (!n) return { err: 'notfound' }; nn = nn.trim(); if (!nn || WP.BAD.test(nn) || /[. ]$/.test(nn)) return { err: 'badname' };
  const par = WP.node(L, WP.parent(p)); if (has(par.k, low(nn)) && low(nn) !== low(n.n)) return { err: 'exists' };
  if (!canDel(L, tok, p)) return { err: 'denied' };
  delete par.k[low(n.n)]; const from = n.n; n.n = nn; par.k[low(nn)] = n; step(L); WP.ev(L, 'rename', { path: WP.join(WP.parent(p), nn), from, u: tok.u }); return { ok: true };
};
const clone = (n, at) => { const c = JSON.parse(JSON.stringify(n)); const w = x => { delete x.acl; if (x.d) Object.values(x.k).forEach(w); }; w(c); if (at) c.m = at; return c; };
WP.copy = (L, tok, p, d, { name, over } = {}) => {
  const n = WP.node(L, p), t = WP.node(L, d); if (!n) return { err: 'notfound' }; if (!t || !t.d) return { err: 'nopath' };
  const nn = name || n.n; if (WP.BAD.test(nn)) return { err: 'badname' }; if (n.d && (low(d) + '\\').startsWith(low(p) + '\\')) return { err: 'into' };
  if (!WP.can(L, tok, p, 'r')) return { err: 'denied' }; if (!canMake(L, tok, d, n.d)) return { err: 'denied' };
  if (has(t.k, low(nn))) { if (t.k[low(nn)] === n) return { err: 'same' }; if (!over) return { err: 'exists' }; if (t.k[low(nn)].d !== n.d) return { err: 'denied' }; }
  const c = clone(n); c.n = nn; t.k[low(nn)] = c; step(L); WP.ev(L, 'copy', { path: WP.join(d, nn), from: p, u: tok.u }); return { ok: true, name: nn };
};
WP.move = (L, tok, p, d, { name, over } = {}) => {
  const n = WP.node(L, p), t = WP.node(L, d); if (!n) return { err: 'notfound' }; if (!t || !t.d) return { err: 'nopath' };
  const nn = name || n.n; if (WP.BAD.test(nn)) return { err: 'badname' }; if (n.d && (low(d) + '\\').startsWith(low(p) + '\\')) return { err: 'into' };
  if (!canDel(L, tok, p) || !canMake(L, tok, d, n.d)) return { err: 'denied' };
  if (has(t.k, low(nn)) && t.k[low(nn)] !== n) { if (!over) return { err: 'exists' }; if (t.k[low(nn)].d !== n.d) return { err: 'denied' }; }
  delete WP.node(L, WP.parent(p)).k[low(n.n)]; n.n = nn; t.k[low(nn)] = n; step(L); WP.ev(L, 'move', { path: WP.join(d, nn), from: p, u: tok.u }); return { ok: true, name: nn };
};
WP.remove = (L, tok, p, { bin = false, tree = false } = {}) => {
  const n = WP.node(L, p); if (!n || p.length <= 3) return { err: n ? 'denied' : 'notfound' };
  if (!canDel(L, tok, p) || n.ro) { WP.ev(L, 'denied', { op: 'delete', path: p, u: tok.u }); return { err: n.ro ? 'readonly' : 'denied' }; }
  if (n.d && Object.keys(n.k).length && !tree) return { err: 'notempty' };
  const s = WP.split(p); delete WP.node(L, WP.parent(p)).k[low(n.n)]; step(L);
  if (bin && L.fs[s.dr].ntfs) L.bin.push({ node: n, from: WP.parent(p), at: L.now, u: tok.u });
  WP.ev(L, 'delete', { path: p, bin: !!bin, u: tok.u }); return { ok: true };
};
WP.restore = (L, i) => {
  const b = L.bin[i]; if (!b) return { err: 'notfound' }; let par = WP.node(L, b.from);
  if (!par) { WP.mkdir(L, { u: 'système', sys: 1 }, b.from); par = WP.node(L, b.from); } if (!par) return { err: 'nopath' }; if (has(par.k, low(b.node.n))) return { err: 'exists' };
  par.k[low(b.node.n)] = b.node; L.bin.splice(i, 1); step(L); WP.ev(L, 'restore', { path: WP.join(b.from, b.node.n) }); return { ok: true };
};
WP.emptyBin = L => { L.bin = []; step(L); WP.ev(L, 'emptybin'); };
WP.unzip = (L, tok, p, d) => {
  const n = WP.node(L, p); if (!n) return { err: 'notfound' }; if (!n.zip) return { err: 'badzip' };
  const made = WP.node(L, d); if (!made) { const r = WP.mkdir(L, tok, d); if (r.err) return r; } else if (!canMake(L, tok, d, false)) return { err: 'denied' };
  WP.fill(L, WP.node(L, d), n.zip, L.now); step(L); WP.ev(L, 'unzip', { path: p, to: d, u: tok.u }); return { ok: true };
};
WP.attr = (L, tok, p, k, v) => { const n = WP.node(L, p); if (!n) return { err: 'notfound' }; if (!WP.can(L, tok, p, 'w')) return { err: 'denied' }; if (v) n[k] = 1; else delete n[k]; step(L); WP.ev(L, 'attr', { path: p, k, v: !!v, u: tok.u }); return { ok: true }; };
// Parcourt un dossier : f(chemin, nœud)
WP.walk = (L, p, f) => { const n = WP.node(L, p); if (!n) return; for (const c of WP.kids(n)) { const q = WP.join(p, c.n); f(q, c); if (c.d) WP.walk(L, q, f); } };

// ===================================================================== comptes et groupes locaux
WP.pwIssue = (L, pw, u) => {
  if (pw.length < L.pol.min) return 'court'; if (!L.pol.cx) return null;
  if (u && u.length > 2 && low(pw).includes(low(u))) return 'nom';
  return [/[a-zà-ÿ]/, /[A-ZÀ-Þ]/, /\d/, /[^\wà-ÿÀ-Þ]|_/].filter(r => r.test(pw)).length < 3 ? 'simple' : null;
};
const need = tok => tok.el ? null : { err: 'denied' };
WP.user = (L, n) => L.users[low(n)] || null;
WP.group = (L, n) => L.groups[low(n)] || null;
WP.BUILTIN = ['administrateur', 'invité', 'defaultaccount', 'wdagutilityaccount'];
WP.userAdd = (L, tok, n, pw, o = {}) => {
  const e = need(tok); if (e) return e; if (!n || n.length > 20 || /["\/\\\[\]:;|=,+*?<>@]/.test(n) || /^[. ]+$/.test(n)) return { err: 'badname' };
  if (WP.user(L, n) || WP.group(L, n)) return { err: 'exists' }; const bad = WP.pwIssue(L, pw || '', n); if (bad) return { err: 'policy', why: bad };
  L.users[low(n)] = { n, full: '', desc: '', on: true, pw, set: step(L), chg: false, never: false, ...o }; L.groups.utilisateurs.m.push(n);
  WP.ev(L, 'useradd', { n, u: tok.u }); return { ok: true };
};
WP.userSet = (L, tok, n, o) => {
  const e = need(tok); if (e) return e; const u = WP.user(L, n); if (!u) return { err: 'nouser' };
  if (has(o, 'pw')) { const bad = WP.pwIssue(L, o.pw, u.n); if (bad) return { err: 'policy', why: bad }; u.set = L.now; }
  Object.assign(u, o); step(L); WP.ev(L, 'userset', { n: u.n, k: Object.keys(o), u: tok.u }); return { ok: true };
};
WP.userDel = (L, tok, n) => {
  const e = need(tok); if (e) return e; const u = WP.user(L, n); if (!u) return { err: 'nouser' }; if (WP.BUILTIN.includes(low(n))) return { err: 'builtin' };
  delete L.users[low(n)]; Object.values(L.groups).forEach(g => { g.m = g.m.filter(x => low(x) !== low(n)); }); step(L); WP.ev(L, 'userdel', { n: u.n, u: tok.u }); return { ok: true };
};
WP.groupAdd = (L, tok, n, desc = '') => { const e = need(tok); if (e) return e; if (WP.group(L, n) || WP.user(L, n)) return { err: 'exists' }; if (/["\/\\\[\]:;|=,+*?<>]/.test(n) || !n.trim()) return { err: 'badname' }; L.groups[low(n)] = { n, desc, m: [] }; step(L); WP.ev(L, 'groupadd', { n, u: tok.u }); return { ok: true }; };
WP.groupDel = (L, tok, n) => { const e = need(tok); if (e) return e; const g = WP.group(L, n); if (!g) return { err: 'nogroup' }; if (g.sys) return { err: 'builtin' }; delete L.groups[low(n)]; step(L); WP.ev(L, 'groupdel', { n: g.n, u: tok.u }); return { ok: true }; };
WP.member = (L, tok, g0, n, add) => {
  const e = need(tok); if (e) return e; const g = WP.group(L, g0); if (!g) return { err: 'nogroup' }; const u = WP.user(L, n); if (!u) return { err: 'nouser' };
  const inG = g.m.some(x => low(x) === low(u.n)); if (add && inG) return { err: 'already' }; if (!add && !inG) return { err: 'notmember' };
  if (!add && g.n === 'Administrateurs' && low(u.n) === 'administrateur') return { err: 'builtin' };
  if (add) g.m.push(u.n); else g.m = g.m.filter(x => low(x) !== low(u.n)); step(L); WP.ev(L, 'member', { g: g.n, n: u.n, add: !!add, u: tok.u }); return { ok: true };
};
// Ouverture de session : crée le profil au premier passage, comme Windows
WP.logon = (L, n, pw) => {
  const u = WP.user(L, n); if (!u || u.pw !== pw) { WP.ev(L, 'logonfail', { n }); return { err: 'badpw' }; } if (!u.on) return { err: 'disabled' }; if (u.chg) return { err: 'mustchange' };
  WP.profile(L, u.n); u.last = step(L); WP.ev(L, 'logon', { n: u.n }); return { ok: true };
};
WP.profile = (L, u, spec = {}) => {
  const users = WP.node(L, 'C:\\Users'); const base = { 'Desktop/': {}, 'Documents/': {}, 'Downloads/': {}, 'Pictures/': {}, 'Music/': {}, 'Videos/': {} };
  WP.fill(L, users, { [u + '/']: base }, L.now - 86400000 * 3); const h = users.k[low(u)]; if (!h.acl) h.acl = { i: false, a: [['Système', 'F'], ['Administrateurs', 'F'], [u, 'F']] }; WP.fill(L, h, spec, L.now - 86400000); return h;
};

// ===================================================================== applications
// Catalogue winget simulé ; lic = licence telle qu'on doit la vérifier avant d'installer en entreprise
WP.REPO = {
  '7zip.7zip': { n: '7-Zip', pub: 'Igor Pavlov', v: '25.01', sz: 5.7, lic: 'Libre (GNU LGPL)', dir: '7-Zip', exe: '7zFM.exe', tag: '7zip', url: 'https://www.7-zip.org/' },
  'VideoLAN.VLC': { n: 'VLC media player', pub: 'VideoLAN', v: '3.0.23', sz: 186, lic: 'Libre (GPL-2.0)', dir: 'VideoLAN\\VLC', exe: 'vlc.exe', tag: 'vlc', url: 'https://www.videolan.org/vlc/' },
  'Mozilla.Firefox.fr': { n: 'Mozilla Firefox (x64 fr)', pub: 'Mozilla', v: '153.0', sz: 240, lic: 'Libre (MPL-2.0)', dir: 'Mozilla Firefox', exe: 'firefox.exe', tag: 'firefox', url: 'https://www.mozilla.org/fr/firefox/' },
  'TheDocumentFoundation.LibreOffice': { n: 'LibreOffice', pub: 'The Document Foundation', v: '26.2.5', sz: 890, lic: 'Libre (MPL-2.0)', dir: 'LibreOffice\\program', exe: 'soffice.exe', tag: 'libreoffice', url: 'https://fr.libreoffice.org/' },
  'Notepad++.Notepad++': { n: 'Notepad++ (64-bit x64)', pub: 'Notepad++ Team', v: '8.9.1', sz: 18, lic: 'Libre (GPL-3.0)', dir: 'Notepad++', exe: 'notepad++.exe', tag: 'notepad++', url: 'https://notepad-plus-plus.org/' },
  'GIMP.GIMP.3': { n: 'GIMP', pub: 'The GIMP Team', v: '3.2.0', sz: 980, lic: 'Libre (GPL-3.0)', dir: 'GIMP 3\\bin', exe: 'gimp-3.exe', tag: 'gimp', url: 'https://www.gimp.org/' },
  'RARLab.WinRAR': { n: 'WinRAR (64-bit)', pub: 'win.rar GmbH', v: '7.20.0', sz: 9.4, lic: 'Payante (essai de 40 jours)', dir: 'WinRAR', exe: 'WinRAR.exe', tag: 'winrar', url: 'https://www.win-rar.com/' },
  'Adobe.Acrobat.Reader.64-bit': { n: 'Adobe Acrobat Reader (64-bit)', pub: 'Adobe', v: '26.001.20151', sz: 640, lic: 'Propriétaire, gratuite', dir: 'Adobe\\Acrobat DC\\Acrobat', exe: 'Acrobat.exe', tag: 'adobe', url: 'https://get.adobe.com/fr/reader/' },
  'Zoom.Zoom': { n: 'Zoom Workplace (64-bit)', pub: 'Zoom Communications', v: '7.0.5', sz: 310, lic: 'Propriétaire, offre gratuite limitée', dir: 'Zoom\\bin', exe: 'Zoom.exe', tag: 'zoom', url: 'https://zoom.us/' },
  'Aurora.Guichet': { n: 'Guichet Aurora', pub: 'Aurora Sport', v: '4.2.1', sz: 74, lic: 'Interne à Aurora', dir: 'Guichet Aurora', exe: 'Guichet.exe', tag: 'guichet', url: 'https://intranet.aurora-sport.fr/logiciels', src: 'aurora' },
};
// Programmes connus hors du catalogue (présents sur certains postes)
WP.EXTRA = {
  'FastFree.PdfToolbar': { n: 'Super PDF Toolbar', pub: 'FastFree Soft', v: '2.3', sz: 48, lic: 'Inconnue', dir: 'Super PDF Toolbar', exe: 'pdftoolbar.exe', bad: 1 },
  'PixSync.SynchroPhoto': { n: 'SynchroPhoto', pub: 'PixSync', v: '1.9.4', sz: 62, lic: 'Propriétaire, gratuite pour un usage personnel', dir: 'SynchroPhoto', exe: 'SynchroPhoto.exe' },
  'StreamKit.Encodeur': { n: 'Encodeur TV', pub: 'StreamKit', v: '5.0.2', sz: 210, lic: 'Payante, abonnement terminé', dir: 'Encodeur TV', exe: 'EncodeurTV.exe' },
};
const EDGE = { id: 'Microsoft.Edge', n: 'Microsoft Edge', pub: 'Microsoft Corporation', v: '152.0.4100.39', sz: 980, dir: 'Microsoft\\Edge\\Application', exe: 'msedge.exe', sys: 1 };
WP.meta = id => WP.REPO[id] || WP.EXTRA[id] || null;
WP.app = (L, id) => L.apps.find(a => low(a.id) === low(id)) || null;
WP.findApp = (L, q) => L.apps.find(a => [a.id, a.n].some(x => low(x) === low(q))) || L.apps.find(a => low((WP.meta(a.id) || {}).tag) === low(q)) || null;
WP.install = (L, id, v) => { // sans contrôle de droits : mise en place du programme (utilisé aussi pour préparer un poste)
  const m = WP.meta(id); const a = WP.app(L, id) || (L.apps.push({ id }), L.apps[L.apps.length - 1]); Object.assign(a, { id, n: m.n, pub: m.pub, v: v || m.v, sz: m.sz, dir: m.dir, exe: m.exe, at: L.now });
  let d = WP.node(L, 'C:\\Program Files'); for (const x of m.dir.split('\\')) { if (!d.k[low(x)]) d.k[low(x)] = dir(x, L.now); d = d.k[low(x)]; } d.k[low(m.exe)] = { n: m.exe, s: Math.round(m.sz * 260000), m: L.now, app: id }; return a;
};
WP.setup = (L, tok, id, v) => { if (!tok.el) return { err: 'denied' }; step(L); const had = WP.app(L, id); WP.install(L, id, v); WP.logEv(L, 'Application', 'Information', 'MsiInstaller', had ? 1035 : 1033, `Windows Installer a ${had ? 'reconfiguré' : 'installé'} le produit. Nom du produit : ${WP.meta(id).n}. Version du produit : ${WP.app(L, id).v}. Fabricant : ${WP.meta(id).pub}. Réussite ou état d'erreur de l'installation : 0.`); WP.ev(L, 'install', { id, v: WP.app(L, id).v, u: tok.u }); return { ok: true }; };
WP.uninstall = (L, tok, id) => {
  if (!tok.el) return { err: 'denied' }; const a = WP.app(L, id); if (!a) return { err: 'noapp' }; if (a.sys) return { err: 'builtin' };
  L.apps = L.apps.filter(x => x !== a); const top = a.dir.split('\\')[0]; delete WP.node(L, 'C:\\Program Files').k[low(top)];
  L.procs = L.procs.filter(p => low(p.n) !== low(a.exe)); L.startup.filter(s => s.app === a.id).forEach(s => { const n = WP.node(L, WP.STARTUP); delete n.k[low(s.file)]; }); L.startup = L.startup.filter(s => s.app !== a.id);
  step(L); WP.logEv(L, 'Application', 'Information', 'MsiInstaller', 1034, `Windows Installer a supprimé le produit. Nom du produit : ${a.n}. Version du produit : ${a.v}. Réussite ou état d'erreur de la suppression : 0.`); WP.ev(L, 'uninstall', { id: a.id, u: tok.u }); return { ok: true, a };
};
WP.vcmp = (a, b) => { const x = String(a).split('.'), y = String(b).split('.'); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (parseInt(x[i], 10) || 0) - (parseInt(y[i], 10) || 0); if (d) return d < 0 ? -1 : 1; } return 0; };
WP.outdated = L => L.apps.filter(a => WP.REPO[a.id] && WP.vcmp(a.v, WP.REPO[a.id].v) < 0);
// Lance un programme installé ; une version connue pour planter écrit l'erreur 1000 dans le journal Application
WP.run = (L, tok, id) => {
  const a = WP.app(L, id); if (!a) return { err: 'noapp' }; step(L);
  if (L.broken[a.id] && WP.vcmp(a.v, L.broken[a.id]) <= 0) { WP.crash(L, a); WP.ev(L, 'crash', { id: a.id, u: tok.u }); return { err: 'crash', a }; }
  if (!L.procs.some(p => low(p.n) === low(a.exe))) L.procs.push({ pid: WP.pid(L), n: a.exe, app: a.n, u: tok.u, cpu: 1, mem: 182000, disk: 0 });
  WP.ev(L, 'run', { id: a.id, u: tok.u, v: a.v }); return { ok: true, a };
};
WP.crash = (L, a, at) => WP.logEv(L, 'Application', 'Erreur', 'Application Error', 1000, `Nom de l'application défaillante : ${a.exe}, version : ${a.v}.0, horodatage : 0x66c1f0a2\nNom du module défaillant : ${a.exe}, version : ${a.v}.0, horodatage : 0x66c1f0a2\nCode d'exception : 0xc0000005\nChemin d'accès de l'application défaillante : C:\\Program Files\\${a.dir}\\${a.exe}`, at);

// ===================================================================== processus, démarrage, services, impression
WP.STARTUP = 'C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\StartUp';
WP.SPOOL = 'C:\\Windows\\System32\\spool\\PRINTERS';
WP.CRITICAL = ['system', 'system idle process', 'csrss.exe', 'wininit.exe', 'services.exe', 'lsass.exe', 'smss.exe'];
WP.pid = L => { L.lastPid = (L.lastPid || 5200) + 4 * (3 + (L.lastPid || 7) % 9); return L.lastPid; };
const BASEP = [[0, 'System Idle Process', '', 0, 8], [4, 'System', 'Système', .3, 148], [612, 'csrss.exe', 'Processus d\'exécution client-serveur', 0, 6120], [704, 'wininit.exe', 'Application de démarrage de Windows', 0, 7300], [780, 'services.exe', 'Applications Services et Contrôleur', .1, 11200], [796, 'lsass.exe', 'Local Security Authority Process', .1, 21400], [1012, 'svchost.exe', 'Hôte de service : lanceur de processus serveur DCOM', .2, 34800], [1356, 'svchost.exe', 'Hôte de service : client DHCP', 0, 12600], [2240, 'MsMpEng.exe', 'Antimalware Service Executable', 1.2, 214000]];
const USERP = [[4120, 'dwm.exe', 'Gestionnaire de fenêtres du Bureau', .6, 98000], [4388, 'explorer.exe', 'Explorateur Windows', .5, 142000], [4796, 'SearchHost.exe', 'Recherche', 0, 121000]];
WP.bootProcs = L => {
  L.procs = [...BASEP.map(([pid, n, app, cpu, mem]) => ({ pid, n, app, cpu, mem, disk: 0, u: 'Système', ses: 'Services' })), ...USERP.map(([pid, n, app, cpu, mem]) => ({ pid, n, app, cpu, mem, disk: 0, u: L.user }))];
  L.lastPid = 5200; spoolProc(L);
  L.startup.filter(s => s.on && WP.node(L, WP.join(WP.STARTUP, s.file))).forEach(s => L.procs.push({ pid: WP.pid(L), n: s.exe, app: s.n, u: L.user, cpu: s.cpu || 1, mem: s.mem || 60000, disk: s.disk || 0 }));
};
const spoolProc = L => { L.procs = L.procs.filter(p => p.n !== 'spoolsv.exe'); if (L.svcs.spooler.st === 'run') L.procs.push({ pid: 1876 + 8 * (L.boots || 0), n: 'spoolsv.exe', app: 'Application sous-système spouleur', cpu: 0, mem: 14800, disk: 0, u: 'Système', ses: 'Services' }); };
WP.load = L => { const c = L.procs.reduce((a, p) => a + p.cpu, 0), m = L.procs.reduce((a, p) => a + p.mem, 0) + 1900000, d = L.procs.reduce((a, p) => a + (p.disk || 0), 0); return { cpu: Math.min(100, Math.round(c + 1)), mem: Math.min(98, Math.round(m / (L.ram * 1048576) * 100)), disk: Math.min(100, Math.round(d + 1)), used: m }; };
WP.kill = (L, tok, pid, force) => {
  const p = L.procs.find(x => x.pid === pid); if (!p) return { err: 'noproc' }; if (WP.CRITICAL.includes(low(p.n))) return { err: 'critical', p };
  if (low(p.u) !== low(tok.u) && !tok.el) return { err: 'denied', p }; if (p.stuck && !force) return { err: 'stuck', p };
  L.procs = L.procs.filter(x => x !== p); step(L); WP.ev(L, 'kill', { n: p.n, pid, force: !!force, u: tok.u }); if (p.n === 'spoolsv.exe') L.svcs.spooler.st = 'stop'; return { ok: true, p };
};
WP.addStartup = (L, o) => { const n = WP.node(L, WP.STARTUP); const f = o.n + '.lnk'; n.k[low(f)] = { n: f, s: 1190, m: L.now - 86400000 * 9, c: 'lnk' }; L.startup.push({ on: true, impact: 'Élevé', file: f, ...o }); };
WP.setStartup = (L, tok, f, on) => { const s = L.startup.find(x => x.file === f); if (!s) return { err: 'notfound' }; s.on = on; step(L); WP.ev(L, 'startup', { n: s.n, on, u: tok.u }); return { ok: true }; };
WP.autoruns = L => L.startup.filter(s => s.on && WP.node(L, WP.join(WP.STARTUP, s.file)));
WP.svc = (L, n) => L.svcs[low(n)] || Object.values(L.svcs).find(s => low(s.d) === low(n)) || null;
WP.svcStart = (L, tok, n) => {
  const s = WP.svc(L, n); if (!s) return { err: 'nosvc' }; if (!tok.el) return { err: 'denied', s }; if (s.st === 'run') return { err: 'running', s }; if (s.mode === 'disabled') return { err: 'disabled', s };
  s.st = 'run'; step(L); WP.logEv(L, 'System', 'Information', 'Service Control Manager', 7036, `Le service ${s.d} est entré dans l'état : en cours d'exécution.`); if (s.n === 'spooler') { spoolProc(L); WP.spool(L, true); } WP.ev(L, 'svcstart', { n: s.n, u: tok.u }); return { ok: true, s };
};
WP.svcStop = (L, tok, n) => {
  const s = WP.svc(L, n); if (!s) return { err: 'nosvc' }; if (!tok.el) return { err: 'denied', s }; if (s.st !== 'run') return { err: 'stopped', s }; if (s.vital) return { err: 'vital', s };
  s.st = 'stop'; step(L); WP.logEv(L, 'System', 'Information', 'Service Control Manager', 7036, `Le service ${s.d} est entré dans l'état : arrêté.`); if (s.n === 'spooler') spoolProc(L); WP.ev(L, 'svcstop', { n: s.n, u: tok.u }); return { ok: true, s };
};
WP.svcMode = (L, tok, n, mode) => { const s = WP.svc(L, n); if (!s) return { err: 'nosvc' }; if (!tok.el) return { err: 'denied', s }; s.mode = mode; step(L); WP.ev(L, 'svcmode', { n: s.n, mode, u: tok.u }); return { ok: true, s }; };
// Impression : chaque document en attente est un fichier NNNNN.SPL du dossier du spouleur ; un document bloqué arrête toute la file
WP.addJob = (L, pr, doc, u, { bad = false, pages = 1 } = {}) => { const id = String(++L.jobs).padStart(5, '0'); const d = WP.node(L, WP.SPOOL); d.k[id + '.spl'] = { n: id + '.SPL', s: 41000 + 977 * L.jobs, m: L.now }; d.k[id + '.shd'] = { n: id + '.SHD', s: 5120, m: L.now }; pr.q.push({ id, doc, u, pages, bad: bad ? 1 : 0, at: L.now }); return id; };
WP.spool = (L, fresh) => {
  if (L.svcs.spooler.st !== 'run') return; const d = WP.node(L, WP.SPOOL);
  L.printers.forEach(p => {
    if (fresh) p.q = p.q.filter(j => has(d.k, low(j.id) + '.spl'));
    while (p.q.length && !p.q[0].bad) { const j = p.q.shift(); delete d.k[j.id + '.spl']; delete d.k[j.id + '.shd']; L.printed.push(j.doc); WP.ev(L, 'print', { doc: j.doc, p: p.n }); }
  });
};
WP.print = (L, tok, doc, name) => {
  const p = L.printers.find(x => name ? x.n === name : x.def) || L.printers[0]; if (!p) return { err: 'noprinter' }; if (L.svcs.spooler.st !== 'run') return { err: 'nospool', p };
  step(L); WP.addJob(L, p, doc, tok.u); WP.spool(L); return p.q.length ? { err: 'queued', p } : { ok: true, p };
};
WP.printState = (L, p) => L.svcs.spooler.st !== 'run' ? 'Hors connexion' : p.q.length && p.q[0].bad ? 'Erreur' : p.q.length ? `${p.q.length} document(s) en attente` : 'Prête';
WP.reboot = (L, tok) => {
  L.boots = (L.boots || 0) + 1; WP.logEv(L, 'System', 'Information', 'User32', 1074, `Le processus C:\\Windows\\System32\\shutdown.exe (${L.host}) a initié le redémarrage de l'ordinateur ${L.host} pour l'utilisateur ${L.host}\\${tok.u}.`); L.now += 95000;
  WP.logEv(L, 'System', 'Information', 'EventLog', 6005, 'Le service d\'enregistrement d\'événement a démarré.');
  Object.values(L.svcs).forEach(s => { s.st = s.mode === 'auto' ? 'run' : 'stop'; }); WP.bootProcs(L); WP.spool(L, true); L.ui.wins = []; L.ui.route = 'bureau'; WP.ev(L, 'reboot', { u: tok.u, auto: WP.autoruns(L).map(s => s.n) });
};
WP.updates = (L, tok) => { L.upd.filter(u => !u.done).forEach(u => { u.done = 1; u.at = L.now; }); step(L); WP.logEv(L, 'System', 'Information', 'WindowsUpdateClient', 19, 'Installation réussie : Windows a installé la mise à jour suivante.'); WP.ev(L, 'updates', { u: tok.u }); };

// ===================================================================== poste de base
const SVCS = {
  spooler: ['Spouleur d\'impression', 'auto', 'Ce service met en attente les travaux d\'impression et gère l\'interaction avec l\'imprimante. Si vous désactivez ce service, vous ne pourrez plus imprimer ni voir vos imprimantes.', 'C:\\Windows\\System32\\spoolsv.exe'],
  wuauserv: ['Windows Update', 'demand', 'Active la détection, le téléchargement et l\'installation des mises à jour de Windows et d\'autres programmes.', 'C:\\Windows\\system32\\svchost.exe -k netsvcs -p'],
  eventlog: ['Journal d\'événements Windows', 'auto', 'Ce service gère les événements et les journaux d\'événements.', 'C:\\Windows\\System32\\svchost.exe -k LocalServiceNetworkRestricted -p', 1],
  dhcp: ['Client DHCP', 'auto', 'Inscrit et met à jour les adresses IP et les enregistrements DNS pour cet ordinateur.', 'C:\\Windows\\system32\\svchost.exe -k LocalServiceNetworkRestricted -p', 1],
  windefend: ['Service antivirus Microsoft Defender', 'auto', 'Protège les utilisateurs contre les programmes malveillants et autres logiciels potentiellement indésirables.', 'C:\\ProgramData\\Microsoft\\Windows Defender\\Platform\\MsMpEng.exe', 1],
  w32time: ['Temps Windows', 'demand', 'Conserve la synchronisation de la date et de l\'heure sur tous les clients et serveurs du réseau.', 'C:\\Windows\\system32\\svchost.exe -k LocalService'],
  audiosrv: ['Audio Windows', 'auto', 'Gère les périphériques audio pour les programmes Windows.', 'C:\\Windows\\System32\\svchost.exe -k LocalServiceNetworkRestricted -p'],
  themes: ['Thèmes', 'auto', 'Permet à l\'utilisateur de gérer les thèmes.', 'C:\\Windows\\System32\\svchost.exe -k netsvcs -p'],
  bits: ['Service de transfert intelligent en arrière-plan', 'demand', 'Transfère des fichiers en arrière-plan à l\'aide de la bande passante réseau inactive.', 'C:\\Windows\\System32\\svchost.exe -k netsvcs -p'],
};
WP.CR = 'Fait : \nPourquoi : \nVérifié : \n';
// o = { host, user, now, ram, routers } ; le poste est hors domaine, avec un compte de maintenance « support »
WP.world = (o = {}) => {
  const now = o.now || WP.at(2026, 9, 17, 8, 40), old = now - 86400000 * 120, user = o.user || 'support';
  const L = { host: o.host || 'PC-LABO', user, now, ram: o.ram || 8, terms: o.routers || {}, fs: {}, bin: [], users: {}, groups: {}, pol: { min: 12, cx: true, max: 180, lock: 10 }, procs: [], svcs: {}, apps: [], broken: {}, startup: [], printers: [], jobs: 11, printed: [], log: { System: [], Application: [] }, set: { ext: false, hid: false, dark: false, tz: 'Paris', auto: true }, upd: [], ev: [], R: {}, ui: { route: 'bureau', wins: [], n: 0 } };
  L.fs['c:'] = { label: '', name: 'Disque local', ntfs: true, serial: '3A5F-91C2', total: 255e9, free: 121803456512, root: dir('C:', old) };
  const c = L.fs['c:'].root; c.acl = { i: false, a: [['Administrateurs', 'F'], ['Système', 'F'], ['Utilisateurs', 'RX'], ['Utilisateurs authentifiés', 'M']] };
  const SYS = [['Système', 'F'], ['Administrateurs', 'F'], ['Utilisateurs', 'RX']];
  WP.fill(L, c, { 'Program Files/': {}, 'ProgramData/': { 'Microsoft/': { 'Windows/': { 'Start Menu/': { 'Programs/': { 'StartUp/': {} } } } } }, 'Users/': { 'Public/': { 'Documents/': {}, 'Desktop/': {} } },
    'Windows/': { 'explorer.exe': { s: 5820000, tool: 'explorer' }, 'notepad.exe': { s: 360448, tool: 'notepad' }, 'System32/': { 'cmd.exe': { s: 331776, tool: 'cmd' }, 'eventvwr.exe': { s: 98304, tool: 'events' }, 'Taskmgr.exe': { s: 6500000, tool: 'taskmgr' }, 'spoolsv.exe': 962560, 'kernel32.dll': 836000, 'config/': {}, 'drivers/': { 'etc/': { 'hosts': '# Copyright (c) 1993-2009 Microsoft Corp.\n#\n# Ceci est un exemple de fichier HOSTS.\n' } }, 'spool/': { 'PRINTERS/': {} } } } }, old);
  c.k.programdata.h = 1; ['program files', 'windows', 'programdata'].forEach(k => { c.k[k].acl = { i: false, a: SYS.map(x => x.slice()) }; });
  c.k.users.acl = { i: false, a: [...SYS.map(x => x.slice()), ['Tout le monde', 'RX']] }; c.k.users.k.public.acl = { i: false, a: [['Système', 'F'], ['Administrateurs', 'F'], ['Utilisateurs', 'M']] }; c.k.users.k.public.k.desktop.acl = { i: false, a: SYS.map(x => x.slice()) };
  WP.node(L, WP.SPOOL).acl = { i: false, a: [['Système', 'F'], ['Administrateurs', 'F']] };
  for (const [n, d, desc] of [['Administrateurs', 'Les membres du groupe Administrateurs disposent d\'un accès complet et illimité à l\'ordinateur et au domaine'], ['Utilisateurs', 'Les utilisateurs ne peuvent pas effectuer de modifications accidentelles ou intentionnelles à l\'échelle du système ; par ailleurs, ils peuvent exécuter la plupart des applications'], ['Invités', 'Les membres du groupe Invités disposent par défaut du même accès que les membres du groupe Utilisateurs, à l\'exception du compte Invité qui dispose d\'autorisations restreintes'], ['Utilisateurs du Bureau à distance', 'Les membres de ce groupe disposent des droits nécessaires pour ouvrir une session à distance']]) L.groups[low(n)] = { n, desc: d || desc, m: [], sys: 1 };
  const acc = (n, x) => { L.users[low(n)] = { n, full: '', desc: '', on: true, pw: '', set: old, chg: false, never: false, ...x }; };
  acc('Administrateur', { on: false, desc: 'Compte d\'utilisateur d\'administration' }); acc('Invité', { on: false, desc: 'Compte d\'utilisateur invité' }); acc('DefaultAccount', { on: false, desc: 'Compte utilisateur géré par le système.' }); acc('WDAGUtilityAccount', { on: false, desc: 'Compte d\'utilisateur géré et utilisé par le système pour les scénarios Windows Defender Application Guard.' });
  acc('support', { full: 'Service informatique', desc: 'Compte de maintenance du centre de services', pw: 'Aurora-Labo26', last: now - 7200000 });
  L.groups.administrateurs.m.push('Administrateur', 'support'); L.groups['invités'].m.push('Invité'); L.groups.utilisateurs.m.push('support');
  WP.profile(L, 'support', { 'Desktop/': { 'Compte-rendu.txt': WP.CR } });
  for (const [k, [d, mode, desc, exe, vital]] of Object.entries(SVCS)) L.svcs[k] = { n: k, d, mode, st: mode === 'auto' || k === 'w32time' ? 'run' : 'stop', desc, exe, ...(vital ? { vital: 1 } : {}) };
  L.apps.push({ ...EDGE, at: old }); WP.install(L, 'TheDocumentFoundation.LibreOffice'); WP.install(L, 'Mozilla.Firefox.fr'); L.apps.forEach(a => { a.at = old; });
  L.printers.push({ n: 'HP LaserJet Accueil', def: true, q: [], where: 'Accueil, siège' }, { n: 'Microsoft Print to PDF', q: [], where: '' });
  L.upd = [{ n: '2026-09 Mise à jour cumulative pour Windows 11 Version 25H2 (x64)', kind: 'Mise à jour de qualité' }, { n: 'Mise à jour de la plateforme antivirus Microsoft Defender', kind: 'Mise à jour de définitions' }];
  const h = 3600000;
  WP.logEv(L, 'System', 'Information', 'EventLog', 6006, 'Le service d\'enregistrement d\'événement a été arrêté.', now - 15 * h); WP.logEv(L, 'System', 'Information', 'EventLog', 6005, 'Le service d\'enregistrement d\'événement a démarré.', now - h);
  WP.logEv(L, 'System', 'Information', 'Kernel-General', 12, `Le système d'exploitation a démarré à l'heure du système ${WP.date(now - h)} ${WP.time(now - h)}.`, now - h); WP.logEv(L, 'System', 'Avertissement', 'DNS Client Events', 1014, 'La résolution du nom intranet.aurora-sport.fr a expiré, car aucun des serveurs DNS configurés n\'a répondu.', now - h + 60000);
  WP.logEv(L, 'Application', 'Information', 'SecurityCenter', 15, 'L\'état de Microsoft Defender Antivirus a été correctement mis à jour sur SECURITY_PRODUCT_STATE_ON.', now - h + 90000); WP.logEv(L, 'Application', 'Information', 'Microsoft-Windows-Search', 1003, 'Le service Windows Search a démarré.', now - h + 200000);
  WP.bootProcs(L); return L;
};
// Ajoute un compte existant (avec son profil) à la préparation d'un poste
WP.person = (L, n, full, o = {}) => { L.users[low(n)] = { n, full, desc: o.desc || '', on: o.on !== false, pw: o.pw || 'Billets-2026!', set: L.now - 86400000 * 40, chg: false, never: false, last: o.last || L.now - 86400000 }; L.groups.utilisateurs.m.push(n); if (o.admin) L.groups.administrateurs.m.push(n); if (o.home !== false) WP.profile(L, n, o.files || {}); };
WP.usb = (L, spec = {}, label = 'CLE-AURORA') => { L.fs['d:'] = { label, name: label, ntfs: false, serial: '7E21-0B4D', total: 16e9, free: 15120334848, usb: 1, root: WP.fill(L, dir('D:', L.now), spec, L.now) }; };
// Le compte rendu contient-il ses trois lignes remplies ? (au moins 12 caractères utiles chacune)
WP.report = (L, p) => { const n = WP.node(L, p); const t = n && has(n, 'x') ? n.x : ''; return ['fait', 'pourquoi', 'v[ée]rifi[ée]'].every(k => new RegExp('^\\s*"?' + k + '\\s*:\\s*\\S.{11,}', 'im').test(t)); };
// Aides en clair, affichées à côté du message d'origine de Windows
WP.TIPS = {
  denied: 'ton compte n\'a pas le droit de faire cette action ici. Elle demande peut-être une fenêtre « administrateur ».', notfound: 'ce nom n\'existe pas dans ce dossier. Vérifie l\'orthographe et l\'extension avec dir.', nopath: 'un des dossiers du chemin n\'existe pas. Avance dossier par dossier avec cd et dir.',
  exists: 'il y a déjà un élément de ce nom à cet endroit.', space: 'Un nom qui contient une espace s\'écrit entre guillemets : "Mon dossier".', policy: 'la règle d\'Aurora demande au moins 12 caractères, avec trois sortes parmi minuscules, majuscules, chiffres et signes, sans le nom du compte.',
};
})(typeof window !== 'undefined' ? window : globalThis);

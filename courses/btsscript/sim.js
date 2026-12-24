/* Uptime · Premiers scripts d'administration (BTS SIO SISR) — simulateur, partie 1 : bash et les fichiers de srv-outils (sans DOM).
   Copie adaptée du moteur du cours « btslinux » : fichiers en mémoire, comptes et droits, commandes de texte, aide.
   Ajouts propres aux scripts : numéros de ligne dans les erreurs, case, (( )), [[ ]], IFS, set -u et set -x, bash -n, saisie dans un script,
   trace pas à pas. Exposé sous window.BSX.SH ; la suite (journal, services, cron, machine) est dans sim-linux.js. */
(function (G) {
'use strict';
G.BSX = G.BSX || {};
const X = G.BSX.SH = {};
const onWrite = () => {};
const jlog = (...a) => X._.jlog(...a); // défini dans engine.js

// ===================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const pad = (s, n) => { s = String(s); return s.length >= n ? s : s + ' '.repeat(n - s.length); };
const lpad = (s, n) => { s = String(s); return s.length >= n ? s : ' '.repeat(n - s.length) + s; };
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const fakeB64 = (seed, n) => { let h = hash(seed), o = ''; for (let i = 0; i < n; i++) { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h = (h + i * 2654435761) >>> 0; o += B64[h % 64]; } return o; };
const hex = (seed, n) => { let h = hash(seed), o = ''; for (let i = 0; i < n; i++) { h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0; o += (h % 16).toString(16); } return o; };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const TZ = 3600e3; // Europe/Paris en hiver (CET, UTC+1)
const loc = t => new Date(t + TZ);
const p2 = n => String(n).padStart(2, '0');
const fmt = {
  date: t => { const d = loc(t); return `${DAY[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${lpad(d.getUTCDate(), 2)} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())} CET ${d.getUTCFullYear()}` },
  iso: t => { const d = loc(t); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}` },
  isot: t => { const d = loc(t); return `${fmt.iso(t)} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}` },
  hm: t => { const d = loc(t); return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}` },
  hms: t => { const d = loc(t); return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}` },
  jr: t => { const d = loc(t); return `${MON[d.getUTCMonth()]} ${p2(d.getUTCDate())} ${fmt.hms(t)}` },
  ls: (t, now) => { const d = loc(t); return `${MON[d.getUTCMonth()]} ${lpad(d.getUTCDate(), 2)} ${now - t > 182 * 864e5 || t > now + 3600e3 ? ' ' + d.getUTCFullYear() : fmt.hm(t)}` },
  sys: t => { const d = loc(t); return `${DAY[d.getUTCDay()]} ${fmt.iso(t)} ${fmt.hms(t)} CET` },
  ago: ms => { const s = Math.max(0, Math.round(ms / 1000)); if (s < 60) return `${s}s ago`; const m = Math.floor(s / 60); if (m < 60) return `${m}min ${s % 60}s ago`; const h = Math.floor(m / 60); if (h < 24) return `${h}h ${m % 60}min ago`; const d = Math.floor(h / 24); return `${d} day${d > 1 ? 's' : ''} ${h % 24}h ago`; },
  hsize: (b, si) => { const u = ['', 'K', 'M', 'G', 'T']; let i = 0, v = b; while (v >= 1024 && i < 4) { v /= 1024; i++; } if (!i) return String(Math.round(v)); return (v < 10 ? (Math.ceil(v * 10) / 10).toFixed(1) : String(Math.ceil(v))) + u[i]; },
};
const parseSize = s => { const m = /^(\d+(?:\.\d+)?)\s*([kKmMgGtT]?)(i?B?)?$/.exec(String(s).trim()); if (!m) return NaN; return Math.round(+m[1] * ({ '': 1, k: 1024, m: 1048576, g: 1073741824, t: 1099511627776 })[m[2].toLowerCase()]); };
function tzOff(t) { const y = new Date(t).getUTCFullYear(); const lastSun = m => { const e = new Date(Date.UTC(y, m + 1, 0)); return Date.UTC(y, m, e.getUTCDate() - e.getUTCDay(), 1); }; return t >= lastSun(2) && t < lastSun(9) ? '+0200' : '+0100'; } // heure d'été de Paris
X.util = { clone, pad, lpad, hash, fakeB64, hex, fmt, parseSize, loc };

// ===================================================================== chemins et système de fichiers
const norm = (p, cwd) => {
  if (!p.startsWith('/')) p = (cwd || '/') + '/' + p;
  const out = [];
  for (const s of p.split('/')) { if (!s || s === '.') continue; if (s === '..') out.pop(); else out.push(s); }
  return '/' + out.join('/');
};
const dirname = p => { if (p === '/') return '/'; const i = p.lastIndexOf('/'); return i <= 0 ? '/' : p.slice(0, i); };
const basename = p => p === '/' ? '/' : p.slice(p.lastIndexOf('/') + 1);
X.path = { norm, dirname, basename };

// nœud : { t:'f'|'d'|'l', m: mode (bits spéciaux inclus), u: uid, g: gid, c: contenu, sz?: taille virtuelle, mt: date, acl?, to?: cible de lien }
const fsz = n => n.t === 'd' ? 4096 : n.t === 'l' ? (n.to || '').length : n.sz != null ? n.sz : utf8len(n.c || '');
const utf8len = s => { let n = 0; for (const ch of s) { const c = ch.codePointAt(0); n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4; } return n; };
// résout les liens symboliques du chemin (le dernier composant aussi si follow)
function real(H, p, follow = true, depth = 0) {
  if (depth > 12) return null;
  const parts = p.split('/').filter(Boolean); let cur = '/';
  for (let i = 0; i < parts.length; i++) {
    const nx = cur === '/' ? '/' + parts[i] : cur + '/' + parts[i];
    const n = H.fs[nx];
    if (n && n.t === 'l' && (follow || i < parts.length - 1)) {
      const tg = norm(n.to, cur);
      const r = real(H, tg, true, depth + 1); if (r == null) return null;
      cur = r;
    } else cur = nx;
  }
  return cur;
}
const node = (H, p, follow = true) => { const r = real(H, p, follow); return r == null ? null : H.fs[r] || null; };
const kids = (H, d) => { const pre = d === '/' ? '/' : d + '/'; const o = []; for (const k in H.fs) if (k !== d && k.startsWith(pre) && k.indexOf('/', pre.length) < 0) o.push(k.slice(pre.length)); return o.sort(lsCmp); };
const lsCmp = (a, b) => { const A = a.replace(/^\.+/, '').toLowerCase(), B = b.replace(/^\.+/, '').toLowerCase(); return A < B ? -1 : A > B ? 1 : a < b ? -1 : 1; };
const under = (H, d) => { const pre = d === '/' ? '/' : d + '/'; return Object.keys(H.fs).filter(k => k.startsWith(pre)); };
X.fs = { real, node, kids, under, fsz };

// ===================================================================== utilisateurs et groupes (lus dans /etc/passwd et /etc/group)
function pwAll(H) { const n = H.fs['/etc/passwd']; return (n ? n.c : '').split('\n').filter(l => l && !l.startsWith('#')).map(l => { const f = l.split(':'); return { name: f[0], uid: +f[2], gid: +f[3], gecos: f[4] || '', home: f[5] || '/', shell: f[6] || '/bin/sh' }; }); }
function grAll(H) { const n = H.fs['/etc/group']; return (n ? n.c : '').split('\n').filter(l => l && !l.startsWith('#')).map(l => { const f = l.split(':'); return { name: f[0], gid: +f[2], mem: (f[3] || '').split(',').filter(Boolean) }; }); }
const pw = (H, k) => pwAll(H).find(u => typeof k === 'number' ? u.uid === k : u.name === k) || null;
const gr = (H, k) => grAll(H).find(g => typeof k === 'number' ? g.gid === k : g.name === k) || null;
const uname = (H, uid) => { const u = pw(H, uid); return u ? u.name : String(uid); };
const gname = (H, gid) => { const g = gr(H, gid); return g ? g.name : String(gid); };
function gids(H, user) { const u = pw(H, user); if (!u) return []; const s = new Set([u.gid]); for (const g of grAll(H)) if (g.mem.includes(u.name)) s.add(g.gid); return [...s]; }
const isSudoer = (H, user) => { if (user === 'root') return true; const gs = gids(H, user).map(g => gname(H, g)); if (gs.includes('sudo') || gs.includes('admin')) return true; const sd = Object.keys(H.fs).filter(k => k.startsWith('/etc/sudoers.d/')).map(k => H.fs[k].c || '').join('\n') + '\n' + ((H.fs['/etc/sudoers'] || {}).c || ''); return new RegExp('^\\s*' + user.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s+ALL', 'm').test(sd); };
X.users = { pwAll, grAll, pw, gr, uname, gname, gids, isSudoer };

// ===================================================================== droits (rwx et bits spéciaux)
const PERM = { r: 4, w: 2, x: 1 };
function permFor(H, n, user) {
  const u = pw(H, user); if (!u) return 0;
  if (u.uid === n.u) return (n.m >> 6) & 7;
  if (gids(H, user).includes(n.g)) return (n.m >> 3) & 7;
  return n.m & 7;
}
function can(H, user, path, want) {
  if (user === 'root') { if (want !== 'x') return true; const n = node(H, path); return !!n && (n.t === 'd' || (n.m & 0o111) !== 0); }
  const n = node(H, path); if (!n) return false;
  return (permFor(H, n, user) & PERM[want]) === PERM[want];
}
// traverse : x sur chaque répertoire parent
function traverse(H, user, path) {
  if (user === 'root') return true;
  const parts = path.split('/').filter(Boolean); let cur = '';
  for (let i = 0; i < parts.length - 1; i++) { cur += '/' + parts[i]; const r = real(H, cur); if (!r || !H.fs[r]) return true; if (!can(H, user, r, 'x')) return false; }
  return true;
}
X.perm = { can, traverse, permFor };

// ===================================================================== horloge du lab
const T0 = Date.UTC(2027, 2, 15, 8, 12, 5); // lundi 15 mars 2027, 09:12 CET
X.T0 = T0;

// ===================================================================== shell : lexer
const OPCH = '|&;<>()';
function lex(src) {
  src = src.replace(/\\\n/g, '\u0004'); // « \ » en fin de ligne : la commande continue, le numéro de ligne aussi
  const toks = []; let i = 0, st0 = 0, lnAt = 0, ln = 1, dbl = false; const n = src.length; const pendingHere = [];
  toks.push = t => { while (lnAt < st0) { const ch = src[lnAt++]; if (ch === '\n' || ch === '\u0004') ln++; } t.ln = ln; if (t.t === 'nl' || t.t === 'op') dbl = false; return Array.prototype.push.call(toks, t); };
  const incAt = () => { while (lnAt < st0) { const ch = src[lnAt++]; if (ch === '\n' || ch === '\u0004') ln++; } return ln; };
  const incomplete = (r, m) => ({ toks, incomplete: r || true, ln: incAt(), m });
  while (i < n) {
    const c = src[i];
    st0 = i;
    if (c === ' ' || c === '\t' || c === '\u0004') { i++; continue; }
    if (c === '\n') {
      toks.push({ t: 'nl' }); i++;
      // corps des heredocs en attente
      while (pendingHere.length) {
        const h = pendingHere.shift(); const body = [];
        let found = false;
        while (i <= n) {
          if (i >= n) break;
          let e = src.indexOf('\n', i); if (e < 0) e = n;
          let line = src.slice(i, e); i = e + 1;
          const cmp = h.strip ? line.replace(/^\t+/, '') : line;
          if (cmp === h.tag) { found = true; break; }
          body.push(h.strip ? line.replace(/^\t+/, '') : line);
        }
        if (!found) return incomplete('here');
        h.tok.body = body.join('\n').replace(/\u0004/g, h.tok.quoted ? '\\\n' : '') + (body.length ? '\n' : '');
      }
      continue;
    }
    if (c === '#' ) { while (i < n && src[i] !== '\n') i++; continue; }
    // (( … )) : calcul, et for (( … ))
    if (c === '(' && src[i + 1] === '(' && (!toks.length || toks[toks.length - 1].t !== 'w' || /^(then|do|else|elif|if|while|until|for|!)$/.test(toks[toks.length - 1].v))) {
      let j = i + 2, d = 2; while (j < n && d) { if (src[j] === '(') d++; else if (src[j] === ')') d--; j++; }
      if (d) return incomplete('paren', ')'); toks.push({ t: 'w', v: '((', arith: src.slice(i + 2, j - 2) }); i = j; continue;
    }
    // [[ … ]] : &&, || et parenthèses y sont des mots, et l'expression après =~ se lit d'un bloc
    if (dbl) {
      const m2 = /^(&&|\|\||[()<>])/.exec(src.slice(i)); const last = toks[toks.length - 1];
      if (last && last.v === '=~') { const m3 = /^(?:'[^']*'|"[^"]*"|\([^)]*\)|[^\s])+/.exec(src.slice(i)); toks.push({ t: 'w', v: m3[0] }); i += m3[0].length; continue; }
      if (m2) { toks.push({ t: 'w', v: m2[1] }); i += m2[1].length; continue; }
    }
    // opérateurs
    if (/[0-9]/.test(c) && (src[i + 1] === '>' || src[i + 1] === '<') && (i === 0 || /[\s;|&]/.test(src[i - 1]))) {
      let op = c + src[i + 1]; i += 2; if (src[i] === '>' && op[1] === '>') { op += '>'; i++; }
      if (src[i] === '&' && /[0-9-]/.test(src[i + 1] || '')) { op += '&' + src[i + 1]; i += 2; }
      toks.push({ t: 'op', v: op }); continue;
    }
    if (OPCH.includes(c)) {
      const two = src.slice(i, i + 2), three = src.slice(i, i + 3);
      if (three === '<<-') { i += 3; const h = readHereTag(); if (!h) return { toks, err: 'syntax error near unexpected token `newline\'' }; const tok = { t: 'op', v: '<<', tag: h.tag, strip: true, quoted: h.q }; toks.push(tok); pendingHere.push({ tag: h.tag, strip: true, tok }); continue; }
      if (two === '<<' && src[i + 2] !== '<') { i += 2; const h = readHereTag(); if (!h) return { toks, err: 'syntax error near unexpected token `newline\'' }; const tok = { t: 'op', v: '<<', tag: h.tag, quoted: h.q }; toks.push(tok); pendingHere.push({ tag: h.tag, tok }); continue; }
      if (three === '<<<') { toks.push({ t: 'op', v: '<<<' }); i += 3; continue; }
      if (['&&', '||', '>>', ';;', '&>'].includes(two)) { if (two === '&>' && src[i + 2] === '>') { toks.push({ t: 'op', v: '&>>' }); i += 3; continue; } toks.push({ t: 'op', v: two }); i += 2; continue; }
      if (c === '>' && src[i + 1] === '&' && /[0-9]/.test(src[i + 2] || '')) { toks.push({ t: 'op', v: '1>&' + src[i + 2] }); i += 3; continue; }
      if (c === '>' && src[i + 1] === '|') { toks.push({ t: 'op', v: '>' }); i += 2; continue; }
      toks.push({ t: 'op', v: c }); i++; continue;
    }
    // mot
    let w = '';
    while (i < n) {
      const ch = src[i];
      if (ch === '\\') { w += ch + (src[i + 1] || ''); i += 2; continue; }
      if (ch === "'") { const e = src.indexOf("'", i + 1); if (e < 0) return incomplete('quote', "'"); w += src.slice(i, e + 1); i = e + 1; continue; }
      if (ch === '"') { let j = i + 1; let d2 = 0; while (j < n) { if (src[j] === '\\') { j += 2; continue; } if (src[j] === '$' && src[j + 1] === '(') { d2++; j += 2; continue; } if (src[j] === ')' && d2) { d2--; j++; continue; } if (src[j] === '"' && !d2) break; j++; } if (j >= n) return incomplete('quote', '"'); w += src.slice(i, j + 1); i = j + 1; continue; }
      if (ch === '`') { const e = src.indexOf('`', i + 1); if (e < 0) return incomplete('quote'); w += src.slice(i, e + 1); i = e + 1; continue; }
      if (ch === '$' && src[i + 1] === '(') { // $( … ) ou $(( … ))
        let j = i + 2, d = 1; while (j < n && d) { if (src[j] === "'") { const e = src.indexOf("'", j + 1); j = e < 0 ? n : e + 1; continue; } if (src[j] === '(') d++; else if (src[j] === ')') d--; j++; }
        if (d) return incomplete('paren', ')'); w += src.slice(i, j); i = j; continue;
      }
      if (ch === '$' && src[i + 1] === '{') { const e = src.indexOf('}', i); if (e < 0) return incomplete('brace'); w += src.slice(i, e + 1); i = e + 1; continue; }
      if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\u0004' || OPCH.includes(ch)) break;
      w += ch; i++;
    }
    if (w) { toks.push({ t: 'w', v: w }); if (w === '[[') dbl = true; else if (w === ']]') dbl = false; }
  }
  if (pendingHere.length) return incomplete('here');
  return { toks };
  function readHereTag() {
    while (src[i] === ' ' || src[i] === '\t') i++;
    let tag = '', q = false;
    while (i < n && !/[\s;|&<>()]/.test(src[i])) { const ch = src[i]; if (ch === "'" || ch === '"') { q = true; i++; continue; } tag += ch; i++; }
    return tag ? { tag, q } : null;
  }
}

// ===================================================================== shell : parseur
function parse(src) {
  const lx = lex(src); if (lx.err) return { err: lx.err, ln: (lx.toks[lx.toks.length - 1] || {}).ln || 1 }; if (lx.incomplete) return { incomplete: true, why: lx.m, ln: lx.ln };
  const T = lx.toks; let p = 0;
  const peek = () => T[p], next = () => T[p++];
  const isW = (v) => T[p] && T[p].t === 'w' && T[p].v === v;
  const isOp = (v) => T[p] && T[p].t === 'op' && T[p].v === v;
  const skipNl = () => { while (T[p] && (T[p].t === 'nl' || (T[p].t === 'op' && T[p].v === ';'))) p++; };
  const skipNlOnly = () => { while (T[p] && T[p].t === 'nl') p++; };
  class Inc extends Error {}
  class Syn extends Error {}
  const need = () => { if (p >= T.length) throw new Inc(); };
  function list(stop) {
    const items = [];
    skipNl();
    while (p < T.length) {
      if (T[p].t === 'w' && stop && stop.includes(T[p].v)) break;
      if (T[p].t === 'op' && (T[p].v === ')' || T[p].v === ';;') && stop && stop.includes(T[p].v)) break;
      const a = andOr(); items.push(a);
      if (p < T.length && T[p].t === 'op' && T[p].v === '&') { p++; a.bg = true; }
      if (p < T.length && !(T[p].t === 'nl' || (T[p].t === 'op' && T[p].v === ';'))) {
        if (T[p].t === 'w' && stop && stop.includes(T[p].v)) break;
        if (T[p].t === 'op' && (T[p].v === ')' || T[p].v === ';;') && stop && stop.includes(T[p].v)) break;
        throw new Syn(`syntax error near unexpected token \`${T[p].v}'`);
      }
      skipNl();
    }
    if (stop && p >= T.length) throw new Inc();
    return { k: 'list', items };
  }
  function andOr() {
    let a = pipeline();
    while (isOp('&&') || isOp('||')) { const op = next().v; skipNlOnly(); need(); const b = pipeline(); a = { k: 'and', a, op, b }; }
    return a;
  }
  function pipeline() {
    let neg = false; if (isW('!')) { p++; neg = true; }
    const cmds = [command()];
    while (isOp('|')) { p++; skipNlOnly(); need(); cmds.push(command()); }
    return { k: 'pipe', cmds, neg };
  }
  function command() { need(); const ln = peek().ln; const nd = command0(); if (nd && nd.ln == null) nd.ln = ln; return nd; }
  function command0() {
    const t = peek();
    if (t.arith != null) { p++; return withRedir({ k: 'arith', e: t.arith }); }
    if (t.t === 'op' && t.v === '(') { p++; const body = list([')']); if (!isOp(')')) throw new Inc(); p++; return withRedir({ k: 'sub', body }); }
    if (t.t === 'w') {
      if (t.v === 'if') { p++; const clauses = []; let els = null; const cond = list(['then']); if (!isW('then')) throw new Inc(); p++; const body = list(['elif', 'else', 'fi']); clauses.push({ cond, body });
        while (isW('elif')) { p++; const c2 = list(['then']); if (!isW('then')) throw new Inc(); p++; clauses.push({ cond: c2, body: list(['elif', 'else', 'fi']) }); }
        if (isW('else')) { p++; els = list(['fi']); }
        if (!isW('fi')) throw new Inc(); p++; return withRedir({ k: 'if', clauses, els }); }
      if (t.v === 'for' && T[p + 1] && T[p + 1].arith != null) { p++; const h = next().arith.split(';').map(x => x.trim()); if (isOp(';')) p++; skipNl(); if (!isW('do')) { if (p >= T.length) throw new Inc(); throw new Syn(`syntax error near unexpected token \`${T[p].v}'`); } p++; const body = list(['done']); if (!isW('done')) throw new Inc(); p++; return withRedir({ k: 'cfor', h, body }); }
      if (t.v === 'case') { p++; need(); const word = next().v; skipNlOnly(); if (!isW('in')) { need(); throw new Syn(`syntax error near unexpected token \`${T[p].v}'`); } p++; const arms = []; for (;;) { skipNl(); need(); if (isW('esac')) { p++; break; } if (isOp('(')) p++; const pats = [next().v]; while (isOp('|')) { p++; need(); pats.push(next().v); } need(); if (!isOp(')')) throw new Syn(`syntax error near unexpected token \`${T[p].v == null ? 'newline' : T[p].v}'`); p++; const body = list([';;', 'esac']); arms.push({ pats, body }); if (isOp(';;')) p++; } return withRedir({ k: 'case', word, arms }); }
      if (t.v === 'for') { p++; need(); const v = next().v; let items = null; skipNlOnly(); if (isW('in')) { p++; items = []; while (p < T.length && T[p].t === 'w' && T[p].v !== 'do') items.push(next().v); } if (isOp(';')) p++; skipNl(); if (!isW('do')) { if (p >= T.length) throw new Inc(); throw new Syn(`syntax error near unexpected token \`${T[p].v}'`); } p++; const body = list(['done']); if (!isW('done')) throw new Inc(); p++; return withRedir({ k: 'for', v, items, body }); }
      if (t.v === 'while' || t.v === 'until') { p++; const cond = list(['do']); if (!isW('do')) throw new Inc(); p++; const body = list(['done']); if (!isW('done')) throw new Inc(); p++; return withRedir({ k: 'while', cond, body, until: t.v === 'until' }); }
      if (t.v === '{') { p++; const body = list(['}']); if (!isW('}')) throw new Inc(); p++; return withRedir({ k: 'group', body }); }
      if (t.v === 'function') { p++; const name = next().v.replace(/\(\)$/, ''); if (isOp('(')) { p += 2; } skipNlOnly(); need(); const body = command(); return { k: 'func', name, body }; }
      if (['then', 'fi', 'do', 'done', 'else', 'elif', 'esac', '}'].includes(t.v)) throw new Syn(`syntax error near unexpected token \`${t.v}'`);
      if (T[p + 1] && T[p + 1].t === 'op' && T[p + 1].v === '(' && T[p + 2] && T[p + 2].t === 'op' && T[p + 2].v === ')') { const name = t.v; p += 3; skipNlOnly(); need(); const body = command(); return { k: 'func', name, body }; }
    }
    return simple();
  }
  function redirOp(t) { return t && t.t === 'op' && /^(\d?>>?|\d?<|&>>?|<<<?|\d?>&[\d-]|\d>&\d|1>&\d)$/.test(t.v); }
  function withRedir(nd) { nd.redir = []; while (redirOp(peek())) nd.redir.push(readRedir()); return nd; }
  function readRedir() { const op = next(); if (op.v === '<<') return { op: '<<', body: op.body, quoted: op.quoted }; if (/&\d$|&-$/.test(op.v)) return { op: op.v }; need(); const tg = next(); if (tg.t !== 'w') throw new Syn(`syntax error near unexpected token \`${tg.v === undefined ? 'newline' : tg.v}'`); return { op: op.v, target: tg.v }; }
  function simple() {
    const words = [], redir = [], assigns = [];
    while (p < T.length) {
      const t = T[p];
      if (redirOp(t)) { redir.push(readRedir()); continue; }
      if (t.t !== 'w') break;
      if (!words.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(t.v)) { const e = t.v.indexOf('='); assigns.push([t.v.slice(0, e), t.v.slice(e + 1)]); p++; continue; }
      words.push(t.v); p++;
    }
    if (!words.length && !assigns.length && !redir.length) { const t = peek(); throw new Syn(`syntax error near unexpected token \`${t ? (t.t === 'nl' ? 'newline' : t.v) : 'newline'}'`); }
    return { k: 'simple', words, redir, assigns };
  }
  try { const l = list(null); if (p < T.length) throw new Syn(`syntax error near unexpected token \`${T[p].v}'`); return { ast: l }; }
  catch (e) { if (e instanceof Inc) return { incomplete: true }; if (e instanceof Syn) return { err: e.message, ln: (T[Math.min(p, T.length - 1)] || {}).ln || 1 }; throw e; }
}
X.parse = parse;
// i++, i--, i+=2, i=3 dans (( )) et $(( )) ; sinon simple calcul
function arithSet(expr, get, set) {
  const parts = expr.split(','); let v = 0;
  for (const e0 of parts) { const e = e0.trim(); if (!e) { v = 0; continue; } let m;
    if ((m = /^([A-Za-z_]\w*)\s*(\+\+|--)$/.exec(e))) { v = +get(m[1]) || 0; set(m[1], String(v + (m[2] === '++' ? 1 : -1))); }
    else if ((m = /^(\+\+|--)\s*([A-Za-z_]\w*)$/.exec(e))) { v = (+get(m[2]) || 0) + (m[1] === '++' ? 1 : -1); set(m[2], String(v)); }
    else if ((m = /^([A-Za-z_]\w*)\s*([-+*/%]?)=(?!=)(.*)$/.exec(e))) { v = arith(m[2] ? `${m[1]}${m[2]}(${m[3]})` : m[3], get); set(m[1], String(v)); }
    else v = arith(e, get); }
  return v;
}

// ===================================================================== shell : arithmétique $(( ))
function arith(expr, get) {
  const s = expr.replace(/\$\{?([A-Za-z_][A-Za-z0-9_]*)\}?/g, (m, v) => String(+get(v) || 0)).replace(/\$\?/g, String(+get('?') || 0));
  let i = 0; const ws = () => { while (s[i] === ' ') i++; };
  const prim = () => { ws(); if (s[i] === '(') { i++; const v = cmp(); ws(); i++; return v; } if (s[i] === '-') { i++; return -prim(); } if (s[i] === '!') { i++; return prim() ? 0 : 1; } let m = /^[0-9]+/.exec(s.slice(i)); if (m) { i += m[0].length; return +m[0]; } m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i)); if (m) { i += m[0].length; return +get(m[0]) || 0; } throw new Error('syntax error in expression (error token is "' + s.slice(i) + '")'); };
  const mul = () => { let v = prim(); for (;;) { ws(); const c = s[i]; if (c === '*' || c === '/' || c === '%') { i++; const r = prim(); if ((c === '/' || c === '%') && r === 0) throw new Error('division by 0 (error token is "' + s.slice(i - 1).trim() + '")'); v = c === '*' ? v * r : c === '/' ? Math.trunc(v / r) : v % r; } else return v; } };
  const add = () => { let v = mul(); for (;;) { ws(); const c = s[i]; if ((c === '+' || c === '-') && s[i + 1] !== c) { i++; const r = mul(); v = c === '+' ? v + r : v - r; } else return v; } };
  const cmp = () => { let v = add(); for (;;) { ws(); const m = /^(<=|>=|==|!=|<|>|&&|\|\|)/.exec(s.slice(i)); if (!m) return v; i += m[0].length; const r = add(); v = ({ '<=': v <= r, '>=': v >= r, '==': v === r, '!=': v !== r, '<': v < r, '>': v > r, '&&': v && r, '||': v || r })[m[0]] ? 1 : 0; } };
  const v = cmp(); ws(); if (i < s.length) throw new Error('syntax error in expression (error token is "' + s.slice(i) + '")'); return v;
}

// ===================================================================== shell : globbing
const globRe = g => { try { return globRe0(g); } catch (e) { return new RegExp('^' + g.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'); } };
const globRe0 = g => new RegExp('^' + g.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]').replace(/\[!/g, '[^') + '$');
function glob(H, pat, cwd) {
  const abs = pat.startsWith('/'); const parts = pat.split('/').filter(Boolean);
  let cands = [abs ? '/' : cwd];
  for (const part of parts) {
    const nx = [];
    for (const base of cands) {
      if (!/[*?[]/.test(part)) { const p2 = base === '/' ? '/' + part : base + '/' + part; if (node(H, norm(p2), false)) nx.push(p2); continue; }
      const r = real(H, norm(base)); if (!r || !H.fs[r] || H.fs[r].t !== 'd') continue;
      const re = globRe(part);
      for (const k of kids(H, r)) if (re.test(k) && (part.startsWith('.') || !k.startsWith('.'))) nx.push(base === '/' ? '/' + k : base + '/' + k);
    }
    cands = nx;
  }
  if (!abs) { const pre = cwd === '/' ? '/' : cwd + '/'; cands = cands.map(c => c.startsWith(pre) ? c.slice(pre.length) : c); }
  return cands.sort();
}
X.glob = glob;

// ===================================================================== shell : interpréteur
class ExitSig { constructor(code) { this.code = code; } }
class BreakSig { constructor(n, cont) { this.n = n; this.cont = cont; } }
const userHome = (H, user) => { const u = pw(H, user); return u ? u.home : '/'; };
function getVar(ctx, v) {
  switch (v) {
    case '?': return String(ctx.last);
    case '#': return String(Math.max(0, ctx.args.length - 1));
    case '@': case '*': return ctx.args.slice(1).join(' ');
    case '$': return String(ctx.pid || 4242);
    case 'SECONDS': return String(ctx.t0 ? Math.max(0, Math.round((ctx.L.now - ctx.t0) / 1000)) : 0);
    case 'RANDOM': return String(Math.floor(Math.random() * 32768));
    case 'PWD': return ctx.cwd;
    case 'HOME': return ctx.vars.HOME != null ? ctx.vars.HOME : userHome(ctx.H, ctx.user);
    case 'USER': case 'LOGNAME': return ctx.vars[v] != null ? ctx.vars[v] : ctx.user;
    case 'HOSTNAME': return ctx.H.name;
    case 'UID': case 'EUID': { const u = pw(ctx.H, ctx.user); return String(u ? u.uid : 0); }
    case 'SHELL': return '/bin/bash';
    case 'PATH': return ctx.vars.PATH != null ? ctx.vars.PATH : ctx.user === 'root' ? '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin' : '/usr/local/bin:/usr/bin:/bin:/usr/local/games:/usr/games';
  }
  if (/^[0-9]$/.test(v)) return ctx.args[+v] != null ? ctx.args[+v] : '';
  return ctx.vars[v] != null ? String(ctx.vars[v]) : '';
}
// set -u : lire une variable jamais remplie arrête le script
const isSet = (ctx, v) => /^[?#@*$!-]$/.test(v) || (/^[0-9]$/.test(v) ? ctx.args[+v] != null : ctx.vars[v] != null || /^(RANDOM|PWD|HOME|USER|LOGNAME|HOSTNAME|UID|EUID|SHELL|PATH|SECONDS|OLDPWD)$/.test(v));
function nun(ctx, v) { if (ctx.vars.__nounset && !isSet(ctx, v)) { ctx.io.err(`bash: ${/^[0-9]$/.test(v) ? '$' : ''}${v}: unbound variable\n`); throw new ExitSig(1); } return getVar(ctx, v); }
function paramExp(ctx, body) {
  let m;
  if ((m = /^#([A-Za-z_][A-Za-z0-9_]*|[0-9@*#?])$/.exec(body))) return String(getVar(ctx, m[1]).length);
  if ((m = /^([A-Za-z_][A-Za-z0-9_]*|[0-9@*#?$])(:?[-=+?])(.*)$/.exec(body))) { const v = getVar(ctx, m[1]); const set = m[2][0] === ':' ? v !== '' : (ctx.vars[m[1]] != null || /^[0-9@*#?$]$/.test(m[1])); const op = m[2].slice(-1); const w = expandStr(ctx, m[3]);
    if (op === '-') return set ? v : w; if (op === '=') { if (!set) ctx.vars[m[1]] = w; return set ? v : w; } if (op === '+') return set ? w : ''; if (op === '?') { if (!set) throw new ShErr(`bash: ${m[1]}: ${w || 'parameter null or not set'}`, 1); return v; } }
  if ((m = /^([A-Za-z_][A-Za-z0-9_]*|[0-9])(%%?|##?)(.*)$/.exec(body))) { const v = getVar(ctx, m[1]); const re = globRe(m[3]).source.slice(1, -1).replace(/\[\^\/\]\*/g, '.*?').replace(/\[\^\/\]/g, '.'); const greedy = m[2].length === 2;
    if (m[2][0] === '%') { for (let i = greedy ? 0 : v.length; greedy ? i <= v.length : i >= 0; greedy ? i++ : i--) if (new RegExp('^' + re + '$').test(v.slice(i))) return v.slice(0, i); return v; }
    for (let i = greedy ? v.length : 0; greedy ? i >= 0 : i <= v.length; greedy ? i-- : i++) if (new RegExp('^' + re + '$').test(v.slice(0, i))) return v.slice(i); return v; }
  if ((m = /^([A-Za-z_][A-Za-z0-9_]*)\/(\/?)(.+?)(?:\/(.*))?$/.exec(body))) { const from = expandStr(ctx, m[3]).replace(/^\$'(.*)'$/, (x, y) => y.replace('\\r', '\r')), to = expandStr(ctx, m[4] || ''); const v = nun(ctx, m[1]); return m[2] ? v.split(from).join(to) : v.replace(from, () => to); }
  if ((m = /^([A-Za-z_][A-Za-z0-9_]*)(\^\^|,,|\^|,)$/.exec(body))) { const v = nun(ctx, m[1]); return m[2] === '^^' ? v.toUpperCase() : m[2] === ',,' ? v.toLowerCase() : (m[2] === '^' ? v.charAt(0).toUpperCase() : v.charAt(0).toLowerCase()) + v.slice(1); }
  if ((m = /^([A-Za-z_][A-Za-z0-9_]*):(\d+)(?::(\d+))?$/.exec(body))) { const v = nun(ctx, m[1]); return m[3] != null ? v.slice(+m[2], +m[2] + +m[3]) : v.slice(+m[2]); }
  if (/^[A-Za-z_][A-Za-z0-9_]*$|^[0-9@*#?$]$/.test(body)) return nun(ctx, body);
  throw new ShErr(`bash: \${${body}}: bad substitution`, 1);
}
class ShErr { constructor(msg, code) { this.msg = msg; this.code = code; } }
function cmdSubst(ctx, src) {
  let out = ''; const sub = Object.assign({}, ctx, { vars: Object.assign({}, ctx.vars), sub: (ctx.sub || 0) + 1, tr: null });
  const io = { out: t => { out += t; }, err: (ctx.io && ctx.io.err) || (() => {}), inp: null };
  const pr = parse(src);
  if (pr.err) { ctx.io.err(`bash: command substitution: line 1: ${pr.err}\n`); ctx.last = 2; return ''; }
  if (pr.incomplete) { ctx.io.err('bash: command substitution: unexpected EOF\n'); return ''; }
  try { ctx.last = runNode(pr.ast, sub, io); } catch (e) { if (e instanceof ExitSig) ctx.last = e.code; else throw e; }
  ctx.subLast = ctx.last;
  return out.replace(/\n+$/, '');
}
// expansion d'une chaîne entre guillemets doubles (ou corps de heredoc)
function expandStr(ctx, s, heredoc) {
  let o = '', i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === '\u0004') { i++; continue; }
    if (c === '\\' && i + 1 < s.length && ('$`"\\\n'.includes(s[i + 1]) || (heredoc && false))) { o += s[i + 1] === '\n' ? '' : s[i + 1]; i += 2; continue; }
    if (c === '$') { const r = dollar(ctx, s, i); o += r.v; i = r.i; continue; }
    if (c === '`') { const e = s.indexOf('`', i + 1); if (e > 0) { o += cmdSubst(ctx, s.slice(i + 1, e)); i = e + 1; continue; } }
    o += c; i++;
  }
  return o;
}
function dollar(ctx, s, i) {
  const n1 = s[i + 1];
  if (n1 === '(' && s[i + 2] === '(') { let d = 2, j = i + 3; while (j < s.length && d) { if (s[j] === '(') d++; else if (s[j] === ')') d--; j++; } const inner = s.slice(i + 3, j - 2); try { return { v: String(arithSet(expandStr(ctx, inner), v => nun(ctx, v), (k, v) => { ctx.vars[k] = v; })), i: j }; } catch (e) { if (e instanceof ExitSig) throw e; throw new ShErr('bash: ' + inner.trim() + ': ' + e.message, 1); } }
  if (n1 === '(') { let d = 1, j = i + 2; while (j < s.length && d) { if (s[j] === "'") { const e = s.indexOf("'", j + 1); j = e < 0 ? s.length : e + 1; continue; } if (s[j] === '(') d++; else if (s[j] === ')') d--; j++; } return { v: cmdSubst(ctx, s.slice(i + 2, j - 1)), i: j }; }
  if (n1 === '{') { const e = s.indexOf('}', i); return { v: paramExp(ctx, s.slice(i + 2, e)), i: e + 1 }; }
  if (n1 === "'") { const e = s.indexOf("'", i + 2); if (e > 0) return { v: s.slice(i + 2, e).replace(/\\r/g, '\r').replace(/\\n/g, '\n').replace(/\\t/g, '\t'), i: e + 1 }; }
  const m = /^([A-Za-z_][A-Za-z0-9_]*|[0-9?#@*$!-])/.exec(s.slice(i + 1));
  if (!m) return { v: '$', i: i + 1 };
  return { v: nun(ctx, m[1]), i: i + 1 + m[1].length };
}
// expansion d'un mot brut → liste de champs (découpage + globbing)
const GL = { '*': '\u0001', '?': '\u0002', '[': '\u0003' }, UNGL = { '\u0001': '*', '\u0002': '?', '\u0003': '[' };
function expandWord(ctx, raw, opt = {}) {
  if (raw === '"$@"') return ctx.args.slice(1);
  if (!opt.noGlob && /\{[^{}\s"'$]*(,|\.\.)[^{}\s"'$]*\}/.test(raw) && !/^["']/.test(raw) && raw[raw.indexOf('{') - 1] !== '$') return braces(raw).flatMap(r => expandWord(ctx, r, opt));
  const fields = [''], present = [false]; let i = 0;
  const add = (t, split) => {
    if (!split) { fields[fields.length - 1] += t; present[present.length - 1] = true; return; }
    const parts = t.split(/[ \t\n]+/);
    parts.forEach((p, k) => { if (k > 0 && (present[present.length - 1] || fields[fields.length - 1])) { fields.push(''); present.push(false); } if (p) { fields[fields.length - 1] += p; present[present.length - 1] = true; } });
  };
  // tilde
  if (raw[0] === '~') { const m = /^~([a-z_][a-z0-9_.-]*)?(?=\/|$)/.exec(raw); if (m) { const h = m[1] ? (pw(ctx.H, m[1]) || {}).home : getVar(ctx, 'HOME'); if (h) { add(h, false); i = m[0].length; } } }
  while (i < raw.length) {
    const c = raw[i];
    if (c === '\\') { add(raw[i + 1] || '', false); i += 2; continue; }
    if (c === '[' && raw.indexOf(']', i + 1) < 0) { add(c, false); i++; continue; }
    if (c === "'") { const e = raw.indexOf("'", i + 1); add(raw.slice(i + 1, e), false); i = e + 1; continue; }
    if (c === '"') { let j = i + 1, d = 0; while (j < raw.length) { if (raw[j] === '\\') { j += 2; continue; } if (raw[j] === '$' && raw[j + 1] === '(') { d++; j += 2; continue; } if (raw[j] === ')' && d) { d--; j++; continue; } if (raw[j] === '"' && !d) break; j++; } add(expandStr(ctx, raw.slice(i + 1, j)), false); i = j + 1; continue; }
    if (c === '$') { const r = dollar(ctx, raw, i); add(r.v, !opt.noSplit); i = r.i; continue; }
    if (c === '`') { const e = raw.indexOf('`', i + 1); add(cmdSubst(ctx, raw.slice(i + 1, e)), !opt.noSplit); i = e + 1; continue; }
    if (!opt.noGlob && GL[c]) { add(GL[c], false); i++; continue; }
    add(c, false); i++;
  }
  let res = fields.filter((f, k) => f !== '' || present[k]);
  if (opt.noGlob) return res;
  const out = [];
  for (const f of res) {
    if (/[\u0001-\u0003]/.test(f)) { const pat = f.replace(/[\u0001-\u0003]/g, ch => UNGL[ch]); const g = glob(ctx.H, pat, ctx.cwd); if (g.length) out.push(...g); else out.push(pat); }
    else out.push(f);
  }
  return out;
}
// accolades : {a,b,c} et {1..5}
function braces(w) { const m = /\{([^{}\s"'$]*)\}/.exec(w); if (!m) return [w]; const pre = w.slice(0, m.index), post = w.slice(m.index + m[0].length); const rg = /^(-?\d+)\.\.(-?\d+)$/.exec(m[1]); let it; if (rg) { it = []; const a = +rg[1], b = +rg[2], z = /^0\d/.test(rg[1]) ? rg[1].length : 0; for (let k = a; a <= b ? k <= b : k >= b; k += a <= b ? 1 : -1) { it.push(String(k).padStart(z, '0')); if (it.length > 999) break; } } else if (m[1].includes(',')) it = m[1].split(','); else return [w]; return it.flatMap(x => braces(pre + x + post)); }
const expandOne = (ctx, raw) => expandWord(ctx, raw, { noSplit: true, noGlob: true }).join(' ');
X.expandWord = expandWord;

// ---------------------------------------------------------------- exécution
function runNode(nd, ctx, io) {
  if (!ctx.io) ctx.io = io;
  switch (nd.k) {
    case 'list': { let c = 0; for (const it of nd.items) { c = runNode(it, ctx, io); ctx.last = c; } return c; }
    case 'and': { let c = runCond(nd.a, ctx, io); ctx.last = c; if ((nd.op === '&&' && c === 0) || (nd.op === '||' && c !== 0)) { c = runNode(nd.b, ctx, io); ctx.last = c; } return c; }
    case 'pipe': {
      if (nd.cmds.length === 1) { const c = runCmd(nd.cmds[0], ctx, io, nd.neg); return nd.neg ? (c ? 0 : 1) : c; }
      let inp = io.inp, c = 0; const codes = [];
      nd.cmds.forEach((cm, k) => { let buf = ''; const last = k === nd.cmds.length - 1; const sio = { out: last ? io.out : (t => { buf += t; }), err: io.err, inp }; c = inSub(ctx, x => runCmd(cm, x, sio, true)); codes.push(c); inp = buf; });
      if (ctx.vars.__pipefail) c = codes.reverse().find(x => x !== 0) || 0;
      return nd.neg ? (c ? 0 : 1) : c;
    }
    default: return runCmd(nd, ctx, io, false);
  }
}
// chaque morceau d'un tuyau tourne dans un sous-shell : ses variables n'en sortent pas
function inSub(ctx, f) { const x = Object.assign({}, ctx, { vars: Object.assign({}, ctx.vars) }); try { return f(x); } catch (e) { if (e instanceof ExitSig) return e.code; throw e; } }
function runCond(nd, ctx, io) { ctx.cond = (ctx.cond || 0) + 1; try { return runNode(nd, ctx, io); } finally { ctx.cond--; } }
function errexit(ctx, code, nd) { if (code !== 0 && ctx.vars.__errexit && !ctx.cond && nd.k === 'simple') throw new ExitSig(code); }
function runCmd(nd, ctx, io, inPipe) {
  let code; if (ctx.fr && nd.ln) ctx.fr.ln = nd.ln;
  if (ctx.L.tick) ctx.L.tick();
  switch (nd.k) {
    case 'simple': code = runSimple(nd, ctx, io, inPipe); break;
    case 'if': code = withRedirs(nd, ctx, io, rio => { for (const cl of nd.clauses) { if (runCond(cl.cond, ctx, rio) === 0) return runNode(cl.body, ctx, rio); } return nd.els ? runNode(nd.els, ctx, rio) : 0; }); break;
    case 'for': code = withRedirs(nd, ctx, io, rio => { let c = 0; const items = nd.items == null ? ctx.args.slice(1) : nd.items.flatMap(w => expandWord(ctx, w)); for (const v of items) { ctx.vars[nd.v] = v; xt(ctx, rio, `for ${nd.v} in ${items.map(qx).join(' ')}`); step(ctx, nd.ln, 'for'); try { c = runNode(nd.body, ctx, rio); } catch (e) { if (e instanceof BreakSig) { if (e.cont) continue; break; } throw e; } } return c; }); break;
    case 'while': code = withRedirs(nd, ctx, io, rio => { let c = 0, guard = 0; for (;;) { if (++guard > 2000) { rio.err('(simulation) boucle interrompue après 2000 tours\n'); return 1; } const t = runCond(nd.cond, ctx, rio); if (nd.until ? t === 0 : t !== 0) break; try { c = runNode(nd.body, ctx, rio); } catch (e) { if (e instanceof BreakSig) { if (e.cont) continue; break; } throw e; } } return c; }); break;
    case 'cfor': code = withRedirs(nd, ctx, io, rio => { const ar = e => arithSet(expandStr(ctx, e), v => getVar(ctx, v), (k, v) => { ctx.vars[k] = v; }); let c = 0, guard = 0; if (nd.h[0]) ar(nd.h[0]); while (!nd.h[1] || ar(nd.h[1])) { if (++guard > 2000) { rio.err('(simulation) boucle interrompue après 2000 tours\n'); return 1; } step(ctx, nd.ln, 'for'); try { c = runNode(nd.body, ctx, rio); } catch (e) { if (!(e instanceof BreakSig)) throw e; if (!e.cont) break; } if (nd.h[2]) ar(nd.h[2]); } return c; }); break;
    case 'arith': { let v = 0; step(ctx, nd.ln, 'calc'); try { v = arithSet(expandStr(ctx, nd.e), v2 => getVar(ctx, v2), (k, x) => { ctx.vars[k] = x; }); code = v ? 0 : 1; } catch (e) { if (e instanceof ExitSig) throw e; io.err(`bash: ((: ${nd.e.trim()} : ${e.message}\n`); code = 1; } break; }
    case 'case': { step(ctx, nd.ln, 'case'); const w = expandOne(ctx, nd.word); xt(ctx, io, `case ${qx(w)} in`); code = withRedirs(nd, ctx, io, rio => { for (const a of nd.arms) if (a.pats.some(p => new RegExp(globRe(expandOne(ctx, p)).source.replace(/\[\^\/\]/g, '[^]')).test(w))) return a.body.items.length ? runNode(a.body, ctx, rio) : 0; return 0; }); break; }
    case 'group': code = withRedirs(nd, ctx, io, rio => runNode(nd.body, ctx, rio)); break;
    case 'sub': { const sub = Object.assign({}, ctx, { vars: Object.assign({}, ctx.vars) }); code = withRedirs(nd, sub, io, rio => { try { return runNode(nd.body, sub, rio); } catch (e) { if (e instanceof ExitSig) return e.code; throw e; } }); break; }
    case 'func': ctx.funcs[nd.name] = nd.body; code = 0; break;
    default: code = 0;
  }
  ctx.last = code;
  if (!inPipe) errexit(ctx, code, nd);
  return code;
}
function withRedirs(nd, ctx, io, f) { if (!nd.redir || !nd.redir.length) return f(io); const r = openRedirs(nd.redir || [], ctx, io); if (r.code != null) return r.code; try { return f(r.io); } finally { r.close(); } }

// redirections : renvoie { io, close } ou { code } en cas d'erreur
function openRedirs(redirs, ctx, io) {
  let nio = { out: io.out, err: io.err, inp: io.inp }; const closers = [];
  for (const r of redirs) {
    if (r.op === '<<') { nio.inp = r.quoted ? r.body : expandStr(ctx, r.body, true); continue; }
    if (r.op === '<<<') { nio.inp = expandOne(ctx, r.target) + '\n'; continue; }
    if (/^(2>&1)$/.test(r.op)) { nio.err = nio.out; continue; }
    if (/^(1>&2|>&2)$/.test(r.op)) { nio.out = nio.err; continue; }
    if (/&-$/.test(r.op)) continue;
    const fl = expandWord(ctx, r.target); if (fl.length !== 1) { io.err(`bash: ${r.target}: ambiguous redirect\n`); return { code: 1 }; }
    const f = fl[0];
    if (r.op === '<' || r.op === '0<') { const rr = readFile(ctx, f); if (rr.err) { io.err(`bash: ${f}: ${rr.err}\n`); return { code: 1 }; } nio.inp = rr.c; nio.tty = false; continue; }
    const app = /^(\d?>>|&>>)$/.test(r.op);
    const w = openWriter(ctx, f, app); if (w.err) { io.err(`bash: ${f}: ${w.err}\n`); return { code: 1 }; }
    if (/^2>/.test(r.op)) nio.err = w.write; else if (/^&>/.test(r.op)) { nio.out = w.write; nio.err = w.write; } else nio.out = w.write;
    closers.push(w.close);
  }
  return { io: nio, close: () => closers.forEach(c => c()) };
}
// lecture d'un fichier pour un utilisateur (erreurs au format coreutils)
function readFile(c, f) {
  const H = c.H, p = norm(f, c.cwd);
  if (p === '/dev/null') return { c: '' };
  if (!traverse(H, c.user, p)) return { err: 'Permission denied' };
  const r = real(H, p); const n = r && H.fs[r];
  if (!n) return { err: 'No such file or directory' };
  if (n.t === 'd') return { err: 'Is a directory', dir: true };
  if (!can(H, c.user, r, 'r')) return { err: 'Permission denied' };
  if (c.S) note(c, 'reads', H.name + ':' + r);
  return { c: n.bin ? binText(n) : (n.c || ''), n, p: r };
}
const binText = n => n.tar ? '\u0000(archive tar compressée)\n' : n.gz ? '\u001f\u008b\b\u0000(données gzip)\n' : '\u007fELF\u0002\u0001\u0001(binaire)\n';
// ouverture en écriture (création avec umask, contrôle d'espace disque)
function openWriter(c, f, app) {
  const H = c.H, p = norm(f, c.cwd);
  if (p === '/dev/null') return { write: () => {}, close: () => {} };
  if (p === '/dev/stderr') return { write: c.io ? c.io.err : (() => {}), close: () => {} };
  if (!traverse(H, c.user, p)) return { err: 'Permission denied' };
  const r = real(H, p) || p; let n = H.fs[r];
  if (n && n.t === 'd') return { err: 'Is a directory' };
  if (!n) { const d = real(H, dirname(r)); if (!d || !H.fs[d]) return { err: 'No such file or directory' }; if (H.fs[d].t !== 'd') return { err: 'Not a directory' }; if (!can(H, c.user, d, 'w') || !can(H, c.user, d, 'x')) return { err: 'Permission denied' }; }
  else if (!can(H, c.user, r, 'w')) return { err: 'Permission denied' };
  if (diskFull(c.L, H, r, c.user)) return { err: 'No space left on device' };
  if (!n) n = mkfile(c, r, '');
  else if (!app) { n.c = ''; delete n.sz; delete n.bin; delete n.tar; delete n.gz; n.mt = c.L.now; }
  let buf = '';
  return { write: t => { buf += t; }, close: () => { n.c = (n.sz != null && app ? '' : (n.c || '')) + buf; if (n.sz != null) n.sz += utf8len(buf); n.mt = c.L.now; onWrite(c, r); } };
}
// création d'un fichier/répertoire : propriétaire, umask, setgid du parent
function mkfile(c, p, content, dir) {
  const H = c.H, u = pw(H, c.user) || { uid: 0, gid: 0 }; const par = H.fs[real(H, dirname(p))] || {};
  const req = dir ? 0o777 : 0o666; const um = c.umask != null ? c.umask : (c.S && c.S.umask != null ? c.S.umask : 0o022);
  const nd = { t: dir ? 'd' : 'f', m: req & ~um, u: u.uid, g: (par.m & 0o2000) ? par.g : u.gid, mt: c.L.now };
  if (!dir) nd.c = content || '';
  if (dir && (par.m & 0o2000)) nd.m |= 0o2000;
  H.fs[p] = nd; return nd;
}

// ---------------------------------------------------------------- trace : set -x, et le « pas à pas » de l'éditeur
const qx = s => s === '' ? "''" : /^[\w@%+=:,.\/-]+$/.test(s) ? s : /[\r\n\t]/.test(s) ? "$'" + s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r/g, '\\r').replace(/\n/g, '\\n').replace(/\t/g, '\\t') + "'" : "'" + s.replace(/'/g, "'\\''") + "'";
const xt = (ctx, io, t) => { if (ctx.vars.__xtrace) io.err('+'.repeat(1 + (ctx.sub || 0)) + ' ' + t + '\n'); };
const shown = vars => { const o = {}; for (const k of Object.keys(vars)) if (!/^(__|HOME$|USER$|LOGNAME$|PATH$|LANG$|TERM$|SHELL$|IFS$|SUDO_)/.test(k) && vars[k] !== undefined) o[k] = String(vars[k]); return o; };
function step(ctx, ln, k) { if (!ctx.tr || ctx.tr.S.length > 1500) return; ctx.tr.S.push({ ln, k, vars: shown(ctx.vars), args: ctx.args.slice(1), out: ctx.tr.len(), last: ctx.last }); }

// ---------------------------------------------------------------- commande simple
function runSimple(nd, ctx, io, inPipe) {
  let argv;
  step(ctx, nd.ln, 'cmd');
  try { argv = []; const cond = nd.words[0] === '[['; for (let k = 0; k < nd.words.length; k++) { const w = nd.words[k]; if (cond && k) argv.push(expandWord(ctx, w, { noSplit: true, noGlob: true })[0] || ''); else argv.push(...expandWord(ctx, w)); } }
  catch (e) { if (e instanceof ShErr) { io.err(e.msg + '\n'); return e.code; } throw e; }
  ctx.subLast = null;
  const assigns = nd.assigns.map(([k, v]) => [k, expandOne(ctx, v)]);
  if (!argv.length) {
    for (const [k, v] of assigns) { if (ctx.ro && ctx.ro[k]) { io.err(`bash: ${k}: readonly variable\n`); return 1; } ctx.vars[k] = v; xt(ctx, io, `${k}=${v === '' ? '' : qx(v)}`); }
    const r = openRedirs(nd.redir, ctx, io); if (r.code != null) return r.code; r.close();
    return ctx.subLast != null ? ctx.subLast : 0;
  }
  xt(ctx, io, argv.map(qx).join(' '));
  const r = openRedirs(nd.redir, ctx, io); if (r.code != null) return r.code;
  const tty = io.tty && r.io.out === io.out;
  const rio = Object.assign({}, r.io, { tty });
  const saved = {}; for (const [k, v] of assigns) { saved[k] = ctx.vars[k]; ctx.vars[k] = v; }
  try {
    const res = dispatch(argv, ctx, rio, { interactive: ctx.interactive && !inPipe && !nd.redir.length });
    if (res && typeof res === 'object' && res.ask) { ctx.pending = res; return 0; }
    if (!nd.redir.some(x => /^(0?<|<<|<<<)$/.test(x.op))) io.inp = rio.inp; // un read dans une boucle avance dans le fichier
    return typeof res === 'number' ? res : 0;
  } catch (e) { if (e instanceof ShErr) { rio.err(e.msg + '\n'); return e.code; } throw e; }
  finally { r.close(); for (const k in saved) { if (saved[k] === undefined) delete ctx.vars[k]; else ctx.vars[k] = saved[k]; } }
}
const PATHDIRS = ['/usr/local/bin', '/usr/bin', '/usr/games', '/usr/local/sbin', '/usr/sbin', '/bin', '/sbin'];
const CMD = {};   // nom → fn(c, args)
const BUILTIN = {}; // commandes internes de bash
X.CMD = CMD; X.BUILTIN = BUILTIN;
function which(H, name, user) { for (const d of PATHDIRS) { if (user && user !== 'root' && d.endsWith('sbin')) continue; const p = d + '/' + name; const n = node(H, p); if (n && n.t === 'f') return real(H, p); } return null; }
function mkc(ctx, io, argv, o) { return { L: ctx.L, H: ctx.H, S: ctx.S, ctx, user: ctx.user, get cwd() { return ctx.cwd; }, set cwd(v) { ctx.cwd = v; }, io, out: io.out, err: io.err, inp: io.inp, tty: !!io.tty, interactive: !!(o && o.interactive), argv, umask: ctx.umask }; }
function dispatch(argv, ctx, io, o = {}) {
  const name = argv[0], args = argv.slice(1);
  const c = mkc(ctx, io, argv, o);
  if (BUILTIN[name]) return BUILTIN[name](c, args);
  if (ctx.funcs[name]) { const sub = Object.assign({}, ctx, { args: [name, ...args] }); try { return runNode(ctx.funcs[name], sub, io); } catch (e) { if (e && e.ret != null) return e.ret; throw e; } }
  if (name.includes('/')) return execPath(c, name, args);
  const bin = which(ctx.H, name, ctx.user);
  if (!bin) return notFound(c, name);
  return execBin(c, bin, name, args);
}
// options refusées : D.ok = lettres courtes acceptées par la commande simulée
function badOpt(D, args) { for (const a of args) { if (a === '--') return null; if (a.startsWith('--')) { const w = a.slice(2).split('=')[0]; if (!(D.long || []).includes(w)) return w; } else if (/^-[A-Za-z]/.test(a)) { for (const ch of a.slice(1)) { if (!D.ok.includes(ch)) return ch; if ((D.val || '').includes(ch)) break; } } } return null; }
const L_help = (c, n) => { const h = c.L.st.helps = c.L.st.helps || []; if (c.S && !h.includes(n)) h.push(n); };
function execBin(c, bin, name, args) {
  const base = basename(bin);
  const fn = CMD[base] || CMD[name];
  const n = c.H.fs[bin];
  if (n && n.script) return runScript(c, bin, args);
  if (!fn) { c.err(`(simulation) ${name} existe sur ce serveur mais n'est pas simulé ici. Tape « help » pour la liste des commandes disponibles.\n`); return 1; }
  c.L.st.cmds[base] = (c.L.st.cmds[base] || 0) + 1;
  const D = X.DOC[base];
  if (D && args.includes('--help') && base !== 'sudo') { c.out(X.helpText(base)); L_help(c, base); return 0; }
  if (D && D.ok != null) { const bad = badOpt(D, args); if (bad) { c.err(`${base}: ${bad.length > 1 ? `unrecognized option '--${bad}'` : `invalid option -- '${bad}'`}\nTry '${base} --help' for more information.\n`); return base === 'ls' || base === 'grep' || base === 'sort' ? 2 : 1; } }
  return fn(c, args);
}
function notFound(c, name) { c.err(`bash: ${/[\r\n]/.test(name) ? qx(name) : name}: command not found\n`); return 127; }
function execPath(c, p, args) {
  const H = c.H, ap = norm(p, c.cwd);
  if (!traverse(H, c.user, ap)) { c.err(`bash: ${p}: Permission denied\n`); return 126; }
  const r = real(H, ap); const n = r && H.fs[r];
  if (!n) { c.err(`bash: ${p}: No such file or directory\n`); return 127; }
  if (n.t === 'd') { c.err(`bash: ${p}: Is a directory\n`); return 126; }
  if (!can(H, c.user, r, 'x')) { c.err(`bash: ${p}: Permission denied\n`); return 126; }
  if (n.bin || !n.script && !/^#!|^\s*[a-zA-Z_]/.test(n.c || '')) { const nm = basename(r); if (CMD[nm]) return execBin(c, r, nm, args); }
  return runScript(c, r, args, p);
}
// exécution d'un script bash (shebang /bin/bash, /bin/sh, /usr/bin/env bash)
function runScript(c, path, args, shown) {
  const H = c.H; shown = shown || path;
  if (!can(H, c.user, path, 'r')) { c.err(`bash: ${shown}: Permission denied\n`); return 126; }
  const src = H.fs[path].c || '';
  if (/^#![^\n]*\r\n/.test(src)) { c.err(`bash: ${shown}: cannot execute: required file not found\n`); return 127; }
  const sb = /^#![ \t]*(\S+)(?:[ \t]+(\S+))?/.exec(src);
  if (sb && !/\/(ba)?sh$/.test(sb[1]) && !(sb[1].endsWith('/env') && /^(ba)?sh$/.test(sb[2] || ''))) { c.err(`(simulation) ${shown} : seuls les scripts bash/sh s'exécutent dans ce simulateur (shebang ${sb[1]}${sb[2] ? ' ' + sb[2] : ''}).\n`); return 126; }
  return noted(c, path, args, () => runSource(c, src, [shown, ...args], shown));
}
const synErr = (src, pr, shown) => {
  if (pr.incomplete) return pr.why ? `${shown}: line ${pr.ln}: unexpected EOF while looking for matching \`${pr.why}'\n` : `${shown}: line ${src.split('\n').length + (src.endsWith('\n') ? 0 : 1)}: syntax error: unexpected end of file\n`;
  const l = src.split('\n')[pr.ln - 1] || ''; return `${shown}: line ${pr.ln}: ${pr.err}\n${shown}: line ${pr.ln}: \`${l}'\n`;
};
X.synErr = synErr;
// chaque exécution d'un script est notée : les objectifs lisent ce qui s'est passé, pas ce qui a été tapé
function noted(c, path, args, f) {
  const o = []; const io0 = c.io; c.io = Object.assign({}, io0, { out: t => { o.push(t); io0.out(t); }, err: t => { o.push(t); io0.err(t); } }); c.out = c.io.out; c.err = c.io.err;
  const rec = { h: c.H.name, u: c.user, p: path, a: args.slice(), t: c.L.now, by: c.L.by || 'main', c: null, o: '' }; const st = c.L.st; (st.runs = st.runs || []).push(rec); if (st.runs.length > 80) st.runs.shift();
  rec.c = f(); rec.o = o.join('').slice(0, 1500); return rec.c;
}
function runSource(c, src, args, shown, opts = {}) {
  const pr = parse(src + (src.endsWith('\n') ? '' : '\n'));
  if (pr.incomplete || pr.err) { c.err(synErr(src, pr, shown)); return 2; }
  if (opts.check) return 0;
  const parent = c.ctx;
  if (opts.same) { const f0 = parent.fr; try { return runNode(pr.ast, parent, c.io); } catch (e) { if (e && e.ret != null) return e.ret; if (e instanceof ShErr) { c.err(e.msg + '\n'); return e.code; } throw e; } finally { parent.fr = f0; } }
  const fr = { ln: 1 }; // ligne en cours : bash l'écrit devant chacune de ses erreurs
  const io = Object.assign({}, c.io, { err: t => c.io.err(t.replace(/^bash: /, `${shown}: line ${fr.ln}: `)) });
  const ctx = { L: c.L, H: c.H, S: c.S, user: c.user, cwd: c.cwd, vars: Object.assign({}, exported(parent), opts.vars), args, funcs: {}, last: 0, interactive: false, umask: parent.umask, pid: 3000 + (c.L.now / 1000 | 0) % 5000, script: shown, fr, t0: c.L.now, tr: opts.tr || null, ask: parent.ask };
  try { return runNode(pr.ast, ctx, io); }
  catch (e) { if (e instanceof ExitSig) return e.code; if (e instanceof ShErr) { io.err(e.msg + '\n'); return e.code; } if (e && e.ret != null) return e.ret; if (e instanceof BreakSig) return 0; throw e; }
}
const exported = ctx => { const o = {}; for (const k of Object.keys(ctx.vars)) if (ctx.exp && ctx.exp[k] || /^(HOME|USER|LOGNAME|PATH|LANG|TERM|SHELL)$/.test(k)) o[k] = ctx.vars[k]; return o; };
X.runSource = runSource;

// ===================================================================== builtins
const B = BUILTIN;
const note = (c, k, v) => { const st = c.L.st; st[k] = st[k] || []; if (!st[k].includes(v)) st[k].push(v); if (st[k].length > 400) st[k].shift(); };
B.cd = (c, a) => {
  if (a.length > 1) { c.err('bash: cd: too many arguments\n'); return 1; }
  let t = a[0]; if (t == null || t === '~') t = getVar(c.ctx, 'HOME'); if (t === '-') t = c.ctx.oldpwd || c.cwd;
  const p = norm(t, c.cwd); const r = real(c.H, p); const n = r && c.H.fs[r];
  if (!n) { c.err(`bash: cd: ${a[0]}: No such file or directory\n`); return 1; }
  if (n.t !== 'd') { c.err(`bash: cd: ${a[0]}: Not a directory\n`); return 1; }
  if (!traverse(c.H, c.user, p) || !can(c.H, c.user, r, 'x')) { c.err(`bash: cd: ${a[0]}: Permission denied\n`); return 1; }
  if (c.S) note(c, 'visits', c.H.name + ':' + r);
  c.ctx.oldpwd = c.cwd; c.cwd = p; if (a[0] === '-') c.out(p + '\n'); return 0;
};
B.pwd = c => { c.out(c.cwd + '\n'); return 0; };
B.echo = (c, a) => { let nl = true, e = false; while (a.length && /^-[neE]+$/.test(a[0])) { const f = a.shift(); if (f.includes('n')) nl = false; if (f.includes('e')) e = true; } let s = a.join(' '); if (e) s = s.replace(/\\r/g, '\r').replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\e/g, '').replace(/\\\\/g, '\\'); c.out(s + (nl ? '\n' : '')); return 0; };
B.printf = (c, a) => {
  if (!a.length) { c.err('printf: usage: printf [-v var] format [arguments]\n'); return 2; }
  const f = a[0]; let args = a.slice(1); let o = '';
  const once = () => { let k = 0; const s = f.replace(/%([-0-9.]*)([sdbfx%])/g, (m, w, t) => { if (t === '%') return '%'; const v = args[k++]; let r = v == null ? (t === 'd' ? '0' : '') : v; if (t === 'd') r = String(parseInt(r, 10) || 0); if (t === 'f') r = (+r || 0).toFixed(/\.(\d+)/.test(w) ? +/\.(\d+)/.exec(w)[1] : 6); if (t === 'x') r = (parseInt(r, 10) || 0).toString(16); if (t === 'b') r = r.replace(/\\n/g, '\n').replace(/\\t/g, '\t'); const wd = parseInt(w, 10); if (wd) r = w.startsWith('-') ? pad(r, Math.abs(wd)) : lpad(r, wd); return r; }); o += s.replace(/\\r/g, '\r').replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\\\/g, '\\'); return k; };
  let used = once(); while (used && args.length > used) { args = args.slice(used); used = once(); }
  c.out(o); return 0;
};
B.true = () => 0; B[':'] = () => 0; B.false = () => 1;
B.export = (c, a) => { c.ctx.exp = c.ctx.exp || {}; if (!a.length || a[0] === '-p') { for (const k of Object.keys(c.ctx.vars).filter(k => !k.startsWith('__')).sort()) c.out(`declare -x ${k}="${c.ctx.vars[k]}"\n`); return 0; } for (const x of a) { const m = /^([A-Za-z_][A-Za-z0-9_]*)(?:=(.*))?$/.exec(x); if (!m) { c.err(`bash: export: \`${x}': not a valid identifier\n`); return 1; } if (m[2] != null) c.ctx.vars[m[1]] = m[2]; c.ctx.exp[m[1]] = 1; } return 0; };
B.unset = (c, a) => { for (const x of a) delete c.ctx.vars[x]; return 0; };
B.local = (c, a) => { for (const x of a) { const m = /^([A-Za-z_][A-Za-z0-9_]*)(?:=(.*))?$/.exec(x); if (m) c.ctx.vars[m[1]] = m[2] || ''; } return 0; };
B.readonly = (c, a) => { c.ctx.ro = c.ctx.ro || {}; for (const x of a) { const m = /^([A-Za-z_][A-Za-z0-9_]*)(?:=(.*))?$/.exec(x); if (m) { if (m[2] != null) c.ctx.vars[m[1]] = m[2]; c.ctx.ro[m[1]] = 1; } } return 0; };
B.set = (c, a) => { if (!a.length) { for (const k of Object.keys(c.ctx.vars).filter(k => !k.startsWith('__')).sort()) c.out(`${k}=${c.ctx.vars[k]}\n`); return 0; } for (let i = 0; i < a.length; i++) { const x = a[i]; const on = x[0] === '-'; if (x === '-o' || x === '+o') { const o = a[++i]; if (o === 'pipefail') c.ctx.vars.__pipefail = on || undefined; if (o === 'errexit') c.ctx.vars.__errexit = on || undefined; if (o === 'nounset') c.ctx.vars.__nounset = on || undefined; if (o === 'xtrace') c.ctx.vars.__xtrace = on || undefined; continue; } if (/^[-+][euxo]+$/.test(x)) { if (x.includes('e')) c.ctx.vars.__errexit = on || undefined; if (x.includes('u')) c.ctx.vars.__nounset = on || undefined; if (x.includes('x')) c.ctx.vars.__xtrace = on || undefined; if (x.includes('o')) { const o = a[++i]; if (o === 'pipefail') c.ctx.vars.__pipefail = on || undefined; } } } for (const k of Object.keys(c.ctx.vars)) if (c.ctx.vars[k] === undefined) delete c.ctx.vars[k]; return 0; };
B.shift = (c, a) => { const n = +(a[0] || 1); c.ctx.args = [c.ctx.args[0], ...c.ctx.args.slice(1 + n)]; return 0; };
B.exit = (c, a) => { const code = a.length ? (parseInt(a[0], 10) & 255) : c.ctx.last; if (c.ctx.top) { c.ctx.exitReq = code; return code; } throw new ExitSig(code); };
B.logout = (c, a) => B.exit(c, a);
B.return = (c, a) => { throw { ret: a.length ? +a[0] : c.ctx.last }; };
B.break = (c, a) => { throw new BreakSig(+(a[0] || 1), false); };
B.continue = (c, a) => { throw new BreakSig(+(a[0] || 1), true); };
B.source = (c, a) => { if (!a.length) { c.err('bash: source: filename argument required\n'); return 2; } const r = readFile(c, a[0]); if (r.err) { c.err(`bash: ${a[0]}: ${r.err}\n`); return 1; } return runSource(c, r.c, c.ctx.args, a[0], { same: true }); };
B['.'] = B.source;
B.read = (c, a) => {
  let raw = false, prompt = '', secret = false; const names = []; for (let i = 0; i < a.length; i++) { if (/^-[rs]+$/.test(a[i])) { if (a[i].includes('r')) raw = true; if (a[i].includes('s')) secret = true; } else if (/^-[rs]*p$/.test(a[i])) { if (a[i].includes('s')) secret = true; if (a[i].includes('r')) raw = true; prompt = a[++i] || ''; } else if (/^-[dntu]$/.test(a[i])) i++; else names.push(a[i]); }
  if (!names.length) names.push('REPLY');
  if (c.inp == null) { // pas de fichier branché : la question va à la personne devant le clavier
    if (c.interactive) return { ask: prompt || ' ', secret, cont: line => { setRead(c, names, line, raw); return 0; } };
    const A = c.ctx.ask; if (!A) { return 1; } if (A.i >= A.given.length) throw new AskSig(prompt || ' ', secret); const v = A.given[A.i++]; if (prompt) c.err(prompt); c.err((secret ? '' : v) + '\n'); setRead(c, names, v, raw); return 0;
  }
  if (c.inp === '') { setRead(c, names, '', raw); return 1; }
  const nl = c.inp.indexOf('\n'); const line = nl < 0 ? c.inp : c.inp.slice(0, nl); c.io.inp = c.inp = nl < 0 ? '' : c.inp.slice(nl + 1); setRead(c, names, line, raw); return nl < 0 ? 1 : 0; // dernière ligne sans retour : lue, mais read répond « fini »
};
class AskSig { constructor(q, secret) { this.q = q; this.secret = secret; } }
X.AskSig = AskSig;
const setRead = (c, names, line, raw) => { if (!raw) line = line.replace(/\\(.)/g, '$1'); const ifs = c.ctx.vars.IFS != null ? c.ctx.vars.IFS : ' \t\n'; const put = (n, v) => { c.ctx.vars[n] = v; };
  if (/^[ \t\n]*$/.test(ifs)) { if (ifs === '') { names.forEach((n, k) => put(n, k ? '' : line)); return; } let r = line.trim(); names.forEach((n, k) => { if (k === names.length - 1) { put(n, r); return; } const m = /^(\S*)\s*([\s\S]*)$/.exec(r); put(n, m[1]); r = m[2]; }); return; }
  let r = line; names.forEach((n, k) => { if (k === names.length - 1) { const last = r.slice(0, -1); put(n, ifs.includes(r.slice(-1)) && r && ![...last].some(ch => ifs.includes(ch)) ? last : r); return; } let j = 0; while (j < r.length && !ifs.includes(r[j])) j++; put(n, r.slice(0, j)); r = r.slice(j + 1); }); };
B.umask = (c, a) => { const cur = c.ctx.umask != null ? c.ctx.umask : 0o022; if (!a.length) { c.out(cur.toString(8).padStart(4, '0') + '\n'); return 0; } if (a[0] === '-S') { const m = ~cur & 0o777; const s = (sh, l) => ['r', 'w', 'x'].filter((_, k) => m & (4 >> k) << sh).join(''); c.out(`u=${s(6)},g=${s(3)},o=${s(0)}\n`); return 0; } if (!/^[0-7]{1,4}$/.test(a[0])) { c.err(`bash: umask: ${a[0]}: octal number out of range\n`); return 1; } c.ctx.umask = parseInt(a[0], 8); if (c.ctx.top && c.S) c.S.cur.umask = c.ctx.umask; return 0; };
B.type = (c, a) => { let code = 0; for (const n of a) { if (B[n]) c.out(`${n} is a shell builtin\n`); else if (c.ctx.funcs[n]) c.out(`${n} is a function\n`); else { const w = which(c.H, n, c.user); if (w) c.out(`${n} is ${w.replace(/^\/usr\/bin/, '/usr/bin')}\n`); else { c.err(`bash: type: ${n}: not found\n`); code = 1; } } } return code; };
B.command = (c, a) => { if (a[0] === '-v') { let code = 0; for (const n of a.slice(1)) { if (B[n]) c.out(n + '\n'); else { const w = which(c.H, n); if (w) c.out(w + '\n'); else code = 1; } } return code; } return dispatch(a, c.ctx, c.io, {}); };
B.history = c => { const h = (c.S && c.S.hist) || []; h.forEach((l, k) => c.out(`${lpad(k + 1, 5)}  ${l}\n`)); return 0; };
B.alias = c => { c.out("alias ls='ls --color=auto'\n"); return 0; };
B.wait = () => 0; B.jobs = () => 0; B.hash = () => 0; B.shopt = () => 0; B.trap = () => 0;
B.test = (c, a) => testExpr(c, a);
B['['] = (c, a) => { if (a[a.length - 1] !== ']') { c.err("bash: [: missing `]'\n"); return 2; } return testExpr(c, a.slice(0, -1)); };
B['[['] = (c, a) => { if (a[a.length - 1] !== ']]') { c.err("bash: syntax error in conditional expression\n"); return 2; } return testExpr(c, a.slice(0, -1).map(x => x === '&&' ? '-a' : x === '||' ? '-o' : x), true); };
function testExpr(c, a, dbl) {
  const H = c.H;
  const un = (op, v) => { const p = norm(v, c.cwd); const n = node(H, p); switch (op) {
    case '-e': case '-a': return !!n; case '-f': return !!n && n.t === 'f'; case '-d': return !!n && n.t === 'd'; case '-s': return !!n && n.t === 'f' && fsz(n) > 0; case '-L': case '-h': { const l = node(H, p, false); return !!l && l.t === 'l'; }
    case '-r': return !!n && can(H, c.user, real(H, p), 'r'); case '-w': return !!n && can(H, c.user, real(H, p), 'w'); case '-x': return !!n && can(H, c.user, real(H, p), 'x');
    case '-z': return v === ''; case '-n': return v !== ''; } return null; };
  const num = v => { if (!/^\s*-?\d+\s*$/.test(v)) throw new ShErr(`bash: [: ${v}: integer expression expected`, 2); return parseInt(v, 10); };
  const bin = (l, op, r) => { switch (op) { case '=': case '==': return dbl ? globRe(r).test(l) || l === r : l === r; case '!=': return l !== r; case '-eq': return num(l) === num(r); case '-ne': return num(l) !== num(r); case '-lt': return num(l) < num(r); case '-le': return num(l) <= num(r); case '-gt': return num(l) > num(r); case '-ge': return num(l) >= num(r); case '=~': return new RegExp(r).test(l); case '<': return l < r; case '>': return l > r; } return null; };
  const ev = t => {
    if (!t.length) return false;
    const oi = t.lastIndexOf('-o'); if (oi > 0) return ev(t.slice(0, oi)) || ev(t.slice(oi + 1));
    const ai = t.lastIndexOf('-a'); if (ai > 0 && t.length > 2) return ev(t.slice(0, ai)) && ev(t.slice(ai + 1));
    if (t[0] === '!') return !ev(t.slice(1));
    if (t[0] === '(' && t[t.length - 1] === ')') return ev(t.slice(1, -1));
    if (t.length === 1) return t[0] !== '';
    if (t.length === 2) { const r = un(t[0], t[1]); if (r === null) throw new ShErr(`bash: [: ${t[0]}: unary operator expected`, 2); return r; }
    if (t.length === 3) { const r = bin(t[0], t[1], t[2]); if (r === null) throw new ShErr(`bash: [: ${t[1]}: binary operator expected`, 2); return r; }
    throw new ShErr('bash: [: too many arguments', 2);
  };
  try { return ev(a) ? 0 : 1; } catch (e) { if (e instanceof ShErr) { c.err(e.msg + '\n'); return 2; } throw e; }
}
B.help = c => { c.out(X.HELP); return 0; };
// ===================================================================== commandes : fichiers
const C = CMD;
// options courtes groupées : -la → l, a ; renvoie { f: Set, args, v: {opt: val} }
function opts(args, withVal = '', longMap = {}) {
  const f = new Set(), v = {}, rest = []; let stop = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (stop || a === '-' || !a.startsWith('-')) { rest.push(a); continue; }
    if (a === '--') { stop = true; continue; }
    if (a.startsWith('--')) { const m = /^--([^=]+)(?:=(.*))?$/.exec(a); const k = longMap[m[1]] || m[1]; if (m[2] != null) v[k] = m[2]; else if (longMap['=' + m[1]]) v[k] = args[++i]; else f.add(k); continue; }
    if (/^-\d+$/.test(a)) { v.n = a.slice(1); continue; }
    for (let k = 1; k < a.length; k++) { const ch = a[k]; if (withVal.includes(ch)) { v[ch] = a.slice(k + 1) || args[++i]; break; } f.add(ch); }
  }
  return { f, v, args: rest };
}
X.opts = opts;
const modeStr = (n, H) => { const t = n.t === 'd' ? 'd' : n.t === 'l' ? 'l' : '-'; const m = n.m; const b = (r, w, x, s, sc) => (m & r ? 'r' : '-') + (m & w ? 'w' : '-') + (m & s ? (m & x ? sc : sc.toUpperCase()) : (m & x ? 'x' : '-'));
  return t + b(0o400, 0o200, 0o100, 0o4000, 's') + b(0o40, 0o20, 0o10, 0o2000, 's') + b(4, 2, 1, 0o1000, 't'); };
X.modeStr = modeStr;
const linksOf = (H, p, n) => n.t === 'd' ? 2 + kids(H, p).filter(k => { const x = H.fs[(p === '/' ? '' : p) + '/' + k]; return x && x.t === 'd'; }).length : 1;
function columns(names, width = 110) {
  if (!names.length) return '';
  const w = Math.max(...names.map(s => s.length)) + 2; const cols = Math.max(1, Math.floor(width / w)); const rows = Math.ceil(names.length / cols);
  const o = []; for (let r = 0; r < rows; r++) { let l = ''; for (let k = 0; k < cols; k++) { const i = k * rows + r; if (i < names.length) l += (k === cols - 1 || i + rows >= names.length) ? names[i] : pad(names[i], w); } o.push(l.trimEnd()); }
  return o.join('\n') + '\n';
}
C.ls = (c, args) => {
  const o = opts(args, '', { all: 'a', 'almost-all': 'A', 'human-readable': 'h', directory: 'd', recursive: 'R', color: 'color' }); const F = o.f; const H = c.H;
  const long = F.has('l') || F.has('n'), all = F.has('a'), almost = F.has('A'), hum = F.has('h');
  const targets = o.args.length ? o.args : ['.']; let code = 0; const files = [], dirs = [];
  for (const t of targets) { const p = norm(t, c.cwd); if (!traverse(H, c.user, p)) { c.err(`ls: cannot access '${t}': Permission denied\n`); code = 2; continue; } const ln = node(H, p, false); const n = node(H, p); if (!ln) { c.err(`ls: cannot access '${t}': No such file or directory\n`); code = 2; continue; } if (n && n.t === 'd' && !F.has('d') && !(ln.t === 'l' && long)) dirs.push([t, p]); else files.push([t, p, ln]); }
  const sortE = arr => { if (F.has('t')) arr.sort((a, b) => b.n.mt - a.n.mt); else if (F.has('S')) arr.sort((a, b) => fsz(b.n) - fsz(a.n)); if (F.has('r')) arr.reverse(); return arr; };
  const sizeS = n => hum ? fmt.hsize(fsz(n)) : String(fsz(n));
  const fmtLong = ents => { const rows = ents.map(e => { const n = e.n; return [modeStr(n), String(linksOf(H, e.p, n)), F.has('n') ? String(n.u) : uname(H, n.u), F.has('n') ? String(n.g) : gname(H, n.g), n.t === 'f' && (n.dev) ? n.dev : sizeS(n), fmt.ls(n.mt, c.L.now), e.name + (n.t === 'l' ? ' -> ' + n.to : '')]; });
    const w = [0, 1, 2, 3, 4].map(k => Math.max(...rows.map(r => r[k].length))); return rows.map(r => `${pad(r[0], w[0])} ${lpad(r[1], w[1])} ${pad(r[2], w[2])} ${pad(r[3], w[3])} ${lpad(r[4], w[4])} ${r[5]} ${r[6]}`).join('\n') + (rows.length ? '\n' : ''); };
  const show = ents => long ? fmtLong(ents) : (c.tty && !F.has('1') ? columns(ents.map(e => e.name)) : ents.map(e => e.name).join('\n') + (ents.length ? '\n' : ''));
  if (files.length) c.out(show(sortE(files.map(([t, p, n]) => ({ name: t, p, n })))));
  const listDir = (t, p, hdr) => {
    const r = real(H, p);
    if (!can(H, c.user, r, 'r')) { c.err(`ls: cannot open directory '${t}': Permission denied\n`); code = 2; return; }
    if (c.S) note(c, 'lists', `${H.name}:${r}:${(all || almost ? 'a' : '') + (long ? 'l' : '')}`);
    let names = kids(H, r); if (!all && !almost) names = names.filter(x => !x.startsWith('.'));
    let ents = names.map(x => ({ name: x, p: (r === '/' ? '' : r) + '/' + x, n: H.fs[(r === '/' ? '' : r) + '/' + x] }));
    if (all) ents = [{ name: '.', p: r, n: H.fs[r] }, { name: '..', p: dirname(r), n: H.fs[dirname(r)] || H.fs[r] }, ...ents];
    if (hdr) c.out(`${t}:\n`);
    if (long) { const tot = ents.reduce((s, e) => s + (e.n.t === 'f' ? Math.ceil(fsz(e.n) / 4096) * 4 : e.n.t === 'd' ? 4 : 0), 0); c.out(`total ${hum ? fmt.hsize(tot * 1024) : tot}\n`); }
    c.out(show(sortE(ents)));
    if (F.has('R')) for (const e of ents) if (e.n.t === 'd' && e.name !== '.' && e.name !== '..') { c.out('\n'); listDir((t === '.' ? '.' : t) + '/' + e.name, e.p, true); }
  };
  dirs.forEach(([t, p], k) => { if (k || files.length) c.out('\n'); listDir(t, p, targets.length > 1 || F.has('R')); });
  return code;
};
C.cat = (c, args) => {
  const o = opts(args); let code = 0; const files = o.args.length ? o.args : ['-']; let buf = '';
  for (const f of files) { if (f === '-') { buf += c.inp || ''; continue; } const r = readFile(c, f); if (r.err) { c.err(`cat: ${f}: ${r.err}\n`); code = 1; continue; } buf += r.c; }
  if (o.f.has('n')) { let k = 0; buf = buf.split('\n').map((l, i, a) => i === a.length - 1 && l === '' ? l : `${lpad(++k, 6)}\t${l}`).join('\n'); }
  if (o.f.has('A')) buf = catA(buf);
  c.out(buf); return code;
};
// cat -A : montre l'invisible. ^M pour un retour Windows, $ en fin de ligne, M-… pour chaque octet d'une lettre accentuée
const catA = t => [...unescape(encodeURIComponent(t))].map(ch => { const b = ch.charCodeAt(0), v = x => x < 32 ? '^' + String.fromCharCode(x + 64) : x === 127 ? '^?' : String.fromCharCode(x); return ch === '\n' ? '$\n' : b > 127 ? 'M-' + v(b - 128) : v(b); }).join('');
C.less = (c, args) => { const f = args.filter(a => !a.startsWith('-')); for (const x of f) { const e = readFile(c, x).err; if (e) { c.err(e === 'Is a directory' ? `${x} is a directory\n` : `${x}: ${e}\n`); return 1; } } if (!f.length && c.inp == null) { c.err('Missing filename ("less --help" for help)\n'); return 1; } const r = C.cat(c, f); if (c.tty) c.out('(simulation : less affiche tout le fichier ; dans un vrai terminal, q pour quitter, / pour chercher)\n'); return r; };
C.more = C.less;
const readIn = (c, f, nm) => { if (f == null || f === '-') return { c: c.inp || '' }; const r = readFile(c, f); if (r.err) c.err(`${nm}: ${r.err === 'Is a directory' ? `error reading '${f}'` : `cannot open '${f}' for reading`}: ${r.err}\n`); return r; };
const lines = s => { const a = s.split('\n'); if (a[a.length - 1] === '') a.pop(); return a; };
C.head = (c, args) => { const o = opts(args, 'nc'); const n = parseInt(o.v.n || 10, 10); let code = 0; const fs2 = o.args.length ? o.args : ['-'];
  fs2.forEach((f, k) => { const r = readIn(c, f, 'head'); if (r.err) { code = 1; return; } if (fs2.length > 1) c.out(`${k ? '\n' : ''}==> ${f} <==\n`); const L2 = lines(r.c); const sel = n < 0 ? L2.slice(0, n) : L2.slice(0, n); if (sel.length) c.out(sel.join('\n') + '\n'); }); return code; };
C.tail = (c, args) => { const o = opts(args, 'n', { follow: 'f' }); let nv = String(o.v.n || 10); const fromStart = nv.startsWith('+'); const n = parseInt(nv, 10); let code = 0; const fs2 = o.args.length ? o.args : ['-'];
  fs2.forEach((f, k) => { const r = readIn(c, f, 'tail'); if (r.err) { code = 1; return; } if (fs2.length > 1) c.out(`${k ? '\n' : ''}==> ${f} <==\n`); const L2 = lines(r.c); const sel = fromStart ? L2.slice(n - 1) : L2.slice(Math.max(0, L2.length - n)); if (sel.length) c.out(sel.join('\n') + '\n'); });
  if (o.f.has('f') || o.f.has('F')) c.err('(simulation : tail -f s\'arrête ici. Sur un vrai serveur, les nouvelles lignes défileraient jusqu\'à Ctrl+C.)\n');
  return code; };
C.wc = (c, args) => { const o = opts(args); const F = o.f; const sel = F.size ? F : new Set(['l', 'w', 'c']); const fs2 = o.args.length ? o.args : [null]; let code = 0; const rows = []; const tot = [0, 0, 0];
  for (const f of fs2) { const r = readIn(c, f, 'wc'); if (r.err) { code = 1; continue; } const s = r.c; const v = [(s.match(/\n/g) || []).length, (s.match(/\S+/g) || []).length, r.n && r.n.sz != null ? r.n.sz : utf8len(s)]; v.forEach((x, k) => tot[k] += x); rows.push([v, f]); }
  if (rows.length > 1) rows.push([tot, 'total']);
  const pick = v => ['l', 'w', 'c'].map((k, i) => sel.has(k) || (k === 'c' && sel.has('m')) ? v[i] : null).filter(x => x != null);
  const w = rows.length === 1 && !rows[0][1] ? 0 : Math.max(...rows.map(r => Math.max(...pick(r[0]).map(x => String(x).length))));
  for (const [v, f] of rows) c.out(pick(v).map(x => rows.length === 1 && pick(v).length === 1 && f == null ? String(x) : lpad(x, Math.max(w, 1))).join(' ') + (f ? ' ' + f : '') + '\n');
  return code; };
// ---------- regex : BRE/ERE POSIX → JS
function posixRe(src, ere, flags) {
  let s = src.replace(/\[\[:(alpha|digit|alnum|space|upper|lower|punct|xdigit|blank):\]\]/g, (m, k) => '[' + ({ alpha: 'A-Za-z', digit: '0-9', alnum: 'A-Za-z0-9', space: '\\s', upper: 'A-Z', lower: 'a-z', punct: '!-/:-@\\[-`{-~', xdigit: '0-9A-Fa-f', blank: ' \\t' })[k] + ']').replace(/\[:(alpha|digit|alnum|space|upper|lower):\]/g, (m, k) => ({ alpha: 'A-Za-z', digit: '0-9', alnum: 'A-Za-z0-9', space: '\\s', upper: 'A-Z', lower: 'a-z' })[k]);
  if (!ere) { let o = ''; for (let i = 0; i < s.length; i++) { const ch = s[i]; if (ch === '\\' && i + 1 < s.length) { const n = s[i + 1]; if ('(){}|+?'.includes(n)) { o += n; i++; continue; } o += ch + n; i++; continue; } if ('(){}|+?'.includes(ch)) { o += '\\' + ch; continue; } o += ch; } s = o; }
  s = s.replace(/\\</g, '\\b').replace(/\\>/g, '\\b');
  try { return new RegExp(s, flags); } catch (e) { return null; }
}
X.posixRe = posixRe;
C.grep = (c, args) => {
  const o = opts(args, 'eABCmf', { 'ignore-case': 'i', 'invert-match': 'v', count: 'c', recursive: 'r', 'line-number': 'n', 'files-with-matches': 'l', quiet: 'q', 'extended-regexp': 'E', 'fixed-strings': 'F', 'only-matching': 'o', 'word-regexp': 'w', color: 'color', 'no-filename': 'h', '=include': 'include' }); const F = o.f; const H = c.H;
  const rest = o.args.slice(); let pat = o.v.e != null ? o.v.e : rest.shift();
  if (pat == null) { c.err('Usage: grep [OPTION]... PATTERNS [FILE]...\nTry \'grep --help\' for more information.\n'); return 2; }
  const ere = F.has('E') || c.argv[0] === 'egrep'; let re;
  if (F.has('F')) re = new RegExp(pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), F.has('i') ? 'i' : '');
  else re = posixRe(F.has('w') ? '\\b(' + pat + ')\\b' : pat, ere || F.has('w'), F.has('i') ? 'i' : '');
  if (!re) { c.err('grep: Unmatched ( or \\(\n'); return 2; }
  const rec = F.has('r') || F.has('R');
  let targets = rest.length ? rest : (rec ? ['.'] : ['-']);
  const files = []; let errs = false;
  for (const t of targets) { if (t === '-') { files.push(['(standard input)', c.inp || '']); continue; } const p = norm(t, c.cwd); const n = node(H, p);
    if (n && n.t === 'd') { if (!rec) { c.err(`grep: ${t}: Is a directory\n`); continue; } const walk = d => { const r = real(H, d); if (!can(H, c.user, r, 'r') || !can(H, c.user, r, 'x')) { c.err(`grep: ${d}: Permission denied\n`); errs = true; return; } for (const k of kids(H, r)) { const cp = (d === '/' ? '' : d) + '/' + k; const kn = H.fs[(r === '/' ? '' : r) + '/' + k]; if (!kn) continue; if (kn.t === 'd') walk(cp); else if (kn.t === 'f') { if (o.v.include && !globRe(o.v.include).test(k)) continue; const rr = readFile(c, cp); if (rr.err) { c.err(`grep: ${cp}: ${rr.err}\n`); errs = true; } else if (!kn.bin) files.push([cp.replace(/^\.\//, ''), rr.c]); } } }; walk(t.replace(/\/$/, '') || '/'); continue; }
    const r = readFile(c, t); if (r.err) { c.err(`grep: ${t}: ${r.err}\n`); errs = true; continue; } files.push([t, r.c, r.n]); }
  const multi = (files.length > 1 || rec) && !F.has('h'); let found = false;
  const A = +(o.v.A || o.v.C || 0), Bf = +(o.v.B || o.v.C || 0);
  for (const [fn, txt, nn] of files) {
    if (nn && nn.bin) { if (re.test(txt)) { found = true; c.out(`grep: ${fn}: binary file matches\n`); } continue; }
    const L2 = lines(txt); let cnt = 0; const outIdx = new Set(); const hits = [];
    L2.forEach((l, i) => { const m = re.test(l) !== F.has('v'); if (m) { cnt++; hits.push(i); for (let k = Math.max(0, i - Bf); k <= Math.min(L2.length - 1, i + A); k++) outIdx.add(k); } });
    if (cnt) found = true;
    if (F.has('q')) continue;
    if (F.has('l')) { if (cnt) c.out(fn + '\n'); continue; }
    if (F.has('c')) { c.out((multi ? fn + ':' : '') + cnt + '\n'); continue; }
    if (o.v.m) { hits.splice(+o.v.m); }
    const show = A || Bf ? [...outIdx].sort((a, b) => a - b) : hits;
    let prev = -2;
    for (const i of show) { if ((A || Bf) && prev >= 0 && i > prev + 1) c.out('--\n'); prev = i; const sep = hits.includes(i) ? ':' : '-';
      if (F.has('o') && !F.has('v')) { const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'); let m; while ((m = g.exec(L2[i]))) { if (!m[0]) { g.lastIndex++; continue; } c.out((multi ? fn + ':' : '') + (F.has('n') ? (i + 1) + ':' : '') + m[0] + '\n'); } continue; }
      c.out((multi ? fn + sep : '') + (F.has('n') ? (i + 1) + sep : '') + L2[i] + '\n'); }
  }
  return errs && !found ? 2 : found ? 0 : 1;
};
C.egrep = C.grep;
C.sort = (c, args) => { const o = opts(args, 'kto', { numeric: 'n', reverse: 'r', unique: 'u', 'human-numeric-sort': 'h' }); const F = o.f; let buf = ''; for (const f of (o.args.length ? o.args : ['-'])) { const r = readIn(c, f, 'sort'); if (r.err) return 2; buf += r.c; }
  let L2 = lines(buf); const key = l => { if (!o.v.k) return l; const k = parseInt(o.v.k, 10); const parts = o.v.t != null ? l.split(o.v.t) : l.trim().split(/\s+/); return o.v.k.includes(',') ? parts.slice(k - 1, parseInt(o.v.k.split(',')[1], 10)).join(' ') : parts.slice(k - 1).join(o.v.t || ' '); };
  const hnum = s => { const m = /^\s*([\d.]+)\s*([KMGT]?)/i.exec(s); return m ? +m[1] * Math.pow(1024, ' KMGT'.indexOf((m[2] || ' ').toUpperCase())) : 0; };
  const nflag = F.has('n') || (o.v.k && /n/.test(o.v.k)), hflag = F.has('h') || (o.v.k && /h/.test(o.v.k)), rflag = F.has('r') || (o.v.k && /r/.test(o.v.k));
  L2.sort((a, b) => { const A = key(a), Bk = key(b); let r; if (hflag) r = hnum(A) - hnum(Bk); else if (nflag) r = (parseFloat(A) || 0) - (parseFloat(Bk) || 0); else r = A.localeCompare(Bk, 'en'); if (!r) r = a < b ? -1 : a > b ? 1 : 0; return rflag ? -r : r; });
  if (F.has('u')) L2 = L2.filter((l, i) => !i || key(l) !== key(L2[i - 1]));
  const out = L2.join('\n') + (L2.length ? '\n' : '');
  if (o.v.o) { const w = openWriter(c, o.v.o, false); if (w.err) { c.err(`sort: open failed: ${o.v.o}: ${w.err}\n`); return 2; } w.write(out); w.close(); return 0; }
  c.out(out); return 0; };
C.uniq = (c, args) => { const o = opts(args, '', { count: 'c', repeated: 'd', unique: 'u' }); const r = readIn(c, o.args[0], 'uniq'); if (r.err) return 1; const L2 = lines(r.c); const g = []; for (const l of L2) { if (g.length && g[g.length - 1][0] === l) g[g.length - 1][1]++; else g.push([l, 1]); }
  for (const [l, n] of g) { if (o.f.has('d') && n < 2) continue; if (o.f.has('u') && n > 1) continue; c.out((o.f.has('c') ? lpad(n, 7) + ' ' : '') + l + '\n'); } return 0; };
C.cut = (c, args) => { const o = opts(args, 'dfc'); if (!o.v.f && !o.v.c) { c.err('cut: you must specify a list of bytes, characters, or fields\nTry \'cut --help\' for more information.\n'); return 1; } const r = readIn(c, o.args[0], 'cut'); if (r.err) return 1; const d = o.v.d != null ? o.v.d : '\t';
  const rng = spec => spec.split(',').map(x => { const m = /^(\d*)(-?)(\d*)$/.exec(x); if (!m) return [0, 0]; const a = m[1] ? +m[1] : 1, b = m[2] ? (m[3] ? +m[3] : 1e9) : a; return [a, b]; });
  const R = rng(o.v.f || o.v.c); const inR = i => R.some(([a, b]) => i >= a && i <= b);
  for (const l of lines(r.c)) { if (o.v.c) { c.out([...l].filter((_, i) => inR(i + 1)).join('') + '\n'); continue; } if (!l.includes(d)) { c.out(l + '\n'); continue; } c.out(l.split(d).filter((_, i) => inR(i + 1)).join(d) + '\n'); } return 0; };
C.tr = (c, args) => { const o = opts(args); const ex = s => { s = s.replace(/\[:upper:\]/g, 'A-Z').replace(/\[:lower:\]/g, 'a-z').replace(/\[:digit:\]/g, '0-9').replace(/\[:space:\]/g, ' \t\n\r').replace(/\\r/g, '\r').replace(/\\n/g, '\n').replace(/\\t/g, '\t'); let r = ''; for (let i = 0; i < s.length; i++) { if (s[i + 1] === '-' && s[i + 2]) { for (let k = s.charCodeAt(i); k <= s.charCodeAt(i + 2); k++) r += String.fromCharCode(k); i += 2; } else r += s[i]; } return r; };
  let t = c.inp || ''; const a = ex(o.args[0] || ''), b = ex(o.args[1] || '');
  if (o.f.has('d')) t = [...t].filter(ch => !a.includes(ch)).join(''); else if (b) t = [...t].map(ch => { const i = a.indexOf(ch); return i < 0 ? ch : b[Math.min(i, b.length - 1)]; }).join('');
  if (o.f.has('s')) { const set = b || a; t = t.replace(new RegExp('([' + set.replace(/[\]\\^-]/g, '\\$&') + '])\\1+', 'g'), '$1'); }
  c.out(t); return 0; };
C.tee = (c, args) => { const o = opts(args, '', { append: 'a' }); let code = 0; for (const f of o.args) { const w = openWriter(c, f, o.f.has('a')); if (w.err) { c.err(`tee: ${f}: ${w.err}\n`); code = 1; continue; } w.write(c.inp || ''); w.close(); } c.out(c.inp || ''); return code; };
C.nl = (c, args) => { const r = readIn(c, args[0], 'nl'); if (r.err) return 1; let k = 0; c.out(lines(r.c).map(l => l.trim() ? lpad(++k, 6) + '\t' + l : '').join('\n') + '\n'); return 0; };
C.seq = (c, a) => { const n = a.map(Number); const [s, st, e] = n.length === 1 ? [1, 1, n[0]] : n.length === 2 ? [n[0], 1, n[1]] : n; for (let i = s; st > 0 ? i <= e : i >= e; i += st) c.out(i + '\n'); return 0; };
C.diff = (c, args) => { const o = opts(args); const [a, b] = o.args; const A = readFile(c, a), Bf = readFile(c, b); if (A.err) { c.err(`diff: ${a}: ${A.err}\n`); return 2; } if (Bf.err) { c.err(`diff: ${b}: ${Bf.err}\n`); return 2; } if (A.c === Bf.c) return 0;
  const x = lines(A.c), y = lines(Bf.c); const dp = Array.from({ length: x.length + 1 }, () => new Array(y.length + 1).fill(0)); for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) dp[i][j] = x[i] === y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const ops = []; let i = 0, j = 0; while (i < x.length || j < y.length) { if (i < x.length && j < y.length && x[i] === y[j]) { ops.push([' ', x[i]]); i++; j++; } else if (j < y.length && (i >= x.length || dp[i][j + 1] >= dp[i + 1][j])) { ops.push(['+', y[j]]); j++; } else { ops.push(['-', x[i]]); i++; } }
  if (o.f.has('u')) { c.out(`--- ${a}\t${fmt.isot(A.n.mt)}.000000000 +0100\n+++ ${b}\t${fmt.isot(Bf.n.mt)}.000000000 +0100\n@@ -1,${x.length} +1,${y.length} @@\n` + ops.map(([k, l]) => k + l).join('\n') + '\n'); return 1; }
  // format normal : blocs « 2c2 », « 3d2 », « 4a5,6 »
  let n1 = 0, n2 = 0, q = 0; const rg = (a, b) => a === b ? String(a) : `${a},${b}`;
  while (q < ops.length) { if (ops[q][0] === ' ') { n1++; n2++; q++; continue; } const del = [], add = []; while (q < ops.length && ops[q][0] !== ' ') { (ops[q][0] === '-' ? del : add).push(ops[q][1]); q++; }
    const a1 = n1 + 1, b1 = n2 + 1; n1 += del.length; n2 += add.length;
    c.out(del.length && add.length ? `${rg(a1, n1)}c${rg(b1, n2)}\n` : del.length ? `${rg(a1, n1)}d${n2}\n` : `${n1}a${rg(b1, n2)}\n`); c.out(del.map(l => `< ${l}\n`).join('') + (del.length && add.length ? '---\n' : '') + add.map(l => `> ${l}\n`).join('')); }
  return 1; };
C.touch = (c, args) => { const o = opts(args); let code = 0; for (const f of o.args) { const p = norm(f, c.cwd); const n = node(c.H, p); if (n) { if (!can(c.H, c.user, real(c.H, p), 'w') && pw(c.H, c.user).uid !== n.u && c.user !== 'root') { c.err(`touch: cannot touch '${f}': Permission denied\n`); code = 1; continue; } n.mt = c.L.now; continue; } const w = openWriter(c, f, true); if (w.err) { c.err(`touch: cannot touch '${f}': ${w.err}\n`); code = 1; continue; } w.close(); } if (!o.args.length) { c.err('touch: missing file operand\nTry \'touch --help\' for more information.\n'); return 1; } return code; };
C.mkdir = (c, args) => { const o = opts(args, 'm', { parents: 'p', mode: 'm' }); let code = 0; if (!o.args.length) { c.err('mkdir: missing operand\nTry \'mkdir --help\' for more information.\n'); return 1; }
  for (const f of o.args) { const p = norm(f, c.cwd); const chain = o.f.has('p') ? p.split('/').filter(Boolean).map((_, i, a) => '/' + a.slice(0, i + 1).join('/')) : [p];
    for (const d of chain) { const ex = node(c.H, d); if (ex) { if (d === p && !o.f.has('p')) { c.err(`mkdir: cannot create directory '${f}': File exists\n`); code = 1; } continue; } const par = real(c.H, dirname(d)); if (!par || !c.H.fs[par]) { c.err(`mkdir: cannot create directory '${f}': No such file or directory\n`); code = 1; break; } if (!traverse(c.H, c.user, d) || !can(c.H, c.user, par, 'w') || !can(c.H, c.user, par, 'x')) { c.err(`mkdir: cannot create directory '${f}': Permission denied\n`); code = 1; break; } const nd = mkfile(c, (par === '/' ? '' : par) + '/' + basename(d), null, true); if (o.v.m && d === p) nd.m = (nd.m & 0o7000) | parseInt(o.v.m, 8); } }
  return code; };
const canDelete = (c, p) => { const H = c.H; const par = real(H, dirname(p)); const pn = H.fs[par]; if (c.user === 'root') return true; if (!can(H, c.user, par, 'w') || !can(H, c.user, par, 'x')) return false; if (pn.m & 0o1000) { const u = pw(H, c.user); const n = H.fs[p]; return u && (u.uid === n.u || u.uid === pn.u); } return true; };
function delNode(c, p) { const H = c.H; const n = H.fs[p]; if (n && n.t === 'f') { for (const pr of H.procs) if (pr.holds && pr.holds.includes(p)) { H.held = H.held || []; H.held.push({ pid: pr.pid, path: p, sz: fsz(n), mt: n.mt }); } } delete H.fs[p]; }
C.rm = (c, args) => { const o = opts(args, '', { recursive: 'r', force: 'f' }); const F = o.f; const rec = F.has('r') || F.has('R'); let code = 0; const H = c.H;
  if (!o.args.length) { if (F.has('f')) return 0; c.err('rm: missing operand\nTry \'rm --help\' for more information.\n'); return 1; }
  for (const f of o.args) { const p = norm(f, c.cwd); if (p === '/' && rec) { c.err("rm: it is dangerous to operate recursively on '/'\nrm: use --no-preserve-root to override this failsafe\n"); code = 1; continue; } const ln = node(H, p, false); const rp = (real(H, dirname(p)) || dirname(p)).replace(/\/$/, '') + '/' + basename(p);
    if (!ln) { if (!F.has('f')) { c.err(`rm: cannot remove '${f}': No such file or directory\n`); code = 1; } continue; }
    if (!traverse(H, c.user, p)) { c.err(`rm: cannot remove '${f}': Permission denied\n`); code = 1; continue; }
    if (ln.t === 'd') { if (!rec) { c.err(`rm: cannot remove '${f}': Is a directory\n`); code = 1; continue; } const all = under(H, rp).sort((a, b) => b.length - a.length); let bad = false; for (const k of all) { if (!canDelete(c, k)) { c.err(`rm: cannot remove '${f}${k.slice(rp.length)}': Permission denied\n`); bad = true; code = 1; continue; } delNode(c, k); } if (!bad) { if (!canDelete(c, rp)) { c.err(`rm: cannot remove '${f}': Permission denied\n`); code = 1; continue; } delNode(c, rp); } continue; }
    if (!canDelete(c, rp)) { c.err(`rm: cannot remove '${f}': Permission denied\n`); code = 1; continue; }
    delNode(c, rp); }
  return code; };
C.rmdir = (c, args) => { let code = 0; for (const f of args.filter(a => !a.startsWith('-'))) { const p = norm(f, c.cwd); const n = node(c.H, p, false); if (!n) { c.err(`rmdir: failed to remove '${f}': No such file or directory\n`); code = 1; continue; } if (n.t !== 'd') { c.err(`rmdir: failed to remove '${f}': Not a directory\n`); code = 1; continue; } if (kids(c.H, p).length) { c.err(`rmdir: failed to remove '${f}': Directory not empty\n`); code = 1; continue; } if (!canDelete(c, p)) { c.err(`rmdir: failed to remove '${f}': Permission denied\n`); code = 1; continue; } delete c.H.fs[p]; } return code; };
function copyNode(c, src, dst, keep) { const H = c.H; const sn = H.fs[src]; const nn = clone(sn); const u = pw(H, c.user); if (!keep) { nn.u = u.uid; nn.g = u.gid; nn.mt = c.L.now; const par = H.fs[real(H, dirname(dst))]; if (par && (par.m & 0o2000)) nn.g = par.g; if (c.user !== 'root') nn.m &= ~0o6000; } H.fs[dst] = nn; return nn; }
function cpmv(c, args, mv) {
  const nm = mv ? 'mv' : 'cp'; const o = opts(args, 't', { recursive: 'r', archive: 'a', force: 'f', verbose: 'v', preserve: 'p' }); const F = o.f; const H = c.H;
  if (o.args.length < 2) { c.err(`${nm}: missing ${o.args.length ? `destination file operand after '${o.args[0]}'` : 'file operand'}\nTry '${nm} --help' for more information.\n`); return 1; }
  const dstA = o.args[o.args.length - 1], srcs = o.args.slice(0, -1); const dp = norm(dstA, c.cwd); const dn = node(H, dp); let code = 0;
  if (srcs.length > 1 && (!dn || dn.t !== 'd')) { c.err(`${nm}: target '${dstA}': Not a directory\n`); return 1; }
  for (const s of srcs) {
    const sp = norm(s, c.cwd); const sn = node(H, sp, mv);
    if (!sn) { c.err(mv ? `mv: cannot stat '${s}': No such file or directory\n` : `cp: cannot stat '${s}': No such file or directory\n`); code = 1; continue; }
    const rs = mv ? (real(H, dirname(sp)) || dirname(sp)).replace(/\/$/, '') + '/' + basename(sp) : real(H, sp);
    let target = dn && dn.t === 'd' ? (real(H, dp) === '/' ? '' : real(H, dp)) + '/' + basename(sp) : (real(H, dirname(dp)) || dirname(dp)).replace(/\/$/, '') + '/' + basename(dp);
    if (!mv && H.fs[target] && H.fs[target].t === 'l') target = real(H, target) || target; // cp écrit dans la cible d'un lien
    if (target === rs) { c.err(`${nm}: '${s}' and '${dstA}' are the same file\n`); code = 1; continue; }
    if (!H.fs[real(H, dirname(target))]) { c.err(`${nm}: cannot ${mv ? 'move' : 'create regular file'} '${s}' to '${dstA}': No such file or directory\n`.replace(`cannot create regular file '${s}' to`, `cannot create regular file`)); code = 1; continue; }
    if (!mv && !can(H, c.user, rs, 'r')) { c.err(`cp: cannot open '${s}' for reading: Permission denied\n`); code = 1; continue; }
    const tpar = real(H, dirname(target)); if (!can(H, c.user, tpar, 'w') || (mv && !canDelete(c, rs))) { c.err(mv ? `mv: cannot move '${s}' to '${target}': Permission denied\n` : `cp: cannot create regular file '${target}': Permission denied\n`); code = 1; continue; }
    if (sn.t === 'd' && !mv && !(F.has('r') || F.has('R') || F.has('a'))) { c.err(`cp: -r not specified; omitting directory '${s}'\n`); code = 1; continue; }
    if (mv && sn.t === 'f' && H.procs.some(pr => pr.holds && pr.holds.includes(rs))) { for (const pr of H.procs) if (pr.holds) pr.holds = pr.holds.map(h => h === rs ? target : h); }
    const keep = mv || F.has('a') || F.has('p');
    if (sn.t === 'd') { const all = [rs, ...under(H, rs)]; for (const k of all) { const t2 = target + k.slice(rs.length); if (mv) { H.fs[t2] = H.fs[k]; } else copyNode(c, k, t2, keep); } if (mv) all.forEach(k => { if (!k.startsWith(target + '/') && k !== target) delete H.fs[k]; }); }
    else { if (mv) { H.fs[target] = H.fs[rs]; delete H.fs[rs]; } else { const ex = H.fs[target]; if (ex && !F.has('f') && !can(H, c.user, target, 'w')) { c.err(`cp: cannot create regular file '${target}': Permission denied\n`); code = 1; continue; } if (ex) { ex.c = H.fs[rs].c; if (H.fs[rs].sz != null) ex.sz = H.fs[rs].sz; else delete ex.sz; ex.mt = c.L.now; ['tar', 'gz', 'bin'].forEach(k => { if (H.fs[rs][k]) ex[k] = clone(H.fs[rs][k]); else delete ex[k]; }); } else copyNode(c, rs, target, keep); } }
    if (F.has('v')) c.out(`'${s}' -> '${target}'\n`);
    onWrite(c, target);
  }
  return code;
}
C.cp = (c, a) => cpmv(c, a, false);
C.mv = (c, a) => cpmv(c, a, true);
C.ln = (c, args) => { const o = opts(args, '', { symbolic: 's', force: 'f' }); if (!o.f.has('s')) { c.err('(simulation) seuls les liens symboliques (ln -s) sont gérés.\n'); return 1; } const [tg, ln] = o.args; if (!tg) { c.err("ln: missing file operand\n"); return 1; } let p = norm(ln || basename(tg), c.cwd); const dn = node(c.H, p); if (dn && dn.t === 'd' && !o.f.has('n')) p = p + '/' + basename(tg); const rp = (real(c.H, dirname(p)) || dirname(p)).replace(/\/$/, '') + '/' + basename(p); if (c.H.fs[rp]) { if (!o.f.has('f')) { c.err(`ln: failed to create symbolic link '${ln || basename(tg)}': File exists\n`); return 1; } delete c.H.fs[rp]; } if (!can(c.H, c.user, real(c.H, dirname(rp)), 'w')) { c.err(`ln: failed to create symbolic link '${ln}': Permission denied\n`); return 1; } const u = pw(c.H, c.user); c.H.fs[rp] = { t: 'l', m: 0o777, u: u.uid, g: u.gid, to: tg, mt: c.L.now }; return 0; };
C.readlink = (c, args) => { const o = opts(args); const p = norm(o.args[0] || '', c.cwd); if (o.f.has('f') || o.f.has('e')) { const r = real(c.H, p); if (!r) return 1; c.out(r + '\n'); return 0; } const n = node(c.H, p, false); if (!n || n.t !== 'l') return 1; c.out(n.to + '\n'); return 0; };
C.realpath = (c, args) => { const r = real(c.H, norm(args[0] || '.', c.cwd)); if (!r || !c.H.fs[r]) { c.err(`realpath: ${args[0]}: No such file or directory\n`); return 1; } c.out(r + '\n'); return 0; };
C.basename = (c, a) => { let b = basename(a[0] || ''); if (a[1] && b.endsWith(a[1])) b = b.slice(0, -a[1].length); c.out(b + '\n'); return 0; };
C.dirname = (c, a) => { c.out(dirname(a[0] || '.') + '\n'); return 0; };
C.stat = (c, args) => { const o = opts(args, 'c', { format: 'c' }); let code = 0; for (const f of o.args) { const p = norm(f, c.cwd); const n = node(c.H, p, false); if (!n) { c.err(`stat: cannot statx '${f}': No such file or directory\n`); code = 1; continue; } const H = c.H;
    const oct = (n.m & 0o7777).toString(8).padStart(4, '0');
    if (o.v.c) { c.out(o.v.c.replace(/%a/g, (n.m & 0o7777).toString(8)).replace(/%A/g, modeStr(n).replace('+', '')).replace(/%U/g, uname(H, n.u)).replace(/%G/g, gname(H, n.g)).replace(/%s/g, fsz(n)).replace(/%n/g, f).replace(/%y/g, fmt.isot(n.mt)) + '\n'); continue; }
    c.out(`  File: ${f}${n.t === 'l' ? ' -> ' + n.to : ''}\n  Size: ${pad(fsz(n), 15)} Blocks: ${pad(Math.ceil(fsz(n) / 512 / 8) * 8, 10)} IO Block: 4096   ${n.t === 'd' ? 'directory' : n.t === 'l' ? 'symbolic link' : fsz(n) ? 'regular file' : 'regular empty file'}\nDevice: 8,2\tInode: ${hash(p) % 900000 + 100000}      Links: ${linksOf(H, p, n)}\nAccess: (${oct}/${modeStr(n).replace('+', '')})  Uid: (${lpad(n.u, 5)}/${lpad(uname(H, n.u), 8)})   Gid: (${lpad(n.g, 5)}/${lpad(gname(H, n.g), 8)})\nAccess: ${fmt.isot(n.mt)}.000000000 ${tzOff(n.mt)}\nModify: ${fmt.isot(n.mt)}.000000000 ${tzOff(n.mt)}\nChange: ${fmt.isot(n.mt)}.000000000 ${tzOff(n.mt)}\n Birth: ${fmt.isot(n.mt)}.000000000 ${tzOff(n.mt)}\n`); }
  return code; };
C.file = (c, args) => { for (const f of args) { const n = node(c.H, norm(f, c.cwd)); if (!n) { c.out(`${f}: cannot open \`${f}' (No such file or directory)\n`); continue; } c.out(`${f}: ${n.t === 'd' ? 'directory' : n.tar ? 'gzip compressed data, from Unix' : n.gz ? 'gzip compressed data, from Unix' : n.bin ? 'ELF 64-bit LSB pie executable, x86-64, version 1 (SYSV), dynamically linked, stripped' : /^#!.*bash/.test(n.c || '') ? `Bourne-Again shell script, ${/[^\x00-\x7f]/.test(n.c) ? 'Unicode text, UTF-8' : 'ASCII'} text executable${/\r\n/.test(n.c) ? ', with CRLF line terminators' : ''}` : !(n.c || '').length && n.sz == null ? 'empty' : `${/[^\x00-\x7f]/.test(n.c || '') ? 'Unicode text, UTF-8 text' : 'ASCII text'}${/\r\n/.test(n.c || '') ? ', with CRLF line terminators' : ''}`}\n`); } return 0; };
C.tree = (c, args) => { const o = opts(args, 'L'); const root = o.args[0] || '.'; const p = norm(root, c.cwd); const H = c.H; let nd = 0, nf = 0; const max = +(o.v.L || 99); c.out(root + '\n');
  const walk = (d, pre, lvl) => { if (lvl > max) return; const r = real(H, d); if (!can(H, c.user, r, 'r')) return; const ks = kids(H, r).filter(k => o.f.has('a') || !k.startsWith('.')); ks.forEach((k, i) => { const last = i === ks.length - 1; const cp = (r === '/' ? '' : r) + '/' + k; const n = H.fs[cp]; c.out(pre + (last ? '└── ' : '├── ') + k + (n.t === 'l' ? ' -> ' + n.to : '') + '\n'); if (n.t === 'd') { nd++; walk(cp, pre + (last ? '    ' : '│   '), lvl + 1); } else nf++; }); };
  walk(p, '', 1); c.out(`\n${nd} director${nd !== 1 ? 'ies' : 'y'}, ${nf} file${nf !== 1 ? 's' : ''}\n`); return 0; };
C.clear = () => ({ clear: true });
// sleep : le simulateur avance l'horloge sans te faire attendre, et les tâches prévues entre-temps s'exécutent
C.sleep = (c, a) => { let s = 0; for (const x of a) { const m = /^(\d+(?:\.\d+)?)([smhd]?)$/.exec(x); if (!m) { c.err(`sleep: invalid time interval '${x}'\nTry 'sleep --help' for more information.\n`); return 1; } s += +m[1] * ({ '': 1, s: 1, m: 60, h: 3600, d: 86400 })[m[2]]; } if (!a.length) { c.err("sleep: missing operand\nTry 'sleep --help' for more information.\n"); return 1; } G.BSX.advance(c.L, Math.min(s, 14 * 86400) * 1000); return 0; };
C.env = (c, args) => { if (args.length) return dispatch(args, c.ctx, c.io, {}); const v = Object.assign({ SHELL: '/bin/bash', PWD: c.cwd, LOGNAME: c.user, HOME: getVar(c.ctx, 'HOME'), LANG: 'C.UTF-8', TERM: 'xterm-256color', USER: c.user, SHLVL: '1', PATH: getVar(c.ctx, 'PATH') }, exported(c.ctx)); c.out(Object.entries(v).map(([k, x]) => `${k}=${x}`).join('\n') + '\n'); return 0; };
C.printenv = (c, a) => { if (a[0]) { const v = a[0] === 'HOME' || a[0] === 'USER' || a[0] === 'PATH' ? getVar(c.ctx, a[0]) : (c.ctx.vars[a[0]]); if (v == null) return 1; c.out(v + '\n'); return 0; } return C.env(c, []); };

C.bash = (c, args) => {
  if (args[0] === '-c') { if (args[1] == null) { c.err('bash: -c: option requires an argument\n'); return 2; } return runSource(c, args[1], [args[2] || 'bash', ...args.slice(3)], 'bash'); }
  let i = 0, chk = false; const vars = {}; while (i < args.length && /^-[a-z]+$/.test(args[i])) { const f = args[i++]; if (f.includes('n')) chk = true; if (f.includes('x')) vars.__xtrace = true; if (f.includes('e')) vars.__errexit = true; if (f.includes('u')) vars.__nounset = true; }
  const a = args.slice(i); if (!a.length) { if (c.inp) return runSource(c, c.inp, ['bash'], 'bash', { vars }); c.err('(simulation) pas de shell imbriqué ici : tu es déjà dans bash.\n'); return 1; }
  if (!traverse(c.H, c.user, norm(a[0], c.cwd)) || !node(c.H, norm(a[0], c.cwd))) { c.err(`bash: ${a[0]}: No such file or directory\n`); return 127; }
  const r = readFile(c, a[0]); if (r.err) { c.err(`${a[0]}: ${a[0]}: ${r.err}\n`); return 126; }
  if (chk) { const code = runSource(c, r.c, [a[0]], a[0], { check: true }); const st = c.L.st; (st.checks = st.checks || []).push({ p: r.p, c: code }); return code; }
  return noted(c, r.p, a.slice(1), () => runSource(c, r.c, [a[0], ...a.slice(1)], a[0], { vars }));
};
C.which = (c, args) => { let code = 0; for (const n of args.filter(a => !a.startsWith('-'))) { const w = which(c.H, n, c.user); if (w) c.out(w + '\n'); else code = 1; } return code; };

// ===================================================================== find, du, df
C.find = (c, args) => {
  const H = c.H; let i = 0; const paths = [];
  while (i < args.length && !/^[-!(]/.test(args[i])) paths.push(args[i++]);
  if (!paths.length) paths.push('.');
  const rest = args.slice(i); let k = 0; let maxd = 1e9, mind = 0; let hasAction = false;
  const unit = s => { const m = /^([+-]?)(\d+)([ckMGb]?)$/.exec(s); if (!m) return null; const u = { c: 1, k: 1024, M: 1048576, G: 1073741824, b: 512, '': 512 }[m[3]]; return { s: m[1], n: +m[2], u }; };
  const parseExpr = () => { let l = parseAnd(); while (rest[k] === '-o' || rest[k] === '-or') { k++; const r = parseAnd(); const L0 = l; l = (p, n, d) => L0(p, n, d) || r(p, n, d); } return l; };
  const parseAnd = () => { let l = parseNot(); while (k < rest.length && rest[k] !== '-o' && rest[k] !== '-or' && rest[k] !== ')') { if (rest[k] === '-a' || rest[k] === '-and') k++; const r = parseNot(); const L0 = l; l = (p, n, d) => L0(p, n, d) && r(p, n, d); } return l; };
  const parseNot = () => { if (rest[k] === '!' || rest[k] === '-not') { k++; const e = parseNot(); return (p, n, d) => !e(p, n, d); } if (rest[k] === '(') { k++; const e = parseExpr(); k++; return e; } return prim(); };
  const out = []; let code = 0;
  const prim = () => {
    const t = rest[k++]; const v = () => { const x = rest[k++]; if (x == null) throw new ShErr(`find: missing argument to \`${t}'`, 1); return x; };
    switch (t) {
      case '-name': { const re = globRe(v()); return (p) => re.test(basename(p)); }
      case '-iname': { const re = new RegExp(globRe(v()).source, 'i'); return (p) => re.test(basename(p)); }
      case '-path': case '-wholename': { const re = new RegExp(globRe(v()).source.replace(/\[\^\/\]\*/g, '.*')); return (p) => re.test(p); }
      case '-type': { const ty = v(); return (p, n) => (ty === 'f' && n.t === 'f') || (ty === 'd' && n.t === 'd') || (ty === 'l' && n.t === 'l'); }
      case '-size': { const s = unit(v()); if (!s) throw new ShErr(`find: invalid -size argument`, 1); return (p, n) => { if (n.t === 'd') return false; const sz = Math.ceil(fsz(n) / s.u); return s.s === '+' ? sz > s.n : s.s === '-' ? sz < s.n : sz === s.n; }; }
      case '-mtime': case '-mmin': { const a = v(); const m = /^([+-]?)(\d+)$/.exec(a); const per = t === '-mtime' ? 864e5 : 6e4; return (p, n) => { const age = Math.floor((c.L.now - n.mt) / per); return m[1] === '+' ? age > +m[2] : m[1] === '-' ? age < +m[2] : age === +m[2]; }; }
      case '-newer': { const ref = node(H, norm(v(), c.cwd)); return (p, n) => ref && n.mt > ref.mt; }
      case '-user': { const u = v(); return (p, n) => uname(H, n.u) === u || String(n.u) === u; }
      case '-group': { const g = v(); return (p, n) => gname(H, n.g) === g || String(n.g) === g; }
      case '-perm': { const a = v(); const m = /^([-/]?)([0-7]+)$/.exec(a); const want = parseInt(m[2], 8); return (p, n) => { const mm = n.m & 0o7777; return m[1] === '-' ? (mm & want) === want : m[1] === '/' ? (mm & want) !== 0 : mm === want; }; }
      case '-empty': return (p, n) => n.t === 'd' ? !kids(H, p).length : fsz(n) === 0;
      case '-maxdepth': maxd = +v(); return () => true;
      case '-mindepth': mind = +v(); return () => true;
      case '-print': hasAction = true; return (p) => { out.push(p); return true; };
      case '-ls': hasAction = true; return (p, n) => { out.push(`${lpad(hash(p) % 900000, 8)} ${lpad(Math.ceil(fsz(n) / 1024), 6)} ${modeStr(n)} ${lpad(linksOf(H, p, n), 3)} ${pad(uname(H, n.u), 8)} ${pad(gname(H, n.g), 8)} ${lpad(fsz(n), 12)} ${fmt.ls(n.mt, c.L.now)} ${p}`); return true; };
      case '-delete': hasAction = true; return (p, n) => { const cp = Object.assign({}, c); if (n.t === 'd' && kids(H, real(H, p)).length) { c.err(`find: cannot delete '${p}': Directory not empty\n`); code = 1; return false; } if (!canDelete(c, real(H, dirname(p)) + '/' + basename(p))) { c.err(`find: cannot delete '${p}': Permission denied\n`); code = 1; return false; } delNode(cp, (real(H, dirname(p)) === '/' ? '' : real(H, dirname(p))) + '/' + basename(p)); return true; };
      case '-exec': case '-ok': { hasAction = true; const cmd = []; while (k < rest.length && rest[k] !== ';' && rest[k] !== '+') cmd.push(rest[k++]); const term = rest[k++]; if (term == null) throw new ShErr('find: missing argument to `-exec\'', 1);
        if (term === '+') { const acc = []; c._findPlus = () => { if (acc.length) { const r = dispatch(cmd.flatMap(x => x === '{}' ? acc : [x]), c.ctx, c.io, {}); if (r) code = 1; } }; return (p) => { acc.push(p); return true; }; }
        return (p) => { const r = dispatch(cmd.map(x => x.split('{}').join(p)), c.ctx, c.io, {}); return r === 0; }; }
      case '-prune': return () => true;
      case '-xdev': case '-mount': case '-depth': case '-follow': return () => true;
    }
    throw new ShErr(`find: unknown predicate \`${t}'`, 1);
  };
  let pred; try { pred = rest.length ? parseExpr() : () => true; } catch (e) { if (e instanceof ShErr) { c.err(e.msg + '\n'); return 1; } throw e; }
  const visit = (shown, p, d) => {
    const n = node(H, p, d === 0); if (!n) return;
    const ok = d >= mind && d <= maxd && pred(shown, n, d);
    if (ok && !hasAction) out.push(shown);
    if (n.t === 'd' && d < maxd) { const r = real(H, p); if (!H.fs[r]) return; if (!can(H, c.user, r, 'r') || !can(H, c.user, r, 'x')) { c.err(`find: '${shown}': Permission denied\n`); code = 1; return; } for (const kname of kids(H, r)) visit((shown === '/' ? '' : shown.replace(/\/$/, '')) + '/' + kname, (r === '/' ? '' : r) + '/' + kname, d + 1); }
  };
  for (const pt of paths) { const p = norm(pt, c.cwd); if (!node(H, p)) { c.err(`find: '${pt}': No such file or directory\n`); code = 1; continue; } visit(pt, p, 0); }
  if (c._findPlus) c._findPlus();
  if (out.length) c.out(out.join('\n') + '\n');
  return code;
};
// taille occupée d'une arborescence (blocs de 4 Kio)
const blk = n => n.t === 'd' ? 4096 : n.t === 'l' ? 0 : Math.ceil(fsz(n) / 4096) * 4096;
C.du = (c, args) => {
  const o = opts(args, 'd', { summarize: 's', 'human-readable': 'h', all: 'a', total: 'c', '=max-depth': 'd', 'max-depth': 'd', 'one-file-system': 'x' }); const F = o.f; const H = c.H; const maxd = o.v.d != null ? +o.v.d : (F.has('s') ? 0 : 1e9); let code = 0; let tot = 0;
  const show = b => F.has('h') ? fmt.hsize(b) : String(Math.ceil(b / 1024));
  const walk = (shown, p, d) => { const r = real(H, p); const n = H.fs[r]; if (!n) return 0; if (n.t !== 'd') { const b = blk(n); if (F.has('a') && d <= maxd && d > 0) c.out(`${show(b)}\t${shown}\n`); return b; }
    let s = 4096; if (!can(H, c.user, r, 'r') || !can(H, c.user, r, 'x')) { c.err(`du: cannot read directory '${shown}': Permission denied\n`); code = 1; } else for (const k of kids(H, r)) { const cp = (r === '/' ? '' : r) + '/' + k; if (H.mountAt && H.mountAt[cp] && cp !== p) continue; s += walk((shown === '/' ? '' : shown) + '/' + k, cp, d + 1); }
    if (d <= maxd) c.out(`${show(s)}\t${shown}\n`); return s; };
  for (const t of (o.args.length ? o.args : ['.'])) { const p = norm(t, c.cwd); if (!node(H, p)) { c.err(`du: cannot access '${t}': No such file or directory\n`); code = 1; continue; } tot += walk(t.length > 1 ? t.replace(/\/$/, '') : t, p, 0); }
  if (F.has('c')) c.out(`${show(tot)}\ttotal\n`);
  return code;
};
// occupation d'un point de montage : base + fichiers + fichiers supprimés encore ouverts
function mountOf(H, p) { const r = real(H, p) || p; let best = H.mounts[0]; for (const m of H.mounts) if ((r === m.mp || r.startsWith(m.mp === '/' ? '/' : m.mp + '/')) && m.mp.length >= best.mp.length && m.dev !== 'udev') best = m; return best; }
function mountUsed(H, m) { if (m.fixed != null) return m.fixed; let s = m.base || 0; for (const k in H.fs) { if (mountOf(H, k) !== m) continue; const n = H.fs[k]; s += n.t === 'f' ? blk(n) : n.t === 'd' ? 4096 : 0; } for (const h of (H.held || [])) if (mountOf(H, h.path) === m) s += Math.ceil(h.sz / 4096) * 4096; return s; }
function diskFull(L, H, p, user) { const m = mountOf(H, p); if (!m || m.fixed != null) return false; const used = mountUsed(H, m); const lim = user === 'root' ? m.size : m.size * 0.95; return used >= lim - 4096; }
X.disk = { mountOf, mountUsed, diskFull };
const dfRow = (H, m) => { const used = mountUsed(H, m); const res = m.fs === 'ext4' ? Math.floor(m.size * 0.05) : 0; const avail = Math.max(0, m.size - used - res); return { used, avail, pct: m.size ? Math.ceil(used * 100 / (used + avail || 1)) : 0 }; };
X.disk.dfRow = dfRow;
C.df = (c, args) => {
  const o = opts(args, '', { 'human-readable': 'h', 'print-type': 'T', inodes: 'i' }); const F = o.f; const H = c.H; let ms = H.mounts;
  if (o.args.length) { ms = []; for (const a of o.args) { const p = norm(a, c.cwd); if (!node(H, p)) { c.err(`df: ${a}: No such file or directory\n`); return 1; } ms.push(mountOf(H, p)); } }
  if (o.args.length === 0 && !F.has('a')) ms = ms.filter(m => m.show !== false);
  const rows = ms.map(m => { const r = dfRow(H, m); const sz = x => F.has('h') ? (x ? fmt.hsize(x) : '0') : String(Math.round(x / 1024)); return [m.dev, m.fs, sz(m.size), sz(r.used), sz(r.avail), r.pct + '%', m.mp]; });
  const hd = ['Filesystem', 'Type', F.has('h') ? 'Size' : '1K-blocks', 'Used', F.has('h') ? 'Avail' : 'Available', 'Use%', 'Mounted on'];
  const all = [hd, ...rows]; const MINW = [14, 0, 5, 5, 5, 4, 0]; const w = hd.map((_, k) => Math.max(MINW[k], ...all.map(r => r[k].length)));
  c.out(all.map(r => [pad(r[0], w[0]), F.has('T') ? pad(r[1], w[1]) : null, lpad(r[2], w[2]), lpad(r[3], w[3]), lpad(r[4], w[4]), lpad(r[5], w[5]), r[6]].filter(x => x != null).join(' ')).join('\n') + '\n');
  return 0;
};

// ===================================================================== comptes, groupes, sudo
const isRoot = c => c.user === 'root';
const lockErr = (c, tool, f = '/etc/passwd') => { c.err(`${tool}: Permission denied.\n${tool}: cannot lock ${f}; try again later.\n`); return 1; };
function addLine(H, p, line) { const n = H.fs[p]; n.c = (n.c.endsWith('\n') || !n.c ? n.c : n.c + '\n') + line + '\n'; }
function editGroupMembers(H, gname0, f) { const n = H.fs['/etc/group']; n.c = n.c.split('\n').map(l => { const p = l.split(':'); if (p[0] !== gname0) return l; const m = (p[3] || '').split(',').filter(Boolean); p[3] = f(m).join(','); return p.join(':'); }).join('\n'); const gs = H.fs['/etc/gshadow']; if (gs) gs.c = gs.c.split('\n').map(l => { const p = l.split(':'); if (p[0] !== gname0) return l; p[3] = f((p[3] || '').split(',').filter(Boolean)).join(','); return p.join(':'); }).join('\n'); }
const nextId = (H, sys) => { const used = new Set([...pwAll(H).map(u => u.uid), ...grAll(H).map(g => g.gid)]); let i = sys ? 999 : 1000; while (used.has(i)) i += sys ? -1 : 1; return i; };
function createUser(c, name, o) {
  const H = c.H; const uid = o.uid != null ? o.uid : nextId(H, o.sys); let gid;
  if (o.group) { const g = gr(H, o.group) || gr(H, +o.group); gid = g.gid; } else { gid = gr(H, name) ? gr(H, name).gid : uid; if (!gr(H, name)) { addLine(H, '/etc/group', `${name}:x:${gid}:`); if (H.fs['/etc/gshadow']) addLine(H, '/etc/gshadow', `${name}:!::`); } }
  const home = o.home || '/home/' + name;
  addLine(H, '/etc/passwd', `${name}:x:${uid}:${gid}:${o.comment || ''}:${home}:${o.shell || '/bin/sh'}`);
  addLine(H, '/etc/shadow', `${name}:${o.pass ? '$y$j9T$' + fakeB64(name + 'salt', 22) + '$' + fakeB64(name + 'h', 43) : '!'}:${Math.floor(c.L.now / 864e5)}:0:99999:7::${o.exp ? Date.parse(o.exp) / 864e5 : ''}:`);
  for (const g of o.groups || []) editGroupMembers(H, g, m => m.includes(name) ? m : [...m, name]);
  if (o.mkhome) { mkHome(H, home, uid, gid, c.L.now); }
  return { uid, gid };
}
function mkHome(H, home, uid, gid, t) { if (H.fs[home]) return; H.fs[home] = { t: 'd', m: 0o700, u: uid, g: gid, mt: t }; for (const k of Object.keys(H.fs).filter(k => k.startsWith('/etc/skel/'))) { const n = clone(H.fs[k]); n.u = uid; n.g = gid; H.fs[home + k.slice(9)] = n; } }
function useraddArgs(args) { const o = { groups: [] }; const rest = []; for (let i = 0; i < args.length; i++) { const a = args[i]; switch (a) { case '-m': case '--create-home': o.mkhome = true; break; case '-M': o.mkhome = false; break; case '-r': case '--system': o.sys = true; break; case '-s': case '--shell': o.shell = args[++i]; break; case '-d': case '--home-dir': o.home = args[++i]; break; case '-g': case '--gid': o.group = args[++i]; break; case '-G': case '--groups': o.groups = args[++i].split(','); break; case '-c': case '--comment': o.comment = args[++i]; break; case '-u': case '--uid': o.uid = +args[++i]; break; case '-e': case '--expiredate': o.exp = args[++i]; break; case '-U': break; case '-N': break; default: if (/^-[mrMU]+$/.test(a)) { if (a.includes('m')) o.mkhome = true; if (a.includes('r')) o.sys = true; } else rest.push(a); } } o.rest = rest; return o; }
const validName = n => /^[a-z_][a-z0-9_.-]*\$?$/.test(n) && n.length <= 32;
C.useradd = (c, args) => {
  const H = c.H; if (!isRoot(c)) return lockErr(c, 'useradd');
  const o = useraddArgs(args); const name = o.rest[0];
  if (!name) { c.err('Usage: useradd [options] LOGIN\n       useradd -D\n       useradd -D [options]\n'); return 2; }
  if (!validName(name)) { c.err(`useradd: invalid user name '${name}': use --badname to ignore\n`); return 3; }
  if (o.exp && !/^\d{4}-\d\d-\d\d$/.test(o.exp)) { c.err(`useradd: invalid date '${o.exp}'\n`); return 3; }
  if (pw(H, name)) { c.err(`useradd: user '${name}' already exists\n`); return 9; }
  if (o.group && !gr(H, o.group) && !gr(H, +o.group)) { c.err(`useradd: group '${o.group}' does not exist\n`); return 6; }
  for (const g of o.groups) if (!gr(H, g)) { c.err(`useradd: group '${g}' does not exist\n`); return 6; }
  if (!o.group && gr(H, name)) { c.err(`useradd: group ${name} exists - if you want to add this user to that group, use -g.\n`); return 9; }
  createUser(c, name, o); jlog(c.L, H, 'useradd', `new user: name=${name}, UID=${pw(H, name).uid}, GID=${pw(H, name).gid}, home=${pw(H, name).home}, shell=${pw(H, name).shell}, from=/dev/pts/0`, 6);
  return 0;
};
C.adduser = (c, args) => {
  const H = c.H; const rest = []; let disabled = false, comment = null, shell = null, ingroup = null, home = null;
  for (let i = 0; i < args.length; i++) { const a = args[i]; if (a === '--disabled-password' || a === '--disabled-login') disabled = true; else if (a === '--gecos' || a === '--comment') comment = args[++i]; else if (a === '--shell') shell = args[++i]; else if (a === '--ingroup') ingroup = args[++i]; else if (a === '--home') home = args[++i]; else if (a === '--quiet' || a === '-q') { /* rien */ } else if (a.startsWith('--')) { c.err(`Unknown option: ${a.slice(2)}\n`); return 1; } else rest.push(a); }
  if (!isRoot(c)) { c.err('fatal: Only root may add a user or group to the system.\n'); return 1; }
  if (rest.length === 2) { const [u, g] = rest; if (!pw(H, u)) { c.err(`fatal: The user \`${u}' does not exist.\n`); return 1; } if (!gr(H, g)) { c.err(`fatal: The group \`${g}' does not exist.\n`); return 1; } if (gr(H, g).mem.includes(u)) { c.err(`info: The user \`${u}' is already a member of \`${g}'.\n`); return 0; } c.out(`info: Adding user \`${u}' to group \`${g}' ...\n`); editGroupMembers(H, g, m => [...m, u]); return 0; }
  const name = rest[0]; if (!name || rest.length > 2) { c.err('fatal: Only one or two names allowed.\n'); return 1; }
  if (!/^[a-z][-a-z0-9_]*\$?$/.test(name)) { c.err(`fatal: Please enter a username matching the regular expression\nconfigured via the NAME_REGEX configuration variable.  Use the\n\`--allow-bad-names' option to relax this check or reconfigure\nNAME_REGEX in configuration.\n`); return 1; }
  if (pw(H, name)) { c.err(`fatal: The user \`${name}' already exists.\n`); return 1; }
  if (ingroup && !gr(H, ingroup)) { c.err(`fatal: The group \`${ingroup}' does not exist.\n`); return 1; }
  if (!ingroup && gr(H, name)) { c.err(`fatal: The group \`${name}' already exists.\n`); return 1; }
  const uid = nextId(H, false); home = home || '/home/' + name;
  c.out(`info: Adding user \`${name}' ...\ninfo: Selecting UID/GID from range 1000 to 59999 ...\n${ingroup ? '' : `info: Adding new group \`${name}' (${uid}) ...\n`}info: Adding new user \`${name}' (${uid}) with group \`${ingroup || name} (${ingroup ? gr(H, ingroup).gid : uid})' ...\ninfo: Creating home directory \`${home}' ...\ninfo: Copying files from \`/etc/skel' ...\n`);
  createUser(c, name, { uid, group: ingroup, home, mkhome: true, shell: shell || '/bin/bash', comment: comment || '', pass: false, groups: ['users'] });
  jlog(c.L, H, 'useradd', `new user: name=${name}, UID=${uid}, GID=${uid}, home=${home}, shell=${shell || '/bin/bash'}, from=/dev/pts/0`, 6);
  const tail = io => { (io || c).out(`info: Adding new user \`${name}' to supplemental / extra groups \`users' ...\ninfo: Adding user \`${name}' to group \`users' ...\n`); return 0; };
  if (disabled) return tail();
  if (!c.interactive) { c.err('passwd: Authentication token manipulation error\npasswd: password unchanged\n'); return tail(); }
  const setGecos = v => { const n = H.fs['/etc/passwd']; n.c = n.c.replace(new RegExp(`^(${name}:x:\\d+:\\d+:)[^:]*`, 'm'), (m, a) => a + v); };
  const fields = ['Full Name', 'Room Number', 'Work Phone', 'Home Phone', 'Other']; let vals = [];
  const askField = k => ({ ask: `\t${fields[k]} []: `, cont: (l, io) => { vals.push(l.replace(/[:,]/g, ' ')); if (k + 1 < fields.length) return askField(k + 1); return { ask: 'Is the information correct? [Y/n] ', cont: (yn, io2) => { if (/^n/i.test(yn)) { vals = []; return askField(0); } setGecos(vals.join(',')); return tail(io2); } }; } });
  const after = io => { if (comment != null) return tail(io); io.out(`Changing the user information for ${name}\nEnter the new value, or press ENTER for the default\n`); return askField(0); };
  const askPass = () => { let p1 = ''; return { ask: 'New password: ', secret: true, cont: l => { p1 = l; return { ask: 'Retype new password: ', secret: true, cont: (l2, io) => { if (!l2 || l2 !== p1) { io.out(`${l2 !== p1 ? 'Sorry, passwords do not match.' : 'No password has been supplied.'}\npasswd: Authentication token manipulation error\npasswd: password unchanged\n`); return { ask: 'Try again? [y/N] ', cont: (yn, io2) => /^y/i.test(yn) ? askPass() : after(io2) }; } setPass(H, name, c.L, l2); io.out('passwd: password updated successfully\n'); return after(io); } }; } }; };
  return askPass();
};
const setPass = (H, name, L, clear) => { const n = H.fs['/etc/shadow']; const h = '$y$j9T$' + fakeB64(name + L.now, 22) + '$' + fakeB64(name + L.now + 'h', 43); n.c = n.c.replace(new RegExp(`^${name}:[^:]*:`, 'm'), () => `${name}:${h}:`); H.pw = H.pw || {}; H.pw[name] = clear; };
C.passwd = (c, args) => {
  const H = c.H; const o = opts(args); const who = o.args[0] || c.user;
  if (o.f.has('S')) { const u = pw(H, who); if (!u) { c.err(`passwd: user '${who}' does not exist\n`); return 1; } if (!isRoot(c) && who !== c.user) { c.err('passwd: You may not view or modify password information for ' + who + '.\n'); return 1; } const sh = (H.fs['/etc/shadow'].c.split('\n').find(l => l.startsWith(who + ':')) || '').split(':'); c.out(`${who} ${sh[1] && sh[1].startsWith('!') ? 'L' : sh[1] === '' ? 'NP' : 'P'} ${fmt.iso(c.L.now)} 0 99999 7 -1\n`); return 0; }
  if (!pw(H, who)) { c.err(`passwd: user '${who}' does not exist\n`); return 1; }
  if (!isRoot(c) && who !== c.user) { c.err(`passwd: You may not view or modify password information for ${who}.\n`); return 1; }
  if (o.f.has('l') || o.f.has('u')) { if (!isRoot(c)) { c.err('passwd: Permission denied.\n'); return 1; } const n = H.fs['/etc/shadow']; n.c = n.c.replace(new RegExp(`^${who}:(!?)`, 'm'), o.f.has('l') ? `${who}:!` : `${who}:`); c.out('passwd: password changed.\n'); return 0; }
  if (!c.interactive) { c.err('passwd: Authentication token manipulation error\npasswd: password unchanged\n'); return 1; }
  let p1 = '';
  const second = { ask: 'Retype new password: ', secret: true, cont: (l, io) => { if (l !== p1) { io.out('Sorry, passwords do not match.\npasswd: Authentication token manipulation error\npasswd: password unchanged\n'); return 10; } if (!l) { io.out('No password has been supplied.\npasswd: Authentication token manipulation error\npasswd: password unchanged\n'); return 10; } setPass(H, who, c.L, l); io.out('passwd: password updated successfully\n'); return 0; } };
  const first = { ask: 'New password: ', secret: true, cont: l => { p1 = l; return second; } };
  if (!isRoot(c)) { c.out(`Changing password for ${who}.\n`); return { ask: 'Current password: ', secret: true, cont: (l, io) => { if (l !== (H.pw || {})[who]) { io.out('passwd: Authentication token manipulation error\npasswd: password unchanged\n'); return 10; } return first; } }; }
  return first;
};
C.usermod = (c, args) => {
  const H = c.H; if (!isRoot(c)) return lockErr(c, 'usermod');
  let append = false, groups = null, shell = null, lock = 0, home = null, move = false, comment = null, pgroup = null; const rest = [];
  for (let i = 0; i < args.length; i++) { const a = args[i]; if (a === '-a' || a === '--append') append = true; else if (a === '-G' || a === '--groups') groups = args[++i].split(','); else if (a === '-aG') { append = true; groups = args[++i].split(','); } else if (a === '-s' || a === '--shell') shell = args[++i]; else if (a === '-L' || a === '--lock') lock = 1; else if (a === '-U' || a === '--unlock') lock = -1; else if (a === '-d') home = args[++i]; else if (a === '-m') move = true; else if (a === '-c') comment = args[++i]; else if (a === '-g') pgroup = args[++i]; else rest.push(a); }
  const name = rest[0]; if (!name) { c.err('Usage: usermod [options] LOGIN\n'); return 2; }
  const u = pw(H, name); if (!u) { c.err(`usermod: user '${name}' does not exist\n`); return 6; }
  if (groups) { for (const g of groups) if (!gr(H, g)) { c.err(`usermod: group '${g}' does not exist\n`); return 6; } if (!append) for (const g of grAll(H)) if (g.mem.includes(name) && !groups.includes(g.name)) editGroupMembers(H, g.name, m => m.filter(x => x !== name)); for (const g of groups) editGroupMembers(H, g, m => m.includes(name) ? m : [...m, name]); }
  const pwn = H.fs['/etc/passwd'];
  const setF = (k, v) => { pwn.c = pwn.c.split('\n').map(l => { const p = l.split(':'); if (p[0] !== name) return l; p[k] = v; return p.join(':'); }).join('\n'); };
  if (shell) setF(6, shell); if (comment != null) setF(4, comment); if (pgroup) { const g = gr(H, pgroup); if (!g) { c.err(`usermod: group '${pgroup}' does not exist\n`); return 6; } setF(3, String(g.gid)); }
  if (home) { setF(5, home); if (move && H.fs[u.home]) { for (const k of [u.home, ...under(H, u.home)]) { H.fs[home + k.slice(u.home.length)] = H.fs[k]; delete H.fs[k]; } } }
  if (lock) { const n = H.fs['/etc/shadow']; n.c = n.c.replace(new RegExp(`^${name}:(!?)`, 'm'), lock > 0 ? `${name}:!` : `${name}:`); }
  return 0;
};
C.userdel = (c, args) => { const H = c.H; if (!isRoot(c)) return lockErr(c, 'userdel'); const o = opts(args, '', { remove: 'r', force: 'f' }); const name = o.args[0]; const u = pw(H, name); if (!u) { c.err(`userdel: user '${name}' does not exist\n`); return 6; } if (H.procs.some(p => p.user === name)) { const p = H.procs.find(x => x.user === name); c.err(`userdel: user ${name} is currently used by process ${p.pid}\n`); return 8; }
  for (const f of ['/etc/passwd', '/etc/shadow']) H.fs[f].c = H.fs[f].c.split('\n').filter(l => !l.startsWith(name + ':')).join('\n');
  for (const g of grAll(H)) if (g.mem.includes(name)) editGroupMembers(H, g.name, m => m.filter(x => x !== name));
  const pg = gr(H, name); if (pg && pg.gid === u.gid && !pwAll(H).some(x => x.gid === pg.gid)) H.fs['/etc/group'].c = H.fs['/etc/group'].c.split('\n').filter(l => !l.startsWith(name + ':')).join('\n');
  if (o.f.has('r')) { c.err(`userdel: ${name} mail spool (/var/mail/${name}) not found\n`); for (const k of [u.home, ...under(H, u.home)]) delete H.fs[k]; }
  return 0; };
C.deluser = (c, args) => { if (!isRoot(c)) { c.err('fatal: Only root may remove a user or group from the system.\n'); return 1; } const o = opts(args, '', { 'remove-home': 'r' }); if (o.args.length === 2) { const [u, g] = o.args; if (!gr(c.H, g) || !gr(c.H, g).mem.includes(u)) { c.err(`fatal: The user \`${u}' is not a member of group \`${g}'.\n`); return 6; } c.out(`info: Removing user \`${u}' from group \`${g}' ...\n`); editGroupMembers(c.H, g, m => m.filter(x => x !== u)); return 0; } c.out(`info: Removing crontab ...\ninfo: Removing user \`${o.args[0]}' ...\n`); return C.userdel(c, [...(o.f.has('r') ? ['-r'] : []), o.args[0]]); };
C.groupadd = (c, args) => { const H = c.H; if (!isRoot(c)) return lockErr(c, 'groupadd', '/etc/group'); const o = opts(args, 'g', { system: 'r' }); const name = o.args[0]; if (!name) { c.err('Usage: groupadd [options] GROUP\n'); return 2; } if (gr(H, name)) { c.err(`groupadd: group '${name}' already exists\n`); return 9; } if (!validName(name)) { c.err(`groupadd: '${name}' is not a valid group name\n`); return 3; } const gid = o.v.g ? +o.v.g : nextId(H, o.f.has('r')); addLine(H, '/etc/group', `${name}:x:${gid}:`); if (H.fs['/etc/gshadow']) addLine(H, '/etc/gshadow', `${name}:!::`); jlog(c.L, H, 'groupadd', `group added to /etc/group: name=${name}, GID=${gid}`, 6); return 0; };
C.addgroup = (c, args) => { if (!isRoot(c)) { c.err('fatal: Only root may add a user or group to the system.\n'); return 1; } const name = args.filter(a => !a.startsWith('-'))[0]; if (gr(c.H, name)) { c.err(`fatal: The group \`${name}' already exists.\n`); return 1; } const gid = nextId(c.H, false); c.out(`info: Selecting GID from range 1000 to 59999 ...\ninfo: Adding group \`${name}' (GID ${gid}) ...\n`); addLine(c.H, '/etc/group', `${name}:x:${gid}:`); return 0; };
C.groupdel = (c, args) => { const H = c.H; if (!isRoot(c)) return lockErr(c, 'groupdel', '/etc/group'); const name = args[0]; const g = gr(H, name); if (!g) { c.err(`groupdel: group '${name}' does not exist\n`); return 6; } const pu = pwAll(H).find(u => u.gid === g.gid); if (pu) { c.err(`groupdel: cannot remove the primary group of user '${pu.name}'\n`); return 8; } H.fs['/etc/group'].c = H.fs['/etc/group'].c.split('\n').filter(l => !l.startsWith(name + ':')).join('\n'); return 0; };
C.gpasswd = (c, args) => { const H = c.H; const o = opts(args, 'ad'); const g = o.args[0]; if (!isRoot(c)) { c.err('gpasswd: Permission denied.\n'); return 1; } if (!gr(H, g)) { c.err(`gpasswd: group '${g}' does not exist in /etc/group\n`); return 3; }
  if (o.v.a) { if (!pw(H, o.v.a)) { c.err(`gpasswd: user '${o.v.a}' does not exist\n`); return 3; } c.out(`Adding user ${o.v.a} to group ${g}\n`); editGroupMembers(H, g, m => m.includes(o.v.a) ? m : [...m, o.v.a]); return 0; }
  if (o.v.d) { if (!gr(H, g).mem.includes(o.v.d)) { c.err(`gpasswd: user '${o.v.d}' is not a member of '${g}'\n`); return 3; } c.out(`Removing user ${o.v.d} from group ${g}\n`); editGroupMembers(H, g, m => m.filter(x => x !== o.v.d)); return 0; }
  c.err('(simulation) gpasswd : utilise -a UTILISATEUR ou -d UTILISATEUR.\n'); return 2; };
C.id = (c, args) => { const H = c.H; const who = args.filter(a => !a.startsWith('-'))[0] || c.user; const u = pw(H, who); if (!u) { c.err(`id: '${who}': no such user\n`); return 1; } const gs = gids(H, who); if (args.includes('-u')) { c.out(u.uid + '\n'); return 0; } if (args.includes('-g')) { c.out(u.gid + '\n'); return 0; } if (args.includes('-Gn') || args.includes('-nG')) { c.out(gs.map(g => gname(H, g)).join(' ') + '\n'); return 0; } if (args.includes('-un') || args.includes('-nu')) { c.out(u.name + '\n'); return 0; } c.out(`uid=${u.uid}(${u.name}) gid=${u.gid}(${gname(H, u.gid)}) groups=${gs.map(g => `${g}(${gname(H, g)})`).join(',')}\n`); return 0; };
C.groups = (c, args) => { const H = c.H; const ws = args.length ? args : [c.user]; for (const w of ws) { if (!pw(H, w)) { c.err(`groups: '${w}': no such user\n`); return 1; } c.out((args.length ? w + ' : ' : '') + gids(H, w).map(g => gname(H, g)).join(' ') + '\n'); } return 0; };
C.whoami = c => { c.out(c.user + '\n'); return 0; };
C.getent = (c, args) => { const H = c.H; const [db, key] = args; if (db === 'passwd' || db === 'group' || db === 'shadow') { if (db === 'shadow' && !isRoot(c)) return 2; const f = H.fs['/etc/' + db].c; const L2 = lines(f).filter(l => l && !l.startsWith('#')); const sel = key ? L2.filter(l => l.split(':')[0] === key || l.split(':')[2] === key) : L2; if (!sel.length) return 2; c.out(sel.join('\n') + '\n'); return 0; } c.err(`Unknown database: ${db}\nTry \`getent --help' or \`getent --usage' for more information.\n`); return 1; };
// sudo : le mot de passe est demandé avant l'exécution de la ligne (voir exec dans engine.js)
C.sudo = (c, args) => {
  const H = c.H; let i = 0; let asUser = 'root', shell = false, login = false;
  for (; i < args.length; i++) { const a = args[i];
    if (a === '-u') { asUser = args[++i]; continue; } if (a === '-iu') { shell = login = true; asUser = args[++i]; continue; }
    if (a === '-i') { shell = login = true; continue; } if (a === '-s') { shell = true; continue; } if (a === '-H' || a === '-E') continue;
    if (a === '-l') { if (!isSudoer(H, c.user)) { c.out(`Sorry, user ${c.user} may not run sudo on ${H.name}.\n`); return 1; } c.out(`Matching Defaults entries for ${c.user} on ${H.name}:\n    env_reset, mail_badpass, secure_path=/usr/local/sbin\\:/usr/local/bin\\:/usr/sbin\\:/usr/bin\\:/sbin\\:/bin, use_pty\n\nUser ${c.user} may run the following commands on ${H.name}:\n    (ALL : ALL) ALL\n`); return 0; }
    if (a === '-k' || a === '-K') { if (c.S) c.S.sudo = {}; return 0; } if (a === '-v') return isSudoer(H, c.user) ? 0 : (c.err(`Sorry, user ${c.user} may not run sudo on ${H.name}.\n`), 1);
    break; }
  const cmd = args.slice(i);
  if (!cmd.length && !shell) { c.err('usage: sudo -h | -K | -k | -V\nusage: sudo -v [-ABkNnS] [-g group] [-h host] [-p prompt] [-u user]\nusage: sudo -l [-ABkNnS] [-g group] [-h host] [-p prompt] [-U user]\n            [-u user] [command [arg ...]]\n'); return 1; }
  if (c.user !== 'root' && !isSudoer(H, c.user)) { c.err(`${c.user} is not in the sudoers file.\n`); jlog(c.L, H, 'sudo', `${pad(c.user, 8)} : user NOT in sudoers ; TTY=pts/0 ; PWD=${c.cwd} ; USER=root ; COMMAND=${cmd.join(' ')}`, 2); return 1; }
  if (!pw(H, asUser)) { c.err(`sudo: unknown user ${asUser}\nsudo: error initializing audit plugin sudoers_audit\n`); return 1; }
  jlog(c.L, H, 'sudo', `${pad(c.user, 8)} : TTY=pts/0 ; PWD=${c.cwd} ; USER=${asUser} ; COMMAND=${shell && !cmd.length ? '/bin/bash' : (which(H, cmd[0]) || cmd[0]) + (cmd.length > 1 ? ' ' + cmd.slice(1).join(' ') : '')}`, 5);
  if (shell && !cmd.length) { if (!c.interactive) { c.err('(simulation) sudo -i s\'utilise seul sur sa ligne.\n'); return 1; } c.ctx.pushShell = { user: asUser, cwd: login ? pw(H, asUser).home : c.cwd, kind: 'sudo' }; return 0; }
  if (BUILTIN[cmd[0]] && !CMD[cmd[0]] && !['echo', 'pwd', 'test', 'true', 'false', 'printf', 'kill'].includes(cmd[0])) { c.err(`sudo: ${cmd[0]}: command not found\n${cmd[0] === 'cd' ? `sudo: "${cmd[0]}" is a shell built-in command, it cannot be run directly.\nsudo: the -s option may be used to run a privileged shell.\nsudo: the -D option may be used to run a command in a specific directory.\n` : ''}`); return 1; }
  if (!BUILTIN[cmd[0]] && !cmd[0].includes('/') && !which(H, cmd[0])) { c.err(`sudo: ${cmd[0]}: command not found\n`); return 1; }
  if (c.S && asUser !== 'root') note(c, 'asuser', `${H.name}:${asUser}`);
  const sub = Object.assign({}, c.ctx, { user: asUser, vars: Object.assign({}, c.ctx.vars, { HOME: pw(H, asUser).home, USER: asUser, LOGNAME: asUser }), umask: 0o022 });
  const r = dispatch(cmd, sub, c.io, { interactive: c.interactive });
  if (sub.pushShell) c.ctx.pushShell = sub.pushShell;
  return r;
};
C.su = (c, args) => { const H = c.H; const rest = args.filter(a => a !== '-' && a !== '-l' && a !== '--login'); const login = args.length !== rest.length; const who = rest[0] || 'root';
  const u = pw(H, who); if (!u) { c.err(`su: user ${who} does not exist or the user entry does not contain all the required fields\n`); return 1; }
  const go = () => { if (/nologin$|false$/.test(u.shell)) { c.out('This account is currently not available.\n'); return 1; } c.ctx.pushShell = { user: who, cwd: login ? u.home : c.cwd, kind: 'su' }; if (c.S) note(c, 'asuser', `${H.name}:${who}`); return 0; };
  if (!c.interactive) { c.err('su: must be run from a terminal\n'); return 1; }
  if (isRoot(c)) return go();
  return { ask: 'Password: ', secret: true, cont: (l, io) => { if (l && l === (H.pw || {})[who] && !locked(H, who)) return go(); io.err('su: Authentication failure\n'); return 1; } };
};
const locked = (H, who) => { const f = (H.fs['/etc/shadow'].c.split('\n').find(l => l.startsWith(who + ':')) || '::').split(':')[1]; return f === '' || /^[!*]/.test(f); };
X.locked = locked;

// ===================================================================== droits : chmod, chown
function parseMode(spec, cur, isDir) {
  if (/^[0-7]{1,4}$/.test(spec)) { const v = parseInt(spec, 8); return spec.length <= 3 ? (cur & 0o7000 & (isDir ? 0o7000 : 0)) | v : v; }
  let m = cur;
  for (const part of spec.split(',')) {
    const r = /^([ugoa]*)([-+=])([rwxXst]*|[ugo])$/.exec(part); if (!r) return null;
    const who = r[1] || 'a'; const op = r[2]; let bits = 0;
    const perm = r[3];
    if (/^[ugo]$/.test(perm)) { const src = perm === 'u' ? (cur >> 6) & 7 : perm === 'g' ? (cur >> 3) & 7 : cur & 7; for (const w of who.replace('a', 'ugo')) bits |= src << (w === 'u' ? 6 : w === 'g' ? 3 : 0); }
    else for (const ch of perm) for (const w of who.replace('a', 'ugo')) { const sh = w === 'u' ? 6 : w === 'g' ? 3 : 0; if (ch === 'r') bits |= 4 << sh; if (ch === 'w') bits |= 2 << sh; if (ch === 'x' || (ch === 'X' && (isDir || (cur & 0o111)))) bits |= 1 << sh; if (ch === 's') { if (w === 'u') bits |= 0o4000; if (w === 'g') bits |= 0o2000; } if (ch === 't') bits |= 0o1000; }
    if (op === '+') m |= bits; else if (op === '-') m &= ~bits; else { let mask = 0; for (const w of who.replace('a', 'ugo')) mask |= w === 'u' ? 0o4700 : w === 'g' ? 0o2070 : 0o1007; m = (m & ~mask) | bits; }
  }
  return m;
}
X.parseMode = parseMode;
const recurse = (H, p, rec) => rec && node(H, p) && node(H, p).t === 'd' ? [p, ...under(H, real(H, p))] : [p];
C.chmod = (c, args) => {
  const H = c.H; const rec = args.includes('-R') || args.includes('--recursive'); const a2 = args.filter(a => a !== '-R' && a !== '--recursive' && a !== '-v' && a !== '-c'); const spec = a2[0]; const files = a2.slice(1);
  if (!spec || !files.length) { c.err(`chmod: missing operand${spec ? ` after '${spec}'` : ''}\nTry 'chmod --help' for more information.\n`); return 1; }
  let code = 0;
  for (const f of files) { const p = norm(f, c.cwd); if (!node(H, p)) { c.err(`chmod: cannot access '${f}': No such file or directory\n`); code = 1; continue; }
    for (const q of recurse(H, p, rec)) { const r = real(H, q); const n = H.fs[r]; if (!n || n.t === 'l') continue; const u = pw(H, c.user); if (!isRoot(c) && u.uid !== n.u) { c.err(`chmod: changing permissions of '${q === p ? f : q}': Operation not permitted\n`); code = 1; continue; }
      const nm = parseMode(spec, n.m, n.t === 'd'); if (nm == null) { c.err(`chmod: invalid mode: '${spec}'\nTry 'chmod --help' for more information.\n`); return 1; }
      n.m = nm; } }
  return code;
};
C.chown = (c, args) => {
  const H = c.H; const rec = args.includes('-R'); const a2 = args.filter(a => !/^-[Rvhc]$/.test(a)); const spec = a2[0]; const files = a2.slice(1);
  if (!spec || !files.length) { c.err(`chown: missing operand${spec ? ` after '${spec}'` : ''}\nTry 'chown --help' for more information.\n`); return 1; }
  const m = /^([^:.]*)(?:[:.](.*))?$/.exec(spec); let uid = null, gid = null;
  if (m[1]) { const u = pw(H, m[1]) || (/^\d+$/.test(m[1]) ? { uid: +m[1], gid: +m[1] } : null); if (!u) { c.err(`chown: invalid user: '${spec}'\n`); return 1; } uid = u.uid; if (m[2] === '') gid = u.gid; }
  if (m[2]) { const g = gr(H, m[2]) || (/^\d+$/.test(m[2]) ? { gid: +m[2] } : null); if (!g) { c.err(`chown: invalid group: '${spec}'\n`); return 1; } gid = g.gid; }
  let code = 0;
  for (const f of files) { const p = norm(f, c.cwd); if (!node(H, p)) { c.err(`chown: cannot access '${f}': No such file or directory\n`); code = 1; continue; }
    for (const q of recurse(H, p, rec)) { const n = H.fs[real(H, q)]; if (!n) continue; if (!isRoot(c)) { const me = pw(H, c.user); if (uid != null && uid !== n.u || n.u !== me.uid || (gid != null && !gids(H, c.user).includes(gid))) { c.err(`chown: changing ownership of '${q === p ? f : q}': Operation not permitted\n`); code = 1; continue; } } if (uid != null) n.u = uid; if (gid != null) n.g = gid; if (n.t === 'f' && uid != null) n.m &= ~0o6000; } }
  return code;
};
C.chgrp = (c, args) => { const rec = args.includes('-R'); const a2 = args.filter(a => a !== '-R'); if (!gr(c.H, a2[0])) { c.err(`chgrp: invalid group: '${a2[0]}'\n`); return 1; } return C.chown(c, [...(rec ? ['-R'] : []), ':' + a2[0], ...a2.slice(1)]); };
// ===================================================================== aide des commandes : « commande --help » et « man commande »
// use : syntaxe ; short : ligne NAME ; desc : description ; opts : options montrées ; ok/long/val : options acceptées par le simulateur ; fr : traduction courte
const DOC = X.DOC = {
  ls: { short: 'list directory contents', use: ['ls [OPTION]... [FILE]...'], desc: 'List information about the FILEs (the current directory by default).\nSort entries alphabetically if none of -cftuvSUX nor --sort is specified.', ok: 'lahtrRdS1nFAsi', long: ['all', 'almost-all', 'human-readable', 'directory', 'recursive', 'color', 'help'],
    opts: [['-a, --all', 'do not ignore entries starting with .'], ['-A, --almost-all', 'do not list implied . and ..'], ['-d, --directory', 'list directories themselves, not their contents'], ['-h, --human-readable', 'with -l and -s, print sizes like 1K 234M 2G etc.'], ['-l', 'use a long listing format'], ['-r, --reverse', 'reverse order while sorting'], ['-R, --recursive', 'list subdirectories recursively'], ['-S', 'sort by file size, largest first'], ['-t', 'sort by time, newest first; see --time']], fr: 'ls liste le contenu d\'un dossier. -a montre aussi les fichiers cachés, -l donne le détail, -h écrit des tailles lisibles.' },
  cat: { short: 'concatenate files and print on the standard output', use: ['cat [OPTION]... [FILE]...'], desc: 'Concatenate FILE(s) to standard output.\n\nWith no FILE, or when FILE is -, read standard input.', ok: 'nAbeEstTuv', long: ['number', 'help'], opts: [['-n, --number', 'number all output lines'], ['-s, --squeeze-blank', 'suppress repeated empty output lines']], fr: 'cat affiche le contenu d\'un ou plusieurs fichiers. -n numérote les lignes.' },
  head: { short: 'output the first part of files', use: ['head [OPTION]... [FILE]...'], desc: 'Print the first 10 lines of each FILE to standard output.\nWith more than one FILE, precede each with a header giving the file name.', ok: 'ncqv', val: 'nc', long: ['lines', 'help'], opts: [['-n, --lines=[-]NUM', 'print the first NUM lines instead of the first 10;\n                             with the leading \'-\', print all but the last\n                             NUM lines of each file']], fr: 'head affiche le début d\'un fichier : 10 lignes, ou le nombre donné après -n.' },
  tail: { short: 'output the last part of files', use: ['tail [OPTION]... [FILE]...'], desc: 'Print the last 10 lines of each FILE to standard output.\nWith more than one FILE, precede each with a header giving the file name.', ok: 'nfFcqv', val: 'nc', long: ['lines', 'follow', 'help'], opts: [['-f, --follow[={name|descriptor}]', 'output appended data as the file grows'], ['-n, --lines=[+]NUM', 'output the last NUM lines, instead of the last 10']], fr: 'tail affiche la fin d\'un fichier : 10 lignes, ou le nombre donné après -n.' },
  wc: { short: 'print newline, word, and byte counts for each file', use: ['wc [OPTION]... [FILE]...'], desc: 'Print newline, word, and byte counts for each FILE, and a total line if\nmore than one FILE is specified.', ok: 'lwcmL', long: ['lines', 'words', 'bytes', 'help'], opts: [['-c, --bytes', 'print the byte counts'], ['-l, --lines', 'print the newline counts'], ['-w, --words', 'print the word counts']], fr: 'wc compte. -l compte les lignes, -w les mots, -c les octets.' },
  grep: { short: 'print lines that match patterns', use: ['grep [OPTION]... PATTERNS [FILE]...'], desc: 'Search for PATTERNS in each FILE.\nExample: grep -i \'hello world\' menu.h main.c', ok: 'eABCmfivcrRnlqEFowhHs', val: 'eABCmf', long: ['ignore-case', 'invert-match', 'count', 'recursive', 'line-number', 'files-with-matches', 'quiet', 'extended-regexp', 'fixed-strings', 'only-matching', 'word-regexp', 'color', 'no-filename', 'include', 'help'], opts: [['-i, --ignore-case', 'ignore case distinctions in patterns and data'], ['-v, --invert-match', 'select non-matching lines'], ['-n, --line-number', 'print line number with output lines'], ['-c, --count', 'print only a count of selected lines per FILE'], ['-r, --recursive', 'like --directories=recurse']], fr: 'grep garde les lignes qui contiennent un texte. -i ignore les majuscules, -c compte, -v garde les autres lignes, -n donne le numéro de ligne.' },
  sort: { short: 'sort lines of text files', use: ['sort [OPTION]... [FILE]...'], desc: 'Write sorted concatenation of all FILE(s) to standard output.', ok: 'ktonruhfb', val: 'kto', long: ['numeric', 'reverse', 'unique', 'human-numeric-sort', 'help'], opts: [['-n, --numeric-sort', 'compare according to string numerical value'], ['-r, --reverse', 'reverse the result of comparisons'], ['-u, --unique', 'output only the first of lines with equal keys']], fr: 'sort trie les lignes. -r inverse l\'ordre, -n trie des nombres, -u retire les doublons.' },
  mkdir: { short: 'make directories', use: ['mkdir [OPTION]... DIRECTORY...'], desc: 'Create the DIRECTORY(ies), if they do not already exist.', ok: 'mpv', val: 'm', long: ['mode', 'parents', 'verbose', 'help'], opts: [['-m, --mode=MODE', 'set file mode (as in chmod), not a=rwx - umask'], ['-p, --parents', 'no error if existing, make parent directories as needed'], ['-v, --verbose', 'print a message for each created directory']], fr: 'mkdir crée un dossier. -p crée aussi les dossiers parents qui manquent.' },
  rmdir: { short: 'remove empty directories', use: ['rmdir [OPTION]... DIRECTORY...'], desc: 'Remove the DIRECTORY(ies), if they are empty.', ok: 'pv', long: ['help'], opts: [['-p, --parents', 'remove DIRECTORY and its ancestors']], fr: 'rmdir supprime un dossier, seulement s\'il est vide.' },
  touch: { short: 'change file timestamps', use: ['touch [OPTION]... FILE...'], desc: 'Update the access and modification times of each FILE to the current time.\n\nA FILE argument that does not exist is created empty, unless -c or -h\nis supplied.', ok: 'acm', long: ['help'], opts: [['-c, --no-create', 'do not create any files']], fr: 'touch met à jour la date d\'un fichier, et le crée vide s\'il n\'existe pas.' },
  cp: { short: 'copy files and directories', use: ['cp [OPTION]... [-T] SOURCE DEST', 'cp [OPTION]... SOURCE... DIRECTORY'], desc: 'Copy SOURCE to DEST, or multiple SOURCE(s) to DIRECTORY.', ok: 'rRafvpit', val: 't', long: ['recursive', 'archive', 'force', 'verbose', 'preserve', 'help'], opts: [['-i, --interactive', 'prompt before overwrite (overrides a previous -n option)'], ['-p', 'same as --preserve=mode,ownership,timestamps'], ['-R, -r, --recursive', 'copy directories recursively'], ['-v, --verbose', 'explain what is being done']], fr: 'cp copie : d\'abord ce que tu copies, puis où. -r pour un dossier entier.' },
  mv: { short: 'move (rename) files', use: ['mv [OPTION]... [-T] SOURCE DEST', 'mv [OPTION]... SOURCE... DIRECTORY'], desc: 'Rename SOURCE to DEST, or move SOURCE(s) to DIRECTORY.', ok: 'fvint', val: 't', long: ['force', 'verbose', 'help'], opts: [['-f, --force', 'do not prompt before overwriting'], ['-i, --interactive', 'prompt before overwrite'], ['-v, --verbose', 'explain what is being done']], fr: 'mv déplace un fichier, ou change son nom : c\'est le même geste.' },
  rm: { short: 'remove files or directories', use: ['rm [OPTION]... [FILE]...'], desc: 'Remove (unlink) the FILE(s).', ok: 'rRfiIvd', long: ['recursive', 'force', 'help', 'no-preserve-root'], opts: [['-f, --force', 'ignore nonexistent files and arguments, never prompt'], ['-i', 'prompt before every removal'], ['-r, -R, --recursive', 'remove directories and their contents recursively'], ['-v, --verbose', 'explain what is being done']], fr: 'rm supprime sans corbeille. -i demande confirmation, -r supprime un dossier et tout son contenu.' },
  chmod: { short: 'change file mode bits', use: ['chmod [OPTION]... MODE[,MODE]... FILE...', 'chmod [OPTION]... OCTAL-MODE FILE...'], desc: 'Change the mode of each FILE to MODE.', opts: [['-R, --recursive', 'change files and directories recursively'], ['-v, --verbose', 'output a diagnostic for every file processed']], tail: 'Each MODE is of the form \'[ugoa]*([-+=]([rwxXst]*|[ugo]))+|[-+=][0-7]+\'.\n', fr: 'chmod change les droits. Lettres : u, g, o, a, puis +, - ou =, puis r, w, x. Ou trois chiffres, comme 640.' },
  chown: { short: 'change file owner and group', use: ['chown [OPTION]... [OWNER][:[GROUP]] FILE...'], desc: 'Change the owner and/or group of each FILE to OWNER and/or GROUP.', opts: [['-R, --recursive', 'operate on files and directories recursively'], ['-v, --verbose', 'output a diagnostic for every file processed']], fr: 'chown change le propriétaire, et le groupe si tu écris propriétaire:groupe.' },
  chgrp: { short: 'change group ownership', use: ['chgrp [OPTION]... GROUP FILE...'], desc: 'Change the group of each FILE to GROUP.', opts: [['-R, --recursive', 'operate on files and directories recursively']], fr: 'chgrp change seulement le groupe.' },
  find: { short: 'search for files in a directory hierarchy', use: ['find [-H] [-L] [-P] [-Olevel] [-D debugopts] [path...] [expression]'], desc: 'Default path is the current directory; default expression is -print.', opts: [['-name PATTERN', 'base of file name matches shell pattern PATTERN'], ['-type [f|d|l]', 'file is a regular file, a directory, a symbolic link'], ['-user NAME', 'file is owned by user NAME']], fr: 'find cherche des fichiers : où chercher, puis -name et le nom.' },
  man: { short: 'an interface to the system reference manuals', use: ['man [OPTION...] [SECTION] PAGE...'], desc: 'man is the system\'s manual pager. Each page argument given to man is\nnormally the name of a program, utility or function.', opts: [['-k, --apropos', 'equivalent to apropos: search the short descriptions']], fr: 'man ouvre la page de manuel d\'une commande. Dans un vrai terminal, q ferme la page.' },
  id: { short: 'print real and effective user and group IDs', use: ['id [OPTION]... [USER]...'], desc: 'Print user and group information for each specified USER,\nor (when USER omitted) for the current process.', opts: [['-g, --group', 'print only the effective group ID'], ['-n, --name', 'print a name instead of a number, for -u,-g,-G'], ['-u, --user', 'print only the effective user ID']], fr: 'id montre le numéro d\'un compte et tous ses groupes.' },
  passwd: { short: 'change user password', use: ['passwd [options] [LOGIN]'], desc: 'The passwd command changes passwords for user accounts. A normal user may\nonly change the password for their own account, while the superuser may\nchange the password for any account.', opts: [['-l, --lock', 'lock the password of the named account'], ['-S, --status', 'report password status on the named account'], ['-u, --unlock', 'unlock the password of the named account']], fr: 'passwd change un mot de passe. Avec sudo : passwd nom, -l pour verrouiller, -u pour déverrouiller.' },
  adduser: { sec: 8, short: 'add users or groups to the system', use: ['adduser [--comment TEXT] [--ingroup GROUP] [--shell SHELL] user', 'adduser user group'], desc: 'adduser and addgroup add users and groups to the system according to\ncommand line options and configuration information in /etc/adduser.conf.', opts: [['--comment TEXT', 'set the comment field of the new entry'], ['--disabled-password', 'do not run passwd to set a password']], fr: 'adduser crée un compte et pose les questions. Avec deux noms (adduser ines support), il ajoute un compte existant à un groupe.' },
  usermod: { sec: 8, short: 'modify a user account', use: ['usermod [options] LOGIN'], desc: 'The usermod command modifies the system account files.', opts: [['-a, --append', 'append the user to the supplemental GROUPS\n                             mentioned by the -G option without removing\n                             the user from other groups'], ['-G, --groups GROUPS', 'new list of supplementary GROUPS'], ['-L, --lock', 'lock the user account'], ['-s, --shell SHELL', 'new login shell for the user account'], ['-U, --unlock', 'unlock the user account']], fr: 'usermod modifie un compte. -aG groupe nom ajoute un groupe ; sans le a, les autres groupes sont remplacés. -L verrouille.' },
  groupadd: { sec: 8, short: 'create a new group', use: ['groupadd [options] GROUP'], desc: 'The groupadd command creates a new group account.', opts: [['-g, --gid GID', 'use GID for the new group']], fr: 'groupadd crée un groupe.' },
  sudo: { sec: 8, short: 'execute a command as another user', use: ['sudo [-u user] command [arg ...]', 'sudo -l'], desc: 'sudo allows a permitted user to execute a command as the superuser or\nanother user, as specified by the security policy.', opts: [['-l, --list', 'list user\'s privileges'], ['-u, --user=user', 'run command as specified user name or ID'], ['-k, --reset-timestamp', 'invalidate timestamp file']], fr: 'sudo lance une commande avec les pouvoirs de root, ou d\'un autre compte avec -u.' },
  apt: { sec: 8, short: 'command-line interface', use: ['apt [options] command'], desc: 'apt is a commandline package manager and provides commands for\nsearching and managing as well as querying information about packages.', opts: [['list', 'list packages based on package names'], ['search', 'search in package descriptions'], ['show', 'show package details'], ['install', 'install packages'], ['remove', 'remove packages'], ['update', 'update list of available packages'], ['upgrade', 'upgrade the system by installing/upgrading packages']], fr: 'apt gère les logiciels : update rafraîchit la liste, install installe, remove retire, upgrade met à jour.' },
  systemctl: { short: 'Control the systemd system and service manager', use: ['systemctl [OPTIONS...] COMMAND ...'], desc: 'Query or send control commands to the system manager.', opts: [['status [PATTERN...|PID...]', 'Show runtime status of one or more units'], ['start UNIT...', 'Start (activate) one or more units'], ['stop UNIT...', 'Stop (deactivate) one or more units'], ['restart UNIT...', 'Start or restart one or more units'], ['enable [UNIT...|PATH...]', 'Enable one or more unit files'], ['disable UNIT...', 'Disable one or more unit files'], ['--now', 'Start or stop unit after enabling or disabling it']], fr: 'systemctl commande les services : status, start, stop, restart, enable, disable.' },
  journalctl: { short: 'Print log entries from the systemd journal', use: ['journalctl [OPTIONS...] [MATCHES...]'], desc: 'Query the journal.', opts: [['-u --unit=UNIT', 'Show logs from the specified unit'], ['-n --lines[=INTEGER]', 'Number of journal entries to show'], ['-f --follow', 'Follow the journal'], ['-S --since=DATE', 'Show entries not older than the specified date']], fr: 'journalctl lit le journal du système. -u service filtre, -n 20 garde les 20 dernières lignes.' },
  ssh: { short: 'OpenSSH remote login client', use: ['ssh [-p port] [user@]hostname [command]'], desc: 'ssh (SSH client) is a program for logging into a remote machine and for\nexecuting commands on a remote machine. It is intended to provide secure\nencrypted communications between two untrusted hosts over an insecure\nnetwork.', opts: [['-p port', 'Port to connect to on the remote host']], fr: 'ssh ouvre un terminal sur une autre machine : ssh compte@machine. exit pour revenir.' },
  nano: { short: 'Nano\'s ANOther text editor, inspired by Pico', use: ['nano [OPTIONS] [[+LINE[,COLUMN]] FILE]...'], desc: 'nano is a small and friendly text editor.', opts: [['-l, --linenumbers', 'Show line numbers in front of the text']], fr: 'nano ouvre un fichier pour le modifier. Ctrl O enregistre, Ctrl X quitte.' },
  curl: { short: 'transfer a URL', use: ['curl [options...] <url>'], desc: 'curl is a tool for transferring data from or to a server using URLs.', opts: [['-I, --head', 'Show document info only'], ['-s, --silent', 'Silent mode']], fr: 'curl demande une page web et affiche ce que le serveur répond. -I n\'affiche que l\'en-tête.' },
  ps: { short: 'report a snapshot of the current processes', use: ['ps [options]'], desc: 'ps displays information about a selection of the active processes.', opts: [['aux', 'see every process on the system using BSD syntax'], ['-ef', 'see every process on the system using standard syntax']], fr: 'ps montre les programmes en cours. ps aux les montre tous.' },
  tree: { short: 'list contents of directories in a tree-like format', use: ['tree [-adL level] [directory ...]'], desc: 'Tree is a recursive directory listing program that produces a depth\nindented listing of files.', opts: [['-a', 'All files are listed'], ['-L level', 'Descend only level directories deep']], fr: 'tree dessine l\'arborescence. -L 2 s\'arrête à deux niveaux.' },
  pwd: { short: 'print name of current/working directory', use: ['pwd [OPTION]...'], desc: 'Print the full filename of the current working directory.', opts: [], fr: 'pwd affiche le dossier où tu es.' },
  whoami: { short: 'print effective user name', use: ['whoami [OPTION]...'], desc: 'Print the user name associated with the current effective user ID.', opts: [], fr: 'whoami affiche le nom du compte que tu utilises.' },
  date: { short: 'print or set the system date and time', use: ['date [OPTION]... [+FORMAT]'], desc: 'Display date and time in the given FORMAT.', opts: [], fr: 'date affiche la date et l\'heure de la machine.' },
  hostname: { short: 'show or set the system\'s host name', use: ['hostname [-I|-f]'], desc: 'Hostname is the program that is used to either set or display the current\nhost of the system.', opts: [['-I, --all-ip-addresses', 'all addresses for the host']], fr: 'hostname affiche le nom de la machine. -I affiche ses adresses IP.' },
};
const optLines = (D, ind) => D.opts.map(([o, t]) => { const l = ' '.repeat(ind) + o; const col = 29; return l.length < col ? pad(l, col) + t : l + '\n' + ' '.repeat(col) + t; }).join('\n');
X.helpText = n => { const D = DOC[n]; return `Usage: ${D.use.join('\n  or:  ')}\n${D.desc}\n${D.opts.length ? '\n' + optLines(D, 2) + '\n' : ''}      --help                 display this help and exit\n${D.tail ? '\n' + D.tail : ''}`; };
const manText = n => { const D = DOC[n], sec = D.sec || 1, h = `${n.toUpperCase()}(${sec})`, mid = sec === 8 ? 'System Administration Commands' : 'User Commands'; const w = 78, gap = Math.max(2, Math.floor((w - mid.length) / 2) - h.length);
  const ind = s => s.split('\n').map(l => l ? '       ' + l.trimEnd() : l).join('\n');
  return `${h}${' '.repeat(gap)}${mid}${' '.repeat(gap)}${h}\n\nNAME\n       ${n} - ${D.short}\n\nSYNOPSIS\n${D.use.map(u => '       ' + u).join('\n')}\n\nDESCRIPTION\n${ind(D.desc)}\n${D.opts.length ? '\n' + D.opts.map(([o, t]) => `       ${o}\n              ${t.replace(/\n\s+/g, '\n              ')}`).join('\n\n') + '\n' : ''}`; };
C.man = (c, a) => {
  const args = a.filter(x => !/^[1-8]$/.test(x)); if (args[0] === '-k') return C.apropos(c, args.slice(1));
  const t = args[args.length - 1]; if (!t) { c.err('What manual page do you want?\nFor example, try \'man man\'.\n'); return 1; }
  if (!DOC[t]) { if (!which(c.H, t) && !BUILTIN[t]) { c.err(`No manual entry for ${t}\n`); return 16; } c.err(`(simulation) la page de ${t} n'est pas reproduite ici. Pages disponibles : ${Object.keys(DOC).join(', ')}.\n`); return 16; }
  c.out(manText(t)); L_man(c, t); return 0;
};
const L_man = (c, n) => { if (c.S) note(c, 'mans', n); };
C.apropos = (c, a) => { const re = new RegExp((a[0] || '.').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'); const r = Object.keys(DOC).filter(k => re.test(k) || re.test(DOC[k].short)); if (!r.length) { c.err(`${a[0]}: nothing appropriate.\n`); return 16; } if (c.S) note(c, 'mans', 'apropos'); c.out(r.map(k => `${pad(`${k} (${DOC[k].sec || 1})`, 20)} - ${DOC[k].short}`).join('\n') + '\n'); return 0; };
C.nano = (c, a) => { c.err(`(simulation) nano s'ouvre quand tu tapes la commande seule : nano ${a.filter(x => !x.startsWith('-'))[0] || 'fichier.sh'}. Pour un fichier protégé, prépare ton texte dans ton dossier, puis copie-le avec sudo cp.\n`); return 1; };
C.vi = (c, a) => { c.err('(simulation) vi n\'est pas reproduit ici. Dans ce cours, on utilise nano, plus simple pour débuter.\n'); return 1; };
C['vim.tiny'] = C.vi;
X.HELP = `Commandes de ce simulateur (srv-outils, Debian 13). « commande --help » pour le détail.
  Se repérer   pwd  ls  cd  tree  find  whoami  hostname  date
  Fichiers     cat  cat -A  head  tail  nano  touch  mkdir  cp  mv  rm  tar  file
  Texte        echo  printf  grep  wc  sort  cut  tr  sed 's/a/b/'  |  >  >>
  Scripts      bash  bash -n  bash -x  chmod u+x  ./script.sh  read  exit  shellcheck
  Comptes      id  groups  useradd  usermod  groupadd  chpasswd  chage  getent  sudo
  Planifier    crontab -l  crontab -e  sleep 1d (avance l'horloge)  journalctl -t CRON
  Services     systemctl  journalctl  logger  ps  df -h  apt
Rien à craindre : le bouton « Réinitialiser » de la mission remet les deux machines à neuf.
`;

X._ = { B, BUILTIN, BreakSig, C, CMD, DAY, ExitSig, MON, PATHDIRS, ShErr, TZ, basename, can, clone, dfRow, dirname, dispatch, expandWord, fakeB64, fmt, fsz,
  getVar, gids, globRe, gname, gr, grAll, hash, hex, isRoot, isSudoer, kids, lines, loc, locked, lpad, mkHome, mkc, mkfile, modeStr, mountOf, mountUsed, node, norm,
  note, openWriter, opts, p2, pad, parse, parseSize, pw, pwAll, readFile, real, runNode, runScript, runSource, setPass, traverse, tzOff, uname, under, which };
})(typeof window !== 'undefined' ? window : globalThis);

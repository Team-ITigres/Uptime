/* Uptime · Sauvegarder, restaurer, reprendre (BTS SIO SISR) — modèle, sans DOM.
   1. bash et système de fichiers en mémoire (copie du moteur du cours « btslinux », allégée).
   2. machines protégées, plans, points de restauration, restaurations et dossier de continuité (console).
   Les disques, le RAID, tar, rsync, les deux serveurs et l'adaptateur ENGINE sont dans engine.js, via X._. */
(function (G) {
'use strict';
const X = G.BSV = {};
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
const TZ = 3600e3; // Europe/Paris en hiver (CET, UTC+1) : toutes les missions se passent avant le 28 mars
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
const T0 = Date.UTC(2027, 2, 1, 8, 47, 12); // lundi 1er mars 2027, 09:47 CET
X.T0 = T0;

// ===================================================================== shell : lexer
const OPCH = '|&;<>()';
function lex(src) {
  src = src.replace(/\\\n/g, '');
  const toks = []; let i = 0; const n = src.length; const pendingHere = [];
  const incomplete = r => ({ toks, incomplete: r || true });
  while (i < n) {
    const c = src[i];
    if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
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
        h.tok.body = body.join('\n') + (body.length ? '\n' : '');
      }
      continue;
    }
    if (c === '#' ) { while (i < n && src[i] !== '\n') i++; continue; }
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
    let w = ''; let depth = 0;
    while (i < n) {
      const ch = src[i];
      if (ch === '\\') { w += ch + (src[i + 1] || ''); i += 2; continue; }
      if (ch === "'") { const e = src.indexOf("'", i + 1); if (e < 0) return incomplete('quote'); w += src.slice(i, e + 1); i = e + 1; continue; }
      if (ch === '"') { let j = i + 1; let d2 = 0; while (j < n) { if (src[j] === '\\') { j += 2; continue; } if (src[j] === '$' && src[j + 1] === '(') { d2++; j += 2; continue; } if (src[j] === ')' && d2) { d2--; j++; continue; } if (src[j] === '"' && !d2) break; j++; } if (j >= n) return incomplete('quote'); w += src.slice(i, j + 1); i = j + 1; continue; }
      if (ch === '`') { const e = src.indexOf('`', i + 1); if (e < 0) return incomplete('quote'); w += src.slice(i, e + 1); i = e + 1; continue; }
      if (ch === '$' && src[i + 1] === '(') { // $( … ) ou $(( … ))
        let j = i + 2, d = 1; while (j < n && d) { if (src[j] === "'") { const e = src.indexOf("'", j + 1); j = e < 0 ? n : e + 1; continue; } if (src[j] === '(') d++; else if (src[j] === ')') d--; j++; }
        if (d) return incomplete('paren'); w += src.slice(i, j); i = j; continue;
      }
      if (ch === '$' && src[i + 1] === '{') { const e = src.indexOf('}', i); if (e < 0) return incomplete('brace'); w += src.slice(i, e + 1); i = e + 1; continue; }
      if (/\s/.test(ch) || OPCH.includes(ch)) break;
      w += ch; i++;
    }
    if (w) toks.push({ t: 'w', v: w });
    void depth;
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
  const lx = lex(src); if (lx.err) return { err: lx.err }; if (lx.incomplete) return { incomplete: true };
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
      if (T[p].t === 'op' && T[p].v === ')' && stop && stop.includes(')')) break;
      const a = andOr(); items.push(a);
      if (p < T.length && T[p].t === 'op' && T[p].v === '&') { p++; a.bg = true; }
      if (p < T.length && !(T[p].t === 'nl' || (T[p].t === 'op' && T[p].v === ';'))) {
        if (T[p].t === 'w' && stop && stop.includes(T[p].v)) break;
        if (T[p].t === 'op' && T[p].v === ')' && stop && stop.includes(')')) break;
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
  function command() {
    need(); const t = peek();
    if (t.t === 'op' && t.v === '(') { p++; const body = list([')']); if (!isOp(')')) throw new Inc(); p++; return withRedir({ k: 'sub', body }); }
    if (t.t === 'w') {
      if (t.v === 'if') { p++; const clauses = []; let els = null; const cond = list(['then']); if (!isW('then')) throw new Inc(); p++; const body = list(['elif', 'else', 'fi']); clauses.push({ cond, body });
        while (isW('elif')) { p++; const c2 = list(['then']); if (!isW('then')) throw new Inc(); p++; clauses.push({ cond: c2, body: list(['elif', 'else', 'fi']) }); }
        if (isW('else')) { p++; els = list(['fi']); }
        if (!isW('fi')) throw new Inc(); p++; return withRedir({ k: 'if', clauses, els }); }
      if (t.v === 'for') { p++; need(); const v = next().v; let items = null; skipNlOnly(); if (isW('in')) { p++; items = []; while (p < T.length && T[p].t === 'w' && T[p].v !== 'do') items.push(next().v); } if (isOp(';')) p++; skipNl(); if (!isW('do')) { if (p >= T.length) throw new Inc(); throw new Syn(`syntax error near unexpected token \`${T[p].v}'`); } p++; const body = list(['done']); if (!isW('done')) throw new Inc(); p++; return withRedir({ k: 'for', v, items, body }); }
      if (t.v === 'while' || t.v === 'until') { p++; const cond = list(['do']); if (!isW('do')) throw new Inc(); p++; const body = list(['done']); if (!isW('done')) throw new Inc(); p++; return withRedir({ k: 'while', cond, body, until: t.v === 'until' }); }
      if (t.v === '{') { p++; const body = list(['}']); if (!isW('}')) throw new Inc(); p++; return withRedir({ k: 'group', body }); }
      if (t.v === 'function') { p++; const name = next().v.replace(/\(\)$/, ''); if (isOp('(')) { p += 2; } skipNlOnly(); need(); const body = command(); return { k: 'func', name, body }; }
      if (['then', 'fi', 'do', 'done', 'else', 'elif', '}'].includes(t.v)) throw new Syn(`syntax error near unexpected token \`${t.v}'`);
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
  catch (e) { if (e instanceof Inc) return { incomplete: true }; if (e instanceof Syn) return { err: e.message }; throw e; }
}
X.parse = parse;

// ===================================================================== shell : arithmétique $(( ))
function arith(expr, get) {
  const s = expr.replace(/\$\{?([A-Za-z_][A-Za-z0-9_]*)\}?/g, (m, v) => String(+get(v) || 0)).replace(/\$\?/g, String(+get('?') || 0));
  let i = 0; const ws = () => { while (s[i] === ' ') i++; };
  const prim = () => { ws(); if (s[i] === '(') { i++; const v = cmp(); ws(); i++; return v; } if (s[i] === '-') { i++; return -prim(); } if (s[i] === '!') { i++; return prim() ? 0 : 1; } let m = /^[0-9]+/.exec(s.slice(i)); if (m) { i += m[0].length; return +m[0]; } m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i)); if (m) { i += m[0].length; return +get(m[0]) || 0; } throw new Error('syntax error in expression (error token is "' + s.slice(i) + '")'); };
  const mul = () => { let v = prim(); for (;;) { ws(); const c = s[i]; if (c === '*' || c === '/' || c === '%') { i++; const r = prim(); if ((c === '/' || c === '%') && r === 0) throw new Error('division by 0 (error token is "' + r + '")'); v = c === '*' ? v * r : c === '/' ? Math.trunc(v / r) : v % r; } else return v; } };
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
function paramExp(ctx, body) {
  let m;
  if ((m = /^#([A-Za-z_][A-Za-z0-9_]*|[0-9@*#?])$/.exec(body))) return String(getVar(ctx, m[1]).length);
  if ((m = /^([A-Za-z_][A-Za-z0-9_]*|[0-9@*#?$])(:?[-=+?])(.*)$/.exec(body))) { const v = getVar(ctx, m[1]); const set = m[2][0] === ':' ? v !== '' : (ctx.vars[m[1]] != null || /^[0-9@*#?$]$/.test(m[1])); const op = m[2].slice(-1); const w = expandStr(ctx, m[3]);
    if (op === '-') return set ? v : w; if (op === '=') { if (!set) ctx.vars[m[1]] = w; return set ? v : w; } if (op === '+') return set ? w : ''; if (op === '?') { if (!set) throw new ShErr(`bash: ${m[1]}: ${w || 'parameter null or not set'}`, 1); return v; } }
  if ((m = /^([A-Za-z_][A-Za-z0-9_]*|[0-9])(%%?|##?)(.*)$/.exec(body))) { const v = getVar(ctx, m[1]); const re = globRe(m[3]).source.slice(1, -1).replace(/\[\^\/\]\*/g, '.*?').replace(/\[\^\/\]/g, '.'); const greedy = m[2].length === 2;
    if (m[2][0] === '%') { for (let i = greedy ? 0 : v.length; greedy ? i <= v.length : i >= 0; greedy ? i++ : i--) if (new RegExp('^' + re + '$').test(v.slice(i))) return v.slice(0, i); return v; }
    for (let i = greedy ? v.length : 0; greedy ? i >= 0 : i <= v.length; greedy ? i-- : i++) if (new RegExp('^' + re + '$').test(v.slice(0, i))) return v.slice(i); return v; }
  if ((m = /^([A-Za-z_][A-Za-z0-9_]*)\/(.*?)\/(.*)$/.exec(body))) { return getVar(ctx, m[1]).replace(m[2], m[3]); }
  if (/^[A-Za-z_][A-Za-z0-9_]*$|^[0-9@*#?$]$/.test(body)) return getVar(ctx, body);
  throw new ShErr(`bash: \${${body}}: bad substitution`, 1);
}
class ShErr { constructor(msg, code) { this.msg = msg; this.code = code; } }
function cmdSubst(ctx, src) {
  let out = ''; const sub = Object.assign({}, ctx, { vars: Object.assign({}, ctx.vars), sub: true });
  const io = { out: t => { out += t; }, err: (ctx.io && ctx.io.err) || (() => {}), inp: null };
  const pr = parse(src);
  if (pr.err) { ctx.io.err(`bash: command substitution: ${pr.err}\n`); ctx.last = 2; return ''; }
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
    if (c === '\\' && i + 1 < s.length && ('$`"\\\n'.includes(s[i + 1]) || (heredoc && false))) { o += s[i + 1] === '\n' ? '' : s[i + 1]; i += 2; continue; }
    if (c === '$') { const r = dollar(ctx, s, i); o += r.v; i = r.i; continue; }
    if (c === '`') { const e = s.indexOf('`', i + 1); if (e > 0) { o += cmdSubst(ctx, s.slice(i + 1, e)); i = e + 1; continue; } }
    o += c; i++;
  }
  return o;
}
function dollar(ctx, s, i) {
  const n1 = s[i + 1];
  if (n1 === '(' && s[i + 2] === '(') { let d = 2, j = i + 3; while (j < s.length && d) { if (s[j] === '(') d++; else if (s[j] === ')') d--; j++; } const inner = s.slice(i + 3, j - 2); try { return { v: String(arith(expandStr(ctx, inner), v => getVar(ctx, v))), i: j }; } catch (e) { throw new ShErr('bash: ' + inner + ': ' + e.message, 1); } }
  if (n1 === '(') { let d = 1, j = i + 2; while (j < s.length && d) { if (s[j] === "'") { const e = s.indexOf("'", j + 1); j = e < 0 ? s.length : e + 1; continue; } if (s[j] === '(') d++; else if (s[j] === ')') d--; j++; } return { v: cmdSubst(ctx, s.slice(i + 2, j - 1)), i: j }; }
  if (n1 === '{') { const e = s.indexOf('}', i); return { v: paramExp(ctx, s.slice(i + 2, e)), i: e + 1 }; }
  const m = /^([A-Za-z_][A-Za-z0-9_]*|[0-9?#@*$!-])/.exec(s.slice(i + 1));
  if (!m) return { v: '$', i: i + 1 };
  return { v: getVar(ctx, m[1]), i: i + 1 + m[1].length };
}
// expansion d'un mot brut → liste de champs (découpage + globbing)
const GL = { '*': '\u0001', '?': '\u0002', '[': '\u0003' }, UNGL = { '\u0001': '*', '\u0002': '?', '\u0003': '[' };
function expandWord(ctx, raw, opt = {}) {
  if (raw === '"$@"') return ctx.args.slice(1);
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
      nd.cmds.forEach((cm, k) => { let buf = ''; const last = k === nd.cmds.length - 1; const sio = { out: last ? io.out : (t => { buf += t; }), err: io.err, inp }; c = runCmd(cm, ctx, sio, true); codes.push(c); inp = buf; });
      if (ctx.vars.__pipefail) c = codes.reverse().find(x => x !== 0) || 0;
      return nd.neg ? (c ? 0 : 1) : c;
    }
    default: return runCmd(nd, ctx, io, false);
  }
}
function runCond(nd, ctx, io) { ctx.cond = (ctx.cond || 0) + 1; try { return runNode(nd, ctx, io); } finally { ctx.cond--; } }
function errexit(ctx, code, nd) { if (code !== 0 && ctx.vars.__errexit && !ctx.cond && nd.k === 'simple') throw new ExitSig(code); }
function runCmd(nd, ctx, io, inPipe) {
  let code;
  switch (nd.k) {
    case 'simple': code = runSimple(nd, ctx, io, inPipe); break;
    case 'if': code = withRedirs(nd, ctx, io, rio => { for (const cl of nd.clauses) { if (runCond(cl.cond, ctx, rio) === 0) return runNode(cl.body, ctx, rio); } return nd.els ? runNode(nd.els, ctx, rio) : 0; }); break;
    case 'for': code = withRedirs(nd, ctx, io, rio => { let c = 0; const items = nd.items == null ? ctx.args.slice(1) : nd.items.flatMap(w => expandWord(ctx, w)); for (const v of items) { ctx.vars[nd.v] = v; try { c = runNode(nd.body, ctx, rio); } catch (e) { if (e instanceof BreakSig) { if (e.cont) continue; break; } throw e; } } return c; }); break;
    case 'while': code = withRedirs(nd, ctx, io, rio => { let c = 0, guard = 0; for (;;) { if (++guard > 2000) { rio.err('(simulation) boucle interrompue après 2000 tours\n'); return 1; } const t = runCond(nd.cond, ctx, rio); if (nd.until ? t === 0 : t !== 0) break; try { c = runNode(nd.body, ctx, rio); } catch (e) { if (e instanceof BreakSig) { if (e.cont) continue; break; } throw e; } } return c; }); break;
    case 'group': code = withRedirs(nd, ctx, io, rio => runNode(nd.body, ctx, rio)); break;
    case 'sub': { const sub = Object.assign({}, ctx, { vars: Object.assign({}, ctx.vars) }); code = withRedirs(nd, sub, io, rio => { try { return runNode(nd.body, sub, rio); } catch (e) { if (e instanceof ExitSig) return e.code; throw e; } }); break; }
    case 'func': ctx.funcs[nd.name] = nd.body; code = 0; break;
    default: code = 0;
  }
  ctx.last = code;
  if (!inPipe) errexit(ctx, code, nd);
  return code;
}
function withRedirs(nd, ctx, io, f) { const r = openRedirs(nd.redir || [], ctx, io); if (r.code != null) return r.code; try { return f(r.io); } finally { r.close(); } }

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
    if (r.op === '<' || r.op === '0<') { const rr = readFile(ctx, f); if (rr.err) { io.err(`bash: ${f}: ${rr.err}\n`); return { code: 1 }; } nio.inp = rr.c; continue; }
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
  const vf = X.vfile && X.vfile(c, p); if (vf) return vf;
  if (!traverse(H, c.user, p)) return { err: 'Permission denied' };
  const r = real(H, p); const n = r && H.fs[r];
  if (!n) return { err: 'No such file or directory' };
  if (n.t === 'd') return { err: 'Is a directory', dir: true };
  if (!can(H, c.user, r, 'r')) return { err: 'Permission denied' };
  if (c.S) note(c, 'reads', H.name + ':' + r);
  return { c: n.bin ? binText(n) : (n.c || ''), n, p: r };
}
const binText = n => n.tar ? '\u0000(archive tar : lis sa liste avec tar -tf)\n' : n.gz ? '\u001f\u008b\b\u0000(données gzip)\n' : '\u007fELF\u0002\u0001\u0001(binaire)\n';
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
  else if (!app) { n.c = ''; delete n.sz; delete n.bin; delete n.tar; delete n.gz; delete n.snar; delete n.bad; n.mt = c.L.now; }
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

// ---------------------------------------------------------------- commande simple
function runSimple(nd, ctx, io, inPipe) {
  let argv;
  try { argv = []; for (const w of nd.words) argv.push(...expandWord(ctx, w)); }
  catch (e) { if (e instanceof ShErr) { io.err(e.msg + '\n'); return e.code; } throw e; }
  ctx.subLast = null;
  const assigns = nd.assigns.map(([k, v]) => [k, expandOne(ctx, v)]);
  if (!argv.length) {
    for (const [k, v] of assigns) { if (ctx.ro && ctx.ro[k]) { io.err(`bash: ${k}: readonly variable\n`); return 1; } ctx.vars[k] = v; }
    const r = openRedirs(nd.redir, ctx, io); if (r.code != null) return r.code; r.close();
    return ctx.subLast != null ? ctx.subLast : 0;
  }
  const r = openRedirs(nd.redir, ctx, io); if (r.code != null) return r.code;
  const tty = io.tty && r.io.out === io.out;
  const rio = Object.assign({}, r.io, { tty });
  const saved = {}; for (const [k, v] of assigns) { saved[k] = ctx.vars[k]; ctx.vars[k] = v; }
  try {
    const res = dispatch(argv, ctx, rio, { interactive: ctx.interactive && !inPipe && !nd.redir.length });
    if (res && typeof res === 'object' && res.ask) { ctx.pending = res; return 0; }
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
function notFound(c, name) { c.err(`bash: ${name}: command not found\n`); return 127; }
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
  if (!can(H, c.user, path, 'r')) { c.err(`/bin/bash: ${shown}: Permission denied\n`); return 126; }
  const src = H.fs[path].c || '';
  const sb = /^#!\s*(\S+)(?:\s+(\S+))?/.exec(src);
  if (sb && !/\/(ba)?sh$/.test(sb[1]) && !(sb[1].endsWith('/env') && /^(ba)?sh$/.test(sb[2] || ''))) { c.err(`(simulation) ${shown} : seuls les scripts bash/sh s'exécutent dans ce simulateur (shebang ${sb[1]}${sb[2] ? ' ' + sb[2] : ''}).\n`); return 126; }
  if (/\r\n/.test(src)) { c.err(`/bin/bash^M: bad interpreter: No such file or directory\n`); return 126; }
  return runSource(c, src, [shown, ...args], shown);
}
function runSource(c, src, args, shown, opts = {}) {
  const pr = parse(src + '\n');
  if (pr.incomplete) { const ln = src.split('\n').length; c.err(`${shown}: line ${ln}: syntax error: unexpected end of file\n`); return 2; }
  if (pr.err) { const tok = (/`(.+)'/.exec(pr.err) || [])[1]; let ln = 1; if (tok) { const lines = src.split('\n'); const k = lines.findIndex(l => new RegExp('(^|[\\s;])' + tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([\\s;]|$)').test(l)); if (k >= 0) ln = k + 1; } c.err(`${shown}: line ${ln}: ${pr.err}\n${shown}: line ${ln}: \`${(src.split('\n')[ln - 1] || '').trim()}'\n`); return 2; }
  const parent = c.ctx;
  const ctx = opts.same ? parent : { L: c.L, H: c.H, S: c.S, user: c.user, cwd: c.cwd, vars: Object.assign({}, exported(parent)), args, funcs: {}, last: 0, interactive: false, umask: parent.umask, pid: 3000 + Math.floor(Math.random() * 5000), script: shown };
  if (opts.same) { /* source : même contexte */ }
  try { return runNode(pr.ast, ctx, c.io); }
  catch (e) { if (e instanceof ExitSig) return e.code; if (e instanceof ShErr) { c.err(e.msg + '\n'); return e.code; } if (e && e.ret != null) return e.ret; throw e; }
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
B.echo = (c, a) => { let nl = true, e = false; while (a.length && /^-[neE]+$/.test(a[0])) { const f = a.shift(); if (f.includes('n')) nl = false; if (f.includes('e')) e = true; } let s = a.join(' '); if (e) s = s.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\e/g, '').replace(/\\\\/g, '\\'); c.out(s + (nl ? '\n' : '')); return 0; };
B.printf = (c, a) => {
  if (!a.length) { c.err('printf: usage: printf [-v var] format [arguments]\n'); return 2; }
  const f = a[0]; let args = a.slice(1); let o = '';
  const once = () => { let k = 0; const s = f.replace(/%([-0-9.]*)([sdbfx%])/g, (m, w, t) => { if (t === '%') return '%'; const v = args[k++]; let r = v == null ? (t === 'd' ? '0' : '') : v; if (t === 'd') r = String(parseInt(r, 10) || 0); if (t === 'f') r = (+r || 0).toFixed(/\.(\d+)/.test(w) ? +/\.(\d+)/.exec(w)[1] : 6); if (t === 'x') r = (parseInt(r, 10) || 0).toString(16); if (t === 'b') r = r.replace(/\\n/g, '\n').replace(/\\t/g, '\t'); const wd = parseInt(w, 10); if (wd) r = w.startsWith('-') ? pad(r, Math.abs(wd)) : lpad(r, wd); return r; }); o += s.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\\\/g, '\\'); return k; };
  let used = once(); while (used && args.length > used) { args = args.slice(used); used = once(); }
  c.out(o); return 0;
};
B.true = () => 0; B[':'] = () => 0; B.false = () => 1;
B.export = (c, a) => { c.ctx.exp = c.ctx.exp || {}; if (!a.length || a[0] === '-p') { for (const k of Object.keys(c.ctx.vars).filter(k => !k.startsWith('__')).sort()) c.out(`declare -x ${k}="${c.ctx.vars[k]}"\n`); return 0; } for (const x of a) { const m = /^([A-Za-z_][A-Za-z0-9_]*)(?:=(.*))?$/.exec(x); if (!m) { c.err(`bash: export: \`${x}': not a valid identifier\n`); return 1; } if (m[2] != null) c.ctx.vars[m[1]] = m[2]; c.ctx.exp[m[1]] = 1; } return 0; };
B.unset = (c, a) => { for (const x of a) delete c.ctx.vars[x]; return 0; };
B.local = (c, a) => { for (const x of a) { const m = /^([A-Za-z_][A-Za-z0-9_]*)(?:=(.*))?$/.exec(x); if (m) c.ctx.vars[m[1]] = m[2] || ''; } return 0; };
B.readonly = (c, a) => { c.ctx.ro = c.ctx.ro || {}; for (const x of a) { const m = /^([A-Za-z_][A-Za-z0-9_]*)(?:=(.*))?$/.exec(x); if (m) { if (m[2] != null) c.ctx.vars[m[1]] = m[2]; c.ctx.ro[m[1]] = 1; } } return 0; };
B.set = (c, a) => { if (!a.length) { for (const k of Object.keys(c.ctx.vars).filter(k => !k.startsWith('__')).sort()) c.out(`${k}=${c.ctx.vars[k]}\n`); return 0; } for (let i = 0; i < a.length; i++) { const x = a[i]; const on = x[0] === '-'; if (x === '-o' || x === '+o') { const o = a[++i]; if (o === 'pipefail') c.ctx.vars.__pipefail = on || undefined; if (o === 'errexit') c.ctx.vars.__errexit = on || undefined; if (o === 'nounset') c.ctx.vars.__nounset = on || undefined; continue; } if (/^[-+][euxo]+$/.test(x)) { if (x.includes('e')) c.ctx.vars.__errexit = on || undefined; if (x.includes('u')) c.ctx.vars.__nounset = on || undefined; if (x.includes('o')) { const o = a[++i]; if (o === 'pipefail') c.ctx.vars.__pipefail = on || undefined; } } } for (const k of Object.keys(c.ctx.vars)) if (c.ctx.vars[k] === undefined) delete c.ctx.vars[k]; return 0; };
B.shift = (c, a) => { const n = +(a[0] || 1); c.ctx.args = [c.ctx.args[0], ...c.ctx.args.slice(1 + n)]; return 0; };
B.exit = (c, a) => { const code = a.length ? (parseInt(a[0], 10) & 255) : c.ctx.last; if (c.ctx.top) { c.ctx.exitReq = code; return code; } throw new ExitSig(code); };
B.logout = (c, a) => B.exit(c, a);
B.return = (c, a) => { throw { ret: a.length ? +a[0] : c.ctx.last }; };
B.break = (c, a) => { throw new BreakSig(+(a[0] || 1), false); };
B.continue = (c, a) => { throw new BreakSig(+(a[0] || 1), true); };
B.source = (c, a) => { if (!a.length) { c.err('bash: source: filename argument required\n'); return 2; } const r = readFile(c, a[0]); if (r.err) { c.err(`bash: ${a[0]}: ${r.err}\n`); return 1; } return runSource(c, r.c, c.ctx.args, a[0], { same: true }); };
B['.'] = B.source;
B.read = (c, a) => { let r = false, prompt = ''; const names = []; for (let i = 0; i < a.length; i++) { if (a[i] === '-r') r = true; else if (a[i] === '-p') prompt = a[++i]; else names.push(a[i]); } if (prompt) c.err(prompt); if (c.inp == null || c.inp === '') { if (c.interactive) return { ask: prompt || '', cont: (line) => { setRead(c, names.length ? names : ['REPLY'], line); return 0; } }; return 1; } const nl = c.inp.indexOf('\n'); const line = nl < 0 ? c.inp : c.inp.slice(0, nl); c.io.inp = c.inp = nl < 0 ? '' : c.inp.slice(nl + 1); setRead(c, names.length ? names : ['REPLY'], line); return 0; };
const setRead = (c, names, line) => { const parts = line.trim().split(/\s+/); names.forEach((n, k) => { c.ctx.vars[n] = k === names.length - 1 ? parts.slice(k).join(' ') : (parts[k] || ''); }); };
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
const modeStr = (n, H) => { const t = n.blk ? 'b' : n.t === 'd' ? 'd' : n.t === 'l' ? 'l' : '-'; const m = n.m; const b = (r, w, x, s, sc) => (m & r ? 'r' : '-') + (m & w ? 'w' : '-') + (m & s ? (m & x ? sc : sc.toUpperCase()) : (m & x ? 'x' : '-'));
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
  c.out(buf); return code;
};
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
C.tr = (c, args) => { const o = opts(args); const ex = s => { s = s.replace(/\[:upper:\]/g, 'A-Z').replace(/\[:lower:\]/g, 'a-z').replace(/\[:digit:\]/g, '0-9').replace(/\[:space:\]/g, ' \t\n').replace(/\\n/g, '\n').replace(/\\t/g, '\t'); let r = ''; for (let i = 0; i < s.length; i++) { if (s[i + 1] === '-' && s[i + 2]) { for (let k = s.charCodeAt(i); k <= s.charCodeAt(i + 2); k++) r += String.fromCharCode(k); i += 2; } else r += s[i]; } return r; };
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
    else { if (mv) { H.fs[target] = H.fs[rs]; delete H.fs[rs]; } else { const ex = H.fs[target]; if (ex && !F.has('f') && !can(H, c.user, target, 'w')) { c.err(`cp: cannot create regular file '${target}': Permission denied\n`); code = 1; continue; } if (ex) { ex.c = H.fs[rs].c; if (H.fs[rs].sz != null) ex.sz = H.fs[rs].sz; else delete ex.sz; ex.mt = c.L.now; ['tar', 'gz', 'bin', 'snar', 'bad'].forEach(k => { if (H.fs[rs][k]) ex[k] = clone(H.fs[rs][k]); else delete ex[k]; }); } else copyNode(c, rs, target, keep); } }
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
C.file = (c, args) => { for (const f of args) { const n = node(c.H, norm(f, c.cwd)); if (!n) { c.out(`${f}: cannot open \`${f}' (No such file or directory)\n`); continue; } c.out(`${f}: ${n.t === 'd' ? 'directory' : n.tar ? 'gzip compressed data, from Unix' : n.gz ? 'gzip compressed data, from Unix' : n.bin ? 'ELF 64-bit LSB pie executable, x86-64, version 1 (SYSV), dynamically linked, stripped' : /^#!.*bash/.test(n.c || '') ? 'Bourne-Again shell script, UTF-8 text executable' : !(n.c || '').length && n.sz == null ? 'empty' : /\r\n/.test(n.c || '') ? 'ASCII text, with CRLF line terminators' : 'ASCII text'}\n`); } return 0; };
C.tree = (c, args) => { const o = opts(args, 'L'); const root = o.args[0] || '.'; const p = norm(root, c.cwd); const H = c.H; let nd = 0, nf = 0; const max = +(o.v.L || 99); c.out(root + '\n');
  const walk = (d, pre, lvl) => { if (lvl > max) return; const r = real(H, d); if (!can(H, c.user, r, 'r')) return; const ks = kids(H, r).filter(k => o.f.has('a') || !k.startsWith('.')); ks.forEach((k, i) => { const last = i === ks.length - 1; const cp = (r === '/' ? '' : r) + '/' + k; const n = H.fs[cp]; c.out(pre + (last ? '└── ' : '├── ') + k + (n.t === 'l' ? ' -> ' + n.to : '') + '\n'); if (n.t === 'd') { nd++; walk(cp, pre + (last ? '    ' : '│   '), lvl + 1); } else nf++; }); };
  walk(p, '', 1); c.out(`\n${nd} director${nd !== 1 ? 'ies' : 'y'}, ${nf} file${nf !== 1 ? 's' : ''}\n`); return 0; };
C.clear = () => ({ clear: true });
C.sleep = () => 0;
C.env = (c, args) => { if (args.length) return dispatch(args, c.ctx, c.io, {}); const v = Object.assign({ SHELL: '/bin/bash', PWD: c.cwd, LOGNAME: c.user, HOME: getVar(c.ctx, 'HOME'), LANG: 'C.UTF-8', TERM: 'xterm-256color', USER: c.user, SHLVL: '1', PATH: getVar(c.ctx, 'PATH') }, exported(c.ctx)); c.out(Object.entries(v).map(([k, x]) => `${k}=${x}`).join('\n') + '\n'); return 0; };
C.printenv = (c, a) => { if (a[0]) { const v = a[0] === 'HOME' || a[0] === 'USER' || a[0] === 'PATH' ? getVar(c.ctx, a[0]) : (c.ctx.vars[a[0]]); if (v == null) return 1; c.out(v + '\n'); return 0; } return C.env(c, []); };

C.bash = (c, args) => {
  if (args[0] === '-c') { if (args[1] == null) { c.err('bash: -c: option requires an argument\n'); return 2; } return runSource(c, args[1], [args[2] || 'bash', ...args.slice(3)], 'bash'); }
  const a = args.filter(x => !/^-[ilxe]$/.test(x)); if (!a.length) { c.err('(simulation) pas de shell imbriqué ici : tu es déjà dans bash. Pour devenir root : sudo -i.\n'); return 1; }
  const r = readFile(c, a[0]); if (r.err) { c.err(`bash: ${a[0]}: ${r.err}\n`); return 127; }
  const pre = args.includes('-x') ? 'set -x\n' : ''; void pre;
  return runSource(c, r.c, [a[0], ...a.slice(1)], a[0]);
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
function mkHome(H, home, uid, gid, t) { if (H.fs[home]) return; H.fs[home] = { t: 'd', m: 0o700, u: uid, g: gid, mt: t }; for (const k of Object.keys(H.fs).filter(k => k.startsWith('/etc/skel/'))) { const n = clone(H.fs[k]); n.u = uid; n.g = gid; H.fs[home + k.slice(9)] = n; } }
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
  tar: { short: 'an archiving utility', use: ['tar -c [-zv] -f ARCHIVE [FILE...]', 'tar -t -f ARCHIVE', 'tar -x -f ARCHIVE [-C DIR]'], desc: 'GNU tar is an archiving program designed to store multiple files in a\nsingle file (an archive), and to manipulate such archives.', opts: [['-c, --create', 'create a new archive'], ['-t, --list', 'list the contents of an archive'], ['-x, --extract', 'extract files from an archive'], ['-f, --file=ARCHIVE', 'use archive file ARCHIVE'], ['-z, --gzip', 'filter the archive through gzip'], ['-v, --verbose', 'verbosely list files processed'], ['-C, --directory=DIR', 'change to directory DIR'], ['-g, --listed-incremental=FILE', 'handle new GNU-format incremental backup']], fr: 'tar range un dossier dans un seul fichier. -c crée, -t liste, -x extrait, -f donne le nom de l\'archive, -z compresse, -C choisit où extraire.' },
  sha256sum: { short: 'compute and check SHA256 message digest', use: ['sha256sum [OPTION]... [FILE]...'], desc: 'Print or check SHA256 (256-bit) checksums.', opts: [['-c, --check', 'read checksums from the FILEs and check them']], fr: 'sha256sum calcule l\'empreinte d\'un fichier. -c relit une liste d\'empreintes et vérifie chaque fichier.' },
  rsync: { short: 'a fast, versatile, remote (and local) file-copying tool', use: ['rsync [OPTION...] SRC... [DEST]', 'rsync [OPTION...] SRC... [USER@]HOST:DEST'], desc: 'Rsync copies files locally or to a remote host. It only sends the files\nthat changed.', opts: [['-a, --archive', 'keep dates, permissions and sub-directories'], ['-v, --verbose', 'increase verbosity'], ['-n, --dry-run', 'perform a trial run with no changes made'], ['--delete', 'delete extraneous files from dest dirs']], fr: 'rsync copie seulement ce qui a changé, ici ou vers une autre machine. -a garde dates et droits, -v raconte, -n essaie sans rien écrire.' },
  mdadm: { sec: 8, short: 'manage MD devices aka Linux Software RAID', use: ['mdadm --create /dev/md0 --level=1 --raid-devices=2 DISK DISK', 'mdadm --detail /dev/md0', 'mdadm /dev/md0 --fail|--remove|--add DISK'], desc: 'mdadm is used for building, managing, and monitoring Linux md devices\n(aka RAID arrays).', opts: [['--create', 'create a new array'], ['--detail', 'display details of an array'], ['--fail', 'mark a member as faulty'], ['--remove', 'remove a faulty member'], ['--add', 'add a disk to the array']], fr: 'mdadm crée et entretient une grappe RAID. --detail montre son état ; --fail, --remove et --add servent à remplacer un disque.' },
  lsblk: { sec: 8, short: 'list block devices', use: ['lsblk [options] [device...]'], desc: 'List information about block devices.', opts: [['-f, --fs', 'output info about filesystems']], fr: 'lsblk montre les disques et ce qu\'ils contiennent. -f ajoute le système de fichiers et l\'étiquette.' },
  mount: { sec: 8, short: 'mount a filesystem', use: ['mount DEVICE DIRECTORY', 'mount -a'], desc: 'The mount command attaches the filesystem found on some device to the\nbig file tree.', opts: [['-a, --all', 'mount all filesystems mentioned in fstab']], fr: 'mount attache un volume à un dossier. -a attache tout ce qui est écrit dans /etc/fstab.' },
  umount: { sec: 8, short: 'unmount filesystems', use: ['umount DIRECTORY|DEVICE'], desc: 'The umount command detaches the mentioned filesystem(s) from the file\nhierarchy.', opts: [], fr: 'umount détache un volume. À faire avant de débrancher un disque.' },
  df: { short: 'report file system space usage', use: ['df [OPTION]... [FILE]...'], desc: 'Show information about the file system on which each FILE resides.', opts: [['-h, --human-readable', 'print sizes in powers of 1024 (e.g., 1023M)']], fr: 'df montre la place occupée et la place libre de chaque volume. -h écrit des tailles lisibles.' },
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
C.nano = (c, a) => { c.err(`(simulation) nano s'ouvre quand tu tapes la commande seule : nano ${a.filter(x => !x.startsWith('-'))[0] || 'fichier.txt'}. Il n'est pas disponible avec sudo ici : prépare ton fichier dans ton dossier, puis copie-le avec sudo cp.\n`); return 1; };
C.vi = (c, a) => { c.err('(simulation) vi n\'est pas reproduit ici. Dans ce cours, on utilise nano, plus simple pour débuter.\n'); return 1; };
C['vim.tiny'] = C.vi;
X.HELP = `Commandes de ce simulateur (Debian 13). « commande --help » ou « man commande » pour le détail.
  Se repérer    pwd  ls  cd  tree  find  whoami  hostname  date
  Fichiers      cat  less  head  tail  nano  touch  mkdir  cp  mv  rm  diff
  Texte         echo  grep  wc  sort  cut  tee  |  >  >>
  Archives      tar  sha256sum  rsync
  Disques       lsblk  blkid  df  du  mkfs.ext4  mount  umount  udisksctl
  RAID          mdadm  cat /proc/mdstat  update-initramfs
  Droits        ls -l  chmod  chown  id  sudo
  Système       systemctl  journalctl  dmesg  ps  apt  history  clear
  À distance    ssh  exit  ping  ip a
Rien à craindre : le bouton « Réinitialiser » de la mission remet les machines à neuf.
`;

X._ = { B, BUILTIN, BreakSig, C, CMD, DAY, ExitSig, MON, PATHDIRS, ShErr, TZ, basename, can, clone, dfRow, dirname, dispatch, expandWord, fakeB64, fmt, fsz,
  getVar, gids, globRe, gname, gr, grAll, hash, hex, isRoot, isSudoer, kids, lines, loc, locked, lpad, mkHome, mkc, mkfile, modeStr, mountOf, mountUsed, node, norm,
  note, openWriter, opts, p2, pad, parse, parseSize, pw, pwAll, readFile, real, runNode, runScript, runSource, traverse, tzOff, uname, under, which };
X._.canDelete = canDelete;

// ===================================================================== la sauvegarde pilotée par la console (machines, plans, points de restauration)
// L.bk = { data, plans, pts, act, al, rest, … } ; les fichiers de srv-docs sont ceux du terminal : une restauration s'y voit avec ls.
const HR = 36e5, DAYMS = 864e5;
const MACH = X.MACH = {
  'srv-docs': { n: 'srv-docs', os: 'Debian 13', role: 'Dossiers partagés', kind: 'Serveur', vol: 180, delta: 4, who: 'Léa' },
  dc01: { n: 'dc01', os: 'Windows Server 2025', role: 'Annuaire et DNS', kind: 'Serveur', vol: 60, delta: 1, who: 'Quentin' },
  'srv-billets': { n: 'srv-billets', os: 'Debian 13, machine virtuelle', role: 'Billetterie : site et base de données', kind: 'Serveur', vol: 95, delta: 3, who: 'Antoine' },
  'pc-nadia': { n: 'pc-nadia', os: 'Windows 11', role: 'Portable de la comptabilité', kind: 'Poste de travail', vol: 45, delta: 1, who: 'Nadia', hours: [8, 18] },
};
const LOCS = X.LOCS = {
  nas: { n: 'srv-sauve', t: 'Dossier réseau', p: '\\\\srv-sauve\\sauvegardes', rate: 400, d: 'Le serveur de sauvegarde, dans la salle informatique d\'Aurora. Rapide, mais dans le même bâtiment.' },
  cloud: { n: 'Ondalis', t: 'Stockage dans le Cloud', p: 'Ondalis · centre de données de Lyon', rate: 60, imm: true, d: 'Le site distant de notre prestataire. Plus lent, mais loin d\'Aurora. Copies verrouillées pendant 30 jours.' },
};
const MODELS = X.MODELS = {
  inc: ['Toujours incrémentielle', 'La première est complète, toutes les suivantes ne copient que les changements.'],
  full: ['Toujours complète', 'Chaque sauvegarde copie tout. Simple à restaurer, mais longue et volumineuse.'],
  hebdo: ['Complète hebdomadaire, incrémentielle journalière', 'Une complète le lundi, puis les changements chaque jour.'],
  gfs: ['Complète mensuelle, différentielle hebdomadaire, incrémentielle journalière (GFS)', 'Une complète le 1er du mois, une différentielle le samedi, une incrémentielle les autres jours.'],
};
const TYPES = X.TYPES = { full: 'Complète', inc: 'Incrémentielle', diff: 'Différentielle' };
const dowOf = t => loc(t).getUTCDay();
const hhmm = t => { const d = loc(t); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
const at0 = t => { const d = loc(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - TZ; };
const mins = s => { const [h, m] = String(s).split(':').map(Number); return h * 60 + (m || 0); };
X.time = { at0, hhmm, mins, dowOf };
X.bkInit = L => {
  L.bk = { seq: 100, plans: [], pts: [], act: [], al: [], rest: [], down: {}, seen: {},
    data: { dc01: { 'Annuaire/comptes.dit': '61 comptes, 14 groupes', 'DNS/aurora.local.zone': '23 enregistrements' }, 'srv-billets': { 'base/billets.sql': 'dernier billet vendu : 48210', 'site/config.php': 'mode=production', 'site/index.php': 'Billetterie Aurora' }, 'pc-nadia': { 'Documents/Cloture-fevrier.xlsx': 'version 3', 'Documents/Relances.docx': 'version 1' } } };
  L.pca = { need: {}, chk: {}, order: ['docs', 'billets', 'annuaire', 'reseau'], orderOk: false, sheet: null, msg: null, inc: null };
};
// ---------------------------------------------------------------- contenu d'une machine à un instant donné
const ROOT = '/srv/partages';
function filesOf(L, m) { if (m !== 'srv-docs') return clone(Object.fromEntries(Object.entries(L.bk.data[m]).map(([k, c]) => [k, { c }]))); const H = L.H['srv-docs'], o = {}; for (const k of under(H, ROOT)) { const n = H.fs[k]; if (n.t === 'f') o[k.slice(ROOT.length + 1)] = clone(n); } return o; }
X.filesOf = filesOf;
const online = X.online = (L, m) => { if (L.bk.down[m]) return false; const h = MACH[m].hours; if (!h) return true; const k = hhmm(L.now) / 60, d = dowOf(L.now); return d >= 1 && d <= 5 && k >= h[0] && k < h[1]; };
function locErr(L, l) { if (l !== 'nas') return ''; const H = L.H['srv-sauve'], m = H.mounts.find(x => x.mp === '/sauvegardes'); if (L.bk.cut) return 'L\'emplacement est isolé du réseau.'; if (!m) return 'Impossible d\'accéder à l\'emplacement \\\\srv-sauve\\sauvegardes : le volume de sauvegarde n\'est pas monté sur srv-sauve.'; const a = H.md[m.dev.slice(5)]; return a && X.mdDead(a) ? 'Impossible de lire l\'emplacement : la grappe de disques est en panne.' : ''; }
X.locErr = locErr;
const ptsOf = X.ptsOf = (L, m, l, pl) => L.bk.pts.filter(p => p.m === m && (!l || p.loc === l) && (!pl || p.plan === pl)).sort((a, b) => a.t - b.t);
const ptOf = X.ptOf = (L, id) => L.bk.pts.find(p => p.id === id) || null;
function chain(L, p) { const o = []; let q = p, g = 0; while (q && g++ < 60) { o.unshift(q); if (!q.par) return q.type === 'full' ? o : null; q = ptOf(L, q.par); } return null; }
X.chain = chain;
// un point est restaurable si toute sa chaîne est présente, lisible, et si l'emplacement répond
function whyNot(L, p) { const e = locErr(L, p.loc); if (e) return e; const c = chain(L, p); if (!c) return 'Il manque une sauvegarde dans la chaîne : ce point ne peut plus être reconstruit.'; if (c.some(x => x.bad)) return 'Un fichier de sauvegarde de la chaîne est illisible (données endommagées).'; return ''; }
X.whyNot = whyNot;
const act = (L, op, m, ok, txt, x = {}) => { L.bk.act.unshift(Object.assign({ id: ++L.bk.seq, t: L.now, op, m, ok, txt }, x)); if (L.bk.act.length > 150) L.bk.act.length = 150; };
const alert = (L, sev, title, txt, m) => { if (L.bk.al.some(a => !a.done && a.title === title && a.m === m)) return; L.bk.al.unshift({ id: ++L.bk.seq, t: L.now, sev, title, txt, m }); };
X.bkAct = act; X.bkAlert = alert;
function typeFor(L, pl, m, l) { const P = ptsOf(L, m, l, pl.id); if (!P.length) return 'full'; const d = loc(L.now); if (pl.model === 'full') return 'full'; if (pl.model === 'hebdo') return d.getUTCDay() === 1 && at0(P[P.length - 1].t) !== at0(L.now) ? 'full' : 'inc'; if (pl.model === 'gfs') return d.getUTCDate() === 1 ? 'full' : d.getUTCDay() === 6 ? 'diff' : 'inc'; return 'inc'; }
function store(L, pl, m, l, type, files, o = {}) {
  const P = ptsOf(L, m, l, pl.id), last = P[P.length - 1], full = P.slice().reverse().find(p => p.type === 'full'); if (type !== 'full' && !full) type = 'full'; const M = MACH[m]; const since = full ? P.filter(p => p.t > full.t).length + 1 : 0, fs = pl.what === 'files' ? 0.25 : 1;
  const ref = type === 'diff' ? full : last, chg = type === 'full' ? Object.keys(files).length : Object.keys(files).filter(k => !ref.f[k] || ref.f[k].c !== files[k].c).length;
  const p = { id: ++L.bk.seq, m, plan: pl.id, type, t: o.t || L.now, loc: l, par: type === 'full' ? null : type === 'diff' ? full.id : last.id, size: Math.round((type === 'full' ? M.vol : type === 'inc' ? M.delta : Math.min(M.vol, M.delta * since)) * fs * 10) / 10, f: files, chg, enc: !!pl.enc }; Object.assign(p, o.x || {});
  if (l === 'nas' && !locErr(L, 'nas')) { const H = L.H['srv-sauve'], d = '/sauvegardes/cyber'; if (!H.fs[d]) H.fs[d] = { t: 'd', m: 0o750, u: 0, g: 0, mt: p.t }; p.file = `${m}-${pl.name.normalize('NFD').replace(/[^\w]+/g, '-')}-${String(P.length + 1).padStart(4, '0')}.tibx`; H.fs[d + '/' + p.file] = { t: 'f', m: 0o640, u: 0, g: 0, c: '', sz: Math.round(p.size * 1073741824), bin: 1, mt: p.t }; }
  L.bk.pts.push(p); return p;
}
function dropPt(L, p) { L.bk.pts.splice(L.bk.pts.indexOf(p), 1); if (p.file) delete L.H['srv-sauve'].fs['/sauvegardes/cyber/' + p.file]; }
// nettoyage : on supprime une chaîne entière, jamais une sauvegarde dont une autre dépend
function clean(L, pl, m, l) { if (!pl.keep || pl.keep.k === 'inf') return 0; let n = 0; for (;;) { const P = ptsOf(L, m, l, pl.id); const k = P.findIndex((p, i) => i > 0 && p.type === 'full'); if (k < 1) return n; const old = P.slice(0, k), ok = pl.keep.k === 'nb' ? P.length - k >= pl.keep.n : L.now - old[k - 1].t > pl.keep.n * DAYMS; if (!ok) return n; old.forEach(p => { dropPt(L, p); n++; }); } }
function runOne(L, pl, m, force) {
  if (!online(L, m)) { act(L, 'Sauvegarde', m, false, 'La machine est hors connexion : l\'agent ne répond pas.', { plan: pl.id }); alert(L, 'crit', 'La sauvegarde a échoué', `${m} était hors connexion à l'heure prévue. Aucune sauvegarde n'a été créée.`, m); return null; }
  const e = locErr(L, pl.loc); if (e) { act(L, 'Sauvegarde', m, false, e, { plan: pl.id }); alert(L, 'crit', 'La sauvegarde a échoué', e, m); return null; }
  const files = filesOf(L, m), T = force || typeFor(L, pl, m, pl.loc), p = store(L, pl, m, pl.loc, T, files), del = clean(L, pl, m, pl.loc); act(L, 'Sauvegarde', m, true, `${TYPES[p.type]}, ${p.size.toLocaleString('fr-FR')} Go vers ${LOCS[pl.loc].n}${del ? `. ${del} ancienne${del > 1 ? 's' : ''} supprimée${del > 1 ? 's' : ''}` : ''}`, { plan: pl.id, pt: p.id });
  if (pl.val) validate(L, p.id); if (pl.loc2 && pl.loc2 !== pl.loc) { const q = store(L, pl, m, pl.loc2, typeFor(L, pl, m, pl.loc2), clone(files), { x: { copy: 1 } }); clean(L, pl, m, pl.loc2); act(L, 'Réplication', m, true, `${TYPES[q.type]}, ${q.size.toLocaleString('fr-FR')} Go vers ${LOCS[pl.loc2].n}`, { plan: pl.id, pt: q.id }); } return p;
}
X.runPlan = (L, id, m, force) => { const pl = L.bk.plans.find(p => p.id === id); if (!pl || !pl.on) return []; const r = (m ? [m] : pl.ms).map(x => runOne(L, pl, x, force)); L.now += 12 * 6e4; return r; };
function validate(L, id) { const p = ptOf(L, id); if (!p) return false; const e = whyNot(L, p); p.val = e ? 'ko' : 'ok'; act(L, 'Validation', p.m, !e, e || `Point du ${fmt.iso(p.t)} : toutes les données sont lisibles.`, { pt: p.id }); if (e) alert(L, 'crit', 'La validation a échoué', e, p.m); return !e; }
X.validate = validate;
X.savePlan = (L, o) => {
  const err = m => { throw Error(m); }; if (!o.name || !o.name.trim()) err('Donne un nom au plan.'); if (!o.ms || !o.ms.length) err('Choisis au moins une machine.'); if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(o.at || '')) err('Écris l\'heure sous la forme 22:00.'); if (o.keep.k !== 'inf' && !(o.keep.n >= 1 && o.keep.n <= 3650)) err('Indique combien garder : un nombre entre 1 et 3650.'); if (o.enc && String(o.pass || '').length < 12 && !o.passOk) err('Le mot de passe de chiffrement doit compter au moins 12 caractères.'); if (o.loc2 && o.loc2 === o.loc) err('La réplication doit aller vers un autre emplacement.');
  const other = L.bk.plans.find(p => p.id !== o.id && p.on && p.ms.some(m => o.ms.includes(m))); if (other) err(`${other.ms.find(m => o.ms.includes(m))} est déjà protégé par le plan « ${other.name} ». Une machine suit un seul plan de sauvegarde ici.`);
  const pl = { id: o.id || 'p' + (++L.bk.seq), name: o.name.trim().slice(0, 40), ms: o.ms.slice(), what: o.what || 'machine', loc: o.loc, loc2: o.loc2 || '', model: o.model, at: o.at.padStart(5, '0'), days: +o.every ? 'all' : o.days || 'lv', every: +o.every || 0, keep: { k: o.keep.k, n: +o.keep.n || 0 }, enc: !!o.enc, passOk: !!o.enc, val: !!o.val, on: o.on !== false }; const i = L.bk.plans.findIndex(p => p.id === pl.id); if (i >= 0) L.bk.plans[i] = pl; else L.bk.plans.push(pl); act(L, i >= 0 ? 'Plan modifié' : 'Plan créé', pl.ms.join(', '), true, pl.name, { plan: pl.id }); return pl;
};
// ---------------------------------------------------------------- restauration
// o = { what: 'all' | [chemins], to: 'orig' | 'alt' | 'essai', dir, ow }
X.restoreTime = (L, p, what) => { const c = chain(L, p) || [p]; const files = Object.keys(p.f).length || 1, part = what === 'all' ? 1 : Math.max(0.01, what.length / files / 25); return Math.round((what === 'all' ? 8 : 3) + (c.reduce((s, x) => s + x.size, 0) * part * 60) / LOCS[p.loc].rate + (c.length - 1) * 3); };
X.restore1 = (L, id, o) => {
  const p = ptOf(L, id); if (!p) throw Error('Ce point de restauration n\'existe plus.'); const e = whyNot(L, p); if (e) { act(L, 'Restauration', p.m, false, e, { pt: id }); throw Error(e); }
  const keys = o.what === 'all' ? Object.keys(p.f) : o.what; if (!keys.length) throw Error('Choisis au moins un fichier.'); const m = p.m, t0 = L.now, dt = X.restoreTime(L, p, o.what); let dir = ''; const kept = []; const H = L.H['srv-docs'];
  if (o.to === 'alt') { if (m !== 'srv-docs') throw Error('Pour cette machine, choisis l\'emplacement d\'origine ou la machine d\'essai.'); dir = norm(o.dir || '', '/'); if (!/^\/(srv|var|home|tmp)\/./.test(dir)) throw Error('Indique un dossier de srv-docs, par exemple /srv/restauration.'); }
  L.now += dt * 6e4;
  if (o.to === 'orig') { if (m === 'srv-docs') { if (o.what === 'all') for (const k of under(H, ROOT)) if (H.fs[k].t === 'f') delete H.fs[k]; for (const k of keys) { const f = ROOT + '/' + k, ex = H.fs[f]; if (ex && !o.ow && o.what !== 'all') { kept.push(k); continue; } mkdirs(H, f, 0o2770, L.now); H.fs[f] = clone(p.f[k]); } } else { if (o.what === 'all') L.bk.data[m] = {}; for (const k of keys) L.bk.data[m][k] = p.f[k].c; } if (o.what === 'all') { delete L.bk.down[m]; L.bk.back = L.bk.back || {}; L.bk.back[m] = { t: L.now, pt: id, inf: !!p.inf }; } }
  if (o.to === 'alt') for (const k of keys) { const f = dir + '/' + k; mkdirs(H, f, 0o755, L.now, 1000); H.fs[f] = Object.assign(clone(p.f[k]), { u: 1000, g: 1000 }); }
  const r = { id: ++L.bk.seq, pt: id, m, t0, t1: L.now, mins: dt, to: o.to, dir, n: keys.length - kept.length, all: o.what === 'all', files: keys, kept, tests: {} }; L.bk.rest.unshift(r); act(L, 'Restauration', m, true, `${r.all ? 'Toute la machine' : r.n + ' élément' + (r.n > 1 ? 's' : '')} · ${o.to === 'orig' ? 'emplacement d\'origine' : o.to === 'alt' ? dir : 'machine d\'essai isolée'} · ${X.dur(dt)}`, { pt: id }); if (p.inf && o.to === 'orig') alert(L, 'crit', 'Programme malveillant détecté', `Le point restauré sur ${m} contenait déjà le programme de l'attaquant.`, m); return r;
};
function mkdirs(H, f, m, t, u = 0) { let q = ''; for (const s of dirname(f).split('/').filter(Boolean)) { const par = q; q += '/' + s; if (!node(H, q)) H.fs[q] = { t: 'd', m, u, g: (H.fs[par] || {}).g && !u ? H.fs[par].g : u, mt: t }; } }
X.dur = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
// ---------------------------------------------------------------- le temps qui passe : la vie d'Aurora, puis les sauvegardes prévues
function life(L) { const d = loc(L.now), k = `${String(d.getUTCDate()).padStart(2, '0')}${String(d.getUTCMonth() + 1).padStart(2, '0')}`, B = L.bk.data; if (d.getUTCDay() === 0 || d.getUTCDay() === 6) return; if (!L.bk.down['srv-docs']) { X.helpers.doc(L, `compta/facture-${k}.txt`, `FACTURE du ${fmt.iso(L.now)}\nClient : Club de Brelles\nTotal : ${200 + d.getUTCDate() * 7},00 EUR\n`); X.helpers.doc(L, 'accueil/planning.txt', `Semaine en cours, mis a jour le ${fmt.iso(L.now)}\nLundi : Lea\nMardi : Hugo\n`); }
  const b = B['srv-billets']['base/billets.sql']; if (!L.bk.down['srv-billets']) B['srv-billets']['base/billets.sql'] = b.replace(/\d+$/, n => +n + 140 + d.getUTCDate()); B['pc-nadia']['Documents/Relances.docx'] = 'version du ' + fmt.iso(L.now); }
X.life = life;
X.nextDay = L => {
  const end = at0(L.now) + DAYMS + 8.5 * HR, ev = []; for (let d = at0(L.now); d < end; d += DAYMS) { ev.push([d + 17 * HR, null]); for (const p of L.bk.plans) if (p.on) { const w = dowOf(d + 12 * HR); if (p.days === 'lv' && (w === 0 || w === 6)) continue; const s = p.every || 24; for (let h = p.every ? -Math.floor(mins(p.at) / 60 / s) * s : 0; mins(p.at) + h * 60 < 1440; h += s) ev.push([d + (mins(p.at) + h * 60) * 6e4, p]); } }
  ev.filter(e => e[0] > L.now && e[0] <= end).sort((a, b) => a[0] - b[0]).forEach(([t, p]) => { L.now = Math.max(L.now, t); if (p) p.ms.forEach(m => runOne(L, p, m)); else life(L); }); L.now = end; L.bk.nights = (L.bk.nights || 0) + 1;
};
// points déjà présents au début d'une mission : days = [[date, type?]], du plus ancien au plus récent
X.seedPts = (L, pl, m, l, list, tweak) => list.forEach(([t, type, x]) => { const f = filesOf(L, m); if (tweak) tweak(f, t); store(L, pl, m, l, type, f, { t, x }); });

// ===================================================================== continuité : services, plan écrit, contrôles, ordre de reprise
const SVC = X.SVC = {
  reseau: { n: 'Réseau de secours', d: 'Les switchs, le pare-feu et l\'accès à Internet.', dep: [] },
  annuaire: { n: 'Annuaire et DNS', m: 'dc01', d: 'Sans lui, personne ne se connecte et les noms de machines ne répondent plus.', dep: ['reseau'], who: 'Quentin', say: '« Les comptes changent peu : reprendre la copie de la veille ne me gêne pas. Mais tout le monde attend derrière. Il me le faut en deux heures, pas plus. »', rpo: 24, rto: 2 },
  billets: { n: 'Billetterie', m: 'srv-billets', d: 'Le site qui vend les billets des matchs, et sa base de données.', dep: ['reseau', 'annuaire'], who: 'Antoine', say: '« Un billet vendu et oublié, c\'est un spectateur bloqué au portillon. Je peux retrouver à la main quatre heures de ventes, pas davantage. Et au-delà de quatre heures d\'arrêt un jour de match, on ouvre des guichets papier. »', rpo: 4, rto: 4 },
  docs: { n: 'Dossiers partagés', m: 'srv-docs', d: 'Les documents du commerce, de la comptabilité et de l\'accueil.', dep: ['reseau', 'annuaire'], who: 'Nadia', say: '« Refaire une journée de saisie, c\'est pénible, mais possible. Deux jours, non. Et je peux travailler sur papier une journée, le temps que ça revienne. »', rpo: 24, rto: 24 },
};
const CHECKS = X.CHECKS = [
  { id: 'nuit', t: 'Sauvegarde des serveurs', plan: '« Les trois serveurs sont sauvegardés chaque nuit. »', src: 'Console de sauvegarde', real: 'Derniers points : srv-docs, cette nuit. dc01, cette nuit. srv-billets, il y a 9 jours : retiré du plan pendant une maintenance, jamais remis.', ok: false, why: 'Un serveur sur trois n\'est plus sauvegardé. Personne ne s\'en est aperçu, car aucune alerte ne part pour une machine sans plan.' },
  { id: 'site', t: 'Copie hors du site', plan: '« Une copie des serveurs part chaque nuit chez Ondalis. »', src: 'Relevé d\'Ondalis', real: 'Réplications reçues chaque nuit pour srv-docs et dc01, de 22 h 40 à 23 h 50. Verrouillage de 30 jours actif.', ok: true, why: 'La copie distante arrive chaque nuit pour les machines du plan. L\'oubli de srv-billets est déjà relevé à la première ligne.' },
  { id: 'ligne', t: 'Copie hors ligne', plan: '« Le disque du coffre est mis à jour chaque mois, puis débranché. »', src: 'Cahier du coffre', real: 'Dernière sortie du disque : 12 janvier 2027. Rien en février, rien en mars.', ok: false, why: 'Plus de dix semaines sans mise à jour, pour une règle mensuelle. En cas d\'attaque, on perdrait deux mois de travail.' },
  { id: 'essai', t: 'Essai de restauration', plan: '« Une restauration est testée chaque trimestre. »', src: 'Classeur des essais', real: 'Dernière fiche d\'essai : 4 juin 2026. Résultat : réussi. Aucune fiche depuis.', ok: false, why: 'Neuf mois sans essai. Les sauvegardes sont peut-être bonnes, mais rien ne le prouve.' },
  { id: 'gens', t: 'Personnes à appeler', plan: '« Astreinte informatique : Quentin, puis Bruno. »', src: 'Liste du personnel', real: 'Quentin : en poste. Bruno : stage terminé en novembre 2026, numéro coupé.', ok: false, why: 'Le second contact ne répondra pas. Un plan se met à jour à chaque départ.' },
  { id: 'cle', t: 'Mot de passe des sauvegardes', plan: '« Le mot de passe de chiffrement est dans une enveloppe scellée, au coffre de la direction. »', src: 'Vérification avec Karim', real: 'Enveloppe présente, scellé intact, ouverte et testée devant toi le 22 mars, puis refermée.', ok: true, why: 'Sans ce mot de passe, les sauvegardes chiffrées sont illisibles. Il est disponible sans dépendre d\'un serveur.' },
  { id: 'duree', t: 'Durée de reprise de la billetterie', plan: '« La billetterie redémarre en 4 heures au plus. »', src: 'Fiche d\'essai du 4 juin 2026', real: 'Durée mesurée, de l\'alerte à la vente d\'un billet d\'essai : 2 h 40.', ok: true, why: 'La mesure tient dans l\'objectif. Elle est ancienne : c\'est la ligne « essai » qui le signale.' },
  { id: 'contrat', t: 'Aide du prestataire', plan: '« Ondalis intervient à toute heure. »', src: 'Contrat Ondalis, article 6', real: 'Intervention garantie sous 4 heures ouvrées, du lundi au vendredi, de 8 h à 18 h.', ok: false, why: 'Les matchs ont lieu le samedi. Le plan compte sur une aide que le contrat ne promet pas.' },
];
X.orderOk = o => { const i = k => o.indexOf(k); return o.length === 4 && Object.keys(SVC).every(k => SVC[k].dep.every(d => i(d) < i(k))) && i('billets') < i('docs'); };
X.setNeed = (L, k, rpo, rto) => { if (!(rpo > 0 && rto > 0)) throw Error('Écris deux nombres d\'heures, plus grands que zéro.'); L.pca.need[k] = { rpo: +rpo, rto: +rto }; };
X.needOk = (L, k) => { const n = L.pca.need[k]; return !!n && n.rpo === SVC[k].rpo && n.rto === SVC[k].rto; };
X.setCheck = (L, id, v, note) => { L.pca.chk[id] = { v, note: String(note == null ? (L.pca.chk[id] || {}).note || '' : note).slice(0, 300) }; };
X.checkOk = (L, id) => { const c = CHECKS.find(x => x.id === id), r = L.pca.chk[id]; return !!r && (r.v === 'ok') === c.ok; };
// fiche d'essai : les deux mesures se calculent à partir des heures affichées
X.sheetTruth = (L, r) => { const p = ptOf(L, r.pt) || r.ptc; const ref = L.pca.inc && r.to === 'orig' ? L.pca.inc.t : r.t0; return p ? { rpo: (ref - p.t) / HR, rto: (r.t1 - (L.pca.inc && r.to === 'orig' ? L.pca.inc.t : r.t0)) / 6e4 } : null; };
X.saveSheet = (L, o) => { const r = L.bk.rest.find(x => x.id === +o.rest); if (!r) throw Error('Choisis la restauration dont tu fais la fiche.'); if (!(o.rpo >= 0) || o.rpo === '' || !(o.rto > 0)) throw Error('Remplis les deux mesures avec des nombres.'); if (!o.concl) throw Error('Choisis une conclusion.'); L.pca.sheet = { rest: r.id, m: r.m, rpo: +o.rpo, rto: +o.rto, concl: o.concl, t: L.now, obs: String(o.obs || '').slice(0, 400) }; return L.pca.sheet; };
X.sheetOk = (L, m) => { const s = L.pca.sheet; if (!s || (m && s.m !== m)) return false; const r = L.bk.rest.find(x => x.id === s.rest), T = r && X.sheetTruth(L, r); return !!T && Math.abs(s.rpo - T.rpo) <= 1 && Math.abs(s.rto - T.rto) <= 6; };
})(typeof window !== 'undefined' ? window : globalThis);

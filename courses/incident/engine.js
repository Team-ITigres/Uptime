(function (G) {
'use strict';
/* Sous-ensemble du shell pédagogique Uptime Linux adapté à la station de collecte. */
const X={},IR=G.IRX;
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

// ===================================================================== droits (rwx, bits spéciaux, ACL POSIX)
const PERM = { r: 4, w: 2, x: 1 };
function permFor(H, n, user) {
  const u = pw(H, user); if (!u) return 0;
  if (u.uid === n.u) return (n.m >> 6) & 7;
  const acl = n.acl; const mask = acl && acl.mask != null ? acl.mask : 7;
  if (acl && acl.u && acl.u[u.uid] != null) return acl.u[u.uid] & mask;
  const my = gids(H, user); let gp = -1;
  if (my.includes(n.g)) gp = acl ? ((n.m >> 3) & 7) & mask : (n.m >> 3) & 7;
  if (acl && acl.g) for (const g in acl.g) if (my.includes(+g)) gp = Math.max(gp, 0) | (acl.g[g] & mask);
  if (gp >= 0) return gp;
  return n.m & 7;
}
// acl.gobj = droits de l'entrée group:: (stockés dans m quand pas d'ACL, sinon dans acl.gobj ; m garde le masque)
function can(H, user, path, want) {
  if (user === 'root') { if (want !== 'x') return true; const n = node(H, path); return !!n && (n.t === 'd' || (n.m & 0o111) !== 0); }
  const n = node(H, path); if (!n) return false;
  const p = permFor(H, aclView(n), user); return (p & PERM[want]) === PERM[want];
}
// vue « classique » pour le calcul : si ACL étendue, le groupe propriétaire vaut acl.gobj
const aclView = n => (n.acl && n.acl.gobj != null) ? Object.assign({}, n, { m: (n.m & ~0o070) | (n.acl.gobj << 3) }) : n;
// traverse : x sur chaque répertoire parent
function traverse(H, user, path) {
  if (user === 'root') return true;
  const parts = path.split('/').filter(Boolean); let cur = '';
  for (let i = 0; i < parts.length - 1; i++) { cur += '/' + parts[i]; const r = real(H, cur); if (!r || !H.fs[r]) return true; if (!can(H, user, r, 'x')) return false; }
  return true;
}
X.perm = { can, traverse, permFor, aclView };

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
const KW = new Set(['if', 'then', 'elif', 'else', 'fi', 'for', 'in', 'do', 'done', 'while', 'until', '{', '}', '!', 'case', 'esac', 'function']);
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
    case 'PATH': return ctx.vars.PATH != null ? ctx.vars.PATH : '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin';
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
  if (!traverse(H, c.user, p)) return { err: 'Permission denied' };
  const r = real(H, p); const n = r && H.fs[r];
  if (!n) return { err: 'No such file or directory' };
  if (n.t === 'd') return { err: 'Is a directory', dir: true };
  if (!can(H, c.user, r, 'r')) return { err: 'Permission denied' };
  return { c: n.bin ? binText(n) : (n.c || ''), n, p: r };
}
const binText = n => n.tar ? '\u0000(archive tar compressée)\n' : n.gz ? '\u001f\u008b\b\u0000(données gzip)\n' : '\u007fELF\u0002\u0001\u0001(binaire)\n';
// ouverture en écriture (création avec umask/ACL par défaut, contrôle d'espace disque)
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
  else if (!app) { n.c = ''; delete n.sz; delete n.bin; delete n.tar; delete n.gz; n.mt = timeOf(c.L); }
  let buf = '';
  return { write: t => { buf += t; }, close: () => { n.c = (n.sz != null && app ? '' : (n.c || '')) + buf; if (n.sz != null) n.sz += utf8len(buf); n.mt = timeOf(c.L); onWrite(c, r); } };
}
// création d'un fichier/répertoire : propriétaire, umask, setgid du parent, ACL par défaut
function mkfile(c, p, content, dir) {
  const H = c.H, u = pw(H, c.user) || { uid: 0, gid: 0 }; const par = H.fs[real(H, dirname(p))] || {};
  const req = dir ? 0o777 : 0o666; const um = c.umask != null ? c.umask : (c.S && c.S.umask != null ? c.S.umask : 0o022);
  const nd = { t: dir ? 'd' : 'f', m: req & ~um, u: u.uid, g: (par.m & 0o2000) ? par.g : u.gid, mt: timeOf(c.L) };
  if (!dir) nd.c = content || '';
  if (dir && (par.m & 0o2000)) nd.m |= 0o2000;
  if (par.acl && par.acl.d) { const d = par.acl.d; nd.m = (nd.m & 0o7000) | (((d.uobj & (req >> 6)) & 7) << 6) | ((((d.mask != null ? d.mask : d.gobj) & (req >> 3)) & 7) << 3) | ((d.oobj & req) & 7); nd.acl = { u: Object.assign({}, d.u), g: Object.assign({}, d.g), gobj: d.gobj, mask: (d.mask != null ? d.mask : 7) & ((nd.m >> 3) & 7) }; nd.m = (nd.m & ~0o070) | (nd.acl.mask << 3); if (dir) nd.acl.d = clone(d); }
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
const PATHDIRS = ['/usr/local/sbin', '/usr/local/bin', '/usr/sbin', '/usr/bin', '/sbin', '/bin'];
const CMD = Object.create(null);   // nom → fn(c, args)
const BUILTIN = Object.create(null); // commandes internes de bash
X.CMD = CMD; X.BUILTIN = BUILTIN;
function which(H, name) { for (const d of PATHDIRS) { const p = d + '/' + name; const n = node(H, p); if (n && n.t === 'f') return real(H, p); } return null; }
function mkc(ctx, io, argv, o) { return { L: ctx.L, H: ctx.H, S: ctx.S, ctx, user: ctx.user, get cwd() { return ctx.cwd; }, set cwd(v) { ctx.cwd = v; }, io, out: io.out, err: io.err, inp: io.inp, tty: !!io.tty, interactive: !!(o && o.interactive), argv, umask: ctx.umask }; }
function dispatch(argv, ctx, io, o = {}) {
  const name = argv[0], args = argv.slice(1);
  const c = mkc(ctx, io, argv, o);
  if (BUILTIN[name]) return BUILTIN[name](c, args);
  if (ctx.funcs[name]) { const sub = Object.assign({}, ctx, { args: [name, ...args] }); try { return runNode(ctx.funcs[name], sub, io); } catch (e) { if (e && e.ret != null) return e.ret; throw e; } }
  if (name.includes('/')) return execPath(c, name, args);
  const bin = which(ctx.H, name);
  if (!bin) return notFound(c, name);
  return execBin(c, bin, name, args);
}
function execBin(c, bin, name, args) {
  const base = basename(bin);
  const fn = CMD[base] || CMD[name];
  const n = c.H.fs[bin];
  if (n && n.script) return runScript(c, bin, args);
  if (!fn) { c.err(`(simulation) ${name} existe sur ce serveur mais n'est pas simulé ici. Tape « help » pour la liste des commandes disponibles.\n`); return 1; }
  c.L.st.cmds[base] = (c.L.st.cmds[base] || 0) + 1;
  return fn(c, args);
}
function notFound(c, name) {
  if (c.H.os === 'ubuntu') { const pk = PKGHINT[name]; if (pk) { c.err(`Command '${name}' not found, but can be installed with:\n\nsudo apt install ${pk}\n`); return 127; } c.err(`${name}: command not found\n`); return 127; }
  c.err(`bash: ${name}: command not found\n`); return 127;
}
const PKGHINT = { htop: 'htop', tree: 'tree', lsof: 'lsof', dig: 'bind9-dnsutils', rsync: 'rsync', ncdu: 'ncdu', fail2ban: 'fail2ban', getfacl: 'acl', setfacl: 'acl', nginx: 'nginx-core', nc: 'netcat-openbsd', jq: 'jq', traceroute: 'traceroute', whois: 'whois' };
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
  const ctx = opts.same ? parent : { L: c.L, H: c.H, S: c.S, user: c.user, cwd: c.cwd, vars: Object.assign({}, exported(parent)), args, funcs: Object.create(null), last: 0, interactive: false, umask: parent.umask, pid: 3000 + Math.floor(Math.random() * 5000), script: shown };
  if (opts.same) { /* source : même contexte */ }
  try { return runNode(pr.ast, ctx, c.io); }
  catch (e) { if (e instanceof ExitSig) return e.code; if (e instanceof ShErr) { c.err(e.msg + '\n'); return e.code; } if (e && e.ret != null) return e.ret; throw e; }
}
const exported = ctx => { const o = {}; for (const k of Object.keys(ctx.vars)) if (ctx.exp && ctx.exp[k] || /^(HOME|USER|LOGNAME|PATH|LANG|TERM|SHELL)$/.test(k)) o[k] = ctx.vars[k]; return o; };
X.runSource = runSource;

// ===================================================================== builtins
const B = BUILTIN;
B.cd = (c, a) => {
  if (a.length > 1) { c.err('bash: cd: too many arguments\n'); return 1; }
  let t = a[0]; if (t == null || t === '~') t = getVar(c.ctx, 'HOME'); if (t === '-') t = c.ctx.oldpwd || c.cwd;
  const p = norm(t, c.cwd); const r = real(c.H, p); const n = r && c.H.fs[r];
  if (!n) { c.err(`bash: cd: ${a[0]}: No such file or directory\n`); return 1; }
  if (n.t !== 'd') { c.err(`bash: cd: ${a[0]}: Not a directory\n`); return 1; }
  if (!traverse(c.H, c.user, p) || !can(c.H, c.user, r, 'x')) { c.err(`bash: cd: ${a[0]}: Permission denied\n`); return 1; }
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
B.declare = B.local;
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
B.type = (c, a) => { let code = 0; for (const n of a) { if (B[n]) c.out(`${n} is a shell builtin\n`); else if (c.ctx.funcs[n]) c.out(`${n} is a function\n`); else { const w = which(c.H, n); if (w) c.out(`${n} is ${w.replace(/^\/usr\/bin/, '/usr/bin')}\n`); else { c.err(`bash: type: ${n}: not found\n`); code = 1; } } } return code; };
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
  return t + b(0o400, 0o200, 0o100, 0o4000, 's') + b(0o40, 0o20, 0o10, 0o2000, 's') + b(4, 2, 1, 0o1000, 't') + (n.acl && (Object.keys(n.acl.u || {}).length || Object.keys(n.acl.g || {}).length || n.acl.d) ? '+' : ''); };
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
  const fmtLong = ents => { const rows = ents.map(e => { const n = e.n; return [modeStr(n), String(linksOf(H, e.p, n)), F.has('n') ? String(n.u) : uname(H, n.u), F.has('n') ? String(n.g) : gname(H, n.g), n.t === 'f' && (n.dev) ? n.dev : sizeS(n), fmt.ls(n.mt, timeOf(c.L)), e.name + (n.t === 'l' ? ' -> ' + n.to : '')]; });
    const w = [0, 1, 2, 3, 4].map(k => Math.max(...rows.map(r => r[k].length))); return rows.map(r => `${pad(r[0], w[0])} ${lpad(r[1], w[1])} ${pad(r[2], w[2])} ${pad(r[3], w[3])} ${lpad(r[4], w[4])} ${r[5]} ${r[6]}`).join('\n') + (rows.length ? '\n' : ''); };
  const show = ents => long ? fmtLong(ents) : (c.tty && !F.has('1') ? columns(ents.map(e => e.name)) : ents.map(e => e.name).join('\n') + (ents.length ? '\n' : ''));
  if (files.length) c.out(show(sortE(files.map(([t, p, n]) => ({ name: t, p, n })))));
  const listDir = (t, p, hdr) => {
    const r = real(H, p);
    if (!can(H, c.user, r, 'r')) { c.err(`ls: cannot open directory '${t}': Permission denied\n`); code = 2; return; }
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
C.dir = C.ls;
C.cat = (c, args) => {
  const o = opts(args); let code = 0; const files = o.args.length ? o.args : ['-']; let buf = '';
  for (const f of files) { if (f === '-') { buf += c.inp || ''; continue; } const r = readFile(c, f); if (r.err) { c.err(`cat: ${f}: ${r.err}\n`); code = 1; continue; } buf += r.c; }
  if (o.f.has('n')) { let k = 0; buf = buf.split('\n').map((l, i, a) => i === a.length - 1 && l === '' ? l : `${lpad(++k, 6)}\t${l}`).join('\n'); }
  c.out(buf); return code;
};
C.less = (c, args) => { const r = C.cat(c, args.filter(a => !a.startsWith('-'))); if (c.tty) c.out('(simulation : less affiche tout le fichier ; dans un vrai terminal, q pour quitter, / pour chercher)\n'); return r; };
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
C.rev = (c, args) => { const r = readIn(c, args[0], 'rev'); if (r.err) return 1; c.out(lines(r.c).map(l => [...l].reverse().join('')).join('\n') + '\n'); return 0; };
C.nl = (c, args) => { const r = readIn(c, args[0], 'nl'); if (r.err) return 1; let k = 0; c.out(lines(r.c).map(l => l.trim() ? lpad(++k, 6) + '\t' + l : '').join('\n') + '\n'); return 0; };
C.column = (c, args) => { const o = opts(args, 's'); const r = readIn(c, o.args[0], 'column'); if (r.err) return 1; const rows = lines(r.c).map(l => o.v.s ? l.split(o.v.s) : l.trim().split(/\s+/)); const w = []; rows.forEach(rw => rw.forEach((x, k) => w[k] = Math.max(w[k] || 0, x.length))); c.out(rows.map(rw => rw.map((x, k) => k === rw.length - 1 ? x : pad(x, w[k] + 1)).join(' ').trimEnd()).join('\n') + '\n'); return 0; };
C.diff = (c, args) => { const o = opts(args); const [a, b] = o.args; const A = readFile(c, a), Bf = readFile(c, b); if (A.err) { c.err(`diff: ${a}: ${A.err}\n`); return 2; } if (Bf.err) { c.err(`diff: ${b}: ${Bf.err}\n`); return 2; } if (A.c === Bf.c) return 0;
  const x = lines(A.c), y = lines(Bf.c); const dp = Array.from({ length: x.length + 1 }, () => new Array(y.length + 1).fill(0)); for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) dp[i][j] = x[i] === y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const ops = []; let i = 0, j = 0; while (i < x.length || j < y.length) { if (i < x.length && j < y.length && x[i] === y[j]) { ops.push([' ', x[i]]); i++; j++; } else if (j < y.length && (i >= x.length || dp[i][j + 1] >= dp[i + 1][j])) { ops.push(['+', y[j]]); j++; } else { ops.push(['-', x[i]]); i++; } }
  if (o.f.has('u')) { c.out(`--- ${a}\t${fmt.isot(A.n.mt)}.000000000 +0100\n+++ ${b}\t${fmt.isot(Bf.n.mt)}.000000000 +0100\n@@ -1,${x.length} +1,${y.length} @@\n` + ops.map(([k, l]) => k + l).join('\n') + '\n'); return 1; }
  let ln1 = 0, ln2 = 0; for (const [k, l] of ops) { if (k === ' ') { ln1++; ln2++; continue; } if (k === '-') { ln1++; c.out(`${ln1}d${ln2}\n< ${l}\n`); } else { ln2++; c.out(`${ln1}a${ln2}\n> ${l}\n`); } } return 1; };
C.touch = (c, args) => { const o = opts(args); let code = 0; for (const f of o.args) { const p = norm(f, c.cwd); const n = node(c.H, p); if (n) { if (!can(c.H, c.user, real(c.H, p), 'w') && pw(c.H, c.user).uid !== n.u && c.user !== 'root') { c.err(`touch: cannot touch '${f}': Permission denied\n`); code = 1; continue; } n.mt = timeOf(c.L); continue; } const w = openWriter(c, f, true); if (w.err) { c.err(`touch: cannot touch '${f}': ${w.err}\n`); code = 1; continue; } w.close(); } if (!o.args.length) { c.err('touch: missing file operand\nTry \'touch --help\' for more information.\n'); return 1; } return code; };
C.mkdir = (c, args) => { const o = opts(args, 'm', { parents: 'p', mode: 'm' }); let code = 0; if (!o.args.length) { c.err('mkdir: missing operand\nTry \'mkdir --help\' for more information.\n'); return 1; }
  for (const f of o.args) { const p = norm(f, c.cwd); const chain = o.f.has('p') ? p.split('/').filter(Boolean).map((_, i, a) => '/' + a.slice(0, i + 1).join('/')) : [p];
    for (const d of chain) { const ex = node(c.H, d); if (ex) { if (d === p && !o.f.has('p')) { c.err(`mkdir: cannot create directory '${f}': File exists\n`); code = 1; } continue; } const par = real(c.H, dirname(d)); if (!par || !c.H.fs[par]) { c.err(`mkdir: cannot create directory '${f}': No such file or directory\n`); code = 1; break; } if (!traverse(c.H, c.user, d) || !can(c.H, c.user, par, 'w') || !can(c.H, c.user, par, 'x')) { c.err(`mkdir: cannot create directory '${f}': Permission denied\n`); code = 1; break; } const nd = mkfile(c, (par === '/' ? '' : par) + '/' + basename(d), null, true); if (o.v.m && d === p) nd.m = (nd.m & 0o7000) | parseInt(o.v.m, 8); } }
  return code; };
C.readlink = (c, args) => { const o = opts(args); const p = norm(o.args[0] || '', c.cwd); if (o.f.has('f') || o.f.has('e')) { const r = real(c.H, p); if (!r) return 1; c.out(r + '\n'); return 0; } const n = node(c.H, p, false); if (!n || n.t !== 'l') return 1; c.out(n.to + '\n'); return 0; };
C.realpath = (c, args) => { const r = real(c.H, norm(args[0] || '.', c.cwd)); if (!r || !c.H.fs[r]) { c.err(`realpath: ${args[0]}: No such file or directory\n`); return 1; } c.out(r + '\n'); return 0; };
C.basename = (c, a) => { let b = basename(a[0] || ''); if (a[1] && b.endsWith(a[1])) b = b.slice(0, -a[1].length); c.out(b + '\n'); return 0; };
C.dirname = (c, a) => { c.out(dirname(a[0] || '.') + '\n'); return 0; };
C.stat = (c, args) => { const o = opts(args, 'c', { format: 'c' }); let code = 0; for (const f of o.args) { const p = norm(f, c.cwd); const n = node(c.H, p, false); if (!n) { c.err(`stat: cannot statx '${f}': No such file or directory\n`); code = 1; continue; } const H = c.H;
    const oct = (n.m & 0o7777).toString(8).padStart(4, '0');
    if (o.v.c) { c.out(o.v.c.replace(/%a/g, (n.m & 0o7777).toString(8)).replace(/%A/g, modeStr(n).replace('+', '')).replace(/%U/g, uname(H, n.u)).replace(/%G/g, gname(H, n.g)).replace(/%s/g, fsz(n)).replace(/%n/g, f).replace(/%y/g, fmt.isot(n.mt)) + '\n'); continue; }
    c.out(`  File: ${f}${n.t === 'l' ? ' -> ' + n.to : ''}\n  Size: ${pad(fsz(n), 15)} Blocks: ${pad(Math.ceil(fsz(n) / 512 / 8) * 8, 10)} IO Block: 4096   ${n.t === 'd' ? 'directory' : n.t === 'l' ? 'symbolic link' : fsz(n) ? 'regular file' : 'regular empty file'}\nDevice: 8,2\tInode: ${hash(p) % 900000 + 100000}      Links: ${linksOf(H, p, n)}\nAccess: (${oct}/${modeStr(n).replace('+', '')})  Uid: (${lpad(n.u, 5)}/${lpad(uname(H, n.u), 8)})   Gid: (${lpad(n.g, 5)}/${lpad(gname(H, n.g), 8)})\nAccess: ${fmt.isot(n.mt)}.000000000 +0100\nModify: ${fmt.isot(n.mt)}.000000000 +0100\nChange: ${fmt.isot(n.mt)}.000000000 +0100\n Birth: ${fmt.isot(n.mt)}.000000000 +0100\n`); }
  return code; };
C.file = (c, args) => { for (const f of args) { const n = node(c.H, norm(f, c.cwd)); if (!n) { c.out(`${f}: cannot open \`${f}' (No such file or directory)\n`); continue; } c.out(`${f}: ${n.t === 'd' ? 'directory' : n.tar ? 'gzip compressed data, from Unix' : n.gz ? 'gzip compressed data, from Unix' : n.bin ? 'ELF 64-bit LSB pie executable, x86-64, version 1 (SYSV), dynamically linked, stripped' : /^#!.*bash/.test(n.c || '') ? 'Bourne-Again shell script, UTF-8 text executable' : !(n.c || '').length && n.sz == null ? 'empty' : /\r\n/.test(n.c || '') ? 'ASCII text, with CRLF line terminators' : 'ASCII text'}\n`); } return 0; };
C.tree = (c, args) => { const o = opts(args, 'L'); const root = o.args[0] || '.'; const p = norm(root, c.cwd); const H = c.H; let nd = 0, nf = 0; const max = +(o.v.L || 99); c.out(root + '\n');
  const walk = (d, pre, lvl) => { if (lvl > max) return; const r = real(H, d); if (!can(H, c.user, r, 'r')) return; const ks = kids(H, r).filter(k => o.f.has('a') || !k.startsWith('.')); ks.forEach((k, i) => { const last = i === ks.length - 1; const cp = (r === '/' ? '' : r) + '/' + k; const n = H.fs[cp]; c.out(pre + (last ? '└── ' : '├── ') + k + (n.t === 'l' ? ' -> ' + n.to : '') + '\n'); if (n.t === 'd') { nd++; walk(cp, pre + (last ? '    ' : '│   '), lvl + 1); } else nf++; }); };
  walk(p, '', 1); c.out(`\n${nd} director${nd !== 1 ? 'ies' : 'y'}, ${nf} file${nf !== 1 ? 's' : ''}\n`); return 0; };
C.clear = () => ({ clear: true });
C.env = (c, args) => { if (args.length) return dispatch(args, c.ctx, c.io, {}); const v = Object.assign({ SHELL: '/bin/bash', PWD: c.cwd, LOGNAME: c.user, HOME: getVar(c.ctx, 'HOME'), LANG: 'C.UTF-8', TERM: 'xterm-256color', USER: c.user, SHLVL: '1', PATH: getVar(c.ctx, 'PATH') }, exported(c.ctx)); c.out(Object.entries(v).map(([k, x]) => `${k}=${x}`).join('\n') + '\n'); return 0; };
C.printenv = (c, a) => { if (a[0]) { const v = a[0] === 'HOME' || a[0] === 'USER' || a[0] === 'PATH' ? getVar(c.ctx, a[0]) : (c.ctx.vars[a[0]]); if (v == null) return 1; c.out(v + '\n'); return 0; } return C.env(c, []); };

C.bash = (c, args) => {
  if (args[0] === '-c') { if (args[1] == null) { c.err('bash: -c: option requires an argument\n'); return 2; } return runSource(c, args[1], [args[2] || 'bash', ...args.slice(3)], 'bash'); }
  const a = args.filter(x => !/^-[ilxe]$/.test(x)); if (!a.length) { c.err('(simulation) pas de shell imbriqué ici : tu es déjà dans bash. Pour devenir root : sudo -i.\n'); return 1; }
  const r = readFile(c, a[0]); if (r.err) { c.err(`bash: ${a[0]}: ${r.err}\n`); return 127; }
  const pre = args.includes('-x') ? 'set -x\n' : ''; void pre;
  return runSource(c, r.c, [a[0], ...a.slice(1)], a[0]);
};
C.sh = C.bash; C.dash = C.bash;
C.which = (c, args) => { let code = 0; for (const n of args.filter(a => !a.startsWith('-'))) { const w = which(c.H, n); if (w) c.out(w + '\n'); else code = 1; } return code; };

// ===================================================================== sed (sous-ensemble GNU)
function sedParse(script, ere) {
  const cmds = []; let i = 0; const s = script;
  const err = (m) => { throw new ShErr(`sed: -e expression #1, char ${i}: ${m}`, 1); };
  const readRe = d => { let r = ''; while (i < s.length && s[i] !== d) { if (s[i] === '\\' && s[i + 1] === d) { r += d; i += 2; continue; } if (s[i] === '\\') { r += s[i] + (s[i + 1] || ''); i += 2; continue; } r += s[i++]; } if (s[i] !== d) return null; i++; return r; };
  const addr = () => { if (/[0-9]/.test(s[i])) { let n = ''; while (/[0-9]/.test(s[i])) n += s[i++]; return { n: +n }; } if (s[i] === '$') { i++; return { last: true }; } if (s[i] === '/' || s[i] === '\\') { const d = s[i] === '\\' ? s[++i] : '/'; i++; const r = readRe(d); if (r == null) err('unterminated address regex'); let fl = ''; if (s[i] === 'I') { fl = 'i'; i++; } return { re: posixRe(r, ere, fl) }; } return null; };
  while (i < s.length) {
    while (i < s.length && /[\s;]/.test(s[i])) i++; if (i >= s.length) break;
    const c = { a1: addr(), a2: null, neg: false };
    if (c.a1 && s[i] === ',') { i++; c.a2 = addr(); }
    while (s[i] === ' ') i++;
    if (s[i] === '!') { c.neg = true; i++; }
    c.k = s[i++];
    if (!c.k) err('missing command');
    if (c.k === 's') { const d = s[i++]; const re = readRe(d); if (re == null) err("unterminated `s' command"); const rep = readRe(d); if (rep == null) err("unterminated `s' command"); let fl = ''; while (i < s.length && /[gIipe0-9]/.test(s[i])) fl += s[i++]; c.re = posixRe(re, ere, (fl.includes('g') ? 'g' : '') + (/[Ii]/.test(fl) ? 'i' : '')); if (!c.re) err('Invalid preceding regular expression'); c.rep = rep.replace(/\$/g, '$$$$').replace(/\\([1-9])/g, '$$$1').replace(/(^|[^\\])&/g, '$1$$&').replace(/\\&/g, '&').replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\\//g, '/'); c.p = fl.includes('p'); const nth = /\d+/.exec(fl); c.nth = nth ? +nth[0] : 0; }
    else if ('aic'.includes(c.k)) { if (s[i] === '\\') i++; if (s[i] === '\n') i++; while (s[i] === ' ') i++; let t = ''; while (i < s.length && s[i] !== '\n') t += s[i++]; c.t = t.replace(/\\$/, ''); }
    else if ('dpq=nN'.includes(c.k)) { /* rien */ }
    else if (c.k === 'y') { const d = s[i++]; c.from = readRe(d); c.to = readRe(d); }
    else err(`unknown command: \`${c.k}'`);
    cmds.push(c);
    while (i < s.length && s[i] === ' ') i++;
    if (i < s.length && s[i] !== ';' && s[i] !== '\n' && s[i] !== '}') err(`extra characters after command`);
  }
  return cmds;
}
function sedRun(cmds, text, quiet) {
  const L2 = lines(text); const out = []; const rng = cmds.map(() => false); let stop = false;
  const hit = (a, ln, l) => a.n != null ? ln === a.n : a.last ? ln === L2.length : a.re ? (a.re.lastIndex = 0, a.re.test(l)) : false;
  for (let k = 0; k < L2.length && !stop; k++) {
    let ps = L2[k]; const ln = k + 1; let del = false; const after = [], before = [];
    for (let j = 0; j < cmds.length; j++) {
      const c = cmds[j]; let m = true;
      if (c.a1 && !c.a2) m = hit(c.a1, ln, ps);
      else if (c.a1 && c.a2) { if (rng[j]) { m = true; if (hit(c.a2, ln, ps) || (c.a2.n != null && ln >= c.a2.n)) rng[j] = false; } else if (hit(c.a1, ln, ps)) { m = true; rng[j] = !(c.a2.n != null && c.a2.n <= ln); } else m = false; }
      if (c.neg) m = !m; if (!m) continue;
      if (c.k === 's') { let n = 0; const before2 = ps; if (c.nth) ps = ps.replace(new RegExp(c.re.source, c.re.flags.includes('g') ? c.re.flags : c.re.flags + 'g'), (...mm) => (++n === c.nth ? mm[0].replace(new RegExp(c.re.source, c.re.flags.replace('g', '')), c.rep) : mm[0])); else ps = ps.replace(c.re, c.rep); if (c.p && ps !== before2) out.push(ps); }
      else if (c.k === 'd') { del = true; break; }
      else if (c.k === 'p') out.push(ps);
      else if (c.k === 'q') { stop = true; break; }
      else if (c.k === 'a') after.push(c.t);
      else if (c.k === 'i') before.push(c.t);
      else if (c.k === 'c') { before.push(c.t); del = true; break; }
      else if (c.k === '=') out.push(String(ln));
      else if (c.k === 'y') ps = [...ps].map(ch => { const i = c.from.indexOf(ch); return i < 0 ? ch : c.to[i]; }).join('');
    }
    out.push(...before); if (!del && !quiet) out.push(ps); out.push(...after);
  }
  return out.join('\n') + (out.length ? '\n' : '');
}
C.sed = (c, args) => {
  const scripts = []; let inplace = false, quiet = false, ere = false; const files = []; let bk = '';
  for (let i = 0; i < args.length; i++) { const a = args[i]; if (a === '-e') { scripts.push(args[++i]); continue; } if (a === '-n' || a === '--quiet') { quiet = true; continue; } if (a === '-E' || a === '-r') { ere = true; continue; } if (a.startsWith('-i') || a === '--in-place') { inplace = true; bk = a.slice(2); continue; } if (/^-[nEri]+$/.test(a)) { if (a.includes('n')) quiet = true; if (/[Er]/.test(a)) ere = true; if (a.includes('i')) inplace = true; continue; } if (a === '-f') { const r = readFile(c, args[++i]); if (r.err) { c.err(`sed: couldn't open file ${args[i]}: ${r.err}\n`); return 1; } scripts.push(r.c); continue; } if (!scripts.length && !a.startsWith('-')) { scripts.push(a); continue; } files.push(a); }
  if (!scripts.length) { c.err('Usage: sed [OPTION]... {script-only-if-no-other-script} [input-file]...\n'); return 1; }
  let cmds; try { cmds = sedParse(scripts.join('\n'), ere); } catch (e) { if (e instanceof ShErr) { c.err(e.msg + '\n'); return 1; } throw e; }
  if (inplace) {
    if (!files.length) { c.err('sed: no input files\n'); return 1; } let code = 0;
    for (const f of files) { const r = readFile(c, f); if (r.err) { c.err(`sed: can't read ${f}: ${r.err}\n`); code = 2; continue; } const d = real(c.H, dirname(norm(f, c.cwd))); if (!can(c.H, c.user, d, 'w')) { c.err(`sed: couldn't open temporary file ${d}/sed${fakeB64(f + timeOf(c.L), 6)}: Permission denied\n`); code = 4; continue; } if (diskFull(c.L, c.H, r.p, c.user)) { c.err(`sed: couldn't open temporary file ${d}/sed${fakeB64(f, 6)}: No space left on device\n`); code = 4; continue; }
      if (bk) { const bn = clone(r.n); c.H.fs[r.p + bk] = bn; }
      r.n.c = sedRun(cmds, r.c, quiet); delete r.n.sz; r.n.mt = timeOf(c.L); const u = pw(c.H, c.user); if (c.user !== 'root' || true) { r.n.u = r.n.u; } void u; onWrite(c, r.p); }
    return code;
  }
  let buf = ''; let code = 0;
  for (const f of (files.length ? files : ['-'])) { if (f === '-') { buf += c.inp || ''; continue; } const r = readFile(c, f); if (r.err) { c.err(`sed: can't read ${f}: ${r.err}\n`); code = 2; continue; } buf += r.c; }
  c.out(sedRun(cmds, buf, quiet)); return code;
};

// ===================================================================== awk (sous-ensemble : motifs, $n, NR/NF, tableaux, printf, fonctions courantes)
function awkLex(src) {
  const T = []; let i = 0;
  const kw = new Set(['BEGIN', 'END', 'print', 'printf', 'if', 'else', 'for', 'in', 'while', 'next', 'exit', 'delete', 'getline', 'function', 'return']);
  let lastSig = null;
  while (i < src.length) {
    const ch = src[i];
    if (ch === ' ' || ch === '\t') { i++; continue; }
    if (ch === '\\' && src[i + 1] === '\n') { i += 2; continue; }
    if (ch === '\n' || ch === ';') { T.push({ t: 'nl' }); i++; lastSig = 'nl'; continue; }
    if (ch === '#') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (ch === '"') { let s = ''; i++; while (i < src.length && src[i] !== '"') { if (src[i] === '\\') { const n = src[++i]; s += n === 'n' ? '\n' : n === 't' ? '\t' : n; i++; continue; } s += src[i++]; } i++; T.push({ t: 's', v: s }); lastSig = 'v'; continue; }
    if (ch === '/' && (!lastSig || lastSig === 'op' || lastSig === 'nl' || lastSig === '(' )) { let r = ''; i++; while (i < src.length && src[i] !== '/') { if (src[i] === '\\') { r += src[i] + src[i + 1]; i += 2; continue; } r += src[i++]; } i++; T.push({ t: 're', v: r }); lastSig = 'v'; continue; }
    let m = /^[0-9]+(\.[0-9]+)?/.exec(src.slice(i)); if (m) { T.push({ t: 'n', v: +m[0] }); i += m[0].length; lastSig = 'v'; continue; }
    m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i)); if (m) { T.push({ t: kw.has(m[0]) ? 'k' : 'id', v: m[0] }); i += m[0].length; lastSig = kw.has(m[0]) && !['getline'].includes(m[0]) ? 'op' : 'v'; continue; }
    m = /^(\+\+|--|\+=|-=|\*=|\/=|%=|==|!=|<=|>=|&&|\|\||!~|>>|[-+*/%<>=!~?:,(){}\[\]$|])/.exec(src.slice(i));
    if (m) { T.push({ t: 'o', v: m[0] }); i += m[0].length; lastSig = [')', ']', '$'].includes(m[0]) ? (m[0] === '$' ? 'op' : 'v') : (m[0] === '(' ? '(' : (m[0] === '++' || m[0] === '--') ? 'v' : 'op'); continue; }
    throw new ShErr(`awk: line 1: syntax error at or near ${ch}`, 2);
  }
  return T;
}
function awkParse(src) {
  const T = awkLex(src); let p = 0;
  const pk = (o) => T[p] && (T[p].v === o) && (T[p].t === 'o' || T[p].t === 'k');
  const eat = (o) => { if (!pk(o)) throw new ShErr(`awk: line 1: syntax error at or near ${T[p] ? (T[p].v != null ? T[p].v : 'end of line') : 'end of file'}`, 2); p++; };
  const nl = () => { while (T[p] && T[p].t === 'nl') p++; };
  const items = [];
  nl();
  while (p < T.length) {
    let pat = null;
    if (T[p].t === 'k' && (T[p].v === 'BEGIN' || T[p].v === 'END')) { pat = T[p].v; p++; }
    else if (!pk('{')) pat = expr();
    nl();
    let body = null; if (pk('{')) body = block();
    items.push({ pat, body }); nl();
  }
  return items;
  function block() { eat('{'); const st = []; nl(); while (!pk('}')) { if (p >= T.length) throw new ShErr('awk: line 1: syntax error at end of file', 2); st.push(stmt()); nl(); } eat('}'); return st; }
  function simpleOrBlock() { nl(); if (pk('{')) return { k: 'blk', st: block() }; return stmt(); }
  function stmt() {
    const t = T[p];
    if (t.t === 'k' && (t.v === 'print' || t.v === 'printf')) { p++; const args = []; let paren = false; if (pk('(')) { /* print(...) */ const save = p; p++; try { args.push(expr()); while (pk(',')) { p++; args.push(expr()); } eat(')'); paren = true; } catch (e) { p = save; args.length = 0; } } if (!paren && T[p] && T[p].t !== 'nl' && !pk('}') && !pk('>')) { args.push(expr(true)); while (pk(',')) { p++; args.push(expr(true)); } } let red = null; if (pk('>') || pk('>>')) { const op = T[p++].v; red = { op, e: primary() }; } return { k: t.v, args, red }; }
    if (t.t === 'k' && t.v === 'if') { p++; eat('('); const c = expr(); eat(')'); const a = simpleOrBlock(); let save = p; nl(); let b = null; if (T[p] && T[p].t === 'k' && T[p].v === 'else') { p++; b = simpleOrBlock(); } else p = save; return { k: 'if', c, a, b }; }
    if (t.t === 'k' && t.v === 'for') { p++; eat('('); if (T[p].t === 'id' && T[p + 1] && T[p + 1].v === 'in') { const v = T[p].v; p += 2; const arr = T[p++].v; eat(')'); return { k: 'forin', v, arr, body: simpleOrBlock() }; } const init = pk(';') ? null : expr(); while (T[p] && T[p].t === 'nl') p++; const cond = expr(); while (T[p] && T[p].t === 'nl') p++; const inc = pk(')') ? null : expr(); eat(')'); return { k: 'for', init, cond, inc, body: simpleOrBlock() }; }
    if (t.t === 'k' && t.v === 'while') { p++; eat('('); const c = expr(); eat(')'); return { k: 'while', c, body: simpleOrBlock() }; }
    if (t.t === 'k' && t.v === 'next') { p++; return { k: 'next' }; }
    if (t.t === 'k' && t.v === 'exit') { p++; return { k: 'exit' }; }
    if (t.t === 'k' && t.v === 'delete') { p++; const e = primary(); return { k: 'delete', e }; }
    if (pk('{')) return { k: 'blk', st: block() };
    return { k: 'expr', e: expr() };
  }
  function expr(noGt) { return ternary(noGt); }
  function ternary(noGt) { const c = assign(noGt); if (pk('?')) { p++; const a = assign(noGt); eat(':'); const b = assign(noGt); return { k: '?:', c, a, b }; } return c; }
  function assign(noGt) { const l = or(noGt); if (T[p] && T[p].t === 'o' && ['=', '+=', '-=', '*=', '/=', '%='].includes(T[p].v)) { const op = T[p++].v; const r = assign(noGt); return { k: 'asg', op, l, r }; } return l; }
  function or(noGt) { let l = and(noGt); while (pk('||')) { p++; nl(); l = { k: 'bin', op: '||', l, r: and(noGt) }; } return l; }
  function and(noGt) { let l = inop(noGt); while (pk('&&')) { p++; nl(); l = { k: 'bin', op: '&&', l, r: inop(noGt) }; } return l; }
  function inop(noGt) { let l = match(noGt); if (T[p] && T[p].t === 'k' && T[p].v === 'in') { p++; const arr = T[p++].v; return { k: 'in', key: l, arr }; } return l; }
  function match(noGt) { let l = cmp(noGt); while (pk('~') || pk('!~')) { const op = T[p++].v; l = { k: 'bin', op, l, r: cmp(noGt) }; } return l; }
  function cmp(noGt) { let l = cat(); while (T[p] && T[p].t === 'o' && ['<', '<=', '==', '!=', '>=', '>'].includes(T[p].v) && !(noGt && T[p].v === '>')) { const op = T[p++].v; l = { k: 'bin', op, l, r: cat() }; } return l; }
  function cat() { let l = add(); while (T[p] && (T[p].t === 's' || T[p].t === 'n' || T[p].t === 'id' || (T[p].t === 'o' && ['$', '(', '!', '-'].includes(T[p].v) && T[p].v !== '-') || T[p].t === 're')) { l = { k: 'cat', l, r: add() }; } return l; }
  function add() { let l = mul(); while (pk('+') || pk('-')) { const op = T[p++].v; l = { k: 'bin', op, l, r: mul() }; } return l; }
  function mul() { let l = unary(); while (pk('*') || pk('/') || pk('%')) { const op = T[p++].v; l = { k: 'bin', op, l, r: unary() }; } return l; }
  function unary() { if (pk('!')) { p++; return { k: 'not', e: unary() }; } if (pk('-')) { p++; return { k: 'neg', e: unary() }; } if (pk('+')) { p++; return unary(); } if (pk('++') || pk('--')) { const op = T[p++].v; return { k: 'pre', op, e: postfix() }; } return postfix(); }
  function postfix() { const e = primary(); if (pk('++') || pk('--')) { const op = T[p++].v; return { k: 'post', op, e }; } return e; }
  function primary() {
    const t = T[p]; if (!t) throw new ShErr('awk: line 1: syntax error at end of line', 2);
    if (t.t === 'n') { p++; return { k: 'num', v: t.v }; }
    if (t.t === 's') { p++; return { k: 'str', v: t.v }; }
    if (t.t === 're') { p++; return { k: 're', v: t.v }; }
    if (pk('$')) { p++; return { k: 'fld', e: primary() }; }
    if (pk('(')) { p++; const e = expr(); eat(')'); return e; }
    if (t.t === 'id') { p++; if (pk('(')) { p++; const args = []; if (!pk(')')) { args.push(expr()); while (pk(',')) { p++; args.push(expr()); } } eat(')'); return { k: 'call', f: t.v, args }; } if (pk('[')) { p++; const idx = [expr()]; while (pk(',')) { p++; idx.push(expr()); } eat(']'); return { k: 'idx', v: t.v, idx }; } return { k: 'var', v: t.v }; }
    if (t.t === 'k' && t.v === 'getline') { p++; return { k: 'num', v: 0 }; }
    throw new ShErr(`awk: line 1: syntax error at or near ${t.v != null ? t.v : 'end of line'}`, 2);
  }
}
const isNumStr = v => typeof v === 'number' || /^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?\s*$/.test(String(v));
const toNum = v => { if (typeof v === 'number') return v; const m = /^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/.exec(String(v)); return m ? +m[0] : 0; };
const toStr = v => typeof v === 'number' ? (Number.isInteger(v) ? String(v) : String(+v.toPrecision(6))) : String(v == null ? '' : v);
function awkRun(prog, inputs, FSv, vars, c) {
  const V = Object.assign({ FS: FSv == null ? ' ' : FSv, OFS: ' ', ORS: '\n', NR: 0, NF: 0, FILENAME: '' }, vars); const A = {}; let F = [''];
  let out = ''; const files = {};
  const setRec = l => { F = [l]; const fs = V.FS; const parts = fs === ' ' ? l.trim().split(/\s+/).filter(x => x !== '') : (fs.length === 1 ? l.split(fs) : l.split(new RegExp(fs))); F.push(...parts); V.NF = parts.length; };
  const getF = i => { i = toNum(i); return i === 0 ? F[0] : (F[i] != null ? F[i] : ''); };
  const setF = (i, v) => { i = toNum(i); if (i === 0) { setRec(toStr(v)); return; } while (F.length <= i) F.push(''); F[i] = toStr(v); V.NF = F.length - 1; F[0] = F.slice(1).join(V.OFS); };
  class Next {} class Exit {}
  const lval = (e, v) => { if (e.k === 'var') V[e.v] = v; else if (e.k === 'idx') { A[e.v] = A[e.v] || {}; A[e.v][e.idx.map(x => toStr(ev(x))).join('\u001c')] = v; } else if (e.k === 'fld') setF(ev(e.e), v); return v; };
  const ev = e => {
    switch (e.k) {
      case 'num': return e.v; case 'str': return e.v;
      case 're': return new RegExp(posixRe(e.v, true).source).test(F[0]) ? 1 : 0;
      case 'fld': return getF(ev(e.e));
      case 'var': return V[e.v] != null ? V[e.v] : '';
      case 'idx': { const a = A[e.v] || (A[e.v] = {}); const k = e.idx.map(x => toStr(ev(x))).join('\u001c'); return a[k] != null ? a[k] : ''; }
      case 'in': { const a = A[e.arr] || {}; return a[toStr(ev(e.key))] != null ? 1 : 0; }
      case 'asg': { const r = ev(e.r); if (e.op === '=') return lval(e.l, r); const l = toNum(ev(e.l)), rn = toNum(r); return lval(e.l, e.op === '+=' ? l + rn : e.op === '-=' ? l - rn : e.op === '*=' ? l * rn : e.op === '/=' ? l / rn : l % rn); }
      case 'pre': { const v = toNum(ev(e.e)) + (e.op === '++' ? 1 : -1); return lval(e.e, v); }
      case 'post': { const v = toNum(ev(e.e)); lval(e.e, v + (e.op === '++' ? 1 : -1)); return v; }
      case 'not': return truthy(ev(e.e)) ? 0 : 1;
      case 'neg': return -toNum(ev(e.e));
      case '?:': return truthy(ev(e.c)) ? ev(e.a) : ev(e.b);
      case 'cat': return toStr(ev(e.l)) + toStr(ev(e.r));
      case 'bin': {
        if (e.op === '&&') return truthy(ev(e.l)) && truthy(ev(e.r)) ? 1 : 0;
        if (e.op === '||') return truthy(ev(e.l)) || truthy(ev(e.r)) ? 1 : 0;
        if (e.op === '~' || e.op === '!~') { const re = e.r.k === 're' ? posixRe(e.r.v, true) : posixRe(toStr(ev(e.r)), true); const r = re.test(toStr(ev(e.l))); return (e.op === '~' ? r : !r) ? 1 : 0; }
        const l = ev(e.l), r = ev(e.r);
        if (['<', '<=', '==', '!=', '>=', '>'].includes(e.op)) { let a = l, b = r; if (isNumStr(l) && isNumStr(r)) { a = toNum(l); b = toNum(r); } else { a = toStr(l); b = toStr(r); } return ({ '<': a < b, '<=': a <= b, '==': a === b, '!=': a !== b, '>=': a >= b, '>': a > b })[e.op] ? 1 : 0; }
        const a = toNum(l), b = toNum(r); return e.op === '+' ? a + b : e.op === '-' ? a - b : e.op === '*' ? a * b : e.op === '/' ? a / b : a % b;
      }
      case 'call': return call(e.f, e.args);
    }
    return '';
  };
  const truthy = v => typeof v === 'number' ? v !== 0 : (isNumStr(v) && v !== '' ? toNum(v) !== 0 : v !== '');
  const sprintf = (f, args) => { let k = 0; return toStr(f).replace(/%([-0-9.]*)([sdifcx%])/g, (m, w, t) => { if (t === '%') return '%'; const v = args[k++]; let r; if (t === 'd' || t === 'i') r = String(Math.trunc(toNum(v))); else if (t === 'f') { const pr = /\.(\d+)/.exec(w); r = toNum(v).toFixed(pr ? +pr[1] : 6); } else if (t === 'x') r = Math.trunc(toNum(v)).toString(16); else if (t === 'c') r = typeof v === 'number' ? String.fromCharCode(v) : toStr(v)[0] || ''; else { r = toStr(v); const pr = /\.(\d+)/.exec(w); if (pr) r = r.slice(0, +pr[1]); } const wd = parseInt(w, 10); if (wd) r = w.startsWith('-') ? pad(r, Math.abs(wd)) : lpad(r, wd); return r; }); };
  const call = (f, a) => {
    const x = i => ev(a[i]);
    switch (f) {
      case 'length': return a.length ? (a[0].k === 'var' && A[a[0].v] ? Object.keys(A[a[0].v]).length : toStr(x(0)).length) : F[0].length;
      case 'substr': { const s = toStr(x(0)); const st = Math.round(toNum(x(1))); const n = a.length > 2 ? Math.round(toNum(x(2))) : s.length; return s.substr(Math.max(0, st - 1), Math.max(0, n + Math.min(0, st - 1))); }
      case 'tolower': return toStr(x(0)).toLowerCase(); case 'toupper': return toStr(x(0)).toUpperCase();
      case 'int': return Math.trunc(toNum(x(0)));
      case 'index': return toStr(x(0)).indexOf(toStr(x(1))) + 1;
      case 'sprintf': return sprintf(x(0), a.slice(1).map(ev));
      case 'split': { const s = toStr(x(0)); const sep = a.length > 2 ? toStr(x(2)) : V.FS; const parts = sep === ' ' ? s.trim().split(/\s+/) : s.split(sep.length === 1 ? sep : new RegExp(sep)); const nm = a[1].v; A[nm] = {}; parts.forEach((v, i) => A[nm][i + 1] = v); return parts.length; }
      case 'sub': case 'gsub': { const re = a[0].k === 're' ? posixRe(a[0].v, true, f === 'gsub' ? 'g' : '') : new RegExp(toStr(x(0)).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), f === 'gsub' ? 'g' : ''); const tgt = a[2] || { k: 'fld', e: { k: 'num', v: 0 } }; const s = toStr(ev(tgt)); let n = 0; const r = s.replace(re, () => { n++; return toStr(x(1)).replace(/&/g, '$&'); }); if (n) lval(tgt, r); return n; }
      case 'match': { const re = a[1].k === 're' ? posixRe(a[1].v, true) : new RegExp(toStr(x(1))); const m = re.exec(toStr(x(0))); V.RSTART = m ? m.index + 1 : 0; V.RLENGTH = m ? m[0].length : -1; return V.RSTART; }
      case 'system': return 0;
    }
    throw new ShErr(`awk: calling undefined function ${f}`, 2);
  };
  const emit = (s, red) => { if (red) { const fn = toStr(ev(red.e)); files[fn] = (files[fn] || (red.op === '>>' ? '\u0000app' : '')) + s; } else out += s; };
  const exec = st => {
    for (const s of st) {
      switch (s.k) {
        case 'print': emit((s.args.length ? s.args.map(a => { const v = ev(a); return toStr(v); }).join(V.OFS) : F[0]) + V.ORS, s.red); break;
        case 'printf': emit(sprintf(ev(s.args[0]), s.args.slice(1).map(ev)), s.red); break;
        case 'if': if (truthy(ev(s.c))) exec([s.a]); else if (s.b) exec([s.b]); break;
        case 'forin': { const a = A[s.arr] || {}; for (const k of Object.keys(a)) { V[s.v] = k; exec([s.body]); } break; }
        case 'for': { if (s.init) ev(s.init); let g = 0; while (truthy(ev(s.cond)) && g++ < 100000) { exec([s.body]); if (s.inc) ev(s.inc); } break; }
        case 'while': { let g = 0; while (truthy(ev(s.c)) && g++ < 100000) exec([s.body]); break; }
        case 'blk': exec(s.st); break;
        case 'next': throw new Next();
        case 'exit': throw new Exit();
        case 'delete': if (s.e.k === 'idx') { const a = A[s.e.v] || {}; delete a[s.e.idx.map(x => toStr(ev(x))).join('\u001c')]; } else if (s.e.k === 'var') A[s.e.v] = {}; break;
        case 'expr': ev(s.e); break;
      }
    }
  };
  try {
    for (const it of prog) if (it.pat === 'BEGIN') exec(it.body || []);
    for (const [fname, text] of inputs) { V.FILENAME = fname; for (const l of lines(text)) { V.NR++; setRec(l); try { for (const it of prog) { if (it.pat === 'BEGIN' || it.pat === 'END') continue; if (it.pat && !truthy(ev(it.pat))) continue; if (it.body) exec(it.body); else out += F[0] + V.ORS; } } catch (e) { if (!(e instanceof Next)) throw e; } } }
  } catch (e) { if (!(e instanceof Exit)) throw e; }
  try { for (const it of prog) if (it.pat === 'END') exec(it.body || []); } catch (e) { if (!(e instanceof Exit)) throw e; }
  for (const fn in files) { const app = files[fn].startsWith('\u0000app'); const w = openWriter(c, fn, app); if (!w.err) { w.write(files[fn].replace('\u0000app', '')); w.close(); } }
  return out;
}
C.awk = (c, args) => {
  let FSv = null; const vars = {}; let prog = null; const files = [];
  for (let i = 0; i < args.length; i++) { const a = args[i]; if (a === '-F') { FSv = args[++i]; continue; } if (a.startsWith('-F')) { FSv = a.slice(2); continue; } if (a === '-v') { const m = /^([^=]+)=(.*)$/.exec(args[++i]); if (m) vars[m[1]] = m[2]; continue; } if (prog == null) { prog = a; continue; } files.push(a); }
  if (FSv === '\\t' || FSv === 't') FSv = FSv === 't' ? 't' : '\t';
  if (prog == null) { c.err('usage: awk [-F value] [-v var=value] [--] \'program text\' [file ...]\n'); return 2; }
  let P; try { P = awkParse(prog); } catch (e) { if (e instanceof ShErr) { c.err(e.msg.replace('awk:', 'awk:') + `\n awk: line 1: ${prog}\n`); return 2; } throw e; }
  const inputs = []; for (const f of (files.length ? files : ['-'])) { if (f === '-') { inputs.push(['', c.inp || '']); continue; } const r = readFile(c, f); if (r.err) { c.err(`awk: cannot open "${f}" (${r.err})\n`); return 2; } inputs.push([f, r.c]); }
  try { c.out(awkRun(P, inputs, FSv, vars, c)); } catch (e) { if (e instanceof ShErr) { c.err(e.msg + '\n'); return 2; } throw e; }
  return 0;
};
C.mawk = C.awk; C.gawk = C.awk;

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
      case '-mtime': case '-mmin': { const a = v(); const m = /^([+-]?)(\d+)$/.exec(a); const per = t === '-mtime' ? 864e5 : 6e4; return (p, n) => { const age = Math.floor((timeOf(c.L) - n.mt) / per); return m[1] === '+' ? age > +m[2] : m[1] === '-' ? age < +m[2] : age === +m[2]; }; }
      case '-newer': { const ref = node(H, norm(v(), c.cwd)); return (p, n) => ref && n.mt > ref.mt; }
      case '-user': { const u = v(); return (p, n) => uname(H, n.u) === u || String(n.u) === u; }
      case '-group': { const g = v(); return (p, n) => gname(H, n.g) === g || String(n.g) === g; }
      case '-perm': { const a = v(); const m = /^([-/]?)([0-7]+)$/.exec(a); const want = parseInt(m[2], 8); return (p, n) => { const mm = n.m & 0o7777; return m[1] === '-' ? (mm & want) === want : m[1] === '/' ? (mm & want) !== 0 : mm === want; }; }
      case '-empty': return (p, n) => n.t === 'd' ? !kids(H, p).length : fsz(n) === 0;
      case '-maxdepth': maxd = +v(); return () => true;
      case '-mindepth': mind = +v(); return () => true;
      case '-print': hasAction = true; return (p) => { out.push(p); return true; };
      case '-ls': hasAction = true; return (p, n) => { out.push(`${lpad(hash(p) % 900000, 8)} ${lpad(Math.ceil(fsz(n) / 1024), 6)} ${modeStr(n)} ${lpad(linksOf(H, p, n), 3)} ${pad(uname(H, n.u), 8)} ${pad(gname(H, n.g), 8)} ${lpad(fsz(n), 12)} ${fmt.ls(n.mt, timeOf(c.L))} ${p}`); return true; };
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
function session(L, name) {
  const spec = (L.spec && L.spec.routers && L.spec.routers[name]) || {}; const home = spec.host || name;
  const S = { L, name, home, via: spec.via || null, cur: { host: home, user: spec.user || 'quentin', cwd: spec.cwd || (pw(L.H[home], spec.user || 'quentin') || {}).home || '/', umask: 0o077 }, stack: [], hist: [], vars: {}, funcs: Object.create(null), last: 0, more: null, pend: null, mode: 'exec', noHelpKey: true, console: false, broken: false };
  const sv = L.saved && L.saved[name]; if (sv) { S.cur = sv.cur; S.stack = sv.stack || []; S.console = !!sv.console; S.hist = sv.hist || []; }
  L.R[name] = L.R[name] || {out:[]};
  return S;
}
function exec(S, line) {
  const L = S.L; const outs = []; const io = { out: t => outs.push(t), err: t => outs.push(t), tty: true, inp: null };
  const fin = (extra = {}) => { let out = outs.join(''); if (out.endsWith('\n')) out = out.slice(0, -1); if (S.via && S.broken && !S.console) { S.console = true; L.st.lockouts = (L.st.lockouts || 0) + 1; out += (out ? '\n' : '') + `client_loop: send disconnect: Broken pipe\n\n── Console Hyper-V (VMConnect) de ${S.home} : ta session SSH depuis ${S.via} vient d'être coupée par le pare-feu. ──\n── Tu es maintenant sur la console locale de la VM : corrige les règles, puis reteste depuis ${S.via}. ──`; } return Object.assign({ out }, extra); };
  const H = L.H[S.cur.host];
  const handle = (r, ctx) => {
    if (r && typeof r === 'object' && r.ask) { S.pend = r; S.pctx = ctx; return fin(r.secret ? { ask: r.ask, secret: true } : { ask: r.ask }); }
    if (r && r.clear) return fin({ clear: true });
    if (typeof r === 'number') S.last = r;
    if (ctx) post(ctx);
    return fin();
  };
  const post = ctx => {
    if (ctx.pushShell) { const ps = ctx.pushShell; ctx.pushShell = null; S.stack.push(Object.assign({}, S.cur)); S.cur = { host: ps.host || S.cur.host, user: ps.user, cwd: ps.cwd, umask: 0o077, kind: ps.kind }; }
    if (ctx.exitReq != null) { const k = S.cur.kind; if (S.stack.length) { const leaving = S.cur.host; S.cur = S.stack.pop(); outs.push(k === 'ssh' ? `logout\nConnection to ${leaving} closed.\n` : 'logout\n'); } else outs.push(`logout\n(simulation) Ce terminal reste ouvert : c'est ta session sur ${S.cur.host}.\n`); }
  };
  if (S.pend) { const p = S.pend; S.pend = null; let r; try { r = p.cont(line, io); } catch (e) { console.error(e); outs.push('(simulation) erreur interne : ' + e.message + '\n'); r = 1; } return handle(r, S.pctx); }
  const text = S.more != null ? S.more + '\n' + line : line;
  if (!text.trim()) { S.more = null; return fin(); }
  const pr = parse(text);
  if (pr.incomplete) { S.more = text; return fin({ ask: '> ' }); }
  S.more = null; S.hist.push(text); L.st.lines = L.st.lines || []; L.st.lines.push({ h: S.cur.host, u: S.cur.user, l: text }); if (L.st.lines.length > 400) L.st.lines.splice(0, L.st.lines.length - 400);
  if (pr.err) { outs.push(`bash: ${pr.err}\n`); S.last = 2; return fin(); }
  if (S.cur.kind === 'ssh' && !sessionOk(L, S)) { /* rien */ }
  const ctx = { L, H, S, user: S.cur.user, cwd: S.cur.cwd, vars: S.vars, args: ['-bash'], funcs: S.funcs, last: S.last, umask: S.cur.umask, top: true, exp: S.exp || (S.exp = {}) };
  const it = pr.ast.items; ctx.interactive = it.length === 1 && it[0].k === 'pipe' && it[0].cmds.length === 1 && !it[0].neg;
  let code = 0, special = null;
  try { const node0 = it.length === 1 && it[0].k === 'pipe' && it[0].cmds.length === 1 && it[0].cmds[0].k === 'simple' ? it[0].cmds[0] : null;
    if (node0 && !node0.redir.length) { const argv = []; for (const w of node0.words) argv.push(...expandWord(ctx, w)); if (argv[0] === 'clear' && which(H, 'clear') !== undefined) special = { clear: true }; if (argv[0] === 'reset') special = { clear: true }; }
    if (special) return fin(special);
    code = runNode(pr.ast, ctx, io);
  } catch (e) { if (e instanceof ExitSig) { ctx.exitReq = e.code; } else if (e instanceof ShErr) { outs.push(e.msg + '\n'); code = e.code; } else if (e instanceof BreakSig) { code = 0; } else { console.error(e); outs.push('(simulation) erreur interne : ' + e.message + '\n'); code = 1; } }
  S.cur.cwd = ctx.cwd; S.cur.umask = ctx.umask; S.last = ctx.last = code;
  if (ctx.pending) { const p = ctx.pending; ctx.pending = null; return handle(p, ctx); }
  post(ctx);
  return fin();
}
const sessionOk = () => true;
function prompt(S) { const H = S.L.H[S.cur.host]; const u = S.cur.user; const home = (pw(H, u) || {}).home; let d = S.cur.cwd; if (home && home !== '/' && (d === home || d.startsWith(home + '/'))) d = '~' + d.slice(home.length); return `${u}@${S.cur.host}:${d}${u === 'root' ? '#' : '$'} `; }
const CMDLIST = () => [...new Set([...Object.keys(CMD), ...Object.keys(BUILTIN)])].filter(x => /^[a-z]/.test(x)).sort();
function complete(S, line) {
  if (S.pend) return null; const H = S.L.H[S.cur.host];
  const m = /(^|[\s|;&]|\$\()([^\s|;&]*)$/.exec(line); const last = m ? m[2] : ''; const before = line.slice(0, line.length - last.length);
  const first = !before.trim() || /[|;&]\s*$|\$\(\s*$|(^|\s)(sudo|which|man|type)\s+$/.test(before);
  let cands;
  if (first && !last.includes('/')) { const bins = new Set(CMDLIST()); for (const d of PATHDIRS) for (const k of kids(H, d)) bins.add(k); cands = [...bins].filter(c => c.startsWith(last)).sort(); }
  else { const exp = last.replace(/^~(?=\/|$)/, (pw(H, S.cur.user) || {}).home || '~'); const dirPart = exp.includes('/') ? exp.slice(0, exp.lastIndexOf('/') + 1) : ''; const base = exp.slice(dirPart.length); const d = norm(dirPart || '.', S.cur.cwd); const r = real(H, d); if (!r || !H.fs[r] || H.fs[r].t !== 'd') return null; cands = kids(H, r).filter(k => k.startsWith(base) && (base.startsWith('.') || !k.startsWith('.'))).map(k => { const n = node(H, (r === '/' ? '' : r) + '/' + k); return last.slice(0, last.length - base.length) + k + (n && n.t === 'd' ? '/' : ''); }); }
  if (!cands.length) return null;
  if (cands.length === 1) return before + cands[0] + (cands[0].endsWith('/') ? '' : ' ');
  let pfx = cands[0]; for (const c of cands) while (!c.startsWith(pfx)) pfx = pfx.slice(0, -1);
  if (pfx.length > last.length) return before + pfx;
  return null;
}

const timeOf=L=>Date.UTC(2026,11,8,8,L.now);
function diskFull(L,H){return Object.values(H.fs).reduce((a,n)=>a+fsz(n),0)>4194304}
function onWrite(c){c.L.rev++}
const ops={
 'collect web01 volatile':'volatile','collect web01 logs':'logs',
 'verify web01':'seal','deposit web01':'handoff','copy web01':'workcopy',
 'isolate poste01':'isolate','restrict web01 export':'segment',
 'suspend svc-export':'disable','revoke svc-export':'revoke',
 'probe export':'observe','probe ticket':'positive',
 'archive poste01':'archive','test loan':'clearance'
};
const descriptions={
 hosts:'Inventaire et état réseau',events:'Événements UTC de la machine',ps:'Processus du capteur',
 sockets:'Connexions vues par l’agent',status:'Synthèse des chemins actifs',
 log:'Main courante, triée par saisie',pieces:'Manifeste SHA-256 et détenteurs',
 timeline:'Chronologie par heure de survenue',tasks:'Actions ouvertes et échéances',
 deadlines:'Échéances et reçus de la cellule',chain:'Mouvements de la pièce indiquée',
 note:'Consigner un fait horodaté',finish:'Solder une action vérifiée',ioc:'Rattacher une adresse à un actif'
};
function usage(L){
 const commands=Object.entries(ops).filter(([k,id])=>IR.scenarios[L.n-1].steps.includes(id)||(L.n===8&&k==='isolate poste01'));
 return ['Station isolée • aucun accès réel • module Aurora ir',
 'ir hosts | ir status | ir log | ir timeline | ir deadlines | ir tasks',
 'ir events HÔTE | ir ps HÔTE | ir sockets HÔTE',
 'ir finish A1 "résultat de contrôle"',
 'ir pieces | ir chain P1 | ir note SUJET "observation détaillée"',
 'ir ioc HÔTE ADRESSE SOURCE','Les copies validées se trouvent dans /copies.',
 ...commands.map(([k,v])=>'ir '+pad(k,26)+IR.rules[v].title),
 'Arbitrage : ir decide ID "mesure" "périmètre" "contrôle" ["motif"]',
 'Identifiants du mandat : '+IR.scenarios[L.n-1].steps.join(', '),
 'Décisions et notifications également dans la console Cellule de crise (IRIS).',
 'Outils locaux :', ...CMDLIST().reduce((rows, c) => { const last = rows.at(-1); if (last && (last + ', ' + c).length <= 72) rows[rows.length - 1] = last + ', ' + c; else rows.push(c); return rows; }, []).map(r => '  ' + r)].join('\n')+'\n'
}
B.help=c=>{c.out(usage(c.L));return 0};
C.man=(c,a)=>{if(!a.length||a[0]==='ir')return B.help(c);c.err('No manual entry for '+a[0]+'\n');return 1};
C.hostname=c=>{c.out(c.H.name+'\n');return 0};
C.whoami=c=>{c.out(c.user+'\n');return 0};
C.date=c=>{c.out(IR.fmt(c.L.now)+'\n');return 0};
C.sha256sum=(c,a)=>{
 let code=0;
 for(const f of a.length?a:['-']){
  const file=readIn(c,f,'sha256sum');
  if(file.err){c.err('sha256sum: '+f+': '+file.err+'\n');code=1}
  else c.out(IR.sha256(file.c)+'  '+f+'\n');
 }
 return code
};
C.ir=(c,args)=>{
 const L=c.L,[action,host,arg,...rest]=args;
 const output=x=>c.out(String(x)+'\n');
 const rows=a=>a.forEach(x=>output(x.join('\t')));
 try{
 if(!action||action==='help'||action==='--help')return B.help(c);
 const key=args.join(' ');
 if(Object.hasOwn(ops,key)){
  const id=L.n===8&&action==='isolate'?'barrier':ops[key];
  output('OK · '+IR.execute(L,id));sync(L);return 0
 }
 switch(action){
 case 'decide':{
  if(args.length<5||args.length>6)throw Error('Usage : ir decide ID "mesure" "périmètre" "contrôle" ["motif"]');
  output('OK · '+IR.decide(L,host,arg,rest[0],rest[1],rest[2]||''));sync(L);break
 }
 case 'events':rows(IR.inspect(L,host,'events').map(([t,...v])=>[IR.fmt(t),...v]));break;
 case 'ps':rows([['PID','USER','COMMAND'],...IR.inspect(L,host,'processes')]);break;
 case 'sockets':rows([['PROTO','ENDPOINT','STATE','NAME'],...IR.inspect(L,host,'sockets')]);break;
 case 'hosts':rows(Object.values(L.assets).map(h=>[h.host,h.ip,h.role,h.network]));break;
 case 'pieces':rows(L.pieces.map(p=>[p.id,p.host,p.kind,p.holder,p.hash]));break;
 case 'chain':{
  const p=L.pieces.find(v=>v.id===host);if(!p)throw Error('Pièce introuvable.');
  rows(p.chain.map(x=>[IR.fmt(x.at),x.from,x.to,x.purpose,x.hash]));break
 }
 case 'status':rows(Object.entries(IR.status(L)));break;
 case 'log':case 'timeline':rows([...L.ev].sort((a,b)=>action==='log'?0:a.at-b.at).map(e=>[e.id,IR.fmt(e.at),e.author,e.type,e.subject,e.detail]));break;
 case 'finish':IR.finish(L,host,[arg,...rest].join(' '));output('OK · Action soldée');break;
 case 'tasks':rows(L.tasks.filter(t=>t.closed==null).map(t=>[t.id,t.owner,IR.fmt(t.due),t.text]));break;
 case 'deadlines':rows(IR.deadlines(L).map(d=>[d.label,d.to,d.due==null?'—':IR.fmt(d.due),d.state]));break;
 case 'note':output(IR.note(L,'Fait',host,[arg,...rest].join(' '),'Quentin').id);break;
 case 'ioc':output(IR.registerIOC(L,'Adresse',arg,host,rest.join(' ')).id);break;
 default:throw Error('Syntaxe inconnue. Utilise ir help.')
 }
 return 0
 }catch(e){c.err('ir: '+e.message+'\n');return 1}
};
function put(L,path,content,mode,uid=0){
 L.H['adm-ql01'].fs[path]={t:content==null?'d':'f',c:content,m:mode,u:uid,g:uid,mt:timeOf(L)};
}
function sync(L){
 for(const p of L.pieces)if(p.copy)put(L,'/copies/'+p.id+'.json',p.copy.raw,0o444);
 for(const h of Object.values(L.assets))put(L,'/capteurs/'+h.host+'.log',IR.telemetry(L,h.host).events.map(([at,...v])=>[IR.fmt(at),...v].join(' ')).join('\n')+'\n',0o444);
}
function addTerminalHosts(L, spec) {
 for (const name of Object.keys(spec.routers || {}))
  L.H[name] ||= {name, fs: {}, os: windowsHosts.has(name) ? 'windows' : 'debian'};
}
function createLab(spec){
 const L=IR.create(spec.n);
 L.ui.route=spec.start?.cell||'accueil';
 L.H={'adm-ql01':{name:'adm-ql01',fs:{},os:'debian'}};
 addTerminalHosts(L, spec);
 L.st={cmds:{}};
 for(const dir of ['/','/home','/etc','/usr','/usr/bin','/capteurs','/copies','/dev'])put(L,dir,null,0o755);
 put(L,'/home/quentin',null,0o700,1000);
 put(L,'/etc/passwd','root:x:0:0:root:/root:/bin/bash\nquentin:x:1000:1000:Quentin:/home/quentin:/bin/bash\n',0o444);
 put(L,'/etc/group','root:x:0:\nquentin:x:1000:\n',0o444);
 for(const name of Object.keys(C)){
  const path='/usr/bin/'+name;put(L,path,'',0o755);L.H['adm-ql01'].fs[path].bin=true
 }
 sync(L);return L
}
function suggest(S,line){
 if(!line.startsWith('ir '))return complete(S,line);
 const steps=IR.scenarios[S.L.n-1].steps;
 const permitted=Object.keys(ops).filter(key=>steps.includes(ops[key])||(S.L.n===8&&key==='isolate poste01'));
 const cmds=['decide',...steps.map(id=>'decide '+id),...permitted,...Object.keys(descriptions),...['events','ps','sockets','ioc'].flatMap(a=>Object.keys(S.L.assets).map(h=>a+' '+h)),...S.L.pieces.map(p=>'chain '+p.id)];
 const hits=cmds.map(k=>'ir '+k).filter(s=>s.startsWith(line));
 if(!hits.length)return null;
 let first=hits[0];while(!hits.every(x=>x.startsWith(first)))first=first.slice(0,-1);
 return first.length>line.length?first+(hits.length===1?' ':''):hits.length===1&&first===line?first+' ':null
}
const windowsHosts = new Set(['poste01', 'adm-id01']);
const commandError = message => { throw Error(message); };
const ensure = (condition, message) => { if (!condition) commandError(message); };
const words = line => (line.match(/"[^"]*"|'[^']*'|[^\s"']+/g) || []).map(w => w.replace(/^(['"])(.*)\1$/, '$2'));
const winPath = path => path?.replace(/\\/g, '/').replace(/^C:\/IR\//i, '/ir/').replace(/^E:\\?\/Evidence\//i, '/evidence/').toLowerCase();
const at = t => new Date(Date.UTC(2026, 11, 8, 8, t));
const stamp = t => at(t).toISOString();
const two = n => String(n).padStart(2, '0');
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const clock = d => two(d.getUTCHours()) + ':' + two(d.getUTCMinutes()) + ':' + two(d.getUTCSeconds());
// date -u, last -F : « Tue Dec  8 08:10:00 UTC 2026 »
const unixDate = (t, zone = ' UTC') => { const d = at(t); return DAYS[d.getUTCDay()] + ' ' + MONTHS[d.getUTCMonth()] + ' ' + String(d.getUTCDate()).padStart(2) + ' ' + clock(d) + zone + ' ' + d.getUTCFullYear(); };
// journalctl --utc (format short) : « Dec 08 08:07:00 »
const journalTime = t => { const d = at(t); return MONTHS[d.getUTCMonth()] + ' ' + two(d.getUTCDate()) + ' ' + clock(d); };
// curl : en-tête HTTP date au format IMF-fixdate
const httpDate = t => { const d = at(t); return DAYS[d.getUTCDay()] + ', ' + two(d.getUTCDate()) + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + ' ' + clock(d) + ' GMT'; };
// PowerShell en-US sur un poste réglé sur Europe/Paris (UTC+1 en décembre) : heure locale, pas UTC
const winTime = t => { const d = new Date(at(t).getTime() + 3600000); const h = d.getUTCHours(); return (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + '/' + d.getUTCFullYear() + ' ' + ((h + 11) % 12 + 1) + ':' + two(d.getUTCMinutes()) + ':' + two(d.getUTCSeconds()) + ' ' + (h < 12 ? 'AM' : 'PM'); };
// Format-Table : colonnes séparées d'une espace, nombres alignés à droite, ligne vide avant et après.
function psTable(cols, rows) {
 const width = cols.map((c, i) => c.w || Math.max(c.h.length, ...rows.map(r => String(r[i]).length)));
 const cell = (v, i) => { const s = String(v); if (cols[i].r) return s.padStart(width[i]); return i === cols.length - 1 ? s : s.padEnd(width[i]); };
 const line = r => r.map(cell).join(' ').trimEnd();
 return '\n' + [line(cols.map(c => c.h)), line(cols.map(c => c.h.replace(/\S/g, '-'))), ...rows.map(line)].join('\n') + '\n';
}
// Tabulations des messages d'événements : arrêts toutes les 8 colonnes, comme dans la console.
const expandTabs = (text, offset = 0) => { let out = ''; for (const ch of text) out += ch === '\t' ? ' '.repeat(8 - (offset + out.length) % 8) : ch; return out; };
// Format-List : noms alignés, valeurs multilignes indentées sous la première.
function psList(objects) {
 return '\n' + objects.map(o => {
  const w = Math.max(...Object.keys(o).map(k => k.length));
  return Object.entries(o).map(([k, v]) => k.padEnd(w) + ' : ' + String(v ?? '').split('\n').join('\n' + ' '.repeat(w + 3))).join('\n');
 }).join('\n\n') + '\n';
}
const security = 'Microsoft-Windows-Security-Auditing';
const winEvents = [
 {t: 4, log: 'Security', id: 4625, provider: security, msg: 'An account failed to log on.\n\nSubject:\n\tSecurity ID:\t\tS-1-0-0\n\tAccount Name:\t\t-\n\tAccount Domain:\t\t-\n\tLogon ID:\t\t0x0\n\nLogon Type:\t\t\t3\n\nAccount For Which Logon Failed:\n\tSecurity ID:\t\tS-1-0-0\n\tAccount Name:\t\tsvc-export\n\tAccount Domain:\t\tAURORA\n\nFailure Information:\n\tFailure Reason:\t\tUnknown user name or bad password.\n\tStatus:\t\t\t0xC000006D\n\tSub Status:\t\t0xC000006A\n\nNetwork Information:\n\tWorkstation Name:\tPOSTE01\n\tSource Network Address:\t-\n\tSource Port:\t\t-'},
 {t: 6, log: 'Security', id: 4624, provider: security, msg: 'An account was successfully logged on.\n\nSubject:\n\tSecurity ID:\t\tS-1-5-18\n\tAccount Name:\t\tPOSTE01$\n\tAccount Domain:\t\tAURORA\n\nLogon Information:\n\tLogon Type:\t\t2\n\tElevated Token:\t\tNo\n\nNew Logon:\n\tSecurity ID:\t\tS-1-5-21-3623811015-3361044348-30300820-1123\n\tAccount Name:\t\tthomas\n\tAccount Domain:\t\tAURORA\n\tLogon ID:\t\t0x4A1F2C\n\nNetwork Information:\n\tWorkstation Name:\tPOSTE01\n\tSource Network Address:\t127.0.0.1'},
 {t: 7, log: 'Security', id: 4688, provider: security, msg: 'A new process has been created.\n\nCreator Subject:\n\tSecurity ID:\t\tS-1-5-21-3623811015-3361044348-30300820-1123\n\tAccount Name:\t\tthomas\n\tAccount Domain:\t\tAURORA\n\tLogon ID:\t\t0x4A1F2C\n\nProcess Information:\n\tNew Process ID:\t\t0x3ac\n\tNew Process Name:\tC:\\Aurora\\vente.exe\n\tToken Elevation Type:\t%%1938\n\tCreator Process ID:\t0x1a2c\n\tCreator Process Name:\tC:\\Windows\\explorer.exe\n\tProcess Command Line:\t"C:\\Aurora\\vente.exe" /lot T42'},
 {t: 7, log: 'System', id: 7045, provider: 'Service Control Manager', msg: 'A service was installed in the system.\n\nService Name:  PassAgent\nService File Name:  "C:\\Program Files\\PassAgent\\passagent.exe"\nService Type:  user mode service\nService Start Type:  auto start\nService Account:  LocalSystem'},
];
// Noms réels côté système : le capteur de la simulation (agent-ir) est le capteur Defender for Endpoint.
const winProcs = [[0, 'System Idle Process', 0, 8192, 8192], [4, 'System', 2841, 151552, 3956736], [404, 'smss.exe', 53, 1286144, 2203318206464],
 [620, 'csrss.exe', 612, 5918720, 2203401252864], [712, 'wininit.exe', 158, 7368704, 2203365515264], [784, 'services.exe', 643, 11223040, 2203363397632],
 [812, 'lsass.exe', 1574, 24051712, 2203401424896], [940, 'vente.exe', 391, 64385024, 2204016795648], [3284, 'MsSense.exe', 1183, 88539136, 2204193222656],
 [6700, 'explorer.exe', 2380, 142114816, 2204618260480]];
const winPid = {940: 940, 217: 3284};
const linuxCmd = {
 1: ['root', '0.0', '0.3', 24520, 13860, '?', 'Ss', 'Dec07', '0:04', '/sbin/init'],
 32: ['root', '0.0', '0.4', 50232, 17004, '?', 'Ss', 'Dec07', '0:01', '/usr/lib/systemd/systemd-journald'],
 217: ['root', '0.4', '2.1', 1934556, 86412, '?', 'Ssl', 'Dec07', '3:12', '/opt/microsoft/mdatp/sbin/wdavdaemon'],
 401: ['root', '0.0', '0.1', 11204, 4120, '?', 'Ss', 'Dec07', '0:00', 'nginx: master process /usr/sbin/nginx -g daemon on; master_process on;'],
 414: ['www-data', '0.1', '0.2', 12620, 8740, '?', 'S', 'Dec07', '0:21', ' \\_ nginx: worker process'],
 512: ['svc-exp+', '1.2', '1.4', 712340, 58200, '?', 'Ssl', '08:07', '0:02', '/opt/billetterie/bin/billet-export --queue T42'],
 310: ['centreon', '0.3', '0.9', 482116, 36120, '?', 'Ssl', 'Dec07', '1:47', '/usr/sbin/centengine /etc/centreon-engine/centengine.cfg'],
};
const sockOwner = {'agent-ir': ['wdavdaemon', 217, 31], export: ['billet-export', 512, 11], frontal: ['nginx', 401, 6]};
const unitIdent = {recette: 'billetterie[2214]', application: 'billetterie[1302]', audit: 'billetterie[1302]', proxy: 'nginx[401]', ordonnanceur: 'systemd[1]', centreon: 'centengine[310]'};
const IRIS = 'https://iris.aurora.local';
function nativeTerminal(S, line) {
 const L = S.L, host = S.home, windows = windowsHosts.has(host);
 const state = (L.terminal ||= {});
 const files = ((state.files ||= {})[host] ||= {});
 const hashes = ((state.hashes ||= {})[host] ||= {});
 const rules = ((state.rules ||= {})[host] ||= {});
 const pipe = line.split('|').map(s => s.trim());
 const args = words(pipe[0]), raw = args.shift() || '', cmd = raw.toLowerCase();
 const after = pipe.slice(1).map(p => words(p));
 const telemetry = () => IR.telemetry(L, host);
 const cmdlet = {
  'get-process': 'Get-Process', 'get-ciminstance': 'Get-CimInstance', 'get-nettcpconnection': 'Get-NetTCPConnection', 'get-winevent': 'Get-WinEvent',
  'get-scheduledtask': 'Get-ScheduledTask', 'get-localuser': 'Get-LocalUser', 'get-filehash': 'Get-FileHash', 'copy-item': 'Copy-Item',
  'new-netfirewallrule': 'New-NetFirewallRule', 'get-netfirewallrule': 'Get-NetFirewallRule', 'get-aduser': 'Get-ADUser', 'disable-adaccount': 'Disable-ADAccount',
  'set-adaccountpassword': 'Set-ADAccountPassword', 'revoke-mgusersigninsession': 'Revoke-MgUserSignInSession', 'connect-mggraph': 'Connect-MgGraph',
 }[cmd] || raw;
 const collectAllowed = () => ensure(
  (L.n === 4 && host === 'web01' && L.records.warrant) ||
  (L.n === 8 && host === 'poste01' && L.records.barrier),
  windows ? cmdlet + ': Access to the path is denied. (Collecte hors mandat : le mandat de collecte n’est pas encore enregistré.)' : cmd + ': Permission denied (collecte hors mandat : le mandat n’est pas encore enregistré)');
 const requireHost = expected => ensure(host === expected, windows ? cmdlet + ': Access is denied.' : 'bash: ' + cmd + ': command not found');
 const path = name => windows ? winPath(name) : name;
 const read = name => {
  const key = path(name);
  ensure(Object.hasOwn(files, key), windows ? cmdlet + ": Cannot find path '" + name + "' because it does not exist." : cmd + ': ' + name + ': No such file or directory');
  return files[key];
 };
 const write = (name, raw, kinds = []) => {
  const key = path(name);
  ensure(/^\/(?:ir|evidence)\/[\w.-]+$/.test(key), windows ? "Could not find a part of the path '" + name + "'." : 'bash: ' + name + ': No such file or directory');
  ensure(!L.pieces.some(piece => piece.host === host && piece.artifact === key && piece.locked), windows ? "Access to the path '" + name + "' is denied." : 'bash: ' + name + ': Permission denied');
  state.sequence = (state.sequence || 0) + 1;
  files[key] = {raw, kinds, first: state.sequence, last: state.sequence};
  delete hashes[key];
 };
 const digest = name => {
  const hash = IR.sha256(read(name).raw);
  hashes[path(name)] = hash;
  return hash;
 };
 const copy = (src, dest) => {
  const file = read(src);
  write(dest, file.raw, file.kinds);
  Object.assign(files[path(dest)], {source: path(src), before: hashes[path(src)], first: file.first, last: file.last});
  return '';
 };
 // Pièce prête à verser : présente sur le support, complète, empreinte identique avant et après copie.
 const proof = kind => {
  const filePath = '/evidence/' + kind + '.tar';
  const file = files[filePath];
  const required = kind === 'volatile' ? ['processes', 'sockets'] : windows ? ['Security', 'System'] : ['journal'];
  ensure(file?.source && required.every(k => file.kinds.includes(k)), 'Pièce incomplète sur le support de preuve : ' + kind);
  const hash = IR.sha256(file.raw);
  ensure(file.before === hash && hashes[filePath] === hash, 'Empreintes avant/après copie requises : ' + kind);
  return { raw: file.raw, source: file.source, path: filePath, first: file.first, last: file.last };
 };
 const proofs = () => {
  const artifacts = { volatile: proof('volatile'), logs: proof('logs') };
  ensure(artifacts.volatile.last < artifacts.logs.first, 'Le relevé volatil doit précéder l’export des journaux.');
  return artifacts;
 };
 // Versement des deux pièces dans le dossier : acquisition, scellé, garde et copie de travail.
 const ingest = () => {
  const artifacts = proofs();
  if (L.n === 8) IR.execute(L, 'archive', '', artifacts);
  else {
   for (const kind of ['volatile', 'logs'])
    if (!L.records[kind]) IR.execute(L, kind, '', artifacts);
   for (const id of ['seal', 'handoff', 'workcopy']) if (!L.records[id]) IR.execute(L, id);
  }
 };
 const decide = id => { IR.execute(L, id); return ''; };
 const parameter = flag => {
  const i = args.findIndex(a => a.toLowerCase() === flag.toLowerCase());
  return i < 0 ? undefined : args[i + 1];
 };
 const syntax = (condition, detail) => ensure(condition, windows
  ? cmdlet + ': ' + (detail || 'Cannot process argument because the value of an argument is not valid. Change the value and run the operation again.')
  : cmd + ': ' + (detail || 'invalid argument') + "\nTry '" + cmd + " --help' for more information.");
 const archive = () => {
  const [flags, target, ...members] = args;
  if (flags === '-tf') return JSON.parse(read(target).raw).map(member => member.name.replace(/^[A-Z]:[\\/]/i, '').replace(/^\//, '').replace(/\\/g, '/')).join('\n');
  syntax(flags === '-cf' && members.length > 0, 'You must specify one of the following options: -c, -t, -x');
  const entries = members.map(name => ({ name, ...read(name) }));
  // Archive virtuelle : conserve les octets simulés de chaque membre et leur ordre d’acquisition.
  write(target, JSON.stringify(entries.map(({name, raw}) => ({name, raw}))), entries.flatMap(member => member.kinds));
  files[path(target)].first = Math.min(...entries.map(member => member.first));
  files[path(target)].last = Math.max(...entries.map(member => member.last));
  return windows ? 'tar.exe: Removing leading drive letter from member names' : "tar: Removing leading `/' from member names";
 };
 // Plateforme DFIR-IRIS : versement d'une pièce dans le datastore du dossier 17, marquée comme élément de preuve.
 const irisUpload = () => {
  const forms = Object.fromEntries(args.map((a, i) => args[i - 1] === '-F' ? a.split(/=(.*)/s) : null).filter(Boolean));
  const url = args.find(a => a.startsWith('https://'));
  const header = args[args.indexOf('-H') + 1];
  syntax(url && /^https:\/\/iris\.aurora\.local\/datastore\/file\/add\/\d+\?cid=17$/.test(url), 'curl: (22) The requested URL returned error: 404');
  ensure(args.includes('-H') && /^@/.test(header), '{"status": "error", "message": "Authentication required", "data": null}');
  ensure(forms.file_content?.startsWith('@'), '{"status": "error", "message": "Data error", "data": {"file_content": ["Missing data for required field."]}}');
  ensure(forms.file_is_evidence === 'y', '{"status": "error", "message": "Le fichier serait versé au datastore sans être déclaré comme élément de preuve : ajoute -F file_is_evidence=y", "data": null}');
  collectAllowed();
  const src = forms.file_content.slice(1);
  const kind = (/(volatile|logs)\.tar$/i.exec(src) || [])[1]?.toLowerCase();
  ensure(kind && path(src) === '/evidence/' + kind + '.tar', '{"status": "error", "message": "Seules les pièces du support de preuve (volatile.tar, logs.tar) sont versées au dossier", "data": null}');
  const piece = proof(kind);
  const uploads = (state.iris ||= {})[host] ||= {};
  uploads[kind] = IR.sha256(piece.raw);
  if (uploads.volatile && uploads.logs && !(L.n === 8 ? L.records.archive : L.records.workcopy)) ingest();
  const id = 30 + Object.keys(uploads).length;
  return '{"status": "success", "message": "File saved in datastore", "data": {"file_id": ' + id + ', "file_original_name": "' + kind + '.tar", "file_size": ' + piece.raw.length + ', "file_sha256": "' + uploads[kind] + '", "file_is_evidence": true, "file_case_id": 17}}';
 };
 if (cmd === 'ir' && args[0] === 'ingest') {
  syntax(args.length === 1);
  collectAllowed();
  ingest();
  return 'OK · Contrôles avant et après copie consignés. Reçu du coffre RSSI inscrit.';
 }
 if ((cmd === 'curl' || cmd === 'curl.exe') && args.some(a => a.startsWith(IRIS + '/'))) return irisUpload();
 if (cmd === 'tar' || cmd === 'tar.exe') return archive();
 if (windows) {
  const name = parameter('-Name');
  // Redirections de Format-* et Export-Csv dans le pipeline.
  const tail = after[0] || [];
  const verb = tail[0]?.toLowerCase();
  const observe = (cols, rows, kind, list) => {
   if (!verb) return list ? psList(list) : psTable(cols, rows);
   if (verb === 'format-list' || verb === 'fl') return psList(list || rows.map(r => Object.fromEntries(cols.map((c, i) => [c.h, r[i]]))));
   if (verb === 'format-table' || verb === 'ft') return psTable(cols, rows);
   syntax(verb === 'export-csv' && tail.length === 3 && tail[2].toLowerCase() === '-notypeinformation', null);
   collectAllowed();
   const csv = row => row.map(value => '"' + String(value).replaceAll('"', '""') + '"').join(',');
   write(tail[1], [csv(cols.map(c => c.h)), ...rows.map(csv)].join('\r\n') + '\r\n', [kind]);
   return '';
  };
  const live = () => {
   const pids = new Set(telemetry().processes.map(([pid]) => winPid[pid]).filter(Boolean));
   return winProcs.filter(([pid]) => pid < 900 || pid === 6700 || pids.has(pid));
  };
  switch (cmd) {
  case 'get-process': {
   syntax(!args.length || (name && args.length === 2), "A parameter cannot be found that matches parameter name '" + (args[0] || '') + "'.");
   const rows = live().filter(([pid, image]) => pid > 0 && (!name || image.replace(/\.exe$/, '').toLowerCase() === name.toLowerCase()));
   ensure(rows.length, 'Get-Process: Cannot find a process with the name "' + name + '". Verify the process name and call the cmdlet again.');
   const w = [7, 9, 11, 11, 8, 4];
   return '\n NPM(K)    PM(M)      WS(M)     CPU(s)      Id  SI ProcessName\n ------    -----      -----     ------      --  -- -----------\n' +
    rows.map(([pid, image, handles, ws]) => [Math.round(handles / 20), (ws / 1572864).toFixed(2), (ws / 1048576).toFixed(2), (pid % 97 / 10).toFixed(2), pid, ['vente.exe', 'explorer.exe'].includes(image) ? 1 : 0]
     .map((v, i) => String(v).padStart(w[i])).join('') + ' ' + image.replace(/\.exe$/, '')).join('\n') + '\n';
  }
  case 'get-ciminstance':
   syntax(/^(-classname\s+)?win32_process$/i.test(args.join(' ')), "Cannot find class 'Win32_Process'. Use -ClassName Win32_Process.");
   return observe([{h: 'ProcessId', r: true}, {h: 'Name'}, {h: 'HandleCount', r: true}, {h: 'WorkingSetSize', r: true}, {h: 'VirtualSize', r: true}], live(), 'processes');
  case 'get-nettcpconnection': {
   const rows = telemetry().sockets.map(([, endpoint, status, process], i) => ['10.20.4.17', 50312 + i * 435, ...endpoint.split(':'), status === 'ESTAB' ? 'Established' : 'Listen', 'Internet', process === 'vente' ? 940 : 3284]);
   const selected = rows.filter(row => (!parameter('-State') || row[4].toLowerCase() === parameter('-State').toLowerCase()) &&
    (!parameter('-RemoteAddress') || row[2] === parameter('-RemoteAddress')));
   ensure(selected.length, "Get-NetTCPConnection: No MSFT_NetTCPConnection objects found with property 'State' equal to '" + parameter('-State') + "'. Verify the value of the property and retry.");
   return observe([{h: 'LocalAddress', w: 35}, {h: 'LocalPort', w: 9, r: true}, {h: 'RemoteAddress', w: 35}, {h: 'RemotePort', w: 10, r: true}, {h: 'State', w: 11}, {h: 'AppliedSetting', w: 14}, {h: 'OwningProcess', r: true}], selected, 'sockets');
  }
  case 'get-winevent': {
   const filter = /^Get-WinEvent\s+-FilterHashtable\s+@\{\s*LogName\s*=\s*['"]?(Security|System)['"]?\s*;\s*Id\s*=\s*(\d+(?:\s*,\s*\d+)*)\s*\}$/i.exec(pipe[0]);
   syntax(filter, "Cannot bind parameter 'FilterHashtable'. Use @{LogName='Security'; Id=4624}.");
   const ids = filter[2].split(',').map(Number);
   const events = winEvents.filter(e => e.log.toLowerCase() === filter[1].toLowerCase() && ids.includes(e.id)).sort((a, b) => b.t - a.t);
   ensure(events.length, 'Get-WinEvent: No events were found that match the specified selection criteria.');
   IR.inspect(L, host, 'events');
   if (verb === 'format-list' || verb === 'fl')
    return psList(events.map(e => ({TimeCreated: winTime(e.t), ProviderName: e.provider, Id: e.id, Message: e.msg.split('\n').map(l => expandTabs(l, 15)).join('\n')})));
   return '\n   ProviderName: ' + events[0].provider + '\n' + psTable([{h: 'TimeCreated', w: 26}, {h: 'Id', w: 6, r: true}, {h: 'LevelDisplayName', w: 16}, {h: 'Message'}],
    events.map(e => [winTime(e.t), e.id, 'Information', e.msg.split('\n')[0]]));
  }
  case 'wevtutil': {
   const [op, log, dest] = args;
   ensure(op === 'epl', 'The parameter is incorrect.');
   ensure(['Security', 'System'].includes(log) && dest && args.length === 3, 'Failed to read configuration for log ' + (log || '') + '. The specified channel could not be found.');
   collectAllowed();
   ensure(!files[path(dest)], 'Failed to export log ' + log + '. The file exists.');
   write(dest, JSON.stringify({format: 'EVTX (simulation)', channel: log, events: winEvents.filter(e => e.log === log).map(e => [e.t, e.id, e.msg])}), [log]);
   return '';
  }
  case 'get-scheduledtask':
   return psTable([{h: 'TaskPath', w: 46}, {h: 'TaskName', w: 33}, {h: 'State'}],
    [['\\Aurora\\', 'VenteSync', 'Ready'], ['\\Microsoft\\Windows\\Defrag\\', 'ScheduledDefrag', 'Ready'], ['\\Microsoft\\Windows\\Windows Defender\\', 'Windows Defender Scheduled Scan', 'Ready'], ['\\Microsoft\\Windows\\WindowsUpdate\\', 'Scheduled Start', 'Ready']]);
  case 'get-localuser':
   return psTable([{h: 'Name'}, {h: 'Enabled'}, {h: 'Description'}],
    [['Administrator', 'False', 'Built-in account for administering the computer/domain'], ['DefaultAccount', 'False', 'A user account managed by the system.'], ['Guest', 'False', 'Built-in account for guest access to the computer/domain'], ['thomas', 'True', 'Compte du guichet'], ['WDAGUtilityAccount', 'False', 'A user account managed and used by the system for Windows Defender Application Guard scen…']]);
  case 'get-filehash': {
   const target = parameter('-Path') || parameter('-LiteralPath') || args[0];
   syntax(target && (!parameter('-Algorithm') || parameter('-Algorithm').toLowerCase() === 'sha256'), "Cannot validate argument on parameter 'Algorithm'. Use SHA256.");
   return psTable([{h: 'Algorithm', w: 15}, {h: 'Hash', w: 70}, {h: 'Path'}], [['SHA256', digest(target).toUpperCase(), target]]);
  }
  case 'copy-item':
   return copy(parameter('-Path') || args[0], parameter('-Destination') || args[1]);
  case 'netsh':
  case 'new-netfirewallrule':
  case 'get-netfirewallrule': {
   requireHost('poste01');
   const listRule = (name, rule) => ({Name: '{' + rule.guid + '}', DisplayName: name, Description: '', DisplayGroup: '', Group: '', Enabled: 'True', Profile: 'Any', Platform: '{}', Direction: rule.direction === 'inbound' ? 'Inbound' : 'Outbound', Action: 'Block', EdgeTraversalPolicy: 'Block', LooseSourceMapping: 'False', LocalOnlyMapping: 'False', Owner: '', PrimaryStatus: 'OK', Status: 'The rule was parsed successfully from the store. (65536)', EnforcementStatus: 'NotApplicable', PolicyStoreSource: 'PersistentStore', PolicyStoreSourceType: 'Local', RemoteDynamicKeywordAddresses: '{}', PolicyAppId: ''});
   const add = (name, direction, remote) => {
    syntax(name && ['inbound', 'outbound'].includes(direction), "Cannot validate argument on parameter 'Direction'. The argument does not belong to the set \"Inbound,Outbound\".");
    ensure(remote === '10.20.30.0/24', windows && cmd === 'netsh' ? 'Une règle sur ' + remote + ' ne couvre pas le sous-réseau applicatif 10.20.30.0/24.' : cmdlet + ': La règle doit viser le sous-réseau applicatif 10.20.30.0/24 (RemoteAddress).');
    if (Object.entries(rules).some(([key, rule]) => key !== name && rule.direction !== direction)) {
     const id = L.n === 8 ? 'barrier' : 'isolate';
     if (!L.records[id]) decide(id);
    }
    rules[name] = {direction, guid: IR.sha256(name + direction).slice(0, 8) + '-' + IR.sha256(name).slice(0, 4) + '-4' + IR.sha256(direction).slice(0, 3) + '-a' + IR.sha256(name).slice(4, 7) + '-' + IR.sha256(direction + name).slice(0, 12)};
    return rules[name];
   };
   if (cmd === 'netsh') {
    // netsh advfirewall firewall add rule name=… dir=out action=block remoteip=…
    const kv = Object.fromEntries(args.slice(3).map(a => a.split(/=(.*)/s)).filter(x => x.length > 1).map(([k, v]) => [k.toLowerCase(), v]));
    ensure(args[0]?.toLowerCase() === 'advfirewall' && args[1]?.toLowerCase() === 'firewall', 'The following command was not found: ' + args.join(' ') + '.');
    const verbN = args[2]?.toLowerCase();
    if (verbN === 'show') {
     const shown = Object.entries(rules).filter(([n]) => !kv.name || kv.name === 'all' || n === kv.name);
     ensure(shown.length, 'No rules match the specified criteria.');
     return '\n' + shown.map(([n, r]) => 'Rule Name:                            ' + n + '\n' + '-'.repeat(70) + '\nEnabled:                              Yes\nDirection:                            ' + (r.direction === 'inbound' ? 'In' : 'Out') + '\nProfiles:                             Domain,Private,Public\nGrouping:                             \nLocalIP:                              Any\nRemoteIP:                             10.20.30.0/24\nProtocol:                             Any\nEdge traversal:                       No\nAction:                               Block\n').join('\n') + 'Ok.\n';
    }
    ensure(verbN === 'add' && args[3]?.toLowerCase() === 'rule', 'The following command was not found: ' + args.join(' ') + '.');
    ensure(kv.name && kv.dir && kv.action?.toLowerCase() === 'block', 'A specified value is not valid.\n\nUsage: add rule name=<string> dir=in|out action=allow|block|bypass [remoteip=…]');
    add(kv.name, {in: 'inbound', out: 'outbound'}[kv.dir.toLowerCase()], kv.remoteip);
    return 'Ok.\n';
   }
   if (cmd === 'new-netfirewallrule') {
    syntax(parameter('-Action')?.toLowerCase() === 'block', "Cannot validate argument on parameter 'Action'. Use Block.");
    const name = parameter('-DisplayName');
    return psList([listRule(name, add(name, parameter('-Direction')?.toLowerCase(), parameter('-RemoteAddress')))]);
   }
   const selected = parameter('-DisplayName')?.split(',') || Object.keys(rules);
   const found = Object.entries(rules).filter(([n]) => selected.includes(n));
   ensure(found.length, "Get-NetFirewallRule: No MSFT_NetFirewallRule objects found with property 'DisplayName' equal to '" + selected.join(',') + "'. Verify the value of the property and retry.");
   return psList(found.map(([n, r]) => listRule(n, r)));
  }
  case 'get-aduser':
  case 'disable-adaccount':
  case 'set-adaccountpassword': {
   requireHost('adm-id01');
   const identity = parameter('-Identity');
   ensure(identity === 'svc-export', cmdlet + ": Cannot find an object with identity: '" + identity + "' under: 'DC=aurora,DC=local'.");
   if (cmd === 'disable-adaccount') return decide('disable');
   if (cmd === 'set-adaccountpassword') {
    if (/-Reset\s+-NewPassword\s+\(Get-Secret\s+-Name\s+IR-SvcExportNext\)$/i.test(line))
     return decide('rotate');
    syntax(/-Reset\s+-NewPassword\s+\(Read-Host\s+-AsSecureString\)$/i.test(line), "Cannot bind parameter 'NewPassword'. Use (Get-Secret -Name IR-SvcExportNext) or (Read-Host -AsSecureString).");
    S.nativeSecret = true;
    return {ask: 'Nouveau mot de passe de recette : ', secret: true};
   }
   return psList([{DistinguishedName: 'CN=svc-export,OU=Comptes de service,DC=aurora,DC=local', Enabled: L.account.enabled ? 'True' : 'False', GivenName: '', Name: 'svc-export', ObjectClass: 'user', ObjectGUID: '6f0c1a52-8d3e-4b71-9a0e-2c51f7d4b913', PasswordLastSet: L.account.version === 2 ? winTime(L.now) : '3/14/2026 11:12:41 AM', SamAccountName: 'svc-export', SID: 'S-1-5-21-3623811015-3361044348-30300820-1157', Surname: '', UserPrincipalName: 'svc-export@aurora-sport.fr'}]);
  }
  case 'connect-mggraph':
   requireHost('adm-id01');
   syntax(/-Scopes\s+\S+/i.test(line), "Missing an argument for parameter 'Scopes'. Specify a parameter of type 'System.String[]' and try again.");
   state.graph = true;
   return /-NoWelcome/i.test(line) ? '' : 'Welcome to Microsoft Graph!\n\nConnected via delegated access using 14d82eec-204b-4c2f-b7e8-296a70dab67e\nReadme: https://aka.ms/graph/sdk/powershell\nSDK Docs: https://aka.ms/graph/sdk/powershell/docs\nAPI Docs: https://aka.ms/graph/docs\n\nNOTE: You can use the -NoWelcome parameter to suppress this message.';
  case 'revoke-mgusersigninsession':
   requireHost('adm-id01');
   ensure(state.graph, 'Revoke-MgUserSignInSession: Authentication needed. Please call Connect-MgGraph.');
   syntax(parameter('-UserId') === 'svc-export@aurora-sport.fr', "Resource '" + parameter('-UserId') + "' does not exist or one of its queried reference-property objects are not present.");
   ensure(!L.account.enabled, 'Le compte doit être suspendu avant la révocation.');
   L.account.providerSessions = false;
   IR.note(L, 'Fait', 'svc-export', 'Sessions de connexion révoquées chez le fournisseur (Revoke-MgUserSignInSession).', 'Quentin');
   return 'True';
  default:
   commandError(raw + ": The term '" + raw + "' is not recognized as a name of a cmdlet, function, script file, or executable program.\nCheck the spelling of the name, or if a path was included, verify that the path is correct and try again.");
  }
 }
 const redirect = args.indexOf('>');
 const record = (data, kind) => {
  if (redirect < 0) return data;
  syntax(redirect === args.length - 2);
  collectAllowed();
  write(args[redirect + 1], data + '\n', [kind]);
  return '';
 };
 const opts = redirect < 0 ? args : args.slice(0, redirect);
 switch (cmd) {
 case 'ps': {
  syntax(opts[0] === 'auxf' || opts[0] === 'aux', "error: unsupported option (BSD syntax)\n\nUsage:\n ps [options]");
  const rows = [];
  for (const [pid] of telemetry().processes) {
   if (pid === 414) rows.push([401, ...linuxCmd[401]]);
   if (linuxCmd[pid]) rows.push([pid, ...linuxCmd[pid]]);
  }
  rows.push([1288, 'root', '0.0', '0.1', 10884, 4400, 'pts/0', 'R+', '08:' + two(10 + L.now % 50), '0:00', 'ps ' + opts[0]]);
  const fmt = ([pid, user, cpu, mem, vsz, rss, tty, stat, start, time, command]) => user.padEnd(8) + String(pid).padStart(8) + cpu.padStart(5) + mem.padStart(5) + String(vsz).padStart(8) + String(rss).padStart(6) + ' ' + tty.padEnd(8) + ' ' + stat.padEnd(4) + ' ' + start.padEnd(5) + String(time).padStart(7) + ' ' + (opts[0] === 'aux' ? command.replace(' \\_ ', '') : command);
  return record(['USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND', ...rows.map(fmt)].join('\n'), 'processes');
 }
 case 'ss': {
  syntax(['-tpn', '-ltnp', '-tnp', '-lntp'].includes(opts[0]), "invalid option -- '" + (opts[0] || '').replace(/^-/, '') + "'");
  const listen = opts[0].includes('l');
  const t = telemetry();
  const rows = t.sockets.filter(([, , status]) => listen ? status === 'LISTEN' : status !== 'LISTEN').map(([, endpoint, status, name], i) => {
   const [proc, pid, fd] = sockOwner[name] || [name, 0, 3];
   const users = 'users:(("' + proc + '",pid=' + pid + ',fd=' + fd + ')' + (name === 'frontal' ? ',("nginx",pid=414,fd=6)' : '') + ')';
   return listen ? ['LISTEN', 0, 511, '0.0.0.0:443', '0.0.0.0:*', users] : ['ESTAB', 0, 0, t.ip + ':' + (49152 + i * 2722), endpoint, users];
  });
  const w = [Math.max(5, ...rows.map(r => r[0].length)), 6, 6, Math.max(19, ...rows.map(r => r[3].length)), Math.max(17, ...rows.map(r => r[4].length))];
  const fmt = r => r[0].padEnd(w[0]) + ' ' + String(r[1]).padEnd(w[1]) + ' ' + String(r[2]).padEnd(w[2]) + ' ' + String(r[3]).padStart(w[3]) + ' ' + String(r[4]).padEnd(w[4]) + ' ' + r[5];
  return record([fmt(['State', 'Recv-Q', 'Send-Q', 'Local Address:Port', 'Peer Address:Port', 'Process']).trimEnd(), ...rows.map(fmt)].join('\n'), 'sockets');
 }
 case 'last':
  return record('quentin  pts/0        10.20.10.20      Tue Dec  8 08:02:11 2026   still logged in\nreboot   system boot  6.12.57+deb13-am Mon Dec  7 03:14:52 2026   still running\n\nwtmpdb begins Mon Dec  7 03:14:52 2026', 'sessions');
 case 'journalctl': {
  const unit = opts[opts.indexOf('-u') + 1];
  syntax(opts.includes('-u'), 'option requires an argument');
  ensure(['billetterie.service', 'nginx.service', 'metrologie.service'].includes(unit) && (unit !== 'metrologie.service') === (host === 'web01'), '-- No entries --');
  const sources = {'billetterie.service': ['application', 'audit', 'recette'], 'nginx.service': ['proxy'], 'metrologie.service': ['ordonnanceur', 'centreon']};
  const bound = flag => opts.includes(flag) ? Date.parse(opts[opts.indexOf(flag) + 1]) : null;
  const since = bound('--since'), until = bound('--until');
  syntax(!Number.isNaN(since) && !Number.isNaN(until), "Failed to parse timestamp: use 'YYYY-MM-DD HH:MM:SS UTC'");
  const recordLines = IR.inspect(L, host, 'events').filter(([t, source]) => {
   const when = Date.parse(stamp(t));
   return sources[unit].includes(source) && (since === null || when >= since) && (until === null || when <= until);
  }).sort((a, b) => a[0] - b[0]);
  const limit = opts.includes('-n') ? Number(opts[opts.indexOf('-n') + 1]) : recordLines.length;
  syntax(Number.isInteger(limit) && limit >= 0, "Failed to parse lines '" + opts[opts.indexOf('-n') + 1] + "'.");
  const shown = limit ? recordLines.slice(-limit) : [];
  if (!shown.length) return record('-- No entries --', 'journal');
  const exportFmt = opts.includes('export');
  return record(shown.map(([t, src, msg], i) => {
   const ident = unitIdent[src] || src;
   return exportFmt
    ? '__CURSOR=s=6c1e2a;i=' + (40211 + i).toString(16) + '\n__REALTIME_TIMESTAMP=' + Date.parse(stamp(t)) * 1000 + '\n_HOSTNAME=' + host + '\nSYSLOG_IDENTIFIER=' + ident.replace(/\[.*/, '') + '\n_PID=' + (ident.match(/\[(\d+)\]/) || [, ''])[1] + '\n_SYSTEMD_UNIT=' + unit + '\nMESSAGE=' + msg + '\n'
    : journalTime(t) + ' ' + host + ' ' + ident + ': ' + msg;
  }).join('\n'), 'journal');
 }
 case 'sha256sum':
  syntax(args.length > 0);
  return args.map(name => digest(name) + '  ' + name).join('\n');
 case 'cp':
  syntax(args.length === 2, 'missing destination file operand after \'' + (args[0] || '') + "'");
  return copy(...args);
 case 'cat':
  syntax(args.length > 0);
  return args.map(name => read(name).raw).join('\n');
 case 'date':
  syntax(args.join(' ') === '-u', "invalid date '" + args.join(' ') + "'");
  return unixDate(L.now);
 case 'iptables':
  requireHost('web01');
  if (args.join(' ') === '-S OUTPUT') return ['-P OUTPUT ACCEPT', ...Object.keys(rules)].join('\n');
  if (args.join(' ') === '-L OUTPUT -n') return 'Chain OUTPUT (policy ACCEPT)\ntarget     prot opt source               destination         ' + (Object.keys(rules).length ? '\nDROP       tcp  --  0.0.0.0/0            192.0.2.44           tcp dpt:443' : '');
  syntax(args.join(' ') === '-I OUTPUT -d 192.0.2.44/32 -p tcp --dport 443 -j DROP', "Bad argument `" + (args.at(-1) || '') + "'\nTry `iptables -h' or 'iptables --help' for more information.");
  decide('segment');
  rules['-A OUTPUT -d 192.0.2.44/32 -p tcp -m tcp --dport 443 -j DROP'] = true;
  return '';
 case 'usermod':
  requireHost('web01');
  syntax(args.join(' ') === '-L svc-export', "user '" + (args.at(-1) || '') + "' does not exist");
  L.account.localLocked = true;
  return '';
 case 'passwd':
  requireHost('web01');
  syntax(args.join(' ') === '-S svc-export', "user '" + (args.at(-1) || '') + "' does not exist");
  return 'svc-export ' + (L.account.localLocked ? 'L' : 'P') + ' 2026-03-14 0 99999 7 -1';
 case 'curl': {
  requireHost('web01');
  const target = args.at(-1);
  const http = (code, body) => 'HTTP/2 ' + code + ' \ndate: ' + httpDate(L.now) + '\n' + (body ? 'content-type: application/json\n' : '') + 'server: nginx\n' + (body ? '\n' + body : '');
  if (args.join(' ') === '-i -X DELETE https://billetterie.test/admin/sessions/svc-export') {
   ensure(L.account.providerSessions === false, http(409, '{"error":"provider_sessions_active","detail":"Révocation fournisseur en attente"}'));
   decide('revoke');
   return http(204);
  }
  ensure(/^https:\/\/billetterie\.test\//.test(target || ''), 'curl: (6) Could not resolve host: ' + (target || '').replace(/^https?:\/\//, '').split('/')[0]);
  if (L.n === 7 && args.join(' ') === '-i -X POST https://billetterie.test/recette/billets/B17-TEST') {
   // Recette de reprise : premier passage accepté, second refusé, trace reçue au collecteur central.
   ensure(L.records.restore, http(503, '{"status":"maintenance","detail":"Restauration non rapprochée"}'));
   state.passes = (state.passes || 0) + 1;
   if (state.passes === 1) return http(200, '{"validation":"accepted","ticket":"B17-TEST","audit":"forwarded"}');
   if (!L.records.test) decide('test');
   return http(409, '{"validation":"refused","reason":"already_validated","ticket":"B17-TEST","audit":"forwarded"}');
  }
  const probe = {
   'https://billetterie.test/recette/exports/T42-TEST': ['observe', 403, '{"export":"denied"}'],
   'https://billetterie.test/recette/billets/B17-TEST': ['positive', 200, '{"validation":"accepted","audit":"B17-TEST"}'],
  }[target];
  ensure(probe && args.join(' ') === '-i -X POST ' + target, http(404, '{"error":"not_found"}'));
  decide(probe[0]);
  return http(probe[1], probe[2]);
 }
 default:
  commandError('bash: ' + raw + ': command not found');
 }
}
const banner='Bastion adm-ql01 · simulation locale · help pour le module ir · Tab pour compléter';
const nativeCommands = {
 windows: 'Get-Process Get-CimInstance Get-NetTCPConnection Get-WinEvent Get-ScheduledTask Get-LocalUser Get-FileHash Copy-Item Export-Csv Format-List New-NetFirewallRule Get-NetFirewallRule netsh wevtutil tar.exe curl.exe Get-ADUser Disable-ADAccount Set-ADAccountPassword Connect-MgGraph Revoke-MgUserSignInSession',
 linux: 'ps ss last journalctl sha256sum cp tar cat date iptables usermod passwd curl',
};
const nativeParams = {
 'get-process': ['-Name'], 'get-ciminstance': ['Win32_Process', '-ClassName'], 'get-nettcpconnection': ['-State', '-RemoteAddress', 'Established'],
 'get-winevent': ['-FilterHashtable'], 'get-filehash': ['-Path', '-Algorithm', 'SHA256'], 'copy-item': ['-Path', '-Destination'],
 'new-netfirewallrule': ['-DisplayName', '-Direction', '-Action', '-RemoteAddress', 'Inbound', 'Outbound', 'Block'], 'get-netfirewallrule': ['-DisplayName'],
 'get-aduser': ['-Identity', '-Properties', 'PasswordLastSet', 'svc-export'], 'disable-adaccount': ['-Identity', 'svc-export'],
 'set-adaccountpassword': ['-Identity', '-Reset', '-NewPassword', 'svc-export'], 'connect-mggraph': ['-Scopes', '-NoWelcome', 'User.RevokeSessions.All'],
 'revoke-mgusersigninsession': ['-UserId', 'svc-export@aurora-sport.fr'], netsh: ['advfirewall', 'firewall', 'add', 'show', 'rule'],
 journalctl: ['-u', '--utc', '--no-pager', '--since', '--until', '-o', 'export', 'billetterie.service', 'nginx.service', 'metrologie.service'],
 ss: ['-tpn', '-ltnp'], ps: ['auxf'], iptables: ['-S', '-I', 'OUTPUT'], 'curl.exe': ['-sS', '-H', '-F'], curl: ['-i', '-X', '-sS', '-H', '-F'],
};
const nativeList = S => nativeCommands[windowsHosts.has(S.home) ? 'windows' : 'linux'];
const nativeHelp = S => windowsHosts.has(S.home)
 ? 'PowerShell 7.4 · ' + S.home + ' · commandes disponibles dans la simulation :\n' + nativeList(S).split(' ').join('  ') + '\nPipeline : … | Format-List · … | Export-Csv C:\\IR\\fichier.csv -NoTypeInformation\nDossier : ir log | ir pieces | ir chain P1 (relayées vers le bastion)'
 : 'Debian 13 · ' + S.home + ' · commandes disponibles dans la simulation :\n' + nativeList(S).split(' ').join('  ') + '\nRedirection : commande > /ir/fichier\nDossier : ir log | ir pieces | ir chain P1 (relayées vers le bastion)';
G.ENGINE={createLab,api:IR,session,prompt:S=>windowsHosts.has(S.home) ? 'PS C:\\IR> ' :
 S.home === 'adm-ql01' ? prompt(S) : 'root@'+S.home+':/ir# ',exec(S,line){
 try{
  if (S.more) return exec(S, String(line));
  line = String(line).trim();
  if (S.nativeSecret) {
   S.nativeSecret = false;
   ensure(line.length >= 12, 'Set-ADAccountPassword: The password does not meet the length, complexity, or history requirement of the domain.');
   IR.execute(S.L, 'rotate');
   return {out:''};
  }
  if (!line || line.startsWith('#')) return {out:''};
  if (S.home === 'adm-ql01' || /^(?:ir(?! ingest\b)|help)(?:\s|$)/.test(line)) {
   sync(S.L);
   if (S.home !== 'adm-ql01') {
    if (line === 'help') return {out:nativeHelp(S)};
    const bastion = session(S.L, 'adm-ql01');
    return exec(bastion, line);
   }
   return exec(S,line);
  }
  const result = nativeTerminal(S,line);
  return typeof result === 'string' ? {out:result.replace(/\n+$/, '')} : result;
 }catch(e){S.last=2;return {out:e.message}}
},complete(S,line){
 if (S.home === 'adm-ql01' || line.startsWith('ir ')) return suggest(S,line);
 const parts = line.split(' '), last = parts.pop().toLowerCase();
 const pool = parts.length ? nativeParams[parts[0].toLowerCase()] || [] : (nativeList(S) + ' help ir').split(' ');
 const matches = pool.filter(w => w.toLowerCase().startsWith(last));
 if (!last && parts.length) return null;
 if (matches.length === 1) return [...parts, matches[0]].join(' ') + ' ';
 if (!matches.length) return null;
 let common = matches[0]; for (const m of matches) while (!m.toLowerCase().startsWith(common.toLowerCase())) common = common.slice(0, -1);
 return common.length > last.length ? [...parts, common].join(' ') : null;
},help:S=>S.home === 'adm-ql01' ? usage(S.L) : nativeHelp(S),noHelpKey:true,termBanner:banner,
classify:line=>/^(ir:|bash:|curl: \(|tar(\.exe)?: |ps: |ss: |cp: |sha256sum: |iptables: |usermod: |passwd: |journalctl: )|^[A-Z][a-z]+-[A-Za-z]+: |not recognized as a name|Permission denied|No such file|Access is denied|^HTTP\/2 [45]|^Failed to|"status": "error"|^-- No entries --/.test(line)?'err':/^(OK|Ok\.)|^HTTP\/2 2|"status": "success"|^True$/.test(line)?'okk':/^J\d+|^ +ProviderName:|^-{3,}( -{2,})*$/.test(line)?'sys':null,
tabInfo:(L, host)=>({ok:true,label:host === 'adm-ql01' ? 'Bastion · '+L.pieces.length+' pièce(s)' : windowsHosts.has(host) ? 'PowerShell' : 'Linux'}),
snapshot:L=>JSON.stringify(L),restore(spec,snap){const L=typeof snap==='string'?JSON.parse(snap):clone(snap);if(L.n!==spec.n)throw Error('Dossier incompatible');addTerminalHosts(L,spec);sync(L);return L},
consoles:L=>[{id:'cell',label:'Cellule de crise',icon:'shield',url:IR.url+(L.ui.route||'accueil'),mount:IR.mount}]};
})(typeof window !== 'undefined' ? window : globalThis);

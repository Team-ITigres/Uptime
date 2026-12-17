/* Uptime · Linux pour l'admin — simulateur (sans DOM) : serveurs Debian 13 / Ubuntu 26.04 d'Aurora,
   système de fichiers en mémoire, utilisateurs et droits (ACL incluses), shell bash (pipes, redirections,
   variables, if/for/while, heredoc, $( )), systemd/journald, apt, disques, réseau, SSH, nftables/ufw, cron.
   Exposé sous window.LXSIM ; l'adaptateur window.ENGINE est dans engine.js. */
(function (G) {
'use strict';
const X = G.LXSIM = {};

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

// ===================================================================== horloge du lab
const T0 = Date.UTC(2026, 11, 7, 8, 47, 12); // lundi 7 décembre 2026, 09:47 CET
X.T0 = T0;
const tick = (L, s) => { L.now += (s || 1) * 1000; };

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
  else if (!app) { n.c = ''; delete n.sz; delete n.bin; delete n.tar; delete n.gz; n.mt = c.L.now; }
  let buf = '';
  return { write: t => { buf += t; }, close: () => { n.c = (n.sz != null && app ? '' : (n.c || '')) + buf; if (n.sz != null) n.sz += utf8len(buf); n.mt = c.L.now; onWrite(c, r); } };
}
// création d'un fichier/répertoire : propriétaire, umask, setgid du parent, ACL par défaut
function mkfile(c, p, content, dir) {
  const H = c.H, u = pw(H, c.user) || { uid: 0, gid: 0 }; const par = H.fs[real(H, dirname(p))] || {};
  const req = dir ? 0o777 : 0o666; const um = c.umask != null ? c.umask : (c.S && c.S.umask != null ? c.S.umask : 0o022);
  const nd = { t: dir ? 'd' : 'f', m: req & ~um, u: u.uid, g: (par.m & 0o2000) ? par.g : u.gid, mt: c.L.now };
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
const CMD = {};   // nom → fn(c, args)
const BUILTIN = {}; // commandes internes de bash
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
  const ctx = opts.same ? parent : { L: c.L, H: c.H, S: c.S, user: c.user, cwd: c.cwd, vars: Object.assign({}, exported(parent)), args, funcs: {}, last: 0, interactive: false, umask: parent.umask, pid: 3000 + Math.floor(Math.random() * 5000), script: shown };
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
B.help = c => { c.out(HELP); return 0; };
const HELP = `Simulation Linux d'Aurora — commandes disponibles (les options courantes sont gérées) :
  Fichiers   ls cd pwd cat less head tail touch mkdir rmdir rm cp mv ln find stat file tree du df
  Texte      echo printf grep wc sort uniq cut tr sed awk tee diff column nl xargs
  Comptes    id whoami groups useradd adduser usermod userdel groupadd groupdel gpasswd passwd getent sudo su
  Droits     chmod chown chgrp umask getfacl setfacl
  Processus  ps top kill pkill pgrep nice renice free uptime w lsof
  systemd    systemctl journalctl systemd-analyze hostnamectl timedatectl logger
  Paquets    apt apt-get dpkg
  Disques    df du lsblk mount findmnt logrotate tar gzip gunzip zcat truncate
  Réseau     ip ss ping curl dig host getent hostname nc
  SSH        ssh ssh-keygen ssh-copy-id sshd -t / -T
  Pare-feu   nft (Debian)  ufw (Ubuntu)
  Planif.    crontab systemctl list-timers
  Scripts    bash script.sh, ./script.sh, variables, if, for, while, $?, $( ), heredoc
Éditer un fichier : sed -i 's/ancien/nouveau/' fichier, echo "ligne" >> fichier, ou cat > fichier <<'EOF' … EOF.
`;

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
  const fmtLong = ents => { const rows = ents.map(e => { const n = e.n; return [modeStr(n), String(linksOf(H, e.p, n)), F.has('n') ? String(n.u) : uname(H, n.u), F.has('n') ? String(n.g) : gname(H, n.g), n.t === 'f' && (n.dev) ? n.dev : sizeS(n), fmt.ls(n.mt, c.L.now), e.name + (n.t === 'l' ? ' -> ' + n.to : '')]; });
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
C.seq = (c, a) => { const n = a.map(Number); const [s, st, e] = n.length === 1 ? [1, 1, n[0]] : n.length === 2 ? [n[0], 1, n[1]] : n; for (let i = s; st > 0 ? i <= e : i >= e; i += st) c.out(i + '\n'); return 0; };
C.xargs = (c, args) => { const o = opts(args, 'In'); const items = (c.inp || '').split(/\s+/).filter(Boolean); if (!o.args.length) o.args = ['echo']; let code = 0;
  if (o.v.I) { for (const it of items) { const r = dispatch(o.args.map(x => x.split(o.v.I).join(it)), c.ctx, c.io, {}); if (r) code = 123; } return code; }
  if (!items.length) return 0; const r = dispatch([...o.args, ...items], c.ctx, c.io, {}); return r ? 123 : 0; };
C.diff = (c, args) => { const o = opts(args); const [a, b] = o.args; const A = readFile(c, a), Bf = readFile(c, b); if (A.err) { c.err(`diff: ${a}: ${A.err}\n`); return 2; } if (Bf.err) { c.err(`diff: ${b}: ${Bf.err}\n`); return 2; } if (A.c === Bf.c) return 0;
  const x = lines(A.c), y = lines(Bf.c); const dp = Array.from({ length: x.length + 1 }, () => new Array(y.length + 1).fill(0)); for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) dp[i][j] = x[i] === y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const ops = []; let i = 0, j = 0; while (i < x.length || j < y.length) { if (i < x.length && j < y.length && x[i] === y[j]) { ops.push([' ', x[i]]); i++; j++; } else if (j < y.length && (i >= x.length || dp[i][j + 1] >= dp[i + 1][j])) { ops.push(['+', y[j]]); j++; } else { ops.push(['-', x[i]]); i++; } }
  if (o.f.has('u')) { c.out(`--- ${a}\t${fmt.isot(A.n.mt)}.000000000 +0100\n+++ ${b}\t${fmt.isot(Bf.n.mt)}.000000000 +0100\n@@ -1,${x.length} +1,${y.length} @@\n` + ops.map(([k, l]) => k + l).join('\n') + '\n'); return 1; }
  let ln1 = 0, ln2 = 0; for (const [k, l] of ops) { if (k === ' ') { ln1++; ln2++; continue; } if (k === '-') { ln1++; c.out(`${ln1}d${ln2}\n< ${l}\n`); } else { ln2++; c.out(`${ln1}a${ln2}\n> ${l}\n`); } } return 1; };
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
function copyNode(c, src, dst, keep) { const H = c.H; const sn = H.fs[src]; const nn = clone(sn); const u = pw(H, c.user); if (!keep) { nn.u = u.uid; nn.g = u.gid; nn.mt = c.L.now; const par = H.fs[real(H, dirname(dst))]; if (par && (par.m & 0o2000)) nn.g = par.g; if (c.user !== 'root') nn.m &= ~0o6000; delete nn.acl; } H.fs[dst] = nn; return nn; }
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
C.file = (c, args) => { for (const f of args) { const n = node(c.H, norm(f, c.cwd)); if (!n) { c.out(`${f}: cannot open \`${f}' (No such file or directory)\n`); continue; } c.out(`${f}: ${n.t === 'd' ? 'directory' : n.tar ? 'gzip compressed data, from Unix' : n.gz ? 'gzip compressed data, from Unix' : n.bin ? 'ELF 64-bit LSB pie executable, x86-64, version 1 (SYSV), dynamically linked, stripped' : /^#!.*bash/.test(n.c || '') ? 'Bourne-Again shell script, UTF-8 text executable' : !(n.c || '').length && n.sz == null ? 'empty' : /\r\n/.test(n.c || '') ? 'ASCII text, with CRLF line terminators' : 'ASCII text'}\n`); } return 0; };
C.tree = (c, args) => { const o = opts(args, 'L'); const root = o.args[0] || '.'; const p = norm(root, c.cwd); const H = c.H; let nd = 0, nf = 0; const max = +(o.v.L || 99); c.out(root + '\n');
  const walk = (d, pre, lvl) => { if (lvl > max) return; const r = real(H, d); if (!can(H, c.user, r, 'r')) return; const ks = kids(H, r).filter(k => o.f.has('a') || !k.startsWith('.')); ks.forEach((k, i) => { const last = i === ks.length - 1; const cp = (r === '/' ? '' : r) + '/' + k; const n = H.fs[cp]; c.out(pre + (last ? '└── ' : '├── ') + k + (n.t === 'l' ? ' -> ' + n.to : '') + '\n'); if (n.t === 'd') { nd++; walk(cp, pre + (last ? '    ' : '│   '), lvl + 1); } else nf++; }); };
  walk(p, '', 1); c.out(`\n${nd} director${nd !== 1 ? 'ies' : 'y'}, ${nf} file${nf !== 1 ? 's' : ''}\n`); return 0; };
C.truncate = (c, args) => { const o = opts(args, 's', { size: 's' }); if (o.v.s == null) { c.err("truncate: you must specify either '--size' or '--reference'\n"); return 1; } let code = 0; for (const f of o.args) { const p = norm(f, c.cwd); const r = real(c.H, p); const n = r && c.H.fs[r]; if (!n) { const w = openWriter(c, f, true); if (w.err) { c.err(`truncate: cannot open '${f}' for writing: ${w.err}\n`); code = 1; } else w.close(); continue; } if (!can(c.H, c.user, r, 'w')) { c.err(`truncate: cannot open '${f}' for writing: Permission denied\n`); code = 1; continue; } const sz = parseSize(o.v.s); if (sz === 0) { n.c = ''; delete n.sz; } else n.sz = sz; n.mt = c.L.now; } return code; };
C.md5sum = (c, args) => { for (const f of args) { const r = readFile(c, f); if (r.err) { c.err(`md5sum: ${f}: ${r.err}\n`); continue; } c.out(hex(r.c + f, 32) + '  ' + f + '\n'); } return 0; };
C.sha256sum = (c, args) => { for (const f of args) { const r = readFile(c, f); if (r.err) { c.err(`sha256sum: ${f}: ${r.err}\n`); continue; } c.out(hex(r.c + f + 'sha', 64) + '  ' + f + '\n'); } return 0; };
// éditeurs plein écran : non simulés, on propose les alternatives
const EDIT = n => (c, args) => { const f = args.filter(a => !a.startsWith('-'))[0] || 'fichier'; c.err(`${n} : pas d'éditeur plein écran dans ce simulateur. Pour modifier ${f} :\n  sed -i 's/ancien/nouveau/' ${f}          (remplacer un texte)\n  echo "nouvelle ligne" >> ${f}             (ajouter une ligne)\n  cat > ${f} <<'EOF'                        (réécrire tout le fichier,\n  …contenu…                                    puis une ligne EOF seule)\n  EOF\nPréfixe par sudo, ou passe par sudo tee, si le fichier appartient à root.\n`); return 1; };
C.nano = EDIT('nano'); C.vi = EDIT('vi'); C.vim = EDIT('vim'); C['vim.tiny'] = EDIT('vi'); C.vipw = EDIT('vipw'); C.visudo = (c, a) => { if (a.includes('-c') || a.includes('--check')) { c.out('/etc/sudoers: parsed OK\n' + Object.keys(c.H.fs).filter(k => k.startsWith('/etc/sudoers.d/') && c.H.fs[k].t === 'f').map(k => k + ': parsed OK').join('\n') + '\n'); return 0; } return EDIT('visudo')(c, ['/etc/sudoers.d/<fichier>']); };
C.man = (c, a) => { const t = a[a.length - 1]; if (!t) { c.err('What manual page do you want?\nFor example, try \'man man\'.\n'); return 1; } if (!which(c.H, t) && !BUILTIN[t] && !/^(5|8)$/.test(a[0] || '')) { c.err(`No manual entry for ${t}\n`); return 16; } c.out(`${t.toUpperCase()}(${/conf|_config|crontab|fstab|passwd|sudoers/.test(t) && a[0] === '5' ? 5 : /^(useradd|usermod|userdel|groupadd|sshd|nft|ufw|logrotate|cron)$/.test(t) ? 8 : 1})\n\n(simulation) Les pages de manuel ne sont pas reproduites ici.\nRéflexes : « ${t} --help » pour un résumé des options, et la fiche du cours pour l'essentiel.\nSur un vrai serveur : man ${t}, puis / pour chercher, n pour l'occurrence suivante, q pour quitter.\n`); return 0; };
C.clear = () => ({ clear: true });
C.sleep = () => 0;
C.yes = c => { c.out('y\n'.repeat(5)); return 0; };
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
C['run-parts'] = (c, args) => { const d = args.filter(a => !a.startsWith('-'))[0]; if (!d) return 1; let code = 0; for (const k of kids(c.H, d)) { if (!/^[A-Za-z0-9_-]+$/.test(k)) continue; const p = d + '/' + k; if (!can(c.H, c.user, p, 'x')) continue; const r = execPath(c, p, []); if (r) code = 1; } return code; };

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
    for (const f of files) { const r = readFile(c, f); if (r.err) { c.err(`sed: can't read ${f}: ${r.err}\n`); code = 2; continue; } const d = real(c.H, dirname(norm(f, c.cwd))); if (!can(c.H, c.user, d, 'w')) { c.err(`sed: couldn't open temporary file ${d}/sed${fakeB64(f + c.L.now, 6)}: Permission denied\n`); code = 4; continue; } if (diskFull(c.L, c.H, r.p, c.user)) { c.err(`sed: couldn't open temporary file ${d}/sed${fakeB64(f, 6)}: No space left on device\n`); code = 4; continue; }
      if (bk) { const bn = clone(r.n); c.H.fs[r.p + bk] = bn; }
      r.n.c = sedRun(cmds, r.c, quiet); delete r.n.sz; r.n.mt = c.L.now; const u = pw(c.H, c.user); if (c.user !== 'root' || true) { r.n.u = r.n.u; } void u; onWrite(c, r.p); }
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
const setFile = (H, p, txt) => { H.fs[p].c = txt; };
function addLine(H, p, line) { const n = H.fs[p]; n.c = (n.c.endsWith('\n') || !n.c ? n.c : n.c + '\n') + line + '\n'; }
function editGroupMembers(H, gname0, f) { const n = H.fs['/etc/group']; n.c = n.c.split('\n').map(l => { const p = l.split(':'); if (p[0] !== gname0) return l; const m = (p[3] || '').split(',').filter(Boolean); p[3] = f(m).join(','); return p.join(':'); }).join('\n'); const gs = H.fs['/etc/gshadow']; if (gs) gs.c = gs.c.split('\n').map(l => { const p = l.split(':'); if (p[0] !== gname0) return l; p[3] = f((p[3] || '').split(',').filter(Boolean)).join(','); return p.join(':'); }).join('\n'); }
const nextId = (H, sys) => { const used = new Set([...pwAll(H).map(u => u.uid), ...grAll(H).map(g => g.gid)]); let i = sys ? 999 : 1000; while (used.has(i)) i += sys ? -1 : 1; return i; };
function createUser(c, name, o) {
  const H = c.H; const uid = o.uid != null ? o.uid : nextId(H, o.sys); let gid;
  if (o.group) { const g = gr(H, o.group) || gr(H, +o.group); gid = g.gid; } else { gid = gr(H, name) ? gr(H, name).gid : uid; if (!gr(H, name)) { addLine(H, '/etc/group', `${name}:x:${gid}:`); if (H.fs['/etc/gshadow']) addLine(H, '/etc/gshadow', `${name}:!::`); } }
  const home = o.home || '/home/' + name;
  addLine(H, '/etc/passwd', `${name}:x:${uid}:${gid}:${o.comment || ''}:${home}:${o.shell || '/bin/sh'}`);
  addLine(H, '/etc/shadow', `${name}:${o.pass ? '$y$j9T$' + fakeB64(name + 'salt', 22) + '$' + fakeB64(name + 'h', 43) : '!'}:${Math.floor(c.L.now / 864e5)}:0:99999:7:::`);
  for (const g of o.groups || []) editGroupMembers(H, g, m => m.includes(name) ? m : [...m, name]);
  if (o.mkhome) { mkHome(H, home, uid, gid, c.L.now); }
  return { uid, gid };
}
function mkHome(H, home, uid, gid, t) { if (H.fs[home]) return; H.fs[home] = { t: 'd', m: 0o700, u: uid, g: gid, mt: t }; for (const k of Object.keys(H.fs).filter(k => k.startsWith('/etc/skel/'))) { const n = clone(H.fs[k]); n.u = uid; n.g = gid; H.fs[home + k.slice(9)] = n; } }
function useraddArgs(args) { const o = { groups: [] }; const rest = []; for (let i = 0; i < args.length; i++) { const a = args[i]; switch (a) { case '-m': case '--create-home': o.mkhome = true; break; case '-M': o.mkhome = false; break; case '-r': case '--system': o.sys = true; break; case '-s': case '--shell': o.shell = args[++i]; break; case '-d': case '--home-dir': o.home = args[++i]; break; case '-g': case '--gid': o.group = args[++i]; break; case '-G': case '--groups': o.groups = args[++i].split(','); break; case '-c': case '--comment': o.comment = args[++i]; break; case '-u': case '--uid': o.uid = +args[++i]; break; case '-U': break; case '-N': break; default: if (/^-[mrMU]+$/.test(a)) { if (a.includes('m')) o.mkhome = true; if (a.includes('r')) o.sys = true; } else rest.push(a); } } o.rest = rest; return o; }
const validName = n => /^[a-z_][a-z0-9_.-]*\$?$/.test(n) && n.length <= 32;
C.useradd = (c, args) => {
  const H = c.H; if (!isRoot(c)) return lockErr(c, 'useradd');
  const o = useraddArgs(args); const name = o.rest[0];
  if (!name) { c.err('Usage: useradd [options] LOGIN\n       useradd -D\n       useradd -D [options]\n'); return 2; }
  if (!validName(name)) { c.err(`useradd: invalid user name '${name}': use --badname to ignore\n`); return 3; }
  if (pw(H, name)) { c.err(`useradd: user '${name}' already exists\n`); return 9; }
  if (o.group && !gr(H, o.group) && !gr(H, +o.group)) { c.err(`useradd: group '${o.group}' does not exist\n`); return 6; }
  for (const g of o.groups) if (!gr(H, g)) { c.err(`useradd: group '${g}' does not exist\n`); return 6; }
  if (!o.group && gr(H, name)) { c.err(`useradd: group ${name} exists - if you want to add this user to that group, use -g.\n`); return 9; }
  createUser(c, name, o); jlog(c.L, H, 'useradd', `new user: name=${name}, UID=${pw(H, name).uid}, GID=${pw(H, name).gid}, home=${pw(H, name).home}, shell=${pw(H, name).shell}, from=/dev/pts/0`, 6);
  return 0;
};
C.adduser = (c, args) => {
  const H = c.H; const o = { groups: [] }; const rest = []; let disabled = false, comment = null, shell = null, sysu = false, ingroup = null;
  for (let i = 0; i < args.length; i++) { const a = args[i]; if (a === '--disabled-password' || a === '--disabled-login') disabled = true; else if (a === '--gecos' || a === '--comment') comment = args[++i]; else if (a === '--shell') shell = args[++i]; else if (a === '--system') sysu = true; else if (a === '--ingroup') ingroup = args[++i]; else if (a === '--quiet' || a === '-q') {} else if (a === '--home') o.home = args[++i]; else rest.push(a); }
  if (!isRoot(c)) { c.err('fatal: Only root may add a user or group to the system.\n'); return 1; }
  if (rest.length === 2) { const [u, g] = rest; if (!pw(H, u)) { c.err(`fatal: The user \`${u}' does not exist.\n`); return 1; } if (!gr(H, g)) { c.err(`fatal: The group \`${g}' does not exist.\n`); return 1; } if (gr(H, g).mem.includes(u)) { c.err(`info: The user \`${u}' is already a member of \`${g}'.\n`); return 0; } c.out(`info: Adding user \`${u}' to group \`${g}' ...\n`); editGroupMembers(H, g, m => [...m, u]); return 0; }
  const name = rest[0]; if (!name) { c.err('fatal: Only one or two names allowed.\n'); return 1; }
  if (!/^[a-z][-a-z0-9_]*\$?$/.test(name)) { c.err(`fatal: Please enter a username matching the regular expression\nconfigured via the NAME_REGEX configuration variable.  Use the\n\`--allow-bad-names' option to relax this check or reconfigure\nNAME_REGEX in configuration.\n`); return 1; }
  if (pw(H, name)) { c.err(`fatal: The user \`${name}' already exists.\n`); return 1; }
  const uid = nextId(H, sysu);
  c.out(`info: Adding user \`${name}' ...\ninfo: Selecting UID/GID from range 1000 to 59999 ...\n${ingroup ? '' : `info: Adding new group \`${name}' (${uid}) ...\n`}info: Adding new user \`${name}' (${uid}) with group \`${ingroup || name} (${ingroup ? gr(H, ingroup).gid : uid})' ...\ninfo: Creating home directory \`/home/${name}' ...\ninfo: Copying files from \`/etc/skel' ...\n`);
  createUser(c, name, { uid, group: ingroup, mkhome: true, shell: shell || '/bin/bash', comment: comment != null ? (comment.includes(',') ? comment : comment + ',,,') : '', pass: false, groups: ['users'] });
  jlog(c.L, H, 'useradd', `new user: name=${name}, UID=${uid}, GID=${uid}, home=/home/${name}, shell=${shell || '/bin/bash'}, from=/dev/pts/0`, 6);
  const tail = () => { c.out(`info: Adding new user \`${name}' to supplemental / extra groups \`users' ...\ninfo: Adding user \`${name}' to group \`users' ...\n`); return 0; };
  if (disabled) return tail();
  if (!c.interactive) { c.out('passwd: Authentication token manipulation error\npasswd: password unchanged\n'); return tail(); }
  let pass1 = '';
  const fields = ['Full Name', 'Room Number', 'Work Phone', 'Home Phone', 'Other']; const vals = [];
  const askField = k => ({ ask: `\t${fields[k]} []: `, cont: (l, io) => { vals.push(l); if (k + 1 < fields.length) return askField(k + 1); return { ask: 'Is the information correct? [Y/n] ', cont: (yn, io2) => { if (/^n/i.test(yn)) return askField(0); const pwn = H.fs['/etc/passwd']; pwn.c = pwn.c.replace(new RegExp(`^(${name}:x:\\d+:\\d+:)[^:]*`, 'm'), `$1${comment != null ? comment : vals.join(',')}`); io2.out(`info: Adding new user \`${name}' to supplemental / extra groups \`users' ...\ninfo: Adding user \`${name}' to group \`users' ...\n`); return 0; } }; } });
  return { ask: 'New password: ', secret: true, cont: (l) => { pass1 = l; return { ask: 'Retype new password: ', secret: true, cont: (l2, io) => { if (l2 !== pass1) { io.out('Sorry, passwords do not match.\npasswd: Authentication token manipulation error\npasswd: password unchanged\nTry again? [y/N] '); return 0; } setPass(H, name, c.L); io.out(`passwd: password updated successfully\nChanging the user information for ${name}\nEnter the new value, or press ENTER for the default\n`); if (comment != null) { vals.push(comment); return 0; } return askField(0); } }; } };
};
const setPass = (H, name, L) => { const n = H.fs['/etc/shadow']; n.c = n.c.replace(new RegExp(`^${name}:[^:]*:`, 'm'), `${name}:$y$j9T$${fakeB64(name + L.now, 22)}$${fakeB64(name + L.now + 'h', 43)}:`); };
C.passwd = (c, args) => {
  const H = c.H; const o = opts(args); const who = o.args[0] || c.user;
  if (o.f.has('S')) { const u = pw(H, who); if (!u) { c.err(`passwd: user '${who}' does not exist\n`); return 1; } if (!isRoot(c) && who !== c.user) { c.err('passwd: You may not view or modify password information for ' + who + '.\n'); return 1; } const sh = (H.fs['/etc/shadow'].c.split('\n').find(l => l.startsWith(who + ':')) || '').split(':'); c.out(`${who} ${sh[1] && sh[1].startsWith('!') ? 'L' : sh[1] === '' ? 'NP' : 'P'} ${fmt.iso(c.L.now)} 0 99999 7 -1\n`); return 0; }
  if (!pw(H, who)) { c.err(`passwd: user '${who}' does not exist\n`); return 1; }
  if (!isRoot(c) && who !== c.user) { c.err(`passwd: You may not view or modify password information for ${who}.\n`); return 1; }
  if (o.f.has('l') || o.f.has('u')) { if (!isRoot(c)) { c.err('passwd: Permission denied.\n'); return 1; } const n = H.fs['/etc/shadow']; n.c = n.c.replace(new RegExp(`^${who}:(!?)`, 'm'), o.f.has('l') ? `${who}:!` : `${who}:`); c.out('passwd: password changed.\n'); return 0; }
  if (!c.interactive) { c.err('passwd: Authentication token manipulation error\npasswd: password unchanged\n'); return 1; }
  let p1 = '';
  const second = { ask: 'Retype new password: ', secret: true, cont: (l, io) => { if (l !== p1) { io.out('Sorry, passwords do not match.\npasswd: Authentication token manipulation error\npasswd: password unchanged\n'); return 10; } if (!l) { io.out('No password has been supplied.\npasswd: Authentication token manipulation error\npasswd: password unchanged\n'); return 10; } setPass(H, who, c.L); io.out('passwd: password updated successfully\n'); return 0; } };
  const first = { ask: 'New password: ', secret: true, cont: l => { p1 = l; return second; } };
  if (!isRoot(c)) return { ask: 'Current password: ', secret: true, cont: () => first };
  return first;
};
C.chpasswd = (c) => { if (!isRoot(c)) { c.err('chpasswd: Permission denied.\nchpasswd: cannot lock /etc/passwd; try again later.\n'); return 1; } for (const l of lines(c.inp || '')) { const [u] = l.split(':'); if (pw(c.H, u)) setPass(c.H, u, c.L); else { c.err(`chpasswd: (user ${u}) pam_chauthtok() failed, error:\nAuthentication token manipulation error\n`); } } return 0; };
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
C.chage = (c, args) => { const u = args[args.length - 1]; if (!pw(c.H, u)) { c.err(`chage: user '${u}' does not exist in /etc/passwd\n`); return 1; } if (!isRoot(c) && u !== c.user) { c.err('chage: Permission denied.\n'); return 1; } c.out(`Last password change\t\t\t\t\t: ${MON[loc(c.L.now - 20 * 864e5).getUTCMonth()]} ${p2(loc(c.L.now - 20 * 864e5).getUTCDate())}, 2026\nPassword expires\t\t\t\t\t: never\nPassword inactive\t\t\t\t\t: never\nAccount expires\t\t\t\t\t\t: never\nMinimum number of days between password change\t\t: 0\nMaximum number of days between password change\t\t: 99999\nNumber of days of warning before password expires\t: 7\n`); return 0; };
C.id = (c, args) => { const H = c.H; const who = args.filter(a => !a.startsWith('-'))[0] || c.user; const u = pw(H, who); if (!u) { c.err(`id: '${who}': no such user\n`); return 1; } const gs = gids(H, who); if (args.includes('-u')) { c.out(u.uid + '\n'); return 0; } if (args.includes('-g')) { c.out(u.gid + '\n'); return 0; } if (args.includes('-Gn') || args.includes('-nG')) { c.out(gs.map(g => gname(H, g)).join(' ') + '\n'); return 0; } if (args.includes('-un') || args.includes('-nu')) { c.out(u.name + '\n'); return 0; } c.out(`uid=${u.uid}(${u.name}) gid=${u.gid}(${gname(H, u.gid)}) groups=${gs.map(g => `${g}(${gname(H, g)})`).join(',')}\n`); return 0; };
C.groups = (c, args) => { const H = c.H; const ws = args.length ? args : [c.user]; for (const w of ws) { if (!pw(H, w)) { c.err(`groups: '${w}': no such user\n`); return 1; } c.out((args.length ? w + ' : ' : '') + gids(H, w).map(g => gname(H, g)).join(' ') + '\n'); } return 0; };
C.whoami = c => { c.out(c.user + '\n'); return 0; };
C.getent = (c, args) => { const H = c.H; const [db, key] = args; if (db === 'passwd' || db === 'group' || db === 'shadow') { if (db === 'shadow' && !isRoot(c)) return 2; const f = H.fs['/etc/' + db].c; const L2 = lines(f).filter(l => l && !l.startsWith('#')); const sel = key ? L2.filter(l => l.split(':')[0] === key || l.split(':')[2] === key) : L2; if (!sel.length) return 2; c.out(sel.join('\n') + '\n'); return 0; } if (db === 'hosts' || db === 'ahosts') { const r = resolve(c.L, H, key, true); if (!r) return 2; c.out(`${pad(r.ip, 15)} ${r.name}${r.alias ? ' ' + r.alias : ''}\n`); return 0; } c.err(`Unknown database: ${db}\nTry \`getent --help' or \`getent --usage' for more information.\n`); return 1; };
C.sudo = (c, args) => {
  const H = c.H; let i = 0; let asUser = 'root', shell = false, login = false;
  for (; i < args.length; i++) { const a = args[i]; if (a === '-u') { asUser = args[++i]; continue; } if (a === '-i') { shell = login = true; continue; } if (a === '-s') { shell = true; continue; } if (a === '-l') { if (!isSudoer(H, c.user)) { c.out(`User ${c.user} is not allowed to run sudo on ${H.name}.\n`); return 1; } c.out(`Matching Defaults entries for ${c.user} on ${H.name}:\n    env_reset, mail_badpass, secure_path=/usr/local/sbin\\:/usr/local/bin\\:/usr/sbin\\:/usr/bin\\:/sbin\\:/bin, use_pty\n\nUser ${c.user} may run the following commands on ${H.name}:\n    (ALL : ALL) ALL\n`); return 0; } if (a === '-k' || a === '-K') return 0; if (a === '-E' || a === '-H') continue; if (/^-[iu]+$/.test(a)) { if (a.includes('i')) shell = login = true; if (a.includes('u')) asUser = args[++i]; continue; } break; }
  const cmd = args.slice(i);
  if (!isSudoer(H, c.user) && c.user !== 'root') { if (H.os === 'ubuntu') { c.err(`sudo-rs: I'm sorry ${c.user}. I'm afraid I can't do that\n`); } else c.err(`${c.user} is not in the sudoers file.\n`); jlog(c.L, H, 'sudo', `${pad(c.user, 8)} : user NOT in sudoers ; TTY=pts/0 ; PWD=${c.cwd} ; USER=root ; COMMAND=${cmd.join(' ')}`, 2); return 1; }
  if (!pw(H, asUser)) { c.err(`sudo: unknown user ${asUser}\nsudo: error initializing audit plugin sudoers_audit\n`); return 1; }
  if (!cmd.length && !shell) { c.err('usage: sudo -h | -K | -k | -V\nusage: sudo -v [-ABkNnS] [-g group] [-h host] [-p prompt] [-u user]\nusage: sudo -l [-ABkNnS] [-g group] [-h host] [-p prompt] [-U user]\n            [-u user] [command [arg ...]]\nusage: sudo [-ABbEHkNnPS] [-r role] [-t type] [-C num] [-D directory]\n            [-g group] [-h host] [-p prompt] [-R date] [-T timeout] [-u user]\n            [VAR=value] [-i | -s] [command [arg ...]]\n'); return 1; }
  jlog(c.L, H, 'sudo', `${pad(c.user, 8)} : TTY=pts/0 ; PWD=${c.cwd} ; USER=${asUser} ; COMMAND=${shell && !cmd.length ? '/bin/bash' : (which(H, cmd[0]) || cmd[0]) + (cmd.length > 1 ? ' ' + cmd.slice(1).join(' ') : '')}`, 5);
  if (shell && !cmd.length) { if (!c.interactive) { c.err('(simulation) sudo -i / -s : uniquement en saisie directe.\n'); return 1; } c.ctx.pushShell = { user: asUser, cwd: login ? pw(H, asUser).home : c.cwd, kind: 'sudo' }; return 0; }
  if ((cmd[0] === 'su') && (cmd.length === 1 || cmd[1] === '-' || cmd[1] === '-l' || (cmd[1] === '-' && cmd[2] === 'root'))) { if (!c.interactive) return 1; c.ctx.pushShell = { user: 'root', cwd: cmd[1] === '-' ? '/root' : c.cwd, kind: 'sudo' }; return 0; }
  const sub = Object.assign({}, c.ctx, { user: asUser, vars: Object.assign({}, c.ctx.vars, { HOME: shell ? pw(H, asUser).home : (asUser === 'root' ? (H.os === 'ubuntu' ? '/root' : '/root') : pw(H, asUser).home), USER: asUser, LOGNAME: asUser }), umask: 0o022 });
  const r = dispatch(cmd, sub, c.io, { interactive: c.interactive });
  if (sub.pushShell) c.ctx.pushShell = sub.pushShell;
  return r;
};
C.su = (c, args) => { const H = c.H; const rest = args.filter(a => a !== '-' && a !== '-l' && a !== '--login'); const login = args.includes('-') || args.includes('-l'); let who = 'root'; let cmd = null; for (let i = 0; i < rest.length; i++) { if (rest[i] === '-c') cmd = rest[++i]; else if (rest[i] === '-s') i++; else who = rest[i]; }
  const u = pw(H, who); if (!u) { c.err(`su: user ${who} does not exist or the user entry does not contain all the required fields\n`); return 1; }
  const go = () => { if (u.shell.endsWith('nologin') || u.shell === '/bin/false') { c.out('This account is currently not available.\n'); return 1; } if (cmd) { const sub = Object.assign({}, c.ctx, { user: who }); return runSource(Object.assign({}, c, { ctx: sub, user: who }), cmd, ['bash'], 'bash'); } if (!c.interactive) return 1; c.ctx.pushShell = { user: who, cwd: login ? u.home : c.cwd, kind: 'su' }; return 0; };
  if (isRoot(c)) return go();
  if (!c.interactive) { c.err('su: Authentication failure\n'); return 1; }
  return { ask: 'Password: ', secret: true, cont: (l, io) => { io.err('su: Authentication failure\n(simulation : on ne connaît pas le mot de passe des autres comptes. Depuis ton compte, utilise sudo -iu ' + who + ' ou sudo -u ' + who + ' commande.)\n'); return 1; } };
};

// ===================================================================== droits : chmod, chown, ACL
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
      n.m = nm; if (n.acl) n.acl.mask = (nm >> 3) & 7; n.mt = n.mt; } }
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
const pstr = v => (v & 4 ? 'r' : '-') + (v & 2 ? 'w' : '-') + (v & 1 ? 'x' : '-');
const pparse = s => { if (/^[0-7]$/.test(s)) return +s; let v = 0; for (const ch of s) { if (ch === 'r') v |= 4; else if (ch === 'w') v |= 2; else if (ch === 'x' || ch === 'X') v |= 1; else if (ch !== '-') return null; } return v; };
C.getfacl = (c, args) => {
  const H = c.H; const o = opts(args, '', { omit: 'omit' }); let code = 0; let warned = false;
  for (const f of o.args) { const p = norm(f, c.cwd); const n = node(H, p); if (!n) { c.err(`getfacl: ${f}: No such file or directory\n`); code = 1; continue; }
    if (f.startsWith('/') && !warned) { c.err("getfacl: Removing leading '/' from absolute path names\n"); warned = true; }
    const a = n.acl; const mask = a ? a.mask : null; const eff = v => mask != null && (v & mask) !== v ? `\t#effective:${pstr(v & mask)}` : '';
    const fl = (n.m & 0o4000 ? 's' : '-') + (n.m & 0o2000 ? 's' : '-') + (n.m & 0o1000 ? 't' : '-');
    let s = `# file: ${p.replace(/^\//, '')}\n# owner: ${uname(H, n.u)}\n# group: ${gname(H, n.g)}\n${fl !== '---' ? `# flags: ${fl}\n` : ''}user::${pstr((n.m >> 6) & 7)}\n`;
    if (a) for (const k of Object.keys(a.u || {})) s += `user:${uname(H, +k)}:${pstr(a.u[k])}${eff(a.u[k])}\n`;
    const gobj = a && a.gobj != null ? a.gobj : (n.m >> 3) & 7; s += `group::${pstr(gobj)}${a ? eff(gobj) : ''}\n`;
    if (a) for (const k of Object.keys(a.g || {})) s += `group:${gname(H, +k)}:${pstr(a.g[k])}${eff(a.g[k])}\n`;
    if (a && (Object.keys(a.u || {}).length || Object.keys(a.g || {}).length)) s += `mask::${pstr(mask)}\n`;
    s += `other::${pstr(n.m & 7)}\n`;
    if (a && a.d) { const d = a.d; s += `default:user::${pstr(d.uobj)}\n`; for (const k of Object.keys(d.u || {})) s += `default:user:${uname(H, +k)}:${pstr(d.u[k])}\n`; s += `default:group::${pstr(d.gobj)}\n`; for (const k of Object.keys(d.g || {})) s += `default:group:${gname(H, +k)}:${pstr(d.g[k])}\n`; s += `default:mask::${pstr(d.mask != null ? d.mask : 7)}\ndefault:other::${pstr(d.oobj)}\n`; }
    c.out(s + '\n'); }
  return code;
};
C.setfacl = (c, args) => {
  const H = c.H; const ops = []; const files = []; let rec = false;
  for (let i = 0; i < args.length; i++) { const a = args[i]; if (a === '-m' || a === '--modify') ops.push(['m', args[++i]]); else if (a === '-x' || a === '--remove') ops.push(['x', args[++i]]); else if (a === '-b' || a === '--remove-all') ops.push(['b']); else if (a === '-k' || a === '--remove-default') ops.push(['k']); else if (a === '-R' || a === '--recursive') rec = true; else if (a === '-d' || a === '--default') ops.push(['D']); else if (/^-[Rdm]+$/.test(a)) { if (a.includes('R')) rec = true; if (a.includes('d')) ops.push(['D']); if (a.includes('m')) ops.push(['m', args[++i]]); } else files.push(a); }
  if (!ops.length || !files.length) { c.err('setfacl 2.3.2 -- set file access control lists\nUsage: setfacl [-bkndRLP] { -m|-M|-x|-X ... } file ...\nTry `setfacl --help\' for more information.\n'); return 2; }
  const dflt = ops.some(o => o[0] === 'D');
  let code = 0;
  for (const f of files) { const p = norm(f, c.cwd); if (!node(H, p)) { c.err(`setfacl: ${f}: No such file or directory\n`); code = 1; continue; }
    for (const q of recurse(H, p, rec)) { const n = H.fs[real(H, q)]; if (!n || n.t === 'l') continue; const me = pw(H, c.user); if (!isRoot(c) && me.uid !== n.u) { c.err(`setfacl: ${q === p ? f : q}: Operation not permitted\n`); code = 1; continue; }
      for (const [k, spec] of ops) {
        if (k === 'b') { if (n.acl) { n.m = (n.m & ~0o070) | ((n.acl.gobj != null ? n.acl.gobj : (n.m >> 3) & 7) << 3); delete n.acl; } continue; }
        if (k === 'k') { if (n.acl) delete n.acl.d; continue; }
        if (k === 'D') continue;
        let pos = 0;
        for (const ent of spec.split(',')) {
          const e = /^(d(?:efault)?:)?(u(?:ser)?|g(?:roup)?|m(?:ask)?|o(?:ther)?):([^:]*)(?::([rwxX\-0-7]*))?$/.exec(ent.trim());
          if (!e || (k === 'm' && e[4] == null && !/^m|^o/.test(e[2]))) { c.err(`setfacl: Option -${k}: Invalid argument near character ${pos + 1}\n`); return 2; }
          const isD = !!e[1] || dflt; const ty = e[2][0]; let who = e[3]; let perm = e[4] != null ? pparse(e[4]) : (ty === 'm' || ty === 'o') && k === 'm' ? pparse(e[3]) : 0;
          if ((ty === 'm' || ty === 'o') && e[4] == null) who = '';
          if (e[4] && /X/.test(e[4]) && n.t === 'f' && !(n.m & 0o111)) perm &= ~1;
          if (perm == null) { c.err(`setfacl: Option -${k}: Invalid argument near character ${pos + 1}\n`); return 2; }
          let id = null; if (who) { const obj = ty === 'u' ? pw(H, who) || (/^\d+$/.test(who) ? { uid: +who } : null) : ty === 'g' ? gr(H, who) || (/^\d+$/.test(who) ? { gid: +who } : null) : null; if (!obj) { c.err(`setfacl: Option -${k}: Invalid argument near character ${pos + (e[1] ? e[1].length : 0) + e[2].length + 2}\n`); return 2; } id = ty === 'u' ? obj.uid : obj.gid; }
          if (isD && n.t !== 'd') { if (!c._dWarn) { c.err(`setfacl: ${q}: Only directories can have default ACLs\n`); } c._dWarn = true; continue; }
          n.acl = n.acl || { u: {}, g: {}, gobj: (n.m >> 3) & 7, mask: (n.m >> 3) & 7 };
          let tgt = n.acl;
          if (isD) { n.acl.d = n.acl.d || { u: {}, g: {}, uobj: (n.m >> 6) & 7, gobj: n.acl.gobj, oobj: n.m & 7, mask: null }; tgt = n.acl.d; }
          if (k === 'm') {
            if (ty === 'u' && id != null) tgt.u[id] = perm; else if (ty === 'g' && id != null) tgt.g[id] = perm;
            else if (ty === 'u') { if (isD) tgt.uobj = perm; else n.m = (n.m & ~0o700) | (perm << 6); }
            else if (ty === 'g') tgt.gobj = perm; else if (ty === 'o') { if (isD) tgt.oobj = perm; else n.m = (n.m & ~0o7) | perm; }
            else if (ty === 'm') { tgt.mask = perm; tgt._mset = true; }
          } else { if (ty === 'u' && id != null) delete tgt.u[id]; if (ty === 'g' && id != null) delete tgt.g[id]; }
          pos += ent.length + 1;
        }
        // recalcul du masque (sauf masque explicite)
        const fix = (t, isd) => { if (!t) return; if (t._mset) { delete t._mset; } else t.mask = Object.values(t.u).concat(Object.values(t.g)).reduce((a, b) => a | b, t.gobj); if (!isd) n.m = (n.m & ~0o070) | (t.mask << 3); };
        fix(n.acl, false); if (n.acl.d) fix(n.acl.d, true);
        if (!Object.keys(n.acl.u).length && !Object.keys(n.acl.g).length && !n.acl.d) { n.m = (n.m & ~0o070) | (n.acl.gobj << 3); delete n.acl; }
      } } }
  return code;
};

// ===================================================================== journald
const PRIO = ['emerg', 'alert', 'crit', 'err', 'warning', 'notice', 'info', 'debug'];
const logPid = (H, ident) => { const p = (H.procs || []).find(x => x.comm === ident || (x.cmd || '').split(' ')[0].endsWith('/' + ident)); return p ? p.pid : ident === 'sudo' ? H.nextPid++ : H.nextPid - 1; };
function jlog(L, H, ident, msg, prio = 6, o = {}) { if (L.mute) return; H.journal.push({ t: o.t || L.now, ident, pid: o.pid != null ? o.pid : (ident === 'systemd' ? 1 : ident === 'kernel' ? null : logPid(H, ident)), msg, prio, unit: o.unit || null, cat: o.cat || null }); if (H.journal.length > 4000) H.journal.splice(0, H.journal.length - 4000); }
X.jlog = jlog;
const CAT = {
  failed: (u, r) => `Subject: Unit failed\nDefined-By: systemd\nSupport: SUPPORT\n\nThe unit ${u} has entered the 'failed' state with result '${r}'.`,
  startFailed: (u, j) => `Subject: A start job for unit ${u} has failed\nDefined-By: systemd\nSupport: SUPPORT\n\nA start job for unit ${u} has finished with a failure.\n\nThe job identifier is ${j} and the job result is failed.`,
  started: (u, j) => `Subject: A start job for unit ${u} has finished successfully\nDefined-By: systemd\nSupport: SUPPORT\n\nA start job for unit ${u} has finished successfully.\n\nThe job identifier is ${j}.`,
  exited: (u, s) => `An ExecStart= process belonging to unit ${u} has exited.\n\nThe process' exit code is 'exited' and its exit status is ${s}.`,
};
const jfmt = (H, e, o = {}) => { const head = o.cat ? '' : `${fmt.jr(e.t)} ${H.name} ${e.ident}${e.pid != null ? `[${e.pid}]` : ''}: `; let s = o.cat ? e.msg : head + e.msg; if (o.x && e.cat) s += '\n' + e.cat.replace(/SUPPORT/g, H.os === 'ubuntu' ? 'http://www.ubuntu.com/support' : 'https://www.debian.org/support').split('\n').map(l => '░░ ' + l).join('\n'); return s; };
function parseSince(s, now) {
  if (!s) return null; const d0 = loc(now); const mid = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), d0.getUTCDate()) - TZ;
  if (s === 'today') return mid; if (s === 'yesterday') return mid - 864e5; if (s === 'now') return now; if (s === 'tomorrow') return mid + 864e5;
  let m = /^-?(\d+)\s*(s|sec|second|seconds|m|min|minutes?|h|hours?|d|days?)(\s+ago)?$/.exec(s.trim()); if (m) { const u = m[2][0] === 's' ? 1e3 : m[2][0] === 'm' ? 6e4 : m[2][0] === 'h' ? 36e5 : 864e5; return now - m[1] * u; }
  m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s.trim()); if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) - TZ;
  m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s.trim()); if (m) return mid + (+m[1] * 3600 + +m[2] * 60 + +(m[3] || 0)) * 1000;
  return NaN;
}
X.parseSince = parseSince;
function canReadJournal(H, user) { if (user === 'root') return true; const gs = gids(H, user).map(g => gname(H, g)); return gs.includes('adm') || gs.includes('systemd-journal') || gs.includes('wheel'); }
C.journalctl = (c, args) => {
  const H = c.H; let units = [], prio = null, since = null, until = null, n = null, x = false, f = false, e = false, rev = false, grep = null, tags = [], kern = false, cat = false, quiet = false;
  for (let i = 0; i < args.length; i++) { let a = args[i]; const val = () => { if (a.includes('=')) return a.slice(a.indexOf('=') + 1); return args[++i]; };
    if (/^-[a-zA-Z]{2,}$/.test(a) && !/^-[nupStUg]$/.test(a)) { const fl = a.slice(1); let consumed = false; for (const ch of fl) { if (ch === 'x') x = true; else if (ch === 'e') e = true; else if (ch === 'f') f = true; else if (ch === 'r') rev = true; else if (ch === 'k') kern = true; else if (ch === 'q') quiet = true; else if (ch === 'b') {} else if (ch === 'u') { units.push(args[++i]); consumed = true; } else if (ch === 'n') { n = +args[++i]; consumed = true; } else if (ch === 'p') { prio = args[++i]; consumed = true; } } void consumed; continue; }
    if (a === '-u' || a.startsWith('--unit')) units.push(val()); else if (a === '-p' || a.startsWith('--priority')) prio = val(); else if (a === '-S' || a.startsWith('--since')) since = val(); else if (a === '-U' || a.startsWith('--until')) until = val(); else if (a === '-n' || a.startsWith('--lines')) n = +val(); else if (a === '-x' || a === '--catalog') x = true; else if (a === '-e' || a === '--pager-end') e = true; else if (a === '-f' || a === '--follow') f = true; else if (a === '-r' || a === '--reverse') rev = true; else if (a === '-g' || a.startsWith('--grep')) grep = val(); else if (a === '-t' || a.startsWith('--identifier')) tags.push(val()); else if (a === '-k' || a === '--dmesg') kern = true; else if (a === '-b' || a === '--boot' || a === '--no-pager' || a === '--no-hostname' || a === '-a') {} else if (a === '-o') { cat = args[++i] === 'cat'; } else if (a === '-q' || a === '--quiet') quiet = true;
    else if (a === '--disk-usage') { if (!canReadJournal(H, c.user)) { c.err('Hint: You are currently not seeing messages from other users and the system.\n'); } const sz = journalSize(H); c.out(`Archived and active journals take up ${fmt.hsize(sz).replace(/([KMG])$/, '.0$1').replace(/\.(\d)\.0/, '.$1')} in the file system.\n`); return 0; }
    else if (a.startsWith('--vacuum-size') || a.startsWith('--vacuum-time')) { if (!isRoot(c)) { c.err('Failed to vacuum: Permission denied\n'); return 1; } const v = val(); const lim = a.startsWith('--vacuum-size') ? parseSize(v) : null; let freed = 0; const arch = Object.keys(H.fs).filter(k => /^\/var\/log\/journal\/[^/]+\/system@.*\.journal$|user-1000@.*\.journal$/.test(k)).sort(); for (const k of arch) { if (lim != null && journalSize(H) <= lim) break; c.out(`Deleted archived journal ${k} (${fmt.hsize(fsz(H.fs[k]))}).\n`); freed += fsz(H.fs[k]); delete H.fs[k]; } c.out(`Vacuuming done, freed ${fmt.hsize(freed)} of archived journals from /var/log/journal/${H.machineId}.\n`); return 0; }
    else if (a === '--list-boots') { c.out(`IDX BOOT ID                          FIRST ENTRY                 LAST ENTRY\n  0 ${hex(H.name + 'boot', 32)} ${fmt.sys(H.boot)} ${fmt.sys(c.L.now)}\n`); return 0; }
    else if (a === '--verify') { c.out('PASS: /var/log/journal/' + H.machineId + '/system.journal\n'); return 0; }
    else if (a.startsWith('-')) { c.err(`journalctl: unrecognized option '${a}'\n`); return 1; } }
  let E = H.journal.slice();
  const full = canReadJournal(H, c.user);
  if (!full) { const u = pw(H, c.user); E = E.filter(e => e.uid === (u && u.uid)); }
  const ns = units.map(u => /\.(service|timer|socket|target|mount)$/.test(u) ? u : u + '.service');
  if (ns.length) E = E.filter(e => ns.some(u => e.unit === u || (globRe(u).test(e.unit || '') && /[*?]/.test(u))));
  if (kern) E = E.filter(e => e.ident === 'kernel');
  if (tags.length) E = E.filter(e => tags.includes(e.ident));
  if (prio != null) { const pr = s => { const k = PRIO.indexOf(s); return k >= 0 ? k : +s; }; const [a, b] = prio.split('..'); const lo = b != null ? pr(a) : 0, hi = b != null ? pr(b) : pr(a); E = E.filter(e => e.prio >= Math.min(lo, hi) && e.prio <= Math.max(lo, hi)); }
  if (since) { const t = parseSince(since, c.L.now); if (isNaN(t)) { c.err(`Failed to parse timestamp: ${since}\n`); return 1; } E = E.filter(e => e.t >= t); }
  if (until) { const t = parseSince(until, c.L.now); if (isNaN(t)) { c.err(`Failed to parse timestamp: ${until}\n`); return 1; } E = E.filter(e => e.t <= t); }
  if (grep) { const re = new RegExp(grep, /[A-Z]/.test(grep) ? '' : 'i'); E = E.filter(e => re.test(e.msg)); }
  if (n != null) E = E.slice(-n); else if (f) E = E.slice(-10); else if (e) E = E.slice(-1000);
  if (rev) E.reverse();
  c.L.st.journal = (c.L.st.journal || []); c.L.st.journal.push({ host: H.name, units: ns, prio, user: c.user, n: E.length });
  if (!full && !quiet) c.out('Hint: You are currently not seeing messages from other users and the system.\n      Users in groups \'adm\', \'systemd-journal\' can see all messages.\n      Pass -q to turn off this notice.\n');
  if (!E.length) { c.out('-- No entries --\n'); return 0; }
  c.out(E.map(en => jfmt(H, en, { x, cat })).join('\n') + '\n');
  if (f) c.err('(simulation : journalctl -f s\'arrête ici. Sur un vrai serveur, il attend les nouvelles lignes jusqu\'à Ctrl+C.)\n');
  return 0;
};
const journalSize = H => Object.keys(H.fs).filter(k => k.startsWith('/var/log/journal/')).reduce((s, k) => s + (H.fs[k].t === 'f' ? fsz(H.fs[k]) : 0), 0);
C.logger = (c, args) => { const o = opts(args, 'tp'); const msg = o.args.join(' ') || (c.inp || '').trim(); const pr = o.v.p ? PRIO.indexOf(o.v.p.split('.').pop()) : 5; jlog(c.L, c.H, o.v.t || c.user, msg, pr < 0 ? 5 : pr, { uid: (pw(c.H, c.user) || {}).uid }); const last = c.H.journal[c.H.journal.length - 1]; last.uid = (pw(c.H, c.user) || {}).uid; return 0; };
C.dmesg = (c) => { if (!isRoot(c)) { c.err('dmesg: read kernel buffer failed: Operation not permitted\n'); return 1; } const E = c.H.journal.filter(e => e.ident === 'kernel'); c.out(E.map(e => `[${lpad(((e.t - c.H.boot) / 1000).toFixed(6), 12)}] ${e.msg}`).join('\n') + '\n'); return 0; };

// ===================================================================== unités systemd
const UNITDIRS = ['/etc/systemd/system', '/run/systemd/system', '/usr/lib/systemd/system'];
const unitName = s => /\.(service|timer|socket|target|mount|path|slice)$/.test(s) ? s : s + '.service';
function unitPath(H, name) { for (const d of UNITDIRS) { const p = d + '/' + name; const n = node(H, p); if (n && n.t === 'f') { if (n.t === 'l' && n.to === '/dev/null') return null; return p; } const ln = H.fs[p]; if (ln && ln.t === 'l' && ln.to === '/dev/null') return '/dev/null'; } return null; }
function iniParse(txt) { const o = {}; let sec = ''; for (let l of (txt || '').split('\n')) { l = l.trim(); if (!l || l[0] === '#' || l[0] === ';') continue; const m = /^\[(.+)\]$/.exec(l); if (m) { sec = m[1]; o[sec] = o[sec] || {}; continue; } const e = l.indexOf('='); if (e < 0) { (o[sec] = o[sec] || {}).__bad = (o[sec].__bad || []).concat(l); continue; } const k = l.slice(0, e).trim(), v = l.slice(e + 1).trim(); o[sec] = o[sec] || {}; if (o[sec][k] != null && /^(ExecStart|ExecStartPre|ExecStartPost|Environment|OnCalendar|After|Wants|Requires)$/.test(k)) o[sec][k] = [].concat(o[sec][k], v); else o[sec][k] = v; } return o; }
X.iniParse = iniParse;
// contenu effectif d'une unité (fichier + drop-ins)
function unitText(H, name) { const p = unitPath(H, name); if (!p || p === '/dev/null') return null; let t = H.fs[real(H, p)].c || ''; const dd = '/etc/systemd/system/' + name + '.d'; for (const k of Object.keys(H.fs).filter(k => k.startsWith(dd + '/') && k.endsWith('.conf')).sort()) t += '\n' + H.fs[k].c; return t; }
function unitFiles(H) { const s = new Set(); for (const d of UNITDIRS) for (const k of kids(H, d)) if (/\.(service|timer|socket|target)$/.test(k) && H.fs[d + '/' + k].t !== 'd') s.add(k); return [...s].sort(); }
const svcOf = (H, name) => H.svc[name] || (H.svc[name] = { active: 'inactive', sub: 'dead', since: null });
function isEnabled(H, name) {
  const t = unitText(H, name); if (unitPath(H, name) === '/dev/null') return 'masked'; if (t == null) return null;
  const ini = iniParse(t); const wb = ini.Install && ini.Install.WantedBy; if (!wb) { if (/\.socket$|\.timer$/.test(name)) return 'disabled'; return 'static'; }
  for (const tg of [].concat(wb)) for (const w of tg.split(/\s+/)) if (H.fs[`/etc/systemd/system/${w}.wants/${name}`]) return 'enabled';
  return 'disabled';
}
X.isEnabled = isEnabled;
const unitChanged = (H, name) => { const s = H.svc[name]; const t = unitText(H, name); return s && s.loaded != null && t != null && s.loaded !== t; };
const reloadWarn = (c, name) => unitChanged(c.H, name) ? `Warning: The unit file, source configuration file or drop-ins of ${name} changed on disk. Run 'systemctl daemon-reload' to reload units.\n` : '';
const newPid = H => H.nextPid++;
const jobId = L => (L.job = (L.job || 1480) + 1);
function killUnitProcs(H, name) { H.procs = H.procs.filter(p => p.svc !== name); H.held = (H.held || []).filter(h => H.procs.some(p => p.pid === h.pid)); }
// démarrage d'une unité : renvoie { ok, msg? }
function startUnit(L, H, name, o = {}) {
  const t = H.svc[name] && H.svc[name].loaded != null ? H.svc[name].loaded : unitText(H, name);
  const s = svcOf(H, name); if (s.loaded == null) s.loaded = unitText(H, name);
  const ini = iniParse(t); const sv = ini.Service || {}; const desc = (ini.Unit && ini.Unit.Description) || name; const job = jobId(L);
  const sys = (m, p = 6, extra = {}) => jlog(L, H, 'systemd', m, p, Object.assign({ unit: name, pid: 1 }, extra));
  if (/\.timer$/.test(name)) { s.active = 'active'; s.sub = 'waiting'; s.since = L.now; sys(`Started ${name} - ${desc}.`, 6, { cat: CAT.started(name, job) }); return { ok: true }; }
  if (/\.target$/.test(name)) { s.active = 'active'; s.sub = 'active'; s.since = L.now; return { ok: true }; }
  if (s.active === 'active' && !o.restart) return { ok: true };
  sys(`Starting ${name} - ${desc}...`, 6);
  const kind = KINDS[name] || KINDS.generic;
  const r = kind.start(L, H, name, ini, o);
  s.invocation = hex(name + L.now, 32); s.lastStart = L.now; s.result = null;
  if (r.ok) {
    s.active = 'active'; s.sub = r.sub || 'running'; s.since = L.now; s.mainPid = r.pid || null; s.exec = r.exec || null; s.failSince = null;
    sys(`Started ${name} - ${desc}.`, 6, { cat: CAT.started(name, job) });
    if (r.sub === 'dead') { s.active = 'inactive'; sys(`${name}: Deactivated successfully.`, 6); }
    return { ok: true };
  }
  s.active = 'failed'; s.sub = 'failed'; s.since = L.now; s.result = r.result || 'exit-code'; s.mainPid = null; s.exec = r.exec || null; s.failSince = L.now;
  if (r.restarts) { for (let k = 1; k <= 5; k++) { sys(`${name}: Scheduled restart job, restart counter is at ${k}.`, 6); } sys(`${name}: Start request repeated too quickly.`, 4); }
  if (r.code) sys(`${name}: ${r.control ? 'Control process' : 'Main process'} exited, code=exited, status=${r.code}`, r.code.startsWith('0') ? 6 : 5, { cat: CAT.exited(name, r.code) });
  sys(`${name}: Failed with result '${s.result}'.`, 4, { cat: CAT.failed(name, s.result) });
  sys(`Failed to start ${name} - ${desc}.`, 3, { cat: CAT.startFailed(name, job) });
  return { ok: false, control: r.control, result: s.result, silent: r.silent };
}
function stopUnit(L, H, name) { const s = svcOf(H, name); const ini = iniParse(s.loaded || unitText(H, name)); const desc = (ini.Unit && ini.Unit.Description) || name; if (s.active === 'inactive') return; jlog(L, H, 'systemd', `Stopping ${name} - ${desc}...`, 6, { unit: name, pid: 1 }); const k = KINDS[name]; if (k && k.stop) k.stop(L, H, name); killUnitProcs(H, name); s.active = 'inactive'; s.sub = 'dead'; s.since = L.now; s.mainPid = null; jlog(L, H, 'systemd', `${name}: Deactivated successfully.`, 6, { unit: name, pid: 1 }); jlog(L, H, 'systemd', `Stopped ${name} - ${desc}.`, 6, { unit: name, pid: 1 }); }
X.startUnit = startUnit; X.stopUnit = stopUnit;
// ports écoutés par d'autres processus
const portBusy = (H, port, except) => H.procs.find(p => p.svc !== except && (p.ports || []).some(x => x.port === port && x.proto === 'tcp'));
const VSZ = { systemd: 22068, 'systemd-journal': 41352, 'systemd-logind': 18592, 'systemd-timesyn': 91024, cron: 6672, sshd: 11804, nginx: 13660, gunicorn: 34120, 'aurora-backup': 7880 };
const vszOf = p => p.vsz && p.vsz !== 20000 ? p.vsz : Math.max(p.rss + 2400, VSZ[p.comm] || p.rss * 2 + 9000); // ancien instantané : vsz 20000 partout
const mkProc = (H, o) => { const p = Object.assign({ pid: newPid(H), ppid: 1, user: 'root', cpu: 0, mem: 0.1, rss: 4000, vsz: null, stat: 'Ss', start: H.L ? H.L.now : 0, tty: '?', nice: 0 }, o); H.procs.push(p); return p; };
X.mkProc = mkProc;
// ---------------------------------------------------------------- comportements des services
const KINDS = {};
X.KINDS = KINDS;
KINDS.generic = {
  start(L, H, name, ini) {
    const sv = ini.Service || {}; const ty = sv.Type || 'simple'; const exs = [].concat(sv.ExecStart || []); if (!exs.length) { jlog(L, H, 'systemd', `${name}: Service has no ExecStart=, ExecStop=, or SuccessAction=. Refusing.`, 3, { unit: name, pid: 1 }); return { ok: false, result: 'resources' }; }
    const user = sv.User || 'root';
    if (sv.WorkingDirectory && !node(H, sv.WorkingDirectory.replace(/^-/, ''))) { const pid = H.nextPid++; jlog(L, H, '(' + name.split('.')[0].slice(0, 15) + ')', `${name}: Changing to the requested working directory failed: No such file or directory`, 3, { unit: name, pid }); jlog(L, H, '(' + name.split('.')[0].slice(0, 15) + ')', `${name}: Failed at step CHDIR spawning ${exs[0].split(/\s+/)[0]}: No such file or directory`, 3, { unit: name, pid }); return { ok: false, code: '200/CHDIR', restarts: /always|on-failure/.test(sv.Restart || '') }; }
    if (sv.EnvironmentFile) { const ef = sv.EnvironmentFile; if (!ef.startsWith('-') && !node(H, ef)) { jlog(L, H, 'systemd', `${name}: Failed to load environment files: No such file or directory`, 3, { unit: name, pid: 1 }); jlog(L, H, 'systemd', `${name}: Failed to spawn 'start' task: No such file or directory`, 3, { unit: name, pid: 1 }); return { ok: false, result: 'resources' }; } }
    let code = 0, lastExe = '';
    for (const ex of exs) { const parts = ex.replace(/^[-@+!]+/, '').split(/\s+/); const exe = parts[0]; lastExe = exe; const n = node(H, exe);
      if (!exe.startsWith('/')) { jlog(L, H, 'systemd', `/etc/systemd/system/${name}:${(unitText(H, name) || '').split('\n').findIndex(l => /^ExecStart=/.test(l)) + 1}: Neither a valid executable name nor an absolute path: ${exe}`, 3, { unit: name, pid: 1 }); return { ok: false, result: 'resources' }; }
      if (!n || !can(H, user, real(H, exe), 'x')) { const pid = H.nextPid++; jlog(L, H, '(' + basename(exe).slice(0, 13) + ')', `${name}: Unable to locate executable '${exe}': ${n ? 'Permission denied' : 'No such file or directory'}`, 3, { unit: name, pid }); jlog(L, H, '(' + basename(exe).slice(0, 13) + ')', `${name}: Failed at step EXEC spawning ${exe}: ${n ? 'Permission denied' : 'No such file or directory'}`, 3, { unit: name, pid }); return { ok: false, code: '203/EXEC', restarts: /always|on-failure/.test(sv.Restart || '') }; }
      if (H.fs[real(H, exe)].bin) continue;
      // script : exécuté pour de vrai par l'interpréteur
      let out = ''; const pid = H.nextPid++; const ident = basename(exe);
      const ctx = { L, H, S: null, user, cwd: sv.WorkingDirectory || (user === 'root' ? '/' : (pw(H, user) || {}).home || '/'), vars: { HOME: user === 'root' ? '/root' : (pw(H, user) || {}).home, USER: user, PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin' }, args: [exe, ...parts.slice(1)], funcs: {}, last: 0, umask: 0o022 };
      const io = { out: t => { out += t; }, err: t => { out += t; } };
      const c = mkc(ctx, io, [exe], {});
      code = runScript(c, real(H, exe), parts.slice(1), exe);
      for (const l of lines(out)) jlog(L, H, ident, l, 6, { unit: name, pid });
      if (code !== 0) return { ok: false, code: `${code}/${code === 1 ? 'FAILURE' : code === 2 ? 'INVALIDARGUMENT' : code === 126 ? 'NOPERMISSION' : code === 127 ? 'NOTINSTALLED' : 'n/a'}`, exec: { pid, exe: ex, code }, result: 'exit-code' };
      L.st.ran = L.st.ran || []; L.st.ran.push({ host: H.name, unit: name, t: L.now, code });
    }
    if (ty === 'oneshot') return { ok: true, sub: sv.RemainAfterExit === 'yes' ? 'exited' : 'dead', exec: { exe: exs[0], code: 0 } };
    const p = mkProc(H, { user, cmd: exs[0], comm: basename(lastExe), svc: name }); return { ok: true, pid: p.pid };
  },
};
const simpleKind = (comm, cmd, extra = {}) => ({ start(L, H, name) { const p = mkProc(H, Object.assign({ cmd, comm, svc: name }, extra)); return { ok: true, pid: p.pid }; } });
KINDS['cron.service'] = simpleKind('cron', '/usr/sbin/cron -f');
KINDS['systemd-journald.service'] = simpleKind('systemd-journal', '/usr/lib/systemd/systemd-journald', { mem: 0.6, rss: 24000 });
KINDS['systemd-logind.service'] = simpleKind('systemd-logind', '/usr/lib/systemd/systemd-logind');
KINDS['systemd-timesyncd.service'] = simpleKind('systemd-timesyn', '/usr/lib/systemd/systemd-timesyncd', { user: 'systemd-timesync' });
KINDS['dbus.service'] = simpleKind('dbus-daemon', '/usr/bin/dbus-daemon --system --address=systemd: --nofork --nopidfile --systemd-activation --syslog-only', { user: 'messagebus' });
KINDS['snmpd.service'] = { start(L, H, name) { const p = mkProc(H, { cmd: '/usr/sbin/snmpd -LOw -u Debian-snmp -g Debian-snmp -I -smux mteTrigger mteTriggerConf -f -p /run/snmpd.pid', comm: 'snmpd', user: 'Debian-snmp', svc: name, ports: [{ proto: 'udp', addr: '0.0.0.0', port: 161 }] }); return { ok: true, pid: p.pid }; } };
KINDS['centengine.service'] = simpleKind('centengine', '/usr/sbin/centengine /etc/centreon-engine/centengine.cfg', { user: 'centreon-engine', mem: 1.4, rss: 56000 });
KINDS['gorgoned.service'] = simpleKind('gorgone-proxy', '/usr/bin/perl /usr/bin/gorgoned --config=/etc/centreon-gorgone/config.yaml --logfile=/var/log/centreon-gorgone/gorgoned.log --severity=error', { user: 'centreon-gorgone', mem: 2.1, rss: 82000 });
KINDS['networking.service'] = { start() { return { ok: true, sub: 'exited' }; } };
KINDS['ufw.service'] = { start() { return { ok: true, sub: 'exited' }; } };
KINDS['logrotate.service'] = { start(L, H, name) { const out = []; const c = mkc({ L, H, S: null, user: 'root', cwd: '/', vars: {}, args: [], funcs: {}, last: 0 }, { out: t => out.push(t), err: t => out.push(t) }, ['logrotate'], {}); const code = C.logrotate(c, ['/etc/logrotate.conf']); for (const l of lines(out.join(''))) jlog(L, H, 'logrotate', l, 3, { unit: name }); return code ? { ok: false, code: '1/FAILURE', result: 'exit-code' } : { ok: true, sub: 'dead' }; } };
KINDS['nftables.service'] = { start(L, H, name) { const r = nftLoadFile(L, H, '/etc/nftables.conf'); if (r.err) { for (const l of lines(r.err)) jlog(L, H, 'nft', l, 3, { unit: name }); return { ok: false, code: '1/FAILURE', control: false, result: 'exit-code' }; } return { ok: true, sub: 'exited' }; }, stop(L, H) { H.nft = null; afterFw(L, H); } };
KINDS['ssh.service'] = {
  start(L, H, name) {
    const t = sshdTest(H); if (t.err) { for (const l of lines(t.err)) jlog(L, H, 'sshd', l, 3, { unit: name }); return { ok: false, code: '255/EXCEPTION', control: true, result: 'exit-code' }; }
    const eff = sshdEff(H); const ports = eff.port.map(p => ({ proto: 'tcp', addr: '0.0.0.0', port: +p }));
    for (const pt of ports) { const b = portBusy(H, pt.port, name); if (b) { jlog(L, H, 'sshd', `error: Bind to port ${pt.port} on 0.0.0.0 failed: Address already in use.`, 3, { unit: name }); jlog(L, H, 'sshd', 'fatal: Cannot bind any address.', 2, { unit: name }); return { ok: false, code: '255/EXCEPTION', result: 'exit-code' }; } }
    const p = mkProc(H, { cmd: 'sshd: /usr/sbin/sshd -D [listener] 0 of 10-100 startups', comm: 'sshd', svc: name, ports, mem: 0.2, rss: 9000 });
    H.sshdRun = clone(eff); ports.forEach(pt => jlog(L, H, 'sshd', `Server listening on 0.0.0.0 port ${pt.port}.`, 6, { unit: name, pid: p.pid })); ports.forEach(pt => jlog(L, H, 'sshd', `Server listening on :: port ${pt.port}.`, 6, { unit: name, pid: p.pid }));
    return { ok: true, pid: p.pid };
  },
  reload(L, H, name) { const t = sshdTest(H); if (t.err) return { ok: false, err: t.err }; H.sshdRun = clone(sshdEff(H)); const p = H.procs.find(x => x.svc === name); jlog(L, H, 'sshd', 'Received SIGHUP; restarting.', 6, { unit: name, pid: p && p.pid }); return { ok: true }; },
};
KINDS['nginx.service'] = {
  start(L, H, name) {
    const t = nginxTest(H); const pre = H.nextPid++;
    if (t.err) { for (const l of t.err) jlog(L, H, 'nginx', l, 3, { unit: name, pid: pre }); jlog(L, H, 'nginx', 'nginx: configuration file /etc/nginx/nginx.conf test failed', 3, { unit: name, pid: pre }); return { ok: false, code: '1/FAILURE', control: true, result: 'exit-code', exec: { pre, fail: true } }; }
    for (const pt of t.listen) { const b = portBusy(H, pt, name); if (b) { const pid = H.nextPid++; for (let k = 0; k < 5; k++) jlog(L, H, 'nginx', `nginx: [emerg] bind() to 0.0.0.0:${pt} failed (98: Address already in use)`, 3, { unit: name, pid }); jlog(L, H, 'nginx', 'nginx: [emerg] still could not bind()', 3, { unit: name, pid }); return { ok: false, code: '1/FAILURE', control: true, result: 'exit-code', exec: { pre, start: pid, fail: true } }; } }
    const ports = t.listen.map(p => ({ proto: 'tcp', addr: '0.0.0.0', port: p })); const st = H.nextPid++;
    const m = mkProc(H, { cmd: 'nginx: master process /usr/sbin/nginx -g daemon on; master_process on;', comm: 'nginx', svc: name, ports, holds: ['/var/log/nginx/access.log', '/var/log/nginx/error.log'], mem: 0.1, rss: 2100 });
    [1, 2].forEach(() => mkProc(H, { ppid: m.pid, user: 'www-data', cmd: 'nginx: worker process', comm: 'nginx', svc: name, stat: 'S', mem: 0.2, rss: 6800, holds: ['/var/log/nginx/access.log', '/var/log/nginx/error.log'] }));
    return { ok: true, pid: m.pid, exec: { pre, start: st } };
  },
  reload(L, H, name) { const t = nginxTest(H); if (t.err) return { ok: false, err: t.err.join('\n') }; return { ok: true }; },
};
KINDS['aurora-api.service'] = {
  start(L, H, name, ini) {
    const g = KINDS.generic; const sv = ini.Service || {};
    // contrôles systemd (CHDIR, EXEC, EnvironmentFile) communs
    const exe = String([].concat(sv.ExecStart || [''])[0]).split(/\s+/)[0];
    if (sv.WorkingDirectory && !node(H, sv.WorkingDirectory)) return g.start(L, H, name, ini);
    if (!node(H, exe) || (sv.EnvironmentFile && !node(H, sv.EnvironmentFile.replace(/^-/, '')))) return g.start(L, H, name, ini);
    const env = envFile(H, (sv.EnvironmentFile || '').replace(/^-/, ''));
    const pid = H.nextPid++; const lg = (m, p = 6) => jlog(L, H, 'gunicorn', m, p, { unit: name, pid });
    lg(`[${fmt.isot(L.now)} +0100] [${pid}] [INFO] Starting gunicorn 23.0.0`);
    const port = +(/--bind\s+\S+:(\d+)/.exec([].concat(sv.ExecStart)[0]) || [0, 8080])[1];
    if (portBusy(H, port, name)) { lg(`[${fmt.isot(L.now)} +0100] [${pid}] [ERROR] Connection in use: ('127.0.0.1', ${port})`, 3); lg(`[${fmt.isot(L.now)} +0100] [${pid}] [ERROR] Retrying in 1 second.`, 3); return { ok: false, code: '1/FAILURE', restarts: true }; }
    lg(`[${fmt.isot(L.now)} +0100] [${pid}] [INFO] Listening at: http://127.0.0.1:${port} (${pid})`);
    const dbh = env.DB_HOST || 'db01.aurora-sport.fr'; const res = resolve(L, H, dbh);
    const db = !!res && res.ip === '10.20.10.40';
    if (!res) { lg(`psycopg.OperationalError: [Errno -3] Temporary failure in name resolution: '${dbh}'`, 3); lg(`[${fmt.isot(L.now)} +0100] [${pid + 1}] [ERROR] Exception in worker process`, 3); lg(`[${fmt.isot(L.now)} +0100] [${pid}] [ERROR] Worker (pid:${pid + 1}) exited with code 3`, 3); lg(`[${fmt.isot(L.now)} +0100] [${pid}] [ERROR] Shutting down: Master`, 3); lg(`[${fmt.isot(L.now)} +0100] [${pid}] [ERROR] Reason: Worker failed to boot.`, 3); H.nextPid++; return { ok: false, code: '3/NOTIMPLEMENTED', restarts: true }; }
    if (!db) { lg(`psycopg.OperationalError: connection failed: connection to server at "${res.ip}", port 5432 failed: No route to host`, 3); lg('\tIs the server running on that host and accepting TCP/IP connections?', 3); lg(`[${fmt.isot(L.now)} +0100] [${pid + 1}] [ERROR] Exception in worker process`, 3); lg(`[${fmt.isot(L.now)} +0100] [${pid}] [ERROR] Worker (pid:${pid + 1}) exited with code 3`, 3); lg(`[${fmt.isot(L.now)} +0100] [${pid}] [ERROR] Reason: Worker failed to boot.`, 3); H.nextPid++; return { ok: false, code: '3/NOTIMPLEMENTED', restarts: true }; }
    const holds = ['/var/log/aurora-api/app.log']; if ((env.LOG_LEVEL || '').toLowerCase() === 'debug') holds.push('/var/log/aurora-api/debug.log');
    for (const h of holds) if (!H.fs[h] && H.fs['/var/log/aurora-api']) H.fs[h] = { t: 'f', m: 0o640, u: (pw(H, 'aurora-api') || { uid: 0 }).uid, g: (gr(H, 'adm') || { gid: 4 }).gid, c: '', mt: L.now };
    H.nextPid--; const m = mkProc(H, { user: 'aurora-api', cmd: `/opt/aurora-api/venv/bin/python3 /opt/aurora-api/venv/bin/gunicorn --workers 3 --bind 127.0.0.1:${port} aurora.wsgi:app`, comm: 'gunicorn', svc: name, ports: [{ proto: 'tcp', addr: '127.0.0.1', port }], holds, mem: 1.9, rss: 76000 });
    [1, 2, 3].forEach(k => mkProc(H, { ppid: m.pid, user: 'aurora-api', cmd: m.cmd, comm: 'gunicorn', svc: name, stat: 'S', holds, mem: 2.4, rss: 96000 }));
    [1, 2, 3].forEach(k => lg(`[${fmt.isot(L.now)} +0100] [${m.pid + k}] [INFO] Booting worker with pid: ${m.pid + k}`));
    return { ok: true, pid: m.pid };
  },
};
const envFile = (H, p) => { const o = {}; const n = p && node(H, p); if (!n) return o; for (const l of lines(n.c || '')) { const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(l); if (m) o[m[1]] = m[2].replace(/^["']|["']$/g, ''); } return o; };

// ===================================================================== systemctl
const DOT = s => s.active === 'active' ? '●' : s.active === 'failed' ? '×' : s.active === 'reloading' ? '↻' : '○';
function upStr(up) { const d = Math.floor(up / 864e5), hh = Math.floor(up % 864e5 / 36e5), mm = Math.floor(up % 36e5 / 6e4); return `${d ? d + ' day' + (d > 1 ? 's' : '') + ', ' : ''}${lpad(hh, 2)}:${p2(mm)}`; }
function tzOff(t) { const y = new Date(t).getUTCFullYear(); const lastSun = m => { const e = new Date(Date.UTC(y, m + 1, 0)); return Date.UTC(y, m, e.getUTCDate() - e.getUTCDay(), 1); }; return t >= lastSun(2) && t < lastSun(9) ? '+0200' : '+0100'; } // heure d'été de Paris
function dur(ms) { const s = Math.max(0, Math.floor(ms / 1000)); const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60; return [d ? d + (d > 1 ? ' days' : ' day') : '', h ? h + 'h' : '', m ? m + 'min' : '', !d && !h && ss ? ss + 's' : ''].filter(Boolean).join(' ') || '0s'; }
function statusText(c, name, withLog = true) {
  const H = c.H, L = c.L; const p = unitPath(H, name);
  if (p === '/dev/null') return `○ ${name}\n     Loaded: masked (Reason: Unit ${name} is masked.)\n     Active: inactive (dead)\n`;
  const t = unitText(H, name); const s = svcOf(H, name); if (s.loaded == null && t != null) s.loaded = t;
  const ini = iniParse(s.loaded || t); const desc = (ini.Unit && ini.Unit.Description) || name; const en = isEnabled(H, name);
  const preset = /^(nginx|ssh|cron|aurora-api|nftables|snmpd|centengine|gorgoned|ufw|logrotate)/.test(name) ? 'enabled' : 'enabled';
  let o = `${DOT(s)} ${name} - ${desc}\n     Loaded: loaded (${p}; ${en}; preset: ${preset})\n`;
  const drop = Object.keys(H.fs).filter(k => k.startsWith('/etc/systemd/system/' + name + '.d/') && k.endsWith('.conf')).map(k => basename(k)); if (drop.length) o += `    Drop-In: /etc/systemd/system/${name}.d\n             └─${drop.join(', ')}\n`;
  const ago = s.since ? `; ${fmt.ago(L.now - s.since)}` : '';
  if (s.active === 'active') o += `     Active: active (${s.sub}) since ${fmt.sys(s.since)}${ago}\n`;
  else if (s.active === 'failed') o += `     Active: failed (Result: ${s.result}) since ${fmt.sys(s.since)}${ago}\n`;
  else o += `     Active: inactive (dead)${s.since ? ` since ${fmt.sys(s.since)}${ago}` : ''}\n`;
  if (/\.timer$/.test(name) && s.active === 'active') { const nx = nextElapse(ini.Timer || {}, L.now); if (nx) o += `    Trigger: ${fmt.sys(nx)}; ${dur(nx - L.now)} left\n`; o += `   Triggers: ● ${(ini.Timer && ini.Timer.Unit) || name.replace(/\.timer$/, '.service')}\n`; }
  if (s.invocation && s.active !== 'inactive') o += ` Invocation: ${s.invocation}\n`;
  if (ini.Unit && ini.Unit.Documentation) o += `       Docs: ${ini.Unit.Documentation}\n`;
  const sv = ini.Service || {};
  if (name === 'nginx.service' && s.exec) { if (s.exec.pre) o += `    Process: ${s.exec.pre} ExecStartPre=/usr/sbin/nginx -t -q -g daemon on; master_process on; (code=exited, status=${s.exec.fail && !s.exec.start ? '1/FAILURE' : '0/SUCCESS'})\n`; if (s.exec.start) o += `    Process: ${s.exec.start} ExecStart=/usr/sbin/nginx -g daemon on; master_process on; (code=exited, status=${s.exec.fail ? '1/FAILURE' : '0/SUCCESS'})\n`; }
  else if (s.exec && s.exec.exe) o += `    Process: ${s.exec.pid || s.mainPid || 0} ExecStart=${s.exec.exe} (code=exited, status=${s.exec.code ? s.exec.code + '/FAILURE' : '0/SUCCESS'})\n`;
  if (s.active === 'active' && s.mainPid) { const ps = H.procs.filter(x => x.svc === name); const mp = H.procs.find(x => x.pid === s.mainPid);
    o += `   Main PID: ${s.mainPid} (${mp ? mp.comm : '?'})\n      Tasks: ${ps.length + (name === 'aurora-api.service' ? 2 : 0)} (limit: 4596)\n     Memory: ${(ps.reduce((a, x) => a + x.rss, 0) / 1024).toFixed(1)}M (peak: ${(ps.reduce((a, x) => a + x.rss, 0) / 1024 * 1.3).toFixed(1)}M)\n        CPU: ${40 + hash(name) % 900}ms\n     CGroup: /system.slice/${name}\n`;
    ps.forEach((x, k) => { o += `             ${k === ps.length - 1 ? '└─' : '├─'}${x.pid} ${/^[^\s/]+:/.test(x.cmd) ? `"${x.cmd}"` : x.cmd}\n`; }); }
  else if (s.active === 'failed') o += `        CPU: ${12 + hash(name) % 40}ms\n`;
  if (withLog) { const E = H.journal.filter(e => e.unit === name).slice(-10); if (E.length && canReadJournal(H, c.user)) o += '\n' + E.map(e => jfmt(H, e)).join('\n') + '\n'; }
  return o;
}
X.statusText = statusText;
function listUnits(c, args) {
  const H = c.H; const failed = args.includes('--failed') || args.includes('--state=failed'); const typ = (args.find(a => a.startsWith('--type=')) || '').slice(7) || (args.includes('-t') ? args[args.indexOf('-t') + 1] : '');
  let names = unitFiles(H).filter(n => !/@\.service$/.test(n)); names = names.filter(n => !typ || n.endsWith('.' + typ));
  let rows = names.map(n => { const s = svcOf(H, n); const ini = iniParse(s.loaded || unitText(H, n)); return { n, load: 'loaded', act: s.active, sub: s.sub, desc: (ini.Unit && ini.Unit.Description) || n }; });
  if (failed) rows = rows.filter(r => r.act === 'failed'); else if (!args.includes('--all') && !args.includes('-a')) rows = rows.filter(r => r.act !== 'inactive');
  const w = Math.max(10, ...rows.map(r => r.n.length + 2));
  let o = `  ${pad('UNIT', w)} LOAD   ACTIVE SUB     DESCRIPTION\n`;
  for (const r of rows) o += `${r.act === 'failed' ? '●' : ' '} ${pad(r.n, w)} ${pad(r.load, 6)} ${pad(r.act, 6)} ${pad(r.sub, 7)} ${r.desc}\n`;
  o += `\nLegend: LOAD   → Reflects whether the unit definition was properly loaded.\n        ACTIVE → The high-level unit activation state, i.e. generalization of SUB.\n        SUB    → The low-level unit activation state, values depend on unit type.\n\n${rows.length} loaded units listed.${failed ? '' : ' Pass --all to see loaded but inactive units, too.'}\nTo show all installed unit files use 'systemctl list-unit-files'.\n`;
  if (!rows.length && failed) o = `  UNIT LOAD ACTIVE SUB DESCRIPTION\n\n0 loaded units listed.\n`;
  return o;
}
C.systemctl = (c, args) => {
  const H = c.H, L = c.L; const flags = args.filter(a => a.startsWith('-')); let rest = args.filter(a => !a.startsWith('-'));
  if (args.includes('-t')) { const v = args[args.indexOf('-t') + 1]; rest = rest.filter(x => x !== v); }
  const verb = rest[0] || 'list-units'; const units = rest.slice(1).map(unitName); const now = flags.includes('--now'); const quiet = flags.includes('-q') || flags.includes('--quiet');
  const priv = ['start', 'stop', 'restart', 'reload', 'enable', 'disable', 'daemon-reload', 'mask', 'unmask', 'reset-failed', 'try-restart', 'reload-or-restart', 'kill', 'edit', 'set-default', 'reboot', 'poweroff'];
  if (priv.includes(verb) && !isRoot(c)) { if (verb === 'daemon-reload') { c.err('Failed to reload daemon: Interactive authentication required.\n'); return 1; } if (verb === 'enable' || verb === 'disable') { c.err(`Failed to ${verb} unit: Interactive authentication required.\n`); return 1; } c.err(`Failed to ${verb.replace(/-/g, ' ')} ${units[0] || ''}: Interactive authentication required.\nSee system logs and 'systemctl status ${units[0] || ''}' for details.\n`); return 1; }
  const exists = u => unitText(H, u) != null || unitPath(H, u) === '/dev/null';
  L.st.sysctl = L.st.sysctl || []; L.st.sysctl.push({ host: H.name, verb, units, user: c.user });
  switch (verb) {
    case 'status': { if (!units.length) { const f = unitFiles(H).filter(n => svcOf(H, n).active === 'failed').length; c.out(`● ${H.name}\n    State: ${f ? 'degraded' : 'running'}\n    Units: ${unitFiles(H).length} loaded (incl. loaded aliases)\n     Jobs: 0 queued\n   Failed: ${f} units\n    Since: ${fmt.sys(H.boot)}; ${fmt.ago(L.now - H.boot)}\n  systemd: 257.9-1~deb13u1\n   CGroup: /\n`); return 0; }
      let code = 0; units.forEach((u, k) => { if (!exists(u)) { c.err(`Unit ${u} could not be found.\n`); code = 4; return; } c.out((k ? '\n' : '') + reloadWarn(c, u) + statusText(c, u)); const s = svcOf(H, u); if (s.active !== 'active') code = 3; }); return code; }
    case 'start': case 'restart': case 'try-restart': case 'reload-or-restart': {
      let code = 0;
      for (const u of units) { if (!exists(u)) { c.err(`Failed to ${verb === 'start' ? 'start' : 'restart'} ${u}: Unit ${u} not found.\n`); code = 5; continue; } if (unitPath(H, u) === '/dev/null') { c.err(`Failed to ${verb} ${u}: Unit ${u} is masked.\n`); code = 1; continue; }
        c.out(reloadWarn(c, u)); const s = svcOf(H, u); if (verb === 'try-restart' && s.active !== 'active') continue;
        if (verb !== 'start' && s.active === 'active') stopUnit(L, H, u); else if (s.active === 'failed') killUnitProcs(H, u);
        const r = startUnit(L, H, u, { restart: verb !== 'start' }); H.procs.filter(p => p.svc === u && !p.start).forEach(p => { p.start = L.now; });
        if (!r.ok) { if (r.result === 'resources') { c.err(`Job for ${u} failed because of unavailable resources or another system error.\nSee "systemctl status ${u}" and "journalctl -xeu ${u}" for details.\n`); code = 1; } else if (r.control) { c.err(`Job for ${u} failed because the control process exited with error code.\nSee "systemctl status ${u}" and "journalctl -xeu ${u}" for details.\n`); code = 1; } else if (/oneshot/.test((iniParse(unitText(H, u)).Service || {}).Type || '')) { c.err(`Job for ${u} failed because the control process exited with error code.\nSee "systemctl status ${u}" and "journalctl -xeu ${u}" for details.\n`); code = 1; } }
        afterFw(L, H);
      }
      return code; }
    case 'stop': { for (const u of units) { if (!exists(u)) { c.err(`Failed to stop ${u}: Unit ${u} not loaded.\n`); return 5; } c.out(reloadWarn(c, u)); stopUnit(L, H, u); afterFw(L, H); } return 0; }
    case 'reload': { for (const u of units) { const s = svcOf(H, u); if (s.active !== 'active') { c.err(`Failed to reload ${u}: Job type reload is not applicable for unit ${u}.\n`); return 1; } const k = KINDS[u]; if (!k || !k.reload) { c.err(`Failed to reload ${u}: Job type reload is not applicable for unit ${u}.\n`); return 1; } const r = k.reload(L, H, u); const desc = (iniParse(s.loaded).Unit || {}).Description || u; jlog(L, H, 'systemd', `Reloading ${u} - ${desc}...`, 6, { unit: u, pid: 1 }); if (!r.ok) { for (const l of lines(r.err)) jlog(L, H, u.split('.')[0] === 'ssh' ? 'sshd' : 'nginx', l, 3, { unit: u }); jlog(L, H, 'systemd', `${u}: Control process exited, code=exited, status=${u === 'ssh.service' ? '255/EXCEPTION' : '1/FAILURE'}`, 5, { unit: u, pid: 1 }); jlog(L, H, 'systemd', `Reload failed for ${u} - ${desc}.`, 3, { unit: u, pid: 1 }); c.err(`Job for ${u} failed because the control process exited with error code.\nSee "systemctl status ${u}" and "journalctl -xeu ${u}" for details.\n`); return 1; } jlog(L, H, 'systemd', `Reloaded ${u} - ${desc}.`, 6, { unit: u, pid: 1 }); L.st.reloads = (L.st.reloads || []).concat({ host: H.name, unit: u, t: L.now }); } return 0; }
    case 'enable': case 'disable': {
      let code = 0;
      for (const u of units) { if (!exists(u)) { c.err(`Failed to ${verb} unit: Unit ${u} does not exist\n`); code = 1; continue; } const ini = iniParse(unitText(H, u)); const wb = ini.Install && ini.Install.WantedBy;
        if (!wb) { c.out(`The unit files have no installation config (WantedBy=, RequiredBy=, UpheldBy=,\nAlso=, or Alias= settings in the [Install] section, and DefaultInstance= for\ntemplate units). This means they are not meant to be enabled or disabled using systemctl.\n \nPossible reasons for having these kinds of units are:\n• A unit may be statically enabled by being symlinked from another unit's\n  .wants/, .requires/, or .upholds/ directory.\n• A unit's purpose may be to act as a helper for some other unit which has\n  a requirement dependency on it.\n• A unit may be started when needed via activation (socket, path, timer,\n  D-Bus, udev, scripted systemctl call, ...).\n• In case of template units, the unit is meant to be enabled with some\n  instance name specified.\n`); continue; }
        const sysv = H.fs['/etc/init.d/' + u.replace(/\.service$/, '')];
        if (sysv) c.out(`Synchronizing state of ${u} with SysV service script with /usr/lib/systemd/systemd-sysv-install.\nExecuting: /usr/lib/systemd/systemd-sysv-install ${verb} ${u.replace(/\.service$/, '')}\n`);
        for (const tg of String(wb).split(/\s+/)) { const lp = `/etc/systemd/system/${tg}.wants/${u}`; const src = unitPath(H, u);
          if (verb === 'enable') { if (!H.fs[`/etc/systemd/system/${tg}.wants`]) H.fs[`/etc/systemd/system/${tg}.wants`] = { t: 'd', m: 0o755, u: 0, g: 0, mt: L.now }; if (!H.fs[lp]) { H.fs[lp] = { t: 'l', m: 0o777, u: 0, g: 0, to: src, mt: L.now }; c.err(`Created symlink '${lp}' → '${src}'.\n`); } }
          else if (H.fs[lp]) { delete H.fs[lp]; c.err(`Removed '${lp}'.\n`); } }
        if (now) { if (verb === 'enable') { const r = startUnit(L, H, u, {}); H.procs.filter(p => p.svc === u && !p.start).forEach(p => { p.start = L.now; }); if (!r.ok) { c.err(`Job for ${u} failed because the control process exited with error code.\nSee "systemctl status ${u}" and "journalctl -xeu ${u}" for details.\n`); code = 1; } } else stopUnit(L, H, u); afterFw(L, H); }
      }
      return code; }
    case 'is-active': { let code = 0; for (const u of units) { const s = exists(u) ? svcOf(H, u) : { active: 'inactive' }; if (!quiet) c.out(s.active + '\n'); if (s.active !== 'active') code = 3; } return code; }
    case 'is-failed': { let code = 1; for (const u of units) { const s = svcOf(H, u); if (!quiet) c.out((s.active === 'failed' ? 'failed' : s.active) + '\n'); if (s.active === 'failed') code = 0; } return code; }
    case 'is-enabled': { let code = 0; for (const u of units) { const e = isEnabled(H, u); if (e == null) { c.err(`Failed to get unit file state for ${u}: No such file or directory\n`); code = 1; continue; } if (!quiet) c.out(e + '\n'); if (e !== 'enabled' && e !== 'static') code = 1; } return code; }
    case 'list-units': return (c.out(listUnits(c, args)), 0);
    case 'list-unit-files': { const names = unitFiles(H).filter(n => !units.length || globRe(units[0]).test(n) || n === units[0]); const w = Math.max(...names.map(n => n.length)) + 1; c.out(`${pad('UNIT FILE', w)} STATE    PRESET\n` + names.map(n => `${pad(n, w)} ${pad(isEnabled(H, n), 8)} ${/\.target$/.test(n) ? '-' : 'enabled'}`).join('\n') + `\n\n${names.length} unit files listed.\n`); return 0; }
    case 'list-timers': { const ts = unitFiles(H).filter(n => n.endsWith('.timer') && svcOf(H, n).active === 'active'); const rows = ts.map(n => { const ini = iniParse(svcOf(H, n).loaded || unitText(H, n)); const nx = nextElapse(ini.Timer || {}, L.now); const last = (L.st.ran || []).filter(r => r.host === H.name && r.unit === ((ini.Timer && ini.Timer.Unit) || n.replace('.timer', '.service'))).slice(-1)[0]; return [nx ? fmt.sys(nx) : '-', nx ? dur(nx - L.now) : '-', last ? fmt.sys(last.t) : '-', last ? dur(L.now - last.t) + ' ago' : '-', n, (ini.Timer && ini.Timer.Unit) || n.replace('.timer', '.service'), nx || 9e15]; }).sort((a, b) => a[6] - b[6]);
      const hd = ['NEXT', 'LEFT', 'LAST', 'PASSED', 'UNIT', 'ACTIVATES']; const w = hd.map((h, k) => Math.max(h.length, ...rows.map(r => String(r[k]).length)));
      c.out([hd, ...rows].map(r => r.slice(0, 6).map((x, k) => pad(x, w[k])).join(' ').trimEnd()).join('\n') + `\n\n${rows.length} timers listed.\nPass --all to see loaded but inactive timers, too.\n`); return 0; }
    case 'daemon-reload': { for (const n of unitFiles(H)) { const s = H.svc[n]; if (s) s.loaded = unitText(H, n); } jlog(L, H, 'systemd', 'Reloading requested from client PID ' + (H.nextPid++) + ' (\'systemctl\') (unit session-3.scope)...', 6); jlog(L, H, 'systemd', 'Reloading...', 6); jlog(L, H, 'systemd', `Reloading finished in ${80 + hash(String(L.now)) % 120} ms.`, 6); L.st.dreload = (L.st.dreload || 0) + 1; return 0; }
    case 'cat': { for (const u of units) { const p = unitPath(H, u); if (!p) { c.err(`No files found for ${u}.\n`); return 1; } c.out(`# ${p}\n${H.fs[real(H, p)].c}`); const dd = '/etc/systemd/system/' + u + '.d'; for (const k of Object.keys(H.fs).filter(k => k.startsWith(dd + '/')).sort()) c.out(`\n# ${k}\n${H.fs[k].c}`); } return 0; }
    case 'show': { const pi = args.indexOf('-p'); const prop = pi >= 0 ? args[pi + 1] : (args.find(a => a.startsWith('--property=')) || '').slice(11); const u = units.find(x => x !== unitName(prop)) || units[0]; const s = svcOf(H, u); const ini = iniParse(unitText(H, u)); const P = { ActiveState: s.active, SubState: s.sub, MainPID: s.mainPid || 0, UnitFileState: isEnabled(H, u), Restart: (ini.Service || {}).Restart || 'no', User: (ini.Service || {}).User || '', ExecMainStatus: s.active === 'failed' ? 1 : 0, Result: s.result || 'success', Description: (ini.Unit || {}).Description || u, FragmentPath: unitPath(H, u) }; const ks = prop ? prop.split(',') : Object.keys(P); c.out(ks.map(k => args.includes('--value') ? String(P[k]) : `${k}=${P[k] != null ? P[k] : ''}`).join('\n') + '\n'); return 0; }
    case 'mask': { for (const u of units) { const lp = '/etc/systemd/system/' + u; H.fs[lp] = { t: 'l', m: 0o777, u: 0, g: 0, to: '/dev/null', mt: L.now }; c.err(`Created symlink '${lp}' → '/dev/null'.\n`); } return 0; }
    case 'unmask': { for (const u of units) { const lp = '/etc/systemd/system/' + u; if (H.fs[lp] && H.fs[lp].to === '/dev/null') { delete H.fs[lp]; c.err(`Removed '${lp}'.\n`); } } return 0; }
    case 'reset-failed': { for (const u of (units.length ? units : unitFiles(H))) { const s = svcOf(H, u); if (s.active === 'failed') { s.active = 'inactive'; s.sub = 'dead'; } } return 0; }
    case 'edit': { c.err(`(simulation) systemctl edit ouvre un éditeur. Crée plutôt le fichier de surcharge à la main :\n  mkdir -p /etc/systemd/system/${units[0] || 'nom.service'}.d\n  cat > /etc/systemd/system/${units[0] || 'nom.service'}.d/override.conf <<'EOF'\n  [Service]\n  …\n  EOF\n  systemctl daemon-reload\n`); return 1; }
    case 'kill': { for (const u of units) killUnitProcs(H, u); return 0; }
    case 'reboot': case 'poweroff': c.err('(simulation) Pas de redémarrage ici : sur un vrai serveur, tu perdrais ta session SSH.\n'); return 1;
    case 'get-default': c.out('graphical.target\n'.replace('graphical', 'multi-user')); return 0;
    case 'list-dependencies': c.out(`${units[0] || 'default.target'}\n● ├─system.slice\n● └─sysinit.target\n`); return 0;
  }
  c.err(`Unknown command verb '${verb}', did you mean '${['status', 'start', 'stop', 'restart', 'enable', 'disable'].sort((a, b) => lev(a, verb) - lev(b, verb))[0]}'?\n`); return 1;
};
const lev = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
C.service = (c, a) => C.systemctl(c, [a[1] || 'status', a[0]]);

// ===================================================================== calendrier systemd (OnCalendar) et cron
function calParse(spec) {
  spec = String(spec).trim();
  const alias = { minutely: '*-*-* *:*:00', hourly: '*-*-* *:00:00', daily: '*-*-* 00:00:00', weekly: 'Mon *-*-* 00:00:00', monthly: '*-*-01 00:00:00', yearly: '*-01-01 00:00:00', annually: '*-01-01 00:00:00' };
  if (alias[spec]) spec = alias[spec];
  let m = /^(?:((?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)(?:\.\.(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun))?(?:,(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun))*)\s+)?(?:(\*|\d{4})-(\*|\d{1,2})-(\*|\d{1,2})\s+)?(\*|\d{1,2}(?:\/\d+)?):(\*|\d{1,2}(?:\/\d+)?)(?::(\*|\d{1,2}))?$/.exec(spec);
  if (!m) return null;
  const D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']; let days = null;
  if (m[1]) { days = new Set(); for (const part of m[1].split(',')) { const [a, b] = part.split('..'); const ia = D.indexOf(a), ib = b ? D.indexOf(b) : ia; for (let k = ia; ; k = (k + 1) % 7) { days.add(k); if (k === ib) break; } } }
  const f = (s, mx) => s === '*' || s == null ? null : /\//.test(s) ? { step: +s.split('/')[1], start: +s.split('/')[0] } : +s;
  const norm2 = { days, y: m[2] && m[2] !== '*' ? +m[2] : null, mo: f(m[3]), d: f(m[4]), h: f(m[5]), mi: f(m[6]), s: m[7] != null ? (m[7] === '*' ? null : +m[7]) : 0 };
  return norm2;
}
const calMatch = (c, t) => { const d = loc(t); const ok = (v, x) => v == null || (typeof v === 'object' ? x >= v.start && (x - v.start) % v.step === 0 : v === x); return (!c.days || c.days.has(d.getUTCDay())) && (c.y == null || c.y === d.getUTCFullYear()) && ok(c.mo, d.getUTCMonth() + 1) && ok(c.d, d.getUTCDate()) && ok(c.h, d.getUTCHours()) && ok(c.mi, d.getUTCMinutes()) && (c.s == null || c.s === d.getUTCSeconds()); };
function calNext(spec, from) { const c = calParse(spec); if (!c) return null; let t = Math.floor(from / 60000) * 60000 + 60000; for (let k = 0; k < 60 * 24 * 400; k++, t += 60000) if (calMatch(Object.assign({}, c, { s: null }), t)) return t + (c.s || 0) * 1000; return null; }
function nextElapse(timer, from) { const cs = [].concat(timer.OnCalendar || []); let best = null; for (const s of cs) { const n = calNext(s, from); if (n && (!best || n < best)) best = n; } if (!cs.length && timer.OnBootSec) return null; return best; }
X.cal = { calParse, calNext, nextElapse };
const calNorm = c => `${c.days ? [...c.days].map(k => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][k]).join(',') + ' ' : ''}${c.y == null ? '*' : c.y}-${c.mo == null ? '*' : p2(c.mo)}-${c.d == null ? '*' : p2(c.d)} ${c.h == null ? '*' : typeof c.h === 'object' ? p2(c.h.start) + '/' + c.h.step : p2(c.h)}:${c.mi == null ? '*' : typeof c.mi === 'object' ? p2(c.mi.start) + '/' + c.mi.step : p2(c.mi)}:${c.s == null ? '*' : p2(c.s)}`;
C['systemd-analyze'] = (c, args) => {
  if (args[0] === 'calendar') { const sp = args.slice(1).filter(a => !a.startsWith('--')); const it = +((args.find(a => a.startsWith('--iterations=')) || '=1').split('=')[1]); let code = 0; for (const s of sp) { const p = calParse(s); if (!p) { c.err(`Failed to parse calendar specification '${s}': Invalid argument\n`); code = 1; continue; } let t = c.L.now; c.out(`  Original form: ${s}\nNormalized form: ${calNorm(p)}\n`); for (let k = 0; k < it; k++) { t = calNext(s, t); c.out(`${k ? `       Iter. #${k + 1}` : '    Next elapse'}: ${fmt.sys(t)}\n${k ? '' : `       (in UTC): ${fmt.sys(t - TZ).replace(' CET', ' UTC')}\n       From now: ${dur(t - c.L.now)} left\n`}`); } } return code; }
  if (args[0] === 'verify') { let code = 0; for (const f of args.slice(1)) { const r = readFile(c, f); if (r.err) { c.err(`Failed to prepare filename ${f}: ${r.err}\n`); code = 1; continue; } const ini = iniParse(r.c); const sv = ini.Service; if (sv) { for (const e of [].concat(sv.ExecStart || [])) { const exe = e.replace(/^[-@+!]+/, '').split(/\s+/)[0]; if (!exe.startsWith('/')) { c.err(`${f}:${r.c.split('\n').findIndex(l => l.startsWith('ExecStart')) + 1}: Neither a valid executable name nor an absolute path: ${exe}\n`); code = 1; } else if (!node(c.H, exe)) { c.err(`${basename(f)}: Command ${exe} is not executable: No such file or directory\n`); code = 1; } } } if (ini.Timer && ini.Timer.OnCalendar && !calParse([].concat(ini.Timer.OnCalendar)[0])) { c.err(`${f}: Failed to parse calendar specification, ignoring: ${ini.Timer.OnCalendar}\n`); code = 1; } for (const sec in ini) if (ini[sec].__bad) { c.err(`${f}: Missing '=', ignoring line.\n`); code = 1; } } return code; }
  c.out(`Startup finished in 2.104s (kernel) + 6.871s (userspace) = 8.975s\nmulti-user.target reached after 6.802s in userspace.\n`); return 0;
};

// ===================================================================== processus
const procLine = (H, p) => p;
function psRows(H) { return H.procs.slice().sort((a, b) => a.pid - b.pid); }
C.ps = (c, args) => {
  const H = c.H, L = c.L; const a = args.join(' '); let rows = psRows(H);
  if (!/-p\s*\d|-C\s|-u\s/.test(a) && !H.procs.some(p => p.pid === 4242)) { const t = L.t0 - 35 * 6e4; // la session SSH en cours, comme sur un vrai serveur
    rows.push({ pid: 4121, ppid: 384, user: 'root', comm: 'sshd-session', cmd: 'sshd-session: quentin [priv]', stat: 'Ss', tty: '?', cpu: 0, mem: 0.3, rss: 11400, vsz: 19384, start: t, nice: 0 },
      { pid: 4135, ppid: 4121, user: 'quentin', comm: 'sshd-session', cmd: 'sshd-session: quentin@pts/0', stat: 'S', tty: '?', cpu: 0, mem: 0.2, rss: 6900, vsz: 19644, start: t, nice: 0 },
      { pid: 4242, ppid: 4135, user: 'quentin', comm: 'bash', cmd: '-bash', stat: 'Ss', tty: 'pts/0', cpu: 0, mem: 0.1, rss: 5200, vsz: 8696, start: t, nice: 0 },
      { pid: H.nextPid + 4300, ppid: 4242, user: c.user, comm: 'ps', cmd: 'ps ' + a, stat: 'R+', tty: 'pts/0', cpu: 0, mem: 0.1, rss: 4400, vsz: 11440, start: L.now, nice: 0 }); }
  const so = (/--sort[= ]([-+]?)(\S+)/.exec(a)); const sortBy = so ? so[2] : null;
  if (/-p\s*(\d+)/.test(a)) { const want = /-p\s*([\d,]+)/.exec(a)[1].split(',').map(Number); rows = rows.filter(p => want.includes(p.pid)); }
  if (/-C\s+(\S+)/.test(a)) { const nm = /-C\s+(\S+)/.exec(a)[1]; rows = rows.filter(p => p.comm === nm); }
  if (/-u\s+(\S+)/.test(a)) { const nm = /-u\s+(\S+)/.exec(a)[1]; rows = rows.filter(p => p.user === nm); }
  if (sortBy) { const k = sortBy.replace('%', ''); rows.sort((x, y) => (k === 'cpu' ? x.cpu - y.cpu : k === 'mem' ? x.mem - y.mem : k === 'rss' ? x.rss - y.rss : x.pid - y.pid) * (so[1] === '-' ? -1 : 1)); }
  const st = p => p.start ? (L.now - p.start < 864e5 ? fmt.hm(p.start) : MON[loc(p.start).getUTCMonth()] + p2(loc(p.start).getUTCDate())) : 'Dec05';
  const tm = p => { const s = p.comm === 'ps' ? 0 : Math.floor(((p.cpu || 0) * 60 + (hash(p.cmd) % 9)) ); return `${Math.floor(s / 60)}:${p2(s % 60)}`; };
  const ow = /-o\s+(\S+)/.exec(a) || /-eo\s+(\S+)/.exec(a);
  if (ow) { const cols = ow[1].split(','); const map = { pid: ['PID', p => p.pid, 7], ppid: ['PPID', p => p.ppid, 7], user: ['USER', p => p.user, 10], '%cpu': ['%CPU', p => p.cpu.toFixed(1), 5], '%mem': ['%MEM', p => p.mem.toFixed(1), 5], rss: ['RSS', p => p.rss, 7], ni: ['NI', p => p.nice, 3], comm: ['COMMAND', p => p.comm, 15], cmd: ['CMD', p => p.cmd, 0], args: ['COMMAND', p => p.cmd, 0], stat: ['STAT', p => p.stat, 4], etime: ['ELAPSED', p => dur(L.now - (p.start || H.boot)), 10] };
    const sel = cols.map(k => map[k.toLowerCase()] || [k.toUpperCase(), () => '-', 6]); c.out(sel.map(s => s[2] ? (s[0] === 'USER' || s[0] === 'COMMAND' && s[2] === 15 ? pad(s[0], s[2]) : lpad(s[0], s[2])) : s[0]).join(' ') + '\n' + rows.map(p => sel.map(s => { const v = String(s[1](p)); return s[2] ? (s[0] === 'USER' || (s[0] === 'COMMAND' && s[2] === 15) ? pad(v, s[2]) : lpad(v, s[2])) : v; }).join(' ')).join('\n') + '\n'); return 0; }
  if (/(^|\s)-?[a-z]*[aux]/.test(a) && !/-ef|-e\b/.test(a) && (a.includes('aux') || a.includes('ax') || a === 'u')) {
    c.out('USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND\n' + rows.map(p => `${pad(p.user.length > 8 ? p.user.slice(0, 7) + '+' : p.user, 8)} ${lpad(p.pid, 7)} ${lpad(p.cpu.toFixed(1), 4)} ${lpad(p.mem.toFixed(1), 4)} ${lpad(vszOf(p), 6)} ${lpad(p.rss, 5)} ${pad(p.tty || '?', 8)} ${pad(p.stat, 4)} ${pad(st(p), 5)} ${lpad(tm(p), 6)} ${p.cmd}`).join('\n') + '\n'); return 0; }
  if (/-e|-A/.test(a)) {
    if (/f/.test(a)) { c.out('UID          PID    PPID  C STIME TTY          TIME CMD\n' + rows.map(p => `${pad(p.user.length > 8 ? p.user.slice(0, 7) + '+' : p.user, 8)} ${lpad(p.pid, 7)} ${lpad(p.ppid, 7)} ${lpad(Math.round(p.cpu), 2)} ${pad(st(p), 5)} ${pad(p.tty || '?', 8)} 00:00:0${p.comm === 'ps' ? 0 : hash(p.cmd) % 9} ${p.cmd}`).join('\n') + '\n'); return 0; }
    c.out('    PID TTY          TIME CMD\n' + rows.map(p => `${lpad(p.pid, 7)} ${pad(p.tty || '?', 8)} 00:00:0${hash(p.cmd) % 9} ${p.comm}`).join('\n') + '\n'); return 0; }
  const mine = rows.filter(p => p.tty === 'pts/0' && p.pid !== 4242 && p.comm !== 'ps' && p.user === c.user);
  c.out('    PID TTY          TIME CMD\n' + [{ pid: 4242, comm: 'bash' }, ...mine, { pid: H.nextPid + 4300, comm: 'ps' }].map(p => `${lpad(p.pid, 7)} pts/0    00:00:00 ${p.comm}`).join('\n') + '\n'); return 0;
};
C.top = (c, args) => {
  const H = c.H, L = c.L; const rows = psRows(H).sort((a, b) => b.cpu - a.cpu || b.mem - a.mem).slice(0, 15); const busy = H.procs.reduce((s, p) => s + p.cpu, 0);
  const memT = H.mem || 3916.2; const used = H.procs.reduce((s, p) => s + p.rss, 0) / 1024 + 380;
  c.out(`top - ${fmt.hms(L.now)} up ${upStr(L.now - H.boot)},  1 user,  load average: ${(busy / 100).toFixed(2)}, ${(busy / 130).toFixed(2)}, ${(busy / 160).toFixed(2)}\nTasks: ${H.procs.length + 84} total,   ${H.procs.filter(p => p.cpu > 20).length + 1} running, ${H.procs.length + 83 - H.procs.filter(p => p.cpu > 20).length} sleeping,   0 stopped,   0 zombie\n%Cpu(s): ${lpad(Math.min(99, busy / 2).toFixed(1), 4)} us,  0.6 sy,  0.0 ni, ${lpad(Math.max(0, 98.9 - busy / 2).toFixed(1), 4)} id,  0.2 wa,  0.0 hi,  0.1 si,  0.0 st\nMiB Mem :   ${memT.toFixed(1)} total,   ${(memT - used - 900).toFixed(1)} free,    ${used.toFixed(1)} used,    912.4 buff/cache\nMiB Swap:    975.0 total,    975.0 free,      0.0 used.   ${(memT - used).toFixed(1)} avail Mem\n\n    PID USER      PR  NI    VIRT    RES    SHR S  %CPU  %MEM     TIME+ COMMAND\n` + rows.map(p => `${lpad(p.pid, 7)} ${pad(p.user.length > 8 ? p.user.slice(0, 7) + '+' : p.user, 8)}  ${lpad(20 + (p.nice || 0), 2)} ${lpad(p.nice || 0, 3)} ${lpad(vszOf(p), 7)} ${lpad(p.rss, 6)} ${lpad(Math.round(p.rss / 3), 6)} ${p.cpu > 20 ? 'R' : 'S'} ${lpad(p.cpu.toFixed(1), 5)} ${lpad(p.mem.toFixed(1), 5)} ${lpad(Math.floor(p.cpu * 3) + ':' + p2(hash(p.cmd) % 60) + '.' + p2(hash(p.cmd + 'x') % 100), 9)} ${p.comm}`).join('\n') + '\n');
  if (c.tty && !args.includes('-b')) c.err('(simulation : instantané unique. Dans le vrai top : q pour quitter, M trie par mémoire, P par CPU, k pour tuer.)\n');
  return 0;
};
C.htop = (c) => { c.err('(simulation) htop est interactif : utilise top -b -n 1 ou ps aux --sort=-%cpu | head.\n'); return 1; };
const SIG = { HUP: 1, INT: 2, QUIT: 3, KILL: 9, USR1: 10, TERM: 15, STOP: 19, CONT: 18 };
function signalProc(c, pid, sig) {
  const H = c.H, L = c.L; const p = H.procs.find(x => x.pid === pid);
  if (!p) return 'No such process';
  if (!isRoot(c) && p.user !== c.user) return 'Operation not permitted';
  if (sig === 0 || sig === 18 || sig === 19 || sig === 10) return null;
  if (p.svc) {
    const s = svcOf(H, p.svc);
    if (sig === 1) { if (p.svc === 'ssh.service') KINDS['ssh.service'].reload(L, H, p.svc); return null; }
    if (p.pid !== s.mainPid) { H.procs = H.procs.filter(x => x !== p); if (p.svc) { const cl = Object.assign({}, p, { pid: newPid(H) }); H.procs.push(cl); } return null; }
    killUnitProcs(H, p.svc); const ini = iniParse(s.loaded || unitText(H, p.svc)); const rs = (ini.Service || {}).Restart || 'no';
    jlog(L, H, 'systemd', `${p.svc}: Main process exited, code=killed, status=${sig}/${Object.keys(SIG).find(k => SIG[k] === sig) || sig}`, 5, { unit: p.svc, pid: 1 });
    if ((rs === 'always' || (rs === 'on-failure' && sig === 9) || (rs === 'on-abnormal' && sig === 9)) ) { jlog(L, H, 'systemd', `${p.svc}: Scheduled restart job, restart counter is at 1.`, 6, { unit: p.svc, pid: 1 }); startUnit(L, H, p.svc, { restart: true }); H.procs.filter(q => q.svc === p.svc && !q.start).forEach(q => { q.start = L.now; }); }
    else if (sig === 15) { s.active = 'inactive'; s.sub = 'dead'; s.since = L.now; s.mainPid = null; jlog(L, H, 'systemd', `${p.svc}: Deactivated successfully.`, 6, { unit: p.svc, pid: 1 }); }
    else { s.active = 'failed'; s.sub = 'failed'; s.result = 'signal'; s.since = L.now; s.mainPid = null; jlog(L, H, 'systemd', `${p.svc}: Failed with result 'signal'.`, 4, { unit: p.svc, pid: 1, cat: CAT.failed(p.svc, 'signal') }); }
    afterFw(L, H); return null;
  }
  H.procs = H.procs.filter(x => x !== p && x.ppid !== p.pid);
  H.held = (H.held || []).filter(h => H.procs.some(q => q.pid === h.pid));
  L.st.killed = (L.st.killed || []).concat({ host: H.name, pid, comm: p.comm, sig });
  return null;
}
C.kill = (c, args) => {
  if (args[0] === '-l') { c.out(' 1) SIGHUP\t 2) SIGINT\t 3) SIGQUIT\t 4) SIGILL\t 5) SIGTRAP\n 6) SIGABRT\t 7) SIGBUS\t 8) SIGFPE\t 9) SIGKILL\t10) SIGUSR1\n11) SIGSEGV\t12) SIGUSR2\t13) SIGPIPE\t14) SIGALRM\t15) SIGTERM\n'); return 0; }
  let sig = 15; const pids = [];
  for (let i = 0; i < args.length; i++) { const a = args[i]; if (a === '-s') { sig = SIG[args[++i].replace(/^SIG/, '')] || 15; continue; } const m = /^-(?:SIG)?([A-Z]+|\d+)$/.exec(a); if (m) { sig = /^\d+$/.test(m[1]) ? +m[1] : SIG[m[1]]; if (sig == null) { c.err(`bash: kill: ${m[1]}: invalid signal specification\n`); return 1; } continue; } if (!/^\d+$/.test(a)) { c.err(`bash: kill: ${a}: arguments must be process or job IDs\n`); return 1; } pids.push(+a); }
  if (!pids.length) { c.err('kill: usage: kill [-s sigspec | -n signum | -sigspec] pid | jobspec ... or kill -l [sigspec]\n'); return 2; }
  let code = 0; for (const pid of pids) { const e = signalProc(c, pid, sig); if (e) { c.err(`bash: kill: (${pid}) - ${e}\n`); code = 1; } } return code;
};
B.kill = C.kill;
C.pkill = (c, args) => { const o = opts(args, 'u'); let sig = 15; const pat = o.args.find(a => !/^-/.test(a)); for (const a of args) { const m = /^-(?:SIG)?([A-Z]+|\d+)$/.exec(a); if (m && a !== '-f') sig = /^\d+$/.test(m[1]) ? +m[1] : SIG[m[1]] || 15; } const re = new RegExp(pat); const ps = c.H.procs.filter(p => (o.f.has('f') ? re.test(p.cmd) : re.test(p.comm))); if (!ps.length) return 1; let any = false; for (const p of ps) { const e = signalProc(c, p.pid, sig); if (!e) any = true; else c.err(`pkill: killing pid ${p.pid} failed: ${e}\n`); } return any ? 0 : 1; };
C.pgrep = (c, args) => { const o = opts(args); const pat = o.args[0]; if (!pat) { c.err('pgrep: no matching criteria specified\nTry `pgrep --help\' for more information.\n'); return 2; } const re = new RegExp(pat); const ps = c.H.procs.filter(p => (o.f.has('f') ? re.test(p.cmd) : re.test(p.comm))); if (!ps.length) return 1; c.out(ps.map(p => o.f.has('a') ? `${p.pid} ${p.cmd}` : o.f.has('l') ? `${p.pid} ${p.comm}` : String(p.pid)).join('\n') + '\n'); return 0; };
C.pidof = (c, args) => { const ps = c.H.procs.filter(p => args.includes(p.comm)); if (!ps.length) return 1; c.out(ps.map(p => p.pid).reverse().join(' ') + '\n'); return 0; };
C.nice = (c, args) => { let i = 0; if (args[0] === '-n') i = 2; else if (/^-\d+$/.test(args[0] || '')) i = 1; if (!args[i]) { c.out('0\n'); return 0; } return dispatch(args.slice(i), c.ctx, c.io, {}); };
C.renice = (c, args) => { const o = opts(args, 'np'); const n = +(o.v.n != null ? o.v.n : o.args.shift()); let code = 0; for (const a of o.args.concat(o.v.p ? [o.v.p] : [])) { const p = c.H.procs.find(x => x.pid === +a); if (!p) { c.err(`renice: failed to get priority for ${a} (process ID): No such process\n`); code = 1; continue; } if (!isRoot(c) && (p.user !== c.user || n < p.nice)) { c.err(`renice: failed to set priority for ${a} (process ID): Permission denied\n`); code = 1; continue; } c.out(`${a} (process ID) old priority ${p.nice}, new priority ${n}\n`); p.nice = n; } return code; };
C.free = (c, args) => { const H = c.H; const h = args.includes('-h') || args.includes('--human'); const dv = args.some(x => /^-(m|-mebi)$/.test(x)) ? 1024 : args.some(x => /^-(g|-gibi)$/.test(x)) ? 1048576 : 1; const T = (H.mem || 3916.2) * 1024; const used = Math.round(H.procs.reduce((s, p) => s + p.rss, 0) + 380 * 1024); const cache = 934 * 1024; const f = x => h ? fmt.hsize(x * 1024).replace(/([KMG])$/, '$1i') : String(Math.floor(x / dv)); c.out(`               total        used        free      shared  buff/cache   available\nMem:      ${lpad(f(T), 10)}  ${lpad(f(used), 10)}  ${lpad(f(T - used - cache), 10)}  ${lpad(f(1200), 10)}  ${lpad(f(cache), 10)}  ${lpad(f(T - used), 10)}\nSwap:     ${lpad(f(998396), 10)}  ${lpad(f(0), 10)}  ${lpad(f(998396), 10)}\n`); return 0; };
C.uptime = (c, args) => { const H = c.H, L = c.L; const up = L.now - H.boot; const d = Math.floor(up / 864e5), hh = Math.floor(up % 864e5 / 36e5), mm = Math.floor(up % 36e5 / 6e4); if (args.includes('-p')) { c.out(`up ${d ? d + ' day' + (d > 1 ? 's' : '') + ', ' : ''}${hh} hour${hh > 1 ? 's' : ''}, ${mm} minutes\n`); return 0; } if (args.includes('-s')) { c.out(fmt.isot(H.boot) + '\n'); return 0; } const busy = H.procs.reduce((s, p) => s + p.cpu, 0); c.out(` ${fmt.hms(L.now)} up ${d ? d + ' day' + (d > 1 ? 's' : '') + ', ' : ''}${lpad(hh, 2)}:${p2(mm)},  1 user,  load average: ${(busy / 100).toFixed(2)}, ${(busy / 130).toFixed(2)}, ${(busy / 160).toFixed(2)}\n`); return 0; };
C.w = (c) => { const L = c.L; c.out(` ${fmt.hms(L.now)} up ${upStr(L.now - c.H.boot)},  1 user,  load average: 0.08, 0.03, 0.01\nUSER     TTY      FROM             LOGIN@   IDLE   JCPU   PCPU  WHAT\nquentin  pts/0    10.20.0.10       ${fmt.hm(L.t0 - 35 * 6e4)}    0.00s  0.04s  0.00s w\n`); return 0; };
C.who = (c) => { c.out(`quentin  pts/0        ${fmt.iso(c.L.t0)} ${fmt.hm(c.L.t0 - 35 * 6e4)} (10.20.0.10)\n`); return 0; };
C.uname = (c, args) => { const H = c.H; const a = args.join(''); const k = H.kernel, ver = H.os === 'ubuntu' ? '#31-Ubuntu SMP PREEMPT_DYNAMIC Wed Oct 21 10:12:44 UTC 2026' : '#1 SMP PREEMPT_DYNAMIC Debian 6.12.117-1 (2026-11-14)'; if (!a || a === '-s') { c.out('Linux\n'); return 0; } if (a === '-r') { c.out(k + '\n'); return 0; } if (a === '-n') { c.out(H.name + '\n'); return 0; } if (a === '-m') { c.out('x86_64\n'); return 0; } if (a === '-v') { c.out(ver + '\n'); return 0; } if (a === '-o') { c.out('GNU/Linux\n'); return 0; } c.out(`Linux ${H.name} ${k} ${ver} x86_64 GNU/Linux\n`); return 0; };
C.hostname = (c, args) => { const H = c.H; if (args[0] === '-I') { c.out(H.ip + ' \n'); return 0; } if (args[0] === '-f') { c.out(H.name + '.aurora-sport.fr\n'); return 0; } if (args[0] === '-i') { c.out(H.ip + '\n'); return 0; } if (args[0] && !args[0].startsWith('-')) { if (!isRoot(c)) { c.err('hostname: you must be root to change the host name\n'); return 1; } c.err('(simulation) on garde les noms des serveurs d\'Aurora.\n'); return 1; } c.out(H.name + '\n'); return 0; };
C.hostnamectl = (c, args) => { const H = c.H; if (args[0] && args[0] !== 'status') { if (args[0] === 'hostname') { c.out(H.name + '\n'); return 0; } c.err('(simulation) on garde les noms des serveurs d\'Aurora.\n'); return 1; } const os = H.fs['/etc/os-release'].c; const pretty = /PRETTY_NAME="([^"]+)"/.exec(os)[1];
  c.out(` Static hostname: ${H.name}\n       Icon name: computer-vm\n         Chassis: vm 🖴\n      Machine ID: ${H.machineId}\n         Boot ID: ${hex(H.name + 'boot', 32)}\n  Virtualization: microsoft\nOperating System: ${pretty}${H.os === 'debian' ? '\n          Kernel: Linux ' + H.kernel : '\n          Kernel: Linux ' + H.kernel}\n    Architecture: x86-64\n Hardware Vendor: Microsoft Corporation\n  Hardware Model: Virtual Machine\nFirmware Version: Hyper-V UEFI Release v4.1\n   Firmware Date: Tue 2025-03-11\n    Firmware Age: 1y 8month 4w\n`.replace(' 🖴', '')); return 0; };
C.timedatectl = (c) => { const L = c.L; c.out(`               Local time: ${fmt.sys(L.now)}\n           Universal time: ${fmt.sys(L.now - TZ).replace('CET', 'UTC')}\n                 RTC time: ${fmt.sys(L.now - TZ).replace(' CET', '')}\n                Time zone: Europe/Paris (CET, +0100)\nSystem clock synchronized: yes\n              NTP service: active\n          RTC in local TZ: no\n`); return 0; };
C.date = (c, args) => { const L = c.L; let t = L.now; let f = null; for (let i = 0; i < args.length; i++) { const a = args[i]; if (a.startsWith('+')) f = a.slice(1); else if (a === '-d' || a === '--date') { const v = args[++i]; const tt = v === 'yesterday' ? t - 864e5 : v === 'tomorrow' ? t + 864e5 : /(\d+) days? ago/.test(v) ? t - (+/(\d+)/.exec(v)[1]) * 864e5 : parseSince(v, t); if (isNaN(tt) || tt == null) { c.err(`date: invalid date '${v}'\n`); return 1; } t = tt; } else if (a.startsWith('--date=')) { const v = a.slice(7); t = v === 'yesterday' ? t - 864e5 : parseSince(v, t); } else if (a === '-I' || a === '--iso-8601') f = '%F'; else if (a === '-R') f = '%a, %d %b %Y %T +0100'; else if (a === '-u') t -= 0; }
  if (!f) { c.out(fmt.date(t) + '\n'); return 0; }
  const d = loc(t); const FULLD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], FULLM = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const map = { Y: d.getUTCFullYear(), m: p2(d.getUTCMonth() + 1), d: p2(d.getUTCDate()), e: lpad(d.getUTCDate(), 2), H: p2(d.getUTCHours()), M: p2(d.getUTCMinutes()), S: p2(d.getUTCSeconds()), F: fmt.iso(t), T: fmt.hms(t), s: Math.floor(t / 1000), A: FULLD[d.getUTCDay()], a: DAY[d.getUTCDay()], B: FULLM[d.getUTCMonth()], b: MON[d.getUTCMonth()], j: String(Math.floor((t + TZ - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5) + 1).padStart(3, '0'), u: d.getUTCDay() || 7, w: d.getUTCDay(), Z: 'CET', z: '+0100', y: String(d.getUTCFullYear()).slice(2), V: '50', n: '\n', '%': '%', R: fmt.hm(t), D: `${p2(d.getUTCMonth() + 1)}/${p2(d.getUTCDate())}/${String(d.getUTCFullYear()).slice(2)}` };
  c.out(f.replace(/%([A-Za-z%])/g, (m, k) => map[k] != null ? map[k] : m) + '\n'); return 0; };

// ===================================================================== paquets (apt 3 / dpkg)
const PK = {}; X.PK = PK;
const pkg = (name, v, desc, bins, o = {}) => { PK[name] = Object.assign({ name, v, desc, bins, size: o.size || 400 }, o); };
const BIN = '/usr/bin/', SBIN = '/usr/sbin/';
pkg('coreutils', '9.7-3', 'GNU core utilities', ['ls', 'cat', 'cp', 'mv', 'rm', 'mkdir', 'rmdir', 'touch', 'chmod', 'chown', 'chgrp', 'ln', 'head', 'tail', 'wc', 'sort', 'uniq', 'cut', 'tr', 'tee', 'echo', 'printf', 'pwd', 'whoami', 'id', 'groups', 'date', 'df', 'du', 'stat', 'basename', 'dirname', 'readlink', 'realpath', 'seq', 'sleep', 'env', 'printenv', 'nl', 'md5sum', 'sha256sum', 'truncate', 'uname', 'true', 'false', 'yes', 'nice', 'dir'].map(b => BIN + b));
pkg('bash', '5.2.37-2+b5', 'GNU Bourne Again SHell', [BIN + 'bash', BIN + 'sh', BIN + 'dash', BIN + 'clear']);
pkg('hostname', '3.25', 'utility to set/show the host name or domain name', [BIN + 'hostname']);
pkg('debianutils', '5.23.2', 'Miscellaneous utilities specific to Debian', [BIN + 'which', BIN + 'run-parts']);
pkg('grep', '3.11-4', 'GNU grep, egrep and fgrep', [BIN + 'grep', BIN + 'egrep']);
pkg('sed', '4.9-2', 'GNU stream editor for filtering/transforming text', [BIN + 'sed']);
pkg('mawk', '1.3.4.20250131-1', 'Pattern scanning and text processing language', [BIN + 'mawk', BIN + 'awk']);
pkg('diffutils', '1:3.10-4', 'File comparison utilities', [BIN + 'diff']);
pkg('findutils', '4.10.0-3', 'utilities for finding files--find, xargs', [BIN + 'find', BIN + 'xargs']);
pkg('util-linux', '2.41-5', 'miscellaneous system utilities', [BIN + 'lsblk', BIN + 'more', BIN + 'findmnt', BIN + 'mount', BIN + 'dmesg', BIN + 'rev', BIN + 'renice', BIN + 'column', BIN + 'su', BIN + 'logger', SBIN + 'chpasswd']);
pkg('procps', '2:4.0.4-9', '/proc file system utilities', [BIN + 'ps', BIN + 'top', BIN + 'free', BIN + 'uptime', BIN + 'w', BIN + 'pgrep', BIN + 'pkill', BIN + 'kill', BIN + 'pidof']);
pkg('passwd', '1:4.17.4-2', 'change and administer password and group data', [SBIN + 'useradd', SBIN + 'usermod', SBIN + 'userdel', SBIN + 'groupadd', SBIN + 'groupdel', BIN + 'passwd', BIN + 'gpasswd', BIN + 'chage']);
pkg('adduser', '3.152', 'add and remove users and groups', [SBIN + 'adduser', SBIN + 'deluser', SBIN + 'addgroup']);
pkg('login', '1:4.16.0-2+really2.41-5', 'system login tools', [BIN + 'getent', BIN + 'who']);
pkg('sudo', '1.9.16p2-3', 'Provide limited super user privileges to specific users', [BIN + 'sudo', SBIN + 'visudo']);
pkg('systemd', '257.9-1~deb13u1', 'system and service manager', [BIN + 'systemctl', BIN + 'journalctl', BIN + 'hostnamectl', BIN + 'timedatectl', BIN + 'systemd-analyze']);
pkg('iproute2', '6.15.0-1', 'networking and traffic control tools', [BIN + 'ip', BIN + 'ss']);
pkg('iputils-ping', '3:20240905-3', 'Tools to test the reachability of network hosts', [BIN + 'ping']);
pkg('apt', '3.0.3', 'commandline package manager', [BIN + 'apt', BIN + 'apt-get', BIN + 'apt-cache']);
pkg('dpkg', '1.22.21', 'Debian package management system', [BIN + 'dpkg']);
pkg('tar', '1.35+dfsg-3.1', 'GNU version of the tar archiving utility', [BIN + 'tar']);
pkg('gzip', '1.13-1', 'GNU compression utilities', [BIN + 'gzip', BIN + 'gunzip', BIN + 'zcat']);
pkg('cron', '3.0pl1-197', 'process scheduling daemon', [SBIN + 'cron', BIN + 'crontab'], { units: ['cron.service'] });
pkg('logrotate', '3.22.0-1', 'Log rotation utility', [SBIN + 'logrotate'], { units: ['logrotate.service', 'logrotate.timer'] });
pkg('openssh-client', '1:10.0p1-7', 'secure shell (SSH) client, for secure access to remote machines', [BIN + 'ssh', BIN + 'ssh-keygen', BIN + 'ssh-copy-id', BIN + 'scp']);
pkg('openssh-server', '1:10.0p1-7', 'secure shell (SSH) server, for secure access from remote machines', [SBIN + 'sshd'], { units: ['ssh.service'] });
pkg('nftables', '1.1.3-1', 'Program to control packet filtering rules by Netfilter project', [SBIN + 'nft'], { units: ['nftables.service'] });
pkg('acl', '2.3.2-2', 'access control list - utilities', [BIN + 'getfacl', BIN + 'setfacl']);
pkg('curl', '8.14.1-2', 'command line tool for transferring data with URL syntax', [BIN + 'curl']);
pkg('bind9-dnsutils', '1:9.20.15-1~deb13u1', 'Clients provided with BIND 9', [BIN + 'dig', BIN + 'host', BIN + 'nslookup']);
pkg('lsof', '4.99.4+dfsg-2', 'utility to list open files', [BIN + 'lsof']);
pkg('less', '668-1', 'pager program similar to more', [BIN + 'less']);
pkg('nano', '8.4-1', 'small, friendly text editor inspired by Pico', [BIN + 'nano']);
pkg('vim-tiny', '2:9.1.1230-2', 'Vi IMproved - enhanced vi editor - compact version', [BIN + 'vi', BIN + 'vim.tiny']);
pkg('file', '1:5.46-5', 'Recognize the type of data in a file using "magic" numbers', [BIN + 'file']);
pkg('netcat-openbsd', '1.229-1', 'TCP/IP swiss army knife', [BIN + 'nc']);
pkg('nginx', '1.26.3-3+deb13u1', 'small, powerful, scalable web/proxy server', [SBIN + 'nginx'], { units: ['nginx.service'], size: 1450 });
pkg('python3', '3.13.5-1', 'interactive high-level object-oriented language (default python3 version)', [BIN + 'python3']);
pkg('tree', '2.2.1-1', 'displays an indented directory tree, in color', [BIN + 'tree'], { size: 112 });
pkg('htop', '3.4.1-5', 'interactive processes viewer', [BIN + 'htop'], { size: 412 });
pkg('rsync', '3.4.1+ds1-5', 'fast, versatile, remote (and local) file-copying tool', [BIN + 'rsync'], { size: 822 });
pkg('ncdu', '1.22-1', 'ncurses disk usage viewer', [BIN + 'ncdu'], { size: 108 });
pkg('fail2ban', '1.1.0-8', 'ban hosts that cause multiple authentication errors', [BIN + 'fail2ban-client'], { size: 2110 });
pkg('unattended-upgrades', '2.12', 'automatic installation of security upgrades', [BIN + 'unattended-upgrade'], { size: 340 });
pkg('ufw', '0.36.2-9', 'program for managing a Netfilter firewall', [SBIN + 'ufw'], { units: ['ufw.service'] });
pkg('snmpd', '5.9.4+dfsg-2', 'SNMP (Simple Network Management Protocol) agents', [SBIN + 'snmpd'], { units: ['snmpd.service'] });
pkg('jq', '1.7.1-6', 'lightweight and flexible command-line JSON processor', [BIN + 'jq'], { size: 120 });
const BASEPKG = ['coreutils', 'hostname', 'debianutils', 'bash', 'grep', 'sed', 'mawk', 'diffutils', 'findutils', 'util-linux', 'procps', 'passwd', 'adduser', 'login', 'sudo', 'systemd', 'iproute2', 'iputils-ping', 'apt', 'dpkg', 'tar', 'gzip', 'cron', 'logrotate', 'openssh-client', 'openssh-server', 'nftables', 'acl', 'curl', 'bind9-dnsutils', 'lsof', 'less', 'nano', 'vim-tiny', 'file', 'netcat-openbsd'];
X.BASEPKG = BASEPKG;
function installBins(H, name, t) { const p = PK[name]; for (const b of p.bins) if (!H.fs[b]) H.fs[b] = { t: 'f', m: b.endsWith('sudo') ? 0o4755 : b.endsWith('passwd') && !b.includes('sbin') ? 0o4755 : 0o755, u: 0, g: 0, c: '', sz: 40000 + hash(b) % 900000, bin: true, pb: 1, mt: t }; H.pkgs[name] = { v: p.v }; }
X.installBins = installBins;
const aptLock = (c) => { c.err('Error: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)\nError: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?\n'); return 100; };
const kB = n => n >= 1000 ? (n / 1000).toFixed(1) + ' MB' : n + ' kB';
C.apt = (c, args) => {
  const H = c.H, L = c.L; const o = opts(args, '', { yes: 'y', 'assume-yes': 'y', installed: 'installed', upgradable: 'upgradable' }); const verb = o.args[0]; const names = o.args.slice(1);
  const deb = H.os === 'debian';
  const mirror = deb ? ['http://deb.debian.org/debian trixie', 'http://deb.debian.org/debian trixie-updates', 'http://security.debian.org/debian-security trixie-security'] : ['http://archive.ubuntu.com/ubuntu resolute', 'http://archive.ubuntu.com/ubuntu resolute-updates', 'http://security.ubuntu.com/ubuntu resolute-security'];
  switch (verb) {
    case 'update': { if (!isRoot(c)) { c.err('Error: Could not open lock file /var/lib/apt/lists/lock - open (13: Permission denied)\nError: Unable to lock directory /var/lib/apt/lists/\n'); return 100; } c.out(`Hit:1 ${mirror[0]} InRelease\nGet:2 ${mirror[1]} InRelease [47.3 kB]\nGet:3 ${mirror[2]} InRelease [43.4 kB]\nGet:4 ${mirror[2].replace(' ', '/')}/main amd64 Packages [96.2 kB]\nFetched 187 kB in 1s (241 kB/s)\n`); H.aptUpdated = L.now; const up = Object.keys(H.upgradable || {}); c.out(up.length ? `${up.length} package${up.length > 1 ? 's' : ''} can be upgraded. Run 'apt list --upgradable' to see ${up.length > 1 ? 'them' : 'it'}.\n` : 'All packages are up to date.\n'); return 0; }
    case 'list': { if (o.f.has('upgradable')) { c.out('Listing...\n' + Object.keys(H.upgradable || {}).sort().map(n => `${n}/${deb ? 'trixie-security' : 'resolute-updates'} ${H.upgradable[n]} amd64 [upgradable from: ${H.pkgs[n] ? H.pkgs[n].v : '?'}]`).join('\n') + '\n'); return 0; } const list = (o.f.has('installed') ? Object.keys(H.pkgs) : Object.keys(PK)).filter(n => !names.length || names.some(p => globRe(p).test(n))).sort(); c.out('Listing...\n' + list.map(n => `${n}/${deb ? 'stable' : 'resolute'},now ${(H.pkgs[n] || PK[n]).v} amd64${H.pkgs[n] ? ' [installed]' : ''}`).join('\n') + '\n'); return 0; }
    case 'search': { const re = new RegExp(names.join('.*'), 'i'); c.out('Sorting...\nFull Text Search...\n' + Object.values(PK).filter(p => re.test(p.name) || re.test(p.desc)).map(p => `${p.name}/${deb ? 'stable' : 'resolute'} ${p.v} amd64${H.pkgs[p.name] ? ' [installed]' : ''}\n  ${p.desc}\n`).join('\n')); return 0; }
    case 'show': { const p = PK[names[0]]; if (!p) { c.err(`Error: No packages found\n`); return 100; } c.out(`Package: ${p.name}\nVersion: ${p.v}\nPriority: optional\nSection: admin\nMaintainer: Debian Maintainers\nInstalled-Size: ${kB(p.size)}\nDownload-Size: ${kB(Math.round(p.size / 3))}\nAPT-Manual-Installed: ${H.pkgs[p.name] ? 'yes' : 'no'}\nAPT-Sources: ${mirror[0]}/main amd64 Packages\nDescription: ${p.desc}\n\n`); return 0; }
    case 'policy': { const p = PK[names[0]]; if (!p) return 0; c.out(`${p.name}:\n  Installed: ${H.pkgs[p.name] ? H.pkgs[p.name].v : '(none)'}\n  Candidate: ${(H.upgradable || {})[p.name] || p.v}\n  Version table:\n *** ${p.v} 500\n        500 ${mirror[0]}/main amd64 Packages\n        100 /var/lib/dpkg/status\n`); return 0; }
    case 'install': case 'reinstall': {
      if (!isRoot(c)) return aptLock(c);
      if (!names.length) { c.out('Summary:\n  Upgrading: 0, Installing: 0, Removing: 0, Not Upgrading: ' + Object.keys(H.upgradable || {}).length + '\n'); return 0; }
      const todo = [], already = [];
      for (const n of names) { if (!PK[n]) { c.err(`Error: Unable to locate package ${n}\n`); return 100; } if (H.pkgs[n] && verb === 'install') already.push(n); else todo.push(n); }
      for (const n of already) c.out(`${n} is already the newest version (${H.pkgs[n].v}).\n`);
      const nu = Object.keys(H.upgradable || {}).length;
      if (!todo.length) { c.out(`Summary:\n  Upgrading: 0, Installing: 0, Removing: 0, Not Upgrading: ${nu}\n`); return 0; }
      const size = todo.reduce((s, n) => s + PK[n].size, 0); const root = H.mounts[0]; const r = dfRow(H, root);
      const plan = `Installing:\n  ${todo.join('  ')}\n\nSummary:\n  Upgrading: 0, Installing: ${todo.length}, Removing: 0, Not Upgrading: ${nu}\n  Download size: ${kB(Math.round(size / 3))}\n  Space needed: ${kB(size)} / ${fmt.hsize(r.avail)}B available\n\n`;
      if (r.avail < size * 1024 * 2) { c.out(plan); c.err(`Error: You don't have enough free space in /var/cache/apt/archives/.\n`); return 100; }
      const go = (io) => { const w = io || c; let k = 0; for (const n of todo) w.out(`Get:${++k} ${mirror[0]}/main amd64 ${n} amd64 ${PK[n].v} [${kB(Math.round(PK[n].size / 3))}]\n`); w.out(`Fetched ${kB(Math.round(size / 3))} in 0s (${kB(Math.round(size / 2))}/s)\n`);
        for (const n of todo) { w.out(`Selecting previously unselected package ${n}.\n(Reading database ... ${34512 + Object.keys(H.pkgs).length * 37} files and directories currently installed.)\nPreparing to unpack .../${n}_${PK[n].v.replace(/^\d+:/, '')}_amd64.deb ...\nUnpacking ${n} (${PK[n].v}) ...\n`); }
        for (const n of todo) { w.out(`Setting up ${n} (${PK[n].v}) ...\n`); installBins(H, n, L.now); const sub = mkc(c.ctx, { out: w.out, err: w.out }, [], {}); if (PK[n].post) PK[n].post(sub, L, H); }
        w.out(`Processing triggers for man-db (2.13.1-1) ...\n`); jlog(L, H, 'apt', `install ${todo.join(' ')}`, 6); L.st.apt = (L.st.apt || []).concat(todo.map(n => ({ host: H.name, n, op: 'install' }))); return 0; };
      c.out(plan);
      if (o.f.has('y')) return go();
      if (!c.interactive) { c.out('Continue? [Y/n] Abort.\n'); return 1; }
      return { ask: 'Continue? [Y/n] ', cont: (l, io) => { if (/^n/i.test(l.trim())) { io.out('Abort.\n'); return 1; } return go(io); } };
    }
    case 'remove': case 'purge': case 'autoremove': {
      if (!isRoot(c)) return aptLock(c);
      if (verb === 'autoremove') { c.out('Summary:\n  Upgrading: 0, Installing: 0, Removing: 0, Not Upgrading: 0\n'); return 0; }
      const todo = names.filter(n => H.pkgs[n]); for (const n of names) if (!PK[n]) { c.err(`Error: Unable to locate package ${n}\n`); return 100; } else if (!H.pkgs[n]) c.out(`Package '${n}' is not installed, so not removed\n`);
      if (!todo.length) { c.out('Summary:\n  Upgrading: 0, Installing: 0, Removing: 0, Not Upgrading: 0\n'); return 0; }
      if (todo.some(n => ['sudo', 'openssh-server', 'systemd', 'bash', 'apt', 'coreutils'].includes(n))) { c.out(`REMOVING:\n  ${todo.join('  ')}\n\n`); c.err('(simulation) On ne retire pas un composant critique ici : sur un vrai serveur, ce serait le meilleur moyen de perdre l\'accès.\n'); return 1; }
      const go = (io) => { const w = io || c; w.out(`(Reading database ... 35120 files and directories currently installed.)\n`); for (const n of todo) { for (const u of PK[n].units || []) if (H.svc[u] && H.svc[u].active !== 'inactive') stopUnit(L, H, u); w.out(`Removing ${n} (${PK[n].v}) ...\n`); for (const b of PK[n].bins) delete H.fs[b]; delete H.pkgs[n]; if (verb === 'purge' && PK[n].conf) for (const k of Object.keys(H.fs)) if (PK[n].conf.some(p => k === p || k.startsWith(p + '/'))) delete H.fs[k]; } w.out('Processing triggers for man-db (2.13.1-1) ...\n'); afterFw(L, H); return 0; };
      c.out(`REMOVING:\n  ${todo.join('  ')}\n\nSummary:\n  Upgrading: 0, Installing: 0, Removing: ${todo.length}, Not Upgrading: 0\n  Freed space: ${kB(todo.reduce((s, n) => s + PK[n].size, 0))}\n\n`);
      if (o.f.has('y')) return go(); if (!c.interactive) { c.out('Continue? [Y/n] Abort.\n'); return 1; }
      return { ask: 'Continue? [Y/n] ', cont: (l, io) => /^n/i.test(l.trim()) ? (io.out('Abort.\n'), 1) : go(io) };
    }
    case 'upgrade': case 'full-upgrade': {
      if (!isRoot(c)) return aptLock(c);
      const up = Object.keys(H.upgradable || {}); if (!up.length) { c.out('Summary:\n  Upgrading: 0, Installing: 0, Removing: 0, Not Upgrading: 0\n'); return 0; }
      const go = (io) => { const w = io || c; for (const n of up) { w.out(`Preparing to unpack .../${n}_${H.upgradable[n]}_amd64.deb ...\nUnpacking ${n} (${H.upgradable[n]}) over (${H.pkgs[n].v}) ...\n`); } for (const n of up) { w.out(`Setting up ${n} (${H.upgradable[n]}) ...\n`); H.pkgs[n] = { v: H.upgradable[n] }; } H.upgradable = {}; L.st.upgraded = (L.st.upgraded || []).concat(H.name); return 0; };
      c.out(`Upgrading:\n  ${up.join('  ')}\n\nSummary:\n  Upgrading: ${up.length}, Installing: 0, Removing: 0, Not Upgrading: 0\n  Download size: 2,489 kB\n  Space needed: 12.3 kB / ${fmt.hsize(dfRow(H, H.mounts[0]).avail)}B available\n\n`);
      if (o.f.has('y')) return go(); if (!c.interactive) { c.out('Continue? [Y/n] Abort.\n'); return 1; }
      return { ask: 'Continue? [Y/n] ', cont: (l, io) => /^n/i.test(l.trim()) ? (io.out('Abort.\n'), 1) : go(io) };
    }
    case 'history-list': c.out('ID  Command line                     Date and Time            Action   Changes\n1   apt install nginx                2026-10-02 14:12:31     Install  12\n'); return 0;
  }
  c.err(`Error: Invalid operation ${verb || ''}\n`.replace(' \n', '\n')); return 100;
};
C['apt-get'] = (c, a) => C.apt(c, a);
C['apt-cache'] = (c, a) => C.apt(c, a[0] === 'policy' ? a : ['show', ...a.slice(1)]);
C.dpkg = (c, args) => {
  const H = c.H; const o = opts(args); const nm = o.args;
  if (o.f.has('l')) { let list = Object.keys(H.pkgs).sort(); if (nm.length) list = Object.keys(PK).filter(n => nm.some(p => globRe(p).test(n))).sort(); if (!list.length) { c.err(`dpkg-query: no packages found matching ${nm.join(' ')}\n`); return 1; }
    const w = Math.max(15, ...list.map(n => n.length)), wv = Math.max(15, ...list.map(n => (H.pkgs[n] || PK[n]).v.length));
    c.out(`Desired=Unknown/Install/Remove/Purge/Hold\n| Status=Not/Inst/Conf-files/Unpacked/halF-conf/Half-inst/trig-aWait/Trig-pend\n|/ Err?=(none)/Reinst-required (Status,Err: uppercase=bad)\n||/ ${pad('Name', w)} ${pad('Version', wv)} Architecture Description\n+++-${'='.repeat(w)}-${'='.repeat(wv)}-============-${'='.repeat(40)}\n` + list.map(n => `${H.pkgs[n] ? 'ii' : 'un'}  ${pad(n, w)} ${pad(H.pkgs[n] ? H.pkgs[n].v : '<none>', wv)} ${pad(H.pkgs[n] ? 'amd64' : '<none>', 12)} ${H.pkgs[n] ? PK[n].desc : '(no description available)'}`).join('\n') + '\n'); return 0; }
  if (o.f.has('L')) { const p = PK[nm[0]]; if (!p || !H.pkgs[nm[0]]) { c.err(`dpkg-query: package '${nm[0]}' is not installed\nUse dpkg --contents (= dpkg-deb --contents) to list archive files contents.\n`); return 1; } c.out(['/.', ...new Set(p.bins.map(b => dirname(b))), ...p.bins, ...(p.conf || [])].join('\n') + '\n'); return 0; }
  if (o.f.has('S')) { const f = nm[0]; const p = Object.values(PK).find(x => x.bins.includes(f) || x.bins.some(b => basename(b) === f)); if (!p) { c.err(`dpkg-query: no path found matching pattern *${f}*\n`); return 1; } c.out(`${p.name}: ${p.bins.find(b => b === f || basename(b) === f)}\n`); return 0; }
  if (o.f.has('s')) { const p = PK[nm[0]]; if (!p || !H.pkgs[nm[0]]) { c.err(`dpkg-query: package '${nm[0]}' is not installed and no information is available\n`); return 1; } c.out(`Package: ${p.name}\nStatus: install ok installed\nVersion: ${H.pkgs[p.name].v}\nDescription: ${p.desc}\n`); return 0; }
  c.err('dpkg: error: need an action option\n\nType dpkg --help for help about installing and deinstalling packages [*];\nUse \'apt\' or \'aptitude\' for user-friendly package management;\n'); return 2;
};

// ===================================================================== disques
C.lsblk = (c, args) => { const H = c.H; c.out((args.includes('-f') ? H.lsblkF : H.lsblk) || ''); return 0; };
C.mount = (c, args) => { if (args.length) { if (!isRoot(c)) { c.err('mount: only root can do that\n'); return 1; } c.err('(simulation) les montages d\'Aurora sont fixes dans cet exercice.\n'); return 1; } c.out(c.H.mounts.map(m => `${m.dev} on ${m.mp} type ${m.fs} (${m.fs === 'tmpfs' ? 'rw,nosuid,nodev,relatime' : 'rw,relatime,errors=remount-ro'})`).join('\n') + '\n'); return 0; };
C.findmnt = (c, args) => { const H = c.H; const ms = args.filter(a => !a.startsWith('-')).length ? [mountOf(H, norm(args.filter(a => !a.startsWith('-'))[0], c.cwd))] : H.mounts; c.out('TARGET     SOURCE     FSTYPE OPTIONS\n' + ms.map(m => `${pad(m.mp, 10)} ${pad(m.dev, 10)} ${pad(m.fs, 6)} rw,relatime`).join('\n') + '\n'); return 0; };
C.lsof = (c, args) => {
  const H = c.H; if (!isRoot(c)) { c.out('COMMAND  PID    USER   FD   TYPE DEVICE SIZE/OFF   NODE NAME\n'); c.err('(simulation) sans sudo, lsof ne voit que tes propres processus.\n'); return 1; }
  const del = args.includes('+L1'); const rows = [];
  for (const h of H.held || []) { const p = H.procs.find(x => x.pid === h.pid); if (p) rows.push([p.comm, p.pid, p.user, '3w', 'REG', '8,2', h.sz, 0, hash(h.path) % 900000, h.path + ' (deleted)']); }
  if (!del) for (const p of H.procs) for (const f of p.holds || []) { const n = H.fs[f]; if (n) rows.push([p.comm, p.pid, p.user, '3w', 'REG', '8,2', fsz(n), 1, hash(f) % 900000, f]); }
  const filt = args.filter(a => !a.startsWith('-') && !a.startsWith('+')); let rs = rows; if (filt.length) rs = rows.filter(r => filt.some(f => r[9].startsWith(norm(f, c.cwd)))); if (args.includes('-i')) { const port = (/:(\d+)/.exec(args.join(' ')) || [])[1]; rs = []; for (const p of H.procs) for (const pt of p.ports || []) if (!port || pt.port === +port) rs.push([p.comm, p.pid, p.user, '6u', 'IPv4', hash(p.cmd) % 90000, '0t0', '', 'TCP', `${pt.addr === '0.0.0.0' ? '*' : pt.addr}:${pt.port} (LISTEN)`]); c.out('COMMAND   PID     USER   FD   TYPE DEVICE SIZE/OFF NODE NAME\n' + rs.map(r => `${pad(r[0], 9)} ${lpad(r[1], 5)} ${pad(r[2], 8)} ${pad(r[3], 4)} ${pad(r[4], 4)} ${lpad(r[5], 6)} ${lpad(r[6], 8)} ${pad(r[8], 4)} ${r[9]}`).join('\n') + '\n'); return rs.length ? 0 : 1; }
  if (!rs.length) return 1;
  c.out(`COMMAND    PID       USER   FD   TYPE DEVICE    SIZE/OFF NLINK   NODE NAME\n` + rs.map(r => `${pad(r[0], 9)} ${lpad(r[1], 5)} ${lpad(r[2], 10)} ${pad(r[3], 4)} ${pad(r[4], 4)} ${lpad(r[5], 6)} ${lpad(r[6], 11)} ${lpad(r[7], 5)} ${lpad(r[8], 6)} ${r[9]}`).join('\n') + '\n'); return 0;
};
// ---------------------------------------------------------------- tar / gzip
C.tar = (c, args) => {
  const H = c.H; let a0 = args.slice(); if (a0[0] && /^[a-zA-Z]+$/.test(a0[0])) a0[0] = '-' + a0[0];
  let mode = null, gz = false, verbose = false, file = null, dir = null; const paths = []; const excl = [];
  for (let i = 0; i < a0.length; i++) { const a = a0[i]; if (a.startsWith('--exclude=')) { excl.push(a.slice(10)); continue; } if (a === '-C' || a === '--directory') { dir = a0[++i]; continue; } if (a === '-f' || a === '--file') { file = a0[++i]; continue; } if (/^-[a-zA-Z]+$/.test(a)) { for (let k = 1; k < a.length; k++) { const ch = a[k]; if ('cxt'.includes(ch)) mode = ch; else if (ch === 'z') gz = true; else if (ch === 'v') verbose = true; else if (ch === 'f') { file = a.slice(k + 1) || a0[++i]; break; } else if (ch === 'C') { dir = a0[++i]; } } continue; } paths.push(a); }
  if (!mode) { c.err("tar: You must specify one of the '-Acdtrux', '--delete' or '--test-label' options\nTry 'tar --help' or 'tar --usage' for more information.\n"); return 2; }
  const base = dir ? norm(dir, c.cwd) : c.cwd;
  if (mode === 'c') {
    if (!paths.length) { c.err("tar: Cowardly refusing to create an empty archive\nTry 'tar --help' or 'tar --usage' for more information.\n"); return 2; }
    const ent = {}; let bad = false; let stripped = false; let total = 0;
    for (const p of paths) { const ap = norm(p, base); if (p.startsWith('/') && !stripped) { c.err("tar: Removing leading `/' from member names\n"); stripped = true; } const n = node(H, ap); if (!n) { c.err(`tar: ${p}: Cannot stat: No such file or directory\n`); bad = true; continue; }
      const all = [ap, ...(n.t === 'd' ? under(H, real(H, ap)).map(k => ap + k.slice(real(H, ap).length)) : [])];
      for (const k of all) { const kn = node(H, k, false); if (!kn) continue; const rel = (p.startsWith('/') ? k.slice(1) : (p.replace(/\/$/, '') + k.slice(ap.length))).replace(/^\.\//, ''); if (excl.some(e => globRe(e).test(basename(k)))) continue; if (kn.t === 'f' && !can(H, c.user, real(H, k), 'r')) { c.err(`tar: ${rel}: Cannot open: Permission denied\n`); bad = true; continue; } if (kn.t === 'd' && !can(H, c.user, real(H, k), 'r')) { c.err(`tar: ${rel}: Cannot open: Permission denied\n`); bad = true; continue; } ent[rel + (kn.t === 'd' ? '/' : '')] = { t: kn.t, m: kn.m, u: kn.u, g: kn.g, c: kn.c, sz: kn.sz, mt: kn.mt }; if (verbose) c.out(rel + (kn.t === 'd' ? '/' : '') + '\n'); total += fsz(kn); } }
    if (!file || file === '-') { c.err('(simulation) précise le fichier d\'archive avec -f.\n'); return 2; }
    const w = openWriter(c, file, false); if (w.err) { c.err(`tar (child): ${file}: Cannot open: ${w.err}\ntar (child): Error is not recoverable: exiting now\n`); return 2; } w.close();
    const n = node(H, norm(file, c.cwd)); n.bin = true; n.tar = { ent, gz }; n.gz = gz; n.sz = Math.max(gz ? 120 : 10240, Math.round(total * (gz ? 0.32 : 1.02)));
    if (diskFull(c.L, H, norm(file, c.cwd), 'root') && n.sz > 0) { c.err(`tar: ${file}: Wrote only 4096 of 10240 bytes\ntar: Error is not recoverable: exiting now\n`); return 2; }
    if (bad) { c.err('tar: Exiting with failure status due to previous errors\n'); return 2; }
    return 0;
  }
  const r = readFile(c, file || '-'); if (r.err) { c.err(`tar: ${file}: Cannot open: ${r.err}\ntar: Error is not recoverable: exiting now\n`); return 2; }
  const n = r.n; if (!n.tar) { c.err(gz ? '\ngzip: stdin: not in gzip format\ntar: Child returned status 1\ntar: Error is not recoverable: exiting now\n' : 'tar: This does not look like a tar archive\ntar: Exiting with failure status due to previous errors\n'); return 2; }
  if (mode === 't') { c.out(Object.keys(n.tar.ent).map(k => verbose ? `${modeStr(n.tar.ent[k])} ${uname(H, n.tar.ent[k].u)}/${gname(H, n.tar.ent[k].g)} ${lpad(fsz(n.tar.ent[k]), 8)} ${fmt.isot(n.tar.ent[k].mt).slice(0, 16)} ${k}` : k).join('\n') + '\n'); return 0; }
  for (const k of Object.keys(n.tar.ent)) { const dst = norm(k.replace(/\/$/, ''), base); const e = n.tar.ent[k]; if (e.t === 'd') { if (!H.fs[dst]) H.fs[dst] = { t: 'd', m: e.m, u: isRoot(c) ? e.u : pw(H, c.user).uid, g: isRoot(c) ? e.g : pw(H, c.user).gid, mt: e.mt }; } else { const par = real(H, dirname(dst)); if (!H.fs[par]) { c.err(`tar: ${k}: Cannot open: No such file or directory\n`); continue; } if (!can(H, c.user, par, 'w')) { c.err(`tar: ${k}: Cannot open: Permission denied\n`); continue; } H.fs[dst] = { t: 'f', m: e.m, u: isRoot(c) ? e.u : pw(H, c.user).uid, g: isRoot(c) ? e.g : pw(H, c.user).gid, c: e.c, sz: e.sz, mt: e.mt }; } if (verbose) c.out(k + '\n'); }
  return 0;
};
C.gzip = (c, args) => { const o = opts(args, '', { keep: 'k', decompress: 'd', stdout: 'c' }); if (o.f.has('d')) return C.gunzip(c, args.filter(a => a !== '-d')); let code = 0; for (const f of o.args) { const r = readFile(c, f); if (r.err) { c.err(`gzip: ${f}: ${r.err}\n`); code = 1; continue; } if (f.endsWith('.gz')) { c.err(`gzip: ${f} already has .gz suffix -- unchanged\n`); continue; } const w = openWriter(c, f + '.gz', false); if (w.err) { c.err(`gzip: ${f}.gz: ${w.err}\n`); code = 1; continue; } w.close(); const gn = node(c.H, norm(f + '.gz', c.cwd)); Object.assign(gn, { bin: true, gz: { c: r.n.c, sz: r.n.sz }, sz: Math.max(30, Math.round(fsz(r.n) * 0.09)), m: r.n.m, u: r.n.u, g: r.n.g, mt: r.n.mt }); if (!o.f.has('k')) delNode(c, r.p); } return code; };
C.gunzip = (c, args) => { const o = opts(args, '', { keep: 'k', stdout: 'c' }); let code = 0; for (const f of o.args) { const r = readFile(c, f); if (r.err) { c.err(`gzip: ${f}: ${r.err}\n`); code = 1; continue; } if (!r.n.gz) { c.err(`gzip: ${f}: not in gzip format\n`); code = 1; continue; } if (o.f.has('c')) { c.out(r.n.gz.c || ''); continue; } const out = f.replace(/\.gz$/, ''); const w = openWriter(c, out, false); if (w.err) { c.err(`gzip: ${out}: ${w.err}\n`); code = 1; continue; } w.write(r.n.gz.c || ''); w.close(); const on = node(c.H, norm(out, c.cwd)); if (r.n.gz.sz != null) on.sz = r.n.gz.sz; if (!o.f.has('k')) delNode(c, r.p); } return code; };
C.zcat = (c, args) => C.gunzip(c, ['-c', ...args]);
C.zgrep = (c, args) => { const f = args[args.length - 1]; const r = readFile(c, f); if (r.err || !r.n.gz) return C.grep(c, args); const sub = Object.assign({}, c, { inp: r.n.gz.c || '' }); return C.grep(Object.assign(sub, { io: Object.assign({}, c.io, { inp: r.n.gz.c || '' }) }), args.slice(0, -1)); };

// ===================================================================== logrotate
const LR_OPTS = new Set(['daily', 'weekly', 'monthly', 'yearly', 'hourly', 'rotate', 'compress', 'nocompress', 'delaycompress', 'nodelaycompress', 'missingok', 'nomissingok', 'notifempty', 'ifempty', 'copytruncate', 'nocopytruncate', 'create', 'nocreate', 'size', 'maxsize', 'minsize', 'maxage', 'dateext', 'nodateext', 'sharedscripts', 'nosharedscripts', 'postrotate', 'prerotate', 'endscript', 'su', 'olddir', 'include', 'compresscmd', 'compressext', 'tabooext', 'firstaction', 'lastaction', 'dateformat', 'extension', 'mail', 'nomail', 'copy', 'shred', 'nodelay', 'renamecopy', 'start', 'createolddir', 'noolddir']);
function lrParse(H, file, user, errs, seen = new Set()) {
  const n = node(H, file); if (!n) { errs.push(`error: cannot stat ${file}: No such file or directory`); return []; }
  if (n.t === 'd') { const out = []; for (const k of kids(H, real(H, file))) { if (/\.(dpkg-old|dpkg-dist|disabled|bak|swp|rpmsave)$|~$/.test(k)) continue; out.push(...lrParse(H, real(H, file) + '/' + k, user, errs, seen)); } return out; }
  if ((n.m & 0o022) && file !== '/etc/logrotate.conf') { errs.push(`error: Ignoring ${basename(file)} because of bad file mode - must be 0644 or 0444.`); return []; }
  const blocks = [], own = []; const glob0 = { opts: {} }; let cur = null; let inScript = false; const L2 = (n.c || '').split('\n');
  L2.forEach((raw, i) => { const l = raw.trim(); const ln = i + 1; if (!l || l.startsWith('#')) return; if (inScript) { if (l === 'endscript') inScript = false; else cur.opts[inScript] = (cur.opts[inScript] || '') + l + '\n'; return; }
    if (l.endsWith('{')) { const pats = l.slice(0, -1).trim().split(/\s+/).filter(Boolean); cur = { pats, opts: Object.assign({}, glob0.opts), file, ln }; return; }
    if (l === '}') { if (cur) { blocks.push(cur); own.push(cur); } cur = null; return; }
    const [k, ...v] = l.split(/\s+/); const tgt = cur || glob0;
    if (k === 'include') { if (!cur) blocks.push(...lrParse(H, v[0], user, errs, seen)); return; }
    if (!LR_OPTS.has(k)) { errs.push(`error: ${file}:${ln} unknown option '${k}' -- ignoring line`); return; }
    if (k === 'postrotate' || k === 'prerotate' || k === 'firstaction' || k === 'lastaction') { inScript = k; return; }
    if (k === 'rotate' && !/^\d+$/.test(v[0] || '')) { errs.push(`error: ${file}:${ln} bad rotation count '${v[0] || ''}'`); return; }
    if ((k === 'size' || k === 'maxsize' || k === 'minsize') && isNaN(parseSize(v[0] || ''))) { errs.push(`error: ${file}:${ln} unknown unit '${v[0] || ''}'`); return; }
    tgt.opts[k] = v.length ? v.join(' ') : true; if (['daily', 'weekly', 'monthly', 'yearly', 'hourly'].includes(k)) { ['daily', 'weekly', 'monthly', 'yearly', 'hourly'].filter(x => x !== k).forEach(x => delete tgt.opts[x]); } });
  if (cur) errs.push(`error: ${file}:${L2.length} missing '}' at end of file`);
  for (const b of own) for (const p of b.pats) { if (seen.has(p)) errs.push(`error: ${b.file}:${b.ln} duplicate log entry for ${p}`); seen.add(p); }
  return blocks;
}
function lrRun(c, conf, o) {
  const H = c.H, L = c.L; const errs = []; const msgs = []; const blocks = lrParse(H, conf, c.user, errs);
  H.lrState = H.lrState || {};
  if (o.debug) msgs.push('warning: logrotate in debug mode does nothing except printing debug messages!  Consider using verbose mode (-v) instead if this is not what you want.\n', `reading config file ${conf}`, 'Reading state from file: /var/lib/logrotate/status', 'Allocating hash table for state file, size 64 entries', '', `Handling ${blocks.length} logs`);
  let rotated = 0;
  for (const b of blocks) {
    const O = b.opts; const freq = O.hourly ? 'hourly' : O.daily ? 'after 1 days' : O.weekly ? 'weekly' : O.monthly ? 'monthly' : O.yearly ? 'yearly' : 'weekly'; const cnt = O.rotate != null ? +O.rotate : 0;
    if (o.debug || o.verbose) msgs.push('', `rotating pattern: ${b.pats.join(' ')}  ${O.size ? `${parseSize(O.size)} bytes` : freq} ${O.notifempty ? 'empty log files are not rotated' : 'empty log files are rotated'}, ${O.maxsize ? `only log files >= ${parseSize(O.maxsize)} bytes are rotated, ` : ''}(${cnt} rotations), old logs are removed`);
    const files = b.pats.flatMap(p => { const g = glob(H, p, '/'); return g.length ? g : (/[*?]/.test(p) ? [] : [p]); });
    if (!files.length && !O.missingok) errs.push(`error: stat of ${b.pats[0]} failed: No such file or directory`);
    for (const f of files) {
      const n = node(H, f); if (!n) { if (!O.missingok) errs.push(`error: stat of ${f} failed: No such file or directory`); else if (o.debug) msgs.push(`considering log ${f}`, `  log ${f} does not exist -- skipping`); continue; }
      const last = H.lrState[f] != null ? H.lrState[f] : (Date.UTC(loc(L.now).getUTCFullYear(), loc(L.now).getUTCMonth(), loc(L.now).getUTCDate()) - TZ);
      const per = O.hourly ? 36e5 : O.daily ? 864e5 : O.monthly ? 30 * 864e5 : O.yearly ? 365 * 864e5 : 7 * 864e5;
      let due = o.force || (O.size ? fsz(n) > parseSize(O.size) : (L.now - last >= per)); if (O.maxsize && fsz(n) > parseSize(O.maxsize)) due = true; if (O.minsize && fsz(n) < parseSize(O.minsize)) due = false; if (O.notifempty && !fsz(n)) due = false;
      if (o.debug || o.verbose) { msgs.push(`considering log ${f}`, `  Now: ${fmt.isot(L.now).slice(0, 16)}`, `  Last rotated at ${fmt.isot(last).slice(0, 16)}`); msgs.push(due ? '  log needs rotating' : (O.notifempty && !fsz(n) ? '  log does not need rotating (log is empty)' : '  log does not need rotating (log has been rotated at ' + fmt.isot(last).slice(0, 16) + ', which is less than a day ago)')); }
      if (!due) continue;
      if (o.debug || o.verbose) msgs.push(`rotating log ${f}, log->rotateCount is ${cnt}`, `renaming ${f}.${cnt}${O.compress ? '.gz' : ''} to ${f}.${cnt + 1}${O.compress ? '.gz' : ''} (rotatecount ${cnt}, logstart 1, i ${cnt}),`, O.copytruncate ? `copying ${f} to ${f}.1\ntruncating ${f}` : `renaming ${f} to ${f}.1`, O.create ? `creating new ${f} mode = 0${(O.create.split(' ')[0] || '0640').replace(/^0/, '')} uid = ${n.u} gid = ${n.g}` : '');
      if (o.debug) continue;
      rotated++;
      const ext = O.compress ? '.gz' : '';
      // décalage des anciennes archives
      for (let k = cnt; k >= 1; k--) { for (const e of ['', '.gz']) { const src = `${f}.${k}${e}`; if (H.fs[src]) { if (k >= cnt) delete H.fs[src]; else { H.fs[`${f}.${k + 1}${e}`] = H.fs[src]; delete H.fs[src]; } } } }
      if (cnt === 0) { /* rotate 0 : on supprime */ }
      const old = clone(n); old.mt = L.now;
      if (O.copytruncate) { n.c = ''; delete n.sz; n.mt = L.now; } else { delete H.fs[real(H, f)]; for (const p of H.procs) if ((p.holds || []).includes(f) && !(O.postrotate && /reload|restart|USR1|HUP|kill/.test(O.postrotate))) { H.held = H.held || []; /* le processus écrit encore dans l'ancien inode, désormais f.1 */ } if (O.create !== undefined && O.create !== false) { const cp = String(O.create === true ? '' : O.create).split(' '); H.fs[f] = { t: 'f', m: cp[0] ? parseInt(cp[0], 8) : n.m, u: cp[1] ? (pw(H, cp[1]) || { uid: n.u }).uid : n.u, g: cp[2] ? (gr(H, cp[2]) || { gid: n.g }).gid : n.g, c: '', mt: L.now }; } }
      if (cnt > 0) { if (O.compress && !O.delaycompress) { old.bin = true; old.gz = { c: old.c, sz: old.sz }; old.sz = Math.max(40, Math.round(fsz(n.t ? old : old) * 0.09)); old.c = ''; H.fs[`${f}.1.gz`] = old; } else { H.fs[`${f}.1`] = old; if (O.compress && O.delaycompress && H.fs[`${f}.2`]) { const o2 = H.fs[`${f}.2`]; H.fs[`${f}.2.gz`] = Object.assign(o2, { bin: true, gz: { c: o2.c, sz: o2.sz }, sz: Math.max(40, Math.round(fsz(o2) * 0.09)), c: '' }); delete H.fs[`${f}.2`]; } } }
      void ext;
      H.lrState[f] = L.now;
      if (O.postrotate && /systemctl (reload|restart) ([\w.-]+)/.test(O.postrotate)) { const m = /systemctl (reload|restart) ([\w.-]+)/.exec(O.postrotate); const u = unitName(m[2]); if (H.svc[u] && H.svc[u].active === 'active' && m[1] === 'restart') { stopUnit(L, H, u); startUnit(L, H, u, {}); } }
    }
  }
  return { errs, msgs, rotated };
}
C.logrotate = (c, args) => {
  const o = opts(args, 's', { debug: 'd', force: 'f', verbose: 'v' }); const conf = o.args[0];
  if (!conf) { c.err('logrotate 3.22.0 - Copyright (C) 1995-2001 Red Hat, Inc.\nThis may be freely redistributed under the terms of the GNU General Public License\n\nUsage: logrotate [-dfv?] [-d|--debug] [-f|--force] [-m|--mail=command] [-s|--state=statefile] [--skip-state-lock] [-v|--verbose] [-l|--log=logfile] [--version] [-?|--help] [--usage] [OPTION...] <configfile>\n'); return 1; }
  if (!isRoot(c) && !o.f.has('d')) { c.err('error: error creating output file /var/lib/logrotate/status.tmp: Permission denied\n'); return 1; }
  const r = lrRun(c, norm(conf, c.cwd), { debug: o.f.has('d'), force: o.f.has('f'), verbose: o.f.has('v') });
  if (r.msgs.length) c.out(r.msgs.filter(x => x !== null).join('\n') + '\n');
  if (r.errs.length) c.err(r.errs.join('\n') + '\n');
  c.L.st.logrotate = (c.L.st.logrotate || []).concat({ host: c.H.name, conf, debug: o.f.has('d'), force: o.f.has('f'), errs: r.errs.length, rotated: r.rotated });
  return r.errs.length ? 1 : 0;
};
X.lrParse = lrParse;

// ===================================================================== cron
const CRON_RANGE = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 7]], CRON_NAME = ['minute', 'hour', 'day of month', 'month', 'day of week'];
const MONN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], DOWN = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
function cronField(s, k) {
  const [lo, hi] = CRON_RANGE[k]; const set = new Set();
  for (const part of s.split(',')) {
    const m = /^(\*|[0-9a-z]+(?:-[0-9a-z]+)?)(?:\/(\d+))?$/i.exec(part); if (!m) return null;
    const val = v => { v = v.toLowerCase(); if (k === 3 && MONN.includes(v)) return MONN.indexOf(v) + 1; if (k === 4 && DOWN.includes(v)) return DOWN.indexOf(v); return /^\d+$/.test(v) ? +v : NaN; };
    let a, b; if (m[1] === '*') { a = lo; b = hi; } else { const r = m[1].split('-'); a = val(r[0]); b = r[1] != null ? val(r[1]) : a; if (m[2] && r[1] == null) b = hi; }
    if (isNaN(a) || isNaN(b) || a < lo || b > hi || a > b) return null;
    const st = m[2] ? +m[2] : 1; if (!st) return null; for (let x = a; x <= b; x += st) set.add(k === 4 && x === 7 ? 0 : x);
  }
  return set;
}
function cronLine(l, system) {
  const t = l.trim(); if (!t || t.startsWith('#')) return { skip: true }; if (/^[A-Za-z_][A-Za-z0-9_]*\s*=/.test(t)) return { env: t };
  const at = /^@(reboot|yearly|annually|monthly|weekly|daily|midnight|hourly)\s+(.*)$/.exec(t);
  let f, rest; if (at) { const map = { yearly: '0 0 1 1 *', annually: '0 0 1 1 *', monthly: '0 0 1 * *', weekly: '0 0 * * 0', daily: '0 0 * * *', midnight: '0 0 * * *', hourly: '0 * * * *', reboot: null }; if (!map[at[1]]) return { reboot: true, cmd: at[2] }; f = map[at[1]].split(' '); rest = at[2]; } else { const p = t.split(/\s+/); if (p.length < 6) return { err: 'bad ' + CRON_NAME[Math.min(p.length, 4)] }; f = p.slice(0, 5); rest = t.split(/\s+/).slice(5).join(' '); }
  const sets = []; for (let k = 0; k < 5; k++) { const s = cronField(f[k], k); if (!s) return { err: 'bad ' + CRON_NAME[k] }; sets.push(s); }
  let user = null, cmd = rest; if (system) { const m = /^(\S+)\s+(.*)$/.exec(rest); if (!m) return { err: 'bad username' }; user = m[1]; cmd = m[2]; }
  return { sets, user, cmd, star: f[2] === '*' || f[4] === '*' ? [f[2] === '*', f[4] === '*'] : [false, false] };
}
const cronMatch = (j, t) => { const d = loc(t); const [mi, h, dom, mo, dow] = j.sets; const domOk = dom.has(d.getUTCDate()), dowOk = dow.has(d.getUTCDay()); const dayOk = j.star[0] || j.star[1] ? domOk && dowOk : domOk || dowOk; return mi.has(d.getUTCMinutes()) && h.has(d.getUTCHours()) && mo.has(d.getUTCMonth() + 1) && dayOk; };
function cronJobs(H) {
  const jobs = [];
  const take = (file, user, system, ignored) => { const n = H.fs[file]; if (!n) return; lines(n.c || '').forEach((l, i) => { const r = cronLine(l, system); if (r.skip || r.env) return; jobs.push(Object.assign({ file, line: i + 1, user: system ? r.user : user, text: l, ignored }, r)); }); };
  for (const k of Object.keys(H.fs).filter(k => k.startsWith('/var/spool/cron/crontabs/'))) take(k, basename(k), false, null);
  take('/etc/crontab', null, true, null);
  for (const k of kids(H, '/etc/cron.d')) { const p = '/etc/cron.d/' + k; const n = H.fs[p]; let why = null; if (!/^[A-Za-z0-9_-]+$/.test(k)) why = 'nom de fichier ignoré par cron (seuls lettres, chiffres, - et _ ; pas de point)'; else if (n.u !== 0) why = 'WRONG FILE OWNER'; else if (n.m & 0o022) why = 'BAD FILE MODE'; else if (n.c && !n.c.endsWith('\n')) why = 'missing newline before EOF'; take(p, null, true, why); }
  return jobs;
}
X.cron = { cronLine, cronMatch, cronJobs };
C.crontab = (c, args) => {
  const H = c.H; const o = opts(args, 'u'); const who = o.v.u || c.user; if (o.v.u && !isRoot(c)) { c.err('must be privileged to use -u\n'); return 1; }
  const sp = '/var/spool/cron/crontabs/' + who;
  if (o.f.has('l')) { const n = H.fs[sp]; if (!n) { c.err(`no crontab for ${who}\n`); return 1; } c.out(n.c.replace(/^# DO NOT EDIT[^\n]*\n# \([^\n]*\n# \([^\n]*\n/, '')); return 0; }
  if (o.f.has('r')) { if (!H.fs[sp]) { c.err(`no crontab for ${who}\n`); return 1; } delete H.fs[sp]; return 0; }
  if (o.f.has('e')) { c.err(`(simulation) crontab -e ouvre un éditeur. Écris plutôt la table dans un fichier puis installe-la :\n  crontab -l > ma-table 2>/dev/null; echo "30 2 * * * /chemin/script.sh" >> ma-table; crontab ma-table\nou en une ligne : (crontab -l 2>/dev/null; echo "30 2 * * * /chemin/script.sh") | crontab -\n`); return 1; }
  const src = o.args[0]; let txt; if (!src || src === '-') txt = c.inp || ''; else { const r = readFile(c, src); if (r.err) { c.err(`${src}: ${r.err}\n`); return 1; } txt = r.c; }
  const errs = []; lines(txt).forEach((l, i) => { const r = cronLine(l, false); if (r.err) errs.push(`"${src && src !== '-' ? '/tmp/crontab.' + fakeB64(src, 6) : '-'}":${i}: ${r.err}`); });
  if (errs.length) { c.err(errs.join('\n') + '\nerrors in crontab file, can\'t install.\n'); return 1; }
  if (txt && !txt.endsWith('\n')) { c.err(`new crontab file is missing newline before EOF, can't install.\n`); return 1; }
  H.fs[sp] = { t: 'f', m: 0o600, u: (pw(H, who) || { uid: 0 }).uid, g: (gr(H, 'crontab') || { gid: 0 }).gid, c: `# DO NOT EDIT THIS FILE - edit the master and reinstall.\n# (${src && src !== '-' ? src : '-'} installed on ${fmt.date(c.L.now).replace(' CET', '')})\n# (Cron version -- $Id: crontab.c,v 2.13 1994/01/17 03:20:37 vixie Exp $)\n` + txt, mt: c.L.now };
  jlog(c.L, H, 'crontab', `(${who}) REPLACE (${who})`, 6); return 0;
};

// ===================================================================== résolution de noms
const ip2n = ip => ip.split('.').reduce((a, b) => a * 256 + +b, 0);
const inCidr = (ip, c) => { const [n, b] = c.split('/'); const bits = b == null ? 32 : +b; if (!/^\d+\.\d+\.\d+\.\d+$/.test(ip) || !/^\d+\.\d+\.\d+\.\d+$/.test(n)) return false; const m = bits ? (0xffffffff << (32 - bits)) >>> 0 : 0; return ((ip2n(ip) & m) >>> 0) === ((ip2n(n) & m) >>> 0); };
const isIp = s => /^\d+\.\d+\.\d+\.\d+$/.test(s || '');
function hostsLookup(H, name) { const n = H.fs['/etc/hosts']; if (!n) return null; for (const l of lines(n.c || '')) { const t = l.replace(/#.*/, '').trim().split(/\s+/); if (t.length < 2 || !isIp(t[0])) continue; if (t.slice(1).includes(name)) return { ip: t[0], name: t[1], alias: t.slice(2).join(' ') }; } return null; }
function resolvConf(H) { const n = H.fs['/etc/resolv.conf']; const t = n ? n.c || '' : ''; return { ns: [...t.matchAll(/^\s*nameserver\s+(\S+)/gm)].map(m => m[1]), search: ((/^\s*search\s+(.+)$/m.exec(t) || [])[1] || '').trim().split(/\s+/).filter(Boolean) }; }
function dnsQuery(L, H, name) { const rc = resolvConf(H); const ns = rc.ns.find(x => L.dnsServers.includes(x)); if (!ns) return { err: 'timeout', ns: rc.ns[0] }; const cands = name.endsWith('.') ? [name.slice(0, -1)] : name.includes('.') ? [name, ...rc.search.map(s => name + '.' + s)] : [...rc.search.map(s => name + '.' + s), name]; for (const q of cands) if (L.dns[q.toLowerCase()]) return { ip: L.dns[q.toLowerCase()], name: q, ns }; return { nx: true, ns }; }
function resolve(L, H, name, useHosts = true) {
  if (!name) return null; if (isIp(name)) return { ip: name, name };
  if (name === 'localhost' || name === H.name) { const h = useHosts && hostsLookup(H, name); return h || { ip: name === 'localhost' ? '127.0.0.1' : H.ip, name }; }
  if (useHosts) { const h = hostsLookup(H, name); if (h) return h; }
  const r = dnsQuery(L, H, name); return r.ip ? { ip: r.ip, name: r.name } : null;
}
X.resolve = resolve;
const hostByIp = (L, ip) => Object.values(L.H).find(h => h.ip === ip) || null;
const extByIp = (L, ip) => (L.ext || {})[ip] || null;

// ===================================================================== pare-feu : nftables
const SVC = { ssh: 22, http: 80, https: 443, domain: 53, snmp: 161, smtp: 25, ntp: 123, 'http-alt': 8080 };
function nftTok(s) { const T = []; let i = 0; while (i < s.length) { const c = s[i]; if (/\s/.test(c)) { i++; continue; } if (c === '"') { const e = s.indexOf('"', i + 1); T.push({ v: s.slice(i + 1, e < 0 ? s.length : e), q: true, at: i }); i = e < 0 ? s.length : e + 1; continue; } if (c === '{') { const e = s.indexOf('}', i); if (e < 0) return { err: i }; T.push({ set: s.slice(i + 1, e).split(',').map(x => x.trim().replace(/^"|"$/g, '')).filter(Boolean), at: i }); i = e + 1; continue; } if (c === ';') { T.push({ v: ';', at: i }); i++; continue; } let w = ''; const at = i; while (i < s.length && !/[\s{};"]/.test(s[i])) w += s[i++]; T.push({ v: w, at }); } return T; }
function nftRule(txt, defs) {
  const src = txt.replace(/\$([A-Za-z_][A-Za-z0-9_]*)/g, (m, k) => defs && defs[k] != null ? defs[k] : m);
  const T = nftTok(src); if (T.err != null) return { err: 'syntax error, unexpected end of file', at: T.err };
  const m = []; let v = null, i = 0; const vals = t => t.set || [t.v];
  const port = x => { const r = /^(\w[\w-]*?)(?:-(\d+))?$/.exec(x); if (!r) return null; const a = SVC[r[1]] != null ? SVC[r[1]] : +r[1]; if (isNaN(a)) return null; return [a, r[2] ? +r[2] : a]; };
  const bad = t => ({ err: 'syntax error, unexpected ' + (t ? (/^\d/.test(t.v || '') ? 'number' : 'string') : 'end of file'), at: t ? t.at : src.length, len: t && t.v ? t.v.length : 1 });
  while (i < T.length) {
    const t = T[i]; const w = t.v;
    if (w === 'ct' && T[i + 1] && T[i + 1].v === 'state') { const s = vals(T[i + 2] || {}).flatMap(x => x.split(',')).map(x => x.trim()).filter(Boolean); if (!T[i + 2] || s.some(x => !['established', 'related', 'invalid', 'new', 'untracked'].includes(x))) return bad(T[i + 2]); m.push({ k: 'ct', s: s.flatMap(x => x.split(',')) }); i += 3; continue; }
    if (w === 'iif' || w === 'iifname') { m.push({ k: 'iif', v: vals(T[i + 1] || {}) }); i += 2; continue; }
    if (w === 'oif' || w === 'oifname') { i += 2; continue; }
    if (w === 'ip' && T[i + 1] && (T[i + 1].v === 'saddr' || T[i + 1].v === 'daddr')) { const s = vals(T[i + 2] || {}); if (!T[i + 2] || s.some(x => !/^\d+\.\d+\.\d+\.\d+(\/\d+)?$/.test(x))) return bad(T[i + 2]); m.push({ k: T[i + 1].v, v: s }); i += 3; continue; }
    if (w === 'ip' && T[i + 1] && T[i + 1].v === 'protocol') { m.push({ k: 'l4', v: vals(T[i + 2] || {}) }); i += 3; continue; }
    if (w === 'ip6') { m.push({ k: 'never' }); i += 3; continue; }
    if ((w === 'tcp' || w === 'udp') && T[i + 1] && (T[i + 1].v === 'dport' || T[i + 1].v === 'sport')) { const ps = vals(T[i + 2] || {}).map(port); if (!T[i + 2] || ps.some(x => !x)) return bad(T[i + 2]); m.push({ k: T[i + 1].v, proto: w, v: ps }); i += 3; continue; }
    if (w === 'meta' && T[i + 1] && T[i + 1].v === 'l4proto') { m.push({ k: 'l4', v: vals(T[i + 2] || {}) }); i += 3; continue; }
    if (w === 'icmp' && T[i + 1] && T[i + 1].v === 'type') { m.push({ k: 'l4', v: ['icmp'] }); i += 3; continue; }
    if (w === 'icmpv6') { m.push({ k: 'never' }); i += 3; continue; }
    if (w === 'counter') { i++; while (T[i] && (T[i].v === 'packets' || T[i].v === 'bytes')) i += 2; continue; }
    if (w === 'log') { i++; while (T[i] && ['prefix', 'level', 'flags'].includes(T[i].v)) i += 2; continue; }
    if (w === 'limit') { i += 3; while (T[i] && (T[i].v === 'burst' || T[i].v === 'packets')) i++; continue; }
    if (w === 'accept' || w === 'drop') { v = w; i++; continue; }
    if (w === 'reject') { v = 'reject'; i++; if (T[i] && T[i].v === 'with') i += 3; continue; }
    if (w === 'jump' || w === 'goto') { v = 'jump:' + (T[i + 1] || {}).v; i += 2; continue; }
    if (w === 'return') { v = 'return'; i++; continue; }
    if (w === 'tcp' && T[i + 1] && T[i + 1].v === 'flags') { i += 3; continue; }
    return bad(t);
  }
  const norm2 = src.trim().replace(/\s+/g, ' ').replace(/\{\s*/g, '{ ').replace(/\s*\}/g, ' }').replace(/\s*,\s*/g, ', ').replace(/ct state \{ ([^}]*) \}/, (x, a) => 'ct state ' + a.replace(/, /g, ',')).replace(/(iifname?) ([^"\s]+)/, '$1 "$2"').replace(/\bcounter(?! packets)/, 'counter packets 0 bytes 0');
  return { m, v, txt: norm2 };
}
function nftParse(text, file) {
  const out = { tables: [] }; const defs = {}; let tb = null, ch = null; const L2 = text.split('\n');
  const E = (ln, col, msg, len = 1) => ({ err: `${file}:${ln + 1}:${col + 1}-${col + len}: Error: ${msg}\n${L2[ln]}\n${L2[ln].slice(0, col).replace(/[^\t]/g, ' ')}${'^'.repeat(len)}` });
  for (let k = 0; k < L2.length; k++) {
    let l = L2[k].replace(/#.*$/, ''); const lead = l.length - l.trimStart().length; l = l.trim(); if (!l) continue;
    let m;
    if (/^flush ruleset;?$/.test(l)) { out.tables = []; out.flushed = true; continue; }
    if ((m = /^define\s+(\w+)\s*=\s*(.+?);?$/.exec(l))) { defs[m[1]] = m[2]; continue; }
    if ((m = /^(?:add\s+)?table\s+(inet|ip|ip6|netdev|bridge|arp)\s+(\w+)\s*\{$/.exec(l))) { tb = { fam: m[1], name: m[2], chains: [] }; out.tables.push(tb); continue; }
    if ((m = /^(?:add\s+)?chain\s+(\w+)\s*\{$/.exec(l))) { if (!tb) return E(k, lead, 'syntax error, unexpected chain'); ch = { name: m[1], hook: null, policy: 'accept', rules: [] }; tb.chains.push(ch); continue; }
    if (l === '}') { if (ch) ch = null; else if (tb) tb = null; else return E(k, lead, "syntax error, unexpected '}'"); continue; }
    if (/^type\s/.test(l)) { if (!ch) return E(k, lead, 'syntax error, unexpected type'); const hm = /^type\s+filter\s+hook\s+(input|output|forward|prerouting|postrouting)\s+priority\s+(filter|[-\d]+)\s*;?\s*(?:policy\s+(accept|drop)\s*;?)?$/.exec(l); if (!hm) return E(k, lead, 'syntax error, unexpected string', l.length); ch.hook = hm[1]; if (hm[3]) ch.policy = hm[3]; continue; }
    if ((m = /^policy\s+(accept|drop)\s*;?$/.exec(l))) { if (!ch) return E(k, lead, 'syntax error'); ch.policy = m[1]; continue; }
    if (!ch) return E(k, lead, 'syntax error, unexpected string', l.split(/\s/)[0].length);
    const r = nftRule(l.replace(/;$/, ''), defs); if (r.err) return E(k, lead + r.at, r.err, r.len || 1);
    ch.rules.push(r);
  }
  if (ch || tb) return { err: `${file}:${L2.length}:1-1: Error: syntax error, unexpected end of file\n` };
  return out;
}
function nftLoadFile(L, H, f) { const n = node(H, f); if (!n) return { err: `Error: Could not process rule: No such file or directory\n${f}` }; const r = nftParse(n.c || '', f); if (r.err) return r; if (r.flushed || !H.nft) H.nft = { tables: [] }; for (const t of r.tables) { const ex = H.nft.tables.findIndex(x => x.fam === t.fam && x.name === t.name); if (ex >= 0) H.nft.tables[ex] = t; else H.nft.tables.push(t); } return { ok: true }; }
X.nft = { nftParse, nftRule, nftLoadFile };
function nftEval(H, p) {
  if (!H.nft) return 'accept';
  const tests = { ct: m => m.s.includes(p.state === 'established' ? 'established' : 'new'), iif: m => m.v.includes(p.iif || 'eth0'), saddr: m => m.v.some(c => inCidr(p.src, c)), daddr: m => m.v.some(c => inCidr(p.dst || H.ip, c)), dport: m => p.proto === m.proto && m.v.some(([a, b]) => p.dport >= a && p.dport <= b), sport: m => p.proto === m.proto, l4: m => m.v.some(x => x === p.proto || (x === 'icmp' && p.proto === 'icmp') || x === 'ipv6-icmp' && false), never: () => false };
  const runChain = (t, ch, depth) => { for (const r of ch.rules) { if (!r.m.every(m => tests[m.k](m))) continue; if (!r.v) continue; if (r.v.startsWith('jump:')) { const sub = t.chains.find(c => c.name === r.v.slice(5)); if (sub && depth < 5) { const v = runChain(t, sub, depth + 1); if (v) return v; } continue; } if (r.v === 'return') return null; return r.v; } return null; };
  for (const t of H.nft.tables) { if (!['inet', 'ip'].includes(t.fam)) continue; for (const ch of t.chains.filter(c => c.hook === 'input')) { const v = runChain(t, ch, 0) || ch.policy; if (v !== 'accept') return v; } }
  return 'accept';
}
// ufw (Ubuntu)
function ufwEval(H, p) { const U = H.ufw; if (!U || !U.active) return 'accept'; if (p.state === 'established' || p.iif === 'lo') return 'accept'; if (p.proto === 'icmp') return 'accept';
  for (const r of U.rules) { if (r.v6) continue; if (r.from !== 'any' && !inCidr(p.src, r.from)) continue; if (r.port != null && !(p.dport >= r.port[0] && p.dport <= r.port[1])) continue; if (r.proto && r.proto !== p.proto) continue; return r.act === 'allow' || r.act === 'limit' ? 'accept' : r.act === 'reject' ? 'reject' : 'drop'; }
  return U.def === 'allow' ? 'accept' : U.def === 'reject' ? 'reject' : 'drop'; }
function fwVerdict(L, T, p) { if (p.src === T.ip || p.src === '127.0.0.1') p.iif = 'lo'; const a = nftEval(T, p); if (a !== 'accept') return a; return ufwEval(T, p); }
X.fwVerdict = fwVerdict;
// après un changement de pare-feu : les sessions SSH des onglets survivent-elles ?
function afterFw(L, H) { for (const S of L.sessions || []) { if (!S.via || S.console) continue; const T = L.H[S.home]; if (!T || (H && T !== H)) continue; const v = fwVerdict(L, T, { src: L.H[S.via].ip, proto: 'tcp', dport: 22, state: 'established' }); if (v !== 'accept') S.broken = true; } }
X.afterFw = afterFw;
function onWrite() { /* rien : les services relisent leurs fichiers au démarrage / rechargement */ }

C.nft = (c, args) => {
  const H = c.H, L = c.L; const a = args.slice(); const check = a.includes('-c') || a.includes('--check'); const handles = a.includes('-a'); const rest = a.filter(x => !['-c', '--check', '-a', '-n', '-s'].includes(x));
  if (!isRoot(c)) { c.err('Error: cache initialization failed: Operation not permitted\n'); return 1; }
  if (rest[0] === '-f' || rest[0] === '--file') { const f = rest[1]; const n = node(H, norm(f, c.cwd)); if (!n) { c.err(`Error: Could not process rule: No such file or directory\n${f}\n`); return 1; } const r = nftParse(n.c || '', f); if (r.err) { c.err(r.err.replace(/\n?$/, '\n')); return 1; } if (check) return 0; nftLoadFile(L, H, norm(f, c.cwd)); L.st.nftLoads = (L.st.nftLoads || 0) + 1; afterFw(L, H); return 0; }
  const show = tabs => tabs.map(t => `table ${t.fam} ${t.name} {\n` + t.chains.map(ch => `\tchain ${ch.name} {\n${ch.hook ? `\t\ttype filter hook ${ch.hook} priority filter; policy ${ch.policy};\n` : ''}` + ch.rules.map((r, k) => `\t\t${r.txt}${handles ? ` # handle ${k + 4}` : ''}\n`).join('') + '\t}\n').join('') + '}\n').join('');
  if (rest[0] === 'list') { const tabs = (H.nft || { tables: [] }).tables; if (rest[1] === 'ruleset') { c.out(show(tabs)); return 0; } if (rest[1] === 'tables') { c.out(tabs.map(t => `table ${t.fam} ${t.name}`).join('\n') + (tabs.length ? '\n' : '')); return 0; } if (rest[1] === 'table') { const t = tabs.find(x => x.fam === rest[2] && x.name === rest[3]); if (!t) { c.err(`Error: No such file or directory\nlist table ${rest[2]} ${rest[3]}\n${' '.repeat(11)}${'^'.repeat((rest[3] || '').length)}\n`); return 1; } c.out(show([t])); return 0; } if (rest[1] === 'chain') { const t = tabs.find(x => x.fam === rest[2] && x.name === rest[3]); const ch = t && t.chains.find(x => x.name === rest[4]); if (!ch) { c.err('Error: No such file or directory\n'); return 1; } c.out(show([{ fam: t.fam, name: t.name, chains: [ch] }])); return 0; } }
  if (rest[0] === 'flush' && rest[1] === 'ruleset') { H.nft = null; afterFw(L, H); return 0; }
  if ((rest[0] === 'add' || rest[0] === 'insert') && rest[1] === 'rule') { const [fam, tn, cn] = rest.slice(2, 5); const t = H.nft && H.nft.tables.find(x => x.fam === fam && x.name === tn); const ch = t && t.chains.find(x => x.name === cn); if (!ch) { c.err(`Error: No such file or directory; did you mean table ‘filter’ in family inet?\n${rest.join(' ')}\n`); return 1; } const r = nftRule(rest.slice(5).join(' ')); if (r.err) { const line = rest.join(' '); c.err(`Error: ${r.err}\n${line}\n${' '.repeat(line.length - rest.slice(5).join(' ').length + r.at)}${'^'.repeat(r.len || 1)}\n`); return 1; } if (rest[0] === 'add') ch.rules.push(r); else ch.rules.unshift(r); afterFw(L, H); return 0; }
  if (rest[0] === 'delete' && rest[1] === 'rule') { const [fam, tn, cn, , hd] = rest.slice(2); const t = H.nft && H.nft.tables.find(x => x.fam === fam && x.name === tn); const ch = t && t.chains.find(x => x.name === cn); if (!ch || !ch.rules[+hd - 4]) { c.err('Error: Could not process rule: No such file or directory\n'); return 1; } ch.rules.splice(+hd - 4, 1); afterFw(L, H); return 0; }
  if (rest[0] === 'add' && (rest[1] === 'table' || rest[1] === 'chain')) { c.err('(simulation) crée tables et chaînes dans /etc/nftables.conf, puis nft -f /etc/nftables.conf.\n'); return 1; }
  c.err(`Error: syntax error, unexpected ${rest[0] ? 'string' : 'end of file'}\n${rest.join(' ')}\n^\n`); return 1;
};
C.ufw = (c, args) => {
  const H = c.H, L = c.L; if (!isRoot(c)) { c.err('ERROR: You need to be root to run this script\n'); return 1; }
  const U = H.ufw = H.ufw || { active: false, def: 'deny', rules: [] }; const [verb, ...r] = args;
  const label = x => `${x.port ? (x.port[0] === x.port[1] ? x.port[0] : x.port[0] + ':' + x.port[1]) + (x.proto ? '/' + x.proto : '') : 'Anywhere'}${x.app ? x.app : ''}${x.v6 ? ' (v6)' : ''}`;
  const tbl = (verbose, num) => { const rows = U.rules.map((x, k) => [(num ? `[${lpad(k + 1, 2)}] ` : '') + (x.app || label(x)), (x.act.toUpperCase() + (verbose || num ? ' IN' : '')), x.from === 'any' ? 'Anywhere' + (x.v6 ? ' (v6)' : '') : x.from]); return `To                         Action      From\n--                         ------      ----\n` + rows.map(rw => `${pad(rw[0], 26)} ${pad(rw[1], 11)} ${rw[2]}`).join('\n') + '\n'; };
  switch (verb) {
    case 'status': if (!U.active) { c.out('Status: inactive\n'); return 0; } c.out(`Status: active\n${r[0] === 'verbose' ? `Logging: on (low)\nDefault: ${U.def} (incoming), allow (outgoing), disabled (routed)\nNew profiles: skip\n` : ''}\n${tbl(r[0] === 'verbose', r[0] === 'numbered')}`); return 0;
    case 'enable': { const go = (io) => { U.active = true; (io || c).out('Firewall is active and enabled on system startup\n'); afterFw(L, H); return 0; }; if (!c.interactive) return go(); return { ask: 'Command may disrupt existing ssh connections. Proceed with operation (y|n)? ', cont: (l, io) => /^y/i.test(l) ? go(io) : (io.out('Aborted\n'), 0) }; }
    case 'disable': U.active = false; c.out('Firewall stopped and disabled on system startup\n'); return 0;
    case 'reset': U.rules = []; U.active = false; c.out('Resetting all rules to installed defaults. Proceed with operation (y|n)? y\nBacking up \'user.rules\' to \'/etc/ufw/user.rules.20261207_094712\'\n'); return 0;
    case 'default': { const p = r[0]; if (!['allow', 'deny', 'reject'].includes(p)) { c.err('ERROR: Invalid syntax\n'); return 1; } if ((r[1] || 'incoming') === 'incoming') U.def = p; c.out(`Default ${r[1] || 'incoming'} policy changed to '${p}'\n(be sure to update your rules accordingly)\n`); afterFw(L, H); return 0; }
    case 'app': c.out('Available applications:\n  OpenSSH\n'); return 0;
    case 'allow': case 'deny': case 'reject': case 'limit': {
      const x = { act: verb, from: 'any', port: null, proto: null }; let i = 0;
      if (r[0] && /^(\d+)(?::(\d+))?(?:\/(tcp|udp))?$/.test(r[0])) { const m = /^(\d+)(?::(\d+))?(?:\/(tcp|udp))?$/.exec(r[0]); x.port = [+m[1], +(m[2] || m[1])]; x.proto = m[3] || null; }
      else if (r[0] === 'OpenSSH' || r[0] === 'ssh') { x.port = [22, 22]; x.proto = 'tcp'; if (r[0] === 'OpenSSH') x.app = 'OpenSSH'; }
      else { while (i < r.length) { const k = r[i]; if (k === 'from') { x.from = r[i + 1] === 'any' ? 'any' : r[i + 1]; i += 2; } else if (k === 'to') i += 2; else if (k === 'port') { const pp = r[i + 1].split(':'); x.port = [+pp[0], +(pp[1] || pp[0])]; i += 2; } else if (k === 'proto') { x.proto = r[i + 1]; i += 2; } else if (k === 'in' || k === 'on') i += k === 'on' ? 2 : 1; else { c.err('ERROR: Wrong number of arguments\n'); return 1; } } if (x.from !== 'any' && !/^\d+\.\d+\.\d+\.\d+(\/\d+)?$/.test(x.from)) { c.err('ERROR: Bad source address\n'); return 1; } }
      if (U.rules.some(y => JSON.stringify(y) === JSON.stringify(x))) { c.out('Skipping adding existing rule\n' + (x.from === 'any' ? 'Skipping adding existing rule (v6)\n' : '')); return 0; }
      U.rules.push(x); let out = 'Rule added\n'; if (x.from === 'any') { U.rules.push(Object.assign({}, x, { v6: true })); out += 'Rule added (v6)\n'; } c.out(out); afterFw(L, H); return 0; }
    case 'delete': { if (/^\d+$/.test(r[0] || '')) { const k = +r[0] - 1; const x = U.rules[k]; if (!x) { c.err('ERROR: Could not find rule \'' + r[0] + '\'\n'); return 1; } const go = io => { U.rules.splice(k, 1); (io || c).out('Rule deleted\n'); afterFw(L, H); return 0; }; if (!c.interactive) return go(); return { ask: `Deleting:\n ${x.act} ${x.app || label(x)}${x.from !== 'any' ? ' from ' + x.from : ''}\nProceed with operation (y|n)? `, cont: (l, io) => /^y/i.test(l) ? go(io) : (io.out('Aborted\n'), 0) }; } const before = U.rules.length; const sub = r.join(' '); U.rules = U.rules.filter(x => !(`${x.act} ${label(x).replace(' (v6)', '')}` === sub)); c.out(before !== U.rules.length ? 'Rule deleted\nRule deleted (v6)\n' : 'Could not delete non-existent rule\n'); afterFw(L, H); return 0; }
  }
  c.err(`ERROR: Invalid syntax\n\nUsage: ufw COMMAND\n`); return 1;
};

// ===================================================================== nginx
const NGX = { user: [1, 2], worker_processes: [1, 1], pid: [1, 1], include: [1, 1], error_log: [1, 2], access_log: [1, 9], events: 'b', http: 'b', server: 'b', location: 'b2', upstream: 'b1', types: 'b', worker_connections: [1, 1], multi_accept: [1, 1], sendfile: [1, 1], tcp_nopush: [1, 1], types_hash_max_size: [1, 1], default_type: [1, 1], gzip: [1, 1], ssl_protocols: [1, 9], ssl_prefer_server_ciphers: [1, 1], listen: [1, 9], server_name: [1, 99], root: [1, 1], index: [1, 99], try_files: [2, 99], proxy_pass: [1, 1], proxy_set_header: [2, 2], return: [1, 2], ssl_certificate: [1, 1], ssl_certificate_key: [1, 1], add_header: [2, 3], client_max_body_size: [1, 1], server_tokens: [1, 1], keepalive_timeout: [1, 2], charset: [1, 1], autoindex: [1, 1], deny: [1, 1], allow: [1, 1], alias: [1, 1], expires: [1, 1], rewrite: [2, 3], error_page: [2, 99], load_module: [1, 1], ssl_session_cache: [1, 2], ssl_session_timeout: [1, 1], http2: [1, 1], proxy_read_timeout: [1, 1], log_format: [2, 99] };
function nginxTest(H) {
  const errs = []; const listen = new Set(); const servers = []; let fatal = null;
  const parseFile = (file, ctxStack) => {
    const n = node(H, file); if (!n) { fatal = `nginx: [emerg] open() "${file}" failed (2: No such file or directory)`; return; }
    const src = n.c || ''; let i = 0, line = 1; let toks = []; let tokLine = 1;
    const stack = ctxStack; const cur = () => stack[stack.length - 1];
    while (i <= src.length && !fatal) {
      const ch = src[i];
      if (ch === undefined) break;
      if (ch === '\n') { line++; i++; continue; } if (/\s/.test(ch)) { i++; continue; }
      if (ch === '#') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (ch === ';' || ch === '{' || ch === '}') {
        if (ch === '}' ) { if (toks.length) { fatal = `nginx: [emerg] unexpected "}" in ${file}:${line}`; return; } if (stack.length <= 1 || stack[stack.length - 1].file !== file && stack.length <= ctxStack.base) { fatal = `nginx: [emerg] unexpected "}" in ${file}:${line}`; return; } stack.pop(); i++; continue; }
        if (!toks.length) { fatal = `nginx: [emerg] unexpected "${ch}" in ${file}:${line}`; return; }
        const [d, ...a] = toks; const spec = cur().d === 'types' ? [1, 99] : NGX[d];
        if (!spec) { fatal = `nginx: [emerg] unknown directive "${d}" in ${file}:${tokLine}`; return; }
        if (ch === '{') { if (typeof spec !== 'string') { fatal = `nginx: [emerg] directive "${d}" has no opening "{" in ${file}:${line}`.replace('has no opening', 'is not terminated by ";"'); return; } const blk = { d, a, file, kids: [] }; cur().kids.push(blk); stack.push(blk); if (d === 'server') servers.push(blk); }
        else { if (typeof spec === 'string') { fatal = `nginx: [emerg] directive "${d}" has no opening "{" in ${file}:${line}`; return; } if (a.length < spec[0] || a.length > spec[1]) { fatal = `nginx: [emerg] invalid number of arguments in "${d}" directive in ${file}:${line}`; return; }
          cur().kids.push({ d, a, file, line });
          if (d === 'include') { const pat = a[0].startsWith('/') ? a[0] : '/etc/nginx/' + a[0]; const fs2 = /[*?]/.test(pat) ? glob(H, pat, '/') : [pat]; const base = stack.length; for (const f of fs2) { if (fatal) return; const sub = stack.slice(); sub.base = base; parseFile(f, sub); if (sub.length !== base && !fatal) fatal = `nginx: [emerg] unexpected end of file, expecting "}" in ${f}:${(node(H, f).c || '').split('\n').length}`; } }
          if (d === 'listen') { const pm = /(\d+)$/.exec(a[0].split(':').pop()); if (pm) listen.add(+pm[1]); }
          if (d === 'ssl_certificate' || d === 'ssl_certificate_key') { if (!node(H, a[0])) { fatal = `nginx: [emerg] cannot load certificate${d.endsWith('key') ? ' key' : ''} "${a[0]}": BIO_new_file() failed (SSL: error:80000002:system library::No such file or directory:calling fopen(${a[0]}, r) error:10000080:BIO routines::no such file)`; return; } } }
        toks = []; i++; continue;
      }
      if (!toks.length) tokLine = line;
      let w = ''; if (ch === '"' || ch === "'") { const e = src.indexOf(ch, i + 1); w = src.slice(i + 1, e); i = e + 1; } else { while (i < src.length && !/[\s;{}]/.test(src[i])) w += src[i++]; }
      toks.push(w);
    }
    if (!fatal && toks.length) fatal = `nginx: [emerg] unexpected end of file, expecting ";" or "}" in ${file}:${line}`;
  };
  const root = { d: 'main', kids: [] }; const st = [root]; st.base = 1; parseFile('/etc/nginx/nginx.conf', st);
  if (!fatal && st.length > 1) fatal = `nginx: [emerg] unexpected end of file, expecting "}" in /etc/nginx/nginx.conf:${(node(H, '/etc/nginx/nginx.conf').c || '').split('\n').length}`;
  if (fatal) return { err: [fatal], listen: [] };
  return { err: null, listen: [...listen].sort((a, b) => a - b), servers };
}
X.nginxTest = nginxTest;
C.nginx = (c, args) => {
  const H = c.H, L = c.L; if (args.includes('-v') || args.includes('-V')) { c.err('nginx version: nginx/1.26.3\n'); return 0; }
  if (args.includes('-t') || args.includes('-T')) { const r = nginxTest(H); const ts = `${fmt.iso(L.now).replace(/-/g, '/')} ${fmt.hms(L.now)}`; const pid = H.nextPid++;
    if (!isRoot(c)) { c.err(`nginx: [alert] could not open error log file: open() "/var/log/nginx/error.log" failed (13: Permission denied)\n`); if (r.err) { c.err(r.err.map(x => x.replace('nginx: [emerg]', `${ts} [emerg] ${pid}#${pid}:`)).join('\n') + '\nnginx: configuration file /etc/nginx/nginx.conf test failed\n'); return 1; } c.err(`${ts} [warn] ${pid}#${pid}: the "user" directive makes sense only if the master process runs with super-user privileges, ignored in /etc/nginx/nginx.conf:1\nnginx: the configuration file /etc/nginx/nginx.conf syntax is ok\n${ts} [emerg] ${pid}#${pid}: open() "/run/nginx.pid" failed (13: Permission denied)\nnginx: configuration file /etc/nginx/nginx.conf test failed\n`); return 1; }
    if (r.err) { c.err(r.err.join('\n') + '\nnginx: configuration file /etc/nginx/nginx.conf test failed\n'); L.st.nginxT = (L.st.nginxT || []).concat({ host: H.name, ok: false }); return 1; }
    c.err('nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful\n'); L.st.nginxT = (L.st.nginxT || []).concat({ host: H.name, ok: true, t: L.now }); if (args.includes('-T')) c.out(`# configuration file /etc/nginx/nginx.conf:\n${H.fs['/etc/nginx/nginx.conf'].c}`); return 0; }
  if (args.includes('-s')) { if (!isRoot(c)) { c.err('nginx: [alert] kill(…, 1) failed (1: Operation not permitted)\n'); return 1; } return C.systemctl(c, ['reload', 'nginx']); }
  c.err('(simulation) lance nginx via systemd : sudo systemctl start nginx\n'); return 1;
};

// ===================================================================== HTTP (curl)
function httpReq(L, H, url, o = {}) {
  const m = /^(?:(https?):\/\/)?([^/:]+)(?::(\d+))?(\/.*)?$/.exec(url); if (!m) return { err: 3, msg: `URL rejected: Malformed input to a URL function` };
  const scheme = m[1] || 'http', host = m[2], port = +(m[3] || (scheme === 'https' ? 443 : 80)), path = m[4] || '/';
  const r = resolve(L, H, host); if (!r) return { err: 6, msg: `Could not resolve host: ${host}` };
  const local = r.ip === '127.0.0.1' || r.ip === H.ip; const T = local ? H : hostByIp(L, r.ip); const ext = !T && extByIp(L, r.ip);
  if (!T && !ext) return { err: 28, msg: `Failed to connect to ${host} port ${port} after 134 ms: Could not connect to server`.replace('134 ms', '133998 ms') };
  if (ext) { if (!(ext.ports || []).includes(port)) return { err: 7, msg: `Failed to connect to ${host} port ${port} after 1 ms: Could not connect to server` }; return { code: 200, head: {}, body: '' }; }
  if (!local) { const v = fwVerdict(L, T, { src: H.ip, proto: 'tcp', dport: port, state: 'new' }); if (v === 'drop') return { err: 28, msg: `Failed to connect to ${host} port ${port} after 133998 ms: Could not connect to server`, drop: true }; if (v === 'reject') return { err: 7, msg: `Failed to connect to ${host} port ${port} after 2 ms: Could not connect to server` }; }
  const p = T.procs.find(x => (x.ports || []).some(pt => pt.port === port && pt.proto === 'tcp' && (pt.addr === '0.0.0.0' || local)));
  if (!p) return { err: 7, msg: `Failed to connect to ${host} port ${port} after 0 ms: Could not connect to server` };
  L.st.http = (L.st.http || []).concat({ from: H.name, to: T.name, port, path, t: L.now });
  if (p.comm === 'gunicorn') return { code: 200, head: { 'Server': 'gunicorn', 'Content-Type': 'application/json' }, body: '{"status":"ok","db":"ok","version":"4.12.0"}\n' };
  if (p.comm === 'python3') return { code: 200, head: { 'Server': 'SimpleHTTP/0.6 Python/3.13.5', 'Content-type': 'text/html; charset=utf-8' }, body: '<!DOCTYPE HTML>\n<html lang="en">\n<head><title>Directory listing for /</title></head>\n<body><h1>Directory listing for /</h1>\n<hr>\n<ul>\n<li><a href="test.html">test.html</a></li>\n</ul>\n<hr>\n</body>\n</html>\n' };
  if (p.comm !== 'nginx') return { err: 52, msg: 'Empty reply from server' };
  if (scheme === 'http' && port === 443) return { code: 400, head: { Server: 'nginx/1.26.3', 'Content-Type': 'text/html' }, body: '<html>\r\n<head><title>400 The plain HTTP request was sent to HTTPS port</title></head>\r\n<body>\r\n<center><h1>400 Bad Request</h1></center>\r\n<center>The plain HTTP request was sent to HTTPS port</center>\r\n<hr><center>nginx/1.26.3</center>\r\n</body>\r\n</html>\r\n' };
  const t = nginxTest(T); const srv = (t.servers || []).filter(s => s.kids.some(k => k.d === 'listen' && new RegExp('(^|:)' + port + '$').test(k.a[0])));
  const named = srv.find(s => s.kids.some(k => k.d === 'server_name' && k.a.includes(host))) || srv.find(s => s.kids.some(k => k.d === 'listen' && k.a.includes('default_server'))) || srv[0];
  const pageErr = (code, txt) => ({ code, head: { Server: 'nginx/1.26.3', 'Content-Type': 'text/html' }, body: `<html>\r\n<head><title>${code} ${txt}</title></head>\r\n<body>\r\n<center><h1>${code} ${txt}</h1></center>\r\n<hr><center>nginx/1.26.3</center>\r\n</body>\r\n</html>\r\n` });
  if (!named) return pageErr(404, 'Not Found');
  const ret = named.kids.find(k => k.d === 'return'); if (ret) { const loc2 = (ret.a[1] || '').replace('$host', host).replace('$request_uri', path).replace('$server_name', host); return { code: +ret.a[0], head: { Server: 'nginx/1.26.3', 'Content-Type': 'text/html', Location: loc2 }, body: '' }; }
  const locs = named.kids.filter(k => k.d === 'location').sort((a, b) => b.a[b.a.length - 1].length - a.a[a.a.length - 1].length); const lc = locs.find(l => path.startsWith(l.a[l.a.length - 1]));
  const pp = lc && lc.kids.find(k => k.d === 'proxy_pass');
  if (pp) { const pm = /:(\d+)/.exec(pp.a[0]); const up = T.procs.find(x => (x.ports || []).some(pt => pt.port === +(pm ? pm[1] : 80))); if (!up) { T.fs['/var/log/nginx/error.log'] && (T.fs['/var/log/nginx/error.log'].c += `${fmt.iso(L.now).replace(/-/g, '/')} ${fmt.hms(L.now)} [error] 715#715: *${hash(String(L.now)) % 999} connect() failed (111: Connection refused) while connecting to upstream, client: ${H.ip === T.ip ? '127.0.0.1' : H.ip}, server: ${host}, request: "GET ${path} HTTP/1.1", upstream: "${pp.a[0]}${path}", host: "${host}"\n`); return pageErr(502, 'Bad Gateway'); } return { code: 200, head: { Server: 'nginx/1.26.3', 'Content-Type': 'application/json' }, body: '{"status":"ok","db":"ok","version":"4.12.0"}\n' }; }
  const rootD = ((lc && lc.kids.find(k => k.d === 'root')) || named.kids.find(k => k.d === 'root') || { a: ['/var/www/html'] }).a[0];
  const idx = (named.kids.find(k => k.d === 'index') || { a: ['index.html'] }).a; const fp = path.endsWith('/') ? idx.map(i => rootD + path + i).find(f => node(T, f)) : rootD + path;
  if (!fp || !node(T, fp)) return pageErr(path.endsWith('/') && node(T, rootD + path) ? 403 : 404, path.endsWith('/') && node(T, rootD + path) ? 'Forbidden' : 'Not Found');
  if (!can(T, 'www-data', real(T, fp), 'r') || !traverse(T, 'www-data', fp)) return pageErr(403, 'Forbidden');
  const n = node(T, fp); return { code: 200, head: { Server: 'nginx/1.26.3', 'Content-Type': 'text/html', 'Content-Length': fsz(n), 'Last-Modified': new Date(n.mt).toUTCString(), 'Connection': 'keep-alive', 'ETag': `"${(Math.floor(n.mt / 1000)).toString(16)}-${fsz(n).toString(16)}"`, 'Accept-Ranges': 'bytes' }, body: n.c || '' };
}
X.httpReq = httpReq;
const REASON = { 200: 'OK', 301: 'Moved Permanently', 302: 'Found', 400: 'Bad Request', 403: 'Forbidden', 404: 'Not Found', 502: 'Bad Gateway' };
C.curl = (c, args) => {
  let head = false, silent = false, outF = null, wfmt = null, url = null, follow = false, verbose = false, failS = false;
  for (let i = 0; i < args.length; i++) { const a = args[i]; if (a === '-I' || a === '--head') head = true; else if (a === '-s' || a === '--silent') silent = true; else if (a === '-o' || a === '--output') outF = args[++i]; else if (a === '-w' || a === '--write-out') wfmt = args[++i]; else if (a === '-L' || a === '--location') follow = true; else if (a === '-v' || a === '--verbose') verbose = true; else if (a === '-f' || a === '--fail') failS = true; else if (a === '-k' || a === '--insecure' || a === '-S' || a === '--show-error') {} else if (a === '-m' || a === '--max-time' || a === '--connect-timeout' || a === '-H' || a === '-X' || a === '-d' || a === '-u') i++; else if (/^-[sSIkLfv]+$/.test(a)) { if (a.includes('s')) silent = true; if (a.includes('I')) head = true; if (a.includes('L')) follow = true; if (a.includes('v')) verbose = true; if (a.includes('f')) failS = true; } else url = a; }
  if (!url) { c.err("curl: try 'curl --help' or 'curl --manual' for more information\n"); return 2; }
  let r = httpReq(c.L, c.H, url); let hops = 0; while (follow && r.code >= 300 && r.code < 400 && r.head.Location && hops++ < 5) r = httpReq(c.L, c.H, r.head.Location);
  if (r.err) { if (!silent || args.includes('-S') || /S/.test(args.join(''))) c.err(`curl: (${r.err}) ${r.msg}\n`); if (wfmt) c.out(wfmt.replace('%{http_code}', '000').replace(/\\n/g, '\n')); return r.err; }
  if (verbose) c.err(`* Host ${url.replace(/^https?:\/\//, '').split('/')[0]} was resolved.\n*   Trying ${url}...\n* Connected\n> GET ${(/\/\/[^/]+(\/.*)$/.exec(url) || [0, '/'])[1]} HTTP/1.1\n> User-Agent: curl/8.14.1\n> Accept: */*\n>\n< HTTP/1.1 ${r.code} ${REASON[r.code] || ''}\n`);
  const hdr = `HTTP/1.1 ${r.code} ${REASON[r.code] || ''}\n` + Object.entries(Object.assign({ Server: r.head.Server, Date: new Date(c.L.now).toUTCString() }, r.head)).filter(([k, v]) => v != null).map(([k, v]) => `${k}: ${v}`).filter((v, i, a) => a.indexOf(v) === i).join('\n') + '\n\n';
  if (failS && r.code >= 400) { if (!silent) c.err(`curl: (22) The requested URL returned error: ${r.code}\n`); if (wfmt) c.out(wfmt.replace('%{http_code}', r.code).replace(/\\n/g, '\n')); return 22; }
  const payload = head ? hdr : r.body;
  if (outF) { const w = openWriter(c, outF, false); if (w.err) { c.err(`curl: (23) Failure writing output to destination\n`); return 23; } w.write(payload); w.close(); } else c.out(payload);
  if (wfmt) c.out(wfmt.replace('%{http_code}', r.code).replace(/\\n/g, '\n'));
  return 0;
};
C.wget = (c) => { c.err('bash: wget: command not found\n'); return 127; };

// ===================================================================== réseau : ip, ss, ping, dig, host, nc
C.ip = (c, args) => {
  const H = c.H; const a = args.filter(x => !/^-(4|6|c|color)/.test(x) || x === '-br'); const br = a.includes('-br'); const w = a.filter(x => x !== '-br'); const obj = w[0] || '';
  const mac = H.mac;
  if (/^a(d(dr?)?)?$|^address$/.test(obj) || (!obj && false)) { if (br) { c.out(`lo               UNKNOWN        127.0.0.1/8 ::1/128 \neth0             UP             ${H.ip}/24 fe80::215:5dff:fe0a:${H.ip.split('.').pop()}/64 \n`); return 0; }
    c.out(`1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n    inet 127.0.0.1/8 scope host lo\n       valid_lft forever preferred_lft forever\n    inet6 ::1/128 scope host noprefixroute \n       valid_lft forever preferred_lft forever\n2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc mq state UP group default qlen 1000\n    link/ether ${mac} brd ff:ff:ff:ff:ff:ff\n    altname enx${mac.replace(/:/g, '')}\n    inet ${H.ip}/24 brd ${H.ip.replace(/\d+$/, '255')} scope global eth0\n       valid_lft forever preferred_lft forever\n    inet6 fe80::215:5dff:fe0a:${H.ip.split('.').pop()}/64 scope link proto kernel_ll \n       valid_lft forever preferred_lft forever\n`); return 0; }
  if (/^r(o(u(te?)?)?)?$/.test(obj)) { c.out(`default via ${H.gw} dev eth0 proto static \n${H.ip.replace(/\d+$/, '0')}/24 dev eth0 proto kernel scope link src ${H.ip} \n`); return 0; }
  if (/^l(i(nk?)?)?$/.test(obj)) { c.out(`1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN mode DEFAULT group default qlen 1000\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc mq state UP mode DEFAULT group default qlen 1000\n    link/ether ${mac} brd ff:ff:ff:ff:ff:ff\n`); return 0; }
  if (/^n(e(i(gh?)?)?)?$/.test(obj)) { c.out(`${H.gw} dev eth0 lladdr 00:1b:17:00:01:10 REACHABLE\n`); return 0; }
  c.err(`Object "${obj}" is unknown, try "ip help".\n`); return 255;
};
C.ifconfig = (c) => notFound(c, 'ifconfig');
C.netstat = (c) => notFound(c, 'netstat');
C.ss = (c, args) => {
  const H = c.H; const f = args.join('').replace(/-/g, ''); const tcp = f.includes('t') || !/[tu]/.test(f), udp = f.includes('u'), lis = f.includes('l'), proc = f.includes('p'), num = f.includes('n'), all = f.includes('a');
  const rows = [];
  for (const p of H.procs) for (const pt of p.ports || []) { if ((pt.proto === 'tcp' && !tcp) || (pt.proto === 'udp' && !udp)) continue; const nm = num ? pt.port : ({ 22: 'ssh', 80: 'http', 443: 'https', 161: 'snmp' }[pt.port] || pt.port); rows.push({ st: pt.proto === 'udp' ? 'UNCONN' : 'LISTEN', proto: pt.proto, rq: 0, sq: pt.proto === 'udp' ? 0 : (p.comm === 'nginx' ? 511 : p.comm === 'gunicorn' ? 2048 : 128), la: `${pt.addr}:${nm}`, pa: '0.0.0.0:*', pr: `users:((${H.procs.filter(q => q.comm === p.comm && (q.ports || []).some(x => x.port === pt.port) || (q.ppid === p.pid && q.comm === p.comm)).map(q => `"${q.comm}",pid=${q.pid},fd=${3 + hash(q.comm) % 5}`).map(s => '(' + s + ')').join(',').replace(/^\(|\)$/g, '')}))` }); }
  if (!lis || all) for (const S of c.L.sessions || []) if (S.home === H.name && S.via && !S.console && tcp) rows.push({ st: 'ESTAB', proto: 'tcp', rq: 0, sq: 0, la: `${H.ip}:${num ? 22 : 'ssh'}`, pa: `${c.L.H[S.via].ip}:5${hash(S.home) % 9000 + 1000}`, pr: `users:(("sshd-session",pid=${4100 + hash(S.home) % 90},fd=7))` });
  const sel = rows.filter(r => lis ? r.st !== 'ESTAB' || all : r.st === 'ESTAB' || all);
  const showP = proc && isRoot(c);
  // format d'iproute2 6.x : files d'attente alignées à gauche, adresse alignée à droite sur le « : », port à gauche
  const sp = a => { const k = a.lastIndexOf(':'); return [a.slice(0, k), a.slice(k + 1)]; };
  const la = sel.map(r => sp(r.la)), pa = sel.map(r => sp(r.pa));
  const wla = Math.max(13, ...la.map(x => x[0].length)), wlp = Math.max(4, ...la.map(x => x[1].length)), wpa = Math.max(13, ...pa.map(x => x[0].length)), wpp = Math.max(4, ...pa.map(x => x[1].length));
  const hd = `${udp && tcp ? 'Netid ' : ''}${pad('State', 6)} Recv-Q Send-Q ${lpad('Local Address', wla)}:${pad('Port', wlp)} ${lpad('Peer Address', wpa)}:${pad('Port', wpp)}${proc ? 'Process' : ''}`;
  c.out(hd.trimEnd() + '\n' + sel.map((r, k) => `${udp && tcp ? pad(r.proto, 5) + ' ' : ''}${pad(r.st, 6)} ${pad(r.rq, 6)} ${pad(r.sq, 6)} ${lpad(la[k][0], wla)}:${pad(la[k][1], wlp)} ${lpad(pa[k][0], wpa)}:${pad(pa[k][1], wpp)}${showP ? ' ' + r.pr : ''}`.trimEnd()).join('\n') + (sel.length ? '\n' : ''));
  return 0;
};
C.ping = (c, args) => {
  const o = opts(args, 'cWi'); const n = +(o.v.c || 4); const host = o.args[0]; const H = c.H, L = c.L;
  if (!host) { c.err('ping: usage error: Destination address required\n'); return 1; }
  const r = resolve(L, H, host); if (!r) { c.err(`ping: ${host}: ${dnsQuery(L, H, host).err ? 'Temporary failure in name resolution' : 'Name or service not known'}\n`); return 2; }
  const local = r.ip === '127.0.0.1' || r.ip === H.ip; const T = local ? H : hostByIp(L, r.ip); const ext = extByIp(L, r.ip);
  const ok = local || (T && fwVerdict(L, T, { src: H.ip, proto: 'icmp', state: 'new' }) === 'accept') || (ext && ext.icmp);
  const lbl = r.name !== r.ip ? `${r.name} (${r.ip})` : r.ip;
  let out = `PING ${r.name} (${r.ip}) 56(84) bytes of data.\n`; const times = [];
  for (let k = 1; k <= n; k++) { if (ok) { const t = local ? 0.03 + (k % 3) / 100 : 0.3 + (hash(host + k) % 30) / 100; times.push(t); out += `64 bytes from ${lbl}: icmp_seq=${k} ttl=${local ? 64 : 64} time=${t.toFixed(3)} ms\n`; } }
  out += `\n--- ${r.name} ping statistics ---\n${n} packets transmitted, ${times.length} received, ${ok ? '0' : '100'}% packet loss, time ${(n - 1) * 1001 + 2}ms\n`;
  if (ok) out += `rtt min/avg/max/mdev = ${Math.min(...times).toFixed(3)}/${(times.reduce((a, b) => a + b, 0) / n).toFixed(3)}/${Math.max(...times).toFixed(3)}/0.019 ms\n`;
  c.out(out); if (!o.v.c && c.tty) c.err('(simulation : ping s\'arrête après 4 paquets ; sur un vrai serveur, Ctrl+C. Pense à -c 4.)\n');
  return ok ? 0 : 1;
};
C.dig = (c, args) => {
  const H = c.H, L = c.L; const short = args.includes('+short'); let srv = null; const names = []; let type = 'A';
  for (const a of args) { if (a.startsWith('@')) srv = a.slice(1); else if (a.startsWith('+')) {} else if (/^(A|AAAA|MX|NS|TXT|PTR|SOA|CNAME|ANY)$/i.test(a)) type = a.toUpperCase(); else names.push(a); }
  const q = names[0] || '.'; const rc = resolvConf(H); const ns = srv || rc.ns[0];
  const reach = L.dnsServers.includes(ns);
  if (!reach) { if (short) { c.out(`;; communications error to ${ns}#53: timed out\n;; communications error to ${ns}#53: timed out\n;; communications error to ${ns}#53: timed out\n`); return 9; } c.out(`;; communications error to ${ns}#53: timed out\n;; communications error to ${ns}#53: timed out\n;; communications error to ${ns}#53: timed out\n\n; <<>> DiG 9.20.15-1~deb13u1-Debian <<>> ${args.join(' ')}\n;; global options: +cmd\n;; no servers could be reached\n`); return 9; }
  const fq = (q.endsWith('.') ? q.slice(0, -1) : q).toLowerCase(); const ip = L.dns[fq];
  if (short) { if (ip && type === 'A') c.out(ip + '\n'); return 0; }
  c.out(`\n; <<>> DiG 9.20.15-1~deb13u1-Debian <<>> ${args.join(' ')}\n;; global options: +cmd\n;; Got answer:\n;; ->>HEADER<<- opcode: QUERY, status: ${ip ? 'NOERROR' : 'NXDOMAIN'}, id: ${hash(q) % 65535}\n;; flags: qr ${ip ? 'aa ' : ''}rd ra; QUERY: 1, ANSWER: ${ip && type === 'A' ? 1 : 0}, AUTHORITY: ${ip ? 0 : 1}, ADDITIONAL: 1\n\n;; OPT PSEUDOSECTION:\n; EDNS: version: 0, flags:; udp: 1232\n;; QUESTION SECTION:\n;${fq}.\t\t\tIN\t${type}\n\n${ip && type === 'A' ? `;; ANSWER SECTION:\n${fq}.\t3600\tIN\tA\t${ip}\n\n` : !ip ? (/(^|\.)aurora-sport\.fr$/.test(fq) ? `;; AUTHORITY SECTION:\naurora-sport.fr.\t3600\tIN\tSOA\tdc01.aurora-sport.fr. hostmaster.aurora-sport.fr. 2026120701 900 600 86400 3600\n\n` : `;; AUTHORITY SECTION:\n.\t\t\t86400\tIN\tSOA\ta.root-servers.net. nstld.verisign-grs.com. 2026120700 1800 900 604800 86400\n\n`) : ''};; Query time: 1 msec\n;; SERVER: ${ns}#53(${ns}) (UDP)\n;; WHEN: ${fmt.date(L.now).replace(/  ?(\d) /, ' 0$1 ')}\n;; MSG SIZE  rcvd: ${ip ? 65 : 112}\n\n`);
  return 0;
};
C.host = (c, args) => { const r = dnsQuery(c.L, c.H, args[0] || ''); if (r.err) { c.out(`;; communications error to ${r.ns}#53: timed out\n;; no servers could be reached\n`); return 1; } if (!r.ip) { c.out(`Host ${args[0]} not found: 3(NXDOMAIN)\n`); return 1; } c.out(`${r.name} has address ${r.ip}\n`); return 0; };
C.nslookup = (c, args) => { const r = dnsQuery(c.L, c.H, args[0] || ''); const ns = resolvConf(c.H).ns[0]; if (r.err) { c.out(`;; communications error to ${ns}#53: timed out\n;; no servers could be reached\n\n`); return 1; } c.out(`Server:\t\t${ns}\nAddress:\t${ns}#53\n\n${r.ip ? `Name:\t${r.name}\nAddress: ${r.ip}\n` : `** server can't find ${args[0]}: NXDOMAIN\n`}\n`); return r.ip ? 0 : 1; };
C.nc = (c, args) => { const o = opts(args, 'w'); const [host, port] = o.args; const H = c.H, L = c.L; if (!o.f.has('z')) { c.err('(simulation) utilise nc -zv hôte port pour tester un port.\n'); return 1; } const r = resolve(L, H, host); if (!r) { c.err(`nc: getaddrinfo for host "${host}" port ${port}: Name or service not known\n`); return 1; } const local = r.ip === H.ip || r.ip === '127.0.0.1'; const T = local ? H : hostByIp(L, r.ip); const ext = extByIp(L, r.ip); const pn = { 22: 'ssh', 80: 'http', 443: 'https', 5432: 'postgresql', 161: 'snmp', 8080: 'http-alt' }[port] || '*';
  let v = 'accept'; if (T && !local) v = fwVerdict(L, T, { src: H.ip, proto: o.f.has('u') ? 'udp' : 'tcp', dport: +port, state: 'new' });
  const open = T ? T.procs.some(p => (p.ports || []).some(pt => pt.port === +port && (pt.addr === '0.0.0.0' || local))) : ext && (ext.ports || []).includes(+port);
  if (v === 'drop' || (!T && !ext)) { c.err(`nc: connect to ${host} (${r.ip}) port ${port} (${o.f.has('u') ? 'udp' : 'tcp'}) timed out: Operation now in progress\n`); return 1; }
  if (v === 'reject' || !open) { c.err(`nc: connect to ${host} (${r.ip}) port ${port} (${o.f.has('u') ? 'udp' : 'tcp'}) failed: Connection refused\n`); return 1; }
  c.err(`Connection to ${host} (${r.ip}) ${port} port [${o.f.has('u') ? 'udp' : 'tcp'}/${pn}] succeeded!\n`); return 0; };

// ===================================================================== OpenSSH : configuration serveur
const SSHD_KW = { port: '22', addressfamily: 'any', listenaddress: '[::]:22', hostkey: '/etc/ssh/ssh_host_ed25519_key', syslogfacility: 'AUTH', loglevel: 'INFO', logingracetime: '120', permitrootlogin: 'without-password', strictmodes: 'yes', maxauthtries: '6', maxsessions: '10', pubkeyauthentication: 'yes', authorizedkeysfile: '.ssh/authorized_keys .ssh/authorized_keys2', hostbasedauthentication: 'no', ignorerhosts: 'yes', passwordauthentication: 'yes', permitemptypasswords: 'no', kbdinteractiveauthentication: 'yes', challengeresponseauthentication: 'yes', kerberosauthentication: 'no', gssapiauthentication: 'no', usepam: 'no', allowagentforwarding: 'yes', allowtcpforwarding: 'yes', gatewayports: 'no', x11forwarding: 'no', printmotd: 'yes', printlastlog: 'yes', tcpkeepalive: 'yes', permituserenvironment: 'no', compression: 'yes', clientaliveinterval: '0', clientalivecountmax: '3', usedns: 'no', maxstartups: '10:30:100', permittunnel: 'no', banner: 'none', acceptenv: '', subsystem: '', allowusers: '', allowgroups: '', denyusers: '', denygroups: '', authenticationmethods: 'any', include: '', match: '', pidfile: '/run/sshd.pid', debianbanner: 'yes' };
const YESNO = new Set(['strictmodes', 'pubkeyauthentication', 'passwordauthentication', 'permitemptypasswords', 'kbdinteractiveauthentication', 'challengeresponseauthentication', 'usepam', 'x11forwarding', 'printmotd', 'printlastlog', 'tcpkeepalive', 'allowagentforwarding', 'hostbasedauthentication', 'ignorerhosts', 'usedns', 'gssapiauthentication', 'kerberosauthentication', 'debianbanner']);
function sshdEff(H) {
  const eff = {}; const errs = []; const multi = { port: [], acceptenv: [], subsystem: [], hostkey: [], allowusers: [], allowgroups: [] }; let inMatch = false;
  const walk = (f, depth) => {
    const n = node(H, f); if (!n) { if (depth === 0) errs.push(`${f}: No such file or directory`); return; }
    lines(n.c || '').forEach((raw, i) => { const l = raw.trim(); if (!l || l.startsWith('#')) return; const m = /^(\S+)\s*(?:=\s*|\s+)?(.*)$/.exec(l); const kw = m[1].toLowerCase(); const v = m[2].trim();
      if (!(kw in SSHD_KW)) { errs.push(`${f}: line ${i + 1}: Bad configuration option: ${m[1]}`); return; }
      if (kw === 'match') { inMatch = true; return; } if (inMatch) return;
      if (kw === 'include') { for (const pat of v.split(/\s+/)) { const ps = pat.startsWith('/') ? pat : '/etc/ssh/' + pat; const fs2 = /[*?]/.test(ps) ? glob(H, ps, '/').sort() : [ps]; fs2.forEach(x => walk(x, depth + 1)); } return; }
      if (!v) { errs.push(`${f} line ${i + 1}: ${m[1]} missing argument.`); return; }
      if (YESNO.has(kw) && !/^(yes|no)$/.test(v)) { errs.push(`${f} line ${i + 1}: unsupported option "${v}".`); return; }
      if (kw === 'permitrootlogin' && !/^(yes|no|prohibit-password|without-password|forced-commands-only)$/.test(v)) { errs.push(`${f} line ${i + 1}: unsupported option "${v}".`); return; }
      if (kw === 'port' && !/^\d+$/.test(v)) { errs.push(`${f} line ${i + 1}: Badly formatted port number.`); return; }
      if (multi[kw]) { if (kw === 'port' && eff.__portFrom && eff.__portFrom !== f) return; eff.__portFrom = eff.__portFrom || (kw === 'port' ? f : null); multi[kw].push(...v.split(/\s+/)); return; }
      if (eff[kw] == null) eff[kw] = v === 'prohibit-password' ? 'without-password' : v; });
  };
  walk('/etc/ssh/sshd_config', 0);
  const o = {}; for (const k of Object.keys(SSHD_KW)) o[k] = eff[k] != null ? eff[k] : SSHD_KW[k];
  o.port = multi.port.length ? multi.port : ['22']; o.allowusers = multi.allowusers; o.allowgroups = multi.allowgroups; o.acceptenv = multi.acceptenv; o.subsystem = multi.subsystem;
  o.errs = errs; return o;
}
function sshdTest(H) { const e = sshdEff(H); if (e.errs.length) { const bad = e.errs.filter(x => /Bad configuration option/.test(x)); return { err: e.errs.join('\n') + (bad.length ? `\n${bad[0].split(':')[0]}: terminating, ${bad.length} bad configuration options` : '') }; } if (!H.fs['/etc/ssh/ssh_host_ed25519_key']) return { err: 'sshd: no hostkeys available -- exiting.' }; return { ok: true }; }
X.sshdEff = sshdEff; X.sshdTest = sshdTest;
C.sshd = (c, args) => {
  const H = c.H; if (args.includes('-t') || args.includes('-T')) {
    if (!isRoot(c)) { c.err(`sshd: no hostkeys available -- exiting.\n`); return 1; }
    const t = sshdTest(H); c.L.st.sshdT = (c.L.st.sshdT || []).concat({ host: H.name, ok: !t.err, t: c.L.now });
    if (t.err) { c.err(t.err + '\n'); return 255; }
    if (args.includes('-T')) { const e = sshdEff(H); const ord = ['port', 'addressfamily', 'listenaddress', 'usepam', 'logingracetime', 'x11forwarding', 'strictmodes', 'maxauthtries', 'maxsessions', 'pubkeyauthentication', 'passwordauthentication', 'kbdinteractiveauthentication', 'hostbasedauthentication', 'permitemptypasswords', 'permitrootlogin', 'printmotd', 'printlastlog', 'tcpkeepalive', 'allowagentforwarding', 'allowtcpforwarding', 'gatewayports', 'permittunnel', 'clientaliveinterval', 'clientalivecountmax', 'maxstartups', 'authorizedkeysfile', 'authenticationmethods', 'syslogfacility', 'loglevel', 'pidfile', 'usedns', 'compression', 'debianbanner'];
      let o = ''; for (const k of ord) { if (k === 'port') { for (const p of e.port) o += `port ${p}\n`; continue; } if (k === 'listenaddress') { o += `listenaddress [::]:${e.port[0]}\nlistenaddress 0.0.0.0:${e.port[0]}\n`; continue; } o += `${k} ${e[k]}\n`; }
      if (e.allowusers.length) o += `allowusers ${e.allowusers.join(' ')}\n`; if (e.allowgroups.length) o += `allowgroups ${e.allowgroups.join(' ')}\n`; o += `hostkey /etc/ssh/ssh_host_rsa_key\nhostkey /etc/ssh/ssh_host_ecdsa_key\nhostkey /etc/ssh/ssh_host_ed25519_key\nkexalgorithms mlkem768x25519-sha256,sntrup761x25519-sha512,sntrup761x25519-sha512@openssh.com,curve25519-sha256,curve25519-sha256@libssh.org\n${e.acceptenv.map(x => 'acceptenv ' + x).join('\n')}\nsubsystem sftp /usr/lib/openssh/sftp-server\n`;
      c.out(o); }
    return 0; }
  if (args.includes('-V')) { c.err('OpenSSH_10.0p2 Debian-7, OpenSSL 3.5.4 30 Sep 2025\n'); return 0; }
  c.err('(simulation) sshd est géré par systemd : sudo systemctl status ssh\n'); return 1;
};
// ===================================================================== clés et connexions SSH
const keyLine = (seed, comment) => `ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI${fakeB64(seed, 43)} ${comment}`;
const fpr = seed => 'SHA256:' + fakeB64(seed + 'fp', 43);
C['ssh-keygen'] = (c, args) => {
  const H = c.H; const o = opts(args, 'tCfNbFRl'); const home = getVar(c.ctx, 'HOME');
  if (o.f.has('l') || o.v.l) { const f = o.v.f || o.v.l; const r = readFile(c, f); if (r.err) { c.err(`${f}: ${r.err === 'No such file or directory' ? 'No such file or directory' : r.err}\n`); return 255; } const k = (r.c.trim().split(/\s+/)); c.out(`256 ${fpr(k[1] || '')} ${k.slice(2).join(' ') || 'no comment'} (ED25519)\n`); return 0; }
  if (o.v.R) { c.out(`# Host ${o.v.R} found: line 1\n${home}/.ssh/known_hosts updated.\nOriginal contents retained as ${home}/.ssh/known_hosts.old\n`); const n = H.fs[home + '/.ssh/known_hosts']; if (n) n.c = n.c.split('\n').filter(l => !l.startsWith(o.v.R + ' ') && !l.startsWith(o.v.R + ',')).join('\n'); return 0; }
  const type = (o.v.t || 'ed25519').toLowerCase(); if (!['ed25519', 'rsa', 'ecdsa'].includes(type)) { c.err(`unknown key type ${type}\n`); return 1; }
  if (type === 'rsa' && o.v.b && +o.v.b < 3072) { /* accepté */ }
  const comment = o.v.C != null ? o.v.C : `${c.user}@${H.name}`;
  const def = `${home}/.ssh/id_${type}`;
  const make = (f, io) => { const w = io || c; const p = norm(f, c.cwd); const d = dirname(p); if (!node(H, d)) { if (d === home + '/.ssh') { mkfile(c, d, null, true).m = 0o700; w.out(`Created directory '${d}'.\n`); } else { w.out(`Saving key "${f}" failed: No such file or directory\n`); return 1; } }
    if (!can(H, c.user, real(H, d), 'w')) { w.out(`Saving key "${f}" failed: Permission denied\n`); return 1; }
    const seed = H.name + c.user + f + c.L.now; const u = pw(H, c.user);
    H.fs[p] = { t: 'f', m: 0o600, u: u.uid, g: u.gid, c: `-----BEGIN OPENSSH PRIVATE KEY-----\n${fakeB64(seed + 'priv', 70)}\n${fakeB64(seed + 'priv2', 70)}\n${fakeB64(seed + 'priv3', 70)}\n-----END OPENSSH PRIVATE KEY-----\n`, mt: c.L.now, keySeed: seed };
    H.fs[p + '.pub'] = { t: 'f', m: 0o644, u: u.uid, g: u.gid, c: keyLine(seed, comment) + '\n', mt: c.L.now };
    w.out(`Your identification has been saved in ${f}\nYour public key has been saved in ${f}.pub\nThe key fingerprint is:\n${fpr(seed)} ${comment}\nThe key's randomart image is:\n+--[ED25519 256]--+\n|      .o+=*B=.   |\n|     . +=*oo+.   |\n|      ..=E=+ .   |\n|       .o+=o.    |\n|        So=o     |\n|       . *.+.    |\n|        + o.o    |\n|       . . +.    |\n|          o.     |\n+----[SHA256]-----+\n`.replace('ED25519 256', type === 'rsa' ? 'RSA ' + (o.v.b || 3072) : type === 'ecdsa' ? 'ECDSA 256' : 'ED25519 256'));
    c.L.st.keys = (c.L.st.keys || []).concat({ host: H.name, user: c.user, f: p, pass: !!o.pass }); return 0; };
  c.out(`Generating public/private ${type} key pair.\n`);
  const afterFile = (f) => { const p = norm(f, c.cwd); const askPass = io => { if (o.v.N != null) return make(f, io); if (!c.interactive) return make(f, io); return { ask: `Enter passphrase for "${f}" (empty for no passphrase): `, secret: true, cont: (p1) => { o.pass = !!p1; return { ask: 'Enter same passphrase again: ', secret: true, cont: (p2, io2) => { if (p1 !== p2) { io2.out('Passphrases do not match.  Try again.\n'); return 1; } return make(f, io2); } }; } }; };
    if (H.fs[p]) { if (!c.interactive) { c.out(`${f} already exists.\nOverwrite (y/n)? `); return 1; } return { ask: `${f} already exists.\nOverwrite (y/n)? `, cont: (yn, io) => /^y/i.test(yn) ? askPass(io) : 1 }; }
    return askPass(); };
  if (o.v.f) return afterFile(o.v.f);
  if (!c.interactive) return afterFile(def);
  return { ask: `Enter file in which to save the key (${def}): `, cont: (l) => afterFile(l.trim() || def) };
};
function identities(H, user, explicit) { const home = (pw(H, user) || {}).home; const fs2 = explicit ? [explicit] : ['id_ed25519', 'id_ecdsa', 'id_rsa'].map(k => home + '/.ssh/' + k); return fs2.map(f => ({ f, n: H.fs[f], pub: H.fs[f + '.pub'] })).filter(x => x.n); }
function authKeysOk(T, user) { const u = pw(T, user); if (!u) return { ok: false }; const h = T.fs[u.home], d = T.fs[u.home + '/.ssh'], ak = T.fs[u.home + '/.ssh/authorized_keys']; if (!ak) return { ok: false, none: true };
  const bad = (n, p) => n && ((n.u !== u.uid && n.u !== 0) || (n.m & 0o022)) ? p : null;
  const b = bad(h, u.home) || bad(d, u.home + '/.ssh') || bad(ak, u.home + '/.ssh/authorized_keys');
  return { ok: !b, bad: b, keys: lines(ak.c || '').map(l => l.trim().split(/\s+/)[1]).filter(Boolean) }; }
function sshReach(c, target, o) {
  const H = c.H, L = c.L; let host = target.includes('@') ? target.split('@')[1] : target;
  const r = resolve(L, H, host); if (!r) return { err: `ssh: Could not resolve hostname ${host}: ${dnsQuery(L, H, host).err ? 'Temporary failure in name resolution' : 'Name or service not known'}`, code: 255 };
  const T = r.ip === '127.0.0.1' || r.ip === H.ip ? H : hostByIp(L, r.ip); const port = +(o.p || 22);
  if (!T) return { err: `ssh: connect to host ${host} port ${port}: ${extByIp(L, r.ip) ? 'Connection refused' : 'Connection timed out'}`, code: 255 };
  if (T !== H) { const v = fwVerdict(L, T, { src: H.ip, proto: 'tcp', dport: port, state: 'new' }); if (v === 'drop') return { err: `ssh: connect to host ${host} port ${port}: Connection timed out`, code: 255 }; if (v === 'reject') return { err: `ssh: connect to host ${host} port ${port}: Connection refused`, code: 255 }; }
  if (!T.procs.some(p => p.comm === 'sshd' && (p.ports || []).some(pt => pt.port === port))) return { err: `ssh: connect to host ${host} port ${port}: Connection refused`, code: 255 };
  return null;
}
function sshConnect(c, target, o) {
  // renvoie { ok, T, user, method } ou { err, code } ou { ask }
  const H = c.H, L = c.L; let user = c.user, host = target; if (target.includes('@')) [user, host] = target.split('@');
  const r = resolve(L, H, host); if (!r) return { err: `ssh: Could not resolve hostname ${host}: ${dnsQuery(L, H, host).err ? 'Temporary failure in name resolution' : 'Name or service not known'}`, code: 255 };
  const T = r.ip === '127.0.0.1' || r.ip === H.ip ? H : hostByIp(L, r.ip); const port = +(o.p || 22);
  if (!T) return { err: `ssh: connect to host ${host} port ${port}: ${extByIp(L, r.ip) ? 'Connection refused' : 'Connection timed out'}`, code: 255 };
  if (T !== H) { const v = fwVerdict(L, T, { src: H.ip, proto: 'tcp', dport: port, state: 'new' }); if (v === 'drop') return { err: `ssh: connect to host ${host} port ${port}: Connection timed out`, code: 255 }; if (v === 'reject') return { err: `ssh: connect to host ${host} port ${port}: Connection refused`, code: 255 }; }
  if (!T.procs.some(p => p.comm === 'sshd' && (p.ports || []).some(pt => pt.port === port))) return { err: `ssh: connect to host ${host} port ${port}: Connection refused`, code: 255 };
  const cfg = T.sshdRun || sshdEff(T); const u = pw(T, user); const pid = 5000 + hash(user + L.now) % 4000;
  const alog = (m, p = 6) => jlog(L, T, 'sshd-session', m, p, { unit: 'ssh.service', pid });
  const sport = 40000 + hash(String(L.now)) % 20000;
  const methods = []; if (cfg.pubkeyauthentication !== 'no') methods.push('publickey'); if (cfg.passwordauthentication !== 'no') methods.push('password');
  const denyAll = (user === 'root' && cfg.permitrootlogin === 'no') || (cfg.allowusers.length && !cfg.allowusers.includes(user)) || !u || /nologin|false$/.test(u.shell);
  if (cfg.allowusers.length && !cfg.allowusers.includes(user) && u) alog(`User ${user} from ${H.ip} not allowed because not listed in AllowUsers`, 6);
  if (user === 'root' && cfg.permitrootlogin === 'no') alog(`ROOT LOGIN REFUSED FROM ${H.ip} port ${sport}`, 3);
  // clé publique
  if (!denyAll && cfg.pubkeyauthentication !== 'no') {
    for (const id of identities(H, c.user, o.i ? norm(o.i, c.cwd) : null)) {
      if (id.n.m & 0o077) { c.err(`@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\n@         WARNING: UNPROTECTED PRIVATE KEY FILE!          @\n@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\nPermissions 0${(id.n.m & 0o777).toString(8)} for '${id.f}' are too open.\nIt is required that your private key files are NOT accessible by others.\nThis private key will be ignored.\nLoad key "${id.f}": bad permissions\n`); continue; }
      const pubB = id.pub ? (id.pub.c || '').trim().split(/\s+/)[1] : null; const ak = authKeysOk(T, user);
      if (pubB && ak.keys && ak.keys.includes(pubB)) { if (!ak.ok) { alog(`Authentication refused: bad ownership or modes for ${T.fs[ak.bad].t === 'd' ? 'directory' : 'file'} ${ak.bad}`, 3); continue; } if (user === 'root' && cfg.permitrootlogin === 'forced-commands-only') continue; alog(`Accepted publickey for ${user} from ${H.ip} port ${sport} ssh2: ED25519 ${fpr(id.n.keySeed || id.f)}`, 6); return { ok: true, T, user, method: 'publickey', host, pid }; }
    }
  }
  const pwOK = !denyAll && cfg.passwordauthentication !== 'no' && !(user === 'root' && cfg.permitrootlogin !== 'yes');
  if (pwOK && !o.batch) {
    if (!c.interactive) return { err: `${user}@${host}: Permission denied (${methods.join(',')}).`, code: 255 };
    let tries = 0; const sh = (T.fs['/etc/shadow'].c.split('\n').find(l => l.startsWith(user + ':')) || '').split(':')[1] || '!';
    const ask = { ask: `${user}@${host}'s password: `, secret: true, cont: (l, io) => { if (l && !/^[!*]/.test(sh)) { alog(`Accepted password for ${user} from ${H.ip} port ${sport} ssh2`, 6); return { ok: true, T, user, method: 'password', host, pid }; } alog(`Failed password for ${u ? '' : 'invalid user '}${user} from ${H.ip} port ${sport} ssh2`, 6); tries++; if (tries >= 3) { io.err(`${user}@${host}: Permission denied (${methods.join(',')}).\n`); return { code: 255 }; } io.err('Permission denied, please try again.\n'); return ask; } };
    return ask;
  }
  alog(`Connection closed by authenticating user ${user} ${H.ip} port ${sport} [preauth]`, 6);
  return { err: `${user}@${host}: Permission denied (${methods.length ? methods.join(',') : 'publickey'}).`, code: 255 };
}
const motd = T => T.os === 'ubuntu' ? `Welcome to Ubuntu 26.04.1 LTS (GNU/Linux ${T.kernel} x86_64)\n\n * Documentation:  https://help.ubuntu.com\n * Management:     https://landscape.canonical.com\n * Support:        https://ubuntu.com/pro\n\nLast login: Mon Dec  7 08:02:11 2026 from 10.20.0.10\n` : `Linux ${T.name} ${T.kernel} #1 SMP PREEMPT_DYNAMIC Debian 6.12.117-1 (2026-11-14) x86_64\n\nThe programs included with the Debian GNU/Linux system are free software;\nthe exact distribution terms for each program are described in the\nindividual files in /usr/share/doc/*/copyright.\n\nDebian GNU/Linux comes with ABSOLUTELY NO WARRANTY, to the extent\npermitted by applicable law.\nLast login: Mon Dec  7 08:12:40 2026 from 10.20.0.10\n`;
function knownHost(c, host, ip) { const H = c.H; const home = getVar(c.ctx, 'HOME'); const n = H.fs[home + '/.ssh/known_hosts']; const t = n ? n.c || '' : ''; return t.split('\n').some(l => { const f = l.split(/\s+/)[0] || ''; return f.split(',').includes(host) || f.split(',').includes(ip); }); }
function addKnown(c, host, ip) { const H = c.H; const home = getVar(c.ctx, 'HOME'); const d = home + '/.ssh'; if (!H.fs[d]) { mkfile(c, d, null, true).m = 0o700; } const p = d + '/known_hosts'; if (!H.fs[p]) mkfile(c, p, '').m = 0o600; H.fs[p].c += `${host} ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI${fakeB64(ip + 'hostkey', 43)}\n`; }
function withHostKey(c, host, next) {
  const r = resolve(c.L, c.H, host.split('@').pop()); if (!r || knownHost(c, host.split('@').pop(), r.ip)) return next();
  const T = hostByIp(c.L, r.ip) || (r.ip === '127.0.0.1' ? c.H : null); if (!T) return next();
  const h = host.split('@').pop(); const q = `The authenticity of host '${h} (${r.ip})' can't be established.\nED25519 key fingerprint is ${fpr(r.ip + 'hostkey')}.\nThis key is not known by any other names.\nAre you sure you want to continue connecting (yes/no/[fingerprint])? `;
  if (!c.interactive) { c.err('Host key verification failed.\n'); return 255; }
  const cont = (l, io) => { if (!/^(yes|y)$/i.test(l.trim())) { if (/^no?$/i.test(l.trim())) { io.err('Host key verification failed.\n'); return 255; } return { ask: "Please type 'yes', 'no' or the fingerprint: ", cont }; } addKnown(c, h, r.ip); io.err(`Warning: Permanently added '${h}' (ED25519) to the list of known hosts.\n`); return next(io); };
  return { ask: q, cont };
}
C.ssh = (c, args) => {
  const o = {}; let target = null; const rest = [];
  for (let i = 0; i < args.length; i++) { const a = args[i]; if (target == null) { if (a === '-p') { o.p = args[++i]; continue; } if (a === '-i') { o.i = args[++i]; continue; } if (a === '-o') { const v = args[++i]; if (/BatchMode=yes/i.test(v)) o.batch = true; if (/PubkeyAuthentication=no/i.test(v)) o.nopub = true; if (/PreferredAuthentications=password/i.test(v)) o.nopub = true; continue; } if (a === '-v' || a === '-t' || a === '-A' || a === '-4' || a === '-q' || a === '-T' || a === '-N') continue; if (a === '-l') { o.l = args[++i]; continue; } if (a.startsWith('-')) continue; target = o.l ? o.l + '@' + a : a; continue; } rest.push(a); }
  if (!target) { c.err('usage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] [-B bind_interface] [-b bind_address]\n           [-c cipher_spec] [-D [bind_address:]port] [-E log_file]\n           [-e escape_char] [-F configfile] [-I pkcs11] [-i identity_file]\n           [-J destination] [-L address] [-l login_name] [-m mac_spec]\n           [-O ctl_cmd] [-o option] [-P tag] [-p port] [-R address]\n           [-S ctl_path] [-W host:port] [-w local_tun[:remote_tun]]\n           destination [command [argument ...]]\n'); return 255; }
  const H = c.H, L = c.L;
  const finish = (res, io) => { const w = io || c; if (res.code != null && !res.ok) { if (res.err) w.err(res.err + '\n'); return res.code; } if (res.ask) return wrap(res); if (!res.ok) return 255;
    const cr = res.T.sshdRun || {}; L.st.ssh = (L.st.ssh || []).concat({ from: H.name, to: res.T.name, user: res.user, method: res.method, t: L.now, fromUser: c.user, hard: cr.passwordauthentication === 'no' && cr.permitrootlogin === 'no' });
    if (rest.length) { let out = ''; const ctx = { L, H: res.T, S: c.S, user: res.user, cwd: pw(res.T, res.user).home, vars: { HOME: pw(res.T, res.user).home, USER: res.user }, args: ['bash'], funcs: {}, last: 0, umask: 0o022 }; const sc = mkc(ctx, { out: t => { out += t; }, err: t => { out += t; } }, ['bash'], {}); const code = runSource(sc, rest.join(' '), ['bash'], 'bash'); w.out(out); return code; }
    if (!c.interactive) { w.err('Pseudo-terminal will not be allocated because stdin is not a terminal.\n'); return 0; }
    c.ctx.pushShell = { host: res.T.name, user: res.user, cwd: pw(res.T, res.user).home, kind: 'ssh', from: H.name };
    w.out(motd(res.T)); return 0; };
  const wrap = a => ({ ask: a.ask, secret: a.secret, cont: (l, io) => { const r = a.cont(l, io); if (r && r.ask) return wrap(r); if (r && r.code != null && !r.ok) return r.code; return finish(r, io); } });
  const go = (io) => { const r = sshConnect(Object.assign({}, c, { err: io ? io.err : c.err }), target, o); if (r.ask) return wrap(r); return finish(r, io); };
  const pre = sshReach(c, target, o); if (pre) { c.err(pre.err + '\n'); return pre.code; }
  return withHostKey(c, target, go);
};
C['ssh-copy-id'] = (c, args) => {
  const o = opts(args, 'ip'); const target = o.args[0]; const H = c.H, L = c.L; const home = getVar(c.ctx, 'HOME');
  if (!target) { c.err('Usage: /usr/bin/ssh-copy-id [-h|-?|-f|-n|-s|-x] [-i [identity_file]] [-p port] [-F alternative ssh_config file] [-t target_path] [[-o <ssh -o options>] ...] [user@]hostname\n'); return 1; }
  const keyf = o.v.i ? norm(o.v.i.endsWith('.pub') ? o.v.i : o.v.i + '.pub', c.cwd) : ['id_ed25519', 'id_ecdsa', 'id_rsa'].map(k => `${home}/.ssh/${k}.pub`).find(f => H.fs[f]);
  if (!keyf || !H.fs[keyf]) { c.err(`/usr/bin/ssh-copy-id: ERROR: No identities found\n`); return 1; }
  c.out(`/usr/bin/ssh-copy-id: INFO: Source of key(s) to be installed: "${keyf}"\n/usr/bin/ssh-copy-id: INFO: attempting to log in with the new key(s), to filter out any that are already installed\n`);
  const pubTxt = H.fs[keyf].c.trim(); const pubB = pubTxt.split(/\s+/)[1];
  let user = c.user, host = target; if (target.includes('@')) [user, host] = target.split('@');
  const install = (res, io) => { const w = io || c; if (!res || !res.ok) { if (res && res.err) w.err(res.err + '\n'); return 1; } const T = res.T; const u = pw(T, user); const d = u.home + '/.ssh', f = d + '/authorized_keys';
    if (!T.fs[d]) T.fs[d] = { t: 'd', m: 0o700, u: u.uid, g: u.gid, mt: L.now }; if (!T.fs[f]) T.fs[f] = { t: 'f', m: 0o600, u: u.uid, g: u.gid, c: '', mt: L.now };
    T.fs[f].c += (T.fs[f].c && !T.fs[f].c.endsWith('\n') ? '\n' : '') + pubTxt + '\n';
    L.st.copyid = (L.st.copyid || []).concat({ from: H.name, to: T.name, user });
    w.out(`\nNumber of key(s) added: 1\n\nNow try logging into the machine, with: "ssh '${target}'"\nand check to make sure that only the key(s) you wanted were added.\n\n`); return 0; };
  const go = (io) => { const w = io || c;
    const r0 = resolve(L, H, host); const T0 = r0 && hostByIp(L, r0.ip); const ak = T0 && authKeysOk(T0, user);
    if (ak && ak.keys && ak.keys.includes(pubB)) { w.err(`\n/usr/bin/ssh-copy-id: WARNING: All keys were skipped because they already exist on the remote system.\n\t\t(if you think this is a mistake, you may want to use -f option)\n\n`); return 0; }
    w.out('/usr/bin/ssh-copy-id: INFO: 1 key(s) remain to be installed -- if you are prompted now it is to install the new keys\n');
    const sub = Object.assign({}, c, { interactive: c.interactive, err: w.err, out: w.out }); const r = sshConnect(Object.assign(sub, { user: c.user }), target, { nopub: true });
    const wrap = a => ({ ask: a.ask, secret: a.secret, cont: (l, io2) => { const x = a.cont(l, io2); if (x && x.ask) return wrap(x); if (x && x.code != null && !x.ok) return x.code; return install(x, io2); } });
    if (r.ask) return wrap(r); return install(r, io); };
  const pre = sshReach(c, target, {}); if (pre) { c.err(pre.err + '\n'); return 1; }
  return withHostKey(c, target, go);
};
C.scp = (c) => { c.err('(simulation) scp n\'est pas simulé : copie le contenu avec cat et un heredoc, ou passe par ssh hôte \'commande\'.\n'); return 1; };

// ===================================================================== le monde d'Aurora : bastion, web01, mon01
const UNIT = {
  'ssh.service': `[Unit]\nDescription=OpenBSD Secure Shell server\nDocumentation=man:sshd(8) man:sshd_config(5)\nAfter=network.target auditd.service\nConditionPathExists=!/etc/ssh/sshd_not_to_be_run\n\n[Service]\nEnvironmentFile=-/etc/default/ssh\nExecStartPre=/usr/sbin/sshd -t\nExecStart=/usr/sbin/sshd -D $SSHD_OPTS\nExecReload=/usr/sbin/sshd -t\nExecReload=/bin/kill -HUP $MAINPID\nKillMode=process\nRestart=on-failure\nRestartPreventExitStatus=255\nType=notify\nRuntimeDirectory=sshd\nRuntimeDirectoryMode=0755\n\n[Install]\nWantedBy=multi-user.target\nAlias=sshd.service\n`,
  'cron.service': `[Unit]\nDescription=Regular background program processing daemon\nDocumentation=man:cron(8)\nAfter=remote-fs.target nss-user-lookup.target\n\n[Service]\nEnvironmentFile=-/etc/default/cron\nExecStart=/usr/sbin/cron -f -P $EXTRA_OPTS\nIgnoreSIGPIPE=false\nKillMode=process\nRestart=on-failure\nSyslogFacility=cron\n\n[Install]\nWantedBy=multi-user.target\n`,
  'nginx.service': `# Stop dance for nginx\n# =======================\n#\n# ExecStop sends SIGQUIT (graceful stop) to the nginx process.\n# If, after 5s (--retry QUIT/5) nginx is still running, systemd takes control\n# and sends SIGTERM (fast shutdown) to the main process.\n# After another 5s (TimeoutStopSec=5), and if nginx is alive, systemd sends\n# SIGKILL to all the remaining processes in the process group (KillMode=mixed).\n\n[Unit]\nDescription=A high performance web server and a reverse proxy server\nDocumentation=man:nginx(8)\nAfter=network-online.target remote-fs.target nss-lookup.target\nWants=network-online.target\nConditionFileIsExecutable=/usr/sbin/nginx\n\n[Service]\nType=forking\nPIDFile=/run/nginx.pid\nExecStartPre=/usr/sbin/nginx -t -q -g 'daemon on; master_process on;'\nExecStart=/usr/sbin/nginx -g 'daemon on; master_process on;'\nExecReload=/usr/sbin/nginx -g 'daemon on; master_process on;' -s reload\nExecStop=-/sbin/start-stop-daemon --quiet --stop --retry QUIT/5 --pidfile /run/nginx.pid\nTimeoutStopSec=5\nKillMode=mixed\n\n[Install]\nWantedBy=multi-user.target\n`,
  'nftables.service': `[Unit]\nDescription=nftables\nDocumentation=man:nft(8) http://wiki.nftables.org\nWants=network-pre.target\nBefore=network-pre.target shutdown.target\nConflicts=shutdown.target\nDefaultDependencies=no\n\n[Service]\nType=oneshot\nRemainAfterExit=yes\nStandardInput=null\nProtectSystem=full\nProtectHome=true\nExecStart=/usr/sbin/nft -f /etc/nftables.conf\nExecReload=/usr/sbin/nft -f /etc/nftables.conf\nExecStop=/usr/sbin/nft flush ruleset\n\n[Install]\nWantedBy=sysinit.target\n`,
  'logrotate.service': `[Unit]\nDescription=Rotate log files\nDocumentation=man:logrotate(8) man:logrotate.conf(5)\nRequiresMountsFor=/var/log\nConditionACPower=true\n\n[Service]\nType=oneshot\nExecStart=/usr/sbin/logrotate /etc/logrotate.conf\nNice=19\nIOSchedulingClass=best-effort\nIOSchedulingPriority=7\n`,
  'logrotate.timer': `[Unit]\nDescription=Daily rotation of log files\nDocumentation=man:logrotate(8) man:logrotate.conf(5)\n\n[Timer]\nOnCalendar=daily\nAccuracySec=1h\nPersistent=true\n\n[Install]\nWantedBy=timers.target\n`,
  'systemd-journald.service': `[Unit]\nDescription=Journal Service\nDocumentation=man:systemd-journald.service(8) man:journald.conf(5)\n\n[Service]\nType=notify\nExecStart=/usr/lib/systemd/systemd-journald\nRestart=always\n`,
  'systemd-logind.service': `[Unit]\nDescription=User Login Management\nDocumentation=man:sd-login(3) man:systemd-logind.service(8) man:logind.conf(5)\n\n[Service]\nExecStart=/usr/lib/systemd/systemd-logind\nRestart=always\n`,
  'systemd-timesyncd.service': `[Unit]\nDescription=Network Time Synchronization\nDocumentation=man:systemd-timesyncd.service(8)\n\n[Service]\nType=notify\nExecStart=/usr/lib/systemd/systemd-timesyncd\nUser=systemd-timesync\n\n[Install]\nWantedBy=sysinit.target\n`,
  'networking.service': `[Unit]\nDescription=Raise network interfaces\nDocumentation=man:interfaces(5)\n\n[Service]\nType=oneshot\nRemainAfterExit=yes\nExecStart=/usr/sbin/ifup -a --read-environment\n\n[Install]\nWantedBy=multi-user.target\n`,
  'snmpd.service': `[Unit]\nDescription=Simple Network Management Protocol (SNMP) Daemon.\nAfter=network.target\n\n[Service]\nType=simple\nExecStart=/usr/sbin/snmpd -LOw -u Debian-snmp -g Debian-snmp -I -smux,mteTrigger,mteTriggerConf -f -p /run/snmpd.pid\nExecReload=/bin/kill -HUP $MAINPID\n\n[Install]\nWantedBy=multi-user.target\n`,
  'ufw.service': `[Unit]\nDescription=Uncomplicated firewall\nDocumentation=man:ufw(8)\nDefaultDependencies=no\nBefore=network-pre.target\n\n[Service]\nType=oneshot\nRemainAfterExit=yes\nExecStart=/usr/lib/ufw/ufw-init start quiet\nExecStop=/usr/lib/ufw/ufw-init stop\n\n[Install]\nWantedBy=multi-user.target\n`,
  'centengine.service': `[Unit]\nDescription=Centreon Engine\nAfter=network.target\n\n[Service]\nExecStart=/usr/sbin/centengine /etc/centreon-engine/centengine.cfg\nUser=centreon-engine\nRestart=on-failure\n\n[Install]\nWantedBy=multi-user.target\n`,
  'gorgoned.service': `[Unit]\nDescription=Centreon Gorgone\nAfter=network.target\n\n[Service]\nExecStart=/usr/bin/perl /usr/bin/gorgoned --config=/etc/centreon-gorgone/config.yaml\nUser=centreon-gorgone\nRestart=on-failure\n\n[Install]\nWantedBy=multi-user.target\n`,
};
const AURORA_UNIT = `[Unit]\nDescription=Aurora API (gunicorn)\nAfter=network-online.target\nWants=network-online.target\n\n[Service]\nType=simple\nUser=aurora-api\nGroup=aurora-api\nWorkingDirectory=/opt/aurora-api\nEnvironmentFile=/etc/aurora-api/env\nExecStart=/opt/aurora-api/venv/bin/gunicorn --workers 3 --bind 127.0.0.1:8080 aurora.wsgi:app\nRestart=on-failure\nRestartSec=5\n\n[Install]\nWantedBy=multi-user.target\n`;
const SSHD_CONFIG = `\n# This is the sshd server system-wide configuration file.  See\n# sshd_config(5) for more information.\n\n# This sshd was compiled with PATH=/usr/local/bin:/usr/bin:/bin:/usr/games\n\n# The strategy used for options in the default sshd_config shipped with\n# OpenSSH is to specify options with their default value where\n# possible, but leave them commented.  Uncommented options override the\n# default value.\n\nInclude /etc/ssh/sshd_config.d/*.conf\n\n#Port 22\n#AddressFamily any\n#ListenAddress 0.0.0.0\n#ListenAddress ::\n\n#HostKey /etc/ssh/ssh_host_rsa_key\n#HostKey /etc/ssh/ssh_host_ecdsa_key\n#HostKey /etc/ssh/ssh_host_ed25519_key\n\n# Logging\n#SyslogFacility AUTH\n#LogLevel INFO\n\n# Authentication:\n\n#LoginGraceTime 2m\nPermitRootLogin yes\n#StrictModes yes\n#MaxAuthTries 6\n#MaxSessions 10\n\n#PubkeyAuthentication yes\n\n# Expect .ssh/authorized_keys2 to be disregarded by default in future.\n#AuthorizedKeysFile\t.ssh/authorized_keys .ssh/authorized_keys2\n\n#AuthorizedPrincipalsFile none\n\n# To disable tunneled clear text passwords, change to "no" here!\n#PasswordAuthentication yes\n#PermitEmptyPasswords no\n\n# Change to "yes" to enable keyboard-interactive authentication.  Depending on\n# the PAM configuration, this may bypass the setting of\n# "PasswordAuthentication", "PermitEmptyPasswords", and\n# "PermitRootLogin" without-password.\nKbdInteractiveAuthentication no\n\nUsePAM yes\n\n#AllowAgentForwarding yes\n#AllowTcpForwarding yes\n#GatewayPorts no\nX11Forwarding yes\n#PrintMotd yes\nPrintMotd no\n#TCPKeepAlive yes\n#ClientAliveInterval 0\n#ClientAliveCountMax 3\n\n# no default banner path\n#Banner none\n\n# Allow client to pass locale and color environment variables\nAcceptEnv LANG LC_* COLORTERM NO_COLOR\n\n# override default of no subsystems\nSubsystem\tsftp\t/usr/lib/openssh/sftp-server\n`;
const NGINX_CONF = `user www-data;\nworker_processes auto;\npid /run/nginx.pid;\nerror_log /var/log/nginx/error.log;\ninclude /etc/nginx/modules-enabled/*.conf;\n\nevents {\n\tworker_connections 768;\n\t# multi_accept on;\n}\n\nhttp {\n\n\t##\n\t# Basic Settings\n\t##\n\n\tsendfile on;\n\ttcp_nopush on;\n\ttypes_hash_max_size 2048;\n\t# server_tokens off;\n\n\tinclude /etc/nginx/mime.types;\n\tdefault_type application/octet-stream;\n\n\t##\n\t# SSL Settings\n\t##\n\n\tssl_protocols TLSv1.2 TLSv1.3; # Dropping SSLv3, ref: POODLE\n\tssl_prefer_server_ciphers off;\n\n\t##\n\t# Logging Settings\n\t##\n\n\taccess_log /var/log/nginx/access.log;\n\n\t##\n\t# Gzip Settings\n\t##\n\n\tgzip on;\n\n\t##\n\t# Virtual Host Configs\n\t##\n\n\tinclude /etc/nginx/conf.d/*.conf;\n\tinclude /etc/nginx/sites-enabled/*;\n}\n`;
const INTRANET_SITE = `# Intranet Aurora : site statique + API (gunicorn sur 127.0.0.1:8080)\nserver {\n\tlisten 80;\n\tserver_name intranet.aurora-sport.fr web01.aurora-sport.fr;\n\treturn 301 https://$host$request_uri;\n}\n\nserver {\n\tlisten 443 ssl;\n\tserver_name intranet.aurora-sport.fr web01.aurora-sport.fr;\n\n\tssl_certificate     /etc/ssl/certs/intranet.aurora-sport.fr.pem;\n\tssl_certificate_key /etc/ssl/private/intranet.aurora-sport.fr.key;\n\n\troot /srv/intranet;\n\tindex index.html;\n\n\taccess_log /var/log/nginx/intranet.access.log;\n\n\tlocation / {\n\t\ttry_files $uri $uri/ =404;\n\t}\n\n\tlocation /api/ {\n\t\tproxy_pass http://127.0.0.1:8080;\n\t\tproxy_set_header Host $host;\n\t\tproxy_set_header X-Real-IP $remote_addr;\n\t}\n}\n`;
const NFT_DEFAULT = `#!/usr/sbin/nft -f\n\nflush ruleset\n\ntable inet filter {\n\tchain input {\n\t\ttype filter hook input priority filter;\n\t}\n\tchain forward {\n\t\ttype filter hook forward priority filter;\n\t}\n\tchain output {\n\t\ttype filter hook output priority filter;\n\t}\n}\n`;
const LOGROTATE_CONF = `# see "man logrotate" for details\n\n# global options do not affect preceding include directives\n\n# rotate log files weekly\nweekly\n\n# keep 4 weeks worth of backlogs\nrotate 4\n\n# create new (empty) log files after rotating old ones\ncreate\n\n# use date as a suffix of the rotated file\n#dateext\n\n# uncomment this if you want your log files compressed\n#compress\n\n# packages drop log rotation information into this directory\ninclude /etc/logrotate.d\n\n# system-specific logs may also be configured here.\n`;
X.TEXT = { SSHD_CONFIG, NGINX_CONF, INTRANET_SITE, NFT_DEFAULT, AURORA_UNIT, LOGROTATE_CONF };
const HOSTS = {
  bastion: { os: 'debian', ip: '10.20.0.10', gw: '10.20.0.1', mac: '00:15:5d:0a:00:0a', mem: 1967.4, role: 'Bastion d\'administration' },
  web01: { os: 'debian', ip: '10.20.10.21', gw: '10.20.10.1', mac: '00:15:5d:0a:14:15', mem: 3916.2, role: 'Intranet (nginx + API)' },
  mon01: { os: 'ubuntu', ip: '10.20.10.30', gw: '10.20.10.1', mac: '00:15:5d:0a:14:1e', mem: 7941.8, role: 'Supervision (Centreon)' },
};
X.HOSTS = HOSTS;
const GB = 1073741824, MB = 1048576;
function makeHost(L, name) {
  const def = HOSTS[name]; const t0 = L.boot; const old = t0 - 120 * 864e5;
  const H = { name, os: def.os, ip: def.ip, gw: def.gw, mac: def.mac, mem: def.mem, fs: {}, svc: {}, procs: [], journal: [], pkgs: {}, nextPid: 380, held: [], boot: t0, machineId: hex(name + 'mid', 32), kernel: def.os === 'ubuntu' ? '7.0.0-31-generic' : '6.12.117+deb13-amd64', upgradable: {}, nft: null, ufw: null };
  const D = (p, m = 0o755, u = 0, g = 0, t = old) => { H.fs[p] = { t: 'd', m, u, g, mt: t }; };
  const F = (p, c, m = 0o644, u = 0, g = 0, o = {}) => { H.fs[p] = Object.assign({ t: 'f', m, u, g, c, mt: o.mt || old }, o); };
  const Ln = (p, to) => { H.fs[p] = { t: 'l', m: 0o777, u: 0, g: 0, to, mt: old }; };
  ['/', '/etc', '/home', '/usr', '/usr/bin', '/usr/sbin', '/usr/lib', '/usr/lib/systemd', '/usr/lib/systemd/system', '/usr/local', '/usr/local/bin', '/usr/local/sbin', '/usr/share', '/usr/share/doc', '/var', '/var/lib', '/var/cache', '/var/cache/apt', '/var/cache/apt/archives', '/var/log', '/var/backups', '/var/spool', '/var/spool/cron', '/var/mail', '/var/tmp', '/opt', '/srv', '/run', '/dev', '/boot', '/boot/efi', '/mnt', '/media', '/etc/systemd', '/etc/systemd/system', '/etc/systemd/system/multi-user.target.wants', '/etc/systemd/system/timers.target.wants', '/etc/systemd/system/sysinit.target.wants', '/etc/systemd/journald.conf.d', '/etc/ssh', '/etc/ssh/sshd_config.d', '/etc/logrotate.d', '/etc/cron.d', '/etc/cron.daily', '/etc/cron.hourly', '/etc/cron.weekly', '/etc/cron.monthly', '/etc/apt', '/etc/apt/sources.list.d', '/etc/skel', '/etc/sudoers.d', '/etc/default', '/etc/init.d', '/etc/ssl', '/etc/ssl/certs', '/etc/profile.d', '/var/lib/logrotate', '/var/lib/apt', '/var/lib/dpkg', '/var/log/apt', '/etc/network'].forEach(p => D(p));
  D('/root', 0o700); D('/tmp', 0o1777); D('/var/tmp', 0o1777); D('/etc/ssl/private', 0o710, 0, 0);
  D('/var/spool/cron/crontabs', 0o1730, 0, 0); D('/var/log/journal', 0o2755, 0, 4); D('/var/log/journal/' + H.machineId, 0o2755, 0, 4);
  Ln('/bin', 'usr/bin'); Ln('/sbin', 'usr/sbin'); Ln('/lib', 'usr/lib');
  F('/dev/null', ''); H.fs['/dev/null'].m = 0o666; H.fs['/dev/null'].dev = '1, 3';
  const deb = def.os === 'debian';
  F('/etc/os-release', deb ? `PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nVERSION_ID="13"\nVERSION="13 (trixie)"\nVERSION_CODENAME=trixie\nDEBIAN_VERSION_FULL=13.8\nID=debian\nHOME_URL="https://www.debian.org/"\nSUPPORT_URL="https://www.debian.org/support"\nBUG_REPORT_URL="https://bugs.debian.org/"\n` : `PRETTY_NAME="Ubuntu 26.04.1 LTS"\nNAME="Ubuntu"\nVERSION_ID="26.04"\nVERSION="26.04.1 LTS (Resolute Raccoon)"\nVERSION_CODENAME=resolute\nID=ubuntu\nID_LIKE=debian\nHOME_URL="https://www.ubuntu.com/"\nSUPPORT_URL="https://help.ubuntu.com/"\nBUG_REPORT_URL="https://bugs.launchpad.net/ubuntu/"\nPRIVACY_POLICY_URL="https://www.ubuntu.com/legal/terms-and-policies/privacy-policy"\nUBUNTU_CODENAME=resolute\nLOGO=ubuntu-logo\n`);
  if (deb) F('/etc/debian_version', '13.8\n'); else F('/etc/debian_version', 'forky/sid\n');
  F('/etc/hostname', name + '\n'); F('/etc/timezone', 'Europe/Paris\n'); Ln('/etc/localtime', '/usr/share/zoneinfo/Europe/Paris');
  F('/etc/hosts', `127.0.0.1\tlocalhost\n127.0.1.1\t${name}.aurora-sport.fr\t${name}\n\n# The following lines are desirable for IPv6 capable hosts\n::1     localhost ip6-localhost ip6-loopback\nff02::1 ip6-allnodes\nff02::2 ip6-allrouters\n`);
  F('/etc/resolv.conf', `# Généré par l'équipe infra : DNS de l'AD (dc01)\ndomain aurora-sport.fr\nsearch aurora-sport.fr\nnameserver 10.20.0.53\n`);
  F('/etc/network/interfaces', `# This file describes the network interfaces available on your system\n# and how to activate them. For more information, see interfaces(5).\n\nsource /etc/network/interfaces.d/*\n\n# The loopback network interface\nauto lo\niface lo inet loopback\n\n# The primary network interface (Hyper-V : carte synthétique)\nallow-hotplug eth0\niface eth0 inet static\n\taddress ${def.ip}/24\n\tgateway ${def.gw}\n`);
  F('/etc/fstab', `# /etc/fstab: static file system information.\n# <file system> <mount point>   <type>  <options>       <dump>  <pass>\nUUID=${hex(name + 'r', 8)}-${hex(name + 'r2', 4)}-4c1e-9a7b-${hex(name + 'r3', 12)} /               ext4    errors=remount-ro 0       1\nUUID=${hex(name + 'e', 4).toUpperCase()}-${hex(name + 'e2', 4).toUpperCase()}  /boot/efi       vfat    umask=0077      0       1\n${name === 'web01' ? `UUID=${hex(name + 's', 8)}-${hex(name + 's2', 4)}-41d0-8c2f-${hex(name + 's3', 12)} /srv            ext4    defaults        0       2\n` : ''}`);
  const users = [['root', 0, 0, 'root', '/root', '/bin/bash'], ['daemon', 1, 1, 'daemon', '/usr/sbin', '/usr/sbin/nologin'], ['bin', 2, 2, 'bin', '/bin', '/usr/sbin/nologin'], ['sys', 3, 3, 'sys', '/dev', '/usr/sbin/nologin'], ['sync', 4, 65534, 'sync', '/bin', '/bin/sync'], ['man', 6, 12, 'man', '/var/cache/man', '/usr/sbin/nologin'], ['mail', 8, 8, 'mail', '/var/mail', '/usr/sbin/nologin'], ['www-data', 33, 33, 'www-data', '/var/www', '/usr/sbin/nologin'], ['backup', 34, 34, 'backup', '/var/backups', '/usr/sbin/nologin'], ['nobody', 65534, 65534, 'nobody', '/nonexistent', '/usr/sbin/nologin'], ['_apt', 42, 65534, '', '/nonexistent', '/usr/sbin/nologin'], ['systemd-network', 998, 998, 'systemd Network Management', '/', '/usr/sbin/nologin'], ['systemd-timesync', 996, 996, 'systemd Time Synchronization', '/', '/usr/sbin/nologin'], ['messagebus', 100, 101, '', '/nonexistent', '/usr/sbin/nologin'], ['sshd', 101, 65534, '', '/run/sshd', '/usr/sbin/nologin'], ['quentin', 1000, 1000, 'Quentin,,,', '/home/quentin', '/bin/bash']];
  const groups = [['root', 0, ''], ['daemon', 1, ''], ['bin', 2, ''], ['sys', 3, ''], ['adm', 4, 'quentin'], ['tty', 5, ''], ['disk', 6, ''], ['mail', 8, ''], ['man', 12, ''], ['sudo', 27, 'quentin'], ['www-data', 33, ''], ['backup', 34, ''], ['shadow', 42, ''], ['utmp', 43, ''], ['staff', 50, ''], ['users', 100, 'quentin'], ['messagebus', 101, ''], ['crontab', 102, ''], ['nogroup', 65534, ''], ['systemd-journal', 999, ''], ['systemd-network', 998, ''], ['systemd-timesync', 996, ''], ['quentin', 1000, '']];
  if (name === 'web01') { users.push(['aurora-api', 997, 997, 'Aurora API', '/opt/aurora-api', '/usr/sbin/nologin'], ['ext-agence', 1001, 1001, 'Agence Pixel (prestataire),,,', '/home/ext-agence', '/bin/bash']); groups.push(['aurora-api', 997, ''], ['ext-agence', 1001, '']); }
  if (name === 'mon01') { users.push(['Debian-snmp', 110, 115, '', '/var/lib/snmp', '/bin/false'], ['centreon-engine', 995, 995, 'Centreon Engine', '/var/lib/centreon-engine', '/bin/bash'], ['centreon-gorgone', 994, 994, 'Centreon Gorgone', '/var/lib/centreon-gorgone', '/bin/bash']); groups.push(['Debian-snmp', 115, ''], ['centreon-engine', 995, ''], ['centreon-gorgone', 994, '']); }
  F('/etc/passwd', users.map(u => u.join(':').replace(/^([^:]+):(\d+):/, '$1:x:$2:')).join('\n') + '\n');
  F('/etc/group', groups.map(g => `${g[0]}:x:${g[1]}:${g[2]}`).join('\n') + '\n');
  F('/etc/shadow', users.map(u => `${u[0]}:${u[0] === 'quentin' || u[0] === 'ext-agence' ? '$y$j9T$' + fakeB64(u[0] + name, 22) + '$' + fakeB64(u[0] + name + 'h', 43) : u[0] === 'root' ? '*' : '*'}:20380:0:99999:7:::`).join('\n') + '\n', 0o640, 0, 42);
  F('/etc/gshadow', groups.map(g => `${g[0]}:*::${g[2]}`).join('\n') + '\n', 0o640, 0, 42);
  F('/etc/sudoers', `#\n# This file MUST be edited with the 'visudo' command as root.\n#\n# Please consider adding local content in /etc/sudoers.d/ instead of\n# directly modifying this file.\n#\nDefaults\tenv_reset\nDefaults\tmail_badpass\nDefaults\tsecure_path="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"\nDefaults\tuse_pty\n\n# User privilege specification\nroot\tALL=(ALL:ALL) ALL\n\n# Allow members of group sudo to execute any command\n%sudo\tALL=(ALL:ALL) ALL\n\n@includedir /etc/sudoers.d\n`, 0o440);
  F('/etc/sudoers.d/README', '#\n# Files in /etc/sudoers.d are parsed in sorted lexical order.\n', 0o440);
  F('/etc/skel/.bashrc', '# ~/.bashrc: executed by bash(1) for non-login shells.\n\n# If not running interactively, don\'t do anything\ncase $- in\n    *i*) ;;\n      *) return;;\nesac\n\nHISTCONTROL=ignoreboth\nHISTSIZE=1000\nalias ls=\'ls --color=auto\'\n'); F('/etc/skel/.profile', '# ~/.profile: executed by the command interpreter for login shells.\nif [ -n "$BASH_VERSION" ]; then\n    if [ -f "$HOME/.bashrc" ]; then\n\t. "$HOME/.bashrc"\n    fi\nfi\n'); F('/etc/skel/.bash_logout', '# ~/.bash_logout: executed by bash(1) when login shell exits.\n');
  mkHome(H, '/home/quentin', 1000, 1000, old); H.fs['/home/quentin'].m = 0o700;
  F('/root/.bashrc', H.fs['/etc/skel/.bashrc'].c, 0o644); F('/root/.profile', H.fs['/etc/skel/.profile'].c);
  F('/etc/login.defs', '#\n# /etc/login.defs - Configuration control definitions for the login package.\n#\nMAIL_DIR        /var/mail\nUMASK\t\t022\nHOME_MODE\t0700\nPASS_MAX_DAYS\t99999\nPASS_MIN_DAYS\t0\nPASS_WARN_AGE\t7\nUID_MIN\t\t\t 1000\nUID_MAX\t\t\t60000\nGID_MIN\t\t\t 1000\nGID_MAX\t\t\t60000\nUSERGROUPS_ENAB yes\nENCRYPT_METHOD YESCRYPT\n');
  F('/etc/default/useradd', '# Default values for useradd(8)\n#\n# The SHELL variable specifies the default login shell on your\n# system.\n# Similar to DSHELL in adduser. However, we use "sh" here because\n# useradd is a low level utility and should be as general\n# as possible\nSHELL=/bin/sh\n#\n# The default group for users\n# 100=users on Debian systems\n# Same as USERS_GID in adduser\n# This argument is used when the -n flag is specified.\n# The default behavior (when -n and -g are not specified) is to create a\n# primary user group with the same name as the user being added to the\n# system.\n# GROUP=100\n#\n# The default home directory. Same as DHOME for adduser\n# HOME=/home\n#\n# The number of days after a password expires until the account\n# is permanently disabled\n# INACTIVE=-1\n#\n# The default expire date\n# EXPIRE=\n#\n# The SKEL variable specifies the directory containing "skeletal" user\n# files; in other words, files such as a sample .profile that will be\n# copied to the new user\'s home directory when it is created.\n# SKEL=/etc/skel\n#\n# Defines whether the mail spool should be created while\n# creating the account\n# CREATE_MAIL_SPOOL=no\n');
  F('/etc/crontab', `# /etc/crontab: system-wide crontab\n# Unlike any other crontab you don't have to run the \`crontab'\n# command to install the new version when you edit this file\n# and files in /etc/cron.d. These files also have username fields,\n# that none of the other crontabs do.\n\nSHELL=/bin/sh\n# You can also override PATH, but by default, newer versions inherit it from the environment\n#PATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin\n\n# Example of job definition:\n# .---------------- minute (0 - 59)\n# |  .------------- hour (0 - 23)\n# |  |  .---------- day of month (1 - 31)\n# |  |  |  .------- month (1 - 12) OR jan,feb,mar,apr ...\n# |  |  |  |  .---- day of week (0 - 6) (Sunday=0 or 7) OR sun,mon,tue,wed,thu,fri,sat\n# |  |  |  |  |\n# *  *  *  *  * user-name command to be executed\n17 *\t* * *\troot\tcd / && run-parts --report /etc/cron.hourly\n25 6\t* * *\troot\ttest -x /usr/sbin/anacron || { cd / && run-parts --report /etc/cron.daily; }\n47 6\t* * 7\troot\ttest -x /usr/sbin/anacron || { cd / && run-parts --report /etc/cron.weekly; }\n52 6\t1 * *\troot\ttest -x /usr/sbin/anacron || { cd / && run-parts --report /etc/cron.monthly; }\n#\n`);
  F('/etc/cron.d/e2scrub_all', '30 3 * * 0 root test -e /run/systemd/system || SERVICE_MODE=1 /usr/lib/x86_64-linux-gnu/e2fsprogs/e2scrub_all_cron\n10 3 * * * root test -e /run/systemd/system || SERVICE_MODE=1 /sbin/e2scrub_all -A -r\n');
  F('/etc/cron.daily/dpkg', '#!/bin/sh\n# Skip if systemd is running.\nif [ -d /run/systemd/system ]; then\n    exit 0\nfi\n/usr/libexec/dpkg/dpkg-db-backup\n', 0o755, 0, 0, { script: true });
  F('/etc/apt/sources.list.d/' + (deb ? 'debian.sources' : 'ubuntu.sources'), deb ? 'Types: deb\nURIs: http://deb.debian.org/debian\nSuites: trixie trixie-updates\nComponents: main non-free-firmware\nSigned-By: /usr/share/keyrings/debian-archive-keyring.pgp\n\nTypes: deb\nURIs: http://security.debian.org/debian-security\nSuites: trixie-security\nComponents: main non-free-firmware\nSigned-By: /usr/share/keyrings/debian-archive-keyring.pgp\n' : 'Types: deb\nURIs: http://archive.ubuntu.com/ubuntu/\nSuites: resolute resolute-updates resolute-backports\nComponents: main restricted universe multiverse\nSigned-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg\n\nTypes: deb\nURIs: http://security.ubuntu.com/ubuntu/\nSuites: resolute-security\nComponents: main restricted universe multiverse\nSigned-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg\n');
  F('/etc/systemd/journald.conf', '#  This file is part of systemd.\n#\n# Entries in this file show the compile time defaults. Local configuration\n# should be created by either modifying this file (or a copy of it placed in\n# /etc/ if the original file is shipped in /usr/), or by creating "drop-ins" in\n# the /etc/systemd/journald.conf.d/ directory.\n\n[Journal]\n#Storage=auto\n#Compress=yes\n#SystemMaxUse=\n#SystemKeepFree=\n#MaxRetentionSec=0\n');
  F('/etc/logrotate.conf', LOGROTATE_CONF);
  F('/etc/logrotate.d/apt', '/var/log/apt/term.log {\n  rotate 12\n  monthly\n  compress\n  missingok\n  notifempty\n}\n\n/var/log/apt/history.log {\n  rotate 12\n  monthly\n  compress\n  missingok\n  notifempty\n}\n');
  F('/etc/logrotate.d/dpkg', '/var/log/dpkg.log {\n\tmonthly\n\trotate 12\n\tcompress\n\tdelaycompress\n\tmissingok\n\tnotifempty\n\tcreate 644 root root\n}\n');
  F('/var/log/apt/history.log', `\nStart-Date: 2026-10-02  14:12:31\nCommandline: apt install nginx\nInstall: nginx:amd64 (1.26.3-3+deb13u1)\nEnd-Date: 2026-10-02  14:12:39\n`, 0o644); F('/var/log/apt/term.log', '', 0o640, 0, 4); F('/var/log/dpkg.log', `2026-11-22 06:41:02 status installed openssl:amd64 3.5.4-1~deb13u1\n`, 0o644);
  F('/var/log/journal/' + H.machineId + '/system.journal', '', 0o640, 0, 999, { sz: 24 * MB, bin: true }); F('/var/log/journal/' + H.machineId + '/user-1000.journal', '', 0o640, 0, 999, { sz: 8 * MB, bin: true });
  for (let k = 1; k <= 3; k++) F(`/var/log/journal/${H.machineId}/system@${hex(name + k, 32)}-${'0'.repeat(10)}${k}-${hex(k + 'x', 16)}.journal`, '', 0o640, 0, 999, { sz: (k === 3 ? 40 : 48) * MB, bin: true, mt: old + k * 20 * 864e5 });
  F('/etc/ssh/sshd_config', SSHD_CONFIG); F('/etc/ssh/ssh_config', '# This is the ssh client system-wide configuration file.\n\nInclude /etc/ssh/ssh_config.d/*.conf\n\nHost *\n    SendEnv LANG LC_* COLORTERM NO_COLOR\n    HashKnownHosts yes\n    GSSAPIAuthentication yes\n');
  ['rsa', 'ecdsa', 'ed25519'].forEach(k => { F(`/etc/ssh/ssh_host_${k}_key`, '-----BEGIN OPENSSH PRIVATE KEY-----\n' + fakeB64(name + k, 64) + '\n-----END OPENSSH PRIVATE KEY-----\n', 0o600); F(`/etc/ssh/ssh_host_${k}_key.pub`, `ssh-${k === 'rsa' ? 'rsa' : k === 'ecdsa' ? 'ecdsa-sha2-nistp256' : 'ed25519'} AAAA${fakeB64(name + k + 'p', 60)} root@${name}\n`); });
  F('/etc/nftables.conf', NFT_DEFAULT, 0o755);
  F('/etc/default/ssh', '# Default settings for openssh-server. This file is sourced by /bin/sh from\n# /etc/init.d/ssh.\n\n# Options to pass to sshd\nSSHD_OPTS=\n');
  F('/etc/init.d/cron', '#!/bin/sh\n### BEGIN INIT INFO\n# Provides:          cron\n### END INIT INFO\n', 0o755); F('/etc/init.d/ssh', '#!/bin/sh\n### BEGIN INIT INFO\n# Provides:\t\tsshd\n### END INIT INFO\n', 0o755);
  F('/etc/ssl/certs/aurora-root-ca.pem', '-----BEGIN CERTIFICATE-----\n' + fakeB64('aurora-ca', 64) + '\n-----END CERTIFICATE-----\n');
  for (const p of BASEPKG) installBins(H, p, old);
  delete H.pkgs['ufw'];
  const units = ['ssh.service', 'cron.service', 'nftables.service', 'logrotate.service', 'logrotate.timer', 'systemd-journald.service', 'systemd-logind.service', 'systemd-timesyncd.service', 'networking.service'];
  if (!deb) { units.push('ufw.service'); installBins(H, 'ufw', old); }
  for (const u of units) F('/usr/lib/systemd/system/' + u, UNIT[u]);
  const en = (u, tg = 'multi-user.target') => Ln(`/etc/systemd/system/${tg}.wants/${u}`, '/usr/lib/systemd/system/' + u);
  en('ssh.service'); en('cron.service'); en('networking.service'); en('logrotate.timer', 'timers.target'); en('systemd-timesyncd.service', 'sysinit.target'); Ln('/etc/systemd/system/sshd.service', '/usr/lib/systemd/system/ssh.service');
  if (!deb) en('ufw.service');
  // fichiers de journalisation classiques
  F('/var/log/wtmp.db', '', 0o644, 0, 43, { sz: 48 * 1024, bin: true }); F('/var/log/alternatives.log', 'update-alternatives 2026-10-02 14:12:35: run with --install /usr/bin/editor editor /usr/bin/vim.tiny 15\n');
  // montages (Hyper-V : disques SCSI synthétiques)
  H.mounts = [{ dev: '/dev/sda2', mp: '/', fs: 'ext4', size: name === 'web01' ? 39.5 * GB : name === 'mon01' ? 59 * GB : 19.5 * GB, target: name === 'web01' ? 0.31 : name === 'mon01' ? 0.42 : 0.18 },
    { dev: 'udev', mp: '/dev', fs: 'devtmpfs', size: 1.9 * GB, fixed: 0 }, { dev: 'tmpfs', mp: '/run', fs: 'tmpfs', size: 392 * MB, fixed: 1.1 * MB },
    { dev: 'tmpfs', mp: '/dev/shm', fs: 'tmpfs', size: 1.9 * GB, fixed: 0 }, { dev: 'tmpfs', mp: '/run/lock', fs: 'tmpfs', size: 5 * MB, fixed: 0 }, { dev: 'tmpfs', mp: '/tmp', fs: 'tmpfs', size: 1.9 * GB, base: 8192 },
    { dev: '/dev/sda1', mp: '/boot/efi', fs: 'vfat', size: 511 * MB, fixed: 8.8 * MB }];
  if (name === 'web01') H.mounts.push({ dev: '/dev/sdb1', mp: '/srv', fs: 'ext4', size: 59 * GB, target: 0.06 });
  H.mounts.push({ dev: 'tmpfs', mp: '/run/user/1000', fs: 'tmpfs', size: 392 * MB, fixed: 12 * 1024 });
  const disk = name === 'web01' ? '40G' : name === 'mon01' ? '60G' : '20G';
  H.lsblk = `NAME   MAJ:MIN RM  SIZE RO TYPE MOUNTPOINTS\nsda      8:0    0   ${pad(disk, 4)} 0 disk \n├─sda1   8:1    0  512M  0 part /boot/efi\n└─sda2   8:2    0 ${lpad(disk.replace('G', '') - 0.5 + 'G', 5)}  0 part /\n${name === 'web01' ? 'sdb      8:16   0   60G  0 disk \n└─sdb1   8:17   0   60G  0 part /srv\n' : ''}sr0     11:0    1 1024M  0 rom  \n`;
  H.lsblkF = `NAME   FSTYPE FSVER LABEL UUID                                 FSAVAIL FSUSE% MOUNTPOINTS\nsda                                                                           \n├─sda1 vfat   FAT32       ${hex(name + 'e', 4).toUpperCase()}-${hex(name + 'e2', 4).toUpperCase()}                            502.2M     2% /boot/efi\n└─sda2 ext4   1.0         ${hex(name + 'r', 8)}-${hex(name + 'r2', 4)}-4c1e-9a7b-${hex(name + 'r3', 12)}     25G    33% /\n${name === 'web01' ? `sdb                                                                           \n└─sdb1 ext4   1.0         ${hex(name + 's', 8)}-${hex(name + 's2', 4)}-41d0-8c2f-${hex(name + 's3', 12)}   52.9G     6% /srv\n` : ''}`;
  H.mountAt = {}; for (const m of H.mounts) H.mountAt[m.mp] = true;
  // rôles
  if (name === 'web01') buildWeb01(H, F, D, Ln, en, old);
  if (name === 'mon01') buildMon01(H, F, D, Ln, en, old);
  if (name === 'bastion') { F('/home/quentin/.ssh/known_hosts', '', 0o600, 1000, 1000); D('/home/quentin/.ssh', 0o700, 1000, 1000); F('/home/quentin/.ssh/known_hosts', `web01 ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI${fakeB64('10.20.10.21hostkey', 43)}\nmon01 ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI${fakeB64('10.20.10.30hostkey', 43)}\n`, 0o600, 1000, 1000); F('/home/quentin/serveurs.txt', 'bastion  10.20.0.10   Debian 13   rebond d\'administration (VLAN admin)\nweb01    10.20.10.21  Debian 13   intranet : nginx + API gunicorn\nmon01    10.20.10.30  Ubuntu 26.04 supervision Centreon (poller)\ndb01     10.20.10.40  -           PostgreSQL (géré par le prestataire)\n', 0o644, 1000, 1000); H.upgradable = { 'openssh-client': '1:10.0p1-7+deb13u1', 'openssh-server': '1:10.0p1-7+deb13u1', 'openssl': '3.5.4-1~deb13u2' }; }
  return H;
}
function buildWeb01(H, F, D, Ln, en, old) {
  installBins(H, 'nginx', old); installBins(H, 'python3', old);
  ['/etc/nginx', '/etc/nginx/sites-available', '/etc/nginx/sites-enabled', '/etc/nginx/conf.d', '/etc/nginx/modules-enabled', '/var/www', '/var/www/html', '/opt/aurora-api', '/opt/aurora-api/venv', '/opt/aurora-api/venv/bin', '/opt/aurora-api/aurora', '/etc/aurora-api', '/var/lib/nginx'].forEach(p => D(p));
  D('/var/log/nginx', 0o755, 33, 4); D('/var/log/aurora-api', 0o750, 997, 4); D('/var/backups/old', 0o755);
  F('/etc/nginx/nginx.conf', NGINX_CONF); F('/etc/nginx/mime.types', 'types {\n    text/html                                        html htm shtml;\n    text/css                                         css;\n    application/javascript                           js;\n    application/json                                 json;\n    image/png                                        png;\n    image/svg+xml                                    svg svgz;\n}\n');
  F('/etc/nginx/sites-available/default', '# Default server configuration\n#\nserver {\n\tlisten 80 default_server;\n\troot /var/www/html;\n\tindex index.html index.htm index.nginx-debian.html;\n\tserver_name _;\n\tlocation / {\n\t\ttry_files $uri $uri/ =404;\n\t}\n}\n');
  F('/etc/nginx/sites-available/intranet', INTRANET_SITE); Ln('/etc/nginx/sites-enabled/intranet', '/etc/nginx/sites-available/intranet');
  F('/var/www/html/index.nginx-debian.html', '<!DOCTYPE html>\n<html>\n<head>\n<title>Welcome to nginx!</title>\n</head>\n<body>\n<h1>Welcome to nginx!</h1>\n</body>\n</html>\n');
  F('/etc/ssl/certs/intranet.aurora-sport.fr.pem', '-----BEGIN CERTIFICATE-----\n' + fakeB64('intranet', 64) + '\n-----END CERTIFICATE-----\n'); F('/etc/ssl/private/intranet.aurora-sport.fr.key', '-----BEGIN PRIVATE KEY-----\n' + fakeB64('intranetk', 64) + '\n-----END PRIVATE KEY-----\n', 0o640);
  D('/srv/intranet', 0o755, 0, 0); F('/srv/intranet/index.html', '<!DOCTYPE html>\n<html lang="fr">\n<head><meta charset="utf-8"><title>Intranet Aurora</title></head>\n<body>\n<h1>Intranet Aurora</h1>\n<p>Planning des salles, annuaire, actus du club.</p>\n</body>\n</html>\n', 0o644); F('/srv/intranet/annuaire.html', '<h1>Annuaire</h1>\n', 0o644); D('/srv/intranet/assets', 0o755); F('/srv/intranet/assets/aurora.css', 'body{font-family:sans-serif}\n', 0o644);
  F('/opt/aurora-api/venv/bin/gunicorn', '', 0o755, 0, 0, { bin: true, sz: 220 }); F('/opt/aurora-api/venv/bin/python3', '', 0o755, 0, 0, { bin: true, sz: 8000 }); F('/opt/aurora-api/aurora/wsgi.py', 'from aurora import create_app\napp = create_app()\n'); F('/opt/aurora-api/requirements.txt', 'flask==3.1.2\ngunicorn==23.0.0\npsycopg[binary]==3.2.10\n');
  F('/etc/aurora-api/env', '# Configuration de l\'API intranet\nDB_HOST=db01.aurora-sport.fr\nDB_NAME=aurora\nDB_USER=aurora_api\nLOG_LEVEL=info\n', 0o640, 0, 997);
  F('/etc/systemd/system/aurora-api.service', AURORA_UNIT); en('aurora-api.service', 'multi-user.target'); H.fs['/etc/systemd/system/multi-user.target.wants/aurora-api.service'].to = '/etc/systemd/system/aurora-api.service';
  F('/usr/lib/systemd/system/nginx.service', UNIT['nginx.service']); en('nginx.service'); F('/etc/init.d/nginx', '#!/bin/sh\n### BEGIN INIT INFO\n# Provides:          nginx\n### END INIT INFO\n', 0o755);
  F('/etc/logrotate.d/nginx', '/var/log/nginx/*.log {\n\tdaily\n\tmissingok\n\trotate 14\n\tcompress\n\tdelaycompress\n\tnotifempty\n\tcreate 0640 www-data adm\n\tsharedscripts\n\tprerotate\n\t\tif [ -d /etc/logrotate.d/httpd-prerotate ]; then \\\n\t\t\trun-parts /etc/logrotate.d/httpd-prerotate; \\\n\t\tfi \\\n\tendscript\n\tpostrotate\n\t\tinvoke-rc.d nginx rotate >/dev/null 2>&1\n\tendscript\n}\n');
  const ips = ['10.20.30.41', '10.20.30.57', '10.20.31.12', '10.20.30.41', '10.20.30.88', '10.20.31.12', '10.20.30.41', '10.20.10.30'];
  const pages = ['/', '/annuaire.html', '/api/planning', '/assets/aurora.css', '/api/salles', '/', '/api/planning', '/'];
  let acc = ''; for (let k = 0; k < 60; k++) { const t = H.boot + 600e3 + k * 431e3; const ip = ips[k % ips.length]; const pg = pages[(k * 3) % pages.length]; const code = pg.startsWith('/api') && k % 7 === 3 ? 502 : 200; acc += `${ip} - - [${p2(loc(t).getUTCDate())}/${MON[loc(t).getUTCMonth()]}/${loc(t).getUTCFullYear()}:${fmt.hms(t)} +0100] "GET ${pg} HTTP/1.1" ${code} ${code === 200 ? 512 + (k * 37) % 900 : 157} "-" "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"\n`; }
  F('/var/log/nginx/access.log', '', 0o640, 33, 4); F('/var/log/nginx/error.log', '', 0o640, 33, 4); F('/var/log/nginx/intranet.access.log', acc, 0o640, 33, 4);
  F('/var/log/nginx/intranet.access.log.1', acc.split('\n').slice(0, 30).join('\n') + '\n', 0o640, 33, 4);
  F('/var/log/aurora-api/app.log', `[${fmt.isot(H.boot)} +0100] [INFO] Starting gunicorn 23.0.0\n[${fmt.isot(H.boot)} +0100] [INFO] Listening at: http://127.0.0.1:8080\n`, 0o640, 997, 4);
  F('/var/backups/old/intranet-2025-12-01.tar.gz', '', 0o644, 0, 0, { sz: 412 * MB, bin: true, gz: true, mt: H.boot - 370 * 864e5 }); F('/var/backups/old/intranet-2026-03-01.tar.gz', '', 0o644, 0, 0, { sz: 455 * MB, bin: true, gz: true, mt: H.boot - 280 * 864e5 });
  D('/home/ext-agence', 0o700, 1001, 1001);
}
function buildMon01(H, F, D, Ln, en, old) {
  installBins(H, 'snmpd', old);
  ['/etc/centreon-engine', '/etc/centreon-gorgone', '/var/log/centreon-engine', '/var/log/centreon-gorgone', '/var/lib/centreon-engine'].forEach(p => D(p));
  F('/usr/lib/systemd/system/centengine.service', UNIT['centengine.service']); F('/usr/lib/systemd/system/gorgoned.service', UNIT['gorgoned.service']); F('/usr/lib/systemd/system/snmpd.service', UNIT['snmpd.service']);
  F('/usr/sbin/centengine', '', 0o755, 0, 0, { bin: true, sz: 3e6 }); F('/usr/bin/gorgoned', '', 0o755, 0, 0, { bin: true, sz: 4e5 });
  en('centengine.service'); en('gorgoned.service'); en('snmpd.service');
  F('/etc/centreon-engine/centengine.cfg', '# Centreon Engine — poller mon01\ncfg_file=/etc/centreon-engine/hosts.cfg\ncfg_file=/etc/centreon-engine/services.cfg\n');
  F('/etc/centreon-engine/hosts.cfg', 'define host {\n    host_name   web01\n    address     10.20.10.21\n}\ndefine host {\n    host_name   bastion\n    address     10.20.0.10\n}\n');
  F('/var/log/centreon-engine/centengine.log', `[${Math.floor(H.boot / 1000)}] SERVICE ALERT: web01;HTTPS;OK;HARD;1;HTTP OK: HTTP/1.1 200 OK - 1543 bytes in 0.012 second response time\n`, 0o644, 995, 995);
  H.ufw = { active: true, def: 'deny', rules: [{ act: 'allow', from: '10.20.0.0/24', port: [22, 22], proto: 'tcp' }, { act: 'allow', from: 'any', port: [443, 443], proto: 'tcp' }, { act: 'allow', from: 'any', port: [443, 443], proto: 'tcp', v6: true }] };
}
// démarrage : toutes les unités activées démarrent au boot
function bootHost(L, H) {
  const t = L.now; L.now = H.boot;
  jlog(L, H, 'kernel', `Linux version ${H.kernel} (debian-kernel@lists.debian.org) (x86_64-linux-gnu-gcc-14 (Debian 14.2.0-19) 14.2.0, GNU ld (GNU Binutils for Debian) 2.44) #1 SMP PREEMPT_DYNAMIC Debian 6.12.117-1 (2026-11-14)`, 5);
  jlog(L, H, 'kernel', 'Hypervisor detected: Microsoft Hyper-V', 6); jlog(L, H, 'kernel', 'hv_vmbus: registering driver hv_netvsc', 6); jlog(L, H, 'kernel', `EXT4-fs (sda2): mounted filesystem ${hex(H.name + 'r', 8)}-${hex(H.name + 'r2', 4)} ro with ordered data mode. Quota mode: none.`, 6);
  mkProc(H, { pid: 1, ppid: 0, cmd: '/sbin/init', comm: 'systemd', rss: 13640, mem: 0.3, start: H.boot }); H.nextPid = 380;
  jlog(L, H, 'systemd', `systemd 257.9-1~deb13u1 running in system mode (+PAM +AUDIT +SELINUX +APPARMOR +IMA +IPE +SMACK +SECCOMP +GCRYPT -GNUTLS +OPENSSL +ACL +BLKID +CURL +ELFUTILS +FIDO2 +IDN2 -IDN +IPTC +KMOD +LIBCRYPTSETUP +LIBCRYPTSETUP_PLUGINS +LIBFDISK +PCRE2 +PWQUALITY +P11KIT +QRENCODE +TPM2 +BZIP2 +LZ4 +XZ +ZLIB +ZSTD +BPF_FRAMEWORK +BTF -XKBCOMMON -UTMP +SYSVINIT +LIBARCHIVE)`, 6);
  for (const u of ['systemd-journald.service', 'systemd-logind.service']) { startUnit(L, H, u, {}); }
  const wants = d => kids(H, '/etc/systemd/system/' + d).map(k => k);
  const order = ['nftables.service', 'ufw.service', 'networking.service', 'systemd-timesyncd.service', 'cron.service', 'ssh.service', 'snmpd.service', 'centengine.service', 'gorgoned.service', 'aurora-api.service', 'nginx.service'];
  const en = new Set([...wants('multi-user.target.wants'), ...wants('sysinit.target.wants')]);
  for (const u of order) if (en.has(u)) { L.now += 1200; startUnit(L, H, u, {}); }
  for (const u of en) if (!order.includes(u) && unitText(H, u)) startUnit(L, H, u, {});
  for (const u of wants('timers.target.wants')) startUnit(L, H, u, {});
  H.procs.filter(p => !p.start).forEach(p => { p.start = L.now; });
  jlog(L, H, 'systemd', 'Reached target multi-user.target - Multi-User System.', 6); jlog(L, H, 'systemd', `Startup finished in 2.104s (kernel) + 6.871s (userspace) = 8.975s.`, 6);
  for (const n of unitFiles(H)) { const s = H.svc[n]; if (s && s.loaded == null) s.loaded = unitText(H, n); }
  L.now = t;
}
function bgLogs(L, H) {
  const t0 = H.boot; let t = t0 + 3600e3;
  while (t < L.t0 - 600e3) { jlog(L, H, 'CRON', `pam_unix(cron:session): session opened for user root(uid=0) by root(uid=0)`, 6, { t, unit: 'cron.service', pid: 2000 + (t / 1e5 | 0) % 900 }); jlog(L, H, 'CRON', `(root) CMD (cd / && run-parts --report /etc/cron.hourly)`, 6, { t: t + 1000, unit: 'cron.service', pid: 2000 + (t / 1e5 | 0) % 900 }); t += 3600e3; }
  if (H.name !== 'bastion') { const tt = L.t0 - 35 * 6e4; jlog(L, H, 'sshd-session', `Accepted password for quentin from 10.20.0.10 port 51734 ssh2`, 6, { t: tt, unit: 'ssh.service', pid: 4121 }); jlog(L, H, 'sshd-session', 'pam_unix(sshd:session): session opened for user quentin(uid=1000) by quentin(uid=0)', 6, { t: tt + 200, unit: 'ssh.service', pid: 4121 }); jlog(L, H, 'systemd-logind', 'New session 3 of user quentin.', 6, { t: tt + 300 }); }
  H.journal.sort((a, b) => a.t - b.t);
  for (const m of H.mounts) if (m.target != null) { m.base = 0; m.base = Math.max(0, Math.round(m.size * m.target - mountUsed(H, m))); delete m.target; }
}
// ===================================================================== création d'un lab
function createLab(spec) {
  spec = spec || {};
  const T0 = spec.t0 || X.T0; const L = { spec, t0: T0, now: T0, boot: T0 - (2 * 864e5 + 1 * 36e5 + 49 * 6e4), H: {}, st: { cmds: {} }, R: {}, sessions: [], job: 1480,
    dns: { 'bastion.aurora-sport.fr': '10.20.0.10', 'web01.aurora-sport.fr': '10.20.10.21', 'intranet.aurora-sport.fr': '10.20.10.21', 'mon01.aurora-sport.fr': '10.20.10.30', 'db01.aurora-sport.fr': '10.20.10.40', 'dc01.aurora-sport.fr': '10.20.0.53', 'pa-fw01.aurora-sport.fr': '10.20.10.1', 'deb.debian.org': '151.101.2.132', 'security.debian.org': '151.101.130.132', 'archive.ubuntu.com': '185.125.190.82' },
    dnsServers: ['10.20.0.53'], ext: { '10.20.10.40': { name: 'db01', ports: [5432, 22], icmp: true }, '10.20.0.53': { name: 'dc01', ports: [53, 88, 389], icmp: true }, '10.20.10.1': { name: 'pa-fw01', ports: [443], icmp: true }, '10.20.0.1': { name: 'pa-fw01', ports: [], icmp: true } } };
  if (spec.boot) L.boot = spec.boot(L);
  for (const n of Object.keys(HOSTS)) L.H[n] = makeHost(L, n);
  if (spec.prep) spec.prep(L, X.helpers);
  for (const n of Object.keys(HOSTS)) bootHost(L, L.H[n]);
  for (const n of Object.keys(HOSTS)) bgLogs(L, L.H[n]);
  // horodatage réaliste des journaux : un fichier de /var/log resté à la date par défaut prend la date du jour (ou de la veille s'il est tourné)
  for (const n of Object.keys(HOSTS)) { const H = L.H[n], old = L.boot - 120 * 864e5; for (const k of Object.keys(H.fs)) { const f = H.fs[k]; if (f.t === 'f' && f.mt === old && k.startsWith('/var/log/')) f.mt = /\.\d+(\.gz)?$/.test(k) ? L.now - 864e5 + 2 * 36e5 : L.now - 7 * 6e4; } }
  if (spec.after) spec.after(L, X.helpers);
  for (const n of Object.keys(HOSTS)) { const H = L.H[n]; H.journal.sort((a, b) => a.t - b.t); for (const m of H.mounts) if (m.target != null) { m.base = 0; m.base = Math.max(0, Math.round(m.size * m.target - mountUsed(H, m))); delete m.target; } }
  for (const r of Object.keys(spec.routers || {})) L.R[r] = { out: [] };
  return L;
}
X.createLab = createLab;
function snapshot(L) { const HS = {}; for (const n in L.H) { const H = L.H[n]; const fs = {}; for (const k in H.fs) if (!H.fs[k].pb) fs[k] = H.fs[k]; HS[n] = Object.assign({}, H, { fs }); } return JSON.stringify({ v: 1, now: L.now, t0: L.t0, boot: L.boot, H: HS, st: L.st, job: L.job, dns: L.dns, dnsServers: L.dnsServers, ext: L.ext, sess: (L.sessions || []).map(S => ({ name: S.name, cur: S.cur, stack: S.stack, console: S.console, hist: S.hist.slice(-100) })) }); }
function restore(spec, json) { const o = typeof json === 'string' ? JSON.parse(json) : json; const L = { spec, t0: o.t0, now: o.now, boot: o.boot, H: o.H, st: o.st, job: o.job, dns: o.dns, dnsServers: o.dnsServers, ext: o.ext, R: {}, sessions: [], saved: {} }; for (const s of o.sess || []) L.saved[s.name] = s; for (const n in L.H) { const H = L.H[n]; for (const p of Object.keys(H.pkgs)) if (PK[p]) installBins(H, p, L.boot - 120 * 864e5); } for (const r of Object.keys((spec && spec.routers) || {})) L.R[r] = { out: [] }; return L; }
X.snapshot = snapshot; X.restore = restore;
// helpers pour les scénarios des missions
X.helpers = {
  write(H, p, c, m = 0o644, u = 0, g = 0, o = {}) { H.fs[p] = Object.assign({ t: 'f', m, u, g, c, mt: o.mt || X.T0 - 3600e3 }, o); },
  dir(H, p, m = 0o755, u = 0, g = 0) { H.fs[p] = { t: 'd', m, u, g, mt: X.T0 - 864e5 }; },
  rm(H, p) { delete H.fs[p]; },
  edit(H, p, f) { H.fs[p].c = f(H.fs[p].c); },
  proc(H, o) { return mkProc(H, o); },
  log(L, H, ident, msg, prio, o) { jlog(L, H, ident, msg, prio, o); },
  run(L, host, user, line) { return runAs(L, host, user, line); },
  start: (L, H, u) => startUnit(L, H, u, {}), stop: (L, H, u) => stopUnit(L, H, u),
  GB, MB,
};
// exécution non interactive d'une ligne de commande (tests, objectifs, scénarios)
function runAs(L, host, user, line, cwd) {
  const H = L.H[host]; let out = ''; const u = pw(H, user) || { home: '/' };
  const ctx = { L, H, S: null, user, cwd: cwd || u.home, vars: {}, args: ['bash'], funcs: {}, last: 0, umask: 0o022 };
  const io = { out: t => { out += t; }, err: t => { out += t; }, inp: null };
  const pr = parse(line); if (pr.err || pr.incomplete) return { out: 'bash: syntax error', code: 2 };
  let code; try { code = runNode(pr.ast, ctx, io); } catch (e) { if (e instanceof ExitSig) code = e.code; else throw e; }
  return { out, code };
}
X.runAs = runAs;
// ===================================================================== API des objectifs (lecture de l'état simulé)
const api = {
  host: (L, n) => L.H[n],
  node: (L, n, p) => node(L.H[n], p),
  file: (L, n, p) => { const x = node(L.H[n], p); return x && x.t === 'f' ? (x.c || '') : null; },
  exists: (L, n, p) => !!node(L.H[n], p, false),
  user: (L, n, u) => pw(L.H[n], u),
  groups: (L, n, u) => gids(L.H[n], u).map(g => gname(L.H[n], g)),
  group: (L, n, g) => gr(L.H[n], g),
  mode: (L, n, p) => { const x = node(L.H[n], p); return x ? x.m & 0o7777 : null; },
  owner: (L, n, p) => { const x = node(L.H[n], p); return x ? [uname(L.H[n], x.u), gname(L.H[n], x.g)] : null; },
  can: (L, n, u, p, w) => traverse(L.H[n], u, p) && can(L.H[n], u, real(L.H[n], p) || p, w),
  active: (L, n, u) => ((L.H[n].svc[unitName(u)] || {}).active || 'inactive'),
  enabled: (L, n, u) => isEnabled(L.H[n], unitName(u)),
  unitChanged: (L, n, u) => unitChanged(L.H[n], unitName(u)),
  dfPct: (L, n, mp) => dfRow(L.H[n], mountOf(L.H[n], mp || '/')).pct,
  held: (L, n) => (L.H[n].held || []).filter(h => L.H[n].procs.some(p => p.pid === h.pid)),
  procs: (L, n) => L.H[n].procs,
  ports: (L, n) => L.H[n].procs.flatMap(p => (p.ports || []).map(x => Object.assign({ comm: p.comm, pid: p.pid }, x))),
  http: (L, from, url) => { const r = httpReq(L, L.H[from], url); return r.err ? 0 : r.code; },
  sshdFile: (L, n) => sshdEff(L.H[n]), sshdRun: (L, n) => L.H[n].sshdRun || null,
  fw: (L, n, pkt) => fwVerdict(L, L.H[n], Object.assign({ state: 'new' }, pkt)),
  cron: (L, n) => cronJobs(L.H[n]), cronMatch, calNext,
  nginxOk: (L, n) => !nginxTest(L.H[n]).err,
  st: L => L.st,
  lines: (L, n) => (L.st.lines || []).filter(x => !n || x.h === n),
  ran: (L, n, re) => (L.st.lines || []).some(x => (!n || x.h === n) && re.test(x.l)),
  clone: L => restore(L.spec, snapshot(L)),
  run: (L, n, u, line) => runAs(L, n, u, line),
  resolve: (L, n, name) => resolve(L, L.H[n], name),
  lrParse: (L, n, f) => { const e = []; const b = lrParse(L.H[n], f, 'root', e); return { blocks: b, errs: e }; },
  journal: (L, n) => L.H[n].journal,
  sessions: L => L.sessions || [],
};
X.api = api;

// ===================================================================== sessions interactives (un onglet = une session)
function session(L, name) {
  const spec = (L.spec && L.spec.routers && L.spec.routers[name]) || {}; const home = spec.host || name;
  const S = { L, name, home, via: spec.via || null, cur: { host: home, user: spec.user || 'quentin', cwd: spec.cwd || (pw(L.H[home], spec.user || 'quentin') || {}).home || '/', umask: 0o022 }, stack: [], hist: [], vars: {}, funcs: {}, last: 0, more: null, pend: null, mode: 'exec', noHelpKey: true, console: false, broken: false };
  const sv = L.saved && L.saved[name]; if (sv) { S.cur = sv.cur; S.stack = sv.stack || []; S.console = !!sv.console; S.hist = sv.hist || []; }
  L.sessions = (L.sessions || []).filter(x => x.name !== name); L.sessions.push(S); L.R[name] = L.R[name] || { out: [] };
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
    if (ctx.pushShell) { const ps = ctx.pushShell; ctx.pushShell = null; S.stack.push(Object.assign({}, S.cur)); S.cur = { host: ps.host || S.cur.host, user: ps.user, cwd: ps.cwd, umask: 0o022, kind: ps.kind }; }
    if (ctx.exitReq != null) { const k = S.cur.kind; if (S.stack.length) { const leaving = S.cur.host; S.cur = S.stack.pop(); outs.push(k === 'ssh' ? `logout\nConnection to ${leaving} closed.\n` : 'logout\n'); } else outs.push(`logout\n(simulation) Ce terminal reste ouvert : c'est ta session sur ${S.cur.host}.\n`); }
  };
  L.now += 2000;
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
  else if (/^(systemctl\s+(status|start|stop|restart|reload|enable|disable|is-active|is-enabled|cat|show|mask|unmask)(\s+--now)?|journalctl(\s+\S+)*\s+-u|sudo systemctl\s+\S+(\s+--now)?|sudo journalctl(\s+\S+)*\s+-u)\s+$/.test(before)) { cands = unitFiles(H).filter(u => u.startsWith(last)); }
  else { const exp = last.replace(/^~(?=\/|$)/, (pw(H, S.cur.user) || {}).home || '~'); const dirPart = exp.includes('/') ? exp.slice(0, exp.lastIndexOf('/') + 1) : ''; const base = exp.slice(dirPart.length); const d = norm(dirPart || '.', S.cur.cwd); const r = real(H, d); if (!r || !H.fs[r] || H.fs[r].t !== 'd') return null; cands = kids(H, r).filter(k => k.startsWith(base) && (base.startsWith('.') || !k.startsWith('.'))).map(k => { const n = node(H, (r === '/' ? '' : r) + '/' + k); return last.slice(0, last.length - base.length) + k + (n && n.t === 'd' ? '/' : ''); }); }
  if (!cands.length) return null;
  if (cands.length === 1) return before + cands[0] + (cands[0].endsWith('/') ? '' : ' ');
  let pfx = cands[0]; for (const c of cands) while (!c.startsWith(pfx)) pfx = pfx.slice(0, -1);
  if (pfx.length > last.length) return before + pfx;
  return null;
}
function help(S, line) { return HELP; }
function classify(t) {
  if (/^\(simulation/.test(t)) return 'sys';
  if (/^── /.test(t)) return 'lx-banner';
  if (/^░░/.test(t)) return 'lx-cat';
  if (/^●/.test(t)) return 'lx-ok'; if (/^×/.test(t)) return 'lx-ko'; if (/^○/.test(t)) return 'lx-dim';
  if (/^\s+Active: active/.test(t)) return 'lx-ok'; if (/^\s+Active: (failed|activating)/.test(t)) return 'lx-ko'; if (/^\s+Active: inactive/.test(t)) return 'lx-dim';
  if (/^[A-Z][a-z]{2} \d\d \d\d:\d\d:\d\d \S+ \S+: /.test(t)) { if (/(error|Error|ERROR|fail|Fail|FAIL|emerg|fatal|refused|denied|Denied|Exception|exited, code=exited, status=[1-9]|Invalid|invalid|NOT in sudoers|No route|timed out)/.test(t)) return 'lx-ko'; if (/(Warning|warn)/.test(t)) return 'lx-warn'; if (/(Started|Accepted|Reached target|Listening at|Deactivated successfully)/.test(t)) return 'lx-ok'; return 'lx-log'; }
  if (/^(Warning|WARNING|warning|W: |Hint: )/.test(t)) return 'lx-warn';
  if (/^(bash: |-bash: |Error: |E: |error: |Failed to |Job for |sudo: |sudo-rs: |ssh: |curl: \(|nginx: \[(emerg|alert)\]|chmod: |chown: |chgrp: |rm: |cp: |mv: |mkdir: |rmdir: |cat: |ls: |find: |grep: |sed: |awk: |tar: |useradd: |usermod: |userdel: |groupadd: |groupdel: |gpasswd: |passwd: [^p]|crontab: |touch: |head: |tail: |stat: |setfacl: |getfacl: [^R]|journalctl: |fatal: |Host key verification|@@@|Permissions 0|It is required|This private key|Load key|ERROR: |dig: |ping: |nc: |\/etc\/\S+: line \d|\/etc\/ssh\/\S+ line \d|Unit \S+ could not be found|Could not|Unknown command verb|logrotate: |systemd-analyze: |No manual entry|Command '|Sorry, |Permission denied|User \S+ is not allowed|errors in crontab|"-":\d+|new crontab file is missing|\S+ is not in the sudoers|\S+: Permission denied \(|\S+@\S+: Permission denied|Connection refused|.*: command not found$|.*: No such file or directory$|.*: Permission denied$|tar \(child\)|gzip: |.*Address already in use|\/\S+:\d+:\d+-\d+: Error)/.test(t)) return 'err';
  if (/^(Rule added|Rule deleted|Firewall is active|nginx: the configuration file .* syntax is ok|nginx: configuration file .* test is successful|Setting up |Created symlink|passwd: password updated|Number of key\(s\) added|Your identification has been saved|Your public key has been saved|Adding user|info: Adding|Warning: Permanently added|Connection to \S+ \(\S+\) \d+ port .* succeeded|64 bytes from|HTTP\/1\.1 2\d\d|.*\d+ received, 0% packet loss|Vacuuming done|Removed '|Default incoming policy changed|Status: active|All packages are up to date)/.test(t)) return 'lx-ok';
  if (/^HTTP\/1\.1 [45]\d\d|^HTTP\/1\.1 3\d\d/.test(t)) return /^HTTP\/1\.1 3/.test(t) ? 'lx-warn' : 'err';
  if (/^(Status: inactive|Removing |REMOVING:)/.test(t)) return 'lx-warn';
  if (/^(Installing:|Summary:|Upgrading:|Get:\d|Hit:\d|Fetched )/.test(t)) return 'lx-dim';
  return 'lx-n';
}
// ===================================================================== état pour la coquille
function hostHealth(L, n) {
  const H = L.H[n]; if (!H) return { ok: true }; const failed = Object.keys(H.svc).filter(u => H.svc[u].active === 'failed'); const root = dfRow(H, H.mounts[0]);
  const web = n !== 'web01' || (H.svc['nginx.service'] || {}).active === 'active';
  return { ok: !failed.length && root.pct < 90 && web, failed, pct: root.pct };
}
function tabInfo(L, name) { const S = (L.sessions || []).find(x => x.name === name); const n = S ? S.home : name; const H = L.H[n]; if (!H) return { ok: true, label: '' }; const h = hostHealth(L, n); return { ok: h.ok, label: `${H.os === 'ubuntu' ? 'Ubuntu 26.04' : 'Debian 13'} · ${H.ip}${S && S.console ? ' · console' : ''}` }; }
const legend = '<span class="full">serveur sain</span><span class="lx-lg-down">service en échec, disque &gt; 90 % ou site arrêté</span><span class="idle">hors de la mission</span>';
function drawTopo(svg, lab, L, sel, RT, esc) {
  const tabs = Object.keys(lab.routers || {});
  const P = { bastion: [120, 168], fw: [372, 150], web01: [610, 82], mon01: [610, 226] };
  const node0 = (n, [x, y]) => { const H = L.H[n]; const h = hostHealth(L, n); const on = tabs.includes(n); const st = !on ? 'idle' : h.ok ? 'up' : 'down';
    const sub = n === 'web01' ? `nginx ${(H.svc['nginx.service'] || {}).active === 'active' ? '●' : '×'} · api ${(H.svc['aurora-api.service'] || {}).active === 'active' ? '●' : '×'} · / ${h.pct} %` : n === 'mon01' ? `Centreon · / ${h.pct} %` : `rebond SSH · / ${h.pct} %`;
    return `<g class="lx-tn ${st} ${sel === n ? 'sel' : ''}" ${on ? `data-r="${n}" tabindex="0" role="button" aria-label="Terminal de ${n}"` : ''}><rect x="${x - 78}" y="${y - 40}" width="156" height="80" rx="14" class="lx-tbox"/><rect x="${x - 62}" y="${y - 26}" width="22" height="30" rx="4" class="lx-tsrv"/><line x1="${x - 57}" y1="${y - 17}" x2="${x - 45}" y2="${y - 17}" class="lx-tsl"/><line x1="${x - 57}" y1="${y - 10}" x2="${x - 45}" y2="${y - 10}" class="lx-tsl"/><circle cx="${x - 51}" cy="${y - 1}" r="2.6" class="lx-tled"/><text x="${x - 30}" y="${y - 10}" class="lx-tnm">${esc(n)}</text><text x="${x - 30}" y="${y + 7}" class="lx-tip">${H.ip}</text><text x="${x - 66}" y="${y + 28}" class="lx-tsub">${esc(sub)}</text></g>`; };
  let s = `<rect x="22" y="38" width="196" height="232" rx="22" class="lx-vlan a"/><text x="38" y="62" class="lx-vl">VLAN admin · 10.20.0.0/24</text><rect x="510" y="14" width="232" height="276" rx="22" class="lx-vlan b"/><text x="526" y="34" class="lx-vl">VLAN serveurs · 10.20.10.0/24</text>`;
  s += `<path d="M198 168 C 260 168, 270 150, 306 150" class="lx-tl"/><path d="M438 150 C 484 150, 490 82, 532 82" class="lx-tl"/><path d="M438 150 C 484 150, 490 226, 532 226" class="lx-tl"/>`;
  s += `<g class="lx-fw"><rect x="306" y="122" width="132" height="56" rx="12"/><text x="372" y="146" class="lx-tnm" style="text-anchor:middle">pa-fw01</text><text x="372" y="164" class="lx-tsub" style="text-anchor:middle">routage inter-VLAN</text></g>`;
  for (const n of ['bastion', 'web01', 'mon01']) s += node0(n, P[n]);
  svg.innerHTML = s;
}
X.engine = { session, exec, prompt, complete, help, classify, tabInfo, legend, drawTopo, hostHealth };
if (typeof module !== 'undefined') module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);

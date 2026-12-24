(function (G) {
'use strict';
/* Uptime · Comptes, groupes et droits — Windows PowerShell 5.1 en français : lexer, paramètres, pipeline et mise en forme
   (moteur repris du cours « Windows Server » et allégé), puis les commandes de l'annuaire, des partages et des dossiers. */
const W = G.ADR;
const { low, same } = W;
const need = (c, m) => { if (!c) throw Error(m); };

// ---------------------------------------------------------------- objets et mise en forme
function O(type, props, view, extra) {
  Object.defineProperty(props, '$t', { value: type });
  if (view) Object.defineProperty(props, '$v', { value: view });
  if (extra) for (const k of Object.keys(extra)) Object.defineProperty(props, k, { value: extra[k] });
  return props;
}
const T = (...c) => ({ t: 'table', c });
const LST = (...c) => ({ t: 'list', c });
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const tname = (x) => (isObj(x) ? x.$t || 'PSCustomObject' : typeof x);
function cell(v) {
  if (v === true) return 'True';
  if (v === false) return 'False';
  if (v == null) return '';
  if (Array.isArray(v)) return '{' + v.map(cell).join(', ') + '}';
  if (isObj(v)) return v.$str ? v.$str : v.Name || v.DisplayName || tname(v);
  return String(v);
}
const keysOf = (o) => Object.keys(o);
function table(rows, cols, widthMax = 119) {
  const data = rows.map((r) => cols.map((c) => cell(r[c])));
  const num = cols.map((c, i) => data.length && data.every((d) => /^-?\d+(\.\d+)?$/.test(d[i]) || d[i] === ''));
  let w = cols.map((c, i) => Math.max(c.length, ...data.map((d) => d[i].length)));
  const total = () => w.reduce((a, b) => a + b, 0) + w.length - 1;
  while (total() > widthMax) {
    let k = -1;
    w.forEach((x, i) => { if (!num[i] && x > cols[i].length + 3 && (k < 0 || x > w[k])) k = i; });
    if (k < 0) break;
    w[k]--;
  }
  const fit = (s, i) => (s.length > w[i] ? s.slice(0, Math.max(1, w[i] - 3)) + '...' : s);
  const pad = (s, i, last) => { s = fit(s, i); return num[i] ? s.padStart(w[i]) : last ? s : s.padEnd(w[i]); };
  const line = (arr) => arr.map((s, i) => pad(s, i, i === arr.length - 1)).join(' ').replace(/\s+$/, '');
  return ['', line(cols), line(cols.map((c) => '-'.repeat(c.length))), ...data.map(line), ''];
}
function list(rows, cols) {
  const out = [''];
  for (const r of rows) {
    const cs = cols || keysOf(r);
    const w = Math.max(...cs.map((c) => c.length));
    for (const c of cs) {
      const v = r[c];
      if (Array.isArray(v) && v.length > 1 && v.every((x) => typeof x === 'string' && x.length > 30)) {
        out.push(c.padEnd(w) + ' : ' + v[0]); for (const x of v.slice(1)) out.push(' '.repeat(w + 3) + x);
      } else out.push((c.padEnd(w) + ' : ' + cell(v)).replace(/\s+$/, ''));
    }
    out.push('');
  }
  out.push('');
  return out;
}
// Get-Acl affiche une ligne par droit dans la colonne Access
function aclView(rows) {
  const w0 = Math.max(4, ...rows.map((r) => r.Path.length)), w1 = Math.max(5, ...rows.map((r) => r.Owner.length)), out = ['', 'Path'.padEnd(w0) + ' ' + 'Owner'.padEnd(w1) + ' Access', '----'.padEnd(w0) + ' ' + '-----'.padEnd(w1) + ' ------'];
  for (const r of rows) r.Access.forEach((x, i) => out.push((i ? '' : r.Path).padEnd(w0) + ' ' + (i ? '' : r.Owner).padEnd(w1) + ' ' + x.IdentityReference + ' ' + x.AccessControlType + '  ' + x.FileSystemRights));
  out.push(''); return out;
}
function fmtGroup(rows) {
  const v = rows[0].$v;
  if (v && v.head) {
    const out = []; let cur = null, chunk = [];
    const flush = () => { if (chunk.length) { out.push('', '    ' + v.headLabel + ': ' + cur, ...table(chunk, v.c)); chunk = []; } };
    for (const r of rows) { const k = v.head(r); if (k !== cur) { flush(); cur = k; } chunk.push(r); }
    flush(); return out;
  }
  if (v && v.t === 'acl') return aclView(rows);
  const cols = v ? v.c : keysOf(rows[0]);
  if ((v && v.t === 'list') || (!v && cols.length > 4)) return list(rows, cols);
  return table(rows, cols);
}
function render(items) {
  const out = []; let i = 0;
  while (i < items.length) {
    const it = items[i];
    if (it == null) { i++; continue; }
    if (it && it.$fmt) { out.push(...it.$fmt); i++; continue; }
    if (!isObj(it)) { out.push(cell(it)); i++; continue; }
    let j = i; const t = tname(it);
    while (j < items.length && isObj(items[j]) && !items[j].$fmt && tname(items[j]) === t) j++;
    out.push(...fmtGroup(items.slice(i, j)));
    i = j;
  }
  while (out.length && out[out.length - 1] === '' && out[out.length - 2] === '') out.pop();
  return out.join('\n');
}
const FMT = (lines) => ({ $fmt: lines });
W.render = render;
const arr = (v) => (v == null ? [] : Array.isArray(v) ? v.flat() : [v]);

// ---------------------------------------------------------------- erreurs
class PSError extends Error { constructor(msg, cat, id, tip) { super(msg); this.cat = cat; this.id = id; this.tip = tip; } }
class Ask { constructor(lines, prompt, then, secret) { this.lines = lines; this.prompt = prompt; this.then = then; this.secret = secret; } }
const fail = (msg, cat, id, tip) => { throw new PSError(msg, cat, id, tip); };
const notFound = (cmd, what, msg, id, tip) => fail(msg, 'ObjectNotFound: (' + what + ':String) [' + cmd + '], ' + (id ? id.split(',')[0] : 'ArgumentException'), id || 'ObjectNotFound,' + cmd, tip);
const errorLines = new Set(), TIP = '  Aide d’Uptime : ';
function errText(cmd, e, line, pos) {
  const msg = (cmd ? cmd + ' : ' : '') + e.message;
  const seg = line.slice(pos).split('|')[0].replace(/\s+$/, '');
  const lines = [msg, 'Au caractère Ligne:1 : ' + (pos + 1), '+ ' + line, '+ ' + ' '.repeat(pos) + '~'.repeat(Math.max(1, Math.min(seg.length, line.length - pos))),
    '    + CategoryInfo          : ' + (e.cat || 'NotSpecified: (:) [' + (cmd || '') + '], Exception'),
    '    + FullyQualifiedErrorId : ' + (e.id || (cmd ? 'Exception,' + cmd : 'Exception'))];
  for (const l of lines) if (l) errorLines.add(l);
  if (e.tip) lines.push(TIP + e.tip);
  lines.push('');
  if (errorLines.size > 600) errorLines.clear();
  return lines.join('\n');
}

// ---------------------------------------------------------------- lexer
function group(src, i, open, close) {
  let depth = 0, j = i, q = null;
  for (; j < src.length; j++) {
    const c = src[j];
    if (q) { if (c === q) { if (src[j + 1] === q) { j++; continue; } q = null; } else if (c === '`' && q === '"') j++; continue; }
    if (c === '"' || c === '\'') { q = c; continue; }
    if (c === open) depth++;
    else if (c === close) { depth--; if (!depth) return [src.slice(i + 1, j), j + 1]; }
  }
  fail('« ' + close + ' » fermante manquante dans le bloc d’instructions ou la définition de type.', 'ParserError: (:) [], ParentContainsErrorRecordException', 'MissingEndCurlyBrace');
}
function members(src, j, tok) {
  tok.mem = [];
  while (j < src.length) {
    if (src[j] === '.' && /[A-Za-z_]/.test(src[j + 1] || '')) { const m = /^\.([A-Za-z_][\w]*)(\(\))?/.exec(src.slice(j)); tok.mem.push(m[1]); j += m[0].length; }
    else if (src[j] === '[' ) { const m = /^\[(-?\d+)\]/.exec(src.slice(j)); if (!m) break; tok.mem.push(Number(m[1])); j += m[0].length; }
    else break;
  }
  return j;
}
function lex(src) {
  const t = []; let i = 0; const n = src.length;
  while (i < n) {
    const c = src[i];
    if (c === ' ' || c === '\t') { i++; continue; }
    if (c === '#') break;
    if (c === '|' || c === ';') { t.push({ k: 'op', v: c, at: i }); i++; continue; }
    if (c === ',') { t.push({ k: 'comma', at: i }); i++; continue; }
    if (src.startsWith('2>&1', i)) { t.push({ k: 'op', v: '2>&1', at: i }); i += 4; continue; }
    if (src.startsWith('2>', i) && (i === 0 || src[i - 1] === ' ')) { t.push({ k: 'op', v: '2>', at: i }); i += 2; continue; }
    if (c === '>') { const two = src[i + 1] === '>'; t.push({ k: 'op', v: two ? '>>' : '>', at: i }); i += two ? 2 : 1; continue; }
    if (c === '=' && src[i + 1] !== '=') { t.push({ k: 'w', v: '=', at: i, eq: true }); i++; continue; }
    if (c === '{') { const [txt, j] = group(src, i, '{', '}'); t.push({ k: 'sb', v: txt, at: i }); i = j; continue; }
    if (c === '(' || (c === '$' && src[i + 1] === '(')) { const s = c === '$' ? i + 1 : i; const [txt, j] = group(src, s, '(', ')'); const tok = { k: 'paren', v: txt, at: i }; i = members(src, j, tok); t.push(tok); continue; }
    if (c === '@' && (src[i + 1] === '(' || src[i + 1] === '{')) { const o = src[i + 1]; const [txt, j] = group(src, i + 1, o, o === '(' ? ')' : '}'); t.push({ k: o === '(' ? 'arr' : 'hash', v: txt, at: i }); i = j; continue; }
    if (c === '\'') {
      let j = i + 1, s = '';
      for (;;) { if (j >= n) fail('Le terminateur \' est manquant dans la chaîne.', 'ParserError: (:) [], ParentContainsErrorRecordException', 'TerminatorExpectedAtEndOfString', 'Une apostrophe ouverte n’est jamais refermée. Pour un texte qui contient une apostrophe, encadre-le de guillemets doubles.'); if (src[j] === '\'') { if (src[j + 1] === '\'') { s += '\''; j += 2; continue; } break; } s += src[j++]; }
      t.push({ k: 'w', v: s, q: 1, at: i }); i = j + 1; continue;
    }
    if (c === '"') {
      let j = i + 1, s = '';
      for (;;) { if (j >= n) fail('Le terminateur " est manquant dans la chaîne.', 'ParserError: (:) [], ParentContainsErrorRecordException', 'TerminatorExpectedAtEndOfString', 'Un guillemet ouvert n’est jamais refermé : compte-les.'); if (src[j] === '`') { s += src[j + 1] === 'n' ? '\n' : src[j + 1] === 't' ? '\t' : src[j + 1] || ''; j += 2; continue; } if (src[j] === '"') { if (src[j + 1] === '"') { s += '"'; j += 2; continue; } break; } s += src[j++]; }
      t.push({ k: 'w', v: s, q: 2, at: i }); i = j + 1; continue;
    }
    if (c === '$' && /[A-Za-z_?]/.test(src[i + 1] || '')) {
      const m = /^\$((?:env:)?[A-Za-z_][\w]*|_|\?)/.exec(src.slice(i));
      const tok = { k: 'var', v: m[1], at: i }; i = members(src, i + m[0].length, tok); t.push(tok); continue;
    }
    let j = i, s = '';
    while (j < n && !/[\s|;,{}()>]/.test(src[j])) {
      if (src[j] === '"' || src[j] === '\'') { const q = src[j]; const k = src.indexOf(q, j + 1); if (k < 0) break; s += src.slice(j + 1, k); j = k + 1; continue; }
      s += src[j++];
    }
    if (j === i) { s = src[j]; j++; }
    t.push({ k: 'w', v: s, at: i }); i = j;
  }
  return t;
}

// ---------------------------------------------------------------- valeurs et expressions
const MULT = { kb: 1024, mb: 1048576, gb: 1073741824, tb: 1099511627776, pb: 1125899906842624 };
function lit(s) {
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  const m = /^(\d+(?:\.\d+)?)(kb|mb|gb|tb|pb)$/i.exec(s);
  if (m) return Math.round(Number(m[1]) * MULT[low(m[2])]);
  if (/^\$(true|false|null)$/i.test(s)) return { $true: true, $false: false, $null: null }[low(s)];
  return s;
}
function getVar(S, name, ctx) {
  const n = low(name);
  if (n === '_') return ctx && 'it' in ctx ? ctx.it : null;
  if (n === 'true') return true;
  if (n === 'false') return false;
  if (n === 'null') return null;
  if (n === '?') return S.code === 0;
  if (n === 'pwd') return O('PathInfo', { Path: S.cwd });
  if (n.startsWith('env:')) { const k = Object.keys(S.env).find((x) => same(x, name.slice(4))); return k ? S.env[k] : null; }
  if (n === 'home') return S.home;
  return n in S.vars ? S.vars[n] : null;
}
function prop(o, k) {
  if (o == null) return null;
  if (typeof k === 'number') { const a = Array.isArray(o) ? o : [o]; return a[k < 0 ? a.length + k : k]; }
  if (Array.isArray(o)) { if (same(k, 'Count') || same(k, 'Length')) return o.length; return o.map((x) => prop(x, k)).flat(); }
  if (typeof o === 'string') { if (same(k, 'Length')) return o.length; return null; }
  if (!isObj(o)) return null;
  const key = Object.keys(o).find((x) => same(x, k));
  if (key) return o[key];
  if (o.$hidden) { const h = Object.keys(o.$hidden).find((x) => same(x, k)); if (h) return o.$hidden[h]; }
  if (same(k, 'Count')) return 1;
  return null;
}
const mem = (v, m) => (m || []).reduce((a, k) => prop(a, k), v);
function expand(S, s, ctx) {
  return s.replace(/\$\(([^)]*)\)/g, (x, e) => cell(evalExpr(S, e, ctx))).replace(/\$((?:env:)?[A-Za-z_]\w*|_)((?:\.[A-Za-z_]\w*)*)/g, (x, v, m) => cell(mem(getVar(S, v, ctx), m ? m.slice(1).split('.') : [])));
}
function val(S, tok, ctx) {
  switch (tok.k) {
    case 'w': return tok.q === 2 ? expand(S, tok.v, ctx) : tok.q === 1 ? tok.v : lit(tok.v);
    case 'var': return mem(getVar(S, tok.v, ctx), tok.mem);
    case 'paren': { const r = runText(S, tok.v, ctx); return mem(r.length === 1 ? r[0] : r, tok.mem); }
    case 'arr': return runText(S, tok.v, ctx);
    case 'hash': return hash(S, tok.v, ctx);
    case 'sb': return { $sb: tok.v };
    default: return null;
  }
}
function hash(S, text, ctx) {
  const o = {}; let depth = 0, cur = '', q = null; const parts = [];
  for (const ch of text) {
    if (q) { cur += ch; if (ch === q) q = null; continue; }
    if (ch === '"' || ch === '\'') { q = ch; cur += ch; continue; }
    if (ch === '{' || ch === '(') depth++;
    if (ch === '}' || ch === ')') depth--;
    if (ch === ';' && !depth) { parts.push(cur); cur = ''; continue; }
    cur += ch;
  }
  parts.push(cur);
  for (const p of parts) {
    const i = p.indexOf('='); if (i < 0) continue;
    const k = p.slice(0, i).trim().replace(/^['"]|['"]$/g, ''), toks = lex(p.slice(i + 1).trim());
    o[k] = toks.length === 1 ? val(S, toks[0], ctx) : toks.filter((x) => x.k !== 'comma').map((x) => val(S, x, ctx));
  }
  return o;
}
// Expressions des blocs de script (Where-Object, ForEach-Object, propriétés calculées)
function evalExpr(S, text, ctx) {
  const toks = lex(text); let i = 0;
  const peek = () => toks[i];
  const isOp = (t, ...ops) => t && t.k === 'w' && !t.q && ops.some((o) => same(t.v, o));
  function primary() {
    const t = toks[i++];
    if (!t) return null;
    if (isOp(t, '-not') || isOp(t, '!')) return !truthy(primary());
    if (t.k === 'w' && !t.q && t.v === '-' ) return -primary();
    return val(S, t, ctx);
  }
  function mul() { let a = primary(); while (isOp(peek(), '*', '/', '%')) { const o = toks[i++].v, b = primary(); a = o === '*' ? a * b : o === '/' ? a / b : a % b; } return a; }
  function add() { let a = mul(); while (isOp(peek(), '+', '-')) { const o = toks[i++].v, b = mul(); a = o === '+' ? (typeof a === 'string' ? a + cell(b) : a + b) : a - b; } return a; }
  function cmp() {
    let a = add();
    while (peek() && peek().k === 'w' && !peek().q && /^-(c|i)?(eq|ne|gt|ge|lt|le|like|notlike|match|notmatch|contains|notcontains|in|notin)$/i.test(peek().v)) {
      const o = low(toks[i++].v).replace(/^-(c|i)?/, ''), b = add(); a = compare(a, o, b);
    }
    return a;
  }
  function and() { let a = cmp(); while (isOp(peek(), '-and')) { i++; const b = cmp(); a = truthy(a) && truthy(b); } return a; }
  function or() { let a = and(); while (isOp(peek(), '-or')) { i++; const b = and(); a = truthy(a) || truthy(b); } return a; }
  const first = toks[0];
  if (first && first.k === 'w' && !first.q && /^[A-Za-z]+-[A-Za-z]+$/.test(first.v) && lookup(first.v)) { const r = runText(S, text, ctx); return r.length === 1 ? r[0] : r; }
  const r = or();
  return r;
}
function truthy(v) { return Array.isArray(v) ? v.length > 0 : !!v && v !== '0' && v !== 'False'; }
function compare(a, o, b) {
  if (Array.isArray(a) && !['contains', 'notcontains'].includes(o)) return a.filter((x) => compare(x, o, b));
  const sa = cell(a), sb = cell(b);
  const num = typeof a === 'number' || typeof b === 'number';
  const na = Number(a), nb = Number(b);
  switch (o) {
    case 'eq': return num && !isNaN(na) && !isNaN(nb) ? na === nb : same(sa, sb);
    case 'ne': return num && !isNaN(na) && !isNaN(nb) ? na !== nb : !same(sa, sb);
    case 'gt': return num ? na > nb : sa > sb;
    case 'ge': return num ? na >= nb : sa >= sb;
    case 'lt': return num ? na < nb : sa < sb;
    case 'le': return num ? na <= nb : sa <= sb;
    case 'like': return wild(sa, sb);
    case 'notlike': return !wild(sa, sb);
    case 'match': return new RegExp(sb, 'i').test(sa);
    case 'notmatch': return !new RegExp(sb, 'i').test(sa);
    case 'contains': return arr(a).some((x) => same(cell(x), sb));
    case 'notcontains': return !arr(a).some((x) => same(cell(x), sb));
    case 'in': return arr(b).some((x) => same(cell(x), sa));
    case 'notin': return !arr(b).some((x) => same(cell(x), sa));
  }
  return false;
}
const wild = (v, p) => new RegExp('^' + String(p).split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$', 'i').test(String(v));

// ---------------------------------------------------------------- registre des commandes
const CMDS = {}, ALIAS = {};
const COMMON_SW = ['Verbose', 'Debug', 'WhatIf', 'Confirm'];
const COMMON_V = ['ErrorAction', 'WarningAction', 'OutVariable', 'ErrorVariable', 'InformationAction'];
// spec : 'Nom Param? (switch) Param* (obligatoire)' ; opts.pos : paramètres positionnels
function def(name, spec, opts, fn) {
  const p = [], sw = [], req = [];
  for (const raw of spec.split(/\s+/).filter(Boolean)) {
    const n = raw.replace(/[?*]$/, '');
    if (raw.endsWith('?')) sw.push(n); else p.push(n);
    if (raw.endsWith('*')) req.push(n);
  }
  CMDS[low(name)] = Object.assign({ name, p, sw, req, pos: opts.pos || [], mod: opts.mod || 'Microsoft.PowerShell.Core', alias: opts.alias || {}, confirm: opts.confirm || null, fn, ex: opts.ex || '' }, opts);
}
const alias = (a, n) => { ALIAS[low(a)] = n; };
const lookup = (n) => CMDS[low(ALIAS[low(n)] || n)] || null;
W.commands = () => Object.values(CMDS).map((c) => c.name);
// Le module ActiveDirectory n'existe que là où les outils d'administration sont installés
const MODS = { ActiveDirectory: 'RSAT-AD-PowerShell' };
function moduleOk(S, mod) { const f = MODS[mod]; return !f || W.feat(S.L, here(S), f) || W.feat(S.L, here(S), 'RSAT-AD-Tools'); }
const here = (S) => S.remote || S.host;
function resolveParam(c, given) {
  const all = c.p.concat(c.sw, COMMON_SW, COMMON_V, Object.keys(c.alias));
  const exact = all.find((x) => same(x, given));
  if (exact) return c.alias[exact] || exact;
  const pre = [...new Set(all.filter((x) => low(x).startsWith(low(given))).map((x) => c.alias[x] || x))];
  if (pre.length === 1) return pre[0];
  if (pre.length > 1) fail('Impossible de traiter le paramètre, car le nom de paramètre « ' + given + ' » est ambigu. Les correspondances possibles sont les suivantes : ' + pre.map((x) => '-' + x).join(' ') + '.', 'InvalidArgument: (:) [' + c.name + '], ParameterBindingException', 'AmbiguousParameter,' + c.name);
  fail('Impossible de trouver un paramètre correspondant au nom « ' + given + ' ».', 'InvalidArgument: (:) [' + c.name + '], ParameterBindingException', 'NamedParameterNotFound,' + c.name, 'Tape « ' + c.name + ' - » puis la touche Tab pour voir les paramètres, ou Get-Help ' + c.name + ' -Examples.');
}
function gather(S, toks, i, ctx) {
  let v = val(S, toks[i], ctx); let j = i + 1;
  if (toks[j] && toks[j].k === 'comma') { v = [v]; while (toks[j] && toks[j].k === 'comma' && toks[j + 1]) { v.push(val(S, toks[j + 1], ctx)); j += 2; } }
  return [v, j];
}
function bind(S, c, toks, ctx) {
  const a = {}, pos = [];
  for (let i = 0; i < toks.length;) {
    const t = toks[i];
    if (t.k === 'w' && !t.q && /^-[A-Za-z][\w-]*:?/.test(t.v) && c.name !== 'Where-Object' || (t.k === 'w' && !t.q && c.name === 'Where-Object' && /^-(property|filterscript|value)$/i.test(t.v))) {
      const m = /^-([A-Za-z][\w-]*)(?::(.*))?$/.exec(t.v);
      const name = resolveParam(c, m[1]);
      const isSw = c.sw.includes(name) || COMMON_SW.includes(name);
      if (m[2] !== undefined && m[2] !== '') { a[name] = isSw ? truthy(lit(m[2])) : lit(m[2]); i++; continue; }
      if (m[2] === '' && toks[i + 1]) { const [v, j] = gather(S, toks, i + 1, ctx); a[name] = isSw ? truthy(v) : v; i = j; continue; }
      if (isSw) { a[name] = true; i++; continue; }
      if (!toks[i + 1]) fail('Argument manquant pour le paramètre « ' + name + ' ». Spécifiez un paramètre de type « System.String » et réessayez.', 'InvalidArgument: (:) [' + c.name + '], ParameterBindingException', 'MissingArgument,' + c.name);
      const [v, j] = gather(S, toks, i + 1, ctx); a[name] = v; i = j; continue;
    }
    const [v, j] = gather(S, toks, i, ctx); pos.push(v); i = j;
  }
  if (c.raw) { a.$args = pos; return a; }
  const free = c.pos.filter((p) => !(p in a));
  pos.forEach((v, k) => {
    if (k >= free.length) fail('Impossible de trouver un paramètre positionnel acceptant l’argument « ' + cell(v) + ' ».', 'InvalidArgument: (:) [' + c.name + '], ParameterBindingException', 'PositionalParameterNotFound,' + c.name, 'Une valeur qui contient une espace doit être entre guillemets.');
    a[free[k]] = v;
  });
  return a;
}

// ---------------------------------------------------------------- exécution
function splitOn(toks, v) { const out = [[]]; for (const t of toks) { if (t.k === 'op' && t.v === v) out.push([]); else out[out.length - 1].push(t); } return out; }
function runText(S, text, ctx) { const out = []; for (const st of splitOn(lex(text), ';')) if (st.length) out.push(...stmt(S, st, ctx, text)); return out; }
function stmt(S, toks, ctx, line) {
  const eq = toks.findIndex((t) => t.eq);
  if (eq === 1 && (toks[0].k === 'var' || toks[0].k === 'paren')) return assign(S, toks[0], toks.slice(2), ctx, line);
  const red = toks.findIndex((t) => t.k === 'op' && ['>', '>>', '2>'].includes(t.v));
  let dest = null;
  if (red >= 0) { dest = toks.slice(red); toks = toks.slice(0, red); }
  const segs = splitOn(toks.filter((t) => !(t.k === 'op' && t.v === '2>&1')), '|');
  let items = [];
  segs.forEach((seg, k) => {
    if (!seg.length) fail('Un élément de canal vide n’est pas autorisé.', 'ParserError: (:) [], ParentContainsErrorRecordException', 'EmptyPipeElement');
    const f = seg[0];
    const isCmd = f.k === 'w' && !f.q && !f.eq && (k > 0 || typeof lit(f.v) !== 'number');
    if (k === 0 && !isCmd) { const vals = []; for (let i = 0; i < seg.length;) { const [v, j] = gather(S, seg, i, ctx); vals.push(...arr(v)); i = j; } items = vals; return; }
    S.at = f.at || 0;
    items = command(S, seg, items, ctx);
  });
  if (dest) {
    if (dest[0].v === '2>') return items;
    const file = dest[1] ? cell(val(S, dest[1], ctx)) : '';
    need(file, 'Spécification de fichier manquante après l’opérateur de redirection.');
    S.errCmd = 'out-file';
    if (!/^\$null$/i.test(file)) writeFile(S, file, render(items) + '\n', dest[0].v === '>>');
    return [];
  }
  return items;
}
function assign(S, target, rhs, ctx, line) {
  let value;
  try { value = rhs.length ? stmt(S, rhs, ctx, line) : []; }
  catch (e) {
    if (e instanceof Ask) { const then = e.then; e.then = (ans) => { const r = then(ans); store(r); return []; }; }
    throw e;
  }
  function store(r) {
    const v = Array.isArray(r) ? (r.length === 1 ? r[0] : r) : r;
    if (target.k === 'var' && !target.mem.length) { S.vars[low(target.v)] = v; return; }
    const base = target.k === 'var' ? mem(getVar(S, target.v, ctx), target.mem.slice(0, -1)) : (() => { const x = runText(S, target.v, ctx); return mem(x.length === 1 ? x[0] : x, target.mem.slice(0, -1)); })();
    const k = target.mem[target.mem.length - 1];
    const objs = arr(base);
    if (!objs.length) fail('La propriété « ' + k + ' » est introuvable dans cet objet. Vérifiez qu’elle existe et peut être définie.', 'InvalidOperation: (:) [], RuntimeException', 'PropertyNotFound');
    for (const o of objs) {
      if (o && o.$set) o.$set(k, v);
      else if (isObj(o)) { const key = Object.keys(o).find((x) => same(x, k)); if (!key) fail('La propriété « ' + k + ' » est introuvable dans cet objet. Vérifiez qu’elle existe et peut être définie.', 'InvalidOperation: (:) [], RuntimeException', 'PropertyNotFound'); o[key] = v; }
    }
  }
  store(value);
  return [];
}
function command(S, seg, input, ctx) {
  const name = seg[0].v, c = lookup(name);
  if (!c) {
    const nat = NATIVE[low(name).replace(/\.exe$/, '')];
    if (nat) {
      const args = []; for (let i = 1; i < seg.length; i++) { if (seg[i].k === 'comma') { args[args.length - 1] += ','; continue; } const v = val(S, seg[i], ctx); if (args.length && /,$/.test(args[args.length - 1])) args[args.length - 1] += cell(v); else args.push(cell(v)); }
      const out = nat(S, args, input);
      return arr(out).length ? String(arr(out).join('\n')).split('\n') : [];
    }
    S.errCmd = name;
    fail('Le terme «' + name + '» n’est pas reconnu comme nom d’applet de commande, fonction, fichier de script ou programme exécutable. Vérifiez l’orthographe du nom, ou si un chemin d’accès existe, vérifiez que le chemin d’accès est correct et réessayez.', 'ObjectNotFound: (' + name + ':String) [], CommandNotFoundException', 'CommandNotFoundException', noCmd(S, name));
  }
  S.errCmd = c.name;
  if (!moduleOk(S, c.mod)) {
    fail('Le terme «' + name + '» n’est pas reconnu comme nom d’applet de commande, fonction, fichier de script ou programme exécutable. Vérifiez l’orthographe du nom, ou si un chemin d’accès existe, vérifiez que le chemin d’accès est correct et réessayez.', 'ObjectNotFound: (' + name + ':String) [], CommandNotFoundException', 'CommandNotFoundException', noCmd(S, name));
  }
  const a = bind(S, c, seg.slice(1), ctx);
  for (const r of c.req) if (!(r in a) && !(c.pipe && input.length)) {
    const missing = c.req.filter((x) => !(x in a));
    return askMissing(S, c, seg, missing[0]);
  }
  const doIt = () => c.fn(S, a, input, ctx) || [];
  if (c.confirm && !a.Force && a.Confirm !== false && !a.WhatIf) {
    const target = c.confirm(S, a, input);
    if (target) throw new Ask(['', 'Confirmer', 'Êtes-vous sûr de vouloir effectuer cette action ?', target], '[O] Oui  [T] Oui pour tout  [N] Non  [U] Non pour tout  [S] Suspendre  [?] Aide (la valeur par défaut est « O ») : ', (ans) => (/^(|o|t|y|a|oui)$/i.test(ans.trim()) ? doIt() : []));
  }
  if (a.WhatIf && c.confirm) { const target = c.confirm(S, a, input); return ['WhatIf : ' + (target || 'Opération en cours sur la cible.')]; }
  return doIt();
}
function askMissing(S, c, seg, p) {
  throw new Ask(['applet de commande ' + c.name + ' à la position 1 du pipeline de la commande', 'Fournissez des valeurs pour les paramètres suivants :'], p + ' : ', (ans) => {
    if (!ans.trim()) fail('Impossible de lier l’argument au paramètre « ' + p + ' », car il s’agit d’une chaîne vide.', 'InvalidData: (:) [' + c.name + '], ParameterBindingValidationException', 'ParameterArgumentValidationErrorEmptyStringNotAllowed,' + c.name);
    const extra = lex('-' + p + ' "' + ans.replace(/"/g, '`"') + '"');
    return command(S, seg.concat(extra), [], {});
  });
}
function exec(S, line) {
  const L = S.L;
  S.clear = false;
  if (S.pending) {
    const p = S.pending; S.pending = null;
    try { const r = p.then(line); S.code = 0; W.touch(L); return { out: render(r) }; }
    catch (e) { return handle(S, e, p.line || line); }
  }
  const src = line.trim();
  if (closed(S)) return signIn(S, src);
  if (!src) return { out: '' };
  L.clock += 2 + (src.length % 9);
  if (S.remote && /^(exit|exit-pssession)$/i.test(src)) { S.remote = null; S.cwd = S.start; return { out: '' }; }
  if (S.stack.length && /^exit$/i.test(src)) { Object.assign(S, S.stack.pop()); return { out: '' }; }
  try {
    const out = [];
    for (const st of splitOn(lex(line), ';')) if (st.length) out.push(...stmt(S, st, {}, line));
    S.code = 0;
    W.touch(L);
    return { out: render(out), clear: S.clear };
  } catch (e) { return handle(S, e, line); }
}
function handle(S, e, line) {
  if (e instanceof Ask) {
    S.pending = { then: e.then, line };
    return { out: e.lines.join('\n'), ask: e.prompt, secret: !!e.secret };
  }
  S.code = 1;
  W.touch(S.L);
  if (!(e instanceof PSError)) { if (!(e instanceof Error) || /TypeError|ReferenceError/.test(e.name)) console.error(e); e = new PSError(e.message || String(e)); }
  const cmd = /^(ParserError|MissingEndCurlyBrace|TerminatorExpected|EmptyPipe)/.test(e.id || '') ? '' : S.errCmd || '';
  return { out: errText(cmd, e, line, cmd ? Math.max(0, line.indexOf(cmd === S.errCmd ? (line.match(new RegExp(cmd.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')) || [''])[0] || cmd : cmd)) : S.at || 0), err: true };
}

// ================================================================ pipeline
def('Where-Object', 'FilterScript Property Value EQ? NE? GT? GE? LT? LE? Like? NotLike? Match? Contains?', { pos: ['FilterScript', 'Property', 'Value'], raw: true, pipe: true }, (S, a, input) => {
  const ops = ['EQ', 'NE', 'GT', 'GE', 'LT', 'LE', 'Like', 'NotLike', 'Match', 'Contains'];
  const args = a.$args;
  if (args[0] && args[0].$sb) return input.filter((it) => truthy(evalExpr(S, args[0].$sb, { it })));
  if (a.FilterScript && a.FilterScript.$sb) return input.filter((it) => truthy(evalExpr(S, a.FilterScript.$sb, { it })));
  const p = cell(a.Property ?? args[0]);
  let op = ops.find((o) => a[o]);
  let v = a.Value ?? args[1];
  if (!op && typeof args[1] === 'string' && /^-\w+$/.test(args[1])) { op = args[1].slice(1); v = args[2]; }
  if (!op) return input.filter((it) => truthy(prop(it, p)));
  return input.filter((it) => truthy(compare(prop(it, p), low(op), v)));
});
alias('where', 'Where-Object'); alias('?', 'Where-Object');
function calc(S, spec, it) {
  if (isObj(spec) && !spec.$sb) {
    const n = cell(spec.Name ?? spec.N ?? spec.Label ?? spec.L ?? spec.name ?? spec.n ?? 'Expression');
    const e = spec.Expression ?? spec.E ?? spec.expression ?? spec.e;
    return [n, e && e.$sb ? evalExpr(S, e.$sb, { it }) : prop(it, cell(e))];
  }
  return [cell(spec), prop(it, cell(spec))];
}
def('Select-Object', 'Property ExpandProperty First Last Skip Unique?', { pos: ['Property'], pipe: true }, (S, a, input) => {
  let rows = input.slice();
  if (a.Skip) rows = rows.slice(Number(a.Skip));
  if (a.First != null) rows = rows.slice(0, Number(a.First));
  if (a.Last != null) rows = rows.slice(-Number(a.Last));
  if (a.ExpandProperty) return rows.map((r) => prop(r, cell(a.ExpandProperty))).flat();
  if (!a.Property) return rows;
  const props = arr(a.Property);
  if (props.length === 1 && cell(props[0]) === '*') return rows.map((r) => O('Selected.' + tname(r), Object.assign({}, r, r.$hidden || {})));
  let out = rows.map((r) => { const o = {}; for (const p of props) { if (typeof p === 'string' && p.includes('*')) { for (const k of keysOf(r).filter((k) => wild(k, p))) o[k] = r[k]; continue; } const [k, v] = calc(S, p, r); const real = typeof p === 'string' ? (keysOf(r).concat(keysOf(r.$hidden || {})).find((x) => same(x, k)) || k) : k; o[real] = v; } return O('Selected.' + tname(r), o); });
  if (a.Unique) { const seen = new Set(); out = out.filter((o) => { const k = JSON.stringify(o); if (seen.has(k)) return false; seen.add(k); return true; }); }
  return out;
});
alias('select', 'Select-Object');
def('Sort-Object', 'Property Descending? Unique?', { pos: ['Property'], pipe: true }, (S, a, input) => {
  const props = arr(a.Property);
  const key = (r) => (props.length ? props.map((p) => (isObj(p) ? calc(S, p, r)[1] : prop(r, cell(p)))) : [r]);
  const cmp = (x, y) => { const A = key(x), B = key(y); for (let i = 0; i < A.length; i++) { const p = A[i], q = B[i]; if (p === q) continue; const r = typeof p === 'number' && typeof q === 'number' ? p - q : cell(p).localeCompare(cell(q), 'en', { numeric: true }); if (r) return r; } return 0; };
  let out = input.slice().sort(cmp);
  if (a.Descending) out.reverse();
  if (a.Unique) out = out.filter((r, i) => i === 0 || cmp(r, out[i - 1]) !== 0);
  return out;
});
alias('sort', 'Sort-Object');
def('Format-Table', 'Property AutoSize? Wrap? GroupBy HideTableHeaders?', { pos: ['Property'], pipe: true }, (S, a, input) => {
  const objs = input.filter(isObj); if (!objs.length) return input;
  const props = a.Property ? arr(a.Property) : null;
  if (!props) return [FMT(table(objs, objs[0].$v && objs[0].$v.t === 'table' ? objs[0].$v.c : keysOf(objs[0]).slice(0, 10)))];
  const rows = objs.map((r) => { const o = {}; for (const p of props) { const [k, v] = calc(S, p, r); o[cell(k)] = v; } return o; });
  return [FMT(table(rows, keysOf(rows[0])))];
});
alias('ft', 'Format-Table');
def('Format-List', 'Property', { pos: ['Property'], pipe: true }, (S, a, input) => {
  const objs = input.filter(isObj); if (!objs.length) return input;
  const props = a.Property ? arr(a.Property) : ['*'];
  const rows = objs.map((r) => {
    if (props.length === 1 && cell(props[0]) === '*') return Object.assign({}, r, r.$hidden || {});
    const o = {}; for (const p of props) { if (typeof p === 'string' && p.includes('*')) { const all = Object.assign({}, r, r.$hidden || {}); for (const k of keysOf(all).filter((k) => wild(k, p))) o[k] = all[k]; continue; } const [k, v] = calc(S, p, r); const all = Object.assign({}, r, r.$hidden || {}); o[keysOf(all).find((x) => same(x, k)) || k] = v; } return o;
  });
  return [FMT(list(rows))];
});
alias('fl', 'Format-List');
def('Measure-Object', 'Property Sum? Average? Maximum? Minimum? Line?', { pos: ['Property'], pipe: true }, (S, a, input) => {
  const p = a.Property ? cell(a.Property) : null;
  const vals = p ? input.map((r) => Number(prop(r, p))).filter((x) => !isNaN(x)) : [];
  const o = { Count: input.length, Average: a.Average ? vals.reduce((x, y) => x + y, 0) / (vals.length || 1) : null, Sum: a.Sum ? vals.reduce((x, y) => x + y, 0) : null, Maximum: a.Maximum ? Math.max(...vals) : null, Minimum: a.Minimum ? Math.min(...vals) : null, Property: p };
  return [O('GenericMeasureInfo', o, LST('Count', 'Average', 'Sum', 'Maximum', 'Minimum', 'Property'))];
});
alias('measure', 'Measure-Object');
def('Group-Object', 'Property NoElement?', { pos: ['Property'], pipe: true }, (S, a, input) => {
  const p = cell(a.Property), m = new Map();
  for (const r of input) { const k = cell(prop(r, p)); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
  return [...m].map(([k, g]) => O('GroupInfo', a.NoElement ? { Count: g.length, Name: k } : { Count: g.length, Name: k, Group: g.map((x) => '@{' + keysOf(x).slice(0, 2).map((y) => y + '=' + cell(x[y])).join('; ') + '}') }, a.NoElement ? T('Count', 'Name') : T('Count', 'Name', 'Group')));
});
alias('group', 'Group-Object');
def('ForEach-Object', 'Process MemberName', { pos: ['Process'], pipe: true }, (S, a, input) => {
  if (a.MemberName || (a.Process && !a.Process.$sb)) return input.map((r) => prop(r, cell(a.MemberName || a.Process)));
  const out = []; for (const it of input) out.push(...arr(evalSb(S, a.Process.$sb, it))); return out;
});
alias('foreach', 'ForEach-Object'); alias('%', 'ForEach-Object');
function evalSb(S, text, it) {
  const toks = lex(text);
  const f = toks[0];
  if (f && f.k === 'w' && !f.q && (lookup(f.v) || NATIVE[low(f.v)])) return runText(S, text, { it });
  return evalExpr(S, text, { it });
}
def('Get-Member', 'MemberType', { pipe: true }, (S, a, input) => {
  const r = input.find(isObj); if (!r) return [];
  const all = Object.assign({}, r, r.$hidden || {});
  return [FMT(['', '   TypeName: ' + (r.$tn || 'Microsoft.Management.Infrastructure.CimInstance#' + tname(r))]), ...keysOf(all).sort().map((k) => O('MemberDefinition', { Name: k, MemberType: 'Property', Definition: (typeof all[k] === 'boolean' ? 'bool ' : typeof all[k] === 'number' ? 'long ' : 'string ') + k + ' {get;' + (r.$set ? 'set;' : '') + '}' }, T('Name', 'MemberType', 'Definition')))];
});
alias('gm', 'Get-Member');
// ================================================================ aides communes
const M = (mod, o) => Object.assign({ mod }, o);
const AD = (o) => M('ActiveDirectory', o), SMB = (o) => M('SmbShare', o), FSM = 'Microsoft.PowerShell.Management';
const T2 = (s, w) => s.padEnd(w);
// Une commande inconnue : outil absent de ce poste, ou faute de frappe ?
const dist = (a, b) => { const d = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let p = i - 1; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return d[b.length]; };
function noCmd(S, name) {
  if (/^(OI|CI|IO)$/i.test(name)) return 'PowerShell prend les parenthèses pour une commande. Mets le droit entre guillemets : "GG-Boutique:(OI)(CI)M"';
  const c = lookup(name);
  if (c) return /^PC-(ADMIN)$/.test(here(S)) || !W.host(here(S)) ? '' : 'Cette commande vient du module ActiveDirectory, absent de ' + here(S) + '. ' + (S.L.feat['PC-ADMIN'] ? 'Va sur PC-ADMIN.' : 'Installe d’abord le rôle AD-Domain-Services avec ses outils.');
  const all = Object.values(CMDS).map((x) => x.name).concat(Object.keys(NATIVE)); let best = null, bd = 4;
  for (const x of all) { const d = dist(low(name), low(x)); if (d < bd) { bd = d; best = x; } }
  return best ? 'Pensais-tu à ' + best + ' ? La touche Tab complète les noms.' : 'Une commande PowerShell s’écrit Verbe-Nom, par exemple Get-ADUser.';
}
// Poste du domaine sans session ouverte : la fenêtre demande un nom, puis un mot de passe
const closed = (S) => !S.L.full && !S.as && !!S.L.ad.comps[S.host] && !W.sess(S.L, S.host);
function signIn(S, who) {
  const L = S.L; if (!who) return { out: '' };
  const enter = (p) => { const e = W.logon(L, S.host, who, p); if (e === 'must') return again(p, W.LOGERR.must); if (e) return [who + ' : ' + W.LOGERR[e]]; S.home = S.cwd = S.start = HOMES(W.user(L, who).sam); return ['[Uptime] Session ouverte sur ' + S.host + ' au nom de ' + W.user(L, who).sam + '.']; };
  const again = (old, m) => { throw new Ask([m], 'Nouveau mot de passe : ', (n) => { throw new Ask([], 'Confirmer le mot de passe : ', (c) => { const e = n === c ? W.changePw(L, who, old, n) : 'diff'; if (e) return again(old, e === 'diff' ? 'Les mots de passe ne correspondent pas.' : 'Ce mot de passe est refusé : ' + W.PWWHY[e.slice(3)] + '.'); return enter(n); }, true); }, true); };
  S.pending = { then: enter, line: who }; return { out: '', ask: 'Mot de passe : ', secret: true };
}
const me = (S) => (S.remote ? 'adm-alternant' : S.as ? S.as.u : (W.sess(S.L, S.host) || {}).u || 'Administrateur');
const token = (S) => S.as || W.sess(S.L, S.host);
const isAdm = (S) => { const t = token(S); if (S.as) return t.set.includes('Administrateurs'); return S.L.full || !!S.remote || (!!t && t.set.includes('Administrateurs')); };
W.whoami = me; W.isAdm = isAdm;
// Code d'erreur du modèle → erreur PowerShell
function die(cmd, code, what) {
  const [k, w] = String(code).split(':'), e = W.ERR[k] || [String(code), 'NotSpecified', 'Error', ''];
  fail(e[0], e[1] + ': (' + (what || '') + ':String) [' + cmd + '], ' + (/Windows System Error/.test(e[2]) ? 'CimException' : k === 'nopath' ? 'ADIdentityNotFoundException' : 'ADException'), e[2] + ',' + cmd, e[3] + (w ? ' Ici, ' + W.PWWHY[w] + '.' : ''));
}
const run = (cmd, code, what) => { if (code) die(cmd, code, what); };
const noId = (S, cmd, x) => notFound(cmd, cell(x), 'Impossible de trouver un objet avec l’identité : «' + cell(x) + '» sous : «' + (S.L.dom ? S.L.dom.dn : '') + '».', 'ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADIdentityNotFoundException,' + cmd, 'Aucun objet ne porte ce nom d’ouverture de session. Cherche-le avec -Filter, par exemple Get-ADUser -Filter \'Name -like "*dubois*"\'.');
const domain = (S, cmd) => { if (!S.L.dom) fail('Impossible de trouver un serveur par défaut avec les services Web Active Directory en cours d’exécution.', 'ResourceUnavailable: (:) [' + cmd + '], ADServerDownException', 'ActiveDirectoryServer:1355,' + cmd, 'Aucun domaine n’existe encore ici : il faut d’abord créer la forêt.'); };
const secure = (v, cmd, p) => { if (v && v.$sec != null) return v.$sec; fail('Impossible de lier le paramètre « ' + p + ' ». Impossible de convertir la valeur « ' + cell(v) + ' » de type « System.String » en type « System.Security.SecureString ».', 'InvalidArgument: (:) [' + cmd + '], ParameterBindingException', 'CannotConvertArgumentNoMessage,' + cmd, 'PowerShell refuse un mot de passe en clair. Prépare-le : $mdp = Read-Host "Mot de passe" -AsSecureString'); };
const secObj = (p) => O('SecureString', { Length: p.length }, null, { $sec: p, $str: 'System.Security.SecureString' });
// Les paramètres « date » de PowerShell se lisent à l'américaine : mois/jour/année, ou année-mois-jour
function psDate(v, cmd, p) {
  const s = cell(v).trim(); let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(.*)$/.exec(s), ms = null;
  if (m) ms = +m[1] <= 12 ? W.parseDate(two(m[2]) + '/' + two(m[1]) + '/' + m[3] + m[4]) : null; else ms = W.parseDate(s);
  if (ms == null) fail('Impossible de lier le paramètre « ' + p + ' ». Impossible de convertir la valeur « ' + s + ' » en type « System.DateTime ».', 'InvalidArgument: (:) [' + cmd + '], ParameterBindingException', 'CannotConvertArgumentNoMessage,' + cmd, 'Ici, PowerShell lit les dates à l’américaine. Écris année-mois-jour : 2027-03-27.');
  return ms;
}
const two = (n) => String(n).padStart(2, '0');
const dstr = (ms) => (ms ? W.stamp(ms, true) : null);
const bool = (v) => (typeof v === 'string' ? /^(true|1)$/i.test(v) : !!v);
// -Filter 'Nom -like "x*"' : les noms de propriété y sont écrits sans $_.
function filterFn(S, f, cmd) {
  const t = f && f.$sb != null ? f.$sb : cell(f); if (t.trim() === '*') return () => true;
  if (!/\s-(eq|ne|like|notlike|gt|ge|lt|le)\s/i.test(t)) fail('Erreur lors de l’analyse de la requête : « ' + t + ' ». Message d’erreur : « erreur de syntaxe » à la position : « 1 ».', 'ParserError: (:) [' + cmd + '], ADFilterParsingException', 'ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADFilterParsingException,' + cmd, 'Un filtre s’écrit : Propriété -opérateur "valeur". Exemple : \'Name -like "Paul*"\'. L’étoile seule rend tout.');
  const e = t.replace(/(^|[\s(])(\$_\.)?([A-Za-z]+)(\s+-(?:eq|ne|like|notlike|gt|ge|lt|le)\s)/gi, '$1$$_.$3$4');
  return (o) => truthy(evalExpr(S, e, { it: o }));
}
const inBase = (S, a, cmd) => { if (!a.SearchBase) return () => true; const b = W.normDn(cell(a.SearchBase)); if (!W.container(S.L, b)) die(cmd, 'nopath', b); return (o) => W.under(o.DistinguishedName, b); };

// ================================================================ session, texte, fichiers
function fileRef(S, p) { // où vit ce fichier ?
  const abs = absPath(S, p), u = W.unc(abs); if (u) return { net: abs };
  const m = /^C:\\Users\\([^\\]+)(?:\\(.*))?$/i.exec(abs); if (m && !S.remote && ['alternant', 'adm-alternant', 'administrateur'].includes(low(m[1]))) return { key: 'moi|' + low(m[2] || ''), abs, name: W.base(abs) };
  if (S.L.fs[here(S)] && /^D:\\/.test(abs)) return { fs: S.L.fs[here(S)], abs };
  return { key: here(S) + '|' + low(abs), abs, name: W.base(abs) };
}
const DENY = (cmd, p) => fail('L’accès au chemin d’accès « ' + p + ' » est refusé.', 'PermissionDenied: (' + p + ':String) [' + cmd + '], UnauthorizedAccessException', 'UnauthorizedAccess,Microsoft.PowerShell.Commands.' + cmd.replace('-', '') + 'Command', 'La session ouverte ici n’a pas ce droit. Regarde les deux portes : le partage, puis les droits du dossier.');
const NOPATH = (cmd, p) => notFound(cmd, p, 'Impossible de trouver le chemin d’accès « ' + p + ' », car il n’existe pas.', 'PathNotFound,Microsoft.PowerShell.Commands.' + cmd.replace('-', '') + 'Command');
function netErr(cmd, r, p) { if (!r.err) return r; if (r.err === 'denied') DENY(cmd, p); if (r.err === 'exists') fail('Le fichier « ' + p + ' » existe déjà.', 'WriteError: (' + p + ':String) [' + cmd + '], IOException', cmd + 'IOError'); NOPATH(cmd, p); }
function readText(S, p, cmd) {
  const f = fileRef(S, p); if (f.net) return netErr(cmd, W.net(S.L, token(S) || {}, f.net, 'read'), f.net).text;
  if (f.fs) { const k = W.fileKey(f.fs, f.abs); if (!k) NOPATH(cmd, f.abs); return f.fs.files[k].t; }
  const x = S.L.files[f.key]; if (!x) NOPATH(cmd, f.abs); return x.t;
}
function writeFile(S, p, text, append, cmd = 'Out-File') {
  const f = fileRef(S, p);
  if (f.net) { netErr(cmd, W.net(S.L, token(S) || {}, f.net, append ? 'add' : 'write', text), f.net); return; }
  if (f.fs) { const k = W.fileKey(f.fs, f.abs) || f.abs; if (!W.dirKey(f.fs, W.parentOf(f.abs))) NOPATH(cmd, f.abs); const t = (append && f.fs.files[k] ? f.fs.files[k].t : '') + text; f.fs.files[k] = { t, by: 'Administrateurs', at: W.now(S.L), len: W.size(t) }; return; }
  if (!dirThere(S, W.parentOf(f.abs) || 'C:\\')) fail('Impossible de trouver une partie du chemin d’accès « ' + f.abs + ' ».', 'OpenError: (:) [' + cmd + '], DirectoryNotFoundException', 'FileOpenFailure,' + cmd);
  const old = S.L.files[f.key]; S.L.files[f.key] = { n: old ? old.n : f.name, t: (append && old ? old.t : '') + text }; W.log(S.L, 'file', { n: f.name });
}
function absPath(S, p) {
  p = String(p).replace(/\//g, '\\'); if (/^~/.test(p)) p = S.home + p.slice(1);
  if (/^\\\\/.test(p)) return p.replace(/\\+$/, ''); if (/^[A-Za-z]:/.test(p)) return W.normPath(p);
  const net = /^\\\\/.test(S.cwd), parts = (S.cwd.replace(/^\\\\/, '') + '\\' + p).split('\\'), out = [];
  for (const x of parts) { if (x === '..') { if (out.length > 1) out.pop(); } else if (x && x !== '.') out.push(x); }
  return net ? '\\\\' + out.join('\\') : W.normPath(out.join('\\'));
}
function dirThere(S, abs) {
  if (/^\\\\/.test(abs)) { const r = W.net(S.L, token(S) || {}, abs, 'list'); return !!r.ok && !r.file; }
  const fs = S.L.fs[here(S)]; if (fs && W.dirKey(fs, abs)) return true;
  return /^C:\\?$|^C:\\(Windows|Program Files|Users)$/i.test(abs) || new RegExp('^C:\\\\Users\\\\' + low(me(S)).replace(/[.\-]/g, '\\$&') + '(\\\\(Documents|Desktop|Downloads))?$', 'i').test(abs);
}
const item = (dir, name, len, at, isDir) => O('FileInfo', { Mode: isDir ? 'd-----' : '-a----', LastWriteTime: W.stamp(at), Length: isDir ? '' : len, Name: name }, { t: 'table', c: ['Mode', 'LastWriteTime', 'Length', 'Name'], head: () => dir, headLabel: 'Répertoire ' }, { $hidden: { FullName: W.join(dir, name) } });
function childItems(S, abs, cmd, rec) {
  const L = S.L, old = L.t0 - 86400000 * 20; let fs, local, dirs, files;
  if (/^\\\\/.test(abs)) {
    const r = netErr(cmd, W.net(L, token(S) || {}, abs, 'list'), abs); if (r.shares) notFound(cmd, abs, 'Impossible de trouver le chemin d’accès « ' + abs + ' », car il n’existe pas.', 'PathNotFound,Microsoft.PowerShell.Commands.GetChildItemCommand', 'PowerShell veut au moins un partage après le nom du serveur. Pour lister les partages : net view ' + abs);
    fs = L.fs[r.host]; if (r.file) { const f = fs.files[r.file]; return [item(W.parentOf(abs) || abs, W.base(r.file), f.len, f.at, false)]; } dirs = r.dirs; files = r.files; local = r.path;
  } else {
    fs = L.fs[here(S)];
    if (fs && W.dirKey(fs, abs)) { local = abs; dirs = W.subdirs(fs, abs); files = W.filesIn(fs, abs); }
    else { if (!dirThere(S, abs)) NOPATH(cmd, abs); const pre = /^C:\\Users\\[^\\]+\\?(.*)$/i.exec(abs), key = pre && !S.remote ? 'moi|' + low(pre[1]) + (pre[1] ? '\\' : '') : here(S) + '|' + low(abs) + '\\'; const mine = /^moi/.test(key) ? ['alternant', 'adm-alternant', 'administrateur'].includes(low(me(S))) : true;
      const own = mine ? Object.entries(L.files).filter(([k]) => k.startsWith(key) && !k.slice(key.length).includes('\\')).map(([, f]) => item(abs, f.n, W.size(f.t), W.now(L), false)) : []; return (pre && !pre[1] ? ['Desktop', 'Documents', 'Downloads'].map((n) => item(abs, n, 0, old, true)) : []).concat(own); }
  }
  const out = dirs.map((d) => item(abs, W.base(d), 0, fs.dirs[d].at || old, true)).concat(files.map((f) => item(abs, W.base(f), fs.files[f].len, fs.files[f].at, false)));
  if (rec) for (const d of dirs) { try { out.push(...childItems(S, W.join(abs, W.base(d)), cmd, true)); } catch (e) { /* un sous-dossier fermé ne coupe pas la liste */ } }
  return out;
}
def('Get-Command', 'Name Module', { pos: ['Name'] }, (S, a) => {
  let l = Object.values(CMDS).filter((c) => moduleOk(S, c.mod));
  if (a.Module) l = l.filter((c) => arr(a.Module).some((m) => wild(c.mod, cell(m)))); if (a.Name) l = l.filter((c) => arr(a.Name).some((n) => wild(c.name, cell(n))));
  if (!l.length) notFound('Get-Command', cell(a.Name || a.Module), 'Le terme «' + cell(a.Name || a.Module) + '» n’est pas reconnu comme nom d’applet de commande, fonction, fichier de script ou programme exécutable.', 'CommandNotFoundException,Microsoft.PowerShell.Commands.GetCommandCommand');
  return l.sort((x, y) => x.name.localeCompare(y.name)).map((c) => O('CommandInfo', { CommandType: c.mod === 'SmbShare' ? 'Function' : 'Cmdlet', Name: c.name, Version: c.mod === 'ActiveDirectory' ? '1.0.1.0' : c.mod === 'SmbShare' ? '2.0.0.0' : '3.1.0.0', Source: c.mod === 'Microsoft.PowerShell.Core' ? FSM : c.mod }, T('CommandType', 'Name', 'Version', 'Source')));
}); alias('gcm', 'Get-Command');
def('Get-Help', 'Name Examples? Full? Detailed?', { pos: ['Name'] }, (S, a) => { if (!a.Name) return helpTopics(); const c = lookup(cell(a.Name)); return c ? syntax(c) : helpTopics(cell(a.Name)); }); alias('help', 'Get-Help'); alias('man', 'Get-Help');
def('Get-Module', 'Name ListAvailable?', { pos: ['Name'] }, (S, a) => [...new Set(Object.values(CMDS).map((c) => c.mod))].filter((m) => m !== 'Microsoft.PowerShell.Core' && moduleOk(S, m) && (!a.Name || wild(m, cell(a.Name)))).sort().map((m) => O('PSModuleInfo', { ModuleType: 'Manifest', Version: m === 'ActiveDirectory' ? '1.0.1.0' : '2.0.0.0', Name: m, ExportedCommands: Object.values(CMDS).filter((c) => c.mod === m).slice(0, 3).map((c) => c.name).concat(['...']) }, T('ModuleType', 'Version', 'Name', 'ExportedCommands'))));
def('Import-Module', 'Name*', { pos: ['Name'] }, (S, a) => { const n = cell(a.Name); if (!Object.values(CMDS).some((c) => same(c.mod, n) && moduleOk(S, c.mod))) fail('Le module « ' + n + ' » spécifié n’a pas été chargé, car aucun fichier de module valide n’a été trouvé dans un répertoire de modules.', 'ResourceUnavailable: (' + n + ':String) [Import-Module], FileNotFoundException', 'Modules_ModuleNotFound,Microsoft.PowerShell.Commands.ImportModuleCommand'); return []; });
def('Clear-Host', '', {}, (S) => { S.clear = true; return []; }); alias('cls', 'Clear-Host'); alias('clear', 'Clear-Host');
def('Get-Date', 'Format', {}, (S, a) => { const n = W.now(S.L); return [a.Format ? cell(a.Format).replace('yyyy', W.day(n).slice(6)).replace('MM', W.day(n).slice(3, 5)).replace('dd', W.day(n).slice(0, 2)).replace('HH', W.stamp(n).slice(11, 13)).replace('mm', W.stamp(n).slice(14, 16)) : W.longDate(n)]; });
def('Write-Output', 'InputObject', { pos: ['InputObject'] }, (S, a) => arr(a.InputObject)); alias('echo', 'Write-Output'); alias('write', 'Write-Output');
def('Write-Host', 'Object ForegroundColor', { pos: ['Object'] }, (S, a) => [arr(a.Object).map(cell).join(' ')]);
def('Get-Location', '', {}, (S) => [O('PathInfo', { Path: S.cwd }, T('Path'))]); alias('pwd', 'Get-Location');
def('Set-Location', 'Path', { pos: ['Path'] }, (S, a) => { const p = absPath(S, a.Path == null ? S.home : cell(a.Path)); if (!dirThere(S, p)) { if (/^\\\\/.test(p)) netErr('Set-Location', W.net(S.L, token(S) || {}, p, 'list'), p); NOPATH('Set-Location', p); } S.cwd = p; return []; }); alias('cd', 'Set-Location'); alias('sl', 'Set-Location');
def('Read-Host', 'Prompt AsSecureString?', { pos: ['Prompt'] }, (S, a) => { throw new Ask([], (a.Prompt ? cell(a.Prompt) + ': ' : ''), (v) => [a.AsSecureString ? secObj(v) : v], !!a.AsSecureString); });
def('ConvertTo-SecureString', 'String* AsPlainText? Force?', { pos: ['String'], mod: 'Microsoft.PowerShell.Security' }, (S, a) => { if (!a.AsPlainText) fail('Le format de la chaîne d’entrée est incorrect.', 'InvalidArgument: (:) [ConvertTo-SecureString], FormatException', 'ImportSecureString_InvalidArgument,Microsoft.PowerShell.Commands.ConvertToSecureStringCommand', 'Ajoute -AsPlainText -Force. Mieux : Read-Host -AsSecureString, qui ne laisse pas le mot de passe à l’écran.'); if (!a.Force) fail('Le système ne peut pas protéger l’entrée en texte clair. Pour supprimer cet avertissement et convertir le texte clair en SecureString, réexécutez la commande en spécifiant le paramètre Force.', 'InvalidArgument: (:) [ConvertTo-SecureString], ArgumentException', 'ImportSecureString_ForceRequired,Microsoft.PowerShell.Commands.ConvertToSecureStringCommand'); return [secObj(cell(a.String))]; });
def('Get-Credential', 'Credential Message', { pos: ['Credential'] }, (S, a) => { const go = (u) => new Ask([], 'Mot de passe de l’utilisateur ' + u + ' : ', (p) => [O('PSCredential', { UserName: u, Password: 'System.Security.SecureString' }, T('UserName', 'Password'), { $cred: { u, p }, $str: 'System.Management.Automation.PSCredential' })], true); if (a.Credential) throw go(cell(a.Credential)); fail('Indique le compte : Get-Credential LABO\\Administrateur', 'InvalidArgument: (:) [Get-Credential], ParameterBindingException', 'MissingArgument'); });
def('Get-Content', 'Path* Tail TotalCount', { pos: ['Path'], mod: FSM }, (S, a) => { let l = readText(S, cell(a.Path), 'Get-Content').replace(/\n$/, '').split('\n'); if (a.TotalCount) l = l.slice(0, +a.TotalCount); if (a.Tail) l = l.slice(-a.Tail); W.log(S.L, 'read', { n: low(W.base(cell(a.Path))) }); return l; }); alias('cat', 'Get-Content'); alias('type', 'Get-Content'); alias('gc', 'Get-Content');
const valText = (v, input) => arr(v != null ? v : input).map(cell).join('\n') + '\n';
def('Set-Content', 'Path* Value Encoding Force?', { pos: ['Path', 'Value'], pipe: true, mod: FSM }, (S, a, i) => { writeFile(S, cell(a.Path), valText(a.Value, i), false, 'Set-Content'); return []; }); alias('sc', 'Set-Content');
def('Add-Content', 'Path* Value Encoding Force?', { pos: ['Path', 'Value'], pipe: true, mod: FSM }, (S, a, i) => { writeFile(S, cell(a.Path), valText(a.Value, i), true, 'Add-Content'); return []; }); alias('ac', 'Add-Content');
def('Out-File', 'FilePath* Append? Encoding', { pos: ['FilePath'], pipe: true }, (S, a, i) => { writeFile(S, cell(a.FilePath), render(i) + '\n', a.Append); return []; });
def('Export-Csv', 'Path* NoTypeInformation? Delimiter Encoding', { pos: ['Path'], pipe: true }, (S, a, i) => { const rows = i.filter(isObj), c = rows.length ? keysOf(rows[0]) : [], d = a.Delimiter ? cell(a.Delimiter) : ',', q = (v) => '"' + cell(v).replace(/"/g, '""') + '"'; writeFile(S, cell(a.Path), [c.map(q).join(d), ...rows.map((r) => c.map((x) => q(r[x])).join(d))].join('\n') + '\n', false, 'Export-Csv'); return []; });
def('Test-Path', 'Path*', { pos: ['Path'], mod: FSM }, (S, a) => { const p = absPath(S, cell(a.Path)); if (dirThere(S, p)) return [true]; try { readText(S, cell(a.Path), 'Test-Path'); return [true]; } catch (e) { return [false]; } });
def('Get-ChildItem', 'Path Recurse? Directory? File? Force?', { pos: ['Path'], mod: FSM }, (S, a) => childItems(S, absPath(S, a.Path == null ? S.cwd : cell(a.Path)), 'Get-ChildItem', a.Recurse).filter((x) => (!a.Directory || x.Mode[0] === 'd') && (!a.File || x.Mode[0] !== 'd'))); alias('dir', 'Get-ChildItem'); alias('ls', 'Get-ChildItem'); alias('gci', 'Get-ChildItem');
def('New-Item', 'Path* ItemType Name Value Force?', { pos: ['Path'], mod: FSM }, (S, a) => {
  let p = absPath(S, cell(a.Path)); if (a.Name) p = W.join(p, cell(a.Name)); const dir = /^(directory|container)$/i.test(cell(a.ItemType || 'File')), parent = /^\\\\/.test(p) ? p.slice(0, p.lastIndexOf('\\')) : W.parentOf(p);
  if (!dir) { writeFile(S, p, cell(a.Value || ''), false, 'New-Item'); return [item(parent, W.base(p), W.size(cell(a.Value || '')), W.now(S.L), false)]; }
  if (/^\\\\/.test(p)) { netErr('New-Item', W.net(S.L, token(S) || {}, p, 'mkdir'), p); return [item(parent, W.base(p), 0, W.now(S.L), true)]; }
  if (!S.L.fs[here(S)]) { if (/^C:\\Users\\/i.test(p)) return [item(parent, W.base(p), 0, W.now(S.L), true)]; fail('Impossible de trouver le lecteur. Aucun lecteur nommé « ' + p[0] + ' » n’existe.', 'ObjectNotFound: (' + p[0] + ':String) [New-Item], DriveNotFoundException', 'DriveNotFound,Microsoft.PowerShell.Commands.NewItemCommand', 'Tu es sur ' + here(S) + '. Le disque D: des partages est sur SRV-FICHIERS01 : ouvre une session avec Enter-PSSession SRV-FICHIERS01.'); }
  const e = W.op.mkdir(S.L, here(S), p); if (e === 'direxists') { if (a.Force) return []; fail('Un élément avec le nom spécifié ' + p + ' existe déjà.', 'ResourceExists: (' + p + ':String) [New-Item], IOException', 'DirectoryExist,Microsoft.PowerShell.Commands.NewItemCommand', W.ERR.direxists[3]); } if (e) NOPATH('New-Item', p);
  return [item(parent, W.base(p), 0, W.now(S.L), true)];
}); alias('ni', 'New-Item');
def('mkdir', 'Path*', { pos: ['Path'], mod: FSM }, (S, a) => CMDS['new-item'].fn(S, { Path: a.Path, ItemType: 'Directory' }, [])); alias('md', 'mkdir');
def('Remove-Item', 'Path* Recurse? Force?', { pos: ['Path'], mod: FSM }, (S, a) => {
  const f = fileRef(S, cell(a.Path)); if (f.net) { netErr('Remove-Item', W.net(S.L, token(S) || {}, f.net, 'del'), f.net); return []; }
  if (f.fs) { const k = W.fileKey(f.fs, f.abs); if (k) { delete f.fs.files[k]; return []; } const e = W.op.rmdir(S.L, here(S), f.abs, a.Recurse); if (e === 'notempty') fail('Le répertoire n’est pas vide.', 'WriteError: (' + f.abs + ':DirectoryInfo) [Remove-Item], IOException', 'RemoveFileSystemItemIOError', 'Ajoute -Recurse seulement après avoir lu ce que contient le dossier.'); if (e) NOPATH('Remove-Item', f.abs); return []; }
  if (!S.L.files[f.key]) NOPATH('Remove-Item', f.abs); delete S.L.files[f.key]; return [];
}); alias('del', 'Remove-Item'); alias('rm', 'Remove-Item'); alias('rd', 'Remove-Item');
def('Enter-PSSession', 'ComputerName*', { pos: ['ComputerName'] }, (S, a) => {
  const n = cell(a.ComputerName), h = W.host(n), bad = (m, t) => fail('La connexion au serveur distant ' + n + ' a échoué avec le message d’erreur suivant : ' + m, 'InvalidArgument: (' + n + ':String) [Enter-PSSession], PSRemotingTransportException', 'CreateRemoteRunspaceFailed', t);
  if (!h) bad('Le client WinRM ne peut pas traiter la demande, car le nom du serveur ne peut pas être résolu.', 'Vérifie le nom de la machine.');
  if (!isAdm(S) || W.info(h).kind === 'dc') bad('Accès refusé.', W.info(h).kind === 'dc' ? 'Tu n’es pas administrateur du contrôleur de domaine, et tu n’en as pas besoin : les commandes de l’annuaire marchent depuis PC-ADMIN.' : 'Seul un administrateur ouvre une session à distance. Fais-le depuis PC-ADMIN.');
  S.remote = h; S.cwd = 'C:\\Users\\adm-alternant\\Documents'; return [];
}); alias('etsn', 'Enter-PSSession');
def('Exit-PSSession', '', {}, (S) => { S.remote = null; S.cwd = S.start; return []; });

// ================================================================ ActiveDirectory
const UP = { // propriété → [lecture, champ écrit par Set-ADUser]
  AccountExpirationDate: (u) => dstr(u.exp), BadLogonCount: (u) => u.bad || 0, CannotChangePassword: (u) => u.cant, Created: (u) => dstr(u.at), Department: (u) => u.dept || null, Description: (u) => u.desc || null, DisplayName: (u) => u.cn, EmailAddress: (u) => u.mail || null,
  LastLogonDate: (u) => dstr(u.last), LockedOut: (u) => !!u.lock, Office: (u) => u.office || null, OfficePhone: (u) => u.phone || null, PasswordExpired: (u) => u.must, PasswordLastSet: (u) => (u.must ? null : dstr(u.pwAt || u.at)), PasswordNeverExpires: (u) => u.never, Title: (u) => u.title || null,
};
const guid = (o) => { let x = o.rid * 2654435761 >>> 0; const h = (n) => { let s = ''; while (s.length < n) { x = (Math.imul(x, 1103515245) + 12345) >>> 0; s += (x >>> 20 & 15).toString(16); } return s; }; return h(8) + '-' + h(4) + '-4' + h(3) + '-a' + h(3) + '-' + h(12); };
function uobj(S, u, props = []) {
  const L = S.L, o = { DistinguishedName: W.userDn(u), Enabled: u.on, GivenName: u.gn || null, Name: u.cn, ObjectClass: 'user', ObjectGUID: guid(u), SamAccountName: u.sam, SID: W.sid(u), Surname: u.sn || null, UserPrincipalName: u.upn || null };
  const more = { Manager: () => (u.mgr && W.user(L, u.mgr) ? W.userDn(W.user(L, u.mgr)) : null), MemberOf: () => W.directGroups(L, u.sam).map(W.groupDn) }, all = props.some((p) => p === '*');
  for (const k of Object.keys(UP).concat(Object.keys(more))) if (all || props.some((p) => same(p, k))) o[k] = more[k] ? more[k]() : UP[k](u);
  const known = Object.keys(o); for (const p of props) if (p !== '*' && !known.some((k) => same(k, p))) fail('Une ou plusieurs propriétés ne sont pas valides.\nNom du paramètre : ' + p, 'InvalidArgument: (:) [Get-ADUser], ArgumentException', 'ActiveDirectoryCmdlet:System.ArgumentException,Microsoft.ActiveDirectory.Management.Commands.GetADUser', 'Le nom de la propriété est en anglais. Get-ADUser <compte> -Properties * les montre toutes.');
  const sorted = {}; for (const k of Object.keys(o).sort((x, y) => x.localeCompare(y))) sorted[k] = o[k];
  return O('ADUser', sorted, LST(...Object.keys(sorted)), { $str: W.userDn(u), $id: u.sam, $tn: 'Microsoft.ActiveDirectory.Management.ADUser' });
}
const gobj = (S, g, props = []) => { const o = { DistinguishedName: W.groupDn(g), GroupCategory: g.cat, GroupScope: g.scope, Name: g.name, ObjectClass: 'group', ObjectGUID: guid(g), SamAccountName: g.name, SID: W.sid(g) }; const all = props.includes('*'), p = (k) => all || props.some((x) => same(x, k)); if (p('Description')) o.Description = g.desc || null; if (p('Members')) o.Members = g.m.map((m) => W.dnOf(S.L, m)); if (p('MemberOf')) o.MemberOf = W.directGroups(S.L, g.name).map(W.groupDn); return O('ADGroup', o, LST(...Object.keys(o)), { $str: W.groupDn(g), $id: g.name }); };
const cobj = (S, c, props = []) => { const h = W.info(c.name), o = { DistinguishedName: W.compDn(c), DNSHostName: low(c.name) + '.' + S.L.dom.dns, Enabled: c.on, Name: c.name, ObjectClass: 'computer', ObjectGUID: guid(c), SamAccountName: c.name + '$', SID: W.sid(c) }; const p = (k) => props.includes('*') || props.some((x) => same(x, k)); if (p('Description')) o.Description = c.desc || null; if (p('OperatingSystem')) o.OperatingSystem = h.os; if (p('IPv4Address')) o.IPv4Address = h.ip; return O('ADComputer', o, LST(...Object.keys(o)), { $str: W.compDn(c), $id: c.name + '$' }); };
const pobj = (S, id) => { const o = W.objects(S.L).find((x) => x.id === id); return O('ADPrincipal', { distinguishedName: o.dn, name: o.name, objectClass: o.k, objectGUID: guid(o), SamAccountName: o.id, SID: W.sid(o) }, LST('distinguishedName', 'name', 'objectClass', 'objectGUID', 'SamAccountName', 'SID'), { $id: o.id }); };
const props = (a) => arr(a.Properties).map(cell);
// Identités données en paramètre ou reçues du pipeline
function ids(S, a, input, cmd, get, key = 'Identity') {
  domain(S, cmd); const src = a[key] != null ? arr(a[key]) : input;
  return src.map((x) => { const k = x && x.$id ? x.$id : cell(x && isObj(x) ? prop(x, 'SamAccountName') || prop(x, 'DistinguishedName') : x), o = get(S.L, k); if (!o) noId(S, cmd, k); return o; });
}
const need1 = (S, a, cmd) => { domain(S, cmd); if (a.Identity == null && a.Filter == null) throw new Ask(['applet de commande ' + cmd + ' à la position 1 du pipeline de la commande', 'Fournissez des valeurs pour les paramètres suivants :'], 'Filter : ', (v) => CMDS[low(cmd)].fn(S, Object.assign({}, a, { Filter: v }), [])); };
const getter = (cmd, all, one, view) => (S, a, input) => {
  if (input.length && a.Identity == null) return ids(S, a, input, cmd, one).map((o) => view(S, o, props(a))); need1(S, a, cmd);
  if (a.Identity != null) return ids(S, a, [], cmd, one).map((o) => view(S, o, props(a)));
  const f = filterFn(S, a.Filter, cmd), b = inBase(S, a, cmd); W.log(S.L, 'search', { cmd });
  return all(S.L).filter((o) => { const v = view(S, o, ['*']); return f(v) && b(v); }).map((o) => view(S, o, props(a)));
};
def('Get-ADUser', 'Identity Filter Properties SearchBase Server', AD({ pos: ['Identity'], pipe: true }), getter('Get-ADUser', (L) => Object.values(L.ad.users), W.user, uobj));
def('Get-ADGroup', 'Identity Filter Properties SearchBase Server', AD({ pos: ['Identity'], pipe: true }), getter('Get-ADGroup', (L) => Object.values(L.ad.groups), W.group, gobj));
def('Get-ADComputer', 'Identity Filter Properties SearchBase Server', AD({ pos: ['Identity'], pipe: true }), getter('Get-ADComputer', (L) => Object.values(L.ad.comps), W.comp, cobj));
const ouObj = (S, o, p = []) => { const x = { City: null, DistinguishedName: o.dn, LinkedGroupPolicyObjects: [], ManagedBy: null, Name: o.name, ObjectClass: 'organizationalUnit' }; if (p.some((k) => k === '*' || same(k, 'Description'))) x.Description = o.desc; if (p.some((k) => k === '*' || same(k, 'ProtectedFromAccidentalDeletion'))) x.ProtectedFromAccidentalDeletion = o.prot; return O('ADOrganizationalUnit', x, LST(...Object.keys(x)), { $str: o.dn, $id: o.dn }); };
def('Get-ADOrganizationalUnit', 'Identity Filter Properties SearchBase', AD({ pos: ['Identity'], pipe: true }), getter('Get-ADOrganizationalUnit', (L) => L.ad.ous, W.ou, ouObj));
def('New-ADOrganizationalUnit', 'Name* Path Description ProtectedFromAccidentalDeletion PassThru?', AD({ pos: ['Name'] }), (S, a) => { const c = 'New-ADOrganizationalUnit'; domain(S, c); run(c, W.op.newOu(S.L, cell(a.Name), a.Path ? cell(a.Path) : null, cell(a.Description || ''), a.ProtectedFromAccidentalDeletion == null ? true : bool(a.ProtectedFromAccidentalDeletion)), cell(a.Path || a.Name)); return a.PassThru ? [ouObj(S, S.L.ad.ous[S.L.ad.ous.length - 1])] : []; });
def('Set-ADOrganizationalUnit', 'Identity* Description ProtectedFromAccidentalDeletion', AD({ pos: ['Identity'], pipe: true }), (S, a, i) => { for (const o of ids(S, a, i, 'Set-ADOrganizationalUnit', W.ou)) { const f = {}; if (a.Description != null) f.desc = cell(a.Description); if (a.ProtectedFromAccidentalDeletion != null) f.prot = bool(a.ProtectedFromAccidentalDeletion); run('Set-ADOrganizationalUnit', W.op.setOu(S.L, o.dn, f), o.dn); } return []; });
const onT = (verb, t) => 'Opération « ' + verb + ' » en cours sur la cible « ' + t + ' ».';
const firstDn = (S, a, input, get, dn) => { const x = a.Identity != null ? arr(a.Identity)[0] : input[0], o = get(S.L, x && x.$id ? x.$id : cell(x)); return o ? dn(o) : null; };
def('Remove-ADOrganizationalUnit', 'Identity* Recursive?', AD({ pos: ['Identity'], pipe: true, confirm: (S, a, i) => onT('Remove', firstDn(S, a, i, W.ou, (o) => o.dn) || cell(a.Identity)) }), (S, a, i) => { for (const o of ids(S, a, i, 'Remove-ADOrganizationalUnit', W.ou)) run('Remove-ADOrganizationalUnit', W.op.delOu(S.L, o.dn), o.dn); return []; });
const FIELDS = { GivenName: 'gn', Surname: 'sn', Description: 'desc', Title: 'title', Department: 'dept', Office: 'office', OfficePhone: 'phone', EmailAddress: 'mail', UserPrincipalName: 'upn' };
function ufields(S, a, cmd) {
  const f = {}; for (const k of Object.keys(FIELDS)) if (a[k] != null) f[FIELDS[k]] = cell(a[k]);
  if (a.ChangePasswordAtLogon != null) f.must = bool(a.ChangePasswordAtLogon); if (a.PasswordNeverExpires != null) f.never = bool(a.PasswordNeverExpires); if (a.CannotChangePassword != null) f.cant = bool(a.CannotChangePassword);
  if (a.Enabled != null) f.on = bool(a.Enabled); if (a.AccountExpirationDate != null) f.exp = psDate(a.AccountExpirationDate, cmd, 'AccountExpirationDate');
  if (a.Manager != null) { const m = W.user(S.L, a.Manager.$id || cell(a.Manager)); if (!m) noId(S, cmd, a.Manager); f.mgr = m.sam; }
  if (f.must && f.never) fail('Les paramètres ChangePasswordAtLogon et PasswordNeverExpires ne peuvent pas être vrais en même temps.', 'InvalidArgument: (:) [' + cmd + '], ADIllegalModifyOperationException', 'ActiveDirectoryServer:8648,' + cmd);
  return f;
}
const UOPT = 'GivenName Surname Description Title Department Office OfficePhone EmailAddress Manager UserPrincipalName Enabled ChangePasswordAtLogon PasswordNeverExpires CannotChangePassword AccountExpirationDate';
def('New-ADUser', 'Name* SamAccountName DisplayName Path AccountPassword ' + UOPT + ' PassThru? Server', AD({ pos: ['Name'] }), (S, a) => {
  const c = 'New-ADUser'; domain(S, c); const f = ufields(S, a, c), n = cell(a.Name);
  Object.assign(f, { cn: n, sam: cell(a.SamAccountName || n), ou: a.Path ? cell(a.Path) : null }); if (a.AccountPassword != null) f.pw = secure(a.AccountPassword, c, 'AccountPassword');
  run(c, W.op.newUser(S.L, f), a.Path && !W.container(S.L, cell(a.Path)) ? cell(a.Path) : 'CN=' + n); return a.PassThru ? [uobj(S, W.user(S.L, f.sam))] : [];
});
def('Set-ADUser', 'Identity* SamAccountName ' + UOPT + ' PassThru?', AD({ pos: ['Identity'], pipe: true }), (S, a, i) => { const f = ufields(S, a, 'Set-ADUser'); if (a.SamAccountName) f.sam = cell(a.SamAccountName); const us = ids(S, a, i, 'Set-ADUser', W.user); for (const u of us) run('Set-ADUser', W.op.setUser(S.L, u.sam, Object.assign({}, f)), W.userDn(u)); return a.PassThru ? us.map((u) => uobj(S, u)) : []; });
def('Remove-ADUser', 'Identity*', AD({ pos: ['Identity'], pipe: true, confirm: (S, a, i) => onT('Remove', firstDn(S, a, i, W.user, W.userDn) || cell(a.Identity)) }), (S, a, i) => { for (const u of ids(S, a, i, 'Remove-ADUser', W.user)) run('Remove-ADUser', W.op.del(S.L, u.sam), W.userDn(u)); return []; });
const anyAcc = (L, x) => W.user(L, x) || W.comp(L, x);
for (const [n, on] of [['Enable-ADAccount', true], ['Disable-ADAccount', false]]) def(n, 'Identity* PassThru?', AD({ pos: ['Identity'], pipe: true }), (S, a, i) => { for (const u of ids(S, a, i, n, anyAcc)) run(n, W.op.enable(S.L, u.sam || u.name, on), u.sam || u.name); return []; });
def('Unlock-ADAccount', 'Identity*', AD({ pos: ['Identity'], pipe: true }), (S, a, i) => { for (const u of ids(S, a, i, 'Unlock-ADAccount', W.user)) run('Unlock-ADAccount', W.op.unlock(S.L, u.sam), u.sam); return []; });
def('Set-ADAccountPassword', 'Identity* NewPassword Reset? OldPassword', AD({ pos: ['Identity'], pipe: true }), (S, a, i) => {
  const c = 'Set-ADAccountPassword', us = ids(S, a, i, c, W.user), go = (p) => { for (const u of us) run(c, W.op.setPw(S.L, u.sam, p), W.userDn(u)); return []; };
  if (!a.Reset) fail('Le mot de passe actuel est requis pour cette opération.', 'InvalidArgument: (:) [' + c + '], ADInvalidPasswordException', 'ActiveDirectoryServer:86,' + c, 'Tu ne connais pas l’ancien mot de passe, et c’est normal. Ajoute -Reset pour le remplacer.');
  if (a.NewPassword != null) return go(secure(a.NewPassword, c, 'NewPassword')); throw new Ask(['Entrez le mot de passe souhaité pour « ' + W.userDn(us[0]) + ' »'], 'Mot de passe : ', go, true);
});
def('Set-ADAccountExpiration', 'Identity* DateTime', AD({ pos: ['Identity', 'DateTime'], pipe: true }), (S, a, i) => { const d = psDate(a.DateTime, 'Set-ADAccountExpiration', 'DateTime'); for (const u of ids(S, a, i, 'Set-ADAccountExpiration', W.user)) run('Set-ADAccountExpiration', W.op.setUser(S.L, u.sam, { exp: d }), u.sam); return []; });
def('Clear-ADAccountExpiration', 'Identity*', AD({ pos: ['Identity'], pipe: true }), (S, a, i) => { for (const u of ids(S, a, i, 'Clear-ADAccountExpiration', W.user)) run('Clear-ADAccountExpiration', W.op.setUser(S.L, u.sam, { exp: null }), u.sam); return []; });
def('Search-ADAccount', 'TimeSpan SearchBase LockedOut? AccountDisabled? AccountInactive? AccountExpired? AccountExpiring? PasswordNeverExpires? UsersOnly?', AD(), (S, a) => {
  const c = 'Search-ADAccount'; domain(S, c); const n = W.now(S.L), sp = parseFloat(cell(a.TimeSpan || (a.AccountInactive ? '15' : '10'))) * 86400000;
  const t = a.LockedOut ? (u) => u.lock : a.AccountDisabled ? (u) => !u.on : a.AccountInactive ? (u) => !u.last || u.last < n - sp : a.AccountExpired ? (u) => u.exp && u.exp <= n : a.AccountExpiring ? (u) => u.exp && u.exp > n && u.exp < n + sp : a.PasswordNeverExpires ? (u) => u.never : null;
  if (!t) fail('Impossible de résoudre le jeu de paramètres à l’aide des paramètres nommés spécifiés.', 'InvalidArgument: (:) [' + c + '], ParameterBindingException', 'AmbiguousParameterSet,' + c, 'Dis ce que tu cherches : -LockedOut, -AccountDisabled, -AccountInactive -TimeSpan 90.00:00:00, -AccountExpired ou -PasswordNeverExpires.');
  W.log(S.L, 'audit', { what: Object.keys(a).join(' ') });
  return Object.values(S.L.ad.users).filter(t).filter((u) => !a.SearchBase || W.under(u.ou, cell(a.SearchBase))).map((u) => { const o = { AccountExpirationDate: dstr(u.exp), DistinguishedName: W.userDn(u), Enabled: u.on, LastLogonDate: dstr(u.last), LockedOut: !!u.lock, Name: u.cn, ObjectClass: 'user', PasswordExpired: u.must, PasswordNeverExpires: u.never, SamAccountName: u.sam, SID: W.sid(u), UserPrincipalName: u.upn }; return O('ADAccount', o, LST(...Object.keys(o)), { $id: u.sam }); });
});
const pick = (v, list, cmd, p) => { const k = list.find((x) => same(x, cell(v))); if (!k) fail('Impossible de valider l’argument sur le paramètre « ' + p + ' ». Impossible de faire correspondre l’identificateur « ' + cell(v) + ' » à un nom d’énumérateur valide. Spécifiez l’un des noms suivants : ' + list.join(', '), 'InvalidArgument: (:) [' + cmd + '], ParameterBindingException', 'CannotConvertArgumentNoMessage,' + cmd); return k; };
def('New-ADGroup', 'Name* GroupScope* GroupCategory Path Description SamAccountName DisplayName PassThru?', AD({ pos: ['Name', 'GroupScope'] }), (S, a) => { const c = 'New-ADGroup'; domain(S, c); run(c, W.op.newGroup(S.L, { name: cell(a.Name), scope: pick(a.GroupScope, ['DomainLocal', 'Global', 'Universal'], c, 'GroupScope'), cat: a.GroupCategory ? pick(a.GroupCategory, ['Distribution', 'Security'], c, 'GroupCategory') : 'Security', ou: a.Path ? cell(a.Path) : null, desc: cell(a.Description || '') }), 'CN=' + cell(a.Name)); return a.PassThru ? [gobj(S, W.group(S.L, cell(a.Name)))] : []; });
def('Set-ADGroup', 'Identity* Description GroupCategory GroupScope', AD({ pos: ['Identity'], pipe: true }), (S, a, i) => { const c = 'Set-ADGroup', f = {}; if (a.Description != null) f.desc = cell(a.Description); if (a.GroupCategory) f.cat = pick(a.GroupCategory, ['Distribution', 'Security'], c, 'GroupCategory'); if (a.GroupScope) f.scope = pick(a.GroupScope, ['DomainLocal', 'Global', 'Universal'], c, 'GroupScope'); for (const g of ids(S, a, i, c, W.group)) { if (f.scope && g.scope !== f.scope && f.scope !== 'Universal' && g.scope !== 'Universal') fail('Impossible de transformer un groupe local de domaine en groupe global, ou l’inverse, en une seule fois.', 'InvalidOperation: (' + g.name + ':ADGroup) [' + c + '], ADException', 'ActiveDirectoryServer:8520,' + c, 'Passe d’abord par Universal, puis par la portée voulue.'); run(c, W.op.setGroup(S.L, g.name, f), g.name); } return []; });
def('Remove-ADGroup', 'Identity*', AD({ pos: ['Identity'], pipe: true, confirm: (S, a, i) => onT('Remove', firstDn(S, a, i, W.group, W.groupDn) || cell(a.Identity)) }), (S, a, i) => { for (const g of ids(S, a, i, 'Remove-ADGroup', W.group)) run('Remove-ADGroup', W.op.del(S.L, g.name), g.name); return []; });
def('Get-ADGroupMember', 'Identity* Recursive?', AD({ pos: ['Identity'], pipe: true }), (S, a, i) => ids(S, a, i, 'Get-ADGroupMember', W.group).flatMap((g) => { W.log(S.L, 'members', { g: g.name }); const m = g.name === 'Utilisateurs du domaine' ? Object.keys(S.L.ad.users) : a.Recursive ? W.allMembers(S.L, g.name) : g.m; return m.map((x) => pobj(S, x)); }));
const memb = (cmd, f) => (S, a, i) => { const [g] = ids(S, a, i, cmd, W.group); for (const m of arr(a.Members)) { const k = m && m.$id ? m.$id : cell(m); if (!W.user(S.L, k) && !W.group(S.L, k) && !W.comp(S.L, k)) noId(S, cmd, k); run(cmd, f(S.L, g.name, k), W.groupDn(g)); } return []; };
def('Add-ADGroupMember', 'Identity* Members*', AD({ pos: ['Identity', 'Members'] }), memb('Add-ADGroupMember', W.op.addMember));
def('Remove-ADGroupMember', 'Identity* Members*', AD({ pos: ['Identity', 'Members'], confirm: (S, a) => onT('Set', firstDn(S, a, [], W.group, W.groupDn) || cell(a.Identity)) }), memb('Remove-ADGroupMember', W.op.delMember));
def('Get-ADPrincipalGroupMembership', 'Identity*', AD({ pos: ['Identity'], pipe: true }), (S, a, i) => ids(S, a, i, 'Get-ADPrincipalGroupMembership', (L, x) => W.user(L, x) || W.group(L, x)).flatMap((u) => { const id = u.sam || u.name; W.log(S.L, 'memberof', { u: id }); return (u.sam ? [W.group(S.L, 'Utilisateurs du domaine')] : []).concat(W.directGroups(S.L, id)).map((g) => { const o = { distinguishedName: W.groupDn(g), GroupCategory: g.cat, GroupScope: g.scope, name: g.name, objectClass: 'group', SamAccountName: g.name, SID: W.sid(g) }; return O('ADPrincipalGroup', o, LST(...Object.keys(o)), { $id: g.name }); }); }));
def('Move-ADObject', 'Identity* TargetPath*', AD({ pos: ['Identity', 'TargetPath'], pipe: true }), (S, a, i) => {
  const c = 'Move-ADObject'; domain(S, c); for (const x of a.Identity != null ? arr(a.Identity) : i) { const s = x && x.$id ? x.$id : cell(x); if (!(x && x.$id) && !/^(CN|OU)=/i.test(s)) notFound(c, s, 'Impossible de trouver un objet avec l’identité : «' + s + '» sous : «' + S.L.dom.dn + '».', 'ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADIdentityNotFoundException,' + c, 'Move-ADObject veut le chemin complet de l’objet. Le plus simple : Get-ADUser ' + s + ' | Move-ADObject -TargetPath "OU=…"'); if (!W.objects(S.L).some((o) => o.id === W.cnToSam(S.L, s))) noId(S, c, s); run(c, W.op.move(S.L, s, cell(a.TargetPath)), W.container(S.L, cell(a.TargetPath)) ? s : cell(a.TargetPath)); }
  return [];
});
def('Get-ADDomain', 'Identity', AD({ pos: ['Identity'] }), (S) => { domain(S, 'Get-ADDomain'); const d = S.L.dom, dc = low(d.dcs[0]) + '.' + d.dns; W.log(S.L, 'getdomain', {}); const o = { ComputersContainer: 'CN=Computers,' + d.dn, DistinguishedName: d.dn, DNSRoot: d.dns, DomainControllersContainer: 'OU=Domain Controllers,' + d.dn, DomainMode: 'Windows2025Domain', Forest: d.dns, InfrastructureMaster: dc, Name: d.dns.split('.')[0], NetBIOSName: d.nb, ObjectClass: 'domainDNS', PDCEmulator: dc, RIDMaster: dc, UsersContainer: 'CN=Users,' + d.dn }; return [O('ADDomain', o, LST(...Object.keys(o)))]; });
def('Get-ADDomainController', 'Identity Filter', AD({ pos: ['Identity'] }), (S) => { domain(S, 'Get-ADDomainController'); return S.L.dom.dcs.map((h) => { const o = { Domain: S.L.dom.dns, Forest: S.L.dom.dns, HostName: low(h) + '.' + S.L.dom.dns, IPv4Address: W.info(h).ip, IsGlobalCatalog: true, IsReadOnly: false, Name: h, OperatingSystem: W.info(h).os, Site: 'Default-First-Site-Name' }; return O('ADDomainController', o, LST(...Object.keys(o))); }); });
def('Get-ADDefaultDomainPasswordPolicy', 'Identity', AD({ pos: ['Identity'] }), (S) => { domain(S, 'Get-ADDefaultDomainPasswordPolicy'); const o = { ComplexityEnabled: true, DistinguishedName: S.L.dom.dn, LockoutDuration: '00:30:00', LockoutObservationWindow: '00:30:00', LockoutThreshold: W.POLICY.lock, MaxPasswordAge: '00:00:00', MinPasswordAge: '1.00:00:00', MinPasswordLength: W.POLICY.min, objectClass: ['domainDNS'], PasswordHistoryCount: W.POLICY.history, ReversibleEncryptionEnabled: false }; return [O('ADDefaultDomainPasswordPolicy', o, LST(...Object.keys(o)))]; });

// ================================================================ rôles, domaine d'essai, réseau
def('Get-WindowsFeature', 'Name', M('ServerManager', { pos: ['Name'] }), (S, a) => { const h = here(S), on = (f) => W.feat(S.L, h, f) || (same(f, 'RSAT-AD-Tools') && W.feat(S.L, h, 'RSAT-AD-PowerShell')); let r = W.FEATURES; if (a.Name) r = r.filter((f) => arr(a.Name).some((n) => wild(f[0], cell(n)))); if (W.info(h).kind === 'pc' || h === 'PC-ADMIN') fail('La cible de l’applet de commande spécifiée ne peut pas être un système d’exploitation client Windows.', 'DeviceError: (localhost:String) [Get-WindowsFeature], Exception', 'WindowsClient_NotSupported', 'Les rôles s’installent sur un serveur.'); return [FMT(['', T2('Display Name', 58) + T2('Name', 25) + 'Install State', T2('------------', 58) + T2('----', 25) + '-------------', ...r.map((f) => T2('    '.repeat(f[2]) + '[' + (on(f[0]) ? 'X' : ' ') + '] ' + f[1], 58) + T2(f[0], 25) + (on(f[0]) ? 'Installed' : 'Available').padStart(13)), ''])]; });
def('Install-WindowsFeature', 'Name* IncludeManagementTools? IncludeAllSubFeature? Restart?', M('ServerManager', { pos: ['Name'] }), (S, a) => {
  const h = here(S), c = 'Install-WindowsFeature', done = []; if (!isAdm(S)) fail('Vous ne disposez pas des droits d’utilisateur adéquats pour apporter des modifications à l’ordinateur cible.', 'PermissionDenied: (localhost:String) [' + c + '], Exception', 'DISMAPI_Error__Cbs_Access_Denied');
  for (const n of arr(a.Name).map(cell)) { const f = W.FEATURES.find((x) => same(x[0], n)); if (!f) fail('ArgumentNotValid : le nom de rôle, de service de rôle ou de fonctionnalité n’est pas valide : « ' + n + ' ». Le nom est introuvable.', 'InvalidArgument: (' + n + ':String) [' + c + '], Exception', 'NameDoesNotExist', 'Get-WindowsFeature liste les noms exacts, dans la colonne Name.'); const more = [f[0]]; if (a.IncludeManagementTools && f[0] === 'AD-Domain-Services') more.push('GPMC', 'RSAT-AD-Tools', 'RSAT-AD-PowerShell', 'RSAT-ADDS'); for (const x of more) if (!W.feat(S.L, h, x)) { S.L.feat[h].push(x); done.push(W.FEATURES.find((y) => y[0] === x)[1]); } }
  W.log(S.L, 'feature', { h }); return [O('FeatureResult', { Success: true, 'Restart Needed': 'No', 'Exit Code': done.length ? 'Success' : 'NoChangeNeeded', 'Feature Result': '{' + done.join(', ') + '}' }, T('Success', 'Restart Needed', 'Exit Code', 'Feature Result'))];
}); alias('Add-WindowsFeature', 'Install-WindowsFeature');
def('Install-ADDSForest', 'DomainName* DomainNetbiosName InstallDns? SafeModeAdministratorPassword NoRebootOnCompletion? Force?', M('ADDSDeployment', { pos: ['DomainName'] }), (S, a) => {
  const c = 'Install-ADDSForest', L = S.L, h = here(S), dns = low(cell(a.DomainName));
  if (!W.feat(L, h, 'AD-Domain-Services')) fail('Le terme «' + c + '» n’est pas reconnu comme nom d’applet de commande, fonction, fichier de script ou programme exécutable. Vérifiez l’orthographe du nom, ou si un chemin d’accès existe, vérifiez que le chemin d’accès est correct et réessayez.', 'ObjectNotFound: (' + c + ':String) [], CommandNotFoundException', 'CommandNotFoundException', 'Cette commande arrive avec le rôle : Install-WindowsFeature AD-Domain-Services -IncludeManagementTools.');
  if (L.dom) fail('La vérification des conditions préalables à la promotion du contrôleur de domaine a échoué. Ce serveur est déjà un contrôleur de domaine.', 'NotSpecified: (:) [' + c + '], TestFailedException', 'Test.VerifyUserCredentialPermissions.DCPromo.General.77');
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(dns)) fail('La vérification de l’argument DomainName a échoué. « ' + dns + ' » n’est pas un nom de domaine DNS complet valide.', 'InvalidArgument: (:) [' + c + '], ParameterBindingValidationException', 'DomainName', 'Un nom de domaine a au moins deux parties séparées par un point : labo.aurora-sport.fr');
  const nb = (a.DomainNetbiosName ? cell(a.DomainNetbiosName) : dns.split('.')[0]).toUpperCase().slice(0, 15);
  const go = (pw) => { const e = W.pwKinds(pw) < 3 || pw.length < 8; if (e) fail('Le mot de passe SafeModeAdministratorPassword ne respecte pas les critères de complexité.', 'InvalidArgument: (:) [' + c + '], ParameterBindingValidationException', 'SafeMode', 'Mélange minuscules, majuscules, chiffres et signes.'); const end = () => { W.promote(L, h, dns, nb, pw); L.clock += 300; return ['AVERTISSEMENT : Il est impossible de créer une délégation pour ce serveur DNS car la zone parente faisant autorité est introuvable ou elle n’exécute pas le serveur DNS Windows.', '', O('ADDSResult', { Message: 'Opération réussie', Context: 'DCPromo.General.3', RebootRequired: false, Status: 'Success' }, T('Message', 'Context', 'RebootRequired', 'Status')), '[Uptime] Le serveur redémarre. La session se rouvre au nom de ' + nb + '\\Administrateur : le domaine ' + dns + ' existe.']; }; if (a.Force) return end(); throw new Ask(['', 'Le serveur cible sera configuré en tant que contrôleur de domaine et redémarré au terme de cette opération.', 'Voulez-vous continuer cette opération ?'], '[O] Oui  [T] Oui pour tout  [N] Non  [U] Non pour tout  [S] Suspendre  [?] Aide (la valeur par défaut est « O ») : ', (v) => (/^(|o|t|oui)$/i.test(v.trim()) ? end() : [])); };
  if (a.SafeModeAdministratorPassword != null) return go(secure(a.SafeModeAdministratorPassword, c, 'SafeModeAdministratorPassword'));
  throw new Ask([], 'SafeModeAdministratorPassword : ', (p) => { throw new Ask([], 'Confirmer SafeModeAdministratorPassword : ', (q) => { if (p !== q) fail('Les mots de passe ne correspondent pas.', 'InvalidArgument: (:) [' + c + '], Exception', 'PasswordMismatch', 'Relance la commande et tape deux fois le même mot de passe.'); return go(p); }, true); }, true);
});
def('Add-Computer', 'DomainName* Credential NewName OUPath Restart? Force?', { pos: ['DomainName'], mod: FSM }, (S, a) => {
  const c = 'Add-Computer', pc = here(S), dns = cell(a.DomainName), L = S.L, no = (m, tip) => fail('L’ordinateur « ' + pc + ' » n’a pas pu joindre le domaine « ' + dns + ' » à partir de son groupe de travail actuel « WORKGROUP » avec le message d’erreur suivant : ' + m, 'OperationStopped: (' + pc + ':String) [' + c + '], InvalidOperationException', 'FailToJoinDomainFromWorkgroup,Microsoft.PowerShell.Commands.AddComputerCommand', tip);
  if (L.ad.comps[pc]) no('Cet ordinateur est déjà membre du domaine.', 'Rien à refaire.');
  const go = (cred) => { const e = W.join_(L, pc, dns, cred); if (e === 'nodom') no('Le domaine spécifié n’existe pas ou n’a pas pu être contacté.', L.dom ? 'Le poste ne trouve pas le domaine. Quel serveur DNS utilise-t-il ? Get-DnsClientServerAddress le dit : ce doit être le contrôleur de domaine.' : 'Aucun domaine n’existe encore : crée-le d’abord sur SRV-LABO01.'); if (e) no('Le nom d’utilisateur ou le mot de passe est incorrect.', 'Utilise l’administrateur du domaine d’essai. Son mot de passe est dans la fiche du labo.'); return a.Restart ? ['[Uptime] ' + pc + ' redémarre. Il appartient maintenant au domaine ' + L.dom.dns + '.'] : ['AVERTISSEMENT : Les modifications seront prises en compte après le redémarrage de l’ordinateur ' + pc + '.']; };
  if (a.Credential && a.Credential.$cred) return go(a.Credential.$cred); const u = cell(a.Credential || ''); if (!u) no('Accès refusé.', 'Donne un compte du domaine qui a le droit d’ajouter un poste : -Credential LABO\\Administrateur');
  throw new Ask([], 'Mot de passe de l’utilisateur ' + u + ' : ', (p) => go({ u, p }), true);
});
def('Restart-Computer', 'ComputerName Force?', { pos: ['ComputerName'], mod: FSM }, (S) => ['[Uptime] ' + here(S) + ' redémarre, puis la session se rouvre.']);
const ipcfg = (S) => { const h = here(S); return { h, ip: W.info(h).ip, dns: (S.L.nic[h] || { dns: [] }).dns }; };
def('Get-NetIPAddress', 'AddressFamily InterfaceAlias', M('NetTCPIP'), (S) => { const c = ipcfg(S); return [O('NetIPAddress', { IPAddress: c.ip, InterfaceAlias: 'Ethernet', AddressFamily: 'IPv4', PrefixLength: 24, PrefixOrigin: 'Manual', AddressState: 'Preferred' }, LST('IPAddress', 'InterfaceAlias', 'AddressFamily', 'PrefixLength', 'PrefixOrigin', 'AddressState'))]; });
def('Get-DnsClientServerAddress', 'InterfaceAlias AddressFamily', M('DnsClient', { pos: ['InterfaceAlias'] }), (S) => [O('DnsClientServerAddress', { InterfaceAlias: 'Ethernet', InterfaceIndex: 7, AddressFamily: 'IPv4', ServerAddresses: ipcfg(S).dns.slice() }, T('InterfaceAlias', 'InterfaceIndex', 'AddressFamily', 'ServerAddresses'))]);
def('Set-DnsClientServerAddress', 'InterfaceAlias* ServerAddresses', M('DnsClient', { pos: ['InterfaceAlias'] }), (S, a) => { const c = 'Set-DnsClientServerAddress'; if (!same(cell(a.InterfaceAlias), 'Ethernet')) notFound(c, cell(a.InterfaceAlias), 'Aucun objet MSFT_DNSClientServerAddress trouvé avec la propriété « InterfaceAlias » égale à « ' + cell(a.InterfaceAlias) + ' ».', 'CmdletizationQuery_NotFound_InterfaceAlias,' + c, 'La carte réseau s’appelle Ethernet ici.'); if (!isAdm(S)) fail('Accès refusé.', 'PermissionDenied: (:) [' + c + '], CimException', 'Windows System Error 5,' + c); const l = arr(a.ServerAddresses).map(cell); if (!l.length || !l.every((x) => /^(\d{1,3}\.){3}\d{1,3}$/.test(x))) fail('Paramètre non valide ServerAddresses.', 'InvalidArgument: (:) [' + c + '], CimException', 'Windows System Error 87,' + c); S.L.nic[here(S)].dns = l; W.log(S.L, 'dns', { h: here(S) }); return []; });
def('Resolve-DnsName', 'Name* Type Server', M('DnsClient', { pos: ['Name'] }), (S, a) => { const n = cell(a.Name), ip = W.resolveName(S.L, here(S), n); if (!ip) fail(n + ' : Le nom DNS n’existe pas', 'ResourceUnavailable: (' + n + ':String) [Resolve-DnsName], Win32Exception', 'DNS_ERROR_RCODE_NAME_ERROR,Microsoft.DnsClient.Commands.ResolveDnsName', S.L.dom ? 'Ce poste interroge ' + ipcfg(S).dns.join(', ') + '. Ce serveur DNS connaît-il le domaine ?' : ''); return [O('DnsRecord_A', { Name: n, Type: 'A', TTL: 600, Section: 'Answer', IPAddress: ip }, T('Name', 'Type', 'TTL', 'Section', 'IPAddress'))]; });
def('Test-Connection', 'ComputerName* Count Quiet?', { pos: ['ComputerName'], mod: FSM }, (S, a) => { const n = cell(a.ComputerName), ip = W.byIp(n) ? n : W.resolveName(S.L, here(S), n); if (a.Quiet) return [!!ip]; if (!ip) fail('Le test de la connexion à l’ordinateur « ' + n + ' » a échoué : Hôte inconnu', 'ResourceUnavailable: (' + n + ':String) [Test-Connection], PingException', 'TestConnectionException,Microsoft.PowerShell.Commands.TestConnectionCommand'); return Array.from({ length: Math.min(+a.Count || 4, 8) }, () => O('Win32_PingStatus', { Source: here(S), Destination: n, IPV4Address: ip, Bytes: 32, 'Time(ms)': 0 }, T('Source', 'Destination', 'IPV4Address', 'Bytes', 'Time(ms)'))); });

// ================================================================ SmbShare et Get-Acl
const hostArg = (S, a, cmd) => { const h = a.CimSession ? W.host(cell(a.CimSession)) : here(S); if (!h) fail('Le client WinRM ne peut pas traiter la demande, car le nom du serveur ne peut pas être résolu.', 'ConnectionError: (' + cell(a.CimSession) + ':String) [' + cmd + '], CimException', 'HRESULT 0x80338000,' + cmd); if (!isAdm(S)) fail('Accès refusé.', 'PermissionDenied: (MSFT_SMBShare:ROOT/Microsoft/Windows/SMB/MSFT_SMBShare) [' + cmd + '], CimException', 'Windows System Error 5,' + cmd, 'Les partages s’administrent avec ton compte d’administration, depuis PC-ADMIN.'); return h; };
const noShare = (cmd, n) => notFound(cmd, n, 'Aucun objet MSFT_SMBShare trouvé avec la propriété « Name » égale à « ' + n + ' ». Vérifiez la valeur de la propriété et réessayez.', 'CmdletizationQuery_NotFound_Name,' + cmd, S_TIP);
const S_TIP = 'Get-SmbShare liste les partages de la machine où tu te trouves. Es-tu bien sur SRV-FICHIERS01 ?';
W.DEFSH = [['ADMIN$', 'C:\\WINDOWS', 'Administration à distance'], ['C$', 'C:\\', 'Partage par défaut'], ['IPC$', '', 'IPC distant']];
const shObj = (h, n, s) => O('SmbShare', { Name: n, ScopeName: '*', Path: s.path, Description: s.desc }, T('Name', 'ScopeName', 'Path', 'Description'), { $hidden: { FolderEnumerationMode: s.abe ? 'AccessBased' : 'Unrestricted', ShareState: 'Online', EncryptData: false }, $id: n });
def('Get-SmbShare', 'Name CimSession', SMB({ pos: ['Name'] }), (S, a) => { const h = hostArg(S, a, 'Get-SmbShare'), fs = S.L.fs[h], r = W.DEFSH.concat(fs ? [['D$', 'D:\\', 'Partage par défaut']] : []).map((x) => shObj(h, x[0], { path: x[1], desc: x[2] })).concat(fs ? Object.keys(fs.shares).map((n) => shObj(h, n, fs.shares[n])) : []).sort((x, y) => x.Name.localeCompare(y.Name)); if (!a.Name) return r; const f = r.filter((x) => arr(a.Name).some((n) => wild(x.Name, cell(n)))); if (!f.length) noShare('Get-SmbShare', cell(a.Name)); return f; });
const RIGHT = (v, cmd) => pick(v, ['Full', 'Change', 'Read', 'Custom'], cmd, 'AccessRight');
const smb = (S, cmd, e, n) => { if (!e) return; if (e === 'noshare') noShare(cmd, n); const x = W.ERR[e]; fail(x[0], x[1] + ': (MSFT_SMBShare:ROOT/Microsoft/Windows/SMB/MSFT_SMBShare) [' + cmd + '], CimException', x[2] + ',' + cmd, x[3]); };
def('New-SmbShare', 'Name* Path* Description FullAccess ChangeAccess ReadAccess NoAccess FolderEnumerationMode CachingMode CimSession', SMB({ pos: ['Name', 'Path'] }), (S, a) => { const c = 'New-SmbShare', h = hostArg(S, a, c), acc = []; for (const [k, r, t] of [['FullAccess', 'Full'], ['ChangeAccess', 'Change'], ['ReadAccess', 'Read'], ['NoAccess', 'Full', 'D']]) for (const x of arr(a[k])) acc.push([cell(x), r, t]); smb(S, c, W.op.newShare(S.L, h, { name: cell(a.Name), path: W.normPath(cell(a.Path)), desc: cell(a.Description || ''), abe: same(cell(a.FolderEnumerationMode || ''), 'AccessBased'), acc }), cell(a.Name)); return [shObj(h, cell(a.Name), S.L.fs[h].shares[cell(a.Name)])]; });
def('Set-SmbShare', 'Name* FolderEnumerationMode Description CimSession Force?', SMB({ pos: ['Name'], confirm: (S, a) => onT('Modify', '*,' + cell(a.Name)) }), (S, a) => { const c = 'Set-SmbShare', f = {}; if (a.FolderEnumerationMode) f.abe = pick(a.FolderEnumerationMode, ['AccessBased', 'Unrestricted'], c, 'FolderEnumerationMode') === 'AccessBased'; if (a.Description != null) f.desc = cell(a.Description); smb(S, c, W.op.setShare(S.L, hostArg(S, a, c), cell(a.Name), f), cell(a.Name)); return []; });
def('Remove-SmbShare', 'Name* CimSession Force?', SMB({ pos: ['Name'], confirm: (S, a) => onT('Remove-Share', '*,' + cell(a.Name)) }), (S, a) => { smb(S, 'Remove-SmbShare', W.op.delShare(S.L, hostArg(S, a, 'Remove-SmbShare'), cell(a.Name)), cell(a.Name)); return []; });
const accRows = (S, h, n) => { const s = W.share(S.L, h, n); if (!s) noShare('Get-SmbShareAccess', n); return s.acc.map((x) => O('SmbShareAccess', { Name: s.name, ScopeName: '*', AccountName: W.qual(S.L, x.p), AccessControlType: x.t === 'D' ? 'Deny' : 'Allow', AccessRight: x.r }, T('Name', 'ScopeName', 'AccountName', 'AccessControlType', 'AccessRight'))); };
def('Get-SmbShareAccess', 'Name* CimSession', SMB({ pos: ['Name'], pipe: true }), (S, a, i) => { const h = hostArg(S, a, 'Get-SmbShareAccess'); return (a.Name != null ? arr(a.Name) : i.map((x) => x.Name)).flatMap((n) => accRows(S, h, cell(n))); });
def('Grant-SmbShareAccess', 'Name* AccountName* AccessRight* CimSession Force?', SMB({ pos: ['Name'], confirm: (S, a) => onT('Grant-Access', '*,' + cell(a.Name)) }), (S, a) => { const c = 'Grant-SmbShareAccess', h = hostArg(S, a, c), r = RIGHT(a.AccessRight, c); for (const x of arr(a.AccountName)) smb(S, c, W.op.shareGrant(S.L, h, cell(a.Name), cell(x), r), cell(a.Name)); return accRows(S, h, cell(a.Name)); });
def('Revoke-SmbShareAccess', 'Name* AccountName* CimSession Force?', SMB({ pos: ['Name'], confirm: (S, a) => onT('Revoke-Access', '*,' + cell(a.Name)) }), (S, a) => { const c = 'Revoke-SmbShareAccess', h = hostArg(S, a, c); for (const x of arr(a.AccountName)) smb(S, c, W.op.shareRevoke(S.L, h, cell(a.Name), cell(x)), cell(a.Name)); return accRows(S, h, cell(a.Name)); });
def('Get-Acl', 'Path', { pos: ['Path'], mod: 'Microsoft.PowerShell.Security' }, (S, a) => {
  const loc = locate(S, cell(a.Path || S.cwd)), l = loc && W.acl(loc.fs, loc.p); if (!l) NOPATH('Get-Acl', absPath(S, cell(a.Path || S.cwd))); if (loc.net && !W.net(S.L, token(S) || {}, loc.net, 'list').ok) DENY('Get-Acl', loc.net);
  W.log(S.L, 'readacl', { p: loc.p }); const rows = l.map((x) => O('FileSystemAccessRule', { FileSystemRights: W.PSR[W.maskName(x.m)], AccessControlType: x.t === 'D' ? 'Deny' : 'Allow', IdentityReference: W.qual(S.L, x.p), IsInherited: !!x.inh, InheritanceFlags: x.kids ? 'ContainerInherit, ObjectInherit' : 'None', PropagationFlags: x.me ? 'None' : 'InheritOnly' }, LST('FileSystemRights', 'AccessControlType', 'IdentityReference', 'IsInherited', 'InheritanceFlags', 'PropagationFlags')));
  const dir = loc.fs.dirs[W.dirKey(loc.fs, loc.p)] || { owner: 'Administrateurs' }; return [O('DirectorySecurity', { Path: W.base(loc.p) || loc.p, Owner: W.qual(S.L, dir.owner), Access: rows }, { t: 'acl', c: ['Path', 'Owner', 'Access'] }, { $hidden: { AreAccessRulesProtected: !!dir.prot } })];
});
function locate(S, p) { const abs = absPath(S, p), u = W.unc(abs); if (u) { const h = W.host(u.srv), s = h && u.share && W.share(S.L, h, u.share); return s ? { fs: S.L.fs[h], h, p: u.sub ? W.join(s.path, u.sub) : s.path, net: abs } : null; } const fs = S.L.fs[here(S)]; return fs ? { fs, h: here(S), p: abs } : null; }

// ================================================================ commandes classiques (définies dans sim.js)
const NATIVE = {};
W.installNatives({ NATIVE, here, locate, me, token, isAdm, Ask, ipcfg });

// ================================================================ aide et complétion
const HELPEX = {
  'Get-ADUser': ['Get-ADUser claire.dubois', 'Get-ADUser claire.dubois -Properties Title, Office', 'Get-ADUser -Filter \'Name -like "*dubois*"\'', 'Get-ADUser -Filter * -SearchBase "OU=Boutique,OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local"'],
  'New-ADUser': ['$mdp = Read-Host "Mot de passe provisoire" -AsSecureString', 'New-ADUser -Name "Maud Perrin" -GivenName Maud -Surname Perrin -SamAccountName maud.perrin -UserPrincipalName maud.perrin@aurora.local -Path "OU=Compta,OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local" -AccountPassword $mdp -ChangePasswordAtLogon $true -Enabled $true'],
  'Set-ADUser': ['Set-ADUser claire.dubois -Office "2e étage" -OfficePhone 231', 'Set-ADUser claire.dubois -Manager gerard.blanc'], 'Set-ADAccountPassword': ['Set-ADAccountPassword ines.morel -Reset -NewPassword (Read-Host "Provisoire" -AsSecureString)'], 'Unlock-ADAccount': ['Unlock-ADAccount ines.morel'], 'Set-ADAccountExpiration': ['Set-ADAccountExpiration yanis.colin -DateTime 2027-03-27'],
  'Disable-ADAccount': ['Disable-ADAccount clara.besson'], 'Search-ADAccount': ['Search-ADAccount -LockedOut', 'Search-ADAccount -AccountInactive -TimeSpan 90.00:00:00 -UsersOnly', 'Search-ADAccount -PasswordNeverExpires'], 'Move-ADObject': ['Get-ADUser paul.rey | Move-ADObject -TargetPath "OU=Boutique,OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local"'],
  'New-ADGroup': ['New-ADGroup -Name GG-Boutique -GroupScope Global -Path "OU=Groupes,OU=Aurora,DC=aurora,DC=local"', 'New-ADGroup -Name DL-Boutique-M -GroupScope DomainLocal -Path "OU=Groupes,OU=Aurora,DC=aurora,DC=local"'], 'Add-ADGroupMember': ['Add-ADGroupMember GG-Boutique -Members paul.rey, sonia.pereira'], 'Remove-ADGroupMember': ['Remove-ADGroupMember GG-Boutique -Members paul.rey', 'Remove-ADGroupMember GG-Boutique -Members paul.rey -Confirm:$false'], 'Get-ADGroupMember': ['Get-ADGroupMember GG-Boutique | Select-Object name', 'Get-ADGroupMember DL-Boutique-M -Recursive | Select-Object name'], 'Get-ADPrincipalGroupMembership': ['Get-ADPrincipalGroupMembership paul.rey | Select-Object name'],
  'New-ADOrganizationalUnit': ['New-ADOrganizationalUnit -Name Formation -Path "OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local"'], 'Install-WindowsFeature': ['Install-WindowsFeature AD-Domain-Services -IncludeManagementTools'], 'Install-ADDSForest': ['Install-ADDSForest -DomainName labo.aurora-sport.fr -DomainNetbiosName LABO -InstallDns'], 'Add-Computer': ['Add-Computer -DomainName labo.aurora-sport.fr -Credential LABO\\Administrateur -Restart'], 'Set-DnsClientServerAddress': ['Set-DnsClientServerAddress -InterfaceAlias Ethernet -ServerAddresses 10.10.90.10'],
  'New-SmbShare': ['New-SmbShare -Name Boutique -Path D:\\Partages\\Boutique -ChangeAccess "Utilisateurs authentifiés"'], 'Grant-SmbShareAccess': ['Grant-SmbShareAccess Boutique -AccountName "Utilisateurs authentifiés" -AccessRight Change -Force'], 'Revoke-SmbShareAccess': ['Revoke-SmbShareAccess Boutique -AccountName "Tout le monde" -Force'], 'Set-SmbShare': ['Set-SmbShare Boutique -FolderEnumerationMode AccessBased -Force'], 'Get-Acl': ['(Get-Acl D:\\Partages\\Boutique).Access | Format-Table IdentityReference, FileSystemRights, IsInherited'], 'Enter-PSSession': ['Enter-PSSession SRV-FICHIERS01'], 'Set-Content': ['Set-Content Compte-rendu.txt "Fait : partage Boutique créé"'], 'Add-Content': ['Add-Content Compte-rendu.txt "Vérifié : Paul écrit, Thomas est refusé"'],
};
function syntax(c) {
  const ps = c.p.map((p) => (c.req.includes(p) ? '-' + p + ' <Object>' : '[-' + p + ' <Object>]')).concat(c.sw.map((s) => '[-' + s + ']'));
  const out = ['', 'NOM', '    ' + c.name, '', 'SYNTAXE', '    ' + c.name + ' ' + ps.join(' ') + ' [<CommonParameters>]']; if (HELPEX[c.name]) out.push('', 'EXEMPLES', ...HELPEX[c.name].map((e) => '    PS C:\\> ' + e)); out.push('', 'REMARQUES', '    Un paramètre entre crochets est facultatif. -WhatIf montre ce que ferait une commande qui supprime, sans la faire.', ''); return out;
}
const helpTopics = (miss) => (miss ? ['Get-Help : Get-Help n’a pas trouvé ' + miss + ' dans un fichier d’aide de cette session.', ''] : []).concat(['RUBRIQUE', '    Système d’aide de Windows PowerShell', '', '  Pour commencer :', '    Get-Command -Module ActiveDirectory      les commandes de l’annuaire', '    Get-Command -Module SmbShare             les commandes des partages', '    Get-Help New-ADUser -Examples            un exemple prêt à adapter', '', '  Touche Tab : complète une commande, un paramètre, un nom. Flèche haut : rappelle la commande précédente.', '']);
const NATOPT = { icacls: ['/inheritance:d', '/inheritance:r', '/inheritance:e', '/grant', '/grant:r', '/remove', '/deny'], whoami: ['/groups', '/user'], ipconfig: ['/all'], net: ['user', 'group', 'use', 'share', 'view'], runas: ['/user:'] };
function complete(S, line) {
  const L = S.L, open = /(["'])((?:(?!\1).)*)$/.exec(line), odd = open && (line.split(open[1]).length - 1) % 2 === 1, m = odd ? [0, open[2]] : /([^\s|;(,]*)$/.exec(line), pre = m[1], before = line.slice(0, line.length - pre.length - (odd ? 1 : 0));
  const seg = before.split(/[|;(]/).pop().trim().split(/\s+/).filter(Boolean), last = low(seg[seg.length - 1] || ''), c = seg.length ? lookup(seg[0]) : null; let o;
  const users = L.dom ? Object.keys(L.ad.users) : [], groups = L.dom ? Object.keys(L.ad.groups) : [], ous = L.dom ? W.containers(L).map((x) => x.dn) : [];
  const paths = () => { const u = W.unc(pre), rel = pre.slice(0, pre.lastIndexOf('\\') + 1); try { if (u && !u.share && !/\\$/.test(pre.slice(2))) return ['\\\\SRV-FICHIERS01']; if (u && !/\\.*\\/.test(pre.slice(2))) return W.net(L, token(S) || {}, '\\\\' + u.srv, 'list').shares.map((n) => '\\\\' + u.srv + '\\' + n); return childItems(S, absPath(S, rel || '.'), 'Get-ChildItem').map((x) => rel + x.Name); } catch (e) { return []; } };
  if (!seg.length) o = Object.values(CMDS).filter((x) => moduleOk(S, x.mod)).map((x) => x.name).concat(Object.keys(NATIVE));
  else if (/^-/.test(pre) && c) o = c.p.concat(c.sw).map((p) => '-' + p); else if (!c && /^\//.test(pre)) o = NATOPT[low(seg[0])] || [];
  else if (/^-(path|searchbase|targetpath)$/.test(last) && c && c.mod === 'ActiveDirectory') o = ous; else if (/^-(manager)$/.test(last)) o = users; else if (last === '-members') o = users.concat(groups);
  else if (last === '-groupscope') o = ['DomainLocal', 'Global', 'Universal']; else if (last === '-groupcategory') o = ['Security', 'Distribution']; else if (last === '-accessright') o = ['Full', 'Change', 'Read']; else if (last === '-folderenumerationmode') o = ['AccessBased', 'Unrestricted']; else if (last === '-module') o = ['ActiveDirectory', 'SmbShare'];
  else if (/^-(properties)$/.test(last)) o = Object.keys(UP).concat(['Manager', 'MemberOf']); else if (/^-(accountname|changeaccess|readaccess|fullaccess|noaccess)$/.test(last)) o = groups.concat(['Utilisateurs authentifiés', 'Tout le monde']);
  else if (/^-(computername|cimsession)$/.test(last) || (c && c.name === 'Enter-PSSession')) o = Object.keys(W.HOSTS).filter((h) => L.fs[h] || L.ad.comps[h]); else if (/^-(enabled|changepasswordatlogon|passwordneverexpires)$/.test(last)) o = ['$true', '$false'];
  else if (c && /^Get-Help$|^Get-Command$/.test(c.name)) o = Object.values(CMDS).map((x) => x.name); else if (c && c.mod === 'SmbShare' && last !== '-path') o = Object.keys((L.fs['SRV-FICHIERS01'] || { shares: {} }).shares);
  else if (c && c.mod === 'ActiveDirectory') o = /OrganizationalUnit/.test(c.name) ? ous : /Group/.test(c.name) && !/Principal/.test(c.name) ? groups : /Computer/.test(c.name) ? Object.keys(L.ad.comps) : users; else if (c && /WindowsFeature/.test(c.name)) o = W.FEATURES.map((f) => f[0]);
  else o = paths().concat(NATOPT[low(seg[0])] || []);
  const hit = [...new Set(o)].filter((x) => low(x).startsWith(low(pre))); if (!hit.length) return null; let com = hit[0]; while (com && !hit.every((x) => low(x).startsWith(low(com)))) com = com.slice(0, -1); if (com.length < pre.length) return null;
  const one = hit.length === 1, q = odd || (one && /[\s,]/.test(com) && !/^[-\/]/.test(com)); return before + (q ? '"' : '') + com + (q && one ? '"' : '') + (one && !/:$/.test(com) ? ' ' : '');
}

// ================================================================ schéma de la mission
const POS = { 'SRV-AD01': [130, 70], 'SRV-FICHIERS01': [630, 70], 'PC-ADMIN': [130, 215], 'PC-SUPPORT': [295, 215], 'SRV-LABO01': [250, 80], 'PC-LABO01': [520, 200] };
function drawTopo(svg, lab, L, sel, RT, esc) {
  const tabs = Object.keys(lab.routers || {}), labo = tabs.includes('SRV-LABO01'), list = (labo ? ['SRV-LABO01', 'PC-LABO01'] : ['SRV-AD01', 'SRV-FICHIERS01']).concat(tabs.filter((t) => !/LABO|SRV-/.test(t))); let k = 0;
  const at = (n) => (labo && n === 'PC-SUPPORT' ? [110, 200] : POS[n] || (POS[n] = null, [460 + 165 * k++, 215])), pts = {}; for (const n of list) pts[n] = at(n);
  const dc = pts[list[0]], line = (n, cls) => '<path class="dr-link ' + (cls || '') + '" d="M' + dc[0] + ' ' + dc[1] + ' L' + pts[n][0] + ' ' + pts[n][1] + '"/>';
  const box = (n) => { const on = tabs.includes(n), i = W.info(n), s = W.sess(L, n), srv = /^SRV/.test(n), j = labo && L.dom && (n === 'SRV-LABO01' || L.ad.comps[n]); return '<g class="dr-node' + (on ? ' on' : '') + (sel === n ? ' sel' : '') + (srv ? ' srv' : '') + '"' + (on ? ' data-r="' + esc(n) + '" tabindex="0" role="button" aria-label="Ouvrir le terminal de ' + esc(n) + '"' : '') + ' transform="translate(' + pts[n].join(',') + ')"><rect x="-76" y="-27" width="152" height="54" rx="8"/><text y="-6">' + esc(n) + '</text><text class="s" y="9">' + esc(srv ? (i.kind === 'dc' || (labo && L.dom) ? 'annuaire' : labo ? 'pas encore de domaine' : 'dossiers partagés') : s ? s.u : labo ? (j ? 'dans le domaine' : 'hors domaine') : '') + '</text><text class="s" y="21">' + esc(i.ip) + '</text></g>'; };
  svg.innerHTML = '<rect class="dr-zone" x="14" y="14" width="732" height="272" rx="14"/><text class="dr-zt" x="380" y="' + (labo ? 36 : 60) + '">' + esc(L.dom ? 'domaine ' + L.dom.dns : 'aucun domaine pour l’instant') + '</text>' + (labo ? (L.ad.comps['PC-LABO01'] ? line('PC-LABO01') : line('PC-LABO01', 'off')) : list.slice(1).map((n) => line(n)).join('')) + list.map(box).join('');
}

const HOMES = (u) => 'C:\\Users\\' + u;
const G2 = G.ENGINE = W.engine = {
  api: W, createLab: W.create, snapshot: W.snapshot, restore: W.restore,
  session(L, name) {
    L.R[name] = { out: [] }; const host = W.host(name) || 'PC-ADMIN', S = { L, name, host, vars: Object.create(null), code: 0, remote: null, pending: null, stack: [], as: null };
    const u = L.full ? 'Administrateur' : me(S); S.home = HOMES(u); S.cwd = ['alternant', 'adm-alternant', 'Administrateur'].includes(u) ? S.home + '\\Documents' : S.home;
    S.start = S.cwd; Object.defineProperty(S, 'env', { get: () => ({ COMPUTERNAME: here(S), USERNAME: me(S), USERDOMAIN: L.dom ? L.dom.nb : host, USERPROFILE: S.home }) }); return S;
  },
  exec, complete, prompt: (S) => (closed(S) ? S.host + ' - Nom d’utilisateur : ' : S.remote ? '[' + S.remote + ']: PS ' + S.cwd + '> ' : 'PS ' + S.cwd + '> '),
  noHelpKey: true, help: () => helpTopics().join('\n'),
  classify: (l) => (l.startsWith(TIP) ? 'dr-tip' : errorLines.has(l) || /^(Erreur de RUNAS|L’erreur système|\d{4}: )|: Accès refusé\.?$|^Paramètre non valide|: Le mappage entre/.test(l) ? 'err' : /correctement|^fichier traité|Opération réussie/.test(l) ? 'okk' : /^AVERTISSEMENT|^WhatIf/.test(l) ? 'pb' : /^\[Uptime\]/.test(l) ? 'sys' : null),
  tabInfo: (L, n) => { const s = W.sess(L, n); return { ok: true, label: L.full ? 'Administrateur' : s ? s.u : 'session fermée' }; },
  drawTopo, legend: '<span class="dr-leg">Les machines en couleur s’ouvrent d’un clic. Sous leur nom : le compte dont la session est ouverte.</span>',
  consoles: (L) => W.consoles(L),
};
W.exec = exec;
// Rejoue une solution, terminal par terminal
W.replay = (L, sol, order) => { for (const r of order || Object.keys(sol)) { const S = G2.session(L, r); for (const l of String(sol[r]).split('\n')) exec(S, l); } };
})(typeof window !== 'undefined' ? window : globalThis);

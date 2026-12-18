(function (G) {
'use strict';
// Interpréteur Windows PowerShell 5.1 des serveurs d'Aurora (installés en anglais, en-US) :
// lexer, liaison des paramètres, pipeline, mise en forme, cmdlets des rôles et commandes natives.
const W = G.WS;
const { low, same, need } = W;
const ROUTER = G.ROUTER_SVG;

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
function fmtGroup(rows) {
  const v = rows[0].$v;
  if (v && v.head) {
    const out = []; let cur = null, chunk = [];
    const flush = () => { if (chunk.length) { out.push('', '    ' + v.headLabel + ': ' + cur, ...table(chunk, v.c)); chunk = []; } };
    for (const r of rows) { const k = v.head(r); if (k !== cur) { flush(); cur = k; } chunk.push(r); }
    flush(); return out;
  }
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
const ts = (sec) => { if (sec == null) return ''; const d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; const p = (n) => String(n).padStart(2, '0'); return (d ? d + '.' : '') + p(h) + ':' + p(m) + ':' + p(s); };
const parseTs = (v) => { const m = /^(?:(\d+)\.)?(\d{1,2}):(\d{2}):(\d{2})$/.exec(String(v)); if (!m) return null; return (Number(m[1] || 0) * 86400) + Number(m[2]) * 3600 + Number(m[3]) * 60 + Number(m[4]); };
const yn = (v) => (v === true || /^(yes|true|1|\$true)$/i.test(String(v)) ? true : v === false || /^(no|false|0|\$false)$/i.test(String(v)) ? false : null);
const arr = (v) => (v == null ? [] : Array.isArray(v) ? v.flat() : [v]);
const sizeStr = (b) => (b >= W.GB ? (b / W.GB).toFixed(b % W.GB ? 2 : 0) + ' GB' : b >= W.MB ? Math.round(b / W.MB) + ' MB' : b + ' bytes');

// ---------------------------------------------------------------- erreurs
class PSError extends Error { constructor(msg, cat, id) { super(msg); this.cat = cat; this.id = id; } }
class Ask { constructor(lines, prompt, then, secret) { this.lines = lines; this.prompt = prompt; this.then = then; this.secret = secret; } }
const fail = (msg, cat, id) => { throw new PSError(msg, cat, id); };
const notFound = (cmd, what, msg, id) => fail(msg, 'ObjectNotFound: (' + what + ':String) [' + cmd + '], ' + (id ? id.split(',')[0] : 'ArgumentException'), id || 'ObjectNotFound,' + cmd);
const errorLines = new Set();
function errText(cmd, e, line, pos) {
  const msg = (cmd ? cmd + ' : ' : '') + e.message;
  const seg = line.slice(pos).split('|')[0].replace(/\s+$/, '');
  const lines = [msg, 'At line:1 char:' + (pos + 1), '+ ' + line, '+ ' + ' '.repeat(pos) + '~'.repeat(Math.max(1, Math.min(seg.length, line.length - pos))),
    '    + CategoryInfo          : ' + (e.cat || 'NotSpecified: (:) [' + (cmd || '') + '], Exception'),
    '    + FullyQualifiedErrorId : ' + (e.id || (cmd ? 'Exception,' + cmd : 'Exception')), ''];
  for (const l of lines) if (l) errorLines.add(l);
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
  fail('Missing closing \'' + close + '\' in statement block or type definition.', 'ParserError: (:) [], ParentContainsErrorRecordException', 'MissingEndCurlyBrace');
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
      for (;;) { if (j >= n) fail('The string is missing the terminator: \'.', 'ParserError: (:) [], ParentContainsErrorRecordException', 'TerminatorExpectedAtEndOfString'); if (src[j] === '\'') { if (src[j + 1] === '\'') { s += '\''; j += 2; continue; } break; } s += src[j++]; }
      t.push({ k: 'w', v: s, q: 1, at: i }); i = j + 1; continue;
    }
    if (c === '"') {
      let j = i + 1, s = '';
      for (;;) { if (j >= n) fail('The string is missing the terminator: ".', 'ParserError: (:) [], ParentContainsErrorRecordException', 'TerminatorExpectedAtEndOfString'); if (src[j] === '`') { s += src[j + 1] === 'n' ? '\n' : src[j + 1] === 't' ? '\t' : src[j + 1] || ''; j += 2; continue; } if (src[j] === '"') { if (src[j + 1] === '"') { s += '"'; j += 2; continue; } break; } s += src[j++]; }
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
// Modules et fonctionnalité qui les fournit (outils RSAT)
const MODS = { DnsServer: 'RSAT-DNS-Server', DhcpServer: 'RSAT-DHCP', GroupPolicy: 'GPMC', FileServerResourceManager: 'RSAT-FSRM-Mgmt', DFSN: 'RSAT-DFS-Mgmt-Con', DFSR: 'RSAT-DFS-Mgmt-Con', UpdateServices: 'UpdateServices-RSAT', ActiveDirectory: 'AD-Domain-Services' };
function moduleOk(S, mod) { const f = MODS[mod]; return !f || W.feature(S.L, here(S), f); }
const here = (S) => S.remote || S.host;
function resolveParam(c, given) {
  const all = c.p.concat(c.sw, COMMON_SW, COMMON_V, Object.keys(c.alias));
  const exact = all.find((x) => same(x, given));
  if (exact) return c.alias[exact] || exact;
  const pre = [...new Set(all.filter((x) => low(x).startsWith(low(given))).map((x) => c.alias[x] || x))];
  if (pre.length === 1) return pre[0];
  if (pre.length > 1) fail('Parameter cannot be processed because the parameter name \'' + given + '\' is ambiguous. Possible matches include: ' + pre.map((x) => '-' + x).join(' ') + '.', 'InvalidArgument: (:) [' + c.name + '], ParameterBindingException', 'AmbiguousParameter,' + c.name);
  fail('A parameter cannot be found that matches parameter name \'' + given + '\'.', 'InvalidArgument: (:) [' + c.name + '], ParameterBindingException', 'NamedParameterNotFound,' + c.name);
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
      if (!toks[i + 1]) fail('Missing an argument for parameter \'' + name + '\'. Specify a parameter of type \'System.String\' and try again.', 'InvalidArgument: (:) [' + c.name + '], ParameterBindingException', 'MissingArgument,' + c.name);
      const [v, j] = gather(S, toks, i + 1, ctx); a[name] = v; i = j; continue;
    }
    const [v, j] = gather(S, toks, i, ctx); pos.push(v); i = j;
  }
  if (c.raw) { a.$args = pos; return a; }
  const free = c.pos.filter((p) => !(p in a));
  pos.forEach((v, k) => {
    if (k >= free.length) fail('A positional parameter cannot be found that accepts argument \'' + cell(v) + '\'.', 'InvalidArgument: (:) [' + c.name + '], ParameterBindingException', 'PositionalParameterNotFound,' + c.name);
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
    if (!seg.length) fail('An empty pipe element is not allowed.', 'ParserError: (:) [], ParentContainsErrorRecordException', 'EmptyPipeElement');
    const f = seg[0];
    const isCmd = f.k === 'w' && !f.q && !f.eq && (lookup(f.v) || NATIVE[low(f.v).replace(/\.exe$/, '')] || /^[A-Za-z]+-[A-Za-z]+$/.test(f.v) || (k > 0));
    if (k === 0 && !isCmd) { const vals = []; for (let i = 0; i < seg.length;) { const [v, j] = gather(S, seg, i, ctx); vals.push(...arr(v)); i = j; } items = vals; return; }
    S.at = f.at || 0;
    items = command(S, seg, items, ctx);
  });
  if (dest) {
    if (dest[0].v === '2>') return items;
    const file = dest[1] ? cell(val(S, dest[1], ctx)) : '';
    need(file, 'Missing file specification after redirection operator.');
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
    if (!objs.length) fail('The property \'' + k + '\' cannot be found on this object. Verify that the property exists and can be set.', 'InvalidOperation: (:) [], RuntimeException', 'PropertyNotFound');
    for (const o of objs) {
      if (o && o.$set) o.$set(k, v);
      else if (isObj(o)) { const key = Object.keys(o).find((x) => same(x, k)); if (!key) fail('The property \'' + k + '\' cannot be found on this object. Verify that the property exists and can be set.', 'InvalidOperation: (:) [], RuntimeException', 'PropertyNotFound'); o[key] = v; }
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
    fail('The term \'' + name + '\' is not recognized as the name of a cmdlet, function, script file, or operable program. Check the spelling of the name, or if a path was included, verify that the path is correct and try again.', 'ObjectNotFound: (' + name + ':String) [], CommandNotFoundException', 'CommandNotFoundException');
  }
  S.errCmd = c.name;
  if (!moduleOk(S, c.mod)) {
    fail('The term \'' + name + '\' is not recognized as the name of a cmdlet, function, script file, or operable program. Check the spelling of the name, or if a path was included, verify that the path is correct and try again.', 'ObjectNotFound: (' + name + ':String) [], CommandNotFoundException', 'CommandNotFoundException');
  }
  const a = bind(S, c, seg.slice(1), ctx);
  for (const r of c.req) if (!(r in a) && !(c.pipe && input.length)) {
    const missing = c.req.filter((x) => !(x in a));
    return askMissing(S, c, seg, missing[0]);
  }
  const doIt = () => c.fn(S, a, input, ctx) || [];
  if (c.confirm && !a.Force && a.Confirm !== false && !a.WhatIf) {
    const target = c.confirm(S, a, input);
    if (target) throw new Ask(['', 'Confirm', 'Are you sure you want to perform this action?', target], '[Y] Yes  [A] Yes to All  [N] No  [L] No to All  [S] Suspend  [?] Help (default is "Y"): ', (ans) => (/^(|y|a|yes)$/i.test(ans.trim()) ? doIt() : []));
  }
  if (a.WhatIf && c.confirm) { const target = c.confirm(S, a, input); return ['What if: ' + (target || 'Performing the operation on target.').replace(/^Performing the operation/, 'Performing the operation')]; }
  return doIt();
}
function askMissing(S, c, seg, p) {
  throw new Ask(['cmdlet ' + c.name + ' at command pipeline position 1', 'Supply values for the following parameters:'], p + ': ', (ans) => {
    if (!ans.trim()) fail('Cannot bind argument to parameter \'' + p + '\' because it is an empty string.', 'InvalidData: (:) [' + c.name + '], ParameterBindingValidationException', 'ParameterArgumentValidationErrorEmptyStringNotAllowed,' + c.name);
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
  if (!src) return { out: '' };
  L.clock += 2 + (src.length % 9);
  if (S.remote && /^(exit|exit-pssession)$/i.test(src)) { S.remote = null; return { out: '' }; }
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

// ---------------------------------------------------------------- fichiers de la session
function absPath(S, p) {
  p = String(p).replace(/\//g, '\\');
  if (/^~/.test(p)) p = S.home + p.slice(1);
  if (/^\\\\|^[A-Za-z]:/.test(p)) return W.normPath(p);
  const parts = (S.cwd + '\\' + p).split('\\'), out = [];
  for (const x of parts) { if (x === '..') out.pop(); else if (x && x !== '.') out.push(x); }
  return W.normPath(out.join('\\'));
}
function writeFile(S, p, text, append) {
  const k = here(S) + '|' + low(absPath(S, p));
  S.L.files[k] = (append ? S.L.files[k] || '' : '') + text;
  W.log(S.L, 'file', { host: here(S), path: absPath(S, p) });
}
const fileText = (S, p) => S.L.files[here(S) + '|' + low(absPath(S, p))];
function dirExists(S, p) {
  const a = absPath(S, p), h = here(S), fs = W.fs(S.L, h);
  if (fs && W.dirKey(fs, a)) return true;
  if (/^C:\\(Users\\adm-ql01(\\Documents|\\Desktop)?|Windows|Windows\\PolicyDefinitions|Program Files|Temp)?\\?$/i.test(a)) return true;
  return (S.L.dirs || []).some((d) => d.host === h && same(d.path, a));
}

// ---------------------------------------------------------------- cibles distantes
function target(S, a, key = 'ComputerName') {
  let v = a[key] ?? a.CimSession ?? a.Server ?? null;
  if (Array.isArray(v)) v = v[0];
  if (v == null) return here(S);
  const h = W.host(cell(v));
  if (!h) fail('The WinRM client cannot process the request because the server name cannot be resolved.', 'ConnectionError: (' + cell(v) + ':String) [], CimException', 'HRESULT 0x80338000');
  return h;
}
const targets = (S, a, key = 'ComputerName') => arr(a[key] ?? a.CimSession).map((x) => W.host(cell(x)) || fail('The WinRM client cannot process the request because the server name cannot be resolved.', 'ConnectionError: (' + cell(x) + ':String) [], CimException', 'HRESULT 0x80338000'));
const roleOk = (S, h, feat, cmd, what) => { if (!W.feature(S.L, h, feat)) fail('Failed to ' + what + ' on server ' + h + '.', 'ResourceUnavailable: (' + h + ':root/Microsoft/...) [' + cmd + '], CimException', 'WIN32 1722,' + cmd); };

// ================================================================ cmdlets : base
const M = (mod) => ({ mod });
def('Get-Command', 'Name Module', { pos: ['Name'] }, (S, a) => {
  let list = Object.values(CMDS).filter((c) => moduleOk(S, c.mod));
  if (a.Module) list = list.filter((c) => arr(a.Module).some((m) => wild(c.mod, cell(m))));
  if (a.Name) list = list.filter((c) => arr(a.Name).some((n) => wild(c.name, cell(n))));
  if (a.Name && !list.length) notFound('Get-Command', cell(a.Name), 'The term \'' + cell(a.Name) + '\' is not recognized as the name of a cmdlet, function, script file, or operable program.', 'CommandNotFoundException,Microsoft.PowerShell.Commands.GetCommandCommand');
  return list.sort((x, y) => x.name.localeCompare(y.name)).map((c) => O('CommandInfo', { CommandType: c.mod === 'Microsoft.PowerShell.Core' ? 'Cmdlet' : c.cim ? 'Function' : 'Cmdlet', Name: c.name, Version: c.mod === 'Microsoft.PowerShell.Core' ? '3.0.0.0' : '2.0.0.0', Source: c.mod === 'Microsoft.PowerShell.Core' ? 'Microsoft.PowerShell.Management' : c.mod }, T('CommandType', 'Name', 'Version', 'Source')));
});
def('Get-Help', 'Name Examples? Full? Detailed? Online?', { pos: ['Name'] }, (S, a) => {
  if (!a.Name) return helpTopics();
  const c = lookup(cell(a.Name)); if (!c) return helpTopics(cell(a.Name));
  return syntax(c, a.Examples || a.Full || a.Detailed);
});
alias('help', 'Get-Help'); alias('man', 'Get-Help');
def('Get-Module', 'Name ListAvailable?', { pos: ['Name'] }, (S, a) => {
  const mods = [...new Set(Object.values(CMDS).map((c) => c.mod))].filter((m) => moduleOk(S, m) && m !== 'Microsoft.PowerShell.Core');
  return mods.filter((m) => !a.Name || wild(m, cell(a.Name))).sort().map((m) => O('PSModuleInfo', { ModuleType: m === 'GroupPolicy' || m === 'UpdateServices' ? 'Manifest' : 'Manifest', Version: m === 'UpdateServices' ? '2.0.0.0' : '2.0.0.0', Name: m, ExportedCommands: Object.values(CMDS).filter((c) => c.mod === m).slice(0, 4).map((c) => c.name).concat(['...']) }, T('ModuleType', 'Version', 'Name', 'ExportedCommands')));
});
def('Import-Module', 'Name*', { pos: ['Name'] }, (S, a) => {
  const n = cell(a.Name);
  if (!moduleOk(S, Object.keys(MODS).find((m) => same(m, n)) || n) || (!Object.values(CMDS).some((c) => same(c.mod, n)) && !/^(ServerManager|SmbShare|NetTCPIP|DnsClient|NetSecurity)$/i.test(n)))
    fail('The specified module \'' + n + '\' was not loaded because no valid module file was found in any module directory.', 'ResourceUnavailable: (' + n + ':String) [Import-Module], FileNotFoundException', 'Modules_ModuleNotFound,Microsoft.PowerShell.Commands.ImportModuleCommand');
  return [];
});
def('Clear-Host', '', {}, (S) => { S.clear = true; return []; }); alias('cls', 'Clear-Host'); alias('clear', 'Clear-Host');
def('Get-Date', 'Format', {}, (S, a) => [a.Format ? W.iso(W.date(S.L)) : (() => { const d = W.date(S.L); return ['Thursday', 'Friday', 'Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday'][Math.floor(S.L.clock / 86400) % 7] + ', December ' + d.getUTCDate() + ', 2026 ' + W.us(d).split(' ').slice(1).join(' '); })()]);
def('Write-Output', 'InputObject', { pos: ['InputObject'] }, (S, a) => arr(a.InputObject)); alias('echo', 'Write-Output');
def('Write-Host', 'Object ForegroundColor NoNewline?', { pos: ['Object'] }, (S, a) => [arr(a.Object).map(cell).join(' ')]);
def('Get-Location', '', {}, (S) => [O('PathInfo', { Path: S.cwd }, T('Path'))]); alias('pwd', 'Get-Location');
def('Set-Location', 'Path', { pos: ['Path'] }, (S, a) => {
  const p = absPath(S, a.Path == null ? S.home : cell(a.Path));
  if (!dirExists(S, p)) notFound('Set-Location', p, 'Cannot find path \'' + p + '\' because it does not exist.', 'PathNotFound,Microsoft.PowerShell.Commands.SetLocationCommand');
  S.cwd = p; return [];
}); alias('cd', 'Set-Location'); alias('sl', 'Set-Location');
def('Get-Credential', 'UserName Credential Message', { pos: ['Credential'] }, (S, a) => {
  const u = cell(a.UserName || a.Credential || 'AURORA\\adm-ql01');
  throw new Ask(['', 'Windows PowerShell credential request', 'Enter your credentials.'], 'Password for user ' + u + ': ', (pw) => {
    if (!pw) fail('Cannot bind parameter because the password is empty.', 'InvalidArgument: (:) [Get-Credential], ParameterBindingException', 'GetCredentialEmptyPassword');
    return [O('PSCredential', { UserName: u, Password: 'System.Security.SecureString' }, T('UserName', 'Password'), { $str: 'System.Management.Automation.PSCredential' })];
  }, true);
});
def('Get-History', '', {}, () => []);
def('Start-Sleep', 'Seconds Milliseconds', { pos: ['Seconds'] }, (S, a) => { W.tick(S.L, (Number(a.Seconds) || 0) * 1000); return []; });

// --- pipeline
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
def('Export-Csv', 'Path* NoTypeInformation? Encoding Delimiter Append?', { pos: ['Path'], pipe: true }, (S, a, input) => {
  const rows = input.filter(isObj); const cols = rows.length ? keysOf(rows[0]) : [];
  const q = (v) => '"' + cell(v).replace(/"/g, '""') + '"';
  writeFile(S, cell(a.Path), [cols.map(q).join(','), ...rows.map((r) => cols.map((c) => q(r[c])).join(','))].join('\n') + '\n', a.Append);
  return [];
});
def('Out-File', 'FilePath* Append? Encoding', { pos: ['FilePath'], pipe: true }, (S, a, input) => { writeFile(S, cell(a.FilePath), render(input) + '\n', a.Append); return []; });
def('Out-String', '', { pipe: true }, (S, a, input) => [render(input)]);
def('Get-Content', 'Path* Tail TotalCount', { pos: ['Path'] }, (S, a) => {
  const t = fileText(S, cell(a.Path));
  if (t == null) notFound('Get-Content', absPath(S, cell(a.Path)), 'Cannot find path \'' + absPath(S, cell(a.Path)) + '\' because it does not exist.', 'PathNotFound,Microsoft.PowerShell.Commands.GetContentCommand');
  let lines = t.replace(/\n$/, '').split('\n'); if (a.Tail) lines = lines.slice(-Number(a.Tail)); if (a.TotalCount) lines = lines.slice(0, Number(a.TotalCount));
  return lines;
});
alias('cat', 'Get-Content'); alias('type', 'Get-Content'); alias('gc', 'Get-Content');
def('Test-Path', 'Path*', { pos: ['Path'] }, (S, a) => [pathExists(S, cell(a.Path))]);
function pathExists(S, p) {
  const ap = absPath(S, p);
  if (/^\\\\aurora\.local\\sysvol\\aurora\.local\\policies\\policydefinitions$/i.test(ap)) return S.L.gp.store;
  if (/^\\\\aurora\.local\\sysvol\\aurora\.local\\policies$/i.test(ap)) return true;
  const u = W.parseUnc(ap);
  if (u && same(u.server, 'aurora.local')) return !!(W.dfsRoot(S.L, '\\\\aurora.local\\' + u.share) && (!u.rest || W.dfsFolder(S.L, ap)));
  if (u) { const h = W.host(u.server), s = h && W.share(S.L, h, u.share); return !!s && (!u.rest || !!W.dirKey(W.fs(S.L, h), s.path + '\\' + u.rest)); }
  return dirExists(S, ap) || fileText(S, ap) != null;
}
def('New-Item', 'Path* ItemType Name Force? Value', { pos: ['Path'] }, (S, a) => {
  let p = absPath(S, cell(a.Path)); if (a.Name) p = W.normPath(p + '\\' + cell(a.Name));
  const type = low(cell(a.ItemType || 'File'));
  if (type === 'directory') {
    if (dirExists(S, p) && !a.Force) fail('An item with the specified name ' + p + ' already exists.', 'ResourceExists: (' + p + ':String) [New-Item], IOException', 'DirectoryExist,Microsoft.PowerShell.Commands.NewItemCommand');
    const fs = W.fs(S.L, here(S));
    if (fs && /^[CD]:\\/.test(p) && (p.startsWith('D:') || /^C:\\DFSRoots/i.test(p))) fs.dirs[p] = fs.dirs[p] || { aces: [], prot: false, owner: 'BUILTIN\\Administrators' };
    else (S.L.dirs = S.L.dirs || []).push({ host: here(S), path: p });
    const leaf = p.slice(p.lastIndexOf('\\') + 1), parent = W.parentOf(p) || p.slice(0, 3);
    return [O('DirectoryInfo', { Mode: 'd-----', LastWriteTime: W.us(W.date(S.L)).replace(/:\d\d (AM|PM)$/, ' $1'), Length: '', Name: leaf }, { t: 'table', c: ['Mode', 'LastWriteTime', 'Length', 'Name'], head: () => parent, headLabel: 'Directory' })];
  }
  writeFile(S, p, cell(a.Value || ''), false);
  return [];
});
alias('mkdir', 'New-Item'); alias('md', 'New-Item');
def('Copy-Item', 'Path* Destination* Recurse? Force?', { pos: ['Path', 'Destination'] }, (S, a) => {
  const src = absPath(S, cell(a.Path)), dst = absPath(S, cell(a.Destination));
  if (/^C:\\Windows\\PolicyDefinitions$/i.test(src)) {
    if (!a.Recurse) fail('Container cannot be copied to another container. The -Recurse or -Container parameter is not specified.', 'InvalidArgument: (C:\\Windows\\PolicyDefinitions:String) [Copy-Item], IOException', 'CopyContainerToContainerWithoutRecurseOrContainer,Microsoft.PowerShell.Commands.CopyItemCommand');
    if (/^\\\\aurora\.local\\sysvol\\aurora\.local\\policies(\\policydefinitions)?$/i.test(dst)) { S.L.gp.store = true; W.log(S.L, 'store', {}); return []; }
    if (!/^\\\\/.test(dst)) return [];
    fail('Could not find a part of the path \'' + dst + '\'.', 'WriteError: (C:\\Windows\\PolicyDefinitions:DirectoryInfo) [Copy-Item], DirectoryNotFoundException', 'CopyDirectoryInfoItemIOError,Microsoft.PowerShell.Commands.CopyItemCommand');
  }
  const t = fileText(S, src);
  if (t == null) notFound('Copy-Item', src, 'Cannot find path \'' + src + '\' because it does not exist.', 'PathNotFound,Microsoft.PowerShell.Commands.CopyItemCommand');
  writeFile(S, dst, t, false); return [];
});
alias('copy', 'Copy-Item'); alias('cp', 'Copy-Item');
// Get-ChildItem : arborescence des volumes simulés, fichiers de Commun, magasin ADMX, rapports écrits
def('Get-ChildItem', 'Path Recurse? Directory? File? Filter Force?', { pos: ['Path'] }, (S, a) => {
  const p = absPath(S, a.Path == null ? S.cwd : cell(a.Path));
  return childItems(S, p, !!a.Recurse, a).filter((x) => (!a.Directory || x.Mode.startsWith('d')) && (!a.File || !x.Mode.startsWith('d')) && (!a.Filter || wild(x.Name, cell(a.Filter))));
});
alias('dir', 'Get-ChildItem'); alias('ls', 'Get-ChildItem'); alias('gci', 'Get-ChildItem');
function item(dir, name, len, when, isDir) {
  return O('FileInfo', { Mode: isDir ? 'd-----' : '-a----', LastWriteTime: when, Length: isDir ? '' : len, Name: name }, { t: 'table', c: ['Mode', 'LastWriteTime', 'Length', 'Name'], head: () => dir, headLabel: 'Directory' }, { $hidden: { FullName: dir + '\\' + name, DirectoryName: dir, Extension: isDir ? '' : name.slice(name.lastIndexOf('.')) } });
}
function childItems(S, p, rec, a) {
  const L = S.L; let h = here(S), local = p;
  const u = W.parseUnc(p);
  if (/^\\\\aurora\.local\\sysvol\\aurora\.local\\policies$/i.test(p)) {
    const out = Object.values(L.gp.gpos).map((g) => item(p, '{' + g.id + '}', 0, g.modified.replace(/:\d\d (AM|PM)$/, ' $1'), true));
    if (L.gp.store) out.push(item(p, 'PolicyDefinitions', 0, '12/17/2026 7:52 AM', true));
    return out;
  }
  if (u && !same(u.server, 'aurora.local')) { h = W.host(u.server); const s = h && W.share(L, h, u.share); if (!s) notFound('Get-ChildItem', p, 'Cannot find path \'' + p + '\' because it does not exist.', 'PathNotFound,Microsoft.PowerShell.Commands.GetChildItemCommand'); local = W.normPath(s.path + (u.rest ? '\\' + u.rest : '')); }
  if (/^C:\\Windows\\PolicyDefinitions$/i.test(local)) return ['fr-FR', 'en-US'].map((n) => item(p, n, 0, '11/12/2026 3:10 AM', true)).concat(['ActiveXInstallService.admx', 'GroupPolicy.admx', 'Logon.admx', 'WindowsUpdate.admx', 'WinLogon.admx', 'Desktop.admx', 'ControlPanel.admx', 'StartMenu.admx'].map((n, i) => item(p, n, 8000 + i * 3911, '11/12/2026 3:10 AM', false)));
  const fs = W.fs(L, h);
  const files = Object.keys(L.files).filter((k) => k.startsWith(h + '|') && same(k.slice(h.length + 1).replace(/\\[^\\]+$/, ''), low(local))).map((k) => { const n = k.slice(k.lastIndexOf('\\') + 1); return item(p, n, L.files[k].length, W.us(W.date(L)).replace(/:\d\d (AM|PM)$/, ' $1'), false); });
  if (!fs || !W.dirKey(fs, local)) {
    if (!dirExists(S, local)) notFound('Get-ChildItem', p, 'Cannot find path \'' + p + '\' because it does not exist.', 'PathNotFound,Microsoft.PowerShell.Commands.GetChildItemCommand');
    const sub = (L.dirs || []).filter((d) => d.host === h && same(W.parentOf(d.path) || '', local)).map((d) => item(p, d.path.slice(d.path.lastIndexOf('\\') + 1), 0, W.us(W.date(L)).replace(/:\d\d (AM|PM)$/, ' $1'), true));
    return sub.concat(files);
  }
  const out = [];
  for (const k of W.children(fs, local)) {
    const name = k.slice(k.lastIndexOf('\\') + 1);
    out.push(item(p, name, 0, '12/11/2026 6:02 PM', true));
    if (rec) out.push(...childItems(S, p + '\\' + name, true, a));
  }
  const commun = /\\Partages\\Commun$/i.test(local) && (h === 'SRV-FICHIERS01' || Object.values(L.dfsr).some((g) => W.dfsrState(L, g, 'Commun', h) === 'Normal'));
  if (commun) for (const f of W.communFiles()) out.push(item(p, f.name, f.len, '12/' + f.day + '/2026 ' + ((Math.floor(f.min / 60) % 12) || 12) + ':' + String(f.min % 60).padStart(2, '0') + ' ' + (f.min < 720 ? 'AM' : 'PM'), false));
  return out.concat(files);
}
def('Invoke-Command', 'ComputerName* ScriptBlock* Credential ArgumentList', { pos: ['ComputerName', 'ScriptBlock'] }, (S, a) => {
  const sb = a.ScriptBlock && a.ScriptBlock.$sb; need(sb != null, 'Cannot convert the value of type "System.String" to type "System.Management.Automation.ScriptBlock".');
  const out = [];
  for (const h of targets(S, a)) {
    const prev = S.remote; S.remote = h;
    try { for (const r of runText(S, sb, {})) out.push(isObj(r) && !r.$fmt ? O(tname(r), Object.assign({}, r, { PSComputerName: h }), r.$v ? { t: r.$v.t, c: r.$v.c.concat(r.$v.t === 'table' ? ['PSComputerName'] : []), head: r.$v.head, headLabel: r.$v.headLabel } : null, { $hidden: r.$hidden, $set: r.$set }) : r); }
    finally { S.remote = prev; }
  }
  return out;
});
alias('icm', 'Invoke-Command');
def('Enter-PSSession', 'ComputerName*', { pos: ['ComputerName'] }, (S, a) => { S.remote = target(S, a); return []; });
alias('etsn', 'Enter-PSSession');
def('Exit-PSSession', '', {}, (S) => { S.remote = null; return []; });
def('Get-CimInstance', 'ClassName* ComputerName CimSession Filter', { pos: ['ClassName'] }, (S, a) => {
  const h = target(S, a), i = W.hostInfo(h);
  if (!same(cell(a.ClassName), 'Win32_OperatingSystem')) fail('Invalid class ', 'ObjectNotFound: (root\\cimv2:' + cell(a.ClassName) + ':String) [Get-CimInstance], CimException', 'HRESULT 0x80041010,Microsoft.Management.Infrastructure.CimCmdlets.GetCimInstanceCommand');
  return [O('Win32_OperatingSystem', { SystemDirectory: 'C:\\Windows\\system32', Organization: 'Aurora', BuildNumber: i.version.split('.')[2], RegisteredUser: 'Aurora', SerialNumber: '00454-60000-00001-AA' + i.version.split('.')[2].slice(-3), Version: i.version, Caption: i.caption, ProductType: i.pt, OSArchitecture: '64-bit', CSName: h }, T('SystemDirectory', 'Organization', 'BuildNumber', 'RegisteredUser', 'SerialNumber', 'Version'))];
});
alias('gcim', 'Get-CimInstance');
def('Restart-Computer', 'ComputerName Force? Wait?', { pos: ['ComputerName'] }, (S, a) => {
  for (const h of a.ComputerName ? targets(S, a) : [here(S)]) {
    W.purgeToken(S.L, h);
    if (W.isDC(h) && !S.L.dcreg[h]) W.netlogon(S.L, h);
    if (W.hostInfo(h).pt === 1 || W.hostInfo(h).pt === 3) W.gpupdate(S.L, h, 'both', 'boot');
  }
  if (!a.ComputerName) fail('Le simulateur ne redémarre pas la machine sur laquelle tu es connecté. Utilise -ComputerName.', 'InvalidOperation: (:) [Restart-Computer], InvalidOperationException', 'RestartcomputerFailed,Microsoft.PowerShell.Commands.RestartComputerCommand');
  return [];
});
// --- services
function svcRows(S, h, names) {
  const keys = Object.keys(W.SVC).filter((k) => W.svcExists(h, k));
  const pick = names ? keys.filter((k) => arr(names).some((n) => wild(k, cell(n)) || wild(W.SVC[k][0], cell(n)))) : keys;
  if (names && !pick.length) notFound('Get-Service', cell(arr(names)[0]), 'Cannot find any service with service name \'' + cell(arr(names)[0]) + '\'.', 'NoServiceFoundForGivenName,Microsoft.PowerShell.Commands.GetServiceCommand');
  return pick.map((k) => O('ServiceController', { Status: W.svcState(S.L, h, k), Name: k, DisplayName: W.SVC[k][0] }, T('Status', 'Name', 'DisplayName'), { $hidden: { MachineName: h, StartType: 'Automatic' } }));
}
def('Get-Service', 'Name ComputerName DisplayName', { pos: ['Name'] }, (S, a) => svcRows(S, target(S, a), a.Name || a.DisplayName));
alias('gsv', 'Get-Service');
function svcAction(verb) {
  return (S, a, input) => {
    const rows = input.length ? input.filter((r) => tname(r) === 'ServiceController') : svcRows(S, here(S), a.Name);
    for (const r of rows) setSvc(S, r.$hidden.MachineName, r.Name, verb);
    return a.PassThru ? rows.map((r) => O('ServiceController', { Status: W.svcState(S.L, r.$hidden.MachineName, r.Name), Name: r.Name, DisplayName: r.DisplayName }, T('Status', 'Name', 'DisplayName'))) : [];
  };
}
function setSvc(S, h, k, verb) {
  const L = S.L;
  if (k === 'DHCPServer') {
    const d = L.dhcp[h];
    d.svc = verb === 'stop' ? 'Stopped' : 'Running';
    for (const srv of Object.keys(L.dhcp)) for (const f of Object.values(L.dhcp[srv].fo)) {
      const both = W.dhcpLive(L, srv) && W.dhcpLive(L, f.partner);
      if (both && ['CommunicationInterrupted', 'PartnerDown'].includes(f.state)) { f.state = 'Normal'; f.since = null; }
      if (!both && f.state === 'Normal') { f.state = 'CommunicationInterrupted'; f.since = L.clock; }
    }
    W.log(L, 'svc', { host: h, svc: k, verb });
    return;
  }
  if (k === 'Netlogon' && verb !== 'stop' && W.isDC(h)) W.netlogon(L, h);
  if (W.isDC(h) && k === 'DNS' && verb === 'stop') fail('Le labo refuse d’arrêter le DNS d’un contrôleur de domaine en production.', 'InvalidOperation: (:) [Stop-Service], ServiceCommandException', 'CouldNotStopService,Microsoft.PowerShell.Commands.StopServiceCommand');
  L.svc[h] = L.svc[h] || {};
  L.svc[h][k] = verb === 'stop' ? 'Stopped' : 'Running';
  W.log(L, 'svc', { host: h, svc: k, verb });
}
def('Start-Service', 'Name PassThru?', { pos: ['Name'], pipe: true }, svcAction('start')); alias('sasv', 'Start-Service');
def('Stop-Service', 'Name PassThru? Force?', { pos: ['Name'], pipe: true }, svcAction('stop'));
def('Restart-Service', 'Name PassThru? Force?', { pos: ['Name'], pipe: true }, svcAction('restart'));
// --- journaux
def('Get-WinEvent', 'LogName ComputerName MaxEvents FilterHashtable', { pos: ['LogName'] }, (S, a) => {
  const h = target(S, a);
  const log = a.FilterHashtable ? cell(a.FilterHashtable.LogName) : cell(a.LogName || '');
  if (!/^(system|application|dfs replication|microsoft-windows-grouppolicy\/operational|security)$/i.test(log)) fail('There is not an event log on the ' + low(h) + ' computer that matches "' + log + '".', 'ObjectNotFound: (' + log + ':String) [Get-WinEvent], Exception', 'NoMatchingLogsFound,Microsoft.PowerShell.Commands.GetWinEventCommand');
  let ev = W.events(S.L, h, log);
  if (a.FilterHashtable && a.FilterHashtable.Id != null) ev = ev.filter((e) => arr(a.FilterHashtable.Id).map(Number).includes(e.Id));
  if (a.MaxEvents) ev = ev.slice(0, Number(a.MaxEvents));
  if (!ev.length) fail('No events were found that match the specified selection criteria.', 'ObjectNotFound: (:) [Get-WinEvent], Exception', 'NoMatchingEventsFound,Microsoft.PowerShell.Commands.GetWinEventCommand');
  return [FMT(['', '   ProviderName: ' + ev[0].ProviderName])].concat(ev.map((e) => O('EventLogRecord', { TimeCreated: e.TimeCreated, Id: e.Id, LevelDisplayName: e.LevelDisplayName, Message: e.Message }, T('TimeCreated', 'Id', 'LevelDisplayName', 'Message'))));
});

// ================================================================ ServerManager
def('Get-WindowsFeature', 'Name ComputerName', { pos: ['Name'], mod: 'ServerManager' }, (S, a) => {
  const h = target(S, a);
  let rows = W.FEATURES;
  if (a.Name) rows = rows.filter((f) => arr(a.Name).some((n) => wild(f[0], cell(n)) || wild(f[1], cell(n))));
  return [FMT(['', 'Display Name                                            Name                       Install State', '------------                                            ----                       -------------',
    ...rows.map((f) => { const on = W.feature(S.L, h, f[0]); return ('    '.repeat(f[2]) + '[' + (on ? 'X' : ' ') + '] ' + f[1]).padEnd(56) + f[0].padEnd(27) + (on ? 'Installed' : 'Available').padStart(13); }), ''])];
});
def('Install-WindowsFeature', 'Name* ComputerName IncludeManagementTools? IncludeAllSubFeature? Restart?', { pos: ['Name'], mod: 'ServerManager' }, (S, a) => {
  const h = target(S, a), done = [];
  for (const n of arr(a.Name).map(cell)) {
    const f = W.FEATURES.find((x) => same(x[0], n));
    if (!f) fail('ArgumentNotValid: The role, role service, or feature name is not valid: \'' + n + '\'. The name was not found.', 'InvalidArgument: (' + n + ':String) [Install-WindowsFeature], Exception', 'NameDoesNotExist,Microsoft.Windows.ServerManager.Commands.AddWindowsFeatureCommand');
    if (!W.feature(S.L, h, f[0])) { S.L.feat[h].push(f[0]); done.push(f[1]); }
    if (a.IncludeManagementTools && W.TOOLS[f[0]] && !W.feature(S.L, h, W.TOOLS[f[0]])) { S.L.feat[h].push(W.TOOLS[f[0]]); done.push(W.FEATURES.find((x) => x[0] === W.TOOLS[f[0]])[1]); }
  }
  W.log(S.L, 'feature', { host: h, names: arr(a.Name).map(cell) });
  return [O('FeatureOperationResult', { Success: true, 'Restart Needed': 'No', 'Exit Code': done.length ? 'Success' : 'NoChangeNeeded', 'Feature Result': done.length ? '{' + done.join(', ') + '}' : '{}' }, T('Success', 'Restart Needed', 'Exit Code', 'Feature Result'))];
});
alias('Add-WindowsFeature', 'Install-WindowsFeature');

// ================================================================ DnsClient / NetTCPIP / NetSecurity
function nicRows(S, h, cim) {
  const n = S.L.nic[h];
  return [FMT(['', 'InterfaceAlias               Interface Address ServerAddresses' + (cim ? '                                 PSComputerName' : ''), '                             Index     Family', '--------------               --------- ------- ---------------' + (cim ? '                                 --------------' : ''),
    (n.alias.padEnd(29) + '6'.padStart(9) + ' IPv4    ' + ('{' + n.dns.join(', ') + '}').padEnd(cim ? 48 : 0) + (cim ? h : '')).trimEnd(),
    (n.alias.padEnd(29) + '6'.padStart(9) + ' IPv6    ' + '{}'.padEnd(cim ? 48 : 0) + (cim ? h : '')).trimEnd(),
    ('Loopback Pseudo-Interface 1'.padEnd(29) + '1'.padStart(9) + ' IPv4    ' + '{}'.padEnd(cim ? 48 : 0) + (cim ? h : '')).trimEnd(), ''])];
}
def('Get-DnsClientServerAddress', 'InterfaceAlias AddressFamily CimSession InterfaceIndex', { pos: ['InterfaceAlias'], mod: 'DnsClient' }, (S, a) => nicRows(S, target(S, a, 'CimSession'), !!a.CimSession));
def('Set-DnsClientServerAddress', 'InterfaceAlias ServerAddresses ResetServerAddresses? CimSession InterfaceIndex Validate?', { pos: ['InterfaceAlias', 'ServerAddresses'], mod: 'DnsClient' }, (S, a) => {
  const h = target(S, a, 'CimSession'), n = S.L.nic[h];
  if (a.InterfaceAlias && !same(cell(a.InterfaceAlias), n.alias)) notFound('Set-DnsClientServerAddress', cell(a.InterfaceAlias), 'No MSFT_DNSClientServerAddress objects found with property \'InterfaceAlias\' equal to \'' + cell(a.InterfaceAlias) + '\'.  Verify the value of the property and retry.', 'CmdletizationQuery_NotFound_InterfaceAlias,Set-DnsClientServerAddress');
  if (a.ResetServerAddresses) { n.dns = ['10.10.20.10', '10.10.20.11']; return []; }
  const list = arr(a.ServerAddresses).map(cell);
  for (const ip of list) if (!W.isIp(ip)) fail('Cannot validate argument on parameter \'ServerAddresses\'. The argument "' + ip + '" is not a valid IP address.', 'InvalidData: (:) [Set-DnsClientServerAddress], ParameterBindingValidationException', 'ParameterArgumentValidationError,Set-DnsClientServerAddress');
  need(list.length, 'Missing an argument for parameter \'ServerAddresses\'.');
  n.dns = list;
  W.log(S.L, 'nic', { host: h, dns: list });
  return [];
});
def('Register-DnsClient', 'CimSession', { mod: 'DnsClient' }, (S, a) => { W.log(S.L, 'registerdns', { host: target(S, a, 'CimSession') }); return []; });
def('Clear-DnsClientCache', 'CimSession', { mod: 'DnsClient' }, () => []);
const RRNUM = { A: 1, NS: 2, CNAME: 5, SOA: 6, PTR: 12, MX: 15, TXT: 16, AAAA: 28, SRV: 33 };
function dnsFor(S, h) { const n = S.L.nic[h]; const ip = n.dns[0] === '127.0.0.1' ? W.hostInfo(h).ip : n.dns[0]; return Object.keys(W.HOSTS).find((k) => W.HOSTS[k][0] === ip) || 'SRV-AD01'; }
def('Resolve-DnsName', 'Name* Type Server DnsOnly? NoHostsFile?', { pos: ['Name', 'Type'], mod: 'DnsClient' }, (S, a) => {
  const name = cell(a.Name), type = a.Type ? cell(a.Type).toUpperCase() : (W.isIp(name) ? 'PTR' : 'A_AAAA');
  const srv = a.Server ? (W.host(cell(a.Server)) || Object.keys(W.HOSTS).find((k) => W.HOSTS[k][0] === cell(a.Server))) : dnsFor(S, here(S));
  if (a.Server && !srv) fail(cell(a.Server) + ' : This operation returned because the timeout period expired', 'OperationTimeout: (' + name + ':String) [Resolve-DnsName], Win32Exception', 'ERROR_TIMEOUT,Microsoft.DnsClient.Commands.ResolveDnsName');
  const q = W.isIp(name) ? W.ptrName(name) : name.includes('.') ? name : name + '.aurora.local';
  const r = W.lookup(S.L, srv, q, type === 'A_AAAA' ? 'A' : type);
  W.log(S.L, 'resolve', { name: q, type, server: srv, rcode: r.rcode, ans: r.ans.map((x) => x.d) });
  if (r.rcode === 'NXDOMAIN') fail(q + ' : DNS name does not exist', 'ResourceUnavailable: (' + q + ':String) [Resolve-DnsName], Win32Exception', 'DNS_ERROR_RCODE_NAME_ERROR,Microsoft.DnsClient.Commands.ResolveDnsName');
  if (r.rcode === 'SERVFAIL') fail(q + ' : DNS server failure', 'OperationTimeout: (' + q + ':String) [Resolve-DnsName], Win32Exception', 'DNS_ERROR_RCODE_SERVER_FAILURE,Microsoft.DnsClient.Commands.ResolveDnsName');
  if (!r.ans.length) return [];
  if (type === 'SRV') {
    const out = r.ans.map((x) => { const [pr, w, port, tgt] = x.d.split(' '); return O('DnsRecord_SRV', { Name: x.name, Type: 'SRV', TTL: x.ttl, Section: 'Answer', NameTarget: tgt, Priority: Number(pr), Weight: Number(w), Port: Number(port) }, T('Name', 'Type', 'TTL', 'Section', 'NameTarget', 'Priority', 'Weight', 'Port')); });
    const add = r.ans.map((x) => x.d.split(' ')[3]).map((t) => W.lookup(S.L, srv, t, 'A').ans[0]).filter(Boolean).map((x) => O('DnsRecord_A', { Name: x.name, Type: 'A', TTL: x.ttl, Section: 'Additional', IPAddress: x.d }, T('Name', 'Type', 'TTL', 'Section', 'IPAddress')));
    return out.concat(add);
  }
  return r.ans.map((x) => x.t === 'A' ? O('DnsRecord_A', { Name: x.name, Type: 'A', TTL: x.ttl, Section: 'Answer', IPAddress: x.d }, T('Name', 'Type', 'TTL', 'Section', 'IPAddress'))
    : O('DnsRecord_' + x.t, { Name: x.name, Type: x.t, TTL: x.ttl, Section: 'Answer', NameHost: x.d }, T('Name', 'Type', 'TTL', 'Section', 'NameHost')));
});
def('Test-NetConnection', 'ComputerName Port InformationLevel CommonTCPPort', { pos: ['ComputerName'], mod: 'NetTCPIP' }, (S, a) => {
  const h = W.host(cell(a.ComputerName || 'internetbeacon.msedge.net')), src = W.hostInfo(here(S)).ip;
  if (!h) return [O('TestNetConnectionResult', { ComputerName: cell(a.ComputerName), RemoteAddress: '', InterfaceAlias: 'Ethernet', SourceAddress: src, PingSucceeded: false }, LST('ComputerName', 'RemoteAddress', 'InterfaceAlias', 'SourceAddress', 'PingSucceeded'))];
  const port = a.Port != null ? Number(a.Port) : null;
  let ok = true;
  if (port) ok = h === 'SRV-WSUS01' && [8530, 8531].includes(port) ? W.reachable(S.L, h, port, src) : [445, 5985, 135, 53, 389, 88].includes(port);
  W.log(S.L, 'tnc', { host: h, port, ok });
  return [O('TestNetConnectionResult', port ? { ComputerName: h, RemoteAddress: W.hostInfo(h).ip, RemotePort: port, InterfaceAlias: 'Ethernet', SourceAddress: src, TcpTestSucceeded: ok } : { ComputerName: h, RemoteAddress: W.hostInfo(h).ip, InterfaceAlias: 'Ethernet', SourceAddress: src, PingSucceeded: true, PingReplyDetails_RTT: '1 ms' }, LST(...(port ? ['ComputerName', 'RemoteAddress', 'RemotePort', 'InterfaceAlias', 'SourceAddress', 'TcpTestSucceeded'] : ['ComputerName', 'RemoteAddress', 'InterfaceAlias', 'SourceAddress', 'PingSucceeded', 'PingReplyDetails_RTT'])))];
});
alias('tnc', 'Test-NetConnection');
function fwRules(S, a) {
  const h = target(S, a, 'CimSession'), rules = S.L.fw[h] || (S.L.fw[h] = W.FW().slice(1));
  let r = rules;
  if (a.Name) r = r.filter((x) => arr(a.Name).some((n) => wild(x.name, cell(n))));
  if (a.DisplayName) r = r.filter((x) => arr(a.DisplayName).some((n) => wild(x.display, cell(n))));
  if ((a.Name || a.DisplayName) && !r.length) notFound('Get-NetFirewallRule', cell(a.Name || a.DisplayName), 'No MSFT_NetFirewallRule objects found with property \'' + (a.Name ? 'InstanceID' : 'DisplayName') + '\' equal to \'' + cell(a.Name || a.DisplayName) + '\'.  Verify the value of the property and retry.', 'CmdletizationQuery_NotFound_' + (a.Name ? 'Name' : 'DisplayName') + ',Get-NetFirewallRule');
  return r;
}
const fwObj = (x) => O('NetFirewallRule', { Name: x.name, DisplayName: x.display, Description: '', DisplayGroup: x.group, Group: '', Enabled: x.enabled, Profile: 'Any', Platform: [], Direction: x.dir, Action: x.action, EdgeTraversalPolicy: 'Block', LooseSourceMapping: false, LocalOnlyMapping: false, Owner: '', PrimaryStatus: 'OK', Status: 'The rule was parsed successfully from the store. (65536)', EnforcementStatus: 'NotApplicable', PolicyStoreSource: 'PersistentStore', PolicyStoreSourceType: 'Local' }, LST('Name', 'DisplayName', 'Description', 'DisplayGroup', 'Group', 'Enabled', 'Profile', 'Platform', 'Direction', 'Action', 'EdgeTraversalPolicy', 'LooseSourceMapping', 'LocalOnlyMapping', 'Owner', 'PrimaryStatus', 'Status', 'EnforcementStatus', 'PolicyStoreSource', 'PolicyStoreSourceType'), { $rule: x });
def('Get-NetFirewallRule', 'Name DisplayName CimSession Enabled', { pos: ['Name'], mod: 'NetSecurity' }, (S, a) => fwRules(S, a).map(fwObj));
def('Get-NetFirewallAddressFilter', '', { pipe: true, mod: 'NetSecurity' }, (S, a, input) => input.filter((x) => x.$rule).map((x) => O('NetFirewallAddressFilter', { LocalAddress: 'Any', RemoteAddress: x.$rule.remote.length === 1 ? x.$rule.remote[0] : x.$rule.remote }, LST('LocalAddress', 'RemoteAddress'))));
def('Get-NetFirewallPortFilter', '', { pipe: true, mod: 'NetSecurity' }, (S, a, input) => input.filter((x) => x.$rule).map((x) => O('NetFirewallPortFilter', { Protocol: x.$rule.proto, LocalPort: x.$rule.ports.length === 1 ? x.$rule.ports[0] : x.$rule.ports, RemotePort: 'Any', IcmpType: 'Any', DynamicTarget: 'Any' }, LST('Protocol', 'LocalPort', 'RemotePort', 'IcmpType', 'DynamicTarget'))));
def('Set-NetFirewallRule', 'Name DisplayName RemoteAddress Enabled Action CimSession PassThru?', { pos: ['Name'], pipe: true, mod: 'NetSecurity' }, (S, a, input) => {
  const rules = input.length ? input.filter((x) => x.$rule).map((x) => x.$rule) : fwRules(S, a);
  for (const r of rules) {
    if (a.RemoteAddress != null) {
      const list = arr(a.RemoteAddress).map(cell);
      for (const c of list) if (!/^(Any|LocalSubnet|Internet|Intranet)$/i.test(c) && !/^\d+\.\d+\.\d+\.\d+(\/\d{1,2})?$/.test(c)) fail('The address is invalid. Addresses may be specified as IP addresses, ranges, or subnets.', 'InvalidArgument: (MSFT_NetAddressFilter:Root/StandardCimv2/MSFT_NetAddressFilter) [Set-NetFirewallRule], CimException', 'HRESULT 0x80070057,Set-NetFirewallRule');
      r.remote = list.map((c) => (/^any$/i.test(c) ? 'Any' : c));
    }
    if (a.Enabled != null) r.enabled = yn(cell(a.Enabled)) !== false && !/^false$/i.test(cell(a.Enabled));
    if (a.Action) r.action = cell(a.Action);
  }
  W.log(S.L, 'fw', {});
  return a.PassThru ? rules.map(fwObj) : [];
});

// ================================================================ DnsServer
const ZDEF = ['0.in-addr.arpa', '127.in-addr.arpa', '255.in-addr.arpa'];
function zoneObj(S, z, h) {
  const rep = W.repScope(z);
  return O('DnsServerZone', { ZoneName: z.name, ZoneType: W.zoneType(z), IsAutoCreated: false, IsDsIntegrated: z.ad, IsReverseLookupZone: z.rev, IsSigned: false }, T('ZoneName', 'ZoneType', 'IsAutoCreated', 'IsDsIntegrated', 'IsReverseLookupZone', 'IsSigned'), {
    $hidden: { DistinguishedName: z.ad ? 'DC=' + z.name + ',cn=MicrosoftDNS,DC=' + (rep === 'Forest' ? 'ForestDnsZones' : 'DomainDnsZones') + ',DC=aurora,DC=local' : '', DynamicUpdate: z.dyn, ReplicationScope: rep, DirectoryPartitionName: z.ad ? (rep === 'Forest' ? 'ForestDnsZones.aurora.local' : rep === 'Legacy' ? 'aurora.local' : 'DomainDnsZones.aurora.local') : '', ZoneFile: z.ad ? '' : z.name + '.dns', IsPaused: false, IsReadOnly: false, IsShutdown: false, MasterServers: z.master, PSComputerName: h },
  });
}
def('Get-DnsServerZone', 'Name ComputerName', { pos: ['Name'], mod: 'DnsServer' }, (S, a) => {
  const h = target(S, a); roleOk(S, h, 'DNS', 'Get-DnsServerZone', 'enumerate zones from the server');
  const zs = W.zonesOn(S.L, h);
  if (a.Name) {
    const z = W.zoneOn(S.L, h, cell(a.Name));
    if (!z) notFound('Get-DnsServerZone', cell(a.Name), 'The zone ' + cell(a.Name) + ' was not found on server ' + h + '.', 'WIN32 9601,Get-DnsServerZone');
    return [zoneObj(S, z, h)];
  }
  const auto = ZDEF.map((n) => O('DnsServerZone', { ZoneName: n, ZoneType: 'Primary', IsAutoCreated: true, IsDsIntegrated: false, IsReverseLookupZone: true, IsSigned: false }, T('ZoneName', 'ZoneType', 'IsAutoCreated', 'IsDsIntegrated', 'IsReverseLookupZone', 'IsSigned')));
  const trust = O('DnsServerZone', { ZoneName: 'TrustAnchors', ZoneType: 'Primary', IsAutoCreated: false, IsDsIntegrated: true, IsReverseLookupZone: false, IsSigned: false }, T('ZoneName', 'ZoneType', 'IsAutoCreated', 'IsDsIntegrated', 'IsReverseLookupZone', 'IsSigned'));
  const list = zs.map((z) => zoneObj(S, z, h)).concat(auto, [trust]);
  return list.sort((x, y) => x.ZoneName.localeCompare(y.ZoneName));
});
const SCOPES = ['Forest', 'Domain', 'Legacy', 'Custom'];
function scopeArg(v, cmd) {
  const s = SCOPES.find((x) => same(x, cell(v)));
  if (!s) fail('Cannot validate argument on parameter \'ReplicationScope\'. The argument "' + cell(v) + '" does not belong to the set "Forest,Domain,Legacy,Custom" specified by the ValidateSet attribute. Supply an argument that is in the set and then try the command again.', 'InvalidData: (:) [' + cmd + '], ParameterBindingValidationException', 'ParameterArgumentValidationError,' + cmd);
  return s;
}
function dynArg(v, cmd) {
  const s = ['None', 'Secure', 'NonsecureAndSecure'].find((x) => same(x, cell(v)));
  if (!s) fail('Cannot validate argument on parameter \'DynamicUpdate\'. The argument "' + cell(v) + '" does not belong to the set "None,Secure,NonsecureAndSecure" specified by the ValidateSet attribute. Supply an argument that is in the set and then try the command again.', 'InvalidData: (:) [' + cmd + '], ParameterBindingValidationException', 'ParameterArgumentValidationError,' + cmd);
  return s;
}
def('Add-DnsServerPrimaryZone', 'Name NetworkId ReplicationScope ZoneFile DynamicUpdate ComputerName PassThru?', { pos: ['Name'], mod: 'DnsServer' }, (S, a) => {
  const h = target(S, a); roleOk(S, h, 'DNS', 'Add-DnsServerPrimaryZone', 'create zone');
  let name = a.Name ? cell(a.Name) : null;
  if (a.NetworkId) {
    const m = /^(\d+)\.(\d+)\.(\d+)\.0\/24$/.exec(cell(a.NetworkId));
    if (!m) fail('The network ID ' + cell(a.NetworkId) + ' is not valid.', 'InvalidArgument: (:) [Add-DnsServerPrimaryZone], CimException', 'WIN32 87,Add-DnsServerPrimaryZone');
    name = m[3] + '.' + m[2] + '.' + m[1] + '.in-addr.arpa';
  }
  need(name, 'Parameter set cannot be resolved using the specified named parameters.');
  if (!a.ReplicationScope && !a.ZoneFile) fail('Parameter set cannot be resolved using the specified named parameters.', 'InvalidArgument: (:) [Add-DnsServerPrimaryZone], ParameterBindingException', 'AmbiguousParameterSet,Add-DnsServerPrimaryZone');
  if (Object.keys(S.L.dns.zones).some((k) => same(k, name))) fail('Failed to create zone ' + name + ' on server ' + h + '.', 'ResourceExists: (' + name + ':root/Microsoft/...DnsServerPrimaryZone) [Add-DnsServerPrimaryZone], CimException', 'WIN32 9609,Add-DnsServerPrimaryZone');
  const ad = !!a.ReplicationScope;
  const z = { name, kind: 'Primary', ad, scope: ad ? scopeArg(a.ReplicationScope, 'Add-DnsServerPrimaryZone') : null, srv: ad ? [] : [h], dyn: a.DynamicUpdate ? dynArg(a.DynamicUpdate, 'Add-DnsServerPrimaryZone') : (ad ? 'Secure' : 'None'), rev: /in-addr\.arpa$/i.test(name), recs: [{ n: '@', t: 'NS', d: low(h) + '.aurora.local', ttl: 3600, ts: null }], aging: false, master: [], auto: false };
  if (z.dyn === 'Secure' && !ad) fail('The zone ' + name + ' could not be configured for secure dynamic updates because it is not Active Directory integrated.', 'InvalidArgument: (:) [Add-DnsServerPrimaryZone], CimException', 'WIN32 9611,Add-DnsServerPrimaryZone');
  if (z.rev && name === '40.10.10.in-addr.arpa') z.recs.push({ n: '30', t: 'PTR', d: 'srv-fichiers02.aurora.local', ttl: 1200, ts: 'dyn' }, { n: '107', t: 'PTR', d: 'pc-stade07.aurora.local', ttl: 1200, ts: 'dyn' });
  S.L.dns.zones[name] = z;
  W.log(S.L, 'zone', { name });
  return a.PassThru ? [zoneObj(S, z, h)] : [];
});
def('ConvertTo-DnsServerPrimaryZone', 'Name* ReplicationScope ZoneFile ComputerName Force? PassThru?', { pos: ['Name'], mod: 'DnsServer',
  confirm: (S, a) => 'Performing the operation "Convert" on target "' + cell(a.Name) + '".' }, (S, a) => {
  const h = target(S, a); const z = W.zoneOn(S.L, h, cell(a.Name));
  if (!z) notFound('ConvertTo-DnsServerPrimaryZone', cell(a.Name), 'The zone ' + cell(a.Name) + ' was not found on server ' + h + '.', 'WIN32 9601,ConvertTo-DnsServerPrimaryZone');
  if (a.ReplicationScope) {
    if (z.ad) fail('The zone ' + z.name + ' is already Active Directory integrated. Use Set-DnsServerPrimaryZone -ReplicationScope to change its replication scope.', 'InvalidOperation: (' + z.name + ':root/Microsoft/...DnsServerPrimaryZone) [ConvertTo-DnsServerPrimaryZone], CimException', 'WIN32 9611,ConvertTo-DnsServerPrimaryZone');
    if (!W.isDC(h)) fail('Failed to convert zone ' + z.name + ': the server ' + h + ' is not a domain controller.', 'InvalidOperation: (:) [ConvertTo-DnsServerPrimaryZone], CimException', 'WIN32 9611,ConvertTo-DnsServerPrimaryZone');
    Object.assign(z, { ad: true, scope: scopeArg(a.ReplicationScope, 'ConvertTo-DnsServerPrimaryZone'), srv: [] });
  } else if (a.ZoneFile) Object.assign(z, { ad: false, scope: null, srv: [h], dyn: z.dyn === 'Secure' ? 'None' : z.dyn });
  W.log(S.L, 'zone', { name: z.name, convert: true });
  return a.PassThru ? [zoneObj(S, z, h)] : [];
});
def('Set-DnsServerPrimaryZone', 'Name* DynamicUpdate ReplicationScope ComputerName PassThru? Notify', { pos: ['Name'], mod: 'DnsServer' }, (S, a) => {
  const h = target(S, a); const z = W.zoneOn(S.L, h, cell(a.Name));
  if (!z) notFound('Set-DnsServerPrimaryZone', cell(a.Name), 'The zone ' + cell(a.Name) + ' was not found on server ' + h + '.', 'WIN32 9601,Set-DnsServerPrimaryZone');
  if (a.DynamicUpdate) {
    const d = dynArg(a.DynamicUpdate, 'Set-DnsServerPrimaryZone');
    if (d === 'Secure' && !z.ad) fail('Failed to update property DynamicUpdate for zone ' + z.name + ' on server ' + h + '. Secure dynamic updates require an Active Directory-integrated zone.', 'InvalidArgument: (' + z.name + ':root/Microsoft/...DnsServerPrimaryZone) [Set-DnsServerPrimaryZone], CimException', 'WIN32 9611,Set-DnsServerPrimaryZone');
    z.dyn = d;
  }
  if (a.ReplicationScope) {
    if (!z.ad) fail('The zone ' + z.name + ' is file-backed. Use ConvertTo-DnsServerPrimaryZone to store it in Active Directory first.', 'InvalidOperation: (:) [Set-DnsServerPrimaryZone], CimException', 'WIN32 9611,Set-DnsServerPrimaryZone');
    z.scope = scopeArg(a.ReplicationScope, 'Set-DnsServerPrimaryZone');
  }
  W.log(S.L, 'zone', { name: z.name });
  return a.PassThru ? [zoneObj(S, z, h)] : [];
});
function rdata(r) {
  if (r.t === 'A') return r.d;
  if (r.t === 'SRV') { const [p, w, port, t] = r.d.split(' '); return '[' + p + '][' + w + '][' + port + '][' + t + '.]'; }
  if (r.t === 'SOA') return r.d.replace(/\]\[/g, '.][').replace(/\]$/, '.]').replace(/^\[47\.\]/, '[47]');
  return r.d + '.';
}
def('Get-DnsServerResourceRecord', 'ZoneName* Name RRType ComputerName', { pos: ['ZoneName', 'Name'], mod: 'DnsServer' }, (S, a) => {
  const h = target(S, a); const z = W.zoneOn(S.L, h, cell(a.ZoneName));
  if (!z) notFound('Get-DnsServerResourceRecord', cell(a.ZoneName), 'Failed to get the zone information for ' + cell(a.ZoneName) + ' on server ' + h + '.', 'WIN32 9601,Get-DnsServerResourceRecord');
  let recs = z.recs;
  if (a.Name) recs = recs.filter((r) => same(r.n, cell(a.Name)) || same(W.fqdnOf(z, r.n), cell(a.Name)));
  if (a.RRType) recs = recs.filter((r) => same(r.t, cell(a.RRType)));
  if (a.Name && !recs.length) notFound('Get-DnsServerResourceRecord', cell(a.Name), 'Failed to get ' + cell(a.Name) + ' record in ' + z.name + ' zone on ' + h + ' server.', 'WIN32 9714,Get-DnsServerResourceRecord');
  const order = { SOA: 0, NS: 1 };
  return recs.slice().sort((x, y) => (order[x.t] ?? 2) - (order[y.t] ?? 2) || x.n.localeCompare(y.n, 'en', { numeric: true })).map((r) => O('DnsServerResourceRecord', { HostName: r.n, RecordType: r.t, Type: RRNUM[r.t], Timestamp: r.ts ? '12/' + (12 + (r.n.length % 5)) + '/2026 ' + (1 + r.n.length % 11) + ':00:00 AM' : '0', TimeToLive: ts(r.ttl), RecordData: rdata(r) }, T('HostName', 'RecordType', 'Type', 'Timestamp', 'TimeToLive', 'RecordData')));
});
def('Add-DnsServerResourceRecordA', 'ZoneName* Name* IPv4Address* CreatePtr? TimeToLive AllowUpdateAny? ComputerName PassThru?', { pos: ['ZoneName', 'Name', 'IPv4Address'], mod: 'DnsServer' }, (S, a) => {
  const h = target(S, a); const z = W.zoneOn(S.L, h, cell(a.ZoneName));
  if (!z) notFound('Add-DnsServerResourceRecordA', cell(a.ZoneName), 'Failed to get the zone information for ' + cell(a.ZoneName) + ' on server ' + h + '.', 'WIN32 9601,Add-DnsServerResourceRecordA');
  const n = cell(a.Name), ips = arr(a.IPv4Address).map(cell);
  for (const ip of ips) {
    if (!W.isIp(ip)) fail('Cannot process argument transformation on parameter \'IPv4Address\'. Cannot convert value "' + ip + '" to type "System.Net.IPAddress[]".', 'InvalidData: (:) [Add-DnsServerResourceRecordA], ParameterBindingArgumentTransformationException', 'ParameterArgumentTransformationError,Add-DnsServerResourceRecordA');
    if (z.recs.some((r) => same(r.n, n) && r.t === 'A' && r.d === ip)) fail('Failed to create resource record ' + n + ' in zone ' + z.name + ' on server ' + h + '.', 'ResourceExists: (' + n + ':root/Microsoft/...ResourceRecord) [Add-DnsServerResourceRecordA], CimException', 'WIN32 9711,Add-DnsServerResourceRecordA');
    z.recs.push({ n: low(n), t: 'A', d: ip, ttl: parseTs(cell(a.TimeToLive || '01:00:00')) || 3600, ts: null });
    if (a.CreatePtr) { const rz = W.zoneOn(S.L, h, ip.split('.').slice(0, 3).reverse().join('.') + '.in-addr.arpa'); if (rz) rz.recs.push({ n: ip.split('.')[3], t: 'PTR', d: low(n) + '.' + z.name, ttl: 3600, ts: null }); }
  }
  W.log(S.L, 'record', { zone: z.name, name: n });
  return [];
});
def('Remove-DnsServerResourceRecord', 'ZoneName* Name RRType RecordData ComputerName Force? InputObject', { pos: ['ZoneName', 'RRType', 'Name'], mod: 'DnsServer', pipe: true,
  confirm: (S, a) => 'Performing the operation "Remove" on target "' + cell(a.Name) + ' ' + cell(a.RRType || '') + (a.RecordData ? ' ' + cell(a.RecordData) : '') + '".' }, (S, a, input) => {
  const h = target(S, a); const z = W.zoneOn(S.L, h, cell(a.ZoneName));
  if (!z) notFound('Remove-DnsServerResourceRecord', cell(a.ZoneName), 'Failed to get the zone information for ' + cell(a.ZoneName) + ' on server ' + h + '.', 'WIN32 9601,Remove-DnsServerResourceRecord');
  const sel = input.length ? input.map((r) => [r.HostName, r.RecordType, r.RecordData]) : [[cell(a.Name), a.RRType ? cell(a.RRType) : null, a.RecordData ? cell(a.RecordData) : null]];
  for (const [n, t, d] of sel) {
    const before = z.recs.length;
    z.recs = z.recs.filter((r) => !(same(r.n, n) && (!t || same(r.t, t)) && (!d || same(r.d, d) || same(rdata(r), d))));
    if (before === z.recs.length) fail('Failed to find resource record ' + n + ' in zone ' + z.name + ' on server ' + h + '.', 'ObjectNotFound: (' + n + ':root/Microsoft/...ResourceRecord) [Remove-DnsServerResourceRecord], CimException', 'WIN32 9714,Remove-DnsServerResourceRecord');
  }
  W.log(S.L, 'record', { zone: z.name, removed: true });
  return [];
});
def('Get-DnsServerForwarder', 'ComputerName', { mod: 'DnsServer' }, (S, a) => { const h = target(S, a); roleOk(S, h, 'DNS', 'Get-DnsServerForwarder', 'get forwarders'); return [O('DnsServerForwarder', { UseRootHint: true, Timeout: '3', EnableReordering: true, IPAddress: S.L.dns.fwd, ReorderedIPAddress: S.L.dns.fwd }, LST('UseRootHint', 'Timeout', 'EnableReordering', 'IPAddress', 'ReorderedIPAddress'))]; });

// ================================================================ DhcpServer
const DH = (S, a) => { const h = target(S, a); roleOk(S, h, 'DHCP', 'Get-DhcpServerv4Scope', 'get DHCP server information'); if (S.L.dhcp[h].svc !== 'Running') fail('Failed to enumerate scopes on DHCP server ' + h + '.', 'NotSpecified: (' + h + ':root/Microsoft/...DhcpServerv4Scope) [], CimException', 'WIN32 1753'); return [h, S.L.dhcp[h]]; };
const scopeObj = (s) => O('DhcpServerv4Scope', { ScopeId: s.id, SubnetMask: s.mask, Name: s.name, State: s.state, StartRange: s.start, EndRange: s.end, LeaseDuration: ts(s.lease) }, T('ScopeId', 'SubnetMask', 'Name', 'State', 'StartRange', 'EndRange', 'LeaseDuration'), { $hidden: { Description: s.desc, SuperscopeName: '', Type: 'Dhcp', MaxBootpClients: 4294967295, Delay: 0, ActivatePolicies: true, NapEnable: false } });
function getScope(S, d, h, id, cmd) {
  const s = d.scopes[cell(id)];
  if (!s) notFound(cmd, cell(id), 'Failed to get scope ' + cell(id) + ' on DHCP server ' + h + '.', 'DHCP 20022,' + cmd);
  return s;
}
def('Get-DhcpServerInDC', '', { mod: 'DhcpServer' }, (S) => ['SRV-AD01', 'SRV-AD02'].filter((h) => S.L.dhcp[h].auth).map((h) => O('DhcpServerInDC', { IPAddress: W.hostInfo(h).ip, DnsName: low(h) + '.aurora.local' }, T('IPAddress', 'DnsName'))));
def('Add-DhcpServerInDC', 'DnsName IPAddress', { pos: ['DnsName', 'IPAddress'], mod: 'DhcpServer' }, (S, a) => { const h = W.host(cell(a.DnsName || here(S))); need(h && S.L.dhcp[h], 'Failed to add DHCP server ' + cell(a.DnsName) + ' to the list of authorized servers.'); S.L.dhcp[h].auth = true; return []; });
def('Get-DhcpServerv4Scope', 'ScopeId ComputerName', { pos: ['ScopeId'], mod: 'DhcpServer' }, (S, a) => { const [h, d] = DH(S, a); return a.ScopeId ? [scopeObj(getScope(S, d, h, a.ScopeId, 'Get-DhcpServerv4Scope'))] : Object.values(d.scopes).map(scopeObj); });
def('Add-DhcpServerv4Scope', 'Name* StartRange* EndRange* SubnetMask* LeaseDuration State Description ComputerName Type PassThru?', { mod: 'DhcpServer' }, (S, a) => {
  const [h, d] = DH(S, a);
  const st = cell(a.StartRange), en = cell(a.EndRange), mask = cell(a.SubnetMask);
  for (const [k, v] of [['StartRange', st], ['EndRange', en], ['SubnetMask', mask]]) if (!W.isIp(v)) fail('Cannot process argument transformation on parameter \'' + k + '\'. Cannot convert value "' + v + '" to type "System.Net.IPAddress".', 'InvalidData: (:) [Add-DhcpServerv4Scope], ParameterBindingArgumentTransformationException', 'ParameterArgumentTransformationError,Add-DhcpServerv4Scope');
  if (W.ip2n(st) > W.ip2n(en)) fail('Failed to add scope ' + st + ' on DHCP server ' + h + '. The start IP address of the range is greater than the end IP address.', 'InvalidArgument: (' + st + ':root/Microsoft/...DhcpServerv4Scope) [Add-DhcpServerv4Scope], CimException', 'DHCP 20045,Add-DhcpServerv4Scope');
  const id = W.netOf(st, mask);
  if (W.netOf(en, mask) !== id) fail('Failed to add scope ' + st + ' on DHCP server ' + h + '. The start and end IP addresses are not in the same subnet.', 'InvalidArgument: (:) [Add-DhcpServerv4Scope], CimException', 'DHCP 20045,Add-DhcpServerv4Scope');
  if (d.scopes[id]) fail('Failed to add scope ' + id + ' on DHCP server ' + h + '. The specified subnet already exists on the DHCP server.', 'ResourceExists: (' + id + ':root/Microsoft/...DhcpServerv4Scope) [Add-DhcpServerv4Scope], CimException', 'DHCP 20029,Add-DhcpServerv4Scope');
  const lease = a.LeaseDuration != null ? parseTs(cell(a.LeaseDuration)) : 691200;
  if (lease == null) fail('Cannot process argument transformation on parameter \'LeaseDuration\'. Cannot convert value "' + cell(a.LeaseDuration) + '" to type "System.TimeSpan".', 'InvalidData: (:) [Add-DhcpServerv4Scope], ParameterBindingArgumentTransformationException', 'ParameterArgumentTransformationError,Add-DhcpServerv4Scope');
  d.scopes[id] = { id, name: cell(a.Name), start: st, end: en, mask, lease, state: a.State ? (same(cell(a.State), 'InActive') ? 'Inactive' : 'Active') : 'Active', excl: [], res: [], opts: {}, desc: cell(a.Description || '') };
  W.log(S.L, 'scope', { host: h, id });
  return a.PassThru ? [scopeObj(d.scopes[id])] : [];
});
def('Set-DhcpServerv4Scope', 'ScopeId* Name State LeaseDuration Description StartRange EndRange ComputerName PassThru?', { pos: ['ScopeId'], mod: 'DhcpServer' }, (S, a) => {
  const [h, d] = DH(S, a); const s = getScope(S, d, h, a.ScopeId, 'Set-DhcpServerv4Scope');
  if (a.Name) s.name = cell(a.Name);
  if (a.State) s.state = same(cell(a.State), 'InActive') ? 'Inactive' : 'Active';
  if (a.LeaseDuration) s.lease = parseTs(cell(a.LeaseDuration)) || s.lease;
  if (a.Description) s.desc = cell(a.Description);
  return a.PassThru ? [scopeObj(s)] : [];
});
def('Add-DhcpServerv4ExclusionRange', 'ScopeId* StartRange* EndRange* ComputerName', { pos: ['ScopeId', 'StartRange', 'EndRange'], mod: 'DhcpServer' }, (S, a) => {
  const [h, d] = DH(S, a); const s = getScope(S, d, h, a.ScopeId, 'Add-DhcpServerv4ExclusionRange');
  const st = cell(a.StartRange), en = cell(a.EndRange);
  if (W.netOf(st, s.mask) !== s.id || W.netOf(en, s.mask) !== s.id) fail('Failed to add exclusion range ' + st + '-' + en + ' to scope ' + s.id + ' on DHCP server ' + h + '. The specified IP address range is not in the scope.', 'InvalidArgument: (:) [Add-DhcpServerv4ExclusionRange], CimException', 'DHCP 20022,Add-DhcpServerv4ExclusionRange');
  s.excl.push([st, en]); return [];
});
def('Get-DhcpServerv4ExclusionRange', 'ScopeId ComputerName', { pos: ['ScopeId'], mod: 'DhcpServer' }, (S, a) => { const [h, d] = DH(S, a); const list = a.ScopeId ? [getScope(S, d, h, a.ScopeId, 'Get-DhcpServerv4ExclusionRange')] : Object.values(d.scopes); return list.flatMap((s) => s.excl.map(([x, y]) => O('DhcpServerv4ExclusionRange', { ScopeId: s.id, StartRange: x, EndRange: y }, T('ScopeId', 'StartRange', 'EndRange')))); });
const resObj = (s, r) => O('DhcpServerv4Reservation', { IPAddress: r.ip, ScopeId: s.id, ClientId: low(r.mac), Name: r.name, Type: 'Both', Description: r.desc || '' }, T('IPAddress', 'ScopeId', 'ClientId', 'Name', 'Type', 'Description'));
def('Add-DhcpServerv4Reservation', 'ScopeId* IPAddress* ClientId* Name Description Type ComputerName PassThru?', { pos: ['ScopeId', 'IPAddress', 'ClientId'], mod: 'DhcpServer' }, (S, a) => {
  const [h, d] = DH(S, a); const s = getScope(S, d, h, a.ScopeId, 'Add-DhcpServerv4Reservation');
  const ip = cell(a.IPAddress), mac = low(cell(a.ClientId)).replace(/[:.]/g, '-');
  if (!/^([0-9a-f]{2}-){5}[0-9a-f]{2}$/.test(mac)) fail('Failed to add reservation for ' + ip + ' in scope ' + s.id + '. The client ID ' + cell(a.ClientId) + ' is not valid.', 'InvalidArgument: (:) [Add-DhcpServerv4Reservation], CimException', 'WIN32 87,Add-DhcpServerv4Reservation');
  if (W.netOf(ip, s.mask) !== s.id) fail('Failed to add reservation ' + ip + ' to scope ' + s.id + ' on DHCP server ' + h + '. The IP address is not in the scope.', 'InvalidArgument: (:) [Add-DhcpServerv4Reservation], CimException', 'DHCP 20022,Add-DhcpServerv4Reservation');
  if (s.res.some((r) => r.ip === ip || same(r.mac, mac))) fail('Failed to add reservation ' + ip + ' to scope ' + s.id + ' on DHCP server ' + h + '. The specified IP address or hardware address is being used by another client.', 'ResourceExists: (' + ip + ':root/Microsoft/...DhcpServerv4Reservation) [Add-DhcpServerv4Reservation], CimException', 'DHCP 20022,Add-DhcpServerv4Reservation');
  s.res.push({ ip, mac, name: cell(a.Name || ''), desc: cell(a.Description || '') });
  W.log(S.L, 'reservation', { host: h, ip });
  return a.PassThru ? [resObj(s, s.res[s.res.length - 1])] : [];
});
def('Get-DhcpServerv4Reservation', 'ScopeId IPAddress ComputerName', { pos: ['ScopeId'], mod: 'DhcpServer' }, (S, a) => { const [h, d] = DH(S, a); const list = a.ScopeId ? [getScope(S, d, h, a.ScopeId, 'Get-DhcpServerv4Reservation')] : Object.values(d.scopes); return list.flatMap((s) => s.res.filter((r) => !a.IPAddress || r.ip === cell(a.IPAddress)).map((r) => resObj(s, r))); });
def('Remove-DhcpServerv4Reservation', 'ScopeId IPAddress ClientId ComputerName', { pos: ['IPAddress'], mod: 'DhcpServer' }, (S, a) => {
  const [h, d] = DH(S, a);
  for (const s of Object.values(d.scopes)) { const i = s.res.findIndex((r) => r.ip === cell(a.IPAddress) || same(r.mac, cell(a.ClientId || '-'))); if (i >= 0) { s.res.splice(i, 1); return []; } }
  notFound('Remove-DhcpServerv4Reservation', cell(a.IPAddress), 'Failed to get reservation ' + cell(a.IPAddress) + ' on DHCP server ' + h + '.', 'DHCP 20022,Remove-DhcpServerv4Reservation');
});
const OPTTYPE = { 3: 'IPv4Address', 6: 'IPv4Address', 15: 'String', 42: 'IPv4Address', 66: 'String', 67: 'String', 51: 'DWord' };
function setOpts(o, a) {
  if (a.Router != null) o[3] = arr(a.Router).map(cell);
  if (a.DnsServer != null) o[6] = arr(a.DnsServer).map(cell);
  if (a.DnsDomain != null) o[15] = cell(a.DnsDomain);
  if (a.OptionId != null) o[Number(a.OptionId)] = OPTTYPE[Number(a.OptionId)] === 'String' ? cell(a.Value) : arr(a.Value).map(cell);
}
def('Set-DhcpServerv4OptionValue', 'ScopeId ReservedIP Router DnsServer DnsDomain OptionId Value WinsServer Force? ComputerName PolicyName', { mod: 'DhcpServer' }, (S, a) => {
  const [h, d] = DH(S, a);
  for (const ip of arr(a.DnsServer).map(cell)) if (!W.isIp(ip)) fail('Cannot process argument transformation on parameter \'DnsServer\'. Cannot convert value "' + ip + '" to type "System.Net.IPAddress[]".', 'InvalidData: (:) [Set-DhcpServerv4OptionValue], ParameterBindingArgumentTransformationException', 'ParameterArgumentTransformationError,Set-DhcpServerv4OptionValue');
  if (a.DnsServer && !a.Force) for (const ip of arr(a.DnsServer).map(cell)) if (!Object.values(W.HOSTS).some((x) => x[0] === ip) && !['10.10.20.53', '10.10.20.54'].includes(ip)) fail('The DNS server ' + ip + ' is not a valid DNS server. Use -Force to configure it anyway.', 'InvalidArgument: (:) [Set-DhcpServerv4OptionValue], Exception', 'InvalidDnsServer,Set-DhcpServerv4OptionValue');
  if (a.ScopeId) {
    const s = getScope(S, d, h, a.ScopeId, 'Set-DhcpServerv4OptionValue');
    if (a.ReservedIP) { const r = s.res.find((x) => x.ip === cell(a.ReservedIP)); need(r, 'Failed to get reservation ' + cell(a.ReservedIP) + '.'); r.opts = r.opts || {}; setOpts(r.opts, a); }
    else setOpts(s.opts, a);
  } else setOpts(d.sopts, a);
  W.log(S.L, 'options', { host: h, scope: a.ScopeId ? cell(a.ScopeId) : null });
  return [];
});
def('Get-DhcpServerv4OptionValue', 'ScopeId ReservedIP All? ComputerName', { pos: ['ScopeId'], mod: 'DhcpServer' }, (S, a) => {
  const [h, d] = DH(S, a);
  const o = a.ScopeId ? getScope(S, d, h, a.ScopeId, 'Get-DhcpServerv4OptionValue').opts : d.sopts;
  const out = Object.entries(o).map(([k, v]) => O('DhcpServerv4OptionValue', { OptionId: Number(k), Name: W.OPTNAMES[k] || 'Option ' + k, Type: OPTTYPE[k] || 'String', Value: Array.isArray(v) ? v : [v], VendorClass: '', UserClass: '', PolicyName: '' }, T('OptionId', 'Name', 'Type', 'Value', 'VendorClass', 'UserClass', 'PolicyName')));
  if (a.ScopeId && a.All) out.unshift(O('DhcpServerv4OptionValue', { OptionId: 51, Name: 'Lease', Type: 'DWord', Value: [String(d.scopes[cell(a.ScopeId)].lease)], VendorClass: '', UserClass: '', PolicyName: '' }, T('OptionId', 'Name', 'Type', 'Value', 'VendorClass', 'UserClass', 'PolicyName')));
  return out;
});
def('Remove-DhcpServerv4OptionValue', 'OptionId* ScopeId ComputerName', { pos: ['OptionId'], mod: 'DhcpServer' }, (S, a) => { const [h, d] = DH(S, a); const o = a.ScopeId ? getScope(S, d, h, a.ScopeId, 'Remove-DhcpServerv4OptionValue').opts : d.sopts; for (const id of arr(a.OptionId)) delete o[Number(id)]; return []; });
const dnsSetObj = (x) => O('DhcpServerv4DnsSetting', { DynamicUpdates: x.dyn, DeleteDnsRROnLeaseExpiry: x.del, UpdateDnsRRForOlderClients: x.older, DnsSuffix: '', DisableDnsPtrRRUpdate: false, NameProtection: x.nameprot }, LST('DynamicUpdates', 'DeleteDnsRROnLeaseExpiry', 'UpdateDnsRRForOlderClients', 'DnsSuffix', 'DisableDnsPtrRRUpdate', 'NameProtection'));
def('Get-DhcpServerv4DnsSetting', 'ScopeId ComputerName', { mod: 'DhcpServer' }, (S, a) => { const [, d] = DH(S, a); return [dnsSetObj(d.dns)]; });
def('Set-DhcpServerv4DnsSetting', 'DynamicUpdates DeleteDnsRROnLeaseExpiry NameProtection UpdateDnsRRForOlderClients ScopeId ComputerName PassThru?', { mod: 'DhcpServer' }, (S, a) => {
  const [h, d] = DH(S, a);
  if (a.DynamicUpdates != null) { const v = ['Always', 'Never', 'OnClientRequest'].find((x) => same(x, cell(a.DynamicUpdates))); if (!v) fail('Cannot validate argument on parameter \'DynamicUpdates\'. The argument "' + cell(a.DynamicUpdates) + '" does not belong to the set "Always,Never,OnClientRequest" specified by the ValidateSet attribute. Supply an argument that is in the set and then try the command again.', 'InvalidData: (:) [Set-DhcpServerv4DnsSetting], ParameterBindingValidationException', 'ParameterArgumentValidationError,Set-DhcpServerv4DnsSetting'); d.dns.dyn = v; }
  if (a.DeleteDnsRROnLeaseExpiry != null) d.dns.del = truthy(a.DeleteDnsRROnLeaseExpiry);
  if (a.NameProtection != null) d.dns.nameprot = truthy(a.NameProtection);
  if (a.UpdateDnsRRForOlderClients != null) d.dns.older = truthy(a.UpdateDnsRRForOlderClients);
  W.log(S.L, 'dhcpdns', { host: h });
  return a.PassThru ? [dnsSetObj(d.dns)] : [];
});
def('Get-DhcpServerDnsCredential', 'ComputerName', { mod: 'DhcpServer' }, (S, a) => { const [, d] = DH(S, a); const [dom, u] = (d.cred || '\\').split('\\'); return [O('DhcpServerDnsCredential', { UserName: u || '', DomainName: d.cred ? dom : '' }, T('UserName', 'DomainName'))]; });
def('Set-DhcpServerDnsCredential', 'Credential* ComputerName', { pos: ['Credential'], mod: 'DhcpServer' }, (S, a) => {
  const [h, d] = DH(S, a);
  const c = a.Credential;
  if (!isObj(c) || tname(c) !== 'PSCredential') fail('Cannot process argument transformation on parameter \'Credential\'. A command that prompts the user failed because the host program or the command type does not support user interaction.', 'InvalidData: (:) [Set-DhcpServerDnsCredential], ParameterBindingArgumentTransformationException', 'ParameterArgumentTransformationError,Set-DhcpServerDnsCredential');
  const u = W.user(c.UserName.replace(/^aurora\\/i, ''));
  if (!u) fail('Failed to set credentials on DHCP server ' + h + '. The user name or password is incorrect.', 'InvalidArgument: (:) [Set-DhcpServerDnsCredential], CimException', 'WIN32 1326,Set-DhcpServerDnsCredential');
  d.cred = 'AURORA\\' + u;
  W.log(S.L, 'dhcpcred', { host: h, user: u });
  return [];
});
const foObj = (f) => O('DhcpServerv4Failover', { Name: f.name, PartnerServer: low(f.partner) + '.aurora.local', Mode: f.mode, LoadBalancePercent: f.mode === 'LoadBalance' ? f.lb : null, ServerRole: f.mode === 'HotStandby' ? f.role : null, ReservePercent: f.mode === 'HotStandby' ? f.reserve : null, MaxClientLeadTime: ts(f.mclt), StateSwitchInterval: f.auto ? ts(f.ssi) : '', State: f.state, ScopeId: f.scopes, AutoStateTransition: f.auto, EnableAuth: true }, LST('Name', 'PartnerServer', 'Mode', 'LoadBalancePercent', 'ServerRole', 'ReservePercent', 'MaxClientLeadTime', 'StateSwitchInterval', 'State', 'ScopeId', 'AutoStateTransition', 'EnableAuth'));
def('Get-DhcpServerv4Failover', 'Name ScopeId ComputerName', { pos: ['Name'], mod: 'DhcpServer' }, (S, a) => { const [, d] = DH(S, a); let l = Object.values(d.fo); if (a.Name) l = l.filter((f) => same(f.name, cell(a.Name))); if (a.ScopeId) l = l.filter((f) => f.scopes.includes(cell(a.ScopeId))); return l.map(foObj); });
def('Add-DhcpServerv4Failover', 'Name* PartnerServer* ScopeId* ServerRole ReservePercent LoadBalancePercent MaxClientLeadTime SharedSecret AutoStateTransition StateSwitchInterval ComputerName Force? PassThru?', { mod: 'DhcpServer' }, (S, a) => {
  const L = S.L, [h, d] = DH(S, a);
  const partner = W.host(cell(a.PartnerServer));
  if (!partner || !L.dhcp[partner] || partner === h) fail('Failed to add failover relationship ' + cell(a.Name) + ' on DHCP server ' + h + '. The partner server ' + cell(a.PartnerServer) + ' could not be contacted.', 'NotSpecified: (:) [Add-DhcpServerv4Failover], CimException', 'DHCP 20114,Add-DhcpServerv4Failover');
  if (!W.dhcpLive(L, partner)) fail('Failed to add failover relationship ' + cell(a.Name) + ' on DHCP server ' + h + '. The DHCP service on partner server ' + partner + ' is not running or the server is not authorized.', 'NotSpecified: (:) [Add-DhcpServerv4Failover], CimException', 'DHCP 20114,Add-DhcpServerv4Failover');
  if (Object.keys(d.fo).some((n) => same(n, cell(a.Name)))) fail('Failed to add failover relationship ' + cell(a.Name) + ' on DHCP server ' + h + '. The failover relationship already exists.', 'ResourceExists: (:) [Add-DhcpServerv4Failover], CimException', 'DHCP 20113,Add-DhcpServerv4Failover');
  const ids = arr(a.ScopeId).map(cell);
  for (const id of ids) {
    getScope(S, d, h, id, 'Add-DhcpServerv4Failover');
    if (W.foFor(L, h, id)) fail('Failed to add failover relationship ' + cell(a.Name) + ' on DHCP server ' + h + '. The scope ' + id + ' is already part of a failover relationship.', 'InvalidOperation: (:) [Add-DhcpServerv4Failover], CimException', 'DHCP 20117,Add-DhcpServerv4Failover');
    if (L.dhcp[partner].scopes[id]) fail('Failed to add failover relationship ' + cell(a.Name) + ' on DHCP server ' + h + '. The scope ' + id + ' already exists on the partner server ' + partner + '.', 'ResourceExists: (:) [Add-DhcpServerv4Failover], CimException', 'DHCP 20120,Add-DhcpServerv4Failover');
  }
  if (a.ServerRole && a.LoadBalancePercent != null) fail('Parameter set cannot be resolved using the specified named parameters.', 'InvalidArgument: (:) [Add-DhcpServerv4Failover], ParameterBindingException', 'AmbiguousParameterSet,Add-DhcpServerv4Failover');
  const hot = !!a.ServerRole || a.ReservePercent != null;
  const role = hot ? ['Active', 'Standby'].find((x) => same(x, cell(a.ServerRole || 'Active'))) : null;
  if (hot && !role) fail('Cannot validate argument on parameter \'ServerRole\'. The argument "' + cell(a.ServerRole) + '" does not belong to the set "Active,Standby" specified by the ValidateSet attribute.', 'InvalidData: (:) [Add-DhcpServerv4Failover], ParameterBindingValidationException', 'ParameterArgumentValidationError,Add-DhcpServerv4Failover');
  const f = { name: cell(a.Name), partner, mode: hot ? 'HotStandby' : 'LoadBalance', role, lb: hot ? null : Number(a.LoadBalancePercent ?? 50), reserve: hot ? Number(a.ReservePercent ?? 5) : 0, mclt: parseTs(cell(a.MaxClientLeadTime || '01:00:00')) || 3600, ssi: parseTs(cell(a.StateSwitchInterval || '01:00:00')) || 3600, auto: a.AutoStateTransition != null ? truthy(a.AutoStateTransition) : !!a.StateSwitchInterval, scopes: ids, state: 'Normal', since: null, secret: !!a.SharedSecret };
  d.fo[f.name] = f;
  L.dhcp[partner].fo[f.name] = Object.assign(JSON.parse(JSON.stringify(f)), { partner: h, role: hot ? (role === 'Active' ? 'Standby' : 'Active') : null });
  for (const id of ids) L.dhcp[partner].scopes[id] = JSON.parse(JSON.stringify(d.scopes[id]));
  W.log(L, 'failover', { host: h, name: f.name });
  return a.PassThru ? [foObj(f)] : [];
});
def('Remove-DhcpServerv4Failover', 'Name* ComputerName Force?', { pos: ['Name'], mod: 'DhcpServer' }, (S, a) => {
  const [h, d] = DH(S, a); const k = Object.keys(d.fo).find((n) => same(n, cell(a.Name)));
  if (!k) notFound('Remove-DhcpServerv4Failover', cell(a.Name), 'Failed to get failover relationship ' + cell(a.Name) + ' on DHCP server ' + h + '.', 'DHCP 20116,Remove-DhcpServerv4Failover');
  const f = d.fo[k]; delete d.fo[k];
  const p = S.L.dhcp[f.partner]; if (p) { delete p.fo[k]; for (const id of f.scopes) delete p.scopes[id]; }
  return [];
});
def('Set-DhcpServerv4Failover', 'Name* ReservePercent LoadBalancePercent MaxClientLeadTime AutoStateTransition StateSwitchInterval Mode PartnerDown? ComputerName Force?', { pos: ['Name'], mod: 'DhcpServer' }, (S, a) => {
  const [h, d] = DH(S, a); const f = Object.values(d.fo).find((x) => same(x.name, cell(a.Name)));
  if (!f) notFound('Set-DhcpServerv4Failover', cell(a.Name), 'Failed to get failover relationship ' + cell(a.Name) + ' on DHCP server ' + h + '.', 'DHCP 20116,Set-DhcpServerv4Failover');
  if (a.ReservePercent != null) f.reserve = Number(a.ReservePercent);
  if (a.LoadBalancePercent != null) f.lb = Number(a.LoadBalancePercent);
  if (a.MaxClientLeadTime) f.mclt = parseTs(cell(a.MaxClientLeadTime)) || f.mclt;
  if (a.AutoStateTransition != null) f.auto = truthy(a.AutoStateTransition);
  if (a.StateSwitchInterval) f.ssi = parseTs(cell(a.StateSwitchInterval)) || f.ssi;
  if (a.PartnerDown) { if (f.state !== 'CommunicationInterrupted') fail('The failover relationship ' + f.name + ' is not in the communication interrupted state.', 'InvalidOperation: (:) [Set-DhcpServerv4Failover], CimException', 'DHCP 20124,Set-DhcpServerv4Failover'); f.state = 'PartnerDown'; }
  return [];
});
def('Invoke-DhcpServerv4FailoverReplication', 'Name ScopeId ComputerName Force?', { mod: 'DhcpServer',
  confirm: (S, a) => 'Performing the operation "Replicate" on target "' + cell(a.ScopeId || a.Name || 'all failover scopes') + '".' }, (S, a) => {
  const L = S.L, [h, d] = DH(S, a);
  const fos = Object.values(d.fo).filter((f) => (!a.Name || same(f.name, cell(a.Name))) && (!a.ScopeId || f.scopes.includes(cell(a.ScopeId))));
  if (!fos.length) notFound('Invoke-DhcpServerv4FailoverReplication', cell(a.ScopeId || a.Name), 'Failed to get failover relationship for scope ' + cell(a.ScopeId || a.Name) + ' on DHCP server ' + h + '.', 'DHCP 20116,Invoke-DhcpServerv4FailoverReplication');
  const out = [];
  for (const f of fos) {
    if (!W.dhcpLive(L, f.partner)) fail('Failed to replicate failover scope configuration to partner server ' + f.partner + '. The partner server could not be contacted.', 'NotSpecified: (:) [Invoke-DhcpServerv4FailoverReplication], CimException', 'DHCP 20114,Invoke-DhcpServerv4FailoverReplication');
    for (const id of f.scopes) { if (a.ScopeId && id !== cell(a.ScopeId)) continue; L.dhcp[f.partner].scopes[id] = JSON.parse(JSON.stringify(d.scopes[id])); out.push(id); }
  }
  W.log(L, 'foreplicate', { host: h, scopes: out });
  return out.map((id) => O('DhcpServerv4FailoverReplicationResult', { ScopeId: id, Status: 'Success' }, T('ScopeId', 'Status')));
});
def('Get-DhcpServerv4Lease', 'ScopeId* IPAddress AllLeases? ComputerName', { pos: ['ScopeId'], mod: 'DhcpServer' }, (S, a) => {
  const [h, d] = DH(S, a); getScope(S, d, h, a.ScopeId, 'Get-DhcpServerv4Lease');
  const id = cell(a.ScopeId), list = W.leases(S.L, id);
  W.log(S.L, 'leases', { scope: id });
  const exp = W.us(new Date(W.date(S.L).getTime() + d.scopes[id].lease * 1000));
  return list.map((l) => O('DhcpServerv4Lease', { IPAddress: l.ip, ScopeId: id, ClientId: low(l.mac), HostName: l.name, AddressState: l.state, LeaseExpiryTime: exp }, T('IPAddress', 'ScopeId', 'ClientId', 'HostName', 'AddressState', 'LeaseExpiryTime')));
});
def('Get-DhcpServerv4ScopeStatistics', 'ScopeId ComputerName', { pos: ['ScopeId'], mod: 'DhcpServer' }, (S, a) => {
  const [h, d] = DH(S, a);
  const list = a.ScopeId ? [getScope(S, d, h, a.ScopeId, 'Get-DhcpServerv4ScopeStatistics')] : Object.values(d.scopes);
  return list.map((s) => {
    const total = W.ip2n(s.end) - W.ip2n(s.start) + 1 - s.excl.reduce((x, [p, q]) => x + W.ip2n(q) - W.ip2n(p) + 1, 0);
    const f = W.foFor(S.L, h, s.id); const used = s.id === '10.10.60.0' ? W.leases(S.L, s.id).length : s.id === '10.10.50.0' ? 4 : 0;
    const usable = f && f.mode === 'HotStandby' && f.role === 'Standby' ? Math.round(total * f.reserve / 100) : total;
    return O('DhcpServerv4ScopeStatistics', { ScopeId: s.id, Free: usable - used, InUse: used, PercentageInUse: Math.round(used * 1000 / (usable || 1)) / 10, Reserved: s.res.length, Pending: 0, SuperscopeName: '' }, T('ScopeId', 'Free', 'InUse', 'PercentageInUse', 'Reserved', 'Pending', 'SuperscopeName'));
  });
});

// ================================================================ ActiveDirectory (sous-ensemble utile au socle)
const adId = (L, x) => { const s = cell(x).replace(/^aurora\\/i, ''); const g = Object.keys(L.ad.groups).find((k) => same(k, s)); return g || W.user(s) || (W.host(s.replace(/\$$/, '')) ? W.host(s.replace(/\$$/, '')) + '$' : null); };
def('Get-ADGroupMember', 'Identity* Recursive? Server', { pos: ['Identity'], mod: 'ActiveDirectory' }, (S, a) => {
  const g = Object.keys(S.L.ad.groups).find((k) => same(k, cell(a.Identity)));
  if (!g) notFound('Get-ADGroupMember', cell(a.Identity), 'Cannot find an object with identity: \'' + cell(a.Identity) + '\' under: \'DC=aurora,DC=local\'.', 'ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADIdentityNotFoundException,Microsoft.ActiveDirectory.Management.Commands.GetADGroupMember');
  return S.L.ad.groups[g].map((m) => { const comp = m.endsWith('$'); return O('ADPrincipal', { distinguishedName: comp ? W.dnOf(m.slice(0, -1)) : W.dnOf(m) || 'CN=' + m + ',OU=Groupes,OU=Aurora,DC=aurora,DC=local', name: comp ? m.slice(0, -1) : m, objectClass: comp ? 'computer' : W.user(m) ? 'user' : 'group', SamAccountName: m }, LST('distinguishedName', 'name', 'objectClass', 'SamAccountName')); });
});
def('Add-ADGroupMember', 'Identity* Members* Server', { pos: ['Identity', 'Members'], mod: 'ActiveDirectory' }, (S, a) => {
  const g = Object.keys(S.L.ad.groups).find((k) => same(k, cell(a.Identity)));
  if (!g) notFound('Add-ADGroupMember', cell(a.Identity), 'Cannot find an object with identity: \'' + cell(a.Identity) + '\' under: \'DC=aurora,DC=local\'.', 'ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADIdentityNotFoundException,Microsoft.ActiveDirectory.Management.Commands.AddADGroupMember');
  for (const m of arr(a.Members)) { const id = adId(S.L, m); if (!id) notFound('Add-ADGroupMember', cell(m), 'Cannot find an object with identity: \'' + cell(m) + '\' under: \'DC=aurora,DC=local\'.', 'SetADGroupMember.ValidateMembersParameter,Microsoft.ActiveDirectory.Management.Commands.AddADGroupMember'); if (!S.L.ad.groups[g].includes(id)) S.L.ad.groups[g].push(id); }
  W.log(S.L, 'group', { g }); return [];
});
def('Remove-ADGroupMember', 'Identity* Members* Server', { pos: ['Identity', 'Members'], mod: 'ActiveDirectory',
  confirm: (S, a) => 'Performing the operation "Set" on target "CN=' + cell(a.Identity) + ',OU=Groupes,OU=Aurora,DC=aurora,DC=local".' }, (S, a) => {
  const g = Object.keys(S.L.ad.groups).find((k) => same(k, cell(a.Identity)));
  if (!g) notFound('Remove-ADGroupMember', cell(a.Identity), 'Cannot find an object with identity: \'' + cell(a.Identity) + '\' under: \'DC=aurora,DC=local\'.', 'ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADIdentityNotFoundException,Microsoft.ActiveDirectory.Management.Commands.RemoveADGroupMember');
  for (const m of arr(a.Members)) { const id = adId(S.L, m); if (!id) notFound('Remove-ADGroupMember', cell(m), 'Cannot find an object with identity: \'' + cell(m) + '\' under: \'DC=aurora,DC=local\'.', 'SetADGroupMember.ValidateMembersParameter,Microsoft.ActiveDirectory.Management.Commands.RemoveADGroupMember'); S.L.ad.groups[g] = S.L.ad.groups[g].filter((x) => x !== id); }
  W.log(S.L, 'group', { g }); return [];
});
def('Get-ADComputer', 'Identity Filter Properties Server', { pos: ['Identity'], mod: 'ActiveDirectory' }, (S, a) => {
  const hosts = a.Identity ? [W.host(cell(a.Identity))] : Object.keys(W.HOSTS);
  if (a.Identity && !hosts[0]) notFound('Get-ADComputer', cell(a.Identity), 'Cannot find an object with identity: \'' + cell(a.Identity) + '\' under: \'DC=aurora,DC=local\'.', 'ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADIdentityNotFoundException,Microsoft.ActiveDirectory.Management.Commands.GetADComputer');
  const props = arr(a.Properties).map(cell);
  return hosts.map((h) => { const o = { DistinguishedName: W.dnOf(h), DNSHostName: low(h) + '.aurora.local', Enabled: true, Name: h, ObjectClass: 'computer', SamAccountName: h + '$' }; if (props.some((p) => same(p, 'MemberOf') || p === '*')) o.MemberOf = Object.keys(S.L.ad.groups).filter((g) => S.L.ad.groups[g].includes(h + '$')).map((g) => 'CN=' + g + ',OU=Groupes,OU=Aurora,DC=aurora,DC=local'); if (props.some((p) => same(p, 'OperatingSystem') || p === '*')) o.OperatingSystem = W.hostInfo(h).caption; return O('ADComputer', o, LST(...Object.keys(o))); });
});
def('Get-ADDomainController', 'Identity Filter Discover? Server', { pos: ['Identity'], mod: 'ActiveDirectory' }, (S, a) => ['SRV-AD01', 'SRV-AD02'].filter((h) => !a.Identity || same(h, cell(a.Identity))).map((h) => O('ADDomainController', { ComputerObjectDN: W.dnOf(h), Domain: 'aurora.local', Enabled: true, Forest: 'aurora.local', HostName: low(h) + '.aurora.local', IPv4Address: W.hostInfo(h).ip, IsGlobalCatalog: true, IsReadOnly: false, Name: h, OperatingSystem: 'Windows Server 2025 Datacenter', OperationMasterRoles: h === 'SRV-AD01' ? ['SchemaMaster', 'DomainNamingMaster', 'PDCEmulator', 'RIDMaster', 'InfrastructureMaster'] : [], Site: 'Siege' }, LST('ComputerObjectDN', 'Domain', 'Enabled', 'Forest', 'HostName', 'IPv4Address', 'IsGlobalCatalog', 'IsReadOnly', 'Name', 'OperatingSystem', 'OperationMasterRoles', 'Site'))));

// ================================================================ GroupPolicy
const GP = M('GroupPolicy');
const gpoObj = (g) => O('Gpo', { DisplayName: g.name, DomainName: 'aurora.local', Owner: g.owner, Id: low(g.id), GpoStatus: g.status, Description: g.comment, CreationTime: g.created, ModificationTime: g.modified, UserVersion: 'AD Version: ' + g.ver.u + ', SysVol Version: ' + g.ver.u, ComputerVersion: 'AD Version: ' + g.ver.c + ', SysVol Version: ' + g.ver.c, WmiFilter: g.wmi || '' }, LST('DisplayName', 'DomainName', 'Owner', 'Id', 'GpoStatus', 'Description', 'CreationTime', 'ModificationTime', 'UserVersion', 'ComputerVersion', 'WmiFilter'), { $gpo: g.name });
function gpoRow(S, g) {
  const o = gpoObj(g);
  Object.defineProperty(o, '$set', { value: (k, v) => {
    if (same(k, 'GpoStatus')) {
      const st = ['AllSettingsEnabled', 'AllSettingsDisabled', 'UserSettingsDisabled', 'ComputerSettingsDisabled'].find((x) => same(x, cell(v)));
      if (!st) fail('Exception setting "GpoStatus": "Cannot convert value "' + cell(v) + '" to type "Microsoft.GroupPolicy.GpoStatus". Error: "Unable to match the identifier name ' + cell(v) + ' to a valid enumerator name. Specify one of the following enumerator names and try again:\nUserSettingsDisabled, ComputerSettingsDisabled, AllSettingsEnabled, AllSettingsDisabled""', 'NotSpecified: (:) [], SetValueInvocationException', 'ExceptionWhenSetting');
      g.status = st; g.modified = W.us(W.date(S.L)); W.log(S.L, 'gpostatus', { gpo: g.name, st }); return;
    }
    if (same(k, 'Description')) { g.comment = cell(v); return; }
    fail('\'' + k + '\' is a ReadOnly property.', 'InvalidOperation: (:) [], RuntimeException', 'PropertyAssignmentException');
  } });
  return o;
}
function getGpo(S, a, cmd, input) {
  if (input && input.length && input[0].$gpo) return W.gpo(S.L, input[0].$gpo);
  const key = a.Name ?? a.Guid ?? a.Id;
  const g = key != null ? W.gpo(S.L, cell(isObj(key) ? key.DisplayName : key)) : null;
  if (!g) fail('GPO with ' + (a.Guid ? 'ID {' + cell(a.Guid) + '}' : 'name ' + cell(key)) + ' was not found in the aurora.local domain.', 'ObjectNotFound: (Microsoft.Group...etGpoCommand:GetGpoCommand) [' + cmd + '], ArgumentException', 'GpoWithNameNotFound,Microsoft.GroupPolicy.Commands.' + cmd.replace('-', '') + 'Command');
  return g;
}
function somArg(S, v, cmd) {
  const dn = W.normDn(cell(v));
  if (!W.ouExists(dn)) fail('The "' + cell(v) + '" Scope of Management (SOM) does not exist in the aurora.local domain. Specify a valid SOM and then run the command again.', 'InvalidArgument: (:) [' + cmd + '], ArgumentException', 'SomDoesNotExist,Microsoft.GroupPolicy.Commands.' + cmd.replace('-', '') + 'Command');
  return dn;
}
def('Get-GPO', 'Name Guid All? Domain Server', Object.assign({ pos: ['Name'], alias: { DisplayName: 'Name', Id: 'Guid' } }, GP), (S, a) => {
  if (a.All) return Object.values(S.L.gp.gpos).sort((x, y) => x.name.localeCompare(y.name)).map((g) => gpoRow(S, g));
  if (a.Name == null && a.Guid == null) return askMissing(S, lookup('Get-GPO'), lex('Get-GPO'), 'Guid');
  return [gpoRow(S, getGpo(S, a, 'Get-GPO'))];
});
def('New-GPO', 'Name* Comment Domain Server StarterGpoName', Object.assign({ pos: ['Name'] }, GP), (S, a) => {
  const n = cell(a.Name);
  if (W.gpo(S.L, n)) fail('A GPO named "' + n + '" already exists in the aurora.local domain.', 'InvalidArgument: (:) [New-GPO], ArgumentException', 'GpoWithNameAlreadyExists,Microsoft.GroupPolicy.Commands.NewGpoCommand');
  const g = W.newGpo(n, { comment: cell(a.Comment || ''), created: W.us(W.date(S.L)), modified: W.us(W.date(S.L)) });
  S.L.gp.gpos[n] = g; W.log(S.L, 'gpo', { name: n });
  return [gpoRow(S, g)];
});
def('Remove-GPO', 'Name Guid Domain KeepLinks?', Object.assign({ pos: ['Name'], confirm: (S, a) => 'Performing the operation "Remove-GPO" on target "' + cell(a.Name || a.Guid) + '".' }, GP), (S, a) => {
  const g = getGpo(S, a, 'Remove-GPO');
  if (/^Default Domain/.test(g.name)) fail('The Default Domain Policy and Default Domain Controllers Policy cannot be deleted.', 'InvalidOperation: (:) [Remove-GPO], InvalidOperationException', 'DeleteDefaultGpo,Microsoft.GroupPolicy.Commands.RemoveGpoCommand');
  delete S.L.gp.gpos[g.name]; if (!a.KeepLinks) S.L.gp.links = S.L.gp.links.filter((k) => k.gpo !== g.name);
  return [];
});
const linkObj = (g, k) => O('GpoLink', { GpoId: low(g.id), DisplayName: g.name, Enabled: k.on, Enforced: k.enf, Target: k.som, Order: k.order }, LST('GpoId', 'DisplayName', 'Enabled', 'Enforced', 'Target', 'Order'));
def('New-GPLink', 'Name Guid Target* LinkEnabled Enforced Order Domain', Object.assign({ pos: ['Name', 'Target'], pipe: true }, GP), (S, a, input) => {
  const g = getGpo(S, a, 'New-GPLink', input), som = somArg(S, a.Target, 'New-GPLink');
  if (S.L.gp.links.some((k) => same(k.gpo, g.name) && same(k.som, som))) fail('The GPO named \'' + g.name + '\' is already linked to a Scope of Management with Path \'' + som + '\'.', 'InvalidArgument: (:) [New-GPLink], ArgumentException', 'GpoLinkAlreadyExists,Microsoft.GroupPolicy.Commands.NewGPLinkCommand');
  const k = W.linkGpo(S.L, g.name, som, { on: a.LinkEnabled == null || yn(cell(a.LinkEnabled)) !== false, enf: a.Enforced != null && yn(cell(a.Enforced)) === true, order: a.Order ? Number(a.Order) : undefined });
  W.log(S.L, 'link', { gpo: g.name, som });
  return [linkObj(g, k)];
});
def('Set-GPLink', 'Name Guid Target* LinkEnabled Enforced Order Domain', Object.assign({ pos: ['Name', 'Target'], pipe: true }, GP), (S, a, input) => {
  const g = getGpo(S, a, 'Set-GPLink', input), som = somArg(S, a.Target, 'Set-GPLink');
  const k = S.L.gp.links.find((x) => same(x.gpo, g.name) && same(x.som, som));
  if (!k) fail('The GPO named \'' + g.name + '\' is not linked to the Scope of Management with Path \'' + som + '\'.', 'InvalidArgument: (:) [Set-GPLink], ArgumentException', 'GpoLinkNotFound,Microsoft.GroupPolicy.Commands.SetGPLinkCommand');
  if (a.LinkEnabled != null) k.on = yn(cell(a.LinkEnabled)) !== false;
  if (a.Enforced != null) k.enf = yn(cell(a.Enforced)) === true;
  if (a.Order != null) { const list = W.linksOf(S.L, som).filter((x) => x !== k); list.splice(Number(a.Order) - 1, 0, k); list.forEach((x, i) => { x.order = i + 1; }); }
  W.log(S.L, 'link', { gpo: g.name, som });
  return [linkObj(g, k)];
});
def('Remove-GPLink', 'Name Guid Target* Domain', Object.assign({ pos: ['Name', 'Target'] }, GP), (S, a) => {
  const g = getGpo(S, a, 'Remove-GPLink'), som = somArg(S, a.Target, 'Remove-GPLink');
  if (!S.L.gp.links.some((x) => same(x.gpo, g.name) && same(x.som, som))) fail('The GPO named \'' + g.name + '\' is not linked to the Scope of Management with Path \'' + som + '\'.', 'InvalidArgument: (:) [Remove-GPLink], ArgumentException', 'GpoLinkNotFound,Microsoft.GroupPolicy.Commands.RemoveGPLinkCommand');
  W.unlink(S.L, g.name, som); W.log(S.L, 'link', { gpo: g.name, som, removed: true });
  return [];
});
function inhObj(S, som) {
  const own = W.linksOf(S.L, som).map((k) => k.gpo);
  const inh = W.processing(S.L, W.chain(som)).slice().reverse().map((e) => e.k.gpo);
  return O('Som', { Name: low(W.ouName(som)), ContainerType: same(som, W.DN) ? 'Domain' : 'OU', Path: low(som), GpoInheritanceBlocked: S.L.gp.block[som] ? 'Yes' : 'No', GpoLinks: own, InheritedGpoLinks: [...new Set(inh)] }, LST('Name', 'ContainerType', 'Path', 'GpoInheritanceBlocked', 'GpoLinks', 'InheritedGpoLinks'));
}
def('Get-GPInheritance', 'Target* Domain', Object.assign({ pos: ['Target'] }, GP), (S, a) => [inhObj(S, somArg(S, a.Target, 'Get-GPInheritance'))]);
def('Set-GPInheritance', 'Target* IsBlocked* Domain', Object.assign({ pos: ['Target'] }, GP), (S, a) => {
  const som = somArg(S, a.Target, 'Set-GPInheritance');
  if (same(som, W.DN)) fail('Inheritance cannot be blocked at the domain level.', 'InvalidArgument: (:) [Set-GPInheritance], ArgumentException', 'InvalidSom,Microsoft.GroupPolicy.Commands.SetGPInheritanceCommand');
  const b = yn(cell(a.IsBlocked)); need(b != null, 'Cannot validate argument on parameter \'IsBlocked\'. Specify Yes or No.');
  if (b) S.L.gp.block[som] = true; else delete S.L.gp.block[som];
  W.log(S.L, 'inherit', { som, b });
  return [inhObj(S, som)];
});
const TTYPE = (L, t) => (W.short(t) in W.WELLKNOWN ? 'WellKnownGroup' : W.user(t) ? 'User' : W.host(t) ? 'Computer' : 'Group');
const permObj = (L, p) => O('GPPermission', { Trustee: W.short(p.t), TrusteeType: TTYPE(L, p.t), Permission: p.l, Inherited: false }, LST('Trustee', 'TrusteeType', 'Permission', 'Inherited'));
def('Get-GPPermission', 'Name Guid All? TargetName TargetType Domain', Object.assign({ pos: ['Name'], alias: { Get: 'All' } }, GP), (S, a) => {
  const g = getGpo(S, a, 'Get-GPPermission');
  if (a.All) return g.perms.map((p) => permObj(S.L, p));
  need(a.TargetName, 'Parameter set cannot be resolved using the specified named parameters.');
  const p = g.perms.find((x) => same(W.short(x.t), W.short(cell(a.TargetName))));
  if (!p) fail('The permissions for the GPO "' + g.name + '" for the trustee "' + cell(a.TargetName) + '" could not be found.', 'ObjectNotFound: (:) [Get-GPPermission], ArgumentException', 'TrusteeNotFound,Microsoft.GroupPolicy.Commands.GetGPPermissionCommand');
  return [permObj(S.L, p)];
});
alias('Get-GPPermissions', 'Get-GPPermission');
def('Set-GPPermission', 'Name Guid All? TargetName* TargetType* PermissionLevel* Replace? Domain', Object.assign({ pos: ['Name'] }, GP), (S, a) => {
  const g = getGpo(S, a, 'Set-GPPermission');
  const lvl = W.LEVELS.find((x) => same(x, cell(a.PermissionLevel)));
  if (!lvl) fail('Cannot bind parameter \'PermissionLevel\'. Cannot convert value "' + cell(a.PermissionLevel) + '" to type "Microsoft.GroupPolicy.GPPermissionType". Error: "Unable to match the identifier name ' + cell(a.PermissionLevel) + ' to a valid enumerator name. Specify one of the following enumerator names and try again:\nNone, GpoApply, GpoRead, GpoEdit, GpoEditDeleteModifySecurity, GpoCustom, WmiFilterEdit, WmiFilterEditAll, WmiFilterCustom, StarterGpoRead, StarterGpoEdit, StarterGpoFullControl, StarterGpoCustom, SomCreateWmiFilter, SomWmiFilterFullControl, SomCreateGpo, SomCreateStarterGpo, SomLogging, SomPlanning, SomLink"', 'InvalidArgument: (:) [Set-GPPermission], ParameterBindingException', 'CannotConvertArgumentNoMessage,Microsoft.GroupPolicy.Commands.SetGPPermissionCommand');
  const t = W.short(cell(a.TargetName));
  if (!W.principalExists(S.L, t)) fail('Trustee "' + cell(a.TargetName) + '" could not be found or is invalid.', 'InvalidArgument: (:) [Set-GPPermission], ArgumentException', 'TrusteeNotFound,Microsoft.GroupPolicy.Commands.SetGPPermissionCommand');
  const r = W.setPerm(S.L, g, t, lvl, !!a.Replace);
  if (r === 'exists') fail('The trustee "' + t + '" already has a permission level of "' + g.perms.find((x) => same(W.short(x.t), t)).l + '" or higher on the GPO "' + g.name + '". To lower the permission level, use the Replace parameter.', 'InvalidOperation: (:) [Set-GPPermission], InvalidOperationException', 'HigherPermissionExists,Microsoft.GroupPolicy.Commands.SetGPPermissionCommand');
  W.log(S.L, 'gpperm', { gpo: g.name, t, lvl });
  return [gpoRow(S, g)];
});
alias('Set-GPPermissions', 'Set-GPPermission');
const HIVE = (k) => (/^HKLM\\/i.test(k) ? ['LocalMachine', 'HKEY_LOCAL_MACHINE', 'c'] : /^HKCU\\/i.test(k) ? ['CurrentUser', 'HKEY_CURRENT_USER', 'u'] : null);
const regObj = (r) => { const [hv, full] = HIVE(r.key); return O('PolicyRegistrySetting', { KeyPath: r.key.replace(/^HK(LM|CU)\\/i, ''), FullKeyPath: full + '\\' + r.key.replace(/^HK(LM|CU)\\/i, ''), Hive: hv, PolicyState: 'Set', Value: r.value, Type: r.type, ValueName: r.val, HasValue: true }, LST('KeyPath', 'FullKeyPath', 'Hive', 'PolicyState', 'Value', 'Type', 'ValueName', 'HasValue')); };
const normKey = (k) => cell(k).replace(/^HKEY_LOCAL_MACHINE/i, 'HKLM').replace(/^HKEY_CURRENT_USER/i, 'HKCU').replace(/\\+$/, '');
def('Set-GPRegistryValue', 'Name Guid Key* ValueName Value Type Domain Additive?', Object.assign({ pos: ['Name'] }, GP), (S, a) => {
  const g = getGpo(S, a, 'Set-GPRegistryValue'), key = normKey(a.Key), h = HIVE(key);
  if (!h) fail('The key ' + key + ' is not valid. The key must begin with HKLM or HKCU.', 'InvalidArgument: (:) [Set-GPRegistryValue], ArgumentException', 'InvalidKeyPath,Microsoft.GroupPolicy.Commands.SetGPRegistryValueCommand');
  need(a.ValueName != null && a.Value != null && a.Type, 'The ValueName, Value and Type parameters must be specified together.');
  const type = ['String', 'ExpandString', 'Binary', 'DWord', 'MultiString', 'QWord'].find((x) => same(x, cell(a.Type)));
  if (!type) fail('Cannot bind parameter \'Type\'. Cannot convert value "' + cell(a.Type) + '" to type "Microsoft.Win32.RegistryValueKind".', 'InvalidArgument: (:) [Set-GPRegistryValue], ParameterBindingException', 'CannotConvertArgumentNoMessage,Microsoft.GroupPolicy.Commands.SetGPRegistryValueCommand');
  const real = W.ADMX.find((x) => same(x.key, key)) ? W.ADMX.find((x) => same(x.key, key)).key : key;
  let value = a.Value;
  if (type === 'DWord' || type === 'QWord') { value = Number(value); if (isNaN(value)) fail('Cannot convert value to type "System.Int32".', 'InvalidArgument: (:) [Set-GPRegistryValue], ArgumentException', 'InvalidValue,Microsoft.GroupPolicy.Commands.SetGPRegistryValueCommand'); } else value = cell(value);
  W.setReg(S.L, g, h[2], real, cell(a.ValueName), type, value);
  W.log(S.L, 'gpreg', { gpo: g.name, key: real, val: cell(a.ValueName) });
  return [gpoRow(S, g)];
});
def('Get-GPRegistryValue', 'Name Guid Key* ValueName Domain', Object.assign({ pos: ['Name'] }, GP), (S, a) => {
  const g = getGpo(S, a, 'Get-GPRegistryValue'), key = normKey(a.Key);
  const rows = g.reg.filter((r) => (same(r.key, key) || low(r.key).startsWith(low(key) + '\\')) && (a.ValueName == null || same(r.val, cell(a.ValueName))));
  if (!rows.length) fail('The following key or value could not be found: ' + key + (a.ValueName ? ' ' + cell(a.ValueName) : '') + '. Make sure that the key or value is specified correctly.', 'InvalidArgument: (Microsoft.Group...ryValueCommand:GetGPRegistryValueCommand) [Get-GPRegistryValue], ArgumentException', 'UnableToRetrievePolicyRegistryItem,Microsoft.GroupPolicy.Commands.GetGPRegistryValueCommand');
  return rows.map(regObj);
});
def('Remove-GPRegistryValue', 'Name Guid Key* ValueName Domain', Object.assign({ pos: ['Name'] }, GP), (S, a) => {
  const g = getGpo(S, a, 'Remove-GPRegistryValue'), key = normKey(a.Key), h = HIVE(key);
  const n = h ? W.delReg(S.L, g, h[2], key, a.ValueName != null ? cell(a.ValueName) : null) : 0;
  if (!n) fail('The following key or value could not be found: ' + key + '. Make sure that the key or value is specified correctly.', 'InvalidArgument: (:) [Remove-GPRegistryValue], ArgumentException', 'UnableToRetrievePolicyRegistryItem,Microsoft.GroupPolicy.Commands.RemoveGPRegistryValueCommand');
  W.log(S.L, 'gpreg', { gpo: g.name, removed: true });
  return [gpoRow(S, g)];
});
function gpoXml(S, g) {
  const lines = ['<?xml version="1.0" encoding="utf-16"?>', '<GPO xmlns="http://www.microsoft.com/GroupPolicy/Settings">', '  <Identifier><Identifier>{' + g.id + '}</Identifier><Domain>aurora.local</Domain></Identifier>', '  <Name>' + g.name + '</Name>', '  <ModifiedTime>' + g.modified + '</ModifiedTime>', '  <FilterName>' + (g.wmi || '') + '</FilterName>'];
  for (const side of ['c', 'u']) {
    lines.push('  <' + (side === 'c' ? 'Computer' : 'User') + '>', '    <VersionDirectory>' + g.ver[side] + '</VersionDirectory>', '    <Enabled>' + (!W.sideOff(g, side)) + '</Enabled>');
    for (const r of g.reg.filter((x) => x.side === side)) { const a = W.admxFor(r.key, r.val); lines.push('    <Policy><Name>' + (a ? a.name : r.key + '\\' + r.val) + '</Name><State>' + (a ? W.admxState(g, a).state.replace('Activé', 'Enabled').replace('Désactivé', 'Disabled') : 'Enabled') + '</State><Value>' + r.value + '</Value></Policy>'); }
    if (side === 'u') for (const p of g.prefs) lines.push('    <DriveMapSettings><Drive name="' + p.letter + ':" path="' + p.path + '" label="' + p.label + '"/></DriveMapSettings>');
    if (side === 'c') for (const s of g.sec) lines.push('    <SecuritySettings><Name>' + s[1] + '</Name><Setting>' + s[2] + '</Setting></SecuritySettings>');
    lines.push('  </' + (side === 'c' ? 'Computer' : 'User') + '>');
  }
  lines.push('  <LinksTo>' + S.L.gp.links.filter((k) => k.gpo === g.name).map((k) => '<SOMPath>' + k.som + '</SOMPath><Enabled>' + k.on + '</Enabled><NoOverride>' + k.enf + '</NoOverride>').join('') + '</LinksTo>', '</GPO>');
  return lines;
}
def('Get-GPOReport', 'Name Guid All? ReportType* Path Domain', Object.assign({ pos: ['Name', 'ReportType'] }, GP), (S, a) => {
  const rt = ['Xml', 'Html'].find((x) => same(x, cell(a.ReportType)));
  need(rt, 'Cannot bind parameter \'ReportType\'. Specify Xml or Html.');
  const gs = a.All ? Object.values(S.L.gp.gpos) : [getGpo(S, a, 'Get-GPOReport')];
  const text = gs.map((g) => gpoXml(S, g).join('\n')).join('\n');
  if (a.Path) { writeFile(S, cell(a.Path), text, false); W.log(S.L, 'gporeport', { gpo: gs.map((g) => g.name) }); return []; }
  return rt === 'Xml' ? text.split('\n') : ['<html dir="ltr" xmlns:v="urn:schemas-microsoft-com:vml" gpmc_reportInitialized="false">', '<head><title>' + gs[0].name + '</title></head>', '... (' + text.length + ' caractères ; utilise -Path pour enregistrer le rapport)', '</html>'];
});
def('Backup-GPO', 'Name Guid All? Path* Comment Domain', Object.assign({ pos: ['Name'] }, GP), (S, a) => {
  const p = absPath(S, cell(a.Path));
  if (!dirExists(S, p)) fail('The system cannot find the path specified. (Exception from HRESULT: 0x80070003)', 'InvalidOperation: (Microsoft.Group...ackupGpoCommand:BackupGpoCommand) [Backup-GPO], DirectoryNotFoundException', 'UnableToBackupGpo,Microsoft.GroupPolicy.Commands.BackupGpoCommand');
  const gs = a.All ? Object.values(S.L.gp.gpos) : [getGpo(S, a, 'Backup-GPO')];
  const at = W.us(W.date(S.L));
  S.L.gp.backups.push({ id: W.guid('bk' + S.L.clock + gs.length), path: p, at, all: !!a.All, count: gs.length, comment: cell(a.Comment || '') });
  W.log(S.L, 'backup', { path: p, n: gs.length });
  return gs.map((g) => O('GpoBackup', { DisplayName: g.name, GpoId: low(g.id), Id: low(W.guid(g.name + S.L.clock)), BackupDirectory: p, CreationTime: at, DomainName: 'aurora.local', Comment: cell(a.Comment || '') }, LST('DisplayName', 'GpoId', 'Id', 'BackupDirectory', 'CreationTime', 'DomainName', 'Comment')));
});
def('Invoke-GPUpdate', 'Computer Target Force? RandomDelayInMinutes AsJob? Boot? LogOff?', Object.assign({ pos: ['Computer'] }, GP), (S, a) => {
  const hosts = a.Computer ? arr(a.Computer).map((x) => W.host(cell(x)) || fail('Computer "' + cell(x) + '" is not reachable. Make sure the computer is turned on and that the Remote Scheduled Tasks Management firewall rules are enabled.', 'OperationStopped: (:) [Invoke-GPUpdate], COMException', 'COMException,Microsoft.GroupPolicy.Commands.InvokeGPUpdateCommand')) : [here(S)];
  const target = a.Target ? low(cell(a.Target)) : 'both';
  for (const h of hosts) {
    const delay = a.RandomDelayInMinutes != null ? Number(a.RandomDelayInMinutes) : 10;
    if (delay > 0) S.L.pend.push({ host: h, at: S.L.clock + 60 + (h.length * 37 % (delay * 60)) });
    else W.gpupdate(S.L, h, target, 'remote');
    W.log(S.L, 'gpupdate', { host: h, now: delay === 0 });
  }
  return [];
});
def('Get-GPResultantSetOfPolicy', 'Computer User ReportType* Path*', Object.assign({}, GP), (S, a) => {
  const h = a.Computer ? W.host(cell(a.Computer)) : here(S);
  if (!h) fail('The RPC server is unavailable. (Exception from HRESULT: 0x800706BA)', 'OperationStopped: (:) [Get-GPResultantSetOfPolicy], COMException', 'System.Runtime.InteropServices.COMException,Microsoft.GroupPolicy.Commands.GetGPResultantSetOfPolicyCommand');
  const u = a.User ? W.user(cell(a.User)) : null;
  const ap = S.L.applied[h];
  if (u && (!ap || !ap.u || ap.u.user !== u)) fail('The user "AURORA\\' + (u || cell(a.User)) + '" does not have RSOP data.', 'InvalidOperation: (:) [Get-GPResultantSetOfPolicy], ArgumentException', 'NoRsopData,Microsoft.GroupPolicy.Commands.GetGPResultantSetOfPolicyCommand');
  writeFile(S, cell(a.Path), rsopReport(S, h, !!u).join('\n'), false);
  W.log(S.L, 'rsop', { host: h, user: u, file: absPath(S, cell(a.Path)) });
  return [O('RsopReport', { RsopMode: 'Logging', Namespace: '\\\\' + h + '\\Root\\Rsop\\NS' + W.guid(h + S.L.clock).slice(0, 8), LoggingComputer: h, LoggingUser: u ? 'AURORA\\' + u : '', LoggingMode: u ? 'UserAndComputer' : 'Computer' }, LST('RsopMode', 'Namespace', 'LoggingComputer', 'LoggingUser', 'LoggingMode'))];
});
function rsopReport(S, h, withUser) {
  const ap = S.L.applied[h] || W.gpupdate(S.L, h, 'both', 'boot');
  return gpresultText(S, h, ap, withUser ? 'both' : 'computer');
}
function gpresultText(S, h, ap, scope) {
  const i = W.hostInfo(h), d = W.date(S.L, S.L.clock - (ap.at || 0));
  const role = i.pt === 1 ? 'Member Workstation' : i.pt === 2 ? 'Primary Domain Controller' : 'Member Server';
  const out = ['', 'Microsoft (R) Windows (R) Operating System Group Policy Result tool v2.0', '\u00a9 Microsoft Corporation. All rights reserved.', '', 'Created on \u200e' + W.us(W.date(S.L)).replace(' ', ' at '), '', ''];
  const u = ap.u && ap.u.user;
  out.push('RSOP data for ' + (u ? 'AURORA\\' + u : 'AURORA\\' + h + '$') + ' on ' + h + ' : Logging Mode', '-'.repeat(('RSOP data for ' + (u ? 'AURORA\\' + u : 'AURORA\\' + h + '$') + ' on ' + h + ' : Logging Mode').length), '',
    'OS Configuration:            ' + role, 'OS Version:                  ' + i.version, 'Site Name:                   ' + i.site, 'Roaming Profile:             N/A', 'Local Profile:               ' + (u ? 'C:\\Users\\' + u : 'N/A'), 'Connected over a slow link?: No', '', '');
  const when = W.us(d).replace(' ', ' at ');
  const block = (title, dn, res, groups) => {
    out.push(title, '-'.repeat(title.length + 1), '    ' + dn, '    Last time Group Policy was applied: ' + when, '    Group Policy was applied from:      srv-ad01.aurora.local', '    Group Policy slow link threshold:   500 kbps', '    Domain Name:                        AURORA', '    Domain Type:                        Windows 2008 or later', '',
      '    Applied Group Policy Objects', '    -----------------------------');
    const ap2 = res.applied.slice().reverse();
    if (!ap2.length) out.push('        N/A');
    for (const x of ap2) out.push('        ' + x.n);
    out.push('', '    The following GPOs were not applied because they were filtered out', '    -------------------------------------------------------------------');
    for (const x of res.denied) out.push('        ' + x.n, '            Filtering:  ' + x.why, '');
    out.push('    The ' + (title.startsWith('COMPUTER') ? 'computer' : 'user') + ' is a part of the following security groups', '    ' + '-'.repeat(title.startsWith('COMPUTER') ? 55 : 51));
    for (const g of groups) out.push('        ' + g);
    out.push('');
  };
  const nice = (set) => [...set].filter((g) => !/\$$/.test(g) && g !== h).map((g) => (g in W.WELLKNOWN ? (W.WELLKNOWN[g] ? W.WELLKNOWN[g] + '\\' + g : g) : 'AURORA\\' + g)).sort();
  if (scope !== 'user' && ap.c) block('COMPUTER SETTINGS', W.dnOf(h), ap.c, nice(W.token(S.L, h)).concat(['System Mandatory Level']));
  if (scope !== 'computer') {
    if (ap.u) { if (ap.u.loopback) out.push('USER SETTINGS (loopback processing mode: ' + (ap.u.loopback === 2 ? 'Replace' : 'Merge') + ')'); block('USER SETTINGS', W.dnOf(ap.u.user), ap.u, nice(W.groupsOf(S.L, ap.u.user)).concat(['Medium Mandatory Level'])); }
    else out.push('USER SETTINGS', '-------------', '    The user does not have RSOP data.', '');
  }
  return out;
}

// ================================================================ SmbShare
const SMB = M('SmbShare');
const DEFSH = (h) => [['ADMIN$', 'C:\\Windows', 'Remote Admin'], ['C$', 'C:\\', 'Default share'], ['D$', 'D:\\', 'Default share'], ['IPC$', '', 'Remote IPC']].concat(W.isDC(h) ? [['NETLOGON', 'C:\\Windows\\SYSVOL\\sysvol\\aurora.local\\SCRIPTS', 'Logon server share'], ['SYSVOL', 'C:\\Windows\\SYSVOL\\sysvol', 'Logon server share']] : []);
const shareObj = (h, name, s, cim) => O('SmbShare', Object.assign({ Name: name, ScopeName: '*', Path: s.path, Description: s.desc }, cim ? { PSComputerName: h } : {}), T(...['Name', 'ScopeName', 'Path', 'Description'].concat(cim ? ['PSComputerName'] : [])), { $hidden: { FolderEnumerationMode: s.abe ? 'AccessBased' : 'Unrestricted', CachingMode: s.cache || 'Manual', EncryptData: false, ContinuouslyAvailable: false, CurrentUsers: 0, ShareState: 'Online' }, $share: [h, name] });
const fsOf = (S, h, cmd) => { const fs = W.fs(S.L, h); if (!fs) fail('The specified server ' + h + ' does not host the file server role used by this lab.', 'ObjectNotFound: (' + h + ':String) [' + cmd + '], CimException', 'Windows System Error 2,' + cmd); return fs; };
def('Get-SmbShare', 'Name CimSession Special?', Object.assign({ pos: ['Name'] }, SMB), (S, a) => {
  const h = target(S, a, 'CimSession'); const fs = W.fs(S.L, h);
  const rows = DEFSH(h).filter((x) => x[0] !== 'D$' || fs).map((x) => shareObj(h, x[0], { path: x[1], desc: x[2] }, !!a.CimSession)).concat(fs ? Object.keys(fs.shares).map((n) => shareObj(h, n, fs.shares[n], !!a.CimSession)) : []);
  if (a.Name) { const r = rows.filter((x) => arr(a.Name).some((n) => wild(x.Name, cell(n)))); if (!r.length) notFound('Get-SmbShare', cell(a.Name), 'No MSFT_SMBShare objects found with property \'Name\' equal to \'' + cell(a.Name) + '\'.  Verify the value of the property and retry.', 'Windows System Error 2,Get-SmbShare'); return r; }
  return rows.sort((x, y) => x.Name.localeCompare(y.Name));
});
const RIGHTS = { full: 'Full', change: 'Change', read: 'Read' };
def('New-SmbShare', 'Name* Path* Description FullAccess ChangeAccess ReadAccess NoAccess FolderEnumerationMode CachingMode EncryptData CimSession ContinuouslyAvailable Temporary?', Object.assign({ pos: ['Name', 'Path'] }, SMB), (S, a) => {
  const h = target(S, a, 'CimSession'), fs = fsOf(S, h, 'New-SmbShare'), name = cell(a.Name), p = W.normPath(cell(a.Path));
  if (!W.dirKey(fs, p)) fail('The system cannot find the file specified.', 'ObjectNotFound: (MSFT_SMBShare:ROOT/Microsoft/Windows/SMB/MSFT_SMBShare) [New-SmbShare], CimException', 'Windows System Error 2,New-SmbShare');
  if (W.shareKey(S.L, h, name)) fail('The name has already been shared.', 'ResourceExists: (MSFT_SMBShare:ROOT/Microsoft/Windows/SMB/MSFT_SMBShare) [New-SmbShare], CimException', 'Windows System Error 2118,New-SmbShare');
  const acc = [];
  for (const [k, r] of [['FullAccess', 'Full'], ['ChangeAccess', 'Change'], ['ReadAccess', 'Read']]) for (const x of arr(a[k])) acc.push({ a: W.short(cell(x)), r });
  for (const x of arr(a.NoAccess)) acc.push({ a: W.short(cell(x)), r: 'Full', deny: true });
  for (const x of acc) if (!W.principalExists(S.L, x.a)) fail('No mapping between account names and security IDs was done.', 'InvalidArgument: (MSFT_SMBShare:ROOT/Microsoft/Windows/SMB/MSFT_SMBShare) [New-SmbShare], CimException', 'Windows System Error 1332,New-SmbShare');
  const s = { path: W.dirKey(fs, p), desc: cell(a.Description || ''), abe: same(cell(a.FolderEnumerationMode || ''), 'AccessBased'), cache: cell(a.CachingMode || 'Manual'), acc: acc.length ? acc : [{ a: 'Everyone', r: 'Read' }] };
  fs.shares[name] = s;
  W.log(S.L, 'share', { host: h, name });
  return [shareObj(h, name, s, !!a.CimSession)];
});
def('Set-SmbShare', 'Name* FolderEnumerationMode CachingMode Description EncryptData CimSession Force?', Object.assign({ pos: ['Name'], confirm: (S, a) => 'Performing the operation "Modify" on target "*,' + cell(a.Name) + '".' }, SMB), (S, a) => {
  const h = target(S, a, 'CimSession'), k = W.fs(S.L, h) && W.shareKey(S.L, h, cell(a.Name));
  if (!k) notFound('Set-SmbShare', cell(a.Name), 'No MSFT_SMBShare objects found with property \'Name\' equal to \'' + cell(a.Name) + '\'.  Verify the value of the property and retry.', 'Windows System Error 2,Set-SmbShare');
  const s = W.fs(S.L, h).shares[k];
  if (a.FolderEnumerationMode) { const m = ['AccessBased', 'Unrestricted'].find((x) => same(x, cell(a.FolderEnumerationMode))); need(m, 'Cannot validate argument on parameter \'FolderEnumerationMode\'. The argument "' + cell(a.FolderEnumerationMode) + '" does not belong to the set "AccessBased,Unrestricted".'); s.abe = m === 'AccessBased'; }
  if (a.CachingMode) s.cache = cell(a.CachingMode);
  if (a.Description) s.desc = cell(a.Description);
  W.log(S.L, 'share', { host: h, name: k });
  return [];
});
def('Remove-SmbShare', 'Name* CimSession Force?', Object.assign({ pos: ['Name'], confirm: (S, a) => 'Performing the operation "Remove-Share" on target "*,' + cell(a.Name) + '".' }, SMB), (S, a) => {
  const h = target(S, a, 'CimSession'), k = W.fs(S.L, h) && W.shareKey(S.L, h, cell(a.Name));
  if (!k) notFound('Remove-SmbShare', cell(a.Name), 'No MSFT_SMBShare objects found with property \'Name\' equal to \'' + cell(a.Name) + '\'.  Verify the value of the property and retry.', 'Windows System Error 2,Remove-SmbShare');
  delete W.fs(S.L, h).shares[k]; return [];
});
const accRows = (h, name, s) => s.acc.map((x) => O('SmbShareAccessControlEntry', { Name: name, ScopeName: '*', AccountName: W.qualify(x.a), AccessControlType: x.deny ? 'Deny' : 'Allow', AccessRight: x.r }, T('Name', 'ScopeName', 'AccountName', 'AccessControlType', 'AccessRight')));
def('Get-SmbShareAccess', 'Name* CimSession', Object.assign({ pos: ['Name'], pipe: true }, SMB), (S, a, input) => {
  const h = input.length && input[0].$share ? input[0].$share[0] : target(S, a, 'CimSession');
  const name = input.length && input[0].$share ? input[0].$share[1] : cell(a.Name);
  const s = W.share(S.L, h, name);
  if (!s) notFound('Get-SmbShareAccess', name, 'No MSFT_SMBShare objects found with property \'Name\' equal to \'' + name + '\'.  Verify the value of the property and retry.', 'Windows System Error 2,Get-SmbShareAccess');
  return accRows(h, s.name, s);
});
function shareAcc(S, a, cmd) {
  const h = target(S, a, 'CimSession'), k = W.fs(S.L, h) && W.shareKey(S.L, h, cell(a.Name));
  if (!k) notFound(cmd, cell(a.Name), 'No MSFT_SMBShare objects found with property \'Name\' equal to \'' + cell(a.Name) + '\'.  Verify the value of the property and retry.', 'Windows System Error 2,' + cmd);
  for (const x of arr(a.AccountName)) if (!W.principalExists(S.L, cell(x))) fail('No mapping between account names and security IDs was done.', 'InvalidArgument: (MSFT_SMBShare:ROOT/Microsoft/Windows/SMB/MSFT_SMBShare) [' + cmd + '], CimException', 'Windows System Error 1332,' + cmd);
  return [h, k, W.fs(S.L, h).shares[k]];
}
def('Grant-SmbShareAccess', 'Name* AccountName* AccessRight* CimSession Force?', Object.assign({ pos: ['Name'], confirm: (S, a) => 'Performing the operation "Grant-Access" on target "*,' + cell(a.Name) + '".' }, SMB), (S, a) => {
  const [h, k, s] = shareAcc(S, a, 'Grant-SmbShareAccess');
  const r = RIGHTS[low(cell(a.AccessRight))];
  if (!r) fail('Cannot validate argument on parameter \'AccessRight\'. The argument "' + cell(a.AccessRight) + '" does not belong to the set "Full,Change,Read,Custom" specified by the ValidateSet attribute.', 'InvalidData: (:) [Grant-SmbShareAccess], ParameterBindingValidationException', 'ParameterArgumentValidationError,Grant-SmbShareAccess');
  for (const x of arr(a.AccountName)) { const n = W.short(cell(x)); s.acc = s.acc.filter((y) => !(same(y.a, n) && !y.deny)); s.acc.push({ a: n, r }); }
  W.log(S.L, 'shareacc', { host: h, name: k });
  return accRows(h, k, s);
});
def('Revoke-SmbShareAccess', 'Name* AccountName* CimSession Force?', Object.assign({ pos: ['Name'], confirm: (S, a) => 'Performing the operation "Revoke-Access" on target "*,' + cell(a.Name) + '".' }, SMB), (S, a) => {
  const [h, k, s] = shareAcc(S, a, 'Revoke-SmbShareAccess');
  for (const x of arr(a.AccountName)) s.acc = s.acc.filter((y) => !(same(y.a, W.short(cell(x))) && !y.deny));
  W.log(S.L, 'shareacc', { host: h, name: k });
  return accRows(h, k, s);
});
def('Get-SmbServerConfiguration', 'CimSession', SMB, (S, a) => { const h = target(S, a, 'CimSession'); const i = W.hostInfo(h); const ws25 = W.isDC(h); return [O('SmbServerConfiguration', { AuditSmb1Access: false, EnableSMB1Protocol: false, EnableSMB2Protocol: true, EncryptData: false, RejectUnencryptedAccess: true, RequireSecuritySignature: ws25, EnableSecuritySignature: ws25, EnableLeasing: true, Smb2CreditsMax: 8192, ServerHidden: true }, LST('AuditSmb1Access', 'EnableSMB1Protocol', 'EnableSMB2Protocol', 'EncryptData', 'RejectUnencryptedAccess', 'RequireSecuritySignature', 'EnableSecuritySignature', 'EnableLeasing', 'Smb2CreditsMax', 'ServerHidden'))]; });
// --- ACL
const FLAGS = (a) => [a.oi && a.ci ? 'ContainerInherit, ObjectInherit' : a.ci ? 'ContainerInherit' : a.oi ? 'ObjectInherit' : 'None', a.io ? 'InheritOnly' : 'None'];
const SDDLR = { F: 'FA', M: '0x1301bf', RX: '0x1200a9', R: 'FR', W: '0x100116', AD: '0x4', WD: '0x2' };
const SIDS = { 'BUILTIN\\Administrators': 'BA', 'NT AUTHORITY\\SYSTEM': 'SY', 'CREATOR OWNER': 'CO', 'BUILTIN\\Users': 'BU', Everyone: 'WD', 'NT AUTHORITY\\Authenticated Users': 'AU' };
function aclObj(S, h, path, list, d) {
  const lines = list.map((x) => x.p + ' ' + (x.t === 'D' ? 'Deny ' : 'Allow') + '  ' + W.rightsName(x.m));
  const sddl = 'O:BAG:DUD:' + (d.prot ? 'PAI' : 'AI') + list.map((x) => '(' + (x.t === 'D' ? 'D' : 'A') + ';' + (x.oi ? 'OI' : '') + (x.ci ? 'CI' : '') + (x.io ? 'IO' : '') + (x.inh ? 'ID' : '') + ';' + SDDLR[W.maskName(x.m)] + ';;;' + (SIDS[x.p] || 'S-1-5-21-3141592653-2718281828-1618033988-' + (1100 + x.p.length * 7)) + ')').join('');
  const o = O('DirectorySecurity', { Path: 'Microsoft.PowerShell.Core\\FileSystem::' + path, Owner: d.owner, Group: 'AURORA\\Domain Users', Access: lines, Audit: '', Sddl: sddl }, T('Path', 'Owner', 'Access'), { $str: lines[0] + ' ...' });
  Object.defineProperty(o, 'Access', { enumerable: true, get: () => lines.length ? Object.assign(list.map((x) => O('FileSystemAccessRule', { FileSystemRights: W.rightsName(x.m), AccessControlType: x.t === 'D' ? 'Deny' : 'Allow', IdentityReference: x.p, IsInherited: !!x.inh, InheritanceFlags: FLAGS(x)[0], PropagationFlags: FLAGS(x)[1] }, LST('FileSystemRights', 'AccessControlType', 'IdentityReference', 'IsInherited', 'InheritanceFlags', 'PropagationFlags'))), { $lines: lines }) : [] });
  Object.defineProperty(o, '$hidden', { value: { AccessToString: lines.join('\n'), AreAccessRulesProtected: !!d.prot } });
  return o;
}
function locate(S, p) {
  const ap = absPath(S, p); const u = W.parseUnc(ap);
  if (u) { const h = W.host(u.server); const s = h && W.share(S.L, h, u.share); if (!s) return null; return [h, W.normPath(s.path + (u.rest ? '\\' + u.rest : ''))]; }
  return [here(S), ap];
}
def('Get-Acl', 'Path', { pos: ['Path'], mod: 'Microsoft.PowerShell.Security' }, (S, a) => {
  const loc = locate(S, cell(a.Path || S.cwd)); const fs = loc && W.fs(S.L, loc[0]); const k = fs && W.dirKey(fs, loc[1]);
  if (!k) notFound('Get-Acl', cell(a.Path), 'Cannot find path \'' + absPath(S, cell(a.Path)) + '\' because it does not exist.', 'GetAcl_PathNotFound_Exception,Microsoft.PowerShell.Commands.GetAclCommand');
  return [aclObj(S, loc[0], k, W.acl(fs, k), fs.dirs[k])];
});
// --- FSRM
const FSRM = M('FileServerResourceManager');
const quotaObj = (S, h, q) => O('FsrmQuota', { Description: q.desc || '', Disabled: !!q.disabled, MatchesTemplate: !!q.tmpl, Path: q.path, PeakUsage: W.usage(S.L, h, q.path), Size: q.size, SoftLimit: q.soft, Template: q.tmpl || '', Threshold: q.thr || '', Usage: W.usage(S.L, h, q.path) }, LST('Description', 'Disabled', 'MatchesTemplate', 'Path', 'PeakUsage', 'Size', 'SoftLimit', 'Template', 'Threshold', 'Usage'));
const fsrmHost = (S, a, cmd) => { const h = target(S, a, 'CimSession'); if (!W.feature(S.L, h, 'FS-Resource-Manager')) fail('The File Server Resource Manager service is not installed on ' + h + '.', 'ObjectNotFound: (:) [' + cmd + '], CimException', 'HRESULT 0x80045302,' + cmd); return h; };
def('Get-FsrmQuota', 'Path CimSession', Object.assign({ pos: ['Path'] }, FSRM), (S, a) => { const h = fsrmHost(S, a, 'Get-FsrmQuota'); let q = W.fs(S.L, h).fsrm.quotas; if (a.Path) { q = q.filter((x) => wild(x.path, W.normPath(cell(a.Path)))); if (!q.length) notFound('Get-FsrmQuota', cell(a.Path), 'The requested object was not found.', 'HRESULT 0x80045301,Get-FsrmQuota'); } return q.map((x) => quotaObj(S, h, x)); });
def('Get-FsrmQuotaTemplate', 'Name CimSession', Object.assign({ pos: ['Name'] }, FSRM), (S, a) => W.QTEMPLATES.filter((t) => !a.Name || wild(t[0], cell(a.Name))).map((t) => O('FsrmQuotaTemplate', { Name: t[0], Size: t[1], SoftLimit: t[2], Description: '' }, T('Name', 'Size', 'SoftLimit', 'Description'))));
def('New-FsrmQuota', 'Path* Size Template SoftLimit? Description Disabled? CimSession Threshold', Object.assign({ pos: ['Path'] }, FSRM), (S, a) => {
  const h = fsrmHost(S, a, 'New-FsrmQuota'), fs = W.fs(S.L, h), p = W.dirKey(fs, cell(a.Path));
  if (!p) fail('The system cannot find the path specified.', 'ObjectNotFound: (MSFT_FSRMQuota:Root/Microsoft/...FSRMQuota) [New-FsrmQuota], CimException', 'HRESULT 0x80070003,New-FsrmQuota');
  if (W.quota(S.L, h, p)) fail('The specified object already exists.', 'ResourceExists: (MSFT_FSRMQuota:Root/Microsoft/...FSRMQuota) [New-FsrmQuota], CimException', 'HRESULT 0x80045303,New-FsrmQuota');
  let size = a.Size != null ? Number(a.Size) : null, soft = !!a.SoftLimit, tmpl = '';
  if (a.Template) { const t = W.QTEMPLATES.find((x) => same(x[0], cell(a.Template))); if (!t) fail('The requested object was not found.', 'ObjectNotFound: (MSFT_FSRMQuota:Root/Microsoft/...FSRMQuota) [New-FsrmQuota], CimException', 'HRESULT 0x80045301,New-FsrmQuota'); tmpl = t[0]; size = size || t[1]; soft = t[2]; }
  if (!size) fail('The quota limit must be specified.', 'InvalidArgument: (MSFT_FSRMQuota:Root/Microsoft/...FSRMQuota) [New-FsrmQuota], CimException', 'HRESULT 0x80045306,New-FsrmQuota');
  const q = { path: p, size, soft, tmpl, desc: cell(a.Description || ''), disabled: !!a.Disabled };
  fs.fsrm.quotas.push(q); W.log(S.L, 'quota', { host: h, path: p });
  return [quotaObj(S, h, q)];
});
def('Set-FsrmQuota', 'Path* Size SoftLimit Description Disabled CimSession', Object.assign({ pos: ['Path'] }, FSRM), (S, a) => {
  const h = fsrmHost(S, a, 'Set-FsrmQuota'), q = W.quota(S.L, h, cell(a.Path));
  if (!q) notFound('Set-FsrmQuota', cell(a.Path), 'The requested object was not found.', 'HRESULT 0x80045301,Set-FsrmQuota');
  if (a.Size != null) q.size = Number(a.Size);
  if (a.SoftLimit != null) q.soft = truthy(a.SoftLimit);
  if (a.Disabled != null) q.disabled = truthy(a.Disabled);
  if (a.Description != null) q.desc = cell(a.Description);
  q.tmpl = '';
  W.log(S.L, 'quota', { host: h, path: q.path });
  return [quotaObj(S, h, q)];
});
def('Remove-FsrmQuota', 'Path* CimSession', Object.assign({ pos: ['Path'], confirm: (S, a) => 'Performing the operation "Remove" on target "' + cell(a.Path) + '".' }, FSRM), (S, a) => { const h = fsrmHost(S, a, 'Remove-FsrmQuota'), fs = W.fs(S.L, h); const n = fs.fsrm.quotas.length; fs.fsrm.quotas = fs.fsrm.quotas.filter((q) => !same(q.path, W.normPath(cell(a.Path)))); if (n === fs.fsrm.quotas.length) notFound('Remove-FsrmQuota', cell(a.Path), 'The requested object was not found.', 'HRESULT 0x80045301,Remove-FsrmQuota'); return []; });
def('Get-FsrmFileGroup', 'Name CimSession', Object.assign({ pos: ['Name'] }, FSRM), (S, a) => { const h = fsrmHost(S, a, 'Get-FsrmFileGroup'); return Object.entries(W.fs(S.L, h).fsrm.groups).filter(([n]) => !a.Name || wild(n, cell(a.Name))).map(([n, p]) => O('FsrmFileGroup', { Description: '', ExcludePattern: [], IncludePattern: p, Name: n }, LST('Description', 'ExcludePattern', 'IncludePattern', 'Name'))); });
def('New-FsrmFileGroup', 'Name* IncludePattern* ExcludePattern Description CimSession', Object.assign({ pos: ['Name'] }, FSRM), (S, a) => { const h = fsrmHost(S, a, 'New-FsrmFileGroup'); const g = W.fs(S.L, h).fsrm.groups; if (g[cell(a.Name)]) fail('The specified object already exists.', 'ResourceExists: (:) [New-FsrmFileGroup], CimException', 'HRESULT 0x80045303,New-FsrmFileGroup'); g[cell(a.Name)] = arr(a.IncludePattern).map(cell); return [O('FsrmFileGroup', { Description: '', ExcludePattern: [], IncludePattern: g[cell(a.Name)], Name: cell(a.Name) }, LST('Description', 'ExcludePattern', 'IncludePattern', 'Name'))]; });
const screenObj = (s) => O('FsrmFileScreen', { Active: s.active, Description: s.desc || '', IncludeGroup: s.groups, MatchesTemplate: false, Notification: [], Path: s.path, Template: '' }, LST('Active', 'Description', 'IncludeGroup', 'MatchesTemplate', 'Notification', 'Path', 'Template'));
def('Get-FsrmFileScreen', 'Path CimSession', Object.assign({ pos: ['Path'] }, FSRM), (S, a) => { const h = fsrmHost(S, a, 'Get-FsrmFileScreen'); return W.fs(S.L, h).fsrm.screens.filter((s) => !a.Path || same(s.path, W.normPath(cell(a.Path)))).map(screenObj); });
def('New-FsrmFileScreen', 'Path* IncludeGroup Template Active? Description CimSession', Object.assign({ pos: ['Path'] }, FSRM), (S, a) => {
  const h = fsrmHost(S, a, 'New-FsrmFileScreen'), fs = W.fs(S.L, h), p = W.dirKey(fs, cell(a.Path));
  if (!p) fail('The system cannot find the path specified.', 'ObjectNotFound: (MSFT_FSRMFileScreen:Root/Microsoft/...FSRMFileScreen) [New-FsrmFileScreen], CimException', 'HRESULT 0x80070003,New-FsrmFileScreen');
  if (fs.fsrm.screens.some((s) => same(s.path, p))) fail('The specified object already exists.', 'ResourceExists: (:) [New-FsrmFileScreen], CimException', 'HRESULT 0x80045303,New-FsrmFileScreen');
  const groups = arr(a.IncludeGroup).map(cell);
  for (const g of groups) if (!fs.fsrm.groups[g]) fail('The requested object was not found.', 'ObjectNotFound: (MSFT_FSRMFileScreen:Root/Microsoft/...FSRMFileScreen) [New-FsrmFileScreen], CimException', 'HRESULT 0x80045301,New-FsrmFileScreen');
  need(groups.length || a.Template, 'The file screen must include at least one file group.');
  const s = { path: p, groups: groups.length ? groups : ['Fichiers exécutables'], active: !!a.Active, desc: cell(a.Description || '') };
  fs.fsrm.screens.push(s); W.log(S.L, 'screen', { host: h, path: p });
  return [screenObj(s)];
});
def('Set-FsrmFileScreen', 'Path* Active IncludeGroup CimSession', Object.assign({ pos: ['Path'] }, FSRM), (S, a) => { const h = fsrmHost(S, a, 'Set-FsrmFileScreen'); const s = W.fs(S.L, h).fsrm.screens.find((x) => same(x.path, W.normPath(cell(a.Path)))); if (!s) notFound('Set-FsrmFileScreen', cell(a.Path), 'The requested object was not found.', 'HRESULT 0x80045301,Set-FsrmFileScreen'); if (a.Active != null) s.active = truthy(a.Active); if (a.IncludeGroup) s.groups = arr(a.IncludeGroup).map(cell); return [screenObj(s)]; });
def('Remove-FsrmFileScreen', 'Path* CimSession', Object.assign({ pos: ['Path'], confirm: (S, a) => 'Performing the operation "Remove" on target "' + cell(a.Path) + '".' }, FSRM), (S, a) => { const h = fsrmHost(S, a, 'Remove-FsrmFileScreen'), fs = W.fs(S.L, h); fs.fsrm.screens = fs.fsrm.screens.filter((s) => !same(s.path, W.normPath(cell(a.Path)))); return []; });

// ================================================================ DFSN / DFSR
const DN = M('DFSN'), DR = M('DFSR');
const rootObj = (r) => O('DfsnRoot', { Path: r.path, Type: r.type === 'DomainV2' ? 'Domain V2' : r.type, Properties: r.sitecost ? 'Site Costing' : '', TimeToLiveSec: r.ttl, State: r.state, Description: '' }, T('Path', 'Type', 'Properties', 'TimeToLiveSec', 'State', 'Description'));
const tgtObj = (p, t) => O('DfsnTarget', { Path: p, TargetPath: t.path, State: t.state, ReferralPriorityClass: low(t.cls || 'SiteCostNormal').replace('sitecost', 'sitecost-').replace('global', 'global-'), ReferralPriorityRank: 0 }, T('Path', 'TargetPath', 'State', 'ReferralPriorityClass', 'ReferralPriorityRank'));
function needShare(S, tp, cmd) {
  const u = W.parseUnc(tp);
  if (!u || !W.uncOk(S.L, tp)) fail('The specified target path ' + tp + ' is not valid: the share does not exist or cannot be reached.', 'NotSpecified: (MSFT_DFSNamespace:ROOT/Microsoft/Windows/DFSN/MSFT_DFSNamespace) [' + cmd + '], CimException', 'Windows System Error 2662,' + cmd);
  return W.host(u.server);
}
def('Get-DfsnRoot', 'Path Domain ComputerName', Object.assign({ pos: ['Path'] }, DN), (S, a) => {
  const roots = Object.keys(S.L.dfsn.roots).map((k) => W.dfsRoot(S.L, k));
  if (a.Path) { const r = W.dfsRoot(S.L, cell(a.Path)); if (!r) fail('Cannot get DFS root properites on "' + cell(a.Path) + '"', 'NotSpecified: (MSFT_DFSNamespace:ROOT/Microsoft/Windows/DFSN/MSFT_DFSNamespace) [Get-DfsnRoot], CimException', 'Windows System Error 1168,Get-DfsnRoot'); return [rootObj(r)]; }
  return roots.map(rootObj);
});
def('New-DfsnRoot', 'Path* TargetPath* Type* EnableSiteCosting Description TimeToLiveSec EnableAccessBasedEnumeration', Object.assign({ pos: ['Path', 'TargetPath', 'Type'] }, DN), (S, a) => {
  const p = W.unc(cell(a.Path)), tp = W.unc(cell(a.TargetPath));
  const type = ['DomainV2', 'DomainV1', 'Standalone'].find((x) => same(x, cell(a.Type)));
  need(type, 'Cannot validate argument on parameter \'Type\'. The argument does not belong to the set "Standalone,DomainV1,DomainV2".');
  const u = W.parseUnc(p);
  if (!u || u.rest || (type !== 'Standalone' && !same(u.server, 'aurora.local'))) fail('The namespace path ' + p + ' is not valid. A domain-based namespace path must be of the form \\\\domain\\root.', 'InvalidArgument: (:) [New-DfsnRoot], CimException', 'Windows System Error 87,New-DfsnRoot');
  if (W.dfsRoot(S.L, p)) fail('The namespace ' + p + ' already exists.', 'ResourceExists: (:) [New-DfsnRoot], CimException', 'Windows System Error 183,New-DfsnRoot');
  const h = needShare(S, tp, 'New-DfsnRoot');
  if (!W.feature(S.L, h, 'FS-DFS-Namespace')) fail('The DFS Namespaces service is not installed on ' + h + '.', 'NotSpecified: (MSFT_DFSNamespace:ROOT/Microsoft/Windows/DFSN/MSFT_DFSNamespace) [New-DfsnRoot], CimException', 'Windows System Error 1060,New-DfsnRoot');
  S.L.dfsn.roots[p] = { type, state: 'Online', ttl: 300, sitecost: a.EnableSiteCosting != null && truthy(a.EnableSiteCosting), targets: [{ path: tp, state: 'Online' }] };
  W.log(S.L, 'dfsn', { path: p });
  return [rootObj(W.dfsRoot(S.L, p))];
});
def('Set-DfsnRoot', 'Path* EnableSiteCosting EnableInsiteReferrals State TimeToLiveSec Description', Object.assign({ pos: ['Path'] }, DN), (S, a) => {
  const k = Object.keys(S.L.dfsn.roots).find((x) => same(x, W.unc(cell(a.Path))));
  if (!k) fail('Cannot get DFS root properites on "' + cell(a.Path) + '"', 'NotSpecified: (:) [Set-DfsnRoot], CimException', 'Windows System Error 1168,Set-DfsnRoot');
  const r = S.L.dfsn.roots[k];
  if (a.EnableSiteCosting != null) r.sitecost = truthy(a.EnableSiteCosting);
  if (a.TimeToLiveSec != null) r.ttl = Number(a.TimeToLiveSec);
  return [rootObj(W.dfsRoot(S.L, k))];
});
def('Get-DfsnRootTarget', 'Path*', Object.assign({ pos: ['Path'] }, DN), (S, a) => { const r = W.dfsRoot(S.L, cell(a.Path)); if (!r) fail('Cannot get DFS root properites on "' + cell(a.Path) + '"', 'NotSpecified: (:) [Get-DfsnRootTarget], CimException', 'Windows System Error 1168,Get-DfsnRootTarget'); return r.targets.map((t) => tgtObj(r.path, t)); });
def('New-DfsnRootTarget', 'Path* TargetPath* State', Object.assign({ pos: ['Path', 'TargetPath'] }, DN), (S, a) => {
  const k = Object.keys(S.L.dfsn.roots).find((x) => same(x, W.unc(cell(a.Path))));
  if (!k) fail('Cannot get DFS root properites on "' + cell(a.Path) + '"', 'NotSpecified: (:) [New-DfsnRootTarget], CimException', 'Windows System Error 1168,New-DfsnRootTarget');
  const tp = W.unc(cell(a.TargetPath)), h = needShare(S, tp, 'New-DfsnRootTarget');
  if (!W.feature(S.L, h, 'FS-DFS-Namespace')) fail('The DFS Namespaces service is not installed on ' + h + '.', 'NotSpecified: (:) [New-DfsnRootTarget], CimException', 'Windows System Error 1060,New-DfsnRootTarget');
  const r = S.L.dfsn.roots[k];
  if (r.targets.some((t) => same(t.path, tp))) fail('The namespace root target already exists.', 'ResourceExists: (:) [New-DfsnRootTarget], CimException', 'Windows System Error 183,New-DfsnRootTarget');
  r.targets.push({ path: tp, state: 'Online' });
  W.log(S.L, 'dfsn', { path: k, target: tp });
  return [tgtObj(k, r.targets[r.targets.length - 1])];
});
const folderObj = (f) => O('DfsnFolder', { Path: f.path, State: f.state, TimeToLiveSec: f.ttl, Properties: '', Description: '' }, T('Path', 'State', 'TimeToLiveSec', 'Properties', 'Description'));
function folderRoot(S, p, cmd) {
  const u = W.parseUnc(p);
  if (!u || !u.rest || !W.dfsRoot(S.L, '\\\\' + u.server + '\\' + u.share)) fail('The namespace root for ' + p + ' could not be found.', 'NotSpecified: (MSFT_DfsNamespaceFolder:ROOT/Microsoft/Windows/DFSN/MSFT_DfsNamespaceFolder) [' + cmd + '], CimException', 'Windows System Error 1168,' + cmd);
}
def('Get-DfsnFolder', 'Path*', Object.assign({ pos: ['Path'] }, DN), (S, a) => { const p = W.unc(cell(a.Path)); const list = Object.keys(S.L.dfsn.folders).filter((k) => wild(k, p)).map((k) => W.dfsFolder(S.L, k)); if (!list.length) fail('Cannot get DFS folder properites on "' + p + '"', 'NotSpecified: (MSFT_DfsNamespaceFolder:ROOT/Microsoft/Windows/DFSN/MSFT_DfsNamespaceFolder) [Get-DfsnFolder], CimException', 'Windows System Error 1168,Get-DfsnFolder'); return list.map(folderObj); });
def('New-DfsnFolder', 'Path* TargetPath* State Description TimeToLiveSec', Object.assign({ pos: ['Path', 'TargetPath'] }, DN), (S, a) => {
  const p = W.unc(cell(a.Path)), tp = W.unc(cell(a.TargetPath)); folderRoot(S, p, 'New-DfsnFolder');
  if (W.dfsFolder(S.L, p)) fail('The DFS folder ' + p + ' already exists.', 'ResourceExists: (:) [New-DfsnFolder], CimException', 'Windows System Error 183,New-DfsnFolder');
  needShare(S, tp, 'New-DfsnFolder');
  S.L.dfsn.folders[p] = { ttl: 1800, state: 'Online', targets: [{ path: tp, state: 'Online' }] };
  W.log(S.L, 'dfsn', { path: p });
  return [folderObj(W.dfsFolder(S.L, p))];
});
function getFolderKey(S, p, cmd) { const k = Object.keys(S.L.dfsn.folders).find((x) => same(x, W.unc(p))); if (!k) fail('Cannot get DFS folder properites on "' + p + '"', 'NotSpecified: (:) [' + cmd + '], CimException', 'Windows System Error 1168,' + cmd); return k; }
def('Get-DfsnFolderTarget', 'Path* TargetPath', Object.assign({ pos: ['Path', 'TargetPath'] }, DN), (S, a) => { const k = getFolderKey(S, cell(a.Path), 'Get-DfsnFolderTarget'); return S.L.dfsn.folders[k].targets.filter((t) => !a.TargetPath || same(t.path, W.unc(cell(a.TargetPath)))).map((t) => tgtObj(k, t)); });
def('New-DfsnFolderTarget', 'Path* TargetPath* State ReferralPriorityClass', Object.assign({ pos: ['Path', 'TargetPath'] }, DN), (S, a) => {
  const k = getFolderKey(S, cell(a.Path), 'New-DfsnFolderTarget'), tp = W.unc(cell(a.TargetPath)); needShare(S, tp, 'New-DfsnFolderTarget');
  const f = S.L.dfsn.folders[k];
  if (f.targets.some((t) => same(t.path, tp))) fail('The folder target already exists.', 'ResourceExists: (:) [New-DfsnFolderTarget], CimException', 'Windows System Error 183,New-DfsnFolderTarget');
  f.targets.push({ path: tp, state: a.State && same(cell(a.State), 'Offline') ? 'Offline' : 'Online' });
  W.log(S.L, 'dfsn', { path: k, target: tp });
  return [tgtObj(k, f.targets[f.targets.length - 1])];
});
const CLS = { 'globalhigh': 'GlobalHigh', 'global-high': 'GlobalHigh', 'sitecosthigh': 'SiteCostHigh', 'sitecost-high': 'SiteCostHigh', 'sitecostnormal': 'SiteCostNormal', 'sitecost-normal': 'SiteCostNormal', 'sitecostlow': 'SiteCostLow', 'sitecost-low': 'SiteCostLow', 'globallow': 'GlobalLow', 'global-low': 'GlobalLow' };
def('Set-DfsnFolderTarget', 'Path* TargetPath* State ReferralPriorityClass ReferralPriorityRank', Object.assign({ pos: ['Path', 'TargetPath'] }, DN), (S, a) => {
  const k = getFolderKey(S, cell(a.Path), 'Set-DfsnFolderTarget'); const t = S.L.dfsn.folders[k].targets.find((x) => same(x.path, W.unc(cell(a.TargetPath))));
  if (!t) fail('Cannot find the folder target ' + cell(a.TargetPath) + '.', 'ObjectNotFound: (:) [Set-DfsnFolderTarget], CimException', 'Windows System Error 1168,Set-DfsnFolderTarget');
  if (a.State) t.state = same(cell(a.State), 'Offline') ? 'Offline' : 'Online';
  if (a.ReferralPriorityClass) { const c = CLS[low(cell(a.ReferralPriorityClass))]; need(c, 'Cannot validate argument on parameter \'ReferralPriorityClass\'.'); t.cls = c; }
  W.log(S.L, 'dfsn', { path: k, target: t.path, state: t.state });
  return [tgtObj(k, t)];
});
def('Remove-DfsnFolderTarget', 'Path* TargetPath* Force?', Object.assign({ pos: ['Path', 'TargetPath'] }, DN), (S, a) => { const k = getFolderKey(S, cell(a.Path), 'Remove-DfsnFolderTarget'); const f = S.L.dfsn.folders[k]; f.targets = f.targets.filter((t) => !same(t.path, W.unc(cell(a.TargetPath)))); return []; });
// --- DFSR
function rg(S, n, cmd) { const g = W.dfsrGroup(S.L, n); if (!g) fail('Could not find a replication group with name "' + n + '".', 'ObjectNotFound: (' + n + ':String) [' + cmd + '], DfsrException', 'Get.DfsrReplicationGroup.NotFound,Microsoft.DistributedFileSystemReplication.Commands.' + cmd.replace('-', '') + 'Command'); return g; }
const rgObj = (g) => O('DfsReplicationGroup', { GroupName: g.name, DomainName: 'aurora.local', Identifier: low(W.guid(g.name)), Description: '', State: 'Normal' }, T('GroupName', 'DomainName', 'Identifier', 'Description', 'State'));
def('New-DfsReplicationGroup', 'GroupName* Description DomainName', Object.assign({ pos: ['GroupName'] }, DR), (S, a) => {
  const n = cell(a.GroupName);
  if (W.dfsrGroup(S.L, n)) fail('The replication group "' + n + '" already exists.', 'ResourceExists: (:) [New-DfsReplicationGroup], DfsrException', 'New.DfsrReplicationGroup.AlreadyExists,Microsoft.DistributedFileSystemReplication.Commands.NewDfsReplicationGroupCommand');
  S.L.dfsr[n] = { name: n, members: [], folders: {}, conns: [], memb: {}, polled: [] };
  W.log(S.L, 'dfsr', { g: n });
  return [rgObj(S.L.dfsr[n])];
});
def('Get-DfsReplicationGroup', 'GroupName', Object.assign({ pos: ['GroupName'] }, DR), (S, a) => Object.values(S.L.dfsr).filter((g) => !a.GroupName || wild(g.name, cell(a.GroupName))).map(rgObj));
const rfObj = (g, n, f) => O('DfsReplicatedFolder', { GroupName: g.name, FolderName: n, DomainName: 'aurora.local', Identifier: low(W.guid(g.name + n)), Description: '', FileNameToExclude: ['~*', '*.bak', '*.tmp'], DirectoryNameToExclude: [], DfsnPath: f.dfsn || '', IsDfsnPathPublished: !!f.dfsn, State: 'Normal' }, LST('GroupName', 'FolderName', 'DomainName', 'Identifier', 'Description', 'FileNameToExclude', 'DirectoryNameToExclude', 'DfsnPath', 'IsDfsnPathPublished', 'State'));
def('New-DfsReplicatedFolder', 'GroupName* FolderName* DfsnPath Description', Object.assign({ pos: ['GroupName', 'FolderName'] }, DR), (S, a) => {
  const g = rg(S, cell(a.GroupName), 'New-DfsReplicatedFolder'), n = cell(a.FolderName);
  if (g.folders[n]) fail('The replicated folder "' + n + '" already exists.', 'ResourceExists: (:) [New-DfsReplicatedFolder], DfsrException', 'New.DfsrReplicatedFolder.AlreadyExists');
  g.folders[n] = { dfsn: a.DfsnPath ? W.unc(cell(a.DfsnPath)) : '' };
  for (const m of g.members) g.memb[m + '|' + n] = g.memb[m + '|' + n] || { path: null, primary: false, staging: 4096, ro: false };
  return [rfObj(g, n, g.folders[n])];
});
def('Get-DfsReplicatedFolder', 'GroupName FolderName', Object.assign({ pos: ['GroupName'] }, DR), (S, a) => Object.values(S.L.dfsr).filter((g) => !a.GroupName || wild(g.name, cell(a.GroupName))).flatMap((g) => Object.keys(g.folders).filter((n) => !a.FolderName || wild(n, cell(a.FolderName))).map((n) => rfObj(g, n, g.folders[n]))));
def('Add-DfsrMember', 'GroupName* ComputerName* Description', Object.assign({ pos: ['GroupName', 'ComputerName'] }, DR), (S, a) => {
  const g = rg(S, cell(a.GroupName), 'Add-DfsrMember'); const out = [];
  for (const x of arr(a.ComputerName)) {
    const h = W.host(cell(x)); if (!h) fail('Could not find computer "' + cell(x) + '" in Active Directory.', 'ObjectNotFound: (:) [Add-DfsrMember], DfsrException', 'Add.DfsrMember.ComputerNotFound');
    if (!g.members.includes(h)) g.members.push(h);
    for (const n of Object.keys(g.folders)) g.memb[h + '|' + n] = g.memb[h + '|' + n] || { path: null, primary: false, staging: 4096, ro: false };
    out.push(O('DfsrMember', { GroupName: g.name, ComputerName: h, DomainName: 'aurora.local', Identifier: low(W.guid(g.name + h)), Description: '', DnsName: low(h) + '.aurora.local', Site: W.siteOf(h), NumberOfConnections: g.conns.filter((c) => c.dst === h).length, NumberOfInboundConnections: g.conns.filter((c) => c.dst === h).length, NumberOfOutboundConnections: g.conns.filter((c) => c.src === h).length, NumberOfInterSiteConnections: 0, NumberOfIntraSiteConnections: 0, IsClusterNameResource: false, State: 'Normal' }, LST('GroupName', 'ComputerName', 'DomainName', 'Identifier', 'Description', 'DnsName', 'Site', 'NumberOfConnections', 'NumberOfInboundConnections', 'NumberOfOutboundConnections', 'State')));
  }
  W.log(S.L, 'dfsr', { g: g.name });
  return out;
});
def('Get-DfsrMember', 'GroupName ComputerName', Object.assign({ pos: ['GroupName'] }, DR), (S, a) => Object.values(S.L.dfsr).filter((g) => !a.GroupName || wild(g.name, cell(a.GroupName))).flatMap((g) => g.members.map((h) => O('DfsrMember', { GroupName: g.name, ComputerName: h, DnsName: low(h) + '.aurora.local', Site: W.siteOf(h), State: 'Normal' }, T('GroupName', 'ComputerName', 'DnsName', 'Site', 'State')))));
const connObj = (g, c) => O('DfsrConnection', { GroupName: g.name, SourceComputerName: c.src, DestinationComputerName: c.dst, DomainName: 'aurora.local', Identifier: low(W.guid(g.name + c.src + c.dst)), Enabled: c.on, RdcEnabled: true, CrossFileRdcEnabled: true, Description: '', MinimumRdcFileSizeInKB: 64, State: 'Normal' }, LST('GroupName', 'SourceComputerName', 'DestinationComputerName', 'DomainName', 'Identifier', 'Enabled', 'RdcEnabled', 'CrossFileRdcEnabled', 'Description', 'MinimumRdcFileSizeInKB', 'State'));
def('Add-DfsrConnection', 'GroupName* SourceComputerName* DestinationComputerName* CreateOneWay? DisableConnection? DisableRDC?', Object.assign({ pos: ['GroupName', 'SourceComputerName', 'DestinationComputerName'] }, DR), (S, a) => {
  const g = rg(S, cell(a.GroupName), 'Add-DfsrConnection'), s = W.host(cell(a.SourceComputerName)), d = W.host(cell(a.DestinationComputerName));
  for (const [x, raw] of [[s, a.SourceComputerName], [d, a.DestinationComputerName]]) if (!x || !g.members.includes(x)) fail('The computer "' + cell(raw) + '" is not a member of the replication group "' + g.name + '". Use Add-DfsrMember first.', 'ObjectNotFound: (:) [Add-DfsrConnection], DfsrException', 'Add.DfsrConnection.MemberNotFound');
  const out = [];
  const add = (x, y) => { if (!g.conns.some((c) => c.src === x && c.dst === y)) g.conns.push({ src: x, dst: y, on: !a.DisableConnection }); out.push(connObj(g, g.conns.find((c) => c.src === x && c.dst === y))); };
  add(s, d); if (!a.CreateOneWay) add(d, s);
  W.log(S.L, 'dfsr', { g: g.name });
  return out;
});
def('Get-DfsrConnection', 'GroupName SourceComputerName DestinationComputerName', Object.assign({ pos: ['GroupName'] }, DR), (S, a) => Object.values(S.L.dfsr).filter((g) => !a.GroupName || wild(g.name, cell(a.GroupName))).flatMap((g) => g.conns.map((c) => connObj(g, c))));
const membObj = (S, g, h, n) => { const m = g.memb[h + '|' + n]; return O('DfsrMembership', { GroupName: g.name, ComputerName: h, FolderName: n, ContentPath: m.path || '', ConflictAndDeletedPath: m.path ? m.path + '\\DfsrPrivate\\ConflictAndDeleted' : '', StagingPath: m.path ? m.path + '\\DfsrPrivate\\Staging' : '', ReadOnly: m.ro, RemoveDeletedFiles: false, PrimaryMember: m.primary, DfsnPath: g.folders[n].dfsn || '', StagingPathQuotaInMB: m.staging, MinimumFileStagingSize: 'Size256KB', ConflictAndDeletedQuotaInMB: 4096, Enabled: !!m.path, State: W.dfsrState(S.L, g, n, h) === 'Normal' ? 'Normal' : W.dfsrState(S.L, g, n, h) }, LST('GroupName', 'ComputerName', 'FolderName', 'ContentPath', 'ConflictAndDeletedPath', 'StagingPath', 'ReadOnly', 'RemoveDeletedFiles', 'PrimaryMember', 'DfsnPath', 'StagingPathQuotaInMB', 'MinimumFileStagingSize', 'ConflictAndDeletedQuotaInMB', 'Enabled', 'State')); };
def('Set-DfsrMembership', 'GroupName* FolderName* ComputerName* ContentPath PrimaryMember StagingPathQuotaInMB ReadOnly DisableMembership? Force?', Object.assign({ pos: ['GroupName', 'FolderName', 'ComputerName'], confirm: (S, a) => 'Performing the operation "Modify membership" on target "' + cell(a.GroupName) + ' / ' + cell(a.FolderName) + ' / ' + cell(arr(a.ComputerName)[0]) + '".' }, DR), (S, a) => {
  const g = rg(S, cell(a.GroupName), 'Set-DfsrMembership'), n = Object.keys(g.folders).find((x) => same(x, cell(a.FolderName)));
  if (!n) fail('Could not find a replicated folder with name "' + cell(a.FolderName) + '" in replication group "' + g.name + '".', 'ObjectNotFound: (:) [Set-DfsrMembership], DfsrException', 'Set.DfsrMembership.FolderNotFound');
  const out = [];
  for (const x of arr(a.ComputerName)) {
    const h = W.host(cell(x)); if (!h || !g.members.includes(h)) fail('The computer "' + cell(x) + '" is not a member of the replication group "' + g.name + '".', 'ObjectNotFound: (:) [Set-DfsrMembership], DfsrException', 'Set.DfsrMembership.MemberNotFound');
    const m = g.memb[h + '|' + n];
    if (a.ContentPath) { const fs = W.fs(S.L, h); if (!fs || !W.dirKey(fs, cell(a.ContentPath))) fail('The content path "' + cell(a.ContentPath) + '" does not exist on ' + h + '.', 'ObjectNotFound: (:) [Set-DfsrMembership], DfsrException', 'Set.DfsrMembership.ContentPathNotFound'); m.path = W.dirKey(fs, cell(a.ContentPath)); }
    if (a.PrimaryMember != null) { if (truthy(a.PrimaryMember)) for (const y of g.members) if (g.memb[y + '|' + n]) g.memb[y + '|' + n].primary = false; m.primary = truthy(a.PrimaryMember); }
    if (a.StagingPathQuotaInMB != null) m.staging = Number(a.StagingPathQuotaInMB);
    if (a.ReadOnly != null) m.ro = truthy(a.ReadOnly);
    out.push(membObj(S, g, h, n));
  }
  W.log(S.L, 'dfsr', { g: g.name });
  return out;
});
def('Get-DfsrMembership', 'GroupName ComputerName FolderName', Object.assign({ pos: ['GroupName'] }, DR), (S, a) => Object.values(S.L.dfsr).filter((g) => !a.GroupName || wild(g.name, cell(a.GroupName))).flatMap((g) => Object.keys(g.memb).map((k) => k.split('|')).filter(([h, n]) => (!a.ComputerName || arr(a.ComputerName).some((x) => same(x, h))) && (!a.FolderName || same(n, cell(a.FolderName)))).map(([h, n]) => membObj(S, g, h, n))));
function pollAd(S, hosts) {
  for (const h of hosts) for (const g of Object.values(S.L.dfsr)) if (g.members.includes(h) && !g.polled.includes(h)) g.polled.push(h);
  W.log(S.L, 'pollad', { hosts });
}
def('Update-DfsrConfigurationFromAD', 'ComputerName', Object.assign({ pos: ['ComputerName'] }, DR), (S, a) => { const hs = a.ComputerName ? targets(S, a) : [here(S)]; for (const h of hs) if (!W.feature(S.L, h, 'FS-DFS-Replication')) fail('The DFS Replication service is not installed or not running on ' + h + '.', 'ConnectionError: (' + h + ':String) [Update-DfsrConfigurationFromAD], DfsrException', 'Update.DfsrConfigurationFromAD.ServiceNotRunning'); pollAd(S, hs); return []; });
def('Get-DfsrBacklog', 'GroupName* FolderName* SourceComputerName* DestinationComputerName*', Object.assign({}, DR), (S, a) => {
  const g = rg(S, cell(a.GroupName), 'Get-DfsrBacklog'), n = Object.keys(g.folders).find((x) => same(x, cell(a.FolderName)));
  need(n, 'Could not find replicated folder ' + cell(a.FolderName) + '.');
  const s = W.host(cell(a.SourceComputerName)), d = W.host(cell(a.DestinationComputerName));
  if (W.dfsrState(S.L, g, n, d) === 'Uninitialized' || W.dfsrState(S.L, g, n, s) === 'Uninitialized') fail('The DFS Replication service on computer "' + (W.dfsrState(S.L, g, n, d) === 'Uninitialized' ? d : s) + '" has not yet retrieved the replication configuration from Active Directory.', 'InvalidOperation: (:) [Get-DfsrBacklog], DfsrException', 'Get.DfsrBacklog.MemberNotInitialized');
  const b = W.backlog(S.L, g, n, s, d);
  W.log(S.L, 'backlog', { group: g.name, n: b });
  if (!b) return a.Verbose ? ['VERBOSE: No backlog for the replicated folder named "' + n + '"'] : [];
  const files = W.communFiles().slice(0, 100);
  return (a.Verbose ? ['VERBOSE: The replicated folder has a backlog of files. Replicated folder: "' + n + '". Count: ' + b] : []).concat(files.slice(0, 12).map((f, i) => O('DfsrIdRecordData', { FileName: f.name, FullPathName: 'D:\\Partages\\Commun\\' + f.name, Index: i + 1, Uid: '{' + low(W.guid(f.name)) + '}-v' + (812 + i) }, T('FileName', 'FullPathName', 'Index', 'Uid'))));
});
def('Write-DfsrHealthReport', 'GroupName* ReferenceComputerName* Path* MemberComputerName', Object.assign({}, DR), (S, a) => { const g = rg(S, cell(a.GroupName), 'Write-DfsrHealthReport'); writeFile(S, cell(a.Path) + '\\Health-' + g.name + '.html', '<html>DFS Replication Health Report</html>', false); W.log(S.L, 'dfsrhealth', { g: g.name }); return []; });

// ================================================================ UpdateServices (WSUS)
const WS_ = M('UpdateServices');
const wsus = (S, cmd) => { if (here(S) !== 'SRV-WSUS01') fail('The remote server returned an error: (404) Not Found.', 'NotSpecified: (:) [' + cmd + '], WebException', 'System.Net.WebException,Microsoft.UpdateServices.Commands.' + cmd.replace('-', '') + 'Command'); return S.L.wsus; };
def('Get-WsusServer', 'Name PortNumber UseSsl?', Object.assign({ pos: ['Name'] }, WS_), (S) => { wsus(S, 'Get-WsusServer'); return [O('UpdateServer', { Name: 'SRV-WSUS01', PortNumber: 8530, ServerProtocolVersion: '1.20', Version: '10.0.17763.7919', IsServerLocal: true, UseSecureConnection: false }, LST('Name', 'PortNumber', 'ServerProtocolVersion', 'Version', 'IsServerLocal', 'UseSecureConnection'))]; });
def('Get-WsusComputer', 'ComputerTargetGroups NameIncludes ComputerUpdateStatus All?', Object.assign({}, WS_), (S, a) => {
  const w = wsus(S, 'Get-WsusComputer');
  return w.computers.filter((c) => (!a.ComputerTargetGroups || arr(a.ComputerTargetGroups).some((g) => same(g, c.group) || same(g, 'Tous les ordinateurs'))) && (!a.NameIncludes || low(c.name).includes(low(cell(a.NameIncludes)))))
    .map((c) => O('WsusComputer', { Computer: c.name, 'IP Address': (W.hostInfo(c.name.split('.')[0]) || { ip: '10.10.10.' + (c.name.length * 9 % 200) }).ip, 'Operating System': W.hostInfo(c.name.split('.')[0]) && /srv/.test(c.name) ? W.hostInfo(c.name.split('.')[0]).caption.replace('Microsoft ', '') : c.ver.startsWith('10.0.17763') ? 'Windows Server 2019 Standard' : c.ver.startsWith('10.0.14393') ? 'Windows Server 2016 Standard' : c.ver.startsWith('10.0.19045') ? 'Windows 10 Enterprise' : 'Windows 11 Enterprise', 'Last Status Report': c.last ? W.us(W.date(S.L, c.last * 86400)) : W.us(W.date(S.L, 3 * 3600)) }, T('Computer', 'IP Address', 'Operating System', 'Last Status Report'), { $hidden: { ComputerTargetGroup: c.group, Version: c.ver } }));
});
const wuObj = (S, u) => {
  const ok = Object.keys(u.approvals).length;
  const pct = u.pilot ? 62 : 100;
  return O('WsusUpdate', { Title: u.title, Classification: u.cls, InstalledOrNotApplicablePercentage: pct, Approved: u.declined ? 'Declined' : ok ? 'Install' : 'NotApproved' }, T('Title', 'Classification', 'InstalledOrNotApplicablePercentage', 'Approved'), { $kb: u.kb, $hidden: { UpdateId: low(W.guid(u.kb)), KnowledgebaseArticles: [u.kb.replace('KB', '')], Products: [u.prod], UpdatesSupersedingThisUpdate: u.by ? [u.by] : 'None', ComputersNeedingThisUpdate: u.pilot && !u.declined ? 3 : 0, IsDeclined: u.declined, ApprovedGroups: Object.keys(u.approvals) } });
};
def('Get-WsusUpdate', 'UpdateId Classification Approval Status', Object.assign({}, WS_), (S, a) => {
  const w = wsus(S, 'Get-WsusUpdate');
  const cls = a.Classification ? cell(a.Classification) : 'All', ap = a.Approval ? cell(a.Approval) : 'AnyExceptDeclined', st = a.Status ? cell(a.Status) : 'Any';
  if (!['All', 'Critical', 'Security', 'WSUS'].some((x) => same(x, cls))) fail('Cannot bind parameter \'Classification\'. Cannot convert value "' + cls + '" to type "Microsoft.UpdateServices.Commands.WsusUpdateClassifications". Error: "Unable to match the identifier name ' + cls + ' to a valid enumerator name. Specify one of the following enumerator names and try again:\nAll, Critical, Security, WSUS"', 'InvalidArgument: (:) [Get-WsusUpdate], ParameterBindingException', 'CannotConvertArgumentNoMessage,Microsoft.UpdateServices.Commands.GetWsusUpdateCommand');
  if (!['Approved', 'Unapproved', 'AnyExceptDeclined', 'Declined'].some((x) => same(x, ap))) fail('Cannot bind parameter \'Approval\'. Specify one of the following enumerator names and try again:\nApproved, Unapproved, AnyExceptDeclined, Declined', 'InvalidArgument: (:) [Get-WsusUpdate], ParameterBindingException', 'CannotConvertArgumentNoMessage,Microsoft.UpdateServices.Commands.GetWsusUpdateCommand');
  return w.updates.filter((u) => {
    if (same(cls, 'Critical') && u.cls !== 'Critical Updates') return false;
    if (same(cls, 'Security') && u.cls !== 'Security Updates') return false;
    if (same(ap, 'Approved') && (u.declined || !Object.keys(u.approvals).length)) return false;
    if (same(ap, 'Unapproved') && (u.declined || Object.keys(u.approvals).length)) return false;
    if (same(ap, 'AnyExceptDeclined') && u.declined) return false;
    if (same(ap, 'Declined') && !u.declined) return false;
    if (/^(Needed|FailedOrNeeded)$/i.test(st) && !u.pilot) return false;
    if (/^InstalledOrNotApplicable/i.test(st) && u.pilot) return false;
    return true;
  }).map((u) => wuObj(S, u));
});
def('Approve-WsusUpdate', 'Action* TargetGroupName* Update', Object.assign({ pipe: true }, WS_), (S, a, input) => {
  const w = wsus(S, 'Approve-WsusUpdate');
  const grp = w.groups.find((g) => same(g, cell(a.TargetGroupName)));
  if (!grp) fail('The target group "' + cell(a.TargetGroupName) + '" does not exist.', 'ObjectNotFound: (:) [Approve-WsusUpdate], ArgumentException', 'TargetGroupNotFound,Microsoft.UpdateServices.Commands.ApproveWsusUpdateCommand');
  const action = ['Install', 'Uninstall', 'NotApproved', 'All'].find((x) => same(x, cell(a.Action)));
  need(action, 'Cannot bind parameter \'Action\'. Specify one of: Install, Uninstall, NotApproved, All.');
  const ups = input.filter((x) => x.$kb).map((x) => W.wsusUpdate(S.L, x.$kb));
  if (!ups.length) fail('Approve-WsusUpdate expects updates from the pipeline (Get-WsusUpdate ... | Approve-WsusUpdate).', 'InvalidArgument: (:) [Approve-WsusUpdate], ArgumentException', 'NoUpdateSpecified,Microsoft.UpdateServices.Commands.ApproveWsusUpdateCommand');
  for (const u of ups) { if (u.declined) continue; if (action === 'NotApproved') delete u.approvals[grp]; else u.approvals[grp] = action; }
  W.log(S.L, 'wsusapprove', { grp, kbs: ups.map((u) => u.kb) });
  return [];
});
def('Deny-WsusUpdate', 'Update', Object.assign({ pipe: true }, WS_), (S, a, input) => {
  wsus(S, 'Deny-WsusUpdate');
  const ups = input.filter((x) => x.$kb).map((x) => W.wsusUpdate(S.L, x.$kb));
  for (const u of ups) { u.declined = true; u.approvals = {}; }
  W.log(S.L, 'wsusdeny', { kbs: ups.map((u) => u.kb) });
  return [];
});
def('Invoke-WsusServerCleanup', 'CleanupObsoleteComputers? CleanupObsoleteUpdates? CleanupUnneededContentFiles? CompressUpdates? DeclineExpiredUpdates? DeclineSupersededUpdates?', Object.assign({}, WS_), (S, a) => {
  const w = wsus(S, 'Invoke-WsusServerCleanup'); const res = [];
  if (a.DeclineSupersededUpdates) { const n = w.updates.filter((u) => u.by && !u.declined && !Object.keys(u.approvals).length && W.wsusUpdate(S.L, u.by) && Object.keys(W.wsusUpdate(S.L, u.by).approvals).length).length; res.push('Superseded Updates Declined:' + n); }
  if (a.DeclineExpiredUpdates) res.push('Expired Updates Declined:0');
  if (a.CleanupObsoleteUpdates) { res.push('Obsolete Updates Deleted:' + w.obsolete); w.obsolete = 0; }
  if (a.CompressUpdates) res.push('Updates Compressed:' + (w.cleaned ? 0 : 41));
  if (a.CleanupObsoleteComputers) { const n = w.computers.filter((c) => c.last > 30).length; w.computers = w.computers.filter((c) => !(c.last > 30)); res.push('Obsolete Computers Deleted:' + n); }
  if (a.CleanupUnneededContentFiles) { const freed = Math.max(0, Math.round((w.content - 23.8) * W.GB)); res.push('Diskspace Freed:' + freed); w.content = 23.8; }
  if (a.CleanupObsoleteUpdates && a.CleanupUnneededContentFiles) w.cleaned = true;
  W.log(S.L, 'wsusclean', { done: w.cleaned });
  return res;
});

// ================================================================ commandes natives (définies dans sim.js)
const NATIVE = {};
W.ARC = { sub: '8e4f2a6c-1d3b-4c5e-a7f9-0b2d4e6f8a1c', tenant: '5b2d8c1e-4a7f-4f0e-9b3a-2c6d1e8f7a90' };
W.installNatives({ NATIVE, here, writeFile, locate, pollAd, setSvc, lit, sizeStr, gpresultText, dnsFor, DEFSH });

// ---------------------------------------------------------------- aide, complétion
function syntax(c, examples) {
  const params = c.p.map((p) => (c.req.includes(p) ? '-' + p + ' <' + (/Name|Path|Target|Key|Zone|Group|Folder/.test(p) ? 'string' : 'Object') + '>' : '[-' + p + ' <Object>]')).concat(c.sw.map((s) => '[-' + s + ']'));
  const out = ['', 'NAME', '    ' + c.name, '', 'SYNTAX', '    ' + c.name + ' ' + params.join(' ') + ' [<CommonParameters>]', '', 'MODULE', '    ' + c.mod];
  if (W.HELPEX[c.name]) out.push('', 'EXAMPLES', ...W.HELPEX[c.name].map((e) => '    PS C:\\> ' + e));
  else if (examples) out.push('', 'REMARKS', '    Get-Help ne trouve pas d\'exemple local pour cette commande.');
  out.push('');
  return out;
}
function helpTopics(miss) {
  const out = [''];
  if (miss) out.push('Get-Help : Get-Help could not find ' + miss + ' in a help file in this session.', '');
  out.push('TOPIC', '    Windows PowerShell Help System', '', 'SHORT DESCRIPTION', '    Displays help about Windows PowerShell cmdlets and concepts.', '', '  Exemples utiles dans ce labo :', '    Get-Command -Module DnsServer, DhcpServer, GroupPolicy, SmbShare, FileServerResourceManager, DFSN, DFSR, UpdateServices', '    Get-Help New-GPLink -Examples', '    Get-Help Add-DhcpServerv4Failover -Examples', '');
  return out;
}
function complete(S, line) {
  const m = /([^\s|;(]*)$/.exec(line); const prefix = m[1]; const before = line.slice(0, line.length - prefix.length);
  const seg = before.split(/[|;]/).pop().trim().split(/\s+/).filter(Boolean);
  let opts;
  if (!seg.length) opts = Object.values(CMDS).filter((c) => moduleOk(S, c.mod)).map((c) => c.name).concat(Object.keys(NATIVE));
  else {
    const c = lookup(seg[0]), last = low(seg[seg.length - 1]);
    if (prefix.startsWith('-') && c) opts = c.p.concat(c.sw).map((p) => '-' + p);
    else if (/^-(computername|cimsession|computer|sourcecomputername|destinationcomputername|partnerserver|dnsname)$/.test(last)) opts = Object.keys(W.HOSTS);
    else if (/^-(zonename)$/.test(last) || (c && /DnsServerZone|DnsServerPrimaryZone/.test(c.name) && last === '-name')) opts = Object.keys(S.L.dns.zones);
    else if (last === '-scopeid') opts = Object.keys(S.L.dhcp['SRV-AD01'].scopes).concat(['10.10.60.0']);
    else if (last === '-target' || last === '-searchbase') opts = W.OUS.map((o) => o[1]).concat([W.DN]);
    else if (c && c.mod === 'GroupPolicy' && last === '-name') opts = Object.keys(S.L.gp.gpos);
    else if (last === '-targetname' || last === '-accountname') opts = Object.keys(S.L.ad.groups).concat(['Authenticated Users', 'Domain Computers', 'Everyone']);
    else if (last === '-permissionlevel') opts = ['GpoRead', 'GpoApply', 'GpoEdit', 'GpoEditDeleteModifySecurity', 'None'];
    else if (last === '-replicationscope') opts = ['Domain', 'Forest', 'Legacy'];
    else if (last === '-dynamicupdate') opts = ['Secure', 'NonsecureAndSecure', 'None'];
    else if (last === '-dynamicupdates') opts = ['Always', 'OnClientRequest', 'Never'];
    else if (last === '-type' && c && c.name === 'Set-GPRegistryValue') opts = ['DWord', 'String', 'ExpandString', 'MultiString', 'QWord'];
    else if (last === '-key') opts = [...new Set(W.ADMX.map((x) => x.key))];
    else if (last === '-valuename') opts = W.ADMX.map((x) => x.val);
    else if (last === '-includegroup') opts = Object.keys(W.FGROUPS);
    else if (last === '-folderenumerationmode') opts = ['AccessBased', 'Unrestricted'];
    else if (last === '-classification') opts = ['All', 'Critical', 'Security', 'WSUS'];
    else if (last === '-approval') opts = ['Approved', 'Unapproved', 'AnyExceptDeclined', 'Declined'];
    else if (last === '-status') opts = ['Any', 'Needed', 'FailedOrNeeded', 'InstalledOrNotApplicable'];
    else if (last === '-targetgroupname') opts = S.L.wsus.groups;
    else if (last === '-groupname') opts = Object.keys(S.L.dfsr).concat(['RG-Commun']);
    else if (/^-(path|contentpath|targetpath|filepath|destination)$/.test(last)) opts = ['D:\\Partages', 'D:\\Partages\\Commun', 'D:\\Partages\\Compta', 'C:\\DFSRoots\\Partages', '\\\\aurora.local\\Partages', '\\\\aurora.local\\Partages\\Commun', '\\\\SRV-FICHIERS01\\Commun', '\\\\SRV-FICHIERS02\\Commun', 'C:\\Sauvegardes\\GPO', 'C:\\Rapports\\'];
    else if (c && /Service$/.test(c.name)) opts = Object.keys(W.SVC);
    else if (!c && NATIVE[low(seg[0])]) opts = { dcdiag: ['/test:dns', '/s:SRV-AD02', '/q'], repadmin: ['/replsummary', '/showrepl', '/syncall'], nltest: ['/dsgetdc:aurora.local', '/server:SRV-AD02', '/dsregdns', '/dclist:aurora.local'], gpresult: ['/r', '/s', '/user', '/scope', 'computer', 'user', '/h'], gpupdate: ['/force', '/target:computer', '/target:user'], vssadmin: ['list', 'add', 'create', 'shadowstorage', 'shadows', 'shadow', '/for=D:', '/on=D:', '/maxsize=15%'], icacls: ['D:\\Partages\\Compta', '/inheritance:d', '/grant', '/remove:g', '/t'], klist: ['purge', '-li', '0x3e7'], azcmagent: ['show', 'connect', 'check', '--resource-group', '--tenant-id', '--subscription-id', '--location', '--use-device-code'], ipconfig: ['/all', '/registerdns', '/flushdns'] }[low(seg[0])] || [];
    else opts = Object.keys(W.HOSTS).concat(Object.keys(S.L.gp.gpos));
  }
  const p = prefix.replace(/^["']/, '');
  const found = [...new Set(opts)].filter((x) => low(x).startsWith(low(p)));
  if (!found.length) return null;
  let common = found[0];
  while (common && !found.every((x) => low(x).startsWith(low(common)))) common = common.slice(0, -1);
  if (common.length < p.length) return null;
  const v = found.length === 1 && /\s/.test(common) ? '"' + common + '"' : common;
  return before + v + (found.length === 1 ? ' ' : '');
}

// ---------------------------------------------------------------- topologie
function drawTopo(svg, lab, L, sel, RT, esc) {
  const routers = Object.keys(lab.routers || {});
  const node = (name, x, y) => {
    const on = routers.includes(name), i = W.hostInfo(name);
    const cls = 'ws-node' + (on ? ' ws-node-on' : '') + (sel === name ? ' ws-node-sel' : '');
    return '<g class="' + cls + '"' + (on ? ' data-r="' + esc(name) + '" tabindex="0" role="button" aria-label="Ouvrir le terminal de ' + esc(name) + '"' : '') + ' transform="translate(' + x + ',' + y + ')"><rect x="-66" y="-20" width="132" height="40" rx="7"/><path class="ws-ico" d="M-57 -9h13v18h-13zM-54 -5h7M-54 -1h7M-54 3h4"/><text x="-38" y="-3">' + esc(name) + '</text><text class="ws-sub" x="-38" y="11">' + esc(i.ip) + '</text></g>';
  };
  svg.innerHTML = '<rect class="ws-site" x="16" y="18" width="470" height="266" rx="14"/><text class="ws-site-t" x="32" y="42">Site AD « Siege » · VLAN 10, 20, 50, 60</text>'
    + '<rect class="ws-site" x="502" y="18" width="242" height="266" rx="14"/><text class="ws-site-t" x="518" y="42">Site AD « Stade » · VLAN 40</text>'
    + '<path class="ws-link" d="M486 150 H502"/><text class="ws-sub" x="508" y="276">lien MPLS 1 Gbit/s vers le siège</text>'
    + node('SRV-AD01', 100, 90) + node('SRV-AD02', 244, 90) + node('SRV-WSUS01', 400, 90)
    + node('SRV-FICHIERS01', 172, 180) + node('PC-LEA', 100, 250) + node('CAISSE-01', 330, 250)
    + node('SRV-FICHIERS02', 622, 110) + node('PC-STADE07', 622, 210);
}

G.ENGINE = {
  api: W,
  createLab: W.create,
  snapshot: W.snapshot,
  restore: W.restore,
  tick: (L, dt) => W.tick(L, dt),
  session(L, name) {
    L.R[name] = { out: [] };
    const home = 'C:\\Users\\adm-ql01';
    return { L, name, host: W.host(name) || 'SRV-AD01', home, cwd: home, vars: Object.create(null), env: { COMPUTERNAME: W.host(name) || name, USERDOMAIN: 'AURORA', USERNAME: 'adm-ql01', ProgramW6432: 'C:\\Program Files' }, code: 0, remote: null, pending: null };
  },
  exec,
  complete,
  prompt: (S) => (S.remote ? '[' + S.remote + ']: PS C:\\Users\\adm-ql01\\Documents> ' : 'PS ' + S.cwd + '> '),
  noHelpKey: true,
  help: () => helpTopics().join('\n'),
  classify: (l) => (errorLines.has(l) || /^(Error|ERROR|FATAL|\*\*\*)\b|failed test|Error: Missing/.test(l) ? 'err' : /passed test|completed successfully|^Successfully|Operation Succeeded|Connected machine to Azure|purged!/.test(l) ? 'okk' : /^\s*Warning|^WARNING|^VERBOSE/.test(l) ? 'pb' : /^PS |^\[SRV/.test(l) ? 'ps' : null),
  tabInfo: (L, name) => ({ ok: true, label: 'PowerShell 5.1' }),
  termBanner: 'Windows PowerShell 5.1 · serveur en-US. Get-Command -Module DnsServer pour lister, Get-Help <cmdlet> -Examples, Tab pour compléter.',
  drawTopo,
  legend: '<span class="ws-leg"><b>Cadre bleu</b> : terminal ouvert dans cette mission (clique pour y aller). Les sites AD déterminent le contrôleur et la cible DFS qu’un client reçoit.</span>',
  consoles: (L) => [
    { id: 'mmc', label: 'Outils d’administration', url: W.base + (L.ui.route || ''), icon: 'shield', mount: (el, ctx) => W.mount(el, ctx) },
    { id: 'sm', label: 'Gestionnaire de serveur', url: 'servermanager.aurora.local/#' + (L.ui.sm || 'dashboard'), icon: 'server', mount: (el, ctx) => W.mountSM(el, ctx) },
  ],
};
W.exec = exec;
})(typeof window !== 'undefined' ? window : globalThis);

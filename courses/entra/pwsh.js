/* Uptime · Entra ID — terminal PowerShell 7 + Microsoft Graph PowerShell SDK (simulés, sans DOM).
   Sous-ensemble fidèle du langage : variables, pipeline, scriptblocks, foreach/if, hashtables, membres, comparaisons.
   Les cmdlets lisent et modifient le même état de tenant que la console (via ENTRA.act). */
(function (G) {
'use strict';
const X = G.ENTRA; const { gid, norm, D, H, MIN } = X.util; const Q = X.q;
const SDKV = '2.41.2';

// ===================================================================== erreurs
class PSError extends Error { constructor(msg, o = {}) { super(msg); Object.assign(this, o); } }
const graphErr = (cmd, msg, status, code) => new PSError(msg, { cmd, status, code, graph: true });
const parseErr = (msg, src, pos, len) => new PSError(msg, { parse: true, src, pos, len: len || 1 });

// ===================================================================== analyse syntaxique
const KEYWORDS = new Set(['foreach', 'if', 'else', 'elseif', 'function', 'return', 'for', 'while']);
function Parser(src) { this.s = src; this.i = 0; }
const P = Parser.prototype;
P.peek = function (o = 0) { return this.s[this.i + o]; };
P.ws = function (nl = true) { while (this.i < this.s.length) { const c = this.s[this.i]; if (c === ' ' || c === '\t' || (nl && (c === '\n' || c === '\r'))) this.i++; else if (c === '#' ) { while (this.i < this.s.length && this.s[this.i] !== '\n') this.i++; } else if (c === '`' && (this.s[this.i + 1] === '\n')) this.i += 2; else break; } };
P.err = function (msg, pos, len) { throw parseErr(msg, this.s, pos == null ? this.i : pos, len); };
P.eof = function () { return this.i >= this.s.length; };
P.word = function () { const m = /^[A-Za-z_][\w-]*/.exec(this.s.slice(this.i)); if (!m) return null; this.i += m[0].length; return m[0]; };

P.statements = function (end) {
  const out = [];
  for (;;) {
    this.ws(true);
    while (this.peek() === ';') { this.i++; this.ws(true); }
    if (this.eof()) { if (end) this.err(`Missing closing '${end}' in statement block or type definition.`, this.s.length); break; }
    if (end && this.peek() === end) break;
    out.push(this.statement());
    this.ws(false);
    if (!this.eof() && ![';', '\n', '\r', end].includes(this.peek())) this.err(`Unexpected token '${this.s.slice(this.i).split(/\s/)[0]}' in expression or statement.`);
  }
  return out;
};
P.statement = function () {
  const start = this.i;
  const m = /^(foreach|if)\s*\(/i.exec(this.s.slice(this.i));
  if (m) {
    const kw = m[1].toLowerCase(); this.i += m[0].length;
    if (kw === 'foreach') {
      this.ws(); if (this.peek() !== '$') this.err('Missing variable name after foreach.');
      const v = this.variable(); this.ws(); const w = this.word(); if (!w || w.toLowerCase() !== 'in') this.err("Missing 'in' after variable in foreach loop.");
      this.ws(); const coll = this.pipeline(); this.ws(); if (this.peek() !== ')') this.err("Missing closing ')' after expression in 'foreach' statement."); this.i++;
      this.ws(); if (this.peek() !== '{') this.err("Missing opening '{' of the foreach loop body."); this.i++;
      const body = this.statements('}'); this.i++;
      return { k: 'foreach', v: v.name, coll, body };
    }
    const cond = this.pipeline(); this.ws(); if (this.peek() !== ')') this.err("Missing closing ')' after expression in 'if' statement."); this.i++;
    this.ws(); if (this.peek() !== '{') this.err("Missing statement block after if ( condition )."); this.i++;
    const body = this.statements('}'); this.i++;
    const node = { k: 'if', branches: [[cond, body]], els: null };
    for (;;) {
      const save = this.i; this.ws(true);
      const e = /^(elseif\s*\(|else\s*\{)/i.exec(this.s.slice(this.i));
      if (!e) { this.i = save; break; }
      this.i += e[0].length;
      if (/^elseif/i.test(e[0])) { const c = this.pipeline(); this.ws(); this.i++; this.ws(); this.i++; const b = this.statements('}'); this.i++; node.branches.push([c, b]); }
      else { node.els = this.statements('}'); this.i++; break; }
    }
    return node;
  }
  // affectation ?
  if (this.peek() === '$') {
    const save = this.i; const v = this.variable(); const target = this.postfix(v); this.ws(false);
    const am = /^(\+=|-=|=)(?!=)/.exec(this.s.slice(this.i));
    if (am && (target.k === 'var' || target.k === 'member' || target.k === 'index')) { this.i += am[0].length; this.ws(); const val = this.pipeline(); return { k: 'assign', target, op: am[1], val }; }
    this.i = save;
  }
  return this.pipeline();
};
P.pipeline = function () {
  const els = [this.element(true)];
  for (;;) { this.ws(false); if (this.peek() === '|' && this.peek(1) !== '|') { this.i++; this.ws(true); els.push(this.element(false)); } else break; }
  return { k: 'pipe', els };
};
P.element = function (first) {
  this.ws(false);
  const c = this.peek();
  if (c === undefined) this.err('An empty pipe element is not allowed.');
  if (c === '&') { this.i++; this.ws(); }
  if (/[A-Za-z_]/.test(c) || c === '?' || c === '%') {
    const save = this.i; let name;
    if (c === '?' || c === '%') { name = c; this.i++; } else name = this.word();
    // un mot suivi de '.' + espace n'existe pas ; un mot réservé seul → expression ?
    if (name && !/^(true|false)$/i.test(name)) return this.command(name, save);
    this.i = save;
  }
  if (!first) this.err('Expressions are only allowed as the first element of a pipeline.');
  return { k: 'expr', e: this.expr() };
};
P.command = function (name, start) {
  const args = [];
  for (;;) {
    this.ws(false);
    const c = this.peek();
    if (c === undefined || c === '|' || c === ';' || c === ')' || c === '}' || c === '\n' || c === '\r') break;
    if (c === '-' && /[A-Za-z_]/.test(this.peek(1) || '')) {
      this.i++; const pn = this.word();
      if (this.peek() === ':') { this.i++; const v = this.cmdArg(); args.push({ k: 'param', n: pn, v }); }
      else args.push({ k: 'param', n: pn });
      continue;
    }
    if (c === '-' && this.peek(1) === '-') { this.i += 2; continue; }
    args.push({ k: 'arg', v: this.cmdArg() });
  }
  return { k: 'cmd', name, args, pos: start };
};
P.cmdArg = function () {
  const items = [this.cmdArgOne()];
  for (;;) { const save = this.i; this.ws(false); if (this.peek() === ',') { this.i++; this.ws(false); items.push(this.cmdArgOne()); } else { this.i = save; break; } }
  return items.length === 1 ? items[0] : { k: 'array', items };
};
P.cmdArgOne = function () {
  const c = this.peek();
  if (c === '$' || c === '(' || c === '@' || c === "'" || c === '"' || c === '{' || c === '[' || (/[0-9]/.test(c) && /^\d+(\.\d+)?(?=[\s,|;)}]|$)/.test(this.s.slice(this.i)))) return this.postfix(this.primary());
  // mot nu
  const m = /^[^\s,|;)}{(]+/.exec(this.s.slice(this.i));
  if (!m) this.err(`Missing argument in parameter list.`);
  this.i += m[0].length;
  return { k: 'lit', v: m[0] };
};
// ---------- expressions
const CMP = ['eq', 'ne', 'gt', 'ge', 'lt', 'le', 'like', 'notlike', 'match', 'notmatch', 'contains', 'notcontains', 'in', 'notin', 'replace', 'split', 'join', 'is', 'isnot'];
const CMPRE = new RegExp('^-(?:[ic])?(' + CMP.join('|') + ')(?![\\w-])', 'i');
P.expr = function () { return this.logical(); };
P.logical = function () {
  let a = this.comparison();
  for (;;) { const save = this.i; this.ws(false); const m = /^-(and|or|xor)(?![\w-])/i.exec(this.s.slice(this.i)); if (!m) { this.i = save; break; } this.i += m[0].length; this.ws(true); a = { k: 'logic', op: m[1].toLowerCase(), a, b: this.comparison() }; }
  return a;
};
P.comparison = function () {
  let a = this.additive();
  for (;;) { const save = this.i; this.ws(false); const m = CMPRE.exec(this.s.slice(this.i)); if (!m) { this.i = save; break; } this.i += m[0].length; this.ws(true); a = { k: 'cmp', op: m[1].toLowerCase(), cs: /^-c/i.test(m[0]), a, b: this.additive() }; }
  return a;
};
P.additive = function () {
  let a = this.multiplicative();
  for (;;) { const save = this.i; this.ws(false); const c = this.peek(); if ((c === '+' || (c === '-' && !/[A-Za-z]/.test(this.peek(1) || ''))) && this.peek(1) !== '=') { this.i++; this.ws(true); a = { k: 'arith', op: c, a, b: this.multiplicative() }; } else { this.i = save; break; } }
  return a;
};
P.multiplicative = function () {
  let a = this.comma();
  for (;;) { const save = this.i; this.ws(false); const c = this.peek(); if ((c === '*' || c === '/' || c === '%') && this.peek(1) !== '=') { this.i++; this.ws(true); a = { k: 'arith', op: c, a, b: this.comma() }; } else { this.i = save; break; } }
  return a;
};
P.comma = function () {
  const first = this.unary(); const items = [first];
  for (;;) { const save = this.i; this.ws(false); if (this.peek() === ',') { this.i++; this.ws(true); items.push(this.unary()); } else { this.i = save; break; } }
  return items.length > 1 ? { k: 'array', items } : first;
};
P.unary = function () {
  this.ws(false);
  const m = /^-not(?![\w-])/i.exec(this.s.slice(this.i));
  if (m) { this.i += m[0].length; this.ws(); return { k: 'not', a: this.unary() }; }
  if (this.peek() === '!') { this.i++; this.ws(); return { k: 'not', a: this.unary() }; }
  if (this.peek() === '-' && /[0-9$(]/.test(this.peek(1) || '')) { this.i++; return { k: 'neg', a: this.unary() }; }
  const cast = /^\[([A-Za-z][\w.]*)\](?!\s*::)/.exec(this.s.slice(this.i));
  if (cast) { this.i += cast[0].length; this.ws(false); return { k: 'cast', type: cast[1].toLowerCase(), a: this.unary() }; }
  return this.postfix(this.primary());
};
P.variable = function () {
  const st = this.i; this.i++;
  if (this.peek() === '{') { const j = this.s.indexOf('}', this.i); const n = this.s.slice(this.i + 1, j); this.i = j + 1; return { k: 'var', name: n, pos: st }; }
  const m = /^(_|\$|\?|[A-Za-z_][\w:]*)/.exec(this.s.slice(this.i));
  if (!m) this.err('Variable reference is not valid.', st);
  this.i += m[0].length;
  return { k: 'var', name: m[0].replace(/^(global|script|local|env):/i, ''), env: /^env:/i.test(m[0]), pos: st };
};
P.primary = function () {
  const c = this.peek(), st = this.i;
  if (c === '$') {
    if (this.peek(1) === '(') { this.i += 2; const b = this.statements(')'); this.i++; return { k: 'sub', b }; }
    return this.variable();
  }
  if (c === '@') {
    if (this.peek(1) === '(') { this.i += 2; const b = this.statements(')'); this.i++; return { k: 'arr', b }; }
    if (this.peek(1) === '{') { this.i += 2; return this.hashtable(); }
    if (this.peek(1) === '"' || this.peek(1) === "'") this.err('Here-strings are not supported in this terminal.');
    this.err("Unrecognized token in source text.");
  }
  if (c === '(') { this.i++; this.ws(true); const p = this.statement(); this.ws(true); if (this.peek() !== ')') this.err("Missing closing ')' in expression."); this.i++; return { k: 'paren', p }; }
  if (c === '{') { this.i++; const b = this.statements('}'); this.i++; return { k: 'sb', b, src: this.s.slice(st + 1, this.i - 1).trim() }; }
  if (c === "'") { let j = this.i + 1, v = ''; for (;;) { if (j >= this.s.length) this.err("The string is missing the terminator: '.", st, this.s.length - st); if (this.s[j] === "'") { if (this.s[j + 1] === "'") { v += "'"; j += 2; continue; } break; } v += this.s[j++]; } this.i = j + 1; return { k: 'str', v }; }
  if (c === '"' || c === '“') { let j = this.i + 1, raw = ''; for (;;) { if (j >= this.s.length) this.err('The string is missing the terminator: ".', st, this.s.length - st); const ch = this.s[j]; if (ch === '`' && j + 1 < this.s.length) { const n = this.s[j + 1]; raw += n === 'n' ? '\n' : n === 't' ? '\t' : n === '"' ? '\u0001Q' : n === '$' ? '\u0001D' : n; j += 2; continue; } if (ch === '"' || ch === '”') { if (this.s[j + 1] === '"') { raw += '\u0001Q'; j += 2; continue; } break; } if (ch === '$' && this.s[j + 1] === '(') { let depth = 0, k = j + 1; for (; k < this.s.length; k++) { if (this.s[k] === '(') depth++; else if (this.s[k] === ')') { depth--; if (!depth) break; } } raw += this.s.slice(j, k + 1); j = k + 1; continue; } raw += ch; j++; } this.i = j + 1; return { k: 'xstr', raw }; }
  if (/[0-9]/.test(c)) { const m = /^(0x[0-9a-f]+|\d+(\.\d+)?)(kb|mb|gb|d)?/i.exec(this.s.slice(this.i)); this.i += m[0].length; let v = +m[1]; if (/kb/i.test(m[3] || '')) v *= 1024; if (/mb/i.test(m[3] || '')) v *= 1048576; return { k: 'num', v }; }
  if (c === '[') { const m = /^\[([A-Za-z][\w.]*)\]::([A-Za-z]+)/.exec(this.s.slice(this.i)); if (m) { this.i += m[0].length; return { k: 'static', type: m[1].toLowerCase(), member: m[2] }; } }
  if (/[A-Za-z]/.test(c || '')) { const w = this.word(); return { k: 'lit', v: w, bare: true }; }
  this.err(c ? `Unexpected token '${c}' in expression or statement.` : 'You must provide a value expression following the operator.');
};
P.hashtable = function () {
  const pairs = [];
  for (;;) {
    this.ws(true); while (this.peek() === ';') { this.i++; this.ws(true); }
    if (this.peek() === '}') { this.i++; break; }
    if (this.eof()) this.err("Missing closing '}' in hash literal.");
    let key; const c = this.peek();
    if (c === "'" || c === '"') key = this.primary(); else { const m = /^[^\s=;}]+/.exec(this.s.slice(this.i)); if (!m) this.err('Missing key before \'=\' in hash literal.'); this.i += m[0].length; key = { k: 'str', v: m[0] }; }
    this.ws(false); if (this.peek() !== '=') this.err("Missing '=' operator after key in hash literal."); this.i++; this.ws(true);
    const v = this.statement();
    pairs.push([key, v]);
  }
  return { k: 'hash', pairs };
};
P.postfix = function (e) {
  for (;;) {
    const c = this.peek();
    if (c === '.' && /[A-Za-z_'"]/.test(this.peek(1) || '')) {
      this.i++; let name; if (this.peek() === "'" || this.peek() === '"') name = this.primary().v; else name = /^[A-Za-z_][\w]*/.exec(this.s.slice(this.i))[0], this.i += name.length;
      if (this.peek() === '(') { this.i++; const args = []; this.ws(); while (this.peek() !== ')') { args.push(this.logical()); this.ws(); if (this.peek() === ',') { this.i++; this.ws(); } else if (this.peek() !== ')') this.err("Missing ')' in method call."); } this.i++; e = { k: 'call', o: e, name, args }; }
      else e = { k: 'member', o: e, name };
      continue;
    }
    if (c === ':' && this.peek(1) === ':' ) { this.i += 2; const name = this.word(); if (this.peek() === '(') { this.i++; const args = []; this.ws(); while (this.peek() !== ')') { args.push(this.logical()); this.ws(); if (this.peek() === ',') this.i++; this.ws(); } this.i++; e = { k: 'call', o: e, name, args, stat: true }; } else e = { k: 'member', o: e, name }; continue; }
    if (c === '[' ) { this.i++; this.ws(); const idx = this.expr(); this.ws(); if (this.peek() !== ']') this.err("Missing ']' after array index expression."); this.i++; e = { k: 'index', o: e, idx }; continue; }
    break;
  }
  return e;
};
function parse(src) { const p = new Parser(src); const st = p.statements(null); return st; }

// ===================================================================== valeurs
const T = (t, o) => Object.defineProperty(o, '__t', { value: t, enumerable: false, writable: true });
const isObj = v => v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && !v.__sb;
const TYPE_FULL = t => t === 'Hashtable' ? 'System.Collections.Hashtable' : t === 'PSCustomObject' ? 'System.Management.Automation.PSCustomObject' : t === 'AuthContext' ? 'Microsoft.Graph.PowerShell.Authentication.AuthContext' : t && t.startsWith('MicrosoftGraph') ? 'Microsoft.Graph.PowerShell.Models.' + t : t || 'System.Object';
function getProp(o, name) {
  if (o == null) return null;
  if (Array.isArray(o)) { if (/^(count|length)$/i.test(name)) return o.length; const r = []; for (const x of o) { const v = getProp(x, name); if (Array.isArray(v)) r.push(...v); else if (v !== undefined && v !== null) r.push(v); else if (v === null) r.push(null); } return r.length ? r : null; }
  if (typeof o === 'string') { if (/^length$/i.test(name)) return o.length; if (/^count$/i.test(name)) return 1; return null; }
  if (o instanceof Date) { const m = { year: o.getFullYear(), month: o.getMonth() + 1, day: o.getDate(), hour: o.getHours(), minute: o.getMinutes(), dayofweek: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][o.getDay()], date: new Date(o.getFullYear(), o.getMonth(), o.getDate()), ticks: o.getTime() * 10000 }; return m[name.toLowerCase()] ?? null; }
  if (isObj(o)) {
    if (o.__t === 'Hashtable') { if (/^count$/i.test(name)) return Object.keys(o).length; if (/^keys$/i.test(name)) return Object.keys(o); if (/^values$/i.test(name)) return Object.values(o); }
    const k = Object.keys(o).find(x => x.toLowerCase() === name.toLowerCase());
    if (k !== undefined) return o[k];
    if (/^count$/i.test(name)) return 1;
    return null;
  }
  if (/^count$/i.test(name)) return 1;
  return null;
}
function setProp(o, name, v) { if (!isObj(o)) throw new PSError(`The property '${name}' cannot be found on this object. Verify that the property exists and can be set.`); const k = Object.keys(o).find(x => x.toLowerCase() === name.toLowerCase()) || name; o[k] = v; }
const truthy = v => { if (Array.isArray(v)) return v.length > 1 || (v.length === 1 && truthy(v[0])); return !(v === null || v === undefined || v === false || v === 0 || v === ''); };
const toStr = v => v == null ? '' : v instanceof Date ? fmtDate(v) : typeof v === 'boolean' ? (v ? 'True' : 'False') : Array.isArray(v) ? v.map(toStr).join(' ') : isObj(v) ? (v.__t === 'Hashtable' ? 'System.Collections.Hashtable' : v.__t === 'PSCustomObject' ? '@{' + Object.keys(v).map(k => k + '=' + toStr(v[k])).join('; ') + '}' : TYPE_FULL(v.__t)) : String(v);
const pad = (n, w = 2) => String(n).padStart(w, '0');
const fmtDate = d => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const isoDate = d => d.toISOString().replace(/\.\d+Z$/, 'Z');
const toDate = v => v instanceof Date ? v : typeof v === 'string' ? (() => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(v.trim()); if (m) return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)); const d = new Date(v); return isNaN(d) ? null : d; })() : typeof v === 'number' ? new Date(v) : null;
function compare(op, a, b, cs) {
  if (Array.isArray(a) && !['contains', 'notcontains', 'in', 'notin', 'join', 'is', 'isnot'].includes(op)) return a.filter(x => truthy(compare(op, x, b, cs)) || (op === 'eq' && x === b && b === false));
  const S = x => (cs ? toStr(x) : toStr(x).toLowerCase());
  const coerce = (x, y) => { if (x instanceof Date) { const d = toDate(y); return [x.getTime(), d ? d.getTime() : NaN]; } if (typeof x === 'number') return [x, Number(y)]; if (typeof x === 'boolean') return [x, typeof y === 'string' ? /^(true|1)$/i.test(y) : !!y]; if (x == null) return [x, y]; return [S(x), y == null ? y : S(y)]; };
  switch (op) {
    case 'eq': { if (a == null || b == null) return a == b; const [x, y] = coerce(a, b); return x === y; }
    case 'ne': { if (a == null || b == null) return a != b; const [x, y] = coerce(a, b); return x !== y; }
    case 'gt': case 'ge': case 'lt': case 'le': { if (a == null) return false; const [x, y] = coerce(a, b); return op === 'gt' ? x > y : op === 'ge' ? x >= y : op === 'lt' ? x < y : x <= y; }
    case 'like': case 'notlike': { const re = new RegExp('^' + toStr(b).replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', cs ? '' : 'i'); const r = re.test(toStr(a)); return op === 'like' ? r : !r; }
    case 'match': case 'notmatch': { let r; try { r = new RegExp(toStr(b), cs ? '' : 'i').test(toStr(a)); } catch (e) { throw new PSError(`Invalid regular expression pattern: ${b}.`); } return op === 'match' ? r : !r; }
    case 'contains': case 'notcontains': { const arr = Array.isArray(a) ? a : [a]; const r = arr.some(x => truthy(compare('eq', x, b, cs)) || (x == null && b == null)); return op === 'contains' ? r : !r; }
    case 'in': case 'notin': { const arr = Array.isArray(b) ? b : [b]; const r = arr.some(x => truthy(compare('eq', a, x, cs))); return op === 'in' ? r : !r; }
    case 'replace': { const [pat, rep] = Array.isArray(b) ? b : [b, '']; return toStr(a).replace(new RegExp(toStr(pat), cs ? 'g' : 'gi'), toStr(rep)); }
    case 'split': return toStr(a).split(new RegExp(toStr(b)));
    case 'join': return (Array.isArray(a) ? a : [a]).map(toStr).join(toStr(b));
  }
  return false;
}

// ===================================================================== évaluation
function Scope(S, parent, locals) { this.S = S; this.parent = parent; this.v = locals || {}; }
Scope.prototype.get = function (n) { const k = n.toLowerCase(); let s = this; while (s) { if (k in s.v) return s.v[k]; s = s.parent; } return undefined; };
Scope.prototype.set = function (n, val) { const k = n.toLowerCase(); let s = this; while (s) { if (k in s.v) { s.v[k] = val; return; } s = s.parent; } this.v[k] = val; };

function evalVar(sc, node) {
  const n = node.name.toLowerCase();
  if (n === 'true') return true; if (n === 'false') return false; if (n === 'null') return null;
  if (n === '_' || n === 'psitem') { const v = sc.get('_'); return v === undefined ? null : v; }
  if (node.env) { const env = { home: '/home/aurora', user: 'aurora', path: '/opt/microsoft/powershell/7:/usr/bin' }; return env[n] || null; }
  if (n === 'home') return '/home/aurora';
  if (n === 'pwd') return '/home/aurora';
  if (n === 'psversiontable') return T('Hashtable', { PSVersion: '7.5.4', PSEdition: 'Core', GitCommitId: '7.5.4', OS: 'Linux (Ubuntu 24.04 LTS)', Platform: 'Unix', PSCompatibleVersions: '{1.0, 2.0, 3.0, 4.0, 5.0, 5.1, 6.0, 7.0}', PSRemotingProtocolVersion: '2.3', SerializationVersion: '1.1.0.1', WSManStackVersion: '3.0' });
  if (n === 'error') return sc.S.errors.slice().reverse();
  const v = sc.get(n); return v === undefined ? null : v;
}
function ev(sc, e) {
  switch (e.k) {
    case 'num': return e.v;
    case 'str': return e.v;
    case 'lit': return e.v;
    case 'xstr': return interp(sc, e.raw);
    case 'var': return evalVar(sc, e);
    case 'sub': { const r = runStatements(sc, e.b, true); return r.length === 0 ? null : r.length === 1 ? r[0] : r; }
    case 'arr': return runStatements(sc, e.b, true);
    case 'paren': { if (e.p.k === 'assign') { runStatement(sc, e.p); return ev(sc, e.p.target); } const r = runPipe(sc, e.p); return r.length === 0 ? null : r.length === 1 && !e.p.forceArr ? r[0] : r; }
    case 'sb': return { __sb: true, b: e.b, src: e.src, sc };
    case 'hash': { const o = T('Hashtable', {}); for (const [k, v] of e.pairs) { const key = toStr(ev(sc, k)); const r = v.k === 'pipe' ? runPipe(sc, v) : (runStatement(sc, v) || []); o[key] = r.length === 0 ? null : r.length === 1 ? r[0] : r; } return o; }
    case 'array': return e.items.map(x => ev(sc, x));
    case 'not': return !truthy(ev(sc, e.a));
    case 'neg': return -Number(ev(sc, e.a));
    case 'logic': { const a = truthy(ev(sc, e.a)); if (e.op === 'and') return a && truthy(ev(sc, e.b)); if (e.op === 'or') return a || truthy(ev(sc, e.b)); return a !== truthy(ev(sc, e.b)); }
    case 'cmp': { const a = ev(sc, e.a), b = ev(sc, e.b); if (e.op === 'is' || e.op === 'isnot') { const r = typeIs(a, toStr(b)); return e.op === 'is' ? r : !r; } return compare(e.op, a, b, e.cs); }
    case 'arith': { const a = ev(sc, e.a), b = ev(sc, e.b); if (e.op === '+') { if (Array.isArray(a)) return a.concat(Array.isArray(b) ? b : [b]); if (a instanceof Date) return new Date(a.getTime() + Number(b)); if (typeof a === 'string') return a + toStr(b); if (isObj(a) && a.__t === 'Hashtable') return T('Hashtable', Object.assign({}, a, b)); return Number(a) + Number(b); } if (e.op === '-') { if (a instanceof Date && b instanceof Date) return T('TimeSpan', { Days: Math.floor((a - b) / D), TotalDays: (a - b) / D, TotalHours: (a - b) / H }); return Number(a) - Number(b); } if (e.op === '*') { if (typeof a === 'string') return a.repeat(Number(b)); return Number(a) * Number(b); } if (e.op === '/') return Number(a) / Number(b); return Number(a) % Number(b); }
    case 'member': { const o = ev(sc, e.o); if (e.o.k === 'static' || (e.o.k === 'lit' && false)) return o; return getProp(o, e.name); }
    case 'index': { const o = ev(sc, e.o), i = ev(sc, e.idx); if (o == null) throw new PSError('Cannot index into a null array.'); if (Array.isArray(o)) { if (Array.isArray(i)) return i.map(k => o[k < 0 ? o.length + k : k]); const k = Number(i); return o[k < 0 ? o.length + k : k] ?? null; } if (typeof o === 'string') return o[Number(i)] ?? null; if (isObj(o)) return getProp(o, toStr(i)); return null; }
    case 'call': return callMethod(sc, e);
    case 'static': return staticMember(sc, e.type, e.member);
    case 'cast': { const v = ev(sc, e.a); switch (e.type) { case 'int': case 'int32': case 'int64': case 'long': return Math.round(Number(v)); case 'string': return toStr(v); case 'bool': return truthy(v); case 'datetime': return toDate(v); case 'array': case 'object[]': return Array.isArray(v) ? v : v == null ? [] : [v]; case 'pscustomobject': if (isObj(v)) { const o = T('PSCustomObject', {}); for (const k of Object.keys(v)) o[k] = v[k]; return o; } return v; default: return v; } }
  }
  throw new PSError('Expression non prise en charge dans ce terminal simulé.');
}
const typeIs = (v, t) => { t = t.replace(/^\[|\]$/g, '').toLowerCase(); if (t === 'string') return typeof v === 'string'; if (t === 'int' || t === 'int32') return Number.isInteger(v); if (t === 'array') return Array.isArray(v); if (t === 'datetime') return v instanceof Date; if (t === 'bool') return typeof v === 'boolean'; return isObj(v) && TYPE_FULL(v.__t).toLowerCase().endsWith(t); };
function interp(sc, raw) {
  let out = '', i = 0;
  while (i < raw.length) {
    const c = raw[i];
    if (c === '\u0001') { out += raw[i + 1] === 'Q' ? '"' : '$'; i += 2; continue; }
    if (c === '$' && raw[i + 1] === '(') { let depth = 0, k = i + 1; for (; k < raw.length; k++) { if (raw[k] === '(') depth++; else if (raw[k] === ')') { depth--; if (!depth) break; } } const inner = raw.slice(i + 2, k); const st = parse(inner); const r = runStatements(sc, st, true); out += r.map(toStr).join(' '); i = k + 1; continue; }
    if (c === '$' && /[A-Za-z_{]/.test(raw[i + 1] || '')) { const m = /^\$(\{[^}]+\}|[A-Za-z_][\w]*)/.exec(raw.slice(i)); const name = m[1].replace(/^\{|\}$/g, ''); const v = evalVar(sc, { name }); out += Array.isArray(v) ? v.map(toStr).join(' ') : toStr(v); i += m[0].length; continue; }
    out += c; i++;
  }
  return out;
}
function staticMember(sc, type, member) {
  const m = member.toLowerCase();
  if (/^(datetime|system\.datetime)$/.test(type)) { if (m === 'now') return new Date(X.now(sc.S.L)); if (m === 'utcnow') return new Date(X.now(sc.S.L)); if (m === 'today') { const d = new Date(X.now(sc.S.L)); d.setHours(0, 0, 0, 0); return d; } }
  if (type === 'math' && m === 'pi') return Math.PI;
  if (type === 'environment' && m === 'username') return 'aurora';
  throw new PSError(`Cannot find an overload or property named "${member}" on type [${type}].`);
}
function callMethod(sc, e) {
  if (e.o.k === 'static') { const t = e.o.type, m = e.name.toLowerCase(); const args = e.args.map(a => ev(sc, a)); if (t === 'math') { const f = Math[m]; if (f) return f(...args.map(Number)); } if (/datetime/.test(t) && m === 'parse') return toDate(args[0]); if (t === 'string' && m === 'isnullorempty') return !args[0]; if (t === 'guid' && m === 'newguid') return gid('g' + Math.random()); throw new PSError(`Method invocation failed because [${t}] does not contain a method named '${e.name}'.`); }
  const o = ev(sc, e.o); const args = e.args.map(a => ev(sc, a)); const m = e.name.toLowerCase();
  if (o instanceof Date) {
    const add = ms => new Date(o.getTime() + ms);
    if (m === 'adddays') return add(Number(args[0]) * D); if (m === 'addhours') return add(Number(args[0]) * H); if (m === 'addminutes') return add(Number(args[0]) * MIN); if (m === 'addmonths') { const d = new Date(o); d.setMonth(d.getMonth() + Number(args[0])); return d; }
    if (m === 'tostring') { if (args[0]) { const f = String(args[0]); return f.replace(/yyyy/g, o.getFullYear()).replace(/MM/g, pad(o.getMonth() + 1)).replace(/dd/g, pad(o.getDate())).replace(/HH/g, pad(o.getHours())).replace(/mm/g, pad(o.getMinutes())).replace(/ss/g, pad(o.getSeconds())); } return fmtDate(o); }
    if (m === 'touniversaltime' || m === 'tolocaltime') return o;
  }
  if (typeof o === 'string') {
    switch (m) { case 'toupper': return o.toUpperCase(); case 'tolower': return o.toLowerCase(); case 'trim': return o.trim(); case 'startswith': return o.toLowerCase().startsWith(toStr(args[0]).toLowerCase()) && o.startsWith(toStr(args[0])) || o.startsWith(toStr(args[0])); case 'endswith': return o.endsWith(toStr(args[0])); case 'contains': return o.includes(toStr(args[0])); case 'replace': return o.split(toStr(args[0])).join(toStr(args[1])); case 'split': return o.split(toStr(args[0])); case 'substring': return args.length > 1 ? o.substr(Number(args[0]), Number(args[1])) : o.slice(Number(args[0])); case 'indexof': return o.indexOf(toStr(args[0])); case 'tostring': return o; case 'padright': return o.padEnd(Number(args[0])); case 'padleft': return o.padStart(Number(args[0])); }
  }
  if (Array.isArray(o)) { if (m === 'contains') return o.some(x => x === args[0] || toStr(x).toLowerCase() === toStr(args[0]).toLowerCase()); if (m === 'where' && args[0] && args[0].__sb) return o.filter(x => truthy(runSB(sc, args[0], x))); if (m === 'foreach' && args[0] && args[0].__sb) return o.map(x => runSB(sc, args[0], x)).flat(); if (m === 'count') return o.length; }
  if (isObj(o)) { if (o.__t === 'Hashtable' && m === 'containskey') return Object.keys(o).some(k => k.toLowerCase() === toStr(args[0]).toLowerCase()); if (o.__t === 'Hashtable' && m === 'add') { o[toStr(args[0])] = args[1]; return undefined; } if (m === 'tostring') return toStr(o); }
  if (typeof o === 'number' && m === 'tostring') return String(o);
  throw new PSError(`Method invocation failed because [${o == null ? 'null' : Array.isArray(o) ? 'System.Object[]' : o instanceof Date ? 'System.DateTime' : typeof o === 'string' ? 'System.String' : TYPE_FULL(o.__t)}] does not contain a method named '${e.name}'.`);
}
function runSB(sc, sb, item, extra) {
  const s2 = new Scope(sc.S, sb.sc || sc, Object.assign({ _: item }, extra || {}));
  const r = runStatements(s2, sb.b, true);
  return r.length === 0 ? null : r.length === 1 ? r[0] : r;
}
function runStatements(sc, list, collect) { const out = []; for (const st of list) { const r = runStatement(sc, st); if (r) out.push(...r); } return out; }
function runStatement(sc, st) {
  if (st.k === 'assign') {
    let val; const r = runPipe(sc, st.val); val = r.length === 0 ? null : r.length === 1 && !(st.val.els.length === 1 && st.val.els[0].k === 'expr' && st.val.els[0].e.k === 'arr') ? r[0] : r;
    if (st.op !== '=') { const old = ev(sc, st.target); if (st.op === '+=') val = Array.isArray(old) ? old.concat(Array.isArray(val) ? val : [val]) : typeof old === 'string' ? old + toStr(val) : old == null ? val : Number(old) + Number(val); else val = Number(old) - Number(val); }
    if (st.target.k === 'var') { if (/^(true|false|null)$/i.test(st.target.name)) throw new PSError(`Cannot overwrite variable ${st.target.name} because it is read-only or constant.`); sc.set(st.target.name, val); }
    else if (st.target.k === 'member') setProp(ev(sc, st.target.o), st.target.name, val);
    else if (st.target.k === 'index') { const o = ev(sc, st.target.o), i = ev(sc, st.target.idx); if (Array.isArray(o)) o[Number(i)] = val; else setProp(o, toStr(i), val); }
    return [];
  }
  if (st.k === 'foreach') { const coll = runPipe(sc, st.coll); const out = []; for (const it of coll) { sc.set(st.v, it); out.push(...runStatements(sc, st.body, true)); } return out; }
  if (st.k === 'if') { for (const [c, b] of st.branches) { const r = runPipe(sc, c); if (truthy(r.length === 1 ? r[0] : r)) return runStatements(sc, b, true); } return st.els ? runStatements(sc, st.els, true) : []; }
  return runPipe(sc, st);
}
const flat1 = v => v === undefined ? [] : Array.isArray(v) ? v : v === null ? [null] : [v];
function runPipe(sc, pipe) {
  let input = null;
  for (let i = 0; i < pipe.els.length; i++) {
    const el = pipe.els[i];
    if (el.k === 'expr') { const v = ev(sc, el.e); input = v === null ? [] : Array.isArray(v) ? v : [v]; if (v === null && pipe.els.length === 1) input = [null]; continue; }
    input = runCmd(sc, el, input, i === pipe.els.length - 1);
  }
  return (input || []).filter(x => x !== undefined && !(x === null && pipe.els.length > 1));
}

// ===================================================================== liaison des paramètres
function bindArgs(sc, node) {
  const named = {}, pos = [];
  for (const a of node.args) {
    if (a.k === 'param') named[a.n.toLowerCase()] = a.v === undefined ? { sw: true } : { v: evArg(sc, a.v) };
    else pos.push(evArg(sc, a.v));
  }
  // un paramètre nommé suivi d'un argument positionnel prend cet argument comme valeur (sauf commutateurs connus)
  const merged = {}; const order = node.args;
  let pi = 0; const out = { named: merged, pos: [] };
  for (let k = 0; k < order.length; k++) {
    const a = order[k];
    if (a.k === 'param') {
      const n = a.n.toLowerCase();
      if (a.v !== undefined) { merged[n] = evArg(sc, a.v); continue; }
      const nx = order[k + 1];
      if (nx && nx.k === 'arg' && !SWITCHES.has(n)) { merged[n] = evArg(sc, nx.v); k++; continue; }
      merged[n] = true; merged['__sw_' + n] = true;
    } else out.pos.push(evArg(sc, a.v));
    pi++;
  }
  return out;
}
const SWITCHES = new Set(['all', 'nowelcome', 'autosize', 'descending', 'unique', 'notypeinformation', 'force', 'usedevicecode', 'identity', 'passthru', 'wrap', 'expandproperty_', 'listavailable', 'full', 'detailed', 'examples', 'online', 'confirm', 'whatif', 'sum', 'average', 'maximum', 'minimum', 'noelement', 'asstring', 'compress', 'append', 'casesensitive', 'skipunavailable', 'eq', 'ne', 'like', 'match', 'gt', 'lt', 'ge', 'le', 'notlike', 'notmatch', 'contains', 'isassignabletorole_', 'raw', 'help']);
function evArg(sc, v) { if (v.k === 'lit') return v.v; return ev(sc, v); }
const pget = (b, ...names) => { for (const n of names) { const k = n.toLowerCase(); if (k in b.named) return b.named[k]; } return undefined; };

// ===================================================================== formatage
const VIEWS = {
  MicrosoftGraphUser: ['DisplayName', 'Id', 'Mail', 'UserPrincipalName'],
  MicrosoftGraphGroup: ['DisplayName', 'Id', 'MailNickname', 'Description', 'GroupTypes'],
  MicrosoftGraphDirectoryObject: ['Id', 'DeletedDateTime'],
  MicrosoftGraphConditionalAccessPolicy: ['Id', 'CreatedDateTime', 'DisplayName', 'ModifiedDateTime', 'State'],
  MicrosoftGraphNamedLocation: ['Id', 'CreatedDateTime', 'DisplayName', 'ModifiedDateTime'],
  MicrosoftGraphDirectoryRole: ['Id', 'DisplayName', 'Description', 'RoleTemplateId'],
  MicrosoftGraphUnifiedRoleAssignment: ['Id', 'DirectoryScopeId', 'PrincipalId', 'RoleDefinitionId'],
  MicrosoftGraphUnifiedRoleEligibilitySchedule: ['Id', 'DirectoryScopeId', 'MemberType', 'PrincipalId', 'RoleDefinitionId', 'Status'],
  MicrosoftGraphUnifiedRoleDefinition: ['DisplayName', 'Id', 'IsBuiltIn', 'IsEnabled'],
  MicrosoftGraphSignIn: ['Id', 'AppDisplayName', 'ConditionalAccessStatus', 'CreatedDateTime', 'UserPrincipalName'],
  MicrosoftGraphDirectoryAudit: ['Id', 'ActivityDateTime', 'ActivityDisplayName', 'Category', 'LoggedByService', 'Result'],
  MicrosoftGraphAuthenticationMethod: ['Id'],
  MicrosoftGraphTemporaryAccessPassAuthenticationMethod: ['Id', 'CreatedDateTime', 'IsUsable', 'IsUsableOnce', 'LifetimeInMinutes', 'StartDateTime', 'TemporaryAccessPass'],
  MicrosoftGraphUserRegistrationDetails: ['UserPrincipalName', 'IsAdmin', 'IsMfaCapable', 'IsMfaRegistered', 'MethodsRegistered'],
  MicrosoftGraphDevice: ['Id', 'DisplayName', 'OperatingSystem', 'TrustType', 'IsCompliant', 'AccountEnabled'],
  MicrosoftGraphDomain: ['Id', 'AuthenticationType', 'IsDefault', 'IsInitial', 'IsVerified'],
  MicrosoftGraphSubscribedSku: ['SkuId', 'SkuPartNumber', 'ConsumedUnits', 'PrepaidUnits'],
  MicrosoftGraphServicePrincipal: ['DisplayName', 'Id', 'AppId', 'SignInAudience', 'ServicePrincipalType'],
  MicrosoftGraphApplication: ['DisplayName', 'Id', 'AppId', 'SignInAudience'],
  MicrosoftGraphLicenseDetails: ['Id', 'SkuId', 'SkuPartNumber'],
  CommandInfo: ['CommandType', 'Name', 'Version', 'Source'],
  ModuleInfo: ['ModuleType', 'Version', 'PreRelease', 'Name', 'PSEdition', 'ExportedCommands'],
  GroupInfo: ['Count', 'Name', 'Group'],
  FileInfo: ['UnixMode', 'User', 'Group', 'LastWriteTime', 'Size', 'Name'],
  HistoryInfo: ['Id', 'Duration', 'CommandLine'],
};
const LISTVIEW = new Set(['AuthContext', 'MicrosoftGraphOrganization', 'MicrosoftGraphAuthenticationMethodsPolicy', 'MicrosoftGraphIdentitySecurityDefaultsEnforcementPolicy', 'MeasureInfo', 'MicrosoftGraphFido2AuthenticationMethodConfiguration', 'TimeSpan']);
const W = 104; // largeur utile du volet terminal (≈ 108 colonnes à 1280 px)
const cell = v => { if (v == null) return ''; if (Array.isArray(v)) return '{' + v.map(x => isObj(x) ? TYPE_FULL(x.__t) : toStr(x)).join(', ') + '}'; if (isObj(v)) return v.__t === 'PSCustomObject' ? toStr(v) : v.__t === 'Hashtable' ? '{' + Object.keys(v).join(', ') + '}' : TYPE_FULL(v.__t); return toStr(v); };
function fmtTable(objs, cols) {
  if (!objs.length) return '';
  const rows = objs.map(o => cols.map(c => cell(o == null ? null : getProp(o, c)).replace(/\n/g, ' ')));
  const nums = cols.map((c, i) => rows.every(r => r[i] === '' || /^-?\d+(\.\d+)?$/.test(r[i])) && rows.some(r => r[i] !== ''));
  let w = cols.map((c, i) => Math.max(c.length, ...rows.map(r => r[i].length)));
  // ajustement à la largeur de la console (comme PowerShell : on tronque avec …)
  const total = () => w.reduce((a, b) => a + b, 0) + w.length - 1;
  // PowerShell tronque d'abord la dernière colonne, puis seulement les autres
  if (total() > W) { const n = w.length - 1, lo = Math.max(cols[n].length, 10); if (w[n] - (total() - W) >= lo) w[n] -= total() - W; }
  while (total() > W) { const mx = Math.max(...w.slice(0, -1).concat([0])); const j = w.lastIndexOf(mx, w.length - 2 >= 0 ? w.length - 2 : 0); if (mx <= 8 || j < 0) { w[w.length - 1] = Math.max(8, W - (total() - w[w.length - 1])); break; } w[j] = Math.max(8, w[j] - Math.ceil((total() - W) / 2)); }
  const fit = (s, n, i) => s.length > n ? s.slice(0, Math.max(1, n - 1)) + '…' : (nums[i] ? s.padStart(n) : s.padEnd(n));
  const lines = ['', cols.map((c, i) => fit(c, w[i], i)).join(' ').trimEnd(), cols.map((c, i) => fit('-'.repeat(c.length), w[i], i)).join(' ').trimEnd()];
  for (const r of rows) lines.push(r.map((x, i) => fit(x, w[i], i)).join(' ').trimEnd());
  lines.push('');
  return lines.join('\n');
}
function fmtList(objs, cols) {
  const out = [''];
  for (const o of objs) {
    const keys = cols || (o.__t && VIEWS_LIST[o.__t]) || Object.keys(o);
    const w = Math.max(...keys.map(k => k.length));
    for (const k of keys) out.push(k.padEnd(w) + ' : ' + cell(getProp(o, k)).replace(/\n/g, '\n' + ' '.repeat(w + 3)));
    out.push('');
  }
  return out.join('\n');
}
const VIEWS_LIST = {};
function render(values) {
  const vals = values.filter(v => v !== undefined && v !== null);
  if (!vals.length) return '';
  const out = []; let i = 0;
  while (i < vals.length) {
    const v = vals[i];
    if (isObj(v) && v.__fmt) { out.push(v.text); i++; continue; }
    if (!isObj(v)) { out.push(Array.isArray(v) ? v.map(toStr).join('\n') : toStr(v)); i++; continue; }
    // regroupe les objets consécutifs du même type
    let j = i; while (j < vals.length && isObj(vals[j]) && !vals[j].__fmt && vals[j].__t === v.__t && (v.__t !== 'PSCustomObject' || Object.keys(vals[j]).join() === Object.keys(v).join())) j++;
    const grp = vals.slice(i, j); i = j;
    if (v.__t === 'Hashtable') { for (const h of grp) out.push(fmtTable(Object.keys(h).map(k => T('Row', { Name: k, Value: h[k] })), ['Name', 'Value'])); continue; }
    if (LISTVIEW.has(v.__t)) { out.push(fmtList(grp)); continue; }
    const cols = VIEWS[v.__t] || Object.keys(v);
    if (!VIEWS[v.__t] && cols.length > 4) out.push(fmtList(grp, cols)); else out.push(fmtTable(grp, cols));
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '\n').replace(/\n+$/, '\n');
}
const fmtObj = text => T('Fmt', { __fmt: true, text });

// ===================================================================== modèles Graph
const DEFAULT_USER = ['Id', 'DisplayName', 'UserPrincipalName', 'Mail', 'GivenName', 'Surname', 'JobTitle', 'OfficeLocation', 'MobilePhone', 'BusinessPhones', 'PreferredLanguage'];
const USER_ALL = ['Id', 'DisplayName', 'UserPrincipalName', 'Mail', 'GivenName', 'Surname', 'JobTitle', 'OfficeLocation', 'MobilePhone', 'BusinessPhones', 'PreferredLanguage', 'AccountEnabled', 'Department', 'City', 'Country', 'CompanyName', 'EmployeeId', 'UsageLocation', 'UserType', 'OnPremisesSyncEnabled', 'CreatedDateTime', 'MailNickname', 'SignInActivity', 'AssignedLicenses', 'Manager', 'OnPremisesDistinguishedName', 'LastPasswordChangeDateTime', 'Identities', 'ProxyAddresses'];
function gUser(L, u, props) {
  const want = props ? props.map(p => p.toLowerCase()) : null;
  const full = {
    Id: u.id, DisplayName: u.displayName, UserPrincipalName: u.upn, Mail: u.userType === 'Guest' ? u.mail : (u.licenses.length || u.mail ? u.mail : null), GivenName: u.givenName || null, Surname: u.surname || null,
    JobTitle: u.jobTitle || null, OfficeLocation: u.office || null, MobilePhone: null, BusinessPhones: [], PreferredLanguage: 'fr-FR',
    AccountEnabled: u.enabled, Department: u.department || null, City: u.city || null, Country: u.country || null, CompanyName: u.companyName || null, EmployeeId: u.employeeId || null,
    UsageLocation: u.usageLocation || null, UserType: u.userType, OnPremisesSyncEnabled: u.source === 'ad' ? true : null, CreatedDateTime: new Date(u.created), MailNickname: u.mailNickname,
    SignInActivity: T('MicrosoftGraphSignInActivity', { LastSignInDateTime: u.lastSignIn ? new Date(u.lastSignIn) : null, LastNonInteractiveSignInDateTime: u.lastSignIn ? new Date(u.lastSignIn + 20 * MIN) : null, LastSuccessfulSignInDateTime: u.lastSignIn ? new Date(u.lastSignIn) : null }),
    AssignedLicenses: u.licenses.map(l => T('MicrosoftGraphAssignedLicense', { SkuId: l === 'M365_E3' ? '05e9a617-0261-4cee-bb44-138d3ef5d965' : l, DisabledPlans: [] })),
    Manager: null, OnPremisesDistinguishedName: u.source === 'ad' ? (u.onPremDn || `CN=${u.displayName},OU=${u.city || 'Paris'},OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local`) : null,
    LastPasswordChangeDateTime: new Date(u.pwdChanged || u.created), Identities: [T('MicrosoftGraphObjectIdentity', { SignInType: 'userPrincipalName', Issuer: X.INITIAL, IssuerAssignedId: u.upn })], ProxyAddresses: u.licenses.length ? ['SMTP:' + u.mail] : [],
  };
  const o = T('MicrosoftGraphUser', {});
  for (const k of USER_ALL) o[k] = (DEFAULT_USER.includes(k) && !want) || (want && want.includes(k.toLowerCase())) ? full[k] : null;
  if (want) for (const k of DEFAULT_USER) if (!want.includes(k.toLowerCase()) && k !== 'Id') o[k] = null;
  o.AdditionalProperties = T('Hashtable', {});
  return o;
}
function gGroup(L, g) {
  return T('MicrosoftGraphGroup', { DisplayName: g.name, Id: g.id, MailNickname: g.mail ? g.mail.split('@')[0] : X.util.slug(g.name).replace(/\./g, '-'), Description: g.desc || null, GroupTypes: [].concat(g.type === 'm365' ? ['Unified'] : [], g.membership === 'dynamic' ? ['DynamicMembership'] : []), SecurityEnabled: g.type === 'security', MailEnabled: g.type === 'm365', Mail: g.mail || null, MembershipRule: g.rule || null, MembershipRuleProcessingState: g.membership === 'dynamic' ? 'On' : null, IsAssignableToRole: g.roleAssignable || null, OnPremisesSyncEnabled: g.source === 'ad' ? true : null, CreatedDateTime: new Date(g.created), AdditionalProperties: T('Hashtable', {}) });
}
function gDirObj(L, id) {
  const o = Q.obj(L, id); const ap = T('Hashtable', {});
  if (o && o.upn) Object.assign(ap, { '@odata.type': '#microsoft.graph.user', displayName: o.displayName, userPrincipalName: o.upn, mail: o.mail, accountEnabled: o.enabled });
  else if (o && o.members) Object.assign(ap, { '@odata.type': '#microsoft.graph.group', displayName: o.name });
  else if (o && o.os) Object.assign(ap, { '@odata.type': '#microsoft.graph.device', displayName: o.name });
  return T('MicrosoftGraphDirectoryObject', { Id: id, DeletedDateTime: null, AdditionalProperties: ap });
}
const CA_STATE = { enabled: 'enabled', disabled: 'disabled', reportOnly: 'enabledForReportingButNotEnforced' };
function gCA(L, p) {
  const users = T('MicrosoftGraphConditionalAccessUsers', { IncludeUsers: p.users.inc.mode === 'all' ? ['All'] : p.users.inc.users, ExcludeUsers: p.users.exc.users, IncludeGroups: p.users.inc.groups, ExcludeGroups: p.users.exc.groups, IncludeRoles: p.users.inc.roles, ExcludeRoles: p.users.exc.roles, IncludeGuestsOrExternalUsers: p.users.inc.guests ? T('MicrosoftGraphConditionalAccessGuestsOrExternalUsers', { GuestOrExternalUserTypes: 'internalGuest,b2bCollaborationGuest,b2bCollaborationMember,b2bDirectConnectUser,otherExternalUser,serviceProvider' }) : null });
  const apps = T('MicrosoftGraphConditionalAccessApplications', { IncludeApplications: p.apps.mode === 'all' ? ['All'] : p.apps.inc.map(k => (X.APPS.find(a => a.key === k) || Q.app(L, k) || { appId: k }).appId), ExcludeApplications: p.apps.exc.map(k => (X.APPS.find(a => a.key === k) || Q.app(L, k) || { appId: k }).appId), IncludeUserActions: p.apps.mode === 'userAction' ? ['urn:user:registersecurityinfo'] : [] });
  const builtIn = p.grant.mode === 'block' ? ['block'] : [].concat(p.grant.mfa ? ['mfa'] : [], p.grant.compliant ? ['compliantDevice'] : [], p.grant.hybrid ? ['domainJoinedDevice'] : [], p.grant.approvedApp ? ['approvedApplication'] : [], p.grant.appProtection ? ['compliantApplication'] : [], p.grant.pwdChange ? ['passwordChange'] : []);
  const st = p.grant.strength ? X.strengthOf(L, p.grant.strength) : null;
  return T('MicrosoftGraphConditionalAccessPolicy', {
    Id: p.id, CreatedDateTime: p.created ? new Date(p.created) : null, Description: null, DisplayName: p.name, ModifiedDateTime: p.modified ? new Date(p.modified) : null, State: CA_STATE[p.state], TemplateId: p.template,
    Conditions: T('MicrosoftGraphConditionalAccessConditionSet', { Users: users, Applications: apps, ClientAppTypes: p.cond.client.configured ? p.cond.client.list.map(c => ({ browser: 'browser', mobileDesktop: 'mobileAppsAndDesktopClients', eas: 'exchangeActiveSync', other: 'other' })[c]) : ['all'], Locations: p.net.configured ? T('MicrosoftGraphConditionalAccessLocations', { IncludeLocations: p.net.inc === 'any' ? ['All'] : p.net.inc === 'trusted' ? ['AllTrusted'] : p.net.incSel, ExcludeLocations: p.net.exc === 'trusted' ? ['AllTrusted'] : p.net.excSel }) : null, Platforms: p.cond.platforms.configured ? T('MicrosoftGraphConditionalAccessPlatforms', { IncludePlatforms: p.cond.platforms.inc === 'any' ? ['all'] : p.cond.platforms.incSel, ExcludePlatforms: p.cond.platforms.exc }) : null, SignInRiskLevels: p.cond.signInRisk.levels, UserRiskLevels: p.cond.userRisk.levels }),
    GrantControls: p.grant.mode === 'none' ? null : T('MicrosoftGraphConditionalAccessGrantControls', { BuiltInControls: builtIn, Operator: p.grant.op, AuthenticationStrength: st ? T('MicrosoftGraphAuthenticationStrengthPolicy', { Id: st.id, DisplayName: st.name, AllowedCombinations: st.ok }) : null }),
    SessionControls: null,
  });
}
function gSignIn(L, s) {
  return T('MicrosoftGraphSignIn', {
    Id: s.id, CreatedDateTime: new Date(s.time), UserDisplayName: s.user, UserPrincipalName: s.upn, UserId: s.userId, AppDisplayName: s.app, AppId: (X.APPS.find(a => a.key === ((X.CLIENT_APPS[s.appKey] || {}).res || [])[0]) || {}).appId || null,
    IPAddress: s.ip, ClientAppUsed: { browser: 'Browser', mobileDesktop: 'Mobile Apps and Desktop clients', eas: 'Exchange ActiveSync', other: 'Other clients' }[s.client], ConditionalAccessStatus: s.caStatus, IsInteractive: true, CorrelationId: s.corr,
    Status: T('MicrosoftGraphSignInStatus', { ErrorCode: s.code, FailureReason: s.code ? s.reason : 'Other.', AdditionalDetails: s.status === 'success' && s.authReq === 'multiFactor' ? 'MFA requirement satisfied by claim in the token' : null }),
    Location: T('MicrosoftGraphSignInLocation', { City: s.city, CountryOrRegion: s.country, State: null }),
    DeviceDetail: T('MicrosoftGraphDeviceDetail', { DeviceId: s.device ? s.device.id : '', DisplayName: s.device ? s.device.name : '', OperatingSystem: { windows: 'Windows10', iOS: 'Ios', android: 'Android', macOS: 'MacOs', linux: 'Linux' }[s.platform] || s.platform, Browser: s.browser, IsCompliant: s.device ? !!s.device.compliant : false, IsManaged: !!s.device, TrustType: s.device ? { AzureAD: 'Azure AD joined', ServerAD: 'Hybrid Azure AD joined', Workplace: 'Azure AD registered' }[s.device.join] : '' }),
    AppliedConditionalAccessPolicies: (s.ca || []).map(c => T('MicrosoftGraphAppliedConditionalAccessPolicy', { Id: c.id, DisplayName: c.name, Result: c.result, EnforcedGrantControls: c.result === 'notApplied' || c.result === 'notEnabled' ? [] : c.grant, EnforcedSessionControls: [] })),
    RiskLevelDuringSignIn: L.tenant.p2 ? s.risk : 'hidden', RiskState: 'none',
  });
}
const odType = { password: 'passwordAuthenticationMethod', authenticator: 'microsoftAuthenticatorAuthenticationMethod', sms: 'phoneAuthenticationMethod', voice: 'phoneAuthenticationMethod', fido2: 'fido2AuthenticationMethod', whfb: 'windowsHelloForBusinessAuthenticationMethod', tap: 'temporaryAccessPassAuthenticationMethod', email: 'emailAuthenticationMethod', swoath: 'softwareOathAuthenticationMethod', hwoath: 'hardwareOathAuthenticationMethod', cba: 'x509CertificateAuthenticationMethod' };
function gMethod(L, u, m) {
  const ap = T('Hashtable', { '@odata.type': '#microsoft.graph.' + odType[m.type] });
  if (m.type === 'authenticator') Object.assign(ap, { displayName: m.device, deviceTag: 'SoftwareTokenActivated', phoneAppVersion: '6.2511.7781', createdDateTime: isoDate(new Date(m.created)) });
  if (m.type === 'sms') Object.assign(ap, { phoneNumber: m.phone, phoneType: 'mobile', smsSignInState: 'notAllowedByPolicy' });
  if (m.type === 'fido2') Object.assign(ap, { displayName: m.model, model: m.model, aaGuid: m.aaguid, attestationLevel: 'attested', passkeyType: m.kind === 'synced' ? 'synced' : 'deviceBound', createdDateTime: isoDate(new Date(m.created)) });
  if (m.type === 'whfb') Object.assign(ap, { displayName: m.device, keyStrength: 'normal', createdDateTime: isoDate(new Date(m.created)) });
  if (m.type === 'tap') Object.assign(ap, { isUsableOnce: m.oneTime, lifetimeInMinutes: m.life, startDateTime: isoDate(new Date(m.start)), isUsable: m.start + m.life * MIN > X.now(L) && !m.used, methodUsabilityReason: 'EnabledByPolicy' });
  if (m.type === 'password') Object.assign(ap, { password: null, createdDateTime: isoDate(new Date(u.pwdChanged || u.created)) });
  return T('MicrosoftGraphAuthenticationMethod', { Id: m.type === 'password' ? '28c10230-6103-485e-b985-444c60001490' : m.id, AdditionalProperties: ap });
}
function gRegDetail(L, u) {
  const types = u.methods.map(m => m.type);
  const names = { authenticator: 'microsoftAuthenticatorPush', sms: 'mobilePhone', voice: 'mobilePhone', fido2: 'passKeyDeviceBound', whfb: 'windowsHelloForBusiness', tap: 'temporaryAccessPass', email: 'email', swoath: 'softwareOneTimePasscode', hwoath: 'hardwareOneTimePasscode' };
  const mreg = types.filter(t => t !== 'password').map(t => names[t]).filter(Boolean);
  const isAdmin = Q.rolesOf(L, u.id, 'any').length > 0;
  const mfa = types.some(t => ['authenticator', 'sms', 'voice', 'fido2', 'whfb', 'swoath', 'hwoath'].includes(t));
  return T('MicrosoftGraphUserRegistrationDetails', { Id: u.id, UserPrincipalName: u.upn, UserDisplayName: u.displayName, UserType: u.userType === 'Guest' ? 'guest' : 'member', IsAdmin: isAdmin, IsMfaCapable: mfa, IsMfaRegistered: mfa, IsPasswordlessCapable: types.some(t => ['fido2', 'whfb'].includes(t)), IsSsprCapable: mfa, IsSsprRegistered: mfa, IsSsprEnabled: true, IsSystemPreferredAuthenticationMethodEnabled: true, MethodsRegistered: Array.from(new Set(mreg)), DefaultMfaMethod: types.includes('authenticator') ? 'microsoftAuthenticatorPush' : types.includes('sms') ? 'mobilePhone' : 'none', LastUpdatedDateTime: new Date(X.now(L) - 3 * H) });
}
function gAssign(L, a) { return T('MicrosoftGraphUnifiedRoleAssignment', { Id: a.id.replace(/-/g, '').slice(0, 22) + '-1', DirectoryScopeId: a.scope, PrincipalId: a.principalId, RoleDefinitionId: a.roleId, AppScopeId: null, Condition: null, Principal: (() => { const o = Q.obj(L, a.principalId); return T('MicrosoftGraphDirectoryObject', { Id: a.principalId, DeletedDateTime: null, AdditionalProperties: T('Hashtable', o ? { '@odata.type': o.upn ? '#microsoft.graph.user' : '#microsoft.graph.group', displayName: o.displayName || o.name, userPrincipalName: o.upn || null } : {}) }); })(), _ref: a.id }); }
function gDevice(L, d) { return T('MicrosoftGraphDevice', { Id: gid('devobj' + d.id), DeviceId: d.id, DisplayName: d.name, OperatingSystem: d.os, OperatingSystemVersion: d.osVer, TrustType: d.join, IsCompliant: d.compliant, IsManaged: !!d.mdm, AccountEnabled: d.enabled, ApproximateLastSignInDateTime: new Date(d.last), RegistrationDateTime: new Date(d.registered || d.last - 90 * D) }); }
function gAudit(L, a) { return T('MicrosoftGraphDirectoryAudit', { Id: a.id, ActivityDateTime: new Date(a.time), ActivityDisplayName: a.activity, Category: a.cat, LoggedByService: a.service, Result: a.status, ResultReason: '', OperationType: /^Add|registered/.test(a.activity) ? 'Add' : /^Delete|Remove/.test(a.activity) ? 'Delete' : 'Update', InitiatedBy: T('MicrosoftGraphAuditActivityInitiator', { User: T('MicrosoftGraphUserIdentity', { UserPrincipalName: a.by }) }), TargetResources: a.targets.map(t => T('MicrosoftGraphTargetResource', { DisplayName: t })) }); }

// ===================================================================== OData $filter (simplifié mais strict)
function odata(src, cmd) {
  const s = src; let i = 0;
  const err = () => graphErr(cmd, `Invalid filter clause: Syntax error at position ${i} in '${src}'.`, '400 (BadRequest)', 'BadRequest');
  const ws = () => { while (s[i] === ' ') i++; };
  const tok = () => { ws(); const m = /^([A-Za-z_][\w/]*(?:\([^)]*\))?|'(?:[^']|'')*'|\d{4}-\d\d-\d\dT[\d:.]+Z?|-?\d+(\.\d+)?|\(|\))/.exec(s.slice(i)); if (!m) throw err(); i += m[0].length; return m[0]; };
  const value = t => { if (/^'/.test(t)) return t.slice(1, -1).replace(/''/g, "'"); if (/^(true|false)$/i.test(t)) return /^true$/i.test(t); if (/^null$/i.test(t)) return null; if (/^\d{4}-/.test(t)) return new Date(t); if (/^-?\d/.test(t)) return +t; throw err(); };
  const term = () => {
    ws(); if (s[i] === '(') { i++; const e = or(); ws(); if (s[i] !== ')') throw err(); i++; return e; }
    if (/^not\s/i.test(s.slice(i))) { i += 3; return { k: 'not', a: term(), adv: true }; }
    const fm = /^(startswith|endswith|contains)\(\s*([\w/]+)\s*,\s*'((?:[^']|'')*)'\s*\)/i.exec(s.slice(i));
    if (fm) { i += fm[0].length; return { k: 'fn', f: fm[1].toLowerCase(), p: fm[2], v: fm[3].replace(/''/g, "'"), adv: /endswith|contains/i.test(fm[1]) }; }
    const am = /^([\w]+)\/any\(\s*(\w+)\s*:\s*\2\s+eq\s+'([^']*)'\s*\)/i.exec(s.slice(i));
    if (am) { i += am[0].length; return { k: 'any', p: am[1], v: am[3] }; }
    const p = tok(); ws(); const op = /^(eq|ne|gt|ge|lt|le|in)\b/i.exec(s.slice(i)); if (!op) throw err(); i += op[0].length;
    if (op[1].toLowerCase() === 'in') { ws(); if (s[i] !== '(') throw err(); i++; const vals = []; for (;;) { const t = tok(); if (t === ')') break; if (t !== ',') vals.push(value(t)); ws(); if (s[i] === ',') i++; } return { k: 'in', p, vals }; }
    const v = value(tok()); return { k: 'cmp', p, op: op[1].toLowerCase(), v, adv: op[1].toLowerCase() === 'ne' || (v === null) };
  };
  const and = () => { let a = term(); for (;;) { ws(); if (/^and\b/i.test(s.slice(i))) { i += 3; a = { k: 'and', a, b: term() }; } else return a; } };
  const or = () => { let a = and(); for (;;) { ws(); if (/^or\b/i.test(s.slice(i))) { i += 2; a = { k: 'or', a, b: and() }; } else return a; } };
  const ast = or(); ws(); if (i < s.length) throw err();
  return ast;
}
function odataAdv(ast) { if (!ast) return false; if (ast.adv) return true; return odataAdv(ast.a) || odataAdv(ast.b); }
function odataEval(ast, get) {
  const lc = v => typeof v === 'string' ? v.toLowerCase() : v;
  switch (ast.k) {
    case 'and': return odataEval(ast.a, get) && odataEval(ast.b, get);
    case 'or': return odataEval(ast.a, get) || odataEval(ast.b, get);
    case 'not': return !odataEval(ast.a, get);
    case 'fn': { const v = String(get(ast.p) ?? '').toLowerCase(), x = ast.v.toLowerCase(); return ast.f === 'startswith' ? v.startsWith(x) : ast.f === 'endswith' ? v.endsWith(x) : v.includes(x); }
    case 'any': { const v = get(ast.p) || []; return v.some(x => lc(x) === lc(ast.v)); }
    case 'in': { const v = get(ast.p); return ast.vals.some(x => lc(x) === lc(v)); }
    case 'cmp': { let a = get(ast.p), b = ast.v; if (a instanceof Date || b instanceof Date) { a = a ? new Date(a).getTime() : null; b = b ? new Date(b).getTime() : null; } a = lc(a); b = lc(b); switch (ast.op) { case 'eq': return a === b || (a == null && b == null); case 'ne': return a !== b; case 'gt': return a > b; case 'ge': return a >= b; case 'lt': return a < b; case 'le': return a <= b; } }
  }
  return false;
}
const userField = (u, p) => { const k = p.toLowerCase(); const m = { displayname: u.displayName, userprincipalname: u.upn, mail: u.mail, department: u.department, jobtitle: u.jobTitle, accountenabled: u.enabled, usertype: u.userType, city: u.city, country: u.country, companyname: u.companyName, givenname: u.givenName, surname: u.surname, employeeid: u.employeeId, usagelocation: u.usageLocation, onpremisessyncenabled: u.source === 'ad' ? true : null, createddatetime: new Date(u.created), 'signinactivity/lastsignindatetime': u.lastSignIn ? new Date(u.lastSignIn) : null, mailnickname: u.mailNickname }; if (!(k in m)) throw new PSError(`Property '${p}' does not exist as a declared property or extension property.`, { graph: true, status: '400 (BadRequest)', code: 'Request_UnsupportedQuery' }); return m[k]; };

// ===================================================================== permissions
const SC = {
  userR: ['User.Read.All', 'User.ReadWrite.All', 'Directory.Read.All', 'Directory.ReadWrite.All'],
  userW: ['User.ReadWrite.All', 'Directory.ReadWrite.All'],
  groupR: ['Group.Read.All', 'Group.ReadWrite.All', 'GroupMember.Read.All', 'GroupMember.ReadWrite.All', 'Directory.Read.All', 'Directory.ReadWrite.All'],
  groupW: ['Group.ReadWrite.All', 'Directory.ReadWrite.All'],
  memberW: ['GroupMember.ReadWrite.All', 'Group.ReadWrite.All', 'Directory.ReadWrite.All'],
  caR: ['Policy.Read.All', 'Policy.ReadWrite.ConditionalAccess', 'Policy.Read.ConditionalAccess'],
  caW: ['Policy.ReadWrite.ConditionalAccess'],
  audit: ['AuditLog.Read.All'],
  roleR: ['RoleManagement.Read.Directory', 'RoleManagement.ReadWrite.Directory', 'Directory.Read.All', 'Directory.ReadWrite.All'],
  roleW: ['RoleManagement.ReadWrite.Directory'],
  methR: ['UserAuthenticationMethod.Read.All', 'UserAuthenticationMethod.ReadWrite.All'],
  methW: ['UserAuthenticationMethod.ReadWrite.All'],
  report: ['AuditLog.Read.All', 'UserAuthenticationMethod.Read.All', 'UserAuthenticationMethod.ReadWrite.All'],
  polR: ['Policy.Read.All', 'Policy.ReadWrite.AuthenticationMethod'],
  orgR: ['Organization.Read.All', 'Directory.Read.All', 'User.Read'],
  devR: ['Device.Read.All', 'Directory.Read.All', 'Directory.ReadWrite.All'],
  devW: ['Device.ReadWrite.All', 'Directory.ReadWrite.All'],
  appR: ['Application.Read.All', 'Application.ReadWrite.All', 'Directory.Read.All'],
  sessW: ['User.RevokeSessions.All', 'User.ReadWrite.All', 'Directory.ReadWrite.All'],
};
const now = S => new Date(X.now(S.L));
function need(S, cmd, scopes) {
  if (!S.L.ps.connected) throw graphErr(cmd, 'Authentication needed. Please call Connect-MgGraph.', null, null);
  if (!scopes.some(s => S.L.ps.scopes.some(x => x.toLowerCase() === s.toLowerCase()))) throw graphErr(cmd, 'Insufficient privileges to complete the operation.', '403 (Forbidden)', 'Authorization_RequestDenied');
}
const notFound = (cmd, id) => graphErr(cmd, `Resource '${id}' does not exist or one of its queried reference-property objects are not present.`, '404 (NotFound)', 'Request_ResourceNotFound');
function act(S, op, a, cmd) { try { S.L.viaPS = true; S.L.actor = S.L.users.find(u => u.id === S.L.me); return X.act(S.L, op, a); } catch (e) { if (e instanceof PSError) throw e; throw graphErr(cmd, e.message, '400 (BadRequest)', 'Request_BadRequest'); } finally { S.L.viaPS = false; S.L.actor = null; } }
const findUser = (S, k, cmd) => { const u = Q.user(S.L, String(k)); if (!u || !(u.id === k || u.upn.toLowerCase() === String(k).toLowerCase())) throw notFound(cmd, k); return u; };
const findGroup = (S, k, cmd) => { const g = S.L.groups.find(x => !x.deleted && x.id === k); if (!g) throw notFound(cmd, k); return g; };
const hashGet = (h, ...ks) => { if (!h || !isObj(h)) return undefined; for (const k of ks) { const kk = Object.keys(h).find(x => x.toLowerCase() === k.toLowerCase()); if (kk !== undefined) return h[kk]; } return undefined; };
const idOf = v => isObj(v) ? (getProp(v, 'Id') || v) : v;

// ===================================================================== cmdlets
const C = {}; const HELP = {};
const def = (name, help, f) => { C[name.toLowerCase()] = { name, f, help }; HELP[name.toLowerCase()] = help; };
const listOut = (b, arr, cmd, defaultTop = 100) => {
  const top = pget(b, 'Top'); const all = pget(b, 'All');
  if (top != null) return arr.slice(0, Number(top));
  if (all) return arr;
  return arr.slice(0, defaultTop);
};
const ID_ARG = (b, ...names) => { const v = pget(b, ...names); return v !== undefined ? idOf(v) : (b.pos.length ? idOf(b.pos[0]) : undefined); };

// --- authentification
def('Connect-MgGraph', { syn: 'Connect-MgGraph [-Scopes <String[]>] [-TenantId <String>] [-NoWelcome] [-UseDeviceCode]', d: 'Ouvre une session Microsoft Graph (connexion déléguée). -Scopes demande les autorisations nécessaires ; un consentement est demandé la première fois.', ex: ['Connect-MgGraph -Scopes "User.Read.All","Group.ReadWrite.All"'] }, (S, b) => {
  let scopes = pget(b, 'Scopes'); scopes = scopes == null ? [] : (Array.isArray(scopes) ? scopes : String(scopes).split(',')).map(x => String(x).trim()).filter(Boolean);
  const bad = scopes.find(x => !/^[A-Za-z]+(\.[A-Za-z]+)+$|^(openid|profile|email|offline_access)$/.test(x));
  if (bad) throw new PSError(`AADSTS70011: The provided request must include a 'scope' input parameter. The provided value for the input parameter 'scope' is not valid. The scope ${bad} is not valid.`, { cmd: 'Connect-MgGraph' });
  if (pget(b, 'Identity')) throw new PSError('ManagedIdentityCredential authentication unavailable. No Managed Identity endpoint found.', { cmd: 'Connect-MgGraph' });
  const out = [];
  if (pget(b, 'UseDeviceCode')) out.push('To sign in, use a web browser to open the page https://microsoft.com/devicelogin and enter the code SIMU-LAB0 to authenticate.', '[Simulation] Code saisi automatiquement : aucune page de connexion dans ce labo.');
  else out.push('[Simulation] Connexion interactive ignorée : session ouverte pour ' + S.L.users.find(u => u.id === S.L.me).upn + '.');
  const fresh = scopes.filter(s => !S.L.ps.scopes.some(x => x.toLowerCase() === s.toLowerCase()));
  try { act(S, 'ps.connect', { scopes }, 'Connect-MgGraph'); }
  catch (e) { throw new PSError((e.message || '').replace(/^Connect-MgGraph: /, '') + '\nLa connexion a été refusée : consulte les journaux de connexion (application « Microsoft Graph Command Line Tools »).', { cmd: 'Connect-MgGraph' }); }
  if (fresh.length) out.push(`[Simulation] Consentement accordé au nom de l'organisation pour : ${fresh.join(', ')}`);
  if (!pget(b, 'NoWelcome')) out.push('Welcome to Microsoft Graph!', '', 'Connected via delegated access using 14d82eec-204b-4c2f-b7e8-296a70dab67e', 'Readme: https://aka.ms/graph/sdk/powershell', 'SDK Docs: https://aka.ms/graph/sdk/powershell/docs', 'API Docs: https://aka.ms/graph/docs', '', 'NOTE: You can use the -NoWelcome parameter to suppress this message.', '');
  return [fmtObj(out.join('\n'))];
});
def('Disconnect-MgGraph', { syn: 'Disconnect-MgGraph', d: 'Ferme la session Microsoft Graph.' }, (S) => { if (!S.L.ps.connected) throw new PSError('No application to sign out from.', { cmd: 'Disconnect-MgGraph' }); X.act(S.L, 'ps.disconnect', {}); const me = S.L.users.find(u => u.id === S.L.me); return [T('AuthContext', { ClientId: '14d82eec-204b-4c2f-b7e8-296a70dab67e', TenantId: S.L.tenant.id, Scopes: S.L.ps.scopes, AuthType: 'Delegated', Account: me.upn })]; });
def('Get-MgContext', { syn: 'Get-MgContext', d: 'Affiche la session Graph en cours : compte, tenant et autorisations (Scopes) accordées.' }, (S) => {
  if (!S.L.ps.connected) return [];
  const me = S.L.users.find(u => u.id === S.L.me);
  return [T('AuthContext', { ClientId: '14d82eec-204b-4c2f-b7e8-296a70dab67e', TenantId: S.L.tenant.id, Scopes: S.L.ps.scopes.slice(), AuthType: 'Delegated', TokenCredentialType: 'InteractiveBrowser', CertificateThumbprint: null, CertificateSubjectName: null, SendCertificateChain: false, Account: me.upn, AppName: 'Microsoft Graph Command Line Tools', ContextScope: 'CurrentUser', Certificate: null, PSHostVersion: '7.5.4', ManagedIdentityId: null, ClientSecret: null, Environment: 'Global' })];
});
// --- utilisateurs
def('Get-MgUser', { syn: 'Get-MgUser [-UserId <String>] [-Filter <String>] [-Search <String>] [-All] [-Top <Int32>] [-Property <String[]>] [-ConsistencyLevel <String>] [-CountVariable <String>]', d: 'Récupère un utilisateur (-UserId : Id ou UPN) ou une liste. Sans -All, Graph renvoie une seule page (100 objets). Seules quelques propriétés sont renvoyées par défaut : demande les autres avec -Property.', ex: ['Get-MgUser -UserId sarah.lambert@aurora-sport.fr', 'Get-MgUser -Filter "department eq \'Ventes\'" -All', 'Get-MgUser -All -Property DisplayName,Department,AccountEnabled | Select-Object DisplayName,Department'] }, (S, b) => {
  const cmd = pget(b, 'UserId') || b.pos.length ? 'Get-MgUser_Get' : 'Get-MgUser_List';
  need(S, cmd, SC.userR);
  let props = pget(b, 'Property'); if (props != null) { props = (Array.isArray(props) ? props : String(props).split(',')).map(p => String(p).trim()); if (props.includes('*')) throw graphErr(cmd, "Invalid $select properties.", '400 (BadRequest)', 'Request_BadRequest'); if (props.some(p => /^signinactivity$/i.test(p))) need(S, cmd, SC.audit); }
  const id = ID_ARG(b, 'UserId');
  if (id !== undefined) { const u = findUser(S, id, cmd); return [gUser(S.L, u, props)]; }
  let list = S.L.users.filter(u => !u.deleted);
  const f = pget(b, 'Filter');
  if (f) { const ast = odata(String(f), cmd); if (odataAdv(ast) && !/eventual/i.test(pget(b, 'ConsistencyLevel') || '')) throw graphErr(cmd, 'Unsupported Query.', '400 (BadRequest)', 'Request_UnsupportedQuery'); if (/signinactivity/i.test(f)) need(S, cmd, SC.audit); list = list.filter(u => odataEval(ast, p => userField(u, p))); }
  const se = pget(b, 'Search'); if (se) { if (!/eventual/i.test(pget(b, 'ConsistencyLevel') || '')) throw graphErr(cmd, "Request with $search query parameter only works through MSGraph with a special request header: 'ConsistencyLevel: eventual'", '400 (BadRequest)', 'Request_BadRequest'); const m = /"?(\w+):([^"]+)"?/.exec(String(se)); if (m) list = list.filter(u => String(userField(u, m[1]) || '').toLowerCase().includes(m[2].toLowerCase())); }
  const cv = pget(b, 'CountVariable'); if (cv) S.scope.set(String(cv).replace(/^\$/, ''), list.length);
  return listOut(b, list, cmd).map(u => gUser(S.L, u, props));
});
def('New-MgUser', { syn: 'New-MgUser -DisplayName <String> -UserPrincipalName <String> -MailNickname <String> -AccountEnabled -PasswordProfile <Hashtable> [-Department <String>] [-JobTitle <String>] [-UsageLocation <String>] [-BodyParameter <Hashtable>]', d: 'Crée un utilisateur cloud. Obligatoires : DisplayName, UserPrincipalName, MailNickname, AccountEnabled, PasswordProfile (@{ Password = "…"; ForceChangePasswordNextSignIn = $true }).', ex: ['$pp = @{ Password = "Bienvenue-2026!"; ForceChangePasswordNextSignIn = $true }', 'New-MgUser -DisplayName "Chloé Marchand" -UserPrincipalName chloe.marchand@aurora-sport.fr -MailNickname chloe.marchand -AccountEnabled -PasswordProfile $pp -Department "Événementiel"'] }, (S, b) => {
  const cmd = 'New-MgUser_CreateExpanded'; need(S, cmd, SC.userW);
  const body = pget(b, 'BodyParameter');
  const g = k => { const v = body ? hashGet(body, k) : undefined; return v !== undefined ? v : pget(b, k); };
  const pp = g('PasswordProfile'); const ae = g('AccountEnabled');
  const miss = ['DisplayName', 'UserPrincipalName', 'MailNickname'].filter(k => !g(k));
  if (miss.length || ae === undefined || !pp) throw graphErr(cmd, `Invalid value specified for property '${miss.length ? miss[0].replace(/^./, c => c.toLowerCase()) : !pp ? 'passwordProfile' : 'accountEnabled'}' of resource 'User'.`, '400 (BadRequest)', 'Request_BadRequest');
  const pwd = hashGet(pp, 'Password'); if (!pwd || String(pwd).length < 8 || !/[A-Z]/.test(pwd) || !/[a-z]/.test(pwd) || !/[\d\W]/.test(pwd)) throw graphErr(cmd, 'The specified password does not comply with password complexity requirements. Please provide a different password.', '400 (BadRequest)', 'Request_BadRequest');
  const u = act(S, 'user.create', { upn: String(g('UserPrincipalName')), displayName: String(g('DisplayName')), mailNickname: String(g('MailNickname')), enabled: truthy(ae), department: g('Department') || '', jobTitle: g('JobTitle') || '', usageLocation: g('UsageLocation') || '', givenName: g('GivenName') || '', surname: g('Surname') || '', city: g('City') || '', companyName: g('CompanyName') == null ? 'Aurora' : g('CompanyName'), employeeId: g('EmployeeId') || '', forceChange: hashGet(pp, 'ForceChangePasswordNextSignIn') !== false }, cmd);
  return [gUser(S.L, u)];
});
def('Update-MgUser', { syn: 'Update-MgUser -UserId <String> [-AccountEnabled[:$false]] [-Department <String>] [-JobTitle <String>] [-UsageLocation <String>] [-BodyParameter <Hashtable>]', d: 'Modifie un utilisateur. Ne renvoie rien en cas de succès. Pour désactiver un compte : -AccountEnabled:$false.', ex: ['Update-MgUser -UserId paul.mercier@aurora-sport.fr -AccountEnabled:$false', 'Update-MgUser -UserId $u.Id -Department "Événementiel"'] }, (S, b, input) => {
  const cmd = 'Update-MgUser_UpdateExpanded'; need(S, cmd, SC.userW);
  const targets = []; const id = ID_ARG(b, 'UserId'); if (id !== undefined) targets.push(id); else if (input && input.length) for (const x of input) targets.push(idOf(x));
  if (!targets.length) throw new PSError("Cannot process command because of one or more missing mandatory parameters: UserId.", { cmd: 'Update-MgUser' });
  const body = pget(b, 'BodyParameter');
  const map = { accountenabled: 'enabled', department: 'department', jobtitle: 'jobTitle', usagelocation: 'usageLocation', displayname: 'displayName', city: 'city', companyname: 'companyName', employeeid: 'employeeId', givenname: 'givenName', surname: 'surname', officelocation: 'office', country: 'country' };
  const patch = {};
  const src = Object.assign({}, b.named); if (body) for (const k of Object.keys(body)) src[k.toLowerCase()] = body[k];
  for (const k in src) { if (k.startsWith('__sw_')) continue; if (map[k]) patch[map[k]] = map[k] === 'enabled' ? truthy(src[k]) : (src[k] == null ? '' : toStr(src[k])); }
  if (!Object.keys(patch).length) throw new PSError('Aucune propriété à modifier : précise par exemple -AccountEnabled:$false ou -Department "…".', { cmd: 'Update-MgUser' });
  for (const t of targets) { const u = findUser(S, t, cmd); act(S, 'user.update', { id: u.id, patch }, cmd); }
  return [];
});
def('Remove-MgUser', { syn: 'Remove-MgUser -UserId <String>', d: 'Supprime un utilisateur (suppression réversible pendant 30 jours).' }, (S, b) => { const cmd = 'Remove-MgUser_Delete'; need(S, cmd, SC.userW); const u = findUser(S, ID_ARG(b, 'UserId'), cmd); act(S, 'user.delete', { id: u.id }, cmd); return []; });
def('Get-MgUserMemberOf', { syn: 'Get-MgUserMemberOf -UserId <String> [-All]', d: 'Groupes et rôles dont l\'utilisateur est membre direct.' }, (S, b) => { const cmd = 'Get-MgUserMemberOf_List'; need(S, cmd, SC.userR); const u = findUser(S, ID_ARG(b, 'UserId'), cmd); return S.L.groups.filter(g => !g.deleted && g.members.includes(u.id)).map(g => gDirObj(S.L, g.id)); });
def('Get-MgUserLicenseDetail', { syn: 'Get-MgUserLicenseDetail -UserId <String>', d: 'Licences attribuées à l\'utilisateur.' }, (S, b) => { const cmd = 'Get-MgUserLicenseDetail_List'; need(S, cmd, SC.userR); const u = findUser(S, ID_ARG(b, 'UserId'), cmd); return u.licenses.map(l => T('MicrosoftGraphLicenseDetails', { Id: gid('lic' + u.id + l).replace(/-/g, ''), SkuId: l === 'M365_E3' ? '05e9a617-0261-4cee-bb44-138d3ef5d965' : l, SkuPartNumber: l === 'M365_E3' ? 'SPE_E3' : l })); });
def('Revoke-MgUserSignInSession', { syn: 'Revoke-MgUserSignInSession -UserId <String>', d: 'Révoque les jetons d\'actualisation de l\'utilisateur (force une nouvelle connexion).' }, (S, b) => { const cmd = 'Revoke-MgUserSignInSession_Revoke'; need(S, cmd, SC.sessW); const u = findUser(S, ID_ARG(b, 'UserId'), cmd); act(S, 'user.revokeSessions', { id: u.id }, cmd); return [true]; });
// --- méthodes d'authentification
def('Get-MgUserAuthenticationMethod', { syn: 'Get-MgUserAuthenticationMethod -UserId <String>', d: 'Méthodes d\'authentification inscrites par l\'utilisateur. Le type est dans AdditionalProperties["@odata.type"].', ex: ['Get-MgUserAuthenticationMethod -UserId adm-marion@aurora-sport.fr | ForEach-Object { $_.AdditionalProperties["@odata.type"] }'] }, (S, b) => { const cmd = 'Get-MgUserAuthenticationMethod_List'; need(S, cmd, SC.methR); const u = findUser(S, ID_ARG(b, 'UserId'), cmd); return u.methods.map(m => gMethod(S.L, u, m)); });
def('Get-MgUserAuthenticationFido2Method', { syn: 'Get-MgUserAuthenticationFido2Method -UserId <String>', d: 'Clés d\'accès (FIDO2) de l\'utilisateur.' }, (S, b) => { const cmd = 'Get-MgUserAuthenticationFido2Method_List'; need(S, cmd, SC.methR); const u = findUser(S, ID_ARG(b, 'UserId'), cmd); return u.methods.filter(m => m.type === 'fido2').map(m => T('PSCustomObject', { Id: m.id, DisplayName: m.model, Model: m.model, AaGuid: m.aaguid, CreatedDateTime: new Date(m.created) })); });
def('New-MgUserAuthenticationTemporaryAccessPassMethod', { syn: 'New-MgUserAuthenticationTemporaryAccessPassMethod -UserId <String> -BodyParameter @{ LifetimeInMinutes = 60; IsUsableOnce = $true }', d: 'Crée un passe d\'accès temporaire (TAP) : code à durée limitée pour inscrire une clé d\'accès ou récupérer un compte. La méthode TAP doit être activée dans la stratégie.' }, (S, b) => {
  const cmd = 'New-MgUserAuthenticationTemporaryAccessPassMethod_CreateExpanded'; need(S, cmd, SC.methW);
  const u = findUser(S, ID_ARG(b, 'UserId'), cmd); const body = pget(b, 'BodyParameter') || {};
  const m = act(S, 'user.addMethod', { id: u.id, type: 'tap', life: hashGet(body, 'LifetimeInMinutes') || pget(b, 'LifetimeInMinutes'), oneTime: hashGet(body, 'IsUsableOnce') ?? pget(b, 'IsUsableOnce') }, cmd);
  return [T('MicrosoftGraphTemporaryAccessPassAuthenticationMethod', { Id: m.id, CreatedDateTime: new Date(m.created), IsUsable: true, IsUsableOnce: m.oneTime, LifetimeInMinutes: m.life, StartDateTime: new Date(m.start), TemporaryAccessPass: m.code, MethodUsabilityReason: 'EnabledByPolicy' })];
});
def('Get-MgReportAuthenticationMethodUserRegistrationDetail', { syn: 'Get-MgReportAuthenticationMethodUserRegistrationDetail [-Filter <String>] [-All] [-Top <Int32>]', d: 'Rapport d\'inscription aux méthodes d\'authentification (IsMfaRegistered, IsAdmin, MethodsRegistered…). Nécessite AuditLog.Read.All et une licence Entra ID P1.', ex: ['Get-MgReportAuthenticationMethodUserRegistrationDetail -Filter "isMfaRegistered eq false" -All'] }, (S, b) => {
  const cmd = 'Get-MgReportAuthenticationMethodUserRegistrationDetail_List'; need(S, cmd, SC.audit);
  let list = S.L.users.filter(u => !u.deleted).map(u => gRegDetail(S.L, u));
  const f = pget(b, 'Filter'); if (f) { const ast = odata(String(f), cmd); list = list.filter(o => odataEval(ast, p => { const k = Object.keys(o).find(x => x.toLowerCase() === p.toLowerCase()); if (k === undefined) throw graphErr(cmd, `Could not find a property named '${p}' on type 'microsoft.graph.userRegistrationDetails'.`, '400 (BadRequest)', 'BadRequest'); return o[k]; })); }
  X.act(S.L, 'event', { name: 'ps-regreport', filter: String(f || '') });
  return listOut(b, list, cmd, 1000);
});
def('Get-MgPolicyAuthenticationMethodPolicy', { syn: 'Get-MgPolicyAuthenticationMethodPolicy', d: 'Stratégie de méthodes d\'authentification du tenant.' }, (S) => { const cmd = 'Get-MgPolicyAuthenticationMethodPolicy_Get'; need(S, cmd, SC.polR); const a = S.L.authm; return [T('MicrosoftGraphAuthenticationMethodsPolicy', { Id: 'authenticationMethodsPolicy', DisplayName: 'Authentication Methods Policy', PolicyMigrationState: { pre: 'preMigration', inprogress: 'migrationInProgress', complete: 'migrationComplete' }[a.migration], PolicyVersion: '1.5', AuthenticationMethodConfigurations: Object.keys(a.methods).map(k => T('PSCustomObject', { Id: { fido2: 'Fido2', authenticator: 'MicrosoftAuthenticator', sms: 'Sms', tap: 'TemporaryAccessPass', hwoath: 'HardwareOath', swoath: 'SoftwareOath', voice: 'Voice', email: 'Email', cba: 'X509Certificate', qr: 'QRCodePin' }[k], State: a.methods[k].enabled ? 'enabled' : 'disabled' })), RegistrationEnforcement: T('PSCustomObject', { State: a.campaign.state }) })]; });
def('Get-MgPolicyIdentitySecurityDefaultEnforcementPolicy', { syn: 'Get-MgPolicyIdentitySecurityDefaultEnforcementPolicy', d: 'État des paramètres de sécurité par défaut.' }, (S) => { const cmd = 'Get-MgPolicyIdentitySecurityDefaultEnforcementPolicy_Get'; need(S, cmd, ['Policy.Read.All']); return [T('MicrosoftGraphIdentitySecurityDefaultsEnforcementPolicy', { Id: '00000000-0000-0000-0000-000000000005', DisplayName: 'Security Defaults', Description: 'Security defaults is a set of basic identity security mechanisms recommended by Microsoft.', IsEnabled: S.L.tenant.securityDefaults })]; });
// --- groupes
def('Get-MgGroup', { syn: 'Get-MgGroup [-GroupId <String>] [-Filter <String>] [-Search <String>] [-All] [-Top <Int32>] [-Property <String[]>]', d: 'Récupère un groupe (-GroupId : Id uniquement) ou une liste de groupes.', ex: ['Get-MgGroup -Filter "displayName eq \'GRP-Admins-IT\'"', 'Get-MgGroup -All | Where-Object { $_.GroupTypes -contains "DynamicMembership" }'] }, (S, b) => {
  const id = ID_ARG(b, 'GroupId'); const cmd = id !== undefined ? 'Get-MgGroup_Get' : 'Get-MgGroup_List'; need(S, cmd, SC.groupR);
  if (id !== undefined) return [gGroup(S.L, findGroup(S, id, cmd))];
  let list = S.L.groups.filter(g => !g.deleted);
  const f = pget(b, 'Filter'); if (f) { const ast = odata(String(f), cmd); list = list.filter(g => odataEval(ast, p => { const k = p.toLowerCase(); const m = { displayname: g.name, description: g.desc, securityenabled: g.type === 'security', mailenabled: g.type === 'm365', grouptypes: [].concat(g.type === 'm365' ? ['Unified'] : [], g.membership === 'dynamic' ? ['DynamicMembership'] : []), mail: g.mail, membershiprule: g.rule }; if (!(k in m)) throw graphErr(cmd, `Property '${p}' does not exist as a declared property or extension property.`, '400 (BadRequest)', 'Request_UnsupportedQuery'); return m[k]; })); }
  return listOut(b, list, cmd).map(g => gGroup(S.L, g));
});
def('New-MgGroup', { syn: 'New-MgGroup -DisplayName <String> -MailEnabled:$false -MailNickname <String> -SecurityEnabled [-GroupTypes <String[]>] [-MembershipRule <String>] [-MembershipRuleProcessingState On] [-Description <String>] [-IsAssignableToRole]', d: 'Crée un groupe. Pour un groupe dynamique : -GroupTypes "DynamicMembership" -MembershipRule "…" -MembershipRuleProcessingState "On".', ex: ['New-MgGroup -DisplayName "GRP-Evenementiel" -MailEnabled:$false -MailNickname "grp-evenementiel" -SecurityEnabled -GroupTypes "DynamicMembership" -MembershipRule \'user.department -eq "Événementiel"\' -MembershipRuleProcessingState "On"'] }, (S, b) => {
  const cmd = 'New-MgGroup_CreateExpanded'; need(S, cmd, SC.groupW);
  const body = pget(b, 'BodyParameter'); const g = k => { const v = body ? hashGet(body, k) : undefined; return v !== undefined ? v : pget(b, k); };
  if (!g('DisplayName') || g('MailNickname') == null || g('MailEnabled') === undefined || g('SecurityEnabled') === undefined) throw graphErr(cmd, `Invalid value specified for property '${!g('DisplayName') ? 'displayName' : g('MailNickname') == null ? 'mailNickname' : g('MailEnabled') === undefined ? 'mailEnabled' : 'securityEnabled'}' of resource 'Group'.`, '400 (BadRequest)', 'Request_BadRequest');
  const types = [].concat(g('GroupTypes') || []).map(String);
  const dyn = types.some(t => /^dynamicmembership$/i.test(t));
  if (dyn && !g('MembershipRule')) throw graphErr(cmd, 'Invalid value specified for property \'membershipRule\' of resource \'Group\'.', '400 (BadRequest)', 'Request_BadRequest');
  if (!dyn && g('MembershipRule')) throw graphErr(cmd, 'The property \'membershipRule\' can only be set on groups with the DynamicMembership group type.', '400 (BadRequest)', 'Request_BadRequest');
  const gg = act(S, 'group.create', { name: String(g('DisplayName')), desc: g('Description') || '', type: types.some(t => /^unified$/i.test(t)) ? 'm365' : 'security', membership: dyn ? 'dynamic' : 'assigned', rule: g('MembershipRule') || '', roleAssignable: truthy(g('IsAssignableToRole')) }, cmd);
  return [gGroup(S.L, gg)];
});
def('Update-MgGroup', { syn: 'Update-MgGroup -GroupId <String> [-MembershipRule <String>] [-DisplayName <String>] [-Description <String>]', d: 'Modifie un groupe (par exemple sa règle d\'appartenance dynamique).' }, (S, b) => { const cmd = 'Update-MgGroup_UpdateExpanded'; need(S, cmd, SC.groupW); const g = findGroup(S, ID_ARG(b, 'GroupId'), cmd); const patch = {}; if (pget(b, 'MembershipRule') != null) patch.rule = String(pget(b, 'MembershipRule')); if (pget(b, 'DisplayName')) patch.name = String(pget(b, 'DisplayName')); if (pget(b, 'Description') != null) patch.desc = String(pget(b, 'Description')); act(S, 'group.update', { id: g.id, patch }, cmd); return []; });
def('Remove-MgGroup', { syn: 'Remove-MgGroup -GroupId <String>', d: 'Supprime un groupe.' }, (S, b) => { const cmd = 'Remove-MgGroup_Delete'; need(S, cmd, SC.groupW); const g = findGroup(S, ID_ARG(b, 'GroupId'), cmd); act(S, 'group.delete', { id: g.id }, cmd); return []; });
def('Get-MgGroupMember', { syn: 'Get-MgGroupMember -GroupId <String> [-All] [-Top <Int32>]', d: 'Membres d\'un groupe (objets d\'annuaire : seul l\'Id est affiché ; le nom est dans AdditionalProperties.displayName).', ex: ['Get-MgGroupMember -GroupId $g.Id -All | ForEach-Object { $_.AdditionalProperties.displayName }'] }, (S, b) => { const cmd = 'Get-MgGroupMember_List'; need(S, cmd, SC.groupR); const g = findGroup(S, ID_ARG(b, 'GroupId'), cmd); return listOut(b, g.members.slice(), cmd).map(id => gDirObj(S.L, id)); });
def('New-MgGroupMember', { syn: 'New-MgGroupMember -GroupId <String> -DirectoryObjectId <String>', d: 'Ajoute un membre (utilisateur, groupe, appareil) à un groupe attribué. Impossible sur un groupe dynamique.', ex: ['New-MgGroupMember -GroupId $g.Id -DirectoryObjectId $u.Id'] }, (S, b, input) => {
  const cmd = 'New-MgGroupMember_Create'; need(S, cmd, SC.memberW);
  const gidv = pget(b, 'GroupId'); if (gidv == null) throw new PSError("Cannot process command because of one or more missing mandatory parameters: GroupId.", { cmd: 'New-MgGroupMember' });
  const g = findGroup(S, idOf(gidv), cmd);
  const ids = []; const d = pget(b, 'DirectoryObjectId'); if (d != null) ids.push(...(Array.isArray(d) ? d : [d]).map(idOf)); else if (input) ids.push(...input.map(idOf));
  if (!ids.length) throw new PSError("Cannot process command because of one or more missing mandatory parameters: DirectoryObjectId.", { cmd: 'New-MgGroupMember' });
  for (const id of ids) { if (!Q.obj(S.L, id)) throw notFound(cmd, id); if (g.membership === 'dynamic') throw graphErr(cmd, 'Insufficient privileges to complete the operation.', '400 (BadRequest)', 'Request_BadRequest'); act(S, 'group.addMember', { id: g.id, member: id }, cmd); }
  return [];
});
def('Remove-MgGroupMemberDirectoryObjectByRef', { syn: 'Remove-MgGroupMemberDirectoryObjectByRef -GroupId <String> -DirectoryObjectId <String>', d: 'Retire un membre d\'un groupe attribué.' }, (S, b) => { const cmd = 'Remove-MgGroupMemberDirectoryObjectByRef_Delete'; need(S, cmd, SC.memberW); const g = findGroup(S, idOf(pget(b, 'GroupId')), cmd); act(S, 'group.removeMember', { id: g.id, member: idOf(pget(b, 'DirectoryObjectId')) }, cmd); return []; });
def('Get-MgGroupOwner', { syn: 'Get-MgGroupOwner -GroupId <String>', d: 'Propriétaires d\'un groupe.' }, (S, b) => { const cmd = 'Get-MgGroupOwner_List'; need(S, cmd, SC.groupR); const g = findGroup(S, ID_ARG(b, 'GroupId'), cmd); return g.owners.map(id => gDirObj(S.L, id)); });
// --- rôles
def('Get-MgDirectoryRole', { syn: 'Get-MgDirectoryRole [-DirectoryRoleId <String>]', d: 'Rôles d\'annuaire activés dans le tenant (ceux qui ont au moins un membre). Noms en anglais, comme dans Graph.' }, (S, b) => { const cmd = 'Get-MgDirectoryRole_List'; need(S, cmd, SC.roleR); return X.ROLE_DEFS.filter(r => S.L.assign.some(a => a.roleId === r.id && a.type === 'active')).map(r => T('MicrosoftGraphDirectoryRole', { Id: gid('dirrole' + r.id), DisplayName: r.en, Description: r.desc, RoleTemplateId: r.id })); });
def('Get-MgDirectoryRoleMember', { syn: 'Get-MgDirectoryRoleMember -DirectoryRoleId <String>', d: 'Membres actifs d\'un rôle d\'annuaire.' }, (S, b) => { const cmd = 'Get-MgDirectoryRoleMember_List'; need(S, cmd, SC.roleR); const id = ID_ARG(b, 'DirectoryRoleId'); const r = X.ROLE_DEFS.find(x => gid('dirrole' + x.id) === id || x.id === id); if (!r) throw notFound(cmd, id); return S.L.assign.filter(a => a.roleId === r.id && a.type === 'active').map(a => gDirObj(S.L, a.principalId)); });
def('Get-MgRoleManagementDirectoryRoleDefinition', { syn: 'Get-MgRoleManagementDirectoryRoleDefinition [-UnifiedRoleDefinitionId <String>] [-Filter <String>]', d: 'Définitions des rôles (Id = modèle de rôle).', ex: ['Get-MgRoleManagementDirectoryRoleDefinition -Filter "displayName eq \'Global Administrator\'"'] }, (S, b) => { const cmd = 'Get-MgRoleManagementDirectoryRoleDefinition_List'; need(S, cmd, SC.roleR); let list = X.ROLE_DEFS; const id = ID_ARG(b, 'UnifiedRoleDefinitionId'); if (id) list = list.filter(r => r.id === id); const f = pget(b, 'Filter'); if (f) { const ast = odata(String(f), cmd); list = list.filter(r => odataEval(ast, p => ({ displayname: r.en, id: r.id, isbuiltin: true })[p.toLowerCase()])); } return list.map(r => T('MicrosoftGraphUnifiedRoleDefinition', { DisplayName: r.en, Id: r.id, IsBuiltIn: true, IsEnabled: true, Description: r.desc, TemplateId: r.id, IsPrivileged: r.priv })); });
def('Get-MgRoleManagementDirectoryRoleAssignment', { syn: 'Get-MgRoleManagementDirectoryRoleAssignment [-Filter <String>] [-ExpandProperty Principal] [-All]', d: 'Attributions de rôles actives (permanentes ou activées).', ex: ['Get-MgRoleManagementDirectoryRoleAssignment -Filter "roleDefinitionId eq \'62e90394-69f5-4237-9190-012177145e10\'" -ExpandProperty Principal'] }, (S, b) => { const cmd = 'Get-MgRoleManagementDirectoryRoleAssignment_List'; need(S, cmd, SC.roleR); let list = S.L.assign.filter(a => a.type === 'active' && (!a.end || a.end > X.now(S.L))); const f = pget(b, 'Filter'); if (f) { const ast = odata(String(f), cmd); list = list.filter(a => odataEval(ast, p => ({ roledefinitionid: a.roleId, principalid: a.principalId, directoryscopeid: a.scope })[p.toLowerCase()])); } return list.map(a => gAssign(S.L, a)); });
def('New-MgRoleManagementDirectoryRoleAssignment', { syn: 'New-MgRoleManagementDirectoryRoleAssignment -PrincipalId <String> -RoleDefinitionId <String> -DirectoryScopeId "/"', d: 'Attribue un rôle (attribution active permanente).' }, (S, b) => { const cmd = 'New-MgRoleManagementDirectoryRoleAssignment_CreateExpanded'; need(S, cmd, SC.roleW); const body = pget(b, 'BodyParameter'); const g = k => body ? hashGet(body, k) : pget(b, k); const r = Q.role(S.L, idOf(g('RoleDefinitionId'))); if (!r) throw notFound(cmd, g('RoleDefinitionId')); const a = act(S, 'role.assign', { roleId: r.id, principal: idOf(g('PrincipalId')) }, cmd); return [gAssign(S.L, a)]; });
def('Remove-MgRoleManagementDirectoryRoleAssignment', { syn: 'Remove-MgRoleManagementDirectoryRoleAssignment -UnifiedRoleAssignmentId <String>', d: 'Supprime une attribution de rôle (Id renvoyé par Get-MgRoleManagementDirectoryRoleAssignment).' }, (S, b, input) => { const cmd = 'Remove-MgRoleManagementDirectoryRoleAssignment_Delete'; need(S, cmd, SC.roleW); const ids = []; const v = pget(b, 'UnifiedRoleAssignmentId'); if (v != null) ids.push(v); else if (input) ids.push(...input); else if (b.pos.length) ids.push(b.pos[0]); for (const x of ids) { const id = isObj(x) ? x._ref || x.Id : x; const a = S.L.assign.find(s => s.id === id || gAssign(S.L, s).Id === id); if (!a) throw notFound(cmd, isObj(x) ? x.Id : x); act(S, 'role.unassign', { id: a.id }, cmd); } return []; });
def('Get-MgRoleManagementDirectoryRoleEligibilitySchedule', { syn: 'Get-MgRoleManagementDirectoryRoleEligibilitySchedule [-Filter <String>]', d: 'Attributions éligibles (Privileged Identity Management, licence P2).' }, (S, b) => { const cmd = 'Get-MgRoleManagementDirectoryRoleEligibilitySchedule_List'; need(S, cmd, SC.roleR); if (!S.L.tenant.p2) throw graphErr(cmd, 'The tenant needs to have Microsoft Entra ID P2 or Microsoft Entra ID Governance license.', '400 (BadRequest)', 'AadPremiumLicenseRequired'); return S.L.assign.filter(a => a.type === 'eligible').map(a => T('MicrosoftGraphUnifiedRoleEligibilitySchedule', { Id: a.id, DirectoryScopeId: a.scope, MemberType: 'Direct', PrincipalId: a.principalId, RoleDefinitionId: a.roleId, Status: 'Provisioned' })); });
// --- accès conditionnel
def('Get-MgIdentityConditionalAccessPolicy', { syn: 'Get-MgIdentityConditionalAccessPolicy [-ConditionalAccessPolicyId <String>] [-Filter <String>]', d: 'Stratégies d\'accès conditionnel. State : enabled, disabled ou enabledForReportingButNotEnforced (rapport seul).', ex: ['Get-MgIdentityConditionalAccessPolicy | Select-Object DisplayName, State', '(Get-MgIdentityConditionalAccessPolicy | Where-Object DisplayName -like "CA003*").Conditions.Users.ExcludeGroups'] }, (S, b) => { const id = ID_ARG(b, 'ConditionalAccessPolicyId'); const cmd = id ? 'Get-MgIdentityConditionalAccessPolicy_Get' : 'Get-MgIdentityConditionalAccessPolicy_List'; need(S, cmd, SC.caR); if (id) { const p = S.L.ca.find(x => x.id === id); if (!p) throw notFound(cmd, id); return [gCA(S.L, p)]; } let list = S.L.ca.slice(); const f = pget(b, 'Filter'); if (f) { const ast = odata(String(f), cmd); list = list.filter(p => odataEval(ast, k => ({ displayname: p.name, state: CA_STATE[p.state] })[k.toLowerCase()])); } return list.map(p => gCA(S.L, p)); });
def('Update-MgIdentityConditionalAccessPolicy', { syn: 'Update-MgIdentityConditionalAccessPolicy -ConditionalAccessPolicyId <String> [-State enabled|disabled|enabledForReportingButNotEnforced] [-DisplayName <String>]', d: 'Modifie une stratégie (le plus souvent son état).' }, (S, b) => {
  const cmd = 'Update-MgIdentityConditionalAccessPolicy_UpdateExpanded'; need(S, cmd, SC.caW);
  const id = ID_ARG(b, 'ConditionalAccessPolicyId'); const p = S.L.ca.find(x => x.id === id); if (!p) throw notFound(cmd, id);
  const np = X.util.clone(p); const st = pget(b, 'State'); const body = pget(b, 'BodyParameter');
  const stv = st || (body && hashGet(body, 'State'));
  if (stv) { const m = { enabled: 'enabled', disabled: 'disabled', enabledforreportingbutnotenforced: 'reportOnly' }[String(stv).toLowerCase()]; if (!m) throw graphErr(cmd, `Requested value '${stv}' was not found.`, '400 (BadRequest)', 'BadRequest'); np.state = m; }
  const dn = pget(b, 'DisplayName') || (body && hashGet(body, 'DisplayName')); if (dn) np.name = String(dn);
  act(S, 'ca.update', { id: p.id, policy: np }, cmd); return [];
});
def('New-MgIdentityConditionalAccessPolicy', { syn: 'New-MgIdentityConditionalAccessPolicy -BodyParameter <Hashtable>', d: 'Crée une stratégie à partir d\'un objet (displayName, state, conditions, grantControls).', ex: ['$p = @{ displayName = "CA010 - Test"; state = "enabledForReportingButNotEnforced"; conditions = @{ users = @{ includeUsers = @("All"); excludeGroups = @($bg.Id) }; applications = @{ includeApplications = @("All") } }; grantControls = @{ operator = "OR"; builtInControls = @("mfa") } }', 'New-MgIdentityConditionalAccessPolicy -BodyParameter $p'] }, (S, b) => {
  const cmd = 'New-MgIdentityConditionalAccessPolicy_Create'; need(S, cmd, SC.caW);
  const body = pget(b, 'BodyParameter'); if (!body) throw new PSError('Utilise -BodyParameter avec une table de hachage décrivant la stratégie.', { cmd: 'New-MgIdentityConditionalAccessPolicy' });
  const arr = v => v == null ? [] : (Array.isArray(v) ? v : [v]).map(x => String(idOf(x)));
  const cond = hashGet(body, 'conditions') || {}; const users = hashGet(cond, 'users') || {}; const apps = hashGet(cond, 'applications') || {}; const gc = hashGet(body, 'grantControls') || {};
  const incU = arr(hashGet(users, 'includeUsers')); const st = String(hashGet(body, 'state') || 'enabledForReportingButNotEnforced').toLowerCase();
  const incA = arr(hashGet(apps, 'includeApplications'));
  const bic = arr(hashGet(gc, 'builtInControls')).map(x => x.toLowerCase()); const as = hashGet(gc, 'authenticationStrength');
  const resKey = a => (X.APPS.find(x => x.appId === a || x.key === a) || Q.app(S.L, a) || {}).key || (Q.app(S.L, a) || {}).id || a;
  const pol = { name: String(hashGet(body, 'displayName') || ''), state: { enabled: 'enabled', disabled: 'disabled', enabledforreportingbutnotenforced: 'reportOnly' }[st] || 'reportOnly',
    users: { inc: { mode: incU.some(x => /^all$/i.test(x)) ? 'all' : 'select', users: incU.filter(x => !/^all$/i.test(x)), groups: arr(hashGet(users, 'includeGroups')), roles: arr(hashGet(users, 'includeRoles')), guests: !!hashGet(users, 'includeGuestsOrExternalUsers') }, exc: { users: arr(hashGet(users, 'excludeUsers')), groups: arr(hashGet(users, 'excludeGroups')), roles: arr(hashGet(users, 'excludeRoles')) } },
    apps: { mode: incA.some(x => /^all$/i.test(x)) ? 'all' : incA.length ? 'select' : 'none', inc: incA.filter(x => !/^all$/i.test(x)).map(resKey), exc: arr(hashGet(apps, 'excludeApplications')).map(resKey) },
    grant: { mode: bic.includes('block') ? 'block' : (bic.length || as) ? 'grant' : 'none', mfa: bic.includes('mfa'), compliant: bic.includes('compliantdevice'), hybrid: bic.includes('domainjoineddevice'), strength: as ? String(hashGet(as, 'id') || '') : null, op: String(hashGet(gc, 'operator') || 'OR').toUpperCase() === 'AND' ? 'AND' : 'OR' } };
  const p = act(S, 'ca.create', { policy: pol }, cmd); return [gCA(S.L, p)];
});
def('Remove-MgIdentityConditionalAccessPolicy', { syn: 'Remove-MgIdentityConditionalAccessPolicy -ConditionalAccessPolicyId <String>', d: 'Supprime une stratégie d\'accès conditionnel.' }, (S, b) => { const cmd = 'Remove-MgIdentityConditionalAccessPolicy_Delete'; need(S, cmd, SC.caW); const id = ID_ARG(b, 'ConditionalAccessPolicyId'); const p = S.L.ca.find(x => x.id === id); if (!p) throw notFound(cmd, id); act(S, 'ca.delete', { id: p.id }, cmd); return []; });
def('Get-MgIdentityConditionalAccessNamedLocation', { syn: 'Get-MgIdentityConditionalAccessNamedLocation', d: 'Emplacements nommés (plages IP, pays).' }, (S) => { const cmd = 'Get-MgIdentityConditionalAccessNamedLocation_List'; need(S, cmd, SC.caR); return S.L.locs.map(l => T('MicrosoftGraphNamedLocation', { Id: l.id, CreatedDateTime: new Date(l.created), DisplayName: l.name, ModifiedDateTime: new Date(l.created), AdditionalProperties: T('Hashtable', l.type === 'ip' ? { '@odata.type': '#microsoft.graph.ipNamedLocation', isTrusted: l.trusted, ipRanges: l.ranges.map(r => ({ cidrAddress: r })) } : { '@odata.type': '#microsoft.graph.countryNamedLocation', countriesAndRegions: l.countries, includeUnknownCountriesAndRegions: !!l.unknown }) })); });
// --- journaux
def('Get-MgAuditLogSignIn', { syn: 'Get-MgAuditLogSignIn [-SignInId <String>] [-Filter <String>] [-Top <Int32>] [-All]', d: 'Journaux de connexion interactifs. Statut dans Status.ErrorCode, stratégies dans AppliedConditionalAccessPolicies.', ex: ['Get-MgAuditLogSignIn -Filter "userPrincipalName eq \'sarah.lambert@aurora-sport.fr\'" -Top 5', 'Get-MgAuditLogSignIn -Filter "status/errorCode ne 0" -Top 20 | Select-Object CreatedDateTime, UserPrincipalName, @{n="Erreur";e={$_.Status.ErrorCode}}'] }, (S, b) => {
  const cmd = 'Get-MgAuditLogSignIn_List'; need(S, cmd, SC.audit);
  let list = S.L.signins.slice();
  const id = ID_ARG(b, 'SignInId'); if (id) { const s = list.find(x => x.id === id); if (!s) throw notFound(cmd, id); return [gSignIn(S.L, s)]; }
  const f = pget(b, 'Filter'); if (f) { const ast = odata(String(f), cmd); list = list.filter(s => odataEval(ast, p => { const k = p.toLowerCase(); const m = { userprincipalname: s.upn, userdisplayname: s.user, appdisplayname: s.app, ipaddress: s.ip, 'status/errorcode': s.code, conditionalaccessstatus: s.caStatus, createddatetime: new Date(s.time), 'location/countryorregion': s.country, userid: s.userId, clientappused: { browser: 'Browser', mobileDesktop: 'Mobile Apps and Desktop clients', eas: 'Exchange ActiveSync', other: 'Other clients' }[s.client] }; if (!(k in m)) throw graphErr(cmd, `Invalid filter clause: Could not find a property named '${p}' on type 'microsoft.graph.signIn'.`, '400 (BadRequest)', 'BadRequest'); return m[k]; })); }
  return listOut(b, list, cmd, 1000).map(s => gSignIn(S.L, s));
});
def('Get-MgAuditLogDirectoryAudit', { syn: 'Get-MgAuditLogDirectoryAudit [-Filter <String>] [-Top <Int32>] [-All]', d: 'Journaux d\'audit de l\'annuaire.', ex: ['Get-MgAuditLogDirectoryAudit -Top 10 | Select-Object ActivityDateTime, ActivityDisplayName, LoggedByService'] }, (S, b) => { const cmd = 'Get-MgAuditLogDirectoryAudit_List'; need(S, cmd, SC.audit); let list = S.L.audit.slice(); const f = pget(b, 'Filter'); if (f) { const ast = odata(String(f), cmd); list = list.filter(a => odataEval(ast, p => ({ activitydisplayname: a.activity, category: a.cat, loggedbyservice: a.service, result: a.status, activitydatetime: new Date(a.time), 'initiatedby/user/userprincipalname': a.by })[p.toLowerCase()])); } return listOut(b, list, cmd, 1000).map(a => gAudit(S.L, a)); });
// --- organisation, appareils, applications
def('Get-MgOrganization', { syn: 'Get-MgOrganization', d: 'Informations sur le tenant.' }, (S) => { const cmd = 'Get-MgOrganization_List'; need(S, cmd, SC.orgR); const t = S.L.tenant; return [T('MicrosoftGraphOrganization', { Id: t.id, DisplayName: t.name, CountryLetterCode: 'FR', PreferredLanguage: 'fr', TenantType: 'AAD', VerifiedDomains: t.domains.filter(d => !d.hidden).map(d => T('MicrosoftGraphVerifiedDomain', { Name: d.name })), OnPremisesSyncEnabled: true, OnPremisesLastSyncDateTime: new Date(S.L.sync.connect.last), CreatedDateTime: new Date(t.created) })]; });
def('Get-MgDomain', { syn: 'Get-MgDomain', d: 'Domaines du tenant.' }, (S) => { const cmd = 'Get-MgDomain_List'; need(S, cmd, ['Domain.Read.All', 'Directory.Read.All']); return S.L.tenant.domains.filter(d => !d.hidden).map(d => T('MicrosoftGraphDomain', { Id: d.name, AuthenticationType: 'Managed', IsDefault: d.primary, IsInitial: d.name.endsWith('onmicrosoft.com'), IsVerified: true })); });
def('Get-MgSubscribedSku', { syn: 'Get-MgSubscribedSku', d: 'Licences achetées par le tenant.' }, (S) => { const cmd = 'Get-MgSubscribedSku_List'; need(S, cmd, SC.orgR); return S.L.skus.filter(s => s.total > 0).map(s => T('MicrosoftGraphSubscribedSku', { SkuId: s.id === 'M365_E3' ? '05e9a617-0261-4cee-bb44-138d3ef5d965' : 'eec0eb4f-6444-4f95-aba0-50c24d67f998', SkuPartNumber: s.sku, ConsumedUnits: S.L.users.filter(u => !u.deleted && u.licenses.includes(s.id)).length, PrepaidUnits: T('MicrosoftGraphLicenseUnitsDetail', { Enabled: s.total }), CapabilityStatus: 'Enabled' })); });
def('Get-MgDevice', { syn: 'Get-MgDevice [-DeviceId <String>] [-Filter <String>] [-All] [-Top <Int32>]', d: 'Appareils inscrits ou joints.', ex: ['Get-MgDevice -Filter "trustType eq \'AzureAd\'" -All | Measure-Object'] }, (S, b) => { const cmd = 'Get-MgDevice_List'; need(S, cmd, SC.devR); let list = S.L.devices.slice(); const f = pget(b, 'Filter'); if (f) { const ast = odata(String(f), cmd); list = list.filter(d => odataEval(ast, p => ({ displayname: d.name, operatingsystem: d.os, trusttype: d.join, iscompliant: d.compliant, accountenabled: d.enabled })[p.toLowerCase()])); } return listOut(b, list, cmd).map(d => gDevice(S.L, d)); });
def('Update-MgDevice', { syn: 'Update-MgDevice -DeviceId <String> -AccountEnabled:$false', d: 'Modifie un appareil (Id d\'objet).' }, (S, b) => { const cmd = 'Update-MgDevice_UpdateExpanded'; need(S, cmd, SC.devW); const id = ID_ARG(b, 'DeviceId'); const d = S.L.devices.find(x => gid('devobj' + x.id) === id || x.id === id); if (!d) throw notFound(cmd, id); act(S, 'device.update', { id: d.id, patch: { enabled: truthy(pget(b, 'AccountEnabled')) } }, cmd); return []; });
def('Get-MgServicePrincipal', { syn: 'Get-MgServicePrincipal [-ServicePrincipalId <String>] [-Filter <String>] [-All]', d: 'Applications d\'entreprise (principaux de service).' }, (S, b) => { const cmd = 'Get-MgServicePrincipal_List'; need(S, cmd, SC.appR); let list = S.L.apps.slice(); const f = pget(b, 'Filter'); if (f) { const ast = odata(String(f), cmd); list = list.filter(a => odataEval(ast, p => ({ displayname: a.name, appid: a.appId })[p.toLowerCase()])); } return listOut(b, list, cmd).map(a => T('MicrosoftGraphServicePrincipal', { DisplayName: a.name, Id: a.id, AppId: a.appId, SignInAudience: a.kind === 'ms' ? 'AzureADMultipleOrgs' : 'AzureADMyOrg', ServicePrincipalType: 'Application', AppRoleAssignmentRequired: a.assignReq, PreferredSingleSignOnMode: a.sso === 'saml' ? 'saml' : null })); });
def('Get-MgApplication', { syn: 'Get-MgApplication [-ApplicationId <String>] [-Filter <String>] [-All]', d: 'Inscriptions d\'applications.' }, (S, b) => { const cmd = 'Get-MgApplication_List'; need(S, cmd, SC.appR); return S.L.appRegs.map(r => T('MicrosoftGraphApplication', { DisplayName: r.name, Id: r.id, AppId: r.appId, SignInAudience: r.audience === 'single' ? 'AzureADMyOrg' : 'AzureADMultipleOrgs', PasswordCredentials: r.secrets.map(s => T('MicrosoftGraphPasswordCredential', { DisplayName: s.desc, EndDateTime: new Date(s.exp), Hint: s.hint })) })); });

// --- utilitaires PowerShell
const selProp = (S, sc, o, p) => {
  if (isObj(p) && p.__t === 'Hashtable') { const n = hashGet(p, 'Name', 'n', 'Label', 'l'); const e = hashGet(p, 'Expression', 'e'); return [toStr(n), e && e.__sb ? runSB(sc, e, o) : getProp(o, toStr(e))]; }
  const ps = toStr(p); return [ps, getProp(o, ps)];
};
const propList = v => v == null ? null : (Array.isArray(v) ? v : [v]).flatMap(x => typeof x === 'string' ? x.split(',').map(s => s.trim()).filter(Boolean) : [x]);
def('Select-Object', { syn: 'Select-Object [[-Property] <Object[]>] [-First <Int32>] [-Last <Int32>] [-ExpandProperty <String>] [-Unique]', d: 'Sélectionne des propriétés (ou les premiers objets). Propriété calculée : @{Name="…"; Expression={ … }}.' }, (S, b, input, sc) => {
  let arr = (input || []).filter(x => x != null);
  const ex = pget(b, 'ExpandProperty');
  let props = propList(pget(b, 'Property') ?? (b.pos.length ? b.pos[0] : null));
  if (pget(b, 'Unique')) { const seen = new Set(); arr = arr.filter(x => { const k = isObj(x) ? JSON.stringify(x) : toStr(x); if (seen.has(k)) return false; seen.add(k); return true; }); }
  const first = pget(b, 'First'), last = pget(b, 'Last'), skip = pget(b, 'Skip');
  if (skip != null) arr = arr.slice(Number(skip));
  if (first != null) arr = arr.slice(0, Number(first)); if (last != null) arr = arr.slice(-Number(last));
  if (ex) { const out = []; for (const o of arr) { const v = getProp(o, toStr(ex)); if (v == null) throw new PSError(`Property "${ex}" cannot be found.`, { cmd: 'Select-Object' }); if (Array.isArray(v)) out.push(...v); else out.push(v); } return out; }
  if (!props) return arr;
  return arr.map(o => { const r = T('PSCustomObject', {}); for (const p of props) { if (p === '*') { if (isObj(o)) for (const k of Object.keys(o)) r[k] = o[k]; continue; } const [n, v] = selProp(S, sc, o, p); const real = isObj(o) && Object.keys(o).find(k => k.toLowerCase() === n.toLowerCase()); r[real || n] = v; } return r; });
});
def('Where-Object', { syn: 'Where-Object { <condition sur $_> }   |   Where-Object <Propriété> -eq <Valeur>', d: 'Filtre les objets du pipeline.', ex: ['Get-MgUser -All -Property DisplayName,AccountEnabled | Where-Object { $_.AccountEnabled -eq $false }', 'Get-MgIdentityConditionalAccessPolicy | Where-Object State -eq "enabled"'] }, (S, b, input, sc) => {
  const arr = (input || []).filter(x => x != null);
  const sb = pget(b, 'FilterScript') || b.pos.find(x => x && x.__sb);
  if (sb) return arr.filter(o => truthy(runSB(sc, sb, o)));
  const prop = pget(b, 'Property') ?? b.pos[0]; if (prop == null) throw new PSError("Cannot process command because of one or more missing mandatory parameters: FilterScript.", { cmd: 'Where-Object' });
  const OPN = ['eq', 'ne', 'gt', 'ge', 'lt', 'le', 'like', 'notlike', 'match', 'notmatch', 'contains', 'notcontains', 'in', 'notin'];
  const op = OPN.find(o => o in b.named || ('c' + o) in b.named);
  if (!op) return arr.filter(o => truthy(getProp(o, toStr(prop))));
  let val = b.named[op]; if (val === true && b.named['__sw_' + op]) val = b.pos[1];
  return arr.filter(o => truthy(compare(op, getProp(o, toStr(prop)), val, false)));
});
def('ForEach-Object', { syn: 'ForEach-Object { <instructions avec $_> }   |   ForEach-Object <NomDePropriété>', d: 'Exécute un bloc pour chaque objet du pipeline.', ex: ['$membres | ForEach-Object { New-MgGroupMember -GroupId $g.Id -DirectoryObjectId $_.Id }'] }, (S, b, input, sc) => {
  const arr = (input || []);
  const sb = pget(b, 'Process') || b.pos.find(x => x && x.__sb);
  if (!sb) { const p = pget(b, 'MemberName') ?? b.pos[0]; if (p == null) throw new PSError("Cannot process command because of one or more missing mandatory parameters: Process.", { cmd: 'ForEach-Object' }); return arr.map(o => getProp(o, toStr(p))).flat(); }
  const beg = pget(b, 'Begin'); const end = pget(b, 'End'); const out = [];
  if (beg && beg.__sb) out.push(...flat1(runSB(sc, beg, null)));
  for (const o of arr) out.push(...flat1(runSB(sc, sb, o)));
  if (end && end.__sb) out.push(...flat1(runSB(sc, end, null)));
  return out.filter(x => x !== null);
});
def('Sort-Object', { syn: 'Sort-Object [[-Property] <Object[]>] [-Descending] [-Unique]', d: 'Trie les objets.' }, (S, b, input, sc) => {
  const props = propList(pget(b, 'Property') ?? b.pos[0]); const desc = !!pget(b, 'Descending');
  const key = o => props ? props.map(p => { const [, v] = selProp(S, sc, o, p); return v; }) : [o];
  const cmpv = (x, y) => { if (x == null && y == null) return 0; if (x == null) return -1; if (y == null) return 1; if (x instanceof Date) return x - y; if (typeof x === 'number' && typeof y === 'number') return x - y; if (typeof x === 'boolean') return (x ? 1 : 0) - (y ? 1 : 0); return toStr(x).localeCompare(toStr(y), 'fr', { sensitivity: 'base' }); };
  let arr = (input || []).slice().sort((a, b2) => { const ka = key(a), kb = key(b2); for (let i = 0; i < ka.length; i++) { const c = cmpv(ka[i], kb[i]); if (c) return desc ? -c : c; } return 0; });
  if (pget(b, 'Unique')) { const seen = new Set(); arr = arr.filter(x => { const k = toStr(key(x)); if (seen.has(k)) return false; seen.add(k); return true; }); }
  return arr;
});
def('Measure-Object', { syn: 'Measure-Object [[-Property] <String>] [-Sum] [-Average] [-Maximum] [-Minimum]', d: 'Compte (Count) ou agrège les objets.' }, (S, b, input) => {
  const arr = (input || []).filter(x => x != null); const p = pget(b, 'Property') ?? b.pos[0];
  const vals = p ? arr.map(o => Number(getProp(o, toStr(p)))).filter(v => !isNaN(v)) : arr.filter(x => typeof x === 'number');
  const o = T('MeasureInfo', { Count: arr.length, Average: pget(b, 'Average') ? vals.reduce((a, c) => a + c, 0) / (vals.length || 1) : null, Sum: pget(b, 'Sum') ? vals.reduce((a, c) => a + c, 0) : null, Maximum: pget(b, 'Maximum') ? Math.max(...vals) : null, Minimum: pget(b, 'Minimum') ? Math.min(...vals) : null, Property: p ? toStr(p) : null });
  return [o];
});
def('Group-Object', { syn: 'Group-Object [-Property] <Object[]> [-NoElement]', d: 'Regroupe les objets par valeur de propriété.' }, (S, b, input, sc) => {
  const props = propList(pget(b, 'Property') ?? b.pos[0]); const m = new Map();
  for (const o of input || []) { const k = props.map(p => toStr(selProp(S, sc, o, p)[1])).join(', '); if (!m.has(k)) m.set(k, []); m.get(k).push(o); }
  return [...m].sort((a, c) => c[1].length - a[1].length).map(([k, v]) => T('GroupInfo', { Count: v.length, Name: k, Group: v }));
});
def('Format-Table', { syn: 'Format-Table [[-Property] <Object[]>] [-AutoSize] [-Wrap]', d: 'Affiche sous forme de tableau.' }, (S, b, input, sc) => {
  const arr = (input || []).filter(x => x != null); if (!arr.length) return [];
  let props = propList(pget(b, 'Property') ?? (b.pos.length ? b.pos[0] : null));
  if (!props) { const v = arr[0]; if (!isObj(v)) return [fmtObj(arr.map(toStr).join('\n'))]; props = VIEWS[v.__t] || Object.keys(v); }
  const rows = arr.map(o => { const r = T('Row', {}); for (const p of props) { const [n, v] = selProp(S, sc, o, p); r[n] = v; } return r; });
  return [fmtObj(fmtTable(rows, Object.keys(rows[0])))];
});
def('Format-List', { syn: 'Format-List [[-Property] <Object[]>]', d: 'Affiche chaque propriété sur une ligne (Format-List * pour tout voir).' }, (S, b, input, sc) => {
  const arr = (input || []).filter(x => x != null); if (!arr.length) return [];
  const props = propList(pget(b, 'Property') ?? (b.pos.length ? b.pos[0] : null));
  const rows = arr.map(o => { if (!isObj(o)) return T('Row', { Value: o }); if (!props || props.includes('*')) return o; const r = T('Row', {}); for (const p of props) { const [n, v] = selProp(S, sc, o, p); r[n] = v; } return r; });
  return [fmtObj(fmtList(rows.map(r => { if (r.__t === 'MicrosoftGraphUser' || !props) { const c = T('Row', {}); for (const k of Object.keys(r)) c[k] = r[k]; return c; } return r; })))];
});
def('Out-Host', { syn: 'Out-Host', d: 'Envoie la sortie à l\'écran.' }, (S, b, input) => input || []);
def('Out-String', { syn: 'Out-String', d: 'Convertit la sortie en texte.' }, (S, b, input) => [render(input || [])]);
def('Export-Csv', { syn: 'Export-Csv -Path <String> [-NoTypeInformation] [-Delimiter <Char>] [-Encoding utf8]', d: 'Écrit les objets dans un fichier CSV (fichier virtuel de la session : vérifie avec Get-Content).' }, (S, b, input) => {
  const path = toStr(pget(b, 'Path') ?? b.pos[0] ?? ''); if (!path) throw new PSError("Cannot process command because of one or more missing mandatory parameters: Path.", { cmd: 'Export-Csv' });
  const arr = (input || []).filter(x => isObj(x)); const d = toStr(pget(b, 'Delimiter') || ',');
  const cols = arr.length ? Object.keys(arr[0]) : [];
  const q = v => '"' + cell(v).replace(/"/g, '""') + '"';
  const text = [cols.map(q).join(d)].concat(arr.map(o => cols.map(c => q(getProp(o, c))).join(d))).join('\n');
  S.files[path.replace(/^\.\//, '')] = { text, t: X.now(S.L) };
  X.act(S.L, 'event', { name: 'ps-export', path, rows: arr.length });
  return [];
});
def('Get-Content', { syn: 'Get-Content [-Path] <String>', d: 'Affiche le contenu d\'un fichier.' }, (S, b) => { const p = toStr(pget(b, 'Path') ?? b.pos[0] ?? '').replace(/^\.\//, ''); const f = S.files[p]; if (!f) throw new PSError(`Cannot find path '/home/aurora/${p}' because it does not exist.`, { cmd: 'Get-Content' }); return f.text.split('\n'); });
def('Get-ChildItem', { syn: 'Get-ChildItem', d: 'Liste les fichiers du dossier courant.' }, (S) => Object.keys(S.files).map(n => T('FileInfo', { UnixMode: '-rw-r--r--', User: 'aurora', Group: 'aurora', LastWriteTime: fmtDate(new Date(S.files[n].t)), Size: S.files[n].text.length, Name: n })));
def('Get-Location', { syn: 'Get-Location', d: 'Dossier courant.' }, () => [fmtObj('\nPath\n----\n/home/aurora\n')]);
def('Write-Host', { syn: 'Write-Host [[-Object] <Object>] [-ForegroundColor <Color>]', d: 'Écrit du texte à l\'écran.' }, (S, b) => [fmtObj((b.pos.length ? b.pos : [pget(b, 'Object') ?? '']).map(x => Array.isArray(x) ? x.map(toStr).join(' ') : toStr(x)).join(' '))]);
def('Write-Output', { syn: 'Write-Output [-InputObject] <Object[]>', d: 'Envoie des objets dans le pipeline.' }, (S, b) => b.pos.flatMap(x => Array.isArray(x) ? x : [x]));
def('Get-Date', { syn: 'Get-Date [-Format <String>]', d: 'Date et heure actuelles. Ex. : (Get-Date).AddDays(-90).' }, (S, b) => { const d = now(S); const f = pget(b, 'Format'); if (f) return [toStr(f).replace(/yyyy/g, d.getFullYear()).replace(/MM/g, pad(d.getMonth() + 1)).replace(/dd/g, pad(d.getDate())).replace(/HH/g, pad(d.getHours())).replace(/mm/g, pad(d.getMinutes())).replace(/ss/g, pad(d.getSeconds()))]; return [d]; });
def('Start-Sleep', { syn: 'Start-Sleep -Seconds <Int32>', d: 'Pause (instantanée ici).' }, () => []);
def('Clear-Host', { syn: 'Clear-Host', d: 'Efface l\'écran (alias : cls, clear).' }, (S) => { S.clear = true; return []; });
def('Get-History', { syn: 'Get-History', d: 'Historique des commandes de la session.' }, (S) => S.hist.map((c, i) => T('HistoryInfo', { Id: i + 1, Duration: '0.' + (120 + (i * 37) % 800), CommandLine: c })));
def('ConvertTo-Json', { syn: 'ConvertTo-Json [-Depth <Int32>] [-Compress]', d: 'Convertit en JSON.' }, (S, b, input) => { const depth = Number(pget(b, 'Depth') || 2); const conv = (v, d) => { if (v instanceof Date) return isoDate(v); if (Array.isArray(v)) return d > depth ? toStr(v) : v.map(x => conv(x, d + 1)); if (isObj(v)) { if (d > depth) return TYPE_FULL(v.__t); const o = {}; for (const k of Object.keys(v)) o[k] = conv(v[k], d + 1); return o; } return v; }; const arr = (input || []).map(x => conv(x, 0)); return [JSON.stringify(arr.length === 1 ? arr[0] : arr, null, pget(b, 'Compress') ? 0 : 2)]; });
def('Get-Member', { syn: 'Get-Member', d: 'Liste les propriétés d\'un objet.' }, (S, b, input) => { const o = (input || []).find(isObj); if (!o) return []; return [fmtObj('\n   TypeName: ' + TYPE_FULL(o.__t) + '\n\n' + fmtTable(Object.keys(o).map(k => T('Row', { Name: k, MemberType: 'Property', Definition: (o[k] instanceof Date ? 'System.Nullable[datetime]' : typeof o[k] === 'boolean' ? 'System.Nullable[bool]' : Array.isArray(o[k]) ? 'System.Collections.Generic.List[string]' : isObj(o[k]) ? TYPE_FULL(o[k].__t) : 'string') + ' ' + k + ' {get;set;}' })), ['Name', 'MemberType', 'Definition']))]; });
const MODULES = { 'Microsoft.Graph.Authentication': ['Connect-MgGraph', 'Disconnect-MgGraph', 'Get-MgContext'], 'Microsoft.Graph.Users': ['Get-MgUser', 'New-MgUser', 'Update-MgUser', 'Remove-MgUser', 'Get-MgUserMemberOf', 'Get-MgUserLicenseDetail'], 'Microsoft.Graph.Users.Actions': ['Revoke-MgUserSignInSession'], 'Microsoft.Graph.Groups': ['Get-MgGroup', 'New-MgGroup', 'Update-MgGroup', 'Remove-MgGroup', 'Get-MgGroupMember', 'New-MgGroupMember', 'Remove-MgGroupMemberDirectoryObjectByRef', 'Get-MgGroupOwner'], 'Microsoft.Graph.Identity.DirectoryManagement': ['Get-MgDirectoryRole', 'Get-MgDirectoryRoleMember', 'Get-MgOrganization', 'Get-MgDomain', 'Get-MgSubscribedSku', 'Get-MgDevice', 'Update-MgDevice'], 'Microsoft.Graph.Identity.Governance': ['Get-MgRoleManagementDirectoryRoleDefinition', 'Get-MgRoleManagementDirectoryRoleAssignment', 'New-MgRoleManagementDirectoryRoleAssignment', 'Remove-MgRoleManagementDirectoryRoleAssignment', 'Get-MgRoleManagementDirectoryRoleEligibilitySchedule'], 'Microsoft.Graph.Identity.SignIns': ['Get-MgIdentityConditionalAccessPolicy', 'New-MgIdentityConditionalAccessPolicy', 'Update-MgIdentityConditionalAccessPolicy', 'Remove-MgIdentityConditionalAccessPolicy', 'Get-MgIdentityConditionalAccessNamedLocation', 'Get-MgUserAuthenticationMethod', 'Get-MgUserAuthenticationFido2Method', 'New-MgUserAuthenticationTemporaryAccessPassMethod', 'Get-MgPolicyAuthenticationMethodPolicy', 'Get-MgPolicyIdentitySecurityDefaultEnforcementPolicy'], 'Microsoft.Graph.Reports': ['Get-MgAuditLogSignIn', 'Get-MgAuditLogDirectoryAudit', 'Get-MgReportAuthenticationMethodUserRegistrationDetail'], 'Microsoft.Graph.Applications': ['Get-MgApplication', 'Get-MgServicePrincipal'] };
def('Get-Command', { syn: 'Get-Command [[-Name] <String>] [-Module <String>] [-Verb <String>] [-Noun <String>]', d: 'Liste les commandes disponibles. Ex. : Get-Command -Module Microsoft.Graph.Users ; Get-Command *ConditionalAccess*.' }, (S, b) => {
  const mod = pget(b, 'Module'), name = pget(b, 'Name') ?? b.pos[0], verb = pget(b, 'Verb'), noun = pget(b, 'Noun');
  let list = [];
  for (const [m, cmds] of Object.entries(MODULES)) for (const c of cmds) list.push({ m, c });
  for (const c of ['Select-Object', 'Where-Object', 'ForEach-Object', 'Sort-Object', 'Measure-Object', 'Group-Object', 'Format-Table', 'Format-List', 'Export-Csv', 'Get-Date', 'Write-Host', 'Get-Help', 'Get-Command', 'Get-Content', 'Get-Member', 'ConvertTo-Json']) list.push({ m: /Object|Csv|Date|Host|Member|Json|Format/.test(c) ? 'Microsoft.PowerShell.Utility' : 'Microsoft.PowerShell.Core', c, core: true });
  if (mod) { const re = new RegExp('^' + toStr(mod).replace(/\./g, '\\.').replace(/\*/g, '.*') + '$', 'i'); list = list.filter(x => re.test(x.m)); if (!list.length) return []; }
  if (name) { const re = new RegExp('^' + toStr(name).replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i'); list = list.filter(x => re.test(x.c)); if (!list.length && !/\*/.test(toStr(name))) throw new PSError(`The term '${name}' is not recognized as a name of a cmdlet, function, script file, or executable program.`, { cmd: 'Get-Command' }); }
  if (verb) list = list.filter(x => x.c.toLowerCase().startsWith(toStr(verb).toLowerCase() + '-'));
  if (noun) { const re = new RegExp('^' + toStr(noun).replace(/\*/g, '.*') + '$', 'i'); list = list.filter(x => re.test(x.c.split('-')[1])); }
  return list.map(x => T('CommandInfo', { CommandType: x.core ? 'Cmdlet' : 'Function', Name: x.c, Version: x.core ? '7.0.0.0' : SDKV, Source: x.m }));
});
def('Get-Module', { syn: 'Get-Module [-ListAvailable] [[-Name] <String>]', d: 'Modules chargés ou installés.' }, (S, b) => { const list = pget(b, 'ListAvailable') ? ['Microsoft.Graph.Authentication', ...Object.keys(MODULES).slice(1)] : Object.keys(MODULES).filter((m, i) => i === 0 || S.L.ps.connected); return list.map(m => T('ModuleInfo', { ModuleType: 'Script', Version: SDKV, PreRelease: '', Name: m, PSEdition: 'Core,Desk', ExportedCommands: MODULES[m] })); });
def('Import-Module', { syn: 'Import-Module <Nom>', d: 'Charge un module (les modules Graph se chargent automatiquement).' }, (S, b) => { const n = toStr(pget(b, 'Name') ?? b.pos[0] ?? ''); if (/^microsoft\.graph/i.test(n)) return []; throw new PSError(`The specified module '${n}' was not loaded because no valid module file was found in any module directory.`, { cmd: 'Import-Module' }); });
def('Install-Module', { syn: 'Install-Module <Nom> [-Scope CurrentUser]', d: 'Installe un module depuis PowerShell Gallery.' }, (S, b) => { const n = toStr(pget(b, 'Name') ?? b.pos[0] ?? ''); if (/^microsoft\.graph/i.test(n)) return [fmtObj(`WARNING: Version '${SDKV}' of module '${n}' is already installed at '/home/aurora/.local/share/powershell/Modules/${n}/${SDKV}'. To reinstall this version '${SDKV}', run Install-Module or Updated-Module cmdlet with -Force parameter.`)]; throw new PSError('Pas d\'accès à PowerShell Gallery dans ce labo : seuls les modules Microsoft.Graph sont installés.', { cmd: 'Install-Module' }); });
def('Get-Help', { syn: 'Get-Help [[-Name] <String>] [-Examples] [-Full]', d: 'Aide d\'une commande. Ex. : Get-Help Get-MgUser -Examples.' }, (S, b) => {
  const n = toStr(pget(b, 'Name') ?? b.pos[0] ?? '');
  if (!n) return [fmtObj(['', 'RUBRIQUE', '    Système d\'aide de Windows PowerShell (labo Uptime)', '', 'DESCRIPTION COURTE', '    Affiche l\'aide des cmdlets PowerShell et Microsoft Graph de ce terminal.', '', 'EXEMPLES', '    Get-Help Get-MgUser', '    Get-Help New-MgGroup -Examples', '    Get-Command -Module Microsoft.Graph.Users', '    Get-Command *ConditionalAccess*', ''].join('\n'))];
  const c = C[ALIASES[n.toLowerCase()] || n.toLowerCase()];
  if (!c) throw new PSError(`Get-Help could not find ${n} in a help file in this session.`, { cmd: 'Get-Help' });
  const h = c.help; const lines = ['', 'NOM', '    ' + c.name, '', 'RÉSUMÉ', '    ' + h.d, '', 'SYNTAXE', '    ' + h.syn, ''];
  if (h.ex && (pget(b, 'Examples') || pget(b, 'Full') || true)) { lines.push('EXEMPLES'); h.ex.forEach((e, i) => lines.push(`    ----------- Exemple ${i + 1} -----------`, '    PS /home/aurora> ' + e, '')); }
  lines.push('REMARQUES', '    Pour plus d\'informations : https://learn.microsoft.com/powershell/module/' + (Object.entries(MODULES).find(([m, l]) => l.includes(c.name)) || ['microsoft.powershell.core'])[0].toLowerCase() + '/' + c.name.toLowerCase(), '');
  return [fmtObj(lines.join('\n'))];
});
const ALIASES = { select: 'select-object', where: 'where-object', '?': 'where-object', '%': 'foreach-object', foreach: 'foreach-object', sort: 'sort-object', ft: 'format-table', fl: 'format-list', measure: 'measure-object', group: 'group-object', cls: 'clear-host', clear: 'clear-host', gcm: 'get-command', help: 'get-help', man: 'get-help', echo: 'write-output', write: 'write-output', h: 'get-history', history: 'get-history', cat: 'get-content', gc: 'get-content', ls: 'get-childitem', dir: 'get-childitem', gci: 'get-childitem', pwd: 'get-location', gm: 'get-member', sleep: 'start-sleep', epcsv: 'export-csv', oh: 'out-host' };

function runCmd(sc, node, input, last) {
  const S = sc.S; const raw = node.name; const key = ALIASES[raw.toLowerCase()] || raw.toLowerCase();
  const c = C[key];
  if (!c) {
    if (/^(exit|logout)$/i.test(raw)) return [fmtObj('[Simulation] La session reste ouverte dans ce labo.')];
    throw new PSError(`The term '${raw}' is not recognized as a name of a cmdlet, function, script file, or executable program.\nCheck the spelling of the name, or if a path was included, verify that the path is correct and try again.`, { cmd: raw, notfound: true });
  }
  const b = bindArgs(sc, node);
  return (c.f(S, b, input, sc) || []);
}

// ===================================================================== exécution d'une ligne
function errText(e) {
  if (e.parse) {
    const src = e.src.split('\n')[0]; const pos = Math.min(e.pos, src.length); const len = Math.max(1, Math.min(e.len || 1, src.length - pos || 1));
    return ['ParserError: ', 'Line |', '   1 |  ' + src, '     |  ' + ' '.repeat(pos) + '~'.repeat(len), '     | ' + e.message].join('\n');
  }
  const head = (e.cmd ? e.cmd + ': ' : '') + e.message;
  if (e.graph && e.status) return [head, '', 'Status: ' + e.status, 'ErrorCode: ' + e.code, 'Date: ' + new Date().toISOString().replace(/\.\d+Z$/, ''), '', 'Headers:', 'Cache-Control                 : no-cache', 'Strict-Transport-Security     : max-age=31536000', 'request-id                    : ' + gid('req' + Math.random()), ''].join('\n');
  return head;
}
function exec(S, line) {
  const src = String(line || '');
  if (!src.trim()) return { out: '' };
  S.hist.push(src); S.L.ps.history = (S.L.ps.history || []).concat([src]).slice(-200);
  S.clear = false;
  let ast;
  try { ast = parse(src); } catch (e) { S.errors.push(e); return { out: errText(e), err: true }; }
  const outs = [];
  try {
    for (const st of ast) {
      const r = runStatement(S.scope, st);
      if (st.k !== 'assign' && r && r.length) outs.push(render(r));
    }
  } catch (e) {
    if (!(e instanceof PSError)) { e = new PSError(e && e.message ? e.message : String(e), { cmd: '' }); }
    S.errors.push(e);
    const prev = outs.join('\n');
    return { out: (prev ? prev + '\n' : '') + errText(e), err: true, clear: S.clear };
  }
  const out = outs.join('\n').replace(/\n+$/, '');
  return { out, clear: S.clear || undefined };
}
function session(L, name) {
  const S = { L, name, hist: [], errors: [], files: {}, clear: false };
  S.scope = new Scope(S, null, {});
  return S;
}
const prompt = () => 'PS /home/aurora> ';
const ALLCMDS = () => Object.values(C).map(c => c.name);
function complete(S, line) {
  const m = /(^|[\s|;({])([-$]?[\w.-]*)$/.exec(line); if (!m) return null;
  const frag = m[2], head = line.slice(0, line.length - frag.length);
  let cands = [];
  if (frag.startsWith('$')) { const vars = Object.keys(S.scope.v).concat(['true', 'false', 'null', 'PSVersionTable', 'HOME', '_']); cands = vars.filter(v => v.toLowerCase().startsWith(frag.slice(1).toLowerCase())).map(v => '$' + v); }
  else if (frag.startsWith('-')) {
    const cm = /([A-Za-z]+-[A-Za-z0-9]+)(?![\s\S]*\|)[^|]*$/.exec(head); const c = cm && C[cm[1].toLowerCase()];
    const params = c ? (c.help.syn.match(/-[A-Za-z]+/g) || []).map(p => p) : ['-eq', '-ne', '-like', '-match', '-and', '-or', '-not', '-contains', '-in'];
    cands = Array.from(new Set(params)).filter(p => p.toLowerCase().startsWith(frag.toLowerCase()));
  } else cands = ALLCMDS().concat(Object.keys(ALIASES)).filter(c => c.toLowerCase().startsWith(frag.toLowerCase()));
  if (!cands.length) return null;
  if (cands.length === 1) return head + cands[0] + (frag.startsWith('-') || frag.startsWith('$') ? '' : ' ');
  let pre = cands[0]; for (const c of cands) while (!c.toLowerCase().startsWith(pre.toLowerCase())) pre = pre.slice(0, -1);
  return pre.length > frag.length ? head + pre : head + cands.sort()[0];
}
function help(S, line) {
  const m = /([A-Za-z]+-[A-Za-z0-9]+)/.exec(line || '');
  const c = m && C[m[1].toLowerCase()];
  if (c) return `${c.name}\n  ${c.help.syn}\n  ${c.help.d}` + (c.help.ex ? '\n  Exemple : ' + c.help.ex[0] : '');
  const frag = (line || '').trim().split(/\s+/).pop();
  if (frag) { const l = ALLCMDS().filter(n => n.toLowerCase().startsWith(frag.toLowerCase())); if (l.length) return l.join('   '); }
  return ['Commandes utiles :', '  Connect-MgGraph -Scopes "…"     Get-MgContext                  Get-MgUser / New-MgUser / Update-MgUser',
    '  Get-MgGroup / New-MgGroup       Get-MgGroupMember / New-MgGroupMember',
    '  Get-MgIdentityConditionalAccessPolicy                         Get-MgAuditLogSignIn',
    '  Get-MgUserAuthenticationMethod  Get-MgReportAuthenticationMethodUserRegistrationDetail',
    '  Get-MgRoleManagementDirectoryRoleAssignment                   Get-Help <commande> -Examples',
    '  Pipeline : | Where-Object { … } | Select-Object … | Sort-Object … | Format-Table',
    '  Le caractère ? est réservé à cette aide : écris Where-Object en toutes lettres.'].join('\n');
}
// classement des lignes pour la coloration de la coquille
const classify = t => /^(\S+_\w+|[A-Z][\w-]+-[A-Za-z]+): /.test(t) || /^(ParserError|Line \||\s+\d+ \||\s+\|)/.test(t) || /^Status: [45]/.test(t) || /^ErrorCode: /.test(t) ? 'err' : /^WARNING: /.test(t) ? 'log' : /^\[Simulation\]/.test(t) ? 'dbg' : '';

X.ps = { parse, exec, session, prompt, complete, help, classify, render, odata, C, ALIASES, PSError };
})(typeof window !== 'undefined' ? window : globalThis);

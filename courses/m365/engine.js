/* Uptime · Microsoft 365 et collaboration — terminal PowerShell 7.5 de ADM-QL01 (poste d'administration de Quentin).
   Un vrai petit interpréteur : chaînes simples et extensibles, variables, tableaux @(), tables de hachage @{}, blocs de script,
   pipeline (Where-Object, ForEach-Object, Select-Object…), foreach/if, mise en forme Format-Table / Format-List au format réel.
   Modules simulés : Microsoft.Graph 2.x, ExchangeOnlineManagement 3.9 (+ Security & Compliance via Connect-IPPSSession),
   Microsoft.Online.SharePoint.PowerShell, MicrosoftTeams 7.x. Les cmdlets agissent sur l'état L partagé avec les consoles. */
(function (G) {
'use strict';
const X = G.M365; const { lc, clone, D, H, MIN } = X.util;
const PS = X.ps = {};

// ===================================================================== erreurs
class PSErr extends Error { constructor(msg, o = {}) { super(msg); this.cmd = o.cmd || null; this.kind = o.kind || 'cmd'; this.extra = o.extra || ''; this.col = o.col; this.len = o.len; } }
PS.PSErr = PSErr;
const perr = (msg, o) => new PSErr(msg, o);

// ===================================================================== analyseur
const TERM = new Set(['|', ';', '\n', ')', '}', undefined]);
const isWordStart = c => /[A-Za-z_\u00C0-\u017F]/.test(c || '');
const OPS = ['eq', 'ne', 'gt', 'ge', 'lt', 'le', 'like', 'notlike', 'match', 'notmatch', 'contains', 'notcontains', 'in', 'notin', 'replace', 'split', 'join', 'and', 'or', 'not', 'is', 'isnot', 'band', 'bor'];
const opName = o => { const m = /^[ic]?(.*)$/.exec(o); return OPS.includes(o) ? o : (m && OPS.includes(m[1]) ? m[1] : null); };

function Parser(src) { this.s = src; this.i = 0; }
const P = Parser.prototype;
P.peek = function (k = 0) { return this.s[this.i + k]; };
P.err = function (msg, at, len) { throw perr(msg, { kind: 'parse', col: at == null ? this.i : at, len: len || 1 }); };
P.ws = function (nl) {
  for (;;) {
    const c = this.peek();
    if (c === ' ' || c === '\t' || c === '\r') { this.i++; continue; }
    if (c === '`' && (this.peek(1) === '\n' || this.peek(1) === undefined)) { this.i += 2; continue; }
    if (nl && c === '\n') { this.i++; continue; }
    if (c === '#') { while (this.peek() !== undefined && this.peek() !== '\n') this.i++; continue; }
    if (c === '<' && this.peek(1) === '#') { const j = this.s.indexOf('#>', this.i); this.i = j < 0 ? this.s.length : j + 2; continue; }
    return;
  }
};
P.statements = function (end) {
  const out = [];
  for (;;) {
    this.ws(true);
    while (this.peek() === ';') { this.i++; this.ws(true); }
    const c = this.peek();
    if (c === undefined) { if (end) this.err(`Missing closing '${end}' in statement block or type definition.`, this.i); return out; }
    if (c === end) { this.i++; return out; }
    if (c === ')' || c === '}') this.err(`Unexpected token '${c}' in expression or statement.`, this.i);
    out.push(this.statement());
    this.ws();
    const d = this.peek();
    if (d === ';' || d === '\n') { this.i++; continue; }
    if (d === end || d === undefined) continue;
    this.err(`Unexpected token '${this.s.slice(this.i).split(/\s/)[0]}' in expression or statement.`, this.i);
  }
};
P.statement = function () {
  this.ws();
  const rest = this.s.slice(this.i);
  let m;
  if ((m = /^foreach\s*\(/i.exec(rest))) {
    this.i += m[0].length; this.ws();
    if (this.peek() !== '$') this.err('Missing variable name after foreach.');
    const v = this.varName(); this.ws();
    if (!/^in\b/i.test(this.s.slice(this.i))) this.err('Missing \'in\' after variable in foreach loop.');
    this.i += 2; const coll = this.pipeline(); this.ws();
    if (this.peek() !== ')') this.err('Missing closing \')\' after expression in \'foreach\' statement.');
    this.i++; this.ws(true);
    if (this.peek() !== '{') this.err('Missing statement body in foreach loop.');
    this.i++; const body = this.statements('}');
    return { t: 'foreach', v, coll, body };
  }
  if ((m = /^if\s*\(/i.exec(rest))) {
    const branches = []; let els = null;
    this.i += m[0].length; let cond = this.pipeline(); this.ws(); if (this.peek() !== ')') this.err('Missing closing \')\' after expression in \'if\' statement.'); this.i++; this.ws(true);
    if (this.peek() !== '{') this.err('Missing statement block after if ( condition ).'); this.i++; branches.push([cond, this.statements('}')]);
    for (;;) {
      const save = this.i; this.ws(true); const r2 = this.s.slice(this.i);
      if ((m = /^elseif\s*\(/i.exec(r2))) { this.i += m[0].length; cond = this.pipeline(); this.ws(); if (this.peek() !== ')') this.err('Missing closing \')\'.'); this.i++; this.ws(true); if (this.peek() !== '{') this.err('Missing statement block.'); this.i++; branches.push([cond, this.statements('}')]); continue; }
      if ((m = /^else\s*\{/i.exec(r2))) { this.i += m[0].length; els = this.statements('}'); break; }
      this.i = save; break;
    }
    return { t: 'if', branches, els };
  }
  if (this.peek() === '$') {
    const save = this.i; const v = this.varName(); const path = [];
    while (this.peek() === '.' && isWordStart(this.peek(1))) { this.i++; path.push(this.word()); }
    this.ws();
    const op = /^(\+=|-=|=)(?!=)/.exec(this.s.slice(this.i));
    if (op && !/^-[a-z]/i.test(this.s.slice(this.i))) { this.i += op[1].length; this.ws(); const val = this.pipeline(); return { t: 'assign', v, path, op: op[1], val }; }
    this.i = save;
  }
  return this.pipeline();
};
P.varName = function () {
  this.i++; // $
  if (this.peek() === '{') { const j = this.s.indexOf('}', this.i); const n = this.s.slice(this.i + 1, j); this.i = j + 1; return n; }
  if (this.peek() === '_' && !/[\w]/.test(this.peek(1) || '')) { this.i++; return '_'; }
  const m = /^(?:global:|script:|env:)?[A-Za-z_][\w]*/i.exec(this.s.slice(this.i));
  if (!m) { if (this.peek() === '?') { this.i++; return '?'; } this.err('Variable reference is not valid. \'$\' was not followed by a valid variable name character.', this.i - 1); }
  this.i += m[0].length; return m[0];
};
P.word = function () { const m = /^[A-Za-z_][\w]*/.exec(this.s.slice(this.i)); if (!m) this.err('Missing property name after reference operator.'); this.i += m[0].length; return m[0]; };
P.pipeline = function () {
  const els = [];
  for (;;) {
    this.ws();
    els.push(this.element(els.length));
    this.ws();
    if (this.peek() === '|' && this.peek(1) !== '|') { this.i++; this.ws(true); if (TERM.has(this.peek()) && this.peek() !== undefined) this.err('An empty pipe element is not allowed.'); if (this.peek() === undefined) this.err('An empty pipe element is not allowed.'); continue; }
    return { t: 'pipe', els };
  }
};
P.element = function (idx) {
  const c = this.peek();
  if (c === '&' || c === '.' && this.peek(1) === ' ') { this.i++; this.ws(); }
  if (isWordStart(this.peek()) || (this.peek() === '%' || this.peek() === '?') && /\s/.test(this.peek(1) || ' ')) return this.command();
  if (idx > 0 && this.peek() !== undefined) this.err('Expressions are only allowed as the first element of a pipeline.', this.i);
  return { t: 'expr', e: this.expr() };
};
// ---------- mode commande
P.command = function () {
  const start = this.i;
  let name;
  if (this.peek() === '%' || this.peek() === '?') { name = this.peek(); this.i++; }
  else { const m = /^[^\s|;(){}'",]+/.exec(this.s.slice(this.i)); name = m[0]; this.i += name.length; }
  const args = [];
  for (;;) {
    this.ws();
    const c = this.peek();
    if (TERM.has(c) || c === '|' ) break;
    if (c === '-' && /[A-Za-z]/.test(this.peek(1) || '')) {
      const m = /^-([A-Za-z][\w]*)(:?)/.exec(this.s.slice(this.i));
      this.i += m[0].length;
      if (m[2]) { this.ws(); args.push({ p: m[1], v: this.arg(), colon: true }); }
      else args.push({ p: m[1] });
      continue;
    }
    if (c === '-' && this.peek(1) === '-' && /\s/.test(this.peek(2) || ' ')) { this.i += 2; continue; }
    args.push({ v: this.arg() });
  }
  return { t: 'cmd', name, args, at: start };
};
P.arg = function () {
  const items = [this.argOne()];
  for (;;) {
    const save = this.i; this.ws();
    if (this.peek() === ',') { this.i++; this.ws(true); items.push(this.argOne()); continue; }
    this.i = save; break;
  }
  return items.length > 1 ? { t: 'arr', items } : items[0];
};
P.argOne = function () {
  const c = this.peek();
  if (c === '"' || c === '\'' || c === '$' || c === '(' || c === '@' || c === '{' || c === '[') return this.postfix(this.primary());
  // mot nu : jusqu'à un espace ou un séparateur
  const m = /^[^\s|;(){},]+/.exec(this.s.slice(this.i));
  if (!m) this.err(`Unexpected token '${c}' in expression or statement.`);
  this.i += m[0].length;
  const w = m[0];
  if (/^-?\d+(\.\d+)?$/.test(w)) return { t: 'num', v: +w };
  if (/^0x[0-9a-f]+$/i.test(w)) return { t: 'num', v: parseInt(w, 16) };
  const kb = /^(\d+(?:\.\d+)?)(kb|mb|gb|tb)$/i.exec(w); if (kb) return { t: 'num', v: +kb[1] * { kb: 1024, mb: 1048576, gb: 1073741824, tb: 1099511627776 }[lc(kb[2])] };
  return { t: 'str', v: w, bare: true };
};
// ---------- mode expression
P.expr = function () { return this.logical(); };
P.opAhead = function () {
  const m = /^-([a-z]+)\b/i.exec(this.s.slice(this.i));
  if (!m) return null; const o = opName(lc(m[1])); return o ? { o, len: m[0].length, raw: lc(m[1]) } : null;
};
P.logical = function () {
  let l = this.compare();
  for (;;) { this.ws(); const o = this.opAhead(); if (!o || (o.o !== 'and' && o.o !== 'or')) return l; this.i += o.len; this.ws(true); const r = this.compare(); l = { t: 'bin', op: o.o, l, r }; }
};
P.compare = function () {
  let l = this.comma();
  for (;;) {
    this.ws(); const o = this.opAhead();
    if (!o || ['and', 'or', 'not'].includes(o.o)) return l;
    this.i += o.len; this.ws(true);
    const r = this.comma(); l = { t: 'bin', op: o.o, cs: o.raw[0] === 'c', l, r };
  }
};
P.comma = function () {
  const first = this.additive(); const items = [first];
  for (;;) { const save = this.i; this.ws(); if (this.peek() === ',') { this.i++; this.ws(true); items.push(this.additive()); continue; } this.i = save; break; }
  return items.length > 1 ? { t: 'arr', items } : first;
};
P.additive = function () {
  let l = this.mult();
  for (;;) {
    const save = this.i; this.ws(); const c = this.peek();
    if ((c === '+' || c === '-') && !/^-[a-z]/i.test(this.s.slice(this.i))) { this.i++; this.ws(true); l = { t: 'bin', op: c, l, r: this.mult() }; continue; }
    this.i = save; return l;
  }
};
P.mult = function () {
  let l = this.range();
  for (;;) { const save = this.i; this.ws(); const c = this.peek(); if (c === '*' || c === '/' || c === '%') { this.i++; this.ws(true); l = { t: 'bin', op: c, l, r: this.range() }; continue; } this.i = save; return l; }
};
P.range = function () { const l = this.unary(); if (this.peek() === '.' && this.peek(1) === '.') { this.i += 2; return { t: 'range', l, r: this.unary() }; } return l; };
P.unary = function () {
  this.ws(); const c = this.peek();
  if (c === '!') { this.i++; return { t: 'un', op: 'not', e: this.unary() }; }
  if (/^-not\b/i.test(this.s.slice(this.i))) { this.i += 4; this.ws(); return { t: 'un', op: 'not', e: this.unary() }; }
  if (c === '-' && /[\d.]/.test(this.peek(1) || '')) { this.i++; return { t: 'un', op: 'neg', e: this.unary() }; }
  if (c === '[') {
    const m = /^\[([A-Za-z.]+(?:\[\])?)\]/.exec(this.s.slice(this.i));
    if (m) { this.i += m[0].length; if (this.peek() === ':' && this.peek(1) === ':') { this.i += 2; const w = this.word(); let args = null; if (this.peek() === '(') { this.i++; args = this.callArgs(); } return this.postfix({ t: 'static', type: m[1], n: w, args }); } this.ws(); return { t: 'cast', type: m[1], e: this.unary() }; }
  }
  return this.postfix(this.primary());
};
P.callArgs = function () { const args = []; this.ws(true); if (this.peek() === ')') { this.i++; return args; } for (;;) { args.push(this.additive()); this.ws(true); if (this.peek() === ',') { this.i++; continue; } if (this.peek() === ')') { this.i++; return args; } this.err('Missing \')\' in method call.'); } };
P.postfix = function (e) {
  for (;;) {
    const c = this.peek();
    if (c === '.' && this.peek(1) !== '.' && (isWordStart(this.peek(1)) || this.peek(1) === '"' || this.peek(1) === '\'')) {
      this.i++; let n; if (this.peek() === '"' || this.peek() === '\'') { n = this.primary().v; } else n = this.word();
      if (this.peek() === '(') { this.i++; e = { t: 'call', o: e, n, args: this.callArgs() }; } else e = { t: 'member', o: e, n };
      continue;
    }
    if (c === '[' && e.t !== 'num') { this.i++; this.ws(); const idx = this.expr(); this.ws(); if (this.peek() !== ']') this.err('Missing \']\' after array index expression.'); this.i++; e = { t: 'index', o: e, i: idx }; continue; }
    return e;
  }
};
P.primary = function () {
  this.ws(); const c = this.peek(), start = this.i;
  if (c === '\'') {
    let v = ''; this.i++;
    for (;;) { const d = this.peek(); if (d === undefined) this.err('The string is missing the terminator: \'.', start, this.s.length - start); if (d === '\'' && this.peek(1) === '\'') { v += '\''; this.i += 2; continue; } if (d === '\'' || d === '\u2019' && false) { this.i++; break; } v += d; this.i++; }
    return { t: 'str', v };
  }
  if (c === '"') {
    const parts = []; let cur = ''; this.i++;
    for (;;) {
      const d = this.peek();
      if (d === undefined) this.err('The string is missing the terminator: ".', start, this.s.length - start);
      if (d === '"' && this.peek(1) === '"') { cur += '"'; this.i += 2; continue; }
      if (d === '"') { this.i++; break; }
      if (d === '`') { const e2 = this.peek(1); cur += { n: '\n', t: '\t', '0': '\0', '`': '`', '"': '"', '$': '$' }[e2] != null ? { n: '\n', t: '\t', '0': '\0', '`': '`', '"': '"', '$': '$' }[e2] : e2; this.i += 2; continue; }
      if (d === '$' && this.peek(1) === '(') { if (cur) parts.push(cur); cur = ''; this.i += 2; parts.push({ t: 'sub', body: this.statements(')') }); continue; }
      if (d === '$' && /[A-Za-z_{]/.test(this.peek(1) || '')) { if (cur) parts.push(cur); cur = ''; const n = this.varName(); parts.push({ t: 'var', n }); continue; }
      cur += d; this.i++;
    }
    if (cur) parts.push(cur);
    return parts.every(p => typeof p === 'string') ? { t: 'str', v: parts.join('') } : { t: 'estr', parts };
  }
  if (c === '$') {
    if (this.peek(1) === '(') { this.i += 2; return { t: 'sub', body: this.statements(')') }; }
    const n = this.varName(); return { t: 'var', n };
  }
  if (c === '(') { this.i++; this.ws(true); const p = this.statement(); this.ws(true); if (this.peek() !== ')') this.err('Missing closing \')\' in expression.'); this.i++; return { t: 'paren', e: p }; }
  if (c === '@' && this.peek(1) === '(') { this.i += 2; return { t: 'arrsub', body: this.statements(')') }; }
  if (c === '@' && this.peek(1) === '{') {
    this.i += 2; const pairs = [];
    for (;;) {
      this.ws(true); while (this.peek() === ';') { this.i++; this.ws(true); }
      if (this.peek() === '}') { this.i++; break; }
      if (this.peek() === undefined) this.err('Missing closing \'}\' in hash literal.', start);
      let k;
      if (this.peek() === '"' || this.peek() === '\'') k = this.primary().v;
      else { const m = /^[^\s=;}]+/.exec(this.s.slice(this.i)); if (!m) this.err('Missing key before \'=\' in hash literal.'); k = m[0]; this.i += k.length; }
      this.ws(); if (this.peek() !== '=') this.err(`Missing '=' operator after key in hash literal.`); this.i++; this.ws(true);
      const v = this.statement(); pairs.push([k, v]);
      this.ws(); if (this.peek() === ';' || this.peek() === '\n') this.i++;
    }
    return { t: 'hash', pairs };
  }
  if (c === '{') { this.i++; const s0 = this.i; const body = this.statements('}'); return { t: 'sb', body, src: this.s.slice(s0, this.i - 1).trim() }; }
  const n = /^\d+(\.\d+)?(kb|mb|gb|tb)?\b/i.exec(this.s.slice(this.i));
  if (n) { this.i += n[0].length; let v = +(n[1] ? n[0].replace(/[a-z]+$/i, '') : parseInt(n[0], 10)); if (n[2]) v *= { kb: 1024, mb: 1048576, gb: 1073741824, tb: 1099511627776 }[lc(n[2])]; return { t: 'num', v }; }
  if (c === '-' && /^-[A-Za-z]/.test(this.s.slice(this.i))) this.err(`Missing expression after unary operator '${this.s.slice(this.i).split(/\s/)[0]}'.`);
  if (isWordStart(c)) { const m = /^[\w.-]+/.exec(this.s.slice(this.i)); this.err(`Unexpected token '${m[0]}' in expression or statement.`, this.i, m[0].length); }
  this.err(`Unexpected token '${c === undefined ? '' : c}' in expression or statement.`);
};
PS.parse = src => new Parser(src).statements(null);

// ===================================================================== valeurs
const isDate = v => v && typeof v === 'object' && typeof v.__d === 'number';
const mkDate = (ms, utc) => ({ __d: ms, utc: !!utc });
const isHash = v => v && typeof v === 'object' && v.__h === true;
const isObj = v => v && typeof v === 'object' && !Array.isArray(v) && !isDate(v);
const isSB = v => v && typeof v === 'object' && v.__sb;
PS.mkDate = mkDate;
const keys = o => Object.keys(o).filter(k => k[0] !== '_' && k !== '__h');
const getKey = (o, n) => { if (o == null) return undefined; const k = Object.keys(o).find(x => lc(x) === lc(n) && x[0] !== '_'); return k; };
const prop = (o, n) => { const k = getKey(o, n); return k === undefined ? undefined : o[k]; };
PS.prop = prop;
const truthy = v => { if (Array.isArray(v)) return v.length > 1 || (v.length === 1 && truthy(v[0])); return !(v == null || v === false || v === 0 || v === ''); };
const toStr = v => {
  if (v == null) return '';
  if (typeof v === 'boolean') return v ? 'True' : 'False';
  if (isDate(v)) return fmtDate(v);
  if (Array.isArray(v)) return v.map(toStr).join(' ');
  if (isHash(v)) return 'System.Collections.Hashtable';
  if (isSB(v)) return v.src;
  if (typeof v === 'object') return v._t ? (v._str ? v._str : typeName(v)) : '@{' + keys(v).map(k => `${k}=${toStr(v[k])}`).join('; ') + '}';
  return String(v);
};
PS.toStr = toStr;
const pad2 = n => String(n).padStart(2, '0');
const PARIS = 60 * MIN; // décembre : UTC+1
function fmtDate(d, long) {
  const t = new Date(d.__d + (d.utc ? 0 : PARIS));
  const s = `${pad2(t.getUTCDate())}/${pad2(t.getUTCMonth() + 1)}/${t.getUTCFullYear()} ${pad2(t.getUTCHours())}:${pad2(t.getUTCMinutes())}:${pad2(t.getUTCSeconds())}`;
  if (!long) return s;
  const J = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'], M = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  return `${J[t.getUTCDay()]} ${t.getUTCDate()} ${M[t.getUTCMonth()]} ${t.getUTCFullYear()} ${pad2(t.getUTCHours())}:${pad2(t.getUTCMinutes())}:${pad2(t.getUTCSeconds())}`;
}
PS.fmtDate = fmtDate;
// conversion chaîne → date : comme PowerShell, la culture invariante (MM/jj/aaaa) s'applique aux paramètres
function parseDate(v, L) {
  if (isDate(v)) return v.__d;
  if (typeof v === 'number') return v;
  const s = String(v).trim(); let m;
  if ((m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?(Z)?$/.exec(s))) return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) - (m[7] ? 0 : PARIS);
  if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?$/i.exec(s))) {
    let hh = +(m[4] || 0); if (m[7] && /pm/i.test(m[7]) && hh < 12) hh += 12; if (m[7] && /am/i.test(m[7]) && hh === 12) hh = 0;
    if (+m[1] > 12) throw perr(`Cannot convert value "${s}" to type "System.DateTime". Error: "String '${s}' was not recognized as a valid DateTime."`);
    return Date.UTC(+m[3], +m[1] - 1, +m[2], hh, +(m[5] || 0), +(m[6] || 0)) - PARIS;
  }
  if (/^now$/i.test(s) && L) return L.now;
  throw perr(`Cannot convert value "${s}" to type "System.DateTime". Error: "String '${s}' was not recognized as a valid DateTime."`);
}
PS.parseDate = parseDate;
const TYPE_NAMES = {
  MgUser: 'Microsoft.Graph.PowerShell.Models.MicrosoftGraphUser', MgSku: 'Microsoft.Graph.PowerShell.Models.MicrosoftGraphSubscribedSku', MgPlan: 'Microsoft.Graph.PowerShell.Models.MicrosoftGraphServicePlanInfo',
  MgGroup: 'Microsoft.Graph.PowerShell.Models.MicrosoftGraphGroup', MgLic: 'Microsoft.Graph.PowerShell.Models.MicrosoftGraphAssignedLicense', MgLicState: 'Microsoft.Graph.PowerShell.Models.MicrosoftGraphLicenseAssignmentState',
  MgLicDetail: 'Microsoft.Graph.PowerShell.Models.MicrosoftGraphLicenseDetails', MgPrepaid: 'Microsoft.Graph.PowerShell.Models.MicrosoftGraphLicenseUnitsDetail', MgLcp: 'Microsoft.Graph.PowerShell.Models.MicrosoftGraphGroupLifecyclePolicy',
  MgDirObj: 'Microsoft.Graph.PowerShell.Models.MicrosoftGraphDirectoryObject', MgIssue: 'Microsoft.Graph.PowerShell.Models.MicrosoftGraphServiceHealthIssue', MgHealth: 'Microsoft.Graph.PowerShell.Models.MicrosoftGraphServiceHealth',
  MgRoleAsg: 'Microsoft.Graph.PowerShell.Models.MicrosoftGraphUnifiedRoleAssignment', MgContext: 'Microsoft.Graph.PowerShell.Authentication.AuthContext',
  ExoMbx: 'Microsoft.Exchange.Management.RestApiClient.ExoMailbox', Mbx: 'Microsoft.Exchange.Data.Directory.Management.Mailbox', MbxPerm: 'Microsoft.Exchange.Management.RestApiClient.MailboxAcePresentationObject',
  RcptPerm: 'Microsoft.Exchange.Management.RestApiClient.RecipientPermission', MbxStat: 'Microsoft.Exchange.Management.RestApiClient.ExoMailboxStatistics', InboxRule: 'Microsoft.Exchange.Management.RestApiClient.InboxRule',
  Trace: 'Deserialized.Microsoft.Exchange.Management.FfoReporting.MessageTraceV2', TraceDetail: 'Deserialized.Microsoft.Exchange.Management.FfoReporting.MessageTraceDetailV2', TRule: 'Deserialized.Microsoft.Exchange.MessagingPolicies.Rules.Tasks.Rule',
  OutConn: 'Deserialized.Microsoft.Exchange.Data.Directory.SystemConfiguration.OutboundConnector', InConn: 'Deserialized.Microsoft.Exchange.Data.Directory.SystemConfiguration.InboundConnector', OutSpam: 'Deserialized.Microsoft.Exchange.Management.Hygiene.HostedOutboundSpamFilterPolicy',
  ExtTag: 'Deserialized.Microsoft.Exchange.Management.ExternalInOutlook', AuditCfg: 'Deserialized.Microsoft.Exchange.Management.SystemConfigurationTasks.AdminAuditLogConfig', AuditRec: 'Deserialized.Microsoft.Exchange.Management.SystemConfigurationTasks.UnifiedAuditLogEvent',
  UGroup: 'Deserialized.Microsoft.Exchange.Data.Directory.Management.UnifiedGroup', DGroup: 'Deserialized.Microsoft.Exchange.Data.Directory.Management.DistributionGroup', Domain: 'Deserialized.Microsoft.Exchange.Data.Directory.SystemConfiguration.AcceptedDomain',
  SpoTenant: 'Microsoft.Online.SharePoint.PowerShell.SPOTenant', SpoSite: 'Microsoft.Online.SharePoint.PowerShell.SPOSite', SpoDeleted: 'Microsoft.Online.SharePoint.PowerShell.SPODeletedSite', SpoUser: 'Microsoft.Online.SharePoint.PowerShell.SPOUser',
  Team: 'Microsoft.Teams.PowerShell.TeamsCmdlets.Model.Team', TeamUser: 'Microsoft.Teams.PowerShell.TeamsCmdlets.Model.TeamUser', Channel: 'Microsoft.Teams.PowerShell.TeamsCmdlets.Model.Channel', TeamsConn: 'Microsoft.Teams.PowerShell.Connect.Models.PSAzureContext',
  MeetPol: 'Deserialized.Microsoft.Rtc.Management.WritableConfig.Policy.Meeting.TeamsMeetingPolicy', Fed: 'Deserialized.Microsoft.Rtc.Management.WritableConfig.Settings.Edge.TenantFederationSettings', Client: 'Deserialized.Microsoft.Rtc.Management.WritableConfig.Settings.TeamsConfiguration.TeamsClientConfiguration',
  GrpPolAsg: 'Microsoft.Teams.Policy.Administration.Cmdlets.Core.GroupPolicyAssignment', CsUser: 'Deserialized.Microsoft.Teams.ConfigApi.Cmdlets.OnlineUser',
  Case: 'Deserialized.Microsoft.Office.CompliancePolicy.Tasks.ComplianceCase', HoldPol: 'Deserialized.Microsoft.Office.CompliancePolicy.Tasks.PsCaseHoldPolicy', HoldRule: 'Deserialized.Microsoft.Office.CompliancePolicy.Tasks.PsCaseHoldRule',
  RetPol: 'Deserialized.Microsoft.Office.CompliancePolicy.Tasks.PsRetentionCompliancePolicy', RetRule: 'Deserialized.Microsoft.Office.CompliancePolicy.Tasks.PsRetentionComplianceRule', Tag: 'Deserialized.Microsoft.Office.CompliancePolicy.Tasks.ComplianceTag',
  Dlp: 'Deserialized.Microsoft.Office.CompliancePolicy.Tasks.PsDlpCompliancePolicy', Module: 'System.Management.Automation.PSModuleInfo', Cmd: 'System.Management.Automation.CmdletInfo', Group: 'Microsoft.PowerShell.Commands.GroupInfoNoElement',
  Measure: 'Microsoft.PowerShell.Commands.GenericMeasureInfo', Selected: 'System.Management.Automation.PSCustomObject',
};
function typeName(v) {
  if (v == null) return 'null'; if (typeof v === 'string') return 'System.String'; if (typeof v === 'number') return Number.isInteger(v) ? 'System.Int32' : 'System.Double'; if (typeof v === 'boolean') return 'System.Boolean';
  if (isDate(v)) return 'System.DateTime'; if (Array.isArray(v)) return 'System.Object[]'; if (isHash(v)) return 'System.Collections.Hashtable'; if (isSB(v)) return 'System.Management.Automation.ScriptBlock';
  return TYPE_NAMES[v._t] || (v._t ? v._t : 'System.Management.Automation.PSCustomObject');
}
PS.typeName = typeName;
const o = (t, props, extra) => Object.assign({ _t: t }, props, extra || {});
PS.o = o;

// ===================================================================== évaluation
function Scope(parent, vars) { this.p = parent; this.v = vars || {}; }
Scope.prototype.get = function (n) { const k = lc(n); if (k in this.v) return this.v[k]; return this.p ? this.p.get(n) : undefined; };
Scope.prototype.has = function (n) { const k = lc(n); return (k in this.v) || (this.p ? this.p.has(n) : false); };
Scope.prototype.set = function (n, val) { const k = lc(n); let s = this; while (s) { if (k in s.v && s.p) { s.v[k] = val; return; } if (!s.p) break; s = s.p; } if (this.p && k === '_') { this.v[k] = val; return; } s.v[k] = val; };

function E(ctx, node, scope) {
  switch (node.t) {
    case 'num': return node.v;
    case 'lit': return node.v;
    case 'str': return node.v;
    case 'estr': return node.parts.map(p => typeof p === 'string' ? p : toStr(E(ctx, p, scope))).join('');
    case 'var': {
      const n = lc(node.n).replace(/^(global|script):/, '');
      if (n === 'true') return true; if (n === 'false') return false; if (n === 'null') return null;
      if (n === 'env:username') return 'adm-quentin'; if (n === 'env:computername') return 'ADM-QL01'; if (n === 'env:userdomain') return 'AURORA';
      if (n === 'psversiontable') return o('Hash', { PSVersion: '7.5.4', PSEdition: 'Core', GitCommitId: '7.5.4', OS: 'Microsoft Windows 10.0.26100', Platform: 'Win32NT', PSCompatibleVersions: '{1.0, 2.0, 3.0, 4.0…}', PSRemotingProtocolVersion: '2.3', SerializationVersion: '1.1.0.1', WSManStackVersion: '3.0' }, { __h: true });
      if (n === '?') return ctx.lastOk !== false;
      if (n === 'error') return ctx.errors || [];
      if (!scope.has(n)) return null;
      return scope.get(n);
    }
    case 'paren': { const r = execStmt(ctx, node.e, scope); return r.length === 1 ? r[0] : r.length ? r : null; }
    case 'sub': { const r = execList(ctx, node.body, scope); return r.length === 1 ? r[0] : r.length ? r : null; }
    case 'arrsub': return execList(ctx, node.body, scope);
    case 'arr': return node.items.map(it => E(ctx, it, scope));
    case 'hash': { const h = { __h: true }; for (const [k, v] of node.pairs) { const r = execStmt(ctx, v, scope); h[k] = r.length === 1 ? r[0] : r.length ? r : null; } return h; }
    case 'sb': return { __sb: true, body: node.body, src: node.src };
    case 'range': { const a = +E(ctx, node.l, scope), b = +E(ctx, node.r, scope); const out = []; if (Math.abs(b - a) > 10000) throw perr('The range is too large.'); for (let i = a; a <= b ? i <= b : i >= b; a <= b ? i++ : i--) out.push(i); return out; }
    case 'member': return member(E(ctx, node.o, scope), node.n);
    case 'index': { const v = E(ctx, node.o, scope), i = E(ctx, node.i, scope); if (Array.isArray(v)) return v[i < 0 ? v.length + i : i] ?? null; if (isHash(v) || isObj(v)) return prop(v, i) ?? null; if (typeof v === 'string') return v[i] ?? null; return null; }
    case 'call': return call(ctx, E(ctx, node.o, scope), node.n, node.args.map(a => E(ctx, a, scope)));
    case 'static': return staticCall(ctx, node.type, node.n, node.args ? node.args.map(a => E(ctx, a, scope)) : null);
    case 'cast': return cast(ctx, node.type, E(ctx, node.e, scope));
    case 'un': { const v = E(ctx, node.e, scope); return node.op === 'not' ? !truthy(v) : -v; }
    case 'bin': return binop(ctx, node, scope);
    default: throw perr('Unexpected token in expression.');
  }
}
function member(v, n) {
  if (v == null) return null;
  const k = lc(n);
  if (Array.isArray(v)) { if (k === 'count' || k === 'length') return v.length; const out = []; for (const x of v) { const r = member(x, n); if (Array.isArray(r)) out.push(...r); else if (r !== null && r !== undefined) out.push(r); } return out.length ? out : null; }
  if (typeof v === 'string') { if (k === 'length') return v.length; return null; }
  if (isDate(v)) { const t = new Date(v.__d + (v.utc ? 0 : PARIS)); return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate(), hour: t.getUTCHours(), minute: t.getUTCMinutes(), date: mkDate(v.__d - (v.__d + PARIS) % D, v.utc), dayofweek: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][t.getUTCDay()], ticks: v.__d * 10000 }[k] ?? null; }
  if (isHash(v)) { if (k === 'count') return keys(v).length; if (k === 'keys') return keys(v); if (k === 'values') return keys(v).map(x => v[x]); }
  if (typeof v === 'object') { if (k === 'count' && getKey(v, 'count') === undefined) return 1; const r = prop(v, n); return r === undefined ? null : r; }
  return null;
}
PS.member = member;
function call(ctx, v, n, args) {
  const k = lc(n);
  if (isDate(v)) {
    const add = { adddays: D, addhours: H, addminutes: MIN, addseconds: 1000, addmonths: 30 * D }[k];
    if (add) return mkDate(v.__d + Math.round(+args[0] * add), v.utc);
    if (k === 'touniversaltime') return mkDate(v.__d, true); if (k === 'tolocaltime') return mkDate(v.__d, false);
    if (k === 'tostring') { if (args[0] === 'o' || args[0] === 's') return new Date(v.__d).toISOString().slice(0, 19); if (args[0] === 'yyyy-MM-dd') return new Date(v.__d + PARIS).toISOString().slice(0, 10); return fmtDate(v); }
  }
  if (typeof v === 'string') {
    if (k === 'toupper' || k === 'toupperinvariant') return v.toUpperCase(); if (k === 'tolower' || k === 'tolowerinvariant') return v.toLowerCase(); if (k === 'trim') return v.trim();
    if (k === 'split') return v.split(args[0] == null ? ' ' : String(args[0])); if (k === 'replace') return v.split(String(args[0])).join(String(args[1] ?? ''));
    if (k === 'startswith') return v.toLowerCase().startsWith(String(args[0]).toLowerCase()) && v.startsWith(String(args[0])) || v.startsWith(String(args[0]));
    if (k === 'endswith') return v.endsWith(String(args[0])); if (k === 'contains') return v.includes(String(args[0]));
    if (k === 'substring') return v.substr(+args[0], args[1] == null ? undefined : +args[1]); if (k === 'tostring') return v; if (k === 'indexof') return v.indexOf(String(args[0]));
  }
  if (Array.isArray(v)) { if (k === 'contains') return v.some(x => x === args[0] || lc(toStr(x)) === lc(toStr(args[0]))); if (k === 'indexof') return v.indexOf(args[0]); }
  if (typeof v === 'number' && k === 'tostring') return String(v);
  if (isHash(v)) { if (k === 'containskey') return getKey(v, args[0]) !== undefined; if (k === 'add') { v[args[0]] = args[1]; return undefined; } }
  if (v && typeof v === 'object' && k === 'tostring') return toStr(v);
  throw perr(`Method invocation failed because [${typeName(v)}] does not contain a method named '${n}'.`, { cmd: 'InvalidOperation' });
}
function staticCall(ctx, type, n, args) {
  const t = lc(type), k = lc(n);
  if ((t === 'datetime' || t === 'system.datetime') && k === 'now') return mkDate(ctx.L.now);
  if ((t === 'datetime' || t === 'system.datetime') && k === 'utcnow') return mkDate(ctx.L.now, true);
  if (t === 'guid' && k === 'newguid') return X.util.gid('guid' + ctx.L.seq + Math.random());
  if (t === 'math' && k === 'round') return Math.round(+args[0] * 10 ** (+args[1] || 0)) / 10 ** (+args[1] || 0);
  if (t === 'string' && k === 'isnullorempty') return args[0] == null || args[0] === '';
  throw perr(`Method invocation failed because [${type}] does not contain a method named '${n}'.`, { cmd: 'InvalidOperation' });
}
function cast(ctx, type, v) {
  const t = lc(type).replace(/^system\./, '');
  if (t === 'int' || t === 'int32' || t === 'long' || t === 'double') { const n = Number(v); if (Number.isNaN(n)) throw perr(`Cannot convert value "${toStr(v)}" to type "System.Int32". Error: "Input string was not in a correct format."`); return t === 'double' ? n : Math.round(n); }
  if (t === 'string') return toStr(v);
  if (t === 'bool' || t === 'boolean') return truthy(v);
  if (t === 'datetime') return mkDate(parseDate(v, ctx.L));
  if (t === 'array' || t === 'object[]' || t === 'string[]') return Array.isArray(v) ? v : v == null ? [] : [v];
  if (t === 'pscustomobject') { if (isHash(v)) { const r = { _t: 'Selected' }; keys(v).forEach(k => { r[k] = v[k]; }); return r; } return v; }
  if (t === 'guid') { if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(toStr(v))) throw perr(`Cannot convert value "${toStr(v)}" to type "System.Guid". Error: "Guid should contain 32 digits with 4 dashes (xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx)."`); return lc(toStr(v)); }
  return v;
}
const likeRe = (p, cs) => new RegExp('^' + String(p).replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.').replace(/\[([^\]]*)\]/g, '[$1]') + '$', cs ? '' : 'i');
function cmpEq(a, b, cs) {
  if (a == null || b == null) return a == b;
  if (typeof a === 'boolean') return a === truthy(b);
  if (typeof a === 'number') return a === Number(b);
  if (isDate(a)) return a.__d === parseDate(b);
  return cs ? toStr(a) === toStr(b) : lc(toStr(a)) === lc(toStr(b));
}
function cmpOrd(a, b) { if (isDate(a)) return a.__d - parseDate(b); if (typeof a === 'number') return a - Number(b); const x = lc(toStr(a)), y = lc(toStr(b)); return x < y ? -1 : x > y ? 1 : 0; }
function binop(ctx, node, scope) {
  const op = node.op;
  if (op === 'and') return truthy(E(ctx, node.l, scope)) && truthy(E(ctx, node.r, scope));
  if (op === 'or') return truthy(E(ctx, node.l, scope)) || truthy(E(ctx, node.r, scope));
  const a = E(ctx, node.l, scope), b = E(ctx, node.r, scope), cs = node.cs;
  const filt = f => Array.isArray(a) ? a.filter(x => f(x)) : f(a);
  switch (op) {
    case 'eq': return filt(x => cmpEq(x, b, cs));
    case 'ne': return filt(x => !cmpEq(x, b, cs));
    case 'gt': return filt(x => cmpOrd(x, b) > 0); case 'ge': return filt(x => cmpOrd(x, b) >= 0);
    case 'lt': return filt(x => cmpOrd(x, b) < 0); case 'le': return filt(x => cmpOrd(x, b) <= 0);
    case 'like': return filt(x => likeRe(b, cs).test(toStr(x))); case 'notlike': return filt(x => !likeRe(b, cs).test(toStr(x)));
    case 'match': { if (Array.isArray(a)) return a.filter(x => new RegExp(toStr(b), cs ? '' : 'i').test(toStr(x))); const m = new RegExp(toStr(b), cs ? '' : 'i').exec(toStr(a)); if (m) scope.set('matches', Object.assign({ __h: true }, m.reduce((acc, x, i) => (acc[i] = x, acc), {}))); return !!m; }
    case 'notmatch': return filt(x => !new RegExp(toStr(b), cs ? '' : 'i').test(toStr(x)));
    case 'contains': return (Array.isArray(a) ? a : [a]).some(x => cmpEq(x, b, cs)); case 'notcontains': return !(Array.isArray(a) ? a : [a]).some(x => cmpEq(x, b, cs));
    case 'in': return (Array.isArray(b) ? b : [b]).some(x => cmpEq(a, x, cs)); case 'notin': return !(Array.isArray(b) ? b : [b]).some(x => cmpEq(a, x, cs));
    case 'replace': { const [pat, rep] = Array.isArray(b) ? b : [b, '']; return toStr(a).replace(new RegExp(toStr(pat), cs ? 'g' : 'gi'), toStr(rep).replace(/\$(\d)/g, '$$$1')); }
    case 'split': return toStr(a).split(new RegExp(toStr(b)));
    case 'join': return (Array.isArray(a) ? a : [a]).map(toStr).join(toStr(b));
    case 'is': return lc(typeName(a)).endsWith(lc(toStr(b)).replace(/^\[|\]$/g, ''));
    case '+': if (Array.isArray(a)) return a.concat(Array.isArray(b) ? b : [b]); if (isDate(a)) return a; if (typeof a === 'number' && typeof b === 'number') return a + b; if (typeof a === 'number') return a + Number(b); return toStr(a) + toStr(b);
    case '-': return Number(a) - Number(b); case '*': return typeof a === 'string' ? a.repeat(+b) : Number(a) * Number(b); case '/': return Number(a) / Number(b); case '%': return Number(a) % Number(b);
    default: throw perr(`The operator '-${op}' is not supported in this simulation.`);
  }
}
// ---------- instructions
function execList(ctx, list, scope) { const out = []; for (const st of list) { const r = execStmt(ctx, st, scope); for (const x of r) out.push(x); } return out; }
function execStmt(ctx, st, scope) {
  if (st.t === 'assign') {
    let v;
    if (st.val.t === 'pipe' && st.val.els.length === 1 && st.val.els[0].t === 'expr') v = E(ctx, st.val.els[0].e, scope);
    else { const r = execStmt(ctx, st.val, scope); v = r.length === 1 ? r[0] : r.length ? r : null; }
    if (st.path.length) { let t = scope.get(st.v); for (let i = 0; i < st.path.length - 1; i++) t = member(t, st.path[i]); if (t && typeof t === 'object') { const k = getKey(t, st.path[st.path.length - 1]) || st.path[st.path.length - 1]; t[k] = v; } return []; }
    if (st.op === '+=') { const cur = scope.get(st.v); v = Array.isArray(cur) ? cur.concat(Array.isArray(v) ? v : [v]) : typeof cur === 'number' ? cur + Number(v) : cur == null ? v : toStr(cur) + toStr(v); }
    if (st.op === '-=') v = Number(scope.get(st.v)) - Number(v);
    if (['true', 'false', 'null', '_'].includes(lc(st.v))) throw perr(`Cannot overwrite variable ${st.v} because it is read-only or constant.`);
    scope.set(st.v, v); return [];
  }
  if (st.t === 'foreach') {
    const coll = execStmt(ctx, st.coll, scope); const out = []; const items = coll.length === 1 && Array.isArray(coll[0]) ? coll[0] : coll;
    for (const it of items) { scope.set(st.v, it); const r = execList(ctx, st.body, scope); out.push(...r); }
    return out;
  }
  if (st.t === 'if') { for (const [c, body] of st.branches) { const r = execStmt(ctx, c, scope); if (truthy(r.length === 1 ? r[0] : r)) return execList(ctx, body, scope); } return st.els ? execList(ctx, st.els, scope) : []; }
  if (st.t === 'pipe') return runPipe(ctx, st, scope);
  return [];
}
const flat1 = v => Array.isArray(v) ? v : v == null ? [] : [v];
function runPipe(ctx, st, scope) {
  let input = null;
  for (let i = 0; i < st.els.length; i++) {
    const el = st.els[i];
    if (el.t === 'expr') { const v = E(ctx, el.e, scope); input = Array.isArray(v) ? v.slice() : v == null ? (el.e.t === 'var' || el.e.t === 'paren' ? [] : [v]) : [v]; continue; }
    input = invoke(ctx, el, scope, input, i === st.els.length - 1);
  }
  return input || [];
}
PS.runPipe = runPipe;
PS.execStmtExt = execStmt;
PS.Ebin = (ctx, node) => binop(ctx, node, new Scope(null, {}));

// ===================================================================== liaison des paramètres
const ALIASES = { '?': 'Where-Object', where: 'Where-Object', '%': 'ForEach-Object', foreach: 'ForEach-Object', select: 'Select-Object', sort: 'Sort-Object', ft: 'Format-Table', fl: 'Format-List', measure: 'Measure-Object', group: 'Group-Object', cls: 'Clear-Host', clear: 'Clear-Host', echo: 'Write-Output', write: 'Write-Output', gcm: 'Get-Command', gm: 'Get-Member', h: 'Get-History', history: 'Get-History', ipmo: 'Import-Module', gmo: 'Get-Module', man: 'Get-Help', help: 'Get-Help', epcsv: 'Export-Csv', dir: 'Get-ChildItem', ls: 'Get-ChildItem', gci: 'Get-ChildItem', pwd: 'Get-Location', gl: 'Get-Location', sleep: 'Start-Sleep', gv: 'Get-Variable', ogv: 'Out-GridView' };
PS.ALIASES = ALIASES;
const C = PS.C = {}; // registre : nom → { mod, p: { Nom: 'v'|'s'|'a'|'sb'|'d'|'n'|'b' }, pos: [...], mand: [...], run(ctx, a, input, scope), syn, ex, conn }
function bind(ctx, def, name, node, scope) {
  const a = { _pos: [] }; const pnames = Object.keys(def.p || {});
  const common = ['Verbose', 'Debug', 'ErrorAction', 'WarningAction', 'InformationAction', 'ErrorVariable', 'OutVariable', 'WhatIf', 'Confirm'];
  for (let i = 0; i < node.args.length; i++) {
    const g = node.args[i];
    if (g.p == null) { a._pos.push(E(ctx, g.v, scope)); continue; }
    const want = lc(g.p);
    let hit = pnames.filter(p => lc(p) === want);
    if (!hit.length) hit = pnames.filter(p => lc(p).startsWith(want));
    if (!hit.length) { const al = def.al && Object.keys(def.al).find(k => lc(k) === want); if (al) hit = [def.al[al]]; }
    if (!hit.length) { const cm = common.find(c => lc(c) === want || lc(c).startsWith(want) && want.length > 2); if (cm) { if (cm !== 'Confirm' && cm !== 'WhatIf' && cm !== 'Verbose' && cm !== 'Debug' && !g.colon) i++; a['_' + cm] = g.colon ? E(ctx, g.v, scope) : true; continue; } throw perr(`A parameter cannot be found that matches parameter name '${g.p}'.`, { cmd: name }); }
    if (hit.length > 1) throw perr(`Parameter cannot be processed because the parameter name '${g.p}' is ambiguous. Possible matches include: ${hit.map(h => '-' + h).join(' ')}.`, { cmd: name });
    const pn = hit[0], kind = def.p[pn];
    if (pn in a) throw perr(`Cannot bind parameter because parameter '${pn}' is specified more than once. To provide multiple values to parameters that can accept multiple values, use the array syntax. For example, "-parameter value1,value2,value3".`, { cmd: name });
    if (kind === 's') { a[pn] = g.colon ? truthy(E(ctx, g.v, scope)) : true; continue; }
    if (g.colon) { a[pn] = E(ctx, g.v, scope); continue; }
    const nx = node.args[i + 1];
    if (!nx || nx.p != null) throw perr(`Missing an argument for parameter '${pn}'. Specify a parameter of type '${{ v: 'System.String', a: 'System.String[]', n: 'System.Int32', d: 'System.DateTime', b: 'System.Boolean', sb: 'System.Management.Automation.ScriptBlock', h: 'System.Collections.Hashtable', o: 'System.Object' }[kind] || 'System.String'}' and try again.`, { cmd: name });
    a[pn] = E(ctx, nx.v, scope); i++;
  }
  // positionnels
  const free = (def.pos || []).filter(p => !(p in a));
  a._pos.forEach((v, i) => { if (free[i]) a[free[i]] = v; else if (!def.rest) throw perr(`A positional parameter cannot be found that accepts argument '${toStr(v)}'.`, { cmd: name }); });
  // conversions
  for (const pn of pnames) {
    if (!(pn in a)) continue; const kind = def.p[pn]; let v = a[pn];
    if (kind === 'n') { const n = Number(Array.isArray(v) ? v[0] : v); if (Number.isNaN(n) && lc(v) !== 'unlimited') throw perr(`Cannot bind parameter '${pn}'. Cannot convert value "${toStr(v)}" to type "System.Int32". Error: "Input string was not in a correct format."`, { cmd: name }); a[pn] = lc(v) === 'unlimited' ? 'Unlimited' : n; }
    else if (kind === 'b') { if (typeof v === 'string' && !/^(true|false|\$true|\$false|0|1)$/i.test(v)) throw perr(`Cannot process argument transformation on parameter '${pn}'. Cannot convert value "System.String" to type "System.Boolean". Boolean parameters accept only Boolean values and numbers, such as $True, $False, 1 or 0.`, { cmd: name }); a[pn] = typeof v === 'string' ? /^(\$?true|1)$/i.test(v) : truthy(v); }
    else if (kind === 'd') a[pn] = parseDate(v, ctx.L);
    else if (kind === 'a') a[pn] = flat1(v).flatMap(x => typeof x === 'string' && def.split && def.split.includes(pn) ? x.split(',').map(s => s.trim()).filter(Boolean) : [x]);
    else if (kind === 'v' && Array.isArray(v) && v.length === 1) a[pn] = v[0];
  }
  return a;
}
function invoke(ctx, node, scope, input, last) {
  let name = node.name; const al = ALIASES[lc(name)]; if (al) name = al;
  const key = Object.keys(C).find(k => lc(k) === lc(name));
  if (!key) {
    if (/\.(ps1|exe|cmd)$/i.test(name) || /^[a-z]:\\/i.test(name)) throw perr(`The term '${node.name}' is not recognized as a name of a cmdlet, function, script file, or executable program.\nCheck the spelling of the name, or if a path was included, verify that the path is correct and try again.`, { cmd: node.name });
    const retired = /^(Get|Set|New|Remove|Connect)-Msol|^(Get|Set|New|Connect|Remove)-AzureAD/i.test(name);
    throw perr(`The term '${node.name}' is not recognized as a name of a cmdlet, function, script file, or executable program.\nCheck the spelling of the name, or if a path was included, verify that the path is correct and try again.` + (retired ? '\n[Simulation] Les modules MSOnline et AzureAD sont retirés depuis 2025 : utilise Microsoft Graph PowerShell (Get-MgUser, Set-MgUserLicense…).' : ''), { cmd: node.name });
  }
  const def = C[key];
  if (def.conn && !connected(ctx, def.conn)) {
    if (def.conn === 'exo' || def.conn === 'ipps') {
      if (!def.exoV2) throw perr(`The term '${node.name}' is not recognized as a name of a cmdlet, function, script file, or executable program.\nCheck the spelling of the name, or if a path was included, verify that the path is correct and try again.` + (def.conn === 'ipps' ? '\n[Simulation] Cette cmdlet appartient au module Security & Compliance : Connect-IPPSSession d\'abord.' : '\n[Simulation] Les cmdlets Exchange Online sont chargées par Connect-ExchangeOnline.'), { cmd: node.name });
      throw perr('No active Exchange Online session found. Please run Connect-ExchangeOnline before running other cmdlets.', { cmd: key });
    }
    if (def.conn === 'graph') throw perr('Authentication needed. Please call Connect-MgGraph.', { cmd: key });
    if (def.conn === 'spo') throw perr('No connection available. Use Connect-SPOService before running this CmdLet.', { cmd: key });
    if (def.conn === 'teams') throw perr('You must call the Connect-MicrosoftTeams cmdlet before calling any other cmdlets.', { cmd: key });
  }
  const a = bind(ctx, def, key, node, scope);
  if (def.pipeParam && input && input.length && !(def.pipeParam in a)) { a[def.pipeParam] = input.length === 1 ? input[0] : input; }
  for (const m of def.mand || []) if (!(m in a)) {
    const missing = def.mand.filter(x => !(x in a));
    throw perr(`Cannot process command because of one or more missing mandatory parameters: ${missing.join(' ')}.`, { cmd: key });
  }
  ctx.cur = key;
  const r = def.run(ctx, a, input || [], scope, last);
  return r == null ? [] : Array.isArray(r) && !r._single ? r : [r];
}
function connected(ctx, c) { const ps = ctx.L.ps; if (c === 'graph') return !!(ps.graph); return !!ps[c]; }
PS.connected = connected;

// ===================================================================== mise en forme
const VIEWS = {}; // type → { table: [colonnes] } | { list: [props] }
PS.VIEWS = VIEWS;
const cell = v => {
  if (v == null) return '';
  if (typeof v === 'boolean') return v ? 'True' : 'False';
  if (isDate(v)) return fmtDate(v);
  if (Array.isArray(v)) { if (!v.length) return '{}'; return '{' + v.map(x => x && typeof x === 'object' && !isDate(x) ? (x._str || typeName(x)) : cell(x)).join(', ') + '}'; }
  if (isHash(v)) return 'System.Collections.Hashtable';
  if (typeof v === 'object') return v._str || typeName(v);
  return String(v);
};
PS.cell = cell;
function colsOf(list) { const t = list[0]; const v = t && VIEWS[t._t]; if (v && v.table) return v.table; if (v && v.list) return null; const ks = keys(t); return ks.length <= 4 ? ks : null; }
function fmtTable(list, cols, o2 = {}) {
  const W = o2.auto ? 220 : 160;
  const val = (x, c) => typeof c === 'object' ? c.f(x) : x[c] !== undefined ? x[c] : member(x, c);
  const head = cols.map(c => typeof c === 'object' ? c.h : c);
  const rows = list.map(x => cols.map(c => cell(val(x, c)).replace(/\n/g, ' ')));
  const num = cols.map((c, i) => rows.length && rows.every(r => r[i] === '' || /^-?[\d.,]+$/.test(r[i])) && list.some(x => typeof val(x, c) === 'number'));
  let w = head.map((h, i) => Math.max(h.length, ...rows.map(r => r[i].length)));
  const cap = Math.max(12, Math.floor(W / Math.max(1, cols.length)));
  if (w.reduce((a, b) => a + b + 1, 0) > W) w = w.map((x, i) => i === w.length - 1 ? Math.min(x, 60) : Math.min(x, cap));
  const fit = (s, n) => s.length > n ? s.slice(0, Math.max(1, n - 1)) + '…' : s;
  const line = (cells) => cells.map((s, i) => { const t = fit(s, w[i]); return num[i] ? t.padStart(w[i]) : i === cells.length - 1 ? t : t.padEnd(w[i]); }).join(' ').replace(/\s+$/, '');
  const out = ['', line(head), line(head.map((h, i) => '-'.repeat(Math.min(h.length, w[i])).padEnd(0))), ...rows.map(line), ''];
  out[2] = head.map((h, i) => { const d = '-'.repeat(Math.min(h.length, w[i])); return num[i] ? d.padStart(w[i]) : i === head.length - 1 ? d : d.padEnd(w[i]); }).join(' ');
  return out.join('\n');
}
function fmtList(list, props) {
  const blocks = list.map(x => {
    const ps2 = props || (VIEWS[x._t] && VIEWS[x._t].list) || keys(x);
    const names = ps2.map(p => typeof p === 'object' ? p.h : (getKey(x, p) || p));
    const w = Math.max(...names.map(n => n.length));
    return names.map((n, i) => { const p = ps2[i]; const v = typeof p === 'object' ? p.f(x) : member(x, p); let s = cell(v); if (isObj(v) && !v._t) s = '@{' + keys(v).map(k => `${k}=${cell(v[k])}`).join('; ') + '}'; return `${n.padEnd(w)} : ${s.replace(/\n/g, '\n' + ' '.repeat(w + 3))}`; }).join('\n');
  });
  return '\n' + blocks.join('\n\n') + '\n';
}
function render(vals) {
  const out = []; let i = 0;
  while (i < vals.length) {
    const v = vals[i];
    if (v && v.__fmt) { out.push(v.text); i++; continue; }
    if (v == null) { i++; continue; }
    if (typeof v !== 'object' || isDate(v)) { out.push(isDate(v) ? '\n' + fmtDate(v, true) + '\n' : toStr(v)); i++; continue; }
    if (isHash(v)) { const ks = keys(v); const w = Math.max(4, ...ks.map(k => k.length)); out.push(['', 'Name'.padEnd(w) + ' Value', '----'.padEnd(w) + ' -----', ...ks.map(k => k.padEnd(w) + ' ' + cell(v[k])), ''].join('\n')); i++; continue; }
    if (Array.isArray(v)) { out.push(render(v)); i++; continue; }
    if (isSB(v)) { out.push(v.src); i++; continue; }
    let j = i; while (j < vals.length && vals[j] && typeof vals[j] === 'object' && vals[j]._t === v._t && !Array.isArray(vals[j]) && !isDate(vals[j]) && !vals[j].__fmt) j++;
    const grp = vals.slice(i, j); const cols = colsOf(grp);
    if (v._t === 'Selected') { const ks = keys(v); out.push(ks.length <= 4 ? fmtTable(grp, ks) : fmtList(grp, ks)); }
    else out.push(cols ? fmtTable(grp, cols) : fmtList(grp));
    i = j;
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}
PS.render = render;
PS.fmtTable = fmtTable; PS.fmtList = fmtList;

// ===================================================================== session et exécution
PS.session = (L, name) => { L.ps = L.ps || {}; L.ps.vars = L.ps.vars || {}; L.ps.hist = L.ps.hist || []; return { L, name, noHelpKey: true }; };
PS.prompt = () => 'PS C:\\Users\\adm-quentin> ';
function fmtErr(e, line, L) {
  if (e.kind === 'parse') {
    const col = e.col || 0, len = Math.max(1, Math.min(e.len || 1, line.length - col || 1));
    return `ParserError: \nLine |\n   1 |  ${line}\n     |  ${' '.repeat(col)}${'~'.repeat(len)}\n     | ${e.message}`;
  }
  const c = e.cmd || 'Error';
  if (e.kind === 'graph') return `${c}: ${e.message}\n\nStatus: ${e.extra.status}\nErrorCode: ${e.extra.code}\nDate: ${new Date(L ? L.now : e.extra.at).toISOString().slice(0, 19)}\n`;
  if (e.kind === 'exo') return `Write-ErrorMessage: ${e.extra && e.extra.id ? e.extra.id : ''}|${e.extra && e.extra.cls ? e.extra.cls : ''}|${e.message}`;
  return `${c}: ${e.message}`;
}
PS.exec = function (S, line) {
  const L = S.L; const src = String(line || '');
  if (!src.trim()) return { out: '' };
  L.ps.hist.push(src); if (L.ps.hist.length > 200) L.ps.hist.shift();
  const ctx = { L, S, clear: false, extra: [], errors: [] };
  let ast;
  try { ast = PS.parse(src); } catch (e) { if (e instanceof PSErr) return { out: fmtErr(e, src) }; return { out: 'ParserError: ' + e.message }; }
  const scope = new Scope(null, L.ps.vars);
  const outs = [];
  for (const st of ast) {
    try {
      const r = execStmt(ctx, st, scope);
      if (ctx.extra.length) { outs.push(...ctx.extra.splice(0)); }
      if (r.length) outs.push(render(r));
      ctx.lastOk = true;
    } catch (e) {
      if (ctx.extra.length) outs.push(...ctx.extra.splice(0));
      if (e instanceof PSErr) { outs.push(fmtErr(e, src, L)); ctx.lastOk = false; continue; }
      console.error(e); outs.push(`${ctx.cur || 'Error'}: ${e.message}`); ctx.lastOk = false;
    }
  }
  // variables persistées (copie sérialisable)
  try { L.ps.vars = JSON.parse(JSON.stringify(scope.v, (k, v) => v === undefined ? null : v)); } catch (e) { /* */ }
  const out = outs.join('\n').replace(/^\n{2,}/, '\n').replace(/\n{2,}$/, '\n');
  return ctx.clear ? { clear: true, out } : { out };
};
PS.classify = t => /^(\S+_\w+|[A-Z][\w-]+-[A-Za-z]\w*|ParserError|Write-ErrorMessage|InvalidOperation): /.test(t) || /^(ParserError|Line \||\s+\d+ \||\s+\| )/.test(t) || /^(Status: [45]|ErrorCode: )/.test(t) ? 'err'
  : /^(WARNING|AVERTISSEMENT) ?: /.test(t) ? 'log' : /^\[Simulation\]/.test(t) ? 'dbg' : /^-{3,}( -+)*$/.test(t.trim()) && t.trim().length < 200 ? '' : '';
// ---------- complétion
const ENUMS = {
  sharingcapability: ['Disabled', 'ExistingExternalUserSharingOnly', 'ExternalUserSharingOnly', 'ExternalUserAndGuestSharing'], onedrivesharingcapability: ['Disabled', 'ExistingExternalUserSharingOnly', 'ExternalUserSharingOnly', 'ExternalUserAndGuestSharing'],
  defaultsharinglinktype: ['None', 'Direct', 'Internal', 'AnonymousAccess'], defaultlinkpermission: ['None', 'View', 'Edit'], sharingdomainrestrictionmode: ['None', 'AllowList', 'BlockList'],
  conditionalaccesspolicy: ['AllowFullAccess', 'AllowLimitedAccess', 'BlockAccess'], accessrights: ['FullAccess', 'SendAs', 'ReadPermission', 'ChangeOwner', 'ChangePermission', 'DeleteItem'], inheritancetype: ['All', 'None', 'Children', 'Descendents', 'SelfAndChildren'],
  autoforwardingmode: ['Automatic', 'On', 'Off'], tlssettings: ['EncryptionOnly', 'CertificateValidation', 'DomainValidation'], connectortype: ['Partner', 'OnPremises'], membershiptype: ['Standard', 'Private', 'Shared'], visibility: ['Private', 'Public'],
  role: ['Member', 'Owner'], autoadmittedusers: X.MEETING_ENUMS.AutoAdmittedUsers, retentioncomplianceaction: ['Keep', 'Delete', 'KeepAndDelete'], retentionaction: ['Keep', 'Delete', 'KeepAndDelete'], retentiontype: ['CreationAgeInDays', 'ModificationAgeInDays', 'TaggedAgeInDays', 'EventAgeInDays'],
  expirationdateoption: ['CreationAgeInDays', 'ModificationAgeInDays'], type: ['Regular', 'Shared', 'Room', 'Equipment'], recipienttypedetails: ['UserMailbox', 'SharedMailbox', 'RoomMailbox', 'EquipmentMailbox'], status: ['Delivered', 'Failed', 'Pending', 'Quarantined', 'FilteredAsSpam', 'Expanded', 'GettingStatus'],
  managedgrouptypes: ['All', 'Selected', 'None'], template: ['STS#3', 'SITEPAGEPUBLISHING#0', 'STS#0'], lockstate: ['Unlock', 'NoAccess', 'ReadOnly', 'NoAdditions'], propertysets: ['All', 'Minimum', 'Delivery', 'Audit', 'Moderation', 'Quota', 'Retention', 'SoftDelete', 'StatisticsSeed', 'Policy', 'Resource', 'Archive', 'Custom', 'Addresslist'],
  recordtype: ['SharePointFileOperation', 'ExchangeItem', 'ExchangeAdmin', 'AzureActiveDirectoryStsLogon', 'MicrosoftTeams'], resultsize: ['Unlimited'], policytype: ['TeamsMeetingPolicy', 'TeamsMessagingPolicy', 'TeamsCallingPolicy'],
};
PS.complete = function (S, line) {
  const m = /^(.*?)(\S*)$/.exec(line); const before = m[1], tok = m[2];
  const seg = before.split(/[|;]/).pop();
  const words = seg.trim().split(/\s+/).filter(Boolean);
  const names = Object.keys(C).concat(Object.keys(ALIASES).filter(a => a.length > 2));
  if (!words.length || /^[|;]\s*$/.test(seg)) {
    if (!tok) return null; const hits = names.filter(n => lc(n).startsWith(lc(tok))).sort(); return hits.length ? before + hits[0] + ' ' : null;
  }
  const cmdName = ALIASES[lc(words[0])] || words[0]; const def = C[Object.keys(C).find(k => lc(k) === lc(cmdName))];
  if (tok.startsWith('-') && def) { const want = lc(tok.slice(1)); const hits = Object.keys(def.p || {}).filter(p => lc(p).startsWith(want)).sort(); return hits.length ? before + '-' + hits[0] + ' ' : null; }
  const prev = words[words.length - 1]; if (prev && prev.startsWith('-')) {
    const en = ENUMS[lc(prev.slice(1))]; if (en) { const hits = en.filter(x => lc(x).startsWith(lc(tok))); return hits.length ? before + hits[0] + ' ' : null; }
    if (/identity|user|userid|trustee|owner|mailbox|loginname/i.test(prev)) { const L = S.L; const hits = L.users.filter(u => !u._g && lc(u.upn).startsWith(lc(tok))).map(u => u.upn); return hits.length && tok ? before + hits[0] + ' ' : null; }
  }
  return null;
};
PS.help = () => '';

// ===================================================================== cmdlets — outils communs
const { o: O, prop: P2, toStr: S2, cell: CELL } = PS;
const def = (name, d) => { C[name] = d; };
const arr = v => v == null ? [] : Array.isArray(v) ? v : [v];
const isSb = v => v && typeof v === 'object' && v.__sb;
const runSb = (ctx, sb, scope, it) => { const sc = new (scope.constructor)(scope, { _: it }); const r = []; for (const st of sb.body) r.push(...PS.execStmtExt(ctx, st, sc)); return r; };
const gerr = (msg, status, code, cmd) => new PSErr(msg, { kind: 'graph', cmd, extra: { status: status || '400 (BadRequest)', code: code || 'Request_BadRequest', at: Date.now() } });
const xerr = (msg, cls, id) => new PSErr(msg, { kind: 'exo', extra: { cls: cls || '', id: id || '' } });
const wrapX = (fn, cls) => { try { return fn(); } catch (e) { if (e instanceof PSErr) throw e; const nf = e.code === 'ManagementObjectNotFoundException'; throw xerr(e.message, nf ? 'Microsoft.Exchange.Configuration.Tasks.ManagementObjectNotFoundException' : (cls || 'Microsoft.Exchange.Management.Tasks.ValidationException'), nf ? 'Ex6F9304' : 'ExB10C7F'); } };
const wrapG = (fn, cmd) => { try { return fn(); } catch (e) { if (e instanceof PSErr) throw e; const nf = /does not exist|not present/.test(e.message); throw gerr(e.message, nf ? '404 (NotFound)' : '400 (BadRequest)', nf ? 'Request_ResourceNotFound' : 'Request_BadRequest', cmd); } };
const wrapS = (fn, cmd) => { try { return fn(); } catch (e) { if (e instanceof PSErr) throw e; throw new PSErr(e.message, { cmd }); } };
const yes = v => v === true || /^\$?true$/i.test(String(v));
const ms2 = (L, t) => PS.mkDate(t);
const sel = (list, n) => n == null || lc(n) === 'unlimited' ? list : list.slice(0, +n);

// ===================================================================== outils PowerShell
def('Get-Date', { mod: 'Microsoft.PowerShell.Utility', p: { Date: 'v', Format: 'v', UFormat: 'v', AsUTC: 's' }, pos: ['Date'], syn: 'Get-Date [[-Date] <DateTime>] [-Format <String>]', ex: ['Get-Date', '(Get-Date).AddDays(-2)', 'Get-Date -Format "yyyy-MM-dd"'],
  run(ctx, a) { const t = a.Date != null ? PS.parseDate(a.Date, ctx.L) : ctx.L.now; if (a.Format) { const d = new Date(t + 3600000); const p2 = n => String(n).padStart(2, '0'); return S2(a.Format).replace('yyyy', d.getUTCFullYear()).replace('MM', p2(d.getUTCMonth() + 1)).replace('dd', p2(d.getUTCDate())).replace('HH', p2(d.getUTCHours())).replace('mm', p2(d.getUTCMinutes())).replace('ss', p2(d.getUTCSeconds())); } return PS.mkDate(t, !!a.AsUTC); } });
def('Write-Host', { mod: 'Microsoft.PowerShell.Utility', p: { Object: 'o', ForegroundColor: 'v', BackgroundColor: 'v', NoNewline: 's', Separator: 'v' }, pos: ['Object'], rest: true, run(ctx, a) { const parts = [a.Object].concat(a._pos.slice(1)).filter(x => x !== undefined); ctx.extra.push(parts.map(S2).join(' ')); return null; } });
def('Write-Output', { mod: 'Microsoft.PowerShell.Utility', p: { InputObject: 'o' }, pos: ['InputObject'], rest: true, run(ctx, a, input) { if (a.InputObject === undefined) return input; return [a.InputObject].concat(a._pos.slice(1)).flatMap(x => Array.isArray(x) ? x : [x]); } });
def('Clear-Host', { mod: 'Microsoft.PowerShell.Core', p: {}, run(ctx) { ctx.clear = true; return null; } });
def('Start-Sleep', { mod: 'Microsoft.PowerShell.Utility', p: { Seconds: 'n', Milliseconds: 'n' }, pos: ['Seconds'], run(ctx, a) { if (a.Seconds) ctx.L.now += Math.min(+a.Seconds, 600) * 1000; return null; } });
def('Get-Location', { mod: 'Microsoft.PowerShell.Management', p: {}, run() { return O('Selected', { Path: 'C:\\Users\\adm-quentin' }); } });
def('Get-ChildItem', { mod: 'Microsoft.PowerShell.Management', p: { Path: 'v' }, pos: ['Path'], run(ctx) { const f = Object.keys(ctx.L.ps.files || {}); return '\n    Directory: C:\\Users\\adm-quentin\n\nMode                 LastWriteTime         Length Name\n----                 -------------         ------ ----\nd-r--          14/12/2026    08:02                Desktop\nd-r--          14/12/2026    08:02                Documents\nd-r--          14/12/2026    08:02                Downloads\n' + f.map(n => `-a---          14/12/2026    09:30   ${String(ctx.L.ps.files[n].length).padStart(12)} ${n}`).join('\n') + '\n'; } });
def('Out-GridView', { mod: 'Microsoft.PowerShell.Utility', p: { Title: 'v', PassThru: 's' }, run() { throw new PSErr('[Simulation] Out-GridView ouvre une fenêtre graphique, indisponible dans ce terminal : utilise Format-Table ou Export-Csv.', { cmd: 'Out-GridView' }); } });
def('Out-String', { mod: 'Microsoft.PowerShell.Utility', p: { Width: 'n', Stream: 's' }, run(ctx, a, input) { return PS.render(input); } });
def('Out-Host', { mod: 'Microsoft.PowerShell.Core', p: { Paging: 's' }, run(ctx, a, input) { return input; } });
def('Export-Csv', { mod: 'Microsoft.PowerShell.Utility', p: { Path: 'v', NoTypeInformation: 's', Encoding: 'v', Delimiter: 'v', UseCulture: 's', Append: 's' }, pos: ['Path'], mand: ['Path'], syn: 'Export-Csv [-Path] <String> [-NoTypeInformation] [-Delimiter <Char>] [-Encoding <Encoding>]', ex: ['Get-MgUser -All | Select-Object DisplayName,UserPrincipalName | Export-Csv .\\utilisateurs.csv -NoTypeInformation -Encoding utf8'],
  run(ctx, a, input) { const del = a.UseCulture ? ';' : a.Delimiter ? S2(a.Delimiter) : ','; const rows = input.filter(x => x && typeof x === 'object'); const ks = rows.length ? Object.keys(rows[0]).filter(k => k[0] !== '_') : []; const q = v => '"' + CELL(v).replace(/"/g, '""') + '"'; const text = [ks.map(q).join(del)].concat(rows.map(r => ks.map(k => q(r[k])).join(del))).join('\n'); const p = S2(a.Path).replace(/^\.\\/, ''); ctx.L.ps.files = ctx.L.ps.files || {}; ctx.L.ps.files[p] = text; X.log(ctx.L, 'export', { path: p, n: rows.length }); return null; } });
def('Get-History', { mod: 'Microsoft.PowerShell.Core', p: { Count: 'n' }, run(ctx, a) { const h = ctx.L.ps.hist.slice(0, -1); return h.slice(-(a.Count || 32)).map((c, i, all) => O('Selected', { Id: h.length - all.length + i + 1, CommandLine: c })); } });
def('Where-Object', { mod: 'Microsoft.PowerShell.Core', p: { FilterScript: 'sb', Property: 'v', Value: 'o', EQ: 's', NE: 's', GT: 's', GE: 's', LT: 's', LE: 's', Like: 's', NotLike: 's', Match: 's', NotMatch: 's', Contains: 's', In: 's', NotIn: 's', CEQ: 's', Not: 's' }, pos: ['Property', 'Value'],
  syn: 'Where-Object [-FilterScript] <ScriptBlock>\nWhere-Object [-Property] <String> [[-Value] <Object>] -EQ|-NE|-Like|-Match|-GT|-LT…', ex: ['Get-MgSubscribedSku | Where-Object SkuPartNumber -eq "SPE_E3"', '$off | Where-Object { $_.UserPrincipalName -ne "factures@aurora-sport.fr" }'],
  run(ctx, a, input, scope) {
    let sb = a.FilterScript; if (!sb && isSb(a.Property)) sb = a.Property;
    if (sb) return input.filter(it => { const r = runSb(ctx, sb, scope, it); return r.length === 1 ? (Array.isArray(r[0]) ? r[0].length > 0 : !!r[0] && r[0] !== 0) : r.length > 0 && r.some(Boolean); });
    if (!a.Property) throw new PSErr('Cannot process command because of one or more missing mandatory parameters: FilterScript.', { cmd: 'Where-Object' });
    const op = ['EQ', 'NE', 'GT', 'GE', 'LT', 'LE', 'Like', 'NotLike', 'Match', 'NotMatch', 'Contains', 'In', 'NotIn', 'CEQ', 'Not'].find(k => a[k]);
    const node = (v) => ({ t: 'bin', op: lc(op || 'EQ') === 'ceq' ? 'eq' : lc(op || 'EQ'), cs: op === 'CEQ', l: { t: 'lit', v }, r: { t: 'lit', v: a.Value } });
    if (!op) return input.filter(it => !!PS.member(it, S2(a.Property)));
    return input.filter(it => { const v = PS.member(it, S2(a.Property)); if (op === 'Not') return !v; const r = PS.binLit(ctx, node(v)); return Array.isArray(r) ? r.length > 0 : !!r; });
  } });
def('ForEach-Object', { mod: 'Microsoft.PowerShell.Core', p: { Process: 'sb', Begin: 'sb', End: 'sb', MemberName: 'v' }, pos: ['Process'], syn: 'ForEach-Object [-Process] <ScriptBlock[]> [-Begin <ScriptBlock>] [-End <ScriptBlock>]', ex: ['$off | ForEach-Object { Set-MgUserLicense -UserId $_.Id -AddLicenses @() -RemoveLicenses @($e3.SkuId) }'],
  run(ctx, a, input, scope) { const out = []; if (a.Begin) out.push(...runSb(ctx, a.Begin, scope, null)); if (typeof a.Process === 'string') { for (const it of input) { const v = PS.member(it, a.Process); if (v != null) out.push(...(Array.isArray(v) ? v : [v])); } } else if (a.Process) for (const it of input) out.push(...runSb(ctx, a.Process, scope, it)); if (a.End) out.push(...runSb(ctx, a.End, scope, null)); return out; } });
const calc = (ctx, scope, p) => { if (isHash(p)) { const n = S2(P2(p, 'n') ?? P2(p, 'name') ?? P2(p, 'l') ?? P2(p, 'label') ?? P2(p, 'Expression')); const e = P2(p, 'e') ?? P2(p, 'expression'); return { h: n, f: x => { if (isSb(e)) { const r = runSb(ctx, e, scope, x); return r.length === 1 ? r[0] : r.length ? r : null; } return PS.member(x, S2(e)); } }; } return S2(p); };
def('Select-Object', { mod: 'Microsoft.PowerShell.Utility', p: { Property: 'a', ExpandProperty: 'v', First: 'n', Last: 'n', Skip: 'n', Unique: 's', ExcludeProperty: 'a' }, pos: ['Property'], split: [],
  syn: 'Select-Object [[-Property] <Object[]>] [-ExpandProperty <String>] [-First <Int32>] [-Last <Int32>] [-Unique]', ex: ['Get-MgSubscribedSku | Select-Object SkuPartNumber, ConsumedUnits, @{n="Achetées";e={$_.PrepaidUnits.Enabled}}', 'Get-Team | Select-Object -ExpandProperty GroupId'],
  run(ctx, a, input, scope) {
    let list = input.slice(); if (a.Skip) list = list.slice(a.Skip); if (a.First != null) list = list.slice(0, a.First); if (a.Last != null) list = list.slice(-a.Last);
    if (a.ExpandProperty) { const out = []; for (const it of list) { const v = PS.member(it, S2(a.ExpandProperty)); if (v === null || v === undefined) { if (it && typeof it === 'object' && Object.keys(it).every(k => lc(k) !== lc(S2(a.ExpandProperty)))) throw new PSErr(`Property "${S2(a.ExpandProperty)}" cannot be found.`, { cmd: 'Select-Object' }); continue; } out.push(...(Array.isArray(v) ? v : [v])); } return out; }
    if (!a.Property) return list;
    const props = a.Property.flatMap(p => typeof p === 'string' && p.includes(',') ? p.split(',').map(s => s.trim()) : [p]).map(p => calc(ctx, scope, p));
    const out = list.map(it => { if (it == null || typeof it !== 'object') { const r = O('Selected', {}); props.forEach(p => { r[typeof p === 'object' ? p.h : p] = null; }); return r; } const r = O('Selected', {}); for (const p of props) { if (typeof p === 'object') { r[p.h] = p.f(it); continue; } if (p === '*') { Object.keys(it).filter(k => k[0] !== '_').forEach(k => { r[k] = it[k]; }); continue; } if (/[*?]/.test(p)) { const re = new RegExp('^' + p.replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i'); Object.keys(it).filter(k => k[0] !== '_' && re.test(k)).forEach(k => { r[k] = it[k]; }); continue; } const k = Object.keys(it).find(x => lc(x) === lc(p)); r[k || p] = k ? it[k] : PS.member(it, p); } return r; });
    if (a.Unique) { const seen = new Set(); return out.filter(r => { const k = JSON.stringify(r); if (seen.has(k)) return false; seen.add(k); return true; }); }
    return out;
  } });
def('Sort-Object', { mod: 'Microsoft.PowerShell.Utility', p: { Property: 'a', Descending: 's', Unique: 's', Top: 'n', Bottom: 'n' }, pos: ['Property'], syn: 'Sort-Object [[-Property] <Object[]>] [-Descending] [-Unique]', ex: ['Get-SPOSite -Limit All | Sort-Object StorageUsageCurrent -Descending | Select-Object -First 5 Url,StorageUsageCurrent'],
  run(ctx, a, input, scope) { const ps2 = (a.Property || []).map(p => calc(ctx, scope, p)); const val = (x, p) => typeof p === 'object' ? p.f(x) : p ? PS.member(x, p) : x; const cmp = (x, y) => { for (const p of ps2.length ? ps2 : [null]) { let u = val(x, p), v = val(y, p); if (u && u.__d) u = u.__d; if (v && v.__d) v = v.__d; if (typeof u === 'string' || typeof v === 'string') { u = lc(S2(u)); v = lc(S2(v)); } if (u < v) return -1; if (u > v) return 1; } return 0; }; let l = input.slice().sort(cmp); if (a.Descending) l.reverse(); if (a.Unique) l = l.filter((x, i) => i === 0 || cmp(x, l[i - 1]) !== 0); if (a.Top) l = l.slice(0, a.Top); return l; } });
def('Measure-Object', { mod: 'Microsoft.PowerShell.Utility', p: { Property: 'v', Sum: 's', Average: 's', Maximum: 's', Minimum: 's' }, pos: ['Property'], syn: 'Measure-Object [[-Property] <String[]>] [-Sum] [-Average] [-Maximum] [-Minimum]', ex: ['Get-MgGroupMember -GroupId $grp.Id -All | Measure-Object'],
  run(ctx, a, input) { const vals = a.Property ? input.map(x => Number(PS.member(x, S2(a.Property)))).filter(n => !Number.isNaN(n)) : []; const r = O('Measure', { Count: input.length, Average: a.Average ? vals.reduce((s, v) => s + v, 0) / (vals.length || 1) : null, Sum: a.Sum ? vals.reduce((s, v) => s + v, 0) : null, Maximum: a.Maximum ? Math.max(...vals) : null, Minimum: a.Minimum ? Math.min(...vals) : null, StandardDeviation: null, Property: a.Property ? S2(a.Property) : null }); return r; } });
PS.VIEWS.Measure = { list: ['Count', 'Average', 'Sum', 'Maximum', 'Minimum', 'StandardDeviation', 'Property'] };
def('Group-Object', { mod: 'Microsoft.PowerShell.Utility', p: { Property: 'a', NoElement: 's' }, pos: ['Property'], syn: 'Group-Object [[-Property] <Object[]>] [-NoElement]', ex: ['Get-EXOMailbox -ResultSize Unlimited | Group-Object RecipientTypeDetails -NoElement'],
  run(ctx, a, input) { const p = a.Property ? S2(a.Property[0]) : null; const m = new Map(); for (const it of input) { const k = S2(p ? PS.member(it, p) : it); if (!m.has(k)) m.set(k, []); m.get(k).push(it); } return [...m].map(([k, v]) => a.NoElement ? O('Group', { Count: v.length, Name: k }) : O('GroupE', { Count: v.length, Name: k, Group: v })); } });
PS.VIEWS.Group = { table: ['Count', 'Name'] }; PS.VIEWS.GroupE = { table: ['Count', 'Name', 'Group'] };
const fmtProps = (ctx, scope, a) => (a.Property || []).flatMap(p => typeof p === 'string' && p.includes(',') ? p.split(',').map(s => s.trim()) : [p]).map(p => calc(ctx, scope, p));
def('Format-Table', { mod: 'Microsoft.PowerShell.Utility', p: { Property: 'a', AutoSize: 's', Wrap: 's', HideTableHeaders: 's', GroupBy: 'v' }, pos: ['Property'], syn: 'Format-Table [[-Property] <Object[]>] [-AutoSize] [-Wrap]', ex: ['Get-SPOSite -Limit All | Format-Table Url,Title,SharingCapability -AutoSize'],
  run(ctx, a, input, scope) { const objs = input.filter(x => x != null); if (!objs.length) return null; let cols = fmtProps(ctx, scope, a); if (!cols.length) { const v = PS.VIEWS[objs[0]._t]; cols = v && v.table ? v.table : Object.keys(objs[0]).filter(k => k[0] !== '_').slice(0, 10); } if (cols.length === 1 && cols[0] === '*') cols = Object.keys(objs[0]).filter(k => k[0] !== '_'); cols = cols.map(c => typeof c === 'string' ? (Object.keys(objs[0]).find(k => lc(k) === lc(c)) || c) : c); return { __fmt: true, text: PS.fmtTable(objs.map(x => typeof x === 'object' ? x : { Value: x }), cols, { auto: !!a.AutoSize }) }; } });
def('Format-List', { mod: 'Microsoft.PowerShell.Utility', p: { Property: 'a' }, pos: ['Property'], syn: 'Format-List [[-Property] <Object[]>]', ex: ['Get-EXOMailbox -Identity serviceclient -PropertySets Delivery | Format-List', 'Get-SPOTenant | Format-List Sharing*'],
  run(ctx, a, input, scope) { const objs = input.filter(x => x != null && typeof x === 'object'); if (!objs.length) return input.map(S2); let ps2 = fmtProps(ctx, scope, a); return { __fmt: true, text: objs.map(o2 => { let props = ps2.length ? ps2.flatMap(p => typeof p === 'object' ? [p] : p === '*' ? Object.keys(o2).filter(k => k[0] !== '_') : /[*?]/.test(p) ? Object.keys(o2).filter(k => k[0] !== '_' && new RegExp('^' + p.replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i').test(k)) : [Object.keys(o2).find(k => lc(k) === lc(p)) || p]) : null; return PS.fmtList([o2], props).replace(/\n$/, ''); }).join('\n') + '\n' }; } });
def('Get-Member', { mod: 'Microsoft.PowerShell.Utility', p: { MemberType: 'v', Name: 'v' }, syn: 'Get-Member [-MemberType <PSMemberTypes>]', ex: ['Get-MgUser -UserId sarah.lambert@aurora-sport.fr | Get-Member -MemberType Property'],
  run(ctx, a, input) { const it = input.find(x => x != null); if (!it) throw new PSErr('You must specify an object for the Get-Member cmdlet.', { cmd: 'Get-Member' }); const tn = PS.typeName(it); const props = typeof it === 'object' && !Array.isArray(it) ? Object.keys(it).filter(k => k[0] !== '_') : []; const ty = v => v == null ? 'System.Object' : PS.typeName(v).replace('System.', '').replace(/^Microsoft\.Graph\.PowerShell\.Models\./, 'Microsoft.Graph.PowerShell.Models.'); const w = Math.max(4, ...props.map(p => p.length)); const rows = props.sort((x, y) => lc(x) < lc(y) ? -1 : 1).map(p => `${p.padEnd(w)} Property   ${lc(ty(it[p])).includes('[]') || Array.isArray(it[p]) ? ty(it[p]) : ty(it[p])} ${p} {get;set;}`); return `\n   TypeName: ${tn}\n\n${'Name'.padEnd(w)} MemberType Definition\n${'----'.padEnd(w)} ---------- ----------\n${rows.join('\n')}\n`; } });
// ---------- modules, commandes, aide
const MODS = [['Script', '2.32.0', 'Microsoft.Graph.Authentication'], ['Script', '2.32.0', 'Microsoft.Graph.Users'], ['Script', '2.32.0', 'Microsoft.Graph.Users.Actions'], ['Script', '2.32.0', 'Microsoft.Graph.Groups'], ['Script', '2.32.0', 'Microsoft.Graph.Identity.DirectoryManagement'], ['Script', '2.32.0', 'Microsoft.Graph.Identity.Governance'], ['Script', '2.32.0', 'Microsoft.Graph.Devices.ServiceAnnouncement'], ['Script', '3.9.0', 'ExchangeOnlineManagement'], ['Manifest', '16.0.26516.12000', 'Microsoft.Online.SharePoint.PowerShell'], ['Script', '7.4.0', 'MicrosoftTeams']];
PS.VIEWS.Module = { table: ['ModuleType', 'Version', 'PreRelease', 'Name', 'ExportedCommands'] };
PS.VIEWS.Cmd = { table: ['CommandType', 'Name', 'Version', 'Source'] };
const modOf = name => { const d = C[name]; if (!d) return null; if (d.mod === 'tmpEXO') return 'tmpEXO_' + '3x1kqbn5.2vk'; return d.mod; };
def('Get-Module', { mod: 'Microsoft.PowerShell.Core', p: { Name: 'v', ListAvailable: 's' }, pos: ['Name'], syn: 'Get-Module [[-Name] <String[]>] [-ListAvailable]', ex: ['Get-Module -ListAvailable Microsoft.Graph*, ExchangeOnlineManagement, MicrosoftTeams'],
  run(ctx, a) { const L = ctx.L; let l = MODS.filter(m => a.ListAvailable || (m[2].startsWith('Microsoft.Graph') && L.ps.graph) || (m[2] === 'ExchangeOnlineManagement' && (L.ps.exo || L.ps.ipps)) || (m[2] === 'MicrosoftTeams' && L.ps.teams) || (m[2].startsWith('Microsoft.Online') && L.ps.spo)); if (a.Name) { const re = new RegExp('^' + S2(a.Name).replace(/\./g, '\\.').replace(/\*/g, '.*') + '$', 'i'); l = l.filter(m => re.test(m[2])); } return l.map(m => O('Module', { ModuleType: m[0], Version: m[1], PreRelease: '', Name: m[2], ExportedCommands: '{' + Object.keys(C).filter(k => C[k].mod === m[2]).slice(0, 4).join(', ') + '…}' })); } });
def('Import-Module', { mod: 'Microsoft.PowerShell.Core', p: { Name: 'v', UseWindowsPowerShell: 's', Force: 's' }, pos: ['Name'], run(ctx, a) { const n = S2(a.Name); if (!MODS.some(m => lc(m[2]) === lc(n)) && !/^Microsoft\.Graph$/i.test(n)) throw new PSErr(`The specified module '${n}' was not loaded because no valid module file was found in any module directory.`, { cmd: 'Import-Module' }); return null; } });
def('Install-Module', { mod: 'PowerShellGet', p: { Name: 'v', Scope: 'v', Force: 's', AllowClobber: 's', Repository: 'v' }, pos: ['Name'], run(ctx, a) { return `[Simulation] Le module ${S2(a.Name)} est déjà installé sur ADM-QL01 (géré par Intune). Vérifie avec : Get-Module -ListAvailable ${S2(a.Name)}`; } });
def('Update-Module', { mod: 'PowerShellGet', p: { Name: 'v', Force: 's' }, pos: ['Name'], run() { return '[Simulation] Les modules de ADM-QL01 sont déjà à jour.'; } });
def('Get-Command', { mod: 'Microsoft.PowerShell.Core', p: { Name: 'v', Module: 'v', Verb: 'v', Noun: 'v' }, pos: ['Name'], syn: 'Get-Command [[-Name] <String[]>] [-Module <String[]>] [-Verb <String[]>] [-Noun <String[]>]', ex: ['Get-Command -Module ExchangeOnlineManagement', 'Get-Command *SPOSite*', 'Get-Command -Noun *TransportRule*'],
  run(ctx, a) { let l = Object.keys(C).filter(k => C[k].mod && !/^Microsoft\.PowerShell|PowerShellGet/.test(C[k].mod) || /^(Get-Date|Where-Object|ForEach-Object|Select-Object)$/.test(k)); if (a.Name) { const re = new RegExp('^' + S2(a.Name).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i'); l = Object.keys(C).filter(k => re.test(k)); if (!l.length && !/[*?]/.test(S2(a.Name))) throw new PSErr(`The term '${S2(a.Name)}' is not recognized as a name of a cmdlet, function, script file, or executable program.\nCheck the spelling of the name, or if a path was included, verify that the path is correct and try again.`, { cmd: 'Get-Command' }); } if (a.Module) { const re = new RegExp('^' + S2(a.Module).replace(/\./g, '\\.').replace(/\*/g, '.*') + '$', 'i'); l = l.filter(k => re.test(C[k].mod) || (C[k].mod === 'tmpEXO' && /exchangeonline/i.test(S2(a.Module)))); } if (a.Verb) l = l.filter(k => lc(k.split('-')[0]) === lc(S2(a.Verb))); if (a.Noun) { const re = new RegExp('^' + S2(a.Noun).replace(/\*/g, '.*') + '$', 'i'); l = l.filter(k => re.test(k.split('-').slice(1).join('-'))); } l = l.filter(k => !C[k].conn || PS.connected(ctx, C[k].conn) || C[k].exoV2 || !['exo', 'ipps'].includes(C[k].conn)); return l.sort().map(k => O('Cmd', { CommandType: C[k].mod === 'tmpEXO' || /Graph|Teams/.test(C[k].mod || '') ? 'Function' : 'Cmdlet', Name: k, Version: (MODS.find(m => m[2] === C[k].mod) || ['', C[k].mod === 'tmpEXO' ? '1.0' : '7.5.0.500'])[1], Source: modOf(k) })); } });
def('Get-Help', { mod: 'Microsoft.PowerShell.Core', p: { Name: 'v', Examples: 's', Full: 's', Detailed: 's', Online: 's', Parameter: 'v' }, pos: ['Name'], syn: 'Get-Help [[-Name] <String>] [-Examples] [-Full]', ex: ['Get-Help Set-MgUserLicense -Examples', 'Get-Help New-TeamChannel'],
  run(ctx, a) {
    if (!a.Name) return '\nTOPIC\n    PowerShell Help System\n\nSHORT DESCRIPTION\n    Displays help about PowerShell cmdlets and concepts.\n\n  [Simulation] Exemples : Get-Help Set-MgUserLicense -Examples · Get-Command -Module MicrosoftTeams · Get-Command *TransportRule*\n';
    const n = ALIASES[lc(S2(a.Name))] || S2(a.Name); const k = Object.keys(C).find(x => lc(x) === lc(n));
    if (!k) throw new PSErr(`Get-Help could not find ${S2(a.Name)} in a help file in this session. To download updated help topics type: "Update-Help". To get help online, search for the help topic in the TechNet library at https://go.microsoft.com/fwlink/?LinkID=107116.`, { cmd: 'Get-Help' });
    const d = C[k]; if (a.Online) return `[Simulation] La page d'aide en ligne de ${k} s'ouvrirait dans le navigateur : https://learn.microsoft.com/powershell/module/${lc(d.mod === 'tmpEXO' ? 'exchange' : d.mod)}/${lc(k)}`;
    const syn = d.syn || `${k} ${Object.keys(d.p || {}).map(p => `[-${p}${d.p[p] === 's' ? '' : ' <' + ({ v: 'String', a: 'String[]', n: 'Int32', d: 'DateTime', b: 'Boolean', sb: 'ScriptBlock', o: 'Object' }[d.p[p]] || 'Object') + '>'}]`).join(' ')}`;
    const exs = (d.ex || []).map((e, i) => `    ----------- Example ${i + 1} -----------\n\n    PS C:\\> ${e}\n`).join('\n');
    if (a.Examples) return `\nNAME\n    ${k}\n\nSYNOPSIS\n    ${SYNOPSIS[k] || 'Voir la syntaxe ci-dessous.'}\n\n${exs || '    Aucun exemple.'}`;
    return `\nNAME\n    ${k}\n\nSYNOPSIS\n    ${SYNOPSIS[k] || 'Voir la syntaxe ci-dessous.'}\n\nSYNTAX\n    ${syn.split('\n').join('\n    ')}\n\nREMARKS\n    To see the examples, type: "Get-Help ${k} -Examples"\n    For online help, type: "Get-Help ${k} -Online"\n`;
  } });
const SYNOPSIS = {
  'Connect-MgGraph': 'Microsoft Graph PowerShell supports two types of authentication: delegated and app-only access.', 'Get-MgUser': 'Read properties and relationships of the user object.', 'Update-MgUser': 'Update the properties of a user object.',
  'Get-MgSubscribedSku': 'Get the list of commercial subscriptions that an organization has acquired.', 'Set-MgUserLicense': 'Add or remove subscriptions for the user. You can also enable and disable specific plans associated with a subscription.',
  'Set-MgGroupLicense': 'Add or remove licenses on the group. Licenses assigned to the group will be assigned to all users in the group.', 'New-MgGroupLifecyclePolicy': 'Creates a new groupLifecyclePolicy.',
  'Revoke-MgUserSignInSession': 'Invalidates all the refresh tokens issued to applications for a user, by resetting the signInSessionsValidFromDateTime user property to the current date-time.',
  'Get-EXOMailbox': 'This cmdlet is available only in the Exchange Online PowerShell module. Use the Get-EXOMailbox cmdlet to view mailbox objects and attributes.', 'Set-Mailbox': 'Use the Set-Mailbox cmdlet to modify the settings of existing mailboxes.',
  'New-Mailbox': 'Use the New-Mailbox cmdlet to create mailboxes (shared, room, equipment).', 'Add-MailboxPermission': 'Use the Add-MailboxPermission cmdlet to add permissions to a mailbox.', 'Add-RecipientPermission': 'Use the Add-RecipientPermission cmdlet to add SendAs permission to users in a cloud-based organization.',
  'Get-MessageTraceV2': 'Use the Get-MessageTraceV2 cmdlet to trace messages as they pass through the cloud-based organization.', 'Get-MessageTraceDetailV2': 'Use the Get-MessageTraceDetailV2 cmdlet to view the message trace event details for a specific message.',
  'Set-TransportRule': 'Use the Set-TransportRule cmdlet to modify existing transport rules (mail flow rules).', 'New-OutboundConnector': 'Use the New-OutboundConnector cmdlet to create a new Outbound connector in your cloud-based organization.',
  'Set-HostedOutboundSpamFilterPolicy': 'Use the Set-HostedOutboundSpamFilterPolicy cmdlet to modify outbound spam filter policies.', 'Set-ExternalInOutlook': 'Use the Set-ExternalInOutlook cmdlet to modify the configuration of external sender identification in Outlook.',
  'Set-AdminAuditLogConfig': 'Use the Set-AdminAuditLogConfig cmdlet to configure the administrator audit logging configuration settings.', 'Search-UnifiedAuditLog': 'Use the Search-UnifiedAuditLog cmdlet to search the unified audit log.',
  'Connect-SPOService': 'Connects a SharePoint Online administrator or Global Administrator to a SharePoint Online connection.', 'Set-SPOTenant': 'Sets properties on the SharePoint Online organization.', 'Set-SPOSite': 'Sets or updates one or more properties\' values for a site collection.',
  'New-SPOSite': 'Creates a new SharePoint Online site collection for the current company.', 'Restore-SPODeletedSite': 'Restores a SharePoint Online deleted site collection from the Recycle Bin.', 'Set-SPOUser': 'Configures properties on an existing user.',
  'New-Team': 'Creates a new team.', 'New-TeamChannel': 'Add a new channel to a team.', 'Add-TeamChannelUser': 'Adds an owner or member to the private channel.', 'New-CsTeamsMeetingPolicy': 'Use this cmdlet to create a new meetings policy.',
  'Grant-CsTeamsMeetingPolicy': 'Assigns a teams meeting policy at the per-user, per-group or global scope.', 'Set-CsTenantFederationConfiguration': 'Manages federation configuration settings for your Skype for Business Online and Teams tenants.',
  'New-ComplianceCase': 'This cmdlet is available only in Security & Compliance PowerShell. Use the New-ComplianceCase cmdlet to create eDiscovery cases.', 'New-CaseHoldPolicy': 'Use the New-CaseHoldPolicy cmdlet to create new case hold policies.',
  'New-RetentionCompliancePolicy': 'Use the New-RetentionCompliancePolicy cmdlet to create new retention policies and new retention label policies.', 'New-ComplianceTag': 'Use the New-ComplianceTag cmdlet to create retention labels.',
};
PS.binLit = (ctx, node) => PS.Ebin(ctx, node);

PS.def = def; PS.arr = arr; PS.sel = sel; PS.yes = yes; PS.runSb = runSb; PS.wrapX = wrapX; PS.wrapG = wrapG; PS.wrapS = wrapS; PS.gerr = gerr; PS.xerr = xerr; PS.isSb = isSb;

// ===================================================================== adaptateur G.ENGINE
G.ENGINE = {
  createLab: spec => X.createLab(spec),
  api: { X },
  session: (L, name) => { L.R = L.R || {}; L.R[name] = L.R[name] || { out: [] }; return PS.session(L, name); },
  exec: (S, line) => PS.exec(S, line),
  prompt: S => PS.prompt(S),
  complete: (S, line) => PS.complete(S, line),
  help: () => '',
  classify: line => PS.classify(line),
  noHelpKey: true,
  tabInfo: (L, name) => { const p = L.ps || {}; const c = ['graph', 'exo', 'ipps', 'spo', 'teams'].filter(k => p[k]).map(k => ({ graph: 'Graph', exo: 'EXO', ipps: 'IPPS', spo: 'SPO', teams: 'Teams' })[k]); return { ok: c.length > 0, label: c.length ? 'PowerShell 7.5 · ' + c.join(', ') : 'PowerShell 7.5 · non connecté' }; },
  termBanner: 'PowerShell 7.5.4 (poste d\'administration de Quentin, compte adm-quentin).\nModules : Microsoft.Graph 2.32, ExchangeOnlineManagement 3.9, SharePoint Online, MicrosoftTeams 7.4.\nTab complète, ↑↓ historique, Get-Help <cmdlet> -Examples.',
  consoles: L => (X.consoleDefs ? X.consoleDefs(L) : []),
  snapshot: L => X.snapshot(L),
  restore: (spec, snap) => X.restore(spec, snap),
  tick: (L, dt) => X.tick(L, dt),
};
})(typeof window !== 'undefined' ? window : globalThis);

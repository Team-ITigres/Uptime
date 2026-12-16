/* Uptime · Intune — terminaux PowerShell simulés (sans DOM) et adaptateur G.ENGINE.
   ADM-QL01 : PowerShell 7.5 + Microsoft Graph PowerShell SDK (v1.0 et Beta) + module LAPS ; postes clients (AUR-LT-0207,
   AUR-BIL-04, AUR-BIL-06) et poste neuf en OOBE (DESKTOP-OOBE) : Windows PowerShell 5.1 avec les outils du poste
   (dsregcmd, mdmdiagnosticstool, manage-bde, BitLocker, Defender, pare-feu, Windows LAPS, Get-WindowsAutopilotInfo).
   Sous-ensemble fidèle du langage : variables, pipeline, blocs de script, if/foreach/exit, tables de hachage, membres,
   appels statiques ([Convert], [Text.Encoding]), comparaisons et -replace. Toute écriture passe par INT.graph (même état
   que le centre d'administration). INT.psRun exécute les scripts de correction sur un poste. */
(function (G) {
'use strict';
const INT = G.INT; const U = INT.util; const { MIN, H, D, gid, lc, getCI, pad } = U;
const SDKV = '2.41.2';

// ===================================================================== erreurs
class PSError extends Error { constructor(msg, o = {}) { super(msg); Object.assign(this, o); } }
class ExitSignal { constructor(code) { this.code = code; } }
const parseErr = (msg, src, pos, len) => new PSError(msg, { parse: true, src, pos, len: len || 1 });

// ===================================================================== analyse syntaxique
function Parser(src) { this.s = src; this.i = 0; }
const P = Parser.prototype;
P.peek = function (o = 0) { return this.s[this.i + o]; };
P.rest = function () { return this.s.slice(this.i); };
P.ws = function (nl = true) { while (this.i < this.s.length) { const c = this.s[this.i]; if (c === ' ' || c === '\t' || (nl && (c === '\n' || c === '\r'))) this.i++; else if (c === '#') { while (this.i < this.s.length && this.s[this.i] !== '\n') this.i++; } else if (c === '`' && (this.s[this.i + 1] === '\n' || this.s[this.i + 1] === '\r')) this.i += 2; else break; } };
P.err = function (msg, pos, len) { throw parseErr(msg, this.s, pos == null ? this.i : pos, len); };
P.eof = function () { return this.i >= this.s.length; };
P.word = function (dots) { const m = (dots ? /^[A-Za-z_][\w.-]*/ : /^[A-Za-z_][\w-]*/).exec(this.rest()); if (!m) return null; this.i += m[0].length; return m[0]; };

P.statements = function (end) {
  const out = [];
  for (;;) {
    this.ws(true);
    while (this.peek() === ';') { this.i++; this.ws(true); }
    if (this.eof()) { if (end) this.err(`Missing closing '${end}' in statement block or type definition.`, this.s.length); break; }
    if (end && this.peek() === end) break;
    out.push(this.statement());
    this.ws(false);
    if (!this.eof() && ![';', '\n', '\r', end].includes(this.peek())) this.err(`Unexpected token '${this.rest().split(/\s/)[0]}' in expression or statement.`);
  }
  return out;
};
P.block = function (what) { this.ws(true); if (this.peek() !== '{') this.err(`Missing opening '{' of ${what}.`); this.i++; const b = this.statements('}'); this.i++; return b; };
P.statement = function () {
  const m = /^(foreach|if)\s*\(/i.exec(this.rest());
  if (m) {
    const kw = m[1].toLowerCase(); this.i += m[0].length;
    if (kw === 'foreach') {
      this.ws(); if (this.peek() !== '$') this.err('Missing variable name after foreach.');
      const v = this.variable(); this.ws(); const w = this.word(); if (!w || w.toLowerCase() !== 'in') this.err("Missing 'in' after variable in foreach loop.");
      this.ws(); const coll = this.pipeline(); this.ws(); if (this.peek() !== ')') this.err("Missing closing ')' after expression in 'foreach' statement."); this.i++;
      const body = this.block('the foreach loop body');
      return { k: 'foreach', v: v.name, coll, body };
    }
    const cond = this.pipeline(); this.ws(); if (this.peek() !== ')') this.err("Missing closing ')' after expression in 'if' statement."); this.i++;
    const body = this.block('the if statement block');
    const node = { k: 'if', branches: [[cond, body]], els: null };
    for (;;) {
      const save = this.i; this.ws(true);
      const e = /^(elseif\s*\(|else(?![\w-]))/i.exec(this.rest());
      if (!e) { this.i = save; break; }
      this.i += e[0].length;
      if (/^elseif/i.test(e[0])) { const c = this.pipeline(); this.ws(); if (this.peek() !== ')') this.err("Missing closing ')' after expression in 'elseif' statement."); this.i++; const b = this.block('the elseif block'); node.branches.push([c, b]); }
      else { node.els = this.block('the else block'); break; }
    }
    return node;
  }
  const ex = /^(exit|return)(?![\w-])/i.exec(this.rest());
  if (ex) {
    this.i += ex[0].length; this.ws(false);
    const c = this.peek(); let val = null;
    if (c !== undefined && c !== ';' && c !== '\n' && c !== '\r' && c !== '}') val = this.pipeline();
    return { k: 'exit', kw: ex[1].toLowerCase(), val };
  }
  // affectation ?
  if (this.peek() === '$') {
    const save = this.i; const v = this.variable(); const target = this.postfix(v); this.ws(false);
    const am = /^(\+=|-=|=)(?!=)/.exec(this.rest());
    if (am && (target.k === 'var' || target.k === 'member' || target.k === 'index')) { this.i += am[0].length; this.ws(); const val = this.statementValue(); return { k: 'assign', target, op: am[1], val }; }
    this.i = save;
  }
  const sm = /^\[([A-Za-z][\w.]*)\]::([A-Za-z]+)\s*=(?!=)/.exec(this.rest());
  if (sm) { this.i += sm[0].length; this.ws(); const val = this.pipeline(); return { k: 'assign', target: { k: 'static', type: sm[1].toLowerCase(), member: sm[2] }, op: '=', val }; }
  return this.pipeline();
};
// valeur d'affectation : une instruction if est acceptée ($x = if (...) {...})
P.statementValue = function () { if (/^if\s*\(/i.test(this.rest())) { const st = this.statement(); return { k: 'pipe', els: [{ k: 'expr', e: { k: 'stmt', st } }] }; } return this.pipeline(); };
P.pipeline = function () {
  const els = [this.element(true)];
  for (;;) { this.ws(false); if (this.peek() === '|' && this.peek(1) !== '|') { this.i++; this.ws(true); els.push(this.element(false)); } else break; }
  return { k: 'pipe', els };
};
P.element = function (first) {
  this.ws(false);
  let c = this.peek();
  if (c === undefined) this.err('An empty pipe element is not allowed.');
  const start = this.i;
  if (c === '&') {
    this.i++; this.ws(false); c = this.peek();
    if (c === '"' || c === "'") { const s = this.primary(); return this.command(s.k === 'str' ? s.v : s.raw, start); }
  }
  const pm = /^(?:[A-Za-z]:\\|\.\\|\.\/)[^\s|;)}]+/.exec(this.rest());
  if (pm) { this.i += pm[0].length; return this.command(pm[0], start); }
  if (/[A-Za-z_]/.test(c) || c === '?' || c === '%') {
    const save = this.i; let name;
    if (c === '?' || c === '%') { name = c; this.i++; } else name = this.word(true);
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
  const guid = /^\{[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}\}/.exec(this.rest());
  if (guid) { this.i += guid[0].length; return { k: 'lit', v: guid[0] }; }
  if (c === '$' || c === '(' || c === '@' || c === "'" || c === '"' || c === '{' || (c === '[' && /^\[[A-Za-z][\w.]*\]/.test(this.rest())) || (/[0-9]/.test(c) && /^\d+(\.\d+)?(?=[\s,|;)}]|$)/.test(this.rest()))) return this.postfix(this.primary());
  const m = /^[^\s,|;)}{(]+/.exec(this.rest());
  if (!m) this.err('Missing argument in parameter list.');
  this.i += m[0].length;
  return { k: 'lit', v: m[0] };
};
// ---------- expressions
const CMP = ['eq', 'ne', 'gt', 'ge', 'lt', 'le', 'like', 'notlike', 'match', 'notmatch', 'contains', 'notcontains', 'in', 'notin', 'replace', 'split', 'join', 'is', 'isnot'];
const CMPRE = new RegExp('^-(?:[ic])?(' + CMP.join('|') + ')(?![\\w-])', 'i');
P.expr = function () { return this.logical(); };
P.logical = function () {
  let a = this.comparison();
  for (;;) { const save = this.i; this.ws(false); const m = /^-(and|or|xor)(?![\w-])/i.exec(this.rest()); if (!m) { this.i = save; break; } this.i += m[0].length; this.ws(true); a = { k: 'logic', op: m[1].toLowerCase(), a, b: this.comparison() }; }
  return a;
};
P.comparison = function () {
  let a = this.additive();
  for (;;) { const save = this.i; this.ws(false); const m = CMPRE.exec(this.rest()); if (!m) { this.i = save; break; } this.i += m[0].length; this.ws(true); a = { k: 'cmp', op: m[1].toLowerCase(), cs: /^-c/i.test(m[0]), a, b: this.additive() }; }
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
  const m = /^-not(?![\w-])/i.exec(this.rest());
  if (m) { this.i += m[0].length; this.ws(); return { k: 'not', a: this.unary() }; }
  if (this.peek() === '!') { this.i++; this.ws(); return { k: 'not', a: this.unary() }; }
  if (this.peek() === '-' && /[0-9$(]/.test(this.peek(1) || '')) { this.i++; return { k: 'neg', a: this.unary() }; }
  const cast = /^\[([A-Za-z][\w.]*(?:\[\])?)\](?!\s*::)/.exec(this.rest());
  if (cast) { this.i += cast[0].length; this.ws(false); return { k: 'cast', type: cast[1].toLowerCase(), a: this.unary() }; }
  return this.postfix(this.primary());
};
P.variable = function () {
  const st = this.i; this.i++;
  if (this.peek() === '{') { const j = this.s.indexOf('}', this.i); const n = this.s.slice(this.i + 1, j); this.i = j + 1; return { k: 'var', name: n, pos: st }; }
  const m = /^(_|\$|\?|[A-Za-z_][\w:]*)/.exec(this.rest());
  if (!m) this.err('Variable reference is not valid. \'$\' was not followed by a valid variable name character.', st);
  this.i += m[0].length;
  return { k: 'var', name: m[0].replace(/^(global|script|local|env):/i, ''), env: /^env:/i.test(m[0]), pos: st };
};
P.args = function () { const args = []; this.ws(); while (this.peek() !== ')') { if (this.eof()) this.err("Missing ')' in method call."); args.push(this.logical()); this.ws(); if (this.peek() === ',') { this.i++; this.ws(); } else if (this.peek() !== ')') this.err("Missing ')' in method call."); } this.i++; return args; };
P.primary = function () {
  const c = this.peek(), st = this.i;
  if (c === '$') {
    if (this.peek(1) === '(') { this.i += 2; const b = this.statements(')'); this.i++; return { k: 'sub', b }; }
    return this.variable();
  }
  if (c === '@') {
    if (this.peek(1) === '(') { this.i += 2; const b = this.statements(')'); this.i++; return { k: 'arr', b }; }
    if (this.peek(1) === '{') { this.i += 2; return this.hashtable(); }
    if (this.peek(1) === '"' || this.peek(1) === "'") this.err('Here-strings (@" … "@) ne tiennent pas sur une seule ligne de terminal : utilise Get-Content -Raw ou une chaîne avec `n.');
    this.err('Unrecognized token in source text.');
  }
  if (c === '(') { this.i++; this.ws(true); const p = this.statement(); this.ws(true); if (this.peek() !== ')') this.err("Missing closing ')' in expression."); this.i++; return { k: 'paren', p }; }
  if (c === '{') { this.i++; const b = this.statements('}'); this.i++; return { k: 'sb', b, src: this.s.slice(st + 1, this.i - 1).trim() }; }
  if (c === "'") { let j = this.i + 1, v = ''; for (;;) { if (j >= this.s.length) this.err("The string is missing the terminator: '.", st, this.s.length - st); if (this.s[j] === "'") { if (this.s[j + 1] === "'") { v += "'"; j += 2; continue; } break; } v += this.s[j++]; } this.i = j + 1; return { k: 'str', v }; }
  if (c === '"') { let j = this.i + 1, raw = ''; for (;;) { if (j >= this.s.length) this.err('The string is missing the terminator: ".', st, this.s.length - st); const ch = this.s[j]; if (ch === '`' && j + 1 < this.s.length) { const n = this.s[j + 1]; raw += n === 'n' ? '\n' : n === 't' ? '\t' : n === 'r' ? '\r' : n === '"' ? '\u0001Q' : n === '$' ? '\u0001D' : n; j += 2; continue; } if (ch === '"') { if (this.s[j + 1] === '"') { raw += '\u0001Q'; j += 2; continue; } break; } if (ch === '$' && this.s[j + 1] === '(') { let depth = 0, k = j + 1; for (; k < this.s.length; k++) { if (this.s[k] === '(') depth++; else if (this.s[k] === ')') { depth--; if (!depth) break; } } raw += this.s.slice(j, k + 1); j = k + 1; continue; } raw += ch; j++; } this.i = j + 1; return { k: 'xstr', raw }; }
  if (/[0-9]/.test(c)) { const m = /^(0x[0-9a-f]+|\d+(\.\d+)?)(kb|mb|gb)?/i.exec(this.rest()); this.i += m[0].length; let v = +m[1]; if (/kb/i.test(m[3] || '')) v *= 1024; if (/mb/i.test(m[3] || '')) v *= 1048576; if (/gb/i.test(m[3] || '')) v *= 1073741824; return { k: 'num', v }; }
  if (c === '[') {
    const m = /^\[([A-Za-z][\w.]*)\]::([A-Za-z0-9]+)/.exec(this.rest());
    if (m) { this.i += m[0].length; if (this.peek() === '(') { this.i++; return { k: 'call', o: { k: 'static', type: m[1].toLowerCase() }, name: m[2], args: this.args(), stat: true }; } return { k: 'static', type: m[1].toLowerCase(), member: m[2] }; }
  }
  if (/[A-Za-z]/.test(c || '')) { const w = this.word(); return { k: 'lit', v: w, bare: true }; }
  this.err(c ? `Unexpected token '${c}' in expression or statement.` : 'You must provide a value expression following the operator.');
  return null;
};
P.hashtable = function () {
  const pairs = [];
  for (;;) {
    this.ws(true); while (this.peek() === ';') { this.i++; this.ws(true); }
    if (this.peek() === '}') { this.i++; break; }
    if (this.eof()) this.err("Missing closing '}' in hash literal.");
    let key; const c = this.peek();
    if (c === "'" || c === '"') key = this.primary(); else { const m = /^[^\s=;}]+/.exec(this.rest()); if (!m) this.err('Missing key before \'=\' in hash literal.'); this.i += m[0].length; key = { k: 'str', v: m[0] }; }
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
      this.i++; let name; if (this.peek() === "'" || this.peek() === '"') { const s = this.primary(); name = s.v != null ? s.v : s.raw; } else { name = /^[A-Za-z_][\w]*/.exec(this.rest())[0]; this.i += name.length; }
      if (this.peek() === '(') { this.i++; e = { k: 'call', o: e, name, args: this.args() }; }
      else e = { k: 'member', o: e, name };
      continue;
    }
    if (c === ':' && this.peek(1) === ':') { this.i += 2; const name = this.word(); if (this.peek() === '(') { this.i++; e = { k: 'call', o: e, name, args: this.args(), stat: true }; } else e = { k: 'member', o: e, name }; continue; }
    if (c === '[') { this.i++; this.ws(); const idx = this.expr(); this.ws(); if (this.peek() !== ']') this.err("Missing ']' after array index expression."); this.i++; e = { k: 'index', o: e, idx }; continue; }
    break;
  }
  return e;
};
function parse(src) { const p = new Parser(src); return p.statements(null); }

// ===================================================================== valeurs
const T = (t, o) => Object.defineProperty(o, '__t', { value: t, enumerable: false, writable: true, configurable: true });
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && !v.__sb;
const isBytes = v => isObj(v) && v.__t === 'Bytes';
const TYPE_FULL = t => ({ Hashtable: 'System.Collections.Hashtable', PSCustomObject: 'System.Management.Automation.PSCustomObject', AuthContext: 'Microsoft.Graph.PowerShell.Authentication.AuthContext', Service: 'System.ServiceProcess.ServiceController', FileInfo: 'System.IO.FileInfo', DirectoryInfo: 'System.IO.DirectoryInfo', BitLockerVolume: 'Microsoft.BitLocker.Structures.BitLockerVolume', KeyProtector: 'Microsoft.BitLocker.Structures.BitLockerVolumeKeyProtector', Bytes: 'System.Byte[]', Encoding: 'System.Text.UTF8Encoding', MpComputerStatus: 'Microsoft.Management.Infrastructure.CimInstance#ROOT/Microsoft/Windows/Defender/MSFT_MpComputerStatus', FirewallProfile: 'Microsoft.Management.Infrastructure.CimInstance#root/standardcimv2/MSFT_NetFirewallProfile', ScheduledTask: 'Microsoft.Management.Infrastructure.CimInstance#Root/Microsoft/Windows/TaskScheduler/MSFT_ScheduledTask', LapsPassword: 'Microsoft.Windows.LAPS.LapsAADPassword', TimeSpan: 'System.TimeSpan' })[t] || (t && t.startsWith('MicrosoftGraph') ? 'Microsoft.Graph.' + (t.includes('Beta') ? 'Beta.' : '') + 'PowerShell.Models.' + t.replace('Beta', '') : t || 'System.Object');
// les dates sont affichées à l'heure de Paris (UTC+1 en décembre), culture fr-FR
const loc = d => new Date(d.getTime() + H);
const fmtDate = d => { const x = loc(d); return `${pad(x.getUTCDate())}/${pad(x.getUTCMonth() + 1)}/${x.getUTCFullYear()} ${pad(x.getUTCHours())}:${pad(x.getUTCMinutes())}:${pad(x.getUTCSeconds())}`; };
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'], MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const fmtLong = d => { const x = loc(d); return `${JOURS[x.getUTCDay()]} ${x.getUTCDate()} ${MOIS[x.getUTCMonth()]} ${x.getUTCFullYear()} ${pad(x.getUTCHours())}:${pad(x.getUTCMinutes())}:${pad(x.getUTCSeconds())}`; };
const isoDate = d => d.toISOString().replace(/\.\d+Z$/, 'Z');
const toDate = v => {
  if (v instanceof Date) return v;
  if (typeof v === 'number') return new Date(v);
  if (typeof v !== 'string') return null;
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(v.trim());
  if (m) return new Date(Date.UTC(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) - H);
  const d = new Date(v); return isNaN(d) ? null : d;
};
const utf8len = s => { let n = 0; for (const ch of String(s)) { const c = ch.codePointAt(0); n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4; } return n; };
function getProp(o, name) {
  if (o == null) return null;
  if (Array.isArray(o)) { if (/^(count|length)$/i.test(name)) return o.length; const r = []; for (const x of o) { const v = getProp(x, name); if (Array.isArray(v)) r.push(...v); else if (v !== undefined && v !== null) r.push(v); } return r.length ? (r.length === 1 ? r[0] : r) : null; }
  if (typeof o === 'string') { if (/^length$/i.test(name)) return o.length; if (/^count$/i.test(name)) return 1; return null; }
  if (o instanceof Date) { const x = loc(o); const m = { year: x.getUTCFullYear(), month: x.getUTCMonth() + 1, day: x.getUTCDate(), hour: x.getUTCHours(), minute: x.getUTCMinutes(), dayofweek: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][x.getUTCDay()], date: new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate()) - H), ticks: o.getTime() * 10000 }; return m[name.toLowerCase()] ?? null; }
  if (isObj(o)) {
    if (o.__t === 'Hashtable') { if (/^count$/i.test(name)) return Object.keys(o).length; if (/^keys$/i.test(name)) return Object.keys(o); if (/^values$/i.test(name)) return Object.values(o); }
    if (o.__t === 'Bytes' && /^(count|length)$/i.test(name)) return utf8len(o.text);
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
const toStr = v => v == null ? '' : v instanceof Date ? fmtDate(v) : typeof v === 'boolean' ? (v ? 'True' : 'False') : Array.isArray(v) ? v.map(toStr).join(' ') : isObj(v) ? (v.__t === 'Hashtable' ? 'System.Collections.Hashtable' : v.__t === 'PSCustomObject' ? '@{' + Object.keys(v).map(k => k + '=' + toStr(v[k])).join('; ') + '}' : v.__t === 'Service' ? v.Name : v.__t === 'TimeSpan' ? `${v.Days}.${pad(v.Hours)}:${pad(v.Minutes)}:00` : TYPE_FULL(v.__t)) : String(v);
function compare(op, a, b, cs) {
  if (Array.isArray(a) && !['contains', 'notcontains', 'in', 'notin', 'join', 'is', 'isnot'].includes(op)) return a.filter(x => truthy(compare(op, x, b, cs)));
  const S = x => (cs ? toStr(x) : toStr(x).toLowerCase());
  const coerce = (x, y) => { if (x instanceof Date) { const d = toDate(y); return [x.getTime(), d ? d.getTime() : NaN]; } if (typeof x === 'number') return [x, Number(y)]; if (typeof x === 'boolean') return [x, typeof y === 'string' ? /^(true|1)$/i.test(y) : !!y]; if (x == null) return [x, y]; return [S(x), y == null ? y : S(y)]; };
  switch (op) {
    case 'eq': { if (a == null || b == null) return a == b; const [x, y] = coerce(a, b); return x === y; }
    case 'ne': { if (a == null || b == null) return a != b; const [x, y] = coerce(a, b); return x !== y; }
    case 'gt': case 'ge': case 'lt': case 'le': { if (a == null) return false; const [x, y] = coerce(a, b); return op === 'gt' ? x > y : op === 'ge' ? x >= y : op === 'lt' ? x < y : x <= y; }
    case 'like': case 'notlike': { const re = new RegExp('^' + toStr(b).replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', cs ? 's' : 'is'); const r = re.test(toStr(a)); return op === 'like' ? r : !r; }
    case 'match': case 'notmatch': { let r; try { r = new RegExp(toStr(b), cs ? '' : 'i').test(toStr(a)); } catch (e) { throw new PSError(`Invalid regular expression pattern: ${b}.`); } return op === 'match' ? r : !r; }
    case 'contains': case 'notcontains': { const arr = Array.isArray(a) ? a : [a]; const r = arr.some(x => truthy(compare('eq', x, b, cs)) || (x == null && b == null)); return op === 'contains' ? r : !r; }
    case 'in': case 'notin': { const arr = Array.isArray(b) ? b : [b]; const r = arr.some(x => truthy(compare('eq', a, x, cs))); return op === 'in' ? r : !r; }
    case 'replace': { const [pat, rep] = Array.isArray(b) ? b : [b, '']; let re; try { re = new RegExp(toStr(pat), cs ? 'g' : 'gi'); } catch (e) { throw new PSError(`The regular expression pattern ${toStr(pat)} is not valid.`); } return toStr(a).replace(re, toStr(rep)); }
    case 'split': return toStr(a).split(new RegExp(toStr(b)));
    case 'join': return (Array.isArray(a) ? a : [a]).map(toStr).join(toStr(b));
  }
  return false;
}
const typeName = o => o == null ? 'null' : Array.isArray(o) ? 'System.Object[]' : o instanceof Date ? 'System.DateTime' : typeof o === 'string' ? 'System.String' : typeof o === 'number' ? (Number.isInteger(o) ? 'System.Int32' : 'System.Double') : typeof o === 'boolean' ? 'System.Boolean' : o.__sb ? 'System.Management.Automation.ScriptBlock' : TYPE_FULL(o.__t);

// ===================================================================== évaluation
function Scope(S, parent, locals) { this.S = S; this.parent = parent; this.v = locals || {}; }
Scope.prototype.get = function (n) { const k = n.toLowerCase(); let s = this; while (s) { if (k in s.v) return s.v[k]; s = s.parent; } return undefined; };
Scope.prototype.set = function (n, val) { const k = n.toLowerCase(); let s = this; while (s) { if (k in s.v) { s.v[k] = val; return; } s = s.parent; } this.v[k] = val; };

function envOf(S) {
  const h = S.host;
  return { computername: h.name, username: h.kind === 'paw' ? h.user : h.kind === 'oobe' ? 'defaultuser0' : 'SYSTEM', userdomain: h.kind === 'paw' ? 'AURORA' : 'NT AUTHORITY', systemroot: 'C:\\Windows', windir: 'C:\\Windows', programfiles: 'C:\\Program Files', programdata: 'C:\\ProgramData', temp: h.kind === 'paw' ? h.home + '\\AppData\\Local\\Temp' : 'C:\\Windows\\Temp', userprofile: h.home, homedrive: 'C:', processor_architecture: 'AMD64', os: 'Windows_NT', path: 'C:\\Windows\\system32;C:\\Windows;C:\\Windows\\System32\\WindowsPowerShell\\v1.0\;C:\\Program Files\\PowerShell\\7\\' };
}
function evalVar(sc, node) {
  const n = node.name.toLowerCase(); const S = sc.S;
  if (n === 'true') return true; if (n === 'false') return false; if (n === 'null') return null;
  if (n === '_' || n === 'psitem') { const v = sc.get('_'); return v === undefined ? null : v; }
  if (node.env) { const v = envOf(S)[n]; return v === undefined ? null : v; }
  if (n === 'home') return S.host.home;
  if (n === 'pwd') return S.cwd;
  if (n === 'lastexitcode') return S.lastExit == null ? null : S.lastExit;
  if (n === '?') return !S.lastErr;
  if (n === 'psversiontable') return S.host.edition === 'Core'
    ? T('Hashtable', { PSVersion: S.host.ps, PSEdition: 'Core', GitCommitId: S.host.ps, OS: 'Microsoft Windows 10.0.26200', Platform: 'Win32NT', PSCompatibleVersions: '{1.0, 2.0, 3.0, 4.0, 5.0, 5.1, 6.0, 7.0}', PSRemotingProtocolVersion: '2.3', SerializationVersion: '1.1.0.1', WSManStackVersion: '3.0' })
    : T('Hashtable', { PSVersion: S.host.ps, PSEdition: 'Desktop', PSCompatibleVersions: '{1.0, 2.0, 3.0, 4.0, 5.0, 5.1.26100.7462}', BuildVersion: '10.0.26100.7462', CLRVersion: '4.0.30319.42000', WSManStackVersion: '3.0', PSRemotingProtocolVersion: '2.3', SerializationVersion: '1.1.0.1' });
  if (n === 'error') return S.errors.slice().reverse().map(e => e.message);
  const v = sc.get(n); return v === undefined ? null : v;
}
function ev(sc, e) {
  switch (e.k) {
    case 'num': return e.v;
    case 'str': return e.v;
    case 'lit': return e.v;
    case 'xstr': return interp(sc, e.raw);
    case 'var': return evalVar(sc, e);
    case 'stmt': { const r = runStatement(sc, e.st); return r.length === 0 ? null : r.length === 1 ? r[0] : r; }
    case 'sub': { const r = runStatements(sc, e.b); return r.length === 0 ? null : r.length === 1 ? r[0] : r; }
    case 'arr': return runStatements(sc, e.b);
    case 'paren': { if (e.p.k === 'assign') { runStatement(sc, e.p); return ev(sc, e.p.target); } const r = e.p.k === 'pipe' ? runPipe(sc, e.p) : runStatement(sc, e.p); return r.length === 0 ? null : r.length === 1 ? r[0] : r; }
    case 'sb': return { __sb: true, b: e.b, src: e.src, sc };
    case 'hash': { const o = T('Hashtable', {}); for (const [k, v] of e.pairs) { const key = toStr(ev(sc, k)); const r = v.k === 'pipe' ? runPipe(sc, v) : (runStatement(sc, v) || []); const single = v.k === 'pipe' && v.els.length === 1 && v.els[0].k === 'expr' && v.els[0].e.k === 'arr'; o[key] = r.length === 0 ? (single ? [] : null) : r.length === 1 && !single ? r[0] : r; } return o; }
    case 'array': return e.items.map(x => ev(sc, x));
    case 'not': return !truthy(ev(sc, e.a));
    case 'neg': return -Number(ev(sc, e.a));
    case 'logic': { const a = truthy(ev(sc, e.a)); if (e.op === 'and') return a && truthy(ev(sc, e.b)); if (e.op === 'or') return a || truthy(ev(sc, e.b)); return a !== truthy(ev(sc, e.b)); }
    case 'cmp': { const a = ev(sc, e.a), b = ev(sc, e.b); if (e.op === 'is' || e.op === 'isnot') { const r = typeIs(a, toStr(b)); return e.op === 'is' ? r : !r; } return compare(e.op, a, b, e.cs); }
    case 'arith': {
      const a = ev(sc, e.a), b = ev(sc, e.b);
      if (e.op === '+') { if (Array.isArray(a)) return a.concat(Array.isArray(b) ? b : [b]); if (a instanceof Date) return new Date(a.getTime() + Number(b)); if (typeof a === 'string') return a + toStr(b); if (isObj(a) && a.__t === 'Hashtable') return T('Hashtable', Object.assign({}, a, b)); return Number(a) + Number(b); }
      if (e.op === '-') { if (a instanceof Date && b instanceof Date) { const ms = a - b; return T('TimeSpan', { Days: Math.trunc(ms / D), Hours: Math.trunc((ms % D) / H), Minutes: Math.trunc((ms % H) / MIN), TotalDays: ms / D, TotalHours: ms / H, TotalMinutes: ms / MIN }); } return Number(a) - Number(b); }
      if (e.op === '*') { if (typeof a === 'string') return a.repeat(Number(b)); return Number(a) * Number(b); }
      if (e.op === '/') return Number(a) / Number(b);
      return Number(a) % Number(b);
    }
    case 'member': { const o = ev(sc, e.o); return getProp(o, e.name); }
    case 'index': { const o = ev(sc, e.o), i = ev(sc, e.idx); if (o == null) throw new PSError('Cannot index into a null array.'); if (Array.isArray(o)) { if (Array.isArray(i)) return i.map(k => o[k < 0 ? o.length + k : k]); const k = Number(i); return o[k < 0 ? o.length + k : k] ?? null; } if (typeof o === 'string') return o[Number(i)] ?? null; if (isObj(o)) { if (typeof i === 'number' && o.__t !== 'Hashtable') return i === 0 || i === -1 ? o : null; return getProp(o, toStr(i)); } return null; }
    case 'call': return callMethod(sc, e);
    case 'static': return staticMember(sc, e.type, e.member);
    case 'cast': {
      const v = ev(sc, e.a);
      switch (e.type) {
        case 'int': case 'int32': case 'int64': case 'long': { const n = Math.round(Number(v)); if (isNaN(n)) throw new PSError(`Cannot convert value "${toStr(v)}" to type "System.Int32". Error: "Input string was not in a correct format."`); return n; }
        case 'string': return toStr(v);
        case 'bool': case 'boolean': return truthy(v);
        case 'datetime': { const d = toDate(v); if (!d) throw new PSError(`Cannot convert value "${toStr(v)}" to type "System.DateTime".`); return d; }
        case 'array': case 'object[]': case 'string[]': return Array.isArray(v) ? v : v == null ? [] : [v];
        case 'version': case 'system.version': return toStr(v);
        case 'pscustomobject': if (isObj(v)) { const o = T('PSCustomObject', {}); for (const k of Object.keys(v)) o[k] = v[k]; return o; } return v;
        default: return v;
      }
    }
  }
  throw new PSError('Expression non prise en charge dans ce terminal simulé.');
}
const typeIs = (v, t) => { t = t.replace(/^\[|\]$/g, '').toLowerCase(); if (t === 'string') return typeof v === 'string'; if (t === 'int' || t === 'int32') return Number.isInteger(v); if (t === 'array') return Array.isArray(v); if (t === 'datetime') return v instanceof Date; if (t === 'bool') return typeof v === 'boolean'; if (t === 'hashtable') return isObj(v) && v.__t === 'Hashtable'; return isObj(v) && TYPE_FULL(v.__t).toLowerCase().endsWith(t); };
function interp(sc, raw) {
  let out = '', i = 0;
  while (i < raw.length) {
    const c = raw[i];
    if (c === '\u0001') { out += raw[i + 1] === 'Q' ? '"' : '$'; i += 2; continue; }
    if (c === '$' && raw[i + 1] === '(') { let depth = 0, k = i + 1; for (; k < raw.length; k++) { if (raw[k] === '(') depth++; else if (raw[k] === ')') { depth--; if (!depth) break; } } const inner = raw.slice(i + 2, k); const r = runStatements(sc, parse(inner)); out += r.map(toStr).join(' '); i = k + 1; continue; }
    if (c === '$' && /[A-Za-z_{]/.test(raw[i + 1] || '')) { const m = /^\$(\{[^}]+\}|env:[A-Za-z_]\w*|[A-Za-z_]\w*)/.exec(raw.slice(i)); const nm = m[1].replace(/^\{|\}$/g, ''); const v = evalVar(sc, { name: nm.replace(/^env:/i, ''), env: /^env:/i.test(nm) }); out += Array.isArray(v) ? v.map(toStr).join(' ') : toStr(v); i += m[0].length; continue; }
    out += c; i++;
  }
  return out;
}
const bytes = text => T('Bytes', { text: String(text) });
function staticMember(sc, type, member) {
  const m = member.toLowerCase(); const t = type.replace(/^system\./, '');
  if (t === 'datetime') { if (m === 'now' || m === 'utcnow') return new Date(sc.S.L.now); if (m === 'today') { const x = loc(new Date(sc.S.L.now)); return new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate()) - H); } }
  if (t === 'math' && m === 'pi') return Math.PI;
  if (t === 'text.encoding' && (m === 'utf8' || m === 'unicode' || m === 'ascii')) return T('Encoding', { EncodingName: m === 'utf8' ? 'Unicode (UTF-8)' : m === 'ascii' ? 'US-ASCII' : 'Unicode', WebName: m === 'utf8' ? 'utf-8' : m === 'ascii' ? 'us-ascii' : 'utf-16', CodePage: m === 'utf8' ? 65001 : m === 'ascii' ? 20127 : 1200 });
  if (t === 'net.securityprotocoltype') return member;
  if (t === 'net.servicepointmanager' && m === 'securityprotocol') return 'Tls12';
  if (t === 'environment' && m === 'machinename') return sc.S.host.name;
  if (t === 'environment' && m === 'username') return envOf(sc.S).username;
  if (t === 'string' && m === 'empty') return '';
  throw new PSError(`Unable to find type [${type}].`);
}
function callMethod(sc, e) {
  if (e.o.k === 'static' && e.o.member === undefined) {
    const t = e.o.type.replace(/^system\./, ''), m = e.name.toLowerCase(); const args = e.args.map(a => ev(sc, a));
    if (t === 'math') { const f = Math[m]; if (f) return f(...args.map(Number)); }
    if (t === 'datetime' && m === 'parse') { const d = toDate(toStr(args[0])); if (!d) throw new PSError(`Exception calling "Parse" with "1" argument(s): "String '${toStr(args[0])}' was not recognized as a valid DateTime."`); return d; }
    if (t === 'string' && m === 'isnullorempty') return !args[0];
    if (t === 'string' && m === 'join') return (Array.isArray(args[1]) ? args[1] : [args[1]]).map(toStr).join(toStr(args[0]));
    if (t === 'guid' && m === 'newguid') return gid('g' + sc.S.L.seq++);
    if (t === 'convert' && m === 'tobase64string') { const b = args[0]; if (!isBytes(b)) throw new PSError(`Cannot convert argument "inArray", with value: "${toStr(b)}", for "ToBase64String" to type "System.Byte[]": "Cannot convert value "${toStr(b)}" to type "System.Byte". Error: "Input string was not in a correct format.""`); return INT.b64encode(b.text); }
    if (t === 'convert' && m === 'frombase64string') { const s = toStr(args[0]); const txt = /^[A-Za-z0-9+/=\s]*$/.test(s) && s.replace(/\s/g, '').length % 4 === 0 ? INT.b64decode(s) : null; if (txt == null) throw new PSError('Exception calling "FromBase64String" with "1" argument(s): "The input is not a valid Base-64 string as it contains a non-base 64 character, more than two padding characters, or an illegal character among the padding characters."'); return bytes(txt); }
    if (t === 'io.file' && m === 'readalltext') return readFile(sc.S, toStr(args[0]), 'ReadAllText');
    if (t === 'io.path' && m === 'getfilename') return toStr(args[0]).split('\\').pop();
    if (t === 'io.path' && m === 'combine') return args.map(toStr).join('\\').replace(/\\{2,}/g, '\\');
    throw new PSError(`Method invocation failed because [${e.o.type}] does not contain a method named '${e.name}'.`);
  }
  const o = ev(sc, e.o); const args = e.args.map(a => ev(sc, a)); const m = e.name.toLowerCase();
  if (o instanceof Date) {
    const add = ms => new Date(o.getTime() + ms);
    if (m === 'adddays') return add(Number(args[0]) * D); if (m === 'addhours') return add(Number(args[0]) * H); if (m === 'addminutes') return add(Number(args[0]) * MIN);
    if (m === 'addmonths') { const d = new Date(o); d.setUTCMonth(d.getUTCMonth() + Number(args[0])); return d; }
    if (m === 'tostring') { const x = loc(o); if (args[0]) { const f = String(args[0]); if (/^[oO]$/.test(f)) return isoDate(o).replace('Z', '.0000000Z'); return f.replace(/yyyy/g, x.getUTCFullYear()).replace(/MM/g, pad(x.getUTCMonth() + 1)).replace(/dd/g, pad(x.getUTCDate())).replace(/HH/g, pad(x.getUTCHours())).replace(/mm/g, pad(x.getUTCMinutes())).replace(/ss/g, pad(x.getUTCSeconds())); } return fmtDate(o); }
    if (m === 'touniversaltime' || m === 'tolocaltime') return o;
  }
  if (typeof o === 'string') {
    switch (m) {
      case 'toupper': return o.toUpperCase(); case 'tolower': return o.toLowerCase(); case 'trim': return o.trim(); case 'trimend': return o.replace(/\s+$/, ''); case 'trimstart': return o.replace(/^\s+/, '');
      case 'startswith': return o.startsWith(toStr(args[0])); case 'endswith': return o.endsWith(toStr(args[0])); case 'contains': return o.includes(toStr(args[0]));
      case 'replace': return o.split(toStr(args[0])).join(toStr(args[1])); case 'split': return o.split(toStr(args[0])); case 'substring': return args.length > 1 ? o.substr(Number(args[0]), Number(args[1])) : o.slice(Number(args[0]));
      case 'indexof': return o.indexOf(toStr(args[0])); case 'tostring': return o; case 'padright': return o.padEnd(Number(args[0])); case 'padleft': return o.padStart(Number(args[0]));
    }
  }
  if (isObj(o) && o.__t === 'Encoding') { if (m === 'getbytes') return bytes(toStr(args[0])); if (m === 'getstring') { if (!isBytes(args[0])) throw new PSError('Cannot convert argument "bytes" to type "System.Byte[]".'); return args[0].text; } }
  if (Array.isArray(o)) { if (m === 'contains') return o.some(x => x === args[0] || toStr(x).toLowerCase() === toStr(args[0]).toLowerCase()); if (m === 'where' && args[0] && args[0].__sb) return o.filter(x => truthy(runSB(sc, args[0], x))); if (m === 'foreach' && args[0] && args[0].__sb) return o.map(x => runSB(sc, args[0], x)).flat(); if (m === 'count') return o.length; }
  if (isObj(o)) {
    if (o.__t === 'Hashtable' && m === 'containskey') return Object.keys(o).some(k => k.toLowerCase() === toStr(args[0]).toLowerCase());
    if (o.__t === 'Hashtable' && m === 'add') { if (Object.keys(o).some(k => k.toLowerCase() === toStr(args[0]).toLowerCase())) throw new PSError(`Exception calling "Add" with "2" argument(s): "Item has already been added. Key in dictionary: '${toStr(args[0])}'  Key being added: '${toStr(args[0])}'"`); o[toStr(args[0])] = args[1]; return undefined; }
    if (o.__t === 'Hashtable' && m === 'remove') { const k = Object.keys(o).find(x => x.toLowerCase() === toStr(args[0]).toLowerCase()); if (k) delete o[k]; return undefined; }
    if (m === 'tostring') return toStr(o);
  }
  if (typeof o === 'number' && m === 'tostring') return String(o);
  throw new PSError(`Method invocation failed because [${typeName(o)}] does not contain a method named '${e.name}'.`);
}
function runSB(sc, sb, item, extra) {
  const s2 = new Scope(sc.S, sb.sc || sc, Object.assign({ _: item }, extra || {}));
  const r = runStatements(s2, sb.b);
  return r.length === 0 ? null : r.length === 1 ? r[0] : r;
}
function runStatements(sc, list) { const out = []; for (const st of list) { const r = runStatement(sc, st); if (r) out.push(...r); } return out; }
function runStatement(sc, st) {
  if (st.k === 'assign') {
    const r = runPipe(sc, st.val);
    const isArrLit = st.val.els.length === 1 && st.val.els[0].k === 'expr' && st.val.els[0].e.k === 'arr';
    let val = r.length === 0 ? (isArrLit ? [] : null) : r.length === 1 && !isArrLit ? r[0] : r;
    if (st.target.k === 'static') return [];
    if (st.op !== '=') { const old = ev(sc, st.target); if (st.op === '+=') val = Array.isArray(old) ? old.concat(Array.isArray(val) ? val : [val]) : typeof old === 'string' ? old + toStr(val) : old == null ? val : (isObj(old) && old.__t === 'Hashtable') ? T('Hashtable', Object.assign({}, old, val)) : Number(old) + Number(val); else val = Number(old) - Number(val); }
    if (st.target.k === 'var') { if (/^(true|false|null)$/i.test(st.target.name)) throw new PSError(`Cannot overwrite variable ${st.target.name} because it is read-only or constant.`); sc.set(st.target.name, val); }
    else if (st.target.k === 'member') setProp(ev(sc, st.target.o), st.target.name, val);
    else if (st.target.k === 'index') { const o = ev(sc, st.target.o), i = ev(sc, st.target.idx); if (Array.isArray(o)) o[Number(i)] = val; else setProp(o, toStr(i), val); }
    return [];
  }
  if (st.k === 'foreach') { const coll = runPipe(sc, st.coll); const out = []; for (const it of coll) { sc.set(st.v, it); out.push(...runStatements(sc, st.body)); } return out; }
  if (st.k === 'if') { for (const [c, b] of st.branches) { const r = runPipe(sc, c); if (truthy(r.length === 1 ? r[0] : r)) return runStatements(sc, b); } return st.els ? runStatements(sc, st.els) : []; }
  if (st.k === 'exit') {
    const v = st.val ? runPipe(sc, st.val) : [];
    if (st.kw === 'return') { sc.S.ret = v; throw new ExitSignal(null); }
    throw new ExitSignal(v.length ? (Number(v[0]) || 0) : 0);
  }
  return runPipe(sc, st);
}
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
const SWITCHES = new Set(['all', 'nowelcome', 'autosize', 'descending', 'unique', 'notypeinformation', 'force', 'usedevicecode', 'passthru', 'wrap', 'listavailable', 'full', 'detailed', 'examples', 'online', 'confirm', 'whatif', 'sum', 'average', 'maximum', 'minimum', 'compress', 'append', 'casesensitive', 'eq', 'ne', 'like', 'match', 'gt', 'lt', 'ge', 'le', 'notlike', 'notmatch', 'contains', 'notcontains', 'in', 'raw', 'help', 'securityenabled', 'mailenabled', 'includepasswords', 'asplaintext', 'includehistory', 'recurse', 'quickscan', 'keepenrollmentdata', 'keepuserdata', 'assign', 'nonewline', 'simplematch', 'quiet', 'list']);
function evArg(sc, v) { if (v.k === 'lit') return v.v; return ev(sc, v); }
function bindArgs(sc, node) {
  const merged = {}; const order = node.args; const out = { named: merged, pos: [], raw: [], rawNames: {} };
  for (let k = 0; k < order.length; k++) {
    const a = order[k];
    if (a.k === 'param') {
      const n = a.n.toLowerCase(); out.raw.push('-' + a.n); out.rawNames[n] = a.n;
      if (a.v !== undefined) { merged[n] = evArg(sc, a.v); out.raw[out.raw.length - 1] += ':' + toStr(merged[n]); continue; }
      const nx = order[k + 1];
      if (nx && nx.k === 'arg' && !SWITCHES.has(n)) { merged[n] = evArg(sc, nx.v); out.raw.push(toStr(merged[n])); k++; continue; }
      merged[n] = true; merged['__sw_' + n] = true;
    } else { const v = evArg(sc, a.v); out.pos.push(v); out.raw.push(Array.isArray(v) ? v.map(toStr).join(',') : toStr(v)); }
  }
  return out;
}
const pget = (b, ...names) => { for (const n of names) { const k = n.toLowerCase(); if (k in b.named) return b.named[k]; } return undefined; };
const arr = v => v == null ? [] : Array.isArray(v) ? v : [v];
const listArg = v => arr(v).flatMap(x => typeof x === 'string' ? x.split(',') : [x]).map(x => typeof x === 'string' ? x.trim() : x).filter(x => x !== '');

// ===================================================================== formatage
const VIEWS = {
  MicrosoftGraphManagedDevice: ['Id', 'DeviceName', 'ComplianceState', 'OperatingSystem', 'OSVersion', 'UserPrincipalName'],
  MicrosoftGraphDeviceCompliancePolicy: ['Id', 'DisplayName', 'Description', 'LastModifiedDateTime', 'Version'],
  MicrosoftGraphDeviceComplianceDeviceStatus: ['DeviceDisplayName', 'UserName', 'Status', 'LastReportedDateTime'],
  MicrosoftGraphDeviceConfiguration: ['Id', 'DisplayName', 'Description', 'LastModifiedDateTime', 'Version'],
  MicrosoftGraphDeviceCompliancePolicyAssignment: ['Id', 'Target'],
  MicrosoftGraphDeviceConfigurationAssignment: ['Id', 'Target'],
  MicrosoftGraphBetaDeviceManagementConfigurationPolicy: ['Id', 'Name', 'Platforms', 'Technologies', 'SettingCount', 'IsAssigned'],
  MicrosoftGraphBetaDeviceManagementConfigurationPolicyAssignment: ['Id', 'Source', 'Target'],
  MicrosoftGraphWindowsAutopilotDeviceIdentity: ['Id', 'SerialNumber', 'GroupTag', 'Model', 'EnrollmentState', 'DeploymentProfileAssignmentStatus'],
  MicrosoftGraphBetaWindowsAutopilotDeploymentProfile: ['Id', 'DisplayName', 'DeviceNameTemplate', 'Language', 'CreatedDateTime'],
  MicrosoftGraphBetaWindowsAutopilotDeploymentProfileAssignment: ['Id', 'Source', 'Target'],
  MicrosoftGraphBetaDeviceHealthScript: ['Id', 'DisplayName', 'Publisher', 'RunAsAccount', 'RunAs64Bit', 'Version'],
  MicrosoftGraphBetaDeviceHealthScriptDeviceState: ['Id', 'DetectionState', 'RemediationState', 'LastStateUpdateDateTime'],
  MicrosoftGraphBetaWindowsFeatureUpdateProfile: ['Id', 'DisplayName', 'FeatureUpdateVersion', 'EndOfSupportDate'],
  MicrosoftGraphBetaDeviceAndAppManagementAssignmentFilter: ['Id', 'DisplayName', 'Platform', 'Rule'],
  MicrosoftGraphGroup: ['DisplayName', 'Id', 'MailNickname', 'Description', 'GroupTypes'],
  MicrosoftGraphDirectoryObject: ['Id', 'DeletedDateTime'],
  MicrosoftGraphDevice: ['Id', 'DeviceId', 'DisplayName', 'OperatingSystem', 'TrustType', 'IsCompliant'],
  MicrosoftGraphBitlockerRecoveryKey: ['Id', 'CreatedDateTime', 'DeviceId', 'VolumeType'],
  MicrosoftGraphDeviceLocalCredentialInfo: ['Id', 'DeviceName', 'LastBackupDateTime', 'RefreshDateTime'],
  MicrosoftGraphConditionalAccessPolicy: ['Id', 'CreatedDateTime', 'DisplayName', 'ModifiedDateTime', 'State'],
  MicrosoftGraphMobileApp: ['Id', 'DisplayName', 'Publisher', 'CreatedDateTime', 'IsAssigned'],
  MicrosoftGraphMobileAppAssignment: ['Id', 'Intent', 'Target'],
  MicrosoftGraphAuditEvent: ['ActivityDateTime', 'Activity', 'Category', 'ActivityResult'],
  MicrosoftGraphUser: ['DisplayName', 'Id', 'Mail', 'UserPrincipalName'],
  CommandInfo: ['CommandType', 'Name', 'Version', 'Source'],
  ModuleInfo: ['ModuleType', 'Version', 'PreRelease', 'Name', 'ExportedCommands'],
  GroupInfo: ['Count', 'Name', 'Group'],
  HistoryInfo: ['Id', 'Duration', 'CommandLine'],
  Service: ['Status', 'Name', 'DisplayName'],
  FirewallProfile: ['Name', 'Enabled', 'DefaultInboundAction', 'DefaultOutboundAction', 'AllowInboundRules', 'NotifyOnListen', 'LogFileName'],
  BitLockerVolume: ['ComputerName', 'MountPoint', 'EncryptionMethod', 'AutoUnlockEnabled', 'AutoUnlockKeyStored', 'MetadataVersion', 'VolumeStatus', 'ProtectionStatus', 'LockStatus', 'EncryptionPercentage', 'WipePercentage', 'VolumeType', 'CapacityGB', 'KeyProtector'],
  KeyProtector: ['KeyProtectorId', 'AutoUnlockProtector', 'KeyProtectorType', 'KeyFileName', 'RecoveryPassword', 'KeyCertificateType', 'Thumbprint'],
  ScheduledTask: ['TaskPath', 'TaskName', 'State'],
  LapsPassword: ['DeviceName', 'DeviceId', 'Account', 'Password', 'PasswordExpirationTime', 'PasswordUpdateTime'],
  FileInfo: ['Mode', 'LastWriteTime', 'Length', 'Name'],
  Row: ['Name', 'Value'],
};
const LISTVIEW = new Set(['AuthContext', 'MeasureInfo', 'TimeSpan', 'MicrosoftGraphDeviceManagement', 'MicrosoftGraphDeviceCompliancePolicyDeviceStateSummary', 'BitLockerVolume', 'KeyProtector', 'MpComputerStatus', 'LapsPassword', 'FirewallProfile']);
const W = 118;
const cell = v => { if (v == null) return ''; if (Array.isArray(v)) return '{' + v.map(x => isObj(x) ? (x.__t === 'Hashtable' ? 'System.Collections.Hashtable' : TYPE_FULL(x.__t)) : toStr(x)).join(', ') + '}'; if (isObj(v)) return v.__t === 'PSCustomObject' ? toStr(v) : v.__t === 'Hashtable' ? '{' + Object.keys(v).join(', ') + '}' : TYPE_FULL(v.__t); return toStr(v); };
function fmtTable(objs, cols) {
  if (!objs.length) return '';
  const rows = objs.map(o => cols.map(c => cell(o == null ? null : getProp(o, c)).replace(/\n/g, ' ')));
  const nums = cols.map((c, i) => rows.every(r => r[i] === '' || /^-?\d+(\.\d+)?$/.test(r[i])) && rows.some(r => r[i] !== ''));
  const w = cols.map((c, i) => Math.max(c.length, ...rows.map(r => r[i].length)));
  const total = () => w.reduce((a, b) => a + b, 0) + w.length - 1;
  let guard = 0;
  while (total() > W && guard++ < 200) { const mx = Math.max(...w.slice(0, -1).concat([0])); const j = w.lastIndexOf(mx, w.length - 2 >= 0 ? w.length - 2 : 0); if (mx <= 8 || j < 0) { w[w.length - 1] = Math.max(8, W - (total() - w[w.length - 1])); break; } w[j] = Math.max(8, w[j] - Math.ceil((total() - W) / 2)); }
  const fit = (s, n, i) => s.length > n ? s.slice(0, Math.max(1, n - 1)) + '…' : (nums[i] ? s.padStart(n) : s.padEnd(n));
  const lines = ['', cols.map((c, i) => fit(c, w[i], i)).join(' ').trimEnd(), cols.map((c, i) => fit('-'.repeat(c.length), w[i], i)).join(' ').trimEnd()];
  for (const r of rows) lines.push(r.map((x, i) => fit(x, w[i], i)).join(' ').trimEnd());
  lines.push('');
  return lines.join('\n');
}
function fmtList(objs, cols) {
  const out = [''];
  for (const o of objs) {
    if (!isObj(o)) { out.push(toStr(o)); continue; }
    const keys = cols || Object.keys(o);
    const w = Math.max(...keys.map(k => k.length));
    for (const k of keys) out.push(k.padEnd(w) + ' : ' + cell(getProp(o, k)).replace(/\n/g, '\n' + ' '.repeat(w + 3)));
    out.push('');
  }
  return out.join('\n');
}
function render(values) {
  const vals = values.filter(v => v !== undefined && v !== null);
  if (!vals.length) return '';
  const out = []; let i = 0;
  while (i < vals.length) {
    const v = vals[i];
    if (isObj(v) && v.__fmt) { out.push(v.text); i++; continue; }
    if (isBytes(v)) { const enc = INT.utf8Bytes(v.text); out.push(enc.slice(0, 24).join('\n') + (enc.length > 24 ? `\n… (${enc.length} octets)` : '')); i++; continue; }
    if (v instanceof Date) { out.push('\n' + fmtLong(v) + '\n'); i++; continue; }
    if (!isObj(v)) { out.push(Array.isArray(v) ? v.map(x => x instanceof Date ? fmtLong(x) : toStr(x)).join('\n') : toStr(v)); i++; continue; }
    let j = i; while (j < vals.length && isObj(vals[j]) && !vals[j].__fmt && vals[j].__t === v.__t && (v.__t !== 'PSCustomObject' || Object.keys(vals[j]).join() === Object.keys(v).join())) j++;
    const grp = vals.slice(i, j); i = j;
    if (v.__t === 'Hashtable') { for (const h of grp) out.push(fmtTable(Object.keys(h).map(k => T('Row', { Name: k, Value: h[k] })), ['Name', 'Value'])); continue; }
    if (v.__t === 'FileInfo') { const byDir = new Map(); for (const f of grp) { if (!byDir.has(f.DirectoryName)) byDir.set(f.DirectoryName, []); byDir.get(f.DirectoryName).push(f); } for (const [dn, fs] of byDir) out.push('\n    Directory: ' + dn + '\n' + fmtTable(fs, VIEWS.FileInfo)); continue; }
    if (v.__t === 'BitLockerVolume') { out.push(blTable(grp)); continue; } // vue par défaut du module BitLocker (tableau groupé par ordinateur)
    if (LISTVIEW.has(v.__t)) { out.push(fmtList(grp, VIEWS[v.__t])); continue; }
    const cols = VIEWS[v.__t] || Object.keys(v);
    if (!VIEWS[v.__t] && cols.length > 4) out.push(fmtList(grp, cols)); else out.push(fmtTable(grp, cols));
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '\n').replace(/\n+$/, '\n');
}
const fmtObj = text => T('Fmt', { __fmt: true, text });
const blTable = grp => {
  const W = [15, 5, 10, 22, 10, 25, 10, 10]; const row = c => c.map((x, k) => k === 2 ? String(x).padStart(W[k]) : String(x).padEnd(W[k])).join(' ').replace(/\s+$/, '');
  const pc = v => (v.KeyProtector || []).map(p => p.KeyProtectorType);
  return '\n   ComputerName: ' + grp[0].ComputerName + '\n\n' + row(['VolumeType', 'Mount', 'CapacityGB', 'VolumeStatus', 'Encryption', 'KeyProtector', 'AutoUnlock', 'Protection']) + '\n' + row(['', 'Point', '', '', 'Percentage', '', 'Enabled', 'Status']) + '\n' + row(['----------', '-----', '----------', '------------', '----------', '------------', '----------', '----------']) + '\n'
    + grp.map(v => row([v.VolumeType, v.MountPoint, Number(v.CapacityGB).toFixed(2), v.VolumeStatus, v.EncryptionPercentage, pc(v).length ? '{' + pc(v).join(', ') + '}' : '{}', v.AutoUnlockEnabled == null ? '' : v.AutoUnlockEnabled, v.ProtectionStatus])).join('\n') + '\n';
};

// ===================================================================== système de fichiers des postes (L.files[hôte])
const BASEDIRS = ['C:\\Windows', 'C:\\Windows\\system32', 'C:\\Windows\\Temp', 'C:\\Program Files', 'C:\\ProgramData', 'C:\\Users', 'C:\\Temp'];
const DIRMARK = '\u0000DIR';
const FS = S => S.L.files[S.host.name] || (S.L.files[S.host.name] = {});
function resolvePath(S, p) {
  p = String(p == null ? '' : p).trim().replace(/^["']|["']$/g, '').replace(/\//g, '\\');
  if (!p || p === '.') return S.cwd;
  if (p[0] === '~') p = S.host.home + p.slice(1);
  if (/^[A-Za-z]:$/.test(p)) p += '\\';
  if (/^\\/.test(p)) p = 'C:' + p;
  if (!/^[A-Za-z]:\\/.test(p)) p = S.cwd.replace(/\\$/, '') + '\\' + p;
  const parts = []; for (const seg of p.slice(3).split('\\')) { if (!seg || seg === '.') continue; if (seg === '..') parts.pop(); else parts.push(seg); }
  return p.slice(0, 2).toUpperCase() + '\\' + parts.join('\\');
}
const fileKey = (S, abs) => Object.keys(FS(S)).find(k => lc(k) === lc(abs) && FS(S)[k] !== DIRMARK);
function isDir(S, abs) {
  const a = lc(abs).replace(/\\$/, '');
  if (/^[a-z]:$/.test(a)) return true;
  if (BASEDIRS.concat([S.host.home]).some(d => lc(d) === a || lc(d).startsWith(a + '\\'))) return true;
  return Object.keys(FS(S)).some(k => lc(k).replace(/\\$/, '') === a && FS(S)[k] === DIRMARK || lc(k).startsWith(a + '\\'));
}
function readFile(S, p, cmd) {
  const abs = resolvePath(S, p); const k = fileKey(S, abs);
  if (!k) { if (isDir(S, abs)) throw new PSError(`Unable to get content because it is a directory: '${abs}'. Please use 'Get-ChildItem' instead.`, { cmd }); throw new PSError(`Cannot find path '${abs}' because it does not exist.`, { cmd }); }
  return FS(S)[k];
}
function writeFile(S, p, text, append, cmd) {
  const abs = resolvePath(S, p); const parent = abs.replace(/\\[^\\]+$/, '');
  if (!isDir(S, parent)) throw new PSError(`Could not find a part of the path '${abs}'.`, { cmd });
  if (isDir(S, abs) && !fileKey(S, abs)) throw new PSError(`Access to the path '${abs}' is denied.`, { cmd });
  const k = fileKey(S, abs) || abs;
  FS(S)[k] = (append && FS(S)[k] ? FS(S)[k] : '') + text;
  INT.ev(S.L, 'file-write', { host: S.host.name, path: k });
  return k;
}
const fileObj = (S, k, dir) => { const name = k.replace(/\\$/, '').split('\\').pop(); const content = FS(S)[k]; return T('FileInfo', { Mode: dir ? 'd----' : '-a---', LastWriteTime: new Date(S.L.now - (dir ? 3 : 1) * H), Length: dir ? null : (/^\u0000MZ|^\u0000intunewin/.test(content || '') ? 50544128 : utf8len(content || '')), Name: name, FullName: k.replace(/\\$/, ''), DirectoryName: k.replace(/\\$/, '').replace(/\\[^\\]+$/, ''), Extension: dir ? '' : (/\.[^.\\]+$/.exec(name) || [''])[0] }); };
function listDir(S, abs) {
  const a = lc(abs).replace(/\\$/, ''); const seen = new Map();
  const consider = (full, isD) => { const lf = lc(full).replace(/\\$/, ''); if (!lf.startsWith(a + '\\')) return; const rest = full.replace(/\\$/, '').slice(abs.replace(/\\$/, '').length + 1); if (!rest) return; const first = rest.split('\\')[0]; const child = abs.replace(/\\$/, '') + '\\' + first; const d = isD || rest.includes('\\'); if (first === '.keep') return; if (!seen.has(lc(child)) || d) seen.set(lc(child), { k: d ? child + '\\' : (fileKey(S, child) || child), d }); };
  for (const k of Object.keys(FS(S))) consider(k, FS(S)[k] === DIRMARK);
  for (const d of BASEDIRS.concat([S.host.home])) consider(d, true);
  return Array.from(seen.values()).sort((x, y) => (x.d === y.d ? x.k.localeCompare(y.k) : x.d ? -1 : 1));
}

// ===================================================================== pont Microsoft Graph
const HTTP = { 400: 'BadRequest', 401: 'Unauthorized', 403: 'Forbidden', 404: 'NotFound', 405: 'MethodNotAllowed' };
const HTTPTXT = { 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed' };
function needModule(S, cmd) { if (S.host.kind !== 'paw') throw new PSError(`The term '${cmd}' is not recognized as the name of a cmdlet, function, script file, or operable program. Check the spelling of the name, or if a path was included, verify that the path is correct and try again.`, { cmd, notfound: true }); }
function gcall(S, cmd, method, url, body) {
  try { S.L.actor = INT.ADMIN; return INT.graph(S.L, method, url, body === undefined ? undefined : body); }
  catch (e) { if (e instanceof INT.GraphError) { if (e.status === 401) throw new PSError(e.message, { cmd: cmd.split('_')[0] }); throw new PSError(e.message, { cmd, graph: true, status: e.status, code: e.code }); } throw e; }
}
// valeur PowerShell -> JSON envoyé à Graph
function toJson(v) {
  if (v instanceof Date) return isoDate(v);
  if (Array.isArray(v)) return v.map(toJson);
  if (isBytes(v)) return INT.b64encode(v.text);
  if (isObj(v)) { const o = {}; for (const k of Object.keys(v)) { if (k === 'AdditionalProperties' && isObj(v[k])) { Object.assign(o, toJson(v[k])); continue; } o[/^MicrosoftGraph/.test(v.__t || '') ? k.charAt(0).toLowerCase() + k.slice(1) : k] = toJson(v[k]); } return o; }
  return v;
}
// JSON de Graph -> objet du SDK (PascalCase, dates, propriétés hors modèle dans AdditionalProperties)
const PASCAL = { osversion: 'OSVersion', azureaddeviceid: 'AzureAdDeviceId', azureadregistered: 'AzureAdRegistered', easactivated: 'EasActivated', wifimacaddress: 'WiFiMacAddress', azureactivedirectorydeviceid: 'AzureActiveDirectoryDeviceId', runas64bit: 'RunAs64Bit' };
const pascal = k => PASCAL[lc(k)] || (k.charAt(0).toUpperCase() + k.slice(1));
const NESTED = { conditions: 'MicrosoftGraphConditionalAccessConditionSet', users: 'MicrosoftGraphConditionalAccessUsers', applications: 'MicrosoftGraphConditionalAccessApplications', platforms: 'MicrosoftGraphConditionalAccessPlatforms', grantControls: 'MicrosoftGraphConditionalAccessGrantControls', target: 'MicrosoftGraphDeviceAndAppManagementAssignmentTarget', actor: 'MicrosoftGraphAuditActor', managedDevice: 'MicrosoftGraphManagedDevice', runSchedule: 'MicrosoftGraphDeviceHealthScriptRunSchedule', templateReference: 'MicrosoftGraphDeviceManagementConfigurationPolicyTemplateReference', outOfBoxExperienceSettings: 'MicrosoftGraphOutOfBoxExperienceSettings', outOfBoxExperienceSetting: 'MicrosoftGraphOutOfBoxExperienceSetting', settings: 'MicrosoftGraphDeviceManagementSettings', installExperience: 'MicrosoftGraphWin32LobAppInstallExperience', intuneBrand: 'MicrosoftGraphIntuneBrand', credentials: 'MicrosoftGraphDeviceLocalCredential', deviceActionResults: 'MicrosoftGraphDeviceActionResult', resources: 'MicrosoftGraphAuditResource', settingInstance: 'MicrosoftGraphDeviceManagementConfigurationSettingInstance' };
const BASE = {
  MicrosoftGraphDeviceCompliancePolicy: ['id', 'createdDateTime', 'description', 'displayName', 'lastModifiedDateTime', 'roleScopeTagIds', 'version'],
  MicrosoftGraphDeviceConfiguration: ['id', 'createdDateTime', 'description', 'displayName', 'lastModifiedDateTime', 'roleScopeTagIds', 'version', 'supportsScopeTags'],
  MicrosoftGraphMobileApp: ['id', 'createdDateTime', 'description', 'displayName', 'isFeatured', 'lastModifiedDateTime', 'publisher', 'publishingState', 'isAssigned'],
  MicrosoftGraphBetaWindowsAutopilotDeploymentProfile: ['id', 'createdDateTime', 'description', 'displayName', 'deviceNameTemplate', 'deviceType', 'enableWhiteGlove', 'extractHardwareHash', 'language', 'lastModifiedDateTime', 'roleScopeTagIds', 'managementServiceAppId', 'outOfBoxExperienceSettings', 'outOfBoxExperienceSetting'],
};
function hashOf(v) { if (Array.isArray(v)) return v.map(hashOf); if (v && typeof v === 'object') { const o = T('Hashtable', {}); for (const k of Object.keys(v)) o[k] = hashOf(v[k]); return o; } return v; }
function model(type, json) {
  if (json == null) return null;
  const o = T(type, {}); const base = BASE[type]; const extra = T('Hashtable', {});
  for (const k of Object.keys(json)) {
    const v = json[k];
    if (base && !base.includes(k)) { extra[k] = hashOf(v); continue; }
    if (k.startsWith('@odata')) { extra[k] = v; continue; }
    let x = v;
    if (typeof v === 'string' && /DateTime$|^endOfSupportDate$/.test(k)) x = new Date(v);
    else if (Array.isArray(v)) x = v.map(e => (e && typeof e === 'object') ? model(NESTED[k] || 'MicrosoftGraph' + pascal(k).replace(/s$/, ''), e) : e);
    else if (v && typeof v === 'object') x = model(NESTED[k] || 'MicrosoftGraph' + pascal(k), v);
    o[pascal(k)] = x;
  }
  o.AdditionalProperties = extra;
  return o;
}
const models = (type, res) => (res && res.value ? res.value : []).map(x => model(type, x));
function qs(b, map) {
  const q = [];
  for (const [p, k] of map) { const v = pget(b, p); if (v === undefined || v === true && !String(v).length) continue; q.push(`$${k}=${encodeURIComponent(Array.isArray(v) ? v.map(toStr).join(',') : toStr(v))}`); }
  return q.length ? '?' + q.join('&') : '';
}
const LISTQ = [['Filter', 'filter'], ['Top', 'top'], ['Property', 'select'], ['Sort', 'orderby'], ['ExpandProperty', 'expand']];
const idOf = v => isObj(v) ? (getProp(v, 'Id') || getProp(v, 'id')) : v;
function idArg(b, input, cmd, ...names) {
  let v = pget(b, ...names); if (v === undefined && b.pos.length) v = b.pos[0];
  if (v === undefined && input && input.length) v = input[0];
  if (v === undefined || v === null || v === '') throw new PSError(`Cannot process command because of one or more missing mandatory parameters: ${names[0]}.`, { cmd: cmd.split('_')[0] });
  return toStr(idOf(v));
}
const hget = (h, ...ks) => { if (!h || !isObj(h)) return undefined; for (const k of ks) { const kk = Object.keys(h).find(x => x.toLowerCase() === k.toLowerCase()); if (kk !== undefined) return h[kk]; } return undefined; };
const CTRL = new Set(['bodyparameter', 'confirm', 'whatif', 'passthru', 'headers', 'responseheaderspath']);
function bodyOf(b, cmd, idParams) {
  const bp = pget(b, 'BodyParameter');
  if (bp !== undefined && bp !== true) {
    if (typeof bp === 'string') { try { return JSON.parse(bp); } catch (e) { throw new PSError(`Cannot bind parameter 'BodyParameter'. Cannot convert the "${bp.slice(0, 40)}" value of type "System.String" to type "IMicrosoftGraph…".`, { cmd }); } }
    return toJson(bp);
  }
  const o = {};
  for (const k of Object.keys(b.named)) {
    if (k.startsWith('__sw_') || CTRL.has(k) || (idParams || []).map(lc).includes(k)) continue;
    const orig = (b.rawNames && b.rawNames[k]) || k;
    if (k === 'additionalproperties') { Object.assign(o, toJson(b.named[k])); continue; }
    o[orig.charAt(0).toLowerCase() + orig.slice(1)] = toJson(b.named[k]);
  }
  return o;
}

// ===================================================================== cmdlets
const C = {}; const MOD = {};
const def = (name, module, help, f) => { C[name.toLowerCase()] = { name, module, f, help }; (MOD[module] = MOD[module] || []).push(name); };
const GA = 'Microsoft.Graph.Authentication', GDM = 'Microsoft.Graph.DeviceManagement', GDMA = 'Microsoft.Graph.DeviceManagement.Actions', GDME = 'Microsoft.Graph.DeviceManagement.Enrollment', GBDM = 'Microsoft.Graph.Beta.DeviceManagement', GBDMA = 'Microsoft.Graph.Beta.DeviceManagement.Actions', GBDME = 'Microsoft.Graph.Beta.DeviceManagement.Enrollment', GG = 'Microsoft.Graph.Groups', GID = 'Microsoft.Graph.Identity.DirectoryManagement', GIS = 'Microsoft.Graph.Identity.SignIns', GU = 'Microsoft.Graph.Users', GAPP = 'Microsoft.Graph.Devices.CorporateManagement';
const CORE = 'Microsoft.PowerShell.Core', UTIL = 'Microsoft.PowerShell.Utility', MGMT = 'Microsoft.PowerShell.Management', SEC = 'Microsoft.PowerShell.Security';
const KNOWN_SCOPES = new Set(INT.SCOPES_ALL.concat(['openid', 'profile', 'email', 'offline_access', 'Directory.ReadWrite.All', 'Device.ReadWrite.All', 'Directory.AccessAsUser.All', 'User.ReadWrite.All', 'DeviceManagementRBAC.ReadWrite.All', 'DeviceManagementScripts.Read.All', 'DeviceManagementScripts.ReadWrite.All', 'GroupMember.ReadWrite.All', 'Policy.ReadWrite.AuthenticationMethod', 'Reports.Read.All', 'Organization.Read.All']).map(lc));

// --------------------------------------------------------------- authentification
def('Connect-MgGraph', GA, { syn: 'Connect-MgGraph [-Scopes <String[]>] [-TenantId <String>] [-NoWelcome] [-UseDeviceCode]', d: 'Ouvre une session Microsoft Graph déléguée. -Scopes demande les autorisations ; le consentement donné reste acquis pour les sessions suivantes (le jeton contient tout ce qui a déjà été consenti).', ex: ['Connect-MgGraph -Scopes "DeviceManagementManagedDevices.Read.All" -NoWelcome'] }, (S, b) => {
  needModule(S, 'Connect-MgGraph');
  const req = listArg(pget(b, 'Scopes')).map(toStr);
  const bad = req.find(s => !KNOWN_SCOPES.has(lc(s)));
  if (bad) throw new PSError(`AADSTS650053: The application 'Microsoft Graph Command Line Tools' asked for scope '${bad}' that doesn't exist on the resource '00000003-0000-0000-c000-000000000000'. Contact the app vendor.`, { cmd: 'Connect-MgGraph' });
  const tid = pget(b, 'TenantId'); if (tid && ![INT.TENANT_ID, INT.DOMAIN, INT.INITIAL].map(lc).includes(lc(tid))) throw new PSError(`AADSTS90002: Tenant '${tid}' not found. Check to make sure you have the correct tenant ID and are signing into the correct cloud.`, { cmd: 'Connect-MgGraph' });
  const g = S.L.graph; const fresh = req.filter(s => !g.consented.some(x => lc(x) === lc(s)));
  g.consented = g.consented.concat(fresh); g.connected = true; g.account = INT.ADMIN;
  g.scopes = g.consented.filter(s => !/^(openid|profile|email|offline_access)$/i.test(s));
  INT.ev(S.L, 'mg-connect', { scopes: req.slice() });
  const out = [];
  out.push(pget(b, 'UseDeviceCode') ? '[Simulation] Code d\'appareil validé dans le navigateur du poste : connexion de ' + INT.ADMIN + ' (MFA satisfaite).' : '[Simulation] Fenêtre de connexion interactive : ' + INT.ADMIN + ' (MFA satisfaite par Windows Hello).');
  if (fresh.length) out.push('[Simulation] Consentement accordé pour : ' + fresh.join(', ') + ' — il restera acquis pour les prochaines sessions.');
  if (!pget(b, 'NoWelcome')) out.push('Welcome to Microsoft Graph!', '', 'Connected via delegated access using 14d82eec-204b-4c2f-b7e8-296a70dab67e', 'Readme: https://aka.ms/graph/sdk/powershell', 'SDK Docs: https://aka.ms/graph/sdk/powershell/docs', 'API Docs: https://aka.ms/graph/docs', '', 'NOTE: You can use the -NoWelcome parameter to suppress this message.', '');
  return [fmtObj(out.join('\n'))];
});
const authCtx = L => T('AuthContext', { ClientId: L.graph.clientId, TenantId: INT.TENANT_ID, Scopes: L.graph.scopes.slice(), AuthType: 'Delegated', TokenCredentialType: 'InteractiveBrowser', CertificateThumbprint: null, CertificateSubjectName: null, SendCertificateChain: false, Account: L.graph.account || INT.ADMIN, AppName: 'Microsoft Graph Command Line Tools', ContextScope: 'CurrentUser', Certificate: null, PSHostVersion: '7.5.4', ManagedIdentityId: null, ClientSecret: null, Environment: 'Global' });
def('Get-MgContext', GA, { syn: 'Get-MgContext', d: 'Affiche la session Graph : compte, locataire et autorisations (Scopes) réellement présentes dans le jeton.' }, (S) => { needModule(S, 'Get-MgContext'); return S.L.graph.connected ? [authCtx(S.L)] : []; });
def('Disconnect-MgGraph', GA, { syn: 'Disconnect-MgGraph', d: 'Ferme la session Microsoft Graph (le consentement, lui, reste accordé).' }, (S) => { needModule(S, 'Disconnect-MgGraph'); if (!S.L.graph.connected) throw new PSError('No application to sign out from.', { cmd: 'Disconnect-MgGraph' }); const c = authCtx(S.L); S.L.graph.connected = false; return [c]; });
def('Invoke-MgGraphRequest', GA, { syn: 'Invoke-MgGraphRequest [-Method <GET|POST|PATCH|PUT|DELETE>] -Uri <String> [-Body <Object>] [-ContentType <String>] [-OutputType <HashTable|PSObject|Json>]', d: 'Appelle directement l\'API REST Microsoft Graph (v1.0 ou beta). L\'URI peut être relative (« beta/deviceManagement/… »). Le corps peut être une table de hachage ou une chaîne JSON. Renvoie une table de hachage par défaut.', ex: ['Invoke-MgGraphRequest -Method GET -Uri "v1.0/deviceManagement/managedDevices?$filter=complianceState eq \'noncompliant\'"', 'Invoke-MgGraphRequest -Method POST -Uri "beta/deviceManagement/configurationPolicies" -Body (Get-Content .\\pol.json -Raw) -ContentType "application/json"'] }, (S, b) => {
  needModule(S, 'Invoke-MgGraphRequest');
  const method = toStr(pget(b, 'Method') || 'GET').toUpperCase();
  let uri = toStr(pget(b, 'Uri') ?? b.pos[0] ?? '');
  if (!uri) throw new PSError('Cannot process command because of one or more missing mandatory parameters: Uri.', { cmd: 'Invoke-MgGraphRequest' });
  if (/^https?:\/\//i.test(uri) && !/^https:\/\/graph\.microsoft\.com\//i.test(uri)) throw new PSError(`Invalid Host '${uri.split('/')[2]}'. The host must be 'graph.microsoft.com'.`, { cmd: 'Invoke-MgGraphRequest' });
  if (!/^(https:|\/?(v1\.0|beta)\/)/i.test(uri)) uri = 'v1.0/' + uri.replace(/^\//, '');
  uri = uri.replace(/^\//, '');
  const rawBody = pget(b, 'Body'); let body;
  if (rawBody !== undefined && rawBody !== null) {
    if (typeof rawBody === 'string') { try { body = JSON.parse(rawBody); } catch (e) { const full = 'https://graph.microsoft.com/' + uri.replace(/^https:\/\/graph\.microsoft\.com\//i, ''); throw new PSError(`${method} ${full}\nHTTP/1.1 400 Bad Request\nContent-Type: application/json\n\n{"error":{"code":"BadRequest","message":"Unable to read JSON request payload. Please ensure Content-Type header is set and payload is of valid JSON format.","innerError":{"date":"${isoDate(new Date(S.L.now))}","request-id":"${gid('rq' + S.L.seq)}","client-request-id":"${gid('crq' + S.L.seq++)}"}}}`, { cmd: 'Invoke-MgGraphRequest', http: true }); } }
    else body = toJson(rawBody);
  }
  if (method === 'GET' && body !== undefined) throw new PSError('A body cannot be sent with a GET request.', { cmd: 'Invoke-MgGraphRequest' });
  let res;
  try { S.L.actor = INT.ADMIN; res = INT.graph(S.L, method, uri, body); }
  catch (e) {
    if (!(e instanceof INT.GraphError)) throw e;
    const full = 'https://graph.microsoft.com/' + uri.replace(/^https:\/\/graph\.microsoft\.com\//i, '');
    if (e.status === 401) throw new PSError('Authentication needed. Please call Connect-MgGraph.', { cmd: 'Invoke-MgGraphRequest' });
    const msg = /^\{/.test(e.message) ? JSON.stringify(e.message) : JSON.stringify(e.message);
    throw new PSError(`${method} ${full}\nHTTP/1.1 ${e.status} ${HTTPTXT[e.status] || ''}\nTransfer-Encoding: chunked\nStrict-Transport-Security: max-age=31536000\nrequest-id: ${gid('rq' + S.L.seq)}\nclient-request-id: ${gid('crq' + S.L.seq++)}\nDate: ${new Date(S.L.now).toUTCString()}\nContent-Type: application/json\n\n{"error":{"code":"${e.code}","message":${msg}}}`, { cmd: 'Invoke-MgGraphRequest', http: true });
  }
  if (res == null) return [];
  const ot = lc(pget(b, 'OutputType') || 'hashtable');
  if (ot === 'json') return [JSON.stringify(res)];
  if (ot === 'psobject') { const conv = v => Array.isArray(v) ? v.map(conv) : v && typeof v === 'object' ? (() => { const o = T('PSCustomObject', {}); for (const k of Object.keys(v)) o[k] = conv(v[k]); return o; })() : v; return [conv(res)]; }
  return [hashOf(Object.assign(res.value ? { '@odata.context': `https://graph.microsoft.com/${/^beta/i.test(uri) ? 'beta' : 'v1.0'}/$metadata#${uri.split('?')[0].split('/').slice(1).join('/')}` } : {}, res))];
});

// --------------------------------------------------------------- appareils gérés
const MD = 'MicrosoftGraphManagedDevice';
def('Get-MgDeviceManagementManagedDevice', GDM, { syn: 'Get-MgDeviceManagementManagedDevice [-ManagedDeviceId <String>] [-Filter <String>] [-Property <String[]>] [-Top <Int32>] [-All]', d: 'Appareils gérés par Intune. -Filter accepte la syntaxe OData (complianceState eq \'noncompliant\', startswith(deviceName,\'AUR-BIL\'), lastSyncDateTime le 2026-11-16T00:00:00Z).', ex: ['Get-MgDeviceManagementManagedDevice -All | Select-Object DeviceName, ComplianceState, LastSyncDateTime', 'Get-MgDeviceManagementManagedDevice -Filter "startswith(deviceName,\'AUR-BIL\')"'] }, (S, b) => {
  needModule(S, 'Get-MgDeviceManagementManagedDevice');
  const id = pget(b, 'ManagedDeviceId') ?? b.pos[0];
  if (id !== undefined) { const cmd = 'Get-MgDeviceManagementManagedDevice_Get'; return [model(MD, gcall(S, cmd, 'GET', 'v1.0/deviceManagement/managedDevices/' + toStr(idOf(id)) + qs(b, [['Property', 'select']])))]; }
  return models(MD, gcall(S, 'Get-MgDeviceManagementManagedDevice_List', 'GET', 'v1.0/deviceManagement/managedDevices' + qs(b, LISTQ)));
});
def('Remove-MgDeviceManagementManagedDevice', GDM, { syn: 'Remove-MgDeviceManagementManagedDevice -ManagedDeviceId <String>', d: 'Supprime l\'objet Intune (sans effacer le poste). À réserver aux appareils déjà réinitialisés ou perdus pour de bon.' }, (S, b, input) => { needModule(S, 'Remove-MgDeviceManagementManagedDevice'); gcall(S, 'Remove-MgDeviceManagementManagedDevice_Delete', 'DELETE', 'v1.0/deviceManagement/managedDevices/' + idArg(b, input, 'Remove-MgDeviceManagementManagedDevice_Delete', 'ManagedDeviceId')); return []; });
const ACTIONS = [
  ['Sync-MgDeviceManagementManagedDevice', GDMA, 'syncDevice', 'v1.0', 'Demande au poste de se synchroniser tout de suite (stratégies, applications, état de conformité).'],
  ['Restart-MgDeviceManagementManagedDeviceNow', GDMA, 'rebootNow', 'v1.0', 'Redémarre le poste à distance.'],
  ['Invoke-MgRetireDeviceManagementManagedDevice', GDMA, 'retire', 'v1.0', 'Mise hors service : retire les données et stratégies d\'entreprise, le poste quitte la gestion Intune.'],
  ['Update-MgDeviceManagementManagedDeviceWindowsDefenderSignature', GDMA, 'windowsDefenderUpdateSignatures', 'v1.0', 'Demande à Microsoft Defender Antivirus de mettre à jour ses renseignements de sécurité.'],
  ['Start-MgDeviceManagementManagedDeviceWindowsDefenderScan', GDMA, 'windowsDefenderScan', 'v1.0', 'Lance une analyse Defender (-QuickScan pour une analyse rapide).'],
  ['Invoke-MgBetaRotateDeviceManagementManagedDeviceLocalAdminPassword', GBDMA, 'rotateLocalAdminPassword', 'beta', 'Force la rotation du mot de passe Windows LAPS du poste (sauvegardé dans Entra ID).'],
  ['Invoke-MgBetaRotateDeviceManagementManagedDeviceBitLockerKey', GBDMA, 'rotateBitLockerKeys', 'beta', 'Fait tourner le mot de passe de récupération BitLocker (le nouveau est sauvegardé dans Entra ID).'],
];
for (const [name, mod, action, ver, d] of ACTIONS) def(name, mod, { syn: `${name} -ManagedDeviceId <String>${action === 'windowsDefenderScan' ? ' [-QuickScan]' : ''}`, d }, (S, b, input) => {
  needModule(S, name);
  const cmd = name + '_' + (action === 'syncDevice' || action === 'rebootNow' ? action.charAt(0).toUpperCase() + action.slice(1) : 'Expanded');
  const ids = pget(b, 'ManagedDeviceId') !== undefined || b.pos.length ? [idArg(b, null, cmd, 'ManagedDeviceId')] : (input || []).map(x => toStr(idOf(x)));
  if (!ids.length) throw new PSError('Cannot process command because of one or more missing mandatory parameters: ManagedDeviceId.', { cmd: name });
  for (const id of ids) gcall(S, cmd, 'POST', `${ver}/deviceManagement/managedDevices/${id}/${action}`, action === 'windowsDefenderScan' ? { quickScan: !!pget(b, 'QuickScan') } : undefined);
  return [];
});
def('Clear-MgDeviceManagementManagedDevice', GDMA, { syn: 'Clear-MgDeviceManagementManagedDevice -ManagedDeviceId <String> [-KeepEnrollmentData] [-KeepUserData]', d: 'Réinitialisation (wipe) : remet le poste à l\'état d\'usine. Avec Autopilot, le poste se réinscrit seul au redémarrage.' }, (S, b, input) => { needModule(S, 'Clear-MgDeviceManagementManagedDevice'); const id = idArg(b, input, 'Clear-MgDeviceManagementManagedDevice_WipeExpanded', 'ManagedDeviceId'); gcall(S, 'Clear-MgDeviceManagementManagedDevice_WipeExpanded', 'POST', `v1.0/deviceManagement/managedDevices/${id}/wipe`, { keepEnrollmentData: !!pget(b, 'KeepEnrollmentData'), keepUserData: !!pget(b, 'KeepUserData') }); return []; });

// --------------------------------------------------------------- conformité et paramètres du locataire
const CP = 'MicrosoftGraphDeviceCompliancePolicy';
def('Get-MgDeviceManagementDeviceCompliancePolicy', GDM, { syn: 'Get-MgDeviceManagementDeviceCompliancePolicy [-DeviceCompliancePolicyId <String>] [-Filter <String>] [-All]', d: 'Stratégies de conformité. Le type exact (@odata.type) et les réglages propres à Windows sont dans AdditionalProperties.', ex: ['Get-MgDeviceManagementDeviceCompliancePolicy | Select-Object DisplayName, Id', '(Get-MgDeviceManagementDeviceCompliancePolicy -DeviceCompliancePolicyId $id).AdditionalProperties'] }, (S, b) => {
  needModule(S, 'Get-MgDeviceManagementDeviceCompliancePolicy');
  const id = pget(b, 'DeviceCompliancePolicyId') ?? b.pos[0];
  if (id !== undefined) return [model(CP, gcall(S, 'Get-MgDeviceManagementDeviceCompliancePolicy_Get', 'GET', 'v1.0/deviceManagement/deviceCompliancePolicies/' + toStr(idOf(id))))];
  return models(CP, gcall(S, 'Get-MgDeviceManagementDeviceCompliancePolicy_List', 'GET', 'v1.0/deviceManagement/deviceCompliancePolicies' + qs(b, LISTQ)));
});
def('New-MgDeviceManagementDeviceCompliancePolicy', GDM, { syn: 'New-MgDeviceManagementDeviceCompliancePolicy -BodyParameter <Hashtable>', d: 'Crée une stratégie de conformité. Le corps doit préciser @odata.type (#microsoft.graph.windows10CompliancePolicy) et scheduledActionsForRule avec une action « block » (le délai de grâce est gracePeriodHours).', ex: ['$body = @{ \'@odata.type\' = \'#microsoft.graph.windows10CompliancePolicy\'; displayName = \'WIN - Conformité\'; bitLockerEnabled = $true; scheduledActionsForRule = @(@{ ruleName = \'PasswordRequired\'; scheduledActionConfigurations = @(@{ actionType = \'block\'; gracePeriodHours = 72 }) }) }', 'New-MgDeviceManagementDeviceCompliancePolicy -BodyParameter $body'] }, (S, b) => {
  needModule(S, 'New-MgDeviceManagementDeviceCompliancePolicy');
  return [model(CP, gcall(S, 'New-MgDeviceManagementDeviceCompliancePolicy_Create', 'POST', 'v1.0/deviceManagement/deviceCompliancePolicies', bodyOf(b, 'New-MgDeviceManagementDeviceCompliancePolicy_Create')))];
});
def('Update-MgDeviceManagementDeviceCompliancePolicy', GDM, { syn: 'Update-MgDeviceManagementDeviceCompliancePolicy -DeviceCompliancePolicyId <String> -BodyParameter <Hashtable>', d: 'Modifie une stratégie de conformité (le corps doit reprendre le même @odata.type).' }, (S, b, input) => { needModule(S, 'Update-MgDeviceManagementDeviceCompliancePolicy'); const cmd = 'Update-MgDeviceManagementDeviceCompliancePolicy_UpdateExpanded'; const id = idArg(b, input, cmd, 'DeviceCompliancePolicyId'); gcall(S, cmd, 'PATCH', 'v1.0/deviceManagement/deviceCompliancePolicies/' + id, bodyOf(b, cmd, ['DeviceCompliancePolicyId'])); return []; });
def('Remove-MgDeviceManagementDeviceCompliancePolicy', GDM, { syn: 'Remove-MgDeviceManagementDeviceCompliancePolicy -DeviceCompliancePolicyId <String>', d: 'Supprime une stratégie de conformité.' }, (S, b, input) => { needModule(S, 'Remove-MgDeviceManagementDeviceCompliancePolicy'); const cmd = 'Remove-MgDeviceManagementDeviceCompliancePolicy_Delete'; gcall(S, cmd, 'DELETE', 'v1.0/deviceManagement/deviceCompliancePolicies/' + idArg(b, input, cmd, 'DeviceCompliancePolicyId')); return []; });
def('Get-MgDeviceManagementDeviceCompliancePolicyAssignment', GDM, { syn: 'Get-MgDeviceManagementDeviceCompliancePolicyAssignment -DeviceCompliancePolicyId <String>', d: 'Affectations d\'une stratégie de conformité (Target.AdditionalProperties.groupId).' }, (S, b, input) => { needModule(S, 'Get-MgDeviceManagementDeviceCompliancePolicyAssignment'); const cmd = 'Get-MgDeviceManagementDeviceCompliancePolicyAssignment_List'; return models('MicrosoftGraphDeviceCompliancePolicyAssignment', gcall(S, cmd, 'GET', `v1.0/deviceManagement/deviceCompliancePolicies/${idArg(b, input, cmd, 'DeviceCompliancePolicyId')}/assignments`)); });
def('New-MgDeviceManagementDeviceCompliancePolicyAssignment', GDM, { syn: 'New-MgDeviceManagementDeviceCompliancePolicyAssignment -DeviceCompliancePolicyId <String> -Target <Hashtable>', d: 'Affecte une stratégie de conformité à un groupe. Target : @{ \'@odata.type\' = \'#microsoft.graph.groupAssignmentTarget\'; groupId = $g.Id }.', ex: ['New-MgDeviceManagementDeviceCompliancePolicyAssignment -DeviceCompliancePolicyId $p.Id -Target @{ \'@odata.type\' = \'#microsoft.graph.groupAssignmentTarget\'; groupId = $g.Id }'] }, (S, b) => { needModule(S, 'New-MgDeviceManagementDeviceCompliancePolicyAssignment'); const cmd = 'New-MgDeviceManagementDeviceCompliancePolicyAssignment_CreateExpanded'; const id = idArg(b, null, cmd, 'DeviceCompliancePolicyId'); return [model('MicrosoftGraphDeviceCompliancePolicyAssignment', gcall(S, cmd, 'POST', `v1.0/deviceManagement/deviceCompliancePolicies/${id}/assignments`, bodyOf(b, cmd, ['DeviceCompliancePolicyId'])))]; });
def('Get-MgDeviceManagementDeviceCompliancePolicyDeviceStatus', GDM, { syn: 'Get-MgDeviceManagementDeviceCompliancePolicyDeviceStatus -DeviceCompliancePolicyId <String>', d: 'État de conformité de chaque appareil vis-à-vis d\'une stratégie (compliant, noncompliant, inGracePeriod).' }, (S, b, input) => { needModule(S, 'Get-MgDeviceManagementDeviceCompliancePolicyDeviceStatus'); const cmd = 'Get-MgDeviceManagementDeviceCompliancePolicyDeviceStatus_List'; return models('MicrosoftGraphDeviceComplianceDeviceStatus', gcall(S, cmd, 'GET', `v1.0/deviceManagement/deviceCompliancePolicies/${idArg(b, input, cmd, 'DeviceCompliancePolicyId')}/deviceStatuses`)); });
def('Get-MgDeviceManagementDeviceCompliancePolicyDeviceStateSummary', GDM, { syn: 'Get-MgDeviceManagementDeviceCompliancePolicyDeviceStateSummary', d: 'Synthèse de conformité du parc (nombre d\'appareils conformes, non conformes, en période de grâce).' }, (S) => { needModule(S, 'Get-MgDeviceManagementDeviceCompliancePolicyDeviceStateSummary'); const r = model('MicrosoftGraphDeviceCompliancePolicyDeviceStateSummary', gcall(S, 'Get-MgDeviceManagementDeviceCompliancePolicyDeviceStateSummary_Get', 'GET', 'v1.0/deviceManagement/deviceCompliancePolicyDeviceStateSummary')); delete r.AdditionalProperties; INT.ev(S.L, 'compliance-summary'); return [r]; });
def('Get-MgDeviceManagement', GDM, { syn: 'Get-MgDeviceManagement', d: 'Paramètres du service Intune, dont Settings (secureByDefault, deviceComplianceCheckinThresholdDays).' }, (S) => { needModule(S, 'Get-MgDeviceManagement'); const r = model('MicrosoftGraphDeviceManagement', gcall(S, 'Get-MgDeviceManagement_Get', 'GET', 'v1.0/deviceManagement')); delete r.AdditionalProperties; return [r]; });
def('Update-MgDeviceManagement', GDM, { syn: 'Update-MgDeviceManagement -Settings <Hashtable> | -BodyParameter <Hashtable>', d: 'Modifie les paramètres du service. Ex. : marquer non conformes les appareils sans stratégie (secureByDefault) et fixer la période de validité de la conformité.', ex: ['Update-MgDeviceManagement -Settings @{ secureByDefault = $true; deviceComplianceCheckinThresholdDays = 14 }'] }, (S, b) => { needModule(S, 'Update-MgDeviceManagement'); gcall(S, 'Update-MgDeviceManagement_UpdateExpanded', 'PATCH', 'v1.0/deviceManagement', bodyOf(b, 'Update-MgDeviceManagement_UpdateExpanded')); return []; });

// --------------------------------------------------------------- anneaux de mise à jour (deviceConfigurations)
const DC = 'MicrosoftGraphDeviceConfiguration';
def('Get-MgDeviceManagementDeviceConfiguration', GDM, { syn: 'Get-MgDeviceManagementDeviceConfiguration [-DeviceConfigurationId <String>] [-Filter <String>]', d: 'Profils de configuration « classiques », dont les anneaux Windows Update for Business (#microsoft.graph.windowsUpdateForBusinessConfiguration).', ex: ['Get-MgDeviceManagementDeviceConfiguration -Filter "isof(\'microsoft.graph.windowsUpdateForBusinessConfiguration\')"'] }, (S, b) => {
  needModule(S, 'Get-MgDeviceManagementDeviceConfiguration');
  const id = pget(b, 'DeviceConfigurationId') ?? b.pos[0];
  if (id !== undefined) return [model(DC, gcall(S, 'Get-MgDeviceManagementDeviceConfiguration_Get', 'GET', 'v1.0/deviceManagement/deviceConfigurations/' + toStr(idOf(id))))];
  return models(DC, gcall(S, 'Get-MgDeviceManagementDeviceConfiguration_List', 'GET', 'v1.0/deviceManagement/deviceConfigurations' + qs(b, LISTQ)));
});
def('New-MgDeviceManagementDeviceConfiguration', GDM, { syn: 'New-MgDeviceManagementDeviceConfiguration -BodyParameter <Hashtable>', d: 'Crée un profil (ici : un anneau de mises à jour, @odata.type #microsoft.graph.windowsUpdateForBusinessConfiguration).', ex: ['New-MgDeviceManagementDeviceConfiguration -BodyParameter @{ \'@odata.type\' = \'#microsoft.graph.windowsUpdateForBusinessConfiguration\'; displayName = \'WUfB - Pilote\'; qualityUpdatesDeferralPeriodInDays = 0; deadlineForQualityUpdatesInDays = 2 }'] }, (S, b) => { needModule(S, 'New-MgDeviceManagementDeviceConfiguration'); return [model(DC, gcall(S, 'New-MgDeviceManagementDeviceConfiguration_Create', 'POST', 'v1.0/deviceManagement/deviceConfigurations', bodyOf(b, 'New-MgDeviceManagementDeviceConfiguration_Create')))]; });
def('Update-MgDeviceManagementDeviceConfiguration', GDM, { syn: 'Update-MgDeviceManagementDeviceConfiguration -DeviceConfigurationId <String> -BodyParameter <Hashtable>', d: 'Modifie un anneau (le corps doit contenir @odata.type). Ex. : qualityUpdatesPaused = $true pour suspendre les mises à jour qualité 35 jours.' }, (S, b, input) => { needModule(S, 'Update-MgDeviceManagementDeviceConfiguration'); const cmd = 'Update-MgDeviceManagementDeviceConfiguration_UpdateExpanded'; const id = idArg(b, input, cmd, 'DeviceConfigurationId'); gcall(S, cmd, 'PATCH', 'v1.0/deviceManagement/deviceConfigurations/' + id, bodyOf(b, cmd, ['DeviceConfigurationId'])); return []; });
def('Remove-MgDeviceManagementDeviceConfiguration', GDM, { syn: 'Remove-MgDeviceManagementDeviceConfiguration -DeviceConfigurationId <String>', d: 'Supprime un profil ou un anneau.' }, (S, b, input) => { needModule(S, 'Remove-MgDeviceManagementDeviceConfiguration'); const cmd = 'Remove-MgDeviceManagementDeviceConfiguration_Delete'; gcall(S, cmd, 'DELETE', 'v1.0/deviceManagement/deviceConfigurations/' + idArg(b, input, cmd, 'DeviceConfigurationId')); return []; });
def('Get-MgDeviceManagementDeviceConfigurationAssignment', GDM, { syn: 'Get-MgDeviceManagementDeviceConfigurationAssignment -DeviceConfigurationId <String>', d: 'Affectations d\'un profil ou d\'un anneau.' }, (S, b, input) => { needModule(S, 'Get-MgDeviceManagementDeviceConfigurationAssignment'); const cmd = 'Get-MgDeviceManagementDeviceConfigurationAssignment_List'; return models('MicrosoftGraphDeviceConfigurationAssignment', gcall(S, cmd, 'GET', `v1.0/deviceManagement/deviceConfigurations/${idArg(b, input, cmd, 'DeviceConfigurationId')}/assignments`)); });
def('New-MgDeviceManagementDeviceConfigurationAssignment', GDM, { syn: 'New-MgDeviceManagementDeviceConfigurationAssignment -DeviceConfigurationId <String> -Target <Hashtable>', d: 'Affecte un anneau à un groupe ; une exclusion utilise #microsoft.graph.exclusionGroupAssignmentTarget.', ex: ['New-MgDeviceManagementDeviceConfigurationAssignment -DeviceConfigurationId $r.Id -Target @{ \'@odata.type\' = \'#microsoft.graph.exclusionGroupAssignmentTarget\'; groupId = $pilote.Id }'] }, (S, b) => { needModule(S, 'New-MgDeviceManagementDeviceConfigurationAssignment'); const cmd = 'New-MgDeviceManagementDeviceConfigurationAssignment_CreateExpanded'; const id = idArg(b, null, cmd, 'DeviceConfigurationId'); return [model('MicrosoftGraphDeviceConfigurationAssignment', gcall(S, cmd, 'POST', `v1.0/deviceManagement/deviceConfigurations/${id}/assignments`, bodyOf(b, cmd, ['DeviceConfigurationId'])))]; });
def('Remove-MgDeviceManagementDeviceConfigurationAssignment', GDM, { syn: 'Remove-MgDeviceManagementDeviceConfigurationAssignment -DeviceConfigurationId <String> -DeviceConfigurationAssignmentId <String>', d: 'Retire une affectation.' }, (S, b) => { needModule(S, 'Remove-MgDeviceManagementDeviceConfigurationAssignment'); const cmd = 'Remove-MgDeviceManagementDeviceConfigurationAssignment_Delete'; gcall(S, cmd, 'DELETE', `v1.0/deviceManagement/deviceConfigurations/${idArg(b, null, cmd, 'DeviceConfigurationId')}/assignments/${idArg(b, null, cmd, 'DeviceConfigurationAssignmentId')}`); return []; });

// --------------------------------------------------------------- catalogue de paramètres, mises à jour des fonctionnalités, filtres (Beta)
const CFG = 'MicrosoftGraphBetaDeviceManagementConfigurationPolicy';
def('Get-MgBetaDeviceManagementConfigurationPolicy', GBDM, { syn: 'Get-MgBetaDeviceManagementConfigurationPolicy [-DeviceManagementConfigurationPolicyId <String>] [-Filter <String>] [-ExpandProperty settings]', d: 'Stratégies du catalogue de paramètres et de sécurité du point de terminaison (BitLocker, LAPS…).' }, (S, b) => {
  needModule(S, 'Get-MgBetaDeviceManagementConfigurationPolicy');
  const id = pget(b, 'DeviceManagementConfigurationPolicyId') ?? b.pos[0];
  if (id !== undefined) return [model(CFG, gcall(S, 'Get-MgBetaDeviceManagementConfigurationPolicy_Get', 'GET', 'beta/deviceManagement/configurationPolicies/' + toStr(idOf(id)) + qs(b, [['ExpandProperty', 'expand']])))];
  return models(CFG, gcall(S, 'Get-MgBetaDeviceManagementConfigurationPolicy_List', 'GET', 'beta/deviceManagement/configurationPolicies' + qs(b, LISTQ)));
});
def('Get-MgBetaDeviceManagementConfigurationPolicySetting', GBDM, { syn: 'Get-MgBetaDeviceManagementConfigurationPolicySetting -DeviceManagementConfigurationPolicyId <String>', d: 'Paramètres (settingDefinitionId et valeur) d\'une stratégie du catalogue.' }, (S, b, input) => { needModule(S, 'Get-MgBetaDeviceManagementConfigurationPolicySetting'); const cmd = 'Get-MgBetaDeviceManagementConfigurationPolicySetting_List'; return models('MicrosoftGraphBetaDeviceManagementConfigurationSetting', gcall(S, cmd, 'GET', `beta/deviceManagement/configurationPolicies/${idArg(b, input, cmd, 'DeviceManagementConfigurationPolicyId')}/settings`)); });
def('Get-MgBetaDeviceManagementConfigurationPolicyAssignment', GBDM, { syn: 'Get-MgBetaDeviceManagementConfigurationPolicyAssignment -DeviceManagementConfigurationPolicyId <String>', d: 'Affectations d\'une stratégie du catalogue.' }, (S, b, input) => { needModule(S, 'Get-MgBetaDeviceManagementConfigurationPolicyAssignment'); const cmd = 'Get-MgBetaDeviceManagementConfigurationPolicyAssignment_List'; return models('MicrosoftGraphBetaDeviceManagementConfigurationPolicyAssignment', gcall(S, cmd, 'GET', `beta/deviceManagement/configurationPolicies/${idArg(b, input, cmd, 'DeviceManagementConfigurationPolicyId')}/assignments`)); });
def('Remove-MgBetaDeviceManagementConfigurationPolicy', GBDM, { syn: 'Remove-MgBetaDeviceManagementConfigurationPolicy -DeviceManagementConfigurationPolicyId <String>', d: 'Supprime une stratégie du catalogue de paramètres.' }, (S, b, input) => { needModule(S, 'Remove-MgBetaDeviceManagementConfigurationPolicy'); const cmd = 'Remove-MgBetaDeviceManagementConfigurationPolicy_Delete'; gcall(S, cmd, 'DELETE', 'beta/deviceManagement/configurationPolicies/' + idArg(b, input, cmd, 'DeviceManagementConfigurationPolicyId')); return []; });
def('Get-MgBetaDeviceManagementWindowsFeatureUpdateProfile', GBDM, { syn: 'Get-MgBetaDeviceManagementWindowsFeatureUpdateProfile [-WindowsFeatureUpdateProfileId <String>]', d: 'Profils de mise à jour des fonctionnalités (version cible de Windows 11).' }, (S, b) => { needModule(S, 'Get-MgBetaDeviceManagementWindowsFeatureUpdateProfile'); const id = pget(b, 'WindowsFeatureUpdateProfileId') ?? b.pos[0]; if (id !== undefined) return [model('MicrosoftGraphBetaWindowsFeatureUpdateProfile', gcall(S, 'Get-MgBetaDeviceManagementWindowsFeatureUpdateProfile_Get', 'GET', 'beta/deviceManagement/windowsFeatureUpdateProfiles/' + toStr(idOf(id))))]; return models('MicrosoftGraphBetaWindowsFeatureUpdateProfile', gcall(S, 'Get-MgBetaDeviceManagementWindowsFeatureUpdateProfile_List', 'GET', 'beta/deviceManagement/windowsFeatureUpdateProfiles')); });
def('New-MgBetaDeviceManagementWindowsFeatureUpdateProfile', GBDM, { syn: 'New-MgBetaDeviceManagementWindowsFeatureUpdateProfile -DisplayName <String> -FeatureUpdateVersion <String> | -BodyParameter <Hashtable>', d: 'Fixe la version de Windows 11 cible (ex. « Windows 11, version 25H2 »). L\'affectation se fait par l\'action /assign.', ex: ['New-MgBetaDeviceManagementWindowsFeatureUpdateProfile -DisplayName "FU - Windows 11 25H2" -FeatureUpdateVersion "Windows 11, version 25H2"'] }, (S, b) => { needModule(S, 'New-MgBetaDeviceManagementWindowsFeatureUpdateProfile'); const cmd = 'New-MgBetaDeviceManagementWindowsFeatureUpdateProfile_CreateExpanded'; return [model('MicrosoftGraphBetaWindowsFeatureUpdateProfile', gcall(S, cmd, 'POST', 'beta/deviceManagement/windowsFeatureUpdateProfiles', bodyOf(b, cmd)))]; });
def('Get-MgBetaDeviceManagementAssignmentFilter', GBDM, { syn: 'Get-MgBetaDeviceManagementAssignmentFilter [-Filter <String>]', d: 'Filtres d\'attribution (règles sur les propriétés de l\'appareil, évaluées au moment de l\'attribution).' }, (S, b) => { needModule(S, 'Get-MgBetaDeviceManagementAssignmentFilter'); return models('MicrosoftGraphBetaDeviceAndAppManagementAssignmentFilter', gcall(S, 'Get-MgBetaDeviceManagementAssignmentFilter_List', 'GET', 'beta/deviceManagement/assignmentFilters' + qs(b, LISTQ))); });
def('New-MgBetaDeviceManagementAssignmentFilter', GBDM, { syn: 'New-MgBetaDeviceManagementAssignmentFilter -DisplayName <String> -Platform <String> -Rule <String>', d: 'Crée un filtre d\'attribution (ex. Rule = \'(device.deviceName -startsWith "AUR-BIL")\').' }, (S, b) => { needModule(S, 'New-MgBetaDeviceManagementAssignmentFilter'); const cmd = 'New-MgBetaDeviceManagementAssignmentFilter_CreateExpanded'; return [model('MicrosoftGraphBetaDeviceAndAppManagementAssignmentFilter', gcall(S, cmd, 'POST', 'beta/deviceManagement/assignmentFilters', bodyOf(b, cmd)))]; });

// --------------------------------------------------------------- Autopilot
const AP = 'MicrosoftGraphWindowsAutopilotDeviceIdentity', APP = 'MicrosoftGraphBetaWindowsAutopilotDeploymentProfile';
def('Get-MgDeviceManagementWindowsAutopilotDeviceIdentity', GDME, { syn: 'Get-MgDeviceManagementWindowsAutopilotDeviceIdentity [-WindowsAutopilotDeviceIdentityId <String>] [-Filter <String>] [-All]', d: 'Appareils inscrits dans Autopilot (empreinte matérielle importée), avec leur balise de groupe et l\'état d\'affectation du profil.', ex: ['Get-MgDeviceManagementWindowsAutopilotDeviceIdentity -Filter "contains(serialNumber,\'5CG5194KQ2\')"'] }, (S, b) => { needModule(S, 'Get-MgDeviceManagementWindowsAutopilotDeviceIdentity'); const id = pget(b, 'WindowsAutopilotDeviceIdentityId') ?? b.pos[0]; if (id !== undefined) return [model(AP, gcall(S, 'Get-MgDeviceManagementWindowsAutopilotDeviceIdentity_Get', 'GET', 'v1.0/deviceManagement/windowsAutopilotDeviceIdentities/' + toStr(idOf(id))))]; return models(AP, gcall(S, 'Get-MgDeviceManagementWindowsAutopilotDeviceIdentity_List', 'GET', 'v1.0/deviceManagement/windowsAutopilotDeviceIdentities' + qs(b, LISTQ))); });
def('Update-MgDeviceManagementWindowsAutopilotDeviceIdentityDeviceProperty', GDME, { syn: 'Update-MgDeviceManagementWindowsAutopilotDeviceIdentityDeviceProperty -WindowsAutopilotDeviceIdentityId <String> [-GroupTag <String>] [-DisplayName <String>] [-UserPrincipalName <String>]', d: 'Modifie la balise de groupe (groupTag), le nom ou l\'utilisateur attribué d\'une inscription Autopilot.' }, (S, b, input) => { needModule(S, 'Update-MgDeviceManagementWindowsAutopilotDeviceIdentityDeviceProperty'); const cmd = 'Update-MgDeviceManagementWindowsAutopilotDeviceIdentityDeviceProperty_UpdateExpanded'; const id = idArg(b, input, cmd, 'WindowsAutopilotDeviceIdentityId'); gcall(S, cmd, 'POST', `v1.0/deviceManagement/windowsAutopilotDeviceIdentities/${id}/updateDeviceProperties`, bodyOf(b, cmd, ['WindowsAutopilotDeviceIdentityId'])); return []; });
def('Remove-MgDeviceManagementWindowsAutopilotDeviceIdentity', GDME, { syn: 'Remove-MgDeviceManagementWindowsAutopilotDeviceIdentity -WindowsAutopilotDeviceIdentityId <String>', d: 'Désinscrit un appareil d\'Autopilot (impossible tant que l\'appareil Intune correspondant existe).' }, (S, b, input) => { needModule(S, 'Remove-MgDeviceManagementWindowsAutopilotDeviceIdentity'); const cmd = 'Remove-MgDeviceManagementWindowsAutopilotDeviceIdentity_Delete'; gcall(S, cmd, 'DELETE', 'v1.0/deviceManagement/windowsAutopilotDeviceIdentities/' + idArg(b, input, cmd, 'WindowsAutopilotDeviceIdentityId')); return []; });
def('Sync-MgBetaDeviceManagementWindowsAutopilotSetting', GBDME, { syn: 'Sync-MgBetaDeviceManagementWindowsAutopilotSetting', d: 'Synchronise le service Autopilot (équivalent du bouton « Synchroniser » de la page Appareils Windows Autopilot).' }, (S) => { needModule(S, 'Sync-MgBetaDeviceManagementWindowsAutopilotSetting'); gcall(S, 'Sync-MgBetaDeviceManagementWindowsAutopilotSetting_Sync', 'POST', 'beta/deviceManagement/windowsAutopilotSettings/sync'); return []; });
def('Get-MgBetaDeviceManagementWindowsAutopilotDeploymentProfile', GBDME, { syn: 'Get-MgBetaDeviceManagementWindowsAutopilotDeploymentProfile [-WindowsAutopilotDeploymentProfileId <String>]', d: 'Profils de déploiement Autopilot (mode, OOBE, modèle de nom).' }, (S, b) => { needModule(S, 'Get-MgBetaDeviceManagementWindowsAutopilotDeploymentProfile'); const id = pget(b, 'WindowsAutopilotDeploymentProfileId') ?? b.pos[0]; if (id !== undefined) return [model(APP, gcall(S, 'Get-MgBetaDeviceManagementWindowsAutopilotDeploymentProfile_Get', 'GET', 'beta/deviceManagement/windowsAutopilotDeploymentProfiles/' + toStr(idOf(id))))]; return models(APP, gcall(S, 'Get-MgBetaDeviceManagementWindowsAutopilotDeploymentProfile_List', 'GET', 'beta/deviceManagement/windowsAutopilotDeploymentProfiles' + qs(b, LISTQ))); });
def('New-MgBetaDeviceManagementWindowsAutopilotDeploymentProfile', GBDME, { syn: 'New-MgBetaDeviceManagementWindowsAutopilotDeploymentProfile -BodyParameter <Hashtable>', d: 'Crée un profil de déploiement. @odata.type #microsoft.graph.azureADWindowsAutopilotDeploymentProfile (jonction Entra ID) ; outOfBoxExperienceSetting règle l\'OOBE (userType standard, deviceUsageType singleUser…).' }, (S, b) => { needModule(S, 'New-MgBetaDeviceManagementWindowsAutopilotDeploymentProfile'); const cmd = 'New-MgBetaDeviceManagementWindowsAutopilotDeploymentProfile_Create'; return [model(APP, gcall(S, cmd, 'POST', 'beta/deviceManagement/windowsAutopilotDeploymentProfiles', bodyOf(b, cmd)))]; });
def('Update-MgBetaDeviceManagementWindowsAutopilotDeploymentProfile', GBDME, { syn: 'Update-MgBetaDeviceManagementWindowsAutopilotDeploymentProfile -WindowsAutopilotDeploymentProfileId <String> -BodyParameter <Hashtable>', d: 'Modifie un profil de déploiement.' }, (S, b, input) => { needModule(S, 'Update-MgBetaDeviceManagementWindowsAutopilotDeploymentProfile'); const cmd = 'Update-MgBetaDeviceManagementWindowsAutopilotDeploymentProfile_UpdateExpanded'; const id = idArg(b, input, cmd, 'WindowsAutopilotDeploymentProfileId'); gcall(S, cmd, 'PATCH', 'beta/deviceManagement/windowsAutopilotDeploymentProfiles/' + id, bodyOf(b, cmd, ['WindowsAutopilotDeploymentProfileId'])); return []; });
def('Get-MgBetaDeviceManagementWindowsAutopilotDeploymentProfileAssignment', GBDME, { syn: 'Get-MgBetaDeviceManagementWindowsAutopilotDeploymentProfileAssignment -WindowsAutopilotDeploymentProfileId <String>', d: 'Groupes auxquels un profil Autopilot est affecté.' }, (S, b, input) => { needModule(S, 'Get-MgBetaDeviceManagementWindowsAutopilotDeploymentProfileAssignment'); const cmd = 'Get-MgBetaDeviceManagementWindowsAutopilotDeploymentProfileAssignment_List'; return models('MicrosoftGraphBetaWindowsAutopilotDeploymentProfileAssignment', gcall(S, cmd, 'GET', `beta/deviceManagement/windowsAutopilotDeploymentProfiles/${idArg(b, input, cmd, 'WindowsAutopilotDeploymentProfileId')}/assignments`)); });
def('New-MgBetaDeviceManagementWindowsAutopilotDeploymentProfileAssignment', GBDME, { syn: 'New-MgBetaDeviceManagementWindowsAutopilotDeploymentProfileAssignment -WindowsAutopilotDeploymentProfileId <String> -BodyParameter <Hashtable>', d: 'Affecte un profil Autopilot à un groupe d\'appareils (groupe dynamique sur la balise [OrderID] recommandé).', ex: ['New-MgBetaDeviceManagementWindowsAutopilotDeploymentProfileAssignment -WindowsAutopilotDeploymentProfileId $p.Id -BodyParameter @{ target = @{ \'@odata.type\' = \'#microsoft.graph.groupAssignmentTarget\'; groupId = $g.Id } }'] }, (S, b) => { needModule(S, 'New-MgBetaDeviceManagementWindowsAutopilotDeploymentProfileAssignment'); const cmd = 'New-MgBetaDeviceManagementWindowsAutopilotDeploymentProfileAssignment_Create'; const id = idArg(b, null, cmd, 'WindowsAutopilotDeploymentProfileId'); return [model('MicrosoftGraphBetaWindowsAutopilotDeploymentProfileAssignment', gcall(S, cmd, 'POST', `beta/deviceManagement/windowsAutopilotDeploymentProfiles/${id}/assignments`, bodyOf(b, cmd, ['WindowsAutopilotDeploymentProfileId'])))]; });

// --------------------------------------------------------------- scripts de correction (Beta)
const HS = 'MicrosoftGraphBetaDeviceHealthScript';
def('Get-MgBetaDeviceManagementDeviceHealthScript', GBDM, { syn: 'Get-MgBetaDeviceManagementDeviceHealthScript [-DeviceHealthScriptId <String>]', d: 'Scripts de correction (Remediations) : paire détection / correction, en base64.' }, (S, b) => { needModule(S, 'Get-MgBetaDeviceManagementDeviceHealthScript'); const id = pget(b, 'DeviceHealthScriptId') ?? b.pos[0]; if (id !== undefined) return [model(HS, gcall(S, 'Get-MgBetaDeviceManagementDeviceHealthScript_Get', 'GET', 'beta/deviceManagement/deviceHealthScripts/' + toStr(idOf(id))))]; return models(HS, gcall(S, 'Get-MgBetaDeviceManagementDeviceHealthScript_List', 'GET', 'beta/deviceManagement/deviceHealthScripts' + qs(b, LISTQ))); });
def('New-MgBetaDeviceManagementDeviceHealthScript', GBDM, { syn: 'New-MgBetaDeviceManagementDeviceHealthScript -BodyParameter <Hashtable>', d: 'Crée un script de correction. detectionScriptContent et remediationScriptContent sont en base64 ; runAsAccount system ou user ; runAs64Bit.', ex: ['$det64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes((Get-Content .\\Detect.ps1 -Raw)))'] }, (S, b) => { needModule(S, 'New-MgBetaDeviceManagementDeviceHealthScript'); const cmd = 'New-MgBetaDeviceManagementDeviceHealthScript_Create'; return [model(HS, gcall(S, cmd, 'POST', 'beta/deviceManagement/deviceHealthScripts', bodyOf(b, cmd)))]; });
def('Update-MgBetaDeviceManagementDeviceHealthScript', GBDM, { syn: 'Update-MgBetaDeviceManagementDeviceHealthScript -DeviceHealthScriptId <String> -BodyParameter <Hashtable>', d: 'Modifie un script de correction (nouveau contenu, compte d\'exécution…).' }, (S, b, input) => { needModule(S, 'Update-MgBetaDeviceManagementDeviceHealthScript'); const cmd = 'Update-MgBetaDeviceManagementDeviceHealthScript_UpdateExpanded'; const id = idArg(b, input, cmd, 'DeviceHealthScriptId'); gcall(S, cmd, 'PATCH', 'beta/deviceManagement/deviceHealthScripts/' + id, bodyOf(b, cmd, ['DeviceHealthScriptId'])); return []; });
def('Remove-MgBetaDeviceManagementDeviceHealthScript', GBDM, { syn: 'Remove-MgBetaDeviceManagementDeviceHealthScript -DeviceHealthScriptId <String>', d: 'Supprime un script de correction.' }, (S, b, input) => { needModule(S, 'Remove-MgBetaDeviceManagementDeviceHealthScript'); const cmd = 'Remove-MgBetaDeviceManagementDeviceHealthScript_Delete'; gcall(S, cmd, 'DELETE', 'beta/deviceManagement/deviceHealthScripts/' + idArg(b, input, cmd, 'DeviceHealthScriptId')); return []; });
def('Get-MgBetaDeviceManagementDeviceHealthScriptAssignment', GBDM, { syn: 'Get-MgBetaDeviceManagementDeviceHealthScriptAssignment -DeviceHealthScriptId <String>', d: 'Affectations (groupe, planification, exécution de la correction).' }, (S, b, input) => { needModule(S, 'Get-MgBetaDeviceManagementDeviceHealthScriptAssignment'); const cmd = 'Get-MgBetaDeviceManagementDeviceHealthScriptAssignment_List'; return models('MicrosoftGraphBetaDeviceHealthScriptAssignment', gcall(S, cmd, 'GET', `beta/deviceManagement/deviceHealthScripts/${idArg(b, input, cmd, 'DeviceHealthScriptId')}/assignments`)); });
def('Get-MgBetaDeviceManagementDeviceHealthScriptDeviceRunState', GBDM, { syn: 'Get-MgBetaDeviceManagementDeviceHealthScriptDeviceRunState -DeviceHealthScriptId <String> [-ExpandProperty managedDevice]', d: 'Résultat par appareil : état de détection, état de correction, sorties des scripts.' }, (S, b, input) => { needModule(S, 'Get-MgBetaDeviceManagementDeviceHealthScriptDeviceRunState'); const cmd = 'Get-MgBetaDeviceManagementDeviceHealthScriptDeviceRunState_List'; return models('MicrosoftGraphBetaDeviceHealthScriptDeviceState', gcall(S, cmd, 'GET', `beta/deviceManagement/deviceHealthScripts/${idArg(b, input, cmd, 'DeviceHealthScriptId')}/deviceRunStates`)); });

// --------------------------------------------------------------- applications
const APPM = 'MicrosoftGraphMobileApp';
def('Get-MgDeviceAppManagementMobileApp', GAPP, { syn: 'Get-MgDeviceAppManagementMobileApp [-MobileAppId <String>] [-Filter <String>]', d: 'Applications Intune (Win32, Microsoft Store, Microsoft 365 Apps…). Les détails propres au type sont dans AdditionalProperties.' }, (S, b) => { needModule(S, 'Get-MgDeviceAppManagementMobileApp'); const id = pget(b, 'MobileAppId') ?? b.pos[0]; if (id !== undefined) return [model(APPM, gcall(S, 'Get-MgDeviceAppManagementMobileApp_Get', 'GET', 'v1.0/deviceAppManagement/mobileApps/' + toStr(idOf(id))))]; return models(APPM, gcall(S, 'Get-MgDeviceAppManagementMobileApp_List', 'GET', 'v1.0/deviceAppManagement/mobileApps' + qs(b, LISTQ))); });
def('New-MgDeviceAppManagementMobileApp', GAPP, { syn: 'New-MgDeviceAppManagementMobileApp -BodyParameter <Hashtable>', d: 'Ajoute une application. Pour le Microsoft Store : @odata.type #microsoft.graph.winGetApp et packageIdentifier (ex. 9WZDNCRFJ3PZ pour le Portail d\'entreprise).' }, (S, b) => { needModule(S, 'New-MgDeviceAppManagementMobileApp'); const cmd = 'New-MgDeviceAppManagementMobileApp_Create'; return [model(APPM, gcall(S, cmd, 'POST', 'v1.0/deviceAppManagement/mobileApps', bodyOf(b, cmd)))]; });
def('Remove-MgDeviceAppManagementMobileApp', GAPP, { syn: 'Remove-MgDeviceAppManagementMobileApp -MobileAppId <String>', d: 'Supprime une application.' }, (S, b, input) => { needModule(S, 'Remove-MgDeviceAppManagementMobileApp'); const cmd = 'Remove-MgDeviceAppManagementMobileApp_Delete'; gcall(S, cmd, 'DELETE', 'v1.0/deviceAppManagement/mobileApps/' + idArg(b, input, cmd, 'MobileAppId')); return []; });
def('Get-MgDeviceAppManagementMobileAppAssignment', GAPP, { syn: 'Get-MgDeviceAppManagementMobileAppAssignment -MobileAppId <String>', d: 'Affectations d\'une application (intent : required, available, uninstall).' }, (S, b, input) => { needModule(S, 'Get-MgDeviceAppManagementMobileAppAssignment'); const cmd = 'Get-MgDeviceAppManagementMobileAppAssignment_List'; return models('MicrosoftGraphMobileAppAssignment', gcall(S, cmd, 'GET', `v1.0/deviceAppManagement/mobileApps/${idArg(b, input, cmd, 'MobileAppId')}/assignments`)); });
def('New-MgDeviceAppManagementMobileAppAssignment', GAPP, { syn: 'New-MgDeviceAppManagementMobileAppAssignment -MobileAppId <String> -Intent <required|available|uninstall> -Target <Hashtable>', d: 'Affecte une application à un groupe.' }, (S, b) => { needModule(S, 'New-MgDeviceAppManagementMobileAppAssignment'); const cmd = 'New-MgDeviceAppManagementMobileAppAssignment_CreateExpanded'; const id = idArg(b, null, cmd, 'MobileAppId'); return [model('MicrosoftGraphMobileAppAssignment', gcall(S, cmd, 'POST', `v1.0/deviceAppManagement/mobileApps/${id}/assignments`, bodyOf(b, cmd, ['MobileAppId'])))]; });

// --------------------------------------------------------------- groupes, appareils Entra, utilisateurs
const GRP = 'MicrosoftGraphGroup';
def('Get-MgGroup', GG, { syn: 'Get-MgGroup [-GroupId <String>] [-Filter <String>] [-Top <Int32>] [-All]', d: 'Groupes Entra ID (affectés ou dynamiques). MembershipRule contient la règle d\'un groupe dynamique.', ex: ['Get-MgGroup -Filter "displayName eq \'GRP-INT-Pilote\'"', 'Get-MgGroup -Filter "startswith(displayName,\'GRP-INT\')" | Select-Object DisplayName, MembershipRule'] }, (S, b) => { needModule(S, 'Get-MgGroup'); const id = pget(b, 'GroupId') ?? b.pos[0]; if (id !== undefined) return [model(GRP, gcall(S, 'Get-MgGroup_Get', 'GET', 'v1.0/groups/' + toStr(idOf(id))))]; return models(GRP, gcall(S, 'Get-MgGroup_List', 'GET', 'v1.0/groups' + qs(b, LISTQ))); });
def('New-MgGroup', GG, { syn: 'New-MgGroup -DisplayName <String> -MailNickname <String> -MailEnabled:$false -SecurityEnabled [-GroupTypes DynamicMembership -MembershipRule <String> -MembershipRuleProcessingState On] [-Description <String>]', d: 'Crée un groupe de sécurité. Groupe dynamique d\'appareils Autopilot : MembershipRule = \'(device.devicePhysicalIds -any (_ -eq "[OrderID]:SIEGE"))\'.', ex: ['New-MgGroup -DisplayName "GRP-INT-Autopilot-Siege" -MailNickname "grpintautopilotsiege" -MailEnabled:$false -SecurityEnabled -GroupTypes "DynamicMembership" -MembershipRule \'(device.devicePhysicalIds -any (_ -eq "[OrderID]:SIEGE"))\' -MembershipRuleProcessingState "On"'] }, (S, b) => {
  needModule(S, 'New-MgGroup'); const cmd = 'New-MgGroup_CreateExpanded';
  const body = bodyOf(b, cmd);
  if (pget(b, '__sw_mailenabled') && body.mailEnabled === true) body.mailEnabled = true;
  if (body.groupTypes !== undefined) body.groupTypes = listArg(body.groupTypes);
  return [model(GRP, gcall(S, cmd, 'POST', 'v1.0/groups', body))];
});
def('Update-MgGroup', GG, { syn: 'Update-MgGroup -GroupId <String> [-MembershipRule <String>] [-Description <String>]', d: 'Modifie un groupe (par exemple la règle d\'un groupe dynamique).' }, (S, b, input) => { needModule(S, 'Update-MgGroup'); const cmd = 'Update-MgGroup_UpdateExpanded'; const id = idArg(b, input, cmd, 'GroupId'); gcall(S, cmd, 'PATCH', 'v1.0/groups/' + id, bodyOf(b, cmd, ['GroupId'])); return []; });
def('Get-MgGroupMember', GG, { syn: 'Get-MgGroupMember -GroupId <String> [-All]', d: 'Membres d\'un groupe (utilisateurs ou appareils ; le détail est dans AdditionalProperties).', ex: ['Get-MgGroupMember -GroupId $g.Id -All | ForEach-Object { $_.AdditionalProperties.displayName }'] }, (S, b, input) => { needModule(S, 'Get-MgGroupMember'); const cmd = 'Get-MgGroupMember_List'; const r = gcall(S, cmd, 'GET', `v1.0/groups/${idArg(b, input, cmd, 'GroupId')}/members`); return (r.value || []).map(m => { const o = T('MicrosoftGraphDirectoryObject', { Id: m.id, DeletedDateTime: null }); const ap = T('Hashtable', {}); for (const k of Object.keys(m)) if (k !== 'id') ap[k] = hashOf(m[k]); o.AdditionalProperties = ap; return o; }); });
def('Get-MgDevice', GID, { syn: 'Get-MgDevice [-DeviceId <String>] [-Filter <String>] [-All]', d: 'Objets d\'appareil Entra ID (jonction, conformité vue par Entra, PhysicalIds dont [OrderID] pour Autopilot).' }, (S, b) => { needModule(S, 'Get-MgDevice'); const id = pget(b, 'DeviceId') ?? b.pos[0]; if (id !== undefined) return [model('MicrosoftGraphDevice', gcall(S, 'Get-MgDevice_Get', 'GET', 'v1.0/devices/' + toStr(idOf(id))))]; return models('MicrosoftGraphDevice', gcall(S, 'Get-MgDevice_List', 'GET', 'v1.0/devices' + qs(b, LISTQ))); });
def('Get-MgUser', GU, { syn: 'Get-MgUser [-UserId <String>] [-Filter <String>] [-All]', d: 'Utilisateurs Entra ID.' }, (S, b) => { needModule(S, 'Get-MgUser'); const id = pget(b, 'UserId') ?? b.pos[0]; const r = gcall(S, 'Get-MgUser_List', 'GET', 'v1.0/users' + qs(b, LISTQ)); let list = r.value; if (id !== undefined) { list = list.filter(u => lc(u.id) === lc(idOf(id)) || lc(u.userPrincipalName) === lc(id)); if (!list.length) throw new PSError(`Resource '${toStr(id)}' does not exist or one of its queried reference-property objects are not present.`, { cmd: 'Get-MgUser_Get', graph: true, status: 404, code: 'Request_ResourceNotFound' }); } return list.map(u => model('MicrosoftGraphUser', u)); });

// --------------------------------------------------------------- clés BitLocker, mots de passe LAPS
def('Get-MgInformationProtectionBitlockerRecoveryKey', 'Microsoft.Graph.Identity.SignIns', { syn: 'Get-MgInformationProtectionBitlockerRecoveryKey [-BitlockerRecoveryKeyId <String>] [-Filter "deviceId eq \'<GUID>\'"] [-Property key]', d: 'Clés de récupération BitLocker sauvegardées dans Entra ID. La lecture de la clé elle-même exige -Property key et l\'autorisation BitlockerKey.Read.All ; elle est journalisée.', ex: ['Get-MgInformationProtectionBitlockerRecoveryKey -Filter "deviceId eq \'$($d.AzureAdDeviceId)\'"', 'Get-MgInformationProtectionBitlockerRecoveryKey -BitlockerRecoveryKeyId $k.Id -Property key | Select-Object -ExpandProperty Key'] }, (S, b) => {
  needModule(S, 'Get-MgInformationProtectionBitlockerRecoveryKey');
  const id = pget(b, 'BitlockerRecoveryKeyId') ?? b.pos[0];
  if (id !== undefined) { const r = model('MicrosoftGraphBitlockerRecoveryKey', gcall(S, 'Get-MgInformationProtectionBitlockerRecoveryKey_Get', 'GET', 'v1.0/informationProtection/bitlocker/recoveryKeys/' + toStr(idOf(id)) + qs(b, [['Property', 'select']]))); if (r.Key === undefined) r.Key = null; return [r]; }
  return models('MicrosoftGraphBitlockerRecoveryKey', gcall(S, 'Get-MgInformationProtectionBitlockerRecoveryKey_List', 'GET', 'v1.0/informationProtection/bitlocker/recoveryKeys' + qs(b, LISTQ))).map(r => { if (r.Key === undefined) r.Key = null; return r; });
});
def('Get-MgDirectoryDeviceLocalCredential', GID, { syn: 'Get-MgDirectoryDeviceLocalCredential [-DeviceLocalCredentialInfoId <String>] [-Property credentials]', d: 'Mots de passe Windows LAPS sauvegardés dans Entra ID (l\'Id est le DeviceId Entra). Le mot de passe est en base64 dans Credentials.PasswordBase64.' }, (S, b) => { needModule(S, 'Get-MgDirectoryDeviceLocalCredential'); const id = pget(b, 'DeviceLocalCredentialInfoId') ?? b.pos[0]; if (id !== undefined) return [model('MicrosoftGraphDeviceLocalCredentialInfo', gcall(S, 'Get-MgDirectoryDeviceLocalCredential_Get', 'GET', 'v1.0/directory/deviceLocalCredentials/' + toStr(idOf(id)) + qs(b, [['Property', 'select']])))]; return models('MicrosoftGraphDeviceLocalCredentialInfo', gcall(S, 'Get-MgDirectoryDeviceLocalCredential_List', 'GET', 'v1.0/directory/deviceLocalCredentials' + qs(b, LISTQ))); });
def('Get-LapsAADPassword', 'LAPS', { syn: 'Get-LapsAADPassword -DeviceIds <String[]> [-IncludePasswords] [-AsPlainText] [-IncludeHistory]', d: 'Module Windows LAPS : lit dans Entra ID le mot de passe administrateur local d\'un ou plusieurs postes (nom ou DeviceId). Nécessite Connect-MgGraph avec DeviceLocalCredential.Read.All.', ex: ['Get-LapsAADPassword -DeviceIds AUR-BIL-06 -IncludePasswords -AsPlainText'] }, (S, b) => {
  needModule(S, 'Get-LapsAADPassword');
  const ids = listArg(pget(b, 'DeviceIds') ?? b.pos[0]).map(toStr);
  if (!ids.length) throw new PSError('Cannot process command because of one or more missing mandatory parameters: DeviceIds.', { cmd: 'Get-LapsAADPassword' });
  const withPw = !!pget(b, 'IncludePasswords'); const plain = !!pget(b, 'AsPlainText'); const hist = !!pget(b, 'IncludeHistory');
  const out = [];
  for (const k of ids) {
    const d = INT.Q.dev(S.L, k); const devId = d ? d.azureADDeviceId : k;
    let r;
    try { r = INT.graph(S.L, 'GET', `v1.0/directory/deviceLocalCredentials/${devId}` + (withPw ? '?$select=credentials' : '')); }
    catch (e) { if (e instanceof INT.GraphError) throw new PSError(e.status === 404 ? `Failed to find the device '${k}' in Entra ID, or no Windows LAPS password has been backed up for it.` : e.message, { cmd: 'Get-LapsAADPassword' }); throw e; }
    const creds = r.credentials || [null];
    for (const [i, c] of creds.entries()) {
      if (i > 0 && !hist) break;
      out.push(T('LapsPassword', { DeviceName: r.deviceName, DeviceId: r.id, Account: c ? c.accountName : null, Password: c ? (plain ? INT.b64decode(c.passwordBase64) : 'System.Security.SecureString') : null, PasswordExpirationTime: new Date(Date.parse(r.refreshDateTime)), PasswordUpdateTime: c ? new Date(Date.parse(c.backupDateTime)) : new Date(Date.parse(r.lastBackupDateTime)) }));
    }
  }
  return out;
});

// --------------------------------------------------------------- accès conditionnel, audit
const CAP = 'MicrosoftGraphConditionalAccessPolicy';
def('Get-MgIdentityConditionalAccessPolicy', GIS, { syn: 'Get-MgIdentityConditionalAccessPolicy [-ConditionalAccessPolicyId <String>] [-Filter <String>]', d: 'Stratégies d\'accès conditionnel (State : enabled, disabled, enabledForReportingButNotEnforced).' }, (S, b) => { needModule(S, 'Get-MgIdentityConditionalAccessPolicy'); const id = pget(b, 'ConditionalAccessPolicyId') ?? b.pos[0]; if (id !== undefined) return [model(CAP, gcall(S, 'Get-MgIdentityConditionalAccessPolicy_Get', 'GET', 'v1.0/identity/conditionalAccess/policies/' + toStr(idOf(id))))]; return models(CAP, gcall(S, 'Get-MgIdentityConditionalAccessPolicy_List', 'GET', 'v1.0/identity/conditionalAccess/policies' + qs(b, LISTQ))); });
def('Update-MgIdentityConditionalAccessPolicy', GIS, { syn: 'Update-MgIdentityConditionalAccessPolicy -ConditionalAccessPolicyId <String> [-State <String>] [-Conditions <Hashtable>] [-GrantControls <Hashtable>] [-BodyParameter <Hashtable>]', d: 'Modifie une stratégie. Attention : l\'objet conditions.users envoyé remplace celui en place (reprends includeUsers avec les exclusions).', ex: ['Update-MgIdentityConditionalAccessPolicy -ConditionalAccessPolicyId $ca.Id -State enabled'] }, (S, b, input) => { needModule(S, 'Update-MgIdentityConditionalAccessPolicy'); const cmd = 'Update-MgIdentityConditionalAccessPolicy_UpdateExpanded'; const id = idArg(b, input, cmd, 'ConditionalAccessPolicyId'); gcall(S, cmd, 'PATCH', 'v1.0/identity/conditionalAccess/policies/' + id, bodyOf(b, cmd, ['ConditionalAccessPolicyId'])); return []; });
def('Get-MgDeviceManagementAuditEvent', GDM, { syn: 'Get-MgDeviceManagementAuditEvent [-Filter <String>] [-Top <Int32>] [-All]', d: 'Journal d\'audit Intune : qui a fait quoi, quand, sur quel objet.' }, (S, b) => { needModule(S, 'Get-MgDeviceManagementAuditEvent'); return models('MicrosoftGraphAuditEvent', gcall(S, 'Get-MgDeviceManagementAuditEvent_List', 'GET', 'v1.0/deviceManagement/auditEvents' + qs(b, LISTQ))); });

// ===================================================================== poste Windows (services, BitLocker, Defender, pare-feu, LAPS, MDM)
const devOf = S => S.dev || (S.host.device ? INT.Q.dev(S.L, S.host.device) : null);
const SVC_DN = { Spooler: 'Print Spooler', IntuneManagementExtension: 'Microsoft Intune Management Extension', WinDefend: 'Microsoft Defender Antivirus Service', LanmanWorkstation: 'Workstation', wuauserv: 'Windows Update', dmwappushservice: 'Device Management Wireless Application Protocol (WAP) Push message Routing Service', mpssvc: 'Windows Defender Firewall', BITS: 'Background Intelligent Transfer Service' };
function services(S) {
  const d = devOf(S);
  if (d) { if (!d.services.mpssvc) Object.assign(d.services, { mpssvc: 'Running', dmwappushservice: 'Running', BITS: 'Running' }); d.svcStart = d.svcStart || {}; return { map: d.services, start: d.svcStart, d }; }
  S.host.services = S.host.services || { Spooler: 'Running', WinDefend: 'Running', LanmanWorkstation: 'Running', wuauserv: 'Running', mpssvc: 'Running', dmwappushservice: 'Running', BITS: 'Running' }; S.host.svcStart = S.host.svcStart || {};
  return { map: S.host.services, start: S.host.svcStart, d: null };
}
const svcObj = (sv, n) => T('Service', { Status: sv.map[n], Name: n, DisplayName: SVC_DN[n] || n, StartType: sv.start[n] || (n === 'dmwappushservice' || n === 'BITS' ? 'Manual' : 'Automatic'), ServiceName: n, CanStop: sv.map[n] === 'Running' });
const svcNames = (S, b, input, cmd) => {
  const sv = services(S); let names = listArg(pget(b, 'Name') ?? (b.pos.length ? b.pos : undefined)).map(x => isObj(x) ? x.Name : toStr(x));
  if (!names.length && input && input.length) names = input.map(x => isObj(x) ? x.Name : toStr(x));
  return names.map(n => { const k = Object.keys(sv.map).find(x => lc(x) === lc(n) || lc(SVC_DN[x] || '') === lc(n)); if (!k) throw new PSError(`Cannot find any service with service name '${n}'.`, { cmd, cat: 'ObjectNotFound: (' + n + ':String) [' + cmd + '], ServiceCommandException', fq: 'NoServiceFoundForGivenName,Microsoft.PowerShell.Commands.' + cmd.replace('-', '') + 'Command' }); return k; });
};
def('Get-Service', MGMT, { syn: 'Get-Service [[-Name] <String[]>]', d: 'État des services Windows du poste.' }, (S, b) => { const sv = services(S); const names = (pget(b, 'Name') ?? b.pos[0]) !== undefined ? svcNames(S, b, null, 'Get-Service') : Object.keys(sv.map).sort((x, y) => x.localeCompare(y)); return names.map(n => svcObj(sv, n)); });
for (const [verb, st] of [['Start', 'Running'], ['Stop', 'Stopped'], ['Restart', 'Running']]) def(verb + '-Service', MGMT, { syn: `${verb}-Service [-Name] <String[]> [-PassThru]`, d: `${verb === 'Start' ? 'Démarre' : verb === 'Stop' ? 'Arrête' : 'Redémarre'} un service (session administrateur requise).` }, (S, b, input) => {
  const sv = services(S); const names = svcNames(S, b, input, verb + '-Service');
  for (const n of names) { if (verb !== 'Stop' && sv.start[n] === 'Disabled') throw new PSError(`Service '${SVC_DN[n] || n} (${n})' cannot be started due to the following error: Cannot start service ${n} on computer '.'.`, { cmd: verb + '-Service' }); sv.map[n] = st; INT.ev(S.L, 'svc', { device: sv.d && sv.d.deviceName, name: n, state: st }); }
  return pget(b, 'PassThru') ? names.map(n => svcObj(sv, n)) : [];
});
def('Set-Service', MGMT, { syn: 'Set-Service [-Name] <String> [-StartupType <Automatic|Manual|Disabled>] [-Status <Running|Stopped>]', d: 'Modifie le type de démarrage (ou l\'état) d\'un service.' }, (S, b, input) => {
  const sv = services(S); const names = svcNames(S, b, input, 'Set-Service');
  const t = pget(b, 'StartupType'); if (t !== undefined && !/^(automatic|manual|disabled|automaticdelayedstart)$/i.test(toStr(t))) throw new PSError(`Cannot bind parameter 'StartupType'. Cannot convert value "${toStr(t)}" to type "Microsoft.PowerShell.Commands.ServiceStartupType". Error: "Unable to match the identifier name ${toStr(t)} to a valid enumerator name. Specify one of the following enumerator names and try again:\nAutomatic, Manual, Disabled, AutomaticDelayedStart, InvalidValue"`, { cmd: 'Set-Service' });
  for (const n of names) { if (t !== undefined) sv.start[n] = toStr(t).replace(/^./, c => c.toUpperCase()); const s = pget(b, 'Status'); if (s !== undefined) sv.map[n] = /^run/i.test(toStr(s)) ? 'Running' : 'Stopped'; INT.ev(S.L, 'svc', { device: sv.d && sv.d.deviceName, name: n, start: sv.start[n] }); }
  return [];
});
function blVolume(S) {
  const d = devOf(S); const bl = d ? d.bl : { status: 'FullyDecrypted', method: 'None', percent: 0, protectors: [] };
  return T('BitLockerVolume', { ComputerName: S.host.name, MountPoint: 'C:', EncryptionMethod: bl.method, AutoUnlockEnabled: null, AutoUnlockKeyStored: false, MetadataVersion: 2, VolumeStatus: bl.status, ProtectionStatus: bl.status === 'FullyEncrypted' ? 'On' : 'Off', LockStatus: 'Unlocked', EncryptionPercentage: bl.percent, WipePercentage: 0, VolumeType: 'OperatingSystem', CapacityGB: 475.82, KeyProtector: bl.protectors.map(p => T('KeyProtector', { KeyProtectorId: p.id, AutoUnlockProtector: null, KeyProtectorType: p.type, KeyFileName: '', RecoveryPassword: p.pw || '', KeyCertificateType: null, Thumbprint: '' })) });
}
def('Get-BitLockerVolume', 'BitLocker', { syn: 'Get-BitLockerVolume [[-MountPoint] <String>]', d: 'État BitLocker d\'un volume et ses protecteurs de clé (KeyProtector).', ex: ['(Get-BitLockerVolume -MountPoint C:).KeyProtector'] }, (S) => [blVolume(S)]);
function escrow(S, cmd, id) {
  const d = devOf(S); if (!d) throw new PSError('This device is not joined to Microsoft Entra ID.', { cmd });
  const p = d.bl.protectors.find(x => lc(x.id) === lc(String(id || '').trim()) || lc(x.id.replace(/[{}]/g, '')) === lc(String(id || '').replace(/[{}]/g, '').trim()));
  if (!p) throw new PSError(`The key protector ID ${id} was not found on this volume. (Exception from HRESULT: 0x80310043)`, { cmd });
  if (p.type !== 'RecoveryPassword') throw new PSError('Only numerical password (recovery password) protectors can be backed up to Microsoft Entra ID.', { cmd });
  if (d.joinType !== 'azureADJoined' && d.joinType !== 'hybridAzureADJoined') throw new PSError('The device is not joined to Microsoft Entra ID.', { cmd });
  const kid = p.id.replace(/[{}]/g, '').toLowerCase();
  if (!S.L.bitlocker.some(k => k.id === kid)) S.L.bitlocker.push({ id: kid, createdDateTime: S.L.now, deviceId: d.azureADDeviceId, volumeType: 'operatingSystemVolume', key: p.pw });
  INT.ev(S.L, 'bl-escrow', { device: d.deviceName, key: kid });
  return p;
}
def('BackupToAAD-BitLockerKeyProtector', 'BitLocker', { syn: 'BackupToAAD-BitLockerKeyProtector -MountPoint <String> -KeyProtectorId <String>', d: 'Sauvegarde un mot de passe de récupération (protecteur RecoveryPassword) dans Microsoft Entra ID.', ex: ['$kp = (Get-BitLockerVolume -MountPoint C:).KeyProtector | Where-Object KeyProtectorType -eq \'RecoveryPassword\'', 'BackupToAAD-BitLockerKeyProtector -MountPoint C: -KeyProtectorId $kp.KeyProtectorId'] }, (S, b) => { const id = pget(b, 'KeyProtectorId'); if (id === undefined) throw new PSError('Cannot process command because of one or more missing mandatory parameters: KeyProtectorId.', { cmd: 'BackupToAAD-BitLockerKeyProtector' }); escrow(S, 'BackupToAAD-BitLockerKeyProtector', toStr(idOf(id))); return [blVolume(S)]; });
def('Get-MpComputerStatus', 'Defender', { syn: 'Get-MpComputerStatus', d: 'État de Microsoft Defender Antivirus (protection en temps réel, âge des renseignements de sécurité).' }, (S) => {
  const d = devOf(S); const df = d ? d.defender : { enabled: true, rtp: true, sigAgeDays: 0, version: '4.18.25110.5' };
  return [T('MpComputerStatus', { AMEngineVersion: '1.1.25110.1', AMProductVersion: df.version, AMRunningMode: 'Normal', AMServiceEnabled: df.enabled, AntispywareEnabled: df.enabled, AntispywareSignatureAge: df.sigAgeDays, AntivirusEnabled: df.enabled, AntivirusSignatureAge: df.sigAgeDays, AntivirusSignatureLastUpdated: new Date(S.L.now - df.sigAgeDays * D - 3 * H), AntivirusSignatureVersion: '1.441.' + (612 - df.sigAgeDays * 4) + '.0', BehaviorMonitorEnabled: df.rtp, IsTamperProtected: true, NISEnabled: true, OnAccessProtectionEnabled: df.rtp, RealTimeProtectionEnabled: df.rtp, ComputerState: 0 })];
});
def('Update-MpSignature', 'Defender', { syn: 'Update-MpSignature', d: 'Met à jour les renseignements de sécurité de Defender sur le poste.' }, (S) => { const d = devOf(S); if (d) { d.defender.sigAgeDays = 0; INT.ev(S.L, 'sig-update', { device: d.deviceName, from: 'device' }); } return []; });
def('Start-MpScan', 'Defender', { syn: 'Start-MpScan [-ScanType QuickScan|FullScan]', d: 'Lance une analyse Defender sur le poste.' }, (S) => { const d = devOf(S); INT.ev(S.L, 'av-scan', { device: d && d.deviceName, from: 'device' }); return []; });
def('Set-MpPreference', 'Defender', { syn: 'Set-MpPreference [-DisableRealtimeMonitoring <Boolean>]', d: 'Modifie les préférences Defender. Avec la protection contre les falsifications (tamper protection), les changements locaux contraires à la stratégie sont ignorés.' }, (S, b) => { const d = devOf(S); const v = pget(b, 'DisableRealtimeMonitoring'); if (d && v !== undefined) { if (truthy(v)) return [fmtObj('[Simulation] Protection contre les falsifications active : la désactivation locale est ignorée.')]; d.defender.rtp = true; } return []; });
const FW = ['Domain', 'Private', 'Public'];
const fwObj = (d, n) => T('FirewallProfile', { Name: n, Enabled: d ? (d.firewall[lc(n)] ? 'True' : 'False') : 'True', DefaultInboundAction: 'NotConfigured', DefaultOutboundAction: 'NotConfigured', AllowInboundRules: 'NotConfigured', NotifyOnListen: 'False', LogFileName: '%systemroot%\\system32\\LogFiles\\Firewall\\pfirewall.log' });
def('Get-NetFirewallProfile', 'NetSecurity', { syn: 'Get-NetFirewallProfile [-Profile <Domain|Private|Public>]', d: 'État des trois profils du pare-feu Windows Defender.' }, (S, b) => { const d = devOf(S); const ps = listArg(pget(b, 'Profile', 'Name') ?? b.pos[0]); const names = ps.length ? ps.map(p => FW.find(x => lc(x) === lc(p)) || (() => { throw new PSError(`No MSFT_NetFirewallProfile objects found with property 'Name' equal to '${p}'.  Verify the value of the property and retry.`, { cmd: 'Get-NetFirewallProfile' }); })()) : FW; return names.map(n => fwObj(d, n)); });
def('Set-NetFirewallProfile', 'NetSecurity', { syn: 'Set-NetFirewallProfile [-Profile <String[]>] [-All] -Enabled <True|False>', d: 'Active ou désactive le pare-feu Windows par profil.', ex: ['Set-NetFirewallProfile -Profile Domain,Public,Private -Enabled True'] }, (S, b) => {
  const d = devOf(S); const en = pget(b, 'Enabled'); if (en === undefined) return [];
  const on = /^(true|1)$/i.test(toStr(en)) || en === true; if (!/^(true|false|1|0)$/i.test(toStr(en)) && typeof en !== 'boolean') throw new PSError(`Cannot bind parameter 'Enabled'. Cannot convert value "${toStr(en)}" to type "Microsoft.PowerShell.Cmdletization.GeneratedTypes.NetSecurity.GpoBoolean".`, { cmd: 'Set-NetFirewallProfile' });
  const ps = pget(b, 'All') ? FW : listArg(pget(b, 'Profile', 'Name') ?? b.pos[0]).map(p => FW.find(x => lc(x) === lc(p)) || p);
  if (!ps.length) throw new PSError('Cannot process command because of one or more missing mandatory parameters: Profile.', { cmd: 'Set-NetFirewallProfile' });
  if (d) for (const p of ps) d.firewall[lc(p)] = on;
  INT.ev(S.L, 'fw-set', { device: d && d.deviceName, on, profiles: ps });
  return [];
});
def('Invoke-LapsPolicyProcessing', 'LAPS', { syn: 'Invoke-LapsPolicyProcessing', d: 'Déclenche immédiatement le cycle Windows LAPS (application de la stratégie, rotation et sauvegarde si nécessaire).' }, (S) => {
  const d = devOf(S); if (!d) throw new PSError('Windows LAPS is not configured on this device.', { cmd: 'Invoke-LapsPolicyProcessing' });
  const r = INT.lapsProcess(S.L, d, false); if (!r.ok) throw new PSError(r.msg, { cmd: 'Invoke-LapsPolicyProcessing' });
  return r.rotated ? [fmtObj('[Simulation] Journal Microsoft-Windows-LAPS/Operational : 10020 (mot de passe mis à jour), 10029 (sauvegarde dans Microsoft Entra ID réussie).')] : [fmtObj('[Simulation] Journal Microsoft-Windows-LAPS/Operational : 10004 (traitement terminé, aucune rotation nécessaire).')];
});
def('Reset-LapsPassword', 'LAPS', { syn: 'Reset-LapsPassword', d: 'Force une nouvelle rotation du mot de passe administrateur local géré par Windows LAPS et sa sauvegarde.' }, (S) => {
  const d = devOf(S); if (!d) throw new PSError('Windows LAPS is not configured on this device.', { cmd: 'Reset-LapsPassword' });
  const r = INT.lapsProcess(S.L, d, true); if (!r.ok) throw new PSError(r.msg, { cmd: 'Reset-LapsPassword' });
  INT.ev(S.L, 'laps-reset', { device: d.deviceName }); return [];
});
const PUSH = d => '\\Microsoft\\Windows\\EnterpriseMgmt\\{' + gid('enr:' + (d ? d.deviceName : 'x')).toUpperCase() + '}\\';
def('Get-ScheduledTask', 'ScheduledTasks', { syn: 'Get-ScheduledTask [[-TaskName] <String>] [-TaskPath <String>]', d: 'Tâches planifiées. La tâche « PushLaunch » d\'EnterpriseMgmt déclenche une synchronisation MDM.' }, (S, b) => {
  const d = devOf(S); const all = d ? [['PushLaunch', PUSH(d)], ['Schedule #1 created by enrollment client', PUSH(d)], ['Schedule to run OMADMClient by client', PUSH(d)], ['IntuneManagementExtension Health Evaluation', '\\Microsoft\\Intune\\']] : [];
  const n = pget(b, 'TaskName') ?? b.pos[0];
  const list = n === undefined ? all : all.filter(t => compare('like', t[0], toStr(n)));
  if (n !== undefined && !list.length) throw new PSError(`No MSFT_ScheduledTask objects found with property 'TaskName' equal to '${toStr(n)}'.  Verify the value of the property and retry.`, { cmd: 'Get-ScheduledTask' });
  return list.map(t => T('ScheduledTask', { TaskPath: t[1], TaskName: t[0], State: 'Ready' }));
});
def('Start-ScheduledTask', 'ScheduledTasks', { syn: 'Start-ScheduledTask [-TaskName] <String> [-TaskPath <String>]', d: 'Démarre une tâche planifiée. Start-ScheduledTask -TaskName PushLaunch force la synchronisation du poste avec Intune.' }, (S, b, input) => {
  const d = devOf(S); const n = toStr(pget(b, 'TaskName') ?? b.pos[0] ?? (input && input[0] && input[0].TaskName) ?? '');
  if (!d || !n) throw new PSError(`The system cannot find the file specified.`, { cmd: 'Start-ScheduledTask' });
  if (lc(n) === 'pushlaunch' || /enrollment client|omadmclient/i.test(n)) { const ok = INT.syncDevice(S.L, d, 'device'); if (ok) INT.ev(S.L, 'device-sync', { device: d.deviceName }); return []; }
  if (/intunemanagementextension/i.test(n)) return [];
  throw new PSError(`The system cannot find the file specified.`, { cmd: 'Start-ScheduledTask' });
});
def('Restart-Computer', MGMT, { syn: 'Restart-Computer [-Force]', d: 'Redémarre le poste.' }, (S) => { const d = devOf(S); INT.ev(S.L, 'reboot', { device: d && d.deviceName, from: 'device' }); return [fmtObj('[Simulation] Le poste redémarre puis la session est rouverte (labo).')]; });

// --------------------------------------------------------------- stratégie d'exécution, PowerShell Gallery, Autopilot (OOBE)
def('Get-ExecutionPolicy', SEC, { syn: 'Get-ExecutionPolicy [-List]', d: 'Stratégie d\'exécution des scripts en vigueur.' }, (S, b) => { const eff = S.procPolicy || S.host.policy || 'RemoteSigned'; if (pget(b, 'List')) return ['MachinePolicy', 'UserPolicy', 'Process', 'CurrentUser', 'LocalMachine'].map(sc => T('PSCustomObject', { Scope: sc, ExecutionPolicy: sc === 'Process' ? (S.procPolicy || 'Undefined') : sc === 'LocalMachine' ? (S.host.policy || 'RemoteSigned') : 'Undefined' })); return [eff]; });
def('Set-ExecutionPolicy', SEC, { syn: 'Set-ExecutionPolicy [-ExecutionPolicy] <String> [-Scope <Process|CurrentUser|LocalMachine>] [-Force]', d: 'Change la stratégie d\'exécution. -Scope Process ne vaut que pour la session en cours (méthode recommandée en OOBE).' }, (S, b) => {
  const pol = toStr(pget(b, 'ExecutionPolicy') ?? b.pos[0] ?? ''); const scope = toStr(pget(b, 'Scope') || 'LocalMachine');
  const POL = ['Restricted', 'AllSigned', 'RemoteSigned', 'Unrestricted', 'Bypass', 'Undefined', 'Default'];
  const P2 = POL.find(x => lc(x) === lc(pol)); if (!P2) throw new PSError(`Cannot bind parameter 'ExecutionPolicy'. Cannot convert value "${pol}" to type "Microsoft.PowerShell.ExecutionPolicy". Error: "Unable to match the identifier name ${pol} to a valid enumerator name. Specify one of the following enumerator names and try again:\nUnrestricted, RemoteSigned, AllSigned, Restricted, Default, Bypass, Undefined"`, { cmd: 'Set-ExecutionPolicy' });
  const apply = () => { if (/process/i.test(scope)) S.procPolicy = P2; else S.host.policy = P2; INT.ev(S.L, 'execpolicy', { host: S.host.name, scope, policy: P2 }); };
  if (pget(b, 'Force') || S.host.edition === 'Core') { apply(); return []; }
  S.pending = { ask: '[Y] Yes  [A] Yes to All  [N] No  [L] No to All  [S] Suspend  [?] Help (default is "N"): ', fn: ans => { if (/^(y|a)/i.test(ans)) { apply(); return ''; } return ''; } };
  return [fmtObj('\nExecution Policy Change\nThe execution policy helps protect you from scripts that you do not trust. Changing the execution policy might expose\nyou to the security risks described in the about_Execution_Policies help topic at\nhttps:/go.microsoft.com/fwlink/?LinkID=135170. Do you want to change the execution policy?')];
});
def('Install-Script', 'PowerShellGet', { syn: 'Install-Script -Name <String> [-Force]', d: 'Installe un script depuis PowerShell Gallery (ici : Get-WindowsAutopilotInfo).' }, (S, b) => {
  const n = toStr(pget(b, 'Name') ?? b.pos[0] ?? '');
  if (!/^get-windowsautopilotinfo$/i.test(n)) throw new PSError(`No match was found for the specified search criteria and script name '${n}'. Try Get-PSRepository to see all available registered script repositories.`, { cmd: 'PackageManagement\\Install-Package' });
  const done = () => { S.host.scriptInstalled = true; INT.ev(S.L, 'install-script', { host: S.host.name }); };
  if (pget(b, 'Force')) { done(); return []; }
  S.pending = { ask: '[Y] Yes  [N] No  [S] Suspend  [?] Help (default is "Y"): ', fn: ans => {
    if (/^n/i.test(ans)) return 'Install-Script : NuGet provider is required to interact with NuGet-based repositories. Please ensure that \'2.8.5.201\' or newer version of NuGet provider is installed.';
    S.pending = { ask: '[Y] Yes  [A] Yes to All  [N] No  [L] No to All  [S] Suspend  [?] Help (default is "N"): ', fn: a2 => { if (/^(y|a)/i.test(a2)) done(); return ''; } };
    return '\nUntrusted repository\nYou are installing the scripts from an untrusted repository. If you trust this repository, change its InstallationPolicy\nvalue by running the Set-PSRepository cmdlet. Are you sure you want to install the scripts from \'PSGallery\'?';
  } };
  return [fmtObj('\nNuGet provider is required to continue\nPowerShellGet requires NuGet provider version \'2.8.5.201\' or newer to interact with NuGet-based repositories. The NuGet\nprovider must be available in \'C:\\Program Files\\PackageManagement\\ProviderAssemblies\' or\n\'C:\\Users\\defaultuser0\\AppData\\Local\\PackageManagement\\ProviderAssemblies\'. You can also install the NuGet provider by\nrunning \'Install-PackageProvider -Name NuGet -MinimumVersion 2.8.5.201 -Force\'. Do you want PowerShellGet to install and\nimport the NuGet provider now?')];
});
const hwHash = serial => INT.b64encode('T0FB' + U.hex('hwh:' + serial, 72)).slice(0, 96);
def('Get-WindowsAutopilotInfo', 'Script', { syn: 'Get-WindowsAutopilotInfo [-OutputFile <String>] [-GroupTag <String>] [-AssignedUser <String>] [-Online] [-Assign]', d: 'Script communautaire de Microsoft (PowerShell Gallery) : lit le numéro de série et l\'empreinte matérielle du poste ; -OutputFile écrit le CSV d\'import, -Online l\'envoie directement dans Intune.', ex: ['Get-WindowsAutopilotInfo -Online -GroupTag SIEGE'] }, (S, b) => {
  const cmd = 'Get-WindowsAutopilotInfo';
  if (!S.host.scriptInstalled) throw new PSError(`The term '${cmd}' is not recognized as the name of a cmdlet, function, script file, or operable program. Check the spelling of the name, or if a path was included, verify that the path is correct and try again.`, { cmd, notfound: true });
  const pol = S.procPolicy || S.host.policy || 'Restricted';
  if (/^(restricted|allsigned)$/i.test(pol)) throw new PSError(`File C:\\Program Files\\WindowsPowerShell\\Scripts\\Get-WindowsAutopilotInfo.ps1 cannot be loaded because running scripts is disabled on this system. For more information, see about_Execution_Policies at https:/go.microsoft.com/fwlink/?LinkID=135170.`, { cmd, cat: 'SecurityError: (:) [], PSSecurityException', fq: 'UnauthorizedAccess' });
  const serial = S.host.serial || (devOf(S) || {}).serialNumber || 'UNKNOWN'; const tag = toStr(pget(b, 'GroupTag') ?? ''); const user = toStr(pget(b, 'AssignedUser') ?? '');
  const hash = hwHash(serial); const out = [];
  const of = pget(b, 'OutputFile');
  if (of !== undefined) {
    const head = ['Device Serial Number', 'Windows Product ID', 'Hardware Hash'].concat(tag ? ['Group Tag'] : []).concat(user ? ['Assigned User'] : []);
    const row = [serial, '', hash].concat(tag ? [tag] : []).concat(user ? [user] : []);
    writeFile(S, toStr(of), head.join(',') + '\r\n' + row.join(',') + '\r\n', false, cmd);
    INT.ev(S.L, 'hwid-file', { serial, tag });
  }
  if (pget(b, 'Online')) {
    out.push('Installing module WindowsAutopilotIntune', 'Installing module Microsoft.Graph.Authentication', 'Installing module Microsoft.Graph.Groups', 'Installing module Microsoft.Graph.Identity.DirectoryManagement',
      '[Simulation] Connexion interactive au locataire Aurora Sport : ' + INT.ADMIN + ' (rôle Administrateur Intune, MFA satisfaite).', `Connected to Intune tenant ${INT.TENANT_ID}`,
      `Gathered details for device with serial number: ${serial}`, 'Waiting for 1 of 1 to be imported');
    S.L.actor = INT.ADMIN; const a = INT.importAutopilot(S.L, serial, tag, hash, user); a.enrollmentState = 'notContacted';
    out.push('All devices imported.  Elapsed time to complete import: 41 seconds', 'Waiting for 1 of 1 to be synced', 'All devices synced.  Elapsed time to complete sync: 14 seconds');
    if (pget(b, 'Assign')) {
      INT.refreshAutopilot(S.L);
      out.push('Waiting for 1 of 1 to be assigned');
      if (a.assignedProfileId) { a.deploymentProfileAssignmentStatus = 'assignedInSync'; out.push('Profiles assigned to all devices.  Elapsed time to complete assignment: 312 seconds'); }
      else out.push('[Simulation] Aucun profil de déploiement n\'est affecté à ce numéro de série : le script attendrait indéfiniment. Vérifie le groupe dynamique et l\'affectation du profil, puis relance.');
    }
  }
  if (of === undefined && !pget(b, 'Online')) return [T('PSCustomObject', { 'Device Serial Number': serial, 'Windows Product ID': '', 'Hardware Hash': hash.slice(0, 40) + '…' })];
  return out.length ? [fmtObj(out.join('\n'))] : [];
});

// ===================================================================== exécutables natifs
function dsregcmd(S, argv) {
  const a = argv.map(lc);
  if (!a.length || a.includes('/?')) return 'DSREGCMD switches\n                        /? : Displays the help message for DSREGCMD\n                   /status : Displays the device join status\n              /status_old : Displays the device join status in old format\n                     /join : Schedules and monitors the Autojoin task to Hybrid Join the device\n                    /leave : Performs Hybrid Unjoin\n                    /debug : Displays debug messages\n               /refreshprt : Refreshes PRT in the CloudAP cache\n';
  if (a.includes('/leave') || a.includes('/join')) return 'Error: this operation requires the device to be joined to an on-premises Active Directory domain.';
  if (a.includes('/refreshprt')) return '';
  if (!a.includes('/status')) return 'DSREGCMD: unknown switch ' + argv[0];
  const d = devOf(S); const box = t => ['+----------------------------------------------------------------------+', '| ' + t.padEnd(69) + '|', '+----------------------------------------------------------------------+', ''];
  const kv = (k, v) => k.padStart(26) + ' : ' + v;
  const joined = !!d && d.joinType !== 'azureADRegistered';
  const out = [''].concat(box('Device State'), [kv('AzureAdJoined', joined ? 'YES' : 'NO'), kv('EnterpriseJoined', 'NO'), kv('DomainJoined', d && d.joinType === 'hybridAzureADJoined' ? 'YES' : 'NO'), kv('Device Name', S.host.name), '']);
  if (joined) {
    out.push(...box('Device Details'), kv('DeviceId', d.azureADDeviceId), kv('Thumbprint', U.hex('tp' + d.deviceName, 40).toUpperCase()), kv('DeviceCertificateValidity', `[ ${U.fmtIso(d.enrolledDateTime).replace('T', ' ').replace('Z', '.000 UTC')} -- ${U.fmtIso(d.enrolledDateTime + 3650 * D).replace('T', ' ').replace('Z', '.000 UTC')} ]`), kv('KeyContainerId', gid('kc' + d.deviceName)), kv('KeyProvider', 'Microsoft Platform Crypto Provider'), kv('TpmProtected', d.tpm ? 'YES' : 'NO'), kv('DeviceAuthStatus', 'SUCCESS'), '');
    out.push(...box('Tenant Details'), kv('TenantName', 'Aurora Sport'), kv('TenantId', INT.TENANT_ID), kv('AuthCodeUrl', `https://login.microsoftonline.com/${INT.TENANT_ID}/oauth2/authorize`), kv('AccessTokenUrl', `https://login.microsoftonline.com/${INT.TENANT_ID}/oauth2/token`), kv('MdmUrl', 'https://enrollment.manage.microsoft.com/enrollmentserver/discovery.svc'), kv('MdmTouUrl', 'https://portal.manage.microsoft.com/TermsofUse.aspx'), kv('MdmComplianceUrl', 'https://portal.manage.microsoft.com/?portalAction=Compliance'), kv('SettingsUrl', ''), kv('JoinSrvVersion', '2.0'), kv('JoinSrvUrl', 'https://enterpriseregistration.windows.net/EnrollmentServer/device/'), kv('JoinSrvId', 'urn:ms-drs:enterpriseregistration.windows.net'), kv('KeySrvVersion', '1.0'), kv('KeySrvUrl', 'https://enterpriseregistration.windows.net/EnrollmentServer/key/'), kv('KeySrvId', 'urn:ms-drs:enterpriseregistration.windows.net'), kv('WebAuthNSrvVersion', '1.0'), kv('DeviceManagementSrvVer', '1.0'), kv('DeviceManagementSrvUrl', `https://enterpriseregistration.windows.net/manage/${INT.TENANT_ID}/`), kv('DeviceManagementSrvId', 'urn:ms-drs:enterpriseregistration.windows.net'), '');
    const user = d.userPrincipalName && S.host.kind === 'device' && !/^Administrator/.test(S.host.user);
    out.push(...box('User State'), kv('NgcSet', user ? 'YES' : 'NO'), kv('WorkplaceJoined', 'NO'), kv('WamDefaultSet', user ? 'YES' : 'NO'), kv('WamDefaultAuthority', user ? 'organizations' : ''), kv('WamDefaultId', user ? 'https://login.microsoft.com' : ''), '');
    out.push(...box('SSO State'), kv('AzureAdPrt', user ? 'YES' : 'NO'), kv('AzureAdPrtUpdateTime', user ? U.fmtIso(S.L.now - 52 * MIN).replace('T', ' ').replace('Z', '.000 UTC') : ''), kv('AzureAdPrtExpiryTime', user ? U.fmtIso(S.L.now + 14 * D - 52 * MIN).replace('T', ' ').replace('Z', '.000 UTC') : ''), kv('EnterprisePrt', 'NO'), '');
  } else {
    out.push(...box('Diagnostic Data'), kv('Diagnostics Reference', 'www.microsoft.com/aadjerrors'), kv('User Context', 'UN-ELEVATED User'), kv('Client Time', U.fmtIso(S.L.now).replace('T', ' ').replace('Z', '.000 UTC')), kv('AD Connectivity Test', 'SKIPPED'), kv('DRS Discovery Test', 'SKIPPED'), kv('DRS Connectivity Test', 'SKIPPED'), kv('Token acquisition Test', 'SKIPPED'), kv('Fallback to Sync-Join', 'ENABLED'), '');
  }
  out.push(...box('Work Account'), kv('WorkplaceJoined', 'NO'), '');
  INT.ev(S.L, 'dsregcmd', { host: S.host.name });
  return out.join('\n');
}
function manageBde(S, argv) {
  const head = 'BitLocker Drive Encryption: Configuration Tool version 10.0.26100\nCopyright (C) 2013 Microsoft Corporation. All rights reserved.\n';
  const a = argv.map(lc); const d = devOf(S);
  if (!a.length || a.includes('-?') || a.includes('/?')) return head + '\nmanage-bde[.exe] -parameter [arguments]\n\nDescription:\n    Configures BitLocker Drive Encryption on disk volumes.\n\nParameter List:\n    -status     Provides information about BitLocker-capable volumes.\n    -on         Encrypts the volume and turns BitLocker protection on.\n    -off        Decrypts the volume and turns BitLocker protection off.\n    -protectors Manages protection methods for the encryption key.\n    -unlock     Allows access to BitLocker-encrypted data.\n    -lock       Prevents access to BitLocker-encrypted data.\n';
  if (!d) return head + '\nERROR: An attempt to access a required resource was denied.\n';
  const bl = d.bl; const enc = bl.status === 'FullyEncrypted';
  const MN = { XtsAes256: 'XTS-AES 256', XtsAes128: 'XTS-AES 128', Aes256: 'AES 256', Aes128: 'AES 128', None: 'None' };
  if (a[0] === '-status') {
    return head + '\nVolume C: [Windows]\n[OS Volume]\n\n    Size:                 475.82 GB\n    BitLocker Version:    ' + (enc ? '2.0' : 'None') + '\n    Conversion Status:    ' + (enc ? 'Fully Encrypted' : 'Fully Decrypted') + '\n    Percentage Encrypted: ' + (enc ? '100.0%' : '0.0%') + '\n    Encryption Method:    ' + MN[bl.method] + '\n    Protection Status:    ' + (enc ? 'Protection On' : 'Protection Off') + '\n    Lock Status:          Unlocked\n    Identification Field: Unknown\n    Key Protectors:' + (bl.protectors.length ? bl.protectors.map(p => '\n        ' + (p.type === 'Tpm' ? 'TPM' : 'Numerical Password')).join('') : ' None Found') + '\n';
  }
  if (a[0] === '-protectors') {
    const op = a[1]; const vol = argv[2] || '';
    if (!/^c:$/i.test(vol)) return head + `\nERROR: An attempt to access a required resource was denied.\nCheck that you have administrative rights on the computer.\n`;
    if (op === '-get') {
      if (!bl.protectors.length) return head + '\nVolume C: [Windows]\nAll Key Protectors\n\nERROR: No key protectors found.\n';
      return head + '\nVolume C: [Windows]\nAll Key Protectors\n' + bl.protectors.map(p => p.type === 'Tpm' ? `\n    TPM:\n      ID: ${p.id}\n      PCR Validation Profile:\n        7, 11\n        (Uses Secure Boot for integrity validation)\n` : `\n    Numerical Password:\n      ID: ${p.id}\n      Password:\n        ${p.pw}\n`).join('');
    }
    if (op === '-aadbackup' || op === '-adbackup') {
      const i = a.indexOf('-id'); const id = i >= 0 ? argv[i + 1] : null;
      if (!id) return head + '\nERROR: The "-id" parameter is required with this operation.\n';
      if (op === '-adbackup') return head + '\nERROR: An error occurred (code 0x8007054b):\nThe specified domain either does not exist or could not be contacted.\n';
      try { escrow(S, 'manage-bde', id); } catch (e) { return head + '\nERROR: ' + e.message + '\n'; }
      return head + `\nRecovery information was successfully backed up to Microsoft Entra ID.\n`;
    }
    return head + `\nERROR: The protector operation "${argv[1] || ''}" is not valid.\n`;
  }
  return head + `\nERROR: The parameter "${argv[0]}" is not valid in this simulator (use -status or -protectors).\n`;
}
function mdmdiag(S, argv) {
  const a = argv.map(lc); const i = a.indexOf('-cab'); const o = a.indexOf('-out'); const z = a.indexOf('-zip');
  if (!a.length || a.includes('/?') || a.includes('-?')) return 'MdmDiagnosticsTool.exe -out <output folder path>\nMdmDiagnosticsTool.exe -area <area name(s)> -cab <output cab file path>\nMdmDiagnosticsTool.exe -area <area name(s)> -zip <output zip file path>\n   Areas: Autopilot;DeviceEnrollment;DeviceProvisioning;TPM;Tpm\n';
  const target = i >= 0 ? argv[i + 1] : z >= 0 ? argv[z + 1] : o >= 0 ? argv[o + 1] : null;
  if (!target) return 'Invalid arguments.';
  const ai = a.indexOf('-area'); const areas = ai >= 0 ? (argv[ai + 1] || '') : 'DeviceEnrollment';
  if (o >= 0) { writeFile(S, target.replace(/\\$/, '') + '\\MDMDiagReport.html', '<html><!-- Rapport MDM simulé --></html>', false, 'MdmDiagnosticsTool'); writeFile(S, target.replace(/\\$/, '') + '\\MDMDiagReport.xml', '<MDMEnterpriseDiagnosticsReport/>', false, 'MdmDiagnosticsTool'); }
  else writeFile(S, target, '\u0000MSCF (archive de diagnostic : ' + areas + ')', false, 'MdmDiagnosticsTool');
  INT.ev(S.L, 'mdmdiag', { host: S.host.name, areas, target });
  return '';
}
function intuneWin(S, argv) {
  const a = argv.map(lc); const get = f => { const i = a.indexOf(f); return i >= 0 ? argv[i + 1] : null; };
  if (a.includes('-h') || a.includes('-?')) return 'Sample commands to use the Microsoft Intune Win32 App Packaging Tool:\nIntuneWinAppUtil -h\nIntuneWinAppUtil -c <setup_folder> -s <source_setup_file> -o <output_folder> <-a> <catalog_folder> <-q>\n';
  const go = (src, setup, outd) => {
    const L = S.L; const absSrc = resolvePath(S, src); const absOut = resolvePath(S, outd);
    const log = ['INFO   Validating parameters'];
    if (!isDir(S, absSrc)) return log.concat([`ERROR  Source folder '${absSrc}' does not exist`]).join('\n');
    const setupAbs = absSrc + '\\' + setup.replace(/^.*\\/, '');
    if (!fileKey(S, setupAbs)) return log.concat([`ERROR  Setup file '${setupAbs}' does not exist`]).join('\n');
    if (!isDir(S, absOut)) FS(S)[absOut + '\\'] = DIRMARK;
    const name = setup.replace(/^.*\\/, '').replace(/\.[^.]+$/, '') + '.intunewin';
    const tmp = `${S.host.home}\\AppData\\Local\\Temp\\${gid('iw' + L.seq++)}`;
    FS(S)[absOut + '\\' + name] = '\u0000intunewin:' + JSON.stringify({ setup: setup.replace(/^.*\\/, ''), source: absSrc, at: L.now, size: 50544128 });
    INT.ev(L, 'intunewin', { file: absOut + '\\' + name, setup });
    return log.concat(['INFO   Validated parameters within 9 milliseconds', `INFO   Compressing the source folder '${absSrc}' to '${tmp}\\IntuneWinPackage\\Contents\\IntunePackage.intunewin'`, `INFO   Calculated size for folder '${absSrc}' is 50532864 within 1 milliseconds`, `INFO   Compressed folder '${absSrc}' successfully within 1204 milliseconds`, 'INFO   Checking file type', 'INFO   Checked file type within 3 milliseconds', 'INFO   Encrypting file \'IntunePackage.intunewin\'', 'INFO   \'IntunePackage.intunewin\' has been encrypted within 241 milliseconds', `INFO   Computing SHA256 hash for ${tmp}\\IntuneWinPackage\\Contents\\IntunePackage.intunewin`, 'INFO   Computed SHA256 hash within 118 milliseconds', `INFO   Generating detection XML file '${tmp}\\IntuneWinPackage\\Metadata\\Detection.xml'`, 'INFO   Generated detection XML file within 21 milliseconds', `INFO   Compressing folder '${tmp}\\IntuneWinPackage' to '${absOut}\\${name}'`, 'INFO   Calculated size for folder is 50544128 within 0 milliseconds', 'INFO   Compressed folder successfully within 402 milliseconds', 'INFO   Removing temporary files', 'INFO   Removed temporary files within 6 milliseconds', `INFO   File '${absOut}\\${name}' has been generated successfully`, '', '[=================================================]   100%', 'INFO   Done!!!']).join('\n');
  };
  const c = get('-c'), s = get('-s'), o = get('-o');
  if (c && s && o) return go(c, s, o);
  const st = {};
  S.pending = { ask: 'Please specify the source folder: ', fn: v1 => { st.c = v1; S.pending = { ask: 'Please specify the setup file: ', fn: v2 => { st.s = v2; S.pending = { ask: 'Please specify the output folder: ', fn: v3 => { st.o = v3; S.pending = { ask: 'Do you want to specify catalog folder (Y/N)? ', fn: () => go(st.c, st.s, st.o) }; return ''; } }; return ''; } }; return ''; } };
  return '';
}
const NATIVE = {
  dsregcmd, 'manage-bde': manageBde, mdmdiagnosticstool: mdmdiag, intunewinapputil: intuneWin,
  hostname: S => S.host.name,
  whoami: S => S.host.whoami || (S.host.kind === 'paw' ? 'azuread\\' + S.host.user : S.host.name.toLowerCase() + '\\administrator'),
  ipconfig: S => `\nWindows IP Configuration\n\n\nWireless LAN adapter Wi-Fi:\n\n   Connection-specific DNS Suffix  . : aurora.local\n   IPv4 Address. . . . . . . . . . . : 10.20.${S.host.kind === 'paw' ? '10.42' : S.host.kind === 'oobe' ? '30.211' : '40.' + (10 + (U.hash(S.host.name) % 80))}\n   Subnet Mask . . . . . . . . . . . : 255.255.255.0\n   Default Gateway . . . . . . . . . : 10.20.${S.host.kind === 'paw' ? '10' : S.host.kind === 'oobe' ? '30' : '40'}.1\n`,
};
const NATIVE_HOSTS = { intunewinapputil: h => h.kind === 'paw', 'manage-bde': h => h.kind !== 'paw' || true, mdmdiagnosticstool: () => true, dsregcmd: () => true };
function runNative(S, raw, b) {
  const base = lc(raw.replace(/^.*[\\/]/, '').replace(/\.exe$/i, ''));
  const f = NATIVE[base]; if (!f) return null;
  if (base === 'intunewinapputil') { if (S.host.kind !== 'paw' || !/\\/.test(raw) || !fileKey(S, resolvePath(S, raw))) return null; }
  const out = f(S, b.raw);
  S.lastExit = /^ERROR|\nERROR/.test(out || '') ? 1 : 0;
  return out ? [fmtObj(out.replace(/\n+$/, ''))] : [];
}

// ===================================================================== utilitaires PowerShell
const keysOf = o => isObj(o) ? Object.keys(o) : [];
const wild = (pat, s) => compare('like', s, pat);
def('Select-Object', UTIL, { syn: 'Select-Object [[-Property] <Object[]>] [-ExpandProperty <String>] [-First <Int32>] [-Last <Int32>] [-Skip <Int32>] [-Unique]', d: 'Choisit des propriétés (ou des propriétés calculées @{ Name = …; Expression = { … } }) et/ou les premiers éléments.' }, (S, b, input, sc) => {
  let items = (input || []).slice();
  const sk = pget(b, 'Skip'); if (sk !== undefined) items = items.slice(Number(sk));
  const fi = pget(b, 'First'); if (fi !== undefined) items = items.slice(0, Number(fi));
  const la = pget(b, 'Last'); if (la !== undefined) items = items.slice(-Number(la));
  let props = pget(b, 'Property'); if (props === undefined && b.pos.length) props = b.pos.length === 1 ? b.pos[0] : b.pos;
  const exp = pget(b, 'ExpandProperty');
  if (props !== undefined) {
    const list = arr(props);
    items = items.map(o => {
      const r = T('PSCustomObject', {});
      for (const p of list) {
        if (isObj(p) && p.__t === 'Hashtable') { const n = toStr(hget(p, 'Name', 'N', 'Label', 'L')); const e = hget(p, 'Expression', 'E'); r[n] = e && e.__sb ? runSB(sc, e, o) : getProp(o, toStr(e)); continue; }
        const ps = toStr(p);
        if (/[*?]/.test(ps)) { for (const k of keysOf(o)) if (wild(ps, k)) r[k] = o[k]; continue; }
        const k = keysOf(o).find(x => lc(x) === lc(ps)) || ps; r[k] = getProp(o, ps);
      }
      return r;
    });
  }
  if (exp !== undefined) {
    items = items.flatMap(o => { const k = keysOf(o).find(x => lc(x) === lc(toStr(exp))); if (k === undefined && !(isObj(o) && o.__t === 'Hashtable')) throw new PSError(`Property "${toStr(exp)}" cannot be found.`, { cmd: 'Select-Object' }); const v = k === undefined ? null : o[k]; return Array.isArray(v) ? v : v == null ? [] : [v]; });
  }
  if (pget(b, 'Unique')) { const seen = new Set(); items = items.filter(o => { const k = JSON.stringify(isObj(o) ? toJson(o) : o); if (seen.has(k)) return false; seen.add(k); return true; }); }
  return items;
});
const OPS = ['eq', 'ne', 'like', 'notlike', 'match', 'notmatch', 'gt', 'ge', 'lt', 'le', 'contains', 'notcontains', 'in', 'notin'];
def('Where-Object', CORE, { syn: 'Where-Object { <condition sur $_> } | Where-Object <Propriété> -eq <Valeur>', d: 'Filtre les objets du pipeline (alias : where, ?).' }, (S, b, input, sc) => {
  const items = input || [];
  const sb = b.pos.find(x => x && x.__sb) || pget(b, 'FilterScript');
  if (sb && sb.__sb) return items.filter(x => truthy(runSB(sc, sb, x)));
  const prop = toStr(pget(b, 'Property') ?? b.pos[0] ?? '');
  const op = OPS.find(o => b.named[o] !== undefined);
  if (!prop) throw new PSError('Cannot bind argument to parameter \'FilterScript\' because it is null.', { cmd: 'Where-Object' });
  if (!op) return items.filter(x => truthy(getProp(x, prop)));
  const val = b.named[op] === true ? b.pos[1] : b.named[op];
  return items.filter(x => truthy(compare(op, getProp(x, prop), val, false)));
});
def('ForEach-Object', CORE, { syn: 'ForEach-Object { <instructions sur $_> } | ForEach-Object <NomDePropriété>', d: 'Exécute un bloc pour chaque objet (alias : foreach, %).' }, (S, b, input, sc) => {
  const sb = b.pos.find(x => x && x.__sb) || pget(b, 'Process');
  if (sb && sb.__sb) { const out = []; for (const x of input || []) { const r = runSB(sc, sb, x); if (r !== null && r !== undefined) { if (Array.isArray(r)) out.push(...r); else out.push(r); } } return out; }
  const m = toStr(pget(b, 'MemberName') ?? b.pos[0] ?? ''); if (!m) return input || [];
  return (input || []).map(x => getProp(x, m));
});
def('Sort-Object', UTIL, { syn: 'Sort-Object [[-Property] <Object[]>] [-Descending] [-Unique]', d: 'Trie les objets (alias : sort).' }, (S, b, input, sc) => {
  const props = arr(pget(b, 'Property') ?? (b.pos.length ? b.pos : undefined)).flat();
  const key = o => props.length ? props.map(p => isObj(p) && p.__t === 'Hashtable' ? (() => { const e = hget(p, 'Expression', 'E'); return e && e.__sb ? runSB(sc, e, o) : getProp(o, toStr(e)); })() : p && p.__sb ? runSB(sc, p, o) : getProp(o, toStr(p))) : [o];
  const cmp = (x, y) => { if (x instanceof Date) x = x.getTime(); if (y instanceof Date) y = y.getTime(); if (typeof x === 'number' && typeof y === 'number') return x - y; return toStr(x).localeCompare(toStr(y), 'fr', { sensitivity: 'base' }); };
  let out = (input || []).slice().sort((a, c) => { const ka = key(a), kc = key(c); for (let i = 0; i < ka.length; i++) { const r = cmp(ka[i], kc[i]); if (r) return r; } return 0; });
  if (pget(b, 'Descending')) out.reverse();
  if (pget(b, 'Unique')) { const s = new Set(); out = out.filter(o => { const k = JSON.stringify(key(o).map(toStr)); if (s.has(k)) return false; s.add(k); return true; }); }
  return out;
});
def('Measure-Object', UTIL, { syn: 'Measure-Object [[-Property] <String>] [-Sum] [-Average] [-Maximum] [-Minimum]', d: 'Compte les objets (Count) ou calcule somme, moyenne, minimum et maximum d\'une propriété.' }, (S, b, input) => {
  const items = (input || []).filter(x => x !== null); const p = pget(b, 'Property') ?? b.pos[0];
  const nums = p !== undefined ? items.map(x => Number(getProp(x, toStr(p)))).filter(n => !isNaN(n)) : items.map(Number).filter(n => !isNaN(n));
  const r = T('MeasureInfo', { Count: items.length, Average: null, Sum: null, Maximum: null, Minimum: null, Property: p !== undefined ? toStr(p) : null });
  if (pget(b, 'Sum')) r.Sum = nums.reduce((a, x) => a + x, 0); if (pget(b, 'Average')) r.Average = nums.length ? nums.reduce((a, x) => a + x, 0) / nums.length : null; if (pget(b, 'Maximum')) r.Maximum = nums.length ? Math.max(...nums) : null; if (pget(b, 'Minimum')) r.Minimum = nums.length ? Math.min(...nums) : null;
  return [r];
});
def('Group-Object', UTIL, { syn: 'Group-Object [-Property] <String> [-NoElement]', d: 'Regroupe les objets selon une propriété (Count, Name, Group).' }, (S, b, input) => {
  const p = toStr(pget(b, 'Property') ?? b.pos[0] ?? ''); const m = new Map();
  for (const o of input || []) { const k = toStr(getProp(o, p)); if (!m.has(k)) m.set(k, []); m.get(k).push(o); }
  return Array.from(m.entries()).map(([k, g]) => T('GroupInfo', pget(b, 'NoElement') ? { Count: g.length, Name: k } : { Count: g.length, Name: k, Group: g }));
});
def('Format-Table', UTIL, { syn: 'Format-Table [[-Property] <Object[]>] [-AutoSize] [-Wrap]', d: 'Affiche en tableau (alias : ft). À placer en dernier dans le pipeline.' }, (S, b, input, sc) => {
  const items = input || []; if (!items.length) return [];
  let props = arr(pget(b, 'Property') ?? (b.pos.length ? b.pos : undefined)).flat();
  const objs = items.map(o => isObj(o) ? o : T('PSCustomObject', { Value: o }));
  if (props.some(p => isObj(p) && p.__t === 'Hashtable')) { const rows = objs.map(o => { const r = T('PSCustomObject', {}); for (const p of props) { if (isObj(p) && p.__t === 'Hashtable') { const e = hget(p, 'Expression', 'E'); r[toStr(hget(p, 'Name', 'N', 'Label', 'L'))] = e && e.__sb ? runSB(sc, e, o) : getProp(o, toStr(e)); } else r[toStr(p)] = getProp(o, toStr(p)); } return r; }); return [fmtObj(fmtTable(rows, keysOf(rows[0])))]; }
  if (!props.length) props = VIEWS[objs[0].__t] || keysOf(objs[0]).slice(0, 8);
  props = props.flatMap(p => /[*?]/.test(toStr(p)) ? keysOf(objs[0]).filter(k => wild(toStr(p), k)) : [toStr(p)]);
  return [fmtObj(fmtTable(objs, props))];
});
def('Format-List', UTIL, { syn: 'Format-List [[-Property] <Object[]>]', d: 'Affiche chaque objet sous forme de liste propriété : valeur (alias : fl). Format-List * montre tout.' }, (S, b, input) => {
  const items = (input || []).filter(isObj); if (!items.length) return (input || []).slice();
  let props = arr(pget(b, 'Property') ?? (b.pos.length ? b.pos : undefined)).flat().map(toStr);
  return [fmtObj(fmtList(items, props.length ? (props.length === 1 && props[0] === '*' ? null : props.flatMap(p => /[*?]/.test(p) ? keysOf(items[0]).filter(k => wild(p, k)) : [p])) : (/^MicrosoftGraph/.test(items[0].__t || '') ? null : VIEWS[items[0].__t] || null)))];
});
def('Write-Output', UTIL, { syn: 'Write-Output <Object>', d: 'Envoie des objets dans le pipeline (alias : echo, write).' }, (S, b, input) => b.pos.length ? b.pos.flatMap(arr) : (input || []));
def('Write-Host', UTIL, { syn: 'Write-Host <Object> [-ForegroundColor <Color>] [-NoNewline]', d: 'Écrit à l\'écran (pas dans le pipeline).' }, (S, b) => [fmtObj(b.pos.map(x => Array.isArray(x) ? x.map(toStr).join(' ') : toStr(x)).join(' '))]);
def('Write-Warning', UTIL, { syn: 'Write-Warning <String>', d: 'Écrit un avertissement.' }, (S, b) => [fmtObj('WARNING: ' + b.pos.map(toStr).join(' '))]);
def('Write-Error', UTIL, { syn: 'Write-Error <String>', d: 'Écrit une erreur non bloquante.' }, (S, b) => { throw new PSError(b.pos.map(toStr).join(' ') || toStr(pget(b, 'Message')), { cmd: 'Write-Error' }); });
def('Get-Date', UTIL, { syn: 'Get-Date [-Format <String>]', d: 'Date et heure actuelles (fuseau de Paris).' }, (S, b) => { const d = new Date(S.L.now); const f = pget(b, 'Format'); if (f !== undefined) { const x = loc(d); return [toStr(f).replace(/yyyy/g, x.getUTCFullYear()).replace(/MM/g, pad(x.getUTCMonth() + 1)).replace(/dd/g, pad(x.getUTCDate())).replace(/HH/g, pad(x.getUTCHours())).replace(/mm/g, pad(x.getUTCMinutes())).replace(/ss/g, pad(x.getUTCSeconds()))]; } return [d]; });
def('Start-Sleep', UTIL, { syn: 'Start-Sleep [-Seconds] <Int32>', d: 'Attend (le temps du labo avance d\'autant).' }, (S, b) => { const s = Number(pget(b, 'Seconds') ?? b.pos[0] ?? 1); S.L.now += Math.min(600, Math.max(0, s)) * 1000; return []; });
def('Clear-Host', CORE, { syn: 'Clear-Host', d: 'Efface l\'écran (alias : cls, clear).' }, (S) => { S.clear = true; return []; });
def('Get-History', CORE, { syn: 'Get-History', d: 'Historique des commandes (alias : h, history).' }, (S) => S.hist.map((c, i) => T('HistoryInfo', { Id: i + 1, Duration: '00:00:00.' + String(120 + (i * 37) % 800).padStart(3, '0'), CommandLine: c })));
def('Get-Member', UTIL, { syn: 'Get-Member', d: 'Type et propriétés des objets reçus (alias : gm).' }, (S, b, input) => {
  const o = (input || [])[0]; if (o === undefined || o === null) throw new PSError('You must specify an object for the Get-Member cmdlet.', { cmd: 'Get-Member' });
  const tn = typeName(o); const rows = isObj(o) ? Object.keys(o).sort().map(k => T('PSCustomObject', { Name: k, MemberType: o.__t === 'Hashtable' ? 'NoteProperty' : 'Property', Definition: (o[k] instanceof Date ? 'System.Nullable[datetime]' : typeof o[k] === 'boolean' ? 'System.Nullable[bool]' : typeof o[k] === 'number' ? 'System.Nullable[int]' : Array.isArray(o[k]) ? 'System.Collections.Generic.List[' + (o[k].length && isObj(o[k][0]) ? TYPE_FULL(o[k][0].__t) : 'string') + ']' : isObj(o[k]) ? TYPE_FULL(o[k].__t) : 'string') + ' ' + k + ' {get;set;}' })) : [T('PSCustomObject', { Name: 'Length', MemberType: 'Property', Definition: 'int Length {get;}' })];
  return [fmtObj('\n   TypeName: ' + tn + '\n' + fmtTable(rows, ['Name', 'MemberType', 'Definition']))];
});

// --------------------------------------------------------------- fichiers
def('Get-Content', MGMT, { syn: 'Get-Content [-Path] <String> [-Raw] [-TotalCount <Int32>] [-Tail <Int32>]', d: 'Lit un fichier : un tableau de lignes, ou une seule chaîne avec -Raw (alias : cat, gc, type).' }, (S, b) => {
  const p = pget(b, 'Path', 'LiteralPath') ?? b.pos[0]; if (p === undefined) throw new PSError('Cannot process command because of one or more missing mandatory parameters: Path.', { cmd: 'Get-Content' });
  const txt = readFile(S, toStr(p), 'Get-Content');
  if (/^\u0000/.test(txt)) return [fmtObj(txt.replace(/^\u0000/, '').replace(/^intunewin:.*/, 'PK\u0003\u0004 (contenu chiffré .intunewin)'))];
  if (pget(b, 'Raw')) return [txt];
  let lines = txt.replace(/\r\n/g, '\n').split('\n'); if (lines.length && lines[lines.length - 1] === '') lines.pop();
  const tc = pget(b, 'TotalCount', 'Head', 'First'); if (tc !== undefined) lines = lines.slice(0, Number(tc));
  const tl = pget(b, 'Tail', 'Last'); if (tl !== undefined) lines = lines.slice(-Number(tl));
  return lines;
});
const joinLines = (vals, nonl) => vals.map(v => Array.isArray(v) ? v.map(toStr).join('\r\n') : toStr(v)).join('\r\n') + (nonl ? '' : '\r\n');
for (const [name, app, desc] of [['Set-Content', false, 'Écrit (remplace) le contenu d\'un fichier.'], ['Add-Content', true, 'Ajoute à la fin d\'un fichier.']]) def(name, MGMT, { syn: `${name} [-Path] <String> [-Value] <Object> [-NoNewline] [-Encoding <String>]`, d: desc }, (S, b, input) => {
  const p = pget(b, 'Path', 'LiteralPath') ?? b.pos[0]; if (p === undefined) throw new PSError('Cannot process command because of one or more missing mandatory parameters: Path.', { cmd: name });
  let v = pget(b, 'Value'); if (v === undefined) v = b.pos.length > 1 ? b.pos[1] : undefined;
  const vals = v !== undefined ? [v] : (input || []);
  writeFile(S, toStr(p), joinLines(vals, !!pget(b, 'NoNewline')), app, name); return [];
});
def('Out-File', UTIL, { syn: 'Out-File [-FilePath] <String> [-Append] [-Encoding <String>]', d: 'Écrit dans un fichier ce qui s\'afficherait à l\'écran.' }, (S, b, input) => { const p = pget(b, 'FilePath', 'Path') ?? b.pos[0]; if (p === undefined) throw new PSError('Cannot process command because of one or more missing mandatory parameters: FilePath.', { cmd: 'Out-File' }); writeFile(S, toStr(p), render(input || []).replace(/^\n/, '').replace(/\n/g, '\r\n') + '\r\n', !!pget(b, 'Append'), 'Out-File'); return []; });
const csvCell = v => { const s = v == null ? '' : v instanceof Date ? fmtDate(v) : typeof v === 'boolean' ? (v ? 'True' : 'False') : Array.isArray(v) ? 'System.Object[]' : isObj(v) ? (v.__t === 'Hashtable' ? (v === null ? '' : 'System.Collections.Generic.Dictionary`2[System.String,System.Object]') : TYPE_FULL(v.__t)) : String(v); return '"' + s.replace(/"/g, '""') + '"'; };
def('Export-Csv', UTIL, { syn: 'Export-Csv [-Path] <String> [-NoTypeInformation] [-Delimiter <Char>] [-Encoding <String>] [-Append]', d: 'Écrit les objets du pipeline dans un fichier CSV (une colonne par propriété du premier objet). Sélectionne d\'abord les colonnes avec Select-Object.', ex: ['Get-MgDeviceManagementManagedDevice -All | Select-Object DeviceName, ComplianceState | Export-Csv C:\\Rapports\\parc.csv -Delimiter \';\' -Encoding utf8'] }, (S, b, input) => {
  const p = pget(b, 'Path', 'LiteralPath') ?? b.pos[0]; if (p === undefined) throw new PSError('Cannot process command because of one or more missing mandatory parameters: Path.', { cmd: 'Export-Csv' });
  const items = (input || []).filter(x => x != null); const del = toStr(pget(b, 'Delimiter') ?? ',') || ',';
  if (!items.length) { writeFile(S, toStr(p), '', !!pget(b, 'Append'), 'Export-Csv'); return []; }
  const cols = isObj(items[0]) ? keysOf(items[0]) : ['Length'];
  const lines = []; if (!pget(b, 'Append')) lines.push(cols.map(c => '"' + c + '"').join(del));
  for (const o of items) lines.push(cols.map(c => csvCell(isObj(o) ? getProp(o, c) : (c === 'Length' ? toStr(o).length : null))).join(del));
  const k = writeFile(S, toStr(p), lines.join('\r\n') + '\r\n', !!pget(b, 'Append'), 'Export-Csv');
  INT.ev(S.L, 'csv', { host: S.host.name, path: k, cols, n: items.length });
  return [];
});
function parseCsv(txt, del) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < txt.length; i++) { const c = txt[i]; if (q) { if (c === '"' && txt[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; continue; } if (c === '"') q = true; else if (c === del) { row.push(cur); cur = ''; } else if (c === '\n') { row.push(cur.replace(/\r$/, '')); rows.push(row); row = []; cur = ''; } else cur += c; }
  if (cur || row.length) { row.push(cur.replace(/\r$/, '')); rows.push(row); }
  return rows.filter(r => r.length > 1 || r[0] !== '');
}
def('Import-Csv', UTIL, { syn: 'Import-Csv [-Path] <String> [-Delimiter <Char>]', d: 'Lit un CSV en objets (une propriété par colonne).' }, (S, b) => { const p = pget(b, 'Path', 'LiteralPath') ?? b.pos[0]; const rows = parseCsv(readFile(S, toStr(p), 'Import-Csv'), toStr(pget(b, 'Delimiter') ?? ',')); if (!rows.length) return []; const h = rows[0]; return rows.slice(1).map(r => { const o = T('PSCustomObject', {}); h.forEach((k, i) => { o[k] = r[i] ?? null; }); return o; }); });
def('ConvertTo-Json', UTIL, { syn: 'ConvertTo-Json [-Depth <Int32>] [-Compress]', d: 'Convertit en JSON (profondeur 2 par défaut : pense à -Depth 10 pour les corps Graph imbriqués).' }, (S, b, input) => {
  const depth = Number(pget(b, 'Depth') ?? 2); const items = (input || []).concat(b.pos.length ? b.pos : []);
  const conv = (v, d) => { if (v instanceof Date) return isoDate(v); if (Array.isArray(v)) return d > depth ? v.map(toStr).join(' ') : v.map(x => conv(x, d + 1)); if (isBytes(v)) return INT.utf8Bytes(v.text); if (isObj(v)) { if (d > depth) return v.__t === 'Hashtable' ? 'System.Collections.Hashtable' : TYPE_FULL(v.__t); const o = {}; for (const k of Object.keys(v)) o[k] = conv(v[k], d + 1); return o; } return v; };
  const arr2 = items.map(x => conv(x, 0));
  return [JSON.stringify(arr2.length === 1 ? arr2[0] : arr2, null, pget(b, 'Compress') ? 0 : 2)];
});
def('ConvertFrom-Json', UTIL, { syn: 'ConvertFrom-Json [-InputObject] <String> [-AsHashtable] [-Depth <Int32>]', d: 'Convertit une chaîne JSON en objets.' }, (S, b, input) => {
  const src = b.pos.length ? toStr(b.pos[0]) : (input || []).map(toStr).join('\n');
  let j; try { j = JSON.parse(src); } catch (e) { throw new PSError('Conversion from JSON failed with error: Unexpected character encountered while parsing value: ' + (src.trim()[0] || '?') + '. Path \'\', line 1, position 1.', { cmd: 'ConvertFrom-Json' }); }
  const ht = !!pget(b, 'AsHashtable');
  const conv = v => Array.isArray(v) ? v.map(conv) : v && typeof v === 'object' ? (() => { const o = T(ht ? 'Hashtable' : 'PSCustomObject', {}); for (const k of Object.keys(v)) o[k] = conv(v[k]); return o; })() : v;
  const r = conv(j); return Array.isArray(r) ? [r] : [r];
});
def('Select-String', UTIL, { syn: 'Select-String [-Pattern] <String> [-Path <String>] [-SimpleMatch]', d: 'Cherche un motif (expression régulière) dans des fichiers ou des chaînes.' }, (S, b, input) => {
  const pat = toStr(pget(b, 'Pattern') ?? b.pos[0] ?? ''); const re = pget(b, 'SimpleMatch') ? new RegExp(pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') : new RegExp(pat, 'i');
  const p = pget(b, 'Path') ?? (b.pos.length > 1 ? b.pos[1] : undefined);
  if (p !== undefined) { const abs = resolvePath(S, toStr(p)); const txt = readFile(S, toStr(p), 'Select-String'); return txt.replace(/\r\n/g, '\n').split('\n').map((l, i) => [l, i + 1]).filter(([l]) => re.test(l)).map(([l, n]) => `${abs.split('\\').pop()}:${n}:${l}`); }
  return (input || []).map(toStr).filter(l => re.test(l));
});
def('Get-ChildItem', MGMT, { syn: 'Get-ChildItem [[-Path] <String>] [-Filter <String>] [-Recurse]', d: 'Liste un dossier (alias : ls, dir, gci).' }, (S, b) => {
  const p = pget(b, 'Path', 'LiteralPath') ?? b.pos[0]; let abs = resolvePath(S, p === undefined ? '.' : toStr(p)); let filt = pget(b, 'Filter');
  if (/[*?]/.test(abs.split('\\').pop())) { filt = abs.split('\\').pop(); abs = abs.replace(/\\[^\\]+$/, ''); }
  if (fileKey(S, abs)) return [fileObj(S, fileKey(S, abs), false)];
  if (!isDir(S, abs)) throw new PSError(`Cannot find path '${abs}' because it does not exist.`, { cmd: 'Get-ChildItem', cat: `ObjectNotFound: (${abs}:String) [Get-ChildItem], ItemNotFoundException`, fq: 'PathNotFound,Microsoft.PowerShell.Commands.GetChildItemCommand' });
  const walk = (dir) => listDir(S, dir).flatMap(e => { const o = fileObj(S, e.k, e.d); const self = !filt || wild(toStr(filt), o.Name) ? [o] : []; return pget(b, 'Recurse') && e.d ? self.concat(walk(e.k.replace(/\\$/, ''))) : self; });
  return walk(abs);
});
def('Test-Path', MGMT, { syn: 'Test-Path [-Path] <String>', d: 'Indique si un fichier ou un dossier existe.' }, (S, b) => { const abs = resolvePath(S, toStr(pget(b, 'Path', 'LiteralPath') ?? b.pos[0] ?? '')); return [!!fileKey(S, abs) || isDir(S, abs)]; });
def('New-Item', MGMT, { syn: 'New-Item [-Path] <String> -ItemType <Directory|File> [-Value <String>] [-Force]', d: 'Crée un dossier ou un fichier.' }, (S, b) => {
  const abs = resolvePath(S, toStr(pget(b, 'Path') ?? b.pos[0] ?? '') + (pget(b, 'Name') ? '\\' + toStr(pget(b, 'Name')) : '')); const t = lc(pget(b, 'ItemType') ?? 'file');
  if (t === 'directory') { if (isDir(S, abs) && !pget(b, 'Force')) throw new PSError(`An item with the specified name ${abs} already exists.`, { cmd: 'New-Item' }); FS(S)[abs + '\\'] = DIRMARK; return [fileObj(S, abs + '\\', true)]; }
  if (fileKey(S, abs) && !pget(b, 'Force')) throw new PSError(`The file '${abs}' already exists.`, { cmd: 'New-Item' });
  const k = writeFile(S, abs, toStr(pget(b, 'Value') ?? ''), false, 'New-Item'); return [fileObj(S, k, false)];
});
def('Remove-Item', MGMT, { syn: 'Remove-Item [-Path] <String> [-Recurse] [-Force]', d: 'Supprime un fichier ou un dossier (alias : rm, del).' }, (S, b) => { const abs = resolvePath(S, toStr(pget(b, 'Path') ?? b.pos[0] ?? '')); const k = fileKey(S, abs); if (k) { delete FS(S)[k]; return []; } const pre = lc(abs) + '\\'; const ks = Object.keys(FS(S)).filter(x => lc(x).startsWith(pre)); if (!ks.length) throw new PSError(`Cannot find path '${abs}' because it does not exist.`, { cmd: 'Remove-Item' }); for (const x of ks) delete FS(S)[x]; return []; });
def('Set-Location', MGMT, { syn: 'Set-Location [-Path] <String>', d: 'Change de dossier courant (alias : cd, sl).' }, (S, b) => { const abs = resolvePath(S, toStr(pget(b, 'Path') ?? b.pos[0] ?? S.host.home)); if (!isDir(S, abs)) throw new PSError(`Cannot find path '${abs}' because it does not exist.`, { cmd: 'Set-Location', cat: `ObjectNotFound: (${abs}:String) [Set-Location], ItemNotFoundException`, fq: 'PathNotFound,Microsoft.PowerShell.Commands.SetLocationCommand' }); S.cwd = abs.replace(/\\$/, '') || abs; if (/^[A-Z]:$/.test(S.cwd)) S.cwd += '\\'; return []; });
def('Get-Location', MGMT, { syn: 'Get-Location', d: 'Dossier courant (alias : pwd, gl).' }, (S) => [T('PathInfo', { Path: S.cwd })]);
VIEWS.PathInfo = ['Path'];

// --------------------------------------------------------------- aide, commandes, modules
const MODVER = m => /^Microsoft\.Graph/.test(m) ? SDKV : m === 'LAPS' || m === 'BitLocker' || m === 'Defender' || m === 'NetSecurity' || m === 'ScheduledTasks' ? '1.0.0.0' : m === 'PowerShellGet' ? '1.0.0.1' : m === 'Script' ? '3.9' : S7(m);
function S7(m) { return /^Microsoft\.PowerShell/.test(m) ? '7.0.0.0' : '1.0'; }
const hostMods = S => { const base = [CORE, UTIL, MGMT, SEC]; const h = S.host; if (h.kind === 'paw') return base.concat(h.modules || []).concat(['BitLocker', 'Defender', 'NetSecurity', 'ScheduledTasks']); if (h.kind === 'oobe') return base.concat(['PowerShellGet', 'BitLocker', 'Defender', 'NetSecurity', 'ScheduledTasks', 'Script']); return base.concat(['BitLocker', 'Defender', 'NetSecurity', 'ScheduledTasks', 'LAPS']); };
const available = (S, c) => { if (c.module === 'Script') return S.host.kind === 'oobe' && !!S.host.scriptInstalled; return hostMods(S).includes(c.module); };
def('Get-Command', CORE, { syn: 'Get-Command [[-Name] <String>] [-Module <String>] [-Verb <String>] [-Noun <String>]', d: 'Liste les commandes disponibles. Ex. : Get-Command -Module Microsoft.Graph.DeviceManagement ; Get-Command *Autopilot*.' }, (S, b) => {
  const mod = pget(b, 'Module'), name = pget(b, 'Name') ?? b.pos[0], verb = pget(b, 'Verb'), noun = pget(b, 'Noun');
  let list = Object.values(C).filter(c => available(S, c));
  if (mod) list = list.filter(c => wild(toStr(mod), c.module));
  if (name) { list = list.filter(c => wild(toStr(name), c.name)); if (!list.length && !/[*?]/.test(toStr(name))) throw new PSError(`The term '${name}' is not recognized as a name of a cmdlet, function, script file, or executable program.`, { cmd: 'Get-Command' }); }
  if (verb) list = list.filter(c => lc(c.name).startsWith(lc(verb) + '-'));
  if (noun) list = list.filter(c => wild(toStr(noun), c.name.split('-').slice(1).join('-')));
  return list.sort((x, y) => x.name.localeCompare(y.name)).map(c => T('CommandInfo', { CommandType: /^Microsoft\.Graph/.test(c.module) ? 'Function' : c.module === 'Script' ? 'ExternalScript' : 'Cmdlet', Name: c.name, Version: MODVER(c.module), Source: c.module }));
});
def('Get-Module', CORE, { syn: 'Get-Module [-ListAvailable] [[-Name] <String>]', d: 'Modules chargés ou installés.' }, (S, b) => { const n = pget(b, 'Name') ?? b.pos[0]; let mods = hostMods(S).filter(m => m !== 'Script'); if (n !== undefined) mods = mods.filter(m => wild(toStr(n), m)); return mods.map(m => T('ModuleInfo', { ModuleType: /^Microsoft\.Graph/.test(m) ? 'Script' : 'Manifest', Version: MODVER(m), PreRelease: '', Name: m, ExportedCommands: (MOD[m] || []).slice(0, 6) })); });
def('Import-Module', CORE, { syn: 'Import-Module [-Name] <String>', d: 'Charge un module (les modules installés se chargent aussi automatiquement).' }, (S, b) => { const n = toStr(pget(b, 'Name') ?? b.pos[0] ?? ''); if (hostMods(S).some(m => lc(m) === lc(n)) || (S.host.kind === 'paw' && /^microsoft\.graph/i.test(n))) return []; throw new PSError(`The specified module '${n}' was not loaded because no valid module file was found in any module directory.`, { cmd: 'Import-Module', cat: `ResourceUnavailable: (${n}:String) [Import-Module], FileNotFoundException`, fq: 'Modules_ModuleNotFound,Microsoft.PowerShell.Commands.ImportModuleCommand' }); });
def('Install-Module', 'PowerShellGet', { syn: 'Install-Module [-Name] <String> [-Scope CurrentUser] [-Force]', d: 'Installe un module depuis PowerShell Gallery.' }, (S, b) => { const n = toStr(pget(b, 'Name') ?? b.pos[0] ?? ''); if (S.host.kind === 'paw' && /^microsoft\.graph/i.test(n)) return [fmtObj(`WARNING: Version '${SDKV}' of module '${n}' is already installed at 'C:\\Program Files\\PowerShell\\Modules\\${n}\\${SDKV}'. To reinstall this version '${SDKV}', run Install-Module or Updated-Module cmdlet with -Force parameter.`)]; throw new PSError('Ce poste n\'a pas accès à PowerShell Gallery dans le labo : seuls les modules déjà installés sont disponibles.', { cmd: 'Install-Module' }); });
C['install-module'].module = CORE;
def('Get-Help', CORE, { syn: 'Get-Help [[-Name] <String>] [-Examples] [-Full]', d: 'Aide d\'une commande. Ex. : Get-Help Get-MgDeviceManagementManagedDevice -Examples (alias : help, man).' }, (S, b) => {
  const n = toStr(pget(b, 'Name') ?? b.pos[0] ?? '');
  if (!n) return [fmtObj(['', 'RUBRIQUE', '    Aide de Windows PowerShell (labo Uptime · Intune)', '', 'DESCRIPTION COURTE', '    Affiche l\'aide des cmdlets disponibles sur ce poste.', '', 'EXEMPLES', '    Get-Command -Module Microsoft.Graph.DeviceManagement', '    Get-Command *Autopilot*', '    Get-Help New-MgDeviceManagementDeviceCompliancePolicy -Examples', '    Get-Help Invoke-MgGraphRequest', ''].join('\n'))];
  const c = C[ALIASES[lc(n)] || lc(n)];
  if (!c || !available(S, c)) throw new PSError(`Get-Help could not find ${n} in a help file in this session. To download updated help topics type: "Update-Help". To get help online, search for the help topic in the TechNet library at https:/go.microsoft.com/fwlink/?LinkID=107116.`, { cmd: 'Get-Help' });
  const h = c.help; const lines = ['', 'NAME', '    ' + c.name, '', 'SYNOPSIS', '    ' + h.d, '', 'SYNTAX', '    ' + h.syn, ''];
  if (h.ex) { lines.push('EXAMPLES'); h.ex.forEach((e, i) => lines.push(`    ----------- Example ${i + 1} -----------`, '    ' + e, '')); }
  lines.push('RELATED LINKS', '    https://learn.microsoft.com/powershell/module/' + lc(c.module) + '/' + lc(c.name), '');
  return [fmtObj(lines.join('\n'))];
});
const ALIASES = { select: 'select-object', where: 'where-object', '?': 'where-object', '%': 'foreach-object', foreach: 'foreach-object', sort: 'sort-object', ft: 'format-table', fl: 'format-list', measure: 'measure-object', group: 'group-object', cls: 'clear-host', clear: 'clear-host', gcm: 'get-command', help: 'get-help', man: 'get-help', echo: 'write-output', write: 'write-output', h: 'get-history', history: 'get-history', cat: 'get-content', gc: 'get-content', type: 'get-content', ls: 'get-childitem', dir: 'get-childitem', gci: 'get-childitem', pwd: 'get-location', gl: 'get-location', cd: 'set-location', sl: 'set-location', chdir: 'set-location', gm: 'get-member', sleep: 'start-sleep', epcsv: 'export-csv', ipcsv: 'import-csv', gsv: 'get-service', sasv: 'start-service', spsv: 'stop-service', md: 'new-item', mkdir: 'new-item', rm: 'remove-item', del: 'remove-item', ni: 'new-item', sls: 'select-string' };

function runCmd(sc, node, input) {
  const S = sc.S; const raw = node.name; const key = ALIASES[lc(raw)] || lc(raw);
  const c = C[key];
  if (c && available(S, c)) {
    const b = bindArgs(sc, node);
    if ((lc(raw) === 'md' || lc(raw) === 'mkdir') && !b.named.itemtype) b.named.itemtype = 'Directory';
    try { return (c.f(S, b, input, sc) || []); }
    catch (e) { if (e instanceof PSError && e.pos == null) { e.pos = node.pos; if (!e.cmd && !e.parse) e.cmd = c.name; } throw e; }
  }
  const b = bindArgs(sc, node);
  const nat = runNative(S, raw, b);
  if (nat) return nat;
  if (/^(exit|logout)$/i.test(raw)) return [fmtObj('[Simulation] La session reste ouverte dans ce labo.')];
  const here = /^[\w.-]+$/.test(raw) && fileKey(S, resolvePath(S, raw)) ? `\n\nSuggestion [3,General]: The command "${raw}" was not found, but does exist in the current location. PowerShell does not load commands from the current location by default (see 'Get-Help about_Command_Precedence').\nIf you trust this command, run the following command instead:` : '';
  throw new PSError((S.host.edition === 'Core' ? `The term '${raw}' is not recognized as a name of a cmdlet, function, script file, or executable program.\nCheck the spelling of the name, or if a path was included, verify that the path is correct and try again.` : `The term '${raw}' is not recognized as the name of a cmdlet, function, script file, or operable program. Check the spelling of the name, or if a path was included, verify that the path is correct and try again.`) + here, { cmd: raw, notfound: true, pos: node.pos, cat: `ObjectNotFound: (${raw}:String) [], CommandNotFoundException`, fq: 'CommandNotFoundException' });
}

// ===================================================================== exécution d'une ligne
function errText(S, e, src) {
  const core = S.host.edition === 'Core';
  if (e.parse) {
    const first = e.src.split('\n')[0]; const pos = Math.min(e.pos, first.length); const len = Math.max(1, Math.min(e.len || 1, first.length - pos || 1));
    if (core) return ['ParserError: ', 'Line |', '   1 |  ' + first, '     |  ' + ' '.repeat(pos) + '~'.repeat(len), '     | ' + e.message].join('\n');
    return [`At line:1 char:${pos + 1}`, '+ ' + first, '+ ' + ' '.repeat(pos) + '~'.repeat(len), e.message, '    + CategoryInfo          : ParserError: (:) [], ParentContainsErrorRecordException', '    + FullyQualifiedErrorId : ' + (/terminator/i.test(e.message) ? 'TerminatorExpectedAtEndOfString' : /Missing closing/.test(e.message) ? 'MissingEndCurlyBrace' : 'UnexpectedToken')].join('\n');
  }
  if (e.http) return 'Invoke-MgGraphRequest: ' + e.message;
  if (e.graph && e.status) return [`${e.cmd}: ${e.message}`, '', `Status: ${e.status} (${HTTP[e.status] || ''})`, `ErrorCode: ${e.code}`, `Date: ${isoDate(new Date(S.L.now))}`, '', 'Headers:', 'Transfer-Encoding             : chunked', 'Vary                          : Accept-Encoding', 'Strict-Transport-Security     : max-age=31536000', `request-id                    : ${gid('rq' + S.L.seq)}`, `client-request-id             : ${gid('crq' + S.L.seq++)}`, 'x-ms-ags-diagnostic           : {"ServerInfo":{"DataCenter":"France Central","Slice":"E","Ring":"3","ScaleUnit":"000","RoleInstance":"PA2PEPF0000A3F2"}}', 'Cache-Control                 : no-cache', `Date                          : ${new Date(S.L.now).toUTCString()}`, ''].join('\n');
  if (core) return (e.cmd ? e.cmd + ': ' : '') + e.message;
  const line = (src || '').split('\n')[0]; const pos = Math.max(0, Math.min(e.pos || 0, line.length));
  return [`${e.cmd ? e.cmd + ' : ' : ''}${e.message}`, `At line:1 char:${pos + 1}`, '+ ' + line, '+ ' + ' '.repeat(pos) + '~'.repeat(Math.max(1, line.length - pos)), '    + CategoryInfo          : ' + (e.cat || `NotSpecified: (:) [${e.cmd || ''}], Exception`), '    + FullyQualifiedErrorId : ' + (e.fq || ('System.Exception' + (e.cmd ? ',' + e.cmd : '')))].join('\n');
}
function exec(S, line) {
  const src = String(line == null ? '' : line);
  if (S.pending) { const p = S.pending; S.pending = null; let out = ''; try { out = p.fn(src.trim()) || ''; } catch (e) { out = errText(S, e instanceof PSError ? e : new PSError(String(e && e.message || e)), src); } return { out, ask: S.pending ? S.pending.ask : undefined }; }
  if (!src.trim()) return { out: '' };
  S.hist.push(src); S.clear = false; S.lastErr = false;
  let ast;
  try { ast = parse(src); } catch (e) { S.errors.push(e); S.lastErr = true; return { out: errText(S, e, src) }; }
  const outs = [];
  try {
    for (const st of ast) { const r = runStatement(S.scope, st); if (st.k !== 'assign' && r && r.length) outs.push(render(r)); }
  } catch (e) {
    if (e instanceof ExitSignal) return { out: (outs.join('\n') + '\n[Simulation] exit : la session reste ouverte dans ce labo.').replace(/^\n/, '') };
    if (!(e instanceof PSError)) { e = new PSError(e && e.message ? e.message : String(e)); }
    S.errors.push(e); S.lastErr = true;
    const prev = outs.join('\n');
    return { out: (prev ? prev + '\n' : '') + errText(S, e, src), clear: S.clear || undefined, ask: S.pending ? S.pending.ask : undefined };
  }
  return { out: outs.join('\n').replace(/\n+$/, ''), clear: S.clear || undefined, ask: S.pending ? S.pending.ask : undefined };
}
function session(L, name) {
  const host = L.hosts[name] || L.hosts['ADM-QL01'];
  const S = { L, name, host, hist: [], errors: [], cwd: host.kind === 'paw' ? host.home : 'C:\\Windows\\system32', pending: null, clear: false };
  S.scope = new Scope(S, null, {});
  L.R = L.R || {}; L.R[name] = L.R[name] || { out: [] };
  return S;
}
// exécution d'un script PowerShell complet sur un poste (scripts de correction lancés par l'IME en SYSTEM)
INT.psRun = (L, d, code, opts) => {
  const host = { name: d.deviceName, kind: 'device', ps: '5.1.26100.7462', edition: 'Desktop', user: 'SYSTEM', home: 'C:\\Windows\\system32', device: d.deviceName, whoami: 'nt authority\\system' };
  const S = { L, name: d.deviceName, host, dev: d, hist: [], errors: [], cwd: 'C:\\Windows\\system32', pending: null, quiet: true };
  S.scope = new Scope(S, null, {});
  let ast; try { ast = parse(String(code || '').replace(/\r\n/g, '\n')); } catch (e) { return { exit: 1, out: '', err: errText(S, e, '') }; }
  const out = []; let err = '';
  for (const st of ast) {
    try { const r = runStatement(S.scope, st); if (st.k !== 'assign' && r && r.length) out.push(r.map(v => isObj(v) && v.__fmt ? v.text : toStr(v)).join('\n')); }
    catch (e) { if (e instanceof ExitSignal) return { exit: e.code == null ? 0 : e.code, out: out.join('\n'), err }; err += (err ? '\n' : '') + (e.message || String(e)); }
  }
  return { exit: err ? 1 : 0, out: out.join('\n'), err };
};
const prompt = S => S.pending ? S.pending.ask : `PS ${S.cwd}> `;
function complete(S, line) {
  const m = /(^|[\s|;({=,])([-$]?[\w.:\\-]*)$/.exec(line); if (!m) return null;
  const frag = m[2], head = line.slice(0, line.length - frag.length);
  let cands = [];
  if (frag.startsWith('$')) { const vars = Object.keys(S.scope.v).concat(['true', 'false', 'null', 'PSVersionTable', 'HOME', 'env:COMPUTERNAME', 'LASTEXITCODE']); cands = vars.filter(v => lc(v).startsWith(lc(frag.slice(1)))).map(v => '$' + v); }
  else if (/^[A-Za-z]:\\|^\.\\/.test(frag)) {
    const dir = frag.replace(/[^\\]*$/, ''); const part = frag.slice(dir.length); const abs = resolvePath(S, dir || '.');
    if (!isDir(S, abs)) return null;
    cands = listDir(S, abs).map(e => dir + e.k.replace(/\\$/, '').split('\\').pop() + (e.d ? '\\' : '')).filter(x => lc(x.slice(dir.length)).startsWith(lc(part)));
    if (cands.length === 1) return head + cands[0];
  } else if (frag.startsWith('-')) {
    const cm = /([A-Za-z]+-[A-Za-z0-9]+)(?![\s\S]*\|)[^|]*$/.exec(head); const c = cm && C[lc(cm[1])];
    const params = c ? (c.help.syn.match(/-[A-Za-z]+/g) || []) : ['-eq', '-ne', '-like', '-match', '-and', '-or', '-not', '-contains', '-in', '-replace'];
    cands = Array.from(new Set(params)).filter(p => lc(p).startsWith(lc(frag)));
  } else {
    const names = Object.values(C).filter(c => available(S, c)).map(c => c.name).concat(Object.keys(ALIASES).filter(a => a.length > 2), ['dsregcmd', 'manage-bde', 'mdmdiagnosticstool', 'hostname', 'whoami', 'ipconfig']);
    cands = names.filter(c => lc(c).startsWith(lc(frag)));
  }
  if (!cands.length) return null;
  if (cands.length === 1) return head + cands[0] + (frag.startsWith('-') || frag.startsWith('$') ? '' : ' ');
  let pre = cands[0]; for (const c of cands) while (!lc(c).startsWith(lc(pre))) pre = pre.slice(0, -1);
  return pre.length > frag.length ? head + pre : null;
}
function help(S, line) {
  const m = /([A-Za-z]+-[A-Za-z0-9]+)/.exec(line || ''); const c = m && C[lc(m[1])];
  if (c) return `${c.name}\n  ${c.help.syn}\n  ${c.help.d}` + (c.help.ex ? '\n  Exemple : ' + c.help.ex[0] : '');
  return 'Get-Command *Mg*DeviceManagement* · Get-Help <commande> -Examples · Tab complète commandes, paramètres et chemins.';
}
const classify = t => /^(ParserError|Line \||\s+\d+ \||\s+\| |At line:\d+ char:\d+|\+ |    \+ (CategoryInfo|FullyQualifiedErrorId)|Status: [45]\d\d|ErrorCode: |HTTP\/1\.1 [45]|ERROR[: ]|Suggestion \[)/.test(t) || /^[A-Z][a-z]+-[A-Za-z]+(_\w+)?\s?: /.test(t) || /^[\w.-]+: The term /.test(t) || /^[\w.-]+ : The term /.test(t) || /^AADSTS\d+/.test(t) ? 'err'
  : /^WARNING: /.test(t) ? 'log' : /^\[Simulation\]/.test(t) ? 'dbg' : /^INFO   /.test(t) ? 'sys' : /^\+-{20}|^\| [A-Z]/.test(t) ? 'sys' : null;

// ===================================================================== adaptateur G.ENGINE
INT.replay = (L, host, script) => { const S = session(L, host); for (const l of String(script).split('\n')) exec(S, l); return S; };
function createLab(spec) {
  const L = INT.buildBase();
  if (spec && typeof spec.setup === 'function') spec.setup(L);
  L.ev = []; L.seen = {}; L.ui = {}; L.R = {}; L.graph.connected = false;
  return L;
}
const api = INT.api = {
  dev: (L, n) => INT.Q.dev(L, n), grp: (L, n) => INT.Q.grp(L, n), cfgs: L => L.configs, file: (L, host, p) => { const fs = L.files[host] || {}; const k = Object.keys(fs).find(x => lc(x) === lc(p)); return k ? fs[k] : null; },
  ev: (L, kind, pred) => INT.hasEv(L, kind, pred), targeted: (L, asg, d) => !!INT.targeted(L, asg, d), members: (L, g) => INT.groupMembers(L, g),
};
G.ENGINE = {
  createLab, api,
  session, prompt, exec, complete, help, classify, noHelpKey: true,
  tabInfo: (L, name) => { const h = L.hosts[name]; if (!h) return { ok: true, label: name }; if (h.kind === 'paw') return { ok: !!L.graph.connected, label: L.graph.connected ? 'PowerShell 7 · Graph connecté' : 'PowerShell 7 · Graph non connecté' }; if (h.kind === 'oobe') return { ok: true, label: 'OOBE · ' + h.manufacturer + ' ' + h.model }; const d = INT.Q.dev(L, h.device); return { ok: !!d && d.complianceState !== 'noncompliant', label: d ? `Windows PowerShell 5.1 · ${({ compliant: 'conforme', noncompliant: 'non conforme', inGracePeriod: 'en période de grâce', unknown: 'inconnu' })[d.complianceState] || d.complianceState}` : 'Windows PowerShell 5.1' }; },
  consoles: L => (INT.consoles ? INT.consoles(L) : []),
  snapshot: L => INT.snapshot(L),
  restore: (spec, snap) => { try { const L = INT.restoreInto({}, snap); if (!L.devices || !L.hosts) return createLab(spec); return L; } catch (e) { return createLab(spec); } },
};
INT.ps = { parse, exec, session, render, C, ALIASES, PSError, toStr, model, fmtDate };
})(typeof window !== 'undefined' ? window : globalThis);

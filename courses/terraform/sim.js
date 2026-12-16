/* Uptime · Terraform — modèle métier pur (sans DOM) : système de fichiers du poste adm-ql01, analyseur HCL,
   évaluateur d'expressions, schémas des fournisseurs hashicorp/aws et hashicorp/random, « cloud » AWS simulé (région eu-west-3),
   état Terraform (format v4), backends local et S3 (verrou use_lockfile), calcul du plan, application, import, moved/removed,
   modules locaux, espaces de travail, dépôt git. Le terminal (engine.js) et la console Atelier (console.js) partagent cet état L. */
(function (G) {
'use strict';
const TF = G.TF = {};
const TFV = '1.14.2';
TF.TFV = TFV;
TF.HOME = '/home/quentin';
TF.ACCOUNT = '421337004242';
TF.REGION = 'eu-west-3';

// ===================================================================== utilitaires
const clone = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
const UNK = { __unk: true };
const isUnk = v => !!(v && v.__unk);
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v) && !v.__unk;
const hasUnk = v => isUnk(v) || (Array.isArray(v) ? v.some(hasUnk) : (isObj(v) ? Object.values(v).some(hasUnk) : false));
function norm(v) { if (Array.isArray(v)) return v.map(norm); if (isObj(v)) { const o = {}; for (const k of Object.keys(v).sort()) o[k] = norm(v[k]); return o; } return v === undefined ? null : v; }
const eq = (a, b) => JSON.stringify(norm(a)) === JSON.stringify(norm(b));
function hash(s) { let h1 = 0x811c9dc5, h2 = 0x1b873593; s = String(s); for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619) >>> 0; h2 = Math.imul(h2 ^ c, 2246822519) >>> 0; } return (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')); }
const hex = (seed, n) => { let o = ''; let i = 0; while (o.length < n) o += hash(seed + ':' + (i++)); return o.slice(0, n); };
const uuid = seed => { const x = hex(seed, 32); return `${x.slice(0, 8)}-${x.slice(8, 12)}-4${x.slice(13, 16)}-a${x.slice(17, 20)}-${x.slice(20, 32)}`; };
const pad = (s, n) => String(s) + ' '.repeat(Math.max(0, n - String(s).length));
const b64 = s => { const t = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; let o = ''; const h = hex(s, 96); for (let i = 0; i < 43; i++) o += t[parseInt(h.slice(i * 2, i * 2 + 2), 16) % 64]; return o + '='; };
TF.util = { clone, isObj, UNK, isUnk, hasUnk, eq, norm, hash, hex, uuid, pad, b64 };

// ===================================================================== horloge simulée
function now(L) { return new Date(Date.UTC(2026, 11, 16, 8, 30, 0) + (L.clock || 0) * 1000); }
function tick(L, s) { L.clock = (L.clock || 0) + (s || 1); }
const iso = d => d.toISOString().replace(/\.\d+Z$/, 'Z');
const stamp = d => d.toISOString().replace('T', ' ').replace(/\.(\d\d)\d*Z$/, '.$1 +0000 UTC');
TF.now = now; TF.tick = tick; TF.iso = iso; TF.stamp = stamp;

// ===================================================================== système de fichiers
const P = {
  norm(p) { const out = []; for (const s of String(p).split('/')) { if (!s || s === '.') continue; if (s === '..') out.pop(); else out.push(s); } return '/' + out.join('/'); },
  join(a, b) { if (!b) return P.norm(a); return b[0] === '/' ? P.norm(b) : P.norm(a + '/' + b); },
  dir(p) { const n = P.norm(p); const i = n.lastIndexOf('/'); return i <= 0 ? '/' : n.slice(0, i); },
  base(p) { const n = P.norm(p); return n.slice(n.lastIndexOf('/') + 1); },
  rel(from, to) { const a = P.norm(from).split('/').filter(Boolean), b = P.norm(to).split('/').filter(Boolean); let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; const r = [...a.slice(i).map(() => '..'), ...b.slice(i)].join('/'); return r || '.'; },
};
TF.P = P;
const FS = {
  get: (L, p) => L.fs[P.norm(p)] || null,
  isDir: (L, p) => { const n = L.fs[P.norm(p)]; return !!(n && n.t === 'd'); },
  isFile: (L, p) => { const n = L.fs[P.norm(p)]; return !!(n && n.t === 'f'); },
  read: (L, p) => { const n = L.fs[P.norm(p)]; return n && n.t === 'f' ? n.c : null; },
  mkdirp(L, p) { const n = P.norm(p); let cur = ''; for (const s of n.split('/').filter(Boolean)) { cur += '/' + s; if (!L.fs[cur]) L.fs[cur] = { t: 'd', m: L.clock || 0 }; } },
  write(L, p, c) { const n = P.norm(p); FS.mkdirp(L, P.dir(n)); L.fs[n] = { t: 'f', c: String(c), m: L.clock || 0 }; L.fsv = (L.fsv || 0) + 1; },
  rm(L, p) { const n = P.norm(p); for (const k of Object.keys(L.fs)) if (k === n || k.startsWith(n + '/')) delete L.fs[k]; L.fsv = (L.fsv || 0) + 1; },
  ls(L, p) { const n = P.norm(p); const pre = n === '/' ? '/' : n + '/'; const out = []; for (const k of Object.keys(L.fs)) if (k.startsWith(pre) && k !== n && !k.slice(pre.length).includes('/')) out.push(k.slice(pre.length)); return out.sort(); },
  walk(L, p) { const pre = P.norm(p) + '/'; return Object.keys(L.fs).filter(k => k.startsWith(pre)).sort(); },
};
TF.FS = FS;

// ===================================================================== HCL : analyse lexicale
class HclErr extends Error { constructor(sum, det, file, line, col) { super(sum); this.sum = sum; this.det = det; this.file = file; this.line = line; this.col = col || 1; } }
TF.HclErr = HclErr;
const PUNCT = ['...', '=>', '==', '!=', '<=', '>=', '&&', '||', '{', '}', '[', ']', '(', ')', '=', ',', '.', ':', '?', '!', '+', '-', '*', '/', '%', '<', '>'];
function lex(src, file) {
  const T = []; let i = 0, line = 1, col = 1; const n = src.length;
  const adv = k => { for (let j = 0; j < k; j++) { if (src[i] === '\n') { line++; col = 1; } else col++; i++; } };
  const push = (t, v) => T.push({ t, v, line, col });
  while (i < n) {
    const c = src[i];
    if (c === '\n') { push('nl', '\n'); adv(1); continue; }
    if (c === ' ' || c === '\t' || c === '\r') { adv(1); continue; }
    if (c === '#' || (c === '/' && src[i + 1] === '/')) { while (i < n && src[i] !== '\n') adv(1); continue; }
    if (c === '/' && src[i + 1] === '*') { const l0 = line; adv(2); while (i < n && !(src[i] === '*' && src[i + 1] === '/')) adv(1); if (i >= n) throw new HclErr('Unterminated comment', 'There is no closing marker for this comment.', file, l0); adv(2); continue; }
    if (c === '"') {
      const l0 = line, c0 = col; adv(1); const parts = []; let buf = '';
      while (true) {
        if (i >= n || src[i] === '\n') throw new HclErr('Unterminated template string', 'No closing marker was found for the string.', file, l0, c0);
        const ch = src[i];
        if (ch === '"') { adv(1); break; }
        if (ch === '\\') { const e = src[i + 1]; buf += e === 'n' ? '\n' : e === 't' ? '\t' : e === '"' ? '"' : e === '\\' ? '\\' : '\\' + e; adv(2); continue; }
        if (ch === '$' && src[i + 1] === '$' && src[i + 2] === '{') { buf += '${'; adv(3); continue; }
        if (ch === '$' && src[i + 1] === '{') {
          if (buf) parts.push(buf); buf = ''; adv(2); let depth = 1, s = ''; const li = line;
          while (i < n) { const x = src[i]; if (x === '{') depth++; else if (x === '}') { depth--; if (!depth) break; } else if (x === '\n') throw new HclErr('Unterminated template string', 'No closing marker was found for the string.', file, li); s += x; adv(1); }
          adv(1); parts.push({ src: s, line: li }); continue;
        }
        buf += ch; adv(1);
      }
      if (buf || !parts.length) parts.push(buf);
      T.push({ t: 'str', parts, line: l0, col: c0 }); continue;
    }
    if (c === '<' && src[i + 1] === '<') {
      const m = /^<<(-?)([A-Za-z_][A-Za-z0-9_]*)[ \t]*\n/.exec(src.slice(i));
      if (m) { const l0 = line; adv(m[0].length); const lines = []; let found = false;
        while (i < n) { let e = src.indexOf('\n', i); if (e < 0) e = n; const ln = src.slice(i, e); adv(e - i); if (ln.trim() === m[2]) { found = true; break; } lines.push(ln); if (i < n) adv(1); }
        if (!found) throw new HclErr('Unterminated template string', `No closing marker was found for the heredoc "${m[2]}".`, file, l0);
        let body = lines; if (m[1]) { const ws = lines.filter(x => x.trim()).map(x => x.match(/^\s*/)[0].length); const ind = ws.length ? Math.min(...ws) : 0; body = lines.map(x => x.slice(ind)); }
        T.push({ t: 'str', parts: [body.join('\n') + '\n'], line: l0, col: 1, heredoc: true }); continue; }
    }
    if (/[0-9]/.test(c)) { const m = /^[0-9]+(\.[0-9]+)?([eE][+-]?[0-9]+)?/.exec(src.slice(i)); push('num', Number(m[0])); adv(m[0].length); continue; }
    if (/[A-Za-z_]/.test(c)) { const m = /^[A-Za-z_][A-Za-z0-9_-]*/.exec(src.slice(i)); push('id', m[0]); adv(m[0].length); continue; }
    const p = PUNCT.find(x => src.startsWith(x, i));
    if (p) { push('p', p); adv(p.length); continue; }
    throw new HclErr('Invalid character', 'This character is not used within the language.', file, line, col);
  }
  T.push({ t: 'eof', v: '', line, col });
  return T;
}

// ===================================================================== HCL : analyse syntaxique
function Parser(toks, file) { this.T = toks; this.i = 0; this.file = file; this.depth = 0; }
Parser.prototype = {
  peek(k) { return this.T[Math.min(this.i + (k || 0), this.T.length - 1)]; },
  next() { return this.T[this.i++]; },
  isP(v, k) { const t = this.peek(k); return t.t === 'p' && t.v === v; },
  skipNl() { while (this.peek().t === 'nl') this.i++; },
  err(sum, det, t) { t = t || this.peek(); throw new HclErr(sum, det, this.file, t.line, t.col); },
  expectP(v, sum, det) { const t = this.peek(); if (t.t === 'p' && t.v === v) return this.next(); this.err(sum || 'Invalid expression', det || `Expected "${v}".`, t); },
  body(inner, open) {
    const items = [];
    while (true) {
      this.skipNl(); const t = this.peek();
      if (t.t === 'eof') { if (inner) throw new HclErr('Unclosed configuration block', 'There is no closing brace for this block before the end of the file. This may be caused by incorrect brace nesting elsewhere in this file.', this.file, open.line, open.col); return items; }
      if (t.t === 'p' && t.v === '}') { if (!inner) this.err('Argument or block definition required', 'An argument or block definition is required here.'); return items; }
      if (t.t !== 'id') this.err('Argument or block definition required', 'An argument or block definition is required here.');
      this.next();
      if (this.isP('=')) {
        this.next(); const ex = this.expr();
        const nt = this.peek(); if (!(nt.t === 'nl' || nt.t === 'eof' || (nt.t === 'p' && nt.v === '}'))) this.err('Missing newline after argument', 'An argument definition must end with a newline.', nt);
        items.push({ type: 'attr', name: t.v, expr: ex, line: t.line, col: t.col, file: this.file });
        continue;
      }
      const labels = [];
      while (this.peek().t === 'str' || this.peek().t === 'id') { const l = this.next(); if (l.t === 'str') { if (l.parts.length !== 1 || typeof l.parts[0] !== 'string') this.err('Invalid block label', 'Template sequences are not allowed in block labels.', l); labels.push(l.parts[0]); } else labels.push(l.v); }
      if (!this.isP('{')) {
        if (this.isP(':') || this.isP('==')) this.err('Argument or block definition required', 'An argument or block definition is required here. To set an argument, use the equals sign "=" to introduce the argument value.');
        this.err('Invalid block definition', 'Either a quoted string block label or an opening brace ("{") is expected here.');
      }
      const ob = this.next();
      const b = this.body(true, ob); const cb = this.next();
      items.push({ type: 'block', btype: t.v, labels, body: b, line: t.line, col: t.col, end: cb.line, file: this.file });
      const nt = this.peek(); if (!(nt.t === 'nl' || nt.t === 'eof' || (nt.t === 'p' && nt.v === '}'))) this.err('Missing newline after block definition', 'A block definition must end with a newline.', nt);
    }
  },
  expr() { return this.cond(); },
  sk() { if (this.depth) this.skipNl(); },
  cond() { const c = this.bin(0); if (this.isP('?')) { this.next(); this.sk(); const a = this.expr(); this.sk(); this.expectP(':', 'Invalid conditional expression', 'Expected a colon to separate the true and false results.'); this.sk(); const b = this.expr(); return { k: 'cond', c, a, b, line: c.line }; } return c; },
  bin(lv) {
    const OPS = [['||'], ['&&'], ['==', '!='], ['<', '>', '<=', '>='], ['+', '-'], ['*', '/', '%']];
    if (lv >= OPS.length) return this.unary();
    let l = this.bin(lv + 1);
    while (this.peek().t === 'p' && OPS[lv].includes(this.peek().v)) { const op = this.next().v; this.sk(); const r = this.bin(lv + 1); l = { k: 'bin', op, l, r, line: l.line }; }
    return l;
  },
  unary() { if (this.isP('!') || this.isP('-')) { const op = this.next().v; const e = this.unary(); return { k: 'un', op, e, line: e.line }; } return this.postfix(this.primary()); },
  postfix(e) {
    while (true) {
      if (this.isP('.')) { this.next(); const t = this.next();
        if (t.t === 'id') { e = { k: 'get', o: e, a: t.v, line: e.line, col: t.col }; continue; }
        if (t.t === 'num') { e = { k: 'idx', o: e, i: { k: 'lit', v: t.v }, line: e.line }; continue; }
        if (t.t === 'p' && t.v === '*') { e = { k: 'splat', o: e, line: e.line }; continue; }
        throw new HclErr('Invalid attribute name', 'An attribute name is required after a dot.', this.file, t.line, t.col); }
      if (this.isP('[')) { this.next(); if (this.isP('*')) { this.next(); this.expectP(']'); e = { k: 'splat', o: e, line: e.line }; continue; }
        this.depth++; this.skipNl(); const ix = this.expr(); this.skipNl(); this.depth--; this.expectP(']', 'Missing close bracket on index', 'The index operator must end with a closing bracket ("]").'); e = { k: 'idx', o: e, i: ix, line: e.line }; continue; }
      return e;
    }
  },
  primary() {
    const t = this.peek();
    if (t.t === 'num') { this.next(); return { k: 'lit', v: t.v, line: t.line }; }
    if (t.t === 'str') { this.next(); const parts = t.parts.map(p => typeof p === 'string' ? p : parseExprSrc(p.src, this.file, p.line)); if (parts.length === 1 && typeof parts[0] === 'string') return { k: 'lit', v: parts[0], line: t.line }; return { k: 'tpl', parts, line: t.line }; }
    if (t.t === 'id') {
      this.next();
      if (t.v === 'true' || t.v === 'false') return { k: 'lit', v: t.v === 'true', line: t.line };
      if (t.v === 'null') return { k: 'lit', v: null, line: t.line };
      if (this.isP('(')) { this.next(); this.depth++; const args = []; let expand = false; this.skipNl();
        while (!this.isP(')')) { args.push(this.expr()); this.skipNl(); if (this.isP('...')) { this.next(); expand = true; this.skipNl(); } if (this.isP(',')) { this.next(); this.skipNl(); continue; } if (!this.isP(')')) this.err('Missing argument separator', 'A comma is required to separate each function argument from the next.'); }
        this.next(); this.depth--; return { k: 'call', fn: t.v, args, expand, line: t.line, col: t.col }; }
      return { k: 'var', n: t.v, line: t.line, col: t.col };
    }
    if (t.t === 'p' && t.v === '(') { this.next(); this.depth++; this.skipNl(); const e = this.expr(); this.skipNl(); this.depth--; this.expectP(')'); return { k: 'paren', e, line: t.line }; }
    if (t.t === 'p' && t.v === '[') { this.next(); this.depth++; this.skipNl();
      if (this.peek().t === 'id' && this.peek().v === 'for') return this.forExpr(false, t);
      const items = []; while (!this.isP(']')) { items.push(this.expr()); this.skipNl(); if (this.isP(',')) { this.next(); this.skipNl(); continue; } if (!this.isP(']')) this.err('Missing item separator', 'Expected a comma to mark the beginning of the next item.'); }
      this.next(); this.depth--; return { k: 'list', items, line: t.line }; }
    if (t.t === 'p' && t.v === '{') { this.next(); this.depth++; this.skipNl();
      if (this.peek().t === 'id' && this.peek().v === 'for' && !(this.peek(1).t === 'p' && (this.peek(1).v === '=' || this.peek(1).v === ':'))) return this.forExpr(true, t);
      const items = [];
      while (!this.isP('}')) {
        let key; const kt = this.peek();
        if (kt.t === 'id' && this.peek(1).t === 'p' && (this.peek(1).v === '=' || this.peek(1).v === ':')) { this.next(); key = { k: 'lit', v: kt.v }; }
        else key = this.expr();
        if (!(this.isP('=') || this.isP(':'))) this.err('Missing key/value separator', 'Expected an equals sign ("=") to mark the beginning of the attribute value.');
        this.next(); this.skipNl(); const val = this.expr(); items.push({ key, val });
        if (this.isP(',')) { this.next(); this.skipNl(); continue; }
        const nt = this.peek(); if (!(nt.t === 'nl' || (nt.t === 'p' && nt.v === '}'))) this.err('Missing attribute separator', 'Expected a newline or comma to mark the beginning of the next attribute.');
        this.skipNl();
      }
      this.next(); this.depth--; return { k: 'obj', items, line: t.line }; }
    if (t.t === 'nl' || t.t === 'eof') this.err('Invalid expression', 'Expected the start of an expression, but found the end of the line.');
    this.err('Invalid expression', 'Expected the start of an expression, but found an invalid expression token.');
  },
  forExpr(isObjF, open) {
    this.next(); const a = this.next(); let kv = null, vv = a.v; if (this.isP(',')) { this.next(); kv = a.v; vv = this.next().v; }
    const inT = this.next(); if (!(inT.t === 'id' && inT.v === 'in')) this.err('Invalid "for" expression', 'The "in" keyword is required after the iterator name.', inT);
    const coll = this.expr(); this.expectP(':', 'Invalid "for" expression', 'A colon is required after the collection expression.'); this.skipNl();
    let keyE = null; let valE = this.expr();
    if (isObjF) { this.skipNl(); this.expectP('=>', 'Invalid "for" expression', 'An object "for" expression must have an arrow ("=>") between key and value.'); keyE = valE; this.skipNl(); valE = this.expr(); }
    let group = false; if (this.isP('...')) { this.next(); group = true; }
    let cond = null; this.skipNl(); if (this.peek().t === 'id' && this.peek().v === 'if') { this.next(); cond = this.expr(); }
    this.skipNl(); this.expectP(isObjF ? '}' : ']'); this.depth--;
    return { k: 'for', kv, vv, coll, keyE, valE, cond, isObj: isObjF, group, line: open.line };
  },
};
function parseExprSrc(src, file, line) { const toks = lex(src, file).filter(t => t.t !== 'nl'); toks.forEach(t => { t.line = line; }); const p = new Parser(toks, file); p.depth = 1; const e = p.expr(); if (p.peek().t !== 'eof') p.err('Extra characters after interpolation expression', 'Expected a closing brace to end the interpolation expression, but found extra characters.'); return e; }
function parseHcl(src, file) { const p = new Parser(lex(src, file), file); return p.body(false); }
TF.lex = lex; TF.parseHcl = parseHcl; TF.parseExprSrc = parseExprSrc;

// ===================================================================== évaluation : erreurs, conversions, fonctions intégrées
class EvalErr extends Error { constructor(sum, det, line, file) { super(sum); this.sum = sum; this.det = det; this.line = line; this.file = file; } }
TF.EvalErr = EvalErr;
const typeName = v => v === null || v === undefined ? 'null' : isUnk(v) ? 'unknown' : Array.isArray(v) ? 'list' : typeof v === 'object' ? 'object' : typeof v === 'number' ? 'number' : typeof v === 'boolean' ? 'bool' : 'string';
function toStr(v, line) {
  if (v === null || v === undefined) throw new EvalErr('Invalid template interpolation value', 'The expression result is null. Cannot include a null value in a string template.', line);
  if (typeof v === 'string') return v; if (typeof v === 'number') return String(v); if (typeof v === 'boolean') return v ? 'true' : 'false';
  throw new EvalErr('Invalid template interpolation value', `Cannot include the given value in a string template: string required, but have ${typeName(v)}.`, line);
}
function toNum(v, line) { if (typeof v === 'number') return v; if (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v)) return Number(v); throw new EvalErr('Invalid operand', `Unsuitable value for operand: a number is required, but have ${typeName(v)}.`, line); }
function toBool(v, line) { if (typeof v === 'boolean') return v; if (v === 'true') return true; if (v === 'false') return false; throw new EvalErr('Invalid operand', `Unsuitable value for operand: a bool is required, but have ${typeName(v)}.`, line); }
const ipToN = ip => ip.split('.').reduce((a, o) => a * 256 + Number(o), 0);
const nToIp = n => [24, 16, 8, 0].map(s => Math.floor(n / Math.pow(2, s)) % 256).join('.');
function parseCidr(c) { const m = /^(\d{1,3}(?:\.\d{1,3}){3})\/(\d{1,2})$/.exec(String(c)); if (!m || m[1].split('.').some(o => Number(o) > 255) || Number(m[2]) > 32) return null; const bits = Number(m[2]); const size = Math.pow(2, 32 - bits); const base = Math.floor(ipToN(m[1]) / size) * size; return { base, bits, size, ip: ipToN(m[1]) }; }
TF.cidr = { parse: parseCidr, ipToN, nToIp, within: (inner, outer) => { const a = parseCidr(inner), b = parseCidr(outer); return !!(a && b && a.bits >= b.bits && a.base >= b.base && a.base + a.size <= b.base + b.size); }, overlap: (x, y) => { const a = parseCidr(x), b = parseCidr(y); return !!(a && b && a.base < b.base + b.size && b.base < a.base + a.size); } };
const FN = {
  format: (a, l) => { let i = 1; return toStr(a[0], l).replace(/%(\d*)([sdvq%])/g, (m, w, f) => { if (f === '%') return '%'; const v = a[i++]; let s = f === 'd' ? String(Math.trunc(toNum(v, l))) : f === 'q' ? JSON.stringify(toStr(v, l)) : (typeof v === 'object' && v !== null ? JSON.stringify(v) : toStr(v, l)); if (w) s = s.padStart(Number(w), w[0] === '0' ? '0' : ' '); return s; }); },
  join: (a, l) => (a[1] || []).map(x => toStr(x, l)).join(toStr(a[0], l)),
  split: (a, l) => toStr(a[1], l).split(toStr(a[0], l)),
  lower: (a, l) => toStr(a[0], l).toLowerCase(), upper: (a, l) => toStr(a[0], l).toUpperCase(), title: (a, l) => toStr(a[0], l).replace(/\b\w/g, c => c.toUpperCase()),
  trimspace: (a, l) => toStr(a[0], l).trim(), replace: (a, l) => { const s = toStr(a[0], l), f = toStr(a[1], l), r = toStr(a[2], l); if (/^\/.*\/$/.test(f)) return s.replace(new RegExp(f.slice(1, -1), 'g'), r); return s.split(f).join(r); },
  substr: (a, l) => { const s = toStr(a[0], l); const o = toNum(a[1], l), n = toNum(a[2], l); return n < 0 ? s.slice(o) : s.substr(o, n); },
  startswith: (a, l) => toStr(a[0], l).startsWith(toStr(a[1], l)), endswith: (a, l) => toStr(a[0], l).endsWith(toStr(a[1], l)),
  length: (a, l) => { const v = a[0]; if (typeof v === 'string') return v.length; if (Array.isArray(v)) return v.length; if (isObj(v)) return Object.keys(v).length; throw new EvalErr('Invalid function argument', `Invalid value for "value" parameter: argument must not be null.`, l); },
  merge: a => Object.assign({}, ...a.filter(x => x != null)),
  lookup: (a, l) => { const m = a[0] || {}; const k = toStr(a[1], l); if (Object.prototype.hasOwnProperty.call(m, k)) return m[k]; if (a.length > 2) return a[2]; throw new EvalErr('Invalid function argument', `Invalid value for "inputMap" parameter: the given object has no attribute "${k}".`, l); },
  concat: a => [].concat(...a.map(x => x || [])),
  contains: a => (a[0] || []).some(x => eq(x, a[1])),
  keys: a => Object.keys(a[0] || {}).sort(), values: a => Object.keys(a[0] || {}).sort().map(k => a[0][k]),
  toset: a => Array.from(new Set((a[0] || []).map(x => x))).sort(), tolist: a => (a[0] || []).slice(), tomap: a => Object.assign({}, a[0]),
  tostring: (a, l) => a[0] === null ? null : toStr(a[0], l), tonumber: (a, l) => a[0] === null ? null : toNum(a[0], l), tobool: (a, l) => a[0] === null ? null : toBool(a[0], l),
  element: (a, l) => { const xs = a[0] || []; if (!xs.length) throw new EvalErr('Error in function call', 'Call to function "element" failed: cannot use element function with an empty list.', l); return xs[toNum(a[1], l) % xs.length]; },
  flatten: a => { const f = x => Array.isArray(x) ? [].concat(...x.map(f)) : [x]; return f(a[0] || []); },
  distinct: a => { const o = []; for (const x of a[0] || []) if (!o.some(y => eq(x, y))) o.push(x); return o; },
  compact: a => (a[0] || []).filter(x => x !== null && x !== ''),
  coalesce: (a, l) => { for (const x of a) if (x !== null && x !== '' && x !== undefined) return x; throw new EvalErr('Error in function call', 'Call to function "coalesce" failed: no non-null, non-empty-string arguments.', l); },
  max: (a, l) => Math.max(...a.map(x => toNum(x, l))), min: (a, l) => Math.min(...a.map(x => toNum(x, l))), abs: (a, l) => Math.abs(toNum(a[0], l)), ceil: (a, l) => Math.ceil(toNum(a[0], l)), floor: (a, l) => Math.floor(toNum(a[0], l)),
  range: (a, l) => { const n = a.map(x => toNum(x, l)); let [s, e, st] = n.length === 1 ? [0, n[0], 1] : [n[0], n[1], n[2] || 1]; const o = []; for (let i = s; st > 0 ? i < e : i > e; i += st) o.push(i); return o; },
  zipmap: a => { const o = {}; (a[0] || []).forEach((k, i) => { o[k] = (a[1] || [])[i]; }); return o; },
  jsonencode: a => JSON.stringify(a[0]), jsondecode: (a, l) => { try { return JSON.parse(toStr(a[0], l)); } catch (e) { throw new EvalErr('Error in function call', 'Call to function "jsondecode" failed: invalid character.', l); } },
  cidrsubnet: (a, l) => { const c = parseCidr(a[0]); const nb = toNum(a[1], l), num = toNum(a[2], l); if (!c) throw new EvalErr('Error in function call', `Call to function "cidrsubnet" failed: invalid CIDR expression: invalid CIDR address: ${a[0]}.`, l); const bits = c.bits + nb; if (bits > 32) throw new EvalErr('Error in function call', `Call to function "cidrsubnet" failed: insufficient address space to extend prefix of ${c.bits} by ${nb}.`, l); const size = Math.pow(2, 32 - bits); if (num >= Math.pow(2, nb)) throw new EvalErr('Error in function call', `Call to function "cidrsubnet" failed: prefix extension of ${nb} does not accommodate a subnet numbered ${num}.`, l); return nToIp(c.base + num * size) + '/' + bits; },
  cidrhost: (a, l) => { const c = parseCidr(a[0]); if (!c) throw new EvalErr('Error in function call', 'Call to function "cidrhost" failed: invalid CIDR expression.', l); return nToIp(c.base + toNum(a[1], l)); },
  sensitive: (a, l, ctx) => { ctx.sens = true; return a[0]; }, nonsensitive: (a, l, ctx) => { ctx.unsens = true; return a[0]; },
  file: (a, l, ctx) => { const p = P.join(ctx.inst.dir, toStr(a[0], l)); const c = FS.read(ctx.L, p); if (c === null) throw new EvalErr('Invalid function argument', `Invalid value for "path" parameter: no file exists at "${toStr(a[0], l)}"; this function works only with files that are distributed as part of the configuration source code, so if this file will be created by a resource in this configuration you must instead obtain this result from an attribute of that resource.`, l); return c; },
  timestamp: (a, l, ctx) => iso(now(ctx.L)), md5: (a, l) => hex(toStr(a[0], l), 32), sha256: (a, l) => hex('sha256' + toStr(a[0], l), 64), base64encode: (a, l) => b64(toStr(a[0], l)),
  one: (a, l) => { const xs = a[0] || []; if (xs.length > 1) throw new EvalErr('Invalid function argument', 'Invalid value for "list" parameter: must be a list, set, or tuple value with either zero or one elements.', l); return xs.length ? xs[0] : null; },
  regex: (a, l) => { const m = new RegExp(toStr(a[0], l)).exec(toStr(a[1], l)); if (!m) throw new EvalErr('Error in function call', 'Call to function "regex" failed: pattern did not match any part of the given string.', l); return m[1] !== undefined ? m[1] : m[0]; },
  can: null, try: null,
};
TF.FUNCS = Object.keys(FN).sort();

// ===================================================================== évaluateur
// ctx = { L, PS, inst: { path, dir, mod, vars }, scope: {}, sens, line }
function flatRef(e) { const steps = []; let x = e; while (x && (x.k === 'get' || x.k === 'idx' || x.k === 'splat')) { steps.unshift(x); x = x.o; } return x && x.k === 'var' ? { root: x.n, steps, node: x } : null; }
function applyStep(ctx, v, st, what) {
  if (isUnk(v)) return UNK;
  if (st.k === 'splat') return v === null ? [] : Array.isArray(v) ? v : [v];
  if (st.k === 'get') {
    if (Array.isArray(v) && v.__splat) return v.map(x => applyStep(ctx, x, st, what));
    if (isObj(v)) { if (Object.prototype.hasOwnProperty.call(v, st.a)) return v[st.a]; if (v.__res) throw new EvalErr('Unsupported attribute', `This object has no argument, nested block, or exported attribute named "${st.a}".`, st.line); throw new EvalErr('Unsupported attribute', `This object does not have an attribute named "${st.a}".`, st.line); }
    if (Array.isArray(v)) throw new EvalErr('Unsupported attribute', `Can't access attributes on a list of objects. Did you mean to access attribute "${st.a}" for a specific element of the list, or across all elements of the list?`, st.line);
    if (v === null) throw new EvalErr('Attempt to get attribute from null value', 'This value is null, so it does not have any attributes.', st.line);
    throw new EvalErr('Unsupported attribute', `Can't access attributes on a primitive-typed value (${typeName(v)}).`, st.line);
  }
  const i = evalE(ctx, st.i);
  if (isUnk(i)) return UNK;
  if (Array.isArray(v)) { const n = toNum(i, st.line); if (n < 0 || n >= v.length) throw new EvalErr('Invalid index', `The given key does not identify an element in this collection value: the given index is greater than or equal to the length of the collection.`, st.line); return v[n]; }
  if (isObj(v)) { const k = String(i); if (!Object.prototype.hasOwnProperty.call(v, k)) throw new EvalErr('Invalid index', `The given key does not identify an element in this collection value.`, st.line); return v[k]; }
  throw new EvalErr('Invalid index', 'This value does not have any indices.', st.line);
}
function evalRef(ctx, r) {
  const { root, steps } = r; const scope = ctx.scope || {};
  if (Object.prototype.hasOwnProperty.call(scope, root)) return walk(ctx, scope[root], steps);
  const PS = ctx.PS, inst = ctx.inst, mod = inst.mod;
  const need = (n, msg) => { if (steps.length < n || steps[n - 1].k !== 'get') throw new EvalErr('Invalid reference', msg, r.node.line); };
  if (root === 'var') { need(1, 'The "var" object cannot be accessed directly. Instead, access one of its attributes.'); const n = steps[0].a; if (!mod.variables[n]) throw new EvalErr('Reference to undeclared input variable', `An input variable with the name "${n}" has not been declared. This variable can be declared with a variable "${n}" {} block.`, r.node.line); if (mod.variables[n].sensitive) ctx.sens = true; return walk(ctx, inst.vars[n], steps.slice(1)); }
  if (root === 'local') { need(1, 'The "local" object cannot be accessed directly. Instead, access one of its attributes.'); const n = steps[0].a; if (!mod.locals[n]) throw new EvalErr('Reference to undeclared local value', `A local value with the name "${n}" has not been declared.`, r.node.line); return walk(ctx, PS ? PS.local(inst, n, ctx) : UNK, steps.slice(1)); }
  if (root === 'count') { { if (!ctx.cnt) throw new EvalErr('Reference to "count" in non-counted context', 'The "count" object can only be used in "module", "resource", and "data" blocks, and only when the "count" argument is set.', r.node.line); } return walk(ctx, { index: ctx.cnt.index }, steps); }
  if (root === 'each') { if (!ctx.each) throw new EvalErr('Reference to "each" in context without for_each', 'The "each" object can be used only in "module" or "resource" blocks, and only when the "for_each" argument is set.', r.node.line); return walk(ctx, ctx.each, steps); }
  if (root === 'path') return walk(ctx, { module: inst.rel || '.', root: '.', cwd: inst.root || inst.dir }, steps);
  if (root === 'terraform') return walk(ctx, { workspace: PS ? PS.ws : 'default' }, steps);
  if (root === 'self') throw new EvalErr('Invalid "self" reference', 'The "self" object is not available in this context. This object can be used only in resource provisioner, connection, and postcondition blocks.', r.node.line);
  if (root === 'module') { need(1, 'The "module" object cannot be accessed directly. Instead, access one of its attributes.'); const n = steps[0].a; if (!mod.modules[n]) throw new EvalErr('Reference to undeclared module', `No module call named "${n}" is declared in ${inst.path ? 'module.' + inst.path : 'the root module'}.`, r.node.line); if (ctx.deps) ctx.deps.add((inst.path ? inst.path + '.' : '') + 'module.' + n); return walk(ctx, PS ? PS.moduleValue(inst, n) : UNK, steps.slice(1)); }
  if (root === 'data') { need(2, 'The "data" object must be followed by two attribute names: the data source type and the resource name.'); const t = steps[0].a, n = steps[1].a; const d = mod.data[t + '.' + n]; if (!d) throw new EvalErr('Reference to undeclared resource', `A data resource "${t}" "${n}" has not been declared in ${inst.path ? inst.path : 'the root module'}.`, r.node.line); if (ctx.deps) ctx.deps.add((inst.path ? inst.path + '.' : '') + 'data.' + t + '.' + n); return walk(ctx, PS ? PS.dataValue(inst, t, n) : UNK, steps.slice(2)); }
  if (/^[a-z0-9]+_[a-z0-9_]+$/.test(root) || mod.resTypes[root]) {
    need(1, 'A reference to a resource type must be followed by at least one attribute access, specifying the resource name.');
    const n = steps[0].a; const rs = mod.resources[root + '.' + n];
    if (!rs) throw new EvalErr('Reference to undeclared resource', `A managed resource "${root}" "${n}" has not been declared in ${inst.path ? inst.path : 'the root module'}.`, r.node.line);
    if (ctx.deps) ctx.deps.add((inst.path ? inst.path + '.' : '') + root + '.' + n);
    { const sch = RT[root]; const st = steps.slice(1).find(x => x.k === 'get'); if (sch && st && ((sch.sensComp || []).includes(st.a) || (sch.args[st.a] && sch.args[st.a].sens))) ctx.sens = true; }
    if (rs.countE || rs.forEachE) { if (steps.length > 1 && steps[1].k === 'get' && !(rs.forEachE && false)) throw new EvalErr('Missing resource instance key', `Because ${root}.${n} has "${rs.countE ? 'count' : 'for_each'}" set, its attributes must be accessed on specific instances.\n\nFor example, to correlate with indices of a referring resource, use:\n    ${root}.${n}[${rs.countE ? 'count.index' : 'each.key'}]`, r.node.line); }
    return walk(ctx, PS ? PS.resourceValue(inst, root, n) : UNK, steps.slice(1));
  }
  throw new EvalErr('Unknown variable', `There is no variable named "${root}".`, r.node.line);
}
function walk(ctx, v, steps) { let splat = false; for (const st of steps) { if (st.k === 'splat') { v = applyStep(ctx, v, st); splat = true; continue; } if (splat && st.k === 'get' && Array.isArray(v)) { v = v.map(x => applyStep(ctx, x, st)); continue; } v = applyStep(ctx, v, st); } return v === undefined ? null : v; }
function evalE(ctx, e) {
  switch (e.k) {
    case 'lit': return e.v;
    case 'paren': return evalE(ctx, e.e);
    case 'tpl': { let s = ''; for (const p of e.parts) { if (typeof p === 'string') { s += p; continue; } const v = evalE(ctx, p); if (isUnk(v)) return UNK; s += toStr(v, e.line); } return s; }
    case 'list': return e.items.map(x => evalE(ctx, x));
    case 'obj': { const o = {}; for (const it of e.items) { const k = it.key.k === 'var' ? it.key.n : evalE(ctx, it.key); if (isUnk(k)) return UNK; o[toStr(k, e.line)] = evalE(ctx, it.val); } return o; }
    case 'var': case 'get': case 'idx': case 'splat': {
      const r = flatRef(e); if (r) return evalRef(ctx, r);
      let base = e; const steps = []; while (base.k === 'get' || base.k === 'idx' || base.k === 'splat') { steps.unshift(base); base = base.o; }
      return walk(ctx, evalE(ctx, base), steps);
    }
    case 'un': { const v = evalE(ctx, e.e); if (isUnk(v)) return UNK; return e.op === '!' ? !toBool(v, e.line) : -toNum(v, e.line); }
    case 'bin': {
      if (e.op === '&&' || e.op === '||') { const a = evalE(ctx, e.l); if (isUnk(a)) return UNK; const ab = toBool(a, e.line); if (e.op === '&&' && !ab) return false; if (e.op === '||' && ab) return true; const b = evalE(ctx, e.r); return isUnk(b) ? UNK : toBool(b, e.line); }
      const a = evalE(ctx, e.l), b = evalE(ctx, e.r); if (isUnk(a) || isUnk(b)) return UNK;
      switch (e.op) { case '==': return eq(a, b); case '!=': return !eq(a, b);
        case '+': return toNum(a, e.line) + toNum(b, e.line); case '-': return toNum(a, e.line) - toNum(b, e.line); case '*': return toNum(a, e.line) * toNum(b, e.line);
        case '/': { const d = toNum(b, e.line); if (d === 0) throw new EvalErr('Operation failed', 'Error during operation: can\'t divide by zero.', e.line); return toNum(a, e.line) / d; } case '%': return toNum(a, e.line) % toNum(b, e.line);
        case '<': return toNum(a, e.line) < toNum(b, e.line); case '>': return toNum(a, e.line) > toNum(b, e.line); case '<=': return toNum(a, e.line) <= toNum(b, e.line); case '>=': return toNum(a, e.line) >= toNum(b, e.line); }
      return null;
    }
    case 'cond': { const c = evalE(ctx, e.c); if (isUnk(c)) return UNK; if (c === null) throw new EvalErr('Null condition', 'The condition value is null. Conditions must either be true or false.', e.line); return toBool(c, e.line) ? evalE(ctx, e.a) : evalE(ctx, e.b); }
    case 'for': {
      const coll = evalE(ctx, e.coll); if (isUnk(coll)) return UNK; if (coll === null) throw new EvalErr('Iteration over null value', 'A null value cannot be used as the collection in a \'for\' expression.', e.line);
      const pairs = Array.isArray(coll) ? coll.map((v, i) => [i, v]) : Object.keys(coll).sort().map(k => [k, coll[k]]);
      const out = e.isObj ? {} : [];
      for (const [k, v] of pairs) {
        const sc = Object.assign({}, ctx.scope || {}); if (e.kv) sc[e.kv] = k; sc[e.vv] = v; const c2 = Object.assign({}, ctx, { scope: sc });
        if (e.cond) { const c = evalE(c2, e.cond); if (isUnk(c)) return UNK; if (!toBool(c, e.line)) continue; }
        if (e.isObj) { const kk = evalE(c2, e.keyE); if (isUnk(kk)) return UNK; const vv = evalE(c2, e.valE); const ks = toStr(kk, e.line); if (e.group) (out[ks] = out[ks] || []).push(vv); else { if (Object.prototype.hasOwnProperty.call(out, ks)) throw new EvalErr('Duplicate object key', `Two different items produced the key "${ks}" in this 'for' expression. If duplicates are expected, use the ellipsis (...) after the value expression to enable grouping by key.`, e.line); out[ks] = vv; } }
        else out.push(evalE(c2, e.valE));
      }
      return out;
    }
    case 'call': {
      if (e.fn === 'try') { for (const a of e.args) { try { const v = evalE(ctx, a); return v; } catch (er) { if (!(er instanceof EvalErr)) throw er; } } throw new EvalErr('Error in function call', 'Call to function "try" failed: no expression succeeded.', e.line); }
      if (e.fn === 'can') { try { const v = evalE(ctx, e.args[0]); return isUnk(v) ? UNK : true; } catch (er) { if (!(er instanceof EvalErr)) throw er; return false; } }
      const f = FN[e.fn];
      if (!f) { const near = TF.FUNCS.find(x => lev(x, e.fn) <= 2); throw new EvalErr('Call to unknown function', `There is no function named "${e.fn}".${near ? ` Did you mean "${near}"?` : ''}`, e.line); }
      let args = e.args.map(a => evalE(ctx, a)); if (e.expand && args.length) { const last = args.pop(); args = args.concat(last || []); }
      if (args.some(isUnk) && !['merge', 'concat', 'coalesce', 'length', 'sensitive', 'nonsensitive', 'tolist', 'toset'].includes(e.fn)) return UNK;
      if (args.some(hasUnk) && ['jsonencode', 'join', 'format'].includes(e.fn)) return UNK;
      if (args.some(isUnk)) return UNK;
      return f(args, e.line, ctx);
    }
  }
  return null;
}
function lev(a, b) { const m = a.length, n = b.length; const d = Array.from({ length: m + 1 }, (_, i) => [i]); for (let j = 1; j <= n; j++) d[0][j] = j; for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; }
TF.lev = lev; TF.evalE = evalE; TF.flatRef = flatRef;
// Adresse textuelle d'une traversée (moved/import/removed : to = module.web["a"].aws_instance.this)
function travAddr(e) {
  const parts = []; let x = e; const st = []; while (x && (x.k === 'get' || x.k === 'idx')) { st.unshift(x); x = x.o; }
  if (!x || x.k !== 'var') return null; let s = x.n;
  for (const p of st) { if (p.k === 'get') s += '.' + p.a; else { if (p.i.k !== 'lit') return null; s += typeof p.i.v === 'number' ? `[${p.i.v}]` : `["${p.i.v}"]`; } }
  parts.push(s); return s;
}
TF.travAddr = travAddr;
// Rendu HCL d'une valeur (plans, état, console)
function hcl(v, ind) {
  ind = ind || ''; if (isUnk(v)) return '(known after apply)'; if (v === null || v === undefined) return 'null';
  if (typeof v === 'string') return v.includes('\n') ? `<<-EOT\n${v.replace(/\n$/, '').split('\n').map(l => ind + '    ' + l).join('\n')}\n${ind}EOT` : JSON.stringify(v);
  if (typeof v !== 'object') return String(v);
  if (Array.isArray(v)) { if (!v.length) return '[]'; return '[\n' + v.map(x => ind + '    ' + hcl(x, ind + '    ') + ',').join('\n') + '\n' + ind + ']'; }
  const ks = Object.keys(v).sort(); if (!ks.length) return '{}'; const w = Math.max(...ks.map(k => JSON.stringify(k).length));
  return '{\n' + ks.map(k => ind + '    ' + pad(JSON.stringify(k), w) + ' = ' + hcl(v[k], ind + '    ')).join('\n') + '\n' + ind + '}';
}
TF.hcl = hcl;

// ===================================================================== fournisseurs : registre, versions, schémas
const REG = {
  'hashicorp/aws': { versions: ['5.98.0', '5.99.1', '5.100.0', '6.0.0', '6.10.0', '6.18.0', '6.24.0', '6.25.0'], latest: '6.25.0' },
  'hashicorp/random': { versions: ['3.6.3', '3.7.1', '3.7.2'], latest: '3.7.2' },
  'hashicorp/local': { versions: ['2.5.2', '2.5.3'], latest: '2.5.3' },
};
TF.REG = REG;
const vparse = v => String(v).split('.').map(Number).concat([0, 0, 0]).slice(0, 3);
const vcmp = (a, b) => { const x = vparse(a), y = vparse(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
function vmatch(v, cons) {
  if (!cons) return true;
  return String(cons).split(',').map(s => s.trim()).filter(Boolean).every(c => {
    const m = /^(~>|>=|<=|!=|>|<|=)?\s*v?(\d+(?:\.\d+){0,2})$/.exec(c); if (!m) return false; const op = m[1] || '=', w = m[2];
    const d = vcmp(v, w);
    if (op === '=') return d === 0; if (op === '!=') return d !== 0; if (op === '>') return d > 0; if (op === '<') return d < 0; if (op === '>=') return d >= 0; if (op === '<=') return d <= 0;
    const parts = w.split('.').map(Number); if (d < 0) return false;
    const x = vparse(v); if (parts.length === 1) return true; if (parts.length === 2) return x[0] === parts[0]; return x[0] === parts[0] && x[1] === parts[1];
  });
}
TF.vmatch = vmatch; TF.vcmp = vcmp;
const validCons = c => String(c).split(',').every(s => /^\s*(~>|>=|<=|!=|>|<|=)?\s*v?\d+(\.\d+){0,2}\s*$/.test(s));
TF.validCons = validCons;

const A = (t, o) => Object.assign({ t }, o || {});
const TAGS = { tags: A('map') };
const AZS = ['eu-west-3a', 'eu-west-3b', 'eu-west-3c'];
const AMIS = {
  'ami-0c1f3a9e7d42b5168': { name: 'al2023-ami-2023.9.20261201.0-kernel-6.12-x86_64', owner: 'amazon', date: '2026-12-02', tokens: 'required' },
  'ami-07e2b8d4a1c95f630': { name: 'al2023-ami-2023.7.20250610.0-kernel-6.1-x86_64', owner: 'amazon', date: '2025-06-12', tokens: 'required' },
  'ami-0f9d1c3b6e8a72d45': { name: 'debian-13-amd64-20261110-2291', owner: '136693071363', date: '2026-11-10', tokens: 'optional' },
};
TF.AMIS = AMIS; TF.AZS = AZS;
const ITYPES = { 't3.micro': [2, 1], 't3.small': [2, 2], 't3.medium': [2, 4], 't3.large': [2, 8], 'm7i.large': [2, 8], 'm7i.xlarge': [4, 16], 'c7i.large': [2, 4] };
TF.ITYPES = ITYPES;
const DBCLASSES = ['db.t4g.micro', 'db.t4g.small', 'db.t4g.medium', 'db.m7g.large'];
class CloudErr extends Error { constructor(msg) { super(msg); this.cloud = true; } }
TF.CloudErr = CloudErr;
const reqId = L => hex('req' + (L.cloud.n || 0) + (L.clock || 0), 16).toUpperCase();
const awsErr = (L, op, svc, api, code, status, msg) => new CloudErr(`${op}: operation error ${svc}: ${api}, https response error StatusCode: ${status}, RequestID: ${svc === 'S3' ? reqId(L) : uuid('r' + L.cloud.n + api)}, ${code}: ${msg || ''}`);
const cid = (L, pre, n) => { L.cloud.n = (L.cloud.n || 0) + 1; return pre + '-0' + hex(L.seed + ':' + pre + ':' + L.cloud.n, n || 16); };
const arn = (svc, res, region) => `arn:aws:${svc}:${region === '' ? '' : (region || 'eu-west-3')}:${svc === 's3' ? '' : TF.ACCOUNT}:${res}`;
const C = L => L.cloud.r;
const byType = (L, t) => (C(L)[t] = C(L)[t] || {});

const RT = {
  aws_vpc: { prov: 'aws', label: 'VPC', args: { cidr_block: A('s', { req: 1, fn: 1 }), enable_dns_hostnames: A('b', { def: false }), enable_dns_support: A('b', { def: true }), instance_tenancy: A('s', { def: 'default', fn: 1 }), ...TAGS },
    comp: ['id', 'arn', 'owner_id', 'main_route_table_id', 'default_security_group_id', 'default_network_acl_id'], imp: 'id',
    create(L, a) { const c = parseCidr(a.cidr_block); if (!c || c.bits < 16 || c.bits > 28) throw awsErr(L, 'creating EC2 VPC', 'EC2', 'CreateVpc', 'InvalidVpc.Range', 400, `The CIDR '${a.cidr_block}' is invalid.`); const id = cid(L, 'vpc', 16); return { id, arn: arn('ec2', 'vpc/' + id), owner_id: TF.ACCOUNT, main_route_table_id: cid(L, 'rtb', 16), default_security_group_id: cid(L, 'sg', 16), default_network_acl_id: cid(L, 'acl', 16) }; },
    del(L, o) { const deps = Object.values(byType(L, 'aws_subnet')).filter(s => s.vpc_id === o.id).concat(Object.values(byType(L, 'aws_security_group')).filter(s => s.vpc_id === o.id)); if (deps.length) throw awsErr(L, `deleting EC2 VPC (${o.id})`, 'EC2', 'DeleteVpc', 'DependencyViolation', 400, `The vpc '${o.id}' has dependencies and cannot be deleted.`); } },
  aws_subnet: { prov: 'aws', label: 'Sous-réseau', args: { vpc_id: A('s', { req: 1, fn: 1 }), cidr_block: A('s', { req: 1, fn: 1 }), availability_zone: A('s', { oc: 1, fn: 1 }), map_public_ip_on_launch: A('b', { def: false }), ...TAGS },
    comp: ['id', 'arn', 'owner_id', 'availability_zone_id'], imp: 'id',
    create(L, a) {
      const vpc = byType(L, 'aws_vpc')[a.vpc_id]; if (!vpc) throw awsErr(L, 'creating EC2 Subnet', 'EC2', 'CreateSubnet', 'InvalidVpcID.NotFound', 400, `The vpc ID '${a.vpc_id}' does not exist`);
      if (!TF.cidr.within(a.cidr_block, vpc.cidr_block)) throw awsErr(L, 'creating EC2 Subnet', 'EC2', 'CreateSubnet', 'InvalidSubnet.Range', 400, `The CIDR '${a.cidr_block}' is invalid.`);
      const clash = Object.values(byType(L, 'aws_subnet')).find(s => s.vpc_id === a.vpc_id && TF.cidr.overlap(s.cidr_block, a.cidr_block)); if (clash) throw awsErr(L, 'creating EC2 Subnet', 'EC2', 'CreateSubnet', 'InvalidSubnet.Conflict', 400, `The CIDR '${a.cidr_block}' conflicts with another subnet`);
      const az = a.availability_zone || AZS[0]; if (!AZS.includes(az)) throw awsErr(L, 'creating EC2 Subnet', 'EC2', 'CreateSubnet', 'InvalidParameterValue', 400, `Value (${az}) for parameter availabilityZone is invalid. Subnets can currently only be created in the following availability zones: eu-west-3a, eu-west-3b, eu-west-3c.`);
      const id = cid(L, 'subnet', 16); return { id, arn: arn('ec2', 'subnet/' + id), owner_id: TF.ACCOUNT, availability_zone: az, availability_zone_id: 'euw3-az' + (AZS.indexOf(az) + 1) };
    },
    del(L, o) { if (Object.values(byType(L, 'aws_instance')).some(i => i.subnet_id === o.id)) throw awsErr(L, `deleting EC2 Subnet (${o.id})`, 'EC2', 'DeleteSubnet', 'DependencyViolation', 400, `The subnet '${o.id}' has dependencies and cannot be deleted.`); } },
  aws_security_group: { prov: 'aws', label: 'Groupe de sécurité', args: { name: A('s', { oc: 1, fn: 1 }), description: A('s', { def: 'Managed by Terraform', fn: 1 }), vpc_id: A('s', { oc: 1, fn: 1 }), revoke_rules_on_delete: A('b', { def: false }), ...TAGS },
    comp: ['id', 'arn', 'owner_id'], imp: 'id',
    create(L, a) { const vpc = a.vpc_id || Object.keys(byType(L, 'aws_vpc'))[0]; const name = a.name || ('terraform-' + hex('sg' + L.cloud.n, 26)); if (Object.values(byType(L, 'aws_security_group')).some(s => s.name === name && s.vpc_id === vpc)) throw awsErr(L, `creating Security Group (${name})`, 'EC2', 'CreateSecurityGroup', 'InvalidGroup.Duplicate', 400, `The security group '${name}' already exists for VPC '${vpc}'`); const id = cid(L, 'sg', 16); return { id, name, vpc_id: vpc, arn: arn('ec2', 'security-group/' + id), owner_id: TF.ACCOUNT }; },
    del(L, o) { if (Object.values(byType(L, 'aws_instance')).some(i => (i.vpc_security_group_ids || []).includes(o.id))) throw awsErr(L, `deleting Security Group (${o.id})`, 'EC2', 'DeleteSecurityGroup', 'DependencyViolation', 400, 'resource has a dependent object'); for (const t of ['aws_vpc_security_group_ingress_rule', 'aws_vpc_security_group_egress_rule']) for (const [k, r] of Object.entries(byType(L, t))) if (r.security_group_id === o.id) delete byType(L, t)[k]; } },
  aws_vpc_security_group_ingress_rule: { prov: 'aws', label: 'Règle entrante', args: { security_group_id: A('s', { req: 1, fn: 1 }), ip_protocol: A('s', { req: 1 }), cidr_ipv4: A('s'), cidr_ipv6: A('s'), from_port: A('n'), to_port: A('n'), referenced_security_group_id: A('s'), description: A('s'), ...TAGS },
    comp: ['id', 'arn', 'security_group_rule_id'], imp: 'id', create(L, a) { return sgRule(L, a, 'ingress'); } },
  aws_vpc_security_group_egress_rule: { prov: 'aws', label: 'Règle sortante', args: { security_group_id: A('s', { req: 1, fn: 1 }), ip_protocol: A('s', { req: 1 }), cidr_ipv4: A('s'), cidr_ipv6: A('s'), from_port: A('n'), to_port: A('n'), referenced_security_group_id: A('s'), description: A('s'), ...TAGS },
    comp: ['id', 'arn', 'security_group_rule_id'], imp: 'id', create(L, a) { return sgRule(L, a, 'egress'); } },
  aws_instance: { prov: 'aws', label: 'Instance EC2', args: { ami: A('s', { req: 1, fn: 1 }), instance_type: A('s', { req: 1 }), subnet_id: A('s', { oc: 1, fn: 1 }), vpc_security_group_ids: A('set', { oc: 1 }), associate_public_ip_address: A('b', { oc: 1, fn: 1 }), key_name: A('s', { oc: 1, fn: 1 }), monitoring: A('b', { def: false }), disable_api_termination: A('b', { def: false }), ...TAGS },
    blocks: { metadata_options: { max1: 1, oc: 1, args: { http_endpoint: A('s', { oc: 1 }), http_tokens: A('s', { oc: 1 }), http_put_response_hop_limit: A('n', { oc: 1 }) } }, root_block_device: { max1: 1, oc: 1, args: { volume_size: A('n', { oc: 1 }), volume_type: A('s', { oc: 1 }), encrypted: A('b', { oc: 1, fn: 1 }) } } },
    comp: ['id', 'arn', 'private_ip', 'public_ip', 'instance_state', 'primary_network_interface_id'], imp: 'id',
    create(L, a) {
      const ami = AMIS[a.ami]; if (!ami) throw awsErr(L, 'creating EC2 Instance', 'EC2', 'RunInstances', 'InvalidAMIID.NotFound', 400, `The image id '[${a.ami}]' does not exist`);
      if (!ITYPES[a.instance_type]) throw awsErr(L, 'creating EC2 Instance', 'EC2', 'RunInstances', 'InvalidParameterValue', 400, `Invalid value '${a.instance_type}' for InstanceType.`);
      const subs = byType(L, 'aws_subnet'); const sid = a.subnet_id || Object.keys(subs)[0]; const sub = subs[sid]; if (a.subnet_id && !sub) throw awsErr(L, 'creating EC2 Instance', 'EC2', 'RunInstances', 'InvalidSubnetID.NotFound', 400, `The subnet ID '${a.subnet_id}' does not exist`);
      for (const g of a.vpc_security_group_ids || []) if (!byType(L, 'aws_security_group')[g]) throw awsErr(L, 'creating EC2 Instance', 'EC2', 'RunInstances', 'InvalidGroup.NotFound', 400, `The security group '${g}' does not exist in VPC '${sub ? sub.vpc_id : ''}'`);
      const c = sub ? parseCidr(sub.cidr_block) : parseCidr('172.31.0.0/20'); L.cloud.ipn = (L.cloud.ipn || 10) + 7; const id = cid(L, 'i', 16);
      const pub = a.associate_public_ip_address != null ? a.associate_public_ip_address : !!(sub && sub.map_public_ip_on_launch);
      const md = (a.metadata_options && a.metadata_options[0]) || {}; const rb = (a.root_block_device && a.root_block_device[0]) || {};
      return { id, arn: arn('ec2', 'instance/' + id), subnet_id: sid || null, vpc_security_group_ids: a.vpc_security_group_ids && a.vpc_security_group_ids.length ? a.vpc_security_group_ids : (sub ? [Object.values(byType(L, 'aws_vpc'))[0] ? Object.values(byType(L, 'aws_vpc')).find(v => v.id === sub.vpc_id).default_security_group_id : ''] : []), associate_public_ip_address: pub, key_name: a.key_name || '', private_ip: nToIp(c.base + L.cloud.ipn), public_ip: pub ? `15.237.${(L.cloud.n * 37) % 250}.${(L.cloud.n * 91) % 250}` : '', instance_state: 'running', primary_network_interface_id: cid(L, 'eni', 16),
        metadata_options: [{ http_endpoint: md.http_endpoint || 'enabled', http_tokens: md.http_tokens || ami.tokens, http_put_response_hop_limit: md.http_put_response_hop_limit || (ami.tokens === 'required' ? 2 : 1) }],
        root_block_device: [{ volume_size: rb.volume_size || 8, volume_type: rb.volume_type || 'gp3', encrypted: rb.encrypted != null ? rb.encrypted : false }] };
    },
    del(L, o) { if (o.disable_api_termination) throw awsErr(L, `terminating EC2 Instance (${o.id})`, 'EC2', 'TerminateInstances', 'OperationNotPermitted', 400, `The instance '${o.id}' may not be terminated. Modify its 'disableApiTermination' instance attribute and try again.`); } },
  aws_s3_bucket: { prov: 'aws', label: 'Compartiment S3', args: { bucket: A('s', { oc: 1, fn: 1 }), force_destroy: A('b', { def: false }), object_lock_enabled: A('b', { oc: 1, fn: 1 }), ...TAGS },
    comp: ['id', 'arn', 'bucket_domain_name', 'bucket_regional_domain_name', 'hosted_zone_id', 'region'], imp: 'bucket',
    check(a) { const b = a.bucket; if (typeof b !== 'string') return null; if (b.length < 3 || b.length > 63) return `validating S3 Bucket (${b}) name: length must be between 3 and 63 characters: "${b}"`; if (!/^[a-z0-9.-]+$/.test(b)) return `validating S3 Bucket (${b}) name: only lowercase alphanumeric characters and hyphens allowed in "${b}"`; if (!/^[a-z0-9]/.test(b) || !/[a-z0-9]$/.test(b)) return `validating S3 Bucket (${b}) name: must begin and end with a letter or number: "${b}"`; return null; },
    create(L, a) { const b = a.bucket || ('terraform-' + hex('bk' + L.cloud.n, 26)); L.cloud.n++; if (byType(L, 'aws_s3_bucket')[b]) throw awsErr(L, `creating S3 Bucket (${b})`, 'S3', 'CreateBucket', 'BucketAlreadyOwnedByYou', 409, ''); if (/^(aurora-sport|test|backup|logs)$/.test(b)) throw awsErr(L, `creating S3 Bucket (${b})`, 'S3', 'CreateBucket', 'BucketAlreadyExists', 409, ''); return { id: b, bucket: b, arn: `arn:aws:s3:::${b}`, bucket_domain_name: `${b}.s3.amazonaws.com`, bucket_regional_domain_name: `${b}.s3.eu-west-3.amazonaws.com`, hosted_zone_id: 'Z3R1K369G5AVDG', region: 'eu-west-3', object_lock_enabled: !!a.object_lock_enabled }; },
    del(L, o) { const objs = (L.s3[o.id] && Object.keys(L.s3[o.id].obj || {}).length) || 0; if (objs && !o.force_destroy) throw awsErr(L, `deleting S3 Bucket (${o.id})`, 'S3', 'DeleteBucket', 'BucketNotEmpty', 409, 'The bucket you tried to delete is not empty. You must delete all versions in the bucket.'); delete L.s3[o.id]; for (const t of ['aws_s3_bucket_versioning', 'aws_s3_bucket_public_access_block', 'aws_s3_bucket_server_side_encryption_configuration']) delete byType(L, t)[o.id]; } },
  aws_s3_bucket_versioning: { prov: 'aws', label: 'Versionnement S3', args: { bucket: A('s', { req: 1, fn: 1 }), expected_bucket_owner: A('s', { fn: 1 }) }, notags: 1,
    blocks: { versioning_configuration: { max1: 1, req: 1, args: { status: A('s', { req: 1 }), mfa_delete: A('s', { oc: 1 }) } } }, comp: ['id'], imp: 'bucket',
    create(L, a) { s3Need(L, a.bucket, 'PutBucketVersioning', 'creating S3 Bucket Versioning'); const st = a.versioning_configuration[0].status; if (!['Enabled', 'Suspended', 'Disabled'].includes(st)) throw awsErr(L, `creating S3 Bucket (${a.bucket}) Versioning`, 'S3', 'PutBucketVersioning', 'MalformedXML', 400, 'The XML you provided was not well-formed or did not validate against our published schema'); bucketMeta(L, a.bucket).versioning = st; return { id: a.bucket, versioning_configuration: [{ status: st, mfa_delete: a.versioning_configuration[0].mfa_delete || '' }] }; },
    update(L, a) { bucketMeta(L, a.bucket).versioning = a.versioning_configuration[0].status; }, del(L, o) { if (L.s3[o.bucket]) L.s3[o.bucket].versioning = 'Suspended'; } },
  aws_s3_bucket_public_access_block: { prov: 'aws', label: 'Blocage de l\'accès public', args: { bucket: A('s', { req: 1, fn: 1 }), block_public_acls: A('b', { def: false }), block_public_policy: A('b', { def: false }), ignore_public_acls: A('b', { def: false }), restrict_public_buckets: A('b', { def: false }) }, notags: 1, comp: ['id'], imp: 'bucket',
    create(L, a) { s3Need(L, a.bucket, 'PutPublicAccessBlock', 'creating S3 Bucket Public Access Block'); return { id: a.bucket }; } },
  aws_s3_bucket_server_side_encryption_configuration: { prov: 'aws', label: 'Chiffrement S3', args: { bucket: A('s', { req: 1, fn: 1 }) }, notags: 1,
    blocks: { rule: { req: 1, args: { bucket_key_enabled: A('b', { oc: 1 }) }, blocks: { apply_server_side_encryption_by_default: { max1: 1, args: { sse_algorithm: A('s', { req: 1 }), kms_master_key_id: A('s') } } } } }, comp: ['id'], imp: 'bucket',
    create(L, a) { s3Need(L, a.bucket, 'PutBucketEncryption', 'creating S3 Bucket Server-side Encryption Configuration'); return { id: a.bucket }; } },
  aws_db_instance: { prov: 'aws', label: 'Base RDS', args: { identifier: A('s', { oc: 1, fn: 1 }), engine: A('s', { req: 1, fn: 1 }), engine_version: A('s', { oc: 1 }), instance_class: A('s', { req: 1 }), allocated_storage: A('n', { oc: 1 }), storage_encrypted: A('b', { def: false, fn: 1 }), username: A('s', { oc: 1, fn: 1 }), password: A('s', { sens: 1 }), db_name: A('s', { oc: 1, fn: 1 }), db_subnet_group_name: A('s', { oc: 1, fn: 1 }), vpc_security_group_ids: A('set', { oc: 1 }), multi_az: A('b', { oc: 1 }), backup_retention_period: A('n', { oc: 1 }), skip_final_snapshot: A('b', { def: false }), final_snapshot_identifier: A('s'), deletion_protection: A('b', { def: false }), publicly_accessible: A('b', { def: false }), apply_immediately: A('b', { def: false }), ...TAGS },
    comp: ['id', 'arn', 'address', 'endpoint', 'port', 'resource_id', 'status'], imp: 'identifier',
    create(L, a) { const idf = a.identifier || ('terraform-' + hex('db' + L.cloud.n, 26)); if (Object.values(byType(L, 'aws_db_instance')).some(d => d.identifier === idf)) throw awsErr(L, `creating RDS DB Instance (${idf})`, 'RDS', 'CreateDBInstance', 'DBInstanceAlreadyExists', 400, 'DB instance already exists'); if (!DBCLASSES.includes(a.instance_class)) throw awsErr(L, `creating RDS DB Instance (${idf})`, 'RDS', 'CreateDBInstance', 'InvalidParameterCombination', 400, `RDS does not support creating a DB instance with the following combination: DBInstanceClass=${a.instance_class}, Engine=${a.engine}.`); if (!a.password) throw awsErr(L, `creating RDS DB Instance (${idf})`, 'RDS', 'CreateDBInstance', 'InvalidParameterValue', 400, 'The parameter MasterUserPassword must be provided and must not be blank.');
      const rid = 'db-' + hex('rid' + idf + L.seed, 26).toUpperCase(); return { id: rid, resource_id: rid, identifier: idf, arn: `arn:aws:rds:eu-west-3:${TF.ACCOUNT}:db:${idf}`, address: `${idf}.c9akciq32.eu-west-3.rds.amazonaws.com`, endpoint: `${idf}.c9akciq32.eu-west-3.rds.amazonaws.com:5432`, port: 5432, status: 'available', engine_version: a.engine_version || '17.6', allocated_storage: a.allocated_storage || 20, username: a.username || 'postgres', db_name: a.db_name || '', db_subnet_group_name: a.db_subnet_group_name || 'default', vpc_security_group_ids: a.vpc_security_group_ids || [], multi_az: !!a.multi_az, backup_retention_period: a.backup_retention_period != null ? a.backup_retention_period : 1 }; },
    del(L, o) { if (o.deletion_protection) throw awsErr(L, `deleting RDS DB Instance (${o.identifier})`, 'RDS', 'DeleteDBInstance', 'InvalidParameterCombination', 400, 'Cannot delete protected DB Instance, please disable deletion protection and try again.'); if (!o.skip_final_snapshot && !o.final_snapshot_identifier) throw new CloudErr(`deleting RDS DB Instance (${o.identifier}): final_snapshot_identifier is required when skip_final_snapshot is false`); } },
  random_password: { prov: 'random', label: 'Mot de passe aléatoire', notags: 1, args: { length: A('n', { req: 1, fn: 1 }), special: A('b', { def: true, fn: 1 }), override_special: A('s', { fn: 1 }), min_numeric: A('n', { def: 0, fn: 1 }) }, comp: ['id', 'result', 'bcrypt_hash'], sensComp: ['result', 'bcrypt_hash'], imp: 'result', local: 1,
    create(L, a) { const al = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789' + (a.special ? (a.override_special || '!#$%&*()-_=+[]{}<>:?') : ''); const h = hex('pw' + L.seed + L.cloud.n++, a.length * 2); let r = ''; for (let i = 0; i < a.length; i++) r += al[parseInt(h.slice(i * 2, i * 2 + 2), 16) % al.length]; return { id: 'none', result: r, bcrypt_hash: '$2a$10$' + hex('bc' + r, 53) }; } },
  random_id: { prov: 'random', label: 'Identifiant aléatoire', notags: 1, args: { byte_length: A('n', { req: 1, fn: 1 }), prefix: A('s', { fn: 1 }) }, comp: ['id', 'hex', 'dec', 'b64_url', 'b64_std'], imp: 'b64_url', local: 1,
    create(L, a) { const hx = hex('rid' + L.seed + L.cloud.n++, a.byte_length * 2); return { id: b64(hx).slice(0, Math.ceil(a.byte_length * 4 / 3)).replace(/\+/g, '-').replace(/\//g, '_'), hex: (a.prefix || '') + hx, dec: (a.prefix || '') + String(parseInt(hx.slice(0, 12), 16)), b64_url: (a.prefix || '') + b64(hx).slice(0, Math.ceil(a.byte_length * 4 / 3)).replace(/\+/g, '-').replace(/\//g, '_'), b64_std: (a.prefix || '') + b64(hx).slice(0, Math.ceil(a.byte_length * 4 / 3)) }; } },
};
for (const t of Object.keys(RT)) if (RT[t].prov === 'aws') { RT[t].args.region = A('s', { oc: 1, fn: 1 }); RT[t].comp = RT[t].comp.filter(c => c !== 'region'); }
function sgRule(L, a, dir) {
  const api = dir === 'ingress' ? 'AuthorizeSecurityGroupIngress' : 'AuthorizeSecurityGroupEgress';
  if (!byType(L, 'aws_security_group')[a.security_group_id]) throw awsErr(L, `authorizing Security Group (${a.security_group_id}) Rule (${dir})`, 'EC2', api, 'InvalidGroup.NotFound', 400, `The security group '${a.security_group_id}' does not exist`);
  if (!['tcp', 'udp', 'icmp', '-1', 'all'].includes(String(a.ip_protocol))) throw awsErr(L, `authorizing Security Group (${a.security_group_id}) Rule (${dir})`, 'EC2', api, 'InvalidParameterValue', 400, `Invalid value '${a.ip_protocol}' for IP protocol. Unknown protocol.`);
  if (a.ip_protocol !== '-1' && a.ip_protocol !== 'all' && (a.from_port == null || a.to_port == null)) throw awsErr(L, `authorizing Security Group (${a.security_group_id}) Rule (${dir})`, 'EC2', api, 'InvalidParameterValue', 400, 'Invalid value for portRange. Must specify both from and to ports with TCP/UDP.');
  if (!a.cidr_ipv4 && !a.cidr_ipv6 && !a.referenced_security_group_id) throw awsErr(L, `authorizing Security Group (${a.security_group_id}) Rule (${dir})`, 'EC2', api, 'MissingParameter', 400, 'Either cidr_ipv4, cidr_ipv6, prefix_list_id or referenced_security_group_id must be specified.');
  const dup = Object.values(byType(L, 'aws_vpc_security_group_' + dir + '_rule')).find(r => r.security_group_id === a.security_group_id && r.ip_protocol === a.ip_protocol && r.from_port === a.from_port && r.to_port === a.to_port && (r.cidr_ipv4 || null) === (a.cidr_ipv4 || null));
  if (dup) throw awsErr(L, `authorizing Security Group (${a.security_group_id}) Rule (${dir})`, 'EC2', api, 'InvalidPermission.Duplicate', 400, `the specified rule "peer: ${a.cidr_ipv4}, TCP, from port: ${a.from_port}, to port: ${a.to_port}, ALLOW" already exists`);
  const id = cid(L, 'sgr', 16); return { id, security_group_rule_id: id, arn: arn('ec2', 'security-group-rule/' + id) };
}
function s3Need(L, b, api, op) { if (!byType(L, 'aws_s3_bucket')[b]) throw awsErr(L, `${op} (${b})`, 'S3', api, 'NoSuchBucket', 404, 'The specified bucket does not exist'); }
function bucketMeta(L, b) { L.s3[b] = L.s3[b] || { versioning: 'Disabled', obj: {} }; return L.s3[b]; }
TF.RT = RT; TF.bucketMeta = bucketMeta;
const DT = {
  aws_availability_zones: { prov: 'aws', args: { state: A('s') }, comp: ['id', 'names', 'zone_ids'], read: () => ({ id: 'eu-west-3', names: AZS.slice(), zone_ids: ['euw3-az1', 'euw3-az2', 'euw3-az3'] }) },
  aws_caller_identity: { prov: 'aws', args: {}, comp: ['id', 'account_id', 'arn', 'user_id'], read: () => ({ id: TF.ACCOUNT, account_id: TF.ACCOUNT, arn: `arn:aws:sts::${TF.ACCOUNT}:assumed-role/AuroraInfraAdmin/quentin`, user_id: 'AROAWE4ZK7Q3TB5XN2LM7:quentin' }) },
  aws_ami: { prov: 'aws', args: { most_recent: A('b'), owners: A('list') }, blocks: { filter: { args: { name: A('s', { req: 1 }), values: A('list', { req: 1 }) } } }, comp: ['id', 'name', 'creation_date', 'image_id'],
    read(a) { const glob = s => new RegExp('^' + String(s).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$'); let ids = Object.keys(AMIS).filter(id => { const m = AMIS[id]; if (a.owners && a.owners.length && !a.owners.includes(m.owner)) return false; return (a.filter || []).every(f => f.name !== 'name' || (f.values || []).some(v => glob(v).test(m.name))); }); if (!ids.length) throw new CloudErr('Your query returned no results. Please change your search criteria and try again.'); if (ids.length > 1 && !a.most_recent) throw new CloudErr('Your query returned more than one result. Please try a more specific search criteria, or set `most_recent` attribute to true.'); ids.sort((x, y) => AMIS[y].date.localeCompare(AMIS[x].date)); const id = ids[0]; return { id, image_id: id, name: AMIS[id].name, creation_date: AMIS[id].date + 'T10:12:44.000Z' }; } },
};
TF.DT = DT;
TF.provOf = t => t.split('_')[0];

// ===================================================================== configuration : chargement d'un module (répertoire de *.tf)
const TOP = ['terraform', 'provider', 'variable', 'locals', 'output', 'resource', 'data', 'module', 'moved', 'import', 'removed', 'check'];
const META = ['count', 'for_each', 'provider', 'depends_on'];
const D = (sev, sum, det, file, line, where, extra) => Object.assign({ sev, sum, det, file, line, where }, extra || {});
TF.D = D;
const lit = e => e && e.k === 'lit' ? e.v : undefined;
function attrsOf(body) { const o = {}; for (const it of body) if (it.type === 'attr') o[it.name] = it; return o; }
function blocksOf(body) { const o = {}; for (const it of body) if (it.type === 'block') (o[it.btype] = o[it.btype] || []).push(it); return o; }
function loadModule(L, dir) {
  const mod = { dir, files: {}, diags: [], terraform: { required_providers: {}, backend: null }, providers: {}, variables: {}, locals: {}, outputs: {}, resources: {}, resTypes: {}, data: {}, modules: {}, moved: [], imports: [], removed: [], checks: [], order: [] };
  const names = FS.ls(L, dir).filter(n => /\.tf$/.test(n) && FS.isFile(L, dir + '/' + n));
  mod.tfFiles = names;
  for (const f of names) {
    const src = FS.read(L, dir + '/' + f); mod.files[f] = src; let body;
    try { body = parseHcl(src, f); } catch (e) { if (e instanceof HclErr) { mod.diags.push(D('error', e.sum, e.det, f, e.line, null, { dir })); continue; } throw e; }
    for (const b of body) {
      const where = `${b.btype}${b.labels ? b.labels.map(l => ` "${l}"`).join('') : ''}`;
      if (b.type === 'attr') { mod.diags.push(D('error', 'Unsupported argument', `An argument named "${b.name}" is not expected here.`, f, b.line, null, { dir })); continue; }
      if (!TOP.includes(b.btype)) { const near = TOP.find(x => lev(x, b.btype) <= 2); mod.diags.push(D('error', 'Unsupported block type', `Blocks of type "${b.btype}" are not expected here.${near ? ` Did you mean "${near}"?` : ''}`, f, b.line, null, { dir })); continue; }
      const nl = { resource: 2, data: 2, provider: 1, variable: 1, output: 1, module: 1, check: 1 }[b.btype];
      if (nl != null && b.labels.length !== nl) { const nm = { resource: 'Missing name for resource', data: 'Missing name for data source', provider: 'Missing name for provider', variable: 'Missing name for variable', output: 'Missing name for output', module: 'Missing name for module', check: 'Missing name for check' }[b.btype]; mod.diags.push(D('error', b.labels.length > nl ? `Extraneous label for ${b.btype}` : nm, b.labels.length > nl ? `Only ${nl} labels (${b.btype === 'resource' || b.btype === 'data' ? 'type, name' : 'name'}) are expected for ${b.btype} blocks.` : `All ${b.btype} blocks must have ${nl} label${nl > 1 ? 's' : ''} (${b.btype === 'resource' || b.btype === 'data' ? 'type, name' : 'name'}).`, f, b.line, null, { dir })); continue; }
      if (b.labels && b.labels.some(l => !/^[A-Za-z_][A-Za-z0-9_-]*$/.test(l))) { mod.diags.push(D('error', 'Invalid resource name', 'A name must start with a letter or underscore and may contain only letters, digits, underscores, and dashes.', f, b.line, null, { dir })); continue; }
      const A1 = attrsOf(b.body), B1 = blocksOf(b.body);
      const base = { block: b, file: f, line: b.line, end: b.end, where, dir };
      switch (b.btype) {
        case 'terraform': {
          if (A1.required_version) mod.terraform.required_version = Object.assign({ v: lit(A1.required_version.expr) }, base);
          for (const rp of B1.required_providers || []) for (const it of rp.body) { if (it.type !== 'attr') continue; let src = null, ver = null; if (it.expr.k === 'obj') for (const kv of it.expr.items) { const k = lit(kv.key); if (k === 'source') src = lit(kv.val); if (k === 'version') ver = lit(kv.val); } else if (it.expr.k === 'lit') ver = it.expr.v; mod.terraform.required_providers[it.name] = { source: src || ('hashicorp/' + it.name), version: ver, line: it.line, file: f }; }
          for (const bk of B1.backend || []) { const cfg = {}; for (const it of bk.body) if (it.type === 'attr') { const v = lit(it.expr); if (v === undefined) mod.diags.push(D('error', 'Variables not allowed', 'Variables may not be used here.', f, it.line, null, { dir })); else cfg[it.name] = v; } mod.terraform.backend = Object.assign({ type: bk.labels[0], cfg }, base, { line: bk.line }); }
          break;
        }
        case 'provider': { const k = b.labels[0] + (A1.alias ? '.' + lit(A1.alias.expr) : ''); mod.providers[k] = Object.assign({ name: b.labels[0], attrs: A1, blocks: B1 }, base); break; }
        case 'variable': {
          const n = b.labels[0]; if (mod.variables[n]) { mod.diags.push(D('error', 'Duplicate variable declaration', `A variable named "${n}" was already declared at ${mod.variables[n].file}:${mod.variables[n].line},1-${13 + n.length}. Variable names must be unique within a module.`, f, b.line, null, { dir })); break; }
          if (['source', 'version', 'providers', 'count', 'for_each', 'lifecycle', 'depends_on', 'locals'].includes(n)) { mod.diags.push(D('error', 'Invalid variable name', 'The variable name "' + n + '" is reserved due to its special meaning inside module blocks.', f, b.line, null, { dir })); break; }
          for (const k of Object.keys(A1)) if (!['default', 'type', 'description', 'sensitive', 'nullable', 'ephemeral'].includes(k)) mod.diags.push(D('error', 'Unsupported argument', `An argument named "${k}" is not expected here.`, f, A1[k].line, `variable "${n}"`, { dir }));
          mod.variables[n] = Object.assign({ name: n, typeE: A1.type ? A1.type.expr : null, defaultE: A1.default ? A1.default.expr : null, hasDefault: !!A1.default, desc: A1.description ? lit(A1.description.expr) : null, sensitive: A1.sensitive ? lit(A1.sensitive.expr) === true : false, validations: (B1.validation || []).map(v => { const va = attrsOf(v.body); return { condE: va.condition && va.condition.expr, msgE: va.error_message && va.error_message.expr, line: v.line, cline: va.condition ? va.condition.line : v.line }; }) }, base);
          break;
        }
        case 'locals': for (const it of b.body) { if (it.type !== 'attr') continue; if (mod.locals[it.name]) mod.diags.push(D('error', 'Duplicate local value definition', `A local value named "${it.name}" was already defined at ${mod.locals[it.name].file}:${mod.locals[it.name].line}. Local value names must be unique within a module.`, f, it.line, null, { dir })); mod.locals[it.name] = { expr: it.expr, line: it.line, file: f }; } break;
        case 'output': { const n = b.labels[0]; if (!A1.value) mod.diags.push(D('error', 'Missing required argument', 'The argument "value" is required, but no definition was found.', f, b.line, `output "${n}"`, { dir })); for (const k of Object.keys(A1)) if (!['value', 'description', 'sensitive', 'depends_on', 'ephemeral'].includes(k)) mod.diags.push(D('error', 'Unsupported argument', `An argument named "${k}" is not expected here.`, f, A1[k].line, `output "${n}"`, { dir })); mod.outputs[n] = Object.assign({ name: n, valueE: A1.value && A1.value.expr, sensitive: A1.sensitive ? lit(A1.sensitive.expr) === true : false, desc: A1.description ? lit(A1.description.expr) : null }, base); break; }
        case 'resource': case 'data': {
          const [t, n] = b.labels; const key = t + '.' + n; const store = b.btype === 'resource' ? mod.resources : mod.data;
          if (store[key]) { mod.diags.push(D('error', `Duplicate ${b.btype === 'resource' ? 'resource' : 'data'} "${t}" configuration`, `A ${t} ${b.btype === 'resource' ? 'resource' : 'data resource'} named "${n}" was already declared at ${store[key].file}:${store[key].line},1-${14 + t.length + n.length}. Resource names must be unique per type in each module.`, f, b.line, null, { dir })); break; }
          const lc = { prevent_destroy: false, create_before_destroy: false, ignore_changes: [] };
          for (const lb of B1.lifecycle || []) for (const it of lb.body) {
            if (it.type !== 'attr') { if (it.btype === 'precondition' || it.btype === 'postcondition') (lc[it.btype + 's'] = lc[it.btype + 's'] || []).push(attrsOf(it.body)); continue; }
            if (it.name === 'prevent_destroy' || it.name === 'create_before_destroy') { const v = lit(it.expr); if (typeof v !== 'boolean') mod.diags.push(D('error', 'Invalid value', 'A bool value is required here; lifecycle arguments cannot use variables or references.', f, it.line, `resource "${t}" "${n}"`, { dir })); lc[it.name] = !!v; }
            else if (it.name === 'ignore_changes') { if (it.expr.k === 'var' && it.expr.n === 'all') lc.ignore_changes = 'all'; else if (it.expr.k === 'list') lc.ignore_changes = it.expr.items.map(x => travAddr(x) || (x.k === 'lit' ? x.v : '?')); }
            else if (it.name === 'replace_triggered_by') lc.replace_triggered_by = it.expr.k === 'list' ? it.expr.items.map(travAddr) : [];
            else mod.diags.push(D('error', 'Unsupported argument', `An argument named "${it.name}" is not expected here.`, f, it.line, `resource "${t}" "${n}"`, { dir }));
          }
          const rec = Object.assign({ mode: b.btype === 'resource' ? 'managed' : 'data', type: t, name: n, args: A1, blocks: B1, countE: A1.count && A1.count.expr, forEachE: A1.for_each && A1.for_each.expr, lifecycle: lc, dependsOn: A1.depends_on }, base);
          if (A1.count && A1.for_each) mod.diags.push(D('error', 'Invalid combination of "count" and "for_each"', 'The "count" and "for_each" meta-arguments are mutually-exclusive, only one should be used to be explicit about the number of resources to be created.', f, A1.for_each.line, `${b.btype} "${t}" "${n}"`, { dir }));
          store[key] = rec; if (b.btype === 'resource') mod.resTypes[t] = true; mod.order.push(key);
          break;
        }
        case 'module': { const n = b.labels[0]; if (mod.modules[n]) { mod.diags.push(D('error', 'Duplicate module call', `A module call named "${n}" was already defined at ${mod.modules[n].file}:${mod.modules[n].line}. Module calls must have unique names within a module.`, f, b.line, null, { dir })); break; }
          if (!A1.source) mod.diags.push(D('error', 'Missing required argument', 'The argument "source" is required, but no definition was found.', f, b.line, `module "${n}"`, { dir }));
          mod.modules[n] = Object.assign({ name: n, source: A1.source ? lit(A1.source.expr) : null, version: A1.version ? lit(A1.version.expr) : null, countE: A1.count && A1.count.expr, forEachE: A1.for_each && A1.for_each.expr, args: A1 }, base); break; }
        case 'moved': { const fr = A1.from && travAddr(A1.from.expr), to = A1.to && travAddr(A1.to.expr); if (!fr || !to) mod.diags.push(D('error', 'Invalid "moved" block', 'A moved block requires both "from" and "to" arguments, each set to a static resource address.', f, b.line, null, { dir })); else mod.moved.push({ from: fr, to, file: f, line: b.line }); break; }
        case 'import': { const to = A1.to && travAddr(A1.to.expr); if (!to || !A1.id) mod.diags.push(D('error', !to ? 'Invalid import address' : 'Missing required argument', !to ? 'The "to" argument must be a resource instance address, such as aws_s3_bucket.example.' : 'The argument "id" is required, but no definition was found.', f, b.line, null, { dir })); else mod.imports.push({ to, idE: A1.id.expr, file: f, line: b.line }); break; }
        case 'removed': { const fr = A1.from && travAddr(A1.from.expr); let destroy = true; for (const lb of B1.lifecycle || []) { const la = attrsOf(lb.body); if (la.destroy) destroy = lit(la.destroy.expr) !== false; } if (!fr) mod.diags.push(D('error', 'Missing required argument', 'The argument "from" is required, but no definition was found.', f, b.line, null, { dir })); else mod.removed.push({ from: fr, destroy, file: f, line: b.line }); break; }
        case 'check': mod.checks.push(Object.assign({ name: b.labels[0], asserts: (B1.assert || []).map(x => attrsOf(x.body)) }, base)); break;
      }
    }
  }
  return mod;
}
TF.loadModule = loadModule;

// ===================================================================== validation statique (terraform validate)
function schemaOf(mode, t) { return mode === 'data' ? DT[t] : RT[t]; }
TF.schemaOf = schemaOf;
function checkBody(diags, sch, body, file, where, dir, isRoot) {
  const A1 = attrsOf(body), B1 = blocksOf(body);
  for (const k of Object.keys(A1)) {
    if (isRoot && (META.includes(k))) continue;
    if (!sch.args[k]) { if (sch.blocks && sch.blocks[k]) diags.push(D('error', 'Unsupported argument', `An argument named "${k}" is not expected here. Did you mean to define a block of type "${k}"?`, file, A1[k].line, where, { dir })); else { const near = Object.keys(sch.args).find(x => lev(x, k) <= 2); diags.push(D('error', 'Unsupported argument', `An argument named "${k}" is not expected here.${near ? ` Did you mean "${near}"?` : ''}`, file, A1[k].line, where, { dir })); } }
  }
  for (const [k, a] of Object.entries(sch.args)) if (a.req && !A1[k]) diags.push(D('error', 'Missing required argument', `The argument "${k}" is required, but no definition was found.`, file, body.__line || null, where, { dir, blockLine: true }));
  for (const k of Object.keys(B1)) {
    if (isRoot && ['lifecycle', 'provisioner', 'connection'].includes(k)) continue;
    const bs = sch.blocks && sch.blocks[k];
    if (!bs) { diags.push(D('error', 'Unsupported block type', `Blocks of type "${k}" are not expected here.${sch.args[k] ? ` Did you mean to define argument "${k}"? If so, use the equals sign to assign it a value.` : ''}`, file, B1[k][0].line, where, { dir })); continue; }
    if (bs.max1 && B1[k].length > 1) diags.push(D('error', 'Too many ' + k + ' blocks', `No more than 1 "${k}" blocks are allowed`, file, B1[k][1].line, where, { dir }));
    for (const blk of B1[k]) { blk.body.__line = blk.line; checkBody(diags, bs, blk.body, file, where, dir, false); }
  }
  if (sch.blocks) for (const [k, bs] of Object.entries(sch.blocks)) if (bs.req && !B1[k]) diags.push(D('error', 'Insufficient ' + k + ' blocks', `At least 1 "${k}" blocks are required.`, file, body.__line || null, where, { dir }));
}
function walkExprs(e, fn) { if (!e || typeof e !== 'object') return; if (e.k && fn(e) === false) return; for (const k of Object.keys(e)) { const v = e[k]; if (k === 'line' || k === 'col') continue; if (Array.isArray(v)) { for (const x of v) { if (x && x.key && x.val) { walkExprs(x.key, fn); walkExprs(x.val, fn); } else walkExprs(x, fn); } } else if (v && typeof v === 'object' && v.k) walkExprs(v, fn); } }
function bodyExprs(body, out) { for (const it of body) { if (it.type === 'attr') out.push([it.expr, it]); else if (it.btype !== 'lifecycle') bodyExprs(it.body, out); } return out; }
function checkRefs(diags, mod, e, file, where, scopeVars, ctxKind) {
  const seen = new Set();
  walkExprs(e, x => {
    if (x.k === 'for') { const sv = new Set(scopeVars || []); if (x.kv) sv.add(x.kv); sv.add(x.vv); checkRefs(diags, mod, x.valE, file, where, sv, ctxKind); if (x.keyE) checkRefs(diags, mod, x.keyE, file, where, sv, ctxKind); if (x.cond) checkRefs(diags, mod, x.cond, file, where, sv, ctxKind); checkRefs(diags, mod, x.coll, file, where, scopeVars, ctxKind); return false; }
    if (!(x.k === 'get' || x.k === 'idx' || x.k === 'var') || seen.has(x)) return;
    const r = flatRef(x); if (!r) return; let y = x; while (y && y.k !== 'var') { seen.add(y); y = y.o; } if (y) seen.add(y);
    if (scopeVars && scopeVars.has(r.root)) return;
    const s = r.steps; const g = i => s[i] && s[i].k === 'get' ? s[i].a : null; const line = r.node.line;
    const add = (sum, det) => diags.push(D('error', sum, det, file, line, where, { dir: mod.dir }));
    if (r.root === 'var') { if (!g(0)) return add('Invalid reference', 'The "var" object cannot be accessed directly. Instead, access one of its attributes.'); if (!mod.variables[g(0)]) add('Reference to undeclared input variable', `An input variable with the name "${g(0)}" has not been declared. This variable can be declared with a variable "${g(0)}" {} block.`); return; }
    if (r.root === 'local') { if (!g(0)) return add('Invalid reference', 'The "local" object cannot be accessed directly. Instead, access one of its attributes.'); if (!mod.locals[g(0)]) add('Reference to undeclared local value', `A local value with the name "${g(0)}" has not been declared.`); return; }
    if (r.root === 'each') { if (ctxKind !== 'each') add('Reference to "each" in context without for_each', 'The "each" object can be used only in "module" or "resource" blocks, and only when the "for_each" argument is set.'); else if (g(0) && !['key', 'value'].includes(g(0))) add('Invalid "each" attribute', `The "each" object does not have an attribute named "${g(0)}". The supported attributes are each.key and each.value, the current key and value pair of the "for_each" attribute set.`); return; }
    if (r.root === 'count') { if (ctxKind !== 'count') add('Reference to "count" in non-counted context', 'The "count" object can only be used in "module", "resource", and "data" blocks, and only when the "count" argument is set.'); else if (g(0) !== 'index') add('Invalid "count" attribute', `The "count" object does not have an attribute named "${g(0)}". The only supported attribute is count.index, which is the index of each instance of a resource block that has the "count" argument set.`); return; }
    if (['path', 'terraform', 'self'].includes(r.root)) return;
    if (r.root === 'module') { if (g(0) && !mod.modules[g(0)]) add('Reference to undeclared module', `No module call named "${g(0)}" is declared in the root module.`); return; }
    if (r.root === 'data') { const k = g(0) + '.' + g(1); if (!mod.data[k]) return add('Reference to undeclared resource', `A data resource "${g(0)}" "${g(1)}" has not been declared in the root module.`); attrCheck(mod.data[k], s.slice(2), add); return; }
    if (/^[a-z0-9]+_[a-z0-9_]+$/.test(r.root)) { if (!g(0)) return add('Invalid reference', 'A reference to a resource type must be followed by at least one attribute access, specifying the resource name.'); const k = r.root + '.' + g(0); const rs = mod.resources[k]; if (!rs) { const near = Object.keys(mod.resources).find(z => z.startsWith(r.root + '.') && lev(z, k) <= 3); return add('Reference to undeclared resource', `A managed resource "${r.root}" "${g(0)}" has not been declared in the root module.${near ? ` Did you mean "${near}"?` : ''}`); } let rest = s.slice(1); if ((rs.countE || rs.forEachE) && rest[0] && rest[0].k === 'get') return add('Missing resource instance key', `Because ${k} has "${rs.countE ? 'count' : 'for_each'}" set, its attributes must be accessed on specific instances.\n\nFor example, to correlate with indices of a referring resource, use:\n    ${k}[${rs.countE ? 'count.index' : 'each.key'}]`); if (rest[0] && (rest[0].k === 'idx' || rest[0].k === 'splat')) rest = rest.slice(1); attrCheck(rs, rest, add); return; }
    add('Unknown variable', `There is no variable named "${r.root}".`);
  });
}
function attrCheck(rs, rest, add) { const sch = schemaOf(rs.mode, rs.type); if (!sch || !rest[0] || rest[0].k !== 'get') return; const a = rest[0].a; if (sch.args[a] || (sch.blocks && sch.blocks[a]) || (sch.comp || []).includes(a) || a === 'tags_all') return; add('Unsupported attribute', `This object has no argument, nested block, or exported attribute named "${a}".`); }
function validateModule(L, mod) {
  const diags = mod.diags.slice(); if (diags.some(d => d.sev === 'error')) return diags;
  const reqp = mod.terraform.required_providers;
  for (const [n, p] of Object.entries(reqp)) { if (!REG[p.source]) diags.push(D('error', 'Invalid provider source address', `The provider source "${p.source}" is not available in this simulated registry (available: ${Object.keys(REG).join(', ')}).`, p.file, p.line, null, { dir: mod.dir })); if (p.version && !validCons(p.version)) diags.push(D('error', 'Invalid provider version constraint', `The "version" argument must be a version constraint string, such as "~> 6.0" or ">= 5.0, < 7.0". "${p.version}" is not valid.`, p.file, p.line, null, { dir: mod.dir })); }
  for (const rs of Object.values(mod.resources).concat(Object.values(mod.data))) {
    const kind = rs.mode === 'data' ? 'data source' : 'resource type'; const sch = schemaOf(rs.mode, rs.type);
    const where = `${rs.mode === 'data' ? 'data' : 'resource'} "${rs.type}" "${rs.name}"`;
    if (!sch) { const pool = Object.keys(rs.mode === 'data' ? DT : RT); const near = pool.find(x => lev(x, rs.type) <= 3); const pv = TF.provOf(rs.type); diags.push(D('error', `Invalid ${kind}`, `The provider hashicorp/${pv} does not support ${kind} "${rs.type}".${near ? `\n\nDid you mean "${near}"?` : ''}`, rs.file, rs.line, where, { dir: mod.dir })); continue; }
    rs.block.body.__line = rs.line; checkBody(diags, sch, rs.block.body, rs.file, where, mod.dir, true);
    const ctxKind = rs.forEachE ? 'each' : rs.countE ? 'count' : null;
    for (const [e, it] of bodyExprs(rs.block.body, [])) checkRefs(diags, mod, e, rs.file, where, null, it.name === 'count' || it.name === 'for_each' ? null : ctxKind);
    for (const ic of rs.lifecycle.ignore_changes === 'all' ? [] : rs.lifecycle.ignore_changes) { const base = String(ic).split(/[.[]/)[0]; if (!sch.args[base] && !(sch.blocks && sch.blocks[base])) diags.push(D('error', 'Unsupported attribute', `This object has no argument, nested block, or exported attribute named "${base}".`, rs.file, rs.line, where, { dir: mod.dir })); }
  }
  for (const o of Object.values(mod.outputs)) if (o.valueE) checkRefs(diags, mod, o.valueE, o.file, `output "${o.name}"`);
  for (const [n, l] of Object.entries(mod.locals)) checkRefs(diags, mod, l.expr, l.file, null);
  for (const m of Object.values(mod.modules)) { const ctxKind = m.forEachE ? 'each' : m.countE ? 'count' : null; for (const [k, a] of Object.entries(m.args)) if (!['source', 'version'].includes(k)) checkRefs(diags, mod, a.expr, m.file, `module "${m.name}"`, null, k === 'for_each' || k === 'count' ? null : ctxKind); }
  for (const v of Object.values(mod.variables)) for (const va of v.validations) { if (!va.condE) { diags.push(D('error', 'Missing required argument', 'The argument "condition" is required, but no definition was found.', v.file, va.line, `variable "${v.name}"`, { dir: mod.dir })); continue; } checkRefs(diags, mod, va.condE, v.file, `variable "${v.name}"`); }
  for (const im of mod.imports) { const pa = parseAddr(im.to); if (pa && !pa.module.length && !mod.resources[pa.type + '.' + pa.name] && !im.__gen) im.noConfig = true; }
  return diags;
}
TF.validateModule = validateModule; TF.walkExprs = walkExprs; TF.bodyExprs = bodyExprs; TF.attrsOf = attrsOf; TF.blocksOf = blocksOf;

// ===================================================================== adresses de ressources
function parseAddr(s) {
  s = String(s || '').trim(); const module = []; let rest = s;
  const mre = /^module\.([A-Za-z_][\w-]*)(\[(\d+|"[^"]*")\])?\.?/;
  let m; while ((m = mre.exec(rest))) { module.push({ name: m[1], key: m[3] == null ? undefined : (m[3][0] === '"' ? m[3].slice(1, -1) : Number(m[3])) }); rest = rest.slice(m[0].length); }
  if (!rest) return { module, type: null, name: null };
  const r = /^(data\.)?([a-z0-9]+_[a-z0-9_]+)\.([A-Za-z_][\w-]*)(\[(\d+|"[^"]*")\])?$/.exec(rest); if (!r) return null;
  return { module, mode: r[1] ? 'data' : 'managed', type: r[2], name: r[3], key: r[5] == null ? undefined : (r[5][0] === '"' ? r[5].slice(1, -1) : Number(r[5])), hasKey: r[5] != null };
}
const keyStr = k => k === undefined || k === null ? '' : typeof k === 'number' ? `[${k}]` : `["${k}"]`;
const modStr = mp => mp.map(m => `module.${m.name}${keyStr(m.key)}`).join('.');
function fmtAddr(a) { const mp = modStr(a.module || []); if (!a.type) return mp; return (mp ? mp + '.' : '') + (a.mode === 'data' ? 'data.' : '') + a.type + '.' + a.name + keyStr(a.key); }
TF.parseAddr = parseAddr; TF.fmtAddr = fmtAddr; TF.keyStr = keyStr;

// ===================================================================== répertoire de travail : .terraform, verrou de dépendances, backend
const PROV_ADDR = src => 'registry.terraform.io/' + src;
TF.PROV_ADDR = PROV_ADDR;
function lockFile(L, dir) {
  const src = FS.read(L, dir + '/.terraform.lock.hcl'); const out = {}; if (!src) return null;
  const re = /provider "registry\.terraform\.io\/([^"]+)" \{([\s\S]*?)\n\}/g; let m;
  while ((m = re.exec(src))) { const v = /version\s*=\s*"([^"]+)"/.exec(m[2]); const c = /constraints\s*=\s*"([^"]+)"/.exec(m[2]); out[m[1]] = { version: v ? v[1] : null, constraints: c ? c[1] : null }; }
  return out;
}
function writeLock(L, dir, sel) {
  const ks = Object.keys(sel).sort();
  const body = ks.map(k => { const s = sel[k]; const hs = ['h1:' + b64(k + s.version + 'h1')].concat([0, 1, 2, 3, 4, 5, 6, 7].map(i => 'zh:' + hex(k + s.version + 'zh' + i, 64)).sort()); return `provider "${PROV_ADDR(k)}" {\n  version     = "${s.version}"\n${s.constraints ? `  constraints = "${s.constraints}"\n` : ''}  hashes = [\n${hs.map(h => `    "${h}",`).join('\n')}\n  ]\n}\n`; }).join('\n');
  FS.write(L, dir + '/.terraform.lock.hcl', '# This file is maintained automatically by "terraform init".\n# Manual edits may be lost in future updates.\n\n' + body);
}
TF.lockFile = lockFile;
const provDir = (dir, src, v) => `${dir}/.terraform/providers/registry.terraform.io/${src}/${v}/linux_amd64`;
const installed = (L, dir, src, v) => FS.isFile(L, provDir(dir, src, v) + `/terraform-provider-${src.split('/')[1]}_v${v}_x5`);
function needProviders(L, mod, acc) {
  acc = acc || {};
  for (const [n, p] of Object.entries(mod.terraform.required_providers)) { const a = acc[p.source] || (acc[p.source] = { source: p.source, cons: [] }); if (p.version) a.cons.push(p.version); }
  for (const r of Object.values(mod.resources).concat(Object.values(mod.data))) { const pn = TF.provOf(r.type); const rp = mod.terraform.required_providers[pn]; const src = rp ? rp.source : 'hashicorp/' + pn; if (!acc[src]) acc[src] = { source: src, cons: [] }; }
  for (const pk of Object.keys(mod.providers)) { const pn = pk.split('.')[0]; const rp = mod.terraform.required_providers[pn]; const src = rp ? rp.source : 'hashicorp/' + pn; if (!acc[src]) acc[src] = { source: src, cons: [] }; }
  return acc;
}
function backendMeta(L, dir) { const s = FS.read(L, dir + '/.terraform/terraform.tfstate'); if (!s) return null; try { const j = JSON.parse(s); return j.backend ? { type: j.backend.type, cfg: j.backend.config, hash: j.backend.hash } : null; } catch (e) { return null; } }
function backendOf(L, dir) { return backendMeta(L, dir) || { type: 'local', cfg: {} }; }
TF.backendOf = backendOf; TF.backendMeta = backendMeta;
const cfgEq = (a, b) => eq(a || {}, b || {});
function wsCur(L, dir) { if (L.env && L.env.TF_WORKSPACE) return L.env.TF_WORKSPACE; const s = FS.read(L, dir + '/.terraform/environment'); return s ? s.trim() : 'default'; }
TF.wsCur = wsCur;
// modules installés (.terraform/modules/modules.json)
function modsJson(L, dir) { const s = FS.read(L, dir + '/.terraform/modules/modules.json'); if (!s) return null; try { return JSON.parse(s).Modules || []; } catch (e) { return null; } }
function collectModuleCalls(L, mod, prefix, out, seen) {
  out = out || []; seen = seen || {};
  for (const m of Object.values(mod.modules)) { const key = (prefix ? prefix + '.' : '') + m.name; if (!m.source) continue; const local = /^\.\.?\//.test(m.source); const cdir = P.join(mod.dir, m.source); out.push({ key, source: m.source, local, dir: cdir, call: m });
    if (local && FS.isDir(L, cdir) && !seen[cdir]) { seen[cdir] = 1; collectModuleCalls(L, loadModule(L, cdir), key, out, seen); delete seen[cdir]; } }
  return out;
}
TF.collectModuleCalls = collectModuleCalls;
// Vérifications « le répertoire est-il initialisé ? » communes à plan/apply/validate/console
function initCheck(L, dir, root, cmd) {
  const errs = [];
  const mj = modsJson(L, dir) || [];
  for (const c of collectModuleCalls(L, root)) {
    if (!c.local) { errs.push(D('error', 'Module not installed', 'This module is not yet installed. Run "terraform init" to install all modules required by this configuration.', c.call.file, c.call.line, null, { dir: c.call.dir })); continue; }
    if (!mj.some(x => x.Key === c.key)) errs.push(D('error', 'Module not installed', 'This module is not yet installed. Run "terraform init" to install all modules required by this configuration.', c.call.file, c.call.line, null, { dir: c.call.dir }));
    else if (!FS.isDir(L, c.dir)) errs.push(D('error', 'Unreadable module directory', `The directory ${P.rel(dir, c.dir)} does not exist or cannot be read.`, c.call.file, c.call.line, null, { dir: c.call.dir }));
  }
  if (errs.length) return errs;
  const bcfg = root.terraform.backend; const meta = backendMeta(L, dir);
  if (cmd !== 'validate') {
    if (bcfg && bcfg.type !== 'local' && (!meta || meta.type !== bcfg.type || meta.hash !== bhash(bcfg.cfg))) return [D('error', 'Backend initialization required, please run "terraform init"', `Reason: ${!meta ? `Initial configuration of the requested backend "${bcfg.type}"` : 'Backend configuration block has changed'}\n\nThe "backend" is the interface that Terraform uses to store state,\nperform operations, etc. If this message is showing up, it means that the\nTerraform configuration you're using is using a custom configuration for\nthe Terraform backend.\n\nChanges to backend configurations require reinitialization. This allows\nTerraform to set up the new configuration, copy existing state, etc. Please run\n"terraform init" with either the "-reconfigure" or "-migrate-state" flags to\nuse the current configuration.\n\nIf the change reason above is incorrect, please verify your configuration\nhasn't changed and try again. At this point, no changes to your existing\nconfiguration or state have been made.`)];
    if (!bcfg && meta && meta.type !== 'local') return [D('error', 'Backend initialization required, please run "terraform init"', `Reason: Unsetting the previously set backend "${meta.type}"\n\nThe "backend" is the interface that Terraform uses to store state,\nperform operations, etc. If this message is showing up, it means that the\nTerraform configuration you're using is using a custom configuration for\nthe Terraform backend.\n\nChanges to backend configurations require reinitialization. This allows\nTerraform to set up the new configuration, copy existing state, etc. Please run\n"terraform init" with either the "-reconfigure" or "-migrate-state" flags to\nuse the current configuration.`)];
  }
  const need = {}; const mods = [root].concat(collectModuleCalls(L, root).filter(c => c.local && FS.isDir(L, c.dir)).map(c => loadModule(L, c.dir)));
  for (const m of mods) needProviders(L, m, need);
  const lk = lockFile(L, dir) || {};
  for (const [src, n] of Object.entries(need)) {
    const sel = lk[src];
    if (!sel || !installed(L, dir, src, sel.version)) {
      if (cmd === 'validate') errs.push(D('error', 'Missing required provider', `This configuration requires provider ${PROV_ADDR(src)}, but that provider isn't available. You may be able to install it automatically by running:\n  terraform init`));
      else errs.push(D('error', 'Inconsistent dependency lock file', `The following dependency selections recorded in the lock file are inconsistent with the current configuration:\n  - provider ${PROV_ADDR(src)}: required by this configuration but no version is selected\n\nTo make the initial dependency selections that will initialize the dependency lock file, run:\n  terraform init`));
      continue;
    }
    const bad = n.cons.find(c => !vmatch(sel.version, c));
    if (bad) errs.push(D('error', 'Inconsistent dependency lock file', `The following dependency selections recorded in the lock file are inconsistent with the current configuration:\n  - provider ${PROV_ADDR(src)}: locked version selection ${sel.version} doesn't match the updated version constraints "${n.cons.join(', ')}"\n\nTo update the locked dependency selections to match a changed configuration, run:\n  terraform init -upgrade`));
  }
  const inc = errs.filter(e => e.sum === 'Inconsistent dependency lock file');
  if (inc.length > 1) { const lines = inc.map(e => (/\n  - .*/.exec(e.det) || [''])[0]).join(''); const up = inc.some(e => /-upgrade/.test(e.det)); return [D('error', 'Inconsistent dependency lock file', `The following dependency selections recorded in the lock file are inconsistent with the current configuration:${lines}\n\nTo ${up ? 'update the locked dependency selections to match a changed configuration' : 'make the initial dependency selections that will initialize the dependency lock file'}, run:\n  terraform init${up ? ' -upgrade' : ''}`)]; }
  return errs;
}
const bhash = cfg => parseInt(hash(JSON.stringify(norm(cfg || {}))).slice(0, 8), 16);
TF.bhash = bhash;
TF.initCheck = initCheck;

// ===================================================================== état : lecture/écriture selon le backend, verrou S3 (use_lockfile)
function newState(L, dir) { return { version: 4, terraform_version: TFV, serial: 0, lineage: uuid(L.seed + dir + (L.clock || 0) + Math.random()), outputs: {}, resources: [], check_results: null }; }
const s3Key = (cfg, ws) => ws === 'default' ? cfg.key : `${cfg.workspace_key_prefix || 'env:'}/${ws}/${cfg.key}`;
TF.s3Key = s3Key;
function s3Get(L, bucket, key) { const b = L.s3[bucket]; if (!b || !b.obj[key]) return null; const vs = b.obj[key]; const v = vs[vs.length - 1]; return v && !v.del ? v : null; }
function s3Put(L, bucket, key, body) { const b = bucketMeta(L, bucket); const vs = b.obj[key] || (b.obj[key] = []); const v = { vid: b.versioning === 'Enabled' ? hex(bucket + key + vs.length + (L.clock || 0), 32) : 'null', body, t: iso(now(L)), size: body.length }; if (b.versioning === 'Enabled') vs.push(v); else b.obj[key] = [v]; return v; }
function s3Del(L, bucket, key) { const b = L.s3[bucket]; if (!b || !b.obj[key]) return; if (b.versioning === 'Enabled') b.obj[key].push({ vid: hex(bucket + key + 'del' + b.obj[key].length, 32), del: true, t: iso(now(L)), size: 0 }); else delete b.obj[key]; }
TF.s3 = { get: s3Get, put: s3Put, del: s3Del };
function stateLoc(L, dir, ws) {
  const be = backendOf(L, dir);
  if (be.type === 's3') return { type: 's3', bucket: be.cfg.bucket, key: s3Key(be.cfg, ws), cfg: be.cfg };
  const base = be.cfg && be.cfg.path ? P.join(dir, be.cfg.path) : dir + '/terraform.tfstate';
  return { type: 'local', path: ws === 'default' ? base : `${dir}/terraform.tfstate.d/${ws}/terraform.tfstate` };
}
TF.stateLoc = stateLoc;
function readState(L, dir, ws) {
  const loc = stateLoc(L, dir, ws || wsCur(L, dir)); let txt = null;
  if (loc.type === 's3') { if (!byType(L, 'aws_s3_bucket')[loc.bucket]) return { err: `Failed to get existing workspaces: S3 bucket "${loc.bucket}" does not exist.\n\nThe referenced S3 bucket must have been previously created. If the S3 bucket\nwas created within the last minute, please wait for a minute or two and try\nagain.\n\nError: operation error S3: ListObjectsV2, https response error StatusCode: 404, RequestID: ${reqId(L)}, NoSuchBucket: ` }; const o = s3Get(L, loc.bucket, loc.key); txt = o ? o.body : null; }
  else txt = FS.read(L, loc.path);
  if (!txt || !txt.trim()) return { st: null, loc };
  try { return { st: JSON.parse(txt), loc }; } catch (e) { return { err: `Failed to load state: Error loading state: Decoding state file failed: invalid character in state file ${loc.path || loc.key}`, loc }; }
}
function writeState(L, dir, ws, st) {
  const loc = stateLoc(L, dir, ws || wsCur(L, dir)); const txt = JSON.stringify(st, null, 2) + '\n';
  if (loc.type === 's3') { s3Put(L, loc.bucket, loc.key, txt); return; }
  const prev = FS.read(L, loc.path); if (prev != null && prev.trim()) FS.write(L, loc.path + '.backup', prev); FS.write(L, loc.path, txt);
}
TF.readState = readState; TF.writeState = writeState;
function lockKey(loc) { return loc.key + '.tflock'; }
function lockInfo(L, dir, ws) { const loc = stateLoc(L, dir, ws || wsCur(L, dir)); if (loc.type !== 's3') return null; const usesLock = loc.cfg.use_lockfile === true || !!loc.cfg.dynamodb_table; if (!usesLock) return null; const o = s3Get(L, loc.bucket, lockKey(loc)); if (o) { try { return Object.assign({ loc }, JSON.parse(o.body)); } catch (e) { return { loc, ID: '?' }; } } const d = L.ddb && L.ddb[loc.bucket + '/' + loc.key]; return d ? Object.assign({ loc }, d) : null; }
function lockAcquire(L, dir, ws, op) {
  const loc = stateLoc(L, dir, ws || wsCur(L, dir)); if (loc.type !== 's3' || !(loc.cfg.use_lockfile === true || loc.cfg.dynamodb_table)) return { ok: true };
  const cur = lockInfo(L, dir, ws); if (cur) return { ok: false, info: cur };
  const info = { ID: uuid(L.seed + 'lock' + (L.clock || 0) + op), Operation: op, Info: '', Who: 'quentin@adm-ql01', Version: TFV, Created: now(L).toISOString().replace('Z', '000Z'), Path: `${loc.bucket}/${loc.key}` };
  if (loc.cfg.use_lockfile) s3Put(L, loc.bucket, lockKey(loc), JSON.stringify(info)); else { L.ddb = L.ddb || {}; L.ddb[loc.bucket + '/' + loc.key] = info; }
  return { ok: true, id: info.ID };
}
function lockRelease(L, dir, ws, id) { const loc = stateLoc(L, dir, ws || wsCur(L, dir)); if (loc.type !== 's3') return true; const cur = lockInfo(L, dir, ws); if (!cur) return false; if (id && cur.ID !== id) return false; if (loc.cfg.use_lockfile) { const b = L.s3[loc.bucket]; if (b) delete b.obj[lockKey(loc)]; } if (L.ddb) delete L.ddb[loc.bucket + '/' + loc.key]; return true; }
TF.lock = { info: lockInfo, acquire: lockAcquire, release: lockRelease };
function workspaces(L, dir) {
  const be = backendOf(L, dir); const out = new Set(['default']);
  if (be.type === 's3') { const b = L.s3[be.cfg.bucket]; const pre = (be.cfg.workspace_key_prefix || 'env:') + '/'; if (b) for (const k of Object.keys(b.obj)) { if (!s3Get(L, be.cfg.bucket, k)) continue; if (k.startsWith(pre) && k.endsWith('/' + be.cfg.key)) out.add(k.slice(pre.length, k.length - be.cfg.key.length - 1)); } for (const w of (L.wsPending && L.wsPending[dir]) || []) out.add(w); }
  else for (const n of FS.ls(L, dir + '/terraform.tfstate.d')) if (FS.isDir(L, `${dir}/terraform.tfstate.d/${n}`)) out.add(n);
  return Array.from(out).sort((a, b) => a === 'default' ? -1 : b === 'default' ? 1 : a.localeCompare(b));
}
TF.workspaces = workspaces;
// instances d'un état (vue aplatie)
function instances(st) {
  const out = []; if (!st) return out;
  for (const r of st.resources || []) for (const i of r.instances || []) {
    const module = r.module ? parseAddr(r.module).module : [];
    out.push({ addr: fmtAddr({ module, mode: r.mode, type: r.type, name: r.name, key: i.index_key }), mode: r.mode, type: r.type, name: r.name, module: r.module || '', key: i.index_key, attrs: i.attributes, deps: i.dependencies || [], sens: i.sensitive_attributes || [], r, i });
  }
  return out;
}
TF.instances = instances;
function setInst(st, a, attrs, deps, sens) {
  const mod = modStr(a.module || []); let r = st.resources.find(x => (x.module || '') === mod && x.mode === (a.mode || 'managed') && x.type === a.type && x.name === a.name);
  const pv = TF.provOf(a.type);
  if (!r) { r = Object.assign({}, mod ? { module: mod } : {}, { mode: a.mode || 'managed', type: a.type, name: a.name, provider: `provider["${PROV_ADDR('hashicorp/' + pv)}"]`, instances: [] }); st.resources.push(r); }
  const want = a.key === undefined ? undefined : a.key;
  if (want !== undefined) r.each = typeof want === 'number' ? 'list' : 'map'; else delete r.each;
  let i = r.instances.find(x => x.index_key === want);
  if (!i) { i = Object.assign({}, want !== undefined ? { index_key: want } : {}, { schema_version: 0, attributes: {}, sensitive_attributes: [], identity_schema_version: 0 }); r.instances.push(i); r.instances.sort((x, y) => String(x.index_key).localeCompare(String(y.index_key), 'en', { numeric: true })); }
  i.attributes = attrs; i.sensitive_attributes = sens || []; if (deps && deps.length) i.dependencies = deps.slice().sort(); else delete i.dependencies;
  const order = r => (r.mode === 'data' ? '0' : '1') + (r.module || '') + '|' + r.type + '.' + r.name;
  st.resources.sort((x, y) => order(x).localeCompare(order(y)));
  // l'ordre des clés reproduit celui de Terraform (mode, type, name, provider, instances)
  const k = st.resources.indexOf(r); const re = Object.assign({}, r.module ? { module: r.module } : {}, { mode: r.mode, type: r.type, name: r.name }, r.each ? { each: r.each } : {}, { provider: r.provider, instances: r.instances }); st.resources[k] = re;
}
function delInst(st, addr) { const a = parseAddr(addr); if (!a) return false; const mod = modStr(a.module); for (const r of st.resources) { if ((r.module || '') !== mod || r.type !== a.type || r.name !== a.name || r.mode !== (a.mode || 'managed')) continue; const before = r.instances.length; r.instances = r.instances.filter(i => !(a.hasKey ? i.index_key === a.key : true)); if (r.instances.length !== before) { st.resources = st.resources.filter(x => x.instances.length); return true; } } return false; }
TF.setInst = setInst; TF.delInst = delInst;
function findInst(st, addr) { return instances(st).find(x => x.addr === addr) || null; }
TF.findInst = findInst;

// ===================================================================== plan : variables, expansion, évaluation des instances
function asSet(arr) { const a = Array.from(new Set(arr)).sort(); Object.defineProperty(a, '__set', { value: true }); return a; }
FN.toset = a => asSet((a[0] || []).map(x => x));
function typeOf(e) { if (!e) return { k: 'any' }; if (e.k === 'var') return { k: e.n }; if (e.k === 'call') { if (e.fn === 'object') return { k: 'object', attrs: e.args[0] && e.args[0].k === 'obj' ? Object.fromEntries(e.args[0].items.map(it => [it.key.k === 'lit' ? it.key.v : it.key.n, typeOf(it.val)])) : {} }; if (e.fn === 'optional') return Object.assign(typeOf(e.args[0]), { optional: true, def: e.args[1] }); return { k: e.fn, el: typeOf(e.args[0]) }; } return { k: 'any' }; }
const tyStr = t => !t ? 'any' : ['string', 'number', 'bool', 'any'].includes(t.k) ? t.k : t.k === 'object' ? 'object' : `${t.k} of ${tyStr(t.el)}`;
function conv(v, t, what) {
  if (v === null || v === undefined || isUnk(v) || !t || t.k === 'any') return v;
  const bad = () => { throw new EvalErr('Invalid value for input variable', `The given value is not suitable for ${what} declared at its block: ${t.k === 'string' || t.k === 'number' || t.k === 'bool' ? `a ${t.k} is required` : `${tyStr(t)} required`}.`); };
  switch (t.k) {
    case 'string': if (typeof v === 'string') return v; if (typeof v === 'number' || typeof v === 'boolean') return String(v); return bad();
    case 'number': if (typeof v === 'number') return v; if (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v)) return Number(v); return bad();
    case 'bool': if (typeof v === 'boolean') return v; if (v === 'true' || v === 'false') return v === 'true'; return bad();
    case 'list': case 'set': if (!Array.isArray(v)) return bad(); { const o = v.map(x => conv(x, t.el, what)); return t.k === 'set' ? asSet(o) : o; }
    case 'map': if (!isObj(v)) return bad(); { const o = {}; for (const k of Object.keys(v)) o[k] = conv(v[k], t.el, what); return o; }
    case 'object': if (!isObj(v)) return bad(); { const o = {}; for (const [k, at] of Object.entries(t.attrs)) { if (!(k in v)) { if (at.optional) { o[k] = at.def ? evalE({ scope: {} }, at.def) : null; continue; } throw new EvalErr('Invalid value for input variable', `The given value is not suitable for ${what} declared at its block: attribute "${k}" is required.`); } o[k] = conv(v[k], at, what); } return o; }
  }
  return v;
}
TF.conv = conv;
function parseTfvars(L, path, label) {
  const src = FS.read(L, path); if (src == null) return { err: D('error', 'Failed to read variables file', `Given variables file ${label} does not exist.`) };
  let body; try { body = parseHcl(src, label); } catch (e) { return { err: D('error', e.sum, e.det, label, e.line, null, { dir: P.dir(path) }) }; }
  const out = {}; for (const it of body) { if (it.type !== 'attr') continue; try { out[it.name] = { v: evalE({ scope: {}, inst: { mod: { variables: {} } } }, it.expr), file: label, line: it.line }; } catch (e) { return { err: D('error', 'Variables not allowed', 'Variables may not be used here.', label, it.line, null, { dir: P.dir(path) }) }; } }
  return { vals: out };
}
function rootVarValues(L, dir, mod, opts) {
  const raw = {}; const diags = []; const src = {};
  for (const [k, v] of Object.entries(L.env || {})) if (k.startsWith('TF_VAR_')) { raw[k.slice(7)] = v; src[k.slice(7)] = 'env'; }
  const files = [];
  if (FS.isFile(L, dir + '/terraform.tfvars')) files.push(['terraform.tfvars', dir + '/terraform.tfvars']);
  for (const n of FS.ls(L, dir).filter(n => /\.auto\.tfvars$/.test(n))) files.push([n, dir + '/' + n]);
  for (const o of opts.varArgs || []) if (o[0] === 'file') files.push([o[1], P.join(opts.cwd || dir, o[1])]);
  for (const [lab, p] of files) { const r = parseTfvars(L, p, lab); if (r.err) { diags.push(r.err); continue; } for (const [k, x] of Object.entries(r.vals)) { if (!mod.variables[k]) { diags.push(D('warning', 'Value for undeclared variable', `The root module does not declare a variable named "${k}" but a value was found in file "${lab}". If you meant to use this value, add a "variable" block to the configuration.\n\nTo silence these warnings, use TF_VAR_... environment variables to provide certain "global" settings to all configurations in your organization. To reduce the verbosity of these warnings, use the -compact-warnings option.`, lab, x.line, null, { dir })); continue; } raw[k] = x.v; src[k] = lab; } }
  for (const o of opts.varArgs || []) if (o[0] === 'var') { const m = /^([A-Za-z_][\w-]*)=([\s\S]*)$/.exec(o[1]); if (!m) { diags.push(D('error', 'Invalid -var option', `The given -var option "${o[1]}" is not correctly specified. Must be a variable name and value separated by an equals sign, like -var="key=value".`)); continue; } if (!mod.variables[m[1]]) { diags.push(D('error', 'Value for undeclared variable', `A variable named "${m[1]}" was assigned on the command line, but the root module does not declare a variable of that name. To use this value, add a "variable" block to the configuration.`)); continue; } let v = m[2]; const vt = typeOf(mod.variables[m[1]].typeE); if (/^[[{]/.test(v.trim()) || ['list', 'map', 'object', 'set'].includes(vt.k)) { try { v = evalE({ scope: {} }, TF.parseExprSrc(v, '<value for var.' + m[1] + '>', 1)); } catch (e) { diags.push(D('error', 'Invalid expression', 'Expected the start of an expression, but found an invalid expression token.')); continue; } } raw[m[1]] = v; src[m[1]] = 'cli'; }
  const vals = {}; const missing = [];
  for (const [n, v] of Object.entries(mod.variables)) {
    let val;
    if (Object.prototype.hasOwnProperty.call(raw, n)) val = raw[n];
    else if (v.hasDefault) { try { val = evalE({ scope: {}, inst: { mod } }, v.defaultE); } catch (e) { diags.push(D('error', 'Invalid default value for variable', e.det || e.message, v.file, v.line, `variable "${n}"`, { dir })); continue; } }
    else { missing.push(n); continue; }
    try { val = conv(val, typeOf(v.typeE), 'var.' + n); } catch (e) { diags.push(D('error', 'Invalid value for input variable', e.det, src[n] && src[n] !== 'cli' && src[n] !== 'env' ? src[n] : v.file, v.line, null, { dir })); continue; }
    vals[n] = val;
  }
  return { vals, diags, missing, src };
}
TF.rootVarValues = rootVarValues;
function checkValidations(PS, inst) {
  for (const v of Object.values(inst.mod.variables)) for (const va of v.validations) {
    if (!va.condE) continue; const ctx = { L: PS.L, PS, inst: { path: inst.path, dir: inst.dir, mod: { variables: { [v.name]: v }, locals: {}, modules: {}, data: {}, resources: {}, resTypes: {} }, vars: { [v.name]: inst.vars[v.name] } }, scope: {} };
    let ok; try { ok = evalE(ctx, va.condE); } catch (e) { if (e instanceof EvalErr) { PS.errors.push(D('error', e.sum, e.det, v.file, va.cline, `variable "${v.name}"`, { dir: inst.dir })); continue; } throw e; }
    if (isUnk(ok) || ok === true) continue;
    let msg = 'Invalid value for variable'; try { msg = va.msgE ? evalE(ctx, va.msgE) : msg; } catch (e) { /* message par défaut */ }
    const val = inst.vars[v.name]; PS.errors.push(D('error', 'Invalid value for variable', `${msg}\n\nThis was checked by the validation rule at ${v.file}:${va.cline},3-12.`, v.file, v.line, null, { dir: inst.dir, valueNote: `var.${v.name} is ${v.sensitive ? '(sensitive value)' : hcl(val)}` }));
  }
}
const mkCtx = (PS, inst, x) => Object.assign({ L: PS.L, PS, inst, scope: {}, sens: false, deps: new Set() }, x || {});
const errAt = (PS, e, file, where, dir) => { if (e instanceof EvalErr) { PS.errors.push(D('error', e.sum, e.det, e.file || file, e.line, where, { dir })); return true; } if (e instanceof CloudErr) { PS.errors.push(D('error', e.message.split(':')[0], e.message, file, null, where, { dir })); return true; } throw e; };
function makePS(L, dir, opts) {
  opts = opts || {};
  const PS = { L, dir, opts, ws: wsCur(L, dir), mods: {}, recs: [], byAddr: {}, memoRes: {}, memoCall: {}, memoLocal: {}, planned: {}, dataVals: {}, dataReads: [], stack: [], errors: [], warnings: [], drift: [], moves: [], imports: [], forgets: [], applied: null, gen: 0, refreshed: [] };
  PS.modAt = d => PS.mods[d] || (PS.mods[d] = loadModule(L, d));
  // ---- portée des valeurs locales
  PS.local = (inst, n, ctx) => { const k = PS.gen + '|' + inst.path + '|' + n; if (!(k in PS.memoLocal)) { if (PS.stack.includes('local.' + inst.path + n)) throw new EvalErr('Cycle', `Cycle: local.${n}`); PS.stack.push('local.' + inst.path + n); const c = mkCtx(PS, inst); try { PS.memoLocal[k] = { v: evalE(c, inst.mod.locals[n].expr), s: c.sens }; } finally { PS.stack.pop(); } } const m = PS.memoLocal[k]; if (m.s && ctx) ctx.sens = true; return m.v; };
  // ---- expansion paresseuse des ressources et des appels de module
  PS.expandRes = (inst, rs) => {
    const k = inst.path + '|' + rs.mode + '|' + rs.type + '.' + rs.name; if (PS.memoRes[k]) return PS.memoRes[k];
    const out = []; PS.memoRes[k] = out; const ctx = mkCtx(PS, inst); const where = `${rs.mode === 'data' ? 'data' : 'resource'} "${rs.type}" "${rs.name}"`;
    const mk = (key, each, cnt) => { const a = { module: inst.mp, mode: rs.mode, type: rs.type, name: rs.name, key }; const rec = { addr: fmtAddr(a), a, rs, inst, each, cnt }; out.push(rec); PS.recs.push(rec); PS.byAddr[rec.addr] = rec; };
    try {
      if (rs.forEachE) {
        const v = evalE(ctx, rs.forEachE);
        if (hasUnk(v)) throw new EvalErr('Invalid for_each argument', 'The "for_each" map includes keys or set values derived from resource attributes that cannot be determined until apply, and so Terraform cannot determine the full set of keys that will identify the instances of this resource.\n\nWhen working with unknown values in for_each, it\'s better to define the map keys statically in your configuration and place apply-time results only in the map values.\n\nAlternatively, you could use the -target planning option to first apply only the resources that the for_each value depends on, and then apply a second time to fully converge.', rs.forEachE.line);
        if (Array.isArray(v) && !v.__set) throw new EvalErr('Invalid for_each argument', `The given "for_each" argument value is unsuitable: the "for_each" argument must be a map, or set of strings, and you have provided a value of type tuple.`, rs.forEachE.line);
        if (v === null) throw new EvalErr('Invalid for_each argument', 'The given "for_each" argument value is unsuitable: the given "for_each" argument value is null. A map, or set of strings is allowed.', rs.forEachE.line);
        if (Array.isArray(v)) for (const s of v) { if (typeof s !== 'string') throw new EvalErr('Invalid for_each set argument', 'The given "for_each" argument value is unsuitable: "for_each" supports maps and sets of strings, but you have provided a set containing type number.', rs.forEachE.line); mk(s, { key: s, value: s }); }
        else for (const kk of Object.keys(v).sort()) mk(kk, { key: kk, value: v[kk] });
      } else if (rs.countE) {
        const v = evalE(ctx, rs.countE); if (isUnk(v)) throw new EvalErr('Invalid count argument', 'The "count" value depends on resource attributes that cannot be determined until apply, so Terraform cannot predict how many instances will be created. To work around this, use the -target argument to first apply only the resources that the count depends on.', rs.countE.line);
        const n = toNum(v, rs.countE.line); if (n < 0 || Math.floor(n) !== n) throw new EvalErr('Invalid count argument', 'The given "count" argument value is unsuitable: must be a whole number greater than or equal to zero.', rs.countE.line);
        for (let i = 0; i < n; i++) mk(i, null, { index: i });
      } else mk(undefined);
    } catch (e) { errAt(PS, e, rs.file, where, inst.dir); }
    return out;
  };
  PS.expandCall = (inst, call) => {
    const k = inst.path + '|module.' + call.name; if (PS.memoCall[k]) return PS.memoCall[k];
    const out = []; PS.memoCall[k] = out; const cdir = P.join(inst.dir, call.source || '.'); const cm = PS.modAt(cdir); const ctx = mkCtx(PS, inst);
    const mk = (key, each, cnt) => {
      const mp = inst.mp.concat([{ name: call.name, key }]); const child = { path: modStr(mp), mp, dir: cdir, mod: cm, parent: inst, call, key, rel: P.rel(PS.dir, cdir), root: PS.dir, vars: {}, varSens: {} };
      for (const [an, a] of Object.entries(call.args)) if (!['source', 'version', 'count', 'for_each', 'providers', 'depends_on'].includes(an) && !cm.variables[an]) PS.errors.push(D('error', 'Unsupported argument', `An argument named "${an}" is not expected here.`, call.file, a.line, `module "${call.name}"`, { dir: inst.dir }));
      for (const [vn, v] of Object.entries(cm.variables)) {
        const a = call.args[vn];
        if (!a && !v.hasDefault) { PS.errors.push(D('error', 'Missing required argument', `The argument "${vn}" is required, but no definition was found.`, call.file, call.line, `module "${call.name}"`, { dir: inst.dir })); child.vars[vn] = null; continue; }
        let memo; Object.defineProperty(child.vars, vn, { enumerable: true, get() { if (memo && memo.g === PS.gen) return memo.v; const c = mkCtx(PS, inst, { each, cnt }); let val; try { val = a ? evalE(c, a.expr) : evalE(mkCtx(PS, child), v.defaultE); val = conv(val, typeOf(v.typeE), `var.${vn}`); } catch (e) { errAt(PS, e, call.file, `module "${call.name}"`, inst.dir); val = UNK; } if (c.sens) child.varSens[vn] = true; memo = { g: PS.gen, v: val }; return val; } });
      }
      out.push(child);
    };
    try {
      if (call.forEachE) { const v = evalE(ctx, call.forEachE); if (hasUnk(v)) throw new EvalErr('Invalid for_each argument', 'The "for_each" map includes keys or set values derived from resource attributes that cannot be determined until apply.', call.forEachE.line); if (Array.isArray(v) && !v.__set) throw new EvalErr('Invalid for_each argument', 'The given "for_each" argument value is unsuitable: the "for_each" argument must be a map, or set of strings, and you have provided a value of type tuple.', call.forEachE.line); if (Array.isArray(v)) v.forEach(s => mk(s, { key: s, value: s })); else Object.keys(v).sort().forEach(kk => mk(kk, { key: kk, value: v[kk] })); }
      else if (call.countE) { const n = toNum(evalE(ctx, call.countE), call.line); for (let i = 0; i < n; i++) mk(i, null, { index: i }); }
      else mk(undefined);
    } catch (e) { errAt(PS, e, call.file, `module "${call.name}"`, inst.dir); }
    return out;
  };
  PS.walkAll = inst => { for (const rs of Object.values(inst.mod.data)) PS.expandRes(inst, rs); for (const rs of Object.values(inst.mod.resources)) PS.expandRes(inst, rs); for (const c of Object.values(inst.mod.modules)) for (const ch of PS.expandCall(inst, c)) { PS.walkAll(ch); checkValidations(PS, ch); } };
  // ---- valeurs référencées
  const pack = (rs, recs, f) => rs.forEachE ? Object.fromEntries(recs.map(r => [r.a.key, f(r)])) : rs.countE ? recs.map(f) : (recs[0] ? f(recs[0]) : null);
  PS.resourceValue = (inst, t, n) => { const rs = inst.mod.resources[t + '.' + n]; const recs = PS.expandRes(inst, rs); return pack(rs, recs, r => PS.instValue(r)); };
  PS.instValue = rec => { if (PS.applied && PS.applied[rec.addr]) return tagRes(PS.applied[rec.addr]); const p = planInstance(PS, rec); return p ? tagRes(p.value) : UNK; };
  PS.dataValue = (inst, t, n) => { const rs = inst.mod.data[t + '.' + n]; const recs = PS.expandRes(inst, rs); return pack(rs, recs, r => readData(PS, r)); };
  PS.moduleValue = (inst, n) => { const call = inst.mod.modules[n]; const chs = PS.expandCall(inst, call); const outv = ch => { const o = {}; for (const [on, od] of Object.entries(ch.mod.outputs)) Object.defineProperty(o, on, { enumerable: true, get() { const c = mkCtx(PS, ch); try { return od.valueE ? evalE(c, od.valueE) : null; } catch (e) { errAt(PS, e, od.file, `output "${on}"`, ch.dir); return UNK; } } }); return o; }; return call.forEachE ? Object.fromEntries(chs.map(c => [c.key, outv(c)])) : call.countE ? chs.map(outv) : (chs[0] ? outv(chs[0]) : null); };
  return PS;
}
const tagRes = v => { if (!isObj(v)) return v; const o = Object.assign({}, v); Object.defineProperty(o, '__res', { value: true }); return o; };
function readData(PS, rec) {
  if (rec.addr in PS.dataVals) return PS.dataVals[rec.addr];
  const sch = DT[rec.a.type]; let val = UNK;
  try { const cfg = evalConfig(PS, rec, sch); if (!hasUnk(cfg.vals)) { val = Object.assign({}, cfg.vals, sch.read(cfg.vals)); PS.dataReads.push({ addr: rec.addr, id: val.id }); } }
  catch (e) { if (e instanceof CloudErr) PS.errors.push(D('error', e.message, '', rec.rs.file, rec.rs.line, `data "${rec.a.type}" "${rec.a.name}"`, { dir: rec.inst.dir, plain: true })); else errAt(PS, e, rec.rs.file, `data "${rec.a.type}" "${rec.a.name}"`, rec.inst.dir); }
  PS.dataVals[rec.addr] = val; return val;
}
function coerceArg(v, a, name, line) {
  if (v === null || v === undefined || isUnk(v)) return v;
  const bad = req => { throw new EvalErr('Incorrect attribute value type', `Inappropriate value for attribute "${name}": ${req} required.`, line); };
  switch (a.t) {
    case 's': if (typeof v === 'string') return v; if (typeof v === 'number' || typeof v === 'boolean') return String(v); return bad('string');
    case 'n': if (typeof v === 'number') return v; if (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v)) return Number(v); return bad('number');
    case 'b': if (typeof v === 'boolean') return v; if (v === 'true' || v === 'false') return v === 'true'; return bad('bool required');
    case 'map': if (!isObj(v)) return bad('map of string'); { const o = {}; for (const k of Object.keys(v)) { if (isUnk(v[k])) { o[k] = v[k]; continue; } if (v[k] !== null && typeof v[k] === 'object') bad('map of string'); o[k] = v[k] === null ? null : String(v[k]); } return o; }
    case 'set': if (!Array.isArray(v)) return bad('set of string'); return v.some(isUnk) ? v : Array.from(new Set(v.map(String))).sort();
    case 'list': if (!Array.isArray(v)) return bad('list of string'); return v;
  }
  return v;
}
function evalBlockBody(PS, ctx, sch, body, where, file, dir, sensKeys, prefix) {
  const vals = {}; const A1 = attrsOf(body), B1 = blocksOf(body);
  for (const [k, a] of Object.entries(sch.args)) { if (!A1[k]) continue; const c = Object.assign({}, ctx, { sens: false }); let v = evalE(c, A1[k].expr); if (c.sens || a.sens) sensKeys.add(prefix + k); c.deps.forEach(d => ctx.deps.add(d)); vals[k] = coerceArg(v, a, k, A1[k].line); }
  for (const [k, bs] of Object.entries(sch.blocks || {})) { if (!B1[k]) continue; vals[k] = B1[k].map(b => evalBlockBody(PS, ctx, bs, b.body, where, file, dir, sensKeys, prefix + k + '.')); }
  return vals;
}
function evalConfig(PS, rec, sch) {
  const ctx = mkCtx(PS, rec.inst, { each: rec.each, cnt: rec.cnt }); const sensKeys = new Set();
  const vals = evalBlockBody(PS, ctx, sch, rec.rs.block.body, null, rec.rs.file, rec.inst.dir, sensKeys, '');
  if (rec.rs.dependsOn && rec.rs.dependsOn.expr.k === 'list') for (const x of rec.rs.dependsOn.expr.items) { const a = travAddr(x); if (a) ctx.deps.add((rec.inst.path ? rec.inst.path + '.' : '') + a); }
  return { vals, sens: sensKeys, deps: Array.from(ctx.deps) };
}
TF.evalConfig = evalConfig;
function provCfg(PS) {
  const root = PS.root; const pc = { aws: { region: null, default_tags: {} } };
  const p = root.mod.providers.aws; const ctx = mkCtx(PS, root);
  if (p) { try { if (p.attrs.region) pc.aws.region = evalE(ctx, p.attrs.region.expr); for (const dt of p.blocks.default_tags || []) { const a = attrsOf(dt.body); if (a.tags) pc.aws.default_tags = evalE(ctx, a.tags.expr) || {}; } for (const k of Object.keys(p.attrs)) if (!['region', 'profile', 'alias', 'shared_config_files', 'shared_credentials_files', 'assume_role', 'allowed_account_ids', 'skip_credentials_validation'].includes(k)) PS.errors.push(D('error', 'Unsupported argument', `An argument named "${k}" is not expected here.`, p.file, p.attrs[k].line, 'provider "aws"', { dir: PS.dir })); } catch (e) { errAt(PS, e, p.file, 'provider "aws"', PS.dir); } }
  if (!pc.aws.region && (PS.L.env || {}).AWS_REGION) pc.aws.region = PS.L.env.AWS_REGION;
  if (pc.aws.region && pc.aws.region !== 'eu-west-3' && !isUnk(pc.aws.region)) pc.aws.otherRegion = true;
  return pc;
}
const dtags = PS => (PS.prov && PS.prov.aws.default_tags) || {};
function relevantKeys(sch) { return Object.keys(sch.args).concat(Object.keys(sch.blocks || {})).concat(sch.notags ? [] : ['tags_all']); }
function stateFromCloud(PS, sch, obj, prev) {
  const a = clone(obj); if (!sch.notags) { const all = obj.tags_all || {}; const d = dtags(PS); const t = {}; for (const [k, v] of Object.entries(all)) if (!(k in d) || d[k] !== v) t[k] = v; a.tags = Object.keys(t).length ? t : (prev && prev.tags && !Object.keys(prev.tags).length ? {} : null); a.tags_all = all; }
  return a;
}
const tagsEq = (a, b) => eq(a && Object.keys(a).length ? a : null, b && Object.keys(b).length ? b : null);
function diffKeys(sch, a, b) { return relevantKeys(sch).filter(k => (k === 'tags' || k === 'tags_all') ? !tagsEq(a[k], b[k]) : !eq(a[k] === undefined ? null : a[k], b[k] === undefined ? null : b[k])); }
TF.diffKeys = diffKeys;
function cloudFind(L, t, attrs) { const sch = RT[t]; const key = sch.imp === 'bucket' ? (attrs.bucket || attrs.id) : attrs.id; return byType(L, t)[key] || null; }
function cloudImport(L, t, id) { const sch = RT[t]; if (sch.imp === 'identifier') return Object.values(byType(L, t)).find(o => o.identifier === id) || null; return byType(L, t)[id] || null; }
TF.cloudFind = cloudFind; TF.cloudImport = cloudImport;
function buildPlanned(PS, rec, sch, cfg, prior) {
  const pl = {}; const v = cfg.vals; const replace = !prior;
  const fill = (s, val, pri) => { const o = {}; for (const [k, a] of Object.entries(s.args)) { if (val[k] !== undefined && val[k] !== null) o[k] = val[k]; else if (a.oc) o[k] = pri && pri[k] !== undefined ? pri[k] : UNK; else o[k] = a.def !== undefined ? a.def : null; }
    for (const [k, bs] of Object.entries(s.blocks || {})) { if (val[k]) o[k] = val[k].map((b, i) => fill(bs, b, pri && pri[k] && pri[k][i])); else if (bs.oc) o[k] = pri && pri[k] ? pri[k] : UNK; else o[k] = []; }
    return o; };
  Object.assign(pl, fill(sch, v, prior));
  if (!sch.notags) { const t = v.tags && Object.keys(v.tags).length ? v.tags : (v.tags ? {} : null); pl.tags = t; pl.tags_all = hasUnk(t) ? UNK : Object.assign({}, dtags(PS), t || {}); if (!prior && !Object.keys(pl.tags_all).length) pl.tags_all = UNK; }
  for (const c of sch.comp) pl[c] = prior && prior[c] !== undefined ? prior[c] : UNK;
  if (sch.args.region && (v.region === undefined || v.region === null)) pl.region = prior && prior.region ? prior.region : (PS.prov && PS.prov.aws.region) || TF.REGION;
  return pl;
}
function applyIgnore(sch, pl, prior, ig) {
  if (!prior || !ig || (Array.isArray(ig) && !ig.length)) return;
  if (ig === 'all') { for (const k of relevantKeys(sch)) if (k !== 'tags_all') pl[k] = clone(prior[k]); if (!sch.notags) pl.tags_all = clone(prior.tags_all); return; }
  for (const p of ig) { const m = /^(\w+)(?:\["([^"]+)"\]|\.(\w+))?$/.exec(p); if (!m) continue; const [, k, sub1, sub2] = m; const sub = sub1 || sub2;
    if (!sub) { pl[k] = clone(prior[k]); if (k === 'tags' && !sch.notags) pl.tags_all = clone(prior.tags_all); continue; }
    if (k === 'tags' || isObj(pl[k])) { const cur = Object.assign({}, pl[k] || {}); if (prior[k] && sub in prior[k]) cur[sub] = prior[k][sub]; else delete cur[sub]; pl[k] = Object.keys(cur).length ? cur : (pl[k] ? {} : null); if (k === 'tags' && pl.tags_all && !isUnk(pl.tags_all)) { const ta = Object.assign({}, pl.tags_all); if (prior.tags_all && sub in prior.tags_all) ta[sub] = prior.tags_all[sub]; else delete ta[sub]; pl.tags_all = ta; } } }
}
function planInstance(PS, rec, fresh) {
  if (!fresh && PS.planned[rec.addr]) return PS.planned[rec.addr];
  if (PS.stack.includes(rec.addr)) { PS.errors.push(D('error', 'Cycle: ' + PS.stack.concat([rec.addr]).join(', '), 'Terraform found a dependency cycle between these resources.')); return null; }
  PS.stack.push(rec.addr);
  try {
    const sch = RT[rec.a.type]; const where = `resource "${rec.a.type}" "${rec.a.name}"`;
    const prior = PS.priorMap[rec.addr] ? PS.priorMap[rec.addr].attrs : null;
    let cfg; try { cfg = evalConfig(PS, rec, sch); } catch (e) { errAt(PS, e, rec.rs.file, where, rec.inst.dir); const p = { addr: rec.addr, rec, action: 'error', value: UNK }; PS.planned[rec.addr] = p; return p; }
    if (sch.check) { const m = sch.check(cfg.vals); if (m) PS.errors.push(D('error', m, '', rec.rs.file, rec.rs.line, where, { dir: rec.inst.dir, plain: true, withAddr: rec.addr })); }
    if (rec.a.type === 'aws_instance' && typeof cfg.vals.instance_type === 'string' && !ITYPES[cfg.vals.instance_type]) PS.warnings.push(D('warning', 'Instance type not offered', `The instance type "${cfg.vals.instance_type}" is not offered in eu-west-3 for this simulation (available: ${Object.keys(ITYPES).join(', ')}). The apply will fail.`, rec.rs.file, rec.rs.line, where, { dir: rec.inst.dir }));
    let pl = buildPlanned(PS, rec, sch, cfg, prior); let action, changed = [], fnKeys = [];
    if (!prior) action = 'create';
    else {
      applyIgnore(sch, pl, prior, rec.rs.lifecycle.ignore_changes);
      changed = diffKeys(sch, pl, prior).filter(k => !(isUnk(pl[k]) && prior[k] !== undefined && (sch.args[k] && sch.args[k].oc)));
      fnKeys = changed.filter(k => (sch.args[k] && sch.args[k].fn) || (sch.blocks && sch.blocks[k] && (sch.blocks[k].fn || blockFn(sch.blocks[k], pl[k], prior[k]))));
      const forced = (PS.opts.replace || []).includes(rec.addr) || (PS.tainted || []).includes(rec.addr);
      if (fnKeys.length || forced) { action = 'replace'; pl = buildPlanned(PS, rec, sch, cfg, null); for (const k of Object.keys(sch.args)) if (sch.args[k].oc && (cfg.vals[k] === undefined || cfg.vals[k] === null)) pl[k] = UNK; if (forced && !fnKeys.length) PS.forcedReplace = (PS.forcedReplace || []).concat([rec.addr]); }
      else action = changed.length ? 'update' : 'noop';
    }
    if ((action === 'replace') && rec.rs.lifecycle.prevent_destroy) PS.errors.push(D('error', 'Instance cannot be destroyed', `Resource ${rec.addr} has lifecycle.prevent_destroy set, but the plan calls for this resource to be destroyed. To avoid this error and continue with the plan, either disable lifecycle.prevent_destroy or reduce the scope of the plan using the -target option.`, rec.rs.file, rec.rs.line, where, { dir: rec.inst.dir }));
    const sens = Array.from(cfg.sens).concat(sch.sensComp || []);
    const p = { addr: rec.addr, a: rec.a, rec, action, prior, planned: pl, value: pl, changed, fnKeys, deps: cfg.deps, sens, cbd: rec.rs.lifecycle.create_before_destroy, taint: (PS.tainted || []).includes(rec.addr), cfg: cfg.vals, imported: PS.priorMap[rec.addr] && PS.priorMap[rec.addr].imported, movedFrom: PS.priorMap[rec.addr] && PS.priorMap[rec.addr].movedFrom };
    if (!fresh) PS.planned[rec.addr] = p;
    return p;
  } finally { PS.stack.pop(); }
}
function blockFn(bs, a, b) { if (!bs.args) return false; const x = (a || [])[0] || {}, y = (b || [])[0] || {}; return Object.keys(bs.args).some(k => bs.args[k].fn && !eq(x[k], y[k]) && !isUnk(x[k])); }
TF.planInstance = planInstance; TF.mkCtx = mkCtx;

// ===================================================================== plan complet
const DEL_ORDER = ['aws_db_instance', 'aws_instance', 'aws_vpc_security_group_ingress_rule', 'aws_vpc_security_group_egress_rule', 'aws_s3_bucket_versioning', 'aws_s3_bucket_public_access_block', 'aws_s3_bucket_server_side_encryption_configuration', 'aws_security_group', 'aws_subnet', 'aws_s3_bucket', 'aws_vpc', 'random_password', 'random_id'];
function plan(L, dir, opts) {
  opts = opts || {}; const PS = makePS(L, dir, opts);
  const root = PS.modAt(dir); const diags = validateModule(L, root);
  for (const c of collectModuleCalls(L, root)) if (c.local && FS.isDir(L, c.dir)) diags.push(...validateModule(L, PS.modAt(c.dir)));
  PS.warnings.push(...diags.filter(d => d.sev === 'warning')); if (diags.some(d => d.sev === 'error')) { PS.errors.push(...diags.filter(d => d.sev === 'error')); return PS; }
  const ic = initCheck(L, dir, root, 'plan'); if (ic.length) { PS.errors.push(...ic); return PS; }
  if (!root.tfFiles.length) { PS.errors.push(D('error', 'No configuration files', 'Plan requires configuration to be present. Planning without a configuration would mark everything for destruction, which is normally not what is desired. If you would like to destroy everything, run plan with the -destroy option. Otherwise, create a Terraform configuration file (.tf file) and try again.')); return PS; }
  if (root.terraform.required_version && root.terraform.required_version.v && !vmatch(TFV, root.terraform.required_version.v)) { PS.errors.push(D('error', 'Unsupported Terraform Core version', `This configuration does not support Terraform version ${TFV}. To proceed, either choose another supported Terraform version or update this version constraint. Version constraints are normally set for good reason, so updating the constraint may lead to other errors or unexpected behavior.`, root.terraform.required_version.file, root.terraform.required_version.line, 'terraform', { dir })); return PS; }
  const rv = rootVarValues(L, dir, root, opts); PS.warnings.push(...rv.diags.filter(d => d.sev === 'warning'));
  if (rv.diags.some(d => d.sev === 'error')) { PS.errors.push(...rv.diags.filter(d => d.sev === 'error')); return PS; }
  if (rv.missing.length) { if (opts.input === false) { for (const n of rv.missing) PS.errors.push(D('error', 'No value for required variable', `The root module input variable "${n}" is not set, and has no default value. Use a -var or -var-file command line argument to provide a value for this variable.`, root.variables[n].file, root.variables[n].line, null, { dir })); return PS; } PS.askVar = rv.missing[0]; PS.askVarDef = root.variables[rv.missing[0]]; return PS; }
  PS.root = { path: '', mp: [], dir, mod: root, vars: rv.vals, varSens: {}, rel: '.', root: dir };
  checkValidations(PS, PS.root); if (PS.errors.length) return PS;
  PS.prov = provCfg(PS); if (PS.errors.length) return PS;
  const usesAws = Object.keys(needProviders(L, root)).includes('hashicorp/aws') || collectModuleCalls(L, root).length;
  if (usesAws && !PS.prov.aws.region) { PS.errors.push(D('error', 'Missing required argument', 'The argument "region" is required, but was not set.', root.providers.aws ? root.providers.aws.file : null, root.providers.aws ? root.providers.aws.line : null, 'provider "aws"', { dir })); return PS; }
  // ---- état antérieur + rafraîchissement
  const rs0 = readState(L, dir, PS.ws); if (rs0.err) { PS.errors.push(D('error', 'Failed to load state', rs0.err)); return PS; }
  PS.stateBefore = rs0.st; const prior = rs0.st ? clone(rs0.st) : newState(L, dir); PS.priorState = prior;
  PS.priorMap = {}; PS.tainted = []; for (const i of instances(prior)) if (i.mode === 'managed') { PS.priorMap[i.addr] = { attrs: i.attrs, type: i.type, deps: i.deps, sens: i.sens }; if (i.i.status === 'tainted') PS.tainted.push(i.addr); }
  if (opts.refresh !== false) for (const [addr, pi] of Object.entries(PS.priorMap)) {
    const sch = RT[pi.type]; if (!sch) continue; PS.refreshed.push({ addr, id: pi.attrs.id }); if (sch.local) continue;
    const obj = cloudFind(L, pi.type, pi.attrs);
    if (!obj) { PS.drift.push({ addr, kind: 'deleted', before: pi.attrs, type: pi.type }); delete PS.priorMap[addr]; continue; }
    const now2 = stateFromCloud(PS, sch, obj, pi.attrs); const dk = diffKeys(sch, now2, pi.attrs);
    if (dk.length) PS.drift.push({ addr, kind: 'changed', before: pi.attrs, after: now2, keys: dk, type: pi.type });
    pi.attrs = now2;
  }
  // ---- moved (explicites puis implicites count/sans count)
  const allMoved = []; const collect = (m, prefix) => { for (const mv of m.moved) allMoved.push({ from: (prefix ? prefix + '.' : '') + mv.from, to: (prefix ? prefix + '.' : '') + mv.to, file: mv.file, line: mv.line, dir: m.dir }); };
  collect(root, ''); PS.walkAll(PS.root);
  for (const mi of Object.values(PS.memoCall).flat()) collect(mi.mod, mi.path);
  for (const mv of allMoved) {
    const fromKeys = Object.keys(PS.priorMap).filter(a => a === mv.from || a.startsWith(mv.from + '[') || a.startsWith(mv.from + '.'));
    for (const fa of fromKeys) { const ta = mv.to + fa.slice(mv.from.length); if (PS.priorMap[ta]) { if (fa !== ta) PS.errors.push(D('error', 'Ambiguous move statements', `A statement at ${mv.file}:${mv.line},1 declared that ${fa} moved to ${ta}, but there is already a resource instance at that address in the current state. Each resource instance can have only one address.`, mv.file, mv.line, null, { dir: mv.dir })); continue; } PS.priorMap[ta] = Object.assign({}, PS.priorMap[fa], { movedFrom: fa, type: parseAddr(ta).type }); delete PS.priorMap[fa]; PS.moves.push({ from: fa, to: ta }); }
  }
  for (const rec of PS.recs.filter(r => r.a.mode === 'managed')) {
    if (PS.priorMap[rec.addr]) continue; const base = fmtAddr(Object.assign({}, rec.a, { key: undefined }));
    if (rec.a.key === undefined && PS.priorMap[base + '[0]'] && !rec.rs.countE) { PS.priorMap[rec.addr] = Object.assign({}, PS.priorMap[base + '[0]'], { movedFrom: base + '[0]' }); delete PS.priorMap[base + '[0]']; PS.moves.push({ from: base + '[0]', to: rec.addr, implicit: true }); }
    else if (rec.a.key === 0 && PS.priorMap[base] && rec.rs.countE) { PS.priorMap[rec.addr] = Object.assign({}, PS.priorMap[base], { movedFrom: base }); delete PS.priorMap[base]; PS.moves.push({ from: base, to: rec.addr, implicit: true }); }
  }
  // ---- import (blocs import) et génération de configuration
  const gen = [];
  for (const im of root.imports) {
    if (PS.priorMap[im.to]) continue; const pa = parseAddr(im.to); if (!pa || !pa.type) continue;
    let idv; try { idv = evalE(mkCtx(PS, PS.root), im.idE); } catch (e) { errAt(PS, e, im.file, null, dir); continue; }
    if (isUnk(idv)) { PS.errors.push(D('error', 'Invalid import id argument', 'The import block "id" argument depends on resource attributes that cannot be determined until apply, so Terraform cannot plan to import this resource.', im.file, im.line, null, { dir })); continue; }
    const sch = RT[pa.type]; if (!sch) { PS.errors.push(D('error', 'Invalid resource type', `The provider hashicorp/${TF.provOf(pa.type)} does not support resource type "${pa.type}".`, im.file, im.line, null, { dir })); continue; }
    const obj = cloudImport(L, pa.type, String(idv));
    if (!obj) { PS.errors.push(D('error', 'Cannot import non-existent remote object', `While attempting to import an existing object to "${im.to}", the provider detected that no object exists with the given id. Only pre-existing objects can be imported; check that the id is correct and that it is associated with the provider's configured region or endpoint, or use "terraform apply" to create a new remote object for this resource.`, im.file, im.line, null, { dir })); continue; }
    if (!PS.byAddr[im.to]) { if (opts.genConfig) gen.push({ addr: im.to, a: pa, obj, sch, id: String(idv) }); else PS.errors.push(D('error', 'Configuration for import target does not exist', `The configuration for the given import target ${im.to} does not exist. If you wish to automatically generate config for this resource, use the -generate-config-out option within terraform plan. Otherwise, make sure the target resource exists within your configuration. For example:\n\n  terraform plan -generate-config-out=generated.tf`, im.file, im.line, null, { dir })); continue; }
    PS.priorMap[im.to] = { attrs: stateFromCloud(PS, sch, obj, null), type: pa.type, imported: String(idv) }; PS.imports.push({ addr: im.to, id: String(idv) });
  }
  if (gen.length) {
    const out = P.join(opts.cwd || dir, opts.genConfig); if (FS.isFile(L, out)) { PS.errors.push(D('error', 'Target generated file already exists', `Terraform can only write generated config into a new file. Either choose a different target location or move all existing configuration out of the target file, delete it and try again.`)); return PS; }
    FS.write(L, out, '# __generated__ by Terraform\n# Please review these resources and move them into your main configuration files.\n' + gen.map(g => `\n# __generated__ by Terraform from "${g.id}"\n` + genConfig(g.a, g.sch, g.obj)).join(''));
    PS.generated = { path: out, n: gen.length }; PS.warnings.push(D('warning', 'Config generation is experimental', `Generating configuration during import is currently experimental, and the generated configuration format may change in future versions.`));
    const again = plan(L, dir, Object.assign({}, opts, { genConfig: null, _regen: true })); again.generated = PS.generated; again.warnings.unshift(...PS.warnings); return again;
  }
  if (PS.errors.length) return PS;
  // ---- removed : oublier sans détruire
  for (const rm of root.removed) for (const a of Object.keys(PS.priorMap).filter(x => x === rm.from || x.startsWith(rm.from + '[') || x.startsWith(rm.from + '.'))) {
    if (PS.byAddr[a]) { PS.errors.push(D('error', 'Removed resource still exists', `This statement declares that ${rm.from} was removed, but it is still declared in configuration.`, rm.file, rm.line, null, { dir })); continue; }
    if (!rm.destroy) { PS.forgets.push({ addr: a, attrs: PS.priorMap[a].attrs, type: PS.priorMap[a].type }); delete PS.priorMap[a]; }
  }
  // ---- diff de chaque instance configurée
  const acts = [];
  if (opts.refreshOnly) { PS.actions = []; PS.outputs = planOutputs(PS); PS.done = true; return PS; }
  for (const rec of PS.recs.filter(r => r.a.mode === 'managed')) { const p = planInstance(PS, rec); if (p) acts.push(p); }
  for (const rec of PS.recs.filter(r => r.a.mode === 'data')) readData(PS, rec);
  for (const [addr, pi] of Object.entries(PS.priorMap)) if (!PS.byAddr[addr]) {
    const a = parseAddr(addr); const why = !a.module.length || PS.recs.some(r => r.inst.path === modStr(a.module)) ? (PS.recs.some(r => fmtAddr(Object.assign({}, r.a, { key: undefined })) === fmtAddr(Object.assign({}, a, { key: undefined }))) ? (a.hasKey ? `its key ${keyStr(a.key)} is not in for_each map` : 'resource does not use count') : `${fmtAddr(Object.assign({}, a, { key: undefined }))} is not in configuration`) : `${modStr(a.module)} is not in configuration`;
    acts.push({ addr, a, action: 'delete', prior: pi.attrs, planned: null, why, type: pi.type, deps: pi.deps || [], sens: pi.sens || [] });
  }
  if (opts.destroy) { for (const p of acts) { if (p.action === 'noop' || p.action === 'update' || p.action === 'replace') { if (p.prior) { p.action = 'delete'; if (p.rec && p.rec.rs.lifecycle.prevent_destroy) PS.errors.push(D('error', 'Instance cannot be destroyed', `Resource ${p.addr} has lifecycle.prevent_destroy set, but the plan calls for this resource to be destroyed. To avoid this error and continue with the plan, either disable lifecycle.prevent_destroy or reduce the scope of the plan using the -target option.`, p.rec.rs.file, p.rec.rs.line, `resource "${p.a.type}" "${p.a.name}"`, { dir: p.rec.inst.dir })); } } else if (p.action === 'create') p.action = 'skip'; } }
  let list = acts.filter(p => p.action !== 'skip' && p.action !== 'error');
  if (opts.targets && opts.targets.length) {
    const want = new Set(); const add = a => { if (want.has(a)) return; want.add(a); const p = list.find(x => x.addr === a); for (const d of (p && p.deps) || []) for (const q of list) if (q.addr === d || q.addr.startsWith(d + '[') || q.addr.startsWith(d + '.')) add(q.addr); };
    for (const t of opts.targets) for (const q of list) if (q.addr === t || q.addr.startsWith(t + '[') || q.addr.startsWith(t + '.')) add(q.addr);
    list = list.filter(p => want.has(p.addr) || p.action === 'noop'); list.forEach(p => { if (!want.has(p.addr)) p.action = 'noop'; });
    PS.warnings.push(D('warning', 'Resource targeting is in effect', `You are creating a plan with the -target option, which means that the result of this plan may not represent all of the changes requested by the current configuration.\n\nThe -target option is not for routine use, and is provided only for exceptional situations such as recovering from errors or mistakes, or when Terraform specifically suggests to use it as part of an error message.`));
  }
  PS.actions = list; PS.outputs = planOutputs(PS); PS.done = true;
  return PS;
}
TF.plan = plan;
function planOutputs(PS) {
  const out = {}; const prev = (PS.stateBefore && PS.stateBefore.outputs) || {};
  for (const [n, o] of Object.entries(PS.root.mod.outputs)) {
    if (!o.valueE) continue; const c = mkCtx(PS, PS.root); let v;
    try { v = evalE(c, o.valueE); } catch (e) { errAt(PS, e, o.file, `output "${n}"`, PS.dir); continue; }
    if (c.sens && !c.unsens && !o.sensitive) { PS.errors.push(D('error', 'Output refers to sensitive values', 'To reduce the risk of accidentally exporting sensitive data that was intended to be only internal, Terraform requires that any root module output containing sensitive data be explicitly marked as sensitive, to confirm your intent.\n\nIf you do intend to export this data, annotate the output value as sensitive by adding the following argument:\n    sensitive = true', o.file, o.line, null, { dir: PS.dir })); continue; }
    out[n] = { v, sensitive: o.sensitive || false, old: prev[n] ? prev[n].value : undefined, had: !!prev[n] };
  }
  for (const n of Object.keys(prev)) if (!out[n]) out[n] = { v: undefined, removed: true, old: prev[n].value, had: true, sensitive: prev[n].sensitive };
  return out;
}
function counts(PS) { const c = { add: 0, chg: 0, del: 0, imp: PS.imports.length, forget: PS.forgets.length, mov: PS.moves.filter(m => !m.implicit || true).length }; for (const p of PS.actions || []) { if (p.action === 'create') c.add++; else if (p.action === 'update') c.chg++; else if (p.action === 'delete') c.del++; else if (p.action === 'replace') { c.add++; c.del++; } } return c; }
TF.counts = counts;
function hasChanges(PS) { const c = counts(PS); return !!(c.add || c.chg || c.del || c.imp || c.forget || PS.moves.length || Object.values(PS.outputs || {}).some(o => o.removed || !o.had || !eq(o.v, o.old))); }
TF.hasChanges = hasChanges;
function genConfig(a, sch, obj) {
  const lines = []; const ks = Object.keys(sch.args).filter(k => obj[k] !== undefined && obj[k] !== null && obj[k] !== '' && !(Array.isArray(obj[k]) && !obj[k].length) && !(isObj(obj[k]) && !Object.keys(obj[k]).length));
  if (!sch.notags) { if (obj.tags_all && Object.keys(obj.tags_all).length) { if (!ks.includes('tags')) ks.push('tags'); } }
  const vals = Object.assign({}, obj); if (!sch.notags) vals.tags = obj.tags_all && Object.keys(obj.tags_all).length ? obj.tags_all : null;
  const w = Math.max(0, ...ks.filter(k => !isObj(vals[k])).map(k => k.length));
  for (const k of ks.sort()) { if (vals[k] === null || vals[k] === undefined) continue; if (isObj(vals[k])) lines.push(`  ${k} = ${hclIn(vals[k], '  ')}`); else lines.push(`  ${pad(k, w)} = ${hclIn(vals[k], '  ')}`); }
  for (const [k, bs] of Object.entries(sch.blocks || {})) for (const b of obj[k] || []) { lines.push(`  ${k} {`); const bk = Object.keys(bs.args).filter(x => b[x] !== undefined && b[x] !== null && b[x] !== ''); const bw = Math.max(0, ...bk.map(x => x.length)); for (const x of bk) lines.push(`    ${pad(x, bw)} = ${hclIn(b[x], '    ')}`); lines.push('  }'); }
  return `resource "${a.type}" "${a.name}" {\n${lines.join('\n')}\n}\n`;
}
function hclIn(v, ind) { if (typeof v === 'string') return JSON.stringify(v); if (typeof v !== 'object' || v === null) return String(v); if (Array.isArray(v)) return '[' + v.map(x => hclIn(x, ind)).join(', ') + ']'; const ks = Object.keys(v).sort(); const w = Math.max(...ks.map(k => (/^[A-Za-z_][\w-]*$/.test(k) ? k : JSON.stringify(k)).length)); return '{\n' + ks.map(k => `${ind}  ${pad(/^[A-Za-z_][\w-]*$/.test(k) ? k : JSON.stringify(k), w)} = ${hclIn(v[k], ind + '  ')}`).join('\n') + `\n${ind}}`; }
TF.genConfig = genConfig;

// ===================================================================== application du plan
function opApply(L, PS, p, log, t) {
  const sch = RT[p.a.type]; const a = p.a; const st = PS.newState; const short = p.addr;
  const fresh = p.rec ? planInstance(PS, p.rec, true) : p;
  const pl = fresh.planned; if (p.action !== 'delete' && hasUnk(fresh.cfg)) return 'defer';
  const sensPaths = (fresh.sens || []).filter(x => !x.includes('.')).map(k => [{ type: 'get_attr', value: k }]);
  const args = {}; for (const k of Object.keys(sch.args)) if (!isUnk(pl[k])) args[k] = stripUnk(pl[k]); for (const k of Object.keys(sch.blocks || {})) if (!isUnk(pl[k])) args[k] = stripUnk(pl[k]);
  if (!sch.notags) { args.tags = pl.tags; args.tags_all = isUnk(pl.tags_all) ? Object.assign({}, dtags(PS), pl.tags || {}) : pl.tags_all; }
  const secs = s => `${s}s`;
  if (p.action === 'create' || p.action === 'replace') {
    if (p.action === 'replace' && !p.cbd) { log.push(`${short}: Destroying... [id=${p.prior.id}]`); const old = cloudFind(L, a.type, p.prior); if (old && sch.del) sch.del(L, old); if (old) delete byType(L, a.type)[sch.imp === 'bucket' ? (old.bucket || old.id) : old.id]; log.push(`${short}: Destruction complete after ${secs(1)}`); }
    log.push(`${short}: Creating...`); tick(L, 2);
    const extra = sch.create(L, args); const full = Object.assign({}, args, extra);
    for (const [k, ar] of Object.entries(sch.args)) if (full[k] === undefined) full[k] = ar.def !== undefined ? ar.def : null;
    for (const c of sch.comp) if (full[c] === undefined) full[c] = null;
    if (!sch.local) byType(L, a.type)[sch.imp === 'bucket' ? (full.bucket || full.id) : full.id] = clone(full);
    if (p.action === 'replace' && p.cbd) { log.push(`${short}: Destroying... [id=${p.prior.id}] (deposed object)`); const old = cloudFind(L, a.type, p.prior); if (old && sch.del) sch.del(L, old); log.push(`${short}: Destruction complete after ${secs(1)}`); }
    setInst(st, a, stateFromCloud(PS, sch, full, null), fresh.deps.filter(d => d !== p.addr), sensPaths); PS.applied[p.addr] = st && findInst(st, p.addr).attrs;
    log.push(`${short}: Creation complete after ${secs(a.type === 'aws_db_instance' ? 312 : a.type === 'aws_instance' ? 13 : 1)} [id=${full.id}]`); return 'ok';
  }
  if (p.action === 'update') {
    log.push(`${short}: Modifying... [id=${p.prior.id}]`); tick(L, 2);
    const cur = cloudFind(L, a.type, p.prior); const full = Object.assign({}, cur || p.prior, args);
    if (sch.update) sch.update(L, full);
    if (!sch.local) byType(L, a.type)[sch.imp === 'bucket' ? (full.bucket || full.id) : full.id] = clone(full);
    setInst(st, a, stateFromCloud(PS, sch, full, p.prior), fresh.deps.filter(d => d !== p.addr), sensPaths); PS.applied[p.addr] = findInst(st, p.addr).attrs;
    log.push(`${short}: Modifications complete after ${secs(a.type === 'aws_instance' && p.changed.includes('instance_type') ? 42 : 1)} [id=${full.id}]`); return 'ok';
  }
  if (p.action === 'delete') {
    log.push(`${short}: Destroying... [id=${p.prior.id}]`); tick(L, 1); const old = cloudFind(L, a.type, p.prior);
    if (old && sch.del) sch.del(L, old); if (old) delete byType(L, a.type)[sch.imp === 'bucket' ? (old.bucket || old.id) : old.id];
    delInst(st, p.addr); log.push(`${short}: Destruction complete after ${secs(1)}`); return 'ok';
  }
  return 'ok';
}
function stripUnk(v) { if (isUnk(v)) return undefined; if (Array.isArray(v)) return v.map(stripUnk); if (isObj(v)) { const o = {}; for (const k of Object.keys(v)) { const x = stripUnk(v[k]); if (x !== undefined) o[k] = x; } return o; } return v; }
function apply(L, PS) {
  const log = []; const errs = []; PS.applied = {}; PS.applyErrors = errs;
  const st = clone(PS.priorState); st.resources = [];
  for (const [addr, pi] of Object.entries(PS.priorMap)) { const a = parseAddr(addr); setInst(st, a, pi.attrs, pi.deps, pi.sens); PS.applied[addr] = pi.attrs; }
  for (const f of PS.forgets) delete PS.applied[f.addr];
  PS.newState = st;
  for (const im of PS.imports) { log.push(`${im.addr}: Importing... [id=${im.id}]`); log.push(`${im.addr}: Import complete [id=${im.id}]`); }
  const work = (PS.actions || []).filter(p => ['create', 'update', 'replace'].includes(p.action));
  const dels = (PS.actions || []).filter(p => p.action === 'delete').sort((x, y) => DEL_ORDER.indexOf(x.a.type) - DEL_ORDER.indexOf(y.a.type));
  for (const p of work) if (p.action === 'replace' || p.action === 'create') delete PS.applied[p.addr];
  let pending = work.slice(); let guard = 0;
  const failed = new Set();
  while (pending.length && guard++ < 50) {
    let progress = false;
    for (const p of pending.slice()) {
      if (p.deps.some(d => pending.some(q => q !== p && (q.addr === d || q.addr.startsWith(d + '[') || q.addr.startsWith(d + '.'))))) continue;
      PS.gen++;
      try { const r = opApply(L, PS, p, log); if (r === 'defer') continue; }
      catch (e) { if (!(e instanceof CloudErr)) throw e; errs.push(D('error', e.message, '', p.rec ? p.rec.rs.file : null, p.rec ? p.rec.rs.line : null, `resource "${p.a.type}" "${p.a.name}"`, { dir: p.rec ? p.rec.inst.dir : PS.dir, plain: true, withAddr: p.addr })); failed.add(p.addr); if (p.action === 'replace' && !p.cbd) delInst(st, p.addr); }
      pending = pending.filter(q => q !== p); progress = true;
      if (failed.size) { pending = pending.filter(q => !q.deps.some(d => Array.from(failed).some(f => f === d || f.startsWith(d + '[') || f.startsWith(d + '.')))); }
    }
    if (!progress) break;
  }
  for (const p of dels) { try { opApply(L, PS, p, log); } catch (e) { if (!(e instanceof CloudErr)) throw e; errs.push(D('error', e.message, '', null, null, null, { plain: true, withAddr: p.addr })); } }
  for (const f of PS.forgets) delInst(st, f.addr);
  PS.gen++; const outs = {};
  for (const [n, o] of Object.entries(PS.root.mod.outputs)) { if (!o.valueE) continue; const c = mkCtx(PS, PS.root); try { const v = evalE(c, o.valueE); if (!hasUnk(v) && v !== null) outs[n] = Object.assign({ value: v, type: stType(v) }, o.sensitive ? { sensitive: true } : {}); } catch (e) { /* sortie non calculable */ } }
  st.outputs = outs; st.serial = (PS.priorState.serial || 0) + 1; st.terraform_version = TFV;
  writeState(L, PS.dir, PS.ws, st); PS.stateAfter = st;
  return { log, errs };
}
function stType(v) { if (typeof v === 'string') return 'string'; if (typeof v === 'number') return 'number'; if (typeof v === 'boolean') return 'bool'; if (Array.isArray(v)) return ['tuple', v.map(stType)]; if (isObj(v)) return ['object', Object.fromEntries(Object.keys(v).map(k => [k, stType(v[k])]))]; return 'dynamic'; }
function applyRefreshOnly(L, PS) { const st = clone(PS.priorState); st.resources = []; for (const [addr, pi] of Object.entries(PS.priorMap)) setInst(st, parseAddr(addr), pi.attrs, pi.deps, pi.sens); st.serial = (PS.priorState.serial || 0) + 1; writeState(L, PS.dir, PS.ws, st); PS.stateAfter = st; }
TF.apply = apply; TF.applyRefreshOnly = applyRefreshOnly;

// ===================================================================== rendus texte (identiques à la sortie de Terraform)
const SENS = '(sensitive value)';
function val1(v, sens) { return sens ? SENS : hcl(v); }
function mapLines(sym, a, b, ind, mode) {
  const out = []; const ks = Array.from(new Set(Object.keys(a || {}).concat(Object.keys(b || {})))).sort(); const w = Math.max(0, ...ks.map(k => JSON.stringify(k).length));
  for (const k of ks) { const x = (a || {})[k], y = (b || {})[k];
    if (mode === 'create') out.push(`${ind}  + ${pad(JSON.stringify(k), w)} = ${hcl(y)}`);
    else if (mode === 'delete') out.push(`${ind}  - ${pad(JSON.stringify(k), w)} = ${hcl(x)} -> null`);
    else if (mode === 'show') out.push(`${ind}    ${pad(JSON.stringify(k), w)} = ${hcl(y)}`);
    else if (x === undefined) out.push(`${ind}  + ${pad(JSON.stringify(k), w)} = ${hcl(y)}`);
    else if (y === undefined) out.push(`${ind}  - ${pad(JSON.stringify(k), w)} = ${hcl(x)} -> null`);
    else if (!eq(x, y)) out.push(`${ind}  ~ ${pad(JSON.stringify(k), w)} = ${hcl(x)} -> ${hcl(y)}`);
    else out.push(`${ind}    ${pad(JSON.stringify(k), w)} = ${hcl(y)}`);
  }
  return out;
}
function listLines(sym, a, b, ind, mode) { const out = []; const all = Array.from(new Set((a || []).concat(b || []))); for (const x of all) { const inA = (a || []).includes(x), inB = (b || []).includes(x); const s = mode === 'show' ? ' ' : mode === 'create' ? '+' : mode === 'delete' ? '-' : inA && inB ? ' ' : inB ? '+' : '-'; out.push(`${ind}  ${s} ${hcl(x)},`); } return out; }
function attrLines(sch, before, after, mode, sens, ind, opt) {
  opt = opt || {}; sens = sens || []; const lines = []; let hidden = 0, hiddenB = 0;
  const keysA = Object.keys(sch.args).concat(sch.comp || []).concat(sch.notags ? [] : ['tags_all']);
  const keys = Array.from(new Set(keysA)).filter(k => !(sch.blocks && sch.blocks[k])).sort();
  const show = []; const isNull = v => v === null || v === undefined || (Array.isArray(v) && !v.length && false);
  for (const k of keys) {
    const x = before ? before[k] : undefined, y = after ? after[k] : undefined; const s = sens.includes(k);
    if (mode === 'create') { if (isNull(y)) continue; show.push([k, '+', y, null, s]); }
    else if (mode === 'delete') { if (isNull(x)) continue; show.push([k, '-', x, null, s]); }
    else if (mode === 'show') { if (isNull(y)) continue; show.push([k, ' ', y, null, s]); }
    else { const same = (k === 'tags' || k === 'tags_all') ? tagsEq(x, y) : (eq(x, y) && !isUnk(y));
      if (same) { if ((k === 'id' || k === 'tags' || k === 'name' || k === 'bucket') && !isNull(y) && !(isObj(y) && !Object.keys(y).length)) show.push([k, ' ', y, null, s]); else if (!isNull(y)) hidden++; continue; }
      if (isNull(x) && !isNull(y)) show.push([k, '+', y, null, s]); else if (!isNull(x) && isNull(y)) show.push([k, '-', x, 'null', s]); else show.push([k, '~', x, y, s]); }
  }
  const w = Math.max(0, ...show.map(r => r[0].length));
  for (const [k, sym, v1, v2, s] of show) {
    const fr = (opt.fnKeys || []).includes(k) ? ' # forces replacement' : '';
    const head = `${ind}${sym === ' ' ? '  ' : sym + ' '}${pad(k, w)} = `;
    if (s) { lines.push(head + (sym === '~' ? `${SENS} -> ${SENS}` : sym === '-' ? `${SENS} -> null` : SENS) + fr); continue; }
    if (sym === '~' && isObj(v1) && isObj(v2)) { lines.push(head + '{' + fr); lines.push(...mapLines('~', v1, v2, ind + '  ', 'update')); lines.push(ind + '  }'); continue; }
    if (sym === '~' && Array.isArray(v1) && Array.isArray(v2)) { lines.push(head + '[' + fr); lines.push(...listLines('~', v1, v2, ind + '  ', 'update')); lines.push(ind + '  ]'); continue; }
    if (sym === '~') { lines.push(head + `${hcl(v1)} -> ${hcl(v2)}` + fr); continue; }
    if (sym === '-' && v2 === 'null') { if (isObj(v1)) { lines.push(head + '{'); lines.push(...mapLines('-', v1, null, ind + '  ', 'delete')); lines.push(ind + '  } -> null'); } else lines.push(head + `${hcl(v1)} -> null` + fr); continue; }
    const m = sym === '+' ? 'create' : sym === '-' ? 'delete' : 'show';
    if (isObj(v1)) { if (!Object.keys(v1).length) { lines.push(head + '{}' + (sym === '-' ? ' -> null' : '')); continue; } lines.push(head + '{'); lines.push(...mapLines(sym, m === 'delete' ? v1 : null, m === 'delete' ? null : v1, ind + '  ', m)); lines.push(ind + '  }' + (sym === '-' ? ' -> null' : '')); continue; }
    if (Array.isArray(v1)) { if (!v1.length) { lines.push(head + '[]' + (sym === '-' ? ' -> null' : '')); continue; } lines.push(head + '['); lines.push(...listLines(sym, m === 'delete' ? v1 : null, m === 'delete' ? null : v1, ind + '  ', m)); lines.push(ind + '  ]' + (sym === '-' ? ' -> null' : '')); continue; }
    lines.push(head + (sym === '-' ? `${hcl(v1)} -> null` : hcl(v1)) + fr);
  }
  for (const [bk, bs] of Object.entries(sch.blocks || {})) {
    const xa = (before && Array.isArray(before[bk])) ? before[bk] : [], ya = (after && Array.isArray(after[bk])) ? after[bk] : (after && isUnk(after[bk]) ? null : []);
    if (mode === 'create' || mode === 'show' || mode === 'delete') { const arr = mode === 'delete' ? xa : (ya || []); const sym = mode === 'create' ? '+ ' : mode === 'delete' ? '- ' : '  '; for (const b of arr) { lines.push(`${ind}${sym}${bk} {`); lines.push(...attrLines(Object.assign({ comp: [], notags: 1 }, bs), mode === 'delete' ? b : null, mode === 'delete' ? null : b, mode, [], ind + '    ', {})); lines.push(`${ind}  }`); } continue; }
    if (ya === null) { if (xa.length) hiddenB += xa.length; continue; }
    const n = Math.max(xa.length, ya.length);
    for (let i = 0; i < n; i++) { const x = xa[i], y = ya[i]; if (x && y && eq(x, y)) { hiddenB++; continue; } const sym = !x ? '+ ' : !y ? '- ' : '~ '; lines.push(`${ind}${sym}${bk} {`); lines.push(...attrLines(Object.assign({ comp: [], notags: 1 }, bs), x || null, y || null, !x ? 'create' : !y ? 'delete' : 'update', [], ind + '    ', { fnKeys: Object.keys(bs.args).filter(k => bs.args[k].fn && x && y && !eq(x[k], y[k])) })); lines.push(`${ind}  }`); }
  }
  if (hidden) lines.push(`${ind}  # (${hidden} unchanged attribute${hidden > 1 ? 's' : ''} hidden)`);
  if (hiddenB) { if (hidden) lines.push(''); lines.push(`${ind}  # (${hiddenB} unchanged block${hiddenB > 1 ? 's' : ''} hidden)`); }
  return lines;
}
TF.attrLines = attrLines;
const RULE = '─'.repeat(77);
TF.RULE = RULE;
function resHead(sym, a) { return `${sym} resource "${a.type}" "${a.name}" {`; }
function renderAction(p) {
  const a = p.a || parseAddr(p.addr); const sch = RT[a.type]; const L2 = [];
  const mv = p.movedFrom ? `  # (moved from ${p.movedFrom})` : null; const im = p.imported ? `  # (imported from "${p.imported}")` : null;
  if (p.action === 'create') { L2.push(`  # ${p.addr} will be created`); L2.push('  ' + resHead('+', a)); L2.push(...attrLines(sch, null, p.planned, 'create', p.sens, '      ')); L2.push('    }'); }
  else if (p.action === 'update') { L2.push(`  # ${p.addr} will be updated in-place`); if (im) L2.push(im); if (mv) L2.push(mv); L2.push('  ' + resHead('~', a)); L2.push(...attrLines(sch, p.prior, p.planned, 'update', p.sens, '      ', { fnKeys: [] })); L2.push('    }'); }
  else if (p.action === 'replace') { const forced = !p.fnKeys.length; L2.push(`  # ${p.addr} ${forced ? (p.taint ? 'is tainted, so must be replaced' : 'will be replaced, as requested') : 'must be replaced'}`); if (mv) L2.push(mv); L2.push((p.cbd ? '+/-' : '-/+') + ' ' + resHead('', a).trim().replace(/^resource/, 'resource')); L2[L2.length - 1] = (p.cbd ? '+/- ' : '-/+ ') + `resource "${a.type}" "${a.name}" {`; L2.push(...attrLines(sch, p.prior, p.planned, 'update', p.sens, '      ', { fnKeys: p.fnKeys })); L2.push('    }'); }
  else if (p.action === 'delete') { L2.push(`  # ${p.addr} will be destroyed`); if (p.why) L2.push(`  # (because ${p.why})`); L2.push('  ' + resHead('-', a)); L2.push(...attrLines(sch, p.prior, null, 'delete', p.sens, '      ')); L2.push('    }'); }
  else if (p.action === 'noop' && (p.imported || p.movedFrom)) {
    if (p.imported) { L2.push(`  # ${p.addr} will be imported`); if (mv) L2.push(mv); L2.push(`    resource "${a.type}" "${a.name}" {`); L2.push(...attrLines(sch, null, p.prior, 'show', p.sens, '        ')); L2.push('    }'); }
    else { L2.push(`  # ${p.movedFrom} has moved to ${p.addr}`); L2.push(`    resource "${a.type}" "${a.name}" {`); const keep = ['id', 'name', 'tags', 'bucket'].filter(k => p.prior[k] != null && !(isObj(p.prior[k]) && !Object.keys(p.prior[k]).length)); const w = Math.max(...keep.map(k => k.length)); for (const k of keep) { if (isObj(p.prior[k])) { L2.push(`        ${pad(k, w)} = {`); L2.push(...mapLines(' ', null, p.prior[k], '            ', 'show')); L2.push('        }'); } else L2.push(`        ${pad(k, w)} = ${hcl(p.prior[k])}`); } const hid = Object.keys(p.prior).filter(k => !keep.includes(k) && p.prior[k] != null && !Array.isArray(p.prior[k])).length; if (hid) L2.push(`        # (${hid} unchanged attributes hidden)`); L2.push('    }'); }
  }
  return L2;
}
function renderDrift(PS, refreshOnly) {
  if (!PS.drift.length) return [];
  const o = ['', 'Note: Objects have changed outside of Terraform', '', 'Terraform detected the following changes made outside of Terraform since the', refreshOnly ? 'last "terraform apply":' : 'last "terraform apply" which may have affected this plan:', ''];
  for (const d of PS.drift) { const a = parseAddr(d.addr); const sch = RT[a.type];
    if (d.kind === 'deleted') { o.push(`  # ${d.addr} has been deleted`); o.push(`  - resource "${a.type}" "${a.name}" {`); const keep = ['id', 'bucket', 'name'].filter(k => d.before[k] != null); const w = Math.max(...keep.map(k => k.length)); keep.forEach((k, i) => o.push(i === 0 && k !== 'id' ? `      - ${pad(k, w)} = ${hcl(d.before[k])} -> null` : `        ${pad(k, w)} = ${hcl(d.before[k])}`)); o.push('        # (' + Math.max(1, Object.keys(d.before).filter(k => d.before[k] != null).length - keep.length) + ' unchanged attributes hidden)'); o.push('    }'); }
    else { o.push(`  # ${d.addr} has changed`); o.push(`  ~ resource "${a.type}" "${a.name}" {`); o.push(...attrLines(sch, d.before, d.after, 'update', [], '      ')); o.push('    }'); }
    o.push(''); }
  if (refreshOnly) o.push('', 'This is a refresh-only plan, so Terraform will not take any actions to undo', 'these. If you were expecting these changes then you can apply this plan to', 'record the updated values in the Terraform state without changing any remote', 'objects.');
  else o.push('', 'Unless you have made equivalent changes to your configuration, or ignored the', 'relevant attributes using ignore_changes, the following plan may include', 'actions to undo or respond to these changes.', '', RULE);
  return o;
}
function renderOutputs(PS) {
  const ch = Object.entries(PS.outputs || {}).filter(([n, o]) => o.removed || !o.had || !eq(o.v, o.old) || isUnk(o.v)); if (!ch.length) return [];
  const w = Math.max(...ch.map(([n]) => n.length)); const o = ['', 'Changes to Outputs:'];
  const ov = (v, sym) => { if (Array.isArray(v)) return v.length ? '[\n' + v.map(i => `      ${sym} ${hcl(i, '      ')},`).join('\n') + '\n    ]' : '[]'; if (isObj(v)) { const ks = Object.keys(v).sort(); if (!ks.length) return '{}'; const w2 = Math.max(...ks.map(k => k.length)); return '{\n' + ks.map(k => `      ${sym} ${pad(k, w2)} = ${hcl(v[k], '      ')}`).join('\n') + '\n    }'; } return hcl(v); };
  for (const [n, x] of ch.sort((a, b) => a[0] < b[0] ? -1 : 1)) { const v = x.sensitive ? SENS : ov(x.v, x.had ? '~' : '+'); if (x.removed) o.push(`  - ${pad(n, w)} = ${x.sensitive ? SENS : hcl(x.old)} -> null`); else if (!x.had) o.push(`  + ${pad(n, w)} = ${v}`); else o.push(`  ~ ${pad(n, w)} = ${x.sensitive ? SENS : hcl(x.old)} -> ${v}`); }
  return o;
}
function renderPlan(PS, kind) {
  const o = [];
  for (const d of PS.dataReads) { o.push(`${d.addr}: Reading...`); o.push(`${d.addr}: Read complete after 0s [id=${d.id}]`); }
  for (const r of PS.refreshed) o.push(`${r.addr}: Refreshing state... [id=${r.id}]`);
  const refreshOnly = kind === 'refresh';
  if (refreshOnly) { const dr = renderDrift(PS, true); if (!dr.length) return o.concat(['', 'No changes. Your infrastructure still matches the configuration.', '', 'Terraform has checked that the real remote objects still match the result of', 'your most recent changes, and found no differences.']); return o.concat(dr); }
  const acts = (PS.actions || []).filter(p => p.action !== 'noop' || p.imported || p.movedFrom);
  const changes = acts.length || PS.forgets.length || renderOutputs(PS).length;
  if (changes || PS.drift.length) o.push(...renderDrift(PS, false));
  if (!changes) { o.push('', kind === 'destroy' ? 'No changes. No objects need to be destroyed.' : 'No changes. Your infrastructure matches the configuration.', '', kind === 'destroy' ? 'Either you have not created any objects yet or the existing objects were\nalready deleted outside of Terraform.' : 'Terraform has compared your real infrastructure against your configuration\nand found no differences, so no changes are needed.'); return o; }
  const syms = new Set(acts.map(p => p.action)); const leg = [];
  if (syms.has('create')) leg.push('  + create'); if (syms.has('update')) leg.push('  ~ update in-place'); if (syms.has('delete')) leg.push('  - destroy');
  if (acts.some(p => p.action === 'replace' && !p.cbd)) leg.push('-/+ destroy and then create replacement'); if (acts.some(p => p.action === 'replace' && p.cbd)) leg.push('+/- create replacement and then destroy');
  if (leg.length) o.push('', 'Terraform used the selected providers to generate the following execution', 'plan. Resource actions are indicated with the following symbols:', ...leg);
  if (acts.length || PS.forgets.length) o.push('', 'Terraform will perform the following actions:', '');
  const ord = p => (p.addr.startsWith('module.') ? '1' : '0') + p.addr;
  for (const p of acts.sort((a, b) => ord(a) < ord(b) ? -1 : ord(a) > ord(b) ? 1 : 0)) { o.push(...renderAction(p)); o.push(''); }
  for (const f of PS.forgets) { const a = parseAddr(f.addr); o.push(`  # ${f.addr} will no longer be managed by Terraform`); o.push(`. resource "${a.type}" "${a.name}" {`); o.push(`        id = ${hcl(f.attrs.id)}`); o.push(`        # (${Object.keys(f.attrs).filter(k => f.attrs[k] != null).length - 1} unchanged attributes hidden)`); o.push('    }', ''); }
  const c = counts(PS);
  o.push(`Plan: ${c.imp ? c.imp + ' to import, ' : ''}${c.add} to add, ${c.chg} to change, ${c.del} to destroy${c.forget ? `, ${c.forget} to forget` : ''}.`);
  o.push(...renderOutputs(PS));
  if (PS.forgets.length) o.push('', '╷', '│ Warning: Some objects will no longer be managed by Terraform', '│ ', '│ If you apply this plan, Terraform will discard its tracking information for', '│ the following objects, but it will not delete them:', ...PS.forgets.map(f => '│  - ' + f.addr), '│ ', '│ After applying this plan, Terraform will no longer manage these objects. You', '│ will need to import them into Terraform to manage them again.', '╵');
  return o;
}
TF.renderPlan = renderPlan; TF.renderAction = renderAction;
function wrapBox(s) { return s.split('\n').map(l => '│ ' + l); }
function renderDiag(L, d, cwd) {
  const o = ['╷', `│ ${d.sev === 'warning' ? 'Warning' : 'Error'}: ${d.sum}`];
  if (d.file || d.withAddr) {
    o.push('│ ');
    if (d.withAddr) o.push(`│   with ${d.withAddr},`);
    if (d.file && d.line) {
      const fp = d.dir ? P.rel(cwd || d.dir, P.join(d.dir, d.file)) : d.file; const src = d.dir ? FS.read(L, P.join(d.dir, d.file)) : null;
      o.push(`│   on ${fp} line ${d.line}${d.where ? `, in ${d.where}` : ''}:`);
      if (src) { const ln = src.split('\n')[d.line - 1]; if (ln != null) o.push(`│ ${String(d.line).padStart(4)}: ${ln}`); }
      if (d.valueNote) { o.push('│     ├────────────────'); o.push(`│     │ ${d.valueNote}`); }
    }
  }
  if (d.det) { o.push('│ '); o.push(...wrapBox(d.det)); }
  o.push('╵');
  return o.join('\n');
}
TF.renderDiag = renderDiag;
function renderStateShow(inst) {
  const a = parseAddr(inst.addr); const sch = inst.mode === 'data' ? DT[a.type] : RT[a.type];
  const o = [`# ${inst.addr}:`, `${inst.mode === 'data' ? 'data' : 'resource'} "${a.type}" "${a.name}" {`];
  const sens = (inst.sens || []).map(p => p[0] && p[0].value).concat((sch && sch.sensComp) || []);
  o.push(...attrLines(sch || { args: {}, comp: Object.keys(inst.attrs), notags: 1 }, null, inst.attrs, 'show', sens, '    '));
  o.push('}'); return o.join('\n');
}
TF.renderStateShow = renderStateShow;

// ===================================================================== terraform fmt
function fmt(src, file) {
  parseHcl(src, file || 'main.tf');
  const lines = src.replace(/\r/g, '').replace(/\t/g, '  ').split('\n'); const out = []; let depth = 0; let here = null;
  const scan = s => { let d = 0, inStr = false; for (let i = 0; i < s.length; i++) { const c = s[i]; if (inStr) { if (c === '\\') { i++; continue; } if (c === '"') inStr = false; continue; } if (c === '"') { inStr = true; continue; } if (c === '#' || (c === '/' && s[i + 1] === '/')) break; if (c === '{' || c === '[' || c === '(') d++; if (c === '}' || c === ']' || c === ')') d--; } return d; };
  const lead = s => { let n = 0; for (const c of s) { if (c === '}' || c === ']' || c === ')') n++; else break; } return n; };
  for (const raw of lines) {
    if (here) { out.push({ t: raw, raw: true }); if (raw.trim() === here) here = null; continue; }
    let s = raw.trim();
    if (!s) { out.push({ t: '' }); continue; }
    const m = /^([A-Za-z_][\w-]*|"[^"]*")\s*=\s*(?![=>])(.*)$/.exec(s);
    if (m) s = `${m[1]} = ${m[2].trim()}`;
    s = s.replace(/^((?:[A-Za-z_][\w-]*)(?:\s+(?:"[^"]*"|[A-Za-z_][\w-]*))*)\s*\{$/, '$1 {');
    const ld = lead(s); const ind = Math.max(0, depth - ld);
    const hm = /<<-?([A-Za-z_]\w*)\s*$/.exec(s); if (hm) here = hm[1];
    out.push({ t: s, ind, attr: !!m && scan(s) === 0 && !hm, key: m ? m[1] : null });
    depth += scan(s); if (depth < 0) depth = 0;
  }
  for (let i = 0; i < out.length; i++) { if (!out[i].attr) continue; let j = i; while (j < out.length && out[j].attr && out[j].ind === out[i].ind) j++; const w = Math.max(...out.slice(i, j).map(x => x.key.length)); for (let k = i; k < j; k++) out[k].t = pad(out[k].key, w) + out[k].t.slice(out[k].key.length); i = j - 1; }
  let txt = out.map(x => x.raw ? x.t : (x.t ? ' '.repeat(x.ind * 2) + x.t : '')).join('\n');
  txt = txt.replace(/\s+$/, '') + '\n'; return txt.replace(/^\n+/, '');
}
TF.fmt = fmt;

// ===================================================================== terraform init
function init(L, dir, opts) {
  opts = opts || {}; const o = []; const warn = [];
  const root = loadModule(L, dir);
  if (!root.tfFiles.length && !FS.ls(L, dir).some(n => /\.tf\.json$/.test(n))) return { out: 'Terraform initialized in an empty directory!\n\nThe directory has no Terraform configuration files. You may begin working\nwith Terraform immediately by creating Terraform configuration files.', code: 0 };
  if (root.diags.some(d => d.sev === 'error')) return { out: (opts.backendOnly ? '' : 'Initializing the backend...\n') + root.diags.filter(d => d.sev === 'error').map(d => renderDiag(L, d, dir)).join('\n') + '\n' + '╷\n│ Error: Terraform encountered problems during initialisation, including problems\n│ with the configuration, described below.\n│ \n│ The Terraform configuration must be valid before initialization so that\n│ Terraform can determine which modules and providers need to be installed.\n╵', code: 1 };
  // ---- backend
  o.push('Initializing the backend...');
  const b = root.terraform.backend; const meta = backendMeta(L, dir);
  const cfg = b ? Object.assign({}, b.cfg) : null;
  for (const kv of opts.backendConfig || []) { const m = /^([\w-]+)=(.*)$/.exec(kv); if (m) { if (!cfg) continue; cfg[m[1]] = m[2] === 'true' ? true : m[2] === 'false' ? false : m[2]; } else { const t = FS.read(L, P.join(opts.cwd || dir, kv)); if (t == null) return { out: o.join('\n') + '\n' + renderDiag(L, D('error', 'Failed to read file', `The file "${kv}" could not be read.`)), code: 1 }; try { for (const it of parseHcl(t, kv)) if (it.type === 'attr') cfg[it.name] = lit(it.expr); } catch (e) { return { out: renderDiag(L, D('error', e.sum, e.det)), code: 1 }; } } }
  if (b && b.type === 's3') {
    for (const k of ['bucket', 'key']) if (!cfg[k]) return { out: o.join('\n') + '\n' + renderDiag(L, D('error', 'Missing Required Value', `The attribute "${k}" is required by the backend.\n\nRefer to the backend documentation for additional information which attributes are required.`, b.file, b.line, 'terraform', { dir })), code: 1 };
    if (!cfg.region && !(L.env || {}).AWS_REGION) return { out: o.join('\n') + '\n' + renderDiag(L, D('error', 'Missing region value', 'The "region" attribute or the "AWS_REGION" or "AWS_DEFAULT_REGION" environment variables must be set.', b.file, b.line, 'terraform', { dir })), code: 1 };
    if (cfg.dynamodb_table) { const src = root.files[b.file] || ''; const ln = src.split('\n').findIndex(l => /dynamodb_table/.test(l)) + 1; warn.push(D('warning', 'Deprecated Parameter', 'The parameter "dynamodb_table" is deprecated. Use parameter "use_lockfile" instead.', b.file, ln || b.line, 'terraform', { dir })); }
    if (!byType(L, 'aws_s3_bucket')[cfg.bucket]) return { out: o.join('\n') + '\n' + renderDiag(L, D('error', `Failed to get existing workspaces: S3 bucket "${cfg.bucket}" does not exist.`, `The referenced S3 bucket must have been previously created. If the S3 bucket\nwas created within the last minute, please wait for a minute or two and try\nagain.\n\nError: operation error S3: ListObjectsV2, https response error StatusCode: 404, RequestID: ${reqId(L)}, NoSuchBucket: `)), code: 1 };
  } else if (b && b.type !== 'local') return { out: o.join('\n') + '\n' + renderDiag(L, D('error', 'Unsupported backend type', `There is no backend type named "${b.type}" in this simulation (available: local, s3).`, b.file, b.line, 'terraform', { dir })), code: 1 };
  const newType = b ? b.type : 'local'; const oldType = meta ? meta.type : 'local';
  const newHash = b ? bhash(b.cfg) : 0; const changed = newType !== oldType || (newType === 's3' && (!meta || !eq(meta.cfg, cfg)));
  const writeMeta = () => { if (newType === 'local') FS.rm(L, dir + '/.terraform/terraform.tfstate'); else FS.write(L, dir + '/.terraform/terraform.tfstate', JSON.stringify({ version: 3, terraform_version: TFV, backend: { type: newType, config: Object.assign({ region: cfg.region || L.env.AWS_REGION, encrypt: !!cfg.encrypt }, cfg), hash: newHash } }, null, 2) + '\n'); };
  const finish = () => initRest(L, dir, root, opts, o, warn);
  if (!changed) return finish();
  const wsList = workspaces(L, dir).filter(w => { const r = readState(L, dir, w); return r.st && instances(r.st).length; });
  if (oldType === 's3' && newType === 's3' && !opts.migrate && !opts.reconfigure) return { out: o.join('\n') + '\n' + renderDiag(L, D('error', 'Backend configuration changed', 'A change in the backend configuration has been detected, which may require migrating existing state.\n\nIf you wish to attempt automatic migration of the state, use "terraform init -migrate-state".\nIf you wish to store the current configuration with no changes to the state, use "terraform init -reconfigure".')), code: 1 };
  if (opts.reconfigure || !wsList.length) { writeMeta(); if (newType !== 'local') o.push(`\nSuccessfully configured the backend "${newType}"! Terraform will automatically\nuse this backend unless the backend configuration changes.`); return finish(); }
  // migration de l'état existant
  for (const w of wsList) { const li = lockInfo(L, dir, w); if (li) return { out: o.join('\n') + '\n' + lockErr(li), code: 1 }; }
  const doCopy = ans => {
    if (!/^yes$/.test(String(ans).trim())) { const x = { out: renderDiag(L, D('error', 'Migration canceled', `Migration from "${oldType}" to "${newType}" backend was canceled by the user. No state was copied.`)), code: 1 }; return x; }
    const states = wsList.map(w => [w, readState(L, dir, w).st]);
    writeMeta();
    for (const [w, st] of states) { const r = readState(L, dir, w); if (r.st && instances(r.st).length && !opts.forceCopy && !opts.yesOverwrite) { /* état distant déjà présent : on écrase après confirmation implicite */ } const s2 = clone(st); s2.serial = (s2.serial || 0) + 1; writeState(L, dir, w, s2); }
    if (oldType === 'local') { for (const [w] of states) { const p = w === 'default' ? dir + '/terraform.tfstate' : `${dir}/terraform.tfstate.d/${w}/terraform.tfstate`; const prev = FS.read(L, p); if (prev) { FS.write(L, p + '.backup', prev); FS.write(L, p, ''); } } }
    o.push(`\nSuccessfully configured the backend "${newType}"! Terraform will automatically\nuse this backend unless the backend configuration changes.`);
    L.ev.push({ n: 'migrate', from: oldType, to: newType, dir });
    return finish();
  };
  if (opts.forceCopy) return doCopy('yes');
  const q = wsList.length > 1 ? `Do you want to migrate all workspaces to "${newType}"?\n  Both the existing "${oldType}" backend and the newly configured "${newType}" backend\n  support workspaces. When migrating between backends, Terraform will copy\n  all workspaces (with the same names). THIS WILL OVERWRITE any conflicting\n  states in the destination.\n\n  Terraform initialization doesn't currently migrate only select workspaces.\n  If you want to migrate a select number of workspaces, you must manually\n  pull and push those states.\n\n  If you answer "yes", Terraform will migrate all states. If you answer\n  "no", Terraform will abort.\n\n  Enter a value: ` : `Do you want to copy existing state to the new backend?\n  Pre-existing state was found while migrating the previous "${oldType}" backend to the\n  newly configured "${newType}" backend. No existing state was found in the newly\n  configured "${newType}" backend. Do you want to copy this state to the new "${newType}"\n  backend? Enter "yes" to copy and "no" to start with an empty state.\n\n  Enter a value: `;
  return { out: o.join('\n'), ask: q, cont: doCopy };
}
function lockErr(li) { return renderDiag(null, D('error', 'Error acquiring the state lock', `Error message: operation error S3: PutObject, https response error StatusCode:\n412, RequestID: ${hex(li.ID, 16).toUpperCase()}, HostID: ${b64(li.ID).slice(0, 40)}, api error\nPreconditionFailed: At least one of the pre-conditions you specified did not\nhold\nLock Info:\n  ID:        ${li.ID}\n  Path:      ${li.Path}\n  Operation: ${li.Operation}\n  Who:       ${li.Who}\n  Version:   ${li.Version}\n  Created:   ${String(li.Created).replace('T', ' ').replace(/(\.\d{6,9})?Z$/, ' +0000 UTC')}\n  Info:      ${li.Info || ''}\n\n\nTerraform acquires a state lock to protect the state from being written\nby multiple users at the same time. Please resolve the issue above and try\nagain. For most commands, you can disable locking with the "-lock=false"\nflag, but this is not recommended.`)); }
TF.lockErr = lockErr;
function initRest(L, dir, root, opts, o, warn) {
  const calls = collectModuleCalls(L, root);
  if (calls.length || opts.upgrade) {
    if (calls.length) o.push(opts.upgrade ? 'Upgrading modules...' : 'Initializing modules...');
    const mods = [{ Key: '', Source: '', Dir: '.' }];
    for (const c of calls) {
      if (!c.local) return { out: o.join('\n') + '\n' + renderDiag(L, D('error', 'Failed to download module', `Could not download module "${c.call.name}" (${c.call.file}:${c.call.line}) source code from "${/^[\w-]+\/[\w-]+\/[\w-]+$/.test(c.source) ? 'registry.terraform.io/' + c.source : c.source}": error looking up module versions: Get "https://registry.terraform.io/v1/modules/${c.source}/versions": dial tcp: lookup registry.terraform.io on 10.20.0.53:53: no such host.`, c.call.file, c.call.line, `module "${c.call.name}"`, { dir: c.call.dir })), code: 1 };
      if (!FS.isDir(L, c.dir)) return { out: o.join('\n') + '\n' + renderDiag(L, D('error', 'Unreadable module directory', `Unable to evaluate directory symlink: lstat ${c.source}: no such file or directory`, c.call.file, c.call.line, `module "${c.call.name}"`, { dir: c.call.dir })), code: 1 };
      o.push(`- ${c.key} in ${P.rel(dir, c.dir)}`); mods.push({ Key: c.key, Source: c.source, Dir: P.rel(dir, c.dir) });
    }
    FS.write(L, dir + '/.terraform/modules/modules.json', JSON.stringify({ Modules: mods }));
  }
  o.push('Initializing provider plugins...');
  const need = {}; for (const m of [root].concat(calls.filter(c => c.local).map(c => loadModule(L, c.dir)))) needProviders(L, m, need);
  const lk = lockFile(L, dir) || {}; const sel = {}; let created = !FS.isFile(L, dir + '/.terraform.lock.hcl'), changedLock = false;
  for (const src of Object.keys(need).sort()) {
    const cons = need[src].cons.join(', '); const rg = REG[src];
    if (!rg) return { out: o.join('\n') + '\n' + renderDiag(L, D('error', 'Failed to query available provider packages', `Could not retrieve the list of available versions for provider ${src}: provider registry registry.terraform.io does not have a provider named ${PROV_ADDR(src)}`)), code: 1 };
    const cur = lk[src];
    if (cur && !opts.upgrade) {
      if (cons && !need[src].cons.every(c => vmatch(cur.version, c))) return { out: o.join('\n') + '\n' + renderDiag(L, D('error', 'Failed to query available provider packages', `Could not retrieve the list of available versions for provider ${src}: locked provider ${PROV_ADDR(src)} ${cur.version} does not match configured version constraint ${cons}; must use terraform init -upgrade to allow selection of new versions`)), code: 1 };
      o.push(`- Reusing previous version of ${src} from the dependency lock file`);
      if (installed(L, dir, src, cur.version)) o.push(`- Using previously-installed ${src} v${cur.version}`); else { o.push(`- Installing ${src} v${cur.version}...`, `- Installed ${src} v${cur.version} (signed by HashiCorp)`); }
      sel[src] = { version: cur.version, constraints: cons || null }; if ((cur.constraints || null) !== (cons || null)) changedLock = true;
    } else {
      o.push(cons ? `- Finding ${src} versions matching "${cons}"...` : `- Finding latest version of ${src}...`);
      const ok = rg.versions.filter(v => need[src].cons.every(c => vmatch(v, c))).sort(vcmp); const v = ok[ok.length - 1];
      if (!v) return { out: o.join('\n') + '\n' + renderDiag(L, D('error', 'Failed to query available provider packages', `Could not retrieve the list of available versions for provider ${src}: no available releases match the given constraints ${cons}`)), code: 1 };
      if (installed(L, dir, src, v)) o.push(`- Using previously-installed ${src} v${v}`); else o.push(`- Installing ${src} v${v}...`, `- Installed ${src} v${v} (signed by HashiCorp)`);
      sel[src] = { version: v, constraints: cons || null }; if (!cur || cur.version !== v) changedLock = true;
    }
    const pd = provDir(dir, src, sel[src].version); FS.write(L, pd + `/terraform-provider-${src.split('/')[1]}_v${sel[src].version}_x5`, '\u007fELF (binaire du fournisseur)');
  }
  if (Object.keys(sel).length) writeLock(L, dir, sel);
  if (created && Object.keys(sel).length) o.push('Terraform has created a lock file .terraform.lock.hcl to record the provider\nselections it made above. Include this file in your version control repository\nso that Terraform can guarantee to make the same selections by default when\nyou run "terraform init" in the future.');
  else if (changedLock) o.push('Terraform has made some changes to the provider dependency selections recorded\nin the .terraform.lock.hcl file. Review those changes and commit them to your\nversion control system if they represent changes you intended to make.');
  FS.mkdirp(L, dir + '/.terraform');
  const w = warn.map(d => renderDiag(L, d, dir));
  o.push('', ...w, 'Terraform has been successfully initialized!', '', 'You may now begin working with Terraform. Try running "terraform plan" to see\nany changes that are required for your infrastructure. All Terraform commands\nshould now work.', '', 'If you ever set or change modules or backend configuration for Terraform,\nrerun this command to reinitialize your working directory. If you forget, other\ncommands will detect it and remind you to do so if necessary.');
  L.ev.push({ n: 'init', dir, upgrade: !!opts.upgrade });
  return { out: o.join('\n').replace(/\n(Initializing (modules|provider plugins|the backend)\.\.\.)/g, '\n\n$1').replace(/\n\n\n+/g, '\n\n'), code: 0 };
}
TF.init = init;

// ===================================================================== git (dépôt local simulé)
function gitRoot(L, cwd) { let d = P.norm(cwd); while (true) { if (L.git[d]) return d; if (d === '/') return null; d = P.dir(d); } }
function ignoreRules(L, root) { const src = FS.read(L, root + '/.gitignore') || ''; return src.split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#')).map(p => { const neg = p.startsWith('!'); if (neg) p = p.slice(1); const dirOnly = p.endsWith('/'); if (dirOnly) p = p.slice(0, -1); const anchored = p.startsWith('/'); if (anchored) p = p.slice(1); const re = new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]').replace(/\u0000/g, '.*') + '$'); return { re, neg, dirOnly, anchored, hasSlash: p.includes('/') }; }); }
function ignored(L, root, rel) {
  const rules = ignoreRules(L, root); const segs = rel.split('/'); let ig = false;
  for (const r of rules) { let hit = false; for (let i = 0; i < segs.length; i++) { const isDirSeg = i < segs.length - 1; if (r.dirOnly && !isDirSeg) continue; const cand = r.hasSlash || r.anchored ? segs.slice(0, i + 1).join('/') : segs[i]; if (r.re.test(cand)) { hit = true; break; } } if (hit) ig = !r.neg; }
  return ig;
}
TF.gitIgnored = ignored;
function workTree(L, root) { const o = {}; for (const k of FS.walk(L, root)) { if (L.fs[k].t !== 'f') continue; const rel = k.slice(root.length + 1); if (rel.startsWith('.git/')) continue; if (!ignored(L, root, rel)) o[rel] = L.fs[k].c; } return o; }
const headTree = g => { const c = g.commits[g.commits.length - 1]; return c ? c.tree : {}; };
function gitStatus(L, root) { const g = L.git[root]; const W = workTree(L, root), I = g.index, H = headTree(g); const st = { staged: [], unstaged: [], untracked: [] };
  for (const f of Array.from(new Set(Object.keys(I).concat(Object.keys(H)))).sort()) { if (!(f in H)) st.staged.push(['new file', f]); else if (!(f in I)) st.staged.push(['deleted', f]); else if (I[f] !== H[f]) st.staged.push(['modified', f]); }
  for (const f of Object.keys(I).sort()) { if (!(f in W) && !FS.isFile(L, root + '/' + f)) st.unstaged.push(['deleted', f]); else if (W[f] !== undefined && W[f] !== I[f]) st.unstaged.push(['modified', f]); else if (W[f] === undefined && FS.read(L, root + '/' + f) !== I[f]) st.unstaged.push(['modified', f]); }
  for (const f of Object.keys(W).sort()) if (!(f in I)) st.untracked.push(f);
  return st; }
function lineDiff(a, b) { const x = a.split('\n'), y = b.split('\n'); if (x[x.length - 1] === '') x.pop(); if (y[y.length - 1] === '') y.pop(); const n = x.length, m = y.length; const dp = Array.from({ length: n + 1 }, () => new Int32Array(m + 1)); for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = x[i] === y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]); const ops = []; let i = 0, j = 0; while (i < n && j < m) { if (x[i] === y[j]) { ops.push([' ', x[i], i, j]); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) { ops.push(['-', x[i], i, j]); i++; } else { ops.push(['+', y[j], i, j]); j++; } } while (i < n) { ops.push(['-', x[i], i, j]); i++; } while (j < m) { ops.push(['+', y[j], i, j]); j++; } return ops; }
function unified(a, b, ctx) { ctx = ctx == null ? 3 : ctx; const ops = lineDiff(a || '', b || ''); const hunks = []; let cur = null; let ai = 0, bi = 0;
  const idx = ops.map(o => { const r = { o, ai, bi }; if (o[0] !== '+') ai++; if (o[0] !== '-') bi++; return r; });
  for (let k = 0; k < idx.length; k++) { if (idx[k].o[0] === ' ') continue; const s = Math.max(0, k - ctx); let e = k; while (e < idx.length) { if (idx[e].o[0] !== ' ') { e++; continue; } let run = 0; while (e + run < idx.length && idx[e + run].o[0] === ' ') run++; if (run > ctx * 2 || e + run >= idx.length) { e = Math.min(idx.length, e + ctx); break; } e += run; } if (cur && s <= cur.e) cur.e = e; else { cur = { s, e }; hunks.push(cur); } k = e - 1; }
  const out = []; for (const h of hunks) { const seg = idx.slice(h.s, h.e); const a0 = seg[0].ai, b0 = seg[0].bi; const ac = seg.filter(r => r.o[0] !== '+').length, bc = seg.filter(r => r.o[0] !== '-').length; out.push(`@@ -${ac ? a0 + 1 : a0},${ac} +${bc ? b0 + 1 : b0},${bc} @@`); for (const r of seg) out.push(r.o[0] + r.o[1]); }
  return out; }
TF.unified = unified; TF.lineDiff = lineDiff;
TF.git = { root: gitRoot, status: gitStatus, workTree, headTree, ignored };

// ===================================================================== monde d'Aurora : création des labos, amorçage, persistance
const BASHRC = '# ~/.bashrc — poste d\'administration adm-ql01\nexport EDITOR=nano\nexport AWS_PROFILE=aurora-infra\nexport TF_PLUGIN_CACHE_DIR="$HOME/.terraform.d/plugin-cache"\nalias tf=terraform\nalias ll=\'ls -alF\'\n';
function world(spec) {
  const L = { v: 1, lab: spec.id, seed: 'tf:' + spec.id, clock: 0, fs: {}, cloud: { n: 0, r: {} }, s3: {}, ddb: {}, git: {}, env: { AWS_PROFILE: 'aurora-infra', AWS_REGION: 'eu-west-3', TF_PLUGIN_CACHE_DIR: TF.HOME + '/.terraform.d/plugin-cache', HOME: TF.HOME, USER: 'quentin', EDITOR: 'nano' }, ev: [], seen: {}, ui: { route: 'files' }, R: {}, plans: {}, term: {}, last: {} };
  FS.mkdirp(L, TF.HOME + '/infra'); FS.mkdirp(L, TF.HOME + '/.terraform.d/plugin-cache'); FS.mkdirp(L, '/tmp');
  FS.write(L, TF.HOME + '/.bashrc', BASHRC);
  FS.write(L, TF.HOME + '/.aws/config', '[profile aurora-infra]\nregion = eu-west-3\nsso_session = aurora\nsso_account_id = 421337004242\nsso_role_name = AuroraInfraAdmin\n\n[sso-session aurora]\nsso_start_url = https://aurora-sport.awsapps.com/start\nsso_region = eu-west-3\n');
  // compartiment d'état partagé, créé à l'amorçage du compte (hors Terraform)
  byType(L, 'aws_s3_bucket')['aurora-tfstate'] = { id: 'aurora-tfstate', bucket: 'aurora-tfstate', arn: 'arn:aws:s3:::aurora-tfstate', region: 'eu-west-3', tags_all: { Projet: 'socle', Gere_par: 'bootstrap' }, force_destroy: false, object_lock_enabled: false, bucket_domain_name: 'aurora-tfstate.s3.amazonaws.com', bucket_regional_domain_name: 'aurora-tfstate.s3.eu-west-3.amazonaws.com', hosted_zone_id: 'Z3R1K369G5AVDG' };
  bucketMeta(L, 'aurora-tfstate').versioning = 'Enabled';
  return L;
}
function write(L, path, content) { FS.write(L, path, content.replace(/^\n/, '')); }
function boot(L, dir, o) {
  o = o || {}; const r = init(L, dir, { forceCopy: true }); if (r.code) throw new Error('boot init ' + dir + ': ' + r.out);
  const PS = plan(L, dir, Object.assign({ input: false }, o)); if (PS.errors.length) throw new Error('boot plan ' + dir + ': ' + PS.errors.map(e => e.sum + ' ' + e.det).join(' | '));
  const res = apply(L, PS); if (res.errs.length) throw new Error('boot apply ' + dir + ': ' + res.errs.map(e => e.sum).join(' | ')); return PS;
}
function gitInit(L, root, files, msg) { L.git[root] = { branch: 'main', commits: [], index: {}, branches: { main: null } }; if (files) gitCommitAll(L, root, msg || 'Initial commit'); }
function gitCommitAll(L, root, msg, who) { const g = L.git[root]; const W = workTree(L, root); g.index = Object.assign({}, W); const id = hex(root + msg + g.commits.length + L.seed, 40); g.commits.push({ id, msg, author: who || 'Quentin Lefèvre <quentin.lefevre@aurora-sport.fr>', t: iso(now(L)), tree: Object.assign({}, g.index) }); g.branches[g.branch] = id; tick(L, 60); return id; }
TF.world = world; TF.write = write; TF.boot = boot; TF.gitInit = gitInit; TF.gitCommitAll = gitCommitAll;
function createLab(spec) {
  const L = world(spec); L.cwd0 = spec.cwd || TF.HOME + '/infra';
  if (spec.setup) spec.setup(L, TF);
  L.ev = []; L.R = {}; L.seen = {}; L.ui = { route: spec.route || 'files', dir: spec.cwd || TF.HOME + '/infra' }; L.term = {}; L.clock = Math.max(L.clock, 600);
  return L;
}
function snapshot(L) { const o = Object.assign({}, L); o.R = {}; return JSON.stringify(o); }
function restore(spec, snap) { let L; try { L = typeof snap === 'string' ? JSON.parse(snap) : clone(snap); } catch (e) { return createLab(spec); } if (!L || L.lab !== spec.id || !L.fs) return createLab(spec); L.R = {}; L.ev = L.ev || []; L.ui = L.ui || {}; L.term = L.term || {}; L.plans = L.plans || {}; L.last = L.last || {}; return L; }
TF.createLab = createLab; TF.snapshot = snapshot; TF.restore = restore;

// ===================================================================== API des objectifs (prédicats c(L, api))
function tfFiles(L, dir) { return FS.walk(L, dir).filter(k => /\.tf$/.test(k) && !k.includes('/.terraform/') && L.fs[k].t === 'f'); }
TF.api = {
  cloud: (L, t) => Object.values(byType(L, t)),
  obj: (L, t, id) => byType(L, t)[id] || null,
  bucket: (L, n) => byType(L, 'aws_s3_bucket')[n] || null,
  versioning: (L, n) => (L.s3[n] && L.s3[n].versioning) || 'Disabled',
  pab: (L, n) => byType(L, 'aws_s3_bucket_public_access_block')[n] || null,
  state: (L, dir, ws) => { const r = readState(L, dir, ws || 'default'); return r.st ? instances(r.st) : []; },
  stateRaw: (L, dir, ws) => readState(L, dir, ws || 'default').st,
  inst: (L, dir, addr, ws) => { const r = readState(L, dir, ws || 'default'); return r.st ? findInst(r.st, addr) : null; },
  outputs: (L, dir, ws) => { const r = readState(L, dir, ws || 'default'); return (r.st && r.st.outputs) || {}; },
  plan: (L, dir, o) => plan(L, dir, Object.assign({ input: false }, o || {})),
  clean: (L, dir, ws) => { const save = L.env.TF_WORKSPACE; if (ws) L.env.TF_WORKSPACE = ws; try { const PS = plan(L, dir, { input: false }); return !!PS.done && !PS.errors.length && !hasChanges(PS) && !PS.drift.length; } catch (e) { return false; } finally { if (ws) { if (save === undefined) delete L.env.TF_WORKSPACE; else L.env.TF_WORKSPACE = save; } } },
  valid: (L, dir) => { const m = loadModule(L, dir); return !validateModule(L, m).some(d => d.sev === 'error'); },
  fmtOk: (L, dir) => tfFiles(L, dir).length > 0 && tfFiles(L, dir).every(k => { try { return fmt(L.fs[k].c, P.base(k)) === L.fs[k].c; } catch (e) { return false; } }),
  file: (L, p) => FS.read(L, p),
  has: (L, p, re) => { const s = FS.read(L, p); return s != null && re.test(s); },
  anyTf: (L, dir, re) => tfFiles(L, dir).some(k => re.test(L.fs[k].c)),
  mod: (L, dir) => loadModule(L, dir),
  lock: (L, dir) => lockFile(L, dir) || {},
  backend: (L, dir) => backendOf(L, dir),
  lockHeld: (L, dir, ws) => !!lockInfo(L, dir, ws || 'default'),
  s3obj: (L, b, k) => s3Get(L, b, k),
  ws: (L, dir) => workspaces(L, dir), wsCur: (L, dir) => wsCur(L, dir),
  ev: (L, n, f) => (L.ev || []).some(e => e.n === n && (!f || f(e))),
  git: (L, root) => L.git[root] || null,
  committed: (L, root, rel) => { const g = L.git[root]; return !!(g && g.commits.length && rel in headTree(g)); },
  commits: (L, root) => (L.git[root] ? L.git[root].commits.length : 0),
  gitClean: (L, root) => { if (!L.git[root]) return false; const s = gitStatus(L, root); return !s.staged.length && !s.unstaged.length && !s.untracked.length; },
};
TF.FSx = FS; TF.tfFiles = tfFiles;
})(typeof window !== 'undefined' ? window : globalThis);

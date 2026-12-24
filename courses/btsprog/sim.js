/* Uptime — cours BTSPROG : modèle sans DOM.
   1. lexique et grammaire d'un sous-ensemble de Python 3.13 ; 2. valeurs, opérateurs, méthodes et modules ;
   3. exécution, traces d'appels au format de CPython et enregistrement pas à pas ; 4. aide en français sur les erreurs ;
   5. le monde d'Aurora : fichiers du poste, demandes du centre de services, sauvegarde d'une mission. */
(function (G) {
'use strict';
const X = G.BPG = {};

// ================================================================ 1. lexique
/* Chaque jeton et chaque nœud porte sa position : ln et eln (lignes, à partir de 1), c et e (colonnes, à partir de 0). */
class SynErr { constructor(msg, p, type) { this.syn = 1; this.type = type || 'SyntaxError'; this.msg = msg; this.ln = p.ln; this.c = p.c; this.e = p.eln && p.eln !== p.ln ? 1e9 : p.e; this.nocaret = !!p.nocaret; } }
const syn = (msg, p, type) => { throw new SynErr(msg, p, type); };
const KW = new Set('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield'.split(' '));
const OPS = ['**=', '//=', '>>=', '<<=', '...', '!=', '==', '<=', '>=', '->', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', ':=', '**', '//', '<<', '>>', '+', '-', '*', '/', '%', '@', '&', '|', '^', '~', '<', '>', '(', ')', '[', ']', '{', '}', ',', ':', '.', ';', '=', '!'];
const ID0 = /[\p{L}_]/u, ID1 = /[\p{L}\p{N}_]/u, CLOSE = { '(': ')', '[': ']', '{': '}' };
const ESC = { n: '\n', t: '\t', r: '\r', '\\': '\\', '\'': '\'', '"': '"', 0: '\0', a: '\x07', b: '\b', '\n': '' };
function unesc(s) {
  return s.replace(/\\(x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|[\s\S])/g, (m, k) => k.length > 1 ? String.fromCharCode(parseInt(k.slice(1), 16)) : k in ESC ? ESC[k] : m);
}
const uPlus = ch => 'U+' + ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0');

// une erreur de lexique devient un jeton : elle n'est signalée que si l'analyse arrive jusque-là, comme dans CPython
function lex(src, o = {}) { const T = []; try { lexTo(T, src, o); } catch (e) { if (!e.syn) throw e; T.push({ t: 'err', err: e, ln: e.ln, c: e.c, eln: e.ln, e: e.e }); } return T; }
function lexTo(T, src, o) {
  const lines = src.split('\n'), ind = [0], alts = [0], par = [], base = o.col || 0, ln0 = o.ln || 1;
  const push = (t, v, ln, c, e, x) => T.push(Object.assign({ t, v, ln, c, eln: ln, e }, x));
  let i = 0;
  while (i < lines.length) {
    let s = lines[i], ln = i + ln0, p = 0;
    if (!par.length && !o.expr) { // indentation d'une nouvelle ligne logique
      const w = /^[ \t]*/.exec(s)[0]; p = w.length;
      if (p === s.length || s[p] === '#') { i++; continue; }
      let col = 0, alt = 0; for (const ch of w) { if (ch === '\t') { col = (col / 8 | 0) * 8 + 8; alt++; } else { col++; alt++; } }
      const top = ind[ind.length - 1], tab = () => syn('inconsistent use of tabs and spaces in indentation', { ln, c: 0, e: 0, nocaret: 1 }, 'TabError');
      if (col === top) { if (alt !== alts[alts.length - 1]) tab(); }
      else if (col > top) { if (alt <= alts[alts.length - 1]) tab(); ind.push(col); alts.push(alt); push('ind', col, ln, 0, p); }
      else {
        while (ind[ind.length - 1] > col) { ind.pop(); alts.pop(); push('ded', '', ln, p, p); }
        if (ind[ind.length - 1] !== col) syn('unindent does not match any outer indentation level', { ln, c: s.length, e: s.length + 1 }, 'IndentationError');
        if (alt !== alts[alts.length - 1]) tab();
      }
    }
    let cont = false;
    while (p < s.length) {
      const ch = s[p], c = p + (i ? 0 : base);
      if (ch === ' ' || ch === '\t' || ch === '\f' || ch === '\r') { p++; continue; }
      if (ch === '#') break;
      if (ch === '\\' && p === s.length - 1) { cont = true; break; }
      if (ch === '\\') syn('unexpected character after line continuation character', { ln, c: c + 1, e: c + 2 });
      const m = /^(f|F|r|R|b|B|rb|br|fr|rf|Rb|bR|u|U)?("""|'''|"|')/.exec(s.slice(p));
      if (m) { // chaînes
        const pre = (m[1] || '').toLowerCase(), q = m[2], l0 = i, c0 = c, isF = pre.includes('f'), raw = pre.includes('r');
        let j = p + m[0].length, buf = '', depth = 0; const map = []; // map : position d'origine de chaque caractère (pour les f-strings)
        for (;;) {
          if (j >= s.length) {
            if (q.length === 3) { if (i + 1 >= lines.length) syn(`unterminated triple-quoted ${isF ? 'f-' : ''}string literal (detected at line ${i + ln0 - (s === '' && i ? 1 : 0)})`, { ln: l0 + ln0, c: c0, e: c0 + 1 }); buf += '\n'; map.push([i, j]); s = lines[++i]; j = 0; continue; }
            if (isF && depth) { const k = map[buf.lastIndexOf('{')]; syn('\'{\' was never closed', { ln: k[0] + ln0, c: k[1], e: k[1] + 1 }); }
            syn(`unterminated ${isF ? 'f-' : ''}string literal (detected at line ${i + ln0})`, { ln: l0 + ln0, c: c0, e: c0 + 1 });
          }
          if (s.startsWith(q, j)) {
            if (!(isF && depth && q.length === 1 && nestedQuote(s, j, q))) break;
            for (const z = s.indexOf(q, j + 1); j <= z; j++) { buf += s[j]; map.push([i, j]); } continue; // texte entre guillemets à l'intérieur des accolades
          }
          if (s[j] === '\\') { buf += s[j]; map.push([i, j]); j++; if (j >= s.length) { if (i + 1 >= lines.length) continue; buf += '\n'; map.push([i, j]); s = lines[++i]; j = 0; } else { buf += s[j]; map.push([i, j]); j++; } continue; }
          if (isF && s[j] === '{') { if (!depth && s[j + 1] === '{') { buf += '{{'; map.push([i, j], [i, j + 1]); j += 2; continue; } depth++; }
          if (isF && s[j] === '}' && depth) depth--;
          buf += s[j]; map.push([i, j]); j++;
        }
        const bef = i === 0 ? base : 0;
        push(isF ? 'fstr' : 'str', isF ? null : raw ? buf : unesc(buf), l0 + ln0, c0, j + q.length + bef, { eln: i + ln0, raw: buf, rawf: raw, last: j + q.length === s.length, map: isF ? map.map(([a, b]) => [a + ln0, b + (a ? 0 : base)]) : null, q });
        ln = i + ln0; p = j + q.length; continue;
      }
      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(s[p + 1] || ''))) {
        const r = s.slice(p); let k;
        if ((k = /^0[xX][0-9a-fA-F_]+|^0[bB][01_]+|^0[oO][0-7_]+/.exec(r))) { push('num', nInt(BigInt(k[0].replace(/_/g, ''))), ln, c, c + k[0].length); p += k[0].length; continue; }
        k = /^(\d[\d_]*)?(\.[\d_]*)?([eE][+-]?\d+)?/.exec(r)[0];
        const nx = r[k.length] || '';
        if (ID0.test(nx)) { const w = /^[\p{L}\p{N}_]+/u.exec(r.slice(k.length))[0]; if (!/^(and|else|for|if|in|is|or)$/.test(w)) syn('invalid decimal literal', { ln, c: c + k.length - 1, e: c + k.length }); }
        const isInt = /^[\d_]+$/.test(k);
        if (isInt && /^0+[1-9]/.test(k)) syn('leading zeros in decimal integer literals are not permitted; use an 0o prefix for octal integers', { ln, c, e: c + /^0+/.exec(k)[0].length });
        push('num', isInt ? nInt(BigInt(k.replace(/_/g, ''))) : new F(parseFloat(k.replace(/_/g, ''))), ln, c, c + k.length); p += k.length; continue;
      }
      if (ID0.test(ch)) { let j = p + 1; while (j < s.length && ID1.test(s[j])) j++; const w = s.slice(p, j); push(KW.has(w) ? 'kw' : 'nm', w, ln, c, c + w.length); p = j; continue; }
      const op = OPS.find(x => s.startsWith(x, p));
      if (!op) { const full = String.fromCodePoint(s.codePointAt(p)); if (full === '$' || full === '?' || full === '`') syn('invalid syntax', { ln, c, e: c + 1 }); syn(/\p{C}|\p{Z}/u.test(full) ? `invalid non-printable character ${uPlus(full)}` : `invalid character '${full}' (${uPlus(full)})`, { ln, c, e: c + 1 }); }
      if (CLOSE[op]) par.push({ op, ln, c });
      else if (op === ')' || op === ']' || op === '}') {
        const a = par.pop(); if (!a) syn(`unmatched '${op}'`, { ln, c, e: c + 1 });
        if (CLOSE[a.op] !== op) syn(`closing parenthesis '${op}' does not match opening parenthesis '${a.op}'` + (a.ln !== ln ? ` on line ${a.ln}` : ''), { ln, c, e: c + 1 });
      }
      push('op', op, ln, c, c + op.length); p += op.length;
    }
    if (!par.length && !cont && !o.expr) push('nl', '\n', ln, s.length, s.length + 1);
    i++;
  }
  const L = lines.length + ln0 - 1, bef = lines.length === 1 ? base : 0;
  if (o.expr) push('eof', '', L, lines[lines.length - 1].length + bef, lines[lines.length - 1].length + bef + 1);
  else { while (ind.length > 1) { ind.pop(); push('ded', '', L + 1, 0, 0); } push('eof', '', L + 1, 0, 1); }
  T.open = par[par.length - 1] || null;
}
// dans une f-string, un guillemet identique est permis s'il ouvre une chaîne à l'intérieur des accolades (Python 3.12 et suivants)
function nestedQuote(s, j, q) { const k = s.indexOf(q, j + 1); if (k < 0) return false; const r = s.slice(k + 1); return /^[^{]*\}/.test(r) && r.includes(q); }

// ================================================================ 1 bis. grammaire
const AUG = new Set(['+=', '-=', '*=', '/=', '//=', '%=', '**=', '&=', '|=', '^=', '>>=', '<<=']);
const CMP = new Set(['<', '>', '==', '>=', '<=', '!=']);
const LABEL = { num: 'literal', str: 'literal', fstr: 'f-string expression', call: 'function call', bin: 'expression', un: 'expression', cmp: 'comparison', bool: 'expression', not: 'expression', lam: 'lambda', tern: 'conditional expression', dict: 'dict literal', set: 'set display', lc: 'list comprehension', dc: 'dict comprehension', gen: 'generator expression' };

class Parser {
  constructor(T, o = {}) { this.T = T; this.i = 0; this.par = 0; this.fnDepth = 0; this.loop = 0; this.o = o; }
  get tk() { const t = this.T[this.i]; if (t.t === 'err') throw t.err; return t; }
  is(v) { const t = this.tk; return (t.t === 'op' || t.t === 'kw') && t.v === v; }
  ok(v) { if (this.is(v)) return this.T[this.i++]; return null; }
  bad(t = this.tk) {
    if (t.t === 'ind') syn('unexpected indent', { ln: t.ln, c: 0, e: 0, nocaret: 1 }, 'IndentationError');
    const op = this.T.open; if (op && (t.t === 'eof' || t.ln > op.ln)) syn(`'${op.op}' was never closed`, { ln: op.ln, c: op.c, e: op.c + 1 });
    const late = this.T[this.T.length - 1]; if (late.t === 'err') throw late.err; // CPython signale d'abord une erreur de lexique plus loin dans le fichier
    if (this.o.f && t.t === 'eof') syn('f-string: expecting \'}\'', t);
    syn('invalid syntax', t);
  }
  need(v) { return this.ok(v) || this.bad(); }
  node(k, a, x) { const b = this.T[this.i - 1] || a; return Object.assign({ k, ln: a.ln, c: a.c, eln: b.eln, e: b.e }, x); }
  name() { const t = this.tk; if (t.t !== 'nm') this.bad(); this.i++; return t.v; }

  file() { const B = []; while (this.tk.t !== 'eof') { if (this.tk.t === 'nl') { this.i++; continue; } B.push(...this.stmt()); } return B; }
  block(what, at) {
    if (!this.ok(':')) syn('expected \':\'', this.tk);
    if (this.tk.t !== 'nl') return this.simple();
    this.i++; const t = this.tk;
    if (t.t !== 'ind') { const p = t.t === 'eof' || t.t === 'ded' ? this.lastTok() : t; syn(`expected an indented block after ${what} on line ${at.ln}`, p, 'IndentationError'); }
    this.i++; const B = []; while (this.tk.t !== 'ded' && this.tk.t !== 'eof') { if (this.tk.t === 'nl') { this.i++; continue; } B.push(...this.stmt()); }
    if (this.tk.t === 'ded') this.i++; return B;
  }
  lastTok() { let j = this.i; while (this.T[j].t === 'ded') j++; const t = this.T[j]; if (t.t !== 'eof') return t; const p = this.T[this.i - 1]; return { ln: p.ln, c: p.c, e: p.e, nocaret: 1 }; }
  // « expected ':' » seulement si la ligne s'arrête là, comme CPython pour if, while, for…
  head() { if (!this.is(':')) { if (this.tk.t === 'nl') syn('expected \':\'', this.tk); this.bad(); } }
  stmt() {
    const a = this.tk; if (a.t !== 'kw') return this.simple();
    const f = this['s_' + a.v]; if (!f) return this.simple();
    this.i++; return [f.call(this, a)];
  }
  s_if(a, w = 'if') {
    const t = this.cond(); this.head(); const b = this.block(`'${w}' statement`, a); let o = null; const n = { k: 'if', ln: a.ln, c: a.c, eln: a.ln, e: a.e, t, b };
    if (this.is('elif')) { const x = this.tk; this.i++; o = [this.s_if(x, 'elif')]; o.elif = 1; }
    else if (this.is('else')) { const x = this.tk; this.i++; o = this.block('\'else\' statement', x); o.ln = x.ln; }
    n.o = o; return n;
  }
  cond() { // condition : « = » au lieu de « == » donne un message à part
    const a = this.tk, t = this.test();
    if (this.is('=')) {
      if (t.k === 'name' || t.k === 'attr' || t.k === 'sub') { if (t.k !== 'name') syn(`cannot assign to ${t.k === 'attr' ? 'attribute' : 'subscript'} here. Maybe you meant '==' instead of '='?`, t); const at = this.i++; let r; try { r = this.disj(); } catch (e) { this.i = at; this.bad(); } syn('invalid syntax. Maybe you meant \'==\' or \':=\' instead of \'=\'?', { ln: a.ln, c: a.c, eln: r.eln, e: r.e }); }
      this.assignErr(t, true);
    }
    return t;
  }
  s_while(a) { const t = this.cond(); this.head(); this.loop++; const b = this.block('\'while\' statement', a); this.loop--; let o = null; if (this.is('else')) { const x = this.tk; this.i++; o = this.block('\'else\' statement', x); } return { k: 'while', ln: a.ln, c: a.c, eln: a.ln, e: a.e, t, b, o }; }
  s_for(a) {
    const g = this.targets(); this.need('in'); const it = this.testlist(); this.head(); this.loop++; const b = this.block('\'for\' statement', a); this.loop--;
    let o = null; if (this.is('else')) { const x = this.tk; this.i++; o = this.block('\'else\' statement', x); } return { k: 'for', ln: a.ln, c: a.c, eln: a.ln, e: a.e, g, it, b, o };
  }
  targets() { const a = this.tk, L = [this.target1()]; let tup = false; while (this.ok(',')) { tup = true; if (this.is('in') || this.is('=')) break; L.push(this.target1()); } return tup ? this.node('tup', a, { l: L }) : L[0]; }
  target1() { const a = this.tk; if (this.ok('(')) { const t = this.targets(); this.need(')'); return t; } const t = this.primary(); if (t.k !== 'name' && t.k !== 'sub' && t.k !== 'attr') syn(`cannot assign to ${LABEL[t.k] || 'literal'}`, a); return t; }
  s_def(a) {
    const n = this.name(); if (!this.is('(')) syn('expected \'(\'', this.tk); this.i++; const P = []; let star = null, dstar = null, def = false;
    while (!this.is(')')) {
      if (this.ok('**')) dstar = this.name(); else if (this.ok('*')) star = this.name();
      else { const t = this.tk, nm = this.name(); if (this.ok(':')) this.test(); let d; if (this.ok('=')) { d = this.test(); def = true; } else if (def && !star) syn('parameter without a default follows parameter with a default', t); if (P.some(x => x.n === nm)) syn(`duplicate argument '${nm}' in function definition`, t); P.push({ n: nm, d, ko: star != null }); }
      if (!this.ok(',')) break;
    }
    this.need(')'); if (this.ok('->')) this.test();
    const lp = this.loop; this.loop = 0; this.fnDepth++; const b = this.block('function definition', a); this.fnDepth--; this.loop = lp;
    return { k: 'def', ln: a.ln, c: a.c, eln: a.ln, e: a.e, n, P, star, dstar, b, loc: locals(P, star, dstar, b) };
  }
  s_class(a) { const n = this.name(); let base = null; if (this.ok('(')) { if (!this.is(')')) base = this.test(); this.need(')'); } const fd = this.fnDepth; this.fnDepth = 0; const b = this.block('class definition', a); this.fnDepth = fd; return { k: 'class', ln: a.ln, c: a.c, eln: a.ln, e: a.e, n, base, b }; }
  s_try(a) {
    const b = this.block('\'try\' statement', a), H = []; let o = null, f = null;
    while (this.is('except')) { const x = this.tk; this.i++; let t = null, as = null; if (!this.is(':')) { t = this.test(); if (this.is(',')) syn('multiple exception types must be parenthesized', { ln: t.ln, c: t.c, e: this.T[this.i + 1].e }); if (this.ok('as')) as = this.name(); } H.push({ ln: x.ln, t, as, b: this.block('\'except\' statement', x) }); }
    if (H.length && this.is('else')) { const x = this.tk; this.i++; o = this.block('\'else\' statement', x); }
    if (this.is('finally')) { const x = this.tk; this.i++; f = this.block('\'finally\' statement', x); }
    if (!H.length && !f) syn('expected \'except\' or \'finally\' block', this.lastTok0()); return { k: 'try', ln: a.ln, c: a.c, eln: a.ln, e: a.e, b, H, o, f };
  }
  lastTok0() { let j = this.i; while (this.T[j].t === 'ded') j++; return this.T[j]; }
  s_with(a) { const I = []; do { const e = this.test(); I.push({ e, as: this.ok('as') ? this.target1() : null }); } while (this.ok(',')); this.head(); return { k: 'with', ln: a.ln, c: a.c, eln: a.ln, e: a.e, I, b: this.block('\'with\' statement', a) }; }
  s_async(a) { syn('[Simulation] async n\'est pas pris en charge par ce simulateur', a); }

  simple() {
    const L = []; for (;;) { L.push(this.small()); if (this.ok(';')) { if (this.tk.t === 'nl') { this.i++; return L; } continue; } if (this.tk.t === 'nl') { this.i++; return L; } if (this.tk.t === 'eof') return L; this.bad(); }
  }
  small() {
    const a = this.tk;
    if (a.t === 'kw') switch (a.v) {
      case 'pass': this.i++; return this.node('pass', a);
      case 'break': this.i++; if (!this.loop) syn('\'break\' outside loop', a); return this.node('break', a);
      case 'continue': this.i++; if (!this.loop) syn('\'continue\' not properly in loop', a); return this.node('cont', a);
      case 'return': { this.i++; const v = this.eos() ? null : this.testlist(), n = this.node('ret', a, { v }); if (!this.fnDepth) syn('\'return\' outside function', n); return n; }
      case 'raise': { this.i++; let v = null, fr = null; if (!this.eos()) { v = this.test(); if (this.ok('from')) fr = this.test(); } return this.node('raise', a, { v, fr }); }
      case 'assert': { this.i++; const v = this.test(); const m = this.ok(',') ? this.test() : null; return this.node('assert', a, { v, m }); }
      case 'del': { this.i++; const g = this.targets(); return this.node('del', a, { g: g.k === 'tup' ? g.l : [g] }); }
      case 'global': case 'nonlocal': { this.i++; const N = [this.name()]; while (this.ok(',')) N.push(this.name()); return this.node('global', a, { N, nl: a.v === 'nonlocal' }); }
      case 'import': { this.i++; const M = []; if (this.eos()) syn('Expected one or more names after \'import\'', this.tk); do { let n = this.name(); while (this.ok('.')) n += '.' + this.name(); M.push([n, this.ok('as') ? this.name() : null]); } while (this.ok(',')); return this.node('imp', a, { M }); }
      case 'from': { this.i++; let n = this.name(); while (this.ok('.')) n += '.' + this.name(); this.need('import'); const p = this.ok('('), N = []; if (this.ok('*')) N.push(['*', null]); else do { if (p && this.is(')')) break; N.push([this.name(), this.ok('as') ? this.name() : null]); } while (this.ok(',')); if (p) this.need(')'); return this.node('from', a, { m: n, N }); }
      case 'yield': syn('[Simulation] yield n\'est pas pris en charge par ce simulateur', a);
    }
    if (a.t === 'nm' && (a.v === 'print' || a.v === 'exec')) { // print "texte" : syntaxe de Python 2
      const b = this.T[this.i + 1]; if (b.t === 'str' || b.t === 'fstr' || b.t === 'nm' || b.t === 'num') { this.i++; const v = this.testlist(); syn(`Missing parentheses in call to '${a.v}'. Did you mean ${a.v}(...)?`, { ln: a.ln, c: a.c, eln: v.eln, e: v.e }); }
    }
    const v = this.testlist();
    if (this.tk.t === 'op' && AUG.has(this.tk.v)) { const op = this.tk; if (v.k !== 'name' && v.k !== 'sub' && v.k !== 'attr') syn(`'${LABEL[v.k] || (v.k === 'tup' ? 'tuple' : 'literal')}' is an illegal expression for augmented assignment`, v); this.i++; const r = this.testlist(); return this.node('aug', a, { g: v, op: op.v.slice(0, -1), v: r }); }
    if (this.is(':') && (v.k === 'name' || v.k === 'attr' || v.k === 'sub')) { this.i++; this.test(); if (this.ok('=')) return this.node('asg', a, { G: [v], v: this.testlist() }); return this.node('pass', a); }
    if (this.is('=')) {
      const Gs = [v]; let r; while (this.ok('=')) { r = this.testlist(); Gs.push(r); } r = Gs.pop(); Gs.forEach(g => this.checkTarget(g)); return this.node('asg', a, { G: Gs, v: r });
    }
    return this.node('expr', a, { v });
  }
  eos() { const t = this.tk; return t.t === 'nl' || t.t === 'eof' || (t.t === 'op' && t.v === ';'); }
  checkTarget(g) { if (g.k === 'name' || g.k === 'sub' || g.k === 'attr') return; if (g.k === 'tup' || g.k === 'list') { g.l.forEach(x => this.checkTarget2(x)); return; } this.assignErr(g); }
  checkTarget2(g) { if (g.k === 'tup' || g.k === 'list') g.l.forEach(x => this.checkTarget2(x)); else if (g.k !== 'name' && g.k !== 'sub' && g.k !== 'attr') syn(`cannot assign to ${g.k === 'const' ? repr(g.v) : LABEL[g.k] || 'expression'}`, g); }
  assignErr(g, cond) {
    if (g.k === 'const') syn(`cannot assign to ${repr(g.v)}`, g);
    if (cond && (g.k === 'bool' || g.k === 'not' || g.k === 'cmp')) this.bad(); // « if a and b = 1 » : message général de CPython
    if (g.k === 'cmp') syn('cannot assign to comparison', g);
    syn(`cannot assign to ${LABEL[g.k] || 'expression'} here. Maybe you meant '==' instead of '='?`, g);
  }

  testlist() { const a = this.tk, x = this.test(); if (!this.is(',')) return x; const l = [x]; while (this.ok(',')) { if (this.eos() || this.is('=') || this.is(')') || this.is(':')) break; l.push(this.test()); } return this.node('tup', a, { l }); }
  test() {
    const a = this.tk;
    if (this.is('lambda')) { this.i++; const P = []; while (!this.is(':')) { const n = this.name(); P.push({ n, d: this.ok('=') ? this.test() : undefined }); if (!this.ok(',')) break; } this.need(':'); const v = this.test(); return this.node('lam', a, { P, v }); }
    const x = this.disj();
    if (this.is('if')) { this.i++; const t = this.disj(); if (!this.ok('else')) { if (this.is(':')) this.bad(); syn('expected \'else\' after \'if\' expression', { ln: x.ln, c: x.c, eln: t.eln, e: t.e }); } const o = this.test(); return this.node('tern', a, { t, y: x, o }); }
    return x;
  }
  disj() { const a = this.tk, x = this.conj(); if (!this.is('or')) return x; const l = [x]; while (this.ok('or')) l.push(this.conj()); return this.node('bool', a, { op: 'or', l }); }
  conj() { const a = this.tk, x = this.inv(); if (!this.is('and')) return x; const l = [x]; while (this.ok('and')) l.push(this.inv()); return this.node('bool', a, { op: 'and', l }); }
  inv() { const a = this.tk; if (this.ok('not')) { const v = this.inv(); return this.node('not', a, { v }); } return this.comp(); }
  comp() {
    const a = this.tk, x = this.arith(0), O = [], V = [];
    for (;;) {
      const t = this.tk; let op = null;
      if (t.t === 'op' && CMP.has(t.v)) { op = t.v; this.i++; } else if (this.is('in')) { if (this.noIn) break; op = 'in'; this.i++; }
      else if (this.is('is')) { this.i++; op = this.ok('not') ? 'is not' : 'is'; } else if (this.is('not') && this.T[this.i + 1].v === 'in') { this.i += 2; op = 'not in'; } else break;
      O.push(op); V.push(this.arith(0));
    }
    return O.length ? this.node('cmp', a, { l: x, O, V }) : x;
  }
  arith(lv) {
    const LV = [['|'], ['^'], ['&'], ['<<', '>>'], ['+', '-'], ['*', '/', '//', '%', '@']]; if (lv === LV.length) return this.factor();
    const a = this.tk; let x = this.arith(lv + 1); while (this.tk.t === 'op' && LV[lv].includes(this.tk.v)) { const o = this.tk; this.i++; const r = this.arith(lv + 1); x = this.node('bin', a, { op: o.v, l: x, r, ol: o.ln, oc: o.c }); } return x;
  }
  factor() { const a = this.tk; if (a.t === 'op' && (a.v === '-' || a.v === '+' || a.v === '~')) { this.i++; const v = this.factor(); return this.node('un', a, { op: a.v, v }); } const x = this.primary(); if (this.is('**')) { const o = this.tk; this.i++; const r = this.factor(); return this.node('bin', a, { op: '**', l: x, r, ol: o.ln, oc: o.c }); } return x; }
  primary() {
    const a = this.tk; let x = this.atom();
    for (;;) {
      if (this.ok('.')) { const t = this.tk; if (t.t !== 'nm') this.bad(); this.i++; x = this.node('attr', a, { v: x, n: t.v, nc: t.c, nl: t.ln }); }
      else if (this.is('(')) { const p = this.tk; this.i++; const A = this.args(); x = this.node('call', a, { f: x, A: A.A, K: A.K, pc: p.c, pl: p.ln }); }
      else if (this.is('[')) { const p = this.tk; this.i++; const s = this.sub(); this.close(']'); x = this.node('sub', a, { v: x, s, pc: p.c, pl: p.ln }); }
      else return x;
    }
  }
  // fin d'un groupe : l'oubli d'une virgule a son propre message
  close(c, prev) {
    if (this.ok(c)) return; const t = this.tk;
    if (prev && this.exprStart(t) && !(prev.k === 'name' && (t.t === 'str' || t.t === 'fstr') && t.ln === prev.ln)) {
      const op = this.T.open, save = this.i; let b = null; try { b = this.test(); } catch (e) { b = null; } this.i = save;
      if (b && !(op && t.ln > op.ln && this.T.open)) syn('invalid syntax. Perhaps you forgot a comma?', { ln: prev.ln, c: prev.c, eln: b.eln, e: b.e });
      if (b && op && t.ln === op.ln) syn('invalid syntax. Perhaps you forgot a comma?', { ln: prev.ln, c: prev.c, eln: b.eln, e: b.e });
    }
    this.bad();
  }
  exprStart(t) { return t.t === 'nm' || t.t === 'num' || t.t === 'str' || t.t === 'fstr' || (t.t === 'op' && (t.v === '(' || t.v === '[' || t.v === '{')) || (t.t === 'kw' && /^(None|True|False)$/.test(t.v)); }
  args() {
    const A = [], K = []; let last = null;
    while (!this.is(')')) {
      const t = this.tk, n = this.T[this.i + 1];
      if (t.t === 'op' && t.v === '*') { this.i++; A.push({ star: this.test() }); last = null; }
      else if (t.t === 'nm' && n.t === 'op' && n.v === '=') { this.i += 2; if (this.is(')') || this.is(',')) syn('expected argument value expression', { ln: t.ln, c: t.c, e: n.e }); last = this.test(); K.push([t.v, last]); if (K.filter(k => k[0] === t.v).length > 1) syn(`keyword argument repeated: ${t.v}`, { ln: t.ln, c: t.c, eln: last.eln, e: last.e }); }
      else {
        last = this.test();
        if (this.is('for')) { const G = this.gens(); last = this.node('gen', t, { x: last, G }); }
        if (this.is('=')) syn(`expression cannot contain assignment, perhaps you meant "=="?`, { ln: last.ln, c: last.c, e: this.tk.e });
        if (K.length) syn('positional argument follows keyword argument', this.is(',') || this.is(')') ? this.tk : t); A.push(last);
      }
      if (!this.ok(',')) break; last = null;
    }
    this.close(')', last); return { A, K };
  }
  sub() { const a = this.tk; let lo = null, hi = null, st = null; if (this.is(']')) this.bad(); if (!this.is(':')) { lo = this.testlist(); if (!this.is(':')) return lo; } this.need(':'); if (!this.is(':') && !this.is(']')) hi = this.test(); if (this.ok(':') && !this.is(']')) st = this.test(); return this.node('slice', a, { lo, hi, st }); }
  gens() { const G = []; while (this.ok('for')) { const g = this.targets(); this.need('in'); const it = this.disj(), I = []; while (this.ok('if')) I.push(this.disj()); G.push({ g, it, I }); } return G; }
  atom() {
    const t = this.tk;
    if (t.t === 'nm') { this.i++; return this.node('name', t, { n: t.v }); }
    if (t.t === 'num') { this.i++; return this.node('num', t, { v: t.v }); }
    if (t.t === 'str' || t.t === 'fstr') { const P = []; let f = false; while (this.tk.t === 'str' || this.tk.t === 'fstr') { const u = this.tk; this.i++; if (u.t === 'str') P.push(u.v); else { f = true; P.push(...fparts(u, this)); } } return f ? this.node('fstr', t, { P }) : this.node('str', t, { v: P.join('') }); }
    if (t.t === 'kw' && /^(None|True|False)$/.test(t.v)) { this.i++; return this.node('const', t, { v: t.v === 'None' ? null : t.v === 'True' }); }
    if (this.ok('(')) {
      if (this.ok(')')) return this.node('tup', t, { l: [] });
      const x = this.test(); if (this.is('for')) { const G = this.gens(); this.close(')'); return this.node('gen', t, { x, G }); }
      if (this.is(',')) { const l = [x]; let last = null; while (this.ok(',')) { if (this.is(')')) { last = null; break; } l.push(last = this.test()); } this.close(')', last); return this.node('tup', t, { l, par: 1 }); }
      this.close(')', x); return Object.assign({}, x, { par: 1 });
    }
    if (this.ok('[')) {
      if (this.ok(']')) return this.node('list', t, { l: [] });
      const x = this.test(); if (this.is('for')) { const G = this.gens(); this.close(']'); return this.node('lc', t, { x, G }); }
      const l = [x]; let last = x; while (this.ok(',')) { last = null; if (this.is(']')) break; l.push(last = this.test()); } this.close(']', last); return this.node('list', t, { l });
    }
    if (this.ok('{')) {
      if (this.ok('}')) return this.node('dict', t, { l: [] });
      const x = this.test();
      if (this.ok(':')) {
        if (this.is(',') || this.is('}')) syn('expression expected after dictionary key and \':\'', this.T[this.i - 1]);
        const v = this.test(); if (this.is('for')) { const G = this.gens(); this.close('}'); return this.node('dc', t, { x, v, G }); }
        const l = [[x, v]]; let last = v; while (this.ok(',')) { last = null; if (this.is('}')) break; const k = this.test(); if (!this.ok(':')) syn('\':\' expected after dictionary key', { ln: k.eln, c: k.e - 1, e: k.e }); if (this.is(',') || this.is('}')) syn('expression expected after dictionary key and \':\'', this.T[this.i - 1]); last = this.test(); l.push([k, last]); }
        if (!this.is('}') && this.is(':')) this.bad(); this.close('}', last); return this.node('dict', t, { l });
      }
      if (this.is('for')) { const G = this.gens(); this.close('}'); return this.node('lc', t, { x, G, set: 1 }); }
      const l = [x]; let last = x; while (this.ok(',')) { last = null; if (this.is('}')) break; l.push(last = this.test()); } this.close('}', last); return this.node('set', t, { l });
    }
    this.bad();
  }
}
// morceaux d'une f-string : texte, ou { nœud, conversion, format }
function fparts(tk, P) {
  const s = tk.raw, out = []; let buf = '', i = 0;
  const at = k => { const m = tk.map[k] || tk.map[tk.map.length - 1] || [tk.ln, tk.c]; return { ln: m[0], c: m[1] + (k >= tk.map.length ? 1 : 0) }; };
  const flush = () => { if (buf) out.push(tk.rawf ? buf : unesc(buf)); buf = ''; };
  while (i < s.length) {
    const ch = s[i];
    if (ch === '{') {
      if (s[i + 1] === '{') { buf += '{'; i += 2; continue; }
      flush(); const st = i + 1; let j = st, d = 0, q = null;
      for (; j < s.length; j++) { const x = s[j]; if (q) { if (x === q) q = null; continue; } if (x === '"' || x === '\'') { q = x; continue; } if ('([{'.includes(x)) d++; else if (')]}'.includes(x)) { if (x === '}' && !d) break; d--; } else if (!d && (x === ':' || (x === '!' && s[j + 1] !== '='))) break; }
      const src = s.slice(st, j), p0 = at(i); if (!src.trim()) { const p = at(j); syn(`f-string: valid expression required before '${s[j] || '}'}'`, { ln: p.ln, c: p.c, e: p.c + 1 }); }
      let e = src, eq = null; const me = /^([\s\S]*[^=!<>\s])\s*=\s*$/.exec(src); if (me) { eq = src; e = me[1]; }
      const p1 = at(st), sub = new Parser(lex(e, { expr: 1, col: p1.c, ln: p1.ln }), { f: 1 }); if (sub.T.open) syn(`'${sub.T.open.op}' was never closed`, { ln: sub.T.open.ln, c: sub.T.open.c, e: sub.T.open.c + 1 });
      const nd = sub.testlist(); if (sub.tk.t !== 'eof') { if (sub.exprStart(sub.tk)) { const u = sub.test(); syn('invalid syntax. Perhaps you forgot a comma?', { ln: nd.ln, c: nd.c, eln: u.eln, e: u.e }); } syn('f-string: expecting \'=\', or \'!\', or \':\', or \'}\'', sub.tk); }
      let conv = null, spec = null; if (s[j] === '!') { conv = s[j + 1]; if (!conv || !/\w/.test(conv)) { const p = at(j + 1); syn('f-string: missing conversion character', { ln: p.ln, c: p.c, e: p.c + 1 }); } j += 2; }
      if (s[j] === ':') { let k = j + 1, dd = 0; for (; k < s.length; k++) { if (s[k] === '{') dd++; else if (s[k] === '}') { if (!dd) break; dd--; } } const sp = s.slice(j + 1, k); spec = sp.includes('{') ? fparts({ raw: sp, map: tk.map.slice(j + 1, k), ln: tk.ln, c: tk.c }, P) : [sp]; j = k; }
      if (s[j] !== '}') { const p = at(j); if (tk.last) p.c--; syn('f-string: expecting \'}\'', { ln: p.ln, c: p.c, e: p.c + 1 }); }
      const pe = at(j); if (eq) out.push(eq); out.push({ x: nd, conv: conv || (eq && !spec ? 'r' : null), spec, ln: p0.ln, c: p0.c, eln: pe.ln, e: pe.c + 1 }); i = j + 1; continue;
    }
    if (ch === '}') { if (s[i + 1] === '}') { buf += '}'; i += 2; continue; } const p = at(i); syn('f-string: single \'}\' is not allowed', { ln: p.ln, c: p.c, e: p.c + 1 }); }
    if (ch === '\\' && !tk.rawf) { buf += ch + (s[i + 1] || ''); i += 2; continue; }
    buf += ch; i++;
  }
  flush(); return out;
}
// noms affectés dans une fonction : ils sont locaux à toute la fonction
function locals(P, star, dstar, B) {
  const S = new Set(P.map(p => p.n)), g = new Set(); if (star) S.add(star); if (dstar) S.add(dstar);
  const tg = t => { if (t.k === 'name') S.add(t.n); else if (t.k === 'tup' || t.k === 'list') t.l.forEach(tg); };
  const w = b => b && b.forEach(n => { switch (n.k) { case 'asg': n.G.forEach(tg); break; case 'aug': tg(n.g); break; case 'for': tg(n.g); w(n.b); w(n.o); break; case 'while': case 'if': w(n.b); w(n.o); break; case 'try': w(n.b); n.H.forEach(h => { if (h.as) S.add(h.as); w(h.b); }); w(n.o); w(n.f); break; case 'with': n.I.forEach(i => i.as && tg(i.as)); w(n.b); break; case 'def': case 'class': S.add(n.n); break; case 'imp': n.M.forEach(m => S.add(m[1] || m[0].split('.')[0])); break; case 'from': n.N.forEach(m => S.add(m[1] || m[0])); break; case 'global': n.N.forEach(x => g.add(x)); break; } });
  w(B); g.forEach(x => S.delete(x)); return S;
}
function parse(src) { const T = lex(src.replace(/\r\n?/g, '\n')), P = new Parser(T), B = P.file(); if (T.open) syn(`'${T.open.op}' was never closed`, { ln: T.open.ln, c: T.open.c, e: T.open.c + 1 }); return B; }

// ================================================================ 2. valeurs
/* int = number (ou bigint au-delà de 2^53), float = F, str = string, bool, None = null, list = Array, tuple = Tu, dict = Dict,
   set = PSet, range = Rng, fonctions = Fn (Python) ou Bi (interne), classes = Cls, objets = Inst, objets internes = Obj */
class F { constructor(v) { this.v = v; } }
class Tu { constructor(a) { this.a = a; } }
class Rng { constructor(a, b, s) { this.a = a; this.b = b; this.s = s; this.n = Math.max(0, Math.ceil((b - a) / s)); } }
class Dict { constructor(E) { this.m = new Map(); (E || []).forEach(([k, v]) => this.set(k, v)); } get(k) { const e = this.m.get(hash(k)); return e && e[1]; } has(k) { return this.m.has(hash(k)); } set(k, v) { const h = hash(k), e = this.m.get(h); if (e) e[1] = v; else this.m.set(h, [k, v]); } del(k) { return this.m.delete(hash(k)); } get n() { return this.m.size; } keys() { return [...this.m.values()].map(e => e[0]); } vals() { return [...this.m.values()].map(e => e[1]); } items() { return [...this.m.values()].map(e => new Tu([e[0], e[1]])); } }
class PSet { constructor(l) { this.m = new Map(); (l || []).forEach(x => this.add(x)); } add(x) { const h = hash(x); if (!this.m.has(h)) this.m.set(h, x); } has(x) { return this.m.has(hash(x)); } del(x) { return this.m.delete(hash(x)); } get n() { return this.m.size; } list() { return [...this.m.values()]; } }
class Fn { constructor(d, env, glob, file) { this.d = d; this.up = env; this.glob = glob; this.file = file; this.defs = d.P.map(() => undefined); } get name() { return this.d.n || '<lambda>'; } }
class Bi { constructor(name, f, x) { this.name = name; this.f = f; Object.assign(this, x); } }
class Cls { constructor(name, base, d) { this.name = name; this.base = base; this.d = d || new Map(); } find(n) { for (let c = this; c; c = c.base) if (c.d.has(n)) return c.d.get(n); return undefined; } isa(c) { for (let x = this; x; x = x.base) if (x === c) return true; return false; } }
let OID = 0;
class Inst { constructor(cls) { this.cls = cls; this.d = new Map(); this.id = ++OID; } }
class Obj { constructor(tn, a, x) { this.tn = tn; this.a = a || {}; this.id = ++OID; Object.assign(this, x); } }
class Mod { constructor(name, d) { this.name = name; this.d = d; } }
class BM { constructor(self, fn) { this.self = self; this.fn = fn; } get name() { return this.fn.name; } }

const nInt = b => b >= -9007199254740991n && b <= 9007199254740991n ? Number(b) : b;
const isInt = v => typeof v === 'number' || typeof v === 'bigint' || typeof v === 'boolean';
const big = v => typeof v === 'bigint' ? v : BigInt(v);
const numv = v => typeof v === 'number' ? v : v instanceof F ? v.v : typeof v === 'boolean' ? +v : typeof v === 'bigint' ? Number(v) : null;
const EXC = {}; // classes d'exceptions
const exc = (n, b) => (EXC[n] = new Cls(n, b ? EXC[b] : null));
exc('BaseException'); exc('Exception', 'BaseException'); exc('KeyboardInterrupt', 'BaseException'); exc('SystemExit', 'BaseException');
[['ArithmeticError'], ['ZeroDivisionError', 'ArithmeticError'], ['OverflowError', 'ArithmeticError'], ['LookupError'], ['IndexError', 'LookupError'], ['KeyError', 'LookupError'], ['ValueError'], ['UnicodeDecodeError', 'ValueError'], ['TypeError'], ['NameError'], ['UnboundLocalError', 'NameError'], ['AttributeError'], ['ImportError'], ['ModuleNotFoundError', 'ImportError'], ['OSError'], ['FileNotFoundError', 'OSError'], ['IsADirectoryError', 'OSError'], ['PermissionError', 'OSError'], ['EOFError'], ['AssertionError'], ['RuntimeError'], ['RecursionError', 'RuntimeError'], ['NotImplementedError', 'RuntimeError'], ['StopIteration'], ['io.UnsupportedOperation', 'OSError'], ['SyntaxError'], ['IndentationError', 'SyntaxError'], ['TabError', 'IndentationError']].forEach(([n, b]) => exc(n, b || 'Exception'));
class PyErr { constructor(inst) { this.py = 1; this.inst = inst; this.tb = null; } get type() { return this.inst.cls.name; } get msg() { return excStr(this.inst); } }
const mkExc = (c, args) => { const i = new Inst(c); i.args = args; return i; };
const err = (t, ...args) => { throw new PyErr(mkExc(EXC[t], args)); };
const excStr = i => { const a = i.args || []; if (i.errno) return `[Errno ${i.errno}] ${i.strerror}: ${repr(i.filename)}`; if (!a.length) return ''; if (a.length === 1) return i.cls.isa(EXC.KeyError) ? repr(a[0]) : str(a[0]); return repr(new Tu(a)); };
const osErr = (t, no, m, f) => { const i = mkExc(EXC[t], [no, m]); i.errno = no; i.strerror = m; i.filename = f; throw new PyErr(i); };

const tn = v => v === null || v === undefined ? 'NoneType' : typeof v === 'boolean' ? 'bool' : isInt(v) ? 'int' : typeof v === 'string' ? 'str' : v instanceof F ? 'float' : Array.isArray(v) ? 'list' : v instanceof Tu ? 'tuple' : v instanceof Dict ? 'dict' : v instanceof PSet ? 'set' : v instanceof Rng ? 'range' : v instanceof Fn ? 'function' : v instanceof Bi ? v.type ? 'type' : 'builtin_function_or_method' : v instanceof Cls ? 'type' : v instanceof Inst ? v.cls.name : v instanceof Mod ? 'module' : v instanceof BM ? v.fn instanceof Fn ? 'method' : 'builtin_function_or_method' : v instanceof Obj ? v.tn : 'object';
const srepr = s => { const q = s.includes('\'') && !s.includes('"') ? '"' : '\''; return q + s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/\t/g, '\\t').replace(/\r/g, '\\r').replace(/\0/g, '\\x00').replace(/\ufeff/g, '\\ufeff').replace(/[\u00a0\u202f]/g, c => c === '\u00a0' ? '\\xa0' : '\\u202f').split(q).join('\\' + q) + q; };
const fl = v => { if (Number.isNaN(v)) return 'nan'; if (!Number.isFinite(v)) return v > 0 ? 'inf' : '-inf'; if (Object.is(v, -0)) return '-0.0'; const a = Math.abs(v); if (a && (a >= 1e16 || a < 1e-4)) { let [m, e] = v.toExponential().split('e'); const n = +e; return `${m}e${n < 0 ? '-' : '+'}${String(Math.abs(n)).padStart(2, '0')}`; } return Number.isInteger(v) ? v.toFixed(1) : String(v); };
const hex12 = id => '0x7f' + (0x3a5c10000 + id * 0x70).toString(16).padStart(10, '0');
let RD = 0;
function repr(v) {
  if (v === null || v === undefined) return 'None'; if (v === true) return 'True'; if (v === false) return 'False';
  if (typeof v === 'number' || typeof v === 'bigint') return String(v); if (typeof v === 'string') return srepr(v); if (v instanceof F) return fl(v.v);
  if (++RD > 40) { RD = 0; return '[...]'; }
  try {
    if (Array.isArray(v)) return `[${v.map(repr).join(', ')}]`; if (v instanceof Tu) return v.a.length === 1 ? `(${repr(v.a[0])},)` : `(${v.a.map(repr).join(', ')})`;
    if (v instanceof Dict) return `{${[...v.m.values()].map(([k, x]) => `${repr(k)}: ${repr(x)}`).join(', ')}}`; if (v instanceof PSet) return v.n ? `{${v.list().map(repr).join(', ')}}` : 'set()';
    if (v instanceof Rng) return `range(${v.a}, ${v.b}${v.s !== 1 ? `, ${v.s}` : ''})`; if (v instanceof Fn) return `<function ${v.name} at ${hex12(v.d.ln)}>`; if (v instanceof Bi) return v.type ? `<class '${v.name}'>` : `<built-in function ${v.name}>`;
    if (v instanceof Cls) return `<class '${EXC[v.name] === v || /\./.test(v.name) ? v.name : '__main__.' + v.name}'>`; if (v instanceof Mod) return `<module '${v.name}'${v.file ? ` from '${v.file}'` : ''}>`; if (v instanceof BM) return v.fn instanceof Fn ? `<bound method ${v.self.cls ? v.self.cls.name + '.' : ''}${v.name} of ${repr(v.self)}>` : `<built-in method ${v.name} of ${tn(v.self)} object at ${hex12(7)}>`;
    if (v instanceof Inst) { if (v.args) return `${v.cls.name}(${v.args.map(repr).join(', ')})`; const f = v.cls.find('__repr__'); return f ? CUR.call(f, [v]) : `<__main__.${v.cls.name} object at ${hex12(v.id)}>`; }
    if (v instanceof Obj) return v.repr ? v.repr() : `<${v.tn} object at ${hex12(v.id)}>`;
  } finally { if (RD) RD--; } return String(v);
}
let CUR = null; // interpréteur en cours (pour __str__ et __repr__)
const str = v => { if (typeof v === 'string') return v; if (v instanceof Inst) { if (v.args) return excStr(v); const f = v.cls.find('__str__'); if (f) return CUR.call(f, [v]); } if (v instanceof Obj && v.str) return v.str(); return repr(v); };
const truth = v => v instanceof F ? v.v !== 0 : Array.isArray(v) ? v.length > 0 : v instanceof Tu ? v.a.length > 0 : v instanceof Dict || v instanceof PSet || v instanceof Rng ? v.n > 0 : v instanceof Obj && v.len ? v.len() > 0 : !!v;
function hash(k) { if (typeof k === 'string') return 's' + k; const n = numv(k); if (n !== null) return 'n' + (typeof k === 'bigint' ? k : n); if (k === null) return 'N'; if (k instanceof Tu) return 't' + k.a.map(hash).join('\u0001'); if (Array.isArray(k) || k instanceof Dict || k instanceof PSet) err('TypeError', `unhashable type: '${tn(k)}'`); if (k instanceof Obj && k.key) return 'o' + k.key(); if (k instanceof Inst || k instanceof Obj) return 'i' + k.id; return 'x' + repr(k); }
function eq(a, b) {
  if (a === b) return true; const x = numv(a), y = numv(b); if (x !== null && y !== null) return x === y; if (x !== null || y !== null || typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => eq(v, b[i])); if (a instanceof Tu && b instanceof Tu) return eq(a.a, b.a);
  if (a instanceof Dict && b instanceof Dict) return a.n === b.n && a.keys().every(k => b.has(k) && eq(a.get(k), b.get(k))); if (a instanceof PSet && b instanceof PSet) return a.n === b.n && a.list().every(v => b.has(v)); if (a instanceof Rng && b instanceof Rng) return eq(iter(a), iter(b));
  if (a instanceof Obj && b instanceof Obj && a.key && b.key) return a.key() === b.key(); if (a instanceof Inst && a.cls.find('__eq__')) return truth(CUR.call(a.cls.find('__eq__'), [a, b])); return false;
}
function less(a, b, op = '<') {
  const x = numv(a), y = numv(b); if (x !== null && y !== null) return x < y;
  if (typeof a === 'string' && typeof b === 'string') { const p = Array.from(a), q = Array.from(b); for (let i = 0; i < p.length && i < q.length; i++) if (p[i] !== q[i]) return p[i].codePointAt(0) < q[i].codePointAt(0); return p.length < q.length; }
  const l = Array.isArray(a) && Array.isArray(b) ? [a, b] : a instanceof Tu && b instanceof Tu ? [a.a, b.a] : null;
  if (l) { for (let i = 0; i < l[0].length && i < l[1].length; i++) if (!eq(l[0][i], l[1][i])) return less(l[0][i], l[1][i], op); return l[0].length < l[1].length; }
  if (a instanceof Obj && b instanceof Obj && a.tn === b.tn && a.ord) return a.ord() < b.ord(); if (a instanceof Inst && a.cls.find('__lt__')) return truth(CUR.call(a.cls.find('__lt__'), [a, b]));
  err('TypeError', `'${op}' not supported between instances of '${tn(a)}' and '${tn(b)}'`);
}
function iter(v) {
  if (Array.isArray(v)) return v; if (typeof v === 'string') return Array.from(v); if (v instanceof Tu) return v.a; if (v instanceof Dict) return v.keys(); if (v instanceof PSet) return v.list();
  if (v instanceof Rng) { if (v.n > 2e6) err('MemoryError' in EXC ? 'MemoryError' : 'RuntimeError', ''); const o = new Array(v.n); for (let i = 0; i < v.n; i++) o[i] = v.a + i * v.s; return o; } if (v instanceof Obj && v.iter) return v.iter(); err('TypeError', `'${tn(v)}' object is not iterable`);
}
const contains = (c, x) => { if (typeof c === 'string') { if (typeof x !== 'string') err('TypeError', `'in <string>' requires string as left operand, not ${tn(x)}`); return c.includes(x); } if (c instanceof Dict || c instanceof PSet) return c.has(x); if (c instanceof Rng) { const n = numv(x); return n !== null && iter(c).includes(n); } if (!Array.isArray(c) && !(c instanceof Tu) && !(c instanceof Obj && c.iter)) err('TypeError', `argument of type '${tn(c)}' is not iterable`); return iter(c).some(y => eq(y, x)); };

// arrondi exact (au plus proche, l'égalité va au chiffre pair, comme Python)
function fixed(v, n) { const s = v.toFixed(n); if (n > 60 || !Number.isFinite(v) || Math.abs(v) >= 1e21) return s; const L = Math.abs(v).toFixed(Math.min(100, n + 40)), t = L.slice(L.length - (Math.min(100, n + 40) - n)); if (!/^50*$/.test(t)) return s; const lo = L.slice(0, L.length - t.length).replace(/\.$/, ''), even = '02468'.includes(lo[lo.length - 1]); if (!even) return s; return (v < 0 ? '-' : '') + lo; }
function fmt(v, sp) {
  if (!sp) return str(v); if (v instanceof Obj && v.fmt) return v.fmt(sp);
  const m = /^(?:([\s\S])?([<>=^]))?([+\- ])?(#)?(0)?(\d+)?([,_])?(?:\.(\d+))?([a-zA-Z%])?$/.exec(sp); if (!m) err('ValueError', `Invalid format specifier '${sp}' for object of type '${tn(v)}'`);
  let [, fill, al, sg, , zero, w, sep, pr, ty] = m, s, neg = false; const n = numv(v);
  if (n === null) { if (typeof v !== 'string') { if (v instanceof Inst || v === null || typeof v === 'object') err('TypeError', `unsupported format string passed to ${tn(v)}.__format__`); } if (ty && ty !== 's') err('ValueError', `Unknown format code '${ty}' for object of type 'str'`); if (sg) err('ValueError', 'Sign not allowed in string format specifier'); if (sep) err('ValueError', `Cannot specify '${sep}' with 's'.`); s = str(v); if (pr != null) s = Array.from(s).slice(0, +pr).join(''); }
  else {
    const isF = v instanceof F; neg = n < 0 || Object.is(n, -0); let a = Math.abs(n);
    if (ty === 's') err('ValueError', `Unknown format code 's' for object of type '${tn(v)}'`);
    if (isF && ty && 'dxXbo'.includes(ty)) err('ValueError', `Unknown format code '${ty}' for object of type 'float'`); if (ty && !'dxXbofFeEgGn%c'.includes(ty)) err('ValueError', `Unknown format code '${ty}' for object of type '${tn(v)}'`);
    if (!isF && pr != null && (!ty || ty === 'd')) err('ValueError', 'Precision not allowed in integer format specifier');
    if (ty === 'f' || ty === 'F') s = fixed(a, pr == null ? 6 : +pr); else if (ty === '%') s = fixed(a * 100, pr == null ? 6 : +pr) + '%'; else if (ty === 'e' || ty === 'E') { s = a.toExponential(pr == null ? 6 : +pr).replace(/e([+-])(\d)$/, 'e$10$2'); if (ty === 'E') s = s.toUpperCase(); }
    else if (ty === 'x') s = big(v < 0 ? -v : v).toString(16); else if (ty === 'X') s = big(v < 0 ? -v : v).toString(16).toUpperCase(); else if (ty === 'b') s = big(v < 0 ? -v : v).toString(2); else if (ty === 'o') s = big(v < 0 ? -v : v).toString(8); else if (ty === 'c') s = String.fromCodePoint(n);
    else if (isF && (ty === 'g' || pr != null)) { const p = pr == null ? 6 : +pr || 1, e = a ? Math.floor(Math.log10(a)) : 0; s = e < -4 || e >= p ? fl(+a.toPrecision(p)) : String(+a.toPrecision(p)); if (!ty && !/[.e]/.test(s)) s += '.0'; } else s = isF ? fl(a) : String(typeof v === 'bigint' ? (v < 0n ? -v : v) : a);
    if (sep) s = s.replace(/^\d+/, d => d.replace(/\B(?=(\d{3})+(?!\d))/g, sep));
    const sgn = neg ? '-' : sg === '+' ? '+' : sg === ' ' ? ' ' : ''; if (zero && !al) { al = '='; fill = '0'; } if (!al) al = '>'; if (al === '=') { s = sgn + s.padStart(Math.max(0, (+w || 0) - sgn.length), fill || ' '); return s; } s = sgn + s;
  }
  const L = Array.from(s).length, d = (+w || 0) - L; if (d <= 0) return s; const f = fill || (zero ? '0' : ' '); al = al || '<'; if (al === '<') return s + f.repeat(d); if (al === '>') return f.repeat(d) + s; if (al === '^') return f.repeat(d >> 1) + s + f.repeat(d - (d >> 1)); return s + f.repeat(d);
}

const OPN = { '+': '+', '-': '-', '*': '*', '/': '/', '//': '//', '%': '%', '**': '** or pow()' };
function bin(op, a, b, aug) {
  const x = numv(a), y = numv(b);
  if (x !== null && y !== null) {
    if (a instanceof F || b instanceof F || op === '/') {
      switch (op) {
        case '+': return new F(x + y); case '-': return new F(x - y); case '*': return new F(x * y);
        case '/': if (y === 0) err('ZeroDivisionError', a instanceof F || b instanceof F ? 'float division by zero' : 'division by zero'); return new F(x / y);
        case '//': if (y === 0) err('ZeroDivisionError', 'float floor division by zero'); return new F(Math.floor(x / y));
        case '%': if (y === 0) err('ZeroDivisionError', 'float modulo by zero'); { let r = x % y; if (r && (r < 0) !== (y < 0)) r += y; return new F(r); }
        case '**': if (x === 0 && y < 0) err('ZeroDivisionError', '0.0 cannot be raised to a negative power'); return new F(x ** y);
      }
    } else {
      switch (op) {
        case '+': case '-': case '*': { const r = op === '+' ? x + y : op === '-' ? x - y : x * y; if (Number.isSafeInteger(r) && typeof a !== 'bigint' && typeof b !== 'bigint') return r; const p = big(a), q = big(b); return nInt(op === '+' ? p + q : op === '-' ? p - q : p * q); }
        case '//': case '%': { if (y === 0) err('ZeroDivisionError', op === '//' ? 'integer division or modulo by zero' : 'integer modulo by zero'); if (typeof a !== 'bigint' && typeof b !== 'bigint') { const q = Math.floor(x / y); return op === '//' ? q : x - q * y; } const p = big(a), q = big(b); let d = p / q, r = p % q; if (r && (r < 0n) !== (q < 0n)) { d -= 1n; r += q; } return nInt(op === '//' ? d : r); }
        case '**': if (y < 0) { if (x === 0) err('ZeroDivisionError', '0.0 cannot be raised to a negative power'); return new F(x ** y); } if (y > 20000) err('OverflowError', 'exposant trop grand pour ce simulateur'); return nInt(big(a) ** big(b));
        case '<<': return nInt(big(a) << big(b)); case '>>': return nInt(big(a) >> big(b)); case '&': return typeof a === 'boolean' && typeof b === 'boolean' ? a && b : nInt(big(a) & big(b)); case '|': return typeof a === 'boolean' && typeof b === 'boolean' ? a || b : nInt(big(a) | big(b)); case '^': return nInt(big(a) ^ big(b));
      }
    }
  }
  if (op === '+') {
    if (typeof a === 'string') { if (typeof b === 'string') return a + b; err('TypeError', `can only concatenate str (not "${tn(b)}") to str`); }
    if (Array.isArray(a)) { if (Array.isArray(b)) return a.concat(b); if (!aug) err('TypeError', `can only concatenate list (not "${tn(b)}") to list`); }
    if (a instanceof Tu) { if (b instanceof Tu) return new Tu(a.a.concat(b.a)); err('TypeError', `can only concatenate tuple (not "${tn(b)}") to tuple`); }
  }
  if (op === '*') {
    const rep = (s, n) => typeof s === 'string' ? s.repeat(Math.max(0, n)) : Array.isArray(s) ? [].concat(...Array(Math.max(0, n)).fill(s)) : new Tu([].concat(...Array(Math.max(0, n)).fill(s.a))); const sq = v => typeof v === 'string' || Array.isArray(v) || v instanceof Tu;
    if (sq(a) || sq(b)) { const [s, n] = sq(a) ? [a, b] : [b, a]; if (!isInt(n)) err('TypeError', `can't multiply sequence by non-int of type '${tn(n)}'`); if ((s.length || 1) * Number(n) > 1e6) err('OverflowError', 'résultat trop grand pour ce simulateur'); return rep(s, Number(n)); }
  }
  if (op === '%' && typeof a === 'string') return percent(a, b);
  if (a instanceof PSet && b instanceof PSet && '-&|^'.includes(op)) { const p = a.list(), q = b.list(); return new PSet(op === '-' ? p.filter(v => !b.has(v)) : op === '&' ? p.filter(v => b.has(v)) : op === '|' ? p.concat(q) : p.filter(v => !b.has(v)).concat(q.filter(v => !a.has(v)))); }
  if (a instanceof Dict && b instanceof Dict && op === '|') { const r = new Dict(a.items().map(t => t.a)); b.items().forEach(t => r.set(t.a[0], t.a[1])); return r; }
  if (a instanceof Obj && a.bin) { const r = a.bin(op, b); if (r !== undefined) return r; } if (b instanceof Obj && b.rbin) { const r = b.rbin(op, a); if (r !== undefined) return r; }
  if (a instanceof Inst) { const f = a.cls.find({ '+': '__add__', '-': '__sub__', '*': '__mul__' }[op]); if (f) return CUR.call(f, [a, b]); }
  err('TypeError', `unsupported operand type(s) for ${aug ? op + '=' : OPN[op] || op}: '${tn(a)}' and '${tn(b)}'`);
}
function percent(s, v) { let i = 0; const A = v instanceof Tu ? v.a : [v]; const r = s.replace(/%(?:\.(\d+))?(\d+)?([sdfr%])/g, (m, p, w, t) => { if (t === '%') return '%'; if (i >= A.length) err('TypeError', 'not enough arguments for format string'); const x = A[i++]; if (t !== 's' && t !== 'r' && numv(x) === null) err('TypeError', `%${t} format: a real number is required, not ${tn(x)}`); return (t === 's' ? str(x) : t === 'r' ? repr(x) : t === 'd' ? String(Math.trunc(numv(x))) : fixed(numv(x), p == null ? 6 : +p)).padStart(+w || 0); }); if (i < A.length) err('TypeError', 'not all arguments converted during string formatting'); return r; }

// indices et tranches
const idx = (v, n, what) => { if (!isInt(v)) err('TypeError', `${what} indices must be integers or slices, not ${tn(v)}`); let i = Number(v); if (i < 0) i += n; return i; };
function sliceIdx(n, s) { const g = v => { if (v === null || v === undefined) return null; if (!isInt(v)) err('TypeError', 'slice indices must be integers or None or have an __index__ method'); return Number(v); }; const st = g(s.st) ?? 1; if (!st) err('ValueError', 'slice step cannot be zero'); const cl = (v, d) => { if (v === null) return d; if (v < 0) v += n; return st > 0 ? Math.min(Math.max(v, 0), n) : Math.min(Math.max(v, -1), n - 1); }; const a = cl(g(s.lo), st > 0 ? 0 : n - 1), b = cl(g(s.hi), st > 0 ? n : -1), o = []; for (let i = a; st > 0 ? i < b : i > b; i += st) o.push(i); return o; }
function getItem(v, k) {
  const sl = k instanceof Obj && k.tn === 'slice';
  if (typeof v === 'string') { const a = Array.from(v); if (sl) return sliceIdx(a.length, k).map(i => a[i]).join(''); if (!isInt(k)) err('TypeError', `string indices must be integers, not '${tn(k)}'`); const i = idx(k, a.length, 'string'); if (i < 0 || i >= a.length) err('IndexError', 'string index out of range'); return a[i]; }
  if (Array.isArray(v) || v instanceof Tu) { const a = v.a || v, w = v instanceof Tu ? 'tuple' : 'list'; if (sl) { const r = sliceIdx(a.length, k).map(i => a[i]); return v instanceof Tu ? new Tu(r) : r; } const i = idx(k, a.length, w); if (i < 0 || i >= a.length) err('IndexError', `${w} index out of range`); return a[i]; }
  if (v instanceof Dict) { if (!v.has(k)) err('KeyError', k); return v.get(k); } if (v instanceof Rng) { const i = idx(k, v.n, 'range'); if (i < 0 || i >= v.n) err('IndexError', 'range object index out of range'); return v.a + i * v.s; }
  if (v instanceof Inst && v.cls.find('__getitem__')) return CUR.call(v.cls.find('__getitem__'), [v, k]); err('TypeError', `'${tn(v)}' object is not subscriptable`);
}
function setItem(v, k, x) {
  if (Array.isArray(v)) { if (k instanceof Obj && k.tn === 'slice') { const I = sliceIdx(v.length, k); v.splice(I.length ? I[0] : Number(k.lo ?? v.length), I.length, ...iter(x)); return; } const i = idx(k, v.length, 'list'); if (i < 0 || i >= v.length) err('IndexError', 'list assignment index out of range'); v[i] = x; return; }
  if (v instanceof Dict) { v.set(k, x); return; } err('TypeError', `'${tn(v)}' object does not support item assignment`);
}
function delItem(v, k) { if (Array.isArray(v)) { if (k instanceof Obj && k.tn === 'slice') { const I = new Set(sliceIdx(v.length, k)); const r = v.filter((_, i) => !I.has(i)); v.length = 0; v.push(...r); return; } const i = idx(k, v.length, 'list'); if (i < 0 || i >= v.length) err('IndexError', 'list assignment index out of range'); v.splice(i, 1); return; } if (v instanceof Dict) { if (!v.del(k)) err('KeyError', k); return; } err('TypeError', `'${tn(v)}' object doesn't support item deletion`); }

// ------------------------------------------------------------ méthodes des types
const need = (n, A, lo, hi = lo) => { if (A.length < lo) err('TypeError', lo === hi ? `${n}() takes exactly ${lo === 1 ? 'one argument' : lo + ' arguments'} (${A.length} given)` : `${n} expected at least ${lo} argument${lo > 1 ? 's' : ''}, got ${A.length}`); if (A.length > hi) err('TypeError', hi === 0 ? `${n}() takes no arguments (${A.length} given)` : lo === hi ? `${n}() takes exactly ${lo === 1 ? 'one argument' : lo + ' arguments'} (${A.length} given)` : `${n} expected at most ${hi} arguments, got ${A.length}`); };
const wantStr = (n, v, i) => { if (typeof v !== 'string') err('TypeError', i ? `${n}() argument ${i} must be str, not ${tn(v)}` : `${n}() argument must be str, not ${tn(v)}`); return v; };
const strip = (s, ch, m) => { const S = ch == null ? null : new Set(ch), w = c => S ? S.has(c) : /\s/.test(c); let a = 0, b = s.length; if (m & 1) while (a < b && w(s[a])) a++; if (m & 2) while (b > a && w(s[b - 1])) b--; return s.slice(a, b); };
const cap = s => s && s[0].toUpperCase() + s.slice(1).toLowerCase();
const pos = (n, s, A) => { wantStr(n, A[0]); const from = A[1] == null ? 0 : A[1]; return s.indexOf(A[0], from); };
const affix = (n, s, p, f) => p instanceof Tu ? p.a.some(x => s[f](x)) : typeof p === 'string' ? s[f](p) : err('TypeError', `${n} first arg must be str or a tuple of str, not ${tn(p)}`);
const M = {
  str: {
    upper: (s, A) => { need('str.upper', A, 0); return s.toUpperCase(); }, lower: (s, A) => { need('str.lower', A, 0); return s.toLowerCase(); }, capitalize: s => cap(s), title: s => s.toLowerCase().replace(/\p{L}+/gu, w => w[0].toUpperCase() + w.slice(1)), swapcase: s => Array.from(s).map(c => c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()).join(''), casefold: s => s.toLowerCase(),
    strip: (s, A) => strip(s, A[0], 3), lstrip: (s, A) => strip(s, A[0], 1), rstrip: (s, A) => strip(s, A[0], 2),
    split: (s, A, K) => { const sep = A[0] !== undefined ? A[0] : K.sep ?? null, mx = A[1] ?? K.maxsplit ?? -1; if (sep === null) { let r = s.trim(); if (!r) return []; const o = []; while (mx < 0 || o.length < mx) { const m = /\s+/.exec(r); if (!m) break; o.push(r.slice(0, m.index)); r = r.slice(m.index + m[0].length); } o.push(r); return o; } if (typeof sep !== 'string') err('TypeError', `must be str or None, not ${tn(sep)}`); if (!sep) err('ValueError', 'empty separator'); const p = s.split(sep); return mx < 0 || p.length <= mx + 1 ? p : p.slice(0, mx).concat(p.slice(mx).join(sep)); },
    splitlines: s => { const p = s.split(/\r\n|\n|\r/); if (p[p.length - 1] === '') p.pop(); return p; }, join: (s, A) => { need('str.join', A, 1); const L = iter(A[0]); L.forEach((x, i) => { if (typeof x !== 'string') err('TypeError', `sequence item ${i}: expected str instance, ${tn(x)} found`); }); return L.join(s); },
    replace: (s, A) => { if (A.length < 2) err('TypeError', `replace() takes at least 2 positional arguments (${A.length} given)`); wantStr('replace', A[0], 1); wantStr('replace', A[1], 2); if (A[2] == null) return s.split(A[0]).join(A[1]); const p = s.split(A[0]), n = A[2]; return p.slice(0, n + 1).join(A[1]) + (p.length > n + 1 ? A[0] + p.slice(n + 1).join(A[0]) : ''); },
    find: (s, A) => pos('find', s, A), rfind: (s, A) => s.lastIndexOf(wantStr('rfind', A[0])), index: (s, A) => { const i = pos('index', s, A); return i < 0 ? err('ValueError', 'substring not found') : i; }, count: (s, A) => s.split(wantStr('count', A[0])).length - 1,
    startswith: (s, A) => affix('startswith', s, A[0], 'startsWith'), endswith: (s, A) => affix('endswith', s, A[0], 'endsWith'),
    isdigit: s => /^\p{Nd}+$/u.test(s), isnumeric: s => /^\p{N}+$/u.test(s), isdecimal: s => /^\p{Nd}+$/u.test(s), isalpha: s => /^\p{L}+$/u.test(s), isalnum: s => /^[\p{L}\p{N}]+$/u.test(s), isupper: s => /\p{L}/u.test(s) && s === s.toUpperCase(), islower: s => /\p{L}/u.test(s) && s === s.toLowerCase(), isspace: s => /^\s+$/.test(s),
    zfill: (s, A) => { const g = /^[+-]/.exec(s); return g ? g[0] + s.slice(1).padStart(A[0] - 1, '0') : s.padStart(A[0], '0'); }, ljust: (s, A) => s.padEnd(A[0], A[1] || ' '), rjust: (s, A) => s.padStart(A[0], A[1] || ' '), center: (s, A) => { const d = A[0] - s.length; if (d <= 0) return s; const l = (d >> 1) + (d & A[0] & 1); return (A[1] || ' ').repeat(l) + s + (A[1] || ' ').repeat(d - l); },
    format: (s, A, K) => { let n = 0; return s.replace(/\{\{|\}\}|\{(\w*)(?::([^}]*))?\}/g, (m, k, sp) => { if (m === '{{') return '{'; if (m === '}}') return '}'; const v = k === '' ? A[n++] : /^\d+$/.test(k) ? A[+k] : K[k]; if (v === undefined) k && !/^\d/.test(k) ? err('KeyError', k) : err('IndexError', 'Replacement index ' + (k || n - 1) + ' out of range for positional args tuple'); return fmt(v, sp); }); },
    removeprefix: (s, A) => s.startsWith(A[0]) ? s.slice(A[0].length) : s, removesuffix: (s, A) => A[0] && s.endsWith(A[0]) ? s.slice(0, -A[0].length) : s, partition: (s, A) => { const i = s.indexOf(A[0]); return new Tu(i < 0 ? [s, '', ''] : [s.slice(0, i), A[0], s.slice(i + A[0].length)]); },
  },
  list: {
    append: (l, A) => { need('list.append', A, 1); l.push(A[0]); return null; }, extend: (l, A) => { need('list.extend', A, 1); l.push(...iter(A[0])); return null; }, insert: (l, A) => { need('insert', A, 2); l.splice(A[0] < 0 ? Math.max(0, l.length + A[0]) : A[0], 0, A[1]); return null; },
    remove: (l, A) => { need('list.remove', A, 1); const i = l.findIndex(x => eq(x, A[0])); if (i < 0) err('ValueError', 'list.remove(x): x not in list'); l.splice(i, 1); return null; }, pop: (l, A) => { need('pop', A, 0, 1); if (!l.length) err('IndexError', 'pop from empty list'); const i = A.length ? idx(A[0], l.length, 'list') : l.length - 1; if (i < 0 || i >= l.length) err('IndexError', 'pop index out of range'); return l.splice(i, 1)[0]; },
    clear: l => { l.length = 0; return null; }, index: (l, A) => { const i = l.findIndex(x => eq(x, A[0])); return i < 0 ? err('ValueError', `${repr(A[0])} is not in list`) : i; }, count: (l, A) => { need('list.count', A, 1); return l.filter(x => eq(x, A[0])).length; }, reverse: l => { l.reverse(); return null; }, copy: l => l.slice(),
    sort: (l, A, K, I) => { if (A.length) err('TypeError', 'sort() takes no positional arguments'); const r = I.sorted(l, K); l.length = 0; l.push(...r); return null; },
  },
  tuple: { index: (t, A) => { const i = t.a.findIndex(x => eq(x, A[0])); return i < 0 ? err('ValueError', 'tuple.index(x): x not in tuple') : i; }, count: (t, A) => t.a.filter(x => eq(x, A[0])).length },
  dict: {
    get: (d, A) => { need('get', A, 1, 2); return d.has(A[0]) ? d.get(A[0]) : A[1] ?? null; }, keys: d => view('dict_keys', () => d.keys()), values: d => view('dict_values', () => d.vals()), items: d => view('dict_items', () => d.items()), pop: (d, A) => { need('pop', A, 1, 2); if (!d.has(A[0])) return A.length > 1 ? A[1] : err('KeyError', A[0]); const v = d.get(A[0]); d.del(A[0]); return v; },
    setdefault: (d, A) => { if (!d.has(A[0])) d.set(A[0], A[1] ?? null); return d.get(A[0]); }, update: (d, A, K) => { if (A[0] instanceof Dict) A[0].items().forEach(t => d.set(t.a[0], t.a[1])); Object.keys(K).forEach(k => d.set(k, K[k])); return null; }, copy: d => new Dict(d.items().map(t => t.a)), clear: d => { d.m.clear(); return null; },
  },
  set: { add: (s, A) => { s.add(A[0]); return null; }, remove: (s, A) => s.del(A[0]) ? null : err('KeyError', A[0]), discard: (s, A) => { s.del(A[0]); return null; }, union: (s, A) => new PSet(s.list().concat(iter(A[0]))), intersection: (s, A) => { const o = new PSet(iter(A[0])); return new PSet(s.list().filter(x => o.has(x))); }, difference: (s, A) => { const o = new PSet(iter(A[0])); return new PSet(s.list().filter(x => !o.has(x))); }, copy: s => new PSet(s.list()), clear: s => { s.m.clear(); return null; } },
  float: { is_integer: f => Number.isInteger(f.v) }, int: { bit_length: v => big(v).toString(2).replace('-', '').length },
};
const view = (n, f) => new Obj(n, {}, { iter: f, len: () => f().length, repr: () => `${n}(${repr(f())})` });

// ------------------------------------------------------------ noms proches (« Did you mean ») : même calcul que CPython
function lev(a, b, max) { if (a === b) return 0; let p = 0; while (p < a.length && p < b.length && a[p] === b[p]) p++; a = a.slice(p); b = b.slice(p); let q = 0; while (q < a.length && q < b.length && a[a.length - 1 - q] === b[b.length - 1 - q]) q++; if (q) { a = a.slice(0, -q); b = b.slice(0, -q); } if (!a || !b) return 2 * (a.length + b.length); if (b.length < a.length) [a, b] = [b, a]; if ((b.length - a.length) * 2 > max) return max + 1; const row = Array.from(a, (_, i) => 2 * (i + 1)); let res = 0; for (let j = 0; j < b.length; j++) { let d = j * 2, min = 1e9; res = d; for (let i = 0; i < a.length; i++) { const s = d + (b[j] === a[i] ? 0 : b[j].toLowerCase() === a[i].toLowerCase() ? 1 : 2); d = row[i]; res = Math.min(Math.min(res, d) + 2, s); row[i] = res; min = Math.min(min, res); } if (min > max) return max + 1; } return res; }
function near(w, L) { let best = null, bd = w.length; if (w.length > 40) return null; for (const n of L) { if (n === w) continue; const mx = Math.min(Math.floor((n.length + w.length + 3) * 2 / 6), bd - 1), d = lev(w, n, mx); if (d > mx) continue; if (!best || d < bd) { best = n; bd = d; } } return best; }

// ================================================================ 3. exécution
const BRK = { k: 'brk' }, CNT = { k: 'cnt' };
class Halt { constructor(k, x) { this.halt = k; Object.assign(this, x); } } // arrêt décidé par le simulateur : saisie attendue, boucle sans fin, sortie du programme
const plural = (n, a, b) => n === 1 ? a : b;
const listNames = l => l.length === 1 ? `'${l[0]}'` : l.length === 2 ? `'${l[0]}' and '${l[1]}'` : l.slice(0, -1).map(x => `'${x}'`).join(', ') + `, and '${l[l.length - 1]}'`;

/* o = { fs: { read, write, isDir }, cwd, stdin: [lignes], tty, now, seed, argv, max, override } */
class Interp {
  constructor(o = {}) {
    this.o = o; this.fs = o.fs || { read: () => null, write: () => 'Permission denied', isDir: () => false }; this.stdin = (o.stdin || []).slice(); this.seg = []; this.outN = 0; this.steps = 0; this.max = o.max || 120000;
    this.frames = []; this.src = {}; this.mods = {}; this.col = 0; this.handling = null; this.onStep = null; this.asked = 0; this.seed = (o.seed || 7) >>> 0; this.B = builtins(this);
  }
  emit(s, k = 'o') { if (!s) return; const L = this.seg[this.seg.length - 1]; if (L && L.k === k) L.t += s; else this.seg.push({ k, t: s }); this.outN += s.length; if (this.outN > 60000) throw new Halt('flood'); }
  get text() { return this.seg.map(s => s.t).join(''); }
  stream(k) { return this.seg.filter(s => s.k === k || (k === 'o' && s.k === 'p')).map(s => s.t).join(''); }
  get fr() { return this.frames[this.frames.length - 1]; }
  rnd() { let t = this.seed = (this.seed + 0x6D2B79F5) >>> 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }

  // lance un programme ; renvoie { code, err?, halt? }
  run(src, file, G0) {
    this.src[file] = src.replace(/\r\n?/g, '\n').split('\n'); const glob = G0 || new Map([['__name__', '__main__'], ['__file__', file]]); this.glob = glob; CUR = this;
    try {
      const B = parse(src); this.frames = [{ name: '<module>', file, loc: glob, glob, node: B[0] || { ln: 1, c: 0, eln: 1, e: 0 }, ln: 1 }];
      this.block(B); return { code: 0 };
    } catch (e) { return this.end(this.deep(e), file); }
  }
  // pile JavaScript épuisée avant la limite de Python (1 000 appels) : même message, pile complétée
  deep(e) {
    if (!(e instanceof RangeError || (e && e.message === 'too much recursion'))) return e.py ? this.stamp(e) : e;
    try { err('RecursionError', 'maximum recursion depth exceeded'); } catch (x) { const F = this.frames; F.length = Math.max(1, F.length - 5); while (F.length > 1 && F.length < 1000) F.push(F[F.length - 1]); return this.stamp(x); }
  }
  end(e, file) {
    if (e.syn) { const t = this.synText(e, file); this.emitErr(t); return { code: 1, err: e, text: t }; }
    if (e.py) {
      if (e.inst.cls.isa(EXC.SystemExit)) { const a = e.inst.args[0]; if (a === undefined || a === null) return { code: 0 }; if (isInt(a)) return { code: Number(a) & 255 }; this.emitErr(str(a) + '\n'); return { code: 1 }; }
      const t = this.trace(e); this.emitErr(t); return { code: 1, err: e, text: t };
    }
    if (e.halt) return { code: e.halt === 'input' ? -1 : 130, halt: e.halt, prompt: e.prompt };
    throw e;
  }
  emitErr(t) { const n = this.outN; this.outN = 0; this.emit(t, 'e'); this.outN = n; }

  // ---------------------------------------------------------- format des messages (CPython 3.13)
  synText(e, file) {
    const L = (this.src[file] || [])[e.ln - 1] ?? '', lt = L.replace(/^[ \t\f]+/, '').replace(/\s+$/, ''), sp = L.length - L.replace(/^[ \t\f]+/, '').length, a = Math.min(e.c, L.length) - sp; let b = Math.min(e.e, L.length + 1) - sp; if (b <= a) b = a + 1;
    return `  File "${file}", line ${e.ln}\n${lt || !e.nocaret ? `    ${lt}\n` : ''}${e.nocaret || a < 0 ? '' : `    ${' '.repeat(a)}${'^'.repeat(b - a)}\n`}${e.type}: ${e.msg}\n`;
  }
  segment(f) { // lignes concernées et repères ~ et ^
    const n = f.node, S = this.src[f.file]; if (!S || !n || S[n.ln - 1] === undefined || !S[n.ln - 1].trim()) return ''; let L = S.slice(n.ln - 1, n.eln); const ded = Math.min(...L.filter(x => x.trim()).map(x => /^\s*/.exec(x)[0].length)); L = L.map(x => x.slice(ded).trimEnd());
    const a = Math.max(0, n.c - ded), z = Math.max(0, n.e - ded), last = L.length - 1; let A = null; // A : début et fin de la partie « ^ »
    if (n.k === 'bin') A = [n.ol - n.ln, n.oc - ded, n.ol - n.ln, n.oc - ded + n.op.length]; else if (n.k === 'call' || n.k === 'sub') A = [n.pl - n.ln, n.pc - ded, last, z];
    let show = !!A || !!L[0].slice(0, a).trim() || !!L[last].slice(z).trim(); const st = f.stmt, u8 = s => unescape(encodeURIComponent(s)).length;
    if (st && n.k === 'call' && st.ln === n.ln && ((st.k === 'ret' && st.v === n && n.f.k === 'name') || (st.k === 'asg' && st.v === n && st.G.length === 1 && st.G[0].k === 'name')) && u8(L[0].slice(0, a)) === a && u8(L[0].slice(0, z)) === z) show = false;
    const sig = new Set([0, last]); if (A) [A[0] - 1, A[0], A[0] + 1, A[2] - 1, A[2], A[2] + 1].forEach(i => sig.add(i)); const I = [...sig].filter(i => i >= 0 && i <= last).sort((x, y) => x - y); let o = '';
    const one = i => { o += `    ${L[i]}\n`; if (!show) return; const ns = /^\s*/.exec(L[i])[0].length, m = i === last ? z : L[i].length; let c = ''; for (let k = 0; k < m; k++) c += k < ns || (i === 0 && k < a) ? ' ' : !A ? '^' : (i > A[0] || (i === A[0] && k >= A[1])) && (i < A[2] || (i === A[2] && k < A[3])) ? '^' : '~'; o += `    ${c}\n`; };
    I.forEach((i, k) => { if (k) { const d = i - I[k - 1]; if (d === 2) one(i - 1); else if (d > 2) o += `    ...<${d - 1} lines>...\n`; } one(i); }); return o;
  }
  trace(e) {
    const one = x => {
      const i = x.inst; let o = 'Traceback (most recent call last):\n', key = null, n = 0; const flush = () => { if (n > 3) o += `  [Previous line repeated ${n - 3} more time${n - 3 > 1 ? 's' : ''}]\n`; };
      for (const f of x.tb || []) { const k = f.file + f.node.ln + f.name; if (k !== key) { flush(); key = k; n = 0; } if (++n > 3) continue; o += `  File "${f.file}", line ${f.node.ln}, in ${f.name}\n${this.segment(f)}`; } flush();
      if (i.synErr) return o + this.synText(i.synErr, i.synFile);
      const m = excStr(i), t = i.cls.name; return o + (m === '' ? t : `${t}: ${m}${i.hint || ''}`) + '\n';
    };
    let o = ''; const c = e.inst.cause || (!e.inst.noctx && e.inst.ctx); if (c && c !== e) o = this.trace(c) + (e.inst.cause ? '\nThe above exception was the direct cause of the following exception:\n\n' : '\nDuring handling of the above exception, another exception occurred:\n\n'); return o + one(e);
  }

  // ---------------------------------------------------------- instructions
  block(B) { for (let i = 0; i < B.length; i++) { const r = this.st(B[i]); if (r) return r; } }
  tick(n) { if (++this.steps > this.max) throw new Halt('loop'); const f = this.fr; f.ln = n.ln; f.node = n; f.stmt = n; if (this.onStep) this.onStep(n.ln, f, n); }
  st(n) {
    if (n.k !== 'while' && n.k !== 'for') this.tick(n);
    const f = this.fr;
    switch (n.k) {
      case 'expr': { const v = this.ev(n.v); if (this.echo && f === this.frames[0] && v !== null) { f.loc.set('_', v); this.emit(repr(v) + '\n'); } return; }
      case 'asg': { const v = this.ev(n.v); for (const g of n.G) this.assign(g, v); return; }
      case 'aug': this.aug(n); return;
      case 'if': if (truth(this.ev(n.t))) return this.block(n.b); if (n.o) return this.block(n.o); return;
      case 'while': for (;;) { this.tick(n); if (!truth(this.ev(n.t))) break; const r = this.block(n.b); if (r === BRK) return; if (r && r !== CNT) return r; } if (n.o) return this.block(n.o); return;
      case 'for': {
        this.tick(n); const src = this.ev(n.it); f.node = n.it; const live = Array.isArray(src), it = iter(src), n0 = src instanceof Dict ? src.n : -1;
        for (let i = 0; i < it.length; i++) { if (i) this.tick(n); if (n0 >= 0 && src.n !== n0) { f.node = n.it; err('RuntimeError', 'dictionary changed size during iteration'); } this.assign(n.g, live ? src[i] : it[i]); const r = this.block(n.b); if (r === BRK) return; if (r && r !== CNT) return r; }
        if (n0 >= 0 && src.n !== n0) { f.node = n.it; err('RuntimeError', 'dictionary changed size during iteration'); } if (this.onStep && it.length) this.tick(n); if (n.o) return this.block(n.o); return;
      }
      case 'def': { const g = this.mkFn(n); this.setVar(n.n, g); return; }
      case 'class': { let base = null; if (n.base) { base = this.ev(n.base); if (!(base instanceof Cls)) err('NotImplementedError', '[Simulation] seul un héritage de classe Python est pris en charge'); } const c = new Cls(n.n, base), fr = { name: n.n, file: f.file, loc: c.d, glob: f.glob, node: n, cls: 1, up: f === this.frames[0] ? null : f }; this.frames.push(fr); this.block(n.b); this.frames.pop(); c.d.forEach(v => { if (v instanceof Fn) v.q = n.n + '.' + v.d.n; }); this.setVar(n.n, c); return; }
      case 'ret': return { ret: n.v ? this.ev(n.v) : null };
      case 'pass': return; case 'break': return BRK; case 'cont': return CNT;
      case 'global': return;
      case 'del': n.g.forEach(g => { if (g.k === 'name') { f.node = g; this.look(g); f.loc.delete(g.n); } else if (g.k === 'sub') { const v = this.ev(g.v), k = this.ev(g.s); f.node = g; delItem(v, k); } else { const v = this.ev(g.v); if (v instanceof Inst) v.d.delete(g.n); } }); return;
      case 'assert': { const v = this.ev(n.v); if (!truth(v)) { const m = n.m ? [this.ev(n.m)] : []; f.node = n.v; this.raise(mkExc(EXC.AssertionError, m)); } return; }
      case 'raise': {
        if (!n.v) { if (!this.handling) err('RuntimeError', 'No active exception to reraise'); throw this.handling; }
        let v = this.ev(n.v); const c = n.fr ? this.ev(n.fr) : undefined; f.node = n; if (v instanceof Cls && v.isa(EXC.BaseException)) v = this.inst(v, [], {}); if (!(v instanceof Inst && v.args)) err('TypeError', 'exceptions must derive from BaseException'); if (c === null) v.noctx = 1; else if (c) v.cause = this.handling && this.handling.inst === c ? this.handling : Object.assign(new PyErr(c), { tb: [] }); this.raise(v); return;
      }
      case 'try': return this.try_(n);
      case 'with': {
        const C = []; for (const i of n.I) { const c = this.ev(i.e); f.node = i.e; if (!(c instanceof Obj && c.exit)) { if (c instanceof Inst && c.cls.find('__enter__')) { const v = this.call(c.cls.find('__enter__'), [c]); if (i.as) this.assign(i.as, v); C.push({ exit: () => this.call(c.cls.find('__exit__'), [c, null, null, null]) }); continue; } err('TypeError', `'${tn(c)}' object does not support the context manager protocol`); } C.push(c); if (i.as) this.assign(i.as, c); }
        try { return this.block(n.b); } finally { C.reverse().forEach(c => c.exit()); }
      }
      case 'imp': for (const [m, as] of n.M) { const x = this.imp(m); this.setVar(as || m.split('.')[0], x); } return;
      case 'from': { const x = this.imp(n.m); for (const [a, as] of n.N) { if (a === '*') { x.d.forEach((v, k) => { if (k[0] !== '_') this.setVar(k, v); }); continue; } if (!x.d.has(a)) { const s = near(a, [...x.d.keys()].filter(k => k[0] !== '_').sort()), i = mkExc(EXC.ImportError, [`cannot import name '${a}' from '${n.m}' (${x.file || 'unknown location'})`]); if (s) i.hint = `. Did you mean: '${s}'?`; this.raise(i); } this.setVar(as || a, x.d.get(a)); } return; }
    }
    throw new Error('instruction inconnue : ' + n.k);
  }
  raise(i) { throw new PyErr(i); }
  // toute erreur Python reçoit sa pile d'appels au moment où elle est levée
  stamp(e) { if (e.py && !e.tb) { e.tb = this.frames.map(f => ({ name: f.name, file: f.file, node: f.node, stmt: f.stmt })); if (this.handling && this.handling !== e && !e.inst.ctx) e.inst.ctx = this.handling; } return e; }
  try_(n) {
    const depth = this.frames.length, f = this.fr; let res, pend = null;
    const guard = g => { try { return g(); } catch (e) { throw this.deep(e); } };
    try {
      try { res = guard(() => this.block(n.b)); if (!res && n.o) res = this.block(n.o); }
      catch (e) {
        if (!e.py) throw e; this.stamp(e); this.frames.length = depth; let hit = null;
        for (const h of n.H) { if (!h.t) { hit = h; break; } f.node = h.t; f.ln = h.ln; const t = this.ev(h.t), L = t instanceof Tu ? t.a : [t]; if (L.some(c => c instanceof Cls && e.inst.cls.isa(c))) { hit = h; break; } }
        if (!hit) throw e; const prev = this.handling; e.tb = e.tb.slice(depth - 1); this.handling = e; if (hit.as) this.setVar(hit.as, e.inst); try { res = guard(() => this.block(hit.b)); } finally { this.handling = prev; }
      }
    } catch (e) { pend = e; }
    if (n.f) { if (pend && pend.py) { this.stamp(pend); this.frames.length = depth; } if (!(pend && pend.halt)) { const r = this.block(n.f); if (r) return r; } }
    if (pend) throw pend; return res;
  }
  setVar(n, v) { const f = this.fr; if (f.fn && !f.fn.d.loc.has(n) && f.fn.d.b) { for (let e = f.up; e; e = e.up) if (e.loc.has(n)) { e.loc.set(n, v); return; } f.glob.set(n, v); return; } if (this.o.override && f === this.frames[0] && n in this.o.override && !(this.ovd ||= {})[n]) { this.ovd[n] = 1; v = toPy(this.o.override[n]); } f.loc.set(n, v); }
  assign(g, v) {
    const f = this.fr;
    if (g.k === 'name') return this.setVar(g.n, v);
    if (g.k === 'sub') { const o = this.ev(g.v), k = this.ev(g.s); f.node = g; return setItem(o, k, v); }
    if (g.k === 'attr') { const o = this.ev(g.v); f.node = g; if (o instanceof Inst) { o.d.set(g.n, v); return; } if (o instanceof Cls || o instanceof Mod) { o.d.set(g.n, v); return; } this.noAttr(o, g.n, o === null || typeof o !== 'object' || Array.isArray(o) || o instanceof Dict ? '' : ''); }
    f.node = g; let L; try { L = iter(v); } catch (e) { if (e.py) err('TypeError', `cannot unpack non-iterable ${tn(v)} object`); throw e; }
    if (L.length < g.l.length) err('ValueError', `not enough values to unpack (expected ${g.l.length}, got ${L.length})`); if (L.length > g.l.length) err('ValueError', `too many values to unpack (expected ${g.l.length}${Array.isArray(v) || v instanceof Tu || v instanceof Dict ? '' : ''})`); g.l.forEach((x, i) => this.assign(x, L[i]));
  }
  aug(n) {
    const f = this.fr, g = n.g; let o, k, cur; if (g.k === 'name') { f.node = g; cur = this.look(g); } else if (g.k === 'sub') { o = this.ev(g.v); k = this.ev(g.s); f.node = g; cur = getItem(o, k); } else { o = this.ev(g.v); f.node = g; cur = this.attr(o, g.n); }
    const v = this.ev(n.v); f.node = n; let r; if (n.op === '+' && Array.isArray(cur)) { cur.push(...iter(v)); r = cur; } else r = bin(n.op, cur, v, true);
    if (g.k === 'name') this.setVar(g.n, r); else if (g.k === 'sub') setItem(o, k, r); else if (o instanceof Inst || o instanceof Cls) o.d.set(g.n, r);
  }

  // ---------------------------------------------------------- expressions
  look(n) {
    const f = this.fr, k = n.n; if (f.loc.has(k)) return f.loc.get(k);
    if (f.fn && f.fn.d.loc && f.fn.d.loc.has(k)) err('UnboundLocalError', `cannot access local variable '${k}' where it is not associated with a value`);
    for (let e = f.up; e; e = e.up) if (!e.cls && e.loc.has(k)) return e.loc.get(k);
    if (f.glob.has(k)) return f.glob.get(k); if (k in this.B) return this.B[k]; if (EXC[k]) return EXC[k];
    const i = mkExc(EXC.NameError, [`name '${k}' is not defined`]), self = f.loc.get('self'); let s = self instanceof Inst && (self.d.has(k) || self.cls.find(k)) ? 'self.' + k : near(k, [...f.loc.keys(), ...f.glob.keys(), ...Object.keys(this.B), ...Object.keys(EXC)]);
    if (STD.has(k)) i.hint = s ? `. Did you mean: '${s}'? Or did you forget to import '${k}'?` : `. Did you forget to import '${k}'?`; else if (s) i.hint = `. Did you mean: '${s}'?`; this.raise(i);
  }
  ev(n) {
    switch (n.k) {
      case 'num': case 'str': case 'const': return n.v;
      case 'name': { const f = this.fr; if (f.loc.has(n.n)) return f.loc.get(n.n); f.node = n; return this.look(n); }
      case 'bin': { const a = this.ev(n.l), b = this.ev(n.r); this.fr.node = n; return bin(n.op, a, b); }
      case 'call': return this.evCall(n);
      case 'attr': { const v = this.ev(n.v); this.fr.node = n; return this.attr(v, n.n); }
      case 'sub': { const v = this.ev(n.v), k = this.ev(n.s); this.fr.node = n; return getItem(v, k); }
      case 'slice': return new Obj('slice', {}, { lo: n.lo && this.ev(n.lo), hi: n.hi && this.ev(n.hi), st: n.st && this.ev(n.st) });
      case 'cmp': { let a = this.ev(n.l); for (let i = 0; i < n.O.length; i++) { const b = this.ev(n.V[i]); this.fr.node = n; if (!this.cmp(n.O[i], a, b)) return false; a = b; } return true; }
      case 'bool': { let v; for (const x of n.l) { v = this.ev(x); if (truth(v) === (n.op === 'or')) return v; } return v; }
      case 'not': return !truth(this.ev(n.v));
      case 'un': { const v = this.ev(n.v); this.fr.node = n; const x = numv(v); if (x === null) err('TypeError', `bad operand type for unary ${n.op}: '${tn(v)}'`); if (n.op === '+') return typeof v === 'boolean' ? x : v; if (n.op === '~') return -x - 1; return v instanceof F ? new F(-x) : typeof v === 'bigint' ? nInt(-v) : x === 0 ? 0 : -x; }
      case 'tern': return this.ev(truth(this.ev(n.t)) ? n.y : n.o);
      case 'list': return n.l.map(x => this.ev(x)); case 'tup': return new Tu(n.l.map(x => this.ev(x)));
      case 'dict': { const d = new Dict(); for (const [k, v] of n.l) { const a = this.ev(k), b = this.ev(v); this.fr.node = n; d.set(a, b); } return d; } case 'set': { const l = n.l.map(x => this.ev(x)); this.fr.node = n; return new PSet(l); }
      case 'fstr': { let o = ''; for (const p of n.P) { if (typeof p === 'string') { o += p; continue; } const v = this.ev(p.x), sp = p.spec ? p.spec.map(s => typeof s === 'string' ? s : str(this.ev(s.x))).join('') : ''; this.fr.node = p; o += p.conv === 'r' ? fmt(repr(v), sp) : fmt(v, sp); } return o; }
      case 'lam': return this.mkFn({ P: n.P, v: n.v, loc: new Set(n.P.map(p => p.n)), ln: n.ln });
      case 'lc': case 'gen': { const o = []; this.comp(n.G, 0, () => o.push(this.ev(n.x))); return n.set ? new PSet(o) : n.k === 'gen' ? new Obj('generator', {}, { iter: () => o }) : o; }
      case 'dc': { const d = new Dict(); this.comp(n.G, 0, () => { const k = this.ev(n.x); d.set(k, this.ev(n.v)); }); return d; }
    }
    throw new Error('expression inconnue : ' + n.k);
  }
  comp(GN, i, f) { if (i === GN.length) return f(); const g = GN[i], fr = this.fr, src = this.ev(g.it); fr.node = g.it; const L = iter(src), names = []; const c = t => t.k === 'name' ? names.push(t.n) : t.l && t.l.forEach(c); c(g.g); const old = names.map(x => [x, fr.loc.has(x), fr.loc.get(x)]), set = (t, v) => { if (t.k === 'name') fr.loc.set(t.n, v); else { const l = iter(v); t.l.forEach((x, k) => set(x, l[k])); } }; for (const v of L) { if (++this.steps > this.max) throw new Halt('loop'); set(g.g, v); if (g.I.every(x => truth(this.ev(x)))) this.comp(GN, i + 1, f); } old.forEach(([x, h, v]) => h ? fr.loc.set(x, v) : fr.loc.delete(x)); }
  cmp(o, a, b) { switch (o) { case '==': return eq(a, b); case '!=': return !eq(a, b); case '<': return less(a, b); case '>': if (numv(a) === null || numv(b) === null) { if (tn(a) !== tn(b) || a === null) err('TypeError', `'>' not supported between instances of '${tn(a)}' and '${tn(b)}'`); } return less(b, a, '>'); case '<=': return this.le(a, b, '<='); case '>=': return this.le(b, a, '>=', 1); case 'in': return contains(b, a); case 'not in': return !contains(b, a); case 'is': return a === b || (a instanceof F && b instanceof F && a.v === b.v); case 'is not': return a !== b; } }
  le(a, b, op, sw) { const x = numv(a), y = numv(b); if (x !== null && y !== null) return x <= y; if (sw) { const e = () => err('TypeError', `'>=' not supported between instances of '${tn(b)}' and '${tn(a)}'`); if (tn(a) !== tn(b)) e(); } else if (tn(a) !== tn(b)) err('TypeError', `'<=' not supported between instances of '${tn(a)}' and '${tn(b)}'`); return eq(a, b) || less(a, b, op); }
  mkFn(d) { const f = this.fr, fn = new Fn(d, f === this.frames[0] || f.mod ? null : f, f.glob, f.file); fn.defs = d.P.map(p => p.d ? this.ev(p.d) : undefined); return fn; }
  evCall(n) {
    const f = this.ev(n.f), A = []; for (const a of n.A) { if (a.star) { const v = this.ev(a.star); this.fr.node = n; A.push(...iter(v)); } else A.push(this.ev(a)); }
    const K = {}; for (const [k, v] of n.K) K[k] = this.ev(v); this.fr.node = n; return this.call(f, A, K);
  }
  call(f, A, K = {}) {
    if (f instanceof Bi) { const r = f.f(A, K, this); return r === undefined ? null : r; }
    if (f instanceof BM) return f.fn instanceof Fn ? this.callFn(f.fn, [f.self, ...A], K) : f.fn.f(f.self, A, K, this) ?? null;
    if (f instanceof Fn) return this.callFn(f, A, K); if (f instanceof Cls) return this.inst(f, A, K);
    if (f instanceof Inst && f.cls.find('__call__')) return this.callFn(f.cls.find('__call__'), [f, ...A], K); err('TypeError', `'${tn(f)}' object is not callable`);
  }
  inst(c, A, K) { const i = new Inst(c); if (c.isa(EXC.BaseException)) i.args = A; const f = c.find('__init__'); if (f) this.callFn(f, [i, ...A], K); else if (!i.args && A.length) err('TypeError', `${c.name}() takes no arguments`); return i; }
  callFn(f, A, K) {
    const d = f.d, P = d.P, q = f.q || f.name, loc = new Map(), pos = P.filter(p => !p.ko), miss = [];
    if (A.length > pos.length && !d.star) { const nd = pos.filter((p, i) => f.defs[i] !== undefined).length; err('TypeError', `${q}() takes ${nd ? `from ${pos.length - nd} to ${pos.length}` : pos.length} positional argument${nd || pos.length !== 1 ? 's' : ''} but ${A.length} ${A.length === 1 ? 'was' : 'were'} given`); }
    pos.forEach((p, i) => { if (i < A.length) loc.set(p.n, A[i]); }); if (d.star) loc.set(d.star, new Tu(A.slice(pos.length))); const ex = d.dstar ? new Dict() : null;
    for (const k in K) { if (!P.some(p => p.n === k)) { if (ex) { ex.set(k, K[k]); continue; } const s = near(k, P.map(p => p.n)); err('TypeError', `${q}() got an unexpected keyword argument '${k}'${s ? `. Did you mean '${s}'?` : ''}`); } if (loc.has(k)) err('TypeError', `${q}() got multiple values for argument '${k}'`); loc.set(k, K[k]); } if (ex) loc.set(d.dstar, ex);
    P.forEach((p, i) => { if (!loc.has(p.n)) { if (f.defs[i] !== undefined) loc.set(p.n, f.defs[i]); else miss.push(p.n); } });
    if (miss.length) err('TypeError', `${q}() missing ${miss.length} required positional argument${miss.length > 1 ? 's' : ''}: ${listNames(miss)}`);
    if (this.frames.length >= 1000) err('RecursionError', 'maximum recursion depth exceeded');
    const fr = { name: f.q || f.name, file: f.file, loc, glob: f.glob, fn: f, up: f.up, node: d, ln: d.ln }; if (f.q) fr.name = f.d.n; this.frames.push(fr); let r;
    try { if (d.v) { fr.node = d.v; r = { ret: this.ev(d.v) }; } else r = this.block(d.b); } catch (e) { if (e.py) this.stamp(e); throw e; }
    this.frames.pop(); return r && 'ret' in r ? r.ret : null;
  }
  noAttr(v, n) { const t = tn(v), L = this.dir(v), s = near(n, L.filter(x => x[0] !== '_').sort()), i = mkExc(EXC.AttributeError, [v instanceof Mod ? `module '${v.name}' has no attribute '${n}'` : v instanceof Cls ? `type object '${v.name}' has no attribute '${n}'` : `'${t}' object has no attribute '${n}'`]); if (s) i.hint = `. Did you mean: '${s}'?`; this.raise(i); }
  dir(v) { if (v instanceof Inst) { const S = new Set(v.d.keys()); for (let c = v.cls; c; c = c.base) c.d.forEach((_, k) => S.add(k)); return [...S].sort(); } if (v instanceof Mod || v instanceof Cls) return [...v.d.keys()].sort(); if (v instanceof Obj) return Object.keys(v.a).concat(Object.keys(v.m || {})).sort(); return Object.keys(M[tn(v)] || {}).sort(); }
  attr(v, n) {
    if (v instanceof Inst) { if (v.d.has(n)) return v.d.get(n); const x = v.cls.find(n); if (x !== undefined) return x instanceof Fn ? new BM(v, x) : x; if (n === 'args' && v.args) return new Tu(v.args); if (n === '__class__') return v.cls; if (n === '__dict__') return new Dict([...v.d]); return this.noAttr(v, n); }
    if (v instanceof Mod) return v.d.has(n) ? v.d.get(n) : this.noAttr(v, n); if (v instanceof Cls) { const x = v.find(n); return x !== undefined ? x : n === '__name__' ? v.name : this.noAttr(v, n); }
    if (v instanceof Obj) { if (n in v.a) return v.a[n]; if (v.m && v.m[n]) return new Bi(n, (A, K) => v.m[n](A, K, this)); return this.noAttr(v, n); } if (v instanceof Bi && v.attrs && v.attrs[n]) return v.attrs[n]; if (n === '__name__' && (v instanceof Fn || v instanceof Bi)) return v.name;
    const t = M[tn(v)]; if (t && Object.prototype.hasOwnProperty.call(t, n)) return new BM(v, new Bi(n, t[n])); return this.noAttr(v, n);
  }
  sorted(l, K) { const f = K.key ? x => this.call(K.key, [x]) : x => x; const r = iter(l).map((x, i) => [f(x), i, x]); r.sort((a, b) => less(a[0], b[0]) ? -1 : less(b[0], a[0]) ? 1 : a[1] - b[1]); if (K.reverse && truth(K.reverse)) { r.reverse(); for (let i = 0; i < r.length;) { let j = i; while (j < r.length && eq(r[j][0], r[i][0])) j++; const p = r.slice(i, j).reverse(); r.splice(i, j - i, ...p); i = j; } } return r.map(x => x[2]); }
  // import : module standard simulé, ou fichier .py du même dossier
  imp(name) {
    if (this.mods[name]) return this.mods[name]; if (MODS[name]) return (this.mods[name] = Object.assign(new Mod(name, new Map(Object.entries(MODS[name](this)))), { file: /^(sys|time|math)$/.test(name) ? '' : `/usr/lib/python3.13/${name}.py` }));
    const top = this.frames[0], dir = top && /\//.test(top.file) ? top.file.slice(0, top.file.lastIndexOf('/')) : this.o.cwd || '', file = `${dir}/${name}.py`, src = this.fs.read(file);
    if (src === null || src === undefined) { if (STD.has(name)) err('ImportError', `[Simulation] le module « ${name} » existe dans Python, mais pas dans ce simulateur`); this.raise(mkExc(EXC.ModuleNotFoundError, [`No module named '${name}'`])); }
    const m = new Mod(name, new Map([['__name__', name], ['__file__', file]])); m.file = file; this.mods[name] = m; this.src[file] = src.split('\n'); let B; try { B = parse(src); } catch (e) { if (!e.syn) throw e; const i = mkExc(EXC[e.type], [e.msg]); i.synErr = e; i.synFile = file; delete this.mods[name]; this.raise(i); }
    this.frames.push({ name: '<module>', file, loc: m.d, glob: m.d, node: B[0] || top.node, mod: 1 }); try { this.block(B); } catch (e) { if (e.py) this.stamp(e); delete this.mods[name]; throw e; } this.frames.pop(); return m;
  }
  input(p) {
    const fromFile = !this.o.tty; this.emit(p, 'p'); if (this.stdin.length) { const l = this.stdin.shift(); if (!fromFile) this.emit(l + '\n', 'i'); this.asked++; return l; }
    if (fromFile) err('EOFError', 'EOF when reading a line'); const t = this.text; throw new Halt('input', { prompt: t.slice(t.lastIndexOf('\n') + 1) });
  }
}
const toPy = v => Array.isArray(v) ? v.map(toPy) : v && typeof v === 'object' && v.constructor === Object ? new Dict(Object.entries(v).map(([k, x]) => [k, toPy(x)])) : v;
const toJs = v => v instanceof F ? v.v : v instanceof Tu ? v.a.map(toJs) : Array.isArray(v) ? v.map(toJs) : v instanceof Dict ? Object.fromEntries(v.items().map(t => [str(t.a[0]), toJs(t.a[1])])) : v instanceof PSet ? v.list().map(toJs) : v instanceof Rng ? iter(v) : v;

// ------------------------------------------------------------ fonctions intégrées
const STD = new Set('abc argparse array ast base64 calendar collections copy csv datetime decimal enum functools getpass glob hashlib http io itertools json logging math operator os pathlib pickle platform random re secrets shutil signal smtplib socket sqlite3 statistics string struct subprocess sys tempfile textwrap threading time tkinter traceback typing unittest urllib uuid venv xml zipfile'.split(' '));
const intOf = (v, b) => {
  if (typeof v === 'string') { const s = v.trim().replace(/(\d)_(?=\d)/g, '$1'), B = b === undefined ? 10 : b, ds = '0123456789abcdefghijklmnopqrstuvwxyz'.slice(0, B); let t = s.toLowerCase().replace(/^([+-])/, ''); if (B === 16) t = t.replace(/^0x/, ''); if (B === 2) t = t.replace(/^0b/, ''); if (!t || Array.from(t).some(c => !ds.includes(c))) err('ValueError', `invalid literal for int() with base ${B}: ${repr(v)}`); let r = 0n; for (const c of t) r = r * BigInt(B) + BigInt(ds.indexOf(c)); return nInt(s[0] === '-' ? -r : r); }
  if (b !== undefined) err('TypeError', 'int() can\'t convert non-string with explicit base'); if (v instanceof F) { if (!Number.isFinite(v.v)) err(Number.isNaN(v.v) ? 'ValueError' : 'OverflowError', Number.isNaN(v.v) ? 'cannot convert float NaN to integer' : 'cannot convert float infinity to integer'); return nInt(BigInt(Math.trunc(v.v))); } if (typeof v === 'boolean') return +v; if (isInt(v)) return v; err('TypeError', `int() argument must be a string, a bytes-like object or a real number, not '${tn(v)}'`);
};
const floatOf = v => { if (typeof v === 'string') { const s = v.trim().replace(/(\d)_(?=\d)/g, '$1'); if (/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) return new F(parseFloat(s)); if (/^[+-]?(inf|infinity|nan)$/i.test(s)) return new F(/nan/i.test(s) ? NaN : s[0] === '-' ? -Infinity : Infinity); err('ValueError', `could not convert string to float: ${repr(v)}`); } const n = numv(v); if (n === null) err('TypeError', `float() argument must be a string or a real number, not '${tn(v)}'`); return new F(n); };
function roundOf(v, nd) { if (v instanceof F) { if (nd === undefined || nd === null) return nInt(BigInt(fixed(v.v, 0))); if (nd < 0) { const p = 10 ** -nd; return new F(Math.round(v.v / p) * p); } return new F(+fixed(v.v, nd)); } if (!isInt(v)) err('TypeError', `type ${tn(v)} doesn't define __round__ method`); return typeof v === 'boolean' ? +v : v; }
function builtins(I) {
  const f = (n, g, x) => new Bi(n, g, x), T = (n, g, x) => new Bi(n, g, Object.assign({ type: 1 }, x));
  const ext = (n, sgn) => (A, K) => { let L = A.length === 1 ? iter(A[0]) : A; if (!A.length) err('TypeError', `${n} expected at least 1 argument, got 0`); if (!L.length) { if ('default' in K) return K.default; err('ValueError', `${n}() iterable argument is empty`); } const k = K.key ? x => I.call(K.key, [x]) : x => x; return L.reduce((a, b) => (sgn < 0 ? less(k(b), k(a)) : less(k(a), k(b), '>') && true) ? b : a); };
  const one = (n, A) => { if (A.length !== 1) err('TypeError', `${n}() takes exactly one argument (${A.length} given)`); return A[0]; };
  const B = {
    print: f('print', (A, K) => { for (const k in K) if (!['sep', 'end', 'file', 'flush'].includes(k)) err('TypeError', `print() got an unexpected keyword argument '${k}'`); const s = A.map(str).join(K.sep == null ? ' ' : K.sep) + (K.end == null ? '\n' : K.end); if (K.file instanceof Obj && K.file.w) K.file.w(s); else I.emit(s); return null; }),
    input: f('input', A => I.input(A.length ? str(A[0]) : '')),
    len: f('len', A => { const v = one('len', A); if (typeof v === 'string') return Array.from(v).length; if (Array.isArray(v)) return v.length; if (v instanceof Tu) return v.a.length; if (v instanceof Dict || v instanceof PSet || v instanceof Rng) return v.n; if (v instanceof Obj && v.len) return v.len(); if (v instanceof Inst && v.cls.find('__len__')) return I.call(v.cls.find('__len__'), [v]); err('TypeError', `object of type '${tn(v)}' has no len()`); }),
    int: T('int', A => { if (A.length > 1 && !isInt(A[1])) err('TypeError', `'${tn(A[1])}' object cannot be interpreted as an integer`); return A.length ? intOf(A[0], A[1]) : 0; }), float: T('float', A => A.length ? floatOf(A[0]) : new F(0)), str: T('str', A => A.length ? str(A[0]) : ''), bool: T('bool', A => A.length ? truth(A[0]) : false),
    list: T('list', A => A.length ? iter(A[0]).slice() : []), tuple: T('tuple', A => new Tu(A.length ? iter(A[0]).slice() : [])), set: T('set', A => new PSet(A.length ? iter(A[0]) : [])),
    dict: T('dict', (A, K) => { const d = new Dict(A.length ? A[0] instanceof Dict ? A[0].items().map(t => t.a) : iter(A[0]).map(iter) : []); Object.keys(K).forEach(k => d.set(k, K[k])); return d; }),
    range: T('range', A => { if (!A.length) err('TypeError', 'range expected at least 1 argument, got 0'); A.forEach(v => { if (!isInt(v)) err('TypeError', `'${tn(v)}' object cannot be interpreted as an integer`); }); const [a, b, s] = A.length === 1 ? [0, +A[0], 1] : [+A[0], +A[1], A[2] === undefined ? 1 : +A[2]]; if (!s) err('ValueError', 'range() arg 3 must not be zero'); return new Rng(a, b, s); }),
    abs: f('abs', A => { const v = one('abs', A), n = numv(v); if (n === null) err('TypeError', `bad operand type for abs(): '${tn(v)}'`); return v instanceof F ? new F(Math.abs(n)) : typeof v === 'bigint' ? (v < 0n ? -v : v) : Math.abs(n); }),
    min: f('min', ext('min', -1)), max: f('max', ext('max', 1)), sum: f('sum', A => iter(A[0]).reduce((a, b) => bin('+', a, b), A[1] ?? 0)), round: f('round', (A, K) => roundOf(A[0], A[1] ?? K.ndigits)),
    sorted: f('sorted', (A, K) => I.sorted(A[0], K)), reversed: T('reversed', A => { const l = iter(A[0]).slice().reverse(); return new Obj('list_reverseiterator', {}, { iter: () => l }); }),
    enumerate: T('enumerate', (A, K) => { const s = A[1] ?? K.start ?? 0, l = iter(A[0]).map((x, i) => new Tu([i + s, x])); return new Obj('enumerate', {}, { iter: () => l }); }), zip: T('zip', A => { const L = A.map(iter), n = Math.min(...L.map(x => x.length)), l = A.length ? Array.from({ length: n }, (_, i) => new Tu(L.map(x => x[i]))) : []; return new Obj('zip', {}, { iter: () => l }); }),
    map: T('map', A => { const l = iter(A[1]).map(x => I.call(A[0], [x])); return new Obj('map', {}, { iter: () => l }); }), filter: T('filter', A => { const l = iter(A[1]).filter(x => truth(A[0] === null ? x : I.call(A[0], [x]))); return new Obj('filter', {}, { iter: () => l }); }),
    any: f('any', A => iter(A[0]).some(truth)), all: f('all', A => iter(A[0]).every(truth)), type: T('type', A => { const v = one('type', A), t = tn(v); return v instanceof Inst ? v.cls : B[t] && B[t].type ? B[t] : new Bi(t === 'module' || !(v instanceof Obj) || !v.q ? t : v.q, null, { type: 1 }); }),
    isinstance: f('isinstance', A => { const t = tn(A[0]), L = A[1] instanceof Tu ? A[1].a : [A[1]]; return L.some(c => { if (c instanceof Cls) return A[0] instanceof Inst && A[0].cls.isa(c); if (c instanceof Bi && c.type) return c.name === t || (c.name === 'int' && t === 'bool') || (c.q && c.q === t); err('TypeError', 'isinstance() arg 2 must be a type, a tuple of types, or a union'); }); }),
    open: f('open', (A, K) => openFile(I, A, K)), ord: f('ord', A => typeof A[0] === 'string' && Array.from(A[0]).length === 1 ? A[0].codePointAt(0) : err('TypeError', `ord() expected a character, but string of length ${Array.from(str(A[0])).length} found`)), chr: f('chr', A => String.fromCodePoint(Number(A[0]))),
    bin: f('bin', A => (A[0] < 0 ? '-' : '') + '0b' + big(A[0] < 0 ? -A[0] : A[0]).toString(2)), hex: f('hex', A => (A[0] < 0 ? '-' : '') + '0x' + big(A[0] < 0 ? -A[0] : A[0]).toString(16)), divmod: f('divmod', A => new Tu([bin('//', A[0], A[1]), bin('%', A[0], A[1])])), pow: f('pow', A => bin('**', A[0], A[1])), repr: f('repr', A => repr(one('repr', A))), format: f('format', A => fmt(A[0], A[1])), id: f('id', A => 139872000000000 + (A[0] && A[0].id || 1) * 48),
    callable: f('callable', A => A[0] instanceof Fn || A[0] instanceof Bi || A[0] instanceof Cls || A[0] instanceof BM), hasattr: f('hasattr', A => { try { I.attr(A[0], A[1]); return true; } catch (e) { if (e.py) return false; throw e; } }), getattr: f('getattr', A => { try { return I.attr(A[0], A[1]); } catch (e) { if (e.py && A.length > 2) return A[2]; throw e; } }), dir: f('dir', A => A.length ? I.dir(A[0]) : [...I.fr.loc.keys()].sort()),
    exit: f('exit', A => I.raise(mkExc(EXC.SystemExit, A))), quit: f('quit', A => I.raise(mkExc(EXC.SystemExit, A))), help: f('help', A => { I.emit(A.length ? `[Simulation] Aide abrégée. Type : ${tn(A[0])}. Méthodes : ${I.dir(A[0]).join(', ') || 'aucune'}.\n` : '[Simulation] Écris help(valeur) pour voir ses méthodes.\n'); return null; }),
  };
  return B;
}
// ------------------------------------------------------------ fichiers et modules
const absP = (I, p) => p[0] === '/' ? p : (I.o.cwd || '') + '/' + p.replace(/^\.\//, '');
function openFile(I, A, K) {
  const p = A[0], mode = A[1] ?? K.mode ?? 'r', rd = mode[0] === 'r'; if (typeof p !== 'string') err('TypeError', `expected str, bytes or os.PathLike object, not ${tn(p)}`); if (!/^[rwax][bt+]*$/.test(mode)) err('ValueError', `invalid mode: ${repr(mode)}`);
  const f = absP(I, p); if (I.fs.isDir(f)) osErr('IsADirectoryError', 21, 'Is a directory', p); let t = I.fs.read(f); if (t === null || t === undefined) { if (rd) osErr('FileNotFoundError', 2, 'No such file or directory', p); t = ''; }
  if (!rd) { if (mode[0] !== 'a') t = ''; const e = I.fs.write(f, t); if (e) osErr(/No such/.test(e) ? 'FileNotFoundError' : 'PermissionError', /No such/.test(e) ? 2 : 13, e, p); }
  let at = 0, closed = false; const live = w => { if (closed) err('ValueError', 'I/O operation on closed file.'); if (w === rd && !mode.includes('+')) err('io.UnsupportedOperation', w ? 'not writable' : 'not readable'); };
  const line = () => { live(false); const i = t.indexOf('\n', at), e = i < 0 ? t.length : i + 1, s = t.slice(at, e); at = e; return s; }, all = () => { const o = []; for (let s; (s = line());) o.push(s); return o; };
  const o = new Obj('_io.TextIOWrapper', { name: p, mode }, { iter: all, exit: () => { closed = true; }, repr: () => `<_io.TextIOWrapper name='${p}' mode='${mode}' encoding='UTF-8'>`, w: s => { live(true); t += s; I.fs.write(f, t); },
    m: { read: () => { live(false); const s = t.slice(at); at = t.length; return s; }, readline: line, readlines: all, write: a => { if (typeof a[0] !== 'string') err('TypeError', `write() argument must be str, not ${tn(a[0])}`); o.w(a[0]); return Array.from(a[0]).length; }, writelines: a => { iter(a[0]).forEach(s => o.w(s)); return null; }, close: () => { closed = true; return null; } } }); return o;
}
const two = n => String(n).padStart(2, '0'), DAY = 864e5, JOURS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], MOIS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function mkDate(ms, full) { // date ou datetime, en temps local simulé
  const d = new Date(ms), Y = d.getUTCFullYear(), Mo = d.getUTCMonth() + 1, D = d.getUTCDate(), h = d.getUTCHours(), mi = d.getUTCMinutes(), s = d.getUTCSeconds(), wd = (d.getUTCDay() + 6) % 7, iso = `${Y}-${two(Mo)}-${two(D)}`;
  const sf = f => f.replace(/%([YmdHMSyBbAajp%])/g, (m, c) => ({ Y, m: two(Mo), d: two(D), H: two(h), M: two(mi), S: two(s), y: two(Y % 100), B: MOIS[Mo - 1], b: MOIS[Mo - 1].slice(0, 3), A: JOURS[wd], a: JOURS[wd].slice(0, 3), j: String(Math.floor((ms - Date.UTC(Y, 0, 1)) / DAY) + 1).padStart(3, '0'), p: h < 12 ? 'AM' : 'PM', '%': '%' })[c]);
  return new Obj(full ? 'datetime.datetime' : 'datetime.date', Object.assign({ year: Y, month: Mo, day: D }, full ? { hour: h, minute: mi, second: s } : {}), { ms, q: full ? 'datetime.datetime' : 'datetime.date', key: () => 'd' + full + ms, ord: () => ms, str: () => full ? `${iso} ${two(h)}:${two(mi)}:${two(s)}` : iso, repr: () => full ? `datetime.datetime(${Y}, ${Mo}, ${D}, ${h}, ${mi}${s ? ', ' + s : ''})` : `datetime.date(${Y}, ${Mo}, ${D})`, fmt: sf,
    bin: (op, b) => { if (b instanceof Obj && b.tn === 'datetime.timedelta') return mkDate(ms + (op === '-' ? -b.ms : b.ms), full); if (op === '-' && b instanceof Obj && b.ms != null && b.q === (full ? 'datetime.datetime' : 'datetime.date')) return mkDelta(ms - b.ms); },
    m: Object.assign({ strftime: A => sf(A[0]), isoformat: () => full ? `${iso}T${two(h)}:${two(mi)}:${two(s)}` : iso, weekday: () => wd, isoweekday: () => wd + 1 }, full ? { date: () => mkDate(Date.UTC(Y, Mo - 1, D), false) } : {}) });
}
function mkDelta(ms) { const days = Math.floor(ms / DAY), sec = Math.round((ms - days * DAY) / 1000), hm = `${Math.floor(sec / 3600)}:${two(Math.floor(sec / 60) % 60)}:${two(sec % 60)}`; return new Obj('datetime.timedelta', { days, seconds: sec }, { ms, len: () => ms ? 1 : 0, key: () => 'td' + ms, ord: () => ms, str: () => (days ? `${days} day${Math.abs(days) === 1 ? '' : 's'}, ` : '') + hm, repr: () => days || sec ? `datetime.timedelta(${[days && 'days=' + days, sec && 'seconds=' + sec].filter(Boolean).join(', ')})` : 'datetime.timedelta(0)', bin: (op, b) => b instanceof Obj && b.tn === 'datetime.timedelta' ? mkDelta(op === '-' ? ms - b.ms : ms + b.ms) : b instanceof Obj && b.ms != null && op === '+' ? b.bin('+', mkDelta(ms)) : isInt(b) && op === '*' ? mkDelta(ms * b) : undefined, m: { total_seconds: () => new F(ms / 1000) } }); }
const ymd = (y, m, d) => { [[y, 1, 9999, 'year'], [m, 1, 12, 'month']].forEach(([v, a, b, n]) => { if (v < a || v > b) err('ValueError', `${n} must be in ${a}..${b}`); }); const t = Date.UTC(y, m - 1, d); if (new Date(t).getUTCMonth() !== m - 1 || d < 1) err('ValueError', 'day is out of range for month'); return t; };
function strp(s, f) { const K = []; const re = new RegExp('^' + f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%([YmdHMS])/g, (m, c) => { K.push(c); return c === 'Y' ? '(\\d{4})' : '(\\d{1,2})'; }) + '$'), m = re.exec(s); if (!m) err('ValueError', `time data ${repr(s)} does not match format ${repr(f)}`); const v = { Y: 1900, m: 1, d: 1, H: 0, M: 0, S: 0 }; K.forEach((c, i) => { v[c] = +m[i + 1]; }); if (v.m > 12 || v.m < 1 || v.H > 23 || v.M > 59) err('ValueError', `time data ${repr(s)} does not match format ${repr(f)}`); return mkDate(ymd(v.Y, v.m, v.d) + v.H * 36e5 + v.M * 6e4 + v.S * 1e3, true); }
const fnm = (n, g, x) => new Bi(n, g, x);
const csvRows = (L, d) => L.map(x => x.replace(/\r?\n$/, '')).map(l => { const o = []; let c = '', q = false, any = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; any = true; if (q) { if (ch === '"') { if (l[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; } else if (ch === '"' && !c) q = true; else if (ch === d) { o.push(c); c = ''; } else c += ch; } if (any) o.push(c); return o; });
const csvLine = (r, d) => iter(r).map(v => { const s = v === null ? '' : str(v); return s.includes(d) || /["\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(d) + '\r\n';
const MODS = {
  math: () => { const F1 = (n, g) => fnm(n, A => { const x = numv(A[0]); if (x === null) err('TypeError', `must be real number, not ${tn(A[0])}`); return g(x); }); return { pi: new F(Math.PI), e: new F(Math.E), sqrt: F1('sqrt', x => x < 0 ? err('ValueError', 'math domain error') : new F(Math.sqrt(x))), ceil: F1('ceil', x => Math.ceil(x)), floor: F1('floor', x => Math.floor(x)), trunc: F1('trunc', x => Math.trunc(x)), log2: F1('log2', x => new F(Math.log2(x))), log10: F1('log10', x => new F(Math.log10(x))) }; },
  random: I => ({ random: fnm('random', () => new F(I.rnd())), randint: fnm('randint', A => A[0] + Math.floor(I.rnd() * (A[1] - A[0] + 1))), choice: fnm('choice', A => { const l = iter(A[0]); if (!l.length) err('IndexError', 'Cannot choose from an empty sequence'); return l[Math.floor(I.rnd() * l.length)]; }), shuffle: fnm('shuffle', A => { const l = A[0]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(I.rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return null; }), seed: fnm('seed', A => { I.seed = Number(A[0] || 1) >>> 0; return null; }) }),
  datetime: I => { const now = I.o.now || Date.UTC(2027, 0, 4, 9, 30); const dt = fnm('datetime.datetime', A => mkDate(ymd(A[0], A[1], A[2]) + (A[3] || 0) * 36e5 + (A[4] || 0) * 6e4 + (A[5] || 0) * 1e3, true), { type: 1, q: 'datetime.datetime' }), d = fnm('datetime.date', A => mkDate(ymd(A[0], A[1], A[2]), false), { type: 1, q: 'datetime.date' }); dt.attrs = { now: fnm('now', () => mkDate(now, true)), today: fnm('today', () => mkDate(now, true)), strptime: fnm('strptime', A => strp(A[0], A[1])) }; const iso = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s); if (!m) err('ValueError', `Invalid isoformat string: ${repr(s)}`); return mkDate(ymd(+m[1], +m[2], +m[3]), false); }; d.attrs = { today: fnm('today', () => mkDate(Math.floor(now / DAY) * DAY, false)), fromisoformat: fnm('fromisoformat', A => iso(A[0])) }; return { datetime: dt, date: d, timedelta: fnm('datetime.timedelta', (A, K) => mkDelta(((numv(A[0]) || numv(K.days ?? 0)) * 24 + (numv(K.weeks ?? 0)) * 168 + numv(K.hours ?? 0)) * 36e5 + numv(K.minutes ?? 0) * 6e4 + numv(K.seconds ?? 0) * 1e3), { type: 1 }) }; },
  csv: () => { const lines = f => iter(f), dl = (A, K) => K.delimiter ?? ','; return {
    reader: fnm('reader', (A, K) => { const r = csvRows(lines(A[0]), dl(A, K)); return new Obj('_csv.reader', {}, { iter: () => r }); }), DictReader: fnm('DictReader', (A, K) => { const r = csvRows(lines(A[0]), dl(A, K)).filter(x => x.length), h = r.shift() || []; const o = r.map(x => { const d = new Dict(h.map((k, i) => [k, x[i] === undefined ? null : x[i]])); if (x.length > h.length) d.set(null, x.slice(h.length)); return d; }); return new Obj('DictReader', { fieldnames: h }, { iter: () => o }); }),
    writer: fnm('writer', (A, K) => { const w = r => { A[0].w(csvLine(r, dl(A, K))); }; return new Obj('_csv.writer', {}, { m: { writerow: a => { w(a[0]); return null; }, writerows: a => { iter(a[0]).forEach(w); return null; } } }); }) }; },
  sys: I => ({ argv: (I.o.argv || ['']).slice(), exit: fnm('exit', A => I.raise(mkExc(EXC.SystemExit, A))), version: '3.13.5 (main, Jun 25 2025, 18:55:22) [GCC 14.2.0]', platform: 'linux', stderr: new Obj('_io.TextIOWrapper', {}, { w: s => I.emit(s, 'e') }), stdout: new Obj('_io.TextIOWrapper', {}, { w: s => I.emit(s) }) }),
  os: I => ({ getcwd: fnm('getcwd', () => I.o.cwd || '/'), listdir: fnm('listdir', A => I.fs.list ? I.fs.list(absP(I, A[0] || '.')) : []), path: new Mod('posixpath', new Map([['exists', fnm('exists', A => { const p = absP(I, A[0]); return I.fs.read(p) != null || I.fs.isDir(p); })], ['isfile', fnm('isfile', A => I.fs.read(absP(I, A[0])) != null)], ['join', fnm('join', A => A.join('/'))], ['basename', fnm('basename', A => A[0].split('/').pop())]])) }),
  time: I => ({ sleep: fnm('sleep', () => null), time: fnm('time', () => new F((I.o.now || 0) / 1000)) }),
};

// ================================================================ 4. aide en français, à côté du message d'origine
/* explain(err, src) → { t: titre, m: ce que cela veut dire, p: [pistes] } ; err = SynErr ou PyErr */
const EXPL = [ // [type, motif du message, titre, sens, pistes]
  ['SyntaxError', /unterminated (f-)?string/, 'Un texte n\'est pas refermé', 'Python a vu un guillemet ouvrant, puis la fin de la ligne. Il ne sait pas où ton texte s\'arrête.', ['Ajoute le même guillemet à la fin du texte.', 'Une apostrophe dans le texte ? Entoure-le de guillemets doubles : "l\'accueil".']],
  ['SyntaxError', /triple-quoted/, 'Un texte sur plusieurs lignes n\'est pas refermé', 'Trois guillemets ouvrent un long texte. Il en faut trois autres pour le fermer.', ['Ajoute """ à la fin du texte.']],
  ['SyntaxError', /^'(.)' was never closed/, 'Une parenthèse, un crochet ou une accolade reste ouvert', 'Python a cherché la fermeture jusqu\'au bout du fichier. Il te montre l\'ouverture.', ['Compte les ouvertures et les fermetures sur la ligne indiquée.']],
  ['SyntaxError', /^unmatched/, 'Une fermeture en trop', 'Cette parenthèse, ce crochet ou cette accolade ferme quelque chose qui n\'a jamais été ouvert.', ['Supprime le signe en trop, ou ajoute l\'ouverture oubliée.']],
  ['SyntaxError', /closing parenthesis/, 'Ouverture et fermeture ne vont pas ensemble', 'Une parenthèse ( se ferme avec ), un crochet [ avec ], une accolade { avec }.', ['Remplace le signe de fermeture montré par le repère ^.']],
  ['SyntaxError', /expected ':'/, 'Il manque les deux-points', 'Les lignes qui commencent par if, elif, else, for, while ou def se terminent par « : ».', ['Ajoute : à la fin de la ligne indiquée.', 'Tu as écrit « else if » ? En Python, c\'est elif.']],
  ['SyntaxError', /Maybe you meant '=='/, 'Un seul = au lieu de deux', '= range une valeur dans une variable. == pose la question « est-ce égal ? ».', ['Dans une condition, écris ==.', 'Pour ranger une valeur, le nom de la variable se met à gauche du =.']],
  ['SyntaxError', /Perhaps you forgot a comma/, 'Deux valeurs se suivent sans virgule', 'Entre deux valeurs, dans des parenthèses ou une liste, il faut une virgule.', ['Ajoute une virgule entre les deux valeurs soulignées.', 'Tu voulais afficher une phrase ? Mets-la entre guillemets.']],
  ['SyntaxError', /Missing parentheses/, 'print a besoin de parenthèses', 'Tu lis sans doute un vieux tutoriel : en Python 2, print s\'écrivait sans parenthèses.', ['Écris print("…").']],
  ['SyntaxError', /invalid character|non-printable/, 'Un caractère que Python ne connaît pas', 'Souvent un guillemet décoratif “ ”, « » ou un signe € collé depuis un document.', ['Retape le caractère au clavier. Les guillemets de Python sont droits : " ou \'.']],
  ['SyntaxError', /decimal literal|leading zeros/, 'Un nombre mal écrit', 'Un nom de variable ne commence pas par un chiffre, et un nombre entier ne commence pas par 0.', ['Renomme : poste1 plutôt que 1poste.', 'Pour garder un zéro devant, mets un texte : "012".']],
  ['SyntaxError', /'return' outside/, 'return tout seul', 'return n\'a de sens que dans une fonction.', ['Vérifie le décalage de la ligne : elle doit être à l\'intérieur du def.']],
  ['SyntaxError', /outside loop|not properly in loop/, 'break ou continue hors d\'une boucle', 'Ces mots ne s\'emploient que dans un for ou un while.', ['Vérifie le décalage de la ligne.']],
  ['SyntaxError', /cannot assign/, 'On ne peut rien ranger là', 'À gauche du signe = il faut un nom de variable.', ['Inverse les deux côtés : prix = 12, pas 12 = prix.']],
  ['SyntaxError', /f-string/, 'Une accolade pose problème dans un texte f"…"', 'Chaque { ouvre un trou à remplir, chaque } le ferme.', ['Vérifie qu\'il y a une expression et une fermeture dans chaque trou.']],
  ['SyntaxError', /./, 'La phrase est mal construite', 'Python lit de gauche à droite et s\'est arrêté au repère ^. La faute se trouve là, ou juste avant.', ['Relis la ligne indiquée, puis celle du dessus.', 'Cherche une virgule, un guillemet, une parenthèse ou un mot mal écrit.']],
  ['IndentationError', /expected an indented block/, 'Le bloc n\'est pas décalé', 'Après une ligne qui finit par « : », la suite doit être décalée vers la droite.', ['Ajoute quatre espaces au début des lignes du bloc.']],
  ['IndentationError', /unexpected indent/, 'Un décalage en trop', 'Cette ligne est décalée alors que rien ne le demande.', ['Aligne-la sur la ligne du dessus.', 'Vérifie que la ligne du dessus se termine bien par « : » si tu voulais un bloc.']],
  ['IndentationError', /unindent/, 'Le décalage ne correspond à aucun bloc', 'La ligne revient en arrière, mais pas jusqu\'à l\'alignement d\'un bloc ouvert plus haut.', ['Compte les espaces : 0, 4, 8…']],
  ['TabError', /./, 'Tabulations et espaces mélangés', 'Les deux se ressemblent à l\'écran, pas pour Python.', ['Remplace les tabulations par quatre espaces.']],
  ['NameError', /name '(.+?)' is not defined/, 'Un nom inconnu : $1', 'Python ne connaît aucune variable ni fonction de ce nom à cet instant.', ['Vérifie l\'orthographe et les majuscules.', 'La variable est-elle créée avant cette ligne ?', 'Si c\'est un texte, il manque les guillemets.']],
  ['UnboundLocalError', /variable '(.+?)'/, 'La variable $1 appartient à la fonction', 'La fonction range une valeur dans ce nom : il devient propre à elle, et il est lu avant d\'avoir reçu une valeur.', ['Donne la valeur à la fonction par un paramètre et renvoie le résultat avec return.']],
  ['TypeError', /can only concatenate str/, 'Un texte et un nombre ne se collent pas', 'Le signe + colle deux textes ou additionne deux nombres. Ici, il y a un de chaque.', ['Pour calculer : convertis le texte avec int() ou float().', 'Pour afficher : utilise un texte f"… {valeur}".']],
  ['TypeError', /unsupported operand.*'NoneType'/, 'Un calcul avec None, c\'est-à-dire « rien »', 'Une des deux valeurs est vide. Souvent, une fonction a affiché son résultat au lieu de le renvoyer.', ['Cherche une fonction sans return.', 'Affiche les deux valeurs juste avant la ligne.']],
  ['TypeError', /can't multiply sequence/, 'On ne multiplie pas un texte par un texte', 'Le signe * multiplie des nombres. Ici, les deux valeurs sont des textes, même si elles ressemblent à des nombres.', ['input() renvoie toujours un texte : convertis avec int() ou float().']],
  ['TypeError', /unsupported operand/, 'Ces deux valeurs ne se calculent pas ensemble', 'Les types des deux valeurs sont écrits à la fin du message.', ['Convertis le texte en nombre avec int() ou float().']],
  ['TypeError', /not supported between/, 'On ne compare pas un texte et un nombre', '"5" est un texte, 5 est un nombre. Python refuse de dire lequel est le plus grand.', ['Convertis avec int() ou float() avant de comparer. input() renvoie toujours un texte.']],
  ['TypeError', /missing \d+ required/, 'Il manque une valeur dans l\'appel', 'La fonction attend plus de valeurs que tu ne lui en donnes. Le message cite le paramètre oublié.', ['Compare l\'appel avec la ligne def.']],
  ['TypeError', /takes .* positional/, 'Trop de valeurs dans l\'appel', 'La fonction attend moins de valeurs que tu ne lui en donnes.', ['Compare l\'appel avec la ligne def.']],
  ['TypeError', /unexpected keyword/, 'Ce nom de paramètre n\'existe pas', 'Dans l\'appel, un nom suivi de = ne correspond à aucun paramètre de la fonction.', ['Relis la ligne def.']],
  ['TypeError', /not callable/, 'Ceci n\'est pas une fonction', 'Des parenthèses après un nom demandent d\'exécuter une fonction. Ce nom contient autre chose.', ['As-tu donné à une variable le nom d\'une fonction, comme print, list ou str ?', 'Pour lire un élément, utilise des crochets.']],
  ['TypeError', /'NoneType' object/, 'La valeur est None, c\'est-à-dire « rien »', 'Tu utilises comme une liste ou un texte quelque chose de vide.', ['Remonte jusqu\'à la ligne qui a donné sa valeur à cette variable.', 'Une méthode comme sort() modifie la liste et renvoie None.']],
  ['TypeError', /indices must be/, 'La case doit être un nombre', 'Dans une liste, on désigne une case par son numéro.', ['Tu voulais un nom ? Il faut un dictionnaire.']],
  ['TypeError', /not iterable/, 'On ne peut pas parcourir cette valeur', 'for a besoin d\'une suite : une liste, un texte, range(…).', ['Pour compter jusqu\'à 5, écris range(5).']],
  ['TypeError', /./, 'La valeur n\'a pas le bon type', 'L\'opération existe, mais pas pour ce genre de valeur.', ['Affiche type(valeur) juste avant la ligne.']],
  ['ValueError', /invalid literal for int\(\).*: '(.*)'/, 'Impossible de lire un nombre entier dans « $1 »', 'int() n\'accepte que des chiffres, avec un signe éventuel.', ['Une virgule ou un point ? Utilise float() et un point.', 'Un texte vide ? La saisie ou la ligne du fichier est vide.']],
  ['ValueError', /could not convert string to float: '(.*)'/, 'Impossible de lire un nombre dans « $1 »', 'Python écrit les nombres à virgule avec un point : 12.5.', ['Remplace la virgule : float(texte.replace(",", ".")).']],
  ['ValueError', /unpack/, 'Le nombre de valeurs ne correspond pas', 'Il y a plus, ou moins, de valeurs à droite que de noms à gauche.', ['Affiche ce que tu découpes : la ligne n\'a peut-être pas la forme prévue.']],
  ['ValueError', /not in list|is not in/, 'Cette valeur n\'est pas dans la liste', 'Tu demandes de retirer ou de trouver quelque chose qui n\'y est pas.', ['Vérifie d\'abord avec : if valeur in liste:']],
  ['ValueError', /./, 'Le type est bon, la valeur ne convient pas', 'La fonction accepte ce genre de donnée, mais pas ce contenu.', ['Affiche la valeur juste avant la ligne.']],
  ['IndexError', /./, 'Cette case n\'existe pas', 'Les cases commencent à 0. Une liste de trois éléments a les cases 0, 1 et 2.', ['Affiche len(liste).', 'Pour le dernier élément, écris liste[-1].']],
  ['KeyError', /'?(.*?)'?$/, 'Cette clé n\'est pas dans le dictionnaire : $1', 'Le dictionnaire ne contient rien sous ce nom exact.', ['Vérifie l\'orthographe et les majuscules.', 'Si la clé peut manquer, utilise .get(clé, valeur par défaut).']],
  ['AttributeError', /'NoneType'/, 'La valeur est None, c\'est-à-dire « rien »', 'Tu demandes une action à une variable vide.', ['Remonte jusqu\'à la ligne qui lui a donné sa valeur.']],
  ['AttributeError', /has no attribute '(.+?)'/, 'Cet objet ne connaît pas « $1 »', 'Après le point, il faut une action ou une information que l\'objet possède.', ['Vérifie l\'orthographe.', 'Le type de l\'objet est écrit au début du message : est-ce celui que tu attends ?']],
  ['ZeroDivisionError', /./, 'Division par zéro', 'Python refuse, comme en mathématiques.', ['Teste le diviseur avant : if nombre != 0:', 'Souvent, une liste est vide.']],
  ['FileNotFoundError', /'(.+?)'/, 'Fichier introuvable : $1', 'Python cherche dans le dossier depuis lequel tu lances le programme.', ['Vérifie le nom avec ls.', 'Vérifie le dossier avec pwd.']],
  ['PermissionError', /./, 'Accès refusé', 'Ton compte n\'a pas le droit d\'écrire ou de lire ici.', ['Ne force pas : demande à qui appartient ce fichier.']],
  ['IsADirectoryError', /./, 'C\'est un dossier, pas un fichier', 'On ouvre un fichier, pas un dossier.', ['Ajoute le nom du fichier au bout du chemin.']],
  ['ModuleNotFoundError', /'(.+?)'/, 'Module introuvable : $1', 'Python ne trouve ni module installé ni fichier de ce nom.', ['Vérifie l\'orthographe.', 'Ton fichier doit être dans le même dossier que le programme.']],
  ['ImportError', /./, 'Ce nom n\'existe pas dans le module', 'Le module a été trouvé, mais pas ce que tu lui demandes.', ['Vérifie l\'orthographe dans le fichier du module.']],
  ['EOFError', /./, 'Le programme attend une saisie que personne n\'a tapée', 'input() a cherché une réponse et n\'a trouvé que la fin des données.', ['Donne autant de lignes que le programme pose de questions.']],
  ['RecursionError', /./, 'Une fonction s\'appelle elle-même sans fin', 'Chaque appel en lance un autre. Python arrête après environ 1 000 appels.', ['Cherche un appel à la fonction dans son propre corps.']],
  ['AssertionError', /./, 'Un test a échoué', 'assert vérifie qu\'une phrase est vraie. Ici, elle est fausse.', ['Compare le résultat obtenu avec celui que tu attendais : l\'un des deux est faux.']],
  ['KeyboardInterrupt', /./, 'Programme interrompu', 'Le programme a été arrêté avec Ctrl+C.', ['Une boucle while ? Sa condition doit finir par devenir fausse.']],
];
function explain(e) {
  if (!e) return null; const y = e.syn ? e : e.inst && e.inst.synErr ? e.inst.synErr : null, type = y ? y.type : e.type, msg = y ? y.msg : e.msg;
  for (const [t, re, ti, m, p] of EXPL) { if (t !== type) continue; const k = re.exec(msg || ' '); if (k) return { type, msg, ln: y ? y.ln : e.tb && e.tb.length ? e.tb[e.tb.length - 1].node.ln : 0, t: ti.replace('$1', k[1] || ''), m, p }; }
  return { type, msg, ln: 0, t: type, m: 'Lis la dernière ligne du message, puis le numéro de ligne.', p: [] };
}

// ================================================================ 5. pas à pas : tout le déroulement est enregistré, l'interface avance dedans
/* trace(src, file, o) → { S: [{ ln, d, F: [{ n, V: [[nom, valeur, type]] }], out }], res, I } */
const short = v => { const s = repr(v); return s.length > 120 ? s.slice(0, 117) + '…' : s; };
// image d'une valeur pour l'onglet « Schéma » : les listes, dictionnaires et objets portent un numéro, partagé par tous les noms qui les désignent
const IDS = new WeakMap(); let NID = 0; const oid = v => { if (!IDS.has(v)) IDS.set(v, ++NID); return IDS.get(v); };
function image(v, d = 0) {
  const cut = (l, f) => l.slice(0, 14).map(f), more = l => l.length > 14 ? l.length - 14 : 0;
  if (d > 3) return { k: 'v', s: '…', t: tn(v) }; if (Array.isArray(v)) return { k: 'l', id: oid(v), v: cut(v, x => image(x, d + 1)), more: more(v), n: v.length }; if (v instanceof Tu) return { k: 'u', id: oid(v), v: cut(v.a, x => image(x, d + 1)), more: more(v.a), n: v.a.length };
  if (v instanceof Dict) { const E = v.items(); return { k: 'd', id: oid(v), v: cut(E, t => [short(t.a[0]), image(t.a[1], d + 1)]), more: more(E), n: E.length }; } if (v instanceof Inst && !v.args) { const E = [...v.d]; return { k: 'o', id: oid(v), c: v.cls.name, v: cut(E, ([k, x]) => ['.' + k, image(x, d + 1)]), more: more(E), n: E.length }; }
  return { k: 'v', s: short(v), t: tn(v) };
}
const varsOf = m => [...m].filter(([k, v]) => !k.startsWith('__') && !(v instanceof Mod) && !(v instanceof Bi)).map(([k, v]) => [k, short(v), tn(v), v instanceof Fn || v instanceof Cls ? null : image(v)]);
function trace(src, file, o = {}) {
  const I = new Interp(Object.assign({ max: 20000 }, o)), S = [];
  I.onStep = (ln, f) => { if (S.length < 4000) S.push({ ln, d: I.frames.length, file: f.file, F: I.frames.map(x => ({ n: x.name, ln: x.ln, V: varsOf(x.loc) })), out: I.outN ? I.text.length : 0 }); };
  const res = I.run(src, file), last = S[S.length - 1]; S.push({ end: 1, ln: res.err && last ? last.ln : 0, d: 0, file: res.err && last ? last.file : file, F: res.err && last ? last.F : [{ n: '<module>', V: varsOf(I.glob) }], out: I.text.length }); return { S, res, I, text: I.text };
}

// ================================================================ 6. le monde d'Aurora
const HOME = '/home/alternant', USER = 'alternant', HOST = 'pc-atelier';
const T0 = Date.UTC(2027, 0, 4, 9, 30);
const norm = (cwd, p) => { let s = String(p == null || p === '' ? '.' : p).replace(/^~(?=\/|$)/, HOME); if (s[0] !== '/') s = cwd + '/' + s; const o = []; for (const x of s.split('/')) { if (!x || x === '.') continue; if (x === '..') o.pop(); else o.push(x); } return '/' + o.join('/'); };
const nice = p => p === HOME ? '~' : p.startsWith(HOME + '/') ? '~' + p.slice(HOME.length) : p;
const isDir = (L, p) => p === '/' || L.dirs.includes(p) || Object.keys(L.fs).some(f => f.startsWith(p + '/'));
const parent = p => p.slice(0, p.lastIndexOf('/')) || '/';
const mine = p => p === HOME || p.startsWith(HOME + '/') || p.startsWith('/tmp/');
const ev = (L, k, x) => { L.ev.push(Object.assign({ k, t: L.t }, x)); if (L.ev.length > 400) L.ev.splice(0, L.ev.length - 400); };
function writeF(L, p, t) { if (isDir(L, p)) return 'Is a directory'; if (!isDir(L, parent(p))) return 'No such file or directory'; if (!mine(p)) return 'Permission denied'; L.fs[p] = t; ev(L, 'write', { f: p }); return null; }
// vue du disque pour un programme : rien n'est écrit pour de bon avant commit()
function overlay(L) { const W = {}; return { W, read: p => p in W ? W[p] : p in L.fs ? L.fs[p] : null, isDir: p => isDir(L, p), list: p => [...new Set(Object.keys(L.fs).concat(L.dirs).filter(f => f.startsWith(p + '/')).map(f => f.slice(p.length + 1).split('/')[0]))].sort(), write: (p, t) => { if (!isDir(L, parent(p))) return 'No such file or directory'; if (!mine(p)) return 'Permission denied'; W[p] = t; return null; }, commit: () => { for (const p in W) { L.fs[p] = W[p]; ev(L, 'write', { f: p, by: 'py' }); } } }; }
const hsh = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h; };

/* Exécution d'un fichier du poste. in : lignes déjà tapées ; le programme est rejoué depuis le début à chaque saisie (même horloge, même hasard). */
function runFile(L, p, o = {}) {
  const src = L.fs[p]; if (src == null) return null; const fs = overlay(L), I = new Interp({ fs, cwd: o.cwd || parent(p), stdin: o.in || [], tty: o.tty !== false, now: L.t0 || T0, seed: o.seed || 7, argv: [p].concat(o.argv || []), max: o.max }), r = I.run(src, p);
  if (r.halt === 'loop' || r.halt === 'flood') I.emitErr('^CTraceback (most recent call last):\n' + (I.fr ? `  File "${I.fr.file}", line ${I.fr.ln}, in ${I.fr.name}\n    ${(I.src[I.fr.file][I.fr.ln - 1] || '').trim()}\n` : '') + 'KeyboardInterrupt\n');
  if (r.halt !== 'input') { fs.commit(); ev(L, 'run', { f: p, code: r.code, err: r.err ? (r.err.syn ? r.err.type : r.err.type) : r.halt || '', h: hsh(src), via: o.via || 'term', in: (o.in || []).slice(0, 12), out: I.text.slice(-1500) }); L.lastErr = r.err ? explain(r.err) : r.halt ? { type: 'KeyboardInterrupt', msg: '', ln: I.fr ? I.fr.ln : 0, t: 'Le programme tournait sans fin', m: r.halt === 'flood' ? 'Il affichait sans s\'arrêter. Le simulateur l\'a interrompu, comme avec Ctrl+C.' : 'Il répétait les mêmes lignes sans s\'arrêter. Le simulateur l\'a interrompu, comme avec Ctrl+C.', p: ['Cherche la boucle while : qu\'est-ce qui doit rendre sa condition fausse ?'] } : null; }
  return Object.assign(r, { I, text: I.text });
}
/* Contrôle d'un objectif : le programme de l'apprenant est exécuté à part, sans rien modifier.
   o = { in: [saisies], set: { variable: valeur }, fs: { fichier: texte }, call: [[fonction, ...arguments]] } */
const CACHE = new Map();
function probe(L, p, o = {}) {
  const src = L.fs[p]; if (src == null) return { code: 1, out: '', vars: {}, files: {}, ret: [], missing: true };
  const dir = parent(p), key = [p, JSON.stringify(o), hsh(Object.keys(L.fs).filter(f => f.startsWith(dir + '/') || f.startsWith(HOME + '/donnees/')).sort().map(f => f + '\0' + L.fs[f]).join('\0\0'))].join('|'); if (CACHE.has(key)) return CACHE.get(key);
  const L2 = { fs: Object.assign({}, L.fs, o.fs || {}), dirs: L.dirs }, fs = overlay(L2), I = new Interp({ fs, cwd: dir, stdin: (o.in || []).map(String), tty: false, now: L.t0 || T0, argv: [p], max: 25000, override: o.set }), r = I.run(src, p), vars = {}, ret = [];
  if (I.glob) I.glob.forEach((v, k) => { if (!k.startsWith('__') && !(v instanceof Fn) && !(v instanceof Mod) && !(v instanceof Bi) && !(v instanceof Cls)) vars[k] = v instanceof Inst || v instanceof Obj ? str(v) : toJs(v); });
  const plain = () => I.seg.filter(s => s.k === 'o').map(s => s.t).join(''), nOut = plain().length; // sans les questions posées par input()
  for (const [f, ...a] of o.call || []) { const g = I.glob && I.glob.get(f); if (!(g instanceof Fn)) { ret.push({ no: 1 }); continue; } try { I.frames.length = 1; I.steps = 0; I.stdin = []; const b = plain().length; CUR = I; const v = I.call(g, a.map(toPy)); ret.push({ v: toJs(v), t: tn(v), out: plain().slice(b) }); } catch (e) { ret.push({ err: e.py ? e.type : e.halt || 'interne' }); } }
  const res = { code: r.code, halt: r.halt, err: r.err ? r.err.type : '', out: plain().slice(0, nOut), vars, files: fs.W, ret, fns: I.glob ? [...I.glob].filter(([, v]) => v instanceof Fn).map(([k]) => k) : [], cls: I.glob ? [...I.glob].filter(([, v]) => v instanceof Cls).map(([k]) => k) : [] };
  if (CACHE.size > 300) CACHE.clear(); CACHE.set(key, res); return res;
}
// essai à blanc, avec les saisies affichées comme à l'écran ; rien n'est écrit
function dry(L, p, lines) { const src = L.fs[p]; if (src == null) return null; const I = new Interp({ fs: overlay(L), cwd: parent(p), stdin: lines, tty: true, now: L.t0, max: 25000 }), r = I.run(src, p); return { code: r.code, halt: r.halt, text: I.text, out: I.seg.filter(s => s.k !== 'i').map(s => s.t).join(''), err: r.err ? explain(r.err) : null, rest: I.stdin.length }; }
// recherche dans l'arbre du programme : has(L, fichier, n => n.k === 'for')
function has(L, p, f) { const s = L.fs[p]; if (s == null) return false; let B; try { B = parse(s); } catch (e) { return false; } let hit = false; const w = x => { if (hit || !x || typeof x !== 'object') return; if (Array.isArray(x)) { x.forEach(w); return; } if (x.k && f(x)) { hit = true; return; } for (const k in x) if (k !== 'loc') w(x[k]); }; w(B); return hit; }

// ------------------------------------------------------------ trace pour le portfolio
const TRACE = ['Ce que j\'ai fait :', 'Pourquoi :', 'Comment je l\'ai vérifié :'];
const traceFile = n => `${HOME}/portfolio/mission-${n}.txt`;
const traceModel = (n, t) => `Mission ${n} : ${t}\n${TRACE.join('\n')}\n`;
function traceOk(L, n) { const s = L.fs[traceFile(n)]; if (!s) return false; const low = s.replace(/[’]/g, '\'').toLowerCase(), at = TRACE.map(x => low.indexOf(x.toLowerCase())); if (at.some(i => i < 0)) return false; return TRACE.every((x, i) => { const a = at[i] + x.length, b = Math.min(...at.filter(j => j > at[i]), s.length); return s.slice(a, b).trim().length >= 15; }); }

// ------------------------------------------------------------ demandes du centre de services
const PEOPLE = { lea: 'Léa Martin', hugo: 'Hugo Bernard', karim: 'Karim Haddad', moi: 'Toi (alternance)', thomas: 'Thomas Vidal', ines: 'Inès Morel', marie: 'Marie Faure', antoine: 'Antoine Renaud', ondalis: 'Ondalis (prestataire)' };
const ST = { new: 'Nouveau', run: 'En cours (Attribué)', wait: 'En attente', done: 'Résolu', closed: 'Clos' };
const LV = ['', 'Très basse', 'Basse', 'Moyenne', 'Haute', 'Très haute'];
const JARGON = /traceback|\bint\(|\bfloat\(|\bstr\b|\bwhile\b|\bfor\b|\bif\b|variable|boucle|indentation|dictionnaire|typeerror|valueerror|keyerror|indexerror|syntaxerror|nameerror|exception|return\b|\.py\b|fonction python/i;
const jargon = s => { const m = JARGON.exec(s || ''); return m ? m[0] : null; };
const tk = (L, id) => L.tk.find(t => t.id === id);
function mkTicket(o) { return Object.assign({ type: 'Incident', st: 'new', urg: 3, imp: 3, tech: null, grp: 'Centre de services', cat: 'Applications métier', tl: [] }, JSON.parse(JSON.stringify(o))); }
const prio = t => Math.max(1, Math.min(5, Math.round((t.urg + t.imp) / 2)));
const TK = {
  take(L, t) { t.tech = 'moi'; if (t.st === 'new') t.st = 'run'; ev(L, 'tk', { id: t.id, a: 'take' }); },
  post(L, t, kind, txt, priv) { t.tl.push({ k: kind, by: 'moi', at: L.t, txt, priv: !!priv }); if (kind === 'sol') { t.st = 'done'; if (!t.tech) t.tech = 'moi'; } ev(L, 'tk', { id: t.id, a: kind }); },
  escalate(L, t, txt) { t.grp = 'Ondalis (prestataire)'; t.st = 'wait'; if (!t.tech) t.tech = 'moi'; t.tl.push({ k: 'esc', by: 'moi', at: L.t, txt }); ev(L, 'tk', { id: t.id, a: 'esc' }); },
  set(L, t, k, v) { t[k] = v; ev(L, 'tk', { id: t.id, a: 'set', f: k }); },
};

// ------------------------------------------------------------ mission : création, sauvegarde
const LIRE = `Poste de l'atelier (Debian 13, Python 3.13)

scripts/    les petits programmes du service
donnees/    les fichiers qu'ils lisent
portfolio/  tes traces de mission, pour l'épreuve E5

Rien ici ne touche un vrai équipement. Si tu casses tout,
le bouton « Réinitialiser » de la mission remet le poste à neuf.
`;
function newWorld(spec) {
  const w = spec.world || {}, L = { spec, id: spec.id, t: w.now || T0, t0: w.now || T0, fs: {}, dirs: [HOME, HOME + '/scripts', HOME + '/donnees', HOME + '/portfolio', '/tmp', '/opt', '/usr', '/etc', '/home'], x: {}, ev: [], tk: (w.tickets || []).map(mkTicket), ui: { route: null }, R: {}, lastErr: null, ide: null, hist: [] };
  L.fs[HOME + '/LISEZMOI.txt'] = LIRE; L.fs['/etc/debian_version'] = '13.2\n'; L.fs['/etc/hostname'] = HOST + '\n';
  for (const f in w.fs || {}) L.fs[norm(HOME, f)] = w.fs[f]; if (spec.n) L.fs[traceFile(spec.n)] = traceModel(spec.n, spec.title);
  L.base = Object.assign({}, L.fs); return L;
}
const KEEP = ['t', 't0', 'fs', 'dirs', 'x', 'ev', 'tk', 'ui', 'lastErr', 'ide', 'hist', 'gl', 'essais'];
const snapshot = L => JSON.stringify(KEEP.reduce((o, k) => { o[k] = L[k]; return o; }, { v: 1 }));
function restore(spec, s) { const d = typeof s === 'string' ? JSON.parse(s) : s, L = newWorld(spec); KEEP.forEach(k => { if (d[k] !== undefined) L[k] = d[k]; }); return L; }

Object.assign(X, { dry, near, varsOf, toJs, M, Fn, Mod, Inst, Obj, Bi, Cls, lex, parse, Interp, explain, trace, repr, str, tn, F, HOME, USER, HOST, T0, norm, nice, isDir, parent, mine, ev, writeF, overlay, hsh, runFile, probe, has, TRACE, traceFile, traceModel, traceOk, PEOPLE, ST, LV, jargon, tk, TK, prio, newWorld, snapshot, restore, KW });
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime · Code, dépôts et chaîne de livraison sûrs (CISSP 8.2, 8.5) — modèle sans DOM de l'outil fictif « Filigrane » et du poste dev01.
   Rien n'est décrété « juste » : le code Python de Strapontin est réellement exécuté par un petit interpréteur, contre une petite base SQL.
   1 utilitaires · 2 Python (lecture) · 3 Python (exécution, avec suivi des données venues de l'extérieur) · 4 SQL · 5 application (requêtes,
   essais, entrelacements) · 6 les quatre analyses (SAST, DAST, IAST, SCA) · 7 mémoire d'un lecteur de badges · 8 chaîne de livraison · 9 dossiers et gestes.
   L'état L est du JSON pur. Paquets, avis de sécurité, durées et prix : valeurs d'exercice. */
(function (G) {
'use strict';
const FIL = G.FIL = {};

// ===================================================================== 1. utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = s => String(s || '').replace(/[  ]/g, ' ').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const p2 = n => String(n).padStart(2, '0');
const num = (x, dec = 1) => { const v = +x || 0; const [i, d] = Math.abs(v).toFixed(dec).split('.'); return (v < 0 ? '−' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (d && +d ? ',' + d.replace(/0+$/, '') : ''); };
const frText = x => x.split(/(<(?:pre|code)[\s\S]*?<\/(?:pre|code)>|<[^>]*>)/).map((p, i) => (i % 2 ? p : p.replace(/(\d) (?=\d{3}(?!\d))/g, '$1 ').replace(/(\d) (?=[€%])/g, '$1 ').replace(/« /g, '« ').replace(/ (?=[»:])/g, ' ').replace(/ (?=[;?!])/g, ' '))).join('');
const frAll = o => { Object.keys(o).forEach(k => { if (typeof o[k] === 'string') o[k] = frText(o[k]); else if (o[k] && typeof o[k] === 'object') frAll(o[k]); }); return o; };
class FilError extends Error { constructor(m) { super(m); this.fil = true; } }
const err = m => { throw new FilError(m); };
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DOW = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const DT = {
  fr: s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? `${m[3]}/${m[2]}/${m[1]}` : '—'; },
  long: s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); if (!m) return '—'; const d = new Date(Date.UTC(+m[1], m[2] - 1, +m[3])); return `${DOW[d.getUTCDay()]} ${+m[3] === 1 ? '1er' : +m[3]} ${MONTHS[m[2] - 1]} ${m[1]}`; },
};
/* Empreinte d'exercice : longue et stable, sans prétention cryptographique. */
const hash = (s, n = 40) => { let out = ''; for (let k = 0; out.length < n; k++) { let h = 2166136261 ^ (k * 16777619); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); h ^= h >>> 13; } out += (h >>> 0).toString(16).padStart(8, '0'); } return out.slice(0, n); };
FIL.util = { clone, esc, norm, num, DT, err, frAll, hash, p2 };

// ===================================================================== 2. Python : lecture du code
class PySyntax extends Error { constructor(m, line, kind = 'SyntaxError') { super(m); this.line = line; this.kind = kind; } }
const KW = new Set('and or not in is if elif else for while def return import from as raise try except finally with pass break continue None True False lambda global nonlocal assert del class yield async await'.split(' '));
const OPS3 = ['**=', '//=', '...', '->', '**', '//', '==', '!=', '<=', '>=', '+=', '-=', '*=', '/=', '%=', ':='];
function pyLex(src, base = 1, inner = false) {
  const T = [], ind = [0]; let i = 0, line = base, depth = inner ? 1 : 0, bol = !inner; const n = src.length;
  const bad = (m, k) => { throw new PySyntax(m, line, k); };
  while (i < n) {
    if (bol && !depth) {
      let w = 0; while (src[i] === ' ' || src[i] === '\t') { w += src[i] === '\t' ? 8 : 1; i++; }
      if (i >= n) break; if (src[i] === '\n') { i++; line++; continue; } if (src[i] === '#') { while (i < n && src[i] !== '\n') i++; continue; }
      if (w > ind[ind.length - 1]) { ind.push(w); T.push({ t: 'in', line }); } else while (w < ind[ind.length - 1]) { ind.pop(); T.push({ t: 'out', line }); if (w > ind[ind.length - 1]) bad('unindent does not match any outer indentation level', 'IndentationError'); }
      bol = false;
    }
    const c = src[i];
    if (c === '\n') { i++; if (!depth) { T.push({ t: 'nl', line }); bol = true; } line++; continue; }
    if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
    if (c === '#') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '\\' && src[i + 1] === '\n') { i += 2; line++; continue; }
    const sm = /^([rRbBfFuU]{0,2})('''|"""|'|")/.exec(src.slice(i, i + 5));
    if (sm) {
      const pre = sm[1].toLowerCase(), q = sm[2], l0 = line, raw = pre.includes('r'), f = pre.includes('f'); let j = i + sm[0].length, s = '', parts = [];
      for (;;) {
        if (j >= n || (q.length === 1 && src[j] === '\n')) bad(q.length === 3 ? 'unterminated triple-quoted string literal' : 'unterminated string literal');
        if (src.startsWith(q, j)) { j += q.length; break; }
        if (src[j] === '\\' && !raw) { const e = src[j + 1]; s += { n: '\n', t: '\t', '\\': '\\', "'": "'", '"': '"', '\n': '' }[e] ?? '\\' + e; if (e === '\n') line++; j += 2; continue; }
        if (f && src[j] === '{') {
          if (src[j + 1] === '{') { s += '{'; j += 2; continue; }
          let d = 1, k = j + 1, qq = null; while (k < n && d) { const x = src[k]; if (qq) { if (x === qq) qq = null; } else if (x === '"' || x === "'") qq = x; else if ('{[('.includes(x)) d++; else if ('}])'.includes(x)) d--; k++; } if (d) bad("f-string: expecting '}'");
          let body = src.slice(j + 1, k - 1), fmt = '', conv = ''; let dd = 0, qx = null; for (let z = 0; z < body.length; z++) { const x = body[z]; if (qx) { if (x === qx) qx = null; continue; } if (x === '"' || x === "'") qx = x; else if ('([{'.includes(x)) dd++; else if (')]}'.includes(x)) dd--; else if (x === ':' && !dd) { fmt = body.slice(z + 1); body = body.slice(0, z); break; } }
          const cm = /!([rs])$/.exec(body); if (cm) { conv = cm[1]; body = body.slice(0, -2); } if (!body.trim()) bad('f-string: valid expression required before \'}\'');
          if (s) parts.push(s); s = ''; const P = new Parser(pyLex(body, line, true)); const ex = P.expr(); if (P.pk().t !== 'eof') bad('f-string: invalid syntax'); parts.push({ e: ex, fmt, conv }); j = k; continue;
        }
        if (f && src[j] === '}' && src[j + 1] === '}') { s += '}'; j += 2; continue; }
        if (src[j] === '\n') line++; s += src[j++];
      }
      if (s) parts.push(s); T.push(f ? { t: 'f', parts, line: l0 } : { t: 's', v: s, line: l0 }); i = j; continue;
    }
    let m = /^(\d[\d_]*(\.\d+)?)/.exec(src.slice(i, i + 24)); if (m) { T.push({ t: 'n', v: Number(m[1].replace(/_/g, '')), fl: !!m[2], line }); i += m[1].length; continue; }
    m = /^[A-Za-z_À-ɏ][\wÀ-ɏ]*/.exec(src.slice(i, i + 80)); if (m) { T.push({ t: KW.has(m[0]) ? 'k' : 'i', v: m[0], line }); i += m[0].length; continue; }
    const o = OPS3.find(x => src.startsWith(x, i)) || ('+-*/%()[]{}<>=.,:@;|&~^'.includes(c) ? c : null); if (!o) bad(`invalid character '${c}' (U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')})`);
    if ('([{'.includes(o)) depth++; if (')]}'.includes(o)) { depth--; if (depth < (inner ? 1 : 0)) bad(`unmatched '${o}'`); }
    T.push({ t: 'o', v: o, line }); i += o.length;
  }
  if (!inner && depth > 0) bad("'(' was never closed");
  if (!inner) { if (T.length && T[T.length - 1].t !== 'nl') T.push({ t: 'nl', line }); while (ind.length > 1) { ind.pop(); T.push({ t: 'out', line }); } }
  T.push({ t: 'eof', line }); return T;
}
class Parser {
  constructor(T) { this.T = T; this.i = 0; }
  pk(k = 0) { return this.T[Math.min(this.i + k, this.T.length - 1)]; }
  is(v) { const t = this.pk(); return (t.t === 'o' || t.t === 'k') && t.v === v; }
  eat(v) { if (this.is(v)) { this.i++; return true; } return false; }
  bad(m = 'invalid syntax') { throw new PySyntax(m, this.pk().line); }
  need(v) { if (!this.eat(v)) this.bad(v === ':' ? "expected ':'" : 'invalid syntax'); }
  id() { const t = this.pk(); if (t.t !== 'i') this.bad(); this.i++; return t.v; }
  file() { const b = []; while (this.pk().t !== 'eof') { if (this.pk().t === 'in') throw new PySyntax('unexpected indent', this.pk().line, 'IndentationError'); this.stmt(b); } return b; }
  block() {
    this.need(':'); const b = [];
    if (this.pk().t === 'nl') { this.i++; if (this.pk().t !== 'in') throw new PySyntax('expected an indented block', this.pk().line, 'IndentationError'); this.i++; while (this.pk().t !== 'out' && this.pk().t !== 'eof') this.stmt(b); if (this.pk().t === 'out') this.i++; } else this.simple(b);
    return b;
  }
  stmt(out) {
    const t = this.pk(), line = t.line;
    if (this.is('@')) { const deco = []; while (this.eat('@')) { deco.push({ e: this.expr(), line: this.pk().line }); if (this.pk().t !== 'nl') this.bad(); this.i++; } if (!this.is('def')) this.bad(); const f = this.def(); f.deco = deco; out.push(f); return; }
    if (this.is('def')) { out.push(this.def()); return; }
    if (this.is('if')) { out.push(this.iff()); return; }
    if (this.eat('while')) { const c = this.expr(); out.push({ k: 'while', c, b: this.block(), line }); return; }
    if (this.eat('for')) { const v = this.targets(); this.need('in'); const it = this.exprs(); out.push({ k: 'for', v, it, b: this.block(), line }); return; }
    if (this.eat('with')) { const e = this.expr(); let v = null; if (this.eat('as')) v = this.id(); out.push({ k: 'with', e, v, b: this.block(), line }); return; }
    if (this.eat('try')) { const b = this.block(), h = []; let f = null; while (this.is('except')) { const l = this.pk().line; this.i++; let ty = null, v = null; if (!this.is(':')) { ty = this.expr(); if (this.eat('as')) v = this.id(); } h.push({ ty, v, b: this.block(), line: l }); } if (this.eat('else')) b.push(...this.block()); if (this.eat('finally')) f = this.block(); if (!h.length && !f) this.bad("expected 'except' or 'finally' block"); out.push({ k: 'try', b, h, f, line }); return; }
    if (this.is('class') || this.is('async')) throw new PySyntax(`(atelier) « ${t.v} » n'est pas pris en charge ici : une fonction suffit`, line);
    this.simple(out);
  }
  iff() { const line = this.pk().line; this.i++; const c = this.expr(), b = this.block(); let e = []; if (this.is('elif')) e = [this.iff()]; else if (this.eat('else')) e = this.block(); return { k: 'if', c, b, e, line }; }
  def() {
    const line = this.pk().line; this.need('def'); const n = this.id(); this.need('('); const p = []; let star = null, kw = null;
    while (!this.is(')')) { if (this.eat('*')) star = this.pk().t === 'i' ? this.id() : null; else if (this.eat('**')) kw = this.id(); else { const a = { n: this.id(), d: null }; if (this.eat(':')) this.expr(); if (this.eat('=')) a.d = this.expr(); p.push(a); } if (!this.eat(',')) break; }
    this.need(')'); if (this.eat('->')) this.expr(); return { k: 'def', n, p, star, kw, b: this.block(), line, deco: [] };
  }
  simple(out) { for (;;) { out.push(this.small()); if (this.eat(';')) { if (this.pk().t === 'nl') { this.i++; return; } continue; } if (this.pk().t === 'nl') { this.i++; return; } if (this.pk().t === 'eof') return; this.bad(); } }
  small() {
    const line = this.pk().line, end = () => this.pk().t === 'nl' || this.pk().t === 'eof' || this.is(';');
    if (this.eat('pass')) return { k: 'pass', line }; if (this.eat('break')) return { k: 'break', line }; if (this.eat('continue')) return { k: 'cont', line };
    if (this.eat('return')) return { k: 'ret', e: end() ? null : this.exprs(), line };
    if (this.eat('raise')) { const e = end() ? null : this.expr(); if (this.eat('from')) this.expr(); return { k: 'raise', e, line }; }
    if (this.eat('assert')) { const c = this.expr(); return { k: 'assert', c, m: this.eat(',') ? this.expr() : null, line }; }
    if (this.eat('global') || this.eat('nonlocal')) { const v = [this.id()]; while (this.eat(',')) v.push(this.id()); return { k: 'global', v, line }; }
    if (this.eat('del')) return { k: 'del', e: this.expr(), line };
    if (this.eat('import')) { const l = []; do { let m = this.id(); while (this.eat('.')) m += '.' + this.id(); l.push([m, this.eat('as') ? this.id() : m.split('.')[0]]); } while (this.eat(',')); return { k: 'imp', l, line }; }
    if (this.eat('from')) { let m = ''; while (this.is('.') || this.is('...')) { m += this.pk().v; this.i++; } if (this.pk().t === 'i') { m += this.id(); while (this.eat('.')) m += '.' + this.id(); } this.need('import'); const par = this.eat('('), l = []; do { if (this.is(')')) break; const a = this.eat('*') ? '*' : this.id(); l.push([a, this.eat('as') ? this.id() : a]); } while (this.eat(',')); if (par) this.need(')'); return { k: 'from', m, l, line }; }
    const e = this.exprs();
    const au = this.pk(); if (au.t === 'o' && /^(\+|-|\*|\/|\/\/|%)=$/.test(au.v)) { this.i++; return { k: 'aug', t: e, op: au.v.slice(0, -1), e: this.exprs(), line }; }
    if (this.is(':') && e.k === 'name') { this.i++; this.expr(); if (this.eat('=')) return { k: 'set', t: [e], e: this.exprs(), line }; return { k: 'pass', line }; }
    if (this.is('=')) { const t = [e]; while (this.eat('=')) t.push(this.exprs()); const v = t.pop(); t.forEach(x => { if (!['name', 'attr', 'idx', 'tup', 'list'].includes(x.k)) throw new PySyntax('cannot assign to expression here. Maybe you meant \'==\' instead of \'=\'?', line); }); return { k: 'set', t, e: v, line }; }
    return { k: 'ex', e, line };
  }
  targets() { const a = [this.post()]; while (this.eat(',')) a.push(this.post()); return a.length > 1 ? { k: 'tup', l: a } : a[0]; }
  exprs() { const line = this.pk().line, a = [this.expr()]; let tup = false; while (this.eat(',')) { tup = true; const t = this.pk(); if (t.t === 'nl' || t.t === 'eof' || this.is(')') || this.is('=')) break; a.push(this.expr()); } return tup ? { k: 'tup', l: a, line } : a[0]; }
  expr() { if (this.eat('lambda')) { const p = [], line = this.pk().line; while (!this.is(':')) { p.push({ n: this.id(), d: null }); if (!this.eat(',')) break; } this.need(':'); return { k: 'lam', p, e: this.expr(), line }; } const a = this.or(); if (this.is('if')) { this.i++; const c = this.or(); this.need('else'); return { k: 'tern', c, a, b: this.expr(), line: a.line }; } return a; }
  or() { let a = this.and(); while (this.is('or')) { const line = this.pk().line; this.i++; a = { k: 'or', a, b: this.and(), line }; } return a; }
  and() { let a = this.not(); while (this.is('and')) { const line = this.pk().line; this.i++; a = { k: 'and', a, b: this.not(), line }; } return a; }
  not() { if (this.is('not')) { const line = this.pk().line; this.i++; return { k: 'not', a: this.not(), line }; } return this.cmp(); }
  cmp() { const a = this.sum(), r = [], line = this.pk().line; for (;;) { const t = this.pk(); let o = null; if (t.t === 'o' && ['==', '!=', '<', '>', '<=', '>='].includes(t.v)) { o = t.v; this.i++; } else if (this.is('in')) { o = 'in'; this.i++; } else if (this.is('is')) { this.i++; o = this.eat('not') ? 'is not' : 'is'; } else if (this.is('not') && this.pk(1).v === 'in') { this.i += 2; o = 'not in'; } if (!o) break; r.push([o, this.sum()]); } return r.length ? { k: 'cmp', a, r, line } : a; }
  sum() { let a = this.mul(); while (this.is('+') || this.is('-')) { const t = this.pk(); this.i++; a = { k: 'bin', o: t.v, a, b: this.mul(), line: t.line }; } return a; }
  mul() { let a = this.una(); while (['*', '/', '//', '%'].some(x => this.is(x))) { const t = this.pk(); this.i++; a = { k: 'bin', o: t.v, a, b: this.una(), line: t.line }; } return a; }
  una() { if (this.is('-') || this.is('+')) { const t = this.pk(); this.i++; return { k: 'neg', o: t.v, a: this.una(), line: t.line }; } const a = this.post(); if (this.is('**')) { const line = this.pk().line; this.i++; return { k: 'bin', o: '**', a, b: this.una(), line }; } return a; }
  post() {
    let a = this.atom();
    for (;;) {
      const line = this.pk().line;
      if (this.eat('.')) { a = { k: 'attr', a, n: this.id(), line }; continue; }
      if (this.eat('(')) { const args = [], kw = []; while (!this.is(')')) { if (this.eat('*')) args.push({ k: 'star', e: this.expr() }); else if (this.eat('**')) kw.push([null, this.expr()]); else if (this.pk().t === 'i' && this.pk(1).t === 'o' && this.pk(1).v === '=') { const n = this.id(); this.i++; kw.push([n, this.expr()]); } else { const e = this.expr(); if (this.is('for')) args.push(this.comp(e, 'gen')); else args.push(e); } if (!this.eat(',')) break; } if (!this.eat(')')) this.bad("invalid syntax. Perhaps you forgot a comma?"); a = { k: 'call', f: a, args, kw, line: a.line || line }; continue; }
      if (this.eat('[')) { let lo = null, hi = null, sl = false; if (!this.is(':')) lo = this.expr(); if (this.eat(':')) { sl = true; if (!this.is(']')) hi = this.expr(); } this.need(']'); a = sl ? { k: 'slice', a, lo, hi, line } : { k: 'idx', a, i: lo, line }; continue; }
      return a;
    }
  }
  comp(e, kind, v2) { this.need('for'); const v = this.targets(); this.need('in'); const it = this.or(), c = []; while (this.eat('if')) c.push(this.or()); return { k: 'comp', kind, e, v2, v, it, c, line: e.line }; }
  atom() {
    const t = this.pk(), line = t.line;
    if (t.t === 'n') { this.i++; return { k: 'lit', v: t.v, line }; }
    if (t.t === 's' || t.t === 'f') { const p = []; let f = false; while (this.pk().t === 's' || this.pk().t === 'f') { const x = this.pk(); this.i++; if (x.t === 'f') { f = true; p.push(...x.parts); } else p.push(x.v); } return f ? { k: 'fstr', p, line } : { k: 'lit', v: p.join(''), line }; }
    if (t.t === 'i') { this.i++; return { k: 'name', n: t.v, line }; }
    if (t.t === 'k' && ['None', 'True', 'False'].includes(t.v)) { this.i++; return { k: 'lit', v: { None: null, True: true, False: false }[t.v], line }; }
    if (this.eat('(')) { if (this.eat(')')) return { k: 'tup', l: [], line }; const e = this.expr(); if (this.is('for')) { const c = this.comp(e, 'gen'); this.need(')'); return c; } if (this.is(',')) { const l = [e]; while (this.eat(',')) { if (this.is(')')) break; l.push(this.expr()); } this.need(')'); return { k: 'tup', l, line }; } this.need(')'); return e; }
    if (this.eat('[')) { const l = []; if (this.eat(']')) return { k: 'list', l, line }; const e = this.expr(); if (this.is('for')) { const c = this.comp(e, 'list'); this.need(']'); return c; } l.push(e); while (this.eat(',')) { if (this.is(']')) break; l.push(this.expr()); } this.need(']'); return { k: 'list', l, line }; }
    if (this.eat('{')) { const l = []; if (this.eat('}')) return { k: 'dict', l, line }; const e = this.expr(); if (this.eat(':')) { const v = this.expr(); if (this.is('for')) { const c = this.comp(e, 'dict', v); this.need('}'); return c; } l.push([e, v]); while (this.eat(',')) { if (this.is('}')) break; const k = this.expr(); this.need(':'); l.push([k, this.expr()]); } this.need('}'); return { k: 'dict', l, line }; } if (this.is('for')) { const c = this.comp(e, 'set'); this.need('}'); return c; } l.push(e); while (this.eat(',')) { if (this.is('}')) break; l.push(this.expr()); } this.need('}'); return { k: 'set_', l, line }; }
    this.bad();
  }
}
const cacheP = new Map();
const pyParse = src => { let r = cacheP.get(src); if (!r) { try { r = { b: new Parser(pyLex(src)).file() }; } catch (e) { if (!(e instanceof PySyntax)) throw e; r = { e }; } if (cacheP.size > 400) cacheP.clear(); cacheP.set(src, r); } if (r.e) throw r.e; return r.b; };
FIL.py = { lex: pyLex, parse: pyParse, Syntax: PySyntax };

// ===================================================================== 3. Python : exécution
/* Texte suivi : s = contenu, src = d'où vient la donnée [{ l, h: neutralisée pour HTML, q: neutralisée pour le shell }], m = balisage sûr (Markup). */
class T { constructor(s, src, m) { this.s = s; this.src = src || []; this.m = !!m; } toString() { return this.s; } }
const raw = v => (v instanceof T ? v.s : v), isS = v => typeof v === 'string' || v instanceof T, srcs = v => (v instanceof T ? v.src : []);
const mk = (s, src, m) => (src && src.length) || m ? new T(s, src, m) : s;
const uni = (...l) => { const o = []; l.flat().forEach(x => { if (x && !o.some(y => y.l === x.l && y.h === x.h && y.q === x.q)) o.push(x); }); return o; };
class PyErr extends Error { constructor(ty, msg, x = {}) { super(msg); this.ty = ty; this.msg = msg; Object.assign(this, x); } }
const SEEN = new WeakMap(); // où un texte a été renvoyé pour la première fois
class Ret { constructor(v) { this.v = v; } }
const BRK = { b: 1 }, CNT = { c: 1 }, thr = (t, m, x) => { throw new PyErr(t, m, x); };
const EXC = { Exception: null, ValueError: 'Exception', KeyError: 'LookupError', IndexError: 'LookupError', LookupError: 'Exception', TypeError: 'Exception', AttributeError: 'Exception', NameError: 'Exception', RuntimeError: 'Exception', PermissionError: 'Exception', ZeroDivisionError: 'Exception', AssertionError: 'Exception', OperationalError: 'Exception', IntegrityError: 'Exception', ProgrammingError: 'Exception', CalledProcessError: 'Exception', HTTPException: 'Exception', TimeoutError: 'Exception' };
const isA = (t, p) => { while (t) { if (t === p) return true; t = EXC[t]; } return false; };
const truth = v => { v = raw(v); if (v == null || v === false || v === 0 || v === '') return false; if (Array.isArray(v)) return v.length > 0; if (v instanceof Map || v instanceof Set) return v.size > 0; return true; };
const tyOf = v => (v == null ? 'NoneType' : v instanceof T ? (v.m ? 'Markup' : 'str') : typeof v === 'string' ? 'str' : typeof v === 'boolean' ? 'bool' : typeof v === 'number' ? (Number.isInteger(v) ? 'int' : 'float') : Array.isArray(v) ? (v.tup ? 'tuple' : 'list') : v instanceof Map ? 'dict' : v instanceof Set ? 'set' : v.py === 'fn' || typeof v === 'function' ? 'function' : v.cls || 'object');
const repr = v => { if (isS(v)) { const s = raw(v); return s.includes("'") && !s.includes('"') ? `"${s}"` : `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`; } if (Array.isArray(v)) { const i = v.map(repr).join(', '); return v.tup ? `(${i}${v.length === 1 ? ',' : ''})` : `[${i}]`; } if (v instanceof Map) return `{${[...v].map(([k, x]) => `${repr(k)}: ${repr(x)}`).join(', ')}}`; if (v instanceof Set) return v.size ? `{${[...v].map(repr).join(', ')}}` : 'set()'; return str(v); };
const str = v => { if (isS(v)) return raw(v); if (v == null) return 'None'; if (v === true) return 'True'; if (v === false) return 'False'; if (typeof v === 'number') return String(v); if (Array.isArray(v) || v instanceof Map || v instanceof Set) return repr(v); if (v instanceof PyErr) return v.msg; return `<${tyOf(v)}>`; };
const deep = v => (v instanceof T ? v.src : Array.isArray(v) ? uni(...v.map(deep)) : v instanceof Map ? uni(...[...v.values()].map(deep)) : []);
const same = (a, b) => { a = raw(a); b = raw(b); if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i])); if (a instanceof Map && b instanceof Map) return a.size === b.size && [...a].every(([k, v]) => b.has(k) && same(v, b.get(k))); return a === b || (typeof a === 'boolean' && +a === b) || (typeof b === 'boolean' && a === +b); };
const tup = l => { l.tup = true; return l; };
const hesc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&#34;', "'": '&#39;' })[c]);
const fmtv = (v, f) => { if (!f) return str(v); const m = /^([<>^])?(0)?(\d+)?(,)?(?:\.(\d+))?([dfs])?$/.exec(f); if (!m) thr('ValueError', 'Invalid format specifier'); let s; const n = raw(v); if (m[6] === 'f' || (m[5] && typeof n === 'number')) { if (typeof n !== 'number') thr('ValueError', `Unknown format code 'f' for object of type '${tyOf(v)}'`); s = n.toFixed(m[5] == null ? 6 : +m[5]); } else if (m[6] === 'd') { if (typeof n !== 'number') thr('ValueError', `Unknown format code 'd' for object of type '${tyOf(v)}'`); s = String(n); } else s = str(v); if (m[4]) s = s.replace(/\B(?=(\d{3})+(?!\d))/g, ','); const w = +(m[3] || 0); return m[2] || m[1] === '>' || (!m[1] && typeof n === 'number') ? s.padStart(w, m[2] ? '0' : ' ') : s.padEnd(w); };
const iter = v => { const r = raw(v); if (r && r.py === 'obj' && r.a && r.a.fetchall) return r.a.fetchall([], {}); if (typeof r === 'string') return [...r].map(c => mk(c, srcs(v))); if (Array.isArray(r)) return r; if (r instanceof Map) return [...r.keys()]; if (r instanceof Set) return [...r]; thr('TypeError', `'${tyOf(v)}' object is not iterable`); };
const lenOf = v => { const r = raw(v); return typeof r === 'string' ? [...r].length : r instanceof Map || r instanceof Set ? r.size : Array.isArray(r) ? r.length : thr('TypeError', `object of type '${tyOf(v)}' has no len()`); };
const cmpv = (a, b) => { const x = raw(a), y = raw(b); if (typeof x !== typeof y && !(typeof x === 'boolean' || typeof y === 'boolean')) thr('TypeError', `'<' not supported between instances of '${tyOf(a)}' and '${tyOf(b)}'`); if (Array.isArray(x)) { for (let i = 0; i < Math.min(x.length, y.length); i++) { const c = cmpv(x[i], y[i]); if (c) return c; } return x.length - y.length; } if (x == null) thr('TypeError', `'<' not supported between instances of 'NoneType' and '${tyOf(b)}'`); return x < y ? -1 : x > y ? 1 : 0; };
const contains = (a, b) => { const r = raw(b); if (typeof r === 'string') { if (!isS(a)) thr('TypeError', `'in <string>' requires string as left operand, not ${tyOf(a)}`); return r.includes(raw(a)); } if (r instanceof Map || r instanceof Set) return r.has(raw(a)); if (Array.isArray(r)) return r.some(x => same(x, a)); thr('TypeError', `argument of type '${tyOf(b)}' is not iterable`); };
const toInt = v => { const r = raw(v); if (typeof r === 'number') return Math.trunc(r); if (typeof r === 'boolean') return +r; if (typeof r === 'string') { if (/^\s*[+-]?\d+\s*$/.test(r)) return parseInt(r, 10); thr('ValueError', `invalid literal for int() with base 10: ${repr(r)}`); } thr('TypeError', `int() argument must be a string, a bytes-like object or a real number, not '${tyOf(v)}'`); };
const toFlt = v => { const r = raw(v); if (typeof r === 'number') return r; const f = Number(String(r).trim()); if (isS(v) && String(r).trim() && !isNaN(f)) return f; thr('ValueError', `could not convert string to float: ${repr(r)}`); };
const pct = (a, b) => { const l = Array.isArray(b) && b.tup ? b.slice() : [b]; let src = srcs(a); const s = raw(a).replace(/%(\((\w+)\))?([-0-9.]*)([sdrf%])/g, (m, x, key, w, c) => { if (c === '%') return '%'; const v = key ? b.get(key) : l.shift(); if (v === undefined) thr('TypeError', 'not enough arguments for format string'); src = uni(src, deep(v)); if (c === 'd' && typeof raw(v) !== 'number') thr('TypeError', `%d format: a real number is required, not ${tyOf(v)}`); return c === 'r' ? repr(v) : c === 'f' ? fmtv(v, (w || '') + 'f') : str(v); }); return mk(s, src); };
const joinM = (a, b) => { if (a instanceof T && a.m) return mk(a.s + (b instanceof T && b.m ? b.s : hesc(raw(b))), uni(a.src, srcs(b).map(x => ({ ...x, h: 1 }))), 1); return mk(raw(a) + raw(b), uni(srcs(a), srcs(b))); };
const rowMap = o => { const m = new Map(); Object.keys(o).forEach(k => { const v = o[k]; m.set(k, typeof v === 'string' ? new T(v, [{ l: 'base de données', d: 1 }]) : v); }); return m; };
const SM = { // méthodes de texte
  upper: s => s.toUpperCase(), lower: s => s.toLowerCase(), casefold: s => s.toLowerCase(), title: s => s.replace(/\S+/g, w => w[0].toUpperCase() + w.slice(1).toLowerCase()), capitalize: s => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(),
  strip: (s, a) => { const c = a[0] != null ? raw(a[0]) : ' \t\n\r'; let i = 0, j = s.length; while (i < j && c.includes(s[i])) i++; while (j > i && c.includes(s[j - 1])) j--; return s.slice(i, j); }, rstrip: (s, a) => { const c = a[0] != null ? raw(a[0]) : ' \t\n\r'; let j = s.length; while (j && c.includes(s[j - 1])) j--; return s.slice(0, j); }, lstrip: s => s.replace(/^\s+/, ''),
  replace: (s, a) => s.split(raw(a[0])).join(raw(a[1])), zfill: (s, a) => s.padStart(a[0], '0'), encode: s => s, decode: s => s, removeprefix: (s, a) => (s.startsWith(raw(a[0])) ? s.slice(raw(a[0]).length) : s),
};
const SB = { startsWith: 0, startswith: (s, a) => (Array.isArray(a[0]) ? a[0] : [a[0]]).some(p => s.startsWith(raw(p))), endswith: (s, a) => (Array.isArray(a[0]) ? a[0] : [a[0]]).some(p => s.endsWith(raw(p))), isdigit: s => /^\d+$/.test(s), isnumeric: s => /^\d+$/.test(s), isalpha: s => /^\p{L}+$/u.test(s), isalnum: s => /^[\p{L}\d]+$/u.test(s), isascii: s => /^[\x00-\x7f]*$/.test(s), isidentifier: s => /^[A-Za-z_]\w*$/.test(s), find: (s, a) => s.indexOf(raw(a[0])), count: (s, a) => s.split(raw(a[0])).length - 1, index: (s, a) => { const i = s.indexOf(raw(a[0])); return i < 0 ? thr('ValueError', 'substring not found') : i; }, isspace: s => /^\s+$/.test(s), isupper: s => s !== s.toLowerCase() && s === s.toUpperCase(), islower: s => s !== s.toUpperCase() && s === s.toLowerCase() };
function getattr(o, n) {
  const r = raw(o); const no = () => thr('AttributeError', `'${tyOf(o)}' object has no attribute '${n}'`);
  if (typeof r === 'string') { const src = srcs(o); if (SM[n]) return a => mk(SM[n](r, a), src, o.m); if (SB[n]) return a => SB[n](r, a);
    if (n === 'split') return a => (a[0] == null ? r.trim().split(/\s+/).filter(Boolean) : r.split(raw(a[0]))).map(x => mk(x, src)); if (n === 'splitlines') return () => r.split('\n').map(x => mk(x, src)); if (n === 'join') return a => { const l = iter(a[0]); l.forEach((x, i) => { if (!isS(x)) thr('TypeError', `sequence item ${i}: expected str instance, ${tyOf(x)} found`); }); return mk(l.map(raw).join(r), uni(src, ...l.map(srcs)), o.m); };
    if (n === 'format') return (a, k) => { let i = 0, s2 = src; const s = r.replace(/\{(\w*)(?::([^}]*))?\}/g, (m, key, f) => { const v = key === '' ? a[i++] : /^\d+$/.test(key) ? a[+key] : k[key]; if (v === undefined) thr('IndexError', 'Replacement index out of range for positional args tuple'); s2 = uni(s2, o.m ? srcs(v).map(x => ({ ...x, h: 1 })) : srcs(v)); return o.m && !(v instanceof T && v.m) ? hesc(fmtv(v, f)) : fmtv(v, f); }); return mk(s, s2, o.m); }; no(); }
  if (Array.isArray(r)) { const M = { append: a => { r.push(a[0]); return null; }, extend: a => { r.push(...iter(a[0])); return null; }, pop: a => { if (!r.length) thr('IndexError', 'pop from empty list'); return r.splice(a[0] == null ? -1 : a[0], 1)[0]; }, insert: a => { r.splice(a[0], 0, a[1]); return null; }, remove: a => { const i = r.findIndex(x => same(x, a[0])); if (i < 0) thr('ValueError', 'list.remove(x): x not in list'); r.splice(i, 1); return null; }, sort: (a, k) => { r.sort(cmpv); if (truth(k.reverse)) r.reverse(); return null; }, index: a => { const i = r.findIndex(x => same(x, a[0])); return i < 0 ? thr('ValueError', `${repr(a[0])} is not in list`) : i; }, count: a => r.filter(x => same(x, a[0])).length, reverse: () => { r.reverse(); return null; } }; return M[n] || no(); }
  if (r instanceof Map) { const M = { get: (a, k) => { const key = raw(a[0]), d = a[1] !== undefined ? a[1] : k.default !== undefined ? k.default : null; if (!r.has(key)) return d; if (k.type) { try { return k.type([r.get(key)], {}); } catch (e) { return d; } } return r.get(key); }, items: () => [...r].map(([k, v]) => tup([k, v])), keys: () => [...r.keys()], values: () => [...r.values()], pop: a => { const k = raw(a[0]); if (!r.has(k)) return a[1] !== undefined ? a[1] : thr('KeyError', repr(k)); const v = r.get(k); r.delete(k); return v; }, update: (a, k) => { if (a[0]) iter(a[0]).forEach(x => r.set(raw(x), a[0].get(raw(x)))); Object.keys(k).forEach(x => r.set(x, k[x])); return null; }, setdefault: a => { if (!r.has(raw(a[0]))) r.set(raw(a[0]), a[1] ?? null); return r.get(raw(a[0])); }, copy: () => new Map(r) }; return M[n] || no(); }
  if (r instanceof Set) { const M = { add: a => { r.add(raw(a[0])); return null; }, discard: a => { r.delete(raw(a[0])); return null; } }; return M[n] || no(); }
  if (r && r.a && n in r.a) return typeof r.a[n] === 'object' && r.a[n] && r.a[n].getter ? r.a[n].getter() : r.a[n]; if (r && r.get_) { const v = r.get_(n); if (v !== undefined) return v; }
  if (r instanceof PyErr && n === 'args') return tup([r.msg]);
  if (r && r.py === 'mod') thr('AttributeError', `module '${r.n}' has no attribute '${n}'`); if (r && (r.py === 'fn' || typeof r === 'function') && n === '__name__') return r.name; no();
}
const BI = { // fonctions internes
  len: a => lenOf(a[0]), int: a => (a.length ? toInt(a[0]) : 0), float: a => toFlt(a[0]), bool: a => truth(a[0]), str: a => (a.length ? (isS(a[0]) ? mk(raw(a[0]), srcs(a[0])) : mk(str(a[0]), deep(a[0]))) : ''), repr: a => mk(repr(a[0]), deep(a[0])),
  list: a => (a.length ? iter(a[0]).slice() : []), tuple: a => tup(a.length ? iter(a[0]).slice() : []), set: a => new Set(a.length ? iter(a[0]).map(raw) : []), dict: (a, k) => { const m = new Map(a[0] instanceof Map ? a[0] : (a[0] || []).map(x => [raw(x[0]), x[1]])); Object.keys(k).forEach(x => m.set(x, k[x])); return m; },
  sum: a => iter(a[0]).reduce((x, y) => { if (typeof raw(y) !== 'number') thr('TypeError', `unsupported operand type(s) for +: 'int' and '${tyOf(y)}'`); return x + y; }, a[1] || 0), min: a => (a.length > 1 ? a : iter(a[0])).reduce((x, y) => (cmpv(y, x) < 0 ? y : x)), max: a => (a.length > 1 ? a : iter(a[0])).reduce((x, y) => (cmpv(y, x) > 0 ? y : x)), abs: a => Math.abs(a[0]), round: a => { const p = 10 ** (a[1] || 0); return Math.round(a[0] * p) / p; },
  range: a => { const [s, e, st] = a.length === 1 ? [0, a[0], 1] : [a[0], a[1], a[2] || 1]; const o = []; for (let i = s; st > 0 ? i < e : i > e; i += st) { o.push(i); if (o.length > 5000) thr('TimeoutError', 'boucle trop longue pour l\'atelier'); } return o; }, enumerate: (a, k) => iter(a[0]).map((x, i) => tup([i + (a[1] || k.start || 0), x])), zip: a => { const l = a.map(iter); return l[0].slice(0, Math.min(...l.map(x => x.length))).map((_, i) => tup(l.map(x => x[i]))); }, any: a => iter(a[0]).some(truth), all: a => iter(a[0]).every(truth), reversed: a => iter(a[0]).slice().reverse(),
  isinstance: a => (Array.isArray(a[1]) ? a[1] : [a[1]]).some(t => (t && t.exc ? a[0] instanceof PyErr && isA(a[0].ty, t.exc) : t && t.tn ? tyOf(a[0]) === t.tn || (t.tn === 'int' && tyOf(a[0]) === 'bool') || (t.tn === 'str' && tyOf(a[0]) === 'Markup') : false)), print: (a, k, cx) => { cx.w.out.push(a.map(str).join(' ')); return null; }, type: a => ({ py: 'obj', cls: 'type', a: { __name__: tyOf(a[0]) } }), hasattr: a => { try { getattr(a[0], raw(a[1])); return true; } catch (e) { return false; } }, chr: a => String.fromCodePoint(a[0]), ord: a => raw(a[0]).codePointAt(0),
};
['int', 'float', 'bool', 'str', 'list', 'tuple', 'set', 'dict'].forEach(t => { BI[t].tn = t; });
BI.sorted = function* (a, k, cx) { const l = iter(a[0]).slice(), ks = []; for (const x of l) ks.push([k.key ? yield* callF(k.key, [x], {}, cx) : x, x]); ks.sort((p, q) => cmpv(p[0], q[0])); if (truth(k.reverse)) ks.reverse(); return ks.map(x => x[1]); }; BI.sorted.gen = 1;
BI.open = (a, k, cx) => { cx.sink('path', a[0]); cx.w.opened.push(raw(a[0])); return { py: 'obj', cls: 'file', a: { read: () => `contenu de ${raw(a[0])}`, write: () => null, close: () => null } }; };
Object.keys(EXC).forEach(t => { BI[t] = a => new PyErr(t, a.length ? str(a[0]) : ''); BI[t].exc = t; });

const look = (env, n) => { for (let e = env; e; e = e.up) if (n in e.v) return e.v[n]; if (n in BI) return BI[n]; thr('NameError', `name '${n}' is not defined`); };
const assign = function* (t, v, env, cx) {
  if (t.k === 'name') { if (env.gl && env.gl.includes(t.n)) { let e = env.up; while (e.up && !(t.n in e.v)) e = e.up; e.v[t.n] = v; } else env.v[t.n] = v; return; }
  if (t.k === 'tup' || t.k === 'list') { const l = iter(v); if (l.length !== t.l.length) thr('ValueError', l.length > t.l.length ? `too many values to unpack (expected ${t.l.length})` : `not enough values to unpack (expected ${t.l.length}, got ${l.length})`); for (let i = 0; i < l.length; i++) yield* assign(t.l[i], l[i], env, cx); return; }
  const o = yield* ev(t.a, env, cx);
  if (t.k === 'attr') { if (!o || !o.a) thr('AttributeError', `'${tyOf(o)}' object has no attribute '${t.n}'`); o.a[t.n] = v; return; }
  const i = raw(yield* ev(t.i, env, cx)); if (o instanceof Map) o.set(i, v); else if (Array.isArray(o) && !o.tup) o[i < 0 ? o.length + i : i] = v; else thr('TypeError', `'${tyOf(o)}' object does not support item assignment`);
};
const binop = (o, a, b) => {
  const x = raw(a), y = raw(b);
  if (o === '+') { if (typeof x === 'string' && typeof y === 'string') return joinM(a, b); if (Array.isArray(x) && Array.isArray(y)) return Object.assign(x.concat(y), { tup: x.tup }); }
  if (o === '-' && x instanceof Set && y instanceof Set) return new Set([...x].filter(v => !y.has(v)));
  if (o === '%' && typeof x === 'string') return pct(a, b); if (o === '*' && typeof x === 'string' && typeof y === 'number') return mk(x.repeat(Math.min(y, 1e5)), srcs(a));
  const nx = typeof x === 'boolean' ? +x : x, ny = typeof y === 'boolean' ? +y : y; if (typeof nx !== 'number' || typeof ny !== 'number') { if (o === '+' && typeof x === 'string') thr('TypeError', `can only concatenate str (not "${tyOf(b)}") to str`); thr('TypeError', `unsupported operand type(s) for ${o}: '${tyOf(a)}' and '${tyOf(b)}'`); }
  switch (o) { case '+': return nx + ny; case '-': return nx - ny; case '*': return nx * ny; case '**': return nx ** ny; case '/': return ny ? nx / ny : thr('ZeroDivisionError', 'division by zero'); case '//': return ny ? Math.floor(nx / ny) : thr('ZeroDivisionError', 'integer division or modulo by zero'); default: return ny ? ((nx % ny) + ny) % ny : thr('ZeroDivisionError', 'integer modulo by zero'); }
};
const comp1 = (o, a, b) => { switch (o) { case '==': return same(a, b); case '!=': return !same(a, b); case 'in': return contains(a, b); case 'not in': return !contains(a, b); case 'is': return a === b || (raw(a) === null && raw(b) === null); case 'is not': return !(a === b); case '<': return cmpv(a, b) < 0; case '>': return cmpv(a, b) > 0; case '<=': return cmpv(a, b) <= 0; default: return cmpv(a, b) >= 0; } };
function* callF(f, a, k, cx) {
  if (typeof f === 'function') { const r = f(a, k || {}, cx); return f.gen ? yield* r : r; }
  if (f && f.py === 'fn') {
    const d = f.d, env = { v: Object.create(null), up: f.env }; k = { ...(k || {}) }; const nm = `${f.name}()`;
    d.p.forEach((p, i) => { if (i < a.length) env.v[p.n] = a[i]; else if (p.n in k) { env.v[p.n] = k[p.n]; delete k[p.n]; } else if (p.d) env.v[p.n] = f.def[i]; else thr('TypeError', `${nm} missing 1 required positional argument: '${p.n}'`); });
    if (a.length > d.p.length) { if (d.star) env.v[d.star] = tup(a.slice(d.p.length)); else thr('TypeError', `${nm} takes ${d.p.length} positional argument${d.p.length > 1 ? 's' : ''} but ${a.length} were given`); } else if (d.star) env.v[d.star] = tup([]);
    if (d.kw) env.v[d.kw] = new Map(Object.entries(k)); else if (Object.keys(k).length) thr('TypeError', `${nm} got an unexpected keyword argument '${Object.keys(k)[0]}'`);
    if (d.k === 'lam') return yield* ev(d.e, env, cx);
    if (++cx.depth > 60) thr('RuntimeError', 'maximum recursion depth exceeded'); const of = cx.file, ofn = cx.fn; cx.file = f.file; cx.fn = f.name; const r = yield* run(d.b, env, cx); cx.file = of; cx.fn = ofn; cx.depth--; return r instanceof Ret ? r.v : null;
  }
  thr('TypeError', `'${tyOf(f)}' object is not callable`);
}
function* ev(e, env, cx) {
  if (e.line) cx.line = e.line; if (++cx.n > 60000) thr('TimeoutError', 'exécution trop longue pour l\'atelier');
  switch (e.k) {
    case 'lit': return e.v; case 'name': return look(env, e.n);
    case 'fstr': { let s = '', src = []; for (const p of e.p) { if (typeof p === 'string') { s += p; continue; } const v = yield* ev(p.e, env, cx); s += p.conv === 'r' ? repr(v) : fmtv(v, p.fmt); src = uni(src, deep(v)); } return mk(s, src); }
    case 'or': { const a = yield* ev(e.a, env, cx); return truth(a) ? a : yield* ev(e.b, env, cx); } case 'and': { const a = yield* ev(e.a, env, cx); return truth(a) ? yield* ev(e.b, env, cx) : a; }
    case 'not': return !truth(yield* ev(e.a, env, cx)); case 'tern': return truth(yield* ev(e.c, env, cx)) ? yield* ev(e.a, env, cx) : yield* ev(e.b, env, cx);
    case 'neg': { const v = raw(yield* ev(e.a, env, cx)); return typeof v === 'number' ? (e.o === '-' ? -v : v) : thr('TypeError', `bad operand type for unary ${e.o}: '${tyOf(v)}'`); }
    case 'cmp': { let a = yield* ev(e.a, env, cx); for (const [o, x] of e.r) { const b = yield* ev(x, env, cx); if (!comp1(o, a, b)) return false; a = b; } return true; }
    case 'bin': return binop(e.o, yield* ev(e.a, env, cx), yield* ev(e.b, env, cx));
    case 'attr': { const o = yield* ev(e.a, env, cx); cx.line = e.line; return getattr(o, e.n); }
    case 'idx': { const o = yield* ev(e.a, env, cx), i = raw(yield* ev(e.i, env, cx)), r = raw(o); cx.line = e.line; if (r instanceof Map) { if (!r.has(i)) thr('KeyError', repr(i)); return r.get(i); } if (Array.isArray(r) || typeof r === 'string') { if (typeof i !== 'number') thr('TypeError', `${tyOf(o)} indices must be integers or slices, not ${tyOf(i)}`); const j = i < 0 ? r.length + i : i; if (j < 0 || j >= r.length) thr('IndexError', `${tyOf(o)} index out of range`); return typeof r === 'string' ? mk(r[j], srcs(o)) : r[j]; } if (r && r.env_) return r.env_(i); return thr('TypeError', `'${tyOf(o)}' object is not subscriptable`); }
    case 'slice': { const o = yield* ev(e.a, env, cx), lo = e.lo ? yield* ev(e.lo, env, cx) : undefined, hi = e.hi ? yield* ev(e.hi, env, cx) : undefined, r = raw(o); return typeof r === 'string' ? mk(r.slice(lo, hi), srcs(o)) : Array.isArray(r) ? r.slice(lo, hi) : thr('TypeError', `'${tyOf(o)}' object is not subscriptable`); }
    case 'tup': case 'list': case 'set_': { const l = []; for (const x of e.l) l.push(yield* ev(x, env, cx)); return e.k === 'tup' ? tup(l) : e.k === 'list' ? l : new Set(l.map(raw)); }
    case 'dict': { const m = new Map(); for (const [k, v] of e.l) m.set(raw(yield* ev(k, env, cx)), yield* ev(v, env, cx)); return m; }
    case 'comp': { const en = { v: Object.create(null), up: env }, o = []; for (const x of iter(yield* ev(e.it, env, cx))) { yield* assign(e.v, x, en, cx); let ok = true; for (const c of e.c) if (!truth(yield* ev(c, en, cx))) { ok = false; break; } if (ok) o.push(e.kind === 'dict' ? [raw(yield* ev(e.e, en, cx)), yield* ev(e.v2, en, cx)] : yield* ev(e.e, en, cx)); } return e.kind === 'dict' ? new Map(o) : e.kind === 'set' ? new Set(o.map(raw)) : o; }
    case 'lam': return { py: 'fn', name: '<lambda>', d: { k: 'lam', p: e.p, e: e.e }, env, file: cx.file, def: [] };
    case 'call': { const f = yield* ev(e.f, env, cx), a = [], k = {}; for (const x of e.args) { if (x.k === 'star') a.push(...iter(yield* ev(x.e, env, cx))); else a.push(yield* ev(x, env, cx)); } for (const [n, x] of e.kw) { const v = yield* ev(x, env, cx); if (n) k[n] = v; else v.forEach((y, z) => { k[z] = y; }); } cx.line = e.line; return yield* callF(f, a, k, cx); }
  }
  thr('RuntimeError', 'expression inconnue');
}
function* run(b, env, cx) { for (const s of b) { const r = yield* st(s, env, cx); if (r) { if (r instanceof Ret && r.v instanceof T && !SEEN.has(r.v)) SEEN.set(r.v, { file: cx.file, line: cx.retLine }); return r; } } return null; }
function* st(s, env, cx) {
  cx.line = s.line; if (++cx.n > 60000) thr('TimeoutError', 'exécution trop longue pour l\'atelier');
  switch (s.k) {
    case 'pass': return null; case 'break': return BRK; case 'cont': return CNT; case 'ex': yield* ev(s.e, env, cx); return null;
    case 'ret': { const v = s.e ? yield* ev(s.e, env, cx) : null; cx.retLine = s.line; return new Ret(v); }
    case 'set': { const v = yield* ev(s.e, env, cx); for (const t of s.t) yield* assign(t, v, env, cx); return null; }
    case 'aug': { const v = binop(s.op, yield* ev(s.t, env, cx), yield* ev(s.e, env, cx)); yield* assign(s.t, v, env, cx); return null; }
    case 'if': return yield* run(truth(yield* ev(s.c, env, cx)) ? s.b : s.e, env, cx);
    case 'while': for (;;) { if (!truth(yield* ev(s.c, env, cx))) return null; const r = yield* run(s.b, env, cx); if (r === BRK) return null; if (r && r !== CNT) return r; }
    case 'for': for (const x of iter(yield* ev(s.it, env, cx))) { yield* assign(s.v, x, env, cx); const r = yield* run(s.b, env, cx); if (r === BRK) break; if (r && r !== CNT) return r; } return null;
    case 'def': { const f = { py: 'fn', name: s.n, d: s, env, file: cx.file, def: [] }; for (let i = 0; i < s.p.length; i++) f.def[i] = s.p[i].d ? yield* ev(s.p[i].d, env, cx) : undefined; let v = f; for (const d of s.deco.slice().reverse()) v = yield* callF(yield* ev(d.e, env, cx), [v], {}, cx); env.v[s.n] = v; return null; }
    case 'imp': s.l.forEach(([m, a]) => { env.v[a] = cx.app.mod(m, cx, a); }); return null;
    case 'from': { for (const [n, a] of s.l) env.v[a] = yield* cx.app.from(s.m, n, cx); return null; }
    case 'global': env.gl = (env.gl || []).concat(s.v); return null;
    case 'del': if (s.e.k === 'idx') { const o = yield* ev(s.e.a, env, cx), i = raw(yield* ev(s.e.i, env, cx)); if (o instanceof Map) o.delete(i); } return null;
    case 'assert': if (!truth(yield* ev(s.c, env, cx))) { let m = ''; if (s.m) m = str(yield* ev(s.m, env, cx)); else if (s.c.k === 'cmp') { try { const a = yield* ev(s.c.a, env, cx), c = yield* ev(s.c.r[0][1], env, cx); m = `assert ${repr(a).slice(0, 90)} ${s.c.r[0][0]} ${repr(c).slice(0, 90)}`; } catch (e) { m = ''; } } cx.line = s.line; thr('AssertionError', m); } return null;
    case 'raise': { if (!s.e) { if (cx.cur) throw cx.cur; thr('RuntimeError', 'No active exception to reraise'); } let v = yield* ev(s.e, env, cx); if (typeof v === 'function' && v.exc) v = v([]); if (!(v instanceof PyErr)) thr('TypeError', 'exceptions must derive from BaseException'); throw v; }
    case 'with': { const o = yield* ev(s.e, env, cx); if (!o || !o.enter) thr('TypeError', `'${tyOf(o)}' object does not support the context manager protocol`); const v = yield* o.enter(cx); if (s.v) env.v[s.v] = v; let r; try { r = yield* run(s.b, env, cx); } catch (e) { if (o.exit) yield* o.exit(cx, e); throw e; } if (o.exit) yield* o.exit(cx, null); return r; }
    case 'try': { let r = null; const dep = cx.depth, fl = cx.file, fn = cx.fn; try { try { r = yield* run(s.b, env, cx); } catch (e) { if (!(e instanceof PyErr)) throw e; let done = false; for (const h of s.h) { let ok = !h.ty; if (h.ty) { const ty = yield* ev(h.ty, env, cx); ok = (Array.isArray(ty) ? ty : [ty]).some(x => x && x.exc && isA(e.ty, x.exc)); } if (ok) { cx.depth = dep; cx.file = fl; cx.fn = fn; if (h.v) env.v[h.v] = e; const old = cx.cur; cx.cur = e; r = yield* run(h.b, env, cx); cx.cur = old; done = true; break; } } if (!done) throw e; } } finally { if (s.f) { const q = yield* run(s.f, env, cx); if (q) r = q; } } return r; }
  }
  return null;
}

// ===================================================================== 4. SQL : assez pour lire, écrire, et se faire piéger
const sqlE = m => thr('OperationalError', m);
function sqlLex(s) {
  const t = []; let i = 0;
  while (i < s.length) {
    const c = s[i]; if (/\s/.test(c)) { i++; continue; }
    if (s.startsWith('--', i)) { while (i < s.length && s[i] !== '\n') i++; continue; } if (s.startsWith('/*', i)) { const j = s.indexOf('*/', i); i = j < 0 ? s.length : j + 2; continue; }
    if (c === "'") { let j = i + 1, v = ''; for (;;) { if (j >= s.length) { t.push({ t: 'bad', v: s.slice(i) }); return t; } if (s[j] === "'") { if (s[j + 1] === "'") { v += "'"; j += 2; continue; } break; } v += s[j++]; } t.push({ t: 's', v }); i = j + 1; continue; }
    let m = /^\d+(\.\d+)?/.exec(s.slice(i)); if (m) { t.push({ t: 'n', v: +m[0], x: m[0] }); i += m[0].length; continue; }
    m = /^"([^"]*)"|^:?[A-Za-z_\u00c0-\u024f][\w\u00c0-\u024f]*/.exec(s.slice(i)); if (m) { t.push(m[0][0] === ':' ? { t: 'p', v: m[0].slice(1) } : { t: 'i', v: m[1] != null ? m[1] : m[0], q: m[1] != null, x: m[0] }); i += m[0].length; continue; }
    if (c === '?') { t.push({ t: 'p', v: null }); i++; continue; }
    const o = ['<>', '!=', '<=', '>=', '||', '=='].find(x => s.startsWith(x, i)) || c; if (!'=<>!+-*/%|(),.;'.includes(c)) { t.push({ t: 'bad', v: s.slice(i, i + 12) }); return t; } t.push({ t: 'o', v: o }); i += o.length;
  }
  return t;
}
const SK = new Set('SELECT FROM WHERE AND OR NOT LIKE IN IS NULL ORDER BY ASC DESC LIMIT OFFSET UNION ALL INSERT INTO VALUES UPDATE SET DELETE AS BEGIN IMMEDIATE COMMIT ROLLBACK DISTINCT'.split(' '));
/* db = { t: tables } ; renvoie { rows, n }. p : liste ou table de paramètres, jamais relus comme du SQL. */
function sqlRun(db, text, p) {
  const Tk = sqlLex(text); let i = 0, np = 0;
  const pk = (k = 0) => Tk[i + k] || { t: 'end' }, up = x => (x.t === 'i' && !x.q ? x.v.toUpperCase() : null), isK = k => up(pk()) === k, eatK = k => (isK(k) ? (i++, true) : false);
  const near = () => { const x = pk(); if (x.t === 'end') sqlE('incomplete input'); if (x.t === 'bad') sqlE(`unrecognized token: "${x.v}"`); sqlE(`near "${x.t === 's' ? "'" + x.v + "'" : x.x || (x.t === 'p' ? '?' : x.v)}": syntax error`); };
  const needK = k => { if (!eatK(k)) near(); }, isO = v => pk().t === 'o' && pk().v === v, eatO = v => (isO(v) ? (i++, true) : false), needO = v => { if (!eatO(v)) near(); };
  const ident = () => { const x = pk(); if (x.t !== 'i' || (!x.q && SK.has(x.v.toUpperCase()))) near(); i++; return x.v; };
  const or = () => { let a = and(); while (eatK('OR')) { const l = a, r = and(); a = R => t3(l(R)) || t3(r(R)); } return a; }, t3 = v => (v == null ? false : typeof v === 'string' ? parseFloat(v) > 0 : !!v);
  const and = () => { let a = not(); while (eatK('AND')) { const l = a, r = not(); a = R => t3(l(R)) && t3(r(R)); } return a; }, not = () => { if (eatK('NOT')) { const a = not(); return R => !t3(a(R)); } return cmp(); };
  const like = (a, b) => new RegExp('^' + String(b).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '[\\s\\S]*').replace(/_/g, '[\\s\\S]') + '$', 'i').test(String(a));
  const eq = (a, b) => a != null && b != null && a === b;
  const cmp = () => { const a = add(); const neg = isK('NOT') && ['LIKE', 'IN'].includes(up(pk(1))) ? (i++, true) : false;
    if (eatK('LIKE')) { const b = add(); return R => { const x = a(R), y = b(R); return x == null || y == null ? null : like(x, y) !== neg; }; }
    if (eatK('IN')) { needO('('); const l = [or()]; while (eatO(',')) l.push(or()); needO(')'); return R => l.some(b => eq(a(R), b(R))) !== neg; }
    if (eatK('IS')) { const n = eatK('NOT'); needK('NULL'); return R => (a(R) == null) !== n; }
    const o = pk(); if (o.t === 'o' && ['=', '==', '!=', '<>', '<', '>', '<=', '>='].includes(o.v)) { i++; const b = add(); return R => { const x = a(R), y = b(R); if (x == null || y == null) return null; switch (o.v) { case '=': case '==': return x === y; case '!=': case '<>': return x !== y; case '<': return x < y; case '>': return x > y; case '<=': return x <= y; default: return x >= y; } }; } return a; };
  const add = () => { let a = mul(); for (;;) { const o = pk(); if (o.t !== 'o' || !['+', '-', '||'].includes(o.v)) return a; i++; const l = a, r = mul(); a = R => { const x = l(R), y = r(R); return x == null || y == null ? null : o.v === '||' ? String(x) + String(y) : o.v === '+' ? +x + +y : +x - +y; }; } };
  const mul = () => { let a = prim(); while (isO('*') || isO('/')) { const o = pk().v; i++; const l = a, r = prim(); a = R => (o === '*' ? l(R) * r(R) : Math.trunc(l(R) / r(R))); } return a; };
  let cols = null; const col = (R, n) => { const k = Object.keys(R).find(x => x.toLowerCase() === n.toLowerCase()); return k == null ? sqlE(`no such column: ${n}`) : R[k]; }, chk = n => { if (cols && !cols.some(c => c.toLowerCase() === n.toLowerCase())) sqlE(`no such column: ${n}`); };
  const checks = [];
  const prim = () => { const x = pk();
    if (x.t === 'n' || x.t === 's') { i++; return () => x.v; } if (x.t === 'p') { i++; const k = x.v == null ? np++ : x.v, v = Array.isArray(p) ? p[k] : p instanceof Map ? p.get(k) : undefined; if (v === undefined) thr('ProgrammingError', x.v == null ? `Incorrect number of bindings supplied. The current statement uses ${np}, and there are ${Array.isArray(p) ? p.length : 0} supplied.` : `You did not supply a value for binding parameter :${k}.`); const r = raw(v); return () => (typeof r === 'boolean' ? +r : r); }
    if (eatO('(')) { const a = or(); needO(')'); return a; } if (eatO('-')) { const a = prim(); return R => -a(R); } if (eatK('NULL')) return () => null;
    if (x.t === 'i' && !SK.has(x.v.toUpperCase())) { i++; if (isO('(')) { i++; const f = x.v.toUpperCase(); let star = false, a = null; if (eatO('*')) star = true; else if (!isO(')')) { a = or(); while (eatO(',')) or(); } needO(')'); if (['LOWER', 'UPPER', 'LENGTH', 'ABS'].includes(f)) return R => { const v = a(R); return v == null ? null : f === 'LOWER' ? String(v).toLowerCase() : f === 'UPPER' ? String(v).toUpperCase() : f === 'LENGTH' ? String(v).length : Math.abs(v); }; if (['COUNT', 'SUM', 'MAX', 'MIN'].includes(f)) { const g = () => null; g.agg = [f, star ? null : a]; return g; } sqlE(`no such function: ${x.v}`); } let n = x.v; if (eatO('.')) n = ident(); checks.push(n); return R => col(R, n); }
    return near(); };
  const flush = () => { checks.splice(0).forEach(chk); };
  const table = n => { const k = Object.keys(db.t).find(x => x.toLowerCase() === n.toLowerCase()); return k || sqlE(`no such table: ${n}`); };
  const colsOf = n => (db.c && db.c[n]) || Object.keys(db.t[n][0] || {});
  const select = () => {
    needK('SELECT'); eatK('DISTINCT'); const out = []; const it = [];
    do { if (eatO('*')) it.push('*'); else { const i0 = i, e = or(), i1 = i; let n = eatK('AS') ? ident() : Tk.slice(i0, i1).map(x => x.x || (x.t === 's' ? `'${x.v}'` : x.v)).join(''); it.push([n, e]); } } while (eatO(','));
    let rows = [{}]; if (eatK('FROM')) { const n = table(ident()); if (pk().t === 'i' && !SK.has(up(pk()))) i++; cols = colsOf(n); rows = db.t[n]; } else cols = [];
    let w = null; if (eatK('WHERE')) w = or(); flush(); rows = rows.filter(R => !w || t3(w(R)));
    const head = it.flatMap(x => (x === '*' ? cols : [x[0]])); const ag = it.filter(x => x !== '*' && x[1].agg);
    const proj = R => { const o = {}; it.forEach(x => { if (x === '*') cols.forEach(c => { o[c] = R[c]; }); else o[x[0]] = x[1](R); }); return o; };
    if (ag.length) { const o = {}; it.forEach(x => { if (x === '*' || !x[1].agg) return; const [f, a] = x[1].agg, v = a ? rows.map(a).filter(z => z != null) : rows; o[x[0]] = f === 'COUNT' ? v.length : !v.length ? null : f === 'SUM' ? v.reduce((q, z) => q + z, 0) : f === 'MAX' ? v.reduce((q, z) => (z > q ? z : q)) : v.reduce((q, z) => (z < q ? z : q)); }); return { head, res: [o], src: null }; }
    return { head, res: rows.map(proj), src: rows };
  };
  const stmt = () => {
    if (isK('SELECT')) {
      let a = select(); while (eatK('UNION')) { const all = eatK('ALL'), b = select(); if (b.head.length !== a.head.length) sqlE(`SELECTs to the left and right of UNION${all ? ' ALL' : ''} do not have the same number of result columns`); a = { head: a.head, res: a.res.concat(b.res.map(r => { const o = {}, v = Object.values(r); a.head.forEach((h, k) => { o[h] = v[k]; }); return o; })), src: null }; cols = a.head; }
      if (eatK('ORDER')) { needK('BY'); const ks = []; do { const e = pk(), lit = e.t === 'n' ? e.v : null, f = or(), d = eatK('DESC') ? -1 : (eatK('ASC'), 1); ks.push([lit != null ? R => Object.values(R)[lit - 1] : f, d, lit]); } while (eatO(',')); flush(); const idx = a.res.map((r, k) => [r, a.src ? a.src[k] : r]); idx.sort((x, y) => { for (const [f, d, lit] of ks) { const u = lit != null ? f(x[0]) : f({ ...x[1], ...x[0] }), v = lit != null ? f(y[0]) : f({ ...y[1], ...y[0] }); if (u === v) continue; if (u == null) return -d; if (v == null) return d; return (u < v ? -1 : 1) * d; } return 0; }); a = { head: a.head, res: idx.map(x => x[0]) }; }
      if (eatK('LIMIT')) { const n = or()({}); let off = 0; if (eatK('OFFSET')) off = or()({}); a = { head: a.head, res: n < 0 ? a.res : a.res.slice(off, off + n) }; } return () => ({ rows: a.res, n: -1 });
    }
    if (eatK('INSERT')) { needK('INTO'); const n = table(ident()); let c = colsOf(n); cols = c; if (eatO('(')) { c = [ident()]; while (eatO(',')) c.push(ident()); needO(')'); c.forEach(x => { if (!colsOf(n).includes(x)) sqlE(`table ${n} has no column named ${x}`); }); } needK('VALUES'); const vs = []; do { needO('('); const v = [or()]; while (eatO(',')) v.push(or()); needO(')'); if (v.length !== c.length) sqlE(`${v.length} values for ${c.length} columns`); vs.push(v); } while (eatO(',')); return () => { vs.forEach(v => { const o = {}; colsOf(n).forEach(x => { o[x] = null; }); c.forEach((x, k) => { o[x] = v[k]({}); }); if ('id' in o && o.id == null) o.id = db.t[n].reduce((q, r) => Math.max(q, r.id || 0), 0) + 1; ((db.u || {})[n] || []).forEach(u => { if (db.t[n].some(r => u.every(k => r[k] != null && r[k] === o[k]))) thr('IntegrityError', `UNIQUE constraint failed: ${u.map(k => n + '.' + k).join(', ')}`); }); db.t[n].push(o); }); return { rows: [], n: vs.length }; }; }
    if (eatK('UPDATE')) { const n = table(ident()); cols = colsOf(n); needK('SET'); const s = []; do { const c = ident(); chk(c); needO('='); s.push([c, or()]); } while (eatO(',')); let w = null; if (eatK('WHERE')) w = or(); flush(); return () => { let k = 0; db.t[n].forEach(R => { if (w && !t3(w(R))) return; const v = s.map(([c, f]) => [c, f(R)]); v.forEach(([c, x]) => { R[c] = x; }); k++; }); return { rows: [], n: k }; }; }
    if (eatK('DELETE')) { needK('FROM'); const n = table(ident()); cols = colsOf(n); let w = null; if (eatK('WHERE')) w = or(); flush(); return () => { const b = db.t[n].length; db.t[n] = db.t[n].filter(R => w && !t3(w(R))); return { rows: [], n: b - db.t[n].length }; }; }
    return near();
  };
  if (!Tk.length) return { rows: [], n: -1 };
  const go = stmt(); if (eatO(';') && pk().t !== 'end') thr('ProgrammingError', 'You can only execute one statement at a time.'); if (pk().t !== 'end') near();
  if (Array.isArray(p) && p.length > np) thr('ProgrammingError', `Incorrect number of bindings supplied. The current statement uses ${np}, and there are ${p.length} supplied.`);
  return go();
}
FIL.sql = sqlRun; FIL.T = T; FIL.raw = raw;

// ===================================================================== 5. l'application : modules, requêtes, essais, entrelacements
/* Ce qu'un shell lancerait vraiment : la ligne est découpée comme il le ferait, guillemets compris. */
const shCmds = s => { const out = []; let w = [], cur = null; const endW = () => { if (cur != null) w.push(cur); cur = null; }, endC = () => { endW(); if (w.length) out.push(w); w = []; };
  for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === "'") { const j = s.indexOf("'", i + 1); if (j < 0) return out.concat([['(guillemet non fermé)']]); cur = (cur || '') + s.slice(i + 1, j); i = j; continue; } if (c === '"') { let j = i + 1; while (j < s.length && s[j] !== '"') j++; const b = s.slice(i + 1, j), m = /\$\(([^)]*)\)|`([^`]*)`/.exec(b); if (m) out.push(...shCmds(m[1] || m[2])); cur = (cur || '') + b; i = j; continue; } if (c === '\\') { cur = (cur || '') + (s[++i] || ''); continue; } if (c === '$' && s[i + 1] === '(') { const j = s.indexOf(')', i); out.push(...shCmds(s.slice(i + 2, j < 0 ? undefined : j))); i = j < 0 ? s.length : j; cur = cur || ''; continue; } if (c === '`') { const j = s.indexOf('`', i + 1); out.push(...shCmds(s.slice(i + 1, j < 0 ? undefined : j))); i = j < 0 ? s.length : j; continue; } if (/[;|&\n]/.test(c)) { endC(); continue; } if (/\s/.test(c)) { endW(); continue; } cur = (cur || '') + c; } endC(); return out; };
FIL.shCmds = shCmds;
const obj = (cls, a, x) => Object.assign({ py: 'obj', cls, a }, x), modu = (n, a, x) => Object.assign({ py: 'mod', n, a }, x);
const toPy = (v, l) => (v == null ? null : typeof v === 'string' ? mk(v, l ? [{ l }] : []) : Array.isArray(v) ? v.map(x => toPy(x, l)) : typeof v === 'object' ? new Map(Object.keys(v).map(k => [k, toPy(v[k], l ? `${l}["${k}"]`.replace(/"\]\["/g, '"]["') : null)])) : v);
const toJs = v => { v = raw(v); if (Array.isArray(v)) return v.map(toJs); if (v instanceof Map) { const o = {}; v.forEach((x, k) => { o[k] = toJs(x); }); return o; } if (v instanceof Set) thr('TypeError', 'Object of type set is not JSON serializable'); if (v && typeof v === 'object') thr('TypeError', `Object of type ${tyOf(v)} is not JSON serializable`); return v; };
const HTTPN = { 400: ['Bad Request', 'The browser (or proxy) sent a request that this server could not understand.'], 401: ['Unauthorized', 'The server could not verify that you are authorized to access the URL requested.'], 403: ['Forbidden', "You don't have the permission to access the requested resource. It is either read-protected or not readable by the server."], 404: ['Not Found', 'The requested URL was not found on the server. If you entered the URL manually please check your spelling and try again.'], 405: ['Method Not Allowed', 'The method is not allowed for the requested URL.'], 409: ['Conflict', 'A conflict happened while processing the request.'], 413: ['Request Entity Too Large', 'The data value transmitted exceeds the capacity limit.'], 422: ['Unprocessable Entity', 'The request was well-formed but was unable to be followed due to semantic errors.'], 429: ['Too Many Requests', 'This user has exceeded an allotted request count. Try again later.'], 500: ['Internal Server Error', 'The server encountered an internal error and was unable to complete your request. Either the server is overloaded or there is an error in the application.'] };
FIL.HTTPN = HTTPN;
const page = (c, d) => { const [n, t] = HTTPN[c] || ['Error', '']; return `<!doctype html>\n<html lang=en>\n<title>${c} ${n}</title>\n<h1>${n}</h1>\n<p>${d ? hesc(d) : t}</p>\n`; };
class App {
  constructor(files) { this.files = files; this.routes = []; this.m = {}; }
  src(n) { return this.files[n]; }
  *load(file, cx) {
    if (this.m[file]) return this.m[file]; const env = { v: Object.create(null), up: null }; env.v.__name__ = file.replace(/\.py$/, '').replace(/\//g, '.'); this.m[file] = env;
    const of = cx.file, ol = cx.line, fn = cx.fn; cx.file = file; cx.fn = '<module>'; let b; try { b = pyParse(this.files[file]); } catch (e) { if (e instanceof PySyntax) throw new PyErr(e.kind, e.message, { file, line: e.line, syn: 1 }); throw e; }
    yield* run(b, env, cx); cx.file = of; cx.line = ol; cx.fn = fn; return env;
  }
  *start(cx) { for (const f of Object.keys(this.files).filter(x => /^app\/\w+\.py$/.test(x) && !/__init__|base\.py$/.test(x)).sort()) yield* this.load(f, cx); }
  mod(m, cx) { const M = natives(this, cx)[m]; if (!M) thr('ModuleNotFoundError', `No module named '${m}'`); return M; }
  *from(m, n, cx) {
    if (m[0] === '.' || m === 'app' || m.startsWith('app.')) { const s = m.replace(/^app\.?|^\./, ''); if (s === '') { if (n === 'app') return natives(this, cx).__app; if (this.files[`app/${n}.py`]) { const e = yield* this.load(`app/${n}.py`, cx); return modu('app.' + n, e.v); } } if (s === 'base') { if (n === 'db') return natives(this, cx).__db; } else if (this.files[`app/${s}.py`]) { const e = yield* this.load(`app/${s}.py`, cx); if (n in e.v) return e.v[n]; thr('ImportError', `cannot import name '${n}' from 'app.${s}'`); } thr('ModuleNotFoundError', `No module named 'app.${s || n}'`); }
    const M = natives(this, cx)[m]; if (!M) thr('ModuleNotFoundError', `No module named '${m}'`); if (M.a[n] === undefined) thr('ImportError', `cannot import name '${n}' from '${m}'`); return M.a[n];
  }
}
EXC.ModuleNotFoundError = 'ImportError'; EXC.ImportError = 'Exception'; EXC.SyntaxError = EXC.IndentationError = 'Exception';
/* Bibliothèques fournies à l'interpréteur. cx.app et cx.w changent à chaque requête : les objets lisent toujours le contexte courant. */
function natives(app, cx0) {
  if (app.nat) return app.nat; const N = app.nat = {}; const cur = () => app.cx || cx0;
  const deco = (path, ms) => { const f = a => { app.routes.push({ path, ms, f: a[0] }); return a[0]; }; return f; };
  const reg = {}; ['get', 'post', 'put', 'patch', 'delete'].forEach(m => { reg[m] = a => deco(raw(a[0]), [m.toUpperCase()]); }); reg.route = (a, k) => deco(raw(a[0]), k.methods ? iter(k.methods).map(raw) : ['GET']); reg.config = new Map(); reg.logger = obj('Logger', {});
  N.__app = obj('Flask', reg);
  const cursor = r => { const rows = r.rows.map(rowMap); return obj('sqlite3.Cursor', { fetchone: () => rows.shift() || null, fetchall: () => rows.splice(0), rowcount: r.n, lastrowid: r.id ?? null }); };
  const execute = function* (a, k, cx) {
    const sql = a[0]; if (!isS(sql)) thr('TypeError', `execute() argument 1 must be str, not ${tyOf(sql)}`); const s = raw(sql), p = a[1] === undefined ? [] : a[1] instanceof Set ? [...a[1]] : isS(a[1]) ? [...raw(a[1])] : a[1]; const w = cx.w, at = { file: cx.file, line: cx.line, fn: cx.fn }; cx.sink('sql', sql);
    const wr = !/^\s*SELECT/i.test(s); yield { sql: s, p, wr, at }; const kw = s.trim().replace(/;$/, '').toUpperCase(); let r;
    if (/^BEGIN/.test(kw)) { if (w.lock) thr('OperationalError', 'cannot start a transaction within a transaction'); w.lock = cx.pid; w.save = clone(w.t); r = { rows: [], n: -1 }; } else if (kw === 'COMMIT' || kw === 'END') { if (w.lock !== cx.pid) thr('OperationalError', 'cannot commit - no transaction is active'); w.lock = null; w.save = null; r = { rows: [], n: -1 }; } else if (kw === 'ROLLBACK') { if (w.lock !== cx.pid) thr('OperationalError', 'cannot rollback - no transaction is active'); w.t = w.save; w.lock = null; w.save = null; r = { rows: [], n: -1 }; } else r = sqlRun({ t: w.lock && w.lock !== cx.pid ? w.save : w.t, c: w.c, u: w.u }, s, p);
    if (w.tr) w.tr.push({ p: cx.pid, sql: s, at, r }); if (/^SELECT/i.test(s.trim())) w.reads = (w.reads || 0) + r.rows.length; return cursor(r);
  }; execute.gen = 1;
  N.__db = obj('sqlite3.Connection', { execute, commit: function* () { return null; }, rollback: () => null }); N.__db.a.commit.gen = 1;
  const req = f => ({ getter: () => f(cur()) }); const labelled = (o, l) => new Map(Object.keys(o || {}).map(k => [k, toPy(o[k], `request.${l}["${k}"]`)]));
  N.flask = modu('flask', {
    Flask: () => N.__app, abort: (a, k) => { throw new PyErr('HTTPException', `${a[0]} ${(HTTPN[a[0]] || ['Error'])[0]}`, { code: a[0], desc: k.description ? raw(k.description) : a[1] ? raw(a[1]) : null }); },
    jsonify: (a, k) => obj('Response', { status_code: 200 }, { body: a.length ? (a.length > 1 ? a : a[0]) : new Map(Object.entries(k)), json: 1 }), Response: (a, k) => obj('Response', { status_code: k.status || a[1] || 200 }, { body: a[0], ct: k.mimetype ? raw(k.mimetype) : 'text/html' }), make_response: a => (a[0] && a[0].cls === 'Response' ? a[0] : obj('Response', { status_code: a[1] || 200 }, { body: a[0], json: !isS(a[0]) })),
    request: obj('Request', { args: req(c => labelled(c.req.q, 'args')), form: req(c => labelled(c.req.form, 'form')), json: req(c => (c.req.json === undefined ? thr('HTTPException', '415', { code: 415 }) : toPy(c.req.json, 'request.json'))), get_json: () => { const c = cur(); return c.req.json === undefined ? null : toPy(c.req.json, 'request.json'); }, method: req(c => c.req.m), path: req(c => c.req.path), remote_addr: req(c => c.req.ip || '198.51.100.23'), headers: req(c => obj('Headers', { get: a => { const k = Object.keys(c.req.h || {}).find(x => x.toLowerCase() === raw(a[0]).toLowerCase()); return k ? toPy(c.req.h[k], `request.headers["${k}"]`) : a[1] ?? null; } }, { env_: i => { const k = Object.keys(c.req.h || {}).find(x => x.toLowerCase() === i.toLowerCase()); return k ? toPy(c.req.h[k], `request.headers["${k}"]`) : thr('KeyError', repr(i)); } })) }),
    g: { py: 'obj', cls: '_AppCtxGlobals', get a() { return cur().g; } }, Blueprint: () => N.__app, session: { getter: () => new Map() },
  });
  const escp = a => new T(a[0] instanceof T && a[0].m ? a[0].s : hesc(str(a[0])), deep(a[0]).map(x => ({ ...x, h: 1 })), true);
  N.markupsafe = modu('markupsafe', { escape: escp, Markup: a => new T(a.length ? raw(a[0]) : '', srcs(a[0]), true) }); N.html = modu('html', { escape: a => mk(hesc(str(a[0])).replace(/&#34;/g, '&quot;').replace(/&#39;/g, '&#x27;'), deep(a[0]).map(x => ({ ...x, h: 1 }))) });
  N.functools = modu('functools', { wraps: a => b => (b[0] && b[0].py === 'fn' && a[0] ? Object.assign({}, b[0], { name: a[0].name || b[0].name }) : b[0]) });
  const sh = (v, shell, cx, chk) => { if (shell) { cx.sink('shell', v); const l = shCmds(raw(v)); if (l.some(c => c[0] === '(guillemet non fermé)')) { if (chk) thr('CalledProcessError', `Command ${repr(v)} returned non-zero exit status 2.`); } else l.forEach(c => cx.w.sh.push(c)); } else { if (isS(v)) thr('FileNotFoundError', `[Errno 2] No such file or directory: ${repr(v)}`); const l = iter(v).map((x, i) => (isS(x) ? raw(x) : thr('TypeError', `expected str, bytes or os.PathLike object, not ${tyOf(x)}`))); cx.w.sh.push(l); } return obj('CompletedProcess', { returncode: 0, stdout: '', stderr: '' }); };
  const run_ = (a, k, cx) => sh(a[0], truth(k.shell), cx, truth(k.check)); N.subprocess = modu('subprocess', { run: run_, call: run_, check_call: run_, check_output: run_, Popen: run_, PIPE: -1, DEVNULL: -3, CalledProcessError: BI.CalledProcessError });
  N.os = modu('os', { system: (a, k, cx) => { sh(a[0], true, cx); return 0; }, environ: obj('environ', { get: a => (cur().w.env[raw(a[0])] ?? a[1] ?? null) }, { env_: i => cur().w.env[i] ?? thr('KeyError', repr(i)) }), getenv: a => cur().w.env[raw(a[0])] ?? a[1] ?? null, path: modu('os.path', { join: a => mk(a.map(raw).join('/').replace(/\/+/g, '/'), uni(...a.map(srcs))), basename: a => raw(a[0]).split('/').pop(), exists: () => true }) });
  N.shlex = modu('shlex', { quote: a => mk(/^[\w@%+=:,./-]+$/.test(raw(a[0])) ? raw(a[0]) : `'${raw(a[0]).replace(/'/g, `'"'"'`)}'`, srcs(a[0]).map(x => ({ ...x, q: 1 }))) });
  const rx = (p, k) => { try { return new RegExp(k(raw(p).replace(/\\Z/g, '$').replace(/\\A/g, '^').replace(/\(\?P</g, '(?<')), 'u'); } catch (e) { return new RegExp(k(raw(p))); } }, mt = m => (m ? obj('re.Match', { group: a => m[a.length ? a[0] : 0] ?? null, groups: () => tup(m.slice(1)) }) : null);
  const RE = { fullmatch: a => mt(rx(a[0], p => `^(?:${p})$`).exec(raw(a[1]))), match: a => mt(rx(a[0], p => `^(?:${p})`).exec(raw(a[1]))), search: a => mt(rx(a[0], p => p).exec(raw(a[1]))), sub: a => mk(raw(a[2]).replace(new RegExp(raw(a[0]), 'gu'), raw(a[1])), srcs(a[2])) }; N.re = modu('re', { ...RE, compile: a => obj('re.Pattern', Object.fromEntries(['fullmatch', 'match', 'search'].map(m => [m, b => RE[m]([a[0], b[0]])]))) });
  N.secrets = modu('secrets', { token_urlsafe: () => 'aq3XyV0r8mB2ns6TqkP1', token_hex: () => '9f2c61d07be4a835', compare_digest: a => raw(a[0]) === raw(a[1]), randbelow: a => 7 % a[0], choice: a => iter(a[0])[0] }); N.random = modu('random', { randint: a => a[0] + ((cur().w.rnd = (cur().w.rnd || 0) + 1) * 37) % (a[1] - a[0] + 1), choice: a => iter(a[0])[0], random: () => 0.42 });
  const dig = n => a => obj('HASH', { hexdigest: () => hash(n + raw(a[0]), n === 'md5' ? 32 : 64) }); N.hashlib = modu('hashlib', { md5: dig('md5'), sha1: dig('sha1'), sha256: dig('sha256') }); N.hmac = modu('hmac', { compare_digest: N.secrets.a.compare_digest, new: a => dig('hmac')([mk(str(a[0]) + str(a[1] || ''))]) });
  N.time = modu('time', { sleep: () => null, time: () => cur().w.now, monotonic: () => cur().w.now }); N.threading = modu('threading', { Lock: () => obj('lock', { acquire: () => true, release: () => null }, { enter: function* () { return true; } }) }); N.contextlib = modu('contextlib', {});
  const LG = {}; ['info', 'warning', 'error', 'exception', 'debug', 'critical'].forEach(l => { LG[l] = a => { cur().w.log.push(`[2027-07-05 10:12:03] ${l.toUpperCase()} ${a.length > 1 ? raw(pct(a[0], tup(a.slice(1)))) : str(a[0])}`); return null; }; }); Object.assign(reg.logger.a, LG); N.logging = modu('logging', { getLogger: () => obj('Logger', LG), basicConfig: () => null, INFO: 20, WARNING: 30, ...LG });
  N.json = modu('json', { dumps: a => mk(JSON.stringify(toJs(a[0])), deep(a[0])), loads: a => { try { return toPy(JSON.parse(raw(a[0])), 'json'); } catch (e) { return thr('ValueError', 'Expecting value: line 1 column 1 (char 0)'); } } });
  N.requests = modu('requests', { get: (a, k, cx) => { cx.sink('url', a[0]); cx.w.net.push(raw(a[0])); return obj('Response', { status_code: 200, text: `réponse de ${raw(a[0])}`, json: () => new Map() }); } }); N.sqlite3 = modu('sqlite3', { OperationalError: BI.OperationalError, IntegrityError: BI.IntegrityError, Error: BI.OperationalError, connect: () => N.__db, Row: null });
  N.tampon = modu('tampon', { dessiner: (a, k, cx) => { cx.w.sh.push(['tampon', str(a[0])]); return `<svg data-code="${hesc(str(a[0]))}"></svg>`; } }); N.typing = modu('typing', {}); N.vignette = modu('vignette', { reduire: a => mk(raw(a[0]), []) });
  N.gabarit = modu('gabarit', { remplir: (a, k) => { let s2 = srcs(a[0]); const s = raw(a[0]).replace(/\{(\w+)\}/g, (m, n) => { if (!(n in k)) thr('KeyError', repr(n)); s2 = uni(s2, srcs(k[n])); return str(k[n]); }); return mk(s, s2); }, depuis_texte: a => a[0] });
  /* Paquets tiers : seuls ceux de requirements.txt sont installés, à la version écrite. tampon 3 a changé de vocabulaire. */
  if (app.files['requirements.txt'] != null) { const P = FIL.pins(app.files['requirements.txt']); ['tampon', 'gabarit', 'vignette', 'courriel'].forEach(n => { const p = P.find(x => x.n === n); if (!p) delete N[n]; else if (n === 'tampon' && +p.v.split('.')[0] >= 3) { N.tampon = modu('tampon', { Dessin: () => null }); } }); }
  return N;
}
EXC.FileNotFoundError = 'Exception'; BI.FileNotFoundError = a => new PyErr('FileNotFoundError', a.length ? str(a[0]) : ''); BI.FileNotFoundError.exc = 'FileNotFoundError';
const mkCx = (app, w, pid) => ({ app, w, pid, n: 0, depth: 0, g: {}, file: '', fn: '', line: 0, sinks: [], sink(kind, v) { const l = srcs(v).filter(x => (kind === 'html' ? !x.h : kind === 'shell' ? !x.q : true)); if (l.length) this.sinks.push({ kind, file: this.file, line: this.line, src: [...new Set(l.map(x => x.l))], v: raw(v) }); } });
const mroute = (app, m, path) => { let seen = false; for (const r of app.routes) { const keys = []; const re = new RegExp('^' + r.path.replace(/[.+*]/g, '\\$&').replace(/<(?:(\w+):)?(\w+)>/g, (x, t, n) => { keys.push([n, t]); return t === 'int' ? '(\\d+)' : t === 'path' ? '(.+)' : '([^/]+)'; }) + '$'); const z = re.exec(path); if (!z) continue; seen = true; if (!r.ms.includes(m) && !(m === 'HEAD' && r.ms.includes('GET'))) continue; const kw = {}; keys.forEach(([n, t], i) => { kw[n] = t === 'int' ? +z[i + 1] : mk(z[i + 1], [{ l: `<${n}>` }]); }); return { f: r.f, kw, r }; } return seen ? 405 : 404; };
const tb = (app, e, cx, req) => { const f = e.file || cx.file, l = e.line || cx.line, code = ((app.files[f] || '').split('\n')[l - 1] || '').trim(), ty = ({ OperationalError: 'sqlite3.', IntegrityError: 'sqlite3.', ProgrammingError: 'sqlite3.', CalledProcessError: 'subprocess.' }[e.ty] || '') + e.ty; return `[2027-07-05 10:12:03,114] ERROR in app: ${req ? `Exception on ${req.path} [${req.m}]` : 'Exception'}\nTraceback (most recent call last):\n  File "/home/admin/strapontin/${f}", line ${l}, in ${cx.fn || '<module>'}\n    ${code}\n${ty}: ${e.msg}`; };
/* Une requête complète. Générateur : il s'arrête avant chaque accès à la base, ce qui permet d'entrelacer deux demandes. */
function* handle(w, req, pid) {
  const app = (w.apps[pid] = w.apps[pid] || new App(w.files)), cx = mkCx(app, w, pid); app.cx = cx; cx.req = req; let out;
  const done = o => { if (w.lock === pid) { w.t = w.save; w.lock = null; w.save = null; } return { ...o, sinks: cx.sinks, srv: 'Werkzeug/3.1.3 Python/3.13.5' }; };
  try {
    if (!app.up) { yield* app.start(cx); app.up = true; }
    const M = mroute(app, req.m, req.path); if (typeof M === 'number') return done({ status: M, body: page(M), ct: 'text/html' });
    let v = yield* callF(M.f, [], M.kw, cx), st = 200, hd = {}; if (Array.isArray(v) && v.tup) { if (typeof raw(v[1]) === 'number') st = v[1]; if (v[2]) hd = toJs(v[2]); v = v[0]; }
    if (v && v.cls === 'Response') { if (st === 200) st = v.a.status_code; if (v.json) { const j = toJs(v.body); out = { status: st, json: j, body: JSON.stringify(j) + '\n', ct: 'application/json' }; } else { if (/html/.test(v.ct)) { const at = SEEN.get(v.body) || {}; cx.file = at.file || cx.file; cx.line = at.line || cx.line; cx.sink('html', v.body); } out = { status: st, body: str(v.body), ct: v.ct }; } }
    else if (isS(v)) { const at = v instanceof T && SEEN.get(v); if (at) { cx.file = at.file; cx.line = at.line; } cx.sink('html', v); out = { status: st, body: raw(v), ct: 'text/html; charset=utf-8' }; }
    else if (v instanceof Map || Array.isArray(v)) { const j = toJs(v); out = { status: st, json: j, body: JSON.stringify(j) + '\n', ct: 'application/json' }; }
    else thr('TypeError', `The view function for '${M.f.name}' did not return a valid response. The function either returned None or ended without a return statement.`);
    out.headers = hd;
  } catch (e) { if (!(e instanceof PyErr)) throw e; if (e.ty === 'HTTPException') out = { status: e.code, body: page(e.code, e.desc), ct: 'text/html; charset=utf-8' }; else { const t = tb(app, e, cx, req); w.log.push(t); out = { status: 500, body: page(500), ct: 'text/html; charset=utf-8', trace: t, down: !app.up }; } }
  return done(out);
}
const appFiles = files => Object.fromEntries(Object.keys(files).filter(k => /^app\/\w+\.py$|^requirements\.txt$/.test(k)).map(k => [k, files[k]]));
FIL.world = (files, data) => ({ files: appFiles(files), t: clone(data.t), c: data.c, u: data.u, apps: {}, sh: [], log: [], out: [], net: [], opened: [], env: { ...(data.env || {}) }, lock: null, save: null, now: 1814781600 });
const parseReq = (m, url, o = {}) => { const [p, q] = String(url).split('?'), Q = { ...(o.q || {}) }; (q || '').split('&').filter(Boolean).forEach(x => { const [k, ...v] = x.split('='); const d = s => { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch (e) { return s; } }; Q[d(k)] = d(v.join('=')); }); let path = p; try { path = decodeURIComponent(p); } catch (e) { /* tel quel */ } return { m, path, q: Q, h: o.h || {}, json: o.json, form: o.form, ip: o.ip }; };
FIL.req = parseReq;
const drive = g => { let r = g.next(); while (!r.done) r = g.next(); return r.value; };
FIL.call = (w, m, url, o) => { const r = drive(handle(w, parseReq(m, url, o), 'p1')); if (w.sinks) w.sinks.push(...r.sinks); return r; };
/* Deux demandes, une base : suivre un ordre donné ('ABAB…'). Chaque lettre exécute UN accès à la base, puis tout ce qui suit jusqu'au prochain. */
FIL.interleave = (files, data, reqs, sched) => {
  const w = FIL.world(files, data); w.tr = []; const P = 'AB'.split('').slice(0, reqs.length).map((id, i) => { const g = handle(w, parseReq(...reqs[i]), id); const r = g.next(); return { id, g, nx: r.done ? null : r.value, res: r.done ? r.value : null }; });
  const canGo = p => p.nx && !(w.lock && w.lock !== p.id && p.nx.wr); const steps = [];
  for (const c of sched) { const p = P.find(x => x.id === c); if (!p || !canGo(p)) { steps.push({ p: c, wait: !!(p && p.nx), end: !!(p && !p.nx) }); continue; } const op = p.nx, k = w.tr.length; w.apps[p.id].cx = w.apps[p.id].cx; const r = p.g.next(); if (r.done) { p.nx = null; p.res = r.value; } else p.nx = r.value; steps.push({ p: c, sql: op.sql, at: op.at, r: (w.tr[k] || {}).r || null, res: r.done ? r.value : null, t: clone(w.t) }); }
  return { w, steps, P: P.map(p => ({ id: p.id, nx: p.nx, res: p.res, can: canGo(p) })), over: P.every(p => !p.nx) };
};
const cacheR = new Map(), fsig = f => { const a = appFiles(f); return hash(Object.keys(a).sort().map(k => k + a[k]).join('\u0001'), 16); };
/* Tous les ordres possibles. bad(world, [resA, resB]) dit si la fin est fautive. */
FIL.orders = (files, data, reqs, key) => {
  const k = fsig(files) + '|' + key; if (cacheR.has(k)) return cacheR.get(k); const out = []; let guard = 0;
  const go = s => { if (++guard > 4000) return; const r = FIL.interleave(files, data, reqs, s); if (r.over) { out.push({ s, t: r.w.t, res: r.P.map(p => p.res), log: r.w.log }); return; } const l = r.P.filter(p => p.can); if (!l.length || s.length > 22) { out.push({ s, t: r.w.t, res: r.P.map(p => p.res), stuck: true }); return; } l.forEach(p => go(s + p.id)); };
  go(''); if (cacheR.size > 60) cacheR.clear(); cacheR.set(k, out); return out;
};
/* pytest : chaque essai a son monde neuf. */
FIL.tests = (files, data, only) => {
  const res = [], T_ = Object.keys(files).filter(k => /^tests\/test_\w+\.py$/.test(k) && (!only || only.includes(k))).sort();
  T_.forEach(f => {
    let b; try { b = pyParse(files[f]); } catch (e) { if (!(e instanceof PySyntax)) throw e; res.push({ f, n: '', err: `${e.kind}: ${e.message}`, line: e.line, coll: 1 }); return; }
    b.filter(s => s.k === 'def' && /^test_/.test(s.n)).forEach(d => {
      const w = FIL.world(files, data); w.sinks = []; const app = new App({ ...w.files, [f]: files[f] }), cx = mkCx(app, w, 'p1'); cx.req = {};
      const cl = {}; ['get', 'post', 'put', 'patch', 'delete'].forEach(m => { cl[m] = (a, k) => { const r = FIL.call(w, m.toUpperCase(), raw(a[0]), { q: k.query_string ? Object.fromEntries(Object.entries(toJs(k.query_string)).map(([x, y]) => [x, String(y)])) : {}, h: k.headers ? toJs(k.headers) : {}, json: k.json === undefined ? undefined : toJs(k.json), form: k.data ? toJs(k.data) : undefined }); return obj('TestResponse', { status_code: r.status, text: r.body, json: r.json === undefined ? null : toPy(r.json), get_json: () => toPy(r.json ?? null), data: r.body, headers: toPy(r.headers || {}) }); }; });
      const fx = { client: obj('FlaskClient', cl), db: natives(app, cx).__db, commandes: { py: 'obj', cls: 'list', a: { liste: () => toPy(w.sh) } } }; const one = { f, n: d.n, line: d.line };
      try { app.cx = cx; const env = drive(app.load(f, cx)); const F = env.v[d.n]; const args = d.p.map(p => { if (!fx[p.n]) thr('fixture', `fixture '${p.n}' not found`); return fx[p.n]; }); drive(callF(F, args, {}, cx)); one.ok = true; } catch (e) { if (!(e instanceof PyErr)) throw e; one.err = `${e.ty}${e.msg ? ': ' + e.msg : ''}`; one.line = e.line || cx.line; }
      one.sinks = w.sinks; one.trace = w.log.slice(-1)[0]; res.push(one);
    });
  });
  return res;
};
FIL.boot = (files, data) => { const w = FIL.world(files, data), r = drive(handle(w, parseReq('GET', '/__demarrage'), 'p1')); return r.down ? r.trace : null; };

// ===================================================================== 6. quatre façons de regarder le même programme
/* SAST : le code, sans l'exécuter. Suit les données venues de l'extérieur dans chaque fonction ; ne comprend ni une liste blanche, ni une règle métier. */
FIL.sast = files => {
  const out = [], add = (r, f, line, t, conf) => { if (!out.some(x => x.r === r && x.f === f && x.line === line)) out.push({ r, f, line, t, conf }); };
  Object.keys(files).filter(k => /\.py$/.test(k) && !/^tests\/|base\.py$/.test(k)).sort().forEach(f => {
    let b; try { b = pyParse(files[f]); } catch (e) { add('syntaxe', f, e.line, `Fichier illisible : ${e.message}`, 'haute'); return; }
    const dyn = e => e && ((e.k === 'fstr' && e.p.some(p => typeof p !== 'string')) || (e.k === 'bin' && (dynS(e.a) || dynS(e.b)) && (e.o === '%' || !(e.a.k === 'lit' && e.b.k === 'lit'))) || (e.k === 'call' && e.f.k === 'attr' && e.f.n === 'format')), dynS = e => e && (e.k === 'fstr' || (e.k === 'lit' && typeof e.v === 'string') || (e.k === 'bin' && (dynS(e.a) || dynS(e.b))));
    const nameOf = e => (e.k === 'name' ? e.n : e.k === 'attr' ? nameOf(e.a) + '.' + e.n : e.k === 'call' ? nameOf(e.f) : '');
    const taint = (e, V) => { if (!e || typeof e !== 'object') return null; switch (e.k) {
      case 'name': return V[e.n] || null; case 'lit': return null; case 'cmp': case 'not': return null;
      case 'attr': { const n = nameOf(e); return /^request\.(args|json|form|headers)/.test(n) ? { ext: 1 } : taint(e.a, V); } case 'idx': case 'slice': return taint(e.a, V);
      case 'call': { const n = nameOf(e.f); if (/^request\.(args|json|form|headers|get_json)/.test(n)) return e.kw.some(([k, v]) => k === 'type' && v.n === 'int') ? null : { ext: 1 }; if (/^(int|float|len|bool|round|sum)$/.test(n)) return null; const a = e.args.map(x => taint(x, V)).concat(e.kw.map(x => taint(x[1], V))).filter(Boolean)[0]; if (/^(escape|html\.escape|markupsafe\.escape)$/.test(n)) return a && { ...a, h: 1 }; if (/^(shlex\.)?quote$/.test(n)) return a && { ...a, q: 1 }; if (/^db\.execute/.test(n) || /fetch(one|all)$/.test(n)) return { ext: 1, base: 1 }; return a || (e.f.k === 'attr' ? taint(e.f.a, V) : null); }
      default: { let r = null; const see = x => { if (!r && x) r = taint(x, V); }; if (e.k === 'fstr') { const l = e.p.filter(p => typeof p !== 'string').map(p => taint(p.e, V)).filter(Boolean); return l.find(x => !x.h) || l[0] || null; } if (e.k === 'comp') { const W = { ...V }; bind(e.v, taint(e.it, V), W); return taint(e.e, W); } if (e.k === 'bin' || e.k === 'or' || e.k === 'and') { const l = [taint(e.a, V), taint(e.b, V)].filter(Boolean); return l.find(x => !x.h) || l[0] || null; } if (e.k === 'tern') { see(e.a); see(e.b); return r; } if (e.k === 'dict') { e.l.forEach(x => see(x[1])); return r; } (e.l || []).forEach(see); return r; } } };
    const bind = (t, v, V) => { if (t.k === 'name') { if (v) V[t.n] = v; else delete V[t.n]; } else if (t.l) t.l.forEach(x => bind(x, v, V)); };
    const calls = (e, V, D, view) => { if (!e || typeof e !== 'object') return; if (Array.isArray(e)) { e.forEach(x => calls(x, V, D, view)); return; }
      if (e.k === 'call') { const n = nameOf(e.f), a0 = e.args[0]; const kw = Object.fromEntries(e.kw.filter(x => x[0]));
        if (/\bexecute(many)?$/.test(n) && a0) { const d = dyn(a0) || (a0.k === 'name' && D[a0.n]); if (d) add('sql', f, e.line, 'Requête SQL fabriquée en collant du texte', taint(a0, V) ? 'haute' : 'moyenne'); }
        if ((/^subprocess\./.test(n) && kw.shell && kw.shell.v === true) || n === 'os.system') add('shell', f, e.line, 'Commande confiée à un shell', taint(a0, V) && !taint(a0, V).q ? 'haute' : 'moyenne');
        if (n === 'open' && taint(a0, V)) add('chemin', f, e.line, 'Chemin de fichier choisi de l\'extérieur', 'moyenne'); if (/^requests\.(get|post)$/.test(n) && taint(a0, V)) add('url', f, e.line, 'Adresse appelée choisie de l\'extérieur', 'moyenne');
        if (/^random\.(randint|choice|random)$/.test(n)) add('hasard', f, e.line, 'Hasard prévisible (module random)', 'haute'); if (/^hashlib\.(md5|sha1)$/.test(n)) add('hachage', f, e.line, `Empreinte affaiblie (${n.split('.')[1].toUpperCase()})`, 'haute'); if (n === 'app.run' && kw.debug && kw.debug.v === true) add('debug', f, e.line, 'Mode de mise au point activé', 'haute'); }
      Object.keys(e).forEach(k => { if (k !== 'line' && typeof e[k] === 'object') calls(e[k], V, D, view); }); };
    const walk = (b, V, D, view) => b.forEach(s => {
      if (s.k === 'def') { const V2 = {}, vw = s.deco.some(d => /^app\./.test(nameOf(d.e))); if (vw) { const pth = (s.deco.map(d => d.e.args && d.e.args[0] && d.e.args[0].v).find(Boolean)) || ''; s.p.forEach(p => { if (!pth.includes(`<int:${p.n}>`)) V2[p.n] = { ext: 1 }; }); } walk(s.b, V2, {}, vw); return; }
      if (s.k === 'set') { calls(s.e, V, D, view); const t = taint(s.e, V); s.t.forEach(x => { bind(x, t, V); if (x.k === 'name') { if (dyn(s.e)) D[x.n] = 1; else delete D[x.n]; if (/(^|_)(cle|secret|jeton|motdepasse|mot_de_passe|password|token)(_|$)/i.test(x.n) && s.e.k === 'lit' && typeof s.e.v === 'string' && s.e.v.length > 5) add('secret', f, s.line, 'Secret écrit dans le code', 'moyenne'); } }); return; }
      if (s.k === 'aug') { calls(s.e, V, D, view); if (s.t.k === 'name') { const t = taint(s.e, V); if (t && (!V[s.t.n] || V[s.t.n].h)) V[s.t.n] = t; if (dyn(s.e) || dynS(s.e)) D[s.t.n] = 1; } return; }
      if (s.k === 'for') { calls(s.it, V, D, view); bind(s.v, taint(s.it, V), V); walk(s.b, V, D, view); return; }
      if (s.k === 'ret') { calls(s.e, V, D, view); const e = s.e && s.e.k === 'tup' ? s.e.l[0] : s.e, t = taint(e, V); if (view && t && !t.h && e && (dynS(e) || (e.k === 'name' && D[e.n]) || (e.k === 'call' && nameOf(e.f) === 'Response'))) add('html', f, s.line, 'Texte extérieur renvoyé dans une page, non neutralisé', t.base ? 'moyenne' : 'haute'); return; }
      if (s.k === 'if') { calls(s.c, V, D, view); walk(s.b, V, D, view); walk(s.e, V, D, view); return; } if (s.k === 'while' || s.k === 'with') { calls(s.c || s.e, V, D, view); walk(s.b, V, D, view); return; }
      if (s.k === 'try') { walk(s.b, V, D, view); s.h.forEach(h => { if (h.b.length === 1 && h.b[0].k === 'pass') add('muet', f, h.line, 'Erreur avalée sans trace', 'moyenne'); walk(h.b, V, D, view); }); if (s.f) walk(s.f, V, D, view); return; }
      if (s.k === 'ex' || s.k === 'raise') calls(s.e, V, D, view); });
    walk(b, {}, {}, false);
  });
  return out;
};
/* DAST : l'application en marche, vue de l'extérieur. points = [[méthode, chemin, { q | form | json }]] ; aucun nom de fichier, aucun numéro de ligne. */
FIL.dast = (files, data, points, hdr) => {
  const out = [], add = (r, u, t, how) => { if (!out.some(x => x.r === r && x.u === u)) out.push({ r, u, t, how }); }; if (FIL.boot(files, data)) return [{ r: 'arret', u: '/', t: 'L\'application ne répond pas', how: 'aucune' }];
  points.forEach(([m, u, o]) => { const u0 = `${m} ${u}`; const kind = ['q', 'form', 'json'].find(k => o && o[k]); const w0 = FIL.world(files, data), ref = FIL.call(w0, m, u, { ...o, h: hdr }); if (!kind) return;
    Object.keys(o[kind]).forEach(k => { if (typeof o[kind][k] !== 'string') return; const send = v => { const w = FIL.world(files, data); const r = FIL.call(w, m, u, { ...o, h: hdr, [kind]: { ...o[kind], [k]: v } }); return { r, w }; };
      const id = `${u0}, champ « ${k} »`, q = send("x'"), t = send("zzz' OR '1'='1"), z = send('zzz'); const cnt = r => (Array.isArray(r.json) ? r.json.length : 0);
      if (q.r.status === 500 && send('x').r.status !== 500 && /OperationalError|sqlite3/.test(q.r.trace || '')) add('sql', id, 'Une apostrophe provoque une erreur de la base', "x'"); else if (cnt(t.r) > cnt(z.r)) add('sql', id, 'La condition ajoutée est obéie', "zzz' OR '1'='1");
      if (/json/.test(ref.ct || '') === false || m === 'POST') { const p = '<img src=x onerror=alert(7)>', y = send(p); if (/html/.test(y.r.ct || '') && y.r.body.includes(p)) add('html', id, 'La page renvoie la balise telle quelle', p); if (m === 'POST') points.filter(x => x[0] === 'GET').forEach(g => { const g1 = FIL.call(y.w, 'GET', g[1], { ...g[2], h: hdr }); if (/html/.test(g1.ct || '') && g1.body.includes(p)) add('html', id, `La balise reparaît dans ${g[1]}`, p); }); }
      if (["; sleep 7", "'; sleep 7; '", '$(sleep 7)'].some(p => send('x' + p).w.sh.some(c => c[0] === 'sleep'))) add('shell', id, 'La réponse arrive sept secondes plus tard', '; sleep 7'); });
  });
  if (points.length) add('entete', 'toutes les pages', 'Le serveur annonce son nom et sa version', 'lecture des en-têtes'); return out;
};
/* IAST : un capteur dans l'application pendant les essais. Ne voit que les lignes que les essais traversent. */
FIL.iast = (files, data, only) => { const R = FIL.tests(files, data, only), out = []; R.forEach(t => (t.sinks || []).forEach(s => { if (['sql', 'shell', 'html', 'path', 'url'].includes(s.kind) && !(s.kind === 'sql' && s.src.every(x => x === 'base de données')) && !out.some(x => x.r === s.kind && x.f === s.file && x.line === s.line)) out.push({ r: s.kind, f: s.file, line: s.line, src: s.src, n: t.n }); })); return { out, run: R.length, ok: R.filter(t => t.ok).length }; };
FIL.pins = txt => String(txt || '').split('\n').map(l => l.replace(/\s*\\$/, '').trim()).filter(l => l && !/^(#|--)/.test(l)).map(l => { const m = /^([A-Za-z0-9_.-]+)(?:\[[^\]]*\])?\s*(==|>=|~=|<=|<|>)?\s*([\w.]+)?/.exec(l); return m ? { n: m[1].toLowerCase(), op: m[2] || '', v: m[3] || '' } : null; }).filter(Boolean);
const vcmp = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; };
FIL.vcmp = vcmp;
/* Paquets et avis inventés pour l'exercice. v : versions publiées ; r : dépendances. */
FIL.PKG = {
  flask: { v: ['3.0.3', '3.1.3'], up: ['2024-04-07', '2026-02-19'], s: 'A simple framework for building complex web applications.', a: 'Pallets', d: '2010-04-16', r: [] }, markupsafe: { v: ['3.0.2'], up: ['2024-10-18'], s: 'Safely add untrusted strings to HTML/XML markup.', a: 'Pallets', d: '2010-06-23', r: [] },
  tampon: { v: ['2.3.0', '2.3.2', '3.0.0'], up: ['2026-11-04', '2027-07-08', '2027-06-15'], s: 'Dessine des codes à deux dimensions.', a: 'Atelier Tampon', d: '2019-03-11', r: ['encrage'] }, encrage: { v: ['1.4.0', '1.4.3'], up: ['2026-11-04', '2027-07-08'], s: 'Encodage des couleurs pour tampon.', a: 'Atelier Tampon', d: '2019-03-11', r: [], by: { tampon: '1.4.0' } },
  courriel: { v: ['5.1.0', '5.1.4'], up: ['2026-03-02', '2027-01-19'], s: 'Envoi de courriels.', a: 'Collectif Courriel', d: '2016-09-02', r: ['gabarit'] }, gabarit: { v: ['0.9.1', '0.9.6'], up: ['2026-03-02', '2027-07-05'], s: 'Gabarits de texte.', a: 'Collectif Courriel', d: '2016-09-02', r: [] },
  vignette: { v: ['7.0.1', '7.0.2'], up: ['2026-10-12', '2027-07-03'], s: 'Réduction d\'images.', a: 'Projet Vignette', d: '2014-01-20', r: [] }, calendrier: { v: ['1.2.0'], s: 'Dates de matchs.', a: 'Aurora', d: '2027-01-12', r: [], priv: 1 }, calendriers: { v: ['9.9.0'], up: ['2027-07-01'], s: 'Dates.', a: 'jdoe8841', d: '2027-07-01', r: [], post: 1 },
};
FIL.ADV = [
  { n: 'tampon', lt: '2.3.2', id: 'PYSEC-2027-9001', t: 'Un texte trop long fait écrire un fichier hors du dossier prévu.', fn: 'dessiner' }, { n: 'encrage', lt: '1.4.3', id: 'PYSEC-2027-9007', t: 'Une couleur mal formée bloque le programme pendant plusieurs minutes.', fn: 'melanger' },
  { n: 'gabarit', lt: '0.9.6', id: 'PYSEC-2027-9004', t: 'Un gabarit choisi par l\'utilisateur exécute du code.', fn: 'depuis_texte' }, { n: 'vignette', lt: '7.0.2', id: 'PYSEC-2027-9011', t: 'Une image piégée exécute du code. Exploitée depuis le 2 juillet.', fn: 'reduire' },
];
FIL.sca = pins => pins.flatMap(p => FIL.ADV.filter(a => a.n === p.n && vcmp(p.v, a.lt) < 0).map(a => ({ ...a, v: p.v, fix: a.lt })));

// ===================================================================== 7. la mémoire d'un lecteur de badges
/* Pile simplifiée : nom[16] | autorise (4) | cadre (8) | retour (8). Une copie écrit la chaîne puis un zéro. */
FIL.MEM = { size: 36, zones: [['nom', 0, 16], ['autorise', 16, 20], ['cadre', 20, 28], ['retour', 28, 36]] };
FIL.COPY = {
  strcpy: ['strcpy(nom, recu)', 'Copie jusqu\'au zéro final, sans connaître la taille de l\'arrivée.'], strncpy: ['strncpy(nom, recu, sizeof nom)', 'Copie seize octets au plus. N\'ajoute pas de zéro si le texte est trop long.'],
  snprintf: ['snprintf(nom, sizeof nom, "%s", recu)', 'Copie quinze octets au plus, et ajoute toujours le zéro. Le reste est coupé.'], refus: ['if (strlen(recu) >= sizeof nom) return REFUS;', 'Mesure d\'abord. Trop long : on refuse et on le note.'],
};
FIL.memRun = (txt, copy, canary) => {
  const known = FIL.BADGES, cells = Array.from({ length: 36 }, (_, i) => (i < 16 ? null : i < 20 ? 0 : 'x')), n = txt.length; let wrote = 0, refused = false, rd = null;
  const put = (i, c) => { if (i < 36) cells[i] = c; wrote = Math.max(wrote, i + 1); };
  if (copy === 'refus' && n >= 16) refused = true; else if (copy === 'strcpy' || copy === 'refus') { [...txt].forEach((c, i) => put(i, c)); put(n, 0); } else if (copy === 'strncpy') { for (let i = 0; i < 16; i++) put(i, i < n ? txt[i] : 0); } else { [...txt.slice(0, 15)].forEach((c, i) => put(i, c)); put(Math.min(n, 15), 0); }
  let name = ''; if (!refused) { let i = 0; while (i < 36 && cells[i] !== 0 && cells[i] != null) { name += cells[i] === 'x' ? '·' : cells[i]; i++; } rd = i; }
  let auto = !refused && cells.slice(16, 20).some(c => c !== 0); const over = wrote > 16, byKnown = !refused && known.includes(name); if (byKnown) auto = true;
  const broke = wrote > 20, stop = canary && over; const crash = broke || stop;
  return { cells, wrote, refused, name, read: rd, over, auto, by: byKnown, canary: stop, crash, open: auto && !stop, leak: rd > 16 && !over };
};
FIL.BADGES = ['CARON-LINA', 'LAMBERT-THEO', 'ROCHE-MAXIME-01', 'GIRARD-SARAH'];

// ===================================================================== 8. Strapontin : fichiers et données de chaque dossier
const R_ = String.raw;
const F0 = {
  'README.md': R_`# Strapontin

Échange de places entre abonnés d'Aurora.

    flask --app app run        lance l'application (http://127.0.0.1:5000)
    pytest                     lance les essais

La base est en validation immédiate : chaque requête est enregistrée aussitôt.
Pour grouper : db.execute("BEGIN IMMEDIATE") puis db.execute("COMMIT").
`,
  'app/__init__.py': R_`from flask import Flask

app = Flask(__name__)
`,
  'app/base.py': R_`"""Accès à la base. Fourni par l'atelier : ne pas modifier."""
import sqlite3
from flask import g


def _connexion():
    if "base" not in g:
        g.base = sqlite3.connect("strapontin.db", isolation_level=None)
        g.base.row_factory = sqlite3.Row
    return g.base


class _Base:
    def execute(self, requete, valeurs=()):
        return _connexion().execute(requete, valeurs)


db = _Base()
`,
  'app/garde.py': R_`"""Qui parle, et a-t-il le droit ?"""
from functools import wraps
from flask import request, g, abort
from .base import db


def connecte(vue):
    """Exige un jeton de session valide. Remplit g.abonne et g.role."""
    @wraps(vue)
    def enveloppe(*args, **kwargs):
        jeton = request.headers.get("Authorization", "").removeprefix("Bearer ")
        session = db.execute("SELECT abonne, role FROM sessions WHERE jeton = ?", (jeton,)).fetchone()
        if session is None:
            abort(401)
        g.abonne = session["abonne"]
        g.role = session["role"]
        return vue(*args, **kwargs)
    return enveloppe


def role_requis(role):
    """À placer sous @connecte : refuse tout autre rôle."""
    def decorateur(vue):
        @wraps(vue)
        def enveloppe(*args, **kwargs):
            if g.role != role:
                abort(403)
            return vue(*args, **kwargs)
        return enveloppe
    return decorateur
`,
};
const RECH = R_`"""Recherche d'un abonné, pour les guichets."""
from flask import request, jsonify
from . import app
from .base import db


@app.get("/recherche")
def recherche():
    nom = request.args.get("q", "")
    sql = f"SELECT id, nom, tribune FROM abonnes WHERE nom LIKE '%{nom}%' ORDER BY nom"
    lignes = db.execute(sql).fetchall()
    return jsonify([dict(ligne) for ligne in lignes])
`;
const AVIS = R_`"""La vue depuis une place : avis laissés par les abonnés."""
from flask import request
from . import app
from .base import db


@app.post("/avis/<int:place>")
def ajouter(place):
    auteur = request.form.get("auteur", "Anonyme")
    texte = request.form.get("texte", "")
    db.execute("INSERT INTO avis (place, auteur, texte) VALUES (?, ?, ?)", (place, auteur, texte))
    return "Merci !", 201


@app.get("/avis/<int:place>")
def lire(place):
    lignes = db.execute("SELECT auteur, texte FROM avis WHERE place = ? ORDER BY id", (place,)).fetchall()
    page = "<h1>La vue depuis cette place</h1>\n<ul>\n"
    for avis in lignes:
        page += f"<li><b>{avis['auteur']}</b> : {avis['texte']}</li>\n"
    return page + "</ul>\n"
`;
const BILL = R_`"""Billet d'entrée : dessine le code à présenter au portique."""
import subprocess
from flask import request, jsonify
from . import app


@app.post("/billet/<int:numero>")
def billet(numero):
    nom = request.form.get("nom", "")
    subprocess.run(f"qrencode -o /srv/billets/{numero}.png 'AURORA {numero} {nom}'", shell=True, check=True)
    return jsonify(fichier=f"{numero}.png")
`;
const CAGN = R_`"""La cagnotte : l'argent des places revendues."""
from flask import request, jsonify, g, abort
from . import app
from .base import db
from .garde import connecte


@app.post("/api/cagnotte/retrait")
@connecte
def retrait():
    montant = int(request.json["montant"])
    if montant <= 0:
        abort(400)
    solde = db.execute("SELECT cagnotte FROM abonnes WHERE id = ?", (g.abonne,)).fetchone()["cagnotte"]
    if montant > solde:
        abort(409, description="Solde insuffisant")
    db.execute("UPDATE abonnes SET cagnotte = ? WHERE id = ?", (solde - montant, g.abonne))
    db.execute("INSERT INTO virements (abonne, montant) VALUES (?, ?)", (g.abonne, montant))
    return jsonify(ok=True)
`;
const cut2 = (s, a, b) => { if (!s.includes(a)) throw Error('modèle : ' + a); return s.replace(a, () => b); };
const LIRE = `    solde = db.execute("SELECT cagnotte FROM abonnes WHERE id = ?", (g.abonne,)).fetchone()["cagnotte"]\n    if montant > solde:\n        abort(409, description="Solde insuffisant")\n`, ECRI = `    db.execute("UPDATE abonnes SET cagnotte = ? WHERE id = ?", (solde - montant, g.abonne))\n`;
/* Six corrections proposées pour le retrait : du vrai code, rejoué dans tous les ordres possibles. */
FIL.CFIX = {
  actuel: ['Code actuel', 'Lire le solde, comparer, écrire le nouveau solde.', CAGN],
  bouton: ['Griser le bouton après le premier appui', 'Le téléphone n\'envoie plus deux demandes de suite. Le serveur ne change pas.', CAGN],
  verrou: ['Un verrou dans le programme', 'threading.Lock : une seule demande à la fois entre dans la fonction.', cut2(cut2(CAGN, 'from flask import request', 'import threading\nfrom flask import request'), LIRE + ECRI, '    with VERROU:\n' + (LIRE + ECRI).replace(/^(?=.)/gm, '    ')).replace('from .garde import connecte\n', 'from .garde import connecte\n\nVERROU = threading.Lock()\n')],
  relire: ['Relire le solde juste avant d\'écrire', 'Une seconde vérification, au dernier moment.', cut2(CAGN, ECRI, LIRE + ECRI)],
  apres: ['Écrire, relire, et annuler si le solde est négatif', 'On soustrait d\'abord. Si le résultat est sous zéro, on rend l\'argent et on refuse.', cut2(CAGN, LIRE + ECRI, `    db.execute("UPDATE abonnes SET cagnotte = cagnotte - ? WHERE id = ?", (montant, g.abonne))\n    solde = db.execute("SELECT cagnotte FROM abonnes WHERE id = ?", (g.abonne,)).fetchone()["cagnotte"]\n    if solde < 0:\n        db.execute("UPDATE abonnes SET cagnotte = cagnotte + ? WHERE id = ?", (montant, g.abonne))\n        abort(409, description="Solde insuffisant")\n`)],
  cond: ['Une seule requête, qui vérifie en écrivant', 'UPDATE … WHERE cagnotte >= montant, puis compter les lignes modifiées.', cut2(CAGN, LIRE + ECRI, `    fait = db.execute("UPDATE abonnes SET cagnotte = cagnotte - ? WHERE id = ? AND cagnotte >= ?", (montant, g.abonne, montant))\n    if fait.rowcount == 0:\n        abort(409, description="Solde insuffisant")\n`)],
  trans: ['Une transaction qui réserve l\'écriture', 'BEGIN IMMEDIATE avant de lire, COMMIT après avoir écrit.', cut2(cut2(CAGN, LIRE, `    db.execute("BEGIN IMMEDIATE")\n` + LIRE), `(g.abonne, montant))\n    return`, `(g.abonne, montant))\n    db.execute("COMMIT")\n    return`)],
};
const TEST0 = R_`"""Essais de base : ce que l'application fait tous les jours."""


def test_recherche(client):
    reponse = client.get("/recherche", query_string={"q": "Caron"})
    assert reponse.status_code == 200
    assert [a["nom"] for a in reponse.json] == ["Lina Caron"]


def test_avis(client):
    client.post("/avis/22", data={"auteur": "Noam", "texte": "Très bonne vue."})
    assert "Très bonne vue." in client.get("/avis/22").text


def test_billet(client):
    reponse = client.post("/billet/14", data={"nom": "Lina Caron"})
    assert reponse.json["fichier"] == "14.png"
`;
const API = R_`"""API de Strapontin, version 1. Le contrat est dans docs/contrat-api.md."""
from flask import request, jsonify, g, abort
from . import app
from .base import db
from .garde import connecte, role_requis


@app.get("/api/places/<int:numero>")
@connecte
def place(numero):
    ligne = db.execute("SELECT * FROM places WHERE id = ?", (numero,)).fetchone()
    if ligne is None:
        abort(404)
    return jsonify(dict(ligne))


@app.patch("/api/profil")
@connecte
def profil():
    for champ, valeur in request.json.items():
        db.execute(f"UPDATE abonnes SET {champ} = ? WHERE id = ?", (valeur, g.abonne))
    return jsonify(ok=True)


@app.post("/api/guichet/places/<int:numero>/liberer")
@connecte
def liberer(numero):
    db.execute("UPDATE places SET etat = 'libre', abonne = NULL WHERE id = ?", (numero,))
    return jsonify(ok=True)


@app.get("/api/annuaire")
@connecte
def annuaire():
    limite = request.args.get("limite", 20, type=int)
    lignes = db.execute("SELECT * FROM abonnes ORDER BY id LIMIT ?", (limite,)).fetchall()
    return jsonify([dict(ligne) for ligne in lignes])


@app.get("/api/v0/places/<int:numero>")
def place_v0(numero):
    """Ancienne version, gardée pour le prototype de l'an dernier."""
    ligne = db.execute("SELECT * FROM places WHERE id = ?", (numero,)).fetchone()
    return jsonify(dict(ligne) if ligne else None)
`;
const CONTRAT = R_`# Contrat de l'API Strapontin

Oriane Pasquet, avec Marion Chevalier. Version du 12 juillet 2027.

1. GET /api/places/N : un abonné lit SA place. Le guichet lit toutes les places.
2. PATCH /api/profil : un abonné change son courriel et son telephone. Rien d'autre.
   Un autre champ est refusé, et la demande entière avec lui.
3. POST /api/guichet/places/N/liberer : réservé au rôle guichet.
4. GET /api/annuaire : id, pseudo et tribune, jamais une coordonnée.
   Cinquante lignes au plus, quoi que demande l'appelant.
5. Les versions 0 sont fermées depuis le 1er juillet.

Un refus répond 400, 403, 404 ou 422. Jamais 200, jamais 500.
`;
const TEST_API = R_`"""Essais de l'API : l'usage normal."""

ELSA = {"Authorization": "Bearer jeton-elsa"}
GUICHET = {"Authorization": "Bearer jeton-guichet"}


def test_ma_place(client):
    assert client.get("/api/places/14", headers=ELSA).json["abonne"] == 3


def test_place_au_guichet(client):
    assert client.get("/api/places/15", headers=GUICHET).status_code == 200


def test_profil(client):
    assert client.patch("/api/profil", headers=ELSA, json={"telephone": "0612000003"}).status_code == 200


def test_liberer_au_guichet(client):
    assert client.post("/api/guichet/places/15/liberer", headers=GUICHET).status_code == 200


def test_annuaire(client):
    assert len(client.get("/api/annuaire", headers=ELSA, query_string={"limite": 2}).json) == 2
`;
const PLACES1 = R_`"""Ma place : lecture d'une place par son numéro."""
from flask import jsonify, abort
from . import app
from .base import db
from .garde import connecte


@app.get("/api/places/<int:numero>")
@connecte
def place(numero):
    ligne = db.execute("SELECT * FROM places WHERE id = ?", (numero,)).fetchone()
    if ligne is None:
        abort(404)
    return jsonify(dict(ligne))
`;
const RAPP = R_`"""Rapport de remplissage, par tribune."""
from flask import request, jsonify
from . import app
from .base import db

BASE = "SELECT id, tribune, etat FROM places WHERE etat != 'fermée'"


def filtre(champ, valeur):
    return " AND " + champ + " = '" + valeur + "'"


@app.get("/rapport")
def rapport():
    tribune = request.args.get("tribune", "F")
    lignes = db.execute(BASE + filtre("tribune", tribune)).fetchall()
    return jsonify([dict(ligne) for ligne in lignes])
`;
const RECH4 = R_`"""Recherche d'un abonné, pour les guichets."""
from flask import request, jsonify
from . import app
from .base import db

TRIS = {"nom": "nom", "tribune": "tribune, nom"}


@app.get("/recherche")
def recherche():
    nom = request.args.get("q", "")
    ordre = TRIS.get(request.args.get("tri", "nom"), "nom")
    sql = f"SELECT id, nom, tribune FROM abonnes WHERE nom LIKE ? ORDER BY {ordre}"
    lignes = db.execute(sql, (f"%{nom}%",)).fetchall()
    return jsonify([dict(ligne) for ligne in lignes])
`;
const CODE4 = R_`"""Code d'accès envoyé la veille du match."""
import os
import random
from flask import jsonify
from . import app
from .garde import connecte

# Valeur d'exemple : l'application refuse de démarrer si on la garde.
CLE_EXEMPLE = "a-remplacer-avant-usage"
if os.environ.get("CLE_BILLETS") == CLE_EXEMPLE:
    raise RuntimeError("CLE_BILLETS porte encore la valeur d'exemple")


@app.post("/api/code")
@connecte
def code():
    return jsonify(code=random.randint(100000, 999999))
`;
const VUE4 = R_`"""Photo de la vue depuis une place."""
import vignette
from flask import request
from . import app
from .garde import connecte


@app.post("/api/photo/<int:place>")
@connecte
def photo(place):
    image = request.form.get("image", "")
    vignette.reduire(image)
    return "Photo reçue", 201
`;
const TEST4 = R_`"""Essais automatiques : l'usage normal."""

ELSA = {"Authorization": "Bearer jeton-elsa"}


def test_recherche(client):
    assert len(client.get("/recherche", query_string={"q": "Caron", "tri": "tribune"}).json) == 1


def test_rapport(client):
    assert client.get("/rapport", query_string={"tribune": "F"}).status_code == 200


def test_billet(client):
    assert client.post("/billet/14", data={"nom": "Lina Caron"}).status_code == 200


def test_place(client):
    assert client.get("/api/places/14", headers=ELSA).status_code == 200


def test_retrait(client):
    assert client.post("/api/cagnotte/retrait", headers=ELSA, json={"montant": 1000}).status_code == 200
`;
const COUR = R_`"""Courriels : rappel la veille du match, billet joint."""
import gabarit
import tampon
from flask import request, jsonify
from . import app

RAPPEL = "Bonjour {nom}, rendez-vous demain à la tribune {tribune}."


@app.post("/rappel")
def rappel():
    texte = gabarit.remplir(RAPPEL, nom=request.form.get("nom", ""), tribune=request.form.get("tribune", ""))
    return jsonify(texte=texte)


@app.post("/billet/<int:numero>")
def billet(numero):
    dessin = tampon.dessiner(f"AURORA {numero}")
    return jsonify(dessin=dessin)
`;
const TEST5 = R_`"""Essais des courriels et des billets."""


def test_rappel(client):
    texte = client.post("/rappel", data={"nom": "Lina", "tribune": "F"}).json["texte"]
    assert texte == "Bonjour Lina, rendez-vous demain à la tribune F."


def test_billet(client):
    assert client.post("/billet/14").json["dessin"].startswith("<svg")
`;
const SALON = R_`"""Salons des partenaires. Livré par le Studio Galet, version 1.0."""
from flask import request, jsonify, g, abort
from . import app
from .base import db
from .garde import connecte


@app.get("/api/salons")
@connecte
def salons():
    tri = request.args.get("tri", "nom")
    lignes = db.execute(f"SELECT id, nom, places, etat FROM salons ORDER BY {tri}").fetchall()
    return jsonify([dict(ligne) for ligne in lignes])


@app.get("/api/reservations/<int:numero>")
@connecte
def reservation(numero):
    ligne = db.execute("SELECT * FROM reservations WHERE id = ?", (numero,)).fetchone()
    if ligne is None:
        abort(404)
    return jsonify(dict(ligne))


@app.post("/api/salons/<int:numero>/reserver")
@connecte
def reserver(numero):
    salon = db.execute("SELECT etat FROM salons WHERE id = ?", (numero,)).fetchone()
    if salon is None or salon["etat"] != "libre":
        abort(409, description="Salon déjà pris")
    db.execute("UPDATE salons SET etat = 'pris' WHERE id = ?", (numero,))
    db.execute("INSERT INTO reservations (salon, partenaire, convives) VALUES (?, ?, ?)", (numero, g.abonne, int(request.json["convives"])))
    return jsonify(ok=True), 201
`;
const EXIG8 = R_`# Salons des partenaires : ce qui a été demandé

Thomas Vidal et Marion Chevalier, 2 juin 2027.

1. La liste des salons se trie par nom, par places ou par etat. Rien d'autre.
   Un autre tri est refusé (400) ou remplacé par le nom. Jamais une erreur 500.
2. Un partenaire lit SES réservations. Le guichet les lit toutes.
3. Un salon ne se réserve qu'une fois, même si deux partenaires cliquent ensemble.
4. Aucun composant avec une faille exploitée.
5. Ce qui part en production est exactement ce que notre runner a assemblé.
`;
const TEST8 = R_`"""Essais livrés par le studio."""

TOILE = {"Authorization": "Bearer jeton-toile"}


def test_liste(client):
    noms = [s["nom"] for s in client.get("/api/salons", headers=TOILE).json]
    assert noms == ["Atlas", "Boréal", "Cime"]


def test_reserver(client):
    assert client.post("/api/salons/2/reserver", headers=TOILE, json={"convives": 8}).status_code == 201


def test_ma_reservation(client):
    assert client.get("/api/reservations/1", headers=TOILE).json["salon"] == 1
`;
const REQ5IN = 'flask==3.1.3\nmarkupsafe\ntampon>=2.3\ncourriel\nvignette\ncalendriers\n', REQ5 = 'flask==3.1.3\nmarkupsafe==3.0.2\ntampon==2.3.0\nencrage==1.4.0\ncourriel==5.1.0\ngabarit==0.9.1\nvignette==7.0.1\ncalendriers==9.9.0\n';
const base = o => ({ ...F0, ...o });
const REPO6 = o => base({ 'app/recherche.py': cut2(cut2(RECH, "LIKE '%{nom}%'", 'LIKE ?'), 'execute(sql)', 'execute(sql, (f"%{nom}%",))').replace('sql = f"', 'sql = "'), 'app/cagnotte.py': FIL.CFIX.cond[2], 'app/places.py': cut2(PLACES1, '"SELECT * FROM places WHERE id = ?", (numero,)', '"SELECT * FROM places WHERE id = ? AND abonne = ?", (numero, g.abonne)').replace('import jsonify, abort', 'import jsonify, g, abort'), 'tests/test_app.py': TEST4.replace(/\n\ndef test_rapport[\s\S]*?(?=\n\ndef test_place)/, '').replace(', "tri": "tribune"', ''), ...o });
FIL.FILES = {
  1: () => base({ 'app/recherche.py': RECH, 'app/avis.py': AVIS, 'app/billet.py': BILL, 'tests/test_app.py': TEST0 }),
  2: () => base({ 'app/cagnotte.py': CAGN }),
  3: () => base({ 'app/api.py': API, 'docs/contrat-api.md': CONTRAT, 'tests/test_api.py': TEST_API }),
  4: () => base({ 'app/recherche.py': RECH4, 'app/rapport.py': RAPP, 'app/avis.py': AVIS, 'app/billet.py': BILL, 'app/code_acces.py': CODE4, 'app/places.py': PLACES1, 'app/cagnotte.py': CAGN, 'app/photo.py': VUE4, 'tests/test_app.py': TEST4, 'requirements.txt': 'flask==3.1.3\nmarkupsafe==3.0.2\nvignette==7.0.1\ngabarit==0.9.1\n' }),
  5: () => base({ 'app/courriers.py': COUR, 'app/photo.py': VUE4, 'tests/test_courriers.py': TEST5, 'requirements.in': REQ5IN, 'requirements.txt': REQ5 }),
  6: () => REPO6({}), 7: () => base({}),
  8: () => base({ 'app/salons.py': SALON, 'docs/exigences-salons.md': EXIG8, 'tests/test_salons.py': TEST8, 'requirements.in': 'flask==3.1.3\nmarkupsafe\nvignette\n', 'requirements.txt': 'flask==3.1.3\nmarkupsafe==3.0.2\nvignette==7.0.1\n' }),
};
const ab = (id, nom, pseudo, tribune, tel, role, cagnotte) => ({ id, nom, pseudo, tribune, courriel: `${norm(nom).replace(/[^a-z]+/g, '.')}@courriel.example`, telephone: tel, role, cagnotte });
FIL.DATA = {
  t: { abonnes: [ab(1, "Lucia D'Angelo", 'lucia', 'F', '0612000001', 'abonne', 0), ab(2, 'Lina Caron', 'lina.c', 'B', '0612000002', 'guichet', 0), ab(3, 'Elsa Nguyen', 'elsa', 'F', '0612000003', 'abonne', 4000), ab(4, 'Aurèle Garcin', 'garcin', 'F', '0612000004', 'abonne', 4000)].concat(Array.from({ length: 60 }, (_, i) => ab(i + 5, `Abonné ${p2(i + 5)}`, `ab${p2(i + 5)}`, 'BEF'[i % 3], `06120000${p2(i + 5)}`, 'abonne', 0))),
    places: [{ id: 14, tribune: 'F', rang: 2, siege: 14, abonne: 3, etat: 'tenue', code: 'K7-2214' }, { id: 15, tribune: 'F', rang: 2, siege: 15, abonne: 4, etat: 'tenue', code: 'K7-9031' }, { id: 22, tribune: 'B', rang: 4, siege: 3, abonne: 1, etat: 'tenue', code: 'K7-4470' }],
    avis: [{ id: 1, place: 22, auteur: 'Jules', texte: 'Belle vue, la meilleure place <du monde> !' }], virements: [],
    sessions: [['jeton-elsa', 3, 'abonne'], ['jeton-garcin', 4, 'abonne'], ['jeton-guichet', 2, 'guichet'], ['jeton-toile', 3, 'partenaire'], ['jeton-voile', 4, 'partenaire']].map(([jeton, abonne, role]) => ({ jeton, abonne, role })),
    salons: [{ id: 1, nom: 'Boréal', places: 20, etat: 'pris', tarif_negocie: 900 }, { id: 2, nom: 'Atlas', places: 12, etat: 'libre', tarif_negocie: 1400 }, { id: 3, nom: 'Cime', places: 30, etat: 'libre', tarif_negocie: 400 }], reservations: [{ id: 1, salon: 1, partenaire: 3, convives: 11 }, { id: 2, salon: 1, partenaire: 4, convives: 9 }] },
  c: { virements: ['id', 'abonne', 'montant'] }, env: { CLE_BILLETS: 'cle-de-recette' },
};
const J = t => ({ Authorization: 'Bearer ' + t });
FIL.J = J;
FIL.RETRAIT = (qui, m) => ['POST', '/api/cagnotte/retrait', { h: J('jeton-' + qui), json: { montant: m } }];
/* Rejeu complet d'une correction du retrait : tous les ordres, plus l'usage normal. */
FIL.cagRes = files => {
  const o = FIL.orders(files, FIL.DATA, [FIL.RETRAIT('elsa', 4000), FIL.RETRAIT('elsa', 4000)], 'cag'), n = o.length, paid = x => x.t.virements.filter(v => v.abonne === 3).length;
  const two = o.filter(x => paid(x) > 1), zero = o.filter(x => paid(x) < 1), k = o.filter(x => !x.stuck).length, d = FIL.orders(files, FIL.DATA, [FIL.RETRAIT('elsa', 4000), FIL.RETRAIT('garcin', 4000)], 'cagd');
  const w = FIL.world(files, FIL.DATA), a = FIL.call(w, ...FIL.RETRAIT('elsa', 1500)), b = FIL.call(w, ...FIL.RETRAIT('elsa', 2500)), c = FIL.call(w, ...FIL.RETRAIT('elsa', 1));
  return { n, two, zero, stuck: n - k, duo: d.every(x => x.t.virements.length === 2), solo: a.status === 200 && b.status === 200 && c.status === 409, ok: !two.length && !zero.length && n === k && n > 0 && d.every(x => x.t.virements.length === 2) && a.status === 200 && b.status === 200 && c.status === 409 };
};

// ===================================================================== 9. la chaîne de livraison et la politique écrite en code
FIL.STA = [['ide', 'Poste du développeur', 'IDE, extensions, clés'], ['depot', 'Dépôt de code', 'branches, fusions'], ['pkg', 'Paquets externes', 'bibliothèques'], ['run', 'Runner', 'assemblage'], ['art', 'Registre d\'artefacts', 'images, archives'], ['prod', 'Production', 'exécution']];
/* s : où le contrôle agit ; d : jours de mise en place ; m : minutes ajoutées à chaque assemblage ; block : retient un correctif urgent. */
FIL.CHC = {
  extl: { t: 'Extensions d\'IDE sur liste approuvée', s: 'ide', d: 1, m: 0, w: 'Seules les extensions examinées s\'installent sur les postes.' }, court: { t: 'Jetons courts, liés à une tâche', s: 'run', d: 3, m: 0, w: 'Le runner reçoit un jeton de quelques minutes. Plus aucune clé durable sur les postes.' },
  prot: { t: 'Branche protégée et relecture obligatoire', s: 'depot', d: 1, m: 0, w: 'Personne ne pousse directement sur main. Un autre que l\'auteur approuve.' }, secp: { t: 'Secrets réservés aux branches protégées', s: 'run', d: 1, m: 0, w: 'Une demande de fusion s\'exécute sans aucun secret.' },
  epin: { t: 'Étapes du pipeline épinglées par empreinte', s: 'depot', d: 1, m: 0, w: 'Chaque étape tierce est désignée par son empreinte, pas par une étiquette.' }, verr: { t: 'Fichier de versions avec empreintes', s: 'depot', d: 1, m: 0, w: 'Un paquet dont le contenu diffère de l\'empreinte enregistrée est refusé.' },
  depn: { t: 'Examen de chaque nouvelle dépendance', s: 'depot', d: 1, m: 0, w: 'Nom, auteur, âge, utilité : vérifiés par une personne avant le premier ajout.' }, mirr: { t: 'Miroir interne avec sept jours d\'attente', s: 'pkg', d: 4, m: 0, w: 'Les paquets passent par un dépôt interne. Une version récente attend, sauf accord de la RSSI.' },
  eph: { t: 'Runner neuf à chaque tâche', s: 'run', d: 2, m: 1, w: 'La machine d\'assemblage est créée pour la tâche, puis détruite.' }, av: { t: 'Antivirus sur le runner', s: 'run', d: 2, m: 2, w: 'Compare les fichiers à des programmes malveillants déjà connus.' },
  sig: { t: 'Signature et provenance à l\'assemblage', s: 'run', d: 1, m: 0.5, w: 'Le runner signe l\'artefact et décrit d\'où il vient.' }, ver: { t: 'Vérification de la signature au déploiement', s: 'prod', d: 2, m: 0.5, w: 'La production refuse tout artefact que notre runner n\'a pas signé.' },
  imm: { t: 'Étiquettes d\'artefact non modifiables', s: 'art', d: 1, m: 0, w: 'Une version publiée ne peut plus être remplacée sous le même nom.' }, com: { t: 'Accord d\'un comité à chaque assemblage', s: 'run', d: 1, m: 0, block: 1, w: 'Trois personnes signent avant que le runner démarre.' },
};
/* by : combinaisons qui arrêtent l'attaque. at : station où l'on voit la fin de l'histoire si rien ne l'arrête. */
FIL.ATK = {
  ext: { t: 'Une extension d\'éditeur recopie les clés trouvées sur le poste', from: 'ide', by: [['extl'], ['court']], ko: 'La clé de publication du poste de Tanguy part vers une adresse inconnue.', ok: 'Rien à voler, ou rien pour le voler.' },
  push: { t: 'Un compte volé pousse directement sur main', from: 'depot', by: [['prot']], ko: 'Le changement est en production quatorze minutes plus tard. Personne ne l\'a lu.', ok: 'Refusé. Il faut une demande de fusion, et quelqu\'un pour l\'approuver.' },
  pr: { t: 'Une demande de fusion modifie le pipeline pour afficher les secrets', from: 'depot', by: [['secp']], ko: 'Le journal de la tâche contient la clé du registre. Il est lisible par tous.', ok: 'La tâche s\'exécute, et n\'a aucun secret à afficher.' },
  tag: { t: 'L\'étiquette v3 d\'une étape tierce désigne soudain un autre code', from: 'depot', by: [['epin']], ko: 'Le pipeline exécute le nouveau code sans qu\'une ligne ait changé chez nous.', ok: 'L\'empreinte ne correspond plus à rien de neuf : on garde l\'ancienne version.' },
  typ: { t: 'Un développeur ajoute « calendriers » au lieu de « calendrier »', from: 'pkg', by: [['depn'], ['mirr']], ko: 'Le paquet a deux jours. Il s\'exécute dès son installation.', ok: 'Repéré : auteur inconnu, publié avant-hier.' },
  conf: { t: 'Un paquet public prend le nom de notre paquet interne, en version 9.9', from: 'pkg', by: [['verr'], ['mirr']], ko: 'L\'outil préfère la version la plus haute. C\'est celle de l\'inconnu.', ok: 'Le contenu n\'est pas celui que nous avons enregistré : refusé.' },
  rst: { t: 'Un programme laissé par la tâche d\'un autre projet attend sur le runner', from: 'run', by: [['eph']], ko: 'Il modifie Strapontin pendant l\'assemblage. Le code du dépôt, lui, est intact.', ok: 'La machine est neuve. Il n\'y a plus personne.' },
  swap: { t: 'L\'archive est remplacée dans le registre, après l\'assemblage', from: 'art', by: [['sig', 'ver'], ['imm']], ko: 'La production installe l\'archive remplacée. Son nom est le bon.', ok: 'Le contenu échangé ne passe pas pour le bon : refusé.' },
  man: { t: 'Une archive assemblée sur un portable est déposée à la main', from: 'art', by: [['sig', 'ver']], ko: 'Elle démarre. On ne saura jamais de quel code elle vient.', ok: 'Aucune provenance de notre runner : refusé.' },
};
FIL.chSig = L => JSON.stringify(Object.keys(FIL.CHC).filter(c => L.ch.on.includes(c)));
FIL.chRes = L => { const on = L.ch.on, d = on.reduce((a, c) => a + FIL.CHC[c].d, 0), m = on.reduce((a, c) => a + FIL.CHC[c].m, 0); return { d, m, urg: !on.some(c => FIL.CHC[c].block), at: Object.keys(FIL.ATK).map(k => { const A = FIL.ATK[k], w = A.by.find(s => s.every(c => on.includes(c))), half = !w && A.by.some(s => s.some(c => on.includes(c))); return { k, ok: !!w, w: w || [], half }; }) }; };
/* Sécurité définie par logiciel : une règle vise des adresses, ou des étiquettes portées par les machines. */
FIL.VMS = [{ n: 'web-1', r: 'web', ip: '10.10.20.81' }, { n: 'app-1', r: 'app', ip: '10.10.20.82' }, { n: 'bdd-1', r: 'bdd', ip: '10.10.20.83' }];
FIL.polRes = p => {
  const day = [['web-1', 'app-1', 1, 'La page appelle l\'application'], ['app-1', 'bdd-1', 1, 'L\'application lit la base'], ['web-1', 'bdd-1', 0, 'La page web tente de lire la base directement']], ips = Object.fromEntries(FIL.VMS.map(v => [v.n, v.ip])), role = n => n.replace(/-.*/, '');
  const rule = (f, t, I) => { if (p.by === 'tag') return (role(f) === 'web' && role(t) === 'app') || (role(f) === 'app' && role(t) === 'bdd'); const a = I[f], b = I[t]; return (a === ips['web-1'] && b === ips['app-1']) || (a === ips['app-1'] && b === ips['bdd-1']); };
  const allow = (f, t, I) => (p.def === 'oui' ? true : rule(f, t, I)); const now = day.map(([f, t, w, x]) => ({ x, w, g: allow(f, t, ips) }));
  const I2 = { ...ips, 'app-2': '10.10.20.95', 'app-1': '10.10.20.97', 'essai-1': '10.10.20.82' }; const later = [['web-1', 'app-2', 1, 'Une seconde machine « app » apparaît'], ['app-1', 'bdd-1', 1, 'app-1 redémarre avec une autre adresse'], ['essai-1', 'bdd-1', 0, 'Une machine d\'essai reçoit l\'ancienne adresse d\'app-1']].map(([f, t, w, x]) => ({ x, w, g: allow(f, t, I2) }));
  return { now, later, ok: now.concat(later).every(z => !!z.w === z.g) };
};

// ===================================================================== 10. outils d'analyse : plan et tri du dossier 4
FIL.TOOLS = {
  sast: { t: 'SAST', n: 'Static Application Security Testing', d: 3, min: 3, w: 'Lit le code sans l\'exécuter.' }, regl: { t: 'Réglage du SAST', n: 'règles adaptées à Strapontin', d: 1, min: 0, w: 'Écarte les fausses alertes déjà jugées.', opt: 1 },
  dast: { t: 'DAST', n: 'Dynamic Application Security Testing', d: 4, min: 25, w: 'Attaque l\'application installée, sans voir le code.' }, iast: { t: 'IAST', n: 'Interactive Application Security Testing', d: 6, min: 4, w: 'Un capteur dans l\'application, pendant les essais.' },
  sca: { t: 'SCA', n: 'Software Composition Analysis', d: 1, min: 1, w: 'Compare les composants aux failles publiées.' }, autz: { t: 'Essais avec deux comptes', n: 'écrits par l\'équipe', d: 2, min: 1, w: 'Chaque adresse est essayée par quelqu\'un qui n\'y a pas droit.' }, rev: { t: 'Relecture ciblée', n: 'par une personne qui connaît la règle', d: 4, min: 0, w: 'Droits, argent, ordre des opérations.' },
};
FIL.WHEN = { fus: ['À chaque fusion', 'avant que le code entre dans main'], nuit: ['Chaque nuit', 'sur la recette, avant la version du mardi'], trim: ['Une fois par trimestre', 'sur la production'] };
FIL.POINTS = [['GET', '/recherche', { q: { q: 'Caron', tri: 'nom' } }], ['GET', '/rapport', { q: { tribune: 'F' } }], ['POST', '/avis/22', { form: { auteur: 'Noam', texte: 'Belle vue' } }], ['GET', '/avis/22'], ['POST', '/billet/14', { form: { nom: 'Caron' } }], ['GET', '/api/places/14'], ['POST', '/api/cagnotte/retrait', { json: { montant: 1000 } }]];
FIL.FLAW = {
  helper: { t: 'La requête du rapport, fabriquée par morceaux', f: 'app/rapport.py', r: 'sql', crit: 1 }, html: { t: 'Les avis, renvoyés tels quels dans la page', f: 'app/avis.py', r: 'html', crit: 1 }, shell: { t: 'Le nom de l\'abonné, confié à un shell', f: 'app/billet.py', r: 'shell', crit: 1 }, rnd: { t: 'Le code d\'accès, tiré avec un hasard prévisible', f: 'app/code_acces.py', r: 'hasard', crit: 1 },
  pkg: { t: 'La bibliothèque vignette, exploitée en ce moment', f: 'requirements.txt', r: 'sca', crit: 1 }, bola: { t: 'La place d\'un autre, lue en changeant le numéro', f: 'app/places.py', r: 'droit', crit: 1 }, race: { t: 'Le retrait fait deux fois en même temps', f: 'app/cagnotte.py', r: 'ordre', crit: 1 }, head: { t: 'Le serveur annonce sa version', f: '—', r: 'entete', crit: 0 },
};
let seenC = null;
/* Ce que chaque outil voit : calculé en lançant les analyses sur le code du dossier 4. */
FIL.sees = () => { if (seenC) return seenC; const f = FIL.FILES[4](), s = FIL.sast(f), d = FIL.dast(f, FIL.DATA, FIL.POINTS, J('jeton-elsa')), i = FIL.iast(f, FIL.DATA).out, c = FIL.sca(FIL.pins(f['requirements.txt'])), U = { 'app/rapport.py': '/rapport', 'app/avis.py': '/avis', 'app/billet.py': '/billet' };
  const O = {}; Object.entries(FIL.FLAW).forEach(([k, x]) => { O[k] = { sast: s.some(y => y.f === x.f && y.r === x.r), dast: d.some(y => y.r === x.r && (x.r === 'entete' || y.u.includes(U[x.f] || '\u0000'))), iast: i.some(y => y.f === x.f && y.r === x.r), sca: x.r === 'sca' && c.some(y => y.n === 'vignette'), autz: k === 'bola', rev: k === 'bola' || k === 'race' }; });
  return (seenC = { O, s, d, i, c, fp: s.filter(y => (y.r === 'sql' && y.f === 'app/recherche.py') || y.r === 'secret') }); };
FIL.planSig = L => JSON.stringify(Object.keys(FIL.TOOLS).map(k => L.plan.w[k] || ''));
FIL.planRes = L => {
  const w = L.plan.w, on = Object.keys(FIL.TOOLS).filter(k => w[k]), S = FIL.sees(), d = on.reduce((a, k) => a + FIL.TOOLS[k].d, 0), min = 4 + on.filter(k => w[k] === 'fus').reduce((a, k) => a + FIL.TOOLS[k].min, 0);
  const noise = w.sast === 'fus' && !w.regl ? S.fp.length * 4 : 0; const res = Object.keys(FIL.FLAW).map(k => { const by = on.filter(t => S.O[k][t] && w[t] !== 'trim'), late = on.filter(t => S.O[k][t] && w[t] === 'trim'); return { k, by, late, ok: by.length > 0 }; });
  return { d, min, noise, res, miss: res.filter(r => !r.ok && FIL.FLAW[r.k].crit).map(r => r.k) };
};
FIL.VERD = { corr: 'Corriger maintenant', date: 'Noter, avec une date', ecar: 'Écarter, raison écrite' };
FIL.ALERT = {
  a1: { by: 'SAST', t: 'Requête SQL fabriquée en collant du texte', f: 'app/recherche.py', at: 'sql', v: 'ecar', pf: ['C:app/recherche.py:6', 'C:app/recherche.py:12'], q: 'La ligne qui montre d\'où vient le texte collé' },
  a2: { by: 'SAST', t: 'Texte extérieur renvoyé dans une page', f: 'app/avis.py', at: 'html', v: 'corr', pf: ['C:app/avis.py:20', 'C:app/avis.py:10', 'C:app/avis.py:9', 'C:app/avis.py:11', 'C:app/avis.py:17'], q: 'La ligne où le texte de l\'abonné entre, ou celle où il ressort' },
  a3: { by: 'SAST', t: 'Secret écrit dans le code', f: 'app/code_acces.py', at: 'secret', v: 'ecar', pf: ['C:app/code_acces.py:8', 'C:app/code_acces.py:10', 'C:app/code_acces.py:11'], q: 'La ligne qui dit ce que vaut cette valeur' },
  a4: { by: 'SCA', t: 'vignette 7.0.1 : une image piégée exécute du code', f: 'requirements.txt', at: 'pkg', v: 'corr', pf: ['C:app/photo.py:12', 'C:app/photo.py:11', 'D:AVI:1'], q: 'La ligne qui montre que nous sommes concernés' },
  a5: { by: 'SCA', t: 'gabarit 0.9.1 : un gabarit choisi par l\'utilisateur exécute du code', f: 'requirements.txt', at: 'pkg', v: 'date', pf: ['D:AVI:3'], q: 'La phrase qui montre que la fonction visée n\'est pas appelée' },
  a6: { by: 'DAST', t: 'Une apostrophe provoque une erreur de la base, dans /rapport', f: 'app/rapport.py', at: 'sql', v: 'corr', pf: ['C:app/rapport.py:10', 'C:app/rapport.py:16'], q: 'La ligne que le DAST ne peut pas donner' },
};

/* Bancs : la même demande par quatre personnes ; versions d'un composant ; histoire du dépôt ; données au hasard ; un même oubli dans quatre langages. */
FIL.APIW = { anon: ['Sans jeton', {}], elsa: ['Elsa, place 14', J('jeton-elsa')], garcin: ['A. Garcin, place 15', J('jeton-garcin')], guichet: ['Le guichet', J('jeton-guichet')] };
FIL.APIT = { p14: ['Lire la place 14', 'GET', '/api/places/14', {}, { elsa: 1, guichet: 1 }], p15: ['Lire la place 15', 'GET', '/api/places/15', {}, { garcin: 1, guichet: 1 }], tel: ['Changer son téléphone', 'PATCH', '/api/profil', { json: { telephone: '0699' } }, { elsa: 1, garcin: 1, guichet: 1 }], role: ['Changer son rôle', 'PATCH', '/api/profil', { json: { role: 'guichet' } }, {}], lib: ['Libérer la place 15', 'POST', '/api/guichet/places/15/liberer', {}, { guichet: 1 }], v0: ['Lire la place 15, version 0', 'GET', '/api/v0/places/15', {}, {}] };
FIL.apiCell = (L, w, q) => { const [, m, u, o, ok] = FIL.APIT[q], fs = L.n === 3 ? FIL.files(L) : FIL.FILES[3](), W = FIL.world(fs, FIL.DATA), r = FIL.call(W, m, u, { ...o, h: FIL.APIW[w][1] }); return { r, want: !!ok[w], got: r.status < 300, ok: (r.status < 300) === !!ok[w] }; };
FIL.cmpRes = L => { const old = { flask: '3.1.3', markupsafe: '3.0.2', tampon: '2.3.0', encrage: '1.4.0', courriel: '5.1.0', gabarit: '0.9.1' }, v = { ...old, ...L.cmp.v }, req = Object.keys(v).map(n => `${n}==${v[n]}`).join('\n') + '\n', f = { ...FIL.FILES[5](), 'requirements.txt': req }; delete f['app/photo.py']; const T_ = FIL.tests(f, FIL.DATA), vu = FIL.sca(FIL.pins(req)); return { v, vu, T: T_, miss: T_.some(t => !t.ok), ok: !vu.length && T_.every(t => t.ok) }; };
let storyC = null; FIL.story = () => { if (storyC) return storyC; const M = FIL.make({ n: 6, id: 'ciscode-6' }), g = M.git, P_ = M.fs['/home/admin/pieces/forge.csv'].split('\n').slice(1).map(l => l.split(';')); let h = g.b.main; const o = []; while (h) { const c = g.c[h], p = (g.c[c.p] || { tree: {} }).tree, x = P_.find(z => z[4] === h.slice(0, 7)); o.push({ h: h.slice(0, 7), w: c.w, m: c.m, t: c.t, sg: c.sg, f: Object.keys(c.tree).filter(k => p[k] !== c.tree[k]), by: x ? x[1] : 'maeva.lestrade', ip: x ? x[2] : '10.10.10.41' }); h = c.p; } return (storyC = o.reverse()); };
/* Tirage reproductible : longueurs de 1 à 60, comme un outil d'essais au hasard. */
FIL.fuzz = (n, copy, can) => { let x = 20270708; const rnd = () => { x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff; return x / 0x7fffffff; }, out = []; for (let i = 0; i < n; i++) { const l = 1 + Math.floor(rnd() * 60), t = Array.from({ length: l }, () => String.fromCharCode(65 + Math.floor(rnd() * 26))).join(''), m = FIL.memRun(t, copy, can); out.push({ i: i + 1, l, open: m.open && !m.by, crash: m.crash }); } return out; };
/* Trois façons de filtrer un nom, essayées sur des noms réels et sur des textes hostiles. */
FIL.VAL = {
  noir: ['Liste d\'interdits', 'Refuser les signes « dangereux » : apostrophe, guillemet, point-virgule, chevrons.', t => !/['";<>]/.test(t)], az: ['Lettres sans accent seulement', 'N\'accepter que A à Z, l\'espace et le tiret.', t => /^[A-Za-z -]{1,60}$/.test(t)],
  nom: ['Ce qu\'est vraiment un nom', 'Lettres de toutes les langues, espace, tiret, apostrophe. Soixante signes au plus.', t => /^[\p{L}\p{M}' ’-]{1,60}$/u.test(t)], rien: ['Aucun filtre', 'Tout laisser passer.', () => true],
};
FIL.NAMES = [["Lucia D'Angelo", 1], ['Zoé Lefèvre', 1], ['Jean-Paul Nguyễn', 1], ["zzz' OR 'a' LIKE 'a", 0], ['1 OR 1=1', 0], ['A'.repeat(5000), 0], ["d' OR nom LIKE 'l", 0]];
FIL.LANG = {
  c: ['C', 'int t[4] = {0};\nt[i] = 7;', 'La ligne est exécutée. La case d\'à côté est modifiée, et personne ne le dit.', 'ko'], py: ['Python', 't = [0, 0, 0, 0]\nt[i] = 7', 'IndexError: list assignment index out of range', 'ok'],
  java: ['Java', 'int[] t = new int[4];\nt[i] = 7;', 'java.lang.ArrayIndexOutOfBoundsException: Index {i} out of bounds for length 4', 'ok'], rs: ['Rust', 'let mut t = [0; 4];\nt[i] = 7;', 'thread \'main\' panicked: index out of bounds: the len is 4 but the index is {i}', 'ok'],
};

// ===================================================================== 11. personnes, pièces, dossiers
FIL.PEOPLE = {
  kh: ['Karim Haddad', 'Directeur des systèmes d\'information'], mc: ['Marion Chevalier', 'Responsable de la sécurité (RSSI)'], op: ['Oriane Pasquet', 'Responsable du produit Strapontin'], ml: ['Maëva Lestrade', 'Développeuse principale'], tg: ['Tanguy', 'Développeur, équipe de la billetterie'],
  sk: ['Solal Kerbrat', 'Apprenti développeur, arrivé le 1er juillet'], ql: ['Quentin Lemaire', 'Administrateur, livre les versions'], sb: ['Sofiane Benali', 'Administrateur, exploitation'], bc: ['Bertille Coste', 'Directrice de projet, Studio Galet'], mb: ['Mehdi Bouzid', 'Responsable de la sûreté du stade'],
};
const D = (t, from, d, lines, kind = 'Note') => ({ t, from, d, lines, kind });
FIL.DOCS = {
  TIC: D('Ticket : « on ne me trouve pas »', 'Guichet de la tribune F', '2027-07-05', ['Lucia D\'Angelo se présente au guichet. La recherche affiche « Internal Server Error ».', 'Avec « Angelo » seulement, on la trouve.', 'Son billet non plus ne s\'imprime pas. Le nom de sa voisine, Mme Caron, passe très bien.', 'Sur la page des avis, le message de Jules a perdu ses deux derniers mots.'], 'Ticket'),
  REG: D('Règles de code de Strapontin', 'Marion Chevalier', '2027-07-01', ['Une valeur venue de l\'extérieur n\'est jamais collée dans une requête, une page ou une commande.', 'Chaque faille corrigée laisse un essai, qui échouerait si elle revenait.', 'Un changement est enregistré avec une phrase qui dit pourquoi.'], 'Règle'),
  JPO: D('Journal du portique 3', 'Lecteur de badges, tribune F', '2027-07-07', ['19 h 41 min 08 · badge de 10 caractères · connu · ouvert', '19 h 52 min 30 · badge de 19 caractères · inconnu · ouvert', '19 h 52 min 44 · badge de 41 caractères · inconnu · lecteur redémarré', '19 h 53 min 20 · lecteur prêt, sans intervention', 'Réglage du journal : longueur du badge seulement. Ni le texte, ni l\'image ne sont gardés.'], 'Journal'),
  FAB: D('Réponse du fabricant du lecteur', 'Support technique', '2027-07-08', ['Le programme du lecteur est écrit en C. Un correctif signé sera prêt dans trois semaines.', 'La version actuelle est compilée sans protection de la pile.', 'Les quatre portiques du stade ont la même version.', 'Une réécriture dans un langage sûr pour la mémoire est prévue pour 2029.'], 'Courriel'),
  VIR: D('Virements de la cagnotte, extrait', 'Banque du club', '2027-07-06', ['12 h 04 min 17,204 s · A. Garcin · 40 € · demande traitée par le serveur A', '12 h 04 min 17,219 s · A. Garcin · 40 € · demande traitée par le serveur B', 'Cagnotte de M. Garcin : 40 € avant 12 h 04, 0 € après.', 'Le même jour : 318 autres retraits, aucun en double.'], 'Relevé'),
  GAR: D('Message d\'Aurèle Garcin', 'Aurèle Garcin, abonné', '2027-07-06', ['« J\'ai appuyé, l\'écran n\'a pas bougé, j\'ai appuyé encore. »', '« J\'ai reçu deux fois 40 €. Dites-moi comment vous rendre le second. »'], 'Courriel'),
  EXP: D('Note d\'exploitation', 'Sofiane Benali', '2027-07-08', ['Strapontin tourne sur deux serveurs, A et B. Une demande va à l\'un ou à l\'autre.', 'Samedi 10 juillet, match amical : 3 000 personnes, quatre portiques.', 'Le concentrateur, juste avant les lecteurs, est à nous. On peut y poser un filtre de longueur en une heure.', 'Un portique fermé : dix minutes d\'attente de plus à l\'entrée.', 'Le nom le plus long de nos badges compte quinze caractères.'], 'Note'),
  MOY: D('Moyens de l\'été', 'Karim Haddad', '2027-07-16', ['Douze jours de travail pour outiller Strapontin avant le 14 août, pas un de plus.', 'Une demande de fusion n\'attend pas plus de dix minutes. Les essais actuels en prennent quatre.', 'Au-delà de cinq fausses alertes bloquantes par semaine, l\'équipe débranchera. On l\'a déjà vu en novembre.', 'Une faiblesse que rien ne surveille est écrite noir sur blanc, avec ce que l\'on fait en attendant.'], 'Règle'),
  CAL: D('Chaque outil, en clair', 'Maëva Lestrade', '2027-07-15', ['SAST : trois jours de mise en place, trois minutes par fusion. Un jour de plus pour lui apprendre nos règles.', 'DAST : quatre jours, vingt-cinq minutes par passage. Il lui faut une application installée.', 'IAST : six jours, quatre minutes. Il ne voit que les lignes traversées par un essai.', 'SCA : un jour, une minute.', 'Essais avec deux comptes : deux jours, une minute. Relecture ciblée : quatre jours, par quelqu\'un qui connaît la règle.', 'La recette est remise à neuf chaque nuit, avec de fausses données.'], 'Note'),
  AVI: D('Composants : ce que Tanguy a vérifié', 'Tanguy', '2027-07-15', ['vignette : faille exploitée depuis le 2 juillet. Nos photos d\'abonnés passent par la fonction visée.', 'vignette 7.0.2 corrige. Aucun changement pour nous.', 'gabarit : la fonction visée est « depuis_texte ». Recherche dans tout notre code : aucun appel.', 'gabarit 0.9.6 corrige. À prendre avec la prochaine série de mises à jour.'], 'Note'),
  SUI: D('Ce que l\'on fait déjà à la main', 'Oriane Pasquet', '2027-07-15', ['Chaque retrait de cagnotte est comparé au solde, le soir même, par la comptabilité.', 'Tout changement du calcul de la cagnotte est relu par deux personnes, avec les cas « en même temps ».', 'Les avis des abonnés sont lus une fois par semaine par la communication.'], 'Note'),
  CHA: D('La chaîne telle qu\'elle est', 'Quentin Lemaire', '2027-07-23', ['Le runner est commun à trois projets. Il n\'a pas été réinstallé depuis mars.', 'Une étape du pipeline vient de l\'extérieur. Elle est désignée par « v3 », une étiquette que son auteur peut déplacer.', 'La production accepte toute archive présente dans le registre.', 'Le registre garde les étiquettes modifiables : on y écrase « derniere » à chaque version.', 'Tous les secrets du projet sont donnés à toutes les tâches.'], 'Note'),
  CAD: D('Cadre pour la chaîne', 'Karim Haddad', '2027-07-23', ['Treize jours de mise en place au plus, d\'ici le 11 août.', 'Trois minutes de plus par assemblage au maximum.', 'Un correctif urgent part en production en moins d\'une demi-heure, à toute heure.', 'Rien ne remplace la relecture : elle reste, et les essais aussi.'], 'Règle'),
  SIG: D('Deux questions à l\'éditeur du registre', 'Marion Chevalier', '2027-07-22', ['Une signature prouve qui a signé, et que le contenu n\'a pas changé. Elle ne dit pas que le contenu est sain.', 'Une signature que personne ne vérifie au déploiement n\'arrête rien.', 'L\'antivirus du runner connaît des programmes déjà vus ailleurs. Un code écrit pour nous ne lui dit rien.'], 'Note'),
  OUV: D('Conditions d\'ouverture', 'Karim Haddad', '2027-08-11', ['Quarante partenaires ont reçu la date du 14 août. Le module « Salons » ouvre ce jour-là, corrigé, ou il n\'ouvre pas.', 'Ce qui part en production a été assemblé par notre runner, à partir du code relu.', 'Une limite connue s\'écrit, avec un nom et une date. On ne la découvre pas ensemble le soir du match.'], 'Règle'),
  GAL: D('Message de livraison', 'Bertille Coste, Studio Galet', '2027-08-10', ['Voici le module 1.0. Nos essais sont au vert, tous.', 'Je joins aussi une archive prête à installer, assemblée sur le portable de notre développeur : vous gagnerez une journée.', 'Nous n\'avons pas fait d\'essai avec deux partenaires à la fois.'], 'Courriel'),
  LIM: D('Ce qui n\'a pas été essayé', 'Sofiane Benali', '2027-08-12', ['Module Salons : aucun essai de charge. Quarante partenaires en même temps : inconnu.', 'Je surveillerai les temps de réponse samedi, de 17 h à 21 h. Quentin peut fermer le module seul, en une minute.', 'Nouvel essai de charge prévu le mardi 24 août.'], 'Note'),
};
const who_ = (t, ok, no) => [t, ok, no || {}];
/* pages : écrans propres au dossier. sl : questions à prouver [question, lignes valables, retours pour une ligne qui ne suffit pas]. */
FIL.SC = {
  1: { t: 'L\'apostrophe', d: '2027-07-05', docs: ['TIC', 'REG'], pages: ['code'], sl: {} },
  2: { t: 'Le portique et la cagnotte', d: '2027-07-08', docs: ['JPO', 'FAB', 'VIR', 'GAR', 'EXP'], pages: ['memoire', 'tempo', 'lecteur', 'retrait', 'constats'], sl: {
    por: who_('Quelle trace montre que le portique a obéi à un badge qu\'il ne connaissait pas ?', ['D:JPO:2'], { 'D:JPO:3': 'Celui-là a fait redémarrer le lecteur. Il n\'a pas ouvert.', 'D:JPO:1': 'Ce badge était connu : l\'ouverture est normale.' }),
    srv: who_('Quelle ligne montre où sont traitées deux demandes de retrait ?', ['D:EXP:1', 'D:VIR:1', 'D:VIR:2'], { 'D:VIR:3': 'Cette ligne montre la perte. Cherche où se trouvaient les deux demandes.' }),
    tou: who_('Quels lecteurs portent le défaut ?', ['D:FAB:3'], { 'D:EXP:4': 'C\'est le prix d\'une fermeture. La question porte sur les lecteurs touchés.' }) },
    hyp: { lis: ['Le badge de 19 caractères figurait dans la liste des badges connus', 'non', ['D:JPO:2']], exp: ['Quelqu\'un a fabriqué ce badge exprès', 'nsp', ['D:JPO:5']], tri: ['Il faut un tricheur pour que la cagnotte paie deux fois', 'non', ['D:GAR:1', 'D:VIR:1', 'D:VIR:2']] } },
  3: { t: 'La porte des machines', d: '2027-07-12', docs: ['REG'], pages: ['code'], sl: {} },
  4: { t: 'Quatre paires d\'yeux', d: '2027-07-16', docs: ['MOY', 'CAL', 'AVI', 'SUI'], pages: ['code', 'plan', 'tri'], sl: { ren: who_('L\'outil que tu laisses de côté : la phrase qui rend ce choix défendable', [], {}), trou: who_('Si un défaut critique échappe à ton plan : ce que l\'on fait en attendant', ['D:SUI:1', 'D:SUI:2'], { 'D:MOY:4': 'C\'est la règle. Il faut maintenant dire ce que l\'on fait.' }) } },
  5: { t: 'Le code des autres', d: '2027-07-19', docs: ['REG', 'AVI'], pages: ['code'], sl: {} },
  6: { t: 'Le dépôt se souvient', d: '2027-07-21', docs: ['REG'], pages: ['code'], sl: {} },
  7: { t: 'La chaîne', d: '2027-07-26', docs: ['CHA', 'CAD', 'SIG'], pages: ['chaine'], sl: {
    paire: who_('Ce qui laisserait passer une archive remplacée, même si la nôtre est signée', ['D:SIG:2', 'D:CHA:3'], { 'D:SIG:1': 'Cette phrase dit ce que prouve une signature. Il faut celle qui parle de la vérification.' }),
    neuf: who_('Ce qui rend le runner actuel dangereux', ['D:CHA:1'], { 'D:CHA:5': 'C\'est un vrai défaut, mais il concerne les secrets.' }),
    av: who_('Ce que sait reconnaître l\'antivirus du runner', ['D:SIG:3'], {}),
    comi: who_('La règle à relire avant de demander un accord à chaque assemblage', ['D:CAD:3'], { 'D:CAD:4': 'La relecture reste, en effet. Le comité est un accord de plus, et il fait perdre autre chose.' }) } },
  8: { t: 'Avant le 14 août', d: '2027-08-12', docs: ['OUV', 'GAL', 'LIM'], pages: ['code', 'tempo', 'resultats', 'rapport'], sl: {} },
};
FIL.WAIT = { rien: ['Attendre le correctif du fabricant', 'Trois semaines sans rien changer.'], ferm: ['Fermer le portique 3', 'Les trois autres restent ouverts.'], filt: ['Filtrer la longueur au concentrateur', 'Un badge trop long n\'atteint plus aucun lecteur.'], redm: ['Redémarrer les lecteurs chaque soir', 'Chaque journée commence sur un lecteur propre.'] };
FIL.CARDS = [['CARON-LINA', 1], ['ROCHE-MAXIME-01', 1], ['X'.repeat(16), 0], ['X'.repeat(19), 0], ['ROCHE-MAXIME-01-999', 0], ['X'.repeat(41), 0]];
/* Six badges face au lecteur corrigé, puis face au filtre provisoire devant le lecteur d'aujourd'hui. */
FIL.readRes = L => FIL.CARDS.map(([t, k]) => { const m = FIL.memRun(t, L.rd.copy, L.rd.can); return { t, k, m, ok: m.open === !!k && !m.crash }; });
FIL.waitRes = L => { const v = L.rd.wait, n = +L.rd.len || 0; return FIL.CARDS.map(([t, k]) => { if (v === 'filt' && t.length > n) return { t, k, stop: 1, ok: !k }; const m = FIL.memRun(t, 'strcpy', false); return { t, k, m, ok: m.open === !!k && !m.crash }; }); };
FIL.rdSig = L => JSON.stringify([L.rd.copy, L.rd.can, L.rd.wait, L.rd.len]);
FIL.REP = { dec: { ouv: 'Ouvrir le 14, avec le module corrigé et l\'archive de notre runner', gal: 'Ouvrir le 14, avec l\'archive prête à installer du studio', tard: 'Reporter l\'ouverture de tout Strapontin au 28 août', test: 'Ouvrir le 14, et corriger les failles après le premier match' },
  st: { code: ['Les failles trouvées sont corrigées, et des essais le montrent', ['R:tests'], 'Il faut le résultat de tes essais, sur le code d\'aujourd\'hui.'], ord: ['Deux partenaires ne peuvent plus prendre le même salon', ['R:ordres'], 'Les essais livrés n\'envoient qu\'une demande. Rejoue tous les ordres.'], art: ['Ce qui part en production vient de notre runner et du code relu', ['R:archive'], 'Il faut le résultat de la vérification de l\'archive.'], lim: ['Ce que l\'on n\'a pas pu vérifier, qui s\'en occupe, et quand', ['D:LIM:1', 'D:LIM:2', 'D:LIM:3'], 'Cherche ce qui n\'a pas été essayé.'] } };

// ===================================================================== 12. état, preuves, gestes
FIL.sc = L => FIL.SC[L.n];
FIL.files = L => (L.fs ? Object.fromEntries(Object.keys(L.fs).filter(p => p.startsWith(FIL.REPO + '/') && !p.includes('/.git/')).map(p => [p.slice(FIL.REPO.length + 1), L.fs[p]])) : FIL.FILES[L.n]());
FIL.REPO = '/home/admin/strapontin';
/* Ce que le banc de tempo rejoue dans ce dossier. */
FIL.temCfg = L => (L.n === 8 ? { files: FIL.files(L), reqs: [['POST', '/api/salons/2/reserver', { h: J('jeton-toile'), json: { convives: 8 } }], ['POST', '/api/salons/2/reserver', { h: J('jeton-voile'), json: { convives: 5 } }]], who: ['Toile & Cie', 'Voile Ouest'], key: 'sal', see: t => [['Salon Atlas', t.salons[1].etat], ['Réservations du salon Atlas', t.reservations.filter(r => r.salon === 2).length]], bad: t => t.reservations.filter(r => r.salon === 2).length > 1, none: t => t.reservations.filter(r => r.salon === 2).length < 1, what: 'deux réservations pour un seul salon' }
  : { files: { ...FIL.FILES[2](), 'app/cagnotte.py': FIL.CFIX[L.tem.fix][2] }, reqs: [FIL.RETRAIT('garcin', 4000), FIL.RETRAIT('garcin', 4000)], who: ['Premier appui', 'Second appui'], key: 'gar', see: t => [['Cagnotte de M. Garcin', num(t.abonnes[3].cagnotte / 100) + ' €'], ['Virements envoyés', t.virements.length]], bad: t => t.virements.length > 1, none: t => t.virements.length < 1, what: 'deux virements pour une seule cagnotte' });
FIL.temRun = L => { const c = FIL.temCfg(L); return { c, ...FIL.interleave(c.files, FIL.DATA, c.reqs, L.tem.s) }; };
FIL.temAll = L => { const c = FIL.temCfg(L), o = FIL.orders(c.files, FIL.DATA, c.reqs, c.key); return { n: o.length, two: o.filter(x => c.bad(x.t)), zero: o.filter(x => c.none(x.t)), stuck: o.filter(x => x.stuck).length, down: !!FIL.boot(c.files, FIL.DATA) }; };
FIL.codeSig = L => hash(JSON.stringify(Object.entries(FIL.files(L)).filter(([k]) => /\.(py|txt)$/.test(k)).sort()), 12);
FIL.temSig = L => (L.n === 8 ? FIL.codeSig(L) : L.tem.fix);
FIL.ref = (L, r) => {
  const [k, a, b] = String(r || '').split(':'); if (k === 'D') { const d = FIL.DOCS[a]; return d && FIL.sc(L).docs.includes(a) && d.lines[b - 1] ? { t: d.lines[b - 1], from: d.t } : null; }
  if (k === 'C') { const f = FIL.files(L)[a], l = f && f.split('\n')[b - 1]; return l != null && l.trim() ? { t: l.trim(), from: `${a}, ligne ${b}`, code: 1 } : null; }
  if (k === 'R') { const x = L.res[a]; return x ? { t: x.t, from: 'Résultat obtenu', old: !!x.sig && x.sig !== FIL.codeSig(L) } : null; } return null;
};
const RENV = { sast: ['D:CAL:1'], dast: ['D:CAL:2'], iast: ['D:CAL:3', 'D:MOY:1'], sca: [], autz: ['D:CAL:5'], rev: ['D:CAL:5', 'D:MOY:1'] };
FIL.valid = (L, key) => { const [k, a] = key.split('|'), s = FIL.sc(L); if (k === 'sl') return a === 'ren' && L.n === 4 ? RENV[L.plan.ren] || [] : s.sl[a] ? s.sl[a][1] : []; if (k === 'hyp') return s.hyp[a] ? s.hyp[a][2] : []; if (k === 'tri') return FIL.ALERT[a].pf; if (k === 'rep') return FIL.REP.st[a][1]; return []; };
FIL.has = (L, key) => { const r = L.pf[key]; if (!r || !FIL.valid(L, key).includes(r)) return false; const x = FIL.ref(L, r); return !!x && !x.old; };
/* Pourquoi cette preuve ne suffit pas : dit après coup, seulement quand la décision elle-même est prise ou rejouée. */
FIL.proofNote = (L, key) => { const r = L.pf[key]; if (!r || FIL.has(L, key)) return ''; const [k, a] = key.split('|'), s = FIL.sc(L), x = FIL.ref(L, r); if (x && x.old) return 'Le code a changé depuis ce résultat. Refais l\'essai.'; if (k === 'sl') { if (L.n === 4 && a === 'ren') return !L.plan.ren ? 'Choisis d\'abord ce que tu laisses de côté.' : 'Cette ligne ne parle pas du prix ou de la limite de cet outil.'; return (s.sl[a][2] || {})[r] || 'Cette ligne est vraie. Elle ne répond pas à cette question.'; } if (k === 'hyp') return L.hyp[a] ? 'Cette ligne ne permet pas de conclure ainsi.' : ''; if (k === 'tri') return L.tri[a] ? (r[0] === 'C' ? 'Cette ligne ne tranche pas. Cherche celle qui montre d\'où vient la donnée, ou ce qu\'elle vaut.' : 'Cette phrase ne tranche pas cette alerte.') : ''; if (k === 'rep') return FIL.REP.st[a][2]; return ''; };
FIL.usedBy = (L, r) => Object.values(L.pf).includes(r);
FIL.progress = L => { const s = FIL.sc(L), P = [], cnt = (pre, ks) => ks.filter(k => L.pf[pre + '|' + k]).length; const add = (t, go, n, tot) => P.push({ t, go, n, tot, ok: n >= tot });
  if (L.n === 2) { add('Débordement reproduit', 'memoire', Math.min(2, L.mem.hist.length), 2); add('Double retrait reproduit', 'tempo', L.tem.keep ? 1 : 0, 1); add('Lecteur : correction et attente', 'lecteur', (L.rd.run ? 1 : 0) + (L.rd.wait ? 1 : 0), 2); add('Retrait : correction rejouée', 'retrait', L.tem.run ? 1 : 0, 1); add('Constats, avec leur trace', 'constats', cnt('hyp', Object.keys(s.hyp)) + cnt('sl', Object.keys(s.sl)), 6); }
  if (L.n === 4) { add('Plan rejoué', 'plan', L.plan.run ? 1 : 0, 1); add('Ce que tu laisses de côté', 'plan', (L.plan.ren ? 1 : 0) + cnt('sl', ['ren']), 2); add('Alertes triées, avec leur ligne', 'tri', Object.keys(FIL.ALERT).filter(k => L.tri[k] && L.pf['tri|' + k]).length, 6); }
  if (L.n === 7) { add('Chaîne équipée et attaquée', 'chaine', L.ch.run ? 1 : 0, 1); add('Choix justifiés', 'chaine', cnt('sl', Object.keys(s.sl)), 4); }
  if (L.n === 8) { add('Résultats obtenus', 'resultats', Object.keys(L.res).length, 3); add('Page pour la direction', 'rapport', (L.rep.dec ? 1 : 0) + cnt('rep', Object.keys(FIL.REP.st)), 5); } return P; };
FIL.createLab = spec => {
  const n = (spec && spec.n) || 1; return { v: 1, n, lab: (spec && spec.id) || 'ciscode-1', today: FIL.SC[n].d, hand: null, pf: {}, ev: [], res: {}, ui: { route: 'home' }, lens: [], file: null, mem: { txt: '', copy: 'strcpy', can: false, hist: [] }, rd: { copy: 'strcpy', can: false, wait: '', len: '', run: '' }, tem: { s: '', fix: 'actuel', keep: '', run: '' }, hyp: {}, mat: [], api: { sel: '', seen: [] }, cmp: { v: {}, tried: [] }, his: { sel: '', seen: [] }, val: { k: 'noir', seen: [] }, fuz: { copy: 'strcpy', can: false, runs: 0 }, lng: { k: 'c', i: 2, seen: [] }, dst: { txt: 'Lucia D\'Angelo', on: [] }, plan: { w: {}, ren: '', run: '' }, tri: {}, ch: { on: [], run: '' }, pol: { by: 'ip', def: 'oui', run: false }, rep: { dec: '', sent: '' }, R: {} };
};
const log = (L, t) => { L.ev.push({ t }); if (L.ev.length > 120) L.ev.shift(); };
FIL.log = log;
const pick = (o, v, m) => (v === '' || v in o ? v : err(m || 'Choix inconnu.'));
const OPS = {
  'hand.take': (L, { ref }) => { if (L.hand === ref) { L.hand = null; return; } if (!FIL.ref(L, ref)) err('Cette ligne n\'existe pas dans le dossier.'); L.hand = ref; }, 'hand.drop': L => { L.hand = null; },
  'pf.put': (L, { key }) => { if (!L.hand) err('Prends d\'abord une ligne.'); L.pf[key] = L.hand; log(L, `Preuve posée : ${FIL.ref(L, L.hand).from}.`); L.hand = null; }, 'pf.del': (L, { key }) => { delete L.pf[key]; },
  'lens.set': (L, { t }) => { if (!['sast', 'dast', 'iast', 'sca'].includes(t)) err('Analyse inconnue.'); L.lens = L.lens.includes(t) ? L.lens.filter(x => x !== t) : L.lens.concat(t); }, 'file.set': (L, { f }) => { L.file = f; },
  'api.see': (L, { k }) => { const [w, q] = String(k).split('|'); if (!(w in FIL.APIW) || !FIL.APIT[q]) err('Demande inconnue.'); L.api.sel = k; if (!L.api.seen.includes(k)) L.api.seen.push(k); },
  'cmp.set': (L, { n, v }) => { if (!FIL.PKG[n] || !FIL.PKG[n].v.includes(v)) err('Version inconnue.'); L.cmp.v[n] = v; const r = FIL.cmpRes(L), k = r.ok ? 'ok' : r.miss ? 'casse' : 'faille'; if (!L.cmp.tried.includes(k)) L.cmp.tried.push(k); },
  'his.see': (L, { h }) => { if (!FIL.story().some(x => x.h === h)) err('Enregistrement inconnu.'); L.his.sel = h; if (!L.his.seen.includes(h)) L.his.seen.push(h); },
  'fuz.set': (L, a) => { if (a.copy) L.fuz.copy = pick(FIL.COPY, a.copy); if (a.can != null) L.fuz.can = !!a.can; L.fuz.runs = 0; }, 'fuz.run': L => { L.fuz.runs = Math.min(400, L.fuz.runs + 40); log(L, `Essais au hasard : ${L.fuz.runs} badges envoyés.`); },
  'lng.set': (L, a) => { if (a.k) { if (!FIL.LANG[a.k]) err('Langage inconnu.'); L.lng.k = a.k; } if (a.i != null) L.lng.i = Math.max(0, Math.min(9, +a.i || 0)); const z = L.lng.k + (L.lng.i > 3 ? '!' : ''); if (!L.lng.seen.includes(z)) L.lng.seen.push(z); },
  'val.set': (L, { k }) => { if (!FIL.VAL[k]) err('Règle inconnue.'); L.val.k = k; if (!L.val.seen.includes(k)) L.val.seen.push(k); },
  'mat.set': (L, { k }) => { if (!FIL.FLAW[k]) err('Défaut inconnu.'); if (!L.mat.includes(k)) L.mat.push(k); }, 'dst.set': (L, a) => { if (a.txt != null) L.dst.txt = String(a.txt).slice(0, 60); if (a.k) { if (!['sql', 'html', 'sh'].includes(a.k)) err('Destinataire inconnu.'); L.dst.on = L.dst.on.includes(a.k) ? L.dst.on.filter(x => x !== a.k) : L.dst.on.concat(a.k); } },
  'mem.set': (L, a) => { if (a.txt != null) L.mem.txt = String(a.txt).replace(/[^\x20-\x7e]/g, '').slice(0, 60); if (a.copy) L.mem.copy = pick(FIL.COPY, a.copy); if (a.can != null) L.mem.can = !!a.can; },
  'mem.run': L => { const t = L.mem.txt; if (!t) err('Écris d\'abord un badge.'); const m = FIL.memRun(t, L.mem.copy, L.mem.can); L.mem.hist.unshift({ n: t.length, copy: L.mem.copy, can: L.mem.can, by: m.by, open: m.open, crash: m.crash }); L.mem.hist = L.mem.hist.slice(0, 10); log(L, `Banc mémoire : badge de ${t.length} caractères, ${m.crash ? 'lecteur arrêté' : m.open ? 'portique ouvert' : 'portique fermé'}.`); },
  'rd.set': (L, a) => { if (a.copy != null) L.rd.copy = pick(FIL.COPY, a.copy); if (a.can != null) L.rd.can = !!a.can; if (a.wait != null) L.rd.wait = pick(FIL.WAIT, a.wait); if (a.len != null) { const v = String(a.len).trim(); if (v && !/^\d{1,2}$/.test(v)) err('Une longueur en caractères, de 1 à 99.'); L.rd.len = v; } },
  'rd.run': L => { L.rd.run = FIL.rdSig(L); log(L, 'Six badges présentés au lecteur corrigé, puis au dispositif provisoire.'); },
  'tem.step': (L, { p }) => { const r = FIL.temRun(L), q = r.P.find(x => x.id === p); if (!q) err('Demande inconnue.'); if (!q.nx) err('Cette demande est terminée.'); if (!q.can) err('Elle attend : l\'autre demande a réservé l\'écriture.'); L.tem.s += p; }, 'tem.back': L => { L.tem.s = L.tem.s.slice(0, -1); }, 'tem.reset': L => { L.tem.s = ''; }, 'tem.load': (L, { s }) => { L.tem.s = String(s).replace(/[^AB]/g, '').slice(0, 24); },
  'tem.keep': L => { const r = FIL.temRun(L); if (!r.over) err('Va jusqu\'au bout des deux demandes avant de garder cet ordre.'); L.tem.keep = JSON.stringify([L.tem.fix, L.tem.s]); log(L, `Ordre gardé : ${L.tem.s.split('').join(' ')}.`); },
  'tem.fix': (L, { v }) => { L.tem.fix = pick(FIL.CFIX, v) || 'actuel'; L.tem.s = ''; }, 'tem.all': L => { const a = FIL.temAll(L); if (a.down) err('L\'application ne démarre pas. Corrige d\'abord le code au terminal.'); L.tem.run = FIL.temSig(L); log(L, `${a.n} ordres rejoués : ${a.two.length} fautif${a.two.length > 1 ? 's' : ''}.`); if (L.n === 8) { const ok = !a.two.length && !a.zero.length && !a.stuck; if (ok) L.res.ordres = { t: `${a.n} ordres rejoués, aucun salon pris deux fois.`, sig: FIL.codeSig(L) }; else delete L.res.ordres; } },
  'hyp.set': (L, { k, v }) => { if (!FIL.sc(L).hyp || !FIL.sc(L).hyp[k]) err('Hypothèse inconnue.'); L.hyp[k] = ['', 'oui', 'non', 'nsp'].includes(v) ? v : err('Choix inconnu.'); },
  'plan.set': (L, { k, v }) => { if (!FIL.TOOLS[k]) err('Outil inconnu.'); if (v && !FIL.WHEN[v]) err('Moment inconnu.'); if (k === 'regl' && v && !L.plan.w.sast) err('Régler le SAST suppose d\'avoir choisi le SAST.'); if (v) L.plan.w[k] = v; else delete L.plan.w[k]; if (k === 'sast' && !v) delete L.plan.w.regl; if (v && L.plan.ren === k) L.plan.ren = ''; },
  'plan.ren': (L, { v }) => { if (v && !FIL.TOOLS[v]) err('Outil inconnu.'); if (v && L.plan.w[v]) err('Cet outil est dans ton plan.'); L.plan.ren = v; }, 'plan.run': L => { L.plan.run = FIL.planSig(L); log(L, 'Plan de contrôle rejoué sur les huit défauts semés.'); },
  'tri.set': (L, { k, v }) => { if (!FIL.ALERT[k]) err('Alerte inconnue.'); L.tri[k] = pick(FIL.VERD, v); },
  'ch.put': (L, { c, s }) => { const C = FIL.CHC[c]; if (!C) err('Contrôle inconnu.'); if (C.s !== s) err(`« ${C.t} » n'a pas de prise ici. Demande-toi quelle machine l'applique.`); if (!L.ch.on.includes(c)) L.ch.on.push(c); }, 'ch.del': (L, { c }) => { L.ch.on = L.ch.on.filter(x => x !== c); }, 'ch.run': L => { L.ch.run = FIL.chSig(L); const r = FIL.chRes(L); log(L, `Neuf attaques jouées : ${r.at.filter(a => a.ok).length} arrêtées.`); },
  'pol.set': (L, a) => { if (a.by) L.pol.by = a.by === 'tag' ? 'tag' : 'ip'; if (a.def) L.pol.def = a.def === 'non' ? 'non' : 'oui'; L.pol.run = false; }, 'pol.run': L => { L.pol.run = true; },
  'rep.dec': (L, { v }) => { L.rep.dec = pick(FIL.REP.dec, v); }, 'rep.send': L => { if (!L.rep.dec) err('Il manque la décision.'); const m = Object.keys(FIL.REP.st).filter(k => !L.pf['rep|' + k]); if (m.length) err('Il reste une phrase sans preuve.'); L.rep.sent = JSON.stringify([L.rep.dec, Object.keys(FIL.REP.st).map(k => L.pf['rep|' + k])]); log(L, 'Page envoyée à Karim et à Gérard Blanc.'); },
};
FIL.repSig = L => JSON.stringify([L.rep.dec, Object.keys(FIL.REP.st).map(k => L.pf['rep|' + k])]);
FIL.act = (L, op, a) => { const f = OPS[op]; if (!f) err('Opération inconnue : ' + op); return f(L, a || {}); };
FIL.OPS = Object.keys(OPS);
FIL.put = (L, key, ref) => { L.hand = null; FIL.act(L, 'hand.take', { ref }); FIL.act(L, 'pf.put', { key }); };
FIL.snapshot = L => JSON.stringify(L);
FIL.restore = (spec, json) => { const b = (G.FIL.make || FIL.createLab)(spec || {}); let o; try { o = typeof json === 'string' ? JSON.parse(json) : json; } catch (e) { return b; } return o && o.lab === b.lab ? Object.assign(b, clone(o)) : b; };

FIL.api = { act: FIL.act, put: FIL.put, has: FIL.has };
frAll(FIL.DOCS);
if (typeof module !== 'undefined') module.exports = FIL;
})(typeof window !== 'undefined' ? window : globalThis);

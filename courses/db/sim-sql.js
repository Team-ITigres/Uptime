/* Uptime · Bases de données pour l'admin — moteur SQL d'administration (suite de sim.js) : lexer et parseur, expressions,
   SELECT sur les catalogues, commandes PostgreSQL (rôles, droits, paramètres, maintenance, COPY), méta-commandes psql,
   T-SQL d'exploitation SQL Server (sauvegarde, restauration, connexions, groupe de disponibilité), formats psql et sqlcmd. */
(function (G) {
'use strict';
const X = G.DBX, PG = X.pg, MS = X.ms, FS = X.fs, F = X.F, T = X.T, clone = X.clone, p2 = X.p2, SEG = X.SEG, PSET = X.PSET, PGV = X.PGV, PGFULL = X.PGFULL, TU = X.TU;

// =====================================================================================================  moteur SQL : lexer, expressions, SELECT (catalogues et tables d'administration)
class SqlErr extends Error { constructor(m, o = {}) { super(m); Object.assign(this, o); } }
X.SqlErr = SqlErr;
X.lex = (sql, dial) => {
  const out = []; let i = 0; const n = sql.length;
  while (i < n) {
    const c = sql[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '-' && sql[i + 1] === '-') { while (i < n && sql[i] !== '\n') i++; continue; }
    if (c === '/' && sql[i + 1] === '*') { const j = sql.indexOf('*/', i + 2); i = j < 0 ? n : j + 2; continue; }
    const pos = i;
    if (c === "'" || ((c === 'N' || c === 'n' || c === 'E' || c === 'e') && sql[i + 1] === "'")) {
      if (c !== "'") i++; let s = ''; i++;
      while (i < n) { if (sql[i] === "'") { if (sql[i + 1] === "'") { s += "'"; i += 2; continue; } break; } s += sql[i++]; }
      if (i >= n) throw new SqlErr('unterminated quoted string at or near "' + sql.slice(pos, pos + 20) + '"', { pos, unterminated: true });
      i++; out.push({ t: 'str', v: s, pos }); continue;
    }
    if (c === '"' || (c === '[' && dial === 'ms')) {
      const end = c === '"' ? '"' : ']'; let s = ''; i++;
      while (i < n && sql[i] !== end) s += sql[i++];
      i++; out.push({ t: 'qid', v: s, pos }); continue;
    }
    if (/\d/.test(c) || (c === '.' && /\d/.test(sql[i + 1] || ''))) { let s = ''; while (i < n && /[\d.]/.test(sql[i])) s += sql[i++]; if (/[eE]/.test(sql[i] || '') && /[\d+-]/.test(sql[i + 1] || '')) { s += sql[i++]; while (/[\d+-]/.test(sql[i] || '')) s += sql[i++]; } out.push({ t: 'num', v: +s, raw: s, pos }); continue; }
    if (/[A-Za-z_@#\u00C0-\u017F]/.test(c)) { let s = ''; while (i < n && /[\w@#$\u00C0-\u017F]/.test(sql[i])) s += sql[i++]; out.push({ t: s.startsWith('@') ? 'var' : 'id', v: s, u: s.toUpperCase(), pos }); continue; }
    const two = sql.slice(i, i + 2);
    if (['::', '<>', '!=', '<=', '>=', '||', '=>'].includes(two)) { out.push({ t: 'op', v: two, pos }); i += 2; continue; }
    if ('(),;.*+-/%=<>[]{}:'.includes(c)) { out.push({ t: 'op', v: c, pos }); i++; continue; }
    if (c === '\\') { out.push({ t: 'op', v: c, pos }); i++; continue; }
    throw new SqlErr(`syntax error at or near "${c}"`, { pos });
  }
  return out;
};
// Parseur à descente récursive
function Parser(toks, dial, src) { this.k = toks; this.i = 0; this.d = dial; this.src = src; }
Parser.prototype = {
  peek(o = 0) { return this.k[this.i + o]; },
  is(v, o = 0) { const t = this.k[this.i + o]; return !!t && ((t.t === 'id' && t.u === v) || (t.t === 'op' && t.v === v)); },
  eat(v) { if (this.is(v)) { return this.k[this.i++]; } return null; },
  need(v) { const t = this.eat(v); if (!t) this.fail(); return t; },
  fail(t) { t = t || this.peek(); if (!t) throw new SqlErr('syntax error at end of input', { pos: this.src.length }); throw new SqlErr(`syntax error at or near "${t.t === 'str' ? "'" + t.v + "'" : t.t === 'qid' ? (this.d === 'ms' ? '[' + t.v + ']' : '"' + t.v + '"') : t.raw || t.v}"`, { pos: t.pos, near: t.raw || t.v }); },
  ident() { const t = this.peek(); if (t && (t.t === 'id' || t.t === 'qid')) { this.i++; return t.t === 'qid' ? t.v : (this.d === 'pg' ? t.v.toLowerCase() : t.v); } this.fail(); },
  name() { const p = [this.ident()]; while (this.is('.')) { this.i++; if (this.is('.')) { p.push('dbo'); continue; } p.push(this.ident()); } return p; },
  expr() { return this.or(); },
  or() { let a = this.and(); while (this.eat('OR')) a = { k: 'bin', op: 'OR', a, b: this.and() }; return a; },
  and() { let a = this.not(); while (this.eat('AND')) a = { k: 'bin', op: 'AND', a, b: this.not() }; return a; },
  not() { if (this.eat('NOT')) return { k: 'un', op: 'NOT', a: this.not() }; return this.cmp(); },
  cmp() {
    let a = this.cat();
    for (;;) {
      const t = this.peek(); if (!t) return a;
      if (t.t === 'op' && ['=', '<>', '!=', '<', '>', '<=', '>='].includes(t.v)) { this.i++; a = { k: 'bin', op: t.v === '!=' ? '<>' : t.v, a, b: this.cat() }; continue; }
      if (this.is('IS')) { this.i++; const not = !!this.eat('NOT'); if (this.eat('NULL')) { a = { k: 'isnull', a, not }; continue; } if (this.eat('TRUE')) { a = { k: 'bin', op: not ? '<>' : '=', a, b: { k: 'lit', v: true } }; continue; } if (this.eat('FALSE')) { a = { k: 'bin', op: not ? '<>' : '=', a, b: { k: 'lit', v: false } }; continue; } this.fail(); }
      const not = this.is('NOT') && (this.is('LIKE', 1) || this.is('ILIKE', 1) || this.is('IN', 1) || this.is('BETWEEN', 1)); if (not) this.i++;
      if (this.is('LIKE') || this.is('ILIKE')) { const ci = this.peek().u === 'ILIKE'; this.i++; a = { k: 'like', a, b: this.cat(), not, ci }; continue; }
      if (this.eat('IN')) { this.need('('); const list = [this.expr()]; while (this.eat(',')) list.push(this.expr()); this.need(')'); a = { k: 'in', a, list, not }; continue; }
      if (this.eat('BETWEEN')) { const lo = this.cat(); this.need('AND'); a = { k: 'between', a, lo, hi: this.cat(), not }; continue; }
      return a;
    }
  },
  cat() { let a = this.add(); while (this.is('||')) { this.i++; a = { k: 'bin', op: '||', a, b: this.add() }; } return a; },
  add() { let a = this.mul(); for (;;) { if (this.is('+') || this.is('-')) { const op = this.k[this.i++].v; a = { k: 'bin', op, a, b: this.mul() }; } else return a; } },
  mul() { let a = this.unary(); for (;;) { if (this.is('*') || this.is('/') || this.is('%')) { const op = this.k[this.i++].v; a = { k: 'bin', op, a, b: this.unary() }; } else return a; } },
  unary() { if (this.eat('-')) return { k: 'un', op: '-', a: this.unary() }; if (this.eat('+')) return this.unary(); return this.post(); },
  post() { let a = this.prim(); while (this.is('::')) { this.i++; let ty = this.ident(); while (this.peek() && this.peek().t === 'id' && /^(PRECISION|VARYING|ZONE|WITH|TIME)$/.test(this.peek().u)) ty += ' ' + this.ident(); if (this.eat('[')) { this.need(']'); ty += '[]'; } if (this.eat('(')) { while (!this.eat(')')) this.i++; } a = { k: 'cast', a, ty: ty.toLowerCase() }; } return a; },
  prim() {
    const t = this.peek(); if (!t) this.fail();
    if (t.t === 'num') { this.i++; return { k: 'lit', v: t.v, raw: t.raw }; }
    if (t.t === 'str') { this.i++; return { k: 'lit', v: t.v, str: true }; }
    if (t.t === 'var') { this.i++; return { k: 'var', n: t.v.toUpperCase() }; }
    if (t.t === 'op' && t.v === '(') { this.i++; if (this.is('SELECT')) { const s = this.select(); this.need(')'); return { k: 'sub', s }; } const e = this.expr(); this.need(')'); return e; }
    if (t.t === 'op' && t.v === '*') { this.i++; return { k: 'star' }; }
    if (t.t === 'id' || t.t === 'qid') {
      if (t.t === 'id') {
        if (t.u === 'NULL') { this.i++; return { k: 'lit', v: null }; }
        if (t.u === 'TRUE' || t.u === 'FALSE') { this.i++; return { k: 'lit', v: t.u === 'TRUE' }; }
        if (t.u === 'CASE') { this.i++; const whens = []; let base = null; if (!this.is('WHEN')) base = this.expr(); while (this.eat('WHEN')) { const c = this.expr(); this.need('THEN'); whens.push([c, this.expr()]); } let els = null; if (this.eat('ELSE')) els = this.expr(); this.need('END'); return { k: 'case', base, whens, els }; }
        if (t.u === 'CAST' && this.is('(', 1)) { this.i += 2; const a = this.expr(); this.need('AS'); let ty = this.ident(); if (this.eat('(')) { while (!this.eat(')')) this.i++; } this.need(')'); return { k: 'cast', a, ty: ty.toLowerCase() }; }
        if (t.u === 'INTERVAL' && this.peek(1) && this.peek(1).t === 'str') { this.i += 2; return { k: 'lit', v: X.parseIv(this.k[this.i - 1].v) }; }
        if (/^(CURRENT_TIMESTAMP|CURRENT_USER|SESSION_USER|CURRENT_DATE|LOCALTIMESTAMP|USER)$/.test(t.u) && !this.is('(', 1)) { this.i++; return { k: 'fn', n: t.u.toLowerCase(), args: [] }; }
      }
      const p = this.name();
      if (this.is('(')) {
        this.i++; const f = { k: 'fn', n: p.join('.').toLowerCase(), args: [] };
        if (this.eat('*')) f.star = true; else if (!this.is(')')) { if (this.eat('DISTINCT')) f.distinct = true; f.args.push(this.expr()); while (this.eat(',')) f.args.push(this.expr()); }
        this.need(')');
        if (this.eat('OVER')) { this.need('('); let d = 1; while (d) { if (this.is('(')) d++; if (this.is(')')) d--; this.i++; } }
        return f;
      }
      if (this.is('.') && this.is('*', 1)) { this.i += 2; return { k: 'star', tbl: p.join('.') }; }
      return { k: 'col', p };
    }
    this.fail();
  },
  select() {
    this.need('SELECT'); const s = { k: 'select', cols: [] };
    if (this.eat('DISTINCT')) s.distinct = true;
    if (this.d === 'ms' && this.eat('TOP')) { const par = this.eat('('); s.limit = this.peek().v; this.i++; if (par) this.need(')'); }
    do {
      const e = this.expr(); let as = null;
      if (this.eat('AS')) as = this.ident(); else if (this.peek() && (this.peek().t === 'qid' || (this.peek().t === 'id' && !/^(FROM|WHERE|GROUP|ORDER|LIMIT|OFFSET|HAVING|UNION|INTO|JOIN|ON|INNER|LEFT|RIGHT|FULL|CROSS)$/.test(this.peek().u)))) as = this.ident();
      else if (this.d === 'ms' && this.peek() && this.peek().t === 'str') { as = this.peek().v; this.i++; }
      s.cols.push({ e, as });
    } while (this.eat(','));
    if (this.eat('FROM')) {
      s.from = this.source(); s.joins = [];
      for (;;) {
        let type = null;
        if (this.eat(',')) { s.joins.push({ type: 'cross', src: this.source() }); continue; }
        if (this.is('JOIN') || this.is('INNER')) { this.eat('INNER'); this.need('JOIN'); type = 'inner'; }
        else if (this.is('LEFT') || this.is('RIGHT') || this.is('FULL')) { type = this.k[this.i++].u.toLowerCase(); this.eat('OUTER'); this.need('JOIN'); }
        else if (this.is('CROSS')) { this.i++; this.need('JOIN'); s.joins.push({ type: 'cross', src: this.source() }); continue; }
        else break;
        const src = this.source(); this.need('ON'); s.joins.push({ type, src, on: this.expr() });
      }
    }
    if (this.eat('WHERE')) s.where = this.expr();
    if (this.eat('GROUP')) { this.need('BY'); s.group = [this.expr()]; while (this.eat(',')) s.group.push(this.expr()); }
    if (this.eat('HAVING')) s.having = this.expr();
    if (this.eat('ORDER')) { this.need('BY'); s.order = []; do { const e = this.expr(); let desc = false; if (this.eat('DESC')) desc = true; else this.eat('ASC'); if (this.eat('NULLS')) this.i++; s.order.push({ e, desc }); } while (this.eat(',')); }
    if (this.d === 'pg' && this.eat('LIMIT')) { s.limit = this.peek().t === 'num' ? this.k[this.i++].v : (this.eat('ALL'), null); }
    if (this.eat('OFFSET')) { s.offset = this.k[this.i++].v; this.eat('ROWS'); if (this.d === 'ms' && this.eat('FETCH')) { this.i++; s.limit = this.k[this.i++].v; this.i += 2; } }
    return s;
  },
  source() {
    if (this.is('(')) { this.i++; const sub = this.select(); this.need(')'); this.eat('AS'); return { sub, as: this.ident() }; }
    const p = this.name(); let args = null;
    if (this.is('(')) { this.i++; args = []; if (!this.is(')')) { args.push(this.expr()); while (this.eat(',')) args.push(this.expr()); } this.need(')'); }
    let as = null; if (this.eat('AS')) as = this.ident(); else if (this.peek() && (this.peek().t === 'qid' || (this.peek().t === 'id' && !/^(WHERE|GROUP|ORDER|LIMIT|OFFSET|JOIN|INNER|LEFT|RIGHT|FULL|CROSS|ON|HAVING|UNION|WITH)$/.test(this.peek().u)))) as = this.ident();
    return { p, args, as };
  },
};
X.Parser = Parser;
X.parseIv = s => { let ms = 0; String(s).replace(/(-?\d+(?:\.\d+)?)\s*(ms|milliseconds?|s|secs?|seconds?|min|mins|minutes?|h|hours?|d|days?)/gi, (m, v, u) => { u = u.toLowerCase(); ms += +v * (u.startsWith('ms') || u.startsWith('milli') ? 1 : u.startsWith('s') ? 1000 : u.startsWith('min') ? 60000 : u.startsWith('h') ? 3600000 : 86400000); return ''; }); const m = /^(\d+):(\d+):(\d+)/.exec(s); if (m) ms += (+m[1] * 3600 + +m[2] * 60 + +m[3]) * 1000; return { $: 'iv', v: ms }; };

// ------------------------------------------------------------------------------- valeurs, comparaison, formatage
const isT = (v, k) => v && typeof v === 'object' && v.$ === k;
const num = v => v == null ? null : typeof v === 'number' ? v : isT(v, 'num') ? v.v : isT(v, 'lsn') ? v.v : typeof v === 'boolean' ? +v : typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim()) ? +v : v;
X.cmpv = (a, b, ci) => {
  if (a == null || b == null) return null;
  if (isT(a, 'ts') || isT(b, 'ts')) { const x = isT(a, 'ts') ? a.v : X.parseTime(a + ' 00:00:00'.slice(String(a).length > 10 ? 99 : 0)) ?? X.parseTime(a), y = isT(b, 'ts') ? b.v : X.parseTime(String(b).length <= 10 ? b + ' 00:00:00' : b); return x - y; }
  if (isT(a, 'iv') || isT(b, 'iv')) return (isT(a, 'iv') ? a.v : X.parseIv(a).v) - (isT(b, 'iv') ? b.v : X.parseIv(b).v);
  if (isT(a, 'lsn') || isT(b, 'lsn')) return (isT(a, 'lsn') ? a.v : X.parseLsn(a)) - (isT(b, 'lsn') ? b.v : X.parseLsn(b));
  const x = num(a), y = num(b);
  if (typeof x === 'number' && typeof y === 'number') return x - y;
  const s = String(isT(a, 'num') ? a.v : a), t = String(isT(b, 'num') ? b.v : b);
  return ci ? s.toLowerCase().localeCompare(t.toLowerCase()) : s < t ? -1 : s > t ? 1 : 0;
};
X.ivStr = ms => { const neg = ms < 0; ms = Math.abs(ms); const d = Math.floor(ms / 86400000); ms -= d * 86400000; const h = Math.floor(ms / 3600000), mi = Math.floor(ms % 3600000 / 60000), s = Math.floor(ms % 60000 / 1000), u = String(Math.round((ms % 1000) * 1000) + (ms > 1000 ? (Math.floor(ms) * 13) % 1000 : 0)).padStart(6, '0').slice(0, 6); return (neg ? '-' : '') + (d ? `${d} day${d > 1 ? 's' : ''} ` : '') + `${p2(h)}:${p2(mi)}:${p2(s)}` + (+u ? '.' + u : ''); };
X.show = (v, dial) => {
  if (v == null) return dial === 'ms' ? 'NULL' : '';
  if (typeof v === 'boolean') return dial === 'ms' ? (v ? '1' : '0') : (v ? 't' : 'f');
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(+v.toFixed(6));
  if (isT(v, 'ts')) return dial === 'ms' ? F.sql(v.v) : F.pg(v.v);
  if (isT(v, 'iv')) return X.ivStr(v.v);
  if (isT(v, 'lsn')) return X.lsn(v.v);
  if (isT(v, 'mlsn')) return X.mlsn(v.v);
  if (isT(v, 'num')) return v.v.toFixed(v.sc);
  if (isT(v, 'arr')) return '{' + v.v.join(',') + '}';
  return String(v);
};
const isNumCol = v => typeof v === 'number' || isT(v, 'num') || isT(v, 'mlsn');

// ------------------------------------------------------------------------------- évaluation
X.evalE = (e, env) => {
  switch (e.k) {
    case 'lit': return e.v;
    case 'var': { const f = env.vars && env.vars[e.n]; if (f === undefined) throw new SqlErr(`Must declare the scalar variable "${e.n}".`, { msg: 137, lvl: 15 }); return typeof f === 'function' ? f() : f; }
    case 'col': return X.colOf(e.p, env);
    case 'star': return '*';
    case 'sub': { const r = X.select(e.s, env.ctx); return r.rows.length ? r.rows[0][0] : null; }
    case 'un': { const a = X.evalE(e.a, env); if (e.op === 'NOT') return a == null ? null : !a; const n = num(a); return n == null ? null : isT(a, 'iv') ? { $: 'iv', v: -a.v } : -n; }
    case 'isnull': { const a = X.evalE(e.a, env); return e.not ? a != null : a == null; }
    case 'in': { const a = X.evalE(e.a, env); if (a == null) return null; const r = e.list.some(x => X.cmpv(a, X.evalE(x, env), env.ci) === 0); return e.not ? !r : r; }
    case 'between': { const a = X.evalE(e.a, env); const r = X.cmpv(a, X.evalE(e.lo, env), env.ci) >= 0 && X.cmpv(a, X.evalE(e.hi, env), env.ci) <= 0; return e.not ? !r : r; }
    case 'like': { const a = X.evalE(e.a, env), b = X.evalE(e.b, env); if (a == null || b == null) return null; const re = new RegExp('^' + String(b).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.') + '$', e.ci || env.ci ? 'is' : 's'); const r = re.test(X.show(a, env.dial)); return e.not ? !r : r; }
    case 'cast': return X.cast(X.evalE(e.a, env), e.ty, env);
    case 'case': { const base = e.base ? X.evalE(e.base, env) : undefined; for (const [c, v] of e.whens) { const cv = X.evalE(c, env); if (base !== undefined ? X.cmpv(base, cv, env.ci) === 0 : !!cv) return X.evalE(v, env); } return e.els ? X.evalE(e.els, env) : null; }
    case 'fn': return X.callFn(e, env);
    case 'bin': {
      if (e.op === 'AND') { const a = X.evalE(e.a, env); if (a === false) return false; const b = X.evalE(e.b, env); return a == null || b == null ? (a === false || b === false ? false : null) : !!(a && b); }
      if (e.op === 'OR') { const a = X.evalE(e.a, env); if (a === true) return true; const b = X.evalE(e.b, env); return a || b ? true : a == null || b == null ? null : false; }
      const a = X.evalE(e.a, env), b = X.evalE(e.b, env);
      if (['=', '<>', '<', '>', '<=', '>='].includes(e.op)) { const c = X.cmpv(a, b, env.ci); if (c == null) return null; return { '=': c === 0, '<>': c !== 0, '<': c < 0, '>': c > 0, '<=': c <= 0, '>=': c >= 0 }[e.op]; }
      if (a == null || b == null) return null;
      if (e.op === '||') return X.show(a, env.dial) + X.show(b, env.dial);
      if (e.op === '+' && env.dial === 'ms' && (typeof a === 'string' || typeof b === 'string')) return X.show(a, 'ms') + X.show(b, 'ms');
      if (isT(a, 'ts') && isT(b, 'ts') && e.op === '-') return { $: 'iv', v: a.v - b.v };
      if (isT(a, 'ts') && (isT(b, 'iv') || typeof b === 'string')) { const iv = isT(b, 'iv') ? b.v : X.parseIv(b).v; return { $: 'ts', v: e.op === '-' ? a.v - iv : a.v + iv }; }
      if (isT(a, 'lsn') && isT(b, 'lsn') && e.op === '-') return a.v - b.v;
      const x = num(a), y = num(b); if (typeof x !== 'number' || typeof y !== 'number') throw new SqlErr(`operator does not exist: ${X.tyName(a)} ${e.op} ${X.tyName(b)}`, { hint: 'No operator matches the given name and argument types. You might need to add explicit type casts.' });
      const sc = Math.max(isT(a, 'num') ? a.sc : 0, isT(b, 'num') ? b.sc : 0);
      const r = { '+': x + y, '-': x - y, '*': x * y, '/': y === 0 ? NaN : (Number.isInteger(x) && Number.isInteger(y) && !sc ? Math.trunc(x / y) : x / y), '%': x % y }[e.op];
      if (Number.isNaN(r)) throw new SqlErr(env.dial === 'ms' ? 'Divide by zero error encountered.' : 'division by zero', { msg: 8134, lvl: 16 });
      return sc && (e.op === '+' || e.op === '-') ? { $: 'num', v: r, sc } : r;
    }
  }
  throw new SqlErr('syntax error');
};
X.tyName = v => v == null ? 'unknown' : typeof v === 'number' ? 'integer' : typeof v === 'boolean' ? 'boolean' : isT(v, 'ts') ? 'timestamp with time zone' : isT(v, 'iv') ? 'interval' : isT(v, 'lsn') ? 'pg_lsn' : 'text';
X.cast = (v, ty, env) => {
  if (v == null) return null; ty = ty.replace(/\s+/g, ' ');
  if (/^(int|integer|bigint|smallint|int4|int8)$/.test(ty)) { const n = num(v); if (typeof n !== 'number') throw new SqlErr(`invalid input syntax for type ${ty === 'int' ? 'integer' : ty}: "${v}"`); return Math.round(n); }
  if (/^(numeric|decimal|real|float|double precision|money)$/.test(ty)) return num(v);
  if (/^(text|varchar|nvarchar|char|name|sysname|regclass|regrole)$/.test(ty)) return X.show(v, env.dial);
  if (/^(timestamptz|timestamp|timestamp with time zone|datetime|datetime2|date)$/.test(ty)) { if (isT(v, 'ts')) return v; const t = X.parseTime(String(v).length <= 10 ? v + ' 00:00:00' : v); if (t == null) throw new SqlErr(`invalid input syntax for type timestamp with time zone: "${v}"`); return { $: 'ts', v: t }; }
  if (ty === 'interval') return isT(v, 'iv') ? v : X.parseIv(v);
  if (ty === 'pg_lsn') { const n = isT(v, 'lsn') ? v.v : X.parseLsn(v); if (n == null) throw new SqlErr(`invalid input syntax for type pg_lsn: "${v}"`); return { $: 'lsn', v: n }; }
  if (ty === 'bool' || ty === 'boolean' || ty === 'bit') return !!num(v);
  return v;
};
X.colOf = (p, env) => {
  const row = env.row; if (!row) throw new SqlErr(`column "${p.join('.')}" does not exist`, env.dial === 'ms' ? { msg: 207, lvl: 16, ms: `Invalid column name '${p[p.length - 1]}'.` } : {});
  const key = p.map(s => env.dial === 'ms' ? s.toLowerCase() : s).join('.').toLowerCase();
  if (key in row) return row[key];
  const last = p[p.length - 1].toLowerCase();
  if (p.length === 1 && env.alias && last in env.alias) return env.alias[last];
  if (p.length > 1 && !(key in row)) { const ok = Object.keys(row).find(k => k.endsWith('.' + last) && k.split('.')[0] === p[p.length - 2].toLowerCase()); if (ok) return row[ok]; }
  throw new SqlErr(env.dial === 'ms' ? `Invalid column name '${p[p.length - 1]}'.` : `column ${p.length > 1 ? p.join('.') : '"' + p[0] + '"'} does not exist`, { msg: 207, lvl: 16 });
};
const AGG = new Set(['count', 'sum', 'max', 'min', 'avg', 'string_agg', 'array_agg', 'bool_or']);
X.hasAgg = e => !!e && typeof e === 'object' && ((e.k === 'fn' && AGG.has(e.n)) || Object.values(e).some(v => Array.isArray(v) ? v.some(x => Array.isArray(x) ? x.some(X.hasAgg) : X.hasAgg(x)) : v && typeof v === 'object' && v.k && X.hasAgg(v)));
X.callFn = (e, env) => {
  if (AGG.has(e.n)) {
    const rows = env.group; if (!rows) throw new SqlErr(`aggregate function ${e.n}() is not allowed here`);
    const vals = e.star ? null : rows.map(r => X.evalE(e.args[0], Object.assign({}, env, { row: r, group: null }))).filter(v => v != null);
    const w = r => r.__w || 1;
    if (e.n === 'count') return e.star ? rows.reduce((a, r) => a + w(r), 0) : e.distinct ? new Set(vals.map(v => X.show(v, env.dial))).size : rows.reduce((a, r) => a + (X.evalE(e.args[0], Object.assign({}, env, { row: r, group: null })) != null ? w(r) : 0), 0);
    if (!vals.length) return null;
    if (e.n === 'max' || e.n === 'min') return vals.reduce((a, b) => (X.cmpv(a, b) > 0) === (e.n === 'max') ? a : b);
    if (e.n === 'sum') return rows.reduce((a, r) => a + (num(X.evalE(e.args[0], Object.assign({}, env, { row: r, group: null }))) || 0) * w(r), 0);
    if (e.n === 'avg') { const tot = rows.reduce((a, r) => a + w(r), 0); return { $: 'num', v: rows.reduce((a, r) => a + (num(X.evalE(e.args[0], Object.assign({}, env, { row: r, group: null }))) || 0) * w(r), 0) / tot, sc: 16 }; }
    if (e.n === 'string_agg') return vals.map(v => X.show(v, env.dial)).join(e.args[1] ? X.evalE(e.args[1], env) : ',');
    if (e.n === 'array_agg') return { $: 'arr', v: vals.map(v => X.show(v, env.dial)) };
    if (e.n === 'bool_or') return vals.some(Boolean);
  }
  const f = (env.fns || {})[e.n] || X.FN[e.n];
  if (!f) {
    if (env.dial === 'ms') throw new SqlErr(`'${e.n}' is not a recognized built-in function name.`, { msg: 195, lvl: 15 });
    throw new SqlErr(`function ${e.n}(${e.args.map(a => X.tyName(X.evalE(a, env)).replace('integer', 'integer')).join(', ')}) does not exist`, { hint: 'No function matches the given name and argument types. You might need to add explicit type casts.' });
  }
  return f(e.args.map(a => X.evalE(a, env)), env, e);
};
X.FN = {
  coalesce: a => a.find(v => v != null) ?? null, isnull: a => a[0] ?? a[1], nullif: a => X.cmpv(a[0], a[1]) === 0 ? null : a[0],
  round: a => { const n = num(a[0]); if (n == null) return null; const d = a[1] || 0; return d ? { $: 'num', v: Math.round(n * 10 ** d) / 10 ** d, sc: d } : Math.round(n); },
  lower: a => a[0] == null ? null : String(a[0]).toLowerCase(), upper: a => a[0] == null ? null : String(a[0]).toUpperCase(),
  length: a => a[0] == null ? null : String(a[0]).length, len: a => a[0] == null ? null : String(a[0]).length,
  left: a => a[0] == null ? null : String(a[0]).slice(0, a[1]), substring: a => a[0] == null ? null : String(a[0]).substr((a[1] || 1) - 1, a[2] ?? 1e9),
  abs: a => Math.abs(num(a[0])), floor: a => Math.floor(num(a[0])), ceil: a => Math.ceil(num(a[0])),
  'date_trunc': (a) => { const t = a[1]; if (!isT(t, 'ts')) return t; const u = String(a[0]); const s = { second: 1000, minute: 60000, hour: 3600000, day: 86400000 }[u] || 1; return { $: 'ts', v: Math.floor(t.v / s) * s }; },
  extract: a => num(a[1]),
};

// SELECT générique sur relations virtuelles : ctx.rel(nameParts, args) → { cols:[{n,ty?,w?}], rows:[{...}], big? }
X.select = (s, ctx) => {
  const env0 = { dial: ctx.dial, ci: ctx.dial === 'ms', fns: ctx.fns, vars: ctx.vars, ctx };
  let rows = [{}], srcCols = [];
  const load = src => { if (src.sub) { const r = X.select(src.sub, ctx); const a = src.as.toLowerCase(); return { cols: r.cols.map(c => ({ n: c.n })), rows: r.rows.map(v => Object.fromEntries(r.cols.map((c, i) => [c.n.toLowerCase(), v[i]]))), as: a }; } const r = ctx.rel(src.p, src.args); r.as = (src.as || src.p[src.p.length - 1]).toLowerCase(); return r; };
  const qual = (r, as) => { const o = { __w: r.__w }; for (const [k, v] of Object.entries(r)) { if (k === '__w') continue; o[k] = v; o[as + '.' + k] = v; } return o; };
  if (s.from) {
    const R0 = load(s.from); srcCols = R0.cols.map(c => Object.assign({ as: R0.as }, c)); rows = R0.rows.map(r => qual(r, R0.as)); if (R0.big) ctx.big = Object.assign({}, R0.big, { as: R0.as });
    for (const j of s.joins || []) {
      const R = load(j.src); srcCols = srcCols.concat(R.cols.map(c => Object.assign({ as: R.as }, c))); const out = [];
      for (const a of rows) { let hit = false; for (const b0 of R.rows) { const b = qual(b0, R.as); const m = Object.assign({}, a, b); if (j.type === 'cross' || X.evalE(j.on, Object.assign({}, env0, { row: m }))) { out.push(m); hit = true; } } if (!hit && j.type === 'left') { const nul = {}; R.cols.forEach(c => { nul[c.n.toLowerCase()] = null; nul[R.as + '.' + c.n.toLowerCase()] = null; }); out.push(Object.assign({}, a, nul)); } }
      rows = out;
    }
  }
  if (s.where) rows = rows.filter(r => X.evalE(s.where, Object.assign({}, env0, { row: r })) === true);
  // colonnes de sortie
  const outCols = [], exprs = [];
  for (const c of s.cols) {
    if (c.e.k === 'star') { const list = c.e.tbl ? srcCols.filter(x => x.as === c.e.tbl.toLowerCase().split('.').pop()) : srcCols; if (!s.from) throw new SqlErr(ctx.dial === 'ms' ? "Must specify table to select from." : 'SELECT * with no tables specified is not valid', { msg: 263, lvl: 16 }); for (const x of list) { if (x.hide) continue; outCols.push(Object.assign({}, x)); exprs.push({ k: 'col', p: [x.as, x.n] }); } continue; }
    const n = c.as || (c.e.k === 'col' ? c.e.p[c.e.p.length - 1] : c.e.k === 'fn' ? (ctx.dial === 'ms' ? '' : c.e.n.split('.').pop()) : c.e.k === 'cast' && c.e.a.k === 'col' ? c.e.a.p[c.e.a.p.length - 1] : c.e.k === 'cast' && c.e.a.k === 'fn' ? (ctx.dial === 'ms' ? '' : c.e.a.n) : c.e.k === 'var' ? '' : ctx.dial === 'ms' ? '' : '?column?');
    const src = c.e.k === 'col' ? srcCols.find(x => x.n.toLowerCase() === c.e.p[c.e.p.length - 1].toLowerCase()) : null;
    outCols.push({ n: ctx.dial === 'pg' && !c.as && c.e.k === 'fn' && c.e.n === 'pg_size_pretty' ? 'pg_size_pretty' : n, w: src ? src.w : c.e.w, ty: src ? src.ty : null }); exprs.push(c.e);
  }
  const agg = s.group || exprs.some(X.hasAgg);
  let out = [];
  if (agg) {
    const groups = new Map();
    for (const r of rows) { const key = (s.group || []).map(g => X.show(X.evalE(g, Object.assign({}, env0, { row: r })), ctx.dial)).join('\u0001'); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(r); }
    if (!s.group && !groups.size) groups.set('', []);
    for (const [, g] of groups) {
      const env = Object.assign({}, env0, { row: g[0] || {}, group: g });
      if (s.having && !X.evalE(s.having, env)) continue;
      out.push({ v: exprs.map(e => X.evalE(e, env)), src: g[0] || {}, env });
    }
  } else {
    if (ctx.big && !s.limit && rows.reduce((a, r) => a + (r.__w || 1), 0) > 500) throw new SqlErr('(simulation) table volumineuse : ajoute un LIMIT, un count(*) ou un GROUP BY pour l\'interroger ici.', { sim: true });
    if (ctx.big) rows = X.expand(ctx.big, rows, (s.limit || 50) + (s.offset || 0)).map(r => qual(r, ctx.big.as));
    out = rows.map(r => { const env = Object.assign({}, env0, { row: r }); return { v: exprs.map(e => X.evalE(e, env)), src: r, env }; });
  }
  if (s.distinct) { const seen = new Set(); out = out.filter(o => { const k = o.v.map(v => X.show(v, ctx.dial)).join('\u0001'); if (seen.has(k)) return false; seen.add(k); return true; }); }
  if (s.order) {
    const alias = o => Object.fromEntries(outCols.map((c, i) => [c.n.toLowerCase(), o.v[i]]));
    out.sort((A, B) => { for (const ob of s.order) { const ev = (o) => ob.e.k === 'lit' && typeof ob.e.v === 'number' ? o.v[ob.e.v - 1] : X.evalE(ob.e, Object.assign({}, o.env, { alias: alias(o) })); const a = ev(A), b = ev(B); let c = a == null && b == null ? 0 : a == null ? 1 : b == null ? -1 : X.cmpv(a, b, ctx.dial === 'ms'); if (ob.desc) c = -c; if (c) return c; } return 0; });
  }
  if (s.offset) out = out.slice(s.offset);
  if (s.limit != null) out = out.slice(0, s.limit);
  return { cols: outCols, rows: out.map(o => o.v) };
};
// Lignes représentatives d'une grande table (une ligne pondérée par groupe) → lignes d'exemple déterministes
X.expand = (big, rows, limit) => { const out = []; for (const r0 of rows) { const r = Object.fromEntries(Object.entries(r0).filter(([k]) => !k.includes('.'))); const n = Math.min(r.__w || 1, limit - out.length); for (let i = 0; i < n; i++) out.push(Object.assign({}, r, big.gen ? big.gen(r, i) : {}, { __w: 1 })); if (out.length >= limit) break; } return out; };

// ------------------------------------------------------------------------------- formats de sortie
const dw = s => [...String(s)].length;
const center = (s, w) => { const l = Math.floor((w - dw(s)) / 2); return ' '.repeat(l) + s + ' '.repeat(w - dw(s) - l); };
X.asTab = r => r.rows.length && !Array.isArray(r.rows[0]) ? { cols: r.cols, rows: r.rows.map(o => r.cols.map(c => o[c.n] === undefined ? null : o[c.n])) } : r;
X.psqlTable = (res, o = {}) => {
  res = X.asTab(res);
  const cols = res.cols, data = res.rows.map(r => r.map(v => X.show(v, 'pg')));
  const right = cols.map((c, i) => c.ty === 'n' || res.rows.some(r => r[i] != null && isNumCol(r[i])) && !res.rows.some(r => r[i] != null && !isNumCol(r[i])));
  const n = data.length, foot = `(${n} row${n === 1 ? '' : 's'})`;
  if (o.tuples && o.unaligned) return data.map(r => r.join(o.sep || '|')).join('\n');
  if (o.unaligned) return [cols.map(c => c.n).join(o.sep || '|'), ...data.map(r => r.join(o.sep || '|')), foot].join('\n');
  if (o.expanded) {
    if (!n) return '(0 rows)\n';
    const nw = Math.max(...cols.map(c => dw(c.n))), vw = Math.max(1, ...data.flat().map(v => Math.max(...String(v).split('\n').map(dw))));
    const out = [];
    data.forEach((r, i) => { const head = `-[ RECORD ${i + 1} ]`; out.push(o.tuples ? '' : head + '-'.repeat(Math.max(0, nw + 1 - dw(head))) + '+' + '-'.repeat(Math.max(0, vw + 1 - Math.max(0, dw(head) - nw - 1)))); r.forEach((v, j) => { String(v).split('\n').forEach((ln, k, all) => out.push((k ? ' '.repeat(nw) : cols[j].n.padEnd(nw)) + ' | ' + ln + (k < all.length - 1 ? '+' : ''))); }); });
    return out.join('\n') + '\n';
  }
  const lines = data.map(r => r.map(v => String(v).split('\n')));
  const w = cols.map((c, i) => Math.max(dw(c.n), ...lines.map(r => Math.max(...r[i].map(dw)))));
  const out = [];
  const total = w.reduce((a, x) => a + x + 2, 0) + w.length - 1;
  if (o.title && !o.tuples) out.push(center(o.title, total).replace(/\s+$/, ''));
  if (!o.tuples) { out.push(cols.map((c, i) => ' ' + center(c.n, w[i]) + ' ').join('|').replace(/ $/, '') + (w.length ? ' ' : '')); out.push(w.map(x => '-'.repeat(x + 2)).join('+')); }
  for (const r of lines) {
    const h = Math.max(...r.map(c => c.length));
    for (let k = 0; k < h; k++) {
      let ln = '';
      r.forEach((cell, i) => { const t = cell[k] || '', more = k < cell.length - 1, last = i === r.length - 1; const pad = right[i] ? t.padStart(w[i]) : (last && !more ? t : t.padEnd(w[i] + 0)); ln += (i ? '|' : '') + ' ' + pad + (more ? '+' : last ? '' : ' '); });
      out.push(ln);
    }
  }
  if (!o.tuples && o.footer !== false) out.push(foot);
  return out.join('\n') + '\n';
};
X.sqlcmdTable = (res, o = {}) => {
  res = X.asTab(res);
  const cols = res.cols, data = res.rows.map(r => r.map(v => X.show(v, 'ms')));
  const right = cols.map((c, i) => res.rows.some(r => r[i] != null && isNumCol(r[i])) && !res.rows.some(r => r[i] != null && !isNumCol(r[i]) && r[i] != null));
  const sep = o.sep != null ? o.sep : ' ';
  const w = cols.map((c, i) => o.W ? 0 : Math.max(dw(c.n), c.w || Math.max(1, ...data.map(r => dw(r[i]))), right[i] ? 11 : 0));
  const fmt = (v, i) => o.W ? String(v).trim() : right[i] ? String(v).padStart(w[i]) : String(v).padEnd(w[i]);
  const out = [];
  if (o.h !== -1) { out.push(cols.map((c, i) => o.W ? c.n : c.n.padEnd(w[i])).join(sep)); out.push(cols.map((c, i) => '-'.repeat(o.W ? Math.max(1, dw(c.n)) : w[i])).join(sep)); }
  for (const r of data) out.push(r.map(fmt).join(sep));
  if (!o.nocount) { out.push(''); out.push(`(${data.length} row${data.length === 1 ? '' : 's'} affected)`); }
  return out.join('\n');
};
X.isNumCol = isNumCol;

// =====================================================================================================  PostgreSQL : catalogues, fonctions et commandes d'administration
// Lignes d'une relation métier
X.bizRows = (db, key) => {
  const r = db.rels[key], spec = X.BIZ[key]; if (!r) return null;
  const cols = spec.cols.split(' ').map(s => { const [n, ty] = s.split(':'); return { n, ty: ty === 'n' ? 'n' : ty || 't' }; });
  if (r.rows) return { cols, rows: r.rows.map(x => Object.assign({}, x)) };
  if (r.groups) return { cols, big: { gen: X.billetGen }, rows: Object.entries(r.groups).filter(([, c]) => c > 0).map(([m, c]) => ({ match_id: +m, statut: 'valide', vendu_le: { $: 'ts', v: r.lastSale && r.lastSale[m] || T(2026, 11, 30, 21, 12) }, __w: c })) };
  const one = { __w: r.n }; for (const c of cols) one[c.n] = null;
  return { cols, big: { gen: (row, i) => { const o = {}; cols.forEach((c, k) => { o[c.n] = c.ty === 'n' ? 1000000 + i * 3 + k : c.ty === 'ts' ? { $: 'ts', v: T(2026, 12, 1) + i * 60000 } : c.n === 'email' ? `client${(i * 37) % 9973}@exemple.fr` : `${c.n}-${i + 1}`; }); return o; } }, rows: r.n ? [one] : [] };
};
const pgErr = (m, o = {}) => new SqlErr(m, o);
const RA = (cols, rows) => ({ cols: cols.split(' ').map(s => { const [n, ty] = s.split(':'); return { n, ty }; }), rows });
// Relations système vues par une session
X.pgRel = (S, p, args) => {
  const { L, H, cl } = S, st = cl.live, me = st.roles[S.user] || {};
  let name = p.map(x => x.toLowerCase()).join('.').replace(/^pg_catalog\./, '');
  const isMon = me.super || X.memberOf(st, S.user, 'pg_monitor') || X.memberOf(st, S.user, 'pg_read_all_stats');
  const now = L.now;
  switch (name) {
    case 'pg_stat_activity': {
      const rows = [];
      for (const a of PG.activity(S)) rows.push({ datid: a.db ? 16388 : null, datname: a.db || null, pid: a.pid, leader_pid: null, usesysid: a.user ? (st.roles[a.user] || {}).oid || 10 : null, usename: a.user || null, application_name: a.app || '', client_addr: a.ip || null, client_hostname: null, client_port: a.ip ? 40000 + a.pid % 20000 : a.type === 'client backend' ? -1 : null, backend_start: { $: 'ts', v: a.start }, xact_start: a.xact ? { $: 'ts', v: a.xact } : null, query_start: a.qstart ? { $: 'ts', v: a.qstart } : null, state_change: a.sc ? { $: 'ts', v: a.sc } : null, wait_event_type: a.wtype || null, wait_event: a.wev || null, state: a.state || null, backend_xid: a.xid || null, backend_xmin: a.xmin || null, query_id: null, query: (a.user && a.user !== S.user && !isMon && a.type === 'client backend') ? '<insufficient privilege>' : a.query || '', backend_type: a.type });
      return Object.assign(RA('datid:n datname pid:n leader_pid:n usesysid:n usename application_name client_addr client_hostname client_port:n backend_start xact_start query_start state_change wait_event_type wait_event state backend_xid:n backend_xmin:n query_id:n query backend_type', rows));
    }
    case 'pg_roles': case 'pg_user': case 'pg_authid': {
      if (name === 'pg_authid' && !me.super) throw pgErr('permission denied for table pg_authid');
      const rows = Object.values(st.roles).filter(r => name !== 'pg_user' || r.login).map(r => ({ rolname: r.name, usename: r.name, rolsuper: r.super, rolinherit: r.inherit, rolcreaterole: r.createrole, rolcreatedb: r.createdb, rolcanlogin: r.login, rolreplication: r.repl, rolconnlimit: r.conn, rolpassword: name === 'pg_authid' ? (r.pw ? r.pw.hash : null) : '********', rolvaliduntil: r.valid ? { $: 'ts', v: r.valid } : null, rolbypassrls: r.bypass, rolconfig: Object.keys(r.cfg || {}).length ? { $: 'arr', v: Object.entries(r.cfg).map(([k, v]) => `${k}=${v}`) } : null, oid: r.oid }));
      for (const b of PG.BUILTIN) rows.push({ rolname: b, usename: b, rolsuper: false, rolinherit: true, rolcreaterole: false, rolcreatedb: false, rolcanlogin: false, rolreplication: false, rolconnlimit: -1, rolpassword: null, rolvaliduntil: null, rolbypassrls: false, rolconfig: null, oid: 6171 + b.length });
      return RA(name === 'pg_user' ? 'usename usesysid:n usecreatedb usesuper userepl usebypassrls passwd valuntil useconfig' : 'rolname rolsuper rolinherit rolcreaterole rolcreatedb rolcanlogin rolreplication rolconnlimit:n rolpassword rolvaliduntil rolbypassrls rolconfig oid:n', name === 'pg_user' ? rows.filter(r => !PG.BUILTIN.includes(r.rolname)).map(r => ({ usename: r.rolname, usesysid: r.oid, usecreatedb: r.rolcreatedb, usesuper: r.rolsuper, userepl: r.rolreplication, usebypassrls: r.rolbypassrls, passwd: '********', valuntil: r.rolvaliduntil, useconfig: r.rolconfig })) : rows);
    }
    case 'pg_database': return RA('oid:n datname datdba:n encoding:n datlocprovider datistemplate datallowconn datconnlimit:n datfrozenxid:n datcollate datctype datacl', Object.values(st.dbs).map((d, i) => ({ oid: [5, 1, 4][i] || 16388 + i, datname: d.name, datdba: (st.roles[d.owner] || {}).oid || 10, encoding: 6, datlocprovider: 'c', datistemplate: /^template/.test(d.name), datallowconn: d.conn, datconnlimit: -1, datfrozenxid: Math.max(3, st.xid - d.frozen), datcollate: d.coll, datctype: d.coll, datacl: d.acl ? { $: 'arr', v: Object.entries(d.acl).map(([g, x]) => `${g === 'PUBLIC' ? '' : g}=${x}/${d.owner}`) } : null })));
    case 'pg_stat_database': return RA('datid:n datname numbackends:n xact_commit:n xact_rollback:n blks_read:n blks_hit:n deadlocks:n temp_files:n temp_bytes:n stats_reset', Object.values(st.dbs).filter(d => d.conn).map((d, i) => ({ datid: 16388 + i, datname: d.name, numbackends: PG.activity(S).filter(a => a.db === d.name && a.type === 'client backend').length, xact_commit: Math.round(d.mb * 9137), xact_rollback: Math.round(d.mb * 3), blks_read: Math.round(d.mb * 812), blks_hit: Math.round(d.mb * 91022), deadlocks: d.name === 'billetterie' ? 2 : 0, temp_files: d.name === 'billetterie' ? 14 : 0, temp_bytes: d.name === 'billetterie' ? 381681664 : 0, stats_reset: null })));
    case 'pg_stat_replication': {
      if (cl.mode !== 'primary') return RA('pid:n usesysid:n usename application_name client_addr client_hostname client_port:n backend_start backend_xmin state sent_lsn write_lsn flush_lsn replay_lsn write_lag flush_lag replay_lag sync_priority:n sync_state reply_time', []);
      const cur = PG.lsnNow(cl, now);
      return RA('pid:n usesysid:n usename application_name client_addr client_hostname client_port:n backend_start backend_xmin state sent_lsn write_lsn flush_lsn replay_lsn write_lag flush_lag replay_lag sync_priority:n sync_state reply_time', X.standbys(L, H).map(({ H: S2, cl: c2 }) => ({ pid: c2.recv.spid, usesysid: (st.roles[c2.recv.user] || {}).oid || 16500, usename: isMon ? c2.recv.user : c2.recv.user, application_name: c2.recv.app, client_addr: S2.ip, client_hostname: null, client_port: 51234, backend_start: { $: 'ts', v: c2.recv.since }, backend_xmin: null, state: 'streaming', sent_lsn: { $: 'lsn', v: cur }, write_lsn: { $: 'lsn', v: cur }, flush_lsn: { $: 'lsn', v: cur }, replay_lsn: { $: 'lsn', v: cur - 0x1a8 }, write_lag: { $: 'iv', v: 0.6 }, flush_lag: { $: 'iv', v: 1.2 }, replay_lag: { $: 'iv', v: 1.9 }, sync_priority: 0, sync_state: 'async', reply_time: { $: 'ts', v: now - 300 } })));
    }
    case 'pg_stat_wal_receiver': {
      const r = cl.recv; if (!r || r.status !== 'streaming') return RA('pid:n status receive_start_lsn receive_start_tli:n written_lsn flushed_lsn received_tli:n last_msg_send_time last_msg_receipt_time latest_end_lsn latest_end_time slot_name sender_host sender_port:n conninfo', []);
      const cur = st.lsn; return RA('pid:n status receive_start_lsn receive_start_tli:n written_lsn flushed_lsn received_tli:n last_msg_send_time last_msg_receipt_time latest_end_lsn latest_end_time slot_name sender_host sender_port:n conninfo', [{ pid: r.pid, status: 'streaming', receive_start_lsn: { $: 'lsn', v: Math.floor(cur / SEG) * SEG }, receive_start_tli: st.tli, written_lsn: { $: 'lsn', v: cur }, flushed_lsn: { $: 'lsn', v: cur }, received_tli: st.tli, last_msg_send_time: { $: 'ts', v: now - 900 }, last_msg_receipt_time: { $: 'ts', v: now - 880 }, latest_end_lsn: { $: 'lsn', v: cur }, latest_end_time: { $: 'ts', v: now - 900 }, slot_name: r.slot, sender_host: r.host, sender_port: 5432, conninfo: me.super ? `user=${r.user} password=******** channel_binding=prefer dbname=replication host=${r.host} port=5432 fallback_application_name=walreceiver sslmode=prefer` : null }]);
    }
    case 'pg_replication_slots': {
      const cur = PG.lsnNow(cl, now), max = X.pval('max_slot_wal_keep_size', PG.setting(cl, 'max_slot_wal_keep_size'), cl.ver);
      return RA('slot_name plugin slot_type datoid:n database temporary active active_pid:n xmin catalog_xmin restart_lsn confirmed_flush_lsn wal_status safe_wal_size:n two_phase inactive_since conflicting invalidation_reason failover synced', Object.entries(st.slots).map(([n, s]) => ({ slot_name: n, plugin: null, slot_type: 'physical', datoid: null, database: null, temporary: false, active: !!s.active, active_pid: s.active ? (X.standbys(L, H).find(x => x.cl.recv.slot === n) || { cl: { recv: {} } }).cl.recv.spid : null, xmin: null, catalog_xmin: null, restart_lsn: s.status === 'lost' ? null : s.restart != null ? { $: 'lsn', v: s.restart } : null, confirmed_flush_lsn: null, wal_status: s.status || 'reserved', safe_wal_size: max.kb > 0 ? Math.max(0, max.kb * 1024 - (cur - (s.restart || cur))) : null, two_phase: false, inactive_since: s.active ? null : { $: 'ts', v: s.since || s.created || now }, conflicting: null, invalidation_reason: s.status === 'lost' ? 'wal_removed' : null, failover: false, synced: false })));
    }
    case 'pg_stat_archiver': { const a = cl.arch; return RA('archived_count:n last_archived_wal last_archived_time failed_count:n last_failed_wal last_failed_time stats_reset', [{ archived_count: a.n, last_archived_wal: a.last, last_archived_time: a.lastT ? { $: 'ts', v: a.lastT } : null, failed_count: a.f, last_failed_wal: a.lastF, last_failed_time: a.lastFT ? { $: 'ts', v: a.lastFT } : null, stats_reset: { $: 'ts', v: st.init } }]); }
    case 'pg_stat_user_tables': case 'pg_stat_all_tables': {
      const db = st.dbs[S.db];
      return RA('relid:n schemaname relname seq_scan:n idx_scan:n n_tup_ins:n n_tup_upd:n n_tup_del:n n_live_tup:n n_dead_tup:n n_mod_since_analyze:n last_vacuum last_autovacuum last_analyze last_autoanalyze vacuum_count:n autovacuum_count:n analyze_count:n autoanalyze_count:n', Object.entries(db.rels).map(([k, r], i) => { const [sc, rn] = k.split('.'); const live = PG.rows(r); return { relid: 16400 + i * 7, schemaname: sc, relname: rn, seq_scan: 12 + i * 3, idx_scan: Math.round(live * 0.8), n_tup_ins: live + (r.ins || 0), n_tup_upd: Math.round(live * 0.05), n_tup_del: r.del || 0, n_live_tup: live, n_dead_tup: r.dead || 0, n_mod_since_analyze: r.ana ? Math.round((r.dead || 0) / 3) : live, last_vacuum: r.vac ? { $: 'ts', v: r.vac } : null, last_autovacuum: r.avac ? { $: 'ts', v: r.avac } : null, last_analyze: r.ana ? { $: 'ts', v: r.ana } : null, last_autoanalyze: r.aana ? { $: 'ts', v: r.aana } : null, vacuum_count: r.vac ? 1 : 0, autovacuum_count: r.avac ? 14 : 0, analyze_count: r.ana ? 1 : 0, autoanalyze_count: r.aana ? 9 : 0 }; }));
    }
    case 'pg_tables': { const db = st.dbs[S.db]; return RA('schemaname tablename tableowner tablespace hasindexes hasrules hastriggers rowsecurity', Object.entries(db.rels).map(([k, r]) => ({ schemaname: k.split('.')[0], tablename: k.split('.')[1], tableowner: r.owner, tablespace: null, hasindexes: true, hasrules: false, hastriggers: k === 'vente.billet', rowsecurity: false }))); }
    case 'pg_settings': return RA('name setting unit category short_desc context vartype source min_val max_val boot_val reset_val sourcefile sourceline:n pending_restart', Object.keys(PSET).filter(k => !PSET[k].from || cl.ver >= PSET[k].from).sort().map(k => { const d = PSET[k], a = cl.applied[k]; const v = k === 'data_directory' ? cl.data : k === 'hba_file' ? cl.conf + '/pg_hba.conf' : k === 'config_file' ? cl.conf + '/postgresql.conf' : PG.setting(cl, k); const r = X.pval(k, v, cl.ver); const unitV = d.type === 'mem' ? (r.kb != null ? String(Math.round(r.kb / (d.base || 1))) : v) : d.type === 'time' ? (r.ms != null ? String(r.ms / TU[d.base]) : v) : v; return { name: d.name || k, setting: unitV, unit: d.type === 'mem' ? ({ 8: '8kB', 1: 'kB', 1024: 'MB' }[d.base]) : d.type === 'time' ? d.base : null, category: '', short_desc: d.d || '', context: d.ctx, vartype: { mem: 'integer', time: 'integer', int: 'integer', real: 'real', bool: 'bool', enum: 'enum', string: 'string' }[d.type], source: a ? a.src : 'default', min_val: null, max_val: null, boot_val: d.def, reset_val: v, sourcefile: a && me.super ? a.file : null, sourceline: a && me.super ? a.line : null, pending_restart: k in cl.pend }; }));
    case 'pg_hba_file_rules': {
      if (!me.super) throw pgErr('permission denied for view pg_hba_file_rules');
      const f = FS.get(L, H, cl.conf + '/pg_hba.conf');
      return RA('rule_number:n file_name line_number:n type database user_name address netmask auth_method options error', X.parseHba(f && f.b).map((r, i) => ({ rule_number: r.err ? null : i + 1, file_name: cl.conf + '/pg_hba.conf', line_number: r.line, type: r.err ? null : r.type, database: r.err ? null : { $: 'arr', v: r.db }, user_name: r.err ? null : { $: 'arr', v: r.user }, address: r.err || r.type === 'local' ? null : (r.addr || '').split('/')[0], netmask: r.err || r.type === 'local' || !r.addr || !r.addr.includes('/') ? null : X.mask(+r.addr.split('/')[1]), auth_method: r.err ? null : r.method, options: null, error: r.err || null })));
    }
    case 'pg_locks': { const rows = []; for (const a of PG.activity(S)) { (a.holds || []).forEach(rel => rows.push({ locktype: 'relation', database: 16388, relation: rel, mode: a.mode || 'RowExclusiveLock', granted: true, pid: a.pid, fastpath: false, waitstart: null })); if (a.waits) rows.push({ locktype: 'relation', database: 16388, relation: a.waits, mode: a.wmode || 'AccessExclusiveLock', granted: false, pid: a.pid, fastpath: false, waitstart: { $: 'ts', v: a.qstart } }); } return RA('locktype database:n relation mode granted pid:n fastpath waitstart', rows); }
    case 'information_schema.table_privileges': case 'information_schema.role_table_grants': {
      const db = st.dbs[S.db], rows = [];
      for (const [k, r] of Object.entries(db.rels)) { const acl = X.aclOf(r, 'r', cl.ver); for (const [g, pr] of Object.entries(acl)) for (const ch of pr) { const P = Object.keys(X.PRIV).find(x => X.PRIV[x] === ch && x !== 'TEMP'); if (!P || P === 'MAINTAIN') continue; rows.push({ grantor: r.owner, grantee: g === 'PUBLIC' ? 'PUBLIC' : g, table_catalog: S.db, table_schema: k.split('.')[0], table_name: k.split('.')[1], privilege_type: P, is_grantable: g === r.owner ? 'YES' : 'NO', with_hierarchy: 'NO' }); } }
      return RA('grantor grantee table_catalog table_schema table_name privilege_type is_grantable with_hierarchy', rows);
    }
    case 'pg_ls_waldir': { if (!me.super && !X.memberOf(st, S.user, 'pg_monitor')) throw pgErr('permission denied for function pg_ls_waldir'); const cur = PG.lsnNow(cl, now), wb = PG.walBytes(cl), n = Math.max(1, Math.round(wb / SEG)); const rows = []; for (let i = Math.max(0, n - 400); i < n; i++) { const seg = X.segOf(cur) - n + 1 + i; rows.push({ name: X.walName(st.tli, seg * SEG), size: SEG, modification: { $: 'ts', v: now - (n - i) * 40000 } }); } return RA('name size:n modification', rows); }
    case 'pg_stat_statements': throw pgErr('relation "pg_stat_statements" does not exist');
  }
  // tables métier de la base courante
  const db = st.dbs[S.db];
  let key = p.length >= 2 ? p.slice(-2).join('.').toLowerCase() : null;
  if (!key) { const cand = ['public.' + p[0].toLowerCase()]; key = cand.find(k => db.rels[k]) || null; }
  if (key && db.rels[key]) {
    const sc = key.split('.')[0], r = db.rels[key];
    if (!X.hasPriv(st, S.user, db.schemas[sc] || { owner: 'postgres' }, 'n', 'U', cl.ver)) throw pgErr(`permission denied for schema ${sc}`);
    if (!X.hasPriv(st, S.user, r, 'r', 'r', cl.ver)) throw pgErr(`permission denied for table ${key.split('.')[1]}`);
    return X.bizRows(db, key);
  }
  throw pgErr(`relation "${p.join('.')}" does not exist`);
};
X.mask = b => { const m = b === 0 ? 0 : (0xFFFFFFFF << (32 - b)) >>> 0; return [24, 16, 8, 0].map(s => (m >>> s) & 255).join('.'); };
PG.BUILTIN = ['pg_database_owner', 'pg_read_all_data', 'pg_write_all_data', 'pg_monitor', 'pg_read_all_settings', 'pg_read_all_stats', 'pg_stat_scan_tables', 'pg_read_server_files', 'pg_write_server_files', 'pg_execute_server_program', 'pg_signal_backend', 'pg_checkpoint', 'pg_maintain', 'pg_use_reserved_connections', 'pg_create_subscription'];
// Activité : processus d'arrière-plan + sessions clientes
PG.activity = S => {
  const { L, cl } = S, out = [], st = cl.live, b = (type, k) => ({ pid: cl.pid + k, type, start: cl.start, wtype: 'Activity', wev: { 'autovacuum launcher': 'AutovacuumMain', 'logical replication launcher': 'LogicalLauncherMain', checkpointer: 'CheckpointerMain', 'background writer': 'BgwriterMain', walwriter: 'WalWriterMain', 'io worker': 'IoWorkerMain', archiver: 'ArchiverMain', startup: 'RecoveryWalStream', walreceiver: 'WalReceiverMain' }[type] });
  if (cl.mode === 'primary') { out.push(b('autovacuum launcher', 6)); out.push(b('logical replication launcher', 7)); }
  if (cl.mode !== 'primary') out.push(Object.assign(b('startup', 2), cl.paused ? { wtype: 'IPC', wev: 'RecoveryPause' } : {}));
  if (cl.recv && cl.recv.status === 'streaming') out.push(Object.assign(b('walreceiver', 9), { pid: cl.recv.pid }));
  for (const a of cl.act) out.push(a);
  for (const sb of X.standbys(L, S.H)) out.push({ pid: sb.cl.recv.spid, type: 'walsender', user: sb.cl.recv.user, app: sb.cl.recv.app, ip: sb.H.ip, start: sb.cl.recv.since, state: 'streaming', query: '', wtype: 'Activity', wev: 'WalSenderMain' });
  if (S.self && !cl.act.includes(S.self)) out.push(S.self);
  if (cl.ver >= 18) for (let k = 0; k < 3; k++) out.push(b('io worker', 11 + k));
  out.push(b('checkpointer', 3)); out.push(b('background writer', 4));
  if (cl.mode === 'primary') out.push(b('walwriter', 5));
  if (cl.mode === 'primary' && PG.setting(cl, 'archive_mode') !== 'off') out.push(b('archiver', 8));
  return out;
};
// Fonctions PostgreSQL liées à la session
X.pgFns = S => {
  const { L, H, cl } = S, st = cl.live, me = st.roles[S.user] || {}, su = !!me.super;
  const need = (ok, fn) => { if (!ok) throw pgErr(`permission denied for function ${fn}`); };
  const recov = fn => { if (cl.mode !== 'primary') throw pgErr('recovery is in progress', { hint: `WAL control functions cannot be executed during recovery.` }); };
  const relKey = n => { const s = String(n).toLowerCase(); return s.includes('.') ? s : ['public.' + s].find(k => st.dbs[S.db].rels[k]) || s; };
  return {
    version: () => X.pgVersion(cl.ver), current_user: () => S.user, session_user: () => S.user, user: () => S.user, current_database: () => S.db, current_schema: () => 'public',
    now: () => ({ $: 'ts', v: L.now }), current_timestamp: () => ({ $: 'ts', v: L.now }), clock_timestamp: () => ({ $: 'ts', v: L.now }), localtimestamp: () => ({ $: 'ts', v: L.now }), current_date: () => F.date(L.now),
    pg_postmaster_start_time: () => ({ $: 'ts', v: cl.start }), pg_backend_pid: () => S.self ? S.self.pid : 0, inet_server_addr: () => S.ip ? H.ip : null,
    pg_is_in_recovery: () => cl.mode !== 'primary',
    pg_current_wal_lsn: () => { recov(); return { $: 'lsn', v: PG.lsnNow(cl, L.now) }; },
    pg_current_wal_insert_lsn: () => { recov(); return { $: 'lsn', v: PG.lsnNow(cl, L.now) }; },
    pg_last_wal_receive_lsn: () => cl.mode === 'primary' ? null : { $: 'lsn', v: st.lsn },
    pg_last_wal_replay_lsn: () => cl.mode === 'primary' ? null : { $: 'lsn', v: st.lsn - 0x1a8 },
    pg_last_xact_replay_timestamp: () => cl.mode === 'primary' ? null : { $: 'ts', v: L.now - 2100 },
    pg_is_wal_replay_paused: () => { if (cl.mode === 'primary') throw pgErr('recovery is not in progress', { hint: 'Recovery control functions can only be executed during recovery.' }); return !!cl.paused; },
    pg_wal_replay_resume: () => { if (cl.mode === 'primary') throw pgErr('recovery is not in progress', { hint: 'Recovery control functions can only be executed during recovery.' }); need(su, 'pg_wal_replay_resume'); if (cl.paused) PG.promoteNow(L, H, cl, true); return ''; },
    pg_wal_lsn_diff: a => { const x = X.cast(a[0], 'pg_lsn', {}), y = X.cast(a[1], 'pg_lsn', {}); return x && y ? { $: 'num', v: x.v - y.v, sc: 0 } : null; },
    pg_walfile_name: a => { recov(); return X.walName(st.tli, X.cast(a[0], 'pg_lsn', {}).v); },
    pg_switch_wal: () => { recov(); need(su, 'pg_switch_wal'); const cur = PG.lsnNow(cl, L.now); st.lsn = cur; st.lsnT = L.now; if (cur % SEG > 0x28) { st.lsn = (X.segOf(cur) + 1) * SEG; } X.sync(L); return { $: 'lsn', v: cur + 0x18 }; },
    pg_reload_conf: () => { need(su, 'pg_reload_conf'); PG.reload(L, H, cl); X.ev(L, 'reload', { host: H.name, ver: cl.ver }); return true; },
    pg_size_pretty: a => a[0] == null ? null : X.sizeP(num(a[0])),
    pg_database_size: a => { const d = st.dbs[a[0]]; if (!d) throw pgErr(`database "${a[0]}" does not exist`); return Math.round(d.mb * 1048576); },
    pg_total_relation_size: a => { const r = st.dbs[S.db].rels[relKey(a[0])]; if (!r) throw pgErr(`relation "${a[0]}" does not exist`); return Math.round(r.mb * 1048576 * 1.42); },
    pg_relation_size: a => { const r = st.dbs[S.db].rels[relKey(a[0])]; if (!r) throw pgErr(`relation "${a[0]}" does not exist`); return Math.round(r.mb * 1048576); },
    pg_table_size: a => { const r = st.dbs[S.db].rels[relKey(a[0])]; if (!r) throw pgErr(`relation "${a[0]}" does not exist`); return Math.round(r.mb * 1048576 * 1.03); },
    pg_indexes_size: a => { const r = st.dbs[S.db].rels[relKey(a[0])]; if (!r) throw pgErr(`relation "${a[0]}" does not exist`); return Math.round(r.mb * 1048576 * 0.39); },
    pg_terminate_backend: a => PG.signal(S, num(a[0]), true), pg_cancel_backend: a => PG.signal(S, num(a[0]), false),
    pg_blocking_pids: a => { const t = PG.activity(S).find(x => x.pid === num(a[0])); return { $: 'arr', v: t && t.waitsFor ? [t.waitsFor] : [] }; },
    pg_create_physical_replication_slot: a => { recov(); need(su || me.repl, 'pg_create_physical_replication_slot'); const n = String(a[0]); if (!/^[a-z0-9_]+$/.test(n)) throw pgErr(`replication slot name "${n}" contains invalid character`, { hint: 'Replication slot names may only contain lower case letters, numbers, and the underscore character.' }); if (st.slots[n]) throw pgErr(`replication slot "${n}" already exists`); const res = a[1] === true || a[1] === 't' || a[1] === 'true'; st.slots[n] = { type: 'physical', restart: res ? PG.lsnNow(cl, L.now) : null, active: false, status: res ? 'reserved' : null, created: L.now, since: L.now }; X.ev(L, 'slot', { host: H.name, n }); return `(${n},${res ? X.lsn(PG.lsnNow(cl, L.now)) : ''})`; },
    pg_drop_replication_slot: a => { need(su || me.repl, 'pg_drop_replication_slot'); const n = String(a[0]), s = st.slots[n]; if (!s) throw pgErr(`replication slot "${n}" does not exist`); if (s.active) throw pgErr(`replication slot "${n}" is active for PID ${(X.standbys(L, H).find(x => x.cl.recv.slot === n) || { cl: { recv: {} } }).cl.recv.spid}`); const before = PG.walBytes(cl); delete st.slots[n]; st.ckptKeep = Math.max(st.ckptKeep || 0, before); X.ev(L, 'dropslot', { host: H.name, n }); return ''; },
    pg_promote: () => { need(su, 'pg_promote'); if (cl.mode === 'primary') throw pgErr('recovery is not in progress', { hint: 'Recovery control functions can only be executed during recovery.' }); PG.promoteNow(L, H, cl); X.sync(L); return true; },
    current_setting: a => { const k = String(a[0]).toLowerCase(); if (!PSET[k]) throw pgErr(`unrecognized configuration parameter "${a[0]}"`); return S.set && S.set[k] != null ? S.set[k] : (PSET[k].ctx === 'user' || PSET[k].ctx === 'superuser') && (me.cfg || {})[k] != null ? me.cfg[k] : PG.setting(cl, k); },
    has_table_privilege: a => { const [u, t, pv] = a.length === 2 ? [S.user, a[0], a[1]] : a; const r = st.dbs[S.db].rels[relKey(t)]; if (!r) throw pgErr(`relation "${t}" does not exist`); if (!st.roles[u]) throw pgErr(`role "${u}" does not exist`); return String(pv).split(',').some(x => X.hasPriv(st, u, r, 'r', X.PRIV[x.trim().toUpperCase()], cl.ver)); },
    has_schema_privilege: a => { const [u, n, pv] = a.length === 2 ? [S.user, a[0], a[1]] : a; const sc = st.dbs[S.db].schemas[n]; if (!sc) throw pgErr(`schema "${n}" does not exist`); return X.hasPriv(st, u, sc, 'n', X.PRIV[String(pv).toUpperCase()], cl.ver); },
    has_database_privilege: a => { const [u, n, pv] = a.length === 2 ? [S.user, a[0], a[1]] : a; const d = st.dbs[n]; if (!d) throw pgErr(`database "${n}" does not exist`); return d.acl == null ? (String(pv).toUpperCase() !== 'CREATE' || X.effRoles(st, u).has(d.owner) || !!(st.roles[u] || {}).super) : X.hasPriv(st, u, d, 'db', X.PRIV[String(pv).toUpperCase()], cl.ver); },
    pg_has_role: a => { const [u, r] = a.length === 2 ? [S.user, a[0]] : a; return X.memberOf(st, u, r); },
    age: a => typeof a[0] === 'number' ? st.xid - a[0] : isT(a[0], 'ts') ? { $: 'iv', v: L.now - a[0].v } : null,
    to_char: a => isT(a[0], 'ts') ? F.date(a[0].v) + ' ' + F.time(a[0].v) : X.show(a[0], 'pg'),
  };
};
PG.signal = (S, pid, kill) => {
  const { L, H, cl } = S, st = cl.live, me = st.roles[S.user] || {};
  const a = cl.act.find(x => x.pid === pid);
  if (!a) { if (PG.activity(S).some(x => x.pid === pid)) { if (!me.super) throw pgErr(`permission denied to ${kill ? 'terminate' : 'cancel'} process`, { detail: `Only roles with the SUPERUSER attribute may ${kill ? 'terminate' : 'cancel'} processes of roles with the SUPERUSER attribute.` }); return false; } return (L.ev.push({ k: 'warn', t: L.now }), PG.warn(S, `PID ${pid} is not a PostgreSQL backend process`), false); }
  if (!me.super && !X.memberOf(st, S.user, 'pg_signal_backend') && a.user !== S.user) throw pgErr(`permission denied to ${kill ? 'terminate' : 'cancel'} process`, { detail: `Only roles with privileges of the role whose process is being ${kill ? 'terminated' : 'canceled'} or with privileges of the "pg_signal_backend" role may ${kill ? 'terminate' : 'cancel'} this process.` });
  if (kill) {
    cl.act = cl.act.filter(x => x !== a);
    PG.log(L, H, cl, 'FATAL', 'terminating connection due to administrator command', `${a.user}@${a.db}`, a.pid);
    const free = id => { for (const w of cl.act) if (w.waitsFor === id) { w.waitsFor = null; w.waits = null; w.state = 'idle'; w.wtype = 'Client'; w.wev = 'ClientRead'; w.sc = L.now; w.holds = []; w.xact = null; if (w.query && /^ALTER TABLE/.test(w.query)) PG.log(L, H, cl, 'LOG', `process ${w.pid} acquired AccessExclusiveLock on relation 16412 of database 16388 after ${Math.round((L.now - w.qstart) / 10) / 100} ms`, `${w.user}@${w.db}`, w.pid); free(w.pid); } };
    free(pid);
    X.ev(L, 'terminate', { host: H.name, pid, user: a.user, state: a.state });
  } else if (a.state === 'active') { a.state = 'idle'; a.sc = L.now; PG.log(L, H, cl, 'ERROR', 'canceling statement due to user request', `${a.user}@${a.db}`, a.pid); }
  return true;
};
PG.warn = (S, m) => { (S.notices = S.notices || []).push('WARNING:  ' + m); };

// ------------------------------------------------------------------------------- exécution d'une instruction PostgreSQL
// S : { L, H, cl, user, db, self, ip, fmt:{x,tuples,unaligned,sep}, set:{} } → { out } (sortie psql complète, erreurs comprises)
X.pgSplit = text => { // découpe sur « ; » hors guillemets et parenthèses ; renvoie { stmts, rest }
  const out = []; let cur = '', q = null, depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { cur += c; if (c === q) { if (text[i + 1] === q && q === "'") { cur += text[++i]; } else q = null; } continue; }
    if (c === '-' && text[i + 1] === '-') { while (i < text.length && text[i] !== '\n') i++; cur += '\n'; continue; }
    if (c === "'" || c === '"') { q = c; cur += c; continue; }
    if (c === '(') depth++; if (c === ')') depth--;
    if (c === ';' && depth <= 0) { if (cur.trim()) out.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  return { stmts: out, rest: cur, q, depth };
};
const PGERR = (src, e) => {
  let s = `ERROR:  ${e.message}`;
  if (e.pos != null && !e.sim) { const before = src.slice(0, e.pos), ln = before.split('\n').length, line = src.split('\n')[ln - 1], col = before.length - before.lastIndexOf('\n') - 1; const pre = `LINE ${ln}: `; s += `\n${pre}${line}\n${' '.repeat(pre.length + col)}^`; }
  if (e.sim) s = e.message;
  if (e.detail) s += `\nDETAIL:  ${e.detail}`; if (e.hint) s += `\nHINT:  ${e.hint}`;
  return s;
};
X.pgExec = (S, sql) => {
  const { L, H, cl } = S;
  if (!cl.running || !cl.live) return { out: 'FATAL:  terminating connection due to administrator command\nserver closed the connection unexpectedly\n\tThis probably means the server terminated abnormally\n\tbefore or while processing the request.\nThe connection to the server was lost. Attempting reset: Failed.', lost: true };
  if (S.self) { S.self.query = sql; S.self.qstart = L.now; S.self.state = 'active'; S.self.sc = L.now; }
  S.notices = [];
  let r;
  try { r = X.pgStmt(S, sql); }
  catch (e) {
    if (!(e instanceof SqlErr)) { console.error(e); r = { out: '(simulation) erreur interne : ' + e.message }; }
    else { r = { out: PGERR(sql, e), err: true }; if (S.inTx) S.txFailed = true; PG.log(L, H, cl, 'ERROR', e.message, `${S.user}@${S.db}`, S.self && S.self.pid); }
  }
  if (S.self) { S.self.state = S.inTx ? (S.txFailed ? 'idle in transaction (aborted)' : 'idle in transaction') : 'idle'; S.self.sc = L.now; }
  if (PG.setting(cl, 'log_statement') === 'all' || (PG.setting(cl, 'log_statement') === 'ddl' && /^(CREATE|ALTER|DROP|GRANT|REVOKE)/i.test(sql)) || (PG.setting(cl, 'log_statement') === 'mod' && /^(CREATE|ALTER|DROP|GRANT|REVOKE|INSERT|UPDATE|DELETE|TRUNCATE|COPY)/i.test(sql))) PG.log(L, H, cl, 'LOG', 'statement: ' + sql.replace(/;?\s*$/, ';'), `${S.user}@${S.db}`, S.self && S.self.pid);
  const ld = X.pval('log_min_duration_statement', S.set && S.set.log_min_duration_statement || PG.setting(cl, 'log_min_duration_statement'), cl.ver);
  if (r.ms && ld.ms >= 0 && r.ms >= ld.ms) PG.log(L, H, cl, 'LOG', `duration: ${r.ms.toFixed(3)} ms  statement: ${sql}`, `${S.user}@${S.db}`, S.self && S.self.pid);
  X.sync(L);
  return { out: (S.notices.length ? S.notices.join('\n') + '\n' : '') + (r.out || ''), err: r.err };
};
const RE = (s, re) => re.exec(s.replace(/\s+/g, ' ').trim());
const unq = s => s == null ? s : s.replace(/^"(.*)"$/, '$1');
const idl = s => /^".*"$/.test(s) ? s.slice(1, -1) : s.toLowerCase();
X.pgStmt = (S, sql) => {
  const { L, H, cl } = S, st = cl.live, me = st.roles[S.user] || {}, su = !!me.super, ver = cl.ver, db = st.dbs[S.db];
  const s = sql.replace(/\s+/g, ' ').trim(), U = s.toUpperCase();
  const tag = t => ({ out: t });
  const ro = () => { if (cl.mode !== 'primary') throw pgErr(`cannot execute ${U.split(' ').slice(0, 2).join(' ')} in a read-only transaction`); };
  const needSu = what => { if (!su) throw pgErr(`permission denied to ${what}`); };
  const roleOr = n => { const r = st.roles[n] || (PG.BUILTIN.includes(n) ? X.mkRole(n) : null); if (!r) throw pgErr(`role "${n}" does not exist`); return r; };
  if (S.txFailed && !/^(ROLLBACK|ABORT|COMMIT|END)\b/.test(U)) throw pgErr('current transaction is aborted, commands ignored until end of transaction block');
  let m;
  if (/^(SELECT|TABLE)\b/.test(U)) {
    const t0 = Date.now();
    const src = /^TABLE\b/.test(U) ? 'SELECT * FROM ' + s.slice(6) : s;
    let toks; try { toks = X.lex(src, 'pg'); } catch (e) { throw e; }
    const P = new X.Parser(toks, 'pg', src); const q = P.select(); if (P.peek() && !P.is(';')) P.fail();
    const res = X.select(q, { dial: 'pg', rel: (p, a) => p.length === 1 && p[0] === 'pg_ls_waldir' ? X.pgRel(S, ['pg_ls_waldir']) : X.pgRel(S, p, a), fns: X.pgFns(S) });
    X.ev(L, 'sql', { host: H.name, user: S.user, db: S.db, q: s, n: res.rows.length, rows: res.rows.slice(0, 5).map(r => r.map(v => X.show(v, 'pg'))) });
    return { out: X.psqlTable(res, S.fmt || {}), ms: res.rows.length * 0.04 + 0.3 + (Date.now() - t0) * 0 };
  }
  if ((m = RE(s, /^SHOW (ALL|[\w.]+)$/i))) {
    if (m[1].toUpperCase() === 'ALL') return { out: X.psqlTable(RA('name setting description', Object.keys(PSET).filter(k => !PSET[k].fixed && (!PSET[k].from || ver >= PSET[k].from)).sort().map(k => ({ name: PSET[k].name || k, setting: PG.setting(cl, k), description: PSET[k].d || '' }))), S.fmt) };
    const k = m[1].toLowerCase(); if (!PSET[k] || (PSET[k].from && ver > 0 && ver < PSET[k].from)) { if (/^(server_version|data_checksums|server_version_num|is_superuser)$/.test(k)) return { out: X.psqlTable(RA(k, [{ [k]: k === 'server_version' ? PGFULL(ver) : k === 'server_version_num' ? String(ver * 10000 + +PGV[ver].split('.')[1]) : k === 'is_superuser' ? (su ? 'on' : 'off') : (st.checksums ? 'on' : 'off') }]), S.fmt) }; throw pgErr(`unrecognized configuration parameter "${m[1]}"`); }
    const v = k === 'data_directory' ? cl.data : k === 'hba_file' ? cl.conf + '/pg_hba.conf' : k === 'config_file' ? cl.conf + '/postgresql.conf' : (S.set && S.set[k] != null ? S.set[k] : (me.cfg || {})[k] != null ? me.cfg[k] : PG.setting(cl, k));
    if (PSET[k].fixed && !su && !X.memberOf(st, S.user, 'pg_read_all_settings')) throw pgErr(`permission denied to examine "${k}"`, { detail: 'Only roles with privileges of the "pg_read_all_settings" role may examine this parameter.' });
    X.ev(L, 'show', { host: H.name, k, v });
    return { out: X.psqlTable(RA(PSET[k].name || k, [{ [PSET[k].name || k]: v }]), S.fmt) };
  }
  if ((m = RE(s, /^SET (?:SESSION |LOCAL )?ROLE (\S+)$/i))) { const n = idl(m[1]); if (n !== 'none') { roleOr(n); if (!su && !X.memberOf(st, S.user, n)) throw pgErr(`permission denied to set role "${n}"`); } S.setRole = n === 'none' ? null : n; return tag('SET'); }
  if ((m = RE(s, /^SET (?:SESSION |LOCAL )?([\w.]+) ?(?:=|TO) ?(.+)$/i))) { const k = m[1].toLowerCase(); if (!PSET[k]) throw pgErr(`unrecognized configuration parameter "${m[1]}"`); if (!['user', 'superuser'].includes(PSET[k].ctx)) throw pgErr(`parameter "${k}" cannot be changed now`); if (PSET[k].ctx === 'superuser' && !su) throw pgErr(`permission denied to set parameter "${k}"`); const r = X.pval(k, m[2].replace(/^'|'$/g, ''), ver); if (r.err) throw pgErr(r.err, { hint: r.hint }); S.set = S.set || {}; S.set[k] = r.v; return tag('SET'); }
  if ((m = RE(s, /^RESET ([\w.]+)$/i))) { if (S.set) delete S.set[m[1].toLowerCase()]; return tag('RESET'); }
  if ((m = RE(s, /^ALTER SYSTEM (SET|RESET) ([\w.]+|ALL)(?: ?(?:=|TO) ?(.+))?$/i))) {
    if (!su) throw pgErr(`permission denied to set parameter "${m[2]}"`);
    if (S.inTx) throw pgErr('ALTER SYSTEM cannot run inside a transaction block');
    const k = m[2].toLowerCase(), fileN = cl.data + '/postgresql.auto.conf', f = FS.get(L, H, fileN);
    let lines = (f ? f.b : PG.AUTO).split('\n').filter(x => x && !x.startsWith('#'));
    const drop = key => { lines = lines.filter(x => !new RegExp('^' + key + '\\s*=', 'i').test(x)); };
    if (m[1].toUpperCase() === 'RESET' || (m[3] && m[3].toUpperCase() === 'DEFAULT')) { if (k === 'all') lines = []; else { if (!PSET[k]) throw pgErr(`unrecognized configuration parameter "${m[2]}"`); drop(k); } }
    else {
      if (!PSET[k] || PSET[k].fixed || (PSET[k].from && ver < PSET[k].from)) throw pgErr(PSET[k] && PSET[k].fixed ? `parameter "${k}" cannot be changed` : `unrecognized configuration parameter "${m[2]}"`);
      if (!m[3]) throw pgErr('syntax error at end of input', { pos: sql.length });
      const raw = m[3].trim(), vals = raw.match(/'(?:[^']|'')*'|[^,\s]+/g) || [raw];
      const v = vals.length > 1 ? vals.map(x => x.replace(/^'|'$/g, '')).join(', ') : raw.replace(/^'(.*)'$/s, '$1').replace(/''/g, "'");
      const r = X.pval(k, v, ver); if (r.err) throw pgErr(r.err, { hint: r.hint });
      drop(k); lines.push(`${k} = '${v.replace(/'/g, "''")}'`);
    }
    FS.file(L, H, fileN, PG.AUTO + lines.map(x => x + '\n').join(''), 'postgres', 'postgres', 0o600);
    X.ev(L, 'altersystem', { host: H.name, k, v: m[3] });
    return tag('ALTER SYSTEM');
  }
  // --- rôles
  if ((m = RE(s, /^CREATE (ROLE|USER|GROUP) ("[^"]+"|\w+)(?: WITH)?(.*)$/i))) {
    ro(); const n = idl(m[2]); if (!su && !me.createrole) throw pgErr('permission denied to create role', { detail: 'Only roles with the CREATEROLE attribute may create roles.' });
    if (st.roles[n] || PG.BUILTIN.includes(n)) throw pgErr(`role "${n}" already exists`);
    if (/^pg_/.test(n)) throw pgErr(`role name "${n}" is reserved`, { detail: 'Role names starting with "pg_" are reserved.' });
    const R = X.mkRole(n, { login: m[1].toUpperCase() === 'USER' }); PG.roleOpts(S, R, m[3], true); st.roles[n] = R;
    if (!su && me.createrole) { R.in = R.in || []; }
    X.ev(L, 'createrole', { host: H.name, n });
    return tag('CREATE ROLE');
  }
  if ((m = RE(s, /^ALTER (?:ROLE|USER) ("[^"]+"|\w+) RENAME TO ("[^"]+"|\w+)$/i))) { ro(); const a = idl(m[1]), b = idl(m[2]); const R = roleOr(a); if (st.roles[b]) throw pgErr(`role "${b}" already exists`); delete st.roles[a]; R.name = b; st.roles[b] = R; if (R.pw) { R.pw = null; PG.warn(S, ''); S.notices.pop(); S.notices.push('NOTICE:  MD5 password cleared because of role rename'); } return tag('ALTER ROLE'); }
  if ((m = RE(s, /^ALTER (?:ROLE|USER) ("[^"]+"|\w+)(?: IN DATABASE (\w+))? SET ([\w.]+) ?(?:=|TO) ?(.+)$/i))) { ro(); const R = roleOr(idl(m[1])); if (!su && !(me.createrole && !R.super)) throw pgErr(`permission denied to alter role`); const k = m[3].toLowerCase(); if (!PSET[k]) throw pgErr(`unrecognized configuration parameter "${m[3]}"`); const r = X.pval(k, m[4].replace(/^'|'$/g, ''), ver); if (r.err) throw pgErr(r.err, { hint: r.hint }); R.cfg = R.cfg || {}; R.cfg[k] = r.v; X.ev(L, 'rolecfg', { host: H.name, n: R.name, k, v: r.v }); return tag('ALTER ROLE'); }
  if ((m = RE(s, /^ALTER (?:ROLE|USER) ("[^"]+"|\w+) RESET ([\w.]+|ALL)$/i))) { ro(); const R = roleOr(idl(m[1])); if (m[2].toUpperCase() === 'ALL') R.cfg = {}; else if (R.cfg) delete R.cfg[m[2].toLowerCase()]; return tag('ALTER ROLE'); }
  if ((m = RE(s, /^ALTER (?:ROLE|USER) ("[^"]+"|\w+)(?: WITH)?(.*)$/i))) {
    ro(); const R = roleOr(idl(m[1]));
    if (!su) { if (!me.createrole || R.super || /SUPERUSER|REPLICATION|BYPASSRLS/i.test(m[2])) { if (!(R.name === S.user && /^\s*(ENCRYPTED )?PASSWORD/i.test(m[2]))) throw pgErr('permission denied to alter role', { detail: `Only roles with the ${/SUPERUSER/i.test(m[2]) || R.super ? 'SUPERUSER' : 'CREATEROLE'} attribute${/SUPERUSER/i.test(m[2]) ? '' : ' and the ADMIN option on role "' + R.name + '"'} may alter ${/SUPERUSER/i.test(m[2]) || R.super ? 'roles with the SUPERUSER attribute' : 'this role'}.` }); } }
    PG.roleOpts(S, R, m[2], false); X.ev(L, 'alterrole', { host: H.name, n: R.name, opts: m[2] });
    return tag('ALTER ROLE');
  }
  if ((m = RE(s, /^DROP (?:ROLE|USER|GROUP) (IF EXISTS )?(.+)$/i))) {
    ro(); if (!su && !me.createrole) throw pgErr('permission denied to drop role');
    for (const n0 of m[2].split(',').map(x => idl(x.trim()))) {
      if (!st.roles[n0]) { if (m[1]) { S.notices.push(`NOTICE:  role "${n0}" does not exist, skipping`); continue; } throw pgErr(`role "${n0}" does not exist`); }
      if (n0 === S.user) throw pgErr('current user cannot be dropped');
      const owns = PG.ownedBy(st, n0); if (owns.length) throw pgErr(`role "${n0}" cannot be dropped because some objects depend on it`, { detail: owns.slice(0, 6).join('\n') + (owns.length > 6 ? `\nand ${owns.length - 6} other objects (see server log for list)` : '') });
      delete st.roles[n0]; for (const R of Object.values(st.roles)) R.in = (R.in || []).filter(x => x !== n0);
    }
    return tag('DROP ROLE');
  }
  // --- droits
  if ((m = RE(s, /^ALTER DEFAULT PRIVILEGES(?: FOR (?:ROLE|USER) (\w+))?(?: IN SCHEMA ([\w, ]+?))? (GRANT|REVOKE) (.+?) ON (TABLES|SEQUENCES|FUNCTIONS|SCHEMAS) (?:TO|FROM) (.+)$/i))) {
    ro(); const owner = m[1] ? idl(m[1]) : S.user; roleOr(owner);
    if (!su && !X.memberOf(st, S.user, owner)) throw pgErr(`permission denied to change default privileges`);
    const type = { TABLES: 'r', SEQUENCES: 'S', FUNCTIONS: 'f', SCHEMAS: 'n' }[m[5].toUpperCase()];
    const letters = PG.privLetters(m[4], type, ver);
    for (const sc of (m[2] ? m[2].split(',').map(x => x.trim().toLowerCase()) : [''])) { if (sc && !db.schemas[sc]) throw pgErr(`schema "${sc}" does not exist`);
      for (const g of m[6].split(',').map(x => idl(x.trim()))) { if (g !== 'public') roleOr(g);
        let d = db.dacl.find(x => x.owner === owner && x.schema === sc && x.type === type && x.grantee === g);
        if (!d) { d = { owner, schema: sc, type, grantee: g, privs: '' }; db.dacl.push(d); }
        d.privs = m[3].toUpperCase() === 'GRANT' ? X.sortPriv(d.privs + letters) : [...d.privs].filter(c => !letters.includes(c)).join('');
      } }
    db.dacl = db.dacl.filter(d => d.privs);
    X.ev(L, 'dacl', { host: H.name, owner });
    return tag('ALTER DEFAULT PRIVILEGES');
  }
  if ((m = RE(s, /^(GRANT|REVOKE) (.+?) ON (TABLE |SEQUENCE |SCHEMA |DATABASE |ALL TABLES IN SCHEMA |ALL SEQUENCES IN SCHEMA )?(.+?) (TO|FROM) (.+?)( WITH GRANT OPTION| CASCADE| RESTRICT)?$/i))) {
    ro(); const grant = m[1].toUpperCase() === 'GRANT', kindW = (m[3] || 'TABLE ').trim().toUpperCase();
    const kind = /SEQUENCE/.test(kindW) ? 'S' : kindW === 'SCHEMA' ? 'n' : kindW === 'DATABASE' ? 'db' : 'r';
    const letters = PG.privLetters(m[2], kind, ver);
    const who = m[6].split(',').map(x => { const t = x.trim(); return /^public$/i.test(t) ? 'PUBLIC' : idl(t); });
    who.forEach(g => { if (g !== 'PUBLIC') roleOr(g); });
    const objs = [];
    for (const raw of m[4].split(',').map(x => x.trim())) {
      if (/^ALL (TABLES|SEQUENCES)/.test(kindW)) { const sc = raw.toLowerCase(); if (!db.schemas[sc]) throw pgErr(`schema "${sc}" does not exist`); for (const [k, r] of Object.entries(db.rels)) if (k.startsWith(sc + '.') && (kind === 'S' ? r.kind === 'S' : r.kind !== 'S')) objs.push([k, r]); for (const [k, r] of Object.entries(db.seqs || {})) if (kind === 'S' && k.startsWith(sc + '.')) objs.push([k, r]); }
      else if (kind === 'n') { const sc = db.schemas[raw.toLowerCase()]; if (!sc) throw pgErr(`schema "${raw}" does not exist`); objs.push([raw.toLowerCase(), sc]); }
      else if (kind === 'db') { const d = st.dbs[idl(raw)]; if (!d) throw pgErr(`database "${raw}" does not exist`); objs.push([d.name, d]); }
      else { const k = raw.includes('.') ? raw.toLowerCase() : 'public.' + raw.toLowerCase(); const o = kind === 'S' ? (db.seqs || {})[k] : db.rels[k]; if (!o) throw pgErr(kind === 'S' ? `relation "${raw}" does not exist` : `relation "${raw}" does not exist`); objs.push([k, o]); }
    }
    for (const [k, o] of objs) {
      const owner = o.owner === 'pg_database_owner' ? db.owner : o.owner;
      if (!su && !X.effRoles(st, S.user).has(owner)) { S.notices.push(`WARNING:  no privileges were ${grant ? 'granted' : 'revoked'} for "${k.split('.').pop()}"`); continue; }
      for (const g of who) X.grant(o, kind === 'db' ? 'db' : kind, ver, g, letters, !grant);
    }
    X.ev(L, grant ? 'grant' : 'revoke', { host: H.name, objs: objs.map(x => x[0]), who, letters });
    return tag(grant ? 'GRANT' : 'REVOKE');
  }
  if ((m = RE(s, /^(GRANT|REVOKE) ([\w", ]+?) (TO|FROM) ([\w", ]+?)(?: WITH (ADMIN|INHERIT|SET) (OPTION|TRUE|FALSE))?(?: GRANTED BY \w+)?$/i)) && !/\bON\b/i.test(s)) {
    ro(); const grant = m[1].toUpperCase() === 'GRANT';
    const roles = m[2].split(',').map(x => idl(x.trim())), who = m[4].split(',').map(x => idl(x.trim()));
    for (const r of roles) { const R = roleOr(r); if (!su && !(me.createrole)) throw pgErr(`permission denied to ${grant ? 'grant' : 'revoke'} role "${r}"`, { detail: `Only roles with the ADMIN option on role "${r}" may ${grant ? 'grant' : 'revoke'} this role.` }); if (R.super && !su) throw pgErr(`permission denied to grant role "${r}"`); }
    for (const w of who) { const W = st.roles[w]; if (!W) roleOr(w); if (!W) throw pgErr(`role "${w}" does not exist`); for (const r of roles) { if (grant) { if (X.memberOf(st, r, w)) throw pgErr(`role "${w}" is a member of role "${r}"`); if ((W.in || []).includes(r)) S.notices.push(`NOTICE:  role "${w}" has already been granted membership in role "${r}" by role "${S.user}"`); else (W.in = W.in || []).push(r); } else { if (!(W.in || []).includes(r)) S.notices.push(`WARNING:  role "${w}" has not been granted membership in role "${r}" by role "${S.user}"`); W.in = (W.in || []).filter(x => x !== r); } } }
    X.ev(L, 'member', { host: H.name, roles, who, grant });
    return tag(grant ? 'GRANT ROLE' : 'REVOKE ROLE');
  }
  if ((m = RE(s, /^REASSIGN OWNED BY ([\w", ]+) TO (\w+|"[^"]+")$/i))) {
    ro(); const from = m[1].split(',').map(x => idl(x.trim())), to = idl(m[2]); roleOr(to); from.forEach(roleOr);
    if (!su && !(from.every(f => X.memberOf(st, S.user, f)) && X.memberOf(st, S.user, to))) throw pgErr('permission denied to reassign objects', { detail: `Only roles with privileges of role "${from[0]}" may reassign objects owned by it.` });
    let n = 0; const mv = o => { if (from.includes(o.owner)) { if (o.acl && o.acl[o.owner] != null) { o.acl[to] = o.acl[o.owner]; delete o.acl[o.owner]; } o.owner = to; n++; } };
    Object.values(db.schemas).forEach(mv); Object.values(db.rels).forEach(mv); Object.values(db.seqs || {}).forEach(mv); for (const d of Object.values(st.dbs)) if (from.includes(d.owner)) { d.owner = to; n++; }
    db.dacl.forEach(d => { if (from.includes(d.owner)) d.owner = to; });
    X.ev(L, 'reassign', { host: H.name, from, to, db: S.db, n });
    return tag('REASSIGN OWNED');
  }
  if ((m = RE(s, /^ALTER (TABLE|SCHEMA|DATABASE|SEQUENCE) (?:IF EXISTS )?([\w."]+) OWNER TO (\w+|"[^"]+")$/i))) {
    ro(); const k = m[1].toUpperCase(), n = m[2].replace(/"/g, '').toLowerCase(), to = idl(m[3]); roleOr(to);
    const o = k === 'SCHEMA' ? db.schemas[n] : k === 'DATABASE' ? st.dbs[n] : k === 'SEQUENCE' ? (db.seqs || {})[n.includes('.') ? n : 'public.' + n] : db.rels[n.includes('.') ? n : 'public.' + n];
    if (!o) throw pgErr(k === 'SCHEMA' ? `schema "${n}" does not exist` : k === 'DATABASE' ? `database "${n}" does not exist` : `relation "${n}" does not exist`);
    if (!su && !(X.effRoles(st, S.user).has(o.owner) && X.memberOf(st, S.user, to))) throw pgErr(`must be owner of ${k.toLowerCase()} ${n.split('.').pop()}`);
    if (o.acl && o.acl[o.owner] != null) { o.acl[to] = o.acl[o.owner]; delete o.acl[o.owner]; } o.owner = to;
    return tag(k === 'DATABASE' ? 'ALTER DATABASE' : k === 'SCHEMA' ? 'ALTER SCHEMA' : k === 'SEQUENCE' ? 'ALTER SEQUENCE' : 'ALTER TABLE');
  }
  // --- bases
  if ((m = RE(s, /^CREATE DATABASE ("[^"]+"|\w+)(?: WITH)?(.*)$/i))) {
    ro(); if (S.inTx) throw pgErr('CREATE DATABASE cannot run inside a transaction block');
    const n = idl(m[1]); if (!su && !me.createdb) throw pgErr('permission denied to create database');
    if (st.dbs[n]) throw pgErr(`database "${n}" already exists`);
    const ow = /OWNER\s*=?\s*("?[\w]+"?)/i.exec(m[2]); const owner = ow ? idl(ow[1]) : S.user; roleOr(owner);
    if (!su && owner !== S.user && !X.memberOf(st, S.user, owner)) throw pgErr(`permission denied to create database`, { detail: `Only roles with privileges of role "${owner}" may create a database owned by it.` });
    st.dbs[n] = PG.newDb(n, owner, 7.6); X.ev(L, 'createdb', { host: H.name, n, owner });
    return tag('CREATE DATABASE');
  }
  if ((m = RE(s, /^DROP DATABASE (IF EXISTS )?("[^"]+"|\w+)( WITH \(FORCE\)| \(FORCE\))?$/i))) {
    ro(); const n = idl(m[2]), d = st.dbs[n];
    if (!d) { if (m[1]) return { out: `NOTICE:  database "${n}" does not exist, skipping\nDROP DATABASE` }; throw pgErr(`database "${n}" does not exist`); }
    if (!su && !X.effRoles(st, S.user).has(d.owner)) throw pgErr(`must be owner of database ${n}`);
    if (n === S.db) throw pgErr('cannot drop the currently open database');
    const others = cl.act.filter(a => a.db === n);
    if (others.length && !m[3]) throw pgErr(`database "${n}" is being accessed by other users`, { detail: `There ${others.length > 1 ? 'are' : 'is'} ${others.length} other session${others.length > 1 ? 's' : ''} using the database.` });
    cl.act = cl.act.filter(a => a.db !== n); delete st.dbs[n]; X.ev(L, 'dropdb', { host: H.name, n });
    return tag('DROP DATABASE');
  }
  if ((m = RE(s, /^CREATE SCHEMA (IF NOT EXISTS )?(\w+)(?: AUTHORIZATION (\w+))?$/i))) { ro(); const n = m[2].toLowerCase(); if (db.schemas[n]) { if (m[1]) return { out: `NOTICE:  schema "${n}" already exists, skipping\nCREATE SCHEMA` }; throw pgErr(`schema "${n}" already exists`); } if (!su && !X.hasPriv(st, S.user, db, 'db', 'C', ver) && !X.effRoles(st, S.user).has(db.owner)) throw pgErr(`permission denied for database ${S.db}`); db.schemas[n] = { owner: m[3] ? idl(m[3]) : S.user, acl: null }; return tag('CREATE SCHEMA'); }
  // --- maintenance
  if ((m = RE(s, /^VACUUM(?: \(([^)]*)\))?((?: (?:FULL|FREEZE|VERBOSE|ANALYZE|ANALYSE))*)(?: ([\w.]+))?$/i))) {
    ro(); if (S.inTx) throw pgErr('VACUUM cannot run inside a transaction block');
    const opts = ((m[1] || '') + ' ' + (m[2] || '')).toUpperCase(), verbose = /VERBOSE/.test(opts), analyze = /ANALY[SZ]E/.test(opts), full = /FULL(?! FALSE)/.test(opts) && !/FULL (FALSE|OFF)/.test(opts);
    const keys = m[3] ? [PG.relKey(db, m[3])] : Object.keys(db.rels);
    if (m[3] && !db.rels[keys[0]]) throw pgErr(`relation "${m[3]}" does not exist`);
    const out = [];
    for (const k of keys) {
      const r = db.rels[k]; const [sc, rn] = k.split('.');
      if (!su && !X.effRoles(st, S.user).has(r.owner) && !X.memberOf(st, S.user, 'pg_maintain')) { out.push(`WARNING:  permission denied to vacuum "${rn}", skipping it`); continue; }
      if (full) { const holder = cl.act.find(a => (a.holds || []).includes(k)); if (holder) { const me2 = S.self; if (me2) { me2.state = 'active'; me2.waits = k; me2.waitsFor = holder.pid; me2.wtype = 'Lock'; me2.wev = 'relation'; } return { out: '(simulation) VACUUM FULL attend un verrou AccessExclusiveLock sur ' + k + ' : la session ' + holder.pid + ' le détient. Annule avec Ctrl+C.', err: true }; } }
      const old = PG.oldestXmin(S, k), dead = r.dead || 0, live = PG.rows(r), pages = Math.max(1, Math.round(r.mb * 128));
      const removed = old ? 0 : dead, keep = old ? dead : 0;
      if (verbose) {
        out.push(`INFO:  vacuuming "${S.db}.${sc}.${rn}"`);
        out.push(`INFO:  finished vacuuming "${S.db}.${sc}.${rn}": index scans: ${removed ? 1 : 0}`, `pages: 0 removed, ${pages} remain, ${pages} scanned (100.00% of total)`, `tuples: ${removed} removed, ${live + keep} remain, ${keep} are dead but not yet removable`, `removable cutoff: ${old ? old.xmin : st.xid}, which was ${old ? st.xid - old.xmin : 0} XIDs old when operation ended`, `frozen: 0 pages from table (0.00% of total) had 0 tuples frozen`);
        if (removed) out.push(`index scan needed: ${Math.round(pages * 0.52)} pages from table (52.12% of total) had ${removed} dead item identifiers removed`);
        for (const ix of (X.BIZ[k] || { idx: [] }).idx) out.push(`index "${ix}": pages: ${Math.max(2, Math.round(pages * 0.08))} in total, 0 newly deleted, 0 currently deleted, 0 reusable`);
        out.push(`avg read rate: 61.874 MB/s, avg write rate: 40.912 MB/s`, `buffer usage: ${pages * 2} hits, ${pages} misses, ${Math.round(pages * 0.66)} dirtied`, `WAL usage: ${Math.round(removed * 0.025) + 3} records, ${Math.round(pages * 0.66)} full page images, ${Math.round(pages * 5900)} bytes`, `system usage: CPU: user: ${(pages / 34000).toFixed(2)} s, system: ${(pages / 125000).toFixed(2)} s, elapsed: ${(pages / 8000 + 0.01).toFixed(2)} s`);
      }
      r.dead = keep; r.vac = L.now; r.del = (r.del || 0) + removed;
      if (analyze) { r.ana = L.now; if (verbose) out.push(`INFO:  analyzing "${sc}.${rn}"`, `INFO:  "${rn}": scanned ${Math.min(pages, 30000)} of ${pages} pages, containing ${live} live rows and ${keep} dead rows; ${Math.min(live, 30000)} rows in sample, ${live} estimated total rows`); }
      if (full && !old) { r.mb = Math.max(0.01, r.mb * live / Math.max(1, live + dead)); }
      X.ev(L, 'vacuum', { host: H.name, db: S.db, k, removed, keep, analyze, full });
    }
    X.tick(L, 2);
    return { out: out.concat('VACUUM').join('\n') };
  }
  if ((m = RE(s, /^ANALY[SZ]E(?: \(?VERBOSE\)?)?(?: ([\w.]+))?$/i))) {
    ro(); const keys = m[1] ? [PG.relKey(db, m[1])] : Object.keys(db.rels); if (m[1] && !db.rels[keys[0]]) throw pgErr(`relation "${m[1]}" does not exist`);
    const out = []; for (const k of keys) { const r = db.rels[k]; if (!su && !X.effRoles(st, S.user).has(r.owner) && !X.memberOf(st, S.user, 'pg_maintain')) { out.push(`WARNING:  permission denied to analyze "${k.split('.')[1]}", skipping it`); continue; } r.ana = L.now; if (/VERBOSE/i.test(s)) out.push(`INFO:  analyzing "${k}"`, `INFO:  "${k.split('.')[1]}": scanned ${Math.max(1, Math.round(r.mb * 128))} of ${Math.max(1, Math.round(r.mb * 128))} pages, containing ${PG.rows(r)} live rows and ${r.dead || 0} dead rows; ${Math.min(PG.rows(r), 30000)} rows in sample, ${PG.rows(r)} estimated total rows`); }
    X.ev(L, 'analyze', { host: H.name, db: S.db, keys });
    return { out: out.concat('ANALYZE').join('\n') };
  }
  if (/^CHECKPOINT$/.test(U)) { if (!su && !X.memberOf(st, S.user, 'pg_checkpoint')) throw pgErr('permission denied to execute CHECKPOINT command', { detail: 'Only roles with privileges of the "pg_checkpoint" role may execute this command.' }); if (cl.mode === 'primary') { st.ckptKeep = null; st.ckpt = L.now; PG.log(L, H, cl, 'LOG', 'checkpoint starting: immediate force wait'); PG.log(L, H, cl, 'LOG', `checkpoint complete: wrote 2841 buffers (0.5%); 0 WAL file(s) added, ${Math.max(0, Math.round(PG.walBytes(cl) / SEG))} removed, 0 recycled; write=0.212 s, sync=0.044 s, total=0.301 s`); } X.ev(L, 'checkpoint', { host: H.name }); return tag('CHECKPOINT'); }
  if ((m = RE(s, /^REINDEX(?: \(VERBOSE\))? (INDEX|TABLE|DATABASE|SCHEMA)( CONCURRENTLY)? ([\w.]+)$/i))) { ro(); X.ev(L, 'reindex', { host: H.name, k: m[3] }); return tag('REINDEX'); }
  // --- transactions
  if (/^(BEGIN|START TRANSACTION)/.test(U)) { if (S.inTx) S.notices.push('WARNING:  there is already a transaction in progress'); S.inTx = true; S.txFailed = false; if (S.self) S.self.xact = L.now; return tag('BEGIN'); }
  if (/^(COMMIT|END)$/.test(U)) { const was = S.txFailed; if (!S.inTx) S.notices.push('WARNING:  there is no transaction in progress'); S.inTx = false; S.txFailed = false; if (S.self) S.self.xact = null; return tag(was ? 'ROLLBACK' : 'COMMIT'); }
  if (/^(ROLLBACK|ABORT)$/.test(U)) { if (!S.inTx) S.notices.push('WARNING:  there is no transaction in progress'); S.inTx = false; S.txFailed = false; if (S.self) S.self.xact = null; return tag('ROLLBACK'); }
  // --- COPY côté serveur
  if ((m = RE(s, /^COPY (.+?) (TO|FROM) '([^']+)'(.*)$/i))) {
    if (!su && !X.memberOf(st, S.user, m[2].toUpperCase() === 'TO' ? 'pg_write_server_files' : 'pg_read_server_files')) throw pgErr(`permission denied to COPY ${m[2].toLowerCase()} a file`, { detail: `Only roles with privileges of the "${m[2].toUpperCase() === 'TO' ? 'pg_write_server_files' : 'pg_read_server_files'}" role may COPY ${m[2].toLowerCase()} a file.`, hint: `Anyone can COPY ${m[2].toUpperCase() === 'TO' ? 'to stdout or from stdin' : 'to stdout or from stdin'}. psql's \\copy command also works for anyone.` });
    return X.pgCopy(S, m[1], m[2].toUpperCase(), m[3], m[4], 'postgres', H);
  }
  if (/^(INSERT|UPDATE|DELETE|TRUNCATE|MERGE)\b/.test(U)) {
    ro(); const tm = /\b(?:INTO|UPDATE|FROM|TRUNCATE(?: TABLE)?)\s+([\w.]+)/i.exec(s); const k = tm ? PG.relKey(db, tm[1]) : null; const r = k && db.rels[k];
    if (!r) throw pgErr(`relation "${tm ? tm[1] : '?'}" does not exist`);
    const need = { INSERT: 'a', UPDATE: 'w', DELETE: 'd', TRUNCATE: 'D', MERGE: 'w' }[U.split(' ')[0]];
    if (!X.hasPriv(st, S.user, db.schemas[k.split('.')[0]], 'n', 'U', ver)) throw pgErr(`permission denied for schema ${k.split('.')[0]}`);
    if (!X.hasPriv(st, S.user, r, 'r', need, ver)) throw pgErr(`permission denied for table ${k.split('.')[1]}`);
    return { out: `(simulation) Droit ${U.split(' ')[0]} vérifié sur ${k} : accordé. Les données de la billetterie ne sont pas modifiées par ce cours (utilise \\copy pour réinjecter un export).` };
  }
  if (/^(CREATE|DROP) (EXTENSION|TABLE|INDEX|VIEW|FUNCTION)/.test(U)) return { out: `(simulation) ${U.split(' ').slice(0, 2).join(' ')} n'est pas simulé : ce cours porte sur l'exploitation, pas sur le schéma de l'application.` };
  const t0 = X.lex(sql, 'pg')[0];
  throw new SqlErr(`syntax error at or near "${t0 ? t0.raw || t0.v : sql}"`, { pos: t0 ? t0.pos : 0 });
};
PG.relKey = (db, n) => { n = n.replace(/"/g, '').toLowerCase(); return n.includes('.') ? n : db.rels['public.' + n] ? 'public.' + n : Object.keys(db.rels).find(k => k.split('.')[1] === n && false) || 'public.' + n; };
PG.oldestXmin = (S, k) => S.cl.act.filter(a => a.xmin && a.type === 'client backend' && /idle in transaction|active/.test(a.state || '')).sort((a, b) => a.xmin - b.xmin)[0] || null;
PG.ownedBy = (st, n) => { const out = []; for (const d of Object.values(st.dbs)) { if (d.owner === n) out.push(`owner of database ${d.name}`); for (const [k, r] of Object.entries(d.rels)) if (r.owner === n) out.push(`owner of table ${k}`); for (const [k, sc] of Object.entries(d.schemas)) if (sc.owner === n) out.push(`owner of schema ${k}`); for (const [k, r] of Object.entries(d.rels)) if (r.acl && r.acl[n]) out.push(`privileges for table ${k}`); for (const [k, sc] of Object.entries(d.schemas)) if (sc.acl && sc.acl[n]) out.push(`privileges for schema ${k}`); for (const x of d.dacl) if (x.grantee === n || x.owner === n) out.push(`privileges for default privileges on new ${x.type === 'S' ? 'sequences' : 'relations'} belonging to role ${x.owner}${x.schema ? ' in schema ' + x.schema : ''}`); } return out; };
PG.privLetters = (txt, kind, ver) => {
  const t = txt.trim().toUpperCase();
  if (/^ALL( PRIVILEGES)?$/.test(t)) return X.allPriv(kind === 'f' ? 'f' : kind, ver) || 'X';
  return t.split(',').map(x => x.trim()).map(x => { const l = X.PRIV[x]; const okFor = { r: 'arwdDxtm', S: 'rwU', n: 'UC', db: 'CTc', f: 'X' }[kind]; if (!l || !okFor.includes(l) || (l === 'm' && ver < 17)) throw pgErr(kind === 'r' && l ? `invalid privilege type ${x} for relation` : kind === 'n' ? `invalid privilege type ${x} for schema` : kind === 'db' ? `invalid privilege type ${x} for database` : `unrecognized privilege type "${x.toLowerCase()}"`); return l; }).join('');
};
PG.roleOpts = (S, R, txt, create) => {
  const st = S.cl.live, su = !!(st.roles[S.user] || {}).super;
  const toks = (txt || '').match(/'(?:[^']|'')*'|"[^"]*"|\S+/g) || [];
  for (let i = 0; i < toks.length; i++) {
    const w = toks[i].toUpperCase();
    const flag = (k, v, needSu) => { if (needSu && !su) throw pgErr(`permission denied to ${create ? 'create' : 'alter'} role`, { detail: `Only roles with the SUPERUSER attribute may ${create ? 'create' : 'change the ' + w + ' attribute of'} roles${create ? ' with the ' + w.replace(/^NO/, '') + ' attribute' : ''}.` }); R[k] = v; };
    if (w === 'SUPERUSER' || w === 'NOSUPERUSER') flag('super', w === 'SUPERUSER', true);
    else if (w === 'LOGIN' || w === 'NOLOGIN') R.login = w === 'LOGIN';
    else if (w === 'CREATEDB' || w === 'NOCREATEDB') R.createdb = w === 'CREATEDB';
    else if (w === 'CREATEROLE' || w === 'NOCREATEROLE') R.createrole = w === 'CREATEROLE';
    else if (w === 'REPLICATION' || w === 'NOREPLICATION') flag('repl', w === 'REPLICATION', true);
    else if (w === 'BYPASSRLS' || w === 'NOBYPASSRLS') flag('bypass', w === 'BYPASSRLS', true);
    else if (w === 'INHERIT' || w === 'NOINHERIT') R.inherit = w === 'INHERIT';
    else if (w === 'ENCRYPTED') continue;
    else if (w === 'PASSWORD') { const v = toks[++i]; if (!v) throw pgErr('syntax error at end of input'); if (v.toUpperCase() === 'NULL') R.pw = null; else { const pw = v.replace(/^'|'$/g, '').replace(/''/g, "'"); if (/^md5[0-9a-f]{32}$/.test(pw)) S.notices.push('WARNING:  setting an MD5-encrypted password\nDETAIL:  MD5 password support is deprecated and will be removed in a future release of PostgreSQL.\nHINT:  Refer to the PostgreSQL documentation for details about migrating to another password type.'); X.setPw(R, pw); } }
    else if (w === 'CONNECTION' && (toks[i + 1] || '').toUpperCase() === 'LIMIT') { R.conn = +toks[i + 2]; i += 2; }
    else if (w === 'VALID' && (toks[i + 1] || '').toUpperCase() === 'UNTIL') { R.valid = X.parseTime(toks[i + 2].replace(/'/g, '')) || null; i += 2; }
    else if ((w === 'IN' && /^(ROLE|GROUP)$/i.test(toks[i + 1] || '')) || w === 'ROLE' || w === 'ADMIN' || w === 'USER') { const isIn = w === 'IN'; if (isIn) i++; const list = []; while (toks[i + 1] && !/^(LOGIN|NOLOGIN|PASSWORD|CONNECTION|VALID|INHERIT|NOINHERIT|CREATEDB|NOCREATEDB|CREATEROLE|NOCREATEROLE|IN|ROLE|ADMIN)$/i.test(toks[i + 1])) list.push(...toks[++i].split(',').filter(Boolean)); for (const r of list.map(x => idl(x))) { if (!st.roles[r] && !(isIn && PG.BUILTIN.includes(r))) throw pgErr(`role "${r}" does not exist`); if (isIn) (R.in = R.in || []).push(r); else (st.roles[r].in = st.roles[r].in || []).push(R.name); } }
    else throw pgErr(`syntax error at or near "${toks[i]}"`);
  }
};
// COPY / \copy : export ou import CSV des billets (fichier côté serveur ou côté client)
X.pgCopy = (S, what, dir, file, opts, osUser, FH) => {
  const { L, H, cl } = S, st = cl.live, db = st.dbs[S.db];
  const header = /HEADER/i.test(opts), csv = /CSV/i.test(opts);
  const fsH = FH || H, path = file.startsWith('/') ? file : FS.norm(file, S.cwd || '/var/lib/postgresql', '/var/lib/postgresql');
  const parent = path.replace(/\/[^/]+$/, '') || '/';
  if (dir === 'TO') {
    let m = /^\((SELECT .+)\)$/i.exec(what.trim()), q = m ? m[1] : 'SELECT * FROM ' + what.trim();
    const P = new X.Parser(X.lex(q, 'pg'), 'pg', q); const sel = P.select();
    const src = sel.from ? sel.from.p.join('.').toLowerCase() : '';
    const k = PG.relKey(db, src), r = db.rels[k];
    const res = X.select(Object.assign({}, sel, { cols: [{ e: { k: 'fn', n: 'count', args: [], star: true } }] }), { dial: 'pg', rel: (p, a) => X.pgRel(S, p, a), fns: X.pgFns(S) });
    const n = res.rows[0][0];
    const pn = FS.get(L, fsH, parent);
    if (!pn) return { out: `${FH ? '' : 'ERROR:  '}could not open file "${file}" for writing: No such file or directory`, err: true };
    if (!X.can(fsH, osUser, pn, 2)) return { out: `${FH === H && !S.client ? 'ERROR:  ' : ''}could not open file "${file}" for writing: Permission denied`, err: true };
    const mm = sel.where && /match_id\s*=\s*(\d+)/i.exec(q); const match = mm ? +mm[1] : null;
    const cols = (X.BIZ[k] || { cols: '' }).cols.split(' ').map(c => c.split(':')[0]);
    const lines = []; if (header) lines.push(cols.join(','));
    for (let i = 0; i < Math.min(n, 30); i++) lines.push(match != null ? X.csvLine(match, i, n) : X.csvLine(112, i, n));
    FS.file(L, fsH, path, lines.join('\n') + '\n', osUser, osUser, 0o644, { sz: Math.round(n * 96), meta: { csv: { rel: k, match, n, header, sysid: st.sysid } } });
    X.ev(L, 'copyout', { host: fsH.name, path, rel: k, match, n });
    return { out: `COPY ${n}` };
  }
  const f = FS.get(L, fsH, path);
  if (!f) return { out: `${S.client ? '' : 'ERROR:  '}could not open file "${file}" for reading: No such file or directory`, err: true };
  if (!X.can(fsH, osUser, f, 4)) return { out: `${S.client ? '' : 'ERROR:  '}could not open file "${file}" for reading: Permission denied`, err: true };
  const k = PG.relKey(db, what.trim().split(/\s|\(/)[0]), r = db.rels[k];
  if (!r) return { out: `ERROR:  relation "${what.trim()}" does not exist`, err: true };
  if (cl.mode !== 'primary') return { out: 'ERROR:  cannot execute COPY FROM in a read-only transaction', err: true };
  if (!X.hasPriv(st, S.user, r, 'r', 'a', cl.ver)) return { out: `ERROR:  permission denied for table ${k.split('.')[1]}`, err: true };
  const c = f.meta && f.meta.csv;
  if (!c) return { out: `ERROR:  missing data for column "commande_id"\nCONTEXT:  COPY ${k.split('.')[1]}, line 1: "${(f.b || '').split('\n')[0].slice(0, 40)}"`, err: true };
  if (header !== c.header) return header ? { out: `ERROR:  invalid input syntax for type bigint: "${X.csvLine(c.match, 0, c.n).split(',')[0]}"\nCONTEXT:  COPY ${k.split('.')[1]}, line 1, column billet_id: "${X.csvLine(c.match, 0, c.n).split(',')[0]}"`, err: true } : { out: `ERROR:  invalid input syntax for type bigint: "billet_id"\nCONTEXT:  COPY ${k.split('.')[1]}, line 1, column billet_id: "billet_id"`, err: true };
  if (c.match != null && r.groups && (r.groups[c.match] || 0) > 0 && c.n > 0) { const first = X.csvLine(c.match, 0, c.n).split(',')[0]; return { out: `ERROR:  duplicate key value violates unique constraint "billet_pkey"\nDETAIL:  Key (billet_id)=(${first}) already exists.\nCONTEXT:  COPY billet, line ${header ? 2 : 1}`, err: true }; }
  if (r.groups && c.match != null) { r.groups[c.match] = c.n; r.ins = (r.ins || 0) + c.n; }
  X.ev(L, 'copyin', { host: H.name, rel: k, match: c.match, n: c.n, from: c.sysid });
  return { out: `COPY ${c.n}` };
};
// Méta-commandes psql : données des listes (\l, \du, \dt, \dn, \dp, \ddp)
X.pgMeta = (S, cmd, pat) => {
  const { cl } = S, st = cl.live, db = st.dbs[S.db], ver = cl.ver;
  const like = (v, p) => !p || new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$').test(v);
  const splitPat = p => { if (!p) return [null, null]; const i = p.indexOf('.'); return i < 0 ? [null, p] : [p.slice(0, i) || '*', p.slice(i + 1) || '*']; };
  if (cmd === 'l') return { title: 'List of databases', res: RA('Name Owner Encoding Locale_Provider Collate Ctype Locale ICU_Rules Access_privileges', Object.values(st.dbs).filter(d => like(d.name, pat)).sort((a, b) => a.name.localeCompare(b.name)).map(d => ({ Name: d.name, Owner: d.owner, Encoding: d.enc, Locale_Provider: 'libc', Collate: d.coll, Ctype: d.coll, Locale: null, ICU_Rules: null, Access_privileges: d.acl ? Object.entries(d.acl).map(([g, p]) => `${g === 'PUBLIC' ? '' : g}=${p}/${d.owner}`).join('\n') : null }))) };
  if (cmd === 'l+') return { title: 'List of databases', res: RA('Name Owner Encoding Locale_Provider Collate Ctype Locale ICU_Rules Access_privileges Size Tablespace Description', Object.values(st.dbs).filter(d => like(d.name, pat)).sort((a, b) => a.name.localeCompare(b.name)).map(d => ({ Name: d.name, Owner: d.owner, Encoding: d.enc, Locale_Provider: 'libc', Collate: d.coll, Ctype: d.coll, Locale: null, ICU_Rules: null, Access_privileges: d.acl ? Object.entries(d.acl).map(([g, p]) => `${g === 'PUBLIC' ? '' : g}=${p}/${d.owner}`).join('\n') : null, Size: d.conn ? X.sizeP(d.mb * 1048576) : 'No Access', Tablespace: 'pg_default', Description: d.name === 'postgres' ? 'default administrative connection database' : d.name === 'template1' ? 'default template for new databases' : d.name === 'template0' ? 'unmodifiable empty database' : null }))) };
  if (cmd === 'du' || cmd === 'dg') {
    const attr = r => { const a = []; if (r.super) a.push('Superuser'); if (!r.inherit) a.push('No inheritance'); if (r.createrole) a.push('Create role'); if (r.createdb) a.push('Create DB'); if (!r.login) a.push('Cannot login'); if (r.repl) a.push('Replication'); if (r.bypass) a.push('Bypass RLS'); if (r.conn >= 0) a.push(`${r.conn} connection${r.conn === 1 ? '' : 's'}`); if (r.valid) a.push(`Password valid until ${F.pg(r.valid).replace(/\.\d+/, '')}`); return a.join(', ').replace(/, (\d+ connections?)/, '\n$1').replace(/, (Password valid)/, '\n$1'); };
    return { title: 'List of roles', res: RA('Role_name Attributes', Object.values(st.roles).filter(r => like(r.name, pat)).sort((a, b) => a.name.localeCompare(b.name)).map(r => ({ Role_name: r.name, Attributes: attr(r) }))) };
  }
  if (cmd === 'drg') { const rows = []; for (const r of Object.values(st.roles).sort((a, b) => a.name.localeCompare(b.name))) for (const g of r.in || []) rows.push({ Role_name: r.name, Member_of: g, Options: 'INHERIT, SET', Grantor: 'postgres' }); return { title: 'List of role grants', res: RA('Role_name Member_of Options Grantor', rows) }; }
  if (cmd === 'dn' || cmd === 'dn+') return { title: 'List of schemas', res: RA(cmd === 'dn+' ? 'Name Owner Access_privileges Description' : 'Name Owner', Object.entries(db.schemas).filter(([n]) => like(n, pat)).sort().map(([n, sc]) => ({ Name: n, Owner: sc.owner, Access_privileges: sc.acl ? Object.entries(sc.acl).map(([g, p]) => `${g === 'PUBLIC' ? '' : g}=${p}/${sc.owner}`).join('\n') : null, Description: n === 'public' ? 'standard public schema' : null }))) };
  if (cmd === 'dt' || cmd === 'dt+' || cmd === 'dp' || cmd === 'z') {
    const [sp, tp] = splitPat(pat);
    const rels = Object.entries(db.rels).filter(([k]) => { const [s, t] = k.split('.'); return sp ? like(s, sp) && like(t, tp) : (s === 'public' && like(t, tp)); }).sort(([a], [b]) => a.localeCompare(b));
    if (cmd === 'dt' || cmd === 'dt+') { if (!rels.length) return { none: pat ? `Did not find any relation named "${pat}".` : 'Did not find any relations.' }; return { title: 'List of relations', res: RA(cmd === 'dt+' ? 'Schema Name Type Owner Persistence Access_method Size Description' : 'Schema Name Type Owner', rels.map(([k, r]) => ({ Schema: k.split('.')[0], Name: k.split('.')[1], Type: 'table', Owner: r.owner, Persistence: 'permanent', Access_method: 'heap', Size: X.sizeP(r.mb * 1048576), Description: null }))) }; }
    const seqs = Object.entries(db.seqs || {}).filter(([k]) => { const [s, t] = k.split('.'); return sp ? like(s, sp) && like(t, tp) : (s === 'public' && like(t, tp)); });
    const all = rels.map(([k, r]) => [k, r, 'table', 'r']).concat(seqs.map(([k, r]) => [k, r, 'sequence', 'S'])).sort((a, b) => a[0].localeCompare(b[0]));
    return { title: 'Access privileges', res: RA('Schema Name Type Access_privileges Column_privileges Policies', all.map(([k, r, ty, kind]) => ({ Schema: k.split('.')[0], Name: k.split('.')[1], Type: ty, Access_privileges: r.acl ? Object.entries(r.acl).map(([g, p]) => `${g === 'PUBLIC' ? '' : g}=${p}/${r.owner}`).join('\n') : null, Column_privileges: null, Policies: null }))) };
  }
  if (cmd === 'ddp') return { title: 'Default access privileges', res: RA('Owner Schema Type Access_privileges', Object.values(db.dacl.reduce((acc, d) => { const key = d.owner + '|' + d.schema + '|' + d.type; (acc[key] = acc[key] || { Owner: d.owner, Schema: d.schema, Type: { r: 'table', S: 'sequence', f: 'function', n: 'schema' }[d.type], Access_privileges: [] }).Access_privileges.push(`${d.grantee === 'public' ? '' : d.grantee}=${d.privs}/${d.owner}`); return acc; }, {})).map(x => Object.assign(x, { Access_privileges: x.Access_privileges.join('\n') }))) };
  return null;
};

// =====================================================================================================  SQL Server : T-SQL d'administration
class MsErr extends Error { constructor(n, lvl, m, extra) { super(m); this.n = n; this.lvl = lvl; this.st = 1; this.extra = extra || []; } }
X.MsErr = MsErr;
const msFmtErr = (S, e, line = 1) => [`Msg ${e.n}, Level ${e.lvl}, State ${e.st || 1}, Server ${S.H.name}, ${e.proc ? `Procedure ${e.proc}, ` : ''}Line ${e.line || line}`, e.message].concat(e.extra.flatMap(x => [`Msg ${x[0]}, Level ${x[1]}, State 1, Server ${S.H.name}, Line ${e.line || line}`, x[2]])).join('\n');
X.msFmtErr = msFmtErr;
const TERM = (verb) => [3013, 16, `${verb} is terminating abnormally.`];
// Relations système SQL Server
X.msRel = (S, p) => {
  const { L, H } = S, I = H.sql, names = p.map(x => x.toLowerCase());
  let [dbn, sch, obj] = names.length === 3 ? names : names.length === 2 ? [S.db.toLowerCase(), names[0], names[1]] : [S.db.toLowerCase(), 'dbo', names[0]];
  const DB = Object.values(I.dbs).find(d => d.name.toLowerCase() === dbn);
  if (!DB) throw new MsErr(208, 16, `Invalid object name '${p.join('.')}'.`);
  const C = (spec, rows) => ({ cols: spec.split(' ').map(x => { const [n, w] = x.split(':'); return { n, w: w ? +w : undefined }; }), rows });
  const ts = v => v ? { $: 'ts', v } : null;
  const ag = L.ag, agDb = db => ag && ag.dbs[db.name];
  if (sch === 'sys') switch (obj) {
    case 'databases': return C('name:128 database_id:11 create_date:23 compatibility_level:3 collation_name:128 user_access_desc:60 is_read_only:1 state_desc:60 recovery_model_desc:60 log_reuse_wait_desc:60 page_verify_option_desc:60 is_encrypted:1', Object.values(I.dbs).map(d => ({ name: d.name, database_id: d.id, create_date: ts(d.create), compatibility_level: d.compat, collation_name: 'French_CI_AS', user_access_desc: 'MULTI_USER', is_read_only: !!d.ro, state_desc: d.state, recovery_model_desc: d.recov, log_reuse_wait_desc: d.state === 'ONLINE' ? MS.logWait(L, H, d) : 'NOTHING', page_verify_option_desc: 'CHECKSUM', is_encrypted: false })));
    case 'server_principals': return C('name:128 principal_id:11 sid:85 type:1 type_desc:60 is_disabled:1 create_date:23 default_database_name:128', Object.values(I.logins).map(l => ({ name: l.name, principal_id: l.id, sid: '0x' + (l.id * 2654435761 >>> 0).toString(16).toUpperCase().padStart(8, '0'), type: l.type, type_desc: { S: 'SQL_LOGIN', U: 'WINDOWS_LOGIN', G: 'WINDOWS_GROUP' }[l.type], is_disabled: l.disabled, create_date: ts(l.create), default_database_name: l.defdb })).concat(MS.SRVROLES.concat(['public']).map((r, i) => ({ name: r, principal_id: r === 'public' ? 2 : 3 + i, sid: '0x0' + (3 + i), type: 'R', type_desc: 'SERVER_ROLE', is_disabled: false, create_date: ts(T(2009, 4, 13, 12, 59)), default_database_name: null }))));
    case 'server_role_members': { const rid = r => r === 'public' ? 2 : 3 + MS.SRVROLES.indexOf(r); const rows = []; for (const l of Object.values(I.logins)) for (const r of l.roles) rows.push({ role_principal_id: rid(r), member_principal_id: l.id }); return C('role_principal_id:11 member_principal_id:11', rows); }
    case 'sql_logins': return C('name:128 principal_id:11 is_disabled:1 is_policy_checked:1 is_expiration_checked:1', Object.values(I.logins).filter(l => l.type === 'S').map(l => ({ name: l.name, principal_id: l.id, is_disabled: l.disabled, is_policy_checked: l.policy !== false, is_expiration_checked: false })));
    case 'database_principals': { const rows = Object.entries(DB.users).map(([n, u]) => ({ name: n, principal_id: u.id, type: u.type, type_desc: { S: 'SQL_USER', U: 'WINDOWS_USER', G: 'WINDOWS_GROUP' }[u.type], default_schema_name: n === 'sys' || n === 'INFORMATION_SCHEMA' ? null : 'dbo', authentication_type_desc: u.login ? (u.type === 'S' ? 'INSTANCE' : 'WINDOWS') : 'NONE', create_date: ts(DB.create) })); MS.DBROLES.concat(['public']).forEach((r, i) => rows.push({ name: r, principal_id: r === 'public' ? 0 : 16384 + i, type: 'R', type_desc: 'DATABASE_ROLE', default_schema_name: null, authentication_type_desc: 'NONE', create_date: ts(DB.create) })); return C('name:128 principal_id:11 type:1 type_desc:60 default_schema_name:128 authentication_type_desc:60 create_date:23', rows); }
    case 'database_role_members': { const rows = []; for (const [n, u] of Object.entries(DB.users)) for (const r of u.roles) rows.push({ role_principal_id: 16384 + MS.DBROLES.indexOf(r), member_principal_id: u.id }); return C('role_principal_id:11 member_principal_id:11', rows); }
    case 'configurations': return C('configuration_id:11 name:35 value:11 minimum:11 maximum:11 value_in_use:11 description:255 is_dynamic:1 is_advanced:1', Object.entries(I.cfg).map(([n, c]) => ({ configuration_id: c.id, name: n, value: c.v, minimum: c.min, maximum: c.max, value_in_use: c.use != null ? c.use : c.v, description: c.d, is_dynamic: !!c.dyn, is_advanced: !!c.adv })));
    case 'master_files': { const rows = []; for (const d of Object.values(I.dbs)) for (const f of d.files) rows.push({ database_id: d.id, file_id: f.id, type_desc: f.type, name: f.name, physical_name: f.phys, state_desc: d.state === 'RESTORING' ? 'RESTORING' : 'ONLINE', size: f.mb * 128, max_size: -1, growth: f.type === 'LOG' ? 8192 : 8192 }); return C('database_id:11 file_id:11 type_desc:60 name:128 physical_name:260 state_desc:60 size:11 max_size:11 growth:11', rows); }
    case 'database_files': return C('file_id:11 type_desc:60 name:128 physical_name:260 state_desc:60 size:11', DB.files.map(f => ({ file_id: f.id, type_desc: f.type, name: f.name, physical_name: f.phys, state_desc: 'ONLINE', size: f.mb * 128 })));
    case 'dm_exec_sessions': return C('session_id:6 login_time:23 host_name:128 program_name:128 login_name:128 status:30 database_id:6 open_transaction_count:11 last_request_start_time:23 is_user_process:1', I.sessions.concat([S.me]).filter(Boolean).map(x => ({ session_id: x.spid, login_time: ts(x.t0), host_name: x.host, program_name: x.prog, login_name: x.login, status: x === S.me ? 'running' : x.status, database_id: (I.dbs[x.db] || {}).id || 1, open_transaction_count: x.tx || 0, last_request_start_time: ts(x.last || x.t0), is_user_process: true })));
    case 'dm_exec_requests': return C('session_id:6 request_id:11 start_time:23 status:30 command:32 database_id:6 blocking_session_id:6 wait_type:60 wait_time:11 last_wait_type:60 percent_complete:11', I.sessions.concat([S.me]).filter(x => x && (x === S.me || x.req)).map(x => ({ session_id: x.spid, request_id: 0, start_time: ts(x === S.me ? L.now : x.last), status: x === S.me ? 'running' : x.req.status, command: x === S.me ? 'SELECT' : x.req.cmd, database_id: (I.dbs[x.db] || {}).id || 1, blocking_session_id: x === S.me ? 0 : x.req.blk || 0, wait_type: x === S.me ? null : x.req.wait || null, wait_time: x === S.me ? 0 : x.req.wt || 0, last_wait_type: x === S.me ? 'MEMORY_ALLOCATION_EXT' : x.req.wait || 'MISCELLANEOUS', percent_complete: 0 })));
    case 'availability_groups': return C('group_id:36 name:128 failure_condition_level:11 health_check_timeout:11 automated_backup_preference_desc:60', ag ? [{ group_id: ag.id, name: ag.name, failure_condition_level: 3, health_check_timeout: 30000, automated_backup_preference_desc: 'PRIMARY' }] : []);
    case 'availability_replicas': return C('replica_id:36 group_id:36 replica_server_name:256 endpoint_url:128 availability_mode_desc:60 failover_mode_desc:60 secondary_role_allow_connections_desc:60', ag ? Object.entries(ag.reps).map(([n, r]) => ({ replica_id: r.id, group_id: ag.id, replica_server_name: n, endpoint_url: `TCP://${n.toLowerCase()}.aurora.local:5022`, availability_mode_desc: 'SYNCHRONOUS_COMMIT', failover_mode_desc: 'AUTOMATIC', secondary_role_allow_connections_desc: 'NO' })) : []);
    case 'dm_hadr_availability_replica_states': return C('replica_id:36 group_id:36 is_local:1 role_desc:60 operational_state_desc:60 connected_state_desc:60 recovery_health_desc:60 synchronization_health_desc:60', ag ? Object.entries(ag.reps).map(([n, r]) => { const bad = Object.values(ag.dbs).some(d => d[n] && d[n].suspended); return { replica_id: r.id, group_id: ag.id, is_local: n === H.name, role_desc: r.role, operational_state_desc: n === H.name ? 'ONLINE' : null, connected_state_desc: 'CONNECTED', recovery_health_desc: n === H.name ? 'ONLINE' : null, synchronization_health_desc: bad ? 'NOT_HEALTHY' : 'HEALTHY' }; }) : []);
    case 'dm_hadr_database_replica_states': { const rows = []; if (ag) for (const [db, reps] of Object.entries(ag.dbs)) for (const [n, r] of Object.entries(reps)) { if (ag.reps[H.name].role !== 'PRIMARY' && n !== H.name) continue; rows.push({ database_id: (I.dbs[db] || {}).id || 5, group_id: ag.id, replica_id: ag.reps[n].id, is_local: n === H.name, is_primary_replica: ag.reps[n].role === 'PRIMARY', synchronization_state_desc: r.suspended ? 'NOT SYNCHRONIZING' : 'SYNCHRONIZED', synchronization_health_desc: r.suspended ? 'NOT_HEALTHY' : 'HEALTHY', database_state_desc: 'ONLINE', is_suspended: !!r.suspended, suspend_reason_desc: r.suspended ? r.reason : null, log_send_queue_size: r.suspended ? r.sendQ : 0, log_send_rate: r.suspended ? 0 : 412, redo_queue_size: r.suspended ? r.redoQ : 0, redo_rate: r.suspended ? 0 : 9031, last_commit_time: ts(r.suspended ? r.since : L.now - 1200) }); } return C('database_id:6 group_id:36 replica_id:36 is_local:1 is_primary_replica:1 synchronization_state_desc:60 synchronization_health_desc:60 database_state_desc:60 is_suspended:1 suspend_reason_desc:60 log_send_queue_size:20 log_send_rate:20 redo_queue_size:20 redo_rate:20 last_commit_time:23', rows); }
    case 'availability_group_listeners': return C('group_id:36 listener_id:36 dns_name:63 port:11 ip_configuration_string_from_cluster:255', ag ? [{ group_id: ag.id, listener_id: '7d1a', dns_name: ag.listener, port: 1433, ip_configuration_string_from_cluster: `('IP Address: ${ag.lip}')` }] : []);
    case 'dm_server_services': return C('servicename:256 startup_type_desc:256 status_desc:256 service_account:256 instant_file_initialization_enabled:1', Object.entries(H.svc).filter(([k]) => /^(MSSQLSERVER|SQLSERVERAGENT)$/.test(k)).map(([k, s]) => ({ servicename: s.disp, startup_type_desc: s.start, status_desc: s.status, service_account: s.acct, instant_file_initialization_enabled: k === 'MSSQLSERVER' ? 'Y' : 'N' })));
    case 'dm_os_sys_info': return C('cpu_count:11 physical_memory_kb:20 committed_kb:20 sqlserver_start_time:23', [{ cpu_count: 8, physical_memory_kb: 33553784, committed_kb: I.cfg['max server memory (MB)'].use < 32768 ? I.cfg['max server memory (MB)'].use * 1024 * 0.96 : 31984220, sqlserver_start_time: ts(T(2026, 11, 29, 3, 14, 22)) }]);
    case 'objects': case 'tables': return C('name:128 object_id:11 type_desc:60', Object.keys(DB.tables).map((t, i) => ({ name: t.split('.')[1], object_id: 581577110 + i * 7, type_desc: 'USER_TABLE' })));
  }
  if (dbn === 'msdb' && sch === 'dbo') {
    if (obj === 'backupset') return C('backup_set_id:11 media_set_id:11 name:128 database_name:128 type:1 backup_start_date:23 backup_finish_date:23 first_lsn:25 last_lsn:25 checkpoint_lsn:25 database_backup_lsn:25 is_copy_only:1 has_backup_checksums:1 backup_size:20 compressed_backup_size:20 recovery_model:60 user_name:128 server_name:128', L.erp.backups.filter(b => b.srv === H.name).map(b => ({ backup_set_id: b.id - 8000, media_set_id: b.id - 8000, name: null, database_name: b.db, type: b.type, backup_start_date: ts(b.start), backup_finish_date: ts(b.end), first_lsn: { $: 'mlsn', v: b.first }, last_lsn: { $: 'mlsn', v: b.last }, checkpoint_lsn: { $: 'mlsn', v: b.ckpt }, database_backup_lsn: { $: 'mlsn', v: b.dbbk }, is_copy_only: b.copy, has_backup_checksums: b.checksum, backup_size: Math.round(b.mb * 1048576), compressed_backup_size: Math.round(b.cmb * 1048576), recovery_model: b.recov, user_name: b.user, server_name: b.srv })));
    if (obj === 'backupmediafamily') return C('media_set_id:11 family_sequence_number:3 physical_device_name:260 device_type:3', L.erp.backups.filter(b => b.srv === H.name).map(b => ({ media_set_id: b.id - 8000, family_sequence_number: 1, physical_device_name: b.path, device_type: 2 })));
    if (obj === 'restorehistory') return C('restore_history_id:11 restore_date:23 destination_database_name:128 user_name:128 backup_set_id:11 restore_type:1 replace:1 recovery:1 stop_at:23', L.erp.restores.filter(r => r.srv === H.name).map((r, i) => ({ restore_history_id: i + 1, restore_date: ts(r.t), destination_database_name: r.dest, user_name: 'AURORA\\adm-ql01', backup_set_id: r.bk - 8000, restore_type: r.type, replace: !!r.replace, recovery: !!r.rec, stop_at: ts(r.stopat) })));
    if (obj === 'sysjobs') return C('job_id:36 name:128 enabled:1 owner_sid:85', (L.erp.jobs || []).map((j, i) => ({ job_id: 'A1B2C3' + i, name: j.name, enabled: j.enabled !== false, owner_sid: '0x01' })));
    if (obj === 'sysjobhistory') return C('instance_id:11 job_name:128 step_name:128 run_status:11 run_date:11 run_time:11 message:4000', (L.erp.jobhist || []).map((j, i) => ({ instance_id: i + 1, job_name: j.job, step_name: j.step || '(Job outcome)', run_status: j.ok ? 1 : 0, run_date: +F.stamp(j.t), run_time: +F.time(j.t).replace(/:/g, ''), message: j.msg })));
  }
  const tk = sch + '.' + obj, tbl = Object.keys(DB.tables).find(k => k.toLowerCase() === tk);
  if (tbl) {
    MS.needData(S, DB, 'SELECT', tbl);
    const t = DB.tables[tbl];
    if (t.rows) return { cols: t.cols.map(c => ({ n: c[0], w: c[1] })), rows: t.rows.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.toLowerCase(), k === 'PrixHT' || /Prix|Montant/.test(k) ? { $: 'num', v, sc: 2 } : v]))) };
    return { cols: t.cols.map(c => ({ n: c[0], w: c[1] })), big: { gen: (r, i) => Object.fromEntries(t.cols.map(([n], k) => [n.toLowerCase(), k === 0 ? 100000 + i : n])) }, rows: [Object.assign({ __w: t.n }, Object.fromEntries(t.cols.map(([n]) => [n.toLowerCase(), null])))] };
  }
  throw new MsErr(208, 16, `Invalid object name '${p.join('.')}'.`);
};
MS.isSysadmin = (S, I) => { const l = I.logins[S.login]; return !!(l && l.roles.includes('sysadmin')) || (S.groups || []).some(g => I.logins[g] && I.logins[g].roles.includes('sysadmin')); };
MS.dbUser = (S, DB) => { const I = S.H.sql; if (MS.isSysadmin(S, I)) return DB.users.dbo; return Object.values(DB.users).find(u => u.login === S.login) || null; };
MS.needData = (S, DB, verb, tbl) => { const u = MS.dbUser(S, DB); if (!u) throw new MsErr(916, 14, `The server principal "${S.login}" is not able to access the database "${DB.name}" under the current security context.`); if (u.roles.includes('db_owner')) return; if (verb === 'SELECT' && u.roles.includes('db_datareader')) return; if (verb !== 'SELECT' && u.roles.includes('db_datawriter')) return; throw new MsErr(229, 14, `The ${verb} permission was denied on the object '${tbl.split('.')[1]}', database '${DB.name}', schema '${tbl.split('.')[0]}'.`); };
X.msFns = S => {
  const { L, H } = S, I = H.sql;
  return {
    db_name: a => a.length ? (Object.values(I.dbs).find(d => d.id === num(a[0])) || {}).name || null : S.db,
    db_id: a => a.length ? (Object.values(I.dbs).find(d => d.name.toLowerCase() === String(a[0]).toLowerCase()) || {}).id || null : (I.dbs[S.db] || {}).id,
    suser_sname: () => S.login, suser_name: () => S.login, system_user: () => S.login, user_name: () => (MS.dbUser(S, I.dbs[S.db]) || {}).name === 'dbo' ? 'dbo' : S.login, original_login: () => S.login,
    getdate: () => ({ $: 'ts', v: L.now }), sysdatetime: () => ({ $: 'ts', v: L.now }), current_timestamp: () => ({ $: 'ts', v: L.now }),
    is_srvrolemember: a => { const l = I.logins[a[1] || S.login]; if (!l && a[1]) return null; return (l && l.roles.includes(String(a[0]).toLowerCase())) || (!a[1] && String(a[0]).toLowerCase() === 'sysadmin' && MS.isSysadmin(S, I)) ? 1 : 0; },
    is_member: a => { const u = MS.dbUser(S, I.dbs[S.db]); return u && u.roles.includes(String(a[0]).toLowerCase()) ? 1 : 0; },
    serverproperty: a => ({ productversion: MS.VER, productlevel: 'RTM', productupdatelevel: 'CU18', edition: 'Standard Edition (64-bit)', engineedition: 2, servername: H.name, machinename: H.name, ishadrenabled: L.ag ? 1 : 0, collation: 'French_CI_AS', instancename: null, isclustered: 0, productmajorversion: '16' })[String(a[0]).toLowerCase()] ?? null,
    databasepropertyex: a => { const d = Object.values(I.dbs).find(x => x.name.toLowerCase() === String(a[0]).toLowerCase()); if (!d) return null; return { recovery: d.recov, status: d.state, updateability: d.ro ? 'READ_ONLY' : 'READ_WRITE', useraccess: 'MULTI_USER' }[String(a[1]).toLowerCase()] ?? null; },
    datediff: (a, env, e) => { const u = e.args[0].k === 'col' ? e.args[0].p[0].toLowerCase() : String(a[0]).toLowerCase(); const x = X.cast(a[1], 'datetime', env), y = X.cast(a[2], 'datetime', env); const f = { second: 1000, ss: 1000, minute: 60000, mi: 60000, hour: 3600000, hh: 3600000, day: 86400000, dd: 86400000 }[u] || 1; return Math.trunc((y.v - x.v) / f); },
    format: a => X.show(a[0], 'ms'), convert: a => a[1], cast: a => a[0], getutcdate: () => ({ $: 'ts', v: L.now - 3600000 }),
    object_id: a => 581577110,
  };
};
const msSplit = sql => { // instructions d'un lot T-SQL : « ; » ou mot-clé en début de ligne
  const KW = /^\s*(SELECT|ALTER|BACKUP|RESTORE|CREATE|USE|EXEC|EXECUTE|DBCC|KILL|UPDATE|DROP|GRANT|DENY|REVOKE|DECLARE|PRINT|RECONFIGURE|INSERT|DELETE|CHECKPOINT|WAITFOR)\b/i;
  const parts = []; let cur = '', q = false, br = false;
  for (const ln of sql.split('\n')) {
    if (!q && !br && cur.trim() && KW.test(ln) && !/\(\s*$/.test(cur.trim())) { parts.push(cur); cur = ''; }
    for (let i = 0; i < ln.length; i++) { const c = ln[i]; if (c === "'" && !br) q = !q; else if (c === '[' && !q) br = true; else if (c === ']' && !q) br = false; if (c === ';' && !q && !br) { parts.push(cur); cur = ''; continue; } cur += c; }
    cur += '\n';
  }
  parts.push(cur);
  return parts.map(x => x.trim()).filter(Boolean);
};
X.msBatch = (S, batch) => {
  const out = []; S.rows = 0;
  for (const stmt of msSplit(batch)) {
    try { const r = X.msStmt(S, stmt); if (r) out.push(r); }
    catch (e) {
      if (e instanceof MsErr) { out.push(msFmtErr(S, e)); if (e.lvl >= 16 && /^(BACKUP|RESTORE)/i.test(stmt)) continue; if (e.lvl >= 20) break; continue; }
      if (e instanceof SqlErr) { const near = e.near || (e.message.match(/near "([^"]+)"/) || [])[1]; const ms = e.ms || (/does not exist|Invalid column/.test(e.message) ? e.message.replace(/^column (.+) does not exist$/, "Invalid column name '$1'.") : null); out.push(msFmtErr(S, ms ? new MsErr(e.msg || 207, e.lvl || 16, e.message.startsWith('column') ? `Invalid column name '${(e.message.match(/column "?([^" ]+)"? /) || [])[1]}'.` : e.message) : e.msg ? new MsErr(e.msg, e.lvl || 15, e.message) : e.sim ? Object.assign(new MsErr(50000, 16, e.message), {}) : new MsErr(102, 15, `Incorrect syntax near '${near || stmt.split(/\s+/).pop()}'.`))); continue; }
      console.error(e); out.push('(simulation) erreur interne : ' + e.message);
    }
  }
  X.sync(S.L); MS.sync(S.L);
  return out.join('\n');
};
const msName = s => s == null ? s : s.replace(/^\[(.*)\]$/, '$1').replace(/^N?'(.*)'$/, '$1');
X.msStmt = (S, stmt) => {
  const { L, H } = S, I = H.sql, s = stmt.replace(/\s+/g, ' ').trim(), U = s.toUpperCase();
  const sa = MS.isSysadmin(S, I);
  const needSa = () => { if (!sa) throw new MsErr(15247, 16, 'User does not have permission to perform this action.'); };
  const dbOr = n => { const d = Object.values(I.dbs).find(x => x.name.toLowerCase() === msName(n).toLowerCase()); if (!d) throw new MsErr(911, 16, `Database '${msName(n)}' does not exist. Make sure that the name is entered correctly.`); return d; };
  const dbSilent = n => Object.values(I.dbs).find(x => x.name.toLowerCase() === msName(n).toLowerCase()) || null;
  let m;
  if ((m = /^USE \[?([\w$]+)\]?$/i.exec(s))) { const d = dbOr(m[1]); if (d.state !== 'ONLINE') throw new MsErr(927, 14, `Database '${d.name}' cannot be opened. It is in the middle of a restore.`); if (!MS.dbUser(S, d)) throw new MsErr(916, 14, `The server principal "${S.login}" is not able to access the database "${d.name}" under the current security context.`); S.db = d.name; return `Changed database context to '${d.name}'.`; }
  if (/^SELECT\b/.test(U)) {
    if (!/\bFROM\b/i.test(s) && /@@VERSION\b/i.test(s) && /^SELECT @@VERSION;?$/i.test(s)) { S.rows += 1; return X.sqlcmdTable({ cols: [{ n: '', w: 300 }], rows: [[MS.version(H).replace(/\n$/, '')]] }, S.opts); }
    const P = new X.Parser(X.lex(s, 'ms'), 'ms', s); const q = P.select(); if (P.peek() && !P.is(';')) P.fail();
    const res = X.select(q, { dial: 'ms', rel: p => X.msRel(S, p), fns: X.msFns(S), vars: { '@@VERSION': MS.version(H), '@@SERVERNAME': H.name, '@@SPID': S.me ? S.me.spid : 57, '@@TRANCOUNT': 0, '@@ROWCOUNT': S.rows || 0 } });
    X.ev(L, 'tsql', { host: H.name, q: s, n: res.rows.length, rows: res.rows.slice(0, 6).map(r => r.map(v => X.show(v, 'ms'))) });
    S.rows = res.rows.length; S.lastRes = res;
    return X.sqlcmdTable(res, S.opts);
  }
  if ((m = /^ALTER DATABASE \[?([\w$]+)\]? SET RECOVERY (FULL|SIMPLE|BULK_LOGGED)(?: WITH NO_WAIT)?$/i.exec(s))) {
    needSa(); const d = dbOr(m[1]); if (/^(tempdb)$/i.test(d.name)) throw new MsErr(5058, 16, `Option 'RECOVERY' cannot be set in database 'tempdb'.`);
    if (d.hadr && m[2].toUpperCase() !== 'FULL') throw new MsErr(1468, 16, `The operation cannot be performed on database "${d.name}" because it is involved in a database mirroring session or an availability group. Some operations are not allowed on a database that is participating in a database mirroring session or in an availability group.`, [[5069, 16, 'ALTER DATABASE statement failed.']]);
    const prev = d.recov; d.recov = m[2].toUpperCase(); if (prev === 'SIMPLE' && d.recov !== 'SIMPLE') { d.chain = false; d.recovSince = L.now; } if (d.recov === 'SIMPLE') d.chain = true;
    X.ev(L, 'recovery', { host: H.name, db: d.name, v: d.recov }); MS.errlog(L, H, `Setting database option RECOVERY to ${d.recov} for database '${d.name}'.`);
    return '';
  }
  if ((m = /^ALTER DATABASE \[?([\w$]+)\]? SET HADR (RESUME|SUSPEND)$/i.exec(s))) {
    needSa(); const d = dbOr(m[1]); const ag = L.ag; if (!d.hadr || !ag) throw new MsErr(35242, 16, `Cannot complete this ALTER DATABASE SET HADR operation on database '${d.name}'. The database is not joined to an availability group. After the database has joined the availability group, retry the command.`);
    const reps = ag.dbs[d.name], isPrim = ag.reps[H.name].role === 'PRIMARY';
    for (const [n, r] of Object.entries(reps)) if (isPrim || n === H.name) { if (m[2].toUpperCase() === 'RESUME') { if (r.suspended) { r.suspended = false; r.reason = null; r.sendQ = 0; r.redoQ = 0; MS.errlog(L, H, `AlwaysOn Availability Groups data movement for database '${d.name}' has been resumed for the following reason: "user". This is an informational message only. No user action is required.`); } } else { r.suspended = true; r.reason = 'SUSPEND_FROM_USER'; r.since = L.now; } }
    X.ev(L, 'hadr', { host: H.name, db: d.name, v: m[2].toUpperCase() });
    return '';
  }
  if ((m = /^ALTER AVAILABILITY GROUP \[?([\w-]+)\]? (FORCE_)?FAILOVER(?:_ALLOW_DATA_LOSS)?$/i.exec(s))) {
    needSa(); const ag = L.ag; if (!ag || ag.name.toLowerCase() !== m[1].toLowerCase()) throw new MsErr(19405, 16, `Failed to obtain the availability group '${m[1]}'. Verify that the availability group exists and is in an online state.`);
    if (ag.reps[H.name].role === 'PRIMARY') throw new MsErr(41122, 16, `Cannot failover availability group '${ag.name}' to this instance of SQL Server.  The local availability replica is already the primary replica of the availability group.  To failover this availability group to another instance, run the failover command on that instance.  If local instance is intended to host the primary replica of the availability group, then no action is required.`);
    if (Object.values(ag.dbs).some(r => r[H.name] && r[H.name].suspended) && !m[2]) throw new MsErr(41142, 16, `The availability replica for availability group '${ag.name}' on this instance of SQL Server cannot become the primary replica. One or more databases are not synchronized or have not joined the availability group, or the WSFC cluster was started in Force Quorum mode. If the cluster was started in Force Quorum mode or the availability replica uses the asynchronous-commit mode, consider performing a forced manual failover (with possible data loss). Otherwise, once all local secondary databases are joined and synchronized, you can perform a planned manual failover to this secondary replica (without data loss). For more information, see SQL Server Books Online.`);
    for (const r of Object.values(ag.reps)) r.role = 'SECONDARY'; ag.reps[H.name].role = 'PRIMARY'; X.ev(L, 'failover', { to: H.name });
    return '';
  }
  // --- sauvegardes et restaurations
  if ((m = /^BACKUP (DATABASE|LOG) \[?([\w$]+)\]? TO DISK ?= ?N?'([^']+)'(?: WITH (.*))?$/i.exec(s))) return MS.backup(S, m[1].toUpperCase(), m[2], m[3], (m[4] || '').toUpperCase());
  if ((m = /^RESTORE (VERIFYONLY|HEADERONLY|FILELISTONLY) FROM DISK ?= ?N?'([^']+)'(?: WITH (.*))?$/i.exec(s))) return MS.restoreInfo(S, m[1].toUpperCase(), m[2], (m[3] || '').toUpperCase());
  if ((m = /^RESTORE (DATABASE|LOG) \[?([\w$]+)\]?(?: FROM DISK ?= ?N?'([^']+)')?(?: WITH (.*))?$/i.exec(s))) return MS.restore(S, m[1].toUpperCase(), msName(m[2]), m[3], m[4] || '');
  // --- configuration
  if ((m = /^EXEC(?:UTE)? (?:sys\.)?sp_configure(?: N?'([^']+)'(?: ?, ?(\d+))?)?$/i.exec(s))) {
    const vis = Object.entries(I.cfg).filter(([, c]) => !c.adv || I.cfg['show advanced options'].v === 1);
    if (!m[1]) { S.rows = vis.length; return X.sqlcmdTable({ cols: [{ n: 'name', w: 35 }, { n: 'minimum', w: 11 }, { n: 'maximum', w: 11 }, { n: 'config_value', w: 11 }, { n: 'run_value', w: 11 }], rows: vis.sort((a, b) => a[0].localeCompare(b[0])).map(([n, c]) => [n, c.min, c.max, c.v, c.use != null ? c.use : c.v]) }, Object.assign({}, S.opts, { nocount: true })); }
    const hits = vis.filter(([n]) => n.toLowerCase().startsWith(m[1].toLowerCase())); const exact = hits.find(([n]) => n.toLowerCase() === m[1].toLowerCase());
    const hit = exact || (hits.length === 1 ? hits[0] : null);
    if (!hit) { const e = new MsErr(15123, 16, `The configuration option '${m[1]}' does not exist, or it may be an advanced option.`); e.proc = 'sp_configure'; e.line = 62; throw e; }
    const [n, c] = hit;
    if (m[2] == null) return X.sqlcmdTable({ cols: [{ n: 'name', w: 35 }, { n: 'minimum', w: 11 }, { n: 'maximum', w: 11 }, { n: 'config_value', w: 11 }, { n: 'run_value', w: 11 }], rows: [[n, c.min, c.max, c.v, c.use != null ? c.use : c.v]] }, Object.assign({}, S.opts, { nocount: true }));
    needSa(); const v = +m[2]; if (v < c.min || v > c.max) { const e = new MsErr(15129, 16, `'${v}' is not a valid value for configuration option '${n}'.`); e.proc = 'sp_configure'; e.line = 166; throw e; }
    const old = c.v; if (c.use == null) c.use = old; c.v = v; X.ev(L, 'spconfigure', { host: H.name, n, v });
    return `Configuration option '${n}' changed from ${old} to ${v}. Run the RECONFIGURE statement to install.`;
  }
  if (/^RECONFIGURE( WITH OVERRIDE)?$/i.test(s)) { needSa(); for (const c of Object.values(I.cfg)) c.use = c.v; X.ev(L, 'reconfigure', { host: H.name }); return ''; }
  // --- connexions, rôles et utilisateurs
  if ((m = /^CREATE LOGIN \[?([^\]]+?)\]? FROM WINDOWS(?: WITH (.*))?$/i.exec(s))) { needSa(); const n = msName(m[1]); if (Object.keys(I.logins).some(k => k.toLowerCase() === n.toLowerCase())) throw new MsErr(15025, 16, `The server principal '${n}' already exists.`); if (!/^(AURORA|NT SERVICE|NT AUTHORITY)\\/i.test(n)) throw new MsErr(15401, 11, `Windows NT user or group '${n}' not found. Check the name again.`); const ad = MS.AD[n.toLowerCase()]; if (!ad && /^AURORA\\/i.test(n)) throw new MsErr(15401, 11, `Windows NT user or group '${n}' not found. Check the name again.`); I.logins[ad ? ad.n : n] = { name: ad ? ad.n : n, id: I.nid++, type: ad ? ad.t : 'U', disabled: false, roles: [], defdb: (/DEFAULT_DATABASE ?= ?\[?(\w+)\]?/i.exec(m[2] || '') || [])[1] || 'master', create: L.now }; X.ev(L, 'login', { host: H.name, n }); return ''; }
  if ((m = /^CREATE LOGIN \[?(\w+)\]? WITH PASSWORD ?= ?N?'([^']*)'(.*)$/i.exec(s))) { needSa(); const n = m[1]; if (I.logins[n]) throw new MsErr(15025, 16, `The server principal '${n}' already exists.`); if (!/CHECK_POLICY ?= ?OFF/i.test(m[3]) && (m[2].length < 8 || !/[A-Z]/.test(m[2]) || !/\d/.test(m[2]))) throw new MsErr(15118, 16, `Password validation failed. The password does not meet the operating system policy requirements because it is not complex enough.`); I.logins[n] = { name: n, id: I.nid++, type: 'S', disabled: false, roles: [], defdb: 'master', create: L.now, policy: !/CHECK_POLICY ?= ?OFF/i.test(m[3]) }; return ''; }
  if ((m = /^ALTER LOGIN \[?([^\]]+?)\]? (DISABLE|ENABLE)$/i.exec(s))) { needSa(); const l = Object.values(I.logins).find(x => x.name.toLowerCase() === msName(m[1]).toLowerCase()); if (!l) throw new MsErr(15151, 16, `Cannot alter the login '${msName(m[1])}', because it does not exist or you do not have permission.`); l.disabled = m[2].toUpperCase() === 'DISABLE'; X.ev(L, 'loginstate', { host: H.name, n: l.name, disabled: l.disabled }); return ''; }
  if ((m = /^ALTER SERVER ROLE \[?(\w+)\]? (ADD|DROP) MEMBER \[?([^\]]+?)\]?$/i.exec(s))) {
    needSa(); const r = m[1].toLowerCase(); if (!MS.SRVROLES.includes(r)) throw new MsErr(15151, 16, `Cannot alter the server role '${m[1]}', because it does not exist or you do not have permission.`);
    const l = Object.values(I.logins).find(x => x.name.toLowerCase() === msName(m[3]).toLowerCase()); if (!l) throw new MsErr(15151, 16, `Cannot alter the server role '${m[1]}', because it does not exist or you do not have permission.`);
    if (m[2].toUpperCase() === 'ADD') { if (!l.roles.includes(r)) l.roles.push(r); } else { if (l.name === S.login && r === 'sysadmin') throw new MsErr(15405, 11, 'Cannot use the special principal \'sa\'.'); l.roles = l.roles.filter(x => x !== r); }
    X.ev(L, 'srvrole', { host: H.name, n: l.name, r, add: m[2].toUpperCase() === 'ADD' }); return '';
  }
  if ((m = /^CREATE USER \[?([^\]]+?)\]? (?:FOR|FROM) LOGIN \[?([^\]]+?)\]?(?: WITH DEFAULT_SCHEMA ?= ?\[?\w+\]?)?$/i.exec(s))) {
    const d = I.dbs[S.db]; if (!sa) throw new MsErr(15247, 16, 'User does not have permission to perform this action.');
    if (MS.agReadOnly(L, H, d)) throw new MsErr(976, 14, `The target database, '${d.name}', is participating in an availability group and is currently not accessible for queries. Either data movement is suspended or the availability replica is not enabled for read access. To allow read-only access to this and other databases in the availability group, enable read access to one or more secondary availability replicas in the group.  For more information, see the ALTER AVAILABILITY GROUP statement in SQL Server Books Online.`);
    const n = msName(m[1]), lg = Object.values(I.logins).find(x => x.name.toLowerCase() === msName(m[2]).toLowerCase());
    if (!lg) throw new MsErr(15007, 16, `'${msName(m[2])}' is not a valid login or you do not have permission.`);
    if (Object.keys(d.users).some(k => k.toLowerCase() === n.toLowerCase())) throw new MsErr(15023, 16, `User, group, or role '${n}' already exists in the current database.`);
    if (Object.values(d.users).some(u => u.login === lg.name)) throw new MsErr(15063, 16, 'The login already has an account under a different user name.');
    d.users[lg.name === n ? lg.name : n] = { id: 5 + Object.keys(d.users).length, type: lg.type, login: lg.name, roles: [] }; X.ev(L, 'dbuser', { host: H.name, db: d.name, n }); return '';
  }
  if ((m = /^ALTER ROLE \[?(\w+)\]? (ADD|DROP) MEMBER \[?([^\]]+?)\]?$/i.exec(s))) {
    const d = I.dbs[S.db]; if (!sa) throw new MsErr(15151, 16, `Cannot alter the role '${m[1]}', because it does not exist or you do not have permission.`);
    const r = m[1].toLowerCase(); if (!MS.DBROLES.includes(r)) throw new MsErr(15151, 16, `Cannot alter the role '${m[1]}', because it does not exist or you do not have permission.`);
    const uk = Object.keys(d.users).find(k => k.toLowerCase() === msName(m[3]).toLowerCase()); if (!uk) throw new MsErr(15151, 16, `Cannot add the principal '${msName(m[3])}', because it does not exist or you do not have permission.`);
    const u = d.users[uk]; if (m[2].toUpperCase() === 'ADD') { if (!u.roles.includes(r)) u.roles.push(r); } else u.roles = u.roles.filter(x => x !== r);
    X.ev(L, 'dbrole', { host: H.name, db: d.name, n: uk, r }); return '';
  }
  if ((m = /^(GRANT|DENY|REVOKE) (EXECUTE|SELECT|INSERT|UPDATE|DELETE|VIEW DEFINITION)(?: ON SCHEMA ?:: ?\[?(\w+)\]?)? (?:TO|FROM) \[?([^\]]+?)\]?$/i.exec(s))) { if (!sa) throw new MsErr(15151, 16, 'Cannot find the user, because it does not exist or you do not have permission.'); const d = I.dbs[S.db]; const uk = Object.keys(d.users).find(k => k.toLowerCase() === msName(m[4]).toLowerCase()); if (!uk) throw new MsErr(15151, 16, `Cannot find the user '${msName(m[4])}', because it does not exist or you do not have permission.`); d.perms = (d.perms || []).filter(p => !(p.u === uk && p.p === m[2].toUpperCase())); if (m[1].toUpperCase() !== 'REVOKE') d.perms.push({ u: uk, p: m[2].toUpperCase(), s: m[3] || null, deny: m[1].toUpperCase() === 'DENY' }); return ''; }
  // --- maintenance et diagnostic
  if ((m = /^DBCC CHECKDB(?: ?\( ?N?'?\[?([\w$]+)\]?'? ?\))?(?: WITH (.*))?$/i.exec(s))) {
    needSa(); const d = m[1] ? dbOr(m[1]) : I.dbs[S.db]; const noinfo = /NO_INFOMSGS/i.test(m[2] || '');
    X.tick(L, d.files[0].mb / 400); d.lastGood = L.now; X.ev(L, 'checkdb', { host: H.name, db: d.name, errors: d.corrupt ? 2 : 0 });
    if (d.corrupt) return [`Msg 8928, Level 16, State 1, Line 1`, `Object ID 581577110, index ID 1, partition ID 72057594045136896, alloc unit ID 72057594049986560 (type In-row data): Page (1:5832) could not be processed.  See other errors for details.`, `CHECKDB found 0 allocation errors and 2 consistency errors in database '${d.name}'.`, `repair_allow_data_loss is the minimum repair level for the errors found by DBCC CHECKDB (${d.name}).`].join('\n');
    if (noinfo) return '';
    return [`DBCC results for '${d.name}'.`, `Service Broker Msg 9675, State 1: Message Types analyzed: 14.`, `Service Broker Msg 9676, State 1: Service Contracts analyzed: 6.`, `DBCC results for 'sys.sysrscols'.`, `There are 1694 rows in 21 pages for object "sys.sysrscols".`, ...Object.entries(d.tables).map(([k, t]) => `DBCC results for '${k.split('.')[1]}'.\nThere are ${t.rows ? t.rows.length : t.n} rows in ${Math.max(1, Math.round((t.rows ? t.rows.length : t.n) / 60))} pages for object "${k.split('.')[1]}".`), `CHECKDB found 0 allocation errors and 0 consistency errors in database '${d.name}'.`, `DBCC execution completed. If DBCC printed error messages, contact your system administrator.`].join('\n');
  }
  if (/^DBCC SQLPERF ?\( ?LOGSPACE ?\)$/i.test(s)) { const rows = Object.values(I.dbs).filter(d => d.state === 'ONLINE').map(d => [d.name, { $: 'num', v: d.files[1].mb, sc: 7 }, { $: 'num', v: d.logPct, sc: 7 }, 0]); return X.sqlcmdTable({ cols: [{ n: 'Database Name', w: 128 }, { n: 'Log Size (MB)', w: 13 }, { n: 'Log Space Used (%)', w: 18 }, { n: 'Status', w: 11 }], rows }, Object.assign({}, S.opts, { nocount: true })) + '\nDBCC execution completed. If DBCC printed error messages, contact your system administrator.'; }
  if (/^DBCC OPENTRAN/i.test(s)) { const t = I.sessions.find(x => x.tx && x.db === S.db); return t ? `Transaction information for database '${S.db}'.\n\nOldest active transaction:\n    SPID (server process ID): ${t.spid}\n    UID (user ID) : -1\n    Name          : user_transaction\n    LSN           : (${4521}:${83312}:${1})\n    Start time    : ${F.ls(t.txT)}\n    SID           : 0x0105000000000005150000\nDBCC execution completed. If DBCC printed error messages, contact your system administrator.` : 'No active open transactions.\nDBCC execution completed. If DBCC printed error messages, contact your system administrator.'; }
  if ((m = /^KILL (\d+)$/i.exec(s))) { if (!sa && !(I.logins[S.login] || {}).roles.includes('processadmin')) throw new MsErr(6102, 14, 'User does not have permission to use the KILL statement.'); const id = +m[1]; if (S.me && id === S.me.spid) throw new MsErr(6104, 16, 'Cannot use KILL to kill your own process.'); const x = I.sessions.find(z => z.spid === id); if (!x) throw new MsErr(6106, 16, `Process ID ${id} is not an active process ID.`); I.sessions = I.sessions.filter(z => z !== x); for (const z of I.sessions) if (z.req && z.req.blk === id) { z.req = null; z.status = 'sleeping'; } X.ev(L, 'kill', { host: H.name, spid: id }); return ''; }
  if (/^CHECKPOINT$/i.test(s)) { const d = I.dbs[S.db]; if (d.recov === 'SIMPLE') d.logPct = Math.min(d.logPct, 4.2); return ''; }
  if ((m = /^PRINT N?'(.*)'$/i.exec(s))) return m[1];
  if ((m = /^UPDATE (.+)$/i.exec(s))) return MS.update(S, s);
  if (/^(INSERT|DELETE|TRUNCATE|MERGE|CREATE TABLE|DROP TABLE|CREATE INDEX|ALTER INDEX|UPDATE STATISTICS)\b/i.test(s)) return '(simulation) Cette instruction n\'est pas simulée ici : le cours porte sur l\'exploitation de l\'instance (sauvegardes, droits, disponibilité).';
  if ((m = /^EXEC(?:UTE)? (?:msdb\.dbo\.)?sp_start_job @job_name ?= ?N?'([^']+)'$/i.exec(s))) { const j = (L.erp.jobs || []).find(x => x.name.toLowerCase() === m[1].toLowerCase()); if (!j) throw Object.assign(new MsErr(14262, 16, `The specified @job_name ('${m[1]}') does not exist.`), { proc: 'sp_verify_job_identifiers', line: 67 }); return `Job '${j.name}' started successfully.`; }
  if (/^(EXEC|EXECUTE) /i.test(s)) { const p = s.split(/\s+/)[1]; throw new MsErr(2812, 16, `Could not find stored procedure '${p}'.`); }
  const t0 = s.split(/\s+/)[0]; throw new MsErr(102, 15, `Incorrect syntax near '${t0}'.`);
};
// BACKUP DATABASE / LOG
MS.backup = (S, kind, dbn, path, w) => {
  const { L, H } = S, I = H.sql; const verb = `BACKUP ${kind}`;
  if (!MS.isSysadmin(S, I)) throw new MsErr(262, 14, `${verb} permission denied in database '${dbn}'.`, [TERM(verb)]);
  const d = Object.values(I.dbs).find(x => x.name.toLowerCase() === msName(dbn).toLowerCase());
  if (!d) throw new MsErr(911, 16, `Database '${msName(dbn)}' does not exist. Make sure that the name is entered correctly.`, [TERM(verb)]);
  if (d.state !== 'ONLINE') throw new MsErr(3054, 16, `Database '${d.name}' is in the middle of a restore and cannot be backed up.`, [TERM(verb)]);
  if (MS.agReadOnly(L, H, d) && !/COPY_ONLY/.test(w) && kind === 'DATABASE') throw new MsErr(976, 14, `The target database, '${d.name}', is participating in an availability group and is currently not accessible for queries.`, [TERM(verb)]);
  const diff = /DIFFERENTIAL/.test(w);
  if (kind === 'LOG' && d.recov === 'SIMPLE') throw new MsErr(4208, 16, 'The statement BACKUP LOG is not allowed while the recovery model is SIMPLE. Use BACKUP DATABASE or change the recovery model using ALTER DATABASE.', [TERM(verb)]);
  const fulls = L.erp.backups.filter(b => b.srv === H.name && b.db === d.name && b.type === 'D' && !b.copy && b.start >= (d.recovSince || 0));
  if (kind === 'LOG' && !d.chain) throw new MsErr(4214, 16, 'BACKUP LOG cannot be performed because there is no current database backup.', [TERM(verb)]);
  if (diff && !fulls.length) throw new MsErr(3035, 16, `Cannot perform a differential backup for database "${d.name}", because a current database backup does not exist. Perform a full database backup by reissuing BACKUP DATABASE, omitting the WITH DIFFERENTIAL option.`, [TERM(verb)]);
  const dir = path.replace(/\\[^\\]+$/, '');
  if (!MS.wget(L, H, dir)) throw new MsErr(3201, 16, `Cannot open backup device '${path}'. Operating system error 3(The system cannot find the path specified.).`, [TERM(verb)]);
  const exists = MS.wget(L, H, path) && L.erp.backups.some(b => b.path.toLowerCase() === path.toLowerCase());
  const init = /\b(INIT|FORMAT)\b/.test(w) && !/NOINIT/.test(w);
  const ck = /\bCHECKSUM\b/.test(w) && !/NO_CHECKSUM/.test(w) || (I.cfg['backup checksum default'].use === 1 && !/NO_CHECKSUM/.test(w));
  const comp = /\bCOMPRESSION\b/.test(w) && !/NO_COMPRESSION/.test(w) || (I.cfg['backup compression default'].use === 1 && !/NO_COMPRESSION/.test(w));
  X.tick(L, kind === 'LOG' ? 3 : MS.pages(d) / 60000 + 2);
  const b = MS.addBackup(L, H, d, kind === 'LOG' ? 'L' : diff ? 'I' : 'D', L.now, path, { checksum: ck, compressed: comp, init, copy: /COPY_ONLY/.test(w), user: S.login, mb: kind === 'LOG' ? Math.max(4, Math.round(d.logPct / 100 * d.files[1].mb * 0.9)) : undefined });
  if (kind === 'DATABASE' && !diff && !b.copy) d.chain = true;
  if (kind === 'LOG' && !b.copy) { if (MS.logWait(L, H, d) !== 'AVAILABILITY_REPLICA') d.logPct = 2.4; }
  X.ev(L, 'backup', { host: H.name, db: d.name, type: b.type, path, id: b.id, checksum: ck, compressed: comp });
  MS.errlog(L, H, kind === 'LOG' ? `Log was backed up. Database: ${d.name}, creation date(time): 2025/03/11(15:05:12), first LSN: ${X.mlsn(b.first)}, last LSN: ${X.mlsn(b.last)}, number of dump devices: 1, device information: (FILE=1, TYPE=DISK: {'${path}'}). This is an informational message only. No user action is required.` : `Database ${diff ? 'differential changes were' : 'was'} backed up. Database: ${d.name}, creation date(time): 2025/03/11(15:05:12), pages dumped: ${MS.pages(d)}, first LSN: ${X.mlsn(b.first)}, last LSN: ${X.mlsn(b.last)}, number of dump devices: 1, device information: (FILE=1, TYPE=DISK: {'${path}'}). This is an informational message only. No user action is required.`);
  const pages = kind === 'LOG' ? Math.round(b.mb * 128) : diff ? Math.round(MS.pages(d) * 0.07) : MS.pages(d);
  const lines = []; const st = /STATS ?= ?(\d+)/.exec(w); if (st || /\bSTATS\b/.test(w)) { const step = st ? +st[1] : 10; for (let p = step; p <= 100; p += step) lines.push(`${p} percent processed.`); }
  if (kind === 'DATABASE') lines.push(`Processed ${pages} pages for database '${d.name}', file '${d.files[0].name}' on file ${b.file}.`);
  lines.push(`Processed ${kind === 'LOG' ? pages : 2} pages for database '${d.name}', file '${d.files[1].name}' on file ${b.file}.`);
  const sec = Math.max(0.05, (b.end - b.start) / 1000); lines.push(`${kind === 'LOG' ? 'BACKUP LOG' : diff ? 'BACKUP DATABASE WITH DIFFERENTIAL' : 'BACKUP DATABASE'} successfully processed ${kind === 'LOG' ? pages : pages + 2} pages in ${sec.toFixed(3)} seconds (${((pages * 8 / 1024) / sec).toFixed(3)} MB/sec).`);
  return lines.join('\n');
};
MS.setsAt = (L, path) => L.erp.backups.filter(b => b.path.toLowerCase() === String(path).toLowerCase());
MS.restoreInfo = (S, kind, path, w) => {
  const { L, H } = S, sets = MS.setsAt(L, path);
  if (!MS.wget(L, H, path) || !sets.length) throw new MsErr(3201, 16, `Cannot open backup device '${path}'. Operating system error 2(The system cannot find the file specified.).`, [TERM(kind === 'VERIFYONLY' ? 'VERIFY DATABASE' : 'RESTORE ' + kind)]);
  const fm = /FILE ?= ?(\d+)/.exec(w); const b = fm ? sets.find(x => x.file === +fm[1]) : sets[0];
  if (!b) throw new MsErr(3111, 16, `File ${fm[1]} on device '${path}' is not a valid Microsoft Tape Format backup set.`, [TERM('RESTORE ' + kind)]);
  const I = Object.values(L.H).find(h => h.name === b.srv).sql, d = I.dbs[b.db] || { files: [{ name: b.db, phys: `D:\\SQLData\\${b.db}.mdf`, mb: 100 }, { name: b.db + '_log', phys: `L:\\SQLLogs\\${b.db}_log.ldf`, mb: 100 }] };
  if (kind === 'VERIFYONLY') {
    if (/CHECKSUM/.test(w) && !b.checksum) throw new MsErr(3187, 16, 'RESTORE WITH CHECKSUM cannot be specified because the backup set does not contain checksum information.', [TERM('VERIFY DATABASE')]);
    X.tick(L, b.cmb / 300 + 1); X.ev(L, 'verifyonly', { host: H.name, path, id: b.id, checksum: /CHECKSUM/.test(w) && b.checksum });
    return `The backup set on file ${b.file} is valid.`;
  }
  if (kind === 'FILELISTONLY') return X.sqlcmdTable({ cols: [{ n: 'LogicalName', w: 128 }, { n: 'PhysicalName', w: 260 }, { n: 'Type', w: 1 }, { n: 'FileGroupName', w: 128 }, { n: 'Size', w: 20 }, { n: 'FileId', w: 20 }], rows: d.files.map(f => [f.name, f.phys, f.type === 'LOG' ? 'L' : 'D', f.type === 'LOG' ? null : 'PRIMARY', Math.round(f.mb * 1048576), f.id]) }, S.opts);
  return X.sqlcmdTable({ cols: [{ n: 'BackupType', w: 6 }, { n: 'Compressed', w: 3 }, { n: 'Position', w: 6 }, { n: 'DatabaseName', w: 128 }, { n: 'FirstLSN', w: 25 }, { n: 'LastLSN', w: 25 }, { n: 'CheckpointLSN', w: 25 }, { n: 'DatabaseBackupLSN', w: 25 }, { n: 'BackupStartDate', w: 23 }, { n: 'BackupFinishDate', w: 23 }, { n: 'RecoveryModel', w: 60 }, { n: 'HasBackupChecksums', w: 1 }, { n: 'IsCopyOnly', w: 1 }], rows: sets.map(x => [{ D: 1, L: 2, I: 5 }[x.type], x.compressed ? 1 : 0, x.file, x.db, { $: 'mlsn', v: x.first }, { $: 'mlsn', v: x.last }, { $: 'mlsn', v: x.ckpt }, { $: 'mlsn', v: x.dbbk }, { $: 'ts', v: x.start }, { $: 'ts', v: x.end }, x.recov, x.checksum, x.copy]) }, S.opts);
};
MS.restore = (S, kind, dest, path, w0) => {
  const { L, H } = S, I = H.sql, w = w0.toUpperCase(), verb = `RESTORE ${kind}`;
  if (!MS.isSysadmin(S, I)) throw new MsErr(3110, 14, `User does not have permission to RESTORE database '${dest}'.`, [TERM(verb)]);
  let d = Object.values(I.dbs).find(x => x.name.toLowerCase() === dest.toLowerCase());
  const norec = /\bNORECOVERY\b/.test(w), stopm = /STOPAT ?= ?N?'([^']+)'/i.exec(w0), stopat = stopm ? X.parseTime(stopm[1]) : null;
  if (stopm && stopat == null) throw new MsErr(241, 16, 'Conversion failed when converting date and/or time from character string.');
  if (!path) {
    if (!d) throw new MsErr(3701, 11, `Cannot find the database '${dest}', because it does not exist or you do not have permission.`, [TERM(verb)]);
    if (d.state !== 'RESTORING') throw new MsErr(3117, 16, 'The log or differential backup cannot be restored because no files are ready to rollforward.', [TERM(verb)]);
    if (/\bRECOVERY\b/.test(w) && !norec) { MS.recoverDb(L, H, d); X.ev(L, 'restore', { host: H.name, dest: d.name, rec: true, t: d.rest.t }); return `RESTORE DATABASE successfully processed 0 pages in 0.${200 + (d.id * 37) % 700} seconds (0.000 MB/sec).`; }
    return '';
  }
  const sets = MS.setsAt(L, path); const fm = /FILE ?= ?(\d+)/.exec(w); const b = fm ? sets.find(x => x.file === +fm[1]) : sets[0];
  if (!MS.wget(L, H, path) || !b) throw new MsErr(3201, 16, `Cannot open backup device '${path}'. Operating system error 2(The system cannot find the file specified.).`, [TERM(verb)]);
  const srcI = Object.values(L.H).find(h => h.name === b.srv).sql, src = srcI.dbs[b.db];
  const rec = !norec;
  const fin = (pages, extra = []) => { const sec = Math.max(0.1, pages / 15000); return extra.concat([`${kind === 'LOG' ? 'RESTORE LOG' : 'RESTORE DATABASE'} successfully processed ${pages} pages in ${sec.toFixed(3)} seconds (${((pages * 8 / 1024) / sec).toFixed(3)} MB/sec).`]).join('\n'); };
  if (kind === 'DATABASE' && b.type === 'D') {
    if (d && d.state === 'ONLINE' && !/\bREPLACE\b/.test(w)) { if (d.recov !== 'SIMPLE') throw new MsErr(3159, 16, `The tail of the log for the database "${d.name}" has not been backed up. Use BACKUP LOG WITH NORECOVERY to backup the log if it contains work you do not want to lose. Use the WITH REPLACE or WITH STOPAT clause of the RESTORE statement to just overwrite the contents of the log.`, [TERM(verb)]); }
    if (d && d.name.toLowerCase() !== b.db.toLowerCase() && d.state === 'ONLINE' && !/\bREPLACE\b/.test(w)) throw new MsErr(3154, 16, `The backup set holds a backup of a database other than the existing '${d.name}' database.`, [TERM(verb)]);
    const moves = {}; for (const mm of w0.matchAll(/MOVE ?N?'([^']+)' ?TO ?N?'([^']+)'/gi)) moves[mm[1].toLowerCase()] = mm[2];
    const files = src.files.map(f => ({ id: f.id, name: f.name, type: f.type, mb: f.mb, phys: moves[f.name.toLowerCase()] || f.phys }));
    for (const k of Object.keys(moves)) if (!src.files.some(f => f.name.toLowerCase() === k)) throw new MsErr(3234, 16, `Logical file '${Object.keys(moves).find(x => x === k)}' is not part of database '${dest}'. Use RESTORE FILELISTONLY to list the logical file names.`, [TERM(verb)]);
    for (const f of files) {
      const owner = Object.values(I.dbs).find(x => x !== d && x.files.some(g => g.phys.toLowerCase() === f.phys.toLowerCase()));
      if (owner) throw new MsErr(1834, 16, `The file '${f.phys}' cannot be overwritten.  It is being used by database '${owner.name}'.`, [[3156, 16, `File '${f.name}' cannot be restored to '${f.phys}'. Use WITH MOVE to identify a valid location for the file.`], [1834, 16, `The file '${files.find(x => x !== f) ? files.find(x => x !== f).phys : f.phys}' cannot be overwritten.  It is being used by database '${owner.name}'.`], [3156, 16, `File '${files.find(x => x !== f) ? files.find(x => x !== f).name : f.name}' cannot be restored to '${files.find(x => x !== f) ? files.find(x => x !== f).phys : f.phys}'. Use WITH MOVE to identify a valid location for the file.`], [3119, 16, 'Problems were identified while planning for the RESTORE statement. Previous messages provide details.'], TERM(verb)]);
      const dir = f.phys.replace(/\\[^\\]+$/, '');
      if (!MS.wget(L, H, dir)) throw new MsErr(5133, 16, `Directory lookup for the file "${f.phys}" failed with the operating system error 3(The system cannot find the path specified.).`, [[3156, 16, `File '${f.name}' cannot be restored to '${f.phys}'. Use WITH MOVE to identify a valid location for the file.`], [3119, 16, 'Problems were identified while planning for the RESTORE statement. Previous messages provide details.'], TERM(verb)]);
    }
    if (!d) { d = MS.newDb(L, dest, Math.max(...Object.values(I.dbs).map(x => x.id)) + 1, src.recov, 'D:\\SQLData', src.files[0].mb, S.login); I.dbs[dest] = d; }
    d.files = files; d.recov = src.recov; d.rate = src.rate; d.hadr = null; d.tables = clone(src.tables); d.users = clone(src.users);
    d.state = 'RESTORING'; d.rest = { base: b.id, t: b.end, hasDiff: false, from: b.db };
    X.tick(L, MS.pages(src) / 40000 + 1);
    L.erp.restores.push({ srv: H.name, dest, t: L.now, type: 'D', bk: b.id, rec, replace: /REPLACE/.test(w) });
    files.forEach(f => MS.wput(L, H, f.phys, { t: 'f', sz: Math.round(f.mb * 1048576), mt: L.now }));
    const out = [`Processed ${MS.pages(src)} pages for database '${dest}', file '${src.files[0].name}' on file ${b.file}.`, `Processed 2 pages for database '${dest}', file '${src.files[1].name}' on file ${b.file}.`];
    if (rec) MS.recoverDb(L, H, d);
    X.ev(L, 'restore', { host: H.name, dest, type: 'D', bk: b.id, rec, files: files.map(f => f.phys) });
    return fin(MS.pages(src) + 2, out);
  }
  if (!d) throw new MsErr(3701, 11, `Cannot find the database '${dest}', because it does not exist or you do not have permission.`, [TERM(verb)]);
  if (d.state !== 'RESTORING') throw new MsErr(3117, 16, 'The log or differential backup cannot be restored because no files are ready to rollforward.', [TERM(verb)]);
  if (b.type === 'I') {
    if (b.base !== d.rest.base || d.rest.hasDiff && d.rest.t >= b.end || d.rest.logs) throw new MsErr(3136, 16, 'This differential backup cannot be restored because the database has not been restored to the correct earlier state.', [TERM(verb)]);
    d.rest.t = b.end; d.rest.hasDiff = true; X.tick(L, 3);
    L.erp.restores.push({ srv: H.name, dest, t: L.now, type: 'I', bk: b.id, rec });
    const pages = Math.round(MS.pages(src) * 0.07); const out = [`Processed ${pages} pages for database '${dest}', file '${src.files[0].name}' on file ${b.file}.`, `Processed 2 pages for database '${dest}', file '${src.files[1].name}' on file ${b.file}.`];
    if (rec) MS.recoverDb(L, H, d);
    X.ev(L, 'restore', { host: H.name, dest, type: 'I', bk: b.id, rec });
    return fin(pages + 2, out);
  }
  if (b.type === 'L') {
    if (kind !== 'LOG') throw new MsErr(3135, 16, `The backup set in file '${path}' was created by BACKUP LOG and cannot be used for this restore operation.`, [TERM(verb)]);
    if (b.t1 <= d.rest.t) throw new MsErr(4326, 16, `The log in this backup set terminates at LSN ${X.mlsn(b.last)}, which is too early to apply to the database. A more recent log backup that includes LSN ${X.mlsn(MS.lsnAt(src, d.rest.t))} can be restored.`, [TERM(verb)]);
    if (b.t0 > d.rest.t + 1) throw new MsErr(4305, 16, `The log in this backup set begins at LSN ${X.mlsn(b.first)}, which is too recent to apply to the database. An earlier log backup that includes LSN ${X.mlsn(MS.lsnAt(src, d.rest.t))} can be restored.`, [TERM(verb)]);
    if (stopat != null && stopat <= d.rest.t) throw new MsErr(4335, 16, 'The specified STOPAT time is too early. All or part of the database is already rolled forward beyond that point.', [TERM(verb)]);
    const pages = Math.max(1, Math.round(b.mb * 128 * 0.9));
    L.erp.restores.push({ srv: H.name, dest, t: L.now, type: 'L', bk: b.id, rec, stopat });
    d.rest.logs = (d.rest.logs || 0) + 1;
    if (stopat != null && stopat < b.t1) { d.rest.t = stopat; d.rest.stopped = true; X.tick(L, 2); if (rec) MS.recoverDb(L, H, d); X.ev(L, 'restore', { host: H.name, dest, type: 'L', bk: b.id, rec, stopat }); return fin(pages, [`Processed 0 pages for database '${dest}', file '${src.files[0].name}' on file ${b.file}.`, `Processed ${pages} pages for database '${dest}', file '${src.files[1].name}' on file ${b.file}.`]); }
    d.rest.t = b.t1; X.tick(L, 1);
    const extra = [`Processed 0 pages for database '${dest}', file '${src.files[0].name}' on file ${b.file}.`, `Processed ${pages} pages for database '${dest}', file '${src.files[1].name}' on file ${b.file}.`];
    if (stopat != null) { X.ev(L, 'restore', { host: H.name, dest, type: 'L', bk: b.id, rec: false, stopat }); return fin(pages, extra).replace(/^/, '') + '\nThis backup set contains records that were logged before the designated point in time. The database is being left in the restoring state so that more roll forward can be performed.'; }
    if (rec) MS.recoverDb(L, H, d);
    X.ev(L, 'restore', { host: H.name, dest, type: 'L', bk: b.id, rec });
    return fin(pages, extra);
  }
  throw new MsErr(3241, 16, `The media family on device '${path}' is incorrectly formed. SQL Server cannot process this media family.`, [TERM(verb)]);
};
MS.recoverDb = (L, H, d) => {
  d.state = 'ONLINE'; d.chain = false; d.logPct = 1.8; d.recovSince = L.now;
  if (d.tables['dbo.Article']) d.tables['dbo.Article'].rows = MS.articlesAt(L, d.rest.t);
  d.restoredAt = d.rest.t;
};
// UPDATE de réparation des prix (dbo.Article, éventuellement depuis la copie restaurée)
MS.update = (S, s) => {
  const { L, H } = S, I = H.sql;
  const tm = /^UPDATE (?:TOP ?\(\d+\) )?([\w.\[\]]+)(?: AS)?(?: (\w+))? SET (.+?)(?: FROM (.+?))?(?: WHERE (.+))?$/i.exec(s);
  if (!tm) throw new MsErr(102, 15, `Incorrect syntax near '${s.split(/\s+/).pop()}'.`);
  const parts = tm[1].replace(/[[\]]/g, '').split('.');
  let target = tm[1], alias = tm[2];
  const fromM = tm[4] ? /^([\w.\[\]]+)(?: AS)? (\w+)(?: (?:INNER )?JOIN ([\w.\[\]]+)(?: AS)? (\w+) ON (.+))?$/i.exec(tm[4]) : null;
  let tDb, tTbl, srcDb = null, srcAlias = null, tAlias = alias || parts[parts.length - 1];
  const resolve = p => { const q = p.replace(/[[\]]/g, '').split('.'); const dbn = q.length === 3 ? q[0] : S.db; const db = Object.values(I.dbs).find(x => x.name.toLowerCase() === dbn.toLowerCase()); return { db, tbl: (q.length >= 2 ? q[q.length - 2] : 'dbo') + '.' + q[q.length - 1] }; };
  if (fromM) {
    const a = resolve(fromM[1]), b = fromM[3] ? resolve(fromM[3]) : null;
    const tgtIsA = fromM[2].toLowerCase() === target.toLowerCase() || !b || resolve(target).tbl.toLowerCase() === a.tbl.toLowerCase() && fromM[2].toLowerCase() === target.replace(/[[\]]/g, '').toLowerCase();
    if (b && fromM[4].toLowerCase() === target.toLowerCase()) { tDb = b.db; tTbl = b.tbl; tAlias = fromM[4]; srcDb = a.db; srcAlias = fromM[2]; }
    else { tDb = a.db; tTbl = a.tbl; tAlias = fromM[2]; if (b) { srcDb = b.db; srcAlias = fromM[4]; } }
    void tgtIsA;
  } else { const r = resolve(target); tDb = r.db; tTbl = r.tbl; }
  if (!tDb) throw new MsErr(208, 16, `Invalid object name '${target}'.`);
  if (MS.agReadOnly(L, H, tDb)) throw new MsErr(976, 14, `The target database, '${tDb.name}', is participating in an availability group and is currently not accessible for queries.`);
  const T0 = Object.keys(tDb.tables).find(k => k.toLowerCase() === tTbl.toLowerCase());
  if (!T0 || !tDb.tables[T0].rows) throw new MsErr(208, 16, `Invalid object name '${target}'.`);
  MS.needData(S, tDb, 'UPDATE', T0);
  const rows = tDb.tables[T0].rows, src = srcDb ? srcDb.tables[T0] && srcDb.tables[T0].rows : null;
  if (srcDb && !src) throw new MsErr(208, 16, `Invalid object name '${srcDb.name}.${T0}'.`);
  if (srcDb) MS.needData(S, srcDb, 'SELECT', T0);
  const setM = /^(?:\w+\.)?(\w+) ?= ?(.+)$/.exec(tm[3].trim());
  if (!setM) throw new MsErr(102, 15, `Incorrect syntax near '='.`);
  const col = Object.keys(MS.ARTICLES[0]).find(k => k.toLowerCase() === setM[1].toLowerCase());
  if (!col) throw new MsErr(207, 16, `Invalid column name '${setM[1]}'.`);
  let n = 0;
  const whereE = tm[5] ? new X.Parser(X.lex(tm[5], 'ms'), 'ms', tm[5]).expr() : null;
  const onE = fromM && fromM[5] ? new X.Parser(X.lex(fromM[5], 'ms'), 'ms', fromM[5]).expr() : null;
  const rowEnv = (r, sr) => { const o = {}; for (const [k, v] of Object.entries(r)) { const val = /Prix/.test(k) ? { $: 'num', v, sc: 2 } : v; o[k.toLowerCase()] = val; o[tAlias.toLowerCase() + '.' + k.toLowerCase()] = val; } if (sr) for (const [k, v] of Object.entries(sr)) { const val = /Prix/.test(k) ? { $: 'num', v, sc: 2 } : v; o[srcAlias.toLowerCase() + '.' + k.toLowerCase()] = val; } return { dial: 'ms', ci: true, row: o, fns: X.msFns(S) }; };
  const newRows = clone(rows);
  newRows.forEach((r, i) => {
    let sr = null;
    if (src) { sr = src.find(x => X.evalE(onE, rowEnv(rows[i], x))); if (!sr) return; }
    const env = rowEnv(rows[i], sr);
    if (whereE && X.evalE(whereE, env) !== true) return;
    const v = X.evalE(new X.Parser(X.lex(setM[2], 'ms'), 'ms', setM[2]).expr(), env);
    r[col] = col === 'PrixHT' ? Math.round(num(v) * 100) / 100 : v; n++;
  });
  tDb.tables[T0].rows = newRows;
  X.ev(L, 'update', { host: H.name, db: tDb.name, tbl: T0, n, src: srcDb ? srcDb.name : null });
  S.rows = n;
  return `\n(${n} row${n === 1 ? '' : 's'} affected)`;
};
})(typeof window !== 'undefined' ? window : globalThis);

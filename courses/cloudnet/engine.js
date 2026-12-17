/* Uptime · Réseau cloud — terminal d'administration adm-ql01 (bash, AWS CLI v2, Azure CLI, ping/traceroute/dig/ssh)
   et routeur rt-siege (IOS XE, interprété dans sim.js). Tout agit sur le même état L ; ENGINE adapte le contrat Uptime. */
(function (G) {
'use strict';
const CN = G.CN; if (!CN) throw new Error('cloudnet : sim.js doit être chargé avant engine.js');
const { A, AZR, pc, inC, ovl, within, ip2n, n2ip, tag, nid, iso, hash, hex } = CN;
const HOST = 'adm-ql01', USER = 'quentin';

// ===================================================================== JMESPath (sous-ensemble fidèle : projections, filtres, fonctions usuelles)
function jmTok(s) {
  const out = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[A-Za-z_]/.test(c)) { let j = i; while (j < s.length && /[A-Za-z0-9_]/.test(s[j])) j++; out.push({ t: 'id', v: s.slice(i, j) }); i = j; continue; }
    if (/[0-9-]/.test(c) && (c !== '-' || /[0-9]/.test(s[i + 1] || ''))) { let j = i + 1; while (j < s.length && /[0-9]/.test(s[j])) j++; out.push({ t: 'num', v: +s.slice(i, j) }); i = j; continue; }
    if (c === '"') { let j = i + 1, v = ''; while (j < s.length && s[j] !== '"') { if (s[j] === '\\') j++; v += s[j++]; } out.push({ t: 'id', v }); i = j + 1; continue; }
    if (c === "'") { let j = i + 1, v = ''; while (j < s.length && s[j] !== "'") { if (s[j] === '\\') j++; v += s[j++]; } out.push({ t: 'lit', v }); i = j + 1; continue; }
    if (c === '`') { const j = s.indexOf('`', i + 1); if (j < 0) throw new Error('Unclosed literal'); const raw = s.slice(i + 1, j); let v; try { v = JSON.parse(raw); } catch (e) { v = raw; } out.push({ t: 'lit', v }); i = j + 1; continue; }
    const two = s.slice(i, i + 2);
    if (['==', '!=', '<=', '>=', '||', '&&', '[?', '[]'].includes(two)) { out.push({ t: two }); i += 2; continue; }
    if ('.*[]{}(),:|!<>@&'.includes(c)) { out.push({ t: c }); i++; continue; }
    throw new Error(`Unknown token '${c}'`);
  }
  out.push({ t: 'eof' }); return out;
}
const BP = { eof: 0, ')': 0, ']': 0, '}': 0, ',': 0, ':': 0, '|': 1, '||': 2, '&&': 3, '==': 5, '!=': 5, '<': 5, '<=': 5, '>': 5, '>=': 5, '.': 40, '[': 55, '[?': 55, '[]': 55, '(': 60 };
function jmParse(src) {
  const T = jmTok(src); let p = 0;
  const peek = () => T[p], next = () => T[p++], eat = t => { if (T[p].t !== t) throw new Error(`expected ${t}, got ${T[p].t}`); return T[p++]; };
  const expr = (rbp) => { let tk = next(); let left = nud(tk); while (rbp < (BP[peek().t] || 0)) { tk = next(); left = led(tk, left); } return left; };
  const projRhs = (bp) => { const t = peek().t; if ((BP[t] || 0) < 10) return { t: 'cur' }; if (t === '[' || t === '[?' || t === '[]') return expr(bp); if (t === '.') { next(); return dotRhs(bp); } throw new Error('invalid projection'); };
  const dotRhs = (bp) => { const t = peek().t; if (t === 'id') return expr(bp); if (t === '[') { next(); return mlist(); } if (t === '{') { next(); return mhash(); } if (t === '*') { next(); return { t: 'vproj', l: { t: 'cur' }, r: projRhs(10) }; } throw new Error('invalid token after dot'); };
  const mlist = () => { const items = []; if (peek().t !== ']') { do { items.push(expr(0)); } while (peek().t === ',' && next()); } eat(']'); return { t: 'mlist', items }; };
  const mhash = () => { const pairs = []; do { const k = next(); eat(':'); pairs.push([k.v, expr(0)]); } while (peek().t === ',' && next()); eat('}'); return { t: 'mhash', pairs }; };
  const bracket = (left) => {
    if (peek().t === 'num' || peek().t === ':') { let a = null, b = null; if (peek().t === 'num') a = next().v; if (peek().t === ':') { next(); if (peek().t === 'num') b = next().v; eat(']'); return { t: 'proj', l: { t: 'slice', l: left, a, b }, r: projRhs(10) }; } eat(']'); return { t: 'index', l: left, i: a }; }
    if (peek().t === '*') { next(); eat(']'); return { t: 'proj', l: left, r: projRhs(10) }; }
    return null;
  };
  function nud(tk) {
    switch (tk.t) {
      case 'id': if (peek().t === '(') { next(); const args = []; if (peek().t !== ')') { do { if (peek().t === '&') { next(); args.push({ t: 'ref', e: expr(0) }); } else args.push(expr(0)); } while (peek().t === ',' && next()); } eat(')'); return { t: 'fn', n: tk.v, args }; } return { t: 'field', n: tk.v };
      case 'lit': case 'num': return { t: 'lit', v: tk.v };
      case '@': return { t: 'cur' };
      case '*': return { t: 'vproj', l: { t: 'cur' }, r: projRhs(10) };
      case '[]': return { t: 'proj', l: { t: 'flat', l: { t: 'cur' } }, r: projRhs(10) };
      case '[?': { const c = expr(0); eat(']'); return { t: 'proj', l: { t: 'filter', l: { t: 'cur' }, c }, r: projRhs(10) }; }
      case '[': { const b = bracket({ t: 'cur' }); return b || mlist(); }
      case '{': return mhash();
      case '(': { const e = expr(0); eat(')'); return e; }
      case '!': return { t: 'not', e: expr(45) };
      default: throw new Error(`unexpected token ${tk.t}`);
    }
  }
  function led(tk, left) {
    switch (tk.t) {
      case '.': return { t: 'sub', l: left, r: dotRhs(40) };
      case '[': { const b = bracket(left); if (b) return b; throw new Error('invalid bracket expression'); }
      case '[]': return { t: 'proj', l: { t: 'flat', l: left }, r: projRhs(10) };
      case '[?': { const c = expr(0); eat(']'); return { t: 'proj', l: { t: 'filter', l: left, c }, r: projRhs(10) }; }
      case '|': return { t: 'pipe', l: left, r: expr(1) };
      case '||': return { t: 'or', l: left, r: expr(2) };
      case '&&': return { t: 'and', l: left, r: expr(3) };
      default: if (['==', '!=', '<', '<=', '>', '>='].includes(tk.t)) return { t: 'cmp', op: tk.t, l: left, r: expr(5) };
        throw new Error(`unexpected token ${tk.t}`);
    }
  }
  const ast = expr(0); if (peek().t !== 'eof') throw new Error(`unexpected token ${peek().t}`); return ast;
}
const truthy = v => !(v == null || v === false || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length));
const eqv = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const JMF = {
  length: a => a == null ? null : Array.isArray(a) || typeof a === 'string' ? a.length : Object.keys(a).length,
  keys: a => Object.keys(a || {}), values: a => Object.values(a || {}),
  contains: (a, b) => Array.isArray(a) ? a.some(x => eqv(x, b)) : typeof a === 'string' ? a.includes(b) : false,
  starts_with: (a, b) => typeof a === 'string' && a.startsWith(b), ends_with: (a, b) => typeof a === 'string' && a.endsWith(b),
  join: (s, a) => (a || []).join(s), to_string: a => typeof a === 'string' ? a : JSON.stringify(a), to_number: a => +a,
  sort: a => (a || []).slice().sort((x, y) => x < y ? -1 : x > y ? 1 : 0), reverse: a => (a || []).slice().reverse(),
  max: a => (a || []).length ? a.reduce((x, y) => y > x ? y : x) : null, min: a => (a || []).length ? a.reduce((x, y) => y < x ? y : x) : null,
  not_null: (...a) => a.find(x => x != null) || null, type: a => a == null ? 'null' : Array.isArray(a) ? 'array' : typeof a,
};
function jmEval(n, d) {
  switch (n.t) {
    case 'cur': return d;
    case 'lit': return n.v;
    case 'field': return d != null && typeof d === 'object' && !Array.isArray(d) && n.n in d ? d[n.n] : null;
    case 'sub': { const l = jmEval(n.l, d); return l == null ? null : jmEval(n.r, l); }
    case 'index': { const l = jmEval(n.l, d); if (!Array.isArray(l)) return null; const i = n.i < 0 ? l.length + n.i : n.i; return l[i] === undefined ? null : l[i]; }
    case 'slice': { const l = jmEval(n.l, d); return Array.isArray(l) ? l.slice(n.a == null ? 0 : n.a, n.b == null ? undefined : n.b) : null; }
    case 'flat': { const l = jmEval(n.l, d); if (!Array.isArray(l)) return null; return l.reduce((a, x) => a.concat(Array.isArray(x) ? x : [x]), []); }
    case 'filter': { const l = jmEval(n.l, d); if (!Array.isArray(l)) return null; return l.filter(x => truthy(jmEval(n.c, x))); }
    case 'proj': { const l = jmEval(n.l, d); if (!Array.isArray(l)) return null; return l.map(x => jmEval(n.r, x)).filter(x => x != null); }
    case 'vproj': { const l = jmEval(n.l, d); if (l == null || typeof l !== 'object' || Array.isArray(l)) return null; return Object.values(l).map(x => jmEval(n.r, x)).filter(x => x != null); }
    case 'pipe': return jmEval(n.r, jmEval(n.l, d));
    case 'or': { const l = jmEval(n.l, d); return truthy(l) ? l : jmEval(n.r, d); }
    case 'and': { const l = jmEval(n.l, d); return truthy(l) ? jmEval(n.r, d) : l; }
    case 'not': return !truthy(jmEval(n.e, d));
    case 'cmp': { const a = jmEval(n.l, d), b = jmEval(n.r, d); switch (n.op) { case '==': return eqv(a, b); case '!=': return !eqv(a, b); case '<': return a < b; case '<=': return a <= b; case '>': return a > b; default: return a >= b; } }
    case 'mlist': return d == null ? null : n.items.map(x => jmEval(x, d));
    case 'mhash': { if (d == null) return null; const o = {}; n.pairs.forEach(([k, e]) => { o[k] = jmEval(e, d); }); return o; }
    case 'fn': {
      if (n.n === 'sort_by' || n.n === 'max_by' || n.n === 'min_by') { const a = jmEval(n.args[0], d) || []; const e = n.args[1].t === 'ref' ? n.args[1].e : n.args[1]; const s = a.slice().sort((x, y) => { const u = jmEval(e, x), v = jmEval(e, y); return u < v ? -1 : u > v ? 1 : 0; }); return n.n === 'sort_by' ? s : n.n === 'max_by' ? s[s.length - 1] : s[0]; }
      const f = JMF[n.n]; if (!f) throw new Error(`Unknown function: ${n.n}()`); return f(...n.args.map(a => jmEval(a, d)));
    }
  }
  return null;
}
const jmes = (q, data) => jmEval(jmParse(q), data);

// ===================================================================== rendu des sorties (json / text / table / yaml / tsv)
const clean = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o, (k, v) => (k[0] === '_' ? undefined : v)));
function awsText(v) {
  if (v == null) return 'None';
  if (typeof v !== 'object') return String(v);
  if (Array.isArray(v)) { if (v.every(x => x == null || typeof x !== 'object')) return v.map(x => x == null ? 'None' : String(x)).join('\t'); return v.map(awsText).join('\n'); }
  const sc = Object.keys(v).filter(k => v[k] == null || typeof v[k] !== 'object'); const lines = [];
  if (sc.length) lines.push(sc.map(k => v[k] == null ? 'None' : String(v[k])).join('\t'));
  for (const k of Object.keys(v).filter(k => v[k] != null && typeof v[k] === 'object')) {
    const x = v[k]; const H = k.toUpperCase();
    if (Array.isArray(x)) for (const it of x) { if (it == null || typeof it !== 'object') lines.push(`${H}\t${it}`); else { const s2 = Object.keys(it).filter(z => it[z] == null || typeof it[z] !== 'object'); if (s2.length) lines.push(H + '\t' + s2.map(z => String(it[z])).join('\t')); for (const z of Object.keys(it).filter(z => it[z] != null && typeof it[z] === 'object')) { const t = awsText({ [z]: it[z] }); if (t) lines.push(t); } } }
    else { const t = awsText(x); if (t) lines.push(H + '\t' + t.replace(/\n/g, '\n' + H + '\t')); }
  }
  return lines.join('\n');
}
function awsTable(v, title) {
  const rows = []; const W = 76;
  const box = (t, lvl) => { const pre = '|'.repeat(lvl), inner = W - 2 * lvl; t = String(t); if (t.length > inner) t = t.slice(0, inner - 1) + '…'; const pad = Math.max(0, inner - t.length); return pre + ' '.repeat(Math.floor(pad / 2)) + t + ' '.repeat(Math.ceil(pad / 2)) + pre; };
  const sep = lvl => '|'.repeat(lvl - 1) + '+' + '-'.repeat(W - 2 * lvl) + '+' + '|'.repeat(lvl - 1);
  const flat = o => Object.keys(o).filter(k => o[k] == null || typeof o[k] !== 'object');
  function rec(o, lvl) {
    if (o == null) return;
    if (typeof o !== 'object') { rows.push(box(o, lvl)); return; }
    if (Array.isArray(o)) {
      if (o.every(x => x == null || typeof x !== 'object')) { rows.push(sep(lvl)); o.forEach(x => rows.push(box(x == null ? 'None' : x, lvl))); return; }
      if (o.every(x => Array.isArray(x))) { rows.push(sep(lvl)); o.forEach(x => rows.push(box(x.map(y => y == null ? 'None' : String(y)).join('  |  '), lvl))); return; }
      const cols = [...new Set(o.flatMap(x => x && typeof x === 'object' ? flat(x) : []))];
      if (cols.length) {
        const inner = W - 2 * lvl - (cols.length - 1); const cw = cols.map(c => Math.max(c.length, ...o.map(x => String(x && x[c] != null ? x[c] : '').length)) + 2);
        const tot = cw.reduce((a, b) => a + b, 0); const ww = cw.map(w => Math.max(4, Math.floor(w * Math.min(1, inner / tot))));
        const cell = (s, w) => { s = String(s); if (s.length > w - 1) s = s.slice(0, w - 2) + '…'; const p = w - s.length; return ' '.repeat(Math.floor(p / 2)) + s + ' '.repeat(Math.ceil(p / 2)); };
        rows.push(sep(lvl)); rows.push('|'.repeat(lvl) + cols.map((c, i) => cell(c, ww[i])).join('|') + '|'.repeat(lvl)); rows.push(sep(lvl));
        o.forEach(x => rows.push('|'.repeat(lvl) + cols.map((c, i) => cell(x && x[c] != null ? x[c] : '', ww[i])).join('|') + '|'.repeat(lvl)));
      }
      o.forEach(x => { if (x && typeof x === 'object') Object.keys(x).filter(k => x[k] != null && typeof x[k] === 'object' && (!Array.isArray(x[k]) || x[k].length)).forEach(k => { rows.push(sep(lvl + 1)); rows.push(box(k, lvl + 1)); rec(x[k], lvl + 1); }); });
      return;
    }
    const f = flat(o); if (f.length) { rows.push(sep(lvl)); f.forEach(k => rows.push(box(`${k}  ${o[k]}`, lvl))); }
    Object.keys(o).filter(k => o[k] != null && typeof o[k] === 'object' && (!Array.isArray(o[k]) || o[k].length)).forEach(k => { rows.push(sep(lvl + 1)); rows.push(box(k, lvl + 1)); rec(o[k], lvl + 1); });
  }
  rows.push('-'.repeat(W)); rows.push(box(title || '', 1)); rec(v, 1); rows.push('+' + '-'.repeat(W - 2) + '+');
  return rows.join('\n');
}
function yaml(v, ind) {
  ind = ind || ''; if (v == null) return 'null'; if (typeof v !== 'object') return typeof v === 'string' && /[:#{}[\],&*!|>'"%@`]|^\s|\s$|^-/.test(v) ? `'${v.replace(/'/g, "''")}'` : String(v);
  if (Array.isArray(v)) return v.length ? v.map(x => `${ind}- ${x && typeof x === 'object' ? yaml(x, ind + '  ').replace(/^\s+/, '') : yaml(x)}`).join('\n') : '[]';
  const ks = Object.keys(v); if (!ks.length) return '{}';
  return ks.map(k => { const x = v[k]; if (x && typeof x === 'object' && (Array.isArray(x) ? x.length : Object.keys(x).length)) return `${ind}${k}:\n${yaml(x, ind + '  ')}`; return `${ind}${k}: ${yaml(x)}`; }).join('\n');
}
function tbl(heads, rows) { const w = heads.map((h, i) => Math.max(h.length, ...rows.map(r => String(r[i] == null ? '' : r[i]).length))); return [heads.map((h, i) => h.padEnd(w[i])).join('  ').replace(/\s+$/, ''), w.map(x => '-'.repeat(x)).join('  ')].concat(rows.map(r => r.map((c, i) => String(c == null ? '' : c).padEnd(w[i])).join('  ').replace(/\s+$/, ''))).join('\n'); }
function azGenericTable(v) {
  const arr = v == null ? [] : Array.isArray(v) ? v : [v]; if (!arr.length) return '';
  if (arr.every(x => x == null || typeof x !== 'object')) return tbl(['Result'], arr.map(x => [x]));
  const cols = [...new Set(arr.flatMap(x => Object.keys(x || {}).filter(k => x[k] == null || typeof x[k] !== 'object')))].filter(k => !/^(id|etag|type|resourceGuid)$/.test(k));
  return tbl(cols.map(k => k[0].toUpperCase() + k.slice(1)), arr.map(x => cols.map(k => x[k] == null ? '' : String(x[k]))));
}
function render(S, res, fmt, query, title, azTable) {
  let v = clean(res);
  if (query) { try { v = jmes(query, v); } catch (e) { return S.cli === 'az' ? { out: `ERROR: argument --query: invalid jmespath_type value: '${query}'`, err: 2 } : { out: `\nBad value for --query ${query}: ${e.message}\n`, err: 252 }; } }
  if (v === undefined || (res === null && !query)) return { out: '' };
  if (!fmt || fmt === 'json' || fmt === 'jsonc') return { out: JSON.stringify(v, null, S.cli === 'az' ? 2 : 4) };
  if (fmt === 'text') return { out: awsText(v) };
  if (fmt === 'tsv') { if (v == null) return { out: '' }; if (typeof v !== 'object') return { out: String(v) }; const arr = Array.isArray(v) ? v : [v]; return { out: arr.map(x => x != null && typeof x === 'object' ? (Array.isArray(x) ? x : Object.values(x).filter(y => y == null || typeof y !== 'object')).map(y => y == null ? '' : String(y)).join('\t') : String(x)).join('\n') }; }
  if (fmt === 'yaml' || fmt === 'yamlc') return { out: yaml(v) };
  if (fmt === 'none') return { out: '' };
  if (fmt === 'table') return { out: S.cli === 'az' ? (azTable && !query ? azTable(v) : azGenericTable(v)) : awsTable(v, title) };
  return S.cli === 'az' ? { out: `ERROR: argument --output/-o: invalid choice: '${fmt}' (choose from 'json', 'jsonc', 'none', 'table', 'tsv', 'yaml', 'yamlc')`, err: 2 } : { out: `\naws: error: argument --output: Invalid choice, valid choices are:\n\njson                                     | text\ntable                                    | yaml\nyaml-stream                              | off\n`, err: 252 };
}

// ===================================================================== arguments AWS (syntaxe abrégée et JSON)
class ApiErr extends Error { constructor(code, msg) { super(msg); this.code = code; } }
class UseErr extends Error { constructor(msg, code) { super(msg); this.code = code || 252; } }
function splitTop(s, sep) { const out = []; let d = 0, cur = '', q = null; for (const ch of s) { if (q) { cur += ch; if (ch === q) q = null; continue; } if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; } if (ch === '[' || ch === '{') d++; if (ch === ']' || ch === '}') d--; if (ch === sep && d === 0) { out.push(cur); cur = ''; continue; } cur += ch; } out.push(cur); return out; }
function shorthand(s) {
  s = String(s).trim(); if (!s) return {};
  if (/^[[{]/.test(s)) { try { return JSON.parse(s); } catch (e) { if (s[0] === '{' && !/"/.test(s)) return shorthand(s.slice(1, -1)); if (s[0] === '[' && !/"/.test(s)) return splitTop(s.slice(1, -1), ',').map(x => /^\{/.test(x.trim()) ? shorthand(x.trim().slice(1, -1)) : x.trim()); throw new UseErr(`\nError parsing parameter: Invalid JSON: ${e.message}\nJSON received: ${s}`); } }
  const o = {}; let last = null;
  for (const part of splitTop(s, ',')) {
    const eq = part.indexOf('=');
    if (eq > 0 && /^[A-Za-z][\w.:-]*$/.test(part.slice(0, eq).trim())) {
      const k = part.slice(0, eq).trim(); let v = part.slice(eq + 1).trim();
      if (v.startsWith('[') && v.endsWith(']')) { const inner = v.slice(1, -1); v = inner.trim() ? splitTop(inner, ',').map(x => { x = x.trim(); return x.startsWith('{') ? shorthand(x.slice(1, -1)) : x.replace(/^["']|["']$/g, ''); }) : []; }
      else if (v.startsWith('{') && v.endsWith('}')) v = shorthand(v.slice(1, -1));
      else v = v.replace(/^["']|["']$/g, '');
      o[k] = v; last = k;
    } else if (last) { o[last] = [].concat(o[last], part.trim()); }
    else throw new UseErr(`\nError parsing parameter: Expected: '=', received: 'EOF' for input:\n${s}\n${' '.repeat(s.length)}^`);
  }
  return o;
}
const asBool = v => v === true || /^(true|1|yes)$/i.test(String(v));
const GLOBAL = ['output', 'query', 'region', 'profile', 'no-cli-pager', 'debug', 'no-paginate', 'endpoint-url', 'color', 'cli-read-timeout', 'no-verify-ssl', 'cli-binary-format'];
function parseAws(args) {
  const g = { _: [] }; const a = {}; let i = 0;
  while (i < args.length) {
    const t = args[i];
    if (/^--[a-z]/.test(t)) {
      let k = t.slice(2), v; const eq = k.indexOf('=');
      if (eq > 0) { v = k.slice(eq + 1); k = k.slice(0, eq); i++; }
      else { const vals = []; i++; while (i < args.length && !/^--[a-z]/.test(args[i])) vals.push(args[i++]); v = vals.length === 0 ? true : vals.length === 1 ? vals[0] : vals; }
      if (GLOBAL.includes(k)) g[k] = v; else a[k] = v;
    } else { g._.push(t); i++; }
  }
  return { g, a };
}
const list = v => v == null || v === true ? [] : (Array.isArray(v) ? v : [v]).flatMap(x => typeof x === 'string' && !/^[[{]/.test(x) && !x.includes('=') ? x.split(/[\s,]+/).filter(Boolean) : [x]);
function filtersOf(v) {
  if (v == null || v === true) return [];
  const out = [];
  for (const x of (Array.isArray(v) ? v : [v])) { const o = typeof x === 'object' ? x : shorthand(x); for (const y of (Array.isArray(o) ? o : [o])) out.push({ n: y.Name, v: [].concat(y.Values) }); }
  return out;
}
const globm = (p, s) => new RegExp('^' + String(p).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$').test(String(s));
function matchF(o, f, map) {
  return f.every(({ n, v }) => {
    if (!n) return true;
    if (/^tag:/.test(n)) return v.some(x => globm(x, tag(o, n.slice(4))));
    if (n === 'tag-key') return (o.Tags || []).some(t => v.includes(t.Key));
    const g = map[n]; if (!g) throw new ApiErr('InvalidParameterValue', `The filter '${n}' is invalid`);
    return [].concat(g(o)).some(x => v.some(y => globm(y, String(x))));
  });
}
const USAGE = '\nusage: aws [options] <command> <subcommand> [<subcommand> ...] [parameters]\nTo see help text, you can run:\n\n  aws help\n  aws <command> help\n  aws <command> <subcommand> help\n';
const req = (a, ...ks) => { const miss = ks.filter(k => a[k] == null || a[k] === true); if (miss.length) throw new UseErr(`${USAGE}\naws: error: the following arguments are required: ${miss.map(k => '--' + k).join(', ')}\n`); };
const notFound = (code, msg) => { throw new ApiErr(code, msg); };
const tagsOf = (a, type) => A.tags(list(a['tag-specifications']).map(x => typeof x === 'string' ? shorthand(x) : x).flat(), type);
const camel = s => s.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join('');

// ===================================================================== EC2 : VPC, sous-réseaux, routage, passerelles
const EC2 = {};
const getVpc = (L, id) => { const v = A.byId(L, id); if (!v || !/^vpc-/.test(id)) notFound('InvalidVpcID.NotFound', `The vpc ID '${id}' does not exist`); return v; };
const getSub = (L, id) => { const v = A.byId(L, id); if (!v || !/^subnet-/.test(id)) notFound('InvalidSubnetID.NotFound', `The subnet ID '${id}' does not exist`); return v; };
const getRtb = (L, id) => { const v = A.byId(L, id); if (!v || !/^rtb-/.test(id)) notFound('InvalidRouteTableID.NotFound', `The routeTable ID '${id}' does not exist`); return v; };
const getTgw = (L, id) => { const v = A.byId(L, id); if (!v || !/^tgw-0/.test(id)) notFound('InvalidTransitGatewayID.NotFound', `Transit Gateway ${id} was deleted or does not exist.`); return v; };
const getTatt = (L, id) => { const v = A.byId(L, id); if (!v || !/^tgw-attach-/.test(String(id))) notFound('InvalidTransitGatewayAttachmentID.NotFound', `Transit Gateway Attachment ${id} was deleted or does not exist.`); return v; };
const getTrtb = (L, id) => { const v = A.byId(L, id); if (!v || !/^tgw-rtb-/.test(String(id))) notFound('InvalidRouteTableID.NotFound', `Transit Gateway Route Table ${id} was deleted or does not exist.`); return v; };
function pick(L, arr, a, idsKey, idField, fmap, nfCode, nfMsg) {
  let r = arr; const want = list(a[idsKey]);
  if (want.length) r = want.map(id => { const x = arr.find(o => o[idField] === id); if (!x) notFound(nfCode, nfMsg(id)); return x; });
  const f = filtersOf(a.filters || a.filter); if (f.length) r = r.filter(o => matchF(o, f, fmap));
  return r;
}
EC2['describe-vpcs'] = (S, a) => ({ Vpcs: pick(S.L, S.L.aws.vpcs, a, 'vpc-ids', 'VpcId', { 'vpc-id': o => o.VpcId, cidr: o => o.CidrBlock, 'cidr-block-association.cidr-block': o => o.CidrBlockAssociationSet.map(c => c.CidrBlock), state: o => o.State, 'is-default': o => o.IsDefault }, 'InvalidVpcID.NotFound', id => `The vpc ID '${id}' does not exist`) });
EC2['create-vpc'] = (S, a) => {
  const L = S.L; if (a['ipv4-ipam-pool-id']) throw new ApiErr('InvalidParameterValue', 'IPAM n\'est pas activé sur ce compte de laboratoire : fournis --cidr-block.');
  req(a, 'cidr-block'); const c = pc(a['cidr-block']); if (!c || c.host) throw new ApiErr('InvalidParameterValue', `Value (${a['cidr-block']}) for parameter cidrBlock is invalid. This is not a valid CIDR block.`);
  if (c.len < 16 || c.len > 28) throw new ApiErr('InvalidVpc.Range', `The CIDR '${a['cidr-block']}' is invalid.`);
  const v = A.mkVpc(L, c.s, tagsOf(a, 'vpc')); v.State = 'pending'; CN.pend(L, v, 'State', 'available', 1);
  return { Vpc: v };
};
EC2['delete-vpc'] = (S, a) => { req(a, 'vpc-id'); const L = S.L; const v = getVpc(L, a['vpc-id']); if (L.aws.subnets.some(s => s.VpcId === v.VpcId) || L.aws.igws.some(g => g.Attachments.some(x => x.VpcId === v.VpcId))) throw new ApiErr('DependencyViolation', `The vpc '${v.VpcId}' has dependencies and cannot be deleted.`); L.aws.vpcs = L.aws.vpcs.filter(x => x !== v); L.aws.rtbs = L.aws.rtbs.filter(r => r.VpcId !== v.VpcId); L.aws.sgs = L.aws.sgs.filter(g => g.VpcId !== v.VpcId); return null; };
EC2['modify-vpc-attribute'] = (S, a) => {
  req(a, 'vpc-id'); const v = getVpc(S.L, a['vpc-id']);
  const val = x => { if (x === true) return true; const o = typeof x === 'string' && /^\s*\{/.test(x) ? JSON.parse(x) : shorthand(String(x)); return asBool(o.Value); };
  if (a['enable-dns-hostnames'] != null) v._dns.host = val(a['enable-dns-hostnames']);
  else if (a['no-enable-dns-hostnames']) v._dns.host = false;
  else if (a['enable-dns-support'] != null) v._dns.sup = val(a['enable-dns-support']);
  else throw new ApiErr('InvalidParameterCombination', 'No attributes specified.');
  return null;
};
EC2['describe-vpc-attribute'] = (S, a) => { req(a, 'vpc-id', 'attribute'); const v = getVpc(S.L, a['vpc-id']); if (a.attribute === 'enableDnsHostnames') return { VpcId: v.VpcId, EnableDnsHostnames: { Value: v._dns.host } }; if (a.attribute === 'enableDnsSupport') return { VpcId: v.VpcId, EnableDnsSupport: { Value: v._dns.sup } }; throw new UseErr(`\naws: error: argument --attribute: Invalid choice, valid choices are:\n\nenableDnsSupport                         | enableDnsHostnames\nenableNetworkAddressUsageMetrics\n`); };
EC2['create-subnet'] = (S, a) => {
  const L = S.L; req(a, 'vpc-id'); const v = getVpc(L, a['vpc-id']); req(a, 'cidr-block'); const c = pc(a['cidr-block']);
  if (!c || c.host) throw new ApiErr('InvalidParameterValue', `Value (${a['cidr-block']}) for parameter cidrBlock is invalid. This is not a valid CIDR block.`);
  if (!v.CidrBlockAssociationSet.some(x => within(c.s, x.CidrBlock)) || c.len < 16 || c.len > 28) throw new ApiErr('InvalidSubnet.Range', `The CIDR '${a['cidr-block']}' is invalid.`);
  if (L.aws.subnets.some(s => s.VpcId === v.VpcId && ovl(s.CidrBlock, c.s))) throw new ApiErr('InvalidSubnet.Conflict', `The CIDR '${c.s}' conflicts with another subnet`);
  const az = a['availability-zone'] || CN.AZS[L.aws.subnets.filter(s => s.VpcId === v.VpcId).length % 3];
  if (!CN.AZS.includes(az)) throw new ApiErr('InvalidParameterValue', `Value (${az}) for parameter availabilityZone is invalid. Subnets can currently only be created in the following availability zones: eu-west-3a, eu-west-3b, eu-west-3c.`);
  return { Subnet: A.mkSubnet(L, v, c.s, az, tagsOf(a, 'subnet')) };
};
EC2['describe-subnets'] = (S, a) => ({ Subnets: pick(S.L, S.L.aws.subnets, a, 'subnet-ids', 'SubnetId', { 'vpc-id': o => o.VpcId, 'availability-zone': o => o.AvailabilityZone, 'cidr-block': o => o.CidrBlock, 'subnet-id': o => o.SubnetId, state: o => o.State }, 'InvalidSubnetID.NotFound', id => `The subnet ID '${id}' does not exist`) });
EC2['modify-subnet-attribute'] = (S, a) => { req(a, 'subnet-id'); const s = getSub(S.L, a['subnet-id']); if (a['map-public-ip-on-launch']) s.MapPublicIpOnLaunch = true; else if (a['no-map-public-ip-on-launch']) s.MapPublicIpOnLaunch = false; else throw new ApiErr('InvalidParameterCombination', 'No attributes specified.'); return null; };
EC2['create-internet-gateway'] = (S, a) => { const L = S.L; const g = { Attachments: [], InternetGatewayId: nid(L, 'igw'), OwnerId: CN.ACCT, Tags: tagsOf(a, 'internet-gateway') }; L.aws.igws.push(g); return { InternetGateway: g }; };
EC2['attach-internet-gateway'] = (S, a) => {
  const L = S.L; req(a, 'internet-gateway-id', 'vpc-id'); const g = A.byId(L, a['internet-gateway-id']); if (!g || !/^igw-/.test(a['internet-gateway-id'])) notFound('InvalidInternetGatewayID.NotFound', `The internetGateway ID '${a['internet-gateway-id']}' does not exist`);
  const v = getVpc(L, a['vpc-id']); if (g.Attachments.length) throw new ApiErr('Resource.AlreadyAssociated', `resource ${g.InternetGatewayId} is already attached to network ${g.Attachments[0].VpcId}`);
  if (L.aws.igws.some(x => x.Attachments.some(y => y.VpcId === v.VpcId))) throw new ApiErr('Resource.AlreadyAssociated', `resource ${v.VpcId} is already attached to an internet gateway`);
  g.Attachments.push({ State: 'available', VpcId: v.VpcId }); return null;
};
EC2['detach-internet-gateway'] = (S, a) => { req(a, 'internet-gateway-id', 'vpc-id'); const g = A.byId(S.L, a['internet-gateway-id']); if (!g) notFound('InvalidInternetGatewayID.NotFound', `The internetGateway ID '${a['internet-gateway-id']}' does not exist`); g.Attachments = g.Attachments.filter(x => x.VpcId !== a['vpc-id']); return null; };
EC2['describe-internet-gateways'] = (S, a) => ({ InternetGateways: pick(S.L, S.L.aws.igws, a, 'internet-gateway-ids', 'InternetGatewayId', { 'attachment.vpc-id': o => o.Attachments.map(x => x.VpcId), 'internet-gateway-id': o => o.InternetGatewayId, 'attachment.state': o => o.Attachments.map(x => x.State) }, 'InvalidInternetGatewayID.NotFound', id => `The internetGateway ID '${id}' does not exist`) });
EC2['allocate-address'] = (S, a) => {
  const L = S.L; const n = L.aws.eips.length; const ip = `13.38.${(hash('eip' + n) % 200) + 20}.${(hash('eipb' + n) % 240) + 10}`;
  const e = { PublicIp: ip, AllocationId: nid(L, 'eipalloc'), PublicIpv4Pool: 'amazon', NetworkBorderGroup: CN.REGION, Domain: 'vpc', Tags: tagsOf(a, 'elastic-ip') }; L.aws.eips.push(e);
  return { PublicIp: e.PublicIp, AllocationId: e.AllocationId, PublicIpv4Pool: 'amazon', NetworkBorderGroup: CN.REGION, Domain: 'vpc' };
};
EC2['describe-addresses'] = (S, a) => ({ Addresses: pick(S.L, S.L.aws.eips, a, 'allocation-ids', 'AllocationId', { 'allocation-id': o => o.AllocationId, 'public-ip': o => o.PublicIp, domain: o => o.Domain }, 'InvalidAllocationID.NotFound', id => `The allocation ID '${id}' does not exist`) });
EC2['create-nat-gateway'] = (S, a) => {
  const L = S.L; req(a, 'subnet-id'); const s = getSub(L, a['subnet-id']); const priv = a['connectivity-type'] === 'private';
  if (!priv) req(a, 'allocation-id');
  const e = priv ? null : L.aws.eips.find(x => x.AllocationId === a['allocation-id']); if (!priv && !e) notFound('InvalidAllocationID.NotFound', `The allocation ID '${a['allocation-id']}' does not exist`);
  if (e && e.AssociationId) throw new ApiErr('Resource.AlreadyAssociated', `Elastic IP address [${a['allocation-id']}] is already associated`);
  const c = pc(s.CidrBlock); const pip = n2ip(c.n + 100 + L.aws.nats.length * 7);
  const g = { CreateTime: iso(L), NatGatewayAddresses: [{ AllocationId: e ? e.AllocationId : undefined, NetworkInterfaceId: nid(L, 'eni'), PrivateIp: pip, PublicIp: e ? e.PublicIp : undefined, AssociationId: e ? nid(L, 'eipassoc') : undefined, IsPrimary: true, Status: 'succeeded' }], NatGatewayId: 'nat-0' + hex('nat' + L.seq, 16), State: 'pending', SubnetId: s.SubnetId, VpcId: s.VpcId, Tags: tagsOf(a, 'natgateway'), ConnectivityType: priv ? 'private' : 'public' };
  if (e) e.AssociationId = g.NatGatewayAddresses[0].AssociationId; CN.pend(L, g, 'State', 'available', 2); L.aws.nats.push(g);
  return { ClientToken: CN.uuid(L), NatGateway: g };
};
EC2['describe-nat-gateways'] = (S, a) => ({ NatGateways: pick(S.L, S.L.aws.nats, a, 'nat-gateway-ids', 'NatGatewayId', { 'vpc-id': o => o.VpcId, 'subnet-id': o => o.SubnetId, state: o => o.State, 'nat-gateway-id': o => o.NatGatewayId }, 'NatGatewayNotFound', id => `NAT gateway ${id} was not found`) });
EC2['delete-nat-gateway'] = (S, a) => { req(a, 'nat-gateway-id'); const g = A.byId(S.L, a['nat-gateway-id']); if (!g) notFound('NatGatewayNotFound', `The Nat Gateway ${a['nat-gateway-id']} was not found`); g.State = 'deleting'; CN.pend(S.L, g, 'State', 'deleted', 1); const e = S.L.aws.eips.find(x => x.AssociationId === g.NatGatewayAddresses[0].AssociationId); if (e) delete e.AssociationId; return { NatGatewayId: g.NatGatewayId }; };
EC2['create-route-table'] = (S, a) => { const L = S.L; req(a, 'vpc-id'); const v = getVpc(L, a['vpc-id']); const rt = { Associations: [], PropagatingVgws: [], RouteTableId: nid(L, 'rtb'), Routes: [{ DestinationCidrBlock: v.CidrBlock, GatewayId: 'local', Origin: 'CreateRouteTable', State: 'active' }], Tags: tagsOf(a, 'route-table'), VpcId: v.VpcId, OwnerId: CN.ACCT }; L.aws.rtbs.push(rt); return { RouteTable: rt, ClientToken: CN.uuid(L) }; };
EC2['describe-route-tables'] = (S, a) => ({ RouteTables: pick(S.L, S.L.aws.rtbs, a, 'route-table-ids', 'RouteTableId', { 'vpc-id': o => o.VpcId, 'route-table-id': o => o.RouteTableId, 'association.subnet-id': o => o.Associations.map(x => x.SubnetId).filter(Boolean), 'association.main': o => o.Associations.some(x => x.Main) ? 'true' : 'false', 'route.state': o => A.routesOf(S.L, o).map(r => r.State), 'route.destination-cidr-block': o => o.Routes.map(r => r.DestinationCidrBlock).filter(Boolean), 'route.transit-gateway-id': o => o.Routes.map(r => r.TransitGatewayId).filter(Boolean) }, 'InvalidRouteTableID.NotFound', id => `The routeTable ID '${id}' does not exist`).map(r => Object.assign({}, r, { Routes: A.routesOf(S.L, r) })) });
EC2['associate-route-table'] = (S, a) => {
  const L = S.L; req(a, 'route-table-id'); const rt = getRtb(L, a['route-table-id']);
  if (a['gateway-id']) throw new ApiErr('InvalidParameterValue', 'Les associations de passerelle (routage d\'entrée) ne sont pas utilisées dans ce laboratoire.');
  req(a, 'subnet-id'); const s = getSub(L, a['subnet-id']); if (s.VpcId !== rt.VpcId) throw new ApiErr('InvalidParameterValue', `Route table ${rt.RouteTableId} and subnet ${s.SubnetId} belong to different networks`);
  if (L.aws.rtbs.some(r => r.Associations.some(x => x.SubnetId === s.SubnetId))) throw new ApiErr('Resource.AlreadyAssociated', `the specified association for route table ${rt.RouteTableId} conflicts with an existing association`);
  const as = { Main: false, RouteTableAssociationId: nid(L, 'rtbassoc'), RouteTableId: rt.RouteTableId, SubnetId: s.SubnetId, AssociationState: { State: 'associated' } }; rt.Associations.push(as);
  return { AssociationId: as.RouteTableAssociationId, AssociationState: { State: 'associated' } };
};
EC2['disassociate-route-table'] = (S, a) => { req(a, 'association-id'); const rt = S.L.aws.rtbs.find(r => r.Associations.some(x => x.RouteTableAssociationId === a['association-id'])); if (!rt) notFound('InvalidAssociationID.NotFound', `The association ID '${a['association-id']}' does not exist`); const as = rt.Associations.find(x => x.RouteTableAssociationId === a['association-id']); if (as.Main) throw new ApiErr('InvalidParameterValue', 'cannot disassociate the main route table association ' + as.RouteTableAssociationId); rt.Associations = rt.Associations.filter(x => x !== as); return null; };
EC2['replace-route-table-association'] = (S, a) => { req(a, 'association-id', 'route-table-id'); const L = S.L; const nrt = getRtb(L, a['route-table-id']); const rt = L.aws.rtbs.find(r => r.Associations.some(x => x.RouteTableAssociationId === a['association-id'])); if (!rt) notFound('InvalidAssociationID.NotFound', `The association ID '${a['association-id']}' does not exist`); const as = rt.Associations.find(x => x.RouteTableAssociationId === a['association-id']); rt.Associations = rt.Associations.filter(x => x !== as); const na = Object.assign({}, as, { RouteTableAssociationId: nid(L, 'rtbassoc'), RouteTableId: nrt.RouteTableId }); nrt.Associations.push(na); return { NewAssociationId: na.RouteTableAssociationId, AssociationState: { State: 'associated' } }; };
function routeTarget(L, rt, a) {
  const keys = ['gateway-id', 'nat-gateway-id', 'transit-gateway-id', 'vpc-peering-connection-id', 'network-interface-id', 'instance-id', 'vpc-endpoint-id', 'egress-only-internet-gateway-id', 'local-gateway-id', 'carrier-gateway-id', 'core-network-arn'].filter(k => a[k] != null);
  if (keys.length !== 1) throw new ApiErr(keys.length ? 'InvalidParameterCombination' : 'MissingParameter', keys.length ? 'Only one of the target parameters may be specified' : 'The request must contain exactly one of gatewayId, natGatewayId, networkInterfaceId, vpcPeeringConnectionId, egressOnlyInternetGatewayId, transitGatewayId, localGatewayId, carrierGatewayId or coreNetworkArn');
  const k = keys[0], v = a[k]; const t = {};
  if (k === 'gateway-id') { const g = A.byId(L, v); if (!/^igw-/.test(v) || !g) notFound('InvalidGatewayID.NotFound', `The gateway ID '${v}' does not exist`); if (!g.Attachments.some(x => x.VpcId === rt.VpcId)) throw new ApiErr('InvalidParameterValue', `route table ${rt.RouteTableId} and network gateway ${v} belong to different networks`); t.GatewayId = v; }
  else if (k === 'nat-gateway-id') { const g = A.byId(L, v); if (!g) notFound('InvalidNatGatewayID.NotFound', `The natGateway ID '${v}' does not exist`); if (g.VpcId !== rt.VpcId) throw new ApiErr('InvalidParameterValue', `route table ${rt.RouteTableId} and network gateway ${v} belong to different networks`); t.NatGatewayId = v; }
  else if (k === 'transit-gateway-id') { getTgw(L, v); t.TransitGatewayId = v; }
  else if (k === 'vpc-peering-connection-id') { const p = A.byId(L, v); if (!p || ['failed', 'deleted', 'rejected', 'expired'].includes(p.Status.Code)) notFound('InvalidVpcPeeringConnectionID.NotFound', `The vpcPeeringConnection ID '${v}' does not exist`); if (p.RequesterVpcInfo.VpcId !== rt.VpcId && p.AccepterVpcInfo.VpcId !== rt.VpcId) throw new ApiErr('InvalidParameterValue', `route table ${rt.RouteTableId} and peering connection ${v} belong to different networks`); t.VpcPeeringConnectionId = v; }
  else throw new ApiErr('InvalidParameterValue', `Le paramètre --${k} n'est pas utilisé dans ce laboratoire.`);
  return t;
}
EC2['create-route'] = (S, a) => {
  const L = S.L; req(a, 'route-table-id'); const rt = getRtb(L, a['route-table-id']);
  if (a['destination-prefix-list-id']) throw new ApiErr('InvalidParameterValue', 'Les listes de préfixes gérées ne sont pas utilisées comme destination dans ce laboratoire.');
  req(a, 'destination-cidr-block'); const c = pc(a['destination-cidr-block']); if (!c || c.host) throw new ApiErr('InvalidParameterValue', `Value (${a['destination-cidr-block']}) for parameter destinationCidrBlock is invalid. This is not a valid CIDR block.`);
  if (rt.Routes.some(r => r.DestinationCidrBlock === c.s)) throw new ApiErr('RouteAlreadyExists', `The route identified by ${c.s} already exists.`);
  rt.Routes.push(Object.assign({ DestinationCidrBlock: c.s }, routeTarget(L, rt, a), { Origin: 'CreateRoute', State: 'active' })); return { Return: true };
};
EC2['replace-route'] = (S, a) => { const L = S.L; req(a, 'route-table-id', 'destination-cidr-block'); const rt = getRtb(L, a['route-table-id']); const c = pc(a['destination-cidr-block']); const i = rt.Routes.findIndex(r => r.DestinationCidrBlock === (c && c.s)); if (i < 0 || rt.Routes[i].GatewayId === 'local') notFound('InvalidRoute.NotFound', `There is no route defined for '${a['destination-cidr-block']}' in the route table. Use CreateRoute instead.`); rt.Routes[i] = Object.assign({ DestinationCidrBlock: c.s }, routeTarget(L, rt, a), { Origin: 'CreateRoute', State: 'active' }); return null; };
EC2['delete-route'] = (S, a) => { req(a, 'route-table-id', 'destination-cidr-block'); const rt = getRtb(S.L, a['route-table-id']); const c = pc(a['destination-cidr-block']); const r = rt.Routes.find(x => x.DestinationCidrBlock === (c && c.s)); if (!r) notFound('InvalidRoute.NotFound', `no route with destination-cidr-block ${a['destination-cidr-block']} in route table ${rt.RouteTableId}`); if (r.GatewayId === 'local') throw new ApiErr('InvalidParameterValue', `cannot remove local route ${r.DestinationCidrBlock} in route table ${rt.RouteTableId}`); rt.Routes = rt.Routes.filter(x => x !== r); return null; };
const PL = { s3: 'pl-23ad404a', dynamodb: 'pl-abb451c2' };
EC2['describe-prefix-lists'] = () => ({ PrefixLists: [{ PrefixListId: PL.s3, PrefixListName: 'com.amazonaws.eu-west-3.s3', Cidrs: ['52.95.154.0/23', '52.95.156.0/24', '3.5.224.0/22'] }, { PrefixListId: PL.dynamodb, PrefixListName: 'com.amazonaws.eu-west-3.dynamodb', Cidrs: ['35.181.128.0/24', '52.94.18.0/24'] }] });
EC2['create-vpc-endpoint'] = (S, a) => {
  const L = S.L; req(a, 'vpc-id', 'service-name'); const v = getVpc(L, a['vpc-id']); const svc = a['service-name']; const m = /^com\.amazonaws\.eu-west-3\.(s3|dynamodb)$/.exec(svc);
  if ((a['vpc-endpoint-type'] || 'Gateway') !== 'Gateway') throw new ApiErr('InvalidParameter', 'Les points de terminaison d\'interface (PrivateLink) sont présentés dans le cours mais pas simulés : utilise un point de terminaison de passerelle (S3 ou DynamoDB).');
  if (!m) throw new ApiErr('InvalidServiceName', `The Vpc Endpoint Service '${svc}' does not exist`);
  const rts = list(a['route-table-ids']).map(id => getRtb(L, id)); rts.forEach(r => { if (r.VpcId !== v.VpcId) throw new ApiErr('InvalidParameter', `Route table ${r.RouteTableId} does not belong to ${v.VpcId}`); });
  if (L.aws.vpce.some(e => e.VpcId === v.VpcId && e.ServiceName === svc && e.RouteTableIds.some(r => rts.some(x => x.RouteTableId === r)))) throw new ApiErr('RouteAlreadyExists', `route table ${rts[0].RouteTableId} already has a route with destination-prefix-list-id ${PL[m[1]]}`);
  const e = { VpcEndpointId: nid(L, 'vpce'), VpcEndpointType: 'Gateway', VpcId: v.VpcId, ServiceName: svc, State: 'available', PolicyDocument: '{"Version":"2008-10-17","Statement":[{"Effect":"Allow","Principal":"*","Action":"*","Resource":"*"}]}', RouteTableIds: rts.map(r => r.RouteTableId), SubnetIds: [], Groups: [], PrivateDnsEnabled: false, RequesterManaged: false, NetworkInterfaceIds: [], DnsEntries: [], CreationTimestamp: iso(L), Tags: tagsOf(a, 'vpc-endpoint'), OwnerId: CN.ACCT };
  L.aws.vpce.push(e); rts.forEach(r => r.Routes.push({ DestinationPrefixListId: PL[m[1]], GatewayId: e.VpcEndpointId, Origin: 'CreateRoute', State: 'active' }));
  return { VpcEndpoint: e };
};
EC2['describe-vpc-endpoints'] = (S, a) => ({ VpcEndpoints: pick(S.L, S.L.aws.vpce, a, 'vpc-endpoint-ids', 'VpcEndpointId', { 'vpc-id': o => o.VpcId, 'service-name': o => o.ServiceName, 'vpc-endpoint-type': o => o.VpcEndpointType }, 'InvalidVpcEndpointId.NotFound', id => `The Vpc Endpoint Id '${id}' does not exist`) });
EC2['describe-availability-zones'] = () => ({ AvailabilityZones: CN.AZS.map(z => ({ State: 'available', OptInStatus: 'opt-in-not-required', Messages: [], RegionName: CN.REGION, ZoneName: z, ZoneId: CN.AZID[z], GroupName: CN.REGION, NetworkBorderGroup: CN.REGION, ZoneType: 'availability-zone' })) });
EC2['run-instances'] = (S, a) => {
  const L = S.L; req(a, 'image-id'); req(a, 'subnet-id'); const s = getSub(L, a['subnet-id']); const img = String(a['image-id']);
  if (!/^ami-[0-9a-f]{8,17}$/.test(img) && !/^resolve:ssm:\/aws\/service\/ami-amazon-linux-latest\//.test(img)) throw new ApiErr('InvalidAMIID.Malformed', `Invalid id: "${img}" (expecting "ami-...")`);
  const ty = a['instance-type'] || 'm1.small'; if (!/^[a-z][a-z0-9-]*\.[a-z0-9]+$/.test(ty)) throw new ApiErr('InvalidParameterValue', `Invalid value '${ty}' for InstanceType.`);
  const c = pc(s.CidrBlock); let ip = a['private-ip-address'];
  if (ip) { if (!inC(ip, c)) throw new ApiErr('InvalidParameterValue', `Address ${ip} does not fall within the subnet's address range`); const off = ip2n(ip) - c.n; if (off < 4 || off === Math.pow(2, 32 - c.len) - 1) throw new ApiErr('InvalidParameterValue', `Address ${ip} is in subnet's reserved address range`); if (CN.hosts(L).some(h => h.ip === ip)) throw new ApiErr('InvalidIPAddress.InUse', `Address ${ip} is in use.`); }
  else ip = n2ip(c.n + 10 + L.aws.insts.length);
  const sgs = list(a['security-group-ids']); const sgIds = sgs.length ? sgs : [A.sgDefault(L, s.VpcId).GroupId];
  sgIds.forEach(g => { const x = L.aws.sgs.find(y => y.GroupId === g); if (!x) notFound('InvalidGroup.NotFound', `The security group '${g}' does not exist in VPC '${s.VpcId}'`); if (x.VpcId !== s.VpcId) throw new ApiErr('InvalidParameter', `Security group ${g} and subnet ${s.SubnetId} belong to different networks.`); });
  const tg = tagsOf(a, 'instance'); const nm = (tg.find(t => t.Key === 'Name') || {}).Value || '';
  const pub = s.MapPublicIpOnLaunch || a['associate-public-ip-address'] === true ? `15.237.${hash(ip) % 250}.${hash(ip + 'x') % 250}` : null;
  const i = A.mkInst(L, s, ip, nm, sgIds, pub); i.Tags = tg; i.InstanceType = ty; i.ImageId = /^ami-/.test(img) ? img : 'ami-0f3a1c9d2b7e65a40'; i.State = { Code: 0, Name: 'pending' }; CN.pend(L, i, 'State', { Code: 16, Name: 'running' }, 1);
  return { Groups: [], Instances: [i], OwnerId: CN.ACCT, ReservationId: 'r-0' + hex('r' + i.InstanceId, 16) };
};
EC2['describe-instances'] = (S, a) => ({ Reservations: pick(S.L, S.L.aws.insts, a, 'instance-ids', 'InstanceId', { 'vpc-id': o => o.VpcId, 'subnet-id': o => o.SubnetId, 'private-ip-address': o => o.PrivateIpAddress, 'instance-state-name': o => o.State.Name, 'instance-id': o => o.InstanceId }, 'InvalidInstanceID.NotFound', id => `The instance ID '${id}' does not exist`).map(i => ({ Groups: [], Instances: [i], OwnerId: CN.ACCT, ReservationId: 'r-0' + hex('r' + i.InstanceId, 16) })) });
EC2['create-tags'] = (S, a) => {
  req(a, 'resources', 'tags'); const tg = list(a.tags).map(x => typeof x === 'string' ? shorthand(x) : x).flat();
  for (const id of list(a.resources)) { const o = A.byId(S.L, id); if (!o) notFound('InvalidID', `The ID '${id}' is not valid`); o.Tags = o.Tags || []; for (const t of tg) { const e = o.Tags.find(x => x.Key === t.Key); if (e) e.Value = String(t.Value); else o.Tags.push({ Key: String(t.Key), Value: String(t.Value == null ? '' : t.Value) }); } }
  return null;
};
EC2['create-security-group'] = (S, a) => { const L = S.L; req(a, 'group-name', 'description', 'vpc-id'); const v = getVpc(L, a['vpc-id']); if (L.aws.sgs.some(g => g.VpcId === v.VpcId && g.GroupName === a['group-name'])) throw new ApiErr('InvalidGroup.Duplicate', `The security group '${a['group-name']}' already exists for VPC '${v.VpcId}'`); const g = A.mkSg(L, v, a['group-name'], a.description, []); const tg = tagsOf(a, 'security-group'); if (tg.length) g.Tags = tg; return { GroupId: g.GroupId, SecurityGroupArn: `arn:aws:ec2:${CN.REGION}:${CN.ACCT}:security-group/${g.GroupId}` }; };
function sgPerms(a) {
  if (a['ip-permissions']) { const raw = list(a['ip-permissions']).map(x => typeof x === 'string' ? shorthand(x) : x).flat(); return raw.map(p => ({ IpProtocol: String(p.IpProtocol), FromPort: p.FromPort != null ? +p.FromPort : undefined, ToPort: p.ToPort != null ? +p.ToPort : undefined, IpRanges: [].concat(p.IpRanges || []).map(r => typeof r === 'object' ? { CidrIp: r.CidrIp } : { CidrIp: r }), UserIdGroupPairs: [].concat(p.UserIdGroupPairs || []) })); }
  req(a, 'protocol'); const p = { all: '-1', '-1': '-1', tcp: 'tcp', udp: 'udp', icmp: 'icmp', '6': 'tcp', '17': 'udp', '1': 'icmp' }[String(a.protocol).toLowerCase()]; if (!p) throw new ApiErr('InvalidParameterValue', `Invalid value '${a.protocol}' for IP protocol. Unknown protocol.`);
  let from, to; if (p === 'tcp' || p === 'udp') { req(a, 'port'); const m = /^(\d+)(?:-(\d+))?$/.exec(String(a.port)); if (!m) throw new UseErr(`\naws: error: argument --port: invalid port value ${a.port}\n`); from = +m[1]; to = m[2] ? +m[2] : from; } else if (p === 'icmp') { from = -1; to = -1; }
  if (!a.cidr && !a['source-group']) throw new ApiErr('MissingParameter', 'Either --cidr or --source-group must be specified');
  return [{ IpProtocol: p, FromPort: from, ToPort: to, IpRanges: a.cidr ? [{ CidrIp: a.cidr }] : [], UserIdGroupPairs: a['source-group'] ? [{ GroupId: a['source-group'] }] : [] }];
}
const getSg = (L, id) => { const g = L.aws.sgs.find(x => x.GroupId === id); if (!g) notFound('InvalidGroup.NotFound', `The security group '${id}' does not exist`); return g; };
EC2['authorize-security-group-ingress'] = (S, a) => {
  req(a, 'group-id'); const g = getSg(S.L, a['group-id']); const out = [];
  for (const p of sgPerms(a)) for (const r of p.IpRanges.length ? p.IpRanges : [null]) {
    if (r && g.IpPermissions.some(x => x.IpProtocol === p.IpProtocol && x.FromPort === p.FromPort && x.ToPort === p.ToPort && (x.IpRanges || []).some(y => y.CidrIp === r.CidrIp))) throw new ApiErr('InvalidPermission.Duplicate', `the specified rule "peer: ${r.CidrIp}, ${p.IpProtocol === '-1' ? 'ALL' : p.IpProtocol.toUpperCase()}, from port: ${p.FromPort}, to port: ${p.ToPort}, ALLOW" already exists`);
    g.IpPermissions.push({ IpProtocol: p.IpProtocol, FromPort: p.FromPort, ToPort: p.ToPort, IpRanges: r ? [r] : [], UserIdGroupPairs: r ? [] : p.UserIdGroupPairs });
    out.push({ SecurityGroupRuleId: nid(S.L, 'sgr'), GroupId: g.GroupId, GroupOwnerId: CN.ACCT, IsEgress: false, IpProtocol: p.IpProtocol, FromPort: p.FromPort, ToPort: p.ToPort, CidrIpv4: r ? r.CidrIp : undefined });
  }
  return { Return: true, SecurityGroupRules: out };
};
EC2['revoke-security-group-ingress'] = (S, a) => { req(a, 'group-id'); const g = getSg(S.L, a['group-id']); let n = 0; for (const p of sgPerms(a)) for (const r of p.IpRanges) { const b = g.IpPermissions.length; g.IpPermissions = g.IpPermissions.filter(x => !(x.IpProtocol === p.IpProtocol && x.FromPort === p.FromPort && x.ToPort === p.ToPort && (x.IpRanges || []).some(y => y.CidrIp === r.CidrIp))); n += b - g.IpPermissions.length; } if (!n) throw new ApiErr('InvalidPermission.NotFound', 'The specified rule does not exist in this security group.'); return { Return: true }; };
EC2['describe-security-groups'] = (S, a) => ({ SecurityGroups: pick(S.L, S.L.aws.sgs, a, 'group-ids', 'GroupId', { 'vpc-id': o => o.VpcId, 'group-name': o => o.GroupName, 'group-id': o => o.GroupId }, 'InvalidGroup.NotFound', id => `The security group '${id}' does not exist`) });
// ----------------------------------------------------------------- peering
EC2['create-vpc-peering-connection'] = (S, a) => {
  const L = S.L; req(a, 'vpc-id', 'peer-vpc-id'); const v = getVpc(L, a['vpc-id']);
  if (a['peer-region'] && a['peer-region'] !== CN.REGION) throw new ApiErr('InvalidParameterValue', 'Le peering inter-régions existe, mais ce laboratoire ne simule que eu-west-3.');
  const p = A.byId(L, a['peer-vpc-id']); if (!p) notFound('InvalidVpcID.NotFound', `The vpc ID '${a['peer-vpc-id']}' does not exist`);
  const info = x => ({ CidrBlock: x.CidrBlock, CidrBlockSet: x.CidrBlockAssociationSet.map(c => ({ CidrBlock: c.CidrBlock })), OwnerId: CN.ACCT, VpcId: x.VpcId, Region: CN.REGION, PeeringOptions: { AllowDnsResolutionFromRemoteVpc: false, AllowEgressFromLocalClassicLinkToRemoteVpc: false, AllowEgressFromLocalVpcToRemoteClassicLink: false } });
  const o = { AccepterVpcInfo: { OwnerId: CN.ACCT, VpcId: p.VpcId, Region: CN.REGION }, ExpirationTime: new Date(Date.parse(iso(L)) + 7 * 86400000).toISOString().replace(/\.\d+Z$/, '.000Z'), RequesterVpcInfo: info(v), Status: { Code: 'initiating-request', Message: `Initiating Request to ${CN.ACCT}` }, Tags: tagsOf(a, 'vpc-peering-connection'), VpcPeeringConnectionId: nid(L, 'pcx') };
  const over = v.CidrBlockAssociationSet.some(c => p.CidrBlockAssociationSet.some(d => ovl(c.CidrBlock, d.CidrBlock)));
  o._acc = info(p); L.aws.pcx.push(o);
  CN.pend(L, o, 'Status', over ? { Code: 'failed', Message: 'Overlapping CIDR blocks' } : { Code: 'pending-acceptance', Message: `Pending Acceptance by ${CN.ACCT}` }, 1);
  return { VpcPeeringConnection: o };
};
EC2['accept-vpc-peering-connection'] = (S, a) => {
  const L = S.L; req(a, 'vpc-peering-connection-id'); CN.settle(L); const p = A.byId(L, a['vpc-peering-connection-id']);
  if (!p) notFound('InvalidVpcPeeringConnectionID.NotFound', `The vpcPeeringConnection ID '${a['vpc-peering-connection-id']}' does not exist`);
  if (p.Status.Code !== 'pending-acceptance') throw new ApiErr('InvalidStateTransition', `Invalid state transition for pcx ${p.VpcPeeringConnectionId}, attempted to transition from ${p.Status.Code} to active`);
  p.AccepterVpcInfo = p._acc; p.Status = { Code: 'provisioning', Message: 'Provisioning' }; CN.pend(L, p, 'Status', { Code: 'active', Message: 'Active' }, 1);
  return { VpcPeeringConnection: p };
};
EC2['describe-vpc-peering-connections'] = (S, a) => ({ VpcPeeringConnections: pick(S.L, S.L.aws.pcx, a, 'vpc-peering-connection-ids', 'VpcPeeringConnectionId', { 'status-code': o => o.Status.Code, 'requester-vpc-info.vpc-id': o => o.RequesterVpcInfo.VpcId, 'accepter-vpc-info.vpc-id': o => o.AccepterVpcInfo.VpcId, 'vpc-peering-connection-id': o => o.VpcPeeringConnectionId }, 'InvalidVpcPeeringConnectionID.NotFound', id => `The vpcPeeringConnection ID '${id}' does not exist`) });
EC2['delete-vpc-peering-connection'] = (S, a) => { req(a, 'vpc-peering-connection-id'); const p = A.byId(S.L, a['vpc-peering-connection-id']); if (!p || p.Status.Code === 'deleted') notFound('InvalidVpcPeeringConnectionID.NotFound', `The vpcPeeringConnection ID '${a['vpc-peering-connection-id']}' does not exist`); p.Status = { Code: 'deleted', Message: `Deleted by ${CN.ACCT}` }; return { Return: true }; };
EC2['modify-vpc-peering-connection-options'] = (S, a) => {
  req(a, 'vpc-peering-connection-id'); const p = A.byId(S.L, a['vpc-peering-connection-id']); if (!p) notFound('InvalidVpcPeeringConnectionID.NotFound', `The vpcPeeringConnection ID '${a['vpc-peering-connection-id']}' does not exist`);
  if (p.Status.Code !== 'active') throw new ApiErr('OperationNotPermitted', `Peering connection ${p.VpcPeeringConnectionId} is not active`);
  const out = {};
  for (const side of ['requester', 'accepter']) { const k = side + '-peering-connection-options'; if (!a[k]) continue; const o = typeof a[k] === 'string' ? shorthand(a[k]) : a[k]; const info = side === 'requester' ? p.RequesterVpcInfo : p.AccepterVpcInfo; if (o.AllowDnsResolutionFromRemoteVpc != null) info.PeeringOptions.AllowDnsResolutionFromRemoteVpc = asBool(o.AllowDnsResolutionFromRemoteVpc); out[camel(side) + 'PeeringConnectionOptions'] = { AllowDnsResolutionFromRemoteVpc: info.PeeringOptions.AllowDnsResolutionFromRemoteVpc, AllowEgressFromLocalClassicLinkToRemoteVpc: false, AllowEgressFromLocalVpcToRemoteClassicLink: false }; }
  if (!Object.keys(out).length) throw new ApiErr('MissingParameter', 'At least one of RequesterPeeringConnectionOptions or AccepterPeeringConnectionOptions must be specified');
  return out;
};
// ----------------------------------------------------------------- Transit Gateway
const tgwById = (L, id) => getTgw(L, id);
function tgwDefaults(L, tgw, att) {
  const o = tgw.Options;
  if (o.DefaultRouteTableAssociation === 'enable' && o.AssociationDefaultRouteTableId) att.Association = { TransitGatewayRouteTableId: o.AssociationDefaultRouteTableId, State: 'associated' };
  if (o.DefaultRouteTablePropagation === 'enable' && o.PropagationDefaultRouteTableId) { const rt = A.byId(L, o.PropagationDefaultRouteTableId); if (rt && !rt._prop.includes(att.TransitGatewayAttachmentId)) rt._prop.push(att.TransitGatewayAttachmentId); }
}
function mkAtt(L, tgw, type, resId, tags, extra) {
  const att = Object.assign({ TransitGatewayAttachmentId: nid(L, 'tgw-attach'), TransitGatewayId: tgw.TransitGatewayId, TransitGatewayOwnerId: CN.ACCT, ResourceOwnerId: CN.ACCT, ResourceType: type, ResourceId: resId, State: 'pending', CreationTime: iso(L), Tags: tags || [], _subnets: [] }, extra || {});
  L.aws.tatt.push(att); return att;
}
EC2['create-transit-gateway'] = (S, a) => {
  const L = S.L; const raw = a.options ? (typeof a.options === 'string' ? shorthand(a.options) : a.options) : {};
  const asn = raw.AmazonSideAsn != null ? +raw.AmazonSideAsn : 64512;
  if (!((asn >= 64512 && asn <= 65534) || (asn >= 4200000000 && asn <= 4294967294))) throw new ApiErr('InvalidParameterValue', `The value ${asn} for AmazonSideAsn is invalid. It must be a private ASN in the range 64512-65534 or 4200000000-4294967294.`);
  const en = (k, d) => { const v = raw[k] == null ? d : String(raw[k]).toLowerCase(); if (!['enable', 'disable'].includes(v)) throw new ApiErr('InvalidParameterValue', `Invalid value '${raw[k]}' for ${k}. Valid values: enable | disable`); return v; };
  const id = nid(L, 'tgw');
  const t = { TransitGatewayId: id, TransitGatewayArn: `arn:aws:ec2:${CN.REGION}:${CN.ACCT}:transit-gateway/${id}`, State: 'pending', OwnerId: CN.ACCT, Description: a.description || '', CreationTime: iso(L), Options: { AmazonSideAsn: asn, AutoAcceptSharedAttachments: en('AutoAcceptSharedAttachments', 'disable'), DefaultRouteTableAssociation: en('DefaultRouteTableAssociation', 'enable'), DefaultRouteTablePropagation: en('DefaultRouteTablePropagation', 'enable'), VpnEcmpSupport: en('VpnEcmpSupport', 'enable'), DnsSupport: en('DnsSupport', 'enable'), SecurityGroupReferencingSupport: en('SecurityGroupReferencingSupport', 'disable'), MulticastSupport: en('MulticastSupport', 'disable') }, Tags: tagsOf(a, 'transit-gateway') };
  if (t.Options.DefaultRouteTableAssociation === 'enable' || t.Options.DefaultRouteTablePropagation === 'enable') {
    const rt = { TransitGatewayRouteTableId: nid(L, 'tgw-rtb'), TransitGatewayId: id, State: 'available', DefaultAssociationRouteTable: t.Options.DefaultRouteTableAssociation === 'enable', DefaultPropagationRouteTable: t.Options.DefaultRouteTablePropagation === 'enable', CreationTime: iso(L), Tags: [], _prop: [], _static: [] };
    L.aws.trtb.push(rt); if (rt.DefaultAssociationRouteTable) t.Options.AssociationDefaultRouteTableId = rt.TransitGatewayRouteTableId; if (rt.DefaultPropagationRouteTable) t.Options.PropagationDefaultRouteTableId = rt.TransitGatewayRouteTableId;
  }
  L.aws.tgws.push(t); CN.pend(L, t, 'State', 'available', 1); return { TransitGateway: t };
};
EC2['describe-transit-gateways'] = (S, a) => ({ TransitGateways: pick(S.L, S.L.aws.tgws, a, 'transit-gateway-ids', 'TransitGatewayId', { state: o => o.State, 'transit-gateway-id': o => o.TransitGatewayId, 'options.amazon-side-asn': o => o.Options.AmazonSideAsn }, 'InvalidTransitGatewayID.NotFound', id => `Transit Gateway ${id} was deleted or does not exist.`) });
EC2['modify-transit-gateway'] = (S, a) => { req(a, 'transit-gateway-id'); const t = tgwById(S.L, a['transit-gateway-id']); const o = a.options ? (typeof a.options === 'string' ? shorthand(a.options) : a.options) : {}; for (const k of ['DefaultRouteTableAssociation', 'DefaultRouteTablePropagation', 'VpnEcmpSupport', 'DnsSupport']) if (o[k]) t.Options[k] = String(o[k]).toLowerCase(); return { TransitGateway: t }; };
EC2['create-transit-gateway-vpc-attachment'] = (S, a) => {
  const L = S.L; req(a, 'transit-gateway-id', 'vpc-id', 'subnet-ids'); const t = tgwById(L, a['transit-gateway-id']); CN.settle(L);
  if (t.State !== 'available') throw new ApiErr('IncorrectState', `${t.TransitGatewayId} is in invalid state`);
  const v = getVpc(L, a['vpc-id']); const subs = list(a['subnet-ids']).map(id => getSub(L, id));
  subs.forEach(s => { if (s.VpcId !== v.VpcId) throw new ApiErr('InvalidParameterValue', `Subnet ${s.SubnetId} does not belong to ${v.VpcId}`); });
  const azs = subs.map(s => s.AvailabilityZone); if (new Set(azs).size !== azs.length) throw new ApiErr('DuplicateSubnetsInSameZone', 'Duplicate Subnets for same AZ');
  if (L.aws.tatt.some(x => x.ResourceType === 'vpc' && x.ResourceId === v.VpcId && x.TransitGatewayId === t.TransitGatewayId && x.State !== 'deleted')) throw new ApiErr('DuplicateTransitGatewayAttachment', `${t.TransitGatewayId} has non-deleted Transit Gateway Attachments with same VPC ID.`);
  const o = a.options ? (typeof a.options === 'string' ? shorthand(a.options) : a.options) : {};
  const att = mkAtt(L, t, 'vpc', v.VpcId, tagsOf(a, 'transit-gateway-attachment'), { _subnets: subs.map(s => s.SubnetId), _opts: { DnsSupport: o.DnsSupport || 'enable', Ipv6Support: 'disable', ApplianceModeSupport: o.ApplianceModeSupport || 'disable' } });
  tgwDefaults(L, t, att); CN.pend(L, att, 'State', 'available', 2);
  return { TransitGatewayVpcAttachment: vpcAttView(att) };
};
const vpcAttView = x => ({ TransitGatewayAttachmentId: x.TransitGatewayAttachmentId, TransitGatewayId: x.TransitGatewayId, VpcId: x.ResourceId, VpcOwnerId: CN.ACCT, State: x.State, SubnetIds: x._subnets, CreationTime: x.CreationTime, Options: x._opts, Tags: x.Tags });
EC2['describe-transit-gateway-vpc-attachments'] = (S, a) => ({ TransitGatewayVpcAttachments: pick(S.L, S.L.aws.tatt.filter(x => x.ResourceType === 'vpc'), a, 'transit-gateway-attachment-ids', 'TransitGatewayAttachmentId', { 'vpc-id': o => o.ResourceId, state: o => o.State, 'transit-gateway-id': o => o.TransitGatewayId }, 'InvalidTransitGatewayAttachmentID.NotFound', id => `Transit Gateway Attachment ${id} was deleted or does not exist.`).map(vpcAttView) });
EC2['describe-transit-gateway-attachments'] = (S, a) => ({ TransitGatewayAttachments: pick(S.L, S.L.aws.tatt, a, 'transit-gateway-attachment-ids', 'TransitGatewayAttachmentId', { 'resource-type': o => o.ResourceType, 'resource-id': o => o.ResourceId, state: o => o.State, 'transit-gateway-id': o => o.TransitGatewayId, 'association.transit-gateway-route-table-id': o => o.Association ? o.Association.TransitGatewayRouteTableId : '', 'association.state': o => o.Association ? o.Association.State : '' }, 'InvalidTransitGatewayAttachmentID.NotFound', id => `Transit Gateway Attachment ${id} was deleted or does not exist.`) });
EC2['delete-transit-gateway-vpc-attachment'] = (S, a) => { req(a, 'transit-gateway-attachment-id'); const L = S.L; const x = getTatt(L, a['transit-gateway-attachment-id']); x.State = 'deleting'; delete x.Association; L.aws.trtb.forEach(r => { r._prop = r._prop.filter(p => p !== x.TransitGatewayAttachmentId); }); CN.pend(L, x, 'State', 'deleted', 1); return { TransitGatewayVpcAttachment: vpcAttView(x) }; };
EC2['create-transit-gateway-route-table'] = (S, a) => { const L = S.L; req(a, 'transit-gateway-id'); const t = tgwById(L, a['transit-gateway-id']); const rt = { TransitGatewayRouteTableId: nid(L, 'tgw-rtb'), TransitGatewayId: t.TransitGatewayId, State: 'pending', DefaultAssociationRouteTable: false, DefaultPropagationRouteTable: false, CreationTime: iso(L), Tags: tagsOf(a, 'transit-gateway-route-table'), _prop: [], _static: [] }; L.aws.trtb.push(rt); CN.pend(L, rt, 'State', 'available', 1); return { TransitGatewayRouteTable: rt }; };
EC2['describe-transit-gateway-route-tables'] = (S, a) => ({ TransitGatewayRouteTables: pick(S.L, S.L.aws.trtb, a, 'transit-gateway-route-table-ids', 'TransitGatewayRouteTableId', { 'transit-gateway-id': o => o.TransitGatewayId, state: o => o.State, 'default-association-route-table': o => String(o.DefaultAssociationRouteTable) }, 'InvalidRouteTableID.NotFound', id => `Transit Gateway Route Table ${id} was deleted or does not exist.`) });
EC2['associate-transit-gateway-route-table'] = (S, a) => {
  const L = S.L; req(a, 'transit-gateway-route-table-id', 'transit-gateway-attachment-id'); CN.settle(L); const rt = getTrtb(L, a['transit-gateway-route-table-id']); const x = getTatt(L, a['transit-gateway-attachment-id']);
  if (x.TransitGatewayId !== rt.TransitGatewayId) throw new ApiErr('InvalidParameterValue', `Route table ${rt.TransitGatewayRouteTableId} and attachment ${x.TransitGatewayAttachmentId} belong to different transit gateways`);
  if (x.State !== 'available') throw new ApiErr('IncorrectState', `tgw-attachment ${x.TransitGatewayAttachmentId} is in invalid state`);
  if (x.Association && x.Association.State !== 'disassociated') throw new ApiErr('Resource.AlreadyAssociated', `Transit Gateway Attachment ${x.TransitGatewayAttachmentId} is already associated to a route table.`);
  x.Association = { TransitGatewayRouteTableId: rt.TransitGatewayRouteTableId, State: 'associating' }; CN.pend(L, x, 'Association.State', 'associated', 1);
  return { Association: { TransitGatewayRouteTableId: rt.TransitGatewayRouteTableId, TransitGatewayAttachmentId: x.TransitGatewayAttachmentId, ResourceId: x.ResourceId, ResourceType: x.ResourceType, State: 'associating' } };
};
EC2['disassociate-transit-gateway-route-table'] = (S, a) => { const L = S.L; req(a, 'transit-gateway-route-table-id', 'transit-gateway-attachment-id'); const x = getTatt(L, a['transit-gateway-attachment-id']); if (!x.Association || x.Association.TransitGatewayRouteTableId !== a['transit-gateway-route-table-id']) throw new ApiErr('InvalidAssociation.NotFound', `Association ${a['transit-gateway-attachment-id']} not found in ${a['transit-gateway-route-table-id']}`); delete x.Association; return { Association: { TransitGatewayRouteTableId: a['transit-gateway-route-table-id'], TransitGatewayAttachmentId: x.TransitGatewayAttachmentId, ResourceId: x.ResourceId, ResourceType: x.ResourceType, State: 'disassociating' } }; };
EC2['enable-transit-gateway-route-table-propagation'] = (S, a) => {
  const L = S.L; req(a, 'transit-gateway-route-table-id', 'transit-gateway-attachment-id'); CN.settle(L); const rt = getTrtb(L, a['transit-gateway-route-table-id']); const x = getTatt(L, a['transit-gateway-attachment-id']);
  if (x.TransitGatewayId !== rt.TransitGatewayId) throw new ApiErr('InvalidParameterValue', `Route table ${rt.TransitGatewayRouteTableId} and attachment ${x.TransitGatewayAttachmentId} belong to different transit gateways`);
  if (rt._prop.includes(x.TransitGatewayAttachmentId)) throw new ApiErr('TransitGatewayRouteTablePropagation.Duplicate', `Propagation ${x.TransitGatewayAttachmentId} already enabled on ${rt.TransitGatewayRouteTableId}`);
  rt._prop.push(x.TransitGatewayAttachmentId);
  return { Propagation: { TransitGatewayAttachmentId: x.TransitGatewayAttachmentId, ResourceId: x.ResourceId, ResourceType: x.ResourceType, TransitGatewayRouteTableId: rt.TransitGatewayRouteTableId, State: 'enabling' } };
};
EC2['disable-transit-gateway-route-table-propagation'] = (S, a) => { const L = S.L; req(a, 'transit-gateway-route-table-id', 'transit-gateway-attachment-id'); const rt = getTrtb(L, a['transit-gateway-route-table-id']); const x = getTatt(L, a['transit-gateway-attachment-id']); if (!rt._prop.includes(x.TransitGatewayAttachmentId)) throw new ApiErr('TransitGatewayRouteTablePropagation.NotFound', `Propagation ${x.TransitGatewayAttachmentId} not found in ${rt.TransitGatewayRouteTableId}`); rt._prop = rt._prop.filter(p => p !== x.TransitGatewayAttachmentId); return { Propagation: { TransitGatewayAttachmentId: x.TransitGatewayAttachmentId, ResourceId: x.ResourceId, ResourceType: x.ResourceType, TransitGatewayRouteTableId: rt.TransitGatewayRouteTableId, State: 'disabling' } }; };
EC2['get-transit-gateway-route-table-associations'] = (S, a) => { req(a, 'transit-gateway-route-table-id'); const rt = getTrtb(S.L, a['transit-gateway-route-table-id']); return { Associations: S.L.aws.tatt.filter(x => x.Association && x.Association.TransitGatewayRouteTableId === rt.TransitGatewayRouteTableId).map(x => ({ TransitGatewayAttachmentId: x.TransitGatewayAttachmentId, ResourceId: x.ResourceId, ResourceType: x.ResourceType, State: x.Association.State })) }; };
EC2['get-transit-gateway-route-table-propagations'] = (S, a) => { req(a, 'transit-gateway-route-table-id'); const rt = getTrtb(S.L, a['transit-gateway-route-table-id']); return { TransitGatewayRouteTablePropagations: rt._prop.map(id => { const x = S.L.aws.tatt.find(y => y.TransitGatewayAttachmentId === id); return { TransitGatewayAttachmentId: id, ResourceId: x ? x.ResourceId : '', ResourceType: x ? x.ResourceType : '', State: 'enabled' }; }) }; };
const rtView = (L, r) => { const x = r.att ? L.aws.tatt.find(y => y.TransitGatewayAttachmentId === r.att) : null; const o = { DestinationCidrBlock: r.p, Type: r.type, State: r.state }; if (x) o.TransitGatewayAttachments = [{ ResourceId: x.ResourceId, TransitGatewayAttachmentId: x.TransitGatewayAttachmentId, ResourceType: x.ResourceType }]; return o; };
EC2['search-transit-gateway-routes'] = (S, a) => {
  const L = S.L; req(a, 'transit-gateway-route-table-id', 'filters'); const rt = getTrtb(L, a['transit-gateway-route-table-id']); const c = CN.compute(L);
  const f = filtersOf(a.filters); let routes = (c.tgw[rt.TransitGatewayRouteTableId] || []).map(r => rtView(L, r));
  routes = routes.filter(o => matchF(o, f, { type: o2 => o2.Type, state: o2 => o2.State, 'route-search.exact-match': o2 => o2.DestinationCidrBlock, 'route-search.longest-prefix-match': o2 => o2.DestinationCidrBlock, 'attachment.resource-type': o2 => (o2.TransitGatewayAttachments || []).map(z => z.ResourceType), 'attachment.resource-id': o2 => (o2.TransitGatewayAttachments || []).map(z => z.ResourceId), 'attachment.transit-gateway-attachment-id': o2 => (o2.TransitGatewayAttachments || []).map(z => z.TransitGatewayAttachmentId) }));
  return { Routes: routes, AdditionalRoutesAvailable: false };
};
EC2['create-transit-gateway-route'] = (S, a) => {
  const L = S.L; req(a, 'destination-cidr-block', 'transit-gateway-route-table-id'); const rt = getTrtb(L, a['transit-gateway-route-table-id']); const c = pc(a['destination-cidr-block']); if (!c || c.host) throw new ApiErr('InvalidParameterValue', `Invalid CIDR ${a['destination-cidr-block']}`);
  if (!a.blackhole && !a['transit-gateway-attachment-id']) throw new ApiErr('MissingParameter', 'Either TransitGatewayAttachmentId or Blackhole must be specified');
  const att = a.blackhole ? null : getTatt(L, a['transit-gateway-attachment-id']).TransitGatewayAttachmentId;
  if (rt._static.some(r => r.p === c.s)) throw new ApiErr('RouteAlreadyExists', `Route ${c.s} already exists in Transit Gateway Route Table ${rt.TransitGatewayRouteTableId}.`);
  rt._static.push({ p: c.s, att }); return { Route: rtView(L, { p: c.s, att, type: 'static', state: att ? 'active' : 'blackhole' }) };
};
EC2['delete-transit-gateway-route'] = (S, a) => { const L = S.L; req(a, 'transit-gateway-route-table-id', 'destination-cidr-block'); const rt = getTrtb(L, a['transit-gateway-route-table-id']); const c = pc(a['destination-cidr-block']); const r = rt._static.find(x => x.p === (c && c.s)); if (!r) throw new ApiErr('InvalidRoute.NotFound', `No route with destination-cidr-block ${a['destination-cidr-block']} in Transit Gateway Route Table ${rt.TransitGatewayRouteTableId}`); rt._static = rt._static.filter(x => x !== r); return { Route: Object.assign(rtView(L, { p: r.p, att: r.att, type: 'static', state: 'deleted' })) }; };
// ----------------------------------------------------------------- VPN site à site
EC2['create-customer-gateway'] = (S, a) => {
  const L = S.L; req(a, 'type'); if (a.type !== 'ipsec.1') throw new ApiErr('InvalidParameterValue', `Invalid value '${a.type}' for type. Valid values: ipsec.1`);
  const ip = a['ip-address'] || a['public-ip']; if (!ip || ip === true) throw new ApiErr('MissingParameter', 'The request must contain the parameter ipAddress');
  if (ip2n(ip) == null) throw new ApiErr('InvalidParameterValue', `Invalid value '${ip}' for ipAddress.`);
  const asn = a['bgp-asn'] != null ? +a['bgp-asn'] : 65000;
  const ex = L.aws.cgws.find(c => c.IpAddress === ip && +c.BgpAsn === asn && c.State === 'available'); if (ex) return { CustomerGateway: ex };
  const c = { BgpAsn: String(asn), CustomerGatewayId: nid(L, 'cgw'), IpAddress: ip, State: 'available', Type: 'ipsec.1', DeviceName: a['device-name'] || undefined, Tags: tagsOf(a, 'customer-gateway') };
  L.aws.cgws.push(c); return { CustomerGateway: c };
};
EC2['describe-customer-gateways'] = (S, a) => ({ CustomerGateways: pick(S.L, S.L.aws.cgws, a, 'customer-gateway-ids', 'CustomerGatewayId', { 'ip-address': o => o.IpAddress, 'bgp-asn': o => o.BgpAsn, state: o => o.State }, 'InvalidCustomerGatewayID.NotFound', id => `The customerGateway ID '${id}' does not exist`) });
const RESERVED_INSIDE = ['169.254.0.0/30', '169.254.1.0/30', '169.254.2.0/30', '169.254.3.0/30', '169.254.4.0/30', '169.254.5.0/30', '169.254.169.252/30'];
EC2['create-vpn-connection'] = (S, a) => {
  const L = S.L; req(a, 'type', 'customer-gateway-id'); const cg = L.aws.cgws.find(c => c.CustomerGatewayId === a['customer-gateway-id']); if (!cg) notFound('InvalidCustomerGatewayID.NotFound', `The customerGateway ID '${a['customer-gateway-id']}' does not exist`);
  if (a['vpn-gateway-id']) notFound('InvalidVpnGatewayID.NotFound', `The vpnGateway ID '${a['vpn-gateway-id']}' does not exist`);
  if (!a['transit-gateway-id']) throw new ApiErr('MissingParameter', 'The request must contain exactly one of VpnGatewayId or TransitGatewayId (ou CustomerGateway seul pour Cloud WAN).');
  const t = tgwById(L, a['transit-gateway-id']); CN.settle(L);
  const o = a.options ? (typeof a.options === 'string' ? shorthand(a.options) : a.options) : {};
  const n = L.aws.vpns.length; const outside = CN.VPN_OUTSIDE[n % CN.VPN_OUTSIDE.length];
  const tos = [].concat(o.TunnelOptions || []);
  const used = L.aws.vpns.flatMap(v => v.Options.TunnelOptions.map(x => x.TunnelInsideCidr));
  const tunnels = [0, 1].map(i => {
    const to = tos[i] || {}; let cidr = to.TunnelInsideCidr;
    if (cidr) { const c = pc(cidr); if (!c || c.len !== 30 || !within(c.s, '169.254.0.0/16') || c.host) throw new ApiErr('InvalidParameterValue', `The tunnel inside cidr ${cidr} is not valid. Specify a size /30 CIDR block from the 169.254.0.0/16 range.`); if (RESERVED_INSIDE.includes(c.s)) throw new ApiErr('InvalidParameterValue', `The tunnel inside cidr ${cidr} is reserved and cannot be used.`); if (used.includes(c.s) || (i === 1 && tos[0] && tos[0].TunnelInsideCidr === cidr)) throw new ApiErr('InvalidParameterValue', `The tunnel inside cidr ${cidr} is already in use by another tunnel.`); cidr = c.s; }
    else cidr = `169.254.${(hash('in' + n + i) % 200) + 20}.${(hash('in4' + n + i) % 60) * 4}/30`;
    let psk = to.PreSharedKey;
    if (psk != null) { psk = String(psk); if (psk.length < 8 || psk.length > 64 || !/^[A-Za-z0-9._]+$/.test(psk) || psk[0] === '0') throw new ApiErr('InvalidParameterValue', 'Invalid PreSharedKey. It must be 8 to 64 characters long, contain only alphanumeric characters, periods (.) and underscores (_), and cannot start with zero (0).'); }
    else psk = hex('psk' + n + i, 32).replace(/^0/, 'a').replace(/[0-9]/g, d => 'kQwErTyUiP'[d]).replace(/(.{8})/g, '$1_').slice(0, 32);
    return { OutsideIpAddress: outside[i], TunnelInsideCidr: cidr, PreSharedKey: psk, Phase1LifetimeSeconds: 28800, Phase2LifetimeSeconds: 3600, RekeyMarginTimeSeconds: 270, ReplayWindowSize: 1024, DpdTimeoutSeconds: 40, DpdTimeoutAction: 'clear', IkeVersions: [{ Value: 'ikev1' }, { Value: 'ikev2' }], StartupAction: 'add', EnableTunnelLifecycleControl: false, LogOptions: { CloudWatchLogOptions: { LogEnabled: false } } };
  });
  const v = { CustomerGatewayConfiguration: '', CustomerGatewayId: cg.CustomerGatewayId, Category: 'VPN', State: 'pending', Type: 'ipsec.1', VpnConnectionId: nid(L, 'vpn'), TransitGatewayId: t.TransitGatewayId, Options: { EnableAcceleration: false, StaticRoutesOnly: asBool(o.StaticRoutesOnly), LocalIpv4NetworkCidr: '0.0.0.0/0', RemoteIpv4NetworkCidr: '0.0.0.0/0', OutsideIpAddressType: 'PublicIpv4', TunnelInsideIpVersion: 'ipv4', TunnelOptions: tunnels }, Routes: [], Tags: tagsOf(a, 'vpn-connection'), _asn: t.Options.AmazonSideAsn };
  if (v.Options.StaticRoutesOnly) throw new ApiErr('InvalidParameterValue', 'Ce laboratoire impose le routage dynamique (BGP) : retire StaticRoutesOnly.');
  L.aws.vpns.push(v); CN.pend(L, v, 'State', 'available', 3);
  const att = mkAtt(L, t, 'vpn', v.VpnConnectionId, []); tgwDefaults(L, t, att); CN.pend(L, att, 'State', 'available', 3);
  return { VpnConnection: vpnView(L, v) };
};
function vpnView(L, v) {
  const c = CN.compute(L); const o = Object.assign({}, v); o.Options = JSON.parse(JSON.stringify(v.Options));
  o.CustomerGatewayConfiguration = `<?xml version="1.0" encoding="UTF-8"?>\n<vpn_connection id="${v.VpnConnectionId}">\n  <customer_gateway_id>${v.CustomerGatewayId}</customer_gateway_id>\n  <vpn_connection_type>ipsec.1</vpn_connection_type>\n` + v.Options.TunnelOptions.map(t => { const p = pc(t.TunnelInsideCidr); return `  <ipsec_tunnel>\n    <customer_gateway><tunnel_outside_address><ip_address>${(L.aws.cgws.find(g => g.CustomerGatewayId === v.CustomerGatewayId) || {}).IpAddress}</ip_address></tunnel_outside_address><tunnel_inside_address><ip_address>${n2ip(p.n + 2)}</ip_address><network_mask>255.255.255.252</network_mask><network_cidr>30</network_cidr></tunnel_inside_address><bgp><asn>${(L.aws.cgws.find(g => g.CustomerGatewayId === v.CustomerGatewayId) || {}).BgpAsn}</asn><hold_time>30</hold_time></bgp></customer_gateway>\n    <vpn_gateway><tunnel_outside_address><ip_address>${t.OutsideIpAddress}</ip_address></tunnel_outside_address><tunnel_inside_address><ip_address>${n2ip(p.n + 1)}</ip_address><network_mask>255.255.255.252</network_mask><network_cidr>30</network_cidr></tunnel_inside_address><bgp><asn>${v._asn}</asn><hold_time>30</hold_time></bgp></vpn_gateway>\n    <ike><authentication_protocol>sha1</authentication_protocol><encryption_protocol>aes-128-cbc</encryption_protocol><lifetime>28800</lifetime><perfect_forward_secrecy>group2</perfect_forward_secrecy><mode>main</mode><pre_shared_key>${t.PreSharedKey}</pre_shared_key></ike>\n  </ipsec_tunnel>`; }).join('\n') + '\n</vpn_connection>';
  o.VgwTelemetry = v.State === 'available' ? c.vpnTel[v.VpnConnectionId] : v.Options.TunnelOptions.map(t => ({ AcceptedRouteCount: 0, LastStatusChange: iso(L), OutsideIpAddress: t.OutsideIpAddress, Status: 'DOWN', StatusMessage: '' }));
  return o;
}
EC2['describe-vpn-connections'] = (S, a) => ({ VpnConnections: pick(S.L, S.L.aws.vpns, a, 'vpn-connection-ids', 'VpnConnectionId', { state: o => o.State, 'customer-gateway-id': o => o.CustomerGatewayId, 'transit-gateway-id': o => o.TransitGatewayId, 'vpn-connection-id': o => o.VpnConnectionId }, 'InvalidVpnConnectionID.NotFound', id => `The vpnConnection ID '${id}' does not exist`).map(v => vpnView(S.L, v)) });
const DEVTYPES = [
  { VpnConnectionDeviceTypeId: '7125681a', Vendor: 'Cisco Systems, Inc.', Platform: 'CSRv AMI', Software: 'IOS 12.4+' },
  { VpnConnectionDeviceTypeId: '9005b6c1', Vendor: 'Cisco Systems, Inc.', Platform: 'Cisco IOS XE', Software: 'IOS XE 17.x (VTI, IKEv2)' },
  { VpnConnectionDeviceTypeId: '36f4b7a2', Vendor: 'Palo Alto Networks', Platform: 'PA Series', Software: 'PANOS 10.0+' },
  { VpnConnectionDeviceTypeId: '5fb390ba', Vendor: 'Generic', Platform: 'Generic', Software: 'Vendor Agnostic' },
];
EC2['get-vpn-connection-device-types'] = () => ({ VpnConnectionDeviceTypes: DEVTYPES });
EC2['get-vpn-connection-device-sample-configuration'] = (S, a) => {
  const L = S.L; req(a, 'vpn-connection-id', 'vpn-connection-device-type-id'); const v = L.aws.vpns.find(x => x.VpnConnectionId === a['vpn-connection-id']); if (!v) notFound('InvalidVpnConnectionID.NotFound', `The vpnConnection ID '${a['vpn-connection-id']}' does not exist`);
  const dt = DEVTYPES.find(d => d.VpnConnectionDeviceTypeId === a['vpn-connection-device-type-id']); if (!dt) throw new ApiErr('InvalidParameterValue', `Invalid VpnConnectionDeviceTypeId ${a['vpn-connection-device-type-id']}`);
  const cg = L.aws.cgws.find(g => g.CustomerGatewayId === v.CustomerGatewayId);
  const txt = [`! Amazon Web Services`, `! Virtual Private Cloud`, `!`, `! AWS utilizes unique identifiers to manipulate the configuration of`, `! a VPN connection. Each VPN connection is assigned an identifier and is`, `! associated with two other identifiers, namely the`, `! customer gateway identifier and transit gateway identifier.`, `!`, `! Your VPN connection ID       : ${v.VpnConnectionId}`, `! Your transit gateway ID      : ${v.TransitGatewayId}`, `! Your customer gateway ID     : ${v.CustomerGatewayId}`, `!`, `! Device : ${dt.Vendor} ${dt.Platform} (${dt.Software})`, `!`, `! This configuration consists of two tunnels. Both tunnels must be`, `! configured on your customer gateway.`, `!`].concat(...v.Options.TunnelOptions.map((t, i) => { const p = pc(t.TunnelInsideCidr); return [`! --------------------------------------------------------------------------------`, `! IPSec Tunnel #${i + 1}`, `! --------------------------------------------------------------------------------`, `! #1: Internet Key Exchange (IKE) Configuration`, `!`, `crypto ikev2 proposal PROPOSAL1`, `  encryption aes-cbc-128`, `  integrity sha1`, `  group 2`, `exit`, `!`, `crypto ikev2 policy POLICY1`, `  match address local ${cg.IpAddress}`, `  proposal PROPOSAL1`, `exit`, `!`, `crypto ikev2 keyring KEYRING1`, `  peer ${t.OutsideIpAddress}`, `    address ${t.OutsideIpAddress}`, `    pre-shared-key ${t.PreSharedKey}`, `exit`, `!`, `crypto ikev2 profile IKEV2-PROFILE`, `  match address local ${cg.IpAddress}`, `  match identity remote address ${t.OutsideIpAddress}`, `  authentication remote pre-share`, `  authentication local pre-share`, `  keyring local KEYRING1`, `  lifetime 28800`, `  dpd 10 10 on-demand`, `exit`, `!`, `! #2: IPSec Configuration`, `crypto ipsec transform-set ipsec-prop-${v.VpnConnectionId}-${i}  esp-aes 128 esp-sha-hmac`, `  mode tunnel`, `exit`, `crypto ipsec profile ipsec-${v.VpnConnectionId}-${i}`, `  set pfs group2`, `  set security-association lifetime seconds 3600`, `  set transform-set ipsec-prop-${v.VpnConnectionId}-${i}`, `  set ikev2-profile IKEV2-PROFILE`, `exit`, `!`, `! #3: Tunnel Interface Configuration`, `interface Tunnel${i + 1}`, `  ip address ${n2ip(p.n + 2)} 255.255.255.252`, `  ip virtual-reassembly`, `  tunnel source ${cg.IpAddress}`, `  tunnel destination ${t.OutsideIpAddress}`, `  tunnel mode ipsec ipv4`, `  tunnel protection ipsec profile ipsec-${v.VpnConnectionId}-${i}`, `  ip tcp adjust-mss 1379`, `  no shutdown`, `exit`, `!`, `! #4: Border Gateway Protocol (BGP) Configuration`, `router bgp ${cg.BgpAsn}`, `  neighbor ${n2ip(p.n + 1)} remote-as ${v._asn}`, `  neighbor ${n2ip(p.n + 1)} activate`, `  neighbor ${n2ip(p.n + 1)} timers 10 30 30`, `  address-family ipv4 unicast`, `    neighbor ${n2ip(p.n + 1)} remote-as ${v._asn}`, `    neighbor ${n2ip(p.n + 1)} timers 10 30 30`, `    neighbor ${n2ip(p.n + 1)} default-originate`, `    neighbor ${n2ip(p.n + 1)} activate`, `    neighbor ${n2ip(p.n + 1)} soft-reconfiguration inbound`, `! To advertise additional prefixes to Amazon VPC, copy the 'network' statement`, `! and identify the prefix you wish to advertise. Make sure the prefix is present`, `! in the routing table of the device with a valid next-hop.`, `    network 0.0.0.0`, `  exit`, `exit`, `!`]; }), [`! Additional Notes and Questions`, `!  - Amazon Virtual Private Cloud Getting Started Guide`, `!  - Amazon Virtual Private Cloud Network Administrator Guide`]).join('\n');
  return { VpnConnectionDeviceSampleConfiguration: txt };
};
// ----------------------------------------------------------------- Reachability Analyzer
EC2['create-network-insights-path'] = (S, a) => {
  const L = S.L; req(a, 'source', 'protocol'); const src = A.byId(L, a.source); if (!src || !/^i-/.test(a.source)) throw new ApiErr('InvalidParameterValue', `Ce laboratoire prend en charge une instance comme source (reçu : ${a.source}).`);
  if (!a.destination && !a['destination-ip']) throw new ApiErr('MissingParameter', 'Either Destination or DestinationIp must be specified.');
  if (a.destination && !A.byId(L, a.destination)) throw new ApiErr('InvalidParameterValue', `Resource ${a.destination} does not exist`);
  if (!['tcp', 'udp'].includes(a.protocol)) throw new ApiErr('InvalidParameterValue', `Invalid value '${a.protocol}' for Protocol. Valid values: tcp | udp`);
  const p = { NetworkInsightsPathId: nid(L, 'nip'), NetworkInsightsPathArn: '', CreatedDate: iso(L), Source: a.source, Destination: a.destination || undefined, DestinationIp: a['destination-ip'] || undefined, Protocol: a.protocol, DestinationPort: a['destination-port'] != null ? +a['destination-port'] : undefined, Tags: tagsOf(a, 'network-insights-path') };
  p.NetworkInsightsPathArn = `arn:aws:ec2:${CN.REGION}:${CN.ACCT}:network-insights-path/${p.NetworkInsightsPathId}`; L.aws.nip.push(p); return { NetworkInsightsPath: p };
};
EC2['describe-network-insights-paths'] = (S, a) => ({ NetworkInsightsPaths: pick(S.L, S.L.aws.nip, a, 'network-insights-path-ids', 'NetworkInsightsPathId', {}, 'InvalidNetworkInsightsPathId.NotFound', id => `The NetworkInsightsPath ID '${id}' does not exist`) });
EC2['start-network-insights-analysis'] = (S, a) => {
  const L = S.L; req(a, 'network-insights-path-id'); const p = L.aws.nip.find(x => x.NetworkInsightsPathId === a['network-insights-path-id']); if (!p) notFound('InvalidNetworkInsightsPathId.NotFound', `The NetworkInsightsPath ID '${a['network-insights-path-id']}' does not exist`);
  const src = A.byId(L, p.Source); const dst = p.Destination ? A.byId(L, p.Destination) : null;
  let dip = p.DestinationIp, toIgw = false; if (dst && dst.InstanceId) dip = dst.PrivateIpAddress; if (dst && dst.InternetGatewayId) { dip = dip || '52.95.155.80'; toIgw = true; }
  const f = CN.forward(L, { k: 'sub', id: src.SubnetId }, dip, { src: src.PrivateIpAddress, proto: p.Protocol, port: p.DestinationPort || 0 });
  let found = f.ok; if (toIgw) found = f.ok && f.hops.some(h => h.n === 'IGW ' + dst.InternetGatewayId);
  const expl = found ? [] : [{ Direction: 'egress', ExplanationCode: /groupe de sécurité/.test(f.why || '') ? 'ENI_SG_RULES_MISMATCH' : /blackhole/.test(f.why || '') ? 'BLACKHOLE_ROUTE' : 'NO_ROUTE_TO_DESTINATION', Component: { Id: src.InstanceId }, Explanation: f.why || 'destination atteinte par un autre chemin que celui demandé' }];
  const an = { NetworkInsightsAnalysisId: nid(L, 'nia'), NetworkInsightsAnalysisArn: '', NetworkInsightsPathId: p.NetworkInsightsPathId, StartDate: iso(L), Status: 'running', _r: { found, expl, hops: f.hops.map((h, i) => ({ SequenceNumber: i + 1, Component: { Id: h.n.split(' ').pop().replace(/[()]/g, ''), Name: h.n } })) } };
  an.NetworkInsightsAnalysisArn = `arn:aws:ec2:${CN.REGION}:${CN.ACCT}:network-insights-analysis/${an.NetworkInsightsAnalysisId}`;
  L.aws.nia.push(an); CN.pend(L, an, 'Status', 'succeeded', 1); L.ev.push({ k: 'nia', src: src.InstanceId, dst: dip, igw: toIgw ? dst.InternetGatewayId : null, found });
  return { NetworkInsightsAnalysis: Object.assign({}, an) };
};
EC2['describe-network-insights-analyses'] = (S, a) => {
  const L = S.L; CN.settle(L); let r = pick(L, L.aws.nia, a, 'network-insights-analysis-ids', 'NetworkInsightsAnalysisId', {}, 'InvalidNetworkInsightsAnalysisId.NotFound', id => `The NetworkInsightsAnalysis ID '${id}' does not exist`);
  if (a['network-insights-path-id']) r = r.filter(x => x.NetworkInsightsPathId === a['network-insights-path-id']);
  return { NetworkInsightsAnalyses: r.map(x => { const o = { NetworkInsightsAnalysisId: x.NetworkInsightsAnalysisId, NetworkInsightsAnalysisArn: x.NetworkInsightsAnalysisArn, NetworkInsightsPathId: x.NetworkInsightsPathId, StartDate: x.StartDate, Status: x.Status }; if (x.Status === 'succeeded') { o.NetworkPathFound = x._r.found; if (x._r.found) o.ForwardPathComponents = x._r.hops; else o.Explanations = x._r.expl; } return o; }) };
};
// ----------------------------------------------------------------- waiters
const WAITERS = {
  'nat-gateway-available': (L, a) => list(a['nat-gateway-ids']).map(id => A.byId(L, id)).every(x => x && x.State === 'available'),
  'vpc-available': (L, a) => list(a['vpc-ids']).map(id => A.byId(L, id)).every(x => x && x.State === 'available'),
  'vpc-peering-connection-exists': (L, a) => list(a['vpc-peering-connection-ids']).every(id => A.byId(L, id)),
  'vpn-connection-available': (L, a) => list(a['vpn-connection-ids']).map(id => A.byId(L, id)).every(x => x && x.State === 'available'),
  'instance-running': (L, a) => list(a['instance-ids']).map(id => A.byId(L, id)).every(x => x && x.State.Name === 'running'),
};
EC2.wait = (S, a, g) => {
  const w = g._[2]; if (!w || !WAITERS[w]) throw new UseErr(`${USAGE}\naws: error: argument wait: Invalid choice, valid choices are:\n\n${Object.keys(WAITERS).join('\n')}\n`);
  const L = S.L; for (let i = 0; i < 6; i++) { CN.settle(L); if (WAITERS[w](L, a)) return null; L.t++; }
  return { __err: 255, msg: `\nWaiter ${camel(w).replace(/^(.)/, c => c.toUpperCase())} failed: Waiter encountered a terminal failure state: For expression "State" we matched expected path: "failed"` };
};

// ===================================================================== Direct Connect
const DX = {};
class DxErr extends ApiErr { constructor(msg) { super('DirectConnectClientException', msg); } }
const dxGw = (L, id) => { const g = L.dx.gws.find(x => x.directConnectGatewayId === id); if (!g) throw new DxErr(`Direct Connect Gateway ${id} does not exist.`); return g; };
DX['describe-connections'] = (S, a) => ({ connections: S.L.dx.conns.filter(c => !a['connection-id'] || c.connectionId === a['connection-id']) });
DX['describe-locations'] = () => ({ locations: [{ locationCode: 'EqPA3', locationName: 'Equinix PA3, Saint-Denis, FRA', region: CN.REGION, availablePortSpeeds: ['1G', '10G', '100G'], availableProviders: ['Ondalis', 'Colt', 'Orange Business'], availableMacSecPortSpeeds: ['10G', '100G'] }, { locationCode: 'TCSH2', locationName: 'Telehouse Voltaire, Paris, FRA', region: CN.REGION, availablePortSpeeds: ['1G', '10G', '100G'], availableProviders: ['Ondalis', 'Interxion'], availableMacSecPortSpeeds: ['10G', '100G'] }] });
DX['create-direct-connect-gateway'] = (S, a) => {
  const L = S.L; req(a, 'direct-connect-gateway-name'); const asn = a['amazon-side-asn'] != null ? +a['amazon-side-asn'] : 64512;
  if (!((asn >= 64512 && asn <= 65534) || (asn >= 4200000000 && asn <= 4294967294))) throw new DxErr(`Amazon side ASN ${asn} is not a valid private ASN.`);
  const g = { directConnectGatewayId: CN.uuid(L), directConnectGatewayName: a['direct-connect-gateway-name'], amazonSideAsn: asn, ownerAccount: CN.ACCT, directConnectGatewayState: 'pending' };
  L.dx.gws.push(g); CN.pend(L, g, 'directConnectGatewayState', 'available', 1); return { directConnectGateway: g };
};
DX['describe-direct-connect-gateways'] = (S, a) => ({ directConnectGateways: S.L.dx.gws.filter(g => !a['direct-connect-gateway-id'] || g.directConnectGatewayId === a['direct-connect-gateway-id']) });
DX['create-transit-virtual-interface'] = (S, a) => {
  const L = S.L; req(a, 'connection-id', 'new-transit-virtual-interface'); const conn = L.dx.conns.find(c => c.connectionId === a['connection-id']); if (!conn) throw new DxErr(`Connection ${a['connection-id']} does not exist.`);
  const n = typeof a['new-transit-virtual-interface'] === 'string' ? shorthand(a['new-transit-virtual-interface']) : a['new-transit-virtual-interface'];
  for (const k of ['virtualInterfaceName', 'vlan', 'asn']) if (n[k] == null) throw new UseErr(`\nParameter validation failed:\nMissing required parameter in newTransitVirtualInterface: "${k}"`);
  if (+n.vlan !== conn.vlan) throw new DxErr(`Hosted connection ${conn.connectionId} is provisioned on VLAN ${conn.vlan}. The virtual interface must use VLAN ${conn.vlan}.`);
  if (L.dx.vifs.some(v => v.connectionId === conn.connectionId && v.vlan === +n.vlan)) throw new DxErr(`VLAN ${n.vlan} is already in use on ${conn.connectionId}.`);
  if (!n.directConnectGatewayId) throw new DxErr('A transit virtual interface must be attached to a Direct Connect gateway (directConnectGatewayId).');
  const gw = dxGw(L, n.directConnectGatewayId);
  const amz = n.amazonAddress || '169.254.' + (hash(conn.connectionId) % 250) + '.1/30', cus = n.customerAddress || amz.replace(/\.1\/30$/, '.2/30');
  [amz, cus].forEach(x => { const c = pc(x); if (!c || c.len > 30) throw new DxErr(`Invalid peer address ${x}.`); });
  if (!inC(cus.split('/')[0], pc(amz))) throw new DxErr('amazonAddress and customerAddress must be in the same subnet.');
  if (n.authKey != null && (String(n.authKey).length < 6 || String(n.authKey).length > 80)) throw new DxErr('BGP authentication key must be between 6 and 80 characters.');
  const mtu = n.mtu != null ? +n.mtu : 1500; if (![1500, 8500].includes(mtu)) throw new DxErr(`MTU ${mtu} is not supported for transit virtual interfaces. Valid values: 1500, 8500.`);
  const v = { ownerAccount: CN.ACCT, virtualInterfaceId: 'dxvif-' + hex('vif' + L.seq, 8), location: conn.location, connectionId: conn.connectionId, virtualInterfaceType: 'transit', virtualInterfaceName: n.virtualInterfaceName, vlan: +n.vlan, asn: +n.asn, amazonSideAsn: gw.amazonSideAsn, authKey: n.authKey != null ? String(n.authKey) : 'Dx' + hex('ak' + L.seq, 22), amazonAddress: amz, customerAddress: cus, addressFamily: n.addressFamily || 'ipv4', virtualInterfaceState: 'pending', mtu, jumboFrameCapable: true, directConnectGatewayId: gw.directConnectGatewayId, region: CN.REGION, awsDeviceV2: conn.awsDeviceV2, siteLinkEnabled: false, tags: [] };
  L.seq++; L.dx.vifs.push(v); CN.pend(L, v, 'virtualInterfaceState', 'available', 1);
  return { virtualInterface: vifView(L, v) };
};
function vifView(L, v) {
  const c = CN.compute(L); const b = c.vifBgp[v.virtualInterfaceId] || {}; const o = Object.assign({}, v);
  if (v.virtualInterfaceState === 'available' && !b.l2) o.virtualInterfaceState = 'down';
  o.bgpPeers = [{ bgpPeerId: 'dxpeer-' + hex('p' + v.virtualInterfaceId, 8), asn: v.asn, authKey: v.authKey, addressFamily: v.addressFamily, amazonAddress: v.amazonAddress, customerAddress: v.customerAddress, bgpPeerState: 'available', bgpStatus: b.up ? 'up' : 'down', awsDeviceV2: v.awsDeviceV2 }];
  return o;
}
DX['describe-virtual-interfaces'] = (S, a) => ({ virtualInterfaces: S.L.dx.vifs.filter(v => (!a['virtual-interface-id'] || v.virtualInterfaceId === a['virtual-interface-id']) && (!a['connection-id'] || v.connectionId === a['connection-id'])).map(v => vifView(S.L, v)) });
DX['describe-direct-connect-gateway-attachments'] = (S, a) => ({ directConnectGatewayAttachments: S.L.dx.vifs.filter(v => !a['direct-connect-gateway-id'] || v.directConnectGatewayId === a['direct-connect-gateway-id']).map(v => ({ directConnectGatewayId: v.directConnectGatewayId, virtualInterfaceId: v.virtualInterfaceId, virtualInterfaceRegion: CN.REGION, virtualInterfaceOwnerAccount: CN.ACCT, attachmentState: 'attached', attachmentType: 'TransitVirtualInterface' })) });
const prefixesArg = v => list(v).map(x => typeof x === 'string' ? shorthand(x) : x).flat().map(o => { const c = pc(o.cidr); if (!c || c.host) throw new DxErr(`Invalid prefix ${o.cidr}.`); return { cidr: c.s }; });
DX['create-direct-connect-gateway-association'] = (S, a) => {
  const L = S.L; req(a, 'direct-connect-gateway-id', 'gateway-id'); const g = dxGw(L, a['direct-connect-gateway-id']); const t = tgwById(L, a['gateway-id']);
  if (+t.Options.AmazonSideAsn === +g.amazonSideAsn) throw new DxErr(`The ASN of the transit gateway (${t.Options.AmazonSideAsn}) must be different from the ASN of the Direct Connect gateway (${g.amazonSideAsn}).`);
  const pre = prefixesArg(a['add-allowed-prefixes-to-direct-connect-gateway']); if (!pre.length) throw new DxErr('Allowed prefixes must be specified when associating a Direct Connect gateway with a transit gateway.');
  if (pre.length > 200) throw new DxErr('A maximum of 200 allowed prefixes is supported for a transit gateway association.');
  if (L.dx.assocs.some(x => x.directConnectGatewayId === g.directConnectGatewayId && x.associatedGateway.id === t.TransitGatewayId)) throw new DxErr(`Direct Connect gateway ${g.directConnectGatewayId} is already associated with ${t.TransitGatewayId}.`);
  const as = { directConnectGatewayId: g.directConnectGatewayId, directConnectGatewayOwnerAccount: CN.ACCT, associationState: 'associating', associationId: CN.uuid(L), allowedPrefixesToDirectConnectGateway: pre, associatedGateway: { id: t.TransitGatewayId, type: 'transitGateway', ownerAccount: CN.ACCT, region: CN.REGION } };
  L.dx.assocs.push(as); CN.pend(L, as, 'associationState', 'associated', 2);
  const att = mkAtt(L, t, 'direct-connect-gateway', g.directConnectGatewayId, []); tgwDefaults(L, t, att); CN.pend(L, att, 'State', 'available', 2);
  return { directConnectGatewayAssociation: as };
};
DX['describe-direct-connect-gateway-associations'] = (S, a) => ({ directConnectGatewayAssociations: S.L.dx.assocs.filter(x => (!a['direct-connect-gateway-id'] || x.directConnectGatewayId === a['direct-connect-gateway-id']) && (!a['association-id'] || x.associationId === a['association-id'])) });
DX['update-direct-connect-gateway-association'] = (S, a) => {
  const L = S.L; req(a, 'association-id'); const as = L.dx.assocs.find(x => x.associationId === a['association-id']); if (!as) throw new DxErr(`Association ${a['association-id']} does not exist.`);
  const add = prefixesArg(a['add-allowed-prefixes-to-direct-connect-gateway']), rem = prefixesArg(a['remove-allowed-prefixes-to-direct-connect-gateway']);
  for (const r of rem) if (!as.allowedPrefixesToDirectConnectGateway.some(x => x.cidr === r.cidr)) throw new DxErr(`Prefix ${r.cidr} is not an allowed prefix of association ${as.associationId}.`);
  as.allowedPrefixesToDirectConnectGateway = as.allowedPrefixesToDirectConnectGateway.filter(x => !rem.some(r => r.cidr === x.cidr)).concat(add.filter(x => !as.allowedPrefixesToDirectConnectGateway.some(y => y.cidr === x.cidr)));
  as.associationState = 'updating'; CN.pend(L, as, 'associationState', 'associated', 1); return { directConnectGatewayAssociation: as };
};

// ===================================================================== Route 53 (zones privées) et Route 53 Resolver
const R53 = {}, RSV = {};
const zoneOf = (L, id) => { const z = L.r53.zones.find(x => x.Id === id || x.Id === '/hostedzone/' + id); if (!z) throw new ApiErr('NoSuchHostedZone', `No hosted zone found with ID: ${String(id).replace('/hostedzone/', '')}`); return z; };
const chg = L => ({ Id: '/change/C' + hex('chg' + (L.seq++), 20).toUpperCase(), Status: 'PENDING', SubmittedAt: iso(L) });
R53['create-hosted-zone'] = (S, a) => {
  const L = S.L; req(a, 'name', 'caller-reference'); const name = String(a.name).replace(/\.?$/, '.');
  if (L.r53.zones.some(z => z.CallerReference === a['caller-reference'])) throw new ApiErr('HostedZoneAlreadyExists', `A hosted zone has already been created with the specified caller reference.`);
  const cfg = a['hosted-zone-config'] ? (typeof a['hosted-zone-config'] === 'string' ? shorthand(a['hosted-zone-config']) : a['hosted-zone-config']) : {};
  const vpc = a.vpc ? (typeof a.vpc === 'string' ? shorthand(a.vpc) : a.vpc) : null; const priv = !!vpc || asBool(cfg.PrivateZone);
  if (priv && !vpc) throw new ApiErr('InvalidInput', 'When you\'re creating a private hosted zone (when you specify true for PrivateZone), you must also specify values for VPCId and VPCRegion.');
  if (!priv) throw new ApiErr('InvalidInput', 'La zone publique aurora-sport.fr est gérée par Ondalis : ce laboratoire ne crée que des zones privées (fournis --vpc).');
  if (vpc) getVpc(L, vpc.VPCId);
  const z = { Id: '/hostedzone/Z0' + hex('z' + L.seq++, 18).toUpperCase(), Name: name, CallerReference: a['caller-reference'], Config: { Comment: cfg.Comment, PrivateZone: true }, ResourceRecordSetCount: 2, _vpcs: [{ VPCRegion: vpc.VPCRegion || CN.REGION, VPCId: vpc.VPCId }], _rr: [] };
  L.r53.zones.push(z); return { Location: `https://route53.amazonaws.com/2013-04-01/hostedzone/${z.Id.split('/').pop()}`, HostedZone: z, ChangeInfo: chg(L), VPC: z._vpcs[0] };
};
R53['list-hosted-zones'] = S => ({ HostedZones: S.L.r53.zones.map(z => Object.assign({}, z, { ResourceRecordSetCount: 2 + z._rr.length })), IsTruncated: false, MaxItems: '100' });
R53['get-hosted-zone'] = (S, a) => { req(a, 'id'); const z = zoneOf(S.L, a.id); return { HostedZone: z, VPCs: z._vpcs }; };
R53['associate-vpc-with-hosted-zone'] = (S, a) => {
  const L = S.L; req(a, 'hosted-zone-id', 'vpc'); const z = zoneOf(L, a['hosted-zone-id']); const vpc = typeof a.vpc === 'string' ? shorthand(a.vpc) : a.vpc; getVpc(L, vpc.VPCId);
  if (z._vpcs.some(v => v.VPCId === vpc.VPCId)) throw new ApiErr('ConflictingDomainExists', `The VPC ${vpc.VPCId} in ${vpc.VPCRegion || CN.REGION} region has already been associated with the hosted zone ${z.Id.split('/').pop()} with the same domain name.`);
  z._vpcs.push({ VPCRegion: vpc.VPCRegion || CN.REGION, VPCId: vpc.VPCId }); return { ChangeInfo: chg(L) };
};
R53['change-resource-record-sets'] = (S, a) => {
  const L = S.L; req(a, 'hosted-zone-id', 'change-batch'); const z = zoneOf(L, a['hosted-zone-id']); let b = a['change-batch'];
  if (typeof b === 'string' && /^file:\/\//.test(b)) { const f = S.L.shell.files[b.slice(7).replace(/^\.\//, '')]; if (f == null) throw new UseErr(`\nError parsing parameter '--change-batch': Unable to load paramfile ${b}: [Errno 2] No such file or directory: '${b.slice(7)}'`); b = f; }
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { throw new UseErr(`\nError parsing parameter '--change-batch': Invalid JSON: ${e.message}\nJSON received: ${b}`); } }
  const errs = [];
  for (const c of b.Changes || []) {
    const r = c.ResourceRecordSet || {}; const n = String(r.Name || '').replace(/\.?$/, '.');
    if (!(n === z.Name || n.endsWith('.' + z.Name))) { errs.push(`RRSet with DNS name ${n} is not permitted in zone ${z.Name}`); continue; }
    const ex = z._rr.find(x => x.Name === n && x.Type === r.Type);
    if (c.Action === 'CREATE' && ex) errs.push(`Tried to create resource record set [name='${n}', type='${r.Type}'] but it already exists`);
    else if (c.Action === 'DELETE' && !ex) errs.push(`Tried to delete resource record set [name='${n}', type='${r.Type}'] but it was not found`);
    else if (!['CREATE', 'UPSERT', 'DELETE'].includes(c.Action)) errs.push(`Invalid action ${c.Action}`);
  }
  if (errs.length) throw new ApiErr('InvalidChangeBatch', '[' + errs.join(', ') + ']');
  for (const c of b.Changes) { const r = c.ResourceRecordSet; const n = String(r.Name).replace(/\.?$/, '.'); z._rr = z._rr.filter(x => !(x.Name === n && x.Type === r.Type)); if (c.Action !== 'DELETE') z._rr.push({ Name: n, Type: r.Type, TTL: +r.TTL || 300, ResourceRecords: r.ResourceRecords || [] }); }
  return { ChangeInfo: chg(L) };
};
R53['list-resource-record-sets'] = (S, a) => { req(a, 'hosted-zone-id'); const z = zoneOf(S.L, a['hosted-zone-id']); return { ResourceRecordSets: [{ Name: z.Name, Type: 'NS', TTL: 172800, ResourceRecords: ['ns-1536.awsdns-00.co.uk.', 'ns-0.awsdns-00.com.', 'ns-1024.awsdns-00.org.', 'ns-512.awsdns-00.net.'].map(Value => ({ Value })) }, { Name: z.Name, Type: 'SOA', TTL: 900, ResourceRecords: [{ Value: 'ns-1536.awsdns-00.co.uk. awsdns-hostmaster.amazon.com. 1 7200 900 1209600 86400' }] }].concat(z._rr), IsTruncated: false, MaxItems: '300' }; };
const epOf = (L, id) => { const e = L.r53.eps.find(x => x.Id === id); if (!e) throw new ApiErr('ResourceNotFoundException', `[RSLVR-00405] Can't find the resource with ID "${id}". Trace Id: "1-6750${hex('t' + id, 4)}-${hex('tr' + id, 24)}"`); return e; };
RSV['create-resolver-endpoint'] = (S, a) => {
  const L = S.L; req(a, 'creator-request-id', 'security-group-ids', 'direction', 'ip-addresses'); const dir = String(a.direction).toUpperCase(); if (!['INBOUND', 'OUTBOUND'].includes(dir)) throw new UseErr(`\nParameter validation failed:\nValue "${a.direction}" for parameter Direction is invalid. Valid values: INBOUND, OUTBOUND`);
  if (L.r53.eps.some(e => e.CreatorRequestId === a['creator-request-id'])) throw new ApiErr('ResourceExistsException', `[RSLVR-00701] A resource with the creator request ID "${a['creator-request-id']}" already exists.`);
  const ips = list(a['ip-addresses']).map(x => typeof x === 'string' ? shorthand(x) : x).flat(); if (ips.length < 2) throw new ApiErr('InvalidRequestException', '[RSLVR-00102] Resolver endpoints require at least two IP addresses. Specify IP addresses in at least two subnets for high availability.');
  const subs = ips.map(x => getSub(L, x.SubnetId)); const vpcId = subs[0].VpcId; if (subs.some(s => s.VpcId !== vpcId)) throw new ApiErr('InvalidParameterException', '[RSLVR-00103] All subnets must be in the same VPC.');
  const sgs = list(a['security-group-ids']); sgs.forEach(g => { const x = getSg(L, g); if (x.VpcId !== vpcId) throw new ApiErr('InvalidParameterException', `[RSLVR-00104] Security group ${g} does not belong to VPC ${vpcId}.`); });
  const out = ips.map((x, i) => { const s = subs[i]; let ip = x.Ip; const c = pc(s.CidrBlock); if (ip) { if (!inC(ip, c) || ip2n(ip) - c.n < 4) throw new ApiErr('InvalidParameterException', `[RSLVR-00105] IP address ${ip} is not a valid address in subnet ${s.SubnetId}.`); if (CN.hosts(L).some(h => h.ip === ip)) throw new ApiErr('InvalidRequestException', `[RSLVR-00106] IP address ${ip} is already in use.`); } else ip = n2ip(c.n + 50 + L.r53.eps.length * 3 + i); return { IpId: 'rni-' + hex('rni' + ip, 17), SubnetId: s.SubnetId, Ip: ip, Status: 'ATTACHED', StatusMessage: 'This IP address is operational.' }; });
  const id = `rslvr-${dir === 'INBOUND' ? 'in' : 'out'}-${hex('ep' + L.seq++, 17)}`;
  const e = { Id: id, CreatorRequestId: a['creator-request-id'], Arn: `arn:aws:route53resolver:${CN.REGION}:${CN.ACCT}:resolver-endpoint/${id}`, Name: a.name || undefined, SecurityGroupIds: sgs, Direction: dir, IpAddressCount: out.length, HostVPCId: vpcId, Status: 'CREATING', StatusMessage: '[Trace id: ...] Creating the Resolver Endpoint', CreationTime: iso(L), ModificationTime: iso(L), ResolverEndpointType: 'IPV4', Protocols: ['Do53'], _ips: out };
  L.r53.eps.push(e); CN.pend(L, e, 'Status', 'OPERATIONAL', 2); return { ResolverEndpoint: e };
};
const epView = e => Object.assign({}, e, { StatusMessage: e.Status === 'OPERATIONAL' ? 'This Resolver Endpoint is operational.' : e.StatusMessage });
RSV['list-resolver-endpoints'] = S => ({ MaxResults: 10, ResolverEndpoints: S.L.r53.eps.map(epView) });
RSV['get-resolver-endpoint'] = (S, a) => { req(a, 'resolver-endpoint-id'); return { ResolverEndpoint: epView(epOf(S.L, a['resolver-endpoint-id'])) }; };
RSV['list-resolver-endpoint-ip-addresses'] = (S, a) => { req(a, 'resolver-endpoint-id'); const e = epOf(S.L, a['resolver-endpoint-id']); return { MaxResults: 10, IpAddresses: e._ips }; };
RSV['create-resolver-rule'] = (S, a) => {
  const L = S.L; req(a, 'creator-request-id', 'rule-type', 'domain-name'); const ty = String(a['rule-type']).toUpperCase(); if (!['FORWARD', 'SYSTEM', 'RECURSIVE'].includes(ty)) throw new UseErr(`\nParameter validation failed:\nValue "${a['rule-type']}" for parameter RuleType is invalid. Valid values: FORWARD, SYSTEM, RECURSIVE`);
  if (ty === 'FORWARD') req(a, 'resolver-endpoint-id', 'target-ips');
  const ep = a['resolver-endpoint-id'] ? epOf(L, a['resolver-endpoint-id']) : null; if (ep && ep.Direction !== 'OUTBOUND') throw new ApiErr('InvalidRequestException', `[RSLVR-00303] Resolver rule must reference an outbound endpoint. ${ep.Id} is an inbound endpoint.`);
  const tg = list(a['target-ips']).map(x => typeof x === 'string' ? shorthand(x) : x).flat().map(t => { if (ip2n(t.Ip) == null) throw new ApiErr('InvalidParameterException', `[RSLVR-00304] Invalid target IP ${t.Ip}.`); return { Ip: t.Ip, Port: t.Port != null ? +t.Port : 53, Protocol: 'Do53' }; });
  const dn = String(a['domain-name']).replace(/\.?$/, '.');
  if (L.r53.rules.some(r => r.DomainName === dn && r.RuleType === ty)) throw new ApiErr('ResourceExistsException', `[RSLVR-00305] A rule for domain ${dn} already exists.`);
  const id = 'rslvr-rr-' + hex('rr' + L.seq++, 17);
  const r = { Id: id, CreatorRequestId: a['creator-request-id'], Arn: `arn:aws:route53resolver:${CN.REGION}:${CN.ACCT}:resolver-rule/${id}`, DomainName: dn, Status: 'COMPLETE', StatusMessage: '[Trace id: ...] Successfully created Resolver Rule.', RuleType: ty, Name: a.name || undefined, TargetIps: tg, ResolverEndpointId: ep ? ep.Id : undefined, OwnerId: CN.ACCT, ShareStatus: 'NOT_SHARED', CreationTime: iso(L), ModificationTime: iso(L) };
  L.r53.rules.push(r); return { ResolverRule: r };
};
const SYSRULE = { Id: 'rslvr-autodefined-rr-internet-resolver', CreatorRequestId: '', Arn: `arn:aws:route53resolver:eu-west-3:${CN.ACCT}:autodefined-rule/rslvr-autodefined-rr-internet-resolver`, DomainName: '.', Status: 'COMPLETE', RuleType: 'RECURSIVE', Name: 'Internet Resolver', OwnerId: 'Route 53 Resolver', ShareStatus: 'NOT_SHARED' };
RSV['list-resolver-rules'] = S => ({ MaxResults: 10, ResolverRules: [SYSRULE].concat(S.L.r53.rules) });
RSV['associate-resolver-rule'] = (S, a) => {
  const L = S.L; req(a, 'resolver-rule-id', 'vpc-id'); const r = L.r53.rules.find(x => x.Id === a['resolver-rule-id']); if (!r) throw new ApiErr('ResourceNotFoundException', `[RSLVR-00703] Resolver rule with ID "${a['resolver-rule-id']}" does not exist.`); getVpc(L, a['vpc-id']);
  if (L.r53.rassoc.some(x => x.ResolverRuleId === r.Id && x.VPCId === a['vpc-id'])) throw new ApiErr('InvalidRequestException', `[RSLVR-00801] The resolver rule ${r.Id} is already associated with the VPC ${a['vpc-id']}.`);
  const x = { Id: 'rslvr-rrassoc-' + hex('ra' + L.seq++, 17), ResolverRuleId: r.Id, Name: a.name || undefined, VPCId: a['vpc-id'], Status: 'CREATING', StatusMessage: '[Trace id: ...] Creating Association' };
  L.r53.rassoc.push(x); CN.pend(L, x, 'Status', 'COMPLETE', 1); return { ResolverRuleAssociation: x };
};
RSV['disassociate-resolver-rule'] = (S, a) => { const L = S.L; req(a, 'vpc-id', 'resolver-rule-id'); const x = L.r53.rassoc.find(y => y.ResolverRuleId === a['resolver-rule-id'] && y.VPCId === a['vpc-id']); if (!x) throw new ApiErr('ResourceNotFoundException', `[RSLVR-00802] The resolver rule ${a['resolver-rule-id']} is not associated with the VPC ${a['vpc-id']}.`); L.r53.rassoc = L.r53.rassoc.filter(y => y !== x); return { ResolverRuleAssociation: Object.assign({}, x, { Status: 'DELETING' }) }; };
RSV['list-resolver-rule-associations'] = S => ({ MaxResults: 10, ResolverRuleAssociations: S.L.r53.rassoc });
const STS = { 'get-caller-identity': () => ({ UserId: 'AROAV7Z3QK2LX4N5P6R7S:quentin', Account: CN.ACCT, Arn: `arn:aws:sts::${CN.ACCT}:assumed-role/AuroraNetworkAdmin/quentin` }) };
const AWS = { ec2: EC2, directconnect: DX, route53: R53, route53resolver: RSV, sts: STS };
const OPNAME = s => s.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join('').replace(/Vpc/g, 'Vpc');

function awsCli(S, args) {
  const L = S.L; S.cli = 'aws';
  if (!args.length || args[0] === 'help' || args[0] === '--help') return { out: 'AWS()\n\nNAME\n       aws -\n\nDESCRIPTION\n       The  AWS  Command  Line  Interface is a unified tool to manage your AWS\n       services.\n\nSYNOPSIS\n          aws [options] <command> <subcommand> [parameters]\n\n       Services disponibles dans ce laboratoire : ec2, directconnect, route53,\n       route53resolver, sts, configure.\n       « aws <service> help » liste les opérations simulées.' };
  if (args[0] === '--version') return { out: 'aws-cli/2.22.35 Python/3.12.6 Linux/6.8.0-49-generic exe/x86_64.ubuntu.24' };
  if (args[0] === 'configure') { if (args[1] === 'list') return { out: '      Name                    Value             Type    Location\n      ----                    -----             ----    --------\n   profile                <not set>             None    None\n access_key     ****************7Q2M         sso\n secret_key     ****************hT9x         sso\n    region                eu-west-3      config-file    ~/.aws/config' }; if (args[1] === 'get' && args[2] === 'region') return { out: 'eu-west-3' }; if (args[1] === 'get' && args[2] === 'output') return { out: 'json' }; return { out: 'Configuration gérée par AWS IAM Identity Center (aws sso login --profile aurora-net). Rien à modifier ici.' }; }
  const { g, a } = parseAws(args);
  const svc = g._[0], op = g._[1];
  const table = AWS[svc];
  if (!table) return { out: `${USAGE}\naws: error: argument command: Invalid choice, valid choices are:\n\n${Object.keys(AWS).concat('configure').join('                                      | ').replace(/(([^|]*\|){1}[^|]*)\| /g, '$1\n')}\n`, err: 252 };
  if (!op || op === 'help') return { out: `${svc.toUpperCase()}()\n\nAVAILABLE COMMANDS (simulées)\n` + Object.keys(table).filter(k => k !== 'wait').sort().map(k => '       o ' + k).join('\n') + (table.wait ? '\n       o wait' : '') };
  const fn = table[op];
  if (!fn) { const valid = Object.keys(table).sort(); return { out: `${USAGE}\naws: error: argument operation: Invalid choice, valid choices are:\n\n${valid.reduce((acc, k, i) => acc + (i % 2 ? '| ' + k + '\n' : k.padEnd(41)), '').replace(/\s+$/, '')}\n`, err: 252 }; }
  if (a.help === true || g._[2] === 'help') return { out: `${op.toUpperCase()}()\n\nNAME\n       ${op} -\n\nSYNOPSIS\n            ${op}\n       Consulte la documentation officielle « aws ${svc} ${op} help » : les options standards sont prises en charge (--query, --output, --filters, --tag-specifications…).` };
  if (g.region && g.region !== true && g.region !== CN.REGION) return { out: `\nCould not connect to the endpoint URL: "https://${svc}.${g.region}.amazonaws.com/"\n(ce laboratoire ne simule que la région eu-west-3)`, err: 255 };
  if (a['dry-run']) return { out: `\nAn error occurred (DryRunOperation) when calling the ${OPNAME(op)} operation: Request would have succeeded, but DryRun flag is set.`, err: 254 };
  CN.settle(L);
  let res;
  try { res = fn(S, a, g); }
  catch (e) {
    if (e instanceof ApiErr) return { out: `\nAn error occurred (${e.code}) when calling the ${OPNAME(op)} operation: ${e.message}`, err: 254 };
    if (e instanceof UseErr) return { out: e.message, err: e.code };
    throw e;
  }
  if (res && res.__err) return { out: res.msg, err: res.__err };
  L.ev.push({ k: 'aws', svc, op });
  return render(S, res, g.output && g.output !== true ? g.output : 'json', g.query && g.query !== true ? g.query : null, OPNAME(op));
}

// ===================================================================== Azure CLI (az 2.67)
class AzErr extends Error { constructor(code, msg, exit) { super(msg); this.code = code; this.exit = exit || 1; } }
const AZ_SHORT = { g: 'resource-group', n: 'name', o: 'output', l: 'location' };
function parseAz(args) {
  const a = {}, pos = []; let i = 0;
  while (i < args.length) {
    const t = args[i];
    if (/^--?[a-zA-Z]/.test(t)) {
      let k = t.replace(/^--?/, ''); if (t[1] !== '-') k = AZ_SHORT[k] || k; let v; const eq = k.indexOf('=');
      if (eq > 0) { v = k.slice(eq + 1); k = k.slice(0, eq); i++; }
      else { const vals = []; i++; while (i < args.length && !/^--?[a-zA-Z]/.test(args[i])) vals.push(args[i++]); v = vals.length === 0 ? true : vals.length === 1 ? vals[0] : vals; }
      if (a[k] != null && k === 'set') a[k] = [].concat(a[k], v); else a[k] = v;
    } else { pos.push(t); i++; }
  }
  return { a, pos };
}
const azReq = (a, ...ks) => { const miss = ks.filter(k => a[k] == null || a[k] === true); if (miss.length) throw new AzErr(null, `the following arguments are required: ${miss.map(k => ({ 'resource-group': '--resource-group/-g', name: '--name/-n' })[k] || '--' + k).join(', ')}`, 2); };
const azBool = (v, d) => v == null ? d : v === true ? true : /^(true|1|yes)$/i.test(String(v));
const rgOk = (L, rg) => { if (!L.az.rgs.some(r => r.name.toLowerCase() === String(rg).toLowerCase())) throw new AzErr('ResourceGroupNotFound', `Resource group '${rg}' could not be found.`, 3); };
const nf = (type, name, rg) => new AzErr('ResourceNotFound', `The Resource 'Microsoft.Network/${type}/${name}' under resource group '${rg}' was not found. For more details please go to https://aka.ms/ARMResourceNotFoundFix`, 3);
function vnetIn(L, rg, name) { rgOk(L, rg); const v = L.az.vnets.find(x => x.name.toLowerCase() === String(name).toLowerCase() && x.resourceGroup.toLowerCase() === String(rg).toLowerCase()); if (!v) throw nf('virtualNetworks', name, rg); return v; }
function rtIn(L, rg, name) { rgOk(L, rg); const t = AZR.rt(L, name); if (!t || (!/^\//.test(name) && t.resourceGroup.toLowerCase() !== String(rg).toLowerCase())) throw nf('routeTables', name, rg); return t; }
function refreshPeerings(L) {
  for (const v of L.az.vnets) for (const p of v.virtualNetworkPeerings) {
    const rv = AZR.vnetById(L, p.remoteVirtualNetwork.id);
    if (!rv) { p.peeringState = 'Disconnected'; continue; }
    const back = rv.virtualNetworkPeerings.find(x => AZR.vnetById(L, x.remoteVirtualNetwork.id) === v);
    p.peeringState = back ? 'Connected' : (p._wasConnected ? 'Disconnected' : 'Initiated'); if (back) p._wasConnected = true;
    p.remoteAddressSpace = { addressPrefixes: rv.addressSpace.addressPrefixes.slice() }; p.peeringSyncLevel = p.peeringState === 'Connected' ? 'FullyInSync' : 'RemoteNotInSync';
  }
}
const AZ = {};
AZ['account show'] = () => ({ environmentName: 'AzureCloud', homeTenantId: '6c1f0a2e-9b3d-4f8e-a7c5-2d4b8e1f0c93', id: CN.SUB, isDefault: true, managedByTenants: [], name: 'Aurora-Production', state: 'Enabled', tenantDefaultDomain: 'aurorasport.onmicrosoft.com', tenantDisplayName: 'Aurora', tenantId: '6c1f0a2e-9b3d-4f8e-a7c5-2d4b8e1f0c93', user: { name: 'quentin@aurora-sport.fr', type: 'user' } });
AZ['group list'] = S => S.L.az.rgs.map(r => ({ id: `/subscriptions/${CN.SUB}/resourceGroups/${r.name}`, location: r.location, managedBy: null, name: r.name, properties: { provisioningState: 'Succeeded' }, tags: null, type: 'Microsoft.Resources/resourceGroups' }));
AZ['network vnet list'] = (S, a) => S.L.az.vnets.filter(v => !a['resource-group'] || v.resourceGroup.toLowerCase() === String(a['resource-group']).toLowerCase());
AZ['network vnet show'] = (S, a) => { azReq(a, 'resource-group', 'name'); return vnetIn(S.L, a['resource-group'], a.name); };
AZ['network vnet create'] = (S, a) => {
  const L = S.L; azReq(a, 'resource-group', 'name'); rgOk(L, a['resource-group']); if (AZR.vnet(L, a.name)) throw new AzErr('InUseVirtualNetwork', `Virtual network ${a.name} already exists.`);
  const pre = list(a['address-prefixes'] || '10.0.0.0/16').map(x => { const c = pc(x); if (!c) throw new AzErr('InvalidAddressPrefixFormat', `Address prefix ${x} for resource ... is not formatted correctly. It should follow CIDR notation, for example 10.0.0.0/24.`); return c.s; });
  const v = AZR.mkVnet(L, a['resource-group'], a.name, pre, a.location);
  if (a['subnet-name']) AZR.mkSubnet(v, a['subnet-name'], list(a['subnet-prefixes'])[0] || pre[0]);
  return { newVNet: v };
};
AZ['network vnet subnet list'] = (S, a) => { azReq(a, 'resource-group', 'vnet-name'); return vnetIn(S.L, a['resource-group'], a['vnet-name']).subnets; };
AZ['network vnet subnet show'] = (S, a) => { azReq(a, 'resource-group', 'vnet-name', 'name'); const v = vnetIn(S.L, a['resource-group'], a['vnet-name']); const s = v.subnets.find(x => x.name === a.name); if (!s) throw nf('virtualNetworks/' + v.name + '/subnets', a.name, a['resource-group']); return s; };
AZ['network vnet subnet update'] = (S, a) => {
  const L = S.L; azReq(a, 'resource-group', 'vnet-name', 'name'); const v = vnetIn(L, a['resource-group'], a['vnet-name']); const s = v.subnets.find(x => x.name === a.name); if (!s) throw nf('virtualNetworks/' + v.name + '/subnets', a.name, a['resource-group']);
  if (a['route-table'] != null) { if (a['route-table'] === '' || a['route-table'] === '""' || a['route-table'] === 'null') delete s.routeTable; else { const t = rtIn(L, a['resource-group'], a['route-table']); if (t.location !== v.location) throw new AzErr('InvalidResourceLocation', 'Route table and subnet must be in the same region.'); s.routeTable = { id: t.id, resourceGroup: t.resourceGroup }; } }
  if (a.remove === 'routeTable') delete s.routeTable;
  return s;
};
AZ['network vnet peering list'] = (S, a) => { azReq(a, 'resource-group', 'vnet-name'); refreshPeerings(S.L); return vnetIn(S.L, a['resource-group'], a['vnet-name']).virtualNetworkPeerings; };
AZ['network vnet peering show'] = (S, a) => { azReq(a, 'resource-group', 'vnet-name', 'name'); refreshPeerings(S.L); const v = vnetIn(S.L, a['resource-group'], a['vnet-name']); const p = v.virtualNetworkPeerings.find(x => x.name === a.name); if (!p) throw nf('virtualNetworks/' + v.name + '/virtualNetworkPeerings', a.name, a['resource-group']); return p; };
function peeringChecks(L, v, p) {
  const rv = AZR.vnetById(L, p.remoteVirtualNetwork.id);
  if (rv && v.addressSpace.addressPrefixes.some(x => rv.addressSpace.addressPrefixes.some(y => ovl(x, y)))) throw new AzErr('VnetAddressSpacesOverlap', `Cannot create or update peering ${p.id}. Virtual networks ${v.id} and ${rv.id} cannot be peered because their address spaces overlap. Overlapping address prefixes: ${v.addressSpace.addressPrefixes.filter(x => rv.addressSpace.addressPrefixes.some(y => ovl(x, y))).join(', ')}`);
  if (p.useRemoteGateways) {
    const hasGw = L.az.gws.some(g => rv && g.vnet === rv.name);
    if (!hasGw) throw new AzErr('RemoteVnetHasNoGateways', `Peering ${p.id} cannot have UseRemoteGateways flag set to true because remote virtual network ${rv ? rv.id : p.remoteVirtualNetwork.id} referenced by the peering does not have any gateways.`);
    const back = rv.virtualNetworkPeerings.find(x => AZR.vnetById(L, x.remoteVirtualNetwork.id) === v);
    if (!back || !back.allowGatewayTransit) throw new AzErr('RemotePeeringDoesNotAllowGatewayTransit', `Peering ${p.id} cannot have UseRemoteGateways flag set to true because the remote peering ${back ? back.id : '(absent : crée d\'abord le peering côté hub avec --allow-gateway-transit)'} does not have AllowGatewayTransit flag set to true.`);
  }
  if (p.allowGatewayTransit && !L.az.gws.some(g => g.vnet === v.name)) throw new AzErr('VirtualNetworkGatewayNotFound', `Peering ${p.id} cannot have AllowGatewayTransit flag set to true because virtual network ${v.id} does not have any gateways.`);
}
AZ['network vnet peering create'] = (S, a) => {
  const L = S.L; azReq(a, 'resource-group', 'name', 'vnet-name', 'remote-vnet'); const v = vnetIn(L, a['resource-group'], a['vnet-name']);
  const rv = /^\//.test(a['remote-vnet']) ? AZR.vnetById(L, a['remote-vnet']) : L.az.vnets.find(x => x.name === a['remote-vnet'] && x.resourceGroup === v.resourceGroup);
  if (!rv) throw new AzErr('InvalidResourceReference', `Resource ${/^\//.test(a['remote-vnet']) ? a['remote-vnet'] : azIdOf(v.resourceGroup, a['remote-vnet'])} referenced by resource ${v.id}/virtualNetworkPeerings/${a.name} was not found. Please make sure that the referenced resource exists, and that both resources are in the same region.`);
  if (v.virtualNetworkPeerings.some(x => x.name === a.name)) throw new AzErr('PeeringAlreadyExists', `Peering ${a.name} already exists.`);
  if (v.virtualNetworkPeerings.some(x => AZR.vnetById(L, x.remoteVirtualNetwork.id) === rv)) throw new AzErr('VnetAlreadyPeered', `Virtual network ${v.id} is already peered with ${rv.id}.`);
  const p = { allowForwardedTraffic: azBool(a['allow-forwarded-traffic'], false), allowGatewayTransit: azBool(a['allow-gateway-transit'], false), allowVirtualNetworkAccess: azBool(a['allow-vnet-access'], true), doNotVerifyRemoteGateways: false, etag: 'W/"' + CN.uuid(L) + '"', id: v.id + '/virtualNetworkPeerings/' + a.name, name: a.name, peeringState: 'Initiated', peeringSyncLevel: 'RemoteNotInSync', provisioningState: 'Succeeded', remoteAddressSpace: { addressPrefixes: rv.addressSpace.addressPrefixes.slice() }, remoteVirtualNetwork: { id: rv.id, resourceGroup: rv.resourceGroup }, resourceGroup: v.resourceGroup, type: 'Microsoft.Network/virtualNetworks/virtualNetworkPeerings', useRemoteGateways: azBool(a['use-remote-gateways'], false) };
  peeringChecks(L, v, p); v.virtualNetworkPeerings.push(p); refreshPeerings(L); return p;
};
const azIdOf = (rg, n) => CN.azId(rg, 'virtualNetworks', n);
AZ['network vnet peering update'] = (S, a) => {
  const L = S.L; azReq(a, 'resource-group', 'vnet-name', 'name'); const v = vnetIn(L, a['resource-group'], a['vnet-name']); const p = v.virtualNetworkPeerings.find(x => x.name === a.name); if (!p) throw nf('virtualNetworks/' + v.name + '/virtualNetworkPeerings', a.name, a['resource-group']);
  const n = Object.assign({}, p);
  for (const s of list(a.set)) { const m = /^([A-Za-z.]+)=(.*)$/.exec(s); if (!m) throw new AzErr(null, `usage error: --set property.path=value (reçu « ${s} »)`, 2); const k = m[1].replace(/^properties\./, ''); if (!['useRemoteGateways', 'allowGatewayTransit', 'allowForwardedTraffic', 'allowVirtualNetworkAccess'].includes(k)) throw new AzErr(null, `Couldn't find '${k}' in ''. Available options: ['allowForwardedTraffic', 'allowGatewayTransit', 'allowVirtualNetworkAccess', 'useRemoteGateways']`, 2); n[k] = azBool(m[2], false); }
  for (const [flag, k] of [['allow-forwarded-traffic', 'allowForwardedTraffic'], ['allow-gateway-transit', 'allowGatewayTransit'], ['allow-vnet-access', 'allowVirtualNetworkAccess'], ['use-remote-gateways', 'useRemoteGateways']]) if (a[flag] != null) n[k] = azBool(a[flag], true);
  peeringChecks(L, v, n); Object.assign(p, n); refreshPeerings(L); return p;
};
AZ['network vnet peering delete'] = (S, a) => { const L = S.L; azReq(a, 'resource-group', 'vnet-name', 'name'); const v = vnetIn(L, a['resource-group'], a['vnet-name']); v.virtualNetworkPeerings = v.virtualNetworkPeerings.filter(x => x.name !== a.name); refreshPeerings(L); return null; };
AZ['network route-table create'] = (S, a) => {
  const L = S.L; azReq(a, 'resource-group', 'name'); rgOk(L, a['resource-group']); if (AZR.rt(L, a.name)) throw new AzErr('InUseRouteTable', `Route table ${a.name} already exists.`);
  const t = { disableBgpRoutePropagation: azBool(a['disable-bgp-route-propagation'], false), etag: 'W/"' + CN.uuid(L) + '"', id: CN.azId(a['resource-group'], 'routeTables', a.name), location: a.location || 'francecentral', name: a.name, provisioningState: 'Succeeded', resourceGroup: a['resource-group'], resourceGuid: CN.uuid(L), routes: [], type: 'Microsoft.Network/routeTables' };
  L.az.rts.push(t); return t;
};
AZ['network route-table update'] = (S, a) => { azReq(a, 'resource-group', 'name'); const t = rtIn(S.L, a['resource-group'], a.name); if (a['disable-bgp-route-propagation'] != null) t.disableBgpRoutePropagation = azBool(a['disable-bgp-route-propagation'], true); return t; };
AZ['network route-table list'] = (S, a) => S.L.az.rts.filter(t => !a['resource-group'] || t.resourceGroup.toLowerCase() === String(a['resource-group']).toLowerCase()).map(t => Object.assign({}, t, { subnets: S.L.az.vnets.flatMap(v => v.subnets.filter(s => s.routeTable && s.routeTable.id === t.id).map(s => ({ id: s.id, resourceGroup: s.resourceGroup }))) }));
AZ['network route-table show'] = (S, a) => { azReq(a, 'resource-group', 'name'); return rtIn(S.L, a['resource-group'], a.name); };
const HOPS = ['VirtualNetworkGateway', 'VnetLocal', 'Internet', 'VirtualAppliance', 'None'];
AZ['network route-table route create'] = (S, a) => {
  const L = S.L; azReq(a, 'resource-group', 'route-table-name', 'name', 'address-prefix', 'next-hop-type'); const t = rtIn(L, a['resource-group'], a['route-table-name']);
  const ty = HOPS.find(h => h.toLowerCase() === String(a['next-hop-type']).toLowerCase()); if (!ty) throw new AzErr(null, `argument --next-hop-type: invalid RouteNextHopType value: '${a['next-hop-type']}'\nAllowed values: ${HOPS.join(', ')}`, 2);
  const c = pc(a['address-prefix']); if (!c) throw new AzErr('InvalidAddressPrefixFormat', `Address prefix ${a['address-prefix']} is not formatted correctly.`);
  if (ty === 'VirtualAppliance' && !a['next-hop-ip-address']) throw new AzErr('NextHopIpAddressMissing', 'Next hop IP address is required for routes with next hop type VirtualAppliance.');
  if (ty !== 'VirtualAppliance' && a['next-hop-ip-address']) throw new AzErr('NextHopIpAddressNotAllowed', `Next hop IP address can only be specified for routes with next hop type VirtualAppliance.`);
  if (t.routes.some(r => r.addressPrefix === c.s && r.name !== a.name)) throw new AzErr('RouteConflict', `Route table ${t.name} already contains a route for ${c.s}.`);
  t.routes = t.routes.filter(r => r.name !== a.name);
  const r = { addressPrefix: c.s, etag: 'W/"' + CN.uuid(L) + '"', hasBgpOverride: false, id: t.id + '/routes/' + a.name, name: a.name, nextHopIpAddress: a['next-hop-ip-address'] || undefined, nextHopType: ty, provisioningState: 'Succeeded', resourceGroup: t.resourceGroup, type: 'Microsoft.Network/routeTables/routes' };
  t.routes.push(r); return r;
};
AZ['network route-table route list'] = (S, a) => { azReq(a, 'resource-group', 'route-table-name'); return rtIn(S.L, a['resource-group'], a['route-table-name']).routes; };
AZ['network route-table route delete'] = (S, a) => { azReq(a, 'resource-group', 'route-table-name', 'name'); const t = rtIn(S.L, a['resource-group'], a['route-table-name']); t.routes = t.routes.filter(r => r.name !== a.name); return null; };
const vmByNic = (L, rg, n) => { rgOk(L, rg); const vm = L.az.vms.find(v => v.nic === n && v.resourceGroup.toLowerCase() === String(rg).toLowerCase()); if (!vm) throw nf('networkInterfaces', n, rg); return vm; };
AZ['network nic list'] = (S, a) => S.L.az.vms.filter(v => !a['resource-group'] || v.resourceGroup === a['resource-group']).map(v => ({ name: v.nic, resourceGroup: v.resourceGroup, location: v.location, enableIPForwarding: false, ipConfigurations: [{ name: 'ipconfig1', privateIPAddress: v.ip, privateIPAllocationMethod: 'Static', subnet: { id: AZR.vnet(S.L, v.vnet).id + '/subnets/' + v.subnet } }], virtualMachine: { id: `/subscriptions/${CN.SUB}/resourceGroups/${v.resourceGroup}/providers/Microsoft.Compute/virtualMachines/${v.name}` } }));
AZ['network nic show'] = (S, a) => { azReq(a, 'resource-group', 'name'); vmByNic(S.L, a['resource-group'], a.name); return AZ['network nic list'](S, a).find(x => x.name === a.name); };
AZ['network nic show-effective-route-table'] = (S, a) => {
  const L = S.L; azReq(a, 'resource-group', 'name'); const vm = vmByNic(L, a['resource-group'], a.name);
  L.ev.push({ k: 'eff', nic: vm.nic });
  return { nextLink: null, value: CN.azEffective(L, vm.vnet, vm.subnet).map(r => ({ addressPrefix: r.addressPrefix, disableBgpRoutePropagation: false, name: r.name || null, nextHopIpAddress: r.nextHopIpAddress, nextHopType: r.nextHopType, source: r.source, state: r.state })) };
};
const effTable = v => tbl(['Source', 'State', 'Address Prefix', 'Next Hop Type', 'Next Hop IP'], ((v && v.value) || []).map(r => [r.source, r.state, r.addressPrefix.join(', '), r.nextHopType, (r.nextHopIpAddress || []).join(', ')]));
const peerTable = v => tbl(['AllowForwardedTraffic', 'AllowGatewayTransit', 'AllowVirtualNetworkAccess', 'Name', 'PeeringState', 'PeeringSyncLevel', 'ProvisioningState', 'ResourceGroup', 'UseRemoteGateways'], [].concat(v || []).map(p => [p.allowForwardedTraffic, p.allowGatewayTransit, p.allowVirtualNetworkAccess, p.name, p.peeringState, p.peeringSyncLevel, p.provisioningState, p.resourceGroup, p.useRemoteGateways].map(String)));
const routeTable = v => tbl(['AddressPrefix', 'HasBgpOverride', 'Name', 'NextHopIpAddress', 'NextHopType', 'ProvisioningState', 'ResourceGroup'], [].concat(v || []).map(r => [r.addressPrefix, String(r.hasBgpOverride), r.name, r.nextHopIpAddress || '', r.nextHopType, r.provisioningState, r.resourceGroup]));
const gwOf = (L, rg, n) => { rgOk(L, rg); const g = L.az.gws.find(x => x.name === n); if (!g) throw nf('virtualNetworkGateways', n, rg); return g; };
AZ['network vnet-gateway list'] = (S, a) => S.L.az.gws.filter(g => !a['resource-group'] || g.resourceGroup === a['resource-group']);
AZ['network vnet-gateway show'] = (S, a) => { azReq(a, 'resource-group', 'name'); return gwOf(S.L, a['resource-group'], a.name); };
AZ['network vnet-gateway list-learned-routes'] = (S, a) => {
  const L = S.L; azReq(a, 'resource-group', 'name'); const g = gwOf(L, a['resource-group'], a.name); const c = CN.compute(L); const hub = AZR.vnet(L, g.vnet);
  const v = hub.addressSpace.addressPrefixes.map(p => ({ asPath: '', localAddress: g.bgpSettings.bgpPeeringAddress, network: p, nextHop: null, origin: 'Network', sourcePeer: g.bgpSettings.bgpPeeringAddress, weight: 32768 })).concat(c.az.learned.map(r => ({ asPath: r.path.join(' '), localAddress: g.bgpSettings.bgpPeeringAddress, network: r.p, nextHop: r.nh, origin: r.origin, sourcePeer: r.src, weight: 32768 })));
  return { value: v };
};
const learnedTable = v => tbl(['Network', 'NextHop', 'Origin', 'SourcePeer', 'AsPath', 'Weight'], ((v && v.value) || []).map(r => [r.network, r.nextHop || '', r.origin, r.sourcePeer, r.asPath, r.weight]));
AZ['network vnet-gateway list-advertised-routes'] = (S, a) => { const L = S.L; azReq(a, 'resource-group', 'name', 'peer'); const g = gwOf(L, a['resource-group'], a.name); const c = CN.compute(L); return { value: c.az.adv.map(r => ({ asPath: r.path.join(' '), localAddress: g.bgpSettings.bgpPeeringAddress, network: r.p, nextHop: g.bgpSettings.bgpPeeringAddresses[0].customBgpIpAddresses[0], origin: 'Igp', sourcePeer: g.bgpSettings.bgpPeeringAddress, weight: 0 })) }; };
AZ['network vnet-gateway list-bgp-peer-status'] = (S, a) => { const L = S.L; azReq(a, 'resource-group', 'name'); gwOf(L, a['resource-group'], a.name); const c = CN.compute(L); return { value: L.az.lngs.filter(l => l.bgpSettings).map(l => { const st = Object.values(c.ios.nbrs).find(x => x.peer && x.peer.kind === 'azure'); const up = !!(st && st.state === 'Established'); return { asn: l.bgpSettings.asn, connectedDuration: up ? '00:42:18.4417290' : null, localAddress: '169.254.21.1', messagesReceived: up ? 214 : 0, messagesSent: up ? 221 : 0, neighbor: l.bgpSettings.bgpPeeringAddress, routesReceived: up ? (c.ios.adv[st.ip] || []).length : 0, state: up ? 'Connected' : 'Connecting' }; }) }; };
const bgpPeerTable = v => tbl(['Neighbor', 'ASN', 'State', 'ConnectedDuration', 'RoutesReceived', 'MessagesSent', 'MessagesReceived'], ((v && v.value) || []).map(r => [r.neighbor, r.asn, r.state, r.connectedDuration || '', r.routesReceived, r.messagesSent, r.messagesReceived]));
AZ['network local-network-gateway list'] = (S, a) => S.L.az.lngs.filter(g => !a['resource-group'] || g.resourceGroup === a['resource-group']);
AZ['network local-network-gateway show'] = (S, a) => { azReq(a, 'resource-group', 'name'); const g = S.L.az.lngs.find(x => x.name === a.name); if (!g) throw nf('localNetworkGateways', a.name, a['resource-group']); return g; };
const connView = (L, c) => { const st = CN.compute(L).az.conn[c.name] || {}; return Object.assign({}, c, { connectionStatus: st.status || 'Unknown', egressBytesTransferred: st.status === 'Connected' ? 48211375 : 0, ingressBytesTransferred: st.status === 'Connected' ? 61025944 : 0, sharedKey: undefined }); };
AZ['network vpn-connection list'] = (S, a) => S.L.az.conns.filter(c => !a['resource-group'] || c.resourceGroup === a['resource-group']).map(c => connView(S.L, c));
AZ['network vpn-connection show'] = (S, a) => { azReq(a, 'resource-group', 'name'); const c = S.L.az.conns.find(x => x.name === a.name); if (!c) throw nf('connections', a.name, a['resource-group']); return connView(S.L, c); };
AZ['network watcher show-next-hop'] = (S, a) => {
  const L = S.L; azReq(a, 'resource-group', 'vm', 'source-ip', 'dest-ip'); rgOk(L, a['resource-group']); const vm = L.az.vms.find(v => v.name === a.vm); if (!vm) throw new AzErr('ResourceNotFound', `The Resource 'Microsoft.Compute/virtualMachines/${a.vm}' under resource group '${a['resource-group']}' was not found.`, 3);
  if (a['source-ip'] !== vm.ip) throw new AzErr('InvalidSourceIp', `Source IP ${a['source-ip']} is not assigned to ${vm.name}.`);
  const eff = CN.azEffective(L, vm.vnet, vm.subnet).filter(r => r.state === 'Active').map(x => Object.assign({ p: x.addressPrefix[0] }, x)); const r = CN.lpm(eff, a['dest-ip']);
  const rt = AZR.vnet(L, vm.vnet).subnets.find(s => s.name === vm.subnet).routeTable;
  L.ev.push({ k: 'nexthop', vm: vm.name, dst: a['dest-ip'], type: r ? r.nextHopType : 'None' });
  return { nextHopIpAddress: r && r.nextHopIpAddress[0] ? r.nextHopIpAddress[0] : null, nextHopType: r ? r.nextHopType : 'None', routeTableId: r && r.source === 'User' && rt ? rt.id : 'System Route' };
};
AZ['vm list'] = (S, a) => S.L.az.vms.filter(v => !a['resource-group'] || v.resourceGroup === a['resource-group']).map(v => ({ name: v.name, resourceGroup: v.resourceGroup, location: v.location, hardwareProfile: { vmSize: v.size }, storageProfile: { osDisk: { osType: v.osType } }, powerState: v.powerState }));
AZ['vm list-ip-addresses'] = (S, a) => S.L.az.vms.filter(v => !a['resource-group'] || v.resourceGroup === a['resource-group']).map(v => ({ virtualMachine: { name: v.name, network: { privateIpAddresses: [v.ip], publicIpAddresses: [] }, resourceGroup: v.resourceGroup } }));
AZ['vm run-command invoke'] = (S, a) => {
  const L = S.L; azReq(a, 'resource-group', 'name', 'command-id'); rgOk(L, a['resource-group']); const vm = L.az.vms.find(v => v.name === a.name); if (!vm) throw new AzErr('ResourceNotFound', `The Resource 'Microsoft.Compute/virtualMachines/${a.name}' under resource group '${a['resource-group']}' was not found.`, 3);
  if (a['command-id'] !== 'RunShellScript') throw new AzErr('InvalidParameter', `Command id ${a['command-id']} is not valid for a Linux VM. Use RunShellScript.`);
  const scripts = a.scripts === true ? [] : [].concat(a.scripts || []).join(' ; ').split(/\s*;\s*/).filter(Boolean);
  const h = { name: vm.name, ip: vm.ip, dom: 'az', vnet: vm.vnet, subnet: vm.subnet };
  const outs = scripts.map(s => remoteRun(S, h, s, 'azureuser'));
  return { value: [{ code: 'ProvisioningState/succeeded', displayStatus: 'Provisioning succeeded', level: 'Info', message: `Enable succeeded: \n[stdout]\n${outs.map(o => o.out).join('\n')}\n\n[stderr]\n${outs.filter(o => o.err).map(o => o.errTxt || '').join('\n')}\n`, time: null }] };
};
const AZ_TABLES = { 'network nic show-effective-route-table': effTable, 'network vnet peering list': peerTable, 'network vnet peering show': v => peerTable([v]), 'network route-table route list': routeTable, 'network vnet-gateway list-learned-routes': learnedTable, 'network vnet-gateway list-advertised-routes': learnedTable, 'network vnet-gateway list-bgp-peer-status': bgpPeerTable };
const AZ_GROUPS = ['account', 'group', 'network', 'vm'];
function azCli(S, args) {
  const L = S.L; S.cli = 'az';
  if (!args.length || args[0] === '--help' || args[0] === '-h') return { out: '\nWelcome to Azure CLI!\n---------------------\nUse `az -h` to see available commands or go to https://aka.ms/cli.\n\nGroupes simulés : account, group, network (vnet, vnet peering, route-table, nic, vnet-gateway,\nlocal-network-gateway, vpn-connection, watcher), vm (list, run-command).' };
  if (args[0] === '--version' || args[0] === 'version') return { out: 'azure-cli                         2.67.0\n\ncore                              2.67.0\ntelemetry                          1.1.0\n\nPython location \'/opt/az/bin/python3\'\nPython (Linux) 3.12.7' };
  const { a, pos } = parseAz(args);
  let key = null; for (let n = Math.min(pos.length, 5); n >= 1; n--) { const k = pos.slice(0, n).join(' '); if (AZ[k]) { key = k; break; } }
  if (!key) {
    if (!AZ_GROUPS.includes(pos[0])) return { out: `ERROR: '${pos[0] || ''}' is misspelled or not recognized by the system.\n\nExamples from AI knowledge base:\naz network vnet list --resource-group rg-aurora-net --output table\nList virtual networks.\n\nhttps://aka.ms/cli_ref\nRead more about the command in reference docs`, err: 2 };
    const pre = pos.join(' '); const subs = [...new Set(Object.keys(AZ).filter(k => k.startsWith(pre + ' ')).map(k => k.slice(pre.length + 1).split(' ')[0]))];
    if (subs.length && !a.help) return { out: `\nGroup\n    az ${pre}\n\nSubgroups/Commands:\n${subs.map(s => '    ' + s).join('\n')}\n\nFor more specific examples, use: az find "az ${pre}"`, err: 0 };
    return { out: `ERROR: '${pos.slice(-1)[0]}' is misspelled or not recognized by the system.\n\nhttps://aka.ms/cli_ref`, err: 2 };
  }
  if (a.help === true) return { out: `\nCommand\n    az ${key}\n\nArguments\n    Consulte « az ${key} --help » dans la documentation : les arguments usuels sont pris en charge\n    (-g, -n, --query, -o table|json|tsv|yaml).` };
  CN.settle(L); let res;
  try { res = AZ[key](S, a); }
  catch (e) {
    if (e instanceof AzErr) return { out: e.code ? `ERROR: (${e.code}) ${e.message}\nCode: ${e.code}\nMessage: ${e.message}` : `ERROR: ${e.message}`, err: e.exit };
    if (e instanceof ApiErr || e instanceof UseErr) return { out: 'ERROR: ' + e.message, err: 1 };
    throw e;
  }
  L.ev.push({ k: 'az', cmd: key });
  return render(S, res, a.output && a.output !== true ? a.output : 'json', a.query && a.query !== true ? a.query : null, '', AZ_TABLES[key]);
}

// ===================================================================== outils réseau (ping, traceroute, dig, nslookup, ssh, ipcalc)
const RTT = (a, b) => (4 + (hash(a + b) % 90) / 10);
function resolveName(S, from, name) {
  if (ip2n(name) != null) return name; const L = S.L;
  const r = CN.resolveFrom(L, from, name.includes('.') ? name : name + '.aurora.local'); if (r.ok) return r.ips[0];
  const h = CN.hostByName(L, name); return h ? h.ip : null;
}
function toolPing(S, from, args) {
  const L = S.L; let cnt = 4, host = null;
  for (let i = 0; i < args.length; i++) { const t = args[i]; if (t === '-c') cnt = Math.max(1, Math.min(20, +args[++i] || 4)); else if (/^-[WIiswt]$/.test(t)) i++; else if (/^-/.test(t)) { /* options ignorées */ } else host = t; }
  if (!host) return { out: 'ping: usage error: Destination address required', err: 1 };
  const ip = resolveName(S, from, host); if (!ip) return { out: `ping: ${host}: Name or service not known`, err: 2 };
  const p = CN.ping(L, from, ip); L.ev.push({ k: 'ping', from: from.name, dst: ip, ok: p.ok, via: p.fwd ? p.fwd.via : [] });
  const base = RTT(from.ip, ip) + (p.fwd && p.fwd.via.includes('vpn') ? 6 : p.fwd && p.fwd.via.includes('dx') ? 2 : 0);
  const lines = [`PING ${host} (${ip}) 56(84) bytes of data.`];
  if (p.ok) for (let i = 1; i <= cnt; i++) lines.push(`64 bytes from ${ip}: icmp_seq=${i} ttl=${64 - Math.min(10, (p.fwd.hops || []).length)} time=${(base + (hash(ip + i) % 40) / 100).toFixed(2)} ms`);
  lines.push('', `--- ${host} ping statistics ---`, `${cnt} packets transmitted, ${p.ok ? cnt : 0} received, ${p.ok ? '0' : '100'}% packet loss, time ${(cnt - 1) * 1001 + 2}ms`);
  if (p.ok) lines.push(`rtt min/avg/max/mdev = ${base.toFixed(3)}/${(base + 0.2).toFixed(3)}/${(base + 0.41).toFixed(3)}/0.142 ms`);
  return { out: lines.join('\n'), err: p.ok ? 0 : 1 };
}
function toolTrace(S, from, args) {
  const L = S.L; const host = args.filter(x => !/^-/.test(x))[0]; if (!host) return { out: 'Usage:\n  traceroute [ -46dFITnreAUDV ] [ -f first_ttl ] [ -g gate,... ] [ -i device ] [ -m max_ttl ] host [ packetlen ]', err: 2 };
  const ip = resolveName(S, from, host); if (!ip) return { out: `${host}: Name or service not known\nCannot handle "host" cmdline arg \`${host}' on position 1 (argc 1)`, err: 2 };
  const p = CN.ping(L, from, ip); const f = p.fwd; L.ev.push({ k: 'traceroute', from: from.name, dst: ip, ok: p.ok, via: f.via });
  const lines = [`traceroute to ${host} (${ip}), 30 hops max, 60 byte packets`]; let n = 1; let t = 0.4;
  for (const h of f.hops) { if (/^TGW|^peering|^IGW|^point/.test(h.n)) { lines.push(`${String(n++).padStart(2)}  * * *`); continue; } if (!h.ip) continue; t += RTT(h.ip, ip) / 2; lines.push(`${String(n++).padStart(2)}  ${h.ip} (${h.ip})  ${t.toFixed(3)} ms  ${(t + 0.11).toFixed(3)} ms  ${(t + 0.07).toFixed(3)} ms`); }
  if (!p.ok) while (n <= 30) lines.push(`${String(n++).padStart(2)}  * * *`); // comme le vrai traceroute : jusqu'au TTL max
  return { out: lines.join('\n'), err: 0 };
}
function digOut(from, name, srv, r, short, type) {
  const now = 'Fri Dec 04 09:' + String(10 + (hash(name) % 40)).padStart(2, '0') + ':' + String(hash(name + 's') % 60).padStart(2, '0') + ' CET 2026';
  if (r.timeout) return { out: `;; communications error to ${srv}#53: timed out\n;; communications error to ${srv}#53: timed out\n;; communications error to ${srv}#53: timed out\n\n; <<>> DiG 9.18.30-0ubuntu0.24.04.2-Ubuntu <<>> ${srv !== '10.10.1.10' || short ? '@' + srv + ' ' : ''}${name}\n; (1 server found)\n;; global options: +cmd\n;; no servers could be reached`, err: 9 };
  if (short) return { out: r.ok ? r.ips.join('\n') : '', err: 0 };
  const st = r.ok ? 'NOERROR' : r.rcode || 'SERVFAIL'; const id = hash(name + srv) % 65535;
  const q = name.replace(/\.?$/, '.');
  return { out: `\n; <<>> DiG 9.18.30-0ubuntu0.24.04.2-Ubuntu <<>> ${name}\n;; global options: +cmd\n;; Got answer:\n;; ->>HEADER<<- opcode: QUERY, status: ${st}, id: ${id}\n;; flags: qr rd ra; QUERY: 1, ANSWER: ${r.ok ? r.ips.length : 0}, AUTHORITY: 0, ADDITIONAL: 1\n\n;; OPT PSEUDOSECTION:\n; EDNS: version: 0, flags:; udp: 1232\n;; QUESTION SECTION:\n;${q}\t\tIN\t${type || 'A'}\n${r.ok ? '\n;; ANSWER SECTION:\n' + r.ips.map(x => `${q}\t${r.ttl}\tIN\tA\t${x}`).join('\n') + '\n' : ''}\n;; Query time: ${8 + hash(name) % 30} msec\n;; SERVER: ${srv}#53(${srv}) (UDP)\n;; WHEN: ${now}\n;; MSG SIZE  rcvd: ${40 + name.length + (r.ok ? 16 : 0)}`, err: 0 };
}
function dnsServerOf(L, from) { if (from.dom === 'aws') { const v = A.byId(L, from.vpc); return n2ip(pc(v.CidrBlock).n + 2); } if (from.dom === 'az') return '168.63.129.16'; return '10.10.1.10'; }
function toolDig(S, from, args) {
  const L = S.L; let srv = null, name = null, short = false, type = 'A';
  for (const t of args) { if (t[0] === '@') srv = t.slice(1); else if (t === '+short') short = true; else if (/^\+/.test(t)) { /* options d'affichage */ } else if (/^(A|AAAA|MX|TXT|NS|SOA|PTR|CNAME)$/i.test(t)) type = t.toUpperCase(); else if (!/^-/.test(t)) name = t; }
  if (!name) return { out: digOut(from, '.', srv || dnsServerOf(L, from), { ok: false, rcode: 'NOERROR' }, short).out };
  const vpcRes = from.dom === 'aws' && (!srv || srv === dnsServerOf(L, from));
  const r = CN.resolveFrom(L, from, name, vpcRes ? null : srv);
  L.ev.push({ k: 'dig', from: from.name, name: name.toLowerCase().replace(/\.$/, ''), ok: !!r.ok, ips: r.ips || [], server: srv });
  return digOut(from, name, srv || dnsServerOf(L, from), r, short, type);
}
function toolNslookup(S, from, args) {
  const L = S.L; const name = args.filter(x => !/^-/.test(x))[0]; const srv = args.filter(x => !/^-/.test(x))[1] || null; if (!name) return { out: '> (mode interactif non simulé : nslookup <nom> [serveur])', err: 1 };
  const vpcRes = from.dom === 'aws' && !srv; const r = CN.resolveFrom(L, from, name, vpcRes ? null : srv); const s = srv || dnsServerOf(L, from);
  L.ev.push({ k: 'dig', from: from.name, name: name.toLowerCase().replace(/\.$/, ''), ok: !!r.ok, ips: r.ips || [], server: srv });
  if (r.timeout) return { out: `;; communications error to ${s}#53: timed out\n;; communications error to ${s}#53: timed out\n;; no servers could be reached\n`, err: 1 };
  return { out: `Server:\t\t${s}\nAddress:\t${s}#53\n\n${r.ok ? `Non-authoritative answer:\n${r.ips.map(x => `Name:\t${name}\nAddress: ${x}`).join('\n')}` : `** server can't find ${name}: ${r.rcode || 'SERVFAIL'}`}\n`, err: r.ok ? 0 : 1 };
}
function toolIpcalc(args) {
  const arg = args.find(x => !/^-/.test(x)); if (!arg) return { out: 'Usage: ipcalc [options] <ADDRESS>[[/]<NETMASK>] [NETMASK]', err: 1 };
  let ip = arg, len = 24; if (arg.includes('/')) { [ip, len] = arg.split('/'); len = /^\d+$/.test(len) ? +len : CN.m2len(len); } else if (args[1] && ip2n(args[1]) != null) len = CN.m2len(args[1]);
  if (ip2n(ip) == null || len < 0 || len > 32) return { out: `INVALID ADDRESS: ${arg}`, err: 1 };
  const n = ip2n(ip), m = CN.lmask(len), net = (n & m) >>> 0, bc = (net | (~m >>> 0)) >>> 0;
  const bin = x => { const b = (x >>> 0).toString(2).padStart(32, '0'); const parts = [b.slice(0, 8), b.slice(8, 16), b.slice(16, 24), b.slice(24)]; const k = Math.floor(len / 8); return parts.slice(0, k).join('.') + (k < 4 ? (k ? '. ' : '') + parts.slice(k).join('.') : ''); };
  const row = (l, v, b) => `${(l + ':').padEnd(11)}${String(v).padEnd(21)}${b}`;
  const cls = (n >>> 24) < 128 ? 'Class A' : (n >>> 24) < 192 ? 'Class B' : 'Class C';
  const hostsN = len >= 31 ? (len === 32 ? 1 : 2) : Math.pow(2, 32 - len) - 2;
  return { out: [row('Address', n2ip(n), bin(n)), row('Netmask', `${n2ip(m)} = ${len}`, bin(m)), row('Wildcard', n2ip(~m >>> 0), bin(~m >>> 0)), '=>', row('Network', `${n2ip(net)}/${len}`, bin(net)), row('HostMin', n2ip(len >= 31 ? net : net + 1), bin(len >= 31 ? net : net + 1)), row('HostMax', n2ip(len >= 31 ? bc : bc - 1), bin(len >= 31 ? bc : bc - 1)), row('Broadcast', n2ip(bc), bin(bc)), `Hosts/Net: ${String(hostsN).padEnd(21)}${cls}${CN.isPriv(ip) ? ', Private Internet' : ''}`].join('\n') };
}
function remoteRun(S, h, line, user) {
  const t = shellSplit(line); const c = t[0];
  if (!c) return { out: '' };
  if (c === 'ping') return toolPing(S, h, t.slice(1));
  if (c === 'traceroute' || c === 'tracepath') return toolTrace(S, h, t.slice(1));
  if (c === 'dig') return toolDig(S, h, t.slice(1));
  if (c === 'nslookup') return toolNslookup(S, h, t.slice(1));
  if (c === 'hostname') return { out: h.name };
  if (c === 'whoami') return { out: user };
  if (c === 'cat' && t[1] === '/etc/resolv.conf') return { out: `# This is /run/systemd/resolve/stub-resolv.conf managed by man:systemd-resolved(8).\nnameserver 127.0.0.53\noptions edns0 trust-ad\nsearch ${h.dom === 'aws' ? 'eu-west-3.compute.internal' : 'reddog.microsoft.com'}\n# upstream : ${dnsServerOf(S.L, h)}` };
  if (c === 'curl') { const u = t.filter(x => /^https?:\/\//.test(x))[0] || ''; const host = u.replace(/^https?:\/\//, '').split('/')[0]; const ip = resolveName(S, h, host) || '52.95.155.80'; const p = CN.ping(S.L, h, ip, { proto: 'tcp', port: 443 }); return p.ok ? { out: 'HTTP/1.1 200 OK\nServer: AmazonS3\nContent-Type: application/xml' } : { out: `curl: (28) Failed to connect to ${host} port 443 after 10001 ms: Timeout was reached`, err: 28, errTxt: `curl: (28) Failed to connect to ${host} port 443` }; }
  return { out: `bash: ${c}: command not found`, err: 127, errTxt: `bash: ${c}: command not found` };
}
function toolSsh(S, from, args) {
  const L = S.L; let target = null; const rest = [];
  for (let i = 0; i < args.length; i++) { const x = args[i]; if (!target) { if (/^-[ilpoJF]$/.test(x)) { i++; continue; } if (/^-/.test(x)) continue; target = x; } else rest.push(x); }
  if (!target) return { out: 'usage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] [-B bind_interface] [-b bind_address]\n           [-c cipher_spec] [-D [bind_address:]port] [-E log_file]\n           [-e escape_char] [-F configfile] [-I pkcs11] [-i identity_file]\n           [-J destination] [-L address] [-l login_name] [-m mac_spec]\n           [-O ctl_cmd] [-o option] [-P tag] [-p port] [-R address]\n           [-S ctl_path] [-W host:port] [-w local_tun[:remote_tun]]\n           destination [command [argument ...]]', err: 255 };
  const [user, host] = target.includes('@') ? target.split('@') : [USER, target];
  const ip = resolveName(S, from, host); if (!ip) return { out: `ssh: Could not resolve hostname ${host}: Name or service not known`, err: 255 };
  const h = CN.hostByIp(L, ip);
  if (h && h.dom === 'onp' && h.name === 'rt-siege') return { out: 'Utilise l\'onglet de terminal rt-siege pour administrer le routeur.', err: 1 };
  const p = CN.ping(L, from, ip, { proto: 'tcp', port: 22 });
  if (!p.ok || !h || h.dom === 'onp' || h.resolver) return { out: `ssh: connect to host ${host} port 22: Connection timed out`, err: 255 };
  if (!rest.length) return { out: `Le shell interactif n'est pas simulé. Passe la commande en argument, par exemple :\n  ssh ${user}@${host} 'dig srv-ad01.aurora.local'\n  ssh ${user}@${host} 'ping -c 2 10.10.1.10'`, err: 0 };
  const r = remoteRun(S, h, rest.join(' '), user); return { out: r.out, err: r.err || 0 };
}

// ===================================================================== shell bash d'adm-ql01
function shellSplit(s) { const out = []; let cur = '', q = null, has = false; for (let i = 0; i < s.length; i++) { const ch = s[i]; if (q) { if (ch === q) q = null; else if (ch === '\\' && q === '"' && /["\\$`]/.test(s[i + 1] || '')) cur += s[++i]; else cur += ch; continue; } if (ch === '"' || ch === "'") { q = ch; has = true; continue; } if (ch === '\\' && i + 1 < s.length) { cur += s[++i]; has = true; continue; } if (/\s/.test(ch)) { if (cur || has) { out.push(cur); cur = ''; has = false; } continue; } cur += ch; } if (q) throw new Error(`unexpected EOF while looking for matching \`${q}'`); if (cur || has) out.push(cur); return out; }
// découpe en éléments : mots (guillemets, variables, $(...)) et opérateurs ; | && || ; > >>
function lex(S, line) {
  const L = S.L, env = L.shell.env; const items = []; let i = 0, n = line.length; let cur = null;
  const push = () => { if (cur !== null) { items.push(cur); cur = null; } };
  const app = s => { cur = (cur || '') + s; };
  const varAt = j => { if (line[j + 1] === '{') { const e = line.indexOf('}', j); const k = line.slice(j + 2, e); return [env[k] != null ? env[k] : '', e + 1]; } if (line[j + 1] === '?') return [String(S.status || 0), j + 2]; const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(line.slice(j + 1)); if (!m) return ['$', j + 1]; return [env[m[0]] != null ? env[m[0]] : '', j + 1 + m[0].length]; };
  const subst = j => { let d = 1, k = j + 2, q = null; while (k < n && d) { const ch = line[k]; if (q) { if (ch === q) q = null; } else if (ch === "'" || ch === '"') q = ch; else if (ch === '(') d++; else if (ch === ')') d--; k++; } if (d) throw new Error("unexpected EOF while looking for matching `)'"); const inner = line.slice(j + 2, k - 1); const r = runLine(S, inner, true); return [String(r.out || '').replace(/\n+$/, ''), k]; };
  while (i < n) {
    const c = line[i];
    if (/\s/.test(c)) { push(); i++; continue; }
    if (c === '#' && cur === null) break;
    if (c === '|' || c === ';' || c === '&' || c === '>') { push(); let op = c; if (line.startsWith('&&', i)) op = '&&'; else if (line.startsWith('||', i)) op = '||'; else if (line.startsWith('>>', i)) op = '>>'; else if (c === '&') throw new Error("syntax error near unexpected token `&'"); items.push({ op }); i += op.length; continue; }
    if (line.startsWith('2>&1', i) && cur === null) { items.push({ op: '2>&1' }); i += 4; continue; }
    if (c === "'") { const e = line.indexOf("'", i + 1); if (e < 0) throw new Error("unexpected EOF while looking for matching `''"); app(line.slice(i + 1, e)); i = e + 1; continue; }
    if (c === '"') { let k = i + 1, s = ''; while (k < n && line[k] !== '"') { if (line[k] === '\\' && /["\\$`]/.test(line[k + 1] || '')) { s += line[k + 1]; k += 2; continue; } if (line[k] === '$' && line[k + 1] === '(') { const [v, e] = subst(k); s += v; k = e; continue; } if (line[k] === '$') { const [v, e] = varAt(k); s += v; k = e; continue; } s += line[k++]; } if (k >= n) throw new Error('unexpected EOF while looking for matching `"\''); app(s); i = k + 1; continue; }
    if (c === '\\' && i + 1 < n) { app(line[i + 1]); i += 2; continue; }
    if (c === '$' && line[i + 1] === '(') { const [v, e] = subst(i); const w = v.split(/\s+/).filter(Boolean); if (w.length > 1) { app(w[0]); for (const x of w.slice(1)) { push(); app(x); } } else app(w[0] || ''); i = e; continue; }
    if (c === '$') { const [v, e] = varAt(i); const w = v.split(/\s+/).filter(Boolean); if (w.length > 1) { app(w[0]); for (const x of w.slice(1)) { push(); app(x); } } else app(v); if (v === '' && cur === '') { /* mot vide non cité : ignoré */ cur = cur === '' ? null : cur; } i = e; continue; }
    if (c === '~' && cur === null && (line[i + 1] === '/' || line[i + 1] === undefined || /\s/.test(line[i + 1]))) { app('/home/quentin'); i++; continue; }
    app(c); i++;
  }
  push(); return items;
}
const BUILTINS = ['aws', 'az', 'ping', 'traceroute', 'tracepath', 'dig', 'nslookup', 'ssh', 'ipcalc', 'echo', 'export', 'env', 'unset', 'cat', 'grep', 'head', 'tail', 'wc', 'sort', 'uniq', 'clear', 'history', 'help', 'whoami', 'hostname', 'pwd', 'ls', 'cd', 'date', 'sleep', 'true', 'false', 'ip', 'rm'];
function filterCmd(S, w, input) {
  const lines = String(input == null ? '' : input).replace(/\n$/, '').split('\n');
  if (w[0] === 'grep') { let inv = false, ci = false, cnt = false, ext = false; const pats = []; for (const x of w.slice(1)) { if (/^-[a-zA-Z]+$/.test(x)) { if (x.includes('v')) inv = true; if (x.includes('i')) ci = true; if (x.includes('c')) cnt = true; if (x.includes('E')) ext = true; } else pats.push(x); } if (!pats.length) return { out: 'Usage: grep [OPTION]... PATTERNS [FILE]...\nTry \'grep --help\' for more information.', err: 2 }; let re; try { re = new RegExp(ext ? pats[0] : pats[0].replace(/\\\|/g, '|'), ci ? 'i' : ''); } catch (e) { re = new RegExp(pats[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), ci ? 'i' : ''); } let src = lines; if (pats[1]) { const f = S.L.shell.files[pats[1]]; if (f == null) return { out: `grep: ${pats[1]}: No such file or directory`, err: 2 }; src = f.split('\n'); } const r = src.filter(l => re.test(l) !== inv); return { out: cnt ? String(r.length) : r.join('\n'), err: r.length ? 0 : 1 }; }
  if (w[0] === 'head' || w[0] === 'tail') { let k = 10; const m = w.slice(1).join(' ').match(/-n\s*(\d+)|-(\d+)/); if (m) k = +(m[1] || m[2]); return { out: (w[0] === 'head' ? lines.slice(0, k) : lines.slice(-k)).join('\n') }; }
  if (w[0] === 'wc') return { out: w.includes('-l') ? String(input ? lines.length : 0) : `${String(lines.length).padStart(7)} ${String(lines.join(' ').split(/\s+/).filter(Boolean).length).padStart(7)} ${String(String(input).length).padStart(7)}` };
  if (w[0] === 'sort') { const r = lines.slice().sort(); if (w.includes('-r')) r.reverse(); return { out: (w.includes('-u') ? [...new Set(r)] : r).join('\n') }; }
  if (w[0] === 'uniq') return { out: lines.filter((l, i) => l !== lines[i - 1]).join('\n') };
  if (w[0] === 'cat') return { out: input };
  return null;
}
function runCmd(S, w, input) {
  const L = S.L, cmd = w[0]; const me = Object.assign({ name: HOST, ip: '10.10.20.15', dom: 'onp' });
  if (!cmd) return { out: input || '' };
  if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(cmd) && w.length === 1) { const k = cmd.slice(0, cmd.indexOf('=')); L.shell.env[k] = cmd.slice(cmd.indexOf('=') + 1); return { out: '' }; }
  if (input != null) { const f = filterCmd(S, w, input); if (f) return f; }
  switch (cmd) {
    case 'aws': return awsCli(S, w.slice(1));
    case 'az': return azCli(S, w.slice(1));
    case 'ping': return toolPing(S, me, w.slice(1));
    case 'traceroute': case 'tracepath': return toolTrace(S, me, w.slice(1));
    case 'dig': return toolDig(S, me, w.slice(1));
    case 'nslookup': return toolNslookup(S, me, w.slice(1));
    case 'ssh': return toolSsh(S, me, w.slice(1));
    case 'ipcalc': return toolIpcalc(w.slice(1));
    case 'echo': return { out: w.slice(1).filter(x => x !== '-e' && x !== '-n').join(' ') };
    case 'export': for (const x of w.slice(1)) { const i = x.indexOf('='); if (i > 0) L.shell.env[x.slice(0, i)] = x.slice(i + 1); } return { out: '' };
    case 'unset': w.slice(1).forEach(k => delete L.shell.env[k]); return { out: '' };
    case 'env': case 'printenv': return { out: ['SHELL=/bin/bash', 'USER=quentin', 'HOME=/home/quentin', 'AWS_PROFILE=aurora-net', 'AWS_DEFAULT_REGION=eu-west-3'].concat(Object.entries(L.shell.env).map(([k, v]) => `${k}=${v}`)).join('\n') };
    case 'cat': { if (!w[1]) return { out: input || '' }; const f = L.shell.files[w[1].replace(/^\.\//, '')]; if (f == null) return { out: `cat: ${w[1]}: No such file or directory`, err: 1 }; return { out: f }; }
    case 'rm': { for (const f of w.slice(1).filter(x => !/^-/.test(x))) delete L.shell.files[f.replace(/^\.\//, '')]; return { out: '' }; }
    case 'ls': return { out: Object.keys(L.shell.files).sort().join('  ') };
    case 'grep': case 'head': case 'tail': case 'wc': case 'sort': case 'uniq': { const f = filterCmd(S, w, ''); return f || { out: '' }; }
    case 'clear': return { out: '', clear: true };
    case 'history': return { out: L.shell.hist.map((h, i) => `${String(i + 1).padStart(5)}  ${h}`).join('\n') };
    case 'whoami': return { out: USER };
    case 'hostname': return { out: HOST };
    case 'pwd': return { out: '/home/quentin' };
    case 'cd': case 'sleep': case 'true': return { out: '' };
    case 'false': return { out: '', err: 1 };
    case 'date': return { out: 'Fri Dec  4 09:' + String(10 + (L.t % 50)).padStart(2, '0') + ':' + String((L.t * 7) % 60).padStart(2, '0') + ' CET 2026' };
    case 'ip': if (w[1] === 'route' || w[1] === 'r') return { out: 'default via 10.10.0.1 dev ens18 proto static\n10.10.0.0/16 dev ens18 proto kernel scope link src 10.10.20.15' }; if (w[1] === 'a' || w[1] === 'addr') return { out: '1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN\n    inet 127.0.0.1/8 scope host lo\n2: ens18: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP\n    inet 10.10.20.15/16 brd 10.10.255.255 scope global ens18' }; return { out: 'Usage: ip [ OPTIONS ] OBJECT { COMMAND | help }', err: 1 };
    case 'help': return { out: 'Terminal d\'administration adm-ql01 (Ubuntu 24.04, bash simulé)\n\n  aws …           AWS CLI v2 (ec2, directconnect, route53, route53resolver, sts) — profil aurora-net, eu-west-3\n  az …            Azure CLI (network, vm) — abonnement Aurora-Production\n  ping, traceroute, dig, nslookup, ssh user@hôte \'commande\', ipcalc\n  VAR=$(commande) puis $VAR, echo, export, grep, head, tail, wc, sort, cat, history, clear\n\nLe routeur du siège se configure dans l\'onglet rt-siege (Cisco IOS XE). Tab complète les commandes.' };
    default: return { out: `${cmd}: command not found`, err: 127 };
  }
}
function runLine(S, line, sub) {
  const L = S.L; let items;
  const fm = /^\s*for\s+([A-Za-z_][A-Za-z0-9_]*)\s+in\s+(.*?)\s*;\s*do\s+(.*?)\s*;?\s*done\s*$/.exec(line);
  if (fm) { let ws; try { ws = lex(S, fm[2]).filter(x => typeof x === 'string'); } catch (e) { S.status = 2; return { out: 'bash: ' + e.message, err: 2 }; } const outs = []; for (const w of ws) { L.shell.env[fm[1]] = w; const r = runLine(S, fm[3], sub); if (r.out) outs.push(r.out); } return { out: outs.join('\n'), err: S.status }; }
  if (/^\s*(for|while|if)\b/.test(line)) { S.status = 2; return { out: `bash: syntax error near unexpected token \`newline'\n(seule la forme « for X in …; do …; done » sur une ligne est simulée)`, err: 2 }; }
  try { items = lex(S, line); } catch (e) { S.status = 2; return { out: 'bash: ' + e.message, err: 2 }; }
  const groups = []; let cur = [], conn = null;
  for (const it of items) { if (it && it.op && (it.op === ';' || it.op === '&&' || it.op === '||')) { groups.push({ items: cur, conn }); cur = []; conn = it.op; } else cur.push(it); }
  groups.push({ items: cur, conn });
  const outs = []; let clear = false;
  for (const g of groups) {
    if (!g.items.length) continue;
    if (g.conn === '&&' && S.status) continue; if (g.conn === '||' && !S.status) continue;
    const parts = [[]]; let redir = null;
    for (let k = 0; k < g.items.length; k++) { const it = g.items[k]; if (it && it.op === '|') parts.push([]); else if (it && (it.op === '>' || it.op === '>>')) { redir = { mode: it.op, f: g.items[k + 1] }; k++; } else if (it && it.op === '2>&1') { /* fusion stderr : sans effet ici */ } else parts[parts.length - 1].push(it); }
    let text = null, st = 0;
    for (let p = 0; p < parts.length; p++) { const r = runCmd(S, parts[p], p ? (text || '') : null); text = r.out == null ? '' : r.out; st = r.err ? (typeof r.err === 'number' ? r.err : 1) : 0; if (r.clear) clear = true; }
    S.status = st;
    if (redir) { if (typeof redir.f !== 'string' || !redir.f) { S.status = 2; outs.push("bash: syntax error near unexpected token `newline'"); continue; } const f = redir.f.replace(/^\.\//, ''); L.shell.files[f] = redir.mode === '>>' && L.shell.files[f] != null ? L.shell.files[f] + '\n' + text : text; text = ''; }
    if (text) outs.push(text);
  }
  return { out: outs.join('\n'), clear, err: S.status };
}

// ===================================================================== complétion Tab du shell
const cmdFlags = fn => [...new Set((String(fn).match(/a\['([a-z0-9-]+)'\]/g) || []).map(x => '--' + x.slice(3, -2)))];
function shComplete(S, line) {
  const m = /^(.*?)(\S*)$/.exec(line); const head = m[1], last = m[2]; const segStart = Math.max(head.lastIndexOf('|'), head.lastIndexOf(';'), head.lastIndexOf('&&'));
  const words = head.slice(segStart + 1).trim().split(/\s+/).filter(Boolean); let c = [];
  if (!words.length) c = BUILTINS;
  else if (words[0] === 'aws') {
    const pos = words.slice(1).filter(x => !/^--/.test(x));
    if (pos.length === 0) c = Object.keys(AWS).concat('configure');
    else if (pos.length === 1 && AWS[pos[0]] && !/^-/.test(last)) c = Object.keys(AWS[pos[0]]);
    else if (pos.length >= 2 && AWS[pos[0]] && AWS[pos[0]][pos[1]]) { const prev = words[words.length - 1]; if (prev === '--output') c = ['json', 'text', 'table', 'yaml']; else if (prev === '--availability-zone') c = CN.AZS; else c = cmdFlags(AWS[pos[0]][pos[1]]).concat('--query', '--output', '--filters', '--tag-specifications'); }
  } else if (words[0] === 'az') {
    const pos = words.slice(1).filter((x, i, arr) => !/^-/.test(x) && !/^-/.test(arr[i - 1] || ''));
    const k = pos.join(' '); if (AZ[k]) { const prev = words[words.length - 1]; c = prev === '-o' || prev === '--output' ? ['json', 'table', 'tsv', 'yaml', 'none'] : prev === '-g' || prev === '--resource-group' ? S.L.az.rgs.map(r => r.name) : prev === '--next-hop-type' ? HOPS : cmdFlags(AZ[k]).concat('--output', '--query'); }
    else c = [...new Set(Object.keys(AZ).filter(x => x.startsWith(k ? k + ' ' : '')).map(x => x.slice(k ? k.length + 1 : 0).split(' ')[0]))];
  } else if (words[0] === 'ssh' || words[0] === 'ping' || words[0] === 'traceroute') c = CN.hosts(S.L).filter(h => h.dom !== 'onp' || h.name !== 'adm-ql01').map(h => (words[0] === 'ssh' && h.dom === 'aws' ? 'ec2-user@' : '') + h.ip);
  else if (words[0] === 'cat' || words[0] === 'rm') c = Object.keys(S.L.shell.files);
  else if (/^\$/.test(last)) c = Object.keys(S.L.shell.env).map(k => '$' + k);
  c = c.filter(x => x.startsWith(last));
  if (c.length === 1) return head + c[0] + ' ';
  if (c.length > 1) { let p = c[0]; for (const x of c) while (!x.startsWith(p)) p = p.slice(0, -1); return p.length > last.length ? head + p : null; }
  return null;
}

// ===================================================================== monde d'Aurora avant le cours (existant en décembre 2026)
const WORLD_SH = `SH=$(aws ec2 create-vpc --cidr-block 10.30.0.0/16 --tag-specifications 'ResourceType=vpc,Tags=[{Key=Name,Value=aurora-shared}]' --query Vpc.VpcId --output text)
SA=$(aws ec2 create-subnet --vpc-id $SH --cidr-block 10.30.1.0/24 --availability-zone eu-west-3a --tag-specifications 'ResourceType=subnet,Tags=[{Key=Name,Value=shared-priv-a}]' --query Subnet.SubnetId --output text)
SB=$(aws ec2 create-subnet --vpc-id $SH --cidr-block 10.30.2.0/24 --availability-zone eu-west-3b --tag-specifications 'ResourceType=subnet,Tags=[{Key=Name,Value=shared-priv-b}]' --query Subnet.SubnetId --output text)
RS=$(aws ec2 create-route-table --vpc-id $SH --tag-specifications 'ResourceType=route-table,Tags=[{Key=Name,Value=shared-priv}]' --query RouteTable.RouteTableId --output text)
aws ec2 associate-route-table --route-table-id $RS --subnet-id $SA
aws ec2 associate-route-table --route-table-id $RS --subnet-id $SB
GS=$(aws ec2 create-security-group --group-name sg-shared-ad --description "AD et outils partages" --vpc-id $SH --query GroupId --output text)
aws ec2 authorize-security-group-ingress --group-id $GS --protocol all --cidr 10.0.0.0/8
aws ec2 run-instances --image-id ami-0f3a1c9d2b7e65a40 --instance-type t3.medium --subnet-id $SA --private-ip-address 10.30.1.10 --security-group-ids $GS --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=ad-dc-aws01}]'
DV=$(aws ec2 create-vpc --cidr-block 10.40.0.0/16 --tag-specifications 'ResourceType=vpc,Tags=[{Key=Name,Value=aurora-dev}]' --query Vpc.VpcId --output text)
DA=$(aws ec2 create-subnet --vpc-id $DV --cidr-block 10.40.1.0/24 --availability-zone eu-west-3a --tag-specifications 'ResourceType=subnet,Tags=[{Key=Name,Value=dev-priv-a}]' --query Subnet.SubnetId --output text)
DB=$(aws ec2 create-subnet --vpc-id $DV --cidr-block 10.40.2.0/24 --availability-zone eu-west-3b --tag-specifications 'ResourceType=subnet,Tags=[{Key=Name,Value=dev-priv-b}]' --query Subnet.SubnetId --output text)
RD=$(aws ec2 create-route-table --vpc-id $DV --tag-specifications 'ResourceType=route-table,Tags=[{Key=Name,Value=dev-priv}]' --query RouteTable.RouteTableId --output text)
aws ec2 associate-route-table --route-table-id $RD --subnet-id $DA
aws ec2 associate-route-table --route-table-id $RD --subnet-id $DB
GD=$(aws ec2 create-security-group --group-name sg-dev --description "Usines de build" --vpc-id $DV --query GroupId --output text)
aws ec2 authorize-security-group-ingress --group-id $GD --protocol all --cidr 10.0.0.0/8
aws ec2 run-instances --image-id ami-0f3a1c9d2b7e65a40 --instance-type t3.large --subnet-id $DA --private-ip-address 10.40.1.30 --security-group-ids $GD --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=dev-ci01}]'
PX=$(aws ec2 create-vpc-peering-connection --vpc-id $DV --peer-vpc-id $SH --tag-specifications 'ResourceType=vpc-peering-connection,Tags=[{Key=Name,Value=pcx-dev-shared}]' --query VpcPeeringConnection.VpcPeeringConnectionId --output text)
aws ec2 accept-vpc-peering-connection --vpc-peering-connection-id $PX
aws ec2 create-route --route-table-id $RD --destination-cidr-block 10.30.0.0/16 --vpc-peering-connection-id $PX
aws ec2 create-route --route-table-id $RS --destination-cidr-block 10.40.0.0/16 --vpc-peering-connection-id $PX`;
const WORLD_IOS = `enable
configure terminal
crypto ikev2 proposal AZ-PROP
 encryption aes-cbc-256
 integrity sha256
 group 14
crypto ikev2 policy AZ-POL
 proposal AZ-PROP
crypto ikev2 keyring KR-AZURE
 peer azure-frc
  address 20.199.40.15
  pre-shared-key Aurora.Azure.2025_siege
crypto ikev2 profile IKEV2-AZURE
 match identity remote address 20.199.40.15 255.255.255.255
 authentication remote pre-share
 authentication local pre-share
 keyring local KR-AZURE
 dpd 10 5 on-demand
crypto ipsec transform-set TS-AES256 esp-aes 256 esp-sha256-hmac
 mode tunnel
crypto ipsec profile IPSEC-AZURE
 set transform-set TS-AES256
 set ikev2-profile IKEV2-AZURE
interface Tunnel3
 description VPN Azure France Central (vpngw-hub)
 ip address 169.254.21.2 255.255.255.252
 ip tcp adjust-mss 1350
 tunnel source GigabitEthernet0/0
 tunnel mode ipsec ipv4
 tunnel destination 20.199.40.15
 tunnel protection ipsec profile IPSEC-AZURE
router bgp 65010
 bgp router-id 10.10.255.1
 bgp log-neighbor-changes
 neighbor 169.254.21.1 remote-as 65515
 neighbor 169.254.21.1 description Azure vpngw-hub
 address-family ipv4
  network 10.10.0.0 mask 255.255.0.0
  network 10.12.0.0 mask 255.255.0.0
  neighbor 169.254.21.1 activate
 exit-address-family
end
write memory`;
function buildAzure(L) {
  const hub = AZR.mkVnet(L, 'rg-aurora-net', 'vnet-hub-frc', ['10.60.0.0/16']);
  AZR.mkSubnet(hub, 'AzureFirewallSubnet', '10.60.0.0/26'); AZR.mkSubnet(hub, 'snet-mgmt', '10.60.1.0/24'); AZR.mkSubnet(hub, 'GatewaySubnet', '10.60.255.224/27');
  const gid = CN.azId('rg-aurora-net', 'virtualNetworkGateways', 'vpngw-hub');
  L.az.gws.push({ id: gid, name: 'vpngw-hub', resourceGroup: 'rg-aurora-net', location: 'francecentral', vnet: 'vnet-hub-frc', publicIp: CN.AZ_GW_IP, gatewayType: 'Vpn', vpnType: 'RouteBased', vpnGatewayGeneration: 'Generation2', sku: { capacity: 2, name: 'VpnGw2AZ', tier: 'VpnGw2AZ' }, activeActive: false, enableBgp: true, enablePrivateIpAddress: false, bgpSettings: { asn: 65515, bgpPeeringAddress: '10.60.255.254', peerWeight: 0, bgpPeeringAddresses: [{ customBgpIpAddresses: ['169.254.21.1'], defaultBgpIpAddresses: ['10.60.255.254'], ipconfigurationId: gid + '/ipConfigurations/default', tunnelIpAddresses: [CN.AZ_GW_IP] }] }, provisioningState: 'Succeeded', type: 'Microsoft.Network/virtualNetworkGateways' });
  const lid = CN.azId('rg-aurora-net', 'localNetworkGateways', 'lng-siege');
  L.az.lngs.push({ id: lid, name: 'lng-siege', resourceGroup: 'rg-aurora-net', location: 'francecentral', gatewayIpAddress: '203.0.113.10', localNetworkAddressSpace: { addressPrefixes: [] }, bgpSettings: { asn: 65010, bgpPeeringAddress: '169.254.21.2', peerWeight: 0 }, provisioningState: 'Succeeded', type: 'Microsoft.Network/localNetworkGateways' });
  L.az.conns.push({ id: CN.azId('rg-aurora-net', 'connections', 'cn-siege'), name: 'cn-siege', resourceGroup: 'rg-aurora-net', location: 'francecentral', gw: 'vpngw-hub', lng: 'lng-siege', connectionType: 'IPsec', connectionProtocol: 'IKEv2', connectionMode: 'Default', enableBgp: true, sharedKey: 'Aurora.Azure.2025_siege', dpdTimeoutSeconds: 45, routingWeight: 0, useLocalAzureIpAddress: false, usePolicyBasedTrafficSelectors: false, virtualNetworkGateway1: { id: gid }, localNetworkGateway2: { id: lid }, provisioningState: 'Succeeded', type: 'Microsoft.Network/connections' });
  const rh = AZR.mkVnet(L, 'rg-aurora-rh', 'vnet-rh-frc', ['10.61.0.0/16']); AZR.mkSubnet(rh, 'snet-app', '10.61.1.0/24');
  AZR.mkVm(L, 'rg-aurora-rh', 'vm-rh-app01', 'vnet-rh-frc', 'snet-app', '10.61.1.4');
}
function runScript(L, name, text) {
  const S = name === 'rt-siege' ? CN.ios.session(L, '__fix') : shSession(L, '__fix');
  for (const l of String(text || '').split('\n')) exec(S, l);
  delete L.R.__fix;
}
function createLab(spec) {
  const L = CN.world(); buildAzure(L); runScript(L, 'adm-ql01', WORLD_SH); runScript(L, 'rt-siege', WORLD_IOS);
  // app/loader.js supprime G.LABS après le chargement : labs.js garde sa liste dans CN.LABS.
  const labs = (CN.LABS || G.LABS || []).slice().sort((a, b) => a.n - b.n);
  for (const lb of labs) { if (lb.n >= spec.n || (spec.pre != null && lb.n > spec.pre)) break; for (const r of (lb.solOrder || Object.keys(lb.solution || {}))) runScript(L, r, lb.solution[r]); }
  if (spec.inject) for (const r of Object.keys(spec.inject)) runScript(L, r, spec.inject[r]);
  L.t += 10; CN.settle(L);
  if (spec.setup) spec.setup(L, api);
  L.ev = []; L.shell = { env: {}, files: {}, hist: [] }; L.R = {}; L.ui = {}; L.onp.ios.log = L.onp.ios.log.slice(-12);
  return L;
}

// ===================================================================== assistants pour les objectifs (api)
const api = {
  vpc: (L, cidr) => L.aws.vpcs.find(v => v.CidrBlock === cidr && v.State !== 'deleted') || null,
  sub: (L, cidr) => L.aws.subnets.find(s => s.CidrBlock === cidr) || null,
  rtbOf: (L, cidr) => { const s = api.sub(L, cidr); return s ? A.rtbOf(L, s.SubnetId) : null; },
  route: (L, cidr, dst) => { const rt = api.rtbOf(L, cidr); if (!rt) return null; return A.routesOf(L, rt).find(r => r.DestinationCidrBlock === dst) || null; },
  inst: (L, name) => L.aws.insts.find(i => tag(i) === name) || null,
  tgw: L => L.aws.tgws.find(t => t.State === 'available') || null,
  trt: (L, name) => L.aws.trtb.find(r => tag(r) === name && r.State !== 'deleted') || null,
  att: (L, vpcCidr) => { const v = api.vpc(L, vpcCidr); return v ? L.aws.tatt.find(x => x.ResourceType === 'vpc' && x.ResourceId === v.VpcId && x.State === 'available') : null; },
  attOfType: (L, type) => L.aws.tatt.find(x => x.ResourceType === type && x.State === 'available') || null,
  tgwRoute: (L, rtName, p) => { const rt = api.trt(L, rtName); if (!rt) return null; const r = (CN.compute(L).tgw[rt.TransitGatewayRouteTableId] || []).find(x => x.p === p); if (!r) return null; const x = L.aws.tatt.find(y => y.TransitGatewayAttachmentId === r.att); return Object.assign({}, r, { rtype: x ? x.ResourceType : null }); },
  assocOf: (L, att) => att && att.Association && att.Association.State === 'associated' ? att.Association.TransitGatewayRouteTableId : null,
  props: (L, rtName) => { const rt = api.trt(L, rtName); return rt ? rt._prop.map(id => L.aws.tatt.find(x => x.TransitGatewayAttachmentId === id)).filter(Boolean) : []; },
  reach: (L, from, dst, o) => { const h = CN.hostByName(L, from); if (!h) return false; return CN.ping(L, h, dst, o).ok; },
  path: (L, from, dst, o) => { const h = CN.hostByName(L, from); if (!h) return null; return CN.ping(L, h, dst, o); },
  nbr: (L, ip) => { const s = CN.compute(L).ios.nbrs[ip]; return s ? s.state : null; },
  tun: (L, n) => { const t = CN.compute(L).ios.tuns[n]; return !!(t && t.up); },
  best: (L, p) => { const ps = CN.compute(L).ios.paths[p]; return ps && ps.length ? ps[0] : null; },
  rib: (L, ip) => CN.lpm(CN.compute(L).ios.rib, ip),
  vpnTel: (L, v) => CN.compute(L).vpnTel[v.VpnConnectionId] || [],
  dns: (L, from, name) => { const h = CN.hostByName(L, from); return h ? CN.resolveFrom(L, h, name) : { ok: false }; },
  eff: (L, vnet, subnet) => CN.azEffective(L, vnet, subnet),
  peering: (L, vnet, remote) => { const v = AZR.vnet(L, vnet); const r = AZR.vnet(L, remote); return v && r ? v.virtualNetworkPeerings.find(p => AZR.vnetById(L, p.remoteVirtualNetwork.id) === r) || null : null; },
  subnetRt: (L, vnet, subnet) => { const v = AZR.vnet(L, vnet); const s = v && v.subnets.find(x => x.name === subnet); return s && s.routeTable ? AZR.rt(L, s.routeTable.id) : null; },
  ev: (L, k, f) => (L.ev || []).some(e => e.k === k && (!f || f(e))),
  vif: L => L.dx.vifs[0] || null,
  vifUp: (L, v) => !!(v && (CN.compute(L).vifBgp[v.virtualInterfaceId] || {}).up),
  az: L => L.az, cn: CN,
};

// ===================================================================== topologie (viewBox 760 × 300)
function drawTopo(svg, lab, L, sel, RT, esc) {
  RT = RT || G.ROUTER_SVG; esc = esc || (s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]));
  const c = CN.compute(L); let s = '';
  const vpcs = [['10.20.0.0/16', 'prod', 620, 40], ['10.30.0.0/16', 'shared', 620, 100], ['10.40.0.0/16', 'dev', 620, 160]];
  s += `<rect x="300" y="8" width="452" height="186" rx="16" class="cn-zone cn-aws"/><text x="314" y="28" class="cn-zl">AWS · eu-west-3 (Paris)</text>`;
  s += `<rect x="300" y="204" width="452" height="90" rx="16" class="cn-zone az"/><text x="314" y="222" class="cn-zl">Azure · France Central</text>`;
  s += `<rect x="8" y="60" width="250" height="234" rx="16" class="cn-zone onp"/><text x="22" y="80" class="cn-zl">Siège Aurora (10.10.0.0/16)</text>`;
  const tgw = L.aws.tgws.find(t => t.State === 'available'); const tx = 430, ty = 100;
  // VPC et liens d'attachement / peering
  for (const [cidr, nm, x, y] of vpcs) {
    const v = L.aws.vpcs.find(z => z.CidrBlock === cidr); if (!v) { s += `<g class="cn-vpc ghost"><rect x="${x - 58}" y="${y - 18}" width="116" height="36" rx="8"/><text x="${x}" y="${y + 4}">${nm} (à créer)</text></g>`; continue; }
    const at = L.aws.tatt.find(a => a.ResourceType === 'vpc' && a.ResourceId === v.VpcId && a.State === 'available');
    if (at && tgw) s += `<line x1="${tx + 26}" y1="${ty}" x2="${x - 58}" y2="${y}" class="cn-lk ${at.Association && at.Association.State === 'associated' ? 'up' : 'warn'}"/>`;
    s += `<g class="cn-vpc"><rect x="${x - 58}" y="${y - 18}" width="116" height="36" rx="8"/><text x="${x}" y="${y - 1}">${esc(nm)}</text><text x="${x}" y="${y + 12}" class="cn-sm">${cidr}</text></g>`;
  }
  for (const p of L.aws.pcx.filter(z => z.Status.Code === 'active')) { const a = vpcs.find(z => (L.aws.vpcs.find(v => v.CidrBlock === z[0]) || {}).VpcId === p.RequesterVpcInfo.VpcId), b = vpcs.find(z => (L.aws.vpcs.find(v => v.CidrBlock === z[0]) || {}).VpcId === p.AccepterVpcInfo.VpcId); if (a && b) { const xo = 690 + (Math.abs(a[3] - b[3]) > 70 ? 36 : 0); s += `<path d="M${a[2] + 58},${a[3]} Q${xo},${(a[3] + b[3]) / 2} ${b[2] + 58},${b[3]}" class="cn-lk pcx"/>`; } }
  if (tgw) s += `<g class="cn-tgw"><circle cx="${tx}" cy="${ty}" r="26"/><text x="${tx}" y="${ty + 4}">TGW</text><text x="${tx}" y="${ty + 42}" class="cn-sm">AS ${tgw.Options.AmazonSideAsn}</text></g>`;
  else s += `<g class="cn-tgw ghost"><circle cx="${tx}" cy="${ty}" r="26"/><text x="${tx}" y="${ty + 4}">TGW ?</text></g>`;
  // rt-siege et liaisons hybrides
  const rx = 160, ry = 150;
  const vpn = L.aws.vpns[0]; const tel = vpn ? (c.vpnTel[vpn.VpnConnectionId] || []) : [];
  [0, 1].forEach(i => { const st = !vpn ? 'off' : tel[i] && tel[i].Status === 'UP' ? 'up' : 'down'; s += `<path d="M${rx + 24},${ry - 8} Q${(rx + tx) / 2},${ty - 60 + i * 26} ${tx - 26},${ty - 6 + i * 10}" class="cn-lk vpn ${st}"/>`; });
  if (vpn) s += `<text x="356" y="52" class="cn-sm">VPN · 2 tunnels</text>`;
  const vif = L.dx.vifs[0]; const dxs = !vif ? 'off' : (c.vifBgp[vif.virtualInterfaceId] || {}).up ? 'up' : 'down';
  s += `<path d="M${rx + 20},${ry + 12} Q${(rx + tx) / 2 + 20},${ry + 30} ${tx - 20},${ty + 18}" class="cn-lk dx ${dxs}"/><text x="392" y="184" class="cn-sm">Direct Connect 1G (Ondalis)</text>`;
  const az = Object.values(c.ios.tuns).find(t => t.peer && t.peer.kind === 'azure'); const ast = az && az.up && Object.values(c.ios.nbrs).some(n => n.peer && n.peer.kind === 'azure' && n.state === 'Established') ? 'up' : 'down';
  s += `<path d="M${rx + 24},${ry + 8} Q${rx + 150},250 330,250" class="cn-lk vpn ${ast}"/>`;
  s += `<g class="cn-azn"><rect x="330" y="234" width="90" height="32" rx="8"/><text x="375" y="254">vpngw-hub</text></g>`;
  const hubv = AZR.vnet(L, 'vnet-hub-frc'), rh = AZR.vnet(L, 'vnet-rh-frc');
  s += `<g class="cn-vpc"><rect x="460" y="232" width="120" height="36" rx="8"/><text x="520" y="248">vnet-hub-frc</text><text x="520" y="261" class="cn-sm">10.60.0.0/16 · afw</text></g><line x1="420" y1="250" x2="460" y2="250" class="cn-lk up"/>`;
  const pe = hubv && rh ? api.peering(L, 'vnet-rh-frc', 'vnet-hub-frc') : null; const pst = pe && pe.peeringState === 'Connected' ? (pe.useRemoteGateways ? 'up' : 'warn') : 'off';
  s += `<line x1="580" y1="250" x2="620" y2="250" class="cn-lk pcx ${pst}"/><g class="cn-vpc"><rect x="620" y="232" width="120" height="36" rx="8"/><text x="680" y="248">vnet-rh-frc</text><text x="680" y="261" class="cn-sm">10.61.0.0/16 · SIRH</text></g>`;
  const has = r => lab && lab.routers && lab.routers[r];
  s += `<g class="cn-node ${sel === 'rt-siege' ? 'sel' : ''}" ${has('rt-siege') ? 'data-r="rt-siege" tabindex="0" role="button" aria-label="Terminal de rt-siege"' : ''}><circle cx="${rx}" cy="${ry + 6}" r="34" fill="transparent"/>${RT(rx, ry, 24, '')}<text x="${rx}" y="${ry + 36}" class="cn-nm">rt-siege</text><text x="${rx}" y="${ry + 50}" class="cn-sm">AS 65010 · ${Object.values(c.ios.nbrs).filter(n => n.state === 'Established').length} BGP</text></g>`;
  s += `<g class="cn-node ${sel === 'adm-ql01' ? 'sel' : ''}" ${has('adm-ql01') ? 'data-r="adm-ql01" tabindex="0" role="button" aria-label="Terminal de adm-ql01"' : ''}><rect x="34" y="222" width="76" height="46" rx="6" class="cn-pc"/><path d="M48,234h48M48,244h30" class="cn-pcl"/><text x="72" y="284" class="cn-nm">adm-ql01</text></g><line x1="110" y1="232" x2="${rx - 24}" y2="${ry + 14}" class="cn-lk up"/>`;
  svg.innerHTML = s;
}
const legend = '<span class="cn-lg up">opérationnel</span><span class="cn-lg down">en panne</span><span class="cn-lg warn">partiel (non associé)</span><span class="cn-lg pcx">peering</span><span class="cn-lg off">absent</span>';

// ===================================================================== adaptateur ENGINE
function shSession(L, name) { L.R = L.R || {}; L.R[name] = L.R[name] || { out: [] }; return { L, name, kind: 'sh', status: 0, noHelpKey: true }; }
function exec(S, line) {
  if (S.kind === 'ios') { try { return CN.ios.exec(S, line); } catch (e) { return { out: '[Simulation] erreur interne : ' + e.message }; } }
  const L = S.L; line = String(line == null ? '' : line);
  if (!line.trim()) return { out: '' };
  L.t = (L.t || 0) + 1; CN.settle(L); if (S.name !== '__fix') { L.shell.hist.push(line); if (L.shell.hist.length > 300) L.shell.hist.shift(); }
  let r; try { r = runLine(S, line); } catch (e) { S.status = 1; r = { out: '[Simulation] erreur interne : ' + e.message, err: 1 }; }
  return { out: r.out || '', clear: r.clear || undefined, err: r.err ? true : undefined };
}
G.ENGINE = {
  writeText(S, file, value) {
    S.L.shell.files[file.replace(/^\.\//, '')] = value;
  },
  createLab, api,
  session: (L, name) => name === 'rt-siege' ? CN.ios.session(L, name) : shSession(L, name),
  prompt: S => S.kind === 'ios' ? CN.ios.prompt(S) : `${USER}@${HOST}:~$ `,
  exec,
  complete: (S, line) => S.kind === 'ios' ? CN.ios.complete(S, line) : shComplete(S, line),
  help: (S, line) => S.kind === 'ios' ? CN.ios.help(S, line) : '',
  classify: t => /^(An error occurred|aws: error|ERROR:|bash: |ssh: |ping: |% |;; communications error|;; no servers|curl: |Bad value|Parameter validation|Error parsing|Unknown options)/.test(t) ? 'err'
    : /%BGP-5-ADJCHANGE: .* Up|changed state to up|%IKEV2-5-SA_UP|READY|Established|status: NOERROR|"State": "(available|associated|active)"|bytes from|"Status": "UP"|"NetworkPathFound": true|!!!!!/.test(t) ? 'okk'
    : /%BGP-3-NOTIFICATION|changed state to down|Down |%TCP-6-BADAUTH|"Status": "DOWN"|"NetworkPathFound": false|blackhole|100% packet loss|Success rate is 0/.test(t) ? 'err'
    : /^\s*(\*>|\*|B |S\*|C |L |S )/.test(t) ? 'chg' : /^(Building configuration|Enter configuration|Type escape|Sending \d|Tracing the route)/.test(t) ? 'sys' : null,
  tabInfo: (L, r) => { if (r === 'rt-siege') { const c = CN.compute(L); const n = Object.values(c.ios.nbrs).filter(x => x.state === 'Established').length; const t = Object.values(c.ios.nbrs).length; return { ok: n === t && t > 0, label: `BGP ${n}/${t}` }; } return { ok: true, label: 'aws · az' }; },
  drawTopo, legend,
  consoles: () => [],
  snapshot: L => JSON.stringify(L),
  restore: (spec, snap) => { const L = typeof snap === 'string' ? JSON.parse(snap) : JSON.parse(JSON.stringify(snap)); L.R = L.R || {}; return L; },
  tick: L => CN.settle(L),
  jmes, shorthand, ipcalc: toolIpcalc,
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

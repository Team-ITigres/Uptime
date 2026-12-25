/* Uptime — cours CCIE « Automatiser sur l'équipement » : les formats de données (espace G.CAUT).
   JSON (messages du module json de Python), jq, XML avec espaces de noms (messages d'expat et de libxml2), YAML 1.1 (types, ancres et messages de PyYAML), yamllint.
   Aucune sortie n'est figée : les outils du poste ctrl, Python et la CLI lisent les fichiers avec ces analyseurs. */
(function (G) {
'use strict';
const X = G.CAUT, { pad } = X;

// ================================================================ JSON : analyseur strict, messages du module json de Python 3.11
function jerr(msg, t, p) { const b = t.slice(0, p), ln = b.split('\n').length, col = p - b.lastIndexOf('\n'); const e = new Error(`${msg}: line ${ln} column ${col} (char ${p})`); e.json = { msg, ln, col, p }; return e; }
// hooks : { obj(paires), num(texte) } pour produire les types de Python
function jparse(t, H = {}) {
  let i = 0; const ws = () => { while (i < t.length && ' \t\n\r'.includes(t[i])) i++; }, bad = (m, p) => { throw jerr(m, t, p); };
  const str = () => { const s = i++; let o = ''; for (;;) { const c = t[i]; if (c === undefined) bad('Unterminated string starting at', s); if (c === '"') { i++; return o; } if (c < ' ') bad('Invalid control character at', i); if (c === '\\') { const n = t[i + 1], k = '"\\/bfnrt'.indexOf(n); if (n === 'u' && /^[0-9a-f]{4}$/i.test(t.slice(i + 2, i + 6))) { o += String.fromCharCode(parseInt(t.slice(i + 2, i + 6), 16)); i += 6; continue; } if (k < 0 || n === undefined) bad(n === 'u' ? 'Invalid \\uXXXX escape' : 'Invalid \\escape', i); o += '"\\/\b\f\n\r\t'[k]; i += 2; continue; } o += c; i++; } };
  const val = () => {
    const c = t[i];
    if (c === '"') return str();
    if (c === '{') {
      const P = []; i++; ws(); if (t[i] === '}') { i++; return H.obj ? H.obj(P) : {}; }
      for (;;) { if (t[i] !== '"') bad('Expecting property name enclosed in double quotes', i); const k = str(); ws(); if (t[i] !== ':') bad('Expecting \':\' delimiter', i); i++; ws(); P.push([k, val()]); ws(); if (t[i] === '}') { i++; break; } if (t[i] !== ',') bad('Expecting \',\' delimiter', i); i++; ws(); }
      return H.obj ? H.obj(P) : Object.fromEntries(P);
    }
    if (c === '[') { const A = []; i++; ws(); if (t[i] === ']') { i++; return A; } for (;;) { A.push(val()); ws(); if (t[i] === ']') { i++; return A; } if (t[i] !== ',') bad('Expecting \',\' delimiter', i); i++; ws(); } }
    for (const [w, v] of [['true', true], ['false', false], ['null', null]]) if (t.startsWith(w, i)) { i += w.length; return v; }
    const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][-+]?\d+)?/.exec(t.slice(i)); if (m) { i += m[0].length; return H.num ? H.num(m[0]) : +m[0]; }
    bad('Expecting value', i);
  };
  ws(); const v = val(); ws(); if (i < t.length) bad('Extra data', i); return v;
}
const J = (o, n = 2) => JSON.stringify(o, null, n);

// ================================================================ jq (sous-ensemble : chemins, filtres, construction, fonctions courantes)
function jqParse(src) {
  const T = []; let m; const re = /\s*(?:("(?:[^"\\]|\\.)*")|(\.\.)|(\.[A-Za-z_][\w]*)|(-?\d+(?:\.\d+)?)|(@?[A-Za-z_]\w*)|(\/\/|==|!=|<=|>=|\?\/\/|[.\[\]{}(),:|<>+\-*/?]))/y;
  while (re.lastIndex < src.length) { const at = re.lastIndex; m = re.exec(src); if (!m) { if (!src.slice(at).trim()) break; throw new Error(`syntax error, unexpected INVALID_CHARACTER (Unix shell quoting issues?) at <top-level>, line 1:\n${src}`); } T.push(m[1] != null ? { s: JSON.parse(m[1]) } : m[2] ? { o: '..' } : m[3] ? { f: m[3].slice(1) } : m[4] != null ? { n: +m[4] } : m[5] ? { w: m[5] } : { o: m[6] }); }
  let p = 0; const is = o => T[p] && T[p].o === o, eat = o => { if (!is(o)) throw new Error(`syntax error, unexpected ${T[p] ? 'token' : 'end of file'} (Unix shell quoting issues?) at <top-level>, line 1:\n${src}`); p++; };
  const pipe = () => { let a = comma(); while (is('|')) { p++; const l = a, r = comma(); a = x => l(x).flatMap(r); } return a; };
  const comma = () => { const A = [alt()]; while (is(',')) { p++; A.push(alt()); } return A.length === 1 ? A[0] : x => A.flatMap(f => f(x)); };
  const alt = () => { let a = or(); while (is('//')) { p++; const l = a, r = or(); a = x => { let v = []; try { v = l(x).filter(y => y != null && y !== false); } catch (e) { v = []; } return v.length ? v : r(x); }; } return a; };
  const or = () => { let a = and(); while (T[p] && T[p].w === 'or') { p++; const l = a, r = and(); a = x => [tr(l(x)[0]) || tr(r(x)[0])]; } return a; };
  const and = () => { let a = cmp(); while (T[p] && T[p].w === 'and') { p++; const l = a, r = cmp(); a = x => [tr(l(x)[0]) && tr(r(x)[0])]; } return a; };
  const tr = v => v != null && v !== false;
  const cmp = () => { const a = add(); const o = T[p] && T[p].o; if (['==', '!=', '<', '>', '<=', '>='].includes(o)) { p++; const b = add(); return x => a(x).flatMap(u => b(x).map(v => o === '==' ? J(u) === J(v) : o === '!=' ? J(u) !== J(v) : o === '<' ? u < v : o === '>' ? u > v : o === '<=' ? u <= v : u >= v)); } return a; };
  const add = () => { let a = post(); while (is('+') || is('-')) { const o = T[p++].o, l = a, r = post(); a = x => l(x).flatMap(u => r(x).map(v => o === '-' ? (Array.isArray(u) ? u.filter(z => !v.some(q => J(q) === J(z))) : u - v) : u == null ? v : v == null ? u : Array.isArray(u) ? u.concat(v) : typeof u === 'object' ? Object.assign({}, u, v) : u + v)); } return a; };
  const ty = v => v == null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'boolean' ? 'boolean' : typeof v;
  const get = (v, k) => { if (v == null) return null; if (typeof k === 'number') { if (!Array.isArray(v)) throw new Error(`Cannot index ${ty(v)} with number`); return v[k < 0 ? v.length + k : k] ?? null; } if (Array.isArray(v) || typeof v !== 'object') throw new Error(`Cannot index ${ty(v)} with "${k}"`); return Object.prototype.hasOwnProperty.call(v, k) ? v[k] : null; };
  const post = () => {
    let a = prim();
    for (;;) {
      const l = a;
      if (T[p] && T[p].f != null) { const k = T[p++].f; a = x => l(x).map(v => get(v, k)); } else if (is('.') && T[p + 1] && T[p + 1].s != null) { const k = T[p + 1].s; p += 2; a = x => l(x).map(v => get(v, k)); } else if (is('?')) { p++; a = x => { try { return l(x); } catch (e) { return []; } }; }
      else if (is('[')) { p++; if (is(']')) { p++; a = x => l(x).flatMap(v => { if (v == null || typeof v !== 'object') throw new Error(`Cannot iterate over ${ty(v)}${v == null ? '' : ` (${J(v, 0)})`}`); return Object.values(v); }); } else if (is(':') || (T[p + 1] && T[p + 1].o === ':')) { let b = 0, e; if (!is(':')) b = T[p++].n; eat(':'); if (!is(']')) e = T[p++].n; eat(']'); a = x => l(x).map(v => v == null ? null : v.slice(b, e)); } else { const k = pipe(); eat(']'); a = x => l(x).flatMap(v => k(x).map(z => get(v, z))); } }
      else return a;
    }
  };
  const prim = () => {
    const t = T[p++]; if (!t) throw new Error(`syntax error, unexpected end of file (Unix shell quoting issues?) at <top-level>, line 1:\n${src}`);
    if (t.s != null) { if (!/\\\(/.test(src)) return () => [t.s]; return () => [t.s]; } if (t.n != null) return () => [t.n]; if (t.f != null) return x => [get(x, t.f)];
    if (t.o === '.') { if (T[p] && T[p].s != null) { const k = T[p++].s; return x => [get(x, k)]; } return x => [x]; } if (t.o === '..') return x => { const o = []; const w = v => { o.push(v); if (v && typeof v === 'object') Object.values(v).forEach(w); }; w(x); return o; };
    if (t.o === '(') { const a = pipe(); eat(')'); return a; } if (t.o === '[') { if (is(']')) { p++; return () => [[]]; } const a = pipe(); eat(']'); return x => [a(x)]; }
    if (t.o === '{') { const F = []; while (!is('}')) { const k = T[p++], n = k.w || k.s; if (is(':')) { p++; F.push([n, alt()]); } else F.push([n, x => [get(x, n)]]); if (is(',')) p++; } eat('}'); return x => F.reduce((A, [k, f]) => A.flatMap(o => f(x).map(v => Object.assign({}, o, { [k]: v }))), [{}]); }
    if (t.w) {
      const A = []; if (is('(')) { p++; A.push(pipe()); while (is(';')) { p++; A.push(pipe()); } eat(')'); } const f = A[0], w = t.w;
      const need = v => { if (v == null) throw new Error(`Cannot iterate over null`); return Object.values(v); }, key = v => { const z = f(v)[0]; return typeof z === 'number' ? z : String(z); }, srt = a => a.slice().sort((u, v) => { const a1 = key(u), b1 = key(v); return a1 < b1 ? -1 : a1 > b1 ? 1 : 0; });
      const FN = { true: () => [true], false: () => [false], null: () => [null], not: x => [!tr(x)], length: x => [x == null ? 0 : typeof x === 'number' ? Math.abs(x) : typeof x === 'string' || Array.isArray(x) ? x.length : Object.keys(x).length], keys: x => [Array.isArray(x) ? x.map((_, i) => i) : Object.keys(x).sort()], type: x => [ty(x)], empty: () => [], tostring: x => [typeof x === 'string' ? x : J(x, 0)], tonumber: x => [+x], first: x => [x[0] ?? null], last: x => [x[x.length - 1] ?? null], add: x => [x.length ? x.reduce((a, b) => Array.isArray(a) ? a.concat(b) : a + b) : null], unique: x => [[...new Map(x.map(v => [J(v), v])).values()].sort()], sort: x => [x.slice().sort()], reverse: x => [x.slice().reverse()], min: x => [Math.min(...x)], max: x => [Math.max(...x)], to_entries: x => [Object.entries(x).map(([k, v]) => ({ key: k, value: v }))], ascii_downcase: x => [x.toLowerCase()], '@csv': x => [x.map(v => typeof v === 'string' ? `"${v}"` : v).join(',')], '@tsv': x => [x.join('\t')],
        select: x => tr(f(x)[0]) ? [x] : [], map: x => [need(x).flatMap(f)], has: x => [Object.prototype.hasOwnProperty.call(x, f(x)[0])], contains: x => [typeof x === 'string' ? x.includes(f(x)[0]) : f(x)[0].every(v => x.includes(v))], startswith: x => [String(x).startsWith(f(x)[0])], endswith: x => [String(x).endsWith(f(x)[0])], test: x => [new RegExp(f(x)[0]).test(x)], join: x => [x.join(f(x)[0])], split: x => [x.split(f(x)[0])], sort_by: x => [srt(x)], unique_by: x => [[...new Map(srt(x).map(v => [J(key(v)), v])).values()]], any: x => [f ? x.some(v => tr(f(v)[0])) : x.some(tr)], all: x => [f ? x.every(v => tr(f(v)[0])) : x.every(tr)],
        group_by: x => { const M = new Map(); for (const v of srt(x)) { const k = J(key(v)); M.has(k) ? M.get(k).push(v) : M.set(k, [v]); } return [[...M.values()]]; } };
      if (!Object.prototype.hasOwnProperty.call(FN, w)) throw new Error(`error: ${w}/${A.length} is not defined at <top-level>, line 1:\n${src}`); return FN[w];
    }
    throw new Error(`syntax error, unexpected '${t.o}' (Unix shell quoting issues?) at <top-level>, line 1:\n${src}`);
  };
  const r = pipe(); if (p < T.length) throw new Error(`syntax error, unexpected token (Unix shell quoting issues?) at <top-level>, line 1:\n${src}`); return r;
}

// ================================================================ XML
/* nœud : { q (nom écrit), n (nom local), ns (espace de noms), a (attributs), c (enfants), t (texte), tail, ln } ;
   erreur : { x: 1, msg (expat), lib (libxml2), ln, col, at } */
function xparse(t) {
  let i = 0; const pos = p => { const b = t.slice(0, p); return [b.split('\n').length, p - b.lastIndexOf('\n') - 1]; };
  const bad = (msg, lib, p) => { const [ln, col] = pos(p); const e = new Error(`${msg}: line ${ln}, column ${col}`); Object.assign(e, { x: 1, msg, lib, ln, col }); throw e; };
  const ent = (s, p) => s.replace(/&([^;\s<&]*;?)/g, (m, k, o) => { const v = { 'lt;': '<', 'gt;': '>', 'amp;': '&', 'quot;': '"', 'apos;': '\'' }[k]; if (v) return v; const c = /^#(x?)([0-9a-f]+);$/i.exec(k); if (c) return String.fromCodePoint(parseInt(c[2], c[1] ? 16 : 10)); return bad(k.endsWith(';') ? 'undefined entity' : 'not well-formed (invalid token)', k.endsWith(';') ? `Entity '${k.slice(0, -1)}' not defined` : 'xmlParseEntityRef: no name', p + o + (k.endsWith(';') ? 0 : 1)); });
  let root = null; const st = [], NS0 = { xml: 'http://www.w3.org/XML/1998/namespace' };
  const text = (s, p) => { if (!st.length) { if (s.trim()) bad(root ? 'junk after document element' : 'syntax error', root ? 'Extra content at the end of the document' : 'Start tag expected, \'<\' not found', p + s.search(/\S/)); return; } const o = st[st.length - 1], v = ent(s, p); if (o.c.length) { const k = o.c[o.c.length - 1]; k.tail = (k.tail || '') + v; } else o.t += v; };
  if (/^\s+<\?xml/.test(t)) bad('XML or text declaration not at start of entity', 'XML declaration allowed only at the start of the document', t.indexOf('<?xml'));
  while (i < t.length) {
    if (t[i] !== '<') { let e = t.indexOf('<', i); if (e < 0) e = t.length; text(t.slice(i, e), i); i = e; continue; }
    if (t.startsWith('<?', i)) { const e = t.indexOf('?>', i); if (e < 0) bad('unclosed token', 'parsing XML declaration: \'?>\' expected', i); i = e + 2; continue; }
    if (t.startsWith('<!--', i)) { const e = t.indexOf('-->', i + 4); if (e < 0) bad('unclosed token', 'Comment not terminated', i); i = e + 3; continue; }
    const m = /^<(\/?)([A-Za-z_][\w.:-]*)?/.exec(t.slice(i)); if (!m[2]) bad('not well-formed (invalid token)', 'StartTag: invalid element name', i + 1);
    let j = i + m[0].length; if (m[1]) { const e = t.indexOf('>', j); if (e < 0 || t.slice(j, e).trim()) bad('not well-formed (invalid token)', 'expected \'>\'', j); const o = st.pop(); if (!o) bad('not well-formed (invalid token)', 'Extra content at the end of the document', i); if (o.q !== m[2]) bad('mismatched tag', `Opening and ending tag mismatch: ${o.q} line ${o.ln} and ${m[2]}`, i + 2); i = e + 1; continue; }
    if (!st.length && root) bad('junk after document element', 'Extra content at the end of the document', i);
    const o = { q: m[2], n: '', ns: '', a: {}, c: [], t: '', ln: pos(i)[0], col: pos(i)[1] }; let self = false;
    for (;;) { const w = /^\s*/.exec(t.slice(j))[0].length; const sp = w > 0; j += w; if (j >= t.length) bad('unclosed token', `Couldn't find end of Start Tag ${o.q} line ${o.ln}`, i); if (t[j] === '>') { j++; break; } if (t.startsWith('/>', j)) { j += 2; self = true; break; } const a = /^([A-Za-z_][\w.:-]*)\s*(=?)\s*("[^"<]*"|'[^'<]*')?/.exec(t.slice(j)); if (!a || !sp) bad('not well-formed (invalid token)', a ? 'attributes construct error' : `Couldn't find end of Start Tag ${o.q} line ${o.ln}`, j); if (!a[2]) bad('not well-formed (invalid token)', `Specification mandates value for attribute ${a[1]}`, j + a[1].length); if (!a[3]) bad('not well-formed (invalid token)', 'AttValue: " or \' expected', j + a[0].length); if (o.a[a[1]] != null) bad('duplicate attribute', `Attribute ${a[1]} redefined`, j); o.a[a[1]] = ent(a[3].slice(1, -1), j); j += a[0].length; }
    const up = st.length ? st[st.length - 1].map : NS0; o.map = Object.assign({}, up); for (const [k, v] of Object.entries(o.a)) if (k === 'xmlns') o.map[''] = v; else if (k.startsWith('xmlns:')) o.map[k.slice(6)] = v;
    const k = o.q.indexOf(':'), px = k < 0 ? '' : o.q.slice(0, k); if (px && o.map[px] == null) bad('unbound prefix', `Namespace prefix ${px} on ${o.q.slice(k + 1)} is not defined`, i); o.n = o.q.slice(k + 1); o.ns = o.map[px] || '';
    if (st.length) st[st.length - 1].c.push(o); else root = o; if (!self) st.push(o); i = j;
  }
  if (st.length) { const o = st[st.length - 1]; bad('no element found', `Premature end of data in tag ${o.q} line ${o.ln}`, t.length); } if (!root) bad('no element found', 'Document is empty', 0); return root;
}
const xesc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const xattr = o => Object.entries(o.a).map(([k, v]) => ` ${k}="${xesc(v).replace(/"/g, '&quot;')}"`).join('');
const xpretty = (o, d = 0) => { const q = '  '.repeat(d), h = `${q}<${o.q}${xattr(o)}`; return o.c.length ? `${h}>\n${o.c.map(c => xpretty(c, d + 1)).join('')}${q}</${o.q}>\n` : o.t.trim() ? `${h}>${xesc(o.t)}</${o.q}>\n` : `${h}/>\n`; };
const xraw = o => `<${o.q}${xattr(o)}${o.c.length || o.t ? `>${xesc(o.t)}${o.c.map(c => xraw(c) + xesc(c.tail || '')).join('')}</${o.q}>` : ' />'}`;
/* chemins : étapes séparées par « / », « // », « * », « . », « .. » non géré ; prédicats [nom='v'], [n] ;
   test(nœud, nom) décide de l'égalité : ElementTree compare {espace}nom, xmllint compare nom sans espace (ou local-name()) */
function xfind(root, path, test) {
  let cur = [root], p = path.replace(/^\.\/(?!\/)/, ''), deep = false; if (p.startsWith('.//')) { deep = true; p = p.slice(3); } else if (p.startsWith('//')) { deep = true; p = p.slice(2); }
  const segs = []; let b = '', q = 0; for (let i = 0; i < p.length; i++) { const c = p[i]; if (c === '{' || c === '[') q++; if (c === '}' || c === ']') q--; if (c === '/' && !q) { segs.push(b); b = ''; if (p[i + 1] === '/') { segs.push('//'); i++; } continue; } b += c; } segs.push(b);
  const all = o => o.c.flatMap(c => [c, ...all(c)]);
  for (const s of segs) { if (s === '//') { deep = true; continue; } if (s === '.' || s === '') continue; const m = /^((?:\{[^}]*\})?[^[\]]*)((?:\[[^\]]*\])*)$/.exec(s); if (!m) throw new Error('invalid predicate'); cur = cur.flatMap(o => { let l = (deep ? all(o) : o.c).filter(c => m[1] === '*' || test(c, m[1])); for (const w of m[2].match(/\[[^\]]*\]/g) || []) { const z = w.slice(1, -1), e = /^([^=]+?)\s*=\s*(['"])(.*)\2$/.exec(z); if (e) l = l.filter(c => e[1] === '.' || e[1] === 'text()' ? c.t === e[3] : e[1] === 'local-name()' ? c.n === e[3] : c.c.some(k => test(k, e[1].trim()) && k.t === e[3])); else if (/^\d+$/.test(z)) l = l.slice(+z - 1, +z); else l = l.filter(c => c.c.some(k => test(k, z))); } return l; }); deep = false; }
  return cur;
}

// ================================================================ YAML 1.1, comme PyYAML
/* H = { map(paires), num(entier), flt(réel) } ; erreur : { y: 1, msg } */
const TRUE = /^(yes|Yes|YES|true|True|TRUE|on|On|ON)$/, FALSE = /^(no|No|NO|false|False|FALSE|off|Off|OFF)$/;
const sexa = s => { const n = s[0] === '-' ? -1 : 1; return n * s.replace(/^[-+]/, '').replace(/_/g, '').split(':').reduce((a, x) => a * 60 + +x, 0); };
function yscalar(s, H = {}) { // résolution d'un scalaire non protégé
  if (s === '' || /^(~|null|Null|NULL)$/.test(s)) return null; if (TRUE.test(s)) return true; if (FALSE.test(s)) return false;
  const I = H.num || (n => n), R = H.flt || (n => n); if (/^[-+]?(0|[1-9][0-9_]*)$/.test(s)) return I(+s.replace(/_/g, '')); if (/^[-+]?0[0-7_]+$/.test(s)) return I(parseInt(s.replace(/_/g, ''), 8)); if (/^[-+]?0x[0-9a-fA-F_]+$/.test(s)) return I(parseInt(s.replace(/_/g, ''), 16)); if (/^[-+]?[1-9][0-9_]*(:[0-5]?[0-9])+$/.test(s)) return I(sexa(s));
  if (/^[-+]?([0-9][0-9_]*)\.[0-9_]*([eE][-+][0-9]+)?$/.test(s) || /^\.[0-9][0-9_]*([eE][-+][0-9]+)?$/.test(s)) return R(+s.replace(/_/g, '')); return s;
}
function yparse(src, H = {}, file = '<unicode string>') {
  const mk = H.map || (P => new Map(P)), raw = src.replace(/\r/g, '').split('\n'), at = (ln, c) => `  in "${file}", line ${ln + 1}, column ${c + 1}`, die = m => { const e = new Error(m); e.y = 1; const z = /line (\d+), column (\d+)(?!.*line)/s.exec(m); e.ln = z ? +z[1] : 1; e.col = z ? +z[2] : 1; e.msg = m; throw e; };
  const anchors = {}; let k = 0, cur = null; const strip = s => { let q = null; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === '\\' && q === '"') i++; else if (c === q) q = null; } else if ((c === '"' || c === '\'') && (i === 0 || /[\s[{,:]/.test(s[i - 1]))) q = c; else if (c === '#' && (i === 0 || /\s/.test(s[i - 1]))) return s.slice(0, i).trimEnd(); } return s.trimEnd(); };
  // ligne logique suivante : { i: colonne du premier caractère, s: contenu sans commentaire, ln }
  const load = () => { while (cur == null && k < raw.length) { const r = raw[k], ind = /^ */.exec(r)[0].length; if (k === 0 || /^(---|\.\.\.)(\s|$)/.test(r)) { if (/^---(\s|$)/.test(r)) { const rest = r.slice(3); if (!strip(rest).trim()) { k++; continue; } cur = { i: 4, s: strip(rest).trim(), ln: k }; k++; break; } if (/^\.\.\./.test(r)) { k = raw.length; break; } } if (r[ind] === '\t' && strip(r).trim()) die(`while scanning for the next token\nfound character '\\t' that cannot start any token\n${at(k, ind)}`); const s = strip(r.slice(ind)); if (!s) { k++; continue; } cur = { i: ind, s, ln: k }; k++; } return cur; };
  const take = () => { const c = cur; cur = null; return c; };
  // fin d'une clé simple : index du « : » hors guillemets et hors collections, ou -1
  const colon = s => { let q = null, d = 0; if (/^["']/.test(s)) { q = s[0]; let i = 1; for (; i < s.length; i++) { if (s[i] === '\\' && q === '"') i++; else if (s[i] === q) { if (q === '\'' && s[i + 1] === '\'') i++; else break; } } const r = /^\s*:(\s|$)/.exec(s.slice(i + 1)); return r ? i + 1 + r[0].indexOf(':') : -1; } if (/^[[{]/.test(s)) { for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === q) q = null; } else if (c === '"' || c === '\'') q = c; else if ('[{'.includes(c)) d++; else if (']}'.includes(c) && !--d) { const r = /^\s*:(\s|$)/.exec(s.slice(i + 1)); return r ? i + 1 + r[0].indexOf(':') : -1; } } return -1; } const m = /:(\s|$)/.exec(s); return m ? m.index : -1; };
  const quoted = (s, ln, col) => { const q = s[0]; let o = '', i = 1; for (;;) { if (i >= s.length) { if (k >= raw.length) die(`while scanning a quoted scalar\n${at(ln, col)}\nfound unexpected end of stream\n${at(raw.length - 1, raw[raw.length - 1].length)}`); s = s.trimEnd() + ' ' + raw[k++].trim(); continue; } const c = s[i]; if (c === q) { if (q === '\'' && s[i + 1] === '\'') { o += '\''; i += 2; continue; } return [o, s.slice(i + 1)]; } if (c === '\\' && q === '"') { const e = s[i + 1], v = { n: '\n', t: '\t', '"': '"', '\\': '\\', '/': '/', 0: '\0', r: '\r' }[e]; if (v == null) die(`while scanning a double-quoted scalar\n${at(ln, col)}\nfound unknown escape character '${e}'\n${at(ln, col + i + 1)}`); o += v; i += 2; continue; } o += c; i++; } };
  const flow = (s, ln, col) => { // collection en ligne ; renvoie [valeur, reste]
    let i = 0; const more = () => { while (i >= s.length) { if (k >= raw.length) die(`while parsing a flow ${s[0] === '[' ? 'sequence' : 'mapping'}\n${at(ln, col)}\nexpected ',' or '${s[0] === '[' ? ']' : '}'}', but got '<stream end>'\n${at(raw.length - 1, 0)}`); s += ' ' + strip(raw[k++]).trim(); } }, ws = () => { for (;;) { more(); if (/\s/.test(s[i])) i++; else return; } };
    const val = () => { ws(); const c = s[i]; if (c === '[') { i++; const A = []; for (;;) { ws(); if (s[i] === ']') { i++; return A; } let v = val(); ws(); if (s[i] === ':' ) { i++; v = mk([[v, val()]]); ws(); } A.push(v); if (s[i] === ',') i++; else if (s[i] !== ']') die(`while parsing a flow sequence\n${at(ln, col)}\nexpected ',' or ']', but got '${s[i] === '}' ? '}' : '<scalar>'}'\n${at(ln, col + i)}`); } } if (c === '{') { i++; const P = []; for (;;) { ws(); if (s[i] === '}') { i++; return mk(P); } const kk = val(); if (kk && typeof kk === 'object') die(`while constructing a mapping\n${at(ln, col)}\nfound unhashable key\n${at(ln, col + 1)}`); ws(); let v = null; if (s[i] === ':') { i++; ws(); if (s[i] !== ',' && s[i] !== '}') v = val(); ws(); } P.push([kk, v]); if (s[i] === ',') i++; else if (s[i] !== '}') die(`while parsing a flow mapping\n${at(ln, col)}\nexpected ',' or '}', but got '${s[i] === ']' ? ']' : '<scalar>'}'\n${at(ln, col + i)}`); } } if (c === '"' || c === '\'') { const k0 = k; const [v, r] = quoted(s.slice(i), ln, col + i); if (k !== k0) { i = 0; s = s[0] + r; i = 1; } else i = s.length - r.length; return v; } if (c === '*') { const m = /^\*([\w-]+)/.exec(s.slice(i)); i += m[0].length; if (!(m[1] in anchors)) die(`found undefined alias '${m[1]}'\n${at(ln, col + i)}`); return anchors[m[1]]; } const b = i; while (i < s.length && !/[,[\]{}]/.test(s[i]) && !(s[i] === ':' && (/[\s,[\]{}]/.test(s[i + 1] || ' ')))) i++; return yscalar(s.slice(b, i).trim(), H); };
    const v = val(); return [v, s.slice(i)];
  };
  const block = (h, ind) => { // scalaire en bloc : | ou >
    const m = /^([|>])([-+]?)(\d?)([-+]?)$/.exec(h.trim()), keep = m[2] || m[4], l = []; let n = m[3] ? ind + +m[3] : -1; while (k < raw.length) { const r = raw[k]; if (!r.trim()) { l.push(''); k++; continue; } const w = /^ */.exec(r)[0].length; if (n < 0) { if (w <= ind) break; n = w; } if (w < n) break; l.push(r.slice(n)); k++; }
    let e = l.length; while (e && l[e - 1] === '') e--; const tail2 = l.length - e, b = l.slice(0, e); let t = m[1] === '|' ? b.join('\n') : b.reduce((a, x, i) => i === 0 ? x : x === '' ? a + '\n' : a + (a.endsWith('\n') || /^\s/.test(x) ? '' : ' ') + x, ''); if (b.length && keep !== '-') t += '\n' + (keep === '+' ? '\n'.repeat(tail2) : ''); return t;
  };
  const value = (s, ln, col, ind) => { // valeur écrite sur la ligne ; ind : indentation du parent
    let an = null, m; if ((m = /^&([\w-]+)(\s+|$)/.exec(s))) { an = m[1]; s = s.slice(m[0].length); col += m[0].length; if (!s) { const n = load(); const v = n && (n.i > ind || (n.i === ind && /^-(\s|$)/.test(n.s))) ? node(n.i) : null; anchors[an] = v; return v; } } if ((m = /^!!?(\w*)\s*/.exec(s))) { s = s.slice(m[0].length); if (m[1] === 'str') return s.replace(/^(["'])(.*)\1$/, '$2'); } let v;
    if (/^[|>][-+0-9]*$/.test(s)) v = block(s, ind); else if (s[0] === '*') { const a = s.slice(1).trim(); if (!(a in anchors)) die(`found undefined alias '${a}'\n${at(ln, col)}`); v = anchors[a]; }
    else if (/^["']/.test(s)) { const [q, r] = quoted(s, ln, col); if (r.trim()) die(`while parsing a block mapping\n${at(ln, Math.max(0, ind))}\nexpected <block end>, but found '<scalar>'\n${at(ln, col + s.length - r.trimStart().length)}`); v = q; }
    else if (/^[[{]/.test(s)) { const [q, r] = flow(s, ln, col); if (r.trim()) die(`while parsing a block mapping\n${at(ln, Math.max(0, ind))}\nexpected <block end>, but found '<scalar>'\n${at(ln, col + s.length - r.trimStart().length)}`); v = q; }
    else { if (/^[@`%]/.test(s)) die(`while scanning for the next token\nfound character '${s[0]}' that cannot start any token\n${at(ln, col)}`); const c = /:(\s|$)/.exec(s); if (c) die(`mapping values are not allowed here\n${at(ln, col + c.index)}`); let t = s; for (;;) { const n = load(); if (!n || n.i <= ind) break; if (colon(n.s) >= 0) die(`mapping values are not allowed here\n${at(n.ln, n.i + colon(n.s))}`); t += ' ' + n.s; take(); } v = yscalar(t, H); }
    if (an) anchors[an] = v; return v;
  };
  const node = ind => { const n = load(); if (!n) return null; if (/^-(\s|$)/.test(n.s)) return seq(n.i); if (colon(n.s) >= 0 || /^\? /.test(n.s)) return map(n.i); take(); return value(n.s, n.ln, n.i, ind - 1); };
  const seq = ind => { const A = [], l0 = cur.ln; for (;;) { const n = load(); if (!n || n.i < ind) break; if (n.i > ind || !/^-(\s|$)/.test(n.s)) { if (n.i === ind && !/^-(\s|$)/.test(n.s) && inMap(ind)) break; die(`while parsing a block collection\n${at(l0, ind)}\nexpected <block end>, but found '${/^-(\s|$)/.test(n.s) ? '<block sequence start>' : colon(n.s) >= 0 && n.i > ind ? '<block mapping start>' : '?'}'\n${at(n.ln, n.i)}`); } take(); const r = n.s.slice(1), w = /^\s*/.exec(r)[0].length, c = r.slice(w); if (!c) { const z = load(); A.push(z && z.i > ind ? node(z.i) : null); continue; } if (/^-(\s|$)/.test(c) || colon(c) >= 0) { cur = { i: ind + 1 + w, s: c, ln: n.ln }; A.push(node(ind + 1 + w)); } else A.push(value(c, n.ln, ind + 1 + w, ind)); } return A; };
  const stack = []; const inMap = i => stack.includes(i);
  const map = ind => { const P = [], l0 = cur.ln; stack.push(ind); for (;;) { const n = load(); if (!n || n.i < ind) break; const c = colon(n.s); if (n.i > ind || (/^-(\s|$)/.test(n.s))) die(`while parsing a block mapping\n${at(l0, ind)}\nexpected <block end>, but found '${/^-(\s|$)/.test(n.s) ? '-' : c >= 0 ? '<block mapping start>' : '<scalar>'}'\n${at(n.ln, n.i)}`); if (c < 0) { const z = (take(), load()); die(`while scanning a simple key\n${at(n.ln, n.i)}\ncould not find expected ':'\n${z ? at(z.ln, z.i) : at(raw.length - 1, 0)}`); } take(); let ks = n.s.slice(0, c).trim(), key; if (/^["']/.test(ks)) key = quoted(ks, n.ln, n.i)[0]; else if (/^[[{]/.test(ks)) die(`while constructing a mapping\n${at(l0, ind)}\nfound unhashable key\n${at(n.ln, n.i)}`); else key = yscalar(ks, H); const r = n.s.slice(c + 1), w = /^\s*/.exec(r)[0].length, v0 = r.slice(w); let v; if (!v0) { const z = load(); v = z && (z.i > ind || (z.i === ind && /^-(\s|$)/.test(z.s))) ? node(z.i) : null; } else v = value(v0, n.ln, n.i + c + 1 + w, ind); if (key === '<<') P.push([MERGE, v]); else P.push([key, v, n.ln, n.i]); if (H.onKey) H.onKey(key, n.ln, n.i, P); } stack.pop(); const own = P.filter(p => p[0] !== MERGE), M = []; for (const p of P) if (p[0] === MERGE) for (const s of Array.isArray(p[1]) ? p[1] : [p[1]]) if (s instanceof Map) for (const [a, b] of s) if (!own.some(q => q[0] === a) && !M.some(q => q[0] === a)) M.push([a, b]); return mk(M.concat(own.map(p => [p[0], p[1]]))); };
  const n0 = load(); if (!n0) return null; const v = node(n0.i); const z = load(); if (z) die(z.i < n0.i || (colon(z.s) >= 0) ? `expected '<document start>', but found '<block mapping start>'\n${at(z.ln, z.i)}` : `expected '<document start>', but found '<scalar>'\n${at(z.ln, z.i)}`); return v;
}
const MERGE = {};
// yamllint : les règles qui comptent ici
function ylint(src, file) {
  const o = [], add = (l, c, lv, m, r) => o.push([l, c, lv, m, r]), ls = src.split('\n'); let first = ls.findIndex(l => l.trim() && !/^\s*#/.test(l)); if (first >= 0 && !/^---/.test(ls[first])) add(first + 1, 1, 'warning', 'missing document start "---"', 'document-start');
  const seen = {}; let bad = null; try { yparse(src, { onKey: (k, ln, i, P) => { const n = P.filter(p => p[0] === k).length; if (n > 1) add(ln + 1, i + 1, 'error', `duplication of key "${k}" in mapping`, 'key-duplicates'); } }, file); } catch (e) { if (!e.y) throw e; bad = e; const t = e.msg.split('\n').filter(x => !/^\s+in "/.test(x)); add(e.ln, e.col, 'error', 'syntax error: ' + t[t.length - 1], 'syntax'); }
  ls.forEach((l, i) => { if (/\s+$/.test(l)) add(i + 1, l.trimEnd().length + 1, 'error', 'trailing spaces', 'trailing-spaces'); const m = /^(\s*(?:- )?[\w-]+:\s+|\s*-\s+)(yes|no|on|off|Yes|No|On|Off|YES|NO|ON|OFF|True|False)\s*(#.*)?$/.exec(l); if (m) add(i + 1, m[1].length + 1, 'warning', 'truthy value should be one of [false, true]', 'truthy'); if (l.length > 80 && !/^\s*#/.test(l)) add(i + 1, 81, 'error', `line too long (${l.length} > 80 characters)`, 'line-length'); }); if (src && !src.endsWith('\n')) add(ls.length, ls[ls.length - 1].length + 1, 'error', 'no new line character at the end of file', 'new-line-at-end-of-file');
  void seen; o.sort((a, b) => a[0] - b[0] || a[1] - b[1]); return { bad, lines: o, text: o.length ? `${file}\n${o.map(x => `  ${pad(x[0] + ':' + x[1], 10)}${pad(x[2], 9)}${x[3]}${x[4] === 'syntax' ? ' ' : '  '}(${x[4]})`).join('\n')}\n` : '', err: o.some(x => x[2] === 'error') };
}
// écriture : ce que yaml.safe_dump produit (style en blocs)
const ystr = s => s === '' || yscalar(s) !== s || /^[,[\]{}#&*!|>'"%@`]|^[-?:](\s|$)|^\s|: |:$| #|\s$/.test(s) || /^(=|<<)$/.test(s) ? `'${s.replace(/'/g, '\'\'')}'` : /[\n\t]/.test(s) ? JSON.stringify(s) : s;
const yleaf = (v, str) => v == null ? 'null' : typeof v === 'boolean' ? String(v) : typeof v === 'string' ? ystr(v) : str ? str(v) : String(v);
function ydump(v, o = {}, d = 0) {
  const q = '  '.repeat(d), ent = m => { const E = [...m]; return o.sort === false ? E : E.sort((a, b) => a[0] < b[0] ? -1 : 1); }; if (v instanceof Map) return v.size ? ent(v).map(([k, x]) => `${q}${yleaf(k, o.str)}:${x instanceof Map ? (x.size ? '\n' + ydump(x, o, d + 1) : ' {}\n') : Array.isArray(x) ? (x.length ? '\n' + ydump(x, o, d) : ' []\n') : ' ' + yleaf(x, o.str) + '\n'}`).join('') : q + '{}\n';
  if (Array.isArray(v)) return v.length ? v.map(x => x instanceof Map && x.size ? `${q}- ${ydump(x, o, d + 1).trimStart()}` : Array.isArray(x) && x.length ? `${q}- ${ydump(x, o, d + 1).trimStart()}` : `${q}- ${x instanceof Map ? '{}' : Array.isArray(x) ? '[]' : yleaf(x, o.str)}\n`).join('') : q + '[]\n'; return q + yleaf(v, o.str) + '\n...\n';
}
Object.assign(X, { jparse, J, jqParse, xparse, xpretty, xraw, xfind, xesc, yparse, yscalar, ylint, ydump });
})(typeof window !== 'undefined' ? window : globalThis);

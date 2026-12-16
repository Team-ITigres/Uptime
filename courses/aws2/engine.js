/* Uptime · AWS 2 — poste d'administration adm-ql01 (Debian 13, bash) avec AWS CLI v2 réelle :
   profils ~/.aws/config et ~/.aws/credentials (clés, rôle assumé, IAM Identity Center), --query (JMESPath), --output json|text|table|yaml,
   formats shorthand / JSON / file://, erreurs et codes de sortie de la CLI. Outils : sed -i, grep, jq, curl, dig, heredoc <<'EOF'.
   Adaptateur window.ENGINE en fin de fichier. */
(function (G) {
'use strict';
const X = G.AWS2; const Q = X.q; const { arr, hex, b36 } = X.util;
const VERSION = 'aws-cli/2.43.8 Python/3.13.11 Linux/6.12.57+deb13-amd64 exe/x86_64.debian.13';
const CSVERSION = 'aws-cli/2.43.3 Python/3.13.11 Linux/6.1.158-180.294.amzn2023.x86_64 exec-env/CloudShell exe/x86_64.amzn.2023'; // même CloudShell que le cours AWS 1
// ===================================================================== JMESPath (sous-ensemble fidèle), formats text/table, syntaxe shorthand
// ===================================================================== JMESPath (sous-ensemble : champs, index, tranches, projections, filtres, multisélections, pipe, fonctions courantes)
const JP = (() => {
  const BP = { EOF: 0, ']': 0, ')': 0, ',': 0, '}': 0, ':': 0, '|': 1, '||': 2, '&&': 3, '==': 5, '!=': 5, '<': 5, '<=': 5, '>': 5, '>=': 5, flatten: 9, '*': 20, filter: 21, '.': 40, '!': 45, '{': 50, '[': 55, '(': 60 };
  function lex(s) {
    const t = []; let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if (/[A-Za-z_]/.test(c)) { let j = i; while (j < s.length && /[A-Za-z0-9_]/.test(s[j])) j++; t.push({ k: 'id', v: s.slice(i, j) }); i = j; continue; }
      if (/[0-9-]/.test(c) && (c !== '-' || /[0-9]/.test(s[i + 1] || ''))) { let j = i + 1; while (j < s.length && /[0-9]/.test(s[j])) j++; t.push({ k: 'num', v: +s.slice(i, j) }); i = j; continue; }
      if (c === '"') { let j = i + 1, v = ''; while (j < s.length && s[j] !== '"') { if (s[j] === '\\') { v += s[j + 1]; j += 2; } else v += s[j++]; } if (j >= s.length) throw new Error('Unclosed quote'); t.push({ k: 'id', v }); i = j + 1; continue; }
      if (c === "'") { let j = i + 1, v = ''; while (j < s.length && s[j] !== "'") { if (s[j] === '\\' && s[j + 1] === "'") { v += "'"; j += 2; } else v += s[j++]; } if (j >= s.length) throw new Error('Unclosed quote'); t.push({ k: 'lit', v }); i = j + 1; continue; }
      if (c === '`') { let j = i + 1; while (j < s.length && s[j] !== '`') j++; const raw = s.slice(i + 1, j).trim(); let v; try { v = JSON.parse(raw); } catch (e) { v = raw; } t.push({ k: 'lit', v }); i = j + 1; continue; }
      const two = s.slice(i, i + 2);
      if (two === '[]') { t.push({ k: 'flatten' }); i += 2; continue; }
      if (two === '[?') { t.push({ k: 'filter' }); i += 2; continue; }
      if (['||', '&&', '==', '!=', '<=', '>='].includes(two)) { t.push({ k: two }); i += 2; continue; }
      if ('.[]{}(),:|*@<>!&'.includes(c)) { t.push({ k: c === '@' ? 'cur' : c }); i++; continue; }
      throw new Error(`Bad jmespath expression: Unknown token '${c}'`);
    }
    t.push({ k: 'EOF' }); return t;
  }
  function parse(s) {
    const T = lex(s); let p = 0;
    const peek = (o = 0) => T[p + o].k, next = () => T[p++];
    const expect = k => { if (peek() !== k) throw new Error(`Expected ${k}, received: ${peek()}`); return next(); };
    const bp = k => BP[k] != null ? BP[k] : 0;
    function expr(rbp = 0) { let left = nud(next()); while (rbp < bp(peek())) left = led(next(), left); return left; }
    function nud(tk) {
      switch (tk.k) {
        case 'lit': return { t: 'lit', v: tk.v };
        case 'num': return { t: 'lit', v: tk.v };
        case 'id': return { t: 'field', n: tk.v };
        case '!': return { t: 'not', e: expr(BP['!']) };
        case 'cur': return { t: 'cur' };
        case '&': return { t: 'ref', e: expr(0) };
        case '(': { const e = expr(0); expect(')'); return e; }
        case '*': return { t: 'vproj', l: { t: 'cur' }, r: peek() === ']' ? { t: 'cur' } : rhs(BP['*']) };
        case 'filter': return filt({ t: 'cur' });
        case '{': return hash();
        case 'flatten': return { t: 'proj', l: { t: 'flat', e: { t: 'cur' } }, r: rhs(BP.flatten) };
        case '[': {
          if (peek() === 'num' || peek() === ':') return idxOrSlice({ t: 'cur' });
          if (peek() === '*' && T[p + 1].k === ']') { next(); next(); return { t: 'proj', l: { t: 'cur' }, r: rhs(BP['*']) }; }
          return list();
        }
        default: throw new Error(`Invalid jmespath expression: Unexpected token: ${tk.k}`);
      }
    }
    function led(tk, left) {
      switch (tk.k) {
        case '.': if (peek() === '*') { next(); return { t: 'vproj', l: left, r: rhs(BP['*']) }; } return { t: 'sub', l: left, r: dotRhs(BP['.']) };
        case '|': return { t: 'pipe', l: left, r: expr(BP['|']) };
        case '||': return { t: 'or', l: left, r: expr(BP['||']) };
        case '&&': return { t: 'and', l: left, r: expr(BP['&&']) };
        case '(': { const args = []; while (peek() !== ')') { args.push(expr(0)); if (peek() === ',') next(); } expect(')'); return { t: 'fn', n: left.n, a: args }; }
        case 'filter': return filt(left);
        case 'flatten': return { t: 'proj', l: { t: 'flat', e: left }, r: rhs(BP.flatten) };
        case '==': case '!=': case '<': case '<=': case '>': case '>=': return { t: 'cmp', op: tk.k, l: left, r: expr(BP[tk.k]) };
        case '[': if (peek() === 'num' || peek() === ':') return idxOrSlice(left); if (peek() === '*' && T[p + 1].k === ']') { next(); next(); return { t: 'proj', l: left, r: rhs(BP['*']) }; } throw new Error('Invalid jmespath expression');
        default: throw new Error('Invalid jmespath expression: Unexpected token ' + tk.k);
      }
    }
    function filt(left) { const c = expr(0); expect(']'); return { t: 'fproj', l: left, c, r: rhs(BP.filter) }; }
    function idxOrSlice(left) {
      const parts = [null, null, null]; let i = 0;
      while (peek() !== ']') { if (peek() === ':') { next(); i++; if (i > 2) throw new Error('Too many colons in slice expression'); } else parts[i] = next().v; }
      next();
      if (i === 0) return { t: 'sub', l: left, r: { t: 'idx', i: parts[0] } };
      return { t: 'proj', l: { t: 'slice', e: left, s: parts }, r: rhs(BP['*']) };
    }
    function list() { const items = []; while (peek() !== ']') { items.push(expr(0)); if (peek() === ',') next(); } next(); return { t: 'mlist', items }; }
    function hash() { const pairs = []; while (peek() !== '}') { const k = next(); if (k.k !== 'id') throw new Error('Expected key in multiselect hash'); expect(':'); pairs.push([k.v, expr(0)]); if (peek() === ',') next(); } next(); return { t: 'mhash', pairs }; }
    function dotRhs(rb) { const k = peek(); if (k === 'id') return nud(next()); if (k === '[') { next(); return list(); } if (k === '{') { next(); return hash(); } throw new Error('Expected identifier, \'[\' or \'{\' after dot'); }
    function rhs(rb) { const k = peek(); if (bp(k) < 10) return { t: 'cur' }; if (k === '[' || k === 'filter') return expr(rb); if (k === '.') { next(); return dotRhs(rb); } throw new Error('Invalid jmespath expression: syntax error'); }
    const ast = expr(0); if (peek() !== 'EOF') throw new Error(`Invalid jmespath expression: Unexpected token: ${peek()}`); return ast;
  }
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  const truthy = v => !(v === false || v == null || v === '' || (Array.isArray(v) && !v.length) || (isObj(v) && !Object.keys(v).length));
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const FN = {
    length: v => v == null ? null : typeof v === 'string' || Array.isArray(v) ? v.length : Object.keys(v).length,
    contains: (h, n) => Array.isArray(h) ? h.some(x => eq(x, n)) : typeof h === 'string' ? h.includes(n) : false,
    starts_with: (s, p) => String(s).startsWith(p), ends_with: (s, p) => String(s).endsWith(p),
    sort: a => a.slice().sort((x, y) => x < y ? -1 : x > y ? 1 : 0), reverse: a => typeof a === 'string' ? a.split('').reverse().join('') : a.slice().reverse(),
    join: (sep, a) => a.join(sep), keys: o => Object.keys(o), values: o => Object.values(o), to_string: v => typeof v === 'string' ? v : JSON.stringify(v), to_number: v => +v,
    max: a => a.length ? Math.max(...a) : null, min: a => a.length ? Math.min(...a) : null, sum: a => a.reduce((s, x) => s + x, 0), avg: a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null,
    not_null: (...a) => a.find(x => x != null) ?? null, type: v => v == null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'object' ? 'object' : typeof v,
  };
  function ev(n, v) {
    switch (n.t) {
      case 'lit': return n.v;
      case 'cur': return v;
      case 'field': return isObj(v) ? (v[n.n] === undefined ? null : v[n.n]) : null;
      case 'sub': return ev(n.r, ev(n.l, v));
      case 'idx': if (!Array.isArray(v)) return null; { const i = n.i < 0 ? v.length + n.i : n.i; return v[i] === undefined ? null : v[i]; }
      case 'slice': { const b = ev(n.e, v); if (!Array.isArray(b)) return null; const [s, e, st] = n.s; const step = st || 1; const len = b.length; const nrm = (x, d) => x == null ? d : x < 0 ? Math.max(0, len + x) : Math.min(len, x); const out = []; if (step > 0) for (let i = nrm(s, 0); i < nrm(e, len); i += step) out.push(b[i]); else for (let i = s == null ? len - 1 : nrm(s, 0); i > (e == null ? -1 : nrm(e, 0)); i += step) out.push(b[i]); return out; }
      case 'proj': { const b = ev(n.l, v); if (!Array.isArray(b)) return null; const out = []; for (const x of b) { const r = ev(n.r, x); if (r != null) out.push(r); } return out; }
      case 'vproj': { const b = ev(n.l, v); if (!isObj(b)) return null; const out = []; for (const x of Object.values(b)) { const r = ev(n.r, x); if (r != null) out.push(r); } return out; }
      case 'fproj': { const b = ev(n.l, v); if (!Array.isArray(b)) return null; const out = []; for (const x of b) if (truthy(ev(n.c, x))) { const r = ev(n.r, x); if (r != null) out.push(r); } return out; }
      case 'flat': { const b = ev(n.e, v); if (!Array.isArray(b)) return null; const out = []; for (const x of b) Array.isArray(x) ? out.push(...x) : out.push(x); return out; }
      case 'mlist': return v == null ? null : n.items.map(i => ev(i, v));
      case 'mhash': { if (v == null) return null; const o = {}; for (const [k, e] of n.pairs) o[k] = ev(e, v); return o; }
      case 'pipe': return ev(n.r, ev(n.l, v));
      case 'or': { const a = ev(n.l, v); return truthy(a) ? a : ev(n.r, v); }
      case 'and': { const a = ev(n.l, v); return truthy(a) ? ev(n.r, v) : a; }
      case 'not': return !truthy(ev(n.e, v));
      case 'cmp': { const a = ev(n.l, v), b = ev(n.r, v); switch (n.op) { case '==': return eq(a, b); case '!=': return !eq(a, b); default: if (typeof a !== 'number' || typeof b !== 'number') return null; return n.op === '<' ? a < b : n.op === '<=' ? a <= b : n.op === '>' ? a > b : a >= b; } }
      case 'ref': return n;
      case 'fn': {
        if (n.n === 'sort_by' || n.n === 'max_by' || n.n === 'min_by') { const a = ev(n.a[0], v); const r = n.a[1].e; if (!Array.isArray(a)) return null; const k = x => ev(r, x); if (n.n === 'sort_by') return a.slice().sort((x, y) => k(x) < k(y) ? -1 : k(x) > k(y) ? 1 : 0); const s = a.slice().sort((x, y) => k(x) < k(y) ? -1 : k(x) > k(y) ? 1 : 0); return n.n === 'max_by' ? s[s.length - 1] : s[0]; }
        const f = FN[n.n]; if (!f) throw new Error(`Unknown function: ${n.n}()`); return f(...n.a.map(a => ev(a, v)));
      }
      default: return null;
    }
  }
  return { search: (data, expr) => ev(parse(expr), data), parse };
})();
X.jmespath = JP;

// ===================================================================== formats de sortie
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const scal = v => v == null || typeof v !== 'object';
const cell = v => v == null ? 'None' : typeof v === 'boolean' ? (v ? 'True' : 'False') : typeof v === 'object' ? JSON.stringify(v) : String(v);
function fmtText(v) {
  const lines = [];
  const walk = (x) => {
    if (scal(x)) { lines.push(cell(x)); return; }
    if (Array.isArray(x)) { if (!x.length) return; if (x.every(scal)) { lines.push(x.map(cell).join('\t')); return; } for (const y of x) { if (Array.isArray(y) && y.every(scal)) lines.push(y.map(cell).join('\t')); else walk(y); } return; }
    const keys = Object.keys(x).sort(); const sc = keys.filter(k => scal(x[k])); if (sc.length) lines.push(sc.map(k => cell(x[k])).join('\t'));
    for (const k of keys.filter(k => !scal(x[k]))) walk(x[k]);
  };
  walk(v); return lines.filter(l => l !== '').join('\n');
}
function fmtTable(title, v) {
  const secs = [];
  const sect = (t, x, depth) => {
    if (scal(x)) { secs.push({ t, rows: [[cell(x)]], d: depth }); return; }
    if (Array.isArray(x)) {
      if (!x.length) return;
      if (x.every(scal)) { secs.push({ t, rows: x.map(y => [cell(y)]), d: depth }); return; }
      if (x.every(y => Array.isArray(y))) { secs.push({ t, rows: x.map(r => r.map(cell)), d: depth }); return; }
      const objs = x.filter(isObj); const ks = []; for (const o of objs) for (const k of Object.keys(o)) if (scal(o[k]) && !ks.includes(k)) ks.push(k);
      if (ks.length) secs.push({ t, head: ks, rows: objs.map(o => ks.map(k => o[k] === undefined ? '' : cell(o[k]))), d: depth });
      for (const o of objs) { for (const k of Object.keys(o).filter(k => !scal(o[k]))) sect(k, o[k], depth + 1); }
      return;
    }
    const sc = Object.keys(x).filter(k => scal(x[k]));
    if (sc.length) secs.push({ t, rows: sc.map(k => [k, cell(x[k])]), kv: true, d: depth }); else secs.push({ t, rows: [], d: depth });
    for (const k of Object.keys(x).filter(k => !scal(x[k]))) sect(k, x[k], depth + 1);
  };
  sect(title, v, 0);
  if (!secs.length) return '';
  const pad = (s, w) => s + ' '.repeat(Math.max(0, w - s.length));
  const center = (s, w) => { const l = Math.floor((w - s.length) / 2); return ' '.repeat(Math.max(0, l)) + s + ' '.repeat(Math.max(0, w - s.length - l)); };
  // largeur : chaque section garde sa propre grille, alignée à droite sur la plus large
  const widths = secs.map(s => { const n = Math.max(1, ...s.rows.map(r => r.length), s.head ? s.head.length : 0); const w = Array(n).fill(0); for (const r of s.rows.concat(s.head ? [s.head] : [])) r.forEach((c, i) => { w[i] = Math.max(w[i], c.length + 4); }); return w; });
  const total = Math.max(...secs.map((s, i) => widths[i].reduce((a, b) => a + b, 0) + widths[i].length - 1), ...secs.map(s => s.t.length + 4));
  const out = [];
  secs.forEach((s, i) => {
    const w = widths[i]; const used = w.reduce((a, b) => a + b, 0) + w.length - 1; w[w.length - 1] += total - used;
    const ind = '|'.repeat(0);
    if (i === 0) out.push('-'.repeat(total + 2));
    out.push(ind + '|' + center(s.t, total) + '|');
    const sep = '+' + w.map(x => '-'.repeat(x)).join('+') + '+';
    out.push(sep);
    if (s.head) { out.push('|' + s.head.map((h, j) => center(h, w[j])).join('|') + '|'); out.push(sep); }
    for (const r of s.rows) out.push('|' + w.map((x, j) => pad(s.kv && j === 0 ? '  ' + (r[j] || '') : '  ' + (r[j] != null ? r[j] : ''), x)).join('|') + '|');
    if (s.rows.length) out.push(sep);
  });
  return out.join('\n');
}
X.fmt = Object.assign(X.fmt || {}, { text: fmtText, table: fmtTable });

// ===================================================================== analyse des arguments (shorthand AWS CLI)
function splitTop(s, sep = ',') { const out = []; let d = 0, q = null, cur = ''; for (const c of s) { if (q) { if (c === q) q = null; cur += c; continue; } if (c === '"' || c === "'") { q = c; cur += c; continue; } if ('[{'.includes(c)) d++; if (']}'.includes(c)) d--; if (c === sep && d === 0) { out.push(cur); cur = ''; continue; } cur += c; } out.push(cur); return out.map(x => x.trim()).filter(x => x !== ''); }
const unq = s => { s = String(s).trim(); return /^(["']).*\1$/.test(s) ? s.slice(1, -1) : s; };
function shorthand(s) {
  s = String(s).trim();
  if (/^[[{]/.test(s)) { try { return JSON.parse(s); } catch (e) { if (s[0] === '[') return splitTop(s.slice(1, -1)).map(x => x.trim()[0] === '{' ? shorthand(x.trim().slice(1, -1)) : unq(x)); if (s[0] === '{') return shorthand(s.slice(1, -1)); } }
  const o = {}; let last = null;
  for (const seg of splitTop(s)) {
    const eqi = seg.indexOf('=');
    if (eqi < 0 || /^[[{]/.test(seg)) { if (last == null) throw new Error(`Error parsing parameter: Expected: '=', received: 'EOF' for input: ${s}`); o[last] = arr(o[last]).concat([unq(seg)]); continue; }
    const k = seg.slice(0, eqi).trim(), v = seg.slice(eqi + 1).trim(); last = k;
    o[k] = v[0] === '[' ? (v === '[]' ? [] : splitTop(v.slice(1, -1)).map(x => x[0] === '{' ? shorthand(x.slice(1, -1)) : unq(x))) : v[0] === '{' ? shorthand(v.slice(1, -1)) : unq(v);
  }
  return o;
}
X.shorthand = shorthand;
const bool = v => v === true || /^true$/i.test(String(v));


// ===================================================================== catalogue des commandes AWS CLI simulées
// mini-langage : nom!  obligatoire · nom*  liste (nargs+) · nom?  booléen (--x / --no-x) · nom{}  structure (JSON, shorthand, file://) · nom[]  liste de structures · nom@  document texte (JSON brut, file://)
const SPEC = {};
const fl = s => { const o = {}; for (const t of String(s).split(/\s+/).filter(Boolean)) { const m = /^([a-z0-9-]+)(!?)(\*|\?|\{\}|\[\]|@)?(!?)$/.exec(t); if (!m) throw new Error('spec ' + t); o['--' + m[1]] = { req: !!(m[2] || m[4]), kind: { '*': 'l', '?': 'b', '{}': 'j', '[]': 'jl', '@': 'd' }[m[3]] || 's' }; } return o; };
const S_ = (svc, ops) => { SPEC[svc] = SPEC[svc] || {}; for (const [k, v] of Object.entries(ops)) SPEC[svc][k] = fl(v); };
S_('organizations', {
  'create-organization': 'feature-set', 'describe-organization': '', 'list-roots': '',
  'create-organizational-unit': 'parent-id! name!', 'delete-organizational-unit': 'organizational-unit-id!', 'update-organizational-unit': 'organizational-unit-id! name', 'describe-organizational-unit': 'organizational-unit-id!',
  'list-organizational-units-for-parent': 'parent-id!', 'list-accounts': '', 'list-accounts-for-parent': 'parent-id!', 'list-children': 'parent-id! child-type!', 'list-parents': 'child-id!', 'describe-account': 'account-id!',
  'invite-account-to-organization': 'target!{} notes', 'accept-handshake': 'handshake-id!', 'decline-handshake': 'handshake-id!', 'cancel-handshake': 'handshake-id!', 'list-handshakes-for-organization': '', 'list-handshakes-for-account': '',
  'create-account': 'email! account-name! role-name iam-user-access-to-billing', 'describe-create-account-status': 'create-account-request-id!', 'list-create-account-status': 'states*',
  'move-account': 'account-id! source-parent-id! destination-parent-id!', 'enable-policy-type': 'root-id! policy-type!', 'disable-policy-type': 'root-id! policy-type!',
  'create-policy': 'content!@ description! name! type!', 'update-policy': 'policy-id! name description content@', 'describe-policy': 'policy-id!', 'delete-policy': 'policy-id!', 'list-policies': 'filter!', 'list-policies-for-target': 'target-id! filter!', 'list-targets-for-policy': 'policy-id!',
  'attach-policy': 'policy-id! target-id!', 'detach-policy': 'policy-id! target-id!', 'enable-aws-service-access': 'service-principal!', 'disable-aws-service-access': 'service-principal!', 'list-aws-service-access-for-organization': '',
  'register-delegated-administrator': 'account-id! service-principal!', 'list-delegated-administrators': 'service-principal', 'list-delegated-services-for-account': 'account-id!', 'leave-organization': '',
});
S_('sts', { 'get-caller-identity': '' });
S_('iam', { 'list-users': '', 'get-user': 'user-name', 'list-access-keys': 'user-name', 'get-access-key-last-used': 'access-key-id!', 'update-access-key': 'access-key-id! status! user-name', 'delete-access-key': 'access-key-id! user-name', 'list-roles': 'path-prefix', 'get-role': 'role-name!', 'list-attached-role-policies': 'role-name!', 'list-attached-user-policies': 'user-name!', 'list-account-aliases': '' });
S_('sso-admin', {
  'list-instances': '', 'create-instance': 'name', 'create-permission-set': 'instance-arn! name! description session-duration relay-state', 'list-permission-sets': 'instance-arn!', 'describe-permission-set': 'instance-arn! permission-set-arn!', 'update-permission-set': 'instance-arn! permission-set-arn! description session-duration',
  'attach-managed-policy-to-permission-set': 'instance-arn! permission-set-arn! managed-policy-arn!', 'detach-managed-policy-from-permission-set': 'instance-arn! permission-set-arn! managed-policy-arn!', 'list-managed-policies-in-permission-set': 'instance-arn! permission-set-arn!',
  'put-inline-policy-to-permission-set': 'instance-arn! permission-set-arn! inline-policy!@', 'get-inline-policy-for-permission-set': 'instance-arn! permission-set-arn!',
  'create-account-assignment': 'instance-arn! target-id! target-type! permission-set-arn! principal-type! principal-id!', 'delete-account-assignment': 'instance-arn! target-id! target-type! permission-set-arn! principal-type! principal-id!', 'describe-account-assignment-creation-status': 'instance-arn! account-assignment-creation-request-id!', 'list-account-assignments': 'instance-arn! account-id! permission-set-arn!',
  'provision-permission-set': 'instance-arn! permission-set-arn! target-type! target-id', 'list-accounts-for-provisioned-permission-set': 'instance-arn! permission-set-arn! provisioning-status', 'list-permission-sets-provisioned-to-account': 'instance-arn! account-id!',
});
S_('identitystore', { 'list-groups': 'identity-store-id! filters[]', 'get-group-id': 'identity-store-id! alternate-identifier!{}', 'list-users': 'identity-store-id!', 'list-group-memberships': 'identity-store-id! group-id!' });
S_('s3api', { 'list-buckets': '', 'create-bucket': 'bucket! create-bucket-configuration{}', 'head-bucket': 'bucket!', 'get-bucket-location': 'bucket!', 'put-bucket-versioning': 'bucket! versioning-configuration!{}', 'get-bucket-versioning': 'bucket!', 'put-public-access-block': 'bucket! public-access-block-configuration!{}', 'get-public-access-block': 'bucket!', 'put-bucket-policy': 'bucket! policy!@', 'get-bucket-policy': 'bucket!', 'delete-bucket-policy': 'bucket!', 'get-bucket-website': 'bucket!', 'get-bucket-encryption': 'bucket!', 'list-objects-v2': 'bucket! prefix' });
S_('kms', { 'create-key': 'description policy@ key-usage key-spec', 'describe-key': 'key-id!', 'list-keys': '', 'list-aliases': '', 'create-alias': 'alias-name! target-key-id!', 'enable-key-rotation': 'key-id! rotation-period-in-days', 'get-key-rotation-status': 'key-id!', 'get-key-policy': 'key-id! policy-name', 'put-key-policy': 'key-id! policy-name policy!@ bypass-policy-lockout-safety-check?', 'schedule-key-deletion': 'key-id! pending-window-in-days', 'cancel-key-deletion': 'key-id!', 'enable-key': 'key-id!', 'disable-key': 'key-id!' });
S_('cloudtrail', { 'create-trail': 'name! s3-bucket-name! s3-key-prefix is-multi-region-trail? enable-log-file-validation? is-organization-trail? kms-key-id include-global-service-events?', 'update-trail': 'name! s3-bucket-name is-multi-region-trail? enable-log-file-validation? kms-key-id', 'start-logging': 'name!', 'stop-logging': 'name!', 'delete-trail': 'name!', 'describe-trails': 'trail-name-list*', 'get-trail': 'name!', 'get-trail-status': 'name!', 'lookup-events': 'lookup-attributes[] max-results start-time end-time' });
S_('guardduty', { 'list-detectors': '', 'create-detector': 'enable?', 'get-detector': 'detector-id!', 'enable-organization-admin-account': 'admin-account-id!', 'list-organization-admin-accounts': '', 'update-organization-configuration': 'detector-id! auto-enable? auto-enable-organization-members features[] data-sources{}', 'describe-organization-configuration': 'detector-id!', 'create-members': 'detector-id! account-details![]', 'list-members': 'detector-id! only-associated', 'list-findings': 'detector-id! finding-criteria{}', 'get-findings': 'detector-id! finding-ids!*', 'archive-findings': 'detector-id! finding-ids!*', 'unarchive-findings': 'detector-id! finding-ids!*' });
S_('ec2', { 'describe-vpcs': 'vpc-ids* filters[]', 'describe-subnets': 'subnet-ids* filters[]', 'describe-security-groups': 'group-ids* group-names* filters[]', 'describe-instances': 'instance-ids* filters[]', 'describe-availability-zones': '', 'describe-regions': '', 'authorize-security-group-ingress': 'group-id! protocol port cidr source-group ip-permissions[]', 'revoke-security-group-ingress': 'group-id! protocol port cidr source-group ip-permissions[]', 'create-launch-template': 'launch-template-name! launch-template-data!{} version-description', 'create-launch-template-version': 'launch-template-name launch-template-id launch-template-data!{} source-version version-description', 'modify-launch-template': 'launch-template-name launch-template-id default-version!', 'describe-launch-templates': 'launch-template-names*', 'describe-launch-template-versions': 'launch-template-name launch-template-id versions*', 'stop-instances': 'instance-ids!*', 'start-instances': 'instance-ids!*', 'terminate-instances': 'instance-ids!*' });
S_('elbv2', { 'create-target-group': 'name! protocol port vpc-id target-type health-check-protocol health-check-path health-check-interval-seconds healthy-threshold-count unhealthy-threshold-count matcher{}', 'modify-target-group': 'target-group-arn! health-check-path health-check-interval-seconds healthy-threshold-count matcher{}', 'describe-target-groups': 'names* target-group-arns* load-balancer-arn', 'register-targets': 'target-group-arn! targets![]', 'deregister-targets': 'target-group-arn! targets![]', 'describe-target-health': 'target-group-arn!', 'create-load-balancer': 'name! subnets* security-groups* scheme type ip-address-type', 'set-subnets': 'load-balancer-arn! subnets!*', 'describe-load-balancers': 'names* load-balancer-arns*', 'create-listener': 'load-balancer-arn! protocol! port! certificates[] ssl-policy default-actions![]', 'modify-listener': 'listener-arn! default-actions[] ssl-policy certificates[]', 'delete-listener': 'listener-arn!', 'describe-listeners': 'load-balancer-arn listener-arns*', 'describe-ssl-policies': 'names*' });
S_('autoscaling', { 'create-auto-scaling-group': 'auto-scaling-group-name! launch-template{} min-size max-size desired-capacity vpc-zone-identifier target-group-arns* health-check-type health-check-grace-period', 'update-auto-scaling-group': 'auto-scaling-group-name! launch-template{} min-size max-size desired-capacity vpc-zone-identifier health-check-type health-check-grace-period', 'set-desired-capacity': 'auto-scaling-group-name! desired-capacity!', 'describe-auto-scaling-groups': 'auto-scaling-group-names*', 'describe-scaling-activities': 'auto-scaling-group-name max-items', 'put-scaling-policy': 'auto-scaling-group-name! policy-name! policy-type target-tracking-configuration{}', 'describe-policies': 'auto-scaling-group-name', 'attach-traffic-sources': 'auto-scaling-group-name! traffic-sources![]' });
S_('acm', { 'list-certificates': '', 'describe-certificate': 'certificate-arn!' });
S_('rds', { 'describe-db-instances': 'db-instance-identifier', 'describe-db-subnet-groups': '', 'modify-db-instance': 'db-instance-identifier! multi-az? publicly-accessible? backup-retention-period deletion-protection? apply-immediately? db-instance-class', 'reboot-db-instance': 'db-instance-identifier! force-failover?', 'describe-events': 'source-identifier source-type duration' });
S_('route53', { 'list-hosted-zones': '', 'list-hosted-zones-by-name': 'dns-name', 'get-hosted-zone': 'id!', 'list-resource-record-sets': 'hosted-zone-id!', 'change-resource-record-sets': 'hosted-zone-id! change-batch!{}', 'get-change': 'id!', 'create-health-check': 'caller-reference! health-check-config!{}', 'list-health-checks': '', 'get-health-check-status': 'health-check-id!' });
const WAITERS = { rds: { 'db-instance-available': 'db-instance-identifier!' }, elbv2: { 'load-balancer-available': 'names*', 'target-in-service': 'target-group-arn!' }, ec2: { 'instance-terminated': 'instance-ids!*', 'instance-stopped': 'instance-ids!*' } };
const ALL_SVC = ['accessanalyzer', 'acm', 'autoscaling', 'backup', 'cloudformation', 'cloudtrail', 'cloudwatch', 'configservice', 'configure', 'controltower', 'ec2', 'ecs', 'eks', 'elbv2', 'guardduty', 'help', 'iam', 'identitystore', 'kms', 'lambda', 'logs', 'organizations', 'rds', 'route53', 's3', 's3api', 'securityhub', 'sso', 'sso-admin', 'ssm', 'sts'];
const pascal = op => op.split('-').map(w => ({ aws: 'AWS', db: 'DB', ssl: 'SSL', v2: 'V2' })[w] || w[0].toUpperCase() + w.slice(1)).join('');
X.CLI = { SPEC, pascal };

// ===================================================================== fichiers du poste (chemins, lecture, écriture)
const HOME = X.HOME;
const sh = S => S.fs || S.L.shell; // CloudShell (console) : système de fichiers propre, éphémère
function absPath(S, p) {
  p = String(p == null ? '' : p);
  if (p === '~' || p.startsWith('~/')) p = (S && S.cs ? CSHOME : HOME) + p.slice(1);
  if (!p.startsWith('/')) p = (sh(S).cwd === '/' ? '' : sh(S).cwd) + '/' + p;
  const out = []; for (const seg of p.split('/')) { if (!seg || seg === '.') continue; if (seg === '..') out.pop(); else out.push(seg); }
  return '/' + out.join('/');
}
const isDir = (S, p) => p === '/' || p === '/home' || sh(S).dirs.includes(p) || Object.keys(sh(S).files).some(f => f.startsWith(p + '/'));
const rd = (S, p) => { const a = absPath(S, p); return Object.prototype.hasOwnProperty.call(sh(S).files, a) ? sh(S).files[a] : null; };
const wr = (S, p, t) => { const a = absPath(S, p); if (a === '/dev/null') return true; const dir = a.slice(0, a.lastIndexOf('/')) || '/'; if (!isDir(S, dir)) return false; sh(S).files[a] = t; return true; };
const CSHOME = '/home/cloudshell-user';
const tildify = p => p === HOME ? '~' : p.startsWith(HOME + '/') ? '~' + p.slice(HOME.length) : p;
const CFG = HOME + '/.aws/config', CRED = HOME + '/.aws/credentials';

// ===================================================================== identifiants : profils, rôle assumé, IAM Identity Center
const envGet = (S, n) => { const e = sh(S).env; if (n === '?') return String(S.status || 0); if (n === 'HOME') return S.cs ? CSHOME : HOME; if (n === 'USER' || n === 'LOGNAME') return S.cs ? 'cloudshell-user' : 'quentin'; if (n === 'PWD') return sh(S).cwd; if (n === 'HOSTNAME') return 'adm-ql01'; if (n === 'SHELL') return '/bin/bash'; return e[n] != null ? e[n] : ''; };
const cfgs = S => ({ cfg: X.ini.parse(sh(S).files[CFG] || ''), cr: X.ini.parse(sh(S).files[CRED] || '') });
const secOf = (cfg, name) => name === 'default' ? cfg.default : cfg['profile ' + name];
function creds(S, name, depth = 0) {
  if (S.cs && !S.fs.env.AWS_PROFILE && name === 'default') { const w = S.who(); if (!X.principal(S.L, w).err) return { desc: w, how: 'container-role' }; }
  const L = S.L; const { cfg, cr } = cfgs(S); const s = secOf(cfg, name), c = cr[name];
  if (!s && !c) return { err: `\nThe config profile (${name}) could not be found`, code: 255 };
  const p = s || {};
  if (p.role_arn) {
    if (depth > 3) return { err: '\nInfinite loop in credential configuration detected. Attempting to load from profile ' + name, code: 255 };
    if (!p.source_profile && !p.credential_source) return { err: '\nPartial credentials found in assume-role, missing: source_profile or credential_source', code: 255 };
    const src = creds(S, p.source_profile, depth + 1); if (src.err) return src;
    const P = X.principal(L, src.desc); const m = /^arn:aws:iam::(\d{12}):role\/(?:.*\/)?([\w+=,.@-]+)$/.exec(p.role_arn);
    const deny = `\nAn error occurred (AccessDenied) when calling the AssumeRole operation: User: ${P.arn} is not authorized to perform: sts:AssumeRole on resource: ${p.role_arn}`;
    if (!m) return { err: `\nAn error occurred (ValidationError) when calling the AssumeRole operation: ${p.role_arn} is invalid`, code: 254 };
    if (X.evaluate(L, P, 'sts:AssumeRole', p.role_arn).d !== 'allow') return { err: deny, code: 254 };
    const A = L.accts[m[1]]; const r = A && Q.role(A, m[2]);
    if (!r || X.evalDocs([r.trust], 'sts:AssumeRole', p.role_arn, {}, { acct: P.acct, arn: P.arn, roleArn: P.roleArn }).d !== 'allow') return { err: deny, code: 254 };
    return { desc: { k: 'role', acct: m[1], role: m[2], session: p.role_session_name || 'botocore-session-' + (1765700000 + (X.util.hash(name) % 99999)) }, how: 'assume-role' };
  }
  if (p.sso_session || p.sso_start_url) {
    const sess = p.sso_session; const ss = sess ? cfg['sso-session ' + sess] : p;
    if (sess && !ss) return { err: `\nThe profile "${name}" is configured to use the SSO token provider but the "${sess}" sso_session configuration does not exist.`, code: 255 };
    const miss = ['sso_account_id', 'sso_role_name'].filter(k => !p[k]); if (miss.length) return { err: `\nThe profile "${name}" is configured to use SSO but is missing required configuration: ${miss.join(', ')}`, code: 255 };
    if (!L.sso.logged || ss.sso_start_url !== X.IC_START) return { err: `\nError loading SSO Token: Token for ${sess || ss.sso_start_url} does not exist`, code: 255 };
    if (!X.ssoAccess(L, 'quentin.lemaire', p.sso_account_id, p.sso_role_name)) return { err: '\nAn error occurred (ForbiddenException) when calling the GetRoleCredentials operation: No access', code: 254 };
    return { desc: { k: 'sso', acct: p.sso_account_id, pset: p.sso_role_name, session: 'quentin.lemaire@aurora-sport.fr' }, how: 'sso' };
  }
  if (c && c.aws_access_key_id) {
    for (const A of Object.values(L.accts)) for (const u of A.iam.users) { const k = u.keys.find(x => x.id === c.aws_access_key_id); if (k) { if (k.status !== 'Active') return { badKey: true, code: 254 }; return { desc: { k: 'user', acct: A.id, name: u.name }, how: 'shared-credentials-file', key: k.id }; } }
    return { badKey: true, code: 254 };
  }
  return { err: '\nUnable to locate credentials. You can configure credentials by running "aws configure".', code: 253 };
}
X.creds = creds;
const profName = (S, g) => g.profile || envGet(S, 'AWS_PROFILE') || 'default';
const regionOf = (S, g, prof) => { if (g.region) return g.region; const e = envGet(S, 'AWS_REGION') || envGet(S, 'AWS_DEFAULT_REGION'); if (e) return e; if (S.cs) return S.reg(); const s = secOf(cfgs(S).cfg, prof); return s && s.region || null; };

// ===================================================================== exécution d'une commande aws
const USAGE = 'usage: aws [options] <command> <subcommand> [<subcommand> ...] [parameters]\nTo see help text, you can run:\n\n  aws help\n  aws <command> help\n  aws <command> <subcommand> help\n';
const GLOBAL = ['--region', '--output', '--query', '--profile', '--color', '--endpoint-url', '--cli-read-timeout', '--cli-connect-timeout', '--ca-bundle'];
const GFLAGS = ['--no-cli-pager', '--debug', '--no-paginate', '--no-verify-ssl', '--no-sign-request', '--cli-auto-prompt', '--no-cli-auto-prompt'];
function parseAws(words) {
  const g = {}, A = {}, pos = []; let svc = null, op = null;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (/^--[a-z]/.test(w)) {
      let k = w, inl = null; const eq = w.indexOf('='); if (eq > 0) { k = w.slice(0, eq); inl = w.slice(eq + 1); }
      const vals = []; if (inl != null) vals.push(inl); else while (i + 1 < words.length && !/^--[a-z]/.test(words[i + 1])) vals.push(words[++i]);
      if (GLOBAL.includes(k)) { g[k.slice(2)] = vals[0]; pos.push(...vals.slice(1)); continue; }
      if (GFLAGS.includes(k)) { g[k] = true; pos.push(...vals); continue; }
      A[k] = vals; continue;
    }
    if (!svc) svc = w; else if (!op) op = w; else pos.push(w);
  }
  return { g, A, pos, svc, op };
}
class Usage extends Error { }
function readParam(S, flag, v) {
  if (typeof v === 'string' && /^(file|fileb):\/\//.test(v)) { const n = v.replace(/^fileb?:\/\//, ''); const t = rd(S, n); if (t == null) throw new X.AwsError('ParamValidation', `Error parsing parameter '${flag}': Unable to load paramfile ${v}: [Errno 2] No such file or directory: '${n}'`); return t; }
  return v;
}
function structParam(S, flag, v) {
  const t = String(readParam(S, flag, v)); const s = t.trim();
  if (/^[[{]/.test(s)) { try { return JSON.parse(s); } catch (e) { if (/^(file|fileb):\/\//.test(v)) throw new X.AwsError('ParamValidation', `Error parsing parameter '${flag}': Invalid JSON: ${e.message.replace(/^JSON\.parse: /, '').replace(/^Unexpected/, 'Expecting value: unexpected')}\nJSON received: ${s.slice(0, 160)}`); } }
  try { return X.shorthand(s); } catch (e) { throw new X.AwsError('ParamValidation', `Error parsing parameter '${flag}': ${e.message.replace(/^Error parsing parameter: /, '')}`); }
}
function buildParams(S, spec, A) {
  const p = {};
  for (const [k0, vals] of Object.entries(A)) {
    let k = k0, neg = false; if (!spec[k] && /^--no-/.test(k) && spec['--' + k.slice(5)] && spec['--' + k.slice(5)].kind === 'b') { k = '--' + k.slice(5); neg = true; }
    const d = spec[k]; const key = k.slice(2).replace(/-/g, '').toLowerCase();
    switch (d.kind) {
      case 'b': if (vals.length) throw new Usage('Unknown options: ' + vals.join(', ')); p[key] = !neg; break;
      case 'l': if (!vals.length) throw new Usage(`argument ${k}: expected at least one argument`); p[key] = vals.map(v => readParam(S, k, v)); break;
      case 'jl': if (!vals.length) throw new Usage(`argument ${k}: expected at least one argument`); { const parsed = vals.map(v => structParam(S, k, v)); p[key] = parsed.length === 1 && Array.isArray(parsed[0]) ? parsed[0] : [].concat(...parsed.map(x => Array.isArray(x) ? x : [x])); } break;
      case 'j': if (vals.length !== 1) throw new Usage(vals.length ? 'Unknown options: ' + vals.slice(1).join(', ') : `argument ${k}: expected one argument`); p[key] = structParam(S, k, vals[0]); break;
      case 'd': if (vals.length !== 1) throw new Usage(vals.length ? 'Unknown options: ' + vals.slice(1).join(', ') : `argument ${k}: expected one argument`); p[key] = readParam(S, k, vals[0]); break;
      default: if (vals.length !== 1) throw new Usage(vals.length ? 'Unknown options: ' + vals.slice(1).join(', ') : `argument ${k}: expected one argument`); p[key] = readParam(S, k, vals[0]);
    }
  }
  return p;
}
const yaml = (v, ind = '') => { const scal = x => x == null || typeof x !== 'object'; if (scal(v)) return v == null ? 'null' : typeof v === 'string' ? (/^[\w./:@+-]+$/.test(v) && !/^(true|false|null|\d+)$/.test(v) ? v : JSON.stringify(v)) : String(v); if (Array.isArray(v)) return v.length ? v.map(x => scal(x) ? ind + '- ' + yaml(x) : ind + '- ' + yaml(x, ind + '  ').replace(/^\s+/, '')).join('\n') : '[]'; const ks = Object.keys(v).filter(k => v[k] !== undefined); return ks.length ? ks.map(k => scal(v[k]) ? `${ind}${k}: ${yaml(v[k])}` : (Array.isArray(v[k]) && !v[k].length) ? `${ind}${k}: []` : `${ind}${k}:\n${yaml(v[k], Array.isArray(v[k]) ? ind : ind + '  ')}`).join('\n') : '{}'; };
const clean = v => JSON.parse(JSON.stringify(v === undefined ? null : v));
function render(g, api, data) {
  const o = g.output || 'json';
  if (o === 'text') return X.fmt.text(data);
  if (o === 'table') return X.fmt.table(api, data);
  if (o === 'yaml' || o === 'yaml-stream') return yaml(data);
  return JSON.stringify(data, null, 4);
}
function errOut(e, api) {
  if (e instanceof Usage) return { e: USAGE + '\naws: error: ' + e.message, c: 252 };
  if (e instanceof X.AwsError) {
    if (e.code === 'ParamValidation') return e.usage ? { e: USAGE + '\naws: error: ' + e.message.replace(/^the following/, 'the following'), c: 252 } : { e: '\n' + e.message, c: 252 };
    return { e: `\nAn error occurred (${e.code}) when calling the ${api} operation: ${e.message}`, c: 254 };
  }
  throw e;
}
function aws(S, words) {
  const L = S.L;
  if (!words.length) return { e: USAGE + '\naws: error: the following arguments are required: command', c: 252 };
  if (words[0] === '--version') return { o: S.cs ? CSVERSION : VERSION };
  const P = parseAws(words); const { g, A, pos, svc, op } = P;
  if (g.output && !['json', 'text', 'table', 'yaml', 'yaml-stream'].includes(g.output)) return { e: USAGE + '\naws: error: argument --output: Invalid choice, valid choices are:\n\njson                                     | text\ntable                                    | yaml\nyaml-stream', c: 252 };
  if (!svc || svc === 'help') return { o: helpTop() };
  if (svc === 'configure') return configure(S, op, pos, A, g);
  if (svc === 'sso') return ssoCmd(S, op, A, g);
  if (svc === 's3') return s3High(S, op, pos, A, g);
  const spec = SPEC[svc];
  if (!spec) return { e: USAGE + '\naws: error: argument command: Invalid choice, valid choices are:\n\n' + ALL_SVC.join('  | '), c: 252 };
  if (!op) return { e: USAGE + '\naws: error: the following arguments are required: operation', c: 252 };
  if (op === 'help') return { o: `${svc.toUpperCase()}()\n\nAVAILABLE COMMANDS (simulées)\n${Object.keys(spec).concat(WAITERS[svc] ? ['wait'] : []).map(o => '       o ' + o).join('\n')}` };
  if (op === 'wait') return waiter(S, svc, pos, A, g);
  const sp = spec[op];
  if (!sp) return { e: USAGE + '\naws: error: argument operation: Invalid choice, valid choices are:\n\n' + Object.keys(spec).join('  | '), c: 252 };
  if (pos[0] === 'help') return { o: opHelp(svc, op, sp) };
  if (pos.length) return { e: USAGE + `\nUnknown options: ${pos.join(', ')}`, c: 252 };
  const unk = Object.keys(A).filter(k => !sp[k] && !(/^--no-/.test(k) && sp['--' + k.slice(5)] && sp['--' + k.slice(5)].kind === 'b'));
  if (unk.length) return { e: USAGE + `\nUnknown options: ${unk.join(', ')}`, c: 252 };
  const miss = Object.keys(sp).filter(k => sp[k].req && !(k in A) && !(sp[k].kind === 'b' && ('--no-' + k.slice(2)) in A));
  if (miss.length) return { e: USAGE + `\naws: error: the following arguments are required: ${miss.join(', ')}`, c: 252 };
  const api = pascal(op);
  let params; try { params = buildParams(S, sp, A); } catch (e) { return errOut(e, api); }
  return callAws(S, g, svc, api, params);
}
function callAws(S, g, svc, api, params) {
  const L = S.L; const prof = profName(S, g); const cr = creds(S, prof);
  if (cr.badKey) return { e: `\nAn error occurred (InvalidClientTokenId) when calling the ${api} operation: The security token included in the request is invalid.`, c: 254 };
  if (cr.err) return { e: cr.err, c: cr.code };
  const region = regionOf(S, g, prof);
  if (!region) return { e: '\nYou must specify a region. You can also configure your region by running "aws configure".', c: 253 };
  if (!X.REGIONS.some(r => r[0] === region)) return { e: `\nCould not connect to the endpoint URL: "https://${svc === 'elbv2' ? 'elasticloadbalancing' : svc}.${region}.amazonaws.com/"`, c: 255 };
  let res;
  try { res = X.call(L, cr.desc, svc, api, params, region); }
  catch (e) { return errOut(e, api); }
  X.ev(L, 'cli', { svc, api, acct: cr.desc.acct, prof, region, q: g.query || '' });
  if (res === '' && !g.query) return { o: '' };
  let data = clean(res === '' ? null : res);
  if (g.query) { try { data = X.jmespath.search(data, g.query); } catch (e) { return { e: `\nBad value for --query ${g.query}: ${e.message}`, c: 255 }; } }
  if (data == null) return { o: (g.output || 'json') === 'text' ? 'None' : (g.output === 'table' ? '' : 'null') };
  return { o: render(g, api, data) };
}
function waiter(S, svc, pos, A, g) {
  const w = pos[0]; const ws = WAITERS[svc] || {};
  if (!w) return { e: USAGE + '\naws: error: the following arguments are required: wait_name', c: 252 };
  if (!ws[w]) return { e: USAGE + `\naws: error: argument wait_name: Invalid choice, valid choices are:\n\n${Object.keys(ws).join('  | ')}`, c: 252 };
  const sp = fl(ws[w]); const miss = Object.keys(sp).filter(k => sp[k].req && !(k in A)); if (miss.length) return { e: USAGE + `\naws: error: the following arguments are required: ${miss.join(', ')}`, c: 252 };
  let params; try { params = buildParams(S, sp, A); } catch (e) { return errOut(e, 'Wait'); }
  const name = w.split('-').map(x => x[0].toUpperCase() + x.slice(1)).join('').replace(/^Db/, 'DB');
  if (svc === 'rds') { const r = callAws(S, Object.assign({}, g, { query: null, output: 'json' }), 'rds', 'DescribeDBInstances', params); if (r.e) return r; return { o: '' }; }
  if (svc === 'elbv2' && w === 'target-in-service') { const r = callAws(S, Object.assign({}, g, { query: 'TargetHealthDescriptions[].TargetHealth.State', output: 'json' }), 'elbv2', 'DescribeTargetHealth', params); if (r.e) return r; const st = JSON.parse(r.o || '[]'); if (!st.length || st.some(x => x !== 'healthy')) return { e: `\nWaiter ${name} failed: Max attempts exceeded`, c: 255 }; return { o: '' }; }
  if (svc === 'elbv2') { const r = callAws(S, Object.assign({}, g, { query: null, output: 'json' }), 'elbv2', 'DescribeLoadBalancers', params); return r.e ? r : { o: '' }; }
  const r = callAws(S, Object.assign({}, g, { query: 'Reservations[].Instances[].State.Name', output: 'json' }), 'ec2', 'DescribeInstances', params); if (r.e) return r; const want = w === 'instance-terminated' ? 'terminated' : 'stopped'; const st = JSON.parse(r.o || '[]'); if (st.some(x => x !== want && !(want === 'stopped' && x === 'stopping'))) return { e: `\nWaiter ${name} failed: Max attempts exceeded`, c: 255 }; return { o: '' };
}
function opHelp(svc, op, sp) {
  const ks = Object.keys(sp);
  return `${op.toUpperCase()}()\n\nNAME\n       ${op} -\n\nSYNOPSIS\n            ${op}\n${ks.map(k => '          ' + (sp[k].req ? '' : '[') + (sp[k].kind === 'b' ? `${k} | --no-${k.slice(2)}` : `${k} <value>`) + (sp[k].req ? '' : ']')).join('\n')}${ks.length ? '\n' : ''}          [--cli-input-json <value>]\n          [--generate-cli-skeleton <value>]\n\n[Simulation] Exemple réel d'utilisation : voir les indices de la mission.`;
}
function helpTop() { return 'AWS()\n\nNAME\n       aws -\n\nDESCRIPTION\n       The  AWS  Command  Line  Interface is a unified tool to manage your AWS\n       services.\n\nSYNOPSIS\n          aws [options] <command> <subcommand> [parameters]\n\n       Use aws command help for information on a specific command. Use aws help\n       topics to view a list of available help topics.\n\nAVAILABLE SERVICES (simulés sur adm-ql01)\n' + Object.keys(SPEC).concat(['configure', 's3', 'sso']).sort().map(s => '       o ' + s).join('\n') + '\n\n[Simulation] Profils dans ~/.aws/config : aws configure list-profiles. Sélection : --profile <nom> ou export AWS_PROFILE=<nom>.'; }

// --- aws configure
function configure(S, op, pos, A, g) {
  const L = S.L; const prof = profName(S, g);
  const sectFor = (key) => { const m = /^(profile|sso-session)\.([^.]+)\.(.+)$/.exec(key); if (m) return { file: /^aws_(access_key_id|secret_access_key|session_token)$/.test(m[3]) ? CRED : CFG, sec: m[1] === 'sso-session' ? 'sso-session ' + m[2] : (m[1] === 'profile' && m[2] === 'default' ? 'default' : (/^aws_/.test(m[3]) ? m[2] : 'profile ' + m[2])), k: m[3] }; const m2 = /^default\.(.+)$/.exec(key); const k = m2 ? m2[1] : key; const p = m2 ? 'default' : prof; const cred = /^aws_(access_key_id|secret_access_key|session_token)$/.test(k); return { file: cred ? CRED : CFG, sec: cred ? p : (p === 'default' ? 'default' : 'profile ' + p), k }; };
  if (!op) { S.ask = { kind: 'configure', prof, step: 0, vals: {} }; return { o: '', ask: 'AWS Access Key ID [None]: ' }; }
  if (op === 'list') {
    const cr = creds(S, prof); const reg = regionOf(S, g, prof); const env = envGet(S, 'AWS_PROFILE');
    const t = cr.how === 'sso' ? 'sso' : cr.how === 'assume-role' ? 'assume-role' : cr.how ? 'shared-credentials-file' : null;
    const key = cr.key ? '****************' + cr.key.slice(-4) : cr.desc ? '****************' + b36('tmp' + prof, 4).toUpperCase() : '<not set>';
    return { o: `NAME       : VALUE                    : TYPE             : LOCATION\n${[['profile', g.profile || env || '<not set>', g.profile ? 'manual' : env ? 'env' : 'None', g.profile ? '--profile' : env ? "['AWS_PROFILE']" : 'None'], ['access_key', key, t || 'None', t === 'shared-credentials-file' ? '' : ''], ['secret_key', cr.desc ? '****************' + b36('sec' + prof, 4) : '<not set>', t || 'None', ''], ['region', reg || '<not set>', reg ? (g.region ? 'manual' : 'config-file') : 'None', reg && !g.region ? '~/.aws/config' : 'None']].map(r => r[0].padEnd(10) + ' : ' + String(r[1]).padEnd(24) + ' : ' + String(r[2]).padEnd(16) + ' : ' + r[3]).join('\n')}` };
  }
  if (op === 'list-profiles') { const { cfg, cr } = cfgs(S); const n = []; for (const k of Object.keys(cfg)) { if (k === 'default') n.push('default'); else if (/^profile /.test(k)) n.push(k.slice(8)); } for (const k of Object.keys(cr)) if (!n.includes(k)) n.push(k); return { o: n.join('\n') }; }
  if (op === 'get') { const key = pos[0]; if (!key) return { e: USAGE + '\naws: error: the following arguments are required: varname', c: 252 }; const t = sectFor(key); const sec = X.ini.parse(sh(S).files[t.file] || '')[t.sec] || {}; if (sec[t.k] == null) return { o: '', c: 1 }; return { o: sec[t.k] }; }
  if (op === 'set') { const [key, val] = pos; if (!key || val == null) return { e: USAGE + '\naws: error: the following arguments are required: varname, value', c: 252 }; const t = sectFor(key); sh(S).files[t.file] = X.ini.set(sh(S).files[t.file] || '', t.sec, t.k, val); if (!sh(S).dirs.includes(HOME + '/.aws')) sh(S).dirs.push(HOME + '/.aws'); X.ev(L, 'configure.set', { sec: t.sec, k: t.k, v: val }); return { o: '' }; }
  if (op === 'sso') return { o: "[Simulation] L'assistant interactif « aws configure sso » (choix du compte dans une liste) n'est pas reproduit ici.\nSur adm-ql01, la session [sso-session aurora] est déjà dans ~/.aws/config : crée ou modifie tes profils avec\n  aws configure set profile.<nom>.sso_session aurora\n  aws configure set profile.<nom>.sso_account_id <compte>\n  aws configure set profile.<nom>.sso_role_name <ensemble d'autorisations>" };
  if (op === 'export-credentials') { const cr = creds(S, prof); if (cr.badKey) return { e: '\nAn error occurred (InvalidClientTokenId) when calling the GetCallerIdentity operation: The security token included in the request is invalid.', c: 254 }; if (cr.err) return { e: cr.err, c: cr.code }; const fmt = (A['--format'] || ['process'])[0]; const id = (cr.key || 'ASIA' + b36('asia' + prof, 16).toUpperCase()); if (fmt === 'env') return { o: `export AWS_ACCESS_KEY_ID=${id}\nexport AWS_SECRET_ACCESS_KEY=${b36('sek' + prof, 40)}` + (cr.key ? '' : `\nexport AWS_SESSION_TOKEN=${b36('tok' + prof, 60)}=\nexport AWS_CREDENTIAL_EXPIRATION=${new Date(L.clock + 3600000).toISOString().replace(/\.\d+Z/, '+00:00')}`) }; return { o: JSON.stringify({ Version: 1, AccessKeyId: id, SecretAccessKey: b36('sek' + prof, 40) }, null, 2) }; }
  return { e: USAGE + '\naws: error: argument subcommand: Invalid choice, valid choices are:\n\nlist                                     | get\nset                                      | add-model\nexport-credentials                       | import\nlist-profiles                            | sso\nsso-session', c: 252 };
}
function configureAsk(S, line) {
  const a = S.ask; const steps = [['aws_access_key_id', 'AWS Access Key ID'], ['aws_secret_access_key', 'AWS Secret Access Key'], ['region', 'Default region name'], ['output', 'Default output format']];
  if (line.trim()) a.vals[steps[a.step][0]] = line.trim(); a.step++;
  if (a.step < steps.length) { const { cfg, cr } = cfgs(S); const s = secOf(cfg, a.prof) || {}; const c = cr[a.prof] || {}; const cur = steps[a.step][0].startsWith('aws_') ? (c[steps[a.step][0]] ? '****************' + c[steps[a.step][0]].slice(-4) : 'None') : (s[steps[a.step][0]] || 'None'); return { o: '', ask: `${steps[a.step][1]} [${cur}]: ` }; }
  for (const [k, v] of Object.entries(a.vals)) { const cred = /^aws_/.test(k); const f = cred ? CRED : CFG; sh(S).files[f] = X.ini.set(sh(S).files[f] || '', cred ? a.prof : (a.prof === 'default' ? 'default' : 'profile ' + a.prof), k, v); }
  S.ask = null; return { o: '' };
}

// --- aws sso login / logout
function ssoCmd(S, op, A, g) {
  const L = S.L;
  if (op === 'logout') { L.sso.logged = false; X.ev(L, 'sso.logout'); return { o: '' }; }
  if (op !== 'login') return { e: USAGE + '\naws: error: argument operation: Invalid choice, valid choices are:\n\nget-role-credentials                     | list-account-roles\nlist-accounts                            | logout\nlogin', c: 252 };
  const { cfg } = cfgs(S); let sess = A['--sso-session'] ? A['--sso-session'][0] : null;
  if (!sess) { const prof = profName(S, g); const s = secOf(cfg, prof); if (!s) return { e: `\nThe config profile (${prof}) could not be found`, c: 255 }; sess = s.sso_session; if (!sess && !s.sso_start_url) return { e: '\nMissing the following required SSO configuration values: sso_start_url, sso_region. To make sure this profile is properly configured to use SSO, please run: `aws configure sso`', c: 255 }; }
  const ss = cfg['sso-session ' + sess]; if (!ss) return { e: `\nThe specified sso-session does not exist: "${sess}"`, c: 255 };
  const url = ss.sso_start_url; const i = L.sso.instance;
  if (!i || url !== X.IC_START) return { e: `\nAn error occurred (InvalidRequestException) when calling the StartDeviceAuthorization operation: \n[Simulation] Aucune instance IAM Identity Center ne répond à ${url}.`, c: 255 };
  const head = `Attempting to automatically open the SSO authorization page in your default browser.\nIf the browser does not open or you wish to use a different device to authorize this request, open the following URL:\n\nhttps://oidc.${ss.sso_region || 'eu-west-3'}.amazonaws.com/authorize?response_type=code&client_id=${b36('cid' + L.clock, 22)}&redirect_uri=http%3A%2F%2F127.0.0.1%3A${40000 + (L.clock % 9999)}%2Foauth%2Fcallback&state=${X.uuid('st' + L.clock)}&code_challenge_method=S256&scopes=sso%3Aaccount%3Aaccess&code_challenge=${b36('cc' + L.clock, 43)}`;
  if (i.source !== 'EXTERNAL_IDP' || !Q.ssoUser(L, 'quentin.lemaire')) return { e: head + `\n[Simulation] Le portail d'accès répond : « Your user isn't provisioned in IAM Identity Center ». Vérifie la source d'identité (Entra ID) et l'approvisionnement SCIM.\n\nError when retrieving token from sso: Token has expired and refresh failed`, c: 255 };
  L.sso.logged = true; L.sso.loginT = L.clock; X.ev(L, 'sso.login', { sess });
  return { o: head + `\n[Simulation] Navigateur : connexion Entra ID quentin.lemaire@aurora-sport.fr, MFA Microsoft Authenticator approuvée, accès autorisé pour « botocore-client-${sess} ».\nSuccessfully logged into Start URL: ${url}` };
}

// --- aws s3 (commandes de haut niveau)
function s3High(S, op, pos, A, g) {
  if (op !== 'ls') return { e: USAGE + '\naws: error: argument subcommand: Invalid choice, valid choices are:\n\nls                                       | website\ncp                                       | mv\nrm                                       | sync\nmb                                       | rb\npresign\n[Simulation] Seule la commande « aws s3 ls » est simulée dans ce cours ; utilise aws s3api pour le reste.', c: 252 };
  const fmtD = t => { const d = new Date(t + 3600000); const p = n => String(n).padStart(2, '0'); return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`; };
  const u = pos[0];
  if (!u) { const r = callAws(S, Object.assign({}, g, { query: null, output: 'json' }), 's3api', 'ListBuckets', {}); if (r.e) return r; const d = JSON.parse(r.o); return { o: d.Buckets.map(b => `${fmtD(Date.parse(b.CreationDate))} ${b.Name}`).join('\n') }; }
  const m = /^s3:\/\/([^/]+)\/?(.*)$/.exec(u); if (!m) return { e: `\nThe user-provided path ${u} does not exist.`, c: 255 };
  const r = callAws(S, Object.assign({}, g, { query: null, output: 'json' }), 's3api', 'ListObjectsV2', { bucket: m[1], prefix: m[2] }); if (r.e) return { e: r.e.replace('ListObjectsV2', 'ListObjectsV2'), c: r.c };
  const d = JSON.parse(r.o); const objs = d.Contents || [];
  if (A['--recursive']) return { o: objs.map(o => `${fmtD(Date.parse(o.LastModified))} ${String(o.Size).padStart(10)} ${o.Key}`).join('\n') };
  const pre = m[2] && !m[2].endsWith('/') ? m[2] + '/' : m[2]; const dirs = new Set(), files = [];
  for (const o of objs) { const rest = o.Key.slice(pre.length); if (rest.includes('/')) dirs.add(rest.split('/')[0] + '/'); else files.push(o); }
  return { o: [...dirs].map(x => `                           PRE ${x}`).concat(files.map(o => `${fmtD(Date.parse(o.LastModified))} ${String(o.Size).padStart(10)} ${o.Key.slice(pre.length)}`)).join('\n') };
}
X.aws = aws;

// ===================================================================== shell bash : découpage, expansions, tubes, redirections, heredoc
function splitSeq(line) {
  const out = []; let q = null, d = 0, cur = '', op = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '\\' && q === '"') { cur += c + (line[i + 1] || ''); i++; continue; } if (c === q) q = null; cur += c; continue; }
    if (c === '"' || c === "'") { q = c; cur += c; continue; }
    if (c === '$' && line[i + 1] === '(') { d++; cur += '$('; i++; continue; }
    if (c === '(' && d) { d++; cur += c; continue; }
    if (c === ')' && d) { d--; cur += c; continue; }
    if (!d && c === ';') { out.push([cur, op]); cur = ''; op = ';'; continue; }
    if (!d && c === '&' && line[i + 1] === '&') { out.push([cur, op]); cur = ''; op = '&&'; i++; continue; }
    if (!d && c === '|' && line[i + 1] === '|') { out.push([cur, op]); cur = ''; op = '||'; i++; continue; }
    if (!d && c === '#' && (i === 0 || /\s/.test(line[i - 1]))) break;
    cur += c;
  }
  if (q) throw new Error(`unexpected EOF while looking for matching \`${q}'`);
  out.push([cur, op]); return out.filter(x => x[0].trim());
}
function splitPipes(seg) { const out = []; let q = null, d = 0, cur = ''; for (let i = 0; i < seg.length; i++) { const c = seg[i]; if (q) { if (c === '\\' && q === '"') { cur += c + (seg[i + 1] || ''); i++; continue; } if (c === q) q = null; cur += c; continue; } if (c === '"' || c === "'") { q = c; cur += c; continue; } if (c === '$' && seg[i + 1] === '(') { d++; cur += '$('; i++; continue; } if (c === '(' && d) { d++; } if (c === ')' && d) { d--; } if (!d && c === '|') { out.push(cur); cur = ''; continue; } cur += c; } out.push(cur); return out; }
function dollar(S, s, i) {
  if (s[i + 1] === '(') { let d = 0, j = i + 1, q = null; for (; j < s.length; j++) { const c = s[j]; if (q) { if (c === q) q = null; continue; } if (c === '"' || c === "'") { q = c; continue; } if (c === '(') d++; if (c === ')') { d--; if (!d) break; } } const inner = s.slice(i + 2, j); const r = runLine(S, inner, true); if (r.e) S.subErr = (S.subErr ? S.subErr + '\n' : '') + r.e; return { v: String(r.o || '').replace(/\n+$/, ''), j: j + 1 }; }
  if (s[i + 1] === '{') { const j = s.indexOf('}', i); const n = s.slice(i + 2, j); const m = /^([A-Za-z_]\w*)(:-(.*))?$/.exec(n); const v = m ? envGet(S, m[1]) : ''; return { v: v === '' && m && m[2] ? m[3] : v, j: j + 1 }; }
  const m = /^[A-Za-z_][A-Za-z0-9_]*|^\?/.exec(s.slice(i + 1)); if (!m) return { v: '$', j: i + 1 };
  return { v: envGet(S, m[0]), j: i + 1 + m[0].length };
}
// mots + redirections ; les expansions non protégées subissent le découpage en mots
function tokenize(S, s) {
  const words = [], redirs = []; let cur = null, i = 0, pend = null;
  const push = () => { if (cur !== null) { if (pend) { pend.file = cur; redirs.push(pend); pend = null; } else words.push(cur); cur = null; } };
  const app = t => { cur = (cur === null ? '' : cur) + t; };
  const split = t => { if (t === '') return; const parts = t.split(/[ \t\n]+/); parts.forEach((p, k) => { if (k > 0) push(); if (p !== '') app(p); }); };
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { push(); i++; continue; }
    if (c === '<' && s[i + 1] === '<') { push(); let j = i + 2; if (s[j] === '-') j++; while (s[j] === ' ') j++; let q = false, dl = ''; if (s[j] === "'" || s[j] === '"') { q = true; const e = s.indexOf(s[j], j + 1); dl = s.slice(j + 1, e); j = e + 1; } else { const m = /^[A-Za-z_]\w*/.exec(s.slice(j)); dl = m ? m[0] : ''; j += dl.length; } redirs.push({ op: '<<', delim: dl, quoted: q }); i = j; continue; }
    if (c === '>' || c === '<' || (c === '&' && s[i + 1] === '>')) {
      let fd = 1; if (c === '&') { fd = 'both'; i++; } else if (cur === '2' || cur === '1') { fd = +cur; cur = null; } else push();
      let op = s[i]; i++; if (op === '>' && s[i] === '>') { op = '>>'; i++; }
      if (s[i] === '&' && /[12]/.test(s[i + 1] || '')) { redirs.push({ op: 'dup', fd, to: +s[i + 1] }); i += 2; continue; }
      pend = { op, fd }; continue;
    }
    if (c === "'") { const j = s.indexOf("'", i + 1); if (j < 0) throw new Error("unexpected EOF while looking for matching `''"); app(s.slice(i + 1, j)); i = j + 1; continue; }
    if (c === '"') { let j = i + 1, v = ''; while (j < s.length && s[j] !== '"') { if (s[j] === '\\' && /["\\$`]/.test(s[j + 1] || '')) { v += s[j + 1]; j += 2; continue; } if (s[j] === '$') { const r = dollar(S, s, j); v += r.v; j = r.j; continue; } v += s[j++]; } if (j >= s.length) throw new Error('unexpected EOF while looking for matching `"\''); app(v); i = j + 1; continue; }
    if (c === '\\') { app(s[i + 1] || ''); i += 2; continue; }
    if (c === '$') { const r = dollar(S, s, i); split(r.v); i = r.j; continue; }
    if (c === '~' && cur === null && (s[i + 1] === undefined || s[i + 1] === '/' || /\s/.test(s[i + 1]))) { app(S && S.cs ? CSHOME : HOME); i++; continue; }
    app(c); i++;
  }
  push(); if (pend) throw new Error('syntax error near unexpected token `newline\'');
  return { words, redirs };
}
const glob = (S, w) => { if (!/[*?]/.test(w) || /^-/.test(w)) return [w]; const a = absPath(S, w); const dir = a.slice(0, a.lastIndexOf('/')); const pat = a.slice(a.lastIndexOf('/') + 1); const hits = Object.keys(sh(S).files).filter(f => f.slice(0, f.lastIndexOf('/')) === dir && X.util.wild(pat, f.slice(f.lastIndexOf('/') + 1))).sort(); return hits.length ? hits.map(h => w.includes('/') ? (w.startsWith('/') ? h : h.replace(sh(S).cwd + '/', '')) : h.slice(h.lastIndexOf('/') + 1)) : [w]; };

// ===================================================================== commandes du poste
const R = (o, c = 0, e = '') => ({ o, c, e });
const E = (e, c = 1) => ({ o: '', e, c });
function sedScript(S, script) {
  const cmds = []; let i = 0; const s = script.trim();
  while (i < s.length) {
    while (s[i] === ';' || /\s/.test(s[i] || '')) i++; if (i >= s.length) break;
    let addr = null;
    if (s[i] === '/') { const e = s.indexOf('/', i + 1); if (e < 0) throw new Error(`sed: -e expression #1, char ${s.length}: unterminated address regex`); addr = { re: s.slice(i + 1, e) }; i = e + 1; }
    else if (/\d/.test(s[i])) { const m = /^\d+/.exec(s.slice(i)); addr = { n: +m[0] }; i += m[0].length; }
    const c = s[i];
    if (c === 's') { const dl = s[i + 1]; const parts = []; let j = i + 2, cur = ''; while (j < s.length && parts.length < 2) { if (s[j] === '\\' && s[j + 1] === dl) { cur += dl === '/' ? '\\/' : dl; j += 2; continue; } if (s[j] === '\\') { cur += s[j] + s[j + 1]; j += 2; continue; } if (s[j] === dl) { parts.push(cur); cur = ''; j++; continue; } cur += s[j++]; } if (parts.length < 2) throw new Error(`sed: -e expression #1, char ${s.length}: unterminated \`s' command`); const fm = /^[gIip0-9]*/.exec(s.slice(j))[0]; cmds.push({ addr, k: 's', re: parts[0], rep: parts[1], fl: fm }); i = j + fm.length; continue; }
    if (c === 'd' || c === 'p') { cmds.push({ addr, k: c }); i++; continue; }
    throw new Error(`sed: -e expression #1, char ${i + 1}: unknown command: \`${c}'`);
  }
  return cmds;
}
const bre = (re, ere) => { if (ere) return re; let o = ''; for (let i = 0; i < re.length; i++) { const c = re[i]; if (c === '\\' && i + 1 < re.length) { const n = re[++i]; o += '()|{}+?'.includes(n) ? n : '\\' + n; continue; } o += '()|{}+?'.includes(c) ? '\\' + c : c; } return o; };
function sedApply(cmds, text, quiet, ere) {
  const lines = text.replace(/\n$/, '').split('\n'); const out = [];
  lines.forEach((l, idx) => {
    let del = false;
    for (const c of cmds) {
      if (c.addr) { if (c.addr.n != null && c.addr.n !== idx + 1) continue; if (c.addr.re != null && !new RegExp(bre(c.addr.re, ere)).test(l)) continue; }
      if (c.k === 'd') { del = true; break; }
      if (c.k === 'p') { out.push(l); continue; }
      const re = new RegExp(bre(c.re, ere), (c.fl.includes('g') ? 'g' : '') + (/[Ii]/.test(c.fl) ? 'i' : ''));
      const rep = c.rep.replace(/\$/g, '$$$$').replace(/\\(\d)/g, '$$$1').replace(/(^|[^\\])&/g, '$1$$&').replace(/\\&/g, '&').replace(/\\n/g, '\n').replace(/\\\//g, '/');
      const nl = l.replace(re, rep); const changed = nl !== l; l = nl; if (changed && c.fl.includes('p')) out.push(l);
    }
    if (!del && !quiet) out.push(l);
  });
  return out.join('\n') + (out.length ? '\n' : '');
}
function jqRun(args, text) {
  const raw = args.includes('-r'), compact = args.includes('-c'); const ex = args.filter(a => !/^-/.test(a))[0] || '.';
  let d; try { d = JSON.parse(text); } catch (e) { return E('jq: error (at <stdin>:0): Cannot index string with string', 5); }
  let filt = ex.trim(); let fromjson = false; if (/\|\s*fromjson$/.test(filt)) { fromjson = true; filt = filt.replace(/\|\s*fromjson$/, '').trim(); }
  const parts = filt.split('|').map(x => x.trim());
  let vals = [d];
  try {
    for (const p of parts) {
      if (p === '.' || p === '') continue;
      if (p === 'length') { vals = vals.map(v => v == null ? 0 : Array.isArray(v) || typeof v === 'string' ? v.length : Object.keys(v).length); continue; }
      if (p === 'keys') { vals = vals.map(v => Object.keys(v).sort()); continue; }
      const toks = p.replace(/^\./, '').match(/\[\]|\[\d+\]|\[?"[^"]+"\]?|[^.[\]]+/g) || [];
      for (const t of toks) {
        if (t === '[]') { vals = [].concat(...vals.map(v => Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : [])); continue; }
        const im = /^\[(\d+)\]$/.exec(t); if (im) { vals = vals.map(v => Array.isArray(v) ? (v[+im[1]] === undefined ? null : v[+im[1]]) : null); continue; }
        const k = t.replace(/^\[?"|"\]?$/g, ''); vals = vals.map(v => v && typeof v === 'object' && !Array.isArray(v) ? (v[k] === undefined ? null : v[k]) : (v == null ? null : (() => { throw new Error(`Cannot index ${Array.isArray(v) ? 'array' : typeof v} with "${k}"`); })()));
      }
    }
  } catch (e) { return E('jq: error (at <stdin>:1): ' + e.message, 5); }
  if (fromjson) vals = vals.map(v => { try { return JSON.parse(v); } catch (e) { return v; } });
  return R(vals.map(v => raw && typeof v === 'string' ? v : compact ? JSON.stringify(v) : JSON.stringify(v, null, 2)).join('\n'));
}
function curl(S, args) {
  const L = S.L; let url = null, head = false, inc = false, insecure = false, silent = false, follow = false, outF = null, wfmt = null, hostH = null;
  for (let i = 0; i < args.length; i++) { const a = args[i]; if (a === '-o' || a === '--output') { outF = args[++i]; continue; } if (a === '-w' || a === '--write-out') { wfmt = args[++i]; continue; } if (a === '-H' || a === '--header') { const h = args[++i] || ''; const m = /^host:\s*(.+)$/i.exec(h); if (m) hostH = m[1].trim(); continue; } if (a === '-m' || a === '--max-time' || a === '--connect-timeout') { i++; continue; } if (/^--?[a-zA-Z]/.test(a) && !/^-[a-zA-Z]+$/.test(a) && !/^--(head|include|insecure|silent|location|show-error)$/.test(a)) continue; if (/^-[a-zA-Z]+$/.test(a)) { if (a.includes('I')) head = true; if (a.includes('i')) inc = true; if (a.includes('k')) insecure = true; if (a.includes('s')) silent = true; if (a.includes('L')) follow = true; continue; } if (a === '--head') { head = true; continue; } if (a === '--include') { inc = true; continue; } if (a === '--insecure') { insecure = true; continue; } if (a === '--location') { follow = true; continue; } if (a === '--silent') { silent = true; continue; } url = a; }
  if (!url) return E("curl: try 'curl --help' or 'curl --manual' for more information", 2);
  if (!/^https?:\/\//.test(url)) url = 'http://' + url;
  let r = X.http(L, url, { insecure, host: hostH }); let hops = 0;
  while (follow && r.code >= 300 && r.code < 400 && hops++ < 5) { const loc = (r.headers.find(h => /^location:/i.test(h)) || '').replace(/^location:\s*/i, ''); if (!loc) break; r = X.http(L, loc, { insecure, host: hostH }); }
  X.ev(L, 'curl', { url, code: r.code || 0, via: r.via || null });
  if (r.err) return { o: wfmt ? wfmt.replace(/%\{http_code\}/g, '000').replace(/\\n/g, '\n') : '', e: silent && !args.some(a => /S/.test(a) && /^-/.test(a)) ? '' : r.msg, c: r.err };
  const hdr = r.headers.join('\n');
  let body = head ? hdr : (inc ? hdr + '\n\n' : '') + r.body;
  if (outF) { wr(S, outF, r.body + '\n'); body = ''; }
  if (wfmt) body += wfmt.replace(/%\{http_code\}/g, String(r.code)).replace(/%\{remote_ip\}/g, '13.36.0.1').replace(/\\n/g, '\n');
  return R(body);
}
function dig(S, args) {
  const L = S.L; const short = args.includes('+short'); const rest = args.filter(a => !/^[+@]/.test(a) && !/^-/.test(a));
  const name = rest[0]; const type = (rest[1] || 'A').toUpperCase();
  if (!name) return R('; <<>> DiG 9.20.11-4-Debian <<>>\n;; global options: +cmd\n;; Got answer:\n;; ->>HEADER<<- opcode: QUERY, status: NOERROR, id: 3318\n;; flags: qr rd ra; QUERY: 1, ANSWER: 13, AUTHORITY: 0, ADDITIONAL: 1\n\n[Simulation] Sans nom, dig interroge la racine (.) : précise un nom, ex. dig +short www.aurora-sport.fr');
  const r = X.resolve(L, name, type); X.ev(L, 'dig', { name: name.toLowerCase().replace(/\.$/, ''), via: r.via || null, n: r.ans.length });
  if (short) return R(r.ans.map(a => a.v).join('\n'));
  const fq = name.replace(/\.?$/, '.');
  const d = new Date(L.clock + 3600000); const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()];
  const p = n => String(n).padStart(2, '0');
  return R(`\n; <<>> DiG 9.20.11-4-Debian <<>> ${args.join(' ')}\n;; global options: +cmd\n;; Got answer:\n;; ->>HEADER<<- opcode: QUERY, status: ${r.status}, id: ${X.util.hash(name + L.clock) % 65535}\n;; flags: qr rd ra; QUERY: 1, ANSWER: ${r.ans.length}, AUTHORITY: ${r.ans.length ? 0 : 1}, ADDITIONAL: 1\n\n;; OPT PSEUDOSECTION:\n; EDNS: version: 0, flags:; udp: 1232\n;; QUESTION SECTION:\n;${fq}\t\tIN\t${type}\n` + (r.ans.length ? `\n;; ANSWER SECTION:\n${r.ans.map(a => `${fq}\t${a.ttl}\tIN\t${a.type}\t${a.v}`).join('\n')}\n` : r.zone ? `\n;; AUTHORITY SECTION:\naurora-sport.fr.\t900\tIN\tSOA\tns-1291.awsdns-33.org. awsdns-hostmaster.amazon.com. 1 7200 900 1209600 86400\n` : '') + `\n;; Query time: ${18 + X.util.hash(name) % 30} msec\n;; SERVER: 10.10.0.10#53(10.10.0.10) (UDP)\n;; WHEN: ${DAY} ${MON} ${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} CET ${d.getUTCFullYear()}\n;; MSG SIZE  rcvd: ${48 + r.ans.length * 16}\n`);
}
function lsCmd(S, args) {
  const opts = args.filter(a => /^-/.test(a)).join(''); const all = /a/.test(opts), long = /l/.test(opts);
  const targets = args.filter(a => !/^-/.test(a)); if (!targets.length) targets.push('.');
  const outs = []; let code = 0;
  for (const t of targets) {
    const a = absPath(S, t);
    if (rd(S, t) != null) { outs.push(long ? lline(S, a) : t); continue; }
    if (!isDir(S, a)) { outs.push(`ls: cannot access '${t}': No such file or directory`); code = 2; continue; }
    const kids = new Set(); const pre = a === '/' ? '/' : a + '/';
    for (const f of Object.keys(sh(S).files)) if (f.startsWith(pre)) kids.add(f.slice(pre.length).split('/')[0]);
    for (const d of sh(S).dirs) if (d.startsWith(pre) && d !== a) kids.add(d.slice(pre.length).split('/')[0]);
    let names = [...kids].filter(n => all || !n.startsWith('.')).sort((x, y) => x.replace(/^\./, '').localeCompare(y.replace(/^\./, '')));
    if (targets.length > 1) outs.push(t + ':');
    if (long) { outs.push('total ' + (names.length * 4)); if (all) names = ['.', '..'].concat(names); outs.push(...names.map(n => lline(S, pre + n, n))); }
    else outs.push(names.join('  '));
  }
  return { o: outs.join('\n'), c: code };
}
const lline = (S, p, n) => { const f = sh(S).files[p]; const dir = f == null; const sz = dir ? 4096 : f.length; return `${dir ? 'drwxr-xr-x' : '-rw-r--r--'} ${dir ? 2 : 1} quentin quentin ${String(sz).padStart(5)} déc. 14 09:12 ${n || p.split('/').pop()}`; };
const readAll = (S, files, stdin, cmd) => { if (!files.length) return { t: stdin || '' }; let t = ''; for (const f of files) { const x = rd(S, f); if (x == null) return { err: `${cmd}: ${f}: ${isDir(S, absPath(S, f)) ? 'Is a directory' : 'No such file or directory'}` }; t += x; } return { t }; };
const SH = {
  aws: (S, a) => { const r = aws(S, a); if (r.ask) return { o: '', c: 0, ask: r.ask }; return r.e ? { o: r.o || '', e: r.e, c: r.c || 1 } : { o: r.o || '', c: r.c || 0 }; },
  cd: (S, a) => { const H = S.cs ? CSHOME : HOME; const t = a[0] == null ? H : a[0] === '-' ? (sh(S).prev || H) : a[0]; const p = absPath(S, t); if (rd(S, t) != null) return E(`bash: cd: ${t}: Not a directory`); if (!isDir(S, p)) return E(`bash: cd: ${t}: No such file or directory`); sh(S).prev = sh(S).cwd; sh(S).cwd = p; return R(''); },
  pwd: S => R(sh(S).cwd), ls: lsCmd, ll: (S, a) => lsCmd(S, ['-l'].concat(a)),
  cat: (S, a, stdin) => { const files = a.filter(x => x !== '-'); const out = []; for (const f of files) { const t = rd(S, f); if (t == null) return { o: out.join(''), e: `cat: ${f}: ${isDir(S, absPath(S, f)) ? 'Is a directory' : 'No such file or directory'}`, c: 1 }; out.push(t); } return R(files.length ? out.join('').replace(/\n$/, '') : String(stdin || '').replace(/\n$/, '')); },
  echo: (S, a) => { let n = false, e = false; while (/^-[ne]+$/.test(a[0] || '')) { const f = a.shift(); n = n || f.includes('n'); e = e || f.includes('e'); } let t = a.join(' '); if (e) t = t.replace(/\\n/g, '\n').replace(/\\t/g, '\t'); return { o: t, c: 0, nonl: n }; },
  printf: (S, a) => { const f = (a[0] || '').replace(/\\n/g, '\n').replace(/\\t/g, '\t'); let k = 1; return { o: f.replace(/%s/g, () => a[k++] || ''), c: 0, nonl: true }; },
  sed: (S, a, stdin) => {
    let inplace = false, quiet = false, ere = false; const scripts = [], files = [];
    for (let i = 0; i < a.length; i++) { const x = a[i]; if (x === '-i' || /^-i\./.test(x) || x === '--in-place') { inplace = true; continue; } if (x === '-n') { quiet = true; continue; } if (x === '-E' || x === '-r') { ere = true; continue; } if (x === '-e') { scripts.push(a[++i] || ''); continue; } if (/^-[a-zA-Z]+$/.test(x)) { if (x.includes('i')) inplace = true; if (x.includes('n')) quiet = true; if (/[Er]/.test(x)) ere = true; if (x.includes('e')) { scripts.push(a[++i] || ''); } continue; } if (!scripts.length) scripts.push(x); else files.push(x); }
    if (!scripts.length) return E('Usage: sed [OPTION]... {script-only-if-no-other-script} [input-file]...', 1);
    let cmds; try { cmds = [].concat(...scripts.map(s => sedScript(S, s))); } catch (e) { return E(e.message, 1); }
    if (inplace) { if (!files.length) return E('sed: no input files', 1); for (const f of files) { const t = rd(S, f); if (t == null) return E(`sed: can't read ${f}: No such file or directory`, 2); wr(S, f, sedApply(cmds, t, quiet, ere)); X.ev(S.L, 'sed', { file: absPath(S, f) }); } return R(''); }
    const r = readAll(S, files, stdin, 'sed'); if (r.err) return E(r.err.replace(/^sed: /, "sed: can't read ").replace(': No such', ': No such'), 2); return R(sedApply(cmds, r.t, quiet, ere).replace(/\n$/, ''));
  },
  grep: (S, a, stdin) => { const o = a.filter(x => /^-[a-zA-Z]+$/.test(x)).join(''); const rest = a.filter(x => !/^-[a-zA-Z]+$/.test(x)); const pat = rest[0]; if (pat == null) return E("Usage: grep [OPTION]... PATTERNS [FILE]...\nTry 'grep --help' for more information.", 2); const files = rest.slice(1); let re; try { re = new RegExp(/E/.test(o) ? pat : bre(pat, false), /i/.test(o) ? 'i' : ''); } catch (e) { re = new RegExp(pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); } const res = []; let code = 1; const doText = (t, name) => { t.replace(/\n$/, '').split('\n').forEach((l, i) => { if (re.test(l) !== /v/.test(o)) { code = 0; res.push((files.length > 1 ? name + ':' : '') + (/n/.test(o) ? (i + 1) + ':' : '') + l); } }); }; if (!files.length) doText(String(stdin || ''), ''); for (const f of files) { const t = rd(S, f); if (t == null) return { o: res.join('\n'), e: `grep: ${f}: No such file or directory`, c: 2 }; doText(t, f); } return { o: /c/.test(o) ? String(res.length) : res.join('\n'), c: code }; },
  head: (S, a, stdin) => { const n = +((a.find(x => /^-?\d+$/.test(x)) || (a.includes('-n') ? a[a.indexOf('-n') + 1] : '10')).replace('-', '')); const f = a.filter(x => !/^-/.test(x) && !/^\d+$/.test(x)); const r = readAll(S, f, stdin, 'head'); if (r.err) return E(r.err.replace('head: ', "head: cannot open '") ); return R(r.t.replace(/\n$/, '').split('\n').slice(0, n).join('\n')); },
  tail: (S, a, stdin) => { const n = +((a.find(x => /^-?\d+$/.test(x)) || (a.includes('-n') ? a[a.indexOf('-n') + 1] : '10')).replace('-', '')); const f = a.filter(x => !/^-/.test(x) && !/^\d+$/.test(x)); const r = readAll(S, f, stdin, 'tail'); if (r.err) return E(r.err); return R(r.t.replace(/\n$/, '').split('\n').slice(-n).join('\n')); },
  wc: (S, a, stdin) => { const f = a.filter(x => !/^-/.test(x)); const r = readAll(S, f, stdin, 'wc'); if (r.err) return E(r.err); const t = r.t; const l = (t.match(/\n/g) || []).length, w = t.split(/\s+/).filter(Boolean).length; if (a.includes('-l')) return R(String(l) + (f[0] ? ' ' + f[0] : '')); if (a.includes('-w')) return R(String(w)); if (a.includes('-c')) return R(String(t.length)); return R(` ${l}  ${w} ${t.length}${f[0] ? ' ' + f[0] : ''}`); },
  sort: (S, a, stdin) => { const f = a.filter(x => !/^-/.test(x)); const r = readAll(S, f, stdin, 'sort'); if (r.err) return E(r.err, 2); let l = r.t.replace(/\n$/, '').split('\n').sort(); if (a.includes('-r')) l.reverse(); if (a.includes('-u')) l = [...new Set(l)]; return R(l.join('\n')); },
  uniq: (S, a, stdin) => R(String(stdin || '').replace(/\n$/, '').split('\n').filter((l, i, x) => i === 0 || x[i - 1] !== l).join('\n')),
  tr: (S, a, stdin) => { const un = s => String(s || '').replace(/\\t/g, '\t').replace(/\\n/g, '\n'); if (a[0] === '-d') { const set = un(a[1]); return R(String(stdin || '').split('').filter(c => !set.includes(c)).join('').replace(/\n$/, ''), 0); } const x = un(a[0]), y = un(a[1]); if (!y) return E("tr: missing operand after '" + (a[0] || '') + "'"); return R(String(stdin || '').split('').map(c => { const i = x.indexOf(c); return i < 0 ? c : y[Math.min(i, y.length - 1)]; }).join('').replace(/\n$/, '')); },
  jq: (S, a, stdin) => { const files = a.slice(1).filter(x => !/^-/.test(x)); const f = files.length && a.filter(x => !/^-/.test(x)).length > 1 ? files[files.length - 1] : null; const t = f ? rd(S, f) : stdin; if (t == null || t === '') return E(f ? `jq: error: Could not open ${f}: No such file or directory` : 'jq: error (at <unknown>): no input (utilise jq après un tube : aws … | jq ".")', 2); return jqRun(f ? a.filter(x => x !== f) : a, t); },
  tee: (S, a, stdin) => { for (const f of a.filter(x => !/^-/.test(x))) { const prev = a.includes('-a') ? rd(S, f) || '' : ''; if (!wr(S, f, prev + (stdin || ''))) return E(`tee: ${f}: No such file or directory`); } return R(String(stdin || '').replace(/\n$/, '')); },
  cp: (S, a) => { const f = a.filter(x => !/^-/.test(x)); if (f.length < 2) return E("cp: missing destination file operand after '" + (f[0] || '') + "'"); const t = rd(S, f[0]); if (t == null) return E(`cp: cannot stat '${f[0]}': No such file or directory`); let dst = f[1]; if (isDir(S, absPath(S, dst))) dst = absPath(S, dst) + '/' + f[0].split('/').pop(); if (!wr(S, dst, t)) return E(`cp: cannot create regular file '${f[1]}': No such file or directory`); return R(''); },
  mv: (S, a) => { const r = SH.cp(S, a); if (r.c) return { o: '', e: r.e.replace(/^cp/, 'mv'), c: 1 }; delete sh(S).files[absPath(S, a.filter(x => !/^-/.test(x))[0])]; return R(''); },
  rm: (S, a) => { for (const f of a.filter(x => !/^-/.test(x))) { const p = absPath(S, f); if (sh(S).files[p] == null) { if (isDir(S, p)) { if (!a.some(x => /r/.test(x) && /^-/.test(x))) return E(`rm: cannot remove '${f}': Is a directory`); for (const k of Object.keys(sh(S).files)) if (k.startsWith(p + '/')) delete sh(S).files[k]; sh(S).dirs = sh(S).dirs.filter(d => d !== p && !d.startsWith(p + '/')); continue; } if (a.includes('-f')) continue; return E(`rm: cannot remove '${f}': No such file or directory`); } delete sh(S).files[p]; } return R(''); },
  mkdir: (S, a) => { for (const f of a.filter(x => !/^-/.test(x))) { const p = absPath(S, f); const par = p.slice(0, p.lastIndexOf('/')) || '/'; if (isDir(S, p)) { if (a.includes('-p')) continue; return E(`mkdir: cannot create directory ‘${f}’: File exists`); } if (!isDir(S, par) && !a.includes('-p')) return E(`mkdir: cannot create directory ‘${f}’: No such file or directory`); let cur = ''; for (const seg of p.split('/').filter(Boolean)) { cur += '/' + seg; if (!sh(S).dirs.includes(cur)) sh(S).dirs.push(cur); } } return R(''); },
  touch: (S, a) => { for (const f of a.filter(x => !/^-/.test(x))) if (rd(S, f) == null && !wr(S, f, '')) return E(`touch: cannot touch '${f}': No such file or directory`); return R(''); },
  clear: () => ({ o: '', c: 0, clear: true }), reset: () => ({ o: '', c: 0, clear: true }),
  history: S => R(sh(S).history.map((h, i) => `${String(i + 1).padStart(5)}  ${h}`).join('\n')),
  export: (S, a) => { if (!a.length || a[0] === '-p') return R(Object.entries(sh(S).env).map(([k, v]) => `declare -x ${k}="${v}"`).join('\n')); for (const x of a) { const m = /^([A-Za-z_]\w*)=(.*)$/s.exec(x); if (m) sh(S).env[m[1]] = m[2]; else if (!/^[A-Za-z_]\w*$/.test(x)) return E(`bash: export: \`${x}': not a valid identifier`); } return R(''); },
  unset: (S, a) => { for (const x of a) delete sh(S).env[x]; return R(''); },
  env: S => R(['SHELL=/bin/bash', 'PWD=' + sh(S).cwd, 'LOGNAME=quentin', 'HOME=' + HOME, 'LANG=fr_FR.UTF-8', 'USER=quentin', 'PATH=/usr/local/bin:/usr/bin:/bin'].concat(Object.entries(sh(S).env).map(([k, v]) => k + '=' + v)).join('\n')),
  printenv: (S, a) => a.length ? (envGet(S, a[0]) ? R(envGet(S, a[0])) : { o: '', c: 1 }) : SH.env(S),
  which: (S, a) => { const p = { aws: '/usr/local/bin/aws', jq: '/usr/bin/jq', curl: '/usr/bin/curl', dig: '/usr/bin/dig', sed: '/usr/bin/sed', grep: '/usr/bin/grep' }; const out = a.map(x => p[x] || (SH[x] ? '/usr/bin/' + x : null)).filter(Boolean); return { o: out.join('\n'), c: out.length === a.length ? 0 : 1 }; },
  whoami: S => R(S.cs ? 'cloudshell-user' : 'quentin'), hostname: S => R(S.cs ? 'ip-10-132-40-12.' + S.reg() + '.compute.internal' : 'adm-ql01'), id: () => R('uid=1000(quentin) gid=1000(quentin) groupes=1000(quentin),27(sudo),100(users)'),
  uname: (S, a) => R(a.includes('-a') ? 'Linux adm-ql01 6.12.57+deb13-amd64 #1 SMP PREEMPT_DYNAMIC Debian 6.12.57-1 (2026-11-02) x86_64 GNU/Linux' : 'Linux'),
  date: S => { const d = new Date(S.L.clock + 3600000); const J = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'][d.getUTCDay()]; const p = n => String(n).padStart(2, '0'); return R(`${J} ${d.getUTCDate()} déc. ${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} CET`); },
  true: () => R(''), false: () => ({ o: '', c: 1 }), sleep: () => R(''),
  curl: (S, a) => curl(S, a), dig: (S, a) => dig(S, a),
  host: (S, a) => { const r = X.resolve(S.L, a[0] || ''); if (!r.ans.length) return E(`Host ${a[0]} not found: 3(NXDOMAIN)`); return R(r.ans.map(x => `${a[0]} has address ${x.v}`).join('\n')); },
  nslookup: (S, a) => { const r = X.resolve(S.L, a[0] || ''); return r.ans.length ? R(`Server:\t\t10.10.0.10\nAddress:\t10.10.0.10#53\n\nNon-authoritative answer:\n${r.ans.map(x => `Name:\t${a[0]}\nAddress: ${x.v}`).join('\n')}\n`) : E(`Server:\t\t10.10.0.10\nAddress:\t10.10.0.10#53\n\n** server can't find ${a[0]}: NXDOMAIN`); },
  less: (S, a, stdin) => SH.cat(S, a, stdin), more: (S, a, stdin) => SH.cat(S, a, stdin),
  nano: () => E("[Simulation] Pas d'éditeur plein écran sur ce terminal : corrige avec sed -i 's/ancien/nouveau/' fichier, ou réécris le fichier avec cat > fichier <<'EOF' … EOF."), vi: () => SH.nano(), vim: () => SH.nano(),
  ssh: () => E('[Simulation] Les instances web sont dans des sous-réseaux privés, sans SSH : dans la vraie vie, passe par Session Manager (aws ssm start-session).', 255),
  sudo: (S, a) => a.length ? E('[Simulation] Inutile ici : la CLI AWS et tes fichiers ne demandent pas de droits root. Relance la commande sans sudo.') : E('usage: sudo -h | -K | -k | -V'),
  exit: () => R('logout\n[Simulation] La session reste ouverte dans Uptime.'),
  help: () => R("GNU bash, version 5.2.37(1)-release (x86_64-pc-linux-gnu)\n[Simulation] Sur adm-ql01 : aws (CLI v2), cd, ls, cat, echo, sed (-i, -e, s///g), grep, head, tail, wc, sort, tr, jq, cp, mv, rm, mkdir, curl (-s -I -k -L -w), dig (+short), host, export/unset, history, clear.\nVariables : VAR=valeur, VAR=$(commande), $VAR, \"$VAR\". Enchaînements : |, ;, &&, ||. Redirections : >, >>, 2>&1, 2>/dev/null, heredoc <<'EOF'."),
  man: (S, a) => a[0] === 'aws' ? R(helpTop()) : E(`Aucune entrée de manuel pour ${a[0] || ''} [Simulation : essaie « ${a[0] || 'commande'} --help » ou « help »]`, 16),
};
// vrai si la ligne ne contient aucun blanc hors guillemets et hors $(…) : « VAR=valeur » seul (sinon « VAR=x commande »)
function singleWord(s) { let q = null, d = 0; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === '\\' && q === '"') { i++; continue; } if (c === q) q = null; continue; } if (c === '"' || c === "'") { q = c; continue; } if (c === '$' && s[i + 1] === '(') { d++; i++; continue; } if (c === '(' && d) { d++; continue; } if (c === ')' && d) { d--; continue; } if (!d && /\s/.test(c)) return false; } return true; }
function runPipeline(S, seg, stdinFromHere) {
  const L = S.L; const parts = splitPipes(seg); let input = stdinFromHere != null ? stdinFromHere : null; let last = R(''); const errs = [];
  for (let k = 0; k < parts.length; k++) {
    const raw = parts[k].trim(); if (!raw) return E('bash: syntax error near unexpected token `|\'', 2);
    const asg = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/s.exec(raw);
    if (asg && singleWord(raw)) { let t; try { t = tokenize(S, asg[2] || "''"); } catch (e) { return E('bash: ' + e.message, 2); } sh(S).env[asg[1]] = t.words.join(' '); last = R(''); continue; }
    let tk; try { tk = tokenize(S, raw); } catch (e) { return E('bash: ' + e.message, 2); }
    let words = [].concat(...tk.words.map(w => glob(S, w))); const red = tk.redirs;
    let stdin = input;
    for (const r of red) if (r.op === '<') { const t = rd(S, r.file); if (t == null) return E(`bash: ${r.file}: No such file or directory`); stdin = t; }
    for (const r of red) if (r.op === '<<') stdin = stdinFromHere != null ? stdinFromHere : '';
    while (words.length && /^[A-Za-z_]\w*=/.test(words[0]) && words.length > 1) words.shift();
    const [cmd, ...args] = words; let r;
    if (!cmd) r = R('');
    else if (SH[cmd]) { try { r = SH[cmd](S, args, stdin); } catch (e) { r = E('[Simulation] Erreur interne du simulateur : ' + e.message); } }
    else if (/^(\.\/|\/)/.test(cmd)) r = E(`bash: ${cmd}: No such file or directory`, 127);
    else r = E(`bash: ${cmd}: command not found`, 127);
    let o = r.o || '', e = r.e || '';
    const nl = t => t === '' || r.nonl ? t : t.replace(/\n?$/, '\n');
    for (const x of red) {
      if (x.op === 'dup') { if (x.fd === 2 && x.to === 1) { o = o + (o && e ? '\n' : '') + e; e = ''; } continue; }
      if (x.op === '>' || x.op === '>>') { const which = x.fd === 2 ? 'e' : x.fd === 'both' ? 'b' : 'o'; const content = which === 'e' ? e : which === 'b' ? o + e : o; if (x.file !== '/dev/null') { const prev = x.op === '>>' ? (rd(S, x.file) || '') : ''; if (!wr(S, x.file, prev + nl(content))) return E(`bash: ${x.file}: No such file or directory`); X.ev(L, 'write', { file: absPath(S, x.file) }); } if (which === 'e') e = ''; else if (which === 'b') { o = ''; e = ''; } else o = ''; }
    }
    if (e) errs.push(e);
    input = o + (o && !r.nonl ? '\n' : ''); last = { o, c: r.c || 0, clear: r.clear, ask: r.ask, nonl: r.nonl };
  }
  return { o: last.o, e: errs.join('\n'), c: last.c, clear: last.clear, ask: last.ask };
}
function runLine(S, line, sub) {
  line = String(line).replace(/\s+$/, ''); if (!line.trim() || /^\s*#/.test(line)) return R('');
  let seqs; try { seqs = splitSeq(line); } catch (e) { S.status = 2; return E('bash: ' + e.message, 2); }
  const outs = []; let last = R('');
  for (const [seg, op] of seqs) {
    if (op === '&&' && S.status) continue; if (op === '||' && !S.status) continue;
    S.subErr = ''; last = runPipeline(S, seg, null); S.status = last.c || 0;
    if (S.subErr && !sub) { outs.push(S.subErr); } S.subErr = '';
    if (last.clear) outs.length = 0;
    const t = [last.o, last.e].filter(Boolean).join('\n'); if (t) outs.push(sub ? last.o : t);
    if (last.ask) break;
  }
  return { o: outs.filter(Boolean).join('\n'), c: last.c, clear: last.clear, ask: last.ask, e: sub ? last.e : '' };
}
const shellExec = (S, line) => {
  const L = S.L; line = String(line);
  if (S.ask && S.ask.kind === 'configure') { const r = configureAsk(S, line); return r; }
  if (S.here) { if (line.replace(/^\t+/, '') === S.here.delim) { const h = S.here; S.here = null; let body = h.body.join('\n') + (h.body.length ? '\n' : ''); if (!h.quoted) body = body.replace(/\$\{?([A-Za-z_]\w*)\}?/g, (m, n) => envGet(S, n)); const r = runPipeline(S, h.line, body); S.status = r.c || 0; return { o: [r.o, r.e].filter(Boolean).join('\n'), c: r.c }; } S.here.body.push(line); return R(''); }
  if (line.trim()) { sh(S).history.push(line); if (sh(S).history.length > 300) sh(S).history.shift(); }
  const hd = /<<-?\s*(['"]?)([A-Za-z_]\w*)\1/.exec(line);
  if (hd && !/^\s*#/.test(line)) { S.here = { line, delim: hd[2], quoted: !!hd[1], body: [] }; return R(''); }
  if (/\baws\b/.test(line) || /^\s*(curl|dig|sed|cat)\b/.test(line)) X.advance(L, 4000); else X.advance(L, 1500);
  let r; try { r = runLine(S, line, false); } catch (e) { console.error(e); r = E('[Simulation] Erreur interne du simulateur : ' + e.message); }
  return r;
};

// ===================================================================== complétion (Tab) et coloration
function complete(S, line) {
  const L = S.L; const m = /^(.*\baws\s+)(.*)$/.exec(line);
  const common = (head, last, cands) => { cands = [...new Set(cands)].filter(c => c.startsWith(last)); if (cands.length === 1) return head + cands[0] + (/\/$/.test(cands[0]) ? '' : ' '); if (cands.length > 1) { let p = cands[0]; for (const c of cands) while (!c.startsWith(p)) p = p.slice(0, -1); return p.length > last.length ? head + p : null; } return null; };
  const pathCands = (w) => { const dirPart = w.includes('/') ? w.slice(0, w.lastIndexOf('/') + 1) : ''; const base = absPath(S, dirPart || '.'); const pre = base === '/' ? '/' : base + '/'; const kids = new Set(); for (const f of Object.keys(sh(S).files)) if (f.startsWith(pre)) { const rest = f.slice(pre.length); kids.add(rest.includes('/') ? rest.split('/')[0] + '/' : rest); } for (const d of sh(S).dirs) if (d.startsWith(pre) && d !== base) kids.add(d.slice(pre.length).split('/')[0] + '/'); return [...kids].filter(k => !k.startsWith('.') || w.slice(dirPart.length).startsWith('.')).map(k => dirPart + k); };
  if (!m) { const w = /(\S*)$/.exec(line)[1]; const head = line.slice(0, line.length - w.length); if (!line.trim().includes(' ')) return common(head, w, Object.keys(SH)); return common(head, w, pathCands(w)); }
  const parts = m[2].split(/\s+/); const last = parts[parts.length - 1]; const head = line.slice(0, line.length - last.length);
  if (parts.length === 1) return common(head, last, Object.keys(SPEC).concat(['configure', 's3', 'sso']));
  const svc = parts[0];
  if (parts.length === 2) return common(head, last, svc === 'configure' ? ['list', 'list-profiles', 'get', 'set', 'sso', 'export-credentials'] : svc === 'sso' ? ['login', 'logout'] : svc === 's3' ? ['ls'] : Object.keys(SPEC[svc] || {}).concat(WAITERS[svc] ? ['wait'] : []));
  const prev = parts[parts.length - 2];
  if (/^--/.test(last)) { const sp = (SPEC[svc] || {})[parts[1]] || {}; return common(head, last, Object.keys(sp).concat(['--query', '--output', '--region', '--profile']).filter(p => !parts.slice(0, -1).includes(p))); }
  if (prev === '--output') return common(head, last, ['json', 'table', 'text', 'yaml']);
  if (prev === '--region') return common(head, last, X.REGIONS.map(r => r[0]));
  if (prev === '--profile' || prev === '--sso-session') { const { cfg } = cfgs(S); return common(head, last, Object.keys(cfg).filter(k => prev === '--profile' ? /^profile /.test(k) : /^sso-session /.test(k)).map(k => k.replace(/^(profile|sso-session) /, ''))); }
  if (/^file:\/\//.test(last)) return common(head, last, pathCands(last.slice(7)).map(p => 'file://' + p));
  const ids = []; for (const A of Object.values(L.accts)) { ids.push(A.id); ids.push(...A.ec2.subnets.map(s => s.id), ...A.ec2.sgs.map(s => s.id), ...A.ec2.vpcs.map(v => v.id)); }
  if (L.org) ids.push(L.org.root.id, ...L.org.ous.map(o => o.id), ...L.org.policies.map(p => p.id));
  ids.push('SERVICE_CONTROL_POLICY', 'ORGANIZATIONAL_UNIT', 'ACCOUNT', 'AWS_ACCOUNT', 'GROUP', 'USER', 'ALL_PROVISIONED_ACCOUNTS', 'cloudtrail.amazonaws.com', 'guardduty.amazonaws.com', 'sso.amazonaws.com', 'aurora-boutique-db', 'aurora-web-asg', 'aurora-web-alb', 'aurora-web-tg', 'aurora-web-lt', 'aurora-org-trail');
  return last ? common(head, last, ids) : null;
}
const classify = t => /^(An error occurred|aws: error|usage: aws|Unknown options|Bad value for --query|Error parsing parameter|Error loading SSO Token|Error when retrieving token|Unable to locate credentials|The config profile|The profile "|Partial credentials|You must specify a region|Could not connect|Waiter |bash: |curl: \(|cat: |sed: |grep: |ls: cannot|rm: |cp: |mv: |mkdir: |jq: error|tr: |touch: |\*\* server can't find|Host .* not found)/.test(t) ? 'err' : /^\[Simulation\]/.test(t) ? 'sys' : /^(Successfully logged into|make_bucket|HTTP\/[12](\.\d)? 200|"IsLogging": true|\s*"State": "healthy")/.test(t) ? 'okk' : /^(HTTP\/[12](\.\d)? (3\d\d|503|4\d\d))/.test(t) ? 'chg' : null;

// ===================================================================== adaptateur ENGINE
const promptOf = S => S.here ? '> ' : `quentin@adm-ql01:${tildify(sh(S).cwd)}$ `;
G.ENGINE = {
  createLab: spec => X.createLab(spec),
  api: X.api,
  session: (L, name) => { L.R = L.R || {}; L.R[name] = L.R[name] || { out: [] }; return { L, name, status: 0, noHelpKey: true }; },
  exec: (S, line) => { const r = shellExec(S, line); return { out: r.o || '', clear: r.clear || undefined, ask: r.ask || undefined, err: r.c ? true : undefined }; },
  prompt: S => promptOf(S),
  help: () => '',
  complete: (S, line) => { try { return complete(S, line); } catch (e) { return null; } },
  classify,
  noHelpKey: true,
  tabInfo: L => ({ ok: true, label: 'Debian 13 · profil ' + ((L.shell.env && L.shell.env.AWS_PROFILE) || 'default') }),
  termBanner: 'adm-ql01 (Debian 13) · aws-cli 2.43 · profils dans ~/.aws/config. Tab complète, ↑↓ historique, « aws <service> help », « help ».',
  consoles: L => [{ id: 'aws', label: 'Console AWS', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.6 9.2 4.4 4.4 0 0 0 7 18z"/><path d="M9 13.5h6"/></svg>', url: X.consoleUrl ? X.consoleUrl(L, (L.ui && L.ui.route) || 'home') : 'console.aws.amazon.com', mount: (el, ctx) => X.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L })) }],
  snapshot: L => X.snapshot(L),
  restore: (spec, json) => X.restore(spec, json),
  tick: (L, ms) => X.tick(L, ms),
  // CloudShell de la console : même interpréteur, identité = session de la console, région = région de la console
  cloudshell: (L, who, reg) => ({ L, name: '__cloudshell', status: 0, noHelpKey: true, cs: true, who, reg, fs: { cwd: CSHOME, files: {}, dirs: [CSHOME], env: {}, history: [] } }),
};
X.engine = G.ENGINE; // la console (CloudShell) garde une référence propre au cours : G.ENGINE change quand un autre cours se charge
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

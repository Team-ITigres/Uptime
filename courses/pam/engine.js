(function (G) {
'use strict';
/* Interpréteurs : PowerShell 7.6 sur PAW-QL01 (modules ActiveDirectory, GroupPolicy, LAPS, Microsoft.Graph)
   et bash sur bastion / web01 (sudo, OpenSSH, pamctl). Adaptateur officiel G.ENGINE en fin de fichier. */
const P = G.PAM;
const { low, same, uniq } = P;
const DAY = P.DAY, HOUR = P.HOUR;

/* =====================================================================
   POWERSHELL — analyse lexicale
   ===================================================================== */
class PSErr extends Error { constructor(msg, cat) { super(msg); this.cat = cat || ''; } }
const fail = (msg, cat) => { throw new PSErr(msg, cat); };
/* Découpe au niveau supérieur (hors guillemets, accolades, parenthèses) */
function splitTop(src, seps) {
  const out = []; let depth = 0, q = null, cur = '';
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) {
      cur += ch;
      if (q === '"' && ch === '`') { cur += src[++i] || ''; continue; }
      if (ch === q) { if (q === "'" && src[i + 1] === "'") { cur += src[++i]; continue; } q = null; }
      continue;
    }
    if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
    if (ch === '{' || ch === '(' || ch === '[') depth++;
    if (ch === '}' || ch === ')' || ch === ']') depth--;
    if (depth === 0 && seps.includes(ch) && !(ch === '|' && (src[i + 1] === '|' || src[i - 1] === '|'))) { out.push(cur); cur = ''; continue; }
    if (ch === '#' && depth === 0 && /(^|\s)$/.test(cur)) { while (i < src.length && src[i] !== '\n') i++; i--; continue; }
    cur += ch;
  }
  out.push(cur);
  return out;
}
function balanced(src) {
  let depth = 0, q = null;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) { if (q === '"' && ch === '`') { i++; continue; } if (ch === q) q = null; continue; }
    if (ch === '"' || ch === "'") q = ch;
    else if (ch === '{' || ch === '(') depth++;
    else if (ch === '}' || ch === ')') depth--;
  }
  return !q && depth <= 0;
}
function block(src, i, open, close) {
  let depth = 0, q = null;
  for (let j = i; j < src.length; j++) {
    const ch = src[j];
    if (q) { if (q === '"' && ch === '`') { j++; continue; } if (ch === q) q = null; continue; }
    if (ch === '"' || ch === "'") { q = ch; continue; }
    if (ch === open) depth++;
    else if (ch === close) { depth--; if (depth === 0) return j; }
  }
  return src.length - 1;
}
/* Jetons : param, str, dq, word, var, hash, arr, sb, sub, comma */
function lex(src) {
  const t = []; let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === ',') { t.push({ t: 'comma' }); i++; continue; }
    if (ch === "'") { let j = i + 1, s = ''; for (; j < src.length; j++) { if (src[j] === "'") { if (src[j + 1] === "'") { s += "'"; j++; continue; } break; } s += src[j]; } t.push({ t: 'str', v: s }); i = j + 1; continue; }
    if (ch === '"') { let j = i + 1, s = ''; for (; j < src.length; j++) { if (src[j] === '`') { s += src[j] + (src[j + 1] || ''); j++; continue; } if (src[j] === '"') break; s += src[j]; } t.push({ t: 'dq', v: s }); i = j + 1; continue; }
    if (ch === '@' && src[i + 1] === '{') { const e = block(src, i + 1, '{', '}'); t.push({ t: 'hash', v: src.slice(i + 2, e) }); i = e + 1; continue; }
    if (ch === '@' && src[i + 1] === '(') { const e = block(src, i + 1, '(', ')'); t.push({ t: 'arr', v: src.slice(i + 2, e) }); i = e + 1; continue; }
    if (ch === '{') { const e = block(src, i, '{', '}'); t.push({ t: 'sb', v: src.slice(i + 1, e) }); i = e + 1; continue; }
    if (ch === '(') { const e = block(src, i, '(', ')'); let j = e + 1, suffix = ''; while (src[j] === '.' && /[A-Za-z]/.test(src[j + 1] || '')) { const m = /^\.[A-Za-z]\w*(\([^)]*\))?/.exec(src.slice(j)); suffix += m[0]; j += m[0].length; } t.push({ t: 'sub', v: src.slice(i + 1, e), suffix }); i = j; continue; }
    if (ch === '$') { const m = /^\$(\{[^}]+\}|[A-Za-z_][\w:]*|_|\?)((?:\.[A-Za-z@][\w-]*|\[[^\]]*\])*)/.exec(src.slice(i)); if (m) { t.push({ t: 'var', v: m[0] }); i += m[0].length; continue; } }
    if (ch === '-' && /[A-Za-z]/.test(src[i + 1] || '') && (i === 0 || /\s/.test(src[i - 1]))) {
      const m = /^-([A-Za-z][\w]*)(:(\S+))?/.exec(src.slice(i));
      t.push({ t: 'param', name: m[1], val: m[3] }); i += m[0].length; continue;
    }
    let j = i, s = '';
    while (j < src.length && !/[\s,]/.test(src[j])) {
      if (src[j] === '"' || src[j] === "'") { const q = src[j]; const k = src.indexOf(q, j + 1); s += src.slice(j + 1, k < 0 ? src.length : k); j = k < 0 ? src.length : k + 1; continue; }
      s += src[j]; j++;
    }
    t.push({ t: 'word', v: s }); i = j;
  }
  /* Regroupe les listes « a, b, c » en une seule valeur */
  const items = [];
  for (let k = 0; k < t.length; k++) {
    const x = t[k];
    if (x.t === 'param') { items.push(x); continue; }
    if (x.t === 'comma') continue;
    const parts = [x];
    while (t[k + 1] && t[k + 1].t === 'comma' && t[k + 2] && t[k + 2].t !== 'param') { parts.push(t[k + 2]); k += 2; }
    items.push({ t: 'val', parts, list: parts.length > 1 || (t[k + 1] && t[k + 1].t === 'comma') });
  }
  return items;
}

/* =====================================================================
   POWERSHELL — évaluation des valeurs
   ===================================================================== */
const HT = new WeakSet();
const VIEW = new WeakMap();
const ht = o => { HT.add(o); return o; };
const view = (o, cols) => { VIEW.set(o, cols); return o; };
function getProp(o, k) {
  if (o == null) return null;
  if (Array.isArray(o)) { if (same(k, 'Count') || same(k, 'Length')) return o.length; const r = o.map(x => getProp(x, k)).filter(x => x !== undefined); return r.length === 1 ? r[0] : r; }
  if (typeof o === 'string') { if (same(k, 'Length')) return o.length; return undefined; }
  if (typeof o !== 'object') return undefined;
  const key = Object.keys(o).find(x => same(x, k));
  if (key !== undefined) return o[key];
  if (same(k, 'Count')) return 1;
  return null;
}
function varRef(S, src) {
  const m = /^\$(\{[^}]+\}|[A-Za-z_][\w:]*|_|\?)(.*)$/.exec(src);
  let name = m[1].replace(/^\{|\}$/g, ''), v;
  const ln = low(name);
  if (ln === 'true') v = true; else if (ln === 'false') v = false; else if (ln === 'null') v = null;
  else if (ln === '_' || ln === 'psitem') v = S.vars._;
  else if (ln === 'env:computername') v = S.remote || 'PAW-QL01';
  else if (ln === 'env:username') v = 'adm-ql01';
  else if (ln === 'pwd') v = S.cwd;
  else if (ln === '?') v = S.ok !== false;
  else if (ln in S.vars) v = S.vars[ln];
  else v = null;
  const re = /\.([A-Za-z@][\w-]*)|\[([^\]]*)\]/g; let mm;
  while ((mm = re.exec(m[2]))) {
    if (mm[1]) v = getProp(v, mm[1]);
    else { const idx = Number(mm[2]); v = Array.isArray(v) ? v[idx < 0 ? v.length + idx : idx] : idx === 0 ? v : null; }
  }
  return v;
}
function expand(S, s) {
  return s.replace(/`([`"$nt0])/g, (m, c) => ({ n: '\n', t: '\t', '0': '\0' }[c] || '\u0001' + c))
    .replace(/\$\(([^)]*)\)/g, (m, e) => fmtScalar(unwrap(runPipeline(S, e))))
    .replace(/\$(\{[^}]+\}|[A-Za-z_][\w:]*)((?:\.[A-Za-z][\w]*)*)/g, (m) => { const v = varRef(S, m); return v == null ? '' : fmtScalar(v); })
    .replace(/\u0001(.)/g, '$1');
}
function evalTok(S, x) {
  switch (x.t) {
    case 'str': return x.v;
    case 'dq': return expand(S, x.v);
    case 'var': return varRef(S, x.v);
    case 'hash': return parseHash(S, x.v);
    case 'arr': { const r = []; for (const part of splitTop(x.v, [',', ';', '\n'])) if (part.trim()) { const v = unwrap(runPipeline(S, part.trim())); if (Array.isArray(v)) r.push(...v); else r.push(v); } return r; }
    case 'sb': return { sb: x.v };
    case 'sub': {
      const inner = x.v.trim();
      if (/^Get-Date$/i.test(inner) && x.suffix) { const m = /\.Add(Hours|Days|Minutes)\((-?\d+)\)/i.exec(x.suffix); const n = m ? Number(m[2]) * (/hours/i.test(m[1]) ? HOUR : /days/i.test(m[1]) ? DAY : 1) : 0; return { date: S.L.now + n }; }
      let v = unwrap(runPipeline(S, inner));
      if (x.suffix) for (const m of x.suffix.match(/\.[A-Za-z]\w*/g) || []) v = getProp(v, m.slice(1));
      return v;
    }
    case 'word': {
      const w = x.v;
      if (/^-?\d+$/.test(w)) return Number(w);
      if (/^\d+(KB|MB|GB)$/i.test(w)) return Number(w.slice(0, -2)) * ({ kb: 1024, mb: 1048576, gb: 1073741824 }[low(w.slice(-2))]);
      return w;
    }
  }
  return null;
}
function evalItem(S, it) {
  const vals = it.parts.map(p => evalTok(S, p));
  return it.list ? vals.flatMap(v => (Array.isArray(v) ? v : [v])) : vals[0];
}
function parseHash(S, src) {
  const o = ht({});
  for (const entry of splitTop(src, [';', '\n'])) {
    const e = entry.trim();
    if (!e) continue;
    const m = /^('[^']*'|"[^"]*"|[^=\s]+)\s*=\s*([\s\S]*)$/.exec(e);
    if (!m) fail('Missing \'=\' operator after key in hash literal.', 'ParserError');
    const key = m[1].replace(/^['"]|['"]$/g, '');
    const items = lex(m[2].trim());
    o[key] = items.length ? (items.length === 1 ? evalItem(S, items[0]) : items.map(it => evalItem(S, it)).join(' ')) : null;
  }
  return o;
}
function unwrap(items) {
  if (!Array.isArray(items)) return items;
  return items.length === 0 ? null : items.length === 1 ? items[0] : items;
}
/* Expressions des blocs Where-Object / ForEach-Object */
function evalExpr(S, src) {
  const toks = [];
  const re = /\s*(\(|\)|-and\b|-or\b|-not\b|!|-(?:i|c)?(?:eq|ne|gt|ge|lt|le|like|notlike|match|notmatch|contains|notcontains|in|notin)\b|'(?:[^']|'')*'|"[^"]*"|\$[\w:]+(?:\.[\w@-]+|\[[^\]]*\])*|-?\d+(?:\.\d+)?|[^\s()]+)/gi;
  let m;
  while ((m = re.exec(src)) && m[0].trim()) toks.push(m[1]);
  let i = 0;
  const peek = () => low(toks[i] || '');
  const atom = () => {
    const t = toks[i++];
    if (t === undefined) fail('An expression was expected after \'(\'.', 'ParserError');
    if (t === '(') { const v = or(); i++; return v; }
    if (/^'/.test(t)) return t.slice(1, -1).replace(/''/g, "'");
    if (/^"/.test(t)) return expand(S, t.slice(1, -1));
    if (t.startsWith('$')) return varRef(S, t);
    if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
    return t;
  };
  const cmp = () => {
    if (peek() === '-not' || peek() === '!') { i++; return !truthy(cmp()); }
    let a = atom();
    const op = peek().replace(/^-[ic]/, '-');
    if (/^-(eq|ne|gt|ge|lt|le|like|notlike|match|notmatch|contains|notcontains|in|notin)$/.test(op)) { i++; const b = atom(); return compare(a, op, b); }
    return a;
  };
  const and = () => { let v = cmp(); while (peek() === '-and') { i++; const b = cmp(); v = truthy(v) && truthy(b); } return v; };
  function or() { let v = and(); while (peek() === '-or') { i++; const b = and(); v = truthy(v) || truthy(b); } return v; }
  return or();
}
const truthy = v => Array.isArray(v) ? v.length > 0 : !!v && v !== 'False';
function compare(a, op, b) {
  const glob = p => new RegExp('^' + String(p).split('*').map(z => z.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$', 'i');
  if (Array.isArray(a) && !/contains/.test(op)) return a.filter(x => compare(x, op, b));
  const n = x => (typeof x === 'number' ? x : Number(x));
  const eq = (x, y) => typeof y === 'boolean' ? (x === y || same(x, y ? 'True' : 'False')) : (typeof x === 'number' || typeof y === 'number') && !isNaN(n(x)) && !isNaN(n(y)) ? n(x) === n(y) : same(x, y);
  switch (op) {
    case '-eq': return eq(a, b);
    case '-ne': return !eq(a, b);
    case '-gt': return n(a) > n(b);
    case '-ge': return n(a) >= n(b);
    case '-lt': return n(a) < n(b);
    case '-le': return n(a) <= n(b);
    case '-like': return a != null && glob(b).test(String(a));
    case '-notlike': return a == null || !glob(b).test(String(a));
    case '-match': return a != null && new RegExp(b, 'i').test(String(a));
    case '-notmatch': return a == null || !new RegExp(b, 'i').test(String(a));
    case '-contains': return [].concat(a).some(x => eq(x, b));
    case '-notcontains': return ![].concat(a).some(x => eq(x, b));
    case '-in': return [].concat(b).some(x => eq(a, x));
    case '-notin': return ![].concat(b).some(x => eq(a, x));
  }
  return false;
}

/* =====================================================================
   POWERSHELL — affichage des objets
   ===================================================================== */
function fmtScalar(v) {
  if (v == null) return '';
  if (v === true) return 'True';
  if (v === false) return 'False';
  if (Array.isArray(v)) return v.map(fmtScalar).join(' ');
  if (typeof v === 'object') { if (v.date != null) return P.fr(v.date); if (v.sb != null) return v.sb; return HT.has(v) ? 'System.Collections.Hashtable' : '@{' + Object.entries(v).map(([k, x]) => k + '=' + fmtScalar(x)).join('; ') + '}'; }
  return String(v);
}
function fmtCell(v) {
  if (v == null) return '';
  if (Array.isArray(v)) return '{' + v.map(fmtCell).join(', ') + '}';
  if (typeof v === 'object') { if (v.date != null) return P.fr(v.date); return HT.has(v) ? 'System.Collections.Hashtable' : (v.Id || v.Name || v.DisplayName || v.UserId || '@{' + Object.entries(v).slice(0, 3).map(([k, x]) => k + '=' + fmtCell(x)).join('; ') + (Object.keys(v).length > 3 ? '…' : '') + '}'); }
  return fmtScalar(v);
}
function fmtList(objs) {
  const out = [];
  for (const o of objs) {
    const keys = Object.keys(o).filter(k => !k.startsWith('__'));
    const w = Math.max(...keys.map(k => k.length), 1);
    out.push('');
    for (const k of keys) {
      const val = fmtCell(o[k]);
      const lines = val.split('\n');
      out.push(k.padEnd(w) + ' : ' + lines[0]);
      lines.slice(1).forEach(l => out.push(' '.repeat(w + 3) + l));
    }
  }
  out.push('');
  return out;
}
function fmtTable(objs, cols) {
  cols = cols || uniq(objs.flatMap(o => Object.keys(o).filter(k => !k.startsWith('__'))));
  const cells = objs.map(o => cols.map(c => fmtCell(getProp(o, c))));
  const w = cols.map((c, i) => Math.min(Math.max(c.length, ...cells.map(r => r[i].length)), i === cols.length - 1 ? 90 : 50));
  const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
  const line = r => r.map((s, i) => (i === cols.length - 1 ? cut(s, w[i]) : cut(s, w[i]).padEnd(w[i]))).join(' ').replace(/\s+$/, '');
  return ['', line(cols), line(w.map(n => '-'.repeat(n))), ...cells.map(line), ''];
}
function render(items) {
  if (!items || !items.length) return [];
  const out = [];
  let batch = [];
  const flush = () => {
    if (!batch.length) return;
    const cols = VIEW.get(batch[0]);
    const keys = Object.keys(batch[0]).filter(k => !k.startsWith('__'));
    if (HT.has(batch[0])) out.push(...fmtTable(batch.flatMap(h => Object.entries(h).map(([Name, Value]) => ({ Name, Value }))), ['Name', 'Value']));
    else if (cols === 'list') out.push(...fmtList(batch));
    else if (cols) out.push(...fmtTable(batch, cols));
    else if (keys.length <= 4) out.push(...fmtTable(batch, keys));
    else out.push(...fmtList(batch));
    batch = [];
  };
  for (const it of items) {
    if (it !== null && typeof it === 'object' && !Array.isArray(it) && it.date == null) {
      if (batch.length && Object.keys(batch[0]).join() !== Object.keys(it).join()) flush();
      batch.push(it);
    } else { flush(); if (it != null) out.push(...String(fmtScalar(it)).split('\n')); }
  }
  flush();
  while (out.length && out[0] === '' && out.length > 1 && out[1] === '') out.shift();
  return out;
}

/* =====================================================================
   POWERSHELL — cmdlets
   ===================================================================== */
const CMD = {};
const ALIAS = { gci: 'Get-ChildItem', ls: 'Get-ChildItem', dir: 'Get-ChildItem', cd: 'Set-Location', sl: 'Set-Location', cat: 'Get-Content', gc: 'Get-Content', type: 'Get-Content', cls: 'Clear-Host', clear: 'Clear-Host', where: 'Where-Object', '?': 'Where-Object', '%': 'ForEach-Object', foreach: 'ForEach-Object', select: 'Select-Object', sort: 'Sort-Object', group: 'Group-Object', measure: 'Measure-Object', ft: 'Format-Table', fl: 'Format-List', echo: 'Write-Output', write: 'Write-Output', pwd: 'Get-Location', gl: 'Get-Location', help: 'Get-Help', man: 'Get-Help', gcm: 'Get-Command', icm: 'Invoke-Command', gsv: 'Get-Service', ipmo: 'Import-Module', gmo: 'Get-Module', md: 'New-Item', mkdir: 'New-Item', ni: 'New-Item', rm: 'Remove-Item', del: 'Remove-Item', sc: 'Set-Content', h: 'Get-History', history: 'Get-History' };
function def(name, mod, params, switches, pos, fn, ex) {
  CMD[name] = { name, mod, params: params ? params.split(' ') : [], switches: switches ? switches.split(' ') : [], pos: pos ? pos.split(' ') : [], fn, ex: ex || '' };
}
const COMMON = ['WhatIf', 'Confirm', 'Verbose', 'ErrorAction', 'WarningAction', 'Debug', 'OutVariable'];
function bind(S, c, items) {
  const all = c.params.concat(c.switches, COMMON);
  const named = {}, pos = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it.t !== 'param') { pos.push(evalItem(S, it)); continue; }
    const cands = all.filter(p => low(p).startsWith(low(it.name)));
    const exact = all.find(p => same(p, it.name));
    const pn = exact || (cands.length === 1 ? cands[0] : null);
    if (!pn) {
      if (cands.length > 1) fail(`Parameter cannot be processed because the parameter name '${it.name}' is ambiguous. Possible matches include: ${cands.map(x => '-' + x).join(' ')}.`, 'ParameterBindingException');
      fail(`A parameter cannot be found that matches parameter name '${it.name}'.`, 'ParameterBindingException');
    }
    const key = low(pn);
    if (it.val !== undefined) { named[key] = evalItem(S, { parts: lex(it.val)[0] ? lex(it.val)[0].parts : [{ t: 'word', v: it.val }] }); continue; }
    if (c.switches.includes(pn) || ['WhatIf', 'Confirm', 'Verbose', 'Debug'].includes(pn)) { named[key] = true; continue; }
    const nx = items[i + 1];
    if (!nx || nx.t === 'param') fail(`Missing an argument for parameter '${pn}'. Specify a parameter of type 'System.String' and try again.`, 'ParameterBindingException');
    named[key] = evalItem(S, nx); i++;
  }
  pos.forEach((v, i) => { const p = c.pos[i]; if (p && !(low(p) in named)) named[low(p)] = v; else if (!p) fail(`A positional parameter cannot be found that accepts argument '${fmtScalar(v)}'.`, 'ParameterBindingException'); });
  return named;
}
const A = (a, k) => a[low(k)];
const arr = v => (v == null ? [] : Array.isArray(v) ? v : String(v).includes(',') && typeof v === 'string' ? v.split(',').map(s => s.trim()) : [v]);
const boolArg = v => v === true || same(v, '$true') || same(v, 'true') || v === 1;
/* Confirmation interactive des cmdlets à ConfirmImpact élevé */
function confirm(S, a, target, op, run) {
  if (a.whatif) return [`What if: Performing the operation "${op}" on target "${target}".`];
  if (a.confirm === false || same(a.confirm, '$false') || same(a.confirm, 'false')) return run();
  S.pending = ans => {
    if (/^\s*(y|a|o|)\s*$/i.test(ans)) { try { return render(run()); } catch (e) { return errLines(S, e, S.pendingCmd); } }
    return [];
  };
  S.pendingCmd = S.curCmd;
  return { ask: '[Y] Yes  [A] Yes to All  [N] No  [L] No to All  [S] Suspend  [?] Help (default is "Y"): ', pre: ['', 'Confirm', 'Are you sure you want to perform this action?', `Performing the operation "${op}" on target "${target}".`] };
}
function findAD(S, id, kinds, cmdLabel) {
  const f = P.find(S.L, id);
  if (!f || (kinds && !kinds.includes(f.type))) fail(`Cannot find an object with identity: '${fmtScalar(id)}' under: '${P.DOM}'.`, 'ADIdentityNotFoundException');
  return f;
}
function identities(S, a, input, kinds) {
  const ids = a.identity != null ? arr(a.identity) : (input || []).map(o => (o && typeof o === 'object' ? o.DistinguishedName || o.distinguishedName || o.SamAccountName : o));
  if (!ids.length) fail('Cannot validate argument on parameter \'Identity\'. The argument is null. Provide a valid value for the argument, and then try the command again.', 'ParameterBindingValidationException');
  return ids.map(id => findAD(S, id, kinds));
}
const userProps = (L, key, props) => {
  const full = P.adObject(L, key, true), base = P.adObject(L, key, false);
  if (!props) return base;
  const want = arr(props).map(String);
  if (want.includes('*')) { const o = Object.assign({}, full); delete o.LogonAge; delete o.InheritanceBlocked; delete o.ObjectCategory; return o; }
  const o = Object.assign({}, base);
  for (const p of want) { const k = Object.keys(full).find(x => same(x, p)); if (k) o[k] = full[k]; else o[p] = null; }
  return o;
};
function adQuery(S, a, kind) {
  const L = S.L;
  let keys;
  const src = kind === 'user' ? Object.values(L.ad.users).map(u => 'u:' + u.sam) : kind === 'computer' ? Object.values(L.ad.computers).map(c => 'c:' + c.name) : kind === 'group' ? Object.keys(L.ad.groups).map(n => 'g:' + n) : Object.keys(L.ad.gmsa).map(n => 'm:' + n);
  if (a.identity != null) keys = [findAD(S, a.identity, kind === 'user' ? ['user'] : kind === 'computer' ? ['computer'] : kind === 'group' ? ['group'] : ['msDS-GroupManagedServiceAccount']).key];
  else if (a.filter != null) {
    let f;
    try { f = P.adFilter(typeof a.filter === 'object' && a.filter.sb != null ? a.filter.sb : a.filter); } catch (e) { fail(`Error parsing query: '${fmtScalar(a.filter.sb || a.filter)}' Error Message: 'syntax error' at position: '1'.`, 'ADFilterParsingException'); }
    keys = src.filter(k => { try { return f(P.adObject(L, k, true)); } catch (e) { if (/^prop:/.test(e.message)) return false; throw e; } });
  } else if (a.ldapfilter != null) {
    const m = /\(?([\w-]+)=([^)]*)\)?/.exec(String(a.ldapfilter));
    keys = src.filter(k => { const o = P.adObject(L, k, true); return m && compare(getProp(o, m[1]), '-like', m[2]); });
  } else fail('Cannot process command because of one or more missing mandatory parameters: Filter.', 'ParameterBindingException');
  if (a.searchbase) keys = keys.filter(k => low(P.dn(L, k)).endsWith(low(String(a.searchbase))));
  return keys;
}
const changed = S => { S.L.dirty = (S.L.dirty || 0) + 1; };

/* ---------- Gestion de base ---------- */
def('Get-Help', 'Microsoft.PowerShell.Core', 'Name', 'Examples Full Detailed Online', 'Name', (S, a) => {
  const n = a.name;
  if (!n) return ['', 'TOPIC', '    PowerShell simulé — PAW-QL01 (aurora.local)', '', 'SHORT DESCRIPTION', '    Modules chargés : ActiveDirectory, GroupPolicy, LAPS, Microsoft.Graph.Identity.Governance,', '    Microsoft.Graph.Users, Microsoft.Graph.Authentication.', '', '    Get-Command -Module LAPS        liste les cmdlets d’un module', '    Get-Help Get-LapsADPassword     syntaxe et exemple d’une cmdlet', '    Invoke-Command -ComputerName SRV-BILLET01 -ScriptBlock { ... }   exécution à distance (WinRM)', '    Tab complète les cmdlets, les paramètres et les identités.', ''];
  const c = CMD[resolveName(String(n))];
  if (!c) fail(`Get-Help could not find ${n} in a help file in this session. To download updated help topics type: "Update-Help". To get help online, search for the help topic in the TechNet library at https:/go.microsoft.com/fwlink/?LinkID=107116.`, 'HelpNotFound');
  const syn = [c.name, ...c.params.map(p => `[-${p} <${p === 'Identity' ? 'String' : p === 'BodyParameter' ? 'IDictionary' : 'Object'}>]`), ...c.switches.map(s => `[-${s}]`), '[<CommonParameters>]'].join(' ');
  return ['', 'NAME', '    ' + c.name, '', 'MODULE', '    ' + c.mod, '', 'SYNTAX', '    ' + syn, '', ...(c.ex ? ['EXAMPLE', '    PS C:\\> ' + c.ex, ''] : []), 'REMARKS', '    Aide résumée du simulateur. La documentation complète est sur Microsoft Learn.', ''];
});
def('Get-Command', 'Microsoft.PowerShell.Core', 'Name Module Noun Verb', '', 'Name', (S, a) => {
  let list = Object.values(CMD);
  if (a.module) list = list.filter(c => compare(c.mod, '-like', a.module));
  if (a.name) list = list.filter(c => compare(c.name, '-like', a.name));
  if (a.noun) list = list.filter(c => compare(c.name.split('-')[1], '-like', a.noun));
  if (a.verb) list = list.filter(c => compare(c.name.split('-')[0], '-like', a.verb));
  if (!list.length && a.name && !/\*/.test(a.name)) fail(`The term '${a.name}' is not recognized as a name of a cmdlet, function, script file, or executable program.`, 'CommandNotFoundException');
  return list.sort((x, y) => x.name.localeCompare(y.name)).map(c => view({ CommandType: /\.exe$/.test(c.name) ? 'Application' : 'Cmdlet', Name: c.name, Version: c.mod.startsWith('Microsoft.Graph') ? '2.30.0' : c.mod === 'LAPS' ? '1.0.0.0' : '1.0.1.0', Source: c.mod }, ['CommandType', 'Name', 'Version', 'Source']));
}, 'Get-Command -Module LAPS');
def('Get-Module', 'Microsoft.PowerShell.Core', 'Name', 'ListAvailable', 'Name', () => uniq(Object.values(CMD).map(c => c.mod)).filter(m => !/^(Microsoft\.PowerShell|Système)/.test(m) && m !== 'Applications').map(m => view({ ModuleType: m.startsWith('Microsoft.Graph') ? 'Script' : 'Manifest', Version: m.startsWith('Microsoft.Graph') ? '2.30.0' : '1.0.1.0', Name: m, ExportedCommands: '{' + Object.values(CMD).filter(c => c.mod === m).slice(0, 4).map(c => c.name).join(', ') + '…}' }, ['ModuleType', 'Version', 'Name', 'ExportedCommands'])));
def('Import-Module', 'Microsoft.PowerShell.Core', 'Name', 'Force', 'Name', (S, a) => {
  if (!uniq(Object.values(CMD).map(c => low(c.mod))).includes(low(a.name))) fail(`The specified module '${a.name}' was not loaded because no valid module file was found in any module directory.`, 'FileNotFoundException');
  return [];
});
def('Clear-Host', 'Microsoft.PowerShell.Core', '', '', '', () => ({ clear: true }));
def('Get-Date', 'Microsoft.PowerShell.Utility', 'Format', 'UFormat', '', (S) => [P.frLong(S.L.now)]);
def('Write-Output', 'Microsoft.PowerShell.Utility', 'InputObject', '', 'InputObject', (S, a) => arr(a.inputobject));
def('Write-Host', 'Microsoft.PowerShell.Utility', 'Object ForegroundColor', 'NoNewline', 'Object', (S, a) => [arr(a.object).map(fmtScalar).join(' ')]);
def('Get-Location', 'Microsoft.PowerShell.Management', '', '', '', S => [view({ Path: S.cwd }, ['Path'])]);
def('Get-History', 'Microsoft.PowerShell.Core', 'Count', '', 'Count', S => S.hist.map((c, i) => view({ Id: i + 1, CommandLine: c }, ['Id', 'CommandLine'])));
function winPath(S, p) {
  let s = String(p || '.').replace(/\//g, '\\');
  if (s === '~') s = 'C:\\Users\\adm-ql01';
  if (/^~\\/.test(s)) s = 'C:\\Users\\adm-ql01' + s.slice(1);
  if (!/^[A-Za-z]:/.test(s)) s = S.cwd.replace(/\\$/, '') + '\\' + s;
  const parts = [];
  for (const x of s.split('\\')) { if (x === '..') { if (parts.length > 1) parts.pop(); } else if (x && x !== '.') parts.push(x); }
  return parts.length === 1 ? parts[0].toUpperCase() + '\\' : parts[0].toUpperCase() + '\\' + parts.slice(1).join('\\');
}
const WINDIRS = ['C:\\', 'C:\\Users', 'C:\\Users\\adm-ql01', 'C:\\Users\\adm-ql01\\Documents', 'C:\\PAM', 'C:\\Windows', 'C:\\Windows\\System32', 'C:\\Temp'];
const winDirs = L => uniq(WINDIRS.concat(L.win.dirs || []));
def('Set-Location', 'Microsoft.PowerShell.Management', 'Path', '', 'Path', (S, a) => {
  const p = winPath(S, a.path || '~');
  if (!winDirs(S.L).some(d => same(d, p))) fail(`Cannot find path '${p}' because it does not exist.`, 'ItemNotFoundException');
  S.cwd = winDirs(S.L).find(d => same(d, p)); return [];
});
def('Get-ChildItem', 'Microsoft.PowerShell.Management', 'Path Filter', 'Recurse Force', 'Path', (S, a) => {
  const L = S.L, d = winPath(S, a.path || '.');
  if (!winDirs(L).some(x => same(x, d))) fail(`Cannot find path '${d}' because it does not exist.`, 'ItemNotFoundException');
  const pre = low(d.replace(/\\$/, '') + '\\');
  const dirs = winDirs(L).filter(x => low(x).startsWith(pre) && !x.slice(pre.length).includes('\\') && x.length > pre.length).map(x => ({ Mode: 'd----', LastWriteTime: P.frShort(L.start - DAY), Length: '', Name: x.slice(pre.length) }));
  const files = Object.keys(L.win.files).filter(f => low(f).startsWith(pre) && !f.slice(pre.length).includes('\\')).map(f => ({ Mode: '-a---', LastWriteTime: P.frShort(L.now), Length: L.win.files[f].length, Name: f.slice(pre.length) }));
  const rows = dirs.concat(files).filter(r => !a.filter || compare(r.Name, '-like', a.filter)).map(r => view(r, ['Mode', 'LastWriteTime', 'Length', 'Name']));
  return rows.length ? ['', '    Directory: ' + d, ...render(rows)] : [];
});
def('New-Item', 'Microsoft.PowerShell.Management', 'Path ItemType Name Value', 'Force', 'Path', (S, a) => {
  const p = winPath(S, a.name ? (a.path || '.') + '\\' + a.name : a.path);
  if (same(a.itemtype, 'Directory') || S.curCmdRaw === 'mkdir' || S.curCmdRaw === 'md') { if (winDirs(S.L).some(x => same(x, p))) { if (!a.force) fail(`An item with the specified name ${p} already exists.`, 'IOException'); } else (S.L.win.dirs = S.L.win.dirs || []).push(p); return ['', '    Directory: ' + p.replace(/\\[^\\]+$/, ''), ...render([view({ Mode: 'd----', LastWriteTime: P.frShort(S.L.now), Length: '', Name: p.split('\\').pop() }, ['Mode', 'LastWriteTime', 'Length', 'Name'])])]; }
  S.L.win.files[p] = String(a.value || ''); return [];
});
def('Remove-Item', 'Microsoft.PowerShell.Management', 'Path', 'Force Recurse', 'Path', (S, a) => {
  const p = winPath(S, a.path); const k = Object.keys(S.L.win.files).find(f => same(f, p));
  if (!k) fail(`Cannot find path '${p}' because it does not exist.`, 'ItemNotFoundException');
  delete S.L.win.files[k]; return [];
});
def('Test-Path', 'Microsoft.PowerShell.Management', 'Path', '', 'Path', (S, a) => { const p = winPath(S, a.path); return [Object.keys(S.L.win.files).some(f => same(f, p)) || winDirs(S.L).some(d => same(d, p))]; });
def('Get-Content', 'Microsoft.PowerShell.Management', 'Path', 'Raw', 'Path', (S, a) => {
  const p = winPath(S, a.path); const k = Object.keys(S.L.win.files).find(f => same(f, p));
  if (!k) fail(`Cannot find path '${p}' because it does not exist.`, 'ItemNotFoundException');
  return S.L.win.files[k].replace(/\r/g, '').replace(/\n$/, '').split('\n');
});
def('Set-Content', 'Microsoft.PowerShell.Management', 'Path Value', '', 'Path Value', (S, a, input) => { S.L.win.files[winPath(S, a.path)] = [].concat(a.value != null ? arr(a.value) : input || []).map(fmtScalar).join('\r\n') + '\r\n'; return []; });
def('Out-File', 'Microsoft.PowerShell.Utility', 'FilePath Encoding', 'Append NoClobber', 'FilePath', (S, a, input) => {
  const p = winPath(S, a.filepath);
  const dir = p.replace(/\\[^\\]+$/, '');
  if (!winDirs(S.L).some(d => same(d, dir))) fail(`Could not find a part of the path '${p}'.`, 'DirectoryNotFoundException');
  const txt = render(input || []).join('\r\n') + '\r\n';
  S.L.win.files[p] = (a.append ? S.L.win.files[p] || '' : '') + txt; return [];
});
def('Export-Csv', 'Microsoft.PowerShell.Utility', 'Path Encoding Delimiter', 'NoTypeInformation Append Force UseQuotes', 'Path', (S, a, input) => {
  const p = winPath(S, a.path);
  const dir = p.replace(/\\[^\\]+$/, '');
  if (!winDirs(S.L).some(d => same(d, dir))) fail(`Could not find a part of the path '${p}'.`, 'DirectoryNotFoundException');
  const rows = (input || []).filter(o => o && typeof o === 'object');
  if (!rows.length) { S.L.win.files[p] = ''; return []; }
  const cols = Object.keys(rows[0]);
  const q = v => '"' + fmtCell(v).replace(/"/g, '""') + '"';
  const sep = a.delimiter || ',';
  S.L.win.files[p] = [cols.map(q).join(sep), ...rows.map(r => cols.map(c => q(r[c])).join(sep))].join('\r\n') + '\r\n';
  S.L.win.csv = S.L.win.csv || {};
  S.L.win.csv[low(p)] = { t: S.L.now, rows: rows.map(r => Object.assign({}, r)) };
  P.log(S.L, 'export', { path: p, n: rows.length });
  return [];
});
def('Import-Csv', 'Microsoft.PowerShell.Utility', 'Path Delimiter', '', 'Path', (S, a) => {
  const p = winPath(S, a.path); const k = Object.keys(S.L.win.files).find(f => same(f, p));
  if (!k) fail(`Could not find file '${p}'.`, 'FileNotFoundException');
  const lines = S.L.win.files[k].replace(/\r/g, '').trim().split('\n');
  const split = l => (l.match(/"([^"]|"")*"|[^,]+/g) || []).map(x => x.replace(/^"|"$/g, '').replace(/""/g, '"'));
  const head = split(lines[0]);
  return lines.slice(1).map(l => { const v = split(l); const o = {}; head.forEach((h, i) => { o[h] = v[i] || ''; }); return o; });
});
def('Where-Object', 'Microsoft.PowerShell.Core', 'FilterScript Property Value', 'EQ NE GT LT GE LE Like NotLike Match Contains', 'FilterScript Value', (S, a, input, items) => {
  if (a.filterscript && a.filterscript.sb != null) return (input || []).filter(o => { S.vars._ = o; return truthy(evalExpr(S, a.filterscript.sb)); });
  /* Syntaxe simplifiée : Where-Object Prop -eq Valeur */
  const prop = a.property || (typeof a.filterscript === 'string' ? a.filterscript : null);
  const opKey = ['eq', 'ne', 'gt', 'lt', 'ge', 'le', 'like', 'notlike', 'match', 'contains'].find(k => a[k] !== undefined);
  if (!prop) fail('Cannot bind parameter \'FilterScript\'.', 'ParameterBindingException');
  return (input || []).filter(o => opKey ? truthy(compare(getProp(o, prop), '-' + opKey, a[opKey] === true ? a.value : a[opKey])) : truthy(getProp(o, prop)));
});
def('ForEach-Object', 'Microsoft.PowerShell.Core', 'Process MemberName', '', 'Process', (S, a, input) => {
  const out = [];
  for (const o of input || []) {
    S.vars._ = o;
    if (a.process && a.process.sb != null) { for (const st of splitTop(a.process.sb, [';', '\n'])) if (st.trim()) out.push(...[].concat(runStatement(S, st.trim()) || [])); }
    else if (a.process || a.membername) out.push(getProp(o, a.process || a.membername));
  }
  return out;
});
def('Select-Object', 'Microsoft.PowerShell.Utility', 'Property ExpandProperty First Last Skip', 'Unique', 'Property', (S, a, input) => {
  let list = (input || []).slice();
  if (a.skip) list = list.slice(Number(a.skip));
  if (a.first != null) list = list.slice(0, Number(a.first));
  if (a.last != null) list = list.slice(-Number(a.last));
  if (a.expandproperty) return list.flatMap(o => [].concat(getProp(o, a.expandproperty) ?? []));
  if (a.property) {
    const props = arr(a.property);
    if (props.includes('*')) return list;
    list = list.map(o => {
      const r = {};
      for (const p of props) {
        if (p && typeof p === 'object' && HT.has(p)) { const n = getProp(p, 'Name') || getProp(p, 'Label') || getProp(p, 'N') || getProp(p, 'L'); const e = getProp(p, 'Expression') || getProp(p, 'E'); S.vars._ = o; r[n] = e && e.sb != null ? unwrap(runPipeline(S, e.sb)) : null; continue; }
        const k = o && typeof o === 'object' ? Object.keys(o).find(x => same(x, p)) : undefined;
        r[p] = k !== undefined ? o[k] : null;
      }
      return r;
    });
  }
  if (a.unique) list = list.filter((o, i) => list.findIndex(x => JSON.stringify(x) === JSON.stringify(o)) === i);
  return list;
});
def('Sort-Object', 'Microsoft.PowerShell.Utility', 'Property', 'Descending Unique', 'Property', (S, a, input) => {
  const p = a.property;
  const key = o => (p ? getProp(o, p) : o);
  const list = (input || []).slice().sort((x, y) => { const u = key(x), v = key(y); return typeof u === 'number' && typeof v === 'number' ? u - v : String(fmtScalar(u)).localeCompare(String(fmtScalar(v)), 'fr'); });
  return a.descending ? list.reverse() : list;
});
def('Measure-Object', 'Microsoft.PowerShell.Utility', 'Property', 'Sum Average Maximum Minimum', 'Property', (S, a, input) => [view({ Count: (input || []).length, Average: null, Sum: null, Maximum: null, Minimum: null, Property: a.property || null }, 'list')]);
def('Group-Object', 'Microsoft.PowerShell.Utility', 'Property', 'NoElement', 'Property', (S, a, input) => {
  const m = new Map();
  for (const o of input || []) { const k = fmtCell(getProp(o, a.property)); if (!m.has(k)) m.set(k, []); m.get(k).push(o); }
  return [...m].map(([Name, g]) => view({ Count: g.length, Name, Group: '{' + g.map(x => fmtCell(x.Name || x.SamAccountName || x)).join(', ') + '}' }, ['Count', 'Name', 'Group']));
});
def('Format-Table', 'Microsoft.PowerShell.Utility', 'Property', 'AutoSize Wrap HideTableHeaders', 'Property', (S, a, input) => {
  const objs = (input || []).filter(o => o && typeof o === 'object');
  const cols = a.property ? arr(a.property).map(p => (objs[0] && Object.keys(objs[0]).find(k => same(k, p))) || p) : uniq(objs.flatMap(o => Object.keys(o)));
  return fmtTable(objs, cols);
});
def('Format-List', 'Microsoft.PowerShell.Utility', 'Property', '', 'Property', (S, a, input) => {
  const objs = (input || []).filter(o => o && typeof o === 'object');
  if (!a.property || arr(a.property).includes('*')) return fmtList(objs);
  return fmtList(objs.map(o => { const r = {}; arr(a.property).forEach(p => { const k = Object.keys(o).find(x => same(x, p)); r[k || p] = k ? o[k] : null; }); return r; }));
});
def('Out-Null', 'Microsoft.PowerShell.Core', 'InputObject', '', '', () => []);
def('Out-String', 'Microsoft.PowerShell.Utility', '', 'Stream', '', (S, a, input) => [render(input || []).join('\n')]);
def('ConvertTo-Json', 'Microsoft.PowerShell.Utility', 'Depth', 'Compress', '', (S, a, input) => [JSON.stringify(unwrap(input || []), null, a.compress ? 0 : 2).split('\n').map(l => l.replace(/^( +)/, s => s.replace(/  /g, '  '))).join('\n')]);
def('hostname.exe', 'Applications', '', '', '', S => [S.remote || 'PAW-QL01']);
def('whoami.exe', 'Applications', '', 'groups priv', '', (S, a) => {
  if (S.remote) return ['nt authority\\system'];
  if (!a.groups) return ['aurora\\adm-ql01'];
  const gs = [...P.memberOf(S.L, 'u:adm-ql01')];
  return ['', 'GROUP INFORMATION', '-----------------', '', ...fmtTable(gs.map(g => ({ 'Group Name': 'AURORA\\' + g, Type: 'Group', SID: S.L.ad.groups[g].sid, Attributes: 'Mandatory group, Enabled by default, Enabled group' })), ['Group Name', 'Type', 'SID', 'Attributes']).slice(1)];
});

/* ---------- ActiveDirectory ---------- */
def('Get-ADDomain', 'ActiveDirectory', 'Identity Server', '', 'Identity', S => [{
  AllowedDNSSuffixes: '{}', ComputersContainer: 'CN=Computers,' + P.DOM, DistinguishedName: P.DOM, DNSRoot: 'aurora.local', DomainControllersContainer: P.OU.dc,
  DomainMode: 'Windows' + S.L.ad.dfl + 'Domain', DomainSID: P.SIDBASE.slice(0, -1), Forest: 'aurora.local', InfrastructureMaster: 'SRV-AD01.aurora.local',
  NetBIOSName: 'AURORA', PDCEmulator: 'SRV-AD01.aurora.local', ReplicaDirectoryServers: '{SRV-AD01.aurora.local, SRV-AD02.aurora.local}', RIDMaster: 'SRV-AD01.aurora.local', UsersContainer: P.OU.users,
}], 'Get-ADDomain | Select-Object DomainMode,PDCEmulator');
def('Get-ADUser', 'ActiveDirectory', 'Identity Filter LDAPFilter Properties SearchBase SearchScope ResultSetSize Server', '', 'Identity', (S, a) => adQuery(S, a, 'user').map(k => userProps(S.L, k, a.properties)), 'Get-ADUser -Filter \'adminCount -eq 1\' -Properties adminCount,LastLogonDate');
def('Get-ADComputer', 'ActiveDirectory', 'Identity Filter LDAPFilter Properties SearchBase SearchScope Server', '', 'Identity', (S, a) => adQuery(S, a, 'computer').map(k => userProps(S.L, k, a.properties)), 'Get-ADComputer -Filter * -SearchBase "OU=Serveurs,DC=aurora,DC=local"');
def('Get-ADGroup', 'ActiveDirectory', 'Identity Filter LDAPFilter Properties SearchBase Server', '', 'Identity', (S, a) => adQuery(S, a, 'group').map(k => { const o = P.adObject(S.L, k); const r = { DistinguishedName: o.DistinguishedName, GroupCategory: o.GroupCategory, GroupScope: o.GroupScope, Name: o.Name, ObjectClass: 'group', ObjectGUID: o.ObjectGUID, SamAccountName: o.SamAccountName, SID: o.SID }; if (a.properties) arr(a.properties).forEach(p => { const kk = Object.keys(o).find(x => same(x, p)); if (kk) r[kk] = o[kk]; }); return r; }), 'Get-ADGroup -Filter \'adminCount -eq 1\'');
def('Get-ADGroupMember', 'ActiveDirectory', 'Identity Server', 'Recursive', 'Identity', (S, a) => {
  const f = findAD(S, a.identity, ['group']);
  const keys = a.recursive ? P.members(S.L, f.o.name, true) : f.o.members;
  return keys.map(k => view(P.memberRow(S.L, k), 'list'));
}, 'Get-ADGroupMember -Identity "Domain Admins" -Recursive');
def('Get-ADPrincipalGroupMembership', 'ActiveDirectory', 'Identity Server', '', 'Identity', (S, a) => {
  const f = findAD(S, a.identity);
  return Object.values(S.L.ad.groups).filter(g => g.members.includes(f.key)).map(g => ({ distinguishedName: P.dn(S.L, 'g:' + g.name), GroupCategory: 'Security', GroupScope: g.scope, name: g.name, objectClass: 'group', objectGUID: P.guid('g' + g.name), SamAccountName: g.name, SID: g.sid }));
});
def('Search-ADAccount', 'ActiveDirectory', 'TimeSpan DateTime SearchBase', 'AccountInactive AccountDisabled AccountExpired PasswordNeverExpires PasswordExpired LockedOut UsersOnly ComputersOnly', '', (S, a) => {
  const L = S.L;
  if (!a.accountinactive && !a.accountdisabled && !a.passwordneverexpires && !a.accountexpired && !a.lockedout && !a.passwordexpired) fail('Parameter set cannot be resolved using the specified named parameters.', 'ParameterBindingException');
  let days = 15;
  if (a.timespan != null) { const m = /^(\d+)(?:\.(\d\d):(\d\d):(\d\d))?$/.exec(String(a.timespan)); if (!m) fail(`Cannot bind parameter 'TimeSpan'. Cannot convert value "${a.timespan}" to type "System.TimeSpan".`, 'ParameterBindingException'); days = Number(m[1]); }
  let users = a.computersonly ? [] : Object.values(L.ad.users).filter(u => u.sam !== 'krbtgt' || a.accountdisabled);
  users = users.filter(u => (!a.accountinactive || u.logon == null || -u.logon > days * DAY) && (!a.accountdisabled || !u.enabled) && (!a.passwordneverexpires || u.pne) && (!a.accountinactive || u.sam !== 'krbtgt'));
  if (a.searchbase) users = users.filter(u => low(P.dn(L, 'u:' + u.sam)).endsWith(low(a.searchbase)));
  return users.map(u => ({ AccountExpirationDate: null, DistinguishedName: P.dn(L, 'u:' + u.sam), Enabled: u.enabled, LastLogonDate: u.logon == null ? null : P.fr(u.logon), LockedOut: false, Name: u.name, ObjectClass: 'user', ObjectGUID: P.guid('u' + u.sam), PasswordExpired: false, PasswordNeverExpires: u.pne, SamAccountName: u.sam, SID: P.SIDBASE + u.rid, UserPrincipalName: u.sam + '@aurora.local' }));
}, 'Search-ADAccount -AccountInactive -TimeSpan 90.00:00:00 -UsersOnly');
function memberKeys(S, members) {
  return arr(members).map(m => (m && typeof m === 'object' ? m.DistinguishedName || m.distinguishedName || m.SamAccountName : m)).map(m => findAD(S, m).key);
}
def('Add-ADGroupMember', 'ActiveDirectory', 'Identity Members Server', 'PassThru', 'Identity Members', (S, a) => {
  const g = findAD(S, a.identity, ['group']);
  if (a.members == null) fail('Cannot process command because of one or more missing mandatory parameters: Members.', 'ParameterBindingException');
  const keys = memberKeys(S, a.members);
  if (a.whatif) return [`What if: Performing the operation "Set" on target "${P.dn(S.L, g.key)}".`];
  for (const k of keys) {
    if (g.o.members.includes(k)) fail('The specified account name is already a member of the group', 'ADException');
    if (k === g.key) fail('The group cannot be a member of itself.', 'ADException');
  }
  keys.forEach(k => P.addMember(S.L, g.o.name, k)); changed(S);
  P.log(S.L, 'ad-add', { group: g.o.name, members: keys });
  return a.passthru ? [P.adObject(S.L, g.key)] : [];
}, 'Add-ADGroupMember -Identity "Protected Users" -Members adm-ql01,adm-sb01');
def('Remove-ADGroupMember', 'ActiveDirectory', 'Identity Members Server', 'PassThru', 'Identity Members', (S, a) => {
  const g = findAD(S, a.identity, ['group']);
  if (a.members == null) fail('Cannot process command because of one or more missing mandatory parameters: Members.', 'ParameterBindingException');
  const keys = memberKeys(S, a.members);
  return confirm(S, a, P.dn(S.L, g.key), 'Set', () => {
    for (const k of keys) if (!g.o.members.includes(k)) fail('The specified account name is not a member of the group', 'ADException');
    keys.forEach(k => P.removeMember(S.L, g.o.name, k)); changed(S);
    P.log(S.L, 'ad-remove', { group: g.o.name, members: keys });
    return [];
  });
}, 'Remove-ADGroupMember -Identity "Domain Admins" -Members adm-ff01 -Confirm:$false');
function setEnabled(S, a, input, on) {
  const objs = identities(S, a, input);
  if (a.whatif) return objs.map(f => `What if: Performing the operation "Set" on target "${P.dn(S.L, f.key)}".`);
  for (const f of objs) { if (f.type === 'group') fail(`Cannot find an object with identity: '${f.o.name}' under: '${P.DOM}'.`, 'ADIdentityNotFoundException'); f.o.enabled = on; P.log(S.L, on ? 'ad-enable' : 'ad-disable', { who: f.key }); }
  changed(S); return [];
}
def('Disable-ADAccount', 'ActiveDirectory', 'Identity Server', 'PassThru', 'Identity', (S, a, input) => setEnabled(S, a, input, false), 'Disable-ADAccount -Identity adm-ff01');
def('Enable-ADAccount', 'ActiveDirectory', 'Identity Server', 'PassThru', 'Identity', (S, a, input) => setEnabled(S, a, input, true));
function spnEdit(S, f, val) {
  const L = S.L, list = f.o.spn;
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    const add = [].concat(getProp(val, 'Add') ?? []), rem = [].concat(getProp(val, 'Remove') ?? []), rep = getProp(val, 'Replace');
    for (const s of rem.map(String)) { const i = list.findIndex(x => same(x, s)); if (i >= 0) list.splice(i, 1); }
    if (rep != null) list.splice(0, list.length);
    for (const s of add.concat(rep != null ? [].concat(rep) : []).map(String)) {
      const owners = P.spnOwners(L, s).filter(k => k !== f.key);
      if (owners.length) fail('The operation failed because SPN value provided for addition/modification is not unique forest-wide', 'ADException');
      if (!list.some(x => same(x, s))) list.push(s);
    }
  } else { list.splice(0, list.length, ...arr(val).map(String)); }
  P.log(L, 'ad-spn', { who: f.key, spn: list.join(',') });
}
def('Set-ADUser', 'ActiveDirectory', 'Identity Clear Replace Add Remove Description Enabled AccountNotDelegated PasswordNeverExpires ServicePrincipalNames KerberosEncryptionType Server', 'PassThru', 'Identity', (S, a, input) => {
  const objs = identities(S, a, input, ['user']);
  if (a.whatif) return objs.map(f => `What if: Performing the operation "Set" on target "${P.dn(S.L, f.key)}".`);
  for (const f of objs) {
    const u = f.o;
    for (const c of arr(a.clear)) { if (same(c, 'adminCount')) u.adminCount = 0; else if (same(c, 'servicePrincipalName')) u.spn = []; else if (same(c, 'description')) u.desc = ''; }
    if (a.replace && typeof a.replace === 'object') for (const [k, v] of Object.entries(a.replace)) { if (same(k, 'adminCount')) u.adminCount = Number(v) ? 1 : 0; if (same(k, 'description')) u.desc = String(v); }
    if (a.description != null) u.desc = String(a.description);
    if (a.enabled != null) u.enabled = boolArg(a.enabled);
    if (a.accountnotdelegated != null) u.notDeleg = boolArg(a.accountnotdelegated);
    if (a.passwordneverexpires != null) u.pne = boolArg(a.passwordneverexpires);
    if (a.serviceprincipalnames != null) spnEdit(S, f, a.serviceprincipalnames);
    if (a.kerberosencryptiontype != null) u.enc = arr(a.kerberosencryptiontype).map(x => same(x, 'AES256') ? 'AES256_HMAC_SHA1' : same(x, 'AES128') ? 'AES128_HMAC_SHA1' : 'RC4_HMAC_MD5').join(', ');
    P.log(S.L, 'ad-set', { who: f.key });
  }
  changed(S);
  return a.passthru ? objs.map(f => P.adObject(S.L, f.key, false)) : [];
}, 'Set-ADUser -Identity thomas -Clear adminCount');
def('Set-ADAccountControl', 'ActiveDirectory', 'Identity AccountNotDelegated PasswordNeverExpires Enabled TrustedForDelegation Server', 'PassThru', 'Identity', (S, a, input) => {
  for (const f of identities(S, a, input)) { if (a.accountnotdelegated != null) f.o.notDeleg = boolArg(a.accountnotdelegated); if (a.passwordneverexpires != null) f.o.pne = boolArg(a.passwordneverexpires); if (a.enabled != null) f.o.enabled = boolArg(a.enabled); }
  changed(S); return [];
});
def('New-ADGroup', 'ActiveDirectory', 'Name SamAccountName GroupScope GroupCategory Path Description Server', 'PassThru', 'Name', (S, a) => {
  const L = S.L, n = String(a.name || '');
  if (!n) fail('Cannot process command because of one or more missing mandatory parameters: Name.', 'ParameterBindingException');
  if (!a.groupscope) fail('Cannot process command because of one or more missing mandatory parameters: GroupScope.', 'ParameterBindingException');
  if (L.ad.groups[n] || P.find(L, n)) fail('The specified group already exists', 'ADException');
  const path = a.path || P.OU.users;
  if (!P.OUS.concat(P.OU.users).some(o => same(o, path))) fail(`Directory object not found`, 'ADIdentityNotFoundException');
  L.ad.groups[n] = { name: n, ou: P.OUS.concat(P.OU.users).find(o => same(o, path)), sid: P.SIDBASE + (3000 + Object.keys(L.ad.groups).length), scope: String(a.groupscope).replace(/^./, c => c.toUpperCase()), members: [], desc: a.description || '', category: a.groupcategory || 'Security' };
  P.log(L, 'ad-newgroup', { name: n }); changed(S);
  return a.passthru ? [P.adObject(L, 'g:' + n)] : [];
}, 'New-ADGroup -Name gMSA-Billet-Hotes -GroupScope Global -GroupCategory Security -Path "OU=Groupes,DC=aurora,DC=local"');
def('dsacls.exe', 'Applications', '', '', '', (S, a, input, raw) => {
  const L = S.L, args = raw.map(x => fmtScalar(x));
  const obj = args.find(x => !x.startsWith('/'));
  if (!obj) return ['Displays or modifies permissions (ACLS) of an Active Directory Domain Services (AD DS) Object', '', 'DSACLS object [/I:TSP] [/N] [/P:YN] [/G <group/user>:<perms> [...]]', '      [/R <group/user> [...]] [/D <group/user>:<perms> [...]] [/S] [/T] [/A]', '', '  /P:Y|N  Marks the object as protected (Y:YES) or not (N:NO).', '         If the /P option is missing, the current protection flag is maintained.'];
  const f = P.find(L, obj);
  if (!f || !/=/.test(obj)) return ['Error opening object: No such object on the server.', '', 'The command failed to complete successfully.'];
  const p = args.find(x => /^\/P:[YN]$/i.test(x));
  if (p) { f.o.aclProt = /Y$/i.test(p); P.log(L, 'dsacls', { who: f.key, prot: f.o.aclProt }); changed(S); }
  const prot = f.type === 'user' ? f.o.aclProt : false;
  return ['Owner: AURORA\\Domain Admins', 'Group: AURORA\\Domain Admins', '', 'Access list:', ...(prot ? ['{This object is protected from inheriting permissions from the parent}', ''] : []),
    'Allow AURORA\\Domain Admins          FULL CONTROL', 'Allow BUILTIN\\Administrators        SPECIAL ACCESS', 'Allow NT AUTHORITY\\SYSTEM           FULL CONTROL',
    ...(prot ? ['Allow AURORA\\Enterprise Admins      FULL CONTROL'] : ['Allow AURORA\\Ops-T2                 SPECIAL ACCESS   <Inherited from parent>', 'Allow AURORA\\Support-N2             Reset Password   <Inherited from parent>']),
    'Allow NT AUTHORITY\\SELF             SPECIAL ACCESS', '', 'The command completed successfully'];
}, 'dsacls "CN=Thomas Morel,OU=Commerce,OU=Personnel,DC=aurora,DC=local" /P:N');

/* ---------- GroupPolicy ---------- */
const gpoObj = (L, g) => view({ DisplayName: g.name, DomainName: 'aurora.local', Owner: 'AURORA\\Domain Admins', Id: g.id.toLowerCase(), GpoStatus: g.disabled ? 'AllSettingsDisabled' : 'AllSettingsEnabled', Description: g.comment || '', CreationTime: P.fr(g.created), ModificationTime: P.fr(g.modified), UserVersion: 'AD Version: 0, SysVol Version: 0', ComputerVersion: `AD Version: ${Object.keys(g.values).length}, SysVol Version: ${Object.keys(g.values).length}`, WmiFilter: '' }, 'list');
function gpo(S, name) { const g = P.gpoFind(S.L, name); if (!g) fail(`The GPO "${name}" was not found in the aurora.local domain.`, 'ArgumentException'); return g; }
def('Get-GPO', 'GroupPolicy', 'Name Guid Domain', 'All', 'Name', (S, a) => (a.all ? Object.values(S.L.gpo) : [gpo(S, a.name || a.guid)]).map(g => gpoObj(S.L, g)), 'Get-GPO -Name LAPS-Postes');
def('New-GPO', 'GroupPolicy', 'Name Comment Domain', '', 'Name', (S, a) => {
  const n = String(a.name || '');
  if (P.gpoFind(S.L, n)) fail(`A GPO with the name "${n}" already exists in the aurora.local domain.`, 'ArgumentException');
  S.L.gpo[n] = { name: n, id: P.guid('gpo' + n).toUpperCase(), links: [], values: {}, comment: a.comment || '', created: S.L.now, modified: S.L.now };
  P.log(S.L, 'gpo-new', { name: n }); changed(S);
  return [gpoObj(S.L, S.L.gpo[n])];
}, 'New-GPO -Name LAPS-Serveurs -Comment "Windows LAPS - serveurs membres"');
const OUfind = (L, t) => [P.DOM].concat(P.OUS).find(o => same(o, String(t || '').trim()));
def('New-GPLink', 'GroupPolicy', 'Name Guid Target LinkEnabled Enforced Order', '', 'Name Target', (S, a) => {
  const g = gpo(S, a.name || a.guid), t = OUfind(S.L, a.target);
  if (!t) fail(`The "${a.target}" container was not found in the aurora.local domain.`, 'ArgumentException');
  if (g.links.some(l => same(l, t))) fail(`The GPO named "${g.name}" is already linked to a Scope of Management with Path "${t}".`, 'ArgumentException');
  if (same(a.linkenabled, 'No')) fail('Link disabled: the GPO will not apply.', 'ArgumentException');
  g.links.push(t); g.modified = S.L.now; P.log(S.L, 'gpo-link', { name: g.name, target: t }); changed(S);
  return [view({ GpoId: g.id.toLowerCase(), DisplayName: g.name, Enabled: true, Enforced: same(a.enforced, 'Yes'), Target: t, Order: Object.values(S.L.gpo).filter(x => x.links.some(l => same(l, t))).length }, 'list')];
}, 'New-GPLink -Name LAPS-Serveurs -Target "OU=Serveurs,DC=aurora,DC=local"');
def('Remove-GPLink', 'GroupPolicy', 'Name Guid Target', '', 'Name Target', (S, a) => {
  const g = gpo(S, a.name || a.guid), t = OUfind(S.L, a.target);
  if (!t || !g.links.some(l => same(l, t))) fail(`The GPO named "${g.name}" is not linked to a Scope of Management with Path "${a.target}".`, 'ArgumentException');
  return confirm(S, a, g.name, 'Remove-GPLink', () => { g.links = g.links.filter(l => !same(l, t)); changed(S); return []; });
});
const REGTYPES = ['String', 'ExpandString', 'Binary', 'DWord', 'MultiString', 'QWord'];
def('Set-GPRegistryValue', 'GroupPolicy', 'Name Guid Key ValueName Type Value Domain', '', 'Name', (S, a) => {
  const g = gpo(S, a.name || a.guid);
  const key = String(a.key || '');
  if (!/^HK(LM|CU)\\/i.test(key)) fail(`The key "${key}" is not valid. Specify a key that starts with HKLM\\ or HKCU\\.`, 'ArgumentException');
  if (a.valuename == null) fail('Cannot process command because of one or more missing mandatory parameters: ValueName.', 'ParameterBindingException');
  const type = REGTYPES.find(t => same(t, a.type));
  if (!type) fail(`Cannot bind parameter 'Type'. Cannot convert value "${a.type}" to type "Microsoft.Win32.RegistryValueKind". Error: "Unable to match the identifier name ${a.type} to a valid enumerator name. Specify one of the following enumerator names and try again:\nUnknown, String, ExpandString, Binary, DWord, MultiString, QWord, None"`, 'ParameterBindingException');
  let v = a.value;
  if (type === 'DWord' || type === 'QWord') { if (isNaN(Number(v))) fail(`Cannot convert value "${v}" to type "System.Int32".`, 'InvalidArgument'); v = Number(v); }
  else v = String(v);
  const k = key.replace(/\\+$/, '') + '\\' + a.valuename;
  const existing = Object.keys(g.values).find(x => same(x, k));
  if (existing) delete g.values[existing];
  g.values[k] = { type, value: v }; g.modified = S.L.now;
  P.log(S.L, 'gpo-reg', { name: g.name, key: k, value: v }); changed(S);
  return [gpoObj(S.L, g)];
}, 'Set-GPRegistryValue -Name LAPS-Serveurs -Key "HKLM\\Software\\Microsoft\\Policies\\LAPS" -ValueName BackupDirectory -Type DWord -Value 2');
def('Get-GPRegistryValue', 'GroupPolicy', 'Name Guid Key ValueName', '', 'Name', (S, a) => {
  const g = gpo(S, a.name || a.guid);
  const key = String(a.key || '').replace(/\\+$/, '');
  const rows = Object.entries(g.values).filter(([k]) => low(k).startsWith(low(key) + '\\') && (!a.valuename || same(k.split('\\').pop(), a.valuename)));
  if (!rows.length) fail(`The following key or value was not found in the GPO "${g.name}": ${key}${a.valuename ? '\\' + a.valuename : ''}.`, 'ArgumentException');
  return rows.map(([k, v]) => view({ KeyPath: k.replace(/\\[^\\]+$/, '').replace(/^HK(LM|CU)\\/i, ''), FullKeyPath: k.replace(/\\[^\\]+$/, ''), Hive: /^HKLM/i.test(k) ? 'LocalMachine' : 'CurrentUser', ValueName: k.split('\\').pop(), Value: v.value, Type: v.type, PolicyState: 'Set', HasValue: true }, ['KeyPath', 'ValueName', 'Value', 'Type']));
}, 'Get-GPRegistryValue -Name LAPS-Postes -Key "HKLM\\Software\\Microsoft\\Policies\\LAPS"');
def('Remove-GPRegistryValue', 'GroupPolicy', 'Name Guid Key ValueName', '', 'Name', (S, a) => {
  const g = gpo(S, a.name || a.guid);
  const k = Object.keys(g.values).find(x => same(x, String(a.key).replace(/\\+$/, '') + '\\' + a.valuename));
  if (!k) fail(`The following key or value was not found in the GPO "${g.name}".`, 'ArgumentException');
  delete g.values[k]; changed(S); return [gpoObj(S.L, g)];
});
function processHost(L, name) {
  const c = L.ad.computers[name];
  P.lapsProcess(L, c.name);
}
def('Invoke-GPUpdate', 'GroupPolicy', 'Computer RandomDelayInMinutes Target', 'Force Boot LogOff', 'Computer', (S, a) => {
  const L = S.L, name = a.computer || S.remote || 'PAW-QL01';
  const c = L.ad.computers[Object.keys(L.ad.computers).find(n => same(n, name))];
  if (!c) fail(`Computer "${name}" is not reachable. Make sure that the computer is turned on and the firewall allows remote Group Policy update. (Exception from HRESULT: 0x800706BA)`, 'COMException');
  const delay = a.randomdelayinminutes == null ? 10 : Number(a.randomdelayinminutes);
  if (delay > 0) { (L.due = L.due || []).push({ t: L.now + 1 + (P.hash(c.name + L.now) % delay), host: c.name }); return []; }
  processHost(L, c.name); P.log(L, 'gpupdate', { host: c.name }); changed(S);
  return [];
}, 'Invoke-GPUpdate -Computer SRV-VENTE01 -Force -RandomDelayInMinutes 0');

/* ---------- Windows LAPS ---------- */
function ouTarget(S, id) {
  const L = S.L, s = String(id || '').trim();
  const dn = [P.DOM].concat(P.OUS).find(o => same(o, s) || same(o.split(',')[0].slice(3), s));
  if (!dn) fail(`Cannot find an object with identity: '${s}' under: '${P.DOM}'.`, 'ADIdentityNotFoundException');
  return dn;
}
const ouRow = dn => view({ Name: dn.split(',')[0].slice(3), DistinguishedName: dn }, ['Name', 'DistinguishedName']);
def('Update-LapsADSchema', 'LAPS', 'Domain Credential', 'Force', '', (S, a) => {
  if (a.whatif) return ['What if: Performing the operation "Extend schema" on target "CN=Schema,CN=Configuration,DC=aurora,DC=local".'];
  if (!P.inGroup(S.L, 'u:adm-ql01', 'Schema Admins')) fail('Insufficient access rights to perform the operation. The caller must be a member of Schema Admins.', 'UnauthorizedAccessException');
  const out = S.L.laps.schema && a.verbose ? ['VERBOSE: The \'msLAPS-PasswordExpirationTime\' schema attribute already exists', 'VERBOSE: The \'msLAPS-Password\' schema attribute already exists', 'VERBOSE: The \'msLAPS-EncryptedPassword\' schema attribute already exists', 'VERBOSE: The \'msLAPS-EncryptedPasswordHistory\' schema attribute already exists', 'VERBOSE: The \'msLAPS-EncryptedDSRMPassword\' schema attribute already exists', 'VERBOSE: The \'msLAPS-EncryptedDSRMPasswordHistory\' schema attribute already exists'] : [];
  S.L.laps.schema = true; return out;
}, 'Update-LapsADSchema -Verbose');
function lapsRight(S, a, map, kind) {
  const dn = ouTarget(S, a.identity);
  if (kind) {
    if (a.allowedprincipals == null) fail('Cannot process command because of one or more missing mandatory parameters: AllowedPrincipals.', 'ParameterBindingException');
    for (const p of arr(a.allowedprincipals)) { if (!P.find(S.L, p)) fail(`Could not resolve the identity '${p}'.`, 'IdentityNotMappedException'); }
    S.L.laps[map][dn] = uniq((S.L.laps[map][dn] || []).concat(arr(a.allowedprincipals).map(p => 'AURORA\\' + P.find(S.L, p).o.name.replace(/^AURORA\\/i, ''))));
  } else S.L.laps[map][dn] = true;
  P.log(S.L, 'laps-perm', { map, ou: dn }); changed(S);
  return [ouRow(dn)];
}
def('Set-LapsADComputerSelfPermission', 'LAPS', 'Identity Domain', '', 'Identity', (S, a) => lapsRight(S, a, 'self'), 'Set-LapsADComputerSelfPermission -Identity "OU=Serveurs,DC=aurora,DC=local"');
def('Set-LapsADReadPasswordPermission', 'LAPS', 'Identity AllowedPrincipals Domain', '', 'Identity', (S, a) => lapsRight(S, a, 'read', true), 'Set-LapsADReadPasswordPermission -Identity "OU=Serveurs,DC=aurora,DC=local" -AllowedPrincipals "AURORA\\LAPS-Serveurs-Lecture"');
def('Set-LapsADResetPasswordPermission', 'LAPS', 'Identity AllowedPrincipals Domain', '', 'Identity', (S, a) => lapsRight(S, a, 'reset', true), 'Set-LapsADResetPasswordPermission -Identity Serveurs -AllowedPrincipals "AURORA\\LAPS-Serveurs-Lecture"');
def('Find-LapsADExtendedRights', 'LAPS', 'Identity Domain', 'IncludeComputers', 'Identity', (S, a) => {
  const dn = ouTarget(S, a.identity);
  return [view({ ObjectDN: dn, ExtendedRightHolders: ['NT AUTHORITY\\SYSTEM', 'AURORA\\Domain Admins', ...(S.L.laps.read[dn] || [])] }, ['ObjectDN', 'ExtendedRightHolders'])];
}, 'Find-LapsADExtendedRights -Identity Serveurs');
def('Get-LapsADPassword', 'LAPS', 'Identity Domain DomainController', 'AsPlainText IncludeHistory DecryptionCredential', 'Identity', (S, a) => {
  const L = S.L;
  const out = [];
  for (const id of arr(a.identity)) {
    const f = findAD(S, id, ['computer']), c = f.o, lp = c.laps;
    const acc = P.lapsAccess(L, 'u:adm-ql01', c);
    if (!acc.read) fail(`Access to the password attributes of computer '${c.name}' was denied.`, 'UnauthorizedAccessException');
    if (!lp || !lp.pwd) continue;
    const rows = [{ pwd: lp.pwd, updated: lp.updated, expires: lp.expires, src: lp.encrypted ? (c.dc ? 'EncryptedDSRMPassword' : 'EncryptedPassword') : 'CleartextPassword', principal: lp.principal }]
      .concat(a.includehistory ? (lp.history || []).map(h => ({ pwd: h.pwd, updated: h.updated, expires: null, src: c.dc ? 'EncryptedDSRMPasswordHistory' : 'EncryptedPasswordHistory', principal: h.principal })) : []);
    for (const r of rows) {
      const okDec = !lp.encrypted || P.lapsAccess(L, 'u:adm-ql01', Object.assign({}, c, { laps: Object.assign({}, lp, { principal: r.principal }) })).decrypt;
      out.push(view({ ComputerName: c.name, DistinguishedName: P.dn(L, f.key), Account: okDec ? lp.account : null, Password: okDec ? (a.astext || a.asplaintext ? r.pwd : 'System.Security.SecureString') : null, PasswordUpdateTime: P.fr(r.updated), ExpirationTimestamp: r.expires != null ? P.fr(r.expires) : null, Source: r.src, DecryptionStatus: lp.encrypted ? (okDec ? 'Success' : 'Unauthorized') : 'NotApplicable', AuthorizedDecryptor: lp.encrypted ? r.principal : 'NotApplicable' }, 'list'));
    }
    P.log(L, 'laps-read', { host: c.name, plain: !!a.asplaintext });
  }
  return out;
}, 'Get-LapsADPassword -Identity SRV-VENTE01 -AsPlainText');
def('Set-LapsADPasswordExpirationTime', 'LAPS', 'Identity WhenEffective Domain', '', 'Identity', (S, a) => {
  const L = S.L, out = [];
  for (const id of arr(a.identity)) {
    const f = findAD(S, id, ['computer']);
    if (!P.lapsCanReset(L, 'u:adm-ql01', f.o)) fail(`Access was denied while setting the password expiration time on '${f.o.name}'.`, 'UnauthorizedAccessException');
    if (f.o.laps) f.o.laps.expires = a.wheneffective && a.wheneffective.date != null ? a.wheneffective.date : L.now;
    P.log(L, 'laps-expire', { host: f.o.name }); changed(S);
    out.push(view({ DistinguishedName: P.dn(L, f.key), Status: 'PasswordReset' }, ['DistinguishedName', 'Status']));
  }
  return out;
}, 'Set-LapsADPasswordExpirationTime -Identity SRV-BILLET01');
function needRemote(S, n) { if (!S.remote) fail(`${n} must be run on the managed device itself. Use Invoke-Command -ComputerName <device> -ScriptBlock { ${n} }.`, 'InvalidOperation'); return S.L.ad.computers[S.remote]; }
def('Reset-LapsPassword', 'LAPS', '', '', '', S => {
  const c = needRemote(S, 'Reset-LapsPassword');
  const evs = P.lapsProcess(S.L, c.name, true); changed(S);
  const err = evs.find(e => e.level === 'Error');
  if (err) fail(`Reset-LapsPassword failed: ${err.msg.split('\n')[0]} (event ${err.id})`, 'InvalidOperation');
  return [];
}, 'Invoke-Command -ComputerName SRV-BILLET01 -ScriptBlock { Reset-LapsPassword }');
def('Invoke-LapsPolicyProcessing', 'LAPS', '', '', '', S => { const c = needRemote(S, 'Invoke-LapsPolicyProcessing'); P.lapsProcess(S.L, c.name); changed(S); return []; }, 'Invoke-Command -ComputerName SRV-VENTE01 -ScriptBlock { Invoke-LapsPolicyProcessing }');
def('Get-WinEvent', 'Microsoft.PowerShell.Diagnostics', 'LogName MaxEvents FilterHashtable', 'Oldest', 'LogName', (S, a) => {
  const host = S.remote || 'PAW-QL01', c = S.L.ad.computers[host];
  const log = a.logname || (a.filterhashtable && getProp(a.filterhashtable, 'LogName'));
  if (!/LAPS\/Operational/i.test(String(log))) return ['Get-WinEvent: No events were found that match the specified selection criteria.'];
  const evs = (c && c.lapsEvents || []).slice(0, Number(a.maxevents || 20));
  if (!evs.length) fail('No events were found that match the specified selection criteria.', 'Exception');
  return ['', '   ProviderName: Microsoft-Windows-LAPS', ...fmtTable(evs.map(e => ({ TimeCreated: P.fr(e.t), Id: e.id, LevelDisplayName: e.level, Message: e.msg.split('\n')[0] })), ['TimeCreated', 'Id', 'LevelDisplayName', 'Message'])];
}, 'Invoke-Command -ComputerName SRV-VENTE01 -ScriptBlock { Get-WinEvent -LogName "Microsoft-Windows-LAPS/Operational" -MaxEvents 5 }');

/* ---------- Tier 0 : stratégies et silos d'authentification ---------- */
const policyRow = (L, p) => view({ DistinguishedName: `CN=${p.name},CN=AuthN Policies,CN=AuthN Policy Configuration,CN=Services,CN=Configuration,${P.DOM}`, Enforce: p.enforce, Name: p.name, ObjectClass: 'msDS-AuthNPolicy', ObjectGUID: P.guid('pol' + p.name), UserAllowedToAuthenticateFrom: p.allowedFrom || null, UserTGTLifetimeMins: p.userTGT || null, ProtectedFromAccidentalDeletion: p.protect }, 'list');
const siloRow = (L, s) => view({ ComputerAuthenticationPolicy: s.computerPolicy || null, DistinguishedName: `CN=${s.name},CN=AuthN Silos,CN=AuthN Policy Configuration,CN=Services,CN=Configuration,${P.DOM}`, Enforce: s.enforce, Name: s.name, ObjectClass: 'msDS-AuthNPolicySilo', ObjectGUID: P.guid('silo' + s.name), ServiceAuthenticationPolicy: s.servicePolicy || null, UserAuthenticationPolicy: s.userPolicy || null, Members: s.access.map(k => P.dn(L, k)) }, 'list');
const findPolicy = (S, n) => { const p = S.L.ad.authPolicies[Object.keys(S.L.ad.authPolicies).find(x => same(x, n))]; if (!p) fail(`Cannot find an object with identity: '${n}' under: 'CN=AuthN Policies,CN=AuthN Policy Configuration,CN=Services,CN=Configuration,${P.DOM}'.`, 'ADIdentityNotFoundException'); return p; };
const findSilo = (S, n) => { const s = S.L.ad.silos[Object.keys(S.L.ad.silos).find(x => same(x, n))]; if (!s) fail(`Cannot find an object with identity: '${n}' under: 'CN=AuthN Silos,CN=AuthN Policy Configuration,CN=Services,CN=Configuration,${P.DOM}'.`, 'ADIdentityNotFoundException'); return s; };
def('New-ADAuthenticationPolicy', 'ActiveDirectory', 'Name Description UserTGTLifetimeMins UserAllowedToAuthenticateFrom ComputerTGTLifetimeMins ServiceTGTLifetimeMins ProtectedFromAccidentalDeletion', 'Enforce PassThru', 'Name', (S, a) => {
  const n = String(a.name || '');
  if (S.L.ad.authPolicies[n]) fail('An attempt was made to add an object to the directory with a name that is already in use', 'ADException');
  const tgt = a.usertgtlifetimemins == null ? null : Number(a.usertgtlifetimemins);
  if (tgt != null && (tgt < 45 || tgt > 2147483647)) fail('The value for UserTGTLifetimeMins must be at least 45 minutes.', 'ArgumentException');
  S.L.ad.authPolicies[n] = { name: n, desc: a.description || '', enforce: !!a.enforce, userTGT: tgt, allowedFrom: a.userallowedtoauthenticatefrom || '', protect: a.protectedfromaccidentaldeletion == null ? true : boolArg(a.protectedfromaccidentaldeletion) };
  P.log(S.L, 'authpol-new', { name: n }); changed(S);
  return a.passthru ? [policyRow(S.L, S.L.ad.authPolicies[n])] : [];
}, 'New-ADAuthenticationPolicy -Name T0-Admins -UserTGTLifetimeMins 240 -Enforce -ProtectedFromAccidentalDeletion $true');
def('Set-ADAuthenticationPolicy', 'ActiveDirectory', 'Identity Description UserTGTLifetimeMins UserAllowedToAuthenticateFrom Enforce ProtectedFromAccidentalDeletion', 'PassThru', 'Identity', (S, a) => {
  const p = findPolicy(S, a.identity);
  if (a.userallowedtoauthenticatefrom != null) {
    const sddl = String(a.userallowedtoauthenticatefrom);
    if (!/^O:SYG:SYD:\(XA;OICI;CR;;;WD;\(.+\)\)$/.test(sddl)) fail('The security descriptor is not valid: SDDL conditional expression could not be parsed.', 'ArgumentException');
    const silo = P.sddlSilo(sddl);
    if (!silo) fail('The security descriptor is not valid: SDDL conditional expression could not be parsed.', 'ArgumentException');
    p.allowedFrom = sddl;
  }
  if (a.enforce != null) p.enforce = boolArg(a.enforce);
  if (a.usertgtlifetimemins != null) p.userTGT = Number(a.usertgtlifetimemins);
  if (a.description != null) p.desc = String(a.description);
  P.log(S.L, 'authpol-set', { name: p.name }); changed(S);
  return a.passthru ? [policyRow(S.L, p)] : [];
}, 'Set-ADAuthenticationPolicy -Identity T0-Admins -UserAllowedToAuthenticateFrom \'O:SYG:SYD:(XA;OICI;CR;;;WD;(@USER.ad://ext/AuthenticationSilo == "T0-Silo"))\'');
def('Get-ADAuthenticationPolicy', 'ActiveDirectory', 'Identity Filter', '', 'Identity', (S, a) => (a.identity ? [findPolicy(S, a.identity)] : Object.values(S.L.ad.authPolicies)).map(p => policyRow(S.L, p)));
def('New-ADAuthenticationPolicySilo', 'ActiveDirectory', 'Name Description UserAuthenticationPolicy ComputerAuthenticationPolicy ServiceAuthenticationPolicy ProtectedFromAccidentalDeletion', 'Enforce PassThru', 'Name', (S, a) => {
  const n = String(a.name || '');
  if (S.L.ad.silos[n]) fail('An attempt was made to add an object to the directory with a name that is already in use', 'ADException');
  const pol = x => (x == null ? '' : findPolicy(S, x).name);
  S.L.ad.silos[n] = { name: n, desc: a.description || '', enforce: !!a.enforce, userPolicy: pol(a.userauthenticationpolicy), computerPolicy: pol(a.computerauthenticationpolicy), servicePolicy: pol(a.serviceauthenticationpolicy), access: [] };
  P.log(S.L, 'silo-new', { name: n }); changed(S);
  return a.passthru ? [siloRow(S.L, S.L.ad.silos[n])] : [];
}, 'New-ADAuthenticationPolicySilo -Name T0-Silo -UserAuthenticationPolicy T0-Admins -ComputerAuthenticationPolicy T0-Admins -ServiceAuthenticationPolicy T0-Admins -Enforce');
def('Get-ADAuthenticationPolicySilo', 'ActiveDirectory', 'Identity Filter', '', 'Identity', (S, a) => (a.identity ? [findSilo(S, a.identity)] : Object.values(S.L.ad.silos)).map(s => siloRow(S.L, s)));
def('Grant-ADAuthenticationPolicySiloAccess', 'ActiveDirectory', 'Identity Account', 'PassThru', 'Identity', (S, a) => {
  const s = findSilo(S, a.identity);
  for (const acc of arr(a.account)) { const f = findAD(S, acc, ['user', 'computer', 'msDS-GroupManagedServiceAccount']); if (!s.access.includes(f.key)) s.access.push(f.key); }
  P.log(S.L, 'silo-grant', { silo: s.name }); changed(S); return [];
}, 'Grant-ADAuthenticationPolicySiloAccess -Identity T0-Silo -Account adm-ql01');
def('Revoke-ADAuthenticationPolicySiloAccess', 'ActiveDirectory', 'Identity Account', 'PassThru', 'Identity', (S, a) => {
  const s = findSilo(S, a.identity);
  return confirm(S, a, s.name, 'Revoke', () => { for (const acc of arr(a.account)) { const f = findAD(S, acc); s.access = s.access.filter(k => k !== f.key); } changed(S); return []; });
});
def('Set-ADAccountAuthenticationPolicySilo', 'ActiveDirectory', 'Identity AuthenticationPolicySilo AuthenticationPolicy', 'PassThru', 'Identity', (S, a, input) => {
  const objs = identities(S, a, input, ['user', 'computer', 'msDS-GroupManagedServiceAccount']);
  const s = a.authenticationpolicysilo != null ? findSilo(S, a.authenticationpolicysilo) : null;
  const p = a.authenticationpolicy != null ? findPolicy(S, a.authenticationpolicy) : null;
  for (const f of objs) { if (s) f.o.silo = s.name; if (p) f.o.authPolicy = p.name; P.log(S.L, 'silo-assign', { who: f.key, silo: s && s.name }); }
  changed(S); return [];
}, 'Set-ADAccountAuthenticationPolicySilo -Identity adm-ql01 -AuthenticationPolicySilo T0-Silo -AuthenticationPolicy T0-Admins');

/* ---------- Comptes de service administrés ---------- */
def('Get-KdsRootKey', 'Kds', '', '', '', S => S.L.ad.kds.map(k => view({ AttributeOfWrongFormat: null, KeyValue: '{' + Array.from({ length: 8 }, (_, i) => P.hash(k.id + i) % 256).join(', ') + '...}', EffectiveTime: P.fr(k.effective), CreationTime: P.fr(k.created), IsFormatValid: true, DomainController: 'CN=SRV-AD01,OU=Domain Controllers,DC=aurora,DC=local', ServerConfiguration: 'Microsoft.KeyDistributionService.Cmdlets.KdsServerConfiguration', KeyId: k.id, VersionNumber: 1 }, 'list')), 'Get-KdsRootKey');
def('Add-KdsRootKey', 'Kds', 'EffectiveTime', 'EffectiveImmediately LocalTestOnly', '', (S, a) => {
  const L = S.L;
  /* Par défaut la clé prend effet dix jours plus tard ; -EffectiveImmediately la date de maintenant, mais les DC attendent encore 10 h de réplication */
  const eff = a.effectivetime && a.effectivetime.date != null ? a.effectivetime.date : a.effectiveimmediately ? L.now : L.now + 10 * DAY;
  const id = P.guid('kds' + L.now);
  L.ad.kds.push({ id, created: L.now, effective: eff });
  P.log(L, 'kds-add', {}); changed(S);
  return [view({ Guid: id }, ['Guid'])];
});
def('Get-ADServiceAccount', 'ActiveDirectory', 'Identity Filter Properties', '', 'Identity', (S, a) => adQuery(S, a.identity || a.filter ? a : Object.assign({ filter: '*' }, a), 'msa').map(k => P.adObject(S.L, k)));
def('New-ADServiceAccount', 'ActiveDirectory', 'Name SamAccountName DNSHostName PrincipalsAllowedToRetrieveManagedPassword KerberosEncryptionType ManagedPasswordIntervalInDays ServicePrincipalNames Path Description Enabled', 'RestrictToSingleComputer RestrictToOutboundAuthenticationOnly PassThru', 'Name', (S, a) => {
  const L = S.L, n = String(a.name || '');
  if (!a.dnshostname && !a.restricttosinglecomputer && !a.restricttooutboundauthenticationonly) fail('Parameter set cannot be resolved using the specified named parameters.', 'ParameterBindingException');
  if (n.length > 15) fail('The name provided is not a properly formed account name', 'ADException');
  if (!L.ad.kds.length) fail('Key does not exist', 'ADException');
  if (P.find(L, n)) fail('The specified account already exists', 'ADException');
  const principals = arr(a.principalsallowedtoretrievemanagedpassword).map(p => findAD(S, p).key);
  const spn = arr(a.serviceprincipalnames).map(String);
  for (const s of spn) if (P.spnOwners(L, s).length) fail('The operation failed because SPN value provided for addition/modification is not unique forest-wide', 'ADException');
  const interval = a.managedpasswordintervalindays == null ? 30 : Number(a.managedpasswordintervalindays);
  const enc = arr(a.kerberosencryptiontype || ['RC4', 'AES128', 'AES256']).map(x => same(x, 'AES256') ? 'AES256_HMAC_SHA1' : same(x, 'AES128') ? 'AES128_HMAC_SHA1' : same(x, 'RC4') ? 'RC4_HMAC_MD5' : String(x));
  L.ad.gmsa[n] = { name: n, dns: a.dnshostname || '', principals, spn, interval, enc: enc.join(', '), rid: 4000 + Object.keys(L.ad.gmsa).length, created: L.now };
  P.log(L, 'gmsa-new', { name: n }); changed(S);
  return a.passthru ? [P.adObject(L, 'm:' + n)] : [];
}, 'New-ADServiceAccount -Name gmsa-billet -DNSHostName gmsa-billet.aurora.local -PrincipalsAllowedToRetrieveManagedPassword gMSA-Billet-Hotes -KerberosEncryptionType AES256');
def('Set-ADServiceAccount', 'ActiveDirectory', 'Identity PrincipalsAllowedToRetrieveManagedPassword ServicePrincipalNames KerberosEncryptionType Description', 'PassThru', 'Identity', (S, a) => {
  const f = findAD(S, a.identity, ['msDS-GroupManagedServiceAccount']);
  if (a.principalsallowedtoretrievemanagedpassword != null) f.o.principals = arr(a.principalsallowedtoretrievemanagedpassword).map(p => findAD(S, p).key);
  if (a.serviceprincipalnames != null) spnEdit(S, f, a.serviceprincipalnames);
  if (a.kerberosencryptiontype != null) f.o.enc = arr(a.kerberosencryptiontype).map(x => same(x, 'AES256') ? 'AES256_HMAC_SHA1' : same(x, 'AES128') ? 'AES128_HMAC_SHA1' : 'RC4_HMAC_MD5').join(', ');
  changed(S); return [];
}, 'Set-ADServiceAccount -Identity gmsa-billet -ServicePrincipalNames @{Add="HTTP/billet.aurora.local"}');
def('Test-ADServiceAccount', 'ActiveDirectory', 'Identity', '', 'Identity', (S, a) => {
  const host = S.remote || 'PAW-QL01';
  findAD(S, a.identity, ['msDS-GroupManagedServiceAccount']);
  const ok = P.gmsaCan(S.L, host, String(a.identity).replace(/\$$/, ''));
  P.log(S.L, 'gmsa-test', { host, ok });
  return ok ? [true] : [`WARNING: Test failed for Managed Service Account ${a.identity}. If standalone Managed Service Account, the account is linked to another computer object in the Active Directory. If group Managed Service Account, either this computer does not have permission to use the group MSA or this computer does not support all the Kerberos encryption types required for the gMSA. See the MSA operational log for more information.`, false];
}, 'Invoke-Command -ComputerName SRV-BILLET01 -ScriptBlock { Test-ADServiceAccount -Identity gmsa-billet }');
def('Install-ADServiceAccount', 'ActiveDirectory', 'Identity', 'Force', 'Identity', (S, a) => {
  const host = S.remote || 'PAW-QL01';
  if (!P.gmsaCan(S.L, host, String(a.identity).replace(/\$$/, ''))) fail(`Cannot install service account. Error Message: 'An unspecified error has occurred'.`, 'ADException');
  return [];
});

/* ---------- Services et outils exécutés sur les serveurs ---------- */
const svcHost = S => S.L.ad.computers[S.remote || 'PAW-QL01'] || { services: {} };
const svcFind = (S, n) => { const c = svcHost(S); const k = Object.keys(c.services).find(x => same(x, n) || same(c.services[x].display, n)); if (!k) fail(`Cannot find any service with service name '${n}'.`, 'ServiceCommandException'); return c.services[k]; };
def('Get-Service', 'Microsoft.PowerShell.Management', 'Name DisplayName ComputerName', '', 'Name', (S, a) => {
  const c = svcHost(S);
  const list = a.name ? arr(a.name).map(n => svcFind(S, n)) : Object.values(c.services);
  return list.map(s => view({ Status: s.status, Name: s.name, DisplayName: s.display }, ['Status', 'Name', 'DisplayName']));
});
function svcStart(S, n, restart) {
  const s = svcFind(S, n);
  const r = P.startService(S.L, S.remote, s.name);
  changed(S);
  if (!r.ok) fail(`Service '${s.display} (${s.name})' cannot be started due to the following error: Cannot start service ${s.name} on computer '.'.`, 'ServiceCommandException');
  P.log(S.L, 'svc-start', { host: S.remote, svc: s.name, account: s.account });
  return [];
}
def('Restart-Service', 'Microsoft.PowerShell.Management', 'Name', 'Force PassThru', 'Name', (S, a) => svcStart(S, a.name, true));
def('Start-Service', 'Microsoft.PowerShell.Management', 'Name', 'PassThru', 'Name', (S, a) => svcStart(S, a.name));
def('Stop-Service', 'Microsoft.PowerShell.Management', 'Name', 'Force', 'Name', (S, a) => { svcFind(S, a.name).status = 'Stopped'; changed(S); return []; });
def('sc.exe', 'Applications', '', '', '', (S, a, input, raw) => {
  const args = raw.map(fmtScalar);
  const [verb, name] = args;
  if (!verb) return ['DESCRIPTION:', '        SC is a command line program used for communicating with the', '        Service Control Manager and services.', 'USAGE:', '        sc <server> [command] [service name] <option1> <option2>...'];
  const c = svcHost(S), k = Object.keys(c.services).find(x => same(x, name));
  if (!k) return [`[SC] OpenService FAILED 1060:`, '', 'The specified service does not exist as an installed service.', ''];
  const s = c.services[k];
  if (same(verb, 'qc')) return [`[SC] QueryServiceConfig SUCCESS`, '', `SERVICE_NAME: ${s.name}`, '        TYPE               : 10  WIN32_OWN_PROCESS', `        START_TYPE         : 2   ${s.start}`, '        ERROR_CONTROL      : 1   NORMAL', `        BINARY_PATH_NAME   : ${s.path}`, '        LOAD_ORDER_GROUP   :', '        TAG                : 0', `        DISPLAY_NAME       : ${s.display}`, '        DEPENDENCIES       :', `        SERVICE_START_NAME : ${s.account}`];
  if (same(verb, 'config')) {
    const i = args.findIndex(x => same(x, 'obj='));
    if (i < 0 || !args[i + 1]) return ['[SC] ChangeServiceConfig FAILED 87:', '', 'The parameter is incorrect.'];
    const acct = args[i + 1];
    const base = acct.replace(/^aurora\\/i, '');
    if (!/^(LocalSystem|NT AUTHORITY\\)/i.test(acct) && !P.find(S.L, base)) return ['[SC] ChangeServiceConfig FAILED 1332:', '', 'No mapping between account names and security IDs was done.'];
    s.account = acct.replace(/^aurora\\/i, 'AURORA\\'); changed(S);
    P.log(S.L, 'svc-config', { host: S.remote, svc: s.name, account: s.account });
    return ['[SC] ChangeServiceConfig SUCCESS'];
  }
  if (same(verb, 'query')) return [`SERVICE_NAME: ${s.name}`, '        TYPE               : 10  WIN32_OWN_PROCESS', `        STATE              : ${s.status === 'Running' ? '4  RUNNING' : '1  STOPPED'}`];
  return [`[SC] ${verb}: unknown command in this simulator.`];
}, 'sc.exe config BilletSync obj= "AURORA\\gmsa-billet$" password= ""');
def('klist.exe', 'Applications', '', '', '', (S, a, input, raw) => {
  const args = raw.map(fmtScalar).map(low);
  const host = S.remote || 'PAW-QL01';
  if (args[0] === 'purge') {
    const li = args.indexOf('-li') >= 0 ? args[args.indexOf('-li') + 1] : null;
    if (li === '0x3e7' && S.remote) { P.refreshToken(S.L, host); P.log(S.L, 'klist-purge', { host }); changed(S); }
    return ['', `Current LogonId is 0:0x${(P.hash(host) % 0xfffff).toString(16)}`, ...(li ? [`Targeted LogonId is 0:${li}`] : []), '\tDeleting all tickets:', '\tTicket(s) purged!'];
  }
  const sam = S.remote ? host + '$' : 'adm-ql01';
  const life = S.remote ? 600 : P.tgtLifetime(S.L, 'adm-ql01');
  return ['', `Current LogonId is 0:0x${(P.hash(host) % 0xfffff).toString(16)}`, '', 'Cached Tickets: (1)', '', `#0>     Client: ${sam} @ AURORA.LOCAL`, '        Server: krbtgt/AURORA.LOCAL @ AURORA.LOCAL', '        KerbTicket Encryption Type: AES-256-CTS-HMAC-SHA1-96', '        Ticket Flags 0x40e10000 -> forwardable renewable initial pre_authent name_canonicalize', `        Start Time: ${P.fr(S.L.now - 20).replace(/\//g, '/')} (local)`, `        End Time:   ${P.fr(S.L.now - 20 + life)} (local)`, `        Renew Time: ${P.fr(S.L.now - 20 + (life < 600 ? life : 7 * DAY))} (local)`, '        Session Key Type: AES-256-CTS-HMAC-SHA1-96', '        Cache Flags: 0x1 -> PRIMARY', '        Kdc Called: SRV-AD01.aurora.local'];
});
def('gpupdate.exe', 'Applications', '', '', '', S => { const host = S.remote || 'PAW-QL01'; P.lapsProcess(S.L, host); changed(S); return ['Updating policy...', '', 'Computer Policy update has completed successfully.', 'User Policy update has completed successfully.', '']; });
def('Invoke-Command', 'Microsoft.PowerShell.Core', 'ComputerName ScriptBlock Credential', '', 'ComputerName ScriptBlock', (S, a) => {
  const L = S.L, names = arr(a.computername);
  if (!a.scriptblock || a.scriptblock.sb == null) fail('Cannot process command because of one or more missing mandatory parameters: ScriptBlock.', 'ParameterBindingException');
  const out = [];
  for (const n of names) {
    const c = L.ad.computers[Object.keys(L.ad.computers).find(x => same(x, n))];
    if (!c) { out.push(`OpenError: [${n}] Connecting to remote server ${n} failed with the following error message : WinRM cannot process the request. The following error occurred while using Kerberos authentication: Cannot find the computer ${n}. For more information, see the about_Remote_Troubleshooting Help topic.`); continue; }
    if (c.dc && !P.canLogon(L, 'adm-ql01', c.name).ok) { out.push(`OpenError: [${n}] Connecting to remote server ${n} failed with the following error message : Access is denied.`); continue; }
    const R = Object.assign({}, S, { remote: c.name, vars: Object.assign(Object.create(null), S.vars) });
    for (const st of splitTop(a.scriptblock.sb, [';', '\n'])) {
      if (!st.trim()) continue;
      try { const r = runStatement(R, st.trim()); out.push(...[].concat(r || []).map(x => (x && typeof x === 'object' && !HT.has(x) && x.date == null && !Array.isArray(x) ? Object.assign({}, x, { PSComputerName: c.name }) : x))); }
      catch (e) { if (e instanceof PSErr) { out.push(...errLines(R, e, R.curCmd).map(l => l.replace(/^([\w.-]+): /, `$1: [${c.name}] `))); } else throw e; }
    }
  }
  return out;
}, 'Invoke-Command -ComputerName SRV-BILLET01 -ScriptBlock { klist purge -li 0x3e7 }');

/* ---------- Microsoft Graph PowerShell (v2) ---------- */
const SCOPES_RW = 'RoleManagement.ReadWrite.Directory';
function mg(S, need) {
  const c = S.L.entra.connected;
  if (!c) fail('Authentication needed. Please call Connect-MgGraph.', 'AuthenticationException');
  if (need && !c.scopes.some(s => need.split('|').some(n => same(n, s)))) fail('Insufficient privileges to complete the operation.\n\nStatus: 403 (Forbidden)\nErrorCode: Authorization_RequestDenied', 'HttpResponseException');
  return c;
}
function odata(S, filter) {
  if (!filter) return () => true;
  const parts = String(filter).split(/\s+and\s+/i).map(p => { const m = /^\s*(\w+)\s+eq\s+'([^']*)'\s*$/i.exec(p); if (!m) fail(`Invalid filter clause: ${p}\n\nStatus: 400 (BadRequest)\nErrorCode: BadRequest`, 'HttpResponseException'); return m; });
  return o => parts.every(m => same(getProp(o, m[1]), m[2]));
}
const assignRow = (L, x, expand) => {
  const r = view({ Id: x.id, DirectoryScopeId: '/', PrincipalId: x.principalId, RoleDefinitionId: x.roleId, AppScopeId: null }, ['Id', 'DirectoryScopeId', 'PrincipalId', 'RoleDefinitionId']);
  if (expand) { const u = L.entra.users[x.principalId]; r.Principal = u ? { Id: u.id, DisplayName: u.name, UserPrincipalName: u.upn } : null; }
  return r;
};
def('Connect-MgGraph', 'Microsoft.Graph.Authentication', 'Scopes TenantId ClientId', 'NoWelcome UseDeviceCode', '', (S, a) => {
  const scopes = arr(a.scopes || ['User.Read']).map(String);
  S.L.entra.connected = { upn: 'adm-ql01@aurora-sport.fr', id: P.ID.q, scopes: uniq(['openid', 'profile', 'User.Read', 'email'].concat(scopes)) };
  P.log(S.L, 'mg-connect', { scopes: scopes.join(' ') }); changed(S);
  return a.nowelcome ? [] : ['Welcome to Microsoft Graph!', '', 'Connected via delegated access using 14d82eec-204b-4c2f-b7e8-296a70dab67e', 'Readme: https://aka.ms/graph/sdk/powershell', 'SDK Docs: https://aka.ms/graph/sdk/powershell/docs', 'API Docs: https://aka.ms/graph/docs', '', 'NOTE: You can use the -NoWelcome parameter to suppress this message.', ''];
}, 'Connect-MgGraph -Scopes "RoleManagement.ReadWrite.Directory","RoleManagementPolicy.ReadWrite.Directory","AccessReview.ReadWrite.All"');
def('Disconnect-MgGraph', 'Microsoft.Graph.Authentication', '', '', '', S => { S.L.entra.connected = null; return []; });
def('Get-MgContext', 'Microsoft.Graph.Authentication', '', '', '', S => { const c = S.L.entra.connected; if (!c) return []; return [view({ ClientId: '14d82eec-204b-4c2f-b7e8-296a70dab67e', TenantId: P.TENANT, Scopes: c.scopes, AuthType: 'Delegated', TokenCredentialType: 'InteractiveBrowser', Account: c.upn, AppName: 'Microsoft Graph Command Line Tools', ContextScope: 'CurrentUser', Environment: 'Global' }, 'list')]; });
def('Get-MgUser', 'Microsoft.Graph.Users', 'UserId Filter Property All Top', 'All', 'UserId', (S, a) => {
  mg(S);
  let list = Object.values(S.L.entra.users);
  if (a.userid) { const u = P.euser(S.L, a.userid); if (!u) fail(`Resource '${a.userid}' does not exist or one of its queried reference-property objects are not present.\n\nStatus: 404 (NotFound)\nErrorCode: Request_ResourceNotFound`, 'HttpResponseException'); list = [u]; }
  if (a.filter) { const m = /startswith\((\w+),\s*'([^']*)'\)/i.exec(a.filter); list = m ? list.filter(u => low(m[1] === 'displayName' ? u.name : u.upn).startsWith(low(m[2]))) : list.filter(o => odata(S, a.filter)({ userPrincipalName: o.upn, displayName: o.name, id: o.id })); }
  return list.map(u => view({ DisplayName: u.name, Id: u.id, Mail: u.cloud ? null : u.upn, UserPrincipalName: u.upn }, ['DisplayName', 'Id', 'Mail', 'UserPrincipalName']));
}, 'Get-MgUser -Filter "startswith(userPrincipalName,\'adm-\')"');
def('Get-MgRoleManagementDirectoryRoleDefinition', 'Microsoft.Graph.Identity.Governance', 'UnifiedRoleDefinitionId Filter', 'All', 'UnifiedRoleDefinitionId', (S, a) => {
  mg(S);
  let list = Object.entries(P.ROLES).map(([id, [n, fr]]) => ({ id, displayName: n, fr }));
  if (a.unifiedroledefinitionid) list = list.filter(r => r.id === a.unifiedroledefinitionid);
  if (a.filter) list = list.filter(r => odata(S, a.filter)({ displayName: r.displayName, id: r.id, templateId: r.id }));
  return list.map(r => view({ DisplayName: r.displayName, Id: r.id, IsBuiltIn: true, IsEnabled: true, TemplateId: r.id }, ['DisplayName', 'Id', 'IsBuiltIn', 'TemplateId']));
}, 'Get-MgRoleManagementDirectoryRoleDefinition -Filter "displayName eq \'Global Administrator\'"');
def('Get-MgRoleManagementDirectoryRoleAssignment', 'Microsoft.Graph.Identity.Governance', 'UnifiedRoleAssignmentId Filter ExpandProperty', 'All', 'UnifiedRoleAssignmentId', (S, a) => {
  mg(S, 'RoleManagement.Read.Directory|RoleManagement.ReadWrite.Directory|Directory.Read.All|RoleManagement.Read.All');
  const f = odata(S, a.filter);
  return P.active(S.L).length === undefined ? [] : S.L.entra.assign.filter(x => x.kind === 'active' && (x.end == null || x.end > S.L.now)).filter(x => !a.unifiedroleassignmentid || x.id === a.unifiedroleassignmentid).filter(x => f({ roleDefinitionId: x.roleId, principalId: x.principalId, directoryScopeId: '/' })).map(x => assignRow(S.L, x, a.expandproperty && same(a.expandproperty, 'Principal')));
}, 'Get-MgRoleManagementDirectoryRoleAssignment -Filter "roleDefinitionId eq \'62e90394-69f5-4237-9190-012177145e10\'" -ExpandProperty Principal');
def('Remove-MgRoleManagementDirectoryRoleAssignment', 'Microsoft.Graph.Identity.Governance', 'UnifiedRoleAssignmentId', 'PassThru', 'UnifiedRoleAssignmentId', (S, a) => {
  mg(S, SCOPES_RW);
  const x = S.L.entra.assign.find(y => y.id === a.unifiedroleassignmentid && y.kind === 'active');
  if (!x) fail(`Resource '${a.unifiedroleassignmentid}' does not exist or one of its queried reference-property objects are not present.\n\nStatus: 404 (NotFound)\nErrorCode: Request_ResourceNotFound`, 'HttpResponseException');
  if (x.via === 'pim' && x.end != null) fail('The role assignment is managed by Privileged Identity Management. Use an assignment schedule request with action adminRemove.\n\nStatus: 400 (BadRequest)\nErrorCode: RoleAssignmentIsManagedByPim', 'HttpResponseException');
  P.removeAssign(S.L, x.principalId, x.roleId, 'active', 'graph'); changed(S);
  return [];
}, 'Remove-MgRoleManagementDirectoryRoleAssignment -UnifiedRoleAssignmentId <Id>');
def('Get-MgRoleManagementDirectoryRoleEligibilitySchedule', 'Microsoft.Graph.Identity.Governance', 'UnifiedRoleEligibilityScheduleId Filter ExpandProperty', 'All', '', (S, a) => {
  mg(S, 'RoleEligibilitySchedule.Read.Directory|RoleManagement.Read.Directory|RoleManagement.ReadWrite.Directory|RoleEligibilitySchedule.ReadWrite.Directory');
  const f = odata(S, a.filter);
  return S.L.entra.assign.filter(x => x.kind === 'eligible' && (x.end == null || x.end > S.L.now)).filter(x => f({ roleDefinitionId: x.roleId, principalId: x.principalId })).map(x => view({ Id: x.id, PrincipalId: x.principalId, RoleDefinitionId: x.roleId, MemberType: 'Direct', Status: 'Provisioned', EndDateTime: x.end == null ? 'Permanent' : P.iso(x.end) }, ['Id', 'PrincipalId', 'RoleDefinitionId', 'MemberType', 'Status', 'EndDateTime']));
}, 'Get-MgRoleManagementDirectoryRoleEligibilitySchedule -Filter "roleDefinitionId eq \'62e90394-69f5-4237-9190-012177145e10\'"');
function scheduleBody(S, body, kind) {
  if (!body || typeof body !== 'object') fail('Cannot process command because of one or more missing mandatory parameters: BodyParameter.', 'ParameterBindingException');
  const L = S.L, get = k => getProp(body, k);
  const action = String(get('Action') || '');
  const pid = String(get('PrincipalId') || ''), rid = String(get('RoleDefinitionId') || '');
  const scope = String(get('DirectoryScopeId') || '');
  const okActions = kind === 'eligible' ? ['adminAssign', 'adminRemove', 'adminUpdate', 'adminExtend', 'adminRenew'] : ['adminAssign', 'adminRemove', 'adminUpdate', 'adminExtend', 'adminRenew', 'selfActivate', 'selfDeactivate'];
  const bad = (m, code = 'InvalidRequest') => fail(m + `\n\nStatus: 400 (BadRequest)\nErrorCode: ${code}`, 'HttpResponseException');
  if (!okActions.some(x => same(x, action))) bad(`Invalid value '${action}' for 'action'.`);
  if (!L.entra.users[pid]) fail(`Resource '${pid}' does not exist or one of its queried reference-property objects are not present.\n\nStatus: 404 (NotFound)\nErrorCode: Request_ResourceNotFound`, 'HttpResponseException');
  if (!P.ROLES[rid]) bad(`The role definition '${rid}' was not found.`, 'RoleDefinitionNotFound');
  if (scope !== '/') bad('DirectoryScopeId is required.');
  const info = get('ScheduleInfo');
  let end = null, mins = null;
  if (info) {
    const exp = getProp(info, 'Expiration');
    const type = exp ? String(getProp(exp, 'Type') || '') : 'noExpiration';
    if (same(type, 'afterDuration')) { mins = P.isoDur(getProp(exp, 'Duration')); if (mins == null) bad('The Duration value is not a valid ISO 8601 duration.'); end = L.now + mins; }
    else if (same(type, 'afterDateTime')) { const d = String(getProp(exp, 'EndDateTime') || ''); if (!/^\d{4}-\d\d-\d\dT/.test(d)) bad('EndDateTime is required.'); end = L.now + Math.max(60, Math.round((Date.parse(d) - Date.parse(P.iso(L.now))) / 60000)); }
    else if (!same(type, 'noExpiration')) bad(`Invalid expiration type '${type}'.`);
  }
  return { action: low(action), actionRaw: okActions.find(x => same(x, action)), pid, rid, end, mins, just: String(get('Justification') || ''), ticket: getProp(get('TicketInfo') || {}, 'TicketNumber') };
}
const requestRow = (L, b, status, kind) => view({ Id: P.guid('srq' + L.now + L.seq), Action: b.actionRaw, PrincipalId: b.pid, RoleDefinitionId: b.rid, Status: status, CreatedDateTime: P.iso(L.now), Justification: b.just }, ['Id', 'Action', 'PrincipalId', 'RoleDefinitionId', 'Status']);
def('New-MgRoleManagementDirectoryRoleEligibilityScheduleRequest', 'Microsoft.Graph.Identity.Governance', 'BodyParameter', '', '', (S, a) => {
  mg(S, SCOPES_RW + '|RoleEligibilitySchedule.ReadWrite.Directory');
  const L = S.L, b = scheduleBody(S, a.bodyparameter, 'eligible'), st = L.entra.settings[b.rid];
  if (b.action === 'adminassign') {
    if (!st.permElig && b.end == null) fail('The policy requires an expiration for eligible assignments.\n\nStatus: 400 (BadRequest)\nErrorCode: RoleAssignmentRequestPolicyValidationFailed', 'HttpResponseException');
    if (b.end != null && b.end - L.now > P.isoDur(st.eligMax)) fail(`The requested duration exceeds the maximum allowed by policy (${st.eligMax}).\n\nStatus: 400 (BadRequest)\nErrorCode: RoleAssignmentRequestPolicyValidationFailed`, 'HttpResponseException');
    if (!b.just) fail('Justification is required.\n\nStatus: 400 (BadRequest)\nErrorCode: JustificationRule', 'HttpResponseException');
    P.addAssign(L, b.pid, b.rid, 'eligible', b.end, b.just, P.ID.q);
  } else if (b.action === 'adminremove') {
    if (!P.removeAssign(L, b.pid, b.rid, 'eligible', 'graph')) fail('The role assignment was not found.\n\nStatus: 404 (NotFound)\nErrorCode: RoleAssignmentDoesNotExist', 'HttpResponseException');
  }
  changed(S);
  return [requestRow(L, b, b.action === 'adminremove' ? 'Revoked' : 'Provisioned')];
}, 'New-MgRoleManagementDirectoryRoleEligibilityScheduleRequest -BodyParameter $params');
def('New-MgRoleManagementDirectoryRoleAssignmentScheduleRequest', 'Microsoft.Graph.Identity.Governance', 'BodyParameter', '', '', (S, a) => {
  const L = S.L, b = scheduleBody(S, a.bodyparameter, 'active');
  if (b.action === 'selfactivate') {
    mg(S, 'RoleAssignmentSchedule.ReadWrite.Directory|' + SCOPES_RW);
    if (b.pid !== L.entra.connected.id) fail('The principal of a self-activation must be the signed-in user.\n\nStatus: 400 (BadRequest)\nErrorCode: SubjectNotMatchSignedInUser', 'HttpResponseException');
    const r = P.activate(L, b.pid, b.rid, b.mins || 60, b.just, b.ticket, true);
    if (r.err) fail(`${r.msg}\n\nStatus: 400 (BadRequest)\nErrorCode: ${r.err}`, 'HttpResponseException');
    changed(S); return [requestRow(L, b, r.req.status)];
  }
  mg(S, SCOPES_RW + '|RoleAssignmentSchedule.ReadWrite.Directory');
  if (b.action === 'adminremove') {
    if (!P.removeAssign(L, b.pid, b.rid, 'active', 'graph')) fail('The role assignment was not found.\n\nStatus: 404 (NotFound)\nErrorCode: RoleAssignmentDoesNotExist', 'HttpResponseException');
  } else if (b.action === 'adminassign') {
    const st = L.entra.settings[b.rid];
    if (!st.permActive && b.end == null) fail('The policy requires an expiration for active assignments.\n\nStatus: 400 (BadRequest)\nErrorCode: RoleAssignmentRequestPolicyValidationFailed', 'HttpResponseException');
    P.addAssign(L, b.pid, b.rid, 'active', b.end, b.just, P.ID.q);
  }
  changed(S);
  return [requestRow(L, b, b.action === 'adminremove' ? 'Revoked' : 'Provisioned')];
}, 'New-MgRoleManagementDirectoryRoleAssignmentScheduleRequest -BodyParameter $params');
def('Get-MgRoleManagementDirectoryRoleAssignmentScheduleRequest', 'Microsoft.Graph.Identity.Governance', 'Filter UnifiedRoleAssignmentScheduleRequestId', 'All', '', (S, a) => {
  mg(S, 'RoleAssignmentSchedule.Read.Directory|RoleManagement.Read.Directory|' + SCOPES_RW);
  const f = odata(S, a.filter);
  return S.L.entra.requests.filter(r => f({ status: r.status, principalId: r.principalId, roleDefinitionId: r.roleId })).map(r => view({ Id: r.id, Action: r.action, PrincipalId: r.principalId, RoleDefinitionId: r.roleId, Status: r.status, Justification: r.justification }, ['Id', 'Action', 'PrincipalId', 'Status', 'Justification']));
}, 'Get-MgRoleManagementDirectoryRoleAssignmentScheduleRequest -Filter "status eq \'PendingApproval\'"');
def('Get-MgPolicyRoleManagementPolicyAssignment', 'Microsoft.Graph.Identity.SignIns', 'Filter UnifiedRoleManagementPolicyAssignmentId', 'All', '', (S, a) => {
  mg(S, 'RoleManagementPolicy.Read.Directory|RoleManagementPolicy.ReadWrite.Directory|RoleManagement.Read.Directory|' + SCOPES_RW);
  if (!a.filter) fail("The filter must contain scopeId and scopeType.\n\nStatus: 400 (BadRequest)\nErrorCode: InvalidFilter", 'HttpResponseException');
  const f = odata(S, a.filter);
  return Object.keys(P.ROLES).filter(r => f({ scopeId: '/', scopeType: 'DirectoryRole', roleDefinitionId: r })).map(r => view({ Id: P.policyId(r) + '_' + r, PolicyId: P.policyId(r), RoleDefinitionId: r, ScopeId: '/', ScopeType: 'DirectoryRole' }, ['Id', 'PolicyId', 'RoleDefinitionId', 'ScopeId', 'ScopeType']));
}, 'Get-MgPolicyRoleManagementPolicyAssignment -Filter "scopeId eq \'/\' and scopeType eq \'DirectoryRole\' and roleDefinitionId eq \'62e90394-69f5-4237-9190-012177145e10\'"');
const roleOfPolicy = id => Object.keys(P.ROLES).find(r => P.policyId(r) === String(id));
def('Get-MgPolicyRoleManagementPolicyRule', 'Microsoft.Graph.Identity.SignIns', 'UnifiedRoleManagementPolicyId UnifiedRoleManagementPolicyRuleId', '', '', (S, a) => {
  mg(S, 'RoleManagementPolicy.Read.Directory|RoleManagementPolicy.ReadWrite.Directory|RoleManagement.Read.Directory|' + SCOPES_RW);
  const r = roleOfPolicy(a.unifiedrolemanagementpolicyid);
  if (!r) fail(`Resource '${a.unifiedrolemanagementpolicyid}' does not exist.\n\nStatus: 404 (NotFound)\nErrorCode: ResourceNotFound`, 'HttpResponseException');
  const rules = P.rules(S.L, r).filter(x => !a.unifiedrolemanagementpolicyruleid || x.Id === a.unifiedrolemanagementpolicyruleid);
  return rules.map(x => { const o = Object.assign({}, x); o.AdditionalProperties = Object.assign({}, x); delete o.AdditionalProperties.Id; delete o.AdditionalProperties.Target; return view({ Id: o.Id, Target: x.Target, AdditionalProperties: '{' + Object.keys(o.AdditionalProperties).map(k => '[' + k + ', ' + fmtCell(o.AdditionalProperties[k]) + ']').join(', ') + '}' }, ['Id', 'AdditionalProperties']); });
}, 'Get-MgPolicyRoleManagementPolicyRule -UnifiedRoleManagementPolicyId $pol.PolicyId');
def('Update-MgPolicyRoleManagementPolicyRule', 'Microsoft.Graph.Identity.SignIns', 'UnifiedRoleManagementPolicyId UnifiedRoleManagementPolicyRuleId BodyParameter', 'PassThru', '', (S, a) => {
  mg(S, 'RoleManagementPolicy.ReadWrite.Directory');
  const r = roleOfPolicy(a.unifiedrolemanagementpolicyid);
  if (!r) fail(`Resource '${a.unifiedrolemanagementpolicyid}' does not exist.\n\nStatus: 404 (NotFound)\nErrorCode: ResourceNotFound`, 'HttpResponseException');
  const ruleId = String(a.unifiedrolemanagementpolicyruleid || '');
  const body = a.bodyparameter;
  if (!body || typeof body !== 'object') fail('Cannot process command because of one or more missing mandatory parameters: BodyParameter.', 'ParameterBindingException');
  const bodyId = getProp(body, 'Id');
  if (bodyId && !same(bodyId, ruleId)) fail('The rule identifier in the body does not match the URL.\n\nStatus: 400 (BadRequest)\nErrorCode: InvalidPolicyRule', 'HttpResponseException');
  const err = P.applyRule(S.L, r, ruleId, body);
  if (err) fail(err + '\n\nStatus: 400 (BadRequest)\nErrorCode: InvalidPolicyRule', 'HttpResponseException');
  P.log(S.L, 'pim-rule', { role: r, rule: ruleId }); changed(S);
  return [];
}, 'Update-MgPolicyRoleManagementPolicyRule -UnifiedRoleManagementPolicyId $pol.PolicyId -UnifiedRoleManagementPolicyRuleId Expiration_EndUser_Assignment -BodyParameter $rule');
def('New-MgIdentityGovernanceAccessReviewDefinition', 'Microsoft.Graph.Identity.Governance', 'BodyParameter', '', '', (S, a) => {
  mg(S, 'AccessReview.ReadWrite.All');
  const L = S.L, b = a.bodyparameter;
  const bad = m => fail(m + '\n\nStatus: 400 (BadRequest)\nErrorCode: InvalidAccessReview', 'HttpResponseException');
  if (!b || typeof b !== 'object') bad('Body is required.');
  const name = String(getProp(b, 'DisplayName') || '');
  if (!name) bad('DisplayName is required.');
  const scope = getProp(b, 'Scope') || {};
  const rs = [].concat(getProp(scope, 'ResourceScopes') || []);
  const q = rs.map(x => String(getProp(x, 'Query') || '')).join(' ');
  const m = /\/roleManagement\/directory\/roleDefinitions\/([0-9a-f-]{36})/i.exec(q);
  if (!m || !P.ROLES[m[1]]) bad('The scope of a privileged role review must reference /roleManagement/directory/roleDefinitions/{id} in resourceScopes.');
  const reviewers = [].concat(getProp(b, 'Reviewers') || []).map(x => String(getProp(x, 'Query') || '')).map(qq => (/\/users\/([0-9a-f-]{36})/i.exec(qq) || [])[1]).filter(Boolean);
  if (!reviewers.length || reviewers.some(id => !L.entra.users[id])) bad('At least one valid reviewer is required.');
  const set = getProp(b, 'Settings') || {};
  const rec = getProp(set, 'Recurrence') || {}, pat = getProp(rec, 'Pattern') || {};
  const r = P.newReview(L, { name, roleId: m[1], reviewers, duration: Number(getProp(set, 'InstanceDurationInDays') || 14), autoApply: getProp(set, 'AutoApplyDecisionsEnabled') === true, defaultEnabled: getProp(set, 'DefaultDecisionEnabled') === true, defaultDecision: String(getProp(set, 'DefaultDecision') || 'None'), recurrence: getProp(pat, 'Type') ? `${getProp(pat, 'Type')} / ${getProp(pat, 'Interval') || 1}` : 'Une fois', justif: getProp(set, 'JustificationRequiredOnApproval') === true, by: 'graph' });
  changed(S);
  return [view({ Id: r.id, DisplayName: r.name, Status: 'NotStarted', CreatedDateTime: P.iso(L.now) }, ['Id', 'DisplayName', 'Status', 'CreatedDateTime'])];
}, 'New-MgIdentityGovernanceAccessReviewDefinition -BodyParameter $review');
def('Get-MgIdentityGovernanceAccessReviewDefinition', 'Microsoft.Graph.Identity.Governance', 'AccessReviewScheduleDefinitionId Filter', 'All', '', (S) => {
  mg(S, 'AccessReview.Read.All|AccessReview.ReadWrite.All');
  return S.L.entra.reviews.map(r => view({ Id: r.id, DisplayName: r.name, Status: r.status, CreatedDateTime: P.iso(r.created) }, ['Id', 'DisplayName', 'Status', 'CreatedDateTime']));
});

/* =====================================================================
   POWERSHELL — exécution
   ===================================================================== */
const EXE = { hostname: 'hostname.exe', whoami: 'whoami.exe', dsacls: 'dsacls.exe', 'sc.exe': 'sc.exe', klist: 'klist.exe', 'klist.exe': 'klist.exe', gpupdate: 'gpupdate.exe', 'hostname.exe': 'hostname.exe', 'whoami.exe': 'whoami.exe', 'dsacls.exe': 'dsacls.exe', 'gpupdate.exe': 'gpupdate.exe' };
function resolveName(n) {
  if (CMD[n]) return n;
  const k = Object.keys(CMD).find(x => same(x, n));
  if (k) return k;
  if (EXE[low(n)]) return EXE[low(n)];
  const al = Object.keys(ALIAS).find(x => same(x, n));
  return al ? ALIAS[al] : null;
}
function errLines(S, e, cmd) {
  if (!(e instanceof PSErr)) throw e;
  const head = cmd ? cmd + ': ' : '';
  return (head + e.message).split('\n');
}
function runSegment(S, seg, input, first) {
  const items = lex(seg);
  if (!items.length) return input || [];
  const head = items[0];
  const word = head.t === 'val' && head.parts.length === 1 && head.parts[0].t === 'word' ? head.parts[0].v : null;
  if (word && first && word === '&') return runSegment(S, seg.replace(/^\s*&\s*/, ''), input, first);
  const name = word ? resolveName(word) : null;
  if (!name) {
    if (word && !/^[\d.]+$/.test(word) && first) {
      if (/^sc$/i.test(word)) fail('Cannot bind argument to parameter \'Path\' because it is an empty string.', 'ParameterBindingValidationException');
      throw Object.assign(new PSErr(`The term '${word}' is not recognized as a name of a cmdlet, function, script file, or executable program.\nCheck the spelling of the name, or if a path was included, verify that the path is correct and try again.`, 'CommandNotFoundException'), { cmdName: word });
    }
    if (!first) fail('Expressions are only allowed as the first element of a pipeline.', 'ParserError');
    return items.flatMap(it => { const v = it.t === 'param' ? '-' + it.name : evalItem(S, it); return Array.isArray(v) ? v : [v]; });
  }
  const c = CMD[name];
  S.curCmd = c.name; S.curCmdRaw = low(word);
  const raw = items.slice(1).map(it => (it.t === 'param' ? '-' + it.name + (it.val !== undefined ? ':' + it.val : '') : evalItem(S, it)));
  const args = c.mod === 'Applications' ? {} : bind(S, c, items.slice(1));
  if (c.mod === 'Applications' && /\.exe$/.test(name)) {
    const remoteOnly = ['sc.exe', 'klist.exe'];
    if (name === 'sc.exe' && !S.remote && raw.length) { const r = c.fn(S, args, input, raw); return Array.isArray(r) ? r : r; }
    if (remoteOnly.includes(name) && !S.remote && raw[0] === 'purge') return c.fn(S, args, input, raw);
  }
  const r = c.fn(S, args, input, raw);
  return r;
}
function runPipeline(S, src) {
  const segs = splitTop(src, ['|']);
  let items = null;
  for (let i = 0; i < segs.length; i++) {
    const r = runSegment(S, segs[i].trim(), items, i === 0);
    if (r && r.ask) return r;
    if (r && r.clear) return r;
    items = Array.isArray(r) ? r : r == null ? [] : [r];
  }
  return items || [];
}
function runStatement(S, st) {
  if (!st || st.startsWith('#')) return [];
  const m = /^\$([A-Za-z_]\w*)\s*(\+?=)(?!=)\s*([\s\S]+)$/.exec(st);
  if (m) {
    const r = runPipeline(S, m[3]);
    if (r && r.ask) return r;
    const v = unwrap(r);
    const k = low(m[1]);
    S.vars[k] = m[2] === '+=' ? [].concat(S.vars[k] ?? [], v ?? []) : v;
    return [];
  }
  return runPipeline(S, st);
}
function processDue(S) {
  const L = S.L;
  /* SDProp repasse toutes les 60 minutes sur le PDC */
  if (L.now - (L.ad.lastSdProp || 0) >= 60) P.sdprop(L);
  if (!L.due || !L.due.length) return;
  const now = L.due.filter(d => d.t <= L.now);
  L.due = L.due.filter(d => d.t > L.now);
  now.forEach(d => { P.lapsProcess(L, d.host); P.log(L, 'gpupdate', { host: d.host }); });
}
function psExec(S, line) {
  const L = S.L;
  if (S.pending) {
    const fn = S.pending; S.pending = null;
    const r = fn(line);
    return { out: [].concat(r || []).join('\n') };
  }
  const src = S.cont ? S.cont + '\n' + line : line;
  if (!balanced(src)) { S.cont = src; return { ask: '>> ' }; }
  S.cont = '';
  if (!src.trim()) return {};
  S.hist.push(src);
  L.now += 1;
  processDue(S);
  const out = [];
  for (const st of splitTop(src, [';', '\n'])) {
    if (!st.trim()) continue;
    try {
      const r = runStatement(S, st.trim());
      if (r && r.ask) { out.push(...(r.pre || [])); return { out: out.join('\n'), ask: r.ask }; }
      if (r && r.clear) return { clear: true };
      out.push(...render([].concat(r || [])));
      S.ok = true;
    } catch (e) {
      if (!(e instanceof PSErr)) { out.push('InvalidOperation: ' + (e && e.message ? e.message : String(e))); S.ok = false; break; }
      out.push(...errLines(S, e, e.cmdName || S.curCmd || ''));
      S.ok = false;
      break;
    }
  }
  while (out.length && out[out.length - 1] === '') out.pop();
  while (out.length && out[0] === '') out.shift();
  return { out: out.join('\n') };
}
function psComplete(S, line) {
  const m = /(\S*)$/.exec(line), w = m[1], pre = line.slice(0, line.length - w.length);
  const pick = (cands) => {
    const hits = uniq(cands.filter(c => low(c).startsWith(low(w))));
    if (!hits.length) return null;
    if (hits.length === 1) return pre + hits[0] + (hits[0].endsWith('\\') ? '' : ' ');
    let p = hits[0];
    for (const h of hits) while (!low(h).startsWith(low(p))) p = p.slice(0, -1);
    return p.length > w.length ? pre + p : null;
  };
  const seg = splitTop(line, ['|', ';']).pop().trim();
  const toks = seg.split(/\s+/);
  if (toks.length <= 1) return pick(Object.keys(CMD).filter(n => !/\.exe$/.test(n)).concat(Object.keys(EXE).filter(n => !/\.exe$/.test(n) || n === 'sc.exe')));
  const c = CMD[resolveName(toks[0])];
  if (w.startsWith('-') && c) return pick(c.params.concat(c.switches, ['WhatIf', 'Confirm', 'Verbose']).map(p => '-' + p));
  const prev = low(toks[toks.length - 2] || '');
  const L = S.L;
  if (/^-(identity|members|account)$/.test(prev)) return pick(Object.keys(L.ad.users).concat(Object.keys(L.ad.groups).map(g => (/\s/.test(g) ? '"' + g + '"' : g)), Object.keys(L.ad.computers), Object.keys(L.ad.computers).map(n => n + '$'), Object.keys(L.ad.gmsa), Object.keys(L.ad.silos), Object.keys(L.ad.authPolicies)));
  if (prev === '-computername' || prev === '-computer') return pick(Object.keys(L.ad.computers));
  if (prev === '-name' && c && c.mod === 'GroupPolicy') return pick(Object.keys(L.gpo).map(g => (/\s/.test(g) ? '"' + g + '"' : g)));
  if (prev === '-target' || prev === '-searchbase') return pick([P.DOM].concat(P.OUS).map(o => '"' + o + '"'));
  if (prev === '-type') return pick(REGTYPES);
  if (prev === '-valuename') return pick(['BackupDirectory', 'PasswordAgeDays', 'PasswordLength', 'PasswordComplexity', 'ADPasswordEncryptionEnabled', 'ADPasswordEncryptionPrincipal', 'ADEncryptedPasswordHistorySize', 'ADBackupDSRMPassword', 'PostAuthenticationActions', 'PostAuthenticationResetDelay', 'AdministratorAccountName', 'EnableCbacAndArmor', 'CbacAndArmorLevel']);
  if (prev === '-unifiedrolemanagementpolicyruleid') return pick(['Expiration_EndUser_Assignment', 'Enablement_EndUser_Assignment', 'Approval_EndUser_Assignment', 'Expiration_Admin_Eligibility', 'Expiration_Admin_Assignment']);
  if (/^(c:|\.)/i.test(w) || /\\/.test(w)) return pick(Object.keys(L.win.files).concat(winDirs(L).map(d => d + '\\')));
  return null;
}

/* =====================================================================
   BASH — bastion et web01
   ===================================================================== */
const WHICH = { ls: '/usr/bin/ls', cat: '/usr/bin/cat', echo: '/usr/bin/echo', tee: '/usr/bin/tee', mkdir: '/usr/bin/mkdir', rm: '/usr/bin/rm', cp: '/usr/bin/cp', mv: '/usr/bin/mv', chmod: '/usr/bin/chmod', chown: '/usr/bin/chown', install: '/usr/bin/install', touch: '/usr/bin/touch', grep: '/usr/bin/grep', head: '/usr/bin/head', tail: '/usr/bin/tail', wc: '/usr/bin/wc', sort: '/usr/bin/sort', id: '/usr/bin/id', whoami: '/usr/bin/whoami', hostname: '/usr/bin/hostname', groups: '/usr/bin/groups', getent: '/usr/bin/getent', sudo: '/usr/bin/sudo', visudo: '/usr/sbin/visudo', sshd: '/usr/sbin/sshd', systemctl: '/usr/bin/systemctl', journalctl: '/usr/bin/journalctl', 'ssh-keygen': '/usr/bin/ssh-keygen', ssh: '/usr/bin/ssh', scp: '/usr/bin/scp', date: '/usr/bin/date', stat: '/usr/bin/stat', nginx: '/usr/sbin/nginx', vim: '/usr/bin/vim', less: '/usr/bin/less', su: '/usr/bin/su', sudoedit: 'sudoedit', pamctl: '/usr/local/bin/pamctl', bash: '/usr/bin/bash', sh: '/usr/bin/sh', find: '/usr/bin/find', uname: '/usr/bin/uname', which: '/usr/bin/which', diff: '/usr/bin/diff', sed: '/usr/bin/sed' };
const BUILTIN = ['cd', 'pwd', 'exit', 'logout', 'export', 'history', 'clear', 'help', 'man', 'type'];
function shSession(L, name) {
  return { L, name, kind: 'sh', user: 'quentin', cwd: '/home/quentin', env: { HOME: '/home/quentin', USER: 'quentin' }, sudoTs: L.now, hist: [], heredoc: null, pending: null, stack: [] };
}
const home = (S, u) => (S.L.lx[S.name].users[u || S.user] || {}).home || '/';
function absPath(S, p) {
  if (p == null || p === '') return S.cwd;
  let s = String(p);
  if (s === '~' || s.startsWith('~/')) s = home(S) + s.slice(1);
  else if (/^~[a-z]/.test(s)) { const u = /^~([a-z-]+)/.exec(s)[1]; s = home(S, u) + s.slice(u.length + 1); }
  if (!s.startsWith('/')) s = S.cwd.replace(/\/$/, '') + '/' + s;
  const out = [];
  for (const x of s.split('/')) { if (x === '..') out.pop(); else if (x && x !== '.') out.push(x); }
  return '/' + out.join('/');
}
const isRoot = (S, asRoot) => asRoot || S.user === 'root';
function canRead(S, path, asRoot) {
  if (isRoot(S, asRoot)) return true;
  const f = S.L.lx[S.name].files[path];
  if (!f) return true;
  const m = f.mode.padStart(4, '0');
  if (f.owner === S.user) return '4567'.includes(m[1]);
  const H = S.L.lx[S.name];
  if (H.groups[f.group] && H.groups[f.group].includes(S.user)) return '4567'.includes(m[2]);
  return '4567'.includes(m[3]);
}
function canWrite(S, path, asRoot) {
  if (isRoot(S, asRoot)) return true;
  const h = home(S);
  if (path.startsWith(h + '/') || path.startsWith('/tmp/')) { const f = S.L.lx[S.name].files[path]; return !f || f.owner === S.user; }
  return false;
}
function shWords(S, src) {
  /* Lexer bash : mots, guillemets, variables, opérateurs */
  const toks = []; let i = 0, cur = null;
  const push = () => { if (cur !== null) { toks.push(cur); cur = null; } };
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { push(); i++; continue; }
    if (ch === '#' && cur === null) break;
    const two = src.slice(i, i + 2);
    if (['&&', '||', '>>', '2>'].includes(two)) {
      push();
      if (two === '2>') { if (src.slice(i, i + 4) === '2>&1') { toks.push({ op: '2>&1' }); i += 4; continue; } toks.push({ op: '2>' }); i += 2; continue; }
      toks.push({ op: two }); i += 2; continue;
    }
    if ('|;>&<'.includes(ch)) { push(); toks.push({ op: ch }); i++; continue; }
    if (cur === null) cur = { w: '', q: false, glob: false };
    if (ch === "'") { const j = src.indexOf("'", i + 1); cur.w += src.slice(i + 1, j < 0 ? src.length : j); cur.q = true; i = j < 0 ? src.length : j + 1; continue; }
    if (ch === '"') {
      let j = i + 1, s = '';
      for (; j < src.length && src[j] !== '"'; j++) { if (src[j] === '\\' && '"\\$`'.includes(src[j + 1])) { s += src[++j]; continue; } s += src[j]; }
      cur.w += s.replace(/\$\{?(\w+)\}?/g, (m, v) => S.env[v] ?? ''); cur.q = true; i = j + 1; continue;
    }
    if (ch === '\\') { cur.w += src[i + 1] || ''; i += 2; continue; }
    if (ch === '$') { const m = /^\$(\{(\w+)\}|(\w+)|\?)/.exec(src.slice(i)); if (m) { cur.w += m[0] === '$?' ? String(S.code || 0) : S.env[m[2] || m[3]] ?? ''; i += m[0].length; continue; } }
    if (ch === '*' || ch === '?') cur.glob = true;
    if (ch === '~' && cur.w === '' && !cur.q) { cur.tilde = true; }
    cur.w += ch; i++;
  }
  push();
  return toks;
}
function expandWord(S, t) {
  let w = t.w;
  if (!t.q && (w === '~' || w.startsWith('~/') || /^~[a-z]/.test(w))) w = absPath(S, w);
  if (!t.q && t.glob) {
    const abs = absPath(S, w);
    const hits = P.glob(S.L, S.name, abs);
    if (hits.length) return hits.map(h => (w.startsWith('/') ? h : h.startsWith(S.cwd + '/') ? h.slice(S.cwd.length + 1) : h));
  }
  return [w];
}
function shExec(S, line) {
  const L = S.L;
  if (S.pending) { const fn = S.pending; S.pending = null; return fn(line) || {}; }
  if (S.heredoc) {
    if (line.trim() === S.heredoc.delim) { const h = S.heredoc; S.heredoc = null; return shRun(S, h.cmd, h.lines.join('\n') + '\n'); }
    S.heredoc.lines.push(line); return { ask: '> ' };
  }
  if (!line.trim()) return {};
  S.hist.push(line);
  const hd = /<<-?\s*(['"]?)([A-Za-z_]\w*)\1/.exec(line);
  if (hd) { S.heredoc = { delim: hd[2], lines: [], cmd: line.replace(hd[0], '') }; return { ask: '> ' }; }
  return shRun(S, line, null);
}
function shRun(S, line, stdin) {
  const L = S.L;
  L.now += 1;
  const toks = shWords(S, line);
  const out = [];
  /* Séquences ; && || */
  let seq = [], cond = null, last = 0;
  const lists = [];
  for (const t of toks) { if (t.op === ';' || t.op === '&&' || t.op === '||') { lists.push({ toks: seq, cond }); cond = t.op; seq = []; } else seq.push(t); }
  lists.push({ toks: seq, cond });
  for (const part of lists) {
    if (!part.toks.length) continue;
    if (part.cond === '&&' && last !== 0) continue;
    if (part.cond === '||' && last === 0) continue;
    const r = shPipeline(S, part.toks, stdin);
    if (r.ask) { if (r.out) out.push(r.out); return { out: out.join('\n'), ask: r.ask, secret: r.secret }; }
    if (r.clear) return { clear: true };
    if (r.out) out.push(r.out.replace(/\n$/, ''));
    last = r.code; S.code = r.code;
  }
  return { out: out.join('\n') };
}
function shPipeline(S, toks, stdin) {
  const cmds = [[]];
  for (const t of toks) { if (t.op === '|') cmds.push([]); else cmds[cmds.length - 1].push(t); }
  let data = stdin, shown = [], code = 0;
  for (let i = 0; i < cmds.length; i++) {
    const words = [], redir = [];
    const ts = cmds[i];
    for (let k = 0; k < ts.length; k++) {
      const t = ts[k];
      if (t.op === '>' || t.op === '>>' || t.op === '2>') { const nx = ts[k + 1]; redir.push({ op: t.op, path: nx ? expandWord(S, nx)[0] : '' }); k++; continue; }
      if (t.op === '2>&1') { redir.push({ op: '2>&1' }); continue; }
      if (t.op === '<') { const nx = ts[k + 1]; const p = absPath(S, nx ? nx.w : ''); const f = S.L.lx[S.name].files[p]; data = f ? f.c : ''; k++; continue; }
      if (t.op) continue;
      words.push(...expandWord(S, t));
    }
    if (!words.length) continue;
    const r = shCmd(S, words, data, false) || {};
    if (r.ask) return r;
    if (r.clear) return r;
    let o = r.out || '', e = r.err || '';
    code = r.code || 0;
    for (const rd of redir) {
      if (rd.op === '2>&1') { o += e; e = ''; continue; }
      if (rd.op === '2>') { if (rd.path !== '/dev/null') writeTo(S, absPath(S, rd.path), e, false); e = ''; continue; }
      const p = absPath(S, rd.path);
      if (p === '/dev/null') { o = ''; continue; }
      const w = writeTo(S, p, o, rd.op === '>>');
      if (w) { e += w; code = 1; }
      o = '';
    }
    if (e) shown.push(e.replace(/\n$/, ''));
    data = o;
  }
  if (data && cmds.length) shown.push(String(data).replace(/\n$/, ''));
  return { out: shown.filter(x => x !== '').join('\n'), code };
}
function writeTo(S, p, content, append, asRoot) {
  const H = S.L.lx[S.name];
  if (!P.dirExists(S.L, S.name, P.parentDir(p))) return `bash: ${p}: No such file or directory\n`;
  if (!canWrite(S, p, asRoot)) return `bash: ${p}: Permission denied\n`;
  const prev = H.files[p];
  P.writeFile(S.L, S.name, p, (append && prev ? prev.c : '') + content, prev ? {} : { owner: isRoot(S, asRoot) ? 'root' : S.user, group: isRoot(S, asRoot) ? 'root' : S.user });
  return '';
}
const R = (out = '', code = 0, err = '') => ({ out, code, err });
const E = (err, code = 1) => ({ out: '', code, err: err.endsWith('\n') ? err : err + '\n' });
function lsFields(S, p, name) {
  const H = S.L.lx[S.name], f = H.files[p];
  const isDir = !f && P.dirExists(S.L, S.name, p);
  const mode = isDir ? 'drwxr-xr-x' : (f.meta && f.meta.kind === 'priv' ? '-rw-------' : '-' + f.mode.padStart(4, '0').slice(1).split('').map(d => ['---', '--x', '-w-', '-wx', 'r--', 'r-x', 'rw-', 'rwx'][+d]).join(''));
  const own = isDir ? (p.startsWith('/home/') ? p.split('/')[2] : 'root') : f.owner;
  const grp = isDir ? own : f.group;
  const size = isDir ? 4096 : (f.c || '').length;
  return [mode, '1', own, grp, String(size), P.syslog(S.L.now).slice(0, 12), name];
}
/* Comme ls -l : chaque colonne prend la largeur de sa plus longue valeur dans le listing */
const lsFmt = rows => {
  const w = i => Math.max(...rows.map(r => r[i].length));
  return rows.map(r => `${r[0]} ${r[1].padStart(w(1))} ${r[2].padEnd(w(2))} ${r[3].padEnd(w(3))} ${r[4].padStart(w(4))} ${r[5]} ${r[6]}`).join('\n');
};
const lsLong = (S, p, name) => lsFmt([lsFields(S, p, name)]);
function shCmd(S, words, stdin, asRoot) {
  const L = S.L, H = L.lx[S.name];
  const [cmd, ...args] = words;
  const flags = args.filter(a => /^-/.test(a)).join('');
  const rest = args.filter(a => !/^-/.test(a));
  switch (cmd) {
    case 'clear': return { clear: true };
    case 'pwd': return R(S.cwd + '\n');
    case 'cd': {
      const p = absPath(S, args[0] || '~');
      if (!P.dirExists(L, S.name, p)) return E(`bash: cd: ${args[0]}: No such file or directory`);
      if (p === '/etc/ssh/ca' && !isRoot(S, asRoot)) return E(`bash: cd: ${args[0]}: Permission denied`);
      S.cwd = p; return R();
    }
    case 'exit': case 'logout':
      if (S.stack.length) { const prev = S.stack.pop(); Object.assign(S, prev); return R('logout\n'); }
      return R('logout\n(Session simulée : ferme l’onglet pour quitter.)\n');
    case 'export': { for (const a of args) { const m = /^(\w+)=(.*)$/.exec(a); if (m) S.env[m[1]] = m[2]; } return R(); }
    case 'history': return R(S.hist.map((h, i) => String(i + 1).padStart(5) + '  ' + h).join('\n') + '\n');
    case 'help': return R(['Commandes disponibles sur ' + S.name + ' :', '  fichiers : ls cat echo tee mkdir install cp mv rm chmod chown touch stat diff grep head tail wc sort find', '  système  : id whoami groups getent hostname uname date systemctl journalctl sudo visudo su', '  OpenSSH  : ssh-keygen ssh scp sshd -t / sshd -T', '  coffre   : pamctl (client du coffre-fort PAM, bastion)', 'Redirections > >>, tubes |, && ||, heredoc <<\'EOF\'. Tab complète commandes et chemins.'].join('\n') + '\n');
    case 'man': return R(`Aucune page de manuel dans le simulateur. Pour ${args[0] || '?'} : consulte man7.org ou la documentation OpenSSH / sudo.\n`);
    case 'type': case 'which': return args.length ? R(args.map(a => (BUILTIN.includes(a) ? `${a} is a shell builtin` : WHICH[a] ? (cmd === 'which' ? WHICH[a] : `${a} is ${WHICH[a]}`) : '')).filter(Boolean).join('\n') + '\n', args.every(a => WHICH[a] || BUILTIN.includes(a)) ? 0 : 1) : R('', 1);
    case 'whoami': return R((asRoot ? 'root' : S.user) + '\n');
    case 'hostname': return R(S.name + '\n');
    case 'uname': return R(/a/.test(flags) ? `Linux ${S.name} 6.12.57+deb13-amd64 #1 SMP PREEMPT_DYNAMIC Debian 6.12.57-1 (2025-11-05) x86_64 GNU/Linux\n` : 'Linux\n');
    case 'date': return R(P.frLong(L.now) + ' CET\n');
    case 'id': {
      const u = rest[0] || (asRoot ? 'root' : S.user);
      const usr = H.users[u];
      if (!usr) return E(`id: ‘${u}’: no such user`);
      const gs = Object.keys(H.groups).filter(g => H.groups[g].includes(u) || g === u);
      return R(`uid=${usr.uid}(${u}) gid=${usr.uid}(${u}) groups=${gs.map(g => `${g === u ? usr.uid : 900 + (P.hash(g) % 99)}(${g})`).join(',')}\n`);
    }
    case 'groups': { const u = rest[0] || S.user; return R(`${rest[0] ? u + ' : ' : ''}${Object.keys(H.groups).filter(g => H.groups[g].includes(u) || g === u).join(' ')}\n`); }
    case 'getent': {
      if (rest[0] === 'group') { const gs = rest[1] ? [rest[1]] : Object.keys(H.groups); const out = gs.filter(g => H.groups[g]).map(g => `${g}:x:${g === 'root' ? 0 : 900 + (P.hash(g) % 99)}:${H.groups[g].filter(m => m !== g).join(',')}`); return out.length ? R(out.join('\n') + '\n') : R('', 2); }
      if (rest[0] === 'passwd') { const us = rest[1] ? [rest[1]] : Object.keys(H.users); const out = us.filter(u => H.users[u]).map(u => `${u}:x:${H.users[u].uid}:${H.users[u].uid}::${H.users[u].home}:${H.users[u].shell}`); return out.length ? R(out.join('\n') + '\n') : R('', 2); }
      return E('Usage: getent [OPTION...] database [key ...]', 1);
    }
    case 'echo': return R((/^-n$/.test(args[0]) ? args.slice(1).join(' ') : args.join(' ') + '\n'));
    case 'cat': {
      if (!rest.length) return R(stdin || '');
      let out = '', err = '';
      for (const a of rest) {
        const p = absPath(S, a);
        if (P.dirExists(L, S.name, p) && !H.files[p]) { err += `cat: ${a}: Is a directory\n`; continue; }
        if (!H.files[p]) { err += `cat: ${a}: No such file or directory\n`; continue; }
        if (!canRead(S, p, asRoot) || (p.startsWith('/etc/sudoers') && !isRoot(S, asRoot))) { err += `cat: ${a}: Permission denied\n`; continue; }
        out += H.files[p].c;
        P.log(L, 'cat', { host: S.name, path: p });
      }
      return { out, err, code: err ? 1 : 0 };
    }
    case 'ls': {
      const targets = rest.length ? rest : ['.'];
      const long = /l/.test(flags), all = /a/.test(flags);
      let out = '', err = '';
      for (const t of targets) {
        const p = absPath(S, t);
        if (H.files[p]) { out += (long ? lsLong(S, p, t) : t) + '\n'; continue; }
        if (!P.dirExists(L, S.name, p)) { err += `ls: cannot access '${t}': No such file or directory\n`; continue; }
        if ((p === '/etc/ssh/ca' || p === '/root') && !isRoot(S, asRoot)) { err += `ls: cannot open directory '${t}': Permission denied\n`; continue; }
        let names = P.ls(L, S.name, p);
        if (!all) names = names.filter(n => !n.startsWith('.'));
        if (targets.length > 1) out += t + ':\n';
        if (long) out += `total ${names.length * 4}\n` + (names.length ? lsFmt(names.map(n => lsFields(S, (p === '/' ? '' : p) + '/' + n, n))) : '') + (names.length ? '\n' : '');
        else out += names.join('  ') + (names.length ? '\n' : '');
      }
      return { out, err, code: err ? 2 : 0 };
    }
    case 'stat': {
      const p = absPath(S, rest[0]);
      const f = H.files[p];
      if (!f) return E(`stat: cannot statx '${rest[0]}': No such file or directory`);
      if (/-c/.test(args[0])) return R(args[1].replace('%a', String(Number(f.mode.slice(1)))).replace('%U', f.owner).replace('%G', f.group).replace('%n', rest[rest.length - 1]) + '\n');
      return R(`  File: ${p}\n  Size: ${f.c.length}\tBlocks: 8\tIO Block: 4096   regular file\nAccess: (${f.mode}/${lsLong(S, p, '').slice(0, 10)})  Uid: (    0/ ${f.owner})   Gid: (    0/ ${f.group})\n`);
    }
    case 'mkdir': {
      for (const a of rest) {
        const p = absPath(S, a);
        if (P.dirExists(L, S.name, p)) { if (!/p/.test(flags)) return E(`mkdir: cannot create directory ‘${a}’: File exists`); continue; }
        if (!/p/.test(flags) && !P.dirExists(L, S.name, P.parentDir(p))) return E(`mkdir: cannot create directory ‘${a}’: No such file or directory`);
        if (!canWrite(S, p + '/x', asRoot)) return E(`mkdir: cannot create directory ‘${a}’: Permission denied`);
        let cur = '';
        for (const part of p.split('/').filter(Boolean)) { cur += '/' + part; if (!H.dirs.includes(cur)) H.dirs.push(cur); }
      }
      return R();
    }
    case 'install': {
      const mi = args.indexOf('-m'), mode = mi >= 0 ? args[mi + 1] : '0755';
      const plain = args.filter((a, i) => !/^-/.test(a) && i !== mi + 1);
      if (/-d/.test(flags)) {
        for (const a of plain) { const p = absPath(S, a); if (!canWrite(S, p + '/x', asRoot)) return E(`install: cannot create directory '${a}': Permission denied`); let cur = ''; for (const part of p.split('/').filter(Boolean)) { cur += '/' + part; if (!H.dirs.includes(cur)) H.dirs.push(cur); } }
        return R();
      }
      const [src, dst] = plain.map(a => absPath(S, a));
      if (!H.files[src]) return E(`install: cannot stat '${plain[0]}': No such file or directory`);
      const target = P.dirExists(L, S.name, dst) ? dst + '/' + src.split('/').pop() : dst;
      if (!canWrite(S, target, asRoot)) return E(`install: cannot create regular file '${plain[1]}': Permission denied`);
      H.files[target] = Object.assign(P.clone(H.files[src]), { mode: mode.padStart(4, '0'), owner: isRoot(S, asRoot) ? 'root' : S.user, group: isRoot(S, asRoot) ? 'root' : S.user });
      return R();
    }
    case 'touch': { for (const a of rest) { const p = absPath(S, a); if (!H.files[p]) { const w = writeTo(S, p, '', false, asRoot); if (w) return E(w.replace('bash: ', 'touch: cannot touch ')); } } return R(); }
    case 'tee': {
      const append = /a/.test(flags);
      let err = '';
      for (const a of rest) { const w = writeTo(S, absPath(S, a), stdin || '', append, asRoot); if (w) err += w.replace(/^bash: /, 'tee: '); else P.log(L, 'write', { host: S.name, path: absPath(S, a) }); }
      return { out: stdin || '', err, code: err ? 1 : 0 };
    }
    case 'cp': case 'mv': {
      if (rest.length < 2) return E(`${cmd}: missing destination file operand after '${rest[0] || ''}'`);
      const src = absPath(S, rest[0]), dst0 = absPath(S, rest[1]);
      if (!H.files[src]) return E(`${cmd}: cannot stat '${rest[0]}': No such file or directory`);
      if (!canRead(S, src, asRoot)) return E(`${cmd}: cannot open '${rest[0]}' for reading: Permission denied`);
      const dst = P.dirExists(L, S.name, dst0) ? dst0 + '/' + src.split('/').pop() : dst0;
      if (!canWrite(S, dst, asRoot)) return E(`${cmd}: cannot create regular file '${rest[1]}': Permission denied`);
      H.files[dst] = Object.assign(P.clone(H.files[src]), { owner: isRoot(S, asRoot) ? 'root' : S.user });
      if (cmd === 'mv') delete H.files[src];
      return R();
    }
    case 'rm': {
      let err = '';
      for (const a of rest) {
        const p = absPath(S, a);
        if (!H.files[p]) { if (P.dirExists(L, S.name, p)) { if (/r/.test(flags)) { if (!isRoot(S, asRoot)) { err += `rm: cannot remove '${a}': Permission denied\n`; continue; } H.dirs = H.dirs.filter(d => d !== p && !d.startsWith(p + '/')); Object.keys(H.files).filter(f => f.startsWith(p + '/')).forEach(f => delete H.files[f]); continue; } err += `rm: cannot remove '${a}': Is a directory\n`; continue; } if (!/f/.test(flags)) err += `rm: cannot remove '${a}': No such file or directory\n`; continue; }
        if (!isRoot(S, asRoot) && !p.startsWith(home(S) + '/') && !p.startsWith('/tmp/')) { err += `rm: cannot remove '${a}': Permission denied\n`; continue; }
        delete H.files[p]; P.log(L, 'rm', { host: S.name, path: p });
      }
      return { out: '', err, code: err ? 1 : 0 };
    }
    case 'chmod': {
      const [mode, ...files] = rest;
      if (!mode || !files.length) return E(`chmod: missing operand`);
      for (const a of files) {
        const p = absPath(S, a), f = H.files[p];
        if (!f) return E(`chmod: cannot access '${a}': No such file or directory`);
        if (!isRoot(S, asRoot) && f.owner !== S.user) return E(`chmod: changing permissions of '${a}': Operation not permitted`);
        if (/^[0-7]{3,4}$/.test(mode)) f.mode = mode.padStart(4, '0');
        else if (/^[ugoa]*[+-=][rwx]+$/.test(mode)) { const d = f.mode.split('').map(Number); const m = /^([ugoa]*)([+-=])([rwx]+)$/.exec(mode); const bits = (m[3].includes('r') ? 4 : 0) + (m[3].includes('w') ? 2 : 0) + (m[3].includes('x') ? 1 : 0); const who = m[1] || 'a'; [['u', 1], ['g', 2], ['o', 3]].forEach(([w, i]) => { if (who.includes(w) || who.includes('a')) d[i] = m[2] === '+' ? d[i] | bits : m[2] === '-' ? d[i] & ~bits : bits; }); f.mode = d.join(''); }
        else return E(`chmod: invalid mode: ‘${mode}’`);
        P.log(L, 'chmod', { host: S.name, path: p, mode: f.mode });
      }
      return R();
    }
    case 'chown': {
      const [spec, ...files] = rest;
      if (!isRoot(S, asRoot)) return E(`chown: changing ownership of '${files[0]}': Operation not permitted`);
      const [o, g] = spec.split(':');
      for (const a of files) { const f = H.files[absPath(S, a)]; if (!f) return E(`chown: cannot access '${a}': No such file or directory`); if (o) f.owner = o; f.group = g === '' ? o : g || f.group; }
      return R();
    }
    case 'grep': {
      const pat = rest[0];
      if (pat == null) return E('Usage: grep [OPTION]... PATTERNS [FILE]...', 2);
      const re = new RegExp(/F/.test(flags) ? pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : pat.replace(/\\\|/g, '|'), /i/.test(flags) ? 'i' : '');
      const files = rest.slice(1);
      const srcs = files.length ? files.map(a => { const p = absPath(S, a); const f = H.files[p]; if (!f) return { a, err: `grep: ${a}: No such file or directory\n` }; if (!canRead(S, p, asRoot) || (p.startsWith('/etc/sudoers') && !isRoot(S, asRoot))) return { a, err: `grep: ${a}: Permission denied\n` }; return { a, c: f.c }; }) : [{ a: '', c: stdin || '' }];
      let out = '', err = '';
      for (const s of srcs) {
        if (s.err) { err += s.err; continue; }
        s.c.split('\n').forEach((l, i) => { if (l === '' && i === s.c.split('\n').length - 1) return; if (re.test(l) !== /v/.test(flags)) out += (files.length > 1 ? s.a + ':' : '') + (/n/.test(flags) ? (i + 1) + ':' : '') + l + '\n'; });
      }
      return { out, err, code: out ? 0 : err ? 2 : 1 };
    }
    case 'head': case 'tail': {
      const ni = args.indexOf('-n'); const n = ni >= 0 ? Number(args[ni + 1]) : 10;
      const files = rest.filter((a, i) => !(ni >= 0 && args[ni + 1] === a));
      const src = files.length ? (H.files[absPath(S, files[0])] || {}).c : stdin;
      if (src == null) return E(`${cmd}: cannot open '${files[0]}' for reading: No such file or directory`);
      const ls = src.replace(/\n$/, '').split('\n');
      return R((cmd === 'head' ? ls.slice(0, n) : ls.slice(-n)).join('\n') + '\n');
    }
    case 'wc': { const src = rest.length ? (H.files[absPath(S, rest[0])] || {}).c || '' : stdin || ''; const n = src ? src.replace(/\n$/, '').split('\n').length : 0; return R(/l/.test(flags) ? `${n}${rest[0] ? ' ' + rest[0] : ''}\n` : `${n} ${src.split(/\s+/).filter(Boolean).length} ${src.length}\n`); }
    case 'sort': return R((stdin || '').replace(/\n$/, '').split('\n').sort().join('\n') + '\n');
    case 'diff': { const [a, b] = rest.map(x => (H.files[absPath(S, x)] || {}).c || ''); return a === b ? R() : R(`< ${a.trim()}\n---\n> ${b.trim()}\n`, 1); }
    case 'find': { const base = absPath(S, rest[0] || '.'); const ni = args.indexOf('-name'); const re = ni >= 0 ? new RegExp('^' + args[ni + 1].replace(/\./g, '\\.').replace(/\*/g, '.*') + '$') : null; return R(Object.keys(H.files).concat(H.dirs).filter(p => (p + '/').startsWith(base + '/') && (!re || re.test(p.split('/').pop()))).sort().join('\n') + '\n'); }
    case 'sed': return E('sed: édition en place non prise en charge par le simulateur : utilise tee, ou rm puis un nouveau fichier.');
    case 'vim': case 'vi': case 'nano': case 'less': case 'more': return E(`${cmd}: éditeur interactif non disponible dans le simulateur. Utilise cat, tee, echo ou un heredoc <<'EOF'.`);
    case 'sudoedit': return asRoot ? R() : E('sudoedit: éditeur interactif non disponible dans le simulateur (la règle sudoedit reste évaluée par sudo -l).');
    case 'sudo': return sudo(S, args, stdin);
    case 'su': {
      if (!asRoot) {
        S.pending = pw => {
          const a = P.vAccount(L, S.name + '-root');
          if (a && a.checkout && a.checkout.by === 'quentin' && pw.trim()) { S.stack.push({ user: S.user, cwd: S.cwd }); S.user = 'root'; S.cwd = '/root'; P.log(L, 'su-root', { host: S.name }); return {}; }
          return { out: 'su: Authentication failure' };
        };
        return { ask: 'Password: ', secret: true };
      }
      S.stack.push({ user: S.user, cwd: S.cwd }); S.user = 'root'; S.cwd = '/root'; return R();
    }
    case 'bash': case 'sh': if (asRoot) { S.stack.push({ user: S.user, cwd: S.cwd }); S.user = 'root'; return R(); } return R();
    case 'visudo': return visudo(S, args, asRoot);
    case 'sshd': case '/usr/sbin/sshd': return sshd(S, args, asRoot);
    case 'systemctl': return systemctl(S, args, asRoot);
    case 'journalctl': return journalctl(S, args, asRoot);
    case 'ssh-keygen': return sshKeygen(S, args, asRoot, stdin);
    case 'ssh': return ssh(S, args);
    case 'scp': return scp(S, args, asRoot);
    case 'nginx': case '/usr/sbin/nginx': return asRoot ? (/t/.test(flags) ? E('nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful', 0) : R()) : E('nginx: [alert] could not open error log file: open() "/var/log/nginx/error.log" failed (13: Permission denied)');
    case 'pamctl': return pamctl(S, args);
  }
  if (cmd.includes('=') && /^\w+=/.test(cmd)) { const m = /^(\w+)=(.*)$/.exec(cmd); S.env[m[1]] = m[2]; return R(); }
  return E(`bash: ${cmd}: command not found`, 127);
}
/* sudo : vérifie les sources sudoers, l'autorisation et le délai de l'horodatage */
function sudo(S, args, stdin) {
  const L = S.L, H = L.lx[S.name];
  if (S.user === 'root') return shCmd(S, args.filter(a => a !== '-E'), stdin, true);
  const parse = P.sudoParse(L, S.name);
  if (parse.errors.length) {
    const e = parse.errors[0];
    return E(`${e.file}:${e.line}:1: syntax error\n${e.text}\n^\nsudo: parse error in ${e.file} near line ${e.line}\nsudo: no valid sudoers sources found, quitting\nsudo: error initializing audit plugin sudoers_audit`);
  }
  if (args[0] === '-l' || args[0] === '-ll' || (args[0] === '-U' && args[2] === '-l') || (args[0] === '-l' && args[1] === '-U')) {
    const ui = args.indexOf('-U'); const u = ui >= 0 ? args[ui + 1] : S.user;
    if (ui >= 0 && !P.sudoAllowed(L, S.name, S.user, '/usr/bin/bash').ok) return E(`Sorry, user ${S.user} is not allowed to list privileges for ${u} on ${S.name}.`);
    if (!H.users[u]) return E(`sudo: unknown user ${u}`);
    return sudoList(S, u);
  }
  if (args[0] === '-i' || (args[0] === '-s')) { args = ['bash']; }
  let a = args.slice();
  while (a[0] === '-E' || a[0] === '-H') a.shift();
  if (a[0] === '-u') a = a.slice(2);
  if (!a.length) return E('usage: sudo -h | -K | -k | -V\nusage: sudo [-ABbEHnPS] [-C num] [-D directory] [-g group] [-h host] [-p prompt] [-R directory] [-T timeout] [-u user] [VAR=value] [-i | -s] [command [arg ...]]');
  const path = a[0] === 'sudoedit' ? 'sudoedit' : a[0].startsWith('/') ? a[0] : WHICH[a[0]];
  if (!path) return E(`sudo: ${a[0]}: command not found`);
  const cmdline = [path].concat(a.slice(1)).join(' ');
  const ok = P.sudoAllowed(L, S.name, S.user, cmdline);
  if (!ok.ok) { P.journal(L, S.name, 'sudo', `${S.user} : command not allowed ; TTY=pts/0 ; PWD=${S.cwd} ; USER=root ; COMMAND=${cmdline}`); return E(`Sorry, user ${S.user} is not allowed to execute '${cmdline}' as root on ${S.name}.`); }
  const run = () => {
    S.sudoTs = L.now;
    P.journal(L, S.name, 'sudo', `${S.user} : TTY=pts/0 ; PWD=${S.cwd} ; USER=root ; COMMAND=${cmdline}`);
    if (a[0] === 'bash' || args[0] === '-i') { S.stack.push({ user: S.user, cwd: S.cwd }); S.user = 'root'; S.cwd = '/root'; return R(); }
    return shCmd(S, a, stdin, true);
  };
  if (!ok.nopasswd && L.now - S.sudoTs > 15) {
    S.pending = pw => { if (!pw.trim()) return { out: 'sudo: 1 incorrect password attempt' }; const r = run(); return { out: ((r.err || '') + (r.out || '')).replace(/\n$/, ''), clear: r.clear }; };
    return { ask: `[sudo] password for ${S.user}: `, secret: true };
  }
  return run();
}
function sudoList(S, u) {
  const L = S.L, parse = P.sudoParse(L, S.name), H = L.lx[S.name];
  const groupsOf = x => Object.keys(H.groups).filter(g => H.groups[g].includes(x));
  const match = w => w === 'ALL' || w === u || (w.startsWith('%') && groupsOf(u).includes(w.slice(1)));
  const rules = parse.rules.filter(r => r.who.some(match));
  const defs = parse.defaults.filter(d => !d.scope || d.scope === ':' + u || groupsOf(u).some(g => d.scope === ':%' + g)).map(d => d.v.replace(/:/g, '\\:').replace(/"/g, ''));
  if (!rules.length) return R(`User ${u} is not allowed to run sudo on ${S.name}.\n`);
  const lines = rules.map(r => `    (${r.runas}) ${r.cmds.map(c => (c.tags.NOPASSWD ? 'NOPASSWD: ' : '') + (parse.aliases[c.spec] ? parse.aliases[c.spec].items.join(', ') : c.spec)).join(', ')}`);
  return R(`Matching Defaults entries for ${u} on ${S.name}:\n    ${defs.join(', ')}\n\nUser ${u} may run the following commands on ${S.name}:\n${lines.join('\n')}\n`);
}
function visudo(S, args, asRoot) {
  const L = S.L, H = L.lx[S.name];
  if (!asRoot) return E('visudo: /etc/sudoers: Permission denied');
  const fi = args.indexOf('-f'), cf = args.indexOf('-cf');
  const file = cf >= 0 ? args[cf + 1] : fi >= 0 ? args[fi + 1] : null;
  if (!args.some(a => /^-c/.test(a) || a === '--check')) return E('visudo: éditeur interactif non disponible dans le simulateur. Écris le fichier dans /etc/sudoers.d puis valide-le avec visudo -c ou visudo -cf <fichier>.');
  const parse = P.sudoParse(L, S.name);
  P.log(L, 'visudo', { host: S.name, file: file || 'all', ok: !parse.errors.length });
  if (file) {
    const p = absPath(S, file);
    if (!H.files[p]) return E(`visudo: unable to open ${file}: No such file or directory`);
    const errs = parse.errors.filter(e => e.file === p);
    const tmp = Object.assign({}, L, { lx: Object.assign({}, L.lx, { [S.name]: Object.assign({}, H, { files: { '/etc/sudoers': { c: H.files[p].c + '\n', mode: '0440', owner: 'root', group: 'root' } } }) }) });
    const own = P.sudoParse(tmp, S.name).errors;
    if (errs.length || own.length) { const e = errs[0] || own[0]; return E(`${p}:${e.line}:1: syntax error\n${e.text}\n^`); }
    return R(`${p}: parsed OK\n`);
  }
  if (parse.errors.length) { const e = parse.errors[0]; return E(`${e.file}:${e.line}:1: syntax error\n${e.text}\n^`); }
  const perm = parse.perms[0];
  const okLines = parse.files.map(f => `${f}: parsed OK`).join('\n') + '\n';
  if (perm) return { out: '', code: 1, err: `${perm.file}: ${perm.mode ? 'bad permissions, should be mode 0440' : 'wrong owner (uid, gid) should be (0, 0)'}\n` };
  return R(okLines);
}
function sshd(S, args, asRoot) {
  const L = S.L;
  if (args.includes('-t')) {
    if (!asRoot) return E('sshd: no hostkeys available -- exiting.');
    const errs = P.sshdTest(L, S.name);
    P.log(L, 'sshd-t', { host: S.name, ok: !errs.length });
    return errs.length ? E(errs.join('\n'), 255) : R();
  }
  if (args.includes('-T')) {
    if (!asRoot) return E('sshd: no hostkeys available -- exiting.');
    const r = P.sshdParse(L, S.name);
    if (r.errors.length) return E(r.errors.join('\n'), 255);
    const c = r.cfg;
    const d = { port: '22', permitrootlogin: 'without-password', pubkeyauthentication: 'yes', passwordauthentication: 'yes', authorizedkeysfile: '.ssh/authorized_keys .ssh/authorized_keys2', trustedusercakeys: 'none', authorizedprincipalsfile: 'none', revokedkeys: 'none', usepam: 'no', x11forwarding: 'no', loglevel: 'INFO', maxauthtries: '6', kbdinteractiveauthentication: 'yes' };
    const all = Object.assign({}, d, c);
    if (all.permitrootlogin === 'prohibit-password') all.permitrootlogin = 'without-password';
    return R(Object.keys(all).filter(k => k !== 'include' && k !== 'acceptenv' && k !== 'subsystem').sort().map(k => `${k} ${Array.isArray(all[k]) ? all[k].join(' ') : all[k]}`).join('\n') + '\n');
  }
  return E('sshd re-exec requires execution with an absolute path');
}
function systemctl(S, args, asRoot) {
  const L = S.L, H = L.lx[S.name];
  const verb = args.find(a => !a.startsWith('-')), unit = (args.filter(a => !a.startsWith('-'))[1] || '').replace(/\.service$/, '');
  const unitName = unit === 'sshd' ? 'ssh' : unit;
  if (!verb) return E('systemctl: requires a verb');
  if (['status', 'is-active', 'is-enabled', 'cat', 'show'].includes(verb)) {
    if (!H.services[unitName]) return E(`Unit ${unit}.service could not be found.`, 4);
    if (verb === 'is-active') return R(H.services[unitName] + '\n', H.services[unitName] === 'active' ? 0 : 3);
    if (verb === 'is-enabled') return R('enabled\n');
    const pid = H.ssh.pid;
    const jr = H.journal.filter(j => j.unit === unitName).slice(-3).map(j => `${P.syslog(j.t)} ${S.name} sshd[${pid + 400}]: ${j.msg}`);
    return R([`● ${unitName}.service - ${unitName === 'ssh' ? 'OpenBSD Secure Shell server' : unitName === 'nginx' ? 'A high performance web server and a reverse proxy server' : 'Regular background program processing daemon'}`,
      `     Loaded: loaded (/usr/lib/systemd/system/${unitName}.service; enabled; preset: enabled)`,
      `     Active: ${H.services[unitName] === 'active' ? 'active (running)' : 'failed (Result: exit-code)'} since Mon 2026-12-14 06:12:03 CET; ${Math.round((L.now + 110) / 60)}h ago`,
      `       Docs: man:sshd(8)`, `             man:sshd_config(5)`,
      `   Main PID: ${pid} (sshd)`, `      Tasks: 1 (limit: 4596)`, `     Memory: 3.1M (peak: 4.6M)`, `        CPU: 412ms`,
      `     CGroup: /system.slice/${unitName}.service`, `             └─${pid} "sshd: /usr/sbin/sshd -D [listener] 0 of 10-100 startups"`, '', ...jr].join('\n') + '\n', H.services[unitName] === 'active' ? 0 : 3);
  }
  if (!asRoot) return E(`Failed to ${verb} ${unit}.service: Interactive authentication required.\nSee system logs and 'systemctl status ${unit}.service' for details.`);
  if (!H.services[unitName]) return E(`Failed to ${verb} ${unit}.service: Unit ${unit}.service not found.`, 5);
  if (unitName === 'ssh' && ['reload', 'restart', 'reload-or-restart', 'try-reload-or-restart'].includes(verb)) {
    const ok = P.sshdReload(L, S.name);
    if (!ok) {
      if (verb === 'restart') H.services.ssh = 'failed';
      P.journal(L, S.name, 'ssh', P.sshdTest(L, S.name)[0]);
      return E(`Job for ssh.service failed because the control process exited with error code.\nSee "systemctl status ssh.service" and "journalctl -xeu ssh.service" for details.`);
    }
    H.services.ssh = 'active';
    P.journal(L, S.name, 'ssh', verb === 'restart' ? 'Server listening on 0.0.0.0 port 22.' : 'Received SIGHUP; restarting.');
    P.log(L, 'sshd-reload', { host: S.name });
    return R();
  }
  if (['reload', 'restart', 'start', 'stop'].includes(verb)) { H.services[unitName] = verb === 'stop' ? 'inactive' : 'active'; return R(); }
  return E(`Unknown command verb '${verb}'.`);
}
function journalctl(S, args, asRoot) {
  const L = S.L, H = L.lx[S.name];
  const ui = args.indexOf('-u'), unit = ui >= 0 ? args[ui + 1].replace(/\.service$/, '').replace(/^sshd$/, 'ssh') : null;
  const ni = args.indexOf('-n'), n = ni >= 0 ? Number(args[ni + 1]) : 50;
  if (!asRoot && !(H.groups.adm || []).includes(S.user) && S.user !== 'root') {
    if (!(H.groups.sudo || []).includes(S.user)) return R('Hint: You are currently not seeing messages from other users and the system.\n      Users in groups \'adm\', \'systemd-journal\' can see all messages.\n');
  }
  const rows = H.journal.filter(j => !unit || j.unit === unit || (unit === 'ssh' && j.unit === 'sshd')).slice(-n);
  if (!rows.length) return R('-- No entries --\n');
  return R(rows.map(j => `${P.syslog(j.t)} ${S.name} ${j.unit === 'sudo' ? 'sudo' : 'sshd'}[${H.ssh.pid + (P.hash(j.t) % 900)}]: ${j.msg}`).join('\n') + '\n');
}
/* ssh-keygen : génération, signature de certificats, KRL */
function parseValidity(L, v) {
  if (!v) return { from: -1e12, to: 1e12 };
  if (v === 'always:forever') return { from: -1e12, to: 1e12 };
  const unit = s => { const m = /^([+-])(\d+)([mhdw]?)$/.exec(s); if (!m) return null; const k = { m: 1, h: HOUR, d: DAY, w: 7 * DAY, '': 1 }[m[3]]; return (m[1] === '-' ? -1 : 1) * Number(m[2]) * k; };
  const parts = v.split(':');
  if (parts.length === 1) { const d = unit(v); if (d == null) return null; return { from: L.now, to: L.now + d }; }
  const a = unit(parts[0]), b = unit(parts[1]);
  if (a == null || b == null) return null;
  return { from: L.now + a, to: L.now + b };
}
function sshKeygen(S, args, asRoot, stdin) {
  const L = S.L, H = L.lx[S.name];
  const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
  const has = k => args.includes(k);
  const optKeys = ['-t', '-b', '-f', '-C', '-N', '-s', '-I', '-n', '-V', '-z', '-O'];
  const pos = args.filter((a, i) => !a.startsWith('-') && !optKeys.includes(args[i - 1]));
  const readable = p => H.files[p] && canRead(S, p, asRoot);
  if (has('-L')) {
    const p = absPath(S, opt('-f') || pos[0]);
    const f = H.files[p];
    if (!f) return E(`ssh-keygen: ${opt('-f')}: No such file or directory`, 255);
    if (!f.meta || f.meta.kind !== 'cert') return E(`ssh-keygen: ${p}: not a certificate`, 255);
    const c = f.meta;
    P.log(L, 'cert-show', { host: S.name, path: p });
    const ts = x => (x === 1e12 ? 'forever' : x === -1e12 ? 'always' : P.local(x));
    return R([`${p}:`, `        Type: ${c.keyType === 'rsa' ? 'ssh-rsa-cert-v01@openssh.com' : 'ssh-ed25519-cert-v01@openssh.com'} user certificate`, `        Public key: ${c.keyType === 'rsa' ? 'RSA-CERT' : 'ED25519-CERT'} ${c.keyFp}`, `        Signing CA: ED25519 ${c.caFp} (using ssh-ed25519)`, `        Key ID: "${c.keyId}"`, `        Serial: ${c.serial}`, `        Valid: ${c.from === -1e12 && c.to === 1e12 ? 'forever' : `from ${ts(c.from)} to ${ts(c.to)}`}`, '        Principals: ', ...c.principals.map(x => '                ' + x), '        Critical Options: ' + (c.force ? '' : '(none)'), ...(c.force ? [`                force-command ${c.force}`] : []), '        Extensions: ', ...c.ext.map(x => '                ' + x)].join('\n') + '\n');
  }
  if (has('-l')) {
    const p = absPath(S, opt('-f') || pos[0]);
    const f = H.files[p];
    if (!f || !f.meta) return E(`${opt('-f')} is not a public key file.`, 255);
    const m = f.meta;
    return R(`${m.type === 'rsa' || m.keyType === 'rsa' ? 3072 : 256} ${m.fp || m.keyFp} ${m.comment || ''} (${m.kind === 'cert' ? 'ED25519-CERT' : (m.type || 'ed25519').toUpperCase()})\n`);
  }
  if (has('-y')) { const p = absPath(S, opt('-f')); const f = H.files[p]; if (!f) return E(`${opt('-f')}: No such file or directory`, 255); if (!readable(p)) return E(`Load key "${opt('-f')}": Permission denied`, 255); return R((H.files[p + '.pub'] || {}).c || ''); }
  if (has('-Q')) {
    const krl = absPath(S, opt('-f'));
    if (!H.files[krl] || !H.files[krl].meta || H.files[krl].meta.kind !== 'krl') return E(`ssh-keygen: open ${opt('-f')}: No such file or directory`, 255);
    let out = '', code = 0;
    for (const a of pos) { const p = absPath(S, a), f = H.files[p]; if (!f || !f.meta) { out += `${a}: unreadable\n`; continue; } const rev = P.krlRevoked(L, S.name, krl, f.meta.kind === 'cert' ? f.meta : null, f.meta.kind === 'cert' ? f.meta.keyFp : f.meta.fp); if (rev) code = 1; out += `${a}${f.meta.comment ? ' (' + f.meta.comment + ')' : ''}: ${rev ? 'REVOKED' : 'ok'}\n`; }
    return R(out, code);
  }
  if (has('-k')) {
    const p = absPath(S, opt('-f'));
    if (!p || !opt('-f')) return E('ssh-keygen: -k requires -f krl_file', 255);
    if (!canWrite(S, p, asRoot)) return E(`ssh-keygen: open ${opt('-f')}: Permission denied`, 255);
    const caPath = opt('-s') ? absPath(S, opt('-s')) : null;
    const ca = caPath ? H.files[caPath] : null;
    if (caPath && (!ca || !ca.meta)) return E(`ssh-keygen: Cannot load CA public key ${opt('-s')}: No such file or directory`, 255);
    const prev = has('-u') && H.files[p] && H.files[p].meta && H.files[p].meta.kind === 'krl' ? H.files[p].meta : { kind: 'krl', keys: [], serials: [], ids: [], version: 0 };
    const meta = P.clone(prev);
    for (const a of pos) {
      const fp = absPath(S, a), f = H.files[fp];
      if (!f) return E(`ssh-keygen: ${a}: No such file or directory`, 255);
      if (f.meta && f.meta.kind === 'cert') { meta.serials.push({ ca: f.meta.caFp, serial: f.meta.serial }); continue; }
      if (f.meta && f.meta.kind === 'pub') { meta.keys.push(f.meta.fp); continue; }
      for (const l of f.c.split('\n').map(x => x.trim()).filter(x => x && !x.startsWith('#'))) {
        const m = /^(serial|id|key|sha256):\s*(.+)$/i.exec(l);
        if (!m) return E(`ssh-keygen: ${a}:1: unsupported KRL specification`, 255);
        if (/serial|id/i.test(m[1]) && !ca) return E(`ssh-keygen: ${a}: revoking certificates by ${low(m[1])} requires specification of a CA key`, 255);
        if (same(m[1], 'serial')) meta.serials.push({ ca: ca.meta.fp, serial: Number(m[2]) });
        else if (same(m[1], 'id')) meta.ids.push({ ca: ca.meta.fp, id: m[2].trim() });
        else meta.keys.push(m[2].startsWith('SHA256:') ? m[2].trim() : 'SHA256:' + m[2].trim());
      }
    }
    meta.version = Number(opt('-z') || prev.version + 1);
    H.files[p] = { c: 'SSHKRL\n' + P.b64('krl' + JSON.stringify(meta), 48) + '\n', mode: '0644', owner: isRoot(S, asRoot) ? 'root' : S.user, group: 'root', meta };
    P.log(L, 'krl', { host: S.name, path: p, serials: meta.serials.map(x => x.serial) });
    return R();
  }
  if (has('-s')) {
    const caPath = absPath(S, opt('-s'));
    const ca = H.files[caPath];
    if (!ca) return E(`ssh-keygen: Cannot load CA key ${opt('-s')}: No such file or directory`, 255);
    if (!readable(caPath)) return E(`Load key "${opt('-s')}": Permission denied`, 255);
    if (!ca.meta || ca.meta.kind !== 'priv') return E(`ssh-keygen: Cannot load CA key ${opt('-s')}: invalid format`, 255);
    const id = opt('-I');
    if (!id) return E('ssh-keygen: Must specify key id (-I) when certifying', 255);
    if (!pos.length) return E('usage: ssh-keygen -s ca_key -I certificate_identity [-h] [-U]\n                  [-D pkcs11_provider] [-n principals] [-O option]\n                  [-V validity_interval] [-z serial_number] file ...', 255);
    const val = parseValidity(L, opt('-V'));
    if (!val) return E(`ssh-keygen: Invalid relative certificate time ${opt('-V')}`, 255);
    let out = '';
    for (const a of pos) {
      const kp = absPath(S, a), k = H.files[kp];
      if (!k || !k.meta || k.meta.kind !== 'pub') return E(`ssh-keygen: load pubkey "${a}": No such file or directory`, 255);
      const certPath = kp.replace(/\.pub$/, '') + '-cert.pub';
      if (!canWrite(S, certPath, asRoot)) return E(`ssh-keygen: Unable to save public key to ${certPath}: Permission denied`, 255);
      const serial = opt('-z') != null ? Number(opt('-z')) : 0;
      const principals = (opt('-n') || '').split(',').filter(Boolean);
      const fo = args.map((x, i) => (args[i - 1] === '-O' ? x : null)).filter(Boolean);
      const force = (fo.find(o => /^force-command=/.test(o)) || '').replace('force-command=', '');
      const ext = fo.includes('clear') ? fo.filter(o => /^permit-/.test(o)) : ['permit-X11-forwarding', 'permit-agent-forwarding', 'permit-port-forwarding', 'permit-pty', 'permit-user-rc'].filter(e => !fo.includes('no-' + e.replace('permit-', '').replace('X11', 'x11')));
      const meta = { kind: 'cert', type: 'user', keyId: id, serial, principals, from: val.from, to: val.to, caFp: ca.meta.fp, keyFp: k.meta.fp, ext, keyType: k.meta.type, force: force || null, comment: k.meta.comment };
      H.files[certPath] = { c: `ssh-${k.meta.type}-cert-v01@openssh.com AAAA${P.b64('cert' + serial + id, 70)} ${k.meta.comment}\n`, mode: '0644', owner: isRoot(S, asRoot) ? 'root' : S.user, group: isRoot(S, asRoot) ? 'root' : S.user, meta };
      L.lx.serial = Math.max(L.lx.serial || 0, serial);
      P.log(L, 'cert-sign', { host: S.name, id, serial, principals: principals.join(','), hours: (val.to - val.from) / HOUR });
      const ts = x => (x === 1e12 ? 'forever' : P.local(x));
      out += `Signed user key ${certPath}: id "${id}" serial ${serial} for ${principals.join(',') || '(none)'} valid ${val.to === 1e12 ? 'forever' : `from ${ts(val.from)} to ${ts(val.to)}`}\n`;
    }
    return { out: '', err: out, code: 0 };
  }
  /* Génération de paire de clés */
  const type = opt('-t') || 'ed25519';
  if (!['ed25519', 'rsa', 'ecdsa'].includes(type)) return E(`unknown key type ${type}`, 255);
  const f = opt('-f');
  if (!f) return E('ssh-keygen: génération interactive non prise en charge : précise -f <fichier>.', 255);
  const p = absPath(S, f);
  if (!P.dirExists(L, S.name, P.parentDir(p))) return E(`Saving key "${f}" failed: No such file or directory`, 255);
  if (!canWrite(S, p, asRoot)) return E(`Saving key "${f}" failed: Permission denied`, 255);
  const gen = () => {
    const comment = opt('-C') || `${asRoot ? 'root' : S.user}@${S.name}`;
    const fp = P.fp(p + L.now);
    H.files[p] = { c: '-----BEGIN OPENSSH PRIVATE KEY-----\n' + (P.b64('priv' + p + L.now, 324).match(/.{1,70}/g).join('\n')) + '\n-----END OPENSSH PRIVATE KEY-----\n', mode: '0600', owner: isRoot(S, asRoot) ? 'root' : S.user, group: isRoot(S, asRoot) ? 'root' : S.user, meta: { kind: 'priv', type, fp, comment, pass: !!opt('-N') } };
    H.files[p + '.pub'] = { c: P.keyLine(type === 'rsa' ? 'rsa' : 'ed25519', p + L.now, comment) + '\n', mode: '0644', owner: isRoot(S, asRoot) ? 'root' : S.user, group: isRoot(S, asRoot) ? 'root' : S.user, meta: { kind: 'pub', type, fp, comment } };
    P.log(L, 'keygen', { host: S.name, path: p });
    /* Dessin « drunken bishop » d'OpenSSH (sshkey_fingerprint_randomart) calculé sur l'empreinte */
    const AUG = ' .o+=*BOX@%&#/^SE', bytes = [];
    const B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    let acc = 0, nb = 0;
    for (const ch of fp.slice(7)) { acc = (acc << 6) | B.indexOf(ch); nb += 6; if (nb >= 8) { nb -= 8; bytes.push((acc >> nb) & 255); } }
    const grid = Array.from({ length: 9 }, () => Array(17).fill(0));
    let x = 8, y = 4;
    for (const by of bytes) for (let b = 0; b < 4; b++) {
      const v = by >> (2 * b);
      x = Math.max(0, Math.min(16, x + (v & 1 ? 1 : -1)));
      y = Math.max(0, Math.min(8, y + (v & 2 ? 1 : -1)));
      if (grid[y][x] < 14) grid[y][x]++;
    }
    grid[4][8] = 15; grid[y][x] = 16;
    const art = grid.map(row => '|' + row.map(c => AUG[c]).join('') + '|');
    return `Generating public/private ${type} key pair.\nYour identification has been saved in ${p}\nYour public key has been saved in ${p}.pub\nThe key fingerprint is:\n${fp} ${comment}\nThe key's randomart image is:\n+--[${type === 'rsa' ? 'RSA 3072' : 'ED25519 256'}]--+\n${art.join('\n')}\n+----[SHA256]-----+\n`;
  };
  if (H.files[p]) {
    S.pending = ans => (/^y/i.test(ans.trim()) ? { out: gen().replace(/\n$/, '') } : {});
    return { ask: `${p} already exists.\nOverwrite (y/n)? ` };
  }
  if (opt('-N') === undefined) {
    S.pending = pw => { S.pending = () => ({ out: gen().replace(/\n$/, '') }); return { ask: 'Enter same passphrase again: ', secret: true }; };
    return { ask: 'Enter passphrase for "' + p + '" (empty for no passphrase): ', secret: true, out: `Generating public/private ${type} key pair.` };
  }
  return R(gen());
}
function ssh(S, args) {
  const L = S.L;
  const optKeys = ['-i', '-o', '-p', '-l', '-J'];
  const pos = args.filter((a, i) => !a.startsWith('-') && !optKeys.includes(args[i - 1]));
  if (!pos.length) return E('usage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] [-B bind_interface] [-b bind_address]\n           [-c cipher_spec] [-D [bind_address:]port] [-E log_file]\n           [-e escape_char] [-F configfile] [-I pkcs11] [-i identity_file]\n           [-J destination] [-L address] [-l login_name] [-m mac_spec]\n           [-O ctl_cmd] [-o option] [-P tag] [-p port] [-R address]\n           [-S ctl_path] [-W host:port] [-w local_tun[:remote_tun]]\n           destination [command [argument ...]]', 255);
  let [dest, ...cmd] = pos;
  let login = S.user, hostName = dest;
  if (dest.includes('@')) [login, hostName] = dest.split('@');
  if (args.includes('-l')) login = args[args.indexOf('-l') + 1];
  hostName = hostName.replace(/\.aurora\.local$/, '');
  if (!L.lx[hostName] || hostName === S.name) return E(hostName === S.name ? `ssh: déjà connecté à ${S.name}.` : `ssh: Could not resolve hostname ${hostName}: Name or service not known`, 255);
  const useCert = !args.some((a, i) => args[i - 1] === '-o' && /^CertificateFile=none$/i.test(a));
  const cred = S.user === 'quentin' || S.user === 'root' ? P.cred(L, 'quentin', useCert) : P.cred(L, 'ondalis', useCert);
  const r = P.sshAuth(L, hostName, login, cred);
  P.journal(L, hostName, 'ssh', r.ok ? r.how : r.why);
  P.log(L, 'ssh', { from: S.name, to: hostName, login, ok: r.ok, method: r.method });
  if (!r.ok) return E(`${login}@${hostName}: Permission denied (publickey).`, 255);
  if (!cmd.length) return R(`Linux ${hostName} 6.12.57+deb13-amd64 #1 SMP PREEMPT_DYNAMIC Debian 6.12.57-1 (2025-11-05) x86_64\n\nConnexion acceptée (${r.method === 'cert' ? 'certificat' : 'clé publique statique'}). Utilise l’onglet ${hostName} pour travailler sur ce serveur.\nConnection to ${hostName} closed.\n`);
  const T = { L, name: hostName, kind: 'sh', user: login, cwd: (L.lx[hostName].users[login] || {}).home || '/', env: {}, sudoTs: -Infinity, hist: [], stack: [] };
  const rr = shCmd(T, cmd.join(' ').split(/\s+/), '', false);
  if (rr.ask) return E('sudo: a terminal is required to read the password; either use the -S option to read from standard input or configure an askpass helper\nsudo: a password is required');
  return rr;
}
function scp(S, args, asRoot) {
  const L = S.L;
  const pos = args.filter(a => !a.startsWith('-'));
  if (pos.length < 2) return E('usage: scp [-346ABCOpqRrsTv] [-c cipher] [-D sftp_server_path] [-F ssh_config]\n           [-i identity_file] [-J destination] [-l limit] [-o ssh_option]\n           [-P port] [-S program] [-X sftp_option] source ... target', 255);
  const [src, dst] = pos;
  const split = x => { const m = /^(?:([\w.-]+)@)?([\w.-]+):(.*)$/.exec(x); return m ? { user: m[1] || S.user, host: m[2].replace(/\.aurora\.local$/, ''), path: m[3] } : { host: S.name, path: x }; };
  const a = split(src), b = split(dst);
  if ((a.host !== S.name || b.host !== S.name) && asRoot) return E(`root@${a.host !== S.name ? a.host : b.host}: Permission denied (publickey).\nscp: Connection closed`, 255);
  const host = h => L.lx[h];
  if (!host(a.host) || !host(b.host)) return E(`ssh: Could not resolve hostname ${!host(a.host) ? a.host : b.host}: Name or service not known\nscp: Connection closed`, 255);
  const sp = a.host === S.name ? absPath(S, a.path) : a.path, f = host(a.host).files[sp];
  if (!f) return E(`scp: ${sp}: No such file or directory`, 1);
  if (f.mode.slice(-1) === '0' && !asRoot) return E(`scp: open local "${sp}": Permission denied`, 1);
  let dp = b.host === S.name ? absPath(S, b.path) : b.path;
  if (P.dirExists(L, b.host, dp)) dp = dp.replace(/\/$/, '') + '/' + sp.split('/').pop();
  const T = b.host === S.name ? S : { L, name: b.host, user: b.user || S.user, cwd: '/' };
  if (!canWrite(T, dp, asRoot)) return E(`scp: dest open "${dp}": Permission denied\nscp: failed to upload file ${sp} to ${dp}`, 1);
  host(b.host).files[dp] = Object.assign(P.clone(f), { owner: asRoot ? 'root' : S.user, group: asRoot ? 'root' : S.user, mode: '0644' });
  P.log(L, 'scp', { from: a.host, to: b.host, path: dp });
  return R(`${sp.split('/').pop().padEnd(48)}100%  ${String(f.c.length).padStart(4)}    48.2KB/s   00:00\n`);
}
/* pamctl : client en ligne de commande du coffre-fort (outil maison d'Aurora) */
function pamctl(S, args) {
  const L = S.L, me = 'quentin';
  const [verb, ...rest] = args;
  const opt = k => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : undefined; };
  const pos = rest.filter((a, i) => !a.startsWith('--') && !String(rest[i - 1] || '').startsWith('--'));
  const table = (cols, rows) => { const w = cols.map((c, i) => Math.max(c.length, ...rows.map(r => String(r[i]).length))); return [cols.map((c, i) => c.toUpperCase().padEnd(w[i])).join('  '), ...rows.map(r => r.map((x, i) => String(x).padEnd(w[i])).join('  '))].join('\n') + '\n'; };
  try {
    switch (verb) {
      case undefined: case 'help': case '--help':
        return R('pamctl — client du coffre-fort PAM d’Aurora (https://pam.aurora.local)\n\nUsage : pamctl <commande> [options]\n  whoami                         identité Kerberos utilisée\n  safes                          coffres visibles\n  accounts [--safe NOM]          comptes gérés\n  show COMPTE                    détail d’un compte (sans le secret)\n  request COMPTE --reason TXT --ticket INC-xxxx [--minutes N]\n  checkout COMPTE [--reason TXT] emprunter le secret\n  checkin COMPTE                 restituer (rotation si usage unique)\n  rotate COMPTE                  changer le secret maintenant\n  connect COMPTE                 ouvrir une session enregistrée sans voir le secret\n  sessions [--live]              sessions\n  terminate SES-ID               couper une session en cours\n  bg                             état des enveloppes bris de glace\n');
      case 'whoami': return R(`quentin@AURORA.LOCAL (Kerberos) — ${P.PERSONAS[me]}\n`);
      case 'safes': return R(table(['coffre', 'comptes', 'double contrôle', 'tes droits'], Object.values(L.vault.safes).filter(s => P.vCan(L, me, s.name, 'list')).map(s => [s.name, Object.values(L.vault.accounts).filter(a => a.safe === s.name).length, s.approval ? 'oui' : 'non', P.vPerms(L, me, s.name).join(',')])));
      case 'accounts': return R(table(['id', 'coffre', 'adresse', 'utilisateur', 'version', 'rotation', 'état'], Object.values(L.vault.accounts).filter(a => (!opt('--safe') || same(a.safe, opt('--safe'))) && P.vCan(L, me, a.safe, 'list')).map(a => [a.id, a.safe, a.address, a.user, 'v' + a.ver, P.ago(L, a.rotated), a.checkout ? 'emprunté par ' + a.checkout.by : a.status])));
      case 'show': { const a = P.vAccount(L, pos[0]); if (!a) P.vfail('Compte introuvable : ' + pos[0]); const p = L.vault.platforms[a.platform]; return R(`id          : ${a.id}\ncoffre      : ${a.safe}\nplateforme  : ${p.name} (rotation ${p.rotate} j, usage unique ${p.oneTime ? 'oui' : 'non'}, exclusif ${p.exclusive ? 'oui' : 'non'}, enregistrement ${p.record ? 'oui' : 'non'})\nadresse     : ${a.address}\nutilisateur : ${a.user}\nversion     : v${a.ver}\nemprunt     : ${a.checkout ? a.checkout.by + ' depuis ' + P.fr(a.checkout.at) : 'libre'}\n`); }
      case 'request': { const r = P.vRequest(L, me, pos[0], opt('--reason'), opt('--ticket'), Number(opt('--minutes') || 120)); return R(`Demande ${r.id} créée : en attente d’un approbateur du coffre ${P.vAccount(L, pos[0]).safe}.\n`); }
      case 'checkout': { const a = P.vCheckout(L, me, pos[0], opt('--reason')); return R(`Secret de ${a.user}@${a.address} (v${a.ver}) emprunté jusqu’à ${P.fr(a.checkout.until)}.\nLe mot de passe n’est jamais affiché dans le terminal : pamctl l’a placé dans le presse-papiers du bastion pour 30 s.\n`); }
      case 'checkin': { const a = P.vCheckin(L, me, pos[0]); return R(`Compte ${a.id} restitué.${L.vault.platforms[a.platform].oneTime ? ` Rotation à usage unique effectuée : v${a.ver}.` : ''}\n`); }
      case 'rotate': { const a = P.vAccount(L, pos[0]); if (!a) P.vfail('Compte introuvable : ' + pos[0]); if (!P.vCan(L, me, a.safe, 'manage')) P.vfail('Droit « Gérer les comptes » requis.'); P.vRotate(L, a.id, me, 'pamctl'); return R(`Rotation demandée pour ${a.id} : changement sur ${a.address} puis vérification… OK (v${a.ver}).\n`); }
      case 'connect': { const s = P.vConnect(L, me, pos[0]); return R(`Session ${s.id} ouverte vers ${s.target}${s.recorded ? ' (enregistrée)' : ''}. Ferme-la depuis la console du coffre.\n`); }
      case 'sessions': return R(table(['id', 'utilisateur', 'compte', 'cible', 'début', 'état', 'enreg.'], L.vault.sessions.filter(s => !rest.includes('--live') || s.live).map(s => [s.id, s.who, s.account, s.target, P.frShort(s.start), s.live ? 'en cours' : 'terminée', s.recorded ? 'oui' : 'non'])));
      case 'terminate': { const s = P.vTerminate(L, me, pos[0]); return R(`Session ${s.id} de ${s.who} terminée.\n`); }
      case 'bg': return R(table(['enveloppe', 'compte', 'état', 'version', 'dernier test'], Object.values(L.vault.bg).map(b => [b.id, b.account, b.sealed ? 'scellée' : 'OUVERTE', 'v' + b.ver, P.frDate(b.tested)])));
    }
    return E(`pamctl: commande inconnue « ${verb} ». Voir pamctl help.`, 2);
  } catch (e) { if (e.vault) return E('pamctl: ' + e.message, 1); throw e; }
}
function shComplete(S, line) {
  const m = /(\S*)$/.exec(line), w = m[1], pre = line.slice(0, line.length - w.length);
  const words = line.trim().split(/\s+/);
  const first = words.length <= 1 && !/\s$/.test(line);
  const pick = cands => {
    const hits = uniq(cands.filter(c => c.startsWith(w)));
    if (!hits.length) return null;
    if (hits.length === 1) return pre + hits[0] + (hits[0].endsWith('/') ? '' : ' ');
    let p = hits[0];
    for (const h of hits) while (!h.startsWith(p)) p = p.slice(0, -1);
    return p.length > w.length ? pre + p : null;
  };
  if (first) return pick(Object.keys(WHICH).concat(BUILTIN));
  if (words[0] === 'pamctl' && words.length <= 2 && !/\s$/.test(line)) return pick(['whoami', 'safes', 'accounts', 'show', 'request', 'checkout', 'checkin', 'rotate', 'connect', 'sessions', 'terminate', 'bg', 'help']);
  if (words[0] === 'systemctl' && words.length <= 2) return pick(['status', 'reload', 'restart', 'is-active']);
  const base = w.includes('/') ? w.slice(0, w.lastIndexOf('/') + 1) : '';
  const dir = absPath(S, base || '.');
  const names = P.ls(S.L, S.name, dir).map(n => base + n + (P.dirExists(S.L, S.name, (dir === '/' ? '' : dir) + '/' + n) ? '/' : ''));
  return pick(names);
}

/* =====================================================================
   ADAPTATEUR G.ENGINE
   ===================================================================== */
function psSession(L, name) {
  return { L, name, kind: 'ps', cwd: 'C:\\Users\\adm-ql01', vars: Object.create(null), hist: [], cont: '', pending: null, remote: null };
}
G.ENGINE = {
  api: P,
  createLab: P.create,
  snapshot: P.snapshot,
  restore: P.restore,
  session(L, name) {
    L.R[name] = { out: [] };
    return name === 'paw-ql01' ? psSession(L, name) : shSession(L, name);
  },
  prompt: S => (S.kind === 'ps' ? 'PS ' + S.cwd + '> ' : `${S.user}@${S.name}:${S.cwd === '/root' && S.user === 'root' ? '~' : S.cwd.replace(home(S), '~') || '/'}${S.user === 'root' ? '#' : '$'} `),
  exec(S, line) {
    try { return S.kind === 'ps' ? psExec(S, line) : shExec(S, line); }
    catch (e) { return { out: (S.kind === 'ps' ? 'InvalidOperation: ' : 'bash: ') + (e && e.message ? e.message : String(e)) }; }
  },
  complete(S, line) { try { return S.kind === 'ps' ? psComplete(S, line) : shComplete(S, line); } catch (e) { return null; } },
  noHelpKey: true,
  help: (S, line) => (S.kind === 'ps' ? 'Get-Help <cmdlet> pour la syntaxe, Get-Command -Module LAPS pour la liste.' : 'help pour la liste des commandes.'),
  classify(l) {
    if (/^(?:[A-Z][A-Za-z]+-[A-Za-z0-9]+|[a-z.]+): (?!\s)/.test(l) && !/^(Matching|User|Signed|Generating|Your|The key)/.test(l) && /: (\[[\w-]+\] )?(The term|Cannot|A parameter|Missing|Access|Insufficient|Authentication needed|Parameter|Key does not|The specified|The operation|Error|Could not|Invalid|No events|Get-Help could|The GPO|A GPO|The "|The key|The value|The security|The rule|Expressions|Service '|.*must be run|.*failed|.*denied)/i.test(l)) return 'err';
    if (/^(Status: 4\d\d|ErrorCode: |OpenError: |WARNING: |ParserError|InvalidOperation)/.test(l)) return 'err';
    if (/^(sudo: |visudo: |ssh-keygen: |sshd: |pamctl: |Sorry, user|Job for |Failed to |[\w./-]+:\d+:\d+: syntax error|.*bad permissions|.*Permission denied|.*: No such file or directory|.*command not found|su: |scp: |Load key|Saving key|.*Bad configuration option|.*terminating, \d+ bad|\[SC\] .*FAILED|error: )/.test(l)) return 'err';
    if (/(parsed OK$|^\[SC\] ChangeServiceConfig SUCCESS|: ok$|^True$|^Ticket\(s\) purged|^\tTicket\(s\) purged|Signed user key|^Welcome to Microsoft Graph)/.test(l)) return 'okk';
    if (/REVOKED$|^False$/.test(l)) return 'chg';
    if (/^PS [A-Z]:\\/.test(l)) return 'ps';
    return null;
  },
  tabInfo(L, name) {
    if (name === 'paw-ql01') return { ok: true, label: 'PowerShell 7.6 · PAW-QL01 (aurora\\adm-ql01)' };
    const H = L.lx[name];
    const broken = P.sudoParse(L, name).errors.length > 0;
    return { ok: !broken && H.services.ssh === 'active', label: `bash · ${name}.aurora.local (Debian 13)${broken ? ' · sudoers invalide' : ''}` };
  },
  termBanner: 'PowerShell 7.6 sur PAW-QL01, bash Debian 13 sur bastion et web01 (simulés). Tab complète, ↑↓ historique.',
  consoles: L => [
    { id: 'vault', label: 'Coffre-fort PAM', url: 'https://pam.aurora.local/' + (L.ui.route || ''), icon: 'shield', mount: (el, ctx) => P.mountVault(el, ctx) },
    { id: 'pim', label: 'Microsoft Entra · PIM', url: 'https://entra.microsoft.com/#view/Microsoft_Azure_PIMCommon/' + (L.ui.pim || 'Overview'), icon: 'cloud', mount: (el, ctx) => P.mountPim(el, ctx) },
  ],
};
P.ps = { lex, splitTop, runPipeline, render, CMD };
})(typeof window !== 'undefined' ? window : globalThis);

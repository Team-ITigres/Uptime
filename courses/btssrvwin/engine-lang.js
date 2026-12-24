(function (G) {
'use strict';
/* Uptime · Windows Server au quotidien — Windows PowerShell 5.1 en français, partie 1 : le langage.
   Mise en forme, lecture du texte, expressions, scripts (if, foreach, try, function, param), pipeline.
   Moteur repris du cours « Comptes, groupes et droits », étendu aux scripts. Suite : engine-admin.js, engine-roles.js, engine.js. */
const W = G.SWX;
const { low, same } = W;
const need = (c, m) => { if (!c) throw Error(m); };
// Fournies par engine-admin.js, appelées seulement à l'exécution
const late = (n) => (...a) => W.core[n](...a);
const writeFile = late('writeFile'), readText = late('readText'), absPath = late('absPath'), me = late('me'), closed = late('closed'), signIn = late('signIn'), noCmd = late('noCmd'), psDate = late('psDate');

// ---------------------------------------------------------------- objets et mise en forme
function O(type, props, view, extra) {
  Object.defineProperty(props, '$t', { value: type });
  if (view) Object.defineProperty(props, '$v', { value: view });
  if (extra) for (const k of Object.keys(extra)) Object.defineProperty(props, k, { value: extra[k] });
  return props;
}
const T = (...c) => ({ t: 'table', c });
const LST = (...c) => ({ t: 'list', c });
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const tname = (x) => (isObj(x) ? x.$t || 'PSCustomObject' : typeof x);
function cell(v) {
  if (v === true) return 'True';
  if (v === false) return 'False';
  if (v == null) return '';
  if (Array.isArray(v)) return '{' + v.map(cell).join(', ') + '}';
  if (isObj(v)) return v.$str ? v.$str : v.Name || v.DisplayName || tname(v);
  return String(v);
}
const keysOf = (o) => Object.keys(o);
function table(rows, cols, widthMax = 119) {
  const data = rows.map((r) => cols.map((c) => cell(r[c])));
  const num = cols.map((c, i) => data.length && data.every((d) => /^-?\d+(\.\d+)?$/.test(d[i]) || d[i] === ''));
  let w = cols.map((c, i) => Math.max(c.length, ...data.map((d) => d[i].length)));
  const total = () => w.reduce((a, b) => a + b, 0) + w.length - 1;
  while (total() > widthMax) {
    let k = -1;
    w.forEach((x, i) => { if (!num[i] && x > cols[i].length + 3 && (k < 0 || x > w[k])) k = i; });
    if (k < 0) break;
    w[k]--;
  }
  const fit = (s, i) => (s.length > w[i] ? s.slice(0, Math.max(1, w[i] - 3)) + '...' : s);
  const pad = (s, i, last) => { s = fit(s, i); return num[i] ? s.padStart(w[i]) : last ? s : s.padEnd(w[i]); };
  const line = (arr) => arr.map((s, i) => pad(s, i, i === arr.length - 1)).join(' ').replace(/\s+$/, '');
  return ['', line(cols), line(cols.map((c) => '-'.repeat(c.length))), ...data.map(line), ''];
}
function list(rows, cols) {
  const out = [''];
  for (const r of rows) {
    const cs = cols || keysOf(r);
    const w = Math.max(...cs.map((c) => c.length));
    for (const c of cs) {
      const v = r[c];
      if (Array.isArray(v) && v.length > 1 && v.every((x) => typeof x === 'string' && x.length > 30)) {
        out.push(c.padEnd(w) + ' : ' + v[0]); for (const x of v.slice(1)) out.push(' '.repeat(w + 3) + x);
      } else out.push((c.padEnd(w) + ' : ' + cell(v)).replace(/\s+$/, ''));
    }
    out.push('');
  }
  out.push('');
  return out;
}
// Get-Acl affiche une ligne par droit dans la colonne Access
function aclView(rows) {
  const w0 = Math.max(4, ...rows.map((r) => r.Path.length)), w1 = Math.max(5, ...rows.map((r) => r.Owner.length)), out = ['', 'Path'.padEnd(w0) + ' ' + 'Owner'.padEnd(w1) + ' Access', '----'.padEnd(w0) + ' ' + '-----'.padEnd(w1) + ' ------'];
  for (const r of rows) r.Access.forEach((x, i) => out.push((i ? '' : r.Path).padEnd(w0) + ' ' + (i ? '' : r.Owner).padEnd(w1) + ' ' + x.IdentityReference + ' ' + x.AccessControlType + '  ' + x.FileSystemRights));
  out.push(''); return out;
}
function fmtGroup(rows) {
  const v = rows[0].$v;
  if (v && v.head) {
    const out = []; let cur = null, chunk = [];
    const flush = () => { if (chunk.length) { out.push('', '    ' + v.headLabel + ': ' + cur, ...table(chunk, v.c)); chunk = []; } };
    for (const r of rows) { const k = v.head(r); if (k !== cur) { flush(); cur = k; } chunk.push(r); }
    flush(); return out;
  }
  if (v && v.t === 'acl') return aclView(rows);
  const cols = v ? v.c : keysOf(rows[0]);
  if ((v && v.t === 'list') || (!v && cols.length > 4)) return list(rows, cols);
  return table(rows, cols);
}
function render(items) {
  const out = []; let i = 0;
  while (i < items.length) {
    const it = items[i];
    if (it == null) { i++; continue; }
    if (it && it.$fmt) { out.push(...it.$fmt); i++; continue; }
    if (!isObj(it)) { out.push(cell(it)); i++; continue; }
    if (it.$ms != null) { out.push('', W.longDate(it.$ms), ''); i++; continue; }
    let j = i; const t = tname(it);
    while (j < items.length && isObj(items[j]) && !items[j].$fmt && tname(items[j]) === t) j++;
    out.push(...fmtGroup(items.slice(i, j)));
    i = j;
  }
  while (out.length && out[out.length - 1] === '' && out[out.length - 2] === '') out.pop();
  return out.join('\n');
}
const FMT = (lines) => ({ $fmt: lines });
W.render = render;
const arr = (v) => (v == null ? [] : Array.isArray(v) ? v.flat() : [v]);

// ---------------------------------------------------------------- erreurs
class PSError extends Error { constructor(msg, cat, id, tip) { super(msg); this.cat = cat; this.id = id; this.tip = tip; } }
class Ask { constructor(lines, prompt, then, secret) { this.lines = lines; this.prompt = prompt; this.then = then; this.secret = secret; } }
const fail = (msg, cat, id, tip) => { throw new PSError(msg, cat, id, tip); };
const notFound = (cmd, what, msg, id, tip) => fail(msg, 'ObjectNotFound: (' + what + ':String) [' + cmd + '], ' + (id ? id.split(',')[0] : 'ArgumentException'), id || 'ObjectNotFound,' + cmd, tip);
const errorLines = new Set(), TIP = '  Aide d’Uptime : ';
function errText(cmd, e, line, pos) {
  const msg = (cmd ? cmd + ' : ' : '') + e.message;
  const seg = line.slice(pos).split('|')[0].replace(/\s+$/, '');
  const lines = [msg, 'Au caractère Ligne:1 : ' + (pos + 1), '+ ' + line, '+ ' + ' '.repeat(pos) + '~'.repeat(Math.max(1, Math.min(seg.length, line.length - pos))),
    '    + CategoryInfo          : ' + (e.cat || 'NotSpecified: (:) [' + (cmd || '') + '], Exception'),
    '    + FullyQualifiedErrorId : ' + (e.id || (cmd ? 'Exception,' + cmd : 'Exception'))];
  for (const l of lines) if (l) errorLines.add(l);
  if (e.tip) lines.push(TIP + e.tip);
  lines.push('');
  if (errorLines.size > 600) errorLines.clear();
  return lines.join('\n');
}

// ---------------------------------------------------------------- lecture du texte : blocs, chaînes, commentaires
// Lit une chaîne à partir de src[i] ; rend [fin, contenu, sorte] ; sorte 1 : telle quelle, 2 : avec variables
const parser = (msg, id, tip) => fail(msg, 'ParserError: (:) [], ParentContainsErrorRecordException', id, tip);
function str(src, i) {
  const n = src.length;
  if (src[i] === '@' && /["']/.test(src[i + 1] || '') && /^\r?\n/.test(src.slice(i + 2))) { // chaîne sur plusieurs lignes : @' … '@
    const q = src[i + 1], k = src.indexOf('\n' + q + '@', i + 2); if (k < 0) parser('Le terminateur ' + q + '@ est manquant dans la chaîne.', 'TerminatorExpectedAtEndOfString');
    return [k + 3, src.slice(src.indexOf('\n', i) + 1, Math.max(k, src.indexOf('\n', i) + 1)), q === '"' ? 2 : 1];
  }
  const q = src[i]; let s = '', j = i + 1;
  for (;;) {
    if (j >= n) parser('Le terminateur ' + q + ' est manquant dans la chaîne.', 'TerminatorExpectedAtEndOfString', q === '\'' ? 'Une apostrophe ouverte n’est jamais refermée. Pour un texte qui contient une apostrophe, encadre-le de guillemets doubles.' : 'Un guillemet ouvert n’est jamais refermé : compte-les.');
    if (q === '"' && src[j] === '`') { const c = src[j + 1]; s += c === 'n' ? '\n' : c === 't' ? '\t' : c === '$' ? '\u0001' : c || ''; j += 2; continue; }
    if (src[j] === q) { if (src[j + 1] === q) { s += q; j += 2; continue; } break; }
    s += src[j++];
  }
  return [j + 1, s, q === '"' ? 2 : 1];
}
const isStr = (src, i) => src[i] === '"' || src[i] === '\'' || (src[i] === '@' && /["']/.test(src[i + 1] || '') && /^\r?\n/.test(src.slice(i + 2)));
function group(src, i, open, close) {
  let depth = 0, j = i;
  while (j < src.length) {
    if (isStr(src, j)) { j = str(src, j)[0]; continue; } if (src[j] === '`') { j += 2; continue; }
    if (src[j] === open) depth++; else if (src[j] === close && !--depth) return [src.slice(i + 1, j), j + 1]; j++;
  }
  parser('« ' + close + ' » fermante manquante dans le bloc d’instructions ou la définition de type.', 'MissingEndCurlyBrace', 'Une parenthèse ou une accolade ouverte n’est jamais refermée.');
}
// Retire les commentaires, sans toucher aux chaînes
function strip(src) { let o = '', i = 0; while (i < src.length) { if (isStr(src, i)) { const j = str(src, i)[0]; o += src.slice(i, j); i = j; continue; } if (src.startsWith('<#', i)) { const k = src.indexOf('#>', i); i = k < 0 ? src.length : k + 2; continue; } if (src[i] === '#' && (!i || /[\s;{}()|]/.test(src[i - 1]))) { while (i < src.length && src[i] !== '\n') i++; continue; } o += src[i++]; } return o; }
// Une ligne tapée au clavier est-elle finie ? Sinon, PowerShell attend la suite avec >>
function unfinished(src) {
  if (/(\||`|,)\s*$/.test(src)) return true;
  try { const t = strip(src); let i = 0; while (i < t.length) { if (isStr(t, i)) { i = str(t, i)[0]; continue; } if (t[i] === '@' && /["']\s*$/.test(t.slice(i + 1)) && t.slice(i).length <= 3) return true; if (t[i] === '(' || t[i] === '{') { i = group(t, i, t[i], t[i] === '(' ? ')' : '}')[1]; continue; } i++; } return false; } catch (e) { return e.id === 'MissingEndCurlyBrace' || (e.id === 'TerminatorExpectedAtEndOfString' && /@["']\s*\n|@["']\s*$/.test(src)); }
}
// Découpe un texte en instructions : fin de ligne ou point-virgule, hors des blocs
function split(src) {
  const out = []; let cur = '', i = 0; const end = () => { if (cur.trim()) out.push(cur.trim()); cur = ''; };
  while (i < src.length) {
    if (isStr(src, i)) { const j = str(src, i)[0]; cur += src.slice(i, j); i = j; continue; }
    if (src[i] === '`' && /^\r?\n/.test(src.slice(i + 1))) { cur += ' '; i = src.indexOf('\n', i) + 1; continue; }
    if (src[i] === '{' || src[i] === '(') { const j = group(src, i, src[i], src[i] === '{' ? '}' : ')')[1]; cur += src.slice(i, j); i = j; continue; }
    if (src[i] === '\n' && /(\||,|=|\+)\s*$/.test(cur)) { cur += ' '; i++; continue; }
    if (src[i] === '\n' || src[i] === ';') { end(); i++; continue; }
    cur += src[i++];
  }
  end();
  // else, elseif, catch et finally appartiennent à l'instruction qui précède
  return out.reduce((a, s) => { if (/^(else|elseif|catch|finally)\b/i.test(s) && a.length && /^(if|try)\b/i.test(a[a.length - 1])) a[a.length - 1] += ' ' + s; else a.push(s); return a; }, []);
}
function members(src, j, tok) {
  tok.mem = tok.mem || [];
  while (j < src.length) {
    const m = /^(\.|::)([A-Za-z_]\w*)/.exec(src.slice(j));
    if (m) { j += m[0].length; if (src[j] === '(') { const [a, k] = group(src, j, '(', ')'); tok.mem.push({ call: m[2], a }); j = k; } else tok.mem.push(m[2]); }
    else if (src[j] === '[') { const [x, k] = group2(src, j); tok.mem.push({ at: x }); j = k; } else break;
  }
  return j;
}
const group2 = (src, i) => { const k = src.indexOf(']', i); if (k < 0) parser('« ] » manquant après l’expression d’index de tableau.', 'EndSquareBracketExpectedAtEndOfAttribute'); return [src.slice(i + 1, k), k + 1]; };
function lex(src) {
  const t = []; let i = 0; const n = src.length, prev = () => t[t.length - 1];
  while (i < n) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '`') { i += 1; continue; }
    if (isStr(src, i)) { const [j, s, q] = str(src, i); const tok = { k: 'w', v: s, q, at: i }; i = members(src, j, tok); if (!tok.mem.length) delete tok.mem; t.push(tok); continue; }
    if (c === '|' || c === ';') { t.push({ k: 'op', v: c, at: i }); i++; continue; }
    if (c === ',') { t.push({ k: 'comma', at: i }); i++; continue; }
    if (src.startsWith('2>&1', i)) { t.push({ k: 'op', v: '2>&1', at: i }); i += 4; continue; }
    if (src.startsWith('2>', i) && (i === 0 || src[i - 1] === ' ')) { t.push({ k: 'op', v: '2>', at: i }); i += 2; continue; }
    if (c === '>') { const two = src[i + 1] === '>'; t.push({ k: 'op', v: two ? '>>' : '>', at: i }); i += two ? 2 : 1; continue; }
    const glued = prev() && /^(var|paren|num)$/.test(prev().k) && prev().to === i;
    if (glued || (prev() && prev().k === 'var')) { const m = /^(\+\+|--|\+=|-=)/.exec(src.slice(i)); if (m) { t.push({ k: 'w', v: m[0], at: i, eq: m[0][1] === '=', inc: m[0][1] !== '=' }); i += 2; continue; } }
    if (glued && /[+*\/%-]/.test(c)) { t.push({ k: 'w', v: c, at: i }); i++; continue; }
    if (src.startsWith('..', i)) { t.push({ k: 'w', v: '..', at: i }); i += 2; continue; }
    if (c === '=' && src[i + 1] !== '=') { t.push({ k: 'w', v: '=', at: i, eq: true }); i++; continue; }
    if (c === '{') { const [txt, j] = group(src, i, '{', '}'); t.push({ k: 'sb', v: txt, at: i }); i = j; continue; }
    if (c === '(' || (c === '$' && src[i + 1] === '(')) { const s = c === '$' ? i + 1 : i; const [txt, j] = group(src, s, '(', ')'); const tok = { k: 'paren', v: txt, at: i }; i = members(src, j, tok); tok.to = i; t.push(tok); continue; }
    if (c === '@' && (src[i + 1] === '(' || src[i + 1] === '{')) { const o = src[i + 1]; const [txt, j] = group(src, i + 1, o, o === '(' ? ')' : '}'); const tok = { k: o === '(' ? 'arr' : 'hash', v: txt, at: i }; i = members(src, j, tok); t.push(tok); continue; }
    if (c === '[' && /^\[[A-Za-z][\w.]*(\[\])?\]/.test(src.slice(i))) { const m = /^\[([A-Za-z][\w.]*(?:\[\])?)\]/.exec(src.slice(i)); const tok = { k: 'type', v: low(m[1]), at: i }; i = members(src, i + m[0].length, tok); tok.to = i; t.push(tok); continue; }
    if (c === '$' && /[A-Za-z_?]/.test(src[i + 1] || '')) { const m = /^\$((?:env:|script:|global:|using:)?[A-Za-z_]\w*|_|\?)/.exec(src.slice(i)); const tok = { k: 'var', v: m[1].replace(/^(script|global):/i, ''), at: i }; i = members(src, i + m[0].length, tok); tok.to = i; t.push(tok); continue; }
    const num = /^\d+(\.\d+)?(kb|mb|gb|tb)?(?=[\s|;,(){}+*\/%\]]|\.\.|$)/i.exec(src.slice(i));
    if (num) { t.push({ k: 'num', v: num[0], at: i, to: i + num[0].length }); i += num[0].length; continue; }
    let j = i, s = '';
    while (j < n && !/[\s|;,{}()>]/.test(src[j])) { if (src[j] === '"' || src[j] === '\'') { const [k, x, q] = str(src, j); s += x; j = k; continue; } if (src[j] === '$' && s && /[A-Za-z_(]/.test(src[j + 1] || '')) { const m = /^\$[\w:]+(\.\w+)*/.exec(src.slice(j)); if (m) { s += m[0]; j += m[0].length; t.dyn = true; continue; } } s += src[j++]; }
    if (j === i) { s = src[j]; j++; }
    t.push({ k: 'w', v: s, at: i, dyn: /\$[A-Za-z_]/.test(s) }); i = j;
  }
  return t;
}

// ---------------------------------------------------------------- valeurs et expressions
const MULT = { kb: 1024, mb: 1048576, gb: 1073741824, tb: 1099511627776 };
function lit(s) {
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  const m = /^(\d+(?:\.\d+)?)(kb|mb|gb|tb)$/i.exec(s); if (m) return Math.round(Number(m[1]) * MULT[low(m[2])]);
  return s;
}
// Dates : un objet qui sait s'afficher, se comparer et ajouter des jours
const JS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'], MS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const fmtDate = (ms, f) => { const d = new Date(ms), p = (n) => String(n).padStart(2, '0'); return f.replace(/yyyy|yy|MMMM|MM|dddd|dd|HH|mm|ss/g, (x) => ({ yyyy: d.getUTCFullYear(), yy: String(d.getUTCFullYear()).slice(2), MMMM: MS[d.getUTCMonth()], MM: p(d.getUTCMonth() + 1), dddd: JS[d.getUTCDay()], dd: p(d.getUTCDate()), HH: p(d.getUTCHours()), mm: p(d.getUTCMinutes()), ss: p(d.getUTCSeconds()) }[x])); };
const dt = (ms) => (ms == null ? null : O('DateTime', { Date: fmtDate(ms, 'dd/MM/yyyy'), Day: +fmtDate(ms, 'dd'), DayOfWeek: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(ms).getUTCDay()], Hour: +fmtDate(ms, 'HH'), Minute: +fmtDate(ms, 'mm'), Month: +fmtDate(ms, 'MM'), Year: +fmtDate(ms, 'yyyy') }, null, { $ms: ms, $str: fmtDate(ms, 'dd/MM/yyyy HH:mm:ss') }));
const span = (ms) => O('TimeSpan', { Days: Math.trunc(ms / 86400000), Hours: Math.trunc(ms / 3600000) % 24, Minutes: Math.trunc(ms / 60000) % 60, TotalDays: ms / 86400000, TotalHours: ms / 3600000 }, null, { $span: ms, $str: Math.trunc(ms / 86400000) + '.' + String(Math.trunc(ms / 3600000) % 24).padStart(2, '0') + ':' + String(Math.trunc(ms / 60000) % 60).padStart(2, '0') + ':00' });
function getVar(S, name, ctx) {
  const n = low(name);
  if (n === '_') { for (let c = ctx; c; c = c.up) if ('it' in c) return c.it; return null; } if (n === 'true') return true; if (n === 'false') return false; if (n === 'null') return null;
  if (n === '?') return S.code === 0; if (n === 'pwd') return O('PathInfo', { Path: S.cwd }); if (n === 'psscriptroot') return S.scr ? W.parentOf(S.scr) : '';
  if (n.startsWith('env:')) { const k = Object.keys(S.env).find((x) => same(x, name.slice(4))); return k ? S.env[k] : null; } if (n === 'home') return S.home;
  if (n.startsWith('using:')) { for (let c = ctx; c; c = c.up) if (c.remote) return getVar(S, n.slice(6), c.from); return null; }
  for (let c = ctx; c; c = c.up) { if (c.vars && n in c.vars) return c.vars[n]; if (c.remote) return null; }
  return n in S.vars ? S.vars[n] : null;
}
function setVar(S, name, v, ctx) { const n = low(name); for (let c = ctx; c; c = c.up) if (c.vars) { c.vars[n] = v; return; } S.vars[n] = v; }
function method(o, m, a, S) {
  const k = low(m);
  if (o == null) fail('Vous ne pouvez pas appeler de méthode sur une expression Null.', 'InvalidOperation: (:) [], RuntimeException', 'InvokeMethodOnNull', 'La variable de gauche est vide. Affiche-la seule pour vérifier.');
  if (o.$ms != null) { const add = { adddays: 86400000, addhours: 3600000, addminutes: 60000 }[k]; if (add) return dt(o.$ms + Number(a[0]) * add); if (k === 'tostring') return a[0] ? fmtDate(o.$ms, cell(a[0])) : cell(o); if (k === 'toshortdatestring') return fmtDate(o.$ms, 'dd/MM/yyyy'); }
  if (typeof o === 'number' && k === 'tostring') { const f = /^n(\d*)$/i.exec(cell(a[0] || '')); return f ? o.toLocaleString('fr-FR', { minimumFractionDigits: +f[1] || 0, maximumFractionDigits: +f[1] || 0 }) : String(o).replace('.', ','); }
  if (typeof o === 'string') { const f = { toupper: () => o.toUpperCase(), tolower: () => o.toLowerCase(), trim: () => o.trim(), replace: () => o.split(cell(a[0])).join(cell(a[1])), split: () => o.split(cell(a[0])), startswith: () => o.startsWith(cell(a[0])), endswith: () => o.endsWith(cell(a[0])), contains: () => o.includes(cell(a[0])), padright: () => o.padEnd(+a[0]), padleft: () => o.padStart(+a[0]), substring: () => o.substr(+a[0], a[1] == null ? undefined : +a[1]), tostring: () => o }[k]; if (f) return f(); }
  if (Array.isArray(o) && k === 'contains') return o.some((x) => same(cell(x), cell(a[0]))); if (k === 'tostring') return cell(o);
  fail('Échec lors de l’appel de la méthode, car [' + tname(o) + '] ne contient pas de méthode nommée « ' + m + ' ».', 'InvalidOperation: (' + m + ':String) [], RuntimeException', 'MethodNotFound', 'Get-Member montre les propriétés et les méthodes d’un objet.');
}
const MATH = { round: (a) => { const p = 10 ** (a[1] || 0), x = a[0] * p, r = Math.round(x); return (Math.abs(x % 1) === 0.5 && r % 2 ? r - 1 : r) / p; }, floor: (a) => Math.floor(a[0]), ceiling: (a) => Math.ceil(a[0]), max: (a) => Math.max(a[0], a[1]), min: (a) => Math.min(a[0], a[1]), abs: (a) => Math.abs(a[0]) };
function prop(o, k) {
  if (o == null) return null;
  if (typeof k === 'number') { const a = Array.isArray(o) ? o : typeof o === 'string' ? [...o] : [o]; const x = a[k < 0 ? a.length + k : k]; return x === undefined ? null : x; }
  if (Array.isArray(o)) { if (same(k, 'Count') || same(k, 'Length')) return o.length; const r = o.map((x) => prop(x, k)).flat().filter((x) => x != null); return r.length ? r : null; }
  if (typeof o === 'string') return same(k, 'Length') ? o.length : same(k, 'Count') ? 1 : null;
  if (!isObj(o)) return null;
  if (o.$ms != null && same(k, 'Date')) return dt(Math.floor(o.$ms / 86400000) * 86400000);
  const key = Object.keys(o).find((x) => same(x, k)); if (key) return o[key];
  if (o.$hidden) { const h = Object.keys(o.$hidden).find((x) => same(x, k)); if (h) return o.$hidden[h]; }
  return same(k, 'Count') ? 1 : null;
}
const one = (r) => (Array.isArray(r) && r.length === 1 ? r[0] : r);
const args = (S, text, ctx) => { if (!text.trim()) return []; const o = [[]]; for (const t of lex(text)) if (t.k === 'comma') o.push([]); else o[o.length - 1].push(t); return o.map((t) => evalToks(S, t, ctx)); };
const mem = (S, v, m, ctx) => (m || []).reduce((a, k) => (typeof k === 'string' ? prop(a, k) : k.call ? method(a, k.call, args(S, k.a, ctx), S) : (() => { const x = evalExpr(S, k.at, ctx); return isObj(a) && !a.$t && typeof x === 'string' ? prop(a, x) : prop(a, typeof x === 'number' ? x : cell(x)); })()), v);
function expand(S, s, ctx) {
  let o = '', i = 0;
  while (i < s.length) {
    if (s[i] === '$' && s[i + 1] === '(') { const [t, j] = group(s, i + 1, '(', ')'); const r = runText(S, t, ctx); o += r.map((x) => (x && x.$fmt ? x.$fmt.join('\n') : cell(x))).join(' '); i = j; continue; }
    const m = s[i] === '$' && /^\$((?:env:|using:)?[A-Za-z_]\w*|_)/.exec(s.slice(i)); if (m) { const v = getVar(S, m[1], ctx); o += Array.isArray(v) ? v.map(cell).join(' ') : cell(v); i += m[0].length; continue; }
    o += s[i++];
  }
  return o.replace(/\u0001/g, '$');
}
function cast(S, ty, v, ctx) {
  switch (ty) {
    case 'pscustomobject': case 'psobject': return isObj(v) ? O('PSCustomObject', Object.assign({}, v)) : v;
    case 'ordered': return v; case 'string': return Array.isArray(v) ? v.map(cell).join(' ') : cell(v); case 'array': case 'string[]': case 'int[]': return arr(v); case 'bool': return truthy(v); case 'switch': return truthy(v);
    case 'int': case 'long': case 'int32': case 'int64': { const n = Number(String(cell(v)).replace(',', '.')); if (isNaN(n)) fail('Impossible de convertir la valeur « ' + cell(v) + ' » en type « System.Int32 ». Erreur : « Le format de la chaîne d’entrée est incorrect. »', 'InvalidArgument: (:) [], RuntimeException', 'InvalidCastFromStringToInteger'); return MATH.round([n, 0]); }
    case 'double': case 'decimal': return Number(String(cell(v)).replace(',', '.')); case 'datetime': return v && v.$ms != null ? v : dt(psDate(v, '', 'DateTime')); case 'void': return null; default: return v;
  }
}
function val(S, tok, ctx) {
  switch (tok.k) {
    case 'num': return lit(tok.v);
    case 'w': { const v = tok.q === 2 ? expand(S, tok.v, ctx) : tok.q === 1 ? tok.v : tok.dyn ? expandWord(S, tok.v, ctx) : lit(tok.v); return tok.mem ? mem(S, v, tok.mem, ctx) : v; }
    case 'var': return mem(S, getVar(S, tok.v, ctx), tok.mem, ctx);
    case 'paren': return mem(S, one(runText(S, tok.v, ctx)), tok.mem, ctx);
    case 'arr': return mem(S, runText(S, tok.v, ctx), tok.mem, ctx);
    case 'hash': return hash(S, tok.v, ctx);
    case 'sb': return { $sb: tok.v, $ctx: ctx };
    default: return null;
  }
}
// Mot collé à une variable, comme C:\Rapports\$jour.csv ou \\$s\C$
const expandWord = (S, s, ctx) => s.replace(/\$((?:env:|using:)?[A-Za-z_]\w*)((?:\.[A-Za-z_]\w*)*)/g, (x, n, m) => { const v = getVar(S, n, ctx), p = m ? m.slice(1).split('.') : []; let r = v, rest = ''; if (p.length && isObj(v) && prop(v, p[0]) != null) r = p.reduce((a, k) => prop(a, k), v); else rest = m; return (Array.isArray(r) ? r.map(cell).join(' ') : cell(r)) + rest; });
function hash(S, text, ctx) {
  const o = {};
  for (const p of split(text)) { const m = /^\s*(?:"([^"]+)"|'([^']+)'|([\w.-]+))\s*=\s*([\s\S]*)$/.exec(p); if (!m) parser('Opérateur « = » manquant après la clé dans le littéral de hachage.', 'MissingEqualsInHashLiteral', 'Dans @{ }, chaque ligne s’écrit Nom = valeur.'); o[m[1] || m[2] || m[3]] = one(runText(S, m[4], ctx)); }
  return o;
}
const isWord = (t, ...v) => t && t.k === 'w' && !t.q && v.some((x) => same(t.v, x));
const CMP = /^-(c|i)?(eq|ne|gt|ge|lt|le|like|notlike|match|notmatch|contains|notcontains|in|notin|replace|split|join|f)$/i;
// Évalue une suite de mots ; flat : rend toujours une liste
function evalToks(S, t, ctx, flat) {
  let i = 0; const peek = () => t[i];
  function primary() {
    const x = t[i++]; if (!x) parser('Vous devez indiquer une expression de valeur à droite de l’opérateur.', 'ExpectedValueExpression');
    if (isWord(x, '-not', '!')) return !truthy(primary()); if (isWord(x, '-join')) return arr(primary()).map(cell).join('');
    if (x.k === 'w' && !x.q && x.v === '-') return -primary(); if (x.k === 'w' && !x.q && /^!./.test(x.v)) { t.splice(i, 0, ...lex(x.v.slice(1))); return !truthy(primary()); }
    if (x.k === 'type') { if (x.mem.length) { const m = x.mem[0]; if (x.v === 'math' || x.v === 'system.math') { const f = MATH[low(m.call || '')]; if (!f) fail('Échec lors de l’appel de la méthode, car [System.Math] ne contient pas de méthode nommée « ' + (m.call || m) + ' ».', 'InvalidOperation: (:) [], RuntimeException', 'MethodNotFound'); return f(args(S, m.a, ctx).map(Number)); } if (x.v === 'datetime') return /^(now|today)$/i.test(m) ? dt(W.now(S.L)) : null; if (x.v === 'string') return low(m.call || '') === 'isnullorempty' ? !cell(args(S, m.a, ctx)[0]) : ''; return null; } return cast(S, x.v, primary(), ctx); }
    return val(S, x, ctx);
  }
  function list() { let a = primary(); if (peek() && peek().k === 'comma') { a = [a]; while (peek() && peek().k === 'comma') { i++; a.push(primary()); } } return a; }
  function range() { let a = list(); if (isWord(peek(), '..')) { i++; const b = Number(list()), r = []; for (let k = Number(a); a <= b ? k <= b : k >= b; k += a <= b ? 1 : -1) r.push(k); a = r; } return a; }
  const bin = (a, o, b) => { if (o === '+') { if (Array.isArray(a)) return a.concat(b); if (typeof a === 'string') return a + cell(b); if (a && a.$ms != null) return dt(a.$ms + (b.$span || 0)); if (isObj(a) && isObj(b)) return Object.assign({}, a, b); return Number(a || 0) + Number(b || 0); } if (o === '-') { if (a && a.$ms != null) return b.$ms != null ? span(a.$ms - b.$ms) : dt(a.$ms - (b.$span || 0)); return Number(a || 0) - Number(b || 0); } if (o === '*') return typeof a === 'string' ? a.repeat(Number(b)) : Number(a || 0) * Number(b || 0); const d = Number(b); if (!d) fail('Tentative de division par zéro.', 'NotSpecified: (:) [], RuntimeException', 'RuntimeException'); return o === '/' ? Number(a || 0) / d : Number(a || 0) % d; };
  function mul() { let a = range(); while (isWord(peek(), '*', '/', '%')) { const o = t[i++].v; a = bin(a, o, range()); } return a; }
  function add() { let a = mul(); while (isWord(peek(), '+', '-')) { const o = t[i++].v; a = bin(a, o, mul()); } return a; }
  function cmp() { let a = add(); while (peek() && peek().k === 'w' && !peek().q && CMP.test(peek().v)) { const o = low(t[i++].v).replace(/^-(c|i)?(?=(eq|ne|gt|ge|lt|le|like|notlike|match|notmatch|contains|notcontains|in|notin|replace|split|join|f)$)/, ''), b = add(); a = o === 'f' ? cell(a).replace(/\{(\d+)(?::([^}]+))?\}/g, (z, n, f) => { const v = arr(b)[+n]; return f && v && v.$ms != null ? fmtDate(v.$ms, f) : f && typeof v === 'number' ? method(v, 'ToString', [f]) : cell(v); }) : o === 'join' ? arr(a).map(cell).join(cell(b)) : o === 'split' ? cell(a).split(new RegExp(cell(b))) : o === 'replace' ? (() => { const [x, y] = arr(b); const f = (s) => cell(s).replace(new RegExp(cell(x), 'gi'), cell(y == null ? '' : y)); return Array.isArray(a) ? a.map(f) : f(a); })() : compare(a, o, b); } return a; }
  function and() { let a = cmp(); while (isWord(peek(), '-and')) { i++; const b = cmp(); a = truthy(a) && truthy(b); } return a; }
  function or() { let a = and(); while (isWord(peek(), '-or')) { i++; const b = and(); a = truthy(a) || truthy(b); } return a; }
  const r = t.length ? or() : null; if (i < t.length) parser('Jeton inattendu « ' + (t[i].v || ',') + ' » dans l’expression ou l’instruction.', 'UnexpectedToken', 'Il manque peut-être un opérateur, une virgule ou des guillemets avant ce mot.');
  return flat ? (Array.isArray(r) ? r : [r]) : r;
}
const evalExpr = (S, text, ctx) => one(runText(S, text, ctx));
const truthy = (v) => (Array.isArray(v) ? (v.length === 1 ? truthy(v[0]) : v.length > 0) : isObj(v) ? true : !!v);
function compare(a, o, b) {
  if (Array.isArray(a) && !['contains', 'notcontains', 'in', 'notin'].includes(o)) return a.filter((x) => compare(x, o, b));
  if (a && a.$ms != null) { const y = b && b.$ms != null ? b.$ms : psDate(b, '', 'date'); a = a.$ms; b = y; } if (a && a.$span != null) { a = a.$span; b = b && b.$span != null ? b.$span : Number(b); }
  if (a == null || b == null) { if (o === 'eq') return a == null && b == null; if (o === 'ne') return !(a == null && b == null); if (o === 'gt' || o === 'ge') return a != null && b == null; if (o === 'lt' || o === 'le') return a == null && b != null; }
  const sa = cell(a), sb = cell(b), na = Number(a), nb = Number(b), num = (typeof a === 'number' || typeof b === 'number') && !isNaN(na) && !isNaN(nb) && typeof a !== 'boolean' && typeof b !== 'boolean';
  switch (o) {
    case 'eq': return num ? na === nb : same(sa, sb); case 'ne': return num ? na !== nb : !same(sa, sb);
    case 'gt': return num ? na > nb : low(sa) > low(sb); case 'ge': return num ? na >= nb : low(sa) >= low(sb); case 'lt': return num ? na < nb : low(sa) < low(sb); case 'le': return num ? na <= nb : low(sa) <= low(sb);
    case 'like': return wild(sa, sb); case 'notlike': return !wild(sa, sb); case 'match': return new RegExp(sb, 'i').test(sa); case 'notmatch': return !new RegExp(sb, 'i').test(sa);
    case 'contains': return arr(a).some((x) => same(cell(x), sb)); case 'notcontains': return !arr(a).some((x) => same(cell(x), sb)); case 'in': return arr(b).some((x) => same(cell(x), sa)); case 'notin': return !arr(b).some((x) => same(cell(x), sa));
  }
  return false;
}
const wild = (v, p) => new RegExp('^' + String(p).split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$', 'i').test(String(v));

// ---------------------------------------------------------------- registre des commandes
const NATIVE = {}; // commandes classiques de Windows, installées par engine-admin.js et engine-roles.js
const CMDS = {}, ALIAS = {};
const COMMON_SW = ['Verbose', 'Debug', 'WhatIf', 'Confirm'];
const COMMON_V = ['ErrorAction', 'WarningAction', 'OutVariable', 'ErrorVariable', 'InformationAction'];
// spec : 'Nom Param? (switch) Param* (obligatoire)' ; opts.pos : paramètres positionnels
function def(name, spec, opts, fn) {
  const p = [], sw = [], req = [];
  for (const raw of spec.split(/\s+/).filter(Boolean)) {
    const n = raw.replace(/[?*]$/, '');
    if (raw.endsWith('?')) sw.push(n); else p.push(n);
    if (raw.endsWith('*')) req.push(n);
  }
  CMDS[low(name)] = Object.assign({ name, p, sw, req, pos: opts.pos || [], mod: opts.mod || 'Microsoft.PowerShell.Core', alias: opts.alias || {}, confirm: opts.confirm || null, fn, ex: opts.ex || '' }, opts);
}
const alias = (a, n) => { ALIAS[low(a)] = n; };
const lookup = (n) => CMDS[low(ALIAS[low(n)] || n)] || null;
W.commands = () => Object.values(CMDS).map((c) => c.name);
// Un module d'administration n'existe que là où ses outils sont installés
const MODS = { ActiveDirectory: 'RSAT-AD-PowerShell', GroupPolicy: 'GPMC', DFSN: 'RSAT-DFS-Mgmt-Con', DFSR: 'RSAT-DFS-Mgmt-Con', FileServerResourceManager: 'RSAT-FSRM-Mgmt', DhcpServer: 'RSAT-DHCP', UpdateServices: 'UpdateServices-RSAT', LAPS: 'RSAT-AD-PowerShell', ADDSDeployment: 'AD-Domain-Services' };
function moduleOk(S, mod) { const f = MODS[mod]; return !f || W.feat(S.L, here(S), f); }
const here = (S) => S.remote || S.host;
function resolveParam(c, given) {
  const all = c.p.concat(c.sw, COMMON_SW, COMMON_V, Object.keys(c.alias));
  const exact = all.find((x) => same(x, given));
  if (exact) return c.alias[exact] || exact;
  const pre = [...new Set(all.filter((x) => low(x).startsWith(low(given))).map((x) => c.alias[x] || x))];
  if (pre.length === 1) return pre[0];
  if (pre.length > 1) fail('Impossible de traiter le paramètre, car le nom de paramètre « ' + given + ' » est ambigu. Les correspondances possibles sont les suivantes : ' + pre.map((x) => '-' + x).join(' ') + '.', 'InvalidArgument: (:) [' + c.name + '], ParameterBindingException', 'AmbiguousParameter,' + c.name);
  fail('Impossible de trouver un paramètre correspondant au nom « ' + given + ' ».', 'InvalidArgument: (:) [' + c.name + '], ParameterBindingException', 'NamedParameterNotFound,' + c.name, 'Tape « ' + c.name + ' - » puis la touche Tab pour voir les paramètres, ou Get-Help ' + c.name + ' -Examples.');
}
function gather(S, toks, i, ctx) {
  let v = val(S, toks[i], ctx); let j = i + 1;
  if (toks[j] && toks[j].k === 'comma') { v = [v]; while (toks[j] && toks[j].k === 'comma' && toks[j + 1]) { v.push(val(S, toks[j + 1], ctx)); j += 2; } }
  return [v, j];
}
function bind(S, c, toks, ctx) {
  const a = {}, pos = [];
  for (let i = 0; i < toks.length;) {
    const t = toks[i];
    if (t.k === 'w' && !t.q && /^@\w+$/.test(t.v)) { const h = getVar(S, t.v.slice(1), ctx); if (isObj(h)) for (const k of Object.keys(h)) a[resolveParam(c, k)] = h[k]; i++; continue; }
    if (t.k === 'w' && !t.q && /^-[A-Za-z][\w-]*:?/.test(t.v) && c.name !== 'Where-Object' || (t.k === 'w' && !t.q && c.name === 'Where-Object' && /^-(property|filterscript|value)$/i.test(t.v))) {
      const m = /^-([A-Za-z][\w-]*)(?::(.*))?$/.exec(t.v);
      const name = resolveParam(c, m[1]);
      const isSw = c.sw.includes(name) || COMMON_SW.includes(name);
      if (m[2] !== undefined && m[2] !== '') { const w = low(m[2]), x = w === '$true' ? true : w === '$false' ? false : t.dyn ? expandWord(S, m[2], ctx) : lit(m[2]); a[name] = isSw ? truthy(x) : x; i++; continue; }
      if (m[2] === '' && toks[i + 1]) { const [v, j] = gather(S, toks, i + 1, ctx); a[name] = isSw ? truthy(v) : v; i = j; continue; }
      if (isSw) { a[name] = true; i++; continue; }
      if (!toks[i + 1]) fail('Argument manquant pour le paramètre « ' + name + ' ». Spécifiez un paramètre de type « System.String » et réessayez.', 'InvalidArgument: (:) [' + c.name + '], ParameterBindingException', 'MissingArgument,' + c.name);
      const [v, j] = gather(S, toks, i + 1, ctx); a[name] = v; i = j; continue;
    }
    const [v, j] = gather(S, toks, i, ctx); pos.push(v); i = j;
  }
  if (c.raw) { a.$args = pos; return a; }
  const free = c.pos.filter((p) => !(p in a));
  pos.forEach((v, k) => {
    if (k >= free.length) fail('Impossible de trouver un paramètre positionnel acceptant l’argument « ' + cell(v) + ' ».', 'InvalidArgument: (:) [' + c.name + '], ParameterBindingException', 'PositionalParameterNotFound,' + c.name, 'Une valeur qui contient une espace doit être entre guillemets.');
    a[free[k]] = v;
  });
  return a;
}

// ---------------------------------------------------------------- exécution
class Flow extends Error { constructor(k, v) { super(k); this.flow = k; this.v = v; } }
function splitOn(toks, v) { const out = [[]]; for (const t of toks) { if (t.k === 'op' && t.v === v) out.push([]); else out[out.length - 1].push(t); } return out; }
// Une erreur « bloquante » arrête l'instruction et arrive dans catch. Les autres s'affichent, et le script continue.
const HARD = /ParserError|ParameterBinding|CommandNotFound|RuntimeException|MissingEnd|Terminator|ScriptHalted|UnauthorizedAccess\b.*PSSecurity/;
const hard = (S, e) => e.stop || S.eap === 'stop' || HARD.test((e.id || '') + ' ' + (e.cat || ''));
const errObj = (e) => O('ErrorRecord', { Exception: O('Exception', { Message: e.message }, null, { $str: e.message }) }, null, { $str: e.message });
const side = (x) => x && x.$fmt && x.$side;
const HOST = (lines) => ({ $fmt: lines, $side: true }); // affiché à l'écran, jamais rangé dans une variable
const errLine = (S, e, src) => { const l = src.split('\n')[0]; S.code = 1; return HOST(errText(e.cmd != null ? e.cmd : S.errCmd || '', e, l, Math.max(0, e.cmd ? low(l).indexOf(low(e.cmd)) : 0)).split('\n')); };
// Exécute un texte : une ligne, un bloc ou un script entier
function runText(S, text, ctx = {}) {
  const out = []; if (++S.deep > 60) { S.deep = 0; fail('Le débordement de la pile est dû à une trop grande profondeur d’appel.', 'InvalidOperation: (:) [], ScriptCallDepthException', 'CallDepthOverflow'); }
  try { for (const s of split(strip(text))) { if (!S.block) { try { block(S, s, ctx, out); } catch (e) { if (out.length && e instanceof PSError) e.prev = (e.prev || []).concat(out.splice(0)); throw e; } continue; }
    try { block(S, s, ctx, out); S.code = 0; } catch (e) { if (!(e instanceof PSError)) { if (e instanceof Ask) fail('Une commande de script attend une réponse au clavier : le simulateur ne sait pas l’interrompre ici.', 'InvalidOperation: (:) [], PSInvalidOperationException', 'InvalidOperation', 'Donne la valeur en paramètre, ou prépare-la avant de lancer le script.'); throw e; } if (hard(S, e)) { if (S.inTry) throw e; if (/ParserError|ScriptHalted/.test(e.cat || e.id)) throw e; } out.push(errLine(S, e, s)); } } }
  finally { S.deep--; }
  return out;
}
const paren = (s, i) => { const k = s.indexOf('(', i); return group(s, k, '(', ')'); }, brace = (s, i, what) => { const m = /^\s*\{/.exec(s.slice(i)); if (!m) parser('Bloc d’instructions manquant après ' + what + '.', 'MissingStatementBlock', 'Un bloc commence par { et finit par }.'); return group(s, i + m[0].length - 1, '{', '}'); };
const inBlock = (S, f) => { const b = S.block; S.block = true; try { return f(); } finally { S.block = b; } };
function block(S, s, ctx, out) {
  const kw = low((/^([a-z]+)(?=[\s({]|$)/i.exec(s) || [])[1] || ''), run = (t, c) => inBlock(S, () => runText(S, t, c || ctx)); if (++S.steps > 6000) fail('Le script tourne depuis trop longtemps : il a été arrêté.', 'OperationStopped: (:) [], PipelineStoppedException', 'PipelineStopped', 'Une boucle ne s’arrête peut-être jamais. Relis sa condition.');
  if (kw === 'if') {
    let i = 0, w = 'if'; for (;;) { const [c, a] = paren(s, i), [b, j] = brace(s, a, w), rest = s.slice(j); if (truthy(one(runText(S, c, ctx)))) { out.push(...run(b)); return; } const m = /^\s*(elseif|else)\b/i.exec(rest); if (!m) return; i = j + m[0].length; if (low(m[1]) === 'else') { out.push(...run(brace(s, i, 'else')[0])); return; } w = 'elseif'; }
  }
  if (kw === 'foreach' && /^foreach\s*\(/i.test(s)) { const [c, a] = paren(s, 0), m = /^\s*\$(\w+)\s+in\s+([\s\S]+)$/i.exec(c); if (!m) parser('Variable ou « in » manquant après foreach.', 'MissingInInForeach', 'La forme : foreach ($s in $serveurs) { … }'); const [b] = brace(s, a, 'foreach'); for (const x of runText(S, m[2], ctx)) { setVar(S, m[1], x, ctx); if (loop(() => out.push(...run(b)))) break; } return; }
  if (kw === 'for') { const [c, a] = paren(s, 0), [x, y, z] = c.split(';'), [b] = brace(s, a, 'for'); runText(S, x, ctx); while (truthy(one(runText(S, y, ctx)))) { if (loop(() => out.push(...run(b)))) break; runText(S, z, ctx); } return; }
  if (kw === 'while') { const [c, a] = paren(s, 0), [b] = brace(s, a, 'while'); while (truthy(one(runText(S, c, ctx)))) if (loop(() => out.push(...run(b)))) break; return; }
  if (kw === 'try') {
    const [b, a] = brace(s, 3, 'try'); let rest = s.slice(a), fin = null, cat = null; const mc = /^\s*catch\b(?:\s*\[[^\]]+\])*/i.exec(rest); if (mc) { const [t, j] = brace(rest, mc[0].length, 'catch'); cat = t; rest = rest.slice(j); } const mf = /^\s*finally\b/i.exec(rest); if (mf) fin = brace(rest, mf[0].length, 'finally')[0]; if (cat == null && fin == null) parser('L’instruction Try ne contient pas de bloc Catch ou Finally.', 'MissingCatchOrFinally');
    const n = S.inTry; S.inTry = (n || 0) + 1; try { inBlock(S, () => { for (const x of split(strip(b))) { try { block(S, x, ctx, out); } catch (e) { if (!(e instanceof PSError) || hard(S, e)) throw e; out.push(errLine(S, e, x)); } } }); } catch (e) { S.inTry = n; if (!(e instanceof PSError) || cat == null) throw e; const old = ctx.it; ctx.it = errObj(e); try { out.push(...run(cat, ctx)); } finally { ctx.it = old; } } finally { S.inTry = n; if (fin != null) out.push(...run(fin)); } return;
  }
  if (kw === 'function') { const m = /^function\s+([\w-]+)\s*(\(|\{)/i.exec(s); if (!m) parser('Nom de fonction manquant.', 'MissingNameAfterKeyword'); let i = s.indexOf(m[2], 8), ps = ''; if (m[2] === '(') { const [p, j] = group(s, i, '(', ')'); ps = 'param(' + p + ')\n'; i = j; } S.fns[low(m[1])] = { name: m[1], body: ps + brace(s, i, m[1])[0] }; return; }
  if (kw === 'return') { const r = s.slice(6).trim(); if (r) out.push(...runText(S, r, ctx)); throw new Flow('return', out.splice(0)); }
  if (kw === 'break' || kw === 'continue') throw new Flow(kw); if (kw === 'exit') throw new Flow('exit', Number(s.slice(4).trim() || 0));
  if (kw === 'throw') { const m = one(runText(S, s.slice(5), ctx)); const e = new PSError(cell(m) || 'ScriptHalted', 'OperationStopped: (' + cell(m) + ':String) [], RuntimeException', 'ScriptHalted'); e.cmd = ''; throw e; }
  if (kw === 'param') return;
  out.push(...stmt(S, lex(s), ctx, s));
}
const loop = (f) => { try { f(); } catch (e) { if (e.flow === 'break') return true; if (e.flow !== 'continue') throw e; } return false; };
// Lance un script ou une fonction : paramètres, portée propre, valeur rendue
function callBody(S, body, toks, ctx, name) {
  const src = strip(body), vars = Object.create(null), c = { vars, up: ctx && ctx.vars ? ctx : null }, m = /^\s*(?:\[CmdletBinding\([^)]*\)\]\s*)?param\s*\(/i.exec(src); let rest = src; const ps = [];
  if (m) { const [p, j] = group(src, m[0].length - 1, '(', ')'); rest = src.slice(j); let cur = '', d = 0; for (const x of p + ',') { if (/[({[]/.test(x)) d++; if (/[)}\]]/.test(x)) d--; if (x === ',' && !d) { const q = /^((?:\s*\[[^\]]*\](?:\([^)]*\))?)*)\s*\$(\w+)\s*(?:=\s*([\s\S]+))?$/.exec(cur.trim()); if (q) ps.push({ n: q[2], sw: /\[switch\]/i.test(q[1]), d: q[3], ty: (/\[(int|string|datetime|string\[\])\]/i.exec(q[1]) || [])[1] }); cur = ''; } else cur += x; } }
  const free = []; for (const p of ps) vars[low(p.n)] = p.d ? one(runText(S, p.d, c)) : p.sw ? false : null;
  for (let i = 0; i < toks.length;) { const t = toks[i], q = t.k === 'w' && !t.q && /^-([A-Za-z]\w*):?$/.exec(t.v); if (q) { const p = ps.filter((x) => low(x.n).startsWith(low(q[1]))); if (!p.length) fail('Impossible de trouver un paramètre correspondant au nom « ' + q[1] + ' ».', 'InvalidArgument: (:) [' + name + '], ParameterBindingException', 'NamedParameterNotFound,' + name); if (p[0].sw) { vars[low(p[0].n)] = true; i++; continue; } const [v, j] = gather(S, toks, i + 1, ctx); vars[low(p[0].n)] = p[0].ty ? cast(S, low(p[0].ty), v, c) : v; i = j; } else { const [v, j] = gather(S, toks, i, ctx); free.push(v); i = j; } }
  ps.filter((p) => !p.sw).slice(0, free.length).forEach((p, k) => { vars[low(p.n)] = free[k]; }); vars.args = free;
  try { return inBlock(S, () => runText(S, rest, c)); } catch (e) { if (e.flow === 'return') return e.v; throw e; }
}
function runScript(S, path, toks, ctx) {
  S.errCmd = path; const L = S.L, abs = absPath(S, path), h = here(S), pol = W.exePolicy(L, h); let text; try { text = readText(S, path, 'Get-Content'); } catch (e) { fail('Le terme «' + path + '» n’est pas reconnu comme nom d’applet de commande, fonction, fichier de script ou programme exécutable. Vérifiez l’orthographe du nom, ou si un chemin d’accès existe, vérifiez que le chemin d’accès est correct et réessayez.', 'ObjectNotFound: (' + path + ':String) [], CommandNotFoundException', 'CommandNotFoundException', 'Aucun script ne porte ce nom ici. Get-ChildItem montre les fichiers du dossier.'); }
  if (pol === 'Restricted') fail('Impossible de charger le fichier ' + abs + ', car l’exécution de scripts est désactivée sur ce système. Pour plus d’informations, consultez about_Execution_Policies.', 'SecurityError: (:) [], PSSecurityException', 'UnauthorizedAccess', 'Un poste Windows refuse les scripts par défaut. Sur un serveur, la règle est RemoteSigned.');
  const old = S.scr, eap = S.eap, fns = S.fns; S.scr = abs; S.fns = Object.create(fns); W.log(L, 'script', { h, p: abs, u: me(S) }); let out = [], code = 0; try { out = callBody(S, text, toks, ctx, W.base(abs)); } catch (e) { if (e.flow === 'exit') code = e.v; else { if (e instanceof PSError && !S.inTry) { code = 1; out = [errLine(S, e, text.split('\n').find((l) => e.cmd && low(l).includes(low(e.cmd))) || abs)]; } else throw e; } } finally { S.scr = old; S.eap = eap; S.fns = fns; } S.last = code; return out;
}
function stmt(S, toks, ctx, line) {
  S.errCmd = '';
  if (toks.length && toks[0].k === 'type' && toks[1] && toks[1].k === 'var' && toks[2] && toks[2].eq) { const v = one(stmt(S, toks.slice(3), ctx, line)); setVar(S, toks[1].v, cast(S, toks[0].v, v, ctx), ctx); return []; }
  if (toks.length === 2 && toks[1].inc && toks[0].k === 'var') { setVar(S, toks[0].v, Number(getVar(S, toks[0].v, ctx) || 0) + (toks[1].v === '++' ? 1 : -1), ctx); return []; }
  const eq = toks.findIndex((t) => t.eq); if (eq === 1 && (toks[0].k === 'var' || toks[0].k === 'paren')) return assign(S, toks[0], toks.slice(2), ctx, line, toks[1].v);
  const red = toks.findIndex((t) => t.k === 'op' && ['>', '>>', '2>'].includes(t.v)); let dest = null; if (red >= 0) { dest = toks.slice(red); toks = toks.slice(0, red); }
  const segs = splitOn(toks.filter((t) => !(t.k === 'op' && t.v === '2>&1')), '|'), aside = []; let items = [];
  segs.forEach((seg, k) => {
    if (k) { aside.push(...items.filter(side)); items = items.filter((x) => !side(x)); }
    if (!seg.length) parser('Un élément de canal vide n’est pas autorisé.', 'EmptyPipeElement', 'Il manque une commande avant ou après la barre |.');
    if (isWord(seg[0], '&') && seg[1]) { const v = val(S, seg[1], ctx); if (v && v.$sb != null) { items = inBlock(S, () => runText(S, v.$sb, ctx)); return; } seg = [{ k: 'w', v: cell(v), at: seg[1].at }].concat(seg.slice(2)); }
    const f = seg[0], isCmd = f.k === 'w' && !f.q && !f.eq && !isWord(f, '-not', '-join', '-', '!') && !/^!/.test(f.v);
    if (k === 0 && !isCmd) { const v = evalToks(S, seg, ctx); items = v == null ? [] : Array.isArray(v) ? v.slice() : [v]; return; }
    S.at = f.at || 0; items = command(S, seg, items, ctx);
  });
  if (dest) { if (dest[0].v === '2>') return items; const file = dest[1] ? cell(val(S, dest[1], ctx)) : ''; need(file || (dest[1] && dest[1].k === 'var'), 'Spécification de fichier manquante après l’opérateur de redirection.'); S.errCmd = 'out-file'; if (file && !/^\$null$/i.test(file)) writeFile(S, file, render(items) + '\n', dest[0].v === '>>'); return aside; }
  return aside.concat(items);
}
function assign(S, target, rhs, ctx, line, how) {
  let value, shown = [];
  try {
    if (rhs.length && rhs[0].k === 'w' && !rhs[0].q && /^(foreach|if|try|while)$/i.test(rhs[0].v) && rhs.length > 1 && rhs[1].k === 'paren' || (rhs.length && isWord(rhs[0], 'try'))) { value = []; block(S, line.slice(rhs[0].at), ctx, value); }
    else value = rhs.length ? stmt(S, rhs, ctx, line) : [];
  } catch (e) { if (e instanceof Ask) { const then = e.then; e.then = (ans) => { store(then(ans)); return []; }; } else if (e instanceof PSError && how === '=' && !hard(S, e)) store([]); throw e; } // erreur simple : la variable est vidée, comme dans Windows
  function store(r) {
    if (Array.isArray(r)) { shown = r.filter(side); r = r.filter((x) => !side(x)); }
    let v = Array.isArray(r) ? (r.length === 1 ? r[0] : r.length ? r : null) : r; if (target.k === 'var' && !target.mem.length && same(target.v, 'ErrorActionPreference')) S.eap = low(cell(v));
    if (rhs.length === 1 && rhs[0].k === 'arr') v = arr(value).filter((x) => !side(x));
    if (how === '+=' || how === '-=') { const old = target.k === 'var' ? mem(S, getVar(S, target.v, ctx), target.mem, ctx) : null; v = how === '+=' ? (Array.isArray(old) ? old.concat(v) : typeof old === 'string' ? old + cell(v) : old == null ? v : isObj(old) && isObj(v) ? [old, v] : Number(old) + Number(v)) : Number(old || 0) - Number(v); }
    if (target.k === 'var' && !target.mem.length) { setVar(S, target.v, v, ctx); return; }
    const last = target.mem[target.mem.length - 1], k = typeof last === 'string' ? last : cell(evalExpr(S, last.at || '', ctx)), base = mem(S, target.k === 'var' ? getVar(S, target.v, ctx) : one(runText(S, target.v, ctx)), target.mem.slice(0, -1), ctx), objs = arr(base), lost = () => fail('La propriété « ' + k + ' » est introuvable dans cet objet. Vérifiez qu’elle existe et peut être définie.', 'InvalidOperation: (:) [], RuntimeException', 'PropertyNotFound');
    if (!objs.length) lost(); for (const o of objs) { if (o && o.$set) o.$set(k, v); else if (isObj(o)) { const key = Object.keys(o).find((x) => same(x, k)); if (!key && o.$t) lost(); o[key || k] = v; } else lost(); }
  }
  store(value); return shown;
}
const UNK = (name) => 'Le terme «' + name + '» n’est pas reconnu comme nom d’applet de commande, fonction, fichier de script ou programme exécutable. Vérifiez l’orthographe du nom, ou si un chemin d’accès existe, vérifiez que le chemin d’accès est correct et réessayez.';
function command(S, seg, input, ctx) {
  const name = seg[0].dyn ? expandWord(S, seg[0].v, ctx) : seg[0].v, c = lookup(name), fn = S.fns[low(name)];
  if (fn) return callBody(S, fn.body, seg.slice(1), ctx, fn.name);
  if (/\.ps1$/i.test(name) && (/[\\/]/.test(name) || !c)) { if (!/[\\/]/.test(name)) { S.errCmd = name; let there = false; try { readText(S, name, 'x'); there = true; } catch (e) { /* absent */ } fail(UNK(name), 'ObjectNotFound: (' + name + ':String) [], CommandNotFoundException', 'CommandNotFoundException', there ? 'Le script est bien là. PowerShell veut son chemin : .\\' + name : 'Aucun script ne porte ce nom ici.'); } return runScript(S, name, seg.slice(1), ctx); }
  if (!c || !moduleOk(S, c.mod)) {
    const nat = !c && NATIVE[low(name).replace(/\.exe$/, '')];
    if (nat) { const a = []; for (let i = 1; i < seg.length; i++) { if (seg[i].k === 'comma') { if (a.length) a[a.length - 1] += ','; continue; } const v = cell(val(S, seg[i], ctx)); if (a.length && /,$/.test(a[a.length - 1])) a[a.length - 1] += v; else a.push(v); } const o = nat(S, a, input); return arr(o).length ? String(arr(o).join('\n')).split('\n') : []; }
    S.errCmd = name; const e = new PSError(UNK(name), 'ObjectNotFound: (' + name + ':String) [], CommandNotFoundException', 'CommandNotFoundException', noCmd(S, name)); e.cmd = name; throw e;
  }
  S.errCmd = c.name; let a;
  try {
    a = bind(S, c, seg.slice(1), ctx);
    for (const r of c.req) if (!(r in a) && !(c.pipe && input.length)) return askMissing(S, c, seg, r);
    const doIt = () => { try { return c.fn(S, a, input, ctx) || []; } catch (e) { return soft(e); } };
    if (c.confirm && !a.Force && a.Confirm !== false && !a.WhatIf && !S.block) { const target = c.confirm(S, a, input); if (target) throw new Ask(['', 'Confirmer', 'Êtes-vous sûr de vouloir effectuer cette action ?', target], '[O] Oui  [T] Oui pour tout  [N] Non  [U] Non pour tout  [S] Suspendre  [?] Aide (la valeur par défaut est « O ») : ', (ans) => (/^(|o|t|y|a|oui)$/i.test(ans.trim()) ? doIt() : [])); }
    if (a.WhatIf) { const target = c.confirm ? c.confirm(S, a, input) : 'Opération « ' + c.name + ' » en cours sur la cible « ' + (cell(one(arr(a.Name || a.Identity || a.Path || a.ComputerName))) || here(S)) + ' ».'; return ['WhatIf : ' + target]; }
    return c.fn(S, a, input, ctx) || [];
  } catch (e) { return soft(e); }
  function soft(e) {
    if (!(e instanceof PSError)) { if (e instanceof Ask || e.flow || !(e instanceof Error)) throw e; if (/TypeError|ReferenceError|RangeError/.test(e.name)) console.error(e); e = new PSError(e.message); }
    if (e.cmd == null) e.cmd = c.name; const ea = a && a.ErrorAction != null ? low(cell(a.ErrorAction)) : ''; if (ea === 'silentlycontinue' || ea === 'ignore') { S.code = 1; return []; } if (ea === 'stop') e.stop = true; throw e;
  }
}
function askMissing(S, c, seg, p) {
  throw new Ask(['applet de commande ' + c.name + ' à la position 1 du pipeline de la commande', 'Fournissez des valeurs pour les paramètres suivants :'], p + ' : ', (ans) => {
    if (!ans.trim()) fail('Impossible de lier l’argument au paramètre « ' + p + ' », car il s’agit d’une chaîne vide.', 'InvalidData: (:) [' + c.name + '], ParameterBindingValidationException', 'ParameterArgumentValidationErrorEmptyStringNotAllowed,' + c.name);
    return command(S, seg.concat(lex('-' + p), { k: 'w', v: ans, q: 1 }), [], {});
  });
}
function exec(S, line) {
  const L = S.L; S.clear = false; S.steps = 0; S.deep = 0; S.inTry = 0; S.block = false; L.who = me(S);
  if (S.buf != null) { const end = !line.trim() && !/@["']\s*(\n|$)/.test(S.buf); S.buf += '\n' + line; if (!end && unfinished(S.buf)) return { out: '', ask: '>> ' }; line = S.buf; S.buf = null; }
  else if (S.pending) { const p = S.pending; S.pending = null; try { const r = p.then(line); S.code = 0; W.touch(L); return { out: render(r) }; } catch (e) { return handle(S, e, p.line || line); } }
  else if (closed(S)) return signIn(S, line.trim());
  const src = line.trim(); if (!src) return { out: '' };
  if (unfinished(src)) { S.buf = line; return { out: '', ask: '>> ' }; }
  L.clock += 2 + (src.length % 9); if (S.host && !W.up(L, S.host)) return { out: '[Uptime] ' + S.host + ' est en train de redémarrer. Attends une minute, ou passe sur une autre machine.' };
  if (S.remote && /^(exit|exit-pssession)$/i.test(src)) { S.remote = null; S.cwd = S.start; return { out: '' }; }
  if (S.remote && !W.up(L, S.remote)) { const h = S.remote; S.remote = null; S.cwd = S.start; return { out: 'Le traitement des données pour une commande distante a échoué : la session vers ' + h + ' est interrompue.\n' + TIP + h + ' redémarre. Tu es revenu sur ' + S.host + '.', err: true }; }
  if (S.stack.length && /^exit$/i.test(src)) { Object.assign(S, S.stack.pop()); return { out: '' }; }
  try { const out = runText(S, line, S.top || (S.top = {})); S.code = 0; W.touch(L); return { out: render(out), clear: S.clear }; } catch (e) { return handle(S, e, line); }
}
function handle(S, e, line) {
  if (e instanceof Ask) { S.pending = { then: e.then, line }; return { out: e.lines.join('\n'), ask: e.prompt, secret: !!e.secret }; }
  if (e.flow) { W.touch(S.L); return { out: '' }; }
  S.code = 1; W.touch(S.L);
  if (!(e instanceof PSError)) { if (!(e instanceof Error) || /TypeError|ReferenceError|RangeError/.test(e.name)) console.error(e); e = new PSError(e.message || String(e)); }
  const l = line.split('\n')[0], cmd = /ParserError/.test(e.cat || '') ? '' : e.cmd != null ? e.cmd : S.errCmd || '';
  return { out: (e.prev ? render(e.prev) + '\n' : '') + errText(cmd, e, l, cmd ? Math.max(0, low(l).indexOf(low(cmd))) : 0), err: true };
}

// ================================================================ pipeline
// Contexte d'un bloc { … } : l'objet en cours ($_), et les variables de l'endroit où le bloc est écrit
const sub = (sb, it) => ({ it, up: sb.$ctx || null });
def('Where-Object', 'FilterScript Property Value EQ? NE? GT? GE? LT? LE? Like? NotLike? Match? Contains?', { pos: ['FilterScript', 'Property', 'Value'], raw: true, pipe: true }, (S, a, input) => {
  const ops = ['EQ', 'NE', 'GT', 'GE', 'LT', 'LE', 'Like', 'NotLike', 'Match', 'Contains'];
  const args = a.$args;
  if (args[0] && args[0].$sb) return input.filter((it) => truthy(evalExpr(S, args[0].$sb, sub(args[0], it))));
  if (a.FilterScript && a.FilterScript.$sb) return input.filter((it) => truthy(evalExpr(S, a.FilterScript.$sb, sub(a.FilterScript, it))));
  const p = cell(a.Property ?? args[0]);
  let op = ops.find((o) => a[o]);
  let v = a.Value ?? args[1];
  if (!op && typeof args[1] === 'string' && /^-\w+$/.test(args[1])) { op = args[1].slice(1); v = args[2]; }
  if (!op) return input.filter((it) => truthy(prop(it, p)));
  return input.filter((it) => truthy(compare(prop(it, p), low(op), v)));
});
alias('where', 'Where-Object'); alias('?', 'Where-Object');
function calc(S, spec, it) {
  if (isObj(spec) && !spec.$sb) {
    const n = cell(spec.Name ?? spec.N ?? spec.Label ?? spec.L ?? spec.name ?? spec.n ?? 'Expression');
    const e = spec.Expression ?? spec.E ?? spec.expression ?? spec.e;
    return [n, e && e.$sb ? evalExpr(S, e.$sb, sub(e, it)) : prop(it, cell(e))];
  }
  return [cell(spec), prop(it, cell(spec))];
}
def('Select-Object', 'Property ExpandProperty First Last Skip Unique?', { pos: ['Property'], pipe: true }, (S, a, input) => {
  let rows = input.slice();
  if (a.Skip) rows = rows.slice(Number(a.Skip));
  if (a.First != null) rows = rows.slice(0, Number(a.First));
  if (a.Last != null) rows = rows.slice(-Number(a.Last));
  if (a.ExpandProperty) return rows.map((r) => prop(r, cell(a.ExpandProperty))).flat();
  if (!a.Property) return rows;
  const props = arr(a.Property);
  if (props.length === 1 && cell(props[0]) === '*') return rows.map((r) => O('Selected.' + tname(r), Object.assign({}, r, r.$hidden || {})));
  let out = rows.map((r) => { const o = {}; for (const p of props) { if (typeof p === 'string' && p.includes('*')) { for (const k of keysOf(r).filter((k) => wild(k, p))) o[k] = r[k]; continue; } const [k, v] = calc(S, p, r); const real = typeof p === 'string' ? (keysOf(r).concat(keysOf(r.$hidden || {})).find((x) => same(x, k)) || k) : k; o[real] = v; } return O('Selected.' + tname(r), o); });
  if (a.Unique) { const seen = new Set(); out = out.filter((o) => { const k = JSON.stringify(o); if (seen.has(k)) return false; seen.add(k); return true; }); }
  return out;
});
alias('select', 'Select-Object');
def('Sort-Object', 'Property Descending? Unique?', { pos: ['Property'], pipe: true }, (S, a, input) => {
  const props = arr(a.Property);
  const key = (r) => (props.length ? props.map((p) => (isObj(p) ? calc(S, p, r)[1] : prop(r, cell(p)))) : [r]);
  const cmp = (x, y) => { const A = key(x), B = key(y); for (let i = 0; i < A.length; i++) { const p = A[i], q = B[i]; if (p === q) continue; const r = typeof p === 'number' && typeof q === 'number' ? p - q : cell(p).localeCompare(cell(q), 'en', { numeric: true }); if (r) return r; } return 0; };
  let out = input.slice().sort(cmp);
  if (a.Descending) out.reverse();
  if (a.Unique) out = out.filter((r, i) => i === 0 || cmp(r, out[i - 1]) !== 0);
  return out;
});
alias('sort', 'Sort-Object');
def('Format-Table', 'Property AutoSize? Wrap? GroupBy HideTableHeaders?', { pos: ['Property'], pipe: true }, (S, a, input) => {
  const objs = input.filter(isObj); if (!objs.length) return input;
  const props = a.Property ? arr(a.Property) : null;
  if (!props) return [FMT(table(objs, objs[0].$v && objs[0].$v.t === 'table' ? objs[0].$v.c : keysOf(objs[0]).slice(0, 10)))];
  const rows = objs.map((r) => { const o = {}; for (const p of props) { const [k, v] = calc(S, p, r); o[cell(k)] = v; } return o; });
  return [FMT(table(rows, keysOf(rows[0])))];
});
alias('ft', 'Format-Table');
def('Format-List', 'Property', { pos: ['Property'], pipe: true }, (S, a, input) => {
  const objs = input.filter(isObj); if (!objs.length) return input;
  const props = a.Property ? arr(a.Property) : ['*'];
  const rows = objs.map((r) => {
    if (props.length === 1 && cell(props[0]) === '*') return Object.assign({}, r, r.$hidden || {});
    const o = {}; for (const p of props) { if (typeof p === 'string' && p.includes('*')) { const all = Object.assign({}, r, r.$hidden || {}); for (const k of keysOf(all).filter((k) => wild(k, p))) o[k] = all[k]; continue; } const [k, v] = calc(S, p, r); const all = Object.assign({}, r, r.$hidden || {}); o[keysOf(all).find((x) => same(x, k)) || k] = v; } return o;
  });
  return [FMT(list(rows))];
});
alias('fl', 'Format-List');
def('Measure-Object', 'Property Sum? Average? Maximum? Minimum? Line?', { pos: ['Property'], pipe: true }, (S, a, input) => {
  const p = a.Property ? cell(a.Property) : null;
  const vals = p ? input.map((r) => Number(prop(r, p))).filter((x) => !isNaN(x)) : [];
  const o = { Count: input.length, Average: a.Average ? vals.reduce((x, y) => x + y, 0) / (vals.length || 1) : null, Sum: a.Sum ? vals.reduce((x, y) => x + y, 0) : null, Maximum: a.Maximum ? Math.max(...vals) : null, Minimum: a.Minimum ? Math.min(...vals) : null, Property: p };
  return [O('GenericMeasureInfo', o, LST('Count', 'Average', 'Sum', 'Maximum', 'Minimum', 'Property'))];
});
alias('measure', 'Measure-Object');
def('Group-Object', 'Property NoElement?', { pos: ['Property'], pipe: true }, (S, a, input) => {
  const p = cell(a.Property), m = new Map();
  for (const r of input) { const k = cell(prop(r, p)); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
  return [...m].map(([k, g]) => O('GroupInfo', a.NoElement ? { Count: g.length, Name: k } : { Count: g.length, Name: k, Group: g.map((x) => '@{' + keysOf(x).slice(0, 2).map((y) => y + '=' + cell(x[y])).join('; ') + '}') }, a.NoElement ? T('Count', 'Name') : T('Count', 'Name', 'Group')));
});
alias('group', 'Group-Object');
def('ForEach-Object', 'Process MemberName', { pos: ['Process'], pipe: true }, (S, a, input) => {
  if (a.MemberName || (a.Process && !a.Process.$sb)) return input.map((r) => prop(r, cell(a.MemberName || a.Process)));
  const out = []; inBlock(S, () => { for (const it of input) loop(() => out.push(...runText(S, a.Process.$sb, sub(a.Process, it)))); }); return out;
});
alias('foreach', 'ForEach-Object'); alias('%', 'ForEach-Object');
def('Get-Member', 'MemberType', { pipe: true }, (S, a, input) => {
  const r = input.find(isObj); if (!r) return [];
  const all = Object.assign({}, r, r.$hidden || {});
  return [FMT(['', '   TypeName: ' + (r.$tn || 'Microsoft.Management.Infrastructure.CimInstance#' + tname(r))]), ...keysOf(all).sort().map((k) => O('MemberDefinition', { Name: k, MemberType: 'Property', Definition: (typeof all[k] === 'boolean' ? 'bool ' : typeof all[k] === 'number' ? 'long ' : 'string ') + k + ' {get;' + (r.$set ? 'set;' : '') + '}' }, T('Name', 'MemberType', 'Definition')))];
});
alias('gm', 'Get-Member');

// ---------------------------------------------------------------- noyau partagé avec les autres parties
W.core = { O, T, LST, FMT, HOST, isObj, tname, cell, keysOf, table, list, render, arr, PSError, Ask, fail, notFound, errorLines, TIP, lex, lit, getVar, prop, one, val, evalExpr, truthy, compare, wild, dt, span, fmtDate, CMDS, ALIAS, def, alias, lookup, moduleOk, here, runText, runScript, exec, side, sub, inBlock, UNK, NATIVE, need };
})(typeof window !== 'undefined' ? window : globalThis);

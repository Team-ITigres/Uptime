/* Uptime · Des données et un site : SQL — modèle du simulateur (sans DOM). Espace de noms unique : G.BSQ.
   1. outils   2. HTML (repris de btsweb)   3. SQL : lexique et grammaire (d'après courses/db)   4. SQL : types et nombres exacts
   5. SQL : analyse et calcul des expressions   6. SELECT   7. modification, tables, droits   8. PHP (sous-ensemble) et PDO
   9. site : exécution d'une page, aperçu   10. la base d'Aurora, état d'une mission, sauvegarde
   Le moteur SQL suit PostgreSQL 17 : mêmes règles, mêmes messages, mêmes positions d'erreur. */
(function (G) {
'use strict';
const X = G.BSQ = {};

// ===================================================================== 1. outils
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const strip = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '');
const norm = s => strip(s).toLowerCase().replace(/[  \s]+/g, ' ').replace(/[’`]/g, "'").trim();
const words = s => norm(s).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
const clone = o => o == null ? o : JSON.parse(JSON.stringify(o));
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const p2 = n => String(n).padStart(2, '0');
X.util = { esc, strip, norm, words, clone, has, p2 };

// ===================================================================== 2. HTML
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style', 'textarea', 'title']);
const BLOCK = new Set(['address', 'article', 'aside', 'blockquote', 'div', 'dl', 'fieldset', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'ul']);
const KNOWN = new Set([...VOID, ...RAW, ...BLOCK, 'html', 'head', 'body', 'a', 'abbr', 'b', 'button', 'caption', 'cite', 'code', 'dd', 'details', 'dt', 'em', 'figcaption', 'i', 'iframe', 'label', 'legend', 'li', 'mark', 'optgroup', 'option', 'output', 'picture', 'q', 's', 'select', 'small', 'span', 'strong', 'sub', 'summary', 'sup', 'tbody', 'td', 'template', 'tfoot', 'th', 'thead', 'time', 'tr', 'u', 'video', 'audio', 'noscript']);
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', eacute: 'é', egrave: 'è', agrave: 'à', ecirc: 'ê', ccedil: 'ç', copy: '©', euro: '€', laquo: '«', raquo: '»', hellip: '…', rsquo: '’', middot: '·', ndash: '–', mdash: '—' };
const decode = s => s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
  if (e[0] === '#') { const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m; }
  return has(ENT, e) ? ENT[e] : m;
});
const mkEl = (tag, attrs, line) => ({ t: 'el', tag, attrs: attrs || {}, kids: [], up: null, line: line || 0 });
const mkTx = (v, line) => ({ t: 'tx', v, up: null, line: line || 0 });
const put = (p, k) => { k.up = p; p.kids.push(k); return k; };

/* Analyse tolérante, comme un navigateur : elle produit toujours un arbre. Les remarques reprennent les messages du
   validateur du W3C (en anglais) ; « help » les explique en français. */
function parseHTML(src) {
  src = String(src == null ? '' : src);
  const root = mkEl('#doc', {}, 1), P = []; let cur = root, i = 0, line = 1, doctype = false;
  const bad = (ln, sev, msg, help) => P.push({ line: ln, sev, msg, help, lang: 'html' });
  const eat = n => { for (let k = 0; k < n; k++) if (src[i + k] === '\n') line++; i += n; };
  const open = tag => { for (let n = cur; n && n !== root; n = n.up) if (n.tag === tag) return n; return null; };
  while (i < src.length) {
    if (src.startsWith('<!--', i)) { const e = src.indexOf('-->', i + 4); if (e < 0) { bad(line, 'err', 'End of file inside comment.', 'Le commentaire ouvert par <!-- n\'est jamais fermé par -->.'); break; } eat(e + 3 - i); continue; }
    if (/^<!doctype/i.test(src.slice(i, i + 9))) { doctype = true; const e = src.indexOf('>', i); eat((e < 0 ? src.length : e + 1) - i); continue; }
    if (src[i] === '<' && /[a-z/]/i.test(src[i + 1] || '')) {
      const ln = line, close = src[i + 1] === '/';
      const m = /^<\/?([a-z][a-z0-9-]*)/i.exec(src.slice(i, i + 60));
      if (!m) { eat(1); continue; }
      const tag = m[1].toLowerCase(); let j = i + m[0].length; const attrs = {}; let broken = false;
      while (j < src.length && src[j] !== '>') {
        if (src[j] === '<') { broken = true; break; }
        if (/[\s/]/.test(src[j])) { j++; continue; }
        const a = /^([^\s=>/<]+)(\s*=\s*("[^"]*"|'[^']*'|[^\s>]+))?/.exec(src.slice(j)); if (!a) { j++; continue; }
        let v = a[3]; if (v != null) {
          if (/^["'“”«]/.test(v) && !/^("[^"]*"|'[^']*')$/.test(v)) bad(ln, 'err', `Attribute “${a[1]}” without a closing quote.`, `La valeur de ${a[1]} commence par un guillemet qui n'est pas refermé. Utilise des guillemets droits " au début et à la fin.`);
          v = v.replace(/^(["'])([\s\S]*)\1$/, '$2').replace(/^["']/, '');
        }
        const nm = a[1].toLowerCase();
        if (has(attrs, nm)) bad(ln, 'err', `Duplicate attribute “${nm}”.`, `L'attribut ${nm} est écrit deux fois dans la même balise : seul le premier compte.`);
        else attrs[nm] = v == null ? '' : decode(v);
        j += a[0].length;
      }
      if (j >= src.length || broken) bad(ln, 'err', 'Saw “<” when expecting an attribute name. Probable cause: Missing “>” immediately before.', `La balise <${close ? '/' : ''}${tag} n'est pas terminée : il manque le signe > à la fin.`);
      eat((broken ? j : Math.min(src.length, j + 1)) - i);
      if (close) {
        if (VOID.has(tag)) { bad(ln, 'err', `Stray end tag “${tag}”.`, `<${tag}> est une balise seule : elle n'a pas de fermeture.`); continue; }
        const o = open(tag);
        if (!o) { bad(ln, 'err', `Stray end tag “${tag}”.`, `</${tag}> ferme une balise qui n'a pas été ouverte ici.`); continue; }
        for (let n = cur; n !== o; n = n.up) if (!['li', 'p', 'td', 'th', 'tr', 'option', 'dt', 'dd'].includes(n.tag)) bad(n.line, 'err', `Unclosed element “${n.tag}”.`, `<${n.tag}> est ouverte ligne ${n.line} mais </${n.tag}> manque avant </${tag}>.`); else bad(n.line, 'warn', `Unclosed element “${n.tag}”.`, `Le navigateur ferme <${n.tag}> tout seul, mais écris </${n.tag}> : le code se relit mieux.`);
        cur = o.up; continue;
      }
      if (!KNOWN.has(tag)) bad(ln, 'err', `Element “${tag}” not allowed as child of element “${cur.tag === '#doc' ? 'body' : cur.tag}” in this context.`, `La balise <${tag}> n'existe pas en HTML. Faute de frappe ?`);
      if (BLOCK.has(tag) && open('p') && cur.tag === 'p') { bad(cur.line, 'warn', 'Unclosed element “p”.', `Un <p> ne peut pas contenir <${tag}> : le navigateur le ferme avant. Écris </p>.`); cur = cur.up; }
      if (tag === 'li' && cur.tag === 'li') { bad(cur.line, 'warn', 'Unclosed element “li”.', 'Chaque élément de liste se termine par </li>.'); cur = cur.up; }
      if (tag === 'li' && !['ul', 'ol'].includes(cur.tag)) bad(ln, 'err', `Element “li” not allowed as child of element “${cur.tag}” in this context.`, 'Un <li> se place toujours dans une liste <ul> ou <ol>.');
      if (['td', 'th'].includes(tag) && ['td', 'th'].includes(cur.tag)) cur = cur.up;
      if (tag === 'tr' && ['td', 'th', 'tr'].includes(cur.tag)) while (['td', 'th', 'tr'].includes(cur.tag)) cur = cur.up;
      const el = put(cur, mkEl(tag, attrs, ln));
      if (tag === 'img' && !has(attrs, 'alt')) bad(ln, 'warn', 'An “img” element must have an “alt” attribute, except under certain conditions.', 'Ajoute alt="…" : le texte lu à la place de l\'image par un lecteur d\'écran.');
      if (VOID.has(tag)) continue;
      if (RAW.has(tag)) {
        const re = new RegExp('</' + tag + '\\s*>', 'i'), rest = src.slice(i), mm = re.exec(rest);
        const txt = mm ? rest.slice(0, mm.index) : rest; if (txt) put(el, mkTx(tag === 'script' || tag === 'style' ? txt : decode(txt), line));
        if (!mm) bad(ln, 'err', `Unclosed element “${tag}”.`, `Il manque </${tag}> : tout le reste du fichier est avalé par cette balise.`);
        eat(mm ? mm.index + mm[0].length : rest.length); continue;
      }
      cur = el; continue;
    }
    let e = src.indexOf('<', i + 1); if (e < 0) e = src.length;
    const t = src.slice(i, e); if (t.trim() || cur.tag !== '#doc') put(cur, mkTx(decode(t), line)); eat(e - i);
  }
  for (let n = cur; n && n !== root; n = n.up) if (!['html', 'body'].includes(n.tag)) bad(n.line, ['li', 'p'].includes(n.tag) ? 'warn' : 'err', `Unclosed element “${n.tag}”.`, `<${n.tag}> est ouverte ligne ${n.line} et jamais fermée : ajoute </${n.tag}>.`);
  if (!doctype && /<(html|body|head)/i.test(src)) bad(1, 'err', 'Start tag seen without seeing a doctype first. Expected “<!DOCTYPE html>”.', 'La première ligne d\'une page est <!DOCTYPE html>.');
  const seen = {}; all(root).forEach(n => { const id = n.attrs.id; if (id) { if (seen[id]) bad(n.line, 'err', `Duplicate ID “${id}”.`, `Deux éléments portent id="${id}" : un id est unique dans la page.`); seen[id] = 1; } });
  let ix = 0; all(root).forEach(n => { n.ix = ix++; });
  P.sort((a, b) => a.line - b.line);
  return { root, problems: P, doctype };
}
function all(n, out = []) { for (const k of n.kids) if (k.t === 'el') { out.push(k); all(k, out); } return out; }
function text(n) { return n == null ? '' : n.t === 'tx' ? n.v : ['script', 'style'].includes(n.tag) ? '' : n.kids.map(text).join(n.tag === '#doc' ? ' ' : ''); }
const flat = n => text(n).replace(/\s+/g, ' ').trim();
const ownText = n => n.kids.filter(k => k.t === 'tx').map(k => k.v).join('').trim();
const body = doc => all(doc.root).find(n => n.tag === 'body') || doc.root;
function serialize(n) {
  if (n.t === 'tx') return n.up && ['script', 'style'].includes(n.up.tag) ? n.v : esc(n.v).replace(/&#39;/g, "'").replace(/&quot;/g, '"');
  const a = Object.entries(n.attrs).map(([k, v]) => v === '' ? ' ' + k : ` ${k}="${esc(v)}"`).join('');
  return n.tag === '#doc' ? n.kids.map(serialize).join('') : VOID.has(n.tag) ? `<${n.tag}${a}>` : `<${n.tag}${a}>${n.kids.map(serialize).join('')}</${n.tag}>`;
}
X.html = { parse: parseHTML, all, text, flat, ownText, body, serialize, VOID, KNOWN };


// ===================================================================== 3. SQL : lexique et grammaire
class SqlErr extends Error { constructor(m, o = {}) { super(m); Object.assign(this, { code: '42601' }, o); } }
X.SqlErr = SqlErr;
const sim = (m, pos) => { throw new SqlErr('(simulation) ' + m, { sim: true, pos }); };
const RESERVED = new Set('ALL ANALYSE ANALYZE AND ANY ARRAY AS ASC ASYMMETRIC BOTH CASE CAST CHECK COLLATE COLUMN CONSTRAINT CREATE CURRENT_CATALOG CURRENT_DATE CURRENT_ROLE CURRENT_TIME CURRENT_TIMESTAMP CURRENT_USER DEFAULT DEFERRABLE DESC DISTINCT DO ELSE END EXCEPT FALSE FETCH FOR FOREIGN FROM GRANT GROUP HAVING IN INITIALLY INTERSECT INTO LATERAL LEADING LIMIT LOCALTIME LOCALTIMESTAMP NOT NULL OFFSET ON ONLY OR ORDER PLACING PRIMARY REFERENCES RETURNING SELECT SESSION_USER SOME SYMMETRIC TABLE THEN TO TRAILING TRUE UNION UNIQUE USER USING VARIADIC WHEN WHERE WINDOW WITH'.split(' '));
const JOINW = new Set('CROSS FULL ILIKE INNER IS ISNULL JOIN LEFT LIKE NATURAL NOTNULL OUTER OVERLAPS RIGHT SIMILAR'.split(' '));
const NOLABEL = new Set('CHAR CHARACTER DAY FILTER HOUR MINUTE MONTH OVER PRECISION SECOND VARYING WITHIN WITHOUT YEAR'.split(' '));
/* Le lexique s'arrête au premier caractère impossible : l'erreur n'est levée que si la grammaire arrive jusque-là, comme dans PostgreSQL. */
const lex = sql => {
  const out = []; let i = 0; const n = sql.length, bad = (m, pos) => { out.push({ t: 'bad', err: new SqlErr(m, { pos }), pos }); return out; };
  while (i < n) {
    const c = sql[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '-' && sql[i + 1] === '-') { while (i < n && sql[i] !== '\n') i++; continue; }
    if (c === '/' && sql[i + 1] === '*') { const j = sql.indexOf('*/', i + 2); if (j < 0) return bad('unterminated /* comment at or near "' + sql.slice(i) + '"', i); i = j + 2; continue; }
    const pos = i;
    if (c === "'") {
      let s = ''; i++;
      while (i < n) { if (sql[i] === "'") { if (sql[i + 1] === "'") { s += "'"; i += 2; continue; } break; } s += sql[i++]; }
      if (i >= n) return bad('unterminated quoted string at or near "' + sql.slice(pos) + '"', pos);
      i++; out.push({ t: 'str', v: s, pos, raw: sql.slice(pos, i) }); continue;
    }
    if (c === '"') { let s = ''; i++; while (i < n && sql[i] !== '"') s += sql[i++]; if (i >= n) return bad('unterminated quoted identifier at or near "' + sql.slice(pos) + '"', pos); i++; if (!s) return bad('zero-length delimited identifier at or near """"', pos); out.push({ t: 'qid', v: s, pos, raw: '"' + s + '"' }); continue; }
    if (/\d/.test(c) || (c === '.' && /\d/.test(sql[i + 1] || ''))) { const m = /^(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/.exec(sql.slice(i)); i += m[0].length; if (/[A-Za-z_À-ɏ]/.test(sql[i] || '')) { let j = i; while (/[\wÀ-ɏ]/.test(sql[j] || '')) j++; return bad(`trailing junk after numeric literal at or near "${sql.slice(pos, j)}"`, pos); } out.push({ t: 'num', v: m[0], raw: m[0], pos }); continue; }
    if (c === '$' && /\d/.test(sql[i + 1] || '')) { const m = /^\$(\d+)/.exec(sql.slice(i)); i += m[0].length; out.push({ t: 'par', v: +m[1], raw: m[0], pos }); continue; }
    if (/[A-Za-z_\u0080-￿]/.test(c)) { let s = ''; while (i < n && /[\w$\u0080-￿]/.test(sql[i])) s += sql[i++]; out.push({ t: 'id', v: s, u: s.toUpperCase(), raw: s, pos }); continue; }
    const two = sql.slice(i, i + 2);
    if (['::', '<>', '!=', '<=', '>=', '||', '=>'].includes(two)) { out.push({ t: 'op', v: two, raw: two, pos }); i += 2; continue; }
    if ('(),;.*+-/%=<>[]:'.includes(c)) { out.push({ t: 'op', v: c, raw: c, pos }); i++; continue; }
    if (c === '~') { out.push({ t: 'bad', err: new SqlErr('(simulation) l\'opérateur ~ (expression régulière) n\'est pas simulé : utilise LIKE ou ILIKE.', { sim: true, pos }), pos }); return out; }
    return bad(`syntax error at or near "${c}"`, pos);
  }
  return out;
};
const TYPES = { integer: 'int4', int: 'int4', int4: 'int4', smallint: 'int2', int2: 'int2', bigint: 'int8', int8: 'int8', numeric: 'num', decimal: 'num', real: 'float', float: 'float', float8: 'float', text: 'text', varchar: 'varchar', char: 'char', character: 'char', bpchar: 'char', boolean: 'bool', bool: 'bool', date: 'date', time: 'time', timestamp: 'ts', timestamptz: 'tstz', interval: 'iv' };
const SERIAL = { serial: 'int4', bigserial: 'int8', smallserial: 'int2' };
function Parser(src) { this.src = src; this.k = lex(src); this.i = 0; }
Parser.prototype = {
  peek(o = 0) { const t = this.k[this.i + o]; if (t && t.t === 'bad' && !o) throw t.err; return t; },
  is(v, o = 0) { const t = this.peek(o); return !!t && ((t.t === 'id' && t.u === v) || (t.t === 'op' && t.v === v)); },
  seq(...w) { return w.every((x, k) => this.is(x, k)); },
  eat(v) { return this.is(v) ? this.k[this.i++] : null; },
  need(v) { return this.eat(v) || this.fail(); },
  fail(t) { t = t || this.peek(); if (!t) throw new SqlErr('syntax error at end of input', { pos: this.src.replace(/\s+$/, '').length }); throw new SqlErr(`syntax error at or near "${t.raw}"`, { pos: t.pos }); },
  end() { this.eat(';'); if (this.peek()) this.fail(); },
  ident(any) { const t = this.peek(); if (t && (t.t === 'qid' || (t.t === 'id' && (any || !RESERVED.has(t.u))))) { this.i++; return t.t === 'qid' ? t.v : t.v.toLowerCase(); } this.fail(); },
  table() { const t = this.peek(), a = this.ident(); if (this.eat('.')) { const b = this.ident(true); if (a !== 'public') throw new SqlErr(`relation "${a}.${b}" does not exist`, { pos: t.pos, code: '42P01' }); return { n: b, pos: t.pos }; } return { n: a, pos: t.pos }; },
  list(f) { const r = [f.call(this)]; while (this.eat(',')) r.push(f.call(this)); return r; },
  cols() { this.need('('); const r = this.list(function () { const p = this.peek(); return { n: this.ident(), pos: p && p.pos }; }); this.need(')'); return r; },
  type() {
    const t = this.peek(); let n = this.ident(true); const arg = () => { if (!this.eat('(')) return []; const r = this.list(function () { const x = this.peek(); if (!x || x.t !== 'num') this.fail(); this.i++; return +x.v; }); this.need(')'); return r; };
    if (n === 'double' && this.eat('PRECISION')) return { k: 'float' };
    if (n === 'character' && this.eat('VARYING')) n = 'varchar';
    if (SERIAL[n]) return { k: SERIAL[n], serial: true };
    const k = has(TYPES, n) ? TYPES[n] : null; if (!k) throw new SqlErr(`type "${n}" does not exist`, { pos: t.pos, code: '42704' });
    const a = arg(), ty = { k };
    if (k === 'num' && a.length) { ty.p = a[0]; ty.s = a[1] || 0; } if (k === 'varchar' && a.length) ty.len = a[0]; if (k === 'char') ty.len = a[0] || 1;
    if (k === 'time' || k === 'ts') { if (this.eat('WITH')) { this.need('TIME'); this.need('ZONE'); if (k === 'ts') ty.k = 'tstz'; } else if (this.eat('WITHOUT')) { this.need('TIME'); this.need('ZONE'); } }
    return ty;
  },
  expr() { return this.or(); },
  or() { let a = this.and(), t; while ((t = this.eat('OR'))) a = { k: 'bin', op: 'OR', a, b: this.and(), pos: t.pos }; return a; },
  and() { let a = this.not(), t; while ((t = this.eat('AND'))) a = { k: 'bin', op: 'AND', a, b: this.not(), pos: t.pos }; return a; },
  not() { const t = this.eat('NOT'); return t ? { k: 'not', a: this.not(), pos: t.pos } : this.isx(); },
  isx() { let a = this.cmp(); for (;;) { const t = this.eat('IS'); if (!t) return a; const not = !!this.eat('NOT'); if (this.eat('NULL')) a = { k: 'isnull', a, not, pos: t.pos }; else if (this.eat('TRUE')) a = { k: 'isbool', a, v: true, not, pos: t.pos }; else if (this.eat('FALSE')) a = { k: 'isbool', a, v: false, not, pos: t.pos }; else this.fail(); } },
  cmp() { const a = this.rng(), t = this.peek(); if (t && t.t === 'op' && ['=', '<>', '!=', '<', '>', '<=', '>='].includes(t.v)) { this.i++; const r = { k: 'bin', op: t.v === '!=' ? '<>' : t.v, a, b: this.rng(), pos: t.pos }; const u = this.peek(); if (u && u.t === 'op' && ['=', '<>', '!=', '<', '>', '<=', '>='].includes(u.v)) this.fail(u); return r; } return a; },
  rng() {
    let a = this.cat();
    for (;;) {
      const not = this.is('NOT') && ['LIKE', 'ILIKE', 'IN', 'BETWEEN'].some(w => this.is(w, 1)); if (not) this.i++;
      const t = this.peek(); if (!t) return a;
      if (this.eat('LIKE') || this.eat('ILIKE')) { a = { k: 'like', a, b: this.cat(), not, ci: t.u === 'ILIKE', pos: t.pos }; continue; }
      if (this.eat('IN')) { this.need('('); if (this.is('SELECT')) { const s = this.query(); this.need(')'); a = { k: 'insub', a, s, not, pos: t.pos }; } else { const list = this.list(this.expr); this.need(')'); a = { k: 'in', a, list, not, pos: t.pos }; } continue; }
      if (this.eat('BETWEEN')) { const lo = this.cat(); this.need('AND'); a = { k: 'between', a, lo, hi: this.cat(), not, pos: t.pos }; continue; }
      return a;
    }
  },
  cat() { let a = this.add(), t; while ((t = this.eat('||'))) a = { k: 'bin', op: '||', a, b: this.add(), pos: t.pos }; return a; },
  add() { let a = this.mul(), t; while ((t = this.eat('+') || this.eat('-'))) a = { k: 'bin', op: t.v, a, b: this.mul(), pos: t.pos }; return a; },
  mul() { let a = this.un(), t; while ((t = this.eat('*') || this.eat('/') || this.eat('%'))) a = { k: 'bin', op: t.v, a, b: this.un(), pos: t.pos }; return a; },
  un() { const t = this.eat('-') || this.eat('+'); if (t) { const a = this.un(); return t.v === '+' ? a : a.k === 'num' && a.v[0] !== '-' ? { k: 'num', v: '-' + a.v, pos: t.pos } : { k: 'neg', a, pos: t.pos }; } return this.post(); },
  post() { let a = this.prim(), t; while ((t = this.eat('::'))) a = { k: 'cast', a, ty: this.type(), pos: a.pos }; return a; },
  prim() {
    const t = this.peek(); if (!t) this.fail();
    if (t.t === 'num') { this.i++; return { k: 'num', v: t.v, pos: t.pos }; }
    if (t.t === 'str') { this.i++; return { k: 'str', v: t.v, pos: t.pos }; }
    if (t.t === 'par') { this.i++; return { k: 'par', n: t.v, pos: t.pos }; }
    if (this.eat('(')) { if (this.is('SELECT')) { const s = this.query(); this.need(')'); return { k: 'sub', s, pos: t.pos }; } const e = this.expr(); this.need(')'); return e; }
    if (t.t === 'id') {
      if (t.u === 'NULL') { this.i++; return { k: 'null', pos: t.pos }; }
      if (t.u === 'TRUE' || t.u === 'FALSE') { this.i++; return { k: 'bool', v: t.u === 'TRUE', pos: t.pos }; }
      if (t.u === 'CASE') { this.i++; const base = this.is('WHEN') ? null : this.expr(), whens = []; while (this.eat('WHEN')) { const c = this.expr(); this.need('THEN'); whens.push([c, this.expr()]); } if (!whens.length) this.fail(); const els = this.eat('ELSE') ? this.expr() : null; this.need('END'); return { k: 'case', base, whens, els, pos: t.pos }; }
      if (t.u === 'CAST') { this.i++; this.need('('); const a = this.expr(); this.need('AS'); const ty = this.type(); this.need(')'); return { k: 'cast', a, ty, pos: t.pos }; }
      if (t.u === 'EXISTS' && this.is('(', 1)) { this.i += 2; const s = this.query(); this.need(')'); return { k: 'exists', s, pos: t.pos }; }
      if (t.u === 'EXTRACT' && this.is('(', 1)) { this.i += 2; const f = this.ident(true); this.need('FROM'); const a = this.expr(); this.need(')'); return { k: 'extract', f, a, pos: t.pos }; }
      if ((t.u === 'DATE' || t.u === 'INTERVAL' || t.u === 'TIME' || t.u === 'TIMESTAMP') && this.peek(1) && this.peek(1).t === 'str') { this.i += 2; const s = this.k[this.i - 1]; return { k: 'cast', a: { k: 'str', v: s.v, pos: s.pos }, ty: { k: TYPES[t.u.toLowerCase()] }, pos: t.pos }; }
      if (/^(CURRENT_DATE|CURRENT_TIMESTAMP|CURRENT_TIME|LOCALTIMESTAMP|CURRENT_USER|SESSION_USER|USER)$/.test(t.u)) { this.i++; return { k: 'fn', n: t.u.toLowerCase(), args: [], kw: true, pos: t.pos }; }
      if (RESERVED.has(t.u)) this.fail();
    }
    if (t.t === 'id' || t.t === 'qid') {
      const p = [this.ident()];
      if (this.is('(')) {
        this.i++; const f = { k: 'fn', n: p[0], args: [], pos: t.pos };
        if (this.eat('*')) f.star = true; else if (!this.is(')')) { if (this.eat('DISTINCT')) f.distinct = true; f.args = this.list(this.expr); if (this.eat('ORDER')) { this.need('BY'); f.order = this.orders(); } }
        this.need(')'); if (this.is('FILTER')) sim('FILTER n\'est pas simulé : filtre avec WHERE.', this.peek().pos); if (this.is('OVER')) sim('les fonctions de fenêtrage (OVER) ne sont pas simulées ici.', this.peek().pos); return f;
      }
      while (this.eat('.')) { if (this.eat('*')) return { k: 'star', tbl: p.join('.'), pos: t.pos }; p.push(this.ident(true)); }
      return { k: 'col', p: p.length > 2 ? p.slice(-2) : p, pos: t.pos };
    }
    this.fail();
  },
  orders() { return this.list(function () { const e = this.expr(); let desc = false, nulls = null; if (this.eat('DESC')) desc = true; else this.eat('ASC'); if (this.eat('NULLS')) { nulls = this.eat('FIRST') ? 'first' : (this.need('LAST'), 'last'); } return { e, desc, nulls }; }); },
  label() { const t = this.peek(); if (this.eat('AS')) return this.ident(true); if (t && (t.t === 'qid' || (t.t === 'id' && !RESERVED.has(t.u) && !JOINW.has(t.u) && !NOLABEL.has(t.u)))) return this.ident(); return null; },
  query() {
    const q0 = this.core(); let q = q0;
    while (this.is('UNION') || this.is('EXCEPT') || this.is('INTERSECT')) { const t = this.k[this.i++]; if (t.u !== 'UNION') sim(`${t.u} n'est pas simulé ici.`, t.pos); const all = !!this.eat('ALL'); q = { k: 'union', all, a: q, b: this.core(), pos: t.pos }; }
    if (this.eat('ORDER')) { this.need('BY'); q.order = this.orders(); }
    for (let k = 0; k < 2; k++) { if (this.eat('LIMIT')) q.limit = this.eat('ALL') ? null : this.expr(); else if (this.eat('OFFSET')) { q.offset = this.expr(); this.eat('ROWS') || this.eat('ROW'); } }
    return q;
  },
  core() {
    if (this.is('(')) sim('retire les parenthèses autour de cette requête.', this.peek().pos);
    const t = this.need('SELECT'), s = { k: 'select', cols: [], pos: t.pos }; if (this.eat('DISTINCT')) s.distinct = true; else this.eat('ALL');
    if (!this.is('FROM')) s.cols = this.list(function () { const x = this.eat('*'); if (x) return { e: { k: 'star', pos: x.pos } }; const e = this.expr(); return { e, as: e.k === 'star' ? null : this.label() }; });
    if (this.eat('FROM')) {
      s.from = this.source(); s.joins = [];
      for (;;) {
        if (this.eat(',')) { s.joins.push({ type: 'cross', src: this.source() }); continue; }
        if (this.is('NATURAL')) sim('NATURAL JOIN n\'est pas simulé : écris la condition avec ON.', this.peek().pos);
        if (this.eat('CROSS')) { this.need('JOIN'); s.joins.push({ type: 'cross', src: this.source() }); continue; }
        let type = null; if (this.is('JOIN') || this.is('INNER')) { this.eat('INNER'); type = 'inner'; } else if (this.is('LEFT') || this.is('RIGHT') || this.is('FULL')) { type = this.k[this.i++].u.toLowerCase(); this.eat('OUTER'); } if (!type) break;
        this.need('JOIN'); const j = { type, src: this.source() }; if (this.eat('USING')) j.using = this.cols(); else { this.need('ON'); j.on = this.expr(); } s.joins.push(j);
      }
    }
    if (this.eat('WHERE')) s.where = this.expr();
    if (this.eat('GROUP')) { this.need('BY'); s.group = this.list(this.expr); }
    if (this.eat('HAVING')) s.having = this.expr();
    return s;
  },
  source() {
    const t = this.peek();
    if (this.eat('(')) { const sub = this.query(); this.need(')'); const as = this.label(); return { sub, as: as || '?', pos: t.pos }; }
    const x = this.table(); if (this.is('(')) sim('les fonctions dans FROM ne sont pas simulées.', t.pos);
    return { t: x.n, as: this.label() || x.n, ali: false, pos: x.pos };
  },
  colcons(col) { // contraintes écrites à la suite d'une colonne
    for (;;) {
      let nm = null; if (this.eat('CONSTRAINT')) nm = this.ident(); const t = this.peek(); if (!t) return;
      if (this.eat('NOT')) { this.need('NULL'); col.nn = true; } else if (this.eat('NULL')) { /* autorisé, sans effet */ }
      else if (this.eat('DEFAULT')) col.def = this.cat();
      else if (this.eat('PRIMARY')) { this.need('KEY'); col.cons.push({ t: 'p', n: nm, cols: [col.n] }); }
      else if (this.eat('UNIQUE')) col.cons.push({ t: 'u', n: nm, cols: [col.n] });
      else if (this.eat('CHECK')) { this.need('('); const e = this.expr(); this.need(')'); col.cons.push({ t: 'c', n: nm, e, one: col.n }); }
      else if (this.eat('REFERENCES')) col.cons.push(this.refs({ t: 'f', n: nm, cols: [col.n] }));
      else if (this.eat('GENERATED')) { const al = this.eat('ALWAYS'); if (!al) { this.need('BY'); this.need('DEFAULT'); } this.need('AS'); this.need('IDENTITY'); if (this.eat('(')) { while (!this.eat(')')) { if (!this.peek()) this.fail(); this.i++; } } col.ident = al ? 'a' : 'd'; col.nn = true; }
      else { if (nm) this.fail(); return; }
    }
  },
  refs(c) { const x = this.table(); c.ref = { t: x.n, pos: x.pos, cols: this.is('(') ? this.cols().map(y => y.n) : null }; while (this.eat('ON')) { const w = this.eat('DELETE') ? 'del' : (this.need('UPDATE'), 'upd'); const a = this.eat('CASCADE') ? 'CASCADE' : this.eat('RESTRICT') ? 'RESTRICT' : this.eat('SET') ? (this.eat('NULL') ? 'SET NULL' : (this.need('DEFAULT'), 'SET DEFAULT')) : (this.need('NO'), this.need('ACTION'), null); if (a) c[w] = a; } return c; },
  tabcons() { let nm = null; if (this.eat('CONSTRAINT')) nm = this.ident(); if (this.eat('PRIMARY')) { this.need('KEY'); return { t: 'p', n: nm, cols: this.cols().map(x => x.n) }; } if (this.eat('UNIQUE')) return { t: 'u', n: nm, cols: this.cols().map(x => x.n) }; if (this.eat('CHECK')) { this.need('('); const e = this.expr(); this.need(')'); return { t: 'c', n: nm, e }; } if (this.eat('FOREIGN')) { this.need('KEY'); const cols = this.cols().map(x => x.n); this.need('REFERENCES'); return this.refs({ t: 'f', n: nm, cols }); } this.fail(); },
  coldef() { const p = this.peek(), c = { n: this.ident(), pos: p.pos, cons: [] }; c.ty = this.type(); this.colcons(c); return c; },
  privs() { if (this.eat('ALL')) { this.eat('PRIVILEGES'); return ['ALL']; } return this.list(function () { const t = this.peek(); if (!t || t.t !== 'id') this.fail(); this.i++; if (!has(PRIV, t.u)) throw new SqlErr(`unrecognized privilege type "${t.v.toLowerCase()}"`, { code: '42601' }); if (this.is('(')) sim('les droits colonne par colonne ne sont pas simulés : donne le droit sur la table.', t.pos); return t.u; }); },
  roles() { return this.list(function () { const t = this.peek(); if (this.eat('PUBLIC')) return { n: 'PUBLIC', pos: t.pos }; if (this.eat('CURRENT_USER')) return { n: null, pos: t.pos }; return { n: this.ident(), pos: t.pos }; }); },
  returning(s) { if (this.eat('RETURNING')) s.ret = this.list(function () { const x = this.eat('*'); if (x) return { e: { k: 'star', pos: x.pos } }; const e = this.expr(); return { e, as: this.label() }; }); return s; },
  roleopts(r) { this.eat('WITH'); const O = { LOGIN: ['login', true], NOLOGIN: ['login', false], CREATEDB: ['createdb', true], NOCREATEDB: ['createdb', false], CREATEROLE: ['createrole', true], NOCREATEROLE: ['createrole', false], SUPERUSER: ['super', true], NOSUPERUSER: ['super', false], INHERIT: ['inh', true], NOINHERIT: ['inh', false] };
    for (;;) { const t = this.peek(); if (!t || t.t !== 'id') return r; if (has(O, t.u)) { this.i++; r.set[O[t.u][0]] = O[t.u][1]; } else if (this.eat('ENCRYPTED')) continue; else if (this.eat('PASSWORD')) { if (this.eat('NULL')) r.set.pw = null; else { const s = this.peek(); if (!s || s.t !== 'str') this.fail(); this.i++; r.set.pw = s.v; } } else if (this.eat('IN')) { this.need('ROLE'); r.in = this.roles(); } else if (this.eat('VALID')) { this.need('UNTIL'); this.i++; } else if (this.eat('CONNECTION')) { this.need('LIMIT'); this.un(); } else throw new SqlErr(`unrecognized role option "${t.v.toLowerCase()}"`, { pos: t.pos }); } },
  stmt() { const r = this.stmt0(); this.end(); return r; },
  stmt0() {
    const t = this.peek(); if (!t) return { k: 'empty' }; if (t.t === 'op' && t.v === ';') return { k: 'empty' }; if (t.t !== 'id') this.fail(); const ifEx = not => { if (!this.is('IF')) return false; this.i++; if (not) this.need('NOT'); this.need('EXISTS'); return true; };
    switch (t.u) {
      case 'SELECT': return this.query();
      case 'WITH': return sim('WITH n\'est pas simulé ici : écris une sous-requête entre parenthèses.', t.pos);
      case 'INSERT': { this.i++; this.need('INTO'); const s = { k: 'insert', t: this.table() }; if (this.is('(') && !this.is('SELECT', 1)) s.cols = this.cols(); if (this.eat('OVERRIDING')) { this.need('SYSTEM'); this.need('VALUE'); s.over = true; }
        if (this.eat('DEFAULT')) { this.need('VALUES'); s.rows = [[]]; } else if (this.is('SELECT')) s.q = this.query(); else { this.need('VALUES'); s.rows = this.list(function () { this.need('('); const r = this.list(function () { const d = this.eat('DEFAULT'); return d ? { k: 'default', pos: d.pos } : this.expr(); }); this.need(')'); return r; }); }
        if (this.is('ON')) sim('ON CONFLICT n\'est pas simulé ici.', this.peek().pos); return this.returning(s); }
      case 'UPDATE': { this.i++; const s = { k: 'update', t: this.table() }; s.as = this.is('SET') ? null : this.label(); this.need('SET'); s.set = this.list(function () { const p = this.peek(), n = this.ident(); this.need('='); const d = this.eat('DEFAULT'); return { n, pos: p.pos, e: d ? { k: 'default', pos: d.pos } : this.expr() }; }); if (this.is('FROM')) sim('UPDATE … FROM n\'est pas simulé : utilise une sous-requête dans WHERE.', this.peek().pos); if (this.eat('WHERE')) s.where = this.expr(); return this.returning(s); }
      case 'DELETE': { this.i++; this.need('FROM'); const s = { k: 'delete', t: this.table() }; s.as = this.label(); if (this.eat('WHERE')) s.where = this.expr(); return this.returning(s); }
      case 'TRUNCATE': { this.i++; this.eat('TABLE'); return { k: 'truncate', ts: this.list(this.table) }; }
      case 'BEGIN': this.i++; this.eat('TRANSACTION') || this.eat('WORK'); return { k: 'begin' };
      case 'START': this.i++; this.need('TRANSACTION'); return { k: 'begin', start: true };
      case 'COMMIT': case 'END': this.i++; this.eat('TRANSACTION') || this.eat('WORK'); return { k: 'commit' };
      case 'ROLLBACK': case 'ABORT': this.i++; this.eat('TRANSACTION') || this.eat('WORK'); if (this.is('TO')) sim('les points de sauvegarde ne sont pas simulés.', t.pos); return { k: 'rollback' };
      case 'CREATE': { this.i++; const u = this.peek(); if (!u) this.fail();
        if (this.eat('TABLE')) { const ine = ifEx(true), s = { k: 'ctable', t: this.table(), ine, cols: [], cons: [] }; if (this.is('AS')) { this.i++; s.q = this.query(); return s; } this.need('('); if (!this.is(')')) do { if (['CONSTRAINT', 'PRIMARY', 'UNIQUE', 'CHECK', 'FOREIGN'].some(w => this.is(w))) s.cons.push(this.tabcons()); else s.cols.push(this.coldef()); } while (this.eat(',')); this.need(')'); return s; }
        if (this.eat('ROLE') || this.eat('USER')) return this.roleopts({ k: 'crole', n: this.ident(), set: u.u === 'USER' ? { login: true } : {} });
        if (['VIEW', 'INDEX', 'DATABASE', 'SCHEMA', 'FUNCTION', 'EXTENSION', 'SEQUENCE', 'TRIGGER', 'UNIQUE', 'OR', 'MATERIALIZED', 'TEMP', 'TEMPORARY'].includes(u.u)) sim(`CREATE ${u.u} existe bien, mais ce cours ne le simule pas.`, u.pos); this.fail(u); }
      case 'DROP': { this.i++; const u = this.peek(); if (!u) this.fail(); if (this.eat('TABLE')) { const ie = ifEx(), s = { k: 'dtable', ts: this.list(this.table), ie }; if (this.eat('CASCADE')) s.cas = true; else this.eat('RESTRICT'); return s; } if (this.eat('ROLE') || this.eat('USER')) { const ie = ifEx(); return { k: 'drole', rs: this.roles(), ie }; } if (['VIEW', 'INDEX', 'DATABASE', 'SCHEMA'].includes(u.u)) sim(`DROP ${u.u} n'est pas simulé ici.`, u.pos); this.fail(u); }
      case 'ALTER': { this.i++; const u = this.peek(); if (!u) this.fail(); if (this.eat('ROLE') || this.eat('USER')) return this.roleopts({ k: 'arole', n: this.ident(), set: {}, pos: u.pos }); if (!this.eat('TABLE')) { if (['VIEW', 'INDEX', 'DATABASE', 'SCHEMA', 'DEFAULT', 'SYSTEM', 'SEQUENCE'].includes(u.u)) sim(`ALTER ${u.u} n'est pas simulé ici.`, u.pos); this.fail(u); }
        const ie = ifEx(); this.eat('ONLY'); const s = { k: 'atable', t: this.table(), ie, acts: [] };
        if (this.eat('RENAME')) { if (this.eat('TO')) { s.acts.push({ a: 'rent', n: this.ident() }); return s; } this.eat('COLUMN'); const p = this.peek(), n = this.ident(); this.need('TO'); s.acts.push({ a: 'renc', c: n, pos: p.pos, n: this.ident() }); return s; }
        s.acts = this.list(function () {
          if (this.eat('ADD')) { if (['CONSTRAINT', 'PRIMARY', 'UNIQUE', 'CHECK', 'FOREIGN'].some(w => this.is(w))) return { a: 'addk', c: this.tabcons() }; this.eat('COLUMN'); const ine = ifEx(true); return { a: 'addc', c: this.coldef(), ine }; }
          if (this.eat('DROP')) { if (this.eat('CONSTRAINT')) { const ie2 = ifEx(); return { a: 'delk', n: this.ident(), ie: ie2 }; } this.eat('COLUMN'); const ie2 = ifEx(), n = this.ident(); const cas = !!this.eat('CASCADE'); return { a: 'delc', n, ie: ie2, cas }; }
          if (this.eat('ALTER')) { this.eat('COLUMN'); const n = this.ident(); if (this.eat('TYPE')) return { a: 'type', n, ty: this.type() }; if (this.eat('SET')) { if (this.eat('NOT')) { this.need('NULL'); return { a: 'nn', n, v: true }; } if (this.eat('DEFAULT')) return { a: 'def', n, e: this.cat() }; this.need('DATA'); this.need('TYPE'); return { a: 'type', n, ty: this.type() }; } this.need('DROP'); if (this.eat('NOT')) { this.need('NULL'); return { a: 'nn', n, v: false }; } this.need('DEFAULT'); return { a: 'def', n, e: null }; }
          if (this.eat('OWNER')) { this.need('TO'); return { a: 'own', n: this.ident() }; } this.fail(); });
        return s; }
      case 'GRANT': case 'REVOKE': { this.i++; const g = t.u === 'GRANT', dir = g ? 'TO' : 'FROM'; const look = this.k.slice(this.i).findIndex(x => x.t === 'id' && (x.u === 'ON' || x.u === dir)); const isRole = look >= 0 && this.k[this.i + look].u === dir && (look === 1 || this.is(',', 1));
        if (isRole) { const rs = this.roles(); this.need(dir); return { k: 'member', g, rs, to: this.roles() }; }
        const s = { k: 'grant', g, ps: this.privs() }; this.need('ON');
        if (this.eat('ALL')) { if (this.eat('SEQUENCES')) s.seq = true; else this.need('TABLES'); this.need('IN'); this.need('SCHEMA'); s.sch = this.ident(); } else if (this.eat('SCHEMA')) s.schema = this.ident(); else if (this.eat('DATABASE')) s.base = this.ident(); else if (this.eat('SEQUENCE')) { this.table(); s.seq = true; } else { this.eat('TABLE'); s.ts = this.list(this.table); }
        this.need(dir); s.to = this.roles(); if (this.eat('WITH')) { this.need('GRANT'); this.need('OPTION'); } return s; }
      case 'SHOW': this.i++; return { k: 'show', n: this.ident(true) };
      case 'SET': { this.i++; const n = this.ident(true); if (n === 'role') return { k: 'setrole', n: this.eat('NONE') ? null : this.ident() }; while (this.peek() && !this.is(';')) this.i++; return { k: 'set', n }; }
      case 'EXPLAIN': case 'COPY': case 'COMMENT': case 'VACUUM': case 'ANALYZE': case 'MERGE': case 'REASSIGN': case 'CALL': case 'DO': case 'LOCK': sim(`${t.u} existe bien, mais ce cours ne le simule pas${t.u === 'COPY' ? '. Depuis psql, utilise \\copy' : ''}.`, t.pos); }
    this.fail(t);
  },
};
const PRIV = { SELECT: 'r', INSERT: 'a', UPDATE: 'w', DELETE: 'd', TRUNCATE: 'D', REFERENCES: 'x', TRIGGER: 't', MAINTAIN: 'm', USAGE: 'U', CREATE: 'C', CONNECT: 'c' };

// ===================================================================== 4. SQL : types et nombres exacts
/* Nombre décimal exact : entier d divisé par 10^s. Les prix ne passent jamais par des nombres à virgule flottante. */
const T10 = n => 10n ** BigInt(n);
const N = (d, s) => ({ $: 'n', d, s });
const isN = v => v && v.$ === 'n';
const nOf = v => isN(v) ? v : N(BigInt(v), 0);
const nParse = s => { const m = /^\s*([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?\s*$/.exec(s); if (!m || !(m[2] || m[3])) return null; let d = BigInt((m[2] || '') + (m[3] || '') || '0'), sc = (m[3] || '').length; const e = +(m[4] || 0); if (e > 0) { if (e >= sc) { d *= T10(e - sc); sc = 0; } else sc -= e; } else sc -= e; return N(m[1] === '-' ? -d : d, sc); };
const nScale = (a, s) => { if (s >= a.s) return N(a.d * T10(s - a.s), s); const q = T10(a.s - s), neg = a.d < 0n, x = neg ? -a.d : a.d, r = (x * 2n + q) / (q * 2n); return N(neg ? -r : r, s); };
const nStr = a => { const neg = a.d < 0n, x = (neg ? -a.d : a.d).toString().padStart(a.s + 1, '0'); return (neg ? '-' : '') + (a.s ? x.slice(0, -a.s) + '.' + x.slice(-a.s) : x); };
const nCmp = (a, b) => { const s = Math.max(a.s, b.s), x = nScale(a, s).d, y = nScale(b, s).d; return x < y ? -1 : x > y ? 1 : 0; };
const nNum = a => Number(nStr(a));
const nWeight = a => { let x = a.d < 0n ? -a.d : a.d; if (!x) return [0, 0]; const pad = (4 - a.s % 4) % 4; x *= T10(pad); const g = (a.s + pad) / 4, t = x.toString(), n = Math.ceil(t.length / 4); return [n - 1 - g, +t.slice(0, t.length - (n - 1) * 4)]; };
const nDiv = (a, b) => { const [w1, f1] = nWeight(a), [w2, f2] = nWeight(b); let q = w1 - w2; if (f1 <= f2) q--; const s = Math.max(16 - q * 4, a.s, b.s, 0); const num = a.d * T10(s + b.s + 1), den = b.d * T10(a.s); return nScale(N(num / den, s + 1), s); };
const NUMK = new Set(['int2', 'int4', 'int8', 'num', 'float']), INTK = new Set(['int2', 'int4', 'int8']), TXTK = new Set(['text', 'varchar', 'char']), DTK = new Set(['date', 'ts', 'tstz']);
const TNAME = { int2: 'smallint', int4: 'integer', int8: 'bigint', num: 'numeric', float: 'double precision', text: 'text', varchar: 'character varying', char: 'character', bool: 'boolean', date: 'date', time: 'time without time zone', ts: 'timestamp without time zone', tstz: 'timestamp with time zone', iv: 'interval', unk: 'unknown' };
const tyFull = t => t.k === 'num' && t.p ? `numeric(${t.p},${t.s})` : t.k === 'varchar' && t.len ? `character varying(${t.len})` : t.k === 'char' ? `character(${t.len || 1})` : TNAME[t.k];
const DAYMS = 86400000, dms = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), +(s.slice(11, 13) || 0), +(s.slice(14, 16) || 0), +(s.slice(17, 19) || 0)), dstr = ms => new Date(ms).toISOString().slice(0, 10), tstr = ms => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
const mdays = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
let CLOCK = 0; // heure de Paris de la session en cours, en millisecondes
function parseLit(s, ty, pos) {
  const bad = () => { throw new SqlErr(`invalid input syntax for type ${ty.k === 'time' ? 'time' : TNAME[ty.k]}: "${s}"`, { pos, code: DTK.has(ty.k) || ty.k === 'time' || ty.k === 'iv' ? '22007' : '22P02' }); };
  if (INTK.has(ty.k)) { if (!/^\s*[+-]?\d+\s*$/.test(s)) bad(); return chkInt(+s, ty, `value "${s}" is out of range for type ${TNAME[ty.k]}`, pos); }
  if (ty.k === 'num') { const n = nParse(s); return n ? fitNum(n, ty) : bad(); }
  if (ty.k === 'float') { const n = Number(s); return s.trim() && !Number.isNaN(n) ? n : bad(); }
  if (ty.k === 'bool') { const x = s.trim().toLowerCase(); if (!x) bad(); if (['true', 'yes', 'on', '1'].some(w => w.startsWith(x) && x !== 'o')) return true; if (['false', 'no', 'off', '0'].some(w => w.startsWith(x) && x !== 'o')) return false; bad(); }
  if (ty.k === 'iv') { const v = { $: 'iv', mo: 0, d: 0, ms: 0 }; let hit = false; const rest = s.replace(/([+-]?\d+)\s*(years?|mons?|months?|weeks?|days?|hours?|minutes?|mins?|seconds?|secs?)\b/gi, (m, n, u) => { hit = true; u = u.toLowerCase(); n = +n; if (/^y/.test(u)) v.mo += 12 * n; else if (/^mon/.test(u)) v.mo += n; else if (/^w/.test(u)) v.d += 7 * n; else if (/^d/.test(u)) v.d += n; else v.ms += n * (/^h/.test(u) ? 3600000 : /^m/.test(u) ? 60000 : 1000); return ''; }).trim(); if (!hit || rest) bad(); return v; }
  if (ty.k === 'time') { const m = /^\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*$/.exec(s); if (!m) bad(); if (+m[1] > 24 || +m[2] > 59 || +(m[3] || 0) > 60) throw new SqlErr(`date/time field value out of range: "${s}"`, { pos, code: '22008' }); return `${p2(m[1])}:${m[2]}:${m[3] || '00'}`; }
  if (DTK.has(ty.k)) {
    const w = s.trim().toLowerCase(), day = { today: 0, tomorrow: DAYMS, yesterday: -DAYMS }[w]; let y, mo, d, tm = '00:00:00';
    if (w === 'now') return ty.k === 'date' ? dstr(CLOCK) : tstr(CLOCK); if (day != null) return ty.k === 'date' ? dstr(CLOCK + day) : dstr(CLOCK + day) + ' 00:00:00';
    let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(?:[+-]\d\d(?::?\d\d)?)?)?$/.exec(s.trim());
    if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; if (m[4]) tm = `${p2(m[4])}:${m[5]}:${m[6] || '00'}`; } else if ((m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s.trim()))) { mo = +m[1]; d = +m[2]; y = +m[3]; } else bad();
    if (mo > 12 || mo < 1 || d > 31 || d < 1) throw new SqlErr(`date/time field value out of range: "${s}"`, { pos, code: '22008', hint: 'Perhaps you need a different "datestyle" setting.' });
    if (d > mdays(y, mo)) throw new SqlErr(`date/time field value out of range: "${s}"`, { pos, code: '22008' });
    const ds = `${y}-${p2(mo)}-${p2(d)}`; return ty.k === 'date' ? ds : `${ds} ${tm}`;
  }
  if (TXTK.has(ty.k)) return fitTxt(s, ty);
  return s;
}
const chkInt = (n, ty, m, pos) => { const lim = { int2: 32768, int4: 2147483648, int8: 9223372036854775807 }[ty.k]; if (n >= lim || n < -lim) throw new SqlErr(m || `${TNAME[ty.k]} out of range`, { code: '22003', pos }); return n; };
const fitNum = (n, ty) => { if (!ty.p) return n; const r = nScale(n, ty.s), x = r.d < 0n ? -r.d : r.d; if (x >= T10(ty.p)) throw new SqlErr('numeric field overflow', { code: '22003', detail: `A field with precision ${ty.p}, scale ${ty.s} must round to an absolute value less than ${ty.p - ty.s ? '10^' + (ty.p - ty.s) : '1'}.` }); return r; };
const fitTxt = (s, ty) => { if (!ty.len || ty.k === 'text') return s; const cs = [...s]; if (cs.length > ty.len) { if (cs.slice(ty.len).join('').trim()) throw new SqlErr(`value too long for type ${tyFull(ty)}`, { code: '22001' }); return cs.slice(0, ty.len).join(''); } return ty.k === 'char' ? s.padEnd(ty.len) : s; };
const ivStr = v => { const a = [], y = Math.trunc(v.mo / 12), m = v.mo % 12, pl = (n, w) => `${n} ${w}${Math.abs(n) === 1 ? '' : 's'}`; if (y) a.push(pl(y, 'year')); if (m) a.push(pl(m, 'mon')); if (v.d) a.push(pl(v.d, 'day')); if (v.ms || !a.length) { const x = Math.abs(v.ms) / 1000; a.push(`${v.ms < 0 ? '-' : ''}${p2(Math.floor(x / 3600))}:${p2(Math.floor(x % 3600 / 60))}:${p2(Math.floor(x % 60))}`); } return a.join(' '); };
const show = (v, ty) => v == null ? '' : isN(v) ? nStr(v) : v.$ === 'iv' ? ivStr(v) : typeof v === 'boolean' ? (v ? 't' : 'f') : ty && ty.k === 'tstz' ? v + '+01' : String(v);
const store = v => v == null ? null : isN(v) ? nStr(v) : v.$ === 'iv' ? ivStr(v) : v;
const load = (v, ty) => v == null ? null : ty.k === 'num' ? nParse(String(v)) : v;
let COLL = null; const coll = (a, b) => { COLL = COLL || (typeof Intl !== 'undefined' ? new Intl.Collator('fr') : { compare: (x, y) => x < y ? -1 : x > y ? 1 : 0 }); return COLL.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0); };
const cmpv = (a, b) => { if (isN(a) || isN(b)) return typeof a === 'number' && !Number.isInteger(a) || typeof b === 'number' && !Number.isInteger(b) ? (isN(a) ? nNum(a) : a) - (isN(b) ? nNum(b) : b) : nCmp(nOf(a), nOf(b)); if (typeof a === 'number' || typeof a === 'boolean') return a - b; if (a.$ === 'iv') return (a.mo - b.mo) * 30 * DAYMS + (a.d - b.d) * DAYMS + a.ms - b.ms; return /^\d{4}-\d\d-\d\d/.test(a) && /^\d{4}-\d\d-\d\d/.test(b) ? (a < b ? -1 : a > b ? 1 : 0) : coll(String(a), String(b)); };
const addIv = (s, iv, sg) => { let t = dms(s); if (iv.mo) { const d = new Date(t), m = d.getUTCFullYear() * 12 + d.getUTCMonth() + sg * iv.mo, y = Math.floor(m / 12), mo = m - y * 12 + 1; t = Date.UTC(y, mo - 1, Math.min(d.getUTCDate(), mdays(y, mo)), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()); } return tstr(t + sg * (iv.d * DAYMS + iv.ms)); };
Object.assign(X, { num: { N, nParse, nStr, nNum }, tyFull, show });

// ===================================================================== 5. SQL : analyse et calcul des expressions
/* cx(expression, portée, options) vérifie les noms et les types AVANT de lire la moindre ligne, puis rend { ty, f(env) }.
   env : { r: { alias: ligne }, up: env de la requête englobante, g: lignes du groupe } */
const AGG = new Set(['count', 'sum', 'avg', 'min', 'max', 'string_agg', 'bool_or', 'bool_and']);
const kids = e => e == null ? [] : e.k === 'case' ? [e.base, e.els, ...e.whens.flat()].filter(Boolean) : e.k === 'in' ? [e.a, ...e.list] : e.k === 'between' ? [e.a, e.lo, e.hi] : e.k === 'fn' ? e.args : [e.a, e.b].filter(x => x && typeof x === 'object' && x.k);
const hasAgg = e => !!e && ((e.k === 'fn' && AGG.has(e.n)) || kids(e).some(hasAgg));
const lev = (a, b) => { let p = Array.from({ length: b.length + 1 }, (_, k) => k); for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[b.length]; };
function findCol(e, sc) { // → { d: niveau, rel, i }
  const [q, n] = e.p.length > 1 ? e.p : [null, e.p[0]], full = e.p.join('.'), hs = [];
  for (let s = sc, d = 0; s; s = s.up, d++) {
    if (q) { const rel = s.rels.find(r => r.as === q); if (!rel) continue; const i = rel.cols.findIndex(c => c.n === n); if (i >= 0) return { d, rel, i }; const h = fuzzy([rel], n); throw new SqlErr(`column ${full} does not exist`, { pos: e.pos, code: '42703', hint: h }); }
    const hit = []; s.rels.forEach(rel => rel.cols.forEach((c, i) => { if (c.n === n && !(rel.hid && rel.hid.has(n))) hit.push({ d, rel, i }); }));
    if (hit.length > 1) throw new SqlErr(`column reference "${n}" is ambiguous`, { pos: e.pos, code: '42702' }); if (hit.length) return hit[0]; hs.push(...s.rels);
  }
  if (q) { for (let s = sc; s; s = s.up) { const r = s.rels.find(x => x.t === q); if (r) throw new SqlErr(`invalid reference to FROM-clause entry for table "${q}"`, { pos: e.pos, code: '42P01', hint: `Perhaps you meant to reference the table alias "${r.as}".` }); } throw new SqlErr(`missing FROM-clause entry for table "${q}"`, { pos: e.pos, code: '42P01' }); }
  throw new SqlErr(`column "${n}" does not exist`, { pos: e.pos, code: '42703', hint: fuzzy(hs, n) });
}
function fuzzy(rels, n) { // suggestion « Perhaps you meant… », mêmes seuils que PostgreSQL
  let best = 4, L = []; rels.forEach(r => r.cols.forEach(c => { const d = lev(n, c.n); if (d > 3 || d > Math.floor(n.length / 2)) return; if (d < best) { best = d; L = [`${r.as}.${c.n}`]; } else if (d === best) L.push(`${r.as}.${c.n}`); }));
  return !L.length || L.length > 2 ? undefined : `Perhaps you meant to reference the column ${L.map(x => `"${x}"`).join(' or the column ')}.`;
}
const keyOf = (e, sc) => { if (!e || typeof e !== 'object') return JSON.stringify(e); if (Array.isArray(e)) return '[' + e.map(x => keyOf(x, sc)).join() + ']'; if (e.k === 'col') { try { const c = findCol(e, sc); return `#${c.d}.${c.rel.as}.${c.i}`; } catch (x) { return '?' + e.p.join('.'); } } return '{' + Object.keys(e).filter(k => k !== 'pos').map(k => k + ':' + keyOf(e[k], sc)).join() + '}'; };
const noOp = (a, op, b, pos) => { throw new SqlErr(`operator does not exist: ${TNAME[a.k]} ${op} ${TNAME[b.k]}`, { pos, code: '42883', hint: 'No operator matches the given name and argument types. You might need to add explicit type casts.' }); };
const lit = c => c.ty.k === 'unk'; // texte entre apostrophes dont le type n'est pas encore fixé
const fix = (c, ty) => { // donne un type à un littéral
  if (c.par) return { ty, f: env => { const v = c.f(env); return v == null ? null : parseLit(String(v), ty); } }; if (c.v == null) return { ty, f: () => null }; const v = parseLit(c.v, ty, c.pos); return { ty, f: () => v, v }; };
const same = (a, b, op, pos) => { // met deux opérandes comparables au même type
  if (lit(a) && lit(b)) return [fix(a, { k: 'text' }), fix(b, { k: 'text' })];
  const bare = t => t.k === 'num' ? { k: 'num' } : t.k === 'varchar' ? { k: 'text' } : t.k === 'char' ? { k: 'text' } : t;
  if (lit(a)) return [fix(a, bare(b.ty)), b]; if (lit(b)) return [a, fix(b, bare(a.ty))];
  const x = a.ty.k, y = b.ty.k; if (x === y || (NUMK.has(x) && NUMK.has(y)) || (TXTK.has(x) && TXTK.has(y))) return [a, b];
  if (DTK.has(x) && DTK.has(y)) { const up = c => c.ty.k === 'date' ? { ty: { k: 'ts' }, f: env => { const v = c.f(env); return v == null ? null : v + ' 00:00:00'; } } : c; return [up(a), up(b)]; }
  noOp(a.ty, op, b.ty, pos);
};
const wider = (a, b) => a.k === 'float' || b.k === 'float' ? { k: 'float' } : a.k === 'num' || b.k === 'num' ? { k: 'num' } : a.k === 'int8' || b.k === 'int8' ? { k: 'int8' } : a.k === 'int4' || b.k === 'int4' ? { k: 'int4' } : { k: 'int2' };
const unify = (list, what, poss) => { // type commun d'une liste (CASE, COALESCE, IN, UNION)
  const k = list.filter(c => !lit(c)); if (!k.length) return list.map(c => fix(c, { k: 'text' })); let ty = k[0].ty; k.slice(1).forEach(c => { const a = ty, b = c.ty; if (NUMK.has(a.k) && NUMK.has(b.k)) ty = a.k === 'num' && b.k === 'num' && a.p === b.p && a.s === b.s ? a : wider(a, b); else if (TXTK.has(a.k) && TXTK.has(b.k)) ty = a.k === b.k && a.len === b.len ? a : { k: 'text' }; else if (DTK.has(a.k) && DTK.has(b.k)) ty = a.k === b.k ? a : { k: 'ts' }; else if (a.k !== b.k) throw new SqlErr(`${what} types ${TNAME[a.k]} and ${TNAME[b.k]} cannot be matched`, { code: '42804', pos: poss ? poss[list.indexOf(c)] : undefined }); }); return list.map(c => lit(c) ? fix(c, ty.k === 'num' ? { k: 'num' } : ty) : { ty, f: ty.k === 'num' && c.ty.k !== 'num' ? env => { const v = c.f(env); return v == null ? null : nOf(v); } : c.f }); };
const wantBool = (c, where, pos) => { if (lit(c)) return fix(c, { k: 'bool' }); if (c.ty.k !== 'bool') throw new SqlErr(`argument of ${where} must be type boolean, not type ${TNAME[c.ty.k]}`, { pos, code: '42804' }); return c; };
const arith = (op, a, b, ty) => {
  if (ty.k === 'float') { const x = isN(a) ? nNum(a) : a, y = isN(b) ? nNum(b) : b; if ((op === '/' || op === '%') && !y) throw new SqlErr('division by zero', { code: '22012' }); return op === '+' ? x + y : op === '-' ? x - y : op === '*' ? x * y : op === '/' ? x / y : x % y; }
  if (ty.k === 'num') { const x = nOf(a), y = nOf(b), s = Math.max(x.s, y.s); if (op === '+') return N(nScale(x, s).d + nScale(y, s).d, s); if (op === '-') return N(nScale(x, s).d - nScale(y, s).d, s); if (op === '*') return N(x.d * y.d, x.s + y.s); if (!y.d) throw new SqlErr('division by zero', { code: '22012' }); return op === '/' ? nDiv(x, y) : N(nScale(x, s).d % nScale(y, s).d, s); }
  if ((op === '/' || op === '%') && !b) throw new SqlErr('division by zero', { code: '22012' }); return chkInt(op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : op === '/' ? Math.trunc(a / b) : a % b, ty);
};
const castV = (v, from, to) => {
  if (v == null) return null; if (TXTK.has(to.k)) { const s = show(v, from).replace(/^(t|f)$/, m => from.k === 'bool' ? (m === 't' ? 'true' : 'false') : m); return to.len ? [...s].slice(0, to.len).join('') : s; } if (TXTK.has(from.k)) return parseLit(v, to);
  if (INTK.has(to.k)) return typeof v === 'boolean' ? +v : chkInt(isN(v) ? Number(nScale(v, 0).d) : Math.round(v), to); if (to.k === 'num') return fitNum(isN(v) ? v : Number.isInteger(v) ? nOf(v) : nParse(String(v)), to); if (to.k === 'float') return isN(v) ? nNum(v) : v; if (to.k === 'bool') return !!v;
  if (to.k === 'date') return v.slice(0, 10); if (to.k === 'time') return v.slice(11, 19) || v; if (DTK.has(to.k)) return v.length === 10 ? v + ' 00:00:00' : v; return v;
};
const canCast = (a, b) => a.k === b.k || TXTK.has(a.k) || TXTK.has(b.k) || (NUMK.has(a.k) && NUMK.has(b.k)) || (DTK.has(a.k) && (DTK.has(b.k) || b.k === 'time') && !(a.k === 'date' && b.k === 'time')) || (a.k === 'int4' && b.k === 'bool') || (a.k === 'bool' && b.k === 'int4');
const likeRe = (p, ci) => { let s = ''; for (let i = 0; i < p.length; i++) { const c = p[i]; if (c === '\\' && i + 1 < p.length) s += p[++i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); else s += c === '%' ? '[\\s\\S]*' : c === '_' ? '[\\s\\S]' : c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); } return new RegExp('^' + s + '$', ci ? 'iu' : 'u'); };
const DAYN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MONN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const toChar = (v, f) => { if (isN(v) || typeof v === 'number') { const m = /^(FM)?([90G,]*)([.D]([90]+))?/i.exec(f), dec = m[4] ? m[4].length : 0, n = nScale(nOf(isN(v) || Number.isInteger(v) ? v : 0), dec), s = nStr(n).split('.'); const ip = /[G,]/.test(m[2]) ? s[0].replace(/\B(?=(\d{3})+$)/g, ',') : s[0]; const r = ip + (dec ? '.' + s[1] : ''); return m[1] ? (/9/.test(m[4] || '') ? r.replace(/0+$/, m2 => m2.slice(0, 0)) : r) + f.slice(m[0].length) : r.padStart(f.length + 1); }
  const t = new Date(dms(v)), R = { YYYY: t.getUTCFullYear(), YY: String(t.getUTCFullYear()).slice(2), MM: p2(t.getUTCMonth() + 1), DD: p2(t.getUTCDate()), HH24: p2(t.getUTCHours()), MI: p2(t.getUTCMinutes()), SS: p2(t.getUTCSeconds()), FMDay: DAYN[t.getUTCDay()], FMMonth: MONN[t.getUTCMonth()], Day: DAYN[t.getUTCDay()].padEnd(9), Month: MONN[t.getUTCMonth()].padEnd(9) }; return f.replace(/"([^"]*)"|YYYY|YY|MM|DD|HH24|MI|SS|FMDay|FMMonth|Day|Month/g, (m, q) => q != null ? q : R[m]); };
const txt = k => TXTK.has(k) || k === 'unk';
/* Fonctions : [nombre minimal, maximal d'arguments, contrôle des types, type du résultat, calcul] */
const FN = {
  round: [1, 2, a => NUMK.has(a[0].k) && (!a[1] || INTK.has(a[1].k)), a => INTK.has(a[0].k) ? { k: 'num' } : a[0].k === 'float' ? { k: 'float' } : { k: 'num' }, a => typeof a[0] === 'number' && !Number.isInteger(a[0]) ? Math.round(a[0]) : nScale(nOf(a[0]), a[1] || 0)],
  abs: [1, 1, a => NUMK.has(a[0].k), a => a[0], a => isN(a[0]) ? N(a[0].d < 0n ? -a[0].d : a[0].d, a[0].s) : Math.abs(a[0])],
  ceil: [1, 1, a => NUMK.has(a[0].k), () => ({ k: 'num' }), a => { const x = nOf(a[0]), q = T10(x.s), r = x.d / q; return N(x.d > 0n && x.d % q ? r + 1n : r, 0); }],
  floor: [1, 1, a => NUMK.has(a[0].k), () => ({ k: 'num' }), a => { const x = nOf(a[0]), q = T10(x.s), r = x.d / q; return N(x.d < 0n && x.d % q ? r - 1n : r, 0); }],
  upper: [1, 1, a => txt(a[0].k), () => ({ k: 'text' }), a => a[0].toUpperCase()], lower: [1, 1, a => txt(a[0].k), () => ({ k: 'text' }), a => a[0].toLowerCase()], initcap: [1, 1, a => txt(a[0].k), () => ({ k: 'text' }), a => a[0].toLowerCase().replace(/(^|[^\p{L}\p{N}])(\p{L})/gu, (m, x, y) => x + y.toUpperCase())],
  length: [1, 1, a => txt(a[0].k), () => ({ k: 'int4' }), a => [...a[0]].length], trim: [1, 1, a => txt(a[0].k), () => ({ k: 'text' }), a => a[0].trim()], btrim: [1, 1, a => txt(a[0].k), () => ({ k: 'text' }), a => a[0].trim()],
  left: [2, 2, a => txt(a[0].k) && INTK.has(a[1].k), () => ({ k: 'text' }), a => [...a[0]].slice(0, a[1]).join('')], right: [2, 2, a => txt(a[0].k) && INTK.has(a[1].k), () => ({ k: 'text' }), a => a[1] ? [...a[0]].slice(-a[1]).join('') : ''],
  substring: [2, 3, a => txt(a[0].k) && INTK.has(a[1].k), () => ({ k: 'text' }), a => [...a[0]].slice(a[1] - 1, a[2] == null ? undefined : a[1] - 1 + a[2]).join('')], replace: [3, 3, a => a.every(x => txt(x.k)), () => ({ k: 'text' }), a => a[0].split(a[1]).join(a[2])],
  to_char: [2, 2, a => (DTK.has(a[0].k) || NUMK.has(a[0].k)) && txt(a[1].k), () => ({ k: 'text' }), a => toChar(a[0], a[1])],
};
FN.ceiling = FN.ceil; FN.substr = FN.substring; FN.char_length = FN.length;
function cx(e, sc, o) {
  const go = x => cx(x, sc, o);
  if (sc && sc.grp && !o.inAgg && e.k !== 'num' && e.k !== 'str') { const k = keyOf(e, sc); if (sc.grp.has(k)) return cx(e, Object.assign({}, sc, { grp: null }), o); }
  switch (e.k) {
    case 'num': { if (/^-?\d+$/.test(e.v)) { const n = +e.v; if (Math.abs(n) <= 2147483647) return { ty: { k: 'int4' }, f: () => n }; if (Math.abs(n) <= Number.MAX_SAFE_INTEGER) return { ty: { k: 'int8' }, f: () => n }; } const v = nParse(e.v); return { ty: { k: 'num' }, f: () => v }; }
    case 'str': return { ty: { k: 'unk' }, v: e.v, pos: e.pos, f: () => e.v };
    case 'null': return { ty: { k: 'unk' }, v: null, f: () => null };
    case 'bool': return { ty: { k: 'bool' }, f: () => e.v };
    case 'par': { const P = o.params; if (!P || e.n < 1 || e.n > P.length) throw new SqlErr(`there is no parameter $${e.n}`, { pos: e.pos, code: '42P02' }); return { ty: { k: 'unk' }, par: true, f: () => P[e.n - 1] }; }
    case 'star': throw new SqlErr('syntax error at or near "*"', { pos: e.pos });
    case 'col': {
      const c = findCol(e, sc), { d, rel, i } = c; if (o.reads && !d) o.reads.n++;
      if (sc.grp && !o.inAgg && !d && !(sc.pks && sc.pks.has(rel.as))) throw new SqlErr(`column "${rel.as}.${rel.cols[i].n}" must appear in the GROUP BY clause or be used in an aggregate function`, { pos: e.pos, code: '42803' });
      return { ty: rel.cols[i].ty, f: env => { let x = env; for (let k = 0; k < d; k++) x = x.up; const r = x.r[rel.as]; return r ? r[i] : null; } };
    }
    case 'neg': { const a = go(e.a); if (lit(a)) return fix(a, { k: 'float' }); if (!NUMK.has(a.ty.k)) throw new SqlErr(`operator does not exist: - ${TNAME[a.ty.k]}`, { pos: e.pos, code: '42883', hint: 'No operator matches the given name and argument type. You might need to add an explicit type cast.' }); return { ty: a.ty.k === 'num' ? { k: 'num' } : a.ty, f: env => { const v = a.f(env); return v == null ? null : isN(v) ? N(-v.d, v.s) : -v; } }; }
    case 'not': { const a = wantBool(go(e.a), 'NOT', e.a.pos); return { ty: { k: 'bool' }, f: env => { const v = a.f(env); return v == null ? null : !v; } }; }
    case 'isnull': { const a = go(e.a); return { ty: { k: 'bool' }, f: env => (a.f(env) == null) !== e.not }; }
    case 'isbool': { const a = wantBool(go(e.a), `IS ${e.not ? 'NOT ' : ''}${e.v ? 'TRUE' : 'FALSE'}`, e.a.pos); return { ty: { k: 'bool' }, f: env => (a.f(env) === e.v) !== e.not }; }
    case 'cast': { const a = go(e.a); if (lit(a)) return fix(a, e.ty); if (!canCast(a.ty, e.ty)) throw new SqlErr(`cannot cast type ${TNAME[a.ty.k]} to ${TNAME[e.ty.k]}`, { pos: e.pos, code: '42846' }); return { ty: e.ty, f: env => castV(a.f(env), a.ty, e.ty) }; }
    case 'like': { let a = go(e.a), b = go(e.b); const op = (e.not ? '!' : '') + '~~' + (e.ci ? '*' : ''); if (!txt(a.ty.k) || !txt(b.ty.k)) noOp(a.ty, op, b.ty, e.pos); if (lit(a)) a = fix(a, { k: 'text' }); if (lit(b)) b = fix(b, { k: 'text' }); return { ty: { k: 'bool' }, f: env => { const x = a.f(env), y = b.f(env); return x == null || y == null ? null : likeRe(y, e.ci).test(x) !== e.not; } }; }
    case 'in': { const a0 = go(e.a), L = e.list.map(x => { const [a, b] = same(a0, go(x), '=', e.pos); return { a, b }; }); return { ty: { k: 'bool' }, f: env => { let nul = false; for (const { a, b } of L) { const x = a.f(env), y = b.f(env); if (x == null || y == null) nul = true; else if (cmpv(x, y) === 0) return !e.not; } return nul ? null : e.not; } }; }
    case 'between': { const a = go(e.a), [a1, lo] = same(a, go(e.lo), '>=', e.pos), [a2, hi] = same(a, go(e.hi), '<=', e.pos); return { ty: { k: 'bool' }, f: env => { const x = a1.f(env), y = a2.f(env), l = lo.f(env), h = hi.f(env); if (x == null || l == null || h == null) return null; return (cmpv(x, l) >= 0 && cmpv(y, h) <= 0) !== e.not; } }; }
    case 'insub': { const a = go(e.a), q = cquery(e.s, sc, o); if (q.cols.length > 1) throw new SqlErr('subquery has too many columns', { pos: e.pos, code: '42601' }); const [l, r] = same(a, { ty: q.cols[0].ty, f: env => env.v }, '=', e.pos); return { ty: { k: 'bool' }, f: env => { const x = l.f(env); const R = q.run(env); if (!R.length) return e.not; if (x == null) return null; let nul = false; for (const row of R) { const y = r.f({ v: row[0], r: {} }); if (y == null) nul = true; else if (cmpv(x, y) === 0) return !e.not; } return nul ? null : e.not; } }; }
    case 'sub': { const q = cquery(e.s, sc, o); if (q.cols.length > 1) throw new SqlErr('subquery must return only one column', { pos: e.pos, code: '42601' }); return { ty: q.cols[0].ty, f: env => { const R = q.run(env); if (R.length > 1) throw new SqlErr('more than one row returned by a subquery used as an expression', { code: '21000' }); return R.length ? R[0][0] : null; } }; }
    case 'exists': { const q = cquery(e.s, sc, o); return { ty: { k: 'bool' }, f: env => q.run(env).length > 0 }; }
    case 'case': { const base = e.base ? go(e.base) : null, W = e.whens.map(([c]) => { if (!base) return wantBool(go(c), 'CASE/WHEN', c.pos); const [a, b] = same(base, go(c), '=', c.pos); return { f: env => { const x = a.f(env), y = b.f(env); return x != null && y != null && cmpv(x, y) === 0; } }; }); const V = unify(e.whens.map(w => go(w[1])).concat(e.els ? [go(e.els)] : []), 'CASE', e.whens.map(w => w[1].pos).concat(e.els ? [e.els.pos] : [])); return { ty: V[0].ty, f: env => { for (let k = 0; k < W.length; k++) if (W[k].f(env) === true) return V[k].f(env); return e.els ? V[W.length].f(env) : null; } }; }
    case 'extract': { const a = go(e.a); if (!DTK.has(a.ty.k)) throw new SqlErr(`function pg_catalog.extract(unknown, ${TNAME[a.ty.k]}) ${lit(a) ? 'is not unique' : 'does not exist'}`, { pos: e.pos, code: '42883', hint: 'No function matches the given name and argument types. You might need to add explicit type casts.' }); const F = { year: t => t.getUTCFullYear(), month: t => t.getUTCMonth() + 1, day: t => t.getUTCDate(), hour: t => t.getUTCHours(), minute: t => t.getUTCMinutes(), dow: t => t.getUTCDay() }[e.f]; if (!F) throw new SqlErr(`unit "${e.f}" not recognized for type ${TNAME[a.ty.k]}`, { code: '22023' }); return { ty: { k: 'num' }, f: env => { const v = a.f(env); return v == null ? null : N(BigInt(F(new Date(dms(v)))), 0); } }; }
    case 'bin': return cbin(e, sc, o);
    case 'fn': return cfn(e, sc, o);
  }
  throw new SqlErr('syntax error', { pos: e.pos });
}
function cbin(e, sc, o) {
  const { op } = e; let a = cx(e.a, sc, o), b = cx(e.b, sc, o);
  if (op === 'AND' || op === 'OR') { a = wantBool(a, op, e.a.pos); b = wantBool(b, op, e.b.pos); const stop = op === 'OR'; return { ty: { k: 'bool' }, f: env => { const x = a.f(env); if (x === stop) return stop; const y = b.f(env); return y === stop ? stop : x == null || y == null ? null : !stop; } }; }
  if (['=', '<>', '<', '>', '<=', '>='].includes(op)) { [a, b] = same(a, b, op, e.pos); const T = { '=': c => c === 0, '<>': c => c !== 0, '<': c => c < 0, '>': c => c > 0, '<=': c => c <= 0, '>=': c => c >= 0 }[op]; return { ty: { k: 'bool' }, f: env => { const x = a.f(env), y = b.f(env); return x == null || y == null ? null : T(cmpv(x, y)); } }; }
  if (op === '||') { if (!txt(a.ty.k) && !txt(b.ty.k)) noOp(a.ty, op, b.ty, e.pos); const [ta, tb] = [a, b].map(c => lit(c) ? fix(c, { k: 'text' }) : c); return { ty: { k: 'text' }, f: env => { const x = ta.f(env), y = tb.f(env); return x == null || y == null ? null : show(x, ta.ty) + show(y, tb.ty); } }; }
  const ka = a.ty.k, kb = b.ty.k, nn = (f, ty, A = a, B = b) => ({ ty, f: env => { const x = A.f(env), y = B.f(env); return x == null || y == null ? null : f(x, y); } });
  if (DTK.has(ka) || DTK.has(kb) || ka === 'iv' || kb === 'iv') {
    if (ka === 'date' && INTK.has(kb) && op !== '*') return nn((x, y) => dstr(dms(x) + (op === '-' ? -y : y) * DAYMS), { k: 'date' }); if (INTK.has(ka) && kb === 'date' && op === '+') return nn((x, y) => dstr(dms(y) + x * DAYMS), { k: 'date' });
    if (op === '-' && ka === 'date' && lit(b)) b = fix(b, { k: 'date' }); if (op === '-' && kb === 'date' && lit(a)) a = fix(a, { k: 'date' });
    if (op === '-' && a.ty.k === 'date' && b.ty.k === 'date') return nn((x, y) => Math.round((dms(x) - dms(y)) / DAYMS), { k: 'int4' }, a, b);
    if (op === '-' && DTK.has(ka) && DTK.has(kb)) return nn((x, y) => { const t = dms(x) - dms(y); return { $: 'iv', mo: 0, d: Math.trunc(t / DAYMS), ms: t % DAYMS }; }, { k: 'iv' }); if (DTK.has(ka) && kb === 'iv' && op !== '*') return nn((x, y) => addIv(x, y, op === '-' ? -1 : 1), { k: ka === 'tstz' ? 'tstz' : 'ts' }); if (ka === 'iv' && DTK.has(kb) && op === '+') return nn((x, y) => addIv(y, x, 1), { k: kb === 'tstz' ? 'tstz' : 'ts' });
    noOp(a.ty, op, b.ty, e.pos);
  }
  if (lit(a) && lit(b)) throw new SqlErr(`operator is not unique: unknown ${op} unknown`, { pos: e.pos, code: '42725', hint: 'Could not choose a best candidate operator. You might need to add explicit type casts.' });
  if (lit(a) && NUMK.has(kb)) a = fix(a, kb === 'num' ? { k: 'num' } : b.ty); if (lit(b) && NUMK.has(ka)) b = fix(b, ka === 'num' ? { k: 'num' } : a.ty);
  if (!NUMK.has(a.ty.k) || !NUMK.has(b.ty.k)) noOp(a.ty, op, b.ty, e.pos); const ty = wider(a.ty, b.ty); return nn((x, y) => arith(op, x, y, ty), ty, a, b);
}
function cfn(e, sc, o) {
  const n = e.n, none = L => { throw new SqlErr(`function ${n}(${e.star ? '*' : L.map(a => TNAME[a.ty.k]).join(', ')}) does not exist`, { pos: e.pos, code: '42883', hint: 'No function matches the given name and argument types. You might need to add explicit type casts.' }); };
  if (AGG.has(n)) {
    if (o.noagg) throw new SqlErr(`aggregate functions are not allowed in ${o.noagg}`, { pos: e.pos, code: '42803' }); if (o.inAgg) throw new SqlErr('aggregate function calls cannot be nested', { pos: e.pos, code: '42803' });
    const io = Object.assign({}, o, { inAgg: true }), s2 = Object.assign({}, sc, { grp: null }); if (e.star) { if (n !== 'count') none([]); return { ty: { k: 'int8' }, f: env => env.g.length }; }
    if (!e.args.length) { if (n === 'count') throw new SqlErr('count(*) must be used to call a parameterless aggregate function', { pos: e.pos, code: '42809' }); none([]); }
    let A = e.args.map(a => cx(a, s2, io)); const k = A[0].ty.k; if (A.length !== (n === 'string_agg' ? 2 : 1)) none(A);
    if ((n === 'sum' || n === 'avg') && !NUMK.has(k)) { if (lit(A[0])) throw new SqlErr(`function ${n}(unknown) is not unique`, { pos: e.pos, code: '42725', hint: 'Could not choose a best candidate function. You might need to add explicit type casts.' }); none(A); } if (/^bool_/.test(n) && k !== 'bool') none(A); if (n === 'string_agg' && !txt(k)) none(A);
    A = A.map(a => lit(a) ? fix(a, { k: 'text' }) : a); const O = e.order ? e.order.map(x => ({ c: cx(x.e, s2, io), desc: x.desc })) : null;
    const ty = n === 'count' ? { k: 'int8' } : n === 'sum' ? (k === 'num' || k === 'int8' ? { k: 'num' } : k === 'float' ? { k: 'float' } : { k: 'int8' }) : n === 'avg' ? (k === 'float' ? { k: 'float' } : { k: 'num' }) : n === 'string_agg' ? { k: 'text' } : /^bool/.test(n) ? { k: 'bool' } : A[0].ty;
    return { ty, f: env => {
      let g = env.g || []; if (O) g = g.slice().sort((x, y) => { for (const q of O) { const c = cmpNul(q.c.f(x), q.c.f(y), q.desc); if (c) return c; } return 0; });
      let v = g.map(r => A[0].f(r)).filter(x => x != null); if (e.distinct) { const seen = new Set(); v = v.filter(x => { const q = store(x); if (seen.has(q)) return false; seen.add(q); return true; }); }
      if (n === 'count') return v.length; if (!v.length) return null; if (n === 'min') return v.reduce((a, b) => cmpv(b, a) < 0 ? b : a); if (n === 'max') return v.reduce((a, b) => cmpv(b, a) > 0 ? b : a); if (n === 'string_agg') { const s = A[1].f(g[0]); return v.join(s == null ? '' : s); } if (n === 'bool_or') return v.some(Boolean); if (n === 'bool_and') return v.every(Boolean);
      if (k === 'float') { const s = v.reduce((a, b) => a + b, 0); return n === 'sum' ? s : s / v.length; } const s = v.reduce((a, b) => arith('+', a, b, { k: 'num' }), N(0n, 0)); return n === 'avg' ? nDiv(s, N(BigInt(v.length), 0)) : ty.k === 'int8' ? Number(s.d) : s; } };
  }
  if (n === 'current_date' && e.kw) return { ty: { k: 'date' }, f: () => dstr(CLOCK) }; if ((n === 'now' && !e.args.length) || (e.kw && n === 'current_timestamp')) return { ty: { k: 'tstz' }, f: () => tstr(CLOCK) }; if (e.kw && n === 'localtimestamp') return { ty: { k: 'ts' }, f: () => tstr(CLOCK) }; if (e.kw && n === 'current_time') return { ty: { k: 'time' }, f: () => tstr(CLOCK).slice(11) };
  if (e.kw) return { ty: { k: 'text' }, f: () => o.S.set || o.S.role }; if (n === 'version' && !e.args.length) return { ty: { k: 'text' }, f: () => X.VERSION }; if (n === 'current_database' && !e.args.length) return { ty: { k: 'text' }, f: () => 'aurora' };
  let A = e.args.map(a => cx(a, sc, o)); if (n === 'coalesce') { if (!A.length) throw new SqlErr('syntax error at or near ")"', { pos: e.pos + 9 }); A = unify(A, 'COALESCE', e.args.map(a => a.pos)); return { ty: A[0].ty, f: env => { for (const a of A) { const v = a.f(env); if (v != null) return v; } return null; } }; }
  if (n === 'concat') { A = A.map(a => lit(a) ? fix(a, { k: 'text' }) : a); return { ty: { k: 'text' }, f: env => A.map(a => show(a.f(env), a.ty)).join('') }; } if (n === 'nullif' && A.length === 2) { const [a, b] = same(A[0], A[1], '=', e.pos); return { ty: a.ty, f: env => { const x = a.f(env), y = b.f(env); return x != null && y != null && cmpv(x, y) === 0 ? null : x; } }; }
  const F = has(FN, n) ? FN[n] : null; if (!F || A.length < F[0] || A.length > F[1] || !F[2](A.map(a => a.ty))) none(A); A = A.map(a => lit(a) ? fix(a, { k: 'text' }) : a); return { ty: F[3](A.map(a => a.ty)), f: env => { const v = A.map(a => a.f(env)); return v.some(x => x == null) ? null : F[4](v); } };
}
const cmpNul = (a, b, desc, nulls) => { if (a == null || b == null) { if (a == null && b == null) return 0; const first = nulls ? nulls === 'first' : desc; return (a == null) === first ? -1 : 1; } const c = cmpv(a, b); return desc ? -c : c; };

// ===================================================================== 6. SELECT
const colName = e => { switch (e.k) { case 'col': return e.p[e.p.length - 1]; case 'fn': return e.n; case 'case': { const x = e.els && colName(e.els); return x && x !== '?column?' && e.els.k === 'col' ? x : 'case'; } case 'exists': case 'extract': return e.k; case 'bool': return 'bool'; case 'cast': { const x = colName(e.a); return x === '?column?' || x === 'bool' ? { num: 'numeric', ts: 'timestamp', tstz: 'timestamptz', iv: 'interval', float: 'float8', char: 'bpchar' }[e.ty.k] || e.ty.k : x; } case 'sub': { const c = e.s.cols && e.s.cols[0]; return c ? c.as || colName(c.e) : '?column?'; } } return '?column?'; };
function relOf(src, sc, o) {
  if (src.sub) { const q = cquery(src.sub, sc && sc.up, o); return { as: src.as, cols: q.cols, get: env => q.run(env.up) }; }
  const T = has(o.db.tables, src.t) ? o.db.tables[src.t] : null; if (!T) throw new SqlErr(`relation "${src.t}" does not exist`, { pos: src.pos, code: '42P01' });
  o.need.push([src.t, 'r']); let cache = null; const pk = T.cons.find(c => c.t === 'p');
  return { as: src.as, t: src.t, cols: T.cols.map(c => ({ n: c.n, ty: c.ty })), pk: pk ? pk.cols : null, get: () => cache || (cache = T.rows.map(r => r.map((v, i) => load(v, T.cols[i].ty)))) };
}
function core(q, up, o) {
  const sc = { rels: [], up }; let gen = env => [env], stars = [];
  const add = src => { const r = relOf(src, sc, o); if (sc.rels.some(x => x.as === r.as)) throw new SqlErr(`table name "${r.as}" specified more than once`, { code: '42712' }); sc.rels.push(r); return r; };
  if (q.from) {
    const r0 = add(q.from); stars.push(r0); gen = env => r0.get(env).map(row => ({ r: { [r0.as]: row }, up: env.up }));
    for (const j of q.joins || []) {
      const r = add(j.src), prev = gen, left = sc.rels.slice(0, -1); stars.push(r); let on = null;
      if (j.on) on = wantBool(cx(j.on, { rels: sc.rels.slice(), up }, Object.assign({}, o, { noagg: 'JOIN conditions' })), 'JOIN/ON', j.on.pos);
      if (j.using) { const ps = j.using.map(u => { const lr = left.find(x => x.cols.some(c => c.n === u.n)); if (!lr) throw new SqlErr(`column "${u.n}" specified in USING clause does not exist in left table`, { code: '42703' }); if (!r.cols.some(c => c.n === u.n)) throw new SqlErr(`column "${u.n}" specified in USING clause does not exist in right table`, { code: '42703' }); return [lr, lr.cols.findIndex(c => c.n === u.n), r.cols.findIndex(c => c.n === u.n)]; }); r.hid = new Set(j.using.map(u => u.n)); on = { f: env => ps.every(([lr, a, b]) => { const x = env.r[lr.as] && env.r[lr.as][a], y = env.r[r.as] && env.r[r.as][b]; return x != null && y != null && cmpv(x, y) === 0; }) }; }
      gen = env => { const L = prev(env), R = r.get(env), out = [], hitR = new Set(); for (const e of L) { let hit = false; R.forEach((row, k) => { const x = { r: Object.assign({}, e.r, { [r.as]: row }), up: env.up }; if (!on || on.f(x) === true) { out.push(x); hit = true; hitR.add(k); } }); if (!hit && (j.type === 'left' || j.type === 'full')) out.push({ r: Object.assign({}, e.r, { [r.as]: null }), up: env.up }); } if (j.type === 'right' || j.type === 'full') R.forEach((row, k) => { if (!hitR.has(k)) out.push({ r: { [r.as]: row }, up: env.up }); }); return out; };
    }
  }
  if (q.where) { const w = wantBool(cx(q.where, sc, Object.assign({}, o, { noagg: 'WHERE' })), 'WHERE', q.where.pos), prev = gen; gen = env => prev(env).filter(e => w.f(e) === true); }
  // colonnes demandées
  const items = []; for (const c of q.cols) { if (c.e.k === 'star') { if (!q.from) throw new SqlErr('SELECT * with no tables specified is not valid', { pos: c.e.pos }); const L = c.e.tbl ? stars.filter(r => r.as === c.e.tbl) : stars; if (!L.length) throw new SqlErr(`missing FROM-clause entry for table "${c.e.tbl}"`, { pos: c.e.pos, code: '42P01' }); L.forEach(r => r.cols.forEach(x => { if (!c.e.tbl && r.hid && r.hid.has(x.n)) return; items.push({ n: x.n, e: { k: 'col', p: [r.as, x.n], pos: c.e.pos } }); })); } else items.push({ n: c.as || colName(c.e), e: c.e, as: c.as }); }
  const outE = e => { if (e.k === 'num' && /^\d+$/.test(e.v)) { const it = items[+e.v - 1]; if (!it) return null; return it; } if (e.k === 'col' && e.p.length === 1) return items.find(i => i.n === e.p[0]) || null; return null; };
  const grouped = q.group || q.having || items.some(i => hasAgg(i.e)) || (q.order || []).some(x => hasAgg(x.e)); let gk = null;
  if (grouped) {
    const G0 = (q.group || []).map(e => { if (e.k === 'num') { const it = outE(e); if (!it) throw new SqlErr(`GROUP BY position ${e.v} is not in select list`, { pos: e.pos, code: '42P10' }); return it.e; } if (e.k === 'col' && e.p.length === 1 && !sc.rels.some(r => r.cols.some(c => c.n === e.p[0]))) { const it = outE(e); if (it) return it.e; } return e; });
    G0.forEach(e => { if (hasAgg(e)) throw new SqlErr('aggregate functions are not allowed in GROUP BY', { pos: e.pos, code: '42803' }); });
    gk = G0.map(e => { const c = cx(e, sc, Object.assign({}, o, { noagg: 'GROUP BY' })); return lit(c) ? fix(c, { k: 'text' }) : c; }); sc.grp = new Set(G0.map(e => keyOf(e, sc)));
    sc.pks = new Set(sc.rels.filter(r => r.pk && r.pk.every(p => sc.grp.has(keyOf({ k: 'col', p: [r.as, p] }, sc)))).map(r => r.as));
  }
  items.forEach(i => { i.c = cx(i.e, sc, o); }); const hav = q.having ? wantBool(cx(q.having, sc, o), 'HAVING', q.having.pos) : null;
  const ord = (q.order || []).map(x => { if (x.e.k === 'num') { const it = outE(x.e); if (!it) throw new SqlErr(`ORDER BY position ${x.e.v} is not in select list`, { pos: x.e.pos, code: '42P10' }); return { i: items.indexOf(it), x }; } const it = x.e.k === 'col' && x.e.p.length === 1 ? items.find(i => i.n === x.e.p[0]) : null; if (it) return { i: items.indexOf(it), x }; const c = cx(x.e, sc, o); if (q.distinct && !items.some(i => keyOf(i.e, sc) === keyOf(x.e, sc))) throw new SqlErr('for SELECT DISTINCT, ORDER BY expressions must appear in select list', { pos: x.e.pos, code: '42P10' }); return { c, x }; });
  return { items, run: (env, conv) => {
    let E = gen({ r: {}, up: env });
    if (grouped) { const M = new Map(); for (const e of E) { const k = gk.map(c => store(c.f(e))); const s = JSON.stringify(k); if (!M.has(s)) M.set(s, []); M.get(s).push(e); } if (!q.group && !M.size) M.set('', []); E = [...M.values()].map(g => Object.assign({ r: {}, up: env }, g[0], { g })); if (hav) E = E.filter(e => hav.f(e) === true); }
    let out = E.map(e => ({ v: items.map((i, k) => (conv ? conv[k] : i.c).f(e)), e })); if (q.distinct) { const s = new Set(); out = out.filter(r => { const k = JSON.stringify(r.v.map(store)); if (s.has(k)) return false; s.add(k); return true; }); if (!ord.length) out.sort((a, b) => { for (let k = 0; k < a.v.length; k++) { const c = cmpNul(a.v[k], b.v[k]); if (c) return c; } return 0; }); }
    if (ord.length) { out.forEach(r => { r.o = ord.map(x => x.c ? x.c.f(r.e) : r.v[x.i]); }); out.sort((a, b) => { for (let k = 0; k < ord.length; k++) { const c = cmpNul(a.o[k], b.o[k], ord[k].x.desc, ord[k].x.nulls); if (c) return c; } return 0; }); }
    return out.map(r => r.v); } };
}
function cquery(q, up, o) {
  o = Object.assign({}, o, { noagg: null, inAgg: false }); const lim = (e, w) => { if (!e) return null; let c = cx(e, { rels: [] }, Object.assign({}, o, { noagg: w })); if (lit(c)) c = fix(c, { k: 'int8' }); if (!NUMK.has(c.ty.k)) throw new SqlErr(`argument of ${w} must be type bigint, not type ${TNAME[c.ty.k]}`, { pos: e.pos, code: '42804' }); return () => { const v = c.f({ r: {} }), n = v == null ? null : isN(v) ? nNum(v) : v; if (n != null && n < 0) throw new SqlErr(`${w} must not be negative`, { code: '2201W' }); return n; }; };
  const L = lim(q.limit, 'LIMIT'), O = lim(q.offset, 'OFFSET'), cut = R => { const b = O ? O() || 0 : 0, n = L ? L() : null; return R.slice(b, n == null ? undefined : b + n); };
  if (q.k === 'select') { const c = core(q, up, o); const C = c.items.map(i => lit(i.c) ? fix(i.c, { k: 'text' }) : i.c); return { cols: c.items.map((i, k) => ({ n: i.n, ty: C[k].ty })), run: env => cut(c.run(env, C)) }; }
  const parts = []; const walk = (x, all) => { if (x.k === 'union') { walk(x.a, x.all); parts.push({ q: core(x.b, up, o), all: x.all, pos: x.b.pos, src: x.b }); } else parts.push({ q: core(x, up, o), all, pos: x.pos, src: x }); }; walk(q);
  const n = parts[0].q.items.length; parts.forEach(p => { if (p.q.items.length !== n) throw new SqlErr('each UNION query must have the same number of columns', { pos: (p.q.items[0] && p.q.items[0].e.pos) || p.pos, code: '42601' }); });
  const U = Array.from({ length: n }, (_, k) => unify(parts.map(p => p.q.items[k].c), 'UNION', parts.map(p => p.q.items[k].e.pos))), cols = parts[0].q.items.map((i, k) => ({ n: i.n, ty: U[k][0].ty }));
  const ord = (q.order || []).map(x => { const i = x.e.k === 'num' ? +x.e.v - 1 : x.e.k === 'col' && x.e.p.length === 1 ? cols.findIndex(c => c.n === x.e.p[0]) : -1; if (i < 0 || i >= n) { if (x.e.k === 'num') throw new SqlErr(`ORDER BY position ${x.e.v} is not in select list`, { pos: x.e.pos, code: '42P10' }); if (x.e.k === 'col') throw new SqlErr(`column "${x.e.p[0]}" does not exist`, { pos: x.e.pos, code: '42703' }); throw new SqlErr('invalid UNION/INTERSECT/EXCEPT ORDER BY clause', { pos: x.e.pos, code: '0A000', detail: 'Only result column names can be used, not expressions or functions.' }); } return { i, x }; });
  return { cols, run: env => { let R = []; const uniq = A => { const s = new Set(); return A.filter(r => { const k = JSON.stringify(r.map(store)); if (s.has(k)) return false; s.add(k); return true; }); }; parts.forEach((p, k) => { R = R.concat(p.q.run(env, U.map(u => u[k]))); if (k && !p.all) R = uniq(R); }); if (ord.length) R.sort((a, b) => { for (const { i, x } of ord) { const c = cmpNul(a[i], b[i], x.desc, x.nulls); if (c) return c; } return 0; }); return cut(R); } };
}

// ===================================================================== 7. modifications, tables, comptes et droits
X.VERSION = 'PostgreSQL 17.7 (Debian 17.7-0+deb13u1) on x86_64-pc-linux-gnu, compiled by gcc (Debian 14.2.0-19) 14.2.0, 64-bit';
const effRoles = (db, r) => { const s = new Set(), go = x => { if (s.has(x) || !db.roles[x]) return; s.add(x); (db.roles[x].in || []).forEach(go); }; go(r); return s; };
const isSu = (db, r) => !!(db.roles[r] && db.roles[r].super);
const owns = (db, r, T) => isSu(db, r) || effRoles(db, r).has(T.owner);
const can = (db, r, t, p) => { const T = db.tables[t]; if (!T) return false; if (owns(db, r, T)) return true; return [...effRoles(db, r), 'PUBLIC'].some(x => (T.acl[x] || '').includes(p)); };
X.can = can; X.effRoles = effRoles;
const deny = t => { throw new SqlErr(`permission denied for table ${t}`, { code: '42501' }); };
/* Réécrit une expression comme PostgreSQL l'affiche dans \d (types des constantes précisés). */
function deparse(e, cols, lvl = 0) {
  const sc = { rels: [{ as: 't', cols }] }, ty = x => { try { return cx(x, sc, { S: { role: '' } }).ty; } catch (z) { return { k: 'text' }; } }, dc = x => deparse(x, cols, 1), q = s => `'${s.replace(/'/g, "''")}'`;
  const as = (x, t) => { const k = t.k === 'varchar' || t.k === 'char' ? 'text' : t.k; if (x.k === 'str') return `${q(x.v)}::${TNAME[k]}`; if (x.k === 'num' && k === 'num' && /^-?\d+$/.test(x.v)) return x.v[0] === '-' ? `'${x.v}'::integer::numeric` : `${x.v}::numeric`; if (x.k === 'col' && ty(x).k === 'varchar') return dc(x) + '::text'; const r = x.k === 'bin' ? `(${deparse(x, cols)})` : dc(x); return k === 'num' && INTK.has(ty(x).k) ? r + '::numeric' : r; };
  const paren = s => lvl > 1 ? `(${s})` : s;
  switch (e.k) {
    case 'num': return e.v[0] === '-' ? `'${e.v}'::integer` : e.v; case 'str': return q(e.v) + '::text'; case 'bool': return String(e.v); case 'null': return 'NULL'; case 'col': return e.p[e.p.length - 1];
    case 'bin': { if (e.op === 'AND' || e.op === 'OR') { const s = x => x.k === 'bin' && x.op === 'OR' && e.op === 'AND' ? `(${deparse(x, cols)})` : deparse(x, cols); return paren(`${s(e.a)} ${e.op} ${s(e.b)}`); } const ta = ty(e.a), tb = ty(e.b), t = ta.k === 'unk' ? tb : tb.k === 'unk' ? ta : NUMK.has(ta.k) && NUMK.has(tb.k) ? wider(ta, tb) : ta; return paren(`${as(e.a, t)} ${e.op} ${as(e.b, t)}`); }
    case 'between': { const t = ty(e.a), s = `${as(e.a, t)} ${e.not ? '<' : '>='} ${as(e.lo, t)} ${e.not ? 'OR' : 'AND'} ${as(e.a, t)} ${e.not ? '>' : '<='} ${as(e.hi, t)}`; return paren(s); }
    case 'in': { const t = ty(e.a); return `${as(e.a, t)} ${e.not ? '<> ALL' : '= ANY'} (ARRAY[${e.list.map(x => as(x, t)).join(', ')}]${t.k === 'varchar' ? '' : ''})`; }
    case 'like': return `${as(e.a, { k: 'text' })} ${e.not ? '!' : ''}~~${e.ci ? '*' : ''} ${as(e.b, { k: 'text' })}`; case 'isnull': return `${dc(e.a)} IS ${e.not ? 'NOT ' : ''}NULL`; case 'not': return `NOT ${dc(e.a)}`; case 'neg': return `- ${dc(e.a)}`;
    case 'fn': return e.kw ? e.n.toUpperCase() : `${e.n}(${e.args.map(a => a.k === 'str' ? q(a.v) + '::text' : a.k === 'col' && ty(a).k === 'varchar' ? dc(a) + '::text' : dc(a)).join(', ')})`; case 'cast': return e.a.k === 'str' ? `${q(e.a.v)}::${tyFull(e.ty)}` : `${dc(e.a)}::${tyFull(e.ty)}`;
  } return '…';
}
const conDef = (T, c) => c.t === 'p' ? `PRIMARY KEY (${c.cols.join(', ')})` : c.t === 'u' ? `UNIQUE (${c.cols.join(', ')})` : c.t === 'f' ? `FOREIGN KEY (${c.cols.join(', ')}) REFERENCES ${c.ref.t}(${c.ref.cols.join(', ')})${c.upd ? ' ON UPDATE ' + c.upd : ''}${c.del ? ' ON DELETE ' + c.del : ''}` : `CHECK (${deparse(c.e, T.cols)})`;
const defText = (T, c) => c.ident ? `generated ${c.ident === 'a' ? 'always' : 'by default'} as identity` : c.seq ? `nextval('${T.name}_${c.n}_seq'::regclass)` : c.def ? (c.def.k === 'str' ? `'${c.def.v.replace(/'/g, "''")}'::${TNAME[c.ty.k]}` : deparse(c.def, T.cols)) : '';
Object.assign(X, { deparse, conDef, defText });
const refsTo = (db, t) => Object.values(db.tables).flatMap(R => R.cons.filter(c => c.t === 'f' && c.ref.t === t).map(c => ({ R, c })));
X.refsTo = refsTo;
const cell = (T, i, v) => show(load(v, T.cols[i].ty), T.cols[i].ty), rowTxt = (T, r) => `Failing row contains (${r.map((v, i) => v == null ? 'null' : cell(T, i, v)).join(', ')}).`, keyTxt = (T, cs, r) => `Key (${cs.join(', ')})=(${cs.map(c => { const i = T.cols.findIndex(x => x.n === c); return r[i] == null ? 'null' : cell(T, i, r[i]); }).join(', ')})`;
/* Contrôle d'une ligne écrite : NOT NULL, puis CHECK. */
function chkRow(T, r) {
  T.cols.forEach((c, i) => { if (c.nn && r[i] == null) throw new SqlErr(`null value in column "${c.n}" of relation "${T.name}" violates not-null constraint`, { code: '23502', detail: rowTxt(T, r) }); });
  const L = T.cons.filter(c => c.t === 'c').sort((a, b) => a.n < b.n ? -1 : 1); if (!L.length) return; const env = { r: { t: r.map((v, i) => load(v, T.cols[i].ty)) } };
  for (const c of L) if (cx(c.e, { rels: [{ as: 't', cols: T.cols }] }, { S: { role: '' } }).f(env) === false) throw new SqlErr(`new row for relation "${T.name}" violates check constraint "${c.n}"`, { code: '23514', detail: rowTxt(T, r) });
}
function chkKeys(db, T, rows) { // unicité, puis clés étrangères des lignes écrites
  const ix = cs => cs.map(c => T.cols.findIndex(x => x.n === c)), kv = (r, I) => { const v = I.map(i => r[i]); return v.some(x => x == null) ? null : JSON.stringify(v); };
  for (const c of T.cons.filter(x => x.t === 'p' || x.t === 'u')) { const I = ix(c.cols), seen = new Set(); for (const r of T.rows) { const k = kv(r, I); if (k == null) continue; if (seen.has(k)) throw new SqlErr(`duplicate key value violates unique constraint "${c.n}"`, { code: '23505', detail: `${keyTxt(T, c.cols, r)} already exists.` }); seen.add(k); } }
  for (const c of T.cons.filter(x => x.t === 'f')) { const R = db.tables[c.ref.t], I = ix(c.cols), J = c.ref.cols.map(n => R.cols.findIndex(x => x.n === n)), S = new Set(R.rows.map(r => JSON.stringify(J.map(j => r[j])))); for (const r of rows) { const k = kv(r, I); if (k != null && !S.has(k)) throw new SqlErr(`insert or update on table "${T.name}" violates foreign key constraint "${c.n}"`, { code: '23503', detail: `${keyTxt(T, c.cols, r)} is not present in table "${c.ref.t}".` }); } }
}
function onGone(db, T, gone, lvl = 0) { // lignes supprimées ou dont la clé change : que deviennent celles qui y mènent ?
  for (const { R, c } of refsTo(db, T.name)) { const J = c.ref.cols.map(n => T.cols.findIndex(x => x.n === n)), I = c.cols.map(n => R.cols.findIndex(x => x.n === n)), left = new Set(T.rows.map(r => JSON.stringify(J.map(j => r[j])))), G2 = new Map(gone.map(r => [JSON.stringify(J.map(j => r[j])), r])); const hit = R.rows.filter(r => { const k = JSON.stringify(I.map(i => r[i])); return G2.has(k) && !left.has(k); }); if (!hit.length) continue;
    if (c.del === 'CASCADE' && lvl < 9) { R.rows = R.rows.filter(r => !hit.includes(r)); onGone(db, R, hit, lvl + 1); } else if (c.del === 'SET NULL') hit.forEach(r => { I.forEach(i => { r[i] = null; }); chkRow(R, r); }); else throw new SqlErr(`update or delete on table "${T.name}" violates foreign key constraint "${c.n}" on table "${R.name}"`, { code: '23503', detail: `${keyTxt(T, c.ref.cols, G2.get(JSON.stringify(I.map(i => hit[0][i]))))} is still referenced from table "${R.name}".` }); }
}
const assign = (c, col, e) => { // valeur affectée à une colonne
  if (lit(c)) return fix(c, col.ty).f; const a = c.ty, b = col.ty, ok = a.k === b.k || (NUMK.has(a.k) && NUMK.has(b.k)) || TXTK.has(b.k) || (DTK.has(a.k) && DTK.has(b.k)); if (!ok) throw new SqlErr(`column "${col.n}" is of type ${TNAME[b.k]} but expression is of type ${TNAME[a.k]}`, { pos: e.pos, code: '42804', hint: 'You will need to rewrite or cast the expression.' });
  return env => { const v = c.f(env); if (v == null) return null; if (TXTK.has(b.k)) return fitTxt(show(v, a), b); return castV(v, a, b); }; };
const dflt = (T, col, o) => { if (col.ident || col.seq) return () => { col.next = (col.next || 1); return col.next++; }; if (!col.def) return () => null; return assign(cx(col.def, { rels: [] }, o), col, col.def); };
const tOf = (db, x) => { if (!has(db.tables, x.n)) throw new SqlErr(`relation "${x.n}" does not exist`, { pos: x.pos, code: '42P01' }); return db.tables[x.n]; };
const mustOwn = (S, db, T) => { if (!owns(db, S.set || S.role, T)) throw new SqlErr(`must be owner of table ${T.name}`, { code: '42501' }); };
const roleErr = (n, pos) => { throw new SqlErr(`role "${n}" does not exist`, { code: '42704' }); };
const newCon = (db, T, c) => { // nom automatique et vérification d'une contrainte
  const used = new Set(T.cons.map(x => x.n)); let base = c.n || (c.t === 'p' ? `${T.name}_pkey` : c.t === 'c' ? (() => { const cs = new Set(); const w = e => { if (!e || typeof e !== 'object') return; if (e.k === 'col') cs.add(e.p[e.p.length - 1]); Object.values(e).forEach(v => Array.isArray(v) ? v.flat().forEach(w) : w(v)); }; w(c.e); return `${T.name}_${cs.size === 1 ? [...cs][0] + '_' : ''}check`; })() : `${T.name}_${c.cols.join('_')}_${c.t === 'u' ? 'key' : 'fkey'}`), n = base, k = 0;
  if (c.n && used.has(c.n)) throw new SqlErr(`constraint "${c.n}" for relation "${T.name}" already exists`, { code: '42710' }); while (used.has(n)) n = base + (++k); c.n = n; delete c.one;
  if (c.cols) c.cols.forEach(x => { if (!T.cols.some(y => y.n === x)) throw new SqlErr(c.t === 'f' ? `column "${x}" referenced in foreign key constraint does not exist` : `column "${x}" named in key does not exist`, { code: '42703' }); });
  if (c.t === 'p') { if (T.cons.some(x => x.t === 'p')) throw new SqlErr(`multiple primary keys for table "${T.name}" are not allowed`, { code: '42P16' }); T.cols.forEach(x => { if (c.cols.includes(x.n)) x.nn = true; }); }
  if (c.t === 'c') wantBool(cx(c.e, { rels: [{ as: T.name, cols: T.cols }] }, { S: { role: '' }, noagg: 'check constraints' }), 'CHECK', c.e.pos);
  if (c.t === 'f') { const R = c.ref.t === T.name ? T : has(db.tables, c.ref.t) ? db.tables[c.ref.t] : null; if (!R) throw new SqlErr(`relation "${c.ref.t}" does not exist`, { code: '42P01' }); if (!c.ref.cols) { const p = R.cons.find(x => x.t === 'p'); if (!p) throw new SqlErr(`there is no primary key for referenced table "${R.name}"`, { code: '42704' }); c.ref.cols = p.cols.slice(); }
    c.ref.cols.forEach(x => { if (!R.cols.some(y => y.n === x)) throw new SqlErr(`column "${x}" referenced in foreign key constraint does not exist`, { code: '42703' }); }); if (!R.cons.some(x => (x.t === 'p' || x.t === 'u') && x.cols.slice().sort().join() === c.ref.cols.slice().sort().join())) throw new SqlErr(`there is no unique constraint matching given keys for referenced table "${R.name}"`, { code: '42830' });
    c.cols.forEach((x, i) => { const a = T.cols.find(y => y.n === x).ty, b = R.cols.find(y => y.n === c.ref.cols[i]).ty; if (a.k !== b.k && !(NUMK.has(a.k) && NUMK.has(b.k)) && !(TXTK.has(a.k) && TXTK.has(b.k))) throw new SqlErr(`foreign key constraint "${c.n}" cannot be implemented`, { code: '42804', detail: `Key columns "${x}" and "${c.ref.cols[i]}" are of incompatible types: ${TNAME[a.k]} and ${TNAME[b.k]}.` }); }); delete c.ref.pos; }
  T.cons.push(c); };
const mkCol = c => ({ n: c.n, ty: { k: c.ty.k, p: c.ty.p, s: c.ty.s, len: c.ty.len }, nn: !!c.nn || !!c.ty.serial, def: c.def || null, ident: c.ident || null, seq: !!c.ty.serial, next: 1 });
const ALLP = 'arwdDxtm';
function execStmt(S, db, s, o) {
  const me = S.set || S.role, env0 = { r: {} }, chk = () => { o.need.forEach(([t, p]) => { if (!can(db, me, t, p)) deny(t); }); };
  const ret = (T, as, rows) => { if (!s.ret) return null; const sc = { rels: [{ as, t: T.name, cols: T.cols }] }, it = s.ret.flatMap(c => c.e.k === 'star' ? T.cols.map(x => ({ n: x.n, c: cx({ k: 'col', p: [x.n] }, sc, o) })) : [{ n: c.as || colName(c.e), c: (x => lit(x) ? fix(x, { k: 'text' }) : x)(cx(c.e, sc, o)) }]); return { cols: it.map(i => ({ n: i.n, ty: i.c.ty })), get: () => rows().map(r => it.map(i => i.c.f({ r: { [as]: r.map((v, k) => load(v, T.cols[k].ty)) } }))) }; };
  const fin = (tag, n, R) => R ? { tag, n, cols: R.cols, rows: R.get() } : { tag, n };
  switch (s.k) {
    case 'select': case 'union': { const q = cquery(s, null, o); chk(); const rows = q.run(null); return { tag: `SELECT ${rows.length}`, n: rows.length, cols: q.cols, rows, sel: true }; }
    case 'insert': {
      const T = tOf(db, s.t), cs = (s.cols || T.cols).map(c => { const x = T.cols.find(y => y.n === c.n); if (!x) throw new SqlErr(`column "${c.n}" of relation "${T.name}" does not exist`, { pos: c.pos, code: '42703' }); return x; }); const dup = (s.cols || []).find((c, i) => s.cols.findIndex(y => y.n === c.n) < i); if (dup) throw new SqlErr(`column "${dup.n}" specified more than once`, { pos: dup.pos, code: '42701' });
      let W = null, src; const cols = n => { if (s.cols && n < cs.length) throw new SqlErr('INSERT has more target columns than expressions', { pos: s.cols[n].pos }); return cs.slice(0, n); };
      if (s.q) { const q = cquery(s.q, null, o); if (q.cols.length > cs.length) throw new SqlErr('INSERT has more expressions than target columns', { pos: s.q.cols && s.q.cols[cs.length] && s.q.cols[cs.length].e.pos }); const C = cols(q.cols.length), F = q.cols.map((c, i) => assign({ ty: c.ty, f: e => e.v[i] }, C[i], s.q.cols && s.q.cols[i] ? s.q.cols[i].e : {})); src = () => q.run(null).map(v => F.map(f => f({ v }))); W = C; }
      else { const n0 = s.rows[0].length; const R = s.rows.map(r => { if (r.length !== n0) throw new SqlErr('VALUES lists must all be the same length', { pos: r[0] && r[0].pos }); if (r.length > cs.length) throw new SqlErr('INSERT has more expressions than target columns', { pos: r[cs.length].pos }); W = cols(n0); return r.map((e, i) => e.k === 'default' ? null : [assign(cx(e, { rels: [] }, Object.assign({}, o, { noagg: 'VALUES' })), W[i], e), W[i]]); }); src = () => R.map(r => r.map(x => x ? x[0](env0) : undefined)); if (!s.over) R.forEach(r => r.forEach((x, i) => { if (x && W[i].ident === 'a') throw new SqlErr(`cannot insert a non-DEFAULT value into column "${W[i].n}"`, { code: '428C9', detail: `Column "${W[i].n}" is an identity column defined as GENERATED ALWAYS.`, hint: 'Use OVERRIDING SYSTEM VALUE to override.' }); })); }
      const D = T.cols.map(c => dflt(T, c, o)), R = ret(T, T.name, () => add); o.need.push([T.name, 'a']); if (s.ret) o.need.push([T.name, 'r']); chk();
      const add = src().map(v => { const r = T.cols.map((c, i) => { const k = W.indexOf(c); return store(k >= 0 && v[k] !== undefined ? v[k] : D[i]()); }); chkRow(T, r); return r; }); T.rows.push(...add); chkKeys(db, T, add); return fin(`INSERT 0 ${add.length}`, add.length, R);
    }
    case 'update': {
      const T = tOf(db, s.t), as = s.as || T.name, rd = { n: 0 }, o2 = Object.assign({}, o, { reads: rd }), sc = { rels: [{ as, t: T.name, cols: T.cols }] }; const F = s.set.map(x => { const col = T.cols.find(c => c.n === x.n); if (!col) throw new SqlErr(`column "${x.n}" of relation "${T.name}" does not exist`, { pos: x.pos, code: '42703' }); if (col.ident === 'a' && x.e.k !== 'default') throw new SqlErr(`column "${x.n}" can only be updated to DEFAULT`, { code: '428C9', detail: `Column "${x.n}" is an identity column defined as GENERATED ALWAYS.` }); return [T.cols.indexOf(col), x.e.k === 'default' ? dflt(T, col, o) : assign(cx(x.e, sc, Object.assign({}, o2, { noagg: 'UPDATE' })), col, x.e)]; });
      const w = s.where ? wantBool(cx(s.where, sc, Object.assign({}, o2, { noagg: 'WHERE' })), 'WHERE', s.where.pos) : null; let done = []; const R = ret(T, as, () => done); o.need.push([T.name, 'w']); if (rd.n || s.ret) o.need.push([T.name, 'r']); chk();
      const keep = [], old = []; const E = T.rows.map(r => ({ r: { [as]: r.map((v, i) => load(v, T.cols[i].ty)) } })), hit = E.map(e => !w || w.f(e) === true); T.rows.forEach((r, k) => { if (!hit[k]) { keep.push(r); return; } const x = r.slice(); F.forEach(([i, f]) => { x[i] = store(f(E[k])); }); chkRow(T, x); old.push(r); done.push(x); }); T.rows = keep.concat(done); chkKeys(db, T, done); if (old.length) onGone(db, T, old, 99); return fin(`UPDATE ${done.length}`, done.length, R);
    }
    case 'delete': { const T = tOf(db, s.t), as = s.as || T.name, rd = { n: 0 }, sc = { rels: [{ as, t: T.name, cols: T.cols }] }, w = s.where ? wantBool(cx(s.where, sc, Object.assign({}, o, { reads: rd, noagg: 'WHERE' })), 'WHERE', s.where.pos) : null; let gone = []; const R = ret(T, as, () => gone); o.need.push([T.name, 'd']); if (rd.n || s.ret) o.need.push([T.name, 'r']); chk(); gone = T.rows.filter(r => !w || w.f({ r: { [as]: r.map((v, i) => load(v, T.cols[i].ty)) } }) === true); T.rows = T.rows.filter(r => !gone.includes(r)); onGone(db, T, gone); return fin(`DELETE ${gone.length}`, gone.length, R); }
    case 'truncate': { const Ts = s.ts.map(t => tOf(db, t)); Ts.forEach(T => { if (!can(db, me, T.name, 'D')) deny(T.name); const x = refsTo(db, T.name).find(y => !Ts.includes(y.R)); if (x) throw new SqlErr('cannot truncate a table referenced in a foreign key constraint', { code: '0A000', detail: `Table "${x.R.name}" references "${T.name}".`, hint: `Truncate table "${x.R.name}" at the same time, or use TRUNCATE ... CASCADE.` }); T.rows = []; }); return { tag: 'TRUNCATE TABLE' }; }
    case 'ctable': {
      if (!isSu(db, me) && ![...effRoles(db, me), 'PUBLIC'].some(r => (db.pub || []).includes(r))) throw new SqlErr('permission denied for schema public', { pos: s.t.pos, code: '42501' }); if (has(db.tables, s.t.n)) { if (s.ine) return { tag: 'CREATE TABLE', notice: `NOTICE:  relation "${s.t.n}" already exists, skipping` }; throw new SqlErr(`relation "${s.t.n}" already exists`, { code: '42P07' }); }
      const T = { name: s.t.n, owner: me, cols: [], cons: [], rows: [], acl: {} }; if (s.q) { const q = cquery(s.q, null, o); chk(); T.cols = q.cols.map(c => mkCol({ n: c.n, ty: c.ty })); T.rows = q.run(null).map(r => r.map(store)); db.tables[T.name] = T; return { tag: `SELECT ${T.rows.length}`, n: T.rows.length }; }
      s.cols.forEach((c, i) => { if (s.cols.findIndex(x => x.n === c.n) < i) throw new SqlErr(`column "${c.n}" specified more than once`, { code: '42701' }); T.cols.push(mkCol(c)); }); s.cols.forEach(c => { if (c.def) assign(cx(c.def, { rels: [] }, Object.assign({}, o, { noagg: 'DEFAULT expressions' })), c, c.def); if (c.ident && !INTK.has(c.ty.k)) throw new SqlErr('identity column type must be smallint, integer, or bigint', { code: '22023' }); });
      const all = s.cols.flatMap(c => c.cons).concat(s.cons); all.filter(c => c.t !== 'f').forEach(c => newCon(db, T, c)); all.filter(c => c.t === 'f').forEach(c => newCon(db, T, c)); db.tables[T.name] = T; return { tag: 'CREATE TABLE' };
    }
    case 'dtable': { const N0 = []; s.ts.forEach(t => { if (!has(db.tables, t.n)) { if (s.ie) { N0.push(`NOTICE:  table "${t.n}" does not exist, skipping`); return; } throw new SqlErr(`table "${t.n}" does not exist`, { code: '42P01' }); } const T = db.tables[t.n]; mustOwn(S, db, T); const R = refsTo(db, t.n).filter(x => !s.ts.some(y => y.n === x.R.name)); if (R.length && !s.cas) throw new SqlErr(`cannot drop table ${t.n} because other objects depend on it`, { code: '2BP01', detail: R.map(x => `constraint ${x.c.n} on table ${x.R.name} depends on table ${t.n}`).join('\n'), hint: 'Use DROP ... CASCADE to drop the dependent objects too.' }); R.forEach(x => { x.R.cons = x.R.cons.filter(c => c !== x.c); N0.push(`NOTICE:  drop cascades to constraint ${x.c.n} on table ${x.R.name}`); }); delete db.tables[t.n]; }); return { tag: 'DROP TABLE', notice: N0.join('\n') || undefined }; }
    case 'atable': {
      if (!has(db.tables, s.t.n) && s.ie) return { tag: 'ALTER TABLE', notice: `NOTICE:  relation "${s.t.n}" does not exist, skipping` }; const T = tOf(db, { n: s.t.n }); mustOwn(S, db, T); const colOf = n => { const c = T.cols.find(x => x.n === n); if (!c) throw new SqlErr(`column "${n}" of relation "${T.name}" does not exist`, { code: '42703' }); return c; };
      for (const a of s.acts) {
        if (a.a === 'rent') { if (has(db.tables, a.n)) throw new SqlErr(`relation "${a.n}" already exists`, { code: '42P07' }); refsTo(db, T.name).forEach(x => { x.c.ref.t = a.n; }); delete db.tables[T.name]; T.name = a.n; db.tables[a.n] = T; }
        else if (a.a === 'renc') { const c = T.cols.find(x => x.n === a.c); if (!c) throw new SqlErr(`column "${a.c}" does not exist`, { code: '42703' }); if (T.cols.some(x => x.n === a.n)) throw new SqlErr(`column "${a.n}" of relation "${T.name}" already exists`, { code: '42701' }); const w = e => { if (!e || typeof e !== 'object') return; if (e.k === 'col') e.p = e.p.map((x, i) => i === e.p.length - 1 && x === a.c ? a.n : x); Object.values(e).forEach(v => Array.isArray(v) ? v.flat().forEach(w) : w(v)); }; T.cons.forEach(k => { if (k.cols) k.cols = k.cols.map(x => x === a.c ? a.n : x); if (k.e) w(k.e); }); refsTo(db, T.name).forEach(x => { x.c.ref.cols = x.c.ref.cols.map(y => y === a.c ? a.n : y); }); c.n = a.n; }
        else if (a.a === 'addc') { if (T.cols.some(x => x.n === a.c.n)) { if (a.ine) return { tag: 'ALTER TABLE', notice: `NOTICE:  column "${a.c.n}" of relation "${T.name}" already exists, skipping` }; throw new SqlErr(`column "${a.c.n}" of relation "${T.name}" already exists`, { code: '42701' }); } const c = mkCol(a.c), f = dflt(T, c, o); if (c.nn && !c.def && !c.ident && !c.seq && T.rows.length) throw new SqlErr(`column "${c.n}" of relation "${T.name}" contains null values`, { code: '23502' }); T.cols.push(c); T.rows = T.rows.map(r => r.concat([store(f(env0))])); a.c.cons.forEach(k => newCon(db, T, k)); T.rows.forEach(r => chkRow(T, r)); chkKeys(db, T, T.rows); }
        else if (a.a === 'delc') { if (a.ie && !T.cols.some(x => x.n === a.n)) continue; const c = colOf(a.n), i = T.cols.indexOf(c), dep = refsTo(db, T.name).filter(x => x.c.ref.cols.includes(a.n)); if (dep.length && !a.cas) throw new SqlErr(`cannot drop column ${a.n} of table ${T.name} because other objects depend on it`, { code: '2BP01', detail: dep.map(x => `constraint ${x.c.n} on table ${x.R.name} depends on column ${a.n} of table ${T.name}`).join('\n'), hint: 'Use DROP ... CASCADE to drop the dependent objects too.' }); dep.forEach(x => { x.R.cons = x.R.cons.filter(k => k !== x.c); }); T.cons = T.cons.filter(k => !(k.cols && k.cols.includes(a.n)) && !(k.e && JSON.stringify(k.e).includes(`"p":["${a.n}"]`))); T.cols.splice(i, 1); T.rows.forEach(r => r.splice(i, 1)); }
        else if (a.a === 'addk') { newCon(db, T, a.c); try { T.rows.forEach(r => chkRow(T, r)); chkKeys(db, T, T.rows); } catch (e) { if (e.code === '23514') throw new SqlErr(`check constraint "${a.c.n}" of relation "${T.name}" is violated by some row`, { code: '23514' }); if (e.code === '23505') throw new SqlErr(`could not create unique index "${a.c.n}"`, { code: '23505', detail: e.detail.replace('already exists', 'is duplicated') }); throw e; } }
        else if (a.a === 'delk') { const k = T.cons.find(x => x.n === a.n); if (!k) { if (a.ie) continue; throw new SqlErr(`constraint "${a.n}" of relation "${T.name}" does not exist`, { code: '42704' }); } T.cons = T.cons.filter(x => x !== k); }
        else if (a.a === 'nn') { const c = colOf(a.n), i = T.cols.indexOf(c); if (a.v && T.rows.some(r => r[i] == null)) throw new SqlErr(`column "${a.n}" of relation "${T.name}" contains null values`, { code: '23502' }); if (!a.v && T.cons.some(k => k.t === 'p' && k.cols.includes(a.n))) throw new SqlErr(`column "${a.n}" is in a primary key`, { code: '42P16' }); c.nn = a.v; }
        else if (a.a === 'def') { const c = colOf(a.n); if (a.e) assign(cx(a.e, { rels: [] }, o), c, a.e); c.def = a.e; }
        else if (a.a === 'type') { const c = colOf(a.n), i = T.cols.indexOf(c), t2 = mkCol({ n: '', ty: a.ty }).ty; if (!TXTK.has(t2.k) && t2.k !== c.ty.k && !(NUMK.has(t2.k) && NUMK.has(c.ty.k)) && !(DTK.has(t2.k) && DTK.has(c.ty.k))) throw new SqlErr(`column "${a.n}" cannot be cast automatically to type ${TNAME[t2.k]}`, { code: '42804', hint: `You might need to specify "USING ${a.n}::${TNAME[t2.k]}".` }); T.rows.forEach(r => { const v = load(r[i], c.ty); r[i] = v == null ? null : store(TXTK.has(t2.k) ? fitTxt(show(v, c.ty), t2) : castV(v, c.ty, t2)); }); c.ty = t2; }
        else if (a.a === 'own') { if (!db.roles[a.n]) roleErr(a.n); T.owner = a.n; }
      } return { tag: 'ALTER TABLE' };
    }
    case 'crole': case 'arole': {
      const mk = s.k === 'crole', R = db.roles[me]; if (!mk && !db.roles[s.n]) roleErr(s.n); const self = !mk && s.n === me && Object.keys(s.set).every(k => k === 'pw'); if (!R.super && !self) { if (!R.createrole) throw new SqlErr(`permission denied to ${mk ? 'create' : 'alter'} role`, { code: '42501', detail: mk ? 'Only roles with the CREATEROLE attribute may create roles.' : `Only roles with the CREATEROLE attribute and the ADMIN option on role "${s.n}" may alter this role.` }); if (s.set.super || (!mk && db.roles[s.n].super)) throw new SqlErr(`permission denied to ${mk ? 'create' : 'alter'} role`, { code: '42501', detail: `Only roles with the SUPERUSER attribute may ${mk ? 'create roles with' : 'alter roles with'} the SUPERUSER attribute.` }); if (!mk && db.roles[s.n].sys) throw new SqlErr('permission denied to alter role', { code: '42501', detail: `Only roles with the CREATEROLE attribute and the ADMIN option on role "${s.n}" may alter this role.` }); }
      if (mk && db.roles[s.n]) throw new SqlErr(`role "${s.n}" already exists`, { code: '42710' }); if (mk) db.roles[s.n] = { name: s.n, login: false, pw: null, super: false, createdb: false, createrole: false, inh: true, in: [] }; Object.assign(db.roles[s.n], s.set); (s.in || []).forEach(r => { if (!db.roles[r.n]) roleErr(r.n); db.roles[s.n].in.push(r.n); }); return { tag: mk ? 'CREATE ROLE' : 'ALTER ROLE' };
    }
    case 'drole': { const N0 = []; s.rs.forEach(({ n }) => { if (!db.roles[n]) { if (s.ie) { N0.push(`NOTICE:  role "${n}" does not exist, skipping`); return; } roleErr(n); } if (!isSu(db, me) && (!db.roles[me].createrole || db.roles[n].super || db.roles[n].sys)) throw new SqlErr('permission denied to drop role', { code: '42501', detail: `Only roles with the CREATEROLE attribute and the ADMIN option on role "${n}" may drop this role.` }); if (n === me) throw new SqlErr('current user cannot be dropped', { code: '55006' }); const dep = Object.values(db.tables).sort((a, b) => a.name < b.name ? -1 : 1).flatMap(T => T.owner === n ? [`owner of table ${T.name}`] : T.acl[n] ? [`privileges for table ${T.name}`] : []); if (dep.length) throw new SqlErr(`role "${n}" cannot be dropped because some objects depend on it`, { code: '2BP01', detail: dep.join('\n') }); delete db.roles[n]; Object.values(db.roles).forEach(r => { r.in = (r.in || []).filter(x => x !== n); }); }); return { tag: 'DROP ROLE', notice: N0.join('\n') || undefined }; }
    case 'member': { s.rs.concat(s.to).forEach(r => { if (!db.roles[r.n]) roleErr(r.n); }); if (!isSu(db, me) && !db.roles[me].createrole && !s.rs.every(r => effRoles(db, me).has(r.n))) throw new SqlErr(`permission denied to ${s.g ? 'grant' : 'revoke'} role "${s.rs[0].n}"`, { code: '42501', detail: `Only roles with the ADMIN option on role "${s.rs[0].n}" may ${s.g ? 'grant' : 'revoke'} this role.` }); s.to.forEach(t => s.rs.forEach(r => { const L = db.roles[t.n].in = (db.roles[t.n].in || []).filter(x => x !== r.n); if (s.g) L.push(r.n); })); return { tag: (s.g ? 'GRANT' : 'REVOKE') + ' ROLE' }; }
    case 'grant': {
      s.to.forEach(r => { if (r.n == null) r.n = me; if (r.n !== 'PUBLIC' && !db.roles[r.n]) roleErr(r.n); }); const tag = s.g ? 'GRANT' : 'REVOKE'; if (s.schema || s.base || s.seq) { if (s.schema && s.ps.some(p => p === 'CREATE' || p === 'ALL') && effRoles(db, me).has('aurora_admin')) { db.pub = (db.pub || []).filter(x => !s.to.some(r => r.n === x)); if (s.g) db.pub.push(...s.to.map(r => r.n)); } return { tag }; }
      const Ts = s.sch ? Object.values(db.tables) : s.ts.map(t => tOf(db, { n: t.n })); let P = ''; s.ps.forEach(p => { const c = p === 'ALL' ? ALLP : PRIV[p]; if (p !== 'ALL' && !ALLP.includes(c)) throw new SqlErr(`invalid privilege type ${p} for table`, { code: '0LP01' }); P += c; });
      Ts.forEach(T => { if (!owns(db, me, T)) deny(T.name); s.to.forEach(r => { const cur = new Set(T.acl[r.n] || ''); [...P].forEach(c => s.g ? cur.add(c) : cur.delete(c)); const v = [...ALLP].filter(c => cur.has(c)).join(''); if (v) T.acl[r.n] = v; else delete T.acl[r.n]; }); if (!T.acl[T.owner] && Object.keys(T.acl).length) T.acl = Object.assign({ [T.owner]: ALLP }, T.acl); T.aclSet = true; }); return { tag };
    }
    case 'show': { const V = { server_version: '17.7 (Debian 17.7-0+deb13u1)', datestyle: 'ISO, MDY', timezone: 'Europe/Paris', server_encoding: 'UTF8', client_encoding: 'UTF8', port: '5432', search_path: '"$user", public' }; if (!has(V, s.n)) throw new SqlErr(`unrecognized configuration parameter "${s.n}"`, { code: '42704' }); return { tag: 'SHOW', cols: [{ n: { datestyle: 'DateStyle', timezone: 'TimeZone' }[s.n] || s.n, ty: { k: 'text' } }], rows: [[V[s.n]]], n: 1 }; }
    case 'setrole': if (s.n && !db.roles[s.n]) roleErr(s.n); if (s.n && !isSu(db, S.role) && !effRoles(db, S.role).has(s.n)) throw new SqlErr(`permission denied to set role "${s.n}"`, { code: '42501' }); S.set = s.n; return { tag: 'SET' };
    case 'set': return { tag: 'SET' };
  }
  throw new SqlErr('syntax error');
}
/* Une session relie un compte à la base partagée. Hors transaction, chaque instruction réussit en entier ou ne laisse rien. */
X.sess = (L, role) => ({ L, role, set: null, tx: null, fail: false, log: [], base: null });
X.db = S => S.tx || S.L.db;
const READ = new Set(['select', 'union', 'show', 'set', 'setrole', 'empty']);
X.kindOf = k => ({ union: 'select', ctable: 'create', dtable: 'drop', atable: 'alter', crole: 'create role', arole: 'alter role', drole: 'drop role' })[k] || k;
/* Les numéros automatiques avancent même si l'instruction échoue ou est annulée, comme dans PostgreSQL. */
const seqs = (from, to) => { if (from && to && from !== to) Object.values(from.tables).forEach(T => { const U = to.tables[T.name]; if (U) T.cols.forEach(c => { const d = U.cols.find(x => x.n === c.n); if (d && (d.ident || d.seq) && c.next > d.next) d.next = c.next; }); }); };
function run1(S, sql, opt = {}) {
  const L = S.L; let work = null; CLOCK = L.now + 3600000; let s; const e0 = e => { if (!(e instanceof SqlErr)) { if (typeof console !== 'undefined') console.error(e); e = new SqlErr('erreur interne : ' + e.message, { sim: true }); e.message = '(simulation) ' + e.message; } if (S.tx && !e.sim) S.fail = true; seqs(work, L.db); return { err: e, sql, k: s ? X.kindOf(s.k) : 'erreur' }; };
  try {
    s = new Parser(sql).stmt(); if (S.fail && !['commit', 'rollback'].includes(s.k)) throw new SqlErr('current transaction is aborted, commands ignored until end of transaction block', { code: '25P02' });
    if (s.k === 'empty') return { tag: '', k: 'empty' };
    if (s.k === 'begin') { if (S.tx) return { tag: s.start ? 'START TRANSACTION' : 'BEGIN', notice: 'WARNING:  there is already a transaction in progress', k: 'begin' }; S.base = L.db; S.tx = clone(L.db); S.log = []; S.fail = false; return { tag: s.start ? 'START TRANSACTION' : 'BEGIN', k: 'begin' }; }
    if (s.k === 'commit' || s.k === 'rollback') { if (!S.tx) return { tag: s.k.toUpperCase(), notice: 'WARNING:  there is no transaction in progress', k: s.k }; const bad = s.k === 'rollback' || S.fail, w = S.tx, log = S.log, base = S.base; S.tx = null; S.fail = false; S.base = null; if (bad) seqs(w, L.db); if (bad) return { tag: 'ROLLBACK', k: 'rollback', undone: log.length }; if (L.db === base) L.db = w; else log.forEach(q => run1(S, q[0], q[1])); return { tag: 'COMMIT', k: 'commit', kept: log.length }; }
    const o = { S, params: opt.params, need: [], noagg: null }; if (READ.has(s.k)) { o.db = X.db(S); return Object.assign(execStmt(S, o.db, s, o), { k: X.kindOf(s.k), sql }); }
    const db = work = S.tx || clone(L.db); o.db = db; const r = execStmt(S, db, s, o); if (S.tx) S.log.push([sql, opt]); else L.db = db; const t = s.t ? s.t.n : s.ts && s.ts[0] ? s.ts[0].n : null; return Object.assign(r, { k: X.kindOf(s.k), sql, table: t });
  } catch (e) { return e0(e); }
}
X.run = (S, sql, opt = {}) => { const r = run1(S, sql, opt); if (r.k !== 'empty') { const e = { t: 'sql', k: r.k, via: opt.via || 'psql', role: S.role, sql: sql.trim().slice(0, 600), ok: !r.err, n: r.n, tx: !!S.tx, now: S.L.now }; if (r.table) e.table = r.table; if (r.err) e.err = r.err.message; if (r.kept != null) e.kept = r.kept; if (r.undone != null) e.undone = r.undone; if (r.sel && opt.via !== 'php' && r.rows.length <= 80) e.res = r.rows.map(x => x.map(store)); X.ev(S.L, e); } return r; };
X.errText = (sql, e) => { if (e.sim) return e.message; let s = `ERROR:  ${e.message}`; if (e.pos != null) { const b = sql.slice(0, e.pos), ln = b.split('\n').length, line = sql.split('\n')[ln - 1], col = [...b.slice(b.lastIndexOf('\n') + 1)].length, pre = `LINE ${ln}: `; let from = 0, txt2 = line; if (line.length > 60 && col > 45) { from = Math.min(col - 30, line.length - 54); txt2 = '...' + line.slice(from); } if (txt2.length > 63) txt2 = txt2.slice(0, 60) + '...'; s += `\n${pre}${txt2}\n${' '.repeat(pre.length + col - from + (from ? 3 : 0))}^`; } if (e.detail) s += `\nDETAIL:  ${e.detail}`; if (e.hint) s += `\nHINT:  ${e.hint}`; return s; };
/* Découpe un texte sur « ; » hors guillemets, commentaires et parenthèses ; le point-virgule reste avec son instruction. */
X.split = text => { const out = []; let cur = '', q = null, depth = 0; for (let i = 0; i < text.length; i++) { const c = text[i]; if (q) { cur += c; if (c === q) q = null; continue; } if (c === '-' && text[i + 1] === '-') { while (i < text.length && text[i] !== '\n') i++; if (i < text.length) cur += '\n'; continue; } if (c === "'" || c === '"') { q = c; cur += c; continue; } if (c === '(') depth++; if (c === ')') depth = Math.max(0, depth - 1); cur += c; if (c === ';' && !depth) { if (cur.trim() !== ';') out.push(cur.trim()); cur = ''; } } return { stmts: out, rest: cur, q, depth }; };
/* Tableau au format psql : titres centrés, nombres à droite. */
const isRight = t => NUMK.has(t.k), dw = s => [...String(s)].length; X.isRight = isRight;
X.table = (cols, rows, o = {}) => {
  const D = rows.map(r => r.map((v, i) => show(v, cols[i].ty))), foot = `(${D.length} row${D.length === 1 ? '' : 's'})`; if (o.csv) { const q = s => /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; return [cols.map(c => q(c.n)).join(',')].concat(D.map(r => r.map(q).join(','))).slice(o.tuples ? 1 : 0).join('\n'); }
  if (o.expanded) { if (!D.length) return '(0 rows)\n'; const nw = Math.max(...cols.map(c => dw(c.n))), vw = Math.max(1, ...D.flat().map(dw)); return D.map((r, i) => { const h = `-[ RECORD ${i + 1} ]`; return h + '-'.repeat(Math.max(0, nw + 1 - dw(h))) + '+' + '-'.repeat(Math.max(1, vw + 1 - Math.max(0, dw(h) - nw - 1))) + '\n' + r.map((v, j) => `${cols[j].n}${' '.repeat(nw - dw(cols[j].n))} | ${v}`).join('\n'); }).join('\n') + '\n'; }
  const w = cols.map((c, i) => Math.max(dw(c.n), ...D.map(r => Math.max(...r[i].split('\n').map(dw))))), pad = (s, n, r) => r ? ' '.repeat(n - dw(s)) + s : s + ' '.repeat(n - dw(s)), out = [], total = w.reduce((a, x) => a + x + 2, 0) + w.length - 1, mid = (s, n) => { const l = Math.floor((n - dw(s)) / 2); return ' '.repeat(Math.max(0, l)) + s + ' '.repeat(Math.max(0, n - dw(s) - l)); };
  if (o.title) out.push(mid(o.title, total).replace(/\s+$/, '')); if (!o.tuples) { out.push(cols.map((c, i) => ` ${mid(c.n, w[i])} `).join('|')); out.push(w.map(x => '-'.repeat(x + 2)).join('+')); }
  D.forEach(r => { const L = r.map(v => v.split('\n')), h = Math.max(1, ...L.map(x => x.length)); for (let k = 0; k < h; k++) out.push(L.map((c, i) => { const more = k < c.length - 1, s = c[k] || '', last = i === L.length - 1; const p = pad(s, w[i], isRight(cols[i].ty)); return ' ' + (last && !more && !isRight(cols[i].ty) ? s : p) + (more ? '+' : last ? '' : ' '); }).join('|')); }); if (!o.tuples && o.footer !== false) out.push(foot); return out.join('\n') + '\n'; };
X.sql = { lex, Parser, parse: s => new Parser(s).stmt(), TNAME, cmpv, store, load, NUMK, INTK, TXTK, DTK, dstr, dms };

// ===================================================================== 8. PHP (sous-ensemble) et PDO
/* De quoi exécuter de petites pages : affichage, variables, tableaux, conditions, boucles, fonctions, require, PDO.
   Messages d'erreur de PHP 8.4. Une construction hors du sous-ensemble est annoncée comme telle, jamais ignorée. */
class PhpErr extends Error { constructor(m, line, file, o = {}) { super(m); Object.assign(this, { line, file, lvl: 'Fatal error' }, o); } }
class Throw { constructor(cls, msg, code, line, file, tr) { Object.assign(this, { cls, msg, code, line, file, tr }); } }
class PArr { constructor() { this.m = new Map(); this.n = 0; } push(v) { this.m.set(this.n++, v); return this; } set(k, v) { k = pkey(k); this.m.set(k, v); if (typeof k === 'number' && k >= this.n) this.n = k + 1; return this; } get(k) { return this.m.get(pkey(k)); } has(k) { return this.m.has(pkey(k)); } get size() { return this.m.size; } vals() { return [...this.m.values()]; } static of(a) { const r = new PArr(); a.forEach(v => r.push(v)); return r; } copy() { const r = new PArr(); r.m = new Map([...this.m].map(([k, v]) => [k, v instanceof PArr ? v.copy() : v])); r.n = this.n; return r; } }
const pkey = k => typeof k === 'string' && /^(0|-?[1-9]\d*)$/.test(k) ? +k : k === null ? '' : typeof k === 'boolean' ? +k : typeof k === 'number' ? Math.trunc(k) : k;
const PKW = new Set('echo print if elseif else endif foreach endforeach for endfor while endwhile as function return require require_once include include_once new try catch throw exit die true false null and or isset empty break continue switch case default array global static class use namespace fn match finally do unset const public private'.split(' '));
function phpLex(src, file, inside, line0) { // inside : lit directement du PHP (contenu d'une chaîne)
  const T = []; let i = 0, line = line0 || 1, php = !!inside; const P = (t, v, x) => T.push(Object.assign({ t, v, line }, x)), nl = s => { for (const c of s) if (c === '\n') line++; };
  const err = (m, l) => new PhpErr(m, l || line, file, { lvl: 'Parse error' });
  while (i < src.length) {
    if (!php) { const m = /<\?(php\b|=)/.exec(src.slice(i)); const e = m ? i + m.index : src.length; if (e > i) { P('html', src.slice(i, e)); nl(src.slice(i, e)); } if (!m) break; i = e + m[0].length; php = true; if (m[1] === '=') P('id', 'echo', { open: true }); continue; }
    const c = src[i], rest = src.slice(i);
    if (/\s/.test(c)) { if (c === '\n') line++; i++; continue; }
    if (rest.startsWith('?>')) { P('op', ';', { close: true }); i += 2; if (src[i] === '\n') { i++; line++; } php = false; continue; }
    if (rest.startsWith('//') || c === '#') { while (i < src.length && src[i] !== '\n' && !src.startsWith('?>', i)) i++; continue; }
    if (rest.startsWith('/*')) { const e = src.indexOf('*/', i + 2), x = e < 0 ? src.length : e + 2; nl(src.slice(i, x)); i = x; continue; }
    let m; if ((m = /^\$([A-Za-z_\u0080-\uffff][\w\u0080-\uffff]*)/.exec(rest))) { P('var', m[1]); i += m[0].length; continue; }
    if ((m = /^(\d+(\.\d+)?)/.exec(rest))) { P('num', +m[1], { raw: m[1], fl: !!m[2] }); i += m[0].length; continue; }
    if ((m = /^\\?[A-Za-z_\u0080-\uffff][\w\u0080-\uffff\\]*/.exec(rest))) { P('id', m[0].replace(/^\\/, '')); i += m[0].length; continue; }
    if (c === "'") { let s = '', j = i + 1; while (j < src.length && src[j] !== "'") { if (src[j] === '\\' && /['\\]/.test(src[j + 1] || '')) j++; s += src[j++]; } if (j >= src.length) throw err(`syntax error, unexpected single-quoted string "${src.slice(i + 1, i + 12)}"`); const l = line; P('str', s, { q: "'" }); T[T.length - 1].line = l; nl(src.slice(i, j)); i = j + 1; continue; }
    if (c === '"') { const l = line, parts = []; let s = '', j = i + 1; const flush = () => { if (s) parts.push(s); s = ''; };
      while (j < src.length && src[j] !== '"') {
        if (src[j] === '\\') { const x = src[j + 1]; s += { n: '\n', t: '\t', '"': '"', '\\': '\\', $: '$', r: '\r' }[x] || '\\' + x; j += 2; continue; }
        if (src[j] === '{' && src[j + 1] === '$') { let d = 1, k = j + 1; while (k < src.length && d) { if (src[k] === '{') d++; if (src[k] === '}') d--; k++; } flush(); parts.push(new PhpP(phpLex(src.slice(j + 1, k - 1), file, true, line), file).expr()); j = k; continue; }
        const v = /^\$([A-Za-z_]\w*)(?:\[(?:(-?\d+)|([A-Za-z_]\w*)|\$([A-Za-z_]\w*))\]|->([A-Za-z_]\w*))?/.exec(src.slice(j)); if (v) { flush(); let e = { k: 'var', n: v[1], line }; if (v[2] != null) e = { k: 'idx', a: e, i: { k: 'lit', v: +v[2] }, line }; else if (v[3]) e = { k: 'idx', a: e, i: { k: 'lit', v: v[3] }, line }; else if (v[4]) e = { k: 'idx', a: e, i: { k: 'var', n: v[4], line }, line }; else if (v[5]) e = { k: 'prop', a: e, n: v[5], line }; parts.push(e); j += v[0].length; if (!v[2] && !v[3] && !v[4] && !v[5] && /^\['/.test(src.slice(j))) throw err('syntax error, unexpected string content "", expecting "-" or identifier or variable or number', line); continue; }
        if (src[j] === '\n') line++; s += src[j++]; }
      if (j >= src.length) throw err('syntax error, unexpected end of file', line); flush(); T.push({ t: 'dq', v: parts, line: l, q: '"' }); i = j + 1; continue; }
    if ((m = /^<<<\s*(['"]?)(\w+)\1\n/.exec(rest))) { const e = new RegExp('^[ \\t]*' + m[2] + '\\b', 'm'), body = src.slice(i + m[0].length), z = e.exec(body); if (!z) throw err('syntax error, unexpected end of file'); const ind = /^[ \t]*/.exec(z[0])[0], txt2 = body.slice(0, z.index).replace(/\n$/, '').split('\n').map(x => x.startsWith(ind) ? x.slice(ind.length) : x).join('\n'); if (m[1] === "'") P('str', txt2, { q: "'" }); else { const sub = phpLex('"' + txt2.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"', file, true, line + 1)[0]; T.push(Object.assign(sub, { line })); } nl(src.slice(i, i + m[0].length + z.index)); i += m[0].length + z.index + z[0].length; continue; }
    const op = ['===', '!==', '<=>', '...', '??=', '==', '!=', '<=', '>=', '&&', '||', '??', '->', '=>', '.=', '+=', '-=', '*=', '++', '--', '::'].find(o => rest.startsWith(o)) || c; if (!'=!<>&|?-.+*/%()[]{};,:@'.includes(op[0])) throw err(`syntax error, unexpected character 0x${c.charCodeAt(0).toString(16).toUpperCase()}`); P('op', op); i += op.length;
  }
  T.push({ t: 'eof', line }); return T;
}
function PhpP(toks, file) { this.k = toks; this.i = 0; this.file = file; }
PhpP.prototype = {
  p(o = 0) { return this.k[Math.min(this.i + o, this.k.length - 1)]; },
  op(v, o = 0) { const t = this.p(o); return t.t === 'op' && t.v === v; }, kw(v, o = 0) { const t = this.p(o); return t.t === 'id' && t.v.toLowerCase() === v; },
  eat(v) { return this.op(v) ? this.k[this.i++] : null; }, eatk(v) { return this.kw(v) ? this.k[this.i++] : null; },
  bad(t = this.p(), exp) { const w = t.t === 'eof' ? 'end of file' : t.t === 'var' ? `variable "$${t.v}"` : t.t === 'num' ? `${t.fl ? 'floating-point number' : 'integer'} "${t.raw}"` : t.t === 'str' ? `single-quoted string "${t.v.slice(0, 30)}"` : t.t === 'dq' ? `double-quoted string "${t.v.map(x => typeof x === 'string' ? x : '…').join('').slice(0, 30)}"` : t.t === 'id' ? PKW.has(t.v.toLowerCase()) ? `token "${t.v}"` : `identifier "${t.v}"` : t.t === 'html' ? 'inline html' : `token "${t.close ? '?>' : t.v}"`; throw new PhpErr(`syntax error, unexpected ${w}${exp ? `, expecting ${exp}` : ''}`, t.line, this.file, { lvl: 'Parse error' }); },
  need(v) { return this.eat(v) || this.bad(this.p(), v === ';' ? null : `"${v}"`); },
  out(w, t = this.p()) { throw new PhpErr(`(simulation) ${w} n'est pas pris en charge par cet éditeur d'entraînement.`, t.line, this.file, { lvl: 'Limite', sim: true }); },
  prog() { const s = []; while (this.p().t !== 'eof') s.push(this.stmt()); return s; },
  until(...w) { const s = []; while (!w.some(x => this.kw(x))) { if (this.p().t === 'eof') this.bad(); s.push(this.stmt()); } return s; },
  body(...end) { if (this.eat(':')) { const s = this.until(...end); return { s, alt: true }; } return { s: [this.stmt()], alt: false }; },
  semi() { if (this.p().t === 'eof') this.bad(); this.need(';'); },
  stmt() {
    const t = this.p(), line = t.line; if (t.t === 'html') { this.i++; return { k: 'html', v: t.v }; } if (this.eat(';')) return { k: 'nop' }; if (this.eat('{')) { const s = []; while (!this.eat('}')) { if (this.p().t === 'eof') this.bad(); s.push(this.stmt()); } return { k: 'block', s }; }
    if (t.t === 'id') switch (t.v.toLowerCase()) {
      case 'echo': case 'print': { this.i++; const a = [this.expr()]; while (this.eat(',')) a.push(this.expr()); this.semi(); return { k: 'echo', a, line }; }
      case 'if': { this.i++; this.need('('); const c = this.expr(); this.need(')'); const br = [[c]]; let b = this.body('elseif', 'else', 'endif'), els = null; br[0].push(b.s); const alt = b.alt; for (;;) { const ei = this.kw('elseif') || (this.kw('else') && this.kw('if', 1) && !alt); if (ei) { this.i += this.kw('elseif') ? 1 : 2; this.need('('); const c2 = this.expr(); this.need(')'); b = this.body('elseif', 'else', 'endif'); br.push([c2, b.s]); continue; } if (this.eatk('else')) { els = this.body('endif').s; } break; } if (alt) { if (!this.eatk('endif')) this.bad(); this.semi(); } return { k: 'if', br, els, line }; }
      case 'foreach': { this.i++; this.need('('); const a = this.expr(); if (!this.eatk('as')) this.bad(this.p(), 'token "as"'); let v = this.p(), kv = null; if (v.t !== 'var') this.bad(); this.i++; if (this.eat('=>')) { kv = v.v; v = this.p(); if (v.t !== 'var') this.bad(); this.i++; } this.need(')'); const b = this.body('endforeach'); if (b.alt) { this.i++; this.semi(); } return { k: 'foreach', a, v: v.v, kv, s: b.s, line }; }
      case 'while': { this.i++; this.need('('); const c = this.expr(); this.need(')'); const b = this.body('endwhile'); if (b.alt) { this.i++; this.semi(); } return { k: 'while', c, s: b.s, line }; }
      case 'for': { this.i++; const L = e => { const a = []; while (!this.op(e)) { a.push(this.expr()); if (!this.eat(',')) break; } this.need(e); return a; }; this.need('('); const a = L(';'), c = L(';'), d = L(')'); const b = this.body('endfor'); if (b.alt) { this.i++; this.semi(); } return { k: 'for', a, c, d, s: b.s, line }; }
      case 'function': { if (this.p(1).t !== 'id') break; const n = this.p(1).v; this.i += 2; const ps = this.params(); this.need('{'); this.i--; return { k: 'func', n, ps, b: this.stmt(), line }; }
      case 'return': { this.i++; const v = this.op(';') ? null : this.expr(); this.semi(); return { k: 'return', v, line }; }
      case 'break': case 'continue': this.i++; this.semi(); return { k: t.v.toLowerCase() };
      case 'try': { this.i++; const b = this.stmt(), cs = []; while (this.eatk('catch')) { this.need('('); const ty = [this.p().v]; this.i++; while (this.eat('|')) { ty.push(this.p().v); this.i++; } let v = null; if (this.p().t === 'var') { v = this.p().v; this.i++; } this.need(')'); cs.push({ ty, v, b: this.stmt() }); } let fin = null; if (this.eatk('finally')) fin = this.stmt(); if (!cs.length && !fin) throw new PhpErr('Cannot use try without catch or finally', line, this.file); return { k: 'try', b, cs, fin }; }
      case 'throw': { this.i++; const v = this.expr(); this.semi(); return { k: 'throw', v, line }; }
      case 'switch': case 'class': case 'namespace': case 'do': case 'global': case 'static': return this.out(`« ${t.v} »`); case 'use': return this.out('« use »');
      case 'declare': { while (!this.op(';')) this.i++; this.i++; return { k: 'nop' }; }
    }
    const e = this.expr(); this.semi(); return { k: 'expr', e, line };
  },
  params() { this.need('('); const ps = []; while (!this.op(')')) { while (this.p().t === 'id' || this.op('?')) this.i++; const v = this.p(); if (v.t !== 'var') this.bad(); this.i++; ps.push({ n: v.v, d: this.eat('=') ? this.expr() : null }); if (!this.eat(',')) break; } this.need(')'); if (this.eat(':')) { this.eat('?'); this.i++; } return ps; },
  expr() { return this.asg(); },
  asg() { const a = this.tern(), t = this.p(); if (t.t === 'op' && ['=', '.=', '+=', '-=', '*=', '??='].includes(t.v)) { if (!['var', 'idx', 'prop'].includes(a.k)) this.bad(t); this.i++; return { k: 'asg', op: t.v, a, b: this.asg(), line: t.line }; } return a; },
  tern() { const c = this.coal(); if (this.eat('?')) { if (this.eat(':')) return { k: 'elvis', a: c, b: this.asg() }; const a = this.asg(); this.need(':'); return { k: 'tern', c, a, b: this.asg() }; } return c; },
  coal() { const a = this.bin(0); return this.eat('??') ? { k: 'coal', a, b: this.coal() } : a; },
  bin(l) { const LV = [['||'], ['&&'], ['==', '!=', '===', '!==', '<=>'], ['<', '>', '<=', '>='], ['.'], ['+', '-'], ['*', '/', '%']]; if (l >= LV.length) return this.un(); let a = this.bin(l + 1); for (;;) { const t = this.p(); if (t.t !== 'op' || !LV[l].includes(t.v)) return a; this.i++; a = { k: 'bin', op: t.v, a, b: this.bin(l + 1), line: t.line }; } },
  un() { const t = this.p(); if (this.eat('!')) return { k: 'not', a: this.un() }; if (this.eat('-')) return { k: 'neg', a: this.un() }; if (this.eat('+')) return this.un(); if (this.eat('@')) return this.un(); if (this.op('(') && this.p(1).t === 'id' && /^(int|integer|float|string|bool|array)$/i.test(this.p(1).v) && this.op(')', 2)) { this.i += 3; return { k: 'castp', ty: t && this.k[this.i - 2].v.toLowerCase(), a: this.un() }; } if (this.op('++') || this.op('--')) { this.i++; const a = this.un(); return { k: 'inc', a, d: t.v === '++' ? 1 : -1, pre: true, line: t.line }; } if (this.eatk('new')) { const c = this.p(); if (c.t !== 'id') this.bad(); this.i++; const args = this.op('(') ? this.args() : []; return this.post({ k: 'new', c: c.v, args, line: t.line }); } return this.post(this.prim()); },
  args() { this.need('('); const a = []; while (!this.op(')')) { if (this.p().t === 'id' && this.op(':', 1) && !this.op('::', 1)) this.i += 2; a.push(this.expr()); if (!this.eat(',')) break; } this.need(')'); return a; },
  arr(end) { const a = []; while (!this.op(end)) { let v = this.expr(), k = null; if (this.eat('=>')) { k = v; v = this.expr(); } a.push([k, v]); if (!this.eat(',')) break; } this.need(end); return { k: 'arr', a }; },
  post(a) { for (;;) { const t = this.p(); if (this.eat('[')) { if (this.eat(']')) { a = { k: 'idx', a, i: null, line: t.line }; continue; } const i = this.expr(); this.need(']'); a = { k: 'idx', a, i, line: t.line }; } else if (this.eat('->')) { const n = this.p(); if (n.t !== 'id') this.bad(); this.i++; a = this.op('(') ? { k: 'call', a, n: n.v, args: this.args(), line: n.line } : { k: 'prop', a, n: n.v, line: n.line }; } else if (this.op('++') || this.op('--')) { this.i++; a = { k: 'inc', a, d: t.v === '++' ? 1 : -1, line: t.line }; } else return a; } },
  prim() {
    const t = this.p(), line = t.line; if (t.t === 'var') { this.i++; return { k: 'var', n: t.v, line }; } if (t.t === 'num' || t.t === 'str') { this.i++; return { k: 'lit', v: t.v, fl: t.fl }; } if (t.t === 'dq') { this.i++; return { k: 'dq', p: t.v, line }; } if (this.eat('(')) { const e = this.expr(); this.need(')'); return e; } if (this.eat('[')) return this.arr(']');
    if (t.t === 'id') { const w = t.v.toLowerCase(); this.i++; if (w === 'true' || w === 'false') return { k: 'lit', v: w === 'true' }; if (w === 'null') return { k: 'lit', v: null }; if (w === 'array' && this.eat('(')) return this.arr(')'); if (/^(require|include)(_once)?$/.test(w)) return { k: 'req', a: this.expr(), w, line }; if (w === 'exit' || w === 'die') { const a = this.op('(') ? this.args() : []; return { k: 'exit', a: a[0], line }; } if (w === 'isset' || w === 'empty') return { k: w, a: this.args(), line };
      if (w === 'function' || w === 'fn') return this.out('la fonction anonyme', t); if (this.eat('::')) { const n = this.p(); if (n.t !== 'id') this.bad(); this.i++; return { k: 'cst', c: t.v, n: n.v, line }; } if (this.op('(')) return { k: 'fn', n: t.v, args: this.args(), line }; if (PKW.has(w)) { this.i--; this.bad(); } return { k: 'const', n: t.v, line }; }
    this.bad();
  },
};
const SQLSTATE = { 42601: 'Syntax error', 42703: 'Undefined column', '42P01': 'Undefined table', 42883: 'Undefined function', 42501: 'Insufficient privilege', 23505: 'Unique violation', 23503: 'Foreign key violation', 23502: 'Not null violation', 23514: 'Check violation', '22P02': 'Invalid text representation', 22001: 'String data, right truncated', 22003: 'Numeric value out of range', 22008: 'Datetime field overflow', 42804: 'Datatype mismatch', 42803: 'Grouping error', 42702: 'Ambiguous column', 22012: 'Division by zero', 21000: 'Cardinality violation' };
const phpStr = v => v == null || v === false ? '' : v === true ? '1' : v instanceof PArr ? 'Array' : typeof v === 'number' ? (Number.isInteger(v) ? String(v) : String(+v.toPrecision(14))) : String(v);
const truthy = v => v instanceof PArr ? v.size > 0 : !(v == null || v === false || v === 0 || v === '' || v === '0');
const pnum = v => typeof v === 'number' ? v : typeof v === 'boolean' ? +v : v == null ? 0 : typeof v === 'string' ? (m => m ? +m[0] : 0)(/^\s*[+-]?(\d+(\.\d*)?|\.\d+)/.exec(v)) : 0, isNumS = v => typeof v === 'number' || (typeof v === 'string' && /^\s*[+-]?(\d+(\.\d*)?|\.\d+)\s*$/.test(v));
const looseEq = (a, b) => a === b || (a instanceof PArr || b instanceof PArr ? false : typeof a === 'boolean' || typeof b === 'boolean' || a == null || b == null ? (a == null && typeof b === 'string') || (b == null && typeof a === 'string') ? phpStr(a) === phpStr(b) : truthy(a) === truthy(b) : isNumS(a) && isNumS(b) ? pnum(a) === pnum(b) : phpStr(a) === phpStr(b));
const phpCmp = (a, b) => isNumS(a) && isNumS(b) ? pnum(a) - pnum(b) : phpStr(a) < phpStr(b) ? -1 : phpStr(a) > phpStr(b) ? 1 : 0;
const ROOT = '/var/www/site/';
/* Exécute une page. ctx : { L, get, post, method } ; résultat : { html, status, errors, queries, headers } */
function phpRun(files, page, ctx) {
  const L = ctx.L, R = { html: '', status: 200, errors: [], queries: [], headers: {}, page }; let steps = 0; const fns = {}, vars = new Map(), toA = o => { const a = new PArr(); Object.entries(o || {}).forEach(([k, v]) => a.set(k, v)); return a; };
  vars.set('_GET', toA(ctx.get)); vars.set('_POST', toA(ctx.post)); vars.set('_SERVER', toA({ REQUEST_METHOD: ctx.method || 'GET', PHP_SELF: '/' + page, SERVER_NAME: 'visites.aurora-sport.fr' })); vars.set('_REQUEST', toA(Object.assign({}, ctx.get, ctx.post)));
  let file = page; const warn = (m, line, lvl = 'Warning') => { R.errors.push({ lvl, msg: m, file, line }); R.html += `<br />\n<b>${lvl}</b>:  ${esc(m)} in <b>${ROOT}${file}</b> on line <b>${line}</b><br />\n`; };
  const tick = line => { if (++steps > 150000) throw new PhpErr('Maximum execution time of 30 seconds exceeded', line, file); }, sig = {}, die = (cls, msg, line) => { throw new Throw(cls, msg, 0, line, file); };
  const pdoErr = (e, sql, line, tr) => { let m = `SQLSTATE[${e.code}]: ${SQLSTATE[e.code] || '<<Unknown error>>'}: 7 ${X.errText(sql, e)}`; if (e.param) m += `\nCONTEXT:  unnamed portal parameter $${e.param} = '...'`; const t = new Throw('PDOException', m, e.code, line, file, tr); t.sql = e; return t; };
  const query = (pdo, sql, params, line, tr, shown) => { const q = { file, line, sql: shown || sql, params: params && params.length ? params.map(phpStr) : null, role: pdo.S.role }; R.queries.push(q); const parts = X.split(sql + (/;\s*$/.test(sql) ? '' : ';')); let r; if (parts.stmts.length > 1 && !parts.rest.trim()) r = { err: new SqlErr('cannot insert multiple commands into a prepared statement') }; else r = X.run(pdo.S, sql, { params, via: 'php' }); if (r.err) { q.err = r.err.message; if (r.err.sim) throw new PhpErr(r.err.message, line, file, { lvl: 'Limite', sim: true }); throw pdoErr(r.err, sql, line, tr); } q.n = r.n; q.k = r.k; return { o: 'PDOStatement', cols: r.cols || [], rows: (r.rows || []).map(row => row.map((v, i) => v == null ? null : isN(v) ? nStr(v) : v.$ === 'iv' ? ivStr(v) : v)), at: 0, n: r.n || 0, sql }; };
  const rowOf = (st, r, mode) => { const a = new PArr(); if (mode !== 3) st.cols.forEach((c, i) => a.set(c.n, r[i])); if (mode === 3 || mode === 4) r.forEach((v, i) => a.set(i, v)); return a; };
  const modeOf = v => v == null ? null : v;
  const obj = {
    PDO: { query: (p, a, line) => Object.assign(query(p, phpStr(a[0]), null, line, `PDO->query('${phpStr(a[0]).replace(/\s+/g, ' ').slice(0, 15)}...')`), { mode: modeOf(a[1]) || p.mode }), exec: (p, a, line) => query(p, phpStr(a[0]), null, line, 'PDO->exec()').n, prepare: (p, a, line) => { const src = phpStr(a[0]), names = []; let out = '', i = 0, q = null, pos = 0; while (i < src.length) { const c = src[i]; if (q) { if (c === q) q = null; out += c; i++; continue; } if (c === "'" || c === '"') { q = c; out += c; i++; continue; } if (c === ':' && src[i + 1] === ':') { out += '::'; i += 2; continue; } const m = c === ':' && /^:(\w+)/.exec(src.slice(i)); if (m) { let k = names.indexOf(m[1]); if (k < 0) k = names.push(m[1]) - 1; out += '$' + (k + 1); i += m[0].length; continue; } if (c === '?') { names.push(pos++); out += '$' + names.length; i++; continue; } out += c; i++; } void line; return { o: 'PDOStatement', pdo: p, src, out, names, bound: new Map(), rows: [], cols: [], at: 0, n: 0, mode: p.mode }; }, lastInsertId: () => '0', setAttribute: (p, a) => { if (a[0] === 'ATTR_DEFAULT_FETCH_MODE') p.mode = a[1]; return true; }, beginTransaction: p => { X.run(p.S, 'BEGIN', { via: 'php' }); return true; }, commit: p => { X.run(p.S, 'COMMIT', { via: 'php' }); return true; }, rollBack: p => { X.run(p.S, 'ROLLBACK', { via: 'php' }); return true; }, quote: (p, a) => "'" + phpStr(a[0]).replace(/'/g, "''") + "'" },
    PDOStatement: { execute: (s, a, line) => { if (!s.out) die('Error', 'Call to a member function execute() on a finished statement', line); const v = new Map(s.bound); if (a[0] instanceof PArr) for (const [k, x] of a[0].m) { const n = typeof k === 'string' ? k.replace(/^:/, '') : k; if (!s.names.includes(n)) throw new Throw('PDOException', 'SQLSTATE[HY093]: Invalid parameter number: parameter was not defined', 'HY093', line, file, 'PDOStatement->execute(Array)'); v.set(n, x); } if (s.names.some(n => !v.has(n))) throw new Throw('PDOException', `SQLSTATE[08P01]: <<Unknown error>>: 7 ERROR:  bind message supplies ${v.size} parameters, but prepared statement "pdo_stmt_00000001" requires ${s.names.length}`, '08P01', line, file, 'PDOStatement->execute()'); const r = query(s.pdo, s.out, s.names.map(n => { const x = v.get(n); return x === true ? 't' : x === false ? '' : x == null ? null : phpStr(x); }), line, 'PDOStatement->execute(Array)', s.src); Object.assign(s, { rows: r.rows, cols: r.cols, n: r.n, at: 0, done: true }); return true; }, bindValue: (s, a) => { s.bound.set(typeof a[0] === 'string' ? a[0].replace(/^:/, '') : a[0] - 1, a[1]); return true; }, fetch: (s, a) => s.at < s.rows.length ? rowOf(s, s.rows[s.at++], modeOf(a[0]) || s.mode || 4) : false, fetchAll: (s, a) => { const r = s.rows.slice(s.at); s.at = s.rows.length; return PArr.of(a[0] === 7 ? r.map(x => x[0]) : r.map(x => rowOf(s, x, modeOf(a[0]) || s.mode || 4))); }, fetchColumn: (s, a) => s.at < s.rows.length ? (x => x === undefined ? null : x)(s.rows[s.at++][a[0] || 0]) : false, rowCount: s => s.n, setFetchMode: (s, a) => { s.mode = a[0]; return true; }, closeCursor: () => true, columnCount: s => s.cols.length },
    PDOException: { getMessage: e => e.t.msg, getCode: e => e.t.code, getLine: e => e.t.line },
  };
  const CST = { FETCH_ASSOC: 2, FETCH_NUM: 3, FETCH_BOTH: 4, FETCH_OBJ: 5, FETCH_COLUMN: 7, ATTR_ERRMODE: 'ATTR_ERRMODE', ERRMODE_EXCEPTION: 'ERRMODE_EXCEPTION', ERRMODE_SILENT: 'ERRMODE_SILENT', ATTR_DEFAULT_FETCH_MODE: 'ATTR_DEFAULT_FETCH_MODE', ATTR_EMULATE_PREPARES: 'ATTR_EMULATE_PREPARES', PARAM_INT: 1, PARAM_STR: 2 };
  const mkPDO = (a, line) => { const dsn = phpStr(a[0]), m = /^pgsql:(.*)$/.exec(dsn), kv = {}; const no = (msg, code = 7) => { throw new Throw('PDOException', msg, code, line, file, `PDO->__construct('${dsn.slice(0, 15)}...', '${phpStr(a[1])}', Object(SensitiveParameterValue))`); }; if (!m) no(/^\w+:/.test(dsn) ? 'could not find driver' : 'PDO::__construct(): Argument #1 ($dsn) must be a valid data source name', 0); m[1].split(/[; ]+/).forEach(x => { const [k, v] = x.split('='); if (k) kv[k.trim()] = (v || '').trim(); });
    const host = kv.host || '', user = phpStr(a[1]) || kv.user, pw = a[2] == null ? kv.password || '' : phpStr(a[2]), db = kv.dbname || user, port = kv.port || '5432', at = `SQLSTATE[08006] [7] connection to server at "${host}" (${host === 'localhost' ? '127.0.0.1' : '10.20.10.40'}), port ${port} failed: `; if (!['srv-bdd', 'srv-bdd.aurora.local', '10.20.10.40'].includes(host)) no(host === 'localhost' || host === '127.0.0.1' ? at + 'Connection refused\n\tIs the server running on that host and accepting TCP/IP connections?' : `SQLSTATE[08006] [7] could not translate host name "${host}" to address: Name or service not known`); if (port !== '5432') no(at + 'Connection refused\n\tIs the server running on that host and accepting TCP/IP connections?'); const r = L.db.roles[user]; if (!r || r.pw == null || r.pw !== pw) no(at + `FATAL:  password authentication failed for user "${user}"`); if (!r.login) no(at + `FATAL:  role "${user}" is not permitted to log in`); if (db !== 'aurora') no(at + `FATAL:  database "${db}" does not exist`); R.role = user; const p = { o: 'PDO', S: X.sess(L, user), mode: 4 }; if (a[3] instanceof PArr && a[3].has('ATTR_DEFAULT_FETCH_MODE')) p.mode = a[3].get('ATTR_DEFAULT_FETCH_MODE'); return p; };
  const dfmt = (f, t) => { const d = new Date(t), D = d.getUTCDay(); const M = { d: p2(d.getUTCDate()), j: d.getUTCDate(), m: p2(d.getUTCMonth() + 1), n: d.getUTCMonth() + 1, Y: d.getUTCFullYear(), y: String(d.getUTCFullYear()).slice(2), H: p2(d.getUTCHours()), G: d.getUTCHours(), i: p2(d.getUTCMinutes()), s: p2(d.getUTCSeconds()), N: D || 7, w: D, l: DAYN[D], D: DAYN[D].slice(0, 3), F: MONN[d.getUTCMonth()], M: MONN[d.getUTCMonth()].slice(0, 3) }; return f.replace(/\\(.)|([a-zA-Z])/g, (m, q, c) => q || (c in M ? M[c] : c)); };
  const F = {
    htmlspecialchars: (a, l) => { if (a[0] == null) warn('htmlspecialchars(): Passing null to parameter #1 ($string) of type string is deprecated', l, 'Deprecated'); return phpStr(a[0]).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;'); },
    count: (a, l) => a[0] instanceof PArr ? a[0].size : die('TypeError', `count(): Argument #1 ($value) must be of type Countable|array, ${a[0] == null ? 'null' : typeof a[0] === 'object' ? a[0].o : typeof a[0] === 'string' ? 'string' : 'int'} given`, l), number_format: a => { const d = a[1] || 0, dp = a[2] == null ? '.' : a[2], th = a[3] == null ? ',' : a[3], s = nStr(nScale(nParse(phpStr(a[0] || 0)) || N(0n, 0), d)).split('.'); return s[0].replace(/\B(?=(\d{3})+$)/g, th) + (d ? dp + s[1] : ''); },
    strlen: a => unescape(encodeURIComponent(phpStr(a[0]))).length, mb_strlen: a => [...phpStr(a[0])].length, trim: a => phpStr(a[0]).trim(), strtoupper: a => phpStr(a[0]).replace(/[a-z]/g, c => c.toUpperCase()), strtolower: a => phpStr(a[0]).replace(/[A-Z]/g, c => c.toLowerCase()), mb_strtoupper: a => phpStr(a[0]).toUpperCase(), mb_strtolower: a => phpStr(a[0]).toLowerCase(), ucfirst: a => phpStr(a[0]).replace(/^[a-z]/, c => c.toUpperCase()), substr: a => phpStr(a[0]).slice(a[1], a[2] == null ? undefined : a[2] < 0 ? a[2] : a[1] < 0 ? undefined : a[1] + a[2]), str_replace: a => phpStr(a[2]).split(phpStr(a[0])).join(phpStr(a[1])), str_contains: a => phpStr(a[0]).includes(phpStr(a[1])), nl2br: a => phpStr(a[0]).replace(/\n/g, '<br />\n'), strip_tags: a => phpStr(a[0]).replace(/<[^>]*>/g, ''),
    intval: a => Math.trunc(pnum(a[0])), floatval: a => pnum(a[0]), round: a => { const k = 10 ** (a[1] || 0); return Math.round(pnum(a[0]) * k) / k; }, max: a => (a[0] instanceof PArr ? a[0].vals() : a).reduce((x, y) => phpCmp(y, x) > 0 ? y : x), min: a => (a[0] instanceof PArr ? a[0].vals() : a).reduce((x, y) => phpCmp(y, x) < 0 ? y : x), abs: a => Math.abs(pnum(a[0])), is_numeric: a => isNumS(a[0]), is_string: a => typeof a[0] === 'string', is_array: a => a[0] instanceof PArr, ctype_digit: a => typeof a[0] === 'string' && /^\d+$/.test(a[0]), in_array: a => a[1].vals().some(x => looseEq(x, a[0])), implode: a => a[1].vals().map(phpStr).join(phpStr(a[0])), array_sum: a => a[0].vals().reduce((x, y) => x + pnum(y), 0), array_keys: a => PArr.of([...a[0].m.keys()]),
    date: a => dfmt(phpStr(a[0]), a[1] == null ? L.now + 3600000 : a[1] * 1000), strtotime: a => { try { CLOCK = L.now + 3600000; return Math.round(dms(parseLit(phpStr(a[0]).replace(/^\+?(\d+) days?$/, 'today'), { k: 'ts' })) / 1000); } catch (e) { return false; } }, time: () => Math.round(L.now / 1000) + 3600, header: a => { const m = /^([\w-]+):\s*(.*)$/.exec(phpStr(a[0])); if (m) { R.headers[m[1].toLowerCase()] = m[2]; if (/^location$/i.test(m[1]) && R.status === 200) R.status = 302; } return null; }, http_response_code: a => { R.status = a[0]; return true; }, filter_var: a => /EMAIL/.test(a[1]) ? (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(phpStr(a[0])) ? a[0] : false) : /INT/.test(a[1]) ? (/^\s*-?\d+\s*$/.test(phpStr(a[0])) ? +a[0] : false) : a[0], error_log: a => { R.errors.push({ lvl: 'error_log', msg: phpStr(a[0]), file, line: 0, log: true }); return true; }, var_dump: a => { R.html += '<pre>' + esc(dump(a[0], 0)) + '</pre>'; return null; }, print_r: a => { R.html += esc(dump(a[0], 0)); return true; }, urlencode: a => encodeURIComponent(phpStr(a[0])).replace(/%20/g, '+'), pg_escape_string: a => phpStr(a[a.length - 1]).replace(/'/g, "''"), addslashes: a => phpStr(a[0]).replace(/['"\\]/g, '\\$&'), ini_set: () => false, error_reporting: () => 32767, session_start: () => true,
  };
  const dump = (v, d) => { const p = '  '.repeat(d); return v instanceof PArr ? `${p}array(${v.size}) {\n${[...v.m].map(([k, x]) => `${p}  [${typeof k === 'number' ? k : `"${k}"`}]=>\n${dump(x, d + 1)}`).join('')}${p}}\n` : `${p}${v == null ? 'NULL' : typeof v === 'boolean' ? `bool(${v})` : typeof v === 'number' ? `${Number.isInteger(v) ? 'int' : 'float'}(${v})` : typeof v === 'string' ? `string(${unescape(encodeURIComponent(v)).length}) "${v}"` : `object(${v.o})`}\n`; };
  const run = (list, V) => { for (const s of list) { const r = st(s, V); if (r) return r; } return null; };
  const str = (v, line) => { if (v instanceof PArr) warn('Array to string conversion', line); else if (v && typeof v === 'object') die('Error', `Object of class ${v.o} could not be converted to string`, line); return phpStr(v); };
  function st(s, V) {
    tick(s.line); switch (s.k) {
      case 'html': R.html += s.v; return null; case 'nop': return null; case 'block': return run(s.s, V); case 'echo': s.a.forEach(a => { const v = ev(a, V); R.html += str(v, s.line); }); return null; case 'expr': ev(s.e, V); return null;
      case 'if': for (const [c, b] of s.br) if (truthy(ev(c, V))) return run(b, V); return s.els ? run(s.els, V) : null;
      case 'foreach': { let a = ev(s.a, V); if (a && a.o === 'PDOStatement') { const S0 = a, it = []; let r; while ((r = obj.PDOStatement.fetch(S0, [])) !== false) it.push(r); a = PArr.of(it); } if (!(a instanceof PArr)) { warn(`foreach() argument must be of type array|object, ${a == null ? 'null' : typeof a === 'string' ? 'string' : typeof a === 'boolean' ? String(a) : 'int'} given`, s.line); return null; } for (const [k, v] of [...a.m]) { tick(s.line); V.set(s.v, v instanceof PArr ? v.copy() : v); if (s.kv) V.set(s.kv, k); const r = run(s.s, V); if (r) { if (r.k === 'break') break; if (r.k === 'continue') continue; return r; } } return null; }
      case 'while': while (truthy(ev(s.c, V))) { tick(s.line); const r = run(s.s, V); if (r) { if (r.k === 'break') break; if (r.k === 'continue') continue; return r; } } return null;
      case 'for': for (s.a.forEach(x => ev(x, V)); !s.c.length || truthy(s.c.map(x => ev(x, V)).pop()); s.d.forEach(x => ev(x, V))) { tick(s.line); const r = run(s.s, V); if (r) { if (r.k === 'break') break; if (r.k === 'continue') continue; return r; } } return null;
      case 'func': fns[s.n.toLowerCase()] = Object.assign({ file }, s); return null; case 'return': return { k: 'return', v: s.v ? ev(s.v, V) : null }; case 'break': case 'continue': return s;
      case 'try': { try { return st(s.b, V); } catch (e) { if (!(e instanceof Throw)) throw e; const c = s.cs.find(x => x.ty.some(t => t === e.cls || t === 'Throwable' || (t === 'Exception' && !/Error$/.test(e.cls)) || (t === 'Error' && /Error$/.test(e.cls)) || (t === 'RuntimeException' && e.cls === 'PDOException'))); if (!c) throw e; if (c.v) V.set(c.v, { o: 'PDOException', cls: e.cls, t: e }); return st(c.b, V); } finally { if (s.fin) st(s.fin, V); } }
      case 'throw': { const v = ev(s.v, V); if (v && v.t) throw v.t; return null; }
    } return null; }
  const callU = (f, args, line) => { const V = new Map(); if (args.length < f.ps.filter(p => !p.d).length) die('ArgumentCountError', `Too few arguments to function ${f.n}(), ${args.length} passed in ${ROOT}${file} on line ${line} and ${f.ps.every(p => !p.d) ? 'exactly' : 'at least'} ${f.ps.filter(p => !p.d).length} expected`, f.line); f.ps.forEach((p, i) => V.set(p.n, i < args.length ? args[i] : p.d ? ev(p.d, V) : null)); if ((phpRun.depth = (phpRun.depth || 0) + 1) > 200) throw new PhpErr('Allowed memory size of 134217728 bytes exhausted', line, file); const f0 = file; file = f.file; try { const r = st(f.b, V); return r && r.k === 'return' ? r.v : null; } finally { phpRun.depth--; file = f0; } };
  const peekv = (e, V) => { switch (e.k) { case 'var': return V.has(e.n) ? V.get(e.n) : /^_/.test(e.n) && vars.has(e.n) ? vars.get(e.n) : null; case 'idx': { const a = peekv(e.a, V); if (typeof a === 'string') { const c = [...a][pnum(ev(e.i, V))]; return c === undefined ? null : c; } return a instanceof PArr && e.i ? (x => x === undefined ? null : x)(a.get(ev(e.i, V))) : null; } } return ev(e, V); };
  const setv = (e, v, V) => { if (v instanceof PArr) v = v.copy(); if (e.k === 'var') { V.set(e.n, v); return; } if (e.k === 'idx') { let a = peekv(e.a, V); if (!(a instanceof PArr)) { a = new PArr(); setv(e.a, a, V); a = peekv(e.a, V); } if (e.i) a.set(ev(e.i, V), v); else a.push(v); return; } die('Error', 'Cannot assign to this expression', e.line); };
  function ev(e, V) {
    switch (e.k) {
      case 'lit': return e.v; case 'dq': return e.p.map(p => typeof p === 'string' ? p : str(ev(p, V), e.line)).join('');
      case 'var': if (V.has(e.n)) return V.get(e.n); if (/^_/.test(e.n) && vars.has(e.n)) return vars.get(e.n); warn(`Undefined variable $${e.n}`, e.line); return null;
      case 'arr': { const a = new PArr(); e.a.forEach(([k, v]) => k ? a.set(ev(k, V), ev(v, V)) : a.push(ev(v, V))); return a; }
      case 'idx': { if (!e.i) die('Error', 'Cannot use [] for reading', e.line); const a = ev(e.a, V), i = ev(e.i, V); if (a instanceof PArr) { if (a.has(i)) return a.get(i); warn(`Undefined array key ${typeof pkey(i) === 'number' ? i : `"${i}"`}`, e.line); return null; } if (typeof a === 'string') { if (!isNumS(i)) die('TypeError', `Cannot access offset of type string on string`, e.line); const c = [...a][pnum(i)]; if (c === undefined) { warn(`Uninitialized string offset ${i}`, e.line); return ''; } return c; } if (a && a.o) die('Error', `Cannot use object of type ${a.o} as array`, e.line); warn(`Trying to access array offset on ${a == null ? 'null' : a === false ? 'false' : a === true ? 'true' : 'int'}`, e.line); return null; }
      case 'prop': { const a = ev(e.a, V); if (a && a.o) return null; warn(`Attempt to read property "${e.n}" on ${a == null ? 'null' : a instanceof PArr ? 'array' : typeof a === 'string' ? 'string' : 'int'}`, e.line); return null; }
      case 'asg': { let v; if (e.op === '=') v = ev(e.b, V); else if (e.op === '??=') { const c = peekv(e.a, V); if (c != null) return c; v = ev(e.b, V); } else { const a = ev(e.a, V), b = ev(e.b, V); v = e.op === '.=' ? str(a, e.line) + str(b, e.line) : ar(e.op[0], a, b, e.line); } setv(e.a, v, V); return v; }
      case 'inc': { const a = ev(e.a, V), v = a == null ? e.d : pnum(a) + e.d; setv(e.a, v, V); return e.pre ? v : a; }
      case 'not': return !truthy(ev(e.a, V)); case 'neg': return -pnum(ev(e.a, V)); case 'tern': return truthy(ev(e.c, V)) ? ev(e.a, V) : ev(e.b, V); case 'elvis': { const a = ev(e.a, V); return truthy(a) ? a : ev(e.b, V); } case 'coal': { const a = peekv(e.a, V); return a == null ? ev(e.b, V) : a; } case 'isset': return e.a.every(x => peekv(x, V) != null); case 'empty': return !truthy(peekv(e.a[0], V));
      case 'castp': { const a = ev(e.a, V); return /^int/.test(e.ty) ? Math.trunc(pnum(a)) : e.ty === 'float' ? pnum(a) : e.ty === 'string' ? phpStr(a) : e.ty === 'bool' ? truthy(a) : a instanceof PArr ? a : a == null ? new PArr() : PArr.of([a]); }
      case 'bin': { if (e.op === '&&') return truthy(ev(e.a, V)) && truthy(ev(e.b, V)); if (e.op === '||') return truthy(ev(e.a, V)) || truthy(ev(e.b, V)); const a = ev(e.a, V), b = ev(e.b, V); switch (e.op) { case '.': return str(a, e.line) + str(b, e.line); case '==': return looseEq(a, b); case '!=': return !looseEq(a, b); case '===': return a === b; case '!==': return a !== b; case '<': return phpCmp(a, b) < 0; case '>': return phpCmp(a, b) > 0; case '<=': return phpCmp(a, b) <= 0; case '>=': return phpCmp(a, b) >= 0; case '<=>': return Math.sign(phpCmp(a, b)); } return ar(e.op, a, b, e.line); }
      case 'const': if (/^(FILTER_|ENT_|E_|PHP_EOL)/.test(e.n)) return e.n === 'PHP_EOL' ? '\n' : e.n; return die('Error', `Undefined constant "${e.n}"`, e.line); case 'cst': if (e.c === 'PDO' && has(CST, e.n)) return CST[e.n]; return die('Error', e.c === 'PDO' ? `Undefined constant PDO::${e.n}` : `Class "${e.c}" not found`, e.line);
      case 'req': { const f = phpStr(ev(e.a, V)).replace(/^(\.\/|\/var\/www\/site\/|__DIR__)/, '').replace(/^\//, ''); if (files[f] == null) { warn(`${e.w}(${f}): Failed to open stream: No such file or directory`, e.line); if (/^require/.test(e.w)) throw new PhpErr(`Uncaught Error: Failed opening required '${f}' (include_path='.:/usr/share/php')`.replace('Uncaught Error: ', ''), e.line, file); return false; } const f0 = file; file = f; try { const P0 = new PhpP(phpLex(files[f], f), f).prog(); hoist(P0); const r = run(P0, V); return r && r.k === 'return' ? r.v : 1; } finally { file = f0; } }
      case 'exit': { if (e.a) { const v = ev(e.a, V); if (typeof v === 'string') R.html += v; } throw sig; }
      case 'new': { if (e.c === 'PDO') return mkPDO(e.args.map(a => ev(a, V)), e.line); if (/^(PDOException|Exception|RuntimeException)$/.test(e.c)) return { o: 'PDOException', cls: e.c, t: new Throw(e.c, phpStr(e.args[0] ? ev(e.args[0], V) : ''), 0, e.line, file) }; return die('Error', `Class "${e.c}" not found`, e.line); }
      case 'call': { const a = ev(e.a, V), args = e.args.map(x => ev(x, V)); if (!a || !a.o) die('Error', `Call to a member function ${e.n}() on ${a == null ? 'null' : a === false ? 'false' : a === true ? 'true' : a instanceof PArr ? 'array' : typeof a === 'string' ? 'string' : 'int'}`, e.line); const C = obj[a.o], n = Object.keys(C).find(x => x.toLowerCase() === e.n.toLowerCase()); if (!n) die('Error', `Call to undefined method ${a.o}::${e.n}()`, e.line); return C[n](a, args, e.line); }
      case 'fn': { const n = e.n.toLowerCase(), args = e.args.map(x => ev(x, V)); if (fns[n]) return callU(fns[n], args, e.line); if (has(F, n)) return F[n](args, e.line); return die('Error', `Call to undefined function ${e.n}()`, e.line); }
    } return null; }
  const ar = (op, a, b, line) => { if (a instanceof PArr || b instanceof PArr) die('TypeError', `Unsupported operand types: ${a instanceof PArr ? 'array' : 'string'} ${op} ${b instanceof PArr ? 'array' : 'int'}`, line); [a, b].forEach(x => { if (typeof x === 'string' && !isNumS(x)) { if (/^\s*[+-]?\d/.test(x)) warn('A non-numeric value encountered', line); else die('TypeError', `Unsupported operand types: string ${op} ${typeof b === 'number' ? 'int' : 'string'}`, line); } }); const x = pnum(a), y = pnum(b); if ((op === '/' || op === '%') && !y) die('DivisionByZeroError', op === '/' ? 'Division by zero' : 'Modulo by zero', line); return op === '+' ? x + y : op === '-' ? x - y : op === '*' ? +(x * y).toPrecision(15) : op === '/' ? x / y : Math.trunc(x) % Math.trunc(y); };
  const hoist = P0 => P0.forEach(s => { if (s.k === 'func') fns[s.n.toLowerCase()] = Object.assign({ file }, s); });
  if (files[page] == null) { R.status = 404; R.html = `<!DOCTYPE html><html><head><title>404 Not Found</title></head><body><h1>Not Found</h1><p>The requested URL was not found on this server.</p><hr><address>Apache/2.4.65 (Debian) Server at visites.aurora-sport.fr Port 443</address></body></html>`; return R; }
  try { const P0 = new PhpP(phpLex(files[page], page), page).prog(); hoist(P0); run(P0, vars); } catch (e) {
    if (e === sig) { /* exit : la page s'arrête normalement */ } else if (e instanceof Throw) { R.fatal = true; const m = `Uncaught ${e.cls}: ${e.msg} in ${ROOT}${e.file}:${e.line}\nStack trace:\n#0 ${e.tr ? `${ROOT}${e.file}(${e.line}): ${e.tr}\n#1 ` : ''}{main}\n  thrown`; R.errors.push({ lvl: 'Fatal error', msg: m, short: `${e.cls} : ${e.msg.split('\n')[0]}`, file: e.file, line: e.line, sql: e.sql }); R.html += `<br />\n<b>Fatal error</b>:  ${esc(m)} in <b>${ROOT}${e.file}</b> on line <b>${e.line}</b><br />\n`; R.status = 500; }
    else if (e instanceof PhpErr) { R.fatal = true; R.errors.push({ lvl: e.lvl, msg: e.message, file: e.file, line: e.line, sim: e.sim }); if (e.lvl === 'Parse error') R.html = ''; R.html += `<br />\n<b>${e.lvl}</b>:  ${esc(e.message)} in <b>${ROOT}${e.file}</b> on line <b>${e.line}</b><br />\n`; R.status = 500; }
    else { if (typeof console !== 'undefined') console.error(e); R.fatal = true; R.errors.push({ lvl: 'Limite', msg: '(simulation) erreur interne : ' + e.message, file, line: 0, sim: true }); R.status = 500; } }
  return R;
}
/* Aide en français pour une erreur PHP ou SQL affichée dans l'éditeur. */
X.phpHelp = e => { const m = e.msg || ''; const S = [[/Undefined variable \$(\w+)/, x => `La variable $${x[1]} n'a jamais reçu de valeur. Faute de frappe, ou ligne placée trop tôt ?`], [/Undefined array key "?([\w-]+)"?/, x => `La ligne reçue ne contient pas « ${x[1]} ». Compare ce nom avec les colonnes demandées dans SELECT.`], [/unexpected .*expecting|syntax error/, () => /SQLSTATE/.test(m) ? 'PostgreSQL n\'a pas compris la requête. Lis-la dans l\'onglet Requêtes SQL : c\'est elle qu\'il a reçue.' : 'La ponctuation PHP ne tombe pas juste : un point-virgule, un guillemet ou une parenthèse manque, souvent à la ligne d\'avant.'], [/permission denied for table (\w+)/, x => `Le compte du site n'a pas le droit demandé sur la table ${x[1]}. Cela se règle dans la base, avec GRANT, pas dans la page.`], [/password authentication failed/, () => 'Le compte ou le mot de passe écrits dans config.php ne sont pas ceux de la base.'], [/column "?([\w.]+)"? does not exist/, x => `La table n'a pas de colonne « ${x[1]} ». Vérifie son nom, ou les apostrophes autour d'un texte.`], [/relation "(\w+)" does not exist/, x => `La table « ${x[1]} » n'existe pas. Vérifie son nom avec \\dt.`], [/Undefined constant "(\w+)"/, x => `« ${x[1]} » est écrit sans $ ni guillemets : PHP cherche une constante.`], [/undefined function (\w+)/, x => `La fonction ${x[1]} n'existe pas : faute de frappe ?`], [/member function (\w+)\(\) on/, x => `${x[1]}() est appelé sur quelque chose qui n'est pas un objet PDO. Regarde ce qui se trouve avant la flèche.`], [/invalid input syntax for type (\w+)/, x => `La base attendait une valeur de type ${x[1]} et a reçu autre chose.`], [/violates check constraint/, () => 'La base a refusé une valeur interdite par une règle CHECK. C\'est elle qui protège les données.'], [/duplicate key/, () => 'Cette valeur existe déjà et doit rester unique.'], [/bind message supplies|parameter was not defined/, () => 'Les noms du tableau donné à execute() doivent correspondre aux « :nom » de la requête.'], [/Failed to open stream|Failed opening/, () => 'Le fichier demandé par require n\'existe pas sous ce nom.'], [/cannot insert multiple commands/, () => 'Une requête préparée ou envoyée par PDO ne contient qu\'une instruction.']]; for (const [re, f] of S) { const x = re.exec(m); if (x) return f(x); } return e.sim ? 'Reste sur les tournures vues dans le cours.' : 'Lis la ligne indiquée et celle d\'avant.'; };

// ===================================================================== 9. site : exécution d'une page, aperçu
const parseUrl = u => { const [p, q] = String(u).replace(/^https?:\/\/[^/]+/, '').split('?'), dec = s => { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch (e) { return s; } }, get = {}; (q || '').split('&').filter(Boolean).forEach(x => { const i = x.indexOf('='); get[dec(i < 0 ? x : x.slice(0, i))] = i < 0 ? '' : dec(x.slice(i + 1)); }); return { path: p.replace(/^\.?\//, '') || 'index.php', get }; };
const toUrl = (p, get) => p + (get && Object.keys(get).length ? '?' + Object.entries(get).map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v).replace(/%20/g, '+')).join('&') : '');
/* Demande une page au serveur web. req : { url, post } ; suit une redirection. */
X.request = (L, files, req, hop = 0) => { const u = parseUrl(req.url), r = /\.php$/.test(u.path) || files[u.path] == null ? phpRun(files, u.path, { L, get: u.get, post: req.post, method: req.post ? 'POST' : 'GET' }) : { html: files[u.path], status: 200, errors: [], queries: [], headers: {} }; r.url = toUrl(u.path, u.get); r.method = req.post ? 'POST' : 'GET'; if (r.headers.location && !r.fatal && hop < 3) { const n = X.request(L, files, { url: r.headers.location }, hop + 1); n.queries = r.queries.concat(n.queries); n.errors = r.errors.concat(n.errors); return n; } r.doc = null; return r; };
/* Essai sans conséquence : la page tourne sur une copie de la base. */
X.probe = (L, files, url, post, prep) => { const L2 = { now: L.now, db: clone(L.db), ev: [] }; if (prep) { const S = X.sess(L2, 'postgres'); [].concat(prep).forEach(q => X.run(S, q, { via: 'test' })); } const r = X.request(L2, files, { url, post }); r.L = L2; r.dom = X.html.parse(r.html); r.text = norm(X.html.flat(X.html.body(r.dom))); return r; };
X.site = { parseUrl, toUrl, langOf: f => /\.php$/.test(f) ? 'php' : /\.css$/.test(f) ? 'css' : /\.html?$/.test(f) ? 'html' : /\.sql$/.test(f) ? 'sql' : 'txt' };
/* Document de l'iframe : aucun réseau, aucun script de la page (seul celui de l'aperçu a la bonne clé), liens et formulaires renvoyés au simulateur. */
X.preview = (files, r, online) => {
  const key = 'a' + Math.random().toString(36).slice(2, 12); if (online && r.fatal) return `<!DOCTYPE html><html lang="fr"><meta charset="utf-8"><body style="font:16px system-ui,sans-serif;color:#3c4043;background:#fff;padding:60px 32px"><h1 style="font-size:24px;font-weight:500">Cette page ne fonctionne pas</h1><p><b>visites.aurora-sport.fr</b> ne peut pas traiter cette demande pour le moment.</p><p style="color:#5f6368">HTTP ERROR 500</p></body></html>`;
  let src = r.html || ''; src = src.replace(/<link\b[^>]*>/gi, m => { const h = /href\s*=\s*["']?([^"'\s>]+)/i.exec(m); return /stylesheet/i.test(m) && h && files[h[1]] != null ? `<style>${files[h[1]].replace(/<\/style/gi, '')}</style>` : ''; }).replace(/(<img\b[^>]*?\ssrc\s*=\s*)(["']?)([^"'\s>]+)\2/gi, '$1"data:,"');
  if (online && r.errors.length) src = src.replace(/<br \/>\n<b>(Warning|Deprecated)<\/b>:[\s\S]*?<br \/>\n/g, '');
  const head = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'nonce-${key}'"><script nonce="${key}">(function(){var P=function(o){o.bq=1;parent.postMessage(o,'*')};document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href]');if(a){e.preventDefault();P({t:'nav',h:a.getAttribute('href')})}});document.addEventListener('submit',function(e){e.preventDefault();var f=e.target,d=[];new FormData(f).forEach(function(v,k){d.push([k,String(v)])});P({t:'form',m:(f.getAttribute('method')||'get').toLowerCase(),h:f.getAttribute('action')||'',d:d})});})()</script>`;
  return /<head[^>]*>/i.test(src) ? src.replace(/<head[^>]*>/i, m => m + head) : /<!doctype[^>]*>/i.test(src) ? src.replace(/<!doctype[^>]*>/i, m => m + head) : head + src;
};
/* Erreurs de syntaxe d'un fichier, sans l'exécuter. */
X.lint = (f, src) => { if (/\.php$/.test(f)) { try { new PhpP(phpLex(src, f), f).prog(); } catch (e) { if (e instanceof PhpErr) return [{ lvl: e.lvl, msg: e.message, file: f, line: e.line, sim: e.sim }]; throw e; } } return []; };

// ===================================================================== 10. la base d'Aurora, état d'une mission, sauvegarde
const NOW = Date.UTC(2027, 0, 11, 8, 30); // lundi 11 janvier 2027, 9 h 30 à Paris
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
X.NOW = NOW; X.fdate = t => { const d = new Date(t); return `${d.getUTCDate() === 1 ? '1er' : d.getUTCDate()} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
X.HOME = '/home/alternant';
/* Les tables, écrites comme un administrateur les aurait créées. Personnes, adresses et ventes sont fictives. */
X.DDL = `CREATE TABLE rencontre (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, adversaire text NOT NULL, jour date NOT NULL, prix numeric(6,2) NOT NULL CHECK (prix >= 0), places integer NOT NULL CHECK (places >= 0));
CREATE TABLE categorie (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, nom text NOT NULL UNIQUE);
CREATE TABLE article (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, nom text NOT NULL, categorie_id integer NOT NULL REFERENCES categorie(id), prix numeric(6,2) NOT NULL CHECK (prix >= 0), stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0));
CREATE TABLE client (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, prenom text NOT NULL, nom text NOT NULL, email text NOT NULL UNIQUE, ville text, inscrit_le date NOT NULL DEFAULT current_date, newsletter boolean NOT NULL DEFAULT false);
CREATE TABLE commande (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, client_id integer NOT NULL REFERENCES client(id), passee_le date NOT NULL DEFAULT current_date, expediee_le date);
CREATE TABLE ligne (commande_id integer NOT NULL REFERENCES commande(id) ON DELETE CASCADE, article_id integer NOT NULL REFERENCES article(id), quantite integer NOT NULL CHECK (quantite > 0), prix_unitaire numeric(6,2) NOT NULL, PRIMARY KEY (commande_id, article_id));`;
const DATA = {
  rencontre: "Lyon|2026-12-12|16.00|0;Nantes|2027-01-09|18.00|12;Rennes|2027-01-23|18.00|420;Brest|2027-02-06|21.00|1150;Metz|2027-02-20|19.00|0;Lille|2027-03-06|24.00|2300;Nice|2027-03-20|21.00|2650",
  categorie: 'Maillots;Textile;Accessoires;Souvenirs;Enfants',
  article: 'Maillot domicile 2026|1|79.90|34;Maillot extérieur 2026|1|79.90|8;Maillot gardien 2026|1|84.90|0;Sweat à capuche vert|2|49.90|21;T-shirt tribune nord|2|19.90|60;Veste coupe-vent|2|64.90|5;Écharpe tricotée|3|17.90|112;Bonnet à pompon|3|14.90|9;Gourde inox|3|12.50|47;Drapeau de tribune|3|9.90|0;Mug du club|4|8.50|73;Porte-clés du stade|4|4.90|240;Affiche de la saison|4|6.00|18',
  client: 'Nadia|Benali|nadia.benali|Paris|2025-09-03|t;Marc|Delorme|marc.delorme|Montreuil|2025-10-18|f;Samir|Haddad|samir.haddad|Paris|2025-11-02|t;Julie|Moreau|julie.moreau|Créteil|2025-11-20|t;Paul|Lefèvre|paul.lefevre|Paris|2026-01-14|f;Chloé|Martin|chloe.martin|Vincennes|2026-03-08|t;Hélène|Dubois|helene.dubois|Paris|2026-04-22|f;Yanis|Robert|yanis.robert|Saint-Denis|2026-08-30|t;Lucas|Petit|lucas.petit|Montreuil|2026-09-12|f;Fatou|Diallo|fatou.diallo|Paris|2026-10-05|t;Nadia|Roussel|nadia.roussel|Nanterre|2026-11-27|f;Tom|Garnier|tom.garnier||2026-12-19|t;Rose|Lemaire|rose.lemaire|Vincennes|2027-01-03|t;Adam|Nguyen|adam.nguyen|Créteil|2027-01-08|f',
  commande: '1|2026-11-14|2026-11-16;3|2026-11-21|2026-11-24;2|2026-11-28|2026-11-30;6|2026-12-02|2026-12-03;1|2026-12-05|2026-12-08;8|2026-12-09|2026-12-10;4|2026-12-11|2026-12-14;10|2026-12-13|2026-12-15;5|2026-12-16|2026-12-17;3|2026-12-18|2026-12-21;9|2026-12-20|2026-12-22;1|2027-01-02|;12|2027-01-04|;7|2027-01-06|2027-01-08;6|2027-01-07|;11|2027-01-09|',
  ligne: '1001|1|1|79.90;1001|7|1|17.90;1002|5|2|19.90;1003|11|2|8.50;1003|12|3|4.90;1004|4|1|49.90;1005|7|2|17.90;1005|8|2|14.90;1006|2|1|79.90;1007|1|2|79.90;1007|10|1|9.90;1008|12|5|4.90;1009|6|1|64.90;1010|7|1|17.90;1010|8|1|14.90;1011|3|1|84.90;1012|1|1|79.90;1012|7|2|17.90;1012|11|1|8.50;1013|5|1|19.90;1013|12|2|4.90;1014|4|1|49.90;1014|8|1|14.90;1015|1|1|79.90;1016|7|3|17.90;1016|10|2|9.90',
};
X.VISITES = `CREATE TABLE visite (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, jour date NOT NULL, heure time NOT NULL, guide text NOT NULL, places integer NOT NULL DEFAULT 20 CHECK (places > 0));
CREATE TABLE inscription (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, visite_id integer NOT NULL REFERENCES visite(id), nom text NOT NULL, email text NOT NULL, personnes integer NOT NULL DEFAULT 1 CHECK (personnes BETWEEN 1 AND 6));
INSERT INTO visite (jour, heure, guide, places) VALUES ('2027-01-16', '14:00', 'Bruno', 12), ('2027-01-20', '14:00', 'Inès', 20), ('2027-01-23', '14:00', 'Bruno', 12);`;
X.PW = { alternant: 'Pelouse-Verte-31', site_web: 'Tribune-Nord-58', thomas: 'Maillot-Bleu-12', aurora: '' };
const role = (name, x) => Object.assign({ name, login: false, pw: null, super: false, createdb: false, createrole: false, inh: true, in: [] }, x);
let BASE = null;
function baseDb() {
  if (BASE) return clone(BASE); const db = { tables: {}, pub: ['aurora_admin'], roles: { postgres: role('postgres', { login: true, super: true, createdb: true, createrole: true, sys: true }), aurora_admin: role('aurora_admin', { sys: true }), alternant: role('alternant', { login: true, pw: X.PW.alternant }), karim: role('karim', { login: true, pw: 'x', in: ['aurora_admin'], sys: true }) } };
  const L = { now: NOW, db, ev: [] }, S = X.sess(L, 'postgres'); S.set = 'aurora_admin'; const go = q => { const r = X.run(S, q); if (r.err) throw new Error(q + ' → ' + r.err.message); };
  X.split(X.DDL).stmts.forEach(go); for (const [t, s] of Object.entries(DATA)) { const T = L.db.tables[t], id = T.cols[0].ident ? 1 : 0; if (t === 'commande') T.cols[0].next = 1001; go(`INSERT INTO ${t} (${T.cols.slice(id).map(c => c.n).join(', ')}) VALUES ` + s.split(';').map(r => `(${r.split('|').map((v, i) => v === '' ? 'NULL' : `'${v}${t === 'client' && i === 2 ? '@example.org' : ''}'`).join(', ')})`).join(', ')); }
  go('GRANT SELECT ON ALL TABLES IN SCHEMA public TO alternant'); BASE = L.db; return clone(BASE);
}
/* Prépare la base au nom de postgres (pour le scénario d'une mission), sans laisser de trace dans le journal. */
X.prep = (L, sql, as) => { const S = X.sess(L, 'postgres'); S.set = as === undefined ? 'aurora_admin' : as; const n = L.ev.length; X.split(sql.trim().replace(/;?$/, ';')).stmts.forEach(q => { const r = X.run(S, q, { via: 'prep' }); if (r.err) throw new Error(q + ' → ' + r.err.message); }); L.ev.length = n; };
/* Droits de l'apprenant : 1 lecture, 2 membre de aurora_admin (écrit, crée, donne des droits), 3 crée aussi des comptes. */
X.power = (L, n) => { const R = L.db.roles.alternant; R.in = n > 1 ? ['aurora_admin'] : []; R.createrole = n > 2; };
X.ev = (L, e) => { L.ev.push(e); if (L.ev.length > 260) L.ev.splice(0, L.ev.length - 260); }; X.did = (L, t, f) => L.ev.some(e => e.t === t && (!f || f(e)));
X.file = (L, p) => { const n = L.fs[p[0] === '/' ? p : X.HOME + '/' + p]; return n ? n.c : null; };
function createLab(spec) {
  const L = { lab: spec.id, v: 1, now: spec.now || NOW, ev: [], ui: { route: null }, R: {}, db: baseDb(), fs: { [X.HOME + '/LISEZMOI.txt']: { c: 'Bienvenue sur srv-bdd, le serveur de bases de données d\'Aurora.\nLa base du site et de la boutique s\'appelle « aurora ».\nPour entrer : psql aurora\nPour sortir : \\q\n', t: NOW - 86400000 * 3 } }, sess: 0,
    code: { files: {}, online: {}, main: null, pubs: 0, hist: [] }, form: {}, tk: {}, notes: { fait: '', pourquoi: '', verif: '' } };
  Object.assign(L, { desks: spec.desks || ['adminer', 'dossier'], docs: spec.docs || [], formId: spec.form || null, tickets: spec.tickets || [] });
  if (spec.setup) spec.setup(L, X); L.db0 = clone(L.db); return L;
}
const KEEP = ['lab', 'v', 'now', 'ev', 'ui', 'db', 'fs', 'code', 'form', 'tk', 'notes', 'sess'];
X.createLab = createLab; X.snapshot = L => JSON.stringify(Object.fromEntries(KEEP.map(k => [k, L[k]])));
X.restore = (spec, s) => { const d = typeof s === 'string' ? JSON.parse(s) : clone(s), L = createLab(spec); KEEP.forEach(k => { if (d[k] !== undefined) L[k] = d[k]; }); return L; };
/* --------------------------------------------------------------- vérifier un résultat, pas une frappe */
const REF = new WeakMap(); // résultats attendus, calculés une fois par le moteur sur les données de départ
X.ref = (L, sql) => { let M = REF.get(L); if (!M) REF.set(L, M = {}); if (!M[sql]) { const r = X.run(X.sess({ now: L.now, db: L.db0, ev: [] }, 'postgres'), sql, { via: 'ref' }); if (r.err) throw new Error(sql + ' → ' + r.err.message); M[sql] = r.rows.map(x => x.map(store)); } return M[sql]; };
X.val = (L, sql) => { const r = X.run(X.sess({ now: L.now, db: L.db, ev: [] }, 'postgres'), sql, { via: 'ref' }); return r.err ? null : r.rows.map(x => x.map(store)); };
X.one = (L, sql) => { const r = X.val(L, sql); return r && r.length ? r[0][0] : null; };
const eqv = (a, b) => a === b || (a != null && b != null && typeof a !== 'boolean' && typeof b !== 'boolean' && a !== '' && b !== '' && !Number.isNaN(+a) && +a === +b);
/* got contient-il les colonnes de exp ? Ordre des colonnes libre ; ordre des lignes imposé si o.order. */
const same2 = (got, exp, o = {}) => { if (got.length !== exp.length || !exp.length) return false; const m = exp[0].length, k = got[0].length; if (k < m || (o.exact && k !== m)) return false;
  if (o.order) return exp[0].every((_, j) => got[0].some((__, c) => exp.every((r, i) => eqv(r[j], got[i][c]))));
  const key = v => v == null ? '∅' : typeof v !== 'boolean' && v !== '' && !Number.isNaN(+v) ? String(+v) : String(v), bag = (R, cs) => R.map(r => cs.map(c => key(r[c])).join('\u0001')).sort().join('\u0002'), try1 = cs => { if (cs.length === m) return true; const j = cs.length, ex = bag(exp, [...cs.keys(), j]); for (let c = 0; c < k; c++) if (!cs.includes(c) && bag(got, cs.concat(c)) === ex && try1(cs.concat(c))) return true; return false; }; return try1([]); };
X.same = same2; X.asked = (L, sql, o = {}) => { const exp = X.ref(L, sql); return L.ev.some(e => e.t === 'sql' && e.ok && e.res && (e.via === 'psql' || e.via === 'adminer') && same2(e.res, exp, o)); };
X.csv = s => String(s || '').replace(/\r/g, '').trim().split('\n').map(l => { const out = []; let c = '', q = false; for (let i = 0; i < l.length; i++) { if (q) { if (l[i] === '"') { if (l[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += l[i]; } else if (l[i] === '"') q = true; else if (l[i] === ',') { out.push(c); c = ''; } else c += l[i]; } out.push(c); return out; });
X.traced = L => ['fait', 'pourquoi', 'verif'].every(k => words(L.notes[k]).length >= 5);
X.publish = L => { L.code.hist = (L.code.hist || []).concat([clone(L.code.online)]).slice(-5); L.code.online = clone(L.code.files); L.code.pubs++; X.ev(L, { t: 'publish' }); };
X.synced = L => Object.keys(Object.assign({}, L.code.files, L.code.online)).every(f => L.code.online[f] === L.code.files[f]);
/* --------------------------------------------------------------- aide en français affichée sous un message anglais */
const AIDES = [
  [/unterminated quoted string/, () => 'Une apostrophe s\'ouvre et ne se ferme pas. Un texte s\'écrit \'comme ceci\' ; une apostrophe à l\'intérieur se double : \'l\'\'écharpe\'.'], [/syntax error at end of input/, () => 'La phrase s\'arrête trop tôt : il manque quelque chose avant le point-virgule.'],
  [/syntax error at or near "(\w+)"/, m => /^(from|where|order|group|limit|having)$/i.test(m[1]) ? `PostgreSQL ne s'attendait pas à ${m[1].toUpperCase()} à cet endroit. Regarde juste avant : une virgule en trop, ou un mot oublié ?` : `PostgreSQL bute sur « ${m[1]} ». L'erreur est à cet endroit ou juste avant : mot mal écrit, virgule ou apostrophe oubliée.`], [/syntax error at or near "(.+)"/, m => `PostgreSQL bute sur ${m[1]}. Regarde ce qui précède le signe ^ : parenthèse, virgule ou apostrophe.`],
  [/column "(.+)" does not exist[\s\S]*Perhaps/, () => 'Cette colonne n\'existe pas, mais une autre lui ressemble : lis la ligne HINT.'], [/column "?(.+?)"? does not exist/, m => `Aucune colonne ne s'appelle « ${m[1]} ». Si c'est un texte, entoure-le d'apostrophes simples : '${m[1]}'. Sinon, \\d suivi du nom de la table montre les colonnes.`], [/relation "(.+)" does not exist/, m => `Aucune table ne s'appelle « ${m[1]} ». La commande \\dt donne la liste.`],
  [/column reference "(.+)" is ambiguous/, m => `Plusieurs tables ont une colonne « ${m[1]} ». Écris laquelle : table.${m[1]}.`], [/missing FROM-clause entry for table "(.+)"/, m => `Tu parles de « ${m[1]} », mais cette table n'est ni dans FROM ni dans JOIN.`], [/invalid reference to FROM-clause/, () => 'Une table qui a reçu un nom court ne répond plus qu\'à ce nom.'], [/must appear in the GROUP BY/, () => 'Cette colonne n\'est ni résumée ni dans GROUP BY : PostgreSQL ne sait pas quelle valeur montrer pour le groupe.'], [/aggregate functions are not allowed in WHERE/, () => 'WHERE trie les lignes avant le calcul. Pour filtrer un total, utilise HAVING après GROUP BY.'],
  [/must be type boolean/, () => 'Il faut ici une question à laquelle on répond par vrai ou faux, par exemple stock = 0.'], [/operator does not exist/, () => 'Les deux côtés ne sont pas du même type : un nombre ne se compare pas à un texte.'], [/invalid input syntax for type (\w+)/, m => `Cette colonne attend une valeur de type ${m[1]}. ${m[1] === 'date' ? 'Une date s\'écrit \'2027-01-16\'.' : m[1] === 'numeric' ? 'Un nombre s\'écrit avec un point : 19.90.' : ''}`], [/date\/time field value out of range/, () => 'Cette date n\'existe pas ou n\'est pas dans le bon ordre. Écris année-mois-jour : \'2027-01-16\'.'],
  [/permission denied for schema/, () => 'Ton compte n\'a pas le droit de créer une table dans cette base.'], [/permission denied for table (\w+)/, m => `Ton compte n'a pas ce droit sur la table ${m[1]}. Rien n'est cassé : la base a refusé.`], [/permission denied to/, () => 'Ton compte n\'a pas le droit de gérer les comptes.'], [/must be owner/, () => 'Seul le propriétaire d\'une table peut changer sa structure.'],
  [/violates not-null/, () => 'Une colonne obligatoire est restée vide.'], [/violates unique constraint|duplicate key/, () => 'Cette valeur existe déjà, et la colonne n\'accepte pas de doublon.'], [/update or delete .*foreign key/, () => 'D\'autres lignes se servent encore de celle-ci : la base refuse de les laisser orphelines.'], [/violates foreign key/, () => 'La valeur désigne une ligne qui n\'existe pas dans l\'autre table.'], [/violates check constraint/, () => 'La valeur ne respecte pas une règle posée sur la table (CHECK).'], [/value too long/, () => 'Le texte dépasse la longueur prévue pour cette colonne.'], [/numeric field overflow/, () => 'Le nombre est trop grand pour cette colonne.'],
  [/more expressions than target/, () => 'Il y a plus de valeurs que de colonnes. Un prix écrit avec une virgule compte pour deux : 19.90, pas 19,90.'], [/more target columns than/, () => 'Il y a plus de colonnes que de valeurs.'], [/cannot insert a non-DEFAULT value/, () => 'La base numérote cette colonne toute seule : ne la cite pas dans INSERT.'], [/transaction is aborted/, () => 'Une erreur a eu lieu depuis BEGIN : tape ROLLBACK, puis recommence.'], [/already exists/, () => 'Ce nom est déjà pris.'], [/type "(.+)" does not exist/, m => `« ${m[1]} » n'est pas un type. Les plus courants : integer, text, numeric(6,2), date, boolean.`], [/role "(.+)" does not exist/, m => `Aucun compte ne s'appelle « ${m[1]} ». La commande \\du les montre.`], [/password authentication failed/, () => 'Compte ou mot de passe refusé.'], [/some objects depend on it/, () => 'Ce compte a encore des droits : retire-les avec REVOKE, puis supprime-le.'], [/other objects depend on it/, () => 'Une autre table dépend de celle-ci : la base refuse de la supprimer.'], [/division by zero/, () => 'Une division par zéro n\'a pas de résultat.'],
];
X.aide = out => { const m0 = /(ERROR|FATAL): {2}[\s\S]*/.exec(out); if (!m0) return null; for (const [re, f] of AIDES) { const m = re.exec(m0[0]); if (m) return f(m); } return null; };
/* Conseils sans erreur : la commande est valable, mais peut surprendre. */
X.conseil = r => { if (r.err || !r.sql) return null; if (r.k === 'select' && /(=|<>|!=)\s*NULL\b/i.test(r.sql) && !r.n) return '« = NULL » n\'est jamais vrai, même pour une case vide. Écris IS NULL.'; if ((r.k === 'update' || r.k === 'delete') && !/\bwhere\b/i.test(r.sql) && r.n > 1) return `Sans WHERE, ${r.k === 'update' ? 'toutes les lignes ont changé' : 'toutes les lignes ont disparu'} : ${r.n}.`; if ((r.k === 'update' || r.k === 'delete') && r.n === 0) return 'Aucune ligne ne correspond à ta condition : rien n\'a changé.'; if (r.k === 'rollback' && r.undone) return 'Tout ce qui suivait BEGIN est annulé.'; return null; };
X.api = { X, say: (L, sql, as = 'alternant') => { const S = X.sess(L, as); return X.split(sql.trim().replace(/;?$/, ';')).stmts.map(q => X.run(S, q, { via: 'psql' })); }, set: (L, f, src) => { L.code.files[f] = src; }, note: (L, a, b, c) => { L.notes = { fait: a, pourquoi: b, verif: c }; } };
})(typeof window !== 'undefined' ? window : globalThis);

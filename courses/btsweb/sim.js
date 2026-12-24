/* Uptime · Le site de l'organisation — modèle du simulateur (sans DOM). Espace de noms unique : G.WEB.
   1. outils        2. HTML : analyse, arbre, remarques      3. CSS : règles, cascade, contraste
   4. JavaScript : interpréteur d'un sous-ensemble, page simulée      5. projet de fichiers et aperçu isolé
   6. audit d'une page   7. CMS   8. moteur de recherche   9. audience   10. avis   11. dossier, état, sauvegarde
   Les parties 2 à 7 ne connaissent rien du scénario : btssql peut les copier telles quelles. */
(function (G) {
'use strict';
const W = G.WEB = G.WEB || {};

// ===================================================================== 1. outils
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const strip = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '');
// Comparaison tolérante : sans accents, sans casse, espaces de toutes sortes réduites, apostrophes unifiées
const norm = s => strip(s).toLowerCase().replace(/[  \s]+/g, ' ').replace(/[’`]/g, "'").trim();
const words = s => norm(s).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
const slugify = s => norm(s).replace(/['"]/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const clone = o => JSON.parse(JSON.stringify(o));
const rng = seed => { let s = seed >>> 0; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; };
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const fr = n => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ' ');
W.util = { esc, strip, norm, words, slugify, clone, rng, has, fr };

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
W.html = { parse: parseHTML, all, text, flat, ownText, body, serialize, VOID, KNOWN };

// ===================================================================== 3. CSS
const PROPS = new Set(('align-items align-self aspect-ratio background background-color background-image background-size background-position border border-bottom border-bottom-color border-collapse border-color border-left border-radius border-right border-style border-top border-width bottom box-shadow box-sizing color column-gap content cursor display flex flex-direction flex-wrap font font-family font-size font-style font-weight gap grid-template-columns height justify-content left letter-spacing line-height list-style list-style-type margin margin-bottom margin-left margin-right margin-top max-height max-width min-height min-width object-fit opacity outline outline-offset overflow padding padding-bottom padding-left padding-right padding-top place-items position right row-gap text-align text-decoration text-transform top transform transition vertical-align visibility white-space width z-index').split(' '));
const INHERIT = new Set(['color', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'text-align', 'letter-spacing', 'visibility', 'list-style', 'text-transform']);
const NAMED = { black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', blue: '#0000ff', yellow: '#ffff00', orange: '#ffa500', gray: '#808080', grey: '#808080', silver: '#c0c0c0', navy: '#000080', purple: '#800080', pink: '#ffc0cb', lightgray: '#d3d3d3', lightgrey: '#d3d3d3', darkgray: '#a9a9a9', darkblue: '#00008b', gold: '#ffd700', teal: '#008080', maroon: '#800000', transparent: null };

function parseCSS(src, file) {
  src = String(src || ''); const rules = [], P = []; let i = 0, line = 1, order = 0;
  const bad = (ln, sev, msg, help) => P.push({ line: ln, sev, msg, help, file, lang: 'css' });
  const clean = src.replace(/\/\*[\s\S]*?(\*\/|$)/g, m => m.replace(/[^\n]/g, ' '));
  const adv = to => { while (i < to) { if (clean[i] === '\n') line++; i++; } };
  const decls = (txt, ln0) => {
    const D = []; let ln = ln0;
    txt.split(';').forEach((part, k, arr) => {
      const lead = (/^\s*/.exec(part)[0].match(/\n/g) || []).length, at = ln + lead, p = part.trim(); ln += (part.match(/\n/g) || []).length;
      if (!p) return;
      const c = p.indexOf(':');
      if (c < 0) { bad(at, 'err', 'colon expected', `« ${p.split('\n')[0]} » : une déclaration s'écrit propriété: valeur;`); return; }
      const name = p.slice(0, c).trim().toLowerCase(), raw = p.slice(c + 1).trim();
      if (/\n\s*[a-z-]+\s*:/.test(raw)) { bad(at, 'err', 'semi-colon expected', `Il manque un ; à la fin de cette ligne : la déclaration suivante est ignorée avec elle.`); return; }
      if (!name.startsWith('--') && !PROPS.has(name)) { bad(at, 'warn', `Unknown property: '${name}'`, `Le navigateur ne connaît pas « ${name} » et saute cette ligne, sans rien dire.`); return; }
      if (!raw) { bad(at, 'err', 'property value expected', `Il manque la valeur de ${name}.`); return; }
      const val = raw.replace(/\s*!important\s*$/i, ''), imp = val !== raw;
      if (/^(background-)?color$/.test(name) && !/^(var|rgb|hsl|inherit|currentcolor)/i.test(val) && hex(val) === undefined) { bad(at, 'err', `Invalid value for '${name}'`, `« ${val} » n'est pas une couleur. Exemple : #0b5d3b (un # puis 6 signes de 0 à 9 et de a à f).`); return; }
      D.push({ name, val, imp, line: at });
    });
    return D;
  };
  const block = (end, media) => {
    while (i < end) {
      const b = clean.indexOf('{', i); if (b < 0 || b >= end) { const rest = clean.slice(i, end).trim(); if (rest && rest !== '}') { adv(i + /^\s*/.exec(clean.slice(i))[0].length); bad(line, 'err', rest.startsWith('}') ? 'at-rule or selector expected' : '{ expected', rest.startsWith('}') ? 'Une accolade } en trop.' : 'Après le sélecteur, ouvre une accolade {.'); } adv(end); return; }
      adv(i + /^\s*/.exec(clean.slice(i, b))[0].length); const sel = clean.slice(i, b).trim(), ln = line;
      if (sel.startsWith('@')) {
        let d = 1, e = b + 1; while (e < clean.length && d) { if (clean[e] === '{') d++; if (clean[e] === '}') d--; e++; }
        if (d) bad(ln, 'err', '} expected', `Le bloc ${sel} n'est pas refermé.`);
        adv(b + 1); if (/^@media/i.test(sel)) block(d ? clean.length : e - 1, sel.replace(/^@media\s*/i, '')); adv(Math.min(end, e)); continue;
      }
      let e = clean.indexOf('}', b); const nb = clean.indexOf('{', b + 1);
      if (e < 0 || (nb > 0 && nb < e)) { bad(ln, 'err', '} expected', `La règle « ${sel} » n'est pas refermée : ajoute } avant la règle suivante.`); if (e < 0) e = end; }
      let bl = ln; for (let k = i; k <= b; k++) if (clean[k] === '\n') bl++;
      if (!sel) bad(ln, 'err', 'at-rule or selector expected', 'Il manque le sélecteur avant l\'accolade {.');
      const D = decls(clean.slice(b + 1, e), bl);
      sel.split(',').map(s => s.trim()).filter(Boolean).forEach(s => rules.push({ sel: s, parts: compile(s), spec: spec(s), decls: D, media, line: ln, order: order++, file }));
      adv(Math.min(end, e + 1));
    }
  };
  block(clean.length, '');
  return { rules, problems: P };
}
// Sélecteurs : type, .classe, #id, [attr], [attr="v"], :pseudo, descendant, enfant (>)
function compile(sel) {
  const toks = sel.replace(/\s*>\s*/g, ' > ').split(/\s+(?![^[]*\])/), out = []; let comb = ' ';
  toks.forEach(t => { if (t === '>') { comb = '>'; return; }
    const c = { comb, tag: null, id: null, cls: [], att: [], pseudo: [] };
    (t.match(/::?[a-z-]+(\([^)]*\))?|\[[^\]]+\]|[.#]?[\wÀ-ɏ-]+|\*/gi) || []).forEach(x => {
      if (x === '*') return; if (x[0] === '.') c.cls.push(x.slice(1)); else if (x[0] === '#') c.id = x.slice(1); else if (x[0] === ':') c.pseudo.push(x);
      else if (x[0] === '[') { const m = /^\[([\w-]+)(?:=["']?([^"'\]]*)["']?)?\]$/.exec(x); if (m) c.att.push([m[1].toLowerCase(), m[2]]); } else c.tag = x.toLowerCase(); });
    out.push(c); comb = ' '; });
  return out;
}
const spec = s => { let a = 0, b = 0, c = 0; compile(s).forEach(p => { if (p.id) a++; b += p.cls.length + p.att.length + p.pseudo.filter(x => !x.startsWith('::')).length; if (p.tag) c++; }); return a * 10000 + b * 100 + c; };
const classes = n => String(n.attrs.class || '').split(/\s+/).filter(Boolean);
function one(n, c) {
  if (c.pseudo.length) { if (c.pseudo.length === 1 && c.pseudo[0] === ':root') return n.tag === 'html'; return false; }
  if (c.tag && c.tag !== n.tag) return false; if (c.id && c.id !== n.attrs.id) return false;
  if (c.cls.length) { const k = classes(n); if (!c.cls.every(x => k.includes(x))) return false; }
  return c.att.every(([a, v]) => has(n.attrs, a) && (v === undefined || n.attrs[a] === v));
}
function matches(n, parts, k = parts.length - 1) {
  if (!n || n.t !== 'el' || !one(n, parts[k])) return false; if (k === 0) return true;
  if (parts[k].comb === '>') return matches(n.up, parts, k - 1);
  for (let u = n.up; u && u.tag !== '#doc'; u = u.up) if (matches(u, parts, k - 1)) return true;
  return false;
}
const query = (root, sel) => { const S = String(sel).split(',').map(s => compile(s.trim())); return all(root).filter(n => S.some(p => p.length && matches(n, p))); };
const mediaOn = (m, w) => !m || m.split(',').some(q => [...q.matchAll(/\((min|max)-width\s*:\s*(\d+)px\)/g)].every(x => x[1] === 'min' ? w >= +x[2] : w <= +x[2]) && !/print/.test(q));

const UA = { h1: { 'font-size': '32px', 'font-weight': 'bold' }, h2: { 'font-size': '24px', 'font-weight': 'bold' }, h3: { 'font-size': '19px', 'font-weight': 'bold' }, a: { color: '#0000ee' }, strong: { 'font-weight': 'bold' }, b: { 'font-weight': 'bold' }, th: { 'font-weight': 'bold' }, button: { color: '#000000', 'background-color': '#efefef', 'font-size': '13px' }, input: { color: '#000000', 'background-color': '#ffffff' }, small: { 'font-size': '13px' } };
const HIDE = new Set(['head', 'script', 'style', 'title', 'meta', 'link', 'template']);
/* Cascade : pour un élément, quelle déclaration gagne ? Ordre : !important, puis précision du sélecteur, puis la dernière écrite. */
function styler(doc, rules, width = 1200) {
  const memo = new Map(), R = rules.filter(r => mediaOn(r.media, width));
  const get = n => {
    if (!n || n.tag === '#doc') return { color: '#000000', 'font-size': '16px', 'font-family': 'Times New Roman' };
    if (memo.has(n)) return memo.get(n);
    const up = get(n.up), o = {}; for (const k in up) if (INHERIT.has(k) || k.startsWith('--')) o[k] = up[k];
    Object.assign(o, UA[n.tag] || {}); if (n.tag === 'a' && !has(n.attrs, 'href')) o.color = up.color;
    const L = []; R.forEach(r => { if (r.parts.length && matches(n, r.parts)) r.decls.forEach(d => L.push({ d, s: r.spec, o: r.order })); });
    if (n.attrs.style) parseCSS('x{' + n.attrs.style + '}').rules.forEach(r => r.decls.forEach(d => L.push({ d, s: 1e6, o: 1e6 })));
    L.sort((a, b) => (a.d.imp - b.d.imp) || a.s - b.s || a.o - b.o);
    L.forEach(({ d }) => { if (d.name.startsWith('--')) o[d.name] = d.val; });
    L.forEach(({ d }) => { if (d.name.startsWith('--')) return; const v = sub(d.val, o); if (v == null) return;
      if (v === 'inherit') { if (up[d.name] != null) o[d.name] = up[d.name]; return; }
      if (d.name === 'background') { const c = v.split(/\s+(?![^(]*\))/).map(hexOrNull).find(x => x !== undefined); o['background-color'] = c === undefined ? null : c; }
      o[d.name] = d.name === 'font-size' ? px(v, up['font-size']) : v; });
    if (n.sty) Object.assign(o, n.sty);
    memo.set(n, o); return o;
  };
  const bg = n => { for (let u = n; u && u.tag !== '#doc'; u = u.up) { const s = get(u), c = s['background-color'] ? hexOrNull(s['background-color']) : null; if (c) return c; } return '#ffffff'; };
  const shown = n => { for (let u = n; u && u.tag !== '#doc'; u = u.up) if (HIDE.has(u.tag) || has(u.attrs, 'hidden') || get(u).display === 'none' || get(u).visibility === 'hidden') return false; return true; };
  const why = (n, prop) => { const L = []; R.forEach(r => { if (r.parts.length && matches(n, r.parts)) r.decls.forEach(d => { if (d.name === prop || (prop === 'background-color' && d.name === 'background')) L.push({ sel: r.sel, val: d.val, spec: r.spec, order: r.order, file: r.file, line: d.line }); }); }); return L.sort((a, b) => b.spec - a.spec || b.order - a.order); };
  return { get, bg, shown, why };
}
const sub = (v, o) => { let t = v, k = 0; while (/var\(/.test(t) && k++ < 8) t = t.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*))?\)/g, (m, a, d) => o[a] != null ? o[a] : d != null ? d : '\u0000'); return t.includes('\u0000') ? null : t; };
const px = (v, base) => { const m = /^([\d.]+)(px|rem|em|%)$/.exec(v); if (!m) return v; const n = +m[1], b = parseFloat(base) || 16; return (m[2] === 'px' ? n : m[2] === 'rem' ? n * 16 : m[2] === 'em' ? n * b : n * b / 100) + 'px'; };
function hex(v) { // undefined = pas une couleur ; null = transparent
  v = String(v).trim().toLowerCase(); if (has(NAMED, v)) return NAMED[v];
  let m = /^#([0-9a-f]{3})$/.exec(v); if (m) return '#' + [...m[1]].map(c => c + c).join('');
  m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/.exec(v); if (m) return '#' + m[1];
  m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(v); if (m) return '#' + [m[1], m[2], m[3]].map(x => Math.min(255, +x).toString(16).padStart(2, '0')).join('');
  return undefined;
}
const hexOrNull = v => hex(v);
const lum = h => { const c = [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16) / 255).map(x => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrast = (a, b) => { const x = hex(a), y = hex(b); if (!x || !y) return 1; const l = [lum(x), lum(y)].sort((p, q) => q - p); return Math.round((l[0] + 0.05) / (l[1] + 0.05) * 100) / 100; };
W.css = { parse: parseCSS, query, matches, compile, styler, hex, contrast, spec, PROPS };

// ===================================================================== 4. JavaScript (sous-ensemble) et page simulée
class JsErr extends Error { constructor(name, msg, line) { super(msg); this.js = name; this.line = line; } }
const KW = new Set(['const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'of', 'true', 'false', 'null', 'undefined', 'new', 'typeof', 'break', 'continue']);
const OPS = ['===', '!==', '**=', '...', '=>', '==', '!=', '<=', '>=', '&&', '||', '??', '++', '--', '+=', '-=', '*=', '/=', '?.', '+', '-', '*', '/', '%', '=', '<', '>', '!', '?', ':', '.', ',', ';', '(', ')', '[', ']', '{', '}'];
function lex(src, l0 = 1) {
  const T = []; let i = 0, line = l0, nl = false;
  const err = m => { throw new JsErr('SyntaxError', m, line); };
  const escs = c => ({ n: '\n', t: '\t' })[c] || c;
  while (i < src.length) {
    const c = src[i];
    if (c === '\n') { line++; nl = true; i++; continue; } if (/\s/.test(c)) { i++; continue; }
    if (src.startsWith('//', i)) { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (src.startsWith('/*', i)) { const e = src.indexOf('*/', i); if (e < 0) err('Invalid or unexpected token'); line += (src.slice(i, e).match(/\n/g) || []).length; i = e + 2; continue; }
    const tk = (t, v, x) => { T.push(Object.assign({ t, v, line, nl }, x)); nl = false; };
    if (/[0-9]/.test(c)) { const m = /^\d+(\.\d+)?/.exec(src.slice(i)); if (/[a-zA-Z_]/.test(src[i + m[0].length] || '')) err('Invalid or unexpected token'); tk('num', +m[0]); i += m[0].length; continue; }
    if (c === '"' || c === "'") { let s = '', j = i + 1; while (j < src.length && src[j] !== c) { if (src[j] === '\n') err('Invalid or unexpected token'); if (src[j] === '\\') { j++; s += escs(src[j]); } else s += src[j]; j++; } if (j >= src.length) err('Invalid or unexpected token'); tk('str', s); i = j + 1; continue; }
    if (c === '`') { const parts = []; let s = '', j = i + 1, l1 = line; while (j < src.length && src[j] !== '`') { if (src[j] === '$' && src[j + 1] === '{') { let d = 1, e = j + 2; while (e < src.length && d) { if (src[e] === '{') d++; if (src[e] === '}') d--; e++; } parts.push(s, { src: src.slice(j + 2, e - 1), line: l1 }); s = ''; j = e; continue; } if (src[j] === '\n') l1++; if (src[j] === '\\') { j++; s += escs(src[j]); } else s += src[j]; j++; } if (j >= src.length) err('Unterminated template literal'); parts.push(s); tk('tpl', parts); line = l1; i = j + 1; continue; }
    const id = /^[A-Za-z_$À-ɏ][\w$À-ɏ]*/.exec(src.slice(i, i + 80)); if (id) { tk(KW.has(id[0]) ? 'kw' : 'id', id[0]); i += id[0].length; continue; }
    const op = OPS.find(o => src.startsWith(o, i)); if (!op) err('Invalid or unexpected token'); tk('p', op); i += op.length;
  }
  T.push({ t: 'eof', v: null, line, nl: true }); return T;
}
// Mots réels de JavaScript laissés de côté : ils sont annoncés comme une limite du simulateur, pas comme une erreur.
const UNSUP = new Set(['this', 'class', 'async', 'await', 'try', 'throw', 'switch', 'do', 'Date', 'Intl', 'fetch', 'setTimeout', 'setInterval', 'localStorage', 'JSON', 'Object', 'Array', 'Promise', 'RegExp', 'Map', 'Set', 'import', 'export']);
const BIN = { '??': 1, '||': 2, '&&': 3, '==': 4, '!=': 4, '===': 4, '!==': 4, '<': 5, '>': 5, '<=': 5, '>=': 5, '+': 6, '-': 6, '*': 7, '/': 7, '%': 7 };
function parseJS(src, l0) {
  const T = lex(src, l0); let p = 0; const pk = (k = 0) => T[Math.min(p + k, T.length - 1)];
  const is = (v, k = 0) => { const t = pk(k); return (t.t === 'p' || t.t === 'kw') && t.v === v; };
  const boom = (t = pk()) => { throw new JsErr('SyntaxError', t.t === 'eof' ? 'Unexpected end of input' : t.t === 'str' ? 'Unexpected string' : t.t === 'num' ? 'Unexpected number' : t.t === 'id' ? `Unexpected identifier '${t.v}'` : t.t === 'tpl' ? 'Unexpected template string' : `Unexpected token '${t.v}'`, t.line); };
  const need = v => { if (!is(v)) { boom(); } return T[p++]; };
  const eat = v => is(v) && !!T[p++];
  const end = () => { if (eat(';') || is('}') || pk().nl) return; boom(); };
  const name = () => { const t = pk(); if (t.t !== 'id') boom(); p++; return t.v; };
  const blk = () => { need('{'); const b = []; while (!is('}')) { if (pk().t === 'eof') boom(); b.push(stmt()); } p++; return b; };
  const params = () => { need('('); const a = []; while (!is(')')) { a.push(name()); if (!eat(',')) break; } need(')'); return a; };
  const decl = () => { const kind = T[p++].v, line = pk().line, ds = []; do { const n = name(); let v = null; if (eat('=')) v = expr(); else if (kind === 'const' && !is('of')) throw new JsErr('SyntaxError', 'Missing initializer in const declaration', line); ds.push([n, v]); } while (eat(',')); return { k: 'decl', kind, ds, line }; };
  function stmt() {
    const t = pk(), line = t.line;
    if (is('{')) return { k: 'block', b: blk(), line };
    if (eat(';')) return { k: 'block', b: [], line };
    if (is('const') || is('let') || is('var')) { const d = decl(); end(); return d; }
    if (is('function') && pk(1).t === 'id') { p++; const n = name(), ps = params(); return { k: 'fdecl', n, f: { k: 'fn', n, ps, b: blk(), line }, line }; }
    if (eat('return')) { const v = is(';') || is('}') || pk().nl ? null : expr(); end(); return { k: 'ret', v, line }; }
    if (eat('break')) { end(); return { k: 'brk', line }; } if (eat('continue')) { end(); return { k: 'cnt', line }; }
    if (eat('if')) { need('('); const c = expr(); need(')'); const a = stmt(); return { k: 'if', c, a, b: eat('else') ? stmt() : null, line }; }
    if (eat('while')) { need('('); const c = expr(); need(')'); return { k: 'for', i: null, c, s: null, b: stmt(), line }; }
    if (eat('for')) { need('('); let init = null; if (is('const') || is('let') || is('var')) init = decl(); else if (!is(';')) init = { k: 'expr', e: expr(), line };
      if (eat('of')) { const it = expr(); need(')'); return { k: 'forof', n: init.ds[0][0], kind: init.kind, it, b: stmt(), line }; }
      need(';'); const c = is(';') ? null : expr(); need(';'); const s = is(')') ? null : expr(); need(')'); return { k: 'for', i: init, c, s, b: stmt(), line }; }
    const e = expr(); end(); return { k: 'expr', e, line };
  }
  const arrow = () => { // (a, b) => …   ou   a => …
    if (pk().t === 'id' && is('=>', 1)) return true; if (!is('(')) return false;
    let d = 0, k = 0; do { const t = pk(k); if (t.t === 'eof') return false; if (is('(', k)) d++; if (is(')', k)) d--; k++; } while (d); return is('=>', k);
  };
  function expr() {
    const line = pk().line;
    if (arrow()) { const ps = pk().t === 'id' ? [name()] : params(); need('=>'); return is('{') ? { k: 'fn', ps, b: blk(), line } : { k: 'fn', ps, b: [{ k: 'ret', v: expr(), line }], line }; }
    const l = bin(0);
    if (eat('?')) { const a = expr(); need(':'); return { k: 'cond', c: l, a, b: expr(), line }; }
    const op = ['=', '+=', '-=', '*=', '/='].find(o => is(o));
    if (op) { if (!['id', 'mem', 'idx'].includes(l.k)) throw new JsErr('SyntaxError', 'Invalid left-hand side in assignment', line); p++; return { k: 'set', op, l, r: expr(), line }; }
    return l;
  }
  function bin(min) { let l = un(); for (;;) { const t = pk(), pr = t.t === 'p' ? BIN[t.v] : 0; if (!pr || pr <= min) return l; p++; l = { k: 'bin', op: t.v, l, r: bin(pr), line: t.line }; } }
  function un() { const line = pk().line; for (const o of ['!', '-', '+', 'typeof']) if (eat(o)) return { k: 'un', op: o, e: un(), line }; if (is('++') || is('--')) { const op = T[p++].v; return { k: 'inc', op, l: un(), pre: true, line }; } const e = post(); if ((is('++') || is('--')) && !pk().nl) { const op = T[p++].v; return { k: 'inc', op, l: e, line }; } return e; }
  function args() { need('('); const a = []; while (!is(')')) { a.push(expr()); if (!eat(',')) break; } if (!is(')') && pk().t !== 'eof') throw new JsErr('SyntaxError', 'missing ) after argument list', pk().line); need(')'); return a; }
  function post() { let e = prim(); for (;;) { const line = pk().line;
    if (eat('.') || is('?.')) { const opt = is('?.') && !!T[p++]; const t = pk(); if (t.t !== 'id' && t.t !== 'kw') boom(); p++; e = { k: 'mem', o: e, n: t.v, opt, line }; }
    else if (eat('[')) { const n = expr(); need(']'); e = { k: 'idx', o: e, n, line }; }
    else if (is('(')) e = { k: 'call', f: e, a: args(), line }; else return e; } }
  function prim() {
    const t = pk(), line = t.line;
    if (t.t === 'num' || t.t === 'str') { p++; return { k: 'lit', v: t.v }; }
    if (t.t === 'tpl') { p++; return { k: 'tpl', parts: t.v.map(x => typeof x === 'string' ? x : parseJS('(' + x.src + ')', x.line)[0].e), line }; }
    if (t.t === 'id' && UNSUP.has(t.v)) throw new JsErr('Limite', `Le simulateur ne connaît pas « ${t.v} ». L'aperçu peut l'exécuter, mais les objectifs ne le vérifieront pas : écris-le autrement.`, line);
    if (t.t === 'id') { p++; return { k: 'id', n: t.v, line }; }
    if (is('true') || is('false') || is('null') || is('undefined')) { p++; return { k: 'lit', v: { true: true, false: false, null: null, undefined: undefined }[t.v] }; }
    if (eat('(')) { const e = expr(); need(')'); return e; }
    if (eat('[')) { const a = []; while (!is(']')) { a.push(expr()); if (!eat(',')) break; } need(']'); return { k: 'arr', a, line }; }
    if (eat('{')) { const a = []; while (!is('}')) { const q = pk(); if (!['id', 'str', 'kw', 'num'].includes(q.t)) boom(); p++; a.push([String(q.v), eat(':') ? expr() : { k: 'id', n: q.v, line: q.line }]); if (!eat(',')) break; } need('}'); return { k: 'obj', a, line }; }
    if (eat('function')) { if (pk().t === 'id') p++; const ps = params(); return { k: 'fn', ps, b: blk(), line }; }
    if (eat('new')) { const n = name(); return { k: 'new', n, a: is('(') ? args() : [], line }; }
    return boom();
  }
  const out = []; while (pk().t !== 'eof') out.push(stmt()); return out;
}
const MAX = 120000; // instructions avant de déclarer une boucle sans fin
const ARR = ['push', 'pop', 'shift', 'unshift', 'forEach', 'map', 'filter', 'find', 'findIndex', 'some', 'every', 'includes', 'indexOf', 'join', 'slice', 'reverse', 'sort', 'reduce', 'concat'];
const STR = ['trim', 'includes', 'indexOf', 'toUpperCase', 'toLowerCase', 'replace', 'replaceAll', 'split', 'slice', 'startsWith', 'endsWith', 'padStart', 'repeat', 'charAt', 'localeCompare'];

/* Page simulée : on charge la page, ses styles et ses scripts, puis on agit dessus comme un visiteur. */
function openPage(files, path, opt = {}) {
  const src = files[path]; const doc = parseHTML(src || ''), errors = [], logs = [], on = new Map(); let steps = 0, limit = Infinity, sent = null;
  const fail = (e, file) => { if (e instanceof JsErr) errors.push({ file: e.file || file, line: e.line, name: e.js, msg: e.message, loop: e.js === 'Loop' }); else errors.push({ file, line: 0, name: 'Error', msg: String(e && e.message || e) }); };
  const T = (msg, line) => { throw new JsErr('TypeError', msg, line); };
  // ---- éléments
  const wrap = n => n ? (n.w = n.w || { $el: n }) : null;
  const val = n => n.val != null ? n.val : n.tag === 'textarea' ? text(n) : n.tag === 'select' ? (() => { const o = all(n).filter(x => x.tag === 'option'), s = o.find(x => has(x.attrs, 'selected')) || o[0]; return s ? (has(s.attrs, 'value') ? s.attrs.value : flat(s)) : ''; })() : n.attrs.value || '';
  const setText = (n, v) => { n.kids = []; put(n, mkTx(show(v))); };
  const listen = (n, ev, f) => { const m = on.get(n) || {}; (m[ev] = m[ev] || []).push(f); on.set(n, m); };
  const camel = k => k.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
  const elGet = (n, k, line) => {
    switch (k) {
      case 'textContent': case 'innerText': return text(n); case 'innerHTML': return n.kids.map(serialize).join('');
      case 'value': return val(n); case 'checked': return n.chk != null ? n.chk : has(n.attrs, 'checked'); case 'hidden': case 'disabled': case 'required': return has(n.attrs, k);
      case 'id': return n.attrs.id || ''; case 'className': return n.attrs.class || ''; case 'tagName': return n.tag.toUpperCase(); case 'href': case 'src': case 'alt': case 'title': case 'name': case 'type': return n.attrs[k] || '';
      case 'children': return n.kids.filter(x => x.t === 'el').map(wrap); case 'parentElement': return n.up && n.up.tag !== '#doc' ? wrap(n.up) : null;
      case 'style': return { $sty: n }; case 'dataset': { const d = {}; for (const a in n.attrs) if (a.startsWith('data-')) d[a.slice(5).replace(/-(.)/g, (m, c) => c.toUpperCase())] = n.attrs[a]; return d; }
      case 'classList': { const S = f => (...c) => { let k2 = classes(n); c.forEach(x => { k2 = f(k2, String(x)); }); n.attrs.class = k2.join(' '); }; return { $host: 'classList', add: S((a, x) => a.includes(x) ? a : a.concat(x)), remove: S((a, x) => a.filter(y => y !== x)), toggle: (x, force) => { const h = classes(n).includes(x), w2 = force == null ? !h : !!force; n.attrs.class = classes(n).filter(y => y !== x).concat(w2 ? [x] : []).join(' '); return w2; }, contains: x => classes(n).includes(x) }; }
      case 'addEventListener': return (ev, f) => { if (typeof f !== 'function') { if (f == null) return; T(`Failed to execute 'addEventListener' on 'EventTarget': parameter 2 is not of type 'Object'.`, line); } listen(n, ev, f); };
      case 'append': case 'appendChild': return (...a) => { a.forEach(x => { if (x && x.$el) { const c = x.$el; if (c.up) c.up.kids = c.up.kids.filter(y => y !== c); put(n, c); } else if (k === 'append') put(n, mkTx(show(x))); else T(`Failed to execute 'appendChild' on 'Node': parameter 1 is not of type 'Node'.`, line); }); return a[0]; };
      case 'remove': return () => { if (n.up) n.up.kids = n.up.kids.filter(y => y !== n); n.up = null; };
      case 'setAttribute': return (a, v) => { n.attrs[String(a).toLowerCase()] = show(v); }; case 'getAttribute': return a => has(n.attrs, a) ? n.attrs[a] : null; case 'removeAttribute': return a => { delete n.attrs[a]; };
      case 'querySelector': return s => wrap(query(n, s)[0]) || null; case 'querySelectorAll': return s => query(n, s).map(wrap);
      case 'focus': case 'blur': return () => {}; case 'reset': return () => { all(n).forEach(x => { x.val = null; x.chk = null; }); };
      case 'checkValidity': return () => invalid(n).length === 0;
    } return undefined; };
  const elSet = (n, k, v) => {
    if (k === 'textContent' || k === 'innerText') setText(n, v); else if (k === 'innerHTML') { const d = parseHTML(show(v)); n.kids = []; d.root.kids.forEach(x => put(n, x)); }
    else if (k === 'value') n.val = show(v); else if (k === 'checked') n.chk = !!v; else if (['hidden', 'disabled', 'required'].includes(k)) { if (v) n.attrs[k] = ''; else delete n.attrs[k]; }
    else if (k === 'className') n.attrs.class = show(v); else if (/^on[a-z]+$/.test(k)) { if (typeof v === 'function') { const m = on.get(n) || {}; m[k.slice(2)] = [v]; on.set(n, m); } } else if (['id', 'href', 'src', 'alt', 'title', 'type', 'name'].includes(k)) n.attrs[k] = show(v); };
  const show = v => v === null ? 'null' : v === undefined ? 'undefined' : typeof v === 'function' ? 'function' : Array.isArray(v) ? v.map(x => x == null ? '' : show(x)).join(',') : v.$el ? `[object HTMLElement]` : typeof v === 'object' ? '[object Object]' : String(v);
  const logv = v => typeof v === 'string' ? v : Array.isArray(v) || (v && typeof v === 'object' && !v.$el && !v.$host) ? JSON.stringify(v) : show(v);
  const find = sel => { if (typeof sel !== 'string' || !sel.trim()) throw new JsErr('SyntaxError', `Failed to execute 'querySelector' on 'Document': '${sel}' is not a valid selector.`, 0); return query(doc.root, sel).filter(n => n.ix == null || n.ix < limit); };
  const documentO = { $host: 'document', querySelector: s => wrap(find(s)[0]) || null, querySelectorAll: s => find(s).map(wrap), getElementById: id => wrap(all(doc.root).find(n => n.attrs.id === id && (n.ix == null || n.ix < limit))) || null, createElement: t => wrap(mkEl(String(t).toLowerCase())), addEventListener: (ev, f) => listen(doc.root, ev, f) };
  Object.defineProperty(documentO, 'title', { enumerable: true, get: () => { const t = all(doc.root).find(n => n.tag === 'title'); return t ? flat(t) : ''; }, set: v => { const t = all(doc.root).find(n => n.tag === 'title'); if (t) setText(t, v); } });
  Object.defineProperty(documentO, 'body', { enumerable: true, get: () => wrap(body(doc)) });
  const mathO = { $host: 'Math' }; ['round', 'floor', 'ceil', 'max', 'min', 'abs', 'random'].forEach(k => { mathO[k] = Math[k]; });
  const con = lvl => (...a) => { logs.push({ lvl, msg: a.map(logv).join(' ') }); };
  const numO = Object.assign(v => Number(v && typeof v === 'object' ? NaN : v), { isNaN: Number.isNaN, isInteger: Number.isInteger });
  const globals = { document: documentO, Math: mathO, console: { $host: 'console', log: con('log'), warn: con('warn'), error: con('error'), info: con('log') }, Number: numO, String: v => show(v), parseInt: v => parseInt(v, 10), parseFloat: v => parseFloat(v), isNaN: v => isNaN(v), alert: v => { logs.push({ lvl: 'alert', msg: show(v) }); }, NaN };
  globals.window = { $host: 'window', addEventListener: (ev, f) => listen(doc.root, ev, f), document: documentO, alert: globals.alert };
  const top = { v: new Map(Object.entries(globals).map(([k, v]) => [k, { v, c: false }])), up: null };
  const scope = up => ({ v: new Map(), up }); const look = (s, n) => { for (let x = s; x; x = x.up) if (x.v.has(n)) return x.v.get(n); return null; };
  const define = (s, n, v, c, line, kind) => { if (s.v.has(n) && s.up !== null && kind !== 'var') throw new JsErr('SyntaxError', `Identifier '${n}' has already been declared`, line); s.v.set(n, { v, c }); };
  const get = (o, k, line) => {
    if (o == null) T(`Cannot read properties of ${o} (reading '${String(k)}')`, line);
    if (typeof o === 'string') return k === 'length' ? o.length : typeof k === 'number' ? o[k] : STR.includes(k) ? (...a) => o[k](...a) : undefined;
    if (typeof o === 'number') return k === 'toFixed' ? d => o.toFixed(d) : k === 'toString' ? () => String(o) : k === 'toLocaleString' ? () => o.toLocaleString('fr-FR') : undefined;
    if (Array.isArray(o)) return k === 'length' ? o.length : ARR.includes(k) ? (...a) => o[k](...a) : o[k];
    if (o.$el) return elGet(o.$el, k, line); if (o.$sty) return (o.$sty.sty || {})[camel(k)] || '';
    if (typeof o === 'function') return o === numO && has(o, k) ? o[k] : undefined;
    return typeof o === 'object' && has(o, k) ? o[k] : undefined; };
  const label = e => e.k === 'id' ? e.n : e.k === 'mem' ? label(e.o) + '.' + e.n : e.k === 'idx' ? label(e.o) + '[...]' : e.k === 'call' ? label(e.f) + '(...)' : '(intermediate value)';
  const fn = (f, s) => (...a) => { const c = scope(scope(s)); f.ps.forEach((n, k) => c.up.v.set(n, { v: a[k], c: false })); const r = run(f.b, c); return r && r.ret ? r.v : undefined; };
  const assign = (l, s, v, line) => { if (l.k === 'id') { const b = look(s, l.n); if (!b) throw new JsErr('ReferenceError', `${l.n} is not defined`, line); if (b.c) T('Assignment to constant variable.', line); b.v = v; return v; }
    const o = ev(l.o, s), k = l.k === 'mem' ? l.n : ev(l.n, s); if (o == null) T(`Cannot set properties of ${o} (setting '${k}')`, line);
    if (o.$el) elSet(o.$el, k, v); else if (o.$sty) { (o.$sty.sty = o.$sty.sty || {})[camel(k)] = show(v); } else if (o.$host === 'document' && k === 'title') documentO.title = v; else if (typeof o === 'object' && !o.$host && k !== '__proto__') o[k] = v; return v; };
  function ev(e, s) {
    if (++steps > MAX) throw new JsErr('Loop', 'Script arrêté : trop d\'instructions, sans doute une boucle sans fin.', e.line || 0);
    switch (e.k) {
      case 'lit': return e.v; case 'tpl': return e.parts.map(x => typeof x === 'string' ? x : show(ev(x, s))).join('');
      case 'id': { const b = look(s, e.n); if (!b) throw new JsErr('ReferenceError', `${e.n} is not defined`, e.line); if (b.tdz) throw new JsErr('ReferenceError', `Cannot access '${e.n}' before initialization`, e.line); return b.v; }
      case 'arr': return e.a.map(x => ev(x, s)); case 'obj': { const o = {}; e.a.forEach(([k, v]) => { if (k !== '__proto__') o[k] = ev(v, s); }); return o; }
      case 'fn': return fn(e, s); case 'cond': return ev(e.c, s) ? ev(e.a, s) : ev(e.b, s);
      case 'mem': { const o = ev(e.o, s); if (e.opt && o == null) return undefined; return get(o, e.n, e.line); } case 'idx': return get(ev(e.o, s), ev(e.n, s), e.line);
      case 'un': { if (e.op === 'typeof') { if (e.e.k === 'id' && !look(s, e.e.n)) return 'undefined'; const v = ev(e.e, s); return typeof v; } const v = ev(e.e, s); return e.op === '!' ? !v : e.op === '-' ? -v : +v; }
      case 'bin': { if (e.op === '&&') return ev(e.l, s) && ev(e.r, s); if (e.op === '||') return ev(e.l, s) || ev(e.r, s); if (e.op === '??') { const v = ev(e.l, s); return v == null ? ev(e.r, s) : v; }
        let a = ev(e.l, s), b = ev(e.r, s); if (e.op === '===') return a === b; if (e.op === '!==') return a !== b;
        if (a && typeof a === 'object') a = show(a); if (b && typeof b === 'object') b = show(b);
        switch (e.op) { case '+': return a + b; case '-': return a - b; case '*': return a * b; case '/': return a / b; case '%': return a % b; case '<': return a < b; case '>': return a > b; case '<=': return a <= b; case '>=': return a >= b; case '==': return a == b; case '!=': return a != b; } return undefined; } // eslint-disable-line eqeqeq
      case 'set': { if (e.op === '=') return assign(e.l, s, ev(e.r, s), e.line); const a = ev(e.l, s), b = ev(e.r, s); return assign(e.l, s, e.op === '+=' ? a + b : e.op === '-=' ? a - b : e.op === '*=' ? a * b : a / b, e.line); }
      case 'inc': { const a = Number(ev(e.l, s)), b = e.op === '++' ? a + 1 : a - 1; assign(e.l, s, b, e.line); return e.pre ? b : a; }
      case 'call': { const f = ev(e.f, s); if (e.f.opt && f === undefined) return undefined; if (typeof f !== 'function') T(`${label(e.f)} is not a function`, e.line); const a = e.a.map(x => ev(x, s)); try { return f(...a); } catch (x) { if (x instanceof JsErr) { if (!x.line) x.line = e.line; throw x; } throw new JsErr('TypeError', x.message, e.line); } }
      case 'new': throw new JsErr('ReferenceError', `${e.n} is not defined`, e.line);
    } return undefined; }
  function hoist(b, s) { b.forEach(x => { if (x.k === 'fdecl') s.v.set(x.n, { v: fn(x.f, s), c: false }); else if (x.k === 'decl' && x.kind !== 'var') x.ds.forEach(([n]) => { if (!s.v.has(n)) s.v.set(n, { v: undefined, tdz: true, c: false }); }); }); }
  function run(b, s) { hoist(b, s); for (const x of b) { const r = st(x, s); if (r) return r; } return null; }
  function st(x, s) {
    if (++steps > MAX) throw new JsErr('Loop', 'Script arrêté : trop d\'instructions, sans doute une boucle sans fin.', x.line);
    switch (x.k) {
      case 'expr': ev(x.e, s); return null; case 'fdecl': return null; case 'block': return run(x.b, scope(s)); case 'ret': return { ret: true, v: x.v ? ev(x.v, s) : undefined }; case 'brk': return { brk: true }; case 'cnt': return { cnt: true };
      case 'decl': x.ds.forEach(([n, v]) => { const val2 = v ? ev(v, s) : undefined, old = s.v.get(n); if (old && !old.tdz && x.kind !== 'var') define({ v: s.v, up: {} }, n, val2, 0, x.line, x.kind); s.v.set(n, { v: val2, c: x.kind === 'const' }); }); return null;
      case 'if': return ev(x.c, s) ? st(x.a, s) : x.b ? st(x.b, s) : null;
      case 'forof': { const it = ev(x.it, s); if (it == null || (typeof it !== 'string' && !Array.isArray(it))) T(`${label(x.it)} is not iterable`, x.line); for (const v of it) { const c = scope(s); c.v.set(x.n, { v, c: x.kind === 'const' }); const r = st(x.b, c); if (r && r.brk) break; if (r && r.ret) return r; } return null; }
      case 'for': { const c = scope(s); if (x.i) st(x.i, c); while (!x.c || ev(x.c, c)) { const r = st(x.b, c); if (r && r.brk) break; if (r && r.ret) return r; if (x.s) ev(x.s, c); if (++steps > MAX) throw new JsErr('Loop', 'Script arrêté : trop d\'instructions, sans doute une boucle sans fin.', x.line); } return null; }
    } return null; }
  // ---- événements
  function fire(n, ev2, extra) {
    const e = Object.assign({ $host: 'event', type: ev2, target: wrap(n), preventDefault: () => { stop.p = true; }, stopPropagation: () => { stop.s = true; } }, extra), stop = { p: false, s: false };
    steps = 0; for (let u = n; u && !stop.s; u = u.up) { const L = (on.get(u) || {})[ev2] || []; for (const f of L) { try { f(e); } catch (x) { fail(x, curFile); } } }
    return !stop.p; }
  const invalid = form => all(form).filter(n => ['input', 'select', 'textarea'].includes(n.tag)).filter(n => { const v = val(n), a = n.attrs, ck = n.chk != null ? n.chk : has(a, 'checked'); if (a.type === 'checkbox') return has(a, 'required') && !ck; if (has(a, 'required') && !v.trim()) return true; if (!v) return false; if (a.type === 'email') return !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); if (a.type === 'number') return isNaN(+v) || (a.min !== undefined && +v < +a.min) || (a.max !== undefined && +v > +a.max); return false; });
  // ---- chargement
  const sheets = [], scripts = []; let curFile = path;
  all(doc.root).forEach(n => {
    if (n.tag === 'link' && /stylesheet/i.test(n.attrs.rel || '') && files[n.attrs.href] != null) sheets.push(...parseCSS(files[n.attrs.href], n.attrs.href).rules);
    if (n.tag === 'style') sheets.push(...parseCSS(text({ t: 'el', tag: 'x', kids: n.kids }), path).rules);
    if (n.tag === 'script') { const f = n.attrs.src; scripts.push({ n, file: f || path, defer: !!f && has(n.attrs, 'defer'), src: f ? files[f] : n.kids.map(k => k.v).join(''), line: f ? 1 : (n.kids[0] || n).line }); } });
  sheets.forEach((r, k) => { r.order = k; });
  if (opt.scripts !== false) scripts.filter(s => !s.defer).concat(scripts.filter(s => s.defer)).forEach(s => {
    if (s.src == null) { errors.push({ file: path, line: s.n.line, name: 'Net', msg: `GET ${s.file} net::ERR_FILE_NOT_FOUND` }); return; }
    limit = s.defer ? Infinity : s.n.ix; curFile = s.file; steps = 0;
    try { run(parseJS(s.src, s.line), top); } catch (e) { fail(e, s.file); } });
  limit = Infinity;
  const css = () => styler(doc, sheets, opt.width || 1200); const q = s => query(doc.root, s)[0] || null; const el = s => typeof s === 'string' ? q(s) : s;
  return { doc, sheets, errors, logs, q, qa: s => query(doc.root, s), css, flat: s => { const n = el(s); return n ? flat(n) : ''; },
    visible: s => { const n = el(s); return !!n && css().shown(n); }, value: s => { const n = el(s); return n ? val(n) : ''; },
    type(s, v) { const n = el(s); if (!n) return false; n.val = String(v); fire(n, 'input'); fire(n, 'change'); return true; },
    check(s, v = true) { const n = el(s); if (!n) return false; n.chk = v; fire(n, 'input'); fire(n, 'change'); return true; },
    click(s) { const n = el(s); if (!n) return false; if (has(n.attrs, 'disabled')) return false; const go = fire(n, 'click'); if (go) { let f = n; while (f && f.tag !== 'form') f = f.up; if (f && (n.tag === 'button' ? (n.attrs.type || 'submit') === 'submit' : n.tag === 'input' && n.attrs.type === 'submit')) { const bad = invalid(f); if (bad.length && !has(f.attrs, 'novalidate')) { sent = 'invalid'; return true; } sent = fire(f, 'submit') ? 'sent' : 'prevented'; } } return true; },
    get sent() { return sent; }, invalid: s => invalid(el(s) || doc.root) };
}
W.js = { parse: parseJS, open: openPage, JsErr };

// ===================================================================== 5. projet de fichiers, images et aperçu isolé
const langOf = f => /\.html?$/.test(f) ? 'html' : /\.css$/.test(f) ? 'css' : /\.js$/.test(f) ? 'js' : 'txt';
/* Images du simulateur : dessinées ici en SVG, donc sans fichier externe ni question de droits. */
const ART = {
  stade: '<rect width="640" height="360" fill="#9fd3e6"/><path d="M0 210Q320 60 640 210V360H0z" fill="#3d4f57"/><path d="M40 230Q320 110 600 230L560 270H80z" fill="#cfd9dc"/><path d="M90 270h460l50 90H40z" fill="#2f9e5b"/><path d="M320 270v90M250 315a70 22 0 0 0 140 0a70 22 0 0 0-140 0" stroke="#fff" stroke-width="4" fill="none"/>',
  maillot: '<rect width="640" height="360" fill="#eef4f0"/><path d="M230 70l60-22q30 26 60 0l60 22 46 74-52 26-14-22v164H250V148l-14 22-52-26z" fill="#0b5d3b"/><path d="M250 190h140v26H250z" fill="#f2b705"/><path d="M290 48q30 26 60 0" stroke="#083f29" stroke-width="8" fill="none"/>',
  equipe: '<rect width="640" height="360" fill="#dfeee6"/><rect y="250" width="640" height="110" fill="#2f9e5b"/><g fill="#0b5d3b"><path d="M110 170h60v90h-60zM230 160h60v100h-60zM350 160h60v100h-60zM470 170h60v90h-60z"/></g><g fill="#c98f6b"><circle cx="140" cy="142" r="24"/><circle cx="260" cy="130" r="24"/><circle cx="380" cy="130" r="24"/><circle cx="500" cy="142" r="24"/></g><g fill="#22312a"><path d="M114 260h22v50h-22zM144 260h22v50h-22zM234 260h22v50h-22zM264 260h22v50h-22zM354 260h22v50h-22zM384 260h22v50h-22zM474 260h22v50h-22zM504 260h22v50h-22z"/></g>',
  supporters: '<rect width="640" height="360" fill="#26343b"/><g fill="#f2b705"><circle cx="90" cy="210" r="34"/><circle cx="250" cy="190" r="34"/><circle cx="410" cy="205" r="34"/><circle cx="560" cy="190" r="34"/></g><path d="M40 360q50-130 100 0M200 360q50-140 100 0M360 360q50-130 100 0M510 360q50-140 100 0" fill="#0b5d3b"/><path d="M60 110h520v34H60z" fill="#fff" opacity=".85"/>',
  plan: '<rect width="640" height="360" fill="#eef1ea"/><path d="M0 120h640M180 0v360M430 0v360M0 270h640" stroke="#fff" stroke-width="26"/><rect x="215" y="150" width="180" height="90" rx="40" fill="#2f9e5b"/><path d="M500 60a24 24 0 0 1 24 24q0 20-24 46q-24-26-24-46a24 24 0 0 1 24-24z" fill="#c43c2e"/>',
  logo: '<rect width="640" height="360" rx="0" fill="#0b5d3b"/><path d="M200 250l120-150 120 150" fill="none" stroke="#f2b705" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/><path d="M250 250h140" stroke="#fff" stroke-width="26" stroke-linecap="round"/>',
};
const svg = a => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">${ART[a] || ART.logo}</svg>`;
const artURI = a => 'data:image/svg+xml,' + encodeURIComponent(svg(a));
/* Document servi à l'iframe d'aperçu. Protections : attribut sandbox (pas de même origine), règle CSP qui bloque tout
   réseau, liens et formulaires interceptés, scripts retirés si l'interpréteur a détecté une boucle sans fin. */
function preview(files, path, opt = {}) {
  let src = files[path]; if (src == null) return `<!DOCTYPE html><meta charset="utf-8"><body style="font:16px sans-serif;padding:40px;color:#333"><h1>404 Not Found</h1><p>Aucune page à l'adresse /${esc(path)}</p>`;
  const late = []; const imgs = opt.images || {};
  src = src.replace(/<link\b[^>]*>/gi, m => { const h = /href\s*=\s*["']?([^"'\s>]+)/i.exec(m); return /stylesheet/i.test(m) && h ? (files[h[1]] != null ? `<style>${files[h[1]].replace(/<\/style/gi, '')}</style>` : '') : m; });
  src = src.replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi, (m, a, b) => { const s = /src\s*=\s*["']?([^"'\s>]+)/i.exec(a); if (opt.scripts === false) return ''; const code = s ? files[s[1]] : b; if (code == null) return ''; const t = `<script>${code.replace(/<\/script/gi, '<\\/script')}</script>`; if (s && /\bdefer\b/i.test(a)) { late.push(t); return ''; } return t; });
  src = src.replace(/(<img\b[^>]*?\ssrc\s*=\s*)(["']?)([^"'\s>]+)\2/gi, (m, a, q, f) => imgs[f] ? `${a}"${artURI(imgs[f])}"` : `${a}"data:,"`);
  const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'">`;
  const spy = opt.scripts === false ? '' : `<script>(function(){var P=function(o){o.btsweb=1;parent.postMessage(o,'*')};['log','warn','error'].forEach(function(k){var f=console[k];console[k]=function(){P({t:'log',l:k,m:[].map.call(arguments,function(x){try{return typeof x==='string'?x:JSON.stringify(x)}catch(e){return String(x)}}).join(' ')});f.apply(console,arguments)}});window.alert=function(m){P({t:'log',l:'alert',m:String(m)})};window.addEventListener('error',function(e){P({t:'log',l:'error',m:e.message})});document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href]');if(a){e.preventDefault();P({t:'nav',h:a.getAttribute('href')})}});document.addEventListener('submit',function(e){if(!e.defaultPrevented){e.preventDefault();P({t:'log',l:'log',m:'Formulaire envoyé au serveur.'})}});})()</script>`;
  const head = csp + spy; const tail = late.join('');
  src = /<head[^>]*>/i.test(src) ? src.replace(/<head[^>]*>/i, m => m + head) : /<!doctype[^>]*>/i.test(src) ? src.replace(/<!doctype[^>]*>/i, m => m + head) : head + src;
  return /<\/body\s*>/i.test(src) ? src.replace(/<\/body\s*>/i, m => tail + m) : src + tail;
}
/* Toutes les remarques d'un projet, fichier par fichier : validateur, éditeur et exécution des scripts. */
function problems(files) {
  const out = [];
  Object.keys(files).forEach(f => {
    const l = langOf(f), src = files[f];
    if (l === 'html') { const d = parseHTML(src); d.problems.forEach(p => out.push(Object.assign({ file: f }, p)));
      all(d.root).forEach(n => { const css = n.tag === 'link' && /stylesheet/i.test(n.attrs.rel || '') ? n.attrs.href : null, js = n.tag === 'script' ? n.attrs.src : null, x = css || js; if (x && files[x] == null) out.push({ file: f, line: n.line, sev: 'err', msg: `GET ${x} net::ERR_FILE_NOT_FOUND`, help: `La page demande le fichier ${x}, qui n'existe pas dans le projet. Vérifie son nom.` }); });
      openPage(files, f).errors.filter(e => e.name !== 'Net').forEach(e => out.push({ file: e.file, line: e.line, sev: 'err', msg: e.loop || e.name === 'Limite' ? e.msg : `Uncaught ${e.name}: ${e.msg}`, help: jsHelp(e), run: f })); }
    if (l === 'css') parseCSS(src, f).problems.forEach(p => out.push(p));
  });
  const seen = new Set(); return out.filter(p => { const k = p.file + p.line + p.msg; if (seen.has(k)) return false; seen.add(k); return true; });
}
function jsHelp(e) {
  if (e.loop) return 'Vérifie la condition de ta boucle : elle ne devient jamais fausse. L\'aperçu a retiré le script pour ne pas bloquer ton navigateur.';
  if (e.name === 'Limite') return 'Utilise les tournures vues dans le cours : const, let, function, if, for…of, querySelector, addEventListener.';
  if (/is not defined/.test(e.msg)) return 'Ce nom n\'existe pas : faute de frappe, ou variable jamais créée. Les majuscules comptent.';
  if (/of null/.test(e.msg)) return 'querySelector n\'a rien trouvé et a répondu null. Compare le sélecteur avec la page, ou ajoute defer à la balise script.';
  if (/of undefined/.test(e.msg)) return 'Tu lis une information dans quelque chose qui n\'existe pas : regarde le nom juste avant le point.';
  if (/constant variable/.test(e.msg)) return 'Une valeur créée avec const ne change plus. Utilise let si elle doit changer.';
  if (/is not a function/.test(e.msg)) return 'Le nom avant les parenthèses n\'est pas une fonction : vérifie son orthographe.';
  if (e.name === 'SyntaxError') return 'La ponctuation ne tombe pas juste : parenthèse, accolade, guillemet ou point-virgule. Regarde cette ligne et celle d\'avant.';
  return 'Lis la ligne indiquée et celle d\'avant.';
}
W.site = { langOf, preview, problems, artURI, svg, ART };

// ===================================================================== 6. audit d'une page
const VAGUE = /^(ici|cliquez ici|clique ici|cliquer ici|en savoir plus|lire la suite|plus|voir|lien|suite)\W*$/;
/* ctx : { files, path, exists(href), images: {src: {ko, ext}}, width } ; chaque contrôle renvoie les éléments fautifs. */
function audit(pg, ctx = {}) {
  const N = all(pg.doc.root), S = pg.css(), out = [], b = body(pg.doc);
  const add = (id, cat, t, bad, help, w = 1) => out.push({ id, cat, t, ok: !bad.length, bad: bad.map(x => typeof x === 'string' ? { txt: x } : x), help, w });
  const at = n => ({ txt: `<${n.tag}> ligne ${n.line}`, line: n.line });
  const html = N.find(n => n.tag === 'html'), title = N.find(n => n.tag === 'title'), desc = N.find(n => n.tag === 'meta' && (n.attrs.name || '').toLowerCase() === 'description'), H = N.filter(n => /^h[1-6]$/.test(n.tag)), h1 = H.filter(n => n.tag === 'h1');
  // accessibilité
  add('lang', 'a11y', 'La langue de la page est indiquée', html && /^[a-z]{2}/i.test(html.attrs.lang || '') ? [] : ['<html> sans lang'], 'Écris <html lang="fr"> : le lecteur d\'écran choisit la bonne prononciation.');
  add('alt', 'a11y', 'Chaque image a un texte alternatif', N.filter(n => n.tag === 'img' && (!has(n.attrs, 'alt') || /\.(jpe?g|png|webp|svg)$/i.test(n.attrs.alt) || /^(image|photo|img)$/i.test(n.attrs.alt.trim()))).map(at), 'alt décrit l\'image en quelques mots. Une image décorative porte alt="" (vide).', 3);
  const low = []; N.forEach(n => { if (!ownText(n) || !S.shown(n) || ['option', 'title'].includes(n.tag)) return; const s = S.get(n), c = W.css.hex(s.color || '#000'), g = S.bg(n); if (!c) return; const r = contrast(c, g), big = parseFloat(s['font-size']) >= 24 || (parseFloat(s['font-size']) >= 18.66 && /bold|[6-9]00/.test(s['font-weight'] || '')); if (r < (big ? 3 : 4.5)) low.push({ txt: `« ${flat(n).slice(0, 32)} » : ${String(r).replace('.', ',')}:1 au lieu de ${big ? '3' : '4,5'}:1 (${c} sur ${g})`, line: n.line, r }); });
  add('contrast', 'a11y', 'Les textes sont assez contrastés', low, 'Rapport de contraste minimal : 4,5:1 pour un texte courant, 3:1 pour un grand texte.', 3);
  const labs = N.filter(n => n.tag === 'label'); const labelled = n => has(n.attrs, 'aria-label') || labs.some(l => (n.attrs.id && l.attrs.for === n.attrs.id && flat(l)) || (all(l).includes(n) && flat(l)));
  add('label', 'a11y', 'Chaque champ de formulaire a une étiquette', N.filter(n => ['input', 'select', 'textarea'].includes(n.tag) && !['hidden', 'submit', 'button'].includes(n.attrs.type) && !labelled(n)).map(at), 'Relie <label for="x"> au champ id="x".', 2);
  add('order', 'a11y', 'Les titres se suivent sans saut de niveau', H.filter((n, k) => k && +n.tag[1] > +H[k - 1].tag[1] + 1).map(at), 'Après un h2 vient un h3, pas un h4.');
  add('link', 'a11y', 'Chaque lien dit où il mène', N.filter(n => n.tag === 'a' && has(n.attrs, 'href') && (VAGUE.test(norm(flat(n))) || (!flat(n) && !all(n).some(x => x.tag === 'img' && x.attrs.alt)))).map(n => ({ txt: `« ${flat(n)} » ligne ${n.line}`, line: n.line })), '« Cliquez ici » ne veut rien dire hors contexte. Écris « Voir les horaires ».', 2);
  // référencement
  const tl = title ? flat(title) : ''; add('title', 'seo', 'Le titre de page existe et reste court', tl.length >= 10 && tl.length <= 65 ? [] : [tl ? `${tl.length} caractères` : 'aucun <title>'], 'Entre 10 et 65 caractères environ, propre à chaque page : c\'est le lien bleu des résultats.', 2);
  const dl = desc ? (desc.attrs.content || '').trim() : ''; add('desc', 'seo', 'Une description résume la page', dl.length >= 50 && dl.length <= 160 ? [] : [dl ? `${dl.length} caractères` : 'aucune meta description'], 'Une ou deux phrases, de 50 à 160 caractères environ : le moteur l\'affiche souvent sous le lien.', 2);
  add('h1', 'seo', 'La page a un seul titre principal', h1.length === 1 && flat(h1[0]) ? [] : [`${h1.length} balise(s) h1`], 'Un <h1> par page, qui dit de quoi elle parle.', 2);
  const rb = N.find(n => n.tag === 'meta' && (n.attrs.name || '').toLowerCase() === 'robots'); add('index', 'seo', 'La page peut être indexée', rb && /noindex/i.test(rb.attrs.content || '') ? ['meta robots noindex'] : [], 'noindex demande aux moteurs de ne pas montrer cette page.', 3);
  // bonnes pratiques
  add('doctype', 'best', 'Le document commence par <!DOCTYPE html>', pg.doc.doctype ? [] : ['doctype absent'], 'Sans lui, le navigateur imite de vieilles habitudes d\'affichage.');
  add('viewport', 'best', 'La page s\'adapte au téléphone', N.some(n => n.tag === 'meta' && n.attrs.name === 'viewport' && /width=device-width/.test(n.attrs.content || '')) ? [] : ['meta viewport absente'], 'Ajoute <meta name="viewport" content="width=device-width, initial-scale=1">.', 2);
  if (ctx.exists) add('dead', 'best', 'Aucun lien interne n\'est mort', N.filter(n => n.tag === 'a' && has(n.attrs, 'href') && !/^(https?:|mailto:|tel:|#)/.test(n.attrs.href) && !ctx.exists(n.attrs.href)).map(n => ({ txt: `${n.attrs.href} ligne ${n.line}`, line: n.line })), 'Le lien mène à une page qui n\'existe pas : erreur 404.', 2);
  if (ctx.images) add('weight', 'best', 'Les images sont légères', N.filter(n => n.tag === 'img' && ctx.images[n.attrs.src] && ctx.images[n.attrs.src].ko > 500).map(n => ({ txt: `${n.attrs.src} : ${fr(ctx.images[n.attrs.src].ko)} Ko`, line: n.line })), 'Au-delà de 500 Ko, redimensionne et convertis en WebP.');
  add('script', 'best', 'Aucune erreur JavaScript', pg.errors.map(e => ({ txt: `${e.name}: ${e.msg}`, line: e.line })), 'Ouvre l\'onglet Problèmes pour trouver la ligne.', 2);
  add('legal', 'best', 'Un lien mène aux mentions légales', N.some(n => n.tag === 'a' && /mentions? legales?/.test(norm(flat(n))) && has(n.attrs, 'href')) || ctx.isLegal ? [] : ['aucun lien'], 'Obligatoire et accessible depuis chaque page, le plus souvent en bas.');
  const score = cat => { const L = out.filter(x => x.cat === cat), t = L.reduce((a, x) => a + x.w, 0); return Math.round(100 * L.reduce((a, x) => a + (x.ok ? x.w : 0), 0) / (t || 1)); };
  return { rules: out, a11y: score('a11y'), seo: score('seo'), best: score('best'), get: id => out.find(x => x.id === id), ok: id => { const x = out.find(y => y.id === id); return !!x && x.ok; }, body: b };
}
W.audit = audit;

// ===================================================================== 7. CMS (structure et vocabulaire de WordPress en français)
/* Un contenu = { id, type: 'page'|'post', title, slug, status, author, cats, feat, blocks, seo, date }.
   Un bloc = { k: 'p'|'h'|'ul'|'img'|'btn'|'html', … }. Le rendu public est un vrai document HTML : l'audit et le moteur le relisent. */
const ROLES = {
  administrator: { n: 'Administrateur', d: 'Tout, y compris les extensions, les réglages et les comptes.' },
  editor: { n: 'Éditeur', d: 'Publie et modifie tous les contenus, y compris ceux des autres.' },
  author: { n: 'Auteur', d: 'Publie et modifie ses propres articles, et envoie des images.' },
  contributor: { n: 'Contributeur', d: 'Écrit ses propres articles, sans pouvoir les publier ni envoyer d\'image.' },
  subscriber: { n: 'Abonné', d: 'Lit et gère son profil, rien d\'autre.' },
};
const STATUS = { publish: 'Publié', draft: 'Brouillon', pending: 'En attente de relecture', trash: 'Corbeille' };
// Texte riche d'un paragraphe : on ne garde que les balises utiles
const cleanRich = h => { const walk = n => n.t === 'tx' ? esc(n.v).replace(/&#39;/g, "'").replace(/&quot;/g, '"') : ['script', 'style'].includes(n.tag) ? '' : ['a', 'strong', 'em', 'b', 'i'].includes(n.tag) ? (() => { const tag = { b: 'strong', i: 'em' }[n.tag] || n.tag; const at = tag === 'a' && n.attrs.href && !/^\s*javascript:/i.test(n.attrs.href) ? ` href="${esc(n.attrs.href)}"` : ''; return `<${tag}${at}>${n.kids.map(walk).join('')}</${tag}>`; })() : n.tag === 'br' ? '<br>' : n.kids.map(walk).join(''); return parseHTML(h).root.kids.map(walk).join(''); };
const C = W.cms = {
  ROLES, STATUS, cleanRich,
  p: (v) => ({ k: 'p', v }), h: (v, lv = 2) => ({ k: 'h', v, lv }), ul: (...v) => ({ k: 'ul', v: v.join('\n') }), img: (m, href) => ({ k: 'img', m, href }), btn: (v, href) => ({ k: 'btn', v, href }),
  list: (L, type, st) => L.cms.posts.filter(p => p.type === type && (st ? p.status === st : p.status !== 'trash')),
  get: (L, id) => L.cms.posts.find(p => p.id === id) || null,
  bySlug: (L, slug) => L.cms.posts.find(p => p.slug === slug && p.status !== 'trash') || null,
  media: (L, id) => L.cms.media.find(m => m.id === id) || null,
  user: (L, id) => L.cms.users.find(u => u.id === id) || null,
  slugOf: href => { let h = String(href || '').trim().replace(/^https?:\/\/(www\.)?aurora-sport\.fr/i, ''); h = h.split(/[?#]/)[0].replace(/^\/+|\/+$/g, ''); return h; },
  internal: href => !/^(mailto:|tel:|#)/i.test(href) && (!/^https?:/i.test(href) || /^https?:\/\/(www\.)?aurora-sport\.fr/i.test(href)),
  // À quoi répond le site pour une adresse ? 200, 301 (avec cible) ou 404
  resolve(L, href) {
    let slug = C.slugOf(href), hop = 0;
    const home = C.get(L, L.cms.set.home); if (slug === '') return home && home.status === 'publish' ? { code: 200, post: home } : { code: 404 };
    const p = L.cms.posts.find(x => x.slug === slug && x.status === 'publish'); if (p) return { code: 200, post: p };
    const red = C.plugin(L, 'redirect'); if (red && red.on) { let r = L.cms.redirects.find(x => C.slugOf(x.from) === slug); const first = r && r.to; while (r && hop++ < 5) { slug = C.slugOf(r.to); const t = slug === '' ? home : L.cms.posts.find(x => x.slug === slug && x.status === 'publish'); if (t) return { code: 301, to: first, post: t }; r = L.cms.redirects.find(x => C.slugOf(x.from) === slug); } }
    return { code: 404 };
  },
  plugin: (L, id) => L.cms.plugins.find(p => p.id === id) || null,
  save(L, d) { // enregistre une copie de travail d ; renvoie l'erreur éventuelle
    const t = String(d.title || '').trim(); if (!t) return 'Ajoute un titre avant d\'enregistrer.';
    let slug = slugify(d.slug || t), n = 2; const base = slug; while (L.cms.posts.some(p => p.id !== d.id && p.status !== 'trash' && p.slug === slug)) slug = base + '-' + n++;
    d.slug = slug; d.title = t; d.mod = L.now; let o = d.id ? C.get(L, d.id) : null;
    if (!o) { d.id = 'n' + (L.cms.seq = (L.cms.seq || 100) + 1); L.cms.posts.unshift(clone(d)); return ''; }
    o.revs = (o.revs || []).concat({ at: L.now, title: o.title, blocks: clone(o.blocks) }).slice(-5); const revs = o.revs; Object.assign(o, clone(d)); o.revs = revs; return '';
  },
  blank: (L, type) => ({ id: '', type, title: '', slug: '', status: 'draft', author: 'alternant', cats: [], feat: null, blocks: [C.p('')], seo: { title: '', desc: '', noindex: false }, date: L.now, mod: L.now }),
  addMedia(L, m) { const x = Object.assign({ id: 'm' + (L.cms.seq = (L.cms.seq || 100) + 1), alt: '', caption: '', at: L.now }, m); L.cms.media.unshift(x); return x; },
  seoTitle: (L, p) => { const on = C.plugin(L, 'seo'); return (on && on.on && p.seo && p.seo.title) || `${p.title} – ${L.cms.set.title}`; },
  // Page publique : document HTML complet, avec les styles du thème
  render(L, p, code) {
    const c = L.cms, th = c.theme, seo = C.plugin(L, 'seo'), so = seo && seo.on && p ? p.seo || {} : {}, M = id => C.media(L, id);
    const nav = m => c.menus[m].map(i => `<a href="${esc(i.to)}">${esc(i.label)}</a>`).join('');
    const B = b => b.k === 'p' ? `<p>${b.v}</p>` : b.k === 'h' ? `<h${b.lv || 2}>${esc(b.v)}</h${b.lv || 2}>` : b.k === 'ul' ? `<ul>${String(b.v).split('\n').filter(x => x.trim()).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : b.k === 'btn' ? `<p><a class="btn" href="${esc(b.href || '')}">${esc(b.v)}</a></p>` : b.k === 'html' ? b.v : b.k === 'img' ? (M(b.m) ? `<figure><img src="${esc(M(b.m).file)}" alt="${esc(b.alt != null ? b.alt : M(b.m).alt)}">${M(b.m).caption ? `<figcaption>${esc(M(b.m).caption)}</figcaption>` : ''}</figure>` : '') : '';
    const main = !p ? '<h1>Cette page est introuvable.</h1><p>Il semble que rien n\'ait été trouvé à cet emplacement.</p>'
      : `<h1>${esc(p.title)}</h1>${p.feat && M(p.feat) ? `<img class="feat" src="${esc(M(p.feat).file)}" alt="${esc(M(p.feat).alt)}">` : ''}${p.type === 'post' ? `<p class="meta">${W.fdate(p.date)}${p.cats.length ? ' · ' + p.cats.map(esc).join(', ') : ''}</p>` : ''}${p.blocks.map(B).join('\n')}${p.id === c.set.home ? '<h2>Dernières nouvelles</h2><ul>' + C.list(L, 'post', 'publish').slice(0, 4).map(x => `<li><a href="/${x.slug}/">${esc(x.title)}</a></li>`).join('') + '</ul>' : ''}${c.comments.filter(k => p.id === k.post && k.status === 'ok').map(k => `<blockquote><p><strong>${esc(k.who)}</strong> : ${esc(k.text)}</p>${k.reply ? `<p><strong>Aurora</strong> : ${esc(k.reply)}</p>` : ''}</blockquote>`).join('')}`;
    return `<!DOCTYPE html>\n<html lang="${esc(c.set.lang)}">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${esc(p ? C.seoTitle(L, p) : 'Page non trouvée – ' + c.set.title)}</title>\n${so.desc ? `<meta name="description" content="${esc(so.desc)}">\n` : ''}${c.set.noindex || so.noindex ? '<meta name="robots" content="noindex, nofollow">\n' : ''}<style>\nbody { margin: 0; font-family: ${th.font}, sans-serif; color: ${th.text}; background: ${th.bg}; line-height: 1.6; }\nheader, footer { background-color: ${th.accent}; color: ${th.onAccent}; padding: 14px 24px; }\nheader a, footer a { color: ${th.onAccent}; margin-right: 18px; }\n.site { font-size: 22px; font-weight: bold; }\nmain { max-width: 760px; margin: 0 auto; padding: 24px; }\nmain img { max-width: 100%; height: auto; border-radius: 6px; }\nmain a { color: ${th.link || th.accent}; }\nmain a.btn { display: inline-block; background-color: ${th.accent}; color: ${th.onAccent}; padding: 10px 18px; border-radius: 6px; text-decoration: none; }\n.meta { color: #5a6660; }\n.cookies { padding: 14px 24px; background-color: #f3f5f4; color: #22312a; }\n</style>\n</head>\n<body>\n<header><p class="site">${esc(c.set.title)}</p><p>${esc(c.set.tag)}</p><nav>${nav('main')}</nav></header>\n<main>\n${main}\n</main>\n<footer><nav>${nav('foot')}</nav><p>© 2026 ${esc(c.set.title)}</p></footer>\n</body>\n</html>`;
  },
  images: L => { const o = {}; L.cms.media.forEach(m => { o[m.file] = m; }); return o; },
  page: (L, p) => openPage({ p: C.render(L, p) }, 'p'),
  audit: (L, p) => audit(C.page(L, p), { exists: h => !C.internal(h) || C.resolve(L, h).code !== 404, images: C.images(L), isLegal: /mentions legales/.test(norm(p.title)) }),
  textOf: p => p.blocks.map(b => b.k === 'p' || b.k === 'html' ? flat(parseHTML(String(b.v || '')).root) : b.v || '').join(' '),
  usage: (L, mid) => L.cms.posts.filter(p => p.status !== 'trash' && (p.feat === mid || p.blocks.some(b => b.k === 'img' && b.m === mid))),
};

// ===================================================================== 8. moteur de recherche et console de recherche
const SITEMAP = 'wp-sitemap.xml';
const S = W.seo = {
  SITEMAP,
  // Le robot passe : il lit la page publique et met à jour l'index. C'est le seul moyen de changer ce que voit le moteur.
  crawl(L, href) {
    const slug = C.slugOf(href), r = C.resolve(L, '/' + slug), ix = L.seo.index;
    if (r.code === 404) { ix[slug] = { state: '404', at: L.now }; return ix[slug]; }
    if (r.code === 301) { ix[slug] = { state: '301', to: r.to, at: L.now }; return S.crawl(L, '/' + (r.post.id === L.cms.set.home ? '' : r.post.slug)); }
    const pg = C.page(L, r.post), a = C.audit(L, r.post), t = pg.q('title'), d = pg.q('meta[name="description"]');
    ix[slug] = { state: a.ok('index') ? 'ok' : 'noindex', title: flat(t), desc: d ? d.attrs.content : '', h1: pg.flat('h1'), text: flat(pg.q('main')).slice(0, 4000), at: L.now, alt: a.ok('alt') };
    return ix[slug];
  },
  sitemapState: L => L.cms.set.noindex ? { ok: false, n: 0, msg: 'Impossible de récupérer le sitemap' } : { ok: true, n: L.cms.posts.filter(p => p.status === 'publish' && !(p.seo || {}).noindex).length, msg: 'Opération effectuée' },
  submit(L, url) { const u = String(url || '').trim().replace(/^https?:\/\/(www\.)?aurora-sport\.fr\//i, '').replace(/^\//, ''); if (!u) return 'Indique l\'adresse du sitemap.';
    const st = u === SITEMAP ? S.sitemapState(L) : { ok: false, n: 0, msg: 'Impossible de récupérer le sitemap' };
    L.seo.maps = L.seo.maps.filter(m => m.url !== u).concat({ url: u, at: L.now, ok: st.ok, n: st.n, msg: st.msg });
    if (st.ok) L.cms.posts.filter(p => p.status === 'publish').forEach(p => S.crawl(L, '/' + (p.id === L.cms.set.home ? '' : p.slug))); return ''; },
  // Classement simplifié, assumé comme tel : mots de la requête dans le titre, le h1, puis le texte. Un vrai moteur croise des centaines de signaux.
  search(L, q) {
    const Q = words(q).filter(w => w.length > 2 && !['les', 'des', 'une', 'pour', 'dans', 'sur', 'aux'].includes(w)); if (!Q.length) return [];
    const near = (w, set) => set.some(x => x === w || (w.length > 4 && x.replace(/s$/, '') === w.replace(/s$/, '')));
    const score = e => { const t = words(e.title), h = words(e.h1), b = words(e.text); let s = 0; Q.forEach(w => { if (near(w, t)) s += 5; if (near(w, h)) s += 3; if (near(w, b)) s += 1.5; }); return s / Q.length; };
    const mine = Object.entries(L.seo.index).filter(([, e]) => e.state === 'ok').map(([slug, e]) => ({ mine: true, url: 'www.aurora-sport.fr' + (slug ? ' › ' + slug : ''), slug, title: e.title, desc: e.desc || e.text.slice(0, 150) + '…', s: score(e) + (e.desc ? 0.2 : 0) }));
    return mine.concat((L.seo.rivals || []).map(r => ({ url: r.url, title: r.title, desc: r.desc, s: score({ title: r.title, h1: r.title, text: r.desc }) * 0.82 }))).filter(r => r.s > 0.9).sort((a, b) => b.s - a.s).slice(0, 8);
  },
  rank(L, q, slug) { const R = S.search(L, q), k = R.findIndex(r => r.mine && (slug == null || r.slug === slug)); return k < 0 ? 0 : k + 1; },
};

// ===================================================================== 9. mesure d'audience (vocabulaire de Matomo)
const A = W.stats = {
  CH: ['Moteurs de recherche', 'Entrées directes', 'Réseaux sociaux', 'Sites web', 'Campagnes'],
  /* Série quotidienne déterministe : creux en semaine, pointe les jours de match. Les totaux affichés sont la somme des jours. */
  month(key) {
    const M = { '2026-11': { n: 30, base: 180.6, seed: 43, match: [7, 21], mix: [46, 24, 14, 12, 4], bounce: 52, act: 2.6, dur: 118, mob: 61 }, '2026-12': { n: 31, base: 189.14, seed: 87, match: [5, 19], mix: [37, 21, 27, 9, 6], bounce: 58, act: 2.3, dur: 101, mob: 68 } }[key];
    if (!M) return null; const r = rng(M.seed), y = +key.slice(0, 4), m = +key.slice(5) - 1;
    const days = Array.from({ length: M.n }, (_, k) => { const wd = new Date(Date.UTC(y, m, k + 1)).getUTCDay(); return Math.round(M.base * (wd === 0 || wd === 6 ? 1.3 : 1) * (M.match.includes(k + 1) ? 2.9 : M.match.includes(k + 2) ? 1.7 : 1) * (0.88 + r() * 0.24)); });
    const visits = days.reduce((a, b) => a + b, 0), ch = M.mix.map(x => Math.round(visits * x / 100)); ch[0] += visits - ch.reduce((a, b) => a + b, 0);
    const pg = [['/billetterie/', 0.31, key === '2026-12' ? 64 : 47], ['/', 0.27, 44], ['/infos-pratiques/', 0.16, 71], ['/boutique/', 0.12, 39], ['/le-stade/', 0.08, 55], ['/contact/', 0.06, 62]].map(([u, k, out]) => ({ u, v: Math.round(visits * M.act * k), out }));
    return { key, days, match: M.match, visits, uniq: Math.round(visits * 0.71), bounce: M.bounce, act: M.act, dur: M.dur, mob: M.mob, ch, pages: pg, views: Math.round(visits * M.act) };
  },
  // Mesure d'audience sans consentement, d'après la CNIL : rec absent = condition de l'exemption, rec: 1 = recommandation
  cnil(L) { const p = L.stats.priv, conf = L.cms.posts.find(x => x.status === 'publish' && /confidentialite/.test(norm(x.title))), t = conf ? norm(C.textOf(conf)) : '';
    return [{ id: 'ip', ok: p.ip >= 1, t: 'Statistiques anonymes : au moins le dernier octet de l\'adresse IP est effacé' }, { id: 'cross', ok: !p.cross, t: 'Aucun recoupement avec d\'autres sites ou fichiers' }, { id: 'cookie', rec: 1, ok: p.cookie <= 13, t: 'Durée de vie du traceur : 13 mois au plus' }, { id: 'keep', rec: 1, ok: p.keep <= 25, t: 'Données conservées 25 mois au plus' }, { id: 'info', rec: 1, ok: /mesure d'audience/.test(t) && /matomo/.test(t), t: 'Visiteurs informés dans la politique de confidentialité (outil et finalité)' }]; },
  campaign(url, name, source) { const u = String(url || '').trim().replace(/[?#].*$/, ''), n = slugify(name), s = slugify(source); if (!/^https:\/\/www\.aurora-sport\.fr\//.test(u)) return { err: 'L\'adresse doit commencer par https://www.aurora-sport.fr/' }; if (!n) return { err: 'Donne un nom à la campagne.' }; return { url: `${u}?mtm_campaign=${n}${s ? '&mtm_source=' + s : ''}`, name: n, source: s, page: C.slugOf(u) }; },
};

// ===================================================================== 10. avis et réputation
const MOTIFS = { fake: 'Avis faux ou publié par un concurrent', off: 'Hors sujet', insult: 'Propos injurieux ou haineux', priv: 'Informations personnelles', neg: 'Avis négatif qui ne me plaît pas' };
const R = W.rep = {
  MOTIFS,
  get: (L, id) => L.rep.reviews.find(r => r.id === id),
  // Relecture d'une réponse publique : ce qu'un responsable vérifierait avant de l'envoyer
  check(txt, r) {
    const t = norm(txt), who = words(r.who)[0];
    return [
      { id: 'len', ok: t.length >= 60 && t.length <= 700, t: 'Quelques phrases, ni deux mots ni un roman (60 à 700 signes)' },
      { id: 'hi', ok: /^(bonjour|bonsoir)/.test(t), t: 'Elle salue la personne' },
      { id: 'ack', ok: /(merci|desole|excuse|regret|navre|comprenons|comprends)/.test(t), t: 'Elle remercie ou présente des excuses' },
      { id: 'fact', ok: (r.keys || []).length === 0 || r.keys.some(k => t.includes(norm(k))), t: 'Elle reprend le problème précis de l\'avis' },
      { id: 'next', ok: /(contact|ecri|appel|solution|rembours|echang|corrig|service|suite|reserv|ouvert|retabli)/.test(t), t: 'Elle propose une suite concrète' },
      { id: 'priv', ok: !/(commande n|n° ?\d|\b0[1-9]([ .]?\d\d){4}\b|[\w.]+@(?!aurora-sport\.fr)[\w.]+)/.test(t), t: 'Elle ne dévoile aucune donnée du client (téléphone, adresse, numéro de commande)' },
      { id: 'calm', ok: !/(menteu|ridicule|n'importe quoi|votre faute|mauvaise foi|idiot|honte|avocat|porter plainte)/.test(t) && !/!!/.test(txt) && txt !== txt.toUpperCase(), t: 'Elle reste calme : ni reproche, ni menace, ni majuscules criées' },
    ].concat(who ? [] : []);
  },
  good: (txt, r) => R.check(txt, r).every(x => x.ok),
  score: L => { const v = L.rep.reviews.filter(r => !r.gone); return v.length ? Math.round(v.reduce((a, r) => a + r.stars, 0) / v.length * 10) / 10 : 0; },
};

// ===================================================================== 11. scénario commun, état, sauvegarde
const NOW = Date.UTC(2027, 0, 4, 8, 30); // lundi 4 janvier 2027, 9 h 30 à Paris
const DAY = 86400000, MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
W.fdate = t => { const d = new Date(t); return `${d.getUTCDate() === 1 ? '1er' : d.getUTCDate()} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
W.NOW = NOW; W.DAY = DAY;
/* Fiche de la société : l'entreprise, les numéros et les adresses sont fictifs. */
W.CO = { nom: 'Aurora', forme: 'SAS', capital: '250 000 €', siege: '12 avenue du Stade, 75000 Paris', rcs: 'RCS Paris 900 000 017', tel: '01 99 00 12 00', mail: 'contact@aurora-sport.fr', dir: 'Gérard Blanc', host: 'Ondalis SAS', hostAdr: '8 rue des Câbles, 69000 Lyon', hostTel: '04 65 71 20 00' };
/* Mentions légales : ce que la page publiée contient vraiment, comparé à la fiche de la société. */
W.legal = L => {
  const O = W.CO, p = L.cms.posts.find(x => x.status === 'publish' && /mentions legales/.test(norm(x.title))), t = p ? norm(C.textOf(p)) : '', d = t.replace(/[ .]/g, '');
  const n = x => norm(x), dg = x => String(x).replace(/\D/g, '');
  return { page: p, items: [
    { id: 'nom', ok: /\baurora\b/.test(t) && /\bsas\b/.test(t), t: 'Dénomination et forme : Aurora, SAS' }, { id: 'cap', ok: d.includes('250000') && /capital/.test(t), t: 'Montant du capital social' },
    { id: 'siege', ok: t.includes(n('12 avenue du Stade')) && t.includes('75000'), t: 'Adresse du siège social' }, { id: 'rcs', ok: d.includes(dg(O.rcs)), t: 'Numéro d\'inscription au registre (RCS)' },
    { id: 'tel', ok: d.includes(dg(O.tel)), t: 'Numéro de téléphone' }, { id: 'dir', ok: t.includes(n(O.dir)) && /(directeur|directrice) de la publication/.test(t), t: 'Directeur de la publication, nommé' },
    { id: 'host', ok: t.includes('ondalis') && t.includes(n('8 rue des Câbles')) && d.includes(dg(O.hostTel)) && /heberge/.test(t), t: 'Hébergeur : nom, adresse et téléphone' }],
    linked: !!p && L.cms.menus.foot.some(i => C.internal(i.to) && C.resolve(L, i.to).post === p) };
};
const EV = (L, t, d) => { L.ev.push(Object.assign({ t }, d)); if (L.ev.length > 400) L.ev.shift(); };
W.ev = EV; W.did = (L, t, f) => L.ev.some(e => e.t === t && (!f || f(e)));

function baseCMS() {
  const { p, h, ul, img, btn } = C, mk = (id, type, title, slug, blocks, x) => Object.assign({ id, type, title, slug, status: 'publish', author: 'emma', cats: [], feat: null, blocks, seo: { title: '', desc: '', noindex: false }, date: NOW - 40 * DAY, mod: NOW - 40 * DAY }, x);
  return {
    set: { title: 'Aurora', tag: 'Le club, le stade, la boutique', noindex: false, home: 'pg-home', lang: 'fr-FR', perma: 'postname', comments: true, register: false, privacy: '' },
    theme: { name: 'Tribune', accent: '#0b5d3b', onAccent: '#ffffff', link: '#0b5d3b', text: '#22312a', bg: '#ffffff', font: 'Verdana' },
    menus: { main: [{ label: 'Accueil', to: '/' }, { label: 'Le stade', to: '/le-stade/' }, { label: 'Billetterie', to: '/billetterie/' }, { label: 'Boutique', to: '/boutique/' }, { label: 'Contact', to: '/contact/' }], foot: [{ label: 'Contact', to: '/contact/' }] },
    cats: ['Actualités', 'Matchs', 'Boutique'],
    posts: [
      mk('pg-home', 'page', 'Bienvenue chez Aurora', 'accueil', [img('m-stade'), p('Aurora fait vivre le sport à Paris : un club, un stade de 8 000 places et une boutique.'), h('Venir au stade'), p('Tout pour préparer ta visite se trouve sur la page <a href="/infos-pratiques/">Infos pratiques</a>.'), btn('Voir la billetterie', '/billetterie/')]),
      mk('pg-stade', 'page', 'Le stade', 'le-stade', [img('m-stade'), p('Le stade Aurora accueille 8 000 spectateurs. Il a été rénové en 2021.'), h('Visiter'), p('Les visites guidées partent le mercredi et le samedi à 14 h.')]),
      mk('pg-info', 'page', 'Infos pratiques', 'infos-pratiques', [img('m-plan'), h('Horaires d\'ouverture'), ul('Du lundi au vendredi : de 9 h à 18 h', 'Le samedi : de 10 h à 17 h', 'Les jours de match : ouverture deux heures avant'), h('Accès'), p('Tramway, arrêt « Stade ». Parking de 400 places, dont 20 places réservées aux personnes à mobilité réduite.')]),
      mk('pg-billet', 'page', 'Billetterie', 'billetterie', [p('Les billets sont en vente dix jours avant chaque match.'), h('Tarifs'), ul('Tribune nord : 15 €', 'Tribune est : 22 €', 'Moins de 12 ans : 8 €'), btn('Nous contacter', '/contact/')]),
      mk('pg-shop', 'page', 'Boutique', 'boutique', [img('m-maillot'), p('Le maillot de la saison est disponible en boutique, au pied de la tribune est.')]),
      mk('pg-contact', 'page', 'Contact', 'contact', [p('Écris à contact@aurora-sport.fr ou appelle le 01 99 00 12 00.'), p('Aurora, 12 avenue du Stade, 75000 Paris.')]),
      mk('po-1', 'post', 'Le stade passe à l\'éclairage basse consommation', 'eclairage-basse-consommation', [p('Les 96 projecteurs du stade ont été remplacés. La facture d\'électricité baisse d\'un tiers.')], { cats: ['Actualités'], date: NOW - 18 * DAY }),
      mk('po-2', 'post', 'Match du 21 novembre : le résumé', 'match-21-novembre', [p('Aurora s\'impose 3 à 1 devant 6 200 spectateurs.')], { cats: ['Matchs'], feat: 'm-equipe', date: NOW - 15 * DAY }),
    ],
    media: [
      { id: 'm-stade', file: 'stade.webp', art: 'stade', title: 'Le stade', alt: 'Le stade Aurora vu depuis la tribune nord', caption: '', ko: 180, src: 'Photo prise par Emma, service communication', lic: 'interne', at: NOW - 90 * DAY },
      { id: 'm-maillot', file: 'maillot-2026.webp', art: 'maillot', title: 'Maillot 2026', alt: 'Maillot vert Aurora à bande jaune, saison 2026', caption: '', ko: 95, src: 'Photo prise par Emma, service communication', lic: 'interne', at: NOW - 80 * DAY },
      { id: 'm-equipe', file: 'equipe.webp', art: 'equipe', title: 'L\'équipe', alt: 'Quatre joueurs Aurora alignés sur la pelouse', caption: '', ko: 210, src: 'Photo du club, autorisations signées par les joueurs', lic: 'interne', at: NOW - 60 * DAY },
      { id: 'm-plan', file: 'plan-acces.webp', art: 'plan', title: 'Plan d\'accès', alt: 'Plan d\'accès : le stade est entre l\'avenue du Stade et l\'arrêt de tramway', caption: '', ko: 60, src: 'Dessin du service communication', lic: 'interne', at: NOW - 60 * DAY },
    ],
    users: [
      { id: 'emma', login: 'emma', name: 'Emma (communication)', mail: 'communication@aurora-sport.fr', role: 'editor', twofa: true }, { id: 'karim', login: 'karim', name: 'Karim (DSI)', mail: 'karim@aurora-sport.fr', role: 'administrator', twofa: true },
      { id: 'alternant', login: 'alternant', name: 'Toi (alternance)', mail: 'alternant@aurora-sport.fr', role: 'administrator', twofa: true }, { id: 'thomas', login: 'thomas', name: 'Thomas (commercial)', mail: 'thomas@aurora-sport.fr', role: 'subscriber', twofa: false },
    ],
    comments: [],
    plugins: [
      { id: 'seo', name: 'Titres et descriptions', on: true, ver: '4.2', next: '', d: 'Ajoute à chaque page un titre et une description pour les moteurs de recherche.' },
      { id: 'redirect', name: 'Redirections', on: true, ver: '2.8', next: '', d: 'Envoie les visiteurs d\'une ancienne adresse vers la nouvelle (code 301).' },
      { id: 'matomo', name: 'Mesure d\'audience Matomo', on: true, ver: '5.1', next: '', d: 'Relie le site à l\'outil de mesure d\'audience hébergé par Aurora.' },
      { id: 'slider', name: 'Diaporama 3D', on: false, ver: '1.0', next: '', d: 'Diaporama animé. Dernière mise à jour il y a 4 ans.', old: true },
    ],
    redirects: [], seq: 100,
  };
}
function createLab(spec) {
  const L = { lab: spec.id, v: 1, now: NOW, ev: [], ui: { route: null }, desks: spec.desks || ['code', 'dossier'],
    code: { files: {}, online: {}, images: {}, host: 'club.aurora-sport.fr', pubs: 0 }, cms: baseCMS(),
    seo: { index: {}, maps: [], rivals: [], perf: [] }, stats: { priv: { ip: 2, cookie: 13, keep: 25, cross: false }, camps: [] },
    rep: { reviews: [], proofs: [], domains: [] }, docs: spec.docs || [], form: {}, notes: { fait: '', pourquoi: '', verif: '' } };
  L.cms.posts.filter(p => p.status === 'publish').forEach(p => S.crawl(L, '/' + (p.id === L.cms.set.home ? '' : p.slug)));
  if (spec.setup) spec.setup(L, W);
  return L;
}
const snapshot = L => JSON.stringify(L);
function restore(spec, s) { const d = typeof s === 'string' ? JSON.parse(s) : clone(s); const L = createLab(spec); Object.keys(d).forEach(k => { L[k] = d[k]; }); L.docs = spec.docs || []; L.desks = spec.desks || L.desks; return L; }
/* Mise en ligne du site écrit à la main : copie des fichiers de travail vers le serveur. */
W.publish = L => { L.code.online = clone(L.code.files); L.code.pubs++; EV(L, 'publish', { err: problems(L.code.files).filter(p => p.sev === 'err').length }); };
W.synced = L => Object.keys(Object.assign({}, L.code.files, L.code.online)).every(f => L.code.online[f] === L.code.files[f]);
W.open = (L, f, o) => openPage(L.code.files, f, o);
W.fileAudit = (L, f, files = L.code.files) => audit(openPage(files, f), { exists: h => { const x = h.split(/[?#]/)[0].replace(/^\.?\//, '') || 'index.html'; return files[x] != null; }, images: L.code.images, isLegal: /mentions/.test(f) });
W.traced = L => ['fait', 'pourquoi', 'verif'].every(k => words(L.notes[k]).length >= 5);
Object.assign(W, { createLab, snapshot, restore });
W.api = { W, set: (L, f, src) => { L.code.files[f] = src; }, note: (L, a, b, c) => { L.notes = { fait: a, pourquoi: b, verif: c }; } };
})(typeof window !== 'undefined' ? window : globalThis);

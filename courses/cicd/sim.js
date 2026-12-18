/* Uptime · Ansible et CI/CD — modèle du monde (sans DOM). Poste d'administration adm-ql01 (quentin), dépôt
   ~/infra-serveurs (git, remote GitLab gitlab.aurora.local:infra/serveurs), serveurs gérés : recette (web-rec01,
   pg-recette) et production (web01, web02, pg01, srv-fichiers01 sous Windows Server 2025).
   Contenu : système de fichiers, analyseur YAML (erreurs PyYAML pour Ansible, Psych pour GitLab), moteur Jinja2,
   moteur Ansible (inventaires, variables, playbooks, rôles, modules, --check --diff, serial, vault, lint, galaxy),
   git, et le modèle GitLab (validation de .gitlab-ci.yml, rules, pipelines, tâches, variables, environnements,
   approbations, runners). Le terminal (engine.js) et la console GitLab (console.js) partagent l'état L. */
(function (G) {
'use strict';
const CD = G.CICD = {};
const HOME = CD.HOME = '/home/quentin';
const REPO = CD.REPO = HOME + '/infra-serveurs';
const clone = o => o == null ? o : JSON.parse(JSON.stringify(o));
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
// empreinte déterministe (FNV-1a étendue) : identifiants de commits, chiffrement vault simulé, ids de jobs
function hash(s, n = 40) { let out = ''; let h1 = 0x811c9dc5, k = 0; s = String(s); while (out.length < n) { for (let i = 0; i < s.length; i++) { h1 ^= s.charCodeAt(i) + k; h1 = Math.imul(h1, 16777619) >>> 0; } out += (h1 >>> 0).toString(16).padStart(8, '0'); k++; } return out.slice(0, n); }
CD.util = { clone, pad, lpad, isObj, own, hash };

// ===================================================================== chemins et système de fichiers
const P = {
  norm(p) { const abs = p.startsWith('/'); const out = []; for (const s of p.split('/')) { if (!s || s === '.') continue; if (s === '..') out.pop(); else out.push(s); } return (abs ? '/' : '') + out.join('/') || (abs ? '/' : '.'); },
  join(base, p) { if (!p) return P.norm(base); if (p === '~') return HOME; if (p.startsWith('~/')) return P.norm(HOME + p.slice(1)); return P.norm(p.startsWith('/') ? p : base + '/' + p); },
  dir(p) { const i = p.lastIndexOf('/'); return i <= 0 ? '/' : p.slice(0, i); },
  base(p) { return p.slice(p.lastIndexOf('/') + 1); },
  rel(from, p) { if (p === from) return '.'; if (p.startsWith(from + '/')) return p.slice(from.length + 1); return p; },
  ext(p) { const b = P.base(p); const i = b.lastIndexOf('.'); return i > 0 ? b.slice(i) : ''; },
};
// fs = { '/chemin': { t: 'f'|'d'|'l', c: 'contenu', m: '0644', to: 'cible lien' } }
const FS = {
  get: (fs, p) => fs[p] || null,
  isDir: (fs, p) => p === '/' || !!(fs[p] && fs[p].t === 'd'),
  isFile: (fs, p) => !!(fs[p] && fs[p].t === 'f'),
  exists: (fs, p) => p === '/' || !!fs[p],
  read: (fs, p) => fs[p] && fs[p].t === 'f' ? fs[p].c : null,
  mkdirp(fs, p) { const parts = P.norm(p).split('/').filter(Boolean); let cur = ''; for (const s of parts) { cur += '/' + s; if (!fs[cur]) fs[cur] = { t: 'd', m: '0755' }; else if (fs[cur].t !== 'd') return false; } return true; },
  write(fs, p, c, m) { FS.mkdirp(fs, P.dir(p)); const old = fs[p]; fs[p] = { t: 'f', c: String(c), m: m || (old && old.m) || '0644' }; },
  rm(fs, p, rec) { const keys = Object.keys(fs).filter(k => k === p || (rec && k.startsWith(p + '/'))); keys.forEach(k => delete fs[k]); return keys.length; },
  ls(fs, d) { const pre = d === '/' ? '/' : d + '/'; const out = new Set(); for (const k of Object.keys(fs)) if (k.startsWith(pre) && k.length > pre.length) { const rest = k.slice(pre.length); if (!rest.includes('/')) out.add(rest); } return [...out].sort(); },
  walk(fs, d) { const pre = d === '/' ? '/' : d + '/'; return Object.keys(fs).filter(k => k.startsWith(pre)).sort(); },
  mv(fs, a, b) { const keys = Object.keys(fs).filter(k => k === a || k.startsWith(a + '/')); FS.mkdirp(fs, P.dir(b)); for (const k of keys) { fs[b + k.slice(a.length)] = fs[k]; delete fs[k]; } return keys.length; },
};
CD.P = P; CD.FS = FS;

// ===================================================================== YAML (YAML 1.1 comme PyYAML et Psych)
// Les erreurs portent le libellé PyYAML (Ansible, yamllint) et le libellé Psych (GitLab) ; line/col commencent à 1.
const YMSG = {
  'map-values': ['mapping values are not allowed here', 'mapping values are not allowed in this context', ''],
  'no-key': ['did not find expected key', 'did not find expected key while parsing a block mapping', 'while parsing a block mapping'],
  'no-colon': ["could not find expected ':'", "could not find expected ':' while scanning a simple key", 'while scanning a simple key'],
  'tab': ["found character '\\t' that cannot start any token", 'found character that cannot start any token while scanning for the next token', 'while scanning for the next token'],
  'block-end': ["expected <block end>, but found '-'", 'did not find expected key while parsing a block mapping', 'while parsing a block mapping'],
  'seq-end': ["expected <block end>, but found '?'", 'did not find expected \'-\' indicator while parsing a block collection', 'while parsing a block collection'],
  'quote': ['found unexpected end of stream', 'found unexpected end of stream while scanning a quoted scalar', 'while scanning a quoted scalar'],
  'alias': ['found undefined alias', 'unknown alias', 'while composing a node'],
  'flow': ["expected ',' or ']', but got '<stream end>'", "did not find expected ',' or ']' while parsing a flow sequence", 'while parsing a flow sequence'],
};
class YErr extends Error {
  constructor(kind, line, col, ctxLine, ctxCol) { super(YMSG[kind][0]); this.kind = kind; this.line = line; this.col = col; this.ctxLine = ctxLine || line; this.ctxCol = ctxCol || 1; this.py = YMSG[kind][0]; this.rb = YMSG[kind][1]; this.ctx = YMSG[kind][2]; }
}
const POS = new WeakMap();   // objet/tableau -> { line, col } (lignes de tâches pour les erreurs et ansible-lint)
const KPOS = new WeakMap();  // objet -> { clé: ligne }
CD.pos = o => (o && typeof o === 'object' && POS.get(o)) || null;
CD.kpos = (o, k) => { const m = o && typeof o === 'object' && KPOS.get(o); return m ? m[k] : null; };
function stripComment(s) {
  let q = null;
  for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === q) { if (q === "'" && s[i + 1] === "'") { i++; continue; } q = null; } else if (c === '\\' && q === '"') i++; continue; } if ((c === '"' || c === "'") && (i === 0 || /[\s[{,:-]/.test(s[i - 1]))) q = c; else if (c === '#' && (i === 0 || /\s/.test(s[i - 1]))) return s.slice(0, i); }
  return s;
}
function scalar(s) {
  if (s === '' || s === '~' || /^(null|Null|NULL)$/.test(s)) return null;
  if (/^(true|True|TRUE|yes|Yes|YES|on|On|ON)$/.test(s)) return true;
  if (/^(false|False|FALSE|no|No|NO|off|Off|OFF)$/.test(s)) return false;
  if (/^[-+]?0[0-7]+$/.test(s)) return parseInt(s, 8);
  if (/^[-+]?0x[0-9a-fA-F]+$/.test(s)) return parseInt(s, 16);
  if (/^[-+]?(0|[1-9][0-9_]*)$/.test(s)) return Number(s.replace(/_/g, ''));
  if (/^[-+]?(\d[\d_]*\.\d*|\.\d+)([eE][-+]?\d+)?$/.test(s)) return Number(s.replace(/_/g, ''));
  return s;
}
function unq2(s, ln, col) { let o = ''; for (let i = 1; i < s.length - 1; i++) { const c = s[i]; if (c === '\\') { const n = s[++i]; o += ({ n: '\n', t: '\t', '"': '"', '\\': '\\', '/': '/', r: '\r', '0': '\0', ' ': ' ' })[n] != null ? ({ n: '\n', t: '\t', '"': '"', '\\': '\\', '/': '/', r: '\r', '0': '\0', ' ': ' ' })[n] : '\\' + n; } else o += c; } return o; }
function quotedEnd(s, i) { const q = s[i]; for (let j = i + 1; j < s.length; j++) { if (q === '"' && s[j] === '\\') { j++; continue; } if (s[j] === q) { if (q === "'" && s[j + 1] === "'") { j++; continue; } return j; } } return -1; }
// cherche « clé: » hors guillemets ; renvoie { key, rest, kcol, vcol } (colonnes relatives à la chaîne)
function keyMatch(s) {
  if (!s || s[0] === '[' || s[0] === '{' || s[0] === '|' || s[0] === '>' || s[0] === '*' || s === '-' || s.startsWith('- ')) return null;
  let i = 0, key;
  if (s[0] === '"' || s[0] === "'") { const j = quotedEnd(s, 0); if (j < 0) return null; const after = s.slice(j + 1); const m = /^\s*:(\s|$)/.exec(after); if (!m) return null; key = s[0] === '"' ? unq2(s.slice(0, j + 1)) : s.slice(1, j).replace(/''/g, "'"); i = j + 1 + after.indexOf(':'); }
  else { for (; i < s.length; i++) { if (s[i] === ':' && (i + 1 === s.length || /\s/.test(s[i + 1]))) break; } if (i >= s.length) return null; key = s.slice(0, i).trimEnd(); if (!key) return null; }
  const rest = s.slice(i + 1); const lead = rest.length - rest.trimStart().length;
  return { key, rest: rest.trim(), vcol: i + 1 + lead };
}
function yamlParse(src, opts = {}) {
  const raw = String(src).replace(/\r\n?/g, '\n').split('\n');
  const anchors = {}; const warns = [];
  const docs = []; let i = 0;
  const info = k => { const r = raw[k]; if (r == null) return null; const m = /^([ \t]*)(.*)$/.exec(r); const lead = m[1]; if (lead.includes('\t') && m[2].trim() && !inBlock) throw new YErr('tab', k + 1, lead.indexOf('\t') + 1); const body = stripComment(m[2]).trimEnd(); if (!body) return { blank: true, n: k + 1 }; return { ind: lead.length, s: body, n: k + 1, raw: r }; };
  let inBlock = false;
  const peek = () => { while (i < raw.length) { const x = info(i); if (x && !x.blank) { if (/^(---|\.\.\.)(\s|$)/.test(x.s) && x.ind === 0) return null; return x; } i++; } return null; };
  const isSeq = s => s === '-' || s.startsWith('- ');
  const setPos = (o, n, c) => { if (o && typeof o === 'object') POS.set(o, { line: n, col: c }); return o; };
  function parseBlock(ind, ov) {
    const ln = ov || peek(); if (!ln) return null;
    if (isSeq(ln.s)) return parseSeq(ln.ind, ov);
    if (keyMatch(ln.s)) return parseMap(ln.ind, ov);
    if (!ov) i++;
    return parseValue(ln.s, ln, ln.ind - 1, ln.ind);
  }
  function parseMap(ind, ov) {
    const obj = {}; const kp = {}; setPos(obj, (ov || peek()).n, ind + 1); KPOS.set(obj, kp);
    let first = !!ov; const start = (ov || peek()).n;
    for (;;) {
      const ln = first ? ov : peek(); if (!ln) break;
      if (ln.ind < ind) break;
      if (ln.ind > ind) throw new YErr('no-key', ln.n, ln.ind + 1, start, ind + 1);
      if (isSeq(ln.s)) throw new YErr('block-end', ln.n, ln.ind + 1, start, ind + 1);
      const km = keyMatch(ln.s);
      if (!km) { const c = ln.s.indexOf(':'); throw new YErr(c > 0 ? 'map-values' : 'no-colon', ln.n, ln.ind + 1 + (c > 0 ? c : 0), ln.n, ln.ind + 1); }
      if (!first) i++; first = false;
      if (own(obj, km.key)) warns.push({ line: ln.n, col: ln.ind + 1, key: km.key });
      const v = parseValue(km.rest, ln, ind, ln.ind + km.vcol + 1);
      if (km.key === '<<' && isObj(v)) { for (const k of Object.keys(v)) if (!own(obj, k)) obj[k] = v[k]; continue; }
      if (km.key === '<<' && Array.isArray(v)) { for (const m of v) if (isObj(m)) for (const k of Object.keys(m)) if (!own(obj, k)) obj[k] = m[k]; continue; }
      obj[km.key] = v; kp[km.key] = ln.n;
    }
    return obj;
  }
  function parseSeq(ind, ov) {
    const arr = []; setPos(arr, (ov || peek()).n, ind + 1); let first = !!ov; const start = (ov || peek()).n;
    for (;;) {
      const ln = first ? ov : peek(); if (!ln) break;
      if (ln.ind < ind) break;
      if (ln.ind > ind) throw new YErr('seq-end', ln.n, ln.ind + 1, start, ind + 1);
      if (!isSeq(ln.s)) break;
      if (!first) i++; first = false;
      const rest = ln.s.slice(1).replace(/^ +/, ''); const rcol = ln.ind + (ln.s.length - rest.length);
      if (!rest) { const nx = peek(); arr.push(nx && nx.ind > ind ? parseBlock(nx.ind) : null); continue; }
      const sub = { s: rest, ind: rcol, n: ln.n, raw: ln.raw };
      if (isSeq(rest)) { arr.push(parseSeq(rcol, sub)); continue; }
      let stripped = rest; const am = /^&([\w-]+)\s+/.exec(rest); if (am) stripped = rest.slice(am[0].length);
      if (keyMatch(stripped) && !/^["']/.test(stripped) || (keyMatch(stripped) && /^["'][^"']*["']\s*:/.test(stripped))) { const v = parseMap(rcol + (am ? am[0].length : 0), Object.assign({}, sub, { s: stripped, ind: rcol + (am ? am[0].length : 0) })); if (am) anchors[am[1]] = v; arr.push(v); continue; }
      arr.push(parseValue(rest, ln, ind, rcol + 1));
    }
    return arr;
  }
  function blockScalar(head, ind) {
    const m = /^([|>])([+-]?)(\d?)([+-]?)\s*$/.exec(head); const style = m[1]; const chomp = m[2] || m[4] || '';
    const lines = []; let bi = m[3] ? ind + Number(m[3]) : -1;
    inBlock = true;
    while (i < raw.length) {
      const r = raw[i];
      if (/^\s*$/.test(r)) { lines.push(''); i++; continue; }
      const li = /^ */.exec(r)[0].length;
      if (bi < 0) { if (li <= ind) break; bi = li; }
      if (li < bi) break;
      lines.push(r.slice(bi)); i++;
    }
    inBlock = false;
    let trail = 0; while (lines.length && lines[lines.length - 1] === '') { lines.pop(); trail++; }
    let body;
    if (style === '|') body = lines.join('\n');
    else { body = ''; for (let k = 0; k < lines.length; k++) { const l = lines[k]; if (k === 0) body = l; else if (l === '' ) body += '\n'; else if (lines[k - 1] === '' || /^\s/.test(l) || /^\s/.test(lines[k - 1])) body += (body.endsWith('\n') ? '' : '\n') + l; else body += ' ' + l; } }
    if (chomp === '-') return body;
    if (chomp === '+') return body + '\n'.repeat(trail + (lines.length ? 1 : 0));
    return lines.length ? body + '\n' : '';
  }
  function parseValue(rest, ln, ind, col) {
    let s = rest; let anchor = null, tag = null;
    for (;;) { const a = /^&([\w-]+)(\s+|$)/.exec(s); if (a) { anchor = a[1]; s = s.slice(a[0].length); continue; } const t = /^(!!?[\w/-]*)(\s+|$)/.exec(s); if (t) { tag = t[1]; s = s.slice(t[0].length); continue; } break; }
    let v;
    if (!s) {
      const nx = peek();
      if (nx && nx.ind > ind) v = parseBlock(nx.ind);
      else if (nx && nx.ind === ind && isSeq(nx.s) && ind >= 0) v = parseSeq(ind);
      else v = null;
    } else if (/^[|>]/.test(s)) { v = blockScalar(s, Math.max(ind, 0)); }
    else if (s[0] === '[' || s[0] === '{') { let txt = s; let n = ln.n; while (!balanced(txt)) { const r = raw[i]; if (r == null) throw new YErr('flow', n + 1, 1, ln.n, col); txt += ' ' + stripComment(r).trim(); i++; n++; } v = flow(txt, ln.n, col); }
    else if (s[0] === '"' || s[0] === "'") { let txt = s; let j = quotedEnd(txt, 0); while (j < 0) { const r = raw[i]; if (r == null) throw new YErr('quote', ln.n + 1 + (i - ln.n), 1, ln.n, col); txt += ' ' + r.trim(); i++; j = quotedEnd(txt, 0); } const after = txt.slice(j + 1).trim(); if (after) { if (/^:/.test(after)) throw new YErr('map-values', ln.n, col + j + 1); throw new YErr('no-key', ln.n, col + j + 2, ln.n, col); } v = txt[0] === '"' ? unq2(txt.slice(0, j + 1)) : txt.slice(1, j).replace(/''/g, "'"); }
    else if (s[0] === '*') { const nm = s.slice(1).trim(); if (!own(anchors, nm)) throw new YErr('alias', ln.n, col); v = anchors[nm]; }
    else {
      let txt = s; const mc = /:(\s|$)/.exec(txt); if (mc && ind >= -1) throw new YErr('map-values', ln.n, col + mc.index);
      for (;;) { const nx = peek(); if (!nx || nx.ind <= ind || isSeq(nx.s) && nx.ind <= ind + 1) break; if (keyMatch(nx.s) && nx.ind > ind) { const c = nx.s.indexOf(':'); throw new YErr('map-values', nx.n, nx.ind + 1 + c); } txt += ' ' + nx.s.trim(); i++; }
      v = scalar(txt.trim());
    }
    if (tag === '!vault') v = { __vault: String(v || '') };
    else if (tag === '!reference') v = { __ref: v };
    else if (tag === '!!str') v = v == null ? '' : String(s.trim());
    else if (tag === '!unsafe') v = String(v);
    if (anchor) anchors[anchor] = v;
    return v;
  }
  function balanced(t) { let d = 0, q = null; for (let k = 0; k < t.length; k++) { const c = t[k]; if (q) { if (c === q) q = null; continue; } if (c === '"' || c === "'") q = c; else if (c === '[' || c === '{') d++; else if (c === ']' || c === '}') d--; } return d <= 0; }
  function flow(t, n, col) {
    let k = 0;
    const ws = () => { while (k < t.length && /\s/.test(t[k])) k++; };
    const val = () => {
      ws(); const c = t[k];
      if (c === '[') { k++; const a = []; ws(); if (t[k] === ']') { k++; return a; } for (;;) { a.push(val()); ws(); if (t[k] === ',') { k++; ws(); if (t[k] === ']') { k++; return a; } continue; } if (t[k] === ']') { k++; return a; } throw new YErr('flow', n, col + k, n, col); } }
      if (c === '{') { k++; const o = {}; ws(); if (t[k] === '}') { k++; return o; } for (;;) { ws(); const key = String(atom(true)); ws(); let v = null; if (t[k] === ':') { k++; v = val(); } o[key] = v; ws(); if (t[k] === ',') { k++; ws(); if (t[k] === '}') { k++; return o; } continue; } if (t[k] === '}') { k++; return o; } const e = new YErr('flow', n, col + k, n, col); e.py = "expected ',' or '}', but got '<scalar>'"; e.rb = "did not find expected ',' or '}' while parsing a flow mapping"; throw e; } }
      return atom(false);
    };
    const atom = isKey => {
      ws(); const c = t[k];
      if (c === '"' || c === "'") { const j = quotedEnd(t, k); if (j < 0) throw new YErr('quote', n, col + k); const s = t.slice(k, j + 1); k = j + 1; return c === '"' ? unq2(s) : s.slice(1, -1).replace(/''/g, "'"); }
      if (c === '[' || c === '{') return val();
      let j = k; while (j < t.length && !/[,\]}]/.test(t[j]) && !(t[j] === ':' && (isKey || /[\s,\]}]/.test(t[j + 1] || ' ')))) j++;
      const s = t.slice(k, j).trim(); k = j; return scalar(s);
    };
    const v = val(); ws();
    if (k < t.length) throw new YErr('map-values', n, col + k);
    return v;
  }
  // documents
  for (;;) {
    while (i < raw.length) { const x = info(i); if (x && !x.blank) break; i++; }
    if (i >= raw.length) break;
    const x = info(i);
    if (/^---(\s|$)/.test(x.s) && x.ind === 0) { const rest = x.s.slice(3).trim(); i++; if (rest && !/^[|>]/.test(rest)) { docs.push(parseValue(rest, x, -1, 5)); continue; } const nx = peek(); docs.push(nx ? parseBlock(nx.ind) : null); }
    else if (/^\.\.\.(\s|$)/.test(x.s)) { i++; continue; }
    else { docs.push(parseBlock(x.ind)); }
    const nx = peek();
    if (nx) { if (nx.ind > 0 && !isSeq(nx.s)) throw new YErr('no-key', nx.n, nx.ind + 1, 1, 1); throw new YErr(isSeq(nx.s) ? 'block-end' : 'no-key', nx.n, nx.ind + 1, 1, 1); }
    // nx null : soit fin, soit séparateur --- / ...
    while (i < raw.length) { const y = info(i); if (y && !y.blank) break; i++; }
    if (i < raw.length && /^\.\.\./.test(raw[i])) i++;
    if (opts.single) break;
  }
  return { docs, warns, doc: docs[0] === undefined ? null : docs[0] };
}
// rendu d'une erreur YAML au format d'Ansible (ansible-core 2.19+) ou au format Psych (GitLab)
function yErrAnsible(e, file, src) {
  const lines = String(src).split('\n'); const ex = [];
  for (let k = Math.max(1, e.line - 2); k <= e.line; k++) ex.push(`${k} ${lines[k - 1] || ''}`);
  const w = String(e.line).length;
  return `[ERROR]: YAML parsing failed: ${e.py[0].toUpperCase() + e.py.slice(1)}.\nOrigin: ${file}:${e.line}:${e.col}\n\n${ex.join('\n')}\n${' '.repeat(w + e.col)}^ column ${e.col}`;
}
const yErrPsych = e => `(<unknown>): ${e.rb} at line ${e.line} column ${e.col}`;
CD.yaml = { parse: yamlParse, YErr, ansibleErr: yErrAnsible, psychErr: yErrPsych, scalar };
// sérialisation YAML simple (to_nice_yaml, sorties, console)
function toYaml(v, ind = 0) {
  const sp = ' '.repeat(ind);
  const sc = x => { if (x === null || x === undefined) return 'null'; if (typeof x === 'boolean' || typeof x === 'number') return String(x); const s = String(x); if (s === '' || /^[\s#&*!|>'"%@`{[\]},?:-]|: | #|\n|^(true|false|yes|no|null|on|off|~)$/i.test(s) || /^[-+]?[\d.]+$/.test(s)) return JSON.stringify(s); return s; };
  if (Array.isArray(v)) { if (!v.length) return '[]'; return v.map(x => isObj(x) && Object.keys(x).length ? sp + '- ' + toYaml(x, ind + 2).trimStart() : sp + '- ' + (Array.isArray(x) ? (x.length ? '\n' + toYaml(x, ind + 2) : '[]') : sc(x))).join('\n'); }
  if (isObj(v)) { if (v.__vault != null) return '!vault |\n' + v.__vault.split('\n').map(l => sp + '  ' + l).join('\n'); const ks = Object.keys(v); if (!ks.length) return '{}'; return ks.map(k => { const x = v[k]; if (isObj(x) && x.__vault == null && Object.keys(x).length) return `${sp}${sc(k)}:\n${toYaml(x, ind + 2)}`; if (Array.isArray(x) && x.length) return `${sp}${sc(k)}:\n${toYaml(x, ind)}`; return `${sp}${sc(k)}: ${isObj(x) && x.__vault != null ? toYaml(x, ind) : Array.isArray(x) ? '[]' : isObj(x) ? '{}' : sc(x)}`; }).join('\n'); }
  return sp + sc(v);
}
CD.toYaml = toYaml;

// ===================================================================== Jinja2 (sous-ensemble fidèle utilisé par Ansible)
class Undef { constructor(name, msg) { this.name = name; this.msg = msg || `'${name}' is undefined`; } }
class JErr extends Error {}
CD.Undef = Undef; CD.JErr = JErr;
const isU = v => v instanceof Undef;
function jlex(s) {
  const t = []; let k = 0;
  while (k < s.length) {
    const c = s[k];
    if (/\s/.test(c)) { k++; continue; }
    if (c === '"' || c === "'") { let j = k + 1, o = ''; while (j < s.length && s[j] !== c) { if (s[j] === '\\') { j++; o += ({ n: '\n', t: '\t' })[s[j]] || s[j]; } else o += s[j]; j++; } if (j >= s.length) throw new JErr('unexpected end of template, expected end of string'); t.push({ k: 's', v: o }); k = j + 1; continue; }
    const num = /^\d+(\.\d+)?/.exec(s.slice(k)); if (num) { t.push({ k: 'n', v: Number(num[0]) }); k += num[0].length; continue; }
    const id = /^[A-Za-z_][\w]*/.exec(s.slice(k)); if (id) { t.push({ k: 'i', v: id[0] }); k += id[0].length; continue; }
    const op = /^(==|!=|<=|>=|\/\/|\*\*|[+\-*/%~|.,:()[\]{}<>=])/.exec(s.slice(k)); if (op) { t.push({ k: 'o', v: op[0] }); k += op[0].length; continue; }
    throw new JErr(`unexpected char '${c}' at ${k}`);
  }
  return t;
}
function jparse(src) {
  const t = jlex(src); let p = 0;
  const pk = () => t[p] || { k: 'eof', v: '' }; const nx = () => t[p++] || { k: 'eof', v: '' };
  const is = (k, v) => { const x = pk(); return x.k === k && (v === undefined || x.v === v); };
  const eat = (k, v) => { if (!is(k, v)) throw new JErr(`expected token '${v || k}', got '${pk().v || 'end of statement block'}'`); return nx(); };
  function expr() { let a = or(); if (is('i', 'if')) { nx(); const c = or(); let b = { t: 'lit', v: new Undef('') }; if (is('i', 'else')) { nx(); b = expr(); } return { t: 'tern', c, a, b }; } return a; }
  function or() { let a = and(); while (is('i', 'or')) { nx(); a = { t: 'or', a, b: and() }; } return a; }
  function and() { let a = not(); while (is('i', 'and')) { nx(); a = { t: 'and', a, b: not() }; } return a; }
  function not() { if (is('i', 'not')) { nx(); return { t: 'not', a: not() }; } return cmp(); }
  function cmp() {
    let a = cat();
    for (;;) {
      if (pk().k === 'o' && ['==', '!=', '<', '>', '<=', '>='].includes(pk().v)) { const op = nx().v; a = { t: 'cmp', op, a, b: cat() }; continue; }
      if (is('i', 'in')) { nx(); a = { t: 'in', a, b: cat() }; continue; }
      if (is('i', 'not') && t[p + 1] && t[p + 1].v === 'in') { p += 2; a = { t: 'not', a: { t: 'in', a, b: cat() } }; continue; }
      if (is('i', 'is')) { nx(); let neg = false; if (is('i', 'not')) { nx(); neg = true; } const name = eat('i').v; const args = []; if (is('o', '(')) { nx(); while (!is('o', ')')) { args.push(expr()); if (is('o', ',')) nx(); } nx(); } else if (pk().k === 's' || pk().k === 'n') args.push({ t: 'lit', v: nx().v }); a = { t: 'test', name, a, args, neg }; continue; }
      return a;
    }
  }
  function cat() { let a = add(); while (is('o', '~')) { nx(); a = { t: 'cat', a, b: add() }; } return a; }
  function add() { let a = mul(); while (is('o', '+') || is('o', '-')) { const op = nx().v; a = { t: 'ar', op, a, b: mul() }; } return a; }
  function mul() { let a = un(); while (is('o', '*') || is('o', '/') || is('o', '%') || is('o', '//')) { const op = nx().v; a = { t: 'ar', op, a, b: un() }; } return a; }
  function un() { if (is('o', '-')) { nx(); return { t: 'neg', a: un() }; } return post(prim()); }
  function args() { const a = [], kw = {}; eat('o', '('); while (!is('o', ')')) { if (pk().k === 'i' && t[p + 1] && t[p + 1].v === '=') { const n = nx().v; nx(); kw[n] = expr(); } else a.push(expr()); if (is('o', ',')) nx(); else if (!is('o', ')')) throw new JErr(`expected token ',', got '${pk().v}'`); } nx(); return { a, kw }; }
  function post(n) {
    for (;;) {
      if (is('o', '.')) { nx(); const x = nx(); n = { t: 'get', o: n, k: { t: 'lit', v: x.v }, dot: true }; continue; }
      if (is('o', '[')) { nx(); const k = expr(); eat('o', ']'); n = { t: 'get', o: n, k }; continue; }
      if (is('o', '(')) { const { a, kw } = args(); n = { t: 'call', f: n, a, kw }; continue; }
      if (is('o', '|')) { nx(); const name = eat('i').v; let a = [], kw = {}; if (is('o', '(')) ({ a, kw } = args()); n = { t: 'flt', name, o: n, a, kw }; continue; }
      return n;
    }
  }
  function prim() {
    const x = nx();
    if (x.k === 's' || x.k === 'n') return { t: 'lit', v: x.v };
    if (x.k === 'i') { if (/^(true|True)$/.test(x.v)) return { t: 'lit', v: true }; if (/^(false|False)$/.test(x.v)) return { t: 'lit', v: false }; if (/^(none|None)$/.test(x.v)) return { t: 'lit', v: null }; return { t: 'var', n: x.v }; }
    if (x.k === 'o' && x.v === '(') { const e = expr(); eat('o', ')'); return e; }
    if (x.k === 'o' && x.v === '[') { const a = []; while (!is('o', ']')) { a.push(expr()); if (is('o', ',')) nx(); } nx(); return { t: 'list', a }; }
    if (x.k === 'o' && x.v === '{') { const a = []; while (!is('o', '}')) { const k = expr(); eat('o', ':'); a.push([k, expr()]); if (is('o', ',')) nx(); } nx(); return { t: 'dict', a }; }
    throw new JErr(`unexpected '${x.v || 'end of template'}'`);
  }
  const e = expr(); if (p < t.length) throw new JErr(`expected token 'end of print statement', got '${pk().v}'`); return e;
}
const truthy = v => !isU(v) && !(v === false || v === null || v === 0 || v === '' || (Array.isArray(v) && !v.length) || (isObj(v) && !Object.keys(v).length));
const jstr = v => { if (isU(v)) throw new JErr(v.msg); if (v === null) return 'None'; if (v === true) return 'True'; if (v === false) return 'False'; if (typeof v === 'object') return pyRepr(v); return String(v); };
function pyRepr(v) { if (v === null) return 'None'; if (v === true) return 'True'; if (v === false) return 'False'; if (typeof v === 'string') return "'" + v.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'"; if (Array.isArray(v)) return '[' + v.map(pyRepr).join(', ') + ']'; if (isObj(v)) return '{' + Object.keys(v).map(k => pyRepr(k) + ': ' + pyRepr(v[k])).join(', ') + '}'; return String(v); }
CD.pyRepr = pyRepr;
const FILTERS = {
  default: (v, d = '', b = false) => (isU(v) || (b && !truthy(v))) ? d : v, d: (v, d = '', b) => FILTERS.default(v, d, b),
  mandatory: (v, msg) => { if (isU(v)) throw new JErr(msg || `Mandatory variable '${v.name}' not defined.`); return v; },
  upper: v => jstr(v).toUpperCase(), lower: v => jstr(v).toLowerCase(), capitalize: v => { const s = jstr(v); return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(); },
  trim: v => jstr(v).trim(), string: v => jstr(v), int: v => { const n = parseInt(v, 10); return isNaN(n) ? 0 : n; }, float: v => { const n = parseFloat(v); return isNaN(n) ? 0 : n; },
  bool: v => typeof v === 'boolean' ? v : /^(1|true|yes|on|y)$/i.test(String(v)),
  length: v => isU(v) ? (() => { throw new JErr(v.msg); })() : (Array.isArray(v) || typeof v === 'string') ? v.length : isObj(v) ? Object.keys(v).length : 0, count: v => FILTERS.length(v),
  join: (v, sep = '') => (Array.isArray(v) ? v : [v]).map(jstr).join(sep), first: v => Array.isArray(v) ? v[0] : String(v)[0], last: v => Array.isArray(v) ? v[v.length - 1] : String(v).slice(-1),
  list: v => Array.isArray(v) ? v : isObj(v) ? Object.keys(v) : String(v).split(''), sort: v => [...v].sort(), unique: v => [...new Set(v)], reverse: v => Array.isArray(v) ? [...v].reverse() : String(v).split('').reverse().join(''),
  replace: (v, a, b) => jstr(v).split(a).join(b), regex_replace: (v, a, b = '') => jstr(v).replace(new RegExp(a, 'g'), String(b).replace(/\\(\d)/g, '$$$1')),
  regex_search: (v, a) => { const m = new RegExp(a).exec(jstr(v)); return m ? m[0] : null; },
  to_json: v => JSON.stringify(v), to_nice_json: (v, indent = 4) => JSON.stringify(v, null, indent), to_yaml: v => toYaml(v) + '\n', to_nice_yaml: v => toYaml(v) + '\n',
  quote: v => "'" + jstr(v).replace(/'/g, "'\"'\"'") + "'", basename: v => P.base(jstr(v)), dirname: v => P.dir(jstr(v)),
  b64encode: v => (typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(jstr(v)))) : Buffer.from(jstr(v)).toString('base64')),
  combine: (a, ...bs) => Object.assign({}, a, ...bs.filter(isObj)), dict2items: v => Object.keys(v).map(k => ({ key: k, value: v[k] })),
  items2dict: v => Object.fromEntries(v.map(x => [x.key, x.value])), abs: v => Math.abs(v), round: (v, n = 0) => Number(Number(v).toFixed(n)),
  map: (v, ...a) => { const kw = a[a.length - 1] && a[a.length - 1].__kw ? a.pop() : {}; if (kw.attribute) return v.map(x => x[kw.attribute]); const f = FILTERS[a[0]]; return f ? v.map(x => f(x, ...a.slice(1))) : v; },
  select: (v, test) => v.filter(x => test ? TESTS[test] && TESTS[test](x) : truthy(x)), selectattr: (v, attr, test, val) => v.filter(x => test ? TESTS[test](x[attr], val) : truthy(x[attr])),
  ternary: (v, a, b) => truthy(v) ? a : b, comment: v => '#\n# ' + jstr(v) + '\n#', password_hash: v => '$6$aurora$' + hash(jstr(v), 43),
};
const TESTS = {
  defined: v => !isU(v), undefined: v => isU(v), none: v => v === null, string: v => typeof v === 'string', number: v => typeof v === 'number', mapping: v => isObj(v), sequence: v => Array.isArray(v) || typeof v === 'string', iterable: v => Array.isArray(v) || isObj(v) || typeof v === 'string',
  equalto: (a, b) => a === b, eq: (a, b) => a === b, sameas: (a, b) => a === b,
  changed: r => !!(r && r.changed), failed: r => !!(r && r.failed), succeeded: r => !!(r && !r.failed), success: r => !!(r && !r.failed), skipped: r => !!(r && r.skipped),
  match: (v, re) => new RegExp('^(?:' + re + ')').test(String(v)), search: (v, re) => new RegExp(re).test(String(v)), truthy: v => truthy(v), falsy: v => !truthy(v),
  version: (a, b, op = '>=') => { const c = String(a).split('.').map(Number), d = String(b).split('.').map(Number); let r = 0; for (let k = 0; k < Math.max(c.length, d.length); k++) { const x = c[k] || 0, y = d[k] || 0; if (x !== y) { r = x < y ? -1 : 1; break; } } return ({ '>=': r >= 0, '>': r > 0, '<': r < 0, '<=': r <= 0, '==': r === 0, '!=': r !== 0, ge: r >= 0, lt: r < 0 })[op]; },
};
function jeval(n, scope) {
  switch (n.t) {
    case 'lit': return n.v;
    case 'var': { const v = scope(n.n); return v === undefined ? new Undef(n.n) : v; }
    case 'get': { const o = jeval(n.o, scope); const k = jeval(n.k, scope); if (isU(o)) return new Undef(o.name, o.msg); if (o == null) return new Undef(String(k), `'NoneType' object has no attribute '${k}'`); if (Array.isArray(o) && typeof k === 'number') return k < o.length ? o[k < 0 ? o.length + k : k] : new Undef(String(k), 'list object has no element ' + k); if (typeof o === 'object' && own(o, k)) return o[k]; if (typeof o === 'string' && typeof k === 'number') return o[k]; return new Undef(String(k), `object of type '${Array.isArray(o) ? 'list' : typeof o === 'string' ? 'str' : 'dict'}' has no attribute '${k}'`); }
    case 'call': { if (n.f.t === 'get' && n.f.dot) { const o = jeval(n.f.o, scope); const m = n.f.k.v; const a = n.a.map(x => jeval(x, scope)); if (typeof o === 'string') { if (m === 'upper') return o.toUpperCase(); if (m === 'lower') return o.toLowerCase(); if (m === 'split') return o.split(a[0] == null ? /\s+/ : a[0]); if (m === 'startswith') return o.startsWith(a[0]); if (m === 'endswith') return o.endsWith(a[0]); if (m === 'replace') return o.split(a[0]).join(a[1]); if (m === 'strip') return o.trim(); if (m === 'format') { let k = 0; return o.replace(/%s/g, () => jstr(a[k++])); } } if (isObj(o)) { if (m === 'items') return Object.keys(o).map(k => [k, o[k]]); if (m === 'keys') return Object.keys(o); if (m === 'values') return Object.values(o); if (m === 'get') return own(o, a[0]) ? o[a[0]] : (a[1] === undefined ? null : a[1]); } throw new JErr(`'${typeof o}' object has no attribute '${m}'`); } if (n.f.t === 'var' && n.f.n === 'range') { const a = n.a.map(x => jeval(x, scope)); const [s, e] = a.length > 1 ? a : [0, a[0]]; return Array.from({ length: Math.max(0, e - s) }, (_, k) => s + k); } if (n.f.t === 'var' && (n.f.n === 'lookup' || n.f.n === 'query')) { const a = n.a.map(x => jeval(x, scope)); const lk = scope('__lookup'); if (lk) return lk(a[0], a.slice(1)); } throw new JErr(`'${n.f.n || 'object'}' is not callable`); }
    case 'flt': { const f = FILTERS[n.name]; if (!f) throw new JErr(`Could not load "${n.name}": 'Could not find a filter plugin named "${n.name}"'`); const v = jeval(n.o, scope); const a = n.a.map(x => jeval(x, scope)); const kws = Object.keys(n.kw); if (kws.length) { const kw = { __kw: true }; for (const k of kws) kw[k] = jeval(n.kw[k], scope); a.push(kw); } if (!['default', 'd', 'mandatory'].includes(n.name) && isU(v)) throw new JErr(v.msg); return f(v, ...a); }
    case 'test': { const f = TESTS[n.name]; if (!f) throw new JErr(`Could not load "${n.name}": 'Could not find a test plugin named "${n.name}"'`); const v = jeval(n.a, scope); if (!['defined', 'undefined'].includes(n.name) && isU(v)) throw new JErr(v.msg); const r = !!f(v, ...n.args.map(x => jeval(x, scope))); return n.neg ? !r : r; }
    case 'not': return !truthy(jeval(n.a, scope));
    case 'and': { const a = jeval(n.a, scope); if (isU(a)) throw new JErr(a.msg); return truthy(a) ? jeval(n.b, scope) : a; }
    case 'or': { const a = jeval(n.a, scope); if (isU(a)) throw new JErr(a.msg); return truthy(a) ? a : jeval(n.b, scope); }
    case 'tern': return truthy(jeval(n.c, scope)) ? jeval(n.a, scope) : jeval(n.b, scope);
    case 'cmp': { const a = jeval(n.a, scope), b = jeval(n.b, scope); if (isU(a)) throw new JErr(a.msg); if (isU(b)) throw new JErr(b.msg); switch (n.op) { case '==': return JSON.stringify(a) === JSON.stringify(b); case '!=': return JSON.stringify(a) !== JSON.stringify(b); case '<': return a < b; case '>': return a > b; case '<=': return a <= b; default: return a >= b; } }
    case 'in': { const a = jeval(n.a, scope), b = jeval(n.b, scope); if (isU(b)) throw new JErr(b.msg); if (typeof b === 'string') return b.includes(a); if (Array.isArray(b)) return b.some(x => JSON.stringify(x) === JSON.stringify(a)); if (isObj(b)) return own(b, a); return false; }
    case 'cat': return jstr(jeval(n.a, scope)) + jstr(jeval(n.b, scope));
    case 'ar': { const a = jeval(n.a, scope), b = jeval(n.b, scope); if (isU(a)) throw new JErr(a.msg); if (isU(b)) throw new JErr(b.msg); switch (n.op) { case '+': return Array.isArray(a) ? a.concat(b) : (typeof a === 'string' || typeof b === 'string') ? (typeof a === 'string' && typeof b === 'string' ? a + b : (() => { throw new JErr('can only concatenate str (not "' + typeof b + '") to str'); })()) : a + b; case '-': return a - b; case '*': return a * b; case '/': return a / b; case '//': return Math.floor(a / b); default: return a % b; } }
    case 'neg': return -jeval(n.a, scope);
    case 'list': return n.a.map(x => jeval(x, scope));
    case 'dict': { const o = {}; for (const [k, v] of n.a) o[jeval(k, scope)] = jeval(v, scope); return o; }
  }
  throw new JErr('expression non prise en charge');
}
function jexpr(src, scope) { return jeval(jparse(src), scope); }
// gabarit complet : texte, {{ }}, {% if/elif/else/endif, for/endfor, set %}, {# #}, contrôle d'espaces
function jtemplate(src, scope, o = {}) {
  const toks = []; const re = /(\{\{-?|\{%-?|\{#)([\s\S]*?)(-?\}\}|-?%\}|#\})/g; let last = 0, m;
  src = String(src);
  while ((m = re.exec(src))) { toks.push({ k: 'txt', v: src.slice(last, m.index) }); const kind = m[1][1]; toks.push({ k: kind === '{' ? 'out' : kind === '%' ? 'stmt' : 'cm', v: m[2].trim(), lt: m[1].endsWith('-'), rt: m[3].startsWith('-') }); last = re.lastIndex; }
  toks.push({ k: 'txt', v: src.slice(last) });
  if (/\{\{|\{%/.test(toks.filter(t => t.k === 'txt').map(t => t.v).join(''))) throw new JErr("unexpected end of template, expected 'end of print statement'.");
  for (let k = 0; k < toks.length; k++) { const t = toks[k]; if (t.k === 'txt') continue; if (t.lt && toks[k - 1]) toks[k - 1].v = toks[k - 1].v.replace(/\s+$/, ''); if (t.rt && toks[k + 1]) toks[k + 1].v = toks[k + 1].v.replace(/^\s+/, ''); if (o.trim !== false && t.k !== 'out' && toks[k + 1] && toks[k + 1].k === 'txt') toks[k + 1].v = toks[k + 1].v.replace(/^\n/, ''); }
  let p = 0;
  function block(stops) {
    const nodes = [];
    while (p < toks.length) {
      const t = toks[p];
      if (t.k === 'stmt') { const w = t.v.split(/\s+/)[0]; if (stops.includes(w)) return { nodes, stop: w, t }; p++;
        if (w === 'if') { const branches = []; let cond = t.v.slice(2).trim(); for (;;) { const r = block(['elif', 'else', 'endif']); branches.push({ cond, nodes: r.nodes }); if (!r.stop) throw new JErr("Unexpected end of template. Jinja was looking for the following tags: 'elif' or 'else' or 'endif'. The innermost block that needs to be closed is 'if'."); p++; if (r.stop === 'endif') break; cond = r.stop === 'else' ? null : r.t.v.slice(4).trim(); } nodes.push({ k: 'if', branches }); continue; }
        if (w === 'for') { const fm = /^for\s+(\w+)(?:\s*,\s*(\w+))?\s+in\s+(.+)$/.exec(t.v); if (!fm) throw new JErr("expected token 'in'"); const r = block(['endfor', 'else']); if (!r.stop) throw new JErr("Unexpected end of template. Jinja was looking for the following tags: 'endfor' or 'else'. The innermost block that needs to be closed is 'for'."); p++; let els = []; if (r.stop === 'else') { const r2 = block(['endfor']); p++; els = r2.nodes; } nodes.push({ k: 'for', a: fm[1], b: fm[2], it: fm[3], body: r.nodes, els }); continue; }
        if (w === 'set') { const sm = /^set\s+(\w+)\s*=\s*(.+)$/.exec(t.v); if (sm) nodes.push({ k: 'set', n: sm[1], e: sm[2] }); continue; }
        if (['endif', 'endfor', 'else', 'elif'].includes(w)) throw new JErr(`Encountered unknown tag '${w}'.`);
        throw new JErr(`Encountered unknown tag '${w}'.`);
      }
      p++; nodes.push(t);
    }
    return { nodes, stop: null };
  }
  const tree = block([]).nodes;
  const locals = [{}];
  const sc = n => { for (let k = locals.length - 1; k >= 0; k--) if (own(locals[k], n)) return locals[k][n]; return scope(n); };
  function run(nodes) {
    let out = '';
    for (const n of nodes) {
      if (n.k === 'txt') out += n.v;
      else if (n.k === 'cm') continue;
      else if (n.k === 'out') out += jstr(jexpr(n.v, sc));
      else if (n.k === 'set') locals[locals.length - 1][n.n] = jexpr(n.e, sc);
      else if (n.k === 'if') { for (const b of n.branches) if (b.cond === null || truthy(jexpr(b.cond, sc))) { out += run(b.nodes); break; } }
      else if (n.k === 'for') { let it = jexpr(n.it, sc); if (isU(it)) throw new JErr(it.msg); if (isObj(it)) it = Object.keys(it); if (!it || !it.length) { out += run(n.els); continue; } it.forEach((x, k) => { const fr = { loop: { index: k + 1, index0: k, first: k === 0, last: k === it.length - 1, length: it.length } }; if (n.b) { fr[n.a] = x[0]; fr[n.b] = x[1]; } else fr[n.a] = x; locals.push(fr); out += run(n.body); locals.pop(); }); }
    }
    return out;
  }
  return run(tree);
}
CD.jinja = { expr: jexpr, template: jtemplate, truthy, jstr, isU, parse: jparse, FILTERS, TESTS };

// ===================================================================== serveurs gérés (recette et production)
const HOSTS = CD.HOSTS = {
  'web-rec01': { ip: '10.10.21.80', env: 'recette', os: 'linux', fqdn: 'web-rec01.aurora.local', label: 'Frontal billetterie (recette)', cpu: 2, mem: 3916 },
  'pg-recette': { ip: '10.20.0.71', env: 'recette', os: 'linux', fqdn: 'pg-recette.aurora.local', label: 'PostgreSQL (recette)', cpu: 2, mem: 3916 },
  web01: { ip: '10.10.20.80', env: 'prod', os: 'linux', fqdn: 'web01.aurora.local', label: 'Frontal billetterie 1', cpu: 4, mem: 7937 },
  web02: { ip: '10.10.20.81', env: 'prod', os: 'linux', fqdn: 'web02.aurora.local', label: 'Frontal billetterie 2', cpu: 4, mem: 7937 },
  pg01: { ip: '10.20.0.70', env: 'prod', os: 'linux', fqdn: 'pg01.aurora.local', label: 'PostgreSQL billetterie', cpu: 8, mem: 32091 },
  'srv-fichiers01': { ip: '10.10.20.30', env: 'prod', os: 'windows', fqdn: 'SRV-FICHIERS01.aurora.local', label: 'Serveur de fichiers du siège', cpu: 4, mem: 16383 },
};
const APT = { nginx: '1.26.3-3+deb13u1', 'nginx-common': '1.26.3-3+deb13u1', postgresql: '17+278', 'postgresql-17': '17.7-0+deb13u1', 'python3-psycopg2': '2.9.10-1+b1', curl: '8.14.1-2', chrony: '4.6.1-3', 'unattended-upgrades': '2.12', 'fail2ban': '1.1.0-8', 'ca-certificates': '20250419', htop: '3.4.1-5', vim: '2:9.1.1230-2', git: '1:2.47.3-0+deb13u1', 'apt-listchanges': '4.8', rsync: '3.4.1+ds1-5' };
CD.APT = APT;
const WINPW = CD.WINPW = 'Aur0ra-Svc!2026';
const PGPW = CD.PGPW = 'Bt7!rQz-92kL';
function newHost(name) {
  const d = HOSTS[name];
  if (d.os === 'windows') return { name, os: 'windows', up: true, feat: { 'FS-FileServer': true, 'File-Services': true, 'FS-Resource-Manager': false, 'FS-Data-Deduplication': false, 'Web-Server': false, 'RSAT-FSRM-Mgmt': false }, svc: { lanmanserver: { name: 'LanmanServer', start: 'auto', state: 'running' }, winrm: { name: 'WinRM', start: 'auto', state: 'running' }, w32time: { name: 'W32Time', start: 'auto', state: 'running' } }, fs: { 'c:\\': { t: 'd' }, 'd:\\': { t: 'd' }, 'd:\\partages': { t: 'd', disp: 'D:\\Partages' }, 'd:\\partages\\commun': { t: 'd', disp: 'D:\\Partages\\Commun' } }, user: 'svc-ansible@AURORA.LOCAL', pw: WINPW, reboot: false };
  const fs = {};
  FS.write(fs, '/etc/hostname', name + '\n');
  FS.write(fs, '/etc/os-release', 'PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nVERSION_ID="13"\nVERSION="13 (trixie)"\nVERSION_CODENAME=trixie\nID=debian\n');
  FS.write(fs, '/home/ansible/.ssh/authorized_keys', 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIK3q0b7mWZ1sVq8yJ4bJ1x7T2r9d0aQn3mE5uX8pL2cF ansible@aurora\n', '0600');
  return { name, os: 'linux', up: true, fs, pkgs: { 'ca-certificates': APT['ca-certificates'], curl: APT.curl, 'python3': '3.13.5-1' }, svc: { ssh: { active: 'active', enabled: true }, cron: { active: 'active', enabled: true } }, users: { ansible: { groups: ['sudo'], shell: '/bin/bash' }, quentin: { groups: [], shell: '/bin/bash' } }, pg: null, live: null, reloads: 0, restarts: 0, starts: 0 };
}
// installation d'un paquet et de ses effets réels sur le système (Debian)
const NGINX_CONF = 'user www-data;\nworker_processes auto;\npid /run/nginx.pid;\nerror_log /var/log/nginx/error.log;\ninclude /etc/nginx/modules-enabled/*.conf;\n\nevents {\n\tworker_connections 768;\n}\n\nhttp {\n\tsendfile on;\n\ttcp_nopush on;\n\ttypes_hash_max_size 2048;\n\tinclude /etc/nginx/mime.types;\n\tdefault_type application/octet-stream;\n\tssl_protocols TLSv1.2 TLSv1.3;\n\tssl_prefer_server_ciphers off;\n\taccess_log /var/log/nginx/access.log;\n\tgzip on;\n\tinclude /etc/nginx/conf.d/*.conf;\n\tinclude /etc/nginx/sites-enabled/*;\n}\n';
const NGINX_DEFAULT = '# Default server configuration\n#\nserver {\n\tlisten 80 default_server;\n\tlisten [::]:80 default_server;\n\n\troot /var/www/html;\n\tindex index.html index.htm index.nginx-debian.html;\n\n\tserver_name _;\n\n\tlocation / {\n\t\ttry_files $uri $uri/ =404;\n\t}\n}\n';
function aptInstall(H, name) {
  H.pkgs[name] = APT[name];
  if (name === 'nginx') {
    H.pkgs['nginx-common'] = APT['nginx-common'];
    FS.write(H.fs, '/etc/nginx/nginx.conf', NGINX_CONF); FS.mkdirp(H.fs, '/etc/nginx/conf.d'); FS.mkdirp(H.fs, '/etc/nginx/modules-enabled');
    FS.write(H.fs, '/etc/nginx/sites-available/default', NGINX_DEFAULT); FS.mkdirp(H.fs, '/etc/nginx/sites-enabled');
    H.fs['/etc/nginx/sites-enabled/default'] = { t: 'l', to: '/etc/nginx/sites-available/default' };
    FS.write(H.fs, '/var/www/html/index.nginx-debian.html', '<!DOCTYPE html>\n<html>\n<head>\n<title>Welcome to nginx!</title>\n</head>\n<body>\n<h1>Welcome to nginx!</h1>\n</body>\n</html>\n');
    FS.write(H.fs, '/etc/passwd.www-data', '');
    H.svc.nginx = { active: 'active', enabled: true }; H.live = nginxLoad(H).sites; H.starts++;
  }
  if (name === 'postgresql') { H.pkgs['postgresql-17'] = APT['postgresql-17']; H.svc.postgresql = { active: 'active', enabled: true }; H.pg = H.pg || { roles: { postgres: { pw: null, super: true } }, dbs: { postgres: 'postgres' } }; FS.write(H.fs, '/etc/postgresql/17/main/postgresql.conf', "listen_addresses = 'localhost'\nport = 5432\nmax_connections = 100\n"); }
  if (name === 'fail2ban') H.svc.fail2ban = { active: 'active', enabled: true };
  if (name === 'chrony') H.svc.chrony = { active: 'active', enabled: true };
}
function aptRemove(H, name) { delete H.pkgs[name]; if (name === 'nginx') { delete H.pkgs['nginx-common']; delete H.svc.nginx; H.live = null; } if (name === 'fail2ban') delete H.svc.fail2ban; }
CD.newHost = newHost; CD.aptInstall = aptInstall;

// ===================================================================== nginx simulé : analyse de la configuration, nginx -t, réponses HTTP
const NGX_DIR = new Set('server listen server_name root index location try_files return add_header proxy_pass proxy_set_header proxy_http_version proxy_read_timeout access_log error_log include client_max_body_size gzip gzip_types default_type alias expires deny allow ssl_certificate ssl_certificate_key ssl_protocols charset rewrite limit_req keepalive_timeout server_tokens upstream if set'.split(' '));
function readLink(fs, p) { const n = fs[p]; if (!n) return null; if (n.t === 'l') return fs[n.to] && fs[n.to].t === 'f' ? fs[n.to].c : null; return n.t === 'f' ? n.c : null; }
function nginxParse(src, file) {
  // renvoie { servers:[{ listen:[], names:[], root, index, locs:[{ m, path, ret, body }], headers:[] }], err }
  const servers = []; const stack = []; let cur = null, loc = null; const lines = String(src).split('\n');
  for (let k = 0; k < lines.length; k++) {
    const l = lines[k].replace(/#.*$/, '').trim(); if (!l) continue;
    const toks = l.split(/;\s*/).map(x => x.trim()).filter(Boolean);
    for (let part of toks.length ? toks : [l]) {
      let open = false; if (/\{$/.test(part)) { open = true; part = part.replace(/\s*\{$/, ''); }
      const closes = (part.match(/\}/g) || []).length; part = part.replace(/\}/g, '').trim();
      if (part) {
        const w = part.split(/\s+/); const d = w[0];
        if (!NGX_DIR.has(d)) return { err: `unknown directive "${d}" in ${file}:${k + 1}` };
        if (!open && !/;\s*(\}|$)/.test(lines[k].replace(/#.*$/, '').trim() + (toks.length > 1 ? ';' : '')) && !/[;{}]\s*$/.test(lines[k].replace(/#.*$/, '').trim())) return { err: `directive "${d}" is not terminated by ";" in ${file}:${k + 2}` };
        if (open) {
          if (d === 'server') { if (stack.length) return { err: `"server" directive is not allowed here in ${file}:${k + 1}` }; cur = { listen: [], names: [], root: null, index: ['index.html'], locs: [], headers: [], file }; servers.push(cur); stack.push('server'); }
          else if (d === 'location') { if (!cur) return { err: `"location" directive is not allowed here in ${file}:${k + 1}` }; const exact = w[1] === '='; loc = { m: exact ? '=' : 'prefix', path: exact ? w[2] : w[1], ret: null, root: null, proxy: null }; cur.locs.push(loc); stack.push('location'); }
          else stack.push(d);
        } else if (cur) {
          const arg = w.slice(1).join(' ');
          if (d === 'listen') cur.listen.push(arg); else if (d === 'server_name') cur.names.push(...w.slice(1)); else if (d === 'root') (loc && stack[stack.length - 1] === 'location' ? loc : cur).root = w[1];
          else if (d === 'index') cur.index = w.slice(1); else if (d === 'add_header') cur.headers.push([w[1], w.slice(2).join(' ').replace(/^"|"$/g, '').replace(/\s+always$/, '').replace(/"$/, '')]);
          else if (d === 'return' && loc) { const m = /^(\d{3})(?:\s+"?(.*?)"?)?$/.exec(arg); loc.ret = { code: Number(m ? m[1] : 200), body: m && m[2] ? m[2].replace(/\\n/g, '\n') : '' }; }
          else if (d === 'proxy_pass' && loc) loc.proxy = w[1];
        } else if (!['include', 'user', 'worker_processes', 'pid', 'error_log'].includes(d) && !stack.length && file.includes('sites-')) return { err: `"${d}" directive is not allowed here in ${file}:${k + 1}` };
      }
      for (let c = 0; c < closes; c++) { const t = stack.pop(); if (!t) return { err: `unexpected "}" in ${file}:${k + 1}` }; if (t === 'location') loc = null; if (t === 'server') cur = null; }
    }
  }
  if (stack.length) return { err: `unexpected end of file, expecting "}" in ${file}:${lines.length}` };
  return { servers };
}
function nginxLoad(H) {
  const sites = []; const files = [];
  for (const d of ['/etc/nginx/conf.d', '/etc/nginx/sites-enabled']) for (const n of FS.ls(H.fs, d)) { if (d.endsWith('conf.d') && !n.endsWith('.conf')) continue; files.push(d + '/' + n); }
  for (const f of files) { const src = readLink(H.fs, f); if (src == null) return { err: `open() "${f}" failed (2: No such file or directory) in /etc/nginx/nginx.conf:${f.includes('sites') ? 23 : 22}` }; const r = nginxParse(src, f); if (r.err) return r; sites.push(...r.servers); }
  const defs = {}; for (const s of sites) for (const l of s.listen) if (/default_server/.test(l)) { const port = (/(\d+)/.exec(l.replace(/\[::\]:/, '6:')) || [])[1] + (l.includes('[::]') ? 'v6' : ''); if (defs[port]) return { err: `a duplicate default server for ${l.includes('[::]') ? '[::]' : '0.0.0.0'}:${(/(\d+)/.exec(l.replace('[::]:', '')) || [])[1]} in ${s.file}:${2}` }; defs[port] = s.file; }
  return { sites };
}
function nginxTest(H) { if (!H.pkgs.nginx) return { code: 127, out: 'bash: line 1: nginx: command not found' }; const r = nginxLoad(H); if (r.err) return { code: 1, out: `nginx: [emerg] ${r.err}\nnginx: configuration file /etc/nginx/nginx.conf test failed` }; return { code: 0, out: 'nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful' }; }
// action systemd sur un service : renvoie { ok, msg }
function svcAction(H, name, act) {
  const s = H.svc[name];
  if (!s) return { ok: false, msg: `Could not find the requested service ${name}: host` };
  const failMsg = v => `Unable to ${v} service ${name}: Job for ${name}.service failed because the control process exited with error code.\nSee "systemctl status ${name}.service" and "journalctl -xeu ${name}.service" for details.\n`;
  if (name === 'nginx') {
    const r = nginxLoad(H);
    if (act === 'start') { if (r.err) { s.active = 'failed'; H.live = null; return { ok: false, msg: failMsg('start') }; } s.active = 'active'; H.live = r.sites; H.starts++; return { ok: true }; }
    if (act === 'restart') { H.restarts++; if (r.err) { s.active = 'failed'; H.live = null; return { ok: false, msg: failMsg('restart') }; } s.active = 'active'; H.live = r.sites; return { ok: true }; }
    if (act === 'reload') { if (s.active !== 'active') return { ok: false, msg: `Unable to reload service nginx: nginx.service is not active, cannot reload.\n` }; if (r.err) return { ok: false, msg: `Unable to reload service nginx: Job for nginx.service failed because the control process exited with error code.\nSee "systemctl status nginx.service" and "journalctl -xeu nginx.service" for details.\n` }; H.reloads++; H.live = r.sites; return { ok: true }; }
    if (act === 'stop') { s.active = 'inactive'; H.live = null; return { ok: true }; }
  }
  if (act === 'start' || act === 'restart' || act === 'reload') { s.active = 'active'; if (act === 'restart') H.restarts++; if (act === 'reload') H.reloads++; return { ok: true }; }
  if (act === 'stop') { s.active = 'inactive'; return { ok: true }; }
  return { ok: true };
}
// requête HTTP vers un serveur (curl, ansible.builtin.uri, sondes du pipeline)
function http(L, hostKey, path, hostHeader) {
  const H = L.H[hostKey]; const d = HOSTS[hostKey];
  if (!H || !H.up || H.os !== 'linux') return { err: 7, msg: `Failed to connect to ${d ? d.ip : hostKey} port 80 after 0 ms: Couldn't connect to server` };
  if (!H.svc.nginx || H.svc.nginx.active !== 'active' || !H.live) return { err: 7, msg: `Failed to connect to ${d.ip} port 80 after 0 ms: Couldn't connect to server` };
  const sites = H.live.filter(s => !s.listen.length || s.listen.some(l => /(^|:)80(\s|$)/.test(l)));
  let s = sites.find(x => hostHeader && x.names.includes(hostHeader)) || sites.find(x => x.listen.some(l => /default_server/.test(l))) || sites[0];
  if (!s) return { err: 7, msg: `Failed to connect to ${d.ip} port 80 after 0 ms: Couldn't connect to server` };
  const hdr = [['Server', 'nginx/1.26.3'], ['Date', 'Fri, 18 Dec 2026 16:12:04 GMT']];
  const ex = s.locs.find(l => l.m === '=' && l.path === path);
  const pre = ex || s.locs.filter(l => l.m === 'prefix' && path.startsWith(l.path)).sort((a, b) => b.path.length - a.path.length)[0];
  if (pre && pre.ret) return { code: pre.ret.code, body: pre.ret.body, headers: hdr.concat([['Content-Type', 'application/octet-stream']], s.headers), site: s };
  if (pre && pre.proxy) return { code: 502, body: '<html>\r\n<head><title>502 Bad Gateway</title></head>\r\n<body>\r\n<center><h1>502 Bad Gateway</h1></center>\r\n<hr><center>nginx/1.26.3</center>\r\n</body>\r\n</html>\r\n', headers: hdr.concat([['Content-Type', 'text/html']]), site: s };
  const root = (pre && pre.root) || s.root || '/var/www/html';
  const fp = P.norm(root + '/' + path);
  if (FS.isFile(H.fs, fp)) return { code: 200, body: H.fs[fp].c, headers: hdr.concat([['Content-Type', 'text/html']], s.headers), site: s };
  if (FS.isDir(H.fs, fp)) { for (const i of s.index) if (FS.isFile(H.fs, P.norm(fp + '/' + i))) return { code: 200, body: H.fs[P.norm(fp + '/' + i)].c, headers: hdr.concat([['Content-Type', 'text/html']], s.headers), site: s }; return { code: 403, body: '<html>\r\n<head><title>403 Forbidden</title></head>\r\n<body>\r\n<center><h1>403 Forbidden</h1></center>\r\n<hr><center>nginx/1.26.3</center>\r\n</body>\r\n</html>\r\n', headers: hdr.concat([['Content-Type', 'text/html']]), site: s }; }
  return { code: 404, body: '<html>\r\n<head><title>404 Not Found</title></head>\r\n<body>\r\n<center><h1>404 Not Found</h1></center>\r\n<hr><center>nginx/1.26.3</center>\r\n</body>\r\n</html>\r\n', headers: hdr.concat([['Content-Type', 'text/html']]), site: s };
}
CD.nginx = { parse: nginxParse, load: nginxLoad, test: nginxTest, svc: svcAction };
CD.http = http;
const hostByAddr = a => { a = String(a || '').toLowerCase(); return Object.keys(HOSTS).find(k => k === a || HOSTS[k].ip === a || HOSTS[k].fqdn.toLowerCase() === a || HOSTS[k].fqdn.toLowerCase().split('.')[0] === a) || null; };
CD.hostByAddr = hostByAddr;

// ===================================================================== ansible-vault (format 1.1 AES256 ; chiffrement simulé, réversible par le modèle)
function vaultEncrypt(L, plain, pw, id) {
  L.vseq = (L.vseq || 0) + 1;
  const n = 2 * (64 + 1 + 64 + 1 + 2 * (Math.floor(plain.length / 16) + 1) * 16);
  const hex = hash(plain + '\0' + pw + '\0' + L.vseq, n);
  const lines = hex.match(/.{1,80}/g);
  const text = (id ? `$ANSIBLE_VAULT;1.2;AES256;${id}` : '$ANSIBLE_VAULT;1.1;AES256') + '\n' + lines.join('\n') + '\n';
  L.vault = L.vault || {}; L.vault[hash(lines.join(''), 16)] = { pw, plain };
  return text;
}
function vaultDecrypt(L, text, pws) {
  const lines = String(text).trim().split('\n'); const body = lines.slice(1).map(x => x.trim()).join('');
  const rec = (L.vault || {})[hash(body, 16)];
  if (!pws || !pws.length) { const e = new Error('Attempting to decrypt but no vault secrets found'); e.novault = true; throw e; }
  if (!rec) { const e = new Error('HMAC verification failed: Signature did not match digest.'); e.hmac = true; throw e; }
  if (!pws.includes(rec.pw)) { const e = new Error('Decryption failed (no vault secrets were found that could decrypt)'); e.badpw = true; throw e; }
  return rec.plain;
}
const isVault = s => /^\$ANSIBLE_VAULT;1\.[12];AES256/.test(String(s || '').trimStart());
CD.vault = { encrypt: vaultEncrypt, decrypt: vaultDecrypt, is: isVault };

// ===================================================================== Ansible : configuration, fichiers, erreurs
const ANS_VER = CD.ANS_VER = '2.22.1';
class AnsErr extends Error { constructor(msg, origin, code) { super(msg); this.origin = origin; this.code = code == null ? 1 : code; } }
CD.AnsErr = AnsErr;
function origin(ctx, file, line, col) { if (!file || !line) return ''; const src = FS.read(ctx.fs, file) || ''; const ls = src.split('\n'); const ex = []; for (let k = Math.max(1, line - 2); k <= line; k++) ex.push(`${k} ${ls[k - 1] || ''}`); const w = String(line).length; return `\nOrigin: ${file}:${line}:${col || 1}\n\n${ex.join('\n')}\n${' '.repeat(w + (col || 1))}^ column ${col || 1}`; }
const fmtErr = e => `[ERROR]: ${e.message}${e.origin || ''}`;
function iniParse(src) { const out = {}; let sec = null; for (const l of String(src).split('\n')) { const t = l.replace(/[;#].*$/, '').trim(); if (!t) continue; const m = /^\[(.+)\]$/.exec(t); if (m) { sec = m[1]; out[sec] = out[sec] || {}; continue; } const kv = /^([^=]+?)\s*=\s*(.*)$/.exec(t); if (kv && sec) out[sec][kv[1]] = kv[2]; } return out; }
function loadCfg(fs, cwd, env) {
  const cands = []; if (env.ANSIBLE_CONFIG) cands.push(P.join(cwd, env.ANSIBLE_CONFIG)); cands.push(cwd + '/ansible.cfg', HOME + '/.ansible.cfg', '/etc/ansible/ansible.cfg');
  const file = cands.find(f => FS.isFile(fs, f)) || null; const ini = file ? iniParse(FS.read(fs, file)) : {}; const d = ini.defaults || {}; const base = file ? P.dir(file) : cwd;
  const pth = v => String(v).split(':').filter(Boolean).map(x => P.join(base, x.trim()));
  const home = env.HOME && env.HOME !== HOME ? (x => x.map(y => y === HOME || y.startsWith(HOME + '/') ? env.HOME + y.slice(HOME.length) : y)) : (x => x);
  return { file, base,
    inventory: env.ANSIBLE_INVENTORY ? pth(env.ANSIBLE_INVENTORY) : d.inventory ? pth(d.inventory) : ['/etc/ansible/hosts'],
    roles: home(d.roles_path ? pth(d.roles_path) : [HOME + '/.ansible/roles', '/usr/share/ansible/roles', '/etc/ansible/roles']),
    colls: home(env.ANSIBLE_COLLECTIONS_PATH ? pth(env.ANSIBLE_COLLECTIONS_PATH) : d.collections_path ? pth(d.collections_path) : [HOME + '/.ansible/collections', '/usr/share/ansible/collections']),
    vaultFile: env.ANSIBLE_VAULT_PASSWORD_FILE ? P.join(cwd, env.ANSIBLE_VAULT_PASSWORD_FILE) : d.vault_password_file ? P.join(base, d.vault_password_file) : null,
    remoteUser: d.remote_user || null, forks: Number(d.forks || 5), become: /^(true|yes|1)$/i.test((ini.privilege_escalation || {}).become || ''), stdout: d.stdout_callback || 'default', ini };
}
CD.loadCfg = loadCfg;
function collInstalled(ctx, fq) { const [ns, name] = fq.split('.'); if (ns === 'ansible' && name === 'builtin') return true; return ctx.cfg.colls.some(c => FS.isDir(ctx.fs, `${c}/ansible_collections/${ns}/${name}`)); }
function readYaml(ctx, file, kind) {
  let src = FS.read(ctx.fs, file);
  if (src == null) throw new AnsErr(`Unable to retrieve file contents\nCould not find or access '${file}'`);
  if (isVault(src)) { try { src = vaultDecrypt(ctx.L, src, ctx.vaultPws()); } catch (e) { if (e.novault) throw new AnsErr('Attempting to decrypt but no vault secrets found.'); if (e.badpw) throw new AnsErr(`Decryption failed (no vault secrets were found that could decrypt) for ${file}`); throw new AnsErr(`Vault format unhexlify error: Odd-length string for ${file}`); } }
  try { const r = yamlParse(src); for (const w of r.warns) ctx.warn(`While constructing a mapping from ${file}, line ${w.line}, column ${w.col}, found a duplicate dict key (${w.key}). Using last defined value only.`); return decryptInline(ctx, r.doc, file); }
  catch (e) { if (e instanceof YErr) { const er = new AnsErr(yErrAnsible(e, file, src).replace(/^\[ERROR\]: /, '')); er.raw = true; throw er; } throw e; }
}
function decryptInline(ctx, v, file) { if (Array.isArray(v)) return v.map(x => decryptInline(ctx, x, file)); if (isObj(v)) { if (v.__vault != null) { try { return vaultDecrypt(ctx.L, v.__vault, ctx.vaultPws()); } catch (e) { if (e.novault) throw new AnsErr('Attempting to decrypt but no vault secrets found.'); throw new AnsErr(`Decryption failed (no vault secrets were found that could decrypt) on string for ${file}`); } } const o = {}; for (const k of Object.keys(v)) o[k] = decryptInline(ctx, v[k], file); const p = POS.get(v); if (p) POS.set(o, p); const kp = KPOS.get(v); if (kp) KPOS.set(o, kp); return o; } return v; }
CD.readYaml = readYaml;

// ===================================================================== inventaires (YAML, INI, liste) et variables d'inventaire
function loadInventory(ctx, sources) {
  const inv = { hosts: {}, groups: { all: { vars: {}, children: ['ungrouped'], hosts: [], parents: [] }, ungrouped: { vars: {}, children: [], hosts: [], parents: ['all'] } }, dirs: [], parsed: 0 };
  const grp = (g, parent) => { if (!inv.groups[g]) inv.groups[g] = { vars: {}, children: [], hosts: [], parents: [] }; if (parent && parent !== g) { if (!inv.groups[parent].children.includes(g)) inv.groups[parent].children.push(g); if (!inv.groups[g].parents.includes(parent)) inv.groups[g].parents.push(parent); } return inv.groups[g]; };
  const host = (h, g, vars) => { if (!inv.hosts[h]) inv.hosts[h] = { vars: {}, order: Object.keys(inv.hosts).length }; Object.assign(inv.hosts[h].vars, vars || {}); const G0 = grp(g); if (!G0.hosts.includes(h)) G0.hosts.push(h); };
  const yamlGroup = (name, node, parent, file) => {
    grp(name, parent);
    if (node == null) return;
    if (!isObj(node)) throw new Error(`Invalid "${name}" entry, requires a dictionary, found "<class '${Array.isArray(node) ? 'list' : 'str'}'>" instead.`);
    for (const k of Object.keys(node)) if (!['hosts', 'vars', 'children'].includes(k)) ctx.warn(`Skipping unexpected key (${k}) in group (${name}), only "vars", "children" and "hosts" are valid`);
    if (node.hosts != null) { if (!isObj(node.hosts)) throw new Error(`Invalid "hosts" entry for "${name}" group, requires a dictionary, found "<class '${Array.isArray(node.hosts) ? 'list' : 'str'}'>" instead.`); for (const h of Object.keys(node.hosts)) host(h, name, node.hosts[h] || {}); }
    if (node.vars != null) Object.assign(inv.groups[name].vars, node.vars);
    if (node.children != null) { if (!isObj(node.children)) throw new Error(`Invalid "children" entry for "${name}" group, requires a dictionary, found "<class '${Array.isArray(node.children) ? 'list' : 'str'}'>" instead.`); for (const c of Object.keys(node.children)) yamlGroup(c, node.children[c], name, file); }
  };
  const one = src => {
    if (/,/.test(src) && !FS.exists(ctx.fs, P.join(ctx.cwd, src))) { for (const h of src.split(',').map(x => x.trim()).filter(Boolean)) host(h, 'ungrouped'); inv.parsed++; return; }
    const p = P.join(ctx.cwd, src);
    if (FS.isDir(ctx.fs, p)) { inv.dirs.push(p); for (const n of FS.ls(ctx.fs, p)) { if (['group_vars', 'host_vars'].includes(n) || /\.(md|txt|retry|orig|cfg)$/.test(n) || n[0] === '.') continue; if (FS.isFile(ctx.fs, p + '/' + n)) fileSrc(p + '/' + n); } return; }
    if (!FS.isFile(ctx.fs, p)) { ctx.warn(`Unable to parse ${p} as an inventory source`); return; }
    inv.dirs.push(P.dir(p)); fileSrc(p);
  };
  const fileSrc = p => {
    const src = FS.read(ctx.fs, p); const errs = [];
    if (/\.(ya?ml|json)$/.test(p) || /^\s*(---|all:|\w[\w-]*:\s*$)/m.test(src)) {
      let doc; try { doc = readYaml(ctx, p); } catch (e) { errs.push(['yaml', e.message.split('\n')[0]]); doc = undefined; }
      if (doc !== undefined) { if (!isObj(doc)) errs.push(['yaml', `YAML inventory has invalid structure, it should be a dictionary, got: <class '${Array.isArray(doc) ? 'list' : 'NoneType'}'>`]); else { try { for (const g of Object.keys(doc)) yamlGroup(g, doc[g], g === 'all' ? null : 'all', p); inv.parsed++; return; } catch (e) { errs.push(['yaml', e.message]); } } }
    } else {
      try { let sec = 'ungrouped', kind = 'hosts'; for (const raw of src.split('\n')) { const l = raw.replace(/^\s*[#;].*$/, '').trim(); if (!l) continue; const m = /^\[([^\]:]+)(?::(\w+))?\]$/.exec(l); if (m) { sec = m[1]; kind = m[2] || 'hosts'; grp(sec, sec === 'all' ? null : 'all'); continue; } const w = l.split(/\s+/); if (kind === 'children') grp(w[0], sec); else if (kind === 'vars') { const kv = /^([^=]+?)\s*=\s*(.*)$/.exec(l); if (kv) inv.groups[sec].vars[kv[1]] = scalar(kv[2].replace(/^["']|["']$/g, '')); } else { const vars = {}; for (const x of w.slice(1)) { const kv = /^([^=]+)=(.*)$/.exec(x); if (kv) vars[kv[1]] = scalar(kv[2].replace(/^["']|["']$/g, '')); } host(w[0], sec, vars); } } inv.parsed++; return; } catch (e) { errs.push(['ini', e.message]); }
    }
    ctx.warn(` * Failed to parse ${p} with ${errs.length ? errs[0][0] : 'yaml'} plugin: ${errs.length ? errs[0][1] : 'not an inventory'}`);
    ctx.warn(`Unable to parse ${p} as an inventory source`);
  };
  for (const s of sources) one(s);
  if (!inv.parsed) ctx.warn('No inventory was parsed, only implicit localhost is available');
  // les hôtes sans groupe explicite restent dans ungrouped ; all contient tout
  for (const g of Object.keys(inv.groups)) if (g !== 'all' && !inv.groups[g].parents.length) { inv.groups[g].parents.push('all'); if (!inv.groups.all.children.includes(g)) inv.groups.all.children.push(g); }
  for (const h of Object.keys(inv.hosts)) { const gs = Object.keys(inv.groups).filter(g => inv.groups[g].hosts.includes(h)); if (gs.length > 1) inv.groups.ungrouped.hosts = inv.groups.ungrouped.hosts.filter(x => x !== h); }
  return inv;
}
function groupsOf(inv, h) { const out = new Set(); const up = g => { if (out.has(g)) return; out.add(g); for (const p of inv.groups[g].parents) up(p); }; for (const g of Object.keys(inv.groups)) if (inv.groups[g].hosts.includes(h)) up(g); out.add('all'); return out; }
function groupHosts(inv, g) { const out = []; const seen = new Set(); const walk = x => { if (seen.has(x) || !inv.groups[x]) return; seen.add(x); for (const h of inv.groups[x].hosts) if (!out.includes(h)) out.push(h); for (const c of inv.groups[x].children) walk(c); }; walk(g); return out.sort((a, b) => inv.hosts[a].order - inv.hosts[b].order); }
function depth(inv, g) { let d = 0, cur = [g]; while (cur.length && d < 20) { const nx = []; for (const x of cur) for (const p of (inv.groups[x] || { parents: [] }).parents) nx.push(p); if (!nx.length) break; cur = nx; d++; } return d; }
function matchPattern(ctx, inv, pat) {
  const all = Object.keys(inv.hosts).sort((a, b) => inv.hosts[a].order - inv.hosts[b].order);
  let res = []; const parts = String(pat).split(/[:,](?![^[]*\])/).map(x => x.trim()).filter(Boolean);
  const one = p => { if (p === 'all' || p === '*') return all; if (inv.groups[p]) return groupHosts(inv, p); if (inv.hosts[p]) return [p]; if (/[*?]/.test(p)) { const re = new RegExp('^' + p.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$'); return all.filter(h => re.test(h)).concat(Object.keys(inv.groups).filter(g => re.test(g)).flatMap(g => groupHosts(inv, g))); } if (p === 'localhost') return ['localhost']; ctx.warn(`Could not match supplied host pattern, ignoring: ${p}`); return []; };
  for (const p of parts) { if (p[0] === '!') { const ex = one(p.slice(1)); res = res.filter(h => !ex.includes(h)); } else if (p[0] === '&') { const it = one(p.slice(1)); res = res.filter(h => it.includes(h)); } else for (const h of one(p)) if (!res.includes(h)) res.push(h); }
  return res;
}
// fichiers group_vars / host_vars à côté de l'inventaire et du playbook
function varFiles(ctx, dir, kind, name) {
  const out = []; const base = `${dir}/${kind}/${name}`;
  for (const ext of ['', '.yml', '.yaml', '.json']) if (FS.isFile(ctx.fs, base + ext)) out.push(base + ext);
  if (FS.isDir(ctx.fs, base)) for (const n of FS.ls(ctx.fs, base)) if (/\.(ya?ml|json)$/.test(n) || !n.includes('.')) out.push(base + '/' + n);
  return out;
}
function loadVarFiles(ctx, files) { const v = {}; for (const f of files) { const d = readYaml(ctx, f); if (d == null) continue; if (!isObj(d)) throw new AnsErr(`Invalid vars file ${f}: vars must be a dictionary`); Object.assign(v, d); ctx.used.push(f); } return v; }
function hostVars(ctx, inv, h, playDir) {
  const gs = [...groupsOf(inv, h)].sort((a, b) => (a === 'all' ? -1 : b === 'all' ? 1 : depth(inv, a) - depth(inv, b) || a.localeCompare(b)));
  const v = {};
  for (const g of gs) Object.assign(v, inv.groups[g].vars);
  const dirs = inv.dirs.concat(playDir && !inv.dirs.includes(playDir) ? [playDir] : []);
  for (const g of gs) for (const d of dirs) Object.assign(v, loadVarFiles(ctx, varFiles(ctx, d, 'group_vars', g)));
  Object.assign(v, inv.hosts[h] ? inv.hosts[h].vars : {});
  for (const d of dirs) Object.assign(v, loadVarFiles(ctx, varFiles(ctx, d, 'host_vars', h)));
  return { vars: v, groups: gs.filter(g => g !== 'all' && g !== 'ungrouped').concat(gs.includes('ungrouped') && !gs.some(g => !['all', 'ungrouped'].includes(g)) ? ['ungrouped'] : []) };
}
CD.inv = { load: loadInventory, match: matchPattern, groupsOf, groupHosts, hostVars };

// ===================================================================== utilitaires de sortie Ansible
const banner = t => { const s = t + ' '; return s + '*'.repeat(Math.max(3, 80 - s.length)); };
const sortKeys = v => Array.isArray(v) ? v.map(sortKeys) : isObj(v) ? Object.keys(v).sort().reduce((o, k) => { o[k] = sortKeys(v[k]); return o; }, {}) : v;
const j1 = v => JSON.stringify(sortKeys(v)).replace(/","/g, '", "').replace(/":/g, '": ').replace(/,"/g, ', "').replace(/\[",/g, '[",');
const j4 = v => JSON.stringify(sortKeys(v), null, 4);
CD.out = { banner, j1, j4 };
// diff unifié (LCS) : --diff d'Ansible, git diff, éditeur de pipeline
function lcsDiff(a, b) {
  const A = a, B = b, n = A.length, m = B.length; const dp = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const ops = []; let i = 0, j = 0; while (i < n && j < m) { if (A[i] === B[j]) { ops.push([' ', A[i], i, j]); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) { ops.push(['-', A[i], i, j]); i++; } else { ops.push(['+', B[j], i, j]); j++; } }
  while (i < n) { ops.push(['-', A[i], i, j]); i++; } while (j < m) { ops.push(['+', B[j], i, j]); j++; }
  return ops;
}
function udiff(before, after, ctxN = 3) {
  const sp = s => { if (s == null || s === '') return []; const l = String(s).split('\n'); if (l[l.length - 1] === '') l.pop(); return l; };
  const A = sp(before), B = sp(after); const ops = lcsDiff(A, B);
  const hunks = []; let k = 0;
  while (k < ops.length) { if (ops[k][0] === ' ') { k++; continue; } let s = Math.max(0, k - ctxN), e = k; while (e < ops.length) { if (ops[e][0] !== ' ') { e++; continue; } let r = e; while (r < ops.length && ops[r][0] === ' ') r++; if (r - e > ctxN * 2 || r === ops.length) { e = Math.min(ops.length, e + ctxN); break; } e = r; } hunks.push(ops.slice(s, e)); k = e; }
  return hunks.map(h => { const a0 = h.find(o => o[0] !== '+'), b0 = h.find(o => o[0] !== '-'); const la = h.filter(o => o[0] !== '+').length, lb = h.filter(o => o[0] !== '-').length; const sa = la ? a0[2] + 1 : (h[0][2]), sb = lb ? b0[3] + 1 : (h[0][3]); return `@@ -${sa}${la === 1 ? '' : ',' + la} +${sb}${lb === 1 ? '' : ',' + lb} @@\n` + h.map(o => o[0] + o[1]).join('\n'); }).join('\n');
}
CD.udiff = udiff; CD.lcsDiff = lcsDiff;

// ===================================================================== modules : registre et résolution
const MODS = {};
const BUILTIN = 'ping setup gather_facts apt package dnf service systemd systemd_service copy template file lineinfile blockinfile user group command shell debug assert fail set_fact meta uri wait_for stat pause include_tasks import_tasks include_role import_role include_vars get_url replace'.split(' ');
const mod = (fq, fn, o = {}) => { MODS[fq] = Object.assign({ fq, fn }, o); };
function resolveAction(ctx, key) {
  if (MODS[key]) return collInstalled(ctx, key.split('.').slice(0, 2).join('.')) ? MODS[key] : { missing: true, fq: key };
  if (BUILTIN.includes(key) && MODS['ansible.builtin.' + key]) return MODS['ansible.builtin.' + key];
  if (key.startsWith('ansible.legacy.') && MODS['ansible.builtin.' + key.slice(15)]) return MODS['ansible.builtin.' + key.slice(15)];
  if (/^win_/.test(key) && MODS['ansible.windows.' + key]) return collInstalled(ctx, 'ansible.windows') ? Object.assign({ short: true }, MODS['ansible.windows.' + key]) : null;
  if (/^postgresql_/.test(key) && MODS['community.postgresql.' + key]) return collInstalled(ctx, 'community.postgresql') ? MODS['community.postgresql.' + key] : null;
  if (key.split('.').length === 3) return { missing: true, fq: key };
  return null;
}
CD.mods = MODS; CD.BUILTIN = BUILTIN;
const TASK_KW = new Set('name action local_action args when loop with_items with_list with_dict loop_control notify register changed_when failed_when ignore_errors ignore_unreachable tags become become_user become_method check_mode diff delegate_to run_once no_log vars environment listen retries delay until block rescue always any_errors_fatal throttle timeout collections module_defaults debugger remote_user connection port'.split(' '));
const PLAY_KW = new Set('name hosts become become_user become_method gather_facts gather_subset vars vars_files vars_prompt roles tasks pre_tasks post_tasks handlers serial max_fail_percentage any_errors_fatal tags environment collections strategy order check_mode diff remote_user connection module_defaults ignore_errors ignore_unreachable force_handlers run_once throttle timeout no_log port fact_path debugger'.split(' '));
// arguments libres « clé=valeur » (avec guillemets)
function kvParse(s, rawCmd) {
  const out = {}; const rest = []; const re = /\s*((?:[^\s'"=]+)=(?:'[^']*'|"(?:[^"\\]|\\.)*"|\S*)|'[^']*'|"(?:[^"\\]|\\.)*"|\S+)/g; let m;
  while ((m = re.exec(s))) { const t = m[1]; const kv = /^([A-Za-z_][\w]*)=(.*)$/.exec(t); if (kv && (!rawCmd || ['creates', 'removes', 'chdir', 'executable'].includes(kv[1]))) out[kv[1]] = kv[2].replace(/^'(.*)'$/, '$1').replace(/^"(.*)"$/, '$1'); else rest.push(t); }
  if (rest.length) out._raw_params = rest.join(' ');
  return out;
}
// normalisation d'une tâche brute (YAML) -> { action, args, kw... }
function normTask(ctx, raw, file, role, isHandler) {
  const pos = POS.get(raw) || { line: 1, col: 1 };
  if (!isObj(raw)) throw new AnsErr(`A malformed block was encountered while loading tasks: ${pyRepr(raw)} should be a list or None`, origin(ctx, file, pos.line, pos.col));
  if (raw.block) { const t = { block: true, name: raw.name, file, line: pos.line, role, raw }; for (const k of Object.keys(raw)) if (!TASK_KW.has(k)) throw new AnsErr(`'${k}' is not a valid attribute for a Block`, origin(ctx, file, pos.line, pos.col)); t.when = raw.when; t.tags = raw.tags; t.become = raw.become; t.becomeUser = raw.become_user; t.ignore = raw.ignore_errors; t.items = taskList(ctx, raw.block, file, role); t.rescue = taskList(ctx, raw.rescue || [], file, role); t.always = taskList(ctx, raw.always || [], file, role); return t; }
  const acts = Object.keys(raw).filter(k => !TASK_KW.has(k));
  if (raw.action || raw.local_action) acts.push(raw.action ? '__action' : '__local');
  if (!acts.length) throw new AnsErr('no module/action detected in task.', origin(ctx, file, pos.line, pos.col));
  if (acts.length > 1) throw new AnsErr(`conflicting action statements: ${acts.join(', ')}`, origin(ctx, file, pos.line, pos.col));
  let key = acts[0], args = raw[key];
  if (key === '__action' || key === '__local') { const s = String(raw.action || raw.local_action).trim().split(/\s+/); key = s[0]; args = s.slice(1).join(' '); }
  const m = resolveAction(ctx, key);
  if (!m || m.missing) { const ln = (KPOS.get(raw) || {})[acts[0]] || pos.line; throw new AnsErr(`couldn't resolve module/action '${key}'. This often indicates a misspelling, missing collection, or incorrect module path.`, origin(ctx, file, ln, pos.col)); }
  let a = {};
  if (typeof args === 'string') a = kvParse(args, /command|shell|win_shell|win_command/.test(m.fq));
  else if (isObj(args)) a = Object.assign({}, args);
  else if (args != null && args !== true) a = { _raw_params: String(args) };
  if (isObj(raw.args)) a = Object.assign({}, raw.args, a);
  const t = { action: m.fq, key, short: !key.includes('.'), args: a, freeForm: typeof args === 'string', name: raw.name, file, line: pos.line, col: pos.col, role, raw, handler: !!isHandler };
  for (const k of ['when', 'loop', 'with_items', 'with_list', 'loop_control', 'notify', 'register', 'changed_when', 'failed_when', 'ignore_errors', 'tags', 'become', 'become_user', 'check_mode', 'diff', 'delegate_to', 'run_once', 'no_log', 'vars', 'listen']) if (own(raw, k)) t[k === 'become_user' ? 'becomeUser' : k] = raw[k];
  if (m.fq === 'ansible.builtin.include_tasks' || m.fq === 'ansible.builtin.import_tasks') { const f = typeof args === 'string' ? args.trim() : (a.file || a._raw_params); t.inc = f; if (m.fq === 'ansible.builtin.import_tasks') { const p = P.join(P.dir(file), f); if (!FS.isFile(ctx.fs, p)) throw new AnsErr(`Could not find or access '${f}' on the Ansible Controller.`, origin(ctx, file, pos.line, pos.col)); t.items = taskList(ctx, readYaml(ctx, p) || [], p, role); t.block = true; t.rescue = []; t.always = []; } }
  if (m.fq === 'ansible.builtin.import_role' || m.fq === 'ansible.builtin.include_role') { t.roleName = a.name; if (m.fq === 'ansible.builtin.import_role') { const R = loadRole(ctx, a.name, file, pos.line); t.items = R.tasks; t.block = true; t.rescue = []; t.always = []; t.importedRole = R; } }
  return t;
}
function taskList(ctx, list, file, role, isHandler) {
  if (list == null) return [];
  if (!Array.isArray(list)) { const p = POS.get(list) || { line: 1, col: 1 }; throw new AnsErr(`A malformed block was encountered while loading ${isHandler ? 'handlers' : 'tasks'}: ${pyRepr(list).slice(0, 80)} should be a list or None`, origin(ctx, file, p.line, p.col)); }
  return list.map(r => normTask(ctx, r, file, role, isHandler));
}
// rôles
function roleDirs(ctx, playDir) { return [playDir + '/roles'].concat(ctx.cfg.roles, [playDir]); }
function loadRole(ctx, name, file, line, playDir) {
  playDir = playDir || ctx.playDir || ctx.cwd;
  const dirs = roleDirs(ctx, playDir); let dir = null;
  if (/\./.test(name) && name.split('.').length === 3) { const [ns, c, r] = name.split('.'); for (const cp of ctx.cfg.colls) if (FS.isDir(ctx.fs, `${cp}/ansible_collections/${ns}/${c}/roles/${r}`)) dir = `${cp}/ansible_collections/${ns}/${c}/roles/${r}`; }
  for (const d of dirs) if (!dir && FS.isDir(ctx.fs, P.join(d, name))) dir = P.join(d, name);
  if (!dir) throw new AnsErr(`the role '${name}' was not found in ${dirs.join(':')}`, origin(ctx, file, line, 7));
  const rn = P.base(dir); const f = sub => ['.yml', '.yaml', ''].map(e => `${dir}/${sub}/main${e}`).find(p => FS.isFile(ctx.fs, p));
  const R = { name: rn, dir, defaults: {}, vars: {}, tasks: [], handlers: [], deps: [] };
  if (f('defaults')) R.defaults = readYaml(ctx, f('defaults')) || {};
  if (f('vars')) R.vars = readYaml(ctx, f('vars')) || {};
  if (f('meta')) { const m = readYaml(ctx, f('meta')) || {}; R.deps = (m.dependencies || []).map(d => typeof d === 'string' ? d : d.role || d.name); }
  if (f('tasks')) R.tasks = taskList(ctx, readYaml(ctx, f('tasks')), f('tasks'), R);
  if (f('handlers')) R.handlers = taskList(ctx, readYaml(ctx, f('handlers')), f('handlers'), R, true);
  ctx.rolesLoaded[rn] = R;
  return R;
}
// playbook
function loadPlaybook(ctx, file) {
  if (!FS.isFile(ctx.fs, file)) throw new AnsErr(`the playbook: ${P.rel(ctx.cwd, file)} could not be found`);
  const doc = readYaml(ctx, file);
  if (doc == null) throw new AnsErr(`Empty playbook, nothing to do: ${file}`);
  if (!Array.isArray(doc)) { const p = POS.get(doc) || { line: 1, col: 1 }; throw new AnsErr(`A playbook must be a list of plays, got a <class 'dict'> instead`, origin(ctx, file, p.line, p.col)); }
  const playDir = P.dir(file); ctx.playDir = playDir;
  const plays = [];
  for (const raw of doc) {
    const pos = POS.get(raw) || { line: 1, col: 1 };
    if (!isObj(raw)) throw new AnsErr(`playbook entries must be either valid plays or 'import_playbook' statements`, origin(ctx, file, pos.line, pos.col));
    if (raw.import_playbook || raw['ansible.builtin.import_playbook']) { const sub = P.join(playDir, raw.import_playbook || raw['ansible.builtin.import_playbook']); plays.push(...loadPlaybook(ctx, sub)); ctx.playDir = playDir; continue; }
    for (const k of Object.keys(raw)) if (!PLAY_KW.has(k)) throw new AnsErr(`'${k}' is not a valid attribute for a Play`, origin(ctx, file, (KPOS.get(raw) || {})[k] || pos.line, pos.col));
    if (raw.hosts == null) throw new AnsErr(`the field 'hosts' is required but was not set`, origin(ctx, file, pos.line, pos.col));
    const pl = { raw, name: raw.name, hosts: raw.hosts, file, line: pos.line, playDir, become: raw.become, becomeUser: raw.become_user, gather: raw.gather_facts !== false, vars: raw.vars || {}, varsFiles: raw.vars_files || [], serial: raw.serial, maxFail: raw.max_fail_percentage, tags: raw.tags, anyFatal: raw.any_errors_fatal };
    pl.pre = taskList(ctx, raw.pre_tasks, file); pl.tasks = taskList(ctx, raw.tasks, file); pl.post = taskList(ctx, raw.post_tasks, file); pl.handlers = taskList(ctx, raw.handlers, file, null, true);
    pl.roles = (raw.roles || []).map(r => { const nm = typeof r === 'string' ? r : (r.role || r.name); const R = loadRole(ctx, nm, file, (POS.get(raw.roles) || pos).line, playDir); const deps = R.deps.map(d => loadRole(ctx, d, file, pos.line, playDir)); return { R, deps, vars: isObj(r) ? r.vars || Object.fromEntries(Object.entries(r).filter(([k]) => !['role', 'name', 'tags', 'when'].includes(k))) : {}, tags: isObj(r) ? r.tags : null }; });
    plays.push(pl);
  }
  return plays;
}
CD.loadPlaybook = loadPlaybook;

// ===================================================================== contexte d'exécution Ansible
// o : { L, fs, cwd, env, user, vaultPws:[], check, diff, limit, tags, skip, extra:{}, inv:[sources], reach: f(hostKey) -> bool, ci }
function mkCtx(o) {
  const ctx = Object.assign({ out: [], warns: [], used: [], rolesLoaded: {}, hs: {}, stats: {}, ev: [] }, o);
  ctx.env = ctx.env || {}; ctx.fs = ctx.fs || ctx.L.fs; ctx.user = ctx.user || 'quentin';
  ctx.cfg = loadCfg(ctx.fs, ctx.cwd, ctx.env);
  ctx.warn = m => { if (!ctx.warns.includes(m)) { ctx.warns.push(m); ctx.out.push(`[WARNING]: ${m}`); } };
  ctx.p = s => ctx.out.push(s);
  ctx.vaultPws = () => { const pws = (o.vaultPws || []).slice(); const vf = ctx.vaultFile || ctx.cfg.vaultFile; if (vf) { const s = FS.read(ctx.fs, vf); if (s != null) pws.push(s.replace(/\n$/, '')); } return pws; };
  return ctx;
}
CD.mkCtx = mkCtx;
const OMIT = '__omit_place_holder__aurora';
function mkScope(ctx, layers, extra) {
  const all = layers.concat([ctx.extra || {}]).concat(extra ? [extra] : []);
  const guard = new Set();
  const scope = n => {
    for (let k = all.length - 1; k >= 0; k--) if (all[k] && own(all[k], n)) { const v = all[k][n]; if (typeof v === 'string' && /\{\{|\{%/.test(v)) { if (guard.has(n)) throw new JErr(`recursive loop detected in template string: ${v}`); guard.add(n); try { return templ(v, scope); } finally { guard.delete(n); } } if (isObj(v) || Array.isArray(v)) return templDeep(v, scope); return v; }
    if (n === 'omit') return OMIT;
    if (n === '__lookup') return (kind, a) => { if (kind === 'env') return ctx.env[a[0]] || ''; if (kind === 'file') { const p = P.join(ctx.playDir || ctx.cwd, a[0]); const s = FS.read(ctx.fs, p); if (s == null) throw new JErr(`The 'file' lookup had an issue accessing the file '${a[0]}'. file not found, use -vvvvv to see paths searched`); return s.replace(/\n$/, ''); } if (kind === 'ansible.builtin.password' || kind === 'password') return hash(a[0], 20); throw new JErr(`lookup plugin (${kind}) not found`); };
    return undefined;
  };
  return scope;
}
function templ(v, scope) {
  if (typeof v !== 'string' || !/\{\{|\{%/.test(v)) return v;
  const m = /^\s*\{\{\s*([\s\S]*?)\s*\}\}\s*$/.exec(v);
  if (m && !m[1].includes('}}') && !m[1].includes('{{')) { const r = jexpr(m[1], scope); if (isU(r)) throw new JErr(r.msg); return r; }
  return jtemplate(v, scope, { trim: false });
}
function templDeep(v, scope) { if (Array.isArray(v)) return v.map(x => templDeep(x, scope)); if (isObj(v)) { if (v.__vault != null) return v; const o = {}; for (const k of Object.keys(v)) { const x = templDeep(v[k], scope); if (x !== OMIT) o[k] = x; } return o; } return templ(v, scope); }
function cond(expr, scope) { const list = Array.isArray(expr) ? expr : [expr]; for (const e of list) { if (typeof e === 'boolean') { if (!e) return false; continue; } let s = String(e).trim(); const m = /^\{\{\s*([\s\S]*)\s*\}\}$/.exec(s); if (m) s = m[1]; const r = jexpr(s, scope); if (isU(r)) throw new JErr(r.msg); if (!truthy(r)) return false; } return true; }
CD.templ = templ; CD.cond = cond;
// faits d'un hôte (setup)
function factsOf(L, hk) {
  const H = L.H[hk], d = HOSTS[hk];
  if (H.os === 'windows') return { ansible_hostname: 'SRV-FICHIERS01', ansible_fqdn: d.fqdn, ansible_os_family: 'Windows', ansible_distribution: 'Microsoft Windows Server 2025 Standard', ansible_distribution_version: '10.0.26100.0', ansible_os_name: 'Microsoft Windows Server 2025 Standard', ansible_architecture: '64-bit', ansible_processor_count: d.cpu, ansible_memtotal_mb: d.mem, ansible_ip_addresses: [d.ip], ansible_domain: 'aurora.local', ansible_powershell_version: 5, ansible_system: 'Win32NT' };
  return { ansible_hostname: hk, ansible_fqdn: d.fqdn, ansible_nodename: hk, ansible_domain: 'aurora.local', ansible_os_family: 'Debian', ansible_distribution: 'Debian', ansible_distribution_major_version: '13', ansible_distribution_version: '13.2', ansible_distribution_release: 'trixie', ansible_distribution_file_variety: 'Debian', ansible_system: 'Linux', ansible_kernel: '6.12.57+deb13-amd64', ansible_architecture: 'x86_64', ansible_processor_vcpus: d.cpu, ansible_processor_cores: d.cpu, ansible_memtotal_mb: d.mem, ansible_python_version: '3.13.5', ansible_default_ipv4: { address: d.ip, interface: 'ens18', gateway: d.ip.replace(/\.\d+$/, '.1'), netmask: '255.255.255.0' }, ansible_service_mgr: 'systemd', ansible_pkg_mgr: 'apt', ansible_virtualization_type: 'kvm', ansible_virtualization_role: 'guest' };
}
CD.factsOf = factsOf;
// connexion à un hôte : { ok, hk } ou { unreachable: msg }
function connect(ctx, h, scope) {
  if (h === 'localhost') return { ok: true, hk: null, local: true };
  const conn = scope('ansible_connection') || 'ssh';
  if (conn === 'local') return { ok: true, hk: null, local: true };
  const addr = scope('ansible_host') || h; const hk = hostByAddr(addr);
  if (!hk) return { unreachable: `Failed to connect to the host via ssh: ssh: Could not resolve hostname ${addr}: Name or service not known` };
  const d = HOSTS[hk], H = ctx.L.H[hk];
  if (!H || !H.up || (ctx.reach && !ctx.reach(hk))) return { unreachable: conn === 'winrm' || conn === 'psrp' ? `${conn === 'psrp' ? 'psrp' : 'winrm'} connection error: HTTPSConnectionPool(host='${d.ip}', port=5986): Max retries exceeded with url: /wsman (Caused by ConnectTimeoutError(<urllib3.connection.HTTPSConnection object at 0x7f3a2c1e9a90>, 'Connection to ${d.ip} timed out. (connect timeout=30)'))` : `Failed to connect to the host via ssh: ssh: connect to host ${d.ip} port 22: Connection timed out` };
  if (H.os === 'windows') {
    if (conn !== 'winrm' && conn !== 'psrp') return { unreachable: `Failed to connect to the host via ssh: ssh: connect to host ${d.ip} port 22: Connection refused` };
    let user, pw; try { user = scope('ansible_user'); pw = scope('ansible_password'); } catch (e) { return { error: e.message }; }
    if (!user || pw == null) return { unreachable: `${conn === 'psrp' ? 'psrp' : 'ntlm'}: the specified credentials were rejected by the server` };
    if (!/svc-ansible/i.test(String(user)) || pw !== H.pw) return { unreachable: `${conn === 'psrp' ? 'psrp' : 'ntlm'}: the specified credentials were rejected by the server` };
    return { ok: true, hk, win: true };
  }
  if (conn !== 'ssh' && conn !== 'paramiko' && conn !== 'smart') return { unreachable: `Failed to connect to the host via ${conn}: ${conn === 'winrm' ? `HTTPConnectionPool(host='${d.ip}', port=5985): Max retries exceeded with url: /wsman (Caused by NewConnectionError: Connection refused)` : 'connection refused'}` };
  const user = scope('ansible_user') || ctx.cfg.remoteUser || ctx.user;
  if (user !== 'ansible') return { unreachable: `Failed to connect to the host via ssh: ${user}@${d.ip}: Permission denied (publickey).` };
  return { ok: true, hk };
}
// ===================================================================== commandes exécutées sur un hôte Linux (command, shell, ad hoc)
function hostCmd(L, hk, cmd, become) {
  const H = L.H[hk]; let c = String(cmd).trim(); const r = (rc, out, err) => ({ rc, stdout: out || '', stderr: err || '' });
  if (/^sudo\s+/.test(c)) { c = c.replace(/^sudo\s+/, ''); become = true; }
  const w = c.split(/\s+/); const t = w[0];
  if (H.os === 'windows') return r(1, '', `The term '${t}' is not recognized as a name of a cmdlet, function, script file, or executable program.`);
  switch (t) {
    case 'true': return r(0); case 'false': return r(1);
    case 'echo': return r(0, w.slice(1).join(' ').replace(/^["']|["']$/g, ''));
    case 'hostname': return r(0, w[1] === '-f' ? HOSTS[hk].fqdn : hk);
    case 'whoami': return r(0, become ? 'root' : 'ansible'); case 'id': return r(0, become ? 'uid=0(root) gid=0(root) groups=0(root)' : 'uid=1001(ansible) gid=1001(ansible) groups=1001(ansible),27(sudo)');
    case 'uptime': return r(0, ' 16:12:04 up 41 days,  3:07,  1 user,  load average: 0.08, 0.05, 0.01');
    case 'systemctl': { const sub = w[1], n = (w[2] || '').replace(/\.service$/, ''); const s = H.svc[n]; if (sub === 'is-active') return s ? r(s.active === 'active' ? 0 : 3, s.active) : r(4, 'inactive'); if (sub === 'is-enabled') return s ? r(s.enabled ? 0 : 1, s.enabled ? 'enabled' : 'disabled') : r(4, '', `Failed to get unit file state for ${n}.service: No such file or directory`); if (sub === 'status') return s ? r(s.active === 'active' ? 0 : 3, `● ${n}.service\n     Loaded: loaded (/usr/lib/systemd/system/${n}.service; ${s.enabled ? 'enabled' : 'disabled'}; preset: enabled)\n     Active: ${s.active === 'active' ? 'active (running) since Fri 2026-12-18 09:02:11 CET; 7h ago' : s.active === 'failed' ? 'failed (Result: exit-code) since Fri 2026-12-18 16:41:52 CET; 2min ago' : 'inactive (dead)'}`) : r(4, '', `Unit ${n}.service could not be found.`); if (!become) return r(1, '', `Failed to ${sub} ${n}.service: Access denied\nSee system logs and 'systemctl status ${n}.service' for details.`); if (['start', 'stop', 'restart', 'reload'].includes(sub)) { const x = svcAction(H, n, sub); return x.ok ? r(0) : r(1, '', x.msg.replace(/^Unable to \w+ service \w+: /, '')); } return r(1, '', `Unknown command verb '${sub}'.`); }
    case 'nginx': { if (w[1] === '-v' || w[1] === '-V') return H.pkgs.nginx ? r(0, '', 'nginx version: nginx/1.26.3') : r(127, '', '/bin/sh: 1: nginx: not found'); if (w[1] === '-t') { if (!become) return r(1, '', 'nginx: [alert] could not open error log file: open() "/var/log/nginx/error.log" failed (13: Permission denied)\n2026/12/18 16:12:04 [emerg] 4242#4242: open() "/run/nginx.pid" failed (13: Permission denied)\nnginx: configuration file /etc/nginx/nginx.conf test failed'); const x = nginxTest(H); return r(x.code, '', x.out); } return r(1, '', 'nginx: invalid option'); }
    case 'cat': { const p = w[1]; const s = readLink(H.fs, p); if (s == null) return r(1, '', `cat: ${p}: No such file or directory`); return r(0, s.replace(/\n$/, '')); }
    case 'ls': { const p = w.filter(x => !x.startsWith('-'))[1] || '/home/ansible'; if (!FS.exists(H.fs, p)) return r(2, '', `ls: cannot access '${p}': No such file or directory`); return r(0, FS.isDir(H.fs, p) ? FS.ls(H.fs, p).join('\n') : p); }
    case 'test': { const p = w[2]; if (w[1] === '-f') return r(FS.isFile(H.fs, p) || (H.fs[p] && H.fs[p].t === 'l') ? 0 : 1); if (w[1] === '-d') return r(FS.isDir(H.fs, p) ? 0 : 1); if (w[1] === '-e') return r(FS.exists(H.fs, p) ? 0 : 1); return r(2); }
    case 'df': return r(0, 'Filesystem      Size  Used Avail Use% Mounted on\n/dev/sda1        30G  6.1G   22G  22% /');
    case 'free': return r(0, `               total        used        free      shared  buff/cache   available\nMem:            ${HOSTS[hk].mem}        1184        ${HOSTS[hk].mem - 1900}          12         716        ${HOSTS[hk].mem - 1184}\nSwap:              0           0           0`);
    case 'dpkg': case 'apt': { if (w[1] === '-l' || w[1] === 'list') { const n = w[w.length - 1]; return H.pkgs[n] ? r(0, `ii  ${pad(n, 14)} ${pad(H.pkgs[n], 24)} amd64`) : r(1, '', `dpkg-query: no packages found matching ${n}`); } return r(1, '', 'E: Invalid operation'); }
    case 'curl': { const url = w.find(x => /^https?:/.test(x)) || ''; const m = /^https?:\/\/([^/:]+)(?::\d+)?(\/.*)?$/.exec(url); if (!m) return r(3, '', 'curl: (3) URL rejected: Malformed input to a URL function'); const target = /^(localhost|127\.0\.0\.1)$/.test(m[1]) ? hk : hostByAddr(m[1]); const res = target ? http(L, target, m[2] || '/', m[1]) : { err: 6, msg: `Could not resolve host: ${m[1]}` }; if (res.err) return r(res.err, '', `curl: (${res.err}) ${res.msg}`); return r(0, String(res.body).replace(/\n$/, '')); }
    case 'psql': return H.pg ? r(0, ' ?column? \n----------\n        1\n(1 row)') : r(127, '', '/bin/sh: 1: psql: not found');
    default: return r(127, '', `/bin/sh: 1: ${t}: not found`);
  }
}
CD.hostCmd = hostCmd;

// ===================================================================== implémentation des modules
const needRoot = R => !R.become;
const MODE = m => m == null ? null : typeof m === 'number' ? '0' + m.toString(8) : String(m).replace(/^(?=[0-7]{3}$)/, '0');
const fileAttrsChanged = (n, a) => (a.mode != null && MODE(a.mode) !== (n.m || '0644')) || (a.owner != null && a.owner !== (n.o || 'root')) || (a.group != null && a.group !== (n.g || 'root'));
const setAttrs = (n, a, def) => { n.m = a.mode != null ? MODE(a.mode) : (n.m || def || '0644'); n.o = a.owner != null ? String(a.owner) : (n.o || 'root'); n.g = a.group != null ? String(a.group) : (n.g || 'root'); };
const tmpPath = (R, b) => `${HOME}/.ansible/tmp/ansible-local-${hash(R.ctx.runId + 'l', 7)}${hash(R.ctx.runId, 3)}/tmp${hash(R.ctx.runId + b, 8)}/${b}`;
function lookupFile(R, kind, src) {
  const cands = [];
  if (R.task.role) cands.push(`${R.task.role.dir}/${kind}/${src}`, `${R.task.role.dir}/${src}`, `${R.task.role.dir}/tasks/${kind}/${src}`);
  const pd = R.ctx.playDir || R.ctx.cwd; cands.push(`${pd}/${kind}/${src}`, `${pd}/${src}`);
  if (src.startsWith('/')) cands.unshift(src);
  const f = cands.map(c => P.norm(c)).find(c => FS.isFile(R.ctx.fs, c));
  return { f, cands: [...new Set(cands.map(c => P.norm(c)))] };
}
function writeDest(R, dest, content, a, srcName) {
  const H = R.H; const old = H.fs[dest];
  if (old && old.t === 'd') dest = P.norm(dest + '/' + P.base(srcName || 'file'));
  const cur = H.fs[dest];
  if (!FS.isDir(H.fs, P.dir(dest))) return { failed: true, changed: false, msg: `Destination directory ${P.dir(dest)} does not exist`, checksum: hash(content, 40) };
  if (needRoot(R) && /^\/(etc|var|usr|opt|srv)\//.test(dest)) return { failed: true, changed: false, msg: `Destination ${P.dir(dest)} not writable` };
  const contentChanged = !cur || cur.t !== 'f' || cur.c !== content;
  const attrs = cur ? fileAttrsChanged(cur, a) : true;
  const res = { changed: contentChanged || attrs, dest, checksum: hash(content, 40), mode: MODE(a.mode) || (cur && cur.m) || '0644', owner: a.owner || 'root', group: a.group || 'root', size: content.length, state: 'file', uid: 0, gid: 0 };
  if (contentChanged) res.diff = { before: cur && cur.t === 'f' ? cur.c : '', after: content, before_header: dest, after_header: srcName ? tmpPath(R, srcName) : 'dynamically generated' };
  if (!R.check && res.changed) { if (a.backup && cur && cur.t === 'f' && contentChanged) { const b = `${dest}.${4242 + Object.keys(H.fs).length}.2026-12-18@16:12:04~`; H.fs[b] = Object.assign({}, cur); res.backup_file = b; } const n = { t: 'f', c: content }; setAttrs(n, a, cur && cur.m); if (cur && !a.mode) n.m = cur.m; H.fs[dest] = n; }
  return res;
}
const builtin = (n, fn, o) => mod('ansible.builtin.' + n, fn, o);
const PING = R => R.H && R.H.os === 'windows' ? { failed: true, changed: false, msg: `module (${R.task.action}) is missing interpreter line` } : { changed: false, ping: R.args.data || 'pong' };
builtin('ping', PING);
function setupMod(R) { if (R.H.os === 'windows' && !R.win) return { failed: true, msg: 'module (ansible.builtin.setup) is missing interpreter line' }; const f = factsOf(R.L, R.hk); const flt = R.args.filter; const keep = flt ? Object.keys(f).filter(k => (Array.isArray(flt) ? flt : [flt]).some(p => new RegExp('^' + String(p).replace(/\*/g, '.*') + '$').test(k))) : Object.keys(f); const af = {}; keep.forEach(k => { af[k] = f[k]; }); if (!flt) af.discovered_interpreter_python = '/usr/bin/python3.13'; return { changed: false, ansible_facts: af }; }
builtin('setup', setupMod); builtin('gather_facts', setupMod);
function aptMod(R) {
  const H = R.H, a = R.args; const names = a.name == null && a._raw_params ? [a._raw_params] : a.name == null ? [] : Array.isArray(a.name) ? a.name : String(a.name).split(',').map(x => x.trim());
  const st = a.state || 'present';
  if (H.os !== 'linux') return { failed: true, msg: 'module (ansible.builtin.apt) is missing interpreter line' };
  if (a.upgrade && a.upgrade !== 'no' && a.upgrade !== false) { if (needRoot(R)) return { failed: true, changed: false, msg: "'/usr/bin/apt-get upgrade --with-new-pkgs' failed: E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)\nE: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?\n" }; return { changed: false, msg: 'Reading package lists...\nBuilding dependency tree...\nReading state information...\nCalculating upgrade...\n0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.\n', stdout: '0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.\n' }; }
  if (!names.length) { if (a.update_cache) return needRoot(R) ? { failed: true, msg: 'Failed to update apt cache: W:chmod 0700 of directory /var/lib/apt/lists/partial failed - SetupAPTPartialDirectory (1: Operation not permitted), E:Could not open lock file /var/lib/apt/lists/lock - open (13: Permission denied)' } : { changed: false, cache_updated: true, cache_update_time: 1797606724 }; return { failed: true, msg: 'one of the following is required: name, package, deb, upgrade, autoremove, update_cache' }; }
  const todo = [], gone = [];
  for (const n of names) { const base = n.replace(/=.*$/, ''); if (st === 'absent') { if (H.pkgs[base]) gone.push(base); continue; } if (!APT[base]) return { failed: true, changed: false, msg: `No package matching '${base}' is available` }; if (!H.pkgs[base]) todo.push(base); }
  if ((todo.length || gone.length) && needRoot(R)) return { failed: true, changed: false, msg: `'/usr/bin/apt-get -y -o "Dpkg::Options::=--force-confdef" -o "Dpkg::Options::=--force-confold"       install ${todo.map(n => `'${n}=${APT[n]}'`).join(' ')}' failed: E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)\nE: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?\n`, rc: 100 };
  if (!R.check) { todo.forEach(n => aptInstall(H, n)); gone.forEach(n => aptRemove(H, n)); }
  const res = { changed: !!(todo.length || gone.length), cache_updated: !!a.update_cache, cache_update_time: 1797606724 };
  if (todo.length) { res.stdout = `Reading package lists...\nBuilding dependency tree...\nReading state information...\nThe following NEW packages will be installed:\n  ${todo.join(' ')}\n0 upgraded, ${todo.length} newly installed, 0 to remove and 0 not upgraded.\n`; if (R.diff) res.diff = { prepared: `The following NEW packages will be installed:\n  ${todo.join(' ')}\n0 upgraded, ${todo.length} newly installed, 0 to remove and 0 not upgraded.` }; }
  return res;
}
builtin('apt', aptMod); builtin('package', aptMod); builtin('dnf', R => ({ failed: true, msg: 'Could not find the dnf binary on host ' + R.hk + '. Debian uses apt.' }));
function serviceMod(R) {
  const H = R.H, a = R.args; const n = String(a.name || '').replace(/\.service$/, '');
  if (H.os !== 'linux') return { failed: true, msg: `module (${R.task.action}) is missing interpreter line` };
  if (!n) return { failed: true, msg: 'missing required arguments: name' };
  const s = H.svc[n]; if (!s) return { failed: true, changed: false, msg: `Could not find the requested service ${n}: host` };
  let changed = false; const act = { started: s.active !== 'active' ? 'start' : null, stopped: s.active === 'active' ? 'stop' : null, restarted: 'restart', reloaded: s.active === 'active' ? 'reload' : 'start' }[a.state];
  if (a.state && !['started', 'stopped', 'restarted', 'reloaded'].includes(a.state)) return { failed: true, msg: `value of state must be one of: reloaded, restarted, started, stopped, got: ${a.state}` };
  const en = a.enabled == null ? null : truthy(a.enabled) && a.enabled !== 'no' && a.enabled !== 'false';
  if ((act || (en != null && en !== s.enabled)) && needRoot(R)) return { failed: true, changed: false, msg: `Unable to ${act || 'enable'} service ${n}: Failed to ${act || 'enable'} ${n}.service: Access denied\nSee system logs and 'systemctl status ${n}.service' for details.\n` };
  if (en != null && en !== s.enabled) { changed = true; if (!R.check) s.enabled = en; }
  if (act) { changed = true; if (!R.check) { const x = svcAction(H, n, act); if (!x.ok) return { failed: true, changed: false, msg: x.msg }; } }
  return { changed, name: n, state: R.check ? a.state : (H.svc[n].active === 'active' ? 'started' : 'stopped'), enabled: H.svc[n].enabled, status: { ActiveState: H.svc[n].active, UnitFileState: H.svc[n].enabled ? 'enabled' : 'disabled' } };
}
builtin('service', serviceMod); builtin('systemd', serviceMod); builtin('systemd_service', serviceMod);
builtin('copy', R => {
  const a = R.args; if (!a.dest) return { failed: true, msg: 'missing required arguments: dest' };
  let content, srcName = null;
  if (a.content != null) content = typeof a.content === 'string' ? a.content : JSON.stringify(a.content);
  else if (a.src) { const lk = lookupFile(R, 'files', a.src); if (!lk.f) return { failed: true, changed: false, msg: `Could not find or access '${a.src}'\nSearched in:\n\t${lk.cands.join('\n\t')} on the Ansible Controller.\nIf you are using a module and expect the file to exist on the remote, see the remote_src option` }; content = FS.read(R.ctx.fs, lk.f); srcName = P.base(a.src); }
  else return { failed: true, msg: 'src (or content) is required' };
  return writeDest(R, String(a.dest), content, a, srcName);
});
builtin('template', R => {
  const a = R.args; if (!a.src || !a.dest) return { failed: true, msg: `missing required arguments: ${!a.src ? 'src' : 'dest'}` };
  const lk = lookupFile(R, 'templates', a.src);
  if (!lk.f) return { failed: true, changed: false, msg: `Could not find or access '${a.src}'\nSearched in:\n\t${lk.cands.join('\n\t')} on the Ansible Controller.\nIf you are using a module and expect the file to exist on the remote, see the remote_src option` };
  let out; try { out = jtemplate(FS.read(R.ctx.fs, lk.f), n => n === 'ansible_managed' ? 'Ansible managed' : n === 'template_path' ? lk.f : n === 'template_host' ? 'adm-ql01' : R.scope(n)); } catch (e) { return { failed: true, changed: false, msg: `Task failed: ${e.message}`, tplErr: true }; }
  if (a.validate) { const cmd = String(a.validate); if (/nginx -t/.test(cmd) && !/^\s*(user|events|http)\b/m.test(out)) { const tmp = `/home/ansible/.ansible/tmp/ansible-tmp-1766070724.31-${4200 + R.ctx.out.length}-${hash(out, 6)}/source`; const r0 = nginxParse(out, tmp); return { failed: true, changed: false, msg: `failed to validate: rc:1 error:nginx: [emerg] ${r0.err ? r0.err : `"server" directive is not allowed here in ${tmp}:1`}\nnginx: configuration file ${tmp} test failed\n` }; } }
  return writeDest(R, String(a.dest), out, a, P.base(a.src));
});
builtin('file', R => {
  const H = R.H, a = R.args; const p = P.norm(String(a.path || a.dest || a.name || '')); if (!p || p === '.') return { failed: true, msg: 'missing required arguments: path' };
  const cur = H.fs[p]; const st = a.state || (cur ? (cur.t === 'd' ? 'directory' : cur.t === 'l' ? 'link' : 'file') : 'file');
  const root = needRoot(R) && /^\/(etc|var|usr|opt|srv)\//.test(p);
  const res = { path: p, state: st, changed: false };
  if (st === 'absent') { if (!cur) return Object.assign(res, { state: 'absent' }); if (root) return { failed: true, msg: `rmtree failed: [Errno 13] Permission denied: '${p}'` }; res.changed = true; res.diff = { before: { path: p, state: cur.t === 'd' ? 'directory' : cur.t === 'l' ? 'link' : 'file' }, after: { path: p, state: 'absent' } }; if (!R.check) FS.rm(H.fs, p, true); return res; }
  if (st === 'directory') { if (cur && cur.t !== 'd') return { failed: true, msg: `There was an issue creating ${p} as requested: [Errno 17] File exists: '${p}'`, path: p }; if (!cur && root) return { failed: true, msg: `There was an issue creating ${p} as requested: [Errno 13] Permission denied: '${p}'` }; const ch = !cur || fileAttrsChanged(cur, a); if (ch) { res.changed = true; res.diff = { before: { path: p, state: cur ? 'directory' : 'absent', ...(cur && a.mode ? { mode: cur.m } : {}) }, after: { path: p, state: 'directory', ...(a.mode ? { mode: MODE(a.mode) } : {}) } }; if (!R.check) { FS.mkdirp(H.fs, p); setAttrs(H.fs[p], a, '0755'); } } return res; }
  if (st === 'link') { const src = String(a.src || ''); if (!src) return { failed: true, msg: 'src is required for creating new symlinks' }; if (cur && cur.t === 'l' && cur.to === src) return res; if (cur && cur.t === 'd') return { failed: true, msg: `refusing to convert from directory to symlink for ${p}`, path: p }; if (!FS.exists(H.fs, src) && !a.force) return { failed: true, msg: `src file does not exist, use "force=yes" if you really want to create the link: ${src}`, path: p, src }; if (root) return { failed: true, msg: `Error while linking: [Errno 13] Permission denied: b'${p}'` }; res.changed = true; res.diff = { before: { path: p, state: cur ? (cur.t === 'l' ? 'link' : 'file') : 'absent' }, after: { path: p, state: 'link', src } }; if (!R.check) { FS.mkdirp(H.fs, P.dir(p)); H.fs[p] = { t: 'l', to: src }; } return res; }
  if (st === 'touch') { res.changed = true; if (!R.check) { if (!cur) H.fs[p] = { t: 'f', c: '' }; setAttrs(H.fs[p], a); } return res; }
  if (st === 'file') { if (!cur) return { failed: true, changed: false, msg: `file (${p}) is absent, cannot continue`, path: p, state: 'absent' }; if (fileAttrsChanged(cur, a)) { res.changed = true; if (!R.check) setAttrs(cur, a); } return res; }
  return { failed: true, msg: `value of state must be one of: absent, directory, file, hard, link, touch, got: ${st}` };
});
builtin('lineinfile', R => {
  const H = R.H, a = R.args; const p = String(a.path || a.dest || '');
  const cur = H.fs[p]; if (!cur && !a.create) return { failed: true, changed: false, rc: 257, msg: `Destination ${p} does not exist !` };
  const lines = cur ? cur.c.replace(/\n$/, '').split('\n').filter((x, k, arr) => !(arr.length === 1 && x === '')) : [];
  const re = a.regexp || a.regex ? new RegExp(a.regexp || a.regex) : null; let out = lines.slice(); let msg = '';
  if ((a.state || 'present') === 'absent') { out = lines.filter(l => !(re ? re.test(l) : l === a.line)); msg = lines.length - out.length ? `${lines.length - out.length} line(s) removed` : ''; }
  else { const line = String(a.line); let idx = -1; if (re) lines.forEach((l, k) => { if (re.test(l)) idx = k; }); if (idx < 0) idx = lines.indexOf(line); if (idx >= 0) { if (lines[idx] !== line) { out[idx] = line; msg = 'line replaced'; } } else { out.push(line); msg = 'line added'; } }
  const content = out.join('\n') + (out.length ? '\n' : '');
  if (!msg) return { changed: false, msg: '', backup: '' };
  if (needRoot(R) && /^\/(etc|var|usr)\//.test(p)) return { failed: true, msg: `The destination directory (${P.dir(p)}) is not writable by the current user. Error was: [Errno 13] Permission denied: b'${P.dir(p)}/.ansible_tmp'` };
  if (!R.check) { H.fs[p] = Object.assign({}, cur || { m: MODE(a.mode) || '0644' }, { t: 'f', c: content }); }
  return { changed: true, msg, backup: '', diff: { before: cur ? cur.c : '', after: content, before_header: `${p} (content)`, after_header: `${p} (content)` } };
});
builtin('user', R => { const H = R.H, a = R.args; const n = a.name; const u = H.users[n]; if ((a.state || 'present') === 'absent') { if (!u) return { changed: false, name: n, state: 'absent' }; if (!R.check) delete H.users[n]; return { changed: true, name: n, state: 'absent' }; } const gr = a.groups == null ? null : (Array.isArray(a.groups) ? a.groups : String(a.groups).split(',').map(x => x.trim())); const want = { groups: gr ? (a.append ? [...new Set([...(u ? u.groups : []), ...gr])] : gr) : (u ? u.groups : []), shell: a.shell || (u ? u.shell : '/bin/sh') }; const ch = !u || JSON.stringify(want.groups.slice().sort()) !== JSON.stringify(u.groups.slice().sort()) || want.shell !== u.shell; if (ch && needRoot(R)) return { failed: true, msg: `useradd: Permission denied.\nuseradd: cannot lock /etc/passwd; try again later.\n`, rc: 1 }; if (ch && !R.check) H.users[n] = want; return { changed: ch, name: n, state: 'present', groups: want.groups.join(','), shell: want.shell, uid: 1002 }; });
builtin('group', R => ({ changed: false, name: R.args.name, state: R.args.state || 'present', gid: 1003 }));
function cmdMod(shell) { return R => {
  const a = R.args; const cmd = a.cmd || a._raw_params || (a.argv ? a.argv.join(' ') : ''); const H = R.H;
  if (!cmd) return { failed: true, msg: 'no command given', rc: 256 };
  if (a.creates && FS.exists(H.fs, a.creates)) return { changed: false, msg: `Did not run command since '${a.creates}' exists`, cmd, rc: 0, stdout: `skipped, since ${a.creates} exists`, stdout_lines: [`skipped, since ${a.creates} exists`], stderr: '', stderr_lines: [] };
  if (a.removes && !FS.exists(H.fs, a.removes)) return { changed: false, msg: `Did not run command since '${a.removes}' does not exist`, cmd, rc: 0 };
  if (R.check) return { skipped: true, changed: false, msg: 'Command would have run if not in check mode' };
  if (!shell && /[|><;&]/.test(cmd)) { const t = cmd.split(/\s+/)[0]; const r0 = hostCmd(R.L, R.hk, t + ' ' + cmd.split(/\s+/).slice(1).filter(x => !/[|><;&]/.test(x)).join(' '), R.become); return Object.assign(rcRes(r0, cmd, shell), r0.rc ? { failed: true, msg: 'non-zero return code' } : {}); }
  const r0 = hostCmd(R.L, R.hk, cmd, R.become);
  if (!shell && r0.rc === 127) return { failed: true, changed: false, cmd: cmd.split(/\s+/)[0], msg: `[Errno 2] No such file or directory: b'${cmd.split(/\s+/)[0]}'`, rc: 2, stdout: '', stderr: '', stdout_lines: [], stderr_lines: [] };
  const res = rcRes(r0, cmd, shell); if (r0.rc) { res.failed = true; res.msg = 'non-zero return code'; } return res;
}; }
function rcRes(r0, cmd, shell) { return { changed: true, cmd: shell ? cmd : cmd.split(/\s+/), rc: r0.rc, stdout: r0.stdout, stderr: r0.stderr, stdout_lines: r0.stdout ? r0.stdout.split('\n') : [], stderr_lines: r0.stderr ? r0.stderr.split('\n') : [], start: '2026-12-18 16:12:04.120184', end: '2026-12-18 16:12:04.131911', delta: '0:00:00.011727' }; }
builtin('command', cmdMod(false)); builtin('shell', cmdMod(true));
builtin('debug', R => { const a = R.args; if (a.var != null) { let v; try { v = templ('{{ ' + a.var + ' }}', R.scope); } catch (e) { v = 'VARIABLE IS NOT DEFINED!'; } return { changed: false, [a.var]: v }; } return { changed: false, msg: a.msg == null ? 'Hello world!' : a.msg }; }, { local: true });
builtin('assert', R => { const a = R.args; const that = Array.isArray(a.that) ? a.that : [a.that]; for (const t of that) { let ok; try { ok = cond(t, R.scope); } catch (e) { return { failed: true, msg: `The conditional check '${t}' failed. The error was: ${e.message}` }; } if (!ok) return { failed: true, changed: false, assertion: t, evaluated_to: false, msg: a.fail_msg || a.msg || 'Assertion failed' }; } return { changed: false, msg: a.success_msg || 'All assertions passed' }; }, { local: true });
builtin('fail', R => ({ failed: true, changed: false, msg: R.args.msg || 'Failed as requested from task' }), { local: true });
builtin('set_fact', R => { const f = Object.assign({}, R.args); delete f.cacheable; return { changed: false, ansible_facts: f }; }, { local: true });
builtin('meta', R => ({ changed: false, meta: R.args._raw_params || R.args.action }), { local: true });
builtin('pause', R => ({ changed: false, delta: Number(R.args.seconds || 0), stdout: `Paused for ${R.args.seconds || 0} seconds` }), { local: true });
builtin('include_vars', R => { const lk = lookupFile(R, 'vars', R.args.file || R.args._raw_params); if (!lk.f) return { failed: true, msg: `Could not find or access '${R.args.file || R.args._raw_params}'` }; let d; try { d = readYaml(R.ctx, lk.f); } catch (e) { return { failed: true, msg: e.message }; } return { changed: false, ansible_facts: d || {}, ansible_included_var_files: [lk.f] }; }, { local: true });
builtin('stat', R => { const n = R.H.fs[R.args.path]; return { changed: false, stat: n ? { exists: true, isdir: n.t === 'd', isreg: n.t === 'f', islnk: n.t === 'l', mode: n.m || '0644', path: R.args.path, size: n.c ? n.c.length : 4096 } : { exists: false } }; });
builtin('uri', R => {
  const a = R.args; const url = String(a.url || ''); const m = /^https?:\/\/([^/:]+)(?::\d+)?(\/[^?#]*)?/.exec(url); const want = (Array.isArray(a.status_code) ? a.status_code : [a.status_code == null ? 200 : a.status_code]).map(Number);
  if (!m) return { failed: true, msg: `Status code was -1 and not [${want.join(', ')}]: Request failed: <urlopen error unknown url type: ${url}>`, status: -1, url };
  const from = R.hk; const target = /^(localhost|127\.0\.0\.1)$/.test(m[1]) ? from : hostByAddr(m[1]);
  if (!target) return { failed: true, changed: false, msg: `Status code was -1 and not [${want.join(', ')}]: Request failed: <urlopen error [Errno -2] Name or service not known>`, status: -1, url };
  const r0 = http(R.L, target, m[2] || '/', m[1]);
  if (r0.err) return { failed: true, changed: false, msg: `Status code was -1 and not [${want.join(', ')}]: Request failed: <urlopen error [Errno 111] Connection refused>`, status: -1, url, elapsed: 0 };
  const res = { changed: false, status: r0.code, url, msg: `OK (${r0.body.length} bytes)`, elapsed: 0, redirected: false, content_type: 'text/plain' }; if (a.return_content) res.content = r0.body;
  if (!want.includes(r0.code)) return Object.assign(res, { failed: true, msg: `Status code was ${r0.code} and not [${want.join(', ')}]: HTTP Error ${r0.code}: ${({ 404: 'Not Found', 403: 'Forbidden', 502: 'Bad Gateway', 500: 'Internal Server Error' })[r0.code] || 'Error'}` });
  R.L.ev.push({ n: 'uri', host: target, path: m[2] || '/', code: r0.code, ci: !!R.ctx.ci });
  return res;
});
builtin('wait_for', R => { const port = Number(R.args.port || 0); const tgt = R.args.host ? hostByAddr(R.args.host) : R.hk; const H = R.L.H[tgt]; const open = port === 22 || (port === 80 && H && H.svc.nginx && H.svc.nginx.active === 'active') || (port === 5432 && H && H.svc.postgresql && H.svc.postgresql.active === 'active'); return open ? { changed: false, elapsed: 0, port, state: 'started' } : { failed: true, changed: false, elapsed: Number(R.args.timeout || 300), msg: `Timeout when waiting for ${R.args.host || '127.0.0.1'}:${port}` }; });
for (const n of ['include_tasks', 'import_tasks', 'include_role', 'import_role']) builtin(n, () => ({ changed: false }), { local: true });
// PostgreSQL (collection community.postgresql)
const pgPre = R => { if (!R.H.pg) return { failed: true, msg: 'unable to connect to database: connection to server on socket "/var/run/postgresql/.s.PGSQL.5432" failed: No such file or directory' }; if (!R.H.pkgs['python3-psycopg2']) return { failed: true, msg: `Failed to import the required Python library (psycopg2) on ${R.hk}'s Python /usr/bin/python3.13. Please read the module documentation and install it in the appropriate location. If the required library is installed, but Ansible is using the wrong Python interpreter, please consult the documentation on ansible_python_interpreter` }; if (R.becomeUser !== 'postgres') return { failed: true, msg: `unable to connect to database: connection to server on socket "/var/run/postgresql/.s.PGSQL.5432" failed: FATAL:  Peer authentication failed for user "postgres"` }; return null; };
mod('community.postgresql.postgresql_user', R => { const e = pgPre(R); if (e) return e; const a = R.args; const n = a.name || a.user; const u = R.H.pg.roles[n]; if ((a.state || 'present') === 'absent') { if (!u) return { changed: false, user: n, queries: [] }; if (!R.check) delete R.H.pg.roles[n]; return { changed: true, user: n, queries: [`DROP USER "${n}"`] }; } const ch = !u || (a.password != null && u.pw !== String(a.password)); if (ch && !R.check) R.H.pg.roles[n] = Object.assign({}, u || {}, { pw: a.password != null ? String(a.password) : (u && u.pw), rotated: (u && u.pw !== String(a.password)) ? (R.L.clock || 0) : (u && u.rotated) }); return { changed: ch, user: n, queries: ch ? [u ? `ALTER USER "${n}" WITH ENCRYPTED PASSWORD %(password)s` : `CREATE USER "${n}" WITH ENCRYPTED PASSWORD %(password)s`] : [] }; });
mod('community.postgresql.postgresql_db', R => { const e = pgPre(R); if (e) return e; const n = R.args.name; if (R.H.pg.dbs[n]) return { changed: false, db: n, executed_commands: [] }; if (!R.check) R.H.pg.dbs[n] = R.args.owner || 'postgres'; return { changed: true, db: n, executed_commands: [`CREATE DATABASE "${n}" OWNER "${R.args.owner || 'postgres'}"`] }; });
mod('community.postgresql.postgresql_ping', R => { const e = pgPre(R); if (e) return { changed: false, is_available: false, warnings: [e.msg] }; return { changed: false, is_available: true, server_version: { major: 17, minor: 7, full: '17.7' } }; });
// Windows (collection ansible.windows)
const winOnly = R => R.H.os !== 'windows' ? { failed: true, changed: false, msg: `Windows modules can only be used on Windows hosts; ${R.hk} reports a Linux interpreter. Use the ansible.builtin equivalent instead.` } : null;
mod('ansible.windows.win_ping', R => winOnly(R) || ({ changed: false, ping: R.args.data || 'pong' }));
mod('ansible.windows.win_feature', R => { const e = winOnly(R); if (e) return e; const H = R.H, a = R.args; const names = Array.isArray(a.name) ? a.name : String(a.name).split(',').map(x => x.trim()); const st = a.state || 'present'; const fr = []; for (const n of names) { if (!own(H.feat, n)) return { failed: true, changed: false, exitcode: 'InvalidArgs', msg: `Failed to ${st === 'absent' ? 'remove' : 'install'} feature: The term '${n}' is not a valid feature name.`, success: false, reboot_required: false }; if (st === 'present' && !H.feat[n]) fr.push(n); if (st === 'absent' && H.feat[n]) fr.push(n); }
  if (fr.length && !R.check) for (const n of fr) { H.feat[n] = st === 'present'; if (n === 'FS-Resource-Manager' && st === 'present') { H.svc.srmsvc = { name: 'SrmSvc', start: 'auto', state: 'running' }; H.svc.srmreports = { name: 'SrmReports', start: 'manual', state: 'stopped' }; if (a.include_management_tools) H.feat['RSAT-FSRM-Mgmt'] = true; } if (n === 'FS-Resource-Manager' && st === 'absent') { delete H.svc.srmsvc; delete H.svc.srmreports; } }
  return { changed: !!fr.length, exitcode: fr.length ? 'Success' : 'NoChangeNeeded', success: true, reboot_required: false, feature_result: fr.map((n, k) => ({ id: 104 + k, display_name: n === 'FS-Resource-Manager' ? 'Gestionnaire de ressources du serveur de fichiers' : n, message: [], reboot_required: false, restart_needed: false, skip_reason: 'NotSkipped', success: true })) };
});
mod('ansible.windows.win_service', R => { const e = winOnly(R); if (e) return e; const H = R.H, a = R.args; const k = String(a.name || '').toLowerCase(); const s = H.svc[k]; if (!s) return { failed: true, changed: false, exists: false, msg: `Service '${a.name}' is not installed, need to set 'path' to create a new service` }; let ch = false; const sm = a.start_mode; if (sm && !['auto', 'manual', 'disabled', 'delayed'].includes(sm)) return { failed: true, msg: `value of start_mode must be one of: auto, delayed, disabled, manual, got: ${sm}` }; if (sm && s.start !== sm) { ch = true; if (!R.check) s.start = sm; } const want = a.state; if (want === 'started' && s.state !== 'running') { ch = true; if (!R.check) s.state = 'running'; } if (want === 'stopped' && s.state !== 'stopped') { ch = true; if (!R.check) s.state = 'stopped'; } if (want === 'restarted') { ch = true; if (!R.check) s.state = 'running'; } return { changed: ch, exists: true, name: s.name, display_name: s.name, start_mode: s.start, state: s.state, can_pause_and_continue: false, depended_by: [], dependencies: ['RPCSS'] }; });
mod('ansible.windows.win_file', R => { const e = winOnly(R); if (e) return e; const H = R.H, a = R.args; const p = String(a.path || a.dest || ''); const key = p.toLowerCase().replace(/\//g, '\\').replace(/\\$/, ''); const st = a.state || 'file'; const cur = H.fs[key]; if (st === 'directory') { if (cur && cur.t === 'd') return { changed: false }; if (cur) return { failed: true, msg: `path ${p} already exists as a file` }; if (!R.check) { const parts = key.split('\\'); let c = parts[0]; for (let k = 1; k < parts.length; k++) { c += '\\' + parts[k]; if (!H.fs[c]) H.fs[c] = { t: 'd', disp: p.split(/[\\/]/).slice(0, k + 1).join('\\') }; } } return { changed: true, diff: { before: { path: p, state: 'absent' }, after: { path: p, state: 'directory' } } }; } if (st === 'absent') { if (!cur) return { changed: false }; if (!R.check) Object.keys(H.fs).filter(x => x === key || x.startsWith(key + '\\')).forEach(x => delete H.fs[x]); return { changed: true }; } if (st === 'touch') { if (!R.check) H.fs[key] = { t: 'f', c: '', disp: p }; return { changed: true }; } if (!cur) return { failed: true, msg: `path ${p} will not be created` }; return { changed: false }; });
mod('ansible.windows.win_copy', R => { const e = winOnly(R); if (e) return e; const H = R.H, a = R.args; const key = String(a.dest).toLowerCase().replace(/\//g, '\\'); const par = key.slice(0, key.lastIndexOf('\\')); if (!H.fs[par]) return { failed: true, msg: `Destination directory ${String(a.dest).slice(0, String(a.dest).lastIndexOf('\\'))} does not exist` }; const c = a.content != null ? String(a.content) : ''; const cur = H.fs[key]; if (cur && cur.c === c) return { changed: false, dest: a.dest }; if (!R.check) H.fs[key] = { t: 'f', c, disp: a.dest }; return { changed: true, dest: a.dest, operation: 'file_copy', size: c.length }; });
const winCmd = R => { const e = winOnly(R); if (e) return e; const cmd = String(R.args._raw_params || R.args.cmd || ''); if (R.check) return { skipped: true, changed: false, msg: 'remote module does not support check mode' }; const m = /Get-Service\s+(-Name\s+)?['"]?(\w+)/i.exec(cmd); if (m) { const s = R.H.svc[m[2].toLowerCase()]; if (!s) return { failed: true, changed: true, rc: 1, stdout: '', stderr: `Get-Service : Cannot find any service with service name '${m[2]}'.`, msg: 'non-zero return code' }; return { changed: true, rc: 0, stdout: `\r\nStatus   Name               DisplayName\r\n------   ----               -----------\r\n${pad(s.state === 'running' ? 'Running' : 'Stopped', 8)} ${pad(s.name, 18)} ${s.name}\r\n\r\n\r\n`, stderr: '' }; } if (/Get-WindowsFeature/i.test(cmd)) return { changed: true, rc: 0, stdout: Object.keys(R.H.feat).map(f => `[${R.H.feat[f] ? 'X' : ' '}] ${f}`).join('\r\n'), stderr: '' }; if (/hostname/i.test(cmd)) return { changed: true, rc: 0, stdout: 'SRV-FICHIERS01\r\n', stderr: '' }; return { changed: true, rc: 0, stdout: '', stderr: '' }; };
mod('ansible.windows.win_shell', winCmd); mod('ansible.windows.win_command', winCmd); mod('ansible.windows.win_powershell', R => Object.assign(winCmd(Object.assign({}, R, { args: { _raw_params: R.args.script } })), { output: [] }));
mod('ansible.windows.win_reboot', R => winOnly(R) || ({ changed: !R.check, elapsed: 74, rebooted: !R.check }));

// ===================================================================== exécution d'un playbook (stratégie linear)
function newStat() { return { ok: 0, changed: 0, unreachable: 0, failed: 0, skipped: 0, rescued: 0, ignored: 0 }; }
function recapLines(ctx) {
  const hs = Object.keys(ctx.stats); if (!hs.length) return [];
  return ['', banner('PLAY RECAP'), ...hs.map(h => { const s = ctx.stats[h]; return `${pad(h, 26)} : ok=${pad(s.ok, 4)} changed=${pad(s.changed, 4)} unreachable=${pad(s.unreachable, 4)} failed=${pad(s.failed, 4)} skipped=${pad(s.skipped, 4)} rescued=${pad(s.rescued, 4)} ignored=${pad(s.ignored, 4)}`; }), ''];
}
function tagsOf(x) { if (x == null) return []; return Array.isArray(x) ? x.map(String) : String(x).split(',').map(s => s.trim()); }
function tagOk(ctx, tags) {
  const T = new Set(tags);
  if (ctx.skip && ctx.skip.some(t => T.has(t) || (t === 'tagged' && T.size))) return false;
  if (T.has('never') && !(ctx.tags && ctx.tags.some(t => T.has(t)))) return false;
  if (!ctx.tags || !ctx.tags.length || ctx.tags.includes('all')) return true;
  if (T.has('always')) return true;
  return ctx.tags.some(t => T.has(t) || (t === 'tagged' && T.size) || (t === 'untagged' && !T.size));
}
function fmtDiff(d) {
  if (!d) return '';
  if (d.prepared) return d.prepared;
  if (typeof d.before === 'object' || typeof d.after === 'object') { const b = JSON.stringify(sortKeys(d.before), null, 4), a = JSON.stringify(sortKeys(d.after), null, 4); return `--- before\n+++ after\n${udiff(b + '\n', a + '\n')}`; }
  const bh = d.before === '' && !/\(content\)/.test(d.before_header || '') ? 'before' : `before: ${d.before_header}`;
  return `--- ${bh}\n+++ after: ${d.after_header}\n${udiff(d.before, d.after)}`;
}
function runPlaybook(ctx, file) {
  const L = ctx.L; ctx.runId = (L.runs = (L.runs || 0) + 1) + file;
  let plays;
  try { plays = loadPlaybook(ctx, file); } catch (e) { if (e instanceof AnsErr) { ctx.p(e.raw ? '[ERROR]: ' + e.message : fmtErr(e)); return 1; } throw e; }
  if (ctx.syntax) { ctx.p(''); ctx.p(`playbook: ${P.rel(ctx.cwd, file)}`); return 0; }
  const inv = loadInventory(ctx, ctx.inv || ctx.cfg.inventory);
  ctx.inventory = inv;
  const limitSet = ctx.limit ? matchPattern(ctx, inv, ctx.limit) : null;
  if (ctx.limit && !limitSet.length) { ctx.p('[ERROR]: Specified inventory, host pattern and/or --limit leaves us with no hosts to target.'); return 1; }
  if (ctx.listHosts || ctx.listTasks) {
    ctx.p(''); ctx.p(`playbook: ${P.rel(ctx.cwd, file)}`);
    plays.forEach((pl, k) => { const hosts = matchPattern(ctx, inv, pl.hosts).filter(h => !limitSet || limitSet.includes(h)); ctx.p(''); ctx.p(`  play #${k + 1} (${pl.hosts}): ${pl.name || pl.hosts}\tTAGS: [${tagsOf(pl.tags).join(', ')}]`); if (ctx.listHosts) { ctx.p(`    pattern: ['${pl.hosts}']`); ctx.p(`    hosts (${hosts.length}):`); hosts.forEach(h => ctx.p(`      ${h}`)); } if (ctx.listTasks) { ctx.p('    tasks:'); const walk = (ts, pre) => ts.forEach(t => { if (t.block && !t.importedRole && !t.inc) return walk(t.items, pre); if (t.importedRole) return walk(t.items, t.importedRole.name + ' : '); ctx.p(`      ${t.role ? t.role.name + ' : ' : pre || ''}${t.name || t.action}\tTAGS: [${tagsOf(t.tags).join(', ')}]`); }); walk(pl.pre); pl.roles.forEach(r => { r.deps.forEach(d => walk(d.tasks)); walk(r.R.tasks); }); walk(pl.tasks); walk(pl.post); } });
    return 0;
  }
  let code = 0;
  for (const pl of plays) { const r = runPlay(ctx, inv, pl, limitSet); if (r === 'abort') { code = Math.max(code, 2); break; } }
  ctx.out.push(...recapLines(ctx));
  const anyFail = Object.values(ctx.stats).some(s => s.failed), anyUnr = Object.values(ctx.stats).some(s => s.unreachable);
  code = anyUnr ? 4 : anyFail ? 2 : code;
  L.ev.push({ n: 'playbook', file: P.rel(ctx.base || REPO, file), check: !!ctx.check, diff: !!ctx.diff, limit: ctx.limit || null, tags: ctx.tags || null, ci: !!ctx.ci, code, stats: clone(ctx.stats), batches: ctx.batches || [], inv: (ctx.inv || ctx.cfg.inventory).map(x => P.rel(ctx.base || REPO, P.join(ctx.cwd, x))), vault: ctx.vaultPws().length > 0, at: L.clock || 0 });
  return code;
}
function runPlay(ctx, inv, pl, limitSet) {
  const L = ctx.L; let pat = pl.hosts; try { pat = templ(pl.hosts, mkScope(ctx, [pl.vars])); } catch (e) { /* motif brut */ }
  let hosts = (Array.isArray(pat) ? pat.flatMap(p => matchPattern(ctx, inv, p)) : matchPattern(ctx, inv, pat)).filter(h => !limitSet || limitSet.includes(h));
  hosts = [...new Set(hosts)];
  const title = pl.name || (Array.isArray(pl.hosts) ? pl.hosts.join(',') : pl.hosts);
  if (!hosts.length) { ctx.p(''); ctx.p(banner(`PLAY [${title}]`)); ctx.p('skipping: no hosts matched'); return 'ok'; }
  // lots (serial)
  const batches = []; const ser = pl.serial == null ? [hosts.length] : (Array.isArray(pl.serial) ? pl.serial : [pl.serial]);
  let rest = hosts.slice(), si = 0;
  while (rest.length) { let n = ser[Math.min(si, ser.length - 1)]; if (typeof n === 'string' && /%$/.test(n)) n = Math.max(1, Math.floor(hosts.length * parseFloat(n) / 100)); n = Math.max(1, Number(n) || hosts.length); batches.push(rest.slice(0, n)); rest = rest.slice(n); si++; }
  ctx.batches = (ctx.batches || []).concat([batches.map(b => b.slice())]);
  const roleDefaults = {}, roleVars = {};
  for (const r of pl.roles) { for (const d of r.deps) Object.assign(roleDefaults, d.defaults); Object.assign(roleDefaults, r.R.defaults); }
  let playVarsFiles = {};
  try { for (const vf of tagsOf(pl.varsFiles)) Object.assign(playVarsFiles, readYaml(ctx, P.join(pl.playDir, vf)) || {}); } catch (e) { ctx.p(''); ctx.p(banner(`PLAY [${title}]`)); ctx.p(fmtErr(e)); return 'abort'; }
  for (const r of pl.roles) { Object.assign(roleVars, r.R.vars); }
  const failedTotal = new Set();
  for (const batch of batches) {
    ctx.p(''); ctx.p(banner(`PLAY [${title}]`));
    const B = { active: batch.slice(), failed: new Set(), notified: new Map(), handlers: pl.handlers.concat(...pl.roles.map(r => r.R.handlers), ...pl.roles.flatMap(r => r.deps.map(d => d.handlers))), pl, roleDefaults, roleVars, playVarsFiles, size: batch.length };
    for (const h of batch) { if (!ctx.stats[h]) ctx.stats[h] = newStat(); if (!ctx.hs[h]) { let hv; try { hv = hostVars(ctx, inv, h, pl.playDir); } catch (e) { ctx.p(fmtErr(e)); return 'abort'; } ctx.hs[h] = { inv: hv.vars, groups: hv.groups, facts: {}, reg: {}, conn: null }; } }
    const abortBatch = () => B.active.length === 0 || (pl.maxFail != null && (B.failed.size / B.size) * 100 > Number(pl.maxFail)) || (pl.anyFatal && B.failed.size);
    if (pl.gather) { runTask(ctx, B, { action: 'ansible.builtin.gather_facts', args: {}, name: 'Gathering Facts', file: pl.file, line: pl.line, tags: ['always'], gather: true }, null); }
    const seq = [['pre', pl.pre], ['flush'], ['roles'], ['tasks', pl.tasks], ['flush'], ['post', pl.post], ['flush']];
    let stop = false;
    for (const st of seq) {
      if (stop) break;
      if (abortBatch()) { stop = true; break; }
      if (st[0] === 'flush') { flushHandlers(ctx, B); continue; }
      if (st[0] === 'roles') { for (const r of pl.roles) { for (const d of r.deps) if (!runList(ctx, B, d.tasks, { roleTags: tagsOf(r.tags) })) { stop = true; break; } if (stop) break; if (!runList(ctx, B, r.R.tasks, { roleTags: tagsOf(r.tags), roleVars: r.vars })) { stop = true; break; } } continue; }
      if (!runList(ctx, B, st[1], {})) stop = true;
    }
    B.failed.forEach(h => failedTotal.add(h));
    if (abortBatch() && B.size) { if (B.failed.size || !B.active.length) { ctx.p(''); ctx.p('NO MORE HOSTS LEFT ' + '*'.repeat(61)); return 'abort'; } }
  }
  return 'ok';
}
function runList(ctx, B, tasks, o) { for (const t of tasks) { if (!B.active.length) return false; if (B.pl.maxFail != null && (B.failed.size / B.size) * 100 > Number(B.pl.maxFail)) return false; if (t.block) { runBlock(ctx, B, t, o); continue; } runTask(ctx, B, t, o); } return B.active.length > 0; }
function runBlock(ctx, B, t, o) {
  const tags = tagsOf(t.tags).concat(o.roleTags || []);
  let hosts = B.active.slice();
  if (t.when != null) hosts = hosts.filter(h => { try { return cond(t.when, scopeFor(ctx, B, h, t, o)); } catch (e) { return false; } });
  if (!hosts.length) return;
  const save = B.active; const others = save.filter(h => !hosts.includes(h));
  B.active = hosts.slice(); const bo = Object.assign({}, o, { roleTags: tags, blockBecome: t.become != null ? t.become : o.blockBecome, blockBecomeUser: t.becomeUser || o.blockBecomeUser, blockIgnore: t.ignore || o.blockIgnore, inRescue: t.rescue && t.rescue.length });
  const before = new Set(B.failed);
  for (const x of t.items) { if (!B.active.length) break; if (x.block) runBlock(ctx, B, x, bo); else runTask(ctx, B, x, bo); }
  const failedHere = hosts.filter(h => B.failed.has(h) && !before.has(h));
  if (t.rescue && t.rescue.length && failedHere.length) { failedHere.forEach(h => { B.failed.delete(h); ctx.stats[h].failed--; ctx.stats[h].rescued++; }); B.active = failedHere.slice(); for (const x of t.rescue) { if (!B.active.length) break; if (x.block) runBlock(ctx, B, x, bo); else runTask(ctx, B, x, bo); } }
  const alive = hosts.filter(h => !B.failed.has(h));
  if (t.always && t.always.length) { B.active = hosts.filter(h => !(ctx.stats[h].unreachable)); for (const x of t.always) runTask(ctx, B, x, bo); }
  B.active = save.filter(h => others.includes(h) || (alive.includes(h) && !B.failed.has(h)));
}
function scopeFor(ctx, B, h, t, o, extra) {
  const hs = ctx.hs[h]; const inv = ctx.inventory;
  const magic = { inventory_hostname: h, inventory_hostname_short: h.split('.')[0], group_names: hs.groups, groups: Object.fromEntries(Object.keys(inv.groups).map(g => [g, groupHosts(inv, g)])), playbook_dir: B.pl.playDir, ansible_check_mode: !!ctx.check, ansible_diff_mode: !!ctx.diff, ansible_play_hosts: B.active.slice(), ansible_play_batch: B.active.slice(), ansible_play_hosts_all: B.active.slice(), ansible_version: { full: ANS_VER, major: 2, minor: 22, revision: 1, string: ANS_VER }, ansible_facts: hs.facts, hostvars: Object.fromEntries(Object.keys(ctx.hs).map(x => [x, Object.assign({}, ctx.hs[x].inv, ctx.hs[x].facts, { inventory_hostname: x })])) };
  if (t && t.role) magic.role_path = t.role.dir, magic.role_name = t.role.name;
  return mkScope(ctx, [magic, B.roleDefaults, hs.inv, hs.facts, B.pl.vars, B.playVarsFiles, B.roleVars, (o && o.roleVars) || {}, hs.reg, (t && t.vars) || {}], extra);
}
function display(t) { const nm = t.gather ? 'Gathering Facts' : (t.name || t.action); return (t.role ? t.role.name + ' : ' : '') + nm; }
function runTask(ctx, B, t, o) {
  o = o || {};
  const tags = tagsOf(t.tags).concat(o.roleTags || [], tagsOf(B.pl.tags));
  if (!t.gather && !tagOk(ctx, tags)) return;
  if (t.gather && ctx.tags && ctx.tags.length && !ctx.tags.includes('always') && false) return;
  const L = ctx.L; const lines = []; let printedHeader = false;
  let name = display(t); try { if (t.name && /\{\{/.test(t.name)) name = (t.role ? t.role.name + ' : ' : '') + templ(t.name, mkScope(ctx, [B.pl.vars])); } catch (e) { /* nom brut */ }
  const head = () => { if (!printedHeader) { ctx.p(''); ctx.p(banner(`${t.handler ? 'RUNNING HANDLER' : 'TASK'} [${name}]`)); printedHeader = true; } };
  if (t.action === 'ansible.builtin.include_role' || t.action === 'ansible.builtin.include_tasks') {
    head();
    for (const h of B.active.slice()) { let sc = scopeFor(ctx, B, h, t, o); if (t.when != null) { let ok; try { ok = cond(t.when, sc); } catch (e) { ok = false; } if (!ok) { ctx.p(`skipping: [${h}]`); ctx.stats[h].skipped++; continue; } } if (t.action === 'ansible.builtin.include_tasks') ctx.p(`included: ${P.join(P.dir(t.file), String(templ(t.inc, sc)))} for ${h}`); }
    try {
      if (t.action === 'ansible.builtin.include_role') { const R = loadRole(ctx, t.roleName, t.file, t.line); B.handlers.push(...R.handlers); Object.assign(B.roleDefaults, R.defaults); runList(ctx, B, R.tasks, Object.assign({}, o, { roleTags: tags })); }
      else { const p = P.join(P.dir(t.file), String(templ(t.inc, scopeFor(ctx, B, B.active[0], t, o)))); if (!FS.isFile(ctx.fs, p)) { for (const h of B.active) { ctx.p(`fatal: [${h}]: FAILED! => {"reason": "Could not find or access '${p}' on the Ansible Controller."}`); failHost(ctx, B, h); } return; } runList(ctx, B, taskList(ctx, readYaml(ctx, p) || [], p, t.role), Object.assign({}, o, { roleTags: tags })); }
    } catch (e) { if (e instanceof AnsErr) { ctx.p(fmtErr(e)); B.active.slice().forEach(h => failHost(ctx, B, h)); return; } throw e; }
    return;
  }
  if (t.action === 'ansible.builtin.meta') { const what = t.args._raw_params || t.args.action; if (what === 'flush_handlers') { flushHandlers(ctx, B); return; } if (what === 'end_play') { B.active.length = 0; return; } return; }
  const runOne = h => {
    const hs = ctx.hs[h]; const stat = ctx.stats[h];
    if (t.run_once && h !== B.active[0]) return;
    let sc = scopeFor(ctx, B, h, t, o);
    // connexion (une fois par hôte)
    if (!hs.conn) { hs.conn = connect(ctx, h, sc); }
    if (hs.conn.error) { head(); ctx.p(`fatal: [${h}]: FAILED! => ${j1({ msg: `Task failed: ${hs.conn.error}` })}`); failHost(ctx, B, h); hs.conn = null; return; }
    if (hs.conn.unreachable) { head(); ctx.p(`fatal: [${h}]: UNREACHABLE! => ${j1({ changed: false, msg: hs.conn.unreachable, unreachable: true })}`); stat.unreachable++; B.active.splice(B.active.indexOf(h), 1); B.failed.add(h); return; }
    if (t.when != null) { let ok; try { ok = cond(t.when, sc); } catch (e) { head(); ctx.p(`fatal: [${h}]: FAILED! => ${j1({ msg: `Task failed: Conditional evaluation failed: ${e.message}` })}`); failHost(ctx, B, h); return; } if (!ok) { head(); ctx.p(`skipping: [${h}]`); stat.skipped++; if (t.register) hs.reg[t.register] = { changed: false, skipped: true, skip_reason: 'Conditional result was False', false_condition: String(t.when) }; return; } }
    const become = t.become != null ? truthy(templ(t.become, sc)) : o.blockBecome != null ? !!o.blockBecome : B.pl.become != null ? !!B.pl.become : (sc('ansible_become') != null ? truthy(sc('ansible_become')) : ctx.become || ctx.cfg.become);
    const becomeUser = t.becomeUser || o.blockBecomeUser || B.pl.becomeUser || sc('ansible_become_user') || (become ? 'root' : null);
    const check = t.check_mode != null ? truthy(t.check_mode) : !!ctx.check; const diff = t.diff != null ? truthy(t.diff) : !!ctx.diff;
    const M = MODS[t.action]; const conn = hs.conn;
    const R0 = { L, ctx, task: t, hk: conn.hk, H: conn.hk ? L.H[conn.hk] : null, win: conn.win, check, diff, become: !!become && (becomeUser === 'root' || !becomeUser), becomeUser: become ? becomeUser : null, scope: sc };
    if (conn.local && !(M && M.local)) { R0.H = null; }
    // boucle
    let items = null;
    if (t.loop != null || t.with_items != null || t.with_list != null) { try { items = templ(t.loop != null ? t.loop : t.with_items != null ? t.with_items : t.with_list, sc); if (t.with_items != null && Array.isArray(items)) items = items.flat(); } catch (e) { head(); ctx.p(`fatal: [${h}]: FAILED! => ${j1({ msg: `Task failed: ${e.message}` })}`); failHost(ctx, B, h); return; } if (typeof items === 'string') { head(); ctx.p(`fatal: [${h}]: FAILED! => ${j1({ msg: `Invalid data passed to 'loop', it requires a list, got this instead: ${items}. Hint: If you passed a list/dict of just one element, try adding wantlist=True to your lookup invocation or use q/query instead of lookup.` })}`); failHost(ctx, B, h); return; } }
    const lv = (t.loop_control && t.loop_control.loop_var) || 'item';
    const one = (item, hasItem) => {
      const s2 = hasItem ? scopeFor(ctx, B, h, t, o, { [lv]: item }) : sc; const R = Object.assign({}, R0, { scope: s2 });
      let args; try { args = templDeep(t.args, s2); } catch (e) { return { failed: true, changed: false, msg: `Task failed: Finalization of task args for '${t.action}' failed: Error while resolving value for '${Object.keys(t.args)[0] || 'msg'}': ${e.message}`, argErr: e.message }; }
      if (t.gather) { if (R.H && R.H.os === 'windows' && !R.win) return { failed: true, msg: 'module (ansible.builtin.setup) is missing interpreter line' }; if (!R.H) return { changed: false, ansible_facts: {} }; return { changed: false, ansible_facts: factsOf(L, conn.hk) }; }
      if (!R.H && !(M && M.local)) { if (t.action === 'ansible.builtin.uri') return M.fn(Object.assign(R, { args, hk: null })); return { failed: true, msg: 'localhost: module not supported in this simulation' }; }
      R.args = args;
      let res; try { res = M.fn(R) || { changed: false }; } catch (e) { if (e instanceof JErr) res = { failed: true, msg: `Task failed: ${e.message}` }; else throw e; }
      return res;
    };
    let res;
    if (items) {
      const results = []; head();
      for (const it of items) {
        const r = one(it, true); r[lv] = it; r.ansible_loop_var = lv; results.push(r);
        const lab = t.loop_control && t.loop_control.label != null ? (() => { try { return templ(t.loop_control.label, scopeFor(ctx, B, h, t, o, { [lv]: it })); } catch (e) { return it; } })() : it;
        const ls = typeof lab === 'object' ? pyRepr(lab) : String(lab);
        if (r.diff && diff && (r.changed)) ctx.p(fmtDiff(r.diff));
        if (r.failed) ctx.p(`failed: [${h}] (item=${ls}) => ${j1(Object.assign({ ansible_loop_var: lv, [lv]: it }, stripRes(r)))}`);
        else if (r.skipped) ctx.p(`skipping: [${h}] (item=${ls})`);
        else ctx.p(`${r.changed ? 'changed' : 'ok'}: [${h}] => (item=${ls})`);
      }
      res = { changed: results.some(r => r.changed), failed: results.some(r => r.failed), results, msg: results.some(r => r.failed) ? 'One or more items failed' : 'All items completed', skipped: results.length > 0 && results.every(r => r.skipped) };
      if (!items.length) { res.skipped = true; res.msg = 'No items in the list'; }
    } else res = one(null, false);
    // set_fact / faits
    if (res.ansible_facts && !res.failed) { if (t.gather) hs.facts = Object.assign({}, hs.facts, res.ansible_facts); else Object.assign(hs.reg, res.ansible_facts); if (t.action === 'ansible.builtin.setup' || t.gather) Object.assign(hs.facts, res.ansible_facts); }
    if (t.register) hs.reg[t.register] = stripRes(res);
    const sc2 = scopeFor(ctx, B, h, t, o);
    if (t.changed_when != null && !res.failed) { try { res.changed = cond(t.changed_when, sc2); } catch (e) { res.failed = true; res.msg = `Task failed: ${e.message}`; } }
    if (t.failed_when != null) { try { res.failed = cond(t.failed_when, sc2); if (res.failed && !res.msg) res.msg = `The conditional check '${t.failed_when}' failed.`; if (!res.failed) { delete res.msg; } } catch (e) { res.failed = true; res.msg = `Task failed: ${e.message}`; } }
    if (t.register) hs.reg[t.register] = stripRes(res);
    head();
    if (items) { /* lignes par élément déjà affichées */ }
    else if (res.skipped) { ctx.p(`skipping: [${h}]`); }
    else {
      if (res.diff && diff && res.changed && !res.failed) ctx.p(fmtDiff(res.diff));
      if (res.failed) {
        if (res.argErr || res.tplErr) ctx.p(`[ERROR]: ${res.msg}${origin(ctx, t.file, t.line, t.col)}`);
        ctx.p(`fatal: [${h}]: FAILED! => ${j1(failShown(res))}`);
      } else if (t.action === 'ansible.builtin.debug') ctx.p(`ok: [${h}] => ${j4(t.args.var != null ? { [t.args.var]: res[t.args.var] } : { msg: res.msg })}`);
      else if (t.action === 'ansible.builtin.assert') ctx.p(`ok: [${h}] => ${j4({ changed: false, msg: res.msg })}`);
      else ctx.p(`${res.changed ? 'changed' : 'ok'}: [${h}]${ctx.verbose && !t.gather ? ' => ' + j4(stripRes(res)) : ''}`);
    }
    if (res.failed) {
      const ign = t.ignore_errors != null ? truthy(templ(t.ignore_errors, sc2)) : o.blockIgnore;
      if (ign) { ctx.p('...ignoring'); stat.ignored++; return; }
      failHost(ctx, B, h); return;
    }
    if (res.skipped) { stat.skipped++; return; }
    stat.ok++; if (res.changed) stat.changed++;
    if (res.changed && t.notify != null) { for (const nm of tagsOf(t.notify)) { if (!B.notified.has(nm)) B.notified.set(nm, new Set()); B.notified.get(nm).add(h); } }
    L.ev.push({ n: 'task', action: t.action, host: h, hk: conn.hk, changed: !!res.changed, check, ci: !!ctx.ci, name: t.name || null, handler: !!t.handler, args: t.action === 'ansible.builtin.service' || t.action === 'ansible.builtin.systemd' ? clone(R0.task.args) : undefined });
  };
  if (t.handler) { /* hôtes déjà filtrés */ }
  const hostsNow = (o.handlerHosts || B.active).slice();
  for (const h of hostsNow) { if (!B.active.includes(h)) continue; runOne(h); }
  if (t.run_once && hostsNow.length) { /* exécuté une seule fois */ }
}
function failShown(r) { const o = stripRes(r); delete o.failed; delete o.checksum; return o; }
function stripRes(r) { const o = Object.assign({}, r); delete o.diff; delete o.argErr; delete o.tplErr; if (o.results) o.results = o.results.map(stripRes); if (o.skipped === false) delete o.skipped; if (!o.failed) delete o.failed; return o; }
function failHost(ctx, B, h) { ctx.stats[h].failed++; const k = B.active.indexOf(h); if (k >= 0) B.active.splice(k, 1); B.failed.add(h); }
function flushHandlers(ctx, B) {
  if (!B.notified.size) return;
  const notified = B.notified; B.notified = new Map();
  for (const nm of notified.keys()) { const found = B.handlers.some(hd => { let n = hd.name; try { n = templ(hd.name, mkScope(ctx, [B.pl.vars])); } catch (e) { /* brut */ } return n === nm || (hd.role && hd.role.name + ' : ' + n === nm) || tagsOf(hd.listen).includes(nm); }); if (!found) { ctx.p(`[ERROR]: The requested handler '${nm}' was not found in either the main handlers list nor in the listening handlers list`); for (const h of notified.get(nm)) if (B.active.includes(h)) failHost(ctx, B, h); } }
  for (const hd of B.handlers) {
    let n = hd.name; try { n = templ(hd.name, mkScope(ctx, [B.pl.vars])); } catch (e) { /* brut */ }
    const hosts = new Set(); for (const [k, set] of notified) if (k === n || (hd.role && hd.role.name + ' : ' + n === k) || tagsOf(hd.listen).includes(k)) set.forEach(h => hosts.add(h));
    const hl = [...hosts].filter(h => B.active.includes(h)); if (!hl.length) continue;
    runTask(ctx, B, hd, { handlerHosts: hl, roleTags: ['always'] });
  }
}
CD.runPlaybook = runPlaybook;

// ===================================================================== commande ad hoc « ansible »
function runAdhoc(ctx, pattern, modName, argStr) {
  const L = ctx.L; ctx.runId = 'adhoc' + (L.runs = (L.runs || 0) + 1);
  const inv = loadInventory(ctx, ctx.inv || ctx.cfg.inventory); ctx.inventory = inv;
  let hosts = matchPattern(ctx, inv, pattern); if (ctx.limit) { const lim = matchPattern(ctx, inv, ctx.limit); hosts = hosts.filter(h => lim.includes(h)); }
  if (!hosts.length) { ctx.warn('No hosts matched, nothing to do'); return 0; }
  const m = resolveAction(ctx, modName);
  if (!m || m.missing) { ctx.p(`[ERROR]: couldn't resolve module/action '${modName}'. This often indicates a misspelling, missing collection, or incorrect module path.`); return 1; }
  const isCmd = /\.(command|shell|win_shell|win_command)$/.test(m.fq);
  const args = typeof argStr === 'string' && argStr ? (argStr.trim().startsWith('{') ? (() => { try { return JSON.parse(argStr); } catch (e) { return kvParse(argStr, isCmd); } })() : kvParse(argStr, isCmd)) : {};
  if (isCmd && !args._raw_params && argStr) args._raw_params = argStr;
  const t = { action: m.fq, args, name: null, file: null, line: 0 };
  const pl = { vars: {}, playDir: ctx.cwd, become: ctx.become ? true : null, becomeUser: ctx.becomeUser, tags: null, handlers: [] };
  const B = { active: hosts.slice(), failed: new Set(), notified: new Map(), handlers: [], pl, roleDefaults: {}, roleVars: {}, playVarsFiles: {}, size: hosts.length };
  let code = 0; const results = [];
  for (const h of hosts) {
    let hv; try { hv = hostVars(ctx, inv, h, ctx.cwd); } catch (e) { ctx.p(fmtErr(e)); return 1; }
    ctx.hs[h] = { inv: hv.vars, groups: hv.groups, facts: {}, reg: {}, conn: null }; ctx.stats[h] = newStat();
    const sc = scopeFor(ctx, B, h, t, {});
    const conn = connect(ctx, h, sc);
    if (conn.error) { ctx.p(`${h} | FAILED! => ${j4({ msg: `Task failed: ${conn.error}` })}`); code = 2; continue; }
    if (conn.unreachable) { ctx.p(`${h} | UNREACHABLE! => ${j4({ changed: false, msg: conn.unreachable, unreachable: true })}`); code = Math.max(code, 4); results.push({ h, unr: true }); continue; }
    const become = ctx.become || (sc('ansible_become') != null && truthy(sc('ansible_become')));
    const becomeUser = become ? (ctx.becomeUser || sc('ansible_become_user') || 'root') : null;
    const R = { L, ctx, task: t, hk: conn.hk, H: conn.hk ? L.H[conn.hk] : null, win: conn.win, check: !!ctx.check, diff: !!ctx.diff, become: !!become && becomeUser === 'root', becomeUser, scope: sc };
    let a; try { a = templDeep(args, sc); } catch (e) { ctx.p(`${h} | FAILED! => ${j4({ msg: `Task failed: Finalization of task args for '${m.fq}' failed: Error while resolving value for '${Object.keys(args)[0] || '_raw_params'}': ${e.message}` })}`); code = 2; continue; }
    R.args = a;
    let res; try { res = m.fn(R) || {}; } catch (e) { if (e instanceof JErr) res = { failed: true, msg: e.message }; else throw e; }
    if (/ping$/.test(m.fq) && !res.failed && conn.hk && L.H[conn.hk].os === 'linux') res = Object.assign({ ansible_facts: { discovered_interpreter_python: '/usr/bin/python3.13' } }, res);
    results.push({ h, res, hk: conn.hk });
    if (isCmd && !res.msg?.startsWith('Did not')) {
      if (res.skipped) { ctx.p(`${h} | SKIPPED`); continue; }
      const st = res.failed ? 'FAILED' : res.changed ? 'CHANGED' : 'SUCCESS'; const body = [res.stdout, res.stderr].filter(Boolean).join('\n');
      ctx.p(`${h} | ${st} | rc=${res.rc} >>\n${body}${res.failed ? (body ? '\n' : '') + (res.msg || 'non-zero return code') : ''}`); if (res.failed) code = Math.max(code, 2); continue;
    }
    const st = res.failed ? 'FAILED!' : res.changed ? 'CHANGED' : 'SUCCESS';
    if (res.diff && ctx.diff && res.changed) ctx.p(fmtDiff(res.diff));
    const shown = stripRes(res); if (!res.failed) delete shown.msg; if (/(debug)$/.test(m.fq)) { ctx.p(`${h} | SUCCESS => ${j4(a.var ? { [a.var]: res[a.var] } : { msg: res.msg })}`); continue; }
    if (res.failed) shown.msg = res.msg;
    ctx.p(`${h} | ${st} => ${j4(shown)}`); if (res.failed) code = Math.max(code, 2);
  }
  L.ev.push({ n: 'adhoc', pattern, mod: m.fq, args: clone(args), become: !!ctx.become, becomeUser: ctx.becomeUser || null, results: results.map(r => ({ h: r.h, hk: r.hk, ok: !!(r.res && !r.res.failed && !r.unr), changed: !!(r.res && r.res.changed), rc: r.res && r.res.rc, stdout: r.res && r.res.stdout, keys: r.res && r.res.ansible_facts ? Object.keys(r.res.ansible_facts) : null })), check: !!ctx.check, vault: ctx.vaultPws().length > 0, code, inv: (ctx.inv || ctx.cfg.inventory).map(x => P.rel(REPO, P.join(ctx.cwd, x))) });
  return code;
}
CD.runAdhoc = runAdhoc;
// ansible-inventory
function inventoryCli(ctx, o) {
  const inv = loadInventory(ctx, ctx.inv || ctx.cfg.inventory); ctx.inventory = inv;
  if (o.graph) {
    const root = o.pattern || 'all'; if (!inv.groups[root]) { ctx.p(`[ERROR]: Pattern must be valid group name when using --graph`); return 1; }
    const out = [];
    const draw = (g, d) => { out.push(d === 0 ? `@${g}:` : `${'  |'.repeat(d)}--@${g}:`); const kids = inv.groups[g].children.slice(); if (g === 'all') kids.sort((a, b) => a === 'ungrouped' ? -1 : b === 'ungrouped' ? 1 : 0); for (const c of kids) draw(c, d + 1); for (const h of inv.groups[g].hosts) { out.push(`${'  |'.repeat(d + 1)}--${h}`); if (o.vars) { const hv = hostVars(ctx, inv, h, ctx.cwd).vars; for (const k of Object.keys(hv).sort()) out.push(`${'  |'.repeat(d + 2)}--{${k} = ${typeof hv[k] === 'string' ? hv[k] : pyRepr(hv[k])}}`); } } };
    draw(root, 0); out.forEach(l => ctx.p(l)); return 0;
  }
  if (o.host) { if (!inv.hosts[o.host]) { ctx.p(`[ERROR]: You must pass a single valid host to --host parameter`); return 1; } const hv = hostVars(ctx, inv, o.host, ctx.cwd).vars; ctx.p(JSON.stringify(sortKeys(hv), null, 4)); return 0; }
  if (o.list) { const meta = { hostvars: {} }; const res = { _meta: meta }; for (const g of Object.keys(inv.groups)) { const e = {}; if (inv.groups[g].hosts.length) e.hosts = inv.groups[g].hosts.slice(); if (inv.groups[g].children.length) e.children = inv.groups[g].children.slice(); if (Object.keys(e).length) res[g] = e; } for (const h of Object.keys(inv.hosts)) meta.hostvars[h] = hostVars(ctx, inv, h, ctx.cwd).vars; ctx.p(o.yaml ? toYaml(sortKeys(res)) : JSON.stringify(sortKeys(res), null, 4)); return 0; }
  ctx.p('usage: ansible-inventory [-h] [--version] [-v] [-i INVENTORY] [-l SUBSET]\n                         [--vault-id VAULT_IDS] [-J | --vault-password-file VAULT_PASSWORD_FILES]\n                         [--playbook-dir BASEDIR] [-e EXTRA_VARS] [--list] [--host HOST] [--graph] [-y]\n                         [--toml] [--vars] [--export] [--output OUTPUT_FILE] [group]\nansible-inventory: error: No action selected, at least one of --host, --graph or --list needs to be specified.'); return 5;
}
CD.inventoryCli = inventoryCli;
CD._ = { FS, P, HOME, REPO, clone, pad, lpad, isObj, own, hash, yamlParse, YErr, yErrPsych, yErrAnsible, POS, KPOS, TASK_KW, BUILTIN, isVault, mkCtx, runPlaybook, runAdhoc, inventoryCli, kvParse, scalar, HOSTS, http, hostByAddr, loadInventory, hostVars, vaultDecrypt, vaultEncrypt, newHost, aptInstall, nginxLoad, PGPW, toYaml, j1, j4, banner, udiff, pyRepr, AnsErr };
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime · Cloud et conteneurs (BTS SIO SISR) — moteur de conteneurs sans affichage, dérivé du cours « Conteneurs et Kubernetes » :
   lecture de YAML, catalogue d'images, construction d'une image (les fichiers copiés s'y trouvent vraiment), conteneurs, volumes,
   réseaux, Compose, et l'application des inscriptions avec sa base. */
(function (G) {
'use strict';
const X = G.BCL, CT = X, { h32, hex, clone, isObj, dSize } = X.util, { norm, base, parent, read: fsRead, write: fsWrite, list: fsList, size: fsSize, get: fsGet } = X.fs, ev = X.ev;
const H = (L, host) => L.hosts[host];
// =====================================================================================  YAML (sous-ensemble bloc + flux)
class YErr extends Error { constructor(ln, m) { super('yaml: line ' + ln + ': ' + m); this.yaml = true; this.ln = ln; } }
function stripComment(s) {
  let q = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === q) q = null; continue; }
    if ((c === '"' || c === "'") && (i === 0 || /[\s:\[{,-]/.test(s[i - 1]))) q = c;
    else if (c === '#' && (i === 0 || /\s/.test(s[i - 1]))) return s.slice(0, i);
  }
  return s;
}
function splitKey(t) { // [clé, reste] si la ligne est « clé: valeur »
  let q = null, depth = 0;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === q) q = null; continue; }
    if ((c === '"' || c === "'") && i === 0) { q = c; continue; }
    if (c === '[' || c === '{') { if (i === 0) return null; depth++; }
    if (c === ']' || c === '}') depth--;
    if (c === ':' && depth <= 0 && (i === t.length - 1 || t[i + 1] === ' ')) {
      let k = t.slice(0, i).trim();
      if (/^".*"$/.test(k)) k = JSON.parse(k); else if (/^'.*'$/.test(k)) k = k.slice(1, -1).replace(/''/g, "'");
      return [k, t.slice(i + 1).trim()];
    }
  }
  return null;
}
function scalar(s, ln) {
  s = s.trim();
  if (s === '') return null;
  if (s[0] === '[' || s[0] === '{') { const r = flow(s, 0, ln); if (s.slice(r[1]).trim()) throw new YErr(ln, 'did not find expected \',\' or \']\''); return r[0]; }
  if (s[0] === '"') { if (s.length < 2 || !/"$/.test(s)) throw new YErr(ln, 'found unexpected end of stream'); try { return JSON.parse(s); } catch (e) { return s.slice(1, -1); } }
  if (s[0] === "'") { if (s.length < 2 || !/'$/.test(s)) throw new YErr(ln, 'found unexpected end of stream'); return s.slice(1, -1).replace(/''/g, "'"); }
  if (/^(true|True|TRUE)$/.test(s)) return true;
  if (/^(false|False|FALSE)$/.test(s)) return false;
  if (/^(null|Null|NULL|~)$/.test(s)) return null;
  if (/^[-+]?\d+$/.test(s)) return parseInt(s, 10);
  if (/^[-+]?\d*\.\d+$/.test(s)) return parseFloat(s);
  if (/^[&*!]/.test(s)) throw new YErr(ln, 'anchors, aliases and tags are not supported by this simulator');
  if (/^[@`]/.test(s)) throw new YErr(ln, 'found character that cannot start any token');
  if (/:\s/.test(s)) throw new YErr(ln, 'mapping values are not allowed in this context');
  return s;
}
function flow(s, i, ln) {
  const ws = () => { while (s[i] === ' ') i++; };
  const val = () => {
    ws();
    if (s[i] === '[' || s[i] === '{') { const r = flow(s, i, ln); i = r[1]; return r[0]; }
    let t = '';
    if (s[i] === '"' || s[i] === "'") { const q = s[i]; t = s[i++]; while (i < s.length && s[i] !== q) t += s[i++]; t += s[i++] || ''; return scalar(t, ln); }
    while (i < s.length && !/[,\]}]/.test(s[i])) t += s[i++];
    return scalar(t, ln);
  };
  ws();
  if (s[i] === '[') {
    i++; const a = []; ws();
    if (s[i] === ']') return [a, i + 1];
    for (;;) { a.push(val()); ws(); if (s[i] === ',') { i++; continue; } if (s[i] === ']') return [a, i + 1]; throw new YErr(ln, 'did not find expected \',\' or \']\''); }
  }
  i++; const o = {}; ws();
  if (s[i] === '}') return [o, i + 1];
  for (;;) {
    ws(); let k = '';
    if (s[i] === '"' || s[i] === "'") { const q = s[i++]; while (i < s.length && s[i] !== q) k += s[i++]; i++; } else while (i < s.length && s[i] !== ':' && s[i] !== '}') k += s[i++];
    ws(); if (s[i] !== ':') throw new YErr(ln, 'did not find expected \',\' or \'}\''); i++;
    o[k.trim()] = val(); ws();
    if (s[i] === ',') { i++; continue; } if (s[i] === '}') return [o, i + 1];
    throw new YErr(ln, 'did not find expected \',\' or \'}\'');
  }
}
const isSeq = t => t === '-' || t.startsWith('- ');
class YP {
  constructor(lines) { this.l = lines; this.p = 0; this.ov = {}; }
  peek() {
    while (this.p < this.l.length) {
      if (this.ov[this.p]) return this.ov[this.p];
      const raw = this.l[this.p].raw, ln = this.l[this.p].ln;
      const lead = raw.match(/^[ \t]*/)[0];
      const t = stripComment(raw).trimEnd();
      if (!t.trim()) { this.p++; continue; }
      if (lead.includes('\t')) throw new YErr(ln, 'found character that cannot start any token');
      return { ind: lead.length, t: t.trim(), ln };
    }
    return null;
  }
  take() { delete this.ov[this.p]; this.p++; }
  node(ind) { const n = this.peek(); if (!n) return null; return isSeq(n.t) ? this.seq(n.ind) : this.map(n.ind); }
  map(ind) {
    const o = {}, seen = {};
    for (;;) {
      const n = this.peek(); if (!n || n.ind < ind) break;
      if (n.ind > ind) throw new YErr(n.ln, 'mapping values are not allowed in this context');
      if (isSeq(n.t)) break;
      const kv = splitKey(n.t);
      if (!kv) throw new YErr(n.ln, 'could not find expected \':\'');
      const [k, rest] = kv;
      if (seen[k]) throw new YErr(n.ln, 'mapping key "' + k + '" already defined at line ' + seen[k]);
      seen[k] = n.ln; this.take();
      if (rest === '') {
        const c = this.peek();
        o[k] = c && (c.ind > ind || (c.ind === ind && isSeq(c.t))) ? this.node(c.ind) : null;
      } else if (/^[|>][-+]?$/.test(rest)) o[k] = this.block(ind, rest);
      else o[k] = scalar(rest, n.ln);
    }
    return o;
  }
  seq(ind) {
    const a = [];
    for (;;) {
      const n = this.peek();
      if (!n || n.ind < ind) break;
      if (n.ind > ind || !isSeq(n.t)) { if (n.ind > ind) throw new YErr(n.ln, 'did not find expected \'-\' indicator'); break; }
      const rest = n.t.slice(1).trim();
      if (rest === '') { this.take(); const c = this.peek(); a.push(c && c.ind > ind ? this.node(c.ind) : null); continue; }
      const col = ind + n.t.indexOf(rest, 1);
      const kv = rest[0] !== '[' && rest[0] !== '{' ? splitKey(rest) : null;
      if (isSeq(rest) || kv) { this.ov[this.p] = { ind: col, t: rest, ln: n.ln }; a.push(this.node(col)); }
      else { this.take(); a.push(scalar(rest, n.ln)); }
    }
    return a;
  }
  block(ind, mode) {
    const out = []; let bi = null;
    while (this.p < this.l.length) {
      const raw = this.l[this.p].raw;
      if (!raw.trim()) { out.push(''); this.p++; continue; }
      const li = raw.match(/^ */)[0].length;
      if (li <= ind) break;
      if (bi === null) bi = li;
      if (li < bi) break;
      out.push(raw.slice(bi)); this.p++;
    }
    while (out.length && out[out.length - 1] === '') out.pop();
    let s = mode[0] === '>' ? out.join('\n').replace(/([^\n])\n(?=[^\n])/g, '$1 ') : out.join('\n');
    if (!mode.includes('-')) s += '\n';
    return s;
  }
}
function yamlParseAll(src) {
  const docs = [[]];
  String(src).replace(/\r/g, '').split('\n').forEach((raw, i) => {
    if (/^---\s*(#.*)?$/.test(raw)) docs.push([]); else if (!/^\.\.\.\s*$/.test(raw)) docs[docs.length - 1].push({ raw, ln: i + 1 });
  });
  const out = [];
  for (const d of docs) {
    const p = new YP(d); const n = p.peek(); if (!n) continue;
    const v = p.node(n.ind); const rest = p.peek();
    if (rest) throw new YErr(rest.ln, rest.ind > n.ind ? 'mapping values are not allowed in this context' : 'did not find expected <document start>');
    out.push(v);
  }
  return out;
}
function yq(s) { // une chaîne YAML doit-elle être entre guillemets ?
  if (s === '') return '""';
  if (/^(true|false|null|yes|no|on|off|y|n|~)$/i.test(s) || /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s) || /^[\s&*!|>'"%@`#,\[\]{}?:-]/.test(s) || /:(\s|$)|\s#|\s$/.test(s)) return JSON.stringify(s);
  return s;
}
function yScalar(x) {
  if (x === null || x === undefined) return 'null';
  if (Array.isArray(x)) return '[]'; if (isObj(x)) return '{}';
  if (typeof x === 'string') return yq(x);
  return String(x);
}
function yamlDump(v, ind = 0) {
  const sp = ' '.repeat(ind);
  if (Array.isArray(v)) {
    if (!v.length) return sp + '[]';
    return v.map(x => {
      if (isObj(x) && Object.keys(x).length) return sp + '- ' + yamlDump(x, ind + 2).slice(ind + 2);
      if (Array.isArray(x) && x.length) return sp + '-\n' + yamlDump(x, ind + 2);
      return sp + '- ' + yScalar(x);
    }).join('\n');
  }
  if (isObj(v)) {
    const ks = Object.keys(v); if (!ks.length) return sp + '{}';
    return ks.map(k => {
      const x = v[k], kk = yq(k);
      if (isObj(x) && Object.keys(x).length) return sp + kk + ':\n' + yamlDump(x, ind + 2);
      if (Array.isArray(x) && x.length) return sp + kk + ':\n' + yamlDump(x, ind);
      if (typeof x === 'string' && x.includes('\n')) return sp + kk + ': |' + (x.endsWith('\n') ? '' : '-') + '\n' + x.replace(/\n$/, '').split('\n').map(l => ' '.repeat(ind + 2) + l).join('\n');
      return sp + kk + ': ' + yScalar(x);
    }).join('\n');
  }
  return sp + yScalar(v);
}
CT.yaml = { parseAll: yamlParseAll, dump: v => yamlDump(v) + '\n', YErr };

// =====================================================================================  catalogue d'images (versions courantes en 2026)
const NGX = '/usr/share/nginx/html', HTD = '/usr/local/apache2/htdocs';
const WELCOME = '<!DOCTYPE html>\n<html>\n<head>\n<title>Welcome to nginx!</title>\n<style>\nhtml { color-scheme: light dark; }\nbody { width: 35em; margin: 0 auto;\nfont-family: Tahoma, Verdana, Arial, sans-serif; }\n</style>\n</head>\n<body>\n<h1>Welcome to nginx!</h1>\n<p>If you see this page, the nginx web server is successfully installed and\nworking. Further configuration is required.</p>\n</body>\n</html>\n';
const BASES = {
  'hello-world:latest': { size: 0.0101, os: 'scratch', sh: false, tools: [], user: '', cmd: ['/hello'], ep: [], app: 'hello' },
  'nginx:1.30-alpine': { size: 52.4, os: 'alpine 3.23.2', sh: true, tools: ['wget', 'curl'], user: '', cmd: ['nginx', '-g', 'daemon off;'], ep: ['/docker-entrypoint.sh'], app: 'nginx', expose: ['80/tcp'], files: { [NGX + '/index.html']: WELCOME } },
  'nginx:latest': { size: 192, os: 'debian 13.2', sh: true, tools: ['curl'], user: '', cmd: ['nginx', '-g', 'daemon off;'], ep: ['/docker-entrypoint.sh'], app: 'nginx', expose: ['80/tcp'], latest: true, files: { [NGX + '/index.html']: WELCOME } },
  'httpd:2.4': { size: 117, os: 'debian 13.2', sh: true, tools: [], user: '', cmd: ['httpd-foreground'], ep: [], app: 'httpd', expose: ['80/tcp'], files: { [HTD + '/index.html']: '<html><body><h1>It works!</h1></body></html>\n' } },
  'php:8.4-apache': { size: 506, os: 'debian 13.2', sh: true, tools: ['curl'], user: '', cmd: ['apache2-foreground'], ep: ['docker-php-entrypoint'], app: 'php', expose: ['80/tcp'], wd: '/var/www/html' },
  'mariadb:11.8': { size: 332, os: 'ubuntu 24.04', sh: true, tools: ['mariadb', 'mariadb-dump', 'healthcheck.sh'], user: '', cmd: ['mariadbd'], ep: ['docker-entrypoint.sh'], app: 'mariadb', expose: ['3306/tcp'] },
  'debian:13-slim': { size: 78.6, os: 'debian 13.2', sh: true, tools: [], user: '', cmd: ['bash'], ep: [] },
  'alpine:3.23': { size: 8.44, os: 'alpine 3.23.2', sh: true, tools: ['wget'], user: '', cmd: ['/bin/sh'], ep: [] },
};
const ALIAS = { 'nginx:alpine': 'nginx:1.30-alpine', 'nginx:1.30': 'nginx:latest', 'httpd:latest': 'httpd:2.4', 'php:apache': 'php:8.4-apache', 'mariadb:latest': 'mariadb:11.8', 'mariadb:lts': 'mariadb:11.8', 'mariadb:11': 'mariadb:11.8', 'alpine:latest': 'alpine:3.23', 'debian:latest': 'debian:13-slim', 'debian:13': 'debian:13-slim' };
function normRef(ref) {
  ref = String(ref || '').trim();
  let digest = ''; const at = ref.indexOf('@'); if (at > 0) { digest = ref.slice(at + 1); ref = ref.slice(0, at); }
  const slash = ref.lastIndexOf('/'), colon = ref.lastIndexOf(':');
  let repo = ref, tag = 'latest';
  if (colon > slash) { repo = ref.slice(0, colon); tag = ref.slice(colon + 1); }
  repo = repo.replace(/^docker\.io\/(library\/)?/, '');
  const first = repo.split('/')[0], remote = repo.includes('/') && /[.:]/.test(first) || first === 'localhost';
  return { repo, tag, digest, key: repo + ':' + tag, remote, full: (remote ? repo : 'docker.io/' + (repo.includes('/') ? '' : 'library/') + repo) + ':' + tag };
}
function baseInfo(ref) {
  const n = normRef(ref); const k = ALIAS[n.key] || n.key;
  return BASES[k] ? Object.assign({ key: k }, BASES[k]) : null;
}
Object.assign(CT, { normRef, baseInfo, BASES });
const INSTR = ['FROM', 'RUN', 'CMD', 'LABEL', 'EXPOSE', 'ENV', 'ADD', 'COPY', 'ENTRYPOINT', 'VOLUME', 'USER', 'WORKDIR', 'ARG', 'ONBUILD', 'STOPSIGNAL', 'HEALTHCHECK', 'SHELL', 'MAINTAINER'];
function lev(a, b) { const m = []; for (let i = 0; i <= a.length; i++) { m[i] = [i]; for (let j = 1; j <= b.length; j++) m[i][j] = i ? Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) : j; } return m[a.length][b.length]; }
function parseDockerfile(src) {
  const out = [], lines = String(src).replace(/\r/g, '').split('\n');
  for (let i = 0; i < lines.length; i++) {
    let t = lines[i]; const ln = i + 1;
    if (/^\s*#/.test(t) || !t.trim()) continue;
    while (/\\\s*$/.test(t) && i + 1 < lines.length) t = t.replace(/\\\s*$/, ' ') + lines[++i].trim();
    t = t.trim();
    const m = t.match(/^(\S+)\s*(.*)$/), kw = m[1], up = kw.toUpperCase();
    if (!INSTR.includes(up)) {
      const near = INSTR.find(x => lev(x, up) <= 2);
      return { err: `dockerfile parse error on line ${ln}: unknown instruction: ${kw}${near ? ' (did you mean ' + near.toLowerCase() + '?)' : ''}` };
    }
    out.push({ ln, kw: up, raw: kw, args: m[2], text: up + ' ' + m[2] });
  }
  if (!out.length) return { err: 'the Dockerfile cannot be empty' };
  if (out[0].kw !== 'FROM' && out[0].kw !== 'ARG') return { err: `dockerfile parse error on line ${out[0].ln}: no build stage in current context` };
  return { ins: out };
}
function jsonForm(a) { a = a.trim(); if (a[0] !== '[') return null; try { const v = JSON.parse(a); return Array.isArray(v) ? v.map(String) : null; } catch (e) { return null; } }
function flagsOf(args) { const f = {}; let rest = args, m; while ((m = rest.match(/^--([a-z-]+)(?:=(\S+))?\s+/))) { f[m[1]] = m[2] === undefined ? true : m[2]; rest = rest.slice(m[0].length); } return [f, rest.trim()]; }
function parseDur(s) { const m = String(s || '').match(/^(\d+)(ms|s|m|h)$/); return m ? +m[1] * { ms: .001, s: 1, m: 60, h: 3600 }[m[2]] : null; }
function readIgnore(L, host, ctx) {
  const t = fsRead(L, host, ctx + '/.dockerignore'); if (t == null) return null;
  return t.split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#'));
}
function ignored(pats, name) {
  if (!pats) return false; let ig = false;
  for (let p of pats) {
    let neg = false; if (p[0] === '!') { neg = true; p = p.slice(1); }
    p = p.replace(/^\.\//, '').replace(/^\*\*\//, '').replace(/^\//, '').replace(/\/$/, '').replace(/\/\*\*$/, '');
    const re = new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '.') + '$');
    if (re.test(name)) ig = !neg;
  }
  return ig;
}
function buildContext(L, host, ctx) {
  const pats = readIgnore(L, host, ctx), ents = fsList(L, host, ctx), fs = H(L, host).fs;
  const inc = ents.filter(e => !ignored(pats, e));
  const size = inc.reduce((a, e) => a + fsSize(L, host, ctx + '/' + e), 0);
  const sig = inc.map(e => { const p = ctx + '/' + e, x = fs[p]; return e + '=' + (x.dir ? h32(Object.keys(fs).filter(k => k.startsWith(p + '/')).map(k => k + (fs[k].c || '')).join('|')) : h32(x.c)); });
  return { pats, inc, size, sig };
}
const BUILD_ONLY = ['ARG', 'ENV', 'EXPOSE', 'CMD', 'ENTRYPOINT', 'USER', 'LABEL', 'HEALTHCHECK', 'STOPSIGNAL', 'VOLUME', 'SHELL', 'ONBUILD', 'MAINTAINER'];
const notFound = (s, seed) => `failed to compute cache key: failed to calculate checksum of ref ${hex(seed, 8)}-${hex(seed + 'a', 4)}-${hex(seed + 'b', 4)}::${hex(seed + 'c', 25)}: "/${s.replace(/^\.?\//, '')}": not found`;
// Construction : renvoie { out, image } ou { err } avec la sortie BuildKit complète. Les fichiers copiés existent vraiment dans l'image.
function dockerBuild(L, host, opt) {
  const D = L.docker[host], ctx = opt.ctx, dfPath = opt.file || ctx + '/Dockerfile', fs = H(L, host).fs;
  if (!fs[ctx] || !fs[ctx].dir) return { err: `ERROR: failed to build: unable to prepare context: path "${opt.ctxArg}" not found` };
  const src = fsRead(L, host, dfPath); if (src == null) return { err: `[+] Building 0.1s (1/1) FINISHED${' '.repeat(26)}docker:default\n => [internal] load build definition from ${base(dfPath)}${' '.repeat(20)}0.0s\n => => transferring dockerfile: 2B${' '.repeat(37)}0.0s\nERROR: failed to build: failed to solve: failed to read dockerfile: open ${base(dfPath)}: no such file or directory` };
  const P = parseDockerfile(src); if (P.err) return { err: 'ERROR: failed to build: failed to solve: ' + P.err };
  const C = buildContext(L, host, ctx), warns = [], steps = []; let st = null, key = 'root', total = 0, failure = null, idx = 1; const count = 1 + P.ins.filter(i => !BUILD_ONLY.includes(i.kw) && i.kw !== 'FROM').length;
  const push = (t, d, size, by, inKey) => { key = hex(key + '|' + by + '|' + (inKey || ''), 16); const hit = D.cache.includes(key); if (!hit) D.cache.push(key); steps.push({ t: (hit ? 'CACHED ' : '') + t, d: hit ? 0 : d, ctx: /\] (COPY|ADD) /.test(t), hit }); st.size += size; total += hit ? 0 : d; st.layers.push({ by, size, at: L.clock }); };
  const run = c => { // une commande d'une instruction RUN
    if (/^docker-php-ext-install\b/.test(c)) { if (st.base.app !== 'php') return { err: 127, log: '/bin/sh: 1: docker-php-ext-install: not found' }; c.split(/\s+/).slice(1).filter(x => x[0] !== '-').forEach(x => st.ext.push(x)); return { add: 1.4, d: 14.2 }; }
    if (/^apk\b/.test(c)) return /alpine/.test(st.base.os) ? { add: 4.6, d: 2.4 } : { err: 127, log: '/bin/sh: 1: apk: not found' };
    if (/^apt(-get)?\b/.test(c)) { if (!/debian|ubuntu/.test(st.base.os)) return { err: 127, log: `/bin/sh: ${c.split(' ')[0]}: not found` }; if (/\binstall\b/.test(c) && !/-y\b|--yes/.test(c)) return { err: 1, log: 'Do you want to continue? [Y/n] Abort.' }; return { add: /update/.test(c) ? 19 : 14, d: 6.5 }; }
    const rm = c.match(/^rm\s+(?:-\w+\s+)*(\S+)$/); if (rm) { const p = norm(rm[1], st.wd); Object.keys(st.files).forEach(f => { if (f === p || f.startsWith(p.replace(/\*$/, '').replace(/\/$/, '') + '/')) delete st.files[f]; }); return { add: 0, d: 0.2 }; }
    const ec = c.match(/^echo\s+(.*?)\s*>\s*(\S+)$/); if (ec) { st.files[norm(ec[2], st.wd)] = ec[1].replace(/^["']|["']$/g, '') + '\n'; return { add: 0, d: 0.2 }; }
    if (/^(chown|chmod|mkdir|ls|echo|true|cp|mv|ln|useradd|adduser|addgroup|a2enmod)\b/.test(c)) return { add: 0, d: 0.3 };
    return { err: 127, log: `/bin/sh: ${/alpine/.test(st.base.os) ? '' : '1: '}${c.split(/\s+/)[0]}: not found` };
  };
  for (const ins of P.ins) {
    const a = ins.args; if (failure) break;
    if (ins.kw === 'FROM') {
      if (st) { failure = '[simulateur] ce cours construit des images en une seule étape : garde un seul FROM'; break; }
      const m = a.match(/^(\S+)(?:\s+AS\s+(\S+))?$/i); if (!m) { failure = `dockerfile parse error on line ${ins.ln}: FROM requires either one or three arguments`; break; }
      const n = normRef(m[1]), r = remoteLookup(L, m[1], D); let loc = findImage(D, m[1]); if (!loc && r.err) { steps.push({ t: `[internal] load metadata for ${n.full}`, d: 0.8, err: true }); failure = `${n.key}: failed to resolve source metadata for ${n.full}: ${r.err === 'denied' ? 'pull access denied, repository does not exist or may require authorization: server message: insufficient_scope: authorization failed' : r.err === 'auth' ? 'no basic auth credentials' : 'not found'}`; break; }
      const im = loc || r.img, b = BASES[im.baseKey] || {}; if (n.tag === 'latest') warns.push(`aide : « ${m[1]} » suit la balise latest, qui change sans prévenir ; écris une version précise (line ${ins.ln})`);
      st = { base: { os: im.os, app: im.app, key: im.baseKey }, size: im.size, user: im.config.User, env: im.config.Env.slice(), wd: im.config.WorkingDir || '/', cmd: im.config.Cmd, ep: im.config.Entrypoint, hc: im.config.Healthcheck, expose: Object.keys(im.config.ExposedPorts || {}), labels: {}, layers: im.layers.slice(), files: Object.assign({}, im.files), ext: (im.ext || []).slice(), tools: im.tools.slice(), ver: im.ver, sh: im.sh };
      const have = D.pulled.includes(im.baseKey) || !!loc; steps.push({ t: `[internal] load metadata for ${n.full}`, d: have ? 0.4 : 1.3, meta: true }, { t: `${have ? 'CACHED ' : ''}[1/${count}] FROM ${n.full}@sha256:${hex(im.id, 64)}`, d: have ? 0 : Math.max(0.6, Math.round((b.size || 40) / 9) / 10) }); if (!have) D.pulled.push(im.baseKey); key = hex('from' + im.id, 16); continue;
    }
    if (!st) continue;
    if (BUILD_ONLY.includes(ins.kw)) {
      if (ins.kw === 'ENV' || ins.kw === 'ARG') { const kv = /=/.test(a) ? (a.match(/(\S+?)=("[^"]*"|\S*)/g) || []).map(x => x.replace(/="(.*)"$/, '=$1')) : [a.replace(/\s+/, '=')]; kv.forEach(x => { const k = x.split('=')[0]; if (/PASS|PASSE|SECRET|TOKEN|KEY/i.test(k)) warns.push(`SecretsUsedInArgOrEnv: Do not use ARG or ENV instructions for sensitive data (${ins.kw} "${k}") (line ${ins.ln})`); if (ins.kw === 'ENV') st.env = st.env.filter(y => y.split('=')[0] !== k).concat(x); }); }
      else if (ins.kw === 'CMD' || ins.kw === 'ENTRYPOINT') { const j = jsonForm(a); if (!j) warns.push(`JSONArgsRecommended: JSON arguments recommended for ${ins.kw} to prevent unintended behavior related to OS signals (line ${ins.ln})`); st[ins.kw === 'CMD' ? 'cmd' : 'ep'] = j || ['/bin/sh', '-c', a]; }
      else if (ins.kw === 'USER') st.user = a.trim(); else if (ins.kw === 'EXPOSE') a.split(/\s+/).forEach(p => { p = /\//.test(p) ? p : p + '/tcp'; if (!st.expose.includes(p)) st.expose.push(p); }); else if (ins.kw === 'LABEL') (a.match(/(\S+?)=("[^"]*"|\S*)/g) || []).forEach(p => { const k = p.indexOf('='); st.labels[p.slice(0, k)] = p.slice(k + 1).replace(/^"|"$/g, ''); });
      else if (ins.kw === 'HEALTHCHECK') { const [fl, rest] = flagsOf(a), m = rest.match(/^CMD\s+(.*)$/i); if (/^NONE$/i.test(rest)) st.hc = null; else if (!m) { failure = `dockerfile parse error on line ${ins.ln}: Unknown type "${rest.split(/\s+/)[0]}" in HEALTHCHECK (try CMD)`; break; } else { const j = jsonForm(m[1]); st.hc = { test: j ? ['CMD'].concat(j) : ['CMD-SHELL', m[1]], interval: parseDur(fl.interval) || 30, timeout: parseDur(fl.timeout) || 30, start: parseDur(fl['start-period']) || 0, retries: +fl.retries || 3 }; } }
      st.layers.push({ by: ins.kw + ' ' + a, size: 0, empty: true }); key = hex(key + ins.text, 16); continue;
    }
    const label = `[${++idx}/${count}] ${ins.kw} ${a}`;
    if (ins.kw === 'WORKDIR') { st.wd = norm(a.trim(), st.wd); push(label, 0.1, 0, 'WORKDIR ' + st.wd); continue; }
    if (ins.kw === 'COPY' || ins.kw === 'ADD') {
      const [fl, rest] = flagsOf(a), parts = jsonForm(rest) || rest.split(/\s+/); if (fl.from) { failure = '[simulateur] COPY --from sert aux images en plusieurs étapes : hors de ce cours'; break; }
      const dest = parts.pop(); if (!parts.length) { failure = `dockerfile parse error on line ${ins.ln}: ${ins.kw} requires at least two arguments, but only one was provided. Destination could not be determined`; break; }
      const dirDest = /\/$/.test(dest) || dest === '.' || parts.length > 1, D0 = norm(dest, st.wd); let size = 0, sig = '';
      for (const s0 of parts) {
        const s = s0.replace(/^\.?\//, '').replace(/\/$/, '') || '.', keep = p => { const rel = p.slice(ctx.length + 1); return !ignored(C.pats, rel.split('/')[0]) && !ignored(C.pats, rel) && !ignored(C.pats, base(rel)); };
        const re = s === '.' ? null : new RegExp('^' + ctx.replace(/[.+^${}()|[\]\\]/g, '\\$&') + '/' + s.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*') + '(/|$)'); const hits = Object.keys(fs).filter(p => !fs[p].dir && p.startsWith(ctx + '/') && keep(p) && (!re || re.test(p)));
        if (!hits.length && !(s !== '.' && fs[ctx + '/' + s] && fs[ctx + '/' + s].dir && keep(ctx + '/' + s))) { failure = notFound(s0, s0 + key); break; }
        const isDir = s === '.' || (fs[ctx + '/' + s] && fs[ctx + '/' + s].dir), root = s === '.' ? ctx : ctx + '/' + s;
        hits.forEach(p => { const to = isDir ? D0 + p.slice(root.length) : dirDest ? D0 + '/' + base(p) : D0; st.files[to.replace('//', '/')] = fs[p].c; size += fs[p].c.length / 1e6; sig += to + h32(fs[p].c); });
      }
      if (failure) { steps.push({ t: label, d: 0, err: true }); break; } push(label, 0.1, size, `${ins.kw} ${a} # buildkit`, sig); continue;
    }
    if (ins.kw === 'RUN') { let add = 0, d = 0.4; for (const c of a.split(/\s*(?:&&|;)\s*/)) { const r = run(c.trim()); if (r.err) { failure = `process "/bin/sh -c ${a}" did not complete successfully: exit code: ${r.err}`; steps.push({ t: label, d: 0.6, err: true, log: r.log }); break; } add += r.add; d += r.d; } if (failure) break; push(label, Math.round(d * 10) / 10, add, `RUN /bin/sh -c ${a} # buildkit`); }
  }
  const out = [], pad = (t, d) => ' => ' + (t.length > 64 ? t.slice(0, 61) + '...' : t.padEnd(64)) + ' ' + d.toFixed(1) + 's', wb = () => warns.length ? ['', ` ${warns.length} warning${warns.length > 1 ? 's' : ''} found (use docker --debug to expand):`].concat(warns.map(w => ' - ' + w)) : [];
  out.push(`[+] Building ${(total + 1.6).toFixed(1)}s (${steps.length + 3}/${steps.length + 3})${failure ? ' ERROR' : ' FINISHED'}${' '.repeat(26)}docker:default`, pad(`[internal] load build definition from ${base(dfPath)}`, 0), pad(`=> transferring dockerfile: ${src.length}B`, 0)); let shown = false;
  steps.forEach(s => { if (s.ctx && !shown) { shown = true; out.push(pad('[internal] load build context', 0.1), pad(`=> transferring context: ${dSize(C.size)}`, 0)); } out.push(pad((s.err ? 'ERROR ' : '') + s.t, s.d)); if (s.meta) out.push(pad('[internal] load .dockerignore', 0), pad(`=> transferring context: ${C.pats ? C.pats.join('\n').length + 1 : 2}B`, 0)); if (s.log) out.push('------', ` > ${s.t}:`, ...s.log.split('\n').map((x, i) => (0.31 + i * 0.07).toFixed(3) + ' ' + x), '------'); });
  if (failure) { ev(L, 'build-fail', { host }); return { err: out.concat(wb(), 'ERROR: failed to build: failed to solve: ' + failure).join('\n') }; }
  const id = hex('img' + key + JSON.stringify([st.files, st.env, st.cmd, st.hc, st.user]), 64); out.push(pad('exporting to image', 0.3), pad('=> exporting layers', 0.2), ` => => writing image sha256:${id.slice(0, 40)}...   0.0s`); opt.tags.forEach(t => out.push(pad('=> naming to ' + normRef(t).full, 0)));
  const keys = opt.tags.map(t => normRef(t).key); D.images.forEach(i => { if (i.id !== id) i.tags = i.tags.filter(x => !keys.includes(x)); }); let img = D.images.find(i => i.id === id);
  if (img) img.tags = [...new Set(img.tags.concat(keys))]; else { img = { id, tags: keys, size: st.size, created: L.clock, os: st.base.os, baseKey: st.base.key, layers: st.layers, files: st.files, ext: st.ext, tools: st.tools, sh: st.sh, app: st.base.app, ver: st.ver, built: true, warns, config: { User: st.user || '', Env: st.env, Cmd: st.cmd, Entrypoint: st.ep, WorkingDir: st.wd, ExposedPorts: Object.fromEntries(st.expose.map(p => [p, {}])), Healthcheck: st.hc, Labels: st.labels } }; D.images.push(img); }
  ev(L, 'build', { host, id, tags: keys, hits: steps.filter(s => s.hit).length }); return { out: out.concat(wb()).join('\n'), image: img };
}
Object.assign(CT, { parseDockerfile, dockerBuild, buildContext, ignored, parseDur, NGX });
const ADJ = ['admiring', 'brave', 'clever', 'eager', 'festive', 'gallant', 'jolly', 'keen', 'loving', 'nifty', 'quirky', 'serene', 'vibrant', 'zealous'];
const SCI = ['hopper', 'lovelace', 'turing', 'curie', 'noether', 'pasteur', 'lamarr', 'germain', 'meitner', 'hypatia', 'tesla', 'babbage'];
function newEngine(kind) {
  return {
    kind, seq: 0, images: [], containers: [], volumes: [], cache: [], pulled: [], auth: {},
    networks: [
      { name: 'bridge', driver: 'bridge', id: hex(kind + 'bridge', 64), subnet: '172.17.0.0/16', gw: '172.17.0.1', builtin: true },
      { name: 'host', driver: 'host', id: hex(kind + 'host', 64), builtin: true },
      { name: 'none', driver: 'null', id: hex(kind + 'none', 64), builtin: true },
    ],
  };
}

function findImage(D, ref) {
  ref = String(ref || ''); if (!ref) return null;
  if (/^(sha256:)?[0-9a-f]{4,64}$/.test(ref)) { const h = ref.replace(/^sha256:/, ''); const i = D.images.find(x => x.id.startsWith(h)); if (i) return i; }
  const n = normRef(ref); const k = ALIAS[n.key] && D.images.some(i => i.tags.includes(ALIAS[n.key])) ? ALIAS[n.key] : n.key;
  return D.images.find(i => i.tags.includes(k)) || null;
}
function pullInto(L, D, ref) { // renvoie { img, out } ou { err }
  const n = normRef(ref), r = remoteLookup(L, ref, D);
  if (r.err) {
    if (r.err === 'auth') return { err: `Error response from daemon: Head "https://${X.REG}/v2/${n.repo.split('/').slice(1).join('/')}/manifests/${n.tag}": no basic auth credentials` };
    if (r.err === 'no such host') return { err: `Error response from daemon: Get "https://${n.repo.split('/')[0]}/v2/": dial tcp: lookup ${n.repo.split('/')[0]} on 10.10.20.53:53: no such host` };
    if (n.remote) return { err: `Error response from daemon: manifest for ${n.repo}:${n.tag} not found: manifest unknown: manifest unknown` };
    return { err: `Error response from daemon: pull access denied for ${n.repo}, repository does not exist or may require 'docker login': denied: requested access to the resource is denied` };
  }
  const have = D.images.find(i => i.id === r.img.id);
  if (have) { have.tags = Array.from(new Set(have.tags.concat(r.img.tags))); return { img: have, out: '', cached: true }; }
  r.img.created = r.img.created || L.clock - 86400 * 9; D.images.push(r.img);
  if (BASES[r.img.baseKey] && r.img.tags.includes(r.img.baseKey) && !D.pulled.includes(r.img.baseKey)) D.pulled.push(r.img.baseKey);
  const layers = Math.max(2, Math.min(7, Math.round(r.img.size / 40)));
  const ids = []; for (let i = 0; i < layers; i++) ids.push(hex(ref + 'layer' + i, 12));
  const out = `${n.tag}: Pulling from ${n.remote ? n.repo : (n.repo.includes('/') ? n.repo : 'library/' + n.repo)}\n` + ids.map(x => x + ': Pull complete').join('\n') + `\nDigest: sha256:${r.digest}\nStatus: Downloaded newer image for ${n.remote ? n.repo + ':' + n.tag : n.key}\n${n.full}`;
  return { img: r.img, out };
}
CT.pullInto = pullInto; CT.findImage = findImage; CT.remoteLookup = remoteLookup;

function envOf(img, c) { // environnement effectif : image puis --env-file puis -e
  const e = {};
  (img.config.Env || []).forEach(x => { const k = x.indexOf('='); e[x.slice(0, k)] = x.slice(k + 1); });
  (c.env || []).forEach(x => { const k = x.indexOf('='); if (k > 0) e[x.slice(0, k)] = x.slice(k + 1); });
  return e;
}
function mountAt(c, p) { return (c.mounts || []).find(m => p === m.dst || p.startsWith(m.dst + '/')); }
function baseImage(L, key) {
  const b = BASES[key]; return { id: hex('base' + key, 64), tags: [key], size: b.size, created: L.clock - 86400 * 9, os: b.os, baseKey: key, layers: [{ by: '/bin/sh -c #(nop) ADD file:' + hex(key + 'rootfs', 40) + ' in / ', size: b.size, base: true }], files: Object.assign({}, b.files), ext: [], tools: b.tools.slice(), sh: b.sh, app: b.app || null, ver: null,
    config: { User: b.user, Env: ['PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'], Cmd: b.cmd, Entrypoint: b.ep, WorkingDir: b.wd || '/', ExposedPorts: Object.fromEntries((b.expose || []).map(p => [p, {}])), Healthcheck: null, Labels: {} } };
}
// l'application des inscriptions, livrée par Ondalis dans le registre d'Aurora
const APP_REPO = X.REG + '/stages/inscriptions';
function appImage(L, tag) { const i = baseImage(L, 'php:8.4-apache'); return Object.assign(i, { id: hex('inscr' + tag, 64), tags: [APP_REPO + ':' + tag], size: 508.6, created: L.t0 - 86400 * { '1.0': 21, '1.1': 6, '1.2': 1 }[tag], ext: ['pdo_mysql'], app: 'inscr', ver: tag, built: true, layers: i.layers.concat([{ by: 'RUN /bin/sh -c docker-php-ext-install pdo_mysql # buildkit', size: 1.4 }, { by: 'COPY src/ /var/www/html/ # buildkit', size: 0.2 }]), files: { '/var/www/html/index.php': '<?php // Inscriptions aux stages, version ' + tag + ' (Ondalis)\n' } }); }
CT.seedRegistry = L => { L.registry[APP_REPO] = Object.fromEntries(['1.0', '1.1', '1.2'].map(t => [t, { img: appImage(L, t), digest: hex('digest' + t, 64) }])); };
function remoteLookup(L, ref, D) {
  const n = normRef(ref); if (n.remote) { if (n.repo.split('/')[0] !== X.REG) return { err: 'no such host' }; if (!D.auth[X.REG]) return { err: 'auth' }; const r = L.registry[n.repo], e = r && r[n.tag]; return e ? { img: clone(e.img), digest: e.digest } : { err: 'manifest unknown' }; }
  const b = baseInfo(ref); if (!b) return { err: 'denied' }; const img = baseImage(L, b.key); img.tags = [...new Set([n.key, b.key])]; return { img, digest: hex('digest' + b.key, 64) };
}
// ---------------------------------------------------------------- fichiers vus dans un conteneur : montages, puis couche du conteneur, puis image
function ctrRead(L, host, c, p) {
  const D = L.docker[host], img = D.images.find(i => i.id === c.imageId), m = mountAt(c, p); if (m) { const rel = p.slice(m.dst.length); if (m.type === 'bind') return fsRead(L, host, m.src + rel); if (m.type === 'secret') return m.content; const v = D.volumes.find(x => x.name === m.src); return v && v.files && v.files[rel] != null ? v.files[rel] : null; }
  if (c.fs && p in c.fs) return c.fs[p]; if (img && img.files[p] != null) return img.files[p]; if (p === '/etc/os-release') { const o = c.os || ''; return /alpine/.test(o) ? 'NAME="Alpine Linux"\nID=alpine\nVERSION_ID=' + o.split(' ')[1] + '\nPRETTY_NAME="Alpine Linux v3.23"\n' : /ubuntu/.test(o) ? 'PRETTY_NAME="Ubuntu 24.04.4 LTS"\nNAME="Ubuntu"\nID=ubuntu\n' : 'PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nID=debian\n'; }
  return p === '/etc/hostname' ? c.id.slice(0, 12) + '\n' : null;
}
function ctrWrite(L, host, c, p, t, append) { const D = L.docker[host], m = mountAt(c, p), old = append ? ctrRead(L, host, c, p) || '' : ''; if (m) { if (m.ro) return 'Read-only file system'; const rel = p.slice(m.dst.length); if (m.type === 'bind') { fsWrite(L, host, m.src + rel, old + t); return null; } const v = D.volumes.find(x => x.name === m.src); v.files = v.files || {}; v.files[rel] = old + t; return null; } if (c.readOnly) return 'Read-only file system'; c.fs = c.fs || {}; c.fs[p] = t === null ? null : old + t; return null; }
function ctrList(L, host, c, dir) { const D = L.docker[host], img = D.images.find(i => i.id === c.imageId), m = mountAt(c, dir), set = new Set(), from = (o, pre) => Object.keys(o || {}).forEach(k => { if (k.startsWith(pre) && o[k] != null) set.add(k.slice(pre.length).split('/')[0]); }), P = dir === '/' ? '/' : dir + '/'; if (m) { const rel = dir.slice(m.dst.length); if (m.type === 'bind') return fsList(L, host, m.src + rel); const v = D.volumes.find(x => x.name === m.src); from(v && v.files, rel + '/'); if (v && v.db) ['aria_log_control', 'ib_logfile0', 'ibdata1', 'mysql', v.db.name].forEach(x => set.add(x)); return [...set].sort(); } from(img.files, P); from(c.fs, P); Object.keys(c.fs || {}).forEach(k => { if (c.fs[k] === null && k.startsWith(P)) set.delete(k.slice(P.length)); }); if (dir === '/') 'bin dev etc home lib media mnt opt proc root run sbin srv sys tmp usr var'.split(' ').forEach(x => set.add(x)); return [...set].sort(); }

// ---------------------------------------------------------------- comportement au démarrage : état, code de sortie, journaux
const stamp = L => new Date(L.clock * 1000).toISOString().slice(0, 19), HELLO = '\nHello from Docker!\nThis message shows that your installation appears to be working correctly.\n\nTo generate this message, Docker took the following steps:\n 1. The Docker client contacted the Docker daemon.\n 2. The Docker daemon pulled the "hello-world" image from the Docker Hub.\n    (amd64)\n 3. The Docker daemon created a new container from that image which runs the\n    executable that produces the output you are currently reading.\n 4. The Docker daemon streamed that output to the Docker client, which sent it\n    to your terminal.\n\nTo try something more ambitious, you can run an Ubuntu container with:\n $ docker run -it ubuntu bash\n\nShare images, automate workflows, and more with a free Docker ID:\n https://hub.docker.com/\n\nFor more examples and ideas, visit:\n https://docs.docker.com/get-started/\n';
function evalContainer(L, host, D, c) {
  const img = D.images.find(i => i.id === c.imageId), env = envOf(img, c), app = img.app, T = stamp(L); c.os = img.os; c.exp = Object.keys(img.config.ExposedPorts || {}); c.state = 'running'; c.exitCode = 0; c.started = L.clock; c.logs = c.logs || []; c.fs = c.fs || {};
  const done = (code, l) => { c.state = 'exited'; c.exitCode = code; c.logs.push(...l); c.finished = L.clock; };
  if (c.cmd && c.cmd.length || !app) { const w = (c.cmd && c.cmd.length ? c.cmd : img.config.Cmd).join(' '); if (/^(\/bin\/)?(sh|bash|ash)$/.test(w)) return c.tty ? undefined : done(0, []); if (/^sleep\b|^tail -f/.test(w)) return undefined; const r = X.inCtr ? X.inCtr(L, host, c, w.split(' ')) : { out: '', code: 0 }; return done(r.code, r.out ? r.out.split('\n') : []); }
  if (app === 'hello') return done(0, HELLO.split('\n').slice(0, -1));
  if (app === 'nginx') { c.logs.push('/docker-entrypoint.sh: /docker-entrypoint.d/ is not empty, will attempt to perform configuration', '/docker-entrypoint.sh: Launching /docker-entrypoint.d/10-listen-on-ipv6-by-default.sh', '/docker-entrypoint.sh: Configuration complete; ready for start up', `${T.replace(/-/g, '/').replace('T', ' ')} [notice] 1#1: nginx/1.30.0`, `${T.replace(/-/g, '/').replace('T', ' ')} [notice] 1#1: start worker processes`); return undefined; }
  if (app === 'mariadb') {
    const nt = s => `${T.replace('T', ' ')}+00:00 ${s}`; let m = c.mounts.find(x => x.dst === '/var/lib/mysql'); if (!m) { m = { type: 'volume', src: hex(c.id + 'anon', 64), dst: '/var/lib/mysql', anon: true }; c.mounts.push(m); D.volumes.push({ name: m.src, driver: 'local', created: L.clock, labels: {}, anon: true }); } const v = m.type === 'volume' ? D.volumes.find(x => x.name === m.src) : (c.bindDb = c.bindDb || {});
    c.logs.push(nt('[Note] [Entrypoint]: Entrypoint script for MariaDB Server 1:11.8.6+maria~ubu2404 started.')); if (!v.db) { if (!env.MARIADB_ROOT_PASSWORD && !env.MARIADB_RANDOM_ROOT_PASSWORD && !env.MARIADB_ALLOW_EMPTY_ROOT_PASSWORD && !env.MYSQL_ROOT_PASSWORD) return done(1, [nt('[ERROR] [Entrypoint]: Database is uninitialized and password option is not specified'), '\tYou need to specify one of MARIADB_ROOT_PASSWORD, MARIADB_ROOT_PASSWORD_HASH, MARIADB_ALLOW_EMPTY_ROOT_PASSWORD and MARIADB_RANDOM_ROOT_PASSWORD']); v.db = { name: env.MARIADB_DATABASE || '', user: env.MARIADB_USER || '', pass: env.MARIADB_PASSWORD || '', root: env.MARIADB_ROOT_PASSWORD || '', rows: [] }; c.logs.push(nt('[Note] [Entrypoint]: Initializing database files')); if (v.db.name) c.logs.push(nt(`[Note] [Entrypoint]: Creating database ${v.db.name}`)); if (v.db.user) c.logs.push(nt(`[Note] [Entrypoint]: Creating user ${v.db.user}`)); c.logs.push(nt('[Note] [Entrypoint]: MariaDB init process done. Ready for start up.')); }
    c.logs.push(`${T.replace('T', ' ')} 0 [Note] mariadbd: ready for connections.`, "Version: '11.8.6-MariaDB-ubu2404'  socket: '/run/mysqld/mysqld.sock'  port: 3306  mariadb.org binary distribution"); return undefined;
  }
  if (app === 'inscr' || app === 'php') c.logs.push("AH00558: apache2: Could not reliably determine the server's fully qualified domain name, using 172.18.0.3. Set the 'ServerName' directive globally to suppress this message", `[${T.replace('T', ' ')}] [mpm_prefork:notice] [pid 1:tid 1] AH00163: Apache/2.4.66 (Debian) PHP/8.4.16 configured -- resuming normal operations`); return undefined;
}
const peerOf = (D, c, h) => D.containers.find(x => x !== c && x.state === 'running' && Object.keys(x.nets || {}).some(n => n !== 'bridge' && c.nets && c.nets[n] && (x.name === h || (x.aliases || []).includes(h) || (x.nets[n].aliases || []).includes(h))));
const dbOf = (D, c) => { const m = c.mounts.find(x => x.dst === '/var/lib/mysql'); return m && m.type === 'volume' ? (D.volumes.find(v => v.name === m.src) || {}).db : c.bindDb && c.bindDb.db; };
// l'application joint-elle sa base ? (nom, réseau, compte, mot de passe) : mêmes messages que PDO
function dbCheck(L, host, D, c) {
  const e = envOf(D.images.find(i => i.id === c.imageId), c), h = e.BDD_HOTE; if (!h) return { err: 'SQLSTATE[HY000] [2002] No such file or directory', aide: 'BDD_HOTE est vide' }; if (h === 'localhost' || h === '127.0.0.1') return { err: 'SQLSTATE[HY000] [2002] Connection refused', aide: 'localhost, vu du conteneur, c\'est le conteneur lui-même' }; const p = peerOf(D, c, h); if (!p) return { err: `SQLSTATE[HY000] [2002] php_network_getaddresses: getaddrinfo for ${h} failed: Name or service not known`, aide: 'nom inconnu sur ce réseau' };
  const pi = D.images.find(i => i.id === p.imageId); if (pi.app !== 'mariadb') return { err: 'SQLSTATE[HY000] [2002] Connection refused' }; const db = dbOf(D, p); if (!db || e.BDD_UTILISATEUR !== db.user && e.BDD_UTILISATEUR !== 'root' || (e.BDD_MOT_DE_PASSE || '') !== (e.BDD_UTILISATEUR === 'root' ? db.root : db.pass)) return { err: `SQLSTATE[HY000] [1045] Access denied for user '${e.BDD_UTILISATEUR || ''}'@'${Object.values(c.nets)[0].ip}' (using password: ${e.BDD_MOT_DE_PASSE ? 'YES' : 'NO'})`, aide: 'compte ou mot de passe refusé' }; if (e.BDD_NOM !== db.name) return { err: `SQLSTATE[HY000] [1049] Unknown database '${e.BDD_NOM || ''}'` }; return { db };
}
const STAGES = ['football', 'escalade', 'danse'], htm = s => String(s).replace(/[&<>"]/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[x]);
function appHttp(L, host, D, c, img, path, req) {
  const S = { server: 'Apache/2.4.66 (Debian)', type: 'text/html; charset=UTF-8' }, v = img.ver, log = (code, m) => { c.logs.push(`172.18.0.1 - - [${new Date(L.clock * 1000).toUTCString().slice(5, 25).replace(/ /g, '/').replace('/', '/')} +0000] "${m} ${path} HTTP/1.1" ${code} 412 "-" "curl/8.14.1"`); if (c.logs.length > 80) c.logs.splice(4, 20); }, page = (code, b) => Object.assign({ code, body: `<!doctype html>\n<html lang="fr">\n<head><meta charset="utf-8"><title>Stages Aurora</title></head>\n<body>\n${b}\n<footer>version ${v}</footer>\n</body>\n</html>` }, S);
  if (path !== '/' && path !== '/index.php') { log(404, 'GET'); return Object.assign({ code: 404, body: '<!DOCTYPE HTML PUBLIC "-//IETF//DTD HTML 2.0//EN">\n<html><head>\n<title>404 Not Found</title>\n</head><body>\n<h1>Not Found</h1>\n<p>The requested URL was not found on this server.</p>\n</body></html>' }, S); }
  const r = dbCheck(L, host, D, c), bad = e => { c.logs.push(`[php:error] PHP Fatal error:  Uncaught PDOException: ${e} in /var/www/html/index.php:12`); log(500, req && req.data ? 'POST' : 'GET'); return page(500, '  <h1>Service momentanément indisponible</h1>\n  <p>La base des inscriptions ne répond pas comme prévu.</p>'); };
  if (r.err) return bad(r.err); if (v === '1.2') return bad("SQLSTATE[42S22]: Column not found: 1054 Unknown column 'taille_maillot' in 'SELECT'");
  if (req && req.data) { const q = Object.fromEntries(String(req.data).split('&').map(x => x.split('=').map(y => { try { return decodeURIComponent(y.replace(/\+/g, ' ')); } catch (e) { return y; } }))); if (!q.prenom || !STAGES.includes(q.stage)) { log(422, 'POST'); return page(422, `  <p>Il faut un prenom et un stage (${STAGES.join(', ')}).</p>`); } r.db.rows.push({ p: q.prenom, s: q.stage }); log(201, 'POST'); ev(L, 'inscription', { host, prenom: q.prenom }); return page(201, `  <h1>Inscription enregistrée</h1>\n  <p>${htm(q.prenom)}, stage de ${htm(q.stage)}.</p>`); }
  log(200, 'GET'); return page(200, `  <h1>Inscriptions aux stages de printemps</h1>\n  <p>Inscrits : ${r.db.rows.length}</p>\n  <ul>\n${r.db.rows.slice(-8).map(x => `    <li>${htm(x.p)}, ${htm(x.s)}</li>`).join('\n') || '    <li>Personne pour l\'instant.</li>'}\n  </ul>${v === '1.0' ? '' : '\n  <p>Stage complet ? Laisse ton prénom sur la liste d\'attente.</p>'}`);
}
// réponse web d'un conteneur sur son port interne (null : personne n'écoute)
function httpIn(L, host, D, c, img, port, path, req) {
  if (!c || c.state !== 'running') return null; img = img || D.images.find(i => i.id === c.imageId); if (c.cmd && c.cmd.length || port !== 80) return null; if (img.app === 'inscr') return appHttp(L, host, D, c, img, path, req);
  const root = { nginx: NGX, httpd: HTD, php: '/var/www/html' }[img.app]; if (!root) return null; const srv = { nginx: 'nginx/1.30.0', httpd: 'Apache/2.4.66 (Unix)', php: 'Apache/2.4.66 (Debian)' }[img.app], p = root + (path === '/' ? '/index.html' : path), t = ctrRead(L, host, c, p);
  c.logs.push(`172.17.0.1 - - [${stamp(L).replace('T', ':')} +0000] "GET ${path} HTTP/1.1" ${t == null ? path === '/' ? 403 : 404 : 200} ${t == null ? 153 : t.length} "-" "curl/8.14.1" "-"`); if (c.logs.length > 80) c.logs.splice(4, 20);
  if (t == null) { const x = path === '/' ? '403 Forbidden' : '404 Not Found'; return { code: +x.slice(0, 3), body: `<html>\r\n<head><title>${x}</title></head>\r\n<body>\r\n<center><h1>${x}</h1></center>\r\n<hr><center>${srv}</center>\r\n</body>\r\n</html>`, server: srv, type: 'text/html' }; } return { code: 200, body: t.trimEnd(), server: srv, type: /\.css$/.test(p) ? 'text/css' : 'text/html' };
}
function probe(L, host, D, c, img, test) {
  const cmd = test[0] === 'CMD-SHELL' ? test[1] : test.slice(1).join(' '), first = cmd.trim().split(/\s+/)[0]; if (!img.tools.includes(first)) return { code: test[0] === 'CMD-SHELL' ? 127 : -1, out: test[0] === 'CMD-SHELL' ? `/bin/sh: ${first}: not found` : `OCI runtime exec failed: exec failed: unable to start container process: exec: "${first}": executable file not found in $PATH: unknown` };
  if (first === 'healthcheck.sh') return img.app === 'mariadb' ? { code: 0, out: '' } : { code: 1, out: '' }; const m = cmd.match(/https?:\/\/[^/:\s]+(?::(\d+))?(\/\S*)?/); if (m) { const r = httpIn(L, host, D, c, img, +(m[1] || 80), m[2] || '/'); return r && r.code < 400 ? { code: 0, out: '' } : { code: 1, out: r ? `HTTP ${r.code}` : 'Connection refused' }; } return { code: 0, out: '' };
}
Object.assign(CT, { envOf, evalContainer, httpIn, dbCheck, dbOf, ctrRead, ctrWrite, ctrList, peerOf, appImage, APP_REPO, health });
// État de santé (HEALTHCHECK de l'image ou --health-cmd / healthcheck Compose)
function health(L, host, D, c, steady) {
  const img = D.images.find(i => i.id === c.imageId);
  const hc = c.hc === null ? null : (c.hc || (img && img.config.Healthcheck));
  if (!hc || c.state !== 'running') return null;
  const since = L.clock - (c.started || 0), wait = (hc.start || 0) + (hc.interval || 30);
  const r = probe(L, host, D, c, img, hc.test);
  if (!steady && since < wait) return { status: 'starting', log: r.out, code: null };
  return { status: r.code === 0 ? 'healthy' : 'unhealthy', log: r.out, code: r.code, streak: r.code === 0 ? 0 : (hc.retries || 3) };
}
function nextIp(D, net) {
  const used = D.containers.filter(c => c.nets && c.nets[net.name]).map(c => c.nets[net.name].ip);
  const pre = net.subnet.split('.').slice(0, 3).join('.');
  for (let i = 2; i < 250; i++) if (!used.includes(pre + '.' + i)) return pre + '.' + i;
  return pre + '.250';
}
function connect(D, c, netName, aliases) {
  const net = D.networks.find(n => n.name === netName); if (!net || net.driver === 'host' || net.driver === 'null') { c.nets = c.nets || {}; if (net) c.nets[netName] = { ip: '' }; return; }
  c.nets = c.nets || {}; c.nets[netName] = { ip: nextIp(D, net), aliases: aliases || [] };
  c.ip = c.ip || c.nets[netName].ip;
}
function newNetwork(D, name, opt = {}) {
  const n = D.networks.filter(x => x.subnet && !x.builtin).length + 18;
  const net = { name, driver: opt.driver || 'bridge', id: hex(D.kind + 'net' + name + D.seq++, 64), subnet: opt.subnet || ('172.' + n + '.0.0/16'), gw: '172.' + n + '.0.1', internal: !!opt.internal, labels: opt.labels || {}, created: opt.at || 0 };
  D.networks.push(net); return net;
}
function hostPortsInUse(D) { const u = []; D.containers.filter(c => c.state === 'running').forEach(c => (c.ports || []).forEach(p => u.push(p.host))); return u; }
// Création + démarrage d'un conteneur à partir d'une spécification déjà analysée par le terminal
function runContainer(L, host, D, spec) {
  const img = findImage(D, spec.image);
  const id = hex(D.kind + 'ctr' + (spec.name || '') + D.seq++ + L.clock, 64);
  const name = spec.name || (ADJ[h32(id) % ADJ.length] + '_' + SCI[h32(id + 'b') % SCI.length]);
  if (D.containers.some(c => c.name === name)) {
    const o = D.containers.find(c => c.name === name);
    return { err: `docker: Error response from daemon: Conflict. The container name "/${name}" is already in use by container "${o.id}". You have to remove (or rename) that container to be able to reuse that name.\n\nRun 'docker run --help' for more information` };
  }
  const c = { id, name, image: spec.image, imageId: img.id, created: L.clock, cmd: spec.cmd || [], env: spec.env || [], mounts: spec.mounts || [], ports: [], restart: spec.restart || 'no',
    user: spec.user || '', readOnly: !!spec.readOnly, memory: spec.memory || 0, cpus: spec.cpus || 0, tty: !!spec.tty, rm: !!spec.rm, labels: spec.labels || {}, compose: spec.compose || null, aliases: spec.aliases || [], hc: spec.hc, capDrop: spec.capDrop || [], secOpt: spec.secOpt || [] };
  for (const m of c.mounts) {
    if (m.type === 'volume' && !D.volumes.some(v => v.name === m.src)) D.volumes.push({ name: m.src, driver: 'local', created: L.clock, labels: spec.compose ? { 'com.docker.compose.project': spec.compose.project, 'com.docker.compose.volume': m.vname || m.src } : {}, anon: !!m.anon });
    if (m.type === 'bind' && !fsGet(L, host, m.src)) { if (m.strict) return { err: `docker: Error response from daemon: invalid mount config for type "bind": bind source path does not exist: ${m.src}\n\nRun 'docker run --help' for more information` }; H(L, host).fs[m.src] = { dir: true }; }
  }
  const inUse = hostPortsInUse(D);
  for (const p of spec.ports || []) {
    let hp = p.host; if (!hp) { hp = 32768; while (inUse.includes(hp)) hp++; }
    
    if (inUse.includes(hp)) return { err: `docker: Error response from daemon: failed to set up container networking: driver failed programming external connectivity on endpoint ${name} (${hex(name + 'ep', 64)}): Bind for ${p.ip || '0.0.0.0'}:${hp} failed: port is already allocated\n\nRun 'docker run --help' for more information`, created: c };
    c.ports.push({ ip: p.ip || '0.0.0.0', host: hp, cont: p.cont, proto: p.proto || 'tcp' }); inUse.push(hp);
  }
  D.containers.push(c);
  const nets = spec.networks && spec.networks.length ? spec.networks : [spec.network || 'bridge'];
  for (const n of nets) { const nn = typeof n === 'string' ? n : n.name; if (!D.networks.some(x => x.name === nn)) { D.containers.pop(); return { err: `docker: Error response from daemon: failed to set up container networking: network ${nn} not found\n\nRun 'docker run --help' for more information` }; } connect(D, c, nn, [name].concat(typeof n === 'string' ? [] : n.aliases || [])); }
  evalContainer(L, host, D, c);
  if (c.state === 'exited' && c.rm) D.containers = D.containers.filter(x => x !== c);
  ev(L, 'run', { host, name, image: spec.image });
  return { c };
}
Object.assign(CT, { runContainer, newNetwork, connect, newEngine, baseImage });

// =====================================================================================  Docker Compose (spécification Compose, moteur v2)
const C_TOP = ['services', 'networks', 'volumes', 'secrets', 'configs', 'name', 'version', 'include'];
const C_SVC = ['image', 'build', 'command', 'entrypoint', 'environment', 'env_file', 'ports', 'expose', 'volumes', 'networks', 'depends_on', 'healthcheck', 'restart', 'secrets', 'configs', 'user', 'read_only', 'deploy', 'container_name', 'labels', 'logging', 'cap_drop', 'cap_add', 'security_opt', 'tmpfs', 'working_dir', 'profiles', 'init', 'stop_grace_period', 'mem_limit', 'cpus', 'pull_policy', 'extra_hosts', 'hostname', 'develop', 'stop_signal', 'ulimits', 'shm_size'];
const C_HC = ['test', 'interval', 'timeout', 'retries', 'start_period', 'start_interval', 'disable'];
function interpolate(txt, vars, warn) {
  return txt.replace(/\$\$|\$\{([A-Za-z_][A-Za-z0-9_]*)(?::?-([^}]*))?(?::?\?([^}]*))?\}|\$([A-Za-z_][A-Za-z0-9_]*)/g, (m, a, def, req, b) => {
    if (m === '$$') return '$';
    const k = a || b;
    if (vars[k] != null && vars[k] !== '') return vars[k];
    if (def !== undefined) return def;
    if (req !== undefined) throw new Error(`required variable ${k} is missing a value: ${req}`);
    warn.push(`WARN[0000] The "${k}" variable is not set. Defaulting to a blank string.`);
    return '';
  });
}
function parseEnvFile(t) { const o = {}; String(t || '').split('\n').forEach(l => { l = l.trim(); if (!l || l[0] === '#') return; const k = l.indexOf('='); if (k > 0) o[l.slice(0, k).trim()] = l.slice(k + 1).trim().replace(/^["']|["']$/g, ''); }); return o; }
CT.parseEnvFile = parseEnvFile;
function composeFile(L, host, dir, file) {
  if (file) { const p = norm(file, dir); return fsRead(L, host, p) == null ? { err: `open ${p}: no such file or directory` } : { path: p }; }
  for (const f of ['compose.yaml', 'compose.yml', 'docker-compose.yml', 'docker-compose.yaml']) if (fsRead(L, host, dir + '/' + f) != null) return { path: dir + '/' + f };
  return { err: 'no configuration file provided: not found' };
}
function composeLoad(L, host, dir, file) {
  const f = composeFile(L, host, dir, file); if (f.err) return f;
  const pdir = parent(f.path), warn = [];
  const vars = parseEnvFile(fsRead(L, host, pdir + '/.env'));
  let docs;
  try { docs = yamlParseAll(interpolate(fsRead(L, host, f.path), vars, warn)); } catch (e) { return { err: e.yaml ? e.message : 'invalid interpolation format: ' + e.message, warn }; }
  const m = docs[0];
  const where = `validating ${f.path}: `;
  if (!isObj(m)) return { err: `${where}(root) must be a mapping`, warn };
  for (const k of Object.keys(m)) if (!C_TOP.includes(k) && !/^x-/.test(k)) return { err: `${where}(root) additional properties '${k}' not allowed`, warn };
  if (m.version !== undefined) warn.push(`WARN[0000] ${f.path}: the attribute \`version\` is obsolete, it will be ignored, please remove it to avoid potential confusion`);
  if (!isObj(m.services)) return { err: m.services === undefined ? 'no service selected' : `${where}services must be a mapping`, warn };
  const proj = (m.name || base(pdir)).toLowerCase().replace(/[^a-z0-9_-]/g, '');
  const svcs = {};
  for (const [name, s] of Object.entries(m.services)) {
    if (!isObj(s)) return { err: `${where}services.${name} must be a mapping`, warn };
    for (const k of Object.keys(s)) if (!C_SVC.includes(k) && !/^x-/.test(k)) return { err: `${where}services.${name} additional properties '${k}' not allowed`, warn };
    if (s.image && /:$|^:|\s/.test(s.image)) return { err: `unable to get image '${s.image}': Error response from daemon: invalid reference format`, warn };
    if (!s.image && !s.build) return { err: `service "${name}" has neither an image nor a build context specified: invalid compose project`, warn };
    const env = {};
    for (const ef of [].concat(s.env_file || [])) { const p = norm(typeof ef === 'string' ? ef : ef.path, pdir), t = fsRead(L, host, p); if (t == null) return { err: `env file ${p} not found: stat ${p}: no such file or directory`, warn }; Object.assign(env, parseEnvFile(t)); }
    if (Array.isArray(s.environment)) s.environment.forEach(x => { const k = String(x).indexOf('='); if (k > 0) env[String(x).slice(0, k)] = String(x).slice(k + 1); });
    else if (isObj(s.environment)) Object.entries(s.environment).forEach(([k, v]) => { env[k] = v == null ? '' : String(v); });
    else if (s.environment != null) return { err: `${where}services.${name}.environment must be a mapping`, warn };
    const ports = [];
    for (const p of [].concat(s.ports || [])) {
      if (isObj(p)) { ports.push({ ip: p.host_ip, host: +p.published || 0, cont: +p.target, proto: p.protocol || 'tcp' }); continue; }
      const ps = String(p).split('/')[0].split(':');
      if (ps.length === 1) ports.push({ host: 0, cont: +ps[0] }); else if (ps.length === 2) ports.push({ host: +ps[0], cont: +ps[1] }); else ports.push({ ip: ps[0], host: +ps[1], cont: +ps[2] });
    }
    const vols = [];
    for (const v of [].concat(s.volumes || [])) {
      if (isObj(v)) { vols.push({ type: v.type || 'volume', src: v.source, dst: v.target, ro: !!v.read_only }); continue; }
      const ps = String(v).split(':'); const src = ps.length > 1 ? ps[0] : null, dst = ps.length > 1 ? ps[1] : ps[0], ro = ps[2] === 'ro';
      vols.push({ type: !src ? 'volume' : /^[./~]/.test(src) ? 'bind' : 'volume', src, dst, ro, anon: !src });
    }
    for (const v of vols) if (v.type === 'volume' && v.src && !(isObj(m.volumes) && v.src in m.volumes)) return { err: `service "${name}" refers to undefined volume ${v.src}: invalid compose project`, warn };
    const nets = Array.isArray(s.networks) ? s.networks : isObj(s.networks) ? Object.keys(s.networks) : [];
    for (const n of nets) if (n !== 'default' && !(isObj(m.networks) && n in m.networks)) return { err: `service "${name}" refers to undefined network ${n}: invalid compose project`, warn };
    const deps = {};
    if (Array.isArray(s.depends_on)) s.depends_on.forEach(d => { deps[d] = { condition: 'service_started' }; });
    else if (isObj(s.depends_on)) Object.entries(s.depends_on).forEach(([d, o]) => { deps[d] = { condition: (o && o.condition) || 'service_started' }; });
    for (const d of Object.keys(deps)) {
      if (!m.services[d]) return { err: `service "${name}" depends on undefined service "${d}": invalid compose project`, warn };
      if (!['service_started', 'service_healthy', 'service_completed_successfully'].includes(deps[d].condition)) return { err: `${where}services.${name}.depends_on.${d}.condition must be one of the following: "service_started", "service_healthy", "service_completed_successfully"`, warn };
    }
    const secrets = [];
    for (const sc of [].concat(s.secrets || [])) {
      const sn = isObj(sc) ? sc.source : sc;
      if (!(isObj(m.secrets) && m.secrets[sn])) return { err: `service "${name}" refers to undefined secret ${sn}: invalid compose project`, warn };
      const def = m.secrets[sn]; const p = def.file ? norm(def.file, pdir) : null;
      const content = p ? fsRead(L, host, p) : (def.environment ? vars[def.environment] : null);
      if (p && content == null) return { err: `secret file ${p} not found: stat ${p}: no such file or directory`, warn };
      secrets.push({ name: sn, target: isObj(sc) && sc.target ? sc.target : '/run/secrets/' + sn, content: content || '' });
    }
    let hc;
    if (isObj(s.healthcheck)) {
      for (const k of Object.keys(s.healthcheck)) if (!C_HC.includes(k)) return { err: `${where}services.${name}.healthcheck additional properties '${k}' not allowed`, warn };
      if (s.healthcheck.disable) hc = null;
      else {
        let t = s.healthcheck.test;
        if (typeof t === 'string') t = ['CMD-SHELL', t];
        if (!Array.isArray(t) || !['CMD', 'CMD-SHELL', 'NONE'].includes(t[0])) return { err: `${where}services.${name}.healthcheck.test must start either by "CMD", "CMD-SHELL" or "NONE"`, warn };
        hc = t[0] === 'NONE' ? null : { test: t.map(String), interval: parseDur(s.healthcheck.interval) || 30, timeout: parseDur(s.healthcheck.timeout) || 30, retries: +s.healthcheck.retries || 3, start: parseDur(s.healthcheck.start_period) || 0 };
      }
    }
    if (s.restart && !/^(no|always|on-failure(:\d+)?|unless-stopped)$/.test(s.restart)) return { err: `${where}services.${name}.restart must be one of the following: "no", "always", "on-failure", "unless-stopped"`, warn };
    svcs[name] = { name, image: s.image, build: s.build, env, ports, vols, nets, deps, secrets, hc, restart: s.restart || 'no', user: s.user ? String(s.user) : '', readOnly: !!s.read_only, cmd: s.command ? (Array.isArray(s.command) ? s.command.map(String) : String(s.command).split(/\s+/)) : null, container_name: s.container_name };
  }
  const nets = isObj(m.networks) ? Object.fromEntries(Object.entries(m.networks).map(([k, v]) => [k, { internal: !!(v && v.internal), name: v && v.name, external: !!(v && v.external) }])) : {};
  const vols = isObj(m.volumes) ? Object.keys(m.volumes) : [];
  return { path: f.path, dir: pdir, proj, svcs, nets, vols, warn, raw: m };
}
function composeOrder(svcs) {
  const out = [], seen = {};
  const visit = n => { if (seen[n]) return; seen[n] = 1; Object.keys(svcs[n].deps).forEach(visit); out.push(n); };
  Object.keys(svcs).sort().forEach(visit);
  return out;
}
// docker compose up -d : renvoie { lines: [[icône, objet, état, durée]], err? }
function composeUp(L, host, M, only) {
  const D = L.docker[host], lines = [], P = M.proj;
  const want = only && only.length ? only : Object.keys(M.svcs);
  const needed = new Set(); const add = n => { if (needed.has(n)) return; needed.add(n); Object.keys(M.svcs[n].deps).forEach(add); }; want.forEach(add);
  for (const n of composeOrder(M.svcs).filter(x => needed.has(x))) {
    const s = M.svcs[n];
    if (s.image && !findImage(D, s.image)) {
      const r = pullInto(L, D, s.image);
      if (r.err) { lines.push(['✘', n, 'Error', r.err.replace(/^Error response from daemon: /, '')]); return { lines, err: r.err.replace(/^docker: /, 'Error response from daemon: ').replace(/^(Error response from daemon: )+/, 'Error response from daemon: ') }; }
      lines.push(['✔', n, 'Pulled', '']);
    }
    if (!s.image && s.build) {
      const ctx = norm(typeof s.build === 'string' ? s.build : s.build.context || '.', M.dir);
      const tag = P + '-' + n;
      if (!findImage(D, tag)) { const r = dockerBuild(L, host, { ctx, ctxArg: ctx, tags: [tag], file: isObj(s.build) && s.build.dockerfile ? norm(s.build.dockerfile, ctx) : null }); if (r.err) return { lines, err: r.err }; lines.push(['✔', n, 'Built', '']); }
      s.image = tag;
    }
  }
  const netNames = Object.keys(M.nets).length ? Object.keys(M.nets) : [];
  const usesDefault = Object.values(M.svcs).some(s => !s.nets.length || s.nets.includes('default'));
  if (usesDefault && !netNames.includes('default')) netNames.unshift('default');
  for (const k of netNames) {
    const full = (M.nets[k] && M.nets[k].name) || P + '_' + k;
    if (!D.networks.some(x => x.name === full)) { newNetwork(D, full, { internal: M.nets[k] && M.nets[k].internal, labels: { 'com.docker.compose.project': P, 'com.docker.compose.network': k }, at: L.clock }); lines.push(['✔', 'Network ' + full, 'Created', '0.1s']); }
  }
  for (const v of M.vols) { const full = P + '_' + v; if (!D.volumes.some(x => x.name === full)) { D.volumes.push({ name: full, driver: 'local', created: L.clock, labels: { 'com.docker.compose.project': P, 'com.docker.compose.volume': v } }); lines.push(['✔', 'Volume "' + full + '"', 'Created', '0.0s']); } }
  let t = 0.4;
  for (const n of composeOrder(M.svcs).filter(x => needed.has(x))) {
    const s = M.svcs[n], cname = s.container_name || P + '-' + n + '-1';
    for (const [d, o] of Object.entries(s.deps)) {
      const dc = D.containers.find(c => c.compose && c.compose.project === P && c.compose.service === d);
      if (o.condition === 'service_healthy') {
        const h = dc && health(L, host, D, dc, true);
        const li = dc && lines.find(x => x[1] === 'Container ' + dc.name); if (li && h && h.status === 'healthy') li[2] = 'Healthy';
        if (!dc || dc.state !== 'running' || !h || h.status !== 'healthy') {
          lines.push(['✘', 'Container ' + (dc ? dc.name : P + '-' + d + '-1'), 'Error', (t += 30.2).toFixed(1) + 's']);
          return { lines, err: h ? `dependency failed to start: container ${dc.name} is unhealthy` : dc && dc.state === 'running' ? `dependency failed to start: container ${dc.name} has no healthcheck configured` : `dependency failed to start: container ${dc ? dc.name : P + '-' + d + '-1'} exited (${dc ? dc.exitCode : 1})` };
        }
      }
    }
    const conf = JSON.stringify([s.image, s.env, s.ports, s.vols, s.nets, s.secrets, s.hc, s.restart, s.user, s.readOnly, s.cmd]);
    const ex = D.containers.find(c => c.name === cname);
    if (ex && ex.compose && ex.compose.hash === h32(conf) && ex.state === 'running' && findImage(D, s.image) && ex.imageId === findImage(D, s.image).id) { lines.push(['✔', 'Container ' + cname, 'Running', '0.0s']); continue; }
    const verb = ex ? 'Recreated' : 'Started';
    if (ex) D.containers = D.containers.filter(c => c !== ex);
    const spec = { name: cname, image: s.image, env: Object.entries(s.env).map(([k, v]) => k + '=' + v), ports: s.ports, restart: s.restart, user: s.user, readOnly: s.readOnly, cmd: s.cmd || [],
      mounts: s.vols.map(v => v.type === 'bind' ? { type: 'bind', src: norm(v.src, M.dir), dst: v.dst, ro: v.ro } : { type: 'volume', src: v.src ? P + '_' + v.src : hex(cname + v.dst, 64), vname: v.src, dst: v.dst, ro: v.ro, anon: !v.src }).concat(s.secrets.map(x => ({ type: 'secret', src: x.name, dst: x.target, ro: true, content: x.content }))),
      networks: (s.nets.length ? s.nets : ['default']).map(k => ({ name: (M.nets[k] && M.nets[k].name) || P + '_' + k, aliases: [n] })), aliases: [n],
      hc: s.hc === undefined ? undefined : s.hc, compose: { project: P, service: n, hash: h32(conf), file: M.path } };
    const r = runContainer(L, host, D, spec);
    if (r.err) { lines.push(['✘', 'Container ' + cname, 'Error', '']); return { lines, err: 'Error response from daemon: ' + r.err.replace(/^docker: Error response from daemon: /, '').replace(/\n\nRun.*$/s, '') }; }
    t += 0.6; lines.push(['✔', 'Container ' + cname, verb, t.toFixed(1) + 's']);
  }
  ev(L, 'compose-up', { host, proj: P });
  return { lines };
}
function composeDown(L, host, P, vols) {
  const D = L.docker[host], lines = [];
  D.containers.filter(c => c.compose && c.compose.project === P).forEach(c => { lines.push(['✔', 'Container ' + c.name, 'Removed', '0.3s']); });
  D.containers = D.containers.filter(c => !(c.compose && c.compose.project === P));
  if (vols) D.volumes.filter(v => v.labels && v.labels['com.docker.compose.project'] === P).forEach(v => lines.push(['✔', 'Volume ' + v.name, 'Removed', '0.0s']));
  if (vols) D.volumes = D.volumes.filter(v => !(v.labels && v.labels['com.docker.compose.project'] === P));
  D.networks.filter(n => n.labels && n.labels['com.docker.compose.project'] === P).forEach(n => lines.push(['✔', 'Network ' + n.name, 'Removed', '0.2s']));
  D.networks = D.networks.filter(n => !(n.labels && n.labels['com.docker.compose.project'] === P));
  return lines;
}
CT.composeLoad = composeLoad; CT.composeUp = composeUp; CT.composeDown = composeDown;
})(typeof window !== 'undefined' ? window : globalThis);

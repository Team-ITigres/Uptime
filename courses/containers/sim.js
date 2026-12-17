/* Uptime · Conteneurs et Kubernetes — modèle métier pur (sans DOM) : G.CTR.
   État partagé L : systèmes de fichiers de build01 et bastion, moteur Docker/Podman (images, couches,
   conteneurs, réseaux, volumes, Compose), registre Harbor, cluster Kubernetes aurora-prod (objets,
   contrôleurs de Deployment/ReplicaSet, ordonnanceur, sondes, PodSecurity, RBAC, NetworkPolicy, PDB, HPA),
   releases Helm. Les terminaux (engine.js) et les objectifs (labs.js) lisent et modifient ce même état. */
(function (G) {
'use strict';
const CT = G.CTR = {};

// =====================================================================================  outils
function h32(s) { let h = 0x811c9dc5; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
function fmix(h) { h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; }
function hex(s, n) { let o = '', k = 0, x = h32(s); while (o.length < n) { x = fmix(x + Math.imul(++k, 0x9e3779b9)); o += x.toString(16).padStart(8, '0'); } return o.slice(0, n); }
const ALNUM = 'bcdfghjklmnpqrstvwxz2456789';
function kid(s, n) { let o = '', x = h32(s); for (let i = 0; i < n; i++) { x = fmix(x + Math.imul(i + 1, 0x9e3779b9)); o += ALNUM[x % ALNUM.length]; } return o; }
const clone = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
function dget(o, path) { for (const k of path.split('.')) { if (o == null) return undefined; o = o[k]; } return o; }
function dset(o, path, v) { const ks = path.split('.'); let c = o; ks.slice(0, -1).forEach(k => { if (!isObj(c[k])) c[k] = {}; c = c[k]; }); c[ks[ks.length - 1]] = v; }
function merge(a, b) { // fusion profonde (merge patch JSON, valeurs Helm)
  if (!isObj(a) || !isObj(b)) return clone(b);
  const o = clone(a);
  for (const k of Object.keys(b)) { if (b[k] === null) delete o[k]; else o[k] = isObj(o[k]) && isObj(b[k]) ? merge(o[k], b[k]) : clone(b[k]); }
  return o;
}
function kAge(sec) { // k8s.io/apimachinery duration.HumanDuration
  sec = Math.max(0, Math.floor(sec));
  if (sec < 120) return sec + 's';
  const m = Math.floor(sec / 60), h = Math.floor(m / 60), d = Math.floor(h / 24);
  if (m < 10) return m + 'm' + (sec % 60 ? (sec % 60) + 's' : '');
  if (m < 180) return m + 'm';
  if (h < 8) return h + 'h' + (m % 60 ? (m % 60) + 'm' : '');
  if (h < 48) return h + 'h';
  if (h < 192) return d + 'd' + (h % 24 ? (h % 24) + 'h' : '');
  return d + 'd';
}
function dAgo(sec) { // go-units HumanDuration, utilisé par docker ps
  sec = Math.max(0, Math.floor(sec));
  if (sec < 1) return 'Less than a second';
  if (sec === 1) return '1 second';
  if (sec < 60) return sec + ' seconds';
  const m = Math.round(sec / 60);
  if (m === 1) return 'About a minute';
  if (m < 60) return m + ' minutes';
  const h = Math.round(sec / 3600);
  if (h === 1) return 'About an hour';
  if (h < 48) return h + ' hours';
  const d = Math.round(sec / 86400);
  if (d < 14) return d + ' days';
  return Math.round(d / 7) + ' weeks';
}
function dSize(mb) { // tailles décimales façon docker images (kB, MB, GB)
  const b = mb * 1e6;
  if (b < 1e3) return Math.round(b) + 'B';
  if (b < 1e6) return +(b / 1e3).toPrecision(3) + 'kB';
  if (b < 1e9) return +(b / 1e6).toPrecision(3) + 'MB';
  return +(b / 1e9).toPrecision(3) + 'GB';
}
function table(rows, gap = 3) { // colonnes alignées façon kubectl (tabwriter)
  if (!rows.length) return '';
  const w = []; rows.forEach(r => r.forEach((c, i) => { w[i] = Math.max(w[i] || 0, String(c).length); }));
  return rows.map(r => r.map((c, i) => i === r.length - 1 ? String(c) : String(c).padEnd(w[i] + gap)).join('')).join('\n');
}
function parseQty(q) { // quantités Kubernetes → millicœurs (cpu) ou Mio (mib)
  if (q == null || q === '') return null; q = String(q).trim();
  let m = q.match(/^(\d+(?:\.\d+)?)m$/); if (m) return { cpu: +m[1], mib: null, raw: q };
  m = q.match(/^(\d+(?:\.\d+)?)(Ki|Mi|Gi|Ti|K|M|G|T|k)?$/); if (!m) return null;
  const n = +m[1], u = m[2] || '';
  const mib = { Ki: n / 1024, Mi: n, Gi: n * 1024, Ti: n * 1048576, K: n * 1e3 / 1048576, k: n * 1e3 / 1048576, M: n * 1e6 / 1048576, G: n * 1e9 / 1048576, T: n * 1e12 / 1048576, '': n / 1048576 }[u];
  return { cpu: u ? null : n * 1000, mib, raw: q };
}
const cpuM = q => { const p = parseQty(q); return p && p.cpu != null ? p.cpu : null; };
const memMi = q => { const p = parseQty(q); return p ? p.mib : null; };
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function utf8(s) { const o = []; for (const ch of String(s)) { let c = ch.codePointAt(0); if (c < 0x80) o.push(c); else if (c < 0x800) o.push(0xc0 | c >> 6, 0x80 | c & 63); else if (c < 0x10000) o.push(0xe0 | c >> 12, 0x80 | c >> 6 & 63, 0x80 | c & 63); else o.push(0xf0 | c >> 18, 0x80 | c >> 12 & 63, 0x80 | c >> 6 & 63, 0x80 | c & 63); } return o; }
function b64e(s) { const b = utf8(s); let o = ''; for (let i = 0; i < b.length; i += 3) { const n = (b[i] << 16) | ((b[i + 1] || 0) << 8) | (b[i + 2] || 0); o += B64[n >> 18 & 63] + B64[n >> 12 & 63] + (i + 1 < b.length ? B64[n >> 6 & 63] : '=') + (i + 2 < b.length ? B64[n & 63] : '='); } return o; }
function b64d(s) { // null si l'entrée n'est pas du base64 valide
  s = String(s).replace(/\s/g, ''); if (!/^[A-Za-z0-9+/]*={0,2}$/.test(s) || s.length % 4 === 1) return null;
  const b = []; let buf = 0, bits = 0;
  for (const ch of s.replace(/=+$/, '')) { buf = buf << 6 | B64.indexOf(ch); bits += 6; if (bits >= 8) { bits -= 8; b.push(buf >> bits & 255); } }
  let o = '', i = 0;
  while (i < b.length) { const c = b[i]; let cp, n; if (c < 0x80) { cp = c; n = 1; } else if (c >> 5 === 6) { cp = c & 31; n = 2; } else if (c >> 4 === 14) { cp = c & 15; n = 3; } else { cp = c & 7; n = 4; } for (let k = 1; k < n; k++) cp = cp << 6 | (b[i + k] & 63); o += String.fromCodePoint(cp); i += n; }
  return o;
}
CT.util = { h32, hex, kid, clone, isObj, dget, dset, merge, kAge, dAgo, dSize, table, parseQty, cpuM, memMi, b64e, b64d };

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

// =====================================================================================  catalogue d'images
// os : distribution vue par les scanners ; tools : binaires utilisables par un HEALTHCHECK ; sh : présence d'un shell.
const ZLIB = ['zlib1g', 'CVE-2023-45853', 'CRITICAL', 'will_not_fix', '1:1.2.13.dfsg-1', '', 'zlib: integer overflow and resultant heap-based buffer overflow in zipOpenNewFileInZip4_6'];
const BASES = {
  'node:24-bookworm': { size: 1120, os: 'debian 12.12', sh: true, tools: ['curl', 'wget', 'git', 'python3', 'make', 'g++'], user: '', cmd: ['node'], ep: ['docker-entrypoint.sh'], node: true, vos: [ZLIB], low: 74, med: 19 },
  'node:24-bookworm-slim': { size: 228, os: 'debian 12.12', sh: true, tools: [], user: '', cmd: ['node'], ep: ['docker-entrypoint.sh'], node: true, vos: [ZLIB], low: 31, med: 6 },
  'node:24-alpine': { size: 166, os: 'alpine 3.23.2', sh: true, tools: ['wget'], user: '', cmd: ['node'], ep: ['docker-entrypoint.sh'], node: true, vos: [], low: 0, med: 0 },
  'node:latest': { size: 1130, os: 'debian 13.2', sh: true, tools: ['curl', 'wget', 'git', 'python3', 'make', 'g++'], user: '', cmd: ['node'], ep: ['docker-entrypoint.sh'], node: true, vos: [], low: 61, med: 12, latest: true },
  'gcr.io/distroless/nodejs24-debian12': { size: 134, os: 'debian 12.12', sh: false, tools: [], user: '', cmd: [], ep: ['/nodejs/bin/node'], node: true, distroless: true, vos: [], low: 9, med: 1 },
  'gcr.io/distroless/nodejs24-debian12:nonroot': { size: 134, os: 'debian 12.12', sh: false, tools: [], user: '65532', cmd: [], ep: ['/nodejs/bin/node'], node: true, distroless: true, vos: [], low: 9, med: 1 },
  'nginx:1.30-alpine': { size: 52.4, os: 'alpine 3.23.2', sh: true, tools: ['wget', 'curl'], user: '', cmd: ['nginx', '-g', 'daemon off;'], ep: ['/docker-entrypoint.sh'], app: 'nginx', expose: ['80/tcp'], vos: [], low: 0, med: 0 },
  'nginx:latest': { size: 192, os: 'debian 13.2', sh: true, tools: ['curl'], user: '', cmd: ['nginx', '-g', 'daemon off;'], ep: ['/docker-entrypoint.sh'], app: 'nginx', expose: ['80/tcp'], vos: [], low: 58, med: 9, latest: true },
  'postgres:17-alpine': { size: 278, os: 'alpine 3.23.2', sh: true, tools: ['wget', 'pg_isready'], user: '', cmd: ['postgres'], ep: ['docker-entrypoint.sh'], app: 'postgres', expose: ['5432/tcp'], vos: [], low: 0, med: 2 },
  'alpine:3.23': { size: 8.44, os: 'alpine 3.23.2', sh: true, tools: ['wget'], user: '', cmd: ['/bin/sh'], ep: [], vos: [], low: 0, med: 0 },
  'busybox:1.37': { size: 4.43, os: 'busybox 1.37', sh: true, tools: ['wget'], user: '', cmd: ['sh'], ep: [], vos: [], low: 0, med: 0 },
  'curlimages/curl:8.17.0': { size: 24.6, os: 'alpine 3.22.2', sh: true, tools: ['curl'], user: '100', cmd: ['curl'], ep: ['/entrypoint.sh'], app: 'curl', vos: [], low: 0, med: 0 },
};
const ALIAS = { 'node:24': 'node:24-bookworm', 'node:lts': 'node:24-bookworm', 'node:lts-alpine': 'node:24-alpine', 'node:24-alpine3.23': 'node:24-alpine',
  'nginx:alpine': 'nginx:1.30-alpine', 'nginx:1.30': 'nginx:latest', 'alpine:latest': 'alpine:3.23', 'busybox:latest': 'busybox:1.37', 'postgres:17': 'postgres:17-alpine',
  'gcr.io/distroless/nodejs24-debian12:latest': 'gcr.io/distroless/nodejs24-debian12', 'curlimages/curl:latest': 'curlimages/curl:8.17.0' };
// Dépendances npm de développement figées dans le package-lock : vulnérabilités publiques réelles
const NPM_VULNS = [
  ['@babel/traverse', 'CVE-2023-45133', 'CRITICAL', 'fixed', '7.22.5', '7.23.2, 8.0.0-alpha.4', 'babel: arbitrary code execution'],
  ['braces', 'CVE-2024-4068', 'HIGH', 'fixed', '3.0.2', '3.0.3', 'braces: fails to limit the number of characters it can handle'],
  ['cross-spawn', 'CVE-2024-21538', 'HIGH', 'fixed', '7.0.3', '7.0.5, 6.0.6', 'cross-spawn: regular expression denial of service'],
  ['ws', 'CVE-2024-37890', 'HIGH', 'fixed', '8.16.0', '5.2.4, 6.2.3, 7.5.10, 8.17.1', 'nodejs-ws: denial of service when handling a request with many HTTP headers'],
];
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
CT.BASES = BASES; CT.normRef = normRef; CT.baseInfo = baseInfo; CT.NPM_VULNS = NPM_VULNS;

// Comportement des versions de l'API billetterie (mémoire en Mio, cpu en millicœurs, au repos puis jour de match)
const APPS = {
  '1.4.0': { needs: ['DB_HOST', 'DB_PASSWORD'], mem: 170, cpu: 120, matchMem: 240 },
  '1.5.0': { needs: ['DB_HOST', 'DB_PASSWORD'], mem: 180, cpu: 130, matchMem: 260 },
  '1.6.0': { needs: ['DB_HOST', 'DB_PASSWORD', 'PAYMENT_URL'], mem: 230, cpu: 150, matchMem: 410 },
};
CT.APPS = APPS;
CT.DB = { host: 'pg01.aurora.local', ip: '10.20.0.70', recette: 'pg-recette.aurora.local', pwd: 'Bt7!rQz-92kL', rpwd: 'Rct-4f9!kq2x' };
CT.PAY = 'https://paiement.aurora-sport.fr/api/v2';

// =====================================================================================  systèmes de fichiers des hôtes
const PKG = v => `{
  "name": "aurora-billetterie",
  "version": "${v}",
  "private": true,
  "type": "module",
  "main": "dist/server.js",
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "start": "node dist/server.js",
    "test": "node --test"
  },
  "dependencies": {
    "fastify": "^5.6.1",
    "pg": "^8.16.3",
    "pino": "^10.1.0"
  },
  "devDependencies": {
    "@babel/core": "7.22.5",
    "@types/node": "^24.10.1",
    "typescript": "^5.9.3",
    "ws": "8.16.0"
  }
}
`;
const OLD_DOCKERFILE = `FROM node:24-bookworm
WORKDIR /app
COPY . .
RUN npm install
RUN npm run build
ENV DB_PASSWORD=Rct-4f9!kq2x
EXPOSE 3000
CMD npm start
`;
const SERVER_TS = `import Fastify from 'fastify';
import pg from 'pg';

for (const k of ['DB_HOST', 'DB_PASSWORD'])
  if (!process.env[k] && !process.env[k + '_FILE']) throw new Error(k + ' is not set');

const app = Fastify({ logger: true });
const pool = new pg.Pool({ host: process.env.DB_HOST, database: process.env.DB_NAME ?? 'billetterie',
  user: process.env.DB_USER ?? 'billetterie', password: process.env.DB_PASSWORD });

app.get('/healthz', async () => ({ status: 'ok' }));          // vivant : le processus répond
app.get('/readyz', async (req, reply) => {                     // prêt : la base répond aussi
  try { await pool.query('select 1'); return { status: 'ready' }; }
  catch (e) { reply.code(503); return { status: 'db unavailable' }; }
});
await app.listen({ host: '0.0.0.0', port: Number(process.env.PORT ?? 3000) });
`;
// tailles simulées (Mo) des répertoires volumineux dont le contenu n'est pas modélisé fichier par fichier
const DIRSIZE = { '/srv/billetterie/node_modules': 412, '/srv/billetterie/.git': 48 };
function hostFS(name) {
  const fs = {}, d = p => { fs[p] = { dir: true }; }, f = (p, c, mode) => { fs[p] = { c, mode: mode || 0o644 }; };
  ['/', '/home', '/etc', '/tmp', '/srv', '/var', '/var/log', '/usr', '/usr/bin', '/home/quentin'].forEach(d);
  f('/etc/hostname', name + '\n');
  f('/etc/os-release', 'PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nVERSION_ID="13"\nVERSION="13 (trixie)"\nVERSION_CODENAME=trixie\nID=debian\n');
  if (name === 'build01') {
    ['/srv/boutique', '/srv/boutique/site', '/srv/billetterie', '/srv/billetterie/src', '/srv/billetterie/node_modules', '/srv/billetterie/.git', '/srv/billetterie/secrets', '/etc/aurora', '/etc/docker', '/home/quentin/.docker'].forEach(d);
    f('/home/quentin/.bashrc', 'alias ll=\'ls -l\'\nexport EDITOR=vim\n');
    f('/home/quentin/.harbor-robot', 'hQ7v2LpZ9sWc4mXe1RtYb8NuKf3Ga6Jd\n', 0o600);
    f('/home/quentin/NOTES.md', '# build01 — hôte de build conteneurs (Debian 13, Docker Engine 29)\n- Registre interne : registry.aurora.local (Harbor), projet « aurora »\n- Compte robot CI : robot$aurora+ci (jeton dans ~/.harbor-robot)\n- Base de recette : pg-recette.aurora.local (identifiants dans /etc/aurora/billetterie.env)\n- Pas d\'éditeur plein écran dans ce terminal : écrire les fichiers avec cat > fichier <<\'EOF\'\n');
    f('/srv/boutique/site/index.html', '<!doctype html>\n<html lang="fr"><head><meta charset="utf-8"><title>Boutique Aurora — prévisualisation</title></head>\n<body><h1>Boutique Aurora</h1><p>Nouvelle collection maillots 2027 — prévisualisation interne.</p></body></html>\n');
    f('/srv/boutique/site/maillots.html', '<!doctype html>\n<html lang="fr"><head><meta charset="utf-8"><title>Maillots</title></head><body><h1>Maillots 2027</h1></body></html>\n');
    f('/srv/billetterie/package.json', PKG('1.4.0'));
    f('/srv/billetterie/package-lock.json', '{\n  "name": "aurora-billetterie",\n  "version": "1.4.0",\n  "lockfileVersion": 3,\n  "requires": true,\n  "packages": { "": { "name": "aurora-billetterie" } }\n}\n');
    f('/srv/billetterie/tsconfig.json', '{\n  "compilerOptions": { "target": "ES2023", "module": "NodeNext", "outDir": "dist", "strict": true },\n  "include": ["src"]\n}\n');
    f('/srv/billetterie/src/server.ts', SERVER_TS);
    f('/srv/billetterie/src/routes.ts', 'export const routes = [\'/billets\', \'/matchs\', \'/paniers\'];\n');
    f('/srv/billetterie/node_modules/.package-lock.json', '{ "lockfileVersion": 3 }\n');
    f('/srv/billetterie/.git/HEAD', 'ref: refs/heads/main\n');
    f('/srv/billetterie/.env', '# Poste de dev de Sofiane — NE PAS COMMITER\nDB_HOST=localhost\nDB_PASSWORD=dev-sofiane-2026\nPAYMENT_TEST_KEY=pk_test_ne_pas_diffuser\n', 0o600);
    f('/srv/billetterie/.env.recette', 'DB_NAME=billetterie\nDB_USER=billetterie\nDB_PASSWORD=Rct-4f9!kq2x\nLOG_LEVEL=info\n', 0o600);
    f('/srv/billetterie/secrets/db_password.txt', 'Rct-4f9!kq2x\n', 0o600);
    f('/srv/billetterie/README.md', '# Billetterie Aurora\nAPI de vente de billets (Fastify 5, TypeScript). `npm run build` compile src/ vers dist/.\nPort 3000. Sondes : /healthz (processus vivant), /readyz (base joignable).\nVariables : DB_HOST, DB_NAME, DB_USER, DB_PASSWORD (ou DB_PASSWORD_FILE), PAYMENT_URL (à partir de 1.6.0).\n');
    f('/srv/billetterie/Dockerfile', OLD_DOCKERFILE);
    f('/etc/aurora/billetterie.env', 'DB_HOST=pg-recette.aurora.local\nDB_NAME=billetterie\nDB_USER=billetterie\nDB_PASSWORD=Rct-4f9!kq2x\n', 0o600);
    f('/etc/docker/daemon.json', '{\n  "log-driver": "json-file",\n  "log-opts": { "max-size": "10m", "max-file": "3" },\n  "live-restore": true\n}\n');
  } else {
    ['/home/quentin/.kube', '/home/quentin/pki', '/home/quentin/helm', '/home/quentin/k8s'].forEach(d);
    f('/home/quentin/.kube/config', 'apiVersion: v1\nkind: Config\ncurrent-context: aurora-prod\nclusters:\n- name: aurora-prod\n  cluster:\n    server: https://k8s-api.aurora.local:6443\ncontexts:\n- name: aurora-prod\n  context:\n    cluster: aurora-prod\n    user: quentin\nusers:\n- name: quentin\n  user:\n    exec:\n      apiVersion: client.authentication.k8s.io/v1\n      command: kubelogin\n', 0o600);
    f('/home/quentin/pki/billetterie.crt', '-----BEGIN CERTIFICATE-----\nMIIF0zCCA7ugAwIBAgIUQm9rZXQtYXVyb3JhLWJpbGxldHRlcmll…\n(billetterie.aurora-sport.fr — émis par Aurora Issuing CA 2026, valide jusqu\'au 14/12/2027)\n-----END CERTIFICATE-----\n');
    f('/home/quentin/pki/billetterie.key', '-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC…\n-----END PRIVATE KEY-----\n', 0o600);
    f('/home/quentin/helm/traefik-values.yaml', '# Valeurs de production de la release traefik (versionnées dans le dépôt infra)\ndeployment:\n  replicas: 1\ningressClass:\n  enabled: true\n  isDefaultClass: true\nservice:\n  annotations:\n    metallb.io/loadBalancerIPs: 10.20.40.50\nports:\n  web:\n    redirections:\n      entryPoint:\n        to: websecure\n        scheme: https\n');
    f('/home/quentin/NOTES.md', '# bastion — poste d\'administration Kubernetes\n- Cluster aurora-prod : kubeadm, Kubernetes v1.35, CNI Cilium, MetalLB, Traefik (release Helm « traefik »)\n- VIP Traefik : 10.20.40.50 (DNS billetterie.aurora-sport.fr et boutique.aurora-sport.fr)\n- Base de production : pg01.aurora.local (10.20.0.70:5432), utilisateur billetterie, mot de passe au coffre : Bt7!rQz-92kL\n- Prestataire de paiement : https://paiement.aurora-sport.fr/api/v2\n- Certificat TLS billetterie : ~/pki/billetterie.crt et ~/pki/billetterie.key\n');
  }
  return fs;
}
CT.hostFS = hostFS; CT.OLD_DOCKERFILE = OLD_DOCKERFILE; CT.PKG = PKG;

function norm(p, cwd) {
  if (!p) return cwd;
  if (p === '~' || p.startsWith('~/')) p = '/home/quentin' + p.slice(1);
  if (!p.startsWith('/')) p = (cwd === '/' ? '' : cwd) + '/' + p;
  const out = [];
  for (const s of p.split('/')) { if (!s || s === '.') continue; if (s === '..') out.pop(); else out.push(s); }
  return '/' + out.join('/');
}
const parent = p => p === '/' ? '/' : (p.slice(0, p.lastIndexOf('/')) || '/');
const base = p => p.slice(p.lastIndexOf('/') + 1);
const H = (L, host) => L.hosts[host];
const fsGet = (L, host, p) => H(L, host).fs[p];
function fsRead(L, host, p) { const e = fsGet(L, host, p); return e && !e.dir ? e.c : null; }
function fsWrite(L, host, p, c, append) {
  const fs = H(L, host).fs;
  if (!fs[parent(p)] || !fs[parent(p)].dir) return 'nodir';
  if (fs[p] && fs[p].dir) return 'isdir';
  fs[p] = { c: append && fs[p] ? fs[p].c + c : c, mode: fs[p] ? fs[p].mode : 0o644, t: L.clock };
  return null;
}
function fsList(L, host, dir) {
  const fs = H(L, host).fs, pre = dir === '/' ? '/' : dir + '/';
  return Object.keys(fs).filter(k => k !== dir && k.startsWith(pre) && !k.slice(pre.length).includes('/')).map(k => k.slice(pre.length)).sort();
}
function fsSize(L, host, p) { // Mo
  const fs = H(L, host).fs, e = fs[p]; if (!e) return 0;
  if (!e.dir) return e.c.length / 1e6;
  if (DIRSIZE[p]) return DIRSIZE[p];
  return Object.keys(fs).filter(k => k.startsWith(p + '/') && !fs[k].dir).reduce((a, k) => a + fs[k].c.length / 1e6, 0);
}
CT.fs = { norm, parent, base, get: fsGet, read: fsRead, write: fsWrite, list: fsList, size: fsSize };
// =====================================================================================  Dockerfile : analyse et construction (BuildKit simulé)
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
function notFound(s0, wd) { return `failed to compute cache key: failed to calculate checksum of ref ${hex(s0, 8)}-${hex(s0 + 'a', 4)}-${hex(s0 + 'b', 4)}::${hex(s0 + 'c', 25)}: "${wd ? norm(s0, wd) : '/' + s0.replace(/^\.\//, '')}": not found`; }
// Construction : renvoie { out } ou { err } (sortie BuildKit complète dans les deux cas)
function dockerBuild(L, host, opt) {
  const D = L.docker[host], ctx = opt.ctx, dfPath = opt.file || ctx + '/Dockerfile';
  if (!fsGet(L, host, ctx) || !fsGet(L, host, ctx).dir) return { err: `ERROR: failed to build: unable to prepare context: path "${opt.ctxArg}" not found` };
  const src = fsRead(L, host, dfPath);
  if (src == null) return { err: `ERROR: failed to build: failed to solve: failed to read dockerfile: open ${base(dfPath)}: no such file or directory` };
  const P = parseDockerfile(src);
  if (P.err) return { err: 'ERROR: failed to build: failed to solve: ' + P.err };
  const C = buildContext(L, host, ctx);
  const warns = [], steps = [], stages = [];
  let st = null, prevKey = 'root', total = 0, failure = null, idx = 0;
  const nStages = P.ins.filter(i => i.kw === 'FROM').length;
  const totals = []; P.ins.forEach(i => { if (i.kw === 'FROM') totals.push(0); if (totals.length && !BUILD_ONLY.includes(i.kw)) totals[totals.length - 1]++; });
  let stepCount = 0, sIdx = -1;
  const sLabel = () => nStages > 1 ? (st && st.named ? st.name : 'stage-' + sIdx) + ' ' : '';
  const contentFrom = s => ({ files: s.content.files.slice(), nm: s.content.nm, dist: s.content.dist, tools: s.content.tools.slice(), users: s.content.users.slice() });
  const addFile = (s, f) => { if (!s.content.files.includes(f)) s.content.files.push(f); };
  const addCtx = (s, e) => {
    addFile(s, e);
    if (e === 'node_modules') s.content.nm = 'host';
    if (e === 'package.json') { const m = (fsRead(L, host, ctx + '/package.json') || '').match(/"version":\s*"([^"]+)"/); s.pkgVer = m ? m[1] : null; }
  };
  const push = (t, d, size, by, inKey) => {
    const key = hex(prevKey + '|' + t.replace(/^\[[^\]]*\]\s*/, '') + '|' + (inKey || ''), 16);
    const cached = D.cache.includes(key);
    steps.push({ t: (cached ? 'CACHED ' : '') + t, d: cached ? 0 : d, ctx: /\] (COPY|ADD) /.test(t) && !/--from/.test(t) });
    if (!cached) D.cache.push(key);
    prevKey = key; st.key = key; st.size += size; total += cached ? 0 : d;
    st.layers.push({ by, size, at: L.clock });
  };
  const runStep = (s, c, fl) => {
    const has = f => s.content.files.includes(f);
    const fail = (code, log) => ({ err: `process "/bin/sh -c ${c}" did not complete successfully: exit code: ${code}`, log });
    if (/^npm\s+(ci|install|i)\b/.test(c)) {
      if (!has('package.json')) return fail(254, 'npm error code ENOENT\nnpm error syscall open\nnpm error path ' + s.workdir + '/package.json\nnpm error errno -2\nnpm error enoent Could not read package.json: Error: ENOENT: no such file or directory, open \'' + s.workdir + '/package.json\'');
      if (/^npm\s+ci\b/.test(c) && !has('package-lock.json')) return fail(1, 'npm error code EUSAGE\nnpm error\nnpm error The `npm ci` command can only install with an existing package-lock.json or\nnpm error npm-shrinkwrap.json with lockfileVersion >= 1. Run an install with npm@5 or\nnpm error later to generate a package-lock.json file, then try again.');
      const prod = /--omit[= ]dev|--only[= ]prod(uction)?|--production/.test(c);
      s.content.nm = prod ? 'prod' : 'dev'; addFile(s, 'node_modules');
      return { add: prod ? 38 : 310, d: prod ? 6.8 : 18.4 };
    }
    if (/^npm\s+run\s+build\b/.test(c)) {
      if (!['dev', 'host'].includes(s.content.nm)) return fail(127, '> aurora-billetterie@' + (s.pkgVer || '1.4.0') + ' build\n> tsc -p tsconfig.json\n\nsh: tsc: not found');
      if (!has('src') || !has('tsconfig.json')) return fail(2, 'error TS5058: The specified path does not exist: \'tsconfig.json\'.');
      s.content.dist = true; addFile(s, 'dist');
      return { add: 4.2, d: 5.6 };
    }
    if (/^npm\s+prune\b/.test(c)) { if (/--omit[= ]dev|--production/.test(c) && s.content.nm !== 'none') s.content.nm = 'prod'; return { add: 0.1, d: 2.1 }; }
    if (/^npm\s+(cache\s+clean|test)\b|^node\s+--test/.test(c)) return { add: 0, d: /test/.test(c) ? 3.2 : 0.6 };
    if (/^apk\s+(add|upgrade|update)\b/.test(c)) {
      if (!/alpine/.test(s.base.os)) return fail(127, '/bin/sh: 1: apk: not found');
      c.split(/\s+/).slice(2).filter(x => !x.startsWith('-')).forEach(p => { if (!s.content.tools.includes(p)) s.content.tools.push(p); });
      return { add: /--no-cache/.test(c) ? 4.6 : 7.9, d: 2.4 };
    }
    if (/^apt-get\s+(install|update|upgrade)\b/.test(c)) {
      if (!/debian/.test(s.base.os)) return fail(127, '/bin/sh: apt-get: not found');
      if (/install/.test(c)) c.split(/\s+/).slice(2).filter(x => !x.startsWith('-')).forEach(p => { if (!s.content.tools.includes(p)) s.content.tools.push(p); });
      return { add: /update/.test(c) ? 19 : 14, d: 6.5 };
    }
    if (/^(addgroup|adduser|useradd|groupadd)\b/.test(c)) { const u = c.split(/\s+/).filter(x => !x.startsWith('-')).pop(); if (/^(adduser|useradd)/.test(c) && u && !s.content.users.includes(u)) s.content.users.push(u); return { add: 0.01, d: 0.3 }; }
    if (/^(chown|chmod|mkdir|rm|ls|echo|true|cp|mv|ln)\b/.test(c)) {
      if (/^rm\b.*\bsrc\b/.test(c)) s.content.files = s.content.files.filter(f => f !== 'src');
      if (/^rm\b.*\bnode_modules\b/.test(c)) { s.content.nm = 'none'; s.content.files = s.content.files.filter(f => f !== 'node_modules'); }
      return { add: 0, d: 0.2 };
    }
    return { add: 0.5, d: 1.0 };
  };
  for (const ins of P.ins) {
    if (failure) break;
    const a = ins.args;
    if (ins.kw === 'FROM') {
      const rest = flagsOf(a)[1], m = rest.match(/^(\S+)(?:\s+(AS|as|As|aS)\s+(\S+))?$/);
      if (!m) { failure = `dockerfile parse error on line ${ins.ln}: FROM requires either one or three arguments`; break; }
      if (m[2] && m[2] !== 'AS') warns.push(`FromAsCasing: 'as' and 'FROM' keywords' casing do not match (line ${ins.ln})`);
      const ref = m[1], prevSt = stages.find(s => s.name === ref);
      sIdx++; idx = 1; stepCount = totals[sIdx];
      if (prevSt) st = Object.assign({}, prevSt, { named: !!m[3], name: m[3] || String(stages.length), env: Object.assign({}, prevSt.env), expose: prevSt.expose.slice(), labels: {}, layers: prevSt.layers.slice(), content: contentFrom(prevSt) });
      else {
        const b = baseInfo(ref);
        if (!b) { failure = `${normRef(ref).full}: failed to resolve source metadata for ${normRef(ref).full}: ${normRef(ref).remote ? 'not found' : 'pull access denied, repository does not exist or may require authorization: server message: insufficient_scope: authorization failed'}`; steps.push({ t: `[internal] load metadata for ${normRef(ref).full}`, d: 0.8, err: true }); break; }
        if (b.latest || normRef(ref).tag === 'latest') warns.push(`« ${ref} » n'est pas épinglée : la balise latest change sans prévenir (line ${ins.ln})`);
        st = { name: m[3] || String(stages.length), base: b, baseRef: ref, size: b.size, user: b.user, env: {}, workdir: '/', cmd: b.cmd, ep: b.ep, hc: null, expose: (b.expose || []).slice(), labels: {}, layers: [{ by: /alpine/.test(b.os) ? `ADD alpine-minirootfs-${b.os.split(' ')[1]}-x86_64.tar.gz / # buildkit` : `# debian.sh --arch 'amd64' out/ '${/13/.test(b.os) ? 'trixie' : 'bookworm'}' '@1764547200'`, size: b.size, base: true }], content: { files: [], nm: 'none', dist: false, tools: b.tools.slice(), users: b.node && !b.distroless ? ['node'] : [] } };
        const cached = D.pulled.includes(b.key);
        st.named = !!m[3];
        if (!steps.some(x => x.t === `[internal] load metadata for ${normRef(ref).full}`)) steps.push({ t: `[internal] load metadata for ${normRef(ref).full}`, d: cached ? 0.4 : 1.3, meta: true });
        steps.push({ t: `${cached ? 'CACHED ' : ''}[${sLabel()}${idx}/${stepCount}] FROM ${normRef(ref).full}@sha256:${hex(b.key, 64)}`, d: cached ? 0 : Math.round(b.size / 90 * 10) / 10 });
        if (!cached) D.pulled.push(b.key);
      }
      prevKey = hex('from' + ref + (prevSt ? prevSt.key : ''), 16); st.key = prevKey; stages.push(st);
      continue;
    }
    if (!st) { if (ins.kw === 'ARG') continue; failure = 'no build stage in current context'; break; }
    if (BUILD_ONLY.includes(ins.kw)) {
      if (ins.kw === 'ENV' || ins.kw === 'ARG') {
        const pairs = /=/.test(a) ? (a.match(/(\S+?)=("[^"]*"|\S*)/g) || []).map(p => { const k = p.indexOf('='); return [p.slice(0, k), p.slice(k + 1).replace(/^"|"$/g, '')]; }) : [[a.split(/\s+/)[0], a.split(/\s+/).slice(1).join(' ')]];
        for (const [k, v] of pairs) {
          if (/PASS|SECRET|TOKEN|API_?KEY|PRIVATE/i.test(k)) warns.push(`SecretsUsedInArgOrEnv: Do not use ARG or ENV instructions for sensitive data (${ins.kw} "${k}") (line ${ins.ln})`);
          if (ins.kw === 'ENV') st.env[k] = v;
        }
        if (ins.kw === 'ENV') st.layers.push({ by: 'ENV ' + pairs.map(p => p.join('=')).join(' '), size: 0, empty: true });
        prevKey = hex(prevKey + ins.text, 16);
      } else if (ins.kw === 'CMD' || ins.kw === 'ENTRYPOINT') {
        const j = jsonForm(a);
        if (!j) warns.push(`JSONArgsRecommended: JSON arguments recommended for ${ins.kw} to prevent unintended behavior related to OS signals (line ${ins.ln})`);
        const v = j || ['/bin/sh', '-c', a];
        if (ins.kw === 'CMD') { st.cmd = v; st.cmdSet = true; } else { st.ep = v; if (!st.cmdSet) st.cmd = []; }
        st.layers.push({ by: ins.kw + ' ' + JSON.stringify(v), size: 0, empty: true });
      } else if (ins.kw === 'USER') { st.user = a.trim(); st.layers.push({ by: 'USER ' + st.user, size: 0, empty: true }); }
      else if (ins.kw === 'EXPOSE') { a.split(/\s+/).forEach(p => st.expose.push(/\//.test(p) ? p : p + '/tcp')); st.layers.push({ by: 'EXPOSE map[' + a + ']', size: 0, empty: true }); }
      else if (ins.kw === 'LABEL') (a.match(/(\S+?)=("[^"]*"|\S*)/g) || []).forEach(p => { const k = p.indexOf('='); st.labels[p.slice(0, k)] = p.slice(k + 1).replace(/^"|"$/g, ''); });
      else if (ins.kw === 'MAINTAINER') warns.push(`MaintainerDeprecated: Maintainer instruction is deprecated in favor of using label (line ${ins.ln})`);
      else if (ins.kw === 'HEALTHCHECK') {
        const [fl, rest] = flagsOf(a);
        if (/^NONE$/i.test(rest)) st.hc = { none: true };
        else {
          const m = rest.match(/^CMD\s+(.*)$/i);
          if (!m) { failure = `dockerfile parse error on line ${ins.ln}: Unknown type "${rest.split(/\s+/)[0]}" in HEALTHCHECK (try CMD)`; break; }
          const j = jsonForm(m[1]);
          st.hc = { test: j ? ['CMD'].concat(j) : ['CMD-SHELL', m[1]], interval: parseDur(fl.interval) || 30, timeout: parseDur(fl.timeout) || 30, start: parseDur(fl['start-period']) || 0, retries: +fl.retries || 3 };
          st.layers.push({ by: 'HEALTHCHECK &{' + JSON.stringify(st.hc.test) + '}', size: 0, empty: true });
        }
      }
      continue;
    }
    const label = `[${sLabel()}${++idx}/${stepCount}] ${ins.kw} ${a}`;
    if (ins.kw === 'WORKDIR') { st.workdir = norm(a.trim(), st.workdir); push(label, 0.1, 0, 'WORKDIR ' + st.workdir); continue; }
    if (ins.kw === 'COPY' || ins.kw === 'ADD') {
      const [fl, rest] = flagsOf(a);
      const parts = jsonForm(rest) || rest.split(/\s+/);
      const dest = parts.pop(), srcs = parts;
      if (!srcs.length) { failure = `dockerfile parse error on line ${ins.ln}: ${ins.kw} requires at least two arguments, but only one was provided. Destination could not be determined`; break; }
      let add = 0, inKey = '';
      if (fl.from) {
        const from = stages.find(s => s.name === fl.from);
        if (!from) { const b = baseInfo(fl.from); if (!b) { failure = `failed to resolve source metadata for ${normRef(fl.from).full}: pull access denied, repository does not exist or may require authorization`; break; } failure = `COPY --from=${fl.from} : seules les étapes nommées de ce Dockerfile sont modélisées par le simulateur`; break; }
        for (const s0 of srcs) {
          const s = norm(s0, from.workdir).replace(new RegExp('^' + (from.workdir === '/' ? '' : from.workdir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) + '/?'), '') || '.';
          if (/^dist$/.test(s)) { if (!from.content.dist) { failure = notFound(s0, from.workdir); break; } st.content.dist = true; add += 4.2; addFile(st, 'dist'); }
          else if (/^node_modules$/.test(s)) { if (from.content.nm === 'none') { failure = notFound(s0, from.workdir); break; } st.content.nm = from.content.nm; add += { prod: 38, host: 412, dev: 310 }[from.content.nm]; addFile(st, 'node_modules'); }
          else if (s === '.' || s === '') { st.content = contentFrom(from); add += 320; }
          else if (/^package(-lock)?\*?\.json$|^package\*\.json$/.test(s)) { addFile(st, 'package.json'); addFile(st, 'package-lock.json'); add += 0.01; }
          else if (from.content.files.includes(base(s))) { addFile(st, base(s)); add += 0.01; }
          else { failure = notFound(s0, from.workdir); break; }
        }
        if (failure) break;
        inKey = from.key;
      } else {
        for (const s0 of srcs) {
          const s = s0.replace(/^\.\//, '').replace(/\/$/, '') || '.';
          if (s === '.') { C.inc.forEach(e => addCtx(st, e)); add += C.size; inKey += C.sig.join(','); continue; }
          const re = new RegExp('^' + s.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*') + '$');
          const hits = C.inc.filter(e => re.test(e));
          if (!hits.length) { failure = notFound(s0); break; }
          hits.forEach(e => { addCtx(st, e); add += fsSize(L, host, ctx + '/' + e); inKey += C.sig.find(x => x.startsWith(e + '=')); });
        }
        if (failure) break;
      }
      if (fl.chown) st.chown = fl.chown;
      push(label, 0.2, add, `${ins.kw} ${fl.from ? '--from=' + fl.from + ' ' : ''}${srcs.join(' ')} ${dest} # buildkit`, inKey);
      continue;
    }
    if (ins.kw === 'RUN') {
      const [fl, rest] = flagsOf(a);
      if (!st.base.sh) { failure = `process "/bin/sh -c ${rest}" did not complete successfully: runc run failed: unable to start container process: error during container init: exec: "/bin/sh": stat /bin/sh: no such file or directory`; steps.push({ t: label, d: 0.1, err: true }); break; }
      let add = 0, dur = 0.4;
      const j = jsonForm(rest);
      for (const c of (j ? j.join(' ') : rest).split(/\s*(?:&&|;)\s*/)) {
        const r = runStep(st, c.trim(), fl);
        if (r.err) { failure = r.err; steps.push({ t: label, d: r.d || 1.2, err: true, log: r.log }); break; }
        add += r.add || 0; dur += r.d || 0;
      }
      if (failure) break;
      push(label, Math.round(dur * 10) / 10, add, 'RUN /bin/sh -c ' + rest + ' # buildkit');
    }
  }
  // ---- rendu BuildKit
  const out = [], pad = (t, d) => ' => ' + (t.length > 64 ? t.slice(0, 61) + '...' : t.padEnd(64)) + ' ' + d.toFixed(1) + 's';
  const warnBlock = () => warns.length ? ['', ' ' + warns.length + ' warning' + (warns.length > 1 ? 's' : '') + ' found (use docker --debug to expand):'].concat(warns.map(w => ' - ' + w)) : [];
  out.push(`[+] Building ${(total + 1.6).toFixed(1)}s (${steps.length + 5}/${steps.length + 5}) FINISHED${' '.repeat(26)}docker:default`);
  out.push(pad(`[internal] load build definition from ${base(dfPath)}`, 0));
  out.push(pad(`=> transferring dockerfile: ${src.length}B`, 0));
  let ctxShown = false;
  for (const s of steps) {
    if (s.meta && !out.some(x => x.includes('load .dockerignore'))) { out.push(pad(s.t, s.d)); out.push(pad('[internal] load .dockerignore', 0)); out.push(pad(`=> transferring context: ${C.pats ? C.pats.join('\n').length + 1 : 2}B`, 0)); continue; }
    if (s.ctx && !ctxShown) { ctxShown = true; out.push(pad('[internal] load build context', C.size / 120 + 0.1)); out.push(pad(`=> transferring context: ${dSize(C.size)}`, C.size / 120)); }
    out.push(pad((s.err ? 'ERROR ' : '') + s.t, s.d));
    if (s.log) s.log.split('\n').forEach((x, i) => out.push(x ? (0.31 + i * 0.07).toFixed(3) + ' ' + x : ''));
  }
  if (failure) {
    out.push('------');
    return { err: out.concat(warnBlock()).concat(['ERROR: failed to build: failed to solve: ' + failure]).join('\n') };
  }
  const fin = stages[stages.length - 1];
  const id = hex('img' + fin.key + JSON.stringify(fin.content) + fin.user + JSON.stringify(fin.env) + JSON.stringify(fin.hc) + JSON.stringify(fin.cmd), 64);
  out.push(pad('exporting to image', 1.9)); out.push(pad('=> exporting layers', 1.8)); out.push(' => => writing image sha256:' + id.slice(0, 40) + '...   0.0s');
  opt.tags.forEach(t => out.push(pad('=> naming to ' + normRef(t).full, 0)));
  const isApp = fin.content.dist || fin.content.files.includes('src');
  const img = {
    id, tags: [], size: Math.round(fin.size * 10) / 10, created: L.clock, os: fin.base.os, baseKey: fin.base.key, baseRef: fin.baseRef,
    layers: fin.layers, stages: stages.length, warns,
    config: { User: fin.user || '', Env: ['PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'].concat(fin.base.node ? ['NODE_VERSION=24.12.0'] : []).concat(Object.entries(fin.env).map(([k, v]) => k + '=' + v)), Cmd: fin.cmd, Entrypoint: fin.ep, WorkingDir: fin.workdir, ExposedPorts: fin.expose.reduce((o, p) => (o[p] = {}, o), {}), Healthcheck: fin.hc && !fin.hc.none ? fin.hc : null, Labels: fin.labels },
    content: fin.content, sh: fin.base.sh, app: isApp ? 'billetterie' : (fin.base.app || null), appVersion: fin.pkgVer || null, built: true,
  };
  for (const t of opt.tags) { const k = normRef(t).key; D.images.forEach(i => { i.tags = i.tags.filter(x => x !== k); }); }
  let res = D.images.find(i => i.id === id);
  if (res) res.tags = Array.from(new Set(res.tags.concat(opt.tags.map(t => normRef(t).key))));
  else { img.tags = opt.tags.map(t => normRef(t).key); D.images.push(img); res = img; }
  L.ev.push({ t: 'build', host, id, tags: res.tags.slice(), at: L.clock });
  return { out: '#0 building with "default" instance using docker driver\n\n' + out.concat(warnBlock()).join('\n'), image: res };
}
CT.parseDockerfile = parseDockerfile; CT.dockerBuild = dockerBuild; CT.buildContext = buildContext; CT.ignored = ignored; CT.parseDur = parseDur;
// =====================================================================================  moteur de conteneurs (Docker / Podman)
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
function baseImage(L, key, ago) {
  const b = BASES[key];
  return { id: hex('base' + key, 64), tags: [key], size: b.size, created: L.clock - (ago || 86400 * 9), os: b.os, baseKey: key, baseRef: key,
    layers: [{ by: '/bin/sh -c #(nop) ADD file:' + hex(key + 'rootfs', 40) + ' in / ', size: b.size }],
    config: { User: b.user, Env: ['PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'], Cmd: b.cmd, Entrypoint: b.ep, WorkingDir: '/', ExposedPorts: (b.expose || []).reduce((o, p) => (o[p] = {}, o), {}), Healthcheck: null, Labels: {} },
    content: { files: [], nm: 'none', dist: false, tools: b.tools.slice(), users: [] }, sh: b.sh, app: b.app || null, appVersion: null };
}
function regImage(repo, tag, meta) { // image de l'API billetterie telle que publiée dans Harbor
  return { id: hex('reg' + repo + tag, 64), tags: [repo + ':' + tag], size: meta.size || 204.6, created: meta.created || 0, os: 'alpine 3.23.2', baseKey: 'node:24-alpine', baseRef: 'node:24-alpine',
    layers: [{ by: 'FROM node:24-alpine', size: 166 }, { by: 'RUN /bin/sh -c npm ci --omit=dev # buildkit', size: 38 }, { by: 'COPY --from=build /app/dist ./dist # buildkit', size: 4.2 }, { by: 'USER node', size: 0, empty: true }],
    config: { User: meta.user || 'node', Env: ['PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', 'NODE_VERSION=24.12.0', 'NODE_ENV=production'], Cmd: ['node', 'dist/server.js'], Entrypoint: ['docker-entrypoint.sh'], WorkingDir: '/app', ExposedPorts: { '3000/tcp': {} }, Healthcheck: { test: ['CMD', 'wget', '-qO-', 'http://127.0.0.1:3000/healthz'], interval: 10, timeout: 3, start: 5, retries: 3 }, Labels: { 'org.opencontainers.image.version': tag } },
    content: { files: ['package.json', 'package-lock.json', 'node_modules', 'dist'], nm: 'prod', dist: true, tools: ['wget'], users: ['node'] }, sh: true, app: 'billetterie', appVersion: meta.app || tag };
}
CT.regImage = regImage;
function findImage(D, ref) {
  ref = String(ref || ''); if (!ref) return null;
  if (/^(sha256:)?[0-9a-f]{4,64}$/.test(ref)) { const h = ref.replace(/^sha256:/, ''); const i = D.images.find(x => x.id.startsWith(h)); if (i) return i; }
  const n = normRef(ref); const k = ALIAS[n.key] && D.images.some(i => i.tags.includes(ALIAS[n.key])) ? ALIAS[n.key] : n.key;
  return D.images.find(i => i.tags.includes(k)) || null;
}
// Résolution d'une référence distante : catalogue public, Harbor ou rien
function remoteLookup(L, ref) {
  const n = normRef(ref);
  if (n.remote && n.repo.startsWith('registry.aurora.local/')) {
    const r = L.registry[n.repo]; const e = r && r[n.tag];
    if (!e) return { err: r ? 'manifest unknown' : 'repository not found' };
    return { img: e.img ? clone(e.img) : regImage(n.repo, n.tag, e), digest: e.digest };
  }
  if (n.remote) return { err: 'no such host' };
  const b = baseInfo(ref);
  if (!b) return { err: 'denied' };
  const img = baseImage(L, b.key); img.tags = [n.key === b.key ? b.key : n.key]; if (n.key !== b.key) img.tags.push(b.key);
  return { img, digest: hex('digest' + b.key, 64) };
}
function pullInto(L, D, ref) { // renvoie { img, out } ou { err }
  const n = normRef(ref), r = remoteLookup(L, ref);
  const isPodman = D.kind === 'podman';
  if (r.err) {
    if (isPodman) return { err: `Error: initializing source docker://${n.full}: reading manifest ${n.tag} in ${n.full.replace(/:[^:/]+$/, '')}: ${r.err === 'denied' ? 'requested access to the resource is denied' : 'manifest unknown'}` };
    if (r.err === 'no such host') return { err: `Error response from daemon: Get "https://${n.repo.split('/')[0]}/v2/": dial tcp: lookup ${n.repo.split('/')[0]} on 10.20.0.10:53: no such host` };
    if (n.remote) return { err: `Error response from daemon: manifest for ${n.repo}:${n.tag} not found: manifest unknown: manifest unknown` };
    return { err: `Error response from daemon: pull access denied for ${n.repo}, repository does not exist or may require 'docker login': denied: requested access to the resource is denied` };
  }
  const have = D.images.find(i => i.id === r.img.id);
  if (have) { have.tags = Array.from(new Set(have.tags.concat(r.img.tags))); return { img: have, out: '', cached: true }; }
  r.img.created = r.img.created || L.clock - 86400 * 9; D.images.push(r.img);
  if (BASES[r.img.baseKey] && r.img.tags.includes(r.img.baseKey) && !D.pulled.includes(r.img.baseKey)) D.pulled.push(r.img.baseKey);
  const layers = Math.max(2, Math.min(7, Math.round(r.img.size / 40)));
  const ids = []; for (let i = 0; i < layers; i++) ids.push(hex(ref + 'layer' + i, 12));
  const out = isPodman
    ? `Trying to pull ${n.full}...\nGetting image source signatures\n` + ids.map(x => 'Copying blob ' + x + ' done   | ').join('\n') + `\nCopying config ${r.img.id.slice(0, 12)} done   | \nWriting manifest to image destination\n${r.img.id}`
    : `${n.tag}: Pulling from ${n.remote ? n.repo : (n.repo.includes('/') ? n.repo : 'library/' + n.repo)}\n` + ids.map(x => x + ': Pull complete').join('\n') + `\nDigest: sha256:${r.digest}\nStatus: Downloaded newer image for ${n.remote ? n.repo + ':' + n.tag : n.key}\n${n.full}`;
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
function containerFile(L, host, c, p) { // lecture d'un fichier vu depuis le conteneur
  const m = mountAt(c, p);
  if (m && m.type === 'bind') return fsRead(L, host, m.src + p.slice(m.dst.length));
  if (m && m.type === 'secret') return m.content;
  if (p === '/etc/os-release') { const os = c.os || ''; return /alpine/.test(os) ? 'NAME="Alpine Linux"\nID=alpine\nVERSION_ID=' + os.split(' ')[1] + '\nPRETTY_NAME="Alpine Linux v3.23"\n' : 'PRETTY_NAME="Debian GNU/Linux ' + (/13/.test(os) ? '13 (trixie)' : '12 (bookworm)') + '"\nID=debian\n'; }
  if (p === '/etc/hostname') return c.id.slice(0, 12) + '\n';
  return null;
}
CT.containerFile = containerFile; CT.envOf = envOf;
const CUSER = (img, c) => c.user || img.config.User || 'root';
function uidOf(u) { if (!u || u === 'root' || u === '0') return 0; if (/^\d+/.test(u)) return +u.split(':')[0]; return { node: 1000, nginx: 101, postgres: 70, nonroot: 65532 }[u] || 1001; }
CT.uidOf = uidOf;

// Comportement applicatif d'un conteneur au démarrage : état, code de sortie, journaux
function evalContainer(L, host, D, c) {
  const img = D.images.find(i => i.id === c.imageId);
  c.os = img ? img.os : '';
  const env = envOf(img, c), logs = [], app = img && img.app;
  const cmd = c.cmd && c.cmd.length ? c.cmd : (img.config.Cmd || []);
  const done = (code, lines) => { c.state = 'exited'; c.exitCode = code; c.logs = (c.logs || []).concat(lines); c.finished = L.clock; };
  c.state = 'running'; c.exitCode = 0; c.started = L.clock; c.logs = c.logs || [];
  if (c.cmd && c.cmd.length && !['billetterie', 'nginx', 'postgres'].includes(app) || (c.cmd && c.cmd.length && /^(sh|echo|cat|id|env|ls|true|sleep|wget|curl|uname)$/.test(c.cmd[0]))) {
    const r = oneShot(L, host, c, img, c.cmd);
    if (r.sleep) { c.logs.push(''); return; }
    return done(r.code, r.out ? r.out.split('\n') : []);
  }
  if (app === 'nginx') {
    if (c.readOnly && !mountAt(c, '/var/cache/nginx')) return done(1, ['/docker-entrypoint.sh: /docker-entrypoint.d/ is not empty, will attempt to perform configuration', '2026/12/16 08:12:03 [emerg] 1#1: mkdir() "/var/cache/nginx/client_temp" failed (30: Read-only file system)', 'nginx: [emerg] mkdir() "/var/cache/nginx/client_temp" failed (30: Read-only file system)']);
    c.logs.push('/docker-entrypoint.sh: /docker-entrypoint.d/ is not empty, will attempt to perform configuration', '/docker-entrypoint.sh: Looking for shell scripts in /docker-entrypoint.d/', '/docker-entrypoint.sh: Launching /docker-entrypoint.d/10-listen-on-ipv6-by-default.sh', '10-listen-on-ipv6-by-default.sh: info: Getting the checksum of /etc/nginx/conf.d/default.conf', '10-listen-on-ipv6-by-default.sh: info: Enabled listen on IPv6 in /etc/nginx/conf.d/default.conf', '/docker-entrypoint.sh: Configuration complete; ready for start up', '2026/12/16 08:12:03 [notice] 1#1: using the "epoll" event method', '2026/12/16 08:12:03 [notice] 1#1: nginx/1.30.0', '2026/12/16 08:12:03 [notice] 1#1: start worker processes');
    return;
  }
  if (app === 'postgres') {
    const vol = (c.mounts || []).find(m => m.dst === '/var/lib/postgresql/data' && m.type === 'volume');
    const v = vol && D.volumes.find(x => x.name === vol.src);
    let pwd = env.POSTGRES_PASSWORD;
    if (!pwd && env.POSTGRES_PASSWORD_FILE) { const f = containerFile(L, host, c, env.POSTGRES_PASSWORD_FILE); pwd = f == null ? null : f.trim(); if (f == null) return done(1, [`/usr/local/bin/docker-entrypoint.sh: line 23: ${env.POSTGRES_PASSWORD_FILE}: No such file or directory`]); }
    if (v && v.pg) { c.pgpass = v.pg.pass; c.logs.push('', 'PostgreSQL Database directory appears to contain a database; Skipping initialization', ''); }
    else {
      if (!pwd && env.POSTGRES_HOST_AUTH_METHOD !== 'trust') return done(1, ['Error: Database is uninitialized and superuser password is not specified.', '       You must specify POSTGRES_PASSWORD to a non-empty value for the', '       superuser. For example, "-e POSTGRES_PASSWORD=password" on "docker run".', '', '       You may also use "POSTGRES_HOST_AUTH_METHOD=trust" to allow all', '       connections without a password. This is *not* recommended.', '', '       See PostgreSQL documentation about "trust":', '       https://www.postgresql.org/docs/current/auth-trust.html']);
      c.pgpass = pwd || '';
      c.logs.push('The files belonging to this database system will be owned by user "postgres".', 'This user must also own the server process.', '', 'The database cluster will be initialized with locale "en_US.utf8".', 'fixing permissions on existing directory /var/lib/postgresql/data ... ok', 'creating subdirectories ... ok', 'Success. You can now start the database server using:', '', 'PostgreSQL init process complete; ready for start up.', '');
      if (v) v.pg = { pass: c.pgpass, db: env.POSTGRES_DB || env.POSTGRES_USER || 'postgres', user: env.POSTGRES_USER || 'postgres' };
    }
    c.pgdb = env.POSTGRES_DB || env.POSTGRES_USER || 'postgres'; c.pguser = env.POSTGRES_USER || 'postgres';
    c.logs.push('2026-12-16 08:14:51.118 UTC [1] LOG:  starting PostgreSQL 17.7 on x86_64-pc-linux-musl, compiled by gcc (Alpine 15.2.0) 15.2.0, 64-bit', '2026-12-16 08:14:51.120 UTC [1] LOG:  listening on IPv4 address "0.0.0.0", port 5432', '2026-12-16 08:14:51.131 UTC [1] LOG:  database system is ready to accept connections');
    return;
  }
  if (app === 'billetterie') {
    const ver = img.appVersion || '1.4.0', A = APPS[ver] || APPS['1.5.0'];
    const runsNode = cmd.join(' ').match(/dist\/server\.js|npm (run )?start|^node$/) || (img.config.Entrypoint || []).join(' ').includes('node');
    if (!img.content.dist) return done(1, ['node:internal/modules/cjs/loader:1386', '  throw err;', '  ^', '', `Error: Cannot find module '${img.config.WorkingDir || '/app'}/dist/server.js'`, '    at Function._resolveFilename (node:internal/modules/cjs/loader:1383:15)', '  code: \'MODULE_NOT_FOUND\',', '  requireStack: []', '}', '', 'Node.js v24.12.0']);
    if (!runsNode) return done(0, []);
    if (img.content.nm === 'none') return done(1, [`Error [ERR_MODULE_NOT_FOUND]: Cannot find package 'fastify' imported from ${img.config.WorkingDir || '/app'}/dist/server.js`, '', 'Node.js v24.12.0']);
    for (const k of A.needs) if (!env[k] && !(env[k + '_FILE'] && containerFile(L, host, c, env[k + '_FILE']) != null)) {
      return done(1, ['file:///app/dist/server.js:5', '  if (!process.env[k] && !process.env[k + \'_FILE\']) throw new Error(k + \' is not set\');', '                                                       ^', '', `Error: ${k} is not set`, '    at file:///app/dist/server.js:5:56', '    at ModuleJob.run (node:internal/modules/esm/module_job:343:25)', '', 'Node.js v24.12.0']);
    }
    c.appVer = ver;
    c.logs.push(JSON.stringify({ level: 30, time: 1797401643000, pid: 1, hostname: c.id.slice(0, 12), msg: 'Server listening at http://0.0.0.0:3000' }), JSON.stringify({ level: 30, time: 1797401643004, pid: 1, msg: `aurora-billetterie ${ver} démarrée (NODE_ENV=${env.NODE_ENV || 'development'})` }));
    const db = dbCheck(L, host, D, c, env);
    if (!db.ok) c.logs.push(JSON.stringify({ level: 50, time: 1797401645000, pid: 1, msg: 'readyz: base injoignable', err: db.err }));
    return;
  }
  // image sans application connue : la commande par défaut se termine aussitôt
  const r = oneShot(L, host, c, img, cmd);
  if (r.sleep) return;
  done(r.code, r.out ? r.out.split('\n') : []);
}
function oneShot(L, host, c, img, cmd) {
  const w = cmd.join(' ').replace(/^\/bin\/sh -c |^sh -c /, '');
  if (/^(sh|\/bin\/sh|bash|node)$/.test(w)) return c.tty ? { sleep: true } : { code: 0, out: '' };
  if (/^sleep\b|tail -f/.test(w)) return { sleep: true };
  if (/^echo /.test(w)) return { code: 0, out: w.slice(5).replace(/^["']|["']$/g, '') };
  if (/^cat \/etc\/os-release/.test(w)) return { code: 0, out: containerFile(L, host, c, '/etc/os-release').trimEnd() };
  if (/^id$/.test(w)) { const u = uidOf(CUSER(img, c)); return { code: 0, out: `uid=${u}(${u === 0 ? 'root' : CUSER(img, c).replace(/^\d+$/, 'u' + u)}) gid=${u}(${u === 0 ? 'root' : 'node'})` }; }
  if (/^whoami$/.test(w)) return { code: 0, out: uidOf(CUSER(img, c)) === 0 ? 'root' : CUSER(img, c) };
  if (/^uname/.test(w)) return { code: 0, out: /-a/.test(w) ? 'Linux ' + c.id.slice(0, 12) + ' 6.12.57+deb13-amd64 #1 SMP PREEMPT_DYNAMIC Debian 6.12.57-1 (2025-11-05) x86_64 Linux' : /-r/.test(w) ? '6.12.57+deb13-amd64' : /-m/.test(w) ? 'x86_64' : 'Linux' };
  if (/^(wget|curl)\b/.test(w)) { const m = w.match(/https?:\/\/\S+/); return { code: 0, out: m ? 'Connecting to ' + m[0].split('/')[2] : '' }; }
  if (!img.sh && /^\/bin\/sh/.test(cmd[0] || '')) return { code: 127, out: 'exec /bin/sh: no such file or directory' };
  return { code: 0, out: '' };
}
// Joignabilité de la base pour l'API (DNS, réseau, mot de passe)
function dbCheck(L, host, D, c, env) {
  const h = env.DB_HOST, pwd = env.DB_PASSWORD || (env.DB_PASSWORD_FILE ? (containerFile(L, host, c, env.DB_PASSWORD_FILE) || '').trim() : '');
  const nets = Object.keys(c.nets || {});
  if (h === 'localhost' || h === '127.0.0.1') return { ok: false, err: 'connect ECONNREFUSED 127.0.0.1:5432' };
  if (h === CT.DB.recette) {
    if (!nets.some(n => { const N = D.networks.find(x => x.name === n); return N && !N.internal && N.driver !== 'null'; })) return { ok: false, err: `getaddrinfo EAI_AGAIN ${h}` };
    return pwd === CT.DB.rpwd ? { ok: true } : { ok: false, err: 'password authentication failed for user "billetterie"' };
  }
  if (h === CT.DB.host) return { ok: false, err: `connect ETIMEDOUT ${CT.DB.ip}:5432` };
  const peer = D.containers.find(x => x.state === 'running' && x !== c && (x.name === h || (x.aliases || []).includes(h)) && Object.keys(x.nets || {}).some(n => nets.includes(n) && n !== 'bridge'));
  if (!peer) return { ok: false, err: `getaddrinfo ENOTFOUND ${h}` };
  const pimg = D.images.find(i => i.id === peer.imageId);
  if (!pimg || pimg.app !== 'postgres') return { ok: false, err: `connect ECONNREFUSED ${peer.ip || '172.18.0.2'}:5432` };
  if (pwd !== peer.pgpass) return { ok: false, err: `password authentication failed for user "${env.DB_USER || 'billetterie'}"` };
  return { ok: true };
}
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
function probe(L, host, D, c, img, test) {
  const shell = test[0] === 'CMD-SHELL', cmd = shell ? test[1] : test.slice(1).join(' ');
  if (shell && !img.sh) return { code: -1, out: 'OCI runtime exec failed: exec failed: unable to start container process: exec: "/bin/sh": stat /bin/sh: no such file or directory: unknown' };
  const first = cmd.trim().split(/\s+/)[0].replace(/^.*\//, '');
  const tools = img.content.tools.concat(img.content.nm !== 'none' || BASES[img.baseKey] && BASES[img.baseKey].node ? ['node'] : []);
  if (first === 'pg_isready') return img.app === 'postgres' ? { code: 0, out: '/var/run/postgresql:5432 - accepting connections' } : { code: 127, out: (shell ? '/bin/sh: ' : '') + 'pg_isready: not found' };
  if (!tools.includes(first) && !(first === 'node' && img.app === 'billetterie')) return { code: 127, out: shell ? `/bin/sh: ${first}: not found` : `OCI runtime exec failed: exec failed: unable to start container process: exec: "${first}": executable file not found in $PATH: unknown` };
  const m = cmd.match(/https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(?::(\d+))?(\/[^\s'"|]*)?/);
  if (!m) return { code: 0, out: '' };
  const res = httpIn(L, host, D, c, img, +(m[2] || 80), m[3] || '/');
  if (first === 'curl') {
    if (res.code === 0) return { code: 7, out: `curl: (7) Failed to connect to ${m[1]} port ${m[2] || 80} after 0 ms: Couldn't connect to server` };
    if (res.code >= 400 && /\s-[a-zA-Z]*f|--fail/.test(cmd)) return { code: 22, out: `curl: (22) The requested URL returned error: ${res.code}` };
    return { code: 0, out: res.body };
  }
  if (first === 'wget') {
    if (res.code === 0) return { code: 4, out: `wget: can't connect to remote host (127.0.0.1): Connection refused` };
    if (res.code >= 400) return { code: 8, out: `wget: server returned error: HTTP/1.1 ${res.code} ${res.code === 404 ? 'Not Found' : 'Service Unavailable'}` };
    return { code: 0, out: res.body };
  }
  return { code: 0, out: '' };
}
// Réponse HTTP d'un conteneur sur son port interne
function httpIn(L, host, D, c, img, port, path) {
  if (!c || c.state !== 'running') return { code: 0 };
  img = img || D.images.find(i => i.id === c.imageId);
  if (img.app === 'nginx') {
    if (port !== 80) return { code: 0 };
    const p = path === '/' ? '/index.html' : path;
    const m = mountAt(c, '/usr/share/nginx/html');
    if (m) { const body = fsRead(L, host, m.src + p); return body == null ? { code: 404, body: '<html>\r\n<head><title>404 Not Found</title></head>\r\n<body>\r\n<center><h1>404 Not Found</h1></center>\r\n<hr><center>nginx/1.30.0</center>\r\n</body>\r\n</html>', server: 'nginx/1.30.0' } : { code: 200, body: body.trimEnd(), server: 'nginx/1.30.0', type: 'text/html' }; }
    return p === '/index.html' ? { code: 200, body: '<!DOCTYPE html>\n<html>\n<head>\n<title>Welcome to nginx!</title>\n…\n<h1>Welcome to nginx!</h1>', server: 'nginx/1.30.0', type: 'text/html' } : { code: 404, body: '404 Not Found', server: 'nginx/1.30.0' };
  }
  if (img.app === 'billetterie') {
    if (port !== 3000) return { code: 0 };
    if (path === '/healthz') return { code: 200, body: '{"status":"ok","version":"' + (c.appVer || img.appVersion) + '"}', type: 'application/json' };
    if (path === '/readyz') { const db = dbCheck(L, host, D, c, envOf(img, c)); return db.ok ? { code: 200, body: '{"status":"ready"}', type: 'application/json' } : { code: 503, body: '{"status":"db unavailable"}', type: 'application/json' }; }
    return { code: 404, body: '{"message":"Route GET:' + path + ' not found","error":"Not Found","statusCode":404}', type: 'application/json' };
  }
  return { code: 0 };
}
CT.health = health; CT.httpIn = httpIn; CT.dbCheck = dbCheck; CT.evalContainer = evalContainer;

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
    return { err: D.kind === 'podman' ? `Error: creating container storage: the container name "${name}" is already in use by ${o.id}. You have to remove that container to be able to reuse that name: that name is already in use, or use --replace to instruct Podman to do so.` : `docker: Error response from daemon: Conflict. The container name "/${name}" is already in use by container "${o.id}". You have to remove (or rename) that container to be able to reuse that name.\n\nRun 'docker run --help' for more information` };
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
    if (D.kind === 'podman' && hp < 1024) return { err: `Error: rootlessport cannot expose privileged port ${hp}, you can add 'net.ipv4.ip_unprivileged_port_start=${hp}' to /etc/sysctl.conf (currently 1024), or choose a larger port number (>= 1024): listen tcp 0.0.0.0:${hp}: bind: permission denied` };
    if (inUse.includes(hp)) return { err: `docker: Error response from daemon: failed to set up container networking: driver failed programming external connectivity on endpoint ${name} (${hex(name + 'ep', 64)}): Bind for ${p.ip || '0.0.0.0'}:${hp} failed: port is already allocated\n\nRun 'docker run --help' for more information`, created: c };
    c.ports.push({ ip: p.ip || '0.0.0.0', host: hp, cont: p.cont, proto: p.proto || 'tcp' }); inUse.push(hp);
  }
  D.containers.push(c);
  const nets = spec.networks && spec.networks.length ? spec.networks : [spec.network || 'bridge'];
  for (const n of nets) { const nn = typeof n === 'string' ? n : n.name; if (!D.networks.some(x => x.name === nn)) { D.containers.pop(); return { err: `docker: Error response from daemon: failed to set up container networking: network ${nn} not found\n\nRun 'docker run --help' for more information` }; } connect(D, c, nn, [name].concat(typeof n === 'string' ? [] : n.aliases || [])); }
  evalContainer(L, host, D, c);
  if (c.state === 'exited' && c.rm) D.containers = D.containers.filter(x => x !== c);
  L.ev.push({ t: 'run', host, eng: D.kind, name, image: spec.image, at: L.clock });
  return { c };
}
CT.runContainer = runContainer; CT.newNetwork = newNetwork; CT.connect = connect; CT.newEngine = newEngine; CT.baseImage = baseImage;

// Accès HTTP depuis l'hôte (curl sur build01)
function hostHttp(L, host, url) {
  const m = String(url).match(/^(https?):\/\/([^/:]+)(?::(\d+))?(\/[^\s]*)?$/);
  if (!m) return { curlErr: 3, msg: `curl: (3) URL rejected: Malformed input to a URL function` };
  const [, scheme, h, portS, path0] = m, path = path0 || '/', port = +(portS || (scheme === 'https' ? 443 : 80));
  if (host === 'build01') {
    for (const D of [L.docker.build01, L.podman]) {
      if (['localhost', '127.0.0.1', 'build01', '10.20.0.61', '0.0.0.0'].includes(h)) {
        const c = D.containers.find(x => x.state === 'running' && (x.ports || []).some(p => p.host === port && (p.ip === '0.0.0.0' || p.ip === '127.0.0.1' || h === p.ip)));
        if (c) { const p = c.ports.find(pp => pp.host === port); const r = httpIn(L, host, D, c, null, p.cont, path); if (r.code) return Object.assign({ port, h, path }, r); return { curlErr: 56, msg: 'curl: (56) Recv failure: Connection reset by peer' }; }
      }
      const c2 = D.containers.find(x => x.state === 'running' && Object.values(x.nets || {}).some(n => n.ip === h));
      if (c2) { const r = httpIn(L, host, D, c2, null, port, path); if (r.code) return Object.assign({ port, h, path }, r); }
    }
    if (['localhost', '127.0.0.1', 'build01', '0.0.0.0'].includes(h)) return { curlErr: 7, msg: `curl: (7) Failed to connect to ${h} port ${port} after 0 ms: Couldn't connect to server` };
    return { curlErr: 6, msg: `curl: (6) Could not resolve host: ${h}` };
  }
  return CT.k8sHttp ? CT.k8sHttp(L, h, port, path, scheme) : { curlErr: 6, msg: `curl: (6) Could not resolve host: ${h}` };
}
CT.hostHttp = hostHttp;

// Scan Trivy d'une image (vulnérabilités OS de la base + dépendances npm présentes dans l'image)
function scan(img) {
  const b = BASES[img.baseKey] || BASES['node:24-alpine'];
  const os = (b.vos || []).map(v => v.slice());
  const npm = ['dev', 'host'].includes(img.content.nm) ? NPM_VULNS.map(v => v.slice()) : [];
  return { os, npm, osName: img.os, low: b.low || 0, med: b.med || 0 };
}
CT.scan = scan;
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
  L.ev.push({ t: 'compose-up', host, proj: P, at: L.clock });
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
// =====================================================================================  Kubernetes : types, schémas, magasin d'objets
const KINDS = {
  Namespace: { av: 'v1', pl: 'namespaces', sh: ['ns', 'namespace', 'namespaces'], ns: false, grp: '' },
  Node: { av: 'v1', pl: 'nodes', sh: ['no', 'node', 'nodes'], ns: false, grp: '' },
  Pod: { av: 'v1', pl: 'pods', sh: ['po', 'pod', 'pods'], ns: true, grp: '' },
  Service: { av: 'v1', pl: 'services', sh: ['svc', 'service', 'services'], ns: true, grp: '' },
  ConfigMap: { av: 'v1', pl: 'configmaps', sh: ['cm', 'configmap', 'configmaps'], ns: true, grp: '' },
  Secret: { av: 'v1', pl: 'secrets', sh: ['secret', 'secrets'], ns: true, grp: '' },
  ServiceAccount: { av: 'v1', pl: 'serviceaccounts', sh: ['sa', 'serviceaccount', 'serviceaccounts'], ns: true, grp: '' },
  Endpoints: { av: 'v1', pl: 'endpoints', sh: ['ep', 'endpoints'], ns: true, grp: '', virtual: true },
  Event: { av: 'v1', pl: 'events', sh: ['ev', 'event', 'events'], ns: true, grp: '', virtual: true },
  Deployment: { av: 'apps/v1', pl: 'deployments', sh: ['deploy', 'deployment', 'deployments'], ns: true, grp: 'apps' },
  ReplicaSet: { av: 'apps/v1', pl: 'replicasets', sh: ['rs', 'replicaset', 'replicasets'], ns: true, grp: 'apps' },
  DaemonSet: { av: 'apps/v1', pl: 'daemonsets', sh: ['ds', 'daemonset', 'daemonsets'], ns: true, grp: 'apps' },
  Ingress: { av: 'networking.k8s.io/v1', pl: 'ingresses', sh: ['ing', 'ingress', 'ingresses'], ns: true, grp: 'networking.k8s.io' },
  IngressClass: { av: 'networking.k8s.io/v1', pl: 'ingressclasses', sh: ['ingressclass', 'ingressclasses'], ns: false, grp: 'networking.k8s.io' },
  NetworkPolicy: { av: 'networking.k8s.io/v1', pl: 'networkpolicies', sh: ['netpol', 'networkpolicy', 'networkpolicies'], ns: true, grp: 'networking.k8s.io' },
  Role: { av: 'rbac.authorization.k8s.io/v1', pl: 'roles', sh: ['role', 'roles'], ns: true, grp: 'rbac.authorization.k8s.io' },
  RoleBinding: { av: 'rbac.authorization.k8s.io/v1', pl: 'rolebindings', sh: ['rolebinding', 'rolebindings'], ns: true, grp: 'rbac.authorization.k8s.io' },
  ClusterRole: { av: 'rbac.authorization.k8s.io/v1', pl: 'clusterroles', sh: ['clusterrole', 'clusterroles'], ns: false, grp: 'rbac.authorization.k8s.io' },
  ClusterRoleBinding: { av: 'rbac.authorization.k8s.io/v1', pl: 'clusterrolebindings', sh: ['clusterrolebinding', 'clusterrolebindings'], ns: false, grp: 'rbac.authorization.k8s.io' },
  HorizontalPodAutoscaler: { av: 'autoscaling/v2', pl: 'horizontalpodautoscalers', sh: ['hpa', 'horizontalpodautoscaler', 'horizontalpodautoscalers'], ns: true, grp: 'autoscaling' },
  PodDisruptionBudget: { av: 'policy/v1', pl: 'poddisruptionbudgets', sh: ['pdb', 'poddisruptionbudget', 'poddisruptionbudgets'], ns: true, grp: 'policy' },
};
function kindOf(word) {
  const w = String(word || '').toLowerCase().split('.')[0];
  return Object.keys(KINDS).find(k => KINDS[k].sh.includes(w)) || null;
}
CT.KINDS = KINDS; CT.kindOf = kindOf;
// Schémas (sous-ensemble fidèle) pour la validation stricte des champs, comme le serveur d'API
const S_ANY = '*', S_META = { name: 1, namespace: 1, labels: S_ANY, annotations: S_ANY, generateName: 1, uid: 1, resourceVersion: 1, creationTimestamp: 1, generation: 1, ownerReferences: S_ANY, managedFields: S_ANY, finalizers: S_ANY };
const S_PROBE = { httpGet: { path: 1, port: 1, scheme: 1, host: 1, httpHeaders: S_ANY }, tcpSocket: { port: 1, host: 1 }, exec: { command: S_ANY }, grpc: S_ANY, initialDelaySeconds: 1, periodSeconds: 1, timeoutSeconds: 1, failureThreshold: 1, successThreshold: 1, terminationGracePeriodSeconds: 1 };
const S_CSC = { runAsNonRoot: 1, runAsUser: 1, runAsGroup: 1, allowPrivilegeEscalation: 1, readOnlyRootFilesystem: 1, privileged: 1, capabilities: { drop: S_ANY, add: S_ANY }, seccompProfile: { type: 1, localhostProfile: 1 }, procMount: 1, seLinuxOptions: S_ANY, appArmorProfile: S_ANY };
const S_REF = { name: 1, key: 1, optional: 1 };
const S_CONT = { name: 1, image: 1, imagePullPolicy: 1, command: S_ANY, args: S_ANY, ports: [{ containerPort: 1, name: 1, protocol: 1, hostPort: 1 }],
  env: [{ name: 1, value: 1, valueFrom: { configMapKeyRef: S_REF, secretKeyRef: S_REF, fieldRef: { fieldPath: 1, apiVersion: 1 }, resourceFieldRef: S_ANY } }],
  envFrom: [{ configMapRef: { name: 1, optional: 1 }, secretRef: { name: 1, optional: 1 }, prefix: 1 }], resources: { requests: S_ANY, limits: S_ANY, claims: S_ANY },
  readinessProbe: S_PROBE, livenessProbe: S_PROBE, startupProbe: S_PROBE, securityContext: S_CSC, volumeMounts: [{ name: 1, mountPath: 1, readOnly: 1, subPath: 1 }],
  workingDir: 1, lifecycle: S_ANY, terminationMessagePath: 1, terminationMessagePolicy: 1, stdin: 1, tty: 1, restartPolicy: 1, resizePolicy: S_ANY };
const S_PODSPEC = { containers: [S_CONT], initContainers: [S_CONT], volumes: [{ name: 1, configMap: S_ANY, secret: S_ANY, emptyDir: S_ANY, persistentVolumeClaim: S_ANY, projected: S_ANY, hostPath: S_ANY }],
  securityContext: { runAsNonRoot: 1, runAsUser: 1, runAsGroup: 1, fsGroup: 1, seccompProfile: { type: 1, localhostProfile: 1 }, supplementalGroups: S_ANY, sysctls: S_ANY, fsGroupChangePolicy: 1, seLinuxOptions: S_ANY, appArmorProfile: S_ANY },
  serviceAccountName: 1, serviceAccount: 1, automountServiceAccountToken: 1, nodeSelector: S_ANY, affinity: S_ANY, tolerations: S_ANY, topologySpreadConstraints: S_ANY, restartPolicy: 1, terminationGracePeriodSeconds: 1,
  dnsPolicy: 1, imagePullSecrets: S_ANY, priorityClassName: 1, hostNetwork: 1, hostPID: 1, hostIPC: 1, enableServiceLinks: 1, schedulerName: 1, nodeName: 1 };
const S_SEL = { matchLabels: S_ANY, matchExpressions: S_ANY };
const S_PEER = [{ podSelector: S_SEL, namespaceSelector: S_SEL, ipBlock: { cidr: 1, except: S_ANY } }];
const S_TOP = { apiVersion: 1, kind: 1, metadata: S_META, status: S_ANY };
const SCHEMA = {
  Namespace: { spec: S_ANY },
  Deployment: { spec: { replicas: 1, selector: S_SEL, template: { metadata: S_META, spec: S_PODSPEC }, strategy: { type: 1, rollingUpdate: { maxSurge: 1, maxUnavailable: 1 } }, revisionHistoryLimit: 1, progressDeadlineSeconds: 1, minReadySeconds: 1, paused: 1 } },
  Pod: { spec: S_PODSPEC },
  Service: { spec: { type: 1, selector: S_ANY, ports: [{ name: 1, port: 1, targetPort: 1, protocol: 1, nodePort: 1, appProtocol: 1 }], clusterIP: 1, clusterIPs: S_ANY, sessionAffinity: 1, externalTrafficPolicy: 1, internalTrafficPolicy: 1, loadBalancerIP: 1, ipFamilyPolicy: 1, ipFamilies: S_ANY, trafficDistribution: 1 } },
  ConfigMap: { data: S_ANY, binaryData: S_ANY, immutable: 1 },
  Secret: { data: S_ANY, stringData: S_ANY, type: 1, immutable: 1 },
  ServiceAccount: { automountServiceAccountToken: 1, imagePullSecrets: S_ANY, secrets: S_ANY },
  Ingress: { spec: { ingressClassName: 1, defaultBackend: S_ANY, tls: [{ hosts: S_ANY, secretName: 1 }], rules: [{ host: 1, http: { paths: [{ path: 1, pathType: 1, backend: { service: { name: 1, port: { number: 1, name: 1 } }, resource: S_ANY } }] } }] } },
  NetworkPolicy: { spec: { podSelector: S_SEL, policyTypes: S_ANY, ingress: [{ from: S_PEER, ports: [{ port: 1, protocol: 1, endPort: 1 }] }], egress: [{ to: S_PEER, ports: [{ port: 1, protocol: 1, endPort: 1 }] }] } },
  Role: { rules: [{ apiGroups: S_ANY, resources: S_ANY, verbs: S_ANY, resourceNames: S_ANY }] },
  ClusterRole: { rules: [{ apiGroups: S_ANY, resources: S_ANY, verbs: S_ANY, resourceNames: S_ANY, nonResourceURLs: S_ANY }], aggregationRule: S_ANY },
  RoleBinding: { roleRef: { apiGroup: 1, kind: 1, name: 1 }, subjects: [{ kind: 1, name: 1, namespace: 1, apiGroup: 1 }] },
  ClusterRoleBinding: { roleRef: { apiGroup: 1, kind: 1, name: 1 }, subjects: [{ kind: 1, name: 1, namespace: 1, apiGroup: 1 }] },
  HorizontalPodAutoscaler: { spec: { scaleTargetRef: { apiVersion: 1, kind: 1, name: 1 }, minReplicas: 1, maxReplicas: 1, metrics: S_ANY, behavior: S_ANY } },
  PodDisruptionBudget: { spec: { selector: S_SEL, minAvailable: 1, maxUnavailable: 1, unhealthyPodEvictionPolicy: 1 } },
  IngressClass: { spec: { controller: 1, parameters: S_ANY } },
};
function unknownFields(v, s, path, out) {
  if (s === S_ANY || s === 1 || v == null) return out;
  if (Array.isArray(s)) { if (Array.isArray(v)) v.forEach((x, i) => unknownFields(x, s[0], path + '[' + i + ']', out)); return out; }
  if (!isObj(v)) return out;
  for (const k of Object.keys(v)) { if (!(k in s)) out.push(`unknown field "${path ? path + '.' : ''}${k}"`); else unknownFields(v[k], s[k], (path ? path + '.' : '') + k, out); }
  return out;
}
const okey = (kind, ns, name) => KINDS[kind] && KINDS[kind].ns ? ns + '/' + name : name;
function kget(L, kind, ns, name) { const t = L.k8s.o[kind]; return t ? t[okey(kind, ns, name)] || null : null; }
function klist(L, kind, ns) { const t = L.k8s.o[kind] || {}; return Object.values(t).filter(o => !ns || !KINDS[kind].ns || o.metadata.namespace === ns).sort((a, b) => (a.metadata.namespace || '').localeCompare(b.metadata.namespace || '') || a.metadata.name.localeCompare(b.metadata.name)); }
function kput(L, o) { L.k8s.o[o.kind] = L.k8s.o[o.kind] || {}; L.k8s.o[o.kind][okey(o.kind, o.metadata.namespace, o.metadata.name)] = o; return o; }
function kdel(L, kind, ns, name) { const t = L.k8s.o[kind]; if (t) delete t[okey(kind, ns, name)]; }
function kevent(L, ns, type, reason, obj, msg, from) { L.k8s.events.push({ ns, type, reason, obj, msg, from: from || '', at: L.clock }); if (L.k8s.events.length > 160) L.k8s.events.splice(0, L.k8s.events.length - 160); }
CT.k = { get: kget, list: klist, put: kput, del: kdel, event: kevent };
function selMatch(sel, labels) {
  if (!sel) return false; labels = labels || {};
  if (sel.matchLabels) for (const [k, v] of Object.entries(sel.matchLabels)) if (labels[k] !== String(v)) return false;
  for (const e of sel.matchExpressions || []) {
    const has = e.key in labels, val = labels[e.key];
    if (e.operator === 'In' && !(has && (e.values || []).includes(val))) return false;
    if (e.operator === 'NotIn' && has && (e.values || []).includes(val)) return false;
    if (e.operator === 'Exists' && !has) return false;
    if (e.operator === 'DoesNotExist' && has) return false;
  }
  return true;
}
const mapMatch = (m, labels) => selMatch({ matchLabels: m || {} }, labels);
function nsLabels(L, ns) { const n = kget(L, 'Namespace', null, ns); return Object.assign({ 'kubernetes.io/metadata.name': ns }, n && n.metadata.labels || {}); }
CT.selMatch = selMatch; CT.nsLabels = nsLabels;

// ---------------------------------------------------------------------------------- création / application d'objets
function meta(L, o, ns) {
  const md = o.metadata;
  if (KINDS[o.kind].ns) md.namespace = md.namespace || ns; else delete md.namespace;
  md.uid = md.uid || [hex(o.kind + md.name + L.k8s.seq, 8), hex('a' + L.k8s.seq, 4), hex('b' + md.name, 4), hex('c' + L.clock, 4), hex('d' + o.kind + L.k8s.seq++, 12)].join('-');
  md.creationTimestamp = md.creationTimestamp != null ? md.creationTimestamp : L.clock;
  md.generation = (md.generation || 0) + 1; md.resourceVersion = String(100000 + L.k8s.seq * 7);
}
function admit(L, o, ns, src, mode) { // validations du serveur d'API ; renvoie un message d'erreur ou null
  const K = KINDS[o.kind];
  const what = mode === 'create' || !K || !isObj(o.metadata) || !kget(L, o.kind, K.ns ? (o.metadata.namespace || ns) : null, o.metadata.name) ? 'creating' : 'patching';
  if (!K || K.virtual) return `error: resource mapping not found for name: "${o.metadata && o.metadata.name}" namespace: "${ns}" from "${src}": no matches for kind "${o.kind}" in version "${o.apiVersion}"\nensure CRDs are installed first`;
  if (o.apiVersion !== K.av) return `error: resource mapping not found for name: "${o.metadata && o.metadata.name}" namespace: "${ns}" from "${src}": no matches for kind "${o.kind}" in version "${o.apiVersion}"\nensure CRDs are installed first`;
  if (!isObj(o.metadata) || !o.metadata.name) return `error: error when retrieving current configuration of:\nResource: "${K.grp ? K.grp + '/' : ''}${K.av.split('/').pop()}, Resource=${K.pl}", GroupVersionKind: "${K.grp ? K.grp + '/' : ''}${K.av.split('/').pop()}, Kind=${o.kind}"\nName: "", Namespace: "${ns}"\nfrom server for: "${src}": resource name may not be empty`;
  const name = o.metadata.name;
  if (!/^[a-z0-9]([-a-z0-9.]*[a-z0-9])?$/.test(name) || name.length > 253) return `The ${o.kind} "${name}" is invalid: metadata.name: Invalid value: "${name}": a lowercase RFC 1123 subdomain must consist of lower case alphanumeric characters, '-' or '.', and must start and end with an alphanumeric character (e.g. 'example.com', regex used for validation is '[a-z0-9]([-a-z0-9]*[a-z0-9])?(\\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*')`;
  const unk = unknownFields(o, Object.assign({}, S_TOP, SCHEMA[o.kind] || {}), '', []);
  if (unk.length) return `Error from server (BadRequest): error when ${what} "${src}": ${o.kind} in version "${K.av.split('/').pop()}" cannot be handled as a ${o.kind}: strict decoding error: ${unk.join(', ')}`;
  const ons = K.ns ? (o.metadata.namespace || ns) : null;
  if (K.ns && !kget(L, 'Namespace', null, ons)) return `Error from server (NotFound): error when ${what} "${src}": namespaces "${ons}" not found`;
  const inv = (errs) => errs.length ? `The ${o.kind} "${name}" is invalid: ${errs.length > 1 ? '\n* ' + errs.join('\n* ') : errs[0]}` : null;
  if (o.kind === 'Deployment') {
    const s = o.spec || {}, e = [];
    if (s.replicas != null && typeof s.replicas !== 'number') return `Error from server (BadRequest): error when ${what} "${src}": Deployment in version "v1" cannot be handled as a Deployment: json: cannot unmarshal string into Go struct field DeploymentSpec.spec.replicas of type int32`;
    if (!s.selector) e.push('spec.selector: Required value');
    const tl = dget(s, 'template.metadata.labels') || {};
    if (s.selector && !selMatch(s.selector, tl)) e.push(`spec.template.metadata.labels: Invalid value: map[string]string{${Object.entries(tl).map(([k, v]) => `"${k}":"${v}"`).join(', ')}}: \`selector\` does not match template \`labels\``);
    const cs = dget(s, 'template.spec.containers');
    if (!Array.isArray(cs) || !cs.length) e.push('spec.template.spec.containers: Required value');
    else cs.forEach((c, i) => { if (!c.name) e.push(`spec.template.spec.containers[${i}].name: Required value`); if (!c.image) e.push(`spec.template.spec.containers[${i}].image: Required value`); });
    const ru = dget(s, 'strategy.rollingUpdate');
    if (ru && String(ru.maxSurge) === '0' && String(ru.maxUnavailable) === '0') e.push('spec.strategy.rollingUpdate.maxUnavailable: Invalid value: intstr.IntOrString{Type:0, IntVal:0, StrVal:""}: may not be 0 when `maxSurge` is 0');
    const old = kget(L, 'Deployment', ons, name);
    if (!e.length && old && JSON.stringify(old.spec.selector) !== JSON.stringify(s.selector)) e.push(`spec.selector: Invalid value: v1.LabelSelector{MatchLabels:map[string]string{${Object.entries(s.selector.matchLabels || {}).map(([k, v]) => `"${k}":"${v}"`).join(', ')}}, MatchExpressions:[]v1.LabelSelectorRequirement(nil)}: field is immutable`);
    return inv(e);
  }
  if (o.kind === 'Service') {
    const p = dget(o, 'spec.ports'); const e = [];
    if (!Array.isArray(p) || !p.length) e.push('spec.ports: Required value');
    else p.forEach((x, i) => { if (!x.port) e.push(`spec.ports[${i}].port: Required value`); if (p.length > 1 && !x.name) e.push(`spec.ports[${i}].name: Required value`); });
    return inv(e);
  }
  if (o.kind === 'Secret') {
    for (const [k, v] of Object.entries(o.data || {})) if (b64d(String(v)) === null) return `Error from server (BadRequest): error when ${what} "${src}": Secret in version "v1" cannot be handled as a Secret: illegal base64 data at input byte ${Math.max(0, String(v).search(/[^A-Za-z0-9+/=]/))}`;
    if (o.type === 'kubernetes.io/tls') { const d = Object.assign({}, o.data, o.stringData); const e = []; if (!d['tls.crt']) e.push('data[tls.crt]: Required value'); if (!d['tls.key']) e.push('data[tls.key]: Required value'); return inv(e); }
    return null;
  }
  if (o.kind === 'Ingress') {
    const e = [];
    (dget(o, 'spec.rules') || []).forEach((r, i) => (dget(r, 'http.paths') || []).forEach((p, j) => {
      if (!p.pathType) e.push(`spec.rules[${i}].http.paths[${j}].pathType: Required value: pathType must be specified`);
      else if (!['Prefix', 'Exact', 'ImplementationSpecific'].includes(p.pathType)) e.push(`spec.rules[${i}].http.paths[${j}].pathType: Unsupported value: "${p.pathType}": supported values: "Exact", "ImplementationSpecific", "Prefix"`);
      if (!dget(p, 'backend.service.name')) e.push(`spec.rules[${i}].http.paths[${j}].backend: Invalid value: "": resource or service backend is required`);
    }));
    return inv(e);
  }
  if (o.kind === 'RoleBinding' || o.kind === 'ClusterRoleBinding') {
    const old = kget(L, o.kind, ons, name);
    if (!o.roleRef || !o.roleRef.name) return inv(['roleRef.name: Required value']);
    if (old && JSON.stringify(old.roleRef) !== JSON.stringify(o.roleRef)) return `The ${o.kind} "${name}" is invalid: roleRef: Invalid value: rbac.RoleRef{APIGroup:"rbac.authorization.k8s.io", Kind:"${o.roleRef.kind}", Name:"${o.roleRef.name}"}: cannot change roleRef`;
    return null;
  }
  if (o.kind === 'HorizontalPodAutoscaler') { const s = o.spec || {}; const e = []; if (!s.maxReplicas) e.push('spec.maxReplicas: Required value'); if (s.minReplicas > s.maxReplicas) e.push(`spec.maxReplicas: Invalid value: ${s.maxReplicas}: must be greater than or equal to \`minReplicas\``); return inv(e); }
  if (o.kind === 'PodDisruptionBudget') { const s = o.spec || {}; if (s.minAvailable != null && s.maxUnavailable != null) return inv(['spec: Invalid value: policy.PodDisruptionBudgetSpec{...}: minAvailable and maxUnavailable cannot be both set']); return null; }
  return null;
}
function defaults(o) {
  if (o.kind === 'Deployment') {
    const s = o.spec; if (s.replicas == null) s.replicas = 1;
    s.strategy = s.strategy || { type: 'RollingUpdate' }; if (s.strategy.type === 'RollingUpdate') s.strategy.rollingUpdate = Object.assign({ maxSurge: '25%', maxUnavailable: '25%' }, s.strategy.rollingUpdate || {});
    if (s.revisionHistoryLimit == null) s.revisionHistoryLimit = 10; if (s.progressDeadlineSeconds == null) s.progressDeadlineSeconds = 600;
    const ps = s.template.spec; ps.restartPolicy = ps.restartPolicy || 'Always'; ps.dnsPolicy = ps.dnsPolicy || 'ClusterFirst';
    ps.containers.forEach(c => { if (!c.imagePullPolicy) c.imagePullPolicy = /:latest$|^[^:]+$/.test(c.image.split('/').pop()) ? 'Always' : 'IfNotPresent'; });
  }
  if (o.kind === 'Service') {
    const s = o.spec; s.type = s.type || 'ClusterIP';
    s.ports.forEach(p => { p.protocol = p.protocol || 'TCP'; if (p.targetPort == null) p.targetPort = p.port; if ((s.type === 'NodePort' || s.type === 'LoadBalancer') && !p.nodePort) p.nodePort = 30000 + h32(o.metadata.name + p.port) % 2767; });
    if (!s.clusterIP) s.clusterIP = '10.96.' + (h32(o.metadata.namespace + o.metadata.name) % 200 + 10) + '.' + (h32('ip' + o.metadata.name) % 250 + 1);
  }
  if (o.kind === 'Secret') {
    o.type = o.type || 'Opaque'; o.data = o.data || {};
    if (o.stringData) { Object.entries(o.stringData).forEach(([k, v]) => { o.data[k] = b64e(String(v)); }); delete o.stringData; }
  }
  if (o.kind === 'NetworkPolicy') { const s = o.spec; if (!s.policyTypes) s.policyTypes = ['Ingress'].concat(s.egress ? ['Egress'] : []); }
  if (o.kind === 'Namespace') { o.metadata.labels = Object.assign({ 'kubernetes.io/metadata.name': o.metadata.name }, o.metadata.labels || {}); o.spec = { finalizers: ['kubernetes'] }; o.status = { phase: 'Active' }; }
  if (o.kind === 'ServiceAccount' && o.automountServiceAccountToken === undefined) { /* valeur par défaut implicite : true */ }
}
// kubectl apply / create : renvoie { verb } ou { err }
function kApply(L, o0, opt) {
  const o = clone(o0), ns = opt.ns, src = opt.src || '-';
  if (!isObj(o) || !o.kind || !o.apiVersion) return { err: `error: error validating "${src}": error validating data: [apiVersion not set, kind not set]; if you choose to ignore these errors, turn validation off with --validate=false` };
  if (isObj(o.metadata) && opt.forceNs && KINDS[o.kind] && KINDS[o.kind].ns && o.metadata.namespace && o.metadata.namespace !== opt.forceNs) return { err: `error: the namespace from the provided object "${o.metadata.namespace}" does not match the namespace "${opt.forceNs}". You must pass '--namespace=${o.metadata.namespace}' to perform this operation.` };
  const err = admit(L, o, ns, src, opt.mode);
  if (err) return { err };
  const K = KINDS[o.kind], ons = K.ns ? (o.metadata.namespace || ns) : null;
  const old = kget(L, o.kind, ons, o.metadata.name);
  const res = K.grp ? K.pl + '.' + K.grp : K.pl.replace(/s$/, '');
  const ref = (K.grp ? o.kind.toLowerCase() + '.' + K.grp : o.kind.toLowerCase()) + '/' + o.metadata.name;
  if (opt.mode === 'create' && old) return { err: `Error from server (AlreadyExists): ${opt.src && opt.src !== '-' ? `error when creating "${src}": ` : ''}${K.pl}${K.grp ? '.' + K.grp : ''} "${o.metadata.name}" already exists` };
  if (o.kind === 'Namespace' && old && old.status && old.status.phase === 'Terminating') return { err: `Error from server (Forbidden): error when creating "${src}": namespaces "${o.metadata.name}" is forbidden: unable to create new content in namespace ${o.metadata.name} because it is being terminated` };
  if (opt.dry) return { verb: opt.mode === 'create' ? 'created (dry run)' : (old ? 'configured (dry run)' : 'created (dry run)'), ref };
  delete o.status;
  const user = clone(o); defaults(o);
  let warn = null;
  if (old) {
    const prevUser = old._la ? JSON.parse(old._la) : null;
    if (opt.mode === 'apply' && !prevUser) warn = `Warning: resource ${K.pl} /${o.metadata.name} is missing the kubectl.kubernetes.io/last-applied-configuration annotation which is required by kubectl apply. kubectl apply should only be used on resources created declaratively by either kubectl create --save-config or kubectl apply. The missing annotation will be patched automatically.`.replace(' /', '/');
    // application à trois voies simplifiée : les champs retirés du manifeste depuis la dernière application disparaissent,
    // les champs gérés par d'autres acteurs (kubectl scale, HPA) restent s'ils ne figurent pas dans le manifeste
    let live = clone(old); delete live._la;
    const strip = (lv, prev, now) => { if (!isObj(lv) || !isObj(prev)) return; for (const k of Object.keys(prev)) { if (!(k in (now || {}))) delete lv[k]; else if (isObj(prev[k]) && isObj(now[k])) strip(lv[k], prev[k], now[k]); } };
    if (prevUser) strip(live, prevUser, user);
    for (const k of ['spec', 'data', 'rules', 'roleRef', 'subjects', 'type']) if (k in o) live[k] = k === 'spec' && isObj(live.spec) && isObj(o.spec) ? mergeSpec(live.spec, o.spec, user.spec || {}) : clone(o[k]);
    live.metadata.labels = Object.assign({}, prevUser ? {} : live.metadata.labels, o.metadata.labels || {});
    live.metadata.annotations = Object.assign({}, (prevUser ? Object.fromEntries(Object.entries(live.metadata.annotations || {}).filter(([k]) => !(k in ((prevUser.metadata || {}).annotations || {})))) : live.metadata.annotations), o.metadata.annotations || {});
    if (o.kind === 'Namespace') live.metadata.labels['kubernetes.io/metadata.name'] = o.metadata.name;
    const before = JSON.stringify([old.spec, old.data, old.rules, old.roleRef, old.subjects, old.metadata.labels, old.metadata.annotations, old.type]);
    const after = JSON.stringify([live.spec, live.data, live.rules, live.roleRef, live.subjects, live.metadata.labels, live.metadata.annotations, live.type]);
    if (opt.mode === 'apply') live._la = JSON.stringify(user);
    if (before === after) { kput(L, live); return { verb: 'unchanged', ref, warn }; }
    live.metadata.generation = (old.metadata.generation || 1) + (JSON.stringify(old.spec) !== JSON.stringify(live.spec) ? 1 : 0);
    live.metadata.resourceVersion = String(100000 + (L.k8s.seq++) * 7);
    kput(L, live); reconcile(L);
    return { verb: 'configured', ref, warn, obj: live };
  }
  meta(L, o, ns); if (opt.mode === 'apply' || opt.save) o._la = JSON.stringify(user);
  kput(L, o);
  if (o.kind === 'ServiceAccount') { /* jeton projeté à la volée, aucun secret créé depuis la 1.24 */ }
  if (o.kind === 'Namespace') kput(L, { apiVersion: 'v1', kind: 'ServiceAccount', metadata: { name: 'default', namespace: o.metadata.name, uid: hex('sa' + o.metadata.name, 36), creationTimestamp: L.clock } });
  if (o.kind === 'Deployment') kevent(L, ons, 'Normal', 'ScalingReplicaSet', 'deployment/' + o.metadata.name, '', 'deployment-controller');
  reconcile(L);
  return { verb: 'created', ref, warn, obj: o };
}
function mergeSpec(live, now, user) { // les listes sont remplacées, les objets fusionnés ; replicas conservé s'il est absent du manifeste
  const out = clone(live);
  for (const k of Object.keys(now)) {
    if (!(k in user) && k === 'replicas' && live.replicas != null) continue;
    out[k] = isObj(out[k]) && isObj(now[k]) && k !== 'selector' && k !== 'template' ? mergeSpec(out[k], now[k], user[k] || {}) : clone(now[k]);
  }
  return out;
}
CT.kApply = kApply; CT.admit = admit;
// ---------------------------------------------------------------------------------- images vues par les nœuds (containerd)
const K8S_PUBLIC = {
  'docker.io/traefik:v3.6.2': { user: '65532', app: 'traefik' }, 'traefik:v3.6.2': { user: '65532', app: 'traefik' }, 'docker.io/traefik:v3.6.4': { user: '65532', app: 'traefik' },
  'registry.k8s.io/coredns/coredns:v1.13.1': { user: '65532', app: 'coredns' }, 'registry.k8s.io/metrics-server/metrics-server:v0.8.0': { user: '65534', app: 'metrics' },
  'quay.io/cilium/cilium:v1.18.4': { user: '0', app: 'cilium' }, 'curlimages/curl:8.17.0': { user: '100', app: 'curl' }, 'busybox:1.37': { user: '', app: 'busybox' },
  'nginx:1.30-alpine': { user: '', app: 'nginx' }, 'registry.k8s.io/etcd:3.6.5-0': { user: '0', app: 'etcd' }, 'registry.k8s.io/kube-apiserver:v1.35.0': { user: '0', app: 'cp' },
  'registry.k8s.io/kube-controller-manager:v1.35.0': { user: '0', app: 'cp' }, 'registry.k8s.io/kube-scheduler:v1.35.0': { user: '0', app: 'cp' },
};
function k8sImage(L, image) {
  const n = normRef(image);
  if (n.repo.startsWith('registry.aurora.local/')) {
    const r = L.registry[n.repo], e = r && r[n.tag];
    if (!e) return { err: `rpc error: code = NotFound desc = failed to pull and unpack image "${n.repo}:${n.tag}": failed to resolve reference "${n.repo}:${n.tag}": ${n.repo}:${n.tag}: not found` };
    const img = e.img || regImage(n.repo, n.tag, e);
    return { app: e.kind ? e.kind : img.app === 'billetterie' ? 'billetterie' : 'static', ver: img.appVersion || n.tag, user: img.config.User || '', size: img.size, digest: e.digest };
  }
  const k = K8S_PUBLIC[image] || K8S_PUBLIC[n.full.replace(/^docker\.io\/library\//, '')] || (baseInfo(image) && { user: baseInfo(image).user, app: baseInfo(image).app || 'generic' });
  if (!k) return { err: `rpc error: code = NotFound desc = failed to pull and unpack image "${n.full}": failed to resolve reference "${n.full}": ${n.full}: not found` };
  return { app: k.app, ver: n.tag, user: k.user, size: 40, digest: hex(image, 64) };
}
CT.k8sImage = k8sImage;

// ---------------------------------------------------------------------------------- environnement, sécurité, sondes
function resolveEnv(L, ns, c) {
  const v = {}, ref = (kind, r) => kget(L, kind, ns, r.name);
  for (const ef of c.envFrom || []) {
    if (ef.configMapRef) { const cm = ref('ConfigMap', ef.configMapRef); if (!cm) { if (ef.configMapRef.optional) continue; return { err: `configmap "${ef.configMapRef.name}" not found` }; } Object.entries(cm.data || {}).forEach(([k, x]) => { v[(ef.prefix || '') + k] = String(x); }); }
    if (ef.secretRef) { const s = ref('Secret', ef.secretRef); if (!s) { if (ef.secretRef.optional) continue; return { err: `secret "${ef.secretRef.name}" not found` }; } Object.entries(s.data || {}).forEach(([k, x]) => { v[(ef.prefix || '') + k] = b64d(String(x)); }); }
  }
  for (const e of c.env || []) {
    if (e.value !== undefined) { v[e.name] = String(e.value); continue; }
    const vf = e.valueFrom || {};
    if (vf.configMapKeyRef) { const cm = ref('ConfigMap', vf.configMapKeyRef); if (!cm) { if (vf.configMapKeyRef.optional) continue; return { err: `configmap "${vf.configMapKeyRef.name}" not found` }; } if (!(vf.configMapKeyRef.key in (cm.data || {}))) { if (vf.configMapKeyRef.optional) continue; return { err: `couldn't find key ${vf.configMapKeyRef.key} in ConfigMap ${ns}/${vf.configMapKeyRef.name}` }; } v[e.name] = String(cm.data[vf.configMapKeyRef.key]); }
    else if (vf.secretKeyRef) { const s = ref('Secret', vf.secretKeyRef); if (!s) { if (vf.secretKeyRef.optional) continue; return { err: `secret "${vf.secretKeyRef.name}" not found` }; } if (!(vf.secretKeyRef.key in (s.data || {}))) { if (vf.secretKeyRef.optional) continue; return { err: `couldn't find key ${vf.secretKeyRef.key} in Secret ${ns}/${vf.secretKeyRef.name}` }; } v[e.name] = b64d(String(s.data[vf.secretKeyRef.key])); }
    else if (vf.fieldRef) v[e.name] = vf.fieldRef.fieldPath === 'metadata.namespace' ? ns : vf.fieldRef.fieldPath;
    else v[e.name] = '';
  }
  return { vars: v };
}
function effSC(spec, c) { return Object.assign({}, spec.securityContext || {}, c.securityContext || {}); }
// Pod Security Standards, profil restricted (messages identiques à l'admission PodSecurity)
function psaViolations(spec, level) {
  const out = [], cs = (spec.containers || []).concat(spec.initContainers || []);
  if (spec.hostNetwork || spec.hostPID || spec.hostIPC) out.push(`host namespaces (hostNetwork=${!!spec.hostNetwork}, hostPID=${!!spec.hostPID}, hostIPC=${!!spec.hostIPC})`);
  const priv = cs.filter(c => c.securityContext && c.securityContext.privileged); if (priv.length) out.push(`privileged (container ${priv.map(c => '"' + c.name + '"').join(', ')} must not set securityContext.privileged=true)`);
  if ((spec.volumes || []).some(v => v.hostPath)) out.push(`hostPath volumes (volume ${(spec.volumes || []).filter(v => v.hostPath).map(v => '"' + v.name + '"').join(', ')})`);
  if (level !== 'restricted') return out;
  const ape = cs.filter(c => !(c.securityContext && c.securityContext.allowPrivilegeEscalation === false));
  if (ape.length) out.push(`allowPrivilegeEscalation != false (container ${ape.map(c => '"' + c.name + '"').join(', ')} must set securityContext.allowPrivilegeEscalation=false)`);
  const cap = cs.filter(c => !((dget(c, 'securityContext.capabilities.drop') || []).map(String).some(x => x.toUpperCase() === 'ALL')));
  if (cap.length) out.push(`unrestricted capabilities (container ${cap.map(c => '"' + c.name + '"').join(', ')} must set securityContext.capabilities.drop=["ALL"])`);
  const podNR = dget(spec, 'securityContext.runAsNonRoot') === true;
  const nr = cs.filter(c => !(podNR || dget(c, 'securityContext.runAsNonRoot') === true));
  if (nr.length) out.push(`runAsNonRoot != true (pod or container ${nr.map(c => '"' + c.name + '"').join(', ')} must set securityContext.runAsNonRoot=true)`);
  const ru0 = cs.filter(c => effSC(spec, c).runAsUser === 0);
  if (ru0.length) out.push(`runAsUser=0 (container ${ru0.map(c => '"' + c.name + '"').join(', ')} must not set runAsUser=0)`);
  const podSec = ['RuntimeDefault', 'Localhost'].includes(dget(spec, 'securityContext.seccompProfile.type'));
  const sec = cs.filter(c => !(podSec || ['RuntimeDefault', 'Localhost'].includes(dget(c, 'securityContext.seccompProfile.type'))));
  if (sec.length) out.push(`seccompProfile (pod or container ${sec.map(c => '"' + c.name + '"').join(', ')} must set securityContext.seccompProfile.type to "RuntimeDefault" or "Localhost")`);
  return out;
}
CT.psaViolations = psaViolations; CT.resolveEnv = resolveEnv;

// ---------------------------------------------------------------------------------- NetworkPolicy (évaluation façon Cilium)
function polTypes(np) { return np.spec.policyTypes || ['Ingress'].concat(np.spec.egress ? ['Egress'] : []); }
function peerMatch(L, np, peer, other) { // other : { ns, labels } ou { ip }
  if (peer.ipBlock) { if (!other.ip) return false; return cidrHas(peer.ipBlock.cidr, other.ip) && !(peer.ipBlock.except || []).some(x => cidrHas(x, other.ip)); }
  if (!other.ns) return false;
  const nsOk = peer.namespaceSelector ? selMatch(peer.namespaceSelector, nsLabels(L, other.ns)) : other.ns === np.metadata.namespace;
  const podOk = peer.podSelector ? selMatch(peer.podSelector, other.labels) : true;
  return nsOk && podOk;
}
function ip2n(ip) { return ip.split('.').reduce((a, x) => a * 256 + (+x), 0); }
function cidrHas(cidr, ip) { const [n, b] = String(cidr).split('/'); const bits = +(b == null ? 32 : b); const m = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0; return ((ip2n(n) & m) >>> 0) === ((ip2n(ip) & m) >>> 0); }
function portMatch(rule, port, proto, named) {
  if (!rule.ports || !rule.ports.length) return true;
  return rule.ports.some(p => (p.protocol || 'TCP') === proto && (p.port == null || +p.port === port || (named && p.port === named) || (p.endPort && port >= +p.port && port <= p.endPort)));
}
// dst/src : { ns, labels } pour un pod, { ip } pour une adresse externe
function npAllowed(L, src, dst, port, proto, named) {
  proto = proto || 'TCP';
  if (src.ns) {
    const eg = klist(L, 'NetworkPolicy', src.ns).filter(np => polTypes(np).includes('Egress') && selMatch(np.spec.podSelector || {}, src.labels));
    if (eg.length && !eg.some(np => (np.spec.egress || []).some(r => portMatch(r, port, proto, named) && (!r.to || !r.to.length || r.to.some(p => peerMatch(L, np, p, dst)))))) return { ok: false, side: 'egress' };
  }
  if (dst.ns) {
    const ing = klist(L, 'NetworkPolicy', dst.ns).filter(np => polTypes(np).includes('Ingress') && selMatch(np.spec.podSelector || {}, dst.labels));
    if (ing.length && !ing.some(np => (np.spec.ingress || []).some(r => portMatch(r, port, proto, named) && (!r.from || !r.from.length || r.from.some(p => peerMatch(L, np, p, src)))))) return { ok: false, side: 'ingress' };
  }
  return { ok: true };
}
const DNS_POD = { ns: 'kube-system', labels: { 'k8s-app': 'kube-dns' } };
function dnsOk(L, src) { return npAllowed(L, src, DNS_POD, 53, 'UDP').ok; }
CT.npAllowed = npAllowed; CT.dnsOk = dnsOk; CT.cidrHas = cidrHas;
function k8sDb(L, ns, labels, vars) {
  const h = vars.DB_HOST, src = { ns, labels };
  if (!h) return { ok: false, err: 'DB_HOST is not set' };
  if (h !== CT.DB.host && h !== CT.DB.ip) return { ok: false, err: `getaddrinfo ENOTFOUND ${h}` };
  if (h === CT.DB.host && !dnsOk(L, src)) return { ok: false, err: `getaddrinfo EAI_AGAIN ${h}` };
  if (!npAllowed(L, src, { ip: CT.DB.ip }, 5432, 'TCP').ok) return { ok: false, err: `connect ETIMEDOUT ${CT.DB.ip}:5432` };
  if (vars.DB_PASSWORD !== CT.DB.pwd) return { ok: false, err: `password authentication failed for user "${vars.DB_USER || 'billetterie'}"` };
  return { ok: true };
}
CT.k8sDb = k8sDb;

// ---------------------------------------------------------------------------------- état d'un pod (kubelet simulé)
function portNum(c, p) { if (typeof p === 'number' || /^\d+$/.test(String(p))) return +p; const x = (c.ports || []).find(q => q.name === p); return x ? x.containerPort : null; }
function probeK8s(L, ns, labels, c, pr, vars, ip, appPort) {
  if (!pr) return { ok: true };
  if (pr.httpGet) {
    const port = portNum(c, pr.httpGet.port), path = pr.httpGet.path || '/';
    if (port == null) return { ok: false, msg: `Get "http://${ip}:${pr.httpGet.port}${path}": invalid port` };
    if (port !== appPort) return { ok: false, msg: `Get "http://${ip}:${port}${path}": dial tcp ${ip}:${port}: connect: connection refused` };
    if (path === '/healthz') return { ok: true };
    if (path === '/readyz') { const db = k8sDb(L, ns, labels, vars); return db.ok ? { ok: true } : { ok: false, msg: 'HTTP probe failed with statuscode: 503', db: db.err }; }
    return { ok: false, msg: 'HTTP probe failed with statuscode: 404' };
  }
  if (pr.tcpSocket) { const port = portNum(c, pr.tcpSocket.port); return port === appPort ? { ok: true } : { ok: false, msg: `dial tcp ${ip}:${port}: connect: connection refused` }; }
  return { ok: true };
}
function load(L) { return L.k8s.match ? 2.6 : 1; }
function podView(L, p) {
  const ns = p.metadata.namespace, name = p.metadata.name, spec = p.spec, c = spec.containers[0], age = L.clock - p.metadata.creationTimestamp;
  const V = { status: 'Pending', phase: 'Pending', ready: false, restarts: 0, reason: '', msg: '', node: spec.nodeName || '<none>', ip: p.status && p.status.podIP || '<none>', events: [], logs: [], prev: [], cpu: 0, mem: 0, last: null, cstate: 'Waiting', image: c.image, app: null };
  const ev = (t, r, f, m, a) => V.events.push([t, r, f, m, a || kAge(t === 'Normal' && !/BackOff|Killing/.test(r) ? age : 14)]);
  if (p.terminating) { V.status = 'Terminating'; return V; }
  if (!spec.nodeName) { V.msg = p.schedMsg || ''; ev('Warning', 'FailedScheduling', 'default-scheduler', p.schedMsg || '0/6 nodes are available'); return V; }
  ev('Normal', 'Scheduled', 'default-scheduler', `Successfully assigned ${ns}/${name} to ${spec.nodeName}`);
  const im = k8sImage(L, c.image);
  if (im.err) {
    V.status = age < 20 ? 'ErrImagePull' : 'ImagePullBackOff'; V.reason = V.status; V.msg = `Back-off pulling image "${c.image}"`;
    ev('Normal', 'Pulling', 'kubelet', `Pulling image "${c.image}"`); ev('Warning', 'Failed', 'kubelet', `Failed to pull image "${c.image}": ${im.err}`); ev('Warning', 'Failed', 'kubelet', 'Error: ErrImagePull'); ev('Normal', 'BackOff', 'kubelet', `Back-off pulling image "${c.image}"`); ev('Warning', 'Failed', 'kubelet', 'Error: ImagePullBackOff');
    return V;
  }
  V.app = im.app;
  ev('Normal', 'Pulled', 'kubelet', `Container image "${c.image}" already present on machine and can be accessed by the pod`);
  const env = resolveEnv(L, ns, c);
  const cfgErr = (m) => { V.status = 'CreateContainerConfigError'; V.reason = V.status; V.msg = m; ev('Warning', 'Failed', 'kubelet', 'Error: ' + m); return V; };
  if (env.err) return cfgErr(env.err);
  const sc = effSC(spec, c);
  if (sc.runAsNonRoot) {
    const u = sc.runAsUser != null ? String(sc.runAsUser) : im.user;
    if (sc.runAsUser === 0) return cfgErr(`container's runAsUser breaks non-root policy (pod: "${name}_${ns}(${p.metadata.uid})", container: ${c.name})`);
    if (sc.runAsUser == null && (u === '' || u === '0' || u === 'root')) return cfgErr(`container has runAsNonRoot and image will run as root (pod: "${name}_${ns}(${p.metadata.uid})", container: ${c.name})`);
    if (sc.runAsUser == null && !/^\d+$/.test(u)) return cfgErr(`container has runAsNonRoot and image has non-numeric user (${u}), cannot verify user is non-root (pod: "${name}_${ns}(${p.metadata.uid})", container: ${c.name})`);
  }
  ev('Normal', 'Created', 'kubelet', `Created container: ${c.name}`); ev('Normal', 'Started', 'kubelet', `Started container ${c.name}`);
  const crash = (reason, code, logs, prev) => {
    const since = L.clock - Math.max(p.metadata.creationTimestamp, reason === 'OOMKilled' && L.k8s.matchSince ? L.k8s.matchSince : 0);
    V.restarts = Math.min(40, 1 + Math.floor(since / 150)); V.reason = reason;
    V.status = Math.floor(L.clock / 9) % 3 === 0 ? reason : 'CrashLoopBackOff'; V.phase = 'Running'; V.cstate = 'Waiting';
    V.last = { reason, code, started: L.clock - 25, finished: L.clock - 12 }; V.logs = logs; V.prev = prev || logs;
    ev('Warning', 'BackOff', 'kubelet', `Back-off restarting failed container ${c.name} in pod ${name}_${ns}(${p.metadata.uid})`);
    return V;
  };
  if (im.app === 'billetterie') {
    const A = APPS[im.ver] || APPS['1.5.0'];
    const start = [JSON.stringify({ level: 30, time: 1797401643000, pid: 1, hostname: name, msg: 'Server listening at http://0.0.0.0:3000' }), JSON.stringify({ level: 30, time: 1797401643004, pid: 1, hostname: name, msg: `aurora-billetterie ${im.ver} démarrée (NODE_ENV=${env.vars.NODE_ENV || 'development'})` })];
    const miss = A.needs.find(k => !env.vars[k]);
    if (miss) return crash('Error', 1, ['file:///app/dist/server.js:5', '  if (!process.env[k] && !process.env[k + \'_FILE\']) throw new Error(k + \' is not set\');', '                                                       ^', '', `Error: ${miss} is not set`, '    at file:///app/dist/server.js:5:56', '    at ModuleJob.run (node:internal/modules/esm/module_job:343:25)', '', 'Node.js v24.12.0']);
    V.mem = L.k8s.match ? A.matchMem : A.mem;
    const ready = klist(L, 'Pod', ns).filter(x => x.metadata.labels && x.metadata.labels.app === p.metadata.labels.app && x.spec.nodeName).length || 1;
    V.cpu = Math.round(A.cpu * load(L) * 3 / Math.max(1, ready));
    const lim = memMi(dget(c, 'resources.limits.memory'));
    if (lim && V.mem > lim) { V.mem = Math.round(lim * 0.97); return crash('OOMKilled', 137, start.concat([JSON.stringify({ level: 30, time: 1797401702000, pid: 1, msg: 'pic de ventes : 1 840 paniers actifs' })])); }
    const appPort = 3000, ip = V.ip;
    const live = probeK8s(L, ns, p.metadata.labels, c, c.livenessProbe, env.vars, ip, appPort);
    if (!live.ok) { ev('Warning', 'Unhealthy', 'kubelet', 'Liveness probe failed: ' + live.msg); ev('Normal', 'Killing', 'kubelet', `Container ${c.name} failed liveness probe, will be restarted`); return crash('Error', 143, start.concat(live.db ? [JSON.stringify({ level: 50, time: 1797401650000, pid: 1, msg: 'readyz: base injoignable', err: live.db })] : [])); }
    const rd = probeK8s(L, ns, p.metadata.labels, c, c.readinessProbe, env.vars, ip, appPort);
    V.status = 'Running'; V.phase = 'Running'; V.cstate = 'Running'; V.ready = rd.ok;
    V.logs = start.concat(rd.db ? [JSON.stringify({ level: 50, time: 1797401650000, pid: 1, msg: 'readyz: base injoignable', err: rd.db })] : []).concat(rd.ok ? [JSON.stringify({ level: 30, time: 1797401661000, pid: 1, msg: 'incoming request', req: { method: 'GET', url: '/readyz' } })] : []);
    if (!rd.ok) ev('Warning', 'Unhealthy', 'kubelet', 'Readiness probe failed: ' + rd.msg);
    return V;
  }
  V.status = 'Running'; V.phase = 'Running'; V.cstate = 'Running'; V.ready = true;
  V.cpu = { traefik: 35, coredns: 4, metrics: 6, cilium: 60, static: 3, nginx: 2, etcd: 48, cp: 70 }[im.app] || 2;
  V.mem = { traefik: 92, coredns: 21, metrics: 28, cilium: 210, static: 9, nginx: 6, etcd: 180, cp: 420 }[im.app] || 8;
  if (im.app === 'traefik') V.logs = ['2026-12-16T07:58:02Z INF Traefik version 3.6.2 built on 2025-11-18T09:12:44Z version=3.6.2', '2026-12-16T07:58:02Z INF Starting provider *ingress.Provider', '2026-12-16T07:58:02Z INF Starting provider *crd.Provider'];
  else V.logs = ['(journal du conteneur ' + c.name + ')'];
  return V;
}
CT.podView = podView;

// ---------------------------------------------------------------------------------- ordonnanceur
function nodeReq(L, node) {
  let cpu = 0, mem = 0, n = 0;
  klist(L, 'Pod').filter(p => p.spec.nodeName === node).forEach(p => { n++; (p.spec.containers || []).forEach(c => { cpu += cpuM(dget(c, 'resources.requests.cpu')) || 0; mem += memMi(dget(c, 'resources.requests.memory')) || 0; }); });
  return { cpu, mem, n };
}
function tolerates(spec, t) { return (spec.tolerations || []).some(x => (x.operator === 'Exists' && (!x.key || x.key === t.key)) || (x.key === t.key && (!x.effect || x.effect === t.effect))); }
function schedule(L, p) {
  let rcpu = 0, rmem = 0; (p.spec.containers || []).forEach(c => { rcpu += cpuM(dget(c, 'resources.requests.cpu')) || 0; rmem += memMi(dget(c, 'resources.requests.memory')) || 0; });
  const why = {}, cands = [];
  for (const nd of L.k8s.nodes) {
    const taint = (nd.taints || []).find(t => (t.effect === 'NoSchedule' || t.effect === 'NoExecute') && !tolerates(p.spec, t));
    if (taint) { const k = `node(s) had untolerated taint {${taint.key}: ${taint.value || ''}}`; why[k] = (why[k] || 0) + 1; continue; }
    if (nd.unschedulable) { why['node(s) were unschedulable'] = (why['node(s) were unschedulable'] || 0) + 1; continue; }
    if (p.spec.nodeSelector && !mapMatch(p.spec.nodeSelector, nd.labels)) { why["node(s) didn't match Pod's node affinity/selector"] = (why["node(s) didn't match Pod's node affinity/selector"] || 0) + 1; continue; }
    const u = nodeReq(L, nd.name);
    if (u.cpu + rcpu > nd.cpu) { why['Insufficient cpu'] = (why['Insufficient cpu'] || 0) + 1; continue; }
    if (u.mem + rmem > nd.mem) { why['Insufficient memory'] = (why['Insufficient memory'] || 0) + 1; continue; }
    const same = klist(L, 'Pod', p.metadata.namespace).filter(x => x.spec.nodeName === nd.name && x.metadata.labels && p.metadata.labels && x.metadata.labels.app === p.metadata.labels.app).length;
    cands.push({ nd, score: same * 1000 + u.n });
  }
  if (!cands.length) {
    const parts = Object.entries(why).map(([k, v]) => /^Insufficient/.test(k) ? v + ' ' + k : v + ' ' + k);
    p.schedMsg = `0/${L.k8s.nodes.length} nodes are available: ${parts.join(', ')}. preemption: 0/${L.k8s.nodes.length} nodes are available: ${L.k8s.nodes.length} Preemption is not helpful for scheduling.`;
    p.spec.nodeName = undefined; return false;
  }
  cands.sort((a, b) => a.score - b.score || a.nd.name.localeCompare(b.nd.name));
  const nd = cands[0].nd; p.spec.nodeName = nd.name; delete p.schedMsg;
  p.status = p.status || {}; p.status.podIP = '10.244.' + nd.idx + '.' + (h32(p.metadata.name) % 240 + 10); p.status.hostIP = nd.ip;
  return true;
}
CT.schedule = schedule; CT.nodeReq = nodeReq;

// ---------------------------------------------------------------------------------- contrôleurs Deployment / ReplicaSet / HPA
function intOrPct(v, total, up) { if (v == null) return 0; const s = String(v); if (s.endsWith('%')) { const x = total * parseFloat(s) / 100; return up ? Math.ceil(x) : Math.floor(x); } return +s; }
function podHash(t) { return kid(JSON.stringify(t), 10); }
function rsOf(L, d) { return klist(L, 'ReplicaSet', d.metadata.namespace).filter(r => r.owner === d.metadata.name).sort((a, b) => a.revision - b.revision); }
function tmplHealthy(L, ns, tmpl) { // un pod issu de ce gabarit deviendrait-il Ready ?
  const fake = { metadata: { name: 'probe', namespace: ns, labels: tmpl.metadata.labels || {}, uid: 'x', creationTimestamp: L.clock - 300 }, spec: Object.assign(clone(tmpl.spec), { nodeName: 'k8s-w01' }), status: { podIP: '10.244.9.9' } };
  const lvl = nsLabels(L, ns)['pod-security.kubernetes.io/enforce'];
  if (lvl && lvl !== 'privileged' && psaViolations(tmpl.spec, lvl).length) return false;
  const v = podView(L, fake); return v.status === 'Running' && v.ready;
}
function deployCtl(L, d) {
  const ns = d.metadata.namespace, tmpl = d.spec.template, hash = podHash(tmpl);
  let all = rsOf(L, d); const maxRev = all.reduce((a, r) => Math.max(a, r.revision), 0);
  let cur = all.find(r => r.hash === hash);
  const cause = (d.metadata.annotations || {})['kubernetes.io/change-cause'] || null;
  if (!cur) {
    const t = clone(tmpl); t.metadata = t.metadata || {}; t.metadata.labels = Object.assign({}, t.metadata.labels, { 'pod-template-hash': hash });
    cur = kput(L, { apiVersion: 'apps/v1', kind: 'ReplicaSet', metadata: { name: d.metadata.name + '-' + hash, namespace: ns, labels: t.metadata.labels, uid: hex('rs' + hash, 36), creationTimestamp: L.clock, annotations: {} }, owner: d.metadata.name, hash, revision: maxRev + 1, revHist: [], cause, template: t, replicas: 0 });
    d.rolloutAt = L.clock; all = rsOf(L, d);
  } else if (cur.revision !== maxRev) { cur.revHist.push(cur.revision); cur.revision = maxRev + 1; d.rolloutAt = L.clock; all = rsOf(L, d); }
  else if (cause && cur.cause !== cause && L.clock - cur.metadata.creationTimestamp < 120) cur.cause = cause;
  const want = d.spec.replicas, old = all.filter(r => r !== cur);
  if (d.spec.strategy && d.spec.strategy.type === 'Recreate') { old.forEach(r => { r.replicas = 0; }); cur.replicas = want; }
  else if (!old.some(r => r.replicas > 0) || tmplHealthy(L, ns, cur.template)) { setRs(L, cur, want); old.forEach(r => setRs(L, r, 0)); }
  else {
    const surge = intOrPct(d.spec.strategy.rollingUpdate.maxSurge, want, true), unav = intOrPct(d.spec.strategy.rollingUpdate.maxUnavailable, want, false);
    setRs(L, cur, Math.max(1, Math.min(want, surge + unav)));
    const prev = old.filter(r => r.replicas > 0).sort((a, b) => b.revision - a.revision);
    let keep = Math.max(0, want - unav);
    prev.forEach(r => { const n = Math.min(r.replicas, keep); setRs(L, r, n); keep -= n; });
  }
  // nettoyage de l'historique au-delà de revisionHistoryLimit
  const dead = all.filter(r => r !== cur && r.replicas === 0).sort((a, b) => a.revision - b.revision);
  while (dead.length > (d.spec.revisionHistoryLimit == null ? 10 : d.spec.revisionHistoryLimit)) { const r = dead.shift(); kdel(L, 'ReplicaSet', ns, r.metadata.name); }
}
function setRs(L, r, n) { if (r.replicas !== n) kevent(L, r.metadata.namespace, 'Normal', 'ScalingReplicaSet', 'deployment/' + r.owner, `Scaled ${n > r.replicas ? 'up' : 'down'} replica set ${r.metadata.name} from ${r.replicas} to ${n}`, 'deployment-controller'); r.replicas = n; }
function rsCtl(L, r) {
  const ns = r.metadata.namespace;
  let pods = klist(L, 'Pod', ns).filter(p => p.ownerRS === r.metadata.name);
  while (pods.length > r.replicas) { const p = pods.sort((a, b) => b.metadata.creationTimestamp - a.metadata.creationTimestamp || b.metadata.name.localeCompare(a.metadata.name)).shift(); kdel(L, 'Pod', ns, p.metadata.name); kevent(L, ns, 'Normal', 'SuccessfulDelete', 'replicaset/' + r.metadata.name, `Deleted pod: ${p.metadata.name}`, 'replicaset-controller'); }
  const lvl = nsLabels(L, ns)['pod-security.kubernetes.io/enforce'];
  r.failed = null;
  while (pods.length < r.replicas) {
    const name = r.metadata.name + '-' + kid(r.metadata.name + (L.k8s.seq++), 5);
    if (lvl && lvl !== 'privileged') {
      const v = psaViolations(r.template.spec, lvl);
      if (v.length) { r.failed = `pods "${name}" is forbidden: violates PodSecurity "${lvl}:latest": ${v.join(', ')}`; kevent(L, ns, 'Warning', 'FailedCreate', 'replicaset/' + r.metadata.name, 'Error creating: ' + r.failed, 'replicaset-controller'); break; }
    }
    const p = { apiVersion: 'v1', kind: 'Pod', metadata: { name, namespace: ns, labels: clone(r.template.metadata.labels), uid: hex('pod' + name, 8) + '-' + hex(name + 'u', 4) + '-' + hex(name + 'v', 4) + '-' + hex(name + 'w', 4) + '-' + hex(name + 'z', 12), creationTimestamp: L.clock, ownerReferences: [{ apiVersion: 'apps/v1', kind: 'ReplicaSet', name: r.metadata.name, controller: true }] }, ownerRS: r.metadata.name, spec: clone(r.template.spec), status: {} };
    p.spec.serviceAccountName = p.spec.serviceAccountName || 'default';
    schedule(L, p); kput(L, p); pods.push(p);
    kevent(L, ns, 'Normal', 'SuccessfulCreate', 'replicaset/' + r.metadata.name, `Created pod: ${name}`, 'replicaset-controller');
  }
}
function hpaCtl(L, h) {
  const ns = h.metadata.namespace, ref = h.spec.scaleTargetRef || {}, d = kget(L, 'Deployment', ns, ref.name);
  h.status = { currentReplicas: d ? d.spec.replicas : 0, desiredReplicas: d ? d.spec.replicas : 0, current: null };
  if (!d) return;
  const m = (h.spec.metrics || []).find(x => x.type === 'Resource' && dget(x, 'resource.name') === 'cpu');
  const target = m ? dget(m, 'resource.target.averageUtilization') : null;
  const req = cpuM(dget(d.spec.template.spec.containers[0], 'resources.requests.cpu'));
  let want = d.spec.replicas;
  if (target && req) {
    const im = k8sImage(L, d.spec.template.spec.containers[0].image), A = APPS[im.ver] || { cpu: 20 };
    const total = (im.app === 'billetterie' ? A.cpu * load(L) * 3 : 10 * d.spec.replicas);
    const util = Math.round(total / Math.max(1, d.spec.replicas) / req * 100);
    h.status.current = util;
    want = Math.ceil(total / (req * target / 100));
  }
  want = Math.max(h.spec.minReplicas || 1, Math.min(h.spec.maxReplicas, want));
  h.status.desiredReplicas = want;
  if (want !== d.spec.replicas) { kevent(L, ns, 'Normal', 'SuccessfulRescale', 'horizontalpodautoscaler/' + h.metadata.name, `New size: ${want}; reason: ${h.status.current != null && want > d.spec.replicas ? 'cpu resource utilization (percentage of request) above target' : 'All metrics below target'}`, 'horizontal-pod-autoscaler'); d.spec.replicas = want; }
}
function reconcile(L) {
  for (let pass = 0; pass < 2; pass++) {
    klist(L, 'HorizontalPodAutoscaler').forEach(h => hpaCtl(L, h));
    klist(L, 'Deployment').forEach(d => deployCtl(L, d));
    klist(L, 'ReplicaSet').forEach(r => { if (!kget(L, 'Deployment', r.metadata.namespace, r.owner)) { klist(L, 'Pod', r.metadata.namespace).filter(p => p.ownerRS === r.metadata.name).forEach(p => kdel(L, 'Pod', p.metadata.namespace, p.metadata.name)); kdel(L, 'ReplicaSet', r.metadata.namespace, r.metadata.name); } else rsCtl(L, r); });
    klist(L, 'Pod').filter(p => !p.spec.nodeName && !p.static).forEach(p => schedule(L, p));
  }
  // traefik suit la release Helm
  const rel = L.helm && L.helm.rel['traefik/traefik'];
  if (rel) { const d = kget(L, 'Deployment', 'traefik', 'traefik'); const r = dget(rel.values, 'deployment.replicas') || 1; if (d && d.spec.replicas !== r && !klist(L, 'HorizontalPodAutoscaler', 'traefik').length) { d.spec.replicas = r; deployCtl(L, d); klist(L, 'ReplicaSet', 'traefik').forEach(x => rsCtl(L, x)); } }
}
CT.reconcile = reconcile; CT.rsOf = rsOf; CT.tmplHealthy = tmplHealthy; CT.intOrPct = intOrPct;
function deployStatus(L, d) {
  const pods = klist(L, 'Pod', d.metadata.namespace).filter(p => selMatch(d.spec.selector, p.metadata.labels) && p.ownerRS && kget(L, 'ReplicaSet', d.metadata.namespace, p.ownerRS) && kget(L, 'ReplicaSet', d.metadata.namespace, p.ownerRS).owner === d.metadata.name);
  const rs = rsOf(L, d), cur = rs.find(r => r.hash === podHash(d.spec.template));
  const views = pods.map(p => ({ p, v: podView(L, p) }));
  const ready = views.filter(x => x.v.ready).length;
  const updated = cur ? pods.filter(p => p.ownerRS === cur.metadata.name).length : 0;
  const curReady = cur ? views.filter(x => x.v.ready && x.p.ownerRS === cur.metadata.name).length : 0;
  const complete = updated === d.spec.replicas && curReady === d.spec.replicas && pods.length === d.spec.replicas;
  const deadline = !complete && d.rolloutAt != null && L.clock - d.rolloutAt > (d.spec.progressDeadlineSeconds || 600);
  return { replicas: pods.length, ready, updated, available: ready, complete, deadline, cur, rs, pods: views };
}
CT.deployStatus = deployStatus;

// ---------------------------------------------------------------------------------- Services, Endpoints, Ingress, accès HTTP
function endpointsOf(L, svc) {
  if (!svc.spec.selector) return [];
  const out = [];
  klist(L, 'Pod', svc.metadata.namespace).filter(p => mapMatch(svc.spec.selector, p.metadata.labels) && p.spec.nodeName).forEach(p => {
    const v = podView(L, p); if (!v.ready) return;
    (svc.spec.ports || []).forEach(sp => { const port = portNum(p.spec.containers[0], sp.targetPort); if (port != null) out.push({ pod: p, ip: p.status.podIP, port, svcPort: sp.port, named: typeof sp.targetPort === 'string' ? sp.targetPort : null }); });
  });
  return out;
}
CT.endpointsOf = endpointsOf;
function appHttp(L, pod, port, path) {
  const im = k8sImage(L, pod.spec.containers[0].image);
  if (im.app === 'billetterie') {
    if (port !== 3000) return { code: 0 };
    if (path === '/healthz') return { code: 200, body: '{"status":"ok","version":"' + im.ver + '"}' };
    if (path === '/readyz') { const env = resolveEnv(L, pod.metadata.namespace, pod.spec.containers[0]); const db = k8sDb(L, pod.metadata.namespace, pod.metadata.labels, env.vars || {}); return db.ok ? { code: 200, body: '{"status":"ready"}' } : { code: 503, body: '{"status":"db unavailable"}' }; }
    if (path === '/' || path.startsWith('/billets') || path.startsWith('/matchs')) return { code: 200, body: '{"service":"billetterie","version":"' + im.ver + '","matchs":[{"id":"AUR-ASM-2026-12-19","affiche":"Aurora – Montrouge","places":1840}]}' };
    return { code: 404, body: '{"message":"Route GET:' + path + ' not found","error":"Not Found","statusCode":404}' };
  }
  if (im.app === 'static' || im.app === 'nginx') return port === 80 || port === 8080 ? { code: 200, body: '<!doctype html><title>Boutique Aurora</title><h1>Boutique Aurora</h1>' } : { code: 0 };
  return { code: 0 };
}
// Requête depuis un pod (ou Traefik) vers un Service : DNS, NetworkPolicy, endpoints
function svcHttp(L, src, host, port, path) {
  const parts = host.replace(/\.svc\.cluster\.local$|\.svc$/, '').split('.');
  const sname = parts[0], sns = parts[1] || src.ns;
  if (!dnsOk(L, src)) return { curlErr: 6, msg: `curl: (6) Could not resolve host: ${host}` };
  const svc = kget(L, 'Service', sns, sname);
  if (!svc) return { curlErr: 6, msg: `curl: (6) Could not resolve host: ${host}` };
  const sp = (svc.spec.ports || []).find(p => p.port === port);
  if (!sp) return { curlErr: 28, msg: `curl: (28) Connection timed out after 3002 milliseconds` };
  const eps = endpointsOf(L, svc).filter(e => e.svcPort === port);
  if (!eps.length) return { curlErr: 7, msg: `curl: (7) Failed to connect to ${host} port ${port} after 1 ms: Couldn't connect to server` };
  const e = eps[0], np = npAllowed(L, src, { ns: sns, labels: e.pod.metadata.labels }, e.port, 'TCP', e.named);
  if (!np.ok) return { curlErr: 28, msg: `curl: (28) Connection timed out after 3002 milliseconds`, blocked: np.side };
  const r = appHttp(L, e.pod, e.port, path);
  return r.code ? r : { curlErr: 7, msg: `curl: (7) Failed to connect to ${host} port ${port} after 1 ms: Couldn't connect to server` };
}
const TRAEFIK = { ns: 'traefik', labels: { 'app.kubernetes.io/name': 'traefik', 'app.kubernetes.io/instance': 'traefik-traefik' } };
const PUBLIC_DNS = { 'billetterie.aurora-sport.fr': '10.20.40.50', 'boutique.aurora-sport.fr': '10.20.40.50', 'k8s-api.aurora.local': '10.20.40.10', 'registry.aurora.local': '10.20.0.62', 'pg01.aurora.local': '10.20.0.70' };
function lbIp(L) { const s = kget(L, 'Service', 'traefik', 'traefik'); return s && s.lbIp; }
function k8sHttp(L, h, port, path, scheme, insecure) {
  const ip = PUBLIC_DNS[h] || (/^\d+\.\d+\.\d+\.\d+$/.test(h) ? h : null);
  if (!ip) return { curlErr: 6, msg: `curl: (6) Could not resolve host: ${h}` };
  if (ip === '10.20.0.70' && port === 5432) return { curlErr: 52, msg: 'curl: (52) Empty reply from server' };
  const tr = kget(L, 'Deployment', 'traefik', 'traefik');
  const trReady = tr ? deployStatus(L, tr).ready : 0;
  if (ip !== lbIp(L) || !trReady || ![80, 443].includes(port)) return { curlErr: 7, msg: `curl: (7) Failed to connect to ${h} port ${port} after 2 ms: Couldn't connect to server` };
  const ings = klist(L, 'Ingress').filter(i => (i.spec.ingressClassName || 'traefik') === 'traefik');
  const rule = (() => { for (const i of ings) for (const r of i.spec.rules || []) if (!r.host || r.host === h) for (const p of dget(r, 'http.paths') || []) { const pp = p.path || '/'; if (p.pathType === 'Exact' ? path === pp : path.startsWith(pp)) return { i, p }; } return null; })();
  if (scheme === 'http') return { code: 301, body: 'Moved Permanently', location: 'https://' + h + path };
  if (!insecure) {
    const tls = rule && (rule.i.spec.tls || []).find(t => (t.hosts || []).includes(h));
    const sec = tls && kget(L, 'Secret', rule.i.metadata.namespace, tls.secretName);
    if (!sec || sec.type !== 'kubernetes.io/tls') return { curlErr: 60, msg: 'curl: (60) SSL certificate problem: self-signed certificate\nMore details here: https://curl.se/docs/sslcerts.html\n\ncurl failed to verify the legitimacy of the server and therefore could not\nestablish a secure connection to it. To learn more about this situation and\nhow to fix it, please visit the webpage mentioned above.' };
  }
  if (!rule) return { code: 404, body: '404 page not found' };
  const svc = kget(L, 'Service', rule.i.metadata.namespace, rule.p.backend.service.name);
  const bp = rule.p.backend.service.port || {};
  const sp = svc && (svc.spec.ports || []).find(x => x.port === bp.number || (bp.name && x.name === bp.name));
  const eps = svc && sp ? endpointsOf(L, svc).filter(e => e.svcPort === sp.port) : [];
  if (!eps.length) return { code: 404, body: '404 page not found' };
  const e = eps[0], np = npAllowed(L, TRAEFIK, { ns: svc.metadata.namespace, labels: e.pod.metadata.labels }, e.port, 'TCP', e.named);
  if (!np.ok) return { code: 504, body: 'Gateway Timeout' };
  const r = appHttp(L, e.pod, e.port, path);
  return r.code ? r : { code: 502, body: 'Bad Gateway' };
}
CT.k8sHttp = (L, h, port, path, scheme, insecure) => k8sHttp(L, h, port, path, scheme, insecure);
CT.svcHttp = svcHttp; CT.appHttp = appHttp; CT.TRAEFIK = TRAEFIK; CT.PUBLIC_DNS = PUBLIC_DNS;
// Vérification « de bout en bout » utilisée par les objectifs : la billetterie publique répond-elle ?
function publicOk(L, path) { const r = k8sHttp(L, 'billetterie.aurora-sport.fr', 443, path || '/readyz', 'https'); return r.code === 200 ? r : null; }
CT.publicOk = publicOk;

// ---------------------------------------------------------------------------------- RBAC
const API_GROUP = { deployments: 'apps', replicasets: 'apps', daemonsets: 'apps', statefulsets: 'apps', ingresses: 'networking.k8s.io', networkpolicies: 'networking.k8s.io', roles: 'rbac.authorization.k8s.io', rolebindings: 'rbac.authorization.k8s.io', clusterroles: 'rbac.authorization.k8s.io', clusterrolebindings: 'rbac.authorization.k8s.io', horizontalpodautoscalers: 'autoscaling', poddisruptionbudgets: 'policy' };
function ruleAllows(r, verb, res, grp, name) {
  const g = (r.apiGroups || []).includes('*') || (r.apiGroups || []).includes(grp);
  const rs = (r.resources || []).includes('*') || (r.resources || []).includes(res);
  const v = (r.verbs || []).includes('*') || (r.verbs || []).includes(verb);
  const n = !r.resourceNames || !r.resourceNames.length || (name && r.resourceNames.includes(name));
  return g && rs && v && n;
}
function subjMatch(s, who) {
  if (who.sa) return (s.kind === 'ServiceAccount' && s.name === who.sa.name && s.namespace === who.sa.ns) || (s.kind === 'Group' && ['system:serviceaccounts', 'system:serviceaccounts:' + who.sa.ns, 'system:authenticated'].includes(s.name));
  return (s.kind === 'User' && s.name === who.user) || (s.kind === 'Group' && (who.groups || []).concat(['system:authenticated']).includes(s.name));
}
function canI(L, who, verb, resource, ns, name) {
  let res = resource.toLowerCase(); const sub = res.includes('/') ? res : null;
  const kind = kindOf(res.split('/')[0]); if (kind) res = KINDS[kind].pl + (sub ? '/' + sub.split('/')[1] : '');
  const grp = API_GROUP[res.split('/')[0]] || '';
  const rolesFor = (bindings) => bindings.filter(b => (b.subjects || []).some(s => subjMatch(s, who))).map(b => b.roleRef.kind === 'ClusterRole' ? kget(L, 'ClusterRole', null, b.roleRef.name) : kget(L, 'Role', b.metadata.namespace, b.roleRef.name)).filter(Boolean);
  const crs = rolesFor(klist(L, 'ClusterRoleBinding'));
  if (crs.some(r => (r.rules || []).some(x => ruleAllows(x, verb, res, grp, name)))) return true;
  if (!ns) return false;
  const rs = rolesFor(klist(L, 'RoleBinding', ns));
  return rs.some(r => (r.rules || []).some(x => ruleAllows(x, verb, res, grp, name)));
}
CT.canI = canI; CT.API_GROUP = API_GROUP;

// ---------------------------------------------------------------------------------- PDB et éviction (drain)
function pdbStatus(L, pdb) {
  const ns = pdb.metadata.namespace;
  const pods = klist(L, 'Pod', ns).filter(p => selMatch(pdb.spec.selector, p.metadata.labels));
  const healthy = pods.filter(p => podView(L, p).ready).length, expected = pods.length;
  const desired = pdb.spec.minAvailable != null ? intOrPct(pdb.spec.minAvailable, expected, true) : Math.max(0, expected - intOrPct(pdb.spec.maxUnavailable, expected, true));
  return { healthy, desired, expected, allowed: Math.max(0, healthy - desired) };
}
function evict(L, p) { // renvoie null si l'éviction est acceptée, sinon le message de refus
  const ns = p.metadata.namespace;
  for (const pdb of klist(L, 'PodDisruptionBudget', ns).filter(b => selMatch(b.spec.selector, p.metadata.labels))) {
    const st = pdbStatus(L, pdb);
    if (st.allowed < 1) return 'Cannot evict pod as it would violate the pod\'s disruption budget.';
  }
  kdel(L, 'Pod', ns, p.metadata.name);
  kevent(L, ns, 'Normal', 'Killing', 'pod/' + p.metadata.name, 'Stopping container ' + p.spec.containers[0].name, 'kubelet');
  reconcile(L);
  return null;
}
CT.pdbStatus = pdbStatus; CT.evict = evict;

// ---------------------------------------------------------------------------------- Helm
const CHARTS = {
  'traefik/traefik': { url: 'https://traefik.github.io/charts', desc: 'A Traefik based Kubernetes ingress controller', versions: [['38.0.1', 'v3.6.4'], ['37.4.0', 'v3.6.2'], ['37.3.0', 'v3.5.6'], ['37.1.2', 'v3.5.3']],
    defaults: { deployment: { replicas: 1, podDisruptionBudget: { enabled: false } }, ingressClass: { enabled: true, isDefaultClass: true }, service: { type: 'LoadBalancer', annotations: {} }, ports: { web: { port: 8000, exposedPort: 80 }, websecure: { port: 8443, exposedPort: 443, tls: { enabled: true } } }, resources: {}, logs: { general: { level: 'INFO' } } } },
  'metrics-server/metrics-server': { url: 'https://kubernetes-sigs.github.io/metrics-server/', desc: 'Metrics Server is a scalable, efficient source of container resource metrics for Kubernetes built-in autoscaling pipelines.', versions: [['3.13.0', '0.8.0']], defaults: { replicas: 1 } },
};
CT.CHARTS = CHARTS;
function helmApply(L, rel) { // effets d'une release sur le cluster
  if (rel.chart === 'traefik') {
    const d = kget(L, 'Deployment', rel.ns, 'traefik'), all = merge(CHARTS['traefik/traefik'].defaults, rel.values);
    if (d) { d.spec.replicas = dget(all, 'deployment.replicas') || 1; d.spec.template.spec.containers[0].image = 'docker.io/traefik:' + rel.app; }
    const s = kget(L, 'Service', rel.ns, 'traefik');
    if (s) { const want = dget(all, 'service.annotations') && all.service.annotations['metallb.io/loadBalancerIPs']; s.metadata.annotations = Object.assign({}, all.service.annotations || {}); s.lbIp = want || s.lbIp; }
    reconcile(L);
  }
}
CT.helmApply = helmApply;
// =====================================================================================  manifestes de référence (cluster existant et étapes déjà franchies)
const M = {};
M.system = `apiVersion: v1
kind: Namespace
metadata:
  name: kube-system
---
apiVersion: v1
kind: Namespace
metadata:
  name: kube-public
---
apiVersion: v1
kind: Namespace
metadata:
  name: kube-node-lease
---
apiVersion: v1
kind: Namespace
metadata:
  name: default
---
apiVersion: v1
kind: Namespace
metadata:
  name: traefik
---
apiVersion: v1
kind: Namespace
metadata:
  name: boutique
  labels:
    aurora.fr/equipe: commerce
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: coredns
  namespace: kube-system
  labels:
    k8s-app: kube-dns
spec:
  replicas: 2
  selector:
    matchLabels:
      k8s-app: kube-dns
  template:
    metadata:
      labels:
        k8s-app: kube-dns
    spec:
      priorityClassName: system-cluster-critical
      tolerations:
        - key: node-role.kubernetes.io/control-plane
          effect: NoSchedule
      nodeSelector:
        node-role.kubernetes.io/control-plane: ""
      containers:
        - name: coredns
          image: registry.k8s.io/coredns/coredns:v1.13.1
          resources:
            requests:
              cpu: 100m
              memory: 70Mi
            limits:
              memory: 170Mi
---
apiVersion: v1
kind: Service
metadata:
  name: kube-dns
  namespace: kube-system
  labels:
    k8s-app: kube-dns
spec:
  clusterIP: 10.96.0.10
  selector:
    k8s-app: kube-dns
  ports:
    - name: dns
      port: 53
      protocol: UDP
    - name: dns-tcp
      port: 53
      protocol: TCP
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: metrics-server
  namespace: kube-system
  labels:
    k8s-app: metrics-server
spec:
  replicas: 1
  selector:
    matchLabels:
      k8s-app: metrics-server
  template:
    metadata:
      labels:
        k8s-app: metrics-server
    spec:
      containers:
        - name: metrics-server
          image: registry.k8s.io/metrics-server/metrics-server:v0.8.0
          resources:
            requests:
              cpu: 100m
              memory: 200Mi
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: traefik
  namespace: traefik
  labels:
    app.kubernetes.io/name: traefik
    app.kubernetes.io/instance: traefik-traefik
    app.kubernetes.io/managed-by: Helm
spec:
  replicas: 1
  selector:
    matchLabels:
      app.kubernetes.io/name: traefik
      app.kubernetes.io/instance: traefik-traefik
  template:
    metadata:
      labels:
        app.kubernetes.io/name: traefik
        app.kubernetes.io/instance: traefik-traefik
    spec:
      serviceAccountName: traefik
      containers:
        - name: traefik
          image: docker.io/traefik:v3.6.2
          ports:
            - name: web
              containerPort: 8000
            - name: websecure
              containerPort: 8443
          resources:
            requests:
              cpu: 100m
              memory: 128Mi
---
apiVersion: v1
kind: Service
metadata:
  name: traefik
  namespace: traefik
  labels:
    app.kubernetes.io/name: traefik
  annotations:
    metallb.io/loadBalancerIPs: 10.20.40.50
spec:
  type: LoadBalancer
  selector:
    app.kubernetes.io/name: traefik
    app.kubernetes.io/instance: traefik-traefik
  ports:
    - name: web
      port: 80
      targetPort: web
    - name: websecure
      port: 443
      targetPort: websecure
---
apiVersion: networking.k8s.io/v1
kind: IngressClass
metadata:
  name: traefik
  annotations:
    ingressclass.kubernetes.io/is-default-class: "true"
spec:
  controller: traefik.io/ingress-controller
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: boutique-web
  namespace: boutique
  labels:
    app: boutique-web
spec:
  replicas: 2
  selector:
    matchLabels:
      app: boutique-web
  template:
    metadata:
      labels:
        app: boutique-web
    spec:
      containers:
        - name: web
          image: registry.aurora.local/aurora/boutique:2.3.1
          ports:
            - containerPort: 8080
          resources:
            requests:
              cpu: 50m
              memory: 64Mi
            limits:
              memory: 128Mi
---
apiVersion: v1
kind: Service
metadata:
  name: boutique-web
  namespace: boutique
spec:
  selector:
    app: boutique-web
  ports:
    - port: 80
      targetPort: 8080
---
apiVersion: v1
kind: Secret
metadata:
  name: boutique-tls
  namespace: boutique
type: kubernetes.io/tls
stringData:
  tls.crt: "-----BEGIN CERTIFICATE----- (boutique.aurora-sport.fr)"
  tls.key: "-----BEGIN PRIVATE KEY----- (boutique)"
---
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: boutique
  namespace: boutique
spec:
  ingressClassName: traefik
  tls:
    - hosts: [boutique.aurora-sport.fr]
      secretName: boutique-tls
  rules:
    - host: boutique.aurora-sport.fr
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: boutique-web
                port:
                  number: 80
`;
M.rbac = `apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: cluster-admin
rules:
  - apiGroups: ["*"]
    resources: ["*"]
    verbs: ["*"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: admin
rules:
  - apiGroups: ["", "apps", "networking.k8s.io", "autoscaling", "policy", "rbac.authorization.k8s.io"]
    resources: ["*"]
    verbs: ["*"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: edit
rules:
  - apiGroups: ["", "apps", "networking.k8s.io", "autoscaling", "policy"]
    resources: ["pods", "pods/log", "pods/exec", "services", "configmaps", "secrets", "deployments", "replicasets", "ingresses", "networkpolicies", "horizontalpodautoscalers", "poddisruptionbudgets", "serviceaccounts", "endpoints", "events"]
    verbs: ["get", "list", "watch", "create", "update", "patch", "delete"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: view
rules:
  - apiGroups: ["", "apps", "networking.k8s.io", "autoscaling", "policy"]
    resources: ["pods", "pods/log", "services", "configmaps", "deployments", "replicasets", "ingresses", "networkpolicies", "horizontalpodautoscalers", "poddisruptionbudgets", "serviceaccounts", "endpoints", "events"]
    verbs: ["get", "list", "watch"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRoleBinding
metadata:
  name: aurora-k8s-admins
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: ClusterRole
  name: cluster-admin
subjects:
  - apiGroup: rbac.authorization.k8s.io
    kind: Group
    name: aurora:k8s-admins
`;
M.ns = `apiVersion: v1
kind: Namespace
metadata:
  name: billetterie
  labels:
    aurora.fr/equipe: billetterie
`;
M.deploy = (tag, extra) => `apiVersion: apps/v1
kind: Deployment
metadata:
  name: api
  namespace: billetterie
  labels:
    app: api
spec:
  replicas: 3
  selector:
    matchLabels:
      app: api
  template:
    metadata:
      labels:
        app: api
    spec:
${extra && extra.podSC ? extra.podSC : ''}      containers:
        - name: api
          image: registry.aurora.local/aurora/billetterie:${tag}
          ports:
            - name: http
              containerPort: 3000
          envFrom:
            - configMapRef:
                name: api-config
          env:
            - name: DB_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: api-db
                  key: DB_PASSWORD
          resources:
            requests:
              cpu: 250m
              memory: 192Mi
            limits:
              memory: 256Mi
          readinessProbe:
            httpGet:
              path: /readyz
              port: http
            periodSeconds: 5
          livenessProbe:
            httpGet:
              path: /healthz
              port: http
            initialDelaySeconds: 10
            periodSeconds: 10
${extra && extra.cSC ? extra.cSC : ''}`;
M.service = `apiVersion: v1
kind: Service
metadata:
  name: api
  namespace: billetterie
spec:
  selector:
    app: api
  ports:
    - name: http
      port: 80
      targetPort: http
`;
M.ingress = `apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: billetterie
  namespace: billetterie
spec:
  ingressClassName: traefik
  tls:
    - hosts:
        - billetterie.aurora-sport.fr
      secretName: billetterie-tls
  rules:
    - host: billetterie.aurora-sport.fr
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: api
                port:
                  number: 80
`;
M.podSC = `      securityContext:
        runAsNonRoot: true
        runAsUser: 1000
        seccompProfile:
          type: RuntimeDefault
`;
M.cSC = `          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop: ["ALL"]
`;
M.netpol = `apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny
  namespace: billetterie
spec:
  podSelector: {}
  policyTypes: [Ingress, Egress]
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: api-from-traefik
  namespace: billetterie
spec:
  podSelector:
    matchLabels:
      app: api
  policyTypes: [Ingress]
  ingress:
    - from:
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: traefik
          podSelector:
            matchLabels:
              app.kubernetes.io/name: traefik
      ports:
        - port: 3000
          protocol: TCP
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: api-egress
  namespace: billetterie
spec:
  podSelector:
    matchLabels:
      app: api
  policyTypes: [Egress]
  egress:
    - to:
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: kube-system
          podSelector:
            matchLabels:
              k8s-app: kube-dns
      ports:
        - port: 53
          protocol: UDP
        - port: 53
          protocol: TCP
    - to:
        - ipBlock:
            cidr: 10.20.0.70/32
      ports:
        - port: 5432
          protocol: TCP
`;
CT.M = M;

// =====================================================================================  monde initial et scénarios des missions
const T0 = 1797408600; // mercredi 16 décembre 2026, 08 h 10 UTC
const NODES = [['k8s-cp01', '10.20.40.11', 'cp'], ['k8s-cp02', '10.20.40.12', 'cp'], ['k8s-cp03', '10.20.40.13', 'cp'], ['k8s-w01', '10.20.40.21', 'w'], ['k8s-w02', '10.20.40.22', 'w'], ['k8s-w03', '10.20.40.23', 'w']];
function applyAll(L, yamlText, ns) { for (const o of yamlParseAll(yamlText)) { const r = kApply(L, o, { ns: ns || 'default', mode: 'apply', src: 'preset' }); if (r.err) throw new Error('preset : ' + r.err); } }
function k8sWorld(L) {
  L.k8s = { ctx: 'aurora-prod', ns: 'default', user: 'oidc:quentin@aurora-sport.fr', groups: ['aurora:k8s-admins'], o: {}, events: [], seq: 1, match: false, pf: [],
    nodes: NODES.map(([name, ip, r], i) => ({ name, ip, idx: i, role: r, cpu: r === 'cp' ? 3800 : 7800, mem: r === 'cp' ? 7400 : 30400, created: T0 - 86400 * 212,
      labels: Object.assign({ 'kubernetes.io/hostname': name, 'kubernetes.io/os': 'linux', 'kubernetes.io/arch': 'amd64' }, r === 'cp' ? { 'node-role.kubernetes.io/control-plane': '' } : { 'node-role.kubernetes.io/worker': '' }),
      taints: r === 'cp' ? [{ key: 'node-role.kubernetes.io/control-plane', effect: 'NoSchedule' }] : [], unschedulable: false, cond: {} })) };
  const save = L.clock; L.clock = T0 - 86400 * 212;
  for (const o of yamlParseAll(M.system)) { if (o.kind === 'Namespace') { const r = kApply(L, o, { ns: 'default', mode: 'apply', src: 'preset' }); if (r.err) throw new Error(r.err); } }
  applyAll(L, M.rbac);
  for (const o of yamlParseAll(M.system)) if (o.kind !== 'Namespace') { L.clock += 3600; const r = kApply(L, o, { ns: 'default', mode: 'apply', src: 'preset' }); if (r.err) throw new Error(r.err); }
  kget(L, 'Service', 'traefik', 'traefik').lbIp = '10.20.40.50';
  // pods statiques du plan de contrôle et DaemonSet Cilium
  L.k8s.nodes.forEach(nd => {
    const sp = (name, image, ns, labels, owner) => kput(L, { apiVersion: 'v1', kind: 'Pod', static: true, owner, metadata: { name, namespace: ns, labels, uid: hex(name, 8) + '-' + hex(name + '1', 4) + '-' + hex(name + '2', 4) + '-' + hex(name + '3', 4) + '-' + hex(name + '4', 12), creationTimestamp: T0 - 86400 * 212 }, spec: { nodeName: nd.name, containers: [{ name: name.split('-')[0], image }] }, status: { podIP: nd.role === 'cp' && owner === 'Node' ? nd.ip : nd.ip } });
    if (nd.role === 'cp') ['etcd', 'kube-apiserver', 'kube-controller-manager', 'kube-scheduler'].forEach(c => sp(c + '-' + nd.name, c === 'etcd' ? 'registry.k8s.io/etcd:3.6.5-0' : 'registry.k8s.io/' + c + ':v1.35.0', 'kube-system', { component: c, tier: 'control-plane' }, 'Node'));
    sp('cilium-' + kid('cil' + nd.name, 5), 'quay.io/cilium/cilium:v1.18.4', 'kube-system', { 'k8s-app': 'cilium' }, 'DaemonSet');
  });
  L.clock = save;
  L.helm = { repos: [], rel: { 'traefik/traefik': { name: 'traefik', ns: 'traefik', chart: 'traefik', version: '37.4.0', app: 'v3.6.2', rev: 1, status: 'deployed', updated: T0 - 86400 * 41,
    values: yamlParseAll(fsRead(L, 'bastion', '/home/quentin/helm/traefik-values.yaml'))[0], hist: [{ rev: 1, updated: T0 - 86400 * 41, status: 'deployed', chart: 'traefik-37.4.0', app: 'v3.6.2', desc: 'Install complete' }] } } };
  reconcile(L);
}
function world() {
  const L = { v: 1, clock: T0, ev: [], seen: {}, ui: {}, R: {}, n: 0,
    hosts: { build01: { fs: hostFS('build01') }, bastion: { fs: hostFS('bastion') } },
    docker: { build01: newEngine('docker') }, podman: newEngine('podman'),
    registry: { 'registry.aurora.local/aurora/billetterie': { '1.3.2': { digest: hex('d132', 64), size: 1490, created: T0 - 86400 * 70, app: '1.3.2' }, '1.4.0': { digest: hex('d140', 64), size: 1530, created: T0 - 86400 * 20, app: '1.4.0' } },
      'registry.aurora.local/aurora/boutique': { '2.3.1': { digest: hex('b231', 64), size: 31, created: T0 - 86400 * 33, kind: 'static' } } } };
  k8sWorld(L);
  const D = L.docker.build01;
  ['node:24-bookworm', 'alpine:3.23'].forEach(k => { D.images.push(baseImage(L, k, 86400 * 30)); D.pulled.push(k); });
  return L;
}
function legacy(L, D, name, image, state, code, ago, ports) {
  if (!findImage(D, image)) { const b = baseInfo(image); const im = baseImage(L, b.key, ago + 86400); im.tags = [normRef(image).key]; if (!D.images.some(i => i.id === im.id)) D.images.push(im); else D.images.find(i => i.id === im.id).tags.push(normRef(image).key); }
  const img = findImage(D, image), c = { id: hex('legacy' + name, 64), name, image, imageId: img.id, created: L.clock - ago, started: L.clock - ago + 2, cmd: [], env: [], mounts: [], ports: ports || [], restart: 'no', nets: {}, state, exitCode: code, finished: state === 'exited' ? L.clock - ago + 600 : null, logs: [], labels: {} };
  connect(D, c, 'bridge'); D.containers.push(c);
  if (img.app === 'nginx') c.logs = ['/docker-entrypoint.sh: Configuration complete; ready for start up', '2026/12/02 14:03:11 [notice] 1#1: nginx/1.29.3', '172.17.0.1 - - [02/Dec/2026:14:05:42 +0000] "GET / HTTP/1.1" 200 615 "-" "curl/8.14.1" "-"'];
  return c;
}
function m2Dockerfile() { return `FROM node:24-bookworm
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build
ENV NODE_ENV=production
EXPOSE 3000
USER node
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 CMD ["curl", "-fsS", "http://127.0.0.1:3000/healthz"]
CMD ["node", "dist/server.js"]
`; }
const IGNORE = 'node_modules\n.git\n.env\n.env.*\nsecrets\nDockerfile\n*.md\n';
CT.m2Dockerfile = m2Dockerfile; CT.IGNORE = IGNORE;
const PRESET = {
  1(L) {
    const D = L.docker.build01;
    legacy(L, D, 'essai-nginx', 'nginx:latest', 'exited', 0, 86400 * 14);
    legacy(L, D, 'essai-node', 'node:24-bookworm', 'exited', 137, 86400 * 9);
    legacy(L, D, 'apercu-2025', 'nginx:latest', 'running', 0, 86400 * 21, [{ ip: '0.0.0.0', host: 8080, cont: 80, proto: 'tcp' }]).restart = 'always';
  },
  2(L) { },
  3(L) {
    const D = L.docker.build01;
    fsWrite(L, 'build01', '/srv/billetterie/.dockerignore', IGNORE);
    fsWrite(L, 'build01', '/srv/billetterie/Dockerfile', m2Dockerfile());
    const r = dockerBuild(L, 'build01', { ctx: '/srv/billetterie', ctxArg: '.', tags: ['registry.aurora.local/aurora/billetterie:1.4.0'] });
    if (r.err) throw new Error('preset 3 : ' + r.err);
    fsWrite(L, 'build01', '/srv/billetterie/package.json', PKG('1.5.0'));
    fsWrite(L, 'build01', '/srv/billetterie/package-lock.json', fsRead(L, 'build01', '/srv/billetterie/package-lock.json').replace('"1.4.0"', '"1.5.0"'));
    L.ev = [];
  },
  4(L) {
    const D = L.docker.build01;
    fsWrite(L, 'build01', '/srv/billetterie/.dockerignore', IGNORE);
    L.registry['registry.aurora.local/aurora/billetterie']['1.5.0'] = { digest: hex('d150', 64), size: 204.6, created: T0 - 86400 * 6, app: '1.5.0' };
    D.images.push(regImage('registry.aurora.local/aurora/billetterie', '1.5.0', { created: T0 - 86400 * 6 }));
  },
  5(L) { regFull(L); },
  6(L) { regFull(L); applyAll(L, M.ns); applyAll(L, cmYaml(false)); applyAll(L, secretYaml()); applyAll(L, M.deploy('1.5.0')); applyAll(L, M.service); },
  7(L) {
    PRESET[6](L);
    applyAll(L, cmYaml(true)); kApply(L, { apiVersion: 'v1', kind: 'Secret', metadata: { name: 'billetterie-tls', namespace: 'billetterie' }, type: 'kubernetes.io/tls', data: { 'tls.crt': b64e('crt'), 'tls.key': b64e('key') } }, { ns: 'billetterie', mode: 'create' });
    const y = M.deploy('1.6.0').replace('  replicas: 3\n', '  replicas: 3\n  strategy:\n    type: RollingUpdate\n    rollingUpdate:\n      maxSurge: 1\n      maxUnavailable: 0\n');
    applyAll(L, y); applyAll(L, M.ingress);
  },
  8(L) {
    PRESET[7](L);
    applyAll(L, `apiVersion: v1\nkind: ServiceAccount\nmetadata:\n  name: ci-deployer\n  namespace: billetterie\n`);
    applyAll(L, M.deploy('1.6.0', { podSC: M.podSC, cSC: M.cSC }).replace('  replicas: 3\n', '  replicas: 3\n  strategy:\n    type: RollingUpdate\n    rollingUpdate:\n      maxSurge: 1\n      maxUnavailable: 0\n'));
    const ns = kget(L, 'Namespace', null, 'billetterie'); ns.metadata.labels['pod-security.kubernetes.io/enforce'] = 'restricted';
    applyAll(L, M.netpol);
    // samedi 19 décembre, 19 h 40 : coup d'envoi à 21 h, ouverture des ventes de dernière minute
    L.clock += 3 * 86400 + 11 * 3600 + 30 * 60;
    const w2 = L.k8s.nodes.find(n => n.name === 'k8s-w02');
    w2.cond.DiskPressure = true; w2.taints.push({ key: 'node.kubernetes.io/disk-pressure', effect: 'NoSchedule' });
    L.k8s.match = true; L.k8s.matchSince = L.clock - 1560;
    reconcile(L);
  },
};
function regFull(L) {
  const r = L.registry['registry.aurora.local/aurora/billetterie'];
  r['1.5.0'] = { digest: hex('d150', 64), size: 204.6, created: T0 - 86400 * 6, app: '1.5.0' };
  r['1.6.0'] = { digest: hex('d160', 64), size: 206.1, created: T0 - 3600 * 20, app: '1.6.0' };
}
function cmYaml(pay) { return `apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: api-config\n  namespace: billetterie\ndata:\n  DB_HOST: pg01.aurora.local\n  DB_NAME: billetterie\n  DB_USER: billetterie\n  LOG_LEVEL: info\n  NODE_ENV: production\n${pay ? '  PAYMENT_URL: ' + CT.PAY + '\n' : ''}`; }
function secretYaml() { return `apiVersion: v1\nkind: Secret\nmetadata:\n  name: api-db\n  namespace: billetterie\ntype: Opaque\ndata:\n  DB_PASSWORD: ${b64e(CT.DB.pwd)}\n`; }
CT.cmYaml = cmYaml;
function createLab(spec) {
  const L = world();
  L.spec = { id: spec && spec.id, n: spec && spec.n || 0, routers: Object.keys((spec && spec.routers) || {}) };
  L.n = L.spec.n;
  if (PRESET[L.n]) PRESET[L.n](L);
  L.ev = []; L.seen = {}; L.ui = {}; L.R = {};
  return L;
}
function snapshot(L) { const R = L.R; L.R = {}; const s = JSON.stringify(L); L.R = R; return s; }
function restore(spec, snap) {
  try { const L = typeof snap === 'string' ? JSON.parse(snap) : clone(snap); if (!L || !L.k8s || !L.hosts) return createLab(spec); L.R = {}; return L; }
  catch (e) { return createLab(spec); }
}
CT.createLab = createLab; CT.snapshot = snapshot; CT.restore = restore; CT.T0 = T0;

// =====================================================================================  assistants pour les objectifs (labs.js)
CT.api = {
  ev: (L, t, f) => (L.ev || []).some(e => e.t === t && (!f || f(e))),
  file: (L, host, p) => fsRead(L, host, p),
  img: (L, ref, host) => findImage(L.docker[host || 'build01'], ref),
  ctr: (L, name, host) => L.docker[host || 'build01'].containers.find(c => c.name === name) || null,
  health: (L, c, host) => { const h = health(L, host || 'build01', L.docker[host || 'build01'], c, true); return h && h.status; },
  envOf: (L, c, host) => { const D = L.docker[host || 'build01']; return envOf(D.images.find(i => i.id === c.imageId), c); },
  get: (L, kind, ns, name) => kget(L, kind, ns, name),
  list: (L, kind, ns) => klist(L, kind, ns),
  dstat: (L, ns, name) => { const d = kget(L, 'Deployment', ns, name); return d ? deployStatus(L, d) : null; },
  pod: (L, p) => podView(L, p),
  canI: (L, sa, verb, res, ns) => canI(L, { sa }, verb, res, ns),
  publicOk: (L, path) => publicOk(L, path),
  svcHttp: (L, src, host, port, path) => svcHttp(L, src, host, port, path),
  psa: (spec, lvl) => psaViolations(spec, lvl),
  b64d, memMi, cpuM, dget, selMatch, rsOf: (L, d) => rsOf(L, d), pdbStatus: (L, p) => pdbStatus(L, p), scan, endpointsOf: (L, s) => endpointsOf(L, s),
};
})(typeof window !== 'undefined' ? window : globalThis);

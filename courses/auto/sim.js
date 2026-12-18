/* Uptime · Automatisation réseau — modèle pur du simulateur (sans DOM), namespace G.AUTO.
   Analyseur YAML (sous-ensemble fidèle, messages d'erreur de PyYAML), moteur Jinja2 (variables, filtres, boucles,
   conditions), switches Catalyst IOS XE (VLAN, interfaces, NTP, running et startup-config), diff unifié, NetBox 4
   (sites, équipements, VLAN, contextes de configuration, API REST en lecture), inventaires Ansible (fichier YAML ou
   plugin netbox.netbox.nb_inventory), cycle de vie d'une mission (createLab, snapshot, restore) et assistants des objectifs.
   L'interpréteur (shell, Ansible, Git, curl, gnmic, CLI IOS) est dans engine.js. */
(function (G) {
'use strict';
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
const clone = o => JSON.parse(JSON.stringify(o));
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const stamp = () => { const d = new Date(); return `*${MON[d.getMonth()]} ${String(d.getDate()).padStart(2)} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}:${String(d.getSeconds()).padStart(2,'0')}: `; };
const HOME = '/home/netops/netops';

// ================================================================ YAML (sous-ensemble)
function yerr(ln, col, msg, src) { const e = new Error(msg); e.yaml = { ln, col, msg, src }; return e; }
function stripC(s) { let q = null; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === q) q = null; } else if (c === '"' || c === "'") q = c; else if (c === '#' && (i === 0 || /\s/.test(s[i - 1]))) return s.slice(0, i).replace(/\s+$/, ''); } return s.replace(/\s+$/, ''); }
function splitKV(t) {
  let q = null; if (/^[\[{]/.test(t) && !/^\{\{/.test(t)) return null;
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === q) q = null; continue; } if ((c === '"' || c === "'") && i === 0) { q = c; continue; } if (c === ':' && (i === t.length - 1 || t[i + 1] === ' ')) { let k = t.slice(0, i).trim(); if (/^(["']).*\1$/.test(k)) k = k.slice(1, -1); return [k, t.slice(i + 1).trim()]; } }
  return null;
}
function splitTop(s) { const o = []; let d = 0, q = null, cur = ''; for (const c of s) { if (q) { cur += c; if (c === q) q = null; continue; } if (c === '"' || c === "'") { q = c; cur += c; continue; } if ('[{'.includes(c)) d++; if (']}'.includes(c)) d--; if (c === ',' && !d) { o.push(cur.trim()); cur = ''; } else cur += c; } if (cur.trim()) o.push(cur.trim()); return o; }
function scal(v, ln, src) {
  if (/^\{\{/.test(v)) throw yerr(ln, 1, 'We could be wrong, but this one looks like it might be an issue with missing quotes. Always quote template expression brackets when they start a value. For instance:\n\n    with_items:\n      - {{ foo }}\n\nShould be written as:\n\n    with_items:\n      - "{{ foo }}"', src);
  if (/^"/.test(v)) { if (!/^"(?:[^"\\]|\\.)*"$/.test(v)) throw yerr(ln, 1, 'found unexpected end of stream while scanning a quoted scalar', src); return v.slice(1, -1).replace(/\\"/g, '"').replace(/\\n/g, '\n'); }
  if (/^'/.test(v)) { if (!/^'(?:[^']|'')*'$/.test(v)) throw yerr(ln, 1, 'found unexpected end of stream while scanning a quoted scalar', src); return v.slice(1, -1).replace(/''/g, "'"); }
  if (/^\[/.test(v)) { if (!/\]$/.test(v)) throw yerr(ln, 1, 'did not find expected \',\' or \']\'', src); return splitTop(v.slice(1, -1)).map(x => scal(x, ln, src)); }
  if (/^\{/.test(v)) { if (!/\}$/.test(v)) throw yerr(ln, 1, 'did not find expected \',\' or \'}\'', src); const o = {}; for (const p of splitTop(v.slice(1, -1))) { const kv = splitKV(p); if (!kv) throw yerr(ln, 1, 'did not find expected \':\'', src); o[kv[0]] = scal(kv[1], ln, src); } return o; }
  if (/^-?\d+$/.test(v)) return +v; if (/^-?\d+\.\d+$/.test(v)) return +v;
  if (/^(true|yes|True|TRUE|on)$/.test(v)) return true; if (/^(false|no|False|FALSE|off)$/.test(v)) return false;
  if (/^(null|~|Null)$/.test(v)) return null;
  return v;
}
function yparse(text) {
  const raw = String(text).replace(/\r/g, '').split('\n'), L = [];
  raw.forEach((s, i) => { const lead = s.match(/^\s*/)[0]; if (/\t/.test(lead) && s.trim()) throw yerr(i + 1, lead.indexOf('\t') + 1, 'found character \'\\t\' that cannot start any token', s); const t = stripC(s); if (!t.trim() || /^(---|\.\.\.)$/.test(t.trim())) return; L.push({ ind: t.match(/^ */)[0].length, t: t.trim(), ln: i + 1, src: s }); });
  if (!L.length) return null;
  let p = 0;
  const isItem = l => l.t === '-' || l.t.startsWith('- ');
  const tag = (o, l) => { if (o && typeof o === 'object') Object.defineProperty(o, '__ln', { value: l.ln, enumerable: false, writable: true }); return o; };
  function block(ind) { return isItem(L[p]) ? list(ind) : map(ind); }
  function list(ind) {
    const out = tag([], L[p]);
    while (p < L.length && L[p].ind === ind && isItem(L[p])) {
      const l = L[p], rest = l.t === '-' ? '' : l.t.slice(1).replace(/^ +/, ''), off = l.t.length - rest.length;
      if (!rest) { p++; out.push(p < L.length && L[p].ind > ind ? block(L[p].ind) : null); continue; }
      if (splitKV(rest) && !/^["'[{]/.test(rest)) { L[p] = { ind: ind + off, t: rest, ln: l.ln, src: l.src }; out.push(map(ind + off)); continue; }
      p++; out.push(scal(rest, l.ln, l.src));
    }
    if (p < L.length && L[p].ind > ind) throw yerr(L[p].ln, L[p].ind + 1, 'did not find expected \'-\' indicator (mauvaise indentation)', L[p].src);
    return out;
  }
  function map(ind) {
    const out = tag({}, L[p]);
    while (p < L.length && L[p].ind === ind) {
      const l = L[p];
      if (isItem(l)) throw yerr(l.ln, ind + 1, 'did not find expected key (un élément de liste « - » apparaît là où on attend une clé)', l.src);
      const kv = splitKV(l.t); if (!kv) throw yerr(l.ln, ind + 1, 'could not find expected \':\'', l.src);
      const [k, v] = kv; p++;
      if (v === '') { if (p < L.length && (L[p].ind > ind || (L[p].ind === ind && isItem(L[p])))) out[k] = block(L[p].ind); else out[k] = null; }
      else { if (splitKV(v) && !/^["'[{]/.test(v)) throw yerr(l.ln, l.t.indexOf(v) + ind + 1, 'mapping values are not allowed in this context', l.src); out[k] = scal(v, l.ln, l.src); if (p < L.length && L[p].ind > ind) { const q = L[p], kv2 = splitKV(q.t); throw yerr(q.ln, q.ind + (kv2 ? q.t.indexOf(':', kv2[0].length) : 0) + 1, kv2 ? 'mapping values are not allowed in this context (indentation inattendue sous une valeur)' : 'could not find expected \':\' (indentation inattendue sous une valeur)', q.src); } }
    }
    return out;
  }
  const v = block(L[0].ind);
  if (p < L.length) throw yerr(L[p].ln, L[p].ind + 1, L[p].ind > L[0].ind ? 'did not find expected key (indentation incohérente)' : 'did not find expected key (indentation incohérente : ce niveau ne correspond à aucun bloc ouvert)', L[p].src);
  return v;
}
const ymsg = m => m.replace(/ \([^()\n]*\)(?=\n|$)/, ''); // message brut de l analyseur, sans la glose française
function offending(text, ln, col) { const ls = String(text || '').split('\n'), cur = ls[ln - 1] ?? '', prev = ln > 1 ? ls[ln - 2] : ''; return `The offending line appears to be:\n\n${prev && prev.trim() ? prev + '\n' : ''}${cur}\n${' '.repeat(Math.max(0, col - 1))}^ here`; }
function yamlErrText(file, e, text) { const y = e.yaml; return `ERROR! We were unable to read either as JSON nor YAML, these are the errors we got from each:\nJSON: Expecting value: line 1 column 1 (char 0)\n\nSyntax Error while loading YAML.\n  ${ymsg(y.msg)}\n\nThe error appears to be in '${HOME}/${file}': line ${y.ln}, column ${y.col}, but may\nbe elsewhere in the file depending on the exact syntax problem.\n\n${offending(text ?? y.src, text != null ? y.ln : 1, y.col)}`; }

// ================================================================ Jinja2 (sous-ensemble)
function undef(n) { const e = new Error(`'${n}' is undefined`); e.undef = n; return e; }
// Filtres Jinja2 et Ansible courants en automatisation réseau. Arguments positionnels et nommés (attribute='name').
function fargs(s, V) { const pos = [], kw = {}; for (const x of splitTop(s)) { const m = /^(\w+)\s*=\s*(.+)$/.exec(x); if (m && !/^["']/.test(x)) kw[m[1]] = atom(m[2], V, true); else pos.push(atom(x, V, true)); } return { pos, kw }; }
const getA = (o, a) => String(a).split('.').reduce((x, k) => x == null ? undefined : x[k], o);
const FILTERS = {
  upper: v => String(v).toUpperCase(), lower: v => String(v).toLowerCase(), string: v => String(v), int: v => parseInt(v, 10) || 0,
  trim: v => String(v).trim(), title: v => String(v).replace(/\b\w/g, c => c.toUpperCase()),
  replace: (v, [a, b]) => String(v).split(String(a)).join(String(b ?? '')),
  join: (v, [s]) => (v || []).join(s ?? ''), length: v => (v == null ? 0 : (Array.isArray(v) || typeof v === 'string') ? v.length : Object.keys(v).length), count: v => (v || []).length,
  first: v => (v || [])[0], last: v => (v || [])[(v || []).length - 1], list: v => Array.isArray(v) ? v : typeof v === 'string' ? [...v] : Object.keys(v || {}),
  unique: v => [...new Set((v || []).map(x => JSON.stringify(x)))].map(x => JSON.parse(x)),
  sort: (v, p, kw) => (v || []).slice().sort((x, y) => { const a = kw.attribute ? getA(x, kw.attribute) : x, b = kw.attribute ? getA(y, kw.attribute) : y; return (a > b) - (a < b); }),
  map: (v, p, kw) => kw.attribute != null ? (v || []).map(x => getA(x, kw.attribute)) : (v || []).map(x => FILTERS[p[0]] ? FILTERS[p[0]](x, p.slice(1), {}) : x),
  selectattr: (v, [a, op, val]) => (v || []).filter(x => op == null ? !!getA(x, a) : op === 'equalto' || op === '==' ? getA(x, a) == val : op === 'ne' || op === '!=' ? getA(x, a) != val : op === 'in' ? [].concat(val).includes(getA(x, a)) : !!getA(x, a)),
  rejectattr: (v, [a, op, val]) => (v || []).filter(x => !(op == null ? !!getA(x, a) : op === 'equalto' || op === '==' ? getA(x, a) == val : op === 'in' ? [].concat(val).includes(getA(x, a)) : !!getA(x, a))),
  dict2items: v => Object.entries(v || {}).map(([key, value]) => ({ key, value })), items2dict: v => Object.fromEntries((v || []).map(x => [x.key, x.value])),
  to_json: v => JSON.stringify(v), to_nice_json: v => JSON.stringify(v, null, 4), bool: v => v === true || /^(true|yes|on|1)$/i.test(String(v)),
  difference: (v, [b]) => (v || []).filter(x => !(b || []).includes(x)), intersect: (v, [b]) => (v || []).filter(x => (b || []).includes(x)), union: (v, [b]) => [...new Set([...(v || []), ...(b || [])])],
  ipaddr: (v, [q]) => q === 'address' ? String(v).split('/')[0] : v,
};
function evalE(ex, V) {
  ex = ex.trim(); let mm;
  if ((mm = /^(.+?)\s+if\s+(.+?)\s+else\s+(.+)$/.exec(ex))) return cond(mm[2], V) ? evalE(mm[1], V) : evalE(mm[3], V);
  const cat = splitTilde(ex); if (cat.length > 1) return cat.map(x => { const r = evalE(x, V); return r == null ? '' : String(r); }).join('');
  const parts = splitPipe(ex); let v = atom(parts[0], V);
  for (const f of parts.slice(1)) {
    const m = /^([\w.]+)\s*(?:\(([\s\S]*)\))?$/.exec(f.trim()); if (!m) throw new Error('template error while templating string: expected token \'end of print statement\', got \'' + f.trim() + '\'');
    const name = m[1].replace(/^ansible\.(builtin|utils|netcommon)\./, ''), { pos, kw } = m[2] != null ? fargs(m[2], V) : { pos: [], kw: {} };
    if (name === 'default' || name === 'd') { if (v === undefined || (pos[1] && !v)) v = pos[0]; continue; }
    if (v === undefined) throw undef(parts[0].trim().split(/[.[]/)[0]);
    if (name === 'mandatory') continue;
    const fn = FILTERS[name]; if (!fn) throw new Error(`template error while templating string: Could not load "${m[1]}": 'Could not find or load filter plugin ${m[1]}'.`);
    v = fn(v, pos, kw);
  }
  if (v === undefined) throw undef(parts[0].trim().split(/[.[]/)[0]);
  return v;
}
function splitTilde(s) { const o = []; let q = null, d = 0, cur = ''; for (const c of s) { if (q) { cur += c; if (c === q) q = null; continue; } if (c === '"' || c === "'") q = c; if ('([{'.includes(c)) d++; if (')]}'.includes(c)) d--; if (c === '~' && !d) { o.push(cur); cur = ''; } else cur += c; } o.push(cur); return o.map(x => x.trim()); }
function splitPipe(s) { const o = []; let q = null, d = 0, cur = ''; for (const c of s) { if (q) { cur += c; if (c === q) q = null; continue; } if (c === '"' || c === "'") q = c; if (c === '(') d++; if (c === ')') d--; if (c === '|' && !d) { o.push(cur); cur = ''; } else cur += c; } o.push(cur); return o; }
let ENVNOW = {}; // variables d'environnement du poste CTRL, pour lookup('env', …)
function atom(s, V, lit) {
  s = s.trim(); let lk; if ((lk = /^lookup\(\s*['"](env|ansible\.builtin\.env)['"]\s*,\s*['"]([\w]+)['"]\s*\)$/.exec(s))) return ENVNOW[lk[2]] ?? ''; if (/^(["'])[^"']*\1$/.test(s)) return s.slice(1, -1); if (/^\[[\s\S]*\]$/.test(s)) return splitTop(s.slice(1, -1)).map(x => atom(x, V, true)); if (s === 'none' || s === 'None') return null; if (/^-?\d+$/.test(s)) return +s; if (s === 'true' || s === 'True') return true; if (s === 'false' || s === 'False') return false;
  const path = s.match(/[A-Za-z_][\w]*|\[(["'])(.*?)\1\]|\[\d+\]/g); if (!path) throw new Error('expression invalide : ' + s);
  let v = V[path[0]]; if (v === undefined) return undefined;
  for (const k of path.slice(1)) { const key = k.startsWith('[') ? k.replace(/^\[["']?|["']?\]$/g, '') : k; if (v == null) return undefined; v = v[key]; }
  return v;
}
function splitBool(s, op) { const o = []; let q = null, d = 0, cur = ''; const re = new RegExp('^\\s' + op + '\\s'); for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { cur += c; if (c === q) q = null; continue; } if (c === '"' || c === "'") q = c; if ('([{'.includes(c)) d++; if (')]}'.includes(c)) d--; if (!d && !q && re.test(s.slice(i, i + op.length + 2))) { o.push(cur); cur = ''; i += op.length; continue; } cur += c; } o.push(cur); return o; }
function cond(ex, V) {
  ex = ex.trim(); let m;
  if (/^\(.*\)$/.test(ex)) { let d = 0, ok = true; for (let i = 0; i < ex.length - 1; i++) { if (ex[i] === '(') d++; if (ex[i] === ')') d--; if (!d) { ok = false; break; } } if (ok) return cond(ex.slice(1, -1), V); }
  const ors = splitBool(ex, 'or'); if (ors.length > 1) return ors.some(x => cond(x, V));
  const ands = splitBool(ex, 'and'); if (ands.length > 1) return ands.every(x => cond(x, V));
  if ((m = /^not\s+(.*)$/.exec(ex))) return !cond(m[1], V);
  if ((m = /^(.*?)\s+is\s+(not\s+)?defined$/.exec(ex))) { const d = atom(m[1], V) !== undefined; return m[2] ? !d : d; }
  if ((m = /^(.*?)\s+is\s+(not\s+)?(changed|failed|succeeded|success|skipped)$/.exec(ex))) { const r = atom(m[1], V) || {}; const k = m[3] === 'succeeded' || m[3] === 'success' ? !r.failed : !!r[m[3]]; return m[2] ? !k : k; }
  if ((m = /^(.*?)\s+not\s+in\s+(.*)$/.exec(ex))) { const a = evalE(m[1], V), b = evalE(m[2], V); return !(Array.isArray(b) ? b.includes(a) : String(b).includes(a)); }
  if ((m = /^(.*?)\s*(==|!=|>=|<=|>|<)\s*(.*)$/.exec(ex))) { const a = evalE(m[1], V), b = evalE(m[3], V); return { '==': a == b, '!=': a != b, '>=': a >= b, '<=': a <= b, '>': a > b, '<': a < b }[m[2]]; }
  if ((m = /^(.*?)\s+in\s+(.*)$/.exec(ex))) { const a = evalE(m[1], V), b = evalE(m[2], V); return Array.isArray(b) ? b.includes(a) : String(b).includes(a); }
  const v = evalE(ex, V); return !!(Array.isArray(v) ? v.length : v);
}
function render(tpl, V) {
  const toks = []; const re = /\{\{([\s\S]*?)\}\}|\{%-?([\s\S]*?)-?%\}\n?/g; let i = 0, m;
  while ((m = re.exec(tpl))) { if (m.index > i) toks.push({ t: 'txt', v: tpl.slice(i, m.index) }); if (m[1] != null) toks.push({ t: 'out', v: m[1] }); else toks.push({ t: 'tag', v: m[2].trim() }); i = re.lastIndex; }
  if (i < tpl.length) toks.push({ t: 'txt', v: tpl.slice(i) });
  let k = 0;
  function seq(stop) {
    const nodes = [];
    while (k < toks.length) { const t = toks[k]; if (t.t === 'tag' && stop.some(s => t.v.startsWith(s))) return nodes; k++;
      if (t.t !== 'tag') { nodes.push(t); continue; }
      let mm;
      if ((mm = /^for\s+(\w+)\s+in\s+(.+)$/.exec(t.v))) { const body = seq(['endfor']); if (k >= toks.length) throw new Error("template error while templating string: Unexpected end of template. Jinja was looking for the following tags: 'endfor'."); k++; nodes.push({ t: 'for', v: mm[1], e: mm[2], body }); }
      else if ((mm = /^if\s+(.+)$/.exec(t.v))) { const br = [{ c: mm[1], body: seq(['elif', 'else', 'endif']) }]; while (k < toks.length && !toks[k].v.startsWith('endif')) { const tt = toks[k++]; if (tt.v.startsWith('elif')) br.push({ c: tt.v.slice(4), body: seq(['elif', 'else', 'endif']) }); else br.push({ c: null, body: seq(['endif']) }); } if (k >= toks.length) throw new Error("template error while templating string: Unexpected end of template. Jinja was looking for the following tags: 'endif'."); k++; nodes.push({ t: 'if', br }); }
      else throw new Error(`template error while templating string: Encountered unknown tag '${t.v.split(/\s/)[0]}'.`);
    }
    return nodes;
  }
  const tree = seq([]);
  if (k < toks.length) throw new Error(`template error while templating string: Encountered unknown tag '${toks[k].v.split(/\s/)[0]}'.`);
  function run(nodes, V) { let o = ''; for (const n of nodes) { if (n.t === 'txt') o += n.v; else if (n.t === 'out') { const v = evalE(n.v, V); o += Array.isArray(v) || (v && typeof v === 'object') ? JSON.stringify(v) : String(v); } else if (n.t === 'for') { const l = evalE(n.e, V); for (const x of (Array.isArray(l) ? l : [])) o += run(n.body, { ...V, [n.v]: x }); } else { for (const b of n.br) if (b.c == null || cond(b.c, V)) { o += run(b.body, V); break; } } } return o; }
  return run(tree, V);
}
function tmplVal(v, V) { // templating Ansible d'une valeur (récursif)
  if (typeof v === 'string') { const m = /^\s*\{\{\s*([^{}]+?)\s*\}\}\s*$/.exec(v); if (m) return clone2(evalE(m[1], V)); return v.includes('{{') || v.includes('{%') ? render(v, V) : v; }
  if (Array.isArray(v)) return v.map(x => tmplVal(x, V));
  if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = tmplVal(x, V); return o; }
  return v;
}
const clone2 = v => v && typeof v === 'object' ? clone(v) : v;

// ================================================================ switches IOS
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['vlan', 'Vl', 'Vlan']];
function normIf(t) { const m = /^([a-z-]+)\s*(\d+(?:\/\d+)*)$/i.exec(String(t).trim()); if (!m) return null; const k = m[1].toLowerCase(); const h = IFT.filter(x => x[0].startsWith(k) || x[1].toLowerCase() === k); return h.length === 1 ? h[0][1] + m[2] : null; }
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
function mkDev(name, spec) {
  const d = { name, kind: 'sw', host: name, mgmt: spec.mgmt, user: spec.user || 'netops', pwd: spec.pwd || 'Aurora2026', restconf: spec.restconf !== false, gnmi: spec.gnmi !== false, model: spec.model || 'C9200L-24P-4G', serial: spec.serial || 'JAE2' + (5330 + (name.charCodeAt(name.length - 1) % 40)) + '0K' + name.slice(-1), site: spec.site || 'siege', vlans: { 1: 'default' }, ntp: [], ifs: {}, log: [], out: [], startup: '' };
  for (const n of ['Gi1/0/1', 'Gi1/0/2', 'Gi1/0/3', 'Gi1/0/24']) d.ifs[n] = { desc: '', vlan: 1, mode: n === 'Gi1/0/24' ? 'trunk' : 'access', shut: false };
  d.ifs['Vl1'] = { desc: 'MGMT', ip: spec.mgmt, svi: true, shut: false };
  return d;
}
function runCfg(d) {
  const o = ['Building configuration...', '', 'Current configuration : 2148 bytes', '!', 'version 17.12', 'hostname ' + d.host, '!', `username ${d.user} privilege 15 secret 9 $9$4ZcK8nIV1m$xQh2bN0yS`, '!', 'archive', ' log config', '  logging enable', '  notify syslog contenttype plaintext', '  hidekeys', '!'];
  for (const s of d.ntp) o.push('ntp server ' + s); if (d.ntp.length) o.push('!');
  for (const id of Object.keys(d.vlans).map(Number).sort((a, b) => a - b)) { if (id === 1) continue; o.push('vlan ' + id, ' name ' + d.vlans[id], '!'); }
  for (const [n, i] of Object.entries(d.ifs)) { o.push('interface ' + longIf(n)); if (i.desc) o.push(' description ' + i.desc); if (i.svi) o.push(` ip address ${i.ip} 255.255.255.0`); else if (i.mode === 'trunk') o.push(' switchport mode trunk'); else { if (i.vlan !== 1) o.push(' switchport access vlan ' + i.vlan); o.push(' switchport mode access'); } if (i.shut) o.push(' shutdown'); o.push('!'); }
  o.push('ip ssh version 2', 'restconf', '!', 'line vty 0 4', ' login local', ' transport input ssh', '!', 'end');
  return o.join('\n');
}
const cfgLines = d => runCfg(d).split('\n').slice(4);
function lcsDiff(a, b) {
  const n = a.length, m = b.length, T = Array.from({ length: n + 1 }, () => new Int16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) T[i][j] = a[i] === b[j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
  const o = []; let i = 0, j = 0; while (i < n && j < m) { if (a[i] === b[j]) { o.push([' ', a[i]]); i++; j++; } else if (T[i + 1][j] >= T[i][j + 1]) o.push(['-', a[i++]]); else o.push(['+', b[j++]]); } while (i < n) o.push(['-', a[i++]]); while (j < m) o.push(['+', b[j++]]);
  return o;
}
function udiff(d, n = 3) { // format unifié (diff -u, git diff, ansible --diff) : en-têtes @@ et 3 lignes de contexte
  const pos = []; let ai = 0, bi = 0; for (const x of d) { pos.push([ai, bi]); if (x[0] !== '+') ai++; if (x[0] !== '-') bi++; }
  const ch = d.map((x, i) => x[0] !== ' ' ? i : -1).filter(i => i >= 0); if (!ch.length) return [];
  const groups = []; for (const i of ch) { const g = groups[groups.length - 1]; if (g && i - g[1] <= 2 * n) g[1] = i; else groups.push([i, i]); }
  const rng = (s, c) => c === 1 ? `${s}` : `${c ? s : s - 1},${c}`;
  const o = [];
  for (const [f, l] of groups) { const s = Math.max(0, f - n), e = Math.min(d.length - 1, l + n); const part = d.slice(s, e + 1);
    const ac = part.filter(x => x[0] !== '+').length, bc = part.filter(x => x[0] !== '-').length;
    o.push(`@@ -${rng(pos[s][0] + 1, ac)} +${rng(pos[s][1] + 1, bc)} @@`, ...part.map(x => x[0] + x[1])); }
  return o;
}
function ndiff(d) { // format « normal » de diff : 3a4,5 / 7d6 / 2c2
  const o = []; let ai = 0, bi = 0, i = 0; const r = (x, y) => x === y ? `${x}` : `${x},${y}`;
  while (i < d.length) { if (d[i][0] === ' ') { ai++; bi++; i++; continue; }
    const del = [], add = []; while (i < d.length && d[i][0] !== ' ') { (d[i][0] === '-' ? del : add).push(d[i][1]); i++; }
    const hd = del.length && add.length ? `${r(ai + 1, ai + del.length)}c${r(bi + 1, bi + add.length)}` : del.length ? `${r(ai + 1, ai + del.length)}d${bi}` : `${ai}a${r(bi + 1, bi + add.length)}`;
    o.push(hd, ...del.map(x => '< ' + x), ...(del.length && add.length ? ['---'] : []), ...add.map(x => '> ' + x)); ai += del.length; bi += add.length; }
  return o;
}

// ================================================================ journal du switch, fichiers du poste CTRL
function emit(L, rn, line) { const r = L.R[rn]; if (!r || L.quiet) return; const s = stamp() + line; r.log.push(s); if (r.log.length > 200) r.log.shift(); if (!L.mute) r.out.push(s); }
const norm = (L, p) => { p = String(p).replace(/^\.\//, '').replace(/^~\/netops\/?/, '').replace(new RegExp('^' + HOME + '/?'), '').replace(/\/+$/, ''); return p; };
const fileList = L => Object.keys(L.fs).sort();
const isDir = (L, p) => p === '' || p === '.' || fileList(L).some(f => f.startsWith(p + '/')) || (L.dirs || []).includes(p);
function writeF(L, p, txt, app) { const dir = p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : ''; if (dir && !isDir(L, dir)) return false; L.fs[p] = app ? (L.fs[p] || '') + txt : txt; return true; }
// Événements d'observation (lecture d'API, contrôles) : les objectifs d'état lisent le modèle, ceux d'observation lisent L.ev.
function ev(L, k, data = {}) { (L.ev ||= []).push({ k, ...data }); if (L.ev.length > 400) L.ev.shift(); }

// ================================================================ startup-config (NVRAM)
// La running-config est recalculée depuis le modèle ; la startup-config en est une photo prise par « write memory »,
// « copy running-config startup-config » ou ios_config save_when. Un switch qui redémarre repart de cette photo.
const saved = d => d.startup === runCfg(d).split('\n').slice(4).join('\n');
function save(d) { d.startup = runCfg(d).split('\n').slice(4).join('\n'); d.savedAt = Date.now(); }

// ================================================================ NetBox (source de vérité, lecture seule pour l'automate)
// Modèle minimal mais fidèle de NetBox 4 : sites, rôles, équipements, VLAN, contextes de configuration.
// Les contextes s'appliquent selon leurs critères (site, rôle) et se fusionnent par poids croissant : le plus lourd gagne.
const NB_HOST = 'netbox.aurora.local';
function nbBuild(spec) {
  if (!spec) return null;
  const nb = clone(spec);
  nb.sites = nb.sites || [{ id: 1, slug: 'siege', name: 'Siège' }];
  nb.roles = nb.roles || [{ id: 3, slug: 'access', name: 'Access', color: '2196f3' }];
  nb.devices = (nb.devices || []).map((d, i) => ({ id: d.id || 101 + i, status: 'active', model: 'C9200L-24P-4G', platform: 'cisco-ios', role: 'access', ...d }));
  nb.vlans = nb.vlans || []; nb.contexts = nb.contexts || [];
  return nb;
}
const nbSite = (nb, slug) => nb.sites.find(s => s.slug === slug) || { id: 0, slug, name: slug };
const nbRole = (nb, slug) => nb.roles.find(r => r.slug === slug) || { id: 0, slug, name: slug };
const deepMerge = (a, b) => { const o = clone(a); for (const [k, v] of Object.entries(b || {})) o[k] = v && typeof v === 'object' && !Array.isArray(v) && o[k] && typeof o[k] === 'object' && !Array.isArray(o[k]) ? deepMerge(o[k], v) : clone(v); return o; };
function nbContext(nb, dev) {
  const ok = c => (!c.sites || !c.sites.length || c.sites.includes(dev.site)) && (!c.roles || !c.roles.length || c.roles.includes(dev.role)) && c.active !== false;
  return nb.contexts.filter(ok).slice().sort((x, y) => (x.weight || 1000) - (y.weight || 1000) || x.name.localeCompare(y.name)).reduce((acc, c) => deepMerge(acc, c.data), {});
}
const nbUrl = (path, id) => `https://${NB_HOST}/api/${path}/${id}/`;
const nbBriefSite = (nb, slug) => { const s = nbSite(nb, slug); return { id: s.id, url: nbUrl('dcim/sites', s.id), display: s.name, name: s.name, slug: s.slug, description: '' }; };
function nbDeviceObj(nb, d, withCtx) {
  const r = nbRole(nb, d.role);
  const o = {
    id: d.id, url: nbUrl('dcim/devices', d.id), display_url: `https://${NB_HOST}/dcim/devices/${d.id}/`, display: d.name, name: d.name,
    device_type: { id: 7, url: nbUrl('dcim/device-types', 7), display: 'Catalyst ' + d.model, manufacturer: { id: 2, url: nbUrl('dcim/manufacturers', 2), display: 'Cisco', name: 'Cisco', slug: 'cisco', description: '' }, model: 'Catalyst ' + d.model, slug: 'c' + d.model.toLowerCase().replace(/^c/, ''), description: '' },
    role: { id: r.id, url: nbUrl('dcim/device-roles', r.id), display: r.name, name: r.name, slug: r.slug, description: '' },
    tenant: null,
    platform: { id: 1, url: nbUrl('dcim/platforms', 1), display: 'Cisco IOS XE', name: 'Cisco IOS XE', slug: d.platform, description: '' },
    serial: d.serial || '', asset_tag: null, site: nbBriefSite(nb, d.site), location: null, rack: null, position: null, face: null,
    status: { value: d.status, label: d.status === 'active' ? 'Active' : d.status === 'planned' ? 'Planned' : 'Offline' },
    primary_ip: d.ip ? { id: d.id + 400, url: nbUrl('ipam/ip-addresses', d.id + 400), display: d.ip, family: { value: 4, label: 'IPv4' }, address: d.ip, description: '' } : null,
    comments: '', tags: (d.tags || []).map(t => ({ id: 1, url: nbUrl('extras/tags', 1), display: t, name: t, slug: t, color: '9e9e9e' })), custom_fields: {},
    created: '2026-03-02T09:14:22.381204Z', last_updated: '2026-11-27T16:02:51.774310Z',
  };
  o.primary_ip4 = o.primary_ip; o.primary_ip6 = null;
  if (withCtx) o.config_context = nbContext(nb, d);
  return o;
}
function nbVlanObj(nb, v) { return { id: v.id, url: nbUrl('ipam/vlans', v.id), display_url: `https://${NB_HOST}/ipam/vlans/${v.id}/`, display: `${v.name} (${v.vid})`, site: v.site ? nbBriefSite(nb, v.site) : null, group: v.group ? { id: 1, url: nbUrl('ipam/vlan-groups', 1), display: v.group, name: v.group, slug: v.group.toLowerCase(), description: '' } : null, vid: v.vid, name: v.name, tenant: null, status: { value: 'active', label: 'Active' }, role: null, description: v.desc || '', comments: '', tags: [], custom_fields: {}, created: '2026-03-02T09:20:11.102938Z', last_updated: '2026-11-27T16:05:40.220431Z' }; }
function nbCtxObj(c) { return { id: c.id, url: nbUrl('extras/config-contexts', c.id), display_url: `https://${NB_HOST}/extras/config-contexts/${c.id}/`, display: c.name, name: c.name, weight: c.weight || 1000, description: c.desc || '', is_active: c.active !== false, regions: [], site_groups: [], sites: (c.sites || []).map(s => ({ slug: s })), locations: [], device_types: [], roles: (c.roles || []).map(r => ({ slug: r })), platforms: [], cluster_types: [], cluster_groups: [], clusters: [], tenant_groups: [], tenants: [], tags: [], data_source: null, data_path: null, data_file: null, data_synced: null, data: c.data, created: '2026-03-02T10:01:44.918273Z', last_updated: '2026-11-27T16:07:12.553901Z' }; }
// Requête HTTP vers NetBox : { m, path, query, auth } -> { code, body }
function nbApi(nb, req) {
  const tok = /^Token\s+(\S+)$/.exec(req.auth || '') || /^Bearer\s+(\S+)$/.exec(req.auth || '');
  if (!req.auth) return { code: 403, body: { detail: 'Authentication credentials were not provided.' } };
  if (!tok || tok[1] !== nb.token) return { code: 403, body: { detail: 'Invalid token' } };
  const p = req.path.replace(/\/?$/, '/');
  if (req.m !== 'GET') return { code: 403, body: { detail: 'You do not have permission to perform this action.' } };
  if (p === '/api/') return { code: 200, body: Object.fromEntries(['circuits', 'core', 'dcim', 'extras', 'ipam', 'plugins', 'tenancy', 'users', 'virtualization', 'vpn', 'wireless'].map(k => [k, `https://${NB_HOST}/api/${k}/`])) };
  if (p === '/api/status/') return { code: 200, body: { 'django-version': '5.2.8', 'installed-apps': { django_filters: '25.1', django_prometheus: '2.4.1', django_rq: '3.1', django_tables2: '2.7.5', drf_spectacular: '0.28.0', mptt: '0.17.0', rest_framework: '3.16.1', taggit: '6.1.0' }, 'netbox-version': '4.4.9', plugins: {}, 'python-version': '3.12.3', 'rq-workers-running': 2 } };
  const q = req.query || {};
  const list = (objs, base) => {
    const lim = Math.min(+(q.limit || 50), 1000) || 50, off = +(q.offset || 0) || 0, page = objs.slice(off, off + lim);
    const nx = off + lim < objs.length ? `https://${NB_HOST}${base}?limit=${lim}&offset=${off + lim}` : null;
    return { code: 200, body: { count: objs.length, next: nx, previous: off ? `https://${NB_HOST}${base}?limit=${lim}` : null, results: page } };
  };
  const want = (k, v) => q[k] == null || [].concat(q[k]).map(String).includes(String(v));
  let m;
  if (p === '/api/dcim/devices/') return list(nb.devices.filter(d => want('site', d.site) && want('role', d.role) && want('status', d.status) && want('name', d.name)).map(d => nbDeviceObj(nb, d, q.include === 'config_context')), '/api/dcim/devices/');
  if ((m = /^\/api\/dcim\/devices\/(\d+)\/$/.exec(p))) { const d = nb.devices.find(x => x.id === +m[1]); return d ? { code: 200, body: nbDeviceObj(nb, d, true) } : { code: 404, body: { detail: 'No Device matches the given query.' } }; }
  if ((m = /^\/api\/dcim\/devices\/(\d+)\/render-config\/$/.exec(p))) return { code: 405, body: { detail: 'Method "GET" not allowed.' } };
  if (p === '/api/dcim/sites/') return list(nb.sites.filter(s => want('slug', s.slug)).map(s => ({ ...nbBriefSite(nb, s.slug), status: { value: 'active', label: 'Active' }, region: null, tenant: null, time_zone: 'Europe/Paris', device_count: nb.devices.filter(d => d.site === s.slug).length })), '/api/dcim/sites/');
  if (p === '/api/ipam/vlans/') return list(nb.vlans.filter(v => want('vid', v.vid) && want('site', v.site) && want('name', v.name)).map(v => nbVlanObj(nb, v)), '/api/ipam/vlans/');
  if (p === '/api/extras/config-contexts/') return list(nb.contexts.filter(c => want('name', c.name)).map(nbCtxObj), '/api/extras/config-contexts/');
  if ((m = /^\/api\/extras\/config-contexts\/(\d+)\/$/.exec(p))) { const c = nb.contexts.find(x => x.id === +m[1]); return c ? { code: 200, body: nbCtxObj(c) } : { code: 404, body: { detail: 'No ConfigContext matches the given query.' } }; }
  if (/^\/api\/(dcim|ipam|extras|tenancy|circuits|virtualization|vpn|wireless|core|users)\/$/.test(p)) return { code: 200, body: {} };
  return { code: 404, body: { detail: 'Not found.' } };
}

// ================================================================ modèle Ansible : inventaires (fichier YAML ou plugin NetBox) et variables
// ================================================================ ansible-vault (format 1.1, chiffrement simulé mais réversible)
// Le vrai format : en-tête $ANSIBLE_VAULT;1.1;AES256 puis sel, HMAC et texte chiffré en hexadécimal, lignes de 80 caractères.
// Ici, un chiffrement pédagogique (XOR dérivé du mot de passe + empreinte) : même forme, même comportement, mot de passe obligatoire.
let VAULTPASS = null;
const VHEAD = '$ANSIBLE_VAULT;1.1;AES256';
const isVault = t => typeof t === 'string' && t.startsWith(VHEAD);
function vhash(s) { let o = ''; for (let r = 0; r < 8; r++) { let h = (0x811c9dc5 ^ Math.imul(r + 1, 0x9e3779b1)) >>> 0; for (const c of String(s)) { h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; h ^= h >>> 13; } h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0; h ^= h >>> 15; o += (h >>> 0).toString(16).padStart(8, '0'); } return o; }
function vkey(pw, salt, n) { let k = ''; let i = 0; while (k.length < n * 2) k += vhash(pw + ':' + salt + ':' + i++); return k; }
function vaultEnc(plain, pw) {
  const salt = vhash(plain + pw + plain.length).slice(0, 64), bytes = unescape(encodeURIComponent(plain)), key = vkey(pw, salt, bytes.length);
  let ct = ''; for (let i = 0; i < bytes.length; i++) ct += ((bytes.charCodeAt(i) ^ parseInt(key.substr(i * 2, 2), 16)) & 255).toString(16).padStart(2, '0');
  const mac = vhash(pw + salt + ct).slice(0, 64), body = [salt, mac, ct].join('\n'); let hex = ''; for (const c of body) hex += c.charCodeAt(0).toString(16).padStart(2, '0');
  return VHEAD + '\n' + hex.match(/.{1,80}/g).join('\n') + '\n';
}
function vaultDec(text, pw) {
  const hex = text.split('\n').slice(1).join('').trim(); let body = ''; for (let i = 0; i < hex.length; i += 2) body += String.fromCharCode(parseInt(hex.substr(i, 2), 16));
  const [salt, mac, ct] = body.split('\n'); if (!ct || vhash(pw + salt + ct).slice(0, 64) !== mac) return null;
  const key = vkey(pw, salt, ct.length / 2); let bytes = ''; for (let i = 0; i < ct.length; i += 2) bytes += String.fromCharCode(parseInt(ct.substr(i, 2), 16) ^ parseInt(key.substr(i, 2), 16));
  try { return decodeURIComponent(escape(bytes)); } catch (e) { return null; }
}
function loadY(L, f) {
  if (L.fs[f] == null) return { missing: true }; let txt = L.fs[f];
  if (isVault(txt)) { if (VAULTPASS == null) return { err: `ERROR! Attempting to decrypt but no vault secrets found` }; const p = vaultDec(txt, VAULTPASS); if (p == null) return { err: `ERROR! Decryption failed (no vault secrets were found that could decrypt) on ${HOME}/${f}` }; txt = p; }
  try { return { v: yparse(txt) }; } catch (e) { if (!e.yaml) throw e; return { err: yamlErrText(f, e, txt) }; }
}
function cfgInv(L) { const c = L.fs['ansible.cfg'] || ''; const m = /^\s*inventory\s*=\s*(\S+)/m.exec(c); return m ? m[1] : '/etc/ansible/hosts'; }
const NB_PLUGIN = 'netbox.netbox.nb_inventory';
function invFail(file, lines) { return { err: [...lines.map(l => `[WARNING]:  * Failed to parse ${HOME}/${file} with ${l}`), `[WARNING]: Unable to parse ${HOME}/${file} as an inventory source`, '[WARNING]: No inventory was parsed, only implicit localhost is available'].join('\n') }; }
function newInv() { return { hosts: {}, groups: { all: { hosts: [], vars: {}, parent: null }, ungrouped: { hosts: [], vars: {}, parent: 'all' } } }; }
function finishInv(inv) {
  const members = g => { const G0 = inv.groups[g]; if (!G0) return []; return [...new Set([...G0.hosts, ...(G0.kids || []).flatMap(members)])]; };
  inv.members = members; inv.groups.all.hosts = Object.keys(inv.hosts);
  for (const h of Object.keys(inv.hosts)) { const gs = Object.keys(inv.groups).filter(g => g !== 'all' && members(g).includes(h)); inv.hosts[h].groups = gs; if (!gs.length) inv.groups.ungrouped.hosts.push(h); }
  return { inv };
}
// Plugin netbox.netbox.nb_inventory : interroge l'API, crée les groupes (group_by) et les variables d'hôte.
function nbInventory(L, file, cfg) {
  if (!/(^|\/)netbox_inventory\.ya?ml$/.test(file)) return invFail(file, [`auto plugin: inventory source '${HOME}/${file}' could not be verified by inventory plugin '${NB_PLUGIN}'`, 'yaml plugin: Plugin configuration YAML file, not YAML inventory']);
  const nb = L.nb, ep = String(cfg.api_endpoint || (L.env || {}).NETBOX_API || '').replace(/\/+$/, ''), token = cfg.token || (L.env || {}).NETBOX_TOKEN;
  if (!ep) return invFail(file, [`auto plugin: Missing api_endpoint: set it in the plugin configuration or with the NETBOX_API environment variable`]);
  if (!nb || ep !== 'https://' + NB_HOST) return invFail(file, [`auto plugin: <urlopen error [Errno -2] Name or service not known>`]);
  const r = nbApi(nb, { m: 'GET', path: '/api/status/', auth: token ? 'Token ' + token : '' });
  if (r.code !== 200) return invFail(file, [`auto plugin: HTTP Error 403: Forbidden - ${JSON.stringify(r.body)}`]);
  const inv = newInv(); const flt = [].concat(cfg.query_filters || []).filter(x => x && typeof x === 'object');
  const byKey = {}; for (const f of flt) for (const [k, v] of Object.entries(f)) (byKey[k] ||= []).push(String(v));
  const devs = nb.devices.filter(d => Object.entries(byKey).every(([k, vs]) => vs.includes(String(k === 'role' ? d.role : k === 'site' ? d.site : k === 'status' ? d.status : k === 'name' ? d.name : k === 'platform' ? d.platform : ''))));
  const raw = cfg.group_names_raw === true, gname = (k, v) => raw ? v : `${k}_${v}`;
  for (const d of devs) {
    const hv = { ansible_host: d.ip ? d.ip.split('/')[0] : undefined, custom_fields: {}, device_type: 'c' + d.model.toLowerCase().replace(/^c/, ''), is_virtual: false, local_context_data: [null], platforms: [d.platform], primary_ip4: d.ip, role: d.role, serial: d.serial || '', site: d.site, status: { label: d.status === 'active' ? 'Active' : 'Planned', value: d.status }, tags: d.tags || [] };
    if (cfg.config_context) { const ctx = nbContext(nb, d); if (cfg.flatten_config_context) Object.assign(hv, clone(ctx)); else hv.config_context = [ctx]; }
    if (!hv.ansible_host) delete hv.ansible_host;
    inv.hosts[d.name] = { vars: hv, groups: [] };
    for (const g of [].concat(cfg.group_by || [])) {
      const v = g === 'site' || g === 'sites' ? d.site : g === 'role' || g === 'device_roles' ? d.role : g === 'platform' || g === 'platforms' ? d.platform : g === 'status' ? d.status : null; if (v == null) continue;
      const n = gname(g, v); const G0 = inv.groups[n] ||= { hosts: [], vars: {}, parent: 'all' }; if (!G0.hosts.includes(d.name)) G0.hosts.push(d.name);
    }
  }
  return finishInv(inv);
}
function inventory(L, file) {
  const r = loadY(L, file); if (r.missing) return { err: `[WARNING]: Unable to parse ${HOME}/${file} as an inventory source\n[WARNING]: No inventory was parsed, only implicit localhost is available` };
  if (r.err) return { err: r.err.replace('ERROR! We were unable to read either as JSON nor YAML, these are the errors we got from each:\nJSON: Expecting value: line 1 column 1 (char 0)\n\n', `[WARNING]:  * Failed to parse ${HOME}/${file} with yaml plugin: `) + '\n[WARNING]: Unable to parse ' + HOME + '/' + file + ' as an inventory source' };
  const root = r.v || {};
  if (root && typeof root === 'object' && root.plugin) {
    if (root.plugin === NB_PLUGIN) return nbInventory(L, file, root);
    return invFail(file, [`auto plugin: Invalid plugin FQCN (${root.plugin}): unable to locate collection ${String(root.plugin).split('.').slice(0, 2).join('.')}`, 'yaml plugin: Plugin configuration YAML file, not YAML inventory']);
  }
  const inv = newInv();
  const walk = (name, g, parent) => { if (!g || typeof g !== 'object') g = {}; const G0 = inv.groups[name] ||= { hosts: [], vars: {}, parent }; Object.assign(G0.vars, g.vars || {});
    for (const [h, hv] of Object.entries(g.hosts || {})) { inv.hosts[h] ||= { vars: {}, groups: [] }; Object.assign(inv.hosts[h].vars, hv || {}); if (!G0.hosts.includes(h)) G0.hosts.push(h); }
    for (const [c, cg] of Object.entries(g.children || {})) { walk(c, cg, name); (G0.kids ||= []).push(c); } };
  for (const [k, v] of Object.entries(root)) walk(k, v, k === 'all' ? null : 'all');
  return finishInv(inv);
}
function depth(inv, g) { let d = 0; while (inv.groups[g] && inv.groups[g].parent) { g = inv.groups[g].parent; d++; } return d; }
function hostVars(L, inv, h) {
  const V = {}; const gv = n => { for (const f of [`group_vars/${n}.yml`, `group_vars/${n}.yaml`, `group_vars/${n}`]) { const r = loadY(L, f); if (r.err) throw { yamlFile: r.err }; if (!r.missing) return r.v || {}; } return {}; };
  const order = ['all', ...inv.hosts[h].groups.filter(g => g !== 'ungrouped').sort((a, b) => depth(inv, a) - depth(inv, b) || a.localeCompare(b))];
  for (const g of order) { Object.assign(V, inv.groups[g] ? inv.groups[g].vars : {}); Object.assign(V, gv(g)); }
  Object.assign(V, inv.hosts[h].vars);
  for (const f of [`host_vars/${h}.yml`, `host_vars/${h}.yaml`, `host_vars/${h}`]) { const r = loadY(L, f); if (r.err) throw { yamlFile: r.err }; if (!r.missing) { Object.assign(V, r.v || {}); break; } }
  V.inventory_hostname = h; V.group_names = inv.hosts[h].groups.filter(g => g !== 'ungrouped'); V.groups = Object.fromEntries(Object.keys(inv.groups).map(g => [g, inv.members(g)]));
  return V;
}
// Motifs d'hôtes : union (« , » ou « : »), intersection (« :& »), exclusion (« :! »), jokers (« SW* »).
function pattern(inv, pat) {
  const bad = []; let set = []; const inc = [], and = [], not = [];
  for (let p of String(pat).split(/[,:]/).map(x => x.trim()).filter(Boolean)) { const k = p[0] === '&' ? and : p[0] === '!' ? not : inc; if (k !== inc) p = p.slice(1); k.push(p); }
  const resolve = p => {
    if (p === 'all' || p === '*') return Object.keys(inv.hosts); if (inv.groups[p]) return inv.members(p); if (inv.hosts[p]) return [p];
    if (/[*?]/.test(p)) { const re = new RegExp('^' + p.split('').map(c => c === '*' ? '.*' : c === '?' ? '.' : /[.+^${}()|[\]\\]/.test(c) ? '\\' + c : c).join('') + '$'); const m = Object.keys(inv.hosts).filter(h => re.test(h)); if (m.length) return m; }
    bad.push(p); return [];
  };
  for (const p of inc) set.push(...resolve(p)); set = [...new Set(set)];
  for (const p of and) { const r = resolve(p); set = set.filter(h => r.includes(h)); }
  for (const p of not) { const r = resolve(p); set = set.filter(h => !r.includes(h)); }
  return { hosts: set, bad };
}
// Inventaire courant (celui d'ansible.cfg) : sert aux objectifs « l'inventaire voit tel hôte dans tel groupe ».
function invNow(L) { try { const r = inventory(L, norm(L, cfgInv(L))); return r.inv || null; } catch (e) { return null; } }

// ================================================================ cycle de vie d'une mission
// Chaque mission est indépendante (pas de rejeu des précédentes) : createLab ne lit que labSpec.
// AU.boot est fourni par engine.js (il rejoue la config initiale dans l'interpréteur IOS).
function createLab(spec) {
  const L = { spec, R: {}, fs: clone(spec.files || {}), dirs: clone(spec.dirs || []), git: null, st: { runs: [], adhoc: [], api: [], contact: {} }, ev: [], env: { HOME: '/home/netops', USER: 'netops', SHELL: '/bin/bash', PATH: '/home/netops/.local/bin:/usr/local/bin:/usr/bin:/bin', ...(spec.env || {}) }, nb: nbBuild(spec.netbox), quiet: true, mute: false, ui: {} };
  for (const [rn, rs] of Object.entries(spec.routers)) {
    if (rs.kind === 'ctrl') L.R[rn] = { name: rn, kind: 'ctrl', log: [], out: [] };
    else { const d = mkDev(rn, rs); L.R[rn] = d; if (rs.cfg && AU.boot) AU.boot(L, d, rs.cfg); save(d); d.cfglog = clone(rs.hist || []); d.sessN = d.cfglog.reduce((m, x) => Math.max(m, x.sid || 0), 1); }
  }
  for (const f of Object.keys(L.fs)) { const dir = f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : null; if (dir && !L.dirs.includes(dir)) L.dirs.push(dir); }
  if (spec.git) { const base = clone(spec.git.base || L.fs); L.git = { index: clone(base), commits: [{ id: 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678', msg: spec.git.msg || 'Version initiale', files: base, t: Date.now() - 864e5, author: 'Camille <camille@aurora-sport.fr>' }], pushed: 1 }; }
  L.quiet = false; L._dirty = false;
  return L;
}
// Sérialisation complète de l'état : fichiers, dépôt Git, switches (running et startup), journaux, événements.
const SNAP_V = 1;
function snapshot(L) {
  const R = {}; for (const [rn, r] of Object.entries(L.R)) R[rn] = { ...r, out: [] };
  return JSON.stringify({ v: SNAP_V, R, fs: L.fs, dirs: L.dirs, git: L.git, st: L.st, ev: L.ev, env: L.env });
}
function restore(spec, snap) {
  const L = createLab(spec); let o = snap;
  if (typeof o === 'string') { try { o = JSON.parse(o); } catch (e) { return L; } }
  if (!o || o.v !== SNAP_V) return L;
  for (const [rn, r] of Object.entries(o.R || {})) if (L.R[rn]) L.R[rn] = { ...r, out: [] };
  L.fs = o.fs || L.fs; L.dirs = o.dirs || L.dirs; L.git = o.git ?? L.git; L.st = { runs: [], adhoc: [], api: [], contact: {}, ...(o.st || {}) }; L.ev = o.ev || []; L.env = { ...L.env, ...(o.env || {}) };
  return L;
}

// ================================================================ assistants des prédicats d'objectifs (ENGINE.api)
const api = {
  dev: (L, n) => L.R[n], file: (L, f) => L.fs[f], yaml: (L, f) => { try { return yparse(L.fs[f]); } catch (e) { return undefined; } },
  runs: L => L.st.runs, lastRun: (L, check) => L.st.runs.filter(r => check == null || r.check === check).slice(-1)[0] || null,
  adhoc: L => L.st.adhoc, rest: L => L.st.api, git: L => L.git,
  clean: L => { const G0 = L.git; if (!G0) return false; const H = G0.commits[G0.commits.length - 1].files; const ks = new Set([...Object.keys(H), ...Object.keys(L.fs)]); for (const k of ks) if (H[k] !== L.fs[k]) return false; return true; },
  pushed: L => !!L.git && L.git.pushed === L.git.commits.length,
  vlans: (L, n) => L.R[n].vlans, saved: (L, n) => saved(L.R[n]),
  ev: (L, k, f) => (L.ev || []).some(e => e.k === k && (!f || f(e))),
  evs: (L, k) => (L.ev || []).filter(e => e.k === k),
  inv: L => invNow(L),
  vars: (L, h) => { const inv = invNow(L); if (!inv || !inv.hosts[h]) return null; try { return hostVars(L, inv, h); } catch (e) { return null; } },
  yparse, render,
};

const AU = G.AUTO = {
  HOME, NB_HOST, pad, lpad, clone, MON, stamp,
  yparse, yerr, ymsg, offending, yamlErrText, splitTop, splitKV,
  evalE, cond, render, tmplVal, undef,
  IFT, normIf, longIf, mkDev, runCfg, cfgLines, lcsDiff, udiff, ndiff, saved, save,
  emit, norm, fileList, isDir, writeF, ev,
  nbBuild, nbApi, nbContext, NB_PLUGIN,
  loadY, cfgInv, inventory, hostVars, depth, pattern, invNow,
  createLab, snapshot, restore, api,
  isVault, vaultEnc, vaultDec, VHEAD, setVault: p => { VAULTPASS = p; },
  boot: null, setEnv: e => { ENVNOW = e || {}; },
};
})(typeof window !== 'undefined' ? window : globalThis);

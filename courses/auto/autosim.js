/* Simulateur d'automatisation réseau : poste Linux (shell, Ansible, Git, curl/RESTCONF) + switches IOS */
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
function evalE(ex, V) {
  ex = ex.trim();
  const parts = splitPipe(ex); let v = atom(parts[0], V);
  for (const f of parts.slice(1)) { const m = /^(\w+)\s*(?:\((.*)\))?$/.exec(f.trim()); if (!m) throw new Error('filtre invalide : ' + f); const a = m[2] != null ? splitTop(m[2]).map(x => atom(x, V, true)) : [];
    if (m[1] === 'default' || m[1] === 'd') { if (v === undefined) v = a[0]; } else if (v === undefined) throw undef(parts[0].trim());
    else if (m[1] === 'upper') v = String(v).toUpperCase(); else if (m[1] === 'lower') v = String(v).toLowerCase(); else if (m[1] === 'join') v = (v || []).join(a[0] ?? ''); else if (m[1] === 'length') v = (v || []).length; else if (m[1] === 'string') v = String(v); else if (m[1] === 'int') v = parseInt(v, 10); else throw new Error(`template error: no filter named '${m[1]}'`); }
  if (v === undefined) throw undef(parts[0].trim().split(/[.[]/)[0]);
  return v;
}
function splitPipe(s) { const o = []; let q = null, d = 0, cur = ''; for (const c of s) { if (q) { cur += c; if (c === q) q = null; continue; } if (c === '"' || c === "'") q = c; if (c === '(') d++; if (c === ')') d--; if (c === '|' && !d) { o.push(cur); cur = ''; } else cur += c; } o.push(cur); return o; }
function atom(s, V, lit) {
  s = s.trim(); if (/^(["']).*\1$/.test(s)) return s.slice(1, -1); if (/^-?\d+$/.test(s)) return +s; if (s === 'true' || s === 'True') return true; if (s === 'false' || s === 'False') return false;
  const path = s.match(/[A-Za-z_][\w]*|\[(["'])(.*?)\1\]|\[\d+\]/g); if (!path) throw new Error('expression invalide : ' + s);
  let v = V[path[0]]; if (v === undefined) return undefined;
  for (const k of path.slice(1)) { const key = k.startsWith('[') ? k.replace(/^\[["']?|["']?\]$/g, '') : k; if (v == null) return undefined; v = v[key]; }
  return v;
}
function cond(ex, V) {
  ex = ex.trim(); let m;
  if ((m = /^not\s+(.*)$/.exec(ex))) return !cond(m[1], V);
  if ((m = /^(.*?)\s+is\s+(not\s+)?defined$/.exec(ex))) { const d = atom(m[1], V) !== undefined; return m[2] ? !d : d; }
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
  const d = { name, kind: 'sw', host: name, mgmt: spec.mgmt, user: spec.user || 'netops', pwd: spec.pwd || 'Aurora2026', restconf: spec.restconf !== false, vlans: { 1: 'default' }, ntp: [], ifs: {}, log: [], out: [] };
  for (const n of ['Gi1/0/1', 'Gi1/0/2', 'Gi1/0/3', 'Gi1/0/24']) d.ifs[n] = { desc: '', vlan: 1, mode: n === 'Gi1/0/24' ? 'trunk' : 'access', shut: false };
  d.ifs['Vl1'] = { desc: 'MGMT', ip: spec.mgmt, svi: true, shut: false };
  return d;
}
function runCfg(d) {
  const o = ['Building configuration...', '', 'Current configuration : 2148 bytes', '!', 'version 17.9', 'hostname ' + d.host, '!', `username ${d.user} privilege 15 secret 9 $9$4ZcK8nIV1m$xQh2bN0yS`, '!'];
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

// ---------------------------------------------------------------- CLI des switches
const MODES = { exec: '>', priv: '#', conf: '(config)#', vlan: '(config-vlan)#', if: '(config-if)#' };
const isCfg = m => !['exec', 'priv'].includes(m);
const INV = '__INV__';
const C_ = (w, f, o = {}) => ({ w: w.split(' '), f, rest: !!o.rest, ph: o.ph || null });
const tok = s => s.trim().split(/\s+/).filter(Boolean);
const D_ = S => S.L.R[S.rn];
const SW_SHOW = [
  C_('show running-config', S => runCfg(D_(S)), { rest: 1 }),
  C_('show vlan brief', S => { const d = D_(S); const o = ['VLAN Name                             Status    Ports', '---- -------------------------------- --------- -------------------------------']; for (const id of Object.keys(d.vlans).map(Number).sort((a, b) => a - b)) { const ports = Object.entries(d.ifs).filter(([n, i]) => !i.svi && i.mode === 'access' && i.vlan === id).map(([n]) => n).join(', '); o.push(pad(id, 5) + pad(d.vlans[id], 33) + pad('active', 10) + ports); } for (const id of [1002, 1003, 1004, 1005]) o.push(pad(id, 5) + pad(['fddi-default', 'token-ring-default', 'fddinet-default', 'trnet-default'][id - 1002], 33) + 'act/unsup'); return o.join('\n'); }),
  C_('show interfaces description', S => ['Interface                      Status         Protocol Description', ...Object.entries(D_(S).ifs).map(([n, i]) => pad(n, 31) + pad(i.shut ? 'admin down' : 'up', 15) + pad(i.shut ? 'down' : 'up', 9) + i.desc)].join('\n')),
  C_('show ip interface brief', S => ['Interface              IP-Address      OK? Method Status                Protocol', ...Object.entries(D_(S).ifs).map(([n, i]) => pad(longIf(n), 23) + pad(i.ip || 'unassigned', 16) + 'YES ' + pad(i.ip ? 'NVRAM' : 'unset', 7) + pad(i.shut ? 'administratively down' : 'up', 22) + (i.shut ? 'down' : 'up'))].join('\n')),
  C_('show ntp associations', S => { const d = D_(S); if (!d.ntp.length) return '%NTP is not enabled.'; return ['  address         ref clock       st   when   poll reach  delay  offset   disp', ...d.ntp.map((s, k) => `${k ? '+' : '*'}~${pad(s, 16)}.GPS.            1     12     64   377  1.204  -0.311  0.892`), ' * sys.peer, # selected, + candidate, - outlyer, x falseticker, ~ configured'].join('\n'); }),
  C_('show logging', S => ['Syslog logging: enabled', '', 'Log Buffer (8192 bytes):', ...D_(S).log].join('\n')),
  C_('show version', S => `Cisco IOS XE Software, Version 17.09.04a\nCisco IOS Software [Cupertino], Catalyst L3 Switch Software (CAT9K_LITE_IOSXE), Version 17.9.4a, RELEASE SOFTWARE (fc3)\n${D_(S).host} uptime is 41 days, 3 hours, 12 minutes\ncisco C9200L-24P-4G (ARM64) processor with 1193784K/6147K bytes of memory.`),
];
const SWE = [...SW_SHOW, C_('exit', S => { S.mode = 'exec'; return ''; }), C_('terminal length', () => '', { rest: 1 })];
const CMD = {};
CMD.exec = [...SWE, C_('enable', S => { S.mode = 'priv'; return ''; })];
CMD.priv = [...SWE, C_('enable', () => ''), C_('disable', S => { S.mode = 'exec'; return ''; }), C_('configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }), C_('write memory', () => 'Building configuration...\n[OK]'), C_('copy running-config startup-config', () => 'Destination filename [startup-config]? \n[OK]')];
const ENDC = [C_('end', S => { S.mode = 'priv'; S.L._dirty && cfgLog(S); return ''; })];
function cfgLog(S) { const d = D_(S); S.L._dirty = false; emit(S.L, S.rn, `%SYS-5-CONFIG_I: Configured from ${S.via || 'console by console'}`); }
const vlanId = a => { const v = +a; return Number.isInteger(v) && v >= 1 && v <= 4094 ? v : null; };
CMD.conf = [
  C_('hostname', (S, a, n) => { D_(S).host = n ? D_(S).name : (a[0] || D_(S).host); return ''; }, { rest: 1, ph: 'WORD' }),
  C_('vlan', (S, a, n) => { const id = vlanId(a[0]); if (id == null) return INV; const d = D_(S); if (n) { if (id === 1) return '%Default VLAN 1 may not be deleted.'; delete d.vlans[id]; return ''; } if (!d.vlans[id]) d.vlans[id] = 'VLAN' + String(id).padStart(4, '0'); S.mode = 'vlan'; S.ctx.vlan = id; return ''; }, { rest: 1, ph: '<1-4094>' }),
  C_('interface', (S, a) => { const n = normIf(a.join('')); if (!n || !D_(S).ifs[n]) return INV; S.mode = 'if'; S.ctx.ifn = n; return ''; }, { rest: 1, ph: 'GigabitEthernet1/0/x' }),
  C_('ntp server', (S, a, n) => { const ip = a[0]; if (!/^\d+\.\d+\.\d+\.\d+$/.test(ip || '')) return INV; const d = D_(S); d.ntp = d.ntp.filter(x => x !== ip); if (!n) d.ntp.push(ip); return ''; }, { rest: 1, ph: 'A.B.C.D' }),
  C_('ip ssh version', () => '', { rest: 1 }), C_('restconf', () => ''),
  ...ENDC, C_('exit', S => { S.mode = 'priv'; S.L._dirty && cfgLog(S); return ''; }),
];
CMD.vlan = [C_('name', (S, a, n) => { const d = D_(S); d.vlans[S.ctx.vlan] = n ? 'VLAN' + String(S.ctx.vlan).padStart(4, '0') : (a[0] || ''); return a.length > 1 && !n ? '' : ''; }, { rest: 1, ph: 'WORD' }), C_('exit', S => { S.mode = 'conf'; return ''; }), ...ENDC];
CMD.if = [
  C_('description', (S, a, n) => { D_(S).ifs[S.ctx.ifn].desc = n ? '' : a.join(' '); return ''; }, { rest: 1, ph: 'LINE' }),
  C_('switchport access vlan', (S, a, n) => { const id = vlanId(a[0]); const i = D_(S).ifs[S.ctx.ifn]; if (i.svi) return INV; if (n) { i.vlan = 1; return ''; } if (id == null) return INV; i.vlan = id; if (!D_(S).vlans[id]) { D_(S).vlans[id] = 'VLAN' + String(id).padStart(4, '0'); return `% Access VLAN does not exist. Creating vlan ${id}`; } return ''; }, { rest: 1, ph: '<1-4094>' }),
  C_('switchport mode', (S, a) => { const i = D_(S).ifs[S.ctx.ifn]; const m = (a[0] || '').toLowerCase(); if (i.svi || !['access', 'trunk'].some(x => x.startsWith(m)) || !m) return INV; i.mode = 'access'.startsWith(m) ? 'access' : 'trunk'; return ''; }, { rest: 1, ph: 'access|trunk' }),
  C_('shutdown', (S, a, n) => { D_(S).ifs[S.ctx.ifn].shut = !n; return ''; }),
  C_('exit', S => { S.mode = 'conf'; return ''; }), ...ENDC];
function resolveCmd(list, toks) {
  const lt = toks.map(t => t.toLowerCase()); let best = null;
  for (const c of list) { let i = 0; for (; i < c.w.length && i < lt.length; i++) if (!c.w[i].startsWith(lt[i])) break; if (i === c.w.length && (!best || c.w.length > best.w.length)) best = c; }
  if (best) { for (let i = 0; i < best.w.length; i++) { if (best.w[i] === lt[i]) continue; const alts = new Set(list.filter(c => c.w.length > i && c.w.slice(0, i).every((x, j) => x === best.w[j]) && c.w[i].startsWith(lt[i])).map(c => c.w[i])); if (alts.size > 1) return { err: 'amb' }; } if (lt.length > best.w.length && !best.rest) return { err: 'inv', pos: best.w.length }; return { c: best, args: toks.slice(best.w.length) }; }
  let maxI = 0, partial = false; for (const c of list) { let i = 0; for (; i < c.w.length && i < lt.length; i++) if (!c.w[i].startsWith(lt[i])) break; if (i > maxI) maxI = i; if (i === lt.length && i < c.w.length) partial = true; }
  return partial ? { err: 'inc' } : { err: 'inv', pos: maxI };
}
function caret(pl, line, pos) { const t = tok(line); let idx = 0, from = 0; for (let i = 0; i < t.length; i++) { const j = line.indexOf(t[i], from); if (i === pos) { idx = j; break; } from = j + t[i].length; idx = from + 1; } return ' '.repeat(pl + idx) + '^\n% Invalid input detected at \'^\' marker.'; }
function pipes(text, ps) { let lines = text.split('\n'); for (const p of ps) { const t = tok(p); if (!t.length) continue; const k = t[0].toLowerCase(); const re = new RegExp(t.slice(1).join(' ').replace(/[+?^${}()|[\]\\]/g, '\\$&'), 'i'); if ('include'.startsWith(k)) lines = lines.filter(l => re.test(l)); else if ('exclude'.startsWith(k)) lines = lines.filter(l => !re.test(l)); else if ('begin'.startsWith(k)) { const i = lines.findIndex(l => re.test(l)); lines = i < 0 ? [] : lines.slice(i); } else if ('section'.startsWith(k)) { const o = []; let on = false; for (const l of lines) { if (!/^\s/.test(l)) on = re.test(l); if (on) o.push(l); } lines = o; } } return lines.join('\n'); }
function swExec(S, line) {
  const [cmd, ...pp] = line.split('|'); let t = tok(cmd); if (!t.length) return { out: '' };
  const mode = S.mode;
  if (isCfg(mode) && t[0].toLowerCase() === 'do' && t.length > 1) { const sv = S.mode, ctx = S.ctx; S.mode = 'priv'; const r = swExec(S, t.slice(1).join(' ') + (pp.length ? '|' + pp.join('|') : '')); S.mode = sv; S.ctx = ctx; return r; }
  let neg = false; if (t[0].toLowerCase() === 'no' && isCfg(mode)) { neg = true; t = t.slice(1); if (!t.length) return { out: '% Incomplete command.' }; }
  let res = resolveCmd(CMD[mode], t);
  if (!res.c && ['vlan', 'if'].includes(mode)) { const r2 = resolveCmd(CMD.conf, t); if (r2.c && !['exit', 'end'].includes(r2.c.w[0])) { S.mode = 'conf'; res = r2; } }
  if (!res.c && mode === 'exec') { const r3 = resolveCmd(CMD.priv, t); if (r3.c) return { out: '% Commande disponible en mode privilégié : tape « enable » d\'abord.' }; }
  if (!res.c) { if (res.err === 'amb') return { out: `% Ambiguous command:  "${line.trim()}"` }; if (res.err === 'inc') return { out: '% Incomplete command.' }; return { out: caret(swPrompt(S).length, (neg ? 'no ' : '') + cmd, res.pos + (neg ? 1 : 0)), bad: 1 }; }
  const before = isCfg(mode) ? runCfg(D_(S)) : null;
  let o = res.c.f(S, res.args, neg); if (o === INV) return { out: caret(swPrompt(S).length, cmd, t.length - 1 + (neg ? 1 : 0)), bad: 1 };
  if (before != null && before !== runCfg(D_(S))) S.L._dirty = true;
  o = o || ''; if (pp.length && o) o = pipes(o, pp);
  return { out: o };
}
function swPrompt(S) { return D_(S).host + MODES[S.mode]; }
function swWords(S, line) {
  const ends = /\s$/.test(line) || line === ''; let t = tok(line); const list = CMD[S.mode];
  if (isCfg(S.mode) && t[0] && t[0].toLowerCase() === 'no' && (t.length > 1 || ends)) t = t.slice(1);
  const prev = ends ? t : t.slice(0, -1), part = ends ? '' : (t[t.length - 1] || '').toLowerCase(); const o = new Map();
  for (const c of list) { const n = Math.min(prev.length, c.w.length); let ok = true; for (let i = 0; i < n; i++) if (!c.w[i].startsWith(prev[i].toLowerCase())) { ok = false; break; } if (!ok) continue; if (prev.length < c.w.length) { if (c.w[prev.length].startsWith(part)) o.set(c.w[prev.length], ''); } else if (c.rest && prev.length === c.w.length && c.ph && !part) o.set(c.ph, ''); if (prev.length === c.w.length && !part && !c.ph) o.set('<cr>', ''); }
  return o;
}

// ================================================================ poste Linux : fichiers, shell
function emit(L, rn, line) { const r = L.R[rn]; if (!r || L.quiet) return; const s = stamp() + line; r.log.push(s); if (r.log.length > 200) r.log.shift(); if (!L.mute) r.out.push(s); }
function shTok(s) { // -> [{w, q}] avec opérateurs
  const o = []; let cur = '', q = null, has = false, quoted = false;
  const push = () => { if (has) o.push({ w: cur, q: quoted }); cur = ''; has = false; quoted = false; };
  for (let i = 0; i < s.length; i++) { const c = s[i];
    if (q) { if (c === q) q = null; else if (c === '\\' && q === '"' && /["\\$`]/.test(s[i + 1] || '')) cur += s[++i]; else cur += c; continue; }
    if (c === '"' || c === "'") { q = c; has = true; quoted = true; continue; }
    if (c === '\\' && i + 1 < s.length) { cur += s[++i]; has = true; continue; }
    if (/\s/.test(c)) { push(); continue; }
    if (c === '>' || c === '<' || c === '|' || c === '&' || c === ';') { push(); let op = c; while (s[i + 1] === c || (op === '<' && s[i + 1] === '<')) op += s[++i]; if (op === '<<') { push(); o.push({ op }); continue; } o.push({ op }); continue; }
    cur += c; has = true; }
  if (q) return { err: 'bash: erreur de syntaxe : guillemet non fermé (' + q + ')' };
  push(); return o;
}
const norm = (L, p) => { p = String(p).replace(/^\.\//, '').replace(/^~\/netops\/?/, '').replace(new RegExp('^' + HOME + '/?'), '').replace(/\/+$/, ''); return p; };
const fileList = L => Object.keys(L.fs).sort();
const isDir = (L, p) => p === '' || p === '.' || fileList(L).some(f => f.startsWith(p + '/')) || (L.dirs || []).includes(p);
function shExec(S, line) {
  const L = S.L;
  if (S.here) { const h = S.here; if (line.trim() === h.tag) { S.here = null; const txt = h.lines.join('\n') + (h.lines.length ? '\n' : ''); writeF(L, h.file, txt, h.app); return { out: '' }; } h.lines.push(line); return { out: '', ask: '> ' }; }
  const tk = shTok(line); if (tk.err) return { out: tk.err };
  if (!tk.length) return { out: '' };
  // séquences && et ;
  const seqs = []; let cur = []; for (const t of tk) { if (t.op === '&&' || t.op === ';') { seqs.push([cur, t.op]); cur = []; } else cur.push(t); } seqs.push([cur, null]);
  const outs = [];
  for (const [part, op] of seqs) { if (!part.length) continue; const r = pipeline(S, part); if (r.out) outs.push(r.out); if (r.ask) return { out: outs.join('\n'), ask: r.ask }; if (r.code && op === '&&') break; }
  return { out: outs.join('\n') };
}
function pipeline(S, toks) {
  const L = S.L;
  const segs = [[]]; for (const t of toks) { if (t.op === '|') segs.push([]); else segs[segs.length - 1].push(t); }
  let input = null, last = { out: '', code: 0 };
  for (let si = 0; si < segs.length; si++) {
    let words = [], red = null, here = null; const sg = segs[si];
    for (let i = 0; i < sg.length; i++) { const t = sg[i]; if (t.op === '>' || t.op === '>>') { red = { app: t.op === '>>', f: sg[i + 1] && sg[i + 1].w }; i++; } else if (t.op === '<<') { here = sg[i + 1] && sg[i + 1].w; i++; } else if (t.op) return { out: `bash: erreur de syntaxe près du symbole inattendu « ${t.op} »`, code: 2 }; else words.push(t.w); }
    if (red && !red.f) return { out: 'bash: erreur de syntaxe près du symbole inattendu « newline »', code: 2 };
    if (here) { if (words[0] !== 'cat' || !red) return { out: 'Ce simulateur gère le heredoc sous la forme : cat > fichier <<EOF (ou >>), puis les lignes, puis EOF.', code: 1 }; S.here = { tag: here.replace(/['"]/g, ''), file: norm(L, red.f), app: red.app, lines: [] }; return { out: '', ask: '> ' }; }
    const r = shCmd(S, words, input);
    if (red) { const p = norm(L, red.f); if (!p) return { out: `bash: ${red.f}: Is a directory`, code: 1 }; writeF(L, p, (r.out ?? '') + (r.out ? '\n' : ''), red.app); last = { out: r.err || '', code: r.code || 0 }; input = ''; }
    else { last = { out: [r.out, r.err].filter(x => x).join('\n'), code: r.code || 0 }; input = r.out ?? ''; }
  }
  return last;
}
function writeF(L, p, txt, app) { const dir = p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : ''; if (dir && !isDir(L, dir)) return false; L.fs[p] = app ? (L.fs[p] || '') + txt : txt; return true; }
const SHC = ['ls', 'cat', 'echo', 'sed', 'grep', 'mv', 'cp', 'rm', 'mkdir', 'pwd', 'cd', 'tree', 'head', 'tail', 'ansible', 'ansible-playbook', 'ansible-inventory', 'ansible-doc', 'yamllint', 'git', 'curl', 'python3', 'help', 'clear', 'nano', 'vi', 'vim', 'ssh', 'whoami', 'hostname', 'diff', 'wc'];
function shCmd(S, w, input) {
  const L = S.L, c = w[0], a = w.slice(1);
  const nf = f => ({ err: `${c}: ${f}: Aucun fichier ou dossier de ce type`, code: 1 });
  switch (c) {
    case 'help': return { out: 'Commandes disponibles dans ce simulateur :\n  ls, tree, cat, head, tail, grep, wc, diff, echo … > fichier, cat > fichier <<EOF, sed -i, mv, cp, rm, mkdir\n  ansible, ansible-playbook, ansible-inventory, ansible-doc, yamllint\n  git (status, diff, add, commit, log, restore)\n  curl (RESTCONF)\nLes switches se pilotent aussi en direct via leurs onglets.' };
    case 'pwd': return { out: HOME };
    case 'whoami': return { out: 'netops' }; case 'hostname': return { out: 'ctrl' };
    case 'clear': return { out: '' };
    case 'cd': return a[0] && !['.', '~/netops', HOME, '~'].includes(a[0]) ? { err: 'Reste dans ~/netops pour ces missions : les chemins comme host_vars/SW1.yml fonctionnent depuis ici.', code: 1 } : { out: '' };
    case 'nano': case 'vi': case 'vim': return { err: `${c} : pas d'éditeur plein écran dans ce simulateur. Utilise :\n  sed -i 's/ancien/nouveau/' fichier     (remplacer)\n  echo "ligne" >> fichier                (ajouter une ligne)\n  cat > fichier <<EOF … EOF               (réécrire tout le fichier)`, code: 1 };
    case 'ssh': return { err: 'Pour une session interactive, clique sur l\'onglet du switch (SW1, SW2…).', code: 1 };
    case 'python3': return { err: 'python3 : les scripts Python sont étudiés au chapitre 7 ; les missions utilisent Ansible, curl et Git.', code: 1 };
    case 'echo': { let n = false, b = a; if (b[0] === '-n') { n = true; b = b.slice(1); } if (b[0] === '-e') b = b.slice(1); return { out: b.join(' ') }; }
    case 'ls': case 'tree': {
      const flags = a.filter(x => x.startsWith('-')).join(''), args = a.filter(x => !x.startsWith('-'));
      const dir = args[0] ? norm(L, args[0]) : '';
      if (dir && L.fs[dir] != null) return { out: dir };
      if (!isDir(L, dir)) return nf(args[0]);
      const pre = dir ? dir + '/' : ''; const ents = new Set(); for (const f of fileList(L)) if (f.startsWith(pre)) { const r = f.slice(pre.length); ents.add(r.includes('/') ? r.split('/')[0] + '/' : r); } for (const d of L.dirs || []) if (d.startsWith(pre) && d !== dir) { const r = d.slice(pre.length); ents.add(r.split('/')[0] + '/'); }
      if (c === 'tree') { const o = ['.']; const rec = (p, ind) => { const kids = [...new Set(fileList(L).filter(f => f.startsWith(p)).map(f => f.slice(p.length).split('/')[0] + (f.slice(p.length).includes('/') ? '/' : '')))]; kids.forEach((k, i) => { const lastK = i === kids.length - 1; o.push(ind + (lastK ? '└── ' : '├── ') + k.replace(/\/$/, '')); if (k.endsWith('/')) rec(p + k, ind + (lastK ? '    ' : '│   ')); }); }; rec(pre, ''); return { out: o.join('\n') }; }
      const list = [...ents].sort(); if (/l/.test(flags)) return { out: 'total ' + list.length * 4 + '\n' + list.map(e => e.endsWith('/') ? `drwxr-xr-x 2 netops netops 4096 Dec  3 09:12 ${e.slice(0, -1)}` : `-rw-r--r-- 1 netops netops ${lpad((L.fs[pre + e] || '').length, 4)} Dec  3 09:12 ${e}`).join('\n') }; return { out: list.join('  ') };
    }
    case 'cat': case 'head': case 'tail': { const fl = a.filter(x => !x.startsWith('-')); if (!fl.length) return { out: input ?? '' }; const o = []; for (const f of fl) { const p = norm(L, f); if (L.fs[p] == null) return isDir(L, p) ? { err: `${c}: ${f}: Est un dossier`, code: 1 } : nf(f); let t = L.fs[p].replace(/\n$/, ''); if (/-n/.test(a.join(' ')) && c === 'cat') t = t.split('\n').map((l, i) => lpad(i + 1, 6) + '\t' + l).join('\n'); if (c !== 'cat') { const ls = t.split('\n'); t = (c === 'head' ? ls.slice(0, 10) : ls.slice(-10)).join('\n'); } o.push(t); } return { out: o.join('\n') }; }
    case 'wc': { const p = a.filter(x => !x.startsWith('-'))[0]; const t = p ? L.fs[norm(L, p)] : input; if (t == null) return nf(p); return { out: `${t.split('\n').length - 1} ${p || ''}` }; }
    case 'grep': { const fl = a.filter(x => x.startsWith('-')).join(''), args = a.filter(x => !x.startsWith('-')); if (!args.length) return { err: 'Utilisation : grep [OPTION]... MOTIFS [FICHIER]...', code: 2 }; let re; try { re = new RegExp(args[0], /i/.test(fl) ? 'i' : ''); } catch (e) { return { err: 'grep: motif invalide', code: 2 }; } const files = args.slice(1); const o = []; if (!files.length) { (input || '').split('\n').forEach(l => re.test(l) && o.push(l)); } else { const all = /r/.test(fl) ? fileList(L).filter(f => files.some(x => { const p = norm(L, x); return p === '' || p === '.' || f === p || f.startsWith(p + '/'); })) : files.map(x => norm(L, x)); for (const f of all) { if (L.fs[f] == null) return nf(f); L.fs[f].split('\n').forEach((l, i) => re.test(l) && o.push((all.length > 1 || /r/.test(fl) ? f + ':' : '') + (/n/.test(fl) ? (i + 1) + ':' : '') + l)); } } return { out: o.join('\n'), code: o.length ? 0 : 1 }; }
    case 'diff': { const [x, y] = a.filter(v => !v.startsWith('-')).map(v => norm(L, v)); if (L.fs[x] == null || L.fs[y] == null) return nf(L.fs[x] == null ? x : y); const dd = lcsDiff(L.fs[x].replace(/\n$/, '').split('\n'), L.fs[y].replace(/\n$/, '').split('\n')); const u = a.includes('-u'); const lines = u ? udiff(dd) : ndiff(dd); return { out: (u && lines.length ? [`--- ${x}`, `+++ ${y}`] : []).concat(lines).join('\n'), code: lines.length ? 1 : 0 }; }
    case 'mkdir': { for (const d of a.filter(x => !x.startsWith('-'))) { const p = norm(L, d); (L.dirs ||= []).includes(p) || L.dirs.push(p); } return { out: '' }; }
    case 'rm': { for (const f of a.filter(x => !x.startsWith('-'))) { const p = norm(L, f); if (L.fs[p] == null) return { err: `rm: impossible de supprimer '${f}': Aucun fichier ou dossier de ce type`, code: 1 }; delete L.fs[p]; } return { out: '' }; }
    case 'mv': case 'cp': { const [x, y] = a.filter(v => !v.startsWith('-')); if (!x || !y) return { err: `${c}: opérande manquant`, code: 1 }; const p = norm(L, x); let q = norm(L, y); if (L.fs[p] == null) return { err: `${c}: impossible d'évaluer '${x}': Aucun fichier ou dossier de ce type`, code: 1 }; if (isDir(L, q) && L.fs[q] == null) q = (q ? q + '/' : '') + p.split('/').pop(); const dir = q.includes('/') ? q.slice(0, q.lastIndexOf('/')) : ''; if (dir && !isDir(L, dir)) return { err: `${c}: impossible de créer '${y}': Aucun fichier ou dossier de ce type`, code: 1 }; L.fs[q] = L.fs[p]; if (c === 'mv' && q !== p) delete L.fs[p]; return { out: '' }; }
    case 'sed': return sed(L, a);
    case 'yamllint': { const o = []; for (const f of a.filter(x => !x.startsWith('-'))) { const p = norm(L, f); if (L.fs[p] == null) return nf(f); try { yparse(L.fs[p]); } catch (e) { if (!e.yaml) throw e; const pm = ymsg(e.yaml.msg).split('\n')[0].replace('mapping values are not allowed in this context', 'mapping values are not allowed here'); o.push(`${f}\n  ${pad(e.yaml.ln + ':' + e.yaml.col, 10)}error    syntax error: ${pm} (syntax)`); } } return { out: o.join('\n\n'), code: o.length ? 1 : 0 }; }
    case 'ansible-playbook': return ansiblePlaybook(S, a);
    case 'ansible': return ansibleAdhoc(S, a);
    case 'ansible-inventory': return ansibleInv(S, a);
    case 'ansible-doc': return ansibleDoc(a);
    case 'git': return git(S, a);
    case 'curl': return curl(S, a);
    default: return { err: `${c}: commande introuvable${SHC.length ? ' (tape « help »)' : ''}`, code: 127 };
  }
}
function sed(L, a) {
  let inplace = false; const ex = []; const files = [];
  for (let i = 0; i < a.length; i++) { if (a[i] === '-i') inplace = true; else if (a[i] === '-e') ex.push(a[++i]); else if (a[i].startsWith('-')) continue; else if (!ex.length) ex.push(a[i]); else files.push(a[i]); }
  if (!ex.length) return { err: 'Utilisation : sed [OPTION]... {script} [fichier]...', code: 1 };
  const cmds = [];
  for (const e of ex) { const m = /^(\d+)?\s*s(.)(.*)$/.exec(e); const md = /^(\d+)(?:,(\d+))?d$/.exec(e); const mi = /^(\d+)([ia])\\?\s?(.*)$/.exec(e);
    if (md) { cmds.push({ k: 'd', a: +md[1], b: +(md[2] || md[1]) }); continue; }
    if (mi) { cmds.push({ k: mi[2], a: +mi[1], t: mi[3] }); continue; }
    if (!m) return { err: `sed: -e expression n°1, caractère 1: commande inconnue : « ${e[0]} »`, code: 1 };
    const d = m[2], parts = []; let cur = '', esc = false; for (const ch of m[3]) { if (esc) { cur += (ch === d ? '' : '\\') + ch; esc = false; } else if (ch === '\\') esc = true; else if (ch === d) { parts.push(cur); cur = ''; } else cur += ch; } parts.push(cur);
    if (parts.length < 3) return { err: `sed: -e expression n°1, caractère ${e.length}: commande « s » inachevée`, code: 1 };
    let re; try { re = new RegExp(parts[0].replace(/\\\(/g, '(').replace(/\\\)/g, ')'), parts[2].includes('g') ? 'g' : ''); } catch (x) { return { err: 'sed: expression régulière invalide', code: 1 }; }
    cmds.push({ k: 's', line: m[1] ? +m[1] : null, re, to: parts[1].replace(/\\(\d)/g, '$$$1').replace(/&/g, '$$&') }); }
  if (!files.length) return { err: 'sed: aucun fichier (utilise : sed -i \'s/a/b/\' fichier)', code: 1 };
  const outs = [];
  for (const f of files) { const p = norm(L, f); if (L.fs[p] == null) return { err: `sed: impossible de lire ${f}: Aucun fichier ou dossier de ce type`, code: 2 };
    const hadNl = L.fs[p].endsWith('\n'); let ls = L.fs[p].replace(/\n$/, '').split('\n'); const res = [];
    ls.forEach((l, i) => { const n = i + 1; let del = false, pre = [], post = []; for (const c of cmds) { if (c.k === 's' && (c.line == null || c.line === n)) l = l.replace(c.re, c.to); else if (c.k === 'd' && n >= c.a && n <= c.b) del = true; else if (c.k === 'i' && n === c.a) pre.push(c.t); else if (c.k === 'a' && n === c.a) post.push(c.t); } res.push(...pre); if (!del) res.push(l); res.push(...post); });
    const txt = res.join('\n') + (hadNl ? '\n' : '');
    if (inplace) L.fs[p] = txt; else outs.push(txt.replace(/\n$/, '')); }
  return { out: outs.join('\n') };
}

// ================================================================ Ansible
const MOD = { 'cisco.ios.ios_vlans': 'vlans', ios_vlans: 'vlans', 'cisco.ios.ios_config': 'config', ios_config: 'config', 'cisco.ios.ios_command': 'command', ios_command: 'command', 'cisco.ios.ios_interfaces': 'interfaces', ios_interfaces: 'interfaces', 'ansible.builtin.debug': 'debug', debug: 'debug', 'ansible.builtin.ping': 'ping', ping: 'ping', 'ansible.netcommon.net_ping': 'ping' };
const TASKKW = ['name', 'register', 'when', 'loop', 'ignore_errors', 'tags', 'vars', 'check_mode', 'diff', 'become', 'delegate_to', 'changed_when', 'failed_when', 'no_log'];
const star = s => s + ' ' + '*'.repeat(Math.max(3, 79 - s.length));
function loadY(L, f) { if (L.fs[f] == null) return { missing: true }; try { return { v: yparse(L.fs[f]) }; } catch (e) { if (!e.yaml) throw e; return { err: yamlErrText(f, e, L.fs[f]) }; } }
function inventory(L, file) {
  const r = loadY(L, file); if (r.missing) return { err: `[WARNING]: Unable to parse ${HOME}/${file} as an inventory source\n[WARNING]: No inventory was parsed, only implicit localhost is available` };
  if (r.err) return { err: r.err.replace('ERROR! We were unable to read either as JSON nor YAML, these are the errors we got from each:\nJSON: Expecting value: line 1 column 1 (char 0)\n\n', `[WARNING]:  * Failed to parse ${HOME}/${file} with yaml plugin: `) + '\n[WARNING]: Unable to parse ' + HOME + '/' + file + ' as an inventory source' };
  const inv = { hosts: {}, groups: { all: { hosts: [], vars: {}, parent: null }, ungrouped: { hosts: [], vars: {}, parent: 'all' } } };
  const walk = (name, g, parent) => { if (!g || typeof g !== 'object') g = {}; const G0 = inv.groups[name] ||= { hosts: [], vars: {}, parent }; Object.assign(G0.vars, g.vars || {});
    for (const [h, hv] of Object.entries(g.hosts || {})) { inv.hosts[h] ||= { vars: {}, groups: [] }; Object.assign(inv.hosts[h].vars, hv || {}); if (!G0.hosts.includes(h)) G0.hosts.push(h); }
    for (const [c, cg] of Object.entries(g.children || {})) { walk(c, cg, name); (G0.kids ||= []).push(c); } };
  const root = r.v || {}; for (const [k, v] of Object.entries(root)) walk(k, v, k === 'all' ? null : 'all');
  const members = g => { const G0 = inv.groups[g]; if (!G0) return []; return [...new Set([...G0.hosts, ...(G0.kids || []).flatMap(members)])]; };
  inv.members = members; inv.groups.all.hosts = Object.keys(inv.hosts);
  for (const h of Object.keys(inv.hosts)) { const gs = Object.keys(inv.groups).filter(g => g !== 'all' && members(g).includes(h)); inv.hosts[h].groups = gs; if (!gs.length) inv.groups.ungrouped.hosts.push(h); }
  return { inv };
}
function hostVars(L, inv, h) {
  const V = {}; const gv = n => { for (const f of [`group_vars/${n}.yml`, `group_vars/${n}.yaml`, `group_vars/${n}`]) { const r = loadY(L, f); if (r.err) throw { yamlFile: r.err }; if (!r.missing) return r.v || {}; } return {}; };
  const order = ['all', ...inv.hosts[h].groups.filter(g => g !== 'ungrouped').sort((a, b) => depth(inv, a) - depth(inv, b))];
  for (const g of order) { Object.assign(V, inv.groups[g] ? inv.groups[g].vars : {}); Object.assign(V, gv(g)); }
  Object.assign(V, inv.hosts[h].vars);
  for (const f of [`host_vars/${h}.yml`, `host_vars/${h}.yaml`, `host_vars/${h}`]) { const r = loadY(L, f); if (r.err) throw { yamlFile: r.err }; if (!r.missing) { Object.assign(V, r.v || {}); break; } }
  V.inventory_hostname = h; V.group_names = inv.hosts[h].groups.filter(g => g !== 'ungrouped'); V.groups = Object.fromEntries(Object.keys(inv.groups).map(g => [g, inv.members(g)]));
  return V;
}
function depth(inv, g) { let d = 0; while (inv.groups[g] && inv.groups[g].parent) { g = inv.groups[g].parent; d++; } return d; }
function pattern(inv, pat) { const out = [], bad = []; for (const p of String(pat).split(/[,:]/).map(x => x.trim()).filter(Boolean)) { if (p === 'all' || p === '*') out.push(...Object.keys(inv.hosts)); else if (inv.groups[p]) out.push(...inv.members(p)); else if (inv.hosts[p]) out.push(p); else bad.push(p); } return { hosts: [...new Set(out)], bad }; }
function connect(L, h, V) {
  let vv; try { vv = tmplVal({ c: V.ansible_connection, os: V.ansible_network_os, host: V.ansible_host, user: V.ansible_user, pwd: V.ansible_password }, V); } catch (e) { return { fail: `{"msg": "The field 'password' has an invalid value, which includes an undefined variable. The error was: ${e.message}"}` }; }
  const conn = vv.c, os = vv.os;
  if (!conn || /local|ssh/.test(conn) && !/network_cli|netconf|httpapi/.test(conn)) return { fail: `{"changed": false, "msg": "Connection type ${conn || 'ssh'} is not valid for this module"}` };
  if (!os) return { fail: '{"msg": "Unable to automatically determine host network os. Please manually configure ansible_network_os value for this host"}' };
  if (!/(^|\.)ios$/.test(os)) return { fail: `{"msg": "network os ${os} is not supported"}` };
  const addr = vv.host || h; const d = Object.values(L.R).find(r => r.kind === 'sw' && r.mgmt === addr);
  if (!d) return { unreach: `{"changed": false, "msg": "ssh connect failed: ${/^\d/.test(addr) ? 'Connection timed out' : 'Failed to resolve hostname ' + addr + ': Name or service not known'}", "unreachable": true}` };
  if (vv.user !== d.user || String(vv.pwd) !== d.pwd) return { fail: `{"changed": false, "msg": "ssh connection failed: ssh connect failed: Failed to authenticate public key: Access denied for 'publickey'. Authentication that can continue: publickey,keyboard-interactive,password"}` };
  return { d };
}
function swSess(L, d) { return { L, rn: d.name, mode: 'priv', ctx: {}, via: `vty0 (10.0.0.5) by ${d.user}` }; }
function applyLines(L, d, lines, parents) { const S = swSess(L, d); S.mode = 'conf'; const errs = []; const run = l => { const r = swExec(S, l); if (r.bad || /^%\s*(Invalid|Incomplete|Ambiguous)/.test(r.out || '')) errs.push(`${l}\r\n${(r.out || '').split('\n').slice(-1)[0]}`); }; for (const p of parents || []) run(p); for (const l of lines) run(l); return errs; }
function modRun(L, task, d, V, opt) {
  const args = tmplVal(task.args || {}, V);
  const before = cfgLines(d), saved = clone({ host: d.host, vlans: d.vlans, ntp: d.ntp, ifs: d.ifs });
  let res = { changed: false };
  if (task.mod === 'debug') { if (args.msg !== undefined) return { ok: true, msg: args.msg }; if (args.var) { let v; try { v = evalE(args.var, V); } catch (e) { v = 'VARIABLE IS NOT DEFINED!'; } return { ok: true, var: [args.var, v] }; } return { ok: true, msg: 'Hello world!' }; }
  if (task.mod === 'ping') return { ok: true, ping: 'pong' };
  if (task.mod === 'command') { const cmds = [].concat(args.commands || []); const S = swSess(L, d); const out = cmds.map(c => swExec(S, typeof c === 'object' ? c.command : c).out); return { ok: true, changed: false, stdout: out, stdout_lines: out.map(o => o.split('\n')) }; }
  if (task.mod === 'vlans') {
    const st = args.state || 'merged'; const cfg = [].concat(args.config || []);
    for (const v of cfg) if (!v || v.vlan_id == null) return { failed: true, msg: 'missing required arguments: vlan_id found in config' };
    if (st === 'deleted') for (const v of cfg) { if (+v.vlan_id !== 1) delete d.vlans[v.vlan_id]; }
    else { if (st === 'overridden') for (const id of Object.keys(d.vlans)) if (+id !== 1 && !cfg.some(v => +v.vlan_id === +id)) delete d.vlans[id]; for (const v of cfg) d.vlans[v.vlan_id] = v.name != null ? String(v.name) : (d.vlans[v.vlan_id] || 'VLAN' + String(v.vlan_id).padStart(4, '0')); }
  } else if (task.mod === 'interfaces') {
    for (const c of [].concat(args.config || [])) { const n = normIf(c.name || ''); if (!n || !d.ifs[n]) return { failed: true, msg: `interface ${c.name} not found` }; if (c.description != null) d.ifs[n].desc = String(c.description); if (c.enabled != null) d.ifs[n].shut = !c.enabled; }
  } else if (task.mod === 'config') {
    let lines = args.lines != null ? [].concat(args.lines).map(String) : null;
    if (args.src) { const p = norm(L, args.src.startsWith('templates/') || L.fs[args.src] != null ? args.src : 'templates/' + args.src); if (L.fs[p] == null) return { failed: true, msg: `Could not find or access '${args.src}'\nSearched in:\n\t${HOME}/templates/${args.src}\n\t${HOME}/${args.src}` }; try { lines = render(L.fs[p], V).split('\n').map(l => l.replace(/\s+$/, '')).filter(l => l.trim() && !/^!/.test(l.trim())); } catch (e) { return { failed: true, msg: e.undef ? `AnsibleUndefinedVariable: '${e.undef}' is undefined. '${e.undef}' is undefined` : e.message }; } }
    if (!lines) return { failed: true, msg: 'one of the following is required: lines, src' };
    const parents = args.parents != null ? [].concat(args.parents) : [];
    // lignes de contexte (vlan X, interface Y) dans un template : on les rejoue telles quelles
    const errs = applyLines(L, d, lines, parents);
    if (errs.length) { Object.assign(d, clone(saved)); return { failed: true, msg: errs[0] }; }
  }
  const after = cfgLines(d); const changed = after.join('\n') !== before.join('\n');
  if (opt.check) Object.assign(d, clone(saved));
  else if (changed) { const S = swSess(L, d); emit(L, d.name, `%SYS-5-CONFIG_I: Configured from ${S.via}`); }
  L._dirty = false; res = { changed, diff: changed ? ['--- before', '+++ after', ...udiff(lcsDiff(before, after))] : [] };
  return res;
}
function ansiblePlaybook(S, a) {
  const L = S.L; const opt = { check: false, diff: false, limit: null, inv: null, syntax: false }; const files = [];
  for (let i = 0; i < a.length; i++) { const x = a[i]; if (x === '-C' || x === '--check') opt.check = true; else if (x === '-D' || x === '--diff') opt.diff = true; else if (x === '-CD' || x === '-DC') opt.check = opt.diff = true; else if (x === '-i' || x === '--inventory') opt.inv = a[++i]; else if (x.startsWith('--inventory=')) opt.inv = x.split('=')[1]; else if (x === '-l' || x === '--limit') opt.limit = a[++i]; else if (x === '--syntax-check') opt.syntax = true; else if (/^-v+$/.test(x)) continue; else if (x.startsWith('-')) return { err: `ansible-playbook: error: unrecognized arguments: ${x}`, code: 2 }; else files.push(x); }
  if (!files.length) return { err: 'usage: ansible-playbook [-h] [--version] [-v] [-i INVENTORY] [--check] [--diff] [--limit SUBSET] playbook [playbook ...]\nansible-playbook: error: the following arguments are required: playbook', code: 2 };
  const pf = norm(L, files[0]); if (L.fs[pf] == null) return { err: `ERROR! the playbook: ${files[0]} could not be found`, code: 1 };
  const invF = norm(L, opt.inv || cfgInv(L));
  const pr = loadY(L, pf); if (pr.err) return { err: pr.err, code: 4 };
  const plays = pr.v; if (!Array.isArray(plays)) return { err: `ERROR! A playbook must be a list of plays, got a ${typeof plays === 'object' ? 'dict' : 'string'} instead\n\nThe error appears to be in '${HOME}/${pf}': line 1, column 1`, code: 4 };
  // validation des tâches
  for (const pl of plays) { if (!pl || typeof pl !== 'object' || pl.hosts == null) return { err: `ERROR! the field 'hosts' is required but was not set`, code: 4 }; for (const t of pl.tasks || []) { const ks = Object.keys(t || {}).filter(k => !TASKKW.includes(k)); if (ks.length !== 1) return { err: `ERROR! ${ks.length ? 'conflicting action statements: ' + ks.join(', ') : 'no module/action detected in task.'}\n\nThe error appears to be in '${HOME}/${pf}': line ${t.__ln || '?'}, column 7, but may\nbe elsewhere in the file depending on the exact syntax problem.\n\n${offending(L.fs[pf], t.__ln, 7)}`, code: 4 }; if (!MOD[ks[0]]) return { err: `ERROR! couldn't resolve module/action '${ks[0]}'. This often indicates a misspelling, missing collection, or incorrect module path.\n\nThe error appears to be in '${HOME}/${pf}': line ${t.__ln || '?'}, column 7, but may\nbe elsewhere in the file depending on the exact syntax problem.\n\n${offending(L.fs[pf], t.__ln, 7)}`, code: 4 }; } }
  if (opt.syntax) return { out: `\nplaybook: ${files[0]}` };
  const ir = inventory(L, invF); if (ir.err) return { out: ir.err + '\n[WARNING]: provided hosts list is empty, only localhost is available. Note that the implicit localhost does not match \'all\'', code: 0 };
  const inv = ir.inv; const o = []; const recap = {}; const run = { file: pf, check: opt.check, hosts: {}, t: Date.now() };
  for (const pl of plays) {
    let { hosts, bad } = pattern(inv, pl.hosts);
    for (const b of bad) o.push(`[WARNING]: Could not match supplied host pattern, ignoring: ${b}`);
    if (opt.limit) { const lm = pattern(inv, opt.limit).hosts; hosts = hosts.filter(h => lm.includes(h)); }
    o.push('', star(`PLAY [${pl.name || pl.hosts}]`));
    if (!hosts.length) { o.push('skipping: no hosts matched'); continue; }
    const alive = {}; const HV = {};
    for (const h of hosts) { recap[h] ||= { ok: 0, changed: 0, unreachable: 0, failed: 0, skipped: 0, rescued: 0, ignored: 0 }; try { HV[h] = { ...hostVars(L, inv, h), ...(pl.vars || {}), ansible_check_mode: opt.check }; } catch (e) { if (e.yamlFile) return { err: e.yamlFile, code: 4 }; throw e; } alive[h] = true; }
    const devOf = {};
    for (const t of pl.tasks || []) {
      const mk = Object.keys(t).find(k => !TASKKW.includes(k)); const task = { mod: MOD[mk], args: t[mk] };
      o.push('', star(`TASK [${t.name || mk}]`));
      for (const h of hosts) {
        if (!alive[h]) continue; const V = HV[h];
        if (t.when != null) { let ok; try { ok = [].concat(t.when).every(w => typeof w === 'boolean' ? w : cond(String(w), V)); } catch (e) { o.push(`fatal: [${h}]: FAILED! => {"msg": "The conditional check '${t.when}' failed. The error was: ${e.message}"}`); recap[h].failed++; alive[h] = false; continue; } if (!ok) { o.push(`skipping: [${h}]`); recap[h].skipped++; continue; } }
        if (task.mod !== 'debug' && !devOf[h]) { const c = connect(L, h, V); L.st.contact[c.d ? c.d.name : (Object.values(L.R).find(r => r.kind === 'sw' && r.name === h) || {}).name || h] = c.d ? 'ok' : 'fail'; if (c.unreach) { o.push(`fatal: [${h}]: UNREACHABLE! => ${c.unreach}`); recap[h].unreachable++; alive[h] = false; continue; } if (c.fail) { o.push(`fatal: [${h}]: FAILED! => ${c.fail}`); recap[h].failed++; alive[h] = false; continue; } devOf[h] = c.d; }
        const items = t.loop != null ? tmplVal(t.loop, V) : [undefined];
        let anyCh = false, fail = null; const diffs = []; let last = null;
        for (const it of items) { const V2 = it === undefined ? V : { ...V, item: it }; let r; try { r = modRun(L, task, devOf[h] || {}, V2, opt); } catch (e) { r = { failed: true, msg: e.undef ? `The task includes an option with an undefined variable. The error was: '${e.undef}' is undefined. '${e.undef}' is undefined` : e.message }; }
          last = r; if (r.failed) { fail = r; break; } if (r.changed) { anyCh = true; diffs.push(...r.diff); } }
        if (fail) { if (t.ignore_errors) { o.push(`fatal: [${h}]: FAILED! => {"changed": false, "msg": ${JSON.stringify(fail.msg)}}`, '...ignoring'); recap[h].ignored++; recap[h].ok++; continue; } o.push(`fatal: [${h}]: FAILED! => {"changed": false, "msg": ${JSON.stringify(fail.msg)}}`); recap[h].failed++; alive[h] = false; continue; }
        if (t.register) V[t.register] = { changed: anyCh, stdout: last.stdout, stdout_lines: last.stdout_lines, failed: false };
        if (opt.diff && diffs.length) o.push(...diffs.map(l => l === '@@' ? '' : l));
        if (task.mod === 'debug') { o.push(`ok: [${h}] => {`, last.var ? `    "${last.var[0]}": ${JSON.stringify(last.var[1], null, 4).split('\n').join('\n    ')}` : `    "msg": ${JSON.stringify(last.msg, null, 4).split('\n').join('\n    ')}`, '}'); recap[h].ok++; continue; }
        o.push(`${anyCh ? 'changed' : 'ok'}: [${h}]`); recap[h].ok++; if (anyCh) recap[h].changed++;
      }
    }
  }
  o.push('', star('PLAY RECAP'));
  for (const [h, r] of Object.entries(recap)) { o.push(`${pad(h, 27)}: ok=${pad(r.ok, 4)} changed=${pad(r.changed, 4)} unreachable=${pad(r.unreachable, 4)} failed=${pad(r.failed, 4)} skipped=${pad(r.skipped, 4)} rescued=${pad(r.rescued, 4)} ignored=${r.ignored}`); run.hosts[h] = r; }
  L.st.runs.push(run);
  return { out: o.join('\n').replace(/^\n/, ''), code: Object.values(recap).some(r => r.failed || r.unreachable) ? 2 : 0 };
}
function cfgInv(L) { const c = L.fs['ansible.cfg'] || ''; const m = /^\s*inventory\s*=\s*(\S+)/m.exec(c); return m ? m[1] : '/etc/ansible/hosts'; }
function argsKV(s) { const o = {}; const re = /(\w+)=(?:'([^']*)'|"([^"]*)"|(\S+))/g; let m; while ((m = re.exec(s))) o[m[1]] = m[2] ?? m[3] ?? m[4]; return o; }
function ansibleAdhoc(S, a) {
  const L = S.L; let pat = null, mod = 'command', arg = '', invF = null;
  for (let i = 0; i < a.length; i++) { const x = a[i]; if (x === '-m') mod = a[++i]; else if (x === '-a') arg = a[++i] || ''; else if (x === '-i') invF = a[++i]; else if (/^-v+$/.test(x)) continue; else if (x.startsWith('-')) return { err: `ansible: error: unrecognized arguments: ${x}`, code: 2 }; else pat = x; }
  if (!pat) return { err: 'usage: ansible [-h] [-i INVENTORY] [-m MODULE_NAME] [-a MODULE_ARGS] pattern\nansible: error: the following arguments are required: pattern', code: 2 };
  const ir = inventory(L, norm(L, invF || cfgInv(L))); if (ir.err) return { out: ir.err + `\n[WARNING]: Could not match supplied host pattern, ignoring: ${pat}`, code: 0 };
  const inv = ir.inv; const { hosts, bad } = pattern(inv, pat); const o = bad.map(b => `[WARNING]: Could not match supplied host pattern, ignoring: ${b}`);
  if (!hosts.length) { o.push('[WARNING]: No hosts matched, nothing to do'); L.st.adhoc.push({ pat, mod, res: {} }); return { out: o.join('\n') }; }
  const m = MOD[mod]; if (!m) return { err: `ERROR! couldn't resolve module/action '${mod}'. This often indicates a misspelling, missing collection, or incorrect module path.`, code: 1 };
  if (m === 'command' && mod === 'command') return { err: 'Sur un équipement réseau, utilise -m cisco.ios.ios_command -a "commands=\'show vlan brief\'".', code: 1 };
  const res = {};
  for (const h of hosts) { let V; try { V = hostVars(L, inv, h); } catch (e) { if (e.yamlFile) return { err: e.yamlFile, code: 4 }; throw e; }
    const c = connect(L, h, V); L.st.contact[c.d ? c.d.name : h] = c.d ? 'ok' : 'fail';
    if (c.unreach) { o.push(`${h} | UNREACHABLE! => ${JSON.stringify(JSON.parse(c.unreach), null, 4)}`); res[h] = 'unreachable'; continue; }
    if (c.fail) { o.push(`${h} | FAILED! => ${JSON.stringify(JSON.parse(c.fail), null, 4)}`); res[h] = 'failed'; continue; }
    if (m === 'ping') { o.push(`${h} | SUCCESS => {\n    "changed": false,\n    "ping": "pong"\n}`); res[h] = 'ok'; continue; }
    const kv = argsKV(arg); let args = {}; if (m === 'command') args = { commands: [kv.commands || arg.replace(/^commands=/, '').replace(/^['"]|['"]$/g, '')] }; else if (m === 'config') args = { lines: [kv.lines || ''] }; else args = kv;
    const r = modRun(L, { mod: m, args }, c.d, V, { check: false });
    if (r.failed) { o.push(`${h} | FAILED! => {\n    "msg": ${JSON.stringify(r.msg)}\n}`); res[h] = 'failed'; continue; }
    o.push(`${h} | ${r.changed ? 'CHANGED' : 'SUCCESS'} => {\n    "changed": ${!!r.changed}${r.stdout_lines ? ',\n    "stdout_lines": [\n' + r.stdout_lines.map(x => '        [\n' + x.map(y => '            ' + JSON.stringify(y)).join(',\n') + '\n        ]').join(',\n') + '\n    ]' : ''}\n}`); res[h] = 'ok';
  }
  L.st.adhoc.push({ pat, mod: m, res });
  return { out: o.join('\n') };
}
function ansibleInv(S, a) {
  const L = S.L; let invF = null; for (let i = 0; i < a.length; i++) if (a[i] === '-i') invF = a[++i];
  const ir = inventory(L, norm(L, invF || cfgInv(L))); if (ir.err) return { out: ir.err };
  const inv = ir.inv;
  if (a.includes('--host')) { const h = a[a.indexOf('--host') + 1]; if (!inv.hosts[h]) return { err: `ERROR! You must pass a single valid host to --host parameter`, code: 1 }; try { const V = hostVars(L, inv, h); const shown = Object.fromEntries(Object.entries(V).filter(([k]) => !['groups', 'group_names', 'inventory_hostname'].includes(k)).sort(([x], [y]) => x < y ? -1 : x > y ? 1 : 0)); return { out: JSON.stringify(shown, null, 4) }; } catch (e) { return { err: e.yamlFile, code: 1 }; } }
  if (a.includes('--list')) { const o = { _meta: { hostvars: {} } }; for (const [g, G0] of Object.entries(inv.groups)) o[g] = { ...(G0.hosts.length && g !== 'all' ? { hosts: G0.hosts } : {}), ...(G0.kids ? { children: G0.kids } : {}) }; o.all.children = ['ungrouped', ...Object.keys(inv.groups).filter(g => inv.groups[g].parent === 'all' && g !== 'ungrouped')]; for (const h of Object.keys(inv.hosts)) o._meta.hostvars[h] = inv.hosts[h].vars; return { out: JSON.stringify(o, null, 4) }; }
  const o = ['@all:']; const rec = (g, depth) => { const G0 = inv.groups[g]; const ind = '  |'.repeat(depth); for (const k of [...(G0.kids || [])].sort()) { o.push(`${ind}--@${k}:`); rec(k, depth + 1); } for (const h of [...G0.hosts].sort()) o.push(`${ind}--${h}`); };
  for (const g of Object.keys(inv.groups).filter(g => inv.groups[g].parent === 'all').sort()) { o.push(`  |--@${g}:`); rec(g, 2); }
  return { out: o.join('\n') };
}
function ansibleDoc(a) { const m = a.filter(x => !x.startsWith('-'))[0]; const D = { 'cisco.ios.ios_vlans': 'Gère les VLAN.\n  config:      liste de { vlan_id, name, state }\n  state:       merged (défaut) | replaced | overridden | deleted\n                 merged     : ajoute / modifie, ne supprime rien\n                 overridden : la liste devient LA vérité, le reste est supprimé', 'cisco.ios.ios_config': 'Pousse des lignes de configuration (idempotent : compare avec la running-config).\n  lines:       liste de lignes\n  parents:     ligne(s) parentes (ex. interface GigabitEthernet1/0/1)\n  src:         template Jinja2 (cherché dans templates/)', 'cisco.ios.ios_command': 'Lance des commandes show.\n  commands:    liste de commandes', 'cisco.ios.ios_interfaces': 'Gère les interfaces.\n  config:      liste de { name, description, enabled }', 'ansible.builtin.debug': 'Affiche un message ou une variable.\n  msg:  texte\n  var:  nom de variable' }; const k = Object.keys(D).find(x => x === m || x.endsWith('.' + m)); return k ? { out: `> ${k.toUpperCase()}\n\n${D[k]}` } : { err: `[WARNING]: module ${m} not found in: (collections installées : cisco.ios, ansible.netcommon, ansible.builtin)`, code: 1 }; }

// ================================================================ Git
function git(S, a) {
  const L = S.L, G0 = L.git; if (!G0) return { err: 'fatal: not a git repository (or any of the parent directories): .git', code: 128 };
  const sub = a[0], rest = a.slice(1);
  const head = () => G0.commits.length ? G0.commits[G0.commits.length - 1].files : {};
  const short = c => c.id.slice(0, 7), full = c => (c.id + 'e4c19a0f2b7d83a65c0e1f94b2d7a83c6e05b1').slice(0, 40);
  const lines = t => t == null ? [] : t.replace(/\n$/, '').split('\n');
  const blob = t => { let h = 0; for (const ch of String(t ?? '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h.toString(16).padStart(7, '0').slice(0, 7); };
  const ahead = () => G0.commits.length - G0.pushed;
  const track = () => ahead() > 0 ? `Your branch is ahead of 'origin/main' by ${ahead()} commit${ahead() > 1 ? 's' : ''}.\n  (use "git push" to publish your local commits)\n` : 'Your branch is up to date with \'origin/main\'.\n';
  const gdate = t => { const d = new Date(t), D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], z = -d.getTimezoneOffset(), p = x => String(x).padStart(2, '0'); return `${D[d.getDay()]} ${MON[d.getMonth()]} ${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())} ${d.getFullYear()} ${z < 0 ? '-' : '+'}${p(Math.floor(Math.abs(z) / 60))}${p(Math.abs(z) % 60)}`; };
  const st = () => { const H = head(), I = G0.index, W = L.fs; const staged = [], unstaged = [], untracked = []; for (const f of new Set([...Object.keys(H), ...Object.keys(I)])) { if (!(f in I)) staged.push(['deleted', f]); else if (!(f in H)) staged.push(['new file', f]); else if (H[f] !== I[f]) staged.push(['modified', f]); } for (const f of Object.keys(I)) { if (!(f in W)) unstaged.push(['deleted', f]); else if (W[f] !== I[f]) unstaged.push(['modified', f]); } for (const f of Object.keys(W)) if (!(f in I)) untracked.push(f); return { staged, unstaged, untracked }; };
  switch (sub) {
    case 'status': { const s = st(); const o = ['On branch main', track().replace(/\n$/, '')]; if (s.staged.length || s.unstaged.length || s.untracked.length) o.push(''); if (s.staged.length) o.push('Changes to be committed:', '  (use "git restore --staged <file>..." to unstage)', ...s.staged.map(([k, f]) => `\t${pad(k + ':', 12)}${f}`), ''); if (s.unstaged.length) o.push('Changes not staged for commit:', '  (use "git add <file>..." to update what will be committed)', '  (use "git restore <file>..." to discard changes in working directory)', ...s.unstaged.map(([k, f]) => `\t${pad(k + ':', 12)}${f}`), ''); if (s.untracked.length) o.push('Untracked files:', '  (use "git add <file>..." to include in what will be committed)', ...s.untracked.map(f => '\t' + f), ''); if (!s.staged.length && !s.unstaged.length && !s.untracked.length) o.push('', 'nothing to commit, working tree clean'); else if (!s.staged.length) o.push(s.unstaged.length ? 'no changes added to commit (use "git add" and/or "git commit -a")' : 'nothing added to commit but untracked files present (use "git add" to track)'); return { out: o.join('\n') }; }
    case 'add': { const fs = rest.filter(x => !x.startsWith('-')); const all = rest.includes('-A') || rest.includes('--all') || fs.includes('.'); const targets = all ? [...new Set([...Object.keys(L.fs), ...Object.keys(G0.index)])] : fs.map(f => norm(L, f)).flatMap(p => L.fs[p] != null || G0.index[p] != null ? [p] : [...Object.keys(L.fs), ...Object.keys(G0.index)].filter(f => f.startsWith(p + '/'))); if (!targets.length) return { err: `fatal: pathspec '${fs[0] || ''}' did not match any files`, code: 128 }; for (const f of targets) { if (f in L.fs) G0.index[f] = L.fs[f]; else delete G0.index[f]; } return { out: '' }; }
    case 'commit': { let msg = null; for (let i = 0; i < rest.length; i++) { if (rest[i] === '-m') msg = rest[++i]; else if (rest[i] === '-am' || rest[i] === '-a') { for (const f of Object.keys(G0.index)) { if (f in L.fs) G0.index[f] = L.fs[f]; else delete G0.index[f]; } if (rest[i] === '-am') msg = rest[++i]; } } if (!msg) return { err: 'Ce simulateur n\'ouvre pas d\'éditeur : utilise git commit -m "message"', code: 1 }; const s = st(); if (!s.staged.length) return { out: `On branch main\n${track()}\n${s.unstaged.length ? 'Changes not staged for commit:\n' + s.unstaged.map(([k, f]) => `\t${pad(k + ':', 12)}${f}`).join('\n') + '\n\nno changes added to commit (use "git add" and/or "git commit -a")' : s.untracked.length ? 'nothing added to commit but untracked files present (use "git add" to track)' : 'nothing to commit, working tree clean'}`, code: 1 };
      const H = head(); let ins = 0, del = 0; for (const [, f] of s.staged) for (const x of lcsDiff(lines(H[f]), lines(G0.index[f]))) { if (x[0] === '+') ins++; else if (x[0] === '-') del++; }
      const id = Array.from({ length: 40 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join(''); G0.commits.push({ id, msg, files: clone(G0.index), t: Date.now() });
      const n = s.staged.length; return { out: `[main ${id.slice(0, 7)}] ${msg}\n ${n} file${n > 1 ? 's' : ''} changed${ins ? `, ${ins} insertion${ins > 1 ? 's' : ''}(+)` : ''}${del ? `, ${del} deletion${del > 1 ? 's' : ''}(-)` : ''}${s.staged.filter(([k]) => k === 'new file').map(([, f]) => `\n create mode 100644 ${f}`).join('')}${s.staged.filter(([k]) => k === 'deleted').map(([, f]) => `\n delete mode 100644 ${f}`).join('')}` }; }
    case 'log': return { out: G0.commits.slice().reverse().map((c, k) => { const ref = k === 0 ? (ahead() ? ' (HEAD -> main)' : ' (HEAD -> main, origin/main)') : (G0.commits.length - 1 - k === G0.pushed - 1 && ahead() ? ' (origin/main)' : ''); return rest.includes('--oneline') ? `${short(c)}${ref} ${c.msg}` : `commit ${full(c)}${ref}\nAuthor: ${c.author || 'Quentin <netops@aurora.fr>'}\nDate:   ${gdate(c.t)}\n\n    ${c.msg}\n`; }).join('\n').replace(/\n$/, '') };
    case 'diff': { const cached = rest.includes('--cached') || rest.includes('--staged'); const only = rest.filter(x => !x.startsWith('-')).map(f => norm(L, f)); const A = cached ? head() : G0.index, B = cached ? G0.index : L.fs; const o = []; for (const f of [...new Set([...Object.keys(A), ...Object.keys(B)])].sort()) { if (only.length && !only.includes(f)) continue; if (!cached && !(f in A)) continue; if (A[f] === B[f]) continue; const nw = !(f in A), gone = !(f in B); o.push(`diff --git a/${f} b/${f}`, ...(nw ? ['new file mode 100644'] : gone ? ['deleted file mode 100644'] : []), `index ${nw ? '0000000' : blob(A[f])}..${gone ? '0000000' : blob(B[f])}${nw || gone ? '' : ' 100644'}`, nw ? '--- /dev/null' : `--- a/${f}`, gone ? '+++ /dev/null' : `+++ b/${f}`, ...udiff(lcsDiff(lines(A[f]), lines(B[f])))); } return { out: o.join('\n') }; }
    case 'restore': case 'checkout': { const fs = rest.filter(x => !x.startsWith('-') && x !== '--').map(f => norm(L, f)); if (rest.includes('--staged')) { for (const f of fs) { const H = head(); if (f in H) G0.index[f] = H[f]; else delete G0.index[f]; } return { out: '' }; } for (const f of fs) { if (!(f in G0.index)) return { err: `error: pathspec '${f}' did not match any file(s) known to git`, code: 1 }; L.fs[f] = G0.index[f]; } return { out: sub === 'checkout' && fs.length ? `Updated ${fs.length} path${fs.length > 1 ? 's' : ''} from the index` : '' }; }
    case 'push': { if (G0.commits.length <= G0.pushed) return { out: 'Everything up-to-date' }; const k = G0.commits.length - G0.pushed, from = G0.commits[G0.pushed - 1], to = G0.commits[G0.commits.length - 1]; G0.pushed = G0.commits.length; const obj = 3 * k + 2; return { out: `Enumerating objects: ${obj}, done.\nCounting objects: 100% (${obj}/${obj}), done.\nDelta compression using up to 4 threads\nCompressing objects: 100% (${2 * k}/${2 * k}), done.\nWriting objects: 100% (${2 * k + 1}/${2 * k + 1}), 412 bytes | 412.00 KiB/s, done.\nTotal ${2 * k + 1} (delta 1), reused 0 (delta 0), pack-reused 0\nTo gitlab.aurora.local:netops/reseau.git\n   ${from ? short(from) : '0000000'}..${short(to)}  main -> main` }; }
    case 'pull': return { out: 'Already up to date.' };
    default: return { err: `git: '${sub || ''}' is not a git command. See 'git --help'.\n(Commandes gérées ici : status, diff, add, commit, log, restore, push.)`, code: 1 };
  }
}

// ================================================================ curl / RESTCONF
function curl(S, a) {
  const L = S.L; let m = 'GET', user = null, url = null, data = null, insecure = false, inc = false; const H = {};
  for (let i = 0; i < a.length; i++) { const x = a[i]; if (x === '-X' || x === '--request') m = (a[++i] || '').toUpperCase(); else if (x === '-u' || x === '--user') user = a[++i]; else if (x === '-H' || x === '--header') { const h = a[++i] || ''; const k = h.indexOf(':'); if (k > 0) H[h.slice(0, k).trim().toLowerCase()] = h.slice(k + 1).trim(); } else if (x === '-d' || x === '--data' || x === '--data-raw') { data = a[++i]; if (m === 'GET') m = 'POST'; } else if (x === '-k' || x === '--insecure') insecure = true; else if (x === '-i' || x === '--include') inc = true; else if (/^-[sSkiv]+$/.test(x)) { if (x.includes('k')) insecure = true; if (x.includes('i')) inc = true; } else if (!x.startsWith('-')) url = x; }
  if (!url) return { err: 'curl: no URL specified!\ncurl: try \'curl --help\' for more information', code: 2 };
  const um = /^(https?):\/\/([^/:]+)(?::\d+)?(\/[^?#]*)?/.exec(url); if (!um) return { err: `curl: (3) URL using bad/illegal format or missing URL`, code: 3 };
  const d = Object.values(L.R).find(r => r.kind === 'sw' && r.mgmt === um[2]);
  if (!d) return { err: `curl: (28) Failed to connect to ${um[2]} port 443 after 10000 ms: Timeout was reached`, code: 28 };
  if (um[1] === 'http') return { err: `curl: (7) Failed to connect to ${um[2]} port 80 after 3 ms: Couldn't connect to server`, code: 7 };
  if (!insecure) return { err: `curl: (60) SSL certificate problem: self-signed certificate\nMore details here: https://curl.se/docs/sslcerts.html\n\ncurl failed to verify the legitimacy of the server and therefore could not\nestablish a secure connection to it. (Certificat auto-signé du switch : ajoute -k en labo.)`, code: 60 };
  const path = um[3] || '/'; const json = /json/.test(H.accept || '');
  const rec = { host: d.name, m, path, code: 0 };
  const resp = (code, body, extra = '') => { rec.code = code; L.st.api.push(rec); const st = { 200: 'OK', 201: 'Created', 204: 'No Content', 400: 'Bad Request', 401: 'Unauthorized', 404: 'Not Found', 405: 'Method Not Allowed', 409: 'Conflict', 415: 'Unsupported Media Type' }[code]; const head = `HTTP/1.1 ${code} ${st}\nServer: openresty\nDate: ${new Date().toUTCString()}\n${code === 204 ? 'Content-Length: 0' : `Content-Type: application/yang-data+${json ? 'json' : 'xml'}\nTransfer-Encoding: chunked`}\nConnection: keep-alive\nCache-Control: private, no-cache, must-revalidate, proxy-revalidate\nPragma: no-cache${extra}\n`; return { out: (inc ? head + '\n' : '') + (body || ''), code: code >= 400 ? 22 : 0 }; };
  const errB = (tag, msg) => json ? JSON.stringify({ errors: { error: [{ 'error-tag': tag, 'error-type': 'application', 'error-message': msg }] } }, null, 2) : `<errors xmlns="urn:ietf:params:xml:ns:yang:ietf-restconf">\n  <error>\n    <error-tag>${tag}</error-tag>\n    <error-message>${msg}</error-message>\n  </error>\n</errors>`;
  if (!user) return resp(401, errB('access-denied', 'authentication required (-u utilisateur:motdepasse)'));
  const [u, p] = user.split(':'); if (u !== d.user || p !== d.pwd) return resp(401, errB('access-denied', 'access denied'));
  if (!/^\/restconf/.test(path)) return resp(404, errB('invalid-value', 'uri path not found (les ressources commencent par /restconf/data/…)'));
  const toXml = (o, ind = '') => Object.entries(o).map(([k, v]) => Array.isArray(v) ? v.map(x => `${ind}<${k}>\n${toXml(x, ind + '  ')}\n${ind}</${k}>`).join('\n') : v && typeof v === 'object' ? `${ind}<${k.split(':').pop()}>\n${toXml(v, ind + '  ')}\n${ind}</${k.split(':').pop()}>` : `${ind}<${k}>${v}</${k}>`).join('\n');
  const out = o => json ? JSON.stringify(o, null, 2) : toXml(o);
  const ifObj = (n, i) => ({ name: longIf(n), description: i.desc || undefined, type: n.startsWith('Vl') ? 'iana-if-type:propVirtual' : 'iana-if-type:ethernetCsmacd', enabled: !i.shut });
  const clean = o => JSON.parse(JSON.stringify(o));
  const seg = path.replace(/^\/restconf\/data\/?/, '');
  if (path === '/restconf' || path === '/restconf/') return resp(200, out({ 'ietf-restconf:restconf': { data: {}, operations: {}, 'yang-library-version': '2016-06-21' } }));
  if (!seg) return resp(400, errB('invalid-value', 'précise une ressource, par exemple ietf-interfaces:interfaces'));
  let mm;
  if (seg === 'ietf-interfaces:interfaces' || seg === 'ietf-interfaces:interfaces/interface') { if (m !== 'GET') return resp(405, errB('operation-not-supported', 'method not allowed on this resource')); return resp(200, out(clean({ 'ietf-interfaces:interfaces': { interface: Object.entries(d.ifs).map(([n, i]) => ifObj(n, i)) } }))); }
  if ((mm = /^ietf-interfaces:interfaces\/interface=([^/]+)(\/description)?$/.exec(seg))) {
    const name = decodeURIComponent(mm[1]); const n = normIf(name); const i = n && d.ifs[n];
    if (!i || longIf(n) !== name) return resp(404, errB('invalid-value', `uri keypath not found${/%2F/i.test(mm[1]) ? '' : ' (dans une URL, le « / » du nom d\'interface s\'écrit %2F)'}`));
    if (m === 'GET') return resp(200, out(clean(mm[2] ? { 'ietf-interfaces:description': i.desc } : { 'ietf-interfaces:interface': ifObj(n, i) })));
    if (m === 'PATCH' || m === 'PUT') {
      if (!/yang-data\+json|application\/json/.test(H['content-type'] || '')) return resp(415, errB('invalid-value', 'Content-Type attendu : application/yang-data+json'));
      let body; try { body = JSON.parse(data || ''); } catch (e) { return resp(400, errB('malformed-message', 'JSON invalide : ' + e.message.replace(/ in JSON.*$/, ''))); }
      const obj = mm[2] ? { description: body['ietf-interfaces:description'] ?? body.description } : (body['ietf-interfaces:interface'] || body.interface || (Array.isArray(body['ietf-interfaces:interface']) ? body['ietf-interfaces:interface'][0] : null));
      if (!obj || typeof obj !== 'object') return resp(400, errB('malformed-message', 'objet attendu : {"ietf-interfaces:interface": {…}}'));
      if (obj.name && obj.name !== longIf(n)) return resp(400, errB('invalid-value', 'le nom dans le corps ne correspond pas à l\'URL'));
      const before = runCfg(d); if (obj.description != null) i.desc = String(obj.description); else if (m === 'PUT') i.desc = ''; if (obj.enabled != null) i.shut = !obj.enabled;
      if (runCfg(d) !== before) emit(L, d.name, `%DMI-5-CONFIG_I: Configured from NETCONF/RESTCONF by ${u}, transaction-id 42${L.st.api.length}`);
      return resp(204, '');
    }
    return resp(405, errB('operation-not-supported', `méthode ${m} non gérée ici`));
  }
  if (seg === 'Cisco-IOS-XE-native:native/hostname') { if (m === 'GET') return resp(200, out({ 'Cisco-IOS-XE-native:hostname': d.host })); return resp(405, errB('operation-not-supported', 'lecture seule dans ce simulateur')); }
  if (seg === 'Cisco-IOS-XE-native:native/vlan' || seg === 'Cisco-IOS-XE-native:native/vlan/vlan-list') { if (m !== 'GET') return resp(405, errB('operation-not-supported', 'lecture seule dans ce simulateur')); return resp(200, out({ 'Cisco-IOS-XE-native:vlan': { 'Cisco-IOS-XE-vlan:vlan-list': Object.keys(d.vlans).filter(x => +x !== 1).map(id => ({ id: +id, name: d.vlans[id] })) } })); }
  if (seg === 'Cisco-IOS-XE-native:native/ntp') return resp(200, out({ 'Cisco-IOS-XE-native:ntp': { 'Cisco-IOS-XE-ntp:server': { 'server-list': d.ntp.map(ip => ({ 'ip-address': ip })) } } }));
  return resp(404, errB('invalid-value', /^ietf-interfaces:interfaces\/interface=/.test(seg) ? 'uri keypath not found (dans une URL, le « / » du nom d\'interface s\'écrit %2F)' : 'uri keypath not found'));
}

// ================================================================ moteur commun
function createLab(spec) {
  const L = { spec, R: {}, fs: clone(spec.files || {}), dirs: clone(spec.dirs || []), git: null, st: { runs: [], adhoc: [], api: [], contact: {} }, quiet: true, mute: false };
  for (const [rn, rs] of Object.entries(spec.routers)) {
    if (rs.kind === 'ctrl') L.R[rn] = { name: rn, kind: 'ctrl', log: [], out: [] };
    else { const d = mkDev(rn, rs); L.R[rn] = d; if (rs.cfg) { const S = swSess(L, d); S.mode = 'conf'; for (const l of rs.cfg.split('\n')) if (l.trim() && l.trim() !== '!') swExec(S, l.trim()); } }
  }
  for (const f of Object.keys(L.fs)) { const dir = f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : null; if (dir && !L.dirs.includes(dir)) L.dirs.push(dir); }
  if (spec.git) { const base = clone(spec.git.base || L.fs); L.git = { index: clone(base), commits: [{ id: 'a1b2c3d', msg: spec.git.msg || 'Version initiale', files: base, t: Date.now() - 864e5, author: 'Camille <camille@aurora.fr>' }], pushed: 1 }; if (spec.git.base) L.git.index = clone(base); }
  L.quiet = false; L._dirty = false;
  return L;
}
function session(L, rn) { return L.R[rn].kind === 'ctrl' ? { L, rn, ctrl: true, here: null } : { L, rn, mode: 'exec', ctx: {} }; }
function exec(S, line) { if (S.ctrl) return shExec(S, line); return swExec(S, line); }
function prompt(S) { return S.ctrl ? (S.here ? '> ' : 'netops@ctrl:~/netops$ ') : swPrompt(S); }
function help(S, line) { if (S.ctrl) { const t = tok(line); if (!t.length || (t.length === 1 && !/\s$/.test(line))) return SHC.filter(c => c.startsWith(t[0] || '')).join('  '); if (t[0] === 'git') return '  status  diff  add  commit -m "…"  log --oneline  restore  push'; if (t[0].startsWith('ansible')) return '  -i inventaire   --check   --diff   --limit HÔTE   -m MODULE   -a "ARGS"   --graph'; return '  (aide : tape « help »)'; } const o = swWords(S, line); if (!o.size) return '% Unrecognized command'; const ks = [...o.keys()].sort((a, b) => (a === '<cr>') - (b === '<cr>') || a.localeCompare(b)); return ks.map(k => '  ' + k).join('\n'); }
function complete(S, line) {
  if (/\s$/.test(line) || !line.trim()) return null;
  if (S.ctrl) { const t = line.split(/\s+/); const last = t[t.length - 1]; let cands; if (t.length === 1) cands = SHC.filter(c => c.startsWith(last)); else { const L = S.L; const dir = last.includes('/') ? last.slice(0, last.lastIndexOf('/') + 1) : ''; const ents = new Set(); for (const f of [...fileList(L), ...(L.dirs || []).map(d => d + '/x')]) if (f.startsWith(dir)) { const r = f.slice(dir.length); ents.add(dir + (r.includes('/') ? r.split('/')[0] + '/' : r)); } cands = [...ents].filter(e => e.startsWith(last) && !e.endsWith('/x')); }
    if (cands.length === 1) return line.slice(0, line.length - last.length) + cands[0] + (cands[0].endsWith('/') ? '' : ' ');
    if (cands.length > 1) { let pfx = cands[0]; for (const c of cands) while (!c.startsWith(pfx)) pfx = pfx.slice(0, -1); if (pfx.length > last.length) return line.slice(0, line.length - last.length) + pfx; } return null; }
  const o = [...swWords(S, line).keys()].filter(k => !/^[<A-Z[]/.test(k)); const t = tok(line), last = t[t.length - 1]; return o.length === 1 ? line.slice(0, line.length - last.length) + o[0] + ' ' : null;
}
const api = {
  dev: (L, n) => L.R[n], file: (L, f) => L.fs[f], yaml: (L, f) => { try { return yparse(L.fs[f]); } catch (e) { return undefined; } },
  runs: L => L.st.runs, lastRun: (L, check) => L.st.runs.filter(r => check == null || r.check === check).slice(-1)[0] || null,
  adhoc: L => L.st.adhoc, rest: L => L.st.api, git: L => L.git,
  clean: L => { const G0 = L.git; if (!G0) return false; const H = G0.commits[G0.commits.length - 1].files; const ks = new Set([...Object.keys(H), ...Object.keys(L.fs)]); for (const k of ks) if (H[k] !== L.fs[k]) return false; return true; },
  vlans: (L, n) => L.R[n].vlans, yparse, render,
};
function tabInfo(L, rn) { const r = L.R[rn]; if (r.kind === 'ctrl') return { ok: true, label: 'Ansible · Git' }; const c = L.st.contact[rn]; return { ok: c === 'ok', label: r.mgmt }; }
const legend = '<span class="full">contacté par Ansible / API</span><span class="stuck">échec (injoignable ou refusé)</span><span class="idle">pas encore contacté</span>';
function drawTopo(svg, lab, L, sel, RT, esc) {
  const P = lab.pos; let s = '';
  for (const a of lab.ases || []) s += `<rect x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}" rx="26" class="tar ${a.cls || 'a1'}"/><text x="${a.x + 16}" y="${a.y + 24}" class="tarl" style="font-size:13px">${esc(a.label)}</text>`;
  const ctrl = Object.keys(P).find(n => L.R[n] && L.R[n].kind === 'ctrl');
  for (const [rn, [x, y]] of Object.entries(P)) { if (rn === ctrl) continue; const [cx, cy] = P[ctrl]; const c = L.st.contact[rn]; s += `<path d="M${cx + 62},${cy} C${(cx + x) / 2},${cy} ${(cx + x) / 2},${y} ${x - 30},${y}" class="lk ${c === 'ok' ? 'full' : c === 'fail' ? 'stuck' : 'idle'}" fill="none"/>`; }
  for (const [rn, [x, y]] of Object.entries(P)) { const r = L.R[rn]; if (!r) continue; const on = sel === rn ? 'sel' : '';
    if (r.kind === 'ctrl') s += `<g class="tnode ${on}" data-r="${rn}" tabindex="0" role="button" aria-label="Terminal ${rn}"><rect x="${x - 62}" y="${y - 40}" width="124" height="74" rx="12" class="ctrlbox"/><text x="${x - 48}" y="${y - 12}" class="ctrlp" style="font-size:13px">netops$</text><text x="${x - 48}" y="${y + 10}" class="ctrlp dim" style="font-size:13px">ansible _</text><text x="${x}" y="${y + 58}" class="tnm" style="font-size:17px">${rn}</text><text x="${x}" y="${y + 76}" class="trid" style="font-size:13px">poste d'automatisation</text></g>`;
    else s += `<g class="tnode ${on}" data-r="${rn}" tabindex="0" role="button" aria-label="Terminal de ${rn}"><circle cx="${x}" cy="${y + 10}" r="40" fill="transparent"/>${RT(x, y, 22, L.st.contact[rn] === 'ok' ? 'asbr' : '')}<text x="${x + 36}" y="${y + 4}" class="tnm" style="text-anchor:start;font-size:18px">${esc(r.host)}</text><text x="${x + 36}" y="${y + 22}" class="trid" style="text-anchor:start;font-size:14px">${r.mgmt} · ${Object.keys(r.vlans).length - 1} VLAN</text></g>`; }
  svg.innerHTML = s;
}
G.ENGINE = { createLab, session, exec, help, complete, prompt, api, tabInfo, legend, drawTopo, n2ip: x => x, ip2n: x => x, yparse, render };
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

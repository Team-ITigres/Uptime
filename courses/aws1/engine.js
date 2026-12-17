/* Uptime · AWS 1 — terminal CloudShell simulé (bash minimal + AWS CLI v2) et adaptateur window.ENGINE.
   --query (sous-ensemble fidèle de JMESPath), --output json|table|text, erreurs au format de la CLI, curl / nc vers les instances. */
(function (G) {
'use strict';
const X = G.AWS1; const Q = X.q; const { clone, hex, arr, hash } = X.util;
const ACCT = X.ACCT;
const VERSION = 'aws-cli/2.43.3 Python/3.13.11 Linux/6.1.158-180.294.amzn2023.x86_64 exec-env/CloudShell exe/x86_64.amzn.2023';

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

// ===================================================================== représentations « API » des objets
const iso = t => new Date(t).toISOString().replace(/\.\d{3}Z$/, '+00:00');
const tagsApi = o => { const t = X.tagsOf(o); if (o.name) t.unshift({ Key: 'Name', Value: o.name }); return t.length ? t : undefined; };
const withTags = (o, x) => { const t = tagsApi(x); if (t) o.Tags = t; return o; };
const R = {
  user: (L, u) => { const o = { Path: '/', UserName: u.name, UserId: u.id, Arn: X.arn.user(u.name), CreateDate: iso(u.created) }; if (u.lastConsole) o.PasswordLastUsed = iso(u.lastConsole); if (Object.keys(u.tags).length) o.Tags = Object.entries(u.tags).map(([Key, Value]) => ({ Key, Value })); return o; },
  group: (L, g) => ({ Path: '/', GroupName: g.name, GroupId: g.id, Arn: X.arn.group(g.name), CreateDate: iso(g.created) }),
  policy: (L, p) => ({ PolicyName: p.name, PolicyId: p.id || 'ANPA' + hex('m' + p.name, 16).toUpperCase(), Arn: p.arn, Path: p.aws ? '/' : '/', DefaultVersionId: 'v' + (p.version || 1), AttachmentCount: L.iam.users.filter(u => u.policies.includes(p.arn)).length + L.iam.groups.filter(g => g.policies.includes(p.arn)).length + L.iam.roles.filter(r => r.policies.includes(p.arn)).length, PermissionsBoundaryUsageCount: 0, IsAttachable: true, CreateDate: iso(p.created || L.t0 - 3000 * X.util.D), UpdateDate: iso(p.created || L.t0 - 300 * X.util.D) }),
  inst: (L, i) => {
    const ami = X.AMIS.find(a => a.id === i.ami) || {}; const ip = Q.publicIp(L, i); const st = { pending: 0, running: 16, 'shutting-down': 32, terminated: 48, stopping: 64, stopped: 80 };
    const o = { AmiLaunchIndex: 0, ImageId: i.ami, InstanceId: i.id, InstanceType: i.type, KeyName: i.key || undefined, LaunchTime: iso(i.launched), Monitoring: { State: 'disabled' }, Placement: { AvailabilityZone: i.az, GroupName: '', Tenancy: 'default' }, PrivateDnsName: i.state === 'terminated' ? '' : `ip-${i.privIp.replace(/\./g, '-')}.eu-west-3.compute.internal`, PrivateIpAddress: i.state === 'terminated' ? undefined : i.privIp, PublicDnsName: ip ? `ec2-${ip.replace(/\./g, '-')}.eu-west-3.compute.amazonaws.com` : '', PublicIpAddress: ip || undefined, State: { Code: st[i.state], Name: i.state }, SubnetId: i.state === 'terminated' ? undefined : i.subnet, VpcId: i.state === 'terminated' ? undefined : i.vpc, Architecture: 'x86_64', RootDeviceName: '/dev/xvda', RootDeviceType: 'ebs', SecurityGroups: i.state === 'terminated' ? [] : i.sgs.map(s => ({ GroupId: s, GroupName: (Q.sg(L, s) || {}).name })), PlatformDetails: ami.os === 'Windows' ? 'Windows' : 'Linux/UNIX', MetadataOptions: { State: 'applied', HttpTokens: 'required', HttpPutResponseHopLimit: 2, HttpEndpoint: 'enabled' } };
    if (i.role) o.IamInstanceProfile = { Arn: `arn:aws:iam::${ACCT}:instance-profile/${i.role}`, Id: 'AIPA' + hex('ip' + i.role, 16).toUpperCase() };
    return withTags(o, { name: i.name, tags: Object.fromEntries(Object.entries(i.tags || {}).filter(([k]) => k !== 'Name')) });
  },
  vpc: (L, v) => withTags({ CidrBlock: v.cidr, DhcpOptionsId: 'dopt-0' + hex('dopt', 16), State: 'available', VpcId: v.id, OwnerId: ACCT, InstanceTenancy: v.tenancy, CidrBlockAssociationSet: [{ AssociationId: 'vpc-cidr-assoc-0' + hex('ca' + v.id, 16), CidrBlock: v.cidr, CidrBlockState: { State: 'associated' } }], IsDefault: v.isDefault }, v),
  subnet: (L, s) => { const c = X.util.cidr(s.cidr); const used = L.ec2.instances.filter(i => i.subnet === s.id && i.state !== 'terminated').length + L.ec2.nats.filter(n => n.subnet === s.id).length; return withTags({ AvailabilityZone: s.az, AvailabilityZoneId: (X.AZS.find(z => z[0] === s.az) || [])[1], AvailableIpAddressCount: c.size - 5 - used, CidrBlock: s.cidr, DefaultForAz: !!s.isDefault, MapPublicIpOnLaunch: !!s.mapPublic, State: 'available', SubnetId: s.id, VpcId: s.vpc, OwnerId: ACCT, SubnetArn: `arn:aws:ec2:eu-west-3:${ACCT}:subnet/${s.id}` }, s); },
  rt: (L, r) => withTags({ Associations: (r.main ? [{ Main: true, RouteTableAssociationId: 'rtbassoc-0' + hex('m' + r.id, 16), RouteTableId: r.id, AssociationState: { State: 'associated' } }] : []).concat(r.assoc.map(s => ({ Main: false, RouteTableAssociationId: 'rtbassoc-0' + hex('as' + r.id + s, 16), RouteTableId: r.id, SubnetId: s, AssociationState: { State: 'associated' } }))), PropagatingVgws: [], RouteTableId: r.id, Routes: r.routes.map(x => { const o = { DestinationCidrBlock: /^pl-/.test(x.dest) ? undefined : x.dest, DestinationPrefixListId: /^pl-/.test(x.dest) ? x.dest : undefined, Origin: x.target === 'local' ? 'CreateRouteTable' : 'CreateRoute', State: Q.routeState(L, r, x) }; if (/^nat-/.test(x.target)) o.NatGatewayId = x.target; else o.GatewayId = x.target; return o; }), VpcId: r.vpc, OwnerId: ACCT }, r),
  igw: (L, g) => withTags({ Attachments: g.vpc ? [{ State: 'available', VpcId: g.vpc }] : [], InternetGatewayId: g.id, OwnerId: ACCT }, g),
  nat: (L, n) => withTags({ CreateTime: iso(n.created), NatGatewayAddresses: [{ AllocationId: n.eip, PublicIp: n.pubIp, PrivateIp: n.privIp, IsPrimary: true, Status: 'succeeded' }], NatGatewayId: n.id, State: n.state, SubnetId: n.subnet, VpcId: n.vpc, ConnectivityType: 'public', AvailabilityMode: n.mode === 'regional' ? 'regional' : 'zonal' }, n),
  nacl: (L, n) => { const ent = (r, eg) => { const o = { CidrBlock: r.cidr, Egress: eg, Protocol: r.proto === '-1' ? '-1' : r.proto === 'tcp' ? '6' : r.proto === 'udp' ? '17' : '1', RuleAction: r.action, RuleNumber: r.n }; if (r.proto === 'tcp' || r.proto === 'udp') o.PortRange = { From: r.from, To: r.to }; return o; }; const subs = n.isDefault ? L.ec2.subnets.filter(s => s.vpc === n.vpc && !L.ec2.nacls.some(x => x !== n && x.assoc.includes(s.id))).map(s => s.id) : n.assoc; return withTags({ Associations: subs.map(s => ({ NetworkAclAssociationId: 'aclassoc-0' + hex('na' + n.id + s, 16), NetworkAclId: n.id, SubnetId: s })), Entries: n.out.map(r => ent(r, true)).concat([{ CidrBlock: '0.0.0.0/0', Egress: true, Protocol: '-1', RuleAction: 'deny', RuleNumber: 32767 }]).concat(n.in.map(r => ent(r, false))).concat([{ CidrBlock: '0.0.0.0/0', Egress: false, Protocol: '-1', RuleAction: 'deny', RuleNumber: 32767 }]), IsDefault: n.isDefault, NetworkAclId: n.id, VpcId: n.vpc, OwnerId: ACCT }, n); },
  perm: (rules) => { const out = []; for (const r of rules) { let p = out.find(x => x.IpProtocol === r.proto && x.FromPort === (r.proto === '-1' ? undefined : r.from) && x.ToPort === (r.proto === '-1' ? undefined : r.to)); if (!p) { p = { IpProtocol: r.proto, IpRanges: [], Ipv6Ranges: [], PrefixListIds: [], UserIdGroupPairs: [] }; if (r.proto !== '-1') { p.FromPort = r.from; p.ToPort = r.to; } out.push(p); } if (/^sg-/.test(r.src)) p.UserIdGroupPairs.push({ GroupId: r.src, UserId: ACCT }); else p.IpRanges.push(r.desc ? { CidrIp: r.src, Description: r.desc } : { CidrIp: r.src }); } return out; },
  sg: (L, s) => { const o = { Description: s.desc, GroupName: s.name, IpPermissions: R.perm(s.in), OwnerId: ACCT, GroupId: s.id, IpPermissionsEgress: R.perm(s.out), VpcId: s.vpc, SecurityGroupArn: `arn:aws:ec2:eu-west-3:${ACCT}:security-group/${s.id}` }; const t = Object.entries(s.tags || {}).map(([Key, Value]) => ({ Key, Value })); if (t.length) o.Tags = t; return o; },
  bucket: (L, b) => ({ Name: b.name, CreationDate: iso(b.created), BucketRegion: b.region }),
  alarm: (L, a) => ({ AlarmName: a.name, AlarmArn: `arn:aws:cloudwatch:${a.region}:${ACCT}:alarm:${a.name}`, ActionsEnabled: true, AlarmActions: a.actions, StateValue: a.state, MetricName: a.metric, Namespace: a.ns, Statistic: a.stat, Dimensions: Object.entries(a.dims).map(([Name, Value]) => ({ Name, Value })), Period: a.period, EvaluationPeriods: 1, Threshold: a.threshold, ComparisonOperator: a.cmp }),
};
X.R = R;

// ===================================================================== filtres EC2 (--filters Name=…,Values=…)
function applyFilters(L, list, filters, getters) {
  for (const f of filters) {
    const name = f.Name, vals = arr(f.Values).map(String);
    list = list.filter(o => { let have; if (/^tag:/.test(name)) { const k = name.slice(4); have = k === 'Name' ? o.name : (o.tags || {})[k]; } else { const g = getters[name]; if (!g) throw new X.AwsError('InvalidParameterValue', `The filter '${name}' is invalid`); have = g(o); } return arr(have).some(h => vals.some(v => X.util.wild(v, String(h)))); });
  }
  return list;
}
const FILT = {
  inst: { 'instance-state-name': i => i.state, 'instance-id': i => i.id, 'vpc-id': i => i.vpc, 'subnet-id': i => i.subnet, 'instance-type': i => i.type, 'instance.group-id': i => i.sgs, 'availability-zone': i => i.az, 'ip-address': (i, L) => i.pubIp, 'private-ip-address': i => i.privIp, 'image-id': i => i.ami, 'key-name': i => i.key },
  vpc: { 'vpc-id': v => v.id, 'cidr': v => v.cidr, 'cidr-block-association.cidr-block': v => v.cidr, 'is-default': v => String(v.isDefault), 'state': () => 'available' },
  subnet: { 'vpc-id': s => s.vpc, 'subnet-id': s => s.id, 'availability-zone': s => s.az, 'cidr-block': s => s.cidr, 'map-public-ip-on-launch': s => String(s.mapPublic), 'default-for-az': s => String(!!s.isDefault) },
  rt: { 'vpc-id': r => r.vpc, 'route-table-id': r => r.id, 'association.subnet-id': r => r.assoc, 'association.main': r => String(r.main), 'route.gateway-id': r => r.routes.map(x => x.target) },
  igw: { 'attachment.vpc-id': g => g.vpc, 'internet-gateway-id': g => g.id },
  sg: { 'vpc-id': s => s.vpc, 'group-name': s => s.name, 'group-id': s => s.id, 'ip-permission.from-port': s => s.in.map(r => String(r.from)), 'ip-permission.cidr': s => s.in.map(r => r.src), 'ip-permission.to-port': s => s.in.map(r => String(r.to)) },
  nacl: { 'vpc-id': n => n.vpc, 'network-acl-id': n => n.id, 'association.subnet-id': n => n.assoc, 'default': n => String(n.isDefault) },
  nat: { 'vpc-id': n => n.vpc, 'subnet-id': n => n.subnet, 'state': n => n.state, 'nat-gateway-id': n => n.id },
};

// ===================================================================== commandes AWS
const err = (code, msg) => { throw new X.AwsError(code, msg); };
class Usage extends Error {}
const need = (A, k) => { if (A[k] == null || A[k] === true && !['--ingress', '--egress'].includes(k)) throw new Usage(`the following arguments are required: ${k}`); return A[k]; };
const one = v => Array.isArray(v) ? v[0] : v;
const list = v => v == null ? [] : Array.isArray(v) ? v.flatMap(x => String(x).split(/\s+/)).filter(Boolean) : [v];
const readDoc = (S, v) => { v = one(v); if (v == null) return v; if (/^file:\/\//.test(v)) { const n = v.replace(/^file:\/\/(\.\/)?/, '').replace(/^~\//, ''); const f = S.L.shell.files[n]; if (!f || f.text == null) err('ParamValidation', `Error parsing parameter '${S._param}': Unable to load paramfile file://${n}: [Errno 2] No such file or directory: '${n}'`); return f.text; } return v; };
const filters = A => list(A['--filters']).length ? arr(A['--filters']).map(x => shorthand(x)).flat() : [];
const tagSpecs = A => { const out = {}; for (const ts of arr(A['--tag-specifications'])) { const o = shorthand(ts); for (const s of arr(o)) for (const t of arr(s.Tags)) out[t.Key] = t.Value; } return out; };
const tagsArg = v => { const out = {}; for (const t of arr(v)) { const o = shorthand(t); for (const x of arr(o)) if (x.Key) out[x.Key] = x.Value != null ? x.Value : ''; } return out; };
const region = (S, A) => one(A['--region']) || S.L.region || X.REGION;
const ec2Region = (S, A) => { const r = region(S, A); if (r !== X.REGION) return false; return true; };
const actS = (S, op, a) => X.act(S.L, op, a);
const perm = (S, action, res) => { const L = S.L; if (L.who.type === 'root') return; const r = X.evaluate(L, L.who, action, res || '*'); if (r.decision !== 'allow') { const svc = action.split(':')[0]; throw new X.AwsError(svc === 'ec2' ? 'UnauthorizedOperation' : 'AccessDenied', svc === 'ec2' ? 'You are not authorized to perform this operation. ' + X.denyMsg(L, action, res || '*', r) : X.denyMsg(L, action, res || '*', r)); } };
const resolveUser = (S, A) => { const n = one(A['--user-name']); if (n) return n; if (S.L.who.type === 'user') return S.L.who.name; return null; };
const C = {};
const def = (svc, op, o) => { (C[svc] = C[svc] || {})[op] = o; };
// ---- STS
def('sts', 'get-caller-identity', { api: 'GetCallerIdentity', run: (S) => { const L = S.L; const w = L.who; const u = w.type === 'user' ? Q.user(L, w.name) : null; return { UserId: u ? u.id : ACCT, Account: ACCT, Arn: Q.identityArn(L) }; } });
// ---- IAM
def('iam', 'list-users', { api: 'ListUsers', perm: 'iam:ListUsers', run: S => ({ Users: S.L.iam.users.map(u => R.user(S.L, u)) }) });
def('iam', 'get-user', { api: 'GetUser', p: ['--user-name'], run: (S, A) => { const n = resolveUser(S, A); if (!n) err('ValidationError', 'Must specify userName when calling with non-User credentials'); perm(S, 'iam:GetUser', X.arn.user(n)); const u = Q.user(S.L, n); if (!u) err('NoSuchEntity', `The user with name ${n} cannot be found.`); return { User: R.user(S.L, u) }; } });
def('iam', 'create-user', { api: 'CreateUser', p: ['--user-name', '--tags'], run: (S, A) => { const u = actS(S, 'iam.user.create', { name: one(need(A, '--user-name')), tags: tagsArg(A['--tags']) }); return { User: R.user(S.L, u) }; } });
def('iam', 'delete-user', { api: 'DeleteUser', p: ['--user-name'], run: (S, A) => { actS(S, 'iam.user.delete', { name: one(need(A, '--user-name')) }); return ''; } });
def('iam', 'create-login-profile', { api: 'CreateLoginProfile', p: ['--user-name', '--password', '--password-reset-required', '--no-password-reset-required'], run: (S, A) => { const n = one(need(A, '--user-name')); const pw = one(A['--password']) || ''; if (pw && pw.length < 8) err('PasswordPolicyViolation', 'Password does not conform to the account password policy.'); actS(S, 'iam.user.console', { user: n, on: true, reset: !!A['--password-reset-required'] }); return { LoginProfile: { UserName: n, CreateDate: iso(X.now(S.L)), PasswordResetRequired: !!A['--password-reset-required'] } }; } });
def('iam', 'list-groups', { api: 'ListGroups', perm: 'iam:ListGroups', run: S => ({ Groups: S.L.iam.groups.map(g => R.group(S.L, g)) }) });
def('iam', 'get-group', { api: 'GetGroup', p: ['--group-name'], run: (S, A) => { const n = one(need(A, '--group-name')); perm(S, 'iam:GetGroup', X.arn.group(n)); const g = Q.group(S.L, n); if (!g) err('NoSuchEntity', `The group with name ${n} cannot be found.`); return { Users: S.L.iam.users.filter(u => u.groups.includes(n)).map(u => R.user(S.L, u)), Group: R.group(S.L, g) }; } });
def('iam', 'create-group', { api: 'CreateGroup', p: ['--group-name'], run: (S, A) => ({ Group: R.group(S.L, actS(S, 'iam.group.create', { name: one(need(A, '--group-name')) })) }) });
def('iam', 'add-user-to-group', { api: 'AddUserToGroup', p: ['--user-name', '--group-name'], run: (S, A) => { actS(S, 'iam.user.addGroup', { user: one(need(A, '--user-name')), group: one(need(A, '--group-name')) }); return ''; } });
def('iam', 'remove-user-from-group', { api: 'RemoveUserFromGroup', p: ['--user-name', '--group-name'], run: (S, A) => { actS(S, 'iam.user.removeGroup', { user: one(need(A, '--user-name')), group: one(need(A, '--group-name')) }); return ''; } });
def('iam', 'list-groups-for-user', { api: 'ListGroupsForUser', p: ['--user-name'], run: (S, A) => { const n = one(need(A, '--user-name')); perm(S, 'iam:ListGroupsForUser', X.arn.user(n)); const u = Q.user(S.L, n); if (!u) err('NoSuchEntity', `The user with name ${n} cannot be found.`); return { Groups: Q.userGroups(S.L, u).map(g => R.group(S.L, g)) }; } });
const attached = (L, arns) => ({ AttachedPolicies: arns.map(a => ({ PolicyName: X.policyNameOf(a), PolicyArn: a })) });
def('iam', 'attach-user-policy', { api: 'AttachUserPolicy', p: ['--user-name', '--policy-arn'], run: (S, A) => { actS(S, 'iam.user.attach', { user: one(need(A, '--user-name')), arn: one(need(A, '--policy-arn')) }); return ''; } });
def('iam', 'detach-user-policy', { api: 'DetachUserPolicy', p: ['--user-name', '--policy-arn'], run: (S, A) => { actS(S, 'iam.user.detach', { user: one(need(A, '--user-name')), arn: one(need(A, '--policy-arn')) }); return ''; } });
def('iam', 'attach-group-policy', { api: 'AttachGroupPolicy', p: ['--group-name', '--policy-arn'], run: (S, A) => { actS(S, 'iam.group.attach', { group: one(need(A, '--group-name')), arn: one(need(A, '--policy-arn')) }); return ''; } });
def('iam', 'detach-group-policy', { api: 'DetachGroupPolicy', p: ['--group-name', '--policy-arn'], run: (S, A) => { actS(S, 'iam.group.detach', { group: one(need(A, '--group-name')), arn: one(need(A, '--policy-arn')) }); return ''; } });
def('iam', 'list-attached-user-policies', { api: 'ListAttachedUserPolicies', p: ['--user-name'], run: (S, A) => { const n = one(need(A, '--user-name')); perm(S, 'iam:ListAttachedUserPolicies', X.arn.user(n)); const u = Q.user(S.L, n); if (!u) err('NoSuchEntity', `The user with name ${n} cannot be found.`); return attached(S.L, u.policies); } });
def('iam', 'list-attached-group-policies', { api: 'ListAttachedGroupPolicies', p: ['--group-name'], run: (S, A) => { const n = one(need(A, '--group-name')); perm(S, 'iam:ListAttachedGroupPolicies', X.arn.group(n)); const g = Q.group(S.L, n); if (!g) err('NoSuchEntity', `The group with name ${n} cannot be found.`); return attached(S.L, g.policies); } });
def('iam', 'list-user-policies', { api: 'ListUserPolicies', p: ['--user-name'], run: (S, A) => { const n = one(need(A, '--user-name')); const u = Q.user(S.L, n); if (!u) err('NoSuchEntity', `The user with name ${n} cannot be found.`); return { PolicyNames: Object.keys(u.inline) }; } });
def('iam', 'put-user-policy', { api: 'PutUserPolicy', p: ['--user-name', '--policy-name', '--policy-document'], run: (S, A) => { S._param = '--policy-document'; actS(S, 'iam.user.putInline', { user: one(need(A, '--user-name')), name: one(need(A, '--policy-name')), doc: readDoc(S, need(A, '--policy-document')) }); return ''; } });
def('iam', 'delete-user-policy', { api: 'DeleteUserPolicy', p: ['--user-name', '--policy-name'], run: (S, A) => { actS(S, 'iam.user.deleteInline', { user: one(need(A, '--user-name')), name: one(need(A, '--policy-name')) }); return ''; } });
def('iam', 'create-policy', { api: 'CreatePolicy', p: ['--policy-name', '--policy-document', '--description'], run: (S, A) => { S._param = '--policy-document'; const p = actS(S, 'iam.policy.create', { name: one(need(A, '--policy-name')), doc: readDoc(S, need(A, '--policy-document')), desc: one(A['--description']) }); return { Policy: R.policy(S.L, p) }; } });
def('iam', 'create-policy-version', { api: 'CreatePolicyVersion', p: ['--policy-arn', '--policy-document', '--set-as-default'], run: (S, A) => { S._param = '--policy-document'; actS(S, 'iam.policy.update', { arn: one(need(A, '--policy-arn')), doc: readDoc(S, need(A, '--policy-document')) }); const p = Q.policy(S.L, one(A['--policy-arn'])); return { PolicyVersion: { VersionId: 'v' + p.version, IsDefaultVersion: !!A['--set-as-default'], CreateDate: iso(X.now(S.L)) } }; } });
def('iam', 'list-policies', { api: 'ListPolicies', perm: 'iam:ListPolicies', p: ['--scope', '--only-attached'], run: (S, A) => { const sc = one(A['--scope']) || 'All'; let ps = []; if (sc !== 'AWS') ps = ps.concat(S.L.iam.policies); if (sc !== 'Local') ps = ps.concat(Object.keys(X.MANAGED).map(n => Q.policy(S.L, n))); let out = ps.map(p => R.policy(S.L, p)); if (A['--only-attached']) out = out.filter(p => p.AttachmentCount > 0); return { Policies: out }; } });
def('iam', 'get-policy', { api: 'GetPolicy', p: ['--policy-arn'], run: (S, A) => { const a = one(need(A, '--policy-arn')); perm(S, 'iam:GetPolicy', a); const p = Q.policy(S.L, a); if (!p) err('NoSuchEntity', `Policy ${a} does not exist or is not attachable.`); return { Policy: R.policy(S.L, p) }; } });
def('iam', 'get-policy-version', { api: 'GetPolicyVersion', p: ['--policy-arn', '--version-id'], run: (S, A) => { const a = one(need(A, '--policy-arn')); perm(S, 'iam:GetPolicyVersion', a); const p = Q.policy(S.L, a); if (!p) err('NoSuchEntity', `Policy ${a} was not found.`); return { PolicyVersion: { Document: p.doc, VersionId: one(A['--version-id']) || 'v1', IsDefaultVersion: true, CreateDate: iso(p.created || S.L.t0) } }; } });
def('iam', 'list-access-keys', { api: 'ListAccessKeys', p: ['--user-name'], run: (S, A) => { const n = resolveUser(S, A); if (!n) return { AccessKeyMetadata: S.L.acct.root.keys.map(k => ({ AccessKeyId: k.id, Status: k.status, CreateDate: iso(k.created) })) }; perm(S, 'iam:ListAccessKeys', X.arn.user(n)); const u = Q.user(S.L, n); if (!u) err('NoSuchEntity', `The user with name ${n} cannot be found.`); return { AccessKeyMetadata: u.keys.map(k => ({ UserName: n, AccessKeyId: k.id, Status: k.status, CreateDate: iso(k.created) })) }; } });
def('iam', 'create-access-key', { api: 'CreateAccessKey', p: ['--user-name'], run: (S, A) => { const n = resolveUser(S, A); if (!n) err('LimitExceeded', 'Root access keys must be managed in the console.'); const k = actS(S, 'iam.key.create', { user: n }); return { AccessKey: { UserName: n, AccessKeyId: k.id, Status: 'Active', SecretAccessKey: k.secret || hex('sec' + k.id, 40), CreateDate: iso(k.created) } }; } });
def('iam', 'update-access-key', { api: 'UpdateAccessKey', p: ['--access-key-id', '--status', '--user-name'], run: (S, A) => { const id = one(need(A, '--access-key-id')), st = one(need(A, '--status')); if (!['Active', 'Inactive'].includes(st)) throw new Usage(`argument --status: Invalid choice, valid choices are:\n\nActive                                   | Inactive`); const n = resolveUser(S, A); if (!n) actS(S, 'root.key.status', { id, status: st }); else actS(S, 'iam.key.status', { user: n, id, status: st }); return ''; } });
def('iam', 'delete-access-key', { api: 'DeleteAccessKey', p: ['--access-key-id', '--user-name'], run: (S, A) => { const id = one(need(A, '--access-key-id')); const n = resolveUser(S, A); if (!n) actS(S, 'root.key.delete', { id }); else actS(S, 'iam.key.delete', { user: n, id }); return ''; } });
def('iam', 'list-mfa-devices', { api: 'ListMFADevices', p: ['--user-name'], run: (S, A) => { const n = resolveUser(S, A); const list = n ? (Q.user(S.L, n) || err('NoSuchEntity', `The user with name ${n} cannot be found.`)).mfa : S.L.acct.root.mfa; return { MFADevices: list.map(m => ({ UserName: n || ACCT, SerialNumber: m.serial, EnableDate: iso(m.created) })) }; } });
def('iam', 'get-account-summary', { api: 'GetAccountSummary', perm: 'iam:GetAccountSummary', run: S => { const L = S.L; return { SummaryMap: { Users: L.iam.users.length, UsersQuota: 5000, Groups: L.iam.groups.length, GroupsQuota: 300, Roles: L.iam.roles.length, RolesQuota: 1000, Policies: L.iam.policies.length, PoliciesQuota: 1500, AccountMFAEnabled: L.acct.root.mfa.length ? 1 : 0, AccountAccessKeysPresent: L.acct.root.keys.length ? 1 : 0, AccountSigningCertificatesPresent: 0, MFADevices: L.iam.users.reduce((s, u) => s + u.mfa.length, 0) + L.acct.root.mfa.length, MFADevicesInUse: L.iam.users.reduce((s, u) => s + u.mfa.length, 0) + L.acct.root.mfa.length } }; } });
def('iam', 'list-roles', { api: 'ListRoles', perm: 'iam:ListRoles', run: S => ({ Roles: S.L.iam.roles.map(r => ({ Path: r.path, RoleName: r.name, RoleId: 'AROA' + hex('r' + r.name, 16).toUpperCase(), Arn: `arn:aws:iam::${ACCT}:role${r.path}${r.name}`, CreateDate: iso(r.created), AssumeRolePolicyDocument: r.trust, MaxSessionDuration: 3600 })) }) });
def('iam', 'create-role', { api: 'CreateRole', p: ['--role-name', '--assume-role-policy-document', '--description'], run: (S, A) => { S._param = '--assume-role-policy-document'; const r = actS(S, 'iam.role.create', { name: one(need(A, '--role-name')), trust: readDoc(S, need(A, '--assume-role-policy-document')), desc: one(A['--description']) }); return { Role: { Path: '/', RoleName: r.name, RoleId: 'AROA' + hex('r' + r.name, 16).toUpperCase(), Arn: `arn:aws:iam::${ACCT}:role/${r.name}`, CreateDate: iso(r.created), AssumeRolePolicyDocument: r.trust } }; } });
def('iam', 'attach-role-policy', { api: 'AttachRolePolicy', p: ['--role-name', '--policy-arn'], run: (S, A) => { actS(S, 'iam.role.attach', { role: one(need(A, '--role-name')), arn: one(need(A, '--policy-arn')) }); return ''; } });
def('iam', 'get-account-password-policy', { api: 'GetAccountPasswordPolicy', run: S => { const p = S.L.iam.pwdPolicy; if (!p) err('NoSuchEntity', `The Password Policy with domain name ${ACCT} cannot be found.`); return { PasswordPolicy: { MinimumPasswordLength: p.min, RequireSymbols: p.sym, RequireNumbers: p.num, RequireUppercaseCharacters: p.upper, RequireLowercaseCharacters: p.lower, AllowUsersToChangePassword: p.change, ExpirePasswords: !!p.maxAge, PasswordReusePrevention: p.reuse } }; } });
def('iam', 'update-account-password-policy', { api: 'UpdateAccountPasswordPolicy', p: ['--minimum-password-length', '--require-symbols', '--require-numbers', '--require-uppercase-characters', '--require-lowercase-characters', '--allow-users-to-change-password', '--password-reuse-prevention'], run: (S, A) => { actS(S, 'iam.pwdpolicy', { cfg: { min: +one(A['--minimum-password-length']) || 8, sym: !!A['--require-symbols'], num: !!A['--require-numbers'], upper: !!A['--require-uppercase-characters'], lower: !!A['--require-lowercase-characters'], change: !!A['--allow-users-to-change-password'], reuse: +one(A['--password-reuse-prevention']) || 0 } }); return ''; } });
def('iam', 'simulate-principal-policy', { api: 'SimulatePrincipalPolicy', p: ['--policy-source-arn', '--action-names', '--resource-arns', '--context-entries'], run: (S, A) => {
  perm(S, 'iam:SimulatePrincipalPolicy', '*');
  const src = one(need(A, '--policy-source-arn')); const m = /^arn:aws:iam::(\d+):(user|group|role)\/(.+)$/.exec(src); if (!m || m[1] !== ACCT) err('NoSuchEntity', `PolicySourceArn is invalid: ${src}`);
  const who = m[2] === 'user' ? { type: 'user', name: m[3] } : m[2] === 'role' ? { type: 'role', name: m[3] } : null; if (!who) err('InvalidInput', 'Simulation of group policies: use simulate-custom-policy');
  if (who.type === 'user' && !Q.user(S.L, who.name)) err('NoSuchEntity', `The user with name ${who.name} cannot be found.`);
  const acts = list(need(A, '--action-names')); const ress = list(A['--resource-arns']); if (!ress.length) ress.push('*');
  const ctx = {}; for (const c of arr(A['--context-entries'])) { const o = shorthand(c); for (const x of arr(o)) ctx[x.ContextKeyName] = one(x.ContextKeyValues); }
  const out = []; for (const a of acts) for (const r of ress) { const e = X.evaluate(S.L, who, a, r, ctx); out.push({ EvalActionName: a, EvalResourceName: r, EvalDecision: e.decision === 'allow' ? 'allowed' : e.decision, MatchedStatements: e.matched.filter(x => x.effect === (e.decision === 'allow' ? 'Allow' : 'Deny')).map(x => ({ SourcePolicyId: x.name, SourcePolicyType: x.resourceBased ? 'RESOURCE' : 'IAM Policy' })), MissingContextValues: [] }); }
  X.act(S.L, 'event', { name: 'simulate', who: who.name, actions: acts });
  return { EvaluationResults: out, IsTruncated: false };
} });
// ---- EC2
const ec2List = (S, A, kind, all, F, rep, key, idsArg) => { if (!ec2Region(S, A)) return { [key]: [] }; let l = all; const ids = list(A[idsArg]); if (ids.length) { const miss = ids.find(id => !l.some(o => o.id === id)); if (miss) err(`Invalid${{ inst: 'InstanceID', vpc: 'VpcID', subnet: 'SubnetID', sg: 'Group', rt: 'RouteTableID', igw: 'InternetGatewayID', nacl: 'NetworkAclID', nat: 'NatGatewayID' }[kind]}.NotFound`, kind === 'sg' ? `The security group '${miss}' does not exist` : `The ${({ inst: 'instance', vpc: 'vpc', subnet: 'subnet', rt: 'routeTable', igw: 'internetGateway', nacl: 'networkAcl', nat: 'natGateway' })[kind]} ID '${miss}' does not exist`); l = l.filter(o => ids.includes(o.id)); } l = applyFilters(S.L, l, filters(A), F); return { [key]: l.map(o => rep(S.L, o)) }; };
def('ec2', 'describe-instances', { api: 'DescribeInstances', perm: 'ec2:DescribeInstances', p: ['--instance-ids', '--filters'], run: (S, A) => { const r = ec2List(S, A, 'inst', S.L.ec2.instances, FILT.inst, R.inst, 'I', '--instance-ids'); return { Reservations: r.I.map(i => ({ Groups: [], Instances: [i], OwnerId: ACCT, ReservationId: 'r-0' + hex('res' + i.InstanceId, 16) })) }; } });
def('ec2', 'describe-vpcs', { api: 'DescribeVpcs', perm: 'ec2:DescribeVpcs', p: ['--vpc-ids', '--filters'], run: (S, A) => ec2List(S, A, 'vpc', S.L.ec2.vpcs, FILT.vpc, R.vpc, 'Vpcs', '--vpc-ids') });
def('ec2', 'describe-subnets', { api: 'DescribeSubnets', perm: 'ec2:DescribeSubnets', p: ['--subnet-ids', '--filters'], run: (S, A) => ec2List(S, A, 'subnet', S.L.ec2.subnets, FILT.subnet, R.subnet, 'Subnets', '--subnet-ids') });
def('ec2', 'describe-route-tables', { api: 'DescribeRouteTables', perm: 'ec2:DescribeRouteTables', p: ['--route-table-ids', '--filters'], run: (S, A) => ec2List(S, A, 'rt', S.L.ec2.rts, FILT.rt, R.rt, 'RouteTables', '--route-table-ids') });
def('ec2', 'describe-internet-gateways', { api: 'DescribeInternetGateways', perm: 'ec2:DescribeInternetGateways', p: ['--internet-gateway-ids', '--filters'], run: (S, A) => ec2List(S, A, 'igw', S.L.ec2.igws, FILT.igw, R.igw, 'InternetGateways', '--internet-gateway-ids') });
def('ec2', 'describe-nat-gateways', { api: 'DescribeNatGateways', perm: 'ec2:DescribeNatGateways', p: ['--nat-gateway-ids', '--filter'], run: (S, A) => { const B = Object.assign({}, A, { '--filters': A['--filter'] }); return ec2List(S, B, 'nat', S.L.ec2.nats, FILT.nat, R.nat, 'NatGateways', '--nat-gateway-ids'); } });
def('ec2', 'describe-network-acls', { api: 'DescribeNetworkAcls', perm: 'ec2:DescribeNetworkAcls', p: ['--network-acl-ids', '--filters'], run: (S, A) => ec2List(S, A, 'nacl', S.L.ec2.nacls, FILT.nacl, R.nacl, 'NetworkAcls', '--network-acl-ids') });
def('ec2', 'describe-security-groups', { api: 'DescribeSecurityGroups', perm: 'ec2:DescribeSecurityGroups', p: ['--group-ids', '--group-names', '--filters'], run: (S, A) => { let B = A; const names = list(A['--group-names']); if (names.length) { const s = S.L.ec2.sgs.filter(x => names.includes(x.name) && Q.vpc(S.L, x.vpc).isDefault); if (s.length < names.length) err('InvalidGroup.NotFound', `The security group '${names.find(n => !s.some(x => x.name === n))}' does not exist in default VPC '${S.L.ec2.vpcs.find(v => v.isDefault).id}'`); B = Object.assign({}, A, { '--group-ids': s.map(x => x.id) }); } return ec2List(S, B, 'sg', S.L.ec2.sgs, FILT.sg, R.sg, 'SecurityGroups', '--group-ids'); } });
def('ec2', 'describe-key-pairs', { api: 'DescribeKeyPairs', perm: 'ec2:DescribeKeyPairs', p: ['--key-names'], run: S => ({ KeyPairs: S.L.ec2.keys.map(k => ({ KeyPairId: k.id, KeyFingerprint: k.fp, KeyName: k.name, KeyType: k.type, CreateTime: iso(k.created) })) }) });
def('ec2', 'describe-addresses', { api: 'DescribeAddresses', perm: 'ec2:DescribeAddresses', p: ['--allocation-ids', '--public-ips', '--filters'], run: (S, A) => ({ Addresses: S.L.ec2.eips.filter(e => { const ids = list(A['--allocation-ids']), ips = list(A['--public-ips']); const miss = ids.find(id => !S.L.ec2.eips.some(x => x.alloc === id)); if (miss) err('InvalidAllocationID.NotFound', `The allocation ID '${miss}' does not exist`); if (ids.length && !ids.includes(e.alloc)) return false; if (ips.length && !ips.includes(e.ip)) return false; for (const f of filters(A)) { const v = arr(f.Values).map(String); const g = { 'allocation-id': e.alloc, 'public-ip': e.ip, 'instance-id': e.inst || '', 'domain': 'vpc' }[f.Name]; if (g === undefined) err('InvalidParameterValue', `The filter '${f.Name}' is invalid`); if (!v.includes(g)) return false; } return true; }).map(e => { const o = { PublicIp: e.ip, AllocationId: e.alloc, Domain: 'vpc', PublicIpv4Pool: 'amazon', NetworkBorderGroup: 'eu-west-3' }; if (e.inst) { o.InstanceId = e.inst; o.AssociationId = 'eipassoc-0' + hex('ea' + e.alloc + e.inst, 16); } return o; }) }) });
def('ec2', 'describe-images', { api: 'DescribeImages', perm: 'ec2:DescribeImages', p: ['--owners', '--image-ids', '--filters'], run: (S, A) => { const ow = list(A['--owners']); let l = X.AMIS.filter(a => !ow.length || ow.some(o => o === 'self' ? a.mine : o === 'amazon' ? !a.mine : o === a.owner)); const ids = list(A['--image-ids']); if (ids.length) l = l.filter(a => ids.includes(a.id)); for (const f of filters(A)) if (f.Name === 'name') l = l.filter(a => arr(f.Values).some(v => X.util.wild(v, a.name))); return { Images: l.map(a => ({ ImageId: a.id, Name: a.name, Description: a.desc, OwnerId: a.mine ? ACCT : '137112412989', Architecture: a.arch, State: 'available', Public: !a.mine, RootDeviceType: 'ebs', VirtualizationType: 'hvm', PlatformDetails: a.os === 'Windows' ? 'Windows' : 'Linux/UNIX' })) }; } });
def('ec2', 'describe-availability-zones', { api: 'DescribeAvailabilityZones', perm: 'ec2:DescribeAvailabilityZones', run: (S, A) => ({ AvailabilityZones: region(S, A) === X.REGION ? X.AZS.map(([n, id]) => ({ State: 'available', OptInStatus: 'opt-in-not-required', Messages: [], RegionName: 'eu-west-3', ZoneName: n, ZoneId: id, GroupName: 'eu-west-3', NetworkBorderGroup: 'eu-west-3', ZoneType: 'availability-zone' })) : [] }) });
def('ec2', 'describe-regions', { api: 'DescribeRegions', perm: 'ec2:DescribeRegions', run: () => ({ Regions: X.REGIONS.map(([r]) => ({ Endpoint: `ec2.${r}.amazonaws.com`, RegionName: r, OptInStatus: 'opt-in-not-required' })) }) });
const ec2Write = (S, A) => { if (!ec2Region(S, A)) err('InvalidParameterValue', `[Simulation] Ce laboratoire ne modélise EC2/VPC que dans eu-west-3 (Paris). Région demandée : ${region(S, A)}.`); };
def('ec2', 'create-vpc', { api: 'CreateVpc', p: ['--cidr-block', '--tag-specifications', '--instance-tenancy'], run: (S, A) => { ec2Write(S, A); const t = tagSpecs(A); const v = actS(S, 'ec2.vpc.create', { cidr: one(need(A, '--cidr-block')), name: t.Name || '' }); return { Vpc: Object.assign(R.vpc(S.L, v), { State: 'pending' }) }; } });
def('ec2', 'create-subnet', { api: 'CreateSubnet', p: ['--vpc-id', '--cidr-block', '--availability-zone', '--tag-specifications'], run: (S, A) => { ec2Write(S, A); const t = tagSpecs(A); const s = actS(S, 'ec2.subnet.create', { vpc: one(need(A, '--vpc-id')), cidr: one(need(A, '--cidr-block')), az: one(A['--availability-zone']), name: t.Name || '' }); return { Subnet: R.subnet(S.L, s) }; } });
def('ec2', 'modify-subnet-attribute', { api: 'ModifySubnetAttribute', p: ['--subnet-id', '--map-public-ip-on-launch', '--no-map-public-ip-on-launch'], run: (S, A) => { ec2Write(S, A); if (!A['--map-public-ip-on-launch'] && !A['--no-map-public-ip-on-launch']) err('InvalidParameterCombination', 'No attributes specified.'); actS(S, 'ec2.subnet.modify', { id: one(need(A, '--subnet-id')), mapPublic: !!A['--map-public-ip-on-launch'] }); return ''; } });
def('ec2', 'create-internet-gateway', { api: 'CreateInternetGateway', p: ['--tag-specifications'], run: (S, A) => { ec2Write(S, A); const t = tagSpecs(A); return { InternetGateway: R.igw(S.L, actS(S, 'ec2.igw.create', { name: t.Name || '' })) }; } });
def('ec2', 'attach-internet-gateway', { api: 'AttachInternetGateway', p: ['--internet-gateway-id', '--vpc-id'], run: (S, A) => { ec2Write(S, A); actS(S, 'ec2.igw.attach', { id: one(need(A, '--internet-gateway-id')), vpc: one(need(A, '--vpc-id')) }); return ''; } });
def('ec2', 'detach-internet-gateway', { api: 'DetachInternetGateway', p: ['--internet-gateway-id', '--vpc-id'], run: (S, A) => { ec2Write(S, A); actS(S, 'ec2.igw.detach', { id: one(need(A, '--internet-gateway-id')), vpc: one(need(A, '--vpc-id')) }); return ''; } });
def('ec2', 'create-route-table', { api: 'CreateRouteTable', p: ['--vpc-id', '--tag-specifications'], run: (S, A) => { ec2Write(S, A); const t = tagSpecs(A); return { RouteTable: R.rt(S.L, actS(S, 'ec2.rt.create', { vpc: one(need(A, '--vpc-id')), name: t.Name || '' })) }; } });
const routeTarget = A => one(A['--gateway-id']) || one(A['--nat-gateway-id']) || (() => { throw new X.AwsError('InvalidParameterCombination', 'The request must contain exactly one of gatewayId, natGatewayId, networkInterfaceId, vpcPeeringConnectionId, transitGatewayId, vpcEndpointId or instanceId'); })();
def('ec2', 'create-route', { api: 'CreateRoute', p: ['--route-table-id', '--destination-cidr-block', '--gateway-id', '--nat-gateway-id'], run: (S, A) => { ec2Write(S, A); actS(S, 'ec2.route.create', { rt: one(need(A, '--route-table-id')), dest: one(need(A, '--destination-cidr-block')), target: routeTarget(A) }); return { Return: true }; } });
def('ec2', 'replace-route', { api: 'ReplaceRoute', p: ['--route-table-id', '--destination-cidr-block', '--gateway-id', '--nat-gateway-id'], run: (S, A) => { ec2Write(S, A); actS(S, 'ec2.route.create', { rt: one(need(A, '--route-table-id')), dest: one(need(A, '--destination-cidr-block')), target: routeTarget(A), replace: true }); return ''; } });
def('ec2', 'delete-route', { api: 'DeleteRoute', p: ['--route-table-id', '--destination-cidr-block'], run: (S, A) => { ec2Write(S, A); actS(S, 'ec2.route.delete', { rt: one(need(A, '--route-table-id')), dest: one(need(A, '--destination-cidr-block')) }); return ''; } });
def('ec2', 'associate-route-table', { api: 'AssociateRouteTable', p: ['--route-table-id', '--subnet-id'], run: (S, A) => { ec2Write(S, A); const id = actS(S, 'ec2.rt.assocOne', { id: one(need(A, '--route-table-id')), subnet: one(need(A, '--subnet-id')) }); return { AssociationId: id, AssociationState: { State: 'associated' } }; } });
def('ec2', 'create-security-group', { api: 'CreateSecurityGroup', p: ['--group-name', '--description', '--vpc-id', '--tag-specifications'], run: (S, A) => { ec2Write(S, A); const t = tagSpecs(A); const sg = actS(S, 'ec2.sg.create', { name: one(need(A, '--group-name')), desc: one(need(A, '--description')), vpc: one(A['--vpc-id']), tags: t }); return { GroupId: sg.id, SecurityGroupArn: `arn:aws:ec2:eu-west-3:${ACCT}:security-group/${sg.id}` }; } });
const ipPerms = (A) => {
  if (A['--ip-permissions']) { const out = []; for (const raw of arr(A['--ip-permissions'])) for (const p of arr(shorthand(raw))) { const base = { proto: p.IpProtocol, from: p.FromPort, to: p.ToPort }; for (const r of arr(p.IpRanges)) out.push(Object.assign({ src: r.CidrIp, desc: r.Description || '' }, base)); for (const g of arr(p.UserIdGroupPairs)) out.push(Object.assign({ src: g.GroupId, desc: g.Description || '' }, base)); } if (!out.length) err('MissingParameter', 'The request must contain the parameter ipPermissions'); return out; }
  const proto = one(A['--protocol']); if (!proto) throw new Usage('the following arguments are required: --protocol (ou --ip-permissions)');
  const port = one(A['--port']); let from = -1, to = -1; if (port != null && port !== true) { const m = /^(-?\d+)(?:-(\d+))?$/.exec(port); if (!m) err('InvalidParameterValue', `Invalid value for portRange. Must specify both from and to ports with TCP/UDP.`); from = +m[1]; to = m[2] ? +m[2] : from; } else if (!['all', '-1', 'icmp'].includes(proto)) err('InvalidParameterValue', 'Invalid value for portRange. Must specify both from and to ports with TCP/UDP.');
  const src = one(A['--cidr']) || one(A['--source-group']); if (!src) err('MissingParameter', 'The request must contain the parameter cidr or source-group');
  return [{ proto, from, to, src }];
};
const grp = A => one(A['--group-id']) || (A['--group-name'] ? 'name:' + one(A['--group-name']) : null);
const sgId = (S, A) => { const g = grp(A); if (!g) throw new Usage('the following arguments are required: --group-id'); if (g.startsWith('name:')) { const s = Q.sgByName(S.L, g.slice(5), S.L.ec2.vpcs.find(v => v.isDefault).id); if (!s) err('InvalidGroup.NotFound', `The security group '${g.slice(5)}' does not exist in default VPC '${S.L.ec2.vpcs.find(v => v.isDefault).id}'`); return s.id; } return g; };
def('ec2', 'authorize-security-group-ingress', { api: 'AuthorizeSecurityGroupIngress', p: ['--group-id', '--group-name', '--protocol', '--port', '--cidr', '--source-group', '--ip-permissions'], run: (S, A) => { ec2Write(S, A); const id = sgId(S, A); const rules = actS(S, 'ec2.sg.ingress.add', { id, rules: ipPerms(A) }); return { Return: true, SecurityGroupRules: rules.map(r => ({ SecurityGroupRuleId: r.id, GroupId: id, GroupOwnerId: ACCT, IsEgress: false, IpProtocol: r.proto, FromPort: r.from, ToPort: r.to, CidrIpv4: /^sg-/.test(r.src) ? undefined : r.src, ReferencedGroupInfo: /^sg-/.test(r.src) ? { GroupId: r.src, UserId: ACCT } : undefined, SecurityGroupRuleArn: `arn:aws:ec2:eu-west-3:${ACCT}:security-group-rule/${r.id}` })) }; } });
def('ec2', 'revoke-security-group-ingress', { api: 'RevokeSecurityGroupIngress', p: ['--group-id', '--group-name', '--protocol', '--port', '--cidr', '--source-group', '--ip-permissions'], run: (S, A) => { ec2Write(S, A); actS(S, 'ec2.sg.ingress.revoke', { id: sgId(S, A), rules: ipPerms(A) }); return { Return: true }; } });
def('ec2', 'authorize-security-group-egress', { api: 'AuthorizeSecurityGroupEgress', p: ['--group-id', '--ip-permissions'], run: (S, A) => { ec2Write(S, A); actS(S, 'ec2.sg.ingress.add', { id: one(need(A, '--group-id')), dir: 'out', rules: ipPerms(A) }); return { Return: true }; } });
def('ec2', 'revoke-security-group-egress', { api: 'RevokeSecurityGroupEgress', p: ['--group-id', '--ip-permissions'], run: (S, A) => { ec2Write(S, A); actS(S, 'ec2.sg.ingress.revoke', { id: one(need(A, '--group-id')), dir: 'out', rules: ipPerms(A) }); return { Return: true }; } });
def('ec2', 'delete-security-group', { api: 'DeleteSecurityGroup', p: ['--group-id'], run: (S, A) => { ec2Write(S, A); actS(S, 'ec2.sg.delete', { id: sgId(S, A) }); return { Return: true, GroupId: one(A['--group-id']) }; } });
def('ec2', 'modify-instance-attribute', { api: 'ModifyInstanceAttribute', p: ['--instance-id', '--groups'], run: (S, A) => { ec2Write(S, A); actS(S, 'ec2.inst.sgs', { id: one(need(A, '--instance-id')), sgs: list(need(A, '--groups')) }); return ''; } });
def('ec2', 'run-instances', { api: 'RunInstances', p: ['--block-device-mappings', '--metadata-options', '--image-id', '--instance-type', '--count', '--subnet-id', '--security-group-ids', '--key-name', '--associate-public-ip-address', '--no-associate-public-ip-address', '--tag-specifications', '--user-data', '--iam-instance-profile', '--dry-run'], run: (S, A) => {
  ec2Write(S, A);
  if (A['--dry-run']) { perm(S, 'ec2:RunInstances', '*'); err('DryRunOperation', 'Request would have succeeded, but DryRun flag is set.'); }
  const t = tagSpecs(A); const prof = one(A['--iam-instance-profile']);
  const insts = actS(S, 'ec2.run', { ami: one(need(A, '--image-id')), type: one(A['--instance-type']) || 'm1.small', count: one(A['--count']) || 1, subnet: one(A['--subnet-id']), sgs: list(A['--security-group-ids']), key: one(A['--key-name']), publicIp: A['--associate-public-ip-address'] ? true : A['--no-associate-public-ip-address'] ? false : undefined, name: t.Name || '', tags: t, disk: +((/VolumeSize=(\d+)/.exec(String(one(A['--block-device-mappings']) || '')) || [])[1]) || undefined, userData: one(A['--user-data']) || '', role: prof ? (shorthand(prof).Name || prof) : null });
  return { Groups: [], Instances: insts.map(i => Object.assign(R.inst(S.L, i), { State: { Code: 0, Name: 'pending' }, PublicIpAddress: undefined })), OwnerId: ACCT, ReservationId: 'r-0' + hex('res' + insts[0].id, 16) };
} });
const stateCmd = (api, to) => ({ api, p: ['--instance-ids'], run: (S, A) => { ec2Write(S, A); const ids = list(need(A, '--instance-ids')); const prev = ids.map(id => (Q.inst(S.L, id) || {}).state); actS(S, 'ec2.inst.state', { ids, to }); const key = { stop: 'StoppingInstances', start: 'StartingInstances', terminate: 'TerminatingInstances' }[to]; const code = { running: 16, stopped: 80, terminated: 48, pending: 0, stopping: 64, 'shutting-down': 32 }; const cur = { stop: 'stopping', start: 'pending', terminate: 'shutting-down' }[to]; return { [key]: ids.map((id, k) => ({ CurrentState: { Code: code[cur], Name: cur }, InstanceId: id, PreviousState: { Code: code[prev[k]], Name: prev[k] } })) }; } });
def('ec2', 'stop-instances', stateCmd('StopInstances', 'stop')); def('ec2', 'start-instances', stateCmd('StartInstances', 'start')); def('ec2', 'terminate-instances', stateCmd('TerminateInstances', 'terminate'));
def('ec2', 'create-tags', { api: 'CreateTags', p: ['--resources', '--tags'], run: (S, A) => { ec2Write(S, A); actS(S, 'ec2.tags', { ids: list(need(A, '--resources')), tags: tagsArg(need(A, '--tags')) }); return ''; } });
def('ec2', 'create-key-pair', { api: 'CreateKeyPair', p: ['--key-name', '--key-type', '--key-format'], run: (S, A) => { ec2Write(S, A); const k = actS(S, 'ec2.key.create', { name: one(need(A, '--key-name')), type: one(A['--key-type']) || 'rsa' }); return { KeyFingerprint: k.fp, KeyMaterial: (k.type === 'ed25519' ? '-----BEGIN OPENSSH PRIVATE KEY-----\n' : '-----BEGIN RSA PRIVATE KEY-----\n') + hex('km' + k.name, 64) + '\n' + hex('km2' + k.name, 64) + '\n…(clé simulée)…\n' + (k.type === 'ed25519' ? '-----END OPENSSH PRIVATE KEY-----' : '-----END RSA PRIVATE KEY-----'), KeyName: k.name, KeyPairId: k.id }; } });
def('ec2', 'allocate-address', { api: 'AllocateAddress', p: ['--domain'], run: (S, A) => { ec2Write(S, A); const e = actS(S, 'ec2.eip.alloc', {}); return { PublicIp: e.ip, AllocationId: e.alloc, PublicIpv4Pool: 'amazon', NetworkBorderGroup: 'eu-west-3', Domain: 'vpc' }; } });
def('ec2', 'associate-address', { api: 'AssociateAddress', p: ['--instance-id', '--allocation-id'], run: (S, A) => { ec2Write(S, A); return { AssociationId: actS(S, 'ec2.eip.assoc', { alloc: one(need(A, '--allocation-id')), inst: one(need(A, '--instance-id')) }) }; } });
def('ec2', 'release-address', { api: 'ReleaseAddress', p: ['--allocation-id'], run: (S, A) => { ec2Write(S, A); actS(S, 'ec2.eip.release', { alloc: one(need(A, '--allocation-id')) }); return ''; } });
def('ec2', 'delete-nat-gateway', { api: 'DeleteNatGateway', p: ['--nat-gateway-id'], run: (S, A) => { ec2Write(S, A); const id = one(need(A, '--nat-gateway-id')); actS(S, 'ec2.nat.delete', { id }); return { NatGatewayId: id }; } });
const naclEntry = (S, A, replace) => { ec2Write(S, A); const pr = A['--port-range'] ? shorthand(one(A['--port-range'])) : {}; const dir = A['--egress'] ? 'out' : 'in'; actS(S, 'ec2.nacl.entry', { id: one(need(A, '--network-acl-id')), dir, n: +one(need(A, '--rule-number')), proto: one(need(A, '--protocol')), from: pr.From != null ? +pr.From : undefined, to: pr.To != null ? +pr.To : undefined, cidr: one(need(A, '--cidr-block')), action: one(need(A, '--rule-action')), replace }); return ''; };
const naclP = ['--network-acl-id', '--rule-number', '--protocol', '--port-range', '--cidr-block', '--rule-action', '--ingress', '--egress'];
def('ec2', 'create-network-acl-entry', { api: 'CreateNetworkAclEntry', p: naclP, run: (S, A) => naclEntry(S, A, false) });
def('ec2', 'replace-network-acl-entry', { api: 'ReplaceNetworkAclEntry', p: naclP, run: (S, A) => naclEntry(S, A, true) });
def('ec2', 'delete-network-acl-entry', { api: 'DeleteNetworkAclEntry', p: ['--network-acl-id', '--rule-number', '--ingress', '--egress'], run: (S, A) => { ec2Write(S, A); actS(S, 'ec2.nacl.entry.delete', { id: one(need(A, '--network-acl-id')), dir: A['--egress'] ? 'out' : 'in', n: +one(need(A, '--rule-number')) }); return ''; } });
def('ec2', 'modify-vpc-attribute', { api: 'ModifyVpcAttribute', p: ['--vpc-id', '--enable-dns-hostnames', '--no-enable-dns-hostnames', '--enable-dns-support', '--no-enable-dns-support'], run: (S, A) => { ec2Write(S, A); const id = one(need(A, '--vpc-id')); const v = x => x === true ? true : bool((shorthand(String(x)) || {}).Value != null ? shorthand(String(x)).Value : x); if (A['--enable-dns-hostnames'] != null || A['--no-enable-dns-hostnames']) { if (A['--enable-dns-support'] != null || A['--no-enable-dns-support']) err('InvalidParameterCombination', 'Fields for multiple attribute types specified: enableDnsHostnames, enableDnsSupport'); actS(S, 'ec2.vpc.dns', { id, hostnames: A['--no-enable-dns-hostnames'] ? false : v(A['--enable-dns-hostnames']) }); return ''; } if (A['--enable-dns-support'] != null || A['--no-enable-dns-support']) { if (!Q.vpc(S.L, id)) err('InvalidVpcID.NotFound', `The vpc ID '${id}' does not exist`); return ''; } throw new Usage('one of the arguments --enable-dns-hostnames --enable-dns-support is required'); } });
def('ec2', 'describe-vpc-attribute', { api: 'DescribeVpcAttribute', p: ['--vpc-id', '--attribute'], run: (S, A) => { const id = one(need(A, '--vpc-id')); const at = one(need(A, '--attribute')); const v = Q.vpc(S.L, id) || err('InvalidVpcID.NotFound', `The vpc ID '${id}' does not exist`); if (at === 'enableDnsHostnames') return { VpcId: id, EnableDnsHostnames: { Value: !!v.dnsHostnames } }; if (at === 'enableDnsSupport') return { VpcId: id, EnableDnsSupport: { Value: v.dnsSupport !== false } }; err('InvalidParameterValue', `Value (${at}) for parameter attribute is invalid. Unknown attribute.`); } });
def('ec2', 'describe-instance-status', { api: 'DescribeInstanceStatus', perm: 'ec2:DescribeInstanceStatus', p: ['--instance-ids', '--include-all-instances'], run: (S, A) => { const ids = list(A['--instance-ids']); for (const id of ids) if (!Q.inst(S.L, id)) err('InvalidInstanceID.NotFound', `The instance ID '${id}' does not exist`); const ok = { Status: 'ok', Details: [{ Name: 'reachability', Status: 'passed' }] }; return { InstanceStatuses: S.L.ec2.instances.filter(i => (!ids.length || ids.includes(i.id)) && (A['--include-all-instances'] || i.state === 'running')).map(i => ({ AvailabilityZone: i.az, InstanceId: i.id, InstanceState: { Code: i.state === 'running' ? 16 : 80, Name: i.state }, InstanceStatus: i.state === 'running' ? ok : { Status: 'not-applicable' }, SystemStatus: i.state === 'running' ? ok : { Status: 'not-applicable' } })) }; } });
// aws ec2 wait <waiter> : l'état du simulateur est immédiat, le waiter vérifie seulement la condition (comme le vrai, qui échoue au bout de 40 essais)
const WAITERS = { 'instance-running': ['--instance-ids', id => (Q.inst(_L, id) || {}).state === 'running', 'InstanceRunning'], 'instance-stopped': ['--instance-ids', id => (Q.inst(_L, id) || {}).state === 'stopped', 'InstanceStopped'], 'instance-terminated': ['--instance-ids', id => (Q.inst(_L, id) || {}).state === 'terminated', 'InstanceTerminated'], 'instance-status-ok': ['--instance-ids', id => (Q.inst(_L, id) || {}).state === 'running', 'InstanceStatusOk'], 'vpc-available': ['--vpc-ids', id => !!Q.vpc(_L, id), 'VpcAvailable'], 'subnet-available': ['--subnet-ids', id => !!Q.subnet(_L, id), 'SubnetAvailable'], 'nat-gateway-deleted': ['--nat-gateway-ids', id => !_L.ec2.nats.some(n => n.id === id), 'NatGatewayDeleted'] };
let _L = null;
def('ec2', 'wait', { api: 'Wait', pos: true, p: ['--instance-ids', '--vpc-ids', '--subnet-ids', '--nat-gateway-ids', '--filters'], run: (S, A) => { const w = (A._pos || [])[0]; const W = WAITERS[w]; if (!w) throw new Usage('the following arguments are required: wait_name'); if (!W) throw new Usage(`argument wait_name: Invalid choice, valid choices are:\n\n${Object.keys(WAITERS).join(' | ')}`); _L = S.L; const ids = list(A[W[0]]); const ok = ids.length ? ids.every(W[1]) : true; _L = null; if (!ok) return { waitErr: `\nWaiter ${W[2]} failed: Max attempts exceeded. Previously accepted state: Expected at least one Reservation` }; return ''; } });
// ---- S3 (commandes de haut niveau)
const s3url = u => { const m = /^s3:\/\/([^/]+)\/?(.*)$/.exec(u || ''); return m ? { b: m[1], k: m[2] } : null; };
const size = (n, h) => !h ? String(n) : n >= 1073741824 ? (n / 1073741824).toFixed(1) + ' GiB' : n >= 1048576 ? (n / 1048576).toFixed(1) + ' MiB' : n >= 1024 ? (n / 1024).toFixed(1) + ' KiB' : n + ' Bytes';
const dt = t => { const d = new Date(t); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
const s3High = {
  ls: (S, pos, A) => {
    const L = S.L; const u = pos[0];
    if (!u) { perm(S, 's3:ListAllMyBuckets', '*'); return L.s3.buckets.map(b => `${dt(b.created)} ${b.name}`).join('\n'); }
    const p = s3url(u); if (!p) throw new X.AwsError('ParamValidation', `Invalid argument type`); perm(S, 's3:ListBucket', X.arn.s3(p.b));
    const b = Q.bucket(L, p.b); if (!b) return { s3err: `An error occurred (NoSuchBucket) when calling the ListObjectsV2 operation: The specified bucket does not exist` };
    const H = !!A['--human-readable'];
    if (A['--recursive']) { const l = b.objects.filter(o => o.key.startsWith(p.k)); let out = l.map(o => `${dt(o.mod)} ${size(o.size, H).padStart(10)} ${o.key}`).join('\n'); if (A['--summarize']) out += `\n\nTotal Objects: ${l.length}\n   Total Size: ${size(l.reduce((s, o) => s + o.size, 0), H)}`; return out; }
    const pre = p.k && !p.k.endsWith('/') ? p.k : p.k; const dirs = new Set(), files = [];
    for (const o of b.objects) { if (!o.key.startsWith(pre)) continue; const rest = o.key.slice(pre.length); const i = rest.indexOf('/'); if (i >= 0) dirs.add(rest.slice(0, i + 1)); else files.push(o); }
    return [...dirs].map(d => `                           PRE ${d}`).concat(files.map(o => `${dt(o.mod)} ${size(o.size, H).padStart(10)} ${o.key.slice(pre.length)}`)).join('\n');
  },
  mb: (S, pos, A) => { const p = s3url(pos[0]); if (!p) throw new Usage('the following arguments are required: path'); try { actS(S, 's3.bucket.create', { name: p.b, region: region(S, A) }); return `make_bucket: ${p.b}`; } catch (e) { if (e instanceof X.AwsError) return { s3err: `make_bucket failed: s3://${p.b} An error occurred (${e.code}) when calling the CreateBucket operation: ${e.message}` }; throw e; } },
  cp: (S, pos, A) => {
    const [a, b] = pos; if (!a || !b) throw new Usage('the following arguments are required: paths');
    const sa = s3url(a), sb = s3url(b); const L = S.L;
    if (!sa && sb) { const name = a.replace(/^\.\//, '').replace(/^~\//, ''); const f = L.shell.files[name]; if (!f) return { s3err: `The user-provided path ${a} does not exist.` }; const key = !sb.k || sb.k.endsWith('/') ? sb.k + name.split('/').pop() : sb.k; try { actS(S, 's3.obj.put', { bucket: sb.b, key, size: f.size || (f.text || '').length }); } catch (e) { if (e instanceof X.AwsError) return { s3err: `upload failed: ${a} to s3://${sb.b}/${key} An error occurred (${e.code}) when calling the PutObject operation: ${e.message}` }; throw e; } return `upload: ${a.startsWith('./') ? a : './' + name} to s3://${sb.b}/${key}`; }
    if (sa && !sb) { try { perm(S, 's3:GetObject', X.arn.s3(sa.b, sa.k)); } catch (e) { return { s3err: `download failed: s3://${sa.b}/${sa.k} to ${b} An error occurred (403) when calling the HeadObject operation: Forbidden` }; } const bk = Q.bucket(L, sa.b); const o = bk && bk.objects.find(x => x.key === sa.k); if (!o) return { s3err: `fatal error: An error occurred (404) when calling the HeadObject operation: Key "${sa.k}" does not exist` }; const name = b === '.' || b === './' ? sa.k.split('/').pop() : b.replace(/^\.\//, ''); L.shell.files[name] = { size: o.size, text: null, user: true }; return `download: s3://${sa.b}/${sa.k} to ./${name}`; }
    if (sa && sb) { const bk = Q.bucket(L, sa.b); const o = bk && bk.objects.find(x => x.key === sa.k); if (!o) return { s3err: `fatal error: An error occurred (404) when calling the HeadObject operation: Key "${sa.k}" does not exist` }; actS(S, 's3.obj.put', { bucket: sb.b, key: sb.k || sa.k, size: o.size }); return `copy: s3://${sa.b}/${sa.k} to s3://${sb.b}/${sb.k || sa.k}`; }
    return { s3err: 'Error: Invalid argument type' };
  },
  rm: (S, pos) => { const p = s3url(pos[0]); if (!p || !p.k) throw new Usage('the following arguments are required: paths'); try { actS(S, 's3.obj.delete', { bucket: p.b, key: p.k }); } catch (e) { if (e instanceof X.AwsError) return { s3err: `delete failed: s3://${p.b}/${p.k} An error occurred (${e.code}) when calling the DeleteObject operation: ${e.message}` }; throw e; } return `delete: s3://${p.b}/${p.k}`; },
  rb: (S, pos) => { const p = s3url(pos[0]); try { actS(S, 's3.bucket.delete', { name: p.b }); } catch (e) { if (e instanceof X.AwsError) return { s3err: `remove_bucket failed: s3://${p.b} An error occurred (${e.code}) when calling the DeleteBucket operation: ${e.message}` }; throw e; } return `remove_bucket: ${p.b}`; },
};
// ---- S3 API
const bucketArg = (S, A) => one(need(A, '--bucket'));
const bpaCfg = v => { const o = typeof v === 'string' ? shorthand(v) : v; const r = {}; for (const k of ['BlockPublicAcls', 'IgnorePublicAcls', 'BlockPublicPolicy', 'RestrictPublicBuckets']) if (o[k] != null) r[k] = bool(o[k]); return r; };
def('s3api', 'list-buckets', { api: 'ListBuckets', perm: 's3:ListAllMyBuckets', run: S => ({ Buckets: S.L.s3.buckets.map(b => R.bucket(S.L, b)), Owner: { ID: hex('canon' + ACCT, 64) } }) });
def('s3api', 'create-bucket', { api: 'CreateBucket', p: ['--bucket', '--create-bucket-configuration', '--region'], run: (S, A) => { const n = bucketArg(S, A); const r = region(S, A); const cfg = A['--create-bucket-configuration'] ? shorthand(one(A['--create-bucket-configuration'])) : null; const lc = cfg && cfg.LocationConstraint; if (r !== 'us-east-1' && !lc) err('IllegalLocationConstraintException', 'The unspecified location constraint is incompatible for the region specific endpoint this request was sent to.'); if (lc && lc !== r) err('IllegalLocationConstraintException', `The ${lc} location constraint is incompatible for the region specific endpoint this request was sent to.`); actS(S, 's3.bucket.create', { name: n, region: lc || r }); return { Location: r === 'us-east-1' ? '/' + n : `http://${n}.s3.amazonaws.com/` }; } });
def('s3api', 'put-public-access-block', { api: 'PutPublicAccessBlock', p: ['--bucket', '--public-access-block-configuration'], run: (S, A) => { actS(S, 's3.bpa', { bucket: bucketArg(S, A), cfg: bpaCfg(one(need(A, '--public-access-block-configuration'))) }); return ''; } });
def('s3api', 'get-public-access-block', { api: 'GetPublicAccessBlock', p: ['--bucket'], run: (S, A) => { const n = bucketArg(S, A); perm(S, 's3:GetBucketPublicAccessBlock', X.arn.s3(n)); const b = Q.bucket(S.L, n) || err('NoSuchBucket', 'The specified bucket does not exist'); return { PublicAccessBlockConfiguration: clone(b.bpa) }; } });
def('s3api', 'put-bucket-versioning', { api: 'PutBucketVersioning', p: ['--bucket', '--versioning-configuration'], run: (S, A) => { const c = shorthand(one(need(A, '--versioning-configuration'))); actS(S, 's3.versioning', { bucket: bucketArg(S, A), status: c.Status }); return ''; } });
def('s3api', 'get-bucket-versioning', { api: 'GetBucketVersioning', p: ['--bucket'], run: (S, A) => { const n = bucketArg(S, A); perm(S, 's3:GetBucketVersioning', X.arn.s3(n)); const b = Q.bucket(S.L, n) || err('NoSuchBucket', 'The specified bucket does not exist'); return b.versioning === 'Disabled' ? '' : { Status: b.versioning }; } });
def('s3api', 'put-bucket-encryption', { api: 'PutBucketEncryption', p: ['--bucket', '--server-side-encryption-configuration'], run: (S, A) => { let c = one(need(A, '--server-side-encryption-configuration')); c = typeof c === 'string' ? shorthand(c) : c; const rule = arr(c.Rules)[0] || {}; const d = rule.ApplyServerSideEncryptionByDefault || {}; actS(S, 's3.enc', { bucket: bucketArg(S, A), type: d.SSEAlgorithm, key: d.KMSMasterKeyID, bucketKey: bool(rule.BucketKeyEnabled) }); return ''; } });
def('s3api', 'get-bucket-encryption', { api: 'GetBucketEncryption', p: ['--bucket'], run: (S, A) => { const n = bucketArg(S, A); perm(S, 's3:GetEncryptionConfiguration', X.arn.s3(n)); const b = Q.bucket(S.L, n) || err('NoSuchBucket', 'The specified bucket does not exist'); const d = { SSEAlgorithm: b.enc.type }; if (b.enc.key) d.KMSMasterKeyID = b.enc.key; return { ServerSideEncryptionConfiguration: { Rules: [{ ApplyServerSideEncryptionByDefault: d, BucketKeyEnabled: !!b.enc.bucketKey }] } }; } });
def('s3api', 'put-bucket-policy', { api: 'PutBucketPolicy', p: ['--bucket', '--policy'], run: (S, A) => { S._param = '--policy'; actS(S, 's3.policy.put', { bucket: bucketArg(S, A), doc: readDoc(S, need(A, '--policy')) }); return ''; } });
def('s3api', 'get-bucket-policy', { api: 'GetBucketPolicy', p: ['--bucket'], run: (S, A) => { const n = bucketArg(S, A); perm(S, 's3:GetBucketPolicy', X.arn.s3(n)); const b = Q.bucket(S.L, n) || err('NoSuchBucket', 'The specified bucket does not exist'); if (!b.policy) err('NoSuchBucketPolicy', 'The bucket policy does not exist'); return { Policy: JSON.stringify(JSON.parse(b.policy)) }; } });
def('s3api', 'delete-bucket-policy', { api: 'DeleteBucketPolicy', p: ['--bucket'], run: (S, A) => { actS(S, 's3.policy.delete', { bucket: bucketArg(S, A) }); return ''; } });
def('s3api', 'get-bucket-policy-status', { api: 'GetBucketPolicyStatus', p: ['--bucket'], run: (S, A) => { const n = bucketArg(S, A); perm(S, 's3:GetBucketPolicyStatus', X.arn.s3(n)); const b = Q.bucket(S.L, n) || err('NoSuchBucket', 'The specified bucket does not exist'); if (!b.policy) err('NoSuchBucketPolicy', 'The bucket policy does not exist'); return { PolicyStatus: { IsPublic: X.bucketPolicyPublic(S.L, b) } }; } });
def('s3api', 'list-objects-v2', { api: 'ListObjectsV2', p: ['--bucket', '--prefix'], run: (S, A) => { const n = bucketArg(S, A); perm(S, 's3:ListBucket', X.arn.s3(n)); const b = Q.bucket(S.L, n) || err('NoSuchBucket', 'The specified bucket does not exist'); const pre = one(A['--prefix']) || ''; const l = b.objects.filter(o => o.key.startsWith(pre)); const o = { KeyCount: l.length }; if (l.length) o.Contents = l.map(x => ({ Key: x.key, LastModified: iso(x.mod), ETag: '"' + x.etag + '"', Size: x.size, StorageClass: x.cls })); return Object.assign({ IsTruncated: false, Name: n, Prefix: pre, MaxKeys: 1000 }, o); } });
def('s3api', 'put-object', { api: 'PutObject', p: ['--bucket', '--key', '--body'], run: (S, A) => { const f = S.L.shell.files[String(one(A['--body']) || '').replace(/^\.\//, '')]; actS(S, 's3.obj.put', { bucket: bucketArg(S, A), key: one(need(A, '--key')), size: f ? f.size : 0 }); return { ETag: '"' + hex('put' + one(A['--key']), 32) + '"', ServerSideEncryption: (Q.bucket(S.L, bucketArg(S, A)) || { enc: {} }).enc.type }; } });
def('s3control', 'get-public-access-block', { api: 'GetPublicAccessBlock', p: ['--account-id'], run: (S, A) => { perm(S, 's3:GetAccountPublicAccessBlock', '*'); if (one(need(A, '--account-id')) !== ACCT) err('AccessDenied', 'Access Denied'); return { PublicAccessBlockConfiguration: clone(S.L.s3.accountBpa) }; } });
def('s3control', 'put-public-access-block', { api: 'PutPublicAccessBlock', p: ['--account-id', '--public-access-block-configuration'], run: (S, A) => { if (one(need(A, '--account-id')) !== ACCT) err('AccessDenied', 'Access Denied'); actS(S, 's3.accountBpa', { cfg: bpaCfg(one(need(A, '--public-access-block-configuration'))) }); return ''; } });
// ---- CloudWatch / SNS / Budgets
def('sns', 'create-topic', { api: 'CreateTopic', p: ['--name'], run: (S, A) => ({ TopicArn: actS(S, 'sns.topic.create', { name: one(need(A, '--name')), region: region(S, A) }).arn }) });
def('sns', 'list-topics', { api: 'ListTopics', perm: 'sns:ListTopics', run: (S, A) => ({ Topics: S.L.cw.topics.filter(t => t.region === region(S, A)).map(t => ({ TopicArn: t.arn })) }) });
def('sns', 'subscribe', { api: 'Subscribe', p: ['--topic-arn', '--protocol', '--notification-endpoint'], run: (S, A) => { actS(S, 'sns.subscribe', { topic: one(need(A, '--topic-arn')), endpoint: one(need(A, '--notification-endpoint')) }); return { SubscriptionArn: 'pending confirmation' }; } });
def('cloudwatch', 'put-metric-alarm', { api: 'PutMetricAlarm', p: ['--alarm-name', '--metric-name', '--namespace', '--statistic', '--period', '--threshold', '--comparison-operator', '--evaluation-periods', '--dimensions', '--alarm-actions'], run: (S, A) => { const dims = {}; for (const d of arr(A['--dimensions'])) for (const x of arr(shorthand(d))) dims[x.Name] = x.Value; actS(S, 'cw.alarm.create', { name: one(need(A, '--alarm-name')), metric: one(need(A, '--metric-name')), ns: one(need(A, '--namespace')), stat: one(A['--statistic']) || 'Maximum', period: one(need(A, '--period')), threshold: one(need(A, '--threshold')), cmp: one(need(A, '--comparison-operator')), dims, actions: list(A['--alarm-actions']), region: region(S, A) }); return ''; } });
def('cloudwatch', 'describe-alarms', { api: 'DescribeAlarms', perm: 'cloudwatch:DescribeAlarms', p: ['--alarm-names', '--state-value'], run: (S, A) => ({ MetricAlarms: S.L.cw.alarms.filter(a => a.region === region(S, A)).map(a => R.alarm(S.L, a)), CompositeAlarms: [] }) });
def('budgets', 'describe-budgets', { api: 'DescribeBudgets', perm: 'budgets:ViewBudget', p: ['--account-id'], run: (S, A) => { if (one(need(A, '--account-id')) !== ACCT) err('AccessDeniedException', 'Account ID does not match'); return { Budgets: S.L.billing.budgets.map(b => ({ BudgetName: b.name, BudgetLimit: { Amount: b.amount.toFixed(1), Unit: 'USD' }, TimeUnit: b.period, BudgetType: 'COST', CalculatedSpend: { ActualSpend: { Amount: X.costs(S.L).mtd.toFixed(2), Unit: 'USD' }, ForecastedSpend: { Amount: X.costs(S.L).forecast.toFixed(2), Unit: 'USD' } } })) }; } });
def('budgets', 'create-budget', { api: 'CreateBudget', p: ['--account-id', '--budget', '--notifications-with-subscribers'], run: (S, A) => { if (one(need(A, '--account-id')) !== ACCT) err('AccessDeniedException', 'Account ID does not match'); S._param = '--budget'; const b = JSON.parse(readDoc(S, need(A, '--budget'))); S._param = '--notifications-with-subscribers'; const n = A['--notifications-with-subscribers'] ? JSON.parse(readDoc(S, A['--notifications-with-subscribers'])) : []; actS(S, 'budget.create', { name: b.BudgetName, amount: +(b.BudgetLimit || {}).Amount, period: b.TimeUnit, alerts: n.map(x => ({ pct: +x.Notification.Threshold, type: x.Notification.NotificationType, emails: arr(x.Subscribers).map(s => s.Address) })) }); return ''; } });

X.CLI = C;

// ===================================================================== tokenisation façon bash : quotes, $VAR, $(…), pipes, redirections
function tokenize(S, line, sub) {
  const words = []; let cur = null, i = 0; const s = line;
  const push = () => { if (cur !== null) { words.push(cur); cur = null; } };
  const app = t => { cur = (cur === null ? '' : cur) + t; };
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { push(); i++; continue; }
    if (c === '|' || c === '>' || c === ';') { push(); if (c === '>' && s[i + 1] === '>') { words.push({ op: '>>' }); i += 2; } else { words.push({ op: c }); i++; } continue; }
    if (c === "'") { const j = s.indexOf("'", i + 1); if (j < 0) throw new Error('unexpected EOF while looking for matching `\''); app(s.slice(i + 1, j)); i = j + 1; continue; }
    if (c === '"') { let j = i + 1, v = ''; while (j < s.length && s[j] !== '"') { if (s[j] === '\\' && /["\\$`]/.test(s[j + 1] || '')) { v += s[j + 1]; j += 2; continue; } if (s[j] === '$') { const r = dollar(S, s, j, sub); v += r.v; j = r.j; continue; } v += s[j++]; } if (j >= s.length) throw new Error('unexpected EOF while looking for matching `"\''); app(v); i = j + 1; continue; }
    if (c === '\\') { app(s[i + 1] || ''); i += 2; continue; }
    if (c === '$') { const r = dollar(S, s, i, sub); app(r.v.replace(/\s*\n\s*/g, ' ').trim()); i = r.j; continue; }
    app(c); i++;
  }
  push(); return words;
}
function dollar(S, s, i, sub) {
  if (s[i + 1] === '(') { let d = 0, j = i + 1, q = null; for (; j < s.length; j++) { const c = s[j]; if (q) { if (c === q) q = null; continue; } if (c === '"' || c === "'") { q = c; continue; } if (c === '(') d++; if (c === ')') { d--; if (!d) break; } } const inner = s.slice(i + 2, j); const r = run(S, inner, true); return { v: String(r.out || '').replace(/\n+$/, ''), j: j + 1 }; }
  if (s[i + 1] === '{') { const j = s.indexOf('}', i); const n = s.slice(i + 2, j); return { v: envGet(S, n), j: j + 1 }; }
  const m = /^[A-Za-z_][A-Za-z0-9_]*|^\?/.exec(s.slice(i + 1)); if (!m) return { v: '$', j: i + 1 };
  return { v: envGet(S, m[0]), j: i + 1 + m[0].length };
}
const envGet = (S, n) => n === '?' ? String(S.status || 0) : n === 'HOME' ? '/home/cloudshell-user' : n === 'AWS_REGION' || n === 'AWS_DEFAULT_REGION' ? S.L.region : n === 'USER' ? 'cloudshell-user' : (S.L.shell.env[n] != null ? S.L.shell.env[n] : '');

// ===================================================================== exécution
const PROMPT_HOST = 'ip-10-138-61-24';
function parseAwsArgs(words) {
  const g = { output: 'json' }; const A = {}; const pos = []; let svc = null, op = null;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (/^--/.test(w)) {
      const k = w.split('=')[0]; const inl = w.includes('=') ? w.slice(w.indexOf('=') + 1) : null;
      const vals = []; if (inl != null) vals.push(inl); else while (i + 1 < words.length && !/^--[a-z]/.test(words[i + 1])) vals.push(words[++i]);
      if (k === '--region' || k === '--output' || k === '--query' || k === '--profile' || k === '--color' || k === '--endpoint-url') { g[k.slice(2)] = vals[0]; if (k === '--region') A['--region'] = vals[0]; if (vals.length > 1) { for (const v of vals.slice(1)) pos.push(v); } continue; }
      if (k === '--no-cli-pager' || k === '--debug' || k === '--no-paginate' || k === '--no-verify-ssl' || k === '--no-sign-request') { g[k] = true; for (const v of vals) pos.push(v); continue; }
      A[k] = vals.length ? (vals.length === 1 ? vals[0] : vals) : true;
      continue;
    }
    if (!svc) svc = w; else if (!op) op = w; else pos.push(w);
  }
  return { g, A, pos, svc, op };
}
const SVC_LIST = ['acm', 'autoscaling', 'budgets', 'ce', 'cloudformation', 'cloudshell', 'cloudtrail', 'cloudwatch', 'configure', 'ec2', 'ecs', 'eks', 'elbv2', 'help', 'iam', 'kms', 'lambda', 'logs', 'organizations', 'rds', 'route53', 's3', 's3api', 's3control', 'sns', 'sso', 'ssm', 'sts'];
const USAGE = 'usage: aws [options] <command> <subcommand> [<subcommand> ...] [parameters]\nTo see help text, you can run:\n\n  aws help\n  aws <command> help\n  aws <command> <subcommand> help\n';
function awsCmd(S, words) {
  const L = S.L;
  if (!words.length) return { out: USAGE + '\naws: error: the following arguments are required: command', err: 1 };
  if (words[0] === '--version') return { out: VERSION };
  const P = parseAwsArgs(words); const { g, A, pos, svc, op } = P;
  if (g.profile && g.profile !== 'default') return { out: `\nThe config profile (${g.profile}) could not be found`, err: 1 };
  if (svc === 'help' || !svc) return { out: helpText() };
  if (svc === 'configure') { if (op === 'list') return { out: `      Name                    Value             Type    Location\n      ----                    -----             ----    --------\n   profile                <not set>             None    None\naccess_key     ****************${hex('ak' + Q.identityArn(L), 4).toUpperCase()} container-role    \nsecret_key     ****************${hex('sk' + Q.identityArn(L), 4)} container-role    \n    region                ${L.region}              env    ['AWS_REGION', 'AWS_DEFAULT_REGION']` }; return { out: '[Simulation] Dans CloudShell, les identifiants viennent de ta session console : inutile de lancer « aws configure ».' }; }
  if (svc === 's3') {
    if (!op) return { out: USAGE + '\naws: error: the following arguments are required: operation', err: 1 };
    if (op === 'help') return { out: 'S3()\n\nAVAILABLE COMMANDS\n  o cp\n  o ls\n  o mb\n  o mv\n  o presign\n  o rb\n  o rm\n  o sync\n  o website' };
    const f = s3High[op]; if (!f) return { out: USAGE + `\naws: error: argument subcommand: Invalid choice, valid choices are:\n\nls                                       | website\ncp                                       | mv\nrm                                       | sync\nmb                                       | rb\npresign`, err: 1 };
    let r; try { r = f(S, pos, A); } catch (e) { return awsErr(e, op); }
    X.act(L, 'event', { name: 'cli', svc, op, q: !!g.query, o: g.output });
    if (r && r.s3err) return { out: r.s3err, err: 1 };
    return { out: r };
  }
  const svcDef = C[svc];
  if (!svcDef) return { out: USAGE + `\naws: error: argument command: Invalid choice, valid choices are:\n\n${SVC_LIST.join('  | ')}`, err: 1 };
  if (!op) return { out: USAGE + '\naws: error: the following arguments are required: operation', err: 1 };
  if (op === 'help') return { out: `${svc.toUpperCase()}()\n\nAVAILABLE COMMANDS (simulés)\n${Object.keys(svcDef).map(o => '  o ' + o).join('\n')}` };
  const cmd = svcDef[op];
  if (!cmd) return { out: USAGE + `\naws: error: argument operation: Invalid choice, valid choices are:\n\n${Object.keys(svcDef).join('  | ')}`, err: 1 };
  if (pos[0] === 'help') return { out: `${op}()\n\nSYNOPSIS\n            ${op}\n${(cmd.p || []).map(p => '          ' + (cmd.req && cmd.req.includes(p) ? p : '[' + p + ' <value>]')).join('\n')}\n          [--cli-input-json <value>]\n\n[Simulation] Exemple : voir les indices de la mission.` };
  if (pos.length && !cmd.pos) return { out: USAGE + `\nUnknown options: ${pos.join(', ')}`, err: 1 };
  const known = new Set((cmd.p || []).concat(['--region', '--dry-run']));
  const unknown = Object.keys(A).filter(k => !known.has(k)); if (unknown.length) return { out: USAGE + `\nUnknown options: ${unknown.join(', ')}`, err: 1 };
  if (cmd.pos) A._pos = pos.slice();
  if (g.output && !['json', 'text', 'table', 'yaml', 'yaml-stream'].includes(g.output)) return { out: USAGE + `\naws: error: argument --output: Invalid choice, valid choices are:\n\njson                                     | text\ntable                                    | yaml\nyaml-stream`, err: 1 };
  let res;
  try { if (cmd.perm) perm(S, cmd.perm, '*'); res = cmd.run(S, A); }
  catch (e) { return awsErr(e, cmd.api); }
  let data = res;
  if (res && res.waitErr) return { out: res.waitErr, err: 255 };
  if (g.query) { try { data = JP.search(res === '' ? null : res, g.query); } catch (e) { return { out: `\nBad value for --query ${g.query}: ${e.message}`, err: 255 }; } }
  X.act(L, 'event', { name: 'cli', svc, op, q: g.query || '', o: g.output });
  if (res === '' && !g.query) return { out: '' };
  if (data == null) return { out: g.output === 'text' ? 'None' : g.output === 'table' ? '' : 'null' };
  let out;
  if (g.output === 'text') out = fmtText(data);
  else if (g.output === 'table') out = fmtTable(cmd.api, data);
  else if (g.output === 'yaml' || g.output === 'yaml-stream') out = yaml(data);
  else out = typeof data === 'string' ? JSON.stringify(data) : JSON.stringify(data, null, 4);
  return { out };
}
function yaml(v, ind = '') { if (scal(v)) return v == null ? 'null' : typeof v === 'string' ? (/^[\w./:@+-]+$/.test(v) ? v : JSON.stringify(v)) : String(v); if (Array.isArray(v)) return v.length ? v.map(x => ind + '- ' + yaml(x, ind + '  ').replace(/^\s+/, '')).join('\n') : '[]'; return Object.keys(v).map(k => scal(v[k]) ? `${ind}${k}: ${yaml(v[k])}` : `${ind}${k}:\n${yaml(v[k], ind + '  ')}`).join('\n'); }
function awsErr(e, api) {
  if (e instanceof Usage) return { out: USAGE + '\naws: error: ' + e.message, err: 252 };
  if (e instanceof X.AwsError) { if (e.code === 'ParamValidation') return { out: '\n' + e.message, err: 252 }; return { out: `\nAn error occurred (${e.code}) when calling the ${api} operation: ${e.message}`, err: e.code === 'DryRunOperation' ? 254 : 254 }; }
  if (e && /Error parsing parameter/.test(e.message)) return { out: '\n' + e.message, err: 252 };
  if (e instanceof SyntaxError) return { out: `\nError parsing parameter: Invalid JSON: ${e.message}`, err: 252 };
  throw e;
}
function helpText() { return 'AWS()\n\nNAME\n       aws -\n\nDESCRIPTION\n       The  AWS  Command  Line  Interface is a unified tool to manage your AWS\n       services.\n\nSYNOPSIS\n          aws [options] <command> <subcommand> [parameters]\n\n       Use aws command help for information on a specific command.\n\nAVAILABLE SERVICES (simulés dans Uptime)\n       o budgets\n       o cloudwatch\n       o ec2\n       o iam\n       o s3\n       o s3api\n       o s3control\n       o sns\n       o sts\n\n[Simulation] Raccourcis utiles : aws sts get-caller-identity · aws ec2 describe-instances --output table · --query \'Reservations[].Instances[].InstanceId\'.'; }

// commandes du shell
function curlCmd(S, words, nc) {
  words = words.flatMap(w => /^-[a-zA-Z]{2,}$/.test(w) ? w.slice(1).split('').map(c => '-' + c) : [w]);
  const L = S.L; let url = null, max = 5, head = false, port = null;
  for (let i = 0; i < words.length; i++) { const w = words[i]; if (w === '-m' || w === '--max-time' || w === '-w') { max = +words[++i] || 5; continue; } if (w === '-I' || w === '--head') { head = true; continue; } if (/^-/.test(w)) continue; if (nc) { if (!url) url = w; else port = +w; } else url = w; }
  if (!url) return { out: nc ? 'usage: nc [-46CDdFhklNnrStUuvZz] [-I length] [-i interval] [-M ttl]\n\t  [-m minttl] [-O length] [-P proxy_username] [-p source_port]\n\t  [-q seconds] [-s sourceaddr] [-T keyword] [-V rtable] [-W recvlimit]\n\t  [-w timeout] [-X proxy_protocol] [-x proxy_address[:port]]\n\t  [destination] [port]' : "curl: try 'curl --help' or 'curl --manual' for more information", err: 2 };
  let host = url, proto = 'http';
  if (!nc) { const m = /^(https?):\/\/([^/:]+)(?::(\d+))?/.exec(url) || /^()([^/:]+)(?::(\d+))?/.exec(url); proto = m[1] || 'http'; host = m[2]; port = m[3] ? +m[3] : proto === 'https' ? 443 : 80; }
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(host)) { if (/aurora-sport\.fr$/.test(host)) return { out: `curl: (6) Could not resolve host: ${host}\n[Simulation] Le DNS public d'Aurora ne pointe pas encore vers AWS : teste avec l'IP publique de l'instance.`, err: 6 }; return { out: nc ? `nc: getaddrinfo for host "${host}" port ${port}: Name or service not known` : `curl: (6) Could not resolve host: ${host}`, err: 6 }; }
  const inst = L.ec2.instances.find(i => Q.publicIp(L, i) === host);
  const r = inst ? X.reach(L, inst, port) : null;
  X.act(L, 'event', { name: nc ? 'nc' : 'curl', host, port, ok: !!(r && r.ok) });
  if (r && r.ok) {
    if (nc) return { out: `Ncat: Version 7.93 ( https://nmap.org/ncat )\nNcat: Connected to ${host}:${port}.\nNcat: 0 bytes sent, 0 bytes received in 0.02 seconds.` };
    if (port === 22 || port === 3389) return { out: 'curl: (1) Received HTTP/0.9 when not allowed', err: 1 };
    if (proto === 'http' && port === 80) return { out: head ? 'HTTP/1.1 301 Moved Permanently\nServer: nginx\nLocation: https://www.aurora-sport.fr/' : '<html>\n<head><title>301 Moved Permanently</title></head>\n<body>\n<center><h1>301 Moved Permanently</h1></center>\n<hr><center>nginx</center>\n</body>\n</html>' };
    if (proto === 'https' && !words.includes('-k') && !words.includes('--insecure')) return { out: `curl: (60) SSL: no alternative certificate subject name matches target host name '${host}'\nMore details here: https://curl.se/docs/sslcerts.html\n\ncurl failed to verify the legitimacy of the server and therefore could not\nestablish a secure connection to it. To learn more about this situation and\nhow to fix it, please visit the web page mentioned above.\n[Simulation] La connexion TCP 443 a abouti : c'est le certificat (émis pour www.aurora-sport.fr) qui ne correspond pas à une IP. Ajoute -k pour tester.`, err: 60, reached: true };
    return { out: head ? 'HTTP/1.1 200 OK\nServer: nginx\nContent-Type: text/html\nStrict-Transport-Security: max-age=31536000' : '<!DOCTYPE html>\n<html lang="fr"><head><meta charset="utf-8"><title>Aurora Sport — Équipement trail et montagne</title></head>\n<body><h1>Aurora Sport</h1><p>Bienvenue sur le site vitrine.</p></body></html>' };
  }
  const fail = r && r.steps.find(s => !s.ok);
  if (fail && fail.k === 'svc') return { out: nc ? `Ncat: Version 7.93 ( https://nmap.org/ncat )\nNcat: Connection refused.` : `curl: (7) Failed to connect to ${host} port ${port} after 21 ms: Couldn't connect to server`, err: 7 };
  return { out: nc ? `Ncat: Version 7.93 ( https://nmap.org/ncat )\nNcat: TIMEOUT.` : `curl: (28) Failed to connect to ${host} port ${port} after ${max * 1000 + 2} ms: Timeout was reached`, err: 28 };
}
const SHELL = {
  echo: (S, w) => ({ out: w.filter(x => x !== '-n' && x !== '-e').join(' ') }),
  pwd: () => ({ out: '/home/cloudshell-user' }), whoami: () => ({ out: 'cloudshell-user' }), cd: () => ({ out: '' }), date: S => ({ out: new Date(X.now(S.L)).toUTCString().replace('GMT', 'UTC') }),
  clear: () => ({ out: '', clear: true }), reset: () => ({ out: '', clear: true }),
  ls: (S, w) => { const f = S.L.shell.files; const names = Object.keys(f).sort(); if (w.some(x => /^-.*l/.test(x))) return { out: `total ${Math.ceil(names.reduce((s, n) => s + (f[n].size || (f[n].text || '').length), 0) / 1024)}\n` + names.map(n => `-rw-r--r--. 1 cloudshell-user cloudshell-user ${String(f[n].size || (f[n].text || '').length).padStart(9)} ${new Date(X.now(S.L)).toDateString().slice(4, 10)} 09:12 ${n}`).join('\n') }; return { out: names.join('  ') }; },
  cat: (S, w) => { const out = []; for (const n of w) { const k = n.replace(/^\.\//, '').replace(/^~\//, ''); const f = S.L.shell.files[k]; if (!f) return { out: `cat: ${n}: No such file or directory`, err: 1 }; if (f.text == null) out.push(`[Simulation] ${n} est un fichier binaire (${f.size} octets).`); else out.push(f.text.replace(/\n$/, '')); } return { out: out.join('\n') }; },
  rm: (S, w) => { for (const n of w.filter(x => !/^-/.test(x))) { if (!S.L.shell.files[n]) return { out: `rm: cannot remove '${n}': No such file or directory`, err: 1 }; delete S.L.shell.files[n]; } return { out: '' }; },
  history: S => ({ out: S.L.shell.history.map((h, i) => `${String(i + 1).padStart(5)}  ${h}`).join('\n') }),
  curl: (S, w) => curlCmd(S, w, false), nc: (S, w) => curlCmd(S, w.filter(x => !/^-/.test(x)), true), ncat: (S, w) => curlCmd(S, w.filter(x => !/^-/.test(x)), true),
  nano: () => ({ out: "[Simulation] Pas d'éditeur plein écran ici : écris tes fichiers avec echo '…' > fichier.json (les quotes simples gardent le JSON intact).", err: 1 }), vi: () => SHELL.nano(), vim: () => SHELL.nano(),
  ssh: (S, w) => ({ out: `[Simulation] Pas de SSH depuis cette CloudShell : teste l'accès réseau avec curl ou nc, ou utilise Session Manager (SSM).`, err: 255 }),
  exit: () => ({ out: 'logout\n[Simulation] La session CloudShell reste ouverte dans Uptime.' }),
  help: () => ({ out: 'GNU bash, version 5.2.15(1)-release (x86_64-amazon-linux-gnu)\n[Simulation] Commandes disponibles : aws, curl, nc, ls, cat, echo (avec > fichier), rm, pwd, clear, history, VAR=valeur, VAR=$(commande), | grep, | wc -l, | head, | jq -r.' }),
  export: (S, w) => { for (const a of w) { const m = /^([A-Za-z_]\w*)=(.*)$/.exec(a); if (m) S.L.shell.env[m[1]] = m[2]; } return { out: '' }; },
  env: S => ({ out: ['AWS_REGION=' + S.L.region, 'AWS_DEFAULT_REGION=' + S.L.region, 'AWS_EXECUTION_ENV=CloudShell', 'HOME=/home/cloudshell-user'].concat(Object.entries(S.L.shell.env).map(([k, v]) => k + '=' + v)).join('\n') }),
  jq: () => ({ out: 'jq: error: aucune entrée (utilise-le après un tube : aws … | jq ".")', err: 2 }),
};
function pipeFilter(cmd, args, text) {
  const lines = String(text).split('\n');
  switch (cmd) {
    case 'grep': { const inv = args.includes('-v'), ci = args.includes('-i'), cnt = args.includes('-c'); const pat = args.filter(a => !/^-/.test(a))[0] || ''; let re; try { re = new RegExp(pat, ci ? 'i' : ''); } catch (e) { re = new RegExp(pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), ci ? 'i' : ''); } const r = lines.filter(l => re.test(l) !== inv); return cnt ? String(r.length) : r.join('\n'); }
    case 'wc': return args.includes('-l') ? String(lines.filter((l, i) => i < lines.length - 1 || l !== '').length) : `${lines.length} ${text.split(/\s+/).filter(Boolean).length} ${text.length}`;
    case 'head': { const n = +((args.find(a => /^-?\d+$/.test(a)) || '10').replace('-', '')); return lines.slice(0, n).join('\n'); }
    case 'tail': { const n = +((args.find(a => /^-?\d+$/.test(a)) || '10').replace('-', '')); return lines.slice(-n).join('\n'); }
    case 'sort': return lines.slice().sort().join('\n');
    case 'less': case 'more': case 'cat': return text;
    case 'jq': { let d; try { d = JSON.parse(text); } catch (e) { return 'jq: error (at <stdin>:0): Cannot parse input as JSON'; } const raw = args.includes('-r'); const ex = args.filter(a => !/^-/.test(a))[0] || '.'; const jm = ex === '.' ? '@' : ex.replace(/^\./, '').replace(/\[\]/g, '[*]').replace(/^\[\*\]/, '[*]'); let r; try { r = ex === '.' ? d : JP.search(d, jm); } catch (e) { return 'jq: error: ' + e.message; } if (Array.isArray(r) && /\[\]/.test(ex)) return r.map(x => raw && typeof x === 'string' ? x : JSON.stringify(x, null, 2)).join('\n'); return raw && typeof r === 'string' ? r : JSON.stringify(r, null, 2); }
    default: return null;
  }
}
// exécute une ligne ; sub = substitution $(…) (pas d'historique, pas d'événements de redirection)
function run(S, line, sub) {
  const L = S.L; line = String(line).replace(/\s+$/, '');
  if (!line.trim() || /^\s*#/.test(line)) return { out: '' };
  // séquences « ; » et « && »
  const seqs = splitSeq(line);
  if (seqs.length > 1) { const outs = []; let last = { out: '' }; for (const [l, op] of seqs) { if (op === '&&' && S.status) break; last = run(S, l, sub); if (last.clear) outs.length = 0; if (last.out) outs.push(last.out); } return { out: outs.join('\n'), err: last.err, clear: last.clear }; }
  // affectation VAR=valeur ou VAR=$(…)
  const asg = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
  if (asg && !/^\s*aws\s/.test(line)) { let w; try { w = tokenize(S, asg[2] || "''", sub); } catch (e) { return { out: `bash: ${e.message}`, err: 2 }; } L.shell.env[asg[1]] = w.filter(x => typeof x === 'string').join(' '); S.status = 0; return { out: '' }; }
  let words; try { words = tokenize(S, line, sub); } catch (e) { S.status = 2; return { out: `bash: ${e.message}`, err: 2 }; }
  // découpe en tubes et redirections
  const segs = [[]]; let redir = null;
  for (let k = 0; k < words.length; k++) { const w = words[k]; if (typeof w === 'object') { if (w.op === '|') segs.push([]); else if (w.op === '>' || w.op === '>>') { redir = { mode: w.op, file: words[k + 1] }; k++; } } else segs[segs.length - 1].push(w); }
  const [cmd, ...args] = segs[0]; let r;
  if (!cmd) return { out: '' };
  if (cmd === 'aws') r = awsCmd(S, args);
  else if (SHELL[cmd]) r = SHELL[cmd](S, args);
  else r = { out: `bash: ${cmd}: command not found`, err: 127 };
  for (const seg of segs.slice(1)) { const [c, ...a] = seg; const t = pipeFilter(c, a, r.out || ''); if (t == null) { r = { out: `bash: ${c}: command not found`, err: 127 }; break; } r = { out: t, err: r.err && c !== 'grep' ? r.err : 0 }; }
  S.status = r.err ? (typeof r.err === 'number' ? r.err : 1) : 0;
  if (redir) { if (!redir.file || typeof redir.file !== 'string') return { out: 'bash: syntax error near unexpected token `newline\'', err: 2 }; const n = redir.file.replace(/^\.\//, '').replace(/^~\//, ''); const prev = redir.mode === '>>' && L.shell.files[n] ? L.shell.files[n].text || '' : ''; const txt = prev + (r.out || '') + '\n'; if (!r.err || r.out) L.shell.files[n] = { text: txt, size: txt.length, user: true }; return { out: '', err: r.err }; }
  return r;
}
function splitSeq(line) { const out = []; let q = null, d = 0, cur = '', op = null; for (let i = 0; i < line.length; i++) { const c = line[i]; if (q) { if (c === q) q = null; cur += c; continue; } if (c === '"' || c === "'") { q = c; cur += c; continue; } if (c === '(') d++; if (c === ')') d--; if (d === 0 && c === ';') { out.push([cur, op]); cur = ''; op = ';'; continue; } if (d === 0 && c === '&' && line[i + 1] === '&') { out.push([cur, op]); cur = ''; op = '&&'; i++; continue; } cur += c; } out.push([cur, op]); return out.filter(x => x[0].trim()); }

const shell = {
  session: (L, name) => { L.R = L.R || {}; L.R[name] = L.R[name] || { out: [] }; return { L, name, status: 0, noHelpKey: true }; },
  exec: (S, line) => { const L = S.L; if (String(line).trim()) { L.shell.history.push(line); if (L.shell.history.length > 500) L.shell.history.shift(); } let r; try { r = run(S, line, false); } catch (e) { console.error(e); r = { out: '[Simulation] Erreur interne du simulateur : ' + e.message, err: 1 }; } return r; },
  prompt: () => `[cloudshell-user@${PROMPT_HOST} ~]$ `,
  complete: (S, line) => {
    const m = /^(.*\baws\s+)(.*)$/.exec(line); if (!m) { const w = /(\S*)$/.exec(line)[1]; const cands = Object.keys(SHELL).concat(['aws']).filter(c => c.startsWith(w)); const files = Object.keys(S.L.shell.files).filter(f => f.startsWith(w)); const all = line.trim().includes(' ') ? files : cands; return all.length === 1 ? line.slice(0, line.length - w.length) + all[0] + ' ' : null; }
    const parts = m[2].split(/\s+/); const last = parts[parts.length - 1]; const head = line.slice(0, line.length - last.length);
    let cands = [];
    if (parts.length === 1) cands = Object.keys(C).concat(['s3']).filter(s => s.startsWith(last));
    else if (parts.length === 2) cands = (parts[0] === 's3' ? Object.keys(s3High) : Object.keys(C[parts[0]] || {})).filter(o => o.startsWith(last));
    else if (/^--/.test(last)) { const cmd = (C[parts[0]] || {})[parts[1]]; cands = ((cmd && cmd.p) || []).concat(['--query', '--output', '--region']).filter(p => p.startsWith(last) && !parts.slice(0, -1).includes(p)); }
    else if (parts[parts.length - 2] === '--output') cands = ['json', 'table', 'text', 'yaml'].filter(x => x.startsWith(last));
    else { const ids = [].concat(S.L.ec2.vpcs, S.L.ec2.subnets, S.L.ec2.sgs, S.L.ec2.igws, S.L.ec2.rts, S.L.ec2.instances.filter(i => i.state !== 'terminated'), S.L.ec2.nacls).map(o => o.id).concat(S.L.s3.buckets.map(b => b.name)).concat(Object.keys(S.L.shell.files).map(f => 'file://' + f)); cands = ids.filter(x => last && x.startsWith(last)); }
    if (cands.length === 1) return head + cands[0] + ' ';
    if (cands.length > 1) { let p = cands[0]; for (const c of cands) while (!c.startsWith(p)) p = p.slice(0, -1); return p.length > last.length ? head + p : null; }
    return null;
  },
  classify: t => /^(An error occurred|aws: error|usage: aws|Unknown options|Bad value for --query|Error parsing parameter|bash: |curl: \(|make_bucket failed|upload failed|download failed|delete failed|remove_bucket failed|fatal error|cat: |rm: |nc: |Ncat: (TIMEOUT|Connection refused)|The config profile|The user-provided path|jq: error|argument )/.test(t) ? 'err' : /^\[Simulation\]/.test(t) ? 'sys' : /^(make_bucket|upload|download|delete|remove_bucket|copy): /.test(t) || /^Ncat: Connected/.test(t) ? 'okk' : null,
};
X.shell = shell; X.run = run;

// ===================================================================== adaptateur ENGINE
G.ENGINE = {
  writeText(S, file, value) {
    const key = file.replace(/^(\.\/|~\/)/, '');
    S.L.shell.files[key] = { text: value, size: value.length, user: true };
  },
  createLab: (spec) => X.createLab(spec),
  api: X.api,
  session: (L, name) => shell.session(L, name),
  exec: (S, line) => { const r = shell.exec(S, line); return { out: r.out || '', clear: r.clear || undefined, err: r.err ? true : undefined }; },
  prompt: S => shell.prompt(S),
  help: () => '',
  complete: (S, line) => shell.complete(S, line),
  classify: t => shell.classify(t),
  noHelpKey: true,
  tabInfo: (L) => ({ ok: true, label: `${L.who.type === 'root' ? 'racine' : L.who.name} · ${L.region}` }),
  termBanner: 'AWS CloudShell (simulé) · aws-cli 2.43 · identifiants de ta session console. Tab complète, ↑↓ historique, « aws <service> help ».',
  consoles: (L) => [{ id: 'aws', label: 'Console AWS', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.6 9.2 4.4 4.4 0 0 0 7 18z"/></svg>', url: `eu-west-3.console.aws.amazon.com/console/home?region=${L.region}`, mount: (el, ctx) => X.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L })) }],
  snapshot: L => X.snapshot(L),
  restore: (spec, json) => X.restore(spec, json),
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime — cours ENAFILTRE : interpréteur IOS XE 17.12 (routeurs et commutateur d'accès), postes et serveurs Debian (ping, curl, dig,
   nc, nping, tcpdump, ip), topologie SVG et window.ENGINE. Les commandes sont décrites par des motifs : abréviations, ambiguïtés,
   position du marqueur « ^ », aide « ? » et complétion en découlent toutes. Une commande réelle que ce cours ne simule pas le dit
   clairement (NS) : elle ne fait jamais semblant d'agir. */
(function (G) {
'use strict';
const X = G.EFL;
if (!X) throw new Error('ENAFILTRE : sim.js doit être chargé avant engine.js');
const { ip2n, n2ip, p6, f6, l6, isV6, isLL, txt, lin, netOf, inNet, isMask, lenOf, maskOf, normIf, longIf, show } = X;
const esc0 = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ================================================================ motifs de commande
/* motif : mots-clés, <min-max:nom>, IP:nom, IP6:nom, PFX:nom, WORD:nom, LINE:nom, IF:nom, PORT:nom, {a|b:nom}, [facultatif], (x|y z).
   Un motif est une liste de nœuds ; l'état d'une lecture est la liste de ce qui reste à lire, dépliée à la demande. */
function splitTop(s, sep) { const o = []; let d = 0, c = ''; for (const ch of s) { if ('[({<'.includes(ch)) d++; if ('])}>'.includes(ch)) d--; if (ch === sep && !d) { o.push(c); c = ''; } else c += ch; } o.push(c); return o; }
const parse = s => splitTop(s.trim(), ' ').filter(Boolean).map(p => p[0] === '[' ? { opt: parse(p.slice(1, -1)) } : p[0] === '(' ? { alt: splitTop(p.slice(1, -1), '|').map(parse) } : elt(p));
function open(r) { if (!r.length) return [r]; const [h, ...t] = r; if (h.opt) return [...open(h.opt.concat(t)), ...open(t)]; if (h.alt) return h.alt.flatMap(a => open(a.concat(t))); return [r]; }
const C = (pat, f, o = {}) => { const r = parse(pat); return open(r).map(q => Object.assign({ r: q, w0: q[0].w, f }, o)); };
function elt(p) {
  let m;
  if ((m = p.match(/^<(\d+)-(\d+):(\w+)>$/))) return { t: 'num', lo: +m[1], hi: +m[2], n: m[3], h: `<${m[1]}-${m[2]}>` };
  if ((m = p.match(/^\{(.+):(\w+)\}$/))) return { t: 'alt', o: m[1].split('|'), n: m[2] };
  if ((m = p.match(/^(IP|IP6|PFX|ANY46|MAC|HM|WORD|LINE|IF|PORT):(\w+)$/))) return { t: m[1], n: m[2], h: { IP: 'A.B.C.D', IP6: 'X:X:X:X::X', PFX: 'X:X:X:X::X/<0-128>', ANY46: 'A.B.C.D or X:X:X:X::X', MAC: 'H.H.H', HM: 'hh:mm', WORD: 'WORD', LINE: 'LINE', IF: 'IF', PORT: '<0-65535>' }[m[1]] };
  return { t: 'kw', w: p };
}
// une étape : mots possibles et état suivant
function test(e, tk, nx) {
  const l = tk.toLowerCase();
  if (e.t === 'kw') return e.w.startsWith(l) ? { lit: e.w, ex: e.w === l } : null;
  if (e.t === 'alt') { const c = e.o.filter(x => x.startsWith(l)); if (!c.length) return null; const ex = c.find(x => x === l); return { lits: ex ? [ex] : c, ex: !!ex, v: ex || c[0] }; }
  if (e.t === 'num') return /^\d+$/.test(tk) && +tk >= e.lo && +tk <= e.hi ? { v: +tk } : null;
  if (e.t === 'IP') { const v = ip2n(tk); return v == null ? null : { v }; }
  if (e.t === 'IP6') { const v = X.p6(tk); return v == null ? null : { v }; }
  if (e.t === 'ANY46') { const v = X.addr(tk); return v == null ? null : { v }; }
  if (e.t === 'PFX') { const [a, z] = tk.split('/'), v = X.p6(a); return v == null || !/^\d{1,3}$/.test(z || '') || +z > 128 ? null : { v: { a: v, l: +z } }; }
  if (e.t === 'MAC') return /^([0-9a-f]{1,4}\.){2}[0-9a-f]{1,4}$/i.test(tk) ? { v: tk.toLowerCase() } : null;
  if (e.t === 'HM') { const h = tk.match(/^(\d{1,2}):(\d\d)$/); return h && +h[1] < 24 && +h[2] < 60 ? { v: +h[1] * 60 + +h[2] } : null; }
  if (e.t === 'PORT') return /^\d+$/.test(tk) && +tk < 65536 ? { v: +tk } : X.PORTN[l] != null ? { v: l } : null;
  if (e.t === 'IF') { let v = /\d/.test(tk) ? normIf(tk) : null; if (v) return { v }; if (/^[a-z-]+$/i.test(tk) && nx && /^\d/.test(nx) && (v = normIf(tk + nx))) return { v, two: true }; return null; }
  if (e.t === 'LINE') return { v: null, line: true };
  return { v: tk };
}
function match(list, toks, neg) {
  let st = list.map(c => ({ c, r: c.r, a: {}, sk: 0, w: [], m: 0 }));
  for (let k = 0; k < toks.length; k++) {
    const nx = [], lits = new Set(); let ex = false;
    for (const s of st) {
      if (s.sk) { nx.push(Object.assign({}, s, { sk: 0 })); continue; } if (s.end) { nx.push(s); continue; } const e = s.r[0], r = e && test(e, toks[k], toks[k + 1]); if (!r) continue;
      const a = Object.assign({}, s.a); if (e.n) a[e.n] = r.line ? toks.slice(k).join(' ') : r.v; else if (e.w) a['$' + e.w] = true; (r.lits || (r.lit ? [r.lit] : [])).forEach(x => lits.add(x)); if (r.ex) ex = true;
      const w = s.w.concat(r.lit || (r.lits && r.lits.length === 1 ? r.lits[0] : r.line ? toks.slice(k).join(' ') : toks[k])); for (const q of open(s.r.slice(1))) nx.push({ c: s.c, r: q, a, sk: r.two ? 1 : 0, end: !!r.line, lit: !!(r.lit || r.lits), ex: !!r.ex, w, m: s.m + 1 });
    }
    if (!nx.length) return { err: 'inv', pos: k }; if (ex) st = nx.filter(s => s.ex || s.sk || s.end); else if (lits.size > 1) return { err: 'amb' }; else if (lits.size === 1) st = nx.filter(s => s.lit || s.end); else st = nx;
  }
  const full = st.filter(s => !s.r.length && !s.sk && (neg || !s.c.noOnly)); if (full.length) return full[0];
  if (neg) { const t = st.filter(s => s.c.no != null ? s.m >= s.c.no : !s.r.some(e => e.t === 'kw' || e.alt)); if (t.length) return t[0]; } return { err: 'inc' };
}

// ================================================================ modes et session
const PM = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#', ifr: '(config-if-range)#', vlc: '(config-vlan-config)#', std: '(config-std-nacl)#', ext: '(config-ext-nacl)#', a6: '(config-ipv6-acl)#', tr: '(config-time-range)#', dtp: '(config-device-tracking)#', ragp: '(config-nd-raguard)#', dhgp: '(config-dhcp-guard)#', sgp: '(config-sisf-sourceguard)#' };
const isCfg = m => m !== 'exec' && m !== 'priv' && m !== 'off', DV = S => S.L.D[S.rn], IFS = S => S.ifn.map(n => [DV(S).ifs[n], n]);
const INC = '% Incomplete command.\n', INV = { inv: 1 }, at = k => ({ inv: 1, k });
function iosSession(L, rn, o) { L.R[rn] = L.R[rn] || { out: [] }; return Object.assign({ L, rn, kind: 'ios', mode: 'exec', ifn: null, x: null, pending: null }, o); }
const iosPrompt = S => S.mode === 'off' ? '' : DV(S).host + PM[S.mode];
const tokenize = s => s.trim().split(/\s+/).filter(Boolean);
function caret(S, line, pos) { const t = tokenize(line); let idx = 0, from = 0; for (let i = 0; i < t.length; i++) { const j = line.indexOf(t[i], from); if (i === pos) { idx = j; break; } from = j + t[i].length; idx = from + 1; } return ' '.repeat(iosPrompt(S).length + Math.max(0, idx)) + '^\n% Invalid input detected at \'^\' marker.'; }
// « a|b » dans un filtre est une alternative ; un second filtre s'écrit avec des espaces autour de la barre
const splitPipe = l => { const i = l.indexOf('|'); return i < 0 ? [l] : [l.slice(0, i), ...l.slice(i + 1).split(/\s\|\s/)]; };
function pipes(text, ps) {
  let l = text.split('\n');
  for (const p of ps) {
    const t = tokenize(p); if (!t.length) continue; const k = t[0].toLowerCase(); let re; try { re = new RegExp(t.slice(1).join(' ')); } catch (e) { re = /$^/; }
    if ('include'.startsWith(k)) l = l.filter(x => re.test(x)); else if ('exclude'.startsWith(k)) l = l.filter(x => !re.test(x)); else if ('begin'.startsWith(k)) { const i = l.findIndex(x => re.test(x)); l = i < 0 ? [] : l.slice(i); }
    else if ('section'.startsWith(k)) { const o = []; let on = false; for (const x of l) { if (!/^\s/.test(x)) on = re.test(x); if (on) o.push(x); } l = o; } else if ('count'.startsWith(k)) l = ['Number of lines which match regexp = ' + l.filter(x => re.test(x)).length];
  }
  return l.join('\n');
}

// ================================================================ configuration : interfaces et routes
const enter = (S, m, x, ifn) => { S.mode = m; S.x = x == null ? null : x; S.ifn = ifn || null; return ''; };
const chkIp = (ip, m) => !isMask(m) ? `Bad mask 0x${m.toString(16).toUpperCase()} for address ${n2ip(ip)}` : m !== 0xffffffff && m !== 0xfffffffe && (((ip & m) >>> 0) === ip || ((ip | m) >>> 0) === 0xffffffff) ? `Bad mask /${lenOf(m)} for address ${n2ip(ip)}` : null;
function doInterface(S, a, neg) { const d = DV(S), n = a.i; if (neg) { if (/^(Vl|Lo)/.test(n)) { delete d.ifs[n]; return ''; } return INV; } if (!d.ifs[n]) { if ((n.startsWith('Vl') && d.kind === 'sw') || n.startsWith('Lo')) d.ifs[n] = X.mkIf(); else return at(1); } return enter(S, 'if', null, [n]); }
function doRange(S, a) {
  const d = DV(S), o = []; for (const p of a.l.split(',')) { const m = p.trim().match(/^([a-z]+\s*[\d/]*?)(\d+)(?:\s*-\s*(\d+))?$/i); if (!m) return at(2); for (let k = +m[2]; k <= +(m[3] || m[2]); k++) { const n = normIf(m[1] + k); if (!n || !d.ifs[n]) return at(2); o.push(n); } }
  return enter(S, 'ifr', null, o);
}
const I = f => (S, a, n) => { let o = ''; for (const [i, k] of IFS(S)) { const r = f(i, a, n, S, k); if (r && r.inv) return r; o = r || o; } return o; };
const L3 = f => I((i, a, n, S, k) => i.l2 ? INV : f(i, a, n, S, k));
const ipAddr = L3((i, a, neg, S, k) => {
  if (neg) { i.ip = i.l = null; return ''; } const e = chkIp(a.ip, a.m); if (e) return e; const l = lenOf(a.m);
  for (const [n, o] of Object.entries(DV(S).ifs)) if (n !== k && o.ip != null && (inNet(o.ip, a.ip, l) || inNet(a.ip, o.ip, o.l))) return `% ${n2ip(netOf(a.ip, l))} overlaps with ${longIf(n)}`; i.ip = a.ip; i.l = l; return '';
});
const v6Addr = L3((i, a, neg, S, k) => { if (neg) { if (a.p) i.v6 = i.v6.filter(x => x.a !== a.p.a); else if (a.a) i.ll = null; else { i.v6 = []; i.ll = null; } return ''; } if (a.a) { if (!isLL(a.a)) return '% Invalid link-local address'; i.ll = a.a; return ''; } let v = a.p.a; if (a['$eui-64']) v = v.slice(0, 16) + X.llOf(X.ifMac(DV(S), k)).slice(16); if (!i.v6.some(x => x.a === v)) i.v6.push({ a: v, l: a.p.l }); return ''; });
function doRoute(S, a, neg) {
  const d = DV(S); let p, l; if (a.pf) { p = netOf(a.pf.a, a.pf.l); l = a.pf.l; } else { if (!isMask(a.m) || ((a.p & a.m) >>> 0) !== a.p) return '%Inconsistent address and mask'; p = a.p; l = lenOf(a.m); }
  const n = d.routes.length, nh = a.nh != null ? a.nh : null, hit = r => r.p === p && r.l === l && (nh == null && !a.i || (r.nh === nh && (r.ifn || null) === (a.i || null))); d.routes = d.routes.filter(r => !hit(r)); if (neg) return n === d.routes.length ? '%No matching route to delete' : ''; if (isLL(nh) && !a.i) return '% Interface has to be specified for a link-local nexthop'; d.routes.push({ p, l, nh, ifn: a.i || null, ad: a.ad || 1 }); return '';
}

// ================================================================ configuration : listes d'accès IPv4 et IPv6
const NUMOK = (n, std) => std ? (n > 0 && n < 100) || (n > 1299 && n < 2000) : (n > 99 && n < 200) || (n > 1999 && n < 2700);
function acl(S, name, std, neg) { const d = DV(S); name = String(name); if (neg) { delete d.acl[name]; return ''; } const o = d.acl[name]; if (d.acl6[name] || (o && o.std !== std)) return '% A named access list with this name already exists'; if (/^\d+$/.test(name) && !NUMOK(+name, std)) return '% Invalid access list name.'; d.acl[name] ||= { std, ent: [] }; return enter(S, std ? 'std' : 'ext', name); }
function acl6(S, a, neg) { const d = DV(S); if (neg) { delete d.acl6[a.n]; return ''; } if (d.acl[a.n]) return '% A named access list with this name already exists'; if (/^\d/.test(a.n)) return '% Invalid access list name.'; d.acl6[a.n] ||= { std: false, ent: [] }; return enter(S, 'a6', a.n); }
const aArg = (a, k, six) => a[k + 'h'] != null ? [a[k + 'h'], six ? 128 : 0] : a[k] != null ? six ? a[k].l ? [netOf(a[k].a, a[k].l), a[k].l] : 'any' : a[k + 'w'] === 0xffffffff ? 'any' : [(a[k] & ~(a[k + 'w'] || 0)) >>> 0, a[k + 'w'] || 0] : 'any';
const pn = p => X.PORTN[p] != null ? X.PORTN[p] : +p, pArg = (a, k) => a[k + 'o'] ? [a[k + 'o'], pn(a[k + 'p'])] : a[k + 'a'] != null ? ['range', pn(a[k + 'a']), pn(a[k + 'b'])] : null;
function putAce(S, l, std, a, neg, six) {
  const e = a.rem != null ? { rem: a.rem } : { act: a.act, s: aArg(a, 's', six), log: !!a.$log }; if (!std && e.rem == null) Object.assign(e, { pr: String(a.pr), d: aArg(a, 'd', six), so: pArg(a, 's'), do: pArg(a, 'd'), ic: a.ic || null, est: !!a.$established, tr: a.tr || null });
  const K = x => JSON.stringify([x.rem, x.act, x.pr, x.s, x.d, x.so, x.do, x.ic, x.est]); if (a.sq2 != null) a.seq = a.sq2; if (neg) { l.ent = l.ent.filter(x => a.seq != null && !a.act && a.rem == null ? x.seq !== a.seq : K(x) !== K(e)); return ''; }
  if (l.ent.some(x => K(x) === K(e) && x.tr === e.tr)) return ''; if (a.seq != null && l.ent.some(x => x.seq === a.seq)) { if (!six) return '% Duplicate sequence number'; l.ent = l.ent.filter(x => x.seq !== a.seq); }
  e.seq = a.seq != null ? a.seq : l.ent.length ? Math.max(...l.ent.map(x => x.seq)) + 10 : 10; l.ent.push(e); l.ent.sort((x, y) => x.seq - y.seq); return '';
}
const ACE = std => (S, a, neg) => putAce(S, DV(S).acl[S.x], std, a, neg), ACE6 = (S, a, neg) => putAce(S, DV(S).acl6[S.x], false, a, neg, true);
const NUM = std => (S, a, neg) => { const d = DV(S), n = String(a.n); if (neg) { delete d.acl[n]; return ''; } return putAce(S, d.acl[n] ||= { std, ent: [] }, std, a); };
function reseq(S, a) { const l = DV(S).acl[a.n]; if (!l) return '% Access-list does not exist'; l.ent.forEach((e, i) => { e.seq = a.a + i * a.b; }); return ''; }
const OPS = '({eq|neq|gt|lt:Ko} PORT:Kp|range PORT:Ka PORT:Kb)', P = k => `[${OPS.replace(/K/g, k)}]`, A4 = k => `(any|host IP:${k}h|IP:${k} IP:${k}w)`, A6 = k => `(any|host IP6:${k}h|PFX:${k})`, TAIL = '[time-range WORD:tr] [log]';
function aces(pre, A, six, f, o, post = '') {
  const h = pre + ' {permit|deny:act} ', ic = Object.keys(six ? X.IC6 : X.IC4).join('|');
  return [...C(`${h}{tcp:pr} ${A('s')} ${P('s')} ${A('d')} ${P('d')} [established] ${TAIL}${post}`, f, o), ...C(`${h}{udp:pr} ${A('s')} ${P('s')} ${A('d')} ${P('d')} ${TAIL}${post}`, f, o), ...C(`${h}{icmp:pr} ${A('s')} ${A('d')} [{${ic}:ic}] ${TAIL}${post}`, f, o), ...C(`${h}({${six ? 'ipv6|esp|ahp' : 'ip|ospf|eigrp|gre|esp|ahp|igmp'}:pr}|<0-255:pr>) ${A('s')} ${A('d')} ${TAIL}${post}`, f, o)];
}
// posée sur un port de niveau 2, une liste devient une « port ACL » : ce cours n'en parle pas
const NS = () => '[Simulateur] Cette commande existe sur IOS XE, mais ce cours ne la simule pas. Rien n\'a changé.';
const grp = six => I((i, a, n) => { if (i.l2) return NS(); const k = (a.w || '') + (six ? '6' : '4'); if (n) { if (i[k] === a.n || a.n == null) i[k] = null; } else i[k] = a.n; return ''; });
const verify = six => L3((i, a, n) => { const k = six ? 'rpf6' : 'rpf4'; if (n) { i[k] = null; return ''; } if (a['$allow-self-ping']) return NS(); i[k] = { mode: a.m, def: !!a['$allow-default'], acl: a.acl != null ? String(a.acl) : null }; return ''; });

// ================================================================ configuration : horloge et plages horaires
const DN = X.DAYL.map(x => x.toLowerCase()), MN = X.MONL.map(x => x.toLowerCase()), DP = DN.join('|');
const trOf = S => DV(S).tr[S.x];
function periodic(S, a, neg) {
  const r = trOf(S), ds = [a.d, a.d2, a.d3, a.d4, a.d5].filter(Boolean), days = ds.flatMap(x => x === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : x === 'weekdays' ? [1, 2, 3, 4, 5] : x === 'weekend' ? [6, 0] : [DN.indexOf(x)]);
  if (a.to != null && (ds.length > 1 || days.length > 1)) return INV; if (a.to == null && a.b <= a.a) return '% Invalid time range'; const e = { days, a: a.a, b: a.b, to: a.to != null ? DN.indexOf(a.to) : null, txt: ds.map(x => /day$/.test(x) ? x[0].toUpperCase() + x.slice(1) : x).join(' ') }, K = x => JSON.stringify([x.days, x.a, x.b, x.to]); r.per = r.per.filter(x => K(x) !== K(e)); if (!neg) r.per.push(e); return '';
}
const absol = (S, a, neg) => { const r = trOf(S); if (neg) { r.abs = null; return ''; } const T = k => a[k + 't'] == null ? null : Date.UTC(a[k + 'y'], MN.indexOf(a[k + 'm']), a[k + 'j'], 0, a[k + 't']); r.abs = { s: T('s'), e: T('e') }; return ''; };
function clockSet(S, a) {
  const m = a.t.match(/^(\d{1,2}):(\d\d):(\d\d)$/), d = DV(S), L = S.L; if (!m || +m[1] > 23) return at(2); if (d.sync != null) return '% Clock is synchronized by NTP';
  const was = X.fmtClock(L, d).replace(/^[*.]/, ''), w = Date.UTC(a.y, MN.indexOf(a.m), a.d, +m[1], +m[2], +m[3]), sk = d.skew; d.skew = 0; const z = X.zoneOf(L, d); d.skew = w - z.ms; const z2 = X.zoneOf(L, d); d.skew += w - z2.ms; d.auth = true; if (d.skew === sk) return '';
  X.emit(L, S.rn, `%SYS-6-CLOCKUPDATE: System clock has been updated from ${was} to ${X.fmtClock(L, d).replace(/^[*.]/, '')}, configured from console by console.`); return '';
}

// ================================================================ configuration : First Hop Security
const pol = (k, m) => (S, a, neg) => { const d = DV(S); if (d.kind !== 'sw') return NS(); if (neg) { delete d[m][a.n]; Object.values(d.ifs).concat(Object.values(d.vc)).forEach(i => { if (i[k] === a.n) i[k] = null; }); return ''; } if (a.n === 'default') return '% The default policy cannot be modified'; d[m][a.n] ||= X.DEF[k](); return enter(S, m, a.n); };
const PV = f => (S, a, n) => { f(DV(S)[S.mode][S.x], a, n, S); return ''; };
const attach = k => (S, a, n) => { const d = DV(S); if (d.kind !== 'sw') return NS(); const nm = a.n || 'default'; if (!n && nm !== 'default' && !d[k + 'p'][nm]) return `% Policy ${nm} does not exist`; if (S.mode === 'vlc') { (d.vc[S.x] ||= {})[k] = n ? null : nm; return ''; } let bad = false; IFS(S).forEach(([i]) => { if (!i.l2) bad = true; else i[k] = n ? null : nm; }); return bad ? INV : ''; };
const old = w => () => `[Simulateur] « ${w} » appartient à l'ancienne syntaxe. Depuis IOS XE 17.1, « device-tracking policy » la remplace. Rien n'a changé.`;
function staticBind(S, a, neg) { const d = DV(S); if (d.kind !== 'sw') return NS(); const n = d.sbind.length; d.sbind = d.sbind.filter(b => !(b.a === a.ip && b.vlan === a.v)); if (neg) return n === d.sbind.length ? '% Entry not found' : ''; if (!d.ifs[a.i]) return at(6); d.sbind.push({ vlan: a.v, a: a.ip, ifn: a.i, mac: a.mac }); return ''; }
const pfx6 = (S, a, neg) => { const d = DV(S), l = d.pl6[a.n] ||= []; if (neg) { if (a.q == null && !a.act) delete d.pl6[a.n]; else d.pl6[a.n] = l.filter(x => a.q != null ? x.seq !== a.q : !(x.p === a.p.a && x.l === a.p.l)); return ''; } l.push({ seq: a.q || (l.length ? Math.max(...l.map(x => x.seq)) + 5 : 5), act: a.act, p: netOf(a.p.a, a.p.l), l: a.p.l, ge: a.ge, le: a.le }); l.sort((x, y) => x.seq - y.seq); return ''; };

// ================================================================ commandes d'exécution
const SH = f => (S, a) => f(S.L, DV(S), a, S) || '', seen = (k, f) => SH((L, d, a, S) => { X.ev(L, 'show', { d: S.rn, w: k, i: a.i || null, n: a.n || null }); return f(L, d, a, S); });
function doPing(S, a) {
  const L = S.L, d = DV(S), six = isV6(a.ip), n = a.r || 5; let src = null; if (isLL(a.ip) && !a.i) return { ask: 'Output Interface: ', then: x => { const i = normIf(x); return i && d.ifs[i] ? doPing(S, Object.assign({}, a, { i })) : '% Invalid interface. Use full interface name without spaces (e.g. GigabitEthernet0/0/1)'; } }; if (a.i) { src = X.srcOf(L, S.rn, a.ip, a.i); if (src == null) return '% Invalid source interface - IP not enabled or interface is down'; }
  const own = Object.values(d.ifs).some(i => i.ip === a.ip || i.v6.some(x => x.a === a.ip)), r = own ? { ok: true } : X.flow(L, S.rn, a.ip, { src, n, oif: a.i }); X.ev(L, 'ping', { d: S.rn, dst: lin(a.ip), ok: r.ok }); if (!r.ok && r.why === 'noroute' && !r.hops.length && six) return '% No valid route for destination';
  const m = 1 + X.hash(txt(a.ip)) % 4, c = r.unr && !r.self ? r.why === 'acl' ? six ? 'A' : 'U' : 'U' : '.', bad = six ? c.repeat(n) : c === 'U' ? 'U.'.repeat(n).slice(0, n) : '.'.repeat(n);
  return ['Type escape sequence to abort.', `Sending ${n}, 100-byte ICMP Echos to ${txt(a.ip)}, timeout is 2 seconds:`, ...(src != null ? [`Packet sent with a source address of ${txt(src)}${six ? '%' + longIf(a.i) : ' '}`] : []), r.ok ? '!'.repeat(n) : bad, `Success rate is ${r.ok ? 100 : 0} percent (${r.ok ? n : 0}/${n})${r.ok ? `, round-trip min/avg/max = ${m}/${m}/${m + 1} ms` : ''}`].join('\n');
}
// chemin suivi jusqu'à l'arrêt : sert à traceroute sur IOS et sous Linux
function trace(L, from, ip) { const r = X.flow(L, from, ip, { n: 1 }), H = (r.hops || []).slice(L.D[from].kind === 'host' ? 0 : 1); if (r.way === 'retour') H.pop(); return { r, H }; }
function doTrace(S, a) { const { r, H } = trace(S.L, S.rn, a.ip); X.ev(S.L, 'trace', { d: S.rn, dst: lin(a.ip), ok: r.ok }); const o = ['Type escape sequence to abort.', `Tracing the route to ${txt(a.ip)}`, ...(isV6(a.ip) ? [''] : ['VRF info: (vrf in name/id, vrf out name/id)'])]; H.forEach((h, k) => o.push(`  ${k + 1} ${txt(h.ip)} ${k + 1} msec ${k + 1} msec ${k + 2} msec`)); if (!r.ok) o.push(r.why === 'acl' && r.unr ? `  ${H.length + 1} ${txt(r.by)} !A  *  !A` : `  ${H.length + 1}  *  *  * \n  ${H.length + 2}  *  *  * `); return o.join('\n'); }
const cfgMsg = S => { if (!S.L.boot) X.emit(S.L, S.rn, '%SYS-5-CONFIG_I: Configured from console by console'); };
const leave = S => { if (S.mode === 'exec' || S.mode === 'priv') { S.mode = 'off'; return `\n${DV(S).host} con0 is now available\n\n\nPress RETURN to get started.`; } const m = S.mode === 'conf' ? 'priv' : 'conf'; if (m === 'priv') cfgMsg(S); return enter(S, m); };
const DBN = { rpf: 'IP CEF drops for RPF debugging is ', nd: 'ICMPv6 Neighbor Discovery events debugging is ', ntp: 'NTP packets debugging is ' };
const DBG = k => (S, a, neg) => { DV(S).dbg[k] = !neg; X.ev(S.L, 'debug', { d: S.rn, w: k, on: !neg }); if (k === 'ntp' && !neg && !S.L.boot) ntpDbg(S.L, S.rn); return DBN[k] + (neg ? 'off' : 'on'); };
function ntpDbg(L, n) { const d = L.D[n]; for (const a of d.ntp) { const r = X.flow(L, n, a, { pr: 'udp', dp: 123, sp: 123 }), out = X.lookup(L, d, a), i = out && d.ifs[out.ifn]; X.emit(L, n, `NTP message sent to ${txt(a)}, from interface '${out ? longIf(out.ifn) : 'NULL'}' (${i ? txt(isV6(a) ? (i.v6[0] || {}).a : i.ip) : '0.0.0.0'}).`, true); if (r.ok) X.emit(L, n, `NTP message received from ${txt(a)} on interface '${longIf(out.ifn)}' (${txt(isV6(a) ? (i.v6[0] || {}).a : i.ip)}).`, true); } }
function save(S, how) { const go = () => { const d = DV(S); d.start = X.runCfg(S.L, S.rn); d.saved = true; return 'Building configuration...\n[OK]'; }; return how === 'copy' ? { ask: 'Destination filename [startup-config]? ', then: go } : go(); }
const cfgOut = t => `Building configuration...\n\nCurrent configuration : ${t.length + 1180} bytes\n!\n${t}`;
const showRun = seen('run', (L, d, a, S) => a.i ? d.ifs[a.i] ? cfgOut(X.runIf(L, d, a.i) + '\nend') : INV : cfgOut(X.runCfg(L, S.rn)));
const wipe = l => l.ent.forEach(e => { delete e.hits; });
const needIf = f => (L, d, a, S) => d.ifs[a.i] ? f(L, d, a.i, S) : INV, sw = f => (L, d, a, S) => d.kind === 'sw' ? f(L, d, a, S) : NS();

let CM = null;
function build() {
  const SHOW = [
    ...C('show running-config [interface IF:i]', showRun), ...C('show startup-config', SH((L, d) => d.start || 'startup-config is not present')), ...C('show version', SH(show.version)), ...C('show clock', seen('clock', (L, d) => X.fmtClock(L, d))), ...C('show clock detail', seen('clock', (L, d) => `${X.fmtClock(L, d)}\n${d.sync != null ? 'Time source is NTP' : d.auth ? 'Time source is user configuration' : 'No time source'}${d.dst ? '\nSummer time starts 02:00:00 CET Sun Mar 28 2027\nSummer time ends 03:00:00 CEST Sun Oct 31 2027' : ''}`)),
    ...C('show ntp associations', seen('ntp', show.ntpA)), ...C('show ntp status', seen('ntp', show.ntpS)), ...C('show time-range [WORD:n]', seen('tr', (L, d, a) => show.tr(L, d, a.n))),
    ...C('show ip interface brief', SH(show.ipBrief)), ...C('show ip interface IF:i', seen('ipint', needIf(show.ipInt))), ...C('show ip route', seen('route', show.route)), ...C('show ip route IP:ip', seen('route', (L, d, a) => show.routeTo(L, d, a.ip))), ...C('show ip cef IP:ip', seen('cef', (L, d, a) => show.cef(L, d, a.ip))), ...C('show cef interface IF:i', seen('cefint', needIf(show.cefInt))), ...C('show ip traffic', seen('traffic', show.traffic)),
    ...C('show ip ospf neighbor', seen('ospf', show.ospfNb)), ...C('show ip bgp summary', seen('bgp', show.bgpSum)), ...C('show [ip] access-lists [WORD:n]', seen('acl', (L, d, a) => { const x = show.acl(L, d, a.n); return a.$ip ? x : [x, show.acl6(L, d, a.n)].filter(Boolean).join('\n'); })),
    ...C('show ipv6 interface brief', SH(show.v6Brief)), ...C('show ipv6 interface IF:i', seen('v6int', needIf(show.v6Int))), ...C('show ipv6 route', seen('route6', show.route6)), ...C('show ipv6 cef IP6:ip', seen('cef6', (L, d, a) => show.cef(L, d, a.ip))), ...C('show ipv6 neighbors', seen('nd', show.nd)), ...C('show ipv6 ospf neighbor', seen('ospf6', show.ospf6Nb)), ...C('show ospfv3 neighbor', seen('ospf6', show.ospf6Nb)), ...C('show ipv6 access-list [WORD:n]', seen('acl6', (L, d, a) => show.acl6(L, d, a.n))), ...C('show ipv6 traffic', seen('traffic6', show.traffic6)),
    ...C('show device-tracking database', seen('dtdb', sw((L, d) => show.dtDb(L, d)))), ...C('show device-tracking database interface IF:i', seen('dtdb', sw((L, d, a) => show.dtDb(L, d, b => b.ifn === a.i)))), ...C('show device-tracking database vlanid <1-4094:v>', seen('dtdb', sw((L, d, a) => show.dtDb(L, d, b => b.vlan === a.v)))), ...C('show device-tracking database address ANY46:ip', seen('dtdb', sw((L, d, a) => show.dtDb(L, d, b => b.a === a.ip)))),
    ...C('show device-tracking policies', seen('dtpol', sw((L, d) => show.dtPols(L, d)))), ...C('show device-tracking policies interface IF:i', seen('dtpol', sw((L, d, a) => show.dtPols(L, d, x => x.startsWith(a.i + ' '))))), ...C('show device-tracking policy WORD:n', seen('dtpol', sw((L, d, a) => show.dtPol(L, d, a.n)))), ...C('show device-tracking counters interface IF:i', seen('dtcnt', sw((L, d, a) => d.ifs[a.i] ? show.dtCnt(L, d, a.i) : INV))), ...C('show device-tracking messages', seen('dtmsg', sw(show.dtMsg))),
    ...C('show ipv6 nd raguard policy WORD:n', seen('rag', sw((L, d, a) => show.rag(L, d, a.n)))), ...C('show ipv6 dhcp guard policy WORD:n', seen('dhg', sw((L, d, a) => show.dhg(L, d, a.n)))), ...C('show ipv6 source-guard policy WORD:n', seen('sg', sw((L, d, a) => show.sg(L, d, a.n)))), ...C('show ipv6 snooping LINE:l', old('show ipv6 snooping')), ...C('show mac address-table', seen('mac', sw(show.mac))), ...C('show interfaces status', seen('ifst', sw(show.swStatus))),
    ...C('show logging', seen('log', (L, d) => show.log(d))), ...C('show debugging', SH((L, d) => show.debug(d))), ...C('show (ip protocols|ip arp|ip ospf|ip bgp|interfaces|vlan|platform|ipv6 protocols|ipv6 ospf|control-plane|users|line|processes) [LINE:l]', NS),
  ];
  const PING = [...C('ping [(ip|ipv6)] ANY46:ip [source IF:i] [repeat <1-1000:r>]', doPing), ...C('traceroute [(ip|ipv6)] ANY46:ip', doTrace)], TERM = C('terminal (length <0-512:n>|width <0-512:n>|monitor)', () => ''), out = C('(exit|logout)', leave);
  const exec = [...SHOW.filter(c => !/^(running|startup|logging|debugging)/.test((c.r[1] || {}).w)), ...PING, ...TERM, ...C('enable', S => { S.mode = 'priv'; return ''; }), ...out];
  const priv = [...SHOW, ...PING, ...TERM, ...C('enable', () => ''), ...C('disable', S => { S.mode = 'exec'; return ''; }), ...out, ...C('configure terminal', S => { enter(S, 'conf'); return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }), ...C('write [memory]', S => save(S)), ...C('copy running-config startup-config', S => save(S, 'copy')),
    ...C(`clock set WORD:t <1-31:d> {${MN.join('|')}:m} <1993-2035:y>`, clockSet), ...C('clear access-list counters [WORD:n]', (S, a) => { for (const [k, l] of Object.entries(DV(S).acl)) if (!a.n || a.n === k) wipe(l); return ''; }), ...C('clear ipv6 access-list [WORD:n]', (S, a) => { for (const [k, l] of Object.entries(DV(S).acl6)) if (!a.n || a.n === k) wipe(l); return ''; }), ...C('clear ipv6 neighbors', () => ''), ...C('clear ip traffic', S => ({ ask: 'Clear "show ip traffic" counters [confirm]', then: () => { Object.values(DV(S).ifs).forEach(i => { i.rc4 = [0, 0]; }); return ''; } })), ...C('clear logging', S => ({ ask: 'Clear logging buffer [confirm]', then: () => { DV(S).log = []; return ''; } })),
    ...C('debug ip cef drops rpf', DBG('rpf')), ...C('debug ipv6 nd', DBG('nd')), ...C('debug ntp packets', DBG('ntp')), ...C('undebug all', S => { DV(S).dbg = {}; return 'All possible debugging has been turned off'; }), ...C('debug all', S => { DV(S).dbg = {}; return 'All possible debugging has been turned off'; }, { noOnly: true }), ...C('(reload|clear counters|clear device-tracking|clear ip route|clear ospfv3|debug ip|debug ipv6|debug device-tracking|telnet|ssh) [LINE:l]', NS)];
  const end = C('exit', leave), set = (k, v0, f) => (S, a, n) => { DV(S)[k] = n ? v0 : f(a); return ''; };
  const conf = [...C('hostname WORD:n', set('host', 'Router', a => a.n)), ...C('interface IF:i', doInterface), ...C('interface range LINE:l', doRange), ...C('end', S => { cfgMsg(S); return enter(S, 'priv'); }), ...end,
    ...C('ip route IP:p IP:m (IF:i|IP:nh|IF:i IP:nh) [<1-255:ad>]', doRoute, { no: 4 }), ...C('ipv6 route PFX:pf (IF:i|IP6:nh|IF:i IP6:nh) [<1-254:ad>]', doRoute, { no: 3 }), ...C('ipv6 unicast-routing', (S, a, n) => { DV(S).r6 = !n; return ''; }),
    ...C('clock timezone WORD:n <0-23:h> [<0-59:m>]', set('tz', { n: 'UTC', o: 0 }, a => ({ n: a.n, o: a.h * 60 + (a.m || 0) })), { no: 2 }), ...C('clock summer-time WORD:n recurring [LINE:l]', set('dst', null, a => a.n), { no: 2 }), ...C('ntp server ANY46:a [prefer]', (S, a, n) => { const d = DV(S); d.ntp = d.ntp.filter(x => x !== a.a); if (!n) d.ntp.push(a.a); return ''; }, { no: 3 }), ...C('time-range WORD:n', (S, a, n) => { const d = DV(S); if (n) { delete d.tr[a.n]; return ''; } d.tr[a.n] ||= { abs: null, per: [] }; return enter(S, 'tr', a.n); }),
    ...C('ip access-list {standard|extended:t} WORD:n', (S, a, n) => acl(S, a.n, a.t === 'standard', n)), ...C('ip access-list resequence WORD:n <1-2147483647:a> <1-2147483647:b>', reseq), ...C('ipv6 access-list WORD:n', acl6), ...C(`access-list (<1-99:n>|<1300-1999:n>) {permit|deny:act} (any|host IP:sh|IP:s [IP:sw]) [log]`, NUM(true), { no: 2 }), ...aces('access-list (<100-199:n>|<2000-2699:n>)', A4, false, NUM(false), { no: 2 }), ...C('access-list <1-2699:n> remark LINE:rem', (S, a) => NUM(NUMOK(a.n, true))(S, a)),
    ...C('device-tracking policy WORD:n', pol('dt', 'dtp')), ...C('ipv6 nd raguard policy WORD:n', pol('rag', 'ragp')), ...C('ipv6 dhcp guard policy WORD:n', pol('dhg', 'dhgp')), ...C('ipv6 source-guard policy WORD:n', pol('sg', 'sgp')), ...C('device-tracking binding vlan <1-4094:v> ANY46:ip interface IF:i MAC:mac', staticBind, { no: 5 }), ...C('device-tracking logging (packet drop|theft)', (S, a, n) => { DV(S).dtlog[a.$theft ? 'theft' : 'drop'] = !n; return ''; }),
    ...C('ipv6 prefix-list WORD:n [seq <1-4294967294:q>] {permit|deny:act} PFX:p [ge <0-128:ge>] [le <0-128:le>]', pfx6, { no: 3 }), ...C('vlan configuration <1-4094:v>', (S, a) => { DV(S).vc[a.v] ||= {}; return enter(S, 'vlc', a.v); }), ...C('ipv6 snooping [LINE:l]', old('ipv6 snooping')), ...C('ipv6 nd inspection [LINE:l]', old('ipv6 nd inspection')),
    ...C('(router|vrf|vlan|line|username|aaa|logging|ntp|object-group|route-map|class-map|policy-map|control-plane|device-tracking tracking|ip prefix-list|ip dhcp|ip inspect|ipv6 router|ipv6 dhcp|snmp-server|zone) [LINE:l]', NS)];
  const iff = [...C('description LINE:l', I((i, a, n) => { i.desc = n ? '' : a.l; }), { no: 1 }), ...C('shutdown', I((i, a, n) => { i.shut = !n; })), ...C('ip address IP:ip IP:m', ipAddr, { no: 2 }), ...C('ipv6 address (PFX:p [eui-64]|IP6:a link-local)', v6Addr, { no: 2 }), ...C('ipv6 enable', L3((i, a, n) => { i.en6 = !n; })), ...C('ipv6 mtu <1280-9216:m>', L3((i, a, n) => { i.mtu6 = n ? 1500 : a.m; }), { no: 2 }),
    ...C('ip access-group WORD:n {in|out:w}', grp(false)), ...C('ipv6 traffic-filter WORD:n {in|out:w}', grp(true)), ...C('ip unreachables', L3((i, a, n) => { i.unr = !n; })), ...C('ipv6 unreachables', L3((i, a, n) => { i.unr6 = !n; })), ...C('ipv6 dhcp relay destination IP6:a', L3((i, a, n) => { i.rly6 = n ? null : a.a; }), { no: 4 }),
    ...C('ip verify unicast source reachable-via {rx|any:m} [allow-default] [allow-self-ping] [(<1-199:acl>|<1300-2699:acl>)]', verify(false), { no: 4 }), ...C('ipv6 verify unicast source reachable-via {rx|any:m} [allow-default] [allow-self-ping] [WORD:acl]', verify(true), { no: 4 }), ...C('ip verify unicast reverse-path [LINE:l]', NS),
    ...C('switchport mode access', I(i => i.l2 ? '' : INV)), ...C('switchport access vlan <1-4094:v>', I((i, a, n) => { if (!i.l2) return INV; i.vlan = n ? 1 : a.v; return ''; }), { no: 2 }), ...C('device-tracking [attach-policy WORD:n]', attach('dt'), { no: 1 }), ...C('ipv6 nd raguard [attach-policy WORD:n]', attach('rag'), { no: 3 }), ...C('ipv6 dhcp guard [attach-policy WORD:n]', attach('dhg'), { no: 3 }), ...C('ipv6 source-guard [attach-policy WORD:n]', attach('sg'), { no: 2 }), ...C('ipv6 snooping [LINE:l]', old('ipv6 snooping')), ...C('ipv6 nd inspection [LINE:l]', old('ipv6 nd inspection')),
    ...C('(switchport|spanning-tree|ip ospf|ospfv3|ipv6 ospf|ipv6 nd|ip helper-address|ip nat|ip policy|ip mtu|mtu|speed|duplex|ip verify source|ipv6 destination-guard) [LINE:l]', NS), ...end];
  const SQ = '[<1-2147483647:seq>]', std = [...C(SQ + ' {permit|deny:act} (any|host IP:sh|IP:s [IP:sw]) [log]', ACE(true)), ...C('<1-2147483647:seq>', ACE(true), { noOnly: true }), ...C(SQ + ' remark LINE:rem', ACE(true)), ...end], ext = [...aces(SQ, A4, false, ACE(false)), ...C('<1-2147483647:seq>', ACE(false), { noOnly: true }), ...C(SQ + ' remark LINE:rem', ACE(false)), ...end];
  const a6 = [...aces('[sequence <1-4294967294:seq>]', A6, true, ACE6, {}, ' [sequence <1-4294967294:sq2>]'), ...C('sequence <1-4294967294:seq>', ACE6, { noOnly: true }), ...C('[sequence <1-4294967294:seq>] remark LINE:rem', ACE6), ...end];
  const DAT = k => `HM:${k}t <1-31:${k}j> {${MN.join('|')}:${k}m} <1993-2035:${k}y>`, tr = [...C(`periodic {daily|weekdays|weekend|${DP}:d} [{${DP}:d2} [{${DP}:d3} [{${DP}:d4} [{${DP}:d5}]]]] HM:a to [{${DP}:to}] HM:b`, periodic), ...C(`absolute (start ${DAT('s')} [end ${DAT('e')}]|end ${DAT('e')})`, absol, { no: 1 }), ...end];
  const dtp = [...C('trusted-port', PV((p, a, n) => { p.trust = !n; })), ...C('device-role {node|switch:r}', PV((p, a, n) => { p.role = n ? 'node' : a.r; }), { no: 1 }), ...C('security-level {glean|guard|inspect:l}', PV((p, a, n) => { p.lvl = n ? 'guard' : a.l; }), { no: 1 }), ...C('limit address-count <1-32000:n>', PV((p, a, n) => { p.lim = n ? null : a.n; }), { no: 2 }), ...C('tracking {enable|disable:t}', PV((p, a, n) => { p.trk = n ? null : a.t; }), { no: 1 }), ...C('(protocol|prefix-glean|data-glean|destination-glean|medium-type-wireless) [LINE:l]', NS), ...end];
  const ragp = [...C('device-role {host|router:r}', PV((p, a, n) => { p.role = n ? 'host' : a.r; }), { no: 1 }), ...C('trusted-port', PV((p, a, n) => { p.trust = !n; })), ...C('router-preference maximum {high|low|medium:p}', PV((p, a, n) => { p.pref = n ? null : a.p; }), { no: 2 }), ...C('match ra prefix-list WORD:l', PV((p, a, n) => { p.pl = n ? null : a.l; }), { no: 3 }), ...C('(device-role monitor|device-role switch|hop-limit|managed-config-flag|other-config-flag|match) [LINE:l]', NS), ...end];
  const dhgp = [...C('device-role {client|server:r}', PV((p, a, n) => { p.role = n ? 'client' : a.r; }), { no: 1 }), ...C('trusted-port', PV((p, a, n) => { p.trust = !n; })), ...C('(match|preference) LINE:l', NS), ...end], sgp = [...C('trusted', PV((p, a, n) => { p.trust = !n; })), ...C('permit link-local', PV((p, a, n) => { p.ll = !n; })), ...C('deny global-autoconf', PV((p, a, n) => { p.noauto = !n; })), ...C('validate address', (S, a, n) => n ? NS() : ''), ...C('validate prefix', NS), ...end];
  const vlc = [...C('device-tracking [attach-policy WORD:n]', attach('dt'), { no: 1 }), ...C('ipv6 nd raguard [attach-policy WORD:n]', attach('rag'), { no: 3 }), ...C('ipv6 dhcp guard [attach-policy WORD:n]', attach('dhg'), { no: 3 }), ...end];
  return { exec, priv, conf, if: iff, ifr: iff, vlc, std, ext, a6, tr, dtp, ragp, dhgp, sgp };
}
const list = m => (CM ||= build())[m] || [];

// ================================================================ exécution d'une ligne
const norm = o => o == null ? { out: '' } : typeof o === 'string' ? { out: o } : o;
function iosExec(S, line) {
  const L = S.L; line = String(line || ''); if (S.pending) { const f = S.pending; S.pending = null; return finish(S, norm(f(line.trim()))); } if (S.mode === 'off') { S.mode = 'exec'; return { out: '' }; }
  const cut = /^\s*(do\s+)?sh/i.test(line) ? splitPipe(line) : [line], [cmd, ...ps] = cut; let t = tokenize(cmd); if (!t.length || t[0][0] === '!') return { out: '' }; const mode = S.mode, d = DV(S);
  if (isCfg(mode) && t[0].toLowerCase() === 'do' && t.length > 1) { const sv = [S.mode, S.ifn, S.x]; S.mode = 'priv'; const r = iosExec(S, line.replace(/^\s*do\s+/i, '')); if (S.mode === 'priv') [S.mode, S.ifn, S.x] = sv; if (r.out) r.out = r.out.replace(/^ *\^/m, m => ' '.repeat(Math.max(0, iosPrompt(S).length - (d.host.length + 1) + 3)) + m); return r; }
  let neg = false, off = 0; if (t[0].toLowerCase() === 'no' && (isCfg(mode) || (t[1] && /^deb/i.test(t[1])))) { neg = true; t = t.slice(1); off = 1; if (!t.length) return { out: INC }; } if (/^un(d|de|deb|debu|debug)$/i.test(t[0]) && t.length > 1 && !/^al/i.test(t[1])) { neg = true; t = ['debug', ...t.slice(1)]; }
  let m = match(list(mode), t, neg); if (m.err && isCfg(mode) && mode !== 'conf') { const r = match(list('conf'), t, neg); if (!r.err) { enter(S, 'conf'); m = r; } else if (r.err !== 'inv' || (r.pos || 0) > (m.pos || 0)) { if (m.err === 'inv') m = r; } }
  if (m.err === 'amb') return { out: `% Ambiguous command:  "${line.trim()}"` }; if (m.err === 'inc') return { out: INC }; if (m.err) return { out: caret(S, cmd, m.pos + off) };
  if (!L.boot) X.ev(L, 'cmd', { d: S.rn, cmd: (neg ? 'no ' : '') + m.w.join(' ') });
  let o = m.c.f(S, m.a, neg); if (o && o.inv) o = caret(S, cmd, Math.min(t.length - 1, o.k || 1) + off); o = norm(o); if (ps.length && o.out) o.out = pipes(o.out, ps);
  const w = m.c.w0; if (!L.boot && (isCfg(mode) || w === 'clock')) { if (isCfg(mode) && w !== 'exit' && w !== 'end' && !/^\[Simul/.test(o.out || '')) d.saved = false; X.compute(L); } return finish(S, o);
}
function finish(S, o) { if (o.then) S.pending = o.then; const r = { out: o.out || '' }; if (o.ask) r.ask = o.ask; return r; }

// ================================================================ aide « ? » et complétion
const DESC = { show: 'Show running system information', configure: 'Enter configuration mode', terminal: 'Configure from the terminal', enable: 'Turn on privileged commands', disable: 'Turn off privileged commands', exit: 'Exit from the current mode', end: 'Exit from configure mode', ping: 'Send echo messages', traceroute: 'Trace route to destination', clear: 'Reset functions', debug: 'Debugging functions (see also \'undebug\')', undebug: 'Disable debugging functions', write: 'Write running configuration to memory', copy: 'Copy from one file to another', clock: 'Manage the system clock', logout: 'Exit from the EXEC',
  interface: 'Select an interface to configure', hostname: 'Set system\'s network name', ip: 'Global IP configuration subcommands', ipv6: 'Global IPv6 configuration commands', 'access-list': 'Add an access list entry', 'time-range': 'Define time range entries', ntp: 'Configure NTP', 'device-tracking': 'Configure device-tracking', vlan: 'Vlan commands', set: 'Set the time and date', timezone: 'Configure time zone', 'summer-time': 'Configure summer (daylight savings) time', recurring: 'Configure recurring summer time',
  permit: 'Specify packets to forward', deny: 'Specify packets to reject', remark: 'Access list entry comment', any: 'Any source host', host: 'A single source host', eq: 'Match only packets on a given port number', neq: 'Match only packets not on a given port number', gt: 'Match only packets with a greater port number', lt: 'Match only packets with a lower port number', range: 'Match only packets in the range of port numbers', established: 'Match established connections', log: 'Log matches against this entry', standard: 'Standard Access List', extended: 'Extended Access List', resequence: 'Resequence Access List', sequence: 'Sequence number for this entry',
  tcp: 'Transmission Control Protocol', udp: 'User Datagram Protocol', icmp: 'Internet Control Message Protocol', 'nd-na': 'Neighbor discovery neighbor advertisements', 'nd-ns': 'Neighbor discovery neighbor solicitations', 'packet-too-big': 'Packet too big', 'router-advertisement': 'Neighbor discovery router advertisements', 'router-solicitation': 'Neighbor discovery router solicitations', 'echo-request': 'Echo request (ping)', 'echo-reply': 'Echo reply', echo: 'Echo (ping)',
  'access-group': 'Specify access control for packets', 'traffic-filter': 'Access control list for packets', in: 'inbound packets', out: 'outbound packets', verify: 'Enable per packet validation', unicast: 'Enable per packet validation for unicast', source: 'Validation of source address', 'reachable-via': 'Specify reachability check to apply to the source address', rx: 'Source is reachable via interface on which packet was received', 'allow-default': 'Allow default route to match when checking source address', 'allow-self-ping': 'Allow router to ping itself (opens vulnerability in verification)', unreachables: 'Enable sending ICMP Unreachable messages', shutdown: 'Shutdown the selected interface', description: 'Interface specific description', address: 'Set the address of an interface', mtu: 'Set IPv6 Maximum Transmission Unit',
  periodic: 'periodic time and date', absolute: 'absolute time and date', daily: 'Every day of the week', weekdays: 'Monday thru Friday', weekend: 'Saturday and Sunday', to: 'ending day and time',
  policy: 'Configure a policy', 'attach-policy': 'Apply a policy to the interface', 'trusted-port': 'setup trusted port', 'device-role': 'Sets the role of the device attached to the port', 'security-level': 'setup security level', glean: 'glean addresses passively', guard: 'inspect and drop un-authorized messages (default)', inspect: 'glean and Validate message', limit: 'Specifies a limit', tracking: 'Override default tracking behavior', trusted: 'Allow all data traffic', raguard: 'Configure RA guard policy', 'source-guard': 'Configure IPv6 Source guard policy', binding: 'Configure device-tracking static binding', logging: 'Configure logging', router: 'Attached device is a router', server: 'Attached device is a DHCP server', client: 'Attached device is a DHCP client',
  database: 'Show binding table', policies: 'Show policies applied', counters: 'Show counters', messages: 'Show message activity', 'access-lists': 'List access lists', 'running-config': 'Current operating configuration', 'startup-config': 'Contents of startup configuration', 'show>ip': 'IP information', 'show>ipv6': 'IPv6 information', 'show>clock': 'Display the system clock', 'show>interface': 'Interface status', do: 'To run exec commands in config mode', no: 'Negate a command or set its defaults' };
function options(S, line) {
  const ends = /\s$/.test(line) || line === ''; let t = tokenize(line), l = list(S.mode); const o = new Map(); if (isCfg(S.mode) && t[0] && /^do$/i.test(t[0]) && (t.length > 1 || ends)) { t = t.slice(1); l = list('priv'); } if (t[0] && /^no$/i.test(t[0]) && (t.length > 1 || ends)) t = t.slice(1);
  const pre = ends ? t : t.slice(0, -1), part = ends ? '' : (t[t.length - 1] || '').toLowerCase(); let st = l.map(c => ({ c, r: c.r, sk: 0 }));
  for (let k = 0; k < pre.length; k++) { const nx = []; let ex = false; for (const s of st) { if (s.sk) { nx.push({ c: s.c, r: s.r, sk: 0 }); continue; } const e = s.r[0], r = e && test(e, pre[k], pre[k + 1]); if (!r) continue; if (r.ex) ex = true; for (const q of r.line ? [s.r] : open(s.r.slice(1))) nx.push({ c: s.c, r: q, sk: r.two ? 1 : 0, ex: r.ex }); } st = ex ? nx.filter(s => s.ex) : nx; }
  for (const s of st) { const e = s.r[0]; if (!e) { if (!part && !s.c.noOnly) o.set('<cr>', ''); continue; } if (e.t === 'kw') { if (e.w.startsWith(part)) o.set(e.w, DESC[(pre[0] ? s.c.w0 + '>' : '') + e.w] || DESC[e.w] || ''); } else if (e.t === 'alt') e.o.forEach(w => { if (w.startsWith(part)) o.set(w, DESC[w] || ''); }); else if (!part) { if (e.t === 'IF') ['GigabitEthernet', ...(DV(S).kind === 'sw' ? ['Vlan'] : ['TenGigabitEthernet']), 'Loopback'].forEach(w => o.set(w, w === 'Vlan' ? 'Catalyst Vlans' : w === 'Loopback' ? 'Loopback interface' : 'IEEE 802.3')); else o.set(e.h, { IP: 'IP address', IP6: 'IPv6 address', PFX: 'IPv6 prefix', MAC: '48-bit hardware address', HM: 'Time', num: 'Value' }[e.t] || ''); } }
  if (!pre.length && isCfg(S.mode)) for (const w of ['do', 'no']) if (w.startsWith(part)) o.set(w, DESC[w]); return o;
}
function iosHelp(S, line) { const o = options(S, line); if (!o.size) return '% Unrecognized command'; const k = [...o.keys()].sort((a, b) => (a === '<cr>') - (b === '<cr>') || a.localeCompare(b)), w = Math.max(...k.map(x => x.length)) + 2; return (/\s$/.test(line) || line === '') ? k.map(x => '  ' + x.padEnd(w) + (o.get(x) || '')).join('\n') : k.join('  '); }
function iosComplete(S, line) {
  if (/\s$/.test(line) || !line.trim()) return null; const t = tokenize(line), last = t[t.length - 1], head = line.slice(0, line.length - last.length), o = [...options(S, line).keys()].filter(k => !/^[<A-Z]/.test(k));
  if (o.length === 1) return head + o[0] + ' '; const n = normIf(last); if (n && /\d/.test(last) && DV(S).ifs[n]) return head + longIf(n) + ' ';
  if (o.length > 1) { const c = o.reduce((a, x) => { let k = 0; while (k < a.length && a[k] === x[k]) k++; return a.slice(0, k); }); if (c.length > last.length) return head + c; } return null;
}

// ================================================================ postes et serveurs Debian
const HCMD = ['ping', 'traceroute', 'curl', 'dig', 'nc', 'nping', 'tcpdump', 'ssh', 'ip', 'resolvectl', 'networkctl', 'date', 'clear', 'help', 'hostname', 'exit'], HELP = `Outils disponibles : ping [-6] [-c n] CIBLE, traceroute CIBLE, curl [-4|-6] [-I] https://NOM/, dig NOM [AAAA] [@SERVEUR],
nc -zv [-u] CIBLE PORT, ssh CIBLE, ip [-6] address | route | neigh, resolvectl dns, sudo networkctl renew eth0, date,
sudo nping --tcp -p PORT [--source-ip ADRESSE] CIBLE (essai d'usurpation, sur ton propre réseau), sudo tcpdump -n (paquets reçus)`;
const hostSession = (L, n) => { L.R[n] = L.R[n] || { out: [] }; return { L, rn: n, kind: 'sh', noHelpKey: true, mode: 'exec' }; };
const bare = s => String(s || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^.*@/, '').replace(/^\[(.+)\](:\d+)?$/, '$1').replace(/^([^:]+):\d+$/, '$1').replace(/%.*$/, '');
// cible : une adresse, ou un nom à résoudre ; fam = 4, 6 ou rien (IPv6 d'abord)
function target(L, n, s, fam) { const b = bare(s), a = X.addr(b); if (a != null) return { a, l: [a], nm: null }; const r = X.resolve(L, n, b), l = r.why ? [] : [fam !== 4 && r.a6, fam !== 6 && r.a4].filter(x => x != null && x !== false); if (isV6(l[0]) && fam !== 6 && !(L.c.h6[n] && L.c.h6[n].a.length)) l.shift(); return { a: l[0], l, nm: b, why: r.why || (l.length ? null : 'nodata') }; }
const failTxt = r => r.why === 'closed' ? 'Connection refused' : r.why === 'noaddr' || r.why === 'nogw' ? 'Network is unreachable' : (r.why === 'nd' || r.why === 'noarp') && r.self ? 'No route to host' : r.unr && r.way === 'aller' && !r.self ? r.why === 'acl' ? 'Permission denied' : 'No route to host' : 'Connection timed out';
function hostExec(S, line) {
  const L = S.L, n = S.rn, h = L.D[n], sudo = /^\s*sudo\s/.test(line), t = tokenize(line.replace(/^\s*sudo\s+/, '')); if (!t.length) return { out: '' }; const c = t[0], z = L.c.h6[n], args = t.slice(1).filter(x => !x.startsWith('-')), opt = k => { const i = t.indexOf(k); return i > 0 ? t[i + 1] : null; }, fam = t.includes('-6') ? 6 : t.includes('-4') ? 4 : null, last = t[t.length - 1];
  const T = s => { const r = target(L, n, s, fam); r.bad = r.a == null ? r.why === 'nodata' ? 'Address family for hostname not supported' : r.why === 'nx' ? 'Name or service not known' : 'Temporary failure in name resolution' : null; return r; };
  if (c === 'clear') return { clear: true }; if (c === 'hostname') return { out: n }; if (c === 'exit') return { out: 'logout' }; if (c === 'help') return { out: HELP }; if (c === 'date') return { out: X.hostDate(L) };
  if (c === 'networkctl') { if (!sudo) return { out: 'Failed to renew dynamic configuration of interface eth0: Interactive authentication required.' }; X.compute(L); X.ev(L, 'renew', { d: n }); return { out: '' }; }
  if (c === 'resolvectl') { const d = z && z.dns != null ? z.dns : h.dns; return { out: `Global:\nLink 2 (eth0):${d != null ? ' ' + lin(d) : ''}` }; }
  if (c === 'ip') {
    const w = t.find((x, i) => i && !x.startsWith('-')) || '', six = fam === 6; if (/^a/.test(w)) return { out: [`2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 state UP`, `    link/ether ${h.mac.replace(/\./g, '').match(/../g).join(':')}`, ...(h.ip != null && !six ? [`    inet ${n2ip(h.ip)}/${h.l} scope global eth0`] : []), ...(z ? [...z.a.map(a => `    inet6 ${l6(a)}/${z.dh ? 128 : 64} scope global${h.a6 ? '' : ' dynamic'}`), `    inet6 ${l6(z.ll)}/64 scope link`] : [])].join('\n') };
    if (/^r/.test(w)) { X.ev(L, 'iproute', { d: n, six }); return { out: six ? z ? [...[...new Set(z.a.map(a => X.net6(a, 64)))].map(p => `${l6(p)}/64 dev eth0 proto ${h.a6 ? 'kernel' : 'ra'} metric 256 pref medium`), 'fe80::/64 dev eth0 proto kernel metric 256 pref medium', ...z.gw.map(g => `default via ${l6(g.ip)} dev eth0 proto ${g.from ? 'ra' : 'static'} metric 1024 pref ${g.pref}`)].join('\n') : '' : [h.gw != null ? `default via ${n2ip(h.gw)} dev eth0` : '', h.ip != null ? `${n2ip(netOf(h.ip, h.l))}/${h.l} dev eth0 proto kernel scope link src ${n2ip(h.ip)}` : ''].filter(Boolean).join('\n') }; }
    if (/^n/.test(w)) { const s = X.hostSeg(L, n), o = []; if (z) for (const g of z.gw) { const r = X.hop(L, s, n, n, g.ip, { s: z.ll, d: g.ip }, 0), w1 = r.o && L.D[r.o.d]; o.push(`${l6(g.ip)} dev eth0 ${r.o ? `lladdr ${(X.isDev(w1) ? X.ifMac(w1, r.o.i) : w1.mac).replace(/\./g, '').match(/../g).join(':')} router REACHABLE` : ' router FAILED'}`); } if (h.gw != null) { const r = X.owners(L, s, h.gw, n)[0]; o.push(`${n2ip(h.gw)} dev eth0 ${r ? `lladdr ${X.ifMac(L.D[r.d], r.i).replace(/\./g, '').match(/../g).join(':')} REACHABLE` : 'FAILED'}`); } return { out: o.join('\n') }; } return { out: 'Usage: ip [ -6 ] { address | route | neigh }' };
  }
  if (c === 'ping' || c === 'ping6') {
    const k = +opt('-c') || 4, q = T(last), cnt = Math.min(20, k); if (t.length < 2) return { out: 'ping: usage error: Destination address required' }; if (q.bad) return { out: `ping: ${bare(last)}: ${q.bad}` }; const r = X.flow(L, n, q.a, { n: cnt }), a = lin(q.a), six = isV6(q.a); X.ev(L, 'ping', { d: n, dst: a, ok: r.ok }); if (r.why === 'noaddr' || r.why === 'nogw') return { out: 'ping: connect: Network is unreachable' };
    const o = [`PING ${q.nm || a}${six ? '' : ` (${a})`} 56${six ? '' : '(84)'} data bytes`], bad = !r.ok && r.way === 'aller' && (r.unr || r.self) && r.why !== 'sg'; for (let i = 1; i <= cnt; i++) if (r.ok) o.push(`64 bytes from ${a}: icmp_seq=${i} ttl=${64 - r.hops.length + 1} time=${(0.4 + r.hops.length * 0.5 + (X.hash(a + i) % 30) / 100).toFixed(2)} ms`); else if (bad) o.push(r.self ? `From ${lin(r.src)} icmp_seq=${i} Destination ${six ? 'unreachable: Address unreachable' : 'Host Unreachable'}` : `From ${lin(r.by)} icmp_seq=${i} ${six ? 'Destination unreachable: ' + (r.why === 'acl' ? 'Administratively prohibited' : r.why === 'noroute' ? 'No route' : 'Address unreachable') : r.why === 'acl' ? 'Packet filtered' : 'Destination Host Unreachable'}`);
    return { out: o.concat('', `--- ${q.nm || a} ping statistics ---`, `${cnt} packets transmitted, ${r.ok ? cnt : 0} received, ${bad ? `+${cnt} errors, ` : ''}${r.ok ? 0 : 100}% packet loss, time ${(cnt - 1) * 1001}ms`).join('\n') };
  }
  if (c === 'traceroute') { const q = T(last); if (q.bad) return { out: `${bare(last)}: ${q.bad}` }; const { r, H } = trace(L, n, q.a), o = [`traceroute to ${q.nm || lin(q.a)} (${lin(q.a)}), 30 hops max, 80 byte packets`]; X.ev(L, 'trace', { d: n, dst: lin(q.a), ok: r.ok }); H.forEach((x, k) => o.push(` ${k + 1}  ${lin(x.ip)}  ${(0.4 + k * 0.6).toFixed(3)} ms`)); if (!r.ok) o.push(r.why === 'acl' && r.unr ? ` ${H.length + 1}  ${lin(r.by)}  0.812 ms !X` : ` ${H.length + 1}  * * *\n ${H.length + 2}  * * *`); return { out: o.join('\n') }; }
  if (c === 'curl' || c === 'nc' || c === 'ssh') {
    const url = c === 'curl' ? args.find(x => /[.:]/.test(x)) : c === 'nc' ? args[0] : last, udp = c === 'nc' && t.some(x => /^-\w*u/.test(x)); if (!url || (c === 'nc' && args.length < 2)) return { out: { curl: 'curl: try \'curl --help\' for more information', nc: 'usage: nc -zv [-u] CIBLE PORT', ssh: 'usage: ssh [user@]hostname' }[c] }; const q = T(url), port = c === 'nc' ? +args[1] : c === 'ssh' ? 22 : /^http:/.test(url) || !/^https/.test(url) ? 80 : 443, b = bare(url); if (!(port > 0 && port < 65536)) return { out: 'nc: port number invalid: ' + args[1] };
    if (q.bad) return { out: c === 'curl' ? `curl: (6) Could not resolve host: ${b}` : c === 'ssh' ? `ssh: Could not resolve hostname ${b}: ${q.bad}` : `nc: getaddrinfo for host "${b}" port ${port}: ${q.bad}` }; let r, a; for (a of q.l) { r = X.flow(L, n, a, { pr: udp ? 'udp' : 'tcp', dp: port, big: true, n: 4 }); X.ev(L, 'tcp', { d: n, dst: lin(a), name: q.nm, port, udp, ok: r.ok && (c !== 'curl' || r.data !== false), why: r.why || null, at: r.at, src: lin(r.src) }); if (r.ok) break; }
    const A = lin(a); if (c === 'nc') return { out: r.ok ? `Connection to ${A} ${port} port [${udp ? 'udp' : 'tcp'}/*] succeeded!` : `nc: connect to ${A} port ${port} (${udp ? 'udp' : 'tcp'}) failed: ${failTxt(r)}` }; if (c === 'ssh') return { out: r.ok ? `quentin@${b}: Permission denied (publickey).` : `ssh: connect to host ${A} port 22: ${failTxt(r)}` };
    if (!r.ok) return { out: `curl: (${failTxt(r) === 'Connection timed out' ? 28 : 7}) Failed to connect to ${b} port ${port} after ${failTxt(r) === 'Connection timed out' ? 10002 : 3} ms: ${failTxt(r) === 'Connection timed out' ? 'Timeout was reached' : 'Could not connect to server'}` }; if (r.data === false) return { out: `*   Trying ${isV6(a) ? `[${A}]` : A}:${port}...\n* Connected to ${b} (${A}) port ${port}\ncurl: (28) Operation timed out after 10002 milliseconds with 0 bytes received` };
    return { out: t.some(x => /^-\w*I/.test(x)) ? `HTTP/1.1 200 OK\nServer: nginx\nX-Served-By: ${r.at}\nX-Client: ${lin(r.src)}` : `<title>${r.at}</title>` };
  }
  if (c === 'dig') { const srv = t.find(x => x[0] === '@'), nm = args.find(x => x[0] !== '@' && !/^(A|AAAA)$/i.test(x) && !x.startsWith('+')), aa = t.some(x => /^AAAA$/i.test(x)); if (!nm) return { out: 'Usage: dig NOM [A|AAAA] [@SERVEUR]' }; const sv = srv ? X.addr(srv.slice(1)) : null, keep = [h.dns, z && z.dns]; if (sv != null) { h.dns = sv; if (z) z.dns = sv; } const r = X.resolve(L, n, nm), d = z && z.dns != null ? z.dns : h.dns; [h.dns] = keep; if (z) z.dns = keep[1]; X.ev(L, 'dig', { d: n, name: nm, ok: !r.why }); if (d == null) return { out: ';; ->>HEADER<<- opcode: QUERY, status: SERVFAIL\n;; (aucun serveur DNS : cette machine lit son fichier /etc/hosts)' }; if (r.why === 'timeout') return { out: `;; communications error to ${lin(d)}#53: timed out\n;; no servers could be reached` }; const v = r.why ? null : aa ? r.a6 : r.a4; return { out: [`;; ->>HEADER<<- opcode: QUERY, status: ${r.why === 'nx' ? 'NXDOMAIN' : 'NOERROR'}`, ...(v != null ? ['', ';; ANSWER SECTION:', `${nm}.  300  IN  ${aa ? 'AAAA' : 'A'}  ${lin(v)}`] : []), '', `;; SERVER: ${lin(d)}#53(${lin(d)}) (UDP)`].join('\n') }; }
  if (c === 'nping') {
    if (!sudo) return { out: 'Mode TCP requires root privileges.' }; const q = T(last), s = opt('--source-ip'), src = s ? X.addr(s) : null, port = +opt('-p') || 80, k = +opt('-c') || 3, u = t.includes('--udp'); if (q.bad || (s && src == null) || (src != null && isV6(src) !== isV6(q.a))) return { out: 'Usage: sudo nping --tcp|--udp -p PORT [--source-ip ADRESSE] CIBLE' };
    const from = src != null ? src : X.srcOf(L, n, q.a); if (from == null) return { out: 'nping: Network is unreachable' }; const pk = { pr: u ? 'udp' : 'tcp', s: from, d: q.a, sp: 44321, dp: port, ty: 0, ack: false }, r = X.walk(L, n, pk, k), got = r.ok && L.D[r.at], back = src == null && r.ok && X.flow(L, n, q.a, { pr: pk.pr, dp: port, n: 0 }).ok; if (got && got.kind === 'host') { got.seen.push({ s: lin(from), d: lin(q.a), pr: pk.pr, sp: 44321, dp: port, n: k }); if (got.seen.length > 20) got.seen.shift(); } X.ev(L, 'nping', { d: n, src: lin(from), dst: lin(q.a), port, got: !!r.ok, why: r.why || null });
    const o = ['Starting Nping 0.7.95 ( https://nmap.org/nping )']; for (let i = 0; i < k; i++) { o.push(`SENT (${(0.03 + i).toFixed(4)}s) ${u ? 'UDP' : 'TCP'} ${lin(from)}:44321 > ${lin(q.a)}:${port}${u ? '' : ' S'} ttl=64`); if (back) o.push(`RCVD (${(0.032 + i).toFixed(4)}s) ${u ? 'UDP' : 'TCP'} ${lin(q.a)}:${port} > ${lin(from)}:44321${u ? '' : ' SA'} ttl=62`); } return { out: o.concat(' ', `Raw packets sent: ${k} (${k * 40}B) | Rcvd: ${back ? k : 0} (${back ? k * 44 : 0}B) | Lost: ${back ? 0 : k} (${back ? '0.00' : '100.00'}%)`).join('\n') };
  }
  if (c === 'tcpdump') { if (!sudo) return { out: 'tcpdump: eth0: You don\'t have permission to perform this capture on that device' }; X.ev(L, 'tcpdump', { d: n }); return { out: ['tcpdump: listening on eth0, link-type EN10MB (Ethernet), snapshot length 262144 bytes', ...h.seen.slice(-8).map(s => `${s.s.includes(':') ? 'IP6' : 'IP'} ${s.s}.${s.sp} > ${s.d}.${s.dp}: ${s.pr === 'tcp' ? 'Flags [S], seq 0, length 0' : 'UDP, length 48'}${s.n > 1 ? `   (x${s.n})` : ''}`), `${h.seen.length} packets captured`].join('\n') }; }
  return { out: `-bash: ${c}: command not found` };
}

// ================================================================ adaptateur commun aux deux types de terminaux
const session = (L, n) => X.isDev(L.D[n]) ? iosSession(L, n) : hostSession(L, n), prompt = S => S.kind === 'ios' ? iosPrompt(S) : `quentin@${S.rn}:~$ `, exec = (S, l) => S.kind === 'ios' ? iosExec(S, l) : hostExec(S, String(l || ''));
function complete(S, l) {
  if (S.kind === 'ios') return S.mode === 'off' ? null : iosComplete(S, l); const t = tokenize(l); if (/\s$/.test(l) || !t.length) return null; const w = t[t.length - 1], head = l.slice(0, l.length - w.length), o = (t.length === 1 || (t.length === 2 && t[0] === 'sudo') ? HCMD.concat('sudo') : Object.keys(S.L.names).flatMap(x => [x, 'https://' + x + '/'])).filter(x => x.startsWith(w));
  if (o.length === 1) return head + o[0] + ' '; if (o.length > 1) { const p = o.reduce((a, x) => { let k = 0; while (k < a.length && a[k] === x[k]) k++; return a.slice(0, k); }); if (p.length > w.length) return head + p; } return null;
}
const help = (S, l) => S.kind === 'ios' && S.mode !== 'off' ? iosHelp(S, l) : '';
function classify(t) {
  if (/%(SEC-6.*denied|IPV6_ACL-6.*denied|SISF-4|OSPF(v3)?-5-ADJCHG.*DOWN|BGP-3|BGP-5-ADJCHANGE.*Down|NTP-4)/.test(t)) return 'err'; if (/^[*.]?\w{3} +\d+ [\d:.]+: %/.test(t)) return 'log'; if (/^[*.]?\w{3} +\d+ [\d:.]+: (CEF|ICMPv6|NTP)/.test(t)) return 'dbg'; if (/^\[Simulateur/.test(t)) return 'log';
  if (/^!+$|^Success rate is (100|80) percent|succeeded!$|^HTTP\/1\.1 200|, 0% packet loss|^RCVD /.test(t)) return 'okk'; if (/^(\.+|A+|(U\.)+U?|U+)$|^Success rate is 0 percent|100% packet loss|^curl: \(|failed: |^ssh: connect|communications error|FAILED$|INCMP/.test(t)) return 'err'; return null;
}

// ================================================================ onglets et topologie
// adresse IPv6 abrégée pour le schéma : le préfixe commun d'Aurora est remplacé par « … »
const brief6 = a => { const t = l6(a).replace(/^2001:db8:/, '…'), g = t.split(':'); return t.length > 17 ? `${g.slice(0, 2).join(':')}:…:${g[g.length - 1]}` : t; };
function sub(L, n) {
  const d = L.D[n], v = L.spec.view || ''; if (!d) return ''; if (d.kind === 'host') { const z = L.c.h6[n], a = z && (z.a[0] || null); return /v6/.test(v) ? a ? brief6(a) : z ? 'sans IPv6' : d.ip != null ? n2ip(d.ip) : '' : d.ip != null ? n2ip(d.ip) : a ? brief6(a) : ''; }
  const o = []; if (/clock/.test(v)) o.push(X.fmtClock(L, d).replace(/^([*.]?\d+:\d+):[\d.]+ (\S+).*$/, '$1 $2')); if (d.kind === 'sw') o.push(`${(L.c.bind[n] || []).filter(b => b.o !== 'L').length} liaisons`); else { const I2 = Object.values(d.ifs); if (/rpf/.test(v)) { const k = I2.filter(i => i.rpf4 || i.rpf6).length; o.push(k ? 'uRPF × ' + k : 'uRPF inactif'); } const k = I2.reduce((a, i) => a + ['in4', 'out4', 'in6', 'out6'].filter(x => i[x]).length, 0); if (/acl/.test(v)) o.push(k ? k + (k > 1 ? ' listes' : ' liste') : 'aucun filtre'); } const z = L.c.nb.filter(x => x.d === n); if (/nb/.test(v) && z.length) o.push(`voisins ${z.filter(x => x.up).length}/${z.length}`); return o.join(' · ');
}
const tabInfo = (L, n) => ({ ok: !X.isDev(L.D[n]) ? !L.D[n].down : L.c.nb.filter(x => x.d === n).every(x => x.up), label: sub(L, n) });
const legend = '<span class="full">lien actif</span><span class="down">interface coupée</span><span class="stuck">voisinage perdu</span><span class="full">▾ liste d’accès · ◆ contrôle de source ou politique</span>';
const swIcon = (x, y) => `<g class="efl-swi"><rect x="${x - 30}" y="${y - 14}" width="60" height="28" rx="6"/><path d="M${x - 18},${y - 4}h30l-5,-4M${x + 18},${y + 5}h-30l5,4"/></g>`;
const hostIcon = (x, y, c) => `<g class="efl-hst ${c || ''}"><rect x="${x - 17}" y="${y - 13}" width="34" height="23" rx="3"/><path d="M${x - 8},${y + 15}h16M${x},${y + 10}v5"/></g>`;
const srvIcon = (x, y, c) => `<g class="efl-hst ${c || ''}"><rect x="${x - 15}" y="${y - 16}" width="30" height="32" rx="3"/><path d="M${x - 9},${y - 7}h18M${x - 9},${y + 1}h18M${x - 9},${y + 9}h9"/></g>`;
function drawTopo(svg, lab, L, sel, RT, esc) {
  RT = RT || G.ROUTER_SVG; esc = esc || esc0; const VB = '0 0 760 340'; if (svg.getAttribute && svg.getAttribute('viewBox') !== VB) svg.setAttribute('viewBox', VB); const P = lab.pos || {}; let s = '', lb = '';
  const tag = (x, y, t, c) => { const w = t.length * 6.7 / 2 + 4; lb += `<rect x="${(x - w).toFixed(1)}" y="${(y - 10).toFixed(1)}" width="${(2 * w).toFixed(1)}" height="14" rx="3" class="efl-tbg"/><text x="${x.toFixed(1)}" y="${y.toFixed(1)}" class="tif ${c || ''}">${esc(t)}</text>`; };
  const away = (dy, l, f = 0.6) => dy > 12 ? Math.min(l * f, 108) : Math.min(l / 2 - 4, 66), dead = g => L.c.nb.some(n => !n.up && g.ends.some(e => e.d === n.d && e.i === n.i));
  // écusson « filtre » : la liste posée sur l'interface, et son sens
  const flt = e => { const i = X.isDev(L.D[e.d]) && L.D[e.d].ifs[e.i]; if (!i) return ''; const a = [(i.in4 || i.in6) && 'in', (i.out4 || i.out6) && 'out'].filter(Boolean).join('+'); return (a ? ' ▾' + a : '') + (i.rpf4 || i.rpf6 ? ' ◆uRPF' : ''); };
  for (const g of L.segs) {
    const E = g.ends.filter(e => P[e.d]).concat(g.sw && P[g.sw] ? [{ d: g.sw, i: 'eth0' }] : []), st = e => e.d !== g.sw && (!X.portUp(L, g, e.d) || (X.isDev(L.D[e.d]) && !L.c.up[e.d + '|' + e.i])) ? 'down' : dead(g) ? 'stuck' : 'full';
    if (g.kind === 'p2p' && E.length === 2) { const [a, b] = E, [x1, y1] = P[a.d], [x2, y2] = P[b.d], c = [st(a), st(b)].includes('down') ? 'down' : st(a), l = Math.hypot(x2 - x1, y2 - y1) || 1; s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="lk ${c}"/>`; [[a, x1, y1, 1], [b, x2, y2, -1]].forEach(([e, x, y, k]) => { if (e.i === 'eth0') return; const flat = Math.abs(y2 - y1) < 13 && l < 230, dd = flat ? l * 0.4 : away((y2 - y1) * k, l, 0.44); tag(x + (x2 - x1) / l * dd * k, y + (y2 - y1) / l * dd * k + (flat ? (k > 0 ? -8 : 17) : 4), e.i + flt(e), flt(e) ? 'efl-flt' : ''); }); }
    else if (g.sw && P[g.sw]) { const [sx, sy] = P[g.sw]; for (const e of E) { if (e.d === g.sw) continue; const [x, y] = P[e.d], l = Math.hypot(sx - x, sy - y) || 1, f = L.D[g.sw].ifs[g.port[e.d]] || {}, gd = ['dt', 'rag', 'dhg', 'sg'].filter(k => f[k]).length; s += `<line x1="${sx}" y1="${sy}" x2="${x}" y2="${y}" class="lk ${st(e)}"/>`; const k = Math.min(l * 0.5, Math.abs(sy - y) < 40 ? 92 : 80); tag(sx + (x - sx) / l * k, sy + (y - sy) / l * k + 4, g.port[e.d].replace('Gi1/0/', 'Gi…/') + (gd ? ' ◆' + gd : ''), gd ? 'efl-flt' : ''); } }
    else if (P[g.id]) { const [sx, sy] = P[g.id]; for (const e of E) { const [x, y] = P[e.d]; s += `<line x1="${sx}" y1="${sy}" x2="${x}" y2="${y}" class="lk ${st(e)}"/>`; if (e.i !== 'eth0') { const l = Math.hypot(sx - x, sy - y) || 1, flat = Math.abs(sy - y) < 13 && l < 190, dd = flat ? l * 0.42 : away(sy - y, l); tag(x + (sx - x) / l * dd, y + (sy - y) / l * dd + (flat ? -8 : 4), e.i + flt(e), flt(e) ? 'efl-flt' : ''); } } const nm = lab.seg && lab.seg[g.id] || g.id, w = Math.max(66, nm.length * 7 + 18); lb += `<g class="efl-seg"><rect x="${sx - w / 2}" y="${sy - 12}" width="${w}" height="24" rx="8"/><text x="${sx}" y="${sy + 4}">${esc(nm)}</text></g>`; }
  }
  s += lb;
  for (const [n, [x, y]] of Object.entries(P)) {
    const d = L.D[n]; if (!d) continue; const term = !!(lab.routers || {})[n], small = d.kind === 'host', bad = (n === 'pc-inconnu' || !!d.ra) && (lab.view || '').includes('bad'), isS = /^(srv|SRV|web|www|mon)/.test(n), t2 = !small && lab.routers && Object.keys(lab.routers).length && !term ? X.mgmt(d) != null ? n2ip(X.mgmt(d)) : '' : sub(L, n);
    const ic = d.kind === 'rt' ? RT(x, y, 22, '') : d.kind === 'sw' ? swIcon(x, y) : (isS ? srvIcon : hostIcon)(x, y, d.down || bad ? 'bad' : ''), w = Math.max(n.length * 8.4, t2.length * 6.8) / 2 + 4;
    s += `<g class="tnode ${sel === n ? 'sel' : ''} ${term ? '' : 'efl-passive'}" ${term ? `data-r="${n}" tabindex="0" role="button" aria-label="Terminal de ${n}, ${esc(t2)}"` : ''}><circle cx="${x}" cy="${y + 6}" r="${small ? 26 : 36}" fill="transparent"/><rect x="${x - w}" y="${y + (small ? 18 : 22)}" width="${2 * w}" height="${t2 ? 30 : 16}" rx="4" class="efl-tbg"/>${ic}<text x="${x}" y="${y + (small ? 30 : 35)}" class="tnm ${small ? 'sm' : ''}">${esc(n)}</text><text x="${x}" y="${y + (small ? 43 : 48)}" class="trid">${esc(t2)}</text></g>`;
  }
  svg.innerHTML = s;
}
// joue des commandes sur une copie du réseau et rend leurs sorties
X.api.play = (L, dev, lines) => X.api.try(L, M => { const S = session(M, dev); if (S.kind === 'ios') S.mode = 'priv'; return lines.map(l => exec(S, l).out); });
Object.assign(X, { iosSession, iosExec });
G.ENGINE = { createLab: X.createLab, snapshot: X.snapshot, restore: X.restore, tick: X.tick, api: X.api, session, prompt, exec, complete, help, classify, tabInfo, legend, drawTopo };
X.E = G.ENGINE;
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

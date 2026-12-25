/* Uptime — cours ENADHCP : interpréteur IOS XE 17.12 (serveur, relais et client DHCP, IPv4 et IPv6), postes Debian (dhclient, ip,
   ping), topologie SVG et window.ENGINE. Les commandes sont décrites par des motifs : abréviations, ambiguïtés, position du
   marqueur « ^ », aide « ? » et complétion en découlent toutes. Une commande réelle que ce cours ne simule pas le dit
   clairement (NS) : elle ne fait jamais semblant d'agir. */
(function (G) {
'use strict';
const X = G.DHC;
if (!X) throw new Error('ENADHCP : sim.js doit être chargé avant engine.js');
const { ip2n, n2ip, isMask, maskOf, netOf, same, normIf, longIf, show, p6, f6, pfx6, emit } = X;
const esc0 = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ================================================================ motifs de commande
/* motif : mots-clés, <min-max:nom>, IP:nom, IP6:nom, P6:nom (préfixe/longueur), WORD:nom, LINE:nom, IF:nom, PORT:nom, {a|b:nom}, [facultatif], (x|y z) */
function splitTop(s, sep) { const o = []; let d = 0, c = ''; for (const ch of s) { if ('[({<'.includes(ch)) d++; if ('])}>'.includes(ch)) d--; if (ch === sep && !d) { o.push(c); c = ''; } else c += ch; } o.push(c); return o; }
function expand(s) {
  s = s.trim(); if (!s) return [[]]; const parts = splitTop(s, ' ').filter(Boolean); let out = [[]];
  for (const p of parts) {
    let alts;
    if (p[0] === '[') alts = [[]].concat(expand(p.slice(1, -1))); else if (p[0] === '(') alts = splitTop(p.slice(1, -1), '|').flatMap(expand); else alts = [[elt(p)]];
    out = out.flatMap(a => alts.map(b => a.concat(b)));
  }
  return out;
}
function elt(p) {
  let m;
  if ((m = p.match(/^<(\d+)-(\d+):(\w+)>$/))) return { t: 'num', lo: +m[1], hi: +m[2], n: m[3], h: `<${m[1]}-${m[2]}>` };
  if ((m = p.match(/^\{(.+):(\w+)\}$/))) return { t: 'alt', o: m[1].split('|'), n: m[2] };
  if ((m = p.match(/^(IP|IP6|P6|WORD|LINE|IF|PORT):(\w+)$/))) return { t: m[1], n: m[2], h: { IP: 'A.B.C.D', IP6: 'X:X:X:X::X', P6: 'X:X:X:X::X/<0-128>', WORD: 'WORD', LINE: 'LINE', IF: 'IF', PORT: '<0-65535>' }[m[1]] };
  if ((m = p.match(/^\/LEN:(\w+)$/))) return { t: 'len', n: m[1], h: '/nn' };
  return { t: 'kw', w: p };
}
const C = (pat, f, o = {}) => expand(pat).map(els => { let k = els.length; while (k > 0 && els[k - 1].t !== 'kw') k--; return { els, f, no: o.no != null ? o.no : k, noOnly: o.noOnly, d: o.d }; });
// une étape : mots possibles et état suivant
function test(e, tk, nx) {
  const l = tk.toLowerCase();
  if (e.t === 'kw') return e.w.toLowerCase().startsWith(l) ? { lit: e.w, ex: e.w.toLowerCase() === l } : null;
  if (e.t === 'alt') { const c = e.o.filter(x => x.startsWith(l)); if (!c.length) return null; const ex = c.find(x => x === l); return { lits: ex ? [ex] : c, ex: !!ex, v: ex || c[0] }; }
  if (e.t === 'num') return /^\d+$/.test(tk) && +tk >= e.lo && +tk <= e.hi ? { v: +tk } : null;
  if (e.t === 'len') { const z = /^\/(\d+)$/.exec(tk); return z && +z[1] <= 32 ? { v: +z[1] } : null; }
  if (e.t === 'IP') { const v = ip2n(tk); return v == null ? null : { v }; }
  if (e.t === 'IP6') { const v = p6(tk); return v == null ? null : { v }; }
  if (e.t === 'P6') { const v = pfx6(tk); return v == null ? null : { v }; }
  if (e.t === 'PORT') return /^\d+$/.test(tk) && +tk < 65536 ? { v: +tk } : X.PORTN[l] != null ? { v: l } : null;
  if (e.t === 'IF') { let v = /\d/.test(tk) ? normIf(tk) : null; if (v) return { v }; if (/^[a-z-]+$/i.test(tk) && nx && /^\d/.test(nx) && (v = normIf(tk + nx))) return { v, two: true }; return null; }
  if (e.t === 'LINE') return { v: null, line: true };
  return { v: tk };
}
function match(list, toks, neg) {
  let st = list.map(c => ({ c, i: 0, a: {}, sk: 0, w: [] }));
  for (let k = 0; k < toks.length; k++) {
    const nx = []; const lits = new Set(); let ex = false;
    for (const s of st) {
      if (s.sk) { nx.push(Object.assign({}, s, { sk: 0 })); continue; } if (s.end) { nx.push(s); continue; } const e = s.c.els[s.i]; if (!e) continue; const r = test(e, toks[k], toks[k + 1]); if (!r) continue;
      const a = Object.assign({}, s.a); if (e.n) a[e.n] = r.line ? toks.slice(k).join(' ') : r.v; (r.lits || (r.lit ? [r.lit] : [])).forEach(x => lits.add(x)); if (r.ex) ex = true;
      nx.push({ c: s.c, i: s.i + 1, a, sk: r.two ? 1 : 0, end: !!r.line, lit: !!(r.lit || r.lits), ex: !!r.ex, w: s.w.concat(r.lit || (r.lits && r.lits.length === 1 ? r.lits[0] : r.line ? toks.slice(k).join(' ') : r.two ? toks[k] + toks[k + 1] : toks[k])) });
    }
    if (!nx.length) return { err: 'inv', pos: k };
    if (ex) st = nx.filter(s => s.ex || s.sk || s.end); else if (lits.size > 1) return { err: 'amb' }; else if (lits.size === 1) st = nx.filter(s => s.lit || s.end); else st = nx;
  }
  const full = st.filter(s => s.i === s.c.els.length && !s.sk && (neg || !s.c.noOnly)); if (full.length) return full[0];
  if (neg) { const t = st.filter(s => s.i >= s.c.no); if (t.length) return t[0]; }
  return { err: 'inc' };
}

// ================================================================ modes et session
const PM = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#', pool: '(dhcp-config)#', pool6: '(config-dhcpv6)#', vrf: '(config-vrf)#', vaf: '(config-vrf-af)#', ext: '(config-ext-nacl)#' };
const isCfg = m => m !== 'exec' && m !== 'priv', PARENT = { vaf: 'vrf' };
const DV = S => S.L.D[S.rn], IFC = S => DV(S).ifs[S.ifn];
const INC = '% Incomplete command.\n', INV = { inv: 1 }, at = k => ({ inv: 1, k });
function iosSession(L, rn) { L.R[rn] = L.R[rn] || { out: [] }; return { L, rn, kind: 'ios', mode: 'exec', ifn: null, x: null, pending: null }; }
const iosPrompt = S => DV(S).host + (S.mode === 'if' && String(S.ifn).includes('.') ? '(config-subif)#' : PM[S.mode]);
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
// commande réelle, hors du périmètre simulé : on le dit, et rien ne change
const NS = () => '[Simulateur] Cette commande existe sur IOS XE, mais ce cours ne la simule pas. Rien n\'a changé.';
const sim = t => '[Simulateur] ' + t;

// ================================================================ configuration : interfaces, VRF, routes, listes
const chkIp = (ip, m) => !isMask(m) ? `Bad mask 0x${m.toString(16).toUpperCase()} for address ${n2ip(ip)}` : m < 0xfffffffe && (netOf(ip, m) === ip || ((ip | m) >>> 0) === 0xffffffff) ? `Bad mask /${X.lenOf(m)} for address ${n2ip(ip)}` : null;
function doInterface(S, a, neg) {
  const d = DV(S), n = a.i, sub = n.includes('.'); if (neg) { if (sub || n.startsWith('Lo')) { delete d.ifs[n]; return ''; } return INV; }
  if (!d.ifs[n]) { if (n.startsWith('Lo') || (sub && d.ifs[X.parent(n)])) d.ifs[n] = X.mkIf(); else return at(1); } S.mode = 'if'; S.ifn = n; S.x = null; return '';
}
const LANSUB = '\n% Configuring IP routing on a LAN subinterface is only allowed if that\nsubinterface is already configured as part of an IEEE 802.10, IEEE 802.1Q,\nor ISL vLAN.\n';
function ipAddress(S, a, neg) {
  const i = IFC(S), d = DV(S); if (neg) { if (a.sec) { i.sec = i.sec.filter(x => x.ip !== a.ip); return ''; } if (i.sec.length && a.ip != null) return 'Must delete secondary before deleting primary'; i.ip = i.mask = null; i.sec = []; if (a.dh || a.ip == null) i.dhcp = false; return ''; } if (S.ifn.includes('.') && i.vlan == null) return LANSUB; if (a.dh) { i.ip = i.mask = null; i.dhcp = true; return ''; }
  const e = chkIp(a.ip, a.m); if (e) return e; for (const [n, o] of Object.entries(d.ifs)) { const z = X.ip4(o); if (n !== S.ifn && z && o.vrf === i.vrf && same(z.ip, a.ip, (z.m & a.m) >>> 0)) return `% ${n2ip(netOf(a.ip, a.m))} overlaps with ${longIf(n)}`; } if (a.sec) { if (i.ip == null) return '% Primary address must be configured first'; i.sec = i.sec.filter(x => x.ip !== a.ip).concat({ ip: a.ip, m: a.m }); return ''; } i.dhcp = false; i.ip = a.ip; i.mask = a.m; return '';
}
function doVrfFwd(S, a, neg) { const i = IFC(S), d = DV(S), v = neg ? '' : a.v; if (v && !d.vrf[v]) return `% VRF ${v} not configured.`; if (i.vrf === v) return ''; const had = i.ip != null; i.vrf = v; i.ip = i.mask = null; return had ? `% Interface ${longIf(S.ifn)} IPv4 disabled and address(es) removed due to ${v ? 'enabling' : 'disabling'} VRF ${v || a.v || ''}` : ''; }
function doRoute(S, a, neg) {
  const d = DV(S), v = a.v || ''; if (v && !d.vrf[v]) return `% VRF ${v} does not exist`; if (!isMask(a.m) || netOf(a.p, a.m) !== a.p) return '%Inconsistent address and mask'; const k = d.routes.length; d.routes = d.routes.filter(r => !(r.v === v && r.p === a.p && r.m === a.m && (a.nh == null || r.nh === a.nh))); if (neg) return k === d.routes.length ? '%No matching route to delete' : ''; if (a.nh == null) return INC; d.routes.push({ v, p: a.p, m: a.m, nh: a.nh, ad: a.ad || 1 }); return '';
}
function doRoute6(S, a, neg) { const d = DV(S), p = X.net6(a.p.ip, a.p.l); d.routes6 = d.routes6.filter(r => !(r.p === p && r.l === a.p.l && (a.nh == null || r.nh === a.nh))); if (neg) return ''; if (a.nh == null) return INC; if (X.isLL(a.nh) && !a.i) return '% Interface has to be specified for a link-local nexthop'; if (a.i && !d.ifs[a.i]) return at(3); d.routes6.push({ p, l: a.p.l, nh: a.nh, ifn: a.i || null }); return ''; }
const aArg = (a, k) => a[k + 'h'] != null ? [a[k + 'h'], 0] : a[k + 'w'] != null ? [netOf(a[k], ~a[k + 'w'] >>> 0), a[k + 'w']] : 'any';
function ACE(S, a, neg) {
  const l = DV(S).acl[S.x]; if (neg && a.act == null && a.rem == null) { const k = l.findIndex(e => e.seq === a.seq); if (k < 0) return '%Attempted to delete a non-existent sequence number'; l.splice(k, 1); return ''; } if (a.act == null && a.rem == null) return INC;
  const P = k => a[k] == null ? null : ['eq', typeof a[k] === 'number' ? a[k] : X.PORTN[a[k]]], e = a.rem != null ? { rem: a.rem } : { act: a.act, pr: a.pr, s: aArg(a, 's'), d: aArg(a, 'd'), so: P('sp'), do: P('dp') }, K = x => JSON.stringify([x.rem, x.act, x.pr, x.s, x.d, x.so, x.do]);
  const f = l.findIndex(x => K(x) === K(e)); if (neg) { if (f >= 0) l.splice(f, 1); return ''; } if (a.seq != null && l.some(x => x.seq === a.seq)) return '% Duplicate sequence number'; if (f >= 0) return ''; e.seq = a.seq != null ? a.seq : (l.length ? Math.ceil((l[l.length - 1].seq + 1) / 10) * 10 : 10); l.push(e); l.sort((x, y) => x.seq - y.seq); return '';
}

// ================================================================ configuration : serveur et relais DHCPv4
const PO = S => DV(S).dh.pools[S.x];
function doPool(S, a, neg) { const D = DV(S).dh; if (neg) { if (!D.pools[a.n]) return `% Pool ${a.n} is not configured`; delete D.pools[a.n]; D.bind = D.bind.filter(b => b.pool !== a.n); return ''; } if (!D.pools[a.n]) D.pools[a.n] = X.mkPool(); S.mode = 'pool'; S.x = a.n; return ''; }
function doExcl(S, a, neg) {
  const d = DV(S), D = d.dh, v = a.v || '', lo = a.a, hi = a.b == null ? a.a : a.b; if (v && !d.vrf[v]) return `% VRF ${v} does not exist`; if (hi < lo) return '% Invalid address range'; const k = D.ex.findIndex(e => e.v === v && e.lo === lo && e.hi === hi);
  if (neg) { if (k < 0) return `% Range [${n2ip(lo)}, ${n2ip(hi)}] is not in the database.`; D.ex.splice(k, 1); return ''; } if (k < 0) D.ex.push({ v, lo, hi }); return '';
}
function poolNet(S, a, neg) {
  const p = PO(S); if (neg) { p.net = p.mask = null; return ''; } if (p.host) return '% This command may not be used with static mappings.'; let m = a.l != null ? maskOf(a.l) : a.m; if (m == null) m = a.p >>> 31 === 0 ? maskOf(8) : a.p >>> 30 === 2 ? maskOf(16) : maskOf(24); if (!isMask(m)) return `% Invalid network mask ${n2ip(m)}`; p.net = netOf(a.p, m); p.mask = m;
  const D = DV(S).dh; D.bind = D.bind.filter(b => b.pool !== S.x || netOf(b.ip, m) === p.net); return '';
}
function poolHost(S, a, neg) { const p = PO(S); if (neg) { p.host = null; return ''; } if (p.net != null) return '% This command may not be used with network, origin, vrf or relay pools.'; const m = a.l != null ? maskOf(a.l) : a.m != null ? a.m : maskOf(24); if (!isMask(m)) return '% Invalid mask'; p.host = { ip: a.p, mask: m }; return ''; }
const hexOf = s => { const h = s.replace(/[.:]/g, '').toLowerCase(); return /^([0-9a-f]{2})+$/.test(h) ? h : null; };
const poolId = k => (S, a, neg) => { const p = PO(S); if (neg) { p[k] = null; return ''; } if (p.net != null) return '% This command may not be used with network, origin, vrf or relay pools.'; const h = hexOf(a.h); if (!h || (k === 'hw' && h.length !== 12)) return k === 'hw' ? '% Invalid hardware address' : '% Invalid client identifier'; p[k] = h; return ''; };
const ips = a => ['a', 'b', 'c', 'e'].map(k => a[k]).filter(x => x != null);
const poolSet = (k, f) => (S, a, neg) => { PO(S)[k] = neg ? (Array.isArray(PO(S)[k]) ? [] : null) : f(a); return ''; };
const DEDIC = { 1: 'network', 3: 'default-router', 6: 'dns-server', 15: 'domain-name', 51: 'lease', 54: 'l\'adresse du serveur, choisie par IOS', 61: 'client-identifier' };
function poolOpt(S, a, neg) {
  const p = PO(S); if (neg) { delete p.opt[a.k]; return ''; } if (DEDIC[a.k]) return sim(`L'option ${a.k} se règle avec sa commande dédiée : ${DEDIC[a.k]}.`); if (a.x != null) { const h = hexOf(a.x); if (!h) return '% Invalid hex string'; p.opt[a.k] = { t: 'hex', v: h }; } else if (a.s != null) p.opt[a.k] = { t: 'ascii', v: a.s.replace(/^"|"$/g, '') }; else p.opt[a.k] = { t: 'ip', v: ips(a) }; return '';
}
function poolLease(S, a, neg) { const p = PO(S); p.lease = neg ? [1, 0, 0] : a.inf ? 'inf' : [a.d, a.h || 0, a.m || 0]; if (!neg && !a.inf && !(a.d + (a.h || 0) + (a.m || 0))) { p.lease = [1, 0, 0]; return '% Invalid lease'; } return ''; }
function helper(S, a, neg) { const i = IFC(S), v = a.g ? '' : a.v != null ? a.v : null; if (a.v && !DV(S).vrf[a.v]) return `% VRF ${a.v} does not exist`; if (neg && a.ip == null) { i.help = []; return ''; } i.help = i.help.filter(h => !(h.ip === a.ip && h.v === v)); if (!neg) i.help.push({ ip: a.ip, v }); return ''; }

// ================================================================ configuration : DHCPv6
const P6 = S => DV(S).d6.pools[S.x];
function doPool6(S, a, neg) { const D = DV(S).d6; if (neg) { delete D.pools[a.n]; D.bind = D.bind.filter(b => b.pool !== a.n); return ''; } if (!D.pools[a.n]) D.pools[a.n] = X.mkPool6(); S.mode = 'pool6'; S.x = a.n; return ''; }
const pfN = p => ({ p: X.net6(p.ip, p.l), l: p.l });
function pool6Addr(S, a, neg) { const p = P6(S), D = DV(S).d6; if (neg) { p.addr = null; D.bind = D.bind.filter(b => b.pool !== S.x || b.kind !== 'na'); return ''; } p.addr = pfN(a.p); if (a.val != null) { if (a.pre > a.val) return '% Preferred lifetime must be less than or equal to valid lifetime'; p.life = [a.val, a.pre]; } else p.life = [172800, 86400]; D.bind = D.bind.filter(b => b.pool !== S.x || b.kind !== 'na' || X.in6(b.ip, p.addr.p, p.addr.l)); return ''; }
const mode6 = i => i.s6 ? 'server' : i.r6.length ? 'relay' : i.pd || i.c6 ? 'client' : null;
const only6 = (S, w) => { const m = mode6(IFC(S)); return m && m !== w ? `Interface is in DHCP ${m} mode` : null; };
function srv6(S, a, neg) { const i = IFC(S); if (neg) { i.s6 = null; return ''; } const e = only6(S, 'server'); if (e) return e; i.s6 = { pool: a.n && a.n !== 'automatic' ? a.n : null, rapid: !!a.rapid, hint: !!a.hint, pref: a.pref || 0 }; return ''; }
function rel6(S, a, neg) { const i = IFC(S); if (neg) { i.r6 = a.ip ? i.r6.filter(h => h.ip !== a.ip) : []; return ''; } const e = only6(S, 'relay'); if (e) return e; if (!i.r6.some(h => h.ip === a.ip)) i.r6.push({ ip: a.ip, ifn: a.i || null }); return ''; }
function pd6(S, a, neg) { const i = IFC(S); if (neg) { i.pd = null; return ''; } const e = only6(S, 'client'); if (e) return e; i.pd = a.n; return ''; }
const cl6 = (S, a, neg) => { const i = IFC(S); if (neg) { i.c6 = false; return ''; } const e = only6(S, 'client'); if (e) return e; i.c6 = true; return ''; };
function addr6(S, a, neg) { const i = IFC(S); if (S.ifn.includes('.') && i.vlan == null) return LANSUB; const k = i.a6.findIndex(x => x.ip === a.p.ip && x.l === a.p.l && (x.gp || null) === (a.g || null)); if (neg) { if (k >= 0) i.a6.splice(k, 1); return ''; } if (!a.g && a.p.l < 127 && X.net6(a.p.ip, a.p.l) === a.p.ip) return `%${longIf(S.ifn)}: Error: ${f6(a.p.ip)}/${a.p.l} is invalid`; if (k < 0) i.a6.push(Object.assign({ ip: a.p.ip, l: a.p.l }, a.g ? { gp: a.g } : {})); return ''; }

// ================================================================ commandes d'exécution
const SH = (k, f) => (S, a) => { X.ev(S.L, 'show', { d: S.rn, w: k }); const o = f(S.L, DV(S), a, S); return o == null ? INV : o; };
const T5 = 'Type escape sequence to abort.';
function doPing(S, a) {
  const L = S.L, d = DV(S), n = a.r || 5; let src = null; if (a.v && !d.vrf[a.v]) return `% VRF ${a.v} does not exist`; if (a.i) { const z = d.ifs[a.i] && X.ip4(d.ifs[a.i]); if (!z || !X.ifUp(L, d, a.i)) return '% Invalid source interface - IP not enabled or interface is down'; src = z.ip; }
  const own = Object.keys(d.ifs).some(k => { const z = X.ip4(d.ifs[k]); return z && z.ip === a.ip && X.ifUp(L, d, k); }), r = own ? { ok: true } : X.flow4(L, S.rn, a.ip, { src, v: a.v || '' }), k = r.ok ? n : 0, m = 1 + X.hash(n2ip(a.ip)) % 4; X.ev(L, 'ping', { d: S.rn, dst: n2ip(a.ip), ok: r.ok });
  return [T5, `Sending ${n}, 100-byte ICMP Echos to ${n2ip(a.ip)}, timeout is 2 seconds:`, ...(src != null ? [`Packet sent with a source address of ${n2ip(src)} `] : []), r.ok ? '!'.repeat(n) : r.why === 'noroute' && r.at !== S.rn || r.why === 'acl' ? 'U.'.repeat(n).slice(0, n) : '.'.repeat(n), `Success rate is ${Math.round(100 * k / n)} percent (${k}/${n})${k ? `, round-trip min/avg/max = ${m}/${m}/${m + 1} ms` : ''}`].join('\n');
}
function doPing6(S, a) {
  const L = S.L; let src = null; if (a.i) { const z = DV(S).ifs[a.i] && X.glob6(L, DV(S), a.i)[0]; if (!z) return '% Invalid source interface'; src = z.ip; } const r = X.flow6(L, S.rn, a.ip, src), m = 1 + X.hash(a.ip) % 4; X.ev(L, 'ping', { d: S.rn, dst: f6(a.ip), ok: r.ok });
  return [T5, `Sending 5, 100-byte ICMP Echos to ${f6(a.ip)}, timeout is 2 seconds:`, ...(src ? [`Packet sent with a source address of ${f6(src)}`] : []), r.ok ? '!!!!!' : r.why === 'noroute' && r.at === S.rn ? '\n% No valid route for destination' : '.....', `Success rate is ${r.ok ? 100 : 0} percent (${r.ok ? 5 : 0}/5)${r.ok ? `, round-trip min/avg/max = ${m}/${m}/${m + 1} ms` : ''}`].join('\n');
}
// chaque saut répond avec l'adresse de l'interface d'entrée ; sans route de retour vers la source, il reste muet
function doTrace(S, a) {
  const L = S.L, d = DV(S), v = a.v || ''; if (v && !d.vrf[v]) return `% VRF ${v} does not exist`; const o = [T5, `Tracing the route to ${n2ip(a.ip)}`, 'VRF info: (vrf in name/id, vrf out name/id)']; let src = null; if (a.i) { const z = d.ifs[a.i] && X.ip4(d.ifs[a.i]); if (!z) return '% Invalid source interface'; src = z.ip; } else { const r = X.look4(L, S.rn, v, a.ip), z = r && X.ip4(d.ifs[r.ifn]); if (!z) return o.concat('  1  *  *  *').join('\n'); src = z.ip; }
  let at = S.rn, tv = v; for (let k = 1; k <= 8; k++) { const r = X.look4(L, at, tv, a.ip); if (!r) { o.push(`  ${k}  *  *  *`); break; } const g = X.segOf(L, at, r.ifn), nh = r.nh != null ? r.nh : a.ip, e = g && g.ends.find(z => z.d !== at && (X.isDev(L.D[z.d]) ? X.all4(L.D[z.d].ifs[z.i]).some(y => y.ip === nh) : (X.hip(L.D[z.d]) || {}).ip === nh)); if (!e) { o.push(`  ${k}  *  *  *`); break; }
    const back = X.quietly(L, () => { const w = X.send4(L, e.d, { s: nh, d: src, pr: 'icmp', sp: 0, dp: 0 }, X.isDev(L.D[e.d]) ? L.D[e.d].ifs[e.i].vrf : ''); return w.ok && w.at === S.rn; }), t = 1 + X.hash(e.d + k) % 3; o.push(back ? `  ${k} ${n2ip(nh)} ${t} msec ${t} msec ${t + 1} msec` : `  ${k}  *  *  *`); if (nh === a.ip || !X.isDev(L.D[e.d]) || X.all4(L.D[e.d].ifs[e.i]).some(y => y.ip === a.ip) || Object.values(L.D[e.d].ifs).some(i => X.all4(i).some(y => y.ip === a.ip))) break; at = e.d; tv = L.D[e.d].ifs[e.i].vrf; }
  X.ev(L, 'trace', { d: S.rn, dst: n2ip(a.ip) }); return o.join('\n');
}
const cfgMsg = S => { if (!S.L.boot) emit(S.L, S.rn, '%SYS-5-CONFIG_I: Configured from console by console'); };
const leave = S => { if (!isCfg(S.mode)) { S.mode = 'exec'; return `\n${DV(S).host} con0 is now available\n\nPress RETURN to get started.`; } const m = S.mode; S.mode = PARENT[m] || (m === 'conf' ? 'priv' : 'conf'); if (S.mode === 'priv') cfgMsg(S); if (S.mode === 'conf') { S.ifn = null; S.x = null; } return ''; };
const DBG = (k, t, v = true) => (S, a, neg) => { const d = DV(S); d.dbg[k] = neg ? false : v; if (k === 'v6d') d.dbg.v6 = !neg; X.ev(S.L, 'debug', { d: S.rn, w: k, on: !neg }); return t.replace('$', neg ? 'off' : 'on'); };
const undebug = S => { DV(S).dbg = {}; X.ev(S.L, 'undebug', { d: S.rn }); return 'All possible debugging has been turned off'; };
function save(S, how) { const go = () => { DV(S).saved = true; S.keep = 1; X.ev(S.L, 'save', { d: S.rn }); return 'Building configuration...\n[OK]'; }; return how === 'copy' ? { ask: 'Destination filename [startup-config]? ', then: go } : go(); }
const cfgOut = t => `Building configuration...\n\nCurrent configuration : ${t.length + 1180} bytes\n!\n${t}`;
const showRun = SH('run', (L, d, a) => a.i ? (d.ifs[a.i] ? cfgOut(X.runIf(d, a.i).join('\n') + '\nend') : null) : cfgOut(X.runCfg(L, d)));
function clrBind(S, a) { const d = DV(S), v = a.v || null; if (v && !d.vrf[v]) return `% VRF ${v} does not exist`; const hit = b => (a.ip == null || b.ip === a.ip) && (v == null ? a.ip == null || true : b.v === v); if (a.ip != null && !d.dh.bind.some(hit)) return `% Address ${n2ip(a.ip)} not found in database`; d.dh.bind = d.dh.bind.filter(b => !hit(b)); X.ev(S.L, 'clrbind', { d: S.rn }); return ''; }
function clrConf(S, a) { const d = DV(S); if (a.ip != null && !d.dh.conf.some(c => c.ip === a.ip)) return `% Address ${n2ip(a.ip)} not found in database`; d.dh.conf = d.dh.conf.filter(c => !((a.ip == null || c.ip === a.ip) && (!a.v || c.v === a.v))); X.ev(S.L, 'clrconf', { d: S.rn }); return ''; }
function relDhcp(S, a) { const d = DV(S), i = d.ifs[a.i]; if (!i) return at(2); if (!i.dhcp || !i.lease) return `Interface does not have a DHCP originated address`; X.release4(S.L, X.cliIf(d, a.i)); i.rel = true; return ''; }
function renDhcp(S, a) { const d = DV(S), i = d.ifs[a.i]; if (!i) return at(2); if (!i.dhcp) return `Interface does not have a DHCP originated address`; delete i.rel; X.tables(S.L); X.run4(S.L, X.cliIf(d, a.i)); return ''; }

let CM = null;
function build() {
  const V = '[vrf WORD:v]', SHOW = [
    ...C('show running-config', showRun), ...C('show running-config interface IF:i', showRun), ...C('show clock', SH('clock', L => X.fmtClock(L))), ...C('show version', SH('ver', (L, d) => `Cisco IOS XE Software, Version 17.12.04\nCisco IOS Software [Dublin], ISR Software (${d.model}), Version 17.12.4, RELEASE SOFTWARE\n\n${d.host} uptime is 6 weeks, 3 days, 2 hours, 11 minutes\ncisco ${d.model} processor with 3763577K/6147K bytes of memory.\n4 Gigabit Ethernet interfaces`)),
    ...C('show ip dhcp binding', SH('bind', show.binding)), ...C('show ip dhcp binding IP:ip', SH('bind', show.binding)), ...C('show ip dhcp binding vrf WORD:v', SH('bind', show.binding)), ...C('show ip dhcp vrf WORD:v binding', SH('bind', show.binding)), ...C('show ip dhcp pool [WORD:n]', SH('pool', show.pool)), ...C('show ip dhcp conflict [vrf WORD:v]', SH('conf', show.conflict)), ...C('show ip dhcp excluded-addresses all', SH('excl', show.excluded)), ...C('show ip dhcp server statistics', SH('stat', show.stats)),
    ...C('show ip dhcp import', SH('import', show.import)), ...C('show ip dhcp relay information trusted-sources', SH('trust', show.trusted)), ...C('show ip dhcp database', SH('db', () => '')), ...C('show dhcp lease [IF:i]', SH('lease', show.lease)), ...C('show ip (dhcp snooping|protocols|sla|bgp|ospf|eigrp|nat|cef) [LINE:l]', NS),
    ...C('show ip interface brief', SH('brief', show.brief)), ...C('show ip interface IF:i', SH('ipint', show.ipInt)), ...C('show ip route ' + V, SH('route', show.route)), ...C('show ip arp', SH('arp', show.arp)), ...C('show arp', SH('arp', show.arp)), ...C('show vrf', SH('vrf', show.vrf)), ...C('show [ip] access-lists [WORD:n]', SH('acl', (L, d, a) => show.acl(L, d, a.n))),
    ...C('show ipv6 dhcp', SH('duid', (L, d) => show.duid(d))), ...C('show ipv6 dhcp pool [WORD:n]', SH('pool6', show.pool6)), ...C('show ipv6 dhcp binding', SH('bind6', show.bind6)), ...C('show ipv6 dhcp interface [IF:i]', SH('if6', show.if6)), ...C('show ipv6 dhcp statistics', SH('stat6', show.stat6)), ...C('show ipv6 general-prefix', SH('gp', show.gp)), ...C('show ipv6 local pool [WORD:n]', SH('loc6', show.loc6)), ...C('show ipv6 dhcp relay binding', NS),
    ...C('show ipv6 interface brief', SH('brief6', show.brief6)), ...C('show ipv6 interface IF:i', SH('ipint6', show.ipInt6)), ...C('show ipv6 route', SH('route6', show.route6)), ...C('show ipv6 neighbors', SH('nei6', show.nei6)), ...C('show ip helper-address', SH('helper', show.helper)), ...C('show interfaces IF:i', SH('ifs', show.ifs)), ...C('show ipv6 (routers|access-list) [LINE:l]', NS), ...C('show logging', SH('log', (L, d) => show.log(d))), ...C('show debugging', SH('dbg', (L, d) => show.debug(d))), ...C('show (platform|processes|startup-config|users|cdp|crypto) [LINE:l]', NS)];
  const PING = [...C('ping [vrf WORD:v] [ip] IP:ip [source IF:i] [repeat <1-1000:r>]', doPing), ...C('ping [ipv6] IP6:ip [source IF:i]', doPing6)], EN = C('enable', S => { S.mode = 'priv'; return ''; }), EXIT = C('exit', leave);
  const exec = [...SHOW.filter(c => !/^(running|logging|debugging)/.test((c.els[1] || {}).w)), ...PING, ...EN, ...EXIT, ...C('terminal length <0-512:n>', () => '')];
  const priv = [...SHOW, ...PING, ...EN, ...EXIT, ...C('disable', S => { S.mode = 'exec'; return ''; }), ...C('terminal (monitor|length <0-512:n>)', () => ''), ...C('configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }), ...C('write [memory]', S => save(S)), ...C('copy running-config startup-config', S => save(S, 'copy')),
    ...C('clear ip dhcp binding [vrf WORD:v] (*|IP:ip)', clrBind), ...C('clear ip dhcp conflict [vrf WORD:v] (*|IP:ip)', clrConf), ...C('clear ip dhcp server statistics', S => { DV(S).dh.st = { rx: {}, tx: {}, fw: {} }; return ''; }), ...C('clear ipv6 dhcp binding [IP6:ip]', (S, a) => { const D = DV(S).d6; D.bind = D.bind.filter(b => a.ip && b.ip !== a.ip); return ''; }), ...C('clear ipv6 dhcp client IF:i', (S, a) => { const i = DV(S).ifs[a.i]; if (!i) return INV; i.lpd = i.l6 = null; return ''; }), ...C('clear logging', S => ({ ask: 'Clear logging buffer [confirm]', then: () => { DV(S).log = []; return ''; } })), ...C('clear access-list counters [WORD:n]', S => { Object.values(DV(S).acl).flat().forEach(e => { delete e.hits; }); return ''; }),
    ...C('release dhcp IF:i', relDhcp), ...C('renew dhcp IF:i', renDhcp), ...C('debug ip dhcp server packet', DBG('pk', 'DHCP server packet debugging is $.')), ...C('debug ip dhcp server events', DBG('evt', 'DHCP server event debugging is $.')), ...C('debug dhcp', DBG('cli', 'DHCP client activity debugging is $')), ...C('debug dhcp detail', DBG('cli', 'DHCP client activity debugging is $ (detailed)', 'detail')), ...C('debug ipv6 dhcp', DBG('v6', '   IPv6 DHCP debugging is $')), ...C('debug ipv6 dhcp detail', DBG('v6d', '   IPv6 DHCP debugging is $ (detailed)')), ...C('debug ipv6 dhcp relay', DBG('v6', '   IPv6 DHCP relay debugging is $')),
    ...C('debug ip dhcp server (linkage|class|redundancy)', NS), ...C('debug ipv6 nd', (S, a, n) => { const o = DBG('nd', '  ICMP Neighbor Discovery events debugging is $')(S, a, n); if (!n) X.raDebug(S.L, DV(S)); return o; }), ...C('debug (ip|ipv6) (packet|icmp|routing) [LINE:l]', NS), ...C('undebug all', undebug), ...C('debug all', undebug, { noOnly: true }), ...C('traceroute [vrf WORD:v] IP:ip [source IF:i]', doTrace), ...C('traceroute IP6:ip', NS), ...C('(reload|monitor|test|clock) [LINE:l]', NS), ...C('copy LINE:l', NS)];
  const flag = (k, v = true) => (S, a, n) => { DV(S)[k] = n ? !v : v; return ''; }, D4 = f => (S, a, n) => { f(DV(S).dh, a, n); return ''; };
  const conf = [...C('hostname WORD:n', (S, a, n) => { DV(S).host = n ? 'Router' : a.n; return ''; }), ...C('interface IF:i', doInterface), ...C('service dhcp', flag('svc')), ...C('service timestamps LINE:l', () => ''),
    ...C('ip dhcp pool WORD:n', doPool), ...C('ip dhcp excluded-address [vrf WORD:v] IP:a [IP:b]', doExcl), ...C('ip dhcp ping packets <0-10:n>', D4((D, a, n) => { D.ping = n ? 2 : a.n; }), { no: 4 }), ...C('ip dhcp ping timeout <100-10000:n>', D4((D, a, n) => { D.pto = n ? 500 : a.n; }), { no: 4 }), ...C('ip dhcp conflict logging', (S, a, n) => n ? NS() : ''),
    ...C('ip dhcp relay information option', D4((D, a, n) => { D.o82 = !n; if (n) D.vpn = false; })), ...C('ip dhcp relay information option vpn', D4((D, a, n) => { D.vpn = !n; if (!n) D.o82 = true; })), ...C('ip dhcp relay information trust-all', D4((D, a, n) => { D.tall = !n; })), ...C('ip dhcp relay information policy {drop|keep|replace:p}', D4((D, a, n) => { D.pol = n ? 'replace' : a.p; }), { no: 5 }), ...C('ip dhcp (relay information check|use|class|snooping|database|update|bootp|limit|aaa) [LINE:l]', NS), ...C('ip dhcp smart-relay', D4((D, a, n) => { D.smart = !n; })), ...C('ip dhcp-relay source-interface IF:i', NS),
    ...C('ip route [vrf WORD:v] IP:p IP:m [IP:nh] [<1-255:ad>]', doRoute), ...C('ipv6 route P6:p [IF:i] [IP6:nh]', doRoute6), ...C('ipv6 unicast-routing', flag('uni6')), ...C('ipv6 dhcp pool WORD:n', doPool6), ...C('ipv6 local pool WORD:n P6:p <1-128:al>', (S, a, n) => { const D = DV(S).d6; if (n) { delete D.loc[a.n]; return ''; } if (a.al < a.p.l) return '% Prefix length must be greater than or equal to pool prefix length'; D.loc[a.n] = Object.assign(pfN(a.p), { al: a.al }); return ''; }, { no: 4 }),
    ...C('ip access-list extended WORD:n', (S, a, n) => { const d = DV(S); if (n) { delete d.acl[a.n]; return ''; } d.acl[a.n] = d.acl[a.n] || []; S.mode = 'ext'; S.x = a.n; return ''; }), ...C('vrf definition WORD:n', (S, a, n) => { const d = DV(S); if (n) { delete d.vrf[a.n]; for (const i of Object.values(d.ifs)) if (i.vrf === a.n) { i.vrf = ''; i.ip = i.mask = null; } return `% IPv4 addresses from all interfaces in VRF ${a.n} have been removed`; } d.vrf[a.n] = d.vrf[a.n] || { rd: null }; S.mode = 'vrf'; S.x = a.n; return ''; }),
    ...C('ip domain (lookup|name WORD:n)', () => ''), ...C('(line|router|username|logging|ntp|snmp-server|crypto|access-list|aaa|banner|class-map|policy-map|enable|ip nat|ip forward-protocol|ip name-server|ip http|ip prefix-list|ipv6 access-list|ipv6 cef|ipv6 router|ipv6 nd) [LINE:l]', NS), ...C('exit', leave), ...C('end', S => { S.mode = 'priv'; S.ifn = null; S.x = null; cfgMsg(S); return ''; })];
  const I = f => (S, a, n) => f(IFC(S), a, n, S) || '', B = k => I((i, a, n) => { i[k] = !n; });
  const iff = [...C('description LINE:l', I((i, a, n) => { i.desc = n ? '' : a.l; }), { no: 1 }), ...C('shutdown', I((i, a, n, S) => { if (i.shut === !n) return; i.shut = !n; if (!S.L.boot) emit(S.L, S.rn, n ? `%LINK-3-UPDOWN: Interface ${longIf(S.ifn)}, changed state to up` : `%LINK-5-CHANGED: Interface ${longIf(S.ifn)}, changed state to administratively down`); })),
    ...C('encapsulation dot1Q <1-4094:v>', I((i, a, n, S) => { if (!S.ifn.includes('.')) return INV; const o = Object.entries(DV(S).ifs).find(([k, z]) => k !== S.ifn && X.parent(k) === X.parent(S.ifn) && z.vlan === a.v); if (!n && o) return `%Configuration of multiple subinterfaces of the same main interface with the same VID (${a.v}) is not permitted.\nThis VID is already configured on ${longIf(o[0])}.`; i.vlan = n ? null : a.v; }), { no: 2 }), ...C('vrf forwarding WORD:v', doVrfFwd, { no: 2 }),
    ...C('ip address IP:ip IP:m', ipAddress, { no: 2 }), ...C('ip address IP:ip IP:m secondary', (S, a, n) => ipAddress(S, Object.assign({ sec: 1 }, a), n)), ...C('ip address dhcp', (S, a, n) => ipAddress(S, { dh: 1 }, n)), ...C('ip address dhcp (hostname WORD:h|client-id IF:i)', (S, a, n) => { if (a.i) IFC(S).cidIf = n ? null : a.i; return ipAddress(S, { dh: 1 }, n); }), ...C('ip helper-address IP:ip', helper, { no: 2 }), ...C('ip helper-address global IP:ip', (S, a, n) => helper(S, Object.assign({ g: 1 }, a), n)), ...C('ip helper-address vrf WORD:v IP:ip', helper), ...C('ip access-group WORD:n in', I((i, a, n) => { i.agIn = n ? null : a.n; }), { no: 2 }), ...C('ip access-group WORD:n out', NS),
    ...C('ip dhcp relay information trusted', B('trust')), ...C('ip dhcp client request {router|dns-nameserver|domain-name|static-route|tftp-server-address|vendor-specific:r}', I((i, a, n) => { i.noReq = i.noReq.filter(x => x !== a.r); if (n) i.noReq.push(a.r); })), ...C('ip dhcp client client-id IF:i', I((i, a, n) => { i.cidIf = n ? null : a.i; }), { no: 4 }), ...C('ip dhcp (client (lease|hostname|class-id|route|default-router|update)|relay (information|source-interface)|server) [LINE:l]', NS), ...C('(ip nat|ip mtu|ip ospf|ip tcp|ip redirects|ip proxy-arp|ip virtual-reassembly|negotiation|speed|duplex|mtu|bandwidth|cdp|service-policy|standby|arp) [LINE:l]', NS),
    ...C('ipv6 enable', B('v6')), ...C('ipv6 address IP6:ip link-local', I((i, a, n) => { if (!X.isLL(a.ip)) return '% Invalid link-local address'; i.ll = n ? null : a.ip; })), ...C('ipv6 address P6:p', addr6), ...C('ipv6 address P6:p (eui-64|anycast)', NS), ...C('ipv6 address WORD:g P6:p', addr6), ...C('ipv6 address dhcp [rapid-commit]', cl6), ...C('ipv6 address autoconfig', I((i, a, n) => { i.auto6 = !n; if (n) i.autoDef = false; })), ...C('ipv6 address autoconfig default', I((i, a, n) => { i.auto6 = !n; i.autoDef = !n; })),
    ...C('ipv6 nd managed-config-flag', B('M')), ...C('ipv6 nd other-config-flag', B('O')), ...C('ipv6 nd ra suppress [all]', B('raSup')), ...C('ipv6 nd prefix P6:p [<0-4294967295:x> <0-4294967295:y>] no-autoconfig', I((i, a, n) => { const k = X.net6(a.p.ip, a.p.l) + '/' + a.p.l; i.noA = i.noA.filter(z => z !== k); if (!n) i.noA.push(k); }), { no: 4 }), ...C('ipv6 nd (prefix|ra|dns|router-preference|reachable-time|dad|raguard|cache) [LINE:l]', NS),
    ...C('ipv6 dhcp server', srv6), ...['', ' rapid-commit', ' allow-hint'].flatMap(x => C('ipv6 dhcp server WORD:n' + x + ' [preference <0-255:pref>]', (S, a, n) => srv6(S, Object.assign({ rapid: /rapid/.test(x), hint: /hint/.test(x) }, a), n))), ...C('ipv6 dhcp relay destination IP6:ip [IF:i]', rel6, { no: 4 }), ...C('ipv6 dhcp client pd WORD:n [rapid-commit]', pd6, { no: 4 }), ...C('ipv6 dhcp (client (information|request)|relay (source-interface|trust|option)|guard) [LINE:l]', NS), ...C('ipv6 (traffic-filter|mtu|ospf|unnumbered|verify) [LINE:l]', NS), ...C('exit', leave)];
  const L4 = 'IP:a [IP:b] [IP:c] [IP:e]', pool = [...C('network IP:p [IP:m]', poolNet, { no: 1 }), ...C('network IP:p /LEN:l', poolNet), ...C('host IP:p [IP:m]', poolHost, { no: 1 }), ...C('host IP:p /LEN:l', poolHost), ...C('client-identifier WORD:h', poolId('cid'), { no: 1 }), ...C('hardware-address WORD:h [{ethernet|ieee802|1:ty}]', poolId('hw'), { no: 1 }), ...C('default-router ' + L4, poolSet('gw', ips), { no: 1 }), ...C('dns-server ' + L4, poolSet('dns', ips), { no: 1 }), ...C('domain-name WORD:n', poolSet('dom', a => a.n), { no: 1 }), ...C('next-server IP:a', poolSet('ns', a => a.a), { no: 1 }), ...C('bootfile WORD:n', poolSet('bf', a => a.n), { no: 1 }),
    ...C('option <0-254:k> ip ' + L4, poolOpt, { no: 2 }), ...C('option <0-254:k> ascii LINE:s', poolOpt, { no: 2 }), ...C('option <0-254:k> hex WORD:x', poolOpt, { no: 2 }), ...C('lease <0-365:d> [<0-23:h> [<0-59:m>]]', poolLease, { no: 1 }), ...C('lease infinite', (S, a, n) => poolLease(S, { inf: 1 }, n), { no: 1 }), ...C('vrf WORD:v', (S, a, n) => { if (!n && !DV(S).vrf[a.v]) return `% VRF ${a.v} does not exist`; PO(S).vrf = n ? '' : a.v; return ''; }, { no: 1 }), ...C('utilization mark high <1-100:n> log', (S, a, n) => { PO(S).mark = n ? null : a.n; PO(S).high = false; return ''; }, { no: 3 }), ...C('import all', (S, a, n) => { PO(S).imp = !n; return ''; }), ...C('(netbios-name-server|netbios-node-type|class|address|override|origin|relay|subnet|accounting|update|client-name|reserved-only|remember) [LINE:l]', NS), ...C('exit', leave)];
  const pool6 = [...C('address prefix P6:p [lifetime <60-4294967295:val> <60-4294967295:pre>]', pool6Addr, { no: 2 }), ...C('dns-server IP6:a', (S, a, n) => { const p = P6(S); p.dns = p.dns.filter(x => x !== a.a); if (!n) p.dns.push(a.a); return ''; }), ...C('domain-name WORD:n', (S, a, n) => { P6(S).dom = n ? null : a.n; return ''; }, { no: 1 }), ...C('link-address P6:p', (S, a, n) => { const p = P6(S), x = pfN(a.p); p.link = p.link.filter(y => y.p !== x.p || y.l !== x.l); if (!n) p.link.push(x); return ''; }), ...C('prefix-delegation pool WORD:n [lifetime <60-4294967295:val> <60-4294967295:pre>]', (S, a, n) => { const p = P6(S); p.pd = n ? null : a.n; p.pdLife = !n && a.val ? [a.val, a.pre] : [2592000, 604800]; return ''; }, { no: 2 }), ...C('import dns-server', (S, a, n) => { P6(S).imp = !n; return ''; }), ...C('(prefix-delegation|import|information|sip|sntp|vendor-specific|accounting|bootfile-url) [LINE:l]', NS), ...C('exit', leave)];
  const vrf = [...C('rd WORD:n', (S, a, n) => { DV(S).vrf[S.x].rd = n ? null : a.n; return ''; }), ...C('description LINE:l', () => ''), ...C('address-family ipv4 [unicast]', S => { S.mode = 'vaf'; return ''; }), ...C('address-family ipv6', NS), ...C('route-target LINE:l', NS), ...C('exit', leave)], vaf = [...C('exit-address-family', S => { S.mode = 'vrf'; return ''; }), ...C('route-target LINE:l', NS), ...C('exit', leave)];
  const AD = k => `(any|host IP:${k}h|IP:${k} IP:${k}w)`, SQ = '[<1-2147483647:seq>]', ext = [...C(`${SQ} {permit|deny:act} {ip|icmp:pr} ${AD('s')} ${AD('d')} [log]`, ACE), ...C(`${SQ} {permit|deny:act} {udp|tcp:pr} ${AD('s')} [eq PORT:sp] ${AD('d')} [eq PORT:dp] [log]`, ACE), ...C(`${SQ} remark LINE:rem`, ACE), ...C('<1-2147483647:seq>', ACE, { noOnly: true }), ...C('exit', leave)];
  return { exec, priv, conf, if: iff, pool, pool6, vrf, vaf, ext };
}
const list = m => (CM = CM || build())[m];

// ================================================================ exécution d'une ligne
const norm = o => o == null ? { out: '' } : typeof o === 'string' ? { out: o } : o;
function iosExec(S, line) {
  const L = S.L; line = String(line || ''); if (S.pending) { const f = S.pending; S.pending = null; return finish(S, norm(f(line.trim()))); }
  const cut = /^\s*(sh|do\s+sh)/i.test(line) ? splitPipe(line) : [line], [cmd, ...ps] = cut; let t = tokenize(cmd); if (!t.length || t[0][0] === '!') return { out: '' }; const mode = S.mode, d = DV(S);
  if (isCfg(mode) && t[0].toLowerCase() === 'do' && t.length > 1) { const sv = [S.mode, S.ifn, S.x]; S.mode = 'priv'; const r = iosExec(S, line.replace(/^\s*do\s+/i, '')); if (S.mode === 'priv') [S.mode, S.ifn, S.x] = sv; if (r.out) r.out = r.out.replace(/^ *\^/m, m => ' '.repeat(Math.max(0, iosPrompt(S).length - (d.host.length + 1) + 3)) + m); return r; }
  let neg = false, off = 0; if (t[0].toLowerCase() === 'no' && (isCfg(mode) || (t[1] && /^deb/i.test(t[1])))) { neg = true; t = t.slice(1); off = 1; if (!t.length) return { out: INC }; }
  if (/^un(d|de|deb|debu|debug)$/i.test(t[0]) && t.length > 1 && !/^al/i.test(t[1])) { neg = true; t = ['debug', ...t.slice(1)]; }
  let m = match(list(mode), t, neg), M = mode;
  while (m.err && isCfg(M) && M !== 'conf') { const up = PARENT[M] || 'conf', r = match(list(up), t, neg); M = up; if (!r.err) { S.mode = up; if (up === 'conf') { S.ifn = null; S.x = null; } m = r; break; } if (r.err !== 'inv' || (r.pos || 0) > (m.pos || 0)) { if (m.err === 'inv') m = r; } }
  if (m.err === 'amb') return { out: `% Ambiguous command:  "${line.trim()}"` }; if (m.err === 'inc') return { out: INC }; if (m.err) return { out: caret(S, cmd, m.pos + off) };
  const full = (neg ? 'no ' : '') + m.w.join(' '), w = m.c.els[0].w; X.ev(L, 'cmd', { d: S.rn, cmd: full });
  let o = m.c.f(S, m.a, neg); if (o && o.inv) o = caret(S, cmd, Math.min(t.length - 1, o.k || 1) + off); o = norm(o); if (ps.length && o.out) o.out = pipes(o.out, ps);
  // pendant qu'on remplit un pool, les clients patientent : ils reviennent dès qu'on en sort
  L.hold = !L.boot && /^pool/.test(S.mode) ? S.rn : null;
  if (!L.boot) { if (isCfg(M) && !/^(exit|end)$/.test(w)) d.saved = false; if (L.hold) X.tables(L); else if (isCfg(M) || /^(clear|release|renew)$/.test(w)) X.compute(L); } else if (/^(interface|vrf|ip|encapsulation|shutdown)$/.test(w)) X.tables(L);
  return finish(S, o, true);
}
function finish(S, o, done) { if (!done && !S.L.boot) X.compute(S.L); if (o.then) S.pending = o.then; const r = { out: o.out || '' }; if (o.ask) r.ask = o.ask; return r; }

// ================================================================ aide « ? » et complétion
const DESC = { show: 'Show running system information', configure: 'Enter configuration mode', terminal: 'Configure from the terminal', enable: 'Turn on privileged commands', disable: 'Turn off privileged commands', exit: 'Exit from the current mode', end: 'Exit from configure mode', ping: 'Send echo messages', clear: 'Reset functions', debug: 'Debugging functions (see also \'undebug\')', undebug: 'Disable debugging functions', write: 'Write running configuration to memory', copy: 'Copy from one file to another', release: 'Release a resource', renew: 'Renew a resource',
  interface: 'Select an interface to configure', hostname: 'Set system\'s network name', ip: 'Global IP configuration subcommands', ipv6: 'Global IPv6 configuration commands', service: 'Modify use of network based services', vrf: 'VRF commands', dhcp: 'Configure DHCP server and relay parameters', pool: 'Configure DHCP address pools', binding: 'DHCP address bindings', conflict: 'DHCP address conflicts', 'excluded-address': 'Prevent DHCP from assigning certain addresses', 'excluded-addresses': 'DHCP excluded addresses', 'smart-relay': 'Enable Smart Relay feature', secondary: 'Make this IP address a secondary address', utilization: 'Configure various utilization parameters', traceroute: 'Trace route to destination', neighbors: 'Show IPv6 neighbor cache entries', interfaces: 'Interface status and configuration', statistics: 'Miscellaneous DHCP server statistics', server: 'Miscellaneous DHCP server information', import: 'Show Imported Parameters', relay: 'Miscellaneous DHCP relay information', information: 'Relay agent information option', option: 'Raw DHCP options', trusted: 'Received DHCP packet may contain relay info option with zero giaddr', 'trust-all': 'Received DHCP packets may contain relay info option with zero giaddr', 'trusted-sources': 'Relay information trusted sources', vpn: 'Insert vpn sub-options into the relay information option', policy: 'Define reforwarding policy',
  network: 'Network number and mask', host: 'Client IP address and mask', 'client-identifier': 'Client identifier', 'hardware-address': 'Client hardware address', 'default-router': 'Default routers', 'dns-server': 'DNS servers', 'domain-name': 'Domain name', lease: 'Address lease time', infinite: 'Infinite lease', 'next-server': 'Next server in boot process', bootfile: 'Boot file name', ascii: 'Data is an NVT ASCII string', hex: 'Data is a hexadecimal string', all: 'All', ping_: '',
  'helper-address': 'Specify a destination address for UDP broadcasts', global: 'Helper-address is global', address: 'Set the IP address of an interface', 'access-group': 'Specify access control for packets', shutdown: 'Shutdown the selected interface', encapsulation: 'Set encapsulation type for an interface', dot1Q: 'IEEE 802.1Q Virtual LAN', description: 'Interface specific description', 'managed-config-flag': 'Hosts should use DHCP for address config', 'other-config-flag': 'Hosts should use DHCP for non-address config', 'no-autoconfig': 'Do not use prefix for autoconfiguration', suppress: 'Suppress IPv6 Router Advertisements', prefix: 'Configure IPv6 address prefix', 'prefix-delegation': 'IPv6 prefix delegation', 'link-address': 'Link-address prefix', lifetime: 'Lifetimes', destination: 'Configure relay destination', client: 'Act as an IPv6 DHCP client', pd: 'Prefix-Delegation', autoconfig: 'Obtain address using autoconfiguration', 'link-local': 'Use link-local address', 'unicast-routing': 'Enable unicast routing', local: 'Specify local options', 'general-prefix': 'IPv6 general prefixes', 'rapid-commit': 'Enable Rapid-Commit', nd: 'IPv6 interface Neighbor Discovery subcommands', ra: 'Router Advertisement control',
  packet: 'DHCP packets', events: 'DHCP events', detail: 'Detailed information', route: 'IP routing table', brief: 'Brief summary of IP status and configuration', 'access-lists': 'List access lists', 'access-list': 'Named access-list', extended: 'Extended Access List', permit: 'Specify packets to forward', deny: 'Specify packets to reject', remark: 'Access list entry comment', any: 'Any host', eq: 'Match only packets on a given port number', udp: 'User Datagram Protocol', tcp: 'Transmission Control Protocol', icmp: 'Internet Control Message Protocol', 'running-config': 'Current operating configuration', logging: 'Show the contents of logging buffers', debugging: 'State of each debugging option', arp: 'ARP table', clock: 'Display the system clock', source: 'Specify source interface', repeat: 'Repeat count', 'show>ip': 'IP information', 'show>ipv6': 'IPv6 information', 'show>dhcp': 'Dynamic Host Configuration Protocol status', 'show>vrf': 'VPN Routing/Forwarding instance information', do: 'To run exec commands in config mode', no: 'Negate a command or set its defaults' };
function options(S, line) {
  const ends = /\s$/.test(line) || line === ''; let t = tokenize(line), l = list(S.mode); const o = new Map(); if (isCfg(S.mode) && t[0] && /^do$/i.test(t[0]) && (t.length > 1 || ends)) { t = t.slice(1); l = list('priv'); } if (t[0] && /^no$/i.test(t[0]) && (t.length > 1 || ends)) t = t.slice(1);
  const pre = ends ? t : t.slice(0, -1), part = ends ? '' : (t[t.length - 1] || '').toLowerCase(); let st = l.map(c => ({ c, i: 0, sk: 0 }));
  for (let k = 0; k < pre.length; k++) { const nx = []; let ex = false; for (const s of st) { if (s.sk) { nx.push({ c: s.c, i: s.i, sk: 0 }); continue; } const e = s.c.els[s.i], r = e && test(e, pre[k], pre[k + 1]); if (!r) continue; if (r.ex) ex = true; nx.push({ c: s.c, i: r.line ? s.i : s.i + 1, sk: r.two ? 1 : 0, ex: r.ex }); } st = ex ? nx.filter(s => s.ex) : nx; }
  for (const s of st) { const e = s.c.els[s.i]; if (!e) { if (!part && !s.c.noOnly) o.set('<cr>', ''); continue; } if (e.t === 'kw') { if (e.w.toLowerCase().startsWith(part)) o.set(e.w, DESC[(pre[0] ? s.c.els[0].w + '>' : '') + e.w] || DESC[e.w] || ''); } else if (e.t === 'alt') e.o.forEach(w => { if (w.startsWith(part)) o.set(w, DESC[w] || ''); }); else if (!part) { if (e.t === 'IF') [['GigabitEthernet', 'GigabitEthernet IEEE 802.3z'], ['Loopback', 'Loopback interface']].forEach(([w, h]) => o.set(w, h)); else o.set(e.h, e.t === 'IP' ? 'IP address' : e.t === 'IP6' ? 'IPv6 address' : e.t === 'P6' ? 'IPv6 prefix' : e.t === 'num' ? 'Value' : ''); } }
  if (!pre.length && isCfg(S.mode)) for (const w of ['do', 'no']) if (w.startsWith(part)) o.set(w, DESC[w]); return o;
}
function iosHelp(S, line) { const o = options(S, line); if (!o.size) return '% Unrecognized command'; const k = [...o.keys()].sort((a, b) => (a === '<cr>') - (b === '<cr>') || a.localeCompare(b)), w = Math.max(...k.map(x => x.length)) + 2; return (/\s$/.test(line) || line === '') ? k.map(x => '  ' + x.padEnd(w) + (o.get(x) || '')).join('\n') : k.join('  '); }
const common = l => l.reduce((a, x) => { let k = 0; while (k < a.length && a[k] === x[k]) k++; return a.slice(0, k); });
function iosComplete(S, line) {
  if (/\s$/.test(line) || !line.trim()) return null; const t = tokenize(line), last = t[t.length - 1], head = line.slice(0, line.length - last.length), o = [...options(S, line).keys()].filter(k => !/^[</A-Z]/.test(k));
  if (o.length === 1) return head + o[0] + ' '; const n = normIf(last); if (n && /\d/.test(last) && DV(S).ifs[n]) return head + longIf(n) + ' '; if (o.length > 1) { const c = common(o); if (c.length > last.length) return head + c; } return null;
}

// ================================================================ postes Debian
const HCMD = ['ip', 'ping', 'dhclient', 'tcpdump', 'dig', 'cat', 'resolvectl', 'hostname', 'clear', 'help', 'sudo', 'exit'], low = m => X.macHex(m).match(/../g).join(':');
function dhc4(S, h, t) {
  const L = S.L, c = X.cliHost(h), v = t.includes('-v'), mac = low(h.mac); if (t.includes('-r')) { X.release4(L, c); h.rel = true; X.ev(L, 'dhclient', { d: h.name, r: 1 }); X.compute(L); return ''; }
  delete h.rel; X.tables(L); const old = h.lease ? { ip: h.lease.ip } : null; if (!X.bindOf(L, c)) h.lease = null; const r = X.dora4(L, c); if (!r.ok && !X.bindOf(L, c)) h.lease = null; X.ev(L, 'dhclient', { d: h.name, ok: r.ok }); X.compute(L); if (!v) return r.ok ? '' : '';
  const o = ['Internet Systems Consortium DHCP Client 4.4.3-P1', 'Copyright 2004-2022 Internet Systems Consortium.', 'All rights reserved.', 'For info, please visit https://www.isc.org/software/dhcp/', '', `Listening on LPF/eth0/${mac}`, `Sending on   LPF/eth0/${mac}`, 'Sending on   Socket/fallback']; if (!r.ok) return [...o, ...[3, 7, 12, 19].map(n => `DHCPDISCOVER on eth0 to 255.255.255.255 port 67 interval ${n}`), 'No DHCPOFFERS received.', 'No working leases in persistent database - sleeping.'].join('\n');
  const l = r.lease, ip = n2ip(l.ip), s = n2ip(l.sid); return [...o, ...(old && old.ip === l.ip ? [`DHCPREQUEST for ${ip} on eth0 to 255.255.255.255 port 67`] : ['DHCPDISCOVER on eth0 to 255.255.255.255 port 67 interval 3', `DHCPOFFER of ${ip} from ${s}`, `DHCPREQUEST for ${ip} on eth0 to 255.255.255.255 port 67`]), `DHCPACK of ${ip} from ${s}`, `bound to ${ip} -- renewal in ${l.inf ? 2147483647 : l.sec * 0.45 | 0} seconds.`].join('\n');
}
function dhc6(S, h, t) {
  const L = S.L, info = t.includes('-S'); if (!h.v6) return 'dhclient: IPv6 est désactivé sur ce poste.'; if (t.includes('-r')) { const s = h.l6 && L.D[h.l6.srv]; if (s) s.d6.bind = s.d6.bind.filter(b => b.duid !== X.cl6H(h).duid); h.l6 = null; X.compute(L); return ''; } X.go6(L, h, info ? 'info' : 'na'); const l = h.l6; X.compute(L); X.ev(L, 'dhclient', { d: h.name, ok: !!l, v6: 1 }); const o = ['Internet Systems Consortium DHCP Client 4.4.3-P1', `Listening on Socket/eth0`, `Sending on   Socket/eth0`], w = info ? 'Info-Request' : 'Solicit', q = info ? 'info-requests' : 'leases';
  if (!l) return [...o, `PRC: ${info ? 'Requesting information' : 'Soliciting for leases'} (INIT).`, ...[1050, 2110, 4220].map(n => `XMT: ${w} on eth0, interval ${n}ms.`), `No ${info ? 'reply' : 'DHCPv6 lease'} received.`].join('\n'); const s = f6(l.sll, true); return [...o, `PRC: ${info ? 'Requesting information' : 'Soliciting for leases'} (INIT).`, `XMT: ${w} on eth0, interval 1050ms.`, ...(info ? [`RCV: Reply message on eth0 from ${s}.`, 'PRC: Done.'] : [`RCV: Advertise message on eth0 from ${s}.`, 'RCV:  Advertisement recorded.', 'PRC: Selecting best advertised lease.', 'XMT: Request on eth0, interval 980ms.', `RCV: Reply message on eth0 from ${s}.`, `RCV:  | | X-- IAADDR ${f6(l.ip, true)}`, `RCV:  | | | X-- Preferred lifetime ${l.life[1]}.`, `RCV:  | | | X-- Max lifetime ${l.life[0]}.`, 'PRC: Bound to lease.'])].join('\n');
}
// capture d'une demande, vue du poste : sans offre, on ne voit que ses propres questions
function capture(S, h) {
  const L = S.L, c = X.cliHost(h), r = X.dora4(L, c), m = low(h.mac), T = k => { const [, z, x] = X.fmtClock(L).match(/^(\d+:\d+:)(\d+)/); return `${z}${String((+x + (r.ok ? 0 : [0, 3, 10, 22][k])) % 60).padStart(2, '0')}.${String(112043 + k * 20117).padStart(6, '0')}`; }, Q = k => `${T(k)} IP 0.0.0.0.68 > 255.255.255.255.67: BOOTP/DHCP, Request from ${m}, length 300`; X.ev(L, 'tcpdump', { d: h.name, ok: r.ok }); if (r.ok) X.compute(L);
  const s = r.ok && n2ip(r.relay ? r.lease.gw[0] || r.lease.sid : r.lease.sid), A = k => `${T(k)} IP ${s}.67 > ${n2ip(r.lease.ip)}.68: BOOTP/DHCP, Reply, length 300`, l = r.ok ? [Q(0), A(1), Q(2), A(3)] : [Q(0), Q(1), Q(2), Q(3)]; return ['tcpdump: verbose output suppressed, use -v[v]... for full protocol decode', 'listening on eth0, link-type EN10MB (Ethernet), snapshot length 262144 bytes', ...l, '^C', '4 packets captured'].join('\n');
}
function hostExec(S, line) {
  S.L.hold = null; const L = S.L, h = L.D[S.rn], raw = String(line || ''), root = /^\s*sudo\s/.test(raw), t = tokenize(raw.replace(/^\s*sudo\s+/, '')); if (!t.length) return { out: '' }; const c = t[0], me = X.hip(h), last = t[t.length - 1], dns4 = h.lease ? h.lease.dns.map(n2ip) : h.dns || [], dns6 = h.l6 ? h.l6.dns.map(x => f6(x, true)) : [], dom = (h.lease && h.lease.dom) || (h.l6 && h.l6.dom);
  if (c === 'clear') return { clear: true }; if (c === 'hostname') return { out: S.rn }; if (c === 'exit') return { out: 'logout' };
  if (c === 'help') return { out: 'Outils disponibles : ip address, ip route, ip -6 address, ip -6 route, ping [-c n] ADRESSE,\nsudo dhclient -v (demander un bail), sudo dhclient -r (le rendre), sudo dhclient -6 -v (DHCPv6 avec adresse),\nsudo dhclient -6 -S -v (DHCPv6 sans adresse), cat /etc/resolv.conf, resolvectl status, dig NOM,\nsudo tcpdump -n -i eth0 port 67 or port 68 (capture pendant une nouvelle demande)' };
  if (c === 'tcpdump') { if (!root) return { out: 'tcpdump: eth0: You don\'t have permission to perform this capture on that device' }; return { out: capture(S, h) }; }
  if (c === 'dig') { const n = t.slice(1).find(x => !/^[+@-]/.test(x)) || '.', q = [...dns4.map(x => [x, X.flow4(L, S.rn, ip2n(x), { pr: 'udp', dp: 53 }).ok]), ...dns6.map(x => [x, X.flow6(L, S.rn, p6(x)).ok])], z = q.find(x => x[1]); X.ev(L, 'dig', { d: S.rn, ok: !!z }); return { out: !q.length ? ';; no servers could be reached' : !z ? `;; communications error to ${q[0][0]}#53: timed out\n;; no servers could be reached` : `;; ANSWER SECTION:\n${(n + '.').padEnd(24)}300 IN A 10.10.20.80\n\n;; SERVER: ${z[0]}#53(${z[0]}) (UDP)` }; }
  if (c === 'dhclient') { if (!root) return { out: 'dhclient: this command must be run as root (sudo)' }; return { out: t.includes('-6') ? dhc6(S, h, t) : dhc4(S, h, t) }; }
  if (c === 'ip') {
    const six = t.includes('-6'), w = t.filter(x => x[0] !== '-')[1] || '', A = X.addrs6(L, h); X.ev(L, 'hostip', { d: S.rn });
    if (/^a/.test(w)) { const o = [`2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP group default qlen 1000`]; if (!six) { o.push(`    link/ether ${low(h.mac)} brd ff:ff:ff:ff:ff:ff`); if (me) o.push(`    inet ${n2ip(me.ip)}/${X.lenOf(me.m)} brd ${n2ip(X.bcast(me.ip, me.m))} scope global ${h.lease ? 'dynamic ' : ''}eth0`, `       valid_lft ${h.lease && !h.lease.inf ? Math.max(0, Math.round(h.lease.sec - (L.t - h.lease.t))) + 'sec' : 'forever'} preferred_lft ${h.lease && !h.lease.inf ? Math.max(0, Math.round(h.lease.sec - (L.t - h.lease.t))) + 'sec' : 'forever'}`); } if (h.v6) { for (const a of A) o.push(`    inet6 ${f6(a.ip, true)}/${a.l} scope global ${a.how === 'man' ? '' : 'dynamic '}${a.how === 'slaac' ? 'mngtmpaddr noprefixroute ' : ''}`, `       valid_lft ${a.how === 'dhcp' ? h.l6.life[0] : 2592000}sec preferred_lft ${a.how === 'dhcp' ? h.l6.life[1] : 604800}sec`); o.push(`    inet6 ${f6(X.llOf(h.mac), true)}/64 scope link`, '       valid_lft forever preferred_lft forever'); } return { out: o.join('\n') }; }
    if (/^r/.test(w)) { if (six) return { out: [...(h.ra || []).flatMap(r => r.pfx.map(p => `${f6(p.p, true)}/${p.l} dev eth0 proto ra metric 1024 pref medium`)), 'fe80::/64 dev eth0 proto kernel metric 256 pref medium', ...(h.gw6 ? [`default via ${f6(h.gw6, true)} dev eth0`] : (h.ra || []).slice(0, 1).map(r => `default via ${f6(r.ll, true)} dev eth0 proto ra metric 1024 expires 1712sec pref medium`))].join('\n') }; return { out: me ? (me.gw != null ? `default via ${n2ip(me.gw)} dev eth0 \n` : '') + `${n2ip(netOf(me.ip, me.m))}/${X.lenOf(me.m)} dev eth0 proto kernel scope link src ${n2ip(me.ip)} ` : '' }; } return { out: 'Usage: ip [ -6 ] { address | route }' };
  }
  if (c === 'cat') { if (last !== '/etc/resolv.conf') return { out: `cat: ${last}: No such file or directory` }; X.ev(L, 'resolv', { d: S.rn }); return { out: [...(dom ? ['search ' + dom] : []), ...[...dns4, ...dns6].map(x => 'nameserver ' + x)].join('\n') || '# aucun serveur DNS reçu' }; }
  if (c === 'resolvectl') { X.ev(L, 'resolv', { d: S.rn }); const n = [...dns4, ...dns6]; return { out: ['Global', '         Protocols: +LLMNR +mDNS -DNSOverTLS DNSSEC=no/unsupported', '  resolv.conf mode: stub', '', 'Link 2 (eth0)', `    Current Scopes: ${n.length ? 'DNS ' : ''}LLMNR/IPv4 LLMNR/IPv6`, ...(n.length ? [`       DNS Servers: ${n.join(' ')}`] : []), ...(dom ? [`        DNS Domain: ${dom}`] : [])].join('\n') }; }
  if (c === 'ping') {
    const k = t.indexOf('-c'), n = k > 0 ? Math.min(20, +t[k + 1] || 4) : 4, six = p6(last), ip = ip2n(last); if (ip == null && !six) return { out: t.length < 2 ? 'ping: usage error: Destination address required' : `ping: ${last}: Name or service not known` }; const r = six ? X.flow6(L, S.rn, six) : X.flow4(L, S.rn, ip), a = six ? f6(six, true) : n2ip(ip); X.ev(L, 'ping', { d: S.rn, dst: six ? f6(six) : a, ok: r.ok }); if (r.why === 'noip' || r.why === 'nogw') return { out: 'ping: connect: Network is unreachable' };
    const o = [`PING ${a} (${a}) 56(84) bytes of data.`]; if (r.ok) for (let i = 1; i <= n; i++) o.push(`64 bytes from ${a}: icmp_seq=${i} ttl=${(X.isDev(L.D[r.at]) ? 255 : 64) - r.hops.length} time=${(0.4 + r.hops.length * 0.5 + (X.hash(a + i) % 30) / 100).toFixed(2)} ms`); return { out: o.concat('', `--- ${a} ping statistics ---`, `${n} packets transmitted, ${r.ok ? n : 0} received, ${r.ok ? 0 : 100}% packet loss, time ${(n - 1) * 1001}ms`).join('\n') };
  }
  return { out: `-bash: ${c}: command not found` };
}

// ================================================================ adaptateur commun aux deux types de terminaux
function session(L, n) { if (X.isDev(L.D[n])) return iosSession(L, n); L.R[n] = L.R[n] || { out: [] }; return { L, rn: n, kind: 'sh', pending: null }; }
const ios = S => S.kind === 'ios', prompt = S => ios(S) ? iosPrompt(S) : `quentin@${S.rn}:~$ `, exec = (S, l) => ios(S) ? iosExec(S, l) : hostExec(S, l);
function complete(S, l) { if (ios(S)) return iosComplete(S, l); const t = tokenize(l); if (/\s$/.test(l) || !t.length) return null; const w = t[t.length - 1], head = l.slice(0, l.length - w.length), o = (t.length === 1 || (t.length === 2 && t[0] === 'sudo') ? HCMD : ['address', 'route', 'status', '/etc/resolv.conf']).filter(x => x.startsWith(w)); return o.length === 1 ? head + o[0] + ' ' : null; }
const help = (S, l) => ios(S) ? iosHelp(S, l) : '';
function classify(t) {
  if (/%(DHCPD-4|LINK-5-CHANGED)|there is no address pool|is empty\.$|inconsistent relay|giaddr is zero|Matching pool cannot|-AVAIL|Timed out Selecting|No allocation possible/.test(t)) return 'err'; if (/^\w{3} +\d+ [\d:.]+: %/.test(t)) return 'log'; if (/^\w{3} +\d+ [\d:.]+: /.test(t)) return 'dbg'; if (/^\[Simulateur/.test(t)) return 'log';
  if (/^!+$|^Success rate is (100|80) percent|, 0% packet loss|^bound to |PRC: (Bound|Done)/.test(t)) return 'okk'; if (/^(\.+|(U\.)+U?)$|^Success rate is 0 percent|100% packet loss|^No (DHCPOFFERS|working|DHCPv6|reply)|Network is unreachable/.test(t)) return 'err'; return null;
}

// ================================================================ onglets et topologie
function state(L, h) { const a = X.hip(h), v = X.addrs6(L, h); if (h.only6) return v.length ? f6(v.find(x => x.how === 'dhcp') ? v.find(x => x.how === 'dhcp').ip : v[0].ip, true).replace(/^2001:db8:/, '…') : 'aucune adresse'; if (!a) return 'aucune adresse'; if (h.want && !X.quietly(L, () => X.svcOk(L, h))) return h.os === 'phone' ? 'non enregistré' : h.os === 'ap' ? 'sans contrôleur' : 'ne démarre pas'; return n2ip(a.ip); }
const okH = (L, h) => { const s = state(L, h); return /[.:]/.test(s); };
const subR = (L, d) => { const l = Object.keys(d.ifs).map(n => X.ip4(d.ifs[n])).filter(Boolean)[0], n = d.dh.bind.length + d.d6.bind.length, w = Object.keys(d.dh.pools).length + Object.keys(d.d6.pools).length; return w ? `${n} ${n > 1 ? 'baux' : 'bail'}` : Object.values(d.ifs).some(i => i.help.length || i.r6.length) ? 'relais' : l ? n2ip(l.ip) : 'à configurer'; };
function tabInfo(L, n) { const d = L.D[n]; return X.isDev(d) ? { ok: !d.dh.conf.length, label: subR(L, d) } : { ok: okH(L, d), label: state(L, d) }; }
const legend = '<span class="full">lien actif</span><span class="down">interface coupée</span><span class="stuck">client sans service</span>';
const IC = {
  linux: (x, y) => `<rect x="${x - 17}" y="${y - 13}" width="34" height="23" rx="3"/><path d="M${x - 8},${y + 15}h16M${x},${y + 10}v5"/>`, srv: (x, y) => `<rect x="${x - 15}" y="${y - 16}" width="30" height="32" rx="3"/><path d="M${x - 9},${y - 7}h18M${x - 9},${y + 1}h18M${x - 9},${y + 9}h9"/>`,
  phone: (x, y) => `<rect x="${x - 13}" y="${y - 16}" width="26" height="31" rx="4"/><path d="M${x - 7},${y - 9}h14M${x - 6},${y}h2M${x - 1},${y}h2M${x + 4},${y}h2M${x - 6},${y + 6}h2M${x - 1},${y + 6}h2M${x + 4},${y + 6}h2"/>`, ap: (x, y) => `<circle cx="${x}" cy="${y + 7}" r="4"/><path d="M${x - 9},${y}a13,13 0 0 1 18,0M${x - 15},${y - 7}a22,22 0 0 1 30,0"/>`,
  printer: (x, y) => `<rect x="${x - 17}" y="${y - 5}" width="34" height="16" rx="3"/><path d="M${x - 10},${y - 5}v-10h20v10M${x - 10},${y + 5}h20"/>`, cam: (x, y) => `<rect x="${x - 16}" y="${y - 10}" width="24" height="17" rx="3"/><path d="M${x + 8},${y - 3}l9,-5v14l-9,-5M${x - 4},${y + 7}v8"/>`, pxe: (x, y) => `<rect x="${x - 17}" y="${y - 13}" width="34" height="23" rx="3"/><path d="M${x - 8},${y + 15}h16M${x},${y - 7}v7l4,3"/>`,
};
function drawTopo(svg, lab, L, sel, RT, esc) {
  RT = RT || G.ROUTER_SVG; esc = esc || esc0; const VB = '0 0 760 340'; if (svg.getAttribute && svg.getAttribute('viewBox') !== VB) svg.setAttribute('viewBox', VB); const P = lab.pos || {}; let s = '', lb = '';
  const tag = (x, y, t, c) => { const w = t.length * 6.7 / 2 + 4; lb += `<rect x="${(x - w).toFixed(1)}" y="${(y - 10).toFixed(1)}" width="${(2 * w).toFixed(1)}" height="14" rx="3" class="dh-tbg"/><text x="${x.toFixed(1)}" y="${y.toFixed(1)}" class="tif ${c || ''}">${esc(t)}</text>`; };
  for (const g of L.segs) {
    const E = g.ends.filter(e => P[e.d]), st = e => { const d = L.D[e.d]; return X.isDev(d) ? X.ifUp(L, d, e.i) ? 'full' : 'down' : okH(L, d) ? 'full' : 'stuck'; };
    if (E.length < 2) continue; const at_ = P[g.id] || (E.length === 2 ? null : [380, 170]); if (!at_) { const [a, b] = E, [x1, y1] = P[a.d], [x2, y2] = P[b.d], l = Math.hypot(x2 - x1, y2 - y1) || 1; s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="lk ${[st(a), st(b)].includes('down') ? 'down' : 'full'}"/>`; [[a, x1, y1, 1], [b, x2, y2, -1]].forEach(([e, x, y, k]) => { const f = Math.abs(y2 - y1) > 30, w = f ? l * .55 : Math.min(l * .3, 74); if (e.i !== 'eth0') tag(x + (x2 - x1) / l * w * k, y + (y2 - y1) / l * w * k + (f ? 4 : -8), e.i); }); continue; }
    const [sx, sy] = at_; for (const e of E) { const [x, y] = P[e.d]; s += `<line x1="${sx}" y1="${sy}" x2="${x}" y2="${y}" class="lk ${st(e)}"/>`; if (e.i !== 'eth0') { const l = Math.hypot(sx - x, sy - y) || 1, dd = Math.abs(sy - y) > 30 ? Math.min(l * .55, 92) : l * .45; tag(x + (sx - x) / l * dd, y + (sy - y) / l * dd + (Math.abs(sy - y) > 30 ? 4 : -8), e.i); } }
    const nm = ((lab.seg || {})[g.id] || g.id) + (g.snoop ? ' · snooping' : ''), w = Math.max(66, nm.length * 7 + 18); lb += `<g class="dh-lan"><rect x="${sx - w / 2}" y="${sy - 12}" width="${w}" height="24" rx="8"/><text x="${sx}" y="${sy + 4}">${esc(nm)}</text></g>`;
  }
  s += lb;
  for (const [n, [x, y]] of Object.entries(P)) {
    const d = L.D[n]; if (!d) continue; const term = !!(lab.routers || {})[n], small = d.kind === 'host', t2 = small ? state(L, d) : subR(L, d), bad = small && !okH(L, d), w = Math.max(n.length * 8, t2.length * 6.8) / 2 + 4;
    s += `<g class="tnode ${sel === n ? 'sel' : ''} ${term ? '' : 'dh-passive'}" ${term ? `data-r="${n}" tabindex="0" role="button" aria-label="Terminal de ${n}, ${esc(t2)}"` : ''}><circle cx="${x}" cy="${y + 6}" r="${small ? 26 : 36}" fill="transparent"/><rect x="${x - w}" y="${y + (small ? 18 : 22)}" width="${2 * w}" height="30" rx="4" class="dh-tbg"/>${small ? `<g class="dh-hst ${bad ? 'bad' : ''}">${(IC[d.os] || IC.linux)(x, y)}</g>` : RT(x, y, 22, '')}<text x="${x}" y="${y + (small ? 30 : 35)}" class="tnm ${small ? 'sm' : ''}">${esc(n)}</text><text x="${x}" y="${y + (small ? 43 : 48)}" class="trid ${bad ? 'dh-badt' : ''}">${esc(t2)}</text></g>`;
  }
  svg.innerHTML = s;
}
Object.assign(X, { iosSession, iosExec });
G.ENGINE = { createLab: X.createLab, snapshot: X.snapshot, restore: X.restore, tick: X.tick, api: X.api, session, prompt, exec, complete, help, classify, tabInfo, legend, drawTopo };
X.E = G.ENGINE;
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

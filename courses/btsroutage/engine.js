/* Uptime, cours btsroutage : interpréteur IOS XE 17.12 des routeurs, PowerShell des postes Windows, schéma SVG et G.ENGINE.
   Les commandes sont décrites par des motifs (« ip route IP:p IP:m IP:nh ») : abréviations, ambiguïtés, position du
   marqueur « ^ », commandes incomplètes, aide « ? » et complétion en découlent toutes. Après une erreur, le message de
   l'outil reste intact et une ligne [Aide] l'explique en français. Base : moteur d'encsvc, copié puis réduit. */
(function (G) {
'use strict';
const X = G.BTR;
if (!X) throw new Error('btsroutage : sim.js doit être chargé avant engine.js');
const { ip2n, n2ip, isMask, maskOf, netOf, same, normIf, longIf, pad, show } = X;
const esc0 = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const aide = t => '\n[Aide] ' + t;

// ================================================================ motifs de commande
/* motif : mots-clés, <min-max:nom>, IP:nom, WORD:nom, LINE:nom, IF:nom, PORT:nom, {a|b:nom}, [facultatif], (x|y z) */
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
  if ((m = p.match(/^(IP|WORD|LINE|IF|PORT):(\w+)$/))) return { t: m[1], n: m[2], h: { IP: 'A.B.C.D', WORD: 'WORD', LINE: 'LINE', IF: 'IF', PORT: '<0-65535>' }[m[1]] };
  return { t: 'kw', w: p };
}
const C = (pat, f, o = {}) => expand(pat).map(els => { let k = els.length; while (k > 0 && els[k - 1].t !== 'kw') k--; return { els, f, no: o.no != null ? o.no : k, noOnly: o.noOnly, d: o.d }; });
// une étape : mots possibles et état suivant
function test(e, tk, nx) {
  const l = tk.toLowerCase();
  if (e.t === 'kw') return e.w.startsWith(l) ? { lit: e.w, ex: e.w === l } : null;
  if (e.t === 'alt') { const c = e.o.filter(x => x.startsWith(l)); if (!c.length) return null; const ex = c.find(x => x === l); return { lits: ex ? [ex] : c, ex: !!ex, v: ex || c[0] }; }
  if (e.t === 'num') return /^\d+$/.test(tk) && +tk >= e.lo && +tk <= e.hi ? { v: +tk } : null;
  if (e.t === 'IP') { const v = ip2n(tk); return v == null ? null : { v }; }
  if (e.t === 'PORT') return /^\d+$/.test(tk) && +tk < 65536 ? { v: +tk } : X.PORTN[l] != null ? { v: l } : null;
  if (e.t === 'IF') { let v = /\d/.test(tk) ? normIf(tk) : null; if (v) return { v }; if (/^[a-z-]+$/i.test(tk) && nx && /^\d/.test(nx) && (v = normIf(tk + nx))) return { v, two: true }; return null; }
  if (e.t === 'LINE') return { v: null, line: true };
  return { v: tk };
}
function match(list, toks, neg) {
  let st = list.map(c => ({ c, i: 0, a: {}, sk: 0 }));
  for (let k = 0; k < toks.length; k++) {
    const nx = []; const lits = new Set(); let ex = false;
    for (const s of st) {
      if (s.sk) { nx.push(Object.assign({}, s, { sk: 0 })); continue; } if (s.end) { nx.push(s); continue; } const e = s.c.els[s.i]; if (!e) continue; const r = test(e, toks[k], toks[k + 1]); if (!r) continue;
      const a = Object.assign({}, s.a); if (e.n) a[e.n] = r.line ? toks.slice(k).join(' ') : r.v; (r.lits || (r.lit ? [r.lit] : [])).forEach(x => lits.add(x)); if (r.ex) ex = true;
      nx.push({ c: s.c, i: s.i + 1, a, sk: r.two ? 1 : 0, end: !!r.line, lit: !!(r.lit || r.lits), ex: !!r.ex });
    }
    if (!nx.length) return { err: 'inv', pos: k };
    if (ex) st = nx.filter(s => s.ex || s.sk || s.end); else if (lits.size > 1) return { err: 'amb' }; else if (lits.size === 1) st = nx.filter(s => s.lit || s.end); else st = nx;
  }
  const full = st.filter(s => s.i === s.c.els.length && !s.sk && (neg || !s.c.noOnly)); if (full.length) return full[0];
  if (neg) { const t = st.filter(s => s.i >= s.c.no); if (t.length) return t[0]; }
  return { err: 'inc' };
}

// ================================================================ modes et session
const PM = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#', rtr: '(config-router)#', std: '(config-std-nacl)#', ext: '(config-ext-nacl)#', trk: '(config-track)#' };
const isCfg = m => m !== 'exec' && m !== 'priv';
const DV = S => S.L.D[S.rn], IFC = S => DV(S).ifs[S.ifn], OS = S => DV(S).ospf;
const INC = '% Incomplete command.\n', INV = { inv: 1 }, RELOAD = '% OSPF: Reload or use "clear ip ospf process" command, for this to take effect';
function iosSession(L, rn) { L.R[rn] = L.R[rn] || { out: [] }; return { L, rn, kind: 'ios', mode: 'exec', ifn: null, x: null, pending: null }; }
const iosPrompt = S => DV(S).host + PM[S.mode];
const tokenize = s => s.trim().split(/\s+/).filter(Boolean);
function caret(S, line, pos) { const t = tokenize(line); let idx = 0, from = 0; for (let i = 0; i < t.length; i++) { const j = line.indexOf(t[i], from); if (i === pos) { idx = j; break; } from = j + t[i].length; idx = from + 1; } return ' '.repeat(iosPrompt(S).length + Math.max(0, idx)) + '^\n% Invalid input detected at \'^\' marker.'; }
function pipes(text, ps) {
  let l = text.split('\n');
  for (const p of ps) {
    const t = tokenize(p); if (!t.length) continue; const k = t[0].toLowerCase(); let re; try { re = new RegExp(t.slice(1).join(' ')); } catch (e) { re = /$^/; }
    if ('include'.startsWith(k)) l = l.filter(x => re.test(x)); else if ('exclude'.startsWith(k)) l = l.filter(x => !re.test(x)); else if ('begin'.startsWith(k)) { const i = l.findIndex(x => re.test(x)); l = i < 0 ? [] : l.slice(i); }
    else if ('section'.startsWith(k)) { const o = []; let on = false; for (const x of l) { if (!/^\s/.test(x)) on = re.test(x); if (on) o.push(x); } l = o; } else if ('count'.startsWith(k)) l = ['Number of lines which match regexp = ' + l.filter(x => re.test(x)).length];
  }
  return l.join('\n');
}

// ================================================================ configuration : interface
const chkIp = (ip, m) => !isMask(m) ? `Bad mask 0x${m.toString(16).toUpperCase()} for address ${n2ip(ip)}` : m !== 0xffffffff && m !== 0xfffffffe && (netOf(ip, m) === ip || ((ip | m) >>> 0) === 0xffffffff) ? `Bad mask /${X.lenOf(m)} for address ${n2ip(ip)}` : null;
function doInterface(S, a, neg) {
  const d = DV(S), n = a.i; if (neg) { if (/^Lo/.test(n)) { delete d.ifs[n]; return ''; } return INV; }
  if (!d.ifs[n]) { if (n.startsWith('Lo')) d.ifs[n] = X.mkIf(); else return INV; } S.mode = 'if'; S.ifn = n; S.x = null; return '';
}
function ipAddress(S, a, neg) {
  const i = IFC(S), d = DV(S); if (neg) { if (a.sec) i.sec = i.sec.filter(x => x.ip !== a.ip); else { i.ip = i.mask = null; i.sec = []; } return ''; }
  const e = chkIp(a.ip, a.m); if (e) return e;
  for (const [n, o] of Object.entries(d.ifs)) if (n !== S.ifn && o.ip != null && same(o.ip, a.ip, o.mask & a.m)) return `% ${n2ip(netOf(a.ip, a.m))} overlaps with ${longIf(n)}`;
  if (a.sec) i.sec.push({ ip: a.ip, mask: a.m }); else { i.ip = a.ip; i.mask = a.m; } return '';
}
const mkHs = g => ({ g, ip: null, set: false, sec: [], prio: 100, pre: false, dly: 0, rel: 0, hello: 3000, hold: 10000, auth: null, trk: [], name: null });
const HS = f => (S, a, neg) => { const i = IFC(S), g = a.g || 0; if (neg && !i.hs[g]) return ''; const h = i.hs[g] || (i.hs[g] = mkHs(g)); return f(S, h, a, neg, i) || ''; };
const hsIp = HS((S, h, a, neg, i) => { if (neg) { delete i.hs[h.g]; return ''; } if (a.ip != null && a.ip === i.ip) return '% Address cannot equal interface IP address'; h.set = true; if (a.ip != null) h.ip = a.ip; return a.ip != null && i.ip != null && !same(i.ip, a.ip, i.mask) ? '% Warning: address is not within a subnet on this interface' : ''; });
// ================================================================ configuration : OSPF
function routerOspf(S, a, neg) { const d = DV(S); if (neg) { d.ospf = null; return ''; } if (d.ospf && d.ospf.pid !== a.pid) return `[Aide] ce simulateur ne gère qu'un processus OSPF par routeur : continue avec router ospf ${d.ospf.pid}.`; d.ospf ||= { pid: a.pid, rid: null, arid: null, nets: [], pas: [], pasDef: false, npas: [], dio: null, red: {} }; S.mode = 'rtr'; S.x = null; return ''; }
const hasNb = S => S.L.c.os.oif.some(x => x.d === S.rn && x.nb.some(n => n.st === 'FULL'));
function rid(S, a, neg) { const o = OS(S); o.rid = neg ? null : a.ip; if (S.L.boot || !hasNb(S)) { o.arid = null; return ''; } return o.arid === o.rid ? '' : RELOAD; }
function network(S, a, neg) { const o = OS(S), ar = a.ar != null ? a.ar : a.aip, ip = netOf(a.ip, ~a.wc >>> 0); const eq = n => n.ip === ip && n.wc === a.wc; if (neg) { const k = o.nets.length; o.nets = o.nets.filter(n => !eq(n) || n.area !== ar); return k === o.nets.length ? '% OSPF: Network statement not found' : ''; } o.nets = o.nets.filter(n => !eq(n)); o.nets.push({ ip, wc: a.wc, area: ar }); return ''; }
function passive(S, a, neg) { const o = OS(S), n = a.i; if (!DV(S).ifs[n]) return INV; const L1 = o.pasDef ? 'npas' : 'pas', add = o.pasDef ? neg : !neg; o[L1] = o[L1].filter(x => x !== n); if (add) o[L1].push(n); return ''; }
const clrOspf = S => { const o = OS(S); if (!o) return ''; return { ask: 'Reset ALL OSPF processes? [no]: ', then: x => { if (!/^y(es)?$/i.test(x)) return ''; const L = S.L, all = L.D[S.rn].ospf; const keep = all.nets; all.nets = []; const f = Object.values(DV(S).ifs), oa = f.map(i => i.oa); f.forEach(i => { i.oa = null; }); X.compute(L); all.nets = keep; f.forEach((i, k) => { i.oa = oa[k]; }); all.arid = null; X.ev(L, 'clrospf', { d: S.rn }); return ''; } }; };
// ================================================================ configuration : NAT
const natDyn = (S, a, neg) => {
  const d = DV(S), n = d.nat, k = n.dyn.findIndex(r => r.acl === String(a.acl));
  if (neg) {
    if (k < 0) return '% NAT: rule not found'; const r = n.dyn[k], used = n.tr.some(t => t.rid === r.id), go = () => { n.tr = n.tr.filter(t => t.rid !== r.id); n.dyn = n.dyn.filter(x => x !== r); return ''; };
    if (!used) return go(); return { ask: 'Dynamic mapping in use, do you want to delete all entries? [no]: ', then: x => /^y(es)?$/i.test(x) ? go() : '' };
  }
  if (a.i && !d.ifs[a.i]) return INV; if (a.pool && !n.pool[a.pool]) return `%Pool ${a.pool} not found`;
  if (k >= 0) { const r = n.dyn[k]; if (n.tr.some(t => t.rid === r.id) && (r.pool !== (a.pool || null) || r.ifn !== (a.i || null) || r.over !== !!a.over)) return '%Dynamic mapping in use, cannot change'; n.dyn.splice(k, 1); }
  n.dyn.push({ id: n.id++, acl: String(a.acl), pool: a.pool || null, ifn: a.i || null, over: !!a.over }); return '';
};
const natSt = (S, a, neg) => {
  const d = DV(S), n = d.nat, r = { pr: a.pr || null, il: a.il, ilp: a.lp != null ? X.portNum(a.lp) : null, ig: a.ig != null ? a.ig : null, igp: a.gp != null ? X.portNum(a.gp) : null, ifn: a.i || null, ext: !!a.pr };
  const eq = q => q.pr === r.pr && q.il === r.il && q.ilp === r.ilp && (r.ifn ? q.ifn === r.ifn : q.ig === r.ig) && q.igp === r.igp;
  if (neg) { const k = n.st.findIndex(eq); if (k < 0) return '% NAT: Translation not found'; const g = X.natIfIp(d, r), kid = t => t.kind === 'stx' && t.il === r.il && t.ig === g && (!r.pr || (t.pr === r.pr && t.igp === r.igp)), go = () => { n.st = n.st.filter(q => !eq(q)); n.tr = n.tr.filter(t => !kid(t)); return ''; };
    if (!n.tr.some(kid)) return go(); return { ask: 'Static entry in use, do you want to delete child entries? [no]: ', then: x => /^y(es)?$/i.test(x) ? go() : '' }; }
  if (n.st.some(eq)) return ''; const c = n.st.find(q => q.ig === r.ig && r.ig != null && q.pr === r.pr && q.igp === r.igp) || (r.ifn && n.st.find(q => q.ifn === r.ifn && q.pr === r.pr && q.igp === r.igp)) || (!r.pr && n.st.find(q => !q.pr && q.il === r.il));
  if (c) return `% similar static entry (${n2ip(c.il)} -> ${n2ip(X.natIfIp(d, c) || 0)}) already exists`;
  if (!r.pr && Object.values(d.ifs).some(i => i.ip === r.ig)) return `% ${n2ip(r.ig)} is in use by an interface: use the interface keyword with a port`; n.st.push(r); return '';
};
const natPool = (S, a, neg) => { const n = DV(S).nat; if (neg) { const p = n.pool[a.n]; if (!p) return `%Pool ${a.n} not found`; if (n.dyn.some(r => r.pool === a.n)) return `%Pool ${a.n} in use, cannot destroy`; delete n.pool[a.n]; return ''; } const m = a.m != null ? a.m : maskOf(a.l); if (!isMask(m)) return '% Invalid netmask'; if (a.b < a.a) return '%End address less than start address'; if (!same(a.a, a.b, m)) return '%Start and end addresses on different subnets'; const o = n.pool[a.n]; if (o && n.dyn.some(r => r.pool === a.n) && n.tr.some(t => t.pool === a.n)) return `%Pool ${a.n} in use, cannot redefine`; n.pool[a.n] = { name: a.n, a: a.a, b: a.b, m, id: o ? o.id : n.pid++ }; return ''; };
function natIf(S, a, neg) { const i = IFC(S); i.nat = neg ? null : a.s; if (neg || DV(S).nat.tr.length) DV(S).nat.tr = DV(S).nat.tr.filter(t => t.kind === 'dyn' && !neg); return ''; }
// ================================================================ configuration : listes de filtrage, routes, objets suivis
function acl(S, name, std, neg) { const d = DV(S); name = String(name); if (neg) { delete d.acl[name]; return ''; } const o = d.acl[name]; if (o && o.std !== std) return '% A named access list with this name already exists'; d.acl[name] ||= { std, ent: [] }; S.mode = std ? 'std' : 'ext'; S.x = name; return ''; }
const aArg = (a, k) => a[k + 'h'] != null ? [a[k + 'h'], 0] : a[k] != null ? [netOf(a[k], ~(a[k + 'w'] || 0) >>> 0), a[k + 'w'] || 0] : 'any';
function putAce(d, name, std, a, neg) {
  const l = d.acl[name] ||= { std, ent: [] }, e = a.rem != null ? { rem: a.rem } : { act: a.act, s: aArg(a, 's') }; if (!std && !e.rem) Object.assign(e, { pr: String(a.pr), d: aArg(a, 'd'), sp: a.sp, dp: a.dp, est: !!a.est, ic: a.ic, log: !!a.log });
  const eq = x => JSON.stringify([x.rem, x.act, x.pr, x.s, x.d, x.sp, x.dp, !!x.est, x.ic]) === JSON.stringify([e.rem, e.act, e.pr, e.s, e.d, e.sp, e.dp, !!e.est, e.ic]);
  if (neg) { l.ent = l.ent.filter(x => a.seq != null && !a.act ? x.seq !== a.seq : !eq(x)); return ''; } const dup = l.ent.find(eq); if (dup) return a.seq != null && a.seq !== dup.seq ? `%Duplicate ${e.act || 'remark'} statement ignored.` : ''; if (a.seq != null && l.ent.some(x => x.seq === a.seq)) return '% Duplicate sequence number';
  e.seq = a.seq != null ? a.seq : (l.ent.length ? Math.max(...l.ent.map(x => x.seq)) + 10 : 10); l.ent.push(e); l.ent.sort((x, y) => x.seq - y.seq); return '';
}
const ACE = p => (S, a, neg) => putAce(DV(S), S.x, p, a, neg);
function doRoute(S, a, neg) {
  const d = DV(S), p = netOf(a.p, a.m); if (!isMask(a.m)) return '%Inconsistent address and mask'; if (p !== a.p) return '%Inconsistent address and mask'; const eq = r => r.p === p && r.m === a.m && (a.nh == null || r.nh === a.nh) && (!a.i || r.ifn === a.i);
  if (neg) { const k = d.routes.length; d.routes = d.routes.filter(r => !eq(r)); return k === d.routes.length ? '%No matching route to delete' : ''; } if (a.nh == null && !a.i) return INC;
  d.routes = d.routes.filter(r => !(r.p === p && r.m === a.m && r.nh === (a.nh == null ? null : a.nh) && r.ifn === (a.i || null))); d.routes.push({ p, m: a.m, nh: a.nh == null ? null : a.nh, ifn: a.i || null, ad: a.ad || 1, track: a.trk == null ? null : a.trk, name: a.name || null }); return '';
}
function doTrack(S, a, neg) { const d = DV(S); if (neg) { delete d.trk[a.n]; return ''; } if (!a.i && !d.trk[a.n]) return INC; if (a.i) d.trk[a.n] = { ifn: a.i }; S.mode = 'trk'; S.x = a.n; return ''; }

// ================================================================ commandes d'exécution
const SH = f => (S, a) => f(S.L, DV(S), a, S) || '';
// interfaces adressées mais tombées au moment du test : prouve qu'un essai a été fait pendant une coupure
const offs = L => Object.keys(L.D).filter(d => X.isDev(L.D[d])).flatMap(d => X.down(L, d).map(i => d + '|' + i));
function doPing(S, a) {
  const L = S.L, d = DV(S); let src = null; if (a.i) { if (!d.ifs[a.i] || d.ifs[a.i].ip == null) return '% Invalid source interface - IP not enabled or interface is down'; src = d.ifs[a.i].ip; } if (a.sip != null) { if (!Object.values(d.ifs).some(i => i.ip === a.sip)) return '% Invalid source address- IP address not on any of our up interfaces'; src = a.sip; }
  const n = a.r || 5, r = X.flow(L, S.rn, a.ip, { src }); X.ev(L, 'ping', { d: S.rn, dst: n2ip(a.ip), ok: r.ok, why: r.why, src: src == null ? null : n2ip(src), off: offs(L) });
  const U = !r.ok && r.way === 'aller' && (r.why === 'noroute' || r.why === 'acl') && r.at !== S.rn, first = r.ok && !(L.st.arp || []).includes(S.rn + a.ip); if (r.ok) (L.st.arp ||= []).push(S.rn + a.ip); const k = r.ok ? n - (first ? 1 : 0) : 0, m = 1 + X.hash(n2ip(a.ip)) % 4;
  const o = ['Type escape sequence to abort.', `Sending ${n}, 100-byte ICMP Echos to ${n2ip(a.ip)}, timeout is 2 seconds:`, ...(src != null ? [`Packet sent with a source address of ${n2ip(src)} `] : []), r.ok ? (first ? '.' : '') + '!'.repeat(k) : U ? 'U.'.repeat(n).slice(0, n) : '.'.repeat(n), `Success rate is ${Math.round(100 * k / n)} percent (${k}/${n})${k ? `, round-trip min/avg/max = ${m}/${m}/${m + 1} ms` : ''}`].join('\n');
  return r.ok ? o : o + aide(U ? '« U » : un routeur du chemin a répondu « injoignable ». Il n\'a pas de route, ou une liste de filtrage a refusé le paquet.' : 'un point : aucune réponse dans le délai. Le paquet s\'est perdu à l\'aller, ou la réponse au retour.');
}
function doTrace(S, a) {
  const L = S.L, d = DV(S), rt = X.lookup(L, d, a.ip), o = ['Type escape sequence to abort.', `Tracing the route to ${n2ip(a.ip)}`, 'VRF info: (vrf in name/id, vrf out name/id)']; X.ev(L, 'trace', { d: S.rn, dst: n2ip(a.ip) }); if (!rt) return o.concat('  1  *  *  * ').join('\n');
  const src = a.i && d.ifs[a.i] ? d.ifs[a.i].ip : null, r = X.flow(L, S.rn, a.ip, { src }), H = r.hops || []; H.forEach((h, k) => o.push(`${X.lpad(k + 1, 3)} ${n2ip(h.ip)} ${k + 1} msec ${k + 1} msec ${k + 2} msec`)); if (!r.ok) { if (r.way === 'aller' && r.rip && (r.why === 'noroute' || r.why === 'acl')) { if (r.why === 'noroute') o.pop(); o.push(`${X.lpad(o.length - 2, 3)} ${n2ip(r.rip)} ${r.why === 'acl' ? '!A  *  !A ' : '!H  *  !H '}`); } else o.push(`${X.lpad(H.length + 1, 3)}  *  *  * `, `${X.lpad(H.length + 2, 3)}  *  *  * `); } return o.join('\n');
}
const cfgMsg = S => { if (!S.L.boot) X.emit(S.L, S.rn, '%SYS-5-CONFIG_I: Configured from console by console'); };
const leave = S => { if (S.mode === 'exec' || S.mode === 'priv') { S.mode = 'exec'; return ''; } S.mode = S.mode === 'conf' ? 'priv' : 'conf'; if (S.mode === 'priv') cfgMsg(S); S.ifn = S.x = null; return ''; };
const saveNow = S => { const d = DV(S); d.start = X.runCfg(S.L, S.rn); X.ev(S.L, 'save', { d: S.rn }); return 'Building configuration...\n[OK]'; };
const doReload = S => { const go = { ask: 'Proceed with reload? [confirm]', then: x => { if (/^n/i.test(x)) return ''; X.reload(S.L, S.rn); S.mode = 'exec'; S.ifn = S.x = null; X.ev(S.L, 'reload', { d: S.rn }); return '\n*** System restart ***\n(le routeur redémarre, environ deux minutes en vrai)\n\nPress RETURN to get started!\n'; } }; return DV(S).start === X.runCfg(S.L, S.rn) ? go : { ask: 'System configuration has been modified. Save? [yes/no]: ', then: x => { if (/^y/i.test(x)) saveNow(S); return go; } }; };
// « reload in 10 » : si l'on se coupe l'accès, le routeur relira tout seul sa configuration enregistrée
const reloadIn = (S, a) => { const L = S.L, d = DV(S), go = () => ({ ask: `Reload scheduled in ${a.mn} minute${a.mn > 1 ? 's' : ''} by console\nReload reason: Reload Command\nProceed with reload? [confirm]`, then: x => { if (/^n/i.test(x)) return ''; d.rl = L.t + a.mn * 60; X.ev(L, 'reloadin', { d: S.rn }); return ''; } }); return d.start === X.runCfg(L, S.rn) ? go() : { ask: 'System configuration has been modified. Save? [yes/no]: ', then: x => { if (/^y/i.test(x)) saveNow(S); return go(); } }; };
const cfgOut = t => `Building configuration...\n\nCurrent configuration : ${t.length + 1180} bytes\n!\n${t}`;
const seen = (k, f) => SH((L, d, a, S) => { X.ev(L, 'show', { d: S.rn, w: k }); return f(L, d, a, S); });
const DBG = (S, a, neg) => { DV(S).dbg['ip nat'] = !neg; X.ev(S.L, 'debug', { d: S.rn, on: !neg }); return 'IP NAT debugging is ' + (neg ? 'off' : 'on'); };

let CM = null;
function build() {
  const rowsN = (L, d) => X.natRows(d).length;
  const SHOW = [
    ...C('show running-config', seen('run', (L, d, a, S) => cfgOut(X.runCfg(L, S.rn)))), ...C('show running-config interface IF:i', seen('run', (L, d, a) => d.ifs[a.i] ? cfgOut(X.runIf(L, d, a.i) + '\nend') : INV)), ...C('show startup-config', SH((L, d) => d.start || 'startup-config is not present')),
    ...C('show version', SH(show.version)), ...C('show reload', SH(show.reload)), ...C('show interfaces IF:i', seen('int', (L, d, a) => d.ifs[a.i] ? show.int(L, d, a.i) : INV)), ...C('show interfaces description', seen('int', show.intDesc)), ...C('show interfaces', seen('int', (L, d) => Object.keys(d.ifs).map(n => show.int(L, d, n)).join('\n'))), ...C('show clock', SH(L => X.fmtClock(X.nowMs(L)))),
    ...C('show ip interface brief', seen('brief', show.ipBrief)), ...C('show ip interface IF:i', seen('ipint', (L, d, a) => d.ifs[a.i] ? show.ipInt(L, d, a.i) : INV)), ...C('show ip interface', SH((L, d) => Object.keys(d.ifs).map(n => show.ipInt(L, d, n)).join('\n'))),
    ...C('show ip route', seen('route', (L, d) => show.route(L, d))), ...C('show ip route {ospf|static|connected:k}', seen('route', (L, d, a) => show.route(L, d, null, a.k))), ...C('show ip route IP:ip', seen('route', (L, d, a) => show.route(L, d, a.ip))), ...C('show ip arp', SH(show.arp)), ...C('show arp', SH(show.arp)),
    ...C('show [ip] access-lists [WORD:n]', SH((L, d, a, S) => { X.ev(L, 'show', { d: S.rn, w: 'acl', hit: Object.values(d.acl).some(l => l.ent.some(x => x.act === 'deny' && x.hits)) }); return show.acl(d, a.n); })),
    ...C('show ip protocols', seen('proto', show.proto)), ...C('show ip ospf', SH(show.ospf)), ...C('show ip ospf neighbor', seen('nbr', (L, d) => show.nbr(L, d))), ...C('show ip ospf neighbor detail', seen('nbr', (L, d) => show.nbr(L, d, true))), ...C('show ip ospf interface', seen('oif', (L, d) => show.oif(L, d))), ...C('show ip ospf interface brief', seen('oif', (L, d) => show.oif(L, d, null, true))), ...C('show ip ospf interface IF:i', seen('oif', (L, d, a) => show.oif(L, d, a.i))),
    ...C('show standby', seen('standby', (L, d) => show.standby(L, d))), ...C('show standby brief', seen('standby', (L, d) => show.standby(L, d, null, null, true))), ...C('show track', SH(show.track)),
    ...C('show ip nat translations', SH((L, d, a, S) => { X.ev(L, 'show', { d: S.rn, w: 'nattr', n: rowsN(L, d), net: d.nat.st.length > 0 && d.nat.st.every(r => r.pr) }); return show.natTr(L, d); })), ...C('show ip nat translations verbose', SH((L, d) => show.natTr(L, d, true))), ...C('show ip nat statistics', seen('natst', show.natStat)),
    ...C('show logging', seen('log', (L, d) => show.log(d))), ...C('show debugging', SH((L, d) => d.dbg['ip nat'] ? 'Generic IP:\n  IP NAT debugging is on' : '')),
  ];
  const PING = [...C('ping [ip] IP:ip [source (IF:i|IP:sip)] [repeat <1-1000:r>]', doPing), ...C('traceroute IP:ip [source IF:i]', doTrace)];
  const exec = [...SHOW.filter(c => !/^(running|startup)/.test(c.els[1].w)), ...PING, ...C('enable', S => { S.mode = 'priv'; return ''; }), ...C('exit', leave), ...C('logout', leave), ...C('terminal (length <0-512:n>|width <0-512:n>)', () => '')];
  const priv = [...SHOW, ...PING, ...C('enable', () => ''), ...C('disable', S => { S.mode = 'exec'; return ''; }), ...C('exit', leave), ...C('logout', leave), ...C('configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }),
    ...C('terminal (length <0-512:n>|width <0-512:n>|monitor)', () => ''), ...C('write [memory]', saveNow), ...C('copy running-config startup-config', S => ({ ask: 'Destination filename [startup-config]? ', then: () => saveNow(S) })), ...C('reload', doReload), ...C('reload in <1-34560:mn>', reloadIn), ...C('reload cancel', S => { const d = DV(S); if (!d.rl) return '%No reload is scheduled.'; d.rl = null; return '\n\n***\n*** --- SHUTDOWN ABORTED ---\n***\n'; }),
    ...C('clear ip nat translation *', S => { DV(S).nat.tr = []; X.ev(S.L, 'clrnat', { d: S.rn }); return ''; }), ...C('clear ip nat statistics', S => { const n = DV(S).nat; n.hits = n.miss = n.exp = n.dropIO = 0; return ''; }), ...C('clear access-list counters [WORD:n]', (S, a) => { for (const [k, l] of Object.entries(DV(S).acl)) if (!a.n || a.n === k) l.ent.forEach(e => { delete e.hits; }); return ''; }), ...C('clear logging', S => ({ ask: 'Clear logging buffer [confirm]', then: () => { DV(S).log = []; return ''; } })), ...C('clear ip arp', () => ''), ...C('clear ip ospf process', clrOspf),
    ...C('debug ip nat', DBG), ...C('undebug all', S => { DV(S).dbg = {}; return 'All possible debugging has been turned off'; })];
  const SA = '(any|host IP:sh|IP:s [IP:sw])', XS = '(any|host IP:sh|IP:s IP:sw)', XD = '(any|host IP:dh|IP:d IP:dw)';
  const flags = (p, f, o) => [...C(p, f, o), ...C(p + ' log', (S, a, n) => { a.log = true; return f(S, a, n); }, o)];
  const XACE = (head, f, o) => [...flags(`${head}({ip|udp|tcp|icmp|ospf:pr}|<0-255:pr>) ${XS} [eq PORT:sp] ${XD} [eq PORT:dp]`, f, o), ...flags(`${head}{tcp:pr} ${XS} [eq PORT:sp] ${XD} [eq PORT:dp] established`, (S, a, n) => { a.est = true; return f(S, a, n); }, o), ...flags(`${head}{icmp:pr} ${XS} ${XD} {echo|echo-reply:ic}`, f, o)];
  const conf = [...C('hostname WORD:n', (S, a, n) => { DV(S).host = n ? 'Router' : a.n; return ''; }), ...C('interface IF:i', doInterface), ...C('end', S => { S.mode = 'priv'; S.ifn = S.x = null; cfgMsg(S); return ''; }), ...C('exit', leave),
    ...C('ip route IP:p IP:m (IP:nh|IF:i|IF:i IP:nh) [<1-255:ad>] [track <1-1000:trk>] [name WORD:name]', doRoute, { no: 4 }), ...C('ip routing', () => ''), ...C('router ospf <1-65535:pid>', routerOspf),
    ...C('ip access-list standard (WORD:n)', (S, a, n) => /^\d+$/.test(a.n) && (+a.n > 99) ? INV : acl(S, a.n, true, n)), ...C('ip access-list extended (WORD:n)', (S, a, n) => /^\d+$/.test(a.n) && (+a.n < 100 || +a.n > 199) ? INV : acl(S, a.n, false, n)), ...C(`access-list <1-99:n> {permit|deny:act} ${SA}`, (S, a, n) => { if (n) { delete DV(S).acl[a.n]; return ''; } return putAce(DV(S), a.n, true, a); }, { no: 2 }), ...C('access-list <1-199:n> remark LINE:rem', (S, a) => putAce(DV(S), a.n, a.n < 100, a)),
    ...XACE('access-list <100-199:n> {permit|deny:act} ', (S, a, n) => { if (n) { delete DV(S).acl[a.n]; return ''; } return putAce(DV(S), a.n, false, a); }, { no: 2 }),
    ...C('ip nat inside source static IP:il IP:ig', natSt), ...C('ip nat inside source static {tcp|udp:pr} IP:il PORT:lp (IP:ig|interface IF:i) PORT:gp [extendable]', natSt),
    ...C('ip nat inside source list WORD:acl (interface IF:i|pool WORD:pool)', natDyn, { no: 6 }), ...C('ip nat inside source list WORD:acl (interface IF:i|pool WORD:pool) overload', (S, a, n) => { a.over = true; return natDyn(S, a, n); }, { no: 6 }),
    ...C('ip nat pool WORD:n IP:a IP:b (netmask IP:m|prefix-length <1-32:l>)', natPool, { no: 4 }), ...C('ip nat translation {timeout|tcp-timeout|udp-timeout|icmp-timeout:k} <1-2147483647:v>', (S, a, n) => { if (n) delete DV(S).nat.tmo[a.k]; else DV(S).nat.tmo[a.k] = a.v; return ''; }, { no: 4 }),
    ...C('track <1-1000:n>', doTrack), ...C('track <1-1000:n> interface IF:i line-protocol', doTrack), ...C('service timestamps {log|debug:w} datetime [msec]', () => ''), ...C('logging buffered [<4096-2147483647:n>]', () => '')];
  const SBY = p => `standby [<0-255:g>] ${p}`, I = f => (S, a, n) => f(IFC(S), a, n, S) || '';
  const iff = [...C('description LINE:l', I((i, a, n) => { i.desc = n ? '' : a.l; })), ...C('shutdown', I((i, a, n) => { i.shut = !n; })), ...C('ip address IP:ip IP:m', ipAddress, { no: 2 }), ...C('ip address IP:ip IP:m secondary', (S, a, n) => { a.sec = true; return ipAddress(S, a, n); }, { no: 2 }),
    ...C('ip access-group WORD:n {in|out:w}', I((i, a, n) => { i[a.w === 'in' ? 'agIn' : 'agOut'] = n ? null : a.n; })), ...C('ip nat {inside|outside:s}', natIf),
    ...C('ip ospf <1-65535:pid> area <0-4294967295:ar>', I((i, a, n, S) => { if (!OS(S)) routerOspf(S, { pid: a.pid }); S.mode = 'if'; i.oa = n ? null : a.ar; })), ...C('ip ospf hello-interval <1-65535:v>', I((i, a, n) => { i.hello = n || a.v === 10 ? null : a.v; }), { no: 3 }), ...C('ip ospf dead-interval <1-65535:v>', I((i, a, n) => { i.dead = n ? null : a.v; }), { no: 3 }), ...C('ip ospf cost <1-65535:v>', I((i, a, n) => { i.ocost = n ? null : a.v; }), { no: 3 }), ...C('ip ospf priority <0-255:v>', I((i, a, n) => { i.prio = n ? 1 : a.v; }), { no: 3 }),
    ...C(SBY('ip [IP:ip]'), hsIp), ...C(SBY('priority <0-255:p>'), HS((S, h, a, n) => { h.prio = n ? 100 : a.p; })), ...C(SBY('preempt'), HS((S, h, a, n) => { h.pre = !n; })), ...C(SBY('track <1-1000:o> [decrement <1-255:dec>]'), HS((S, h, a, n) => { h.trk = h.trk.filter(t => t.o !== a.o); if (!n) h.trk.push({ o: a.o, dec: a.dec || 10 }); })), ...C('exit', leave)];
  const rtr = [...C('router-id IP:ip', rid, { no: 1 }), ...C('network IP:ip IP:wc area (<0-4294967295:ar>|IP:aip)', network), ...C('passive-interface IF:i', passive), ...C('passive-interface default', (S, a, n) => { Object.assign(OS(S), { pasDef: !n, pas: [], npas: [] }); return ''; }),
    ...C('default-information originate', (S, a, n) => { OS(S).dio = n ? null : { always: false }; return ''; }), ...C('default-information originate always', (S, a, n) => { OS(S).dio = n ? null : { always: true }; return ''; }), ...C('redistribute {static|connected:k} [subnets]', (S, a, n) => { if (n) delete OS(S).red[a.k]; else OS(S).red[a.k] = true; return ''; }), ...C('exit', leave)];
  const std = [...C(`[<1-2147483647:seq>] {permit|deny:act} ${SA}`, ACE(true)), ...C('<1-2147483647:seq>', ACE(true), { noOnly: true }), ...C('[<1-2147483647:seq>] remark LINE:rem', ACE(true)), ...C('exit', leave)];
  const ext = [...XACE('[<1-2147483647:seq>] {permit|deny:act} ', ACE(false)), ...C('<1-2147483647:seq>', ACE(false), { noOnly: true }), ...C('[<1-2147483647:seq>] remark LINE:rem', ACE(false)), ...C('exit', leave)];
  return { exec, priv, conf, if: iff, rtr, std, ext, trk: [...C('exit', leave)] };
}
const list = m => (CM ||= build())[m] || [];

// ================================================================ exécution d'une ligne
function ansOf(S, r) { if (r && r.ask) { S.pending = r.then; return { out: '', ask: r.ask }; } return { out: r || '' }; }
function iosExec(S, line) {
  const L = S.L; line = String(line || '');
  if (S.pending) { const f = S.pending; S.pending = null; const o = f(line.trim()); if (!L.boot) X.compute(L); return ansOf(S, o); }
  const [cmd, ...ps] = /^\s*(do\s+)?sh/i.test(line) ? line.split('|') : [line]; let t = tokenize(cmd); if (!t.length || t[0][0] === '!') return { out: '' }; const mode = S.mode;
  if (isCfg(mode) && t[0].toLowerCase() === 'do' && t.length > 1) { const sv = [S.mode, S.ifn, S.x]; S.mode = 'priv'; const r = iosExec(S, line.replace(/^\s*do\s+/i, '')); if (S.mode === 'priv') [S.mode, S.ifn, S.x] = sv; return r; }
  let neg = false, off = 0; if (t[0].toLowerCase() === 'no' && (isCfg(mode) || (t[1] && /^deb/i.test(t[1])))) { neg = true; t = t.slice(1); off = 1; if (!t.length) return { out: INC }; }
  if (/^un(d|de|deb|debu|debug)$/i.test(t[0]) && t.length > 1 && !/^al/i.test(t[1])) { neg = true; t = ['debug', ...t.slice(1)]; }
  let m = match(list(mode), t, neg);
  if (m.err && isCfg(mode) && mode !== 'conf') { const r = match(list('conf'), t, neg); if (!r.err) { S.mode = 'conf'; S.ifn = S.x = null; m = r; } else if (m.err === 'inv' && (r.err !== 'inv' || (r.pos || 0) > (m.pos || 0))) m = r; }
  if (m.err === 'amb') return { out: `% Ambiguous command:  "${line.trim()}"` }; if (m.err === 'inc') return { out: INC }; if (m.err) return { out: caret(S, cmd, m.pos + off) };
  let o = m.c.f(S, m.a, neg), ask = null;
  if (o === INV) o = caret(S, cmd, Math.min(t.length - 1, 1) + off); else if (o && o.ask) { ask = o.ask; S.pending = o.then; o = ''; }
  if (ps.length && o) o = pipes(o, ps);
  if (!L.boot && (isCfg(mode) || m.c.els[0].w === 'clear')) X.compute(L);
  return ask ? { out: o || '', ask } : { out: o || '' };
}
// explication en français d'un refus d'IOS, ajoutée sous le message d'origine
const MODEN = { exec: '>', priv: '# (tape enable)', conf: '(config)# (tape configure terminal)', if: '(config-if)# (entre d\'abord dans une interface)', rtr: '(config-router)# (tape d\'abord router ospf 1)', std: '(config-std-nacl)#', ext: '(config-ext-nacl)#' };
function iosAide(S, line, out, mode0) {
  if (!/^\s*(%|Bad mask|\s*\^)/.test(out) && !/\n\s*\^\n/.test('\n' + out)) return '';
  if (/^% Ambiguous/.test(out)) return aide('plusieurs commandes commencent ainsi. Tape quelques lettres de plus, ou « ? » juste après le mot.');
  if (/Incomplete/.test(out)) return aide('il manque la suite. Remets la commande, ajoute une espace puis « ? » : IOS montre ce qu\'il attend.');
  if (/^Bad mask/.test(out)) return aide('ce masque ne convient pas à cette adresse : c\'est l\'adresse du réseau ou de diffusion, ou le masque est écrit à l\'envers.');
  if (/^%Inconsistent/.test(out)) return aide('l\'adresse n\'est pas le début du réseau que décrit le masque. Exemple correct : 10.10.40.0 255.255.255.0.');
  if (/overlaps/.test(out)) return aide('une autre interface de ce routeur a déjà une adresse dans ce réseau.');
  if (/No matching route/.test(out)) return aide('aucune route ne correspond exactement. Relis-la avec show running-config | include ip route.');
  if (/Reload or use/.test(out)) return aide('le nouvel identifiant attend un redémarrage d\'OSPF : clear ip ospf process, puis yes.');
  if (/^%Duplicate/.test(out)) return aide('la même ligne existe déjà à un autre numéro. Pour la déplacer, retire d\'abord l\'ancienne : no, puis son numéro.');
  if (/Duplicate sequence/.test(out)) return aide('ce numéro de ligne est déjà pris. Retire l\'ancienne ligne (no 10), ou choisis un numéro libre.');
  if (/ERRRCV|Warning|ospf|Pool|Dynamic|similar/i.test(out) || !/Invalid input/.test(out)) return '';
  const t = tokenize(line.replace(/^\s*(do|no)\s+/i, '')), here = [mode0, 'conf'];
  if (/^(ipconfig|tracert|Test-NetConnection|curl)/i.test(t[0] || '')) return aide('cette commande s\'utilise sur un poste Windows, pas sur un routeur.');
  if (/\/\d+$/.test(line)) return aide('IOS n\'accepte pas la forme /24 ici : écris le masque en quatre nombres, 255.255.255.0.');
  const k = ['priv', 'conf', 'if', 'rtr', 'ext', 'std'].find(x => !(isCfg(mode0) && here.includes(x)) && x !== mode0 && !match(list(x), t, false).err); if (k) return aide(isCfg(mode0) && k === 'priv' ? 'cette commande s\'utilise hors du mode configuration. Tape end, ou mets do devant.' : `cette commande existe, mais à l'étage ${MODEN[k]}.`);
  return aide('le signe ^ montre l\'endroit où IOS ne comprend plus. Vérifie l\'orthographe, ou tape « ? » à cet endroit.');
}

// ================================================================ aide « ? » et complétion
const DESC = { show: 'Show running system information', configure: 'Enter configuration mode', terminal: 'Configure from the terminal', enable: 'Turn on privileged commands', disable: 'Turn off privileged commands', exit: 'Exit from the current mode', end: 'Exit from configure mode', ping: 'Send echo messages', traceroute: 'Trace route to destination', clear: 'Reset functions', debug: 'Debugging functions (see also \'undebug\')', undebug: 'Disable debugging functions', write: 'Write running configuration to memory', copy: 'Copy from one file to another', reload: 'Halt and perform a cold restart', logout: 'Exit from the EXEC',
  interface: 'Select an interface to configure', hostname: 'Set system\'s network name', ip: 'Global IP configuration subcommands', router: 'Enable a routing process', ospf: 'Open Shortest Path First (OSPF)', network: 'Enable routing on an IP network', area: 'Set the OSPF area ID', 'router-id': 'router-id for this OSPF process', 'passive-interface': 'Suppress routing updates on an interface', 'default-information': 'Control distribution of default information', originate: 'Distribute a default route', always: 'Always advertise default route', redistribute: 'Redistribute information from another routing protocol', neighbor: 'Neighbor list', protocols: 'IP routing protocol process parameters and statistics',
  'hello-interval': 'Time between HELLO packets', 'dead-interval': 'Interval after which a neighbor is declared dead', cost: 'Route cost of this interface', standby: 'HSRP interface configuration commands', track: 'Object tracking configuration commands', service: 'Modify use of network based services', logging: 'Modify message logging facilities', 'access-list': 'Add an access list entry', 'access-group': 'Specify access control for packets', 'access-lists': 'List access lists', source: 'Source address translation', brief: 'Brief summary',
  nat: 'NAT configuration commands', inside: 'Inside address translation', outside: 'Outside address translation', static: 'Specify static local->global mapping', list: 'Specify access list describing local addresses', pool: 'Define pool of addresses', overload: 'Overload an address translation', netmask: 'Specify the network mask', extendable: 'Extend this translation when used', translations: 'Translation entries', translation: 'NAT translation entry configuration', statistics: 'Translation statistics', priority: 'Priority level', preempt: 'Overthrow lower priority Active routers', decrement: 'Priority decrement', shutdown: 'Shutdown the selected interface', address: 'Set the IP address of an interface', secondary: 'Secondary address', route: 'Establish static routes',
  permit: 'Specify packets to forward', deny: 'Specify packets to reject', remark: 'Access list entry comment', any: 'Any host', host: 'A single host', eq: 'Match only packets on a given port number', established: 'Match established connections', log: 'Log matches against this entry', standard: 'Standard Access List', extended: 'Extended Access List', tcp: 'Transmission Control Protocol', udp: 'User Datagram Protocol', icmp: 'Internet Control Message Protocol', in: 'inbound packets', out: 'outbound packets', description: 'Interface specific description', 'show>ip': 'IP information', 'show>route': 'IP routing table', 'show>interface': 'IP interface status and configuration', 'show>standby': 'HSRP information', 'running-config': 'Current operating configuration', 'startup-config': 'Contents of startup configuration', do: 'To run exec commands in config mode', no: 'Negate a command or set its defaults' };
function options(S, line) {
  const ends = /\s$/.test(line) || line === ''; let t = tokenize(line), l = list(S.mode); const o = new Map();
  if (isCfg(S.mode) && t[0] && /^do$/i.test(t[0]) && (t.length > 1 || ends)) { t = t.slice(1); l = list('priv'); } if (t[0] && /^no$/i.test(t[0]) && (t.length > 1 || ends)) t = t.slice(1);
  const pre = ends ? t : t.slice(0, -1), part = ends ? '' : (t[t.length - 1] || '').toLowerCase(); let st = l.map(c => ({ c, i: 0, sk: 0 }));
  for (let k = 0; k < pre.length; k++) { const nx = []; let ex = false; for (const s of st) { if (s.sk) { nx.push({ c: s.c, i: s.i, sk: 0 }); continue; } const e = s.c.els[s.i]; const r = e && test(e, pre[k], pre[k + 1]); if (!r) continue; if (r.ex) ex = true; nx.push({ c: s.c, i: r.line ? s.i : s.i + 1, sk: r.two ? 1 : 0, ex: r.ex }); } st = ex ? nx.filter(s => s.ex) : nx; }
  for (const s of st) { const e = s.c.els[s.i]; if (!e) { if (!part && !s.c.noOnly) o.set('<cr>', ''); continue; } if (e.t === 'kw') { if (e.w.startsWith(part)) o.set(e.w, DESC[(pre[0] ? s.c.els[0].w + '>' : '') + e.w] || DESC[e.w] || ''); } else if (e.t === 'alt') e.o.forEach(w => { if (w.startsWith(part)) o.set(w, DESC[w] || ''); }); else if (!part) { if (e.t === 'IF') ['GigabitEthernet', 'Loopback'].forEach(w => o.set(w, w === 'Loopback' ? 'Loopback interface' : 'GigabitEthernet IEEE 802.3z')); else o.set(e.h, e.t === 'IP' ? 'IP address' : e.t === 'num' ? 'Value' : ''); } }
  if (!pre.length && isCfg(S.mode)) for (const w of ['do', 'no']) if (w.startsWith(part)) o.set(w, DESC[w]); return o;
}
function iosHelp(S, line) { const o = options(S, line); if (!o.size) return '% Unrecognized command'; const k = [...o.keys()].sort((a, b) => (a === '<cr>') - (b === '<cr>') || a.localeCompare(b)), w = Math.max(...k.map(x => x.length)) + 2; return (/\s$/.test(line) || line === '') ? k.map(x => '  ' + x.padEnd(w) + (o.get(x) || '')).join('\n') : k.join('  '); }
function iosComplete(S, line) {
  if (/\s$/.test(line) || !line.trim()) return null; const t = tokenize(line), last = t[t.length - 1], head = line.slice(0, line.length - last.length), o = [...options(S, line).keys()].filter(k => !/^[<A-Z]/.test(k));
  if (o.length === 1) return head + o[0] + ' '; const n = normIf(last); if (n && /\d/.test(last) && DV(S).ifs[n]) return head + longIf(n) + ' ';
  if (o.length > 1) { const c = o.reduce((a, x) => { let k = 0; while (k < a.length && a[k] === x[k]) k++; return a.slice(0, k); }); if (c.length > last.length) return head + c; } return null;
}

// ================================================================ postes Windows : PowerShell, outils réseau usuels
const NOMS = { 'srv-fichiers': '10.10.20.11', 'srv-dns01': '10.10.20.53', 'srv-web01': '10.10.20.80', intranet: '10.10.20.80' };
const winSession = (L, n) => { L.R[n] = L.R[n] || { out: [] }; return { L, rn: n, kind: 'win', noHelpKey: true, mode: 'exec' }; };
const noHost = h => `La requête Ping n'a pas pu trouver l'hôte ${h}. Vérifiez le nom et essayez à nouveau.` + aide('dans ce cours, teste avec l\'adresse IP : on vérifie le chemin, pas la traduction des noms.');
const ipArg = a => a.find(x => /^\d+\.\d+\.\d+\.\d+$/.test(x)), rtt = (r, i) => r.hops.length > 2 ? 3 + r.hops.length + (i % 3 === 1 ? 1 : 0) : i % 2;
const perdu = r => r.way === 'aller' && r.rip && r.at !== 'internet' && (r.why === 'noroute' || r.why === 'acl') ? `Réponse de ${n2ip(r.rip)} : Impossible de joindre ${r.why === 'acl' ? 'le réseau' : 'l\'hôte'} de destination.` : null;
const mw = m => m.toUpperCase().replace(/:/g, '-');
const PS = {
  ipconfig: (S, a) => { const h = S.L.D[S.rn]; X.ev(S.L, 'ipconfig', { d: S.rn }); const all = /all/i.test(a[0] || ''); return ['', 'Configuration IP de Windows', '', ...(all ? [`   Nom de l'hôte . . . . . . . . . . : ${S.rn}`, '   Suffixe DNS principal . . . . . . : aurora.local', ''] : []), 'Carte Ethernet Ethernet :', '', '   Suffixe DNS propre à la connexion. . . : ', ...(all ? [`   Adresse physique . . . . . . . . . . . : ${mw(h.mac)}`, '   DHCP activé. . . . . . . . . . . . . . : Non'] : []), `   Adresse IPv4. . . . . . . . . . . . . .: ${n2ip(h.ip)}`, `   Masque de sous-réseau. . . . . . . . . : ${n2ip(h.mask)}`, `   Passerelle par défaut. . . . . . . . . : ${h.gw != null ? n2ip(h.gw) : ''}`, ...(all ? ['   Serveurs DNS. . .  . . . . . . . . . . : 10.10.20.53'] : [])].join('\n'); },
  ping(S, a) {
    const L = S.L, k = a.findIndex(x => /^[-/]n$/i.test(x)), n = k >= 0 ? Math.max(1, Math.min(10, +a[k + 1] || 4)) : 4, dst = ipArg(a), ip = ip2n(dst); if (!a.length) return '\nUtilisation : ping [-t] [-a] [-n échos] [-4] [-6] nom_cible\n'; if (ip == null) return noHost(a[a.length - 1]);
    const r = X.flow(L, S.rn, ip), me = n2ip(L.D[S.rn].ip); X.ev(L, 'ping', { d: S.rn, dst, ok: r.ok, why: r.why, off: offs(L) }); const o = ['', `Envoi d'une requête 'Ping'  ${dst} avec 32 octets de données :`]; let got = 0;
    const loc = !r.ok && /noarp/.test(r.why || '') && r.at === S.rn; for (let i = 0; i < n; i++) { if (r.ok) { got++; const t = rtt(r, i); o.push(`Réponse de ${dst} : octets=32 temps${t ? '=' + t + ' ' : '<1'}ms TTL=${(X.isDev(L.D[r.at]) || r.at === 'internet' ? 255 : 128) - r.hops.length + 1}`); } else if (loc) { got++; o.push(`Réponse de ${me} : Impossible de joindre l'hôte de destination.`); } else if (perdu(r)) { got++; o.push(perdu(r)); } else o.push('Délai d\'attente de la demande dépassé.'); }
    o.push('', `Statistiques Ping pour ${dst}:`, `    Paquets : envoyés = ${n}, reçus = ${got}, perdus = ${n - got} (perte ${Math.round(100 * (n - got) / n)}%),`); if (r.ok) { const u = Array.from({ length: n }, (_, i) => rtt(r, i)); o.push('Durée approximative des boucles en millisecondes :', `    Minimum = ${Math.min(...u)}ms, Maximum = ${Math.max(...u)}ms, Moyenne = ${Math.floor(u.reduce((p, q) => p + q, 0) / n)}ms`); }
    return o.join('\n') + (r.ok ? '' : aide(loc ? 'personne ne répond à cette adresse sur le réseau du poste, ou sa passerelle est muette.' : perdu(r) ? `c'est ${n2ip(r.rip)} qui refuse, un routeur du chemin. Va voir ses routes et ses listes de filtrage.` : 'silence complet : le paquet s\'est perdu, ou la réponse n\'a pas su revenir. Continue avec tracert.'));
  },
  tracert(S, a) {
    const L = S.L, dst = ipArg(a), ip = ip2n(dst); if (ip == null) return a.length ? `Impossible de résoudre le nom du système cible ${a[a.length - 1]}.` : '\nUtilisation : tracert [-d] [-h SautsMaxi] NomCible\n'; const r = X.flow(L, S.rn, ip); X.ev(L, 'trace', { d: S.rn, dst, ok: r.ok, hops: r.hops.map(h => h.n) });
    const o = ['', `Détermination de l'itinéraire vers ${dst} avec un maximum de 30 sauts.`, ''], H = r.way === 'aller' && r.why === 'noroute' ? r.hops.slice(0, -1) : r.hops, c = (i, s) => X.lpad(i, 3) + s; let i = 0;
    for (const h of H) { const back = r.ok || h.n === 'internet' || X.api.flow(L, S.rn, n2ip(h.ip)).ok; o.push(c(++i, back ? (i < 3 ? '    <1 ms    <1 ms    <1 ms  ' : `${X.lpad(3 + i, 6)} ms ${X.lpad(4 + i, 5)} ms ${X.lpad(3 + i, 5)} ms  `) + n2ip(h.ip) : '     *        *        *     Délai d\'attente de la demande dépassé.')); }
    if (r.ok) return o.concat('', 'Itinéraire déterminé.').join('\n'); if (perdu(r)) return o.concat(c(++i, `  ${n2ip(r.rip)}  rapports : Impossible de joindre ${r.why === 'acl' ? 'le réseau' : 'l\'hôte'} de destination.`), '', 'Itinéraire déterminé.').join('\n');
    return o.concat(c(++i, '     *        *        *     Délai d\'attente de la demande dépassé.'), c(++i, '     *        *        *     Délai d\'attente de la demande dépassé.'), '^C').join('\n') + aide('le simulateur coupe après deux lignes vides ; en vrai, tu ferais Ctrl+C. Regarde le dernier routeur affiché.');
  },
  'test-netconnection'(S, a) {
    const L = S.L, k = a.findIndex(x => /^-p(o(r(t)?)?)?$/i.test(x)), dst = ipArg(a), ip = ip2n(dst), port = k >= 0 ? +a[k + 1] : null, me = n2ip(L.D[S.rn].ip), w = 24, l = (n, v, z = w) => `${pad(n, z)}: ${v}`;
    if (ip == null) return `AVERTISSEMENT : La résolution de noms de ${a.find(x => x[0] !== '-') || 'internetbeacon.msedge.net'} a échoué` + aide('donne une adresse IP : Test-NetConnection 10.10.20.11 -Port 445'); if (k >= 0 && !(port > 0 && port < 65536)) return 'Test-NetConnection : Impossible de lier le paramètre « Port ».' + aide('le port est un nombre de 1 à 65535.');
    const p = X.flow(L, S.rn, ip); if (port == null) { X.ev(L, 'ping', { d: S.rn, dst, ok: p.ok, off: [] }); return ['', l('ComputerName', dst), l('RemoteAddress', dst), l('InterfaceAlias', 'Ethernet'), l('SourceAddress', me), l('PingSucceeded', p.ok ? 'True' : 'False'), l('PingReplyDetails (RTT)', (p.ok ? rtt(p, 0) : 0) + ' ms'), ''].join('\n'); }
    const r = X.flow(L, S.rn, ip, { pr: 'tcp', dp: port }); X.ev(L, 'tcp', { d: S.rn, dst, port, ok: r.ok, why: r.why, at: r.at });
    if (r.ok) return ['', l('ComputerName', dst, 17), l('RemoteAddress', dst, 17), l('RemotePort', port, 17), l('InterfaceAlias', 'Ethernet', 17), l('SourceAddress', me, 17), l('TcpTestSucceeded', 'True', 17), ''].join('\n');
    return [`AVERTISSEMENT : TCP connect to (${dst} : ${port}) failed`, '', l('ComputerName', dst), l('RemoteAddress', dst), l('RemotePort', port), l('InterfaceAlias', 'Ethernet'), l('SourceAddress', me), l('PingSucceeded', p.ok ? 'True' : 'False'), l('PingReplyDetails (RTT)', (p.ok ? rtt(p, 0) : 0) + ' ms'), l('TcpTestSucceeded', 'False'), ''].join('\n') + aide(r.why === 'closed' ? 'la machine répond, mais rien n\'écoute sur ce port.' : 'la connexion au port n\'aboutit pas. PingSucceeded te dit si le chemin existe quand même.');
  },
  'curl.exe'(S, a) {
    const L = S.L, u = a.find(x => /^(https?:\/\/)?\d+\.\d+\.\d+\.\d+/.test(x)); if (!u) { const n = a.find(x => x[0] !== '-'); return n ? `curl: (6) Could not resolve host: ${n.replace(/^https?:\/\//, '').replace(/\/.*/, '')}` + aide('teste avec l\'adresse IP : curl.exe http://192.0.2.80') : 'curl: (2) no URL specified'; }
    const m = u.match(/^(https?:\/\/)?([\d.]+)(?::(\d+))?/), ip = ip2n(m[2]), tls = /^https/.test(u), port = m[3] ? +m[3] : tls ? 443 : 80; if (ip == null) return `curl: (3) URL rejected: Bad hostname`; const r = X.flow(L, S.rn, ip, { pr: 'tcp', dp: port }); X.ev(L, 'tcp', { d: S.rn, dst: m[2], port, ok: r.ok, why: r.why, at: r.at, seen: r.ok ? n2ip(r.saw.s) : null });
    if (!r.ok) return r.why === 'closed' ? `curl: (7) Failed to connect to ${m[2]} port ${port} after 2 ms: Could not connect to server` : `curl: (28) Failed to connect to ${m[2]} port ${port} after 21043 ms: Could not connect to server`;
    if (tls && !a.includes('-k')) return 'curl: (60) schannel: SNI or certificate check failed: SEC_E_WRONG_PRINCIPAL (0x80090322) - Le nom principal de la cible est incorrect.' + aide('la connexion au port est établie : le chemin est bon. Le certificat est au nom du site, pas de son adresse. Ajoute -k pour un simple test.');
    if (r.at === 'SITE-FOURN') return a.includes('-I') ? 'HTTP/1.1 200 OK\nServer: nginx\nContent-Type: text/plain' : `Bonjour. Votre adresse, vue d'ici : ${n2ip(r.saw.s)}`; if (r.at === 'SRV-WEB01' && port === 80) return 'HTTP/1.1 301 Moved Permanently\nServer: nginx/1.26.3\nLocation: https://billetterie.aurora-sport.fr/';
    return a.includes('-I') ? 'HTTP/1.1 200 OK\nServer: nginx/1.26.3\nContent-Type: text/html' : '<h1>Billetterie Aurora</h1>\n<p>Choisissez votre match.</p>';
  },
  nslookup(S, a) {
    const L = S.L, n = (a[0] || '').replace(/\.aurora\.local$/i, '').toLowerCase(), srv = a[1] || '10.10.20.53', ip = ip2n(srv); if (!n) return 'Serveur par défaut :   srv-dns01.aurora.local\nAddress:  10.10.20.53'; if (ip == null) return `*** Impossible de trouver l'adresse du serveur ${srv}`; const r = X.flow(L, S.rn, ip, { pr: 'udp', dp: 53 }); X.ev(L, 'dns', { d: S.rn, ok: r.ok, srv });
    if (!r.ok) return `DNS request timed out.\n    timeout was 2 seconds.\nServeur :   UnKnown\nAddress:  ${srv}\n\nDNS request timed out.\n    timeout was 2 seconds.\n*** Le délai de la requête adressée à UnKnown est dépassé` + aide('le serveur de noms n\'a pas répondu sur le port UDP 53.'); return NOMS[n] ? `Serveur :   srv-dns01.aurora.local\nAddress:  ${srv}\n\nNom :    ${n}.aurora.local\nAddress:  ${NOMS[n]}` : `Serveur :   srv-dns01.aurora.local\nAddress:  ${srv}\n\n*** srv-dns01.aurora.local ne parvient pas à trouver ${a[0]} : Non-existent domain`;
  },
  route(S, a) {
    if (!/^print$/i.test(a[0] || '')) return 'Manipule les tables de routage du réseau.\n\nROUTE PRINT' + aide('ici, seule la lecture est proposée : route print.'); const h = S.L.D[S.rn], me = n2ip(h.ip), row = (d, m, g, k) => `${X.lpad(d, 17)}${X.lpad(m, 17)}${X.lpad(g, 16)}${X.lpad(me, 16)}${X.lpad(k, 7)}`, on = 'On-link', net = netOf(h.ip, h.mask), bc = (net | ~h.mask) >>> 0; X.ev(S.L, 'routeprint', { d: S.rn }); const bar = '='.repeat(75);
    return [bar, 'IPv4 Table de routage', bar, 'Itinéraires actifs :', 'Destination réseau    Masque réseau  Adr. passerelle   Adr. interface Métrique', ...(h.gw != null ? [row('0.0.0.0', '0.0.0.0', n2ip(h.gw), 25)] : []), row(n2ip(net), n2ip(h.mask), on, 281), row(me, '255.255.255.255', on, 281), row(n2ip(bc), '255.255.255.255', on, 281), bar].join('\n');
  },
  arp(S) { const L = S.L, h = L.D[S.rn], s = X.segOf(L, S.rn, 'eth0'), o = ['', `Interface : ${n2ip(h.ip)} --- 0xc`, '  Adresse Internet      Adresse physique      Type'], w = h.gw != null && s ? X.owners(L, s, h.gw)[0] : null; X.ev(L, 'arp', { d: S.rn }); if (w) o.push(`  ${pad(n2ip(h.gw), 22)}${pad(w.mac.replace(/\./g, '').match(/../g).join('-'), 22)}dynamique`); return o.join('\n'); },
  hostname: S => S.rn, cls: () => ({ clear: true }), clear: () => ({ clear: true }),
  help: () => 'Outils de ce poste (PowerShell) :\n  ipconfig                                 ses réglages\n  ping 10.10.20.11                         la machine répond-elle ?\n  tracert 10.10.20.11                      par quels routeurs passe-t-on ?\n  Test-NetConnection 10.10.20.11 -Port 445 ce service accepte-t-il une connexion ?\n  curl.exe http://192.0.2.80               lire une page web\n  route print                              sa table de routage\n  nslookup srv-fichiers                    interroger le serveur de noms\n  cls                                      effacer l\'écran',
};
const ALIAS = { tnc: 'test-netconnection', curl: 'curl.exe', 'ping.exe': 'ping', 'tracert.exe': 'tracert', 'ipconfig.exe': 'ipconfig', 'get-help': 'help', '?': 'help', 'nslookup.exe': 'nslookup' };
function winExec(S, line) {
  const t = tokenize(String(line || '')); if (!t.length) return { out: '' }; const c = t[0].toLowerCase(), f = PS[ALIAS[c] || c];
  if (!f) return { out: `${t[0]} : Le terme «${t[0]}» n'est pas reconnu comme nom d'applet de commande, fonction, fichier de script ou programme\nexécutable.` + aide(/^(show|enable|conf|interface|traceroute|exit|no)/i.test(c) ? 'cette commande est faite pour un routeur. Change d\'onglet.' : 'tape help pour voir les outils de ce poste.') };
  const r = f(S, t.slice(1)); return typeof r === 'string' ? { out: r } : r;
}

// ================================================================ adaptateur commun aux deux types de terminaux
const session = (L, n) => X.isDev(L.D[n]) ? iosSession(L, n) : winSession(L, n);
const prompt = S => S.kind === 'ios' ? iosPrompt(S) : 'PS C:\\Users\\alternant> ';
function exec(S, l) { if (S.kind !== 'ios') return winExec(S, l); const m = S.mode, r = iosExec(S, l); if (r.out) r.out += iosAide(S, String(l), r.out, m); return r; }
function complete(S, l) { if (S.kind === 'ios') return iosComplete(S, l); const t = tokenize(l); if (t.length !== 1 || /\s$/.test(l)) return null; const o = ['ipconfig', 'ping', 'tracert', 'Test-NetConnection', 'curl.exe', 'nslookup', 'route', 'hostname', 'help'].filter(x => x.toLowerCase().startsWith(t[0].toLowerCase())); return o.length === 1 ? o[0] + ' ' : null; }
const help = (S, l) => S.kind === 'ios' ? iosHelp(S, l) : '';
function classify(t) {
  if (/^\[Aide\]/.test(t)) return 'btr-aide'; if (/^\*\w{3} +\d+ [\d:.]+: %(OSPF-4|LINK-3|NAT-6)/.test(t) || /^\*\w{3} .*to DOWN/.test(t)) return 'err'; if (/^\*\w{3} +\d+ [\d:.]+: %/.test(t)) return 'log'; if (/^\*\w{3} +\d+ [\d:.]+: NAT/.test(t)) return 'dbg';
  if (/^\.?!+$|^Success rate is (100|80) percent|^Réponse de .* TTL=|^TcpTestSucceeded .*True|^HTTP\/1\.1 [23]/.test(t)) return 'okk'; if (/^(\.+|(U\.)+U?)$|^Success rate is 0 percent|^%|^\s*\^$|^Bad mask|Impossible de joindre|Délai d'attente|^TcpTestSucceeded .*False|^AVERTISSEMENT|^curl: \(|n'est pas reconnu/.test(t)) return 'err'; return null;
}

// ================================================================ onglets et schéma
const full = (L, n) => new Set(L.c.os.oif.filter(x => x.d === n).flatMap(x => x.nb.filter(z => z.st === 'FULL').map(z => z.x.d))).size;
function sub(L, n) {
  const d = L.D[n], v = L.spec.view || ''; if (!d) return ''; if (d.kind === 'host') return n2ip(d.ip); if (d.hidden) return 'box opérateur';
  if (v === 'ospf') return d.ospf ? `${full(L, n)} voisin${full(L, n) > 1 ? 's' : ''} OSPF` : 'sans OSPF'; if (v === 'nat') { const k = X.natRows(d).length; return k ? `${k} traduction${k > 1 ? 's' : ''}` : 'aucune traduction'; } if (v === 'hsrp') { const m = L.c.fh.find(x => x.d === n); return m ? m.state : 'sans HSRP'; } if (v === 'acl') { const k = Object.keys(d.acl).length; return k ? `${k} liste${k > 1 ? 's' : ''}` : 'aucune liste'; }
  const k = (L.c.rt[n] || []).filter(r => r.code !== 'C' && r.code !== 'L').length; return k ? `${k} route${k > 1 ? 's' : ''}` : 'aucune route';
}
function tabInfo(L, n) { const d = L.D[n]; if (!X.isDev(d)) return { ok: true, label: n2ip(d.ip) }; const v = L.spec.view || ''; return { ok: v === 'ospf' ? full(L, n) > 0 : v === 'nat' ? X.natRows(d).length > 0 : (L.c.rt[n] || []).some(r => r.m === 0), label: sub(L, n) }; }
const legend = '<span class="full">lien actif</span><span class="down">interface coupée</span><span class="stuck">lien actif, mais voisinage OSPF absent</span>';
const hostIcon = (x, y, n) => /^SRV|^SITE/.test(n) ? `<g class="btr-hst"><rect x="${x - 13}" y="${y - 16}" width="26" height="31" rx="3"/><path d="M${x - 8},${y - 8}h16M${x - 8},${y}h16M${x - 8},${y + 8}h8"/></g>` : /^CAM/.test(n) ? `<g class="btr-hst"><rect x="${x - 16}" y="${y - 9}" width="23" height="18" rx="3"/><path d="M${x + 7},${y - 3}l9,-5v16l-9,-5"/></g>` : `<g class="btr-hst"><rect x="${x - 17}" y="${y - 13}" width="34" height="23" rx="3"/><path d="M${x - 8},${y + 15}h16M${x},${y + 10}v5"/></g>`;
const boxIcon = (x, y) => `<g class="btr-hst"><rect x="${x - 24}" y="${y - 9}" width="48" height="19" rx="5"/><path d="M${x - 15},${y}h3M${x - 6},${y}h3M${x + 14},${y - 9}v-9"/></g>`;
const cloudIcon = (x, y) => `<path class="btr-cld" d="M${x - 30},${y + 14}a14,14 0 0 1 2,-27a19,19 0 0 1 35,-5a15,15 0 0 1 22,14a10,10 0 0 1 -2,18z"/>`;
const NICE = { INET: 'Internet' };
function drawTopo(svg, lab, L, sel, RT, esc) {
  RT = RT || G.ROUTER_SVG; esc = esc || esc0; const VB = lab.vb || '0 0 760 340'; if (svg.getAttribute && svg.getAttribute('viewBox') !== VB) svg.setAttribute('viewBox', VB);
  const P = lab.pos || {}, seg = lab.seg || {}; let s = '', lb = ''; const shortIf = n => n === 'eth0' ? '' : n.replace('Gi0/0/', 'g0/0/');
  const tag = (x, y, t, c) => { const w = t.length * 6.7 / 2 + 4; lb += `<rect x="${(x - w).toFixed(1)}" y="${(y - 10).toFixed(1)}" width="${(2 * w).toFixed(1)}" height="14" rx="3" class="btr-tbg"/><text x="${x.toFixed(1)}" y="${y.toFixed(1)}" class="tif ${c || ''}">${esc(t)}</text>`; };
  const away = (dy, l, f = 0.62) => dy > 12 ? Math.min(l * f, 100) : Math.min(l / 2 - 4, 62), rtr = n => X.isDev(L.D[n]);
  for (const g of L.segs) {
    const E = g.ends.filter(e => P[e.d]), st = e => rtr(e.d) && !L.c.up[e.d + '|' + e.i] ? 'down' : 'full';
    if (g.kind === 'p2p' && E.length === 2) {
      const [a, b] = E, [x1, y1] = P[a.d], [x2, y2] = P[b.d], no = rtr(a.d) && rtr(b.d) && L.D[a.d].ospf && L.D[b.d].ospf && !X.api.adj(L, a.d, b.d, g.id), c = st(a) === 'down' || st(b) === 'down' ? 'down' : no ? 'stuck' : 'full', l = Math.hypot(x2 - x1, y2 - y1) || 1; s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="lk ${c}"/>`;
      [[a, x1, y1, 1], [b, x2, y2, -1]].forEach(([e, x, y, k]) => { const t = e.d === 'internet' || (L.D[e.d] || {}).hidden ? '' : shortIf(e.i); if (!t) return; const dd = away((y2 - y1) * k, l, 0.4); tag(x + (x2 - x1) / l * dd * k, y + (y2 - y1) / l * dd * k + 4, t); }); if (seg[g.id]) tag((x1 + x2) / 2, (y1 + y2) / 2 + (Math.abs(y2 - y1) < 20 ? 22 : 4), seg[g.id], 'btr-cost');
    } else if (g.id === 'INET' && !P.INET) {
      if (P.internet) for (const e of E) if (e.d !== 'internet') s += `<line x1="${P.internet[0]}" y1="${P.internet[1]}" x2="${P[e.d][0]}" y2="${P[e.d][1]}" class="lk full"/>`;
    } else if (P[g.id]) {
      const [sx, sy] = P[g.id]; for (const e of E) { const [x, y] = P[e.d]; s += `<line x1="${sx}" y1="${sy}" x2="${x}" y2="${y}" class="lk ${st(e)}"/>`; const t = e.d === 'internet' ? '' : shortIf(e.i); if (t) { const l = Math.hypot(sx - x, sy - y) || 1, dd = away(sy - y, l); tag(x + (sx - x) / l * dd, y + (sy - y) / l * dd + 4, t); } }
      const nm = seg[g.id] || NICE[g.id] || g.id, w = Math.max(60, nm.length * 6.6 + 16); lb += `<g class="btr-seg"><rect x="${sx - w / 2}" y="${sy - 11}" width="${w}" height="22" rx="8"/><text x="${sx}" y="${sy + 4}">${esc(nm)}</text></g>`;
    }
  }
  s += lb;
  for (const [n, [x, y]] of Object.entries(P)) {
    const d = L.D[n]; if (!d && n !== 'internet') continue; const term = !!(lab.routers || {})[n], small = !d || d.kind === 'host' || d.hidden, lead = d && L.spec.view === 'hsrp' && L.c.fh.some(m => m.d === n && m.state === 'Active');
    const ic = n === 'internet' ? cloudIcon(x, y) : d.hidden ? boxIcon(x, y) : d.kind === 'rt' ? RT(x, y, 22, lead ? 'abr' : '') : hostIcon(x, y, n), t2 = n === 'internet' ? '' : sub(L, n), nm = n === 'internet' ? 'Internet' : n, w = Math.max(nm.length * 8, t2.length * 6.6) / 2 + 4;
    s += `<g class="tnode ${sel === n ? 'sel' : ''} ${term ? '' : 'btr-passive'}" ${term ? `data-r="${n}" tabindex="0" role="button" aria-label="Terminal de ${n}, ${esc(t2)}"` : ''}><circle cx="${x}" cy="${y + 6}" r="${small ? 26 : 34}" fill="transparent"/><rect x="${x - w}" y="${y + (small ? 18 : 22)}" width="${2 * w}" height="${t2 ? 30 : 16}" rx="4" class="btr-tbg"/>${ic}<text x="${x}" y="${y + (small ? 30 : 35)}" class="tnm ${small ? 'sm' : ''}">${esc(nm)}</text><text x="${x}" y="${y + (small ? 43 : 48)}" class="trid">${esc(t2)}</text></g>`;
  }
  svg.innerHTML = s;
}
Object.assign(X, { iosSession, iosExec });
G.ENGINE = { createLab: X.createLab, snapshot: X.snapshot, restore: X.restore, tick: X.tick, api: X.api, session, prompt, exec, complete, help, classify, tabInfo, legend, drawTopo };
X.E = G.ENGINE;
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

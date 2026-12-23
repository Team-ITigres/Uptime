/* Uptime — cours ENCSVC : interpréteur IOS XE 17.12, petit shell Debian des postes, topologie SVG et window.ENGINE.
   Les commandes sont décrites par des motifs (« standby <0-4095:g> priority <0-255:p> ») : abréviations, ambiguïtés,
   position du marqueur « ^ », commandes incomplètes, aide « ? » et complétion en découlent toutes. */
(function (G) {
'use strict';
const X = G.SVC;
if (!X) throw new Error('ENCSVC : sim.js doit être chargé avant engine.js');
const { ip2n, n2ip, isMask, maskOf, netOf, same, normIf, longIf, pad, show } = X;
const esc0 = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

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
const PM = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#', vr: '(config-if-vrrp)#', std: '(config-std-nacl)#', ext: '(config-ext-nacl)#', rm: '(config-route-map)#', trk: '(config-track)#', sla: '(config-ip-sla)#', slae: '(config-ip-sla-echo)#' };
const isCfg = m => m !== 'exec' && m !== 'priv', PARENT = { vr: 'if', slae: 'sla' };
const DV = S => S.L.D[S.rn], IFC = S => DV(S).ifs[S.ifn];
const INC = '% Incomplete command.\n', INV = { inv: 1 };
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
  const d = DV(S), n = a.i; if (neg) { if (/^(Vl|Lo)/.test(n)) { delete d.ifs[n]; return ''; } return INV; }
  if (!d.ifs[n]) { if ((n.startsWith('Vl') && d.kind === 'sw') || n.startsWith('Lo')) d.ifs[n] = X.mkIf(); else return INV; }
  S.mode = 'if'; S.ifn = n; S.x = null; return '';
}
function ipAddress(S, a, neg) {
  const i = IFC(S), d = DV(S); if (i.l2) return INV; if (neg) { if (a.sec) i.sec = i.sec.filter(x => x.ip !== a.ip); else { i.ip = i.mask = null; i.sec = []; } return ''; }
  const e = chkIp(a.ip, a.m); if (e) return e;
  for (const [n, o] of Object.entries(d.ifs)) if (n !== S.ifn && o.ip != null && same(o.ip, a.ip, o.mask & a.m)) return `% ${n2ip(netOf(a.ip, a.m))} overlaps with ${longIf(n)}`;
  if (a.sec) i.sec.push({ ip: a.ip, m: a.m, mask: a.m }); else { i.ip = a.ip; i.mask = a.m; } return '';
}
// ---------------------------------------------------------------- HSRP
const mkHs = g => ({ g, ip: null, set: false, sec: [], prio: 100, pre: false, dly: 0, rel: 0, hello: 3000, hold: 10000, auth: null, trk: [], name: null });
function HS(f) {
  return (S, a, neg) => {
    const i = IFC(S); if (i.l2) return INV; const g = a.g || 0; if (g > 255 && i.hsv !== 2) return '% Group number out of range for HSRP version 1 (0-255)';
    if (neg && !i.hs[g]) return ''; const h = i.hs[g] || (i.hs[g] = mkHs(g)); return f(S, h, a, neg, i) || '';
  };
}
const warnNet = (i, ip) => i.ip != null && !same(i.ip, ip, i.mask) ? '% Warning: address is not within a subnet on this interface' : '';
const hsIp = HS((S, h, a, neg, i) => {
  if (neg) { if (a.sec) h.sec = h.sec.filter(x => x !== a.ip); else { delete i.hs[h.g]; } return ''; }
  if (a.ip != null && a.ip === i.ip) return `% Address cannot equal interface IP address`; if (a.sec) { h.sec.push(a.ip); return warnNet(i, a.ip); }
  h.set = true; if (a.ip != null) h.ip = a.ip; return a.ip != null ? warnNet(i, a.ip) : '';
});
const hsTimers = HS((S, h, a, neg) => { if (neg) { h.hello = 3000; h.hold = 10000; return ''; } const he = a.hm != null ? a.hm : a.hs * 1000, ho = a.om != null ? a.om : a.os * 1000; if (ho <= he) return '% Hold time must be greater than hello time'; h.hello = he; h.hold = ho; return ho < 3 * he ? '% Warning: hold time is less than 3 times the hello time' : ''; });
const addTrk = (h, a, neg) => { h.trk = h.trk.filter(t => t.o !== a.o); if (!neg) h.trk.push({ o: a.o, dec: a.dec || 10, shut: !!a.shut }); return ''; };
function hsTrackIf(S, a, neg) { // ancienne forme : standby g track <interface> [décrément]
  const d = DV(S); let n = +Object.keys(d.trk).find(k => d.trk[k].k === 'if' && d.trk[k].ifn === a.i && d.trk[k].what === 'line') || 0; if (!n) { n = 1; while (d.trk[n]) n++; d.trk[n] = { k: 'if', ifn: a.i, what: 'line' }; } return HS((_, h) => addTrk(h, { o: n, dec: a.dec }, neg))(S, a, neg);
}
function hsVersion(S, a, neg) { const i = IFC(S), v = neg ? 1 : a.v; if (v === 1 && Object.keys(i.hs).some(g => +g > 255)) return '% Cannot change to version 1: group numbers above 255 are configured'; i.hsv = v; return ''; }
// ---------------------------------------------------------------- VRRP
const mkVr = (g, v3) => ({ g, v3: !!v3, ip: null, sec: [], prio: 100, pre: true, dly: 0, adv: 1000, learn: false, auth: null, trk: [], desc: null, v2: false, match: true, off: false });
const only3 = S => DV(S).v3;
function V2(f) { return (S, a, neg) => { const i = IFC(S); if (i.l2 || only3(S) || DV(S).kind === 'sw') return INV; if (neg && !i.vr[a.g]) return ''; const h = i.vr[a.g] || (i.vr[a.g] = mkVr(a.g)); return f(S, h, a, neg, i) || ''; }; }
const V3 = f => (S, a, neg) => { const h = IFC(S).vr[S.x]; return h ? f(S, h, a, neg, IFC(S)) || '' : INV; };
function vrAf(S, a, neg) { const i = IFC(S); if (!only3(S) || i.l2) return INV; if (neg) { delete i.vr[a.g]; return ''; } i.vr[a.g] ||= mkVr(a.g, true); S.mode = 'vr'; S.x = a.g; return ''; }
function fhrpVer(S, a, neg) { const d = DV(S), on = !neg; if (d.v3 !== on) for (const i of Object.values(d.ifs)) i.vr = {}; d.v3 = on; return ''; }
// ================================================================ configuration : NAT
const natDyn = (S, a, neg) => {
  const d = DV(S), n = d.nat, same0 = r => (a.acl ? r.acl === String(a.acl) : r.rm === a.rm); const k = n.dyn.findIndex(same0);
  if (neg) {
    if (k < 0) return '% NAT: rule not found'; const r = n.dyn[k], used = n.tr.some(t => t.rid === r.id); const go = () => { n.tr = n.tr.filter(t => t.rid !== r.id); n.dyn = n.dyn.filter(x => x !== r); return ''; };
    if (!used) return go(); return { ask: 'Dynamic mapping in use, do you want to delete all entries? [no]: ', then: x => /^y(es)?$/i.test(x) ? go() : '' };
  }
  if (a.i && !d.ifs[a.i]) return INV; if (a.pool && !n.pool[a.pool]) return `%Pool ${a.pool} not found`;
  if (k >= 0) { const r = n.dyn[k]; if (n.tr.some(t => t.rid === r.id) && (r.pool !== (a.pool || null) || r.ifn !== (a.i || null) || r.over !== !!a.over)) return '%Dynamic mapping in use, cannot change'; n.dyn.splice(k, 1); }
  n.dyn.push({ id: n.id++, acl: a.acl != null ? String(a.acl) : null, rm: a.rm || null, pool: a.pool || null, ifn: a.i || null, over: !!a.over }); return '';
};
const natSt = (S, a, neg) => {
  const d = DV(S), n = d.nat, r = { pr: a.pr || null, il: a.il, ilp: a.lp != null ? X.portNum(a.lp) : null, ig: a.ig != null ? a.ig : null, igp: a.gp != null ? X.portNum(a.gp) : null, ifn: a.i || null, ext: !!a.pr };
  const eq = q => q.pr === r.pr && q.il === r.il && q.ilp === r.ilp && (r.ifn ? q.ifn === r.ifn : q.ig === r.ig) && q.igp === r.igp;
  if (neg) { const k = n.st.findIndex(eq); if (k < 0) return '% NAT: Translation not found'; n.st.splice(k, 1); const g = X.natIfIp(d, r); n.tr = n.tr.filter(t => !(t.kind === 'stx' && t.il === r.il && t.ig === g)); return ''; }
  if (n.st.some(eq)) return ''; const c = n.st.find(q => q.ig === r.ig && r.ig != null && q.pr === r.pr && q.igp === r.igp) || (r.ifn && n.st.find(q => q.ifn === r.ifn && q.pr === r.pr && q.igp === r.igp)) || (!r.pr && n.st.find(q => !q.pr && q.il === r.il));
  if (c) return `% similar static entry (${n2ip(c.il)} -> ${n2ip(X.natIfIp(d, c) || 0)}) already exists`;
  if (!r.pr && Object.values(d.ifs).some(i => i.ip === r.ig)) return `% ${n2ip(r.ig)} is in use by an interface: use the interface keyword with a port`; n.st.push(r); return '';
};
const natPool = (S, a, neg) => { const n = DV(S).nat; if (neg) { const p = n.pool[a.n]; if (!p) return `%Pool ${a.n} not found`; if (n.dyn.some(r => r.pool === a.n)) return `%Pool ${a.n} in use, cannot destroy`; delete n.pool[a.n]; return ''; } const m = a.m != null ? a.m : maskOf(a.l); if (!isMask(m)) return '% Invalid netmask'; if (a.b < a.a) return '%End address less than start address'; if (!same(a.a, a.b, m)) return '%Start and end addresses on different subnets'; const o = n.pool[a.n]; if (o && n.dyn.some(r => r.pool === a.n) && n.tr.some(t => t.pool === a.n)) return `%Pool ${a.n} in use, cannot redefine`; n.pool[a.n] = { name: a.n, a: a.a, b: a.b, m, id: o ? o.id : n.pid++ }; return ''; };
const natOutS = (S, a, neg) => { const n = DV(S).nat; n.out = n.out.filter(r => r.og !== a.og); if (!neg) n.out.push({ og: a.og, ol: a.ol, add: !!a.add }); const d = DV(S); d.routes = d.routes.filter(r => !(r.nat && r.p === a.ol)); return ''; };
function natIf(S, a, neg) { const i = IFC(S); if (i.l2) return INV; i.nat = neg ? null : a.s; if (neg || DV(S).nat.tr.length) DV(S).nat.tr = DV(S).nat.tr.filter(t => t.kind === 'dyn' && !neg); return ''; }
// ================================================================ configuration : listes, suivis, SLA, route-maps
function acl(S, name, std, neg) { const d = DV(S); name = String(name); if (neg) { delete d.acl[name]; return ''; } const o = d.acl[name]; if (o && o.std !== std) return '% A named access list with this name already exists'; d.acl[name] ||= { std, ent: [] }; S.mode = std ? 'std' : 'ext'; S.x = name; return ''; }
const aArg = (a, k) => a[k + 'h'] != null ? [a[k + 'h'], 0] : a[k] != null ? [netOf(a[k], ~(a[k + 'w'] || 0) >>> 0), a[k + 'w'] || 0] : 'any';
function putAce(d, name, std, a, neg) {
  const l = d.acl[name] ||= { std, ent: [] }, e = a.rem != null ? { rem: a.rem } : { act: a.act, s: aArg(a, 's') }; if (!std && !e.rem) Object.assign(e, { pr: String(a.pr), d: aArg(a, 'd'), sp: a.sp, dp: a.dp, log: !!a.log });
  const eq = x => JSON.stringify([x.rem, x.act, x.pr, x.s, x.d, x.sp, x.dp]) === JSON.stringify([e.rem, e.act, e.pr, e.s, e.d, e.sp, e.dp]);
  if (neg) { l.ent = l.ent.filter(x => a.seq != null && !a.act ? x.seq !== a.seq : !eq(x)); return ''; } if (l.ent.some(eq)) return ''; if (a.seq != null && l.ent.some(x => x.seq === a.seq)) return '% Duplicate sequence number';
  e.seq = a.seq != null ? a.seq : (l.ent.length ? Math.max(...l.ent.map(x => x.seq)) + 10 : 10); l.ent.push(e); l.ent.sort((x, y) => x.seq - y.seq); return '';
}
const ACE = p => (S, a, neg) => putAce(DV(S), S.x, p, a, neg);
function doRoute(S, a, neg) {
  const d = DV(S), p = netOf(a.p, a.m); if (!isMask(a.m)) return '%Inconsistent address and mask'; if (p !== a.p) return '%Inconsistent address and mask'; const eq = r => r.p === p && r.m === a.m && (a.nh == null || r.nh === a.nh) && (!a.i || r.ifn === a.i);
  if (neg) { const k = d.routes.length; d.routes = d.routes.filter(r => !eq(r)); return k === d.routes.length ? '%No matching route to delete' : ''; } if (a.nh == null && !a.i) return INC;
  d.routes = d.routes.filter(r => !(r.p === p && r.m === a.m && r.nh === (a.nh == null ? null : a.nh) && r.ifn === (a.i || null))); d.routes.push({ p, m: a.m, nh: a.nh == null ? null : a.nh, ifn: a.i || null, ad: a.ad || 1, track: a.trk == null ? null : a.trk, name: a.name || null }); return '';
}
function doTrack(S, a, neg) { const d = DV(S); if (neg) { delete d.trk[a.n]; delete S.L.st.trk[d.name + '|' + a.n]; return ''; } let t = null; if (a.i) t = { k: 'if', ifn: a.i, what: a.w === 'ip' ? 'ip' : 'line' }; else if (a.p != null) t = { k: 'route', p: netOf(a.p, a.m), m: a.m }; else if (a.sla) t = { k: 'sla', n: a.sla, what: a.w || 'state' }; const o = d.trk[a.n]; if (!t && !o) return INC; if (t && o && o.k !== t.k) return `Track ${a.n} already exists: cannot change its type`; if (t) d.trk[a.n] = Object.assign({}, o && { dd: o.dd, du: o.du }, t); S.mode = 'trk'; S.x = a.n; return ''; }
const slaM = f => (S, a, neg) => f(DV(S).sla[S.x], a, neg, S) || '';
function doRm(S, a, neg) { const d = DV(S), act = a.act || 'permit', q = a.q == null ? 10 : a.q; if (neg) { if (a.act) { d.rm[a.n] = (d.rm[a.n] || []).filter(e => e.seq !== q); if (!d.rm[a.n].length) delete d.rm[a.n]; } else delete d.rm[a.n]; return ''; } const l = d.rm[a.n] ||= []; let e = l.find(x => x.seq === q); if (!e) { e = { seq: q, act, acl: [], ifn: [] }; l.push(e); l.sort((x, y) => x.seq - y.seq); } e.act = act; S.mode = 'rm'; S.x = [a.n, q]; return ''; }
const RME = S => DV(S).rm[S.x[0]].find(e => e.seq === S.x[1]);
// ================================================================ configuration : NTP, horloge, PTP
const ntpSrv = peer => (S, a, neg) => { const n = DV(S).ntp; n.srv = n.srv.filter(x => x.ip !== a.ip); delete S.L.st.up[S.rn + '>' + a.ip]; if (!neg) n.srv.push({ ip: a.ip, peer, key: a.key == null ? null : a.key, prefer: !!a.prefer, iburst: !!a.iburst, src: a.src || null, ver: a.v || 4 }); return ''; };
const kwFlag = (pat, k, f) => C(pat, (S, a, neg) => { a[k] = true; return f(S, a, neg); });
const ntpAll = (w, peer) => expandFlags(`ntp ${w} IP:ip`, ['version <1-4:v>', 'key <1-4294967295:key>', 'prefer', 'iburst', 'source IF:src'], ntpSrv(peer));
// options dans n'importe quel ordre : chaque motif garde la liste des mots-clés sans valeur rencontrés
function expandFlags(head, opts, f) {
  const out = [], rec = (pre, rest, flags) => { out.push(...C(pre, (S, a, neg) => { flags.forEach(x => { a[x] = true; }); return f(S, a, neg); }, { no: 3 })); rest.forEach(o => { rec(pre + ' ' + o, rest.filter(x => x !== o), /[: ]/.test(o) ? flags : flags.concat(o)); }); };
  rec(head, opts, []); return out;
}
function clkTz(S, a, neg) { const c = DV(S).clk; if (neg) { Object.assign(c, { tz: 'UTC', h: 0, m: 0 }); return ''; } const h = parseInt(a.h, 10); if (!/^-?\d+$/.test(a.h) || h < -23 || h > 23) return INV; c.tz = a.z; c.h = h; c.m = a.m || 0; return ''; }
function clkSet(S, a) { const m = a.l.match(/^(\d\d?):(\d\d):(\d\d)\s+(?:(\d+)\s+([a-z]{3})\w*|([a-z]{3})\w*\s+(\d+))\s+(\d{4})$/i); if (!m) return INV; const mo = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf((m[5] || m[6]).toLowerCase()); if (mo < 0) return INV; const d = DV(S), t = Date.UTC(+m[8], mo, +(m[4] || m[7]), +m[1], +m[2], +m[3]); d.clk.off = 0; d.clk.off = t - X.zone(d, t).o * 60000 - X.devMs(S.L, d); d.clk.set = true; return ''; }
const PT = f => (S, a, neg) => DV(S).kind === 'sw' ? f(DV(S).ptp, a, neg) || '' : INV;

// ================================================================ commandes d'exécution
const SH = f => (S, a) => f(S.L, DV(S), a, S) || '';
function doPing(S, a) {
  const L = S.L, d = DV(S); let src = null; if (a.i) { if (!d.ifs[a.i] || d.ifs[a.i].ip == null) return '% Invalid source interface - IP not enabled or interface is down'; src = d.ifs[a.i].ip; } if (a.sip != null) { if (!Object.values(d.ifs).some(i => i.ip === a.sip)) return '% Invalid source'; src = a.sip; }
  const n = a.r || 5, r = X.flow(L, S.rn, a.ip, { src }); X.ev(L, 'ping', { d: S.rn, dst: n2ip(a.ip), ok: r.ok, src: src == null ? null : n2ip(src) });
  const u = r.why === 'acl' ? 'U' : '.', first = r.ok && !L.st.arp?.includes(S.rn + a.ip); if (r.ok) (L.st.arp ||= []).push(S.rn + a.ip); const k = r.ok ? n - (first ? 1 : 0) : 0, m = r.ok ? 1 + X.hash(n2ip(a.ip)) % 4 : 0;
  return [`Type escape sequence to abort.`, `Sending ${n}, ${a.sz || 100}-byte ICMP Echos to ${n2ip(a.ip)}, timeout is 2 seconds:`, ...(src != null ? [`Packet sent with a source address of ${n2ip(src)} `] : []), r.ok ? (first ? '.' : '') + '!'.repeat(k) : (r.why === 'acl' ? 'U.'.repeat(n).slice(0, n) : u.repeat(n)), `Success rate is ${Math.round(100 * k / n)} percent (${k}/${n})${k ? `, round-trip min/avg/max = ${m}/${m}/${m + 1} ms` : ''}`].join('\n');
}
function doTrace(S, a) {
  const L = S.L, d = DV(S), rt = X.lookup(L, d, a.ip); const o = ['Type escape sequence to abort.', `Tracing the route to ${n2ip(a.ip)}`, 'VRF info: (vrf in name/id, vrf out name/id)']; if (!rt) return o.concat('  1  *  *  * ').join('\n');
  const src = a.i && d.ifs[a.i] ? d.ifs[a.i].ip : null, r = X.flow(L, S.rn, a.ip, { src }), H = r.hops || []; H.forEach((h, k) => o.push(`${X.lpad(k + 1, 3)} ${n2ip(h.ip)} ${k + 1} msec ${k + 1} msec ${k + 2} msec`)); if (!r.ok) o.push(`${X.lpad(H.length + 1, 3)}  *  *  * `, `${X.lpad(H.length + 2, 3)}  *  *  * `); return o.join('\n');
}
const clrNat = (S, all) => { const d = DV(S), p = d.nat.tr.length; d.nat.tr = all ? [] : d.nat.tr; X.ev(S.L, 'clrnat', { d: S.rn, n: p }); return ''; };
const clrHs = S => { for (const k of Object.keys(S.L.st.fh)) if (k.startsWith(S.rn + '|') && k.includes('|hsrp|')) S.L.st.fh[k].n = 1; return ''; };
const DBG = k => (S, a, neg) => { const d = DV(S), T = { standby: 'HSRP Hello packets debugging is ', vrrp: 'VRRP Packets debugging is ', 'ip nat': 'IP NAT debugging is ', ntp: 'NTP events debugging is ' }; d.dbg[k] = !neg; if (!neg && (k === 'standby' || k === 'vrrp')) X.helloDebug(S.L, d); X.ev(S.L, 'debug', { d: S.rn, w: k, on: !neg }); return T[k] + (neg ? 'off' : 'on'); };
const undebug = S => { DV(S).dbg = {}; return 'All possible debugging has been turned off'; };
function save(S, how) { const d = DV(S); d.saved = true; d.start = X.runCfg(S.L, S.rn); return how === 'copy' ? { ask: 'Destination filename [startup-config]? ', then: () => 'Building configuration...\n[OK]' } : 'Building configuration...\n[OK]'; }
const cfgOut = (S, t) => `Building configuration...\n\nCurrent configuration : ${t.length + 1180} bytes\n!\n${t}`;
const leave = S => { if (S.mode === 'exec' || S.mode === 'priv') { S.mode = 'exec'; return ''; } S.mode = PARENT[S.mode] || (S.mode === 'conf' ? 'priv' : 'conf'); if (S.mode === 'priv') cfgMsg(S); if (S.mode === 'conf') { S.ifn = null; } if (S.mode !== 'sla') S.x = null; return ''; };
const cfgMsg = S => { if (!S.L.boot) X.emit(S.L, S.rn, '%SYS-5-CONFIG_I: Configured from console by quentin on vty0 (10.10.99.21)'); };
const seen = (k, f) => SH((L, d, a, S) => { X.ev(L, 'show', { d: S.rn, w: k }); return f(L, d, a, S); });
const swo = f => (L, d, a, S) => d.kind === 'sw' ? f(L, d, a, S) : INV;

let CM = null;
function build() {
  const SHOW = [
    ...C('show running-config', SH((L, d, a, S) => cfgOut(S, X.runCfg(L, S.rn)))), ...C('show running-config interface IF:i', SH((L, d, a, S) => d.ifs[a.i] ? cfgOut(S, X.runIf(L, d, a.i) + '\nend') : INV)), ...C('show startup-config', SH((L, d) => d.start || 'startup-config is not present')),
    ...C('show version', SH(show.version)), ...C('show clock', SH((L, d) => show.clock(L, d))), ...C('show clock detail', seen('clock', (L, d) => show.clock(L, d, true))),
    ...C('show ip interface brief', SH(show.ipBrief)), ...C('show ip route', SH((L, d) => show.route(L, d))), ...C('show ip route IP:ip', SH((L, d, a) => show.route(L, d, a.ip))), ...C('show ip arp', SH(show.arp)), ...C('show arp', SH(show.arp)),
    ...C('show access-lists', SH((L, d) => show.acl(d))), ...C('show access-lists WORD:n', SH((L, d, a) => show.acl(d, a.n))), ...C('show ip access-lists', SH((L, d) => show.acl(d))), ...C('show ip access-lists WORD:n', SH((L, d, a) => show.acl(d, a.n))),
    ...C('show ntp status', seen('ntpst', show.ntpStatus)), ...C('show ntp associations', seen('ntpas', (L, d) => show.ntpAssoc(L, d))), ...C('show ntp associations detail', seen('ntpdet', (L, d) => show.ntpAssoc(L, d, true))),
    ...C('show standby', seen('standby', (L, d) => show.standby(L, d))), ...C('show standby brief', seen('standby', (L, d) => show.standby(L, d, null, null, true))), ...C('show standby IF:i', SH((L, d, a) => show.standby(L, d, a.i))), ...C('show standby IF:i <0-4095:g>', SH((L, d, a) => show.standby(L, d, a.i, a.g))), ...C('show standby IF:i brief', SH((L, d, a) => show.standby(L, d, a.i, null, true))),
    ...C('show vrrp', seen('vrrp', (L, d) => show.vrrp(L, d))), ...C('show vrrp brief', seen('vrrp', (L, d) => show.vrrp(L, d, true))), ...C('show vrrp detail', seen('vrrp', (L, d) => show.vrrp(L, d, false, true))), ...C('show vrrp interface IF:i', SH((L, d, a) => show.vrrp(L, d, false, false, a.i))),
    ...C('show track', SH((L, d) => show.track(L, d))), ...C('show track <1-1000:n>', SH((L, d, a) => show.track(L, d, a.n))), ...C('show track brief', SH((L, d) => show.track(L, d, null, true))), ...C('show ip sla statistics', SH(show.sla)),
    ...C('show ip nat translations', seen('nattr', (L, d) => show.natTr(L, d))), ...C('show ip nat translations verbose', SH((L, d) => show.natTr(L, d, true))), ...C('show ip nat statistics', seen('natst', show.natStat)), ...C('show route-map [WORD:n]', SH((L, d, a) => show.rm(d, a.n))),
    ...C('show logging', SH((L, d) => show.log(d))), ...C('show debugging', SH((L, d) => show.dbg(d))),
    ...C('show ptp clock', seen('ptpck', swo(show.ptpClock))), ...C('show ptp parent', seen('ptppa', swo(show.ptpParent))), ...C('show ptp brief', seen('ptpbr', swo(show.ptpBrief))), ...C('show ptp port', SH(swo((L, d) => show.ptpPort(L, d)))), ...C('show ptp port IF:i', SH(swo((L, d, a) => d.ifs[a.i] ? show.ptpPort(L, d, a.i) : INV))),
  ];
  const PING = [...C('ping [ip] IP:ip [source (IF:i|IP:sip)] [repeat <1-1000:r>] [size <36-18024:sz>]', doPing), ...C('ping [ip] IP:ip repeat <1-1000:r> source (IF:i|IP:sip)', doPing), ...C('traceroute IP:ip [source IF:i]', doTrace)];
  const exec = [...SHOW.filter(c => !/^(running|startup)/.test(c.els[1].w)), ...PING, ...C('enable', S => { S.mode = 'priv'; return ''; }), ...C('exit', leave), ...C('logout', leave), ...C('terminal (length <0-512:n>|width <0-512:n>)', () => '')];
  const priv = [...SHOW, ...PING, ...C('enable', () => ''), ...C('disable', S => { S.mode = 'exec'; return ''; }), ...C('exit', leave), ...C('logout', leave), ...C('configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }),
    ...C('terminal (length <0-512:n>|width <0-512:n>|monitor)', () => ''), ...C('write [memory]', S => save(S)), ...C('copy running-config startup-config', S => save(S, 'copy')),
    ...C('clear ip nat translation *', S => clrNat(S, true)), ...C('clear ip nat statistics', S => { const n = DV(S).nat; n.hits = n.miss = n.exp = n.dropIO = 0; Object.values(n.pool).forEach(p => { p.miss = 0; }); return ''; }), ...C('clear access-list counters [WORD:n]', (S, a) => { for (const [k, l] of Object.entries(DV(S).acl)) if (!a.n || a.n === k) l.ent.forEach(e => { delete e.hits; }); return ''; }), ...C('clear logging', S => ({ ask: 'Clear logging buffer [confirm]', then: () => { DV(S).log = []; return ''; } })), ...C('clear standby counters', clrHs), ...C('clear ip arp', () => ''),
    ...C('debug standby [packets]', DBG('standby')), ...C('debug vrrp [packets]', DBG('vrrp')), ...C('debug vrrp all', DBG('vrrp')), ...C('debug ip nat', DBG('ip nat')), ...C('debug ntp events', DBG('ntp')), ...C('undebug all', undebug), ...C('debug all', undebug, { noOnly: true }), ...C('clock set LINE:l', clkSet)];
  const SA = '(any|host IP:sh|IP:s [IP:sw])', XS = '(any|host IP:sh|IP:s IP:sw)', XD = '(any|host IP:dh|IP:d IP:dw)', LOG = p => [...C(p, (S, a, n) => ACE(false)(S, a, n)), ...C(p + ' log', (S, a, n) => { a.log = true; return ACE(false)(S, a, n); })];
  const conf = [...C('hostname WORD:n', (S, a, n) => { DV(S).host = n ? 'Router' : a.n; return ''; }), ...C('interface IF:i', doInterface), ...C('end', S => { S.mode = 'priv'; S.ifn = S.x = null; cfgMsg(S); return ''; }), ...C('exit', leave),
    ...C('ip route IP:p IP:m (IP:nh|IF:i|IF:i IP:nh) [<1-255:ad>] [track <1-1000:trk>] [name WORD:name]', doRoute, { no: 4 }), ...C('ip routing', () => ''),
    ...C('ip access-list standard (WORD:n)', (S, a, n) => acl(S, a.n, true, n)), ...C('ip access-list extended (WORD:n)', (S, a, n) => acl(S, a.n, false, n)), ...C(`access-list <1-99:n> {permit|deny:act} ${SA}`, (S, a, n) => { if (n) { delete DV(S).acl[a.n]; return ''; } return putAce(DV(S), a.n, true, a); }, { no: 2 }), ...C('access-list <1-199:n> remark LINE:rem', (S, a) => putAce(DV(S), a.n, a.n < 100, a)),
    ...C(`access-list <100-199:n> {permit|deny:act} (ip|tcp|udp|icmp) ${XS} [eq PORT:sp] ${XD} [eq PORT:dp]`, (S, a, n) => n ? (delete DV(S).acl[a.n], '') : '% Use ip access-list extended', { no: 2 }),
    ...C('ip nat inside source static IP:il IP:ig', natSt), ...C('ip nat inside source static {tcp|udp:pr} IP:il PORT:lp (IP:ig|interface IF:i) PORT:gp [extendable]', natSt), ...C('ip nat outside source static IP:og IP:ol', natOutS), ...kwFlag('ip nat outside source static IP:og IP:ol add-route', 'add', natOutS),
    ...['list WORD:acl', 'route-map WORD:rm'].flatMap(s => [...C(`ip nat inside source ${s} (interface IF:i|pool WORD:pool)`, natDyn, { no: 6 }), ...C(`ip nat inside source ${s} (interface IF:i|pool WORD:pool) overload`, (S, a, n) => { a.over = true; return natDyn(S, a, n); }, { no: 6 })]),
    ...C('ip nat pool WORD:n IP:a IP:b (netmask IP:m|prefix-length <1-32:l>)', natPool, { no: 4 }), ...C('ip nat translation {timeout|tcp-timeout|udp-timeout|icmp-timeout:k} <1-2147483647:v>', (S, a, n) => { if (n) delete DV(S).nat.tmo[a.k]; else DV(S).nat.tmo[a.k] = a.v; return ''; }, { no: 4 }),
    ...ntpAll('server', false), ...ntpAll('peer', true), ...C('ntp master [<1-15:n>]', (S, a, n) => { DV(S).ntp.master = n ? null : a.n || 8; return ''; }), ...C('ntp authenticate', (S, a, n) => { DV(S).ntp.auth = !n; return ''; }), ...C('ntp authentication-key <1-4294967295:k> {md5|cmac-aes-128|hmac-sha1|hmac-sha2-256|sha1|sha2:al} WORD:s [<0-7:ty>]', (S, a, n) => { const s = a.ty === 7 ? X.dec7(a.s) : a.s; if (!n && s == null) return '% Invalid encrypted keystring'; if (n) delete DV(S).ntp.keys[a.k]; else DV(S).ntp.keys[a.k] = { a: a.al, s }; return ''; }, { no: 3 }),
    ...C('ntp trusted-key <1-4294967295:k>', (S, a, n) => { const t = DV(S).ntp; t.trust = t.trust.filter(x => x !== a.k); if (!n) t.trust.push(a.k); return ''; }, { no: 3 }), ...C('ntp source IF:i', (S, a, n) => { DV(S).ntp.src = n ? null : a.i; return ''; }), ...C('ntp access-group {peer|serve|serve-only|query-only:k} WORD:l', (S, a, n) => { if (n) delete DV(S).ntp.ag[a.k]; else DV(S).ntp.ag[a.k] = a.l; return ''; }, { no: 3 }), ...C('ntp update-calendar', (S, a, n) => { DV(S).ntp.upd = !n; return ''; }), ...C('ntp logging', (S, a, n) => { DV(S).ntp.log = !n; return ''; }),
    ...C('clock timezone WORD:z WORD:h [<0-59:m>]', clkTz), ...C('clock summer-time WORD:z recurring', (S, a, n) => { DV(S).clk.sum = n ? null : a.z; return ''; }, { no: 2 }), ...C('clock summer-time WORD:z recurring LINE:l', (S, a, n) => { if (!/^last sun mar 0?2:00 last sun oct 0?3:00$/i.test(a.l)) return INV; DV(S).clk.sum = n ? null : a.z; return ''; }),
    ...expandFlags('service timestamps {log|debug:w} datetime', ['msec', 'localtime', 'show-timezone', 'year'], (S, a, n) => { if (a.w === 'log') DV(S).ts = n ? { msec: true, local: false, tz: false } : { msec: !!a.msec, local: !!a.localtime, tz: !!a['show-timezone'] }; return ''; }),
    ...C('fhrp version vrrp v3', fhrpVer), ...C('track <1-1000:n>', doTrack), ...C('track <1-1000:n> interface IF:i (line-protocol|ip routing)', doTrack), ...C('track <1-1000:n> ip route IP:p IP:m reachability', doTrack), ...C('track <1-1000:n> ip sla <1-2147483647:sla> [{state|reachability:w}]', doTrack),
    ...C('ip sla <1-2147483647:n>', (S, a, n) => { const d = DV(S); if (n) { delete d.sla[a.n]; return ''; } d.sla[a.n] ||= { dst: null, src: null, freq: 60, run: false }; if (d.sla[a.n].run) return 'Entry already running and cannot be modified\n\t(only can delete (no) and start over)\n\t(check to see if the probe has finished exiting)'; S.mode = 'sla'; S.x = a.n; return ''; }), ...C('ip sla schedule <1-2147483647:n> life forever start-time now', (S, a, n) => { const s = DV(S).sla[a.n]; if (!s) return `%Entry number ${a.n} does not exist`; s.run = !n; return ''; }, { no: 4 }), ...C('ip sla schedule <1-2147483647:n> start-time now life forever', (S, a) => { const s = DV(S).sla[a.n]; if (!s) return `%Entry number ${a.n} does not exist`; s.run = true; return ''; }),
    ...C('route-map WORD:n [{permit|deny:act} [<0-65535:q>]]', doRm), ...C('logging buffered [<4096-2147483647:n>]', () => ''),
    ...C('ptp mode boundary {delay-req|pdelay-req:m}', PT((p, a, n) => { p.mode = n ? null : 'boundary ' + a.m; }), { no: 2 }), ...C('ptp mode {e2etransparent|p2ptransparent:m}', PT((p, a, n) => { p.mode = n ? null : a.m; }), { no: 2 }), ...C('ptp domain <0-127:v>', PT((p, a, n) => { p.dom = n ? 0 : a.v; })), ...C('ptp priority1 <0-255:v>', PT((p, a, n) => { p.p1 = n ? 128 : a.v; })), ...C('ptp priority2 <0-255:v>', PT((p, a, n) => { p.p2 = n ? 128 : a.v; })), ...C('ptp transport ipv4 udp', PT((p, a, n) => { p.ipv4 = !n; })),
  ];
  const SBY = p => `standby [<0-4095:g>] ${p}`, I = f => (S, a, n) => f(IFC(S), a, n, S) || '';
  const iff = [...C('description LINE:l', I((i, a, n) => { i.desc = n ? '' : a.l; })), ...C('shutdown', I((i, a, n) => { i.shut = !n; })), ...C('switchport', I((i, a, n, S) => { if (DV(S).kind !== 'sw' || /^(Vl|Lo)/.test(S.ifn)) return INV; i.l2 = !n; })), ...C('ip address IP:ip IP:m', ipAddress, { no: 2 }), ...kwFlag('ip address IP:ip IP:m secondary', 'sec', ipAddress),
    ...C('ip access-group WORD:n {in|out:w}', I((i, a, n) => { i[a.w === 'in' ? 'agIn' : 'agOut'] = n ? null : a.n; })), ...C('ip nat {inside|outside:s}', natIf), ...C('ntp disable', I((i, a, n) => { i.ntpOff = !n; })), ...C('ptp enable', I((i, a, n, S) => { if (DV(S).kind !== 'sw') return INV; i.ptp = !n; })),
    ...C('standby version <1-2:v>', hsVersion, { no: 2 }), ...C('standby delay minimum <0-10000:m> [reload <0-10000:r>]', I((i, a, n) => { i.hsDelay = n ? null : a; })),
    ...C(SBY('ip [IP:ip]'), hsIp), ...C(SBY('ip IP:ip secondary'), (S, a, n) => { a.sec = true; return hsIp(S, a, n); }), ...C(SBY('priority <0-255:p>'), HS((S, h, a, n) => { h.prio = n ? 100 : a.p; })), ...C(SBY('preempt'), HS((S, h, a, n) => { h.pre = !n; h.dly = h.rel = 0; })), ...C(SBY('preempt delay (minimum <0-3600:m>|reload <0-3600:r>|minimum <0-3600:m> reload <0-3600:r>)'), HS((S, h, a, n) => { h.pre = true; h.dly = n ? 0 : a.m || 0; h.rel = n ? 0 : a.r || 0; })),
    ...C(SBY('timers (<1-254:hs>|msec <15-999:hm>) (<1-255:os>|msec <50-3000:om>)'), hsTimers, { no: 2 }), ...C(SBY('authentication md5 key-string WORD:k'), HS((S, h, a, n) => { h.auth = n ? null : { t: 'md5', k: a.k }; })), ...C(SBY('authentication (text WORD:k|WORD:k)'), HS((S, h, a, n) => { h.auth = n || a.k === 'cisco' ? null : { t: 'text', k: String(a.k).slice(0, 8) }; })), ...C(SBY('name WORD:k'), HS((S, h, a, n) => { h.name = n ? null : a.k; })),
    ...C(SBY('track <1-1000:o> [decrement <1-255:dec>]'), HS((S, h, a, n) => addTrk(h, a, n))), ...C(SBY('track <1-1000:o> shutdown'), HS((S, h, a, n) => { a.shut = true; return addTrk(h, a, n); })), ...C(SBY('track IF:i [<1-255:dec>]'), hsTrackIf),
    ...C('vrrp <1-255:g> address-family ipv4', vrAf), ...C('vrrp <1-255:g> ip IP:ip', V2((S, h, a, n, i) => { if (n) { delete i.vr[h.g]; return ''; } h.ip = a.ip; return warnNet(i, a.ip); })), ...C('vrrp <1-255:g> priority <1-254:p>', V2((S, h, a, n) => { h.prio = n ? 100 : a.p; })), ...C('vrrp <1-255:g> preempt [delay minimum <0-3600:m>]', V2((S, h, a, n) => { h.pre = !n; h.dly = a.m || 0; })),
    ...C('vrrp <1-255:g> timers advertise (<1-255:s>|msec <50-999:ms>)', V2((S, h, a, n) => { h.adv = n ? 1000 : a.ms || a.s * 1000; })), ...C('vrrp <1-255:g> timers learn', V2((S, h, a, n) => { h.learn = !n; })), ...C('vrrp <1-255:g> authentication md5 key-string WORD:k', V2((S, h, a, n) => { h.auth = n ? null : { t: 'md5', k: a.k }; })), ...C('vrrp <1-255:g> authentication (text WORD:k|WORD:k)', V2((S, h, a, n) => { h.auth = n ? null : { t: 'text', k: a.k }; })), ...C('vrrp <1-255:g> track <1-1000:o> [decrement <1-255:dec>]', V2((S, h, a, n) => addTrk(h, a, n))), ...C('vrrp <1-255:g> description LINE:l', V2((S, h, a, n) => { h.desc = n ? null : a.l; })), ...C('exit', leave)];
  const vr = [...C('address IP:ip [primary]', V3((S, h, a, n, i) => { h.ip = n ? null : a.ip; return n ? '' : warnNet(i, a.ip); })), ...C('address IP:ip secondary', V3((S, h, a, n) => { h.sec = h.sec.filter(x => x !== a.ip); if (!n) h.sec.push(a.ip); })), ...C('priority <1-254:p>', V3((S, h, a, n) => { h.prio = n ? 100 : a.p; })), ...C('preempt [delay minimum <0-3600:m>]', V3((S, h, a, n) => { h.pre = !n; h.dly = a.m || 0; })), ...C('timers advertise <100-40950:ms>', V3((S, h, a, n) => { h.adv = n ? 1000 : a.ms; })), ...C('track <1-1000:o> [decrement <1-255:dec>]', V3((S, h, a, n) => addTrk(h, a, n))), ...C('track <1-1000:o> shutdown', V3((S, h, a, n) => { a.shut = true; return addTrk(h, a, n); })), ...C('vrrpv2', V3((S, h, a, n) => { h.v2 = !n; })), ...C('match-address', V3((S, h, a, n) => { h.match = !n; })), ...C('description LINE:l', V3((S, h, a, n) => { h.desc = n ? null : a.l; })), ...C('shutdown', V3((S, h, a, n) => { h.off = !n; })), ...C('exit-vrrp', leave), ...C('exit', leave)];
  const std = [...C(`[<1-2147483647:seq>] {permit|deny:act} ${SA}`, ACE(true)), ...C('<1-2147483647:seq>', ACE(true), { noOnly: true }), ...C('[<1-2147483647:seq>] remark LINE:rem', ACE(true)), ...C('exit', leave)];
  const ext = [...LOG(`[<1-2147483647:seq>] {permit|deny:act} ({ip|tcp|udp|icmp:pr}|<0-255:pr>) ${XS} [eq PORT:sp] ${XD} [eq PORT:dp]`), ...C('<1-2147483647:seq>', ACE(false), { noOnly: true }), ...C('[<1-2147483647:seq>] remark LINE:rem', ACE(false)), ...C('exit', leave)];
  const rm = [...C('match ip address WORD:n', (S, a, n) => { const e = RME(S); e.acl = e.acl.filter(x => x !== a.n); if (!n) e.acl.push(a.n); return ''; }), ...C('match interface IF:i', (S, a, n) => { const e = RME(S); e.ifn = e.ifn.filter(x => x !== a.i); if (!n) e.ifn.push(a.i); return ''; }), ...C('exit', leave)];
  const T = S => DV(S).trk[S.x]; const trk = [...C('delay (down <0-180:d>|up <0-180:u>|down <0-180:d> up <0-180:u>|up <0-180:u> down <0-180:d>)', (S, a, n) => { T(S).dd = n ? 0 : a.d || 0; T(S).du = n ? 0 : a.u || 0; return ''; }, { no: 1 }), ...C('exit', leave)];
  const echo = f => C('icmp-echo IP:ip [(source-interface IF:i|source-ip IP:sip)]', f), sla = [...echo((S, a) => { const s = DV(S).sla[S.x]; s.dst = a.ip; s.src = a.i || null; S.mode = 'slae'; return ''; }), ...C('exit', leave)], slae = [...C('frequency <1-604800:f>', slaM((s, a) => { s.freq = a.f; })), ...C('timeout <0-604800000:t>', () => ''), ...C('threshold <0-60000:t>', () => ''), ...C('exit', leave)];
  return { exec, priv, conf, if: iff, vr, std, ext, rm, trk, sla, slae };
}
const list = m => (CM ||= build())[m] || [];

// ================================================================ exécution d'une ligne
function iosExec(S, line) {
  const L = S.L; line = String(line || '');
  if (S.pending) { const f = S.pending; S.pending = null; const o = f(line.trim()); if (!L.boot) X.compute(L); return { out: o || '' }; }
  const cut = /^\s*(show|do)/i.test(line.trim().slice(0, 4)) || /^\s*sh/i.test(line) ? line.split('|') : [line], [cmd, ...ps] = cut; let t = tokenize(cmd); if (!t.length || t[0][0] === '!') return { out: '' }; const mode = S.mode;
  if (isCfg(mode) && t[0].toLowerCase() === 'do' && t.length > 1) { const sv = [S.mode, S.ifn, S.x]; S.mode = 'priv'; const r = iosExec(S, line.replace(/^\s*do\s+/i, '')); if (S.mode === 'priv') [S.mode, S.ifn, S.x] = sv; if (r.out) r.out = r.out.replace(/^ *\^/m, m => ' '.repeat(iosPrompt(S).length - (DV(S).host.length + 1) + 3) + m); return r; }
  let neg = false, off = 0; if (t[0].toLowerCase() === 'no' && (isCfg(mode) || (t[1] && /^deb/i.test(t[1])))) { neg = true; t = t.slice(1); off = 1; if (!t.length) return { out: INC }; }
  if (/^un(d|de|deb|debu|debug)$/i.test(t[0]) && t.length > 1 && !/^al/i.test(t[1])) { neg = true; t = ['debug', ...t.slice(1)]; }
  let m = match(list(mode), t, neg), M = mode;
  while (m.err && isCfg(M) && M !== 'conf') { const up = PARENT[M] || 'conf', r = match(list(up), t, neg); M = up; if (!r.err) { S.mode = up; if (up === 'conf') { S.ifn = null; S.x = null; } m = r; break; } if (r.err !== 'inv' || (r.pos || 0) > (m.pos || 0)) { if (m.err === 'inv') m = r; } }
  if (m.err === 'amb') return { out: `% Ambiguous command:  "${line.trim()}"` }; if (m.err === 'inc') return { out: INC }; if (m.err) return { out: caret(S, cmd, m.pos + off) };
  let o = m.c.f(S, m.a, neg), ask = null;
  if (o === INV) o = caret(S, cmd, Math.min(t.length - 1, 1) + off); else if (o && o.ask) { ask = o.ask; S.pending = o.then; o = ''; }
  if (ps.length && o) o = pipes(o, ps);
  const w = m.c.els[0].w; if (!L.boot && (isCfg(mode) || /^(clear|clock|write|copy)$/.test(w))) { if (isCfg(mode) && w !== 'exit' && w !== 'end') DV(S).saved = false; X.compute(L); }
  return ask ? { out: o || '', ask } : { out: o || '' };
}

// ================================================================ aide « ? » et complétion
const DESC = { show: 'Show running system information', configure: 'Enter configuration mode', terminal: 'Configure from the terminal', enable: 'Turn on privileged commands', disable: 'Turn off privileged commands', exit: 'Exit from the current mode', end: 'Exit from configure mode', ping: 'Send echo messages', traceroute: 'Trace route to destination', clear: 'Reset functions', debug: 'Debugging functions (see also \'undebug\')', undebug: 'Disable debugging functions', write: 'Write running configuration to memory', copy: 'Copy from one file to another', clock: 'Manage the system clock', logout: 'Exit from the EXEC',
  interface: 'Select an interface to configure', hostname: 'Set system\'s network name', ip: 'Global IP configuration subcommands', ntp: 'Configure NTP', ptp: 'Precision Time Protocol', standby: 'HSRP interface configuration commands', vrrp: 'VRRP Interface configuration commands', track: 'Object tracking configuration commands', fhrp: 'Configure First Hop Redundancy Protocols', service: 'Modify use of network based services', logging: 'Modify message logging facilities', 'route-map': 'Create route-map or enter route-map command mode', 'access-list': 'Add an access list entry',
  server: 'Configure NTP server', peer: 'Configure NTP peer', master: 'Act as NTP master clock', authenticate: 'Authenticate time sources', 'authentication-key': 'Authentication key for trusted time sources', 'trusted-key': 'Key numbers for trusted time sources', source: 'Configure interface for source address', 'access-group': 'Control access', 'update-calendar': 'Periodically update calendar with NTP time', prefer: 'Prefer this peer when possible', key: 'Configure peer authentication key', iburst: 'Send a burst when peer is unreachable', version: 'Configure version', serve: 'Provide server and query access', 'serve-only': 'Provide only server access', 'query-only': 'Allow only control queries',
  associations: 'NTP associations', status: 'NTP status', detail: 'Show detail', brief: 'Brief summary', timezone: 'Configure time zone', 'summer-time': 'Configure summer (daylight savings) time', recurring: 'Configure recurring summer time',
  nat: 'NAT configuration commands', inside: 'Inside address translation', outside: 'Outside address translation', static: 'Specify static local->global mapping', list: 'Specify access list describing local addresses', pool: 'Define pool of addresses', overload: 'Overload an address translation', netmask: 'Specify the network mask', 'prefix-length': 'Specify the prefix length', extendable: 'Extend this translation when used', translations: 'Translation entries', translation: 'NAT translation entry configuration', statistics: 'Translation statistics', verbose: 'Show extra information',
  priority: 'Priority level', preempt: 'Overthrow lower priority Active routers', timers: 'Hello and hold timers', authentication: 'Authentication', name: 'Redundancy name string', delay: 'Wait before preempting', minimum: 'Delay at least this long', reload: 'Delay after reload', decrement: 'Priority decrement', shutdown: 'Shutdown the selected interface', 'address-family': 'Address family', address: 'Set the IP address', primary: 'Primary address', secondary: 'Secondary address', advertise: 'Set the Advertisement timer', learn: 'Learn timer values from current Master', vrrpv2: 'Send VRRPv2 advertisements as well', 'match-address': 'Match the advertised addresses',
  md5: 'Use MD5 authentication', text: 'Plain text authentication', 'key-string': 'Set key string', msec: 'Specify in milliseconds', route: 'Establish static routes', sla: 'IP Service Level Agreement', 'icmp-echo': 'ICMP Echo Operation', frequency: 'Frequency of an operation', schedule: 'IP SLAs Entry Scheduling', permit: 'Specify packets to forward', deny: 'Specify packets to reject', remark: 'Access list entry comment', any: 'Any source host', host: 'A single source host', eq: 'Match only packets on a given port number', match: 'Match values from routing table', description: 'Interface specific description', 'line-protocol': 'Track interface line-protocol', reachability: 'Reachability',
  'standby>ip': 'Enable HSRP and set the virtual IP address', 'show>ip': 'IP information', 'show>ntp': 'Network time protocol', 'show>standby': 'HSRP information', 'show>vrrp': 'VRRP information', 'ntp>disable': 'Disable NTP', 'clear>ip': 'IP', 'debug>ip': 'IP information', 'ntp>source': 'Configure interface for source address', switchport: 'Set switching mode characteristics', 'vrrp>shutdown': 'Disable VRRP Configuration',
  'running-config': 'Current operating configuration', 'startup-config': 'Contents of startup configuration', parent: 'Show PTP parent properties', port: 'Show PTP port properties', domain: 'PTP domain', priority1: 'Set clock priority1', priority2: 'Set clock priority2', mode: 'Set the PTP clock mode', boundary: 'PTP boundary clock', do: 'To run exec commands in config mode', no: 'Negate a command or set its defaults' };
function options(S, line) {
  const ends = /\s$/.test(line) || line === ''; let t = tokenize(line), l = list(S.mode); const o = new Map();
  if (isCfg(S.mode) && t[0] && /^do$/i.test(t[0]) && (t.length > 1 || ends)) { t = t.slice(1); l = list('priv'); } if (t[0] && /^no$/i.test(t[0]) && (t.length > 1 || ends)) t = t.slice(1);
  const pre = ends ? t : t.slice(0, -1), part = ends ? '' : (t[t.length - 1] || '').toLowerCase(); let st = l.map(c => ({ c, i: 0, sk: 0 }));
  for (let k = 0; k < pre.length; k++) { const nx = []; let ex = false; for (const s of st) { if (s.sk) { nx.push({ c: s.c, i: s.i, sk: 0 }); continue; } const e = s.c.els[s.i]; const r = e && test(e, pre[k], pre[k + 1]); if (!r) continue; if (r.ex) ex = true; nx.push({ c: s.c, i: r.line ? s.i : s.i + 1, sk: r.two ? 1 : 0, ex: r.ex }); } st = ex ? nx.filter(s => s.ex) : nx; }
  for (const s of st) { const e = s.c.els[s.i]; if (!e) { if (!part && !s.c.noOnly) o.set('<cr>', ''); continue; } if (e.t === 'kw') { if (e.w.startsWith(part)) o.set(e.w, DESC[(pre[0] ? s.c.els[0].w + '>' : '') + e.w] || DESC[e.w] || ''); } else if (e.t === 'alt') e.o.forEach(w => { if (w.startsWith(part)) o.set(w, DESC[w] || ''); }); else if (!part) { if (e.t === 'IF') ['GigabitEthernet', ...(DV(S).kind === 'sw' ? ['TenGigabitEthernet', 'Vlan'] : []), 'Loopback'].forEach(w => o.set(w, w + (w === 'Vlan' ? ' interface' : ' IEEE 802.3'.slice(0, w === 'Loopback' ? 0 : 11) || ' interface'))); else o.set(e.h, e.t === 'IP' ? 'IP address' : e.t === 'num' ? 'Value' : ''); } }
  if (!pre.length && isCfg(S.mode)) for (const w of ['do', 'no']) if (w.startsWith(part)) o.set(w, DESC[w]); return o;
}
function iosHelp(S, line) { const o = options(S, line); if (!o.size) return '% Unrecognized command'; const k = [...o.keys()].sort((a, b) => (a === '<cr>') - (b === '<cr>') || a.localeCompare(b)), w = Math.max(...k.map(x => x.length)) + 2; return (/\s$/.test(line) || line === '') ? k.map(x => '  ' + x.padEnd(w) + (o.get(x) || '')).join('\n') : k.join('  '); }
function iosComplete(S, line) {
  if (/\s$/.test(line) || !line.trim()) return null; const t = tokenize(line), last = t[t.length - 1], head = line.slice(0, line.length - last.length), o = [...options(S, line).keys()].filter(k => !/^[<A-Z]/.test(k));
  if (o.length === 1) return head + o[0] + ' '; const n = normIf(last); if (n && /\d/.test(last) && DV(S).ifs[n]) return head + longIf(n) + ' ';
  if (o.length > 1) { const c = o.reduce((a, x) => { let k = 0; while (k < a.length && a[k] === x[k]) k++; return a.slice(0, k); }); if (c.length > last.length) return head + c; } return null;
}

// ================================================================ postes et serveurs : quelques outils Debian
const HCMD = ['ping', 'curl', 'traceroute', 'ip', 'nc', 'date', 'clear', 'help', 'hostname'];
const hostSession = (L, n) => { L.R[n] = L.R[n] || { out: [] }; return { L, rn: n, kind: 'sh', noHelpKey: true, mode: 'exec' }; };
const WHY = { 'gw-noarp': 'Destination Host Unreachable', noarp: 'Destination Host Unreachable' };
function hostExec(S, line) {
  const L = S.L, h = L.D[S.rn], t = tokenize(line.replace(/^\s*sudo\s+/, '')); if (!t.length) return { out: '' }; const c = t[0], me = n2ip(h.ip), ipOf = s => ip2n(String(s || '').replace(/^https?:\/\//, '').replace(/[:/].*$/, '').replace(/^.*@/, ''));
  if (c === 'clear') return { clear: true }; if (c === 'hostname') return { out: S.rn }; if (c === 'help') return { out: 'Outils disponibles : ping [-c n] ADRESSE, curl [-I] http://ADRESSE[:PORT]/, nc -zv ADRESSE PORT,\ntraceroute ADRESSE, ip address, ip route, ip neigh, date' };
  if (c === 'date') return { out: X.fmtClock({ clk: { tz: 'CET', h: 1, m: 0, sum: null } }, X.devMs(L, { clk: { off: 0 } })).replace(/^(\S+)\.\d+ (\S+) (\S+) (\S+) (\S+) (\S+)$/, '$3 $5 $4 $1 $2 $6') };
  if (c === 'ip') {
    const w = t[1] || ''; if (/^a/.test(w)) return { out: `2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 state UP\n    link/ether ${h.mac} brd ff:ff:ff:ff:ff:ff\n    inet ${me}/${X.lenOf(h.mask)} scope global eth0` };
    if (/^r/.test(w)) return { out: (h.gw != null ? `default via ${n2ip(h.gw)} dev eth0\n` : '') + `${n2ip(netOf(h.ip, h.mask))}/${X.lenOf(h.mask)} dev eth0 proto kernel scope link src ${me}` };
    if (/^n/.test(w)) { const o = h.gw != null ? X.owners(L, X.segOf(L, S.rn, 'eth0'), h.gw) : []; X.ev(L, 'neigh', { d: S.rn }); return { out: h.gw == null ? '' : o.length ? `${n2ip(h.gw)} dev eth0 lladdr ${o[0].mac.replace(/\./g, '').match(/../g).join(':').toLowerCase()} REACHABLE` : `${n2ip(h.gw)} dev eth0  FAILED` }; }
    return { out: 'Usage: ip { address | route | neigh }' };
  }
  if (c === 'ping') {
    const k = t.indexOf('-c'), n = k > 0 ? Math.min(20, +t[k + 1] || 4) : 4, ip = ip2n(t[t.length - 1]); if (ip == null) return { out: t.length < 2 ? 'ping: usage error: Destination address required' : `ping: ${t[t.length - 1]}: Name or service not known` };
    const r = X.flow(L, S.rn, ip), a = n2ip(ip); X.ev(L, 'ping', { d: S.rn, dst: a, ok: r.ok }); const o = [`PING ${a} (${a}) 56(84) bytes of data.`];
    if (r.ok) for (let i = 1; i <= n; i++) o.push(`64 bytes from ${a}: icmp_seq=${i} ttl=${64 - (r.hops.length || 1) + 1} time=${(0.4 + r.hops.length * 0.7 + (X.hash(a + i) % 30) / 100).toFixed(2)} ms`); else if (WHY[r.why] && r.way === 'aller') for (let i = 1; i <= n; i++) o.push(`From ${me} icmp_seq=${i} ${WHY[r.why]}`);
    return { out: o.concat('', `--- ${a} ping statistics ---`, `${n} packets transmitted, ${r.ok ? n : 0} received, ${r.ok ? 0 : 100}% packet loss, time ${(n - 1) * 1001}ms`).join('\n') };
  }
  if (c === 'traceroute') { const ip = ip2n(t[t.length - 1]); if (ip == null) return { out: 'Usage: traceroute ADRESSE' }; const r = X.flow(L, S.rn, ip), H = (r.hops || []); return { out: [`traceroute to ${n2ip(ip)} (${n2ip(ip)}), 30 hops max, 60 byte packets`].concat(H.map((x, k) => ` ${k + 1}  ${n2ip(x.ip)}  ${(0.4 + k * 0.8).toFixed(3)} ms`), r.ok ? [] : [` ${H.length + 1}  * * *`, ` ${H.length + 2}  * * *`]).join('\n') }; }
  if (c === 'curl' || c === 'nc') {
    const url = t.slice(1).find(x => /^(https?:\/\/)?\d+\.\d+\.\d+\.\d+/.test(x)), ip = ipOf(url); if (ip == null) return { out: c === 'curl' ? 'curl: (6) Could not resolve host' : 'usage: nc -zv ADRESSE PORT' }; const m = String(url).match(/:(\d+)(\/|$)/), port = c === 'nc' ? +t[t.length - 1] : m ? +m[1] : /^https/.test(url) ? 443 : 80, a = n2ip(ip);
    if (!(port > 0 && port < 65536)) return { out: 'nc: port number invalid: ' + t[t.length - 1] }; const r = X.flow(L, S.rn, ip, { pr: 'tcp', dp: port }); X.ev(L, 'tcp', { d: S.rn, dst: a, port, ok: r.ok, at: r.at });
    if (c === 'nc') return { out: r.ok ? `Connection to ${a} ${port} port [tcp/*] succeeded!` : r.why === 'closed' ? `nc: connect to ${a} port ${port} (tcp) failed: Connection refused` : `nc: connect to ${a} port ${port} (tcp) failed: Connection timed out` };
    if (!r.ok) return { out: r.why === 'closed' ? `curl: (7) Failed to connect to ${a} port ${port} after 2 ms: Could not connect to server` : `curl: (28) Failed to connect to ${a} port ${port} after 134921 ms: Could not connect to server` };
    const H = `HTTP/1.1 200 OK\nServer: nginx\nX-Served-By: ${r.at}\nX-Client-IP: ${n2ip(r.saw.s)}`; return { out: t.includes('-I') ? H : `<h1>${r.at === 'web01' ? 'Billetterie Aurora' : r.at}</h1>\n<p>Client vu : ${n2ip(r.saw.s)}</p>` };
  }
  return { out: `-bash: ${c}: command not found` };
}

// ================================================================ adaptateur commun aux deux types de terminaux
const session = (L, n) => X.isDev(L.D[n]) ? iosSession(L, n) : hostSession(L, n);
const prompt = S => S.kind === 'ios' ? iosPrompt(S) : `quentin@${S.rn}:~$ `;
const exec = (S, l) => S.kind === 'ios' ? iosExec(S, l) : hostExec(S, String(l || ''));
function complete(S, l) { if (S.kind === 'ios') return iosComplete(S, l); const t = tokenize(l); if (t.length !== 1 || /\s$/.test(l)) return null; const o = HCMD.filter(x => x.startsWith(t[0])); return o.length === 1 ? o[0] + ' ' : null; }
const help = (S, l) => S.kind === 'ios' ? iosHelp(S, l) : '';
function classify(t) {
  if (/^[*.]?\w{3} \d+ [\d:.]+(?: \w+)?: %(HSRP-4|IP-4-DUPADDR|NAT-6-ADDR|LINK-3)/.test(t)) return 'err'; if (/^[*.]?\w{3} \d+ [\d:.]+(?: \w+)?: %/.test(t)) return 'log'; if (/^[*.]?\w{3} \d+ [\d:.]+(?: \w+)?: (HSRP|VRRP|NAT)/.test(t)) return 'dbg';
  if (/^\.?!+$|^Success rate is (100|80) percent|succeeded!$|^HTTP\/1\.1 200|, 0% packet loss/.test(t)) return 'okk'; if (/^(\.+|(U\.)+U?)$|^Success rate is 0 percent|100% packet loss|^curl: \(|failed:|Unreachable$/.test(t)) return 'err'; return null;
}

// ================================================================ onglets et topologie
const roles = (L, n) => L.c.fh.filter(m => m.d === n && m.up);
function sub(L, n) {
  const d = L.D[n], v = L.spec.view || ''; if (!d) return ''; if (d.kind === 'host') { if (d.ntp && v === 'ntp') return 'strate ' + d.ntp.st; if (L.c.ptp[n] && v === 'ptp') return L.c.ptp[n].gm.n === n ? 'grandmaster' : 'domaine ' + L.c.ptp[n].me.dom; return n2ip(d.ip); }
  const o = []; if (/ntp|all/.test(v)) { const x = L.c.ntp[n]; o.push(x && x.sync ? 'strate ' + x.st : 'non synchronisé'); } if (/fhrp|all/.test(v)) { const r = roles(L, n); o.push(r.length ? r.slice(0, 3).map(m => `${m.g} ${m.state}`).join(' · ') : 'sans FHRP'); }
  if (v === 'nat') o.push(d.nat.tr.length + d.nat.st.length + ' traductions'); if (v === 'ptp') { const p = L.c.ptp[n]; o.push(p ? `GM ${p.gm.n}` : 'PTP inactif'); } return o.join(' · ');
}
function tabInfo(L, n) {
  const d = L.D[n], v = L.spec.view || ''; if (!X.isDev(d)) return { ok: true, label: n2ip(d.ip) }; let ok = true; if (/ntp|all/.test(v)) ok = ok && !!(L.c.ntp[n] || {}).sync; if (/fhrp|all/.test(v)) ok = ok && roles(L, n).length > 0; if (v === 'ptp') ok = !!L.c.ptp[n]; if (v === 'nat') ok = d.nat.tr.length + d.nat.st.length > 0; return { ok, label: sub(L, n) };
}
const legend = '<span class="full">lien actif</span><span class="down">interface coupée</span><span class="stuck">deux actifs pour la même adresse</span>';
const swIcon = (x, y, c) => `<g class="evs-swi ${c || ''}"><rect x="${x - 30}" y="${y - 14}" width="60" height="28" rx="6"/><path d="M${x - 18},${y - 4}h30l-5,-4M${x + 18},${y + 5}h-30l5,4"/></g>`;
const hostIcon = (x, y, c) => `<g class="evs-hst ${c || ''}"><rect x="${x - 17}" y="${y - 13}" width="34" height="23" rx="3"/><path d="M${x - 8},${y + 15}h16M${x},${y + 10}v5"/></g>`;
const cloudIcon = (x, y) => `<path class="evs-cld" d="M${x - 30},${y + 14}a14,14 0 0 1 2,-27a19,19 0 0 1 35,-5a15,15 0 0 1 22,14a10,10 0 0 1 -2,18z"/>`;
function drawTopo(svg, lab, L, sel, RT, esc) {
  RT = RT || G.ROUTER_SVG; esc = esc || esc0; const VB = '0 0 760 340'; if (svg.getAttribute && svg.getAttribute('viewBox') !== VB) svg.setAttribute('viewBox', VB);
  const P = lab.pos || {}; let s = '', lb = ''; const shortIf = n => n === 'eth0' ? '' : n;
  const tag = (x, y, t, c) => { const w = t.length * 6.7 / 2 + 4; lb += `<rect x="${(x - w).toFixed(1)}" y="${(y - 10).toFixed(1)}" width="${(2 * w).toFixed(1)}" height="14" rx="3" class="evs-tbg"/><text x="${x.toFixed(1)}" y="${y.toFixed(1)}" class="tif ${c || ''}">${esc(t)}</text>`; };
  // étiquette d'interface : plus loin de l'équipement quand le lien descend, pour ne pas passer sous son nom
  const away = (dy, l, f = 0.62) => dy > 12 ? Math.min(l * f, 112) : Math.min(l / 2 - 4, 62);
  const dead = L.cloud ? L.cloud.dead : [];
  for (const g of L.segs) {
    const E = g.ends.filter(e => P[e.d]); const dual = L.c.fh.some(m => m.seg === g.id && (m.state === 'Active' || m.state === 'Master') && L.c.fh.some(o => o !== m && o.seg === g.id && o.vip === m.vip && (o.state === 'Active' || o.state === 'Master')));
    const st = e => X.isDev(L.D[e.d]) && !L.c.up[e.d + '|' + e.i] ? 'down' : dual && X.isDev(L.D[e.d]) ? 'stuck' : dead.includes(g.id) && e.d === 'internet' ? 'ext' : 'full';
    if (g.kind === 'p2p' && E.length === 2) {
      const [a, b] = E, [x1, y1] = P[a.d], [x2, y2] = P[b.d], c = [st(a), st(b)].includes('down') ? 'down' : [st(a), st(b)].includes('ext') ? 'ext' : 'full', l = Math.hypot(x2 - x1, y2 - y1) || 1; s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="lk ${c}"/>`;
      [[a, x1, y1, 1], [b, x2, y2, -1]].forEach(([e, x, y, k]) => { const t = shortIf(e.i); if (!t || e.d === 'internet') return; const dd = away((y2 - y1) * k, l, 0.45), ptpS = lab.view === 'ptp' && L.c.ptp[e.d] ? ' ' + (L.c.ptp[e.d].ports[e.i] || '') : ''; tag(x + (x2 - x1) / l * dd * k, y + (y2 - y1) / l * dd * k + 4, t + ptpS); });
    } else if (P[g.id]) {
      const [sx, sy] = P[g.id]; for (const e of E) { const [x, y] = P[e.d]; s += `<line x1="${sx}" y1="${sy}" x2="${x}" y2="${y}" class="lk ${st(e)}"/>`; const t = shortIf(e.i); if (t && e.d !== 'internet') { const l = Math.hypot(sx - x, sy - y) || 1, dd = away(sy - y, l); tag(x + (sx - x) / l * dd, y + (sy - y) / l * dd + 4, t); } }
      const w = Math.max(66, (lab.seg && lab.seg[g.id] || g.id).length * 7 + 18); lb += `<g class="evs-seg"><rect x="${sx - w / 2}" y="${sy - 12}" width="${w}" height="24" rx="8"/><text x="${sx}" y="${sy + 4}">${esc(lab.seg && lab.seg[g.id] || g.id)}</text></g>`;
    }
  }
  s += lb;
  for (const [n, [x, y]] of Object.entries(P)) {
    const d = L.D[n]; if (!d && n !== 'internet') continue; const term = !!(lab.routers || {})[n], small = !d || d.kind === 'host', act = d && roles(L, n).some(m => m.state === 'Active' || m.state === 'Master'), gm = d && L.c.ptp[n] && L.c.ptp[n].gm.n === n, lead = (act && /fhrp|all/.test(lab.view || '')) || (gm && lab.view === 'ptp');
    const ic = n === 'internet' ? cloudIcon(x, y) : d.kind === 'rt' ? RT(x, y, 22, lead ? 'abr' : '') : d.kind === 'sw' ? swIcon(x, y, lead ? 'root' : '') : hostIcon(x, y, lead ? 'root' : ''), t2 = n === 'internet' ? (dead.length ? 'panne opérateur' : '') : sub(L, n), nm = n === 'internet' ? 'Internet' : n, w = Math.max(nm.length * 8.4, t2.length * 6.8) / 2 + 4;
    s += `<g class="tnode ${sel === n ? 'sel' : ''} ${term ? '' : 'evs-passive'}" ${term ? `data-r="${n}" tabindex="0" role="button" aria-label="Terminal de ${n}, ${esc(t2)}"` : ''}><circle cx="${x}" cy="${y + 6}" r="${small ? 26 : 36}" fill="transparent"/><rect x="${x - w}" y="${y + (small ? 18 : 22)}" width="${2 * w}" height="${t2 ? 30 : 16}" rx="4" class="evs-tbg"/>${ic}<text x="${x}" y="${y + (small ? 30 : 35)}" class="tnm ${small ? 'sm' : ''}">${esc(nm)}</text><text x="${x}" y="${y + (small ? 43 : 48)}" class="trid">${esc(t2)}</text></g>`;
  }
  svg.innerHTML = s;
}
Object.assign(X, { iosSession, iosExec });
G.ENGINE = { createLab: X.createLab, snapshot: X.snapshot, restore: X.restore, tick: X.tick, api: X.api, session, prompt, exec, complete, help, classify, tabInfo, legend, drawTopo };
X.E = G.ENGINE;
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

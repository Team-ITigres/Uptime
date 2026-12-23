/* Uptime — cours ENCDESIGN : interpréteur IOS XE 17.12 des châssis d'Aurora, poste d'administration, topologie SVG et
   window.ENGINE. Les commandes sont décrites par des motifs (« standby <0-255:g> priority <0-255:p> ») : abréviations,
   ambiguïtés, marqueur « ^ », commandes incomplètes, aide « ? » et complétion en découlent toutes. Un onglet est un
   châssis physique ; deux châssis en StackWise Virtual pilotent le même équipement logique. */
(function (G) {
'use strict';
const X = G.EDS;
if (!X) throw new Error('ENCDESIGN : sim.js doit être chargé avant engine.js');
const { ip2n, n2ip, isMask, netOf, same, normIf, longIf, isPhy, show } = X;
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
const PM = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#', ifr: '(config-if-range)#', vlan: '(config-vlan)#', red: '(config-red)#', sv: '(config-stackwise-virtual)#', rtr: '(config-router)#', trk: '(config-track)#' };
const isCfg = m => m !== 'exec' && m !== 'priv';
const DV = S => S.L.D[S.L.CH[S.rn].dev], MB = S => S.L.CH[S.rn].n;
const INC = '% Incomplete command.\n', INV = { inv: 1 };
function iosSession(L, rn) { L.R[rn] = L.R[rn] || { out: [] }; return { L, rn, kind: 'ios', mode: 'exec', ifs: [], x: null, pending: null }; }
// console d'un châssis de paire StackWise Virtual : actif, secours ou mode de récupération
const place = S => { const d = DV(S); if (d.fam !== 'svl' || !d.svRun || Object.keys(d.mem).length < 2) return 'act'; if (d.split) return d.split.recov ? (MB(S) === d.split.old ? 'rec' : 'act') : 'act'; return MB(S) === d.act ? 'act' : 'sby'; };
const iosPrompt = S => { const p = place(S), h = DV(S).host; return p === 'sby' ? h + '-stby>' : p === 'rec' ? h + '(recovery-mode)#' : h + PM[S.mode]; };
const tokenize = s => s.trim().split(/\s+/).filter(Boolean);
function caret(S, line, pos) { const t = tokenize(line); let idx = 0, from = 0; for (let i = 0; i < t.length; i++) { const j = line.indexOf(t[i], from); if (i === pos) { idx = j; break; } from = j + t[i].length; idx = from + 1; } return ' '.repeat((S.pl || iosPrompt(S).length) + Math.max(0, idx)) + '^\n% Invalid input detected at \'^\' marker.'; }
function pipes(text, ps) {
  let l = text.split('\n');
  for (const p of ps) {
    const t = tokenize(p); if (!t.length) continue; const k = t[0].toLowerCase(); let re; try { re = new RegExp(t.slice(1).join(' ')); } catch (e) { re = /$^/; }
    if ('include'.startsWith(k)) l = l.filter(x => re.test(x)); else if ('exclude'.startsWith(k)) l = l.filter(x => !re.test(x)); else if ('begin'.startsWith(k)) { const i = l.findIndex(x => re.test(x)); l = i < 0 ? [] : l.slice(i); }
    else if ('section'.startsWith(k)) { const o = []; let on = false; for (const x of l) { if (!/^\s/.test(x)) on = re.test(x); if (on) o.push(x); } l = o; } else if ('count'.startsWith(k)) l = ['Number of lines which match regexp = ' + l.filter(x => re.test(x)).length];
  }
  return l.join('\n');
}

// ================================================================ configuration : interfaces
const chkIp = (ip, m) => !isMask(m) ? `Bad mask 0x${m.toString(16).toUpperCase()} for address ${n2ip(ip)}` : m !== 0xffffffff && m !== 0xfffffffe && (netOf(ip, m) === ip || ((ip | m) >>> 0) === 0xffffffff) ? `Bad mask /${X.lenOf(m)} for address ${n2ip(ip)}` : null;
const each = f => (S, a, neg) => { const d = DV(S), o = []; for (const n of S.ifs) { const i = d.ifs[n]; if (!i) continue; const r = f(i, a, neg, S, n, d); if (r === INV) return INV; if (r) o.push(r); } return [...new Set(o)].join('\n'); };
function doInterface(S, a, neg) {
  const d = DV(S), n = a.i; if (neg) { if (!/^(Vl|Lo|Po)/.test(n)) return INV; if (n.startsWith('Po')) for (const i of Object.values(d.ifs)) if (i.cg && 'Po' + i.cg.id === n) { i.cg = null; i.shut = true; } delete d.ifs[n]; return ''; }
  if (!d.ifs[n]) { if ((n.startsWith('Vl') && d.fam !== 'rt') || n.startsWith('Lo')) d.ifs[n] = X.mkIf(); else if (n.startsWith('Po') && +n.slice(2) <= 128) d.ifs[n] = X.mkIf({ sw: d.fam !== 'rt' }); else return INV; } S.mode = 'if'; S.ifs = [n]; return '';
}
function doRange(S, a) {
  const d = DV(S), o = []; let base = null; for (const raw of a.l.split(',')) {
    const s = raw.trim().replace(/\s*-\s*/g, '-').replace(/\s+/g, ''), m = s.match(/^([a-z-]*?)(\d+(?:\/\d+)*?)(?:-(\d+))?$/i); if (!m) return INV; const pre = m[1] || base; if (!pre) return INV; base = pre; const f = normIf(pre + m[2]); if (!f) return INV; const k = +f.match(/\d+$/)[0], stem = f.replace(/\d+$/, ''), z = m[3] != null ? +m[3] : k; if (z < k) return INV;
    for (let q = k; q <= z; q++) { if (!d.ifs[stem + q]) return INV; o.push(stem + q); }
  } S.mode = 'ifr'; S.ifs = o; return '';
}
const members = (d, n) => Object.entries(d.ifs).filter(([, i]) => i.cg && 'Po' + i.cg.id === n);
// un réglage de couche 2 posé sur l'agrégat descend sur ses membres
const L2 = f => each((i, a, neg, S, n, d) => { if (d.fam === 'rt' || !(isPhy(n) || n.startsWith('Po')) || i.svl || i.dad) return INV; if (!i.sw) return `Command rejected: ${n} not a switching port.`; f(i, a, neg, d); for (const [, m] of members(d, n)) f(m, a, neg, d); return ''; });
const switchport = each((i, a, neg, S, n, d) => { if (d.fam === 'rt' || !(isPhy(n) || n.startsWith('Po'))) return INV; const set = x => { x.sw = !neg; if (!neg) { x.ip = x.mask = null; x.osp = null; } }; set(i); members(d, n).forEach(([, m]) => set(m)); return ''; });
const newVlan = (d, v) => { if (!d.vlans[v]) { d.vlans[v] = 'VLAN' + String(v).padStart(4, '0'); return true; } return false; };
function vlist(s) { const o = []; for (const p of s.split(',')) { const m = p.match(/^(\d+)(?:-(\d+))?$/); if (!m) return null; const a = +m[1], b = m[2] ? +m[2] : a; if (a < 1 || b > 4094 || b < a) return null; for (let v = a; v <= b; v++) o.push(v); } return [...new Set(o)].sort((x, y) => x - y); }
function allowed(op) { return (S, a, neg) => { const l = a.v ? vlist(a.v) : null; if (a.v && !l) return INV; return L2((i, _, ng) => { if (ng || op === 'all') { i.allow = null; return; } if (op === 'none') i.allow = []; else if (op === 'add') { if (i.allow) i.allow = [...new Set(i.allow.concat(l))].sort((x, y) => x - y); } else if (op === 'remove') i.allow = (i.allow || Array.from({ length: 4094 }, (_, k) => k + 1)).filter(v => !l.includes(v)); else i.allow = l; })(S, a, neg); }; }
const shutIf = each((i, a, neg, S, n, d) => { i.shut = !neg; members(d, n).forEach(([, m]) => { m.shut = !neg; }); return ''; });
const ipAddr = each((i, a, neg, S, n, d) => {
  if (i.sw || i.svl || i.dad) return neg ? '' : INV; if (neg) { i.ip = i.mask = null; return ''; } const e = chkIp(a.ip, a.m); if (e) return e; for (const [k, o] of Object.entries(d.ifs)) if (k !== n && o.ip != null && same(o.ip, a.ip, o.mask & a.m)) return `% ${n2ip(netOf(a.ip, a.m))} overlaps with ${longIf(k)}`; i.ip = a.ip; i.mask = a.m; return '';
});
function channel(S, a, neg) {
  const d = DV(S), o = []; for (const n of S.ifs) { if (!isPhy(n)) return INV; const i = d.ifs[n]; if (neg) { i.cg = null; continue; } if (i.svl || i.dad) return `Command rejected: ${n} is part of StackWise Virtual`;
    const p = 'Po' + a.g; if (!d.ifs[p]) { d.ifs[p] = X.mkIf({ sw: i.sw, mode: i.mode, acc: i.acc, allow: X.clone(i.allow), native: i.native }); o.push(`Creating a port-channel interface Port-channel ${a.g}`, ''); } const q = d.ifs[p]; if (q.sw !== i.sw) return `Command rejected (Port-channel ${a.g}, ${n}): Either port is L2 and port-channel is L3, or vice-versa`;
    const fam = m => /active|passive/.test(m) ? 1 : m === 'on' ? 2 : 3; if (members(d, p).some(([k, x]) => !S.ifs.includes(k) && fam(x.cg.mode) !== fam(a.mode))) return `Command rejected (Channel protocol mismatch for interface ${n} in group ${a.g}): the interface can not be added to the channel group`; i.cg = { id: a.g, mode: a.mode }; Object.assign(i, { mode: q.mode, acc: q.acc, allow: X.clone(q.allow), native: q.native }); } return o.join('\n').trimEnd();
}
// ---------------------------------------------------------------- HSRP et objets suivis
const HS = f => each((i, a, neg, S, n, d) => { if (i.sw) return INV; if (a.g > 255 && i.hsv !== 2) return '% Group number out of range for HSRP version 1 (0-255)'; if (neg && !i.hs[a.g]) return ''; const h = i.hs[a.g] ||= { g: a.g, ip: null, prio: 100, pre: false, dly: 0, trk: [] }; return f(h, a, neg, i) || ''; });
const hsIp = HS((h, a, neg, i) => { if (neg) { delete i.hs[h.g]; return ''; } if (a.ip === i.ip) return '% Address cannot equal interface IP address'; h.ip = a.ip; return i.ip != null && !same(a.ip, i.ip, i.mask) ? '% Warning: address is not within a subnet on this interface' : ''; });
const hsTrk = HS((h, a, neg) => { h.trk = h.trk.filter(t => t.o !== a.o); if (!neg) h.trk.push({ o: a.o, dec: a.dec || 10 }); });
// ---------------------------------------------------------------- StackWise Virtual
const svFam = S => DV(S).fam === 'svl';
function swVirtual(S, a, neg) { const d = DV(S); if (d.fam !== 'svl') return INV; if (neg) { d.sv.on = false; return 'Please reboot the switch for Stackwise Virtual configuration to take effect'; } const f = !d.sv.on; d.sv.on = true; S.mode = 'sv'; return f ? 'Please reboot the switch for Stackwise Virtual configuration to take effect\nUpon reboot, the config will be part of running config but not part of start up config.' : ''; }
const swLink = each((i, a, neg, S, n, d) => { if (d.fam !== 'svl' || !isPhy(n)) return INV; if (!d.sv.on) return '% Stackwise Virtual is not enabled'; if (i.dad && !neg) return `% ${longIf(n)} is configured for dual-active-detection`; if (neg) { i.svl = null; return ''; } if (i.cg) return `% ${longIf(n)} is a member of a port-channel`; Object.assign(i, X.mkIf({ sw: true, svl: a.k, desc: i.desc })); i.pend = !!(!S.L.boot && d.svRun && Object.keys(d.mem).length > 1); return `WARNING: All the extraneous configurations will be removed for ${longIf(n)} on reboot\nINFO: Upon reboot, the config will be part of running config but not part of start up config.`; });
const swDad = each((i, a, neg, S, n, d) => { if (d.fam !== 'svl' || !isPhy(n)) return INV; if (!d.sv.on) return '% Stackwise Virtual is not enabled'; if (i.svl && !neg) return `% ${longIf(n)} is configured as Stackwise Virtual link`; if (neg) { i.dad = false; return ''; } if (i.cg) return `% ${longIf(n)} is a member of a port-channel`; Object.assign(i, X.mkIf({ sw: true, dad: true, desc: i.desc })); return `WARNING: All the extraneous configurations will be removed for ${longIf(n)}.\nINFO: Upon reboot, the config will be part of running config but not part of start up config.`; });
function swPrio(S, a) { const d = DV(S); if (!/svl|stk/.test(d.fam)) return INV; if (!d.mem[a.n]) return `% Switch ${a.n} does not exist in the stack`; d.prios[a.n] = a.p; d.mem[a.n].prio = a.p; d.sup = 1; return 'WARNING: Changing the switch priority may result in a configuration change for that switch. Do you want to continue?[y/n]? [yes]: '.replace(/ Do you.*$/, ''); }
const askPrio = (S, a) => { const d = DV(S); if (!/svl|stk/.test(d.fam)) return INV; if (!d.mem[a.n]) return `% Switch ${a.n} does not exist in the stack`; return { ask: 'WARNING: Changing the switch priority may result in a configuration change for that switch. Do you want to continue?[y/n]? [yes]: ', then: x => { if (/^n/i.test(x)) return ''; d.prios[a.n] = a.p; d.mem[a.n].prio = a.p; return ''; } }; };
const askRen = (S, a) => { const d = DV(S); if (d.fam !== 'svl' && d.fam !== 'stk') return INV; if (!d.mem[a.n]) return `% Switch ${a.n} does not exist in the stack`; if (d.fam === 'stk' || Object.keys(d.mem).length > 1) return '% (simulateur) renumérotation proposée seulement avant la mise en paire'; return { ask: 'WARNING: Changing the switch number may result in a configuration change for that switch. The interface configuration associated with the old switch number will remain as a provisioned configuration. New Switch Number will be effective after next reboot. Do you want to continue?[y/n]? [yes]: ', then: x => { if (/^n/i.test(x)) return ''; d.ren = a.to; return ''; } }; };
// ---------------------------------------------------------------- OSPF, routes, VLAN, spanning tree
const mkOspf = id => ({ id, rid: null, ref: null, nets: [], pdef: false, pas: [], act: [], nsf: null, helper: true, dflt: false, maxp: 4 });
function doRouter(S, a, neg) { const d = DV(S); if (neg) { d.ospf = null; return ''; } if (d.fam !== 'rt' && !d.routing) return '% IP routing not enabled'; if (d.ospf && d.ospf.id !== a.p) return '% (simulateur) un seul processus OSPF par équipement'; d.ospf ||= mkOspf(a.p); S.mode = 'rtr'; return ''; }
const O = f => (S, a, neg) => f(DV(S).ospf, a, neg, DV(S)) || '';
const oNet = O((o, a, neg) => { const ip = netOf(a.ip, ~a.w >>> 0); o.nets = o.nets.filter(n => !(n.ip === ip && n.wc === a.w)); if (!neg) o.nets.push({ ip, wc: a.w, area: a.a }); });
const oPas = O((o, a, neg) => { if (o.pdef) { o.act = o.act.filter(n => n !== a.i); if (neg) o.act.push(a.i); } else { o.pas = o.pas.filter(n => n !== a.i); if (!neg) o.pas.push(a.i); } });
const ifOspf = each((i, a, neg, S, n, d) => { if (i.sw) return INV; if (neg) { i.osp = null; return ''; } d.ospf ||= mkOspf(a.p); if (d.ospf.id !== a.p) return '% (simulateur) un seul processus OSPF par équipement'; i.osp = a.p; i.ospArea = a.a; return ''; });
function doStatic(S, a, neg) { const d = DV(S), p = netOf(a.p, a.m); if (!isMask(a.m) || p !== a.p) return '%Inconsistent address and mask'; const k = d.routes.length; d.routes = d.routes.filter(r => !(r.p === p && r.m === a.m && (a.nh == null || r.nh === a.nh))); if (neg) return k === d.routes.length ? '%No matching route to delete' : ''; if (a.nh == null) return INC; d.routes.push({ p, m: a.m, nh: a.nh, ad: a.ad || 1 }); return ''; }
function doVlan(S, a, neg) { const d = DV(S); if (d.fam === 'rt') return INV; const l = vlist(a.v); if (!l) return INV; for (const v of l) { if (neg) { if (v === 1) return 'Default VLAN 1 may not be deleted.'; delete d.vlans[v]; } else newVlan(d, v); } if (!neg) { S.mode = 'vlan'; S.x = l; } return ''; }
const PRI = '% Bridge Priority must be in increments of 4096.\n% Allowed values are:\n  0     4096  8192  12288 16384 20480 24576 28672\n  32768 36864 40960 45056 49152 53248 57344 61440';
function stpPrio(S, a, neg) { const d = DV(S); if (d.fam === 'rt') return INV; const l = vlist(a.v); if (!l) return INV; if (!neg && a.p % 4096) return PRI; for (const v of l) if (neg) delete d.stp.prio[v]; else d.stp.prio[v] = a.p; return ''; }
function stpRoot(S, a, neg) { const d = DV(S), L = S.L; if (d.fam === 'rt') return INV; const l = vlist(a.v); if (!l) return INV; for (const v of l) { if (neg) { delete d.stp.prio[v]; continue; } if (a.r === 'secondary') { d.stp.prio[v] = 28672; continue; } const t = L.c.stp[v] && L.c.stp[v].d[d.name], r = t && t.root !== d.name ? L.D[t.root].stp.prio[v] : null; d.stp.prio[v] = r == null || r > 24576 ? 24576 : Math.max(0, r - 4096); } return ''; }
const doTrack = (S, a, neg) => { const d = DV(S); if (neg) { delete d.trk[a.n]; return ''; } if (a.i) { if (!d.ifs[a.i]) return INV; d.trk[a.n] = { ifn: a.i }; } else if (!d.trk[a.n]) return INC; S.mode = 'trk'; return ''; };
const pwrMode = (S, a, neg) => { const d = DV(S); if (d.fam !== 'mod') return INV; const m = neg ? 'combined' : a.r || 'combined', old = d.pwr; d.pwr = m; if (X.pwr(d).cap < X.LOAD) { d.pwr = old; return '% Insufficient power for the requested redundancy mode'; } return ''; };

// ================================================================ commandes d'exécution
const seen = k => (S, extra) => X.ev(S.L, 'show', Object.assign({ d: DV(S).name, c: S.rn, w: k }, extra));
const SH = (k, f) => (S, a) => { const r = f(S.L, DV(S), a, S); if (r == null) return INV; seen(k)(S); return r; };
function doPing(S, a) {
  const L = S.L, d = DV(S); let src = null; if (a.i) { const z = d.ifs[a.i]; if (!z || z.ip == null || !X.ifUp(L, d.name, a.i)) return '% Invalid source interface - IP not enabled or interface is down'; src = z.ip; }
  const r = X.route(L, d.name, a.ip, 'ping'), n = a.r || 5; let ok = r.ok; if (ok && src == null) { const q = X.lookup(L, d.name, a.ip); src = q && q.nh[0].i && d.ifs[q.nh[0].i] ? d.ifs[q.nh[0].i].ip : null; } if (ok && src != null) { const h = Object.values(L.hosts).find(z => z.ip === a.ip); if (h) { const at = r.path[r.path.length - 1]; ok = X.route(L, at, src, 'pong').ok || at === d.name; } } X.ev(L, 'ping', { d: d.name, dst: n2ip(a.ip), ok }); const m = ok ? 1 + X.hash(n2ip(a.ip)) % 2 : 0;
  return ['Type escape sequence to abort.', `Sending ${n}, 100-byte ICMP Echos to ${n2ip(a.ip)}, timeout is 2 seconds:`, ...(a.i ? [`Packet sent with a source address of ${n2ip(src)} `] : []), (ok ? '!' : '.').repeat(n), `Success rate is ${ok ? 100 : 0} percent (${ok ? n : 0}/${n})${ok ? `, round-trip min/avg/max = ${m}/${m}/${m + 1} ms` : ''}`].join('\n');
}
function doTrace(S, a) { const L = S.L, d = DV(S), r = X.route(L, d.name, a.ip, 'ping'), o = ['Type escape sequence to abort.', `Tracing the route to ${n2ip(a.ip)}`, 'VRF info: (vrf in name/id, vrf out name/id)']; let k = 0; for (let j = 1; j < r.path.length; j++) { const p = r.path[j - 1], q = X.lookup(L, p, a.ip), h = q && (q.nh.find(z => z.d === r.path[j]) || q.nh[0]); o.push(`  ${++k} ${h && h.ip != null ? n2ip(h.ip) : n2ip(a.ip)} 1 msec 1 msec 1 msec`); } if (r.ok && Object.values(L.hosts).some(h => h.ip === a.ip)) o.push(`  ${++k} ${n2ip(a.ip)} 1 msec *  1 msec`); if (!r.ok) o.push(`  ${++k}  *  *  * `, `  ${++k}  *  *  * `); return o.join('\n'); }
function save(S, how) { const d = DV(S), go = () => { d.start = X.saveCfg(d); d.dirty = false; return 'Building configuration...\n[OK]'; }; return how ? { ask: 'Destination filename [startup-config]? ', then: go } : go(); }
const cfgOut = t => `Building configuration...\n\nCurrent configuration : ${t.length + 1180} bytes\n!\n${t}`;
const chain = (S, then) => { const d = DV(S); return d.dirty ? { ask: 'System configuration has been modified. Save? [yes/no]: ', then: x => { let o = ''; if (/^y/i.test(x)) { d.start = X.saveCfg(d); d.dirty = false; o = 'Building configuration...\n[OK]\n'; } else if (!/^n/i.test(x)) return { ask: '% Please answer \'yes\' or \'no\'.\nSystem configuration has been modified. Save? [yes/no]: ', then: () => '' }; const n = then(); return Object.assign({ pre: o }, n); } } : then(); };
const refuse = x => x && !/^y/i.test(x);
function force(S) {
  const L = S.L, d = DV(S); if (d.fam === 'rt') return INV; const s = X.standby(L, d), st = s == null ? 'DISABLED' : X.rf(L, d, s);
  if (d.split || s == null || !(st === 'STANDBY HOT' || st === 'STANDBY COLD')) return `${st === 'DISABLED' ? 'This is a simplex system (no redundant unit present).' : 'Standby is not in a terminal state.'} Switchover cannot be performed.`.replace(/^/, '% ');
  return chain(S, () => ({ ask: 'Proceed with switchover to standby RP? [confirm]', then: x => { if (refuse(x)) return ''; const r = X.swact(L, d, 'user forced'); S.mode = 'exec'; X.compute(L); if (!r) return '% Switchover aborted'; return `\n(simulateur) Bascule ${r.mode === 'sso' ? 'SSO' : 'RPR'} : l'ancien actif (${d.fam === 'mod' ? 'emplacement' : 'commutateur'} ${r.old}) redémarre, le ${d.act} est maintenant ACTIVE.\n(simulateur) Trafic routé : ${r.loss ? `coupure de ${r.loss === 12 ? 'quelques secondes à quelques dizaines de secondes (voisinages OSPF à refaire)' : 'plusieurs minutes (démarrage complet du secours)'}` : 'aucune adjacence perdue'}.\n\nPress RETURN to get started.`; } }));
}
function reload(S, a) {
  const L = S.L, d = DV(S); if (a.n != null && !d.mem[a.n]) return `% Switch ${a.n} does not exist in the stack`; return chain(S, () => ({ ask: 'Proceed with reload? [confirm]', then: x => { if (refuse(x)) return ''; const two = d.svRun && Object.keys(d.mem).length > 1; if (two && a.n == null) { for (const m of Object.values(d.mem)) { m.boot = L.t; m.hot = L.t + 18; } for (const i of Object.values(d.ifs)) i.pend = false; if (d.start) { const k = JSON.parse(d.start); for (const i of Object.values(k.ifs)) i.pend = false; for (const f of Object.keys(k)) d[f] = k[f]; } d.act = [1, 2].sort((x, y) => d.mem[y].prio - d.mem[x].prio || x - y)[0]; d.split = null; d.down = L.t + 9; d.sby = null; d.nsw = 0; d.reason = 'none'; d.hist = []; d.up0 = L.t; X.compute(L); } else if (two) { const c = d.mem[a.n].ch; X.reloadCh(L, c); } else X.reloadCh(L, S.rn); S.mode = 'exec'; X.ev(L, 'reload', { c: S.rn }); return '\nInitializing Hardware...\n\nSystem Bootstrap, Version 17.12.1r, RELEASE SOFTWARE (P)\nCopyright (c) 1994-2024 by cisco Systems, Inc.\n\n(simulateur) Redémarrage accéléré.\n\nPress RETURN to get started.'; } }));
}
const reloadPeer = S => { const L = S.L, d = DV(S), s = d.fam === 'rt' ? null : X.standby(L, d); if (s == null) return '% No peer to reload'; return chain(S, () => ({ ask: 'Reload peer [confirm]', then: x => { if (refuse(x)) return ''; const m = d.mem[s]; m.boot = L.t + 9; m.hot = L.t + 18; if (d.redRun !== d.red) d.redRun = d.red; X.compute(L); return 'Preparing to reload peer'; } })); };
function redMode(S, a) { const d = DV(S); if (d.fam === 'rt') return INV; if (d.red === a.m) return ''; d.red = a.m; const s = X.standby(S.L, d); if (s != null) { const m = d.mem[s]; m.boot = S.L.t + 9; m.hot = S.L.t + 18; } d.redRun = a.m; return `Changing to ${a.m} mode will reset the standby. Do you want to continue?[confirm]`.replace(/ Do you.*$/, ''); }
const askMode = (S, a) => { const d = DV(S); if (d.fam === 'rt') return INV; if (d.red === a.m) return ''; if (d.fam !== 'mod' && a.m === 'rpr') return '% rpr mode is not supported in this configuration'; if (S.L.boot) { d.red = d.redRun = a.m; return ''; } return { ask: `Changing to ${a.m} mode will reset the standby. Do you want to continue?[confirm]`, then: x => refuse(x) ? '' : (redMode(S, a), '') }; };
const cfgMsg = S => X.emit(S.L, DV(S).name, '%SYS-5-CONFIG_I: Configured from console by quentin on vty0 (10.10.99.21)');
const leave = S => { if (S.mode === 'exec' || S.mode === 'priv') { S.mode = 'exec'; return ''; } S.mode = S.mode === 'conf' ? 'priv' : 'conf'; if (S.mode === 'priv') cfgMsg(S); S.x = null; S.ifs = []; return ''; };

let CM = null;
function build() {
  const SHOW = [
    ...C('show redundancy', SH('red', show.red)), ...C('show redundancy states', SH('redst', show.redStates)), ...C('show redundancy switchover history', SH('hist', show.hist)), ...C('show module', SH('module', show.module)), ...C('show power', SH('power', show.power)), ...C('show version', SH('version', show.version)), ...C('show clock', SH('clock', L => '*' + X.fmtClock(X.nowMs(L)))),
    ...C('show switch', SH('switch', (L, d, a, S) => show.sw(L, d, false, MB(S)))), ...C('show switch detail', SH('switch', (L, d, a, S) => show.sw(L, d, true, MB(S)))), ...C('show stackwise-virtual', SH('sv', show.sv)), ...C('show stackwise-virtual link', SH('svlink', show.svLink)), ...C('show stackwise-virtual dual-active-detection', SH('dad', (L, d, a, S) => show.dad(L, d, MB(S)))),
    ...C('show etherchannel summary', SH('eth', show.eth)), ...C('show spanning-tree', SH('stp', (L, d) => d.fam === 'rt' ? null : show.stp(L, d))), ...C('show spanning-tree vlan <1-4094:v>', SH('stp', (L, d, a) => d.fam === 'rt' ? null : show.stp(L, d, a.v))), ...C('show spanning-tree root', SH('stproot', show.stpRoot)), ...C('show spanning-tree blockedports', SH('blocked', show.blocked)),
    ...C('show vlan [brief]', SH('vlan', (L, d) => d.fam === 'rt' ? null : show.vlan(L, d))), ...C('show interfaces trunk', SH('trunk', show.trunk)), ...C('show interfaces status', SH('ifst', show.ifStatus)), ...C('show interfaces description', SH('desc', show.desc)), ...C('show cdp neighbors', SH('cdp', show.cdp)),
    ...C('show standby', SH('standby', (L, d) => show.standby(L, d))), ...C('show standby brief', SH('standby', (L, d) => show.standby(L, d, true))), ...C('show track', SH('track', show.track)),
    ...C('show ip interface brief', SH('ipb', show.ipBrief)), ...C('show ip route', SH('route', (L, d) => show.route(L, d))), ...C('show ip route ospf', SH('route', (L, d) => show.route(L, d, 'O'))), ...C('show ip route IP:ip', SH('route', (L, d, a) => show.route(L, d, null, a.ip))), ...C('show ip cef IP:ip', SH('cef', (L, d, a) => show.cef(L, d, a.ip))),
    ...C('show ip ospf', SH('ospf', show.ospf)), ...C('show ip ospf nsf', SH('nsf', show.nsf)), ...C('show ip ospf neighbor', SH('nbr', show.nbr)), ...C('show ip ospf interface brief', SH('ospfif', show.ospfBr)), ...C('show interfaces IF:i', SH('iface', (L, d, a) => d.ifs[a.i] ? show.iface(L, d, a.i) : null)), ...C('show inventory', SH('inv', show.inv)), ...C('show ip protocols', SH('proto', show.proto)), ...C('show logging', SH('log', (L, d) => show.log(d))) ];
  const RUN = [...C('show running-config', SH('run', (L, d) => cfgOut(X.runCfg(d)))), ...C('show running-config interface IF:i', SH('run', (L, d, a) => d.ifs[a.i] ? cfgOut(X.runIf(d, a.i) + '\nend') : null)), ...C('show startup-config', SH('start', (L, d) => { const k = X.clone(d); Object.assign(k, JSON.parse(d.start)); return X.runCfg(k); }))];
  const COM = [...C('ping [ip] IP:ip [repeat <1-1000:r>] [source IF:i]', doPing), ...C('ping [ip] IP:ip source IF:i repeat <1-1000:r>', doPing), ...C('traceroute IP:ip', doTrace), ...C('exit', leave), ...C('logout', leave), ...C('terminal (length <0-512:n>|width <0-512:n>|monitor)', () => '')];
  const exec = [...SHOW, ...COM, ...C('enable', S => { S.mode = 'priv'; return ''; })];
  const priv = [...SHOW, ...RUN, ...COM, ...C('enable', () => ''), ...C('disable', S => { S.mode = 'exec'; return ''; }), ...C('configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }), ...C('write [memory]', S => save(S)), ...C('copy running-config startup-config', S => save(S, 1)), ...C('clear logging', S => ({ ask: 'Clear logging buffer [confirm]', then: () => { DV(S).log = []; return ''; } })),
    ...C('redundancy force-switchover', force), ...C('redundancy reload peer', reloadPeer), ...C('reload', reload), ...C('reload slot <1-8:n>', (S, a) => DV(S).fam === 'svl' || DV(S).fam === 'stk' ? reload(S, a) : INV), ...C('switch <1-16:n> priority <1-15:p>', askPrio), ...C('switch <1-16:n> renumber <1-16:to>', askRen)];
  const conf = [...C('hostname WORD:n', (S, a, n) => { DV(S).host = n ? 'Switch' : a.n; return ''; }), ...C('interface IF:i', doInterface), ...C('interface range LINE:l', doRange), ...C('end', S => { S.mode = 'priv'; S.ifs = []; cfgMsg(S); return ''; }), ...C('exit', leave),
    ...C('ip routing', (S, a, n) => { const d = DV(S); d.routing = !n; if (n && d.fam !== 'rt') d.ospf = null; return ''; }), ...C('ip route IP:p IP:m IP:nh [<1-255:ad>]', doStatic, { no: 4 }), ...C('router ospf <1-65535:p>', doRouter, { no: 3 }), ...C('vlan WORD:v', doVlan), ...C('track <1-1000:n> interface IF:i line-protocol', doTrack, { no: 2 }), ...C('track <1-1000:n>', doTrack),
    ...C('spanning-tree mode {rapid-pvst|pvst|mst:m}', (S, a, n) => { if (DV(S).fam === 'rt') return INV; DV(S).stp.mode = n ? 'rapid-pvst' : a.m; return ''; }), ...C('spanning-tree vlan WORD:v priority <0-61440:p>', stpPrio, { no: 4 }), ...C('spanning-tree vlan WORD:v root {primary|secondary:r}', stpRoot, { no: 4 }), ...C('spanning-tree extend system-id', () => ''),
    ...C('redundancy', S => { if (DV(S).fam === 'rt') return INV; S.mode = 'red'; return ''; }), ...C('stackwise-virtual', swVirtual), ...C('switch <1-16:n> priority <1-15:p>', (S, a) => { swPrio(S, a); return ''; }), ...C('power redundancy-mode (combined|redundant {n+1|n+n:r})', pwrMode, { no: 2 })];
  const NOP = () => '';
  const iff = [...C('description LINE:l', each((i, a, n) => { i.desc = n ? '' : a.l; }), { no: 1 }), ...C('shutdown', shutIf), ...C('switchport', switchport), ...C('switchport mode {access|trunk:m}', L2((i, a, n) => { i.mode = n ? 'access' : a.m; }), { no: 2 }), ...C('switchport access vlan <1-4094:v>', (S, a, n) => { const d = DV(S), mk = !n && d.fam !== 'rt' && newVlan(d, a.v), r = L2((i, b, ng) => { i.acc = ng ? 1 : b.v; })(S, a, n); return r || (mk ? `% Access VLAN does not exist. Creating vlan ${a.v}` : ''); }, { no: 3 }),
    ...C('switchport trunk native vlan <1-4094:v>', L2((i, a, n) => { i.native = n ? 1 : a.v; }), { no: 4 }), ...C('switchport trunk allowed vlan WORD:v', allowed('set'), { no: 4 }), ...C('switchport trunk allowed vlan add WORD:v', allowed('add')), ...C('switchport trunk allowed vlan remove WORD:v', allowed('remove')), ...C('switchport trunk allowed vlan all', allowed('all')), ...C('switchport trunk allowed vlan none', allowed('none')), ...C('switchport nonegotiate', NOP),
    ...C('spanning-tree portfast [trunk]', NOP), ...C('spanning-tree bpduguard {enable|disable:x}', NOP), ...C('spanning-tree guard {root|loop|none:x}', NOP), ...C('channel-group <1-128:g> mode {active|passive|on|desirable|auto:mode}', channel, { no: 1 }), ...C('ip address IP:ip IP:m', ipAddr, { no: 2 }), ...C('ip ospf <1-65535:p> area <0-4294967295:a>', ifOspf, { no: 3 }), ...C('ip ospf network {point-to-point|broadcast:t}', each((i, a, n) => { i.net = n || a.t === 'broadcast' ? null : a.t; }), { no: 3 }), ...C('ip ospf cost <1-65535:c>', each((i, a, n) => { i.ocost = n ? null : a.c; }), { no: 3 }),
    ...C('standby version <1-2:v>', each((i, a, n) => { i.hsv = n ? 1 : a.v; }), { no: 2 }), ...C('standby <0-4095:g> ip IP:ip', hsIp, { no: 3 }), ...C('standby <0-4095:g> priority <0-255:p>', HS((h, a, n) => { h.prio = n ? 100 : a.p; }), { no: 3 }), ...C('standby <0-4095:g> preempt [delay minimum <0-3600:d>]', HS((h, a, n) => { h.pre = !n; h.dly = n ? 0 : a.d || h.dly; }), { no: 3 }), ...C('standby <0-4095:g> track <1-1000:o> [decrement <1-255:dec>]', hsTrk, { no: 4 }),
    ...C('stackwise-virtual link <1-1:k>', swLink, { no: 2 }), ...C('stackwise-virtual dual-active-detection', swDad)];
  const rtr = [...C('router-id IP:ip', O((o, a, n) => { o.rid = n ? null : a.ip; }), { no: 1 }), ...C('auto-cost reference-bandwidth <1-4294967:b>', O((o, a, n) => { o.ref = n ? null : a.b; }), { no: 1 }), ...C('network IP:ip IP:w area <0-4294967295:a>', oNet), ...C('passive-interface default', O((o, a, n) => { o.pdef = !n; o.pas = []; o.act = []; })), ...C('passive-interface IF:i', oPas), ...C('nsf', O((o, a, n) => { o.nsf = n ? null : 'cisco'; })), ...C('nsf {cisco|ietf:k}', O((o, a, n) => { o.nsf = n ? null : a.k; }), { no: 1 }), ...C('nsf {cisco|ietf:k} helper disable', O((o, a, n) => { o.helper = n; })), ...C('default-information originate', O((o, a, n) => { o.dflt = !n; })), ...C('maximum-paths <1-32:m>', O((o, a, n) => { o.maxp = n ? 4 : a.m; }), { no: 1 }), ...C('timers throttle spf LINE:l', NOP)];
  return { exec, priv, conf, if: iff, ifr: iff, vlan: C('name WORD:n', (S, a, n) => { S.x.forEach(v => { DV(S).vlans[v] = n ? 'VLAN' + String(v).padStart(4, '0') : a.n; }); return ''; }, { no: 1 }), red: C('mode {sso|rpr:m}', askMode), sv: C('domain <1-255:d>', (S, a, n) => { DV(S).sv.dom = n ? 1 : a.d; return n ? '' : 'Please reboot the switch for Stackwise Virtual configuration to take effect\nUpon reboot, the config will be part of running config but not part of start up config.'; }, { no: 1 }), rtr, trk: C('delay {up|down:k} <0-180:s>', NOP) };
}
const list = m => (CM ||= build())[m] || [];

// ================================================================ exécution d'une ligne
const SPEND = 3; // chaque commande coûte trois secondes à l'horloge du réseau
const wrap = (S, o) => { if (o && typeof o === 'object' && o.ask) { S.pending = o.then; return { out: o.pre || '', ask: o.ask }; } return { out: o || '' }; };
const STBY = 'Standby console disabled';
function iosExec(S, line) {
  const L = S.L; line = String(line == null ? '' : line);
  if (S.pending) { const f = S.pending; S.pending = null; const r = wrap(S, f(line.trim())); if (!L.boot) X.compute(L); return r; }
  if (!L.boot) X.advance(L, SPEND); const pl = place(S); if (pl === 'sby') return { out: line.trim() ? `${STBY}\n(simulateur) Les deux châssis forment un seul équipement : travaille dans l'onglet de l'actif, ${DV(S).mem[DV(S).act].ch}.` : '' };
  const d0 = DV(S); if (!L.boot && L.t < d0.down) return { out: line.trim() ? '(simulateur) L\'équipement redémarre. Patiente quelques secondes, puis recommence.' : '' }; if (pl === 'rec') { if (S.mode === 'exec') S.mode = 'priv'; if (!/^\s*(sh|do sh|en|ex|end|reload)/i.test(line) && line.trim()) return { out: '(simulateur) Châssis en mode de récupération : ne modifie pas sa configuration. Rétablis d\'abord le lien StackWise Virtual.' }; }
  S.pl = iosPrompt(S).length; const cut = /^\s*(do\s+)?sh/i.test(line) ? line.split('|') : [line], [cmd, ...ps] = cut; let t = tokenize(cmd); if (!t.length || t[0][0] === '!') return { out: '' }; const mode = S.mode;
  if (isCfg(mode) && t[0].toLowerCase() === 'do' && t.length > 1) { const sv = [S.mode, S.ifs, S.x]; S.mode = 'priv'; const r = iosExec(S, line.replace(/^\s*do\s+/i, '')); if (S.mode === 'priv') [S.mode, S.ifs, S.x] = sv; if (r.out) r.out = r.out.replace(/^ *\^/m, m => ' '.repeat(iosPrompt(S).length - (DV(S).host.length + 1) + 3) + m); return r; }
  let neg = false, off = 0; if (t[0].toLowerCase() === 'no' && isCfg(mode)) { neg = true; t = t.slice(1); off = 1; if (!t.length) return { out: INC }; }
  let m = match(list(mode), t, neg); if (m.err && isCfg(mode) && mode !== 'conf') { const r = match(list('conf'), t, neg); if (!r.err) { if (!/^(exit|end)$/.test(r.c.els[0].w)) { S.mode = 'conf'; S.ifs = []; S.x = null; } m = r; } else if (m.err === 'inv' && (r.err !== 'inv' || (r.pos || 0) > (m.pos || 0))) m = r; }
  if (m.err === 'amb') return { out: `% Ambiguous command:  "${line.trim()}"` }; if (m.err === 'inc') return { out: INC }; if (m.err) return { out: caret(S, cmd, m.pos + off) };
  let o = m.c.f(S, m.a, neg); if (o === INV) return { out: caret(S, cmd, Math.min(t.length - 1, 1) + off) }; const w = m.c.els[0].w; if (!L.boot && isCfg(mode)) { if (!/^(exit|end)$/.test(w)) DV(S).dirty = true; X.compute(L); } if (o && o.ask) return wrap(S, o); if (ps.length && o) o = pipes(o, ps); return { out: o || '' };
}

// ================================================================ aide « ? » et complétion
const DESC = { show: 'Show running system information', configure: 'Enter configuration mode', terminal: 'Configure from the terminal', enable: 'Turn on privileged commands', disable: 'Turn off privileged commands', exit: 'Exit from the current mode', end: 'Exit from configure mode', ping: 'Send echo messages', traceroute: 'Trace route to destination', clear: 'Reset functions', write: 'Write running configuration to memory', copy: 'Copy from one file to another', logout: 'Exit from the EXEC', reload: 'Halt and perform a cold restart', slot: 'Slot number', switch: 'Set switch commands', priority: 'Priority', renumber: 'Renumber the switch number',
  redundancy: 'Enter redundancy mode', 'force-switchover': 'Force a switchover to the standby', peer: 'Peer unit', mode: 'Configure the mode', sso: 'Stateful Switchover', rpr: 'Route Processor Redundancy', states: 'RF states', switchover: 'Switchover', history: 'Switchover history', module: 'Module information', inventory: 'Show the physical inventory', protocols: 'IP routing protocol process parameters and statistics', power: 'Power information', 'redundancy-mode': 'Redundancy mode', combined: 'Combined mode', redundant: 'Redundant mode',
  'stackwise-virtual': 'StackWise Virtual configuration', link: 'StackWise Virtual link', 'dual-active-detection': 'Dual-active-detection link', domain: 'StackWise Virtual domain', detail: 'Detailed information', etherchannel: 'EtherChannel information', summary: 'One-line summary per channel-group', 'spanning-tree': 'Spanning Tree Subsystem', root: 'Status and configuration of the root bridge', blockedports: 'Show blocked ports', vlan: 'VLAN commands', brief: 'Brief summary', interfaces: 'Interface status and configuration', trunk: 'Trunk information', status: 'Show interface line status', description: 'Interface specific description', cdp: 'CDP information', neighbors: 'CDP neighbor entries',
  standby: 'HSRP interface configuration commands', track: 'Object tracking', preempt: 'Overthrow lower priority Active routers', decrement: 'Priority decrement', delay: 'Wait before preempting', minimum: 'Delay at least this long', ip: 'IP information', route: 'IP routing table', cef: 'Cisco Express Forwarding', ospf: 'OSPF information', nsf: 'Non-stop forwarding', neighbor: 'Neighbor list', interface: 'Select an interface to configure', range: 'Interface range command', router: 'Enable a routing process', routing: 'Enable IP routing', hostname: 'Set system\'s network name', network: 'Enable routing on an IP network', area: 'Set the OSPF area ID', 'router-id': 'router-id for this OSPF process', 'passive-interface': 'Suppress routing updates on an interface', 'auto-cost': 'Calculate OSPF interface cost according to bandwidth', 'maximum-paths': 'Forward packets over multiple paths', 'default-information': 'Control distribution of default information',
  switchport: 'Set switching mode characteristics', access: 'Set access mode characteristics of the interface', allowed: 'Set allowed VLAN characteristics', native: 'Set trunking native characteristics', 'channel-group': 'Etherchannel/port bundling configuration', address: 'Set the IP address of an interface', shutdown: 'Shutdown the selected interface', cost: 'Interface cost', active: 'Enable LACP unconditionally', passive: 'Enable LACP only if a LACP device is detected', on: 'Enable Etherchannel only', desirable: 'Enable PAgP unconditionally', auto: 'Enable PAgP only if a PAgP device is detected', primary: 'Configure this switch as primary root', secondary: 'Configure switch as secondary root', name: 'Ascii name of the VLAN', ietf: 'IETF Non-Stop Forwarding', cisco: 'Cisco Non-Stop Forwarding', 'running-config': 'Current operating configuration', 'startup-config': 'Contents of startup configuration', version: 'System hardware and software status', logging: 'Show the contents of logging buffers', clock: 'Display the system clock', do: 'To run exec commands in config mode', no: 'Negate a command or set its defaults' };
function options(S, line) {
  const ends = /\s$/.test(line) || line === ''; let t = tokenize(line), l = list(S.mode); const o = new Map();
  if (isCfg(S.mode) && t[0] && /^do$/i.test(t[0]) && (t.length > 1 || ends)) { t = t.slice(1); l = list('priv'); } if (t[0] && /^no$/i.test(t[0]) && (t.length > 1 || ends)) t = t.slice(1);
  const pre = ends ? t : t.slice(0, -1), part = ends ? '' : (t[t.length - 1] || '').toLowerCase(); let st = l.map(c => ({ c, i: 0, sk: 0 }));
  for (let k = 0; k < pre.length; k++) { const nx = []; let ex = false; for (const s of st) { if (s.sk) { nx.push({ c: s.c, i: s.i, sk: 0 }); continue; } const e = s.c.els[s.i]; const r = e && test(e, pre[k], pre[k + 1]); if (!r) continue; if (r.ex) ex = true; nx.push({ c: s.c, i: r.line ? s.i : s.i + 1, sk: r.two ? 1 : 0, ex: r.ex }); } st = ex ? nx.filter(s => s.ex) : nx; }
  for (const s of st) { const e = s.c.els[s.i]; if (!e) { if (!part && !s.c.noOnly) o.set('<cr>', ''); continue; } if (e.t === 'kw') { if (e.w.startsWith(part)) o.set(e.w, DESC[(pre[0] ? s.c.els[0].w + '>' : '') + e.w] || DESC[e.w] || ''); } else if (e.t === 'alt') e.o.forEach(w => { if (w.startsWith(part)) o.set(w, DESC[w] || ''); }); else if (!part) { if (e.t === 'IF') ['GigabitEthernet', ...(DV(S).fam !== 'rt' ? ['TenGigabitEthernet', 'Vlan'] : []), 'Port-channel', 'Loopback'].forEach(w => o.set(w, w + (w === 'Vlan' ? ' interface' : ' IEEE 802.3'.slice(0, w === 'Loopback' ? 0 : 11) || ' interface'))); else o.set(e.h, e.t === 'IP' ? 'IP address' : e.t === 'num' ? 'Value' : ''); } }
  if (!pre.length && isCfg(S.mode)) for (const w of ['do', 'no']) if (w.startsWith(part)) o.set(w, DESC[w]); return o;
}
function iosHelp(S, line) { const o = options(S, line); if (!o.size) return '% Unrecognized command'; const k = [...o.keys()].sort((a, b) => (a === '<cr>') - (b === '<cr>') || a.localeCompare(b)), w = Math.max(...k.map(x => x.length)) + 2; return (/\s$/.test(line) || line === '') ? k.map(x => '  ' + x.padEnd(w) + (o.get(x) || '')).join('\n') : k.join('  '); }
function iosComplete(S, line) {
  if (/\s$/.test(line) || !line.trim()) return null; const t = tokenize(line), last = t[t.length - 1], head = line.slice(0, line.length - last.length), o = [...options(S, line).keys()].filter(k => !/^[<A-Z]/.test(k));
  if (o.length === 1) return head + o[0] + ' '; const n = normIf(last); if (n && /\d/.test(last) && DV(S).ifs[n]) return head + longIf(n) + ' ';
  if (o.length > 1) { const c = o.reduce((a, x) => { let k = 0; while (k < a.length && a[k] === x[k]) k++; return a.slice(0, k); }); if (c.length > last.length) return head + c; } return null;
}

// ================================================================ postes : quelques outils Debian
const HCMD = ['ping', 'traceroute', 'ip', 'clear', 'help', 'hostname'];
const hostSession = (L, n) => { L.R[n] = L.R[n] || { out: [] }; return { L, rn: n, kind: 'sh', noHelpKey: true, mode: 'exec' }; };
function hostExec(S, line) {
  const L = S.L, h = L.hosts[S.rn], t = tokenize(line); X.advance(L, SPEND); if (!t.length) return { out: '' }; const c = t[0], me = n2ip(h.ip); if (c === 'clear') return { clear: true }; if (c === 'hostname') return { out: S.rn }; if (c === 'help') return { out: 'Outils disponibles : ping [-c n] ADRESSE|NOM, traceroute ADRESSE|NOM, ip address, ip route\nNoms connus : ' + Object.keys(L.hosts).join(', ') };
  if (c === 'ip') { const w = t[1] || ''; if (/^a/.test(w)) return { out: `2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 state ${h.at && h.at.up ? 'UP' : 'DOWN'}\n    inet ${me}/${X.lenOf(h.mask)} scope global eth0` }; if (/^r/.test(w)) return { out: `default via ${n2ip(h.gw)} dev eth0\n${n2ip(netOf(h.ip, h.mask))}/${X.lenOf(h.mask)} dev eth0 proto kernel scope link src ${me}` }; return { out: 'Usage: ip { address | route }' }; }
  if (c === 'ping' || c === 'traceroute') {
    const q = t[t.length - 1], g = L.hosts[q] || Object.values(L.hosts).find(x => n2ip(x.ip) === q), k = t.indexOf('-c'), n = k > 0 ? Math.min(20, +t[k + 1] || 4) : 4; if (t.length < 2) return { out: `${c}: usage error: Destination address required` }; let ip = g ? g.ip : ip2n(q); if (ip == null) return { out: `${c}: ${q}: Name or service not known` };
    let r; if (g) r = X.flow(L, S.rn, g.name); else { const gw = Object.values(L.D).find(d => Object.entries(d.ifs).some(([i, x]) => x.ip === h.gw && X.ifUp(L, d.name, i)) || L.c.fh.some(m => m.d === d.name && m.vip === h.gw && m.state === 'Active')); r = gw && h.at && h.at.up ? X.route(L, gw.name, ip, 'h') : { ok: false, path: [] }; } const a = n2ip(ip); X.ev(L, 'ping', { d: S.rn, dst: a, ok: r.ok });
    if (c === 'traceroute') return { out: [`traceroute to ${a} (${a}), 30 hops max, 60 byte packets`, ...(r.path || []).filter(x => (L.D[x] && L.D[x].routing)).map((x, i) => ` ${i + 1}  ${L.D[x].host}  ${(0.4 + i * 0.3).toFixed(3)} ms`), r.ok ? ` ${(r.path || []).filter(x => L.D[x] && L.D[x].routing).length + 1}  ${a}  0.912 ms` : ' *  * * *'].join('\n') };
    const o = [`PING ${q} (${a}) 56(84) bytes of data.`]; if (r.ok) for (let i = 1; i <= n; i++) o.push(`64 bytes from ${a}: icmp_seq=${i} ttl=${65 - (r.path || []).length} time=${(0.4 + (X.hash(a + i) % 40) / 100).toFixed(2)} ms`); return { out: o.concat('', `--- ${q} ping statistics ---`, `${n} packets transmitted, ${r.ok ? n : 0} received, ${r.ok ? 0 : 100}% packet loss, time ${(n - 1) * 1001}ms`).join('\n') };
  } return { out: `-bash: ${c}: command not found` };
}

// ================================================================ adaptateur commun
const session = (L, n) => L.CH[n] ? iosSession(L, n) : hostSession(L, n);
const prompt = S => S.kind === 'ios' ? iosPrompt(S) : `quentin@${S.rn}:~$ `;
const exec = (S, l) => S.kind === 'ios' ? iosExec(S, l) : hostExec(S, String(l || ''));
function complete(S, l) { if (S.kind === 'ios') return iosComplete(S, l); const t = tokenize(l); if (t.length !== 1 || /\s$/.test(l)) return null; const o = HCMD.filter(x => x.startsWith(t[0])); return o.length === 1 ? o[0] + ' ' : null; }
const help = (S, l) => S.kind === 'ios' ? iosHelp(S, l) : '';
function classify(t) {
  if (/^\*\w{3} \d+ [\d:.]+: %(NIF_MGR-6-DAD|REDUNDANCY-3|LINK-3|OSPF-5-ADJCHG.*DOWN)/.test(t)) return 'err'; if (/^\*\w{3} \d+ [\d:.]+: %/.test(t)) return 'chg'; if (/^\(simulateur\)/.test(t)) return 'sys';
  if (/^!+$|^Success rate is 100 percent|, 0% packet loss/.test(t)) return 'okk'; if (/^\.+$|^Success rate is 0 percent|100% packet loss|^% /.test(t)) return 'err'; return null;
}

// ================================================================ onglets et topologie
function sub(L, c) {
  if (L.hosts[c]) return n2ip(L.hosts[c].ip); const d = L.D[L.CH[c].dev], k = L.CH[c].n; if (L.dead[c]) return 'hors tension'; if (X.devDown(L, d)) return 'redémarre';
  if (d.fam === 'mod') { const s = X.standby(L, d), p = s == null ? 'seul' : { 'STANDBY HOT': 'secours HOT', 'STANDBY COLD': 'secours COLD' }[X.rf(L, d, s)] || 'secours démarre'; return `sup ${d.act} actif · ${p}`; }
  if (d.fam === 'svl' && d.svRun) { if (d.split) return d.split.recov ? (k === d.split.old ? 'recovery mode' : 'actif, seul') : 'double actif !'; if (Object.keys(d.mem).length < 2) return 'SVL, attend son pair'; const r = X.rf(L, d, k); return r === 'ACTIVE' ? 'SVL actif' : r === 'STANDBY HOT' ? 'SVL standby hot' : 'SVL synchronise'; }
  const h = L.c.fh.filter(m => m.d === d.name && m.up); if (h.length) return h.slice(0, 2).map(m => `${m.i} ${m.state}`).join(' · '); if (d.fam === 'stk' && Object.keys(d.mem).length > 1) return `pile de ${Object.keys(d.mem).length}, actif ${d.act}`; if (d.ospf) return `OSPF : ${L.c.adj[d.name].length} voisin${L.c.adj[d.name].length > 1 ? 's' : ''}`; return 'accès, couche 2';
}
function tabInfo(L, c) { if (L.hosts[c]) return { ok: !!(L.hosts[c].at && L.hosts[c].at.up), label: sub(L, c) }; const s = sub(L, c); return { ok: !/COLD|démarre|hors|recovery|double|seul|attend/.test(s), label: s }; }
const legend = '<span class="full">lien actif</span><span class="stuck">en attente : spanning tree ou agrégat</span><span class="two">StackWise Virtual : lien et détection</span><span class="down">coupé</span>';
const swIcon = (x, y, c, kind) => `<g class="eds-swi ${c || ''}">${kind === 'mod' ? `<rect x="${x - 30}" y="${y - 21}" width="60" height="42" rx="6"/><path d="M${x - 22},${y - 11}h44M${x - 22},${y}h44M${x - 22},${y + 11}h44"/>` : `<rect x="${x - 30}" y="${y - 14}" width="60" height="28" rx="6"/><path d="M${x - 18},${y - 4}h30l-5,-4M${x + 18},${y + 5}h-30l5,4"/>`}</g>`;
const hostIcon = (x, y) => `<g class="eds-hst"><rect x="${x - 17}" y="${y - 13}" width="34" height="23" rx="3"/><path d="M${x - 8},${y + 15}h16M${x},${y + 10}v5"/></g>`;
// état d'un câble pour le dessin : coupé, bloqué, SVL ou DAD, actif
function linkClass(L, l) {
  if (l.host) return L.hosts[l.a.c].at && L.hosts[l.a.c].at.up ? 'full' : 'down'; const a = X.res(L, l.a), b = X.res(L, l.b); if (!a || !b || !X.ifUp(L, a.d, a.i)) return 'down'; const i = L.D[a.d].ifs[a.i], j = L.D[b.d].ifs[b.i]; if (i.svl || j.svl) return 'two'; if (i.dad || j.dad) return 'two';
  for (const x of [a, b]) { const p = L.D[x.d].ifs[x.i], n = p.cg ? 'Po' + p.cg.id : x.i; if (p.cg && (L.c.lp[x.d + '|' + n] || { fl: {} }).fl[x.i] === 's') return 'stuck'; if (Object.keys(L.c.stp).some(v => +v !== 1 && ((L.c.stp[v].d[x.d] || { ports: {} }).ports[n] || {}).r === 'Altn')) return 'stuck'; } return 'full';
}
// distance du nom de port au centre : assez loin pour sortir de l'icône (vers le haut) ou du libellé (vers le bas)
const tagAt = (ux, uy, w) => { const X2 = Math.abs(ux) < 0.05 ? 1e9 : ((uy > 0.12 ? 64 : 32) + w) / Math.abs(ux), Y2 = Math.abs(uy) < 0.05 ? 1e9 : (uy > 0 ? 62 : 30) / Math.abs(uy); return Math.min(X2, Y2); };
function drawTopo(svg, lab, L, sel, RT, esc) {
  RT = RT || G.ROUTER_SVG; esc = esc || esc0; const VB = '0 0 760 ' + (lab.h || 400); if (svg.getAttribute && svg.getAttribute('viewBox') !== VB) svg.setAttribute('viewBox', VB); const P = lab.pos || {}; let s = '', lb = ''; const by = {};
  L.links.forEach((l, k) => { if (P[l.a.c] && P[l.b.c]) (by[[l.a.c, l.b.c].sort().join('|')] ||= []).push([l, k]); });
  for (const g of Object.values(by)) g.forEach(([l], k) => { const [x1, y1] = P[l.a.c], [x2, y2] = P[l.b.c], q = Math.hypot(x2 - x1, y2 - y1) || 1, o = (k - (g.length - 1) / 2) * 13, nx = -(y2 - y1) / q * o, ny = (x2 - x1) / q * o; s += `<line x1="${(x1 + nx).toFixed(1)}" y1="${(y1 + ny).toFixed(1)}" x2="${(x2 + nx).toFixed(1)}" y2="${(y2 + ny).toFixed(1)}" class="lk ${linkClass(L, l)}"/>`; if (lab.ifn !== false && !l.host && g.length <= 2) [[l.a, x1, y1, 1], [l.b, x2, y2, -1]].forEach(([e, x, y, z]) => { const t = (X.res(L, e) || { i: e.p }).i, w = t.length * 3.4 + 4, dd = Math.min(q - 40, tagAt((x2 - x1) / q * z, (y2 - y1) / q * z, w) + k * 15), tx = x + nx + (x2 - x1) / q * dd * z, ty = y + ny + (y2 - y1) / q * dd * z; lb += `<rect x="${(tx - w).toFixed(1)}" y="${(ty - 7).toFixed(1)}" width="${(2 * w).toFixed(1)}" height="14" rx="3" class="eds-tbg"/><text x="${tx.toFixed(1)}" y="${(ty + 4).toFixed(1)}" class="tif">${esc(t)}</text>`; }); });
  const pairs = Object.values(L.D).filter(d => d.svRun && Object.keys(d.mem).length > 1).map(d => Object.values(d.mem).map(m => m.ch)); for (const [a, b] of pairs) if (P[a] && P[b]) { const x = Math.min(P[a][0], P[b][0]) - 78, y = Math.min(P[a][1], P[b][1]) - 34; s = `<rect class="eds-pair" x="${x}" y="${y}" width="${Math.abs(P[a][0] - P[b][0]) + 156}" height="${Math.abs(P[a][1] - P[b][1]) + 92}" rx="16"/>` + s; } s += lb;
  for (const [n, [x, y]] of Object.entries(P)) {
    const h = L.hosts[n], d = h ? null : L.D[(L.CH[n] || {}).dev]; if (!h && !d) continue; const term = !!(lab.routers || {})[n], t2 = sub(L, n), bad = !h && !tabInfo(L, n).ok, ic = h ? hostIcon(x, y) : d.fam === 'rt' ? RT(x, y, 22, '') : swIcon(x, y, bad ? 'bad' : /ctif|Active/.test(t2) && d.fam !== 'mod' ? 'lead' : '', d.fam), w = Math.max(n.length * 8, t2.length * 6.5) / 2 + 4, dy = h ? 18 : 23;
    s += `<g class="tnode ${sel === n ? 'sel' : ''} ${term ? '' : 'eds-passive'}" ${term ? `data-r="${n}" tabindex="0" role="button" aria-label="Terminal de ${n}, ${esc(t2)}"` : `data-n="${n}"`}><circle cx="${x}" cy="${y + 6}" r="${h ? 26 : 34}" fill="transparent"/><rect x="${x - w}" y="${y + dy}" width="${2 * w}" height="29" rx="4" class="eds-tbg"/>${ic}<text x="${x}" y="${y + dy + 13}" class="tnm sm">${esc(n)}</text><text x="${x}" y="${y + dy + 26}" class="trid">${esc(t2)}</text></g>`;
  } svg.innerHTML = s;
}
Object.assign(X, { iosSession, iosExec, linkClass, sub });
G.ENGINE = { createLab: X.createLab, snapshot: X.snapshot, restore: X.restore, tick: X.tick, api: X.api, session, prompt, exec, complete, help, classify, tabInfo, legend, drawTopo };
X.E = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

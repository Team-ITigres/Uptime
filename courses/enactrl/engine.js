/* Uptime — cours ENACTRL : interpréteur IOS XE 17.12, postes et serveurs Debian (ssh, telnet, curl, snmpget, journaux
   TACACS+ et RADIUS), topologie SVG et window.ENGINE. Les commandes sont décrites par des motifs : abréviations, ambiguïtés,
   position du marqueur « ^ », aide « ? » et complétion en découlent toutes. Une session ssh ouverte depuis un poste est une
   vraie session IOS : utilisateur, niveau, ligne VTY et autorisation de chaque commande. Une commande réelle que ce cours ne
   simule pas le dit clairement (NS) : elle ne fait jamais semblant d'agir. */
(function (G) {
'use strict';
const X = G.ECT;
if (!X) throw new Error('ENACTRL : sim.js doit être chargé avant engine.js');
const { ip2n, n2ip, isMask, netOf, same, normIf, longIf, show } = X;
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
const PM = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#', line: '(config-line)#', tac: '(config-server-tacacs)#', rad: '(config-radius-server)#', sgt: '(config-sg-tacacs+)#', sgr: '(config-sg-radius)#', std: '(config-std-nacl)#', ext: '(config-ext-nacl)#', cm: '(config-cmap)#', pm: '(config-pmap)#', pmc: '(config-pmap-c)#', pol: '(config-pmap-c-police)#', cp: '(config-cp)#' };
const isCfg = m => m !== 'exec' && m !== 'priv' && m !== 'off', PARENT = { pmc: 'pm', pol: 'pmc' };
const DV = S => S.L.D[S.rn], IFC = S => DV(S).ifs[S.ifn];
const INC = '% Incomplete command.\n', INV = { inv: 1 }, at = k => ({ inv: 1, k });
// le terminal d'un équipement est sa console : une session déjà ouverte au départ, par « secours » quand AAA est actif
function iosSession(L, rn, o) { L.R[rn] = L.R[rn] || { out: [] }; return Object.assign({ L, rn, kind: 'ios', mode: 'exec', ifn: null, x: null, pending: null, line: 'con', v: -1, user: !L.boot && L.D[rn].aaa.nm && L.D[rn].users.secours ? 'secours' : '', priv: 1, src: null }, o); }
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

// ================================================================ connexion à une ligne (console, ssh, telnet)
/* renvoie { ask, secret, then } ou { out } ; ok(rôle) est appelé quand la session s'ouvre */
function dialog(L, o, ok, ko) {
  const d = L.D[o.d], l = o.kind === 'con' ? d.con : d.vty[o.v], nm = d.aaa.nm, vt = o.kind === 'con' ? 'con' : 'vty', known = o.user != null, must = X.asksUser(d, l, vt); let n = 0;
  const tryIt = (user, pw) => { const r = X.login(L, Object.assign({}, o, { user, pw })), wt = lag(r.wait); if (r.ok) return ok(user, r, wt); if (r.denied) return ko(wt + '% Authorization failed.', true); n++; const m = o.kind === 'ssh' ? 'Permission denied, please try again.' : nm ? '% Authentication failed' : must ? '% Login invalid' : '% Bad passwords'; if (n >= 3 || X.isQuiet(L, d)) return ko(m, false); const q = askU(); q.out = wt + m + '\n'; return q; };
  const pass = u => ({ ask: o.kind === 'ssh' ? `(${u}@${o.host}) Password: ` : 'Password: ', secret: true, then: p => tryIt(u, p) }), askU = () => known ? pass(o.user) : must ? { ask: 'Username: ', then: u => u.trim() ? pass(u.trim()) : askU() } : pass('');
  const m0 = X.loginMethods(d, l, vt).ms[0]; if (o.kind !== 'ssh' && m0 && m0.m === 'none') return tryIt('', ''); if (o.kind === 'telnet' && !nm && l.login === 'line' && !l.pw) return ko('Password required, but none set', false); return askU();
}
const BAN = d => d.banner ? d.banner + '\n' : '';
function consoleLogin(S) {
  const L = S.L, d = DV(S), r = dialog(L, { d: S.rn, kind: 'con' }, (u, x, wt) => { Object.assign(S, { mode: x.priv > 1 ? 'priv' : 'exec', user: u, priv: x.priv, ifn: null, x: null }); return { out: wt || '' }; }, m => { S.mode = 'off'; return { out: m + '\n\nPress RETURN to get started.' }; });
  if (r.ask) r.out = (BAN(d) ? BAN(d) + '\n' : '') + 'User Access Verification\n\n' + (r.out || ''); return r;
}

// ================================================================ configuration : interfaces et routes
const chkIp = (ip, m) => !isMask(m) ? `Bad mask 0x${m.toString(16).toUpperCase()} for address ${n2ip(ip)}` : m !== 0xffffffff && m !== 0xfffffffe && (netOf(ip, m) === ip || ((ip | m) >>> 0) === 0xffffffff) ? `Bad mask /${X.lenOf(m)} for address ${n2ip(ip)}` : null;
function doInterface(S, a, neg) {
  const d = DV(S), n = a.i; if (neg) { if (/^(Vl|Lo)/.test(n)) { delete d.ifs[n]; return ''; } return INV; }
  if (!d.ifs[n]) { if ((n.startsWith('Vl') && d.kind === 'sw') || n.startsWith('Lo')) d.ifs[n] = X.mkIf(); else return at(1); } S.mode = 'if'; S.ifn = n; S.x = null; return '';
}
function ipAddress(S, a, neg) {
  const i = IFC(S), d = DV(S); if (i.l2) return INV; if (neg) { i.ip = i.mask = null; return ''; } const e = chkIp(a.ip, a.m); if (e) return e;
  for (const [n, o] of Object.entries(d.ifs)) if (n !== S.ifn && o.ip != null && same(o.ip, a.ip, o.mask & a.m)) return `% ${n2ip(netOf(a.ip, a.m))} overlaps with ${longIf(n)}`; i.ip = a.ip; i.mask = a.m; return '';
}
function doRoute(S, a, neg) { const d = DV(S); if (!isMask(a.m) || netOf(a.p, a.m) !== a.p) return '%Inconsistent address and mask'; const k = d.routes.length; d.routes = d.routes.filter(r => !(r.p === a.p && r.m === a.m && (a.nh == null || r.nh === a.nh))); if (neg) return k === d.routes.length ? '%No matching route to delete' : ''; if (a.nh == null) return INC; d.routes.push({ p: a.p, m: a.m, nh: a.nh, ad: a.ad || 1 }); return ''; }

// ================================================================ configuration : mots de passe, comptes, SSH
const depr = (S, t) => { if (!S.L.boot && (t === 0 || t === 5 || t === 7)) X.emit(S.L, S.rn, `%AAAA-4-CLI_DEPRECATED: WARNING: Command has been added to the configuration using a type ${t} password. However, type ${t} passwords will soon be deprecated. Migrate to a supported password type`); };
const short = (S, pw) => DV(S).pmin && pw.length < DV(S).pmin ? `% Password too short - must be at least ${DV(S).pmin} characters. Password configuration failed` : null;
const ALG = { md5: 5, sha256: 8, scrypt: 9 };
// a.s : valeur, a.ty : type annoncé (0, 5, 7, 8, 9), a.al : algorithme demandé
function secretOf(S, a) { if (a.ty === '5' || a.ty === '8' || a.ty === '9') { if (!new RegExp('^\\$' + (a.ty === '5' ? 1 : a.ty) + '\\$').test(a.s)) return { err: 'ERROR: The secret you entered is not a valid encrypted secret.\nTo enter an UNENCRYPTED secret, do not specify type 5 encryption.\nWhen you properly enter an UNENCRYPTED secret, it will be encrypted.' }; if (a.ty === '5') depr(S, 5); return X.fromHash(+a.ty, a.s); } const e = short(S, a.s); if (e) return { err: e }; const t = a.al ? ALG[a.al] : 9; if (t === 5) depr(S, 5); return X.mkSecret(t, a.s); }
function plainOf(S, a) { let pw = a.s; if (a.ty === '7') { pw = X.dec7(a.s); if (pw == null) return { err: 'Invalid encrypted password: ' + a.s }; } const e = a.ty === '7' ? null : short(S, pw); if (e) return { err: e }; depr(S, a.ty === '7' ? 7 : 0); return { t: a.ty === '7' ? 7 : 0, pw }; }
function userCmd(kind) {
  return (S, a, neg) => {
    const d = DV(S); if (neg) { if (!d.users[a.u]) return ''; return S.L.boot ? (delete d.users[a.u], '') : { ask: 'This operation will remove all username related configurations with same name.\nDo you want to continue? [confirm]', then: x => { if (!/^n/i.test(x)) delete d.users[a.u]; return ''; } }; }
    const u = d.users[a.u], n = u ? Object.assign({}, u) : { priv: 1, sec: null }; if (a.p != null) n.priv = a.p;
    if (kind) { if (kind === 'secret' && u && u.sec && (u.sec.t === 0 || u.sec.t === 7)) return 'ERROR: Can not have both a user password and a user secret.\nPlease choose one or the other.'; if (kind === 'password' && u && u.sec && u.sec.t > 1 && u.sec.t !== 7) return 'ERROR: Can not have both a user password and a user secret.\nPlease choose one or the other.'; const s = kind === 'secret' ? secretOf(S, a) : plainOf(S, a); if (s.err) return s.err; n.sec = s; }
    d.users[a.u] = n; return '';
  };
}
const enSec = (S, a, neg) => { const d = DV(S); if (neg) { d.en.s = null; return ''; } const s = secretOf(S, a); if (s.err) return s.err; d.en.s = s; return ''; };
const enPw = (S, a, neg) => { const d = DV(S); if (neg) { d.en.p = null; return ''; } const s = plainOf(S, a); if (s.err) return s.err; if (d.en.s && d.en.s.pw === s.pw) return 'The enable password you have chosen is the same as your enable secret.\nThis is not recommended.  Re-enter the enable password.'; d.en.p = s; return ''; };
function rsaGen(S, a) {
  const d = DV(S); if (d.host === 'Router' || d.host === 'Switch') return `% Please define a hostname other than ${d.host}.`; if (!d.dom && !a.lb) return '% Please define a domain-name first.'; const nm = a.lb || `${d.host}.${d.dom}`;
  const go = n => { const was = d.rsa; d.rsa = n; if (!was && !S.L.boot) X.emit(S.L, S.rn, '%SSH-5-ENABLED: SSH 2.0 has been enabled'); return `\n% The key modulus size is ${n} bits\n% Generating ${n} bit RSA keys, keys will be non-exportable...\n[OK] (elapsed time was 1 seconds)`; };
  const chk = n => n >= 512 && n <= 4096 ? go(n) : '% A decimal number between 512 and 4096.'; const h = `The name for the keys will be: ${nm}\n`; if (a.n) return h + chk(a.n);
  return { out: h + 'Choose the size of the key modulus in the range of 512 to 4096 for your\n  General Purpose Keys. Choosing a key modulus greater than 512 may take\n  a few minutes.\n', ask: 'How many bits in the modulus [2048]: ', then: x => chk(x.trim() ? +x : 2048) };
}

// ================================================================ configuration : lignes
const LN = f => (S, a, neg) => { let o = ''; for (const l of S.x.ls) o = f(l, a, neg, S) || o; return o; };
function doLine(S, a) { const d = DV(S); if (a.con != null) S.x = { ls: [d.con], k: 'con' }; else { const b = a.b == null ? a.a : a.b; if (b < a.a) return at(3); S.x = { ls: d.vty.slice(a.a, b + 1), k: 'vty', a: a.a, b }; } S.mode = 'line'; S.ifn = null; return ''; }
const lnLogin = LN((l, a, neg, S) => { const d = DV(S); if (d.aaa.nm) return INV; if (neg) { l.login = 'none'; return ''; } l.login = a.loc ? 'local' : 'line'; if (!a.loc && !l.pw) { const v = S.x.k === 'con' ? 0 : d.vty.indexOf(l) + 2; S.x.w = (S.x.w || '') + `% Login disabled on line ${v}, until 'password' is set\n`; const w = S.x.w; if (l === S.x.ls[S.x.ls.length - 1]) S.x.w = ''; return w; } return ''; });
const lnAuth = LN((l, a, neg, S) => { const d = DV(S); if (!d.aaa.nm) return INV; l.ll = neg || a.n === 'default' ? null : a.n; return !neg && a.n !== 'default' && !d.aaa.login[a.n] ? `AAA: Warning, authentication list "${a.n}" is not defined for LOGIN.` : ''; });

// ================================================================ configuration : AAA
const slot = (k, al) => `({${al}:m${k}}|group WORD:g${k})`;
const METH = al => `${slot(1, al)} [${slot(2, al)} [${slot(3, al)}]]`;
const LG = 'local|local-case|enable|line|none', AZ = 'local|none|if-authenticated';
function methods(S, a) { const o = [], d = DV(S); for (let k = 1; k < 4; k++) { if (a['m' + k]) o.push({ m: a['m' + k] }); else if (a['g' + k]) { let g = a['g' + k]; if (g.length > 2 && 'tacacs+'.startsWith(g)) g = 'tacacs+'; if (g.length > 2 && 'radius'.startsWith(g)) g = 'radius'; if (g !== 'tacacs+' && g !== 'radius' && !d.grp[g] && !S.L.boot) X.emit(S.L, S.rn, `%AAAA-4-SERVUNDEF: The server-group "${g}" is not defined. Please define it.`); o.push({ m: 'group', g }); } } return o; }
const needNm = f => (S, a, neg) => DV(S).aaa.nm ? f(S, a, neg) || '' : INV;
const mlist = get => needNm((S, a, neg) => { const h = get(DV(S).aaa, a), n = a.n || 'default'; if (neg) delete h[n]; else h[n] = methods(S, a); });
function newModel(S, a, neg) { const d = DV(S); if (neg) { d.aaa = { nm: false, login: {}, enable: null, exec: {}, cmds: {}, acct: {}, console: false, cfgc: false, maxf: 0 }; Object.values(d.users).forEach(u => { delete u.lock; delete u.bad; }); [d.con, ...d.vty].forEach(l => { l.ll = l.ex = null; l.cx = {}; }); return ''; } d.aaa.nm = true; return ''; }
const srvMode = t => (S, a, neg) => { const d = DV(S); if (neg) { delete d[t][a.n]; Object.values(d.grp).forEach(g => { if (g.t === t) g.s = g.s.filter(x => x !== a.n); }); return ''; } d[t][a.n] ||= { ip: null, key: null }; S.mode = t; S.x = a.n; S.ifn = null; return ''; };
const SV = f => (S, a, neg) => f(DV(S)[S.mode][S.x], a, neg, S) || '';
const srvKey = SV((s, a, neg, S) => { if (neg) { s.key = null; return ''; } const k = a.ty === '7' ? X.dec7(a.s) : a.s; if (k == null) return 'Invalid encrypted key'; if (!S.L.boot && !DV(S).spe && a.ty !== '7') depr(S, 0); s.key = k; });
const grpMode = t => needNm((S, a, neg) => { const d = DV(S); if (neg) { delete d.grp[a.n]; return ''; } if (d.grp[a.n] && d.grp[a.n].t !== t) return `% Server group ${a.n} is already defined with another protocol`; d.grp[a.n] ||= { t, s: [] }; S.mode = t === 'tac' ? 'sgt' : 'sgr'; S.x = a.n; S.ifn = null; });
const grpSrv = (S, a, neg) => { const d = DV(S), g = d.grp[S.x]; g.s = g.s.filter(x => x !== a.n); if (!neg) { if (!d[g.t][a.n] && !S.L.boot) X.emit(S.L, S.rn, `%AAAA-4-SERVNAME: Server name "${a.n}" is not defined. Please define it.`); g.s.push(a.n); } return ''; };
// durée d'attente ressentie, notée entre crochets : ce n'est pas une ligne d'IOS
const lag = s => s >= 1 ? `[… ${Math.round(s)} secondes plus tard]\n` : '';
function testAaa(S, a) {
  const L = S.L, d = DV(S), g = 'tacacs+'.startsWith(a.g) && a.g.length > 2 ? 'tacacs+' : 'radius'.startsWith(a.g) && a.g.length > 2 ? 'radius' : a.g; if (g !== 'tacacs+' && g !== 'radius' && !d.grp[g]) return `% Server group ${g} is not defined`;
  const t0 = L.t, r = X.askGroup(L, d, g, { k: 'auth', user: a.u, pw: a.p }), later = lag(L.t - t0), tac = r.t === 'tac' || g === 'tacacs+' || (d.grp[g] && d.grp[g].t === 'tac'); X.ev(L, 'testaaa', { d: S.rn, r: r.r, user: a.u, g, srv: r.srv || null, wait: L.t - t0 });
  if (a.c === 'new-code') return later + (r.r === 'PASS' ? `User successfully authenticated\n\nUSER ATTRIBUTES\n\nusername             0   "${a.u}"${r.priv ? `\npriv-lvl             0   ${r.priv} (0x${r.priv.toString(16).toUpperCase()})` : ''}` : r.r === 'FAIL' ? 'User rejected' : 'User rejected\n% No authoritative response from any server.');
  return `Attempting authentication test to server-group ${g} using ${tac ? 'tacacs+' : 'radius'}\n` + later + (r.r === 'PASS' ? 'User was successfully authenticated.' : r.r === 'FAIL' ? 'User authentication request was rejected by server.' : 'No authoritative response from any server.');
}

// ================================================================ configuration : listes d'accès
function acl(S, name, std, neg) { const d = DV(S); name = String(name); if (neg) { delete d.acl[name]; return ''; } const o = d.acl[name]; if (o && o.std !== std) return '% A named access list with this name already exists'; if (/^\d+$/.test(name)) { const n = +name, s = (n > 0 && n < 100) || (n > 1299 && n < 2000), e = (n > 99 && n < 200) || (n > 1999 && n < 2700); if (std ? !s : !e) return '% Invalid access list name.'; } d.acl[name] ||= { std, ent: [] }; S.mode = std ? 'std' : 'ext'; S.x = name; S.ifn = null; return ''; }
const aArg = (a, k) => a[k + 'h'] != null ? [a[k + 'h'], 0] : a[k] != null ? (a[k + 'w'] === 0xffffffff ? 'any' : [netOf(a[k], ~(a[k + 'w'] || 0) >>> 0), a[k + 'w'] || 0]) : 'any';
const pArg = (a, k) => a[k + 'o'] ? [a[k + 'o'], X.PORTN[a[k + 'p']] != null ? X.PORTN[a[k + 'p']] : +a[k + 'p']] : a[k + 'a'] != null ? ['range', ...[a[k + 'a'], a[k + 'b']].map(p => X.PORTN[p] != null ? X.PORTN[p] : +p)] : null;
function putAce(S, name, std, a, neg) {
  const d = DV(S), l = d.acl[name] ||= { std, ent: [] }, e = a.rem != null ? { rem: a.rem } : { act: a.act, s: aArg(a, 's'), log: !!a.log }; if (!std && e.rem == null) Object.assign(e, { pr: String(a.pr), d: aArg(a, 'd'), so: pArg(a, 's'), do: pArg(a, 'd'), icmp: a.ic || null, est: !!a.est });
  const K = x => JSON.stringify([x.rem, x.act, x.pr, x.s, x.d, x.so, x.do, x.icmp, x.est]);
  if (neg) { l.ent = l.ent.filter(x => a.seq != null && !a.act && a.rem == null ? x.seq !== a.seq : K(x) !== K(e)); return ''; } if (l.ent.some(x => K(x) === K(e))) return ''; if (a.seq != null && l.ent.some(x => x.seq === a.seq)) return '% Duplicate sequence number';
  e.seq = a.seq != null ? a.seq : (l.ent.length ? Math.max(...l.ent.map(x => x.seq)) + 10 : 10); l.ent.push(e); l.ent.sort((x, y) => x.seq - y.seq); return '';
}
const ACE = std => (S, a, neg) => putAce(S, S.x, std, a, neg);
const NUM = std => (S, a, neg) => { if (neg) { delete DV(S).acl[a.n]; return ''; } return putAce(S, String(a.n), std, a); };
function reseq(S, a) { const l = DV(S).acl[a.n]; if (!l) return '% Access-list does not exist'; l.ent.forEach((e, i) => { e.seq = a.a + i * a.b; }); return ''; }
const FLAGS = (pat, fl, f, o) => fl.reduce((acc, [x, k]) => acc.flatMap(([p, ks]) => [[p, ks], [p + ' ' + x, k ? ks.concat(k) : ks]]), [[pat, []]]).flatMap(([p, ks]) => C(p, (S, a, n) => { ks.forEach(k => { a[k] = true; }); return f(S, a, n); }, o));
function extPats(pre, f, o) {
  const A = k => `(any|host IP:${k}h|IP:${k} IP:${k}w)`, P = k => `[({eq|neq|gt|lt:${k}o} PORT:${k}p|range PORT:${k}a PORT:${k}b)]`, T = [['log', 'log']], act = pre + ' {permit|deny:act} ';
  return [...FLAGS(`${act}{tcp:pr} ${A('s')} ${P('s')} ${A('d')} ${P('d')}`, [['established', 'est'], ...T], f, o), ...FLAGS(`${act}{udp:pr} ${A('s')} ${P('s')} ${A('d')} ${P('d')}`, T, f, o), ...FLAGS(`${act}({ip|ospf|eigrp|gre|esp|ahp|igmp|pim:pr}|<0-255:pr>) ${A('s')} ${A('d')}`, T, f, o), ...FLAGS(`${act}{icmp:pr} ${A('s')} ${A('d')} [{echo|echo-reply|unreachable|time-exceeded|ttl-exceeded|redirect|packet-too-big:ic}]`, T, f, o)];
}

// ================================================================ configuration : classes, politiques, plan de contrôle
function classMap(S, a, neg) { const d = DV(S); if (neg) { if (Object.values(d.pm).some(p => p.cl.some(c => c.n === a.n))) return `% Class-map ${a.n} is being used`; delete d.cm[a.n]; return ''; } if (a.n === 'class-default') return '% class-default is a well-known class and is not configurable under class-map'; const o = d.cm[a.n]; if (!o) d.cm[a.n] = { any: a.t === 'match-any', m: [] }; else if (a.t) o.any = a.t === 'match-any'; S.mode = 'cm'; S.x = a.n; S.ifn = null; return ''; }
const cmMatch = f => (S, a, neg) => { const c = DV(S).cm[S.x], m = f(a); if (m === INV) return INV; const k = JSON.stringify(m); c.m = c.m.filter(x => JSON.stringify(x) !== k); if (!neg) c.m.push(m); return ''; };
function policyMap(S, a, neg) { const d = DV(S); if (neg) { if (d.cp === a.n) return `% Policy-map ${a.n} is being used`; delete d.pm[a.n]; return ''; } d.pm[a.n] ||= { cl: [] }; S.mode = 'pm'; S.x = [a.n]; S.ifn = null; return ''; }
function pmClass(S, a, neg) { const d = DV(S), p = d.pm[S.x[0]]; if (neg) { p.cl = p.cl.filter(c => c.n !== a.n); return ''; } if (a.n !== 'class-default' && !d.cm[a.n]) return `% class map ${a.n} not configured`; if (!p.cl.some(c => c.n === a.n)) { const i = p.cl.findIndex(c => c.n === 'class-default'); if (i >= 0) p.cl.splice(i, 0, { n: a.n, act: null }); else p.cl.push({ n: a.n, act: null }); } S.mode = 'pmc'; S.x = [S.x[0], a.n]; return ''; }
const PC = S => DV(S).pm[S.x[0]].cl.find(c => c.n === S.x[1]);
function police(S, a, neg) {
  const c = PC(S); if (neg) { c.act = null; return ''; } const pps = a.pps != null;
  c.act = { k: 'police', unit: pps ? 'pps' : 'bps', rate: pps ? a.pps : a.r, burst: a.bc || (pps ? Math.max(1, Math.round(a.pps * 0.244)) : Math.max(1500, Math.round(a.r / 32))), ca: a.ca || 'transmit', ea: a.ea || 'drop' }; if (!a.ca) S.mode = 'pol'; return '';
}
function svcPol(S, a, neg) {
  const d = DV(S), L = S.L; if (neg) { if (d.cp !== a.n) return `% Policy map ${a.n} is not attached`; d.cp = null; if (!L.boot) X.emit(L, S.rn, '%CP-5-FEATURE: Control-plane Policing feature disabled on Control plane aggregate path'); return ''; }
  if (!d.pm[a.n]) return `% policy map ${a.n} not configured`; if (d.cp && d.cp !== a.n) return `Policy map ${d.cp} is already attached`; d.cp = a.n; d.cpc = {}; if (!L.boot) X.emit(L, S.rn, '%CP-5-FEATURE: Control-plane Policing feature enabled on Control plane aggregate path'); return '';
}

// ================================================================ commandes d'exécution
const SH = f => (S, a) => f(S.L, DV(S), a, S) || '';
const seen = (k, f) => SH((L, d, a, S) => { X.ev(L, 'show', { d: S.rn, w: k, user: S.user, nb: L.c.nb.filter(n => n.d === S.rn && n.up).length, cp: d.cp }); return f(L, d, a, S); });
function doPing(S, a) {
  const L = S.L, d = DV(S); let src = null; if (a.i) { if (!d.ifs[a.i] || d.ifs[a.i].ip == null) return '% Invalid source interface - IP not enabled or interface is down'; src = d.ifs[a.i].ip; } const n = a.r || 5, r = X.flow(L, S.rn, a.ip, { src }); X.ev(L, 'ping', { d: S.rn, dst: n2ip(a.ip), ok: r.ok });
  const k = r.ok ? n : 0, m = 1 + X.hash(n2ip(a.ip)) % 4; return ['Type escape sequence to abort.', `Sending ${n}, 100-byte ICMP Echos to ${n2ip(a.ip)}, timeout is 2 seconds:`, ...(src != null ? [`Packet sent with a source address of ${n2ip(src)} `] : []), r.ok ? '!'.repeat(k) : r.unr ? 'U.'.repeat(n).slice(0, n) : '.'.repeat(n), `Success rate is ${Math.round(100 * k / n)} percent (${k}/${n})${k ? `, round-trip min/avg/max = ${m}/${m}/${m + 1} ms` : ''}`].join('\n');
}
const cfgMsg = S => { if (!S.L.boot) X.emit(S.L, S.rn, `%SYS-5-CONFIG_I: Configured from console by ${S.line === 'con' ? (S.user || 'console') : `${S.user} on vty${S.v} (${n2ip(S.src)})`}`); };
const leave = S => {
  if (S.mode === 'exec' || S.mode === 'priv') { S.mode = 'off'; S.user = ''; S.priv = 1; return S.line === 'con' ? `\n${DV(S).host} con0 is now available\n\n\nPress RETURN to get started.` : ''; }
  const m = S.mode; S.mode = PARENT[m] || (m === 'conf' ? 'priv' : 'conf'); if (S.mode === 'priv') cfgMsg(S); if (S.mode === 'conf') { S.ifn = null; S.x = null; } if (m === 'pmc') S.x = [S.x[0]]; return '';
};
function doEnable(S, a) {
  const L = S.L, d = DV(S), lv = a.n == null ? 15 : a.n; if (S.priv >= lv && S.priv > 1) { S.mode = lv > 1 ? 'priv' : 'exec'; S.priv = lv; return ''; } if (lv <= 1) { S.mode = 'exec'; S.priv = lv; return ''; }
  const up = () => { S.mode = 'priv'; S.priv = lv; X.ev(L, 'enable', { d: S.rn, user: S.user, lv }); return ''; }, r0 = X.enableAuth(L, d, S, lv, null); if (r0 === 'PASS') return up(); if (r0 === 'NOPW') return '% No password set'; let n = 0;
  const q = () => ({ ask: 'Password: ', secret: true, then: p => { const r = X.enableAuth(L, d, S, lv, p); if (r === 'PASS') return up(); if (d.aaa.nm) return r === 'ERROR' ? '% Error in authentication.' : '% Access denied'; return ++n >= 3 ? '% Bad secrets\n' : q(); } }); return q();
}
const DBN = { tac: 'TACACS access control debugging is ', rad: 'Radius protocol debugging is ', authen: 'AAA Authentication debugging is ', author: 'AAA Authorization debugging is ' };
const DBG = k => (S, a, neg) => { DV(S).dbg[k] = !neg; X.ev(S.L, 'debug', { d: S.rn, w: k, on: !neg }); return DBN[k] + (neg ? 'off' : 'on'); };
function save(S, how) { const go = () => { X.keepStart(S.L, DV(S)); return 'Building configuration...\n[OK]'; }; return how === 'copy' ? { ask: 'Destination filename [startup-config]? ', then: go } : go(); }
const cfgOut = t => `Building configuration...\n\nCurrent configuration : ${t.length + 1180} bytes\n!\n${t}`;
const showRun = seen('run', (L, d, a, S) => S.priv < 15 ? 'Building configuration...\n\nCurrent configuration : 57 bytes\n!\nboot-start-marker\nboot-end-marker\n!\nend' : a.i ? (d.ifs[a.i] ? cfgOut(X.runIf(L, d, a.i) + '\nend') : INV) : cfgOut(X.runCfg(L, S.rn)));
function doReload(S, a) {
  const L = S.L, d = DV(S); if (a.can) { if (!d.reloadAt) return '% No reload is scheduled.'; d.reloadAt = null; X.ev(L, 'relcancel', { d: S.rn }); return '\n\n***\n*** --- SHUTDOWN ABORTED ---\n***'; }
  const ask = () => { const t = a.n ? `Reload scheduled in ${a.n} minutes by ${S.user || 'console'}\nReload reason: Reload Command\n` : ''; return { out: t, ask: 'Proceed with reload? [confirm]', then: x => { if (/^n/i.test(x)) return ''; if (a.n) { d.reloadAt = L.t + a.n * 60; X.ev(L, 'relin', { d: S.rn }); return ''; } X.reload(L, S.rn); S.mode = 'off'; S.user = ''; S.priv = 1; return S.line === 'con' ? '\nInitializing Hardware ...\n\nPress RETURN to get started.' : ''; } }; };
  return d.saved ? ask() : { ask: 'System configuration has been modified. Save? [yes/no]: ', then: x => { if (/^y/i.test(x)) save(S); return ask(); } };
}
const clearLine = (S, a) => ({ ask: '[confirm]', then: () => { const d = DV(S); d.busy = d.busy.filter(b => b.v !== a.n); X.ev(S.L, 'clearline', { d: S.rn, v: a.n }); return ' [OK]'; } });

// commande réelle, hors du périmètre simulé : on le dit, et rien ne change
const NS = () => '[Simulateur] Cette commande existe sur IOS XE, mais ce cours ne la simule pas. Rien n\'a changé.';
function unlock(S, a) { const d = DV(S); for (const [n, u] of Object.entries(d.users)) if (u.lock && (!a.u || a.u === n)) { delete u.lock; delete u.bad; X.emit(S.L, S.rn, `%AAA-5-USER_UNLOCKED: User ${n} unlocked by ${S.user || 'console'} on ${S.line === 'con' ? 'console' : 'vty' + S.v}`); X.ev(S.L, 'unlock', { d: S.rn, u: n }); } return ''; }
function snmpCom(S, a, neg) { const d = DV(S); d.snmp = d.snmp.filter(s => s.c !== a.c); if (!neg) d.snmp.push({ c: a.c, a: a.acl || null }); return ''; }

let CM = null;
function build() {
  const SHOW = [
    ...C('show running-config', showRun), ...C('show running-config interface IF:i', showRun), ...C('show startup-config', SH((L, d) => d.start || 'startup-config is not present')),
    ...C('show version', SH(show.version)), ...C('show clock', SH((L, d) => X.fmtClock(L, d))), ...C('show privilege', seen('priv', (L, d, a, S) => `Current privilege level is ${S.priv}`)), ...C('show users', seen('users', show.users)), ...C('show line', seen('line', show.line)), ...C('show line vty <0-15:v>', seen('line', (L, d, a, S) => show.lineOne(L, d, S, a.v))),
    ...C('show ip ssh', seen('ssh', (L, d) => show.ssh(d))), ...C('show login', seen('login', show.login)), ...C('show login failures', seen('loginf', (L, d) => show.loginFail(d))),
    ...C('show ip interface brief', SH(show.ipBrief)), ...C('show ip interface IF:i', seen('ipint', (L, d, a) => d.ifs[a.i] ? show.ipInt(L, d, a.i) : INV)), ...C('show ip route', SH(show.route)), ...C('show ip ospf neighbor', seen('ospf', show.ospfNb)), ...C('show ip eigrp neighbors', seen('eigrp', show.eigrpNb)), ...C('show ip bgp summary', seen('bgp', show.bgpSum)),
    ...C('show [ip] access-lists', seen('acl', (L, d) => show.acl(L, d))), ...C('show [ip] access-lists WORD:n', seen('acl', (L, d, a) => show.acl(L, d, a.n))),
    ...C('show tacacs', seen('tac', (L, d) => show.tacacs(d))), ...C('show aaa local user lockout', seen('lock', (L, d) => show.lockout(d))), ...C('show radius server-group all', seen('radg', (L, d) => show.radGrp(d))), ...C('show aaa servers', seen('aaasrv', (L, d) => show.aaaSrv(d))), ...C('show aaa method-lists all', seen('ml', (L, d) => show.methods(d))), ...C('show aaa method-lists {authentication|authorization:w}', seen('ml', (L, d, a) => { let on = false; return show.methods(d).split('\n').filter(x => { if (!/^ /.test(x)) on = x.startsWith(a.w === 'authentication' ? 'authen' : 'author'); return on; }).join('\n'); })),
    ...C('show policy-map control-plane [input]', seen('cp', (L, d) => show.cpPol(L, d))), ...C('show policy-map control-plane input class WORD:n', seen('cp', (L, d, a) => show.cpPol(L, d, a.n))), ...C('show policy-map [WORD:n]', SH((L, d, a) => show.pm(d, a.n))), ...C('show class-map [WORD:n]', SH((L, d, a) => show.cm(d, a.n))), ...C('show processes cpu [sorted]', seen('cpu', show.cpu)),
    ...C('show logging', SH((L, d) => show.log(d))), ...C('show debugging', SH((L, d) => show.debug(d))), ...C('show (ip protocols|ip eigrp|ip bgp|ip ospf|interfaces|snmp|aaa|control-plane|platform|tcp) [LINE:l]', NS), ...C('show reload', SH((L, d) => d.reloadAt ? `Reload scheduled in ${X.hms(d.reloadAt - L.t)}\nReload reason: Reload Command` : 'No reload is scheduled.')),
  ];
  const PING = [...C('ping [ip] IP:ip [source IF:i] [repeat <1-1000:r>]', doPing)], TERM = C('terminal (length <0-512:n>|width <0-512:n>)', () => '');
  const exec = [...SHOW.filter(c => !/^(running|startup|logging|policy|class|debugging|reload)/.test((c.els[1] || {}).w) && !(c.els[1].w === 'ip' && c.els[2].w === 'access-lists') && c.els[1].w !== 'access-lists'), ...PING, ...TERM, ...C('enable [<0-15:n>]', doEnable), ...C('exit', leave), ...C('logout', leave)];
  const priv = [...SHOW, ...PING, ...TERM, ...C('terminal monitor', () => ''), ...C('enable [<0-15:n>]', doEnable), ...C('disable [<0-15:n>]', (S, a) => { S.priv = a.n == null ? 1 : a.n; S.mode = S.priv > 1 ? 'priv' : 'exec'; return ''; }), ...C('exit', leave), ...C('logout', leave), ...C('configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }),
    ...C('write [memory]', S => save(S)), ...C('copy running-config startup-config', S => save(S, 'copy')), ...C('test aaa group WORD:g WORD:u WORD:p {legacy|new-code:c}', testAaa), ...C('reload', doReload), ...C('reload in <1-999:n>', doReload), ...C('reload cancel', (S, a) => { a.can = true; return doReload(S, a); }),
    ...C('clear access-list counters [WORD:n]', (S, a) => { for (const [k, l] of Object.entries(DV(S).acl)) if (!a.n || a.n === k) l.ent.forEach(e => { delete e.hits; }); return ''; }), ...C('clear logging', S => ({ ask: 'Clear logging buffer [confirm]', then: () => { DV(S).log = []; return ''; } })), ...C('clear counters', S => ({ ask: 'Clear "show interface" counters on all interfaces [confirm]', then: () => { X.ev(S.L, 'clrcnt', { d: S.rn, user: S.user }); return ''; } })), ...C('clear line vty <0-15:n>', clearLine),
    ...C('debug tacacs', DBG('tac')), ...C('debug radius', DBG('rad')), ...C('debug aaa authentication', DBG('authen')), ...C('debug aaa authorization', DBG('author')), ...C('undebug all', S => { DV(S).dbg = {}; return 'All possible debugging has been turned off'; }), ...C('debug all', S => { DV(S).dbg = {}; return 'All possible debugging has been turned off'; }, { noOnly: true }), ...C('clear aaa local user lockout username WORD:u', unlock), ...C('clear aaa local user lockout all', unlock), ...C('(traceroute|clear ip|clear control-plane|debug ip|debug control-plane|clock|copy) LINE:l', NS)];
  const SA = '(any|host IP:sh|IP:s [IP:sw])', set = (k, v0, f) => (S, a, n) => { DV(S)[k] = n ? v0 : f(a); return ''; };
  const US = '[privilege <0-15:p>]', AC = (g, o) => [...C(`aaa authorization ${g} (default|WORD:n) ${METH(AZ)}`, o, { no: g === 'exec' ? 3 : 4 })];
  const conf = [...C('hostname WORD:n', (S, a, n) => { DV(S).host = n ? 'Router' : a.n; return ''; }), ...C('interface IF:i', doInterface), ...C('end', S => { S.mode = 'priv'; S.ifn = S.x = null; cfgMsg(S); return ''; }), ...C('exit', leave), ...C('ip route IP:p IP:m IP:nh [<1-255:ad>]', doRoute, { no: 4 }),
    ...C('service password-encryption', (S, a, n) => { DV(S).spe = !n; return ''; }), ...C('security passwords min-length <0-16:n>', set('pmin', 0, a => a.n), { no: 3 }), ...C('enable secret [{0|5|8|9:ty}] WORD:s', enSec, { no: 2 }), ...C('enable algorithm-type {md5|sha256|scrypt:al} secret WORD:s', enSec), ...C('enable password [{0|7:ty}] WORD:s', enPw, { no: 2 }),
    ...C(`username WORD:u ${US}`, userCmd(null), { no: 2 }), ...C(`username WORD:u ${US} secret [{0|5|8|9:ty}] WORD:s`, userCmd('secret'), { no: 2 }), ...C(`username WORD:u ${US} algorithm-type {md5|sha256|scrypt:al} secret WORD:s`, userCmd('secret'), { no: 2 }), ...C(`username WORD:u ${US} password [{0|7:ty}] WORD:s`, userCmd('password'), { no: 2 }),
    ...C('ip domain name WORD:n', set('dom', null, a => a.n), { no: 3 }), ...C('ip domain-name WORD:n', set('dom', null, a => a.n), { no: 2 }), ...C('crypto key generate rsa [general-keys] [label WORD:lb] [modulus <360-4096:n>]', rsaGen), ...C('crypto key zeroize rsa', S => ({ ask: '% All keys will be removed.\n% All router certs issued using these keys will also be removed.\nDo you really want to remove these keys? [yes/no]: ', then: x => { if (/^y/i.test(x)) DV(S).rsa = 0; return ''; } })), ...C('ip ssh version <1-2:v>', (S, a) => { if (!DV(S).rsa) return 'Please create RSA keys (of at least 768 bits size) to enable SSH v2.'; DV(S).sshv = a.v; return ''; }), ...C('ip ssh (time-out <1-120:t>|authentication-retries <0-5:t>)', () => ''),
    ...C('ip http server', (S, a, n) => { DV(S).http = !n; return ''; }), ...C('ip http secure-server', (S, a, n) => { DV(S).https = !n; return ''; }), ...C('banner {login|motd:w} LINE:t', (S, a, n) => { const c = a.t.trim(), q = c[0], z = c.lastIndexOf(q); DV(S).banner = n ? null : (z > 0 ? c.slice(1, z) : c.slice(1)).trim(); return ''; }, { no: 2 }),
    ...C('privilege {exec|configure|interface|line:m} level <0-15:n> LINE:c', (S, a, n) => { const k = a.m + ' ' + a.c.trim().toLowerCase().split(/\s+/).join(' '); if (n) delete DV(S).lev[k]; else DV(S).lev[k] = a.n; return ''; }), ...C('privilege {exec|configure|interface|line:m} reset LINE:c', (S, a) => { delete DV(S).lev[a.m + ' ' + a.c.trim().toLowerCase().split(/\s+/).join(' ')]; return ''; }),
    ...C('login block-for <1-65535:b> attempts <1-65535:n> within <1-65535:w>', set('blk', null, a => ({ b: a.b, n: a.n, w: a.w })), { no: 2 }), ...C('login delay <1-10:n>', set('dly', 0, a => a.n), { no: 2 }), ...C('login quiet-mode access-class WORD:n', set('qacl', null, a => a.n), { no: 3 }), ...C('login on-failure log', set('logF', false, () => true)), ...C('login on-success log', set('logS', false, () => true)),
    ...C('line console <0-0:con>', doLine), ...C('line vty <0-15:a> [<0-15:b>]', doLine),
    ...C('aaa local authentication attempts max-fail <1-65535:n>', needNm((S, a, n) => { DV(S).aaa.maxf = n ? 0 : a.n; }), { no: 5 }), ...C('snmp-server community WORD:c ro [WORD:acl]', snmpCom, { no: 3 }), ...C('(router|vrf|key|ntp|ipv6|route-map|snmp-server|radius-server|tacacs-server|ip prefix-list|ip vrf|aaa server|aaa common-criteria) [LINE:l]', NS),
    ...C('aaa new-model', newModel), ...C(`aaa authentication login (default|WORD:n) ${METH(LG)}`, mlist(A => A.login), { no: 4 }), ...C(`aaa authentication enable default ${METH('enable|line|none')}`, needNm((S, a, n) => { DV(S).aaa.enable = n ? null : methods(S, a); }), { no: 4 }), ...AC('exec', mlist(A => A.exec)), ...AC('commands <0-15:lv>', mlist((A, a) => A.cmds[a.lv] ||= {})),
    ...C('aaa authorization console', needNm((S, a, n) => { DV(S).aaa.console = !n; })), ...C('aaa authorization config-commands', needNm((S, a, n) => { DV(S).aaa.cfgc = !n; })), ...C('aaa accounting exec default start-stop group WORD:g1', needNm((S, a, n) => { if (n) delete DV(S).aaa.acct.exec; else DV(S).aaa.acct.exec = { ms: methods(S, a) }; }), { no: 4 }), ...C('aaa accounting commands <0-15:lv> default start-stop group WORD:g1', needNm((S, a, n) => { const k = 'commands ' + a.lv; if (n) delete DV(S).aaa.acct[k]; else DV(S).aaa.acct[k] = { ms: methods(S, a) }; }), { no: 5 }), ...C('aaa session-id common', needNm(() => {})),
    ...C('aaa group server tacacs+ WORD:n', grpMode('tac')), ...C('aaa group server radius WORD:n', grpMode('rad')), ...C('tacacs server WORD:n', srvMode('tac')), ...C('radius server WORD:n', srvMode('rad')), ...C('ip tacacs source-interface IF:i', set('tacSrc', null, a => a.i), { no: 3 }), ...C('ip radius source-interface IF:i', set('radSrc', null, a => a.i), { no: 3 }),
    ...C('ip access-list standard WORD:n', (S, a, n) => acl(S, a.n, true, n)), ...C('ip access-list extended WORD:n', (S, a, n) => acl(S, a.n, false, n)), ...C('ip access-list resequence WORD:n <1-2147483647:a> <1-2147483647:b>', reseq),
    ...['<1-99:n>', '<1300-1999:n>'].flatMap(r => FLAGS(`access-list ${r} {permit|deny:act} ${SA}`, [['log', 'log']], NUM(true), { no: 2 })), ...['<100-199:n>', '<2000-2699:n>'].flatMap(r => extPats('access-list ' + r, NUM(false), { no: 2 })), ...C('access-list <1-2699:n> remark LINE:rem', (S, a) => putAce(S, String(a.n), a.n < 100 || (a.n > 1299 && a.n < 2000), a)),
    ...C('class-map [{match-any|match-all:t}] WORD:n', classMap), ...C('policy-map WORD:n', policyMap), ...C('control-plane', (S, a, n) => { S.mode = 'cp'; S.ifn = S.x = null; return ''; }), ...C('logging buffered [<4096-2147483647:n>]', () => ''),
  ];
  const I = f => (S, a, n) => f(IFC(S), a, n, S) || '';
  const iff = [...C('description LINE:l', I((i, a, n) => { i.desc = n ? '' : a.l; }), { no: 1 }), ...C('shutdown', I((i, a, n) => { i.shut = !n; })), ...C('switchport', I((i, a, n, S) => { if (DV(S).kind !== 'sw' || /^(Vl|Lo)/.test(S.ifn)) return INV; i.l2 = !n; })), ...C('ip address IP:ip IP:m', ipAddress, { no: 2 }), ...C('ip access-group WORD:n {in|out:w}', I((i, a, n) => { const k = a.w === 'in' ? 'agIn' : 'agOut'; if (!n) i[k] = a.n; else if (i[k] === a.n) i[k] = null; })), ...C('ip unreachables', I((i, a, n) => { i.unr = !n; })), ...C('exit', leave)];
  const lin = [...C('password [{0|7:ty}] WORD:s', (S, a, n) => { const p = n ? null : plainOf(S, a); if (p && p.err) return p.err; S.x.ls.forEach(l => { l.pw = p && Object.assign({}, p); }); return ''; }, { no: 1 }), ...C('login', lnLogin), ...C('login local', (S, a, n) => { a.loc = true; return lnLogin(S, a, n); }), ...C('login authentication (default|WORD:n)', (S, a, n) => { a.n = a.n || 'default'; return lnAuth(S, a, n); }, { no: 2 }),
    ...C('transport input {ssh|telnet|all|none:t}', LN((l, a, n, S) => { if (S.x.k === 'con') return INV; l.tin = n ? 'none' : a.t; })), ...C('transport input (ssh telnet|telnet ssh)', LN((l, a, n) => { l.tin = n ? 'none' : 'telnet ssh'; })), ...C('transport output {ssh|telnet|all|none:t}', () => ''), ...C('exec-timeout <0-35791:m> [<0-2147483:s>]', LN((l, a, n) => { l.tmo = n ? [10, 0] : [a.m, a.s || 0]; }), { no: 1 }), ...C('access-class WORD:n in [vrf-also]', LN((l, a, n, S) => { if (S.x.k === 'con') return INV; l.acl = n ? null : a.n; })), ...C('logging synchronous', LN((l, a, n) => { l.sync = !n; })), ...C('privilege level <0-15:p>', LN((l, a, n) => { l.priv = n ? 1 : a.p; }), { no: 2 }),
    ...C('authorization exec (default|WORD:n)', LN((l, a, n, S) => { if (!DV(S).aaa.nm) return INV; l.ex = n ? null : a.n || null; }), { no: 2 }), ...C('authorization commands <0-15:lv> (default|WORD:n)', LN((l, a, n, S) => { if (!DV(S).aaa.nm) return INV; if (n || !a.n) delete l.cx[a.lv]; else l.cx[a.lv] = a.n; }), { no: 3 }), ...C('exit', leave)];
  const tac = [...C('address ipv4 IP:ip', SV((s, a, n) => { s.ip = n ? null : a.ip; })), ...C('key [{0|6|7:ty}] WORD:s', srvKey, { no: 1 }), ...C('timeout <1-1000:t>', SV((s, a, n) => { s.tmo = n ? null : a.t; })), ...C('port <1-65535:t>', SV((s, a, n) => { s.port = n ? null : a.t; })), ...C('(single-connection|send-nat-address) [LINE:l]', NS), ...C('exit', leave)];
  const rad = [...C('address ipv4 IP:ip [auth-port <0-65535:au>] [acct-port <0-65535:ac>]', SV((s, a, n) => { if (n) { s.ip = null; return; } s.ip = a.ip; s.auth = a.au || 1812; s.acct = a.ac || 1813; })), ...C('key [{0|6|7:ty}] WORD:s', srvKey, { no: 1 }), ...C('timeout <1-1000:t>', SV((s, a, n) => { s.tmo = n ? null : a.t; }), { no: 1 }), ...C('retransmit <0-100:t>', SV((s, a, n) => { s.rtx = n ? null : a.t; }), { no: 1 }), ...C('automate-tester LINE:l', NS), ...C('exit', leave)];
  const sg = [...C('server name WORD:n', grpSrv), ...C('(ip vrf forwarding|deadtime) LINE:l', NS), ...C('exit', leave)];
  const std = [...FLAGS(`[<1-2147483647:seq>] {permit|deny:act} ${SA}`, [['log', 'log']], ACE(true)), ...C('<1-2147483647:seq>', ACE(true), { noOnly: true }), ...C('[<1-2147483647:seq>] remark LINE:rem', ACE(true)), ...C('exit', leave)];
  const ext = [...extPats('[<1-2147483647:seq>]', ACE(false)), ...C('<1-2147483647:seq>', ACE(false), { noOnly: true }), ...C('[<1-2147483647:seq>] remark LINE:rem', ACE(false)), ...C('exit', leave)];
  const cm = [...C('match access-group name WORD:v', cmMatch(a => ({ k: 'acl', v: a.v }))), ...C('match access-group <1-2799:v>', cmMatch(a => ({ k: 'acl', v: String(a.v) }))), ...C('match [ip] dscp WORD:v', cmMatch(a => X.DSCP[a.v] != null ? { k: 'dscp', n: X.DSCP[a.v] } : /^\d+$/.test(a.v) && +a.v < 64 ? { k: 'dscp', n: +a.v } : INV)), ...C('match protocol {arp:v}', cmMatch(a => ({ k: 'proto', v: a.v }))), ...C('match (precedence|ip precedence|qos-group|not|input-interface) LINE:l', NS), ...C('match any', cmMatch(() => ({ k: 'any' }))), ...C('exit', leave)];
  const pm = [...C('class WORD:n', pmClass), ...C('exit', leave)], AX = 'conform-action {transmit|drop:ca} exceed-action {transmit|drop:ea}';
  const pmc = [...C(`police [cir] <8000-10000000000:r> [bc <1000-512000000:bc>] [${AX}]`, police, { no: 1 }), ...C(`police rate <1-2000000:pps> pps [burst <1-200000:bc> packets] [${AX}]`, police, { no: 1 }), ...C('(drop|set|bandwidth|priority|shape|service-policy) [LINE:l]', NS), ...C('exit', leave)];
  const pol = [...C('conform-action {transmit|drop:v}', (S, a) => { PC(S).act.ca = a.v; return ''; }), ...C('exceed-action {transmit|drop:v}', (S, a) => { PC(S).act.ea = a.v; return ''; }), ...C('exit', leave)], cp = [...C('service-policy input WORD:n', svcPol), ...C('exit', leave)];
  return { exec, priv, conf, if: iff, line: lin, tac, rad, sgt: sg, sgr: sg, std, ext, cm, pm, pmc, pol, cp };
}
const list = m => (CM ||= build())[m] || [];

// ---------------------------------------------------------------- niveaux de privilège
const FREE = /^(enable|disable|exit|logout|end)$/, LKEY = { exec: 'exec', priv: 'exec', conf: 'configure', if: 'interface', line: 'line' };
let EXSET = null; const inExec = c => { EXSET = EXSET || new Set(list('exec').map(x => x.els.map(e => e.w || e.n).join(' '))); return EXSET.has(c.els.map(e => e.w || e.n).join(' ')); };
function levelOf(d, mode, c) {
  const w = c.els[0].w; if (w && FREE.test(w)) return 0; let lv = isCfg(mode) ? 15 : inExec(c) ? 1 : 15, best = 0; const K = LKEY[mode];
  if (K) for (const [k, n] of Object.entries(d.lev)) { const [m, ...t] = k.split(' '); if (m !== K || t.length > c.els.length || t.length <= best) continue; if (t.every((x, i) => { const e = c.els[i]; return e.t === 'kw' ? e.w.startsWith(x) : e.t === 'alt' ? e.o.some(y => y.startsWith(x)) : true; })) { lv = n; best = t.length; } }
  return lv;
}
// au niveau 15, tout est permis ; sinon, seules les commandes du niveau courant ou d'un niveau inférieur existent
const avail = (S, m) => { const l = list(m); return S.priv >= 15 && m !== 'exec' || S.L.boot ? l : l.filter(c => levelOf(DV(S), m, c) <= S.priv); };

// ================================================================ exécution d'une ligne
const norm = o => o == null ? { out: '' } : typeof o === 'string' ? { out: o } : o;
function iosExec(S, line) {
  const L = S.L; line = String(line || '');
  if (S.pending) { const f = S.pending; S.pending = null; return finish(S, norm(f(/assword/.test(S.lastAsk || '') ? line : line.trim()))); }
  if (S.mode === 'off') return S.line === 'con' ? finish(S, consoleLogin(S)) : { out: '' };
  const cut = /^\s*(show|do)/i.test(line.trim().slice(0, 4)) || /^\s*sh/i.test(line) ? splitPipe(line) : [line], [cmd, ...ps] = cut; let t = tokenize(cmd); if (!t.length || t[0][0] === '!') return { out: '' }; const mode = S.mode, d = DV(S);
  if (isCfg(mode) && t[0].toLowerCase() === 'do' && t.length > 1) { const sv = [S.mode, S.ifn, S.x]; S.mode = 'priv'; const r = iosExec(S, line.replace(/^\s*do\s+/i, '')); if (S.mode === 'priv') [S.mode, S.ifn, S.x] = sv; if (r.out) r.out = r.out.replace(/^ *\^/m, m => ' '.repeat(Math.max(0, iosPrompt(S).length - (d.host.length + 1) + 3)) + m); return r; }
  let neg = false, off = 0; if (t[0].toLowerCase() === 'no' && (isCfg(mode) || (t[1] && /^deb/i.test(t[1])))) { neg = true; t = t.slice(1); off = 1; if (!t.length) return { out: INC }; }
  if (/^un(d|de|deb|debu|debug)$/i.test(t[0]) && t.length > 1 && !/^al/i.test(t[1])) { neg = true; t = ['debug', ...t.slice(1)]; }
  let m = match(avail(S, mode), t, neg), M = mode;
  while (m.err && isCfg(M) && M !== 'conf') { const up = PARENT[M] || 'conf', r = match(avail(S, up), t, neg); M = up; if (!r.err) { S.mode = up; if (up === 'conf') { S.ifn = null; S.x = null; } else if (up === 'pm') S.x = [S.x[0]]; m = r; break; } if (r.err !== 'inv' || (r.pos || 0) > (m.pos || 0)) { if (m.err === 'inv') m = r; } }
  if (m.err === 'amb') return { out: `% Ambiguous command:  "${line.trim()}"` }; if (m.err === 'inc') return { out: INC }; if (m.err) return { out: caret(S, cmd, m.pos + off) };
  const lv = levelOf(d, M, m.c), full = (neg ? 'no ' : '') + m.w.join(' ');
  if (!L.boot && lv > 0) { if (!X.cmdAuthor(L, d, S, full, lv, isCfg(M))) { X.ev(L, 'denied', { d: S.rn, user: S.user, cmd: full, line: S.line }); return { out: 'Command authorization failed.\n' }; } if (d.aaa.nm && S.line === 'vty') X.acct(L, d, null, 'commands ' + lv, { user: S.user, tty: 'tty' + (S.v + 2), from: n2ip(S.src), txt: `stop  priv-lvl=${lv}  cmd=${full}` }); }
  if (!L.boot) X.ev(L, 'cmd', { d: S.rn, user: S.user, line: S.line, cmd: full });
  // avant tout changement, les compteurs du CoPP et des listes encaissent le trafic déjà passé
  if (!L.boot && (isCfg(mode) || /^(clear|enable|test)$/.test(m.c.els[0].w))) X.settle(L);
  let o = m.c.f(S, m.a, neg); if (o && o.inv) o = caret(S, cmd, Math.min(t.length - 1, o.k || 1) + off); o = norm(o); if (ps.length && o.out) o.out = pipes(o.out, ps);
  const w = m.c.els[0].w; if (!L.boot && (isCfg(mode) || /^(clear|write|copy)$/.test(w))) { if (isCfg(mode) && w !== 'exit' && w !== 'end') d.saved = false; X.compute(L); } else if (L.boot && /^(interface|shutdown|ip)$/.test(w)) X.compute(L);
  return finish(S, o, true);
}
function finish(S, o, done) { if (!done && !S.L.boot) X.compute(S.L); if (o.then) { S.pending = o.then; S.lastAsk = o.ask; } const r = { out: o.out || '' }; if (o.ask) r.ask = o.ask; if (o.secret) r.secret = true; return r; }

// ================================================================ aide « ? » et complétion
const DESC = { show: 'Show running system information', configure: 'Enter configuration mode', terminal: 'Configure from the terminal', enable: 'Turn on privileged commands', disable: 'Turn off privileged commands', exit: 'Exit from the current mode', end: 'Exit from configure mode', ping: 'Send echo messages', clear: 'Reset functions', debug: 'Debugging functions (see also \'undebug\')', undebug: 'Disable debugging functions', write: 'Write running configuration to memory', copy: 'Copy from one file to another', clock: 'Manage the system clock', logout: 'Exit from the EXEC', reload: 'Halt and perform a cold restart', test: 'Test subsystems, memory, and interfaces',
  interface: 'Select an interface to configure', hostname: 'Set system\'s network name', ip: 'Global IP configuration subcommands', service: 'Modify use of network based services', logging: 'Modify message logging facilities', 'access-list': 'Add an access list entry', aaa: 'Authentication, Authorization and Accounting.', username: 'Establish User Name Authentication', line: 'Configure a terminal line', crypto: 'Encryption module', privilege: 'Command privilege parameters', security: 'Infra Security CLIs', tacacs: 'Modify TACACS query parameters', radius: 'RADIUS server configuration command', login: 'Enable secure login checking', banner: 'Define a login banner', 'control-plane': 'Configure control plane services', 'class-map': 'Configure CPL Class Map', 'policy-map': 'Configure Policy Map', 'snmp-server': 'Modify SNMP engine parameters',
  'new-model': 'Enable NEW access control commands and functions.(Disables OLD commands.)', authentication: 'Authentication configurations parameters.', authorization: 'Authorization configurations parameters.', accounting: 'Accounting configurations parameters.', 'config-commands': 'For configuration mode commands.', commands: 'For exec (shell) commands.', exec: 'For starting an exec (shell).', group: 'Use Server-group', local: 'Use local username authentication.', 'local-case': 'Use case-sensitive local username authentication.', none: 'NO authentication.', 'if-authenticated': 'Succeed if user has authenticated.', default: 'The default authentication list.', 'start-stop': 'Record start and stop without waiting',
  secret: 'Specify the secret for the user', password: 'Specify the password for the user', 'algorithm-type': 'Algorithm to use for hashing the plaintext secret', md5: 'Encode the password using the MD5 algorithm', sha256: 'Encode the password using the PBKDF2 hashing algorithm', scrypt: 'Encode the password using the SCRYPT hashing algorithm', level: 'Set privilege level of command', 'password-encryption': 'Encrypt system passwords', 'min-length': 'Minimum length of passwords',
  'block-for': 'Set quiet-mode active time period', attempts: 'Set max number of fail attempts', within: 'Watch period for fail attempts', 'quiet-mode': 'Set quiet-mode options', 'on-failure': 'Set options for failed login attempt', 'on-success': 'Set options for successful login attempt', delay: 'Set delay between successive fail login', log: 'Log matches against this entry',
  transport: 'Define transport protocols for line', input: 'Define which protocols to use when connecting to the terminal server', ssh: 'TCP/IP SSH protocol', telnet: 'TCP/IP Telnet protocol', 'exec-timeout': 'Set the EXEC timeout', 'access-class': 'Filter connections based on an IP access list', synchronous: 'Synchronized message output', console: 'Primary terminal line', vty: 'Virtual terminal',
  'access-group': 'Specify access control for packets', unreachables: 'Enable sending ICMP Unreachable messages', 'access-lists': 'List access lists', permit: 'Specify packets to forward', deny: 'Specify packets to reject', remark: 'Access list entry comment', any: 'Any source host', host: 'A single source host', eq: 'Match only packets on a given port number', neq: 'Match only packets not on a given port number', gt: 'Match only packets with a greater port number', lt: 'Match only packets with a lower port number', range: 'Match only packets in the range of port numbers', established: 'Match established connections', standard: 'Standard Access List', extended: 'Extended Access List', resequence: 'Resequence Access List', tcp: 'Transmission Control Protocol', udp: 'User Datagram Protocol', icmp: 'Internet Control Message Protocol', ospf: 'OSPF routing protocol', echo: 'Echo (ping)', 'echo-reply': 'Echo reply',
  class: 'policy criteria', police: 'Police', rate: 'Specify police rate', cir: 'Committed information rate', drop: 'Drop all packets', 'service-policy': 'Configure QOS Service Policy', 'conform-action': 'action when rate is less than conform burst', 'exceed-action': 'action when rate is within conform and conform + exceed burst', transmit: 'transmit packet', match: 'classification criteria', dscp: 'Match IP DSCP in IPv4 and IPv6 packets', 'match-any': 'Logical-OR all matching statements under this classmap', 'match-all': 'Logical-AND all matching statements under this classmap',
  server: 'Server configuration', address: 'Specify the server address', ipv4: 'IPv4 address', key: 'Per-server encryption key', name: 'Name', 'source-interface': 'Specify interface for source address', description: 'Interface specific description', shutdown: 'Shutdown the selected interface', route: 'IP routing table', users: 'Display information about terminal lines', processes: 'Active process statistics', 'method-lists': 'Method lists', servers: 'Server information', failures: 'Login failures',
  'ip>domain': 'IP DNS Resolver', 'show>ip': 'IP information', 'show>line': 'TTY line information', 'show>login': 'Display Secure Login Configurations and State', 'show>privilege': 'Show current privilege level', 'show>tacacs': 'Shows tacacs+ server statistics', 'show>aaa': 'Show AAA values', 'clear>line': 'Reset a terminal line', 'debug>tacacs': 'TACACS authentication and authorization', 'debug>radius': 'RADIUS protocol', 'login>local': 'Local password checking', 'login>authentication': 'Authentication parameters.', 'privilege>level': 'Assign default privilege level for line', 'running-config': 'Current operating configuration', 'startup-config': 'Contents of startup configuration', do: 'To run exec commands in config mode', no: 'Negate a command or set its defaults' };
function options(S, line) {
  const ends = /\s$/.test(line) || line === ''; let t = tokenize(line), l = avail(S, S.mode); const o = new Map();
  if (isCfg(S.mode) && t[0] && /^do$/i.test(t[0]) && (t.length > 1 || ends)) { t = t.slice(1); l = avail(S, 'priv'); } if (t[0] && /^no$/i.test(t[0]) && (t.length > 1 || ends)) t = t.slice(1);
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

// ================================================================ postes Debian et serveur TACACS+
const HCMD = ['ping', 'ssh', 'telnet', 'nmap', 'curl', 'nc', 'snmpget', 'ip', 'date', 'clear', 'help', 'hostname', 'exit'], SRV = ['cat', 'tail', 'systemctl', 'ls'];
const hostSession = (L, n) => { L.R[n] = L.R[n] || { out: [] }; return { L, rn: n, kind: 'sh', get noHelpKey() { return !this.in; }, mode: 'exec', in: null, pending: null }; };
const isSrv = h => !!(h.tac || h.rad), LOGD = '/var/log/tac_plus/', CFG = '/etc/tac_plus/tac_plus.cfg', RLOG = '/var/log/freeradius/radius.log', RCFG = '/etc/freeradius/3.0/clients.conf', svcOf = h => h.tac ? 'tac_plus' : 'freeradius', filesOf = h => h.tac ? [LOGD + 'authentication.log', LOGD + 'accounting.log', CFG] : [RLOG, RCFG];
// motif d'échec vu du poste : rejet ICMP d'une liste (« No route to host »), silence, ou refus du port
const failTxt = r => r.why === 'closed' ? 'Connection refused' : r.unr ? 'No route to host' : 'Connection timed out';
function hostOpen(S, kind, user, ip) {
  const L = S.L, a = n2ip(ip), port = kind === 'ssh' ? 22 : 23, r = X.flow(L, S.rn, ip, { pr: 'tcp', dp: port }); X.ev(L, 'tcp', { d: S.rn, dst: a, port, ok: r.ok, why: r.why || null, at: r.at });
  if (!r.ok) return { out: kind === 'ssh' ? `ssh: connect to host ${a} port 22: ${failTxt(r)}` : `Trying ${a}...\ntelnet: Unable to connect to remote host: ${failTxt(r)}` };
  const d = L.D[r.at]; if (!X.isDev(d)) return { out: `${user}@${a}: Permission denied (publickey).` }; const v = X.freeVty(d), src = L.D[S.rn].ip;
  const o = dialog(L, { d: r.at, kind, v, user: kind === 'ssh' ? user : null, host: a, from: S.rn, src }, (u, x, wt) => { const I = iosSession(L, r.at, { line: 'vty', v, user: u, src, priv: x.priv, mode: x.priv > 1 ? 'priv' : 'exec' }); S.in = I; S.ip = a; d.busy.push({ v, u, from: n2ip(src), me: S.rn }); return { out: wt || '' }; },
    (m, author) => ({ out: author ? `${m}\nConnection to ${a} closed.` : kind === 'ssh' ? `${user}@${a}: Permission denied (publickey,keyboard-interactive,password).` : `${m}\n\nConnection closed by foreign host.` }));
  if (kind === 'telnet') o.out = `Trying ${a}...\nConnected to ${a}.\nEscape character is '^]'.\n\n${BAN(d)}\nUser Access Verification\n\n` + (o.out || ''); else if (o.ask && d.banner) o.out = BAN(d) + (o.out || ''); return o;
}
const closeIn = S => { const d = S.L.D[S.in.rn]; d.busy = d.busy.filter(b => !(b.me === S.rn && b.v === S.in.v)); S.in = null; };
function hostExec(S, line) {
  const L = S.L, h = L.D[S.rn];
  if (S.pending) { const f = S.pending; S.pending = null; return hfin(S, norm(f(line))); }
  if (S.hop) { if (/^\s*(exit|logout)\s*$/.test(line)) { const a = n2ip(L.D[S.hop.rn].ip); S.hop = null; return { out: `logout\nConnection to ${a} closed.` }; } return hostExec(S.hop, line); }
  if (S.in) {
    if (S.in.mode !== 'off' && !L.D[S.in.rn].busy.some(b => b.me === S.rn && b.v === S.in.v)) { S.in = null; return { out: `Connection to ${S.ip} closed by remote host.\nConnection to ${S.ip} closed.` }; }
    const r = iosExec(S.in, line); if (S.in.mode === 'off') { closeIn(S); r.out = (r.out ? r.out + '\n' : '') + `Connection to ${S.ip} closed.`; X.compute(L); } return r;
  }
  const t = tokenize(line.replace(/^\s*sudo\s+/, '')); if (!t.length) return { out: '' }; const c = t[0], me = n2ip(h.ip), last = t[t.length - 1], ipOf = s => ip2n(String(s || '').replace(/^https?:\/\//, '').replace(/^.*@/, '').replace(/[:/].*$/, ''));
  if (c === 'clear') return { clear: true }; if (c === 'hostname') return { out: S.rn }; if (c === 'exit') return { out: 'logout' };
  if (c === 'help') return { out: 'Outils disponibles : ssh UTILISATEUR@ADRESSE, telnet ADRESSE, ping [-c n] ADRESSE, nmap -p 22,23,80 ADRESSE,\ncurl [-I] [-k] https://ADRESSE/, nc -zv ADRESSE PORT, snmpget -v2c -c COMMUNAUTÉ ADRESSE sysUpTime.0, ip address, ip route, date' + (isSrv(h) ? `\nSur ce serveur : ${filesOf(h).map(f => (/log$/.test(f) ? 'tail ' : 'cat ') + f).join(', ')},\nsudo systemctl status|stop|start ${svcOf(h)}` : '') };
  if (c === 'date') return { out: X.fmtClock(L, { clk: 0 }).replace(/^(\S+)\.\d+ (\S+) (\S+) (\S+) (\S+) (\S+)$/, '$3 $4 $5 $1 $2 $6') };
  if (c === 'ip') { const w = t[1] || ''; if (/^a/.test(w)) return { out: `2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 state UP\n    inet ${me}/${X.lenOf(h.mask)} scope global eth0` }; if (/^r/.test(w)) return { out: (h.gw != null ? `default via ${n2ip(h.gw)} dev eth0\n` : '') + `${n2ip(netOf(h.ip, h.mask))}/${X.lenOf(h.mask)} dev eth0 proto kernel scope link src ${me}` }; return { out: 'Usage: ip { address | route }' }; }
  if (c === 'ssh' || c === 'telnet') {
    const u = t.indexOf('-l'), x = t.slice(1).find(z => ipOf(z) != null); if (!x) return { out: c === 'ssh' ? 'usage: ssh [-l login_name] [user@]hostname' : 'telnet> usage: telnet hôte' }; const T = L.D[(X.devsOf(L).length && Object.values(L.D).find(z => z.kind === 'host' && z.ip === ipOf(x)) || {}).name]; if (c === 'ssh' && T && isSrv(T) && X.flow(L, S.rn, T.ip, { pr: 'tcp', dp: 22 }).ok) { const H = { L, rn: T.name, kind: 'sh', pending: null, in: null }, rest = t.slice(t.indexOf(x) + 1).join(' '); if (rest) return hostExec(H, rest); S.hop = H; return { out: `Linux ${T.name} 6.12.0 #1 SMP Debian` }; }
    return hfin(S, hostOpen(S, c, x.includes('@') ? x.split('@')[0] : u > 0 ? t[u + 1] : 'quentin', ipOf(x)));
  }
  if (c === 'ping') {
    const k = t.indexOf('-c'), n = k > 0 ? Math.min(20, +t[k + 1] || 4) : 4, ip = ip2n(last); if (ip == null) return { out: t.length < 2 ? 'ping: usage error: Destination address required' : `ping: ${last}: Name or service not known` };
    const r = X.flow(L, S.rn, ip), a = n2ip(ip); X.ev(L, 'ping', { d: S.rn, dst: a, ok: r.ok }); const o = [`PING ${a} (${a}) 56(84) bytes of data.`];
    if (r.ok) for (let i = 1; i <= n; i++) o.push(`64 bytes from ${a}: icmp_seq=${i} ttl=${255 - (r.hops.length || 1) + 1 - (X.isDev(L.D[r.at]) ? 0 : 191)} time=${(0.4 + r.hops.length * 0.5 + (X.hash(a + i) % 30) / 100).toFixed(2)} ms`); else if (r.unr && r.by != null) for (let i = 1; i <= n; i++) o.push(`From ${n2ip(r.by)} icmp_seq=${i} ${r.why === 'acl' ? 'Packet filtered' : 'Destination Host Unreachable'}`);
    return { out: o.concat('', `--- ${a} ping statistics ---`, `${n} packets transmitted, ${r.ok ? n : 0} received, ${!r.ok && r.unr ? `+${n} errors, ` : ''}${r.ok ? 0 : 100}% packet loss, time ${(n - 1) * 1001}ms`).join('\n') };
  }
  if (c === 'nmap') {
    const k = t.indexOf('-p'), ports = k > 0 ? String(t[k + 1]).split(',').map(Number) : [22, 23, 80, 443], ip = ip2n(last); if (ip == null || ports.some(p => !(p > 0 && p < 65536))) return { out: 'Usage: nmap -p 22,23,80 ADRESSE' }; const SV0 = { 22: 'ssh', 23: 'telnet', 80: 'http', 443: 'https', 445: 'microsoft-ds', 1433: 'ms-sql-s', 3389: 'ms-wbt-server', 49: 'tacacs', 161: 'snmp', 25: 'smtp', 53: 'domain' };
    const R = ports.map(p => { const r = X.flow(L, S.rn, ip, { pr: 'tcp', dp: p }); X.ev(L, 'tcp', { d: S.rn, dst: n2ip(ip), port: p, ok: r.ok, why: r.why || null, scan: true }); return [p, r.ok ? 'open' : r.why === 'closed' ? 'closed' : 'filtered']; }); return { out: [`Nmap scan report for ${n2ip(ip)}`, 'Host is up (0.0011s latency).', '', 'PORT     STATE    SERVICE', ...R.map(([p, s]) => `${(p + '/tcp').padEnd(9)}${s.padEnd(9)}${SV0[p] || 'unknown'}`), '', `Nmap done: 1 IP address (1 host up) scanned in ${R.some(x => x[1] === 'filtered') ? '1.34' : '0.11'} seconds`].join('\n') };
  }
  if (c === 'curl' || c === 'nc') {
    const url = t.slice(1).find(x => ipOf(x) != null), ip = ipOf(url); if (ip == null) return { out: c === 'curl' ? 'curl: (6) Could not resolve host' : 'usage: nc -zv ADRESSE PORT' }; const m = String(url).match(/:(\d+)(\/|$)/), port = c === 'nc' ? +last : m ? +m[1] : /^https/.test(url) ? 443 : 80, a = n2ip(ip); if (!(port > 0 && port < 65536)) return { out: 'nc: port number invalid: ' + last };
    const r = X.flow(L, S.rn, ip, { pr: 'tcp', dp: port }); X.ev(L, 'tcp', { d: S.rn, dst: a, port, ok: r.ok, why: r.why || null, at: r.at });
    if (c === 'nc') return { out: r.ok ? `Connection to ${a} ${port} port [tcp/*] succeeded!` : `nc: connect to ${a} port ${port} (tcp) failed: ${failTxt(r)}` }; if (!r.ok) return { out: `curl: (${failTxt(r) === 'Connection timed out' ? 28 : 7}) Failed to connect to ${a} port ${port}: ${r.why === 'closed' ? 'Could not connect to server' : failTxt(r)}` };
    if (X.isDev(L.D[r.at])) return { out: port === 443 && !t.some(x => /^-\w*k/.test(x) || x === '--insecure') ? 'curl: (60) SSL certificate problem: self-signed certificate\nMore details here: https://curl.se/docs/sslcerts.html' : t.some(x => /^-\w*I/.test(x)) ? 'HTTP/1.1 200 OK\nServer: openresty' : `<title>${L.D[r.at].host}</title>` };
    return { out: t.includes('-I') ? `HTTP/1.1 200 OK\nServer: nginx\nX-Served-By: ${r.at}` : `<h1>${r.at}</h1>` };
  }
  if (c === 'snmpget') {
    const k = t.indexOf('-c'), com = k > 0 ? t[k + 1] : null, x = t.slice(1).find((z, i) => ip2n(z) != null && i !== k), ip = ip2n(x); if (!com || ip == null || !t.includes('-v2c')) return { out: 'USAGE: snmpget -v2c -c COMMUNAUTÉ ADRESSE sysUpTime.0' };
    const r = X.flow(L, S.rn, ip, { pr: 'udp', dp: 161 }), d = L.D[r.at], C1 = r.ok && X.isDev(d) && d.snmp.find(s => s.c === com), ok = !!C1 && (!C1.a || X.aclEval(L, d, C1.a, { pr: 'udp', s: h.ip, d: 0 }) !== false); X.ev(L, 'snmp', { d: S.rn, dst: n2ip(ip), ok, why: r.why || null });
    return { out: !ok ? `Timeout: No Response from ${n2ip(ip)}.` : /sysName/.test(last) ? `SNMPv2-MIB::sysName.0 = STRING: ${d.host}.${d.dom || 'aurora.local'}` : `DISMAN-EVENT-MIB::sysUpTimeInstance = Timeticks: (${380000000 + Math.round(L.t * 100)}) 43 days, 23:33:20.00` };
  }
  if (isSrv(h) && SRV.includes(c)) {
    if (c === 'ls') return { out: filesOf(h).map(f => f.split('/').pop()).join('\n') };
    if (c === 'systemctl') {
      const w = t[1], u = svcOf(h); if (!(t[2] || '').startsWith(u)) return { out: `Unit ${t[2] || '?'}.service could not be found.` };
      if (/^(stop|start|restart)$/.test(w)) { if (!/^\s*sudo/.test(line)) return { out: `Failed to ${w} ${u}.service: Interactive authentication required.` }; if (h.fixed) return { out: `Job for ${u}.service failed: maintenance window in progress (${h.fixed}).` }; h.down = w === 'stop'; X.ev(L, 'svc', { d: S.rn, w }); X.compute(L); return { out: '' }; }
      return { out: `● ${u}.service - ${h.tac ? 'TACACS+ daemon' : 'FreeRADIUS multi-protocol policy server'}\n     Loaded: loaded (/etc/systemd/system/${u}.service; enabled)\n     Active: ${h.down ? 'inactive (dead)' : 'active (running)'}` };
    }
    if (h.rad) { const f = last; if (f === RLOG) { X.ev(L, 'authlog', { d: S.rn }); return { out: h.auth.slice(-12).join('\n') }; } if (f === RCFG) return { out: Object.entries(h.rad.clients).map(([ip, k]) => `client ${ip} {\n    ipaddr = ${ip}\n    secret = ${k}\n}`).join('\n') }; return { out: `${c}: ${f}: No such file or directory` }; }
    const f = last; if (f === CFG) return { out: Object.entries(h.tac.clients).map(([ip, k]) => `host = ${ip} {\n    key = "${k}"\n}`).join('\n') + '\n' + Object.entries(h.tac.users).map(([n, u]) => `user = ${n} {\n    login = crypt ********\n    service = exec { priv-lvl = ${u.priv} }${u.permit ? '\n' + u.permit.map(p => `    cmd permit "${p}"`).join('\n') + '\n    default cmd = deny' : '\n    default cmd = permit'}\n}`).join('\n') };
    if (f === LOGD + 'authentication.log') { X.ev(L, 'authlog', { d: S.rn }); return { out: h.auth.slice(-12).join('\n') }; } if (f === LOGD + 'accounting.log') { X.ev(L, 'acctlog', { d: S.rn }); return { out: h.acct.slice(-14).join('\n') }; } return { out: `${c}: ${f}: No such file or directory` };
  }
  return { out: `-bash: ${c}: command not found` };
}
function hfin(S, o) { if (o.then) S.pending = o.then; const r = { out: o.out || '' }; if (o.ask) r.ask = o.ask; if (o.secret) r.secret = true; return r; }

// ================================================================ adaptateur commun aux deux types de terminaux
// une session ssh laissée ouverte disparaît avec le terminal qui la portait (rechargement de la page)
function session(L, n) { if (X.isDev(L.D[n])) return iosSession(L, n); for (const d of X.devsOf(L)) d.busy = d.busy.filter(b => b.me !== n); return hostSession(L, n); }
const cur = S => S.kind === 'ios' ? S : S.in;
const prompt = S => cur(S) ? iosPrompt(cur(S)) : `quentin@${S.hop ? S.hop.rn : S.rn}:~$ `;
const exec = (S, l) => S.kind === 'ios' ? iosExec(S, l) : hostExec(S, String(l || ''));
function complete(S, l) {
  if (cur(S)) return cur(S).mode === 'off' ? null : iosComplete(cur(S), l); const h = S.L.D[S.rn], t = tokenize(l); if (/\s$/.test(l) || !t.length) return null; const w = t[t.length - 1], head = l.slice(0, l.length - w.length);
  const o = (t.length === 1 || (t.length === 2 && t[0] === 'sudo') ? HCMD.concat(isSrv(h) ? SRV : [], ['sudo']) : isSrv(h) ? [...filesOf(h), svcOf(h), 'status', 'stop', 'start'] : []).filter(x => x.startsWith(w)); if (o.length === 1) return head + o[0] + ' ';
  if (o.length > 1) { const p = o.reduce((a, x) => { let k = 0; while (k < a.length && a[k] === x[k]) k++; return a.slice(0, k); }); if (p.length > w.length) return head + p; } return null;
}
const help = (S, l) => cur(S) && cur(S).mode !== 'off' ? iosHelp(cur(S), l) : '';
function classify(t) {
  if (/%(SEC_LOGIN-[14]|SEC-6|OSPF-5-ADJCHG.*DOWN|DUAL-5-NBRCHANGE.*down|BGP-3|BGP-5-ADJCHANGE.*Down|RADIUS-4-RADIUS_DEAD|AAA-5-USER_LOCKED|AAAA-4)/.test(t)) return 'err'; if (/^\w{3} +\d+ [\d:.]+: %/.test(t)) return 'log'; if (/^\w{3} +\d+ [\d:.]+: (TPLUS|TAC\+|AAA|RADIUS)/.test(t)) return 'dbg'; if (/^\[(Simulateur|…)/.test(t)) return 'log';
  if (/^!+$|^Success rate is (100|80) percent|succeeded!$|^HTTP\/1\.1 200|, 0% packet loss|successfully authenticated|\/tcp +open/.test(t)) return 'okk'; if (/^(\.+|(U\.)+U?)$|^Success rate is 0 percent|100% packet loss|^curl: \(|failed: |filtered|^ssh: |Permission denied|authorization failed|^% (Login invalid|Bad|Access denied|Authorization|Authentication failed|Error)|rejected|No authoritative|^Timeout: No Response/.test(t)) return 'err'; return null;
}

// ================================================================ onglets et topologie
function sub(L, n) {
  const d = L.D[n], v = L.spec.view || ''; if (!d) return ''; if (d.kind === 'host') return d.down ? 'service arrêté' : n2ip(d.ip); const o = [];
  if (/line|all/.test(v)) { const T = new Set(d.vty.map(l => l.tin)); o.push(T.has('all') || [...T].some(x => /telnet/.test(x)) ? 'Telnet ouvert' : d.rsa ? 'SSH seul' : 'SSH inactif'); } if (/aaa/.test(v)) o.push(d.aaa.nm ? 'AAA actif' : 'comptes locaux');
  if (/acl/.test(v)) { const k = Object.values(d.ifs).filter(i => i.agIn || i.agOut).length; o.push(k ? k + (k > 1 ? ' listes posées' : ' liste posée') : 'aucun filtre'); } if (/cpu|all/.test(v)) o.push('CPU ' + L.c.cp[n].cpu + ' %'); if (/nb/.test(v)) { const z = L.c.nb.filter(x => x.d === n); if (z.length) o.push(`voisins ${z.filter(x => x.up).length}/${z.length}`); } return o.join(' · ') || n2ip(X.mgmt(d));
}
function tabInfo(L, n) { const d = L.D[n], v = L.spec.view || ''; if (!X.isDev(d)) return { ok: !d.down, label: sub(L, n) }; let ok = true; if (/line|all/.test(v)) ok = !!d.rsa && d.vty.every(l => l.tin === 'ssh'); if (/aaa/.test(v)) ok = ok && d.aaa.nm; if (/cpu|all/.test(v)) ok = ok && L.c.cp[n].cpu < 60; ok = ok && L.c.nb.filter(x => x.d === n).every(x => x.up); return { ok, label: sub(L, n) }; }
const legend = '<span class="full">lien actif</span><span class="down">interface coupée</span><span class="stuck">voisinage perdu</span>';
const swIcon = (x, y) => `<g class="ect-swi"><rect x="${x - 30}" y="${y - 14}" width="60" height="28" rx="6"/><path d="M${x - 18},${y - 4}h30l-5,-4M${x + 18},${y + 5}h-30l5,4"/></g>`;
const hostIcon = (x, y, c) => `<g class="ect-hst ${c || ''}"><rect x="${x - 17}" y="${y - 13}" width="34" height="23" rx="3"/><path d="M${x - 8},${y + 15}h16M${x},${y + 10}v5"/></g>`;
const srvIcon = (x, y, c) => `<g class="ect-hst ${c || ''}"><rect x="${x - 15}" y="${y - 16}" width="30" height="32" rx="3"/><path d="M${x - 9},${y - 7}h18M${x - 9},${y + 1}h18M${x - 9},${y + 9}h9"/></g>`;
function drawTopo(svg, lab, L, sel, RT, esc) {
  RT = RT || G.ROUTER_SVG; esc = esc || esc0; const VB = '0 0 760 340'; if (svg.getAttribute && svg.getAttribute('viewBox') !== VB) svg.setAttribute('viewBox', VB); const P = lab.pos || {}; let s = '', lb = '';
  const tag = (x, y, t, c) => { const w = t.length * 6.7 / 2 + 4; lb += `<rect x="${(x - w).toFixed(1)}" y="${(y - 10).toFixed(1)}" width="${(2 * w).toFixed(1)}" height="14" rx="3" class="ect-tbg"/><text x="${x.toFixed(1)}" y="${y.toFixed(1)}" class="tif ${c || ''}">${esc(t)}</text>`; };
  const away = (dy, l, f = 0.6) => dy > 12 ? Math.min(l * f, 108) : Math.min(l / 2 - 4, 66), dead = g => L.c.nb.some(n => !n.up && g.ends.some(e => e.d === n.d && e.i === n.i));
  // écusson « filtre » : la liste posée sur l'interface, et son sens
  const flt = e => { const i = X.isDev(L.D[e.d]) && L.D[e.d].ifs[e.i]; return i && (i.agIn || i.agOut) ? ' ▾' + [i.agIn && 'in', i.agOut && 'out'].filter(Boolean).join('+') : ''; };
  for (const g of L.segs) {
    const E = g.ends.filter(e => P[e.d]), st = e => X.isDev(L.D[e.d]) && !L.c.up[e.d + '|' + e.i] ? 'down' : dead(g) ? 'stuck' : 'full';
    if (g.kind === 'p2p' && E.length === 2) { const [a, b] = E, [x1, y1] = P[a.d], [x2, y2] = P[b.d], c = [st(a), st(b)].includes('down') ? 'down' : st(a), l = Math.hypot(x2 - x1, y2 - y1) || 1; s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="lk ${c}"/>`; [[a, x1, y1, 1], [b, x2, y2, -1]].forEach(([e, x, y, k]) => { if (e.i === 'eth0') return; const flat = Math.abs(y2 - y1) < 13 && l < 230, dd = flat ? l * 0.4 : away((y2 - y1) * k, l, 0.44); tag(x + (x2 - x1) / l * dd * k, y + (y2 - y1) / l * dd * k + (flat ? (k > 0 ? -8 : 17) : 4), e.i + flt(e), flt(e) ? 'ect-flt' : ''); }); }
    else if (P[g.id]) { const [sx, sy] = P[g.id]; for (const e of E) { const [x, y] = P[e.d]; s += `<line x1="${sx}" y1="${sy}" x2="${x}" y2="${y}" class="lk ${st(e)}"/>`; if (e.i !== 'eth0') { const l = Math.hypot(sx - x, sy - y) || 1, flat = Math.abs(sy - y) < 13 && l < 190, dd = flat ? l * 0.42 : away(sy - y, l); tag(x + (sx - x) / l * dd, y + (sy - y) / l * dd + (flat ? -8 : 4), e.i + flt(e), flt(e) ? 'ect-flt' : ''); } } const nm = lab.seg && lab.seg[g.id] || g.id, w = Math.max(66, nm.length * 7 + 18); lb += `<g class="ect-seg"><rect x="${sx - w / 2}" y="${sy - 12}" width="${w}" height="24" rx="8"/><text x="${sx}" y="${sy + 4}">${esc(nm)}</text></g>`; }
  }
  s += lb;
  for (const [n, [x, y]] of Object.entries(P)) {
    const d = L.D[n]; if (!d) continue; const term = !!(lab.routers || {})[n], small = d.kind === 'host', hot = !small && /cpu|all/.test(lab.view || '') && L.c.cp[n].cpu >= 60, bad = n === 'pc-inconnu', isS = /^(srv|SRV|web|www|mon)/.test(n), t2 = !small && lab.routers && Object.keys(lab.routers).length && !term ? n2ip(X.mgmt(d)) : sub(L, n);
    const ic = d.kind === 'rt' ? RT(x, y, 22, hot ? 'ect-hot' : '') : d.kind === 'sw' ? swIcon(x, y) : (isS ? srvIcon : hostIcon)(x, y, d.down || bad ? 'bad' : ''), w = Math.max(n.length * 8.4, t2.length * 6.8) / 2 + 4;
    s += `<g class="tnode ${sel === n ? 'sel' : ''} ${term ? '' : 'ect-passive'}" ${term ? `data-r="${n}" tabindex="0" role="button" aria-label="Terminal de ${n}, ${esc(t2)}"` : ''}><circle cx="${x}" cy="${y + 6}" r="${small ? 26 : 36}" fill="transparent"/><rect x="${x - w}" y="${y + (small ? 18 : 22)}" width="${2 * w}" height="${t2 ? 30 : 16}" rx="4" class="ect-tbg"/>${ic}<text x="${x}" y="${y + (small ? 30 : 35)}" class="tnm ${small ? 'sm' : ''}">${esc(n)}</text><text x="${x}" y="${y + (small ? 43 : 48)}" class="trid ${hot ? 'ect-hott' : ''}">${esc(t2)}</text></g>`;
  }
  svg.innerHTML = s;
}
// joue des commandes avec un niveau donné sur une copie du réseau, et rend leurs sorties : sert aux objectifs
X.api.play = (L, dev, who, lines) => X.api.try(L, M => { const I = iosSession(M, dev, Object.assign({ line: 'con', mode: who.priv > 1 ? 'priv' : 'exec' }, who)); return lines.map(l => iosExec(I, l).out); });
Object.assign(X, { iosSession, iosExec });
G.ENGINE = { createLab: X.createLab, snapshot: X.snapshot, restore: X.restore, tick: X.tick, api: X.api, session, prompt, exec, complete, help, classify, tabInfo, legend, drawTopo };
X.E = G.ENGINE;
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
